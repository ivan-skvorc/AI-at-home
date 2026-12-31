"""The CAD model preview ships installed and enabled (FORK.md, viewer section).

``support/bundled_extension.py`` says which places must agree. Migration 76 of
``scripts/config_upgrade.py`` hands the record to an existing install.
"""

from __future__ import annotations

from support.bundled_extension import (
    check_any_packaged_file_rebuilds_the_installed_copy,
    check_backend_installs_snapshot,
    check_migration_delivers_record,
    check_snapshot_matches_example,
    check_upgrade_adds_record_once,
    check_upgrade_keeps_the_operators_record,
    shipped_example,
)

from deerflow.extensions.loader import ExtensionSpec, load_extensions

PACKAGE = "deerflow-extension-cad-preview"
MIGRATION = 76
RECORD = {
    "name": "cad-preview",
    "package": "deerflow-extension-cad-preview",
    "use": "deerflow_extension_cad_preview:install",
    "enabled": True,
    "required": False,
    "config": {"enabled": True},
}


def test_the_installed_snapshot_matches_the_example_source():
    snapshot = check_snapshot_matches_example(PACKAGE)
    # The browser bundle is built, not installed: the snapshot must carry it.
    assert "deerflow_extension_cad_preview/static/dist/index.mjs" in snapshot


def test_the_backend_installs_it_from_the_snapshot_on_every_host():
    # Pure Python and a prebuilt browser bundle: no platform has a reason to skip it.
    assert check_backend_installs_snapshot(PACKAGE) is None


def test_a_pull_that_changes_only_the_bundle_rebuilds_the_installed_copy():
    check_any_packaged_file_rebuilds_the_installed_copy(PACKAGE)


def test_the_shipped_record_loads_enabled_with_only_a_browser_contribution():
    (record,) = [entry for entry in shipped_example()["plugins"] if entry["name"] == "cad-preview"]
    assert record == RECORD

    loaded, diagnostics = load_extensions([ExtensionSpec(**record)])

    assert not diagnostics, diagnostics
    ((_, contribution),) = loaded.plugins
    assert (contribution.namespace, contribution.enabled) == ("cad-preview", True)
    assert contribution.frontend.module == "cad-preview"
    # Browser-only: no tool in any model's context, no route on the Gateway.
    assert not contribution.tools and not contribution.backend
    assert not loaded.routers


def test_the_migration_delivers_the_shipped_record():
    check_migration_delivers_record("cad-preview", MIGRATION)


def test_an_install_on_the_previous_version_gets_the_record_exactly_once(tmp_path):
    check_upgrade_adds_record_once(tmp_path, RECORD, MIGRATION)


def test_a_record_the_operator_already_has_is_left_alone(tmp_path):
    mine = {"name": "model-viewer", "package": "deerflow_extension_cad_preview", "use": "deerflow_extension_cad_preview:install", "enabled": False}
    check_upgrade_keeps_the_operators_record(tmp_path, RECORD, MIGRATION, mine)
