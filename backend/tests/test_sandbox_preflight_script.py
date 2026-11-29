"""Tests for scripts/sandbox-preflight.sh (AIO sandbox preflight for make dev).

Follows the pattern of test_docker_sandbox_mode_detection.py: the script is
source-guarded, so its functions are sourced into a bash subprocess and
exercised directly. Docker itself is faked with shell functions (bash resolves
functions before PATH lookups), keeping the tests hermetic.
"""

from __future__ import annotations

import os
import shutil
import subprocess
import tempfile
from pathlib import Path
from shutil import which

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
SCRIPT_PATH = REPO_ROOT / "scripts" / "sandbox-preflight.sh"
BASH_CANDIDATES = [
    Path(r"C:\Program Files\Git\bin\bash.exe"),
    Path(which("bash")) if which("bash") else None,
]
BASH_EXECUTABLE = next(
    (str(path) for path in BASH_CANDIDATES if path is not None and path.exists() and "WindowsApps" not in str(path)),
    None,
)

if BASH_EXECUTABLE is None:
    pytestmark = pytest.mark.skip(reason="bash is required for sandbox-preflight.sh tests")

LOCAL_CONFIG = """
sandbox:
  use: deerflow.sandbox.local:LocalSandboxProvider
""".strip()

AIO_CONFIG = """
sandbox:
  use: deerflow.community.aio_sandbox:AioSandboxProvider
""".strip()

AIO_CONFIG_WITH_IMAGE = """
sandbox:
  use: deerflow.community.aio_sandbox:AioSandboxProvider
  image: my.registry/sandbox:1.2.3   # pinned
""".strip()

PROVISIONER_CONFIG = """
sandbox:
  use: deerflow.community.aio_sandbox:AioSandboxProvider
  provisioner_url: http://provisioner:8002
""".strip()


def _run_sourced(config_content: str | None, snippet: str) -> subprocess.CompletedProcess:
    """Source the script, write an optional config, and run a bash snippet.

    The snippet sees the config path as $CONFIG.
    """
    with tempfile.TemporaryDirectory() as tmpdir:
        config_path = Path(tmpdir) / "config.yaml"
        if config_content is not None:
            # newline="" writes the line endings a case spells out, CRLF included.
            config_path.write_text(config_content, encoding="utf-8", newline="")

        command = f"source '{SCRIPT_PATH}' && CONFIG='{config_path}' && {snippet}"
        return subprocess.run(
            [BASH_EXECUTABLE, "-c", command],
            capture_output=True,
            text=True,
            encoding="utf-8",
        )


def _printed_value(config_content: str, function: str) -> str:
    """The value a helper prints, framed in <> so a trailing \\r stays visible.

    Text-mode capture turns a trailing carriage return into a newline, and
    ``strip()`` would then hide the very defect a CRLF case is there to catch.
    """
    result = _run_sourced(config_content, f'printf \'<%s>\' "$({function} "$CONFIG")"')
    assert result.returncode == 0, result.stderr
    return result.stdout


def _crlf(config: str) -> str:
    return config.replace("\n", "\r\n")


def _commented_heading(config: str) -> str:
    return config.replace("sandbox:\n", "sandbox:   # per-thread containers\n", 1)


CAD_CONFIG = "sandbox:\n  use: deerflow.community.aio_sandbox:AioSandboxProvider\n  image: deerflow-sandbox-cad:local\n"
EXTERNAL_CONFIG = "sandbox:\n  use: deerflow.community.aio_sandbox:AioSandboxProvider\n  base_url: http://localhost:8091\n"
SHAPES = [
    pytest.param(lambda config: config, id="lf"),
    pytest.param(_crlf, id="crlf"),
    pytest.param(_commented_heading, id="commented-heading"),
    pytest.param(lambda config: _crlf(_commented_heading(config)), id="crlf-commented-heading"),
]


# ── detect_sandbox_mode_from_config ──────────────────────────────────────────


