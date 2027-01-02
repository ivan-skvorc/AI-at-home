"""Runtime precedence and caller filtering for managed subagents."""

from __future__ import annotations

import json
import time
from concurrent.futures import ThreadPoolExecutor

import pytest

from deerflow.config import runtime_settings, subagent_model_settings
from deerflow.config.subagents_config import CustomSubagentConfig, SubagentOverrideConfig, SubagentsAppConfig
from deerflow.persistence.managed_subagents import ManagedSubagentDefinition
from deerflow.subagents import registry


def _managed(name: str, *, enabled: bool = True) -> ManagedSubagentDefinition:
    return ManagedSubagentDefinition(
        name=name,
        description=f"Managed {name}",
        system_prompt=f"You are {name}.",
        enabled=enabled,
    )


def test_enabled_managed_definitions_join_runtime_catalog(monkeypatch):
    monkeypatch.setattr(registry, "_managed_definitions", lambda **_: [_managed("planner"), _managed("disabled", enabled=False)])
    config = SubagentsAppConfig()

    assert "planner" in registry.get_subagent_names(app_config=config)
    assert "disabled" not in registry.get_subagent_names(app_config=config)
    assert registry.get_subagent_config("planner", app_config=config).system_prompt == "You are planner."


def test_default_lead_catalog_preserves_builtin_defaults(monkeypatch):
    monkeypatch.setattr(registry, "_managed_definitions", lambda **_: [_managed("triager")])
    config = SubagentsAppConfig()

    # The fork's kinds (FORK.md §60) follow upstream's two built-ins.
    assert registry.get_subagent_names(app_config=config) == ["general-purpose", "bash", "reader", "planner", "reviewer", "coder", "triager"]

    general = registry.get_subagent_config("general-purpose", app_config=config)
    assert general is not None
    assert general.tools is None
    assert set(general.disallowed_tools or []) == {"task", "ask_clarification", "present_files"}
    assert general.model == "inherit"
    assert general.max_turns == 150
    assert general.timeout_seconds == 1800

    bash = registry.get_subagent_config("bash", app_config=config)
    assert bash is not None
    assert bash.tools == ["bash", "ls", "read_file", "write_file", "str_replace"]
    assert set(bash.disallowed_tools or []) == {"task", "ask_clarification", "present_files"}
    assert bash.model == "inherit"
    assert bash.max_turns == 60
    assert bash.timeout_seconds == 1800


def test_builtin_and_config_definitions_win_name_conflicts(monkeypatch):
    monkeypatch.setattr(registry, "_managed_definitions", lambda **_: [_managed("general-purpose"), _managed("reviewer")])
    config = SubagentsAppConfig(
        custom_agents={
            "reviewer": CustomSubagentConfig(description="Config reviewer", system_prompt="Config wins."),
        }
    )

    names = registry.get_subagent_names(app_config=config)
    assert names.count("general-purpose") == 1
    assert names.count("reviewer") == 1
    assert registry.get_subagent_config("reviewer", app_config=config).system_prompt == "Config wins."


def test_allowed_subagents_is_a_hard_runtime_filter(monkeypatch):
    monkeypatch.setattr(registry, "_managed_definitions", lambda **_: [_managed("planner"), _managed("writer")])
    config = SubagentsAppConfig()

    assert registry.get_subagent_names(app_config=config, allowed_subagents=[]) == []
    assert registry.get_subagent_names(app_config=config, allowed_subagents=["planner"]) == ["planner"]


def test_config_yaml_overrides_remain_explicitly_higher_priority(monkeypatch):
    monkeypatch.setattr(registry, "_managed_definitions", lambda **_: [_managed("planner")])
    config = SubagentsAppConfig(
        agents={"planner": SubagentOverrideConfig(model="configured-model", max_turns=12)},
    )

    resolved = registry.get_subagent_config("planner", app_config=config)
    assert resolved.model == "configured-model"
    assert resolved.max_turns == 12


@pytest.fixture
def settings_file(tmp_path, monkeypatch):
    """A real ``runtime_settings.json``; conftest hides the developer's from every test."""
    path = tmp_path / "runtime_settings.json"
    monkeypatch.setattr(runtime_settings, "_settings_path", lambda: path)
    monkeypatch.setattr(subagent_model_settings, "get_runtime_setting", runtime_settings.get_runtime_setting)
    runtime_settings.reset_cache_for_tests()
    yield path
    runtime_settings.reset_cache_for_tests()


def test_a_model_set_in_settings_reaches_only_the_built_in_kind(monkeypatch, settings_file):
    """An install's own agent took the name over, so the setting of the built-in is not about it (FORK.md §3, §60)."""
    monkeypatch.setattr(registry, "_managed_definitions", lambda **_: [_managed("coder")])
    for kind in ("reader", "reviewer", "coder", "general-purpose"):
        subagent_model_settings.set_subagent_model_setting(kind, {"model": "from-settings"})
    config = SubagentsAppConfig(
        custom_agents={"reviewer": CustomSubagentConfig(description="Config reviewer", system_prompt="Config wins.")},
        agents={"general-purpose": SubagentOverrideConfig(model="from-config")},
    )

    def model(kind):
        return registry.get_subagent_config(kind, app_config=config).model

    assert model("reader") == "from-settings"
    assert model("planner") == "inherit"
    assert model("general-purpose") == "from-config"
    assert model("reviewer") == model("coder") == "inherit"


