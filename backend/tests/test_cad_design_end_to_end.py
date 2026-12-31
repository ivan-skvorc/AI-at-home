"""A design-page run, end to end, from the page's action to what the model receives (FORK.md §58).

Real: the Gateway app and its lifespan, registration with the session cookie and
CSRF, the ``plugins:`` records ``config.example.yaml`` ships (workflows,
cad-preview, cad-design) loaded by the real loader, the extension services the
lifespan starts with the projected host policy, the plugin action route the
Designs page calls, the AgentRuns handle it hands the action, run admission,
the run worker, the lead agent with its whole middleware chain (contributed
middleware wrapped as the host injects it) and the design store. Fake: only the
chat model, which records the tools and the system message of every call.

An owner's design run once missed its brief: the host's isolation wrapper had
dropped the request the cad-design middleware handed on, and the middleware's
own tests called it directly, past the wrapper, and passed. The model renders
in the design thread's per-thread container, so the brief also tells it to send
the user to the setup when the run has none: no container mode, or no bash
tool. These runs use the host-local provider, which has no bash tool, or a test
provider that declares isolation, and the container case stands in the projected
host policy for the AIO provider, whose containers a test cannot start.
"""

from __future__ import annotations

import importlib.util
import logging
import time
import uuid
from pathlib import Path
from typing import Any
from unittest.mock import patch

import pytest
import yaml
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, BaseMessage, SystemMessage
from langchain_core.outputs import ChatGeneration, ChatResult

pytestmark = pytest.mark.no_auto_user

REPO_ROOT = Path(__file__).resolve().parents[2]
MODEL = "fake-test-model"
CONFIG = f"""\
log_level: info
models:
  - name: {MODEL}
    display_name: Fake Test Model
    use: langchain_openai:ChatOpenAI
    model: gpt-4o-mini
    api_key: $OPENAI_API_KEY
    base_url: $OPENAI_API_BASE
    supports_thinking: true
sandbox:
  use: deerflow.sandbox.local:LocalSandboxProvider
title:
  enabled: false
memory:
  enabled: false
database:
  backend: sqlite
run_events:
  backend: memory
"""

LOCAL_SANDBOX = "  use: deerflow.sandbox.local:LocalSandboxProvider\n"
assert LOCAL_SANDBOX in CONFIG
# Fork: the local provider runs no commands any more, so a run that needs ``bash``
# gets a provider that declares isolation (support/isolated_sandbox.py).
ISOLATED_SANDBOX = "  use: support.isolated_sandbox:IsolatedTestSandboxProvider\n"
#: config.example.yaml's bash entry; the lead agent offers it with an isolated sandbox.
BASH_TOOL = "tools:\n  - name: bash\n    group: bash\n    use: deerflow.sandbox.tools:bash_tool\n"
#: config.example.yaml's read_file entry, for a run that reads the cad-modeling skill first.
READ_FILE_TOOL = "  - name: read_file\n    group: file:read\n    use: deerflow.sandbox.tools:read_file_tool\n"

#: A hosted entry of config.example.yaml's kind.
HOSTED_MODEL = """\
  - name: claude-opus-5-6
    display_name: Claude Opus 5.6
    use: langchain_anthropic:ChatAnthropic
    model: claude-opus-5-6
    api_key: not-used
    context_window: 1000000
    supports_thinking: true
    supports_vision: true
"""


def _synced_model() -> str:
    """``gpt-oss:120b`` as the Ollama sync writes it, from the script itself, with the window it gives a GPU it cannot size."""
    spec = importlib.util.spec_from_file_location("sync_ollama_models_e2e", REPO_ROOT / "scripts" / "sync-ollama-models.py")
    script = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(script)
    return script.render_entry("gpt-oss:120b", ["completion", "tools", "thinking"], num_ctx=32_768, size_bytes=65_369_818_941)


#: Every model call of the test: the bound tool names, the system message's text and
#: the step budget (``recursion_limit``) LangGraph runs the call's graph with.
CALLS: list[dict[str, Any]] = []
#: The answers a test scripts, one per model call, oldest first; empty answers "Done.".
SCRIPT: list[AIMessage] = []


def _name(tool: Any) -> str | None:
    if isinstance(tool, dict):
        function = tool.get("function")
        return function.get("name") if isinstance(function, dict) else tool.get("name")
    return getattr(tool, "name", None)


