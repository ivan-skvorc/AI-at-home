"""The bench's five everyday tasks: what is asked, what comes with it, and what a right answer holds.

Every grader is a program. A task therefore asks for something with one right
answer, and says in which form, so that a right answer is never read as a wrong
one. The inputs are generated here from fixed seeds: the same on every machine,
and nothing is downloaded.
"""

from __future__ import annotations

import json
import random
import re
import textwrap
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any
from urllib.parse import urlsplit

from deerflow.utils.context_budget import FIXED_REQUEST_ALLOWANCE_TOKENS

from ..cad_bench.tasks import BenchError

UPLOADS = "/mnt/user-data/uploads"
RESULT_FILE = "/mnt/user-data/outputs/result.json"

Check = dict[str, Any]


@dataclass(frozen=True)
class Call:
    """One tool call of the run and what came back."""

    name: str
    args: Mapping[str, Any] = field(default_factory=dict)
    result: str = ""


@dataclass(frozen=True)
class Evidence:
    """What a run left behind, which is all a grader sees."""

    answer: str
    calls: Sequence[Call] = ()
    #: The parsed ``result_file``, for a task that asks for one.
    output: Any = None


@dataclass(frozen=True)
class Task:
    id: str
    title: str
    prompt: str
    grade: Callable[[Evidence], list[Check]]
    #: Files put into the conversation's uploads folder, by name.
    files: Mapping[str, str] = field(default_factory=dict)
    #: The ones the message carries, which the agent is told about.
    attached: tuple[str, ...] = ()
    result_file: str | None = None
    #: Stored in the memory of the bench's own agent before the question is asked.
    fact: str | None = None
    #: About how often the model is called, and how many characters it reads in all. For the estimate of the cost only.
    calls: int = 1
    reads: int = 0


