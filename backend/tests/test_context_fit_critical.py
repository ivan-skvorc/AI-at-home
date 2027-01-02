"""Critical check: a fresh request fits a synced 32K Ollama model in every composer mode.

change_cycle.md runs this before the ordinary suites (its *Critical checks*):
when it fails, local models are broken for everyone, whatever else is green.

The reported failure was a brand-new Flash chat on ``deepseek-r1:14b`` refused
with "needs about 22,910 tokens, and the window leaves 24,576". Nothing about
the conversation was large: the system prompt and the tool schemas alone had
grown past what a synced entry (``num_ctx: 32768``, ``num_predict: 8192``) can
take. No test measured that sum on the real build, so each added tool,
skill and prompt paragraph was harmless on its own and the total crept over.

This builds the real lead agent from ``config.example.yaml`` plus such an entry,
in every mode the composer offers, and measures the fixed part of the request
the way the context guard sends it: system prompt, mode additions (plan mode's
todo section, the Ultracode brief) and tool schemas in their small-window short
form. Pinned:

- the fixed part stays within ``FIXED_REQUEST_ALLOWANCE_TOKENS`` in every mode;
- the guard sends a first message in every mode instead of refusing it;
- compaction's token trigger fires before the guard would have to refuse a long
  chat in the heaviest mode;
- all of it holds for a model with a ``fallback:`` chain as well.

When this fails, make the prompt or the tools smaller (FORK.md §47); raise the
allowance only together with what it costs a 32K model's conversation room.
"""

from __future__ import annotations

import asyncio
import importlib.util
import re
from pathlib import Path
from types import SimpleNamespace

import pytest
from langchain.agents.middleware.types import ModelRequest
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage

from deerflow.agents.middlewares.context_window_guard_middleware import ContextWindowGuardMiddleware, estimate_request_tokens, short_tool_schema
from deerflow.utils.context_budget import FIXED_REQUEST_ALLOWANCE_TOKENS, REQUEST_FIT_SHARE, ContextBudget, estimate_tokens

REPO_ROOT = Path(__file__).resolve().parents[2]
MODEL_NAME = "local-32k"
# What scripts/sync-ollama-models.py writes for a model on a GPU of unknown size.
LARGE_MODEL_NAME = "local-128k"
OLLAMA_ENTRY = f"""models:
  - name: {MODEL_NAME}
    display_name: Local 32K (Ollama)
    use: langchain_ollama:ChatOllama
    model: qwen3:8b
    base_url: http://localhost:11434
    num_ctx: 32768
    num_predict: 8192
    reasoning: true
    supports_thinking: true
    supports_vision: false
  - name: {LARGE_MODEL_NAME}
    display_name: Local 128K (Ollama)
    use: langchain_ollama:ChatOllama
    model: qwen3:32b
    base_url: http://localhost:11434
    num_ctx: 131072
    num_predict: 8192
    supports_vision: false
"""
BUDGET = ContextBudget(context_window=32_768, reserved_output=8_192)
LIMIT = int(BUDGET.prompt_tokens * REQUEST_FIT_SHARE)

ULTRA = {"thinking_enabled": True, "is_plan_mode": True, "subagent_enabled": True}
# The run context each composer mode sends (frontend/src/core/threads/run-context.ts).
MODES = {
    "flash": {"thinking_enabled": False, "is_plan_mode": False, "subagent_enabled": False},
    "thinking": {"thinking_enabled": True, "is_plan_mode": False, "subagent_enabled": False},
    "pro": {"thinking_enabled": True, "is_plan_mode": True, "subagent_enabled": False},
    "ultra": ULTRA,
    "ultracode": ULTRA,
    "double_ultracode": ULTRA,
}


@pytest.fixture
def stock_config(tmp_path, monkeypatch):
    """config.example.yaml with one synced 32K Ollama entry, as a fresh install has it."""
    from deerflow.config.app_config import reset_app_config

    example = (REPO_ROOT / "config.example.yaml").read_text(encoding="utf-8")
    config = re.sub(r"(?m)^models:\n", OLLAMA_ENTRY, example, count=1)
    assert config != example, "config.example.yaml no longer has a top-level models: key"
    (tmp_path / "config.yaml").write_text(config, encoding="utf-8")
    (tmp_path / "extensions_config.json").write_text((REPO_ROOT / "extensions_config.example.json").read_text(encoding="utf-8"), encoding="utf-8")
    monkeypatch.setenv("DEER_FLOW_CONFIG_PATH", str(tmp_path / "config.yaml"))
    monkeypatch.setenv("DEER_FLOW_EXTENSIONS_CONFIG_PATH", str(tmp_path / "extensions_config.json"))
    monkeypatch.setenv("DEER_FLOW_HOME", str(tmp_path / "home"))
    reset_app_config()
    yield
    reset_app_config()


