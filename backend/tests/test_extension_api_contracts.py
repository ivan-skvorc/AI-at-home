"""Tests for the extension contract surface.

The contracts carry two compatibility promises that are easy to break by
accident and impossible to catch at runtime later: every Protocol method has a
default implementation, and every optional dataclass field has a default. Both
are asserted here.
"""

from __future__ import annotations

import asyncio
import dataclasses
import dis
import importlib.resources
import inspect
from collections.abc import Sequence
from typing import Any, Protocol

import pytest
from deerflow_extension_api import (
    API_VERSION,
    AgentBuildContext,
    AgentScope,
    CapabilityLookup,
    CapabilityUnavailableError,
    DocumentConverterRegistry,
    ExtensionData,
    ExtensionInstall,
    ExtensionRegistry,
    ExtensionRuntimeDeps,
    ExtensionService,
    HostCapabilityError,
    HostPolicySnapshot,
    InvalidRunEvidenceCursor,
    MiddlewareContributor,
    MiddlewarePlacement,
    ModelTraits,
    Placement,
    RunEventPage,
    RunEventStoreRegistry,
    RunEventView,
    RunEvidenceReader,
    RunPage,
    RunStatusView,
    SystemModelCallObserver,
    SystemModelRequest,
    SystemModelResult,
    SystemOperationKind,
    TaskInfo,
    TaskLifecycleContributor,
    TaskOutcome,
    TestRegistry,
    extension,
    lookup_capability,
    model_family_key,
    require_capability,
)
from deerflow_extension_api.runtime_bridge import (
    EXTENSION_TASK_STORE_KEY,
    task_store_from_runtime,
)


def test_placement_members_cover_both_axes():
    assert Placement.MODEL_LOGICAL.value == "model_logical"
    assert Placement.MODEL_PHYSICAL.value == "model_physical"
    assert Placement.TOOL_VISIBLE.value == "tool_visible"
    assert Placement.TOOL_RAW.value == "tool_raw"
    assert Placement.STANDARD.value == "standard"


def test_agent_scope_both_is_union():
    assert AgentScope.BOTH == AgentScope.LEAD | AgentScope.SUBAGENT
    assert AgentScope.LEAD in AgentScope.BOTH


def test_middleware_placement_defaults():
    p = MiddlewarePlacement(middleware=object(), placement=Placement.STANDARD)
    assert p.scope is AgentScope.BOTH
    assert p.order == 0


@pytest.mark.parametrize(
    "cls",
    [
        HostPolicySnapshot,
        ModelTraits,
        ExtensionRuntimeDeps,
        AgentBuildContext,
        TaskInfo,
        SystemModelRequest,
        SystemModelResult,
        MiddlewarePlacement,
        RunEventPage,
        RunEventView,
        RunPage,
        RunStatusView,
    ],
)
def test_every_dataclass_is_frozen(cls):
    assert dataclasses.is_dataclass(cls)
    assert cls.__dataclass_params__.frozen, f"{cls.__name__} must be frozen"


@pytest.mark.parametrize(
    "cls",
    [HostPolicySnapshot, ModelTraits, ExtensionRuntimeDeps, TaskInfo, SystemModelRequest, SystemModelResult],
)
def test_additive_dataclasses_are_constructible_with_required_fields_only(cls):
    """Fields added later must carry defaults, or old extensions break on upgrade.

    HostPolicySnapshot, ModelTraits and the two system-call snapshots are
    host-constructed and fully optional. TaskInfo has a required identity core and optional
    remainder. AgentBuildContext gets its own dedicated test below because its
    scope is legitimately required.
    """
    if cls is TaskInfo:
        info = cls(task_id="t", run_id="r", thread_id="th", kind="lead")
        assert info.parent_task_id is None
        assert info.agent_name is None
        assert info.resumed is False
    else:
        assert cls() is not None


