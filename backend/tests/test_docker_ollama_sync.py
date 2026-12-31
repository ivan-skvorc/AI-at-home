"""Regression coverage: the Docker launch paths run the Ollama model sync and
hand the SearXNG and ComfyUI instances the detectors picked to the containers.

Both Docker entry points must reconcile the host's installed Ollama models into
``config.yaml`` *before* starting the containers, so an already-running host
Ollama auto-populates the config without anyone installing Ollama or running the
sync by hand:

  - ``scripts/deploy.sh`` (Docker prod, ``make up``)
  - ``scripts/docker.sh``  (Docker dev,  ``make docker-start``)

These tests stub out ``scripts/sync-ollama-models.py`` with a recorder and fake
the ``docker`` CLI, then assert each launch script invoked the sync with
``--container`` (so the written ``base_url`` targets ``host.docker.internal``,
reachable from the gateway container) and pointed it at the repo ``config.yaml``.
The sync script's own behavior is covered by ``test_sync_ollama_models.py``, the
detectors' by ``test_detect_searxng.py`` and ``test_detect_comfyui.py``.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

import pytest
from support.compose import DOCKER, requires_docker_compose

REPO_ROOT = Path(__file__).resolve().parents[2]

# A local-sandbox config with no SearXNG provider: keeps detect_sandbox_mode on
# the no-Docker-socket "local" path and lets detect_searxng short-circuit to
# "skip" without probing ports or shelling out to the fake docker.
_MINIMAL_CONFIG = "sandbox:\n  use: deerflow.sandbox.local:LocalSandboxProvider\n"

# Stub sync-ollama-models.py: record argv, touch nothing else, exit clean.
_SYNC_STUB = "#!/usr/bin/env python3\nimport os, sys\nwith open(os.environ['CAPTURE_OLLAMA_ARGS'], 'w', encoding='utf-8') as fh:\n    fh.write('\\n'.join(sys.argv[1:]))\n"

# Fake docker CLI: accept any subcommand (compose ... up ...) and succeed.
_FAKE_DOCKER = "#!/usr/bin/env sh\nexit 0\n"


def _make_worktree(tmp_path: Path) -> Path:
    """A minimal repo copy with real scripts/ + docker/ and a stubbed sync script."""
    worktree = tmp_path / "repo"
    shutil.copytree(REPO_ROOT / "scripts", worktree / "scripts")
    shutil.copytree(REPO_ROOT / "docker", worktree / "docker")
    (worktree / "backend").mkdir()
    (worktree / "config.yaml").write_text(_MINIMAL_CONFIG, encoding="utf-8")
    (worktree / "extensions_config.json").write_text('{"mcpServers":{},"skills":{}}\n', encoding="utf-8")
    # docker.sh's ensure_env_files copies .env from .env.example and exits 1 when
    # neither exists (Compose env_file entries fail closed on Windows). The real
    # repo always ships the example, so the worktree must too.
    (worktree / ".env.example").write_text("", encoding="utf-8")
    (worktree / "frontend").mkdir()
    (worktree / "frontend" / ".env.example").write_text("", encoding="utf-8")

    sync_stub = worktree / "scripts" / "sync-ollama-models.py"
    sync_stub.write_text(_SYNC_STUB, encoding="utf-8")
    sync_stub.chmod(0o755)
    return worktree


def _env_with_fake_docker(tmp_path: Path, capture: Path) -> dict[str, str]:
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    docker = bin_dir / "docker"
    docker.write_text(_FAKE_DOCKER, encoding="utf-8")
    docker.chmod(0o755)

    env = os.environ.copy()
    env["PATH"] = f"{bin_dir}{os.pathsep}{env['PATH']}"
    env["CAPTURE_OLLAMA_ARGS"] = str(capture)
    # Keep the launch scripts on their default (local) sandbox path.
    env.pop("DEER_FLOW_DOCKER_SOCKET", None)
    env.pop("DEER_FLOW_SEARXNG_BASE_URL", None)
    return env


def test_deploy_start_runs_ollama_sync_container(tmp_path):
    """`make up` (deploy.sh start) reconciles host Ollama models into config.yaml."""
    worktree = _make_worktree(tmp_path)
    capture = tmp_path / "ollama_args.txt"
    env = _env_with_fake_docker(tmp_path, capture)

    subprocess.run(
        ["bash", str(worktree / "scripts" / "deploy.sh"), "start"],
        cwd=worktree,
        env=env,
        check=True,
        text=True,
        capture_output=True,
    )

    assert capture.exists(), "deploy.sh did not invoke scripts/sync-ollama-models.py"
    args = capture.read_text(encoding="utf-8").splitlines()
    assert "--container" in args
    assert "--config" in args
    assert str(worktree / "config.yaml") in args


def test_docker_start_runs_ollama_sync_container(tmp_path):
    """`make docker-start` (docker.sh start) reconciles host Ollama models into config.yaml."""
    worktree = _make_worktree(tmp_path)
    capture = tmp_path / "ollama_args.txt"
    env = _env_with_fake_docker(tmp_path, capture)

    subprocess.run(
        ["bash", str(worktree / "scripts" / "docker.sh"), "start"],
        cwd=worktree,
        env=env,
        check=True,
        text=True,
        capture_output=True,
    )

    assert capture.exists(), "docker.sh did not invoke scripts/sync-ollama-models.py"
    args = capture.read_text(encoding="utf-8").splitlines()
    assert "--container" in args
    assert "--config" in args
    assert str(worktree / "config.yaml") in args


# Records what Compose is asked to start, and renders the services it would start
# with the real client when there is one.
_RECORDING_DOCKER = """#!{python}
import os, subprocess, sys
args = sys.argv[1:]
if "up" in args and "redis" in args:
    with open({log!r}, "a", encoding="utf-8") as log:
        log.write("|".join([os.environ.get("DEER_FLOW_SEARXNG_BASE_URL", ""), os.environ.get("DEER_FLOW_COMFYUI_BASE_URL", ""), " ".join(args)]) + "\\n")
    if {docker!r}:
        with open({rendered!r}, "wb") as rendered:
            subprocess.run([{docker!r}, *args[: args.index("up")], "config", "--format", "json"], stdout=rendered, check=True)
