"""Deterministic capture and rendering for loaded skill files."""

from __future__ import annotations

import logging
import posixpath
import re
from collections.abc import Collection, Mapping
from html import escape
from typing import Any, TypedDict

import yaml
from langchain_core.messages import AIMessage, AnyMessage, ToolMessage

from deerflow.agents.thread_state import _SKILL_DESCRIPTION_MAX_CHARS, _SKILL_PAGES_MAX_ENTRIES, SKILL_PAGES_UPDATE_OP, SkillEntry, _normalize_skill_pages, normalize_skill_page

_SKILL_FILE_NAME = "SKILL.md"
# `\ufeff` is the UTF-8 byte-order mark a Windows-saved SKILL.md can carry. The loader and
# validator already tolerate it (see `deerflow.skills.frontmatter._FRONTMATTER_RE`); without it
# here the match fails on the leading marker and the captured description comes back empty.
_FRONT_MATTER_RE = re.compile(r"^\ufeff?---\s*\n(.*?)\n---\s*\n", re.DOTALL)
SKILL_CONTEXT_ENTRY_KEY = "skill_context_entry"
# Stamped instead of SKILL_CONTEXT_ENTRY_KEY when the read SKILL.md belongs to
# a skill whose action-scoped ``skill:activate`` decision is denied: the file
# content was served (Layer 1 visibility allows it) but the skill must not
# activate — no durable skill_context entry or secret binding.
# extract_skills uses it to skip the entry without the "missing skill read
# metadata" warning that an unstamped read would otherwise produce.
SKILL_CONTEXT_DENIED_KEY = "skill_context_denied"
# Stamped on a successful read of any other file under the skills root, such
# as a skill's ``references/*.md``: ``{"path": <normalized path>}``. Capture
# records it on the entry of the skill whose folder holds it (roadmap item 79,
# A5), so the reminder can name the pages read once compaction removes them.
SKILL_PAGE_READ_KEY = "skill_page_read"
# Opens the pages list after an entry's path in the rendered reminder. The
# visibility filter cuts it off again to find the path it decides on.
SKILL_PAGES_SUFFIX_OPEN = " (pages read: "
logger = logging.getLogger(__name__)


class SkillEntryMetadata(TypedDict):
    path: str
    description: str


def _tool_call_name(tool_call: dict[str, Any]) -> str:
    name = tool_call.get("name")
    if isinstance(name, str):
        return name
    function = tool_call.get("function")
    if isinstance(function, dict) and isinstance(function.get("name"), str):
        return function["name"]
    return ""


def _tool_call_id(tool_call: dict[str, Any]) -> str | None:
    tool_call_id = tool_call.get("id")
    return str(tool_call_id) if tool_call_id else None


def _tool_call_path(tool_call: dict[str, Any]) -> str | None:
    args = tool_call.get("args")
    if not isinstance(args, dict):
        return None
    for key in ("path", "file_path", "filepath"):
        value = args.get(key)
        if isinstance(value, str) and value:
            return value
    return None


def _normalize_under_root(path: str, normalized_root: str) -> str | None:
    normalized = posixpath.normpath(path)
    if normalized == normalized_root or normalized.startswith(normalized_root + "/"):
        return normalized
    return None


def _is_skill_file(path: str) -> bool:
    return posixpath.basename(path) == _SKILL_FILE_NAME


def _skill_name_from_path(skill_md_path: str) -> str:
    """Derive the skill name from the directory containing SKILL.md."""
    return posixpath.basename(posixpath.dirname(skill_md_path))


def _parse_description(content: str) -> str:
    """Extract frontmatter description from already-read SKILL.md content."""
    match = _FRONT_MATTER_RE.match(content)
    if not match:
        return ""
    try:
        metadata = yaml.safe_load(match.group(1))
    except yaml.YAMLError:
        return ""
    if not isinstance(metadata, dict):
        return ""
    description = metadata.get("description")
    if not isinstance(description, str):
        return ""
    return " ".join(description.split())[:_SKILL_DESCRIPTION_MAX_CHARS]


def _is_tool_error_text(content: str) -> bool:
    return content.lstrip().startswith("Error:")