def test_agent_build_context_optional_fields_keep_their_defaults():
    """AgentBuildContext has one required field (scope); the rest must default.

    Unlike the fully-optional dataclasses above, scope is legitimately
    required, so this is not folded into the parametrized test above — it
    would misrepresent the required/optional split this suite is meant to
    document.
    """
    ctx = AgentBuildContext(scope=AgentScope.LEAD)
    assert ctx.agent_name is None
    assert ctx.model_name is None
    assert isinstance(ctx.policy, HostPolicySnapshot)


def test_model_traits_default_to_unknown():
    """API 0.2.22: ``None`` is unknown, so a context built by an older caller says nothing about the model."""
    traits = AgentBuildContext(scope=AgentScope.LEAD).model
    assert traits == ModelTraits()
    assert set(dataclasses.asdict(traits).values()) == {None}
    assert [field.name for field in dataclasses.fields(AgentBuildContext)][-1] == "model", "positional construction from 0.2.21 keeps working"
    with pytest.raises(dataclasses.FrozenInstanceError):
        traits.local = True


@pytest.mark.parametrize(
    ("key", "same", "others"),
    [
        ("claude-opus-5-6", ["anthropic/claude-opus-5.6", "claude-opus-5-6", "~anthropic/claude-opus-5.6", "~claude-opus-5-6"], ["claude-opus-5-5"]),
        ("claude-opus-5-5", ["anthropic/claude-opus-5.5", "claude-opus-5-5"], ["claude-opus-5-6"]),
        ("gpt-6-2-astra", ["gpt-6.2-astra", "openai/gpt-6.2-astra"], ["gpt-6.2-astra-pro", "gpt-6.3-astra"]),
        ("gpt-6-3-astra", ["gpt-6.3-astra", "openai/gpt-6.3-astra"], ["gpt-6.2-astra"]),
        ("gpt-6-2-sol", ["gpt-6.2-sol", "openai/gpt-6.2-sol"], ["gpt-6.2-astra"]),
        ("grok-4-7", ["grok-4.7", "x-ai/grok-4.7"], ["grok-4.20", "grok-4.7-fast"]),
        ("kimi-k3-1-pro", ["kimi-k3.1-pro", "moonshotai/kimi-k3.1-pro"], ["kimi-k3"]),
        ("gpt-oss-120b", ["gpt-oss:120b", "gpt-oss-120b"], ["gpt-oss:20b"]),
        ("qwen3-8-27b", ["qwen3.8:27b", "Qwen/Qwen3.8 27B"], ["qwen3.8-mtp2:27b", "qwen3.6:27b", "orcarouter/Qwen3.8-27B-Uncensored:q5_K_S"]),
        ("qwen3-6-27b", ["qwen3.6:27b"], ["qwen3.6:35b-a3b"]),
        ("qwen3-5-4b", ["qwen3.5:4b", "Qwen/Qwen3.5-4B"], ["qwen3.5:9b", "fr-qwen3.5-4b-flowlang:q1", "fr-qwen3.5-4b-flowlang:q2"]),
        ("gemma4-26b", ["gemma4:26b"], ["gemma4:27b"]),
        ("nemotron-3-5-lightning-30b", ["nemotron-3.5-lightning:30b"], ["nvidia/nemotron-3.5-super-vl-120b-a12b"]),
        # A local tag names a size that the hosted id leaves out.
        ("muse-glimmer-1-5-30b", ["muse-glimmer-1.5:30b"], ["meta/muse-glimmer-1.5"]),
        ("muse-glimmer-1-5", ["meta/muse-glimmer-1.5"], ["muse-glimmer-1.5:30b"]),
        # A provider's alias and the dated build it serves today are not known to be one model.
        ("deepseek-v4-1-flash-1214", ["deepseek/deepseek-v4.1-flash-1214"], ["deepseek-flash"]),
    ],
)
def test_the_family_key_is_equal_across_providers_and_compares_whole(key, same, others):
    assert {model_family_key(model_id) for model_id in same} == {key}
    assert key not in {model_family_key(model_id) for model_id in others}