class RecordingModel(BaseChatModel):
    """Records each call and answers; the design runs here never reach a tool."""

    bound: list[str] = []

    @property
    def _llm_type(self) -> str:
        return "recording-fake"

    def bind_tools(self, tools: Any, *, tool_choice: Any = None, **kwargs: Any):  # type: ignore[override]
        return self.model_copy(update={"bound": [_name(tool) for tool in tools]})

    def _respond(self, messages: list[BaseMessage]) -> ChatResult:
        from langgraph.config import get_config

        system = next((message.content for message in messages if isinstance(message, SystemMessage)), "")
        CALLS.append({"tools": list(self.bound), "system": system if isinstance(system, str) else str(system), "steps": get_config().get("recursion_limit")})
        return ChatResult(generations=[ChatGeneration(message=SCRIPT.pop(0) if SCRIPT else AIMessage(content="Done."))])

    def _generate(self, messages, stop=None, run_manager=None, **kwargs):
        return self._respond(messages)

    async def _agenerate(self, messages, stop=None, run_manager=None, **kwargs):
        return self._respond(messages)


def _reset_singletons(monkeypatch: pytest.MonkeyPatch) -> None:
    """The process caches a Gateway start reads; monkeypatch restores them afterwards."""
    from app.gateway import deps as deps_module
    from deerflow.config import (
        agents_api_config,
        checkpointer_config,
        guardrails_config,
        memory_config,
        stream_bridge_config,
        subagents_config,
        summarization_config,
        title_config,
        tool_search_config,
    )
    from deerflow.config import app_config as app_config_module
    from deerflow.config import extensions_config as extensions_config_module
    from deerflow.config import paths as paths_module
    from deerflow.persistence import engine as engine_module

    for module, attr in (
        (title_config, "_title_config"),
        (summarization_config, "_summarization_config"),
        (memory_config, "_memory_config"),
        (agents_api_config, "_agents_api_config"),
        (subagents_config, "_subagents_config"),
        (tool_search_config, "_tool_search_config"),
        (guardrails_config, "_guardrails_config"),
        (checkpointer_config, "_checkpointer_config"),
        (stream_bridge_config, "_stream_bridge_config"),
    ):
        monkeypatch.setattr(module, attr, getattr(module, attr), raising=False)
    for module, attr, value in (
        (app_config_module, "_app_config", None),
        (app_config_module, "_app_config_path", None),
        (app_config_module, "_app_config_mtime", None),
        (app_config_module, "_app_config_is_custom", False),
        (extensions_config_module, "_extensions_config", None),
        (paths_module, "_paths_singleton", None),
        (paths_module, "_paths", None),
        (engine_module, "_engine", None),
        (engine_module, "_session_factory", None),
        (deps_module, "_cached_local_provider", None),
        (deps_module, "_cached_repo", None),
    ):
        monkeypatch.setattr(module, attr, value, raising=False)


@pytest.fixture
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch, request: pytest.FixtureRequest):
    """A started Gateway with the shipped plugin records, signed in, and its CSRF token.

    Parametrize it indirectly with "other-sandbox" for an isolated provider that is
    not the per-thread container one, which puts a ``bash`` tool on the lead agent
    the way the container sandbox does, or with
    "container" to also project the host policy of the AIO provider's local
    container mode (``HostPolicySnapshot.sandbox_container``); "container-files"
    adds the ``read_file`` tool the brief's first step uses, and "container-models"
    a synced Ollama entry and a hosted one.
    """
    from starlette.testclient import TestClient

    from deerflow.extensions import reset_loaded_extensions, reset_runtime_diagnostics

    home = tmp_path / "home"
    home.mkdir()
    monkeypatch.setenv("DEER_FLOW_HOME", str(home))
    monkeypatch.setenv("OPENAI_API_KEY", "sk-fake-key-not-used")
    monkeypatch.setenv("OPENAI_API_BASE", "https://example.invalid")
    plugins = yaml.safe_load((REPO_ROOT / "config.example.yaml").read_text(encoding="utf-8"))["plugins"]
    assert {record["name"] for record in plugins} >= {"workflows", "cad-design"}
    config = tmp_path / "config.yaml"
    mode = getattr(request, "param", None)
    containers = ("container", "container-files", "container-models")
    sandbox = CONFIG.replace(LOCAL_SANDBOX, ISOLATED_SANDBOX) + BASH_TOOL if mode in ("other-sandbox", *containers) else CONFIG
    if mode == "container-files":
        sandbox += READ_FILE_TOOL
    if mode == "container-models":
        sandbox = sandbox.replace("sandbox:\n", f"{_synced_model().rstrip()}\n{HOSTED_MODEL}sandbox:\n", 1)
    if mode in containers:
        # The lead agent's build and the lifespan's services both read this projection.
        monkeypatch.setattr("deerflow.extensions.policy._sandbox_container", lambda app_config: True)
    config.write_text(sandbox + yaml.safe_dump({"plugins": plugins}, sort_keys=False), encoding="utf-8")
    monkeypatch.setenv("DEER_FLOW_CONFIG_PATH", str(config))
    extensions = tmp_path / "extensions_config.json"
    extensions.write_text('{"mcpServers": {}, "skills": {}}', encoding="utf-8")
    monkeypatch.setenv("DEER_FLOW_EXTENSIONS_CONFIG_PATH", str(extensions))
    _reset_singletons(monkeypatch)

    from deerflow.config import app_config as app_config_module

    app_config_module.get_app_config().database.sqlite_dir = str(home / "db")
    from app.gateway.app import create_app

    CALLS.clear()
    SCRIPT.clear()
    # The Gateway's startup applies the configured log level to the deerflow and app
    # loggers and may lower root handler levels (apply_logging_level); left in place,
    # that INFO level leaks into later caplog assertions in the same worker.
    loggers = {name: logging.getLogger(name).level for name in ("deerflow", "app")}
    root_level, handlers = logging.root.level, {handler: handler.level for handler in logging.root.handlers}
    try:
        with patch("deerflow.agents.lead_agent.agent.create_chat_model", new=lambda *args, **kwargs: RecordingModel()), TestClient(create_app()) as test_client:
            response = test_client.post("/api/v1/auth/register", json={"email": "designer@example.com", "password": "very-strong-password-123"})
            assert response.status_code == 201, response.text
            test_client.headers["X-CSRF-Token"] = test_client.cookies.get("csrf_token")
            yield test_client
    finally:
        reset_loaded_extensions()
        reset_runtime_diagnostics()
        for name, level in loggers.items():
            logging.getLogger(name).setLevel(level)
        logging.root.setLevel(root_level)
        for handler in list(logging.root.handlers):
            if handler in handlers:
                handler.setLevel(handlers[handler])
            else:
                logging.root.removeHandler(handler)


