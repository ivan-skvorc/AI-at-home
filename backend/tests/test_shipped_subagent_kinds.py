"""The subagent kinds the fork ships beyond general-purpose and bash (FORK.md §60).

Pinned: each kind's tools are what its description promises (read-only kinds
cannot write, nothing can nest), every kind inherits the lead's model so an
install that sets nothing runs as before, a kind yields its name to a
definition an install already has while upstream's built-ins keep theirs, and
each kind's model-visible line stays short because every delegating request
on a 32K window pays for it. The reader works in the conversation's sandbox:
its empty skill list is about its prompt, and a second container could not see
what the lead left in the first.
"""

from __future__ import annotations

import importlib
import sys

import pytest
from langchain_core.language_models.fake_chat_models import FakeMessagesListChatModel
from langchain_core.messages import AIMessage, ToolMessage

from app.gateway.routers import subagents as router
from deerflow.config.app_config import AppConfig, reset_app_config, set_app_config
from deerflow.config.authorization_config import AuthorizationConfig, AuthorizationProviderConfig
from deerflow.config.model_config import ModelConfig
from deerflow.config.sandbox_config import SandboxConfig
from deerflow.config.skills_config import SkillsConfig
from deerflow.config.subagents_config import CustomSubagentConfig, SubagentOverrideConfig, SubagentsAppConfig
from deerflow.persistence.managed_subagents import ManagedSubagentDefinition
from deerflow.persistence.managed_subagents.file import FileManagedSubagentStore
from deerflow.subagents import registry
from deerflow.subagents.builtins import BUILTIN_SUBAGENTS, YIELDING_BUILTINS
from deerflow.utils.context_budget import estimate_tokens

KINDS = ("reader", "planner", "reviewer", "coder")
WRITE_TOOLS = {"write_file", "str_replace"}
NESTING = {"task", "ask_clarification", "present_files"}


def _managed(name: str, *, enabled: bool = True) -> ManagedSubagentDefinition:
    return ManagedSubagentDefinition(name=name, description=f"Managed {name}", system_prompt=f"You are the install's {name}.", enabled=enabled)


def test_the_kinds_ship_after_the_upstream_two_and_only_they_yield():
    assert list(BUILTIN_SUBAGENTS) == ["general-purpose", "bash", *KINDS]
    assert YIELDING_BUILTINS == frozenset(KINDS)


@pytest.mark.parametrize("name", KINDS)
def test_each_kind_inherits_the_model_and_cannot_nest(name):
    config = BUILTIN_SUBAGENTS[name]
    assert config.name == name
    assert config.model == "inherit"
    assert NESTING <= set(config.disallowed_tools or [])
    assert config.tools is not None, "a kind lists its tools; inheriting all of them would undo its promise"


@pytest.mark.parametrize("name", ["reader", "planner"])
def test_read_only_kinds_have_no_write_or_shell_tools(name):
    tools = set(BUILTIN_SUBAGENTS[name].tools)
    assert not tools & (WRITE_TOOLS | {"bash"})
    assert {"read_file", "grep", "glob"} <= tools


def test_the_reviewer_may_run_checks_but_never_edit():
    reviewer = BUILTIN_SUBAGENTS["reviewer"]
    assert "bash" in reviewer.tools
    assert not set(reviewer.tools) & WRITE_TOOLS
    assert WRITE_TOOLS <= set(reviewer.disallowed_tools)


def test_the_coder_has_the_file_tools_and_bash():
    assert {"bash", "read_file", "write_file", "str_replace"} <= set(BUILTIN_SUBAGENTS["coder"].tools)


@pytest.mark.parametrize("name", KINDS)
def test_the_line_the_lead_sees_stays_short(name):
    # The lead renders the first line on every delegating request; together the
    # four lines cost the 32K context-fit check about 80 tokens (FORK.md §60).
    first_line = BUILTIN_SUBAGENTS[name].description.split("\n")[0]
    assert estimate_tokens(first_line) <= 25, first_line


def test_a_fresh_install_lists_every_kind_once(monkeypatch):
    monkeypatch.setattr(registry, "_managed_definitions", lambda **_: [])
    names = registry.get_subagent_names(app_config=SubagentsAppConfig())
    assert names == ["general-purpose", "bash", *KINDS]
    assert registry.get_subagent_config("coder", app_config=SubagentsAppConfig()).system_prompt == BUILTIN_SUBAGENTS["coder"].system_prompt


def test_an_installs_config_definition_keeps_a_kind_name(monkeypatch):
    monkeypatch.setattr(registry, "_managed_definitions", lambda **_: [])
    # Global defaults that rewrite built-ins, so the assertion below can fail.
    config = SubagentsAppConfig(max_turns=99, timeout_seconds=111, custom_agents={"coder": CustomSubagentConfig(description="Our coder", system_prompt="House rules.", max_turns=7, timeout_seconds=42)})

    resolved = registry.get_subagent_config("coder", app_config=config)

    assert resolved.system_prompt == "House rules."
    # It is the install's definition, so the global built-in defaults do not rewrite it.
    assert (resolved.max_turns, resolved.timeout_seconds) == (7, 42)
    assert registry.get_subagent_config("planner", app_config=config).max_turns == 99, "the global default still reaches a kind that did not yield"
    assert registry.get_subagent_names(app_config=config).count("coder") == 1