@pytest.mark.parametrize("model_id", [None, "", "   ", "vendor/", 7])
def test_an_id_without_a_name_has_no_family_key(model_id):
    assert model_family_key(model_id) is None


def _dummy_args_for_protocol_method(func):
    sig = inspect.signature(func)
    kwargs = {}
    positional = []
    sample_by_name = {
        "app_store": ExtensionData("app"),
        "task_store": ExtensionData("task-1"),
        "ctx": AgentBuildContext(scope=AgentScope.LEAD),
        "info": TaskInfo(task_id="t", run_id="r", thread_id="th", kind="lead"),
        "outcome": TaskOutcome.COMPLETED,
        "kind": SystemOperationKind.GOAL,
        "request": SystemModelRequest(messages=("prompt",)),
        "result": SystemModelResult(response="ok", duration_ms=1.0),
        "deps": ExtensionRuntimeDeps(),
        "cursor": None,
        "limit": 10,
        "thread_id": "th",
        "run_id": "r",
        "after_seq": None,
        "name": "demo",
        "routers": (),
    }
    for idx, (pname, param) in enumerate(sig.parameters.items()):
        if idx == 0:
            continue  # self
        val = sample_by_name.get(pname, object())
        if param.kind == inspect.Parameter.KEYWORD_ONLY:
            kwargs[pname] = val
        elif param.kind in (
            inspect.Parameter.POSITIONAL_ONLY,
            inspect.Parameter.POSITIONAL_OR_KEYWORD,
        ):
            positional.append(val)
    return positional, kwargs


def _assert_protocol_has_defaults(protocol: type, *, expects_not_implemented: bool = False) -> None:
    """Invoke every public Protocol method on a bare instance and verify its documented default."""

    class _Bare:
        pass

    bare = _Bare()
    checked = 0
    for name, member in vars(protocol).items():
        if name.startswith("_") or not inspect.isfunction(member):
            continue
        checked += 1
        sig = inspect.signature(member)
        ret_ann = sig.return_annotation
        pos_args, kw_args = _dummy_args_for_protocol_method(member)

        if expects_not_implemented:
            with pytest.raises(NotImplementedError):
                if inspect.iscoroutinefunction(member):
                    asyncio.run(member(bare, *pos_args, **kw_args))
                else:
                    member(bare, *pos_args, **kw_args)
            continue

        result = asyncio.run(member(bare, *pos_args, **kw_args)) if inspect.iscoroutinefunction(member) else member(bare, *pos_args, **kw_args)

        if ret_ann in ("bool", bool):
            assert result is False, f"{protocol.__name__}.{name} must default to False (got {result!r}); an unimplemented `...` stub implicitly returns None"
        elif (isinstance(ret_ann, str) and ret_ann.startswith("Sequence[")) or ret_ann is Sequence:
            assert isinstance(result, Sequence) and not isinstance(result, str | bytes) and tuple(result) == (), f"{protocol.__name__}.{name} must default to an empty sequence (got {result!r})"
        elif ret_ann in ("None", None) or (isinstance(ret_ann, str) and ret_ann.endswith(" | None")):
            assert result is None, f"{protocol.__name__}.{name} must return None (got {result!r})"
            ret_spans = [(ins.positions.end_col_offset or 0) - (ins.positions.col_offset or 0) for ins in dis.get_instructions(member) if ins.opname in ("RETURN_VALUE", "RETURN_CONST") and ins.positions is not None]
            assert ret_spans and all(span not in (0, 3) for span in ret_spans), f"{protocol.__name__}.{name} uses an unimplemented `...` stub instead of an explicit `return None` default"
        else:
            raise AssertionError(f"Unhandled return annotation {ret_ann!r} on {protocol.__name__}.{name}; assert its contract-specific default explicitly")

    assert checked > 0, f"{protocol.__name__} declared no methods to check"