def _action(client, name: str, payload: dict[str, Any]) -> dict[str, Any]:
    response = client.post(f"/api/plugins/cad-design/actions/{name}", json=payload)
    assert response.status_code == 200, (name, response.status_code, response.text)
    return response.json()


def _settle(client, design_id: str, run_id: str) -> str:
    """Poll the run as the page does, until it leaves pending/running."""
    deadline = time.monotonic() + 60
    status = "pending"
    while status in ("pending", "running") and time.monotonic() < deadline:
        status = _action(client, "run_status", {"design_id": design_id, "run_id": run_id})["status"]
        if status in ("pending", "running"):
            time.sleep(0.05)
    return status


def _chat(client, context: dict[str, Any]) -> None:
    """An ordinary conversation's run on a thread of its own."""
    thread_id = str(uuid.uuid4())
    response = client.post("/api/threads", json={"thread_id": thread_id, "metadata": {}})
    assert response.status_code == 200, response.text
    body = {"assistant_id": "lead_agent", "input": {"messages": [{"role": "user", "content": "A bracket, please."}]}, "context": {"model_name": MODEL, "thinking_enabled": False, **context}}
    response = client.post(f"/api/threads/{thread_id}/runs/wait", json=body)
    assert response.status_code == 200, response.text


#: What the Designs page sends for Flash on the test model (the host's composer controls).
FLASH = {"model_name": MODEL, "mode": "flash", "thinking_enabled": False, "is_plan_mode": False, "subagent_enabled": False}


def _plugin_tools(call: dict[str, Any]) -> list[str]:
    return [name for name in call["tools"] if name and name.startswith("ext_cad_")]


def test_a_design_prompt_brings_the_brief_and_without_bash_the_setup_line(client):
    from deerflow_extension_cad_design.notes import DESIGN_BRIEF, NO_CONTAINER

    design = _action(client, "create_design", {"title": "Block"})["design"]
    answer = _action(client, "get_design", {"design_id": design["id"]})
    # The lifespan started the extension's service with the projected host policy: the
    # host-local provider runs no per-thread container, so the page shows its setup banner.
    assert (answer["folder"], answer["container"]) == ("/mnt/user-data/outputs/design", False)
    assert _action(client, "list_designs", {})["container"] is False

    started = _action(client, "prompt", {"design_id": design["id"], "text": "A 30 x 20 x 10 mm block with a 5 mm cone on top", "context": FLASH})
    assert _settle(client, design["id"], started["run_id"]) == "success"

    (call,) = CALLS
    assert "bash" not in call["tools"]
    assert DESIGN_BRIEF in call["system"], "the design brief did not reach the model"
    assert DESIGN_BRIEF + "\n\n" + NO_CONTAINER in call["system"]
    # The design page contributes no model tool, and the retired CAD module's is gone.
    assert _plugin_tools(call) == []
    messages = _action(client, "messages", {"design_id": design["id"]})["messages"]
    assert [(message["role"], message["text"]) for message in messages] == [("user", "A 30 x 20 x 10 mm block with a 5 mm cone on top"), ("assistant", "Done.")]