class TestDetectSandboxMode:
    def test_missing_config_defaults_to_local(self):
        result = _run_sourced(None, 'detect_sandbox_mode_from_config "$CONFIG"')
        assert result.stdout.strip() == "local"

    def test_local_provider(self):
        result = _run_sourced(LOCAL_CONFIG, 'detect_sandbox_mode_from_config "$CONFIG"')
        assert result.stdout.strip() == "local"

    def test_aio_provider(self):
        result = _run_sourced(AIO_CONFIG, 'detect_sandbox_mode_from_config "$CONFIG"')
        assert result.stdout.strip() == "aio"

    def test_provisioner_mode(self):
        result = _run_sourced(PROVISIONER_CONFIG, 'detect_sandbox_mode_from_config "$CONFIG"')
        assert result.stdout.strip() == "provisioner"

    # The shapes sandbox-mode.sh, the Gateway's loader and migration 80 accept:
    # Windows line endings and a comment on the heading line.
    @pytest.mark.parametrize("shape", SHAPES)
    @pytest.mark.parametrize(("config", "expected"), [(AIO_CONFIG + "\n", "aio"), (PROVISIONER_CONFIG + "\n", "provisioner"), (LOCAL_CONFIG + "\n", "local")])
    def test_mode_in_every_config_shape(self, shape, config, expected):
        assert _printed_value(shape(config), "detect_sandbox_mode_from_config") == f"<{expected}>"

    @pytest.mark.parametrize("shape", SHAPES)
    @pytest.mark.parametrize("value", ["", "null", "~", '""', "''", "# not configured", "null  # not configured"])
    def test_an_empty_provisioner_url_is_per_thread_mode(self, shape, value):
        # A blank value under CRLF is a lone \r, and null is YAML's empty value.
        config = AIO_CONFIG + f"\n  provisioner_url: {value}\n"
        assert _printed_value(shape(config), "detect_sandbox_mode_from_config") == "<aio>"

    @pytest.mark.parametrize(
        "config",
        [
            pytest.param("custom:\n  sandbox:\n    use: deerflow.community.aio_sandbox:AioSandboxProvider\nsandbox: # actual\n  use: deerflow.sandbox.local:LocalSandboxProvider\n", id="nested-sandbox"),
            pytest.param("sandbox: # settings\n  use: 'custom:Other # deerflow.community.aio_sandbox:AioSandboxProvider'\n", id="provider-in-quoted-text"),
        ],
    )
    def test_only_the_top_level_provider_selects_aio(self, config):
        assert _printed_value(config, "detect_sandbox_mode_from_config") == "<local>"

    def test_an_indented_document_with_a_quoted_provider(self):
        config = "--- # document start\n  sandbox: # sandbox config\n    use: 'deerflow.community.aio_sandbox:AioSandboxProvider' # AIO\n"
        assert _printed_value(config, "detect_sandbox_mode_from_config") == "<aio>"


# ── sandbox_image_from_config ────────────────────────────────────────────────


class TestSandboxImage:
    def test_configured_image_with_trailing_comment(self):
        result = _run_sourced(AIO_CONFIG_WITH_IMAGE, 'sandbox_image_from_config "$CONFIG"')
        assert result.stdout.strip() == "my.registry/sandbox:1.2.3"

    def test_quoted_image_and_a_nested_mapping_image(self):
        # The section's own key only: network_proxy's image is not the sandbox's.
        config = 'sandbox:\n  use: deerflow.community.aio_sandbox:AioSandboxProvider\n  network_proxy:\n    image: proxy:1\n  image: "deerflow-sandbox-cad:local"  # CAD\n'
        result = _run_sourced(config, 'sandbox_image_from_config "$CONFIG"')
        assert result.stdout.strip() == "deerflow-sandbox-cad:local"

    def test_default_image_when_not_configured(self):
        result = _run_sourced(AIO_CONFIG, 'sandbox_image_from_config "$CONFIG"')
        assert result.stdout.strip() == ("enterprise-public-cn-beijing.cr.volces.com/vefaas-public/all-in-one-sandbox:latest")

    @pytest.mark.parametrize("shape", SHAPES)
    @pytest.mark.parametrize("image", ["deerflow-sandbox-cad:local", '"deerflow-sandbox-cad:local"  # CAD', "'deerflow-sandbox-cad:local'"])
    def test_cad_image_in_every_config_shape(self, shape, image):
        # sandbox_cad_image.sh configured compares this value with the CAD tag.
        config = CAD_CONFIG.replace("deerflow-sandbox-cad:local", image)
        assert _printed_value(shape(config), "sandbox_image_from_config") == "<deerflow-sandbox-cad:local>"

    @pytest.mark.parametrize("value", ["null", "~", ""])
    def test_a_null_image_is_the_default(self, value):
        config = CAD_CONFIG.replace("deerflow-sandbox-cad:local", value)
        assert _printed_value(_crlf(config), "sandbox_image_from_config") == "<enterprise-public-cn-beijing.cr.volces.com/vefaas-public/all-in-one-sandbox:latest>"