@pytest.mark.parametrize(
    "protocol",
    [
        CapabilityLookup,
        DocumentConverterRegistry,
        ExtensionRegistry,
        ExtensionService,
        MiddlewareContributor,
        RunEventStoreRegistry,
        RunEvidenceReader,
        TaskLifecycleContributor,
        SystemModelCallObserver,
    ],
)
def test_every_protocol_method_has_a_default_implementation(protocol):
    """Adding a method to a Protocol is only additive when it carries a concrete default."""
    _assert_protocol_has_defaults(protocol, expects_not_implemented=(protocol is RunEvidenceReader))


def test_protocol_default_guard_rejects_unimplemented_ellipsis_stubs():
    """Verify the default-implementation guard catches `...` stubs across bool, sequence, void, and reader contracts."""

    class _StubBoolProtocol(Protocol):
        def knowledge_provider(self, name: str, provider: Any) -> bool: ...

    class _StubSequenceProtocol(Protocol):
        def contribute_middlewares(self) -> Sequence[Any]: ...

    class _StubInlineVoidProtocol(Protocol):
        def on_event(self) -> None: ...

    class _StubMultilineVoidProtocol(Protocol):
        async def start(self) -> None:
            """Unimplemented async hook stub."""
            ...

    class _StubReaderProtocol(Protocol):
        def get_run(self, run_id: str) -> Any: ...

    for broken_proto in (
        _StubBoolProtocol,
        _StubSequenceProtocol,
        _StubInlineVoidProtocol,
        _StubMultilineVoidProtocol,
    ):
        with pytest.raises(AssertionError):
            _assert_protocol_has_defaults(broken_proto)

    with pytest.raises(pytest.fail.Exception):
        _assert_protocol_has_defaults(_StubReaderProtocol, expects_not_implemented=True)


def test_contributor_defaults_return_empty():
    class _Bare:
        pass

    bare = _Bare()
    assert MiddlewareContributor.contribute_middlewares(bare, ExtensionData("app"), AgentBuildContext(scope=AgentScope.LEAD)) == ()


def test_task_lifecycle_contract_is_public_and_defaults_to_noop():
    class _Bare:
        pass

    app_store = ExtensionData("app")
    task_store = ExtensionData("task-1")
    info = TaskInfo(
        task_id="task-1",
        run_id="run-1",
        thread_id="thread-1",
        kind="lead",
    )

    assert TaskOutcome.COMPLETED.value == "completed"
    assert asyncio.run(TaskLifecycleContributor.on_task_start(_Bare(), app_store, task_store, info)) is None
    assert asyncio.run(TaskLifecycleContributor.on_task_stop(_Bare(), app_store, task_store, info, TaskOutcome.COMPLETED)) is None


def test_system_model_observer_contract_reports_success_and_failure_shapes():
    class _Bare:
        pass

    app_store = ExtensionData("app")
    task_store = ExtensionData("task-1")
    request = SystemModelRequest(messages=("prompt",), model_name="system-model")
    success = SystemModelResult(response="answer", duration_ms=1.5)
    failure = SystemModelResult(error=RuntimeError("provider failed"), duration_ms=2.0)

    assert SystemOperationKind.GOAL.value == "goal"
    assert asyncio.run(SystemModelCallObserver.on_system_model_call(_Bare(), app_store, task_store, SystemOperationKind.GOAL, request, success)) is None
    assert asyncio.run(SystemModelCallObserver.on_system_model_call(_Bare(), app_store, task_store, SystemOperationKind.GOAL, request, failure)) is None


