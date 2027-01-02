"""Gateway catalog visibility and administrator write boundaries."""

from __future__ import annotations

import asyncio
import threading
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from app.gateway.routers import subagents as router
from deerflow.config import runtime_settings, subagent_model_settings
from deerflow.config.app_config import AppConfig, reset_app_config, set_app_config
from deerflow.config.model_config import ModelConfig
from deerflow.config.sandbox_config import SandboxConfig
from deerflow.config.subagents_config import CustomSubagentConfig, SubagentOverrideConfig, SubagentsAppConfig
from deerflow.persistence.managed_subagents.file import FileManagedSubagentStore

pytestmark = pytest.mark.asyncio


def _request(role: str):
    return SimpleNamespace(state=SimpleNamespace(user=SimpleNamespace(system_role=role)))


@pytest.fixture(autouse=True)
def _environment(tmp_path, monkeypatch):
    monkeypatch.setenv("DEER_FLOW_HOME", str(tmp_path))
    monkeypatch.setattr("deerflow.config.paths._paths", None)
    set_app_config(AppConfig(sandbox=SandboxConfig(use="deerflow.sandbox.local:LocalSandboxProvider")))
    store = FileManagedSubagentStore()
    monkeypatch.setattr(router, "get_managed_subagent_store", lambda *_: store)
    yield
    reset_app_config()


@pytest.fixture
def kind_models(monkeypatch):
    """Two configured models, a real settings file, and a coder of the install's own."""
    monkeypatch.setattr(subagent_model_settings, "get_runtime_setting", runtime_settings.get_runtime_setting)
    runtime_settings.reset_cache_for_tests()
    set_app_config(
        AppConfig(
            sandbox=SandboxConfig(use="deerflow.sandbox.local:LocalSandboxProvider"),
            models=[ModelConfig(name=name, use="x:Y", model=name) for name in ("cheap", "premium")],
            subagents=SubagentsAppConfig(
                custom_agents={"coder": CustomSubagentConfig(description="The install's coder", system_prompt="Code.")},
                agents={"bash": SubagentOverrideConfig(model="premium")},
            ),
        )
    )
    yield
    runtime_settings.reset_cache_for_tests()


async def _builtin_rows():
    return {item.name: item for item in (await router.list_subagents(_request("user"))).subagents if item.source == "builtin"}


async def test_an_admin_sets_and_clears_the_model_of_a_built_in_kind(kind_models):
    """Fork: the model per kind is stored outside config.yaml, which the Web UI never rewrites (FORK.md §3)."""
    saved = await router.set_subagent_kind_model("reader", _request("admin"), router.SubagentKindModelRequest(model="cheap"))
    assert (saved.name, saved.source, saved.model_setting) == ("reader", "builtin", "cheap")
    # The definition is unchanged, so the page can say what "not set" means.
    assert saved.model == "inherit"
    await router.set_subagent_kind_model("general-purpose", _request("admin"), router.SubagentKindModelRequest(model="premium"))
    rows = await _builtin_rows()
    assert {name: row.model_setting for name, row in rows.items() if row.model_setting} == {"reader": "cheap", "general-purpose": "premium"}

    cleared = await router.set_subagent_kind_model("reader", _request("admin"), router.SubagentKindModelRequest(model=None))
    assert cleared.model_setting is None
    assert (await _builtin_rows())["general-purpose"].model_setting == "premium"


async def test_the_model_of_a_second_attempt_is_set_apart_from_the_first(kind_models):
    """Each picker sends its own field, so setting one must not clear the other (FORK.md §60)."""
    assert all(row.escalate_to is None for row in (await _builtin_rows()).values())
    await router.set_subagent_kind_model("reader", _request("admin"), router.SubagentKindModelRequest(model="cheap"))
    saved = await router.set_subagent_kind_model("reader", _request("admin"), router.SubagentKindModelRequest(escalate_to="premium"))
    assert (saved.model_setting, saved.escalate_to) == ("cheap", "premium")
    await router.set_subagent_kind_model("reader", _request("admin"), router.SubagentKindModelRequest(model=None))
    row = (await _builtin_rows())["reader"]
    assert (row.model_setting, row.escalate_to) == (None, "premium")
    await router.set_subagent_kind_model("reader", _request("admin"), router.SubagentKindModelRequest(escalate_to=None))
    assert (await _builtin_rows())["reader"].escalate_to is None

    # config.yaml names the first model of this kind and says nothing about a second one.
    assert (await router.set_subagent_kind_model("bash", _request("admin"), router.SubagentKindModelRequest(escalate_to="cheap"))).escalate_to == "cheap"


