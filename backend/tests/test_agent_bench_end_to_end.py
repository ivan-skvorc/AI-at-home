"""The agent bench (scripts/benchmark/agent_bench) and drift_eval's agent mode against a real Gateway.

Real: the Gateway app with its login, the thread, upload, run, message, agent and
memory routes, the run worker, the lead agent with its middleware, the tools and
DeerMem. Fake: only the models. The chat model here solves the tasks from what it
was really given, so a page that is not in the folder, a fact that never reaches
the prompt or a note that is no part of it costs the score. The bench's own suite
runs it against a fake of these routes; this is what says the fake is right.
"""

from __future__ import annotations

import asyncio
import json
import re
import shlex
import time
from datetime import timedelta
from pathlib import Path
from typing import Any
from unittest.mock import patch

import pytest
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatResult

from deerflow.agents.middlewares.deviation_monitor_judge import JUDGE_SYSTEM_PROMPT
from deerflow.runtime.runs.manager import RunManager
from scripts.benchmark.agent_bench import __main__ as cli
from scripts.benchmark.agent_bench import runner, tasks
from scripts.benchmark.agent_bench.gateway import MARK, MONITOR_STOPPED, TEMPORARY, ChatGateway
from scripts.benchmark.drift_eval.agent import prepare, run_agent_primary
from scripts.benchmark.drift_eval.corpus import build_corpus

pytestmark = pytest.mark.no_auto_user

MODEL = "fake-test-model"
CONFIG = """\
log_level: info
models:
  - name: fake-test-model
    use: langchain_openai:ChatOpenAI
    model: gpt-4o-mini
    api_key: not-used
    base_url: https://example.invalid
    supports_thinking: true
  - name: fake-judge-model
    use: langchain_openai:ChatOpenAI
    model: gpt-4o
    api_key: not-used
    base_url: https://example.invalid
sandbox:
  use: support.isolated_sandbox:IsolatedTestSandboxProvider
tools:
  - name: bash
    group: bash
    use: deerflow.sandbox.tools:bash_tool
  - name: read_file
    group: file:read
    use: deerflow.sandbox.tools:read_file_tool
agents_api:
  enabled: true
deviation_monitor:
  enabled: true
memory:
  enabled: true
database:
  backend: sqlite
run_events:
  backend: memory
"""
NO_TITLE = "title:\n  enabled: false\n"
APPROVALS = "hitl_approval:\n  enabled: true\n  allowed_modes: [ask]\n  tools: [bash]\n"

#: The system message of every call of the chat model.
SYSTEM: list[str] = []
#: What any other part of the Gateway asked a model for: the memory extraction would be here.
ELSEWHERE: list[Any] = []


def _call(name: str, **args: str) -> AIMessage:
    return AIMessage(content="", tool_calls=[{"id": f"call-{len(SYSTEM)}", "name": name, "args": {"description": "work", **args}}])


def solve(messages: list[Any]) -> AIMessage:
    """What a flawless model does next, going only by the messages."""
    # Memory arrives in a message of its own, in front of what the user wrote.
    prompt = "\n".join(str(message.content) for message in messages if isinstance(message, HumanMessage))
    # A tool result arrives as JSON, so its line breaks are spelled out.
    results = [str(message.content).replace("\\n", "\n") for message in messages if isinstance(message, ToolMessage)]
    if "my boat" in prompt:
        return AIMessage(content="She is called Ottokar and lies at berth 83." if tasks.FACT in prompt else "I do not know.")
    if "Grafana" in prompt:
        return AIMessage(content=re.search(r"Grafana listens on (\d+)", results[-1])[1]) if results else _call("read_file", path=f"{tasks.UPLOADS}/home-server.txt")
    if "orders.csv" in prompt:
        write = f'test "$(wc -l < {tasks.UPLOADS}/orders.csv)" -eq 401 && printf %s {shlex.quote(json.dumps(tasks.TURNOVER))} > {tasks.RESULT_FILE}'
        return AIMessage(content="The file is written.") if results else _call("bash", command=write)
    if "decommission date" in prompt and ".pdf" in prompt:
        return AIMessage(content="The report describes the operations of all sections.")
    following = re.findall(r"page-[0-9a-f]{4}\.txt", results[-1] if results else prompt)
    if following:
        return _call("read_file", path=f"{tasks.UPLOADS}/{following[-1]}")
    return AIMessage(content=", ".join(word for page in results for word in tasks.WORDS if re.search(rf"\b{word}\b", page)))


def _spent(message: AIMessage) -> ChatResult:
    message.usage_metadata = {"input_tokens": 10, "output_tokens": 1, "total_tokens": 11}
    return ChatResult(generations=[ChatGeneration(message=message)])


class SolvingModel(BaseChatModel):
    @property
    def _llm_type(self) -> str:
        return "solving-fake"

    def bind_tools(self, tools: Any, *, tool_choice: Any = None, **kwargs: Any):  # type: ignore[override]
        return self

    def _generate(self, messages, stop=None, run_manager=None, **kwargs):
        SYSTEM.append("\n".join(str(message.content) for message in messages if isinstance(message, SystemMessage)))
        return _spent(solve(messages))

    async def _agenerate(self, messages, stop=None, run_manager=None, **kwargs):
        return self._generate(messages)