"""


def _launch_with_detectors(tmp_path: Path, script: str, *, searxng: str, comfyui: str, dotenv: str = "") -> Path:
    """Run a Docker launcher whose detectors answer as given (``comfyui`` "" fails); return the worktree."""
    worktree = _make_worktree(tmp_path)
    env = _env_with_fake_docker(tmp_path, tmp_path / "ollama_args.txt")
    env.pop("DEER_FLOW_COMFYUI_BASE_URL", None)
    (worktree / ".env").write_text(dotenv, encoding="utf-8")
    (worktree / "scripts" / "detect_searxng.py").write_text(f"print({searxng!r})\n", encoding="utf-8")
    (worktree / "scripts" / "detect_comfyui.py").write_text(f"print({comfyui!r})\n" if comfyui else "raise SystemExit(1)\n", encoding="utf-8")
    (worktree / "scripts" / "comfyui.sh").write_text(f"echo \"$*\" >> '{tmp_path / 'comfyui.log'}'\n", encoding="utf-8")
    fake_docker = _RECORDING_DOCKER.format(python=sys.executable, log=str(tmp_path / "compose.log"), docker=DOCKER, rendered=str(tmp_path / "rendered.json"))
    (tmp_path / "bin" / "docker").write_text(fake_docker, encoding="utf-8")
    subprocess.run(["bash", str(worktree / "scripts" / script), "start"], cwd=worktree, env=env, check=True, text=True, capture_output=True)
    return worktree


@pytest.mark.parametrize("script", ["deploy.sh", "docker.sh"])
@pytest.mark.parametrize(
    ("searxng", "comfyui", "searxng_url", "comfyui_url", "starts_searxng", "comfyui_calls"),
    [
        ("skip", "skip", "", "", False, []),
        ("skip", "bundled hold", "", "http://deer-flow-comfyui:8188", False, []),
        ("external http://host.docker.internal:9090", "external http://host.docker.internal:8188", "http://host.docker.internal:9090", "http://host.docker.internal:8188", False, []),
        ("bundled", "bundled start", "http://searxng:8080", "http://deer-flow-comfyui:8188", True, ["up", "attach"]),
    ],
)
def test_launch_uses_the_detected_searxng_and_comfyui(tmp_path, script, searxng, comfyui, searxng_url, comfyui_url, starts_searxng, comfyui_calls):
    _launch_with_detectors(tmp_path, script, searxng=searxng, comfyui=comfyui)

    seen_searxng, seen_comfyui, command = (tmp_path / "compose.log").read_text(encoding="utf-8").splitlines()[-1].split("|", 2)
    assert (seen_searxng, seen_comfyui) == (searxng_url, comfyui_url)
    assert ("searxng" in command.split()) is starts_searxng
    network = "deer-flow_deer-flow" if script == "deploy.sh" else "deer-flow-dev_deer-flow-dev"
    comfyui_log = tmp_path / "comfyui.log"
    calls = comfyui_log.read_text(encoding="utf-8").splitlines() if comfyui_log.exists() else []
    assert calls == [f"{call} {network}" if call == "attach" else call for call in comfyui_calls]


@requires_docker_compose
@pytest.mark.parametrize("script", ["deploy.sh", "docker.sh"])
@pytest.mark.parametrize(
    ("comfyui", "dotenv_url", "gateway_url"),
    [
        ("external http://host.docker.internal:8188", "http://localhost:8188", "http://host.docker.internal:8188"),
        ("bundled start", None, "http://deer-flow-comfyui:8188"),
        # Nothing answered there, and inside the container it is the Gateway itself.
        # `make comfy-up` makes the container's name resolve without a restart.
        ("bundled hold", "http://localhost:8188", "http://deer-flow-comfyui:8188"),
        ("skip", None, None),
        # Without an answer from the detector, the owner's own address stays.
        ("", "http://gpu-box:8188", "http://gpu-box:8188"),
    ],
    ids=["external", "bundled-start", "bundled-hold", "skip", "detector-failed"],
)
def test_the_gateway_container_gets_the_comfyui_address(tmp_path, script, comfyui, dotenv_url, gateway_url):
    _launch_with_detectors(tmp_path, script, searxng="skip", comfyui=comfyui, dotenv=f"DEER_FLOW_COMFYUI_BASE_URL={dotenv_url}\n" if dotenv_url else "")

    gateway = json.loads((tmp_path / "rendered.json").read_text(encoding="utf-8"))["services"]["gateway"]
    assert gateway["environment"].get("DEER_FLOW_COMFYUI_BASE_URL") == gateway_url