@pytest.mark.parametrize("client", ["other-sandbox"], indirect=True)
def test_bash_from_another_sandbox_is_no_cad_container(client):
    # A bash tool is bound, but the runs have no per-thread container over the thread's
    # folders: the page shows its setup banner, and the brief tells the model to send
    # the user there too.
    from deerflow_extension_cad_design.notes import DESIGN_BRIEF, NO_CONTAINER

    design = _action(client, "create_design", {"title": "Block"})["design"]
    assert _action(client, "get_design", {"design_id": design["id"]})["container"] is False
    started = _action(client, "prompt", {"design_id": design["id"], "text": "A plate", "context": FLASH})
    assert _settle(client, design["id"], started["run_id"]) == "success"

    (call,) = CALLS
    assert "bash" in call["tools"]
    assert DESIGN_BRIEF + "\n\n" + NO_CONTAINER in call["system"]


@pytest.mark.parametrize("client", ["container"], indirect=True)
def test_a_design_run_in_container_mode_gets_the_brief_alone(client):
    from deerflow_extension_cad_design.notes import DESIGN_BRIEF, NO_CONTAINER

    design = _action(client, "create_design", {"title": "Block"})["design"]
    assert _action(client, "get_design", {"design_id": design["id"]})["container"] is True
    started = _action(client, "prompt", {"design_id": design["id"], "text": "A plate", "context": FLASH, "viewing": 1, "newest": 2})
    assert _settle(client, design["id"], started["run_id"]) == "success"

    (call,) = CALLS
    assert "bash" in call["tools"]
    assert DESIGN_BRIEF in call["system"] and NO_CONTAINER not in call["system"]
    (message, _) = _action(client, "messages", {"design_id": design["id"]})["messages"]
    assert message["text"].startswith("A plate\n\n[Designs page: the user is looking at v1 (/mnt/user-data/outputs/design/v1)")


@pytest.mark.parametrize("client", ["container"], indirect=True)
def test_the_page_run_context_reaches_the_run_and_a_forged_design_flag_is_replaced(client):
    """Ultra as the page's controls send it: the lead agent can delegate, and the brief still arrives.

    The page's ``plugin_options`` names another design. Were it kept, the
    middleware would find no design for this thread and add no brief; keys the
    host refuses from a plugin (``agent_name``) are dropped before the run.
    """
    from deerflow_extension_cad_design.notes import DESIGN_BRIEF

    design = _action(client, "create_design", {"title": "Block"})["design"]
    context = {
        "model_name": MODEL,
        "mode": "ultra",
        "thinking_enabled": True,
        "is_plan_mode": True,
        "subagent_enabled": True,
        "reasoning_effort": "high",
        "agent_name": "someone-else",
        "plugin_options": {"cad-design": {"design_id": "f" * 32}},
    }
    started = _action(client, "prompt", {"design_id": design["id"], "text": "A plate", "context": context})
    assert _settle(client, design["id"], started["run_id"]) == "success"

    (call,) = CALLS
    assert DESIGN_BRIEF in call["system"], "the forged design flag replaced the design's own"
    assert "task" in call["tools"], "the mode-derived context did not reach the lead agent"
    # The page sent plan mode on, as Ultra does in the chat; a design run never plans (item 79 G5).
    assert "write_todos" not in call["tools"] and "<todo_list_system>" not in call["system"]


@pytest.mark.parametrize("client", ["container"], indirect=True)
def test_the_brief_overrides_the_lead_prompts_relative_paths(client):
    """The lead prompt tells a run with bash to prefer relative paths in scripts (item 79 E7).

    The brief can only append, so it states that its absolute paths win there
    too, after the general advice. Should the lead prompt drop that advice (a
    model-aware prompt, roadmap item 37), this test is adapted on purpose.
    """
    from deerflow_extension_cad_design.notes import DESIGN_BRIEF

    design = _action(client, "create_design", {"title": "Block"})["design"]
    started = _action(client, "prompt", {"design_id": design["id"], "text": "A plate", "context": FLASH})
    assert _settle(client, design["id"], started["run_id"]) == "success"

    (call,) = CALLS
    assert "bash" in call["tools"]
    general = call["system"].index("prefer relative paths")
    override = call["system"].index("absolute paths only, in scripts too, whatever the general instructions prefer")
    assert general < override and call["system"].index(DESIGN_BRIEF) < override


