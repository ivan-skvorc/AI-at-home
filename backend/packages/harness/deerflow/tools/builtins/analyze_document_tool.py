"""Answer a question about a document too large to read into context.

``read_file`` plus ``grep`` asks the model to navigate the document itself. That
works on a frontier model and fails on the models this fork exists to run: a
small quantized model loses instruction-following exactly when the input gets
long, so the documents that most need help are the ones where the navigation
breaks down first.

This tool does the navigating instead. The document is split into parts sized
for the model that will read them, each part is read on its own, and the notes
are combined in a separate pass — so no model call ever holds more than one
part. When the document has a usable outline, the model first names the parts
that can answer (:mod:`deerflow.documents.selection`). A PDF whose text layer is
missing is routed through OCR first (:mod:`deerflow.documents.ocr`), which
transcribes page images, and *then* the same summarisation pass runs over the
transcript.

The full per-part notes are always written to the thread's outputs directory:
the answer that comes back into the agent's context is bounded, and the working
is preserved where it can be read.

The sandbox owns the uploads folder, so it can put a link there that leads to any
file the Gateway can read, also after a check. The document is therefore opened
once without following a link and copied into a private directory, and every
parser reads that copy.
"""

from __future__ import annotations

import asyncio
import io
import logging
import os
import shutil
import tempfile
from contextlib import suppress
from pathlib import Path
from typing import Annotated, Any, BinaryIO

from langchain.tools import tool

from deerflow.agents.middlewares.input_sanitization_middleware import neutralize_untrusted_tags
from deerflow.agents.middlewares.spend_budget_middleware import spend_window_used_up
from deerflow.agents.middlewares.tool_output_budget_middleware import _StorageDir, _write_restored_output
from deerflow.config.paths import get_paths
from deerflow.documents.analysis import AnalysisResult, analyze_document_text
from deerflow.documents.extraction import assess_extraction
from deerflow.documents.formats import CONTAINER_SUFFIXES, UnreadableDocument, read_container_text
from deerflow.documents.ocr import ocr_pdf_to_markdown
from deerflow.models.fallback import without_priced_fallbacks
from deerflow.pricing import is_priced_model
from deerflow.runtime.user_context import get_effective_user_id
from deerflow.tools.types import Runtime
from deerflow.uploads.companions import register_companion, resolve_companion
from deerflow.uploads.manager import copy_upload_file_no_replace, publish_upload_copy, upload_copy_lock
from deerflow.utils.context_budget import resolve_context_budget
from deerflow.utils.file_conversion import CONVERTIBLE_EXTENSIONS, convert_file_to_markdown
from deerflow.utils.file_io import await_drained, run_file_io
from deerflow.utils.thread_id import runtime_thread_id

logger = logging.getLogger(__name__)

_UPLOADS_PREFIX = "/mnt/user-data/uploads/"
_NOTES_DIRNAME = "document-analysis"


def _resolve_user_id(runtime: Runtime | None) -> str:
    if runtime is None:
        return get_effective_user_id()
    from deerflow.runtime.user_context import resolve_runtime_user_id

    return resolve_runtime_user_id(runtime) or get_effective_user_id()


def _filename_from(path: str) -> str | None:
    """Reduce a caller-supplied path to a single filename inside uploads.

    Accepts the virtual upload path or a bare name and rejects anything that
    would escape the uploads directory — the tool reads whatever it is pointed
    at, so the containment check belongs here rather than in the caller.
    """
    candidate = path.strip()
    if not candidate:
        return None
    if candidate.startswith(_UPLOADS_PREFIX):
        candidate = candidate[len(_UPLOADS_PREFIX) :]
    candidate = candidate.lstrip("/")
    name = Path(candidate).name
    if not name or name != candidate or name in {".", ".."}:
        return None
    return name


def _open_upload(path: Path) -> BinaryIO:
    """Open a file of the uploads folder without following a link, at the file or at the folder."""
    folder = _StorageDir.open(str(path.parent), create=False)
    try:
        return folder.open_read(path.name)
    finally:
        folder.close()


def _capture_upload(upload: Path, copy: Path) -> tuple[int, ...] | None:
    """Worker-thread: copy *upload* to *copy* and return the version that was read.

    ``None`` when it is missing or not a regular file of the uploads folder.
    """
    try:
        source = _open_upload(upload)
    except (FileNotFoundError, ValueError):  # ValueError: a name no file can have
        return None
    except OSError:
        logger.warning("Could not open %s as a regular file of the uploads folder", upload, exc_info=True)
        return None
    with source:
        copy.parent.mkdir(exist_ok=True)
        with copy.open("wb") as target:
            shutil.copyfileobj(source, target)
        return _file_version(os.fstat(source.fileno()))