def build_skill_entry_metadata_from_read(
    path: str,
    content: str,
    *,
    skills_root: str,
) -> SkillEntryMetadata | None:
    normalized_root = posixpath.normpath(skills_root.rstrip("/") or "/")
    normalized_path = _normalize_under_root(path, normalized_root)
    if normalized_path is None or not _is_skill_file(normalized_path) or _is_tool_error_text(content):
        return None
    return {
        "path": normalized_path,
        "description": _parse_description(content),
    }


def build_skill_page_read_metadata(path: str, content: str, *, skills_root: str) -> dict[str, str] | None:
    """The page-read stamp for a successful read of a non-``SKILL.md`` file under the skills root."""
    normalized_root = posixpath.normpath(skills_root.rstrip("/") or "/")
    normalized_path = _normalize_under_root(path, normalized_root)
    if normalized_path is None or normalized_path == normalized_root or _is_skill_file(normalized_path) or _is_tool_error_text(content):
        return None
    return {"path": normalized_path}


def read_skill_page_path(additional_kwargs: Mapping[str, object] | None) -> str | None:
    if not additional_kwargs:
        return None
    raw = additional_kwargs.get(SKILL_PAGE_READ_KEY)
    if not isinstance(raw, Mapping):
        return None
    path = raw.get("path")
    return path if isinstance(path, str) and path else None


def read_skill_entry_metadata(additional_kwargs: Mapping[str, object] | None) -> SkillEntryMetadata | None:
    if not additional_kwargs:
        return None
    raw = additional_kwargs.get(SKILL_CONTEXT_ENTRY_KEY)
    if not isinstance(raw, Mapping):
        return None
    path = raw.get("path")
    description = raw.get("description")
    if not isinstance(path, str):
        return None
    return {
        "path": path,
        "description": " ".join(description.split())[:_SKILL_DESCRIPTION_MAX_CHARS] if isinstance(description, str) else "",
    }


def _escape_context_text(value: object) -> str:
    return escape(str(value), quote=False)


def extract_skills(
    messages: list[AnyMessage],
    *,
    skills_root: str,
    read_tool_names: Collection[str],
) -> list[SkillEntry]:
    """Enumerate skill-file reads (AI read_file call + paired ToolMessage result).

    A result pairs only with a read call from the nearest preceding AIMessage,
    because tool-call ids are unique per response, not per conversation; a
    result that ended up non-adjacent to its call is dropped.
    """
    normalized_root = posixpath.normpath(skills_root.rstrip("/") or "/")
    read_names = frozenset(read_tool_names)

    entries: list[SkillEntry] = []
    # Tool-call ids are unique per assistant response, not per conversation, so
    # this map is rebuilt from each AIMessage's own calls and a ToolMessage is
    # resolved against the nearest preceding response — the pairing rule
    # ``tool_call_args.pair_tool_call_results`` applies. A single map for the
    # whole conversation let a later read overwrite an earlier read that reused
    # the same id, which dropped the earlier skill from the ledger and logged a
    # mismatch for a read that was correct.
    skill_paths_by_id: dict[str, str] = {}
    for index, message in enumerate(messages):
        if isinstance(message, AIMessage):
            skill_paths_by_id = {}
            for tool_call in message.tool_calls or []:
                if _tool_call_name(tool_call) not in read_names:
                    continue
                tool_call_id = _tool_call_id(tool_call)
                raw_path = _tool_call_path(tool_call)
                path = _normalize_under_root(raw_path, normalized_root) if raw_path else None
                if tool_call_id and path and _is_skill_file(path):
                    skill_paths_by_id[tool_call_id] = path
            continue
        if not isinstance(message, ToolMessage):
            continue
        if getattr(message, "status", "success") == "error":
            continue
        tool_call_id = str(message.tool_call_id) if message.tool_call_id else ""
        expected_path = skill_paths_by_id.get(tool_call_id)
        if expected_path is None:
            continue
        if (message.additional_kwargs or {}).get(SKILL_CONTEXT_DENIED_KEY):
            # The skill:activate decision denied this read's skill — the
            # middleware stamped the denial instead of entry metadata on
            # purpose, so this is not the "missing metadata" bug shape.
            continue
        metadata = read_skill_entry_metadata(message.additional_kwargs)
        if metadata is None:
            content = message.content if isinstance(message.content, str) else ""
            if not _is_tool_error_text(content):
                logger.warning("missing skill read metadata: tool_call_id=%s path=%s", tool_call_id, expected_path)
            continue
        if metadata["path"] != expected_path:
            logger.warning(
                "mismatched skill read metadata: tool_call_id=%s expected_path=%s metadata_path=%s",
                tool_call_id,
                expected_path,
                metadata["path"],
            )
            continue
        entries.append(
            {
                "name": _skill_name_from_path(expected_path),
                "path": expected_path,
                "description": metadata["description"],
                "loaded_at": index,
            }
        )
    return entries


