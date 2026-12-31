"""The CAD design page ships installed and enabled (FORK.md §58).

``support/bundled_extension.py`` says which places must agree. Migration 78 of
``scripts/config_upgrade.py`` hands the record to an existing install
(migration 79 later drops its retired ``max_source_bytes`` key).

The page's ``ui/`` imports cad-preview's ``ui/`` by relative path, so the
snapshot must sit beside the cad-preview snapshot as the examples do.
"""

from __future__ import annotations

import re

import pytest
from support.bundled_extension import (
    EXAMPLES,
    REPO_ROOT,
    SNAPSHOTS,
    check_any_packaged_file_rebuilds_the_installed_copy,
    check_backend_installs_snapshot,
    check_migration_delivers_record,
    check_snapshot_matches_example,
    check_upgrade_adds_record_once,
    check_upgrade_keeps_the_operators_record,
    shipped_example,
)

from deerflow.extensions.loader import ExtensionSpec, load_extensions

PACKAGE = "deerflow-extension-cad-design"
MIGRATION = 78
RECORD = {
    "name": "cad-design",
    "package": "deerflow-extension-cad-design",
    "use": "deerflow_extension_cad_design:install",
    "enabled": True,
    "required": False,
    "config": {"enabled": True, "storage_path": "cad-design/designs.sqlite"},
}


def test_the_installed_snapshot_matches_the_example_source():
    snapshot = check_snapshot_matches_example(PACKAGE)
    # The browser bundle is built, not installed: the snapshot carries it.
    assert "deerflow_extension_cad_design/static/dist/index.mjs" in snapshot
    # The relative imports of cad-preview's viewer modules resolve inside the snapshot tree.
    assert (SNAPSHOTS / "deerflow-extension-cad-preview" / "ui" / "mesh.js").is_file()


def test_the_backend_installs_it_from_the_snapshot_on_every_host():
    # Pure Python plus a prebuilt browser bundle: no platform has a reason to skip it.
    assert check_backend_installs_snapshot(PACKAGE) is None


def test_a_pull_that_changes_only_the_bundle_rebuilds_the_installed_copy():
    check_any_packaged_file_rebuilds_the_installed_copy(PACKAGE)


def test_a_design_run_asks_for_the_chats_step_budget():
    """``DESIGN_RUN_STEPS`` is the frontend's ``THREAD_RUN_RECURSION_LIMIT``: a mode gets as many steps on the Designs page as in the chat."""
    from deerflow_extension_cad_design.actions import DESIGN_RUN_STEPS

    hooks = (REPO_ROOT / "frontend" / "src" / "core" / "threads" / "hooks.ts").read_text(encoding="utf-8")
    (chat,) = re.findall(r"^export const THREAD_RUN_RECURSION_LIMIT = ([0-9_]+);$", hooks, flags=re.MULTILINE)
    assert DESIGN_RUN_STEPS == int(chat.replace("_", ""))


def test_the_brief_names_an_edit_tool_the_loop_detector_counts_as_progress():
    """The design brief's edit tool is one ``LoopDetectionMiddleware`` re-arms on (item 79 G2).

    The detector counts only its workspace edit tools as progress (FORK.md §42),
    so a design run whose model edits ``model.scad`` through bash repeats the
    same cadkit command and is told to wrap up after a few versions. The brief
    names the tool; a rename on either side would quietly undo that.
    """
    from deerflow_extension_cad_design.notes import DESIGN_BRIEF

    from deerflow.agents.middlewares.loop_detection_middleware import _WORKSPACE_EDIT_TOOLS

    (named,) = re.findall(r"^- Edit \S+ in place with (\w+), not bash\.$", DESIGN_BRIEF, flags=re.MULTILINE)
    assert named in _WORKSPACE_EDIT_TOOLS


def _js_regex(source: str, name: str) -> re.Pattern[str]:
    """A regex literal the page declares (``const NAME =\n  /.../;``), compiled with Python's ``re``."""
    (literal,) = re.findall(rf"const {name} =\s*/(.+)/;$", source, flags=re.MULTILINE)
    return re.compile(literal)


def test_the_notice_folds_the_workers_step_limit_sentence_into_its_own_line():
    """``ui/outcomes.js`` matches the messages ``_recursion_capped_message`` writes.

    The notice says the host's opening sentence in its own line, with the
    limit, and its closing sentence in the page's language; a reworded worker
    message would show both twice.
    """
    from deerflow.runtime.runs.worker import _recursion_capped_message

    source = (EXAMPLES / PACKAGE / "ui" / "outcomes.js").read_text(encoding="utf-8")
    capped, continue_ = _js_regex(source, "HOST_CAPPED"), _js_regex(source, "HOST_CONTINUE")
    unpresented = {"produced_paths": ["/mnt/user-data/outputs/notes.md"], "matched_paths": []}
    for limit, delivery, number, rest in (
        (1000, None, "1000", ""),
        (250, unpresented, "250", "Created but not presented: /mnt/user-data/outputs/notes.md."),
        (None, None, None, ""),
    ):
        reason = continue_.sub("", _recursion_capped_message(limit, delivery))
        sentence = capped.match(reason)
        assert sentence, reason
        assert (sentence.group(1), reason[sentence.end() :]) == (number, rest)


