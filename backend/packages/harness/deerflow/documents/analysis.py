"""Map-reduce analysis over a document that does not fit in the context window.

The agent loop asks a model to navigate a long document itself: read the
outline, grep, read a range, synthesise. That is a multi-step tool-use loop, and
it is the first capability a small quantized model loses under long input — so
the documents that most need help are exactly the ones where the navigation
breaks down.

This module inverts that. The document is split into chunks sized for the
serving model (:mod:`deerflow.documents.chunking`), each chunk is read on its
own against the question, and the notes are combined in a separate pass. No
model call ever sees more than one chunk, so "can this model hold 200 pages?"
(no) becomes "can it handle a few pages at a time?" (yes, reliably).

The reduce is **hierarchical**: when the notes themselves outgrow the window
they are combined in rounds until one answer remains. Without that, a long
document simply moves the overflow from the map stage to the reduce stage.

Reading every part is the default of this module. A caller can ask it to choose
the parts from the document's outline first (:mod:`deerflow.documents.selection`).
"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Iterable
from dataclasses import dataclass, field

from deerflow.documents.chunking import DocumentChunk, chunk_document, group_by_size
from deerflow.documents.extraction import count_page_anchors, last_page_in
from deerflow.documents.selection import choose_parts as choose_from_outline
from deerflow.utils.context_budget import ContextBudget, chunk_chars_for

logger = logging.getLogger(__name__)

# A chunk that contributes nothing must say so in one unmistakable token, or
# every irrelevant chunk contributes a paragraph of "this section does not
# discuss..." and the reduce stage drowns in it.
NOTHING_RELEVANT = "NOTHING RELEVANT"

MAP_PROMPT = """You are reading ONE PART of a long document in order to answer a question about the whole.

Question: {question}

Part: {label}
--- BEGIN PART ---
{chunk}
--- END PART ---

Write down only what this part contributes to the answer. Quote exact figures and wording where they matter, and cite the page number when the part shows one. Do not speculate about what other parts might say.

If this part contributes nothing to the question, reply with exactly: {nothing_relevant}"""

REDUCE_PROMPT = """You are combining notes taken from separate parts of ONE long document in order to answer a question.

Question: {question}

--- BEGIN NOTES ---
{notes}
--- END NOTES ---

Answer the question from these notes alone, keeping page citations where the notes carry them. If the notes do not contain the answer, say so plainly and describe what they do cover — do not fill the gap from your own knowledge."""

MERGE_PROMPT = """You are consolidating notes taken from separate parts of ONE long document. There are too many notes to use at once, so this is an intermediate step.

Question the notes are being collected for: {question}

--- BEGIN NOTES ---
{notes}
--- END NOTES ---