def test_system_model_request_normalizes_messages_into_an_immutable_sequence():
    """``messages`` is a snapshot of a message sequence, never a per-character view.

    Title and summarization pass a single prompt string, so a bare ``str`` must not
    reach observers as a ``Sequence`` whose items are characters. A live ``list`` from
    a call site must also be copied: the snapshot is documented as read-only, and the
    caller keeps mutating its own list after the observation is dispatched.
    """
    assert SystemModelRequest(messages="one prompt").messages == ("one prompt",)

    live: list[str] = ["first"]
    request = SystemModelRequest(messages=live)
    live.append("second")
    assert request.messages == ("first",)

    assert SystemModelRequest().messages == ()
    assert SystemModelRequest(messages=("already", "a", "tuple")).messages == ("already", "a", "tuple")


def test_gateway_contribution_points_are_part_of_the_public_surface():
    import deerflow_extension_api

    for name in (
        "CapabilityLookup",
        "CapabilityUnavailableError",
        "DocumentConverter",
        "DocumentConverterRegistry",
        "RunEventStoreRegistry",
        "TestRegistry",
        "lookup_capability",
        "require_capability",
        "ExtensionRuntimeDeps",
        "ExtensionService",
        "InvalidRunEvidenceCursor",
        "RunEvidenceReader",
        "RunEventPage",
        "RunPage",
    ):
        assert name in deerflow_extension_api.__all__
        assert hasattr(deerflow_extension_api, name)
    assert callable(ExtensionRegistry.service)
    assert callable(ExtensionRegistry.routers)
    assert not hasattr(deerflow_extension_api, "RouterContributor")


def test_run_evidence_pages_are_immutable_and_empty_by_default():
    assert issubclass(InvalidRunEvidenceCursor, ValueError)
    assert RunPage().items == ()
    assert RunPage().next_cursor is None
    assert RunPage().has_more is False
    assert RunEventPage().items == ()
    assert RunEventPage().next_after_seq is None


def test_bare_run_evidence_reader_fails_explicitly_instead_of_looking_caught_up():
    class _Bare:
        pass

    async def invoke():
        with pytest.raises(NotImplementedError):
            await RunEvidenceReader.list_changed_runs(_Bare(), cursor=None, limit=10)

    asyncio.run(invoke())


def test_task_store_from_runtime_reads_the_host_key():
    class _Runtime:
        def __init__(self, context):
            self.context = context

    store = ExtensionData("task-1")
    assert task_store_from_runtime(_Runtime({EXTENSION_TASK_STORE_KEY: store})) is store


def test_task_store_from_runtime_returns_none_on_missing_or_wrong_shape():
    class _Runtime:
        def __init__(self, context):
            self.context = context

    assert task_store_from_runtime(None) is None
    assert task_store_from_runtime(_Runtime({})) is None
    assert task_store_from_runtime(_Runtime("not-a-mapping")) is None
    assert task_store_from_runtime(_Runtime({EXTENSION_TASK_STORE_KEY: "wrong type"})) is None


def test_extension_decorator_stamps_api_requirement():
    @extension(api="0.1", name="demo")
    def install(registry, config):
        return None

    assert install.__deerflow_api__ == "0.1"
    assert install.__deerflow_name__ == "demo"


def test_task_outcome_members():
    assert {outcome.value for outcome in TaskOutcome} == {"completed", "aborted", "failed"}


def test_system_operation_kind_members():
    assert {kind.value for kind in SystemOperationKind} == {"goal", "memory", "title", "summarization"}


def test_registry_and_install_alias_are_part_of_the_public_surface():
    """Independent extensions annotate install(registry, config) against the
    contract package alone — importing the host's concrete registry would pin
    them to the harness release cadence and advertise host-only machinery."""
    import typing

    import deerflow_extension_api

    assert "ExtensionRegistry" in deerflow_extension_api.__all__
    assert "ExtensionInstall" in deerflow_extension_api.__all__
    parameters, return_type = typing.get_args(ExtensionInstall)
    assert parameters[0] is ExtensionRegistry, "install()'s first argument must be the public registry contract"


def test_distribution_marks_the_contract_package_as_typed():
    marker = importlib.resources.files("deerflow_extension_api").joinpath("py.typed")
    assert marker.is_file()


