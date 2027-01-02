"""Choose which parts of a long document can answer a question, from its outline.

Reading every part is the safe way to answer a question about a long document
and a slow one: a 2 MB cookbook is 53 parts for a 32K local model, one after
another on one graphics card, also when the question is about one dish. Its
headings say where that dish is, and all 3,338 of them fit in three calls.

So the model that reads the parts is shown the outline first and names the parts
to read. Everything here errs towards reading too much: an outline that says
little, a reply that cannot be read and a failed call all mean "read every
part", and the caller reads the rest when the chosen parts held nothing.

The headings are text from the document and therefore untrusted. They can
influence which parts are read and nothing else: the reply is searched for part
numbers and never shown to anyone.
"""

from __future__ import annotations

import asyncio
import io
import logging
import re
from bisect import bisect_right
from collections.abc import Awaitable, Callable
from typing import NamedTuple

from deerflow.documents.chunking import DocumentChunk, group_by_size
from deerflow.documents.extraction import last_page_in
from deerflow.utils.file_outline import iter_headings

logger = logging.getLogger(__name__)

# With fewer parts than this, choosing costs about as much as it saves.
MIN_PARTS_TO_CHOOSE = 4
# The outline may cost one call for every eight parts of the document.
PARTS_PER_OUTLINE_CALL = 8
# A choice of this share of the document or more is a full read with gaps in it.
NEARLY_EVERYTHING = 0.8
TITLE_MAX_CHARS = 80

CHOOSE_PROMPT = """You are choosing which parts of ONE long document to read in order to answer a question.

You see the headings only: one line per part, with the pages it covers and the headings that start in it. A part that "continues" a heading holds more of the text under it.{left_out}

Question: {question}

--- BEGIN OUTLINE (piece {piece} of {pieces}) ---
{outline}
--- END OUTLINE ---

Name every part that could hold the answer or a piece of it. Only the parts you name are read, so name a part when you are unsure.

Reply with exactly one line and no explanation, in one of these forms:
PARTS: 3, 7-9
PARTS: NONE
PARTS: ALL

NONE means that no part listed here could help. ALL is for a question that needs the whole document, such as a summary, a full list, a count or a comparison, and for headings that do not say where to look."""

# Added to the prompt when the deepest heading levels had to go. Without it the
# model passes over a part because the heading it looks for is not there.
LEFT_OUT_NOTE = " The smaller headings of this document are left out here, so judge by the topic, and reply ALL when that is not enough."

# The reply line. Models set it in bold or write "Answer:" before it, and use the
# word "parts" in a sentence after it, so only the capitals count within a line.
_REPLY_RE = re.compile(r"(?:^\W*(?i:parts?)|\bPARTS?)\b\W*:(.*)$")
_MARKUP_RE = re.compile(r"[*_`#\[\](){}\"']")
_RANGE_RE = re.compile(r"(?:\bparts? *)?(?<!\d)(\d{1,6})(?!\d)(?:\s*(?:[-~\u2010-\u2015\u2026]|\.{2,3}|to|through|thru|until)\s*(?:parts? *)?(\d{1,6})(?!\d))?")
# What may stand around the numbers, each of them written as "#".
_LIST_RE = re.compile(r"\s*#(?:[\s,;&]+(?:(?:and|or)\s+)?#)*[\s.]*")


class Heading(NamedTuple):
    title: str
    line: int
    level: int


class Outline(NamedTuple):
    """The outline in pieces, one per choosing call, with one line per part."""

    pieces: list[list[str]]
    # The deepest heading levels are missing, because they cost too many calls.
    shortened: bool


def document_outline(text: str) -> list[Heading]:
    """Return every heading of *text*, however many there are."""
    # StringIO splits at "\n" only, which is how the splitter counts lines.
    return [Heading(*heading) for heading in iter_headings(io.StringIO(text.removeprefix("\ufeff")))]


def _headings_per_part(chunks: list[DocumentChunk], headings: list[Heading]) -> list[list[Heading]]:
    """Give each heading to the last part that holds it.

    Two neighbouring parts share a little text, so a heading can sit in both.
    The later one holds the heading's text from its start.
    """
    starts = [chunk.start_line for chunk in chunks]
    parts: list[list[Heading]] = [[] for _ in chunks]
    for heading in headings:
        parts[max(0, bisect_right(starts, heading.line) - 1)].append(heading)
    return parts


def _short(title: str) -> str:
    return title if len(title) <= TITLE_MAX_CHARS else title[: TITLE_MAX_CHARS - 3].rstrip() + "..."