def test_an_installs_enabled_managed_definition_keeps_a_kind_name_and_a_disabled_one_does_not(monkeypatch):
    monkeypatch.setattr(registry, "_managed_definitions", lambda **_: [_managed("reader"), _managed("planner", enabled=False)])
    config = SubagentsAppConfig()

    assert registry.get_subagent_config("reader", app_config=config).system_prompt == "You are the install's reader."
    assert registry.get_subagent_config("planner", app_config=config).system_prompt == BUILTIN_SUBAGENTS["planner"].system_prompt
    names = registry.get_subagent_names(app_config=config)
    assert names.count("reader") == 1 and names.count("planner") == 1


def test_upstream_builtins_still_win_their_names(monkeypatch):
    monkeypatch.setattr(registry, "_managed_definitions", lambda **_: [_managed("bash")])
    config = SubagentsAppConfig(custom_agents={"general-purpose": CustomSubagentConfig(description="x", system_prompt="Must not win.")})

    assert registry.get_subagent_config("general-purpose", app_config=config).system_prompt == BUILTIN_SUBAGENTS["general-purpose"].system_prompt
    assert registry.get_subagent_config("bash", app_config=config).system_prompt == BUILTIN_SUBAGENTS["bash"].system_prompt


@pytest.fixture
def gateway(tmp_path, monkeypatch):
    monkeypatch.setenv("DEER_FLOW_HOME", str(tmp_path))
    monkeypatch.setattr("deerflow.config.paths._paths", None)
    store = FileManagedSubagentStore()
    monkeypatch.setattr(router, "get_managed_subagent_store", lambda *_: store)
    yield store
    reset_app_config()


def _admin():
    from types import SimpleNamespace

    return SimpleNamespace(state=SimpleNamespace(user=SimpleNamespace(system_role="admin")))


@pytest.mark.asyncio
async def test_settings_marks_the_shadowed_kind_not_the_installs_definition(gateway):
    gateway.create(_managed("reviewer"))
    set_app_config(
        AppConfig(
            sandbox=SandboxConfig(use="deerflow.sandbox.local:LocalSandboxProvider"),
            subagents=SubagentsAppConfig(custom_agents={"coder": CustomSubagentConfig(description="Our coder", system_prompt="House rules.")}),
        )
    )

    catalog = await router.list_subagents(_admin())
    flags = {(item.name, item.source): item.conflict for item in catalog.subagents}

    assert flags[("coder", "builtin")] is True
    assert flags[("coder", "config")] is False
    assert flags[("reviewer", "builtin")] is True
    assert flags[("reviewer", "managed")] is False
    assert flags[("planner", "builtin")] is False


@pytest.mark.asyncio
async def test_an_admin_can_replace_a_kind_but_not_an_upstream_builtin(gateway):
    from fastapi import HTTPException

    set_app_config(AppConfig(sandbox=SandboxConfig(use="deerflow.sandbox.local:LocalSandboxProvider")))

    created = await router.create_managed_subagent(_admin(), router.ManagedSubagentCreateRequest(name="planner", description="Ours", system_prompt="Plan our way."))
    assert created.name == "planner"

    with pytest.raises(HTTPException) as excinfo:
        await router.create_managed_subagent(_admin(), router.ManagedSubagentCreateRequest(name="bash", description="Ours", system_prompt="No."))
    assert excinfo.value.status_code == 409


def _lead_line(name: str, *, bash_available: bool) -> str:
    from deerflow.agents.lead_agent.prompt import _build_available_subagents_description

    block = _build_available_subagents_description([name], bash_available)
    return next(line for line in block.splitlines() if line.startswith(f"- **{name}**"))


@pytest.mark.parametrize("name", ["coder", "reviewer"])
def test_a_kind_that_needs_a_shell_says_so_when_none_is_bound(monkeypatch, name):
    monkeypatch.setattr(registry, "_managed_definitions", lambda **_: [])
    monkeypatch.setattr(registry, "_resolve_subagents_app_config", lambda app_config=None: SubagentsAppConfig())

    assert "No shell in this run" in _lead_line(name, bash_available=False)
    assert "No shell" not in _lead_line(name, bash_available=True)
    assert "Without `bash` among your tools" in BUILTIN_SUBAGENTS[name].system_prompt