def test_contract_package_keeps_runtime_dependencies_empty():
    import tomllib
    from pathlib import Path

    pyproject = Path(__file__).parent.parent / "packages" / "extension-api" / "pyproject.toml"

    assert tomllib.loads(pyproject.read_text())["project"]["dependencies"] == []


def test_harness_pins_the_contract_package_exactly():
    """The version contract (extension-system design): the host pins the
    contract package exactly, extensions use ranges. A range here would let an
    older harness resolve a newer 1.x contract package — API_VERSION would
    then come from the upgraded package and newer extensions would look
    supported against a host whose registry/placements/hook pipeline still
    implements the older contract. The pin makes pip reject that skew at
    install time."""
    import tomllib
    from importlib.metadata import version
    from pathlib import Path

    from packaging.requirements import Requirement

    pyproject = Path(__file__).parent.parent / "packages" / "harness" / "pyproject.toml"
    dependencies = tomllib.loads(pyproject.read_text())["project"]["dependencies"]
    requirement = next(Requirement(dep) for dep in dependencies if Requirement(dep).name == "deerflow-extension-api")

    expected = f"=={version('deerflow-extension-api')}"
    assert str(requirement.specifier) == expected, f"the host must pin deerflow-extension-api exactly ({expected}); a range lets pip resolve a contract newer than the host implements"


def test_runtime_api_version_matches_the_installed_contract_package():
    """Every additive contract slice bumps both gates together."""
    from importlib.metadata import version

    # Fork: 0.2.13 to 0.2.20 are the fork's own slices; upstream used 0.2.13 to
    # 0.2.16 for others, and all of those arrive here together in 0.2.21.
    # 0.2.22 is the fork's AgentBuildContext.model, 0.2.23 its USER_WRITTEN_INPUT_CONTEXT_KEY.
    assert API_VERSION == "0.2.23"
    assert API_VERSION == version("deerflow-extension-api")


def test_start_and_resume_take_an_optional_step_budget():
    """API 0.2.18 adds ``recursion_limit`` to ``start`` and ``resume``: keyword-only, None by default, so 0.2.17 callers keep working.

    The contract cannot import the host, so its docstring states the bound the
    Gateway checks, which is the bound Settings → Run limits accepts.
    """
    from deerflow_extension_api import AgentRuns

    from app.gateway.extension_agent_runs import EXTENSION_RECURSION_LIMIT_MAX, _BoundAgentRuns
    from deerflow.config.run_limit_overrides import _MAX_STEPS

    for method in (AgentRuns.start, AgentRuns.resume, _BoundAgentRuns.start, _BoundAgentRuns.resume):
        parameter = inspect.signature(method).parameters["recursion_limit"]
        assert (parameter.kind, parameter.default) == (inspect.Parameter.KEYWORD_ONLY, None), method.__qualname__
    assert EXTENSION_RECURSION_LIMIT_MAX == _MAX_STEPS == 100_000
    assert "from 1 to 100000" in " ".join(AgentRuns.start.__doc__.split())


def test_agent_run_error_is_an_optional_trailing_field():
    """API 0.2.17 adds ``AgentRun.error``; positional construction from 0.2.16 keeps working."""
    from deerflow_extension_api import AgentRun

    run = AgentRun("thread", "run", "error", "lead_agent", "recursion_capped")
    assert run.error is None
    assert [field.name for field in dataclasses.fields(AgentRun)][-1] == "error"
    assert AgentRun("thread", "run", "error", error="Artifact delivery incomplete").error == "Artifact delivery incomplete"


