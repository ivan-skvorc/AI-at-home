"""Offline tests for the CAD bench (scripts/benchmark/cad_bench).

The bench talks to a fake Gateway: ``httpx.MockTransport`` with the Gateway's
routes, and behind the actions route the CAD extension's real ``Designs`` on a
real store, with only the host's AgentRuns faked. So a payload the extension
would refuse, or read otherwise than the page's, fails here. The version folders
are what cadkit wrote for the tasks' reference models (fixtures/cad_bench/).
"""

from __future__ import annotations

import asyncio
import copy
import json
import re
import shutil
import subprocess
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import httpx
import pytest
from deerflow_extension_api import AgentRun, AgentRunError
from deerflow_extension_cad_design.actions import ACTIONS, DESIGN_RUN_STEPS, Designs, HostSandbox, design_run_context
from deerflow_extension_cad_design.constants import LANGUAGES
from deerflow_extension_cad_design.store import Store

from deerflow.agents.middlewares import spend_budget_middleware
from deerflow.runtime.runs import manager as run_manager
from scripts.benchmark.cad_bench import __main__ as cli
from scripts.benchmark.cad_bench import report
from scripts.benchmark.cad_bench.compare import better, compare, sign_test
from scripts.benchmark.cad_bench.gateway import Gateway, auth_headers, run_context
from scripts.benchmark.cad_bench.grading import GRADED_FILES, SLICER_PROBLEM, grade
from scripts.benchmark.cad_bench.runner import ARMS, RESTARTED, Bench, answered_by_another, load, make_plan, new_results, save
from scripts.benchmark.cad_bench.tasks import BenchError, load_tasks

pytestmark = pytest.mark.benchmark

REPO_ROOT = Path(__file__).resolve().parents[2]
FIXTURES = Path(__file__).parent / "fixtures/cad_bench"
EVIDENCE = json.loads((FIXTURES / "evidence.json").read_text(encoding="utf-8"))
CONTEXTS = json.loads((REPO_ROOT / "contracts/cad_bench_run_context.json").read_text(encoding="utf-8"))
PAGE = REPO_ROOT / "backend/extensions/sources/deerflow-extension-cad-design/ui/page.js"
CADKIT = REPO_ROOT / "skills/public/cad-modeling/scripts/cadkit.py"
TASKS = {task.id: task for task in load_tasks()}
FOLDER = "/mnt/user-data/outputs/design"
MODEL = {"name": "qwen", "model": "qwen3.8:27b", "supports_tools": True, "size_bytes": 17_000_000_000, "reasoning": CONTEXTS["models"]["legacy"]}
CLOUD = {"name": "grok", "model": "x-ai/grok-4.7", "supports_tools": True, "reasoning": CONTEXTS["models"]["always-thinks"]}
HAIKU = {"name": "backup", "model": "claude-haiku-5", "supports_tools": True}


# -- the fake install ------------------------------------------------------------------------


@dataclass
class Outcome:
    """What the model did in one run."""

    files: dict[str, Any] | None = None
    status: str = "success"
    stop_reason: str | None = None
    error: str | None = None
    calls: int = 10
    answered_by: tuple[str, ...] = ("qwen3.8:27b",)
    text: str = "v1 is ready."
    #: How many polls see the run in progress; None never ends by itself.
    polls: int | None = 1


@dataclass
class HostRun:
    thread_id: str
    request: dict[str, Any]
    outcome: Outcome
    status: str = "running"
    seen: int = 0
    settled: bool = False


