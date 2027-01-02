"""Tests for scripts/bench_local_models.py, ``make bench-local-models`` (fork feature, roadmap item 20).

The script runs against a stand-in for the Ollama daemon: a real HTTP server with
Ollama's own routes and counters. What a wrong figure would hide is under test:

- one model at a time, each loaded with the entry's own window and unloaded again,
  because a second model in memory changes what the first one measures;
- thinking counts as the first token, since that is when a chat starts to move;
- a figure that another model or a second loading spoiled is not kept, or the next
  run would compare itself with it;
- the next run says what changed, and what else was different then;
- one model that fails, a log that cannot be written and an interrupted run all
  leave the other figures standing.

Not named ``test_bench_*``: those files cover ``backend/scripts/benchmark/`` and
run in a CI job of their own, which a change to ``scripts/`` does not start.
"""

from __future__ import annotations

import importlib.util
import itertools
import json
import shutil
import subprocess
import sys
import threading
import time
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from types import SimpleNamespace

import pytest
import yaml

REPO_ROOT = Path(__file__).resolve().parents[2]
SCRIPT_PATH = REPO_ROOT / "scripts" / "bench_local_models.py"


def _load_script():
    spec = importlib.util.spec_from_file_location("bench_local_models", SCRIPT_PATH)
    module = importlib.util.module_from_spec(spec)
    # Registered before exec: @dataclass looks its module up in sys.modules.
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


bench = _load_script()


class _Daemon(ThreadingHTTPServer):
    """Ollama's routes, with one answer per model."""

    def __init__(self):
        super().__init__(("127.0.0.1", 0), _Handler)
        self.version = "0.17.0"
        self.sizes = {"qwen3:8b": 5_000_000_000, "gemma4:27b": 20_000_000_000}
        self.tokens_per_s = {"qwen3:8b": 50, "gemma4:27b": 10}
        self.thinking_only: set[str] = set()
        self.broken: dict[str, str] = {}
        # An error in the middle of the answer, and an answer that just ends.
        self.error_in_answer: dict[str, str] = {}
        self.broken_off: set[str] = set()
        # Another model that gets loaded while the first one answers, as a chat would do.
        self.companion: dict[str, str] = {}
        # Models that the long prompt has to load again.
        self.evicted: set[str] = set()
        # How many looks at the memory a model survives after it was told to leave.
        self.looks_to_leave: dict[str, int] = {}
        self.missing_routes: set[str] = set()
        self.leaving: dict[str, int] = {}
        self.loaded: list[str] = []
        self.most_loaded = 0
        self.requests: list[tuple[str, dict]] = []
        # Seconds that pass at each look at the script's clock. An answer is three
        # lines long and its second line holds the first token.
        self.clock_step = 1.0

    @property
    def port(self) -> int:
        return self.server_address[1]

    def steps(self) -> list[str]:
        """The POST requests as short words, in their order."""
        words = []
        for path, body in self.requests:
            if path == "/api/generate":
                words.append(f"{'unload' if body.get('keep_alive') == 0 else 'load'} {body['model']}")
            elif path == "/api/chat":
                words.append(f"chat {body['model']}")
        return words


