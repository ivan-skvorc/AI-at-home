#!/usr/bin/env python3
"""Enable or disable the containerized AIO sandbox in config.yaml.

Rewrites ONLY the top-level ``sandbox:`` section, by text surgery (find the
section start and the next top-level key), so the rest of config.yaml —
comments, other sections, ollama-sync markers — is left byte-for-byte intact.
The existing ``environment:`` block is preserved across both directions.

Usage:
    python3 scripts/sandbox_toggle.py enable                    # → AIO local container mode (per-thread containers)
    python3 scripts/sandbox_toggle.py enable --image stock      # → the same, on the stock image
    python3 scripts/sandbox_toggle.py enable --mode external    # → AIO external mode (localhost:8091)
    python3 scripts/sandbox_toggle.py disable                   # → LocalSandboxProvider default

Modes for ``enable``:
- ``container`` (default): DeerFlow spawns one container per thread and mounts
  that thread's user-data directories, so /mnt/user-data is host-backed — uploads,
  outputs, and present_files all work.
- ``external``: one externally-managed container (`make sandbox-up`); DeerFlow
  never creates or destroys it. It serves every conversation, so no conversation's
  folders can be mounted into it: files written in the sandbox are not host-backed,
  and present_files can't surface them. ``enable`` without ``--mode`` on a config
  in this mode switches it to container mode and prints the way back.

Images for container mode: the CAD image (``--image cad``, the default where
Docker runs the sandboxes), built locally FROM the stock pinned tag
(docker/sandbox-cad) by scripts/sandbox_cad_image.sh on the next launch, or the
stock tag itself (``--image stock``). The CAD image is a superset of the stock
one. On macOS with Apple Container (the runtime the AIO provider of a host-run
Gateway, `make dev` or `make start`, prefers there while ``sandbox.network.mode``
is open) a local Docker tag is invisible, so the default is the stock tag. An
image means nothing to external mode, whose container `make sandbox-up` starts, so
``--image`` is refused there. When the config is already in container mode,
only the ``image:`` line changes, so ``devices:``, ``expose_ports:`` and the
other keys an operator set survive the switch; without ``--image`` that line
goes back to the default.

Guarantees:
- Edits the config.yaml the Gateway loads, the one config-upgrade.sh upgrades:
  DEER_FLOW_CONFIG_PATH, then ${DEER_FLOW_PROJECT_ROOT:-checkout}/config.yaml,
  then backend/config.yaml, then the checkout's, relative paths from backend/.
  A missing DEER_FLOW_CONFIG_PATH file or an invalid DEER_FLOW_PROJECT_ROOT
  aborts (exit 1) instead of editing a fallback file.
- config.yaml is backed up to config.yaml.bak before any write.
- Idempotent: enabling the mode and image already set / disabling when
  already-local prints a notice and does not rewrite (no new backup).
- Hard-aborts (exit 1) if config.yaml has duplicate top-level ``sandbox:`` keys,
  naming the key and both line numbers.
- Aborts (exit 1) with a pointer to ``make config`` if config.yaml is missing.
"""

from __future__ import annotations

import importlib.util
import os
import platform
import re
import shutil
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent

AIO_PROVIDER = "deerflow.community.aio_sandbox:AioSandboxProvider"
# The catalog's short name for the same provider; the Gateway accepts both.
AIO_PROVIDER_ID = "aio"
# The one address external mode writes: where `make sandbox-up` publishes its container.
EXTERNAL_BASE_URL = "http://localhost:8091"
LOCAL_PROVIDER = "deerflow.sandbox.local:LocalSandboxProvider"

# Working AIO sandbox image, kept in lockstep with the external-mode container in
# docker/docker-compose.sandbox.yml. Container mode spawns its own container from
# this image, so it must be pinned: the provider's fallback DEFAULT_IMAGE is a
# `:latest` mirror tag frozen on a pre-1.9.3 digest that lacks the /v1/bash/*
# routes, which would leave the agent's env-bearing bash broken out of the box.
AIO_SANDBOX_IMAGE = "ghcr.io/agent-infra/sandbox:1.11.0"