@dataclass
class Install:
    """The host behind the extension: its runs, the message feed and the thread's files."""

    folder: Path
    #: (task id, forced (variant, notes) or None) -> what the model does.
    play: Callable[[str, tuple | None], Outcome]
    models: list[dict[str, Any]] = field(default_factory=lambda: [MODEL, CLOUD])
    actions: list[str] = field(default_factory=lambda: [*dict.fromkeys([*ACTIONS, "set_variant"])])
    container: bool = True
    memory: bool = False
    runs: dict[str, HostRun] = field(default_factory=dict)
    forced: dict[str, tuple] = field(default_factory=dict)
    calls: list[tuple[str, dict[str, Any]]] = field(default_factory=list)
    deleted_threads: list[str] = field(default_factory=list)
    #: Called before each request; raises to break the connection, or answers in the Gateway's place.
    before: Callable[[httpx.Request], httpx.Response | None] = lambda request: None

    def __post_init__(self) -> None:
        self.sandbox = HostSandbox()
        self.sandbox.container = self.container
        self.designs = Designs(Store(self.folder / "designs.sqlite"), self.sandbox)
        self.threads = 0

    # The host's AgentRuns, as far as the extension uses it.
    async def create_thread(self, *, metadata=None):
        self.threads += 1
        return f"thread-{self.threads}"

    async def start(self, *, thread_id, **request):
        assert not any(run.status == "running" for run in self.runs.values()), "two runs at once"
        run_id = f"run-{len(self.runs) + 1}"
        text = request["input"]["messages"][0]["content"]
        task = next(task.id for task in TASKS.values() if task.prompt == text)
        self.runs[run_id] = HostRun(thread_id, request, self.play(task, self.forced.get(thread_id)))
        return AgentRun(thread_id=thread_id, run_id=run_id, status="pending")

    async def get(self, *, thread_id, run_id):
        run = self.runs[run_id]
        if run.status == "running":
            run.seen += 1
            if run.outcome.polls is not None and run.seen > run.outcome.polls:
                run.status = run.outcome.status
        ended = run.status != "running"
        return AgentRun(thread_id=thread_id, run_id=run_id, status=run.status, stop_reason=run.outcome.stop_reason if ended else None, error=run.outcome.error if ended else None)

    async def cancel(self, *, thread_id, run_id):
        if self.runs[run_id].status != "running":
            raise AgentRunError(409, f"Run {run_id} is not cancellable")
        self.runs[run_id].status = "interrupted"

    async def list_messages(self, *, thread_id, before_seq=None, limit=50):
        rows = []
        for run_id, run in self.runs.items():
            if run.thread_id != thread_id:
                continue
            rows.append({"seq": 1, "run_id": run_id, "content": {"type": "human", "content": run.request["input"]["messages"][0]["content"]}, "metadata": {}})
            for index, name in enumerate(run.outcome.answered_by):
                last = index == len(run.outcome.answered_by) - 1
                content = {"type": "ai", "content": run.outcome.text if last else "", "tool_calls": [] if last else [{"id": "c", "name": "bash", "args": {"command": "cadkit"}}]}
                rows.append({"seq": index + 2, "run_id": run_id, "content": content, "metadata": {"caller": "lead_agent", "model": name}})
        # Two rows a page, so the bench has to follow the host's cursor.
        older = [row for row in rows if before_seq is None or row["seq"] < before_seq]
        page = older[-2:]
        return {"data": page, "has_more": len(older) > 2, "next_before_seq": page[0]["seq"] if len(older) > 2 else None}

    async def delete_thread(self, *, thread_id):
        self.deleted_threads.append(thread_id)

    def act(self, name: str, payload: dict[str, Any]) -> dict[str, Any]:
        context = SimpleNamespace(principal=SimpleNamespace(user_id="owner"), agent_runs=self, policy=None)
        if name == "set_variant" and not hasattr(self.designs, "set_variant"):
            # The action's contract, for an installed extension that does not have it yet.
            assert set(payload) == {"design_id", "variant", "notes"}
            assert payload["variant"] in (None, "standard", "compact") and payload["notes"] in (None, True, False)
            answer = {"variant": payload["variant"], "notes": payload["notes"]}
        else:
            answer = asyncio.run(getattr(self.designs, name)(payload, context))
        if name == "set_variant":
            design = self.designs.store.get_design("owner", payload["design_id"])
            self.forced[design["thread_id"]] = (payload["variant"], payload["notes"])
        return answer

    def __call__(self, request: httpx.Request) -> httpx.Response:
        if (answer := self.before(request)) is not None:
            return answer
        path = request.url.path
        if path == "/api/plugins":
            return httpx.Response(200, json=[{"namespace": "cad-design", "settings": {"enabled": True}, "backend_actions": self.actions}])
        if path == "/api/memory/config":
            return httpx.Response(200, json={"enabled": self.memory, "injection_enabled": self.memory})
        if path == "/api/models":
            return httpx.Response(200, json={"models": self.models})
        if action := re.fullmatch(r"/api/plugins/cad-design/actions/(\w+)", path):
            payload = json.loads(request.content)
            self.calls.append((action[1], payload))
            try:
                return httpx.Response(200, json=self.act(action[1], payload))
            except AgentRunError as exc:
                return httpx.Response(exc.status_code, json={"detail": str(exc)})
            except ValueError:
                return httpx.Response(422, json={"detail": "Invalid plugin action input."})
        if path == "/api/threads/search":
            # A chat still counts as running at the first look after its run ended.
            assert json.loads(request.content)["status"] == "running"
            busy = [run for run in self.runs.values() if not run.settled]
            for run in busy:
                run.settled = run.status != "running"
            return httpx.Response(200, json=[{"thread_id": run.thread_id, "status": "running"} for run in busy])
        if found := re.fullmatch(r"/api/threads/([^/]+)/runs/([^/]+)", path):
            run = self.runs[found[2]]
            asked = run.request["context"]["model_name"]
            # Until the chat stops counting as running, the record holds a snapshot that lacks the last call.
            calls = run.outcome.calls if run.settled else max(run.outcome.calls - 1, 0)
            return httpx.Response(200, json={"run_id": found[2], "llm_call_count": calls, "total_input_tokens": calls * 900, "total_output_tokens": calls * 100, "total_tokens": calls * 1000, "model_name": asked})
        if found := re.fullmatch(r"/api/threads/([^/]+)/files", path):
            files = self._files(found[1])
            if files is None:
                return httpx.Response(404, json={"detail": "Path not found"})
            # A failed render's folder may stay behind; the newest number counts, not the last name.
            return httpx.Response(200, json={"entries": [{"name": name, "kind": kind} for name, kind in (("v10", "directory"), ("v9", "directory"), ("notes.md", "file"))]})
        if found := re.fullmatch(r"/api/threads/([^/]+)/artifacts" + FOLDER + r"/v10/(.+)", path):
            files = self._files(found[1]) or {}
            return httpx.Response(200, json=files[found[2]]) if found[2] in files else httpx.Response(404, json={"detail": "Artifact not found"})
        raise AssertionError(f"unexpected request {request.method} {path}")

    def _files(self, thread_id: str) -> dict[str, Any] | None:
        return next((run.outcome.files for run in self.runs.values() if run.thread_id == thread_id), None)


class FakeClock:
    """Time that passes only when the bench sleeps."""

    def __init__(self) -> None:
        self.now = 0.0
        self.on_sleep: Callable[[], None] = lambda: None

    def monotonic(self) -> float:
        return self.now

    def sleep(self, seconds: float) -> None:
        self.now += seconds
        self.on_sleep()

    @staticmethod
    def stamp() -> str:
        return "2026-12-31T12:00:00+00:00"


def right(task: str) -> dict[str, Any]:
    return EVIDENCE["right"][task]


def wrong(task: str) -> dict[str, Any]:
    return next(entry["files"] for entry in EVIDENCE["wrong"] if entry["task"] == task)


def gateway_of(install: Install) -> Gateway:
    return Gateway("http://install", transport=httpx.MockTransport(install))


def give_notes(monkeypatch: pytest.MonkeyPatch, *families: str) -> None:
    """The families that have a note, whatever the installed extension's table holds today."""
    monkeypatch.setattr("deerflow_extension_cad_design.notes.FAMILY_NOTES", dict.fromkeys(families, "a note"), raising=False)


@pytest.fixture
def bench_run(tmp_path, monkeypatch, capsys):
    """``make cad-bench`` against a fake install: (install, *flags) -> exit code, output, results file."""
    clock = FakeClock()
    results = tmp_path / "results"
    log = tmp_path / "cad-bench-log.md"
    monkeypatch.setattr(cli, "RESULTS_DIR", results)
    monkeypatch.setattr(cli, "append_log", lambda result: report.append_log(result, log))
    monkeypatch.setattr(cli, "Bench", lambda *args: Bench(*args, clock=clock))

    def run(install: Install, *flags: str) -> tuple[int, str, Path | None]:
        monkeypatch.setattr(Gateway, "from_environment", classmethod(lambda cls, url: gateway_of(install)))
        code = cli.main(list(flags))
        captured = capsys.readouterr()
        return code, captured.out + captured.err, next(iter(sorted(results.glob("*.json"))), None)

    run.clock, run.log = clock, log
    return run


# -- tasks and grading -----------------------------------------------------------------------