# ── aio_sandbox_preflight ────────────────────────────────────────────────────

# Fake docker as a bash function: functions shadow PATH executables, so the
# preflight exercises its logic without a real daemon. uname is pinned to
# Linux so the Apple Container branch never triggers on macOS dev machines.
_FAKE_ENV = "uname() { echo Linux; }; "


class TestAioSandboxPreflight:
    def test_local_mode_is_silent_success(self):
        result = _run_sourced(LOCAL_CONFIG, 'aio_sandbox_preflight "$CONFIG"')
        assert result.returncode == 0
        assert result.stdout.strip() == ""

    def test_provisioner_mode_skips_docker_checks(self):
        result = _run_sourced(PROVISIONER_CONFIG, 'aio_sandbox_preflight "$CONFIG"')
        assert result.returncode == 0
        assert "provisioner" in result.stdout

    def test_daemon_unreachable_fails_with_fallback_hint(self):
        fake = 'docker() { if [ "$1" = "info" ]; then return 1; fi; return 0; }; '
        result = _run_sourced(AIO_CONFIG, _FAKE_ENV + fake + 'aio_sandbox_preflight "$CONFIG"')
        assert result.returncode == 1
        assert "daemon is not reachable" in result.stderr
        assert "LocalSandboxProvider" in result.stderr

    def test_image_present_passes(self):
        fake = "docker() { return 0; }; "
        result = _run_sourced(AIO_CONFIG_WITH_IMAGE, _FAKE_ENV + fake + 'aio_sandbox_preflight "$CONFIG"')
        assert result.returncode == 0
        assert "my.registry/sandbox:1.2.3" in result.stdout
        assert "created per conversation" in result.stdout

    def test_missing_image_is_pulled(self):
        fake = 'docker() { if [ "$1" = "image" ]; then return 1; fi; if [ "$1" = "pull" ]; then echo "PULLED $2"; fi; return 0; }; '
        result = _run_sourced(AIO_CONFIG_WITH_IMAGE, _FAKE_ENV + fake + 'aio_sandbox_preflight "$CONFIG"')
        assert result.returncode == 0
        assert "PULLED my.registry/sandbox:1.2.3" in result.stdout

    def test_pull_failure_fails_with_setup_sandbox_hint(self):
        fake = 'docker() { if [ "$1" = "info" ]; then return 0; fi; return 1; }; '
        result = _run_sourced(AIO_CONFIG, _FAKE_ENV + fake + 'aio_sandbox_preflight "$CONFIG"')
        assert result.returncode == 1
        assert "failed to pull" in result.stderr
        assert "make setup-sandbox" in result.stderr
        assert "LocalSandboxProvider" in result.stderr


# ── External base_url mode ───────────────────────────────────────────────────

AIO_EXTERNAL_CONFIG = """
sandbox:
  use: deerflow.community.aio_sandbox:AioSandboxProvider
  base_url: http://localhost:8091
  request_timeout: 120.0
""".strip()


class TestSandboxBaseUrl:
    def test_base_url_parsed_with_trailing_comment(self):
        config = "sandbox:\n  use: deerflow.community.aio_sandbox:AioSandboxProvider\n  base_url: http://localhost:8091  # external\n"
        result = _run_sourced(config, 'sandbox_base_url_from_config "$CONFIG"')
        assert result.stdout.strip() == "http://localhost:8091"

    def test_base_url_empty_when_unset(self):
        result = _run_sourced(AIO_CONFIG, 'sandbox_base_url_from_config "$CONFIG"')
        assert result.stdout.strip() == ""

    @pytest.mark.parametrize("shape", SHAPES)
    @pytest.mark.parametrize("value", ["http://localhost:8091", '"http://localhost:8091"  # external', "http://localhost:8091  # external"])
    def test_base_url_in_every_config_shape(self, shape, value):
        config = EXTERNAL_CONFIG.replace("http://localhost:8091", value)
        assert _printed_value(shape(config), "sandbox_base_url_from_config") == "<http://localhost:8091>"

    @pytest.mark.parametrize("shape", SHAPES)
    @pytest.mark.parametrize("value", ["", "null", "# not set"])
    def test_an_empty_base_url_is_unset(self, shape, value):
        # A lone \r would read as an external sandbox at the URL "\r".
        config = EXTERNAL_CONFIG.replace("http://localhost:8091", value)
        assert _printed_value(shape(config), "sandbox_base_url_from_config") == "<>"


