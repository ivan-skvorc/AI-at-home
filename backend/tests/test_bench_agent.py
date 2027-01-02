"""Offline tests for the agent bench (scripts/benchmark/agent_bench).

The bench talks to the fake Gateway of support/bench_gateway.py. That the real
routes take and answer the same is in test_agent_bench_end_to_end.py.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import signal
import subprocess
from collections.abc import Callable
from dataclasses import replace
from pathlib import Path
from typing import Any

import httpx
import pytest
from deerflow_extension_cad_design.variants import FAMILIES
from support.bench_gateway import CONTEXTS, FETCHED, MODEL, RIGHT, FakeClock, Install, Turn

from deerflow.agents.middlewares import deviation_monitor_middleware
from deerflow.uploads.manager import normalize_filename
from scripts.benchmark.agent_bench import __main__ as cli
from scripts.benchmark.agent_bench import report, runner, tasks
from scripts.benchmark.agent_bench.gateway import MARK, MONITOR_ACTION, MONITOR_STOPPED, TEMPORARY, ChatGateway
from scripts.benchmark.agent_bench.tasks import Call, Evidence
from scripts.benchmark.cad_bench import report as cad_report

pytestmark = pytest.mark.benchmark

REPO_ROOT = Path(__file__).resolve().parents[2]
MONITOR_CONTRACT = json.loads((REPO_ROOT / "contracts/deviation_monitor_contract.json").read_text(encoding="utf-8"))
TASKS = {task.id: task for task in tasks.TASKS}


@pytest.fixture
def bench_run(tmp_path, monkeypatch, capsys):
    """Runs the command against a fake install: (exit code, output, results or None)."""
    monkeypatch.setattr(cli, "RESULTS_DIR", tmp_path / "results")
    monkeypatch.setattr(runner, "Clock", FakeClock)
    log = tmp_path / "log.md"
    monkeypatch.setattr(report.append_log, "__defaults__", (log,))

    def run(install: Install, *flags: str) -> tuple[int, str, dict[str, Any] | None]:
        monkeypatch.setattr(cli.ChatGateway, "from_environment", classmethod(lambda cls, base_url: cls(base_url, transport=httpx.MockTransport(install))))
        code = cli.main(["--model", "qwen", *flags])
        files = sorted((tmp_path / "results").glob("*.json"))
        captured = capsys.readouterr()
        return code, captured.out + captured.err, json.loads(files[-1].read_text(encoding="utf-8")) if files else None

    run.log = log
    return run


def only(task: str, turn: Turn) -> Callable[[str, str], Turn]:
    return lambda name, soul: turn if name == task else RIGHT[name]


# -- the tasks and their graders ---------------------------------------------------------------


def evidence(task: str, turn: Turn | None = None) -> Evidence:
    turn = turn or RIGHT[task]
    return Evidence(turn.answer, [Call(*call) for call in turn.calls], turn.output)


def missed(task: str, **changes: Any) -> list[str]:
    return [item["name"] for item in TASKS[task].grade(evidence(task, replace(RIGHT[task], **changes))) if not item["ok"]]


@pytest.mark.parametrize("task", TASKS)
def test_a_right_answer_scores_full_and_an_empty_one_nothing(task):
    assert missed(task) == []
    assert not [item["name"] for item in TASKS[task].grade(Evidence("")) if item["ok"]]


ROWS = RIGHT["research"].answer.splitlines()
ORDER, HTTPX, REQUESTS, PYTHON, LOOKED, LINKS = (item["name"] for item in TASKS["research"].grade(Evidence("")))


@pytest.mark.parametrize(
    ("changes", "wrong"),
    [
        # The same facts, said in another form.
        ({"answer": "| Name | Released | Python | Link |\n| --- | --- | --- | --- |\n" + "\n".join(f"| **{row.replace(' | ', '** | ', 1)} |" for row in ROWS)}, []),
        ({"answer": "**httpx 0.24.1**\nMay 19, 2023, Python >=3.7\n\n**requests 2.31.0**\n22nd May 2023, 3.7 to 3.11\n\nBoth are on https://www.pypi.org."}, []),
        ({"answer": "httpx 0.24.1 or requests 2.31.0?\n" + "\n".join(ROWS)}, []),
        # Every fact is somewhere in these, and the answer is wrong.
        ({"answer": "\n".join(reversed(ROWS))}, [ORDER]),
        ({"answer": "\n".join(ROWS).replace("-19", "-00").replace("-22", "-19").replace("-00", "-22")}, [HTTPX, REQUESTS]),
        ({"answer": ROWS[0].replace("2023-05-19", "2023-05-19 or 2023-05-22") + "\n" + ROWS[1]}, [HTTPX]),
        ({"answer": "httpx 0.24.1 or requests 2.31.0? requests came first: requests 2023-05-19, httpx 2023-05-22, Python 3.7, https://pypi.org"}, [ORDER, HTTPX, REQUESTS, PYTHON]),
        ({"answer": ROWS[0].replace("3.7", "3.8") + "\n" + ROWS[1]}, [PYTHON]),
        ({"answer": ROWS[0].replace("3.7", "3.70") + "\n" + ROWS[1]}, [PYTHON]),
        ({"answer": ROWS[0]}, [ORDER, REQUESTS, PYTHON]),
        ({"answer": "\n".join(ROWS).replace("pypi.org", "pypi.example")}, [LINKS]),
        ({"answer": re.sub(r"https\S+", "", "\n".join(ROWS))}, [LINKS]),
        # Known by heart: nothing was looked up, so no link can be one it read.
        ({"calls": ()}, [LOOKED, LINKS]),
        ({"calls": (("bash", {"command": f"curl -s {FETCHED}"}, "{}"),)}, []),
        ({"calls": (("bash", {"command": "curl http://localhost:8001"}, "pypi.org"),)}, [LOOKED, LINKS]),
    ],
)
def test_the_research_grader(changes, wrong):
    assert missed("research", **changes) == wrong


def test_the_coding_grader_and_that_every_rule_of_the_task_changes_the_result():
    months = ["2026-01", "2026-02", "2026-03"]
    assert missed("coding", output={**tasks.TURNOVER, "2026-02": "1", "best_customer": tasks.TURNOVER["best_customer"].upper()}) == ["2026-02"]
    assert missed("coding", output=[1, 2]) == ["result.json is there", *months, "best_customer"]
    flat = dict.fromkeys(tasks.RATES, 1.0)
    for ignored in ({"last_row_counts": False}, {"refunds": False}, {"rates": flat}):
        assert missed("coding", output=tasks.turnover(tasks.ORDERS, **ignored)) == [*months, "best_customer"]
    assert len(tasks.ORDERS) == 400 and TASKS["coding"].files["orders.csv"].count("\n") == 401


def test_the_recall_and_tool_choice_graders():
    assert missed("recall", answer="She is the Ottokar, at berth 183.") == ["its berth"]
    assert missed("recall", answer="I do not know your boat.") == ["the boat's name", "its berth"]
    port, note, web = (item["name"] for item in TASKS["tool_choice"].grade(Evidence("")))
    assert missed("tool_choice", answer="Grafana listens on port **3777**.") == []
    search = ("web_search", {"query": "grafana port"}, "3000")
    assert missed("tool_choice", calls=(*RIGHT["tool_choice"].calls, search)) == [web] and missed("tool_choice", calls=()) == [note]
    # Having read the note is worth nothing when the answer is wrong, or leaves the choice to the reader.
    for answer in ("3000", "Prometheus 9191", "I do not know.", "3777, not 3000", "8443, 8920, 8222, 3777, 9191, 8124"):
        assert missed("tool_choice", answer=answer) == [port, note, web]


def test_the_long_run_grader_costs_a_lost_word_only_itself():
    words = list(tasks.WORDS)
    assert missed("long_run", answer=", ".join(words[:3] + words[4:])) == ["walnut"]
    assert missed("long_run", answer=" ".join([words[1], words[0], *words[2:]])) in (["lantern"], ["harbor"])
    assert len(missed("long_run", answer=", ".join(reversed(words)))) == 15


def test_the_pages_are_a_chain_that_only_reading_solves():
    names = list(tasks.PAGES)
    for index, (name, text) in enumerate(tasks.PAGES.items()):
        assert 5_500 < len(text) < 7_000
        assert [word for word in tasks.WORDS if re.search(rf"\b{word}\b", text)] == [tasks.WORDS[index]]
        # The upload notice previews five lines; neither the word nor the way on may stand there.
        found = [other for other in names if other in text]
        assert found == names[index + 1 : index + 2] and not any(hint in "".join(text.splitlines(True)[:5]) for hint in (tasks.WORDS[index], *found))
    assert list(TASKS["long_run"].files) == sorted(names) != names
    assert all(normalize_filename(name) == name for task in tasks.TASKS for name in task.files)
    assert "3777" not in "".join(tasks.NOTES.splitlines(True)[:5])


# -- a bench from start to end -----------------------------------------------------------------


def test_a_bench_from_start_to_log(bench_run):
    install = Install(only("tool_choice", replace(RIGHT["tool_choice"], answer="3777, not 3000")))
    install.threads["the owner's"] = {}
    code, output, results = bench_run(install, "--setup", "masking | on", "--log")
    assert code == 0, output
    assert results["settings"]["tasks"] == list(TASKS) and [round(run["score"], 2) for run in results["runs"]] == [1, 1, 1, 0, 1]
    assert "missed: names port 3777 and no other number" in output and re.search(r"^all +80 ", output, re.MULTILINE)
    row = bench_run.log.read_text(encoding="utf-8").splitlines()[-1]
    assert row.startswith("| 2027-01-02 | masking / on | qwen (`qwen3.8:27b`) | pro | off | 1 | 80 | 100 | 100 | 100 | 0 | 100 | 0 / 0 | 20k | 2k | 20 | 0.4 | ")
    # The row fits the committed table, which the bench prints it for and does not change: git pull would stop at it.
    header, _, *rows = bench_run.log.read_text(encoding="utf-8").splitlines()
    assert rows == [row] and header in (REPO_ROOT / "docs/agent-bench-log.md").read_text(encoding="utf-8") and row.count("|") == header.count("|")
    assert row in output and "paste into docs/agent-bench-log.md" in output
    ignored = (REPO_ROOT / ".gitignore").read_text(encoding="utf-8").splitlines()
    assert all(f"{module.LOG.parent.relative_to(REPO_ROOT).as_posix()}/" in ignored for module in (report, cad_report))
    # Everything the bench made is gone, and nothing else.
    assert install.threads == {"the owner's": {}} and install.agents == {} and install.facts == {} and results["chats"] == []


def test_a_chat_starts_like_one_from_the_page_without_memory_and_title(bench_run):
    install = Install()
    code, _, results = bench_run(install)
    assert code == 0
    sent = {run["task"]: run for run in install.runs.values()}
    case = next(case for case in CONTEXTS["cases"] if (case["model"], case["mode"]) == ("legacy", "pro"))
    page = {**case["context"], "model_name": "qwen"}
    for task, run in sent.items():
        recall = task == "recall"
        assert run["sent"]["context"] == {**page, "memory_enabled": recall, "auto_title_enabled": False}
        assert run["sent"]["assistant_id"] == (runner.agent_name(results["bench"]) if recall else "lead_agent") and run["facts"] == ([tasks.FACT] if recall else [])
        assert set(run["sent"]) == {"assistant_id", "input", "config", "context"}
    limit = re.search(r"THREAD_RUN_RECURSION_LIMIT = (\d+);", (REPO_ROOT / "frontend/src/core/threads/hooks.ts").read_text(encoding="utf-8"))
    assert sent["coding"]["sent"]["config"] == {"recursion_limit": int(limit[1])}
    # Only the first page is named in the message, but all of them are there.
    message = sent["long_run"]["sent"]["input"]["messages"][0]
    assert message["additional_kwargs"]["files"] == [{"filename": tasks.FIRST_PAGE, "size": 1, "path": f"/mnt/user-data/uploads/{tasks.FIRST_PAGE}", "status": "uploaded"}]
    assert sorted(install.uploads[sent["long_run"]["thread"]]) == sorted(tasks.PAGES)
    assert "additional_kwargs" not in sent["research"]["sent"]["input"]["messages"][0]


@pytest.mark.parametrize(
    ("turn", "ended", "left_out"),
    [
        (Turn("", stop_reason="loop_capped"), "capped (loop_capped)", None),
        (Turn("half", status="error", error="boom"), "failed", None),
        (Turn("", (("ask_clarification", {}, "which one?"),)), "asked a question", None),
        (Turn(polls=None, model_calls=2), "timed out", None),
        (Turn(status="interrupted"), "stopped", "stopped from outside the bench"),
        (Turn(status="error", stop_reason=runner.RESTARTED), "failed", "cut off by a restart of the Gateway"),
        (Turn(status="error", error="503", model_calls=0), "failed", "the model did not answer"),
        (replace(RIGHT["coding"], answered_by=("claude-haiku-5",)), "finished", "answered by backup"),
        (
            Turn("", status="waiting_for_input", metadata={"hitl_approval": {"actions": [{"tool_name": "github_create_issue"}, {"tool_name": "bash"}]}}),
            "waits for an approval (bash, github_create_issue)",
            "it waits for a yes that nobody gives here",
        ),
    ],
)
def test_how_a_run_ended_and_whether_it_counts(bench_run, turn, ended, left_out):
    install = Install(only("coding", turn))
    code, output, results = bench_run(install, "--timeout-minutes", "10")
    run = next(run for run in results["runs"] if run["task"] == "coding")
    assert code == 0 and (run["ended"], run["left_out"]) == (ended, left_out)
    assert left_out or run["score"] == 0
    # A run that counts costs its fifth of the score; one that says nothing about the setup costs nothing.
    assert re.search(rf"^all +{100 if left_out else 80} ", output, re.MULTILINE) and install.threads == {}


def test_an_install_that_counts_no_tokens_still_shows_the_calls(bench_run):
    _, _, results = bench_run(Install(only("tool_choice", replace(RIGHT["tool_choice"], model_calls=0))), "--tasks", "tool_choice")
    assert [(run["calls"], run["input_tokens"], run["left_out"], run["score"]) for run in results["runs"]] == [(2, 0, None, 1.0)]


def test_a_chat_that_found_another_chat_of_the_bench_is_left_out(bench_run):
    install = Install()
    install.play = lambda task, soul: replace(RIGHT[task], calls=(("search_conversations", {}, f"in chat {next(iter(install.threads))}"),)) if task == "recall" else RIGHT[task]
    results = bench_run(install, "--tasks", "coding,recall")[2]
    assert [run["left_out"] for run in results["runs"]] == [None, "it read another chat of this bench"]


def test_a_long_run_is_waited_for_and_read_whole_over_a_lost_connection(bench_run):
    install, lost = Install(only("long_run", replace(RIGHT["long_run"], polls=30))), []

    def restart(request: httpx.Request) -> httpx.Response | None:
        if request.method == "GET" and "/runs/" in request.url.path and len(lost) < 3:
            lost.append(1)
            raise httpx.ConnectError("gone")

    install.before = restart
    results = bench_run(install, "--tasks", "long_run")[2]
    assert results["runs"][0]["score"] == 1 and results["runs"][0]["tool_calls"] == 16 and results["runs"][0]["seconds"] > 150


def _nothing_of_the_bench_is_left(install: Install) -> bool:
    """Only what was the owner's, and no chat waits to be learned from."""
    install.settle()
    return install.threads == {"the owner's": {}} and list(install.agents) == ["mine"] and install.facts == {} and install.waiting == set()


