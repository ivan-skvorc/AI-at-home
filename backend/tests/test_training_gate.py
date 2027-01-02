"""Local models wait while FrontalRobotomy trains on the same card (models/training_gate.py).

The lock is a real ``flock`` that a child process holds the way FrontalRobotomy
does, and the local model is the real ``ChatOllama`` against a small HTTP server.
"""

from __future__ import annotations

import asyncio
import json
import logging
import subprocess
import sys
import threading
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from types import SimpleNamespace

import pytest
from langchain.agents import create_agent
from langchain_core.messages import AIMessage, HumanMessage
from langchain_ollama import ChatOllama
from test_custom_events import _TaskCallingModel, task_tool_module
from test_worker_stream_subgraph_namespace import real_executor_module as real_executor_module

from deerflow.agents.middlewares.llm_error_handling_middleware import LLMErrorHandlingMiddleware
from deerflow.config.app_config import AppConfig
from deerflow.config.ollama_config import OllamaConfig, resolve_training_signal
from deerflow.models import training_gate
from deerflow.models.factory import create_chat_model
from deerflow.models.fallback import FallbackChatModel
from deerflow.models.fallbacks import resolve_model_fallbacks
from deerflow.models.training_gate import LocalCardTrainingError, TrainingWaitError, read_training_holder, stop_waiting, wait_shown_by, without_waiting

fcntl = pytest.importorskip("fcntl", reason="FrontalRobotomy's lock is a POSIX file lock")

TRAINING = "training qwen3.5-4b (process 4711, since 21:14)"
ASK = [HumanMessage("hello")]

# What frontalrobotomy/gpu.py does, in the same order: lock, empty the file, write, and empty it again at the end.
_HOLDER = """
import fcntl, os, sys
fd = os.open(sys.argv[1], os.O_RDWR | os.O_CREAT, 0o644)
fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
os.ftruncate(fd, 0)
os.pwrite(fd, sys.argv[2].encode(), 0)
print("held", flush=True)
ending = sys.stdin.readline().strip()
if ending == "crash":
    os._exit(1)
os.ftruncate(fd, 0)
"""


