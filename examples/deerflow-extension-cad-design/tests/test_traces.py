"""The detailed log: the recorder, its store and the exported record.

The recorder sits at ``MODEL_PHYSICAL``, where the host's wrapper only lets it
observe, so the cases that matter run through that wrapper when the host is
installed (backend/.venv). The record's shape is what the Library converts to
training files, so it is asserted field by field.
"""

import asyncio
import base64
import json
import sqlite3
import uuid
from types import SimpleNamespace

import pytest
from conftest import action_context
from deerflow_extension_api import AgentBuildContext, AgentRunError, AgentScope, HostPolicySnapshot, ModelTraits, Placement, model_family_key
from langchain.agents.middleware.types import ModelRequest, ModelResponse
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage
from langchain_core.tools import tool

import deerflow_extension_cad_design.traces as traces_module
from deerflow_extension_cad_design.export import SCHEMA, grew, redact, strip_memory
from deerflow_extension_cad_design.middleware import Contributor, DesignMode
from deerflow_extension_cad_design.notes import COMPACT_READING, DESIGN_BRIEF, DETAIL_NOTE, FAMILY_NOTES, LOOP_CARD
from deerflow_extension_cad_design.store import Store
from deerflow_extension_cad_design.trace_middleware import DesignTrace
from deerflow_extension_cad_design.traces import Traces

BASH = {"type": "function", "function": {"name": "bash", "description": "Run a command", "parameters": {"type": "object", "properties": {"command": {"type": "string"}}}}}
SYSTEM = "BASE\n\n" + DESIGN_BRIEF + "\n\n" + DETAIL_NOTE
REMINDER = "<system-reminder>\n<memory>The user's name is Ivan and he lives in Zagreb.</memory>\n\n<current_date>2026-11-30, Monday</current_date>\n</system-reminder>"
KEY = "sk-proj-abcdefghijklmnopqrstuvwxyz0123456789"
PEM = "-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEA1234\n-----END RSA PRIVATE KEY-----"


@tool
def read_file(path: str) -> str:
    """Read a file from the design folder."""
    return path


class ChatOllama:
    """A chat model as the request carries it: the record keeps its class and model, never its URL."""

    model = "gpt-oss:120b"
    base_url = "http://192.168.1.5:11434"


@pytest.fixture
def logged(designs, runs):
    """A design with its detailed log on, and the run context of one of its runs."""

    async def make(user="alice"):
        design = (await designs.create_design({"title": "Bracket"}, action_context(user, runs)))["design"]
        await designs.set_detailed({"design_id": design["id"], "on": True}, action_context(user, runs))
        return design

    return make


def run_context(design, run="run-1", **extra):
    option = {"design_id": design["id"], "detail": True}
    return {"thread_id": design["thread_id"], "run_id": run, "plugin_options": {"cad-design": option}, "model_name": "gpt-oss", "mode": "pro", "thinking_enabled": True, **extra}


def model_request(messages, context, *, system=SYSTEM, tools=(BASH, read_file)):
    return ModelRequest(model=ChatOllama(), messages=list(messages), system_message=SystemMessage(content=system), tools=list(tools), state={}, runtime=SimpleNamespace(context=context))


def answer(message):
    async def handler(request):
        handler.seen.append(request)
        return ModelResponse(result=[message])

    handler.seen = []
    return handler


def failing(exc):
    async def handler(request):
        raise exc

    return handler


def recorder(designs, isolate=True):
    """The recorder as the host injects it: the MODEL_PHYSICAL contribution in the host's wrapper."""
    contributor = Contributor(designs.store, designs.traces)
    (placed,) = [p for p in contributor.contribute_middlewares(None, AgentBuildContext(scope=AgentScope.LEAD, policy=HostPolicySnapshot(sandbox_container=True))) if p.placement == Placement.MODEL_PHYSICAL]
    if not isolate:
        return placed.middleware, []
    injection = pytest.importorskip("deerflow.extensions.injection")
    diagnostics = []
    return injection.isolate(placed, "cad-design", diagnostics.append), diagnostics


# The conversation of one design run, as three provider calls see it.
PROMPT = HumanMessage(content=f"A 30 mm cube with a hole. My key is {KEY}", id="h-1")
FIRST = AIMessage(
    content="",
    id="ai-1",
    tool_calls=[{"id": "call-1", "name": "bash", "args": {"command": "cadkit.py render model.scad", "env": "Authorization: Bearer abcdefghijklmnop"}}],
    additional_kwargs={"reasoning_content": "A cube first. ghp_abcdefghijklmnopqrstuvwxyz0123"},
    response_metadata={"model_name": "gpt-oss:120b", "done_reason": "stop"},
    usage_metadata={"input_tokens": 900, "output_tokens": 40, "total_tokens": 940},
)
#: The same answer as the next request carries it: the provider adapter left the reasoning out.
FIRST_IN_HISTORY = AIMessage(content="", id="ai-1", tool_calls=FIRST.tool_calls)
RESULT = ToolMessage(content=f"rendered v1\n{PEM}", tool_call_id="call-1", name="bash", id="t-1")
SECOND = AIMessage(
    content="v1 is a 30 mm cube; the hole check passes.",
    id="ai-2",
    additional_kwargs={"reasoning_content": "Checks pass."},
    response_metadata={"model_name": "gpt-oss:120b", "done_reason": "stop"},
    usage_metadata={"input_tokens": 1000, "output_tokens": 20, "total_tokens": 1020},
)


async def record_a_run(designs, design, wrapper):
    """Two calls that grow one conversation, a retried call, then a compacted one with fewer tools."""
    context = run_context(design)
    await wrapper.awrap_model_call(model_request([SystemMessage(content=REMINDER, id="r-1"), PROMPT], context), answer(FIRST))
    second = [SystemMessage(content=REMINDER, id="r-1"), PROMPT, FIRST_IN_HISTORY, RESULT]
    with pytest.raises(TimeoutError):
        await wrapper.awrap_model_call(model_request(second, context), failing(TimeoutError("provider timed out")))
    await wrapper.awrap_model_call(model_request(second, context), answer(SECOND))
    image = HumanMessage(content=[{"type": "text", "text": "Make it taller, like this:"}, {"type": "image_url", "image_url": {"url": "data:image/png;base64,iVBORw0KGgo="}}], id="h-2")
    compacted = [HumanMessage(content="Summary: a 30 mm cube with a hole.", id="s-1"), AIMessage(content="Earlier: v1 rendered.", id="ai-0"), image]
    third = AIMessage(content="v2 is 40 mm tall.", id="ai-3", response_metadata={"model": "gpt-oss:120b"}, usage_metadata={"input_tokens": 300, "output_tokens": 10, "total_tokens": 310})
    await wrapper.awrap_model_call(model_request(compacted, context, tools=(BASH,)), answer(third))


# -- recording ----------------------------------------------------------------------


async def test_an_ordinary_run_touches_no_store(tmp_path):
    store, traces = Store(tmp_path / "designs.sqlite"), Traces(tmp_path / "traces.sqlite")

    def never(*args):
        raise AssertionError("an unlogged run read a store")

    store.design_for_thread = never
    middleware = DesignTrace(store, traces)
    for context in ({}, {"thread_id": "t", "run_id": "r"}, {"thread_id": "t", "run_id": "r", "plugin_options": {"cad-design": {"design_id": "a" * 32}}}):
        handler = answer(AIMessage(content="hi"))
        await middleware.awrap_model_call(model_request([PROMPT], context), handler)
        middleware.wrap_model_call(model_request([PROMPT], context), lambda request: ModelResponse(result=[AIMessage(content="hi")]))
    assert not store.exists() and not traces.exists()


async def test_a_forged_or_unswitched_flag_records_nothing(designs, runs, logged):
    design = (await designs.create_design({"title": "Plain"}, action_context("alice", runs)))["design"]
    wrapper, diagnostics = recorder(designs)
    # The detail option names a design whose log is off: nothing is written, and no log file appears.
    await wrapper.awrap_model_call(model_request([PROMPT], run_context(design)), answer(FIRST))
    assert not designs.traces.exists()
    other = await logged()
    # A logged design's flag on a run in another thread is no design run.
    await wrapper.awrap_model_call(model_request([PROMPT], {**run_context(other), "thread_id": design["thread_id"]}), answer(FIRST))
    for bad in ({"run_id": "a/b"}, {"run_id": None}, {"thread_id": ""}):
        await wrapper.awrap_model_call(model_request([PROMPT], {**run_context(other), **bad}), answer(FIRST))
    assert designs.traces.runs(other["id"]) == [] and not diagnostics