# Images ``--image`` can name. The CAD image is built locally FROM the tag above
# (docker/sandbox-cad); there is no registry to pull it from. Every launch path
# runs scripts/sandbox_cad_image.sh ensure, which tags the stock image as the CAD
# image until the real one is built in the background (FORK.md §58).
CAD_SANDBOX_IMAGE = "deerflow-sandbox-cad:local"
NAMED_IMAGES = {"cad": CAD_SANDBOX_IMAGE, "stock": AIO_SANDBOX_IMAGE}


def sandbox_network_mode(sandbox: object) -> str:
    """The ``network.mode`` of a parsed ``sandbox:`` section, as the AIO provider reads it.

    SandboxNetworkConfig defaults the mode to open, so a section without a
    ``network:`` mapping, or a mapping without a ``mode:``, is open.
    """
    network = sandbox.get("network") if isinstance(sandbox, dict) else None
    mode = network.get("mode") if isinstance(network, dict) else None
    return "open" if mode is None else str(mode)


def apple_container_runtime(network_mode: str) -> bool:
    """True where a host-run Gateway's AIO provider runs the sandboxes on Apple Container.

    LocalContainerBackend._detect_runtime picks Apple Container only on Darwin,
    with its CLI present, and with ``sandbox.network.mode`` open: the restricted
    modes (allowlist, isolated) need Docker's networks, so they run on Docker
    even where the CLI exists. Apple Container cannot see a locally built Docker
    tag. The Gateway of `make up` and `make docker-start` runs in a Linux
    container and uses Docker even here.
    """
    return network_mode == "open" and platform.system() == "Darwin" and shutil.which("container") is not None


def default_container_image(network_mode: str) -> str:
    """The image container mode writes when none is named: CAD, except under Apple Container."""
    return AIO_SANDBOX_IMAGE if apple_container_runtime(network_mode) else CAD_SANDBOX_IMAGE


DEFAULT_ENVIRONMENT = ["  environment:", "    GITHUB_TOKEN: $GITHUB_TOKEN"]

_TOP_KEY = re.compile(r"^([A-Za-z_][\w-]*):")


def _load_yaml_guard():
    """Load the shared duplicate-key detector (prefer installed package)."""
    try:
        from deerflow.config.yaml_guard import DuplicateKeyError, safe_load_guarded

        return safe_load_guarded, DuplicateKeyError
    except ImportError:
        guard_path = REPO_ROOT / "backend" / "packages" / "harness" / "deerflow" / "config" / "yaml_guard.py"
        spec = importlib.util.spec_from_file_location("_deerflow_yaml_guard", guard_path)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module.safe_load_guarded, module.DuplicateKeyError