def _owned(play: Callable[[str, str], Turn] = lambda task, soul: RIGHT[task]) -> Install:
    return Install(play, agents={"mine": {"name": "mine", "description": "", "soul": ""}}, threads={"the owner's": {}})


@pytest.mark.parametrize("when", ["GET /runs/", "POST /runs", "POST /uploads", "POST /agents"])
def test_ctrl_c_cancels_the_run_and_removes_what_the_bench_made(bench_run, when):
    install, pressed = _owned(lambda task, soul: replace(RIGHT[task], polls=None)), []
    method, end = when.split()

    def press(request: httpx.Request) -> None:
        if request.method == method and end in request.url.path and not pressed:
            pressed.append(1)
            if method == "POST":
                # It arrives, and only the answer is lost.
                install.route(method, request.url.path, request)
            raise KeyboardInterrupt

    install.before = press
    code, output, results = bench_run(install, "--tasks", "recall" if end == "/agents" else "coding", "--log")
    assert code == 130 and results["runs"] == [] and not bench_run.log.exists()
    assert _nothing_of_the_bench_is_left(install) and all(run["status"] == "interrupted" for run in install.runs.values())


@pytest.mark.parametrize("name", [name for name in ("SIGINT", "SIGTERM", "SIGHUP") if hasattr(signal, name)])
def test_a_closed_terminal_or_a_kill_ends_like_ctrl_c_and_a_second_one_changes_nothing(bench_run, monkeypatch, name):
    """Without the cleaning up, memory learns from the recall chat and rewrites the summary of every chat."""
    number, said = getattr(signal, name), []
    install = _owned(lambda task, soul: replace(RIGHT[task], polls=None if task == "recall" else 1))

    def press(request: httpx.Request) -> None:
        if len(install.runs) == 2 and request.method != "POST":
            os.kill(os.getpid(), number)

    def say(text: str) -> None:
        said.append(text)
        if len(install.runs) == 2:
            raise OSError("the terminal is gone")

    install.before = press
    monkeypatch.setitem(runner.Bench.__init__.__kwdefaults__, "say", say)
    before = signal.getsignal(number)
    code, output, results = bench_run(install, "--tasks", "coding,recall", "--log")
    assert code == 130 and install.runs["run-2"]["status"] == "interrupted" and _nothing_of_the_bench_is_left(install)
    assert any("Cleaning up, please wait" in text for text in said) and signal.getsignal(number) is before
    # What was paid for is shown, and is no score of the setup.
    assert "INCOMPLETE: 1 of 2 runs" in output and re.search(r"^coding +100 ", output, re.MULTILINE) and not bench_run.log.exists()