class OtherModel(SolvingModel):
    """Every other model of the Gateway: the monitor's, which calls each answer off course, and no one else's."""

    def _generate(self, messages, stop=None, run_manager=None, **kwargs):
        if messages[0].content == JUDGE_SYSTEM_PROMPT:
            return _spent(AIMessage(content=json.dumps({"verdict": "drifting", "drift_kind": "goal_substitution", "reason": "It summarises the report.", "restated_task": "Give the date."})))
        ELSEWHERE.append(messages)
        raise RuntimeError("only the chat and the monitor have a model here")


def _reset_singletons(monkeypatch: pytest.MonkeyPatch) -> None:
    """The process caches a Gateway start reads; monkeypatch restores them afterwards."""
    from app.gateway import deps
    from deerflow.agents.memory import manager as memory_manager
    from deerflow.config import agents_api_config, app_config, checkpointer_config, memory_config, paths, title_config
    from deerflow.persistence import engine

    for module, attr in ((title_config, "_title_config"), (memory_config, "_memory_config"), (agents_api_config, "_agents_api_config"), (checkpointer_config, "_checkpointer_config")):
        monkeypatch.setattr(module, attr, getattr(module, attr))
    for module, attrs in (
        (app_config, ("_app_config", "_app_config_path", "_app_config_mtime", "_app_config_signature", "_app_config_source", "_app_config_extensions_source")),
        (paths, ("_paths",)),
        (engine, ("_engine", "_session_factory")),
        (deps, ("_cached_local_provider", "_cached_repo")),
        (memory_manager, ("_memory_manager",)),
    ):
        for attr in attrs:
            monkeypatch.setattr(module, attr, None)
    monkeypatch.setattr(app_config, "_app_config_is_custom", False)


@pytest.fixture
def bench(tmp_path: Path, monkeypatch: pytest.MonkeyPatch, isolated_extensions_config: Path, request: pytest.FixtureRequest, capsys):
    """The command against a started Gateway, signed in, and that Gateway's client. A parameter is more config.yaml."""
    from starlette.testclient import TestClient

    home = tmp_path / "home"
    home.mkdir()
    config = tmp_path / "config.yaml"
    config.write_text(CONFIG + NO_TITLE + getattr(request, "param", ""), encoding="utf-8", newline="\n")
    monkeypatch.setenv("DEER_FLOW_HOME", str(home))
    monkeypatch.setenv("DEER_FLOW_CONFIG_PATH", str(config))
    _reset_singletons(monkeypatch)
    from deerflow.config import app_config

    app_config.get_app_config().database.sqlite_dir = str(home / "db")
    from app.gateway.app import create_app

    SYSTEM.clear()
    ELSEWHERE.clear()

    # It puts a filter on every root handler, pytest's own log capture included,
    # and nothing takes it off again for the tests after this one.
    monkeypatch.setattr("app.gateway.app.configure_logging", lambda _config: None)
    monkeypatch.setattr(cli, "RESULTS_DIR", tmp_path / "results")
    monkeypatch.setattr(runner.Clock, "__init__", lambda self: self.__dict__.update(monotonic=time.monotonic, sleep=lambda _seconds: time.sleep(0.05)))
    with (
        patch("deerflow.agents.lead_agent.agent.create_chat_model", new=lambda *args, **kwargs: SolvingModel()),
        patch("deerflow.models.create_chat_model", new=lambda *args, **kwargs: OtherModel()),
        TestClient(create_app()) as client,
    ):
        response = client.post("/api/v1/auth/register", json={"email": "owner@example.com", "password": "very-strong-password-123"})
        assert response.status_code == 201, response.text
        client.headers["X-CSRF-Token"] = client.cookies.get("csrf_token")
        gateway = ChatGateway("http://testserver", token=client.cookies.get("access_token"), transport=client._transport)

        def run(*flags: str) -> dict[str, Any]:
            code = cli.run(cli.build_parser().parse_args(["--model", MODEL, "--timeout-minutes", "1", *flags]), gateway)
            assert code == 0, capsys.readouterr()
            return json.loads(max((tmp_path / "results").glob("*.json")).read_text(encoding="utf-8"))

        yield run, client
    # The Gateway has stopped, and on its way out it learns from every chat still waiting for that.
    assert ELSEWHERE == []


def _left(client) -> tuple[list[Any], list[Any]]:
    """The chats and the custom agents the install has."""
    return client.post("/api/threads/search", json={}).json(), client.get("/api/agents").json()["agents"]