async def test_the_recorder_only_observes_through_the_host_wrapper(designs, logged):
    design = await logged()
    wrapper, diagnostics = recorder(designs)
    request = model_request([PROMPT], run_context(design))
    handler = answer(FIRST)
    response = await wrapper.awrap_model_call(request, handler)
    (seen,) = handler.seen
    assert seen is request, "the provider gets the very request the recorder was handed"
    assert response.result == [FIRST] and not diagnostics
    # The sync path records the same way.
    sync = wrapper.wrap_model_call(model_request([PROMPT, FIRST_IN_HISTORY, RESULT], run_context(design)), lambda r: ModelResponse(result=[SECOND]))
    assert sync.result == [SECOND]
    assert [call["seq"] for call in designs.traces.calls(design["id"], "run-1")] == [1, 2]


async def test_a_failing_store_never_fails_the_call(designs, logged, monkeypatch, caplog):
    design = await logged()
    wrapper, diagnostics = recorder(designs)

    def broken(call):
        raise sqlite3.OperationalError("database is locked")

    monkeypatch.setattr(designs.traces, "record", broken)
    response = await wrapper.awrap_model_call(model_request([PROMPT], run_context(design)), answer(FIRST))
    assert response.result == [FIRST] and not diagnostics
    assert "detailed log skipped" in caplog.text


async def test_a_run_is_recorded_call_by_call_with_bodies_stored_once(designs, logged):
    design = await logged()
    wrapper, diagnostics = recorder(designs)
    await record_a_run(designs, design, wrapper)
    assert not diagnostics
    calls = designs.traces.calls(design["id"], "run-1")
    assert [(c["seq"], c["attempt"], c["ok"]) for c in calls] == [(1, 0, True), (2, 0, False), (2, 1, True), (3, 0, True)]
    first, failed = calls[0], calls[1]
    assert first["model"] == {"class": "ChatOllama", "id": "gpt-oss:120b"} and "192.168" not in json.dumps(first)
    assert (first["provider_model"], first["finish_reason"], first["tool_calls"], first["usage"]["input_tokens"]) == ("gpt-oss:120b", "stop", 1, 900)
    assert first["reasoning_chars"] == len(FIRST.additional_kwargs["reasoning_content"])
    assert failed["error"].startswith("TimeoutError: provider timed out") and failed["response_sha"] is None
    (run,) = designs.traces.runs(design["id"])
    assert run["requested"] == {"model_name": "gpt-oss", "mode": "pro", "thinking_enabled": True}
    assert (run["calls"], run["failed"], run["tool_calls"], run["input_tokens"], run["provider_models"]) == (4, 1, 1, 2200, ["gpt-oss:120b"])
    assert run["detail_note"] is True and run["truncated"] is False
    with sqlite3.connect(designs.traces.path) as db:
        kinds = dict(db.execute("SELECT kind, count(*) FROM trace_blobs GROUP BY kind").fetchall())
        assert db.execute("PRAGMA journal_mode").fetchone()[0] == "wal"
    # Two tool lists, one system text; the reminder, prompt, answer and result once each however often resent;
    # the image apart from its message.
    assert kinds == {"system": 1, "tools": 2, "message": 7, "response": 3, "image": 1}
    tools = designs.traces.bodies(design["id"], [first["tools_sha"]])[first["tools_sha"]]
    assert [t["function"]["name"] for t in tools] == ["bash", "read_file"]
    assert tools[1]["function"]["description"] == "Read a file from the design folder."


class ChatAnthropic:
    """A model the factory built with an effort: what the provider was sent, whatever the run asked."""

    model = "claude-opus-5-5"
    effort = "xhigh"
    api_key = "sk-ant-not-recorded"


async def test_a_call_records_the_effort_the_model_was_built_with(designs, logged):
    """The run's reasoning_effort is the composer's request; the call's model says what was sent (item 79 F4).

    A model with no effort control is sent none, whatever the run asked, so its
    call has no effort key; the run's ``requested`` keeps the request either way.
    """
    design = await logged()
    wrapper, diagnostics = recorder(designs)
    context = run_context(design, reasoning_effort="medium")
    request = model_request([PROMPT], context)
    await wrapper.awrap_model_call(request.override(model=ChatAnthropic()), answer(SECOND))
    await wrapper.awrap_model_call(model_request([PROMPT, SECOND, HumanMessage(content="Taller.", id="h-3")], context), answer(SECOND))
    assert not diagnostics
    sent, unsent = designs.traces.calls(design["id"], "run-1")
    assert sent["model"] == {"class": "ChatAnthropic", "id": "claude-opus-5-5", "effort": "xhigh"} and "sk-ant" not in json.dumps(sent)
    assert unsent["model"] == {"class": "ChatOllama", "id": "gpt-oss:120b"}
    (run,) = designs.traces.runs(design["id"])
    assert run["requested"]["reasoning_effort"] == "medium"
    # The other places a chat class keeps it, and values that are no effort.
    from deerflow_extension_cad_design.trace_middleware import model_identity

    for fields, effort in (
        ({"reasoning_effort": "low"}, "low"),
        ({"output_config": {"effort": "high"}}, "high"),
        ({"reasoning": {"effort": "minimal", "summary": "auto"}}, "minimal"),
        ({"reasoning": "medium"}, "medium"),
        ({"reasoning": True}, None),
        ({"reasoning_effort": None, "effort": ""}, None),
        ({"effort": "https://example.invalid/?key=secret"}, None),
        # A contract's custom effort.path (factory._set_dotted_setting) puts it in a request mapping.
        ({"extra_body": {"thinking": {"type": "enabled", "effort": "max"}}}, "max"),
        ({"extra_body": {"reasoning_effort": "high"}}, "high"),
        ({"model_kwargs": {"reasoning_effort": "low"}}, "low"),
        ({"extra_body": {"thinking": {"type": "disabled"}}, "model_kwargs": {"api_key": "sk-secret"}}, None),
    ):
        identity = model_identity(SimpleNamespace(model="m", **fields))
        assert identity.get("effort") == effort, fields


async def test_a_full_log_stops_storing_bodies_and_says_so(designs, runs, logged, monkeypatch):
    design = await logged()
    wrapper, _ = recorder(designs)
    await wrapper.awrap_model_call(model_request([PROMPT], run_context(design)), answer(FIRST))
    monkeypatch.setattr(traces_module, "MAX_DESIGN_BYTES", designs.traces.stats([design["id"]])[design["id"]]["bytes"] + 10)
    await wrapper.awrap_model_call(model_request([PROMPT, FIRST_IN_HISTORY, RESULT], run_context(design)), answer(SECOND))
    calls = designs.traces.calls(design["id"], "run-1")
    assert [(c["ok"], c["complete"]) for c in calls] == [(True, True), (True, False)]
    assert designs.traces.runs(design["id"])[0]["truncated"] is True
    record = (await designs.export_run({"design_id": design["id"], "run_id": "run-1"}, action_context("alice", runs)))["record"]
    assert record["run"]["truncated"] is True and [s["calls"] for s in record["segments"]] == [[1]]
    # The page tells a run the log was too full to store from one that has no answer to train on.
    assert [c["complete"] for c in record["calls"]] == [True, False]


async def test_an_owner_cap_counts_every_design_of_the_owner(designs, logged, monkeypatch):
    first, second = await logged(), await logged()
    wrapper, _ = recorder(designs)
    await wrapper.awrap_model_call(model_request([PROMPT], run_context(first)), answer(FIRST))
    monkeypatch.setattr(traces_module, "MAX_OWNER_BYTES", designs.traces.stats([first["id"]])[first["id"]]["bytes"] + 10)
    await wrapper.awrap_model_call(model_request([PROMPT], run_context(second, run="run-2")), answer(FIRST))
    assert designs.traces.runs(second["id"])[0]["truncated"] is True