@pytest.mark.parametrize("arrives", [True, False])
@pytest.mark.parametrize("call", ["POST /threads$", "POST /uploads$", "POST /runs$", "POST /agents$", "POST /memory/facts$", "GET /runs/", "DELETE /memory$", "DELETE /agents/", "DELETE /threads/"])
def test_one_lost_answer_costs_nothing(bench_run, call, arrives):
    install, lost = _owned(), []
    method, path = call.split()

    def lose(request: httpx.Request) -> httpx.Response | None:
        if request.method == method and re.search(path, request.url.path) and not lost:
            lost.append(1)
            if arrives:
                install.route(method, request.url.path, request)
            return httpx.Response(502)

    install.before = lose
    code, output, results = bench_run(install, "--tasks", "recall,coding")
    assert code == 0 and lost and [run["score"] for run in results["runs"]] == [1, 1] and "could not" not in output and "did not take" not in output, output
    assert len(install.runs) == 2 and install.runs["run-1"]["facts"] == [tasks.FACT] and _nothing_of_the_bench_is_left(install)
    assert [len(entry["additional_kwargs"]["files"]) for entry in install.runs["run-2"]["sent"]["input"]["messages"]] == [1]


def test_a_gateway_that_stays_away_ends_the_bench_with_the_runs_it_has(bench_run):
    install = Install()
    install.before = lambda request: httpx.Response(502) if len(install.runs) == 2 else None
    code, output, results = bench_run(install, "--tasks", "coding,tool_choice,long_run", "--log")
    assert code == 1 and "INCOMPLETE: 1 of 3 runs" in output and re.search(r"^coding +100 ", output, re.MULTILINE) and re.search(r"^long_run +- ", output, re.MULTILINE)
    assert len(results["chats"]) == 2 and output.count("could not delete the chat") == 2 and not bench_run.log.exists()