def test_every_task_is_complete_and_has_a_reference():
    assert [task.kind for task in TASKS.values()] == ["single"] * 10 + ["multi"] * 4
    assert set(TASKS) == {path.stem for path in FIXTURES.glob("*.scad")} == set(EVIDENCE["right"])
    # The tasks with rounded edges, a shell and a loft also have a CadQuery part: faceted and exact solids must both pass.
    assert {"corner_tray", "hose_adapter", "pen_block", "post_plate"} == {path.stem for path in FIXTURES.glob("*.py")} == set(EVIDENCE["right_cadquery"])
    for task in TASKS.values():
        bodies = task.expect["bodies"]
        assert len(task.prompt) <= 8000 and task.prompt.isascii()
        assert (len(bodies) > 1) == (task.kind == "multi")
        # A body that is graded by name must be named by the prompt.
        assert task.kind == "single" or all(re.search(rf"named .*\b{name}\b", task.prompt) for name in bodies), task.id
        for want in bodies.values():
            assert set(want) == {"size_mm", "volume_mm3", "through_holes"} and len(want["size_mm"]) == 3


@pytest.mark.parametrize(("parts", "task"), [(parts, task) for parts in ("right", "right_cadquery") for task in sorted(EVIDENCE[parts])])
def test_the_reference_part_passes(parts, task):
    result = grade(EVIDENCE[parts][task], TASKS[task].expect)
    assert result.unusable is None
    assert [item for item in (*result.expectations, *result.checks) if not item["ok"]] == []


MISSES = {
    "a block without its holes": ["part: volume", "part: through holes"],
    "the bore 1 mm too narrow": ["part: volume"],
    "drawn 1 mm too thick": ["part: size", "part: volume"],
    "the bore without its bed chamfer": ["print"],
    "a tooth cut off the bar": ["part: closed solid in one piece", "part: volume", "print"],
    "the cap sunk into the rim": ["gap jar / cap", "poses", "print"],
    "a round hole instead of a D": ["knob: volume"],
    "the hub laid beside the ring to print": ["hub prints inside ring"],
    "the edges round the top left sharp": ["part: volume"],
    "the inside corner of the L left sharp": ["part: volume"],
    "a cone in place of the loft": ["part: volume"],
    "the foot without its fillet": ["part: volume"],
}


@pytest.mark.parametrize("entry", EVIDENCE["wrong"], ids=lambda entry: entry["what"])
def test_a_wrong_part_fails_for_the_right_reason(entry):
    result = grade(entry["files"], TASKS[entry["task"]].expect)
    missed = [item["name"] for item in (*result.expectations, *result.checks) if not item["ok"]]
    if entry["what"] == "clip and rod drawn as one body":
        # Neither body can be found, so nothing that is asked of one is met.
        assert result.met == 0 and missed[0] == "bodies" and missed[-1] == "poses"
    else:
        assert missed == MISSES[entry["what"]]


def test_the_grader_reads_what_a_model_may_have_done_to_the_files():
    expect = TASKS["jar_and_cap"].expect
    full = len(grade(right("jar_and_cap"), expect).expectations)
    for files in ({}, {"report.json": None}, {"report.json": []}, {"report.json": {"bodies": {"jar": {"error": "empty"}}}}):
        result = grade(files, expect)
        assert result.unusable and result.met == result.passed == 0 and len(result.expectations) == full
    odd = {
        "report.json": {"bodies": {"jar": {"size_mm": ["50", None, 40], "volume_mm3": True}, "cap": 3}, "assembled": {"gaps": [None, {"pair": 1}]}},
        "spec.json": {"results": "yes", "failed": None},
        "check.json": {"clashes": False, "results": [1]},
        "print/print.json": {"problems": "none", "waived": [], "captive": 4},
    }
    assert grade(odd, expect).met == 1 and grade(odd, expect).passed == 0  # both names are there, nothing else


def test_a_right_fit_drawn_with_other_facets_is_met():
    # cadkit measured 0.297 mm on this ring drawn with 48 segments around a hub drawn with 128: the task allows both.
    files = copy.deepcopy(right("swivel_ring"))
    files["report.json"]["assembled"]["gaps"][0]["min_gap_mm"] = 0.297
    assert [item for item in grade(files, TASKS["swivel_ring"].expect).expectations if not item["ok"]] == []


def test_the_bench_reads_the_words_cadkit_and_the_host_write():
    """The evidence is a recording, so only this notices when a file, a key or a line of theirs is renamed."""
    cadkit = CADKIT.read_text(encoding="utf-8")
    keys = ("bodies", "size_mm", "watertight", "shells", "volume_mm3", "through_holes", "assembled", "gaps", "pair", "min_gap_mm", "results", "passed", "failed", "clashes", "floating", "problems", "waived", "captive")
    assert [key for key in keys if f'"{key}"' not in cadkit] == []
    assert [name for name in GRADED_FILES if f'"{name.rsplit("/", 1)[-1]}"' not in cadkit] == []
    assert "{inner} lies inside {outer}'s outline" in cadkit and f'f"{SLICER_PROBLEM} ' in cadkit
    assert RESTARTED == run_manager.ORPHAN_RECOVERY_STOP_REASON and spend_budget_middleware.STOP_REASON == "spend_capped"


def test_only_open_problems_of_cadkit_itself_count_against_the_print():
    files = {**right("funnel"), "print/print.json": {"problems": ["funnel: thin", "slicer says: low bed adhesion"], "waived": {"funnel: thin": "it is a rim"}}}
    assert grade(files, TASKS["funnel"].expect).passed == 2
    files["print/print.json"]["waived"] = {}
    assert [item["detail"] for item in grade(files, TASKS["funnel"].expect).checks if not item["ok"]] == ["funnel: thin"]


# -- the request is the page's ---------------------------------------------------------------


@pytest.mark.parametrize("case", CONTEXTS["cases"], ids=lambda case: f"{case['model']}-{case['mode']}")
def test_the_run_context_is_the_one_the_page_sends(case):
    # frontend/tests/unit/core/extensions/composer-controls.test.ts holds the page's side to the same cases.
    assert run_context({"name": case["model"], "reasoning": CONTEXTS["models"][case["model"]]}, case["mode"]) == case["context"]


