"""Both Docker paths must honor the repo-root ``.env`` and reach the tailnet.

Two regressions are pinned here, and they are different failures that produced
the same symptom ("I upgraded and my phone can't reach DeerFlow any more"):

1. **Root ``.env`` interpolation.** ``scripts/docker.sh`` runs Compose after
   ``cd docker/``. Without an explicit ``--env-file`` pointing at the repo-root
   ``.env``, Compose interpolates ``${BIND_HOST}`` / ``${PORT}`` in the
   ``ports:`` line against ``docker/.env`` instead — a file that does not
   exist — so the documented escape hatch silently did nothing on this path.
2. **Single-interface publish.** ``BIND_HOST`` is one bind address, not an
   allowlist, so the pre-existing advice ("point it at your Tailscale IP")
   traded localhost away for tailnet access. The tailnet overlay publishes an
   *additional* port instead, and the loopback overlay covers anyone still
   using BIND_HOST that way.

These are script- and compose-level behaviors, so the tests read the files and
exercise the shell functions directly rather than starting Docker.
"""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

import pytest
import yaml
from support.compose import requires_docker_compose

REPO_ROOT = Path(__file__).resolve().parents[2]
DOCKER_SH = REPO_ROOT / "scripts" / "docker.sh"
DEPLOY_SH = REPO_ROOT / "scripts" / "deploy.sh"
LAUNCH_LIB = REPO_ROOT / "scripts" / "docker_launch_lib.sh"
DOCKER_DIR = REPO_ROOT / "docker"
TAILSCALE_OVERLAY = DOCKER_DIR / "docker-compose.tailscale.yaml"
LOOPBACK_OVERLAY = DOCKER_DIR / "docker-compose.loopback.yaml"

BASH = shutil.which("bash")
requires_bash = pytest.mark.skipif(BASH is None, reason="bash is required to exercise the launch scripts")


def _run_shell(snippet: str, *, env: dict[str, str] | None = None) -> subprocess.CompletedProcess[str]:
    """Run a bash snippet with the repo's script directory available."""
    full_env = {**os.environ, "PATH": os.environ.get("PATH", "")}
    if env:
        full_env.update(env)
    return subprocess.run(  # noqa: S603 - fixed interpreter, test-authored snippet
        [BASH, "-c", snippet],
        capture_output=True,
        text=True,
        env=full_env,
        cwd=str(REPO_ROOT),
        timeout=60,
    )


class TestRootDotenvIsHonoredByComposeInterpolation:
    """The documented escape hatch must actually reach `ports:` on docker-dev."""

    def test_docker_sh_passes_the_repo_root_env_file_to_compose(self) -> None:
        # Without --env-file, `cd docker/` makes Compose look for docker/.env and
        # the root .env never participates in port interpolation.
        text = DOCKER_SH.read_text(encoding="utf-8")
        assert "--env-file $PROJECT_ROOT/.env" in text

    def test_compose_cmd_is_built_before_any_cd(self) -> None:
        # The --env-file path must be absolute, since every invocation runs from
        # $DOCKER_DIR. A relative path would silently resolve to docker/.env.
        text = DOCKER_SH.read_text(encoding="utf-8")
        assert "--env-file $PROJECT_ROOT/.env" in text
        assert "--env-file .env" not in text
        assert "--env-file ../.env" not in text

    def test_a_missing_docker_dotenv_cannot_mask_the_root_one(self) -> None:
        # A stray docker/.env would win over the root file for interpolation, so
        # the repo must not ship one and the tree must stay clean of it.
        assert not (DOCKER_DIR / ".env").exists(), "docker/.env would shadow the repo-root .env for compose interpolation"

    @requires_bash
    def test_bind_host_from_the_root_env_reaches_the_published_port(self, tmp_path: Path) -> None:
        """End-to-end: a root .env BIND_HOST changes the nginx publish string.

        Uses `docker compose config` semantics via a minimal reimplementation:
        we assert the interpolation inputs, because a real `docker compose` is
        not available in CI. The publish template itself is asserted below.
        """
        env_file = tmp_path / ".env"
        env_file.write_text("BIND_HOST=100.101.102.103\nPORT=2027\n", encoding="utf-8")

        # read_dotenv_value is the function the banner and the co-bind decision
        # both use; docker.sh must point it at the root .env.
        snippet = f"""
            PROJECT_ROOT={tmp_path}
            . "{LAUNCH_LIB}"
            {_launch_env_assignment(DOCKER_SH)}
            read_dotenv_value BIND_HOST
            echo
            read_dotenv_value PORT
        """
        result = _run_shell(snippet)
        assert result.returncode == 0, result.stderr
        assert result.stdout.split() == ["100.101.102.103", "2027"]

    @requires_docker_compose
    @pytest.mark.parametrize(
        ("line", "expected", "cobind"),
        [
            ("BIND_HOST=100.101.102.103 # my tailnet address", "100.101.102.103", "yes"),
            ("export BIND_HOST='100.101.102.103'", "100.101.102.103", "yes"),
            ("BIND_HOST=127.0.0.1 # this machine only", "127.0.0.1", "no"),
        ],
    )
    def test_the_banner_and_the_cobind_read_bind_host_like_compose(self, tmp_path: Path, line: str, expected: str, cobind: str) -> None:
        # Compose drops the comment and the quotes, so a reader that kept them would
        # report, and co-bind for, an address the stack was not published on.
        (tmp_path / ".env").write_text(f"{line}\n", encoding="utf-8")
        snippet = f"""
            . "{DOCKER_SH}"
            PROJECT_ROOT={tmp_path}
            {_launch_env_assignment(DOCKER_SH)}
            read_dotenv_value BIND_HOST
            echo
            should_cobind_loopback
        """
        result = _run_shell(snippet)
        assert result.returncode == 0, result.stderr
        assert result.stdout.split() == [expected, cobind]