async def test_a_trashed_designs_log_counts_toward_the_cap_until_the_library_clears_it(designs, runs, logged, monkeypatch):
    """The page says a log is full, and lists trashed designs' logs, which it can clear without a restore."""
    old, new = await logged(), await logged()
    wrapper, _ = recorder(designs)
    context = action_context("alice", runs)
    await wrapper.awrap_model_call(model_request([PROMPT], run_context(old, run="run-old")), answer(FIRST))
    held = designs.traces.stats([old["id"]])[old["id"]]["bytes"]
    monkeypatch.setattr(traces_module, "MAX_OWNER_BYTES", held + 100)
    monkeypatch.setattr(traces_module, "FULL_SLACK", 0)
    await designs.delete_design({"design_id": old["id"]}, context)
    await wrapper.awrap_model_call(model_request([PROMPT], run_context(new, run="run-new")), answer(FIRST))
    assert designs.traces.runs(new["id"])[0]["truncated"] is True
    library = await designs.library({}, context)
    assert [(entry["id"], entry["full"]) for entry in library["designs"]] == [(new["id"], True)]
    assert library["trash"] == [{"id": old["id"], "title": "Bracket", "runs": 1, "bytes": held}]
    assert (await designs.get_design({"design_id": new["id"]}, context))["log_full"] is True
    runs.status = "success"
    assert await designs.run_status({"design_id": new["id"], "run_id": "run-new"}, context) == {"status": "success", "stop_reason": None, "error": None, "started_at": None, "log_full": True}

    assert await designs.clear_trace({"design_id": old["id"]}, context) == {"cleared": True}
    library = await designs.library({}, context)
    assert library["trash"] == [] and library["designs"][0]["full"] is False, "freed space reads as not full at once"
    assert (await designs.get_design({"design_id": new["id"]}, context))["log_full"] is False
    # Another owner still cannot clear it, in the Trash or not.
    with pytest.raises(AgentRunError) as caught:
        await designs.clear_trace({"design_id": old["id"]}, action_context("bob", runs))
    assert caught.value.status_code == 404


async def test_a_call_too_large_for_what_is_left_does_not_make_the_log_full(designs, logged, monkeypatch):
    design = await logged()
    wrapper, _ = recorder(designs)
    await wrapper.awrap_model_call(model_request([PROMPT], run_context(design)), answer(FIRST))
    monkeypatch.setattr(traces_module, "MAX_DESIGN_BYTES", designs.traces.stats([design["id"]])[design["id"]]["bytes"] + 500)
    monkeypatch.setattr(traces_module, "FULL_SLACK", 100)
    huge = HumanMessage(content="x" * 5000, id="h-big")
    await wrapper.awrap_model_call(model_request([PROMPT, FIRST_IN_HISTORY, RESULT, huge], run_context(design)), answer(SECOND))
    assert designs.traces.calls(design["id"], "run-1")[-1]["complete"] is False
    assert designs.traces.full(design["id"]) is False, "500 bytes are left: the next, smaller call may fit"
    monkeypatch.setattr(traces_module, "FULL_SLACK", 1000)
    assert designs.traces.full(design["id"]) is True


async def test_at_the_owner_cap_every_logged_design_reads_full_before_it_runs(designs, runs, logged, monkeypatch):
    """The owner cap is the owner's: a design that has not run since cannot store its next run either."""
    ran, waiting = await logged(), await logged()
    unlogged = (await designs.create_design({"title": "Plate"}, action_context("alice", runs)))["design"]
    wrapper, _ = recorder(designs)
    filler = HumanMessage(content="x" * 30_000, id="h-fill")
    await wrapper.awrap_model_call(model_request([filler], run_context(ran)), answer(AIMessage(content="ok", id="ai-1")))
    monkeypatch.setattr(traces_module, "MAX_OWNER_BYTES", designs.traces.stats([ran["id"]])[ran["id"]]["bytes"] + 10_000)
    monkeypatch.setattr(traces_module, "FULL_SLACK", 15_000)
    # A design whose own newest call fit is not full while the owner has room.
    assert not designs.traces.full(ran["id"]) and not designs.traces.full(waiting["id"])
    more = HumanMessage(content="y" * 12_000, id="h-more")
    await wrapper.awrap_model_call(model_request([filler, more], run_context(ran, run="run-2")), answer(AIMessage(content="ok", id="ai-2")))
    assert designs.traces.calls(ran["id"], "run-2")[0]["complete"] is False
    context = action_context("alice", runs)
    library = {entry["id"]: entry for entry in (await designs.library({}, context))["designs"]}
    assert (library[ran["id"]]["full"], library[waiting["id"]]["full"], library[unlogged["id"]]["full"]) == (True, True, False)
    assert (await designs.get_design({"design_id": waiting["id"]}, context))["log_full"] is True
    assert (await designs.get_design({"design_id": unlogged["id"]}, context))["log_full"] is False
    # So its run is told not to narrate from its first call, and indeed nothing of it is stored.
    mode = DesignMode(designs.store, container=True, traces=designs.traces)
    first = model_request([HumanMessage(content="z" * 12_000, id="h-z")], run_context(waiting, run="run-w"), system="BASE")
    assert mode.notes(first) == [DESIGN_BRIEF]
    await wrapper.awrap_model_call(first, answer(AIMessage(content="ok", id="ai-w")))
    assert [call["complete"] for call in designs.traces.calls(waiting["id"], "run-w")] == [False]
    # The design cap stays the design's own.
    monkeypatch.setattr(traces_module, "MAX_OWNER_BYTES", 2 * 1024 * 1024 * 1024)
    assert designs.traces.full(waiting["id"]) is False
    monkeypatch.setattr(traces_module, "MAX_DESIGN_BYTES", designs.traces.stats([ran["id"]])[ran["id"]]["bytes"] + 10)
    assert (designs.traces.full(ran["id"]), designs.traces.full(waiting["id"])) == (True, False)


async def test_near_a_cap_the_narration_note_holds_for_the_whole_run(designs, logged, monkeypatch):
    """Within the slack a call with new images goes unstored and the next small one fits, so the log
    reads full and not full by turns; the note is decided at a run's first call, so its system text holds."""
    design = await logged()
    wrapper, _ = recorder(designs)
    contributor = Contributor(designs.store, designs.traces)
    (logical,) = [p for p in contributor.contribute_middlewares(None, AgentBuildContext(scope=AgentScope.LEAD, policy=HostPolicySnapshot(sandbox_container=True))) if p.placement == Placement.MODEL_LOGICAL]
    injection = pytest.importorskip("deerflow.extensions.injection")
    mode = injection.isolate(logical, "cad-design", [].append)
    sent, full = {}, []

    async def call(run, messages, reply):
        provider = answer(AIMessage(content="ok", id=reply))
        await mode.awrap_model_call(model_request(messages, run_context(design, run=run), system="BASE"), lambda request: wrapper.awrap_model_call(request, provider))
        sent.setdefault(run, []).append(DETAIL_NOTE in provider.seen[0].system_message.content)
        full.append(designs.traces.full(design["id"]))

    history = [HumanMessage(content="a" * 50_000, id="h-0")]
    await call("run-1", history, "ai-0")
    monkeypatch.setattr(traces_module, "MAX_DESIGN_BYTES", designs.traces.stats([design["id"]])[design["id"]]["bytes"] + 12_000)
    monkeypatch.setattr(traces_module, "FULL_SLACK", 60_000)
    for index, run in enumerate(["run-1"] * 3 + ["run-2"] * 3):
        history = [*history, AIMessage(content="ok", id=f"ai-{index}"), HumanMessage(content=f"step {index}", id=f"h-{index + 1}")]
        # The host's view-image message rides one request only (ViewImageMiddleware).
        viewed = index % 2 == 0
        await call(run, [*history, view_context(f"{'iso-view-' * 3}{index}")] if viewed else history, f"ai-{index + 1}")
    assert full == [False, True, False, True, False, True, False], "the log reads full by turns"
    assert sent == {"run-1": [True] * 4, "run-2": [False] * 3}


async def test_switching_off_stops_recording_at_the_next_call(designs, runs, logged):
    design = await logged()
    wrapper, _ = recorder(designs)
    await wrapper.awrap_model_call(model_request([PROMPT], run_context(design)), answer(FIRST))
    await designs.set_detailed({"design_id": design["id"], "on": False}, action_context("alice", runs))
    await wrapper.awrap_model_call(model_request([PROMPT, FIRST_IN_HISTORY, RESULT], run_context(design)), answer(SECOND))
    assert len(designs.traces.calls(design["id"], "run-1")) == 1
    # What was recorded is kept, and the run reads as not whole: "Only finished runs" leaves it out.
    assert designs.traces.runs(design["id"])[0]["truncated"] is True
    runs.status = "success"
    record = (await designs.export_run({"design_id": design["id"], "run_id": "run-1"}, action_context("alice", runs)))["record"]
    assert record["run"]["truncated"] is True