def test_a_bench_run_starts_like_a_run_from_the_page(tmp_path, bench_run):
    # What the page puts into its prompt for a new design: no version is on screen, so nothing is attached, pointed at or edited.
    source = PAGE.read_text(encoding="utf-8")
    sent = re.search(r"async function sendPrompt\(\).*?await startRun\(\s*\{(.*?)\n      \},", source, re.DOTALL)[1]
    assert [line.strip() for line in sent.strip().splitlines()] == [
        "design_id: design.id,",
        "text: value,",
        "...viewing,",
        "...options,",
        "...(stored.length ? { files: stored } : {}),",
        "...(pick ? { pick } : {}),",
        "...(edits ? { edited: edits.edited } : {}),",
    ], "ui/page.js sends something else now; make cad_bench/gateway.py prompt() send it too"

    install = Install(tmp_path, lambda task, forced: Outcome(right(task)))
    assert bench_run(install, "--model", "qwen", "--tasks", "funnel")[0] == 0
    context = run_context(MODEL, "pro")
    prompts = [payload for name, payload in install.calls if name == "prompt"]
    assert [set(payload) for payload in prompts] == [{"design_id", "text", "context"}] * 2
    for payload, run in zip(prompts, install.runs.values()):
        assert payload["context"] == context
        # The arm is held in the extension's store; the run the host starts is the page's, whatever the arm.
        assert run.request == {
            "input": {"messages": [{"role": "user", "content": TASKS["funnel"].prompt}]},
            "context": design_run_context(context, payload["design_id"]),
            "stream_mode": ["values", "messages-tuple"],
            "recursion_limit": DESIGN_RUN_STEPS,
        }
    created = [payload for name, payload in install.calls if name == "create_design"]
    assert [(payload["choice"], payload["language"]) for payload in created] == [({"model_name": "qwen", "mode": "pro", "reasoning_effort": "medium"}, "openscad")] * 2


def test_the_credential_goes_as_the_page_sends_it():
    assert auth_headers(None) == {}
    assert auth_headers("dfp_abc") == {"Authorization": "Bearer dfp_abc"}
    headers = auth_headers("eyJ.session.token")
    assert "Authorization" not in headers  # a bearer header would make the Gateway ignore the session
    assert headers["Cookie"] == f"access_token=eyJ.session.token; csrf_token={headers['X-CSRF-Token']}"
    with pytest.raises(BenchError, match="characters"):
        auth_headers("a; csrf_token=b\r\n")


# -- the whole flow --------------------------------------------------------------------------


def tuned_is_better(task: str, forced: tuple | None) -> Outcome:
    """The tuned arm makes every part right; standard spoils the ones there is a wrong folder for."""
    if forced is None or task == "gusset_bracket":
        return Outcome(right(task))
    return Outcome(wrong(task), calls=20)


def test_a_bench_from_start_to_log(tmp_path, bench_run):
    install = Install(tmp_path, tuned_is_better)
    code, output, path = bench_run(install, "--model", "qwen", "--log")
    assert code == 0, output

    # One run at a time (Install.start asserts it), A B then B A.
    results = load(path)
    order = [(run["task"], run["arm"]) for run in results["runs"]]
    assert order[:4] == [("cable_comb", "tuned"), ("cable_comb", "standard"), ("corner_tray", "standard"), ("corner_tray", "tuned")]
    assert len(order) == 28 and sorted(arm for _, arm in order[::2]) == ["standard"] * 7 + ["tuned"] * 7
    # Tuned is left to the extension's own selector; standard is forced without the family's note.
    forced = [payload for name, payload in install.calls if name == "set_variant"]
    assert len(forced) == 14 and all(payload["variant"] == "standard" and payload["notes"] is False for payload in forced)

    run = next(run for run in results["runs"] if (run["task"], run["arm"]) == ("drill_guide", "standard"))
    assert (run["ended"], run["hard_failure"], run["version"], run["met"], run["expected"]) == ("finished", None, 10, 3, 5)
    assert (run["calls"], run["total_tokens"], run["seconds"], run["answered_by"]) == (20, 20_000, 5.0, ["qwen3.8:27b"])
    assert results["model"] == {"id": "qwen3.8:27b", "family": "qwen3-8-27b", "size_bytes": 17_000_000_000}
    assert results["current"] is None and results["finished_at"]
    assert set(results["revision"]) == {"commit", "changed"}  # both None outside a git checkout

    assert "cost model calls" in output.split("[1/28]")[0], "the cost is stated before the first run"
    assert "13 won, 0 lost, 1 tied; one-sided sign test p = 0.000" in output
    assert "tuned is better than standard on these tasks: it won 13 of 13 decided pairs" in output
    assert re.search(r"funnel +round 1 +tuned better +checks passed", output)

    # The row fits the committed table, which the bench prints it for and does not change.
    header, _, *rows = bench_run.log.read_text(encoding="utf-8").splitlines()
    assert len(rows) == 1 and rows[0].count("|") == header.count("|") and header in report.COMMITTED_LOG.read_text(encoding="utf-8")
    assert rows[0] in output and "paste into docs/cad-bench-log.md" in output
    assert "| 13 / 0 / 1 | 0.000 |" in rows[0]
    # Reading a finished file again needs no install and adds no second row.
    code, output, _ = bench_run(None, "--resume", str(path), "--log")
    assert code == 0 and "has this result already" in output


def test_each_arm_forces_its_own_brief_and_the_last_arm_is_the_baseline(tmp_path, bench_run, monkeypatch):
    give_notes(monkeypatch, "qwen")
    install = Install(tmp_path, lambda task, forced: Outcome(right(task)))
    code, output, _ = bench_run(install, "--model", "qwen", "--tasks", "funnel", "--arms", "tuned,compact,notes,standard")
    assert code == 0
    # By design, in the order of the arms: tuned is never forced, notes is the standard text with the family's note.
    assert install.forced == {"thread-2": ("compact", False), "thread-3": ("standard", True), "thread-4": ("standard", False)}
    assert re.findall(r"(\w+) against (\w+), pair by pair", output) == [("tuned", "standard"), ("compact", "standard"), ("notes", "standard")]


def test_a_language_arm_creates_its_designs_in_that_language_and_leaves_the_text_alone(tmp_path, bench_run):
    install = Install(tmp_path, lambda task, forced: Outcome(right(task)))
    code, output, path = bench_run(install, "--model", "qwen", "--tasks", "funnel", "--arms", "solidcraft,cadquery,openscad", "--log")
    assert code == 0, output
    stored = {design["title"]: design["language"] for design in gateway_of(install).action("list_designs", {})["designs"]}
    assert stored == {f"Bench: funnel, {language}, round 1": language for language in ("openscad", "cadquery", "solidcraft")}
    # No text is forced, so each design is told what the owner's own in that language is told.
    assert install.forced == {}
    assert re.findall(r"(\w+) against (\w+), pair by pair", output) == [("solidcraft", "openscad"), ("cadquery", "openscad")]
    assert [row.split(" | ")[3] for row in report.log_rows(load(path))] == ["solidcraft / openscad", "cadquery / openscad"]
    # A language the extension gains or drops needs its arm, and every other arm is OpenSCAD.
    assert {name: arm.language for name, arm in ARMS.items() if arm.language == name} == {language: language for language in LANGUAGES}
    assert {arm.language for name, arm in ARMS.items() if name not in LANGUAGES} == {"openscad"}