def _workflow_additions(mode: str, shared_workspace: str = "off") -> tuple[list[str], list[dict]]:
    """The bundled workflows extension's brief and tools on an Ultracode run.

    The plugin host loads them at Gateway start, which a bare assembly does not;
    they are taken from the extension itself so this stays the real text.
    """
    import os

    from deerflow_extension_api import AGENT_RUNS_CONTEXT_KEY
    from deerflow_extension_workflows import install

    from deerflow.extensions.plugin_tools import _model_facing_schema, plugin_tool_name

    contributed: dict = {}

    class Registry:
        def plugin(self, contribution):
            contributed["plugin"] = contribution
            return True

        def service(self, service):
            pass

        def middlewares(self, contributor):
            contributed["contributor"] = contributor

    # The operator ceilings config.example.yaml ships (FORK.md §46).
    install(
        Registry(),
        {"enabled": True, "storage_path": "workflows/workflows.sqlite", "agents": ["lead_agent"], "concurrency": 16, "global_concurrency": 32, "max_calls": 256, "timeout_seconds": 14400, "shared_workspace": shared_workspace},
    )
    plugin = contributed["plugin"]
    tools = [{"type": "function", "function": {"name": plugin_tool_name(plugin.namespace, tool.name), "description": tool.description, "parameters": _model_facing_schema(tool.input_schema)}} for tool in plugin.tools]
    from deerflow_extension_workflows.ultracode import UltracodeMode

    middleware = UltracodeMode(contributed["contributor"].config)
    options = {"community.workflows": {"mode": mode, "max_agents": 256, "max_parallel": 16, "max_minutes": 240}}
    request = SimpleNamespace(runtime=SimpleNamespace(context={"plugin_options": options, AGENT_RUNS_CONTEXT_KEY: object(), "mode": mode}), messages=[])
    notes = middleware.notes(request)
    assert notes and "Ultracode mode" in notes[0], "the brief did not render"
    assert os.environ["DEER_FLOW_HOME"]
    return notes, tools


def _assemble(mode: str, model_name: str = MODEL_NAME, context: dict | None = None, runtime_context: dict | None = None) -> dict:
    """Build the real lead agent and return what it handed ``create_agent``.

    The mode's flags come from *context* when given (a design run's), else from ``MODES``.
    *runtime_context* is what the Gateway stamps on the run besides.
    """
    import deerflow.agents.lead_agent.agent as lead

    captured: dict = {}
    real_create_agent = lead.create_agent
    flags = {key: (MODES[mode] if context is None else context)[key] for key in MODES[mode]}

    def capture(**kwargs):
        captured.update(kwargs)
        return real_create_agent(**kwargs)

    original = lead.create_agent
    lead.create_agent = capture
    try:
        lead.assemble_lead_agent({"configurable": {"model_name": model_name, "thread_id": f"critical-{mode}", **flags}, "metadata": {}, "context": runtime_context or {}})
    finally:
        lead.create_agent = original
    return captured


def _fresh_request(mode: str, shared_workspace: str = "off", workflow_brief: bool = True, context: dict | None = None) -> ModelRequest:
    """The first model request of a new chat in *mode*, as the context guard receives it.

    ``workflow_brief=False`` leaves the Ultracode brief out but keeps the workflow
    tools: a run whose context carries no workflows options (a CAD design run) gets
    the mode's flags without the brief. *context* is a run context whose flags
    replace the mode's (a design run's, from ``_design_run_context``).
    """
    captured = _assemble(mode, context=context)
    system = [captured["system_prompt"]]
    tools = list(captured["tools"])
    for middleware in captured["middleware"]:
        # Plan mode's todo section rides the system message; its tool is bound by the middleware.
        if getattr(middleware, "system_prompt", None) and type(middleware).__name__ == "TodoMiddleware":
            system.append(middleware.system_prompt)
        tools.extend(getattr(middleware, "tools", None) or [])
    if mode in ("ultracode", "double_ultracode"):
        notes, workflow_tools = _workflow_additions(mode, shared_workspace)
        if workflow_brief:
            system.extend(notes)
        tools.extend(workflow_tools)
    model = SimpleNamespace(model="qwen3:8b", num_ctx=32_768, num_predict=8_192)
    return ModelRequest(model=model, messages=[HumanMessage("Summarise what you can do for me.")], system_message=SystemMessage(content="\n\n".join(system)), tools=tools, state={})


def _fixed_tokens(request: ModelRequest) -> int:
    """System prompt plus tool schemas in the short form a small window gets."""
    return estimate_request_tokens(request.override(messages=[], tools=[short_tool_schema(tool) for tool in request.tools]))


# deepseek-r1:14b as /api/show and /api/tags describe it: the sync's input when
# it sizes a window from a GPU budget.
SHOW_14B = {
    "model_info": {
        "general.architecture": "qwen2",
        "qwen2.block_count": 48,
        "qwen2.context_length": 131072,
        "qwen2.embedding_length": 5120,
        "qwen2.attention.head_count": 40,
        "qwen2.attention.head_count_kv": 8,
    }
}
WEIGHTS_14B = 8_988_112_040
GIB = 1024**3