class _Handler(BaseHTTPRequestHandler):
    server: _Daemon

    def log_message(self, *_args):
        pass

    def _reply(self, *lines: dict, status: int = 200):
        body = "".join(json.dumps(line) + "\n" for line in lines).encode()
        self.send_response(status)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        daemon = self.server
        if self.path in daemon.missing_routes:
            self._reply({"error": "404 page not found"}, status=404)
        elif self.path == "/api/version":
            self._reply({"version": daemon.version})
        elif self.path == "/api/tags":
            self._reply({"models": [{"name": name, "size": size} for name, size in daemon.sizes.items()]})
        else:
            self._reply({"models": [{"name": name, "size": 4_000, "size_vram": 3_000} for name in daemon.loaded]})
            daemon.leaving = {name: looks - 1 for name, looks in daemon.leaving.items()}
            daemon.loaded = [name for name in daemon.loaded if daemon.leaving.get(name, 1) > 0]

    def do_POST(self):
        daemon = self.server
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        daemon.requests.append((self.path, body))
        name = body["model"]
        if self.path == "/api/generate":
            if body.get("keep_alive") == 0:
                if name in daemon.looks_to_leave:
                    daemon.leaving.setdefault(name, daemon.looks_to_leave[name])
                else:
                    daemon.loaded = [other for other in daemon.loaded if other != name]
            elif name in daemon.broken:
                return self._reply({"error": daemon.broken[name]}, status=500)
            else:
                daemon.loaded.append(name)
                daemon.most_loaded = max(daemon.most_loaded, len(daemon.loaded))
            return self._reply({"model": name, "response": "", "done": True})
        key = "thinking" if name in daemon.thinking_only else "content"
        if (companion := daemon.companion.get(name)) and companion not in daemon.loaded:
            daemon.loaded.append(companion)
        prompt = body["messages"][0]["content"]
        prompt_tokens = len(prompt) // 3
        beginning = ({"message": {"role": "assistant", "content": ""}, "done": False}, {"message": {"role": "assistant", "content": "", key: "Well"}, "done": False})
        if name in daemon.error_in_answer:
            return self._reply(*beginning, {"error": daemon.error_in_answer[name]})
        if name in daemon.broken_off:
            return self._reply(*beginning)
        self._reply(
            *beginning,
            {
                "message": {"role": "assistant", "content": ""},
                "done": True,
                "load_duration": 3_000_000_000 if name in daemon.evicted and prompt != bench.SHORT_PROMPT else 80_000_000,
                "eval_count": 100,
                "eval_duration": 100 * 1_000_000_000 // daemon.tokens_per_s[name],
                "prompt_eval_count": prompt_tokens,
                "prompt_eval_duration": prompt_tokens * 1_000_000,
            },
        )


@contextmanager
def _running_daemon():
    server = _Daemon()
    thread = threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True)
    thread.start()
    yield server
    server.shutdown()
    server.server_close()
    thread.join()


@pytest.fixture
def daemon():
    with _running_daemon() as server:
        yield server


@pytest.fixture
def run(daemon, tmp_path, monkeypatch, capsys):
    """Run the command on the two models; returns its exit code, its output and its messages."""
    looks = itertools.count()
    clock = SimpleNamespace(strftime=time.strftime, gmtime=time.gmtime, sleep=lambda _seconds: None, monotonic=lambda: next(looks) * daemon.clock_step)
    monkeypatch.setattr(bench, "time", clock)
    monkeypatch.delenv("OLLAMA_HOST", raising=False)
    monkeypatch.setenv("NO_PROXY", "127.0.0.1,localhost")
    url = f"http://127.0.0.1:{daemon.port}"

    def _run(*flags: str, log: Path = tmp_path / "home" / "speed.jsonl", entries: list[dict] | None = None):
        entries = entries or [
            {"name": "small", "use": "langchain_ollama:ChatOllama", "model": "qwen3:8b", "base_url": url, "num_ctx": 32_768, "reasoning": True},
            {"name": "large", "use": "langchain_ollama:ChatOllama", "model": "gemma4:27b", "base_url": url, "num_ctx": 32_768, "num_gpu": 20},
            {"name": "cloud", "use": "langchain_anthropic:ChatAnthropic", "model": "claude-opus-5-5"},
        ]
        config = tmp_path / "config.yaml"
        config.write_text(yaml.safe_dump({"models": entries}), encoding="utf-8")
        code = bench.main(["--config", str(config), "--log", str(log), *flags])
        printed = capsys.readouterr()
        return code, printed.out, printed.err

    return _run


def _stored(tmp_path: Path) -> list[str]:
    """The models whose figures the next run will be compared with."""
    log = tmp_path / "home" / "speed.jsonl"
    return [json.loads(line)["model"] for line in log.read_text(encoding="utf-8").splitlines()] if log.exists() else []


def _entry(host: str, tag: str = "qwen3:8b", **settings) -> dict:
    return {"name": "small", "use": "langchain_ollama:ChatOllama", "model": tag, "base_url": host, **settings}


def _rows(run, *flags: str, **options) -> dict[str, dict]:
    code, out, _ = run("--json", *flags, **options)
    assert code == 0
    return {row["model"]: row for row in json.loads(out)["rows"]}