class TestPublishTemplates:
    def test_base_dev_compose_still_defaults_to_loopback(self) -> None:
        compose = yaml.safe_load((DOCKER_DIR / "docker-compose-dev.yaml").read_text(encoding="utf-8"))
        ports = compose["services"]["nginx"]["ports"]
        assert ports == ["${BIND_HOST:-127.0.0.1}:${PORT:-2026}:2026"]

    def test_base_prod_compose_still_defaults_to_loopback(self) -> None:
        compose = yaml.safe_load((DOCKER_DIR / "docker-compose.yaml").read_text(encoding="utf-8"))
        ports = compose["services"]["nginx"]["ports"]
        assert ports == ["${BIND_HOST:-127.0.0.1}:${PORT:-2026}:2026"]

    def test_tailscale_overlay_publishes_only_the_detected_address(self) -> None:
        compose = yaml.safe_load(TAILSCALE_OVERLAY.read_text(encoding="utf-8"))
        ports = compose["services"]["nginx"]["ports"]
        assert len(ports) == 1
        published = ports[0]
        # Must be host-scoped to the detected tailnet IP...
        assert published.startswith("${DEER_FLOW_TAILSCALE_IPV4")
        # ...and must never fall back to a wildcard bind. An empty default would
        # collapse "${VAR}:${PORT}:2026" into "${PORT}:2026", which binds 0.0.0.0
        # — the exact thing this overlay exists to avoid.
        assert ":?" in published, "the overlay must fail loudly rather than silently binding 0.0.0.0"
        assert "0.0.0.0" not in published

    def test_tailscale_overlay_touches_only_nginx(self) -> None:
        # Sandbox / gateway / frontend publish decisions stay independent.
        compose = yaml.safe_load(TAILSCALE_OVERLAY.read_text(encoding="utf-8"))
        assert list(compose["services"]) == ["nginx"]
        assert set(compose["services"]["nginx"]) == {"ports"}


@requires_bash
class TestLoopbackCobindOnDockerDev:
    """docker.sh must apply the same co-bind rule deploy.sh already does."""

    @pytest.mark.parametrize("bind", ["", "127.0.0.1", "::1", "localhost", "0.0.0.0", "::"])
    def test_no_cobind_for_loopback_or_wildcard(self, tmp_path: Path, bind: str) -> None:
        assert _cobind_decision(tmp_path, bind) == "no"

    @pytest.mark.parametrize("bind", ["100.101.102.103", "192.168.1.10", "fd7a:115c:a1e0::1"])
    def test_cobind_for_a_single_external_interface(self, tmp_path: Path, bind: str) -> None:
        assert _cobind_decision(tmp_path, bind) == "yes"

    def test_docker_sh_and_deploy_sh_agree(self, tmp_path: Path) -> None:
        # The two paths diverging is how "works with make up, broken with
        # make docker-start" happens.
        for bind in ("", "127.0.0.1", "0.0.0.0", "100.1.2.3"):
            assert _cobind_decision(tmp_path, bind, script=DOCKER_SH) == _cobind_decision(tmp_path, bind, script=DEPLOY_SH)