def test_the_conversation_pages_the_durable_feed_and_the_design_keeps_its_choice(client):
    """The messages action reads the host's message feed (API 0.2.16), page by page with the host's cursor."""
    design = _action(client, "create_design", {"title": "Block"})["design"]
    runs = []
    for text in ("First", "Second"):
        started = _action(client, "prompt", {"design_id": design["id"], "text": text, "context": FLASH})
        assert _settle(client, design["id"], started["run_id"]) == "success"
        runs.append(started["run_id"])

    newest = _action(client, "messages", {"design_id": design["id"], "limit": 2})
    assert newest["source"] == "feed" and newest["has_more"] is True
    assert [(m["role"], m["text"], m["run_id"]) for m in newest["messages"]] == [("user", "Second", runs[1]), ("assistant", "Done.", runs[1])]
    assert newest["next_before_seq"] == newest["messages"][0]["seq"]
    older = _action(client, "messages", {"design_id": design["id"], "limit": 2, "before_seq": newest["next_before_seq"]})
    assert [(m["text"], m["run_id"]) for m in older["messages"]] == [("First", runs[0]), ("Done.", runs[0])]
    assert older["has_more"] is False and older["next_before_seq"] is None
    # The design reopens on what its last prompt ran with, and a new design starts from its
    # model; Flash itself never carries over to a new design (item 79 F3).
    assert _action(client, "get_design", {"design_id": design["id"]})["choice"] == {"model_name": MODEL, "mode": "flash"}
    assert _action(client, "create_design", {"title": "Next"})["choice"] == {"model_name": MODEL}


@pytest.mark.parametrize("client", ["container"], indirect=True)
def test_a_logged_design_run_records_what_the_model_received(client):
    """The detailed log keeps the request as the provider got it; an ordinary chat leaves no log."""
    from deerflow_extension_cad_design.notes import DESIGN_BRIEF, DETAIL_NOTE

    design = _action(client, "create_design", {"title": "Block"})["design"]
    _chat(client, {"plugin_options": {"cad-design": {"design_id": design["id"], "detail": True}}})
    assert _action(client, "library", {})["designs"][0]["runs"] == 0
    assert _action(client, "set_detailed", {"design_id": design["id"], "on": True}) == {"detailed": True}
    CALLS.clear()
    started = _action(client, "prompt", {"design_id": design["id"], "text": "A plate", "context": FLASH})
    assert _settle(client, design["id"], started["run_id"]) == "success"

    (call,) = CALLS
    assert DESIGN_BRIEF + "\n\n" + DETAIL_NOTE in call["system"]
    (run,) = _action(client, "trace_runs", {"design_id": design["id"]})["runs"]
    assert (run["run_id"], run["calls"], run["detail_note"], run["requested"]["mode"]) == (started["run_id"], 1, True, "flash")
    record = _action(client, "export_run", {"design_id": design["id"], "run_id": started["run_id"], "strip_detail_note": False})["record"]
    (segment,) = record["segments"]
    assert segment["system"] == call["system"]
    # Every tool the model was given, in its order. (RunInputMiddleware drops manage_current_work
    # inner of the MODEL_PHYSICAL anchor, so the log can list that one tool the model did not get.)
    traced = [tool["function"]["name"] for tool in record["tools"]]
    assert [name for name in traced if name in call["tools"]] == call["tools"]
    assert segment["messages"][-1] == {"role": "assistant", "content": "Done."}
    assert (record["run"]["status"], record["run"]["effective_model"]) == ("success", MODEL)
    assert DETAIL_NOTE not in _action(client, "export_run", {"design_id": design["id"], "run_id": started["run_id"]})["record"]["segments"][0]["system"]
    (entry,) = _action(client, "library", {})["designs"]
    assert (entry["detailed"], entry["runs"], entry["calls"]) == (True, 1, 1)


@pytest.mark.parametrize("client", ["container-models"], indirect=True)
def test_a_design_run_is_told_what_its_model_calls_for(client):
    """The model the run resolved to decides, through the real build of the lead agent (roadmap item 69).

    The host projects the traits (``AgentBuildContext.model``) from the entry it
    builds the agent for, and the extension chooses by them. The unknown model of
    the other tests is a hosted one of no family, which gets the brief alone.
    """
    from deerflow_extension_cad_design.notes import COMPACT_READING, DESIGN_BRIEF, DETAIL_NOTE, FAMILY_NOTES, LOOP_CARD

    design = _action(client, "create_design", {"title": "Block"})["design"]
    assert _action(client, "set_detailed", {"design_id": design["id"], "on": True}) == {"detailed": True}
    local = [DESIGN_BRIEF, COMPACT_READING["openscad"], LOOP_CARD]
    expected = {
        "gpt-oss:120b": ([*local, FAMILY_NOTES["gpt-oss"], DETAIL_NOTE], "\n\n".join(local), ("compact", "gpt-oss", "gpt-oss-120b", True)),
        "claude-opus-5-6": ([DESIGN_BRIEF, FAMILY_NOTES["claude-opus"], DETAIL_NOTE], DESIGN_BRIEF, ("standard", "claude-opus", "claude-opus-5-6", False)),
    }
    for model, (told, kept, recorded) in expected.items():
        CALLS.clear()
        started = _action(client, "prompt", {"design_id": design["id"], "text": "A plate", "context": {**FLASH, "model_name": model}})
        assert _settle(client, design["id"], started["run_id"]) == "success"
        (call,) = CALLS
        assert "\n\n".join(told) in call["system"], f"{model} was not told what its class and family call for"
        # The export keeps what the student is told too, and drops the notes that are the teacher's alone.
        record = _action(client, "export_run", {"design_id": design["id"], "run_id": started["run_id"]})["record"]
        assert record["run"]["effective_model"] == model
        assert tuple(record["run"][key] for key in ("variant", "family", "family_key", "small_window")) == recorded
        system = record["segments"][0]["system"]
        assert kept in system and not any(note in system for note in (*FAMILY_NOTES.values(), DETAIL_NOTE))
    (entry,) = _action(client, "library", {})["designs"]
    assert (entry["variants"], entry["families"]) == (["compact", "standard"], ["gpt-oss", "claude-opus"])