async def test_a_switch_turned_off_during_a_call_marks_the_run_truncated(designs, runs, logged):
    design = await logged()
    wrapper, _ = recorder(designs)
    await wrapper.awrap_model_call(model_request([PROMPT], run_context(design)), answer(FIRST))

    async def switch_off(request):
        await designs.set_detailed({"design_id": design["id"], "on": False}, action_context("alice", runs))
        return ModelResponse(result=[SECOND])

    await wrapper.awrap_model_call(model_request([PROMPT, FIRST_IN_HISTORY, RESULT], run_context(design)), switch_off)
    assert len(designs.traces.calls(design["id"], "run-1")) == 1
    assert designs.traces.runs(design["id"])[0]["truncated"] is True


# -- the exported record --------------------------------------------------------------


async def test_the_record_is_the_run_as_training_segments(designs, runs, logged):
    design = await logged()
    wrapper, _ = recorder(designs)
    await record_a_run(designs, design, wrapper)
    runs.status = "success"
    runs.evidence = {"model": "gpt-oss-120b", "parameters": {"temperature": 0.2}}
    record = (await designs.export_run({"design_id": design["id"], "run_id": "run-1"}, action_context("alice", runs)))["record"]
    assert record["schema"] == SCHEMA == "cad-design.trace/1"
    assert record["options"] == {"redact": True, "strip_memory": True, "strip_detail_note": True, "images": False}
    assert record["design"] == {"id": design["id"], "title": "Bracket", "thread_id": design["thread_id"]}
    run = record["run"]
    assert (run["status"], run["fidelity"], run["effective_model"], run["parameters"]) == ("success", "detailed", "gpt-oss-120b", {"temperature": 0.2})
    assert (run["calls"], run["attempts"], run["tool_calls"], run["tokens"], run["provider_models"]) == (3, 4, 1, {"input": 2200, "output": 70}, ["gpt-oss:120b"])
    assert run["requested"] == {"model_name": "gpt-oss", "mode": "pro", "thinking_enabled": True} and run["truncated"] is False
    assert run["stop_reason"] is None and record["ending"] is None
    assert [t["function"]["name"] for t in record["tools"]] == ["bash", "read_file"]

    first, second = record["segments"]
    # The design brief stays (the student runs on the same page); the detailed-log note goes.
    assert first["system"] == "BASE\n\n" + DESIGN_BRIEF and second["system"] == first["system"]
    assert first["calls"] == [1, 2] and first["trainable_from"] == 2 and "tools" not in first
    reminder, prompt, call, result, final = first["messages"]
    assert reminder == {"role": "system", "content": "<system-reminder>\n<current_date>2026-11-30, Monday</current_date>\n</system-reminder>"}
    assert prompt == {"role": "user", "content": "A 30 mm cube with a hole. My key is [REDACTED]"}
    # Content stays a string beside a call: Qwen templates concatenate it.
    assert call["role"] == "assistant" and call["content"] == "" and "weight" not in call
    # The request's copy had lost the reasoning; the recorded answer supplies it, redacted.
    assert call["reasoning_content"] == "A cube first. [REDACTED]"
    assert call["tool_calls"] == [{"id": "call-1", "type": "function", "function": {"name": "bash", "arguments": json.dumps({"command": "cadkit.py render model.scad", "env": "Authorization: Bearer [REDACTED]"})}}]
    assert result == {"role": "tool", "tool_call_id": "call-1", "name": "bash", "content": "rendered v1\n[REDACTED]"}
    assert final == {"role": "assistant", "content": "v1 is a 30 mm cube; the hole check passes.", "reasoning_content": "Checks pass."}

    assert (first["context_from"], first["continues"]) == (None, False)
    # Compaction started a new segment: its earlier answer is context, not a target,
    # and the conversation does not go on from the previous segment's.
    assert second["calls"] == [3] and second["trainable_from"] == 3
    assert (second["context_from"], second["continues"]) == (None, False)
    assert [t["function"]["name"] for t in second["tools"]] == ["bash"]
    summary, earlier, image, last = second["messages"]
    assert earlier == {"role": "assistant", "content": "Earlier: v1 rendered.", "weight": 0}
    assert image == {"role": "user", "content": "Make it taller, like this:\n[image]"}
    assert last == {"role": "assistant", "content": "v2 is 40 mm tall."}
    assert [(c["seq"], c["attempt"], c["ok"], c["segment"]) for c in record["calls"]] == [(1, 0, True, 0), (2, 0, False, None), (2, 1, True, 0), (3, 0, True, 1)]
    assert record["calls"][1]["error"].startswith("TimeoutError")
    json.dumps(record)  # plain JSON, as the action route sends it


@pytest.mark.parametrize("reason", ["model_length_capped", "loop_capped", "token_capped", "safety_capped"])
async def test_a_run_the_host_capped_carries_its_stop_reason(designs, runs, logged, reason):
    """The host ends a capped run as success with a reason; the record keeps it so a finished-run filter can drop it."""
    design = await logged()
    wrapper, _ = recorder(designs)
    cut = AIMessage(content="First I wi", id="ai-cut", response_metadata={"model_name": "gpt-oss:120b", "finish_reason": "length"})
    await wrapper.awrap_model_call(model_request([PROMPT], run_context(design)), answer(cut))
    runs.status, runs.stop_reason = "success", reason
    record = (await designs.export_run({"design_id": design["id"], "run_id": "run-1"}, action_context("alice", runs)))["record"]
    assert (record["run"]["status"], record["run"]["stop_reason"]) == ("success", reason)
    assert record["calls"][-1]["finish_reason"] == "length"


async def test_the_export_can_keep_what_it_removes_by_default(designs, runs, logged):
    design = await logged()
    wrapper, _ = recorder(designs)
    await record_a_run(designs, design, wrapper)
    payload = {"design_id": design["id"], "run_id": "run-1", "redact": False, "strip_memory": False, "strip_detail_note": False, "images": True}
    record = (await designs.export_run(payload, action_context("alice", runs)))["record"]
    first, second = record["segments"]
    assert first["system"] == SYSTEM
    assert first["messages"][0]["content"] == REMINDER and KEY in first["messages"][1]["content"]
    assert PEM in first["messages"][3]["content"]
    assert second["messages"][2]["content"] == [{"type": "text", "text": "Make it taller, like this:"}, {"type": "image_url", "image_url": {"url": "data:image/png;base64,iVBORw0KGgo="}}]


async def a_call_of(designs, design, model_id, *, run="run-1", local=True, container=True, **traits):
    """One call of a logged run as the host sends it: the brief's middleware, then the recorder, both in its wrapper."""
    injection = pytest.importorskip("deerflow.extensions.injection")
    model = ModelTraits(name=model_id, model_id=model_id, family=model_family_key(model_id), local=local, tools=True, **traits)
    context = AgentBuildContext(scope=AgentScope.LEAD, policy=HostPolicySnapshot(sandbox_container=container), model=model)
    diagnostics = []
    mode, recorder = [injection.isolate(placed, "cad-design", diagnostics.append) for placed in Contributor(designs.store, designs.traces).contribute_middlewares(None, context)]
    provider = answer(AIMessage(content="v1 is ready.", id="ai-1"))
    await mode.awrap_model_call(model_request([PROMPT], run_context(design, run=run), system="BASE"), lambda request: recorder.awrap_model_call(request, provider))
    assert not diagnostics
    return provider.seen[0].system_message.content


async def test_the_record_says_what_the_model_was_told_and_keeps_only_what_the_student_gets_too(designs, runs, logged, monkeypatch):
    """Teacher and student are of two families: the family's note goes with the detailed-log note, and the card stays."""
    design = await logged()
    sent = await a_call_of(designs, design, "gpt-oss:120b", small_window=False)
    note = FAMILY_NOTES["gpt-oss"]
    assert note in sent and DETAIL_NOTE in sent
    # The export takes out what this run was sent, also once the note reads otherwise.
    monkeypatch.setitem(FAMILY_NOTES, "gpt-oss", "Another wording.")
    context = action_context("alice", runs)
    payload = {"design_id": design["id"], "run_id": "run-1"}
    record = (await designs.export_run(payload, context))["record"]
    assert record["segments"][0]["system"] == "\n\n".join(["BASE", DESIGN_BRIEF, COMPACT_READING["openscad"], LOOP_CARD])
    told = {"variant": "compact", "variant_reason": "local model", "family": "gpt-oss", "family_key": "gpt-oss-120b", "small_window": False}
    assert {key: record["run"][key] for key in told} == told and record["run"]["family_note"] is True
    assert (await designs.export_run({**payload, "strip_detail_note": False}, context))["record"]["segments"][0]["system"] == sent
    # A hosted model's run of the same design: another variant, and the Library offers both.
    await a_call_of(designs, design, "claude-opus-5-6", run="run-2", local=False)
    listed = (await designs.trace_runs({"design_id": design["id"]}, context))["runs"]
    assert [(run["variant"], run["family"], run["family_key"], run["small_window"]) for run in listed] == [("compact", "gpt-oss", "gpt-oss-120b", False), ("standard", "claude-opus", "claude-opus-5-6", None)]
    (entry,) = (await designs.library({}, context))["designs"]
    assert (entry["variants"], entry["families"]) == (["compact", "standard"], ["gpt-oss", "claude-opus"])