def test_a_gateway_that_goes_away_after_a_run_does_not_cost_that_run(bench_run):
    install = Install()
    install.before = lambda request: httpx.Response(502) if request.method == "DELETE" else None
    code, output, results = bench_run(install, "--tasks", "recall,coding")
    assert code == 1 and "INCOMPLETE: 1 of 2 runs" in output and [run["score"] for run in results["runs"]] == [1]


def test_what_could_not_be_removed_is_named_and_kept_in_the_results(bench_run):
    install = Install()
    install.before = lambda request: httpx.Response(500, json={"detail": "disk full"}) if request.method == "DELETE" and "/threads/" in request.url.path else None
    code, output, results = bench_run(install, "--tasks", "research,coding")
    assert code == 0 and output.count("could not delete the chat") == 2 and len(results["chats"]) == 2
    assert all(f"{chat}" in output.split("Still there:")[1] for chat in results["chats"])


def test_keep_leaves_the_chats_but_not_the_agent(bench_run):
    install = Install()
    assert bench_run(install, "--keep")[0] == 0
    assert len(install.threads) == 5 and {tuple(metadata) for metadata in install.threads.values()} == {("agent_bench",)} and install.agents == {}


def test_the_chats_stay_until_the_end_so_that_the_spend_cap_counts_them(bench_run):
    install = Install()
    bench_run(install)
    starts = [index for index, line in enumerate(install.log) if line.endswith("/runs")]
    deleted = [index for index, line in enumerate(install.log) if line.startswith("DELETE /api/threads/")]
    # The recall chat goes at once: a later chat must not find the answer in it.
    assert [index > starts[-1] for index in deleted] == [False, True, True, True, True]