def extract_skill_pages(
    messages: list[AnyMessage],
    *,
    skills_root: str,
    read_tool_names: Collection[str],
) -> list[tuple[str, str]]:
    """``(path, tool_call_id)`` of each successful page read, in message order.

    A page read is a read call for a file under the skills root other than a
    ``SKILL.md`` whose result carries the page stamp for the same path. It
    pairs with the nearest preceding AIMessage, as ``extract_skills`` does.
    """
    normalized_root = posixpath.normpath(skills_root.rstrip("/") or "/")
    read_names = frozenset(read_tool_names)
    reads: list[tuple[str, str]] = []
    page_paths_by_id: dict[str, str] = {}
    for message in messages:
        if isinstance(message, AIMessage):
            page_paths_by_id = {}
            for tool_call in message.tool_calls or []:
                if _tool_call_name(tool_call) not in read_names:
                    continue
                tool_call_id = _tool_call_id(tool_call)
                raw_path = _tool_call_path(tool_call)
                path = _normalize_under_root(raw_path, normalized_root) if raw_path else None
                if tool_call_id and path and path != normalized_root and not _is_skill_file(path):
                    page_paths_by_id[tool_call_id] = path
            continue
        if not isinstance(message, ToolMessage) or getattr(message, "status", "success") == "error":
            continue
        tool_call_id = str(message.tool_call_id) if message.tool_call_id else ""
        expected_path = page_paths_by_id.get(tool_call_id)
        if expected_path is not None and read_skill_page_path(message.additional_kwargs) == expected_path:
            reads.append((expected_path, tool_call_id))
    return reads


def skill_page_updates(entries: list, page_reads: list[tuple[str, str]], *, skills_root: str) -> list[dict]:
    """``add_pages`` items for the page reads that no entry records yet.

    A page belongs to the entry whose ``SKILL.md`` folder is its nearest
    ancestor under the skills root. A page under no entry's folder is dropped:
    its skill was not activated, or its activation was denied, so it has no
    reminder line to carry it. Only a skill's newest pages by first read in
    ``page_reads`` count, as many as the reducer keeps: re-adding an older one
    the cap evicted would evict the next on every step.
    """
    if not page_reads:
        return []
    normalized_root = posixpath.normpath(skills_root.rstrip("/") or "/")
    entry_by_folder: dict[str, str] = {}
    recorded: dict[str, set[str]] = {}
    for entry in entries:
        path = entry.get("path") if isinstance(entry, Mapping) else None
        if not isinstance(path, str) or not path:
            continue
        entry_by_folder[posixpath.dirname(posixpath.normpath(path))] = path
        pages = entry.get("pages")
        if isinstance(pages, list):
            recorded.setdefault(path, set()).update(item.get("page") for item in pages if isinstance(item, Mapping))
    # Each skill's pages in first-read order, with the call id of that read.
    first_reads: dict[str, dict[str, str]] = {}
    for page_path, tool_call_id in page_reads:
        folder = posixpath.dirname(page_path)
        while folder not in entry_by_folder and _normalize_under_root(folder, normalized_root) is not None and folder != normalized_root:
            folder = posixpath.dirname(folder)
        skill_path = entry_by_folder.get(folder)
        page = normalize_skill_page(posixpath.relpath(page_path, folder)) if skill_path is not None else None
        if skill_path is None or page is None:
            continue
        first_reads.setdefault(skill_path, {}).setdefault(page, tool_call_id)
    updates = []
    for skill_path, reads in first_reads.items():
        seen = recorded.get(skill_path, set())
        pages = [{"page": page, "tool_call_id": tool_call_id} for page, tool_call_id in list(reads.items())[-_SKILL_PAGES_MAX_ENTRIES:] if page not in seen]
        if pages:
            updates.append({"op": SKILL_PAGES_UPDATE_OP, "path": skill_path, "pages": pages})
    return updates