def test_surface_presented_paths_key_is_public_and_matches_the_harness():
    """The extension passes the key the worker reads; the API cannot import deerflow, so both spell it."""
    import deerflow_extension_api

    from deerflow import constants

    assert {"SURFACE_PRESENTED_PATHS_CONTEXT_KEY", "SURFACE_PRESENTED_PATHS_LIMIT"} <= set(deerflow_extension_api.__all__)
    assert deerflow_extension_api.SURFACE_PRESENTED_PATHS_CONTEXT_KEY == constants.SURFACE_PRESENTED_PATHS_CONTEXT_KEY == "deerflow_surface_presented_paths"
    assert deerflow_extension_api.SURFACE_PRESENTED_PATHS_LIMIT == constants.SURFACE_PRESENTED_PATHS_LIMIT == 8


def test_upstream_additions_of_0_2_13_to_0_2_16_are_public_since_0_2_21():
    """Fork: an extension that needs one of these declares ``@extension(api="0.2.21")`` here, whatever upstream numbered it."""
    import deerflow_extension_api

    added = {
        # Task detail at stop (upstream 0.2.13).
        "TaskStopDetail",
        "ReadOnlyDict",
        # Run-event stores (upstream 0.2.14).
        "RunEventStoreFactory",
        "RunEventStoreRegistry",
        # Optional host capabilities and the install-time double (upstream 0.2.15).
        "CapabilityLookup",
        "CapabilityUnavailableError",
        "lookup_capability",
        "require_capability",
        "TestRegistry",
        # Document converters (upstream 0.2.16).
        "DocumentConverter",
        "DocumentConverterRegistry",
    }
    assert added <= set(deerflow_extension_api.__all__)
    assert [field.name for field in dataclasses.fields(TaskInfo)][-2:] == ["metadata", "stop"]
    assert {"agent_runs_restore"} <= {field.name for field in dataclasses.fields(ExtensionRuntimeDeps)}


def test_registry_protocol_run_event_store_defaults_to_false():
    from deerflow_extension_api import ExtensionRegistry, RunEventStoreFactory

    class _Minimal(ExtensionRegistry):
        pass

    factory: RunEventStoreFactory = lambda config: object()  # noqa: E731
    assert _Minimal().run_event_store("custom", factory) is False


def test_standalone_registry_gets_no_run_event_store_default():
    """The default reaches only subclasses: a structural registry written against an earlier contract stops matching."""
    from deerflow_extension_api import ExtensionRegistry

    earlier_methods = {name: (lambda self, *args: None) for name in vars(ExtensionRegistry) if not name.startswith("_") and name != "run_event_store"}
    standalone = type("Standalone", (), earlier_methods)()

    assert not isinstance(standalone, ExtensionRegistry)
    assert not hasattr(standalone, "run_event_store")

    current = type("Current", (), {**earlier_methods, "run_event_store": lambda self, name, factory: False})()
    assert isinstance(current, ExtensionRegistry)


def test_lookup_preserves_structural_registries_without_inferring_support_from_legacy_hooks():
    # Freeze the pre-capability surface (upstream 0.2.14) independently of future changes to the protocol.
    methods = (
        "plugin",
        "knowledge_provider",
        "workspace_search",
        "run_event_store",
        "middlewares",
        "task_lifecycle",
        "system_model_observer",
        "agent_assembly_observer",
        "context_compaction_observer",
        "service",
        "routers",
    )
    legacy = type("Legacy", (), {name: lambda self, *args: None for name in methods})()
    assert isinstance(legacy, ExtensionRegistry)
    assert isinstance(legacy, RunEventStoreRegistry)
    assert not isinstance(legacy, CapabilityLookup)
    assert lookup_capability(legacy, RunEventStoreRegistry) is None
    with pytest.raises(CapabilityUnavailableError, match="RunEventStoreRegistry"):
        require_capability(legacy, RunEventStoreRegistry)


def test_lookup_ignores_an_unrelated_data_attribute():
    class Legacy:
        capability = "storage"

    assert lookup_capability(Legacy(), RunEventStoreRegistry) is None


def test_lookup_rejects_a_mismatched_handle_instead_of_reporting_absence():
    class BrokenHost:
        def capability(self, capability_type):
            return object()

    with pytest.raises(TypeError, match="object.*RunEventStoreRegistry"):
        require_capability(BrokenHost(), RunEventStoreRegistry)