@pytest.mark.parametrize(
    ("name", "role", "model", "status"),
    [("reader", "user", "cheap", 403), ("researcher", "admin", "cheap", 404), ("coder", "admin", "cheap", 409), ("reader", "admin", "unknown", 422)],
    ids=["not an admin", "not a built-in kind", "the install's own agent", "unknown model"],
)
async def test_a_second_model_that_cannot_apply_to_a_kind_is_refused(kind_models, name, role, model, status):
    with pytest.raises(HTTPException) as excinfo:
        await router.set_subagent_kind_model(name, _request(role), router.SubagentKindModelRequest(escalate_to=model))
    assert excinfo.value.status_code == status
    assert all(row.escalate_to is None for row in (await _builtin_rows()).values())


async def test_an_empty_model_change_is_refused():
    with pytest.raises(ValidationError, match="Set model or escalate_to"):
        router.SubagentKindModelRequest()


async def test_the_catalog_says_when_a_kinds_own_model_is_gone(kind_models):
    """The browser's model list leaves out what the user may not choose, so only the server knows a name is gone."""
    subagent_model_settings.set_subagent_model_setting("reader", {"model": "retired"})
    subagent_model_settings.set_subagent_model_setting("planner", {"model": "cheap"})
    # config.yaml wins for this kind, so the stale name behind it does not matter.
    subagent_model_settings.set_subagent_model_setting("bash", {"model": "retired"})
    assert {name for name, row in (await _builtin_rows()).items() if row.model_missing} == {"reader"}


@pytest.mark.parametrize(
    ("name", "role", "model", "status"),
    [
        ("reader", "user", "cheap", 403),
        ("researcher", "admin", "cheap", 404),
        ("coder", "admin", "cheap", 409),
        ("bash", "admin", "cheap", 409),
        ("reader", "admin", "unknown", 422),
        ("reader", "admin", "inherit", 422),
    ],
    ids=["not an admin", "not a built-in kind", "the install's own agent", "set in config.yaml", "unknown model", "not a model name"],
)
async def test_a_model_that_cannot_apply_to_a_kind_is_refused(kind_models, name, role, model, status):
    with pytest.raises(HTTPException) as excinfo:
        await router.set_subagent_kind_model(name, _request(role), router.SubagentKindModelRequest(model=model))
    assert excinfo.value.status_code == status
    assert all(row.model_setting is None for row in (await _builtin_rows()).values())


@pytest.mark.parametrize("operation", ["create", "update", "delete"])
async def test_managed_subagent_writes_route_through_mutation_drain(monkeypatch, operation):
    definition = router.ManagedSubagentDefinition(
        name="planner",
        description="Plans work",
        system_prompt="Plan the work.",
    )

    class Store:
        def create(self, value):
            return value

        def get(self, name):
            assert name == "planner"
            return definition

        def update(self, value):
            return value

        def delete(self, name):
            assert name == "planner"
            return True

    store = Store()
    calls: list[tuple[object, tuple[object, ...]]] = []

    async def drained(action, func, expected_errors=(), /, *args, **kwargs):
        calls.append((func, args))
        return func(*args, **kwargs)

    monkeypatch.setattr(router, "get_managed_subagent_store", lambda *_: store)
    monkeypatch.setattr(router, "run_drained_write", drained)

    if operation == "create":
        await router.create_managed_subagent(
            _request("admin"),
            router.ManagedSubagentCreateRequest(
                name="planner",
                description="Plans work",
                system_prompt="Plan the work.",
            ),
        )
        expected = store.create
    elif operation == "update":
        await router.update_managed_subagent(
            "planner",
            _request("admin"),
            router.ManagedSubagentUpdateRequest(enabled=False),
        )
        expected = store.update
    else:
        await router.delete_managed_subagent("planner", _request("admin"))
        expected = store.delete

    assert len(calls) == 1
    assert calls[0][0] == expected