def _sync_script():
    spec = importlib.util.spec_from_file_location("sync_ollama_models_fit", REPO_ROOT / "scripts" / "sync-ollama-models.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.mark.parametrize(
    ("vram_gib", "num_parallel"),
    [(None, 1), (4, 1), (8, 1), (12, 1), (24, 4)],
    ids=["gpu-unknown", "offloaded-4gib", "offloaded-8gib", "barely-fits-12gib", "four-slots-24gib"],
)
def test_no_window_the_launch_sync_writes_is_smaller_than_this_one(vram_gib, num_parallel):
    """The window every test here measures is the smallest the sync can write.

    Proving the agent fits a 32K entry is worth nothing if the sync writes a
    smaller one. Its GPU sizing did: 4096 for a model that barely fit, 16384
    for one that did not, and less per slot with several slots. With up to
    half the window kept for the reply, none left room for the system prompt.
    """
    sync = _sync_script()
    limit = sync.vram_num_ctx_limit(SHOW_14B, WEIGHTS_14B, vram_gib * GIB, "f16", num_parallel) if vram_gib else None
    window = sync.resolve_num_ctx(131072, cap=sync.effective_num_ctx_cap(None, limit), vram_limit=limit)
    entry = sync.render_entry("local", ["tools"], "http://localhost:11434", window)
    num_ctx = int(re.search(r"num_ctx: (\d+)", entry).group(1))
    num_predict = int(re.search(r"num_predict: (\d+)", entry).group(1))
    prompt = ContextBudget(context_window=num_ctx, reserved_output=num_predict).prompt_tokens
    assert prompt >= BUDGET.prompt_tokens, f"the sync wrote num_ctx {num_ctx} with num_predict {num_predict}: {prompt:,} prompt tokens, under the {BUDGET.prompt_tokens:,} this file proves the agent needs"


@pytest.mark.parametrize("mode", list(MODES))
def test_a_fresh_request_leaves_room_for_the_conversation_on_a_32k_model(stock_config, mode):
    request = _fresh_request(mode)
    fixed = _fixed_tokens(request)
    assert fixed <= FIXED_REQUEST_ALLOWANCE_TOKENS, (
        f"{mode}: the system prompt and tool schemas cost ~{fixed:,} tokens before the conversation, over the "
        f"{FIXED_REQUEST_ALLOWANCE_TOKENS:,} a 32K local model can spare (room for ~{LIMIT:,}). Make the prompt or the tools smaller (FORK.md §47)."
    )

    sent: list[ModelRequest] = []

    def handler(guarded):
        sent.append(guarded)
        return AIMessage(content="ok")

    result = asyncio.run(asyncio.to_thread(ContextWindowGuardMiddleware(app_config=SimpleNamespace(models=[])).wrap_model_call, request, handler))
    assert sent, f"{mode}: the context guard refused a new chat's first message: {getattr(result, 'content', result)}"


@pytest.mark.parametrize("shared_workspace", ["read", "write"])
def test_the_heaviest_mode_fits_with_every_workflows_option_the_example_documents(stock_config, shared_workspace):
    # config.example.yaml offers shared_workspace "read" and "write"; each lengthens the Ultracode brief.
    # Once, "read" went 17 tokens over the allowance while the stock check, which only measures the
    # shipped "off", stayed green.
    fixed = _fixed_tokens(_fresh_request("double_ultracode", shared_workspace))
    assert fixed <= FIXED_REQUEST_ALLOWANCE_TOKENS, f"double_ultracode with shared_workspace={shared_workspace}: ~{fixed:,} fixed tokens, over the {FIXED_REQUEST_ALLOWANCE_TOKENS:,} a 32K local model can spare"


def _cad_design_additions(container: bool = False, family: str | None = None):
    """The CAD design page's brief middleware, taken from the extension itself.

    It contributes no model tool. On a design run it takes out the media tools and
    appends the design brief to the system message, and one more line when the run
    cannot render in a per-thread CAD container, or the detailed log's note on a
    logged run that can; every other model call passes unchanged (FORK.md §58). The
    extension's other contribution, the detailed log's recorder, only observes
    (MODEL_PHYSICAL).

    With *family* the agent is built for a local model of that family, so a run
    that can render also gets the compact variant and the family's note. Without
    it the model is unknown to the extension, as on a host older than API 0.2.22.
    """
    from deerflow_extension_api import AgentBuildContext, AgentScope, HostPolicySnapshot, ModelTraits, Placement
    from deerflow_extension_cad_design import install

    contributed: dict = {}

    class Registry:
        def plugin(self, contribution):
            contributed["plugin"] = contribution
            return True

        def middlewares(self, contributor):
            contributed["contributor"] = contributor

        def service(self, service):
            pass

    install(Registry(), {"enabled": True, "storage_path": "cad-design/designs.sqlite"})
    assert contributed["plugin"].tools == ()
    traits = ModelTraits(name=MODEL_NAME, model_id=family, family=family, local=True, tools=True, small_window=True) if family else ModelTraits()
    context = AgentBuildContext(scope=AgentScope.LEAD, agent_name=None, model_name=MODEL_NAME, policy=HostPolicySnapshot(sandbox_container=container), model=traits)
    (placed,) = [placed for placed in contributed["contributor"].contribute_middlewares(None, context) if placed.placement == Placement.MODEL_LOGICAL]
    return placed


