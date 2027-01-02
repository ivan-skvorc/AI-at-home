"""Tests for choosing the parts of a long document from its outline (fork feature).

A 53-part cookbook used to be read from the first part to the last for a
question about one dish. The headings say where the dish is, so a few short
calls over the outline choose the parts first.

The properties under test:
- every heading is shown to the model once, however long the outline is, and no
  choosing call is larger than a reading call;
- a reply the code cannot use, and an outline that does not help, both mean
  "read everything", never "read nothing";
- on a book of the cookbook's size a narrow question reads strictly fewer parts
  than a full read and still finds the planted fact.
"""

from __future__ import annotations

import asyncio
import re

import pytest

from deerflow.documents.analysis import NOTHING_RELEVANT, analyze_document_text
from deerflow.documents.chunking import chunk_document
from deerflow.documents.extraction import page_anchor
from deerflow.documents.selection import LEFT_OUT_NOTE, choose_parts, document_outline, parse_choice, render_outline, usable_outline
from deerflow.utils.context_budget import ContextBudget, chunk_chars_for

FACT = "Strain it through the blue muslin twice."
FILLER = "Cook slowly in butter, drain well, season and serve on a hot dish with the gravy. "


def _book(chapters: int = 24, recipes: int = 138, body: str = FILLER * 7) -> str:
    """A cookbook of the real one's shape: 2 MB and 3,338 headings, two recipes to a page."""
    lines = ["# The Guide", "## Preface", body]
    page = 0
    for chapter in range(1, chapters + 1):
        lines.append(f"## Chapter {chapter}")
        for recipe in range(1, recipes + 1):
            if recipe % 2:
                page += 1
                lines.append(page_anchor(page))
            lines += [f"### Dish {chapter}-{recipe} in the old style", body]
            if (chapter, recipe) == (16, 80):
                lines.append(FACT)
    return "\n\n".join(lines)


class _Response:
    def __init__(self, content):
        self.content = content


class _Reader:
    """Chooses the parts whose headings name *dish*, and reports the fact when a part holds it."""

    def __init__(self, dish: str):
        self.dish = re.compile(rf"{re.escape(dish)}(?!\d)")
        self.outlines: list[str] = []
        self.read: list[int] = []

    async def ainvoke(self, messages):
        prompt = messages[0].content
        if "BEGIN OUTLINE" in prompt:
            self.outlines.append(prompt)
            named = [line.split()[1] for line in prompt.splitlines() if line.startswith("Part ") and self.dish.search(line)]
            return _Response(f"PARTS: {', '.join(named) or 'NONE'}")
        if "BEGIN PART" in prompt:
            self.read.append(int(re.search(r"chunk (\d+)/", prompt).group(1)))
            return _Response(FACT if FACT in prompt else NOTHING_RELEVANT)
        return _Response(f"The answer: {FACT if FACT in prompt else 'unknown'}")


class TestOutline:
    def test_every_heading_is_listed_with_its_line_and_level(self):
        text = "# Book\n\ntext\n\n## Fish\n\n```\n# not a heading\n```\n\n### Sole {raw} ###\n\n**1** **Intro**\n"
        assert [tuple(heading) for heading in document_outline(text)] == [("Book", 1, 1), ("Fish", 5, 2), ("Sole {raw}", 11, 3), ("1 Intro", 13, 2)]

    def test_a_part_is_shown_with_its_pages_its_headings_and_what_it_continues(self):
        sections = ["# Fish", "sole " * 80, "## Sole Colbert", "butter " * 60, page_anchor(2), "parsley " * 55, page_anchor(3), "lemon " * 60, "## Sole Mornay", "cheese " * 20]
        text = "\n".join([page_anchor(1), *sections])
        chunks = chunk_document(text, chunk_chars=500)
        assert render_outline(chunks, document_outline(text)) == [
            "Part 1 (page 1): Fish",
            "Part 2: Sole Colbert",
            'Part 3 (page 2, continues "Sole Colbert")',
            'Part 4 (page 3, continues "Sole Colbert")',
            "Part 5: Sole Mornay",
        ]

    def test_a_long_title_is_cut(self):
        text = "# " + "long " * 60 + "\n\nbody"
        (line,) = render_outline(chunk_document(text, chunk_chars=4_000), document_outline(text))
        assert len(line) < 100

    def test_an_outline_of_three_calls_shows_every_heading_once(self):
        """At a 32K window the book's outline needs three calls, and the overlap of two parts holds some headings twice."""
        text = _book()
        size = chunk_chars_for(ContextBudget(context_window=32_768, reserved_output=8_192))
        outline = usable_outline(text, chunk_document(text, chunk_chars=size), size)
        assert len(outline.pieces) == 3 and not outline.shortened
        assert all(sum(map(len, lines)) <= size for lines in outline.pieces)
        shown = [title for lines in outline.pieces for line in lines for title in line.partition("): ")[2].split(" | ") if title]
        assert shown == [heading.title for heading in document_outline(text)]
        assert len(shown) == 3_338

    @pytest.mark.anyio
    async def test_dropping_the_deepest_level_makes_an_outline_fit_and_is_said(self):
        """Headings as long as the text under them would cost more calls than they save.

        The model that looks for one of them must not take its absence for an answer.
        """
        entries = "".join(f"### Entry {n} {'x' * 60}\n\nshort\n\n" for n in range(600))
        text = "".join(f"## Chapter {n}-{m}\n\n{entries[n * 1_500 : (n + 1) * 1_500]}\n\n" for n in range(40) for m in range(2))
        chunks = chunk_document(text, chunk_chars=4_000)
        prompts = []

        async def ask(prompt: str) -> str:
            prompts.append(prompt)
            return "PARTS: ALL"

        await choose_parts(ask, chunks, text, "q", size=4_000)
        assert 1 <= len(prompts) <= len(chunks) // 8
        assert "Chapter 39-1" in prompts[-1]
        assert all("Entry" not in prompt and LEFT_OUT_NOTE in prompt for prompt in prompts)