async def test_create_managed_subagent_drains_started_write_across_repeated_cancellation(monkeypatch):
    started = threading.Event()
    release = threading.Event()

    class Store:
        def create(self, _definition):
            started.set()
            assert release.wait(timeout=10)

    monkeypatch.setattr(router, "get_managed_subagent_store", lambda *_: Store())

    task = asyncio.create_task(
        router.create_managed_subagent(
            _request("admin"),
            router.ManagedSubagentCreateRequest(
                name="planner",
                description="Plans work",
                system_prompt="Plan the work.",
            ),
        )
    )
    try:
        assert await asyncio.to_thread(started.wait, 10)
        task.cancel()
        await asyncio.sleep(0.05)
        task.cancel()
        await asyncio.sleep(0.05)
        assert not task.done()

        release.set()
        with pytest.raises(asyncio.CancelledError):
            await task
    finally:
        release.set()
        if not task.done():
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)


async def test_admin_can_create_update_and_delete_managed_subagent():
    created = await router.create_managed_subagent(
        _request("admin"),
        router.ManagedSubagentCreateRequest(
            name="planner",
            description="Plans creative work",
            system_prompt="You are a creative planner.",
            thinking_enabled=True,
            reasoning_effort="xhigh",
        ),
    )
    assert created.source == "managed"
    assert created.system_prompt == "You are a creative planner."
    assert created.thinking_enabled is True
    assert created.reasoning_effort == "xhigh"

    updated = await router.update_managed_subagent(
        "planner",
        _request("admin"),
        router.ManagedSubagentUpdateRequest(enabled=False, thinking_enabled=False, reasoning_effort=None),
    )
    assert updated.enabled is False
    assert updated.thinking_enabled is False
    assert updated.reasoning_effort is None

    await router.delete_managed_subagent("planner", _request("admin"))
    with pytest.raises(HTTPException) as excinfo:
        await router.delete_managed_subagent("planner", _request("admin"))
    assert excinfo.value.status_code == 404


async def test_ordinary_user_can_list_but_cannot_read_prompts_or_write():
    set_app_config(
        AppConfig(
            sandbox=SandboxConfig(use="deerflow.sandbox.local:LocalSandboxProvider"),
            subagents=SubagentsAppConfig(
                custom_agents={
                    "config-worker": CustomSubagentConfig(
                        description="Configured worker",
                        system_prompt="Secret config prompt.",
                    )
                }
            ),
        )
    )
    await router.create_managed_subagent(
        _request("admin"),
        router.ManagedSubagentCreateRequest(
            name="writer",
            description="Writes copy",
            system_prompt="Secret worker prompt.",
        ),
    )

    catalog = await router.list_subagents(_request("user"))
    assert {item.source for item in catalog.subagents} == {
        "builtin",
        "config",
        "managed",
    }
    assert all(item.system_prompt is None for item in catalog.subagents)

    with pytest.raises(HTTPException) as excinfo:
        await router.update_managed_subagent(
            "writer",
            _request("user"),
            router.ManagedSubagentUpdateRequest(enabled=False),
        )
    assert excinfo.value.status_code == 403

    with pytest.raises(HTTPException) as excinfo:
        await router.create_managed_subagent(
            _request("user"),
            router.ManagedSubagentCreateRequest(
                name="planner",
                description="Plans work",
                system_prompt="Plan the work.",
            ),
        )
    assert excinfo.value.status_code == 403

    with pytest.raises(HTTPException) as excinfo:
        await router.delete_managed_subagent("writer", _request("user"))
    assert excinfo.value.status_code == 403