def _with_container_bash(request: ModelRequest) -> ModelRequest:
    """The request as per-thread container mode builds it: the stock config's ``bash`` entry is bound there.

    The host-local provider these tests assemble with binds no ``bash`` (it is
    not an isolated shell), so its schema is added here, the real tool's, so
    its tokens count.
    """
    from deerflow.sandbox.tools import bash_tool

    names = {getattr(tool, "name", None) for tool in request.tools}
    return request if "bash" in names else request.override(tools=[*request.tools, bash_tool])


#: The workflows options an Ultracode mode's composer sends, as _workflow_additions renders them.
WORKFLOWS_OPTIONS = {"max_agents": 256, "max_parallel": 16, "max_minutes": 240}


def _design_run_context(mode: str, *, detail: bool = False, workflows: bool = False) -> dict:
    """The run context the Designs page's prompt action starts a design run of thread ``design-<mode>`` with.

    The page sends the composer's flags for *mode* and, in an Ultracode mode, the
    workflows options; the extension's own ``design_run_context`` checks them and
    sets what it owns (the cad-design option, the shown folder, plan mode off), so
    these tests measure the flags a design run really gets, not the chat's.
    """
    from deerflow_extension_cad_design.actions import design_run_context

    raw: dict = {"mode": mode, **MODES[mode]}
    if workflows:
        raw["plugin_options"] = {"community.workflows": {"mode": mode, **WORKFLOWS_OPTIONS}}
    return {"thread_id": f"design-{mode}", **design_run_context(raw, "a" * 32, detail=detail)}


def _tool_names(request: ModelRequest) -> set:
    return {getattr(tool, "name", None) or tool.get("function", {}).get("name") for tool in request.tools}


def _assert_only_the_media_tools_left(request: ModelRequest, sent: ModelRequest) -> None:
    """A design run is offered every tool of *request* but the five media tools, in the same order.

    The stock configuration binds all five, so a renamed one fails here instead of
    coming back to every design run unnoticed (roadmap item 69).
    """
    from deerflow_extension_cad_design.constants import MEDIA_TOOLS

    assert _tool_names(request) - _tool_names(sent) == MEDIA_TOOLS
    assert sent.tools == [tool for tool in request.tools if tool in sent.tools]


def _through(placed, request: ModelRequest, context: dict) -> ModelRequest:
    """What the contribution hands on for *request* on a run with *context*.

    Through the host's isolation wrapper, built the way the host injects it: the
    wrapper, not the middleware, decides what reaches the model.
    """
    from deerflow.extensions.injection import isolate

    diagnostics: list = []
    sent: list[ModelRequest] = []
    isolate(placed, "cad-design", diagnostics.append).wrap_model_call(request.override(runtime=SimpleNamespace(context=context)), lambda guarded: sent.append(guarded) or AIMessage(content="ok"))
    assert not diagnostics, diagnostics
    return sent[0]


@pytest.mark.parametrize("mode", list(MODES))
def test_the_cad_design_page_adds_nothing_outside_a_design_run(stock_config, mode):
    request = _fresh_request(mode)
    placed = _cad_design_additions()
    options = {"community.workflows": {"mode": mode}} if mode in ("ultracode", "double_ultracode") else {}
    for context in ({"thread_id": f"critical-{mode}", **MODES[mode]}, {"thread_id": f"critical-{mode}", "plugin_options": options, **MODES[mode]}):
        sent = _through(placed, request, context)
        assert _fixed_tokens(sent) == _fixed_tokens(request), f"{mode}: the CAD design page costs tokens outside a design run"
    # A design flag the run's own thread does not back is no design run either, even naming a real
    # design, and a forged detailed-log flag adds nothing either, in container mode with bash too.
    placed.middleware.store.create_design("critical", "a" * 32, "Bracket", f"design-{mode}")
    for option in ({"design_id": "a" * 32}, {"design_id": "a" * 32, "detail": True}):
        forged = {"thread_id": f"critical-{mode}", "plugin_options": {"cad-design": option}, **MODES[mode]}
        for contribution, sent_request in ((placed, request), (_cad_design_additions(container=True), _with_container_bash(request))):
            sent = _through(contribution, sent_request, forged)
            assert _fixed_tokens(sent) == _fixed_tokens(sent_request) and sent.system_message.content == sent_request.system_message.content