class TestWhenTheOutlineDoesNotHelp:
    """Each of these reads the whole document, and asks the model nothing first."""

    @staticmethod
    async def _choose(text: str, size: int = 1_000) -> tuple[object, int]:
        asked = 0

        async def ask(prompt: str) -> str:
            nonlocal asked
            asked += 1
            assert LEFT_OUT_NOTE not in prompt
            return "PARTS: 1"

        return await choose_parts(ask, chunk_document(text, chunk_chars=size), text, "q", size=size), asked

    @pytest.mark.anyio
    @pytest.mark.parametrize(
        "text",
        [
            pytest.param("word " * 4_000, id="no headings"),
            pytest.param("\n\n".join(f"# Annual report\n\n{'word ' * 190}" for _ in range(20)), id="the same running header on every page"),
            pytest.param("# One\n\n# Two\n\n# Three\n\n" + "\n\n".join("word " * 150 for _ in range(20)), id="fewer titles than parts"),
            pytest.param("\n\n".join(f"# Entry {n}" for n in range(60)) + "\n\n" + "\n\n".join("word " * 150 for _ in range(20)), id="a table of contents and no heading after it"),
            pytest.param("\n\n".join(f"# Section {n}\n\n{'word ' * 150}" for n in range(3)), id="three parts"),
        ],
    )
    async def test_everything_is_read(self, text):
        assert await self._choose(text) == (None, 0)

    @pytest.mark.anyio
    async def test_a_usable_outline_is_asked_about(self):
        text = "\n\n".join(f"# Section {n}\n\n{'word ' * 150}" for n in range(8))
        assert await self._choose(text) == ((1,), 1)