# ── Host-run Ollama reachability advisory ────────────────────────────────────

# Fake a Linux docker daemon: bridge gateway 172.17.0.1, non-Desktop OS string.
_FAKE_DOCKER_LINUX = 'docker() { if [ "$1" = "network" ]; then echo 172.17.0.1; return 0; fi; if [ "$1" = "info" ]; then echo "Ubuntu 24.04"; return 0; fi; return 0; }; '


class TestOllamaAdvisory:
    def test_warns_when_host_ollama_is_loopback_only(self):
        # Ollama answers on localhost but not on the bridge gateway.
        fake = 'curl() { case "$*" in *localhost:11434*) return 0;; *) return 1;; esac; }; ' + _FAKE_DOCKER_LINUX
        result = _run_sourced(None, _FAKE_ENV + fake + "warn_if_host_ollama_unreachable_from_containers")
        assert result.returncode == 0
        assert "OLLAMA_HOST=0.0.0.0" in result.stderr
        assert "host.docker.internal" in result.stderr

    def test_silent_when_no_host_ollama(self):
        fake = "curl() { return 1; }; " + _FAKE_DOCKER_LINUX
        result = _run_sourced(None, _FAKE_ENV + fake + "warn_if_host_ollama_unreachable_from_containers")
        assert result.returncode == 0
        assert result.stderr.strip() == ""

    def test_silent_when_gateway_reachable(self):
        fake = "curl() { return 0; }; " + _FAKE_DOCKER_LINUX
        result = _run_sourced(None, _FAKE_ENV + fake + "warn_if_host_ollama_unreachable_from_containers")
        assert result.returncode == 0
        assert result.stderr.strip() == ""

    def test_silent_on_docker_desktop(self):
        # Docker Desktop proxies host loopback for host.docker.internal.
        fake = 'curl() { case "$*" in *localhost:11434*) return 0;; *) return 1;; esac; }; docker() { if [ "$1" = "info" ]; then echo "Docker Desktop"; return 0; fi; return 1; }; '
        result = _run_sourced(None, _FAKE_ENV + fake + "warn_if_host_ollama_unreachable_from_containers")
        assert result.returncode == 0
        assert result.stderr.strip() == ""

    def test_silent_when_gateway_cannot_be_determined(self):
        # No usable docker CLI → reachability unknown → stay quiet, never guess.
        fake = 'curl() { case "$*" in *localhost:11434*) return 0;; *) return 1;; esac; }; docker() { return 1; }; '
        result = _run_sourced(None, _FAKE_ENV + fake + "warn_if_host_ollama_unreachable_from_containers")
        assert result.returncode == 0
        assert result.stderr.strip() == ""

    def test_external_preflight_success_runs_advisory(self):
        # Healthy external sandbox + loopback-only host Ollama → advisory on stderr, rc 0.
        fake = 'curl() { case "$*" in *8091*|*localhost:11434*) return 0;; *) return 1;; esac; }; ' + _FAKE_DOCKER_LINUX
        result = _run_sourced(AIO_EXTERNAL_CONFIG, _FAKE_ENV + fake + 'aio_sandbox_preflight "$CONFIG"')
        assert result.returncode == 0
        assert "already reachable" in result.stdout
        assert "OLLAMA_HOST=0.0.0.0" in result.stderr

    def test_aio_preflight_success_runs_advisory(self):
        # Per-conversation AIO mode gets the same advisory after the Docker checks pass.
        fake = 'curl() { case "$*" in *localhost:11434*) return 0;; *) return 1;; esac; }; ' + _FAKE_DOCKER_LINUX
        result = _run_sourced(AIO_CONFIG, _FAKE_ENV + fake + 'aio_sandbox_preflight "$CONFIG"')
        assert result.returncode == 0
        assert "OLLAMA_HOST=0.0.0.0" in result.stderr


