"""Checks shared by the tests of the extensions this fork ships installed.

Three places must agree for each of them, and none drifts loudly on its own:

- ``examples/<package>`` is the source, where its tests run and where its
  browser bundle, if it has one, is built;
- ``backend/extensions/sources/<package>`` is the managed snapshot uv installs
  from, because the Docker build context excludes ``examples/``;
- ``config.example.yaml``'s ``plugins:`` record turns it on, and a migration of
  ``scripts/config_upgrade.py`` hands that record to an existing install.

An edit to the example that skips the snapshot ships stale code to every
install while the example's own tests stay green.
"""

from __future__ import annotations

import importlib.util
import os
import shutil
import tomllib
from pathlib import Path
from types import ModuleType
from typing import Any

import yaml
from packaging.markers import Marker
from packaging.requirements import Requirement

from deerflow.extensions.manager import _SNAPSHOT_IGNORES, _validate_locked_local_sources

REPO_ROOT = Path(__file__).resolve().parents[3]
BACKEND = REPO_ROOT / "backend"
EXAMPLES = REPO_ROOT / "examples"
SNAPSHOTS = BACKEND / "extensions" / "sources"
# Caches a test or lint run leaves beside the example; the manager's own list has no need for them.
_LOCAL_CACHES = (".ruff_cache", ".pytest_cache")
# Left out on the example side only: a snapshot that carries build tools fails the comparison.
_BUILD_TOOLS = ("node_modules",)
_BASE_CONFIG = "sandbox:\n  use: custom\nmodels: []\n"


def _files(root: Path, *extra_ignores: str) -> dict[str, bytes]:
    """Every file the extension manager would snapshot, keyed by relative path."""
    ignore = shutil.ignore_patterns(*_SNAPSHOT_IGNORES, *_LOCAL_CACHES, *extra_ignores)
    files = {}
    for dirpath, dirnames, filenames in os.walk(root):
        ignored = ignore(dirpath, dirnames + filenames)
        dirnames[:] = [name for name in dirnames if name not in ignored]
        for name in filenames:
            if name not in ignored:
                path = Path(dirpath) / name
                files[path.relative_to(root).as_posix()] = path.read_bytes()
    return files


def check_snapshot_matches_example(package: str) -> dict[str, bytes]:
    """The installed snapshot is the example, file by file. Returns the snapshot's files."""
    example, snapshot = _files(EXAMPLES / package, *_BUILD_TOOLS), _files(SNAPSHOTS / package)

    excludes = " ".join(f"--exclude {name}" for name in (*_BUILD_TOOLS, ".venv", "__pycache__", *_LOCAL_CACHES))
    hint = f"rsync -a --delete {excludes} examples/{package}/ backend/extensions/sources/{package}/"
    assert snapshot, f"no snapshot yet; {hint}"
    differing = sorted(name for name in example.keys() | snapshot.keys() if example.get(name) != snapshot.get(name))
    assert not differing, f"{hint}; differing: {differing}"
    return snapshot


def check_backend_installs_snapshot(package: str) -> Marker | None:
    """A default ``uv sync`` installs the snapshot. Returns the requirement's platform marker."""
    project = tomllib.loads((BACKEND / "pyproject.toml").read_text(encoding="utf-8"))
    entries = [Requirement(entry) for entry in project["dependency-groups"]["extensions"]]
    (requirement,) = [entry for entry in entries if entry.name == package]

    assert "extensions" in project["tool"]["uv"]["default-groups"]
    source = project["tool"]["uv"]["sources"][package]
    assert source == {"path": f"extensions/sources/{package}"}, source
    # The stock image build copies backend/ only; the lock must not point outside it.
    _validate_locked_local_sources(BACKEND / "uv.lock", BACKEND)
    return requirement.marker


def check_any_packaged_file_rebuilds_the_installed_copy(package: str) -> None:
    """uv rebuilds a directory dependency only when its pyproject.toml changes unless told
    otherwise: without these keys a ``git pull`` that changed the code kept the old build installed.
    """
    project = tomllib.loads((SNAPSHOTS / package / "pyproject.toml").read_text(encoding="utf-8"))
    keys = project["tool"]["uv"]["cache-keys"]
    assert keys == [{"file": "pyproject.toml"}, {"file": f"{package.replace('-', '_')}/**/*"}], keys


def shipped_example() -> dict[str, Any]:
    return yaml.safe_load((REPO_ROOT / "config.example.yaml").read_text(encoding="utf-8"))


def config_upgrade_module() -> ModuleType:
    spec = importlib.util.spec_from_file_location("config_upgrade", REPO_ROOT / "scripts" / "config_upgrade.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def check_migration_delivers_record(name: str, version: int) -> None:
    assert shipped_example()["config_version"] >= version
    delivered = config_upgrade_module().MIGRATIONS[version]["plugins_from_example"]
    assert delivered == (name,), delivered


def _write_config(path: Path, version: int, plugins: list[dict[str, Any]]) -> str:
    text = f"config_version: {version}\n{_BASE_CONFIG}" + yaml.safe_dump({"plugins": plugins}, sort_keys=False)
    path.write_text(text, encoding="utf-8")
    return text


def check_upgrade_adds_record_once(tmp_path: Path, record: dict[str, Any], version: int) -> None:
    """An install on the version before gets the record, and does not get it back after removing it."""
    config_upgrade = config_upgrade_module()
    config, example = tmp_path / "config.yaml", tmp_path / "config.example.yaml"
    _write_config(example, version, [record])
    acme = {"name": "acme", "use": "acme_ext:install"}
    _write_config(config, version - 1, [acme])

    assert config_upgrade.upgrade(config, example, REPO_ROOT) == 0
    upgraded = yaml.safe_load(config.read_text(encoding="utf-8"))
    assert (upgraded["config_version"], upgraded["plugins"]) == (version, [acme, record]), upgraded

    # The operator removes the record afterwards: the next launch's upgrade must not bring it back.
    removed = _write_config(config, version, [acme])
    assert config_upgrade.upgrade(config, example, REPO_ROOT) == 0
    assert config.read_text(encoding="utf-8") == removed


def check_upgrade_keeps_the_operators_record(tmp_path: Path, record: dict[str, Any], version: int, mine: dict[str, Any]) -> None:
    """A disabled record, or one ``make extension-install`` wrote, keeps its own settings."""
    config, example = tmp_path / "config.yaml", tmp_path / "config.example.yaml"
    _write_config(example, version, [record])
    _write_config(config, version - 1, [mine])

    assert config_upgrade_module().upgrade(config, example, REPO_ROOT) == 0

    plugins = yaml.safe_load(config.read_text(encoding="utf-8"))["plugins"]
    assert plugins == [mine], plugins
