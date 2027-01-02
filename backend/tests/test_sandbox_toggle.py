"""Tests for scripts/sandbox_toggle.py (make sandbox-enable / sandbox-disable).

Rewrites ONLY the top-level sandbox: section, preserving the rest of the file
and the environment: block, idempotent, backing up first, and hard-aborting on
duplicate sandbox: keys. Container mode is the mode without --mode, in the
script and in the Makefile. It writes the CAD image by default (the
stock tag where Apple Container runs the sandboxes: macOS with its CLI and an
open sandbox.network.mode); IMAGE=stock and IMAGE=cad pick one, and on a
section already in container mode only the image: line changes. The file it
edits is the one the Gateway loads.
"""

from __future__ import annotations

import importlib.util
import inspect
import re
import shutil
import sys
from pathlib import Path

import pytest
import yaml

REPO_ROOT = Path(__file__).resolve().parents[2]
SCRIPT_PATH = REPO_ROOT / "scripts" / "sandbox_toggle.py"


def _load_script():
    spec = importlib.util.spec_from_file_location("sandbox_toggle", SCRIPT_PATH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


toggle = _load_script()

CAD = "deerflow-sandbox-cad:local"
STOCK = "ghcr.io/agent-infra/sandbox:1.11.0"


def _host(monkeypatch, system: str, cli: str | None) -> None:
    """Answer platform.system and shutil.which as ``system`` does, with Apple Container's CLI at ``cli``."""
    monkeypatch.setattr(toggle.platform, "system", lambda: system)
    monkeypatch.setattr(toggle.shutil, "which", lambda name: cli if name == "container" else None)


@pytest.fixture(autouse=True)
def docker_runs_the_sandboxes(monkeypatch):
    """Every case runs as on Linux; the Apple Container ones say so."""
    _host(monkeypatch, "Linux", None)


@pytest.fixture
def apple_container(monkeypatch):
    """A Mac with Apple Container's CLI, where the provider runs open-network sandboxes on it."""
    _host(monkeypatch, "Darwin", "/usr/local/bin/container")


LOCAL_CONFIG = """\
config_version: 3
models:
  - name: gpt
    use: langchain_openai:ChatOpenAI
    model: gpt-test
sandbox:
  use: deerflow.sandbox.local:LocalSandboxProvider
  allow_host_bash: false
  bash_command_timeout: 600
tools: []
"""

AIO_CONFIG_WITH_ENV = """\
config_version: 3
sandbox:
  use: deerflow.community.aio_sandbox:AioSandboxProvider
  base_url: http://localhost:8091
  request_timeout: 120.0
  environment:
    GITHUB_TOKEN: $GITHUB_TOKEN
    CUSTOM_VAR: hello
tools: []
"""


def _write(tmp_path: Path, content: str) -> Path:
    p = tmp_path / "config.yaml"
    p.write_text(content, encoding="utf-8")
    return p


class TestTheDefaultMode:
    """`make sandbox-enable` without MODE= picks the mode that keeps the agent's files."""

    def test_the_makefile_and_the_script_agree_on_container_mode(self):
        makefile = (REPO_ROOT / "Makefile").read_text(encoding="utf-8")
        [written] = re.findall(r"^SANDBOX_MODE \?= \$\(or \$\(MODE\),(\w+)\)$", makefile, flags=re.MULTILINE)
        assert written == "container"
        assert inspect.signature(toggle.toggle).parameters["mode"].default == written

    def test_a_bare_enable_writes_no_base_url(self, tmp_path, monkeypatch):
        config = _write(tmp_path, LOCAL_CONFIG)
        monkeypatch.setattr(toggle, "resolve_config_path", lambda: config)
        assert toggle.main(["sandbox_toggle.py", "enable"]) == 0
        block = yaml.safe_load(config.read_text(encoding="utf-8"))["sandbox"]
        assert block["use"] == "deerflow.community.aio_sandbox:AioSandboxProvider"
        assert "base_url" not in block

    def test_a_bare_enable_switches_an_external_config_and_says_how_to_go_back(self, tmp_path, monkeypatch, capsys):
        config = _write(tmp_path, AIO_CONFIG_WITH_ENV)
        monkeypatch.setattr(toggle, "resolve_config_path", lambda: config)
        assert toggle.main(["sandbox_toggle.py", "enable"]) == 0
        block = yaml.safe_load(config.read_text(encoding="utf-8"))["sandbox"]
        assert "base_url" not in block
        assert block["environment"] == {"GITHUB_TOKEN": "$GITHUB_TOKEN", "CUSTOM_VAR": "hello"}
        assert (tmp_path / "config.yaml.bak").read_text(encoding="utf-8") == AIO_CONFIG_WITH_ENV
        out = capsys.readouterr().out
        assert "http://localhost:8091" in out and "make sandbox-enable MODE=external" in out

    @pytest.mark.parametrize("use", ["aio", "deerflow.community.aio_sandbox:AioSandboxProvider"])
    @pytest.mark.parametrize(
        ("base_url", "way_back"),
        [("http://localhost:8091", "make sandbox-enable MODE=external"), ('"http://localhost:8091"', "make sandbox-enable MODE=external"), ("http://nas.local:9000", "config.yaml.bak")],
    )
    def test_the_way_back_leads_to_the_address_that_was_set(self, tmp_path, capsys, use, base_url, way_back):
        """MODE=external writes localhost:8091 whatever stood there before."""
        config = _write(tmp_path, f"sandbox:\n  use: {use}\n  base_url: {base_url}\ntools: []\n")
        assert toggle.toggle("enable", config) == 0
        assert "base_url" not in yaml.safe_load(config.read_text(encoding="utf-8"))["sandbox"]
        [line] = [line for line in capsys.readouterr().out.splitlines() if "replaces external mode" in line]
        assert base_url.strip('"') in line and way_back in line
        assert ("MODE=external" in line) == (way_back != "config.yaml.bak")

    def test_the_short_provider_name_is_the_same_provider(self, tmp_path):
        config = _write(tmp_path, "sandbox:\n  use: aio\n  image: mine:1\n  network:\n    mode: isolated\ntools: []\n")
        assert toggle.toggle("enable", config, image="stock") == 0
        assert yaml.safe_load(config.read_text(encoding="utf-8"))["sandbox"] == {"use": "aio", "image": STOCK, "network": {"mode": "isolated"}}

    def test_a_switch_from_the_local_sandbox_names_no_external_mode(self, tmp_path, capsys):
        config = _write(tmp_path, LOCAL_CONFIG)
        assert toggle.toggle("enable", config) == 0
        assert "MODE=external" not in capsys.readouterr().out


class TestEnableExternalMode:
    def test_enable_writes_external_mode_and_backs_up(self, tmp_path, capsys):
        config = _write(tmp_path, LOCAL_CONFIG)
        rc = toggle.toggle("enable", config, mode="external")
        assert rc == 0
        text = config.read_text(encoding="utf-8")
        assert "use: deerflow.community.aio_sandbox:AioSandboxProvider" in text
        assert "base_url: http://localhost:8091" in text
        assert "request_timeout: 120.0" in text
        # env defaulted since none existed
        assert "GITHUB_TOKEN: $GITHUB_TOKEN" in text
        # other sections untouched
        assert "config_version: 3" in text
        assert "name: gpt" in text
        assert text.rstrip().endswith("tools: []")
        assert (tmp_path / "config.yaml.bak").exists()

    def test_enable_preserves_existing_environment(self, tmp_path):
        config = _write(
            tmp_path,
            "sandbox:\n  use: deerflow.sandbox.local:LocalSandboxProvider\n  environment:\n    GITHUB_TOKEN: $GITHUB_TOKEN\n    CUSTOM_VAR: hello\ntools: []\n",
        )
        toggle.toggle("enable", config, mode="external")
        text = config.read_text(encoding="utf-8")
        assert "CUSTOM_VAR: hello" in text
        assert "base_url: http://localhost:8091" in text
        assert "use: deerflow.community.aio_sandbox:AioSandboxProvider" in text

    def test_enable_idempotent_no_rewrite(self, tmp_path, capsys):
        config = _write(tmp_path, AIO_CONFIG_WITH_ENV)
        before = config.read_text(encoding="utf-8")
        rc = toggle.toggle("enable", config, mode="external")
        assert rc == 0
        assert "already set to AIO" in capsys.readouterr().out
        assert config.read_text(encoding="utf-8") == before
        assert not (tmp_path / "config.yaml.bak").exists()


class TestEnableContainerMode:
    def test_enable_container_writes_provider_without_base_url(self, tmp_path):
        config = _write(tmp_path, LOCAL_CONFIG)
        rc = toggle.toggle("enable", config, mode="container")
        assert rc == 0
        text = config.read_text(encoding="utf-8")
        assert "use: deerflow.community.aio_sandbox:AioSandboxProvider" in text
        # Container mode is per-thread; must NOT pin an external base_url.
        assert "base_url" not in text
        # Container mode spawns its own container, so a working image must be
        # pinned instead of the provider's broken :latest DEFAULT_IMAGE fallback:
        # the CAD image, which every launch builds FROM the stock pin.
        assert f"image: {CAD}" in text
        assert "bash_command_timeout: 1800" in text
        assert "request_timeout: 1800.0" in text
        assert "GITHUB_TOKEN: $GITHUB_TOKEN" in text

    def test_enable_container_preserves_environment(self, tmp_path):
        config = _write(
            tmp_path,
            "sandbox:\n  use: deerflow.sandbox.local:LocalSandboxProvider\n  environment:\n    GITHUB_TOKEN: $GITHUB_TOKEN\n    CUSTOM_VAR: hello\ntools: []\n",
        )
        toggle.toggle("enable", config, mode="container")
        text = config.read_text(encoding="utf-8")
        assert "CUSTOM_VAR: hello" in text
        assert "base_url" not in text

    def test_enable_container_idempotent(self, tmp_path, capsys):
        config = _write(tmp_path, LOCAL_CONFIG)
        toggle.toggle("enable", config, mode="container")
        before = config.read_text(encoding="utf-8")
        (tmp_path / "config.yaml.bak").unlink()
        rc = toggle.toggle("enable", config, mode="container")
        assert rc == 0
        assert "already set to AIO container mode" in capsys.readouterr().out
        assert config.read_text(encoding="utf-8") == before
        assert not (tmp_path / "config.yaml.bak").exists()

    def test_switch_external_to_container_rewrites(self, tmp_path):
        config = _write(tmp_path, AIO_CONFIG_WITH_ENV)
        rc = toggle.toggle("enable", config, mode="container")
        assert rc == 0
        text = config.read_text(encoding="utf-8")
        assert "base_url" not in text
        assert "bash_command_timeout: 1800" in text
        # environment preserved across the mode switch
        assert "CUSTOM_VAR: hello" in text

    def test_main_accepts_mode_container_flag(self, tmp_path, monkeypatch):
        config = _write(tmp_path, LOCAL_CONFIG)
        monkeypatch.setattr(toggle, "resolve_config_path", lambda: config)
        rc = toggle.main(["sandbox_toggle.py", "enable", "--mode", "container"])
        assert rc == 0
        assert "base_url" not in config.read_text(encoding="utf-8")

    def test_main_rejects_bad_mode(self, tmp_path, monkeypatch, capsys):
        config = _write(tmp_path, LOCAL_CONFIG)
        monkeypatch.setattr(toggle, "resolve_config_path", lambda: config)
        rc = toggle.main(["sandbox_toggle.py", "enable", "--mode", "bogus"])
        assert rc == 2
        assert "usage:" in capsys.readouterr().err

    def test_main_rejects_mode_on_disable(self, tmp_path, monkeypatch, capsys):
        config = _write(tmp_path, LOCAL_CONFIG)
        monkeypatch.setattr(toggle, "resolve_config_path", lambda: config)
        rc = toggle.main(["sandbox_toggle.py", "disable", "--mode", "container"])
        assert rc == 2
        assert "usage:" in capsys.readouterr().err


CONTAINER_CONFIG_WITH_OPERATOR_KEYS = """\
config_version: 3
sandbox:
  use: deerflow.community.aio_sandbox:AioSandboxProvider
  network_proxy:
    image: proxy:latest
  image: ghcr.io/agent-infra/sandbox:1.11.0
  devices: [/dev/kvm]
  expose_ports: [8000]
  environment:
    GITHUB_TOKEN: $GITHUB_TOKEN
tools: []
"""


class TestImageOption:
    """`make sandbox-enable MODE=container [IMAGE=stock|cad]` and the way back."""

    @pytest.mark.parametrize("image", [None, "cad"], ids=["default", "cad"])
    def test_enable_container_writes_the_cad_tag(self, tmp_path, capsys, image):
        config = _write(tmp_path, LOCAL_CONFIG)
        rc = toggle.toggle("enable", config, mode="container", image=image)
        assert rc == 0
        block = yaml.safe_load(config.read_text(encoding="utf-8"))["sandbox"]
        assert block["image"] == CAD
        assert block["use"] == "deerflow.community.aio_sandbox:AioSandboxProvider"
        assert "base_url" not in block
        # The tag is local only; the next launch builds it, and the target builds it now.
        out = capsys.readouterr().out
        assert "builds itself" in out and "make sandbox-cad-image" in out

    def test_image_stock_writes_the_stock_pin(self, tmp_path, capsys):
        config = _write(tmp_path, LOCAL_CONFIG)
        assert toggle.toggle("enable", config, mode="container", image="stock") == 0
        assert yaml.safe_load(config.read_text(encoding="utf-8"))["sandbox"]["image"] == STOCK
        assert "builds itself" not in capsys.readouterr().out

    def test_under_apple_container_the_default_is_the_stock_pin(self, tmp_path, apple_container, capsys):
        """Apple Container cannot see a local Docker tag (FORK.md §58)."""
        config = _write(tmp_path, LOCAL_CONFIG)
        assert toggle.toggle("enable", config, mode="container") == 0
        assert yaml.safe_load(config.read_text(encoding="utf-8"))["sandbox"]["image"] == STOCK
        # Asking for the CAD tag there anyway is allowed, with a warning.
        capsys.readouterr()
        assert toggle.toggle("enable", config, mode="container", image="cad") == 0
        assert yaml.safe_load(config.read_text(encoding="utf-8"))["sandbox"]["image"] == CAD
        # Only a host-run Gateway uses Apple Container; `make up` and `make docker-start` build the tag on Docker.
        warning = capsys.readouterr().out
        assert "Apple Container" in warning and "make dev and make start" in warning and "make up and make docker-start" in warning

    @pytest.mark.parametrize(
        ("system", "cli", "network_mode", "expected"),
        [
            ("Darwin", "/usr/local/bin/container", "open", True),
            ("Darwin", "/usr/local/bin/container", "allowlist", False),
            ("Darwin", "/usr/local/bin/container", "isolated", False),
            ("Darwin", None, "open", False),
            ("Linux", "/usr/bin/container", "open", False),
        ],
        ids=["macos-with-container", "macos-allowlist", "macos-isolated", "macos-docker-only", "linux"],
    )
    def test_apple_container_detection_is_the_providers_rule(self, monkeypatch, system, cli, network_mode, expected):
        """LocalContainerBackend._detect_runtime: Darwin, the CLI, and an open network; restricted modes need Docker."""
        _host(monkeypatch, system, cli)
        assert toggle.apple_container_runtime(network_mode) is expected
        assert toggle.default_container_image(network_mode) == (STOCK if expected else CAD)

    @pytest.mark.parametrize(
        ("section", "expected"),
        [
            (None, "open"),
            ({"use": "x"}, "open"),
            ({"network": None}, "open"),
            ({"network": {"allow_domains": ["pypi.org"]}}, "open"),
            ({"network": {"mode": "open"}}, "open"),
            ({"network": {"mode": "allowlist"}}, "allowlist"),
            ({"network": {"mode": "isolated"}}, "isolated"),
        ],
        ids=["no-section", "no-network", "null-network", "no-mode", "open", "allowlist", "isolated"],
    )
    def test_the_network_mode_is_open_unless_the_section_says_otherwise(self, section, expected):
        assert toggle.sandbox_network_mode(section) == expected

    def test_already_container_switches_only_the_image_line(self, tmp_path):
        config = _write(tmp_path, CONTAINER_CONFIG_WITH_OPERATOR_KEYS)
        rc = toggle.toggle("enable", config, mode="container", image="cad")
        assert rc == 0
        before = CONTAINER_CONFIG_WITH_OPERATOR_KEYS.splitlines()
        after = config.read_text(encoding="utf-8").splitlines()
        changed = [(old, new) for old, new in zip(before, after, strict=True) if old != new]
        # devices:, expose_ports: and the sub-mapping's own image: survive.
        assert changed == [("  image: ghcr.io/agent-infra/sandbox:1.11.0", "  image: deerflow-sandbox-cad:local")]
        assert (tmp_path / "config.yaml.bak").read_text(encoding="utf-8") == CONTAINER_CONFIG_WITH_OPERATOR_KEYS

    def test_container_mode_without_image_goes_to_the_default_and_stock_goes_back(self, tmp_path):
        config = _write(tmp_path, CONTAINER_CONFIG_WITH_OPERATOR_KEYS)
        assert toggle.toggle("enable", config, mode="container") == 0
        assert config.read_text(encoding="utf-8") == CONTAINER_CONFIG_WITH_OPERATOR_KEYS.replace(f"  image: {STOCK}", f"  image: {CAD}")
        assert toggle.toggle("enable", config, mode="container", image="stock") == 0
        assert config.read_text(encoding="utf-8") == CONTAINER_CONFIG_WITH_OPERATOR_KEYS

    def test_cad_image_already_set_is_a_no_op(self, tmp_path, capsys):
        config = _write(tmp_path, LOCAL_CONFIG)
        toggle.toggle("enable", config, mode="container", image="cad")
        before = config.read_text(encoding="utf-8")
        (tmp_path / "config.yaml.bak").unlink()
        capsys.readouterr()
        rc = toggle.toggle("enable", config, mode="container", image="cad")
        assert rc == 0
        assert "already set to AIO container mode" in capsys.readouterr().out
        assert config.read_text(encoding="utf-8") == before
        assert not (tmp_path / "config.yaml.bak").exists()

    def test_container_section_without_an_image_gets_one_after_use(self, tmp_path):
        config = _write(tmp_path, "sandbox:\n    use: deerflow.community.aio_sandbox:AioSandboxProvider\n    idle_timeout: 600\ntools: []\n")
        rc = toggle.toggle("enable", config, mode="container", image="cad")
        assert rc == 0
        lines = config.read_text(encoding="utf-8").splitlines()
        assert lines[1:4] == ["    use: deerflow.community.aio_sandbox:AioSandboxProvider", "    image: deerflow-sandbox-cad:local", "    idle_timeout: 600"]

    @pytest.mark.parametrize("argv", [["--image", "stock", "--mode", "container"], ["--mode", "container", "--image", "stock"], ["--image", "stock"]], ids=["image-first", "mode-first", "default-mode"])
    def test_main_passes_the_image_in_either_order_and_without_a_mode(self, tmp_path, monkeypatch, argv):
        config = _write(tmp_path, LOCAL_CONFIG)
        monkeypatch.setattr(toggle, "resolve_config_path", lambda: config)
        rc = toggle.main(["sandbox_toggle.py", "enable", *argv])
        assert rc == 0
        assert yaml.safe_load(config.read_text(encoding="utf-8"))["sandbox"]["image"] == STOCK

    def test_main_refuses_an_image_outside_container_mode(self, tmp_path, monkeypatch, capsys):
        config = _write(tmp_path, AIO_CONFIG_WITH_ENV)
        monkeypatch.setattr(toggle, "resolve_config_path", lambda: config)
        rc = toggle.main(["sandbox_toggle.py", "enable", "--mode", "external", "--image", "cad"])
        assert rc == 2
        assert "needs --mode container" in capsys.readouterr().err
        assert config.read_text(encoding="utf-8") == AIO_CONFIG_WITH_ENV

    def test_toggle_refuses_an_image_outside_container_mode(self, tmp_path):
        config = _write(tmp_path, LOCAL_CONFIG)
        assert toggle.toggle("enable", config, mode="external", image="cad") == 2
        assert config.read_text(encoding="utf-8") == LOCAL_CONFIG

    @pytest.mark.parametrize(
        "argv",
        [["enable", "--mode", "container", "--image", "vm"], ["disable", "--image", "cad"], ["enable", "--mode", "container", "--mode", "external"], ["enable", "--image"]],
        ids=["unknown-image", "disable", "repeated-flag", "missing-value"],
    )
    def test_main_rejects_bad_image_arguments(self, tmp_path, monkeypatch, capsys, argv):
        config = _write(tmp_path, LOCAL_CONFIG)
        monkeypatch.setattr(toggle, "resolve_config_path", lambda: config)
        assert toggle.main(["sandbox_toggle.py", *argv]) == 2
        assert "usage:" in capsys.readouterr().err
        assert config.read_text(encoding="utf-8") == LOCAL_CONFIG


CONTAINER_CONFIG_WITH_NETWORK = """\
config_version: 3
sandbox:
  use: deerflow.community.aio_sandbox:AioSandboxProvider
  image: ghcr.io/agent-infra/sandbox:1.11.0
  network:
    mode: {mode}
  environment:
    GITHUB_TOKEN: $GITHUB_TOKEN
tools: []
"""


class TestNetworkModeOnAMacWithAppleContainer:
    """A restricted ``sandbox.network.mode`` runs on Docker even where Apple Container is installed.

    LocalContainerBackend._detect_runtime picks Apple Container only for the
    open mode, so the toggle reads the mode of the section it writes: a section
    it only re-points keeps its own ``network:``, and one it writes anew has none.
    """

    @pytest.mark.parametrize("mode", ["allowlist", "isolated"])
    def test_a_restricted_section_defaults_to_the_cad_image(self, tmp_path, apple_container, capsys, mode):
        original = CONTAINER_CONFIG_WITH_NETWORK.format(mode=mode)
        config = _write(tmp_path, original)

        assert toggle.toggle("enable", config, mode="container") == 0

        assert config.read_text(encoding="utf-8") == original.replace(f"  image: {STOCK}", f"  image: {CAD}")
        out = capsys.readouterr().out
        assert "builds itself" in out and "Apple Container" not in out

    @pytest.mark.parametrize("mode", ["allowlist", "isolated"])
    def test_image_cad_on_a_restricted_section_is_accepted_without_the_apple_warning(self, tmp_path, apple_container, capsys, mode):
        config = _write(tmp_path, CONTAINER_CONFIG_WITH_NETWORK.format(mode=mode))

        assert toggle.toggle("enable", config, mode="container", image="cad") == 0

        assert yaml.safe_load(config.read_text(encoding="utf-8"))["sandbox"]["image"] == CAD
        out = capsys.readouterr().out
        assert "Apple Container" not in out and "builds itself" in out

    def test_an_open_section_keeps_the_stock_default_and_warns_about_the_cad_image(self, tmp_path, apple_container, capsys):
        original = CONTAINER_CONFIG_WITH_NETWORK.format(mode="open")
        config = _write(tmp_path, original)

        assert toggle.toggle("enable", config, mode="container") == 0
        assert config.read_text(encoding="utf-8") == original
        assert "already set to AIO container mode" in capsys.readouterr().out

        assert toggle.toggle("enable", config, mode="container", image="cad") == 0
        assert "Apple Container" in capsys.readouterr().out

    def test_a_section_written_anew_is_open_whatever_the_replaced_one_said(self, tmp_path, apple_container):
        config = _write(tmp_path, "sandbox:\n  use: deerflow.sandbox.local:LocalSandboxProvider\n  network:\n    mode: isolated\ntools: []\n")

        assert toggle.toggle("enable", config, mode="container") == 0

        block = yaml.safe_load(config.read_text(encoding="utf-8"))["sandbox"]
        assert "network" not in block
        assert block["image"] == STOCK


class TestDisable:
    def test_disable_reverts_to_local_and_keeps_guardrail_default(self, tmp_path):
        config = _write(tmp_path, AIO_CONFIG_WITH_ENV)
        rc = toggle.toggle("disable", config)
        assert rc == 0
        text = config.read_text(encoding="utf-8")
        assert "use: deerflow.sandbox.local:LocalSandboxProvider" in text
        # The local provider has no shell to switch on or off.
        assert "allow_host_bash" not in text
        assert "base_url" not in text
        # environment preserved across the switch
        assert "CUSTOM_VAR: hello" in text

    def test_disable_idempotent_no_rewrite(self, tmp_path, capsys):
        config = _write(tmp_path, LOCAL_CONFIG)
        before = config.read_text(encoding="utf-8")
        rc = toggle.toggle("disable", config)
        assert rc == 0
        assert "already set to LocalSandboxProvider" in capsys.readouterr().out
        assert config.read_text(encoding="utf-8") == before
        assert not (tmp_path / "config.yaml.bak").exists()


class TestRoundTrip:
    def test_enable_then_disable_preserves_other_sections(self, tmp_path):
        config = _write(tmp_path, LOCAL_CONFIG)
        toggle.toggle("enable", config)
        toggle.toggle("disable", config)
        text = config.read_text(encoding="utf-8")
        assert "use: deerflow.sandbox.local:LocalSandboxProvider" in text
        assert "config_version: 3" in text
        assert "name: gpt" in text


class TestGuards:
    def test_duplicate_sandbox_key_aborts_with_line_numbers(self, tmp_path, capsys):
        config = _write(
            tmp_path,
            "sandbox:\n  use: a\nmodels: []\nsandbox:\n  use: b\n",
        )
        rc = toggle.toggle("enable", config)
        assert rc == 1
        out = capsys.readouterr().out
        assert "duplicate top-level key 'sandbox'" in out
        assert "first defined at line 1" in out
        assert "duplicated at line 4" in out
        assert not (tmp_path / "config.yaml.bak").exists()

    def test_missing_sandbox_section_aborts(self, tmp_path, capsys):
        config = _write(tmp_path, "models: []\ntools: []\n")
        rc = toggle.toggle("enable", config)
        assert rc == 1
        assert "No top-level `sandbox:` section" in capsys.readouterr().out


class TestTheGatewaysConfigIsEdited:
    """`make sandbox-enable` edits the config.yaml the Gateway loads.

    The CAD messages send operators to `make sandbox-enable MODE=container
    IMAGE=...`. A lookup that differs from the Gateway's (DEER_FLOW_CONFIG_PATH,
    then the project root's config.yaml, then backend/'s, then the checkout's,
    relative paths from backend/) reports success on a file nothing loads.

    The script runs as a copy in a temporary checkout, from the checkout root as
    `make` starts it on backend-python.sh's host-python branch. Two hosts: a
    Docker-only host's python3, which cannot import the harness, and the backend
    venv, which asks the harness resolver. The venv variant always provides a
    project-root or explicit config: past those, the harness falls back to the
    checkout it is installed from, the developer's own.
    """

    CAD_LINE = f"image: {CAD}"

    @pytest.fixture(params=["host-python3", "backend-venv"])
    def checkout(self, request, tmp_path, monkeypatch):
        for name in ("DEER_FLOW_CONFIG_PATH", "DEER_FLOW_PROJECT_ROOT", "DEER_FLOW_ENV_FILE"):
            # setenv first so teardown restores the prior state: the lookup
            # writes DEER_FLOW_PROJECT_ROOT, and the .env case DEER_FLOW_CONFIG_PATH.
            monkeypatch.setenv(name, "")
            monkeypatch.delenv(name)
        if request.param == "host-python3":
            monkeypatch.setitem(sys.modules, "deerflow.config.app_config", None)
        repo = tmp_path / "checkout"
        (repo / "backend").mkdir(parents=True)
        (repo / "scripts").mkdir()
        for name in ("sandbox_toggle.py", "config_upgrade.py"):
            shutil.copyfile(SCRIPT_PATH.parent / name, repo / "scripts" / name)
        monkeypatch.chdir(repo)
        return repo

    @staticmethod
    def _configs(*paths: Path) -> list[Path]:
        for path in paths:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(LOCAL_CONFIG, encoding="utf-8")
        return list(paths)

    @staticmethod
    def _enable(repo: Path) -> int:
        spec = importlib.util.spec_from_file_location("sandbox_toggle_in_checkout", repo / "scripts" / "sandbox_toggle.py")
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module.main(["sandbox_toggle.py", "enable", "--mode", "container"])

    def _assert_only_edited(self, target: Path, configs: list[Path]) -> None:
        assert self.CAD_LINE in target.read_text(encoding="utf-8")
        for other in configs:
            if other != target:
                assert other.read_text(encoding="utf-8") == LOCAL_CONFIG, other

    def test_the_checkout_copy_wins_over_the_backend_copy(self, checkout):
        root, backend = configs = self._configs(checkout / "config.yaml", checkout / "backend" / "config.yaml")

        assert self._enable(checkout) == 0
        self._assert_only_edited(root, configs)
        assert backend.read_text(encoding="utf-8") == LOCAL_CONFIG
        # The lookup runs from backend/ and gives the working directory back.
        assert Path.cwd().resolve() == checkout.resolve()

    @pytest.mark.parametrize("checkout", ["host-python3"], indirect=True)
    def test_the_backend_copy_is_found_on_its_own(self, checkout):
        configs = self._configs(checkout / "backend" / "config.yaml")

        assert self._enable(checkout) == 0
        self._assert_only_edited(configs[0], configs)

    @pytest.mark.parametrize("relative", [False, True], ids=["absolute", "relative"])
    def test_an_explicit_config_path_wins_and_resolves_from_backend(self, checkout, monkeypatch, relative):
        configs = self._configs(checkout / "config.yaml", checkout / "backend" / "config.yaml", checkout / "custom.yaml", checkout / "backend" / "custom.yaml")
        target = checkout / "backend" / "custom.yaml"
        # The checkout-root custom.yaml is what a lookup from the working directory would take.
        monkeypatch.setenv("DEER_FLOW_CONFIG_PATH", "custom.yaml" if relative else str(target))

        assert self._enable(checkout) == 0
        self._assert_only_edited(target, configs)

    @pytest.mark.parametrize("relative", [False, True], ids=["absolute", "relative"])
    def test_the_project_root_config_wins_and_resolves_from_backend(self, checkout, monkeypatch, relative):
        configs = self._configs(checkout / "config.yaml", checkout / "backend" / "config.yaml", checkout / "project" / "config.yaml", checkout.parent / "project" / "config.yaml")
        target = checkout / "project" / "config.yaml"
        # From backend/, ../project is <checkout>/project; from the checkout root it is the sibling.
        monkeypatch.setenv("DEER_FLOW_PROJECT_ROOT", "../project" if relative else str(target.parent))

        assert self._enable(checkout) == 0
        self._assert_only_edited(target, configs)

    def test_a_config_path_set_in_dotenv_is_honoured(self, checkout):
        # serve.sh exports .env, and the Gateway loads it, before the config is resolved.
        configs = self._configs(checkout / "config.yaml", checkout / "backend" / "config.yaml", checkout / "backend" / "custom.yaml")
        (checkout / ".env").write_text("DEER_FLOW_CONFIG_PATH=custom.yaml\n", encoding="utf-8")

        assert self._enable(checkout) == 0
        self._assert_only_edited(checkout / "backend" / "custom.yaml", configs)

    def test_a_missing_explicit_config_path_edits_nothing(self, checkout, monkeypatch, capsys):
        configs = self._configs(checkout / "config.yaml", checkout / "backend" / "config.yaml")
        monkeypatch.setenv("DEER_FLOW_CONFIG_PATH", str(checkout / "missing.yaml"))

        assert self._enable(checkout) == 1
        assert "DEER_FLOW_CONFIG_PATH" in capsys.readouterr().out
        for config in configs:
            assert config.read_text(encoding="utf-8") == LOCAL_CONFIG
        assert not list(checkout.rglob("*.bak"))


class TestExtractEnvironment:
    def test_extracts_block_with_entries(self):
        section = ["  use: x", "  environment:", "    A: 1", "    B: 2", "  other: y"]
        block = toggle.extract_environment_block(section)
        assert block == ["  environment:", "    A: 1", "    B: 2"]

    def test_empty_environment_returns_none(self):
        section = ["  use: x", "  environment:", "  other: y"]
        assert toggle.extract_environment_block(section) is None

    def test_no_environment_returns_none(self):
        assert toggle.extract_environment_block(["  use: x"]) is None