def test_a_task_solidcraft_cannot_meet_is_left_out_and_named(tmp_path, bench_run):
    """cadkit lays a SolidCraft design's bodies side by side to print, so none prints inside another."""
    install = Install(tmp_path, lambda task, forced: Outcome(right(task)))
    code, output, _ = bench_run(install, "--model", "qwen", "--arms", "solidcraft,openscad", "--dry-run")
    assert code == 0 and "Without swivel_ring: a SolidCraft design cannot print one body inside another" in output
    assert "26 design runs on qwen, one at a time: 13 pairs" in output and "swivel_ring, round" not in output
    code, output, path = bench_run(install, "--model", "qwen", "--arms", "solidcraft,openscad", "--tasks", "swivel_ring,funnel")
    assert code == 0 and "Without swivel_ring" in output and load(path)["settings"]["tasks"] == ["funnel"]
    code, output, _ = bench_run(install, "--model", "qwen", "--arms", "solidcraft,openscad", "--tasks", "swivel_ring")
    assert code == 1 and "cad_bench: Without swivel_ring" in output
    # CadQuery's file places its bodies itself, so that comparison keeps every task.
    assert "28 design runs" in bench_run(install, "--model", "qwen", "--arms", "cadquery,openscad", "--dry-run")[1]


def test_an_interrupted_bench_cancels_its_run_and_resumes_without_repeating_one(tmp_path, bench_run):
    install = Install(tmp_path, lambda task, forced: Outcome(right(task), polls=3))
    flags = ("--model", "qwen", "--tasks", "funnel,rod_clip")

    def interrupt() -> None:
        if len(install.runs) == 3:
            raise KeyboardInterrupt

    bench_run.clock.on_sleep = interrupt
    code, output, path = bench_run(install, *flags)
    assert code == 130 and f"RESUME={path}" in output and "pair by pair" not in output
    assert [run.status for run in install.runs.values()] == ["success", "success", "interrupted"]
    results = load(path)
    assert len(results["runs"]) == 2 and results["current"] is None and len(results["abandoned"]) == 1

    bench_run.clock.on_sleep = lambda: None
    code, output, path = bench_run(install, "--resume", str(path))
    assert code == 0 and "2 runs done, 2 to go" in output
    # The interrupted run is done again on a design of its own; nothing finished is.
    assert len(install.runs) == 5
    assert sorted((run["task"], run["arm"]) for run in load(path)["runs"]) == [("funnel", "standard"), ("funnel", "tuned"), ("rod_clip", "standard"), ("rod_clip", "tuned")]
    with pytest.raises(BenchError, match="of qwen, not of grok"):
        cli.run(cli.build_parser().parse_args(["--resume", str(path), "--model", "grok"]), gateway_of(install))


def test_a_run_that_could_not_be_cancelled_is_cancelled_before_the_next_one_starts(tmp_path, bench_run):
    """Ctrl-C while the Gateway is away: the run goes on there, so the results file must keep it."""
    install = Install(tmp_path, lambda task, forced: Outcome(right(task), polls=None if not install.runs else 1))

    def away(request: httpx.Request) -> None:
        raise httpx.ConnectError("refused")

    def interrupt() -> None:
        install.before = away
        raise KeyboardInterrupt

    bench_run.clock.on_sleep = interrupt
    code, output, path = bench_run(install, "--model", "qwen", "--tasks", "funnel")
    assert code == 130 and "could not cancel the run in progress" in output
    assert install.runs["run-1"].status == "running" and load(path)["current"]["run_id"] == "run-1"

    bench_run.clock.on_sleep, install.before = lambda: None, lambda request: None
    # A session that ran out while the bench was away: nothing is started beside the run it cannot stop.
    install.before = lambda request: httpx.Response(401, json={"detail": "expired"}) if request.url.path.endswith("/cancel") else None
    code, output, _ = bench_run(install, "--resume", str(path))
    assert code == 1 and "no other one is started beside it" in output and len(install.runs) == 1

    install.before = lambda request: None
    code, output, _ = bench_run(install, "--resume", str(path))  # Install.start refuses a second run at once
    assert code == 0 and install.runs["run-1"].status == "interrupted"
    assert len(load(path)["abandoned"]) == 1 and [run["ended"] for run in load(path)["runs"]] == ["finished", "finished"]


def test_a_bench_is_resumed_only_on_the_model_it_began_with(tmp_path, bench_run, monkeypatch):
    install = Install(tmp_path, lambda task, forced: Outcome(right(task)))
    results = new_results(MODEL, mode="pro", arms=["tuned", "standard"], tasks=["funnel"], rounds=1, timeout_minutes=1)
    path = tmp_path / "results" / "bench.json"
    save(path, results)
    code, output, _ = bench_run(install, "--resume", str(path), "--dry-run")
    assert code == 0 and "2 design runs on qwen" in output and install.runs == {}

    install.models = [{**MODEL, "model": "qwen4:35b-a3b"}]
    for flags in ((), ("--dry-run",)):
        code, output, _ = bench_run(install, "--resume", str(path), *flags)
        assert code == 1 and "qwen was qwen3.8:27b when this bench began and is qwen4:35b-a3b now" in output and install.runs == {}

    # An update of the checkout in between may have changed the brief: said, and kept for the log's commit column.
    install.models = [MODEL]
    monkeypatch.setattr(cli, "revision", lambda: {"commit": "another", "changed": False})
    code, output, _ = bench_run(install, "--resume", str(path))
    assert code == 0 and "The checkout has changed since this bench began" in output
    assert load(path)["revision"] == {**results["revision"], "changed": True}


def test_the_command_that_resumes_names_the_file_from_the_root():
    # `make` splits a path at its spaces, and the way to a checkout may have some.
    assert cli._go_on(cli.HERE / "results" / "a.json") == "make cad-bench RESUME=backend/scripts/benchmark/cad_bench/results/a.json"