def test_read_only_kinds_and_an_installs_own_definition_get_no_shell_line(monkeypatch):
    monkeypatch.setattr(registry, "_managed_definitions", lambda **_: [])
    custom = SubagentsAppConfig(custom_agents={"coder": CustomSubagentConfig(description="Our coder", system_prompt="House rules.")})
    monkeypatch.setattr(registry, "_resolve_subagents_app_config", lambda app_config=None: custom)

    assert "No shell" not in _lead_line("reader", bash_available=False)
    assert _lead_line("coder", bash_available=False) == "- **coder**: Our coder"


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("overrides", "thread_mounts", "same_sandbox"),
    [
        ({}, True, True),
        # An external `base_url` sandbox cannot give a second view at all.
        ({}, False, True),
        ({"agents": {"reader": SubagentOverrideConfig(skills=["alpha"])}}, True, False),
        ({"custom_agents": {"reader": CustomSubagentConfig(description="Ours", system_prompt="Read.", skills=[])}}, True, False),
        # A skill policy decides which skill files a run may open, so its view stays apart.
        ({"authorized": True}, True, False),
    ],
    ids=["shipped", "shipped-external-sandbox", "own-skill-list", "own-definition", "skill-authorization"],
)
async def test_the_shipped_reader_works_in_the_leads_sandbox(tmp_path, monkeypatch, overrides, thread_mounts, same_sandbox):
    from deerflow import subagents
    from deerflow.config.paths import get_paths
    from deerflow.sandbox.local.local_sandbox_provider import LocalSandboxProvider
    from deerflow.sandbox.sandbox_provider import reset_sandbox_provider, set_sandbox_provider
    from deerflow.sandbox.tools import bash_tool, read_file_tool, write_file_tool

    # The suite stubs the executor module; this test needs the real assembly.
    monkeypatch.setattr(subagents, "executor", None, raising=False)
    monkeypatch.delitem(sys.modules, "deerflow.subagents.executor", raising=False)
    executor_module = importlib.import_module("deerflow.subagents.executor")

    class ReadModel(FakeMessagesListChatModel):
        def bind_tools(self, tools, **kwargs):
            return self

    handoff = "/mnt/user-data/workspace/handoff.txt"
    replies = [AIMessage(content="", tool_calls=[{"name": "read_file", "args": {"path": handoff}, "id": "handoff"}]), AIMessage(content="Done")]
    monkeypatch.setattr(executor_module, "create_chat_model", lambda **_: ReadModel(responses=replies))
    monkeypatch.setattr(registry, "_managed_definitions", lambda **_: [])
    monkeypatch.setenv("DEER_FLOW_HOME", str(tmp_path))
    monkeypatch.setattr("deerflow.config.paths._paths", None)
    monkeypatch.setattr(LocalSandboxProvider, "uses_thread_data_mounts", thread_mounts)
    skill = tmp_path / "skills" / "public" / "alpha" / "SKILL.md"
    skill.parent.mkdir(parents=True)
    skill.write_text("---\nname: alpha\ndescription: Alpha.\n---\nBody.\n", encoding="utf-8")
    app_config = AppConfig(
        models=[ModelConfig(name="test-model", use="langchain_openai:ChatOpenAI", model="test-model")],
        sandbox=SandboxConfig(use="deerflow.sandbox.local:LocalSandboxProvider"),
        skills=SkillsConfig(path=str(tmp_path / "skills")),
        subagents=SubagentsAppConfig(**{key: value for key, value in overrides.items() if key != "authorized"}),
        authorization=AuthorizationConfig(
            enabled=overrides.get("authorized", False),
            provider=AuthorizationProviderConfig(
                use="deerflow.authz.rbac:RbacAuthorizationProvider",
                config={"roles": {"user": {kind: {"allow": "*"} for kind in ("tools", "models", "sandbox", "skills")}}},
            ),
        ),
    )
    set_app_config(app_config)
    get_paths().ensure_thread_dirs("thread-1", user_id="alice")
    (get_paths().sandbox_work_dir("thread-1", user_id="alice") / "handoff.txt").write_text("from the lead", encoding="utf-8")
    provider = LocalSandboxProvider()
    set_sandbox_provider(provider)
    try:
        lead_sandbox = provider.acquire("thread-1", user_id="alice")
        executor = executor_module.SubagentExecutor(
            config=registry.get_subagent_config("reader", app_config=app_config),
            tools=[bash_tool, read_file_tool, write_file_tool],
            app_config=app_config,
            parent_model="test-model",
            sandbox_state={"sandbox_id": lead_sandbox},
            thread_id="thread-1",
            user_id="alice",
        )
        state, tools, deferred = await executor._build_initial_state("Read the handoff.")
        agent = await executor._create_agent(tools=tools, deferred_setup=deferred)
        result = await agent.ainvoke(state, config={"recursion_limit": 100}, context={"thread_id": "thread-1", "user_id": "alice", "is_subagent": True})

        read = next(message for message in result["messages"] if isinstance(message, ToolMessage))
        assert (read.status, read.content) == ("success", "from the lead")
        assert (result["sandbox"]["sandbox_id"] == lead_sandbox) is same_sandbox
        if same_sandbox:
            # The lead's files, but none of its skills and no way to write.
            assert executor._available_skill_names == set()
            assert {tool.name for tool in tools} == {"read_file"}
    finally:
        reset_sandbox_provider()
        reset_app_config()