async def test_read_redaction_and_write_authorization_share_admin_fallback(monkeypatch):
    await router.create_managed_subagent(
        _request("admin"),
        router.ManagedSubagentCreateRequest(
            name="writer",
            description="Writes copy",
            system_prompt="Admin-visible worker prompt.",
        ),
    )
    request_without_middleware_user = SimpleNamespace(state=SimpleNamespace())

    async def resolve_admin(_request):
        return SimpleNamespace(system_role="admin")

    monkeypatch.setattr("app.gateway.deps.get_current_user_from_request", resolve_admin)

    catalog = await router.list_subagents(request_without_middleware_user)
    writer = next(item for item in catalog.subagents if item.name == "writer")
    assert writer.system_prompt == "Admin-visible worker prompt."

    updated = await router.update_managed_subagent(
        "writer",
        request_without_middleware_user,
        router.ManagedSubagentUpdateRequest(enabled=False),
    )
    assert updated.enabled is False


async def test_builtin_name_is_rejected_at_create():
    with pytest.raises(HTTPException) as excinfo:
        await router.create_managed_subagent(
            _request("admin"),
            router.ManagedSubagentCreateRequest(
                name="general-purpose",
                description="Duplicate",
                system_prompt="Duplicate.",
            ),
        )
    assert excinfo.value.status_code == 409


async def test_config_name_is_rejected_at_create():
    set_app_config(
        AppConfig(
            sandbox=SandboxConfig(use="deerflow.sandbox.local:LocalSandboxProvider"),
            subagents=SubagentsAppConfig(
                custom_agents={
                    "planner": CustomSubagentConfig(
                        description="Config planner",
                        system_prompt="Config owns this name.",
                    )
                }
            ),
        )
    )

    with pytest.raises(HTTPException) as excinfo:
        await router.create_managed_subagent(
            _request("admin"),
            router.ManagedSubagentCreateRequest(
                name="planner",
                description="Duplicate",
                system_prompt="Duplicate.",
            ),
        )
    assert excinfo.value.status_code == 409


async def test_catalog_marks_config_definition_shadowed_by_builtin_as_conflict():
    set_app_config(
        AppConfig(
            sandbox=SandboxConfig(use="deerflow.sandbox.local:LocalSandboxProvider"),
            subagents=SubagentsAppConfig(
                custom_agents={
                    "general-purpose": CustomSubagentConfig(
                        description="Shadowed config worker",
                        system_prompt="This definition must not win.",
                    )
                }
            ),
        )
    )

    catalog = await router.list_subagents(_request("admin"))
    same_name = [item for item in catalog.subagents if item.name == "general-purpose"]

    assert [(item.source, item.conflict) for item in same_name] == [
        ("builtin", False),
        ("config", True),
    ]


@pytest.mark.parametrize("operation", ["update", "delete"])
async def test_invalid_path_name_returns_422(operation: str):
    with pytest.raises(HTTPException) as excinfo:
        if operation == "update":
            await router.update_managed_subagent(
                "../planner",
                _request("admin"),
                router.ManagedSubagentUpdateRequest(enabled=False),
            )
        else:
            await router.delete_managed_subagent("../planner", _request("admin"))
    assert excinfo.value.status_code == 422


@pytest.mark.parametrize("name", ["nul", "NUL", "Nul", "con", "prn", "aux", "com1", "lpt9"])
async def test_create_managed_subagent_rejects_windows_reserved_names(name: str):
    with pytest.raises(HTTPException) as excinfo:
        await router.create_managed_subagent(
            _request("admin"),
            router.ManagedSubagentCreateRequest(
                name=name,
                description="Reserved name",
                system_prompt="Should fail.",
            ),
        )
    assert excinfo.value.status_code == 422
    assert "reserved Windows device name" in str(excinfo.value.detail)


@pytest.mark.parametrize("name", ["nul", "con", "com1"])
async def test_delete_managed_subagent_allows_windows_reserved_names(name: str):
    with pytest.raises(HTTPException) as excinfo:
        await router.delete_managed_subagent(name, _request("admin"))
    assert excinfo.value.status_code == 404