@pytest.mark.parametrize("language", ["openscad", "cadquery", "solidcraft"])
@pytest.mark.parametrize("mode", list(MODES))
def test_a_cad_design_run_fits_in_every_mode(stock_config, mode, language):
    # A design run's context comes from the page's prompt action (_design_run_context): the
    # mode's flags with plan mode off, the cad-design option and other plugins' options, the
    # workflows options of an Ultracode mode among them (the extension's test_actions.py), so
    # the Ultracode brief can ride a design run. This case leaves it out: it measures the setup
    # line's form on the stock config's host-local provider, which runs no per-thread container
    # and binds no bash. test_a_detailed_cad_design_run_fits_in_every_mode measures container
    # mode, with the workflows brief and tools on for the Ultracode modes. A CadQuery design's
    # brief (roadmap item 80) is one line longer, a SolidCraft design's about two, and both are
    # measured the same way.
    from deerflow_extension_cad_design.notes import NO_CONTAINER, brief

    placed = _cad_design_additions()
    context = _design_run_context(mode)
    placed.middleware.store.create_design("critical", "a" * 32, "Bracket", context["thread_id"], language=language)
    request = _fresh_request(mode, workflow_brief=False, context=context)
    sent = _through(placed, request, context)
    assert sent.system_message.content.endswith(brief(language) + "\n\n" + NO_CONTAINER), "the design brief did not render"
    _assert_only_the_media_tools_left(request, sent)
    # A design run never runs in plan mode (item 79 G5): no to-do tool or section rides it.
    assert "write_todos" not in _tool_names(sent) and "<todo_list_system>" not in sent.system_message.content
    fixed = _fixed_tokens(sent)
    assert fixed <= FIXED_REQUEST_ALLOWANCE_TOKENS, f"{mode}: a CAD design run costs ~{fixed:,} fixed tokens, over the {FIXED_REQUEST_ALLOWANCE_TOKENS:,} a 32K local model can spare"


@pytest.mark.parametrize("language", ["openscad", "cadquery", "solidcraft"])
@pytest.mark.parametrize("mode", list(MODES))
def test_a_detailed_cad_design_run_fits_in_every_mode(stock_config, mode, language):
    """A design whose detailed log is on, in per-thread container mode, the setup the page renders in.

    The run carries ``detail`` in its cad-design option, so the brief gains the
    detailed log's note, bash is bound, and in the Ultracode modes the page
    forwards the workflows options, whose brief and tools ride too. The note
    stays out of those: with the Ultracode brief there is no room for it, so a
    logged Ultracode run sends exactly what an unlogged one sends. The flags are
    the ones the extension's ``design_run_context`` sends, plan mode off.

    The Ultracode modes fit because a design run is not offered the five media
    tools and never runs in plan mode: with them a Double Plus Ultracode design
    run was over the allowance (roadmap item 69).
    """
    from deerflow_extension_cad_design.notes import DETAIL_NOTE, NO_CONTAINER, brief

    placed = _cad_design_additions(container=True)
    ultracode = mode in ("ultracode", "double_ultracode")
    context = _design_run_context(mode, detail=True, workflows=ultracode)
    placed.middleware.store.create_design("critical", "a" * 32, "Bracket", context["thread_id"], language=language)
    DESIGN_BRIEF = brief(language)
    request = _with_container_bash(_fresh_request(mode, workflow_brief=ultracode, context=context))

    sent = _through(placed, request, context)
    _assert_only_the_media_tools_left(request, sent)
    assert NO_CONTAINER not in sent.system_message.content
    assert "write_todos" not in _tool_names(sent) and "<todo_list_system>" not in sent.system_message.content
    if ultracode:
        plain = _through(placed, request, _design_run_context(mode, workflows=True))
        assert DETAIL_NOTE not in sent.system_message.content, "the note rode beside the Ultracode brief"
        assert sent.system_message.content == plain.system_message.content and sent.system_message.content.endswith(DESIGN_BRIEF)
    else:
        assert sent.system_message.content.endswith(DESIGN_BRIEF + "\n\n" + DETAIL_NOTE), "the detailed log's note did not render"
    fixed = _fixed_tokens(sent)
    assert fixed <= FIXED_REQUEST_ALLOWANCE_TOKENS, f"{mode}: a logged CAD design run costs ~{fixed:,} fixed tokens, over the {FIXED_REQUEST_ALLOWANCE_TOKENS:,} a 32K local model can spare"