@pytest.mark.parametrize("client", ["container-files"], indirect=True)
def test_a_logged_run_that_reads_the_skill_and_renders_is_one_conversation(client):
    """The host's per-request context does not split the exported run.

    Once the model has read the skill, the host adds its durable-context
    message after that turn and keeps it there. A render's output path is in
    its result, so it adds no artifact handle while the result is in the
    request (roadmap item 79, B1): the request after the render only grew,
    which also keeps Claude's thinking of the turns before it. The record
    still reads as one conversation that only grew, so the Library writes the
    run as one structured ShareGPT line.
    """
    design = _action(client, "create_design", {"title": "Plate"})["design"]
    assert _action(client, "set_detailed", {"design_id": design["id"], "on": True}) == {"detailed": True}
    render = "echo 'v1: 1/1 bodies rendered in 0.1 s -> /mnt/user-data/outputs/design/v1'"
    SCRIPT.extend(
        [
            AIMessage(content="", tool_calls=[{"name": "read_file", "args": {"description": "skill", "path": "/mnt/skills/public/cad-modeling/SKILL.md"}, "id": "call_0", "type": "tool_call"}]),
            AIMessage(content="Rendering the plate.", tool_calls=[{"name": "bash", "args": {"description": "render", "command": render}, "id": "call_1", "type": "tool_call"}]),
            AIMessage(content="v1 is a 30 mm plate."),
        ]
    )
    started = _action(client, "prompt", {"design_id": design["id"], "text": "A 30 mm plate", "context": FLASH})
    assert _settle(client, design["id"], started["run_id"]) == "success"
    assert len(CALLS) == 3 and not SCRIPT

    segments = _action(client, "export_run", {"design_id": design["id"], "run_id": started["run_id"]})["record"]["segments"]
    # A segment holds calls whose requests only grew, so the render's call joins the
    # skill read's: its request kept the durable-context message byte for byte.
    assert [segment["calls"] for segment in segments] == [[1], [2, 3]]
    assert [segment["continues"] for segment in segments] == [False, True], "the host's context split the run"
    # The durable-context message rides every request after the skill read and lists no render.
    (durable,) = segments[1]["durable_context"]
    assert "cad-modeling" in segments[1]["messages"][durable]["content"]
    assert "(from bash)" not in segments[1]["messages"][durable]["content"]
    # Fork: the host's notes on tool results and durable context are in the system
    # text from the first call on, so a tool call no longer rewrites it.
    assert segments[1]["system"] == segments[0]["system"]


def _render_into(folder: str) -> list[AIMessage]:
    """The model's part: cadkit's next version in ``folder``, through bash, and an answer; no present_files."""
    command = f"mkdir -p {folder}/v1 && printf 'cube(10);' > {folder}/v1/model.scad && printf 'solid a\\nendsolid a\\n' > {folder}/v1/a.stl && echo 'v1: 1/1 bodies rendered in 0.1 s -> {folder}/v1'"
    return [
        AIMessage(content="Rendering the block.", tool_calls=[{"name": "bash", "args": {"description": "render", "command": command}, "id": "call_render", "type": "tool_call"}]),
        AIMessage(content="v1 is a 10 mm block."),
    ]