def test_a_run_whose_id_never_arrived_is_cancelled_too(tmp_path):
    """The bench was killed between the start and its answer; the design knows its last run."""
    install = Install(tmp_path, lambda task, forced: Outcome(polls=None))
    gateway = gateway_of(install)
    design = gateway.action("create_design", {"language": "openscad"})["design"]
    gateway.prompt(design["id"], TASKS["funnel"].prompt, run_context(MODEL, "pro"))
    results = new_results(MODEL, mode="pro", arms=["tuned", "standard"], tasks=["funnel"], rounds=1, timeout_minutes=1)
    results["current"] = {"task": "funnel", "round": 1, "arm": "tuned", "title": "Bench", "design_id": design["id"], "run_id": None}
    said: list[str] = []
    Bench(gateway, results, tmp_path / "r.json", [TASKS["funnel"]], MODEL, [MODEL], say=said.append).leave_current()
    assert install.runs["run-1"].status == "interrupted" and "cancelled" in said[0]


def test_a_run_over_the_time_limit_is_cancelled_and_fails_hard(tmp_path, bench_run):
    install = Install(tmp_path, lambda task, forced: Outcome(right(task), polls=None if forced else 1))
    code, output, path = bench_run(install, "--model", "qwen", "--tasks", "funnel", "--timeout-minutes", "2")
    assert code == 0
    late = next(run for run in load(path)["runs"] if run["arm"] == "standard")
    assert (late["ended"], late["hard_failure"], late["excluded"], late["seconds"]) == ("timed out", "timed out", None, 125.0)
    assert "tuned better  hard failure" in output
    assert "too small to say which is better: 1 of 1 pairs were decided" in output


def test_a_run_that_ends_just_as_its_time_is_up_counts_as_it_ended(tmp_path, bench_run):
    install = Install(tmp_path, lambda task, forced: Outcome(right(task), polls=None))

    def ends(request: httpx.Request) -> None:
        if request.url.path.endswith("/cancel"):
            install.runs[json.loads(request.content)["run_id"]].status = "success"

    install.before = ends
    code, output, path = bench_run(install, "--model", "qwen", "--tasks", "funnel", "--timeout-minutes", "1")
    assert code == 0, output
    assert [(run["ended"], run["hard_failure"]) for run in load(path)["runs"]] == [("finished", None)] * 2


@pytest.mark.parametrize(
    ("outcome", "ended", "hard_failure"),
    [
        (Outcome(right("funnel"), stop_reason="loop_capped"), "capped (loop_capped)", "capped (loop_capped)"),
        (Outcome(right("funnel"), status="error", stop_reason="recursion_capped", error="step limit"), "capped (recursion_capped)", "capped (recursion_capped)"),
        (Outcome(right("funnel"), status="error", error="boom"), "failed", "failed"),
        (Outcome(None, text="No new version: openscad is missing"), "said it made no version", "said it made no version, no version folder"),
        (Outcome(None, status="waiting_for_input"), "asked a question", "asked a question, no version folder"),
        (Outcome({"report.json": {"bodies": {"part": {"error": "empty"}}}}), "finished", "v10: no body rendered"),
        (Outcome(right("funnel"), status="waiting_for_input"), "asked a question", None),
    ],
    ids=lambda value: value if isinstance(value, str) else "",
)
def test_how_a_run_ended_and_whether_that_is_a_hard_failure(tmp_path, bench_run, outcome, ended, hard_failure):
    code, output, path = bench_run(Install(tmp_path, lambda task, forced: outcome), "--model", "qwen", "--tasks", "funnel")
    assert code == 0
    for run in load(path)["runs"]:
        assert (run["ended"], run["hard_failure"]) == (ended, hard_failure)
    # Whose fault a failure was is for the owner to read, so the host's reason is printed with it.
    assert outcome.error is None or f"({outcome.error})" in output


def test_a_run_another_model_answered_is_left_out_and_named(tmp_path, bench_run):
    def play(task: str, forced: tuple | None) -> Outcome:
        fell_back = task == "funnel" and forced is None
        return Outcome(right(task), answered_by=("qwen3.8:27b", "grok-4.7") if fell_back else ("qwen3.8:27b",) * 3)

    code, output, path = bench_run(Install(tmp_path, play), "--model", "qwen", "--tasks", "funnel,drill_guide")
    assert code == 0
    assert [run["excluded"] for run in load(path)["runs"] if run["task"] == "funnel" and run["arm"] == "tuned"] == ["answered by grok"]
    assert "funnel, round 1, tuned: answered by grok" in output and "1 pairs left out" in output
    assert "0 won, 0 lost, 1 tied" in output, "the other half of the pair does not count either"


def test_a_run_cut_off_by_a_restart_of_the_gateway_is_left_out(tmp_path, bench_run):
    cut = Outcome(None, status="error", stop_reason="orphan_recovered", error="Gateway restarted", calls=0, answered_by=(), text="")
    code, output, path = bench_run(Install(tmp_path, lambda task, forced: Outcome(right(task)) if forced else cut), "--model", "qwen", "--tasks", "funnel")
    assert code == 0 and "funnel, round 1, tuned: cut off by a restart of the Gateway" in output
    assert "0 won, 0 lost, 0 tied" in output, "a restart says nothing about the arm it hit"


@pytest.mark.parametrize(
    ("names", "other"),
    [
        ([], None),
        (["qwen3.8:27b"], None),
        (["someone/Qwen3.8_27B"], None),  # the same id, spelled by another provider
        (["x-ai/grok-4.7"], "grok"),
        (["qwen3.8:27b", "x-ai/grok-4.7"], "grok"),
        (["qwen3.8-27b-1214"], None),  # the only name in the run: the provider's own for this id
        (["qwen3.8:27b", "somebody-else"], "somebody-else"),
        # Ollama was down for the whole run, and the cloud model behind it reports its dated build.
        (["claude-haiku-5-20261001"], "backup"),
        (["claude-haiku-5-2026-10-01"], "backup"),
    ],
)
def test_who_answered(names, other):
    assert answered_by_another(names, MODEL, [MODEL, CLOUD, HAIKU]) == other


def test_a_dated_build_of_the_benched_model_is_no_other_model():
    """config.example.yaml has DeepSeek's alias and, for OpenRouter, the dated build that alias serves."""
    alias = {"name": "deepseek-v4.1-flash", "model": "deepseek-flash"}
    dated = {"name": "openrouter-deepseek-v4.1-flash", "model": "deepseek/deepseek-v4.1-flash-1214"}
    assert answered_by_another(["deepseek-v4.1-flash-1214"], alias, [alias, dated]) is None
    assert answered_by_another(["deepseek-flash", "deepseek-v4.1-flash-1214"], alias, [alias, dated]) is None