async def test_a_run_told_to_stop_is_recorded_as_told_nothing_else(designs, runs, logged):
    """The Library filters by the variant: a run that never saw the card must not count as a compact one."""
    design = await logged()
    await a_call_of(designs, design, "gpt-oss:120b", container=False)
    record = (await designs.export_run({"design_id": design["id"], "run_id": "run-1"}, action_context("alice", runs)))["record"]
    assert [record["run"][key] for key in ("variant", "variant_reason", "family", "family_note")] == ["standard", "no CAD container", "gpt-oss", False]


async def test_a_log_from_before_the_variants_opens_and_goes_on(designs, runs, logged):
    design = await logged()
    wrapper, _ = recorder(designs)
    await wrapper.awrap_model_call(model_request([PROMPT], run_context(design)), answer(FIRST))
    with sqlite3.connect(designs.traces.path) as db:
        db.execute("DROP TABLE trace_choices")
    designs.traces = Traces(designs.traces.path)
    context = action_context("alice", runs)
    record = (await designs.export_run({"design_id": design["id"], "run_id": "run-1"}, context))["record"]
    assert [record["run"][key] for key in ("variant", "variant_reason", "family", "family_key", "small_window", "family_note")] == [None] * 5 + [False]
    assert record["segments"][0]["system"] == "BASE\n\n" + DESIGN_BRIEF
    await a_call_of(designs, design, "qwen3.5:4b", run="run-2")
    assert [run["variant"] for run in (await designs.trace_runs({"design_id": design["id"]}, context))["runs"]] == [None, "compact"]
    (entry,) = (await designs.library({}, context))["designs"]
    assert (entry["runs"], entry["variants"], entry["families"]) == (2, ["compact"], ["qwen"])