def _file_version(stat: os.stat_result) -> tuple[int, ...]:
    """What tells one version of a file from the next; any write changes it."""
    return stat.st_dev, stat.st_ino, stat.st_size, stat.st_mtime_ns, stat.st_ctime_ns


def _read_companion(upload: Path) -> str | None:
    """Worker-thread: the text of the Markdown recorded as the conversion of *upload*."""
    companion = resolve_companion(upload)
    if companion is None:
        return None
    try:
        with io.TextIOWrapper(_open_upload(companion), encoding="utf-8", errors="replace") as text:
            return text.read()
    except OSError:
        logger.warning("Could not read the conversion of %s; converting it again", upload.name, exc_info=True)
        return None


def _convert_upload(upload: Path, copy: Path, version: tuple[int, ...]) -> str | None:
    """Worker-thread: convert *copy*, keep the Markdown beside *upload*, return the text.

    A file that already has the companion's name can be the user's own. So the
    conversion is written beside the private copy first and published from there
    without replacing anything; the record then names the file it became.
    """
    output = copy.with_suffix(".md")
    if asyncio.run(convert_file_to_markdown(copy, output_path=output)) is None:
        return None
    try:
        with upload_copy_lock(upload.parent):
            # A conversion can take minutes. The record holds the file as it is
            # now, so a document replaced in the meantime would keep the old
            # text. A second question asked at the same time keeps nothing
            # either, or each one would leave its own copy.
            if _file_version(upload.stat(follow_symlinks=False)) == version and resolve_companion(upload) is None:
                companion = publish_upload_copy(upload.parent, output.name, output, claim_seed=output.name, seen_names=set())
                register_companion(upload, companion)
                # The second name convert_file_to_markdown gives a conversion,
                # left out when it is taken or too long.
                with suppress(FileExistsError, ValueError):
                    copy_upload_file_no_replace(upload.parent, f"{upload.name}.md", output)
    except (OSError, ValueError):
        logger.warning("Could not keep the conversion of %s; the next question converts it again", upload.name, exc_info=True)
    return output.read_text(encoding="utf-8")


def _model_for(name: str | None, app_config: Any):
    from deerflow.models import create_chat_model

    return create_chat_model(name, app_config=app_config)


def _reader_model_name(app_config: Any) -> str | None:
    configured = app_config.documents.model_name
    if configured is None and app_config.models:
        return app_config.models[0].name
    return configured


def _vision_model_name(app_config: Any) -> str | None:
    configured = app_config.documents.ocr.model_name
    if configured:
        return configured
    for entry in app_config.models or []:
        if getattr(entry, "supports_vision", False):
            return entry.name
    return None


def _write_notes(result: AnalysisResult, outputs_dir: Path, source_name: str) -> str | None:
    """Persist the per-part notes and return the virtual path to them.

    A resumed call (``start_part`` > 1) writes its own file: overwriting the
    first pass's notes would destroy the only record of the pages it read.
    """
    suffix = f".from-part-{result.start_part}" if result.start_part > 1 else ""
    name = f"{source_name}{suffix}.notes.md"
    body = "\n\n".join(note.render() for note in result.notes)
    text = f"# Notes for {source_name}\n\n{result.coverage_line()}\n\n{body}\n"
    # The sandbox can write to outputs too. A link at the notes' name is replaced
    # and one at their folder is refused, so neither leads to another file.
    if not _write_restored_output(str(outputs_dir / _NOTES_DIRNAME / name), text.encode("utf-8")):
        logger.warning("Could not write analysis notes for %s", source_name)
        return None
    return f"/mnt/user-data/outputs/{_NOTES_DIRNAME}/{name}"