def test_a_lost_connection_does_not_lose_the_run(tmp_path, bench_run):
    install = Install(tmp_path, lambda task, forced: Outcome(right(task), polls=2))
    polls = 0

    def restart(request: httpx.Request) -> None:
        nonlocal polls
        if request.url.path.endswith("/run_status"):
            polls += 1
            if polls in (2, 3):
                raise httpx.ConnectError("refused")

    install.before = restart
    code, _, path = bench_run(install, "--model", "qwen", "--tasks", "funnel")
    assert code == 0 and [run["ended"] for run in load(path)["runs"]] == ["finished", "finished"]

    # The same while the finished run is measured: it is paid for, so it is not run again.
    lost = iter([502, 504])
    install.before = lambda request: httpx.Response(status) if "/files" in request.url.path and (status := next(lost, None)) else None
    path.unlink()
    code, _, path = bench_run(install, "--model", "qwen", "--tasks", "rod_clip")
    assert code == 0 and [run["met"] for run in load(path)["runs"]] == [10, 10]


def test_only_what_the_run_left_is_graded_not_the_gateways_trouble(tmp_path, bench_run):
    install = Install(tmp_path, lambda task, forced: Outcome(right(task)))
    install.before = lambda request: httpx.Response(500, json={"detail": "disk"}) if "/artifacts/" in request.url.path else None
    code, output, path = bench_run(install, "--model", "qwen", "--tasks", "funnel")
    assert code == 1 and "answered 500: disk" in output and load(path)["runs"] == []
    # A file where the design folder belongs is the run's own doing.
    install.before = lambda request: httpx.Response(400, json={"detail": "Not a directory"}) if request.url.path.endswith("/files") else None
    assert bench_run(install, "--resume", str(path))[0] == 0
    assert [run["hard_failure"] for run in load(path)["runs"]] == ["finished, no version folder"] * 2


def test_a_model_that_never_answers_stops_the_bench(tmp_path, bench_run):
    dead = Outcome(None, status="error", error="Connection refused", calls=0, answered_by=("qwen3.8:27b",), text="The model is unavailable.")
    install = Install(tmp_path, lambda task, forced: dead)
    code, output, path = bench_run(install, "--model", "qwen")
    assert code == 1 and "qwen did not answer at all: Connection refused" in output and f"RESUME={path}" in output
    assert len(install.runs) == 1 and load(path)["runs"] == []


# -- before anything is spent ----------------------------------------------------------------


@pytest.mark.parametrize(
    ("change", "flags", "message"),
    [
        ({"actions": list(set(ACTIONS) - {"set_variant"})}, (), "has no action set_variant"),
        ({"container": False}, (), "make sandbox-enable MODE=container"),
        ({"models": [CLOUD]}, (), "No model named 'qwen' in this install's config. It has: grok."),
        ({"models": [{**MODEL, "supports_tools": False}]}, (), "without tool calls"),
        ({}, ("--tasks", "funnel,teapot"), "No task named teapot"),
    ],
    ids=["no action", "no container", "unknown model", "no tools", "unknown task"],
)
def test_the_bench_refuses_before_it_creates_anything(tmp_path, bench_run, change, flags, message):
    install = Install(tmp_path, tuned_is_better, **change)
    code, output, path = bench_run(install, "--model", "qwen", *flags)
    assert code == 1 and message in output
    assert path is None and {name for name, _ in install.calls} <= {"list_designs"}


@pytest.mark.parametrize(
    ("arms", "size", "noted", "same"),
    [
        ("tuned,standard", None, False, "tuned and standard are the same text for kimi"),
        ("tuned,standard", 17_000_000_000, False, None),
        ("tuned,compact", 17_000_000_000, False, "tuned and compact are the same text for kimi"),
        ("compact,notes,standard", None, False, "notes and standard are the same text for kimi"),
        ("compact,standard", None, False, None),
        # With a note, a hosted model gets by itself what `notes` forces.
        ("tuned,notes", None, True, "tuned and notes are the same text for kimi"),
        ("tuned,notes", 17_000_000_000, True, None),
        ("tuned,standard", None, True, None),
        ("tuned,compact,notes,standard", 17_000_000_000, True, None),
        # One design under two names, whatever the model is told.
        ("openscad,tuned", 17_000_000_000, True, "openscad and tuned are the same design"),
        # A language leaves the text to the extension, as tuned does, so OpenSCAD's can meet a forced text.
        ("openscad,standard", None, False, "openscad and standard are the same text for kimi"),
        ("openscad,compact", 17_000_000_000, False, "openscad and compact are the same text for kimi"),
        ("openscad,standard", None, True, None),
        # Another language is another design, with the same text too.
        ("cadquery,tuned", None, False, None),
        ("solidcraft,cadquery,standard", None, False, None),
    ],
)
def test_a_text_is_not_benched_against_itself(tmp_path, bench_run, monkeypatch, arms, size, noted, same):
    pytest.importorskip("deerflow_extension_cad_design.variants", reason="the installed cad-design has no variants yet")
    give_notes(monkeypatch, *(["kimi"] if noted else []))
    kimi = {**CLOUD, "name": "kimi", "model": "moonshotai/kimi-k2.7", "size_bytes": size}
    code, output, _ = bench_run(Install(tmp_path, tuned_is_better, models=[kimi]), "--model", "kimi", "--arms", arms, "--dry-run")
    assert (code == 1 and same in output) if same else code == 0, output


def test_a_gateway_with_a_login_says_which_credential_works():
    def refuse(status: int, detail: str) -> Gateway:
        return Gateway("http://install", token="dfp_x", transport=httpx.MockTransport(lambda request: httpx.Response(status, json={"detail": detail})))

    for gateway in (refuse(401, "Not authenticated"), refuse(403, "PAT credentials are not permitted on this route"), refuse(503, "Design runs need a signed-in browser session")):
        with pytest.raises(BenchError, match="DEER_FLOW_API_TOKEN to the value of the access_token cookie"):
            gateway.plugin()


def test_a_dry_run_shows_the_plan_and_starts_nothing(tmp_path, bench_run):
    install = Install(tmp_path, tuned_is_better)
    code, output, path = bench_run(install, "--model", "qwen", "--rounds", "2", "--dry-run")
    assert code == 0 and path is None and install.threads == 0
    assert "56 design runs on qwen, one at a time: 28 pairs" in output
    assert "At most 3,248 model calls (58 per run, from the step limit of 1,000) and 56 hours" in output
    code, output, _ = bench_run(Install(tmp_path, tuned_is_better, container=False), "--model", "qwen", "--dry-run")
    assert code == 1 and "Not ready: This install runs no CAD container" in output