class _Training:
    """Another process that holds the lock until it is told to end."""

    def __init__(self, lock, text: str = TRAINING) -> None:
        self._process = subprocess.Popen([sys.executable, "-c", _HOLDER, str(lock), text], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
        assert self._process.stdout.readline().strip() == "held"

    def end(self, how: str = "done") -> None:
        if self._process.poll() is None:
            self._process.communicate(how + "\n", timeout=20)


@pytest.fixture
def lock(tmp_path):
    return tmp_path / "gpu.lock"


@pytest.fixture
def train(lock):
    started = []

    def start(text: str = TRAINING) -> _Training:
        started.append(_Training(lock, text))
        return started[-1]

    yield start
    for training in started:
        training.end()


@pytest.fixture(autouse=True)
def _a_quick_gate(monkeypatch):
    monkeypatch.delenv("DEER_FLOW_TRAINING_SIGNAL", raising=False)
    monkeypatch.setattr(training_gate, "POLL_SECONDS", 0.02)
    monkeypatch.setattr(training_gate, "_ANSWER_SECONDS", 0.0)
    monkeypatch.setattr(training_gate, "_answers", {})


@contextmanager
def _server(answer):
    """An HTTP server on a free port. ``answer(path)`` gives the lines of the body."""

    class Handler(BaseHTTPRequestHandler):
        def _reply(self):
            self.rfile.read(int(self.headers.get("content-length") or 0))
            body = "".join(json.dumps(line) + "\n" for line in answer(self.path)).encode()
            self.send_response(200)
            self.send_header("content-length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        do_GET = do_POST = _reply

        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        yield f"http://127.0.0.1:{server.server_port}"
    finally:
        server.shutdown()
        server.server_close()


@pytest.fixture
def ollama():
    """A local Ollama. ``ollama.asked`` holds the models that got a request."""
    asked: list[str] = []

    def answer(path):
        asked.append(path)
        return [{"model": "qwen3:8b", "created_at": "2027-01-01T00:00:00Z", "message": {"role": "assistant", "content": "from the local model"}, "done": True, "done_reason": "stop"}]

    with _server(answer) as url:
        yield SimpleNamespace(url=url, asked=asked)


def _config(ollama, *, models=(), **settings) -> AppConfig:
    local = {"use": "langchain_ollama:ChatOllama", "model": "qwen3:8b", "base_url": ollama.url}
    cloud = {"use": "langchain_core.language_models.fake_chat_models:FakeListChatModel", "model": "cloud", "responses": ["from the cloud"]}
    extra = {name: fields for name, fields in models}
    return AppConfig.model_validate(
        {
            "models": [
                {"name": "local", **local, **extra.pop("local", {})},
                {"name": "other-local", **local},
                {"name": "cloud", **cloud},
            ],
            "sandbox": {"use": "deerflow.sandbox.local:LocalSandboxProvider"},
            "ollama": settings,
        }
    )


# ── The signal ───────────────────────────────────────────────────────────────


def test_the_lock_is_read_while_held_and_after(lock, train):
    lock.write_text("")
    assert read_training_holder(str(lock)) is None
    training = train()
    assert read_training_holder(str(lock)) == TRAINING
    training.end()
    assert read_training_holder(str(lock)) is None


def test_what_a_crashed_training_left_in_the_file_does_not_count(lock, train):
    train().end("crash")
    assert lock.read_text() == TRAINING
    assert read_training_holder(str(lock)) is None


@pytest.mark.parametrize("job", ["scoring fr-a on python test (process 7, since 21:14)", "the teacher writing python data (process 7, since 21:14)", ""])
def test_only_a_training_counts(lock, train, job):
    train(job)
    assert read_training_holder(str(lock)) is None


def test_reading_never_makes_or_changes_the_file(lock, tmp_path, caplog):
    with caplog.at_level(logging.WARNING):
        assert read_training_holder(str(lock)) is None
        assert read_training_holder(str(tmp_path)) is None  # what Docker makes of a missing bind source
    assert not lock.exists()
    assert len([record for record in caplog.records if "cannot be read" in record.message]) == 2


def test_a_signal_that_cannot_be_read_is_left_alone_and_logged_once(lock, train, caplog, monkeypatch):
    now = [1000.0]
    monkeypatch.setattr(training_gate.time, "monotonic", lambda: now[0])
    with caplog.at_level(logging.WARNING):
        assert read_training_holder(str(lock)) is None
        train()
        now[0] += training_gate._FAILURE_SECONDS - 1
        assert read_training_holder(str(lock)) is None, "a second look is not taken before its time"
        now[0] += 2
        assert read_training_holder(str(lock)) == TRAINING
    assert len([record for record in caplog.records if "cannot be read" in record.message]) == 1


@pytest.mark.parametrize(
    ("body", "expected"),
    [({"holder": TRAINING}, TRAINING), ({"holder": None}, None), ({"holder": "scoring fr-a"}, None), ({"other": 1}, None), ({"holder": 3}, None)],
)
def test_an_address_answers_as_frontalrobotomys_page_does(body, expected):
    with _server(lambda path: [body]) as url:
        assert read_training_holder(f"{url}/api/gpu") == expected


def test_an_address_that_hangs_or_is_gone_does_not_stop_the_chats(monkeypatch):
    monkeypatch.setattr(training_gate, "_HTTP_TIMEOUT_SECONDS", 0.1)
    release = threading.Event()

    def hang(path):
        release.wait(20)
        return [{"holder": TRAINING}]

    with _server(hang) as url:
        try:
            assert read_training_holder(f"{url}/api/gpu") is None
        finally:
            release.set()
    assert read_training_holder(f"{url}/") is None


def test_a_training_that_answered_moments_ago_still_counts(monkeypatch, caplog):
    """A PC that trains is the one that answers late, and one late answer must not let every waiting chat onto its card."""
    now = [1000.0]
    answers = {"holder": TRAINING}

    def ask(signal):
        if answers["holder"] == "late":
            raise TimeoutError
        return answers["holder"]

    monkeypatch.setattr(training_gate.time, "monotonic", lambda: now[0])
    monkeypatch.setattr(training_gate, "ask_training_signal", ask)
    url = "http://pc:8765/api/gpu"
    assert read_training_holder(url) == TRAINING

    answers["holder"] = "late"
    now[0] += training_gate._TRUST_SECONDS - 1
    assert read_training_holder(url) == TRAINING and not caplog.records
    now[0] += 2
    assert read_training_holder(url) is None, "a PC that was switched off must not hold the chats for the night"
    assert len(caplog.records) == 1

    answers["holder"] = None
    now[0] += training_gate._FAILURE_SECONDS + 1
    assert read_training_holder(url) is None
    answers["holder"] = "late"
    now[0] += 1
    assert read_training_holder(url) is None, "nothing trained when it last answered"


def test_the_setting_takes_a_path_or_an_address_and_the_environment_wins(monkeypatch, caplog):
    assert OllamaConfig(training_signal=" /home/me/fr/gpu.lock ").training_signal == "/home/me/fr/gpu.lock"
    assert OllamaConfig(training_signal="").training_signal is None
    for wrong in ("gpu.lock", "~/fr/gpu.lock", "ftp://pc/api/gpu", "http://", "http://[pc"):
        with pytest.raises(ValueError, match="training_signal"):
            OllamaConfig(training_signal=wrong)
    config = OllamaConfig(training_signal="/a/gpu.lock")
    assert resolve_training_signal(config) == "/a/gpu.lock"
    monkeypatch.setenv("DEER_FLOW_TRAINING_SIGNAL", "http://pc:8765/api/gpu")
    assert resolve_training_signal(config) == "http://pc:8765/api/gpu"
    monkeypatch.setenv("DEER_FLOW_TRAINING_SIGNAL", "gpu.lock")
    assert resolve_training_signal(config) is None and "DEER_FLOW_TRAINING_SIGNAL" in caplog.text


# ── What the factory attaches ────────────────────────────────────────────────


def test_without_a_signal_and_on_other_models_nothing_is_attached(ollama, lock):
    assert type(create_chat_model("local", app_config=_config(ollama))) is ChatOllama
    with_signal = _config(ollama, training_signal=str(lock))
    cloud = create_chat_model("cloud", app_config=with_signal)
    assert training_gate.gate_of(cloud) is None
    ollama_cloud = _config(ollama, training_signal=str(lock), models=[("local", {"model": "gpt-oss:120b-cloud"})])
    assert training_gate.gate_of(create_chat_model("local", app_config=ollama_cloud)) is None, "Ollama's cloud does not use this card"
    gated = create_chat_model("local", app_config=with_signal)
    assert isinstance(gated, ChatOllama) and type(gated).__name__ == "ChatOllama"
    assert training_gate.gate_of(gated.bind(stop=["x"])).signal == str(lock)


@pytest.mark.parametrize("pacing", [{"requests_per_minute": 60}, {"requests_per_minute": 60, "tokens_per_minute": 100_000}])
def test_request_admission_keeps_its_place(ollama, lock, train, pacing):
    """Pacing finds its own limiter on the model by type, so the gate must not sit in that slot."""
    admission = {"max_wait_seconds": 5, "group": f"training-gate-{len(pacing)}", **pacing}
    config = _config(ollama, training_signal=str(lock), models=[("local", {"request_admission": admission})])
    model = create_chat_model("local", app_config=config)
    assert type(model.rate_limiter).__name__ == "RequestAdmission"
    train()
    with without_waiting(), pytest.raises(TrainingWaitError):
        model.invoke(ASK)
    assert ollama.asked == []


# ── Waiting ──────────────────────────────────────────────────────────────────


def _agent(model, **kwargs):
    return create_agent(model=model, tools=[], **kwargs)


async def _run(agent, on_event, *modes) -> AIMessage:
    """Run *agent* the way the Gateway does, and hand each custom event to *on_event*."""
    async for mode, chunk in agent.astream({"messages": ASK}, stream_mode=["custom", "values", *modes]):
        if mode == "custom":
            on_event(chunk)
        elif mode == "values":
            state = chunk
    return state["messages"][-1]


@pytest.mark.asyncio
@pytest.mark.parametrize("modes", [(), ("messages",)], ids=["whole", "token by token"])
async def test_a_chat_waits_says_so_and_answers_when_the_training_is_done(ollama, lock, train, modes):
    training = train()
    events = []

    def on_event(event):
        events.append(event)
        assert ollama.asked == [] or event["state"] == "done"
        if event["state"] == "waiting":
            training.end()

    answer = await _run(_agent(create_chat_model("local", app_config=_config(ollama, training_signal=str(lock)))), on_event, *modes)
    assert answer.content == "from the local model" and ollama.asked == ["/api/chat"]
    assert events == [
        {
            "type": "local_model_wait",
            "state": "waiting",
            "holder": "training qwen3.5-4b",
            "since": "21:14",
            "message": "Waiting: training qwen3.5-4b holds the graphics card (since 21:14). The answer starts when it is done. Stop ends the wait.",
        },
        {"type": "local_model_wait", "state": "done"},
    ]


@pytest.mark.asyncio
async def test_a_subagents_wait_is_shown_in_the_chat_that_sent_it(ollama, lock, train, real_executor_module, monkeypatch):
    """The chat does not stream subgraphs, so the subagent's own writer goes nowhere."""
    from deerflow.subagents.config import SubagentConfig

    training = train()
    child = _agent(create_chat_model("local", app_config=_config(ollama, training_signal=str(lock))))

    async def _create_agent(self, *args, **kwargs):
        return child

    async def _build_initial_state(self, task):
        return {"messages": [HumanMessage(task)]}, [], None

    monkeypatch.setattr(real_executor_module.SubagentExecutor, "_create_agent", _create_agent)
    monkeypatch.setattr(real_executor_module.SubagentExecutor, "_build_initial_state", _build_initial_state)
    for name in ("SubagentExecutor", "SubagentStatus", "get_background_task_result", "cleanup_background_task"):
        monkeypatch.setattr(task_tool_module, name, getattr(real_executor_module, name))
    config = SubagentConfig(name="general-purpose", description="Helper", system_prompt="Help.", model="local", timeout_seconds=30)
    monkeypatch.setattr(task_tool_module, "get_available_subagent_names", lambda **kwargs: ["general-purpose"])
    monkeypatch.setattr(task_tool_module, "get_subagent_config", lambda name, **kwargs: config)
    monkeypatch.setattr(task_tool_module, "_SUBAGENT_POLL_INTERVAL_SECONDS", 0.02)
    monkeypatch.setattr("deerflow.tools.get_available_tools", lambda **kwargs: [])
    events = []

    def on_event(event):
        events.append((event["type"], event.get("state")))
        if event.get("state") == "waiting":
            training.end()

    lead = create_agent(model=_TaskCallingModel(), tools=[task_tool_module.task_tool], context_schema=dict)
    async for event in lead.astream({"messages": ASK}, context={"thread_id": "t1"}, stream_mode="custom"):
        on_event(event)
    assert ("local_model_wait", "waiting") in events and ("local_model_wait", "done") in events
    assert events[-1] == ("task_completed", None) and ollama.asked == ["/api/chat"]


@pytest.mark.parametrize("call", ["invoke", "stream"])
def test_a_worker_thread_waits_too(ollama, lock, train, call):
    """Memory updates call the model synchronously, outside any run: there is nobody to tell, and nothing is lost."""
    training = train()
    model = create_chat_model("local", app_config=_config(ollama, training_signal=str(lock)))
    looked = threading.Event()
    read = training_gate.read_training_holder

    def reading(signal):
        holder = read(signal)
        looked.set()
        return holder

    training_gate.read_training_holder, answers = reading, []
    try:
        worker = threading.Thread(target=lambda: answers.append(model.invoke(ASK).content if call == "invoke" else "".join(chunk.content for chunk in model.stream(ASK))), daemon=True)
        worker.start()
        assert looked.wait(20) and ollama.asked == []
        training.end()
        worker.join(20)
    finally:
        training_gate.read_training_holder = read
    assert answers == ["from the local model"]


@pytest.mark.asyncio
async def test_stop_ends_the_wait_and_says_so(ollama, lock, train):
    train()
    states, waiting = [], asyncio.Event()

    def on_event(event):
        states.append(event["state"])
        waiting.set()

    with wait_shown_by(on_event):
        model = create_chat_model("local", app_config=_config(ollama, training_signal=str(lock)))
        call = asyncio.create_task(model.ainvoke(ASK))
    await asyncio.wait_for(waiting.wait(), 20)
    call.cancel()
    with pytest.raises(asyncio.CancelledError):
        await call
    assert states == ["waiting", "done"] and ollama.asked == []


@pytest.mark.asyncio
async def test_a_wait_is_repeated_now_and_then_and_ends_after_half_a_day(ollama, lock, train, monkeypatch):
    train()
    now = [0.0]
    monkeypatch.setattr(training_gate.time, "monotonic", lambda: now[0])

    async def an_hour_passes(_seconds):
        now[0] += 3600

    monkeypatch.setattr(training_gate.asyncio, "sleep", an_hour_passes)
    events = []
    with wait_shown_by(events.append), pytest.raises(TrainingWaitError, match="12 hours"):
        await create_chat_model("local", app_config=_config(ollama, training_signal=str(lock))).ainvoke(ASK)
    assert [event["state"] for event in events] == ["waiting"] * 12 + ["done"] and ollama.asked == []


def test_a_stopping_server_wakes_the_worker_threads(ollama, lock, train, monkeypatch):
    monkeypatch.setattr(training_gate, "POLL_SECONDS", 600)
    train()
    model = create_chat_model("local", app_config=_config(ollama, training_signal=str(lock)))
    waiting, errors = threading.Event(), []

    def work():
        with wait_shown_by(lambda event: waiting.set()):
            try:
                model.invoke(ASK)
            except TrainingWaitError as exc:
                errors.append(exc)

    worker = threading.Thread(target=work, daemon=True)
    worker.start()
    assert waiting.wait(20)
    stop_waiting()
    worker.join(20)
    assert len(errors) == 1


@pytest.mark.asyncio
async def test_small_helpers_do_without_an_answer_instead_of_waiting(ollama, lock, train):
    from deerflow.utils.oneshot_llm import run_oneshot_llm

    train()
    with pytest.raises(TrainingWaitError, match="training qwen3.5-4b holds the graphics card"):
        await run_oneshot_llm(system_instruction="s", user_content="u", run_name="suggestions", model_name="local", app_config=_config(ollama, training_signal=str(lock)))


@pytest.mark.asyncio
async def test_a_title_falls_back_to_the_question_instead_of_waiting(ollama, lock, train):
    from deerflow.agents.middlewares.title_middleware import TitleMiddleware
    from deerflow.config.title_config import TitleConfig

    train()
    config = _config(ollama, training_signal=str(lock))
    config = config.model_copy(update={"title": TitleConfig(enabled=True, model_name="local")})
    title = TitleMiddleware(app_config=config)
    update = await title.aafter_agent({"messages": [HumanMessage("Which bolt fits?"), AIMessage("An M3.")]}, SimpleNamespace(context={}))
    assert update == {"title": "Which bolt fits?"} and ollama.asked == []


@pytest.mark.asyncio
async def test_a_skill_saved_in_settings_is_refused_instead_of_waiting(ollama, lock, train):
    from deerflow.skills.security_scanner import scan_skill_content

    train()
    config = _config(ollama, training_signal=str(lock))
    result = await asyncio.wait_for(scan_skill_content("# A skill", location="a/SKILL.md", app_config=config), 20)
    assert result.decision == "block" and "manual review required" in result.reason and ollama.asked == []


@pytest.mark.asyncio
async def test_a_compaction_asked_for_on_a_page_fails_instead_of_waiting(ollama, lock, train):
    """The request holds the locks of the chat, so nobody could write there until the training ends."""
    from test_context_compaction import _FakeAccessor

    from deerflow.runtime.context_compaction import ContextCompactionFailed, compact_thread_context

    train()
    config = _config(ollama, training_signal=str(lock))
    config = config.model_copy(update={"summarization": config.summarization.model_copy(update={"enabled": True})})
    accessor = _FakeAccessor({"messages": [HumanMessage("old question"), AIMessage("old answer"), HumanMessage("latest question")]})
    with pytest.raises(ContextCompactionFailed):
        await asyncio.wait_for(compact_thread_context(accessor, "thread-1", app_config=config, keep=("messages", 1), memory_flush=False), 20)
    assert ollama.asked == []


@pytest.mark.asyncio
async def test_a_goal_check_after_the_answer_does_not_wait(ollama, lock, train):
    from deerflow.runtime.goal import build_goal_state, evaluate_goal_completion

    train()
    config = _config(ollama, training_signal=str(lock))
    with pytest.raises(TrainingWaitError):
        await asyncio.wait_for(evaluate_goal_completion(build_goal_state("Find the bolt"), [*ASK, AIMessage("An M3.")], model_name="local", app_config=config), 20)
    assert ollama.asked == []


@pytest.mark.asyncio
@pytest.mark.parametrize(("origin", "text"), [({"kind": "im_channel", "provider": "slack"}, "holds the graphics card"), (None, "from the local model")], ids=["channel", "page"])
async def test_a_messaging_channel_is_answered_at_once(ollama, lock, train, origin, text):
    """A channel gets no events, and most of them give up after five minutes: the answer would be lost."""
    from app.gateway.services import serialize_wait_run_status
    from deerflow.runtime import RunContext, RunManager, run_agent

    training = train()
    app_config = _config(ollama, training_signal=str(lock))
    model = create_chat_model("local", app_config=app_config)
    states, waits = [], []

    async def publish(run_id, event, data):
        if event == "values":
            states.append(data)
        elif event == "custom":
            waits.append(data["state"])
            training.end()

    async def nothing(*args, **kwargs):
        return None

    manager = RunManager()
    record = await manager.create("thread-1", metadata={"deerflow_origin": origin} if origin else {})
    await asyncio.wait_for(
        run_agent(
            SimpleNamespace(publish=publish, publish_end=nothing, cleanup=nothing),
            manager,
            record,
            ctx=RunContext(checkpointer=None),
            agent_factory=lambda *, config: _agent(model, middleware=[LLMErrorHandlingMiddleware(app_config=app_config, primary_model_name="local")]),
            graph_input={"messages": ASK},
            config={"configurable": {"thread_id": "thread-1"}},
            stream_modes=["values", "custom"],
        ),
        30,
    )
    assert text in states[-1]["messages"][-1]["content"]
    assert waits == ([] if origin else ["waiting", "done"])
    if origin:
        # Most channels ask for the result with /wait, which has only the error and shows it only under this name.
        error = serialize_wait_run_status(record)["__error__"]
        assert error["error"] == "LocalCardTrainingError" and "Try again when the training is done" in error["message"]


# ── Handing over to another model ────────────────────────────────────────────


def _chain(ollama, lock, key, chain, **settings):
    return _config(ollama, models=[("local", {key: chain})], training_signal=str(lock), **settings)


@pytest.mark.asyncio
@pytest.mark.parametrize("mode", ["sync", "async"])
async def test_the_forks_chain_hands_over_only_when_asked_to(ollama, lock, train, mode):
    async def ask(model):
        return (await model.ainvoke(ASK) if mode == "async" else await asyncio.to_thread(model.invoke, ASK)).content

    training = train()
    handing_over = create_chat_model("local", app_config=_chain(ollama, lock, "fallback", ["other-local", "cloud"], while_training="fallback"))
    assert isinstance(handing_over, FallbackChatModel)
    assert await ask(handing_over) == "from the cloud" and ollama.asked == []

    waiting = create_chat_model("local", app_config=_chain(ollama, lock, "fallback", ["other-local", "cloud"]))
    with wait_shown_by(lambda event: training.end()):
        assert await ask(waiting) == "from the local model"


@pytest.mark.asyncio
async def test_a_chain_without_a_model_elsewhere_waits(ollama, lock, train):
    training = train()
    model = create_chat_model("local", app_config=_chain(ollama, lock, "fallback", ["other-local"], while_training="fallback"))
    with wait_shown_by(lambda event: training.end()):
        assert (await model.ainvoke(ASK)).content == "from the local model"


@pytest.mark.asyncio
async def test_a_helper_that_may_not_wait_does_not_send_the_chat_to_the_cloud(ollama, lock, train):
    """`wait` is the choice against the cloud, so "no waiting" must not read as "hand over"."""
    train()
    model = create_chat_model("local", app_config=_chain(ollama, lock, "fallback", ["cloud"]))
    with without_waiting(), pytest.raises(TrainingWaitError):
        await model.ainvoke(ASK)


def _agent_with_upstream_fallbacks(config, **fields):
    fallbacks = resolve_model_fallbacks("local", app_config=config)
    assert [fallback.name for fallback in fallbacks] == ["other-local", "cloud"]
    middleware = LLMErrorHandlingMiddleware(app_config=config, primary_model_name="local", fallback_models=fallbacks)
    for name, value in fields.items():
        setattr(middleware, name, value)
    return middleware, _agent(create_chat_model("local", app_config=config), middleware=[middleware])


@pytest.mark.asyncio
@pytest.mark.parametrize("mode", ["sync", "async"])
async def test_the_error_middleware_hands_over_without_a_retry_or_an_open_breaker(ollama, lock, train, mode):
    train()
    middleware, agent = _agent_with_upstream_fallbacks(_chain(ollama, lock, "fallbacks", ["other-local", "cloud"], while_training="fallback"), circuit_failure_threshold=1)
    events = []
    if mode == "async":
        answer = await _run(agent, events.append)
    else:
        for kind, chunk in agent.stream({"messages": ASK}, stream_mode=["custom", "values"]):
            if kind == "custom":
                events.append(chunk)
            else:
                answer = chunk["messages"][-1]
    assert answer.content == "from the cloud" and ollama.asked == []
    assert [(event["type"], event["from_model"], event["to_model"], event["reason"]) for event in events] == [
        ("llm_model_fallback", "local", "other-local", "training"),
        ("llm_model_fallback", "other-local", "cloud", "training"),
    ]
    assert not middleware._check_circuit("local") and not middleware._check_circuit("other-local")


@pytest.mark.asyncio
async def test_a_call_outside_the_error_middleware_does_not_wait_for_a_chain_it_cannot_use(ollama, lock, train):
    """An automatic summary belongs to a chat that goes on at the other model: it is skipped, and nobody waits for it."""
    training = train()
    with pytest.raises(LocalCardTrainingError):
        await create_chat_model("local", app_config=_chain(ollama, lock, "fallbacks", ["other-local", "cloud"], while_training="fallback")).ainvoke(ASK)
    assert ollama.asked == []

    # No model elsewhere, or none that this run may use: the chat itself waits, and the summary with it.
    nowhere = create_chat_model("local", app_config=_chain(ollama, lock, "fallbacks", ["other-local"], while_training="fallback"))
    with wait_shown_by(lambda event: training.end()):
        assert (await nowhere.ainvoke(ASK)).content == "from the local model"
    training = train()
    config = _chain(ollama, lock, "fallbacks", ["cloud"], while_training="fallback")
    agent = _agent(create_chat_model("local", app_config=config), middleware=[LLMErrorHandlingMiddleware(app_config=config, primary_model_name="local")])
    assert (await _run(agent, lambda event: training.end())).content == "from the local model"


@pytest.mark.asyncio
async def test_the_error_middleware_lets_a_local_model_wait_by_default(ollama, lock, train):
    training = train()
    _, agent = _agent_with_upstream_fallbacks(_chain(ollama, lock, "fallbacks", ["other-local", "cloud"]))
    events = []

    def on_event(event):
        events.append((event["type"], event.get("state")))
        training.end()

    assert (await _run(agent, on_event)).content == "from the local model"
    assert events == [("local_model_wait", "waiting"), ("local_model_wait", "done")]


@pytest.mark.asyncio
async def test_a_wait_that_gave_up_ends_the_turn_in_words_and_is_not_repeated(ollama, lock, train, monkeypatch):
    train()
    monkeypatch.setattr(training_gate, "MAX_WAIT_SECONDS", 0.0)
    _, agent = _agent_with_upstream_fallbacks(_chain(ollama, lock, "fallbacks", ["other-local", "cloud"]))
    states = []
    answer = await _run(agent, lambda event: states.append(event.get("state")))
    assert "Send it again when the training is done" in answer.content and states == ["waiting", "done"] and ollama.asked == []


@pytest.mark.parametrize("name", ["x", "long-context window test", "ticket-500 error-fix", "connection error HTTP 503 overloaded"])
def test_the_error_that_hands_over_is_the_only_one_that_falls_back(name):
    """Both errors name the training, and its name can read like a provider's failure."""
    from deerflow.models.fallback import should_fall_back

    assert should_fall_back(LocalCardTrainingError(f"The training {name} holds the graphics card."))
    waited = TrainingWaitError(f"The training {name} holds the graphics card, and this request does not wait for it.")
    assert not should_fall_back(waited)
    middleware = LLMErrorHandlingMiddleware(app_config=_config(SimpleNamespace(url="http://127.0.0.1:1")), primary_model_name="local")
    retriable, reason = middleware._classify_error(waited)
    assert not retriable and not middleware._can_fallback(reason) and middleware._build_user_message(waited, reason) == str(waited)