async def _analyze_document_impl(
    path: str,
    question: str,
    max_pages: int | None = None,
    start_part: int | None = None,
    runtime: Runtime | None = None,
    *,
    _paths: Any | None = None,
    _app_config: Any | None = None,
) -> str:
    """Core implementation — testable without the @tool wrapper."""
    from deerflow.config.app_config import get_app_config

    app_config = _app_config or get_app_config()
    settings = app_config.documents

    thread_id = runtime_thread_id(runtime, ambient=True)
    if thread_id is None:
        return "Error: no thread context is available, so uploaded files cannot be located."

    filename = _filename_from(path)
    if filename is None:
        return f"Error: {neutralize_untrusted_tags(path)!r} is not a file in /mnt/user-data/uploads/."

    user_id = _resolve_user_id(runtime)
    paths = _paths or get_paths()
    upload = paths.sandbox_uploads_dir(thread_id, user_id=user_id) / filename

    # Fork: a free run may work while the spend cap is used up, but the config
    # picks the models here, and one call can read a whole book before the in-run
    # cap sees it. So neither they nor their fallbacks may cost money then
    # (FORK.md §10).
    reader_model_name = _reader_model_name(app_config)
    free_models_only = spend_window_used_up(getattr(runtime, "context", None))
    if free_models_only:
        app_config = without_priced_fallbacks(app_config)
        if is_priced_model(app_config.models, reader_model_name):
            return (
                f"Error: the spend cap is used up, and {reader_model_name}, the model that reads documents, costs money, so nothing was read. "
                "Read the file yourself with `read_file` and `grep`, or ask the user to set `documents.model_name` to a model without a price."
            )

    private_dir = Path(await run_file_io(tempfile.mkdtemp, prefix="deerflow-analyze-"))
    try:
        copy = private_dir / "upload" / filename
        version = await await_drained(run_file_io(_capture_upload, upload, copy))
        if version is None:
            return f"Error: {neutralize_untrusted_tags(filename)} is not in this thread's uploads."

        # 1. Get Markdown for the document: an existing companion, a fresh
        #    conversion, or the file itself when it is already text.
        try:
            text, origin = await _load_text(upload, copy, version)
        except UnreadableDocument as refusal:
            return f"{neutralize_untrusted_tags(filename)} was not read: {neutralize_untrusted_tags(str(refusal))}. Ask the user to upload the document itself."

        quality = assess_extraction(text)
        ocr_note = ""
        # 2. A missing text layer is not a short document — it is a scan. Route it
        #    through page images before concluding anything about the content.
        if quality.is_sparse and upload.suffix.lower() == ".pdf":
            text, ocr_note = await _ocr_text(upload, copy, private_dir, app_config, max_pages, free_models_only=free_models_only)
            origin = "OCR transcript of the page images"
            if not text.strip():
                return f"{quality.describe()} {ocr_note}".strip()
    finally:
        await run_file_io(shutil.rmtree, private_dir, ignore_errors=True)

    if not text.strip():
        return f"{neutralize_untrusted_tags(filename)} contains no readable text. {quality.describe()}"

    # 3. Map-reduce over the text, with the chunk size set by the model that
    #    will actually read it.
    model = _model_for(reader_model_name, app_config)
    result = await analyze_document_text(
        text,
        question,
        model,
        budget=resolve_context_budget(model, app_config),
        max_chunk_chars=settings.max_chunk_chars,
        max_chunks=settings.max_chunks,
        start_part=start_part or 1,
        concurrency=settings.concurrency,
        choose_parts=settings.choose_parts and start_part is None,
    )

    outputs_dir = paths.sandbox_outputs_dir(thread_id, user_id=user_id)
    notes_path = await await_drained(run_file_io(_write_notes, result, outputs_dir, filename))

    answer = result.answer
    if len(answer) > settings.answer_max_chars:
        answer = answer[: settings.answer_max_chars] + "\n\n[answer truncated]"

    lines = [answer, "", f"— source: {neutralize_untrusted_tags(filename)} ({neutralize_untrusted_tags(origin)}); {result.coverage_line()}."]
    if ocr_note:
        lines.append(f"— {ocr_note}")
    if notes_path:
        lines.append(f"— per-part notes: {notes_path}")
    return "\n".join(lines)


async def _load_text(upload: Path, copy: Path, version: tuple[int, ...]) -> tuple[str, str]:
    """Return the document's Markdown and a short description of where it came from."""
    # The ownership record, never a file name: report.md beside report.pdf can
    # be the user's own. An upload converted before the record existed has none
    # and is converted once more.
    companion = await run_file_io(_read_companion, upload)
    if companion is not None:
        return companion, "converted Markdown"

    # HTML, EPUB and zip are converted in memory, never into a companion beside
    # the upload: a companion would be reused as the document on every later
    # read, and its name could collide with a file the user uploaded.
    if copy.suffix.lower() in CONTAINER_SUFFIXES:
        return await await_drained(asyncio.to_thread(read_container_text, copy))

    if copy.suffix.lower() in CONVERTIBLE_EXTENSIONS:
        converted = await await_drained(asyncio.to_thread(_convert_upload, upload, copy, version))
        return (converted, "converted Markdown") if converted is not None else ("", "conversion failed")

    return await await_drained(run_file_io(copy.read_text, encoding="utf-8", errors="replace")), "plain text"