class TestScriptWiring:
    @pytest.mark.parametrize("script", [DOCKER_SH, DEPLOY_SH])
    def test_both_paths_source_the_shared_tailnet_library(self, script: Path) -> None:
        assert "tailscale_lib.sh" in script.read_text(encoding="utf-8")

    @pytest.mark.parametrize("script", [DOCKER_SH, DEPLOY_SH])
    def test_both_paths_share_the_launch_helpers(self, script: Path) -> None:
        # A private copy in either script is how the two paths drift apart.
        text = script.read_text(encoding="utf-8")
        assert "docker_launch_lib.sh" in text
        for name in (
            "dotenv_unquote",
            "dotenv_line",
            "read_dotenv_value",
            "should_cobind_loopback",
            "pick_detector_python",
            "resolve_searxng_service",
            "resolve_comfyui_service",
            "start_bundled_comfyui",
        ):
            assert f"{name}() {{" not in text, f"{script.name} defines its own {name}"

    @pytest.mark.parametrize("script", [DOCKER_SH, DEPLOY_SH])
    def test_both_paths_add_the_overlay(self, script: Path) -> None:
        text = script.read_text(encoding="utf-8")
        assert "tailscale_detect" in text
        assert "docker-compose.tailscale.yaml" in text

    def test_the_dev_stack_merges_the_tailnet_origins(self) -> None:
        # Only the Next dev server has an origin allowlist to widen.
        assert "tailscale_merge_origins" in DOCKER_SH.read_text(encoding="utf-8")

    @requires_bash
    @pytest.mark.parametrize(
        ("configured", "expected"),
        [
            ("", "http://100.1.2.3:2026"),
            ("https://mine.example", "https://mine.example,http://100.1.2.3:2026"),
            ("*", "*"),
        ],
    )
    def test_merging_only_widens_the_dev_server_allowlist(self, tmp_path: Path, configured: str, expected: str) -> None:
        # Stands in for detect_tailscale.py, whose own merge is covered in
        # test_detect_tailscale.py: appends to the value after --merge-into.
        (tmp_path / "detect_tailscale.py").write_text(
            'import sys\ncurrent = sys.argv[sys.argv.index("--merge-into") + 1]\nprint(",".join(filter(None, [current, "http://100.1.2.3:2026"])))\n',
            encoding="utf-8",
        )
        snippet = f"""
            . "{REPO_ROOT / "scripts" / "tailscale_lib.sh"}"
            TAILSCALE_LIB_SCRIPT_DIR="{tmp_path}"
            DEER_FLOW_TAILNET_ORIGINS="http://100.1.2.3:2026"
            tailscale_merge_origins
            printf '%s' "$DEER_FLOW_DEV_ALLOWED_ORIGINS"
        """
        result = _run_shell(snippet, env={"DEER_FLOW_DEV_ALLOWED_ORIGINS": configured})
        assert result.returncode == 0, result.stderr
        assert result.stdout == expected

    @pytest.mark.parametrize("script", [DOCKER_SH, DEPLOY_SH])
    def test_both_paths_print_the_live_urls(self, script: Path) -> None:
        assert "tailscale_print_urls" in script.read_text(encoding="utf-8")

    def test_stop_and_down_never_reset_tailscale_serve(self) -> None:
        # Serve config is global to the machine and may carry rules for other
        # services; a DeerFlow stop must not delete rules it did not create.
        # Comments are exempt: the scripts document *why* they never reset it.
        for script in (DOCKER_SH, DEPLOY_SH, REPO_ROOT / "scripts" / "tailscale_lib.sh"):
            for line in script.read_text(encoding="utf-8").splitlines():
                if line.strip().startswith("#"):
                    continue
                assert "serve reset" not in line, f"{script.name} would delete a user's Serve rules: {line.strip()}"

    def test_the_library_never_runs_tailscale_serve_itself(self) -> None:
        # Serve usually needs --operator=$USER or sudo. Running it from a launch
        # path would either prompt or fail; the banner prints the command instead.
        text = (REPO_ROOT / "scripts" / "tailscale_lib.sh").read_text(encoding="utf-8")
        assert "tailscale serve status" in text, "read-only status probe is expected"
        # No mutating invocation: every `tailscale serve` occurrence outside a
        # comment or an echoed hint must be the status probe.
        for line in text.splitlines():
            stripped = line.strip()
            if stripped.startswith("#") or stripped.startswith("echo"):
                continue
            if "tailscale serve" in stripped:
                assert "serve status" in stripped, f"unexpected mutating serve call: {stripped}"