def test_the_shipped_record_loads_with_its_page_middleware_and_sandbox_service(tmp_path, monkeypatch):
    monkeypatch.setenv("DEER_FLOW_HOME", str(tmp_path))
    (record,) = [entry for entry in shipped_example()["plugins"] if entry["name"] == "cad-design"]
    assert record == RECORD

    loaded, diagnostics = load_extensions([ExtensionSpec(**record)])

    assert not diagnostics, diagnostics
    ((_, contribution),) = loaded.plugins
    assert (contribution.namespace, contribution.enabled) == ("cad-design", True)
    assert contribution.frontend.module == "cad-design"
    # The model works with the container's bash and the page reads through the host:
    # no plugin tool and no contributed route, so the Gateway serves no design file.
    assert contribution.tools == ()
    assert not loaded.routers
    actions = {action.name for action in contribution.backend}
    assert {"list_designs", "get_design", "prompt", "messages", "run_status"} <= actions
    assert not {"save_version", "report_render", "repair", "finalize"} & actions
    assert len(loaded.middleware_contributors) == 1
    # The service that reads HostPolicySnapshot.sandbox_container when the Gateway starts.
    assert len(loaded.services) == 1
    # The design store and the detailed log are created on first use, not at startup.
    assert not (tmp_path / "cad-design").exists()


def test_a_record_from_before_migration_79_still_loads(tmp_path, monkeypatch):
    """An install that has not upgraded its config yet still carries max_source_bytes."""
    monkeypatch.setenv("DEER_FLOW_HOME", str(tmp_path))
    old = {**RECORD, "config": {**RECORD["config"], "max_source_bytes": 65536}}

    loaded, diagnostics = load_extensions([ExtensionSpec(**old)])

    assert not diagnostics, diagnostics
    assert len(loaded.plugins) == 1


@pytest.mark.asyncio
async def test_the_sandbox_service_reads_the_host_mode_the_gateway_projects(tmp_path, monkeypatch):
    """start_services hands the service project_host_policy(app_config); get_design reports it as container."""
    from types import SimpleNamespace

    from deerflow.config.app_config import AppConfig
    from deerflow.config.sandbox_config import SandboxConfig
    from deerflow.extensions.gateway import start_services

    monkeypatch.setenv("DEER_FLOW_HOME", str(tmp_path))

    class Runs:
        async def create_thread(self, **kwargs):
            return "thread-1"

    context = SimpleNamespace(principal=SimpleNamespace(user_id="alice"), settings={}, agent_runs=Runs(), interaction="session")
    for use, container in (("deerflow.community.aio_sandbox:AioSandboxProvider", True), ("deerflow.sandbox.local:LocalSandboxProvider", False)):
        loaded, _ = load_extensions([ExtensionSpec(**RECORD)])
        ((_, contribution),) = loaded.plugins
        get_design = next(action.handler for action in contribution.backend if action.name == "get_design")
        create_design = next(action.handler for action in contribution.backend if action.name == "create_design")
        assert not await start_services(loaded, AppConfig(sandbox=SandboxConfig(use=use)), None)
        design = (await create_design({"title": "Plate"}, context))["design"]
        answer = await get_design({"design_id": design["id"]}, context)
        assert (answer["folder"], answer["container"]) == ("/mnt/user-data/outputs/design", container), use


def test_the_brief_middleware_rides_the_lead_stack_only(tmp_path, monkeypatch):
    """The brief and the detailed log's recorder are the lead's; the subagent stack carries nothing of this extension.

    The recorder sits inner of the context guard, so it logs the request the
    provider receives (short tool schemas and elided results included).
    """
    from deerflow.agents.lead_agent.agent import build_middlewares
    from deerflow.agents.middlewares.tool_error_handling_middleware import build_subagent_runtime_middlewares
    from deerflow.config.app_config import AppConfig
    from deerflow.config.sandbox_config import SandboxConfig
    from deerflow.extensions.isolation import IsolatedMiddleware

    monkeypatch.setenv("DEER_FLOW_HOME", str(tmp_path))
    loaded, diagnostics = load_extensions([ExtensionSpec(**RECORD)])
    assert not diagnostics, diagnostics
    app_config = AppConfig(sandbox=SandboxConfig(use="deerflow.sandbox.local:LocalSandboxProvider"))

    def names(stack):
        return [type(m.inner if isinstance(m, IsolatedMiddleware) else m).__name__ for m in stack]

    def ours(stack):
        unwrapped = (m.inner if isinstance(m, IsolatedMiddleware) else m for m in stack)
        return [type(m).__name__ for m in unwrapped if type(m).__module__.startswith("deerflow_extension_cad_design")]

    subagent = ours(build_subagent_runtime_middlewares(app_config=app_config, model_name="gpt-4o", extensions=loaded))
    stack = build_middlewares(config={"configurable": {}}, model_name="gpt-4o", app_config=app_config, extensions=loaded)
    assert ours(stack) == ["DesignMode", "DesignTrace"]
    assert subagent == []
    order = names(stack)
    assert order.index("DesignMode") < order.index("LLMErrorHandlingMiddleware") < order.index("ContextWindowGuardMiddleware") < order.index("DesignTrace")


def test_the_migration_delivers_the_shipped_record():
    check_migration_delivers_record("cad-design", MIGRATION)


def test_an_install_on_the_previous_version_gets_the_record_exactly_once(tmp_path):
    check_upgrade_adds_record_once(tmp_path, RECORD, MIGRATION)


def test_a_record_the_operator_already_has_is_left_alone(tmp_path):
    mine = {"name": "designs", "package": "deerflow_extension_cad_design", "use": "deerflow_extension_cad_design:install", "enabled": False}
    check_upgrade_keeps_the_operators_record(tmp_path, RECORD, MIGRATION, mine)