class TestTheReply:
    @pytest.mark.parametrize(
        ("reply", "parts"),
        [
            ("PARTS: 3, 7-9", {3, 7, 8, 9}),
            ("**Parts:** 4 and 12", {4, 12}),
            ("Fish would be in PARTS: 2 or so.\nNo, sole is a dish of its own.\nPARTS: 5", {5}),
            ("PARTS: ALL\nBut it is one dish.\n\nPARTS: 5-6.", {5, 6}),
            ("PARTS: 9\u20137", {7, 8, 9}),
            ("PARTS: 3 to 7", {3, 4, 5, 6, 7}),
            ("PARTS: 3 through 5, and part 9", {3, 4, 5, 9}),
            ("PARTS: 3..5; 7 ... 9", {3, 4, 5, 7, 8, 9}),
            ("PARTS: **4** - **6** & [9]", {4, 5, 6, 9}),
            ("PARTS: 3\nPARTS: 7-9\n\nPART: 12", {3, 7, 8, 9, 12}),
            ("PARTS: 5\nPARTS: NONE", {5}),
            ("PARTS: 5\nPARTS: ALL", None),
            ("PARTS: 3 onwards", None),
            ("PARTS: 3+", None),
            ("PARTS: 3-", None),
            ("PARTS: 3, 7,", None),
            ("PARTS: 3-5-9", None),
            ("PARTS: 3 bis 7", None),
            ("PARTS: 5 (page 12)", None),
            ("PARTS: NONE, or maybe 5", None),
            ("PARTS: 12, 21, 400", {12}),
            ("PARTS: 15-9999", set(range(15, 21))),
            ("PARTS: " + "7" * 5_000, None),
            ("Answer: PARTS: 5\nThose parts: fish.", {5}),
            ("PARTS: NONE", set()),
            ("PARTS: none of them, not at all", set()),
            ("PARTS: ALL", None),
            ("PARTS: 1-20 (all)", None),
            ("PARTS: 21, 22", None),
            ("PARTS:", None),
            ("I would read part 3.", None),
            ("", None),
        ],
    )
    def test_it_is_a_plain_list_of_parts_or_everything_is_read(self, reply, parts):
        assert parse_choice(reply, range(1, 21)) == parts

    @pytest.mark.anyio
    @pytest.mark.parametrize(
        ("replies", "chosen"),
        [
            (["PARTS: 2", "PARTS: NONE", "PARTS: 45-46"], (2, 45, 46)),
            (["PARTS: 2", "PARTS: ALL", "PARTS: 45"], None),
            (["PARTS: 2", None, "PARTS: 45"], None),
            (["PARTS: 2", "I cannot tell.", "PARTS: 45"], None),
            (["PARTS: NONE"] * 3, None),
            (["PARTS: 2", "PARTS: 3, 30", "PARTS: NONE"], (2, 30)),
            (["PARTS: 1-18", "PARTS: 22-38", "PARTS: 43-49"], None),
        ],
        ids=["the choices are joined", "one ALL", "one failed call", "one unreadable reply", "NONE everywhere", "a part of another piece", "nearly every part"],
    )
    async def test_one_answer_comes_from_all_calls(self, replies, chosen):
        """The book's outline takes three calls: parts 1-21, 22-42 and 43-49."""
        text = _book()
        size = chunk_chars_for(ContextBudget(context_window=32_768, reserved_output=8_192))
        given = iter(replies)

        async def ask(_prompt: str) -> str | None:
            return next(given)

        assert await choose_parts(ask, chunk_document(text, chunk_chars=size), text, "q", size=size) == chosen

    @pytest.mark.anyio
    async def test_no_more_choosing_calls_run_at_once_than_the_setting_allows(self):
        """Two calls on one graphics card are slower than one after the other."""
        text = _book()
        size = chunk_chars_for(ContextBudget(context_window=32_768, reserved_output=8_192))
        running = most = 0

        async def ask(_prompt: str) -> str:
            nonlocal running, most
            running += 1
            most = max(most, running)
            await asyncio.sleep(0)
            running -= 1
            return "PARTS: NONE"

        for concurrency in (1, 2):
            most = 0
            await choose_parts(ask, chunk_document(text, chunk_chars=size), text, "q", size=size, concurrency=concurrency)
            assert most == concurrency


class TestTheCookbook:
    """The roadmap item's own measure, with a reader that answers from the headings."""

    @staticmethod
    async def _ask(model: _Reader, **options):
        budget = ContextBudget(context_window=32_768, reserved_output=8_192)
        return await analyze_document_text(_book(), "How is Dish 16-80 strained?", model, budget=budget, max_chunks=60, **options)

    @pytest.mark.anyio
    async def test_a_narrow_question_reads_fewer_parts_and_finds_the_fact(self):
        everything = _Reader("Dish 16-80")
        full = await self._ask(everything)
        chosen = _Reader("Dish 16-80")
        result = await self._ask(chosen, choose_parts=True)

        assert FACT in full.answer and FACT in result.answer
        assert everything.read == list(range(1, full.chunks_total + 1))
        assert len(chosen.read) == 1
        assert len(chosen.outlines) + len(chosen.read) < len(everything.read)
        part = chosen.read[0]
        assert f"not read: parts 1-{part - 1}, {part + 1}-{result.chunks_total}" in result.coverage_line()

    @pytest.mark.anyio
    async def test_a_wrong_choice_costs_time_and_not_the_answer(self):
        model = _Reader("Dish 2-2")
        result = await self._ask(model, choose_parts=True)
        assert result.chosen == (model.read[0],)
        assert sorted(model.read) == list(range(1, result.chunks_total + 1))
        assert FACT in result.answer
        assert "nothing came from the parts chosen from the outline, so the rest was read too" in result.coverage_line()