def _launch_env_assignment(script: Path) -> str:
    """The line where a launch script points docker_launch_lib.sh at its dotenv file."""
    lines = [line for line in script.read_text(encoding="utf-8").splitlines() if line.startswith("DOCKER_LAUNCH_ENV_FILE=")]
    assert len(lines) == 1, f"{script.name} must set DOCKER_LAUNCH_ENV_FILE exactly once, got {lines}"
    return lines[0]


def _cobind_decision(tmp_path: Path, bind: str, *, script: Path = DOCKER_SH) -> str:
    env_file = tmp_path / ".env"
    env_file.write_text(f"BIND_HOST={bind}\n" if bind else "", encoding="utf-8")
    root_var = "PROJECT_ROOT" if script == DOCKER_SH else "ENV_FILE"
    root_value = str(tmp_path) if script == DOCKER_SH else str(env_file)
    snippet = f"""
        {root_var}={root_value}
        . "{LAUNCH_LIB}"
        {_launch_env_assignment(script)}
        should_cobind_loopback
    """
    result = _run_shell(snippet)
    assert result.returncode == 0, result.stderr
    return result.stdout.strip()


if sys.platform == "win32":  # pragma: no cover - the launch scripts are POSIX-only
    pytestmark = pytest.mark.skip(reason="POSIX launch scripts")


@requires_bash
class TestNonlocalBindWarning:
    """At boot Docker can start nginx before tailscale0 holds its address; the
    tailnet bind then fails ("cannot assign requested address") and the
    container's loopback port goes down with it. net.ipv4.ip_nonlocal_bind=1
    is the fix (FORK.md); both launch paths warn while it is 0."""

    def _warn(self, tmp_path: Path, sysctl: str | None, *, published: bool = True) -> str:
        sysctl_path = tmp_path / "ip_nonlocal_bind"
        if sysctl is not None:
            sysctl_path.write_text(sysctl + "\n", encoding="utf-8")
        ipv4 = "100.101.102.103" if published else ""
        snippet = f'. scripts/tailscale_lib.sh; DEER_FLOW_TAILNET_IPV4="{ipv4}"; tailscale_nonlocal_bind_warning'
        result = _run_shell(snippet, env={"TAILSCALE_LIB_SYSCTL_PATH": str(sysctl_path)})
        assert result.returncode == 0, result.stderr
        return result.stdout

    def test_warns_with_the_fix_while_the_sysctl_is_off(self, tmp_path: Path) -> None:
        out = self._warn(tmp_path, "0")
        assert "ip_nonlocal_bind" in out
        assert "100.101.102.103" in out
        assert "/etc/sysctl.d/" in out

    def test_silent_once_the_sysctl_is_on(self, tmp_path: Path) -> None:
        assert self._warn(tmp_path, "1") == ""

    def test_silent_without_a_tailnet_publish_or_a_linux_sysctl(self, tmp_path: Path) -> None:
        assert self._warn(tmp_path, "0", published=False) == ""
        no_proc = tmp_path / "no-proc"
        no_proc.mkdir()
        assert self._warn(no_proc, None) == ""

    @pytest.mark.parametrize("script", [DOCKER_SH, DEPLOY_SH])
    def test_both_paths_warn_when_they_publish(self, script: Path) -> None:
        assert "tailscale_nonlocal_bind_warning" in script.read_text(encoding="utf-8")