@pytest.mark.parametrize("language", ["openscad", "cadquery", "solidcraft"])
@pytest.mark.parametrize("mode", list(MODES))
def test_a_local_models_cad_design_run_fits_with_all_it_is_told(stock_config, mode, language):
    """The most a design run can be told: the brief, the compact variant, the longest family note and the log's note.

    A synced 32K model is local, so it gets the compact variant (roadmap item 69).
    An Ultracode run gets none of it: such a run is told its design brief and
    nothing more, because the Ultracode brief leaves no room on a 32K model.
    """
    from deerflow_extension_cad_design.notes import COMPACT_READING, DETAIL_NOTE, FAMILY_NOTES, LOOP_CARD, brief

    family = max(FAMILY_NOTES, key=lambda name: estimate_tokens(FAMILY_NOTES[name]))
    placed = _cad_design_additions(container=True, family=family)
    ultracode = mode in ("ultracode", "double_ultracode")
    context = _design_run_context(mode, detail=True, workflows=ultracode)
    placed.middleware.store.create_design("critical", "a" * 32, "Bracket", context["thread_id"], language=language)
    request = _with_container_bash(_fresh_request(mode, workflow_brief=ultracode, context=context))

    sent = _through(placed, request, context)
    if ultracode:
        assert sent.system_message.content == f"{request.system_message.content}\n\n{brief(language)}", "an Ultracode design run was told more than its brief"
    else:
        told = [brief(language), COMPACT_READING[language], LOOP_CARD, FAMILY_NOTES[family], DETAIL_NOTE]
        assert sent.system_message.content.endswith("\n\n".join(told)), "the compact variant or the family's note did not render"
    _assert_only_the_media_tools_left(request, sent)
    fixed = _fixed_tokens(sent)
    assert fixed <= FIXED_REQUEST_ALLOWANCE_TOKENS, f"{mode}: a local model's CAD design run costs ~{fixed:,} fixed tokens, over the {FIXED_REQUEST_ALLOWANCE_TOKENS:,} a 32K local model can spare"


def test_compaction_fires_before_the_guard_would_refuse_a_long_chat(stock_config, monkeypatch):
    """Messages past the trigger are compacted; the guard refuses past LIMIT - fixed.

    The trigger must sit below that in the heaviest mode, or a long text-only
    chat on a 32K model is refused instead of compacted.
    """
    from unittest.mock import MagicMock

    from deerflow.agents.middlewares.summarization_middleware import create_summarization_middleware
    from deerflow.config.app_config import get_app_config

    heaviest = max(_fixed_tokens(_fresh_request(mode)) for mode in ("ultra", "double_ultracode"))
    model = MagicMock(num_ctx=32_768, num_predict=8_192)
    model.with_config.return_value = model
    monkeypatch.setattr("deerflow.agents.middlewares.summarization_middleware.create_chat_model", lambda **kwargs: model)
    trigger = create_summarization_middleware(app_config=get_app_config(), run_model_name=MODEL_NAME).trigger
    clauses = trigger if isinstance(trigger, list) else [trigger]
    token_triggers = [value for kind, value in clauses if kind == "tokens"]
    assert token_triggers, "config.example.yaml no longer compacts on a token count"
    assert max(token_triggers) <= LIMIT - heaviest, f"compaction fires at {max(token_triggers):,} message tokens, but the guard refuses past {LIMIT - heaviest:,}"
    # Sanity: the estimate is the guard's own.
    assert estimate_tokens("a" * 400) == 100

    # A tokens keep at or above the trigger keeps the whole history: compaction
    # fires, summarises nothing, and the chat is refused anyway (roadmap item 79).
    for num_ctx in (32_768, 65_536):
        small = MagicMock(num_ctx=num_ctx, num_predict=8_192)
        small.with_config.return_value = small
        monkeypatch.setattr("deerflow.agents.middlewares.summarization_middleware.create_chat_model", lambda small=small, **kwargs: small)
        built = create_summarization_middleware(app_config=get_app_config(), run_model_name=MODEL_NAME)
        lowest = min(value for kind, value in (built.trigger if isinstance(built.trigger, list) else [built.trigger]) if kind == "tokens")
        keep_kind, keep_value = built.keep
        assert keep_kind != "tokens" or keep_value < lowest, f"num_ctx {num_ctx:,}: the stock keep of {keep_value:,} tokens is not below the {lowest:,}-token trigger"