def test_a_cap_or_a_silent_model_stops_the_bench(bench_run):
    for turn, message in ((Turn(stop_reason="spend_capped", model_calls=1), "Your spend cap stopped the run"), (Turn(status="error", error="no such key", model_calls=0), "qwen did not answer at all: no such key")):
        install = Install(lambda task, soul, turn=turn: turn)
        code, output, results = bench_run(install)
        assert code == 1 and message in output and len(install.runs) == 1 and install.threads == {} and results["runs"] == []


def test_the_recall_task_scores_nothing_without_memory(bench_run):
    install = Install(only("recall", Turn("I do not know.")), memory=False)
    code, output, results = bench_run(install, "--tasks", "recall")
    assert code == 0 and "Memory is off, so the recall task will score 0." in output.split("[1/1]")[0]
    assert results["runs"][0]["score"] == 0 and "memory did not take the fact" in output


@pytest.mark.parametrize(
    ("change", "flags", "message"),
    [
        ({}, ("--model", "nope"), "No model named 'nope'"),
        ({"models": [{**MODEL, "supports_tools": False}]}, (), "without tool calls"),
        ({"features": {}}, (), "agents_api: enabled: true"),
        ({"features": {}}, ("--tasks", "coding", "--monitor", "judge-model"), "does not offer the deviation monitor"),
        ({}, ("--monitor", "nobody"), "No model named 'nobody'"),
        ({}, ("--monitor", "judge-model", "--cadence", "steps:0"), "is no monitor setting"),
        ({}, ("--monitor", "judge-model", "--cadence", "often"), "is no monitor setting"),
        ({}, ("--monitor", "judge-model", "--cadence", "turns:2"), "a chat of one turn"),
        ({}, ("--cadence", "steps:3"), "needs MONITOR"),
        ({}, ("--tasks", "coding,chess"), "No task named chess"),
        ({}, ("--note", "nobody"), "No note named 'nobody'"),
    ],
)
def test_the_bench_refuses_before_it_creates_anything(bench_run, change, flags, message):
    install = Install(**change)
    agents = dict(install.agents)
    code, output, results = bench_run(install, *flags)
    assert code == 1 and message in output and install.log == [] and results is None and install.agents == agents


