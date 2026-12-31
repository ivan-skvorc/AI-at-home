"""The Script workflows extension ships installed and enabled (Double Plus Ultracode).

``support/bundled_extension.py`` says which places must agree. That its record
reaches an existing install is tested in ``test_config_upgrade_script.py``.
"""

from __future__ import annotations

from support.bundled_extension import (
    check_any_packaged_file_rebuilds_the_installed_copy,
    check_backend_installs_snapshot,
    check_snapshot_matches_example,
    shipped_example,
)

from deerflow.extensions.loader import ExtensionSpec, load_extensions

PACKAGE = "deerflow-extension-workflows"


def test_the_installed_snapshot_matches_the_example_source():
    check_snapshot_matches_example(PACKAGE)


def test_the_backend_installs_it_from_the_snapshot_everywhere_but_windows():
    marker = check_backend_installs_snapshot(PACKAGE)
    # QuickJS has no Windows wheel and the worker is POSIX-only: a Windows
    # `uv sync` must skip it rather than fail to build it.
    assert marker is not None and not marker.evaluate({"sys_platform": "win32"})
    assert marker.evaluate({"sys_platform": "linux"}) and marker.evaluate({"sys_platform": "darwin"})


def test_a_pull_that_changes_only_the_package_rebuilds_the_installed_copy():
    check_any_packaged_file_rebuilds_the_installed_copy(PACKAGE)


def test_the_shipped_record_loads_enabled_with_its_store_under_deer_flow_home(tmp_path, monkeypatch):
    (record,) = [entry for entry in shipped_example()["plugins"] if entry["name"] == "workflows"]
    monkeypatch.setenv("DEER_FLOW_HOME", str(tmp_path))

    loaded, diagnostics = load_extensions([ExtensionSpec(**record)])

    assert not diagnostics, diagnostics
    ((_, declaration),) = loaded.plugins
    # The composer offers Double Plus Ultracode only for an enabled community.workflows.
    assert declaration.namespace == "community.workflows" and declaration.enabled is True
    service = next(action.handler for action in declaration.backend if action.name == "launch").__self__
    assert service.config["storage_path"] == str(tmp_path / "workflows" / "workflows.sqlite")