class TestExternalPreflight:
    # Fake curl (health probe) and docker (compose) as shell functions.
    def test_already_reachable_is_success_without_compose(self):
        # curl succeeds immediately → no compose call.
        fake = "curl() { return 0; }; docker() { echo 'DOCKER SHOULD NOT RUN'; return 1; }; "
        result = _run_sourced(AIO_EXTERNAL_CONFIG, _FAKE_ENV + fake + 'aio_sandbox_preflight "$CONFIG"')
        assert result.returncode == 0
        assert "already reachable" in result.stdout
        assert "DOCKER SHOULD NOT RUN" not in result.stdout

    def test_unreachable_then_compose_up_then_healthy(self):
        # curl fails first (health check before up), then succeeds after up.
        fake = (
            "STATE=/tmp/pf_state_$$; rm -f $STATE; "
            'curl() { if [ -f "$STATE" ]; then return 0; else return 1; fi; }; '
            'docker() { if [ "$1" = "compose" ] && [ "$2" = "version" ]; then return 0; fi; '
            'if [ "$1" = "compose" ]; then touch "$STATE"; echo "COMPOSE UP"; return 0; fi; return 0; }; '
        )
        result = _run_sourced(AIO_EXTERNAL_CONFIG, _FAKE_ENV + fake + 'aio_sandbox_preflight "$CONFIG"')
        assert result.returncode == 0
        assert "COMPOSE UP" in result.stdout
        assert "is ready" in result.stdout

    def test_compose_up_but_never_ready_fails_with_hints(self):
        # curl always fails; compose up "succeeds" but health never passes.
        fake = 'curl() { return 1; }; docker() { if [ "$1" = "compose" ] && [ "$2" = "version" ]; then return 0; fi; return 0; }; '
        # Shorten the loop by faking sleep to a no-op so the 60s poll returns fast.
        fake = "sleep() { return 0; }; " + fake
        result = _run_sourced(AIO_EXTERNAL_CONFIG, _FAKE_ENV + fake + 'aio_sandbox_preflight "$CONFIG"')
        assert result.returncode == 1
        assert "did not become ready" in result.stderr
        assert "make sandbox-logs" in result.stderr
        assert "make sandbox-disable" in result.stderr

    def test_no_compose_available_fails_with_hints(self):
        # curl fails, docker compose version fails, docker-compose absent.
        fake = "curl() { return 1; }; docker() { return 1; }; command() { return 1; }; "
        result = _run_sourced(AIO_EXTERNAL_CONFIG, _FAKE_ENV + fake + 'aio_sandbox_preflight "$CONFIG"')
        assert result.returncode == 1
        assert "make sandbox-disable" in result.stderr


# ── Apple Container only in the open network mode ────────────────────────────

# The AIO provider runs sandboxes on Apple Container only on macOS with the
# `container` CLI and sandbox.network.mode open; allowlist and isolated keep
# Docker (LocalContainerBackend._detect_runtime). Other scripts source these
# helpers by name.

NETWORK_CONFIG = "sandbox:\n  use: deerflow.community.aio_sandbox:AioSandboxProvider\n  image: deerflow-sandbox-cad:local\n  network:\n    mode: {mode}\n"


class TestSandboxNetworkMode:
    @pytest.mark.parametrize("shape", SHAPES)
    @pytest.mark.parametrize("mode", ["allowlist", "isolated", "open", '"isolated"  # no egress'])
    def test_mode_in_every_config_shape(self, shape, mode):
        expected = mode.split()[0].strip('"')
        assert _printed_value(shape(NETWORK_CONFIG.format(mode=mode)), "sandbox_network_mode_from_config") == f"<{expected}>"

    @pytest.mark.parametrize(
        "config",
        [
            pytest.param(None, id="no-config"),
            pytest.param(AIO_CONFIG, id="no-network-section"),
            pytest.param(AIO_CONFIG + "\n  network:\n    allow_domains:\n      - pypi.org\n", id="no-mode"),
            pytest.param(NETWORK_CONFIG.format(mode="null"), id="null-mode"),
            # Only sandbox.network.mode counts, not a mode key in another mapping.
            pytest.param(AIO_CONFIG + "\n  network_proxy:\n    mode: isolated\n  network:\n    options:\n      mode: isolated\nother:\n  network:\n    mode: isolated\n", id="decoys"),
        ],
    )
    def test_absent_mode_is_open(self, config):
        assert _printed_value(config, "sandbox_network_mode_from_config") == "<open>"


FAKE_DOCKER = '#!/usr/bin/env bash\nprintf "%s\\n" "$*" >> "$FAKE_CALLS/docker"\nexit 0\n'
# Records how the preflight called it, the way test_sandbox_cad_image_script.py's
# launcher checkout does, so no real build, lock or log is touched.
FAKE_CAD_SCRIPT = '#!/usr/bin/env bash\nprintf "%s\\n" "$*" >> "$FAKE_CALLS/cad"\nexit 0\n'