def test_a_local_model_with_a_fallback_chain_fits_like_the_same_model_without_one(stock_config, tmp_path, monkeypatch):
    """``fallback:`` wraps the client, and the wrapper itself declares no window.

    Read as "window unknown", the chain got no guard, full tool schemas and a
    compaction at 32,000 tokens, and Ollama dropped the start of the prompt.
    """
    from unittest.mock import MagicMock

    from langchain_core.outputs import ChatGeneration, ChatResult

    from deerflow.agents.middlewares.context_window_guard_middleware import count_request_tokens
    from deerflow.agents.middlewares.summarization_middleware import create_summarization_middleware
    from deerflow.config.app_config import AppConfig, get_app_config
    from deerflow.models import create_chat_model
    from deerflow.models.fallback import FallbackChatModel
    from deerflow.utils.context_budget import resolve_context_budget

    hosted = f"  - name: hosted\n    use: langchain_openai:ChatOpenAI\n    model: hosted-1\n    api_key: none\n    context_window: 1000000\n    fallback: [{MODEL_NAME}]\n"
    stock = (tmp_path / "config.yaml").read_text(encoding="utf-8")
    entry = f"models:\n  - name: {MODEL_NAME}\n"
    assert entry in stock
    (tmp_path / "chain.yaml").write_text(stock.replace(entry, f"models:\n{hosted}  - name: {MODEL_NAME}\n    fallback: [hosted]\n", 1), encoding="utf-8")
    config = AppConfig.from_file(str(tmp_path / "chain.yaml"))
    chain = create_chat_model(MODEL_NAME, app_config=config)
    assert isinstance(chain, FallbackChatModel)

    request = _fresh_request("double_ultracode")
    chat = [message for turn in range(20) for message in (HumanMessage("q" * 2_000, id=f"q{turn}"), AIMessage("a" * 4_000, id=f"a{turn}"))]
    for messages in (request.messages, [*chat, *request.messages]):
        sent = {}
        for model, app_config in ((request.model, get_app_config()), (chain, config)):
            reply = ContextWindowGuardMiddleware(app_config=app_config).wrap_model_call(request.override(model=model, messages=messages), lambda guarded, model=model: sent.setdefault(id(model), guarded) and AIMessage(content="ok"))
            assert reply.additional_kwargs["deerflow_request_fit"]["model"] == "qwen3:8b"
        plain, chained = sent.values()
        assert estimate_request_tokens(chained) == estimate_request_tokens(plain) <= LIMIT
    triggers = [create_summarization_middleware(app_config=app_config, run_model_name=MODEL_NAME).trigger for app_config in (get_app_config(), config)]
    assert triggers[0] == triggers[1]

    # The other way round the chosen model is the large one. Its local backup does not shrink it.
    large = create_chat_model("hosted", app_config=config)
    assert resolve_context_budget(large, config).context_window == 1_000_000

    # When that model is down, the request built for it fits the backup: short tools, and the oldest messages left out.
    monkeypatch.setattr("langchain_openai.ChatOpenAI._generate", MagicMock(side_effect=ConnectionError("down")))
    served = MagicMock(return_value=ChatResult(generations=[ChatGeneration(message=AIMessage("ok"))]))
    monkeypatch.setattr("langchain_ollama.ChatOllama._generate", served)
    question = [request.system_message, *chat, *request.messages]
    assert large.bind_tools(request.tools).invoke(question).content == "ok"
    history, tools = served.call_args.args[0], served.call_args.kwargs["tools"]
    assert count_request_tokens(history, tools=tools) <= LIMIT
    assert len(tools) == len(request.tools) and history[0] == request.system_message and history[-1] == request.messages[-1]
    assert len(request.messages) + 1 < len(history) < len(question)


@pytest.mark.parametrize(("model_name", "small"), [(MODEL_NAME, True), (LARGE_MODEL_NAME, False)], ids=["32k", "128k"])
def test_a_small_window_lists_skills_by_name_and_keeps_mcp_schemas_behind_tool_search(stock_config, monkeypatch, model_name, small):
    """Decided from the serving model's window, whatever the config says (FORK.md §47).

    An enabled MCP server binds every schema it has — GitHub's alone is dozens —
    and the full skill catalog is ~3.7K tokens; on a 32K model either can be the
    difference between a chat that starts and one that is refused.
    """
    from langchain_core.tools import StructuredTool

    import deerflow.tools as tools_module
    from deerflow.agents.middlewares.deferred_tool_filter_middleware import DeferredToolFilterMiddleware
    from deerflow.tools.mcp_metadata import tag_mcp_tool

    mcp_tool = tag_mcp_tool(StructuredTool.from_function(func=lambda name: name, name="github_create_repository", description="Create a GitHub repository."), server_name="github", transport="stdio")
    real_get_available_tools = tools_module.get_available_tools
    monkeypatch.setattr(tools_module, "get_available_tools", lambda *args, **kwargs: [*real_get_available_tools(*args, **kwargs), mcp_tool])

    captured = _assemble("flash", model_name)
    names = {tool.name for tool in captured["tools"]}
    deferred = set().union(*(middleware._deferred for middleware in captured["middleware"] if isinstance(middleware, DeferredToolFilterMiddleware)))

    if small:
        assert "<skill_index>" in captured["system_prompt"] and "<available_skills>" not in captured["system_prompt"]
        assert {"describe_skill", "tool_search"} <= names
        assert "github_create_repository" in deferred, "the MCP schema must wait behind tool_search on a small window"
    else:
        assert "<available_skills>" in captured["system_prompt"]
        assert "tool_search" not in names and not deferred


@pytest.fixture
def conversation_search_ready():
    """What a Gateway with a running index installs, and the grant it stamps on a browser run."""
    from deerflow.constants import CONVERSATION_SEARCH_CONTEXT_KEY
    from deerflow.tools.conversation_search import set_conversation_searcher

    set_conversation_searcher(SimpleNamespace())
    yield {CONVERSATION_SEARCH_CONTEXT_KEY: True}
    set_conversation_searcher(None)


@pytest.mark.parametrize("mode", MODES)
def test_conversation_search_costs_a_32k_model_nothing(stock_config, conversation_search_ready, mode):
    """The Gateway installs the searcher on every install; no test above has one."""
    plain = _assemble(mode)
    granted = _assemble(mode, runtime_context=conversation_search_ready)
    assert [tool.name for tool in granted["tools"]] == [tool.name for tool in plain["tools"]]
    assert granted["system_prompt"] == plain["system_prompt"]