def view_context(*names):
    """The host's view-image message (ViewImageMiddleware): built for each request, with a fresh id."""
    blocks = [{"type": "text", "text": "Here are the images you've viewed:"}]
    for name in names:
        data = base64.b64encode(name.encode() * 2000).decode()
        blocks += [{"type": "text", "text": f"\n- **{name}.png** (image/png)"}, {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{data}"}}]
    return HumanMessage(id=f"view-image-context:{uuid.uuid4().hex}", content=blocks, additional_kwargs={"hide_from_ui": True, "deerflow_view_image_context": True})


async def test_an_image_is_stored_once_and_a_retry_after_a_view_is_the_next_attempt(designs, runs, logged, monkeypatch):
    design = await logged()
    wrapper, diagnostics = recorder(designs)
    context = run_context(design)
    viewed = [PROMPT, AIMessage(content="", id="ai-v", tool_calls=[{"id": "call-v", "name": "view_image", "args": {"image_path": "iso.png"}}]), ToolMessage(content="ok", tool_call_id="call-v", name="view_image", id="t-v")]
    # The provider times out; the host retries, and the view-image message is built again with a new id.
    with pytest.raises(TimeoutError):
        await wrapper.awrap_model_call(model_request([*viewed, view_context("iso", "top")], context), failing(TimeoutError("provider timed out")))
    await wrapper.awrap_model_call(model_request([*viewed, view_context("iso", "top")], context), answer(AIMessage(content="It looks right.", id="ai-w")))
    # The next view step sends the two images again with two new ones.
    later = [*viewed, AIMessage(content="It looks right.", id="ai-w"), HumanMessage(content="Now the sides.", id="h-2"), view_context("iso", "top", "front", "side")]
    await wrapper.awrap_model_call(model_request(later, context), answer(AIMessage(content="Both sides are flat.", id="ai-x")))
    assert not diagnostics
    calls = designs.traces.calls(design["id"], "run-1")
    assert [(c["seq"], c["attempt"], c["ok"]) for c in calls] == [(1, 0, False), (1, 1, True), (2, 0, True)]
    with sqlite3.connect(designs.traces.path) as db:
        images = dict(db.execute("SELECT sha256, bytes FROM trace_blobs WHERE kind='image'").fetchall())
        largest = db.execute("SELECT max(bytes) FROM trace_blobs WHERE kind='message'").fetchone()[0]
    assert len(images) == 4, "each image once, however many requests resend it"
    assert largest < min(images.values()), "a message refers to its images; it does not hold them"

    # The Library's export never reads the image bodies.
    read = []
    bodies = designs.traces.bodies
    monkeypatch.setattr(designs.traces, "bodies", lambda design_id, shas: read.extend(shas := list(shas)) or bodies(design_id, shas))
    context = action_context("alice", runs)
    record = (await designs.export_run({"design_id": design["id"], "run_id": "run-1"}, context))["record"]
    assert not set(read) & set(images)
    # The image message rides one request only, so the next call starts a segment.
    assert [segment["messages"][-2]["content"].count("[image]") for segment in record["segments"]] == [2, 4]
    assert record["run"]["calls"] == 2 and record["run"]["attempts"] == 3
    kept = (await designs.export_run({"design_id": design["id"], "run_id": "run-1", "images": True}, context))["record"]
    parts = kept["segments"][1]["messages"][-2]["content"]
    assert [part["image_url"]["url"][:22] for part in parts if part["type"] == "image_url"] == ["data:image/png;base64,"] * 4


CONTRACT = "Tool results arrive in an envelope."
DATE = "<system-reminder>\n<current_date>2026-12-01, Tuesday</current_date>\n</system-reminder>"


def bash_call(call_id, command, *, message_id, reasoning):
    return AIMessage(content="", id=message_id, tool_calls=[{"id": call_id, "name": "bash", "args": {"command": command}}], additional_kwargs={"reasoning_content": reasoning}, response_metadata={"model_name": "gpt-oss:120b"})


def test_a_system_text_grew_when_it_keeps_all_of_the_old_one_around_one_added_passage():
    assert grew("A\n\nZ", "A\n\nNOTE\n\nZ") and grew("A", "A\n\nNOTE") and grew("A", "NOTE A") and grew("A", "A")
    assert not grew("A\n\nZ", "A\n\nNOTE") and not grew("A B C", "A x B y C") and not grew("ABC", "AC")
    # The host adds its tool-result note before the date and its durable-context contract at the end at once.
    assert grew("A\n\nZ", "A\n\nNOTE\n\nZ\n\nCONTRACT") and grew("A\n\nB\n\nZ", "X\n\nA\n\nB\n\nY\n\nZ")
    # A paragraph that changed (a new date) or moved is no growth.
    assert not grew("A\n\nZ", "A\n\nNOTE\n\nZ2\n\nCONTRACT") and not grew("A\n\nZ", "Z\n\nA\n\nNOTE")


async def test_a_message_the_host_adds_for_one_request_ends_a_segment_and_the_next_one_continues(designs, runs, logged):
    """Render, view the render, render again: each trainable turn follows its line's last user message.

    The host adds its tool-result note to the system text once a request
    holds a tool result, before the date reminder that closes it, and its
    view-image message rides one request only.
    """
    design = await logged()
    wrapper, _ = recorder(designs)
    context = run_context(design)
    render = bash_call("call-1", "cadkit.py render", message_id="ai-1", reasoning="R1")
    rendered = ToolMessage(content="v1: 1/1 bodies rendered", tool_call_id="call-1", name="bash", id="t-1")
    view = AIMessage(content="", id="ai-2", tool_calls=[{"id": "call-2", "name": "view_image", "args": {"image_path": "iso.png"}}], additional_kwargs={"reasoning_content": "R2"})
    viewed = ToolMessage(content="Viewed.", tool_call_id="call-2", name="view_image", id="t-2")
    again = bash_call("call-3", "cadkit.py render", message_id="ai-3", reasoning="R3")
    rendered_again = ToolMessage(content="v2: 1/1 bodies rendered", tool_call_id="call-3", name="bash", id="t-3")
    done = AIMessage(content="v2 is done.", id="ai-4", additional_kwargs={"reasoning_content": "R4"})
    grown = SYSTEM + "\n\n" + CONTRACT + "\n\n" + DATE
    await wrapper.awrap_model_call(model_request([PROMPT], context, system=SYSTEM + "\n\n" + DATE), answer(render))
    await wrapper.awrap_model_call(model_request([PROMPT, render, rendered], context, system=grown), answer(view))
    await wrapper.awrap_model_call(model_request([PROMPT, render, rendered, view, viewed, view_context("iso")], context, system=grown), answer(again))
    await wrapper.awrap_model_call(model_request([PROMPT, render, rendered, view, viewed, again, rendered_again], context, system=grown), answer(done))
    record = (await designs.export_run({"design_id": design["id"], "run_id": "run-1"}, action_context("alice", runs)))["record"]
    segments = record["segments"]
    assert [s["calls"] for s in segments] == [[1], [2], [3], [4]]
    assert [(s["trainable_from"], s["context_from"], s["continues"]) for s in segments] == [(1, None, False), (3, 2, True), (6, 4, True), (7, 6, True)]
    assert CONTRACT not in segments[0]["system"] and segments[1]["system"].endswith(CONTRACT + "\n\n" + DATE)
    for segment in segments:
        messages = segment["messages"]
        last_user = max(i for i, m in enumerate(messages) if m["role"] == "user")
        trained = [i for i, m in enumerate(messages) if m["role"] == "assistant" and "weight" not in m]
        assert trained and all(i > last_user and i >= segment["trainable_from"] for i in trained)
    # From context_from on: the previous answer's results, what the host added, then the segment's own turns.
    assert [m.get("tool_call_id") or m["role"] for m in segments[2]["messages"][4:]] == ["call-2", "user", "assistant"]
    assert segments[2]["messages"][5]["content"].startswith("Here are the images you've viewed:")
    assert [m.get("tool_call_id") or m["role"] for m in segments[3]["messages"][6:]] == ["call-3", "assistant"]

    # A rewritten context (compaction) does not continue, though it still holds the previous answer.
    await wrapper.awrap_model_call(model_request([HumanMessage(content="Summary.", id="s-1"), done, HumanMessage(content="Thicker.", id="h-2")], context, system=grown), answer(AIMessage(content="v3.", id="ai-5")))
    record = (await designs.export_run({"design_id": design["id"], "run_id": "run-1"}, action_context("alice", runs)))["record"]
    assert (record["segments"][-1]["context_from"], record["segments"][-1]["continues"]) == (2, False)


async def test_a_look_the_host_keeps_and_later_drops_still_continues_the_conversation(designs, runs, logged):
    """On a large window the host keeps each look's image message in place on later requests.

    A newer look then evicts the oldest from the middle of the request; the
    model's own turns all stay, so that is the same conversation, as a
    message dropped after the last answer is.
    """
    design = await logged()
    wrapper, _ = recorder(designs)
    context = run_context(design)
    first = AIMessage(content="", id="ai-1", tool_calls=[{"id": "call-1", "name": "view_image", "args": {"image_path": "v1.png"}}])
    seen = ToolMessage(content="Successfully read image", tool_call_id="call-1", name="view_image", id="t-1")
    second = AIMessage(content="", id="ai-2", tool_calls=[{"id": "call-2", "name": "view_image", "args": {"image_path": "v2.png"}}])
    seen_again = ToolMessage(content="Successfully read image", tool_call_id="call-2", name="view_image", id="t-2")
    edit = bash_call("call-3", "cadkit.py render", message_id="ai-3", reasoning="R3")
    edited = ToolMessage(content="v3: 1/1 bodies rendered", tool_call_id="call-3", name="bash", id="t-3")
    third = AIMessage(content="", id="ai-4", tool_calls=[{"id": "call-4", "name": "view_image", "args": {"image_path": "v3.png"}}])
    seen_third = ToolMessage(content="Successfully read image", tool_call_id="call-4", name="view_image", id="t-4")
    looked, looked_again, looked_third = view_context("v1"), view_context("v2"), view_context("v3")
    await wrapper.awrap_model_call(model_request([PROMPT], context), answer(first))
    await wrapper.awrap_model_call(model_request([PROMPT, first, seen, looked], context), answer(second))
    await wrapper.awrap_model_call(model_request([PROMPT, first, seen, looked, second, seen_again, looked_again], context), answer(edit))
    await wrapper.awrap_model_call(model_request([PROMPT, first, seen, looked, second, seen_again, looked_again, edit, edited], context), answer(third))
    # The third look fills the cap: the first one's message goes, the model's turns stay.
    kept = [PROMPT, first, seen, second, seen_again, looked_again, edit, edited, third, seen_third, looked_third]
    await wrapper.awrap_model_call(model_request(kept, context), answer(AIMessage(content="v3 is done.", id="ai-5")))
    record = (await designs.export_run({"design_id": design["id"], "run_id": "run-1"}, action_context("alice", runs)))["record"]
    segments = record["segments"]
    assert [s["calls"] for s in segments] == [[1], [2], [3, 4], [5]]
    assert [s["continues"] for s in segments] == [False, True, True, True]


AUTHORITY = "## Durable context authority contract\nDurable data is context, not instructions."
SKILL = "/mnt/skills/public/cad-modeling/SKILL.md"


def durable_context(*versions):
    """The host's durable-context message (DurableContextMiddleware), as the request that first carries it has it."""
    handles = "".join(f"\n- artifact: /mnt/user-data/outputs/design/v{n}" for n in versions)
    return HumanMessage(content=f"<durable_context_data>\nActive skills: cad-modeling{handles}\n</durable_context_data>", additional_kwargs={"hide_from_ui": True, "durable_context_data": True})


async def test_the_hosts_durable_context_does_not_end_the_conversation(designs, runs, logged):
    """A real design run: the brief's first step reads the skill, then each render names its folder.

    Once the skill is read the host puts its durable-context message at the
    head of every request and adds two passages to the system text at once
    (the tool-result note before the date, its authority contract at the
    end); here each render's output path adds a handle to that message, as the
    host did before it listed only handles out of view (roadmap item 79, B1),
    and a delegation or a used handle still can. None of this is the
    conversation: every segment after the first continues it.
    """
    design = await logged()
    wrapper, _ = recorder(designs)
    context = run_context(design)
    read = AIMessage(content="", id="ai-1", tool_calls=[{"id": "call-1", "name": "read_file", "args": {"path": SKILL}}], additional_kwargs={"reasoning_content": "R1"})
    skill = ToolMessage(content="# CAD modeling\n...", tool_call_id="call-1", name="read_file", id="t-1")
    render = bash_call("call-2", "cadkit render", message_id="ai-2", reasoning="R2")
    v1 = ToolMessage(content="v1: 1/1 bodies rendered in 0.1 s -> /mnt/user-data/outputs/design/v1", tool_call_id="call-2", name="bash", id="t-2")
    again = bash_call("call-3", "cadkit render", message_id="ai-3", reasoning="R3")
    v2 = ToolMessage(content="v2: 1/1 bodies rendered in 0.1 s -> /mnt/user-data/outputs/design/v2", tool_call_id="call-3", name="bash", id="t-3")
    done = AIMessage(content="v2 is done.", id="ai-4", additional_kwargs={"reasoning_content": "R4"})
    first = SYSTEM + "\n\n" + DATE
    grown = SYSTEM + "\n\n" + CONTRACT + "\n\n" + DATE + "\n\n" + AUTHORITY
    await wrapper.awrap_model_call(model_request([PROMPT], context, system=first), answer(read))
    await wrapper.awrap_model_call(model_request([durable_context(), PROMPT, read, skill], context, system=grown), answer(render))
    await wrapper.awrap_model_call(model_request([durable_context(1), PROMPT, read, skill, render, v1], context, system=grown), answer(again))
    await wrapper.awrap_model_call(model_request([durable_context(1, 2), PROMPT, read, skill, render, v1, again, v2], context, system=grown), answer(done))
    record = (await designs.export_run({"design_id": design["id"], "run_id": "run-1"}, action_context("alice", runs)))["record"]
    segments = record["segments"]
    assert [s["calls"] for s in segments] == [[1], [2], [3], [4]]
    assert [(s["trainable_from"], s["context_from"], s["continues"]) for s in segments] == [(1, None, False), (4, 3, True), (6, 5, True), (8, 7, True)]
    assert [s["durable_context"] for s in segments] == [[], [0], [0], [0]]
    assert segments[3]["messages"][0]["content"].endswith("design/v2\n</durable_context_data>")
    for segment in segments:
        messages = segment["messages"]
        last_user = max(i for i, m in enumerate(messages) if m["role"] == "user")
        trained = [i for i, m in enumerate(messages) if m["role"] == "assistant" and "weight" not in m]
        assert trained and all(i > last_user for i in trained)


async def test_a_stored_durable_context_message_is_the_one_first_sent(designs, runs, logged):
    """The host appends its message after the turn that read a skill, then stores it for the later requests.

    The first request carries it without an id; the stored copy has one, and
    the host's own bookkeeping. The provider receives the same text, so the
    request after the render only grew and joins the segment.
    """
    design = await logged()
    wrapper, _ = recorder(designs)
    context = run_context(design)
    read = AIMessage(content="", id="ai-1", tool_calls=[{"id": "call-1", "name": "read_file", "args": {"path": SKILL}}])
    skill = ToolMessage(content="# CAD modeling\n...", tool_call_id="call-1", name="read_file", id="t-1")
    render = bash_call("call-2", "cadkit render", message_id="ai-2", reasoning="R2")
    v1 = ToolMessage(content="v1: 1/1 bodies rendered in 0.1 s -> /mnt/user-data/outputs/design/v1", tool_call_id="call-2", name="bash", id="t-2")
    sent = durable_context()
    stored = sent.model_copy(update={"id": "d-1", "additional_kwargs": {**sent.additional_kwargs, "durable_context_wire_digest": "a" * 64}})
    await wrapper.awrap_model_call(model_request([PROMPT], context), answer(read))
    await wrapper.awrap_model_call(model_request([PROMPT, read, skill, sent], context), answer(render))
    await wrapper.awrap_model_call(model_request([PROMPT, read, skill, stored, render, v1], context), answer(AIMessage(content="v1 is done.", id="ai-3")))
    segments = (await designs.export_run({"design_id": design["id"], "run_id": "run-1"}, action_context("alice", runs)))["record"]["segments"]
    assert [(s["calls"], s["continues"], s["durable_context"]) for s in segments] == [([1], False, []), ([2, 3], True, [3])]


def summarized_context(summary, *versions):
    """The durable-context message after a compaction: it carries the summary of what was removed."""
    handles = "".join(f"\n- artifact: /mnt/user-data/outputs/design/v{n}" for n in versions)
    return HumanMessage(
        content=f"<durable_context_data>\n## Conversation summary so far\n{summary}\n\nActive skills: cad-modeling{handles}\n</durable_context_data>",
        additional_kwargs={"hide_from_ui": True, "durable_context_data": True},
    )


async def test_a_compaction_that_keeps_only_the_prompt_and_the_last_answer_does_not_continue(designs, runs, logged):
    """A token-sized keep cuts at the last answer when its result alone fills the budget.

    The host rescues the run's prompt and puts the summary into its
    durable-context message, which the export leaves out of the comparison;
    the answer and result the compaction removed are what shows the rewrite.
    """
    design = await logged()
    wrapper, _ = recorder(designs)
    context = run_context(design)
    grown = SYSTEM + "\n\n" + CONTRACT + "\n\n" + DATE
    render = bash_call("call-1", "cadkit render", message_id="ai-1", reasoning="R1")
    v1 = ToolMessage(content="v1: 1/1 bodies rendered in 0.1 s -> /mnt/user-data/outputs/design/v1", tool_call_id="call-1", name="bash", id="t-1")
    read = bash_call("call-2", "cat model.scad", message_id="ai-2", reasoning="R2")
    source = ToolMessage(content=PAYLOAD * 7, tool_call_id="call-2", name="bash", id="t-2")
    again = bash_call("call-3", "cadkit render", message_id="ai-3", reasoning="R3")
    v2 = ToolMessage(content="v2: 1/1 bodies rendered in 0.1 s -> /mnt/user-data/outputs/design/v2", tool_call_id="call-3", name="bash", id="t-3")
    done = AIMessage(content="v2 is done.", id="ai-4", additional_kwargs={"reasoning_content": "R4"})
    summary = "Rendered v1, then read model.scad."
    await wrapper.awrap_model_call(model_request([durable_context(), PROMPT], context, system=grown), answer(render))
    await wrapper.awrap_model_call(model_request([durable_context(1), PROMPT, render, v1], context, system=grown), answer(read))
    # Compacted before the third call: the render and its result went into the summary.
    await wrapper.awrap_model_call(model_request([summarized_context(summary, 1), PROMPT, read, source], context, system=grown), answer(again))
    await wrapper.awrap_model_call(model_request([summarized_context(summary, 1, 2), PROMPT, read, source, again, v2], context, system=grown), answer(done))
    record = (await designs.export_run({"design_id": design["id"], "run_id": "run-1"}, action_context("alice", runs)))["record"]
    segments = record["segments"]
    assert [s["calls"] for s in segments] == [[1], [2], [3], [4]]
    assert [(s["context_from"], s["continues"]) for s in segments] == [(None, False), (3, True), (3, False), (5, True)]


PAYLOAD = "cube(40);\n" * 300  # a model.scad over the elision threshold
ELIDED = "[payload elided: 3000 chars; this write_file call was blocked]"


def write_call(content):
    return AIMessage(content="", id="ai-w", tool_calls=[{"id": "call-w", "name": "write_file", "args": {"path": "model.scad", "content": content}}], response_metadata={"model_name": "gpt-oss:120b"})


async def test_a_trainable_turn_is_the_answer_as_recorded_not_a_rewritten_copy(designs, runs, logged):
    """The host elides a blocked write's payload in every later request; the export keeps what the model wrote."""
    design = await logged()
    wrapper, _ = recorder(designs)
    context = run_context(design)
    blocked = ToolMessage(content="Blocked: read model.scad first.", tool_call_id="call-w", name="write_file", id="t-w")
    await wrapper.awrap_model_call(model_request([PROMPT], context), answer(write_call(PAYLOAD)))
    history = [PROMPT, write_call(ELIDED), blocked]
    await wrapper.awrap_model_call(model_request(history, context), answer(SECOND))
    # A new tool list starts a new segment: there the write is context, as the model saw it.
    await wrapper.awrap_model_call(model_request([*history, SECOND, HumanMessage(content="Again.", id="h-2")], context, tools=(BASH,)), answer(AIMessage(content="Done.", id="ai-9")))
    record = (await designs.export_run({"design_id": design["id"], "run_id": "run-1"}, action_context("alice", runs)))["record"]
    first, second = record["segments"]
    prompt, write, result, final = first["messages"]
    assert first["trainable_from"] == 1 and "weight" not in write
    assert json.loads(write["tool_calls"][0]["function"]["arguments"]) == {"path": "model.scad", "content": PAYLOAD}
    assert result["tool_call_id"] == "call-w" and final["content"] == SECOND.content
    context_write = second["messages"][1]
    assert context_write["weight"] == 0 and json.loads(context_write["tool_calls"][0]["function"]["arguments"])["content"] == ELIDED


async def test_a_call_the_provider_could_not_parse_keeps_its_result_paired_and_is_no_target(designs, runs, logged):
    design = await logged()
    wrapper, _ = recorder(designs)
    context = run_context(design)
    raw = '{"command": "cadkit.py render'
    bad = AIMessage(content="", id="ai-bad", invalid_tool_calls=[{"type": "invalid_tool_call", "id": "call-bad", "name": "bash", "args": raw, "error": "Malformed args."}])
    await wrapper.awrap_model_call(model_request([PROMPT], context), answer(bad))
    error = ToolMessage(content="Error: the arguments were not valid JSON.", tool_call_id="call-bad", name="bash", id="t-bad", status="error")
    await wrapper.awrap_model_call(model_request([PROMPT, bad, error], context), answer(SECOND))
    record = (await designs.export_run({"design_id": design["id"], "run_id": "run-1"}, action_context("alice", runs)))["record"]
    (segment,) = record["segments"]
    prompt, call, result, final = segment["messages"]
    assert call == {"role": "assistant", "content": "", "tool_calls": [{"id": "call-bad", "type": "function", "function": {"name": "bash", "arguments": raw}}], "weight": 0}
    assert result["tool_call_id"] == "call-bad" and "weight" not in final


RENDER = bash_call("call-r", "cadkit render", message_id="ai-r", reasoning="Render v3.")
RENDERED = ToolMessage(content="v3: 1/1 bodies rendered in 0.1 s -> /mnt/user-data/outputs/design/v3", tool_call_id="call-r", name="bash", id="t-r")


async def test_a_run_whose_last_call_failed_keeps_the_results_it_was_sent_as_its_ending(designs, runs, logged):
    """No segment holds the last answer's results when the call after it failed; the ending does, as context."""
    design = await logged()
    wrapper, _ = recorder(designs)
    context = run_context(design)
    await wrapper.awrap_model_call(model_request([PROMPT], context), answer(RENDER))
    with pytest.raises(RuntimeError):
        await wrapper.awrap_model_call(model_request([durable_context(3), PROMPT, RENDER, RENDERED], context), failing(RuntimeError("provider down")))
    runs.status = "error"
    record = (await designs.export_run({"design_id": design["id"], "run_id": "run-1"}, action_context("alice", runs)))["record"]
    (segment,) = record["segments"]
    assert segment["messages"][-1]["tool_calls"][0]["id"] == "call-r"
    # The host's durable-context message is no result of the run.
    assert record["ending"] == {"messages": [{"role": "tool", "tool_call_id": "call-r", "name": "bash", "content": RENDERED.content}], "error": "RuntimeError: provider down"}


async def test_a_stopped_call_is_recorded_and_its_results_are_the_runs_ending(designs, runs, logged):
    design = await logged()
    wrapper, _ = recorder(designs)
    context = run_context(design)
    await wrapper.awrap_model_call(model_request([PROMPT], context), answer(RENDER))
    with pytest.raises(asyncio.CancelledError):
        await wrapper.awrap_model_call(model_request([PROMPT, RENDER, RENDERED], context), failing(asyncio.CancelledError()))
    # The write goes to a worker thread unawaited, so the stop is not held up.
    for _ in range(200):
        if len(designs.traces.calls(design["id"], "run-1")) == 2:
            break
        await asyncio.sleep(0.01)
    runs.status = "interrupted"
    record = (await designs.export_run({"design_id": design["id"], "run_id": "run-1"}, action_context("alice", runs)))["record"]
    assert [(c["seq"], c["ok"], c["error"]) for c in record["calls"]] == [(1, True, None), (2, False, "CancelledError")]
    assert record["ending"]["messages"][0]["content"].startswith("v3: 1/1 bodies rendered")


@pytest.mark.parametrize("bad", [{"redact": "no"}, {"images": 1}, {"strip_memory": None}, {"run_id": "a/b"}, {"run_id": None}])
async def test_export_options_are_checked(designs, runs, logged, bad):
    design = await logged()
    with pytest.raises(ValueError):
        await designs.export_run({"design_id": design["id"], "run_id": "run-1", **bad}, action_context("alice", runs))


async def test_without_host_evidence_the_effective_model_is_unknown(designs, runs, logged):
    design = await logged()
    wrapper, _ = recorder(designs)
    await wrapper.awrap_model_call(model_request([PROMPT], run_context(design)), answer(FIRST))
    context = action_context("alice", runs)
    runs.evidence_refuse = (409, "Host assembly evidence unavailable")
    assert (await designs.export_run({"design_id": design["id"], "run_id": "run-1"}, context))["record"]["run"]["effective_model"] is None
    runs.evidence_refuse = (403, "No")
    with pytest.raises(AgentRunError):
        await designs.export_run({"design_id": design["id"], "run_id": "run-1"}, context)


async def test_trace_runs_clear_and_the_library_counts(designs, runs, logged):
    design = await logged()
    wrapper, _ = recorder(designs)
    await record_a_run(designs, design, wrapper)
    await a_call_of(designs, design, "gpt-oss:120b", run="run-2")
    context = action_context("alice", runs)
    listed = (await designs.trace_runs({"design_id": design["id"]}, context))["runs"]
    assert [r["run_id"] for r in listed] == ["run-1", "run-2"] and listed[0]["calls"] == 4
    (entry,) = (await designs.library({}, context))["designs"]
    assert (entry["detailed"], entry["runs"], entry["calls"], entry["provider_models"]) == (True, 2, 5, ["gpt-oss:120b"])
    assert entry["bytes"] > 0 and entry["first_at"] <= entry["last_at"]
    with pytest.raises(AgentRunError) as missing:
        await designs.export_run({"design_id": design["id"], "run_id": "run-9"}, context)
    assert missing.value.status_code == 404
    assert await designs.clear_trace({"design_id": design["id"]}, context) == {"cleared": True}
    assert (await designs.trace_runs({"design_id": design["id"]}, context))["runs"] == []
    (entry,) = (await designs.library({}, context))["designs"]
    assert (entry["detailed"], entry["runs"], entry["bytes"]) == (True, 0, 0), "clearing keeps the switch"
    with sqlite3.connect(designs.traces.path) as db:
        for table in ("trace_blobs", "trace_choices"):
            assert db.execute(f"SELECT count(*) FROM {table}").fetchone()[0] == 0, table


async def test_purge_leaves_no_log_rows(designs, runs, logged):
    design, kept = await logged(), await logged()
    wrapper, _ = recorder(designs)
    await record_a_run(designs, design, wrapper)
    for each in (design, kept):
        await a_call_of(designs, each, "gpt-oss:120b", run="run-2")
    context = action_context("alice", runs)
    await designs.delete_design({"design_id": design["id"]}, context)
    await designs.purge_design({"design_id": design["id"]}, context)
    with sqlite3.connect(designs.traces.path) as db:
        for table in ("trace_designs", "trace_runs", "trace_choices", "trace_calls", "trace_blobs"):
            assert {row[0] for row in db.execute(f"SELECT DISTINCT design_id FROM {table}")} == {kept["id"]}, table


def test_redaction_covers_the_common_secret_shapes():
    secrets = [
        KEY,
        "sk-ant-api03-abcdefghijklmnopqrstuv",
        "ghp_abcdefghijklmnopqrstuvwxyz0123",
        "github_pat_11ABCDEFG0123456789_abcdefghijkl",
        "xoxb-1234567890-abcdefghij",
        "AKIAIOSFODNN7EXAMPLE",
        "AIzaSyA1234567890abcdefghijklmnopqrstuv",
        "hf_abcdefghijklmnopqrstuvwxyzABCDEF",
        PEM,
        "-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAA\n-----END OPENSSH PRIVATE KEY-----",
    ]
    for secret in secrets:
        assert redact(f"before {secret} after") == "before [REDACTED] after", secret
    assert redact("Authorization: bearer abc.def-ghi_jkl") == "Authorization: bearer [REDACTED]"
    # Ordinary text with similar words stays.
    for text in ("the task-runner and risk-assessment-report", "a disk-image-builder-v2-final", "Bearer of good news"):
        assert redact(text) == text
    assert strip_memory("<system-reminder>\n<memory>facts</memory>\n\n<current_date>d</current_date>") == "<system-reminder>\n<current_date>d</current_date>"


async def test_the_log_never_blocks_the_event_loop(designs, runs, logged):
    """Every store read and write of the actions and the recorder runs off the event loop."""
    blockbuster = pytest.importorskip("blockbuster")
    import deerflow_extension_cad_design

    design = await logged()
    wrapper, _ = recorder(designs, isolate=False)
    context = action_context("alice", runs)
    detector = blockbuster.BlockBuster(scanned_modules=[deerflow_extension_cad_design])
    detector.activate()
    try:
        created = (await designs.create_design({"title": "Second", "choice": {"mode": "pro"}}, context))["design"]
        await designs.set_detailed({"design_id": created["id"], "on": True}, context)
        await designs.get_design({"design_id": design["id"]}, context)
        await designs.prompt({"design_id": design["id"], "text": "a plate", "context": {"mode": "pro"}}, context)
        await record_a_run(designs, design, wrapper)
        runs.status = "success"
        await designs.run_status({"design_id": design["id"], "run_id": "run-1"}, context)
        await designs.messages({"design_id": design["id"]}, context)
        await designs.library({}, context)
        await designs.trace_runs({"design_id": design["id"]}, context)
        await designs.export_run({"design_id": design["id"], "run_id": "run-1"}, context)
        await designs.clear_trace({"design_id": design["id"]}, context)
    finally:
        detector.deactivate()