@pytest.mark.parametrize("client", ["container"], indirect=True)
def test_a_design_run_that_renders_without_present_files_ends_as_a_success(client, monkeypatch):
    """The owner's report: "It says the run failed but generates a 3d model and preview."

    Through the real worker's delivery check, which records whether a run that
    changed outputs presented one: a design run names the design folder as
    shown by the page (actions.py prompt, extension API 0.2.17), so a version
    the model rendered there and never presented is delivered. A render into a
    folder the page does not show is recorded as undelivered, fails when the
    run's delivery is required, and run_status then says why.
    """
    from deerflow.config.paths import get_paths, make_safe_user_id

    design = _action(client, "create_design", {"title": "Block"})["design"]
    user_id = make_safe_user_id(client.get("/api/v1/auth/me").json()["id"])
    outputs = get_paths().sandbox_outputs_dir(design["thread_id"], user_id=user_id)

    SCRIPT.extend(_render_into("/mnt/user-data/outputs/design"))
    started = _action(client, "prompt", {"design_id": design["id"], "text": "A 10 mm block", "context": FLASH})
    assert _settle(client, design["id"], started["run_id"]) == "success"
    assert not SCRIPT and (outputs / "design" / "v1" / "model.scad").read_text(encoding="utf-8") == "cube(10);", "the render did not reach the design folder"
    answer = _action(client, "run_status", {"design_id": design["id"], "run_id": started["run_id"]})
    assert (answer["status"], answer["error"]) == ("success", None)
    # The receipt says how it was delivered: by the page, not by a present_files call.
    events = client.get(f"/api/threads/{design['thread_id']}/runs/{started['run_id']}/events", params={"event_types": "run.delivery"})
    assert events.status_code == 200, events.text
    (receipt,) = [event["content"] for event in events.json() if event["event_type"] == "run.delivery"]
    assert (receipt["stage"], receipt["presented_paths"], receipt["surface_paths"]) == ("presented_by_surface", [], ["/mnt/user-data/outputs/design"])
    assert sorted(receipt["surface_matched_paths"]) == ["/mnt/user-data/outputs/design/v1/a.stl", "/mnt/user-data/outputs/design/v1/model.scad"]

    # cadkit's own example folder: the page shows nothing there, so nothing was delivered.
    # Fork: delivery is required only of a run that takes part in a goal, or whose
    # goal cannot be read; an ordinary run records the verdict and stays a success.
    def undelivered(run_id):
        events = client.get(f"/api/threads/{design['thread_id']}/runs/{run_id}/events", params={"event_types": "run.delivery"})
        (content,) = [event["content"] for event in events.json() if event["event_type"] == "run.delivery"]
        assert content["satisfied"] is False
        return content["enforcement"]

    SCRIPT.extend(_render_into("/mnt/user-data/outputs/bracket"))
    started = _action(client, "prompt", {"design_id": design["id"], "text": "Again", "context": FLASH})
    assert _settle(client, design["id"], started["run_id"]) == "success"
    assert undelivered(started["run_id"]) == "advisory"

    async def unreadable_goal(*_args, **_kwargs):
        raise RuntimeError("checkpoint read failed")

    monkeypatch.setattr("deerflow.runtime.runs.worker.read_thread_goal", unreadable_goal)
    SCRIPT.extend(_render_into("/mnt/user-data/outputs/stand"))
    started = _action(client, "prompt", {"design_id": design["id"], "text": "Again", "context": FLASH})
    assert _settle(client, design["id"], started["run_id"]) == "error"
    answer = _action(client, "run_status", {"design_id": design["id"], "run_id": started["run_id"]})
    assert answer["status"] == "error" and answer["error"].startswith("Artifact delivery incomplete"), answer
    assert undelivered(started["run_id"]) == "required"


def test_the_owner_reads_a_version_folder_through_the_host_routes_the_page_uses(client):
    """The design's thread is unlisted and the plugin created it; its owner still lists and opens its outputs."""
    from deerflow.config.paths import get_paths, make_safe_user_id

    design = _action(client, "create_design", {"title": "Block"})["design"]
    thread_id = design["thread_id"]
    user_id = client.get("/api/v1/auth/me").json()["id"]
    # What cadkit writes in the container, through the thread's host-backed mount.
    version = get_paths().sandbox_outputs_dir(thread_id, user_id=make_safe_user_id(user_id)) / "design" / "v1"
    version.mkdir(parents=True)
    (version / "report.json").write_text('{"bodies": [{"name": "base", "stl": "base.stl"}]}', encoding="utf-8")
    (version / "base.stl").write_bytes(b"solid base\nendsolid base\n")

    listing = client.get(f"/api/threads/{thread_id}/files", params={"path": "/mnt/user-data/outputs/design"})
    assert listing.status_code == 200, listing.text
    assert [(entry["name"], entry["kind"]) for entry in listing.json()["entries"]] == [("v1", "directory")]
    files = client.get(f"/api/threads/{thread_id}/files", params={"path": "/mnt/user-data/outputs/design/v1"}).json()["entries"]
    assert sorted(entry["name"] for entry in files) == ["base.stl", "report.json"]
    report = client.get(f"/api/threads/{thread_id}/artifacts/mnt/user-data/outputs/design/v1/report.json")
    assert report.status_code == 200 and report.json()["bodies"][0]["stl"] == "base.stl"