def test_memory_that_would_carry_one_run_into_the_next_is_named(tmp_path, bench_run):
    for memory in (True, False):
        install = Install(tmp_path, tuned_is_better, memory=memory)
        for flags in (("--dry-run",), ("--tasks", "funnel")):
            code, output, _ = bench_run(install, "--model", "qwen", *flags)
            assert code == 0 and ("Memory is on in this install" in output.split("[1/2]")[0]) is memory


@pytest.mark.skipif(shutil.which("make") is None, reason="GNU make is not on PATH")
def test_a_switch_set_to_0_is_off():
    def command(*flags: str) -> str:
        return subprocess.run(["make", "-n", "cad-bench", "MODEL=qwen3.8:27b", *flags], cwd=REPO_ROOT, capture_output=True, text=True, encoding="utf-8", check=True).stdout

    assert not re.search("--(delete|log|dry-run|list)", command("DELETE=0", "LOG=0", "DRY_RUN=0", "LIST=0"))
    assert all(flag in command("DELETE=1", "LOG=1", "DRY_RUN=1") for flag in ("--delete", "--log", "--dry-run", '--model "qwen3.8:27b"'))


def test_delete_removes_the_benchs_designs_and_no_other(tmp_path, bench_run):
    install = Install(tmp_path, lambda task, forced: Outcome(right(task)))
    mine = gateway_of(install).action("create_design", {"title": "My bracket", "language": "openscad"})["design"]
    code, output, path = bench_run(install, "--model", "qwen", "--tasks", "funnel", "--delete")
    assert code == 0 and "Deleted 2 designs" in output
    assert [design["id"] for design in gateway_of(install).action("list_designs", {})["designs"]] == [mine["id"]]
    assert gateway_of(install).action("list_designs", {"trash": True})["designs"] == [] and mine["thread_id"] not in install.deleted_threads
    assert bench_run(install, "--resume", str(path), "--delete")[1].endswith("Deleted 0 designs of this bench.\n")


# -- pairs and what they allow to say --------------------------------------------------------


def _run(arm: str = "tuned", task: str = "t", **changes: Any) -> dict[str, Any]:
    return {"task": task, "round": 1, "arm": arm, "excluded": None, "hard_failure": None, "met": 5, "passed": 2, "calls": 10, **changes}


@pytest.mark.parametrize(
    ("arm", "baseline", "expected"),
    [
        ({"met": 0, "passed": 0, "calls": 99}, {"hard_failure": "failed", "met": 5}, (1, "hard failure")),
        ({"met": 4, "passed": 2, "calls": 1}, {"met": 5, "passed": 0, "calls": 99}, (-1, "expectations met")),
        ({"passed": 2, "calls": 99}, {"passed": 1, "calls": 1}, (1, "checks passed")),
        ({"calls": 11}, {"calls": 10}, (-1, "calls")),
        ({}, {}, (0, "no difference")),
        # Giving up sooner is no win.
        ({"hard_failure": "failed", "calls": 1}, {"hard_failure": "timed out", "calls": 50}, (0, "no difference")),
    ],
)
def test_a_pair_is_decided_in_this_order(arm, baseline, expected):
    assert better(_run(**arm), _run(**baseline)) == expected


def test_calls_decide_between_two_texts_and_not_between_two_languages():
    """A language has its own pages to read first, so the one with fewer of them would win every pair of parts that are equally right."""
    settings = {"model": "m", "mode": "flash", "tasks": [], "rounds": 1}
    for arms, won in ((["tuned", "standard"], 9), (["cadquery", "openscad"], 1)):
        runs = [_run(arm, str(index), calls=9 if arm == arms[0] else 10, met=4 if arm != arms[0] and index == 0 else 5) for index in range(9) for arm in arms]
        (result,) = report.comparisons({"runs": runs, "settings": {**settings, "arms": arms}})
        assert (result.wins, result.ties) == (won, 9 - won)
        text = report.render({"runs": [{**run, "expected": 5, "checked": 2, "tool_calls": 1, "total_tokens": 1, "seconds": 1, "answered_by": ["m"]} for run in runs], "settings": {**settings, "arms": arms}, "model": {"id": "m"}})
        assert ("Between two languages model calls decide nothing" in text) == (won == 1)


def test_the_sign_test_is_exact():
    assert round(sign_test(7, 1), 3) == 0.035
    assert round(sign_test(6, 2), 3) == 0.145
    assert sign_test(0, 0) == 1 and sign_test(8, 0) == 1 / 256


@pytest.mark.parametrize(
    ("wins", "losses", "hard", "sentence"),
    [
        (7, 0, 0, "too small to say"),
        (7, 1, 0, "tuned is better than standard on these tasks: it won 7 of 8 decided pairs, and chance alone gives that many with p = 0.035."),
        (6, 2, 0, "No difference is shown: tuned won 6 of 8 decided pairs"),
        (1, 7, 0, "standard is better than tuned on these tasks: it won 7 of 8 decided pairs, and chance alone gives that many with p = 0.035."),
        (7, 1, 1, "tuned won 7 of 8 decided pairs (p = 0.035) but failed hard more often (1 against 0), so it is not shown to be better than standard."),
        # The baseline is held to the same rule: fewer calls do not outweigh failing more.
        (1, 7, -1, "standard won 7 of 8 decided pairs (p = 0.035) but failed hard more often (1 against 0), so it is not shown to be better than tuned."),
    ],
)
def test_the_sentence_says_no_more_than_the_pairs_do(wins, losses, hard, sentence):
    runs = []
    for index in range(wins + losses):
        won = index < wins
        # The one that loses the pair is the one that failed hard: tuned for 1, standard for -1.
        failed = ("tuned" if hard > 0 and not won else "standard" if hard < 0 and won else None) if hard else None
        runs += [_run("tuned", str(index), calls=5 if won else 20, hard_failure="failed" if failed == "tuned" else None), _run("standard", str(index), hard_failure="failed" if failed == "standard" else None)]
    runs += [_run("tuned", "tie"), _run("standard", "tie"), _run("tuned", "half"), _run("tuned", "out"), _run("standard", "out", excluded="answered by grok")]
    result = compare(runs, "tuned", "standard")
    assert (result.wins, result.losses, result.ties, result.left_out) == (wins, losses, 1, 2)
    assert sentence in result.sentence()


def test_the_order_of_the_arms_flips_between_pairs_and_rounds():
    plan = [(step.task, step.round, step.arm) for step in make_plan(["a", "b"], ["x", "y"], 2)]
    assert plan == [("a", 1, "x"), ("a", 1, "y"), ("b", 1, "y"), ("b", 1, "x"), ("a", 2, "y"), ("a", 2, "x"), ("b", 2, "x"), ("b", 2, "y")]
