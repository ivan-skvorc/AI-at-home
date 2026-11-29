"""The config file serve.sh hands its sandbox preflight is the one the Gateway loads.

``make dev`` and ``make start`` check the sandbox (and sync the Ollama and
API-key model blocks) against one config file before the Gateway starts. When
that is a different file from the one the Gateway reads, the checks pass on a
config nothing loads: with both ``<checkout>/config.yaml`` and
``backend/config.yaml`` present, the Gateway reads the checkout copy, the one
``config-upgrade.sh`` just migrated, so a preflight of the backend copy never
provides the CAD image the migrated file names.

``sandbox-preflight.sh::resolve_gateway_config`` copies the order of
``AppConfig.resolve_config_path`` in shell, once: ``serve.sh`` asks for it with
``--print-gateway-config`` and ``setup-sandbox.sh`` sources it. Each case runs
it from a copy of the preflight in a temporary checkout and the real resolver
on the same layout and environment, from ``backend/`` where the Gateway runs,
so a change to either side that breaks the copy fails here. Only the
resolver's legacy candidates, which point at the installed harness's own
checkout, are redirected to the temporary one. The last test runs ``serve.sh``
itself, so every consumer of the resolved file (the preflight, the model
syncs, SearXNG and ComfyUI detection) is pinned to the one the Gateway loads.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

import pytest
from support.shell import require_script_bash

from deerflow.config import app_config
from deerflow.config.app_config import AppConfig

REPO_ROOT = Path(__file__).resolve().parents[2]
PREFLIGHT_SH = REPO_ROOT / "scripts" / "sandbox-preflight.sh"

# Only what the scripts need from the host, never the developer's DeerFlow settings.
_HOST_ENV = ("PATH", "SYSTEMROOT", "WINDIR", "COMSPEC", "PATHEXT", "TMPDIR", "TEMP", "TMP")


def _shell_resolution(checkout: Path, env_overrides: dict[str, str]) -> str:
    """Ask the checkout's preflight copy, as serve.sh does, with nothing inherited."""
    preflight = checkout / "scripts" / "sandbox-preflight.sh"
    preflight.parent.mkdir(exist_ok=True)
    shutil.copy2(PREFLIGHT_SH, preflight)
    env = {key: os.environ[key] for key in _HOST_ENV if key in os.environ}
    env.update(HOME=str(checkout.parent), **env_overrides)
    result = subprocess.run([require_script_bash(), preflight.as_posix(), "--print-gateway-config"], cwd=checkout, env=env, capture_output=True, encoding="utf-8", timeout=10, check=False)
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


# ── serve.sh hands that one file to every consumer ───────────────────────────

# The real launcher up to the Gateway start, which a stub wait-for-port.sh
# fails; process, port and container tools are shell functions that do nothing.
_SERVE_PRELUDE = """
git() { return 1; }
lsof() { return 1; }
pgrep() { return 1; }
ss() { return 1; }
netstat() { return 1; }
nginx() { return 0; }
sleep() { return 0; }
sh() { :; }
docker() { return 1; }
uv() { return 0; }
python3() { "$TEST_PYTHON" "$@"; }
env() {
    if [ "$1" = python3 ]; then shift; python3 "$@"; else command env "$@"; fi
}
script="$1"
shift
source "$script" "$@"
"""

# Each Python helper serve.sh runs records its arguments; detect_searxng.py
# answers `skip`, and the backgrounded Ollama preload is left out, because it
# may still run after serve.sh exits.
_RECORDER = """import json, os, sys
name = os.path.basename(sys.argv[0])
if "--preload-only" not in sys.argv:
    with open(os.environ["TEST_CALLS"], "a", encoding="utf-8") as calls:
        calls.write(json.dumps([name, *sys.argv[1:]]) + "\\n")
if name == "detect_searxng.py":
    print("skip")
"""
_HELPERS = ("detect_uv_extras.py", "sync-ollama-models.py", "sync-api-key-models.py", "detect_searxng.py", "detect_comfyui.py")


def test_serve_hands_every_check_the_config_the_gateway_loads(tmp_path: Path):
    checkout = tmp_path / "checkout"
    scripts = checkout / "scripts"
    scripts.mkdir(parents=True)
    (checkout / "backend").mkdir()
    shutil.copy2(REPO_ROOT / "scripts" / "serve.sh", scripts / "serve.sh")
    shutil.copy2(PREFLIGHT_SH, scripts / "sandbox-preflight.sh")
    stubs = {
        "nginx-local-conf.sh": "printf 'test-nginx.conf\\n'\n",
        "cleanup-containers.sh": "exit 0\n",
        "config-upgrade.sh": "exit 0\n",
        "wait-for-port.sh": "exit 1\n",
    }
    for name, body in stubs.items():
        (scripts / name).write_text(body, encoding="utf-8", newline="\n")
    for name in _HELPERS:
        (scripts / name).write_text(_RECORDER, encoding="utf-8", newline="\n")
    # Both checkout copies: the Gateway loads the root one. Only the root copy
    # sends the preflight down its provisioner branch, which needs no Docker.
    (checkout / "config.yaml").write_text("sandbox:\n  use: deerflow.community.aio_sandbox:AioSandboxProvider\n  provisioner_url: http://provisioner:8002\n", encoding="utf-8", newline="\n")
    (checkout / "backend" / "config.yaml").write_text("sandbox:\n  use: deerflow.sandbox.local:LocalSandboxProvider\n", encoding="utf-8", newline="\n")

    calls = tmp_path / "calls.jsonl"
    env = {key: value for key, value in os.environ.items() if not key.startswith("DEER_FLOW_") and key not in {"BASH_ENV", "ENV", "UV_EXTRAS", "BIND_HOST"}}
    env.update(TEST_PYTHON=Path(sys.executable).as_posix(), TEST_CALLS=calls.as_posix(), DEER_FLOW_AUTO_UPDATE="0", DEER_FLOW_HOME=(tmp_path / "runtime").as_posix())
    result = subprocess.run(
        [require_script_bash(), "-c", _SERVE_PRELUDE, "serve-config-test", (scripts / "serve.sh").as_posix(), "--dev", "--skip-install"],
        cwd=checkout,
        env=env,
        capture_output=True,
        encoding="utf-8",
        errors="replace",
        timeout=30,
        check=False,
    )

    # It ran to the Gateway start, past every consumer of the config.
    assert result.returncode == 1 and "Gateway failed to start" in result.stdout, result.stdout + result.stderr
    assert "provisioner-managed AIO mode" in result.stdout
    recorded = [json.loads(line) for line in calls.read_text(encoding="utf-8").splitlines()]
    configs = {call[0]: call[call.index("--config") + 1] for call in recorded if "--config" in call}
    assert set(configs) == {"sync-ollama-models.py", "sync-api-key-models.py", "detect_searxng.py", "detect_comfyui.py"}
    for name, config in configs.items():
        assert Path(config).resolve() == (checkout / "config.yaml").resolve(), name
