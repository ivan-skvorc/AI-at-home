"""The config file serve.sh hands its sandbox preflight is the one the Gateway loads.

``make dev`` and ``make start`` check the sandbox (and sync the Ollama and
API-key model blocks) against one config file before the Gateway starts. When
that is a different file from the one the Gateway reads, the checks pass on a
config nothing loads: with both ``<checkout>/config.yaml`` and
``backend/config.yaml`` present, the Gateway reads the checkout copy, the one
``config-upgrade.sh`` just migrated, so a preflight of the backend copy never
provides the CAD image the migrated file names.

``serve.sh::resolve_gateway_config`` copies the order of
``AppConfig.resolve_config_path`` in shell. Each case runs the extracted
function in a temporary checkout and the real resolver on the same layout and
environment, from ``backend/`` where the Gateway runs, so a change to either
side that breaks the copy fails here. Only the resolver's legacy candidates,
which point at the installed harness's own checkout, are redirected to the
temporary one.
"""

from __future__ import annotations

import os
import re
import shlex
import subprocess
from pathlib import Path

import pytest
from support.shell import require_script_bash

from deerflow.config import app_config
from deerflow.config.app_config import AppConfig

REPO_ROOT = Path(__file__).resolve().parents[2]
SERVE_SH = REPO_ROOT / "scripts" / "serve.sh"


def _resolve_function() -> str:
    match = re.search(r"^resolve_gateway_config\(\) \{\n.*?^\}", SERVE_SH.read_text(encoding="utf-8"), re.M | re.S)
    assert match is not None, "serve.sh has no resolve_gateway_config"
    return match.group()


def _shell_resolution(checkout: Path, env_overrides: dict[str, str]) -> str:
    """Run serve.sh's function with only the variables it reads, and nothing inherited."""
    env = {key: os.environ[key] for key in ("PATH", "SYSTEMROOT", "WINDIR", "COMSPEC", "PATHEXT") if key in os.environ}
    env.update(HOME=str(checkout.parent), **env_overrides)
    command = f"set -eu\nREPO_ROOT={shlex.quote(checkout.as_posix())}\nDEER_FLOW_CONFIG_PATH=${{DEER_FLOW_CONFIG_PATH-}}\n{_resolve_function()}\nresolve_gateway_config\n"
    result = subprocess.run([require_script_bash(), "-c", command], cwd=checkout, env=env, capture_output=True, encoding="utf-8", timeout=10, check=False)
    assert result.returncode == 0, result.stderr
    return result.stdout.strip()


def _gateway_resolution(checkout: Path, env_overrides: dict[str, str], monkeypatch) -> Path | None:
    """The Gateway's own answer for the same layout, as serve.sh launches it."""
    for name in ("DEER_FLOW_CONFIG_PATH", "DEER_FLOW_PROJECT_ROOT"):
        monkeypatch.delenv(name, raising=False)
    # serve.sh exports the checkout as the runtime root when none is set.
    monkeypatch.setenv("DEER_FLOW_PROJECT_ROOT", checkout.as_posix())
    for name, value in env_overrides.items():
        monkeypatch.setenv(name, value)
    monkeypatch.setattr(app_config, "_legacy_config_candidates", lambda: (checkout / "backend" / "config.yaml", checkout / "config.yaml"))
    monkeypatch.chdir(checkout / "backend")
    try:
        return AppConfig.resolve_config_path().resolve()
    except FileNotFoundError:
        return None


@pytest.fixture
def checkout(tmp_path: Path) -> Path:
    root = tmp_path / "checkout"
    (root / "backend").mkdir(parents=True)
    (root / "project").mkdir()
    return root


def _write(path: Path) -> None:
    path.write_text("config_version: 1\n", encoding="utf-8", newline="\n")


# (files to create, environment, the file the Gateway loads), paths relative to the checkout.
LAYOUTS = [
    pytest.param(["config.yaml", "backend/config.yaml"], {}, "config.yaml", id="both-checkout-copies-root-wins"),
    pytest.param(["backend/config.yaml"], {}, "backend/config.yaml", id="legacy-backend-copy-alone"),
    pytest.param(["config.yaml"], {}, "config.yaml", id="root-copy-alone"),
    pytest.param(["config.yaml", "backend/config.yaml", "explicit.yaml"], {"DEER_FLOW_CONFIG_PATH": "{checkout}/explicit.yaml"}, "explicit.yaml", id="explicit-path-wins"),
    pytest.param(["config.yaml", "backend/config.yaml", "backend/custom.yaml"], {"DEER_FLOW_CONFIG_PATH": "custom.yaml"}, "backend/custom.yaml", id="relative-explicit-path-from-backend"),
    pytest.param(["config.yaml", "backend/config.yaml", "project/config.yaml"], {"DEER_FLOW_PROJECT_ROOT": "{checkout}/project"}, "project/config.yaml", id="project-root-wins"),
    pytest.param(["config.yaml", "backend/config.yaml", "project/config.yaml"], {"DEER_FLOW_PROJECT_ROOT": "../project"}, "project/config.yaml", id="relative-project-root-from-backend"),
    # Outside the checkout, the legacy candidates keep their own order: backend first.
    pytest.param(["config.yaml", "backend/config.yaml"], {"DEER_FLOW_PROJECT_ROOT": "{checkout}/project"}, "backend/config.yaml", id="empty-project-root-falls-back-to-legacy"),
    pytest.param([], {}, None, id="no-config"),
]


@pytest.mark.parametrize(("files", "env", "expected"), LAYOUTS)
def test_the_preflight_config_is_the_one_the_gateway_loads(checkout, monkeypatch, files, env, expected):
    for name in files:
        _write(checkout / name)
    env = {name: value.format(checkout=checkout.as_posix()) for name, value in env.items()}

    shell = _shell_resolution(checkout, env)
    gateway = _gateway_resolution(checkout, env, monkeypatch)

    if expected is None:
        assert shell == "" and gateway is None
    else:
        assert gateway == (checkout / expected).resolve()
        # serve.sh runs the preflight from the checkout, so a relative path means that.
        assert (checkout / shell).resolve() == gateway


def test_a_missing_explicit_path_is_not_replaced_by_a_checkout_copy(checkout, monkeypatch):
    # The Gateway refuses to start rather than load another file, so the
    # preflight must not pass on one of the checkout copies either.
    for name in ("config.yaml", "backend/config.yaml"):
        _write(checkout / name)
    env = {"DEER_FLOW_CONFIG_PATH": (checkout / "missing.yaml").as_posix()}

    assert _shell_resolution(checkout, env) == env["DEER_FLOW_CONFIG_PATH"]
    monkeypatch.setenv("DEER_FLOW_CONFIG_PATH", env["DEER_FLOW_CONFIG_PATH"])
    with pytest.raises(FileNotFoundError, match="DEER_FLOW_CONFIG_PATH"):
        AppConfig.resolve_config_path()