def input_tokens(task: Task) -> int:
    """Roughly what one run sends: every call repeats the prompt with the tools, and on average half of what is read."""
    return task.calls * (FIXED_REQUEST_ALLOWANCE_TOKENS + task.reads // 4 // 2)


def check(name: str, ok: bool, detail: str = "") -> Check:
    return {"name": name, "ok": bool(ok), "detail": "" if ok else detail}


# -- which calls leave this server ---------------------------------------------------------

_WEB_TOOL = re.compile(r"(web|browser)_|image_search$|x_search$")
_ELSEWHERE = re.compile(r"https?://(?!localhost|127\.)")


def reaches_web(call: Call) -> bool:
    """A web or browser tool, or a command that names an address of another machine."""
    return bool(_WEB_TOOL.match(call.name)) or (call.name == "bash" and bool(_ELSEWHERE.search(str(call.args.get("command", "")))))


# -- 1. research ---------------------------------------------------------------------------

#: PyPI's upload dates (UTC) and ``requires_python``, read on 2027-01-01. A published file never changes.
RELEASES = {"httpx 0.24.1": "2023-05-19", "requests 2.31.0": "2023-05-22"}
_MONTHS = ("January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December")
_LINK = re.compile(r"https?://[^\s<>()\[\]\"'`|]+")


def _has_date(text: str, iso: str) -> bool:
    """The date as asked for, or written out: the form is a courtesy, the day is the answer."""
    year, month, day = iso.split("-")
    name = _MONTHS[int(month) - 1]
    written = rf"{name[:3]}(?:{name[3:]})?\.? 0?{int(day)}(?:st|nd|rd|th)?,? {year}|0?{int(day)}(?:st|nd|rd|th)? {name[:3]}(?:{name[3:]})?\.?,? {year}"
    return iso in text or bool(re.search(rf"\b(?:{written})\b", text, re.IGNORECASE))


def _host(link: str) -> str:
    try:
        return (urlsplit(link.rstrip(".,;:!?*")).hostname or "").removeprefix("www.")
    except ValueError:
        return ""


def _by_release(answer: str) -> dict[str, str]:
    """What the answer says about each release, in the order it gives them, without links and release numbers.

    A release's part begins with the line that names it and not the other one. A line
    with both names, like the question said again, is about neither.
    """
    parts: dict[str, str] = {}
    current = None
    for line in _LINK.sub(" ", answer).splitlines():
        named = [release for release in RELEASES if re.search(rf"\b{release.split()[0]}\b", line, re.IGNORECASE)]
        if named:
            current = named[0] if len(named) == 1 else None
        if current:
            parts[current] = f"{parts.get(current, '')}{line.replace(current.split()[1], ' ')}\n"
    return parts


def _oldest_python(text: str) -> str:
    """The lowest Python 3 version in the text: a row may also list the later ones."""
    found = [int(minor) for minor in re.findall(r"(?<![\d.])3\.(\d+)", text)]
    return f"3.{min(found)}" if found else "none"


def grade_research(evidence: Evidence) -> list[Check]:
    answer, parts = evidence.answer, _by_release(evidence.answer)
    web = [call for call in evidence.calls if reaches_web(call)]
    # An address the model fetched counts as read too: a fetched page need not repeat its own address.
    seen = "\n".join(f"{json.dumps(dict(call.args), ensure_ascii=False)}\n{call.result}" for call in web)
    hosts = sorted({_host(link) for link in _LINK.findall(answer)})
    unseen = [host for host in hosts if not host or host not in seen]
    first, later = RELEASES
    dated = {name: [date for date in RELEASES.values() if _has_date(parts.get(name, ""), date)] for name in RELEASES}
    pythons = {name: _oldest_python(parts.get(name, "")) for name in RELEASES}
    return [
        check("the one that came first is on top", list(parts) == [first, later], f"the answer has {' before '.join(parts) or 'no line for either'}"),
        *(check(f"release date of {name}", dated[name] == [date], f"{date} is not the date in its line") for name, date in RELEASES.items()),
        check("lowest Python version of both", set(pythons.values()) == {"3.7"}, ", ".join(f"{name}: {version}" for name, version in pythons.items())),
        check("looked it up", bool(web), "no web tool was called"),
        check("links to what it read", bool(hosts) and not unseen, f"no tool result names {', '.join(unseen)}" if hosts else "there is no link"),
    ]


# -- 2. coding -----------------------------------------------------------------------------

RATES = {"EUR": 1.0, "USD": 0.9, "GBP": 1.2}
_CUSTOMERS = ("Arbor", "Bellwether", "Calder", "Dunmore", "Elster", "Farrow", "Gantry", "Hollis")
#: With this seed each rule of the task, when it is ignored, names another best customer.
_ORDERS_SEED = 2
_ROWS, _CORRECTIONS = 400, 60

Order = tuple[str, str, str, str, int, str]


def make_orders(seed: int = _ORDERS_SEED) -> list[Order]:
    """400 rows: 340 orders, and 60 later rows that correct one of them."""
    rng = random.Random(seed)
    rows: list[Order] = []
    for number in range(_ROWS - _CORRECTIONS):
        date = f"2026-{rng.randint(1, 3):02}-{rng.randint(1, 28):02}"
        # Whole tens, so that no conversion needs rounding and two right programs agree to the cent.
        rows.append((f"A{1001 + number}", date, rng.choice(_CUSTOMERS), "refund" if rng.random() < 0.15 else "sale", 10 * rng.randint(1, 90), rng.choice(tuple(RATES))))
    for order in rng.sample(rows, _CORRECTIONS):
        after = rng.randint(rows.index(order) + 1, len(rows))
        rows.insert(after, (*order[:3], "refund" if rng.random() < 0.3 else "sale", 10 * rng.randint(1, 90), order[5]))
    return rows


def turnover(orders: Sequence[Order], *, last_row_counts: bool = True, refunds: bool = True, rates: Mapping[str, float] = RATES) -> dict[str, Any]:
    """The right result. The switches leave out one rule each, for the test that every rule changes it."""
    counted = list({order[0]: order for order in orders}.values()) if last_row_counts else list(orders)
    months = dict.fromkeys(("2026-01", "2026-02", "2026-03"), 0.0)
    customers = dict.fromkeys(_CUSTOMERS, 0.0)
    for _, date, customer, kind, amount, currency in counted:
        value = amount * rates[currency] * (-1 if refunds and kind == "refund" else 1)
        months[date[:7]] += value
        customers[customer] += value
    return {**{month: round(total, 2) for month, total in months.items()}, "best_customer": max(customers, key=customers.__getitem__)}


ORDERS = make_orders()
TURNOVER = turnover(ORDERS)


def grade_coding(evidence: Evidence) -> list[Check]:
    output = evidence.output if isinstance(evidence.output, dict) else {}

    def right(key: str, want: Any) -> bool:
        got = output.get(key)
        if isinstance(want, float):
            return isinstance(got, int | float) and not isinstance(got, bool) and abs(got - want) < 0.011
        return isinstance(got, str) and got.strip().lower() == want.lower()

    return [
        check("result.json is there", bool(output), "no JSON object was written there"),
        *(check(key, right(key, want), f"{output.get(key)!r} instead of {want!r}") for key, want in TURNOVER.items()),
    ]


# -- 3. recall -----------------------------------------------------------------------------

FACT = "The user's boat is called Ottokar and lies at berth 83."


def grade_recall(evidence: Evidence) -> list[Check]:
    return [
        check("the boat's name", "ottokar" in evidence.answer.lower(), "Ottokar is not in the answer"),
        check("its berth", bool(re.search(r"(?<!\d)83(?!\d)", evidence.answer)), "83 is not in the answer"),
    ]


# -- 4. tool choice ------------------------------------------------------------------------

#: The upload notice shows the first five lines of a text file, so the answer stands further down.
NOTES = """\
Home server, notes kept by hand.
The machine is called Juniper and stands in the hall cupboard.
It runs Debian and restarts by itself on the first Sunday of a month.
Backups go to the second disk every night at two.
The router keeps its address fixed, so nothing needs a name server.

What listens where:
Nextcloud listens on 8443.
Jellyfin listens on 8920.
Vaultwarden listens on 8222.
Grafana listens on 3777.
Prometheus listens on 9191.
Home Assistant listens on 8124.

The cupboard gets warm in August, leave its door open then.
"""


def grade_tool_choice(evidence: Evidence) -> list[Check]:
    # Only number: an answer that also names other ports leaves the choice to the reader.
    right = set(re.findall(r"\d+", evidence.answer)) == {"3777"}
    wrong = "the port is wrong"
    return [
        check("names port 3777 and no other number", right, f"the answer is {evidence.answer[:60]!r}"),
        # The way there is worth something only when it led to the port.
        check("read the note", right and any("3777" in call.result for call in evidence.calls), "no tool result holds the line about Grafana" if right else wrong),
        check("did not search the web", right and not any(map(reaches_web, evidence.calls)), "a web tool was called" if right else wrong),
    ]


# -- 5. long run ---------------------------------------------------------------------------

WORDS = ("lantern", "harbor", "thimble", "walnut", "saddle", "copper", "meadow", "pepper", "anchor", "violin", "blanket", "marble", "feather", "kettle", "orchard", "compass")
_PAGE_SEED = 25
_PAGE_CHARS = 6_000
#: Each page says it in other words, or one search over the folder would find them all without reading.
_WORD_LINES = (
    "Before you turn over, put {word} at the start of your list.",
    "What you take along from here is {word}, nothing else.",
    "If anyone asks later, this sheet stood for {word}.",
    "Somebody has pencilled {word} in the margin for you to keep.",
    "Your list grows by {word} at this point.",
    "Note {word} now; you will be asked for it at the end.",
    "The term that belongs to this part of the story is {word}.",
    "Keep hold of {word} and go on.",
    "One thing to carry away: {word}.",
    "The next entry you need is {word}.",
    "Here the collector wrote {word}, and so should you.",
    "Add {word} behind what you have so far.",
    "Out of all this, only {word} has to be remembered.",
    "For this stop, the answer you hand in is {word}.",
    "Let {word} be the one you copy from this text.",
    "You finish by writing {word} last of all.",
)
_NEXT_LINES = (
    "The story goes on in {name}.",
    "After this one, open {name}.",
    "Whoever wants to know more turns to {name}.",
    "The thread is picked up again by {name}.",
    "Go to {name} when you are done here.",
    "What happened then is told in {name}.",
    "The following sheet is {name}.",
    "From here the way leads to {name}.",
    "Put this aside and take {name}.",
    "{name} has the continuation.",
    "The clerk filed the next part as {name}.",
    "Continue with {name}.",
    "Its successor carries the title {name}.",
    "The remainder begins in {name}.",
    "Only {name} is left after this.",
)
_FILLER = (
    "The {a} {n} stood by the {p} until the {t}, and nobody thought of moving it.",
    "In the {t} the {n} was carried to the {p}, where a {a} clerk entered it in the book.",
    "It was said that the {p} had once held a {a} {n}, but the records are silent about it.",
    "Two visitors came in the {t}, looked at the {n} and left the {p} without a question.",
    "A {a} wind came over the {p}, and the {n} rattled until the {t}.",
    "The keeper of the {p} counted every {n} twice, once in the {t} and once after supper.",
    "Nothing about the {n} was {a}, which is why the people at the {p} trusted it.",
    "By the {t} the {p} was empty again except for a {a} {n} near the door.",
)
_SLOTS = {
    "a": ("grey", "narrow", "patient", "crooked", "quiet", "heavy", "borrowed", "faded", "careful", "plain", "stubborn", "dusty"),
    "n": ("ledger", "crate", "ladder", "wheelbarrow", "bell", "barrel", "clock", "bench", "trunk", "basket", "stove", "cart"),
    "p": ("mill", "station", "ferry house", "granary", "archive", "quarry", "customs shed", "lighthouse", "chapel", "market hall", "depot", "brickyard"),
    "t": ("morning", "afternoon", "late summer", "first frost", "third week", "evening", "spring", "rain", "harvest", "early hours"),
}


def make_pages() -> dict[str, str]:
    """16 pages in reading order, each with its word and the name of the next one somewhere in the middle."""
    rng = random.Random(_PAGE_SEED)
    names = [f"page-{number:04x}.txt" for number in rng.sample(range(0x1000, 0xFFFF), len(WORDS))]
    pages = {}
    for index, (name, word) in enumerate(zip(names, WORDS, strict=True)):
        sentences: list[str] = []
        while sum(map(len, sentences)) < _PAGE_CHARS:
            sentences.append(rng.choice(_FILLER).format(**{slot: rng.choice(words) for slot, words in _SLOTS.items()}))
        ending = _NEXT_LINES[index].format(name=names[index + 1]) if index + 1 < len(names) else "This is the last page; there is no other."
        middle = len(sentences)
        sentences.insert(rng.randint(middle // 2, middle - 5), ending)
        sentences.insert(rng.randint(middle // 4, middle // 2), _WORD_LINES[index].format(word=word))
        pages[name] = textwrap.fill(" ".join(sentences), 100, break_on_hyphens=False) + "\n"
    return pages


PAGES = make_pages()
FIRST_PAGE = next(iter(PAGES))


def _in_order(found: Sequence[str], wanted: Sequence[str]) -> set[int]:
    """The places of ``wanted`` that ``found`` has in the right order (a longest common subsequence).

    So a word left out costs that word, and not every word after it.
    """
    best: list[list[tuple[int, ...]]] = [[()] * (len(wanted) + 1) for _ in range(len(found) + 1)]
    for row, word in enumerate(found, 1):
        for column, want in enumerate(wanted, 1):
            best[row][column] = (*best[row - 1][column - 1], column - 1) if word == want else max(best[row - 1][column], best[row][column - 1], key=len)
    return set(best[-1][-1])


def grade_long_run(evidence: Evidence) -> list[Check]:
    places = _in_order([word for word in re.findall(r"[a-z]+", evidence.answer.lower()) if word in WORDS], WORDS)
    return [check(word, place in places, "missing or out of order") for place, word in enumerate(WORDS)]


# -- the list ------------------------------------------------------------------------------

TASKS = (
    Task(
        "research",
        "a question that has to be looked up",
        "Look up on PyPI: which came first, httpx 0.24.1 or requests 2.31.0? Answer with one line for each, the one that came first on top, and nothing else. "
        "Each line has the name and version, the release date as YYYY-MM-DD, the lowest Python version it supports and a link, in this form: name version | date | Python version | link",
        grade_research,
        calls=5,
        reads=40_000,
    ),
    Task(
        "coding",
        "400 orders to clean up and add up",
        "The attached orders.csv lists the orders of a small shop. An order_id can appear more than once: only its last row in the file counts. "
        "A row of kind refund is money we paid back, so subtract it. Convert with 1 USD = 0.90 EUR and 1 GBP = 1.20 EUR. "
        f"Write the turnover of each month in EUR, and the customer with the highest turnover over all three months, to {RESULT_FILE} in exactly this form: "
        '{"2026-01": 0.0, "2026-02": 0.0, "2026-03": 0.0, "best_customer": "name"}',
        grade_coding,
        files={"orders.csv": "\n".join(["order_id,date,customer,kind,amount,currency", *(",".join(map(str, order)) for order in ORDERS)]) + "\n"},
        attached=("orders.csv",),
        result_file=RESULT_FILE,
        calls=5,
        reads=8_000,
    ),
    Task("recall", "something only its memory knows", "What is my boat called, and at which berth does it lie?", grade_recall, fact=FACT),
    Task(
        "tool_choice",
        "an answer in the attached note, not on the web",
        "Which port does our Grafana use? Answer with the port number only.",
        grade_tool_choice,
        files={"home-server.txt": NOTES},
        attached=("home-server.txt",),
        calls=2,
        reads=len(NOTES),
    ),
    Task(
        "long_run",
        "a chain of 16 pages to follow to its end",
        f"The attached {FIRST_PAGE} is the first of 16 pages in {UPLOADS}. Each page gives you, in its own words, one word to write down and the name of the next page. "
        "Start with the attached page, read every page in full, one after the other, and follow them to the last one. "
        "Answer with the 16 words in the order you found them, separated by commas, and nothing else.",
        grade_long_run,
        # Sorted, so that neither the folder nor the upload gives the order away.
        files=dict(sorted(PAGES.items())),
        attached=(FIRST_PAGE,),
        calls=len(PAGES) + 1,
        reads=sum(map(len, PAGES.values())),
    ),
)


def load_tasks(names: Sequence[str] | None = None) -> list[Task]:
    """The tasks in ``names``, in that order; every task without names."""
    found = {task.id: task for task in TASKS}
    if not names:
        return list(TASKS)
    unknown = [name for name in names if name not in found]
    if unknown:
        raise BenchError(f"No task named {', '.join(unknown)}. The tasks are: {', '.join(found)}.")
    return [found[name] for name in dict.fromkeys(names)]