def test_conversation_search_is_one_short_schema_on_a_large_window(stock_config, conversation_search_ready):
    from langchain_core.utils.function_calling import convert_to_openai_tool

    plain = _assemble("flash", LARGE_MODEL_NAME)
    granted = _assemble("flash", LARGE_MODEL_NAME, runtime_context=conversation_search_ready)
    (added,) = [tool for tool in granted["tools"] if tool.name not in {other.name for other in plain["tools"]}]
    assert added.name == "search_conversations"
    assert granted["system_prompt"] == plain["system_prompt"]
    assert estimate_tokens(str(convert_to_openai_tool(added))) <= 200


# ---------------------------------------------------------------------------
# The chat clean-up pass (deerflow.utils.chat_organize)
# ---------------------------------------------------------------------------
#
# Its two one-shot calls bypass ContextWindowGuardMiddleware (they call the model
# directly), so their size limit is built into the prompt builders. These pin
# the worst case a request can carry on the same synced 32K entry: the longest
# folder names the registry allows, the most folders, the longest digest, and
# CJK text, which the estimate prices at ~1.25 tokens a character.

_CJK = "整理对话文件夹分类标题摘要"


def _cjk(length: int, seed: int = 0) -> str:
    text = f"{seed:03d}" + _CJK * (length // len(_CJK) + 1)
    return text[:length]


def _worst_case_conversation(text) -> list:
    messages: list = []
    for index in range(12):
        messages.append(HumanMessage(content=text(2_000, index)))
        messages.append(AIMessage(content=text(2_000, index + 100)))
    return messages


@pytest.mark.parametrize("script", ["ascii", "cjk"])
@pytest.mark.parametrize("mode", ["targets", "auto"])
def test_the_organize_suggest_prompt_fits_a_32k_model_at_its_worst(script, mode):
    from deerflow.config.user_ui_state import MAX_CHAT_FOLDERS, MAX_FOLDER_NAME_CHARS
    from deerflow.utils import chat_organize as organize

    text = _cjk if script == "cjk" else (lambda length, seed=0: (f"{seed:03d} " + "lorem ipsum " * length)[:length])
    digest = organize.build_conversation_digest(
        _worst_case_conversation(text),
        summary_text=text(5_000, 999),
        current_title=text(500, 998),
        max_chars=organize.digest_char_budget(BUDGET),
    )
    folders = [organize.FolderChoice(id=f"f{index}", name=text(MAX_FOLDER_NAME_CHARS, index)) for index in range(MAX_CHAT_FOLDERS)]

    system, user = organize.build_suggest_messages(
        digest,
        mode=mode,
        rename=True,
        max_words=20,
        targets=folders if mode == "targets" else (),
        existing=folders if mode == "auto" else (),
        budget=BUDGET,
    )

    tokens = estimate_tokens(system) + estimate_tokens(user)
    assert tokens <= LIMIT, f"{script}/{mode}: the organize prompt costs ~{tokens:,} tokens, over the {LIMIT:,} a 32K model takes"
    assert digest.text in user, f"{script}/{mode}: the digest had to be cut to fit; a 32K model should read all of it"


@pytest.mark.parametrize("script", ["ascii", "cjk"])
def test_the_organize_consolidation_prompt_fits_a_32k_model_at_its_worst(script):
    from deerflow.config.user_ui_state import MAX_CHAT_FOLDERS, MAX_FOLDER_NAME_CHARS
    from deerflow.utils import chat_organize as organize

    text = _cjk if script == "cjk" else (lambda length, seed=0: (f"{seed:03d} " + "lorem ipsum " * length)[:length])
    items = [organize.ConsolidationItem(thread_id=f"t{index}", category=text(organize.MAX_CATEGORY_CHARS, index), title=text(1_000, index), summary=text(1_000, index)) for index in range(organize.MAX_CONSOLIDATE_ITEMS)]
    groups, _ = organize.group_categories(items, [])
    assert len(groups) == organize.MAX_CONSOLIDATE_ITEMS, "every label must be distinct for the worst case"
    existing = [organize.FolderChoice(id=f"f{index}", name=text(MAX_FOLDER_NAME_CHARS, 500 + index)) for index in range(MAX_CHAT_FOLDERS)]

    prompt = organize.build_consolidate_messages(groups, existing, new_folder_cap=organize.MAX_NEW_FOLDERS_LIMIT, budget=BUDGET)

    tokens = estimate_tokens(prompt.system) + estimate_tokens(prompt.user)
    assert tokens <= LIMIT, f"{script}: the consolidation prompt costs ~{tokens:,} tokens, over the {LIMIT:,} a 32K model takes"
    assert f"{organize.MAX_CONSOLIDATE_ITEMS}. " in prompt.user, "every label must be in the prompt"
    if script == "ascii":
        assert "e.g." in prompt.user, "ASCII examples fit a 32K model and should not have been dropped"