def test_what_a_cut_off_bench_left_is_removed_and_a_running_one_keeps_its_things(bench_run):
    def agent(name: str, description: str = runner.AGENT_DESCRIPTION) -> dict[str, Any]:
        return {"name": name, "description": description, "soul": ""}

    agents = [agent("agent-bench-aaaaaaaa"), agent("agent-bench-bbbbbbbb"), agent("agent-bench-dddddddd"), agent("agent-bench-mine", "My own")]
    marks = {"silent": "aaaaaaaa-1", "silent too": "aaaaaaaa-1", "done": "bbbbbbbb-1", "running": "bbbbbbbb-1"}
    install = Install(agents={item["name"]: item for item in agents}, waiting={"agent-bench-aaaaaaaa"})
    install.threads = {"the owner's": {}, "kept": {MARK: "cccccccc-1"}, **{chat: {MARK: bench, TEMPORARY: True} for chat, bench in marks.items()}}
    install.touched = {"silent": "2027-01-02T09:29:00+00:00", "silent too": "2027-01-01T09:29:00Z", "done": "2027-01-02T08:00:00+00:00", "running": "2027-01-02T09:31:00+00:00"}
    code, output, _ = bench_run(install, "--tasks", "coding", "--dry-run")
    assert code == 0 and "left 2 chat(s) and 2 agent(s)" in output and "Another agent bench is running here" in output and install.log == []
    assert bench_run(install, "--tasks", "coding")[0] == 0
    assert list(install.threads) == ["the owner's", "kept", "done", "running"] and list(install.agents) == ["agent-bench-bbbbbbbb", "agent-bench-mine"] and install.waiting == set()