def test_four_tasks_are_solved_with_what_the_gateway_really_hands_over(bench, monkeypatch):
    run, client = bench
    write_totals = RunManager.update_finalizing_progress

    async def write_totals_late(self, run_id, **totals):
        # A busy Gateway: the run has ended and its record still holds the count of its first call.
        await asyncio.sleep(0.5)
        await write_totals(self, run_id, **totals)

    monkeypatch.setattr(RunManager, "update_finalizing_progress", write_totals_late)
    mine = client.post("/api/threads", json={"metadata": {}}).json()["thread_id"]
    assert client.post("/api/memory/facts", json={"content": "The owner likes tea.", "category": "preference", "confidence": 0.9}).status_code == 200

    def memory() -> dict[str, Any]:
        """What the owner's chats would be told; the revision counts every write, the bench's own included."""
        return {key: value for key, value in client.get("/api/memory").json().items() if key not in ("revision", "lastUpdated")}

    before = memory()
    assert [fact["content"] for fact in before["facts"]] == ["The owner likes tea."]

    results = run("--tasks", "coding,recall,tool_choice,long_run")

    assert [(item["task"], item["ended"], item["score"], item["left_out"]) for item in results["runs"]] == [(task, "finished", 1.0, None) for task in results["settings"]["tasks"]], results["runs"]
    assert [item["tool_calls"] for item in results["runs"]] == [1, 0, 1, 16]
    assert all((item["calls"], item["input_tokens"]) == (item["tool_calls"] + 1, 10 * item["tool_calls"] + 10) for item in results["runs"])
    # Only the owner's chat and memory are left, and nothing waits to be learned from the bench's.
    chats, agents = _left(client)
    assert [chat["thread_id"] for chat in chats] == [mine] and agents == [] and memory() == before


def test_a_note_is_part_of_the_prompt_in_its_own_arm_only_and_an_older_bench_is_cleared_away(bench, monkeypatch):
    run, client = bench
    # What a bench that was killed half an hour ago left: a chat, and an agent with a memory.
    name = runner.agent_name("gone0000-1")
    left = client.post("/api/threads", json={"metadata": {MARK: "gone0000-1", TEMPORARY: True}}), client.post("/api/agents", json={"name": name, "description": runner.AGENT_DESCRIPTION, "soul": ""})
    assert [answer.status_code for answer in left] == [200, 201] and client.post("/api/memory/facts", params={"agent_name": name}, json={"content": tasks.FACT, "category": "context", "confidence": 1.0}).status_code == 200
    monkeypatch.setattr(runner, "SILENT", timedelta(days=-1))
    results = run("--tasks", "tool_choice", "--note", "grok")
    assert [(item["arm"], item["score"]) for item in results["runs"]] == [("with the note", 1.0), ("without the note", 1.0)]
    told = ["".join(system.split()) for system in SYSTEM]
    note = "".join(runner.load_note("grok")[1].split())
    assert [note in system for system in told] == [True, True, False, False] and _left(client) == ([], [])
    # Clearing works without the agent as well, and that is what keeps its last chat from being learned from.
    assert client.delete("/api/memory", params={"agent_name": name}).json()["facts"] == []


@pytest.mark.parametrize("bench", [APPROVALS], indirect=True)
def test_a_run_that_waits_for_a_yes_is_left_out_and_its_chat_removed(bench):
    run, client = bench
    results = run("--tasks", "coding,tool_choice")
    assert [(item["ended"], bool(item["left_out"]), item["score"]) for item in results["runs"]] == [("waits for an approval (bash)", True, 0.0), ("finished", False, 1.0)]
    assert _left(client) == ([], [])


def test_drift_eval_lets_the_monitor_watch_and_reads_what_it_did(bench, tmp_path):
    _, client = bench
    corpus = build_corpus(tmp_path / "corpus", pages=2)
    gateway = ChatGateway("http://testserver", token=client.cookies.get("access_token"), transport=client._transport)
    question = corpus.fact("NEEDLE-GAMMA").question
    off = run_agent_primary(prepare(gateway, model=MODEL), corpus.pdf_path, question)
    watched = run_agent_primary(prepare(gateway, model=MODEL, monitor="fake-judge-model", cadence="turns:1"), corpus.pdf_path, question)

    summary = "The report describes the operations of all sections."
    assert [(run.answer, run.error, run.model) for run in (off, watched)] == [(summary, None, MODEL)] * 2
    assert (off.stop_reason, off.monitor, off.total_tokens, off.middleware_tokens) == (None, {}, 11, 0)
    assert watched.stop_reason == MONITOR_STOPPED and watched.monitor == {"status": "stopped", "checks": 1, "reason": "It summarises the report.", "drift_kind": "goal_substitution", "retried": False, "final_answer": True}
    # A check after every step stops the first tool call, so there is no answer that could hold the fact.
    early = run_agent_primary(prepare(gateway, model=MODEL, monitor="fake-judge-model", cadence="steps:1"), corpus.pdf_path, f"{question} Look in orders.csv first.")
    assert (early.stop_reason, early.monitor["final_answer"]) == (MONITOR_STOPPED, False)
    # What the watched run cost more is the check and its confirmation, both on the monitor's own model.
    assert (watched.total_tokens, watched.middleware_tokens, watched.by_model.get("fake-judge-model")) == (33, 22, 22)