def test_both_figures_are_reported_for_every_local_model(daemon, run):
    code, out, err = run()
    assert code == 0
    small, large = (line.split() for line in out.splitlines()[1:])
    assert (small[0], small[1], small[5]) == ("qwen3:8b", "75%", "50.0")
    assert (large[0], large[1], large[5]) == ("gemma4:27b", "75%", "10.0")
    assert "Ollama 0.17.0" in err
    assert all(line.endswith("first measurement") for line in out.splitlines()[1:])
    for row in _rows(run, "--no-save").values():
        assert (row["load_s"], row["first_token_s"], row["first_token_long_s"]) == (1.0, 2.0, 2.0)
        assert row["prompt_tokens_per_s"] == 1_000
        assert row["long_prompt_tokens"] > 5_000


def test_one_model_is_in_memory_at_a_time_with_the_window_of_its_entry(daemon, run):
    daemon.loaded = ["gemma4:27b"]
    _, _, err = run()
    assert "In memory" in err and "the figures will be wrong" in err
    assert daemon.steps() == [
        "unload gemma4:27b",
        *("load qwen3:8b", "chat qwen3:8b", "chat qwen3:8b", "unload qwen3:8b"),
        *("load gemma4:27b", "chat gemma4:27b", "chat gemma4:27b", "unload gemma4:27b"),
    ]
    assert daemon.most_loaded == 1 and daemon.loaded == []
    bodies = {name: [body for path, body in daemon.requests if body["model"] == name and body.get("keep_alive") != 0] for name in daemon.sizes}
    assert all(body["options"]["num_ctx"] == 32_768 for body in bodies["qwen3:8b"])
    assert all(body["options"]["num_gpu"] == 20 for body in bodies["gemma4:27b"])
    assert [body.get("think") for body in bodies["qwen3:8b"]] == [None, True, True]
    assert not any("think" in body for body in bodies["gemma4:27b"])
    # The same answer length and no chance in the sampling, or two runs could not be compared.
    fixed = {"num_ctx": 32_768, "temperature": 0, "seed": 1}
    assert [body["options"] for body in bodies["qwen3:8b"][1:]] == [{**fixed, "num_predict": 200}, {**fixed, "num_predict": 32}]


def test_the_next_model_waits_until_the_last_one_has_left(daemon, run, tmp_path):
    daemon.looks_to_leave = {"qwen3:8b": 4}
    assert run()[0] == 0
    assert daemon.most_loaded == 1
    assert _stored(tmp_path) == ["qwen3:8b", "gemma4:27b"]


def test_a_model_that_does_not_leave_is_named_and_spoils_the_next_row(daemon, run, tmp_path):
    daemon.looks_to_leave = {"qwen3:8b": 1_000}
    code, out, err = run()
    assert code == 0
    assert "qwen3:8b is still in memory 15 seconds after it was told to leave." in err
    assert out.splitlines()[2].endswith("does not count: measured beside qwen3:8b")
    assert _stored(tmp_path) == ["qwen3:8b"]


def test_a_chat_during_a_turn_spoils_that_row_only(daemon, run, tmp_path):
    daemon.companion = {"qwen3:8b": "llama4:70b"}
    code, out, _ = run()
    assert code == 0
    small, large = out.splitlines()[1:]
    assert "50.0" in small and small.endswith("does not count: measured beside llama4:70b")
    assert large.endswith("first measurement")
    assert _stored(tmp_path) == ["gemma4:27b"]
    # Nothing is left to compare the next, undisturbed run with.
    daemon.companion = {}
    assert _rows(run)["qwen3:8b"]["change"] == "first measurement"


def test_a_model_that_was_loaded_again_does_not_count(daemon, run, tmp_path):
    daemon.evicted = {"qwen3:8b", "gemma4:27b"}
    code, out, err = run()
    assert code == 1
    assert out.count("does not count: the model was loaded again in between") == 2
    assert _stored(tmp_path) == [] and "Kept in" not in err


def test_a_second_run_says_what_changed(daemon, run):
    run()
    daemon.tokens_per_s["qwen3:8b"] = 60
    daemon.clock_step = 1.5
    code, out, _ = run()
    assert code == 0
    small, large = out.splitlines()[1:]
    assert "tokens/s +20%, first token (long prompt) +50% since 20" in small
    assert "tokens/s +0%, first token (long prompt) +50% since 20" in large