Merge these into a single set of notes that preserves every fact, figure and page citation relevant to the question. Do not answer the question yet, and do not add anything the notes do not contain."""

# Failure marker for a chunk whose model call failed, so a gap in coverage is
# visible in the notes instead of silently narrowing the answer.
FAILED_NOTE = "[this part could not be read]"

# A list of part or page ranges in the coverage line stops after this many, so a
# scattered choice on a long document does not fill the agent's context.
MAX_RANGES_SHOWN = 12


def _ranges(noun: str, spans: Iterable[tuple[int, int]]) -> str:
    """Render number spans as ``parts 1-3, 7``, with touching spans joined."""
    joined: list[tuple[int, int]] = []
    for first, last in sorted(spans):
        if joined and first <= joined[-1][1] + 1:
            joined[-1] = (joined[-1][0], max(joined[-1][1], last))
        else:
            joined.append((first, last))
    shown = [str(first) if first == last else f"{first}-{last}" for first, last in joined[:MAX_RANGES_SHOWN]]
    if len(joined) > MAX_RANGES_SHOWN:
        shown.append(f"and {len(joined) - MAX_RANGES_SHOWN} more ranges")
    one = len(joined) == 1 and joined[0][0] == joined[0][1]
    return f"{noun}{'' if one else 's'} {', '.join(shown)}" if shown else ""


@dataclass(frozen=True)
class ChunkNote:
    """What one chunk contributed."""

    chunk: DocumentChunk
    text: str
    failed: bool = False

    @property
    def relevant(self) -> bool:
        return not self.failed and bool(self.text.strip()) and NOTHING_RELEVANT not in self.text.upper()

    def render(self) -> str:
        return f"[{self.chunk.label}]\n{self.text.strip()}"


@dataclass
class AnalysisResult:
    """The answer, and an honest account of how much of the document produced it."""

    answer: str
    notes: list[ChunkNote] = field(default_factory=list)
    chunks_total: int = 0
    chunks_read: int = 0
    chunks_failed: int = 0
    chunks_relevant: int = 0
    reduce_rounds: int = 0
    truncated: bool = False
    # Where in the document the parts that were read actually sit. "Parts" is a
    # coordinate only this module can see; pages are the one a reader can check
    # against the document in front of them.
    start_part: int = 1
    first_page: int | None = None
    last_page: int | None = None
    pages_total: int | None = None
    # The part to resume from when ``max_chunks`` stopped the read early. A cap
    # that silently returns a prefix is the failure this field exists to make
    # impossible: the caller is told the document continues and where.
    next_part: int | None = None
    # The reduce stage ran out of merge rounds and dropped notes to fit. Read
    # content that never reached the answer is a coverage gap like any other.
    notes_truncated: bool = False
    # The parts the outline choice named, or None when every part was to be
    # read. The parts read are then not one stretch: ``notes`` says which ones.
    chosen: tuple[int, ...] | None = None
    # Nothing came from the chosen parts, so this call read others as well.
    widened: bool = False

    @property
    def parts_unread(self) -> int:
        """Parts after the ones this call read, i.e. what a resume would cover.

        After a choice from the outline: every part that was not read.
        """
        if self.chosen is not None:
            return self.chunks_total - self.chunks_read
        return max(0, self.chunks_total - (self.start_part - 1 + self.chunks_read))

    def _chosen_coverage(self) -> tuple[str, str]:
        """What was read and what was not, for a read that is not one stretch."""
        read = [note.chunk for note in self.notes]
        line = ", chosen from the outline" if not self.widened else ""
        line += f": {_ranges('part', ((chunk.index, chunk.index) for chunk in read))}"
        pages = []
        for chunk in read:
            if chunk.start_page is not None:
                first, last = sorted((chunk.start_page, last_page_in(chunk.text) or chunk.start_page))
                pages.append((first, last))
        if pages:
            line += f" ({_ranges('page', pages)}" + (f" of {self.pages_total})" if self.pages_total else ")")
        numbers = {chunk.index for chunk in read}
        return line, _ranges("part", ((part, part) for part in range(1, self.chunks_total + 1) if part not in numbers))

    def _page_span(self) -> str | None:
        if self.first_page is None:
            return None
        span = f"pages {self.first_page}"
        if self.last_page is not None and self.last_page != self.first_page:
            span += f"-{self.last_page}"
        if self.pages_total:
            span += f" of {self.pages_total}"
        return span

    def coverage_line(self) -> str:
        """One line stating what was actually read — never implied, always said."""
        parts = [f"read {self.chunks_read} of {self.chunks_total} parts"]
        not_read = ""
        if self.chosen is not None:
            read, not_read = self._chosen_coverage()
            parts[0] += read
        elif span := self._page_span():
            parts.append(span)
        if self.widened:
            parts.append(f"nothing came from the parts chosen from the outline, so {'others were' if not_read else 'the rest was'} read too")
        if self.chunks_relevant:
            parts.append(f"{self.chunks_relevant} contributed")
        if self.chunks_failed:
            parts.append(f"{self.chunks_failed} could not be read")
        if self.notes_truncated:
            parts.append("the notes did not all fit the final synthesis, so some of what was read is not in this answer")
        if not_read:
            parts.append(f"not read: {not_read}")
        if self.truncated:
            detail = "stopped early at the configured part limit"
            if self.next_part is not None:
                detail += f" — {self.parts_unread} part(s) are still unread; call this tool again with start_part={self.next_part} to continue"
            parts.append(detail)
        if not_read and not self.widened:
            parts.append("if the answer is incomplete, call this tool again with start_part=1 to read every part")
        return "; ".join(parts)


def response_text(response) -> str:
    """The text of a model reply, its content blocks joined without a separator."""
    content = getattr(response, "content", response)
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return "".join(part.get("text", "") for part in content if isinstance(part, dict))
    return str(content)


async def _ask(model, prompt: str) -> str | None:
    from langchain_core.messages import HumanMessage

    try:
        response = await model.ainvoke([HumanMessage(content=prompt)])
    except Exception:
        logger.exception("Document analysis model call failed")
        return None
    text = response_text(response).strip()
    return text or None


async def map_chunks(model, chunks: list[DocumentChunk], question: str, *, concurrency: int = 2) -> list[ChunkNote]:
    """Read each chunk on its own and note what it contributes."""
    semaphore = asyncio.Semaphore(max(1, concurrency))

    async def _one(chunk: DocumentChunk) -> ChunkNote:
        async with semaphore:
            prompt = MAP_PROMPT.format(question=question, label=chunk.label, chunk=chunk.text, nothing_relevant=NOTHING_RELEVANT)
            answer = await _ask(model, prompt)
        if answer is None:
            return ChunkNote(chunk=chunk, text=FAILED_NOTE, failed=True)
        return ChunkNote(chunk=chunk, text=answer)

    return list(await asyncio.gather(*(_one(chunk) for chunk in chunks)))


async def reduce_notes(model, rendered: list[str], question: str, *, limit: int, max_rounds: int = 4, concurrency: int = 1) -> tuple[str | None, int, bool]:
    """Combine notes into one answer, merging in rounds when they do not fit.

    The groups of one round do not depend on each other, so they run up to
    ``concurrency`` at a time and keep their order.

    Returns the answer, the number of intermediate merge rounds it took, and
    whether notes had to be dropped to fit the window. That last flag is the
    point: the truncation used to be marked only inside the prompt the model
    saw, so content that was read but never reached the answer was invisible to
    the caller — a partial read that reads as complete.
    """
    semaphore = asyncio.Semaphore(max(1, concurrency))

    async def _merge(group: list[str]) -> str:
        notes = "\n\n".join(group)
        async with semaphore:
            summary = await _ask(model, MERGE_PROMPT.format(question=question, notes=notes))
        return summary if summary is not None else notes[:limit]

    rounds = 0
    while rounds < max_rounds:
        groups = group_by_size(rendered, limit)
        if len(groups) <= 1:
            break
        rendered = list(await asyncio.gather(*(_merge(group) for group in groups)))
        rounds += 1

    notes = "\n\n".join(rendered)
    notes_truncated = len(notes) > limit
    if notes_truncated:
        # Every merge round is spent and it still does not fit: truncate rather
        # than send a prompt the model will reject or silently cut from the head.
        notes = notes[:limit] + "\n\n[notes truncated to fit the model's context]"
    return await _ask(model, REDUCE_PROMPT.format(question=question, notes=notes)), rounds, notes_truncated


async def analyze_document_text(
    text: str,
    question: str,
    model,
    *,
    budget: ContextBudget | None = None,
    chunk_chars: int | None = None,
    max_chunk_chars: int | None = None,
    max_chunks: int | None = None,
    start_part: int = 1,
    concurrency: int = 2,
    choose_parts: bool = False,
) -> AnalysisResult:
    """Answer *question* about *text* without ever holding all of it in context.

    ``max_chunk_chars`` caps the derived size however large the window is: a
    128K-window model would otherwise be handed ~55K tokens per map call, which
    is well past where long-input accuracy starts degrading regardless of what
    the window advertises.

    ``start_part`` is the 1-based part to begin at. ``max_chunks`` bounds cost,
    and on a small-window model it binds hard — a 300-page PDF chunks into 150
    parts against an 8K window, so a cap of 60 reads the first 40% of the
    document and nothing else. That prefix is a real answer to a different
    question, so the result says which pages it covers and which part to resume
    from, and this argument is how the caller resumes.

    ``choose_parts`` lets the model name the parts to read from the document's
    outline first. Every part is read when the outline does not help, and the
    others are read too when nothing came from the chosen ones, so a wrong choice
    costs time and not the answer. It has no effect on a resumed read.
    """
    size = chunk_chars if chunk_chars is not None else chunk_chars_for(budget, maximum=max_chunk_chars)
    chunks = chunk_document(text, chunk_chars=size)
    if not chunks:
        return AnalysisResult(answer="The document is empty — there is nothing to analyse.")

    total = len(chunks)
    pages_total = count_page_anchors(text) or None
    start = min(max(1, start_part), total)
    limit = max_chunks if max_chunks is not None else total
    chosen = None
    if choose_parts and start == 1:
        chosen = await choose_from_outline(lambda prompt: _ask(model, prompt), chunks, text, question, size=size, concurrency=concurrency)

    async def _read(numbers: list[int]) -> list[ChunkNote]:
        return await map_chunks(model, [chunks[number - 1] for number in numbers], question, concurrency=concurrency)

    wanted = list(chosen or range(start, total + 1))
    notes = await _read(wanted[:limit])
    unread = wanted[limit:]
    widened = False
    if chosen and not unread and not any(note.relevant for note in notes):
        others = [number for number in range(1, total + 1) if number not in chosen]
        room = limit - len(notes)
        notes = sorted(notes + await _read(others[:room]), key=lambda note: note.chunk.index)
        unread = others[room:]
        widened = room > 0

    relevant = [note for note in notes if note.relevant]
    failed = sum(1 for note in notes if note.failed)
    truncated = bool(unread)

    common = {
        "notes": notes,
        "chunks_total": total,
        "chunks_read": len(notes),
        "chunks_failed": failed,
        "truncated": truncated,
        "start_part": start,
        # Page coordinates of what this call actually read. Reported whether or
        # not anything was found: "pages 1-120 of 300 say nothing about X" is a
        # useful answer, and "nothing about X" on its own is a misleading one.
        "first_page": notes[0].chunk.start_page if notes else None,
        "last_page": last_page_in(notes[-1].chunk.text) if notes else None,
        "pages_total": pages_total,
        "next_part": unread[0] if unread else None,
        "chosen": chosen,
        "widened": widened,
    }

    if not relevant:
        answer = "Nothing in the parts that were read addresses this question."
        if failed:
            answer += f" {failed} of {len(notes)} parts could not be read, so the document may still contain an answer."
        if truncated:
            answer += " The read also stopped at the configured part limit, so the rest of the document is unexamined."
        return AnalysisResult(answer=answer, chunks_relevant=0, **common)

    # The reduce prompt has to hold the notes plus its own instructions, so it
    # gets the same per-call budget the map stage used.
    answer, rounds, notes_truncated = await reduce_notes(model, [note.render() for note in relevant], question, limit=size, concurrency=concurrency)
    return AnalysisResult(
        answer=answer if answer is not None else "The final synthesis step failed; the per-part notes are preserved below.",
        chunks_relevant=len(relevant),
        reduce_rounds=rounds,
        notes_truncated=notes_truncated,
        **common,
    )