@pytest.mark.parametrize("forged", [False, True], ids=["plain", "forged-design-flag"])
def test_an_ordinary_chat_never_receives_the_design_brief(client, forged):
    # A design flag the run's own thread does not back is no design run either.
    context = {"plugin_options": {"cad-design": {"design_id": "a" * 32}}} if forged else {}
    _chat(client, context)

    assert CALLS
    for call in CALLS:
        assert _plugin_tools(call) == []
        assert "## Design page" not in call["system"]
        assert "per-thread CAD container" not in call["system"]


def test_a_design_run_gets_the_chats_step_budget(client):
    """A design run asks for the chat's 1000 steps (API 0.2.18), where a run that asks for none gets 250.

    An owner's complex design stopped at "recursion_limit=250" while the same
    mode in the chat gets 1000. Double Plus Ultracode runs until done here too.
    """
    from deerflow_extension_cad_design.actions import DESIGN_RUN_STEPS

    from deerflow.config.run_limit_overrides import UNLIMITED_STEPS

    design = _action(client, "create_design", {"title": "Block"})["design"]
    for mode in ("flash", "double_ultracode"):
        started = _action(client, "prompt", {"design_id": design["id"], "text": "A plate", "context": {**FLASH, "mode": mode}})
        assert _settle(client, design["id"], started["run_id"]) == "success"
    _chat(client, {})
    assert [call["steps"] for call in CALLS] == [DESIGN_RUN_STEPS, UNLIMITED_STEPS, 250]


def test_the_ultracode_brief_reaches_the_model(client):
    """The workflows extension appends its brief the same way, through the same wrapper."""
    pytest.importorskip("deerflow_extension_workflows")  # not installed on Windows (QuickJS)
    _chat(client, {"plugin_options": {"community.workflows": {"mode": "ultracode"}}})

    assert CALLS
    assert "## Plus Ultracode mode" in CALLS[0]["system"], CALLS[0]["system"][-400:]


@pytest.mark.parametrize("client", ["container"], indirect=True)
def test_the_cad_bench_measures_a_design_over_the_real_routes(client, tmp_path):
    """The CAD bench (scripts/benchmark/cad_bench) as the signed-in owner, against this Gateway.

    Its own suite runs it against a fake of these routes; this run is what says the fake
    is right: the session it signs in with, the run record its calls come from, the folder
    listing and the files cadkit wrote, and that a forced arm changes what the model is told.
    """
    import json
    import shlex

    from deerflow_extension_cad_design.actions import ACTIONS

    from scripts.benchmark.cad_bench.gateway import Gateway
    from scripts.benchmark.cad_bench.runner import Bench, Clock, Step, new_results
    from scripts.benchmark.cad_bench.tasks import load_tasks

    evidence = json.loads((Path(__file__).parent / "fixtures/cad_bench/evidence.json").read_text(encoding="utf-8"))["right"]["funnel"]
    folder = "/mnt/user-data/outputs/design/v1"
    writes = [f"mkdir -p {folder}/print", *(f"printf %s {shlex.quote(json.dumps(data))} > {folder}/{name}" for name, data in evidence.items())]
    render, answer = _render_into("/mnt/user-data/outputs/design")
    render.tool_calls[0]["args"]["command"] = " && ".join(writes)
    SCRIPT.extend([render, answer, AIMessage(content="No new version: nothing to do.")])

    gateway = Gateway("http://testserver", token=client.cookies.get("access_token"), transport=client._transport)
    models = gateway.models()
    model = next(entry for entry in models if entry["name"] == MODEL)
    results = new_results(model, mode="pro", arms=["tuned", "standard"], tasks=["funnel"], rounds=1, timeout_minutes=2)
    bench = Bench(gateway, results, tmp_path / "results.json", load_tasks(["funnel"]), model, models, clock=Clock(sleep=lambda _seconds: time.sleep(0.05)))
    run = bench.one(Step("funnel", 1, "tuned"))

    assert (run["ended"], run["version"], run["hard_failure"], run["excluded"]) == ("finished", 1, None, None)
    assert (run["met"], run["passed"], run["calls"], run["tool_calls"]) == (5, 2, 2, 1)
    # The page would have sent this for the same model and mode, and the design reopens on it.
    assert _action(client, "get_design", {"design_id": run["design_id"]})["choice"] == {"model_name": MODEL, "mode": "pro", "reasoning_effort": "medium"}

    if "set_variant" in ACTIONS:  # not before the extension has the variants
        told = CALLS[-1]["system"]
        assert bench.one(Step("funnel", 1, "compact"))["hard_failure"] == "said it made no version, no version folder"
        assert "## Loop card" in CALLS[-1]["system"] and "## Loop card" not in told