def test_what_else_was_different_stands_beside_the_change(daemon, run):
    run()
    daemon.version = "0.18.0"
    daemon.sizes["qwen3:8b"] += 1
    entry = _entry(f"http://127.0.0.1:{daemon.port}", num_ctx=65_536)
    change = _rows(run, entries=[entry])["qwen3:8b"]["change"]
    assert change.endswith("(num_ctx was 32768, Ollama was 0.17.0, the model file was another one)")
    # Each later run is compared with the newest row of its own window.
    assert "was" not in _rows(run, entries=[entry])["qwen3:8b"]["change"]
    assert "num_ctx" not in _rows(run)["qwen3:8b"]["change"]
    # The same model at another address can be on another machine.
    assert _rows(run, entries=[_entry(f"http://localhost:{daemon.port}", num_ctx=65_536)])["qwen3:8b"]["change"] == "first measurement"


def test_a_model_that_fails_does_not_stop_the_rest(daemon, run, tmp_path):
    daemon.broken["qwen3:8b"] = "model requires more system memory"
    code, out, _ = run()
    assert code == 0
    assert "failed: HTTP 500: model requires more system memory" in out.splitlines()[1]
    assert "10.0" in out.splitlines()[2]
    assert _stored(tmp_path) == ["gemma4:27b"]
    assert "unload qwen3:8b" in daemon.steps()


def test_an_answer_that_ends_in_the_middle_is_a_failure(daemon, run, tmp_path):
    """Ollama reports a crash of its runner as a line of the answer, with status 200."""
    daemon.error_in_answer = {"qwen3:8b": "the runner has terminated"}
    daemon.broken_off = {"gemma4:27b"}
    code, out, _ = run()
    assert code == 1
    small, large = out.splitlines()[1:]
    assert small.endswith("failed: the runner has terminated")
    assert large.endswith("failed: the answer broke off")
    assert _stored(tmp_path) == []


def test_a_daemon_that_fails_a_side_question_does_not_stop_the_others(daemon, run):
    daemon.missing_routes = {"/api/version"}
    with _running_daemon() as other:
        other.missing_routes = {"/api/ps"}
        here, there = (f"http://127.0.0.1:{server.port}" for server in (daemon, other))
        code, out, err = run(entries=[_entry(there, "gemma4:27b"), _entry(here)])
        assert other.requests == []
    assert code == 0
    assert [line.split()[0] for line in out.splitlines()[1:]] == ["qwen3:8b"]
    assert f"Ollama unknown at {here}" in err
    assert f"Skipped gemma4:27b: the Ollama at {there} does not say what is in memory (HTTP 404: 404 page not found)" in err


def test_an_answer_that_takes_too_long_is_given_up(daemon, run):
    daemon.clock_step = bench.REQUEST_TIMEOUT_S + 1
    code, out, _ = run()
    assert code == 1
    assert out.count("failed: no complete answer within 600 seconds") == 2


def test_no_model_measured_is_an_error(daemon, run):
    daemon.broken = {"qwen3:8b": "no", "gemma4:27b": "no"}
    assert run()[0] == 1
    daemon.sizes = {"gemma4:27b": 1}
    code, _, err = run("--model", "small", "--model", "unheard-of")
    assert code == 1
    assert "qwen3:8b: not installed (ollama pull qwen3:8b)" in err
    assert "unheard-of: config.yaml has no Ollama entry of this name" in err


@pytest.mark.parametrize("wanted", ["large", "gemma4:27b"], ids=["the entry's name", "the model's tag"])
def test_one_model_can_be_picked(daemon, run, wanted):
    assert list(_rows(run, "--model", wanted)) == ["gemma4:27b"]


def test_thinking_counts_as_the_first_token(daemon, run):
    daemon.thinking_only = {"qwen3:8b"}
    assert _rows(run)["qwen3:8b"]["first_token_s"] == 2.0


def test_a_container_address_is_asked_on_this_host(daemon, run, monkeypatch):
    monkeypatch.setenv("NO_PROXY", "localhost")
    row = _rows(run, entries=[_entry(f"http://host.docker.internal:{daemon.port}")])["qwen3:8b"]
    assert row["host"] == f"http://localhost:{daemon.port}"
    assert row["tokens_per_s"] == 50