def skill_pages_out_of_view(entries: list, messages: list[Any]) -> list:
    """Each entry with only the pages the model cannot read in ``messages``.

    A page is in view while the request holds the stamped result of the read
    that first recorded it (the same call id and path). Listing it would only
    repeat a path the model can see, and would change the durable-context
    message at the front of the request after a page read, which drops
    Claude's preserved thinking and the cached prefix (roadmap item 79, A5, as
    ``artifacts_out_of_view`` does for B1). So a page is listed once
    compaction removes that result, and a later re-read leaves it listed.
    """
    if not any(isinstance(entry, Mapping) and entry.get("pages") for entry in entries):
        return list(entries)
    shown: set[tuple[str, str]] = set()
    for message in messages:
        if isinstance(message, ToolMessage) and message.tool_call_id and getattr(message, "status", "success") != "error":
            path = read_skill_page_path(message.additional_kwargs)
            if path is not None:
                shown.add((str(message.tool_call_id), path))
    projected = []
    for entry in entries:
        pages = entry.get("pages") if isinstance(entry, Mapping) else None
        path = entry.get("path") if isinstance(entry, Mapping) else None
        if not isinstance(pages, list) or not pages or not isinstance(path, str):
            projected.append(entry)
            continue
        folder = posixpath.dirname(posixpath.normpath(path))
        listed = [item for item in pages if isinstance(item, Mapping) and isinstance(item.get("page"), str) and (item.get("tool_call_id"), posixpath.join(folder, item["page"])) not in shown]
        projected.append({**entry, "pages": listed})
    return projected


def render_skill_context_entry(entry: SkillEntry, *, single_line: bool = True) -> str:
    """Render one active-skill reference using the reminder's entry format."""
    name = _escape_context_text(entry["name"])
    path = _escape_context_text(entry["path"])
    raw_description = entry.get("description") or ""
    if isinstance(raw_description, str):
        raw_description = " ".join(raw_description.split())[:_SKILL_DESCRIPTION_MAX_CHARS]
    description = _escape_context_text(raw_description)
    suffix = f": {description}" if description else ""
    # Fork: the reference pages read, listed after the path (FORK.md §62).
    pages = [_escape_context_text(item["page"]) for item in _normalize_skill_pages(entry.get("pages"))]
    pages_suffix = f"{SKILL_PAGES_SUFFIX_OPEN}{', '.join(pages)})" if pages else ""
    rendered = f"- {name}{suffix} -> {path}{pages_suffix}"
    return rendered.replace("\r", "&#13;").replace("\n", "&#10;") if single_line else rendered


def rendered_skill_path(rendered_path: str) -> str:
    """The still-escaped ``SKILL.md`` path of what follows ``->`` in a rendered entry.

    Every captured path ends in ``SKILL.md``, so a trailing pages list is never
    part of it.
    """
    path, separator, _pages = rendered_path.partition(SKILL_PAGES_SUFFIX_OPEN)
    return path if separator and rendered_path.endswith(")") else rendered_path


def render_skill_context(entries: list[SkillEntry]) -> str:
    """Render active-skill references as a compact reminder, not the body.

    An entry's ``pages`` render after its path as ``(pages read: ...)``; the
    durable-context middleware passes only pages out of view.
    """
    if not entries:
        return ""

    return "\n".join(
        [
            "## Active skills (loaded earlier - re-read the file before applying its instructions)",
            # Older blocks started the first bullet immediately after the heading
            # and could span lines. This blank marks the single-line format.
            "",
            *(render_skill_context_entry(entry) for entry in entries),
        ]
    )
