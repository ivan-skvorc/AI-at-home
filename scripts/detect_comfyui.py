#!/usr/bin/env python3
"""Decide how the stack should provide ComfyUI for the local media tools.

Called by the launch scripts before starting services, exactly like
``scripts/detect_searxng.py``. Prints one resolution line on stdout:

    skip              config.yaml does not use the ComfyUI media tools
    bundled start     no usable existing instance found and this machine can
                      run one — start the bundled docker service and use the
                      loopback / in-network default
    bundled hold      no usable existing instance found and starting one here
                      would not work (or was opted out of); the caller warns
                      instead of starting anything
    external <url>    a reachable ComfyUI already exists — do not start a
                      second one; point the gateway at <url>

Human-readable diagnostics go to stderr. After a non-zero exit or unparseable
output, callers should start nothing and change no address.

Why reuse matters more here than for SearXNG: a second ComfyUI is not a second
lightweight web service, it is a second process that will try to put model
weights on the same GPU. Starting one next to an instance you already run is
how a card ends up thrashing.

**Resolution and provisioning are two questions, not one.** ``resolve()`` only
answers "which endpoint", and stays a pure function of the probes. Whether the
bundled service may be *started* is ``autostart_decision()``, because the answer
depends on facts about the machine rather than on the endpoint: the image is
gigabytes and the compose service reserves an NVIDIA device, so starting it on a
Docker-less or GPU-less host fails at ``compose up`` instead of producing a
picture. The gate is therefore Docker **and** a detected GPU, with
``DEER_FLOW_COMFYUI_AUTOSTART`` as the explicit override in both directions
(``0`` never starts it, ``1`` starts it even when no GPU is detected — a
passthrough this script cannot see is a real case, e.g. WSL or a rented box).

Detection rules:
  1. DEER_FLOW_COMFYUI_BASE_URL (env or --env-file) wins when set to anything
     other than the in-network default, then `media.comfyui.base_url` in
     config.yaml when it names an instance that rule 2 would not find: the
     printed URL overrides config.yaml in the Gateway. Loopback URLs are
     verified and, for --context docker, translated to host.docker.internal.
     Non-loopback URLs are respected even when unverifiable from this machine.
  2. Otherwise the well-known port is probed (8188, ComfyUI's default). A
     candidate counts only when it answers `GET /system_stats` like ComfyUI.
  3. An instance served by our own `deer-flow-comfyui` container resolves to
     `bundled` (compose `up` on it is idempotent).
  4. For --context docker, a host-local instance is only used when containers
     can actually reach it (docker bridge gateway IP, or Docker Desktop).
  5. When nothing runs and nothing may be started, a config.yaml address on
     host.docker.internal is printed as it is: it works once that ComfyUI runs.

Usage:
    python3 scripts/detect_comfyui.py --context docker|host \
        [--config PATH] [--env-file PATH]
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from collections.abc import Callable, Mapping
from pathlib import Path

# Reuse the SearXNG detector's helpers rather than growing a second copy of the
# same loopback-URL handling and docker probing. They are pure functions with no
# SearXNG specifics in them.
sys.path.insert(0, str(Path(__file__).resolve().parent))
from detect_searxng import (  # noqa: E402 - path bootstrap above
    container_can_reach_host_port,
    is_loopback_url,
    run_docker,
    translate_for_docker,
    url_port,
)
from detect_uv_extras import nested_section_value  # noqa: E402 - path bootstrap above
from dotenv_exports import read_dotenv  # noqa: E402 - path bootstrap above

ENV_VAR = "DEER_FLOW_COMFYUI_BASE_URL"
AUTOSTART_ENV = "DEER_FLOW_COMFYUI_AUTOSTART"
# The bundled ComfyUI runs in its own compose project (scripts/comfyui.sh) and is
# attached to the stack network by container name, so THIS is the name the
# gateway container resolves — not a compose service alias.
IN_NETWORK_URL = "http://deer-flow-comfyui:8188"
BUNDLED_CONTAINER = "deer-flow-comfyui"
CANDIDATE_PORTS = (8188,)
# Any active line naming the tool package means the media tools are enabled.
PROVIDER_MARKER = "deerflow.community.comfyui"
PROBE_TIMEOUT = 5.0

_DIRECT_OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def log(message: str) -> None:
    print(f"[detect_comfyui] {message}", file=sys.stderr)


def config_uses_comfyui(config_text: str) -> bool:
    """True when an active (uncommented) config line references the tools."""
    for line in config_text.splitlines():
        stripped = line.strip()
        if stripped.startswith("#"):
            continue
        if PROVIDER_MARKER in stripped:
            return True
    return False


def probe_comfyui(base_url: str, timeout: float = PROBE_TIMEOUT) -> bool:
    """True when base_url answers /system_stats like a ComfyUI would.

    /system_stats is the same endpoint the GPU arbiter reads for residency, so
    an instance that passes here is one the tools can actually drive.
    """
    url = base_url.rstrip("/") + "/system_stats"
    request = urllib.request.Request(url, headers={"User-Agent": "deer-flow-comfyui-detect/1.0"})
    try:
        with _DIRECT_OPENER.open(request, timeout=timeout) as response:
            if response.status != 200:
                return False
            payload = json.loads(response.read())
    except (urllib.error.URLError, TimeoutError, ConnectionError, json.JSONDecodeError, ValueError, OSError):
        return False
    return isinstance(payload, dict) and ("system" in payload or "devices" in payload)


def bundled_container_publishes(port: int, docker: Callable[[list[str]], str | None]) -> bool:
    out = docker(["ps", "--filter", f"name={BUNDLED_CONTAINER}", "--filter", f"publish={port}", "--format", "{{.Names}}"])
    if not out:
        return False
    return BUNDLED_CONTAINER in out.split()


# A container's name for this machine, which the machine itself may not resolve.
HOST_FROM_CONTAINER = "//host.docker.internal"


def configured_base_url(config_text: str | None, env: Mapping[str, str]) -> str:
    """media.comfyui.base_url from config.yaml, or "" without one."""
    value = nested_section_value((config_text or "").splitlines(), "media.comfyui", "base_url") or ""
    if value.startswith("$"):
        value = env.get(value[1:], "")
    return value.strip()


def resolve(
    *,
    context: str,
    env: Mapping[str, str],
    config_text: str | None,
    probe: Callable[[str], bool] | None = None,
    docker: Callable[[list[str]], str | None] | None = None,
) -> tuple[str, str | None]:
    """Return (mode, url) where mode is "skip" | "bundled" | "external"."""
    if probe is None:
        probe = probe_comfyui
    if docker is None:
        docker = run_docker
    if config_text is not None and not config_uses_comfyui(config_text):
        log("config does not use the ComfyUI media tools")
        return ("skip", None)

    explicit, source = env.get(ENV_VAR, "").strip(), ENV_VAR
    if not explicit:
        explicit, source = configured_base_url(config_text, env).replace(HOST_FROM_CONTAINER, "//localhost", 1), "media.comfyui.base_url"
        if is_loopback_url(explicit) and url_port(explicit) in CANDIDATE_PORTS:
            explicit = ""  # Probed below anyway.
    if explicit and explicit != IN_NETWORK_URL:
        if not is_loopback_url(explicit):
            if not probe(explicit):
                log(f"could not verify {source}={explicit} from this machine; using it anyway")
            return ("external", explicit)
        if not probe(explicit):
            problem = "did not answer as a ComfyUI"
        elif context == "host":
            return ("external", explicit)
        elif container_can_reach_host_port(url_port(explicit), probe, docker):
            return ("external", translate_for_docker(explicit))
        else:
            problem = "answers on the host but is not reachable from containers (loopback-only bind?)"
        if source == ENV_VAR:
            log(f"{source}={explicit} {problem}; falling back to the bundled instance")
            return ("bundled", None)
        log(f"{source}={explicit} {problem}; looking for another instance")

    for port in CANDIDATE_PORTS:
        local_url = f"http://127.0.0.1:{port}"
        if not probe(local_url):
            continue
        if context == "host":
            log(f"found existing ComfyUI at {local_url}")
            return ("external", local_url)
        if bundled_container_publishes(port, docker):
            log(f"the instance at {local_url} is our own {BUNDLED_CONTAINER} container")
            return ("bundled", None)
        if container_can_reach_host_port(port, probe, docker):
            log(f"found existing ComfyUI at {local_url}; containers will use host.docker.internal:{port}")
            return ("external", f"http://host.docker.internal:{port}")
        log(f"found ComfyUI at {local_url}, but containers cannot reach it (loopback-only bind?); set {ENV_VAR} to a container-reachable URL to use it")

    return ("bundled", None)


# Values that switch the auto-start off / on regardless of what is detected.
AUTOSTART_NEVER = {"0", "false", "no", "never", "off"}
AUTOSTART_ALWAYS = {"1", "true", "yes", "always", "force", "on"}


def docker_available(docker: Callable[[list[str]], str | None]) -> bool:
    """True when a docker daemon answers. `docker info` fails when it does not."""
    return bool(docker(["info", "--format", "{{.ServerVersion}}"]))


def gpu_present(detect_vram: Callable[[], tuple[float, str] | None] | None = None) -> bool:
    """True when a GPU this machine can generate on is detectable.

    Reuses the setup wizard's ``detect_vram_gb`` (nvidia-smi / rocm-smi / Apple
    unified memory) rather than growing a second detector — the same rule the
    GPU arbiter follows for ``media.gpu.budget_gb: auto``.
    """
    if detect_vram is None:
        try:
            from wizard.steps.ollama import detect_vram_gb  # noqa: PLC0415 - optional, resolved at call time

            detect_vram = detect_vram_gb
        except Exception:  # pragma: no cover - a broken wizard import must not break launch
            return False
    try:
        return detect_vram() is not None
    except Exception:  # pragma: no cover - a detector that raises is "no GPU", never a crash
        return False


def autostart_decision(
    *,
    env: Mapping[str, str],
    docker: Callable[[list[str]], str | None] | None = None,
    gpu: Callable[[], bool] | None = None,
) -> tuple[bool, str]:
    """Return (start_the_bundled_service, reason).

    Separate from :func:`resolve` on purpose: resolve answers "which endpoint",
    this answers "may we provision one here". The reason is always populated so
    the caller can print *why* nothing was started — a silent no-op is how a
    user ends up staring at a tool error with no idea what to do about it.
    """
    if docker is None:
        docker = run_docker
    if gpu is None:
        gpu = gpu_present

    if BUNDLED_CONTAINER in (docker(["ps", "--filter", f"name={BUNDLED_CONTAINER}", "--format", "{{.Names}}"]) or "").split():
        # `up` leaves it alone, and a Docker launch attaches it to its network.
        return (True, f"{BUNDLED_CONTAINER} is already running")

    raw = env.get(AUTOSTART_ENV, "").strip().lower()
    if raw in AUTOSTART_NEVER:
        return (False, f"{AUTOSTART_ENV}={raw}: auto-start is switched off")
    forced = raw in AUTOSTART_ALWAYS

    if not docker_available(docker):
        # Forced or not: without a daemon there is nothing to start. Saying so
        # beats a compose error the launch script would have to interpret.
        return (False, "Docker is not available, so the bundled ComfyUI cannot be started (run your own and it will be detected)")
    if forced:
        return (True, f"{AUTOSTART_ENV}={raw}")
    if not gpu():
        return (
            False,
            f"no GPU detected (nvidia-smi / rocm-smi / Apple), and the bundled image reserves one; set {AUTOSTART_ENV}=1 to start it anyway",
        )
    return (True, "Docker and a GPU are available")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--context", choices=("docker", "host"), required=True, help="docker: the gateway runs in a container; host: the gateway runs on this machine")
    parser.add_argument("--config", type=Path, default=None, help="path to config.yaml (used to skip when the media tools are not active)")
    parser.add_argument("--env-file", type=Path, default=None, help=f"path to a .env file consulted for {ENV_VAR} (process env wins)")
    args = parser.parse_args(argv)

    env: dict[str, str] = {}
    if args.env_file is not None:
        env.update(read_dotenv(args.env_file))
    # All of them: config.yaml can name any variable (`base_url: $MY_COMFYUI`).
    env.update({key: value for key, value in os.environ.items() if value.strip()})

    config_text: str | None = None
    if args.config is not None:
        try:
            config_text = args.config.read_text(encoding="utf-8")
        except OSError:
            config_text = None

    mode, url = resolve(context=args.context, env=env, config_text=config_text)
    if mode == "external" and url:
        print(f"external {url}")
        return 0
    if mode == "bundled":
        # The auto-start env var is read from the same two sources as the URL:
        # a value in .env is how an operator switches provisioning off for the
        # whole machine, and the process env still wins.
        start, reason = autostart_decision(env=env)
        log(f"bundled ComfyUI: {'starting' if start else 'not starting'} — {reason}")
        configured = configured_base_url(config_text, env)
        if not start and args.context == "docker" and HOST_FROM_CONTAINER in configured and not env.get(ENV_VAR, "").strip():
            # Nothing runs at either address. This one works once the owner starts
            # that ComfyUI, so the bundled container's name must not replace it.
            log(f"nothing answers at media.comfyui.base_url={configured} yet; using it anyway")
            print(f"external {configured}")
            return 0
        print("bundled start" if start else "bundled hold")
        return 0
    print(mode)
    return 0


if __name__ == "__main__":
    sys.exit(main())