def test_registry_double_offers_no_capabilities_by_default():
    registry = TestRegistry()
    assert isinstance(registry, ExtensionRegistry)
    assert isinstance(registry, CapabilityLookup)
    assert registry.run_event_store("demo", str) is False
    assert lookup_capability(registry, RunEventStoreRegistry) is None
    with pytest.raises(CapabilityUnavailableError, match="RunEventStoreRegistry") as exc:
        require_capability(registry, RunEventStoreRegistry)
    assert isinstance(exc.value, HostCapabilityError)
    assert exc.value.code == "CAPABILITY_UNAVAILABLE"


def test_registry_double_records_services_and_shares_store_registrations_with_the_legacy_hook():
    class Recovery(ExtensionService):
        pass

    registry = TestRegistry(run_event_stores=True)
    service = Recovery()
    registry.service(service)
    stores = require_capability(registry, RunEventStoreRegistry)
    assert stores.run_event_store("demo", str) is True
    with pytest.raises(ValueError, match="Duplicate.*demo"):
        registry.run_event_store("demo", int)
    assert registry.services == [service]
    assert registry.run_event_store_factories == {"demo": str}


def test_registry_double_can_supply_a_custom_capability():
    class RejectingStores:
        def run_event_store(self, name, factory):
            raise ValueError(f"Reserved name: {name}")

    registry = TestRegistry()
    registry.provide(RunEventStoreRegistry, RejectingStores())
    stores = require_capability(registry, RunEventStoreRegistry)
    with pytest.raises(ValueError, match="Reserved name: demo"):
        stores.run_event_store("demo", str)
    assert registry.run_event_store_factories == {}


def test_registry_double_records_document_converters_only_when_asked():
    assert lookup_capability(TestRegistry(), DocumentConverterRegistry) is None
    assert lookup_capability(TestRegistry(run_event_stores=True), DocumentConverterRegistry) is None

    registry = TestRegistry(document_converters=True)
    converters = require_capability(registry, DocumentConverterRegistry)
    assert converters.document_converter("demo", [".hwp", ".hwpx"], str) is None
    assert registry.document_converters == {"demo": ((".hwp", ".hwpx"), str)}
    with pytest.raises(ValueError, match="Duplicate.*demo"):
        converters.document_converter("demo", [".rtf"], str)
    with pytest.raises(ValueError, match=r"\.hwpx.*already"):
        converters.document_converter("other", [".odt", ".hwpx"], str)
    # As the host does: an install test must not pass what loading refuses.
    with pytest.raises(ValueError, match="'twice' lists a suffix twice"):
        converters.document_converter("twice", [".odt", ".odt"], str)
    assert list(registry.document_converters) == ["demo"]


def test_registry_double_works_with_only_the_contract_package_and_stdlib():
    import subprocess
    import sys
    from pathlib import Path

    package = Path(__file__).parent.parent / "packages" / "extension-api"
    script = """
import sys
sys.path.insert(0, sys.argv[1])
from deerflow_extension_api import DocumentConverterRegistry, RunEventStoreRegistry, TestRegistry, require_capability
registry = TestRegistry(run_event_stores=True, document_converters=True)
require_capability(registry, RunEventStoreRegistry).run_event_store("demo", str)
require_capability(registry, DocumentConverterRegistry).document_converter("demo", [".hwp"], str)
"""
    subprocess.run([sys.executable, "-I", "-S", "-c", script, str(package)], check=True)


def test_extension_service_contract_is_public_and_defaults_to_noop():
    class _Bare:
        pass

    deps = ExtensionRuntimeDeps()

    assert deps.app_store is None
    assert deps.session_factory is None
    assert deps.run_evidence_reader is None
    assert asyncio.run(ExtensionService.start(_Bare(), deps)) is None
    assert asyncio.run(ExtensionService.stop(_Bare())) is None