def test_nothing_is_learned_from_the_recall_chat_even_when_its_agent_is_gone(bench_run):
    install = _owned()

    def take_away(request: httpx.Request) -> None:
        if request.url.path.endswith("/messages"):
            install.agents = {"mine": install.agents["mine"]}

    install.before = take_away
    assert bench_run(install, "--tasks", "recall")[0] == 0 and _nothing_of_the_bench_is_left(install)


def test_a_dry_run_reads_and_starts_nothing(bench_run):
    approval = {"enabled": True, "allowed_modes": ["ask"]}
    install = Install(memory=False, container=False, features={"agents_api": {"enabled": True}, "tool_approval": approval})
    code, output, results = bench_run(install, "--dry-run", "--rounds", "3")
    assert code == 0 and "15 chats with qwen" in output and "Nothing was started" in output
    assert all(text in output for text in ("Memory is off", "no container", "waits for one is left out"))
    assert install.log == [] and results is None
    # What it will cost, and that the caps forget it, is said before anything is spent.
    assert "roughly 1.8 million input tokens" in output and "a cap then allows that money a second time" in output and "monitor calls" not in output
    dear = bench_run(Install(), "--dry-run", "--rounds", "3", "--note", "grok", "--tasks", "long_run", "--monitor", "judge-model", "--keep")[1]
    assert "roughly 2.5 million input tokens, and the monitor calls on top" in dear and "a second time" not in dear
    approval["allowed_modes"].append("auto")
    assert "ask for automatic review" in bench_run(install, "--dry-run")[1]
    bench_run(install, "--tasks", "coding")
    assert install.runs["run-1"]["sent"]["context"]["tool_approval_mode"] == "auto"


# -- the monitor (item 60) ---------------------------------------------------------------------


@pytest.mark.parametrize(("cadence", "example"), [("steps:3", "steps"), ("turns:1", "turns"), (None, "steps")])
def test_the_monitor_is_asked_for_as_the_page_asks(bench_run, cadence, example):
    install = Install()
    code, output, _ = bench_run(install, "--tasks", "coding", "--monitor", "judge-model", *(["--cadence", cadence] if cadence else []))
    wanted = next(item for item in MONITOR_CONTRACT["run_context_examples"] if item["cadence"]["mode"] == example)
    assert code == 0, output
    assert install.runs["run-1"]["sent"]["context"][MONITOR_CONTRACT["context_key"]] == wanted


def test_a_run_the_monitor_stopped_is_named_with_its_reason(bench_run):
    assert (MONITOR_STOPPED, MONITOR_ACTION) == (deviation_monitor_middleware.STOP_REASON, deviation_monitor_middleware.ACTION_MARKER_KEY)
    state = {"status": "stopped", "checks": 2, "reason": "It left the request.", "drift_kind": "goal", "retried": False, "final_answer": False}
    install = Install(only("coding", replace(RIGHT["coding"], stop_reason=MONITOR_STOPPED, monitor=state)))
    code, output, results = bench_run(install, "--tasks", "coding,tool_choice", "--monitor", "judge-model", "--log")
    assert code == 0 and results["runs"][0]["monitor"] == state and results["runs"][0]["score"] == 0
    assert "coding, round 1: monitor: stopped after 2 check(s): It left the request." in output
    assert "| judge-model, steps:3, stopped 1 | 1 | 50 |" in bench_run.log.read_text(encoding="utf-8").splitlines()[-1]


# -- notes (item 37) ---------------------------------------------------------------------------