def test_the_model_of_a_second_attempt_reaches_only_the_built_in_kind(monkeypatch, settings_file):
    """Off until someone sets it, and an install's own agent never gets one (FORK.md §60)."""
    assert registry.get_subagent_config("reader", app_config=SubagentsAppConfig()).escalate_to is None
    monkeypatch.setattr(registry, "_managed_definitions", lambda **_: [_managed("coder")])
    for kind in ("reader", "reviewer", "coder", "general-purpose"):
        subagent_model_settings.set_subagent_model_setting(kind, {"escalate_to": "premium"})
    config = SubagentsAppConfig(
        custom_agents={"reviewer": CustomSubagentConfig(description="Config reviewer", system_prompt="Config wins.")},
        agents={"general-purpose": SubagentOverrideConfig(model="from-config")},
    )
    resolved = {kind: registry.get_subagent_config(kind, app_config=config) for kind in ("reader", "reviewer", "coder", "general-purpose")}
    assert {kind: entry.escalate_to for kind, entry in resolved.items()} == {"reader": "premium", "reviewer": None, "coder": None, "general-purpose": "premium"}
    # Neither model depends on the other.
    assert (resolved["reader"].model, resolved["general-purpose"].model) == ("inherit", "from-config")


def test_a_model_setting_is_changed_and_cleared_by_kind(settings_file):
    runtime_settings.set_runtime_setting("other", 1)
    subagent_model_settings.set_subagent_model_setting("coder", {"model": "a"})
    assert subagent_model_settings.set_subagent_model_setting("reader", {"model": "b"}).model == "b"
    assert subagent_model_settings.get_subagent_model_setting("coder").model == "a"
    assert subagent_model_settings.set_subagent_model_setting("coder", {"model": None}).model is None
    assert json.loads(settings_file.read_text(encoding="utf-8")) == {"other": 1, "subagent_models": {"reader": {"model": "b"}}}
    subagent_model_settings.set_subagent_model_setting("reader", {"model": None})
    assert json.loads(settings_file.read_text(encoding="utf-8")) == {"other": 1}


@pytest.mark.parametrize("stored", ["a-string", {"coder": "a-string"}, {"coder": {"model": 5}}, {"coder": {"model": ""}}])
def test_an_invalid_stored_model_is_ignored_and_logged(settings_file, caplog, stored):
    settings_file.write_text(json.dumps({"subagent_models": stored}), encoding="utf-8")
    assert registry.get_subagent_config("coder", app_config=SubagentsAppConfig()).model == "inherit"
    assert "ERROR" in {record.levelname for record in caplog.records}


def test_managed_definitions_cache_reuses_and_invalidates_store_snapshot(monkeypatch):
    class FakeStore:
        def __init__(self):
            self.revision = 1
            self.definitions = [_managed("triager")]
            self.signature_calls = 0
            self.snapshot_calls = 0

        def signature(self):
            self.signature_calls += 1
            return self.revision

        def cache_identity(self):
            return "fake-managed-subagent-store"

        def snapshot(self):
            self.snapshot_calls += 1
            return self.revision, self.definitions

    store = FakeStore()
    config = SubagentsAppConfig()
    now = [100.0]
    registry._clear_managed_definitions_cache()
    monkeypatch.setattr(registry, "get_managed_subagent_store", lambda *_: store)
    monkeypatch.setattr(time, "monotonic", lambda: now[0])

    assert "triager" in registry.get_subagent_names(app_config=config)
    assert registry.get_subagent_config("triager", app_config=config).description == "Managed triager"
    assert store.signature_calls == 0
    assert store.snapshot_calls == 1

    now[0] += registry._MANAGED_SIGNATURE_TTL_SECONDS

    assert "triager" in registry.get_subagent_names(app_config=config)
    assert store.signature_calls == 1
    assert store.snapshot_calls == 1

    store.revision = 2
    store.definitions = [_managed("writer")]
    now[0] += registry._MANAGED_SIGNATURE_TTL_SECONDS

    assert "writer" in registry.get_subagent_names(app_config=config)
    assert "triager" not in registry.get_subagent_names(app_config=config)
    assert store.signature_calls == 2
    assert store.snapshot_calls == 2


def test_list_subagents_loads_managed_snapshot_once_per_ttl_window(monkeypatch):
    class FakeStore:
        def __init__(self):
            self.signature_calls = 0
            self.snapshot_calls = 0
            self.definitions = [_managed(f"worker-{index}") for index in range(25)]

        def signature(self):
            self.signature_calls += 1
            return 1

        def cache_identity(self):
            return "signature-ttl-managed-subagent-store"

        def snapshot(self):
            self.snapshot_calls += 1
            return 1, self.definitions

    store = FakeStore()
    config = SubagentsAppConfig()
    registry._clear_managed_definitions_cache()
    monkeypatch.setattr(registry, "get_managed_subagent_store", lambda *_: store)
    monkeypatch.setattr(time, "monotonic", lambda: 100.0)

    configs = registry.list_subagents(app_config=config)

    # Six built-ins (FORK.md §60) plus the 25 managed workers.
    assert len(configs) == 31
    assert store.signature_calls == 0
    assert store.snapshot_calls == 1


def test_managed_definitions_cache_serializes_concurrent_first_load(monkeypatch):
    class FakeStore:
        def __init__(self):
            self.signature_calls = 0
            self.snapshot_calls = 0

        def signature(self):
            self.signature_calls += 1
            return 1

        def cache_identity(self):
            return "concurrent-managed-subagent-store"

        def snapshot(self):
            self.snapshot_calls += 1
            return 1, [_managed("planner")]

    store = FakeStore()
    config = SubagentsAppConfig()
    registry._clear_managed_definitions_cache()
    monkeypatch.setattr(registry, "get_managed_subagent_store", lambda *_: store)
    monkeypatch.setattr(time, "monotonic", lambda: 100.0)

    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(lambda _: registry.get_subagent_names(app_config=config), range(16)))

    assert all("planner" in names for names in results)
    assert store.signature_calls == 0
    assert store.snapshot_calls == 1