def test_an_entry_that_leaves_things_to_ollama_is_measured(daemon, run, monkeypatch):
    """No tag, no window, and the address in a variable."""
    monkeypatch.setenv("BENCH_TEST_OLLAMA", f"http://127.0.0.1:{daemon.port}")
    daemon.sizes["llama4:latest"] = 1
    daemon.tokens_per_s["llama4:latest"] = 30
    row = _rows(run, entries=[_entry("$BENCH_TEST_OLLAMA", "llama4")])["llama4:latest"]
    assert (row["host"], row["num_ctx"], row["tokens_per_s"]) == (f"http://127.0.0.1:{daemon.port}", None, 30)
    # Ollama's own window can be as small as 4,096 tokens.
    assert len(daemon.requests[2][1]["messages"][0]["content"]) < 4_096 * 2


def test_a_cloud_model_of_ollama_is_left_out(daemon, run):
    daemon.sizes["gpt-oss:120b-cloud"] = 300
    code, _, err = run(entries=[_entry(f"http://127.0.0.1:{daemon.port}", "gpt-oss:120b-cloud")])
    assert code == 1 and "not on this machine" in err
    assert daemon.requests == []


def test_a_dry_run_only_reads(daemon, run, tmp_path):
    daemon.loaded = ["qwen3:8b"]
    code, out, _ = run("--dry-run")
    assert code == 0
    assert [line.split()[0] for line in out.splitlines()] == ["qwen3:8b", "gemma4:27b"]
    assert daemon.requests == [] and daemon.loaded == ["qwen3:8b"]
    assert not (tmp_path / "home").exists()


def test_a_log_that_cannot_be_written_still_prints_the_figures(daemon, run, tmp_path):
    """With Docker the DeerFlow home can belong to root."""
    (tmp_path / "file").write_text("", encoding="utf-8")
    code, out, err = run(log=tmp_path / "file" / "speed.jsonl")
    assert code == 0
    assert "50.0" in out and "10.0" in out
    assert err.count("The figures are not kept") == 1
    assert "Kept in" not in err


def test_a_damaged_log_line_is_passed_over(daemon, run, tmp_path):
    run()
    log = tmp_path / "home" / "speed.jsonl"
    log.write_text(log.read_text(encoding="utf-8") + '{"model": "qwen3:8b", "tok\n[]\n\n', encoding="utf-8")
    assert "tokens/s +0%" in _rows(run)["qwen3:8b"]["change"]


def test_an_interrupted_run_unloads_the_model_and_keeps_what_was_measured(daemon, run, monkeypatch, tmp_path):
    chat = bench._chat

    def interrupted(model, *arguments):
        if model.tag == "gemma4:27b":
            raise KeyboardInterrupt
        return chat(model, *arguments)

    monkeypatch.setattr(bench, "_chat", interrupted)
    code, out, _ = run()
    assert code == 130
    assert "50.0" in out and "gemma4:27b" not in out
    assert daemon.steps()[-2:] == ["load gemma4:27b", "unload gemma4:27b"]
    assert _stored(tmp_path) == ["qwen3:8b"]


def test_the_figures_live_in_the_deerflow_home(monkeypatch, tmp_path):
    """A tracked file would get in the way of an install that updates itself."""
    monkeypatch.setenv("DEER_FLOW_HOME", str(tmp_path))
    assert bench.default_log_path() == tmp_path / "local-model-speed.jsonl"
    monkeypatch.delenv("DEER_FLOW_HOME")
    assert bench.default_log_path() == REPO_ROOT / "backend" / ".deer-flow" / "local-model-speed.jsonl"


def test_the_long_prompt_is_the_same_every_time_and_leaves_room_in_a_small_window():
    assert bench.long_prompt(32_768) == bench.long_prompt(131_072)
    assert len(bench.long_prompt(32_768)) >= 20_000
    assert len(bench.long_prompt(4_096)) < 4_096 * 2


@pytest.mark.skipif(shutil.which("make") is None, reason="needs make")
def test_the_make_target_passes_its_options():
    def command(*options: str) -> str:
        return subprocess.run(["make", "-n", "bench-local-models", *options], cwd=REPO_ROOT, capture_output=True, text=True, encoding="utf-8", check=True).stdout

    assert command("MODEL=qwen3:8b small", "DRY_RUN=1").rstrip().endswith('backend-python.sh scripts/bench_local_models.py --model "qwen3:8b" --model "small" --dry-run')
    assert command("MODEL=", "DRY_RUN=0").rstrip().endswith("bench_local_models.py")