def _load_config_upgrade():
    """Load scripts/config_upgrade.py by path: this script runs without scripts/ on sys.path."""
    spec = importlib.util.spec_from_file_location("_deerflow_config_upgrade", Path(__file__).resolve().parent / "config_upgrade.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def resolve_config_path() -> Path | None:
    """Return the config.yaml the Gateway loads, or None when none exists yet.

    The lookup is config_upgrade.resolve_config_path, which asks the harness
    resolver where it is importable and applies the same order by hand where it
    is not (a Docker-only host's python3). With both <checkout>/config.yaml and
    backend/config.yaml present the Gateway reads the checkout copy, so editing
    the backend copy would change a file nothing loads.

    Relative DEER_FLOW_CONFIG_PATH and DEER_FLOW_PROJECT_ROOT values resolve
    from backend/, where the Gateway runs (serve.sh's resolve_gateway_config
    anchors them there too). Only the uv branch of backend-python.sh starts
    in backend/; its host-python branch and configure.py start in the
    checkout, so the lookup runs from backend/ whatever the working directory.

    Raises ValueError when DEER_FLOW_CONFIG_PATH names a missing file,
    DEER_FLOW_PROJECT_ROOT is invalid or DEER_FLOW_ENV_FILE is unreadable: the
    Gateway would not start, so no fallback file may be edited in its place.
    """
    config_upgrade = _load_config_upgrade()
    previous = os.getcwd()
    os.chdir(REPO_ROOT / "backend")
    try:
        return config_upgrade.resolve_config_path(REPO_ROOT)
    finally:
        os.chdir(previous)


def find_section_bounds(lines: list[str], key: str) -> tuple[int, int] | None:
    """Return (start, end) line indices for a top-level ``key:`` block.

    ``start`` is the index of the ``key:`` line; ``end`` is the index of the
    next top-level key (or len(lines)). Returns None if not found.
    """
    start = None
    for i, line in enumerate(lines):
        m = _TOP_KEY.match(line)
        if m and m.group(1) == key:
            start = i
            break
    if start is None:
        return None

    end = len(lines)
    for i in range(start + 1, len(lines)):
        line = lines[i]
        if not line or line[0].isspace() or line.lstrip().startswith("#"):
            continue
        if _TOP_KEY.match(line):
            end = i
            break
    return start, end


def extract_environment_block(section_lines: list[str]) -> list[str] | None:
    """Extract the ``environment:`` sub-block from a sandbox section body.

    Returns the block lines (the ``environment:`` key line plus its more-indented
    children, comments and blanks within the block included), or None if there
    is no environment mapping with entries.
    """
    env_start = None
    env_indent = 0
    for i, line in enumerate(section_lines):
        stripped = line.lstrip()
        if stripped.startswith("#") or not stripped:
            continue
        if re.match(r"^environment:\s*$", stripped) or re.match(r"^environment:\s*\S", stripped):
            env_start = i
            env_indent = len(line) - len(stripped)
            break
    if env_start is None:
        return None

    block = [section_lines[env_start]]
    for line in section_lines[env_start + 1 :]:
        if not line.strip():
            block.append(line)
            continue
        indent = len(line) - len(line.lstrip())
        if indent > env_indent:
            block.append(line)
        else:
            break

    # Trim trailing blank lines inside the captured block.
    while len(block) > 1 and not block[-1].strip():
        block.pop()

    # Only meaningful if it actually has at least one child entry.
    has_entry = any(len(ln) - len(ln.lstrip()) > env_indent and ln.strip() and not ln.lstrip().startswith("#") for ln in block[1:])
    return block if has_entry else None


def current_provider(section_lines: list[str]) -> str | None:
    """Return the value of ``use:`` inside the sandbox section, if present."""
    for line in section_lines:
        m = re.match(r"^\s*use:\s*(\S+)", line)
        if m:
            return m.group(1)
    return None


def build_enabled_section(environment: list[str] | None) -> list[str]:
    """Build the AIO external-mode sandbox section."""
    lines = [
        "sandbox:",
        f"  use: {AIO_PROVIDER}",
        "  # Containerized AIO sandbox managed via `make sandbox-up`",
        "  # (docker/docker-compose.sandbox.yml). DeerFlow connects to it but",
        "  # never creates or destroys it.",
        f"  base_url: {EXTERNAL_BASE_URL}",
        "  request_timeout: 120.0",
    ]
    lines.extend(environment if environment is not None else DEFAULT_ENVIRONMENT)
    return lines


def build_enabled_container_section(environment: list[str] | None, image: str = CAD_SANDBOX_IMAGE) -> list[str]:
    """Build the AIO local-container-mode sandbox section (per-thread containers)."""
    lines = [
        "sandbox:",
        f"  use: {AIO_PROVIDER}",
        "  # Local container mode: DeerFlow spawns one sandbox container per thread",
        "  # and mounts that thread's user-data directories, so /mnt/user-data is",
        "  # host-backed (uploads, outputs, and present_files all work). Requires a",
        "  # local Docker daemon; no `make sandbox-up` needed.",
        f"  # The CAD image ({CAD_SANDBOX_IMAGE}) is built on this host FROM the pinned",
        f"  # {AIO_SANDBOX_IMAGE} (docker/docker-compose.sandbox.yml) and adds the CAD",
        "  # tools; every launch keeps it current. IMAGE=stock pins the stock tag. Do NOT",
        "  # drop to :latest — that mirror tag lacks the /v1/bash/* routes the agent needs.",
        f"  image: {image}",
        "  # Wall-clock deadline for one bash command in the sandbox; raise it for",
        "  # long installs/builds. Each command carries its own request budget, so",
        "  # request_timeout only covers session creation and the file/list calls.",
        "  bash_command_timeout: 1800",
        "  request_timeout: 1800.0",
        "  # Keep debug sessions warm for an hour before idle reclaim.",
        "  idle_timeout: 3600",
        "  # Publish extra ports 1:1 to localhost so a program under debug is",
        "  # reachable from the host browser (one container at a time per port):",
        "  # expose_ports: [8000, 3000]",
        "  # Grant extra capabilities, e.g. so gdb/strace can attach:",
        "  # extra_capabilities: [SYS_PTRACE]",
        "  # Hardware-accelerated VMs: forward the host's /dev/kvm (the host must",
        "  # have it; read the `devices:` note in config.example.yaml first):",
        "  # devices: [/dev/kvm]",
    ]
    lines.extend(environment if environment is not None else DEFAULT_ENVIRONMENT)
    return lines


def build_disabled_section(environment: list[str] | None) -> list[str]:
    """Build the LocalSandboxProvider default sandbox section."""
    lines = [
        "sandbox:",
        f"  use: {LOCAL_PROVIDER}",
        "  # File tools only: the local provider runs no bash. Go back with",
        "  # `make sandbox-enable MODE=container` for a shell.",
    ]
    if environment is not None:
        lines.extend(environment)
    return lines


def write_section(config_path: Path, new_section: list[str], start: int, end: int, lines: list[str]) -> None:
    backup = config_path.with_suffix(".yaml.bak")
    shutil.copy2(config_path, backup)
    print(f"Backed up to {backup.name}")
    new_lines = lines[:start] + new_section + lines[end:]
    text = "\n".join(new_lines)
    if config_path.read_text(encoding="utf-8").endswith("\n") and not text.endswith("\n"):
        text += "\n"
    config_path.write_text(text, encoding="utf-8")


def find_image_line(section_lines: list[str]) -> tuple[int | None, str | None, int]:
    """Locate the section's own ``image:`` key.

    Returns (index, value, indent): the index into ``section_lines`` and the
    value of the ``image:`` line at the same indent as ``use:`` (None, None when
    absent), and that indent, so a nested ``image:`` of a sub-mapping is never
    taken for the sandbox's own.
    """
    indent = 2
    for line in section_lines:
        m = re.match(r"^(\s*)use:", line)
        if m:
            indent = len(m.group(1))
            break
    for i, line in enumerate(section_lines):
        m = re.match(r"^(\s*)image:(.*)$", line)
        if m and len(m.group(1)) == indent:
            return i, m.group(2).split("#", 1)[0].strip().strip("'\"") or None, indent
    return None, None, indent


def switch_image(config_path: Path, lines: list[str], start: int, end: int, image: str, network_mode: str) -> int:
    """Point an AIO container-mode section at ``image`` by changing one line.

    ``network_mode`` is the section's own, which this change keeps.
    """
    section_lines = lines[start + 1 : end]
    index, current, indent = find_image_line(section_lines)
    if current == image:
        print(f"OK sandbox is already set to AIO container mode with image {image} — no change.")
        return 0
    new_line = f"{' ' * indent}image: {image}"
    if index is None:
        # No image: the provider would fall back to its broken :latest default,
        # so pin one right after `use:`.
        use_index = next((i for i, ln in enumerate(section_lines) if re.match(r"^\s*use:", ln)), -1)
        section_lines.insert(use_index + 1, new_line)
    else:
        section_lines[index] = new_line
    print(f"Switching the AIO container-mode image: {current or '(none)'} -> {image}")
    write_section(config_path, [lines[start], *section_lines], start, end, lines)
    print("OK sandbox image updated; the rest of the sandbox section is unchanged.")
    print_image_hint(image, network_mode)
    return 0


def print_image_hint(image: str, network_mode: str, *, containers_may_run: bool = True) -> None:
    """Say what the operator does next after the container image changed.

    ``network_mode`` is that of the section just written, which decides whether
    Apple Container or Docker runs its sandboxes.
    """
    if image == CAD_SANDBOX_IMAGE and apple_container_runtime(network_mode):
        # Only a Gateway that runs on the host picks Apple Container; the one in
        # `make up`'s or `make docker-start`'s Linux container uses Docker, and
        # those launchers build the tag (sandbox_cad_image.sh ensure --docker).
        print("  ⚠ Under make dev and make start, Apple Container runs the sandboxes here and cannot see the local")
        print(f"    Docker tag {CAD_SANDBOX_IMAGE}; for those, go back with `make sandbox-enable MODE=container IMAGE=stock`.")
        print("    Under make up and make docker-start the sandboxes run on Docker, which builds the tag itself.")
    elif image == CAD_SANDBOX_IMAGE:
        print(f"  {CAD_SANDBOX_IMAGE} builds itself: the next start (make dev, make up) builds it in the background")
        print("  and starts sandboxes from the stock image until it is done. `make sandbox-cad-image` builds it now.")
    if not containers_may_run:
        return
    # A restarted Gateway adopts a labelled sandbox container whatever its image
    # (LocalContainerBackend compares the image only for unlabelled ones).
    print("  Remove the running sandbox containers, then restart the Gateway: a restarted Gateway keeps")
    print("  using a running container whatever its image. `make stop` and `make docker-stop` remove")
    print("  them; otherwise run `bash scripts/cleanup-containers.sh`.")


def current_aio_mode(section_lines: list[str]) -> str:
    """Return "external" when the section pins a base_url, else "container"."""
    return "external" if current_base_url(section_lines) else "container"


def current_base_url(section_lines: list[str]) -> str | None:
    """The address of the external container the section names, or None without one."""
    for line in section_lines:
        stripped = line.split("#", 1)[0].strip()
        if stripped.startswith("base_url:"):
            value = stripped.split(":", 1)[1].strip().strip("'\"")
            if value:
                return value
    return None


def toggle(action: str, config_path: Path, mode: str = "container", image: str | None = None) -> int:
    """Rewrite the sandbox section; ``image`` is a key of NAMED_IMAGES, container mode only."""
    if image is not None and (action != "enable" or mode != "container"):
        print("✗ --image applies only to `enable --mode container`: external mode connects to the one")
        print("  container `make sandbox-up` starts, which never uses the configured image.")
        return 2
    safe_load_guarded, duplicate_key_error = _load_yaml_guard()
    raw = config_path.read_text(encoding="utf-8")
    try:
        parsed = safe_load_guarded(raw, source=str(config_path))
    except duplicate_key_error as exc:
        print(f"✗ {exc}")
        print("  Remove one of the duplicate sections from config.yaml, then retry.")
        return 1

    lines = raw.splitlines()
    bounds = find_section_bounds(lines, "sandbox")
    if bounds is None:
        print("✗ No top-level `sandbox:` section found in config.yaml.")
        print("  Run `make config` to regenerate it from config.example.yaml.")
        return 1
    start, end = bounds
    section_lines = lines[start + 1 : end]
    provider = current_provider(section_lines)
    if provider == AIO_PROVIDER_ID:
        provider = AIO_PROVIDER
    environment = extract_environment_block(section_lines)
    external_base_url = current_base_url(section_lines) if provider == AIO_PROVIDER else None

    target = AIO_PROVIDER if action == "enable" else LOCAL_PROVIDER
    if provider == target:
        if action == "disable":
            print("OK sandbox is already set to LocalSandboxProvider — no change.")
            return 0
        if current_aio_mode(section_lines) == mode:
            if mode == "container":
                # Only the image line changes, so the section keeps its own
                # network: mapping, and with it the runtime that will run it.
                network_mode = sandbox_network_mode(parsed.get("sandbox") if isinstance(parsed, dict) else None)
                target_image = NAMED_IMAGES[image] if image is not None else default_container_image(network_mode)
                return switch_image(config_path, lines, start, end, target_image, network_mode)
            print(f"OK sandbox is already set to AIO {mode} mode — no change.")
            return 0

    if action == "enable" and mode == "container":
        # The section is written anew and carries no network: mapping, so its
        # mode is open whatever the replaced section said.
        target_image = NAMED_IMAGES[image] if image is not None else default_container_image("open")
        new_section = build_enabled_container_section(environment, target_image)
        print("Enabling AIO sandbox in local container mode (one container per thread).")
        print("  Requires a running Docker daemon; containers start on first use.")
        if external_base_url == EXTERNAL_BASE_URL:
            print(f"  This replaces external mode (base_url {external_base_url}); `make sandbox-enable MODE=external` goes back.")
        elif external_base_url:
            # MODE=external would write its own fixed address, not this one.
            print(f"  This replaces external mode (base_url {external_base_url}); to go back, restore the sandbox: section from config.yaml.bak.")
    elif action == "enable":
        new_section = build_enabled_section(environment)
        print(f"Enabling containerized AIO sandbox (base_url: {EXTERNAL_BASE_URL}).")
        print("  Start it with: make sandbox-up")
    else:
        new_section = build_disabled_section(environment)
        print("Disabling containerized sandbox — reverting to LocalSandboxProvider.")

    write_section(config_path, new_section, start, end, lines)
    print("OK sandbox section updated.")
    if action == "enable" and mode == "container":
        # Coming from the local or the external sandbox, no per-thread container runs yet.
        print_image_hint(target_image, "open", containers_may_run=False)
    return 0


def main(argv: list[str]) -> int:
    usage = f"usage: sandbox_toggle.py {{enable [--mode {{external|container}}] [--image {{{'|'.join(NAMED_IMAGES)}}}]|disable}}"
    args = argv[1:]
    if not args or args[0] not in ("enable", "disable"):
        print(usage, file=sys.stderr)
        return 2
    action = args[0]
    options = {"--mode": ("external", "container"), "--image": tuple(NAMED_IMAGES)}
    chosen: dict[str, str] = {}
    rest = args[1:]
    if rest and action != "enable":
        print(usage, file=sys.stderr)
        return 2
    while rest:
        if len(rest) < 2 or rest[0] not in options or rest[0] in chosen or rest[1] not in options[rest[0]]:
            print(usage, file=sys.stderr)
            return 2
        chosen[rest[0]] = rest[1]
        rest = rest[2:]
    mode = chosen.get("--mode", "container")
    image = chosen.get("--image")
    if image is not None and mode != "container":
        print(f"✗ --image {image} needs --mode container (make sandbox-enable MODE=container IMAGE={image}):", file=sys.stderr)
        print("  external mode connects to the one container `make sandbox-up` starts, which never uses the configured image.", file=sys.stderr)
        return 2
    try:
        config_path = resolve_config_path()
    except ValueError as exc:
        print(f"✗ {exc}")
        print("  The Gateway would not start with this setting either; fix it, then retry.")
        return 1
    if config_path is None:
        print("✗ No config.yaml found.")
        print("  Run `make config` (or `make setup`) to create it first.")
        return 1
    return toggle(action, config_path, mode, image)


if __name__ == "__main__":
    sys.exit(main(sys.argv))