@pytest.fixture
def mac_host(tmp_path):
    """A checkout copy of the preflight, and a PATH that looks like a Mac with Apple Container."""
    checkout = tmp_path / "checkout"
    (checkout / "scripts").mkdir(parents=True)
    shutil.copy2(SCRIPT_PATH, checkout / "scripts" / "sandbox-preflight.sh")
    (checkout / "scripts" / "sandbox_cad_image.sh").write_text(FAKE_CAD_SCRIPT, encoding="utf-8", newline="\n")
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    fakes = {
        "uname": "#!/usr/bin/env bash\necho Darwin\n",
        "container": "#!/usr/bin/env bash\nexit 0\n",
        "docker": FAKE_DOCKER,
        # No host Ollama answers, so the advisory stays quiet and offline.
        "curl": "#!/usr/bin/env bash\nexit 7\n",
    }
    for name, body in fakes.items():
        (bin_dir / name).write_text(body, encoding="utf-8", newline="\n")
        (bin_dir / name).chmod(0o755)
    calls = tmp_path / "calls"
    calls.mkdir()
    env = {**os.environ, "PATH": f"{bin_dir}{os.pathsep}{os.environ['PATH']}", "FAKE_CALLS": str(calls)}

    def calls_of(name: str) -> list[str]:
        path = calls / name
        return path.read_text(encoding="utf-8").splitlines() if path.exists() else []

    return checkout, bin_dir, env, calls_of


def _bash(args: list[str], env: dict[str, str]) -> subprocess.CompletedProcess:
    return subprocess.run([BASH_EXECUTABLE, *args], env=env, capture_output=True, text=True, encoding="utf-8", timeout=30, check=False)


@pytest.mark.skipif(os.name == "nt", reason="the fake uname, container and docker are POSIX executables on PATH")
class TestAppleContainerDetection:
    @pytest.mark.parametrize(("mode", "expected"), [(None, 0), ("open", 0), ("allowlist", 1), ("isolated", 1)])
    def test_only_the_open_mode_runs_on_apple_container(self, mac_host, tmp_path, mode, expected):
        checkout, _, env, _ = mac_host
        config = tmp_path / "config.yaml"
        config.write_text(AIO_CONFIG + "\n" if mode is None else NETWORK_CONFIG.format(mode=mode), encoding="utf-8", newline="")

        result = _bash(["-c", 'source "$1" && apple_container_runs_sandboxes "$2"', "probe", str(checkout / "scripts" / "sandbox-preflight.sh"), str(config)], env)

        assert result.returncode == expected, result.stderr

    @pytest.mark.parametrize("config", ["", "missing.yaml"])
    def test_without_a_config_the_host_decides(self, mac_host, tmp_path, config):
        checkout, bin_dir, env, _ = mac_host
        script = str(checkout / "scripts" / "sandbox-preflight.sh")
        probe = 'source "$1" && apple_container_runs_sandboxes "$2"'

        assert _bash(["-c", probe, "probe", script, config], env).returncode == 0
        (bin_dir / "container").unlink()
        assert _bash(["-c", probe, "probe", script, config], env).returncode == 1

    def test_the_open_mode_takes_the_apple_container_branch(self, mac_host, tmp_path):
        checkout, _, env, calls_of = mac_host
        config = tmp_path / "config.yaml"
        config.write_text(NETWORK_CONFIG.format(mode="open"), encoding="utf-8", newline="")

        result = _bash([str(checkout / "scripts" / "sandbox-preflight.sh"), str(config)], env)

        assert result.returncode == 0, result.stderr
        assert "Apple Container detected" in result.stdout
        assert calls_of("docker") == [] and calls_of("cad") == []

    @pytest.mark.parametrize("shape", SHAPES)
    def test_a_restricted_mode_checks_docker_and_ensures_the_cad_image(self, mac_host, tmp_path, shape):
        checkout, _, env, calls_of = mac_host
        config = tmp_path / "config.yaml"
        config.write_text(shape(NETWORK_CONFIG.format(mode="allowlist")), encoding="utf-8", newline="")

        result = _bash([str(checkout / "scripts" / "sandbox-preflight.sh"), str(config)], env)

        assert result.returncode == 0, result.stdout + result.stderr
        assert "Apple Container detected" not in result.stdout
        assert "info" in calls_of("docker")
        # ensure gets the config the preflight checked, so its own Apple
        # Container check reads the same network mode.
        assert calls_of("cad") == [f"ensure --config {config}"]