def render_outline(chunks: list[DocumentChunk], headings: list[Heading]) -> list[str]:
    """Render one line per part: its number, its pages and the headings in it."""
    lines: list[str] = []
    running: str | None = None
    previous_end = 0
    for chunk, own in zip(chunks, _headings_per_part(chunks, headings), strict=True):
        notes = []
        if chunk.start_page is not None:
            last = last_page_in(chunk.text)
            notes.append(f"page {chunk.start_page}" if last in (None, chunk.start_page) else f"pages {chunk.start_page}-{last}")
        # The section before this part runs on into it, unless a heading stands
        # in the shared text or right where the new text begins.
        if running is not None and not (own and own[0].line <= previous_end):
            notes.append(f'continues "{_short(running)}"')
        line = f"Part {chunk.index}" + (f" ({', '.join(notes)})" if notes else "")
        if own:
            line += ": " + " | ".join(_short(heading.title) for heading in own)
            running = own[-1].title
        lines.append(line)
        previous_end = chunk.end_line
    return lines


def usable_outline(text: str, chunks: list[DocumentChunk], size: int) -> Outline | None:
    """Return the outline in pieces of at most *size* characters, one per call.

    ``None`` when the outline cannot point at parts: too few parts, or headings
    that are missing from half of them or that repeat themselves. An outline
    that costs too many calls is tried again without its deepest level.
    """
    if len(chunks) < MIN_PARTS_TO_CHOOSE:
        return None
    headings = document_outline(text)
    for deepest in sorted({heading.level for heading in headings}, reverse=True):
        shown = [heading for heading in headings if heading.level <= deepest]
        with_heading = sum(1 for own in _headings_per_part(chunks, shown) if own)
        if with_heading * 2 < len(chunks) or len({heading.title for heading in shown}) < len(chunks):
            return None
        pieces = group_by_size(render_outline(chunks, shown), size)
        if len(pieces) <= max(1, len(chunks) // PARTS_PER_OUTLINE_CALL):
            return Outline(pieces, shortened=len(shown) < len(headings))
    return None


def _parse_answer(answer: str, parts: range) -> set[int] | None:
    """Return the numbers in the text after one ``PARTS:``, or ``None`` when it is no plain list of them."""
    answer = _MARKUP_RE.sub(" ", answer.lower())
    if re.match(r"\s*none\b\D*$", answer):
        return set()
    if not _LIST_RE.fullmatch(_RANGE_RE.sub("#", answer)):
        return None
    named: set[int] = set()
    for first, last in _RANGE_RE.findall(answer):
        low, high = sorted((int(first), int(last or first)))
        named.update(range(max(low, parts.start), min(high, parts.stop - 1) + 1))
    return named or None


def parse_choice(reply: str, parts: range) -> set[int] | None:
    """Return the part numbers of *parts* that *reply* names.

    ``None`` means "read everything": the reply says so, or says anything besides
    numbers and ranges. A word that is passed over could be the "onwards" that
    makes ten parts of one number.

    The last answer counts, because a thinking model writes drafts before it.
    Lines that follow each other are one answer: some models give every part a
    line of its own.
    """
    answers: list[str] = []
    within = False
    for line in filter(str.strip, reply.splitlines()):
        match = _REPLY_RE.search(line)
        if match is not None:
            if not within:
                answers = []
            answers.append(match[1])
        within = match is not None
    named = [_parse_answer(answer, parts) for answer in answers]
    if not named or None in named:
        return None
    return set().union(*named)


async def choose_parts(
    ask: Callable[[str], Awaitable[str | None]],
    chunks: list[DocumentChunk],
    text: str,
    question: str,
    *,
    size: int,
    concurrency: int = 1,
) -> tuple[int, ...] | None:
    """Return the numbers of the parts to read for *question*, or ``None`` for all.

    *ask* sends one prompt to the reading model and returns its reply, or
    ``None`` when the call failed.
    """
    outline = usable_outline(text, chunks, size)
    if outline is None:
        return None
    pieces = outline.pieces
    semaphore = asyncio.Semaphore(max(1, concurrency))

    async def _choose(piece: int, first: int) -> set[int] | None:
        lines = pieces[piece]
        prompt = CHOOSE_PROMPT.format(
            question=question,
            left_out=LEFT_OUT_NOTE if outline.shortened else "",
            piece=piece + 1,
            pieces=len(pieces),
            outline="\n".join(lines),
        )
        async with semaphore:
            reply = await ask(prompt)
        return parse_choice(reply or "", range(first, first + len(lines)))

    first_parts = [1 + sum(len(lines) for lines in pieces[:piece]) for piece in range(len(pieces))]
    picks = await asyncio.gather(*(_choose(piece, first) for piece, first in enumerate(first_parts)))
    chosen = sorted(set().union(*(pick for pick in picks if pick)))
    if any(pick is None for pick in picks) or not chosen or len(chosen) >= NEARLY_EVERYTHING * len(chunks):
        logger.info("Document outline: %d choosing call(s) settled on reading all %d parts", len(pieces), len(chunks))
        return None
    logger.info("Document outline: %d choosing call(s) named %d of %d parts", len(pieces), len(chosen), len(chunks))
    return tuple(chosen)