async def _ocr_text(
    upload: Path,
    copy: Path,
    private_dir: Path,
    app_config: Any,
    max_pages: int | None,
    *,
    free_models_only: bool = False,
) -> tuple[str, str]:
    """Transcribe a scanned PDF, returning the text and a note about the attempt.

    The page images and the working copy of the transcript stay in *private_dir*;
    the transcript is kept beside the upload as ``<name>.ocr.md``.
    """
    ocr_settings = app_config.documents.ocr
    if not ocr_settings.enabled:
        return "", "OCR is disabled (`documents.ocr.enabled`), so a scanned document cannot be read."

    vision_model_name = _vision_model_name(app_config)
    if vision_model_name is None:
        return "", "no vision-capable model is configured, so the scanned pages cannot be transcribed. Add a model with `supports_vision: true`."
    if free_models_only and is_priced_model(app_config.models, vision_model_name):
        return "", f"the spend cap is used up, and the vision model {vision_model_name} costs money, so the scanned pages were not transcribed. `documents.ocr.model_name` can name a model without a price."

    try:
        model = _model_for(vision_model_name, app_config)
    except Exception:
        logger.exception("Could not build the OCR vision model %s", vision_model_name)
        return "", f"the configured vision model ({vision_model_name}) could not be loaded."

    kept_transcript = upload.with_name(upload.name + ".ocr.md")
    transcript = private_dir / "transcript.md"
    await await_drained(run_file_io(_capture_upload, kept_transcript, transcript))
    try:
        result = await ocr_pdf_to_markdown(
            copy,
            model,
            work_dir=private_dir / "pages",
            cache_path=transcript,
            dpi=ocr_settings.dpi,
            max_pages=min(max_pages, ocr_settings.max_pages) if max_pages else ocr_settings.max_pages,
            concurrency=ocr_settings.concurrency,
        )
    except RuntimeError as exc:
        return "", str(exc)
    except Exception:
        logger.exception("OCR failed for %s", upload.name)
        return "", "the OCR pass failed; see the Gateway log."
    if result.cache_path is not None and not result.from_cache:
        # Replaces a link at this name instead of writing through it.
        if not await await_drained(run_file_io(_write_restored_output, str(kept_transcript), result.text.encode("utf-8"))):
            logger.warning("Could not keep the OCR transcript of %s; the next question transcribes it again", upload.name)

    note = f"text layer was empty, so {result.pages_transcribed} page(s) were transcribed with {vision_model_name}"
    if result.pages_failed:
        note += f" ({result.pages_failed} page(s) could not be transcribed)"
    return result.text, note


@tool(parse_docstring=False)
async def analyze_document(
    runtime: Runtime,
    path: Annotated[str, "The uploaded file to analyse, e.g. '/mnt/user-data/uploads/report.pdf' or just 'report.pdf'."],
    question: Annotated[str, "What you need to know from the document. Be specific: the parts to read are chosen by it, and each is read against it."],
    max_pages: Annotated[int | None, "For scanned PDFs only: cap how many pages are transcribed. Omit to use the configured limit."] = None,
    start_part: Annotated[
        int | None,
        # The first sentence is all that a small local window gets to see (FORK.md §47).
        "Omit it to let the tool choose the parts by their headings. A number reads every part from that 1-based part on: 1 reads the whole document, and a coverage line that stopped early names the part to continue from.",
    ] = None,
) -> str:
    """Answer a question about a document that is too large to read into context.

    The document is split into parts sized for the model reading them. When its
    headings show where the answer can be, only those parts are read; otherwise
    all of them. Scanned PDFs (no text layer) are transcribed from page images
    first, then summarised. HTML and EPUB books are read as Markdown, and a .zip
    is read through the text and HTML documents inside it.

    The reply ends with a coverage line naming the parts and pages that were
    actually read, and what was skipped. An answer covers those pages and
    nothing more. When parts were skipped and the answer is incomplete, call
    again with ``start_part=1`` to read every part. After a stop at the part
    limit, call again with the ``start_part`` the line names.

    Use this tool when:
    - the document is long (tens of pages or more) and the question spans it,
      rather than pointing at one known section;
    - `read_file` returned little or nothing for a PDF, which means the text
      layer is missing and the pages need to be looked at as images;
    - you are working on a model with a small context window.

    Skip this tool when:
    - you already know which section answers the question — `grep` for it and
      `read_file` that range, which is one call instead of many;
    - the document is short enough to read directly.
    """
    return await _analyze_document_impl(path=path, question=question, max_pages=max_pages, start_part=start_part, runtime=runtime)