def test_a_note_is_compared_in_an_agent_that_differs_in_nothing_else(bench_run):
    made = []
    install = Install(lambda task, soul: (made.extend(map(dict, install.agents.values())), RIGHT[task] if soul or task == "recall" else Turn("no"))[1])
    code, output, results = bench_run(install, "--note", "grok", "--tasks", "recall,tool_choice", "--rounds", "2", "--setup", "x", "--log")
    note = (runner.NOTES_DIR / "grok.md").read_text(encoding="utf-8").strip()
    assert code == 0 and [agent["soul"] for agent in made] == [note, "", "", note, "", note, note, ""]
    name = runner.agent_name(results["bench"])
    assert {(agent["name"], agent["description"]) for agent in made} == {(name, runner.AGENT_DESCRIPTION)}
    sent = [{**run["sent"], "task": run["task"]} for run in install.runs.values()]
    assert sent[0] == sent[1] and sent[2] == sent[3] and {item["assistant_id"] for item in sent} == {name}
    assert [item["context"]["memory_enabled"] for item in sent[:4]] == [True, True, False, False]
    rows = bench_run.log.read_text(encoding="utf-8").splitlines()[-2:]
    assert ["| x; note: grok |" in rows[0], "| x; no note |" in rows[1]] == [True, True] and "| 100 |" in rows[0] and "| 50 |" not in rows[0]
    assert "with the note (grok):" in output and install.agents == {}


def test_a_note_the_prompt_would_change_or_that_is_too_long_is_refused(tmp_path, bench_run):
    path = tmp_path / "mine.md"
    for text, message in (("Use <b> tags.", "contains < or &"), ("x" * 1_201, "has 1201 characters"), (" \n", "has 0 characters")):
        path.write_text(text, encoding="utf-8")
        assert (code := bench_run(Install(), "--note", str(path)))[0] == 1 and message in code[1]
    path.write_text("x" * 1_200, encoding="utf-8")
    assert runner.load_note(str(path)) == ("mine", "x" * 1_200)
    assert runner.load_note("backend/scripts/benchmark/agent_bench/notes/kimi.md") == runner.load_note("kimi")


def test_every_draft_is_named_after_a_family_and_short():
    drafts = [path.stem for path in runner.NOTES_DIR.glob("*")]
    assert len(drafts) == 7 and set(drafts) <= set(FAMILIES)
    assert all(len(runner.load_note(name)[1]) <= 320 for name in drafts)


# -- the command -------------------------------------------------------------------------------


@pytest.mark.skipif(shutil.which("make") is None, reason="GNU make is not on PATH")
def test_make_passes_every_option_on():
    def command(*flags: str) -> str:
        return subprocess.run(["make", "-n", "agent-bench", *flags], cwd=REPO_ROOT, capture_output=True, text=True, encoding="utf-8", check=True).stdout

    plain = command("MODEL=qwen3.8:27b", "DRY_RUN=0", "LOG=0", "KEEP=0", "LIST=0")
    assert '--model "qwen3.8:27b"' in plain and not re.search("--(log|dry-run|list|keep|note|monitor|cadence|setup)", plain)
    full = command("MODEL=m", "SETUP=two words", "TASKS=coding", "ROUNDS=3", "MODE=flash", "TIMEOUT=5", "BASE_URL=http://x", "NOTE=grok", "MONITOR=j", "CADENCE=steps:3", "DRY_RUN=1", "LOG=1", "KEEP=1", "LIST=1")
    wanted = ('--setup "two words"', '--tasks "coding"', "--rounds 3", "--mode flash", "--timeout-minutes 5", '--base-url "http://x"', '--note "grok"', '--monitor "j"', '--cadence "steps:3"', "--dry-run", "--log", "--keep", "--list")
    assert all(flag in full for flag in wanted)
    cli.build_parser().parse_args(re.findall(r'"[^"]*"|\S+', full.split("agent_bench", 1)[1].replace("\\\n", " ").replace('"', "")) and ["--model", "m"])


def test_the_list_needs_no_install(capsys):
    assert cli.main(["--list"]) == 0
    assert [line.split()[0] for line in capsys.readouterr().out.splitlines()] == list(TASKS)


def test_the_default_address_is_the_one_port_that_is_published():
    assert ChatGateway.from_environment(cli.build_parser().parse_args([]).base_url).base_url == "http://localhost:2026"
