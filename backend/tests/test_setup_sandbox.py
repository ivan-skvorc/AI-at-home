"""Regression coverage for sandbox image selection before pulling.

``setup-sandbox.sh`` reads the image from the config file the Gateway loads,
which it resolves from its own checkout (``resolve_gateway_config`` in
``sandbox-preflight.sh``), so every case runs copies of both in a temporary
checkout and never sees the developer's own ``config.yaml``.
"""

import os
import shutil
import subprocess
from pathlib import Path

import pytest
from support.shell import find_script_bash

REPO_ROOT = Path(__file__).resolve().parents[2]
BASH = find_script_bash()
pytestmark = pytest.mark.skipif(BASH is None, reason="repo shell-script tests need Git Bash on Windows")

CAD = "deerflow-sandbox-cad:local"


@pytest.fixture
def checkout(tmp_path: Path) -> Path:
    root = tmp_path / "checkout"
    (root / "scripts").mkdir(parents=True)
    (root / "backend").mkdir()
    for name in ("setup-sandbox.sh", "sandbox-preflight.sh", "sandbox-image.sh"):
        shutil.copy2(REPO_ROOT / "scripts" / name, root / "scripts" / name)
    return root


def _env(path: str, **extra: str) -> dict[str, str]:
    """The host environment without the variables that move the Gateway's config file."""
    env = {key: value for key, value in os.environ.items() if key not in {"DEER_FLOW_CONFIG_PATH", "DEER_FLOW_PROJECT_ROOT", "BASH_ENV", "ENV"}}
    return {**env, "PATH": path, **extra}


@pytest.mark.parametrize("newline", ["\n", "\r\n"], ids=["lf", "crlf"])
@pytest.mark.parametrize("encoding", ["utf-8", "utf-8-sig"])
@pytest.mark.parametrize("configured", [True, False], ids=["configured", "commented"])
def test_setup_sandbox_image_selection(checkout, tmp_path, encoding, configured, newline):
    image = "example.invalid/custom-sandbox:review"
    config = f"sandbox:\n  image: {image}\n" if configured else f"# sandbox:\n#   image: {image}\n"
    (checkout / "config.yaml").write_bytes(config.replace("\n", newline).encode(encoding))
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    capture = tmp_path / "docker-args.txt"
    # Stub both container engines so the test never pulls a real image.
    for name, script in {
        "docker": '#!/usr/bin/env bash\nprintf "%s\\n" "$@" >> "$CAPTURE_DOCKER_ARGS"\n',
        "container": "#!/usr/bin/env bash\nexit 0\n",
    }.items():
        path = bin_dir / name
        path.write_text(script, encoding="utf-8")
        path.chmod(0o755)
    env = _env(f"{bin_dir}{os.pathsep}{os.environ['PATH']}", CAPTURE_DOCKER_ARGS=str(capture))
    result = subprocess.run([BASH, str(checkout / "scripts" / "setup-sandbox.sh")], cwd=checkout, env=env, capture_output=True, text=True, check=True)
    # Preserve carriage returns in arguments instead of normalizing them away.
    args = capture.read_bytes().decode("utf-8").split("\n")[:-1]
    assert args[0] == "pull"
    assert args[1] == "--"
    assert len(args) == 3
    if configured:
        assert args[2] == image
        assert f"Using configured image: {image}" in result.stdout
        assert "Using default image:" not in result.stdout
    else:
        assert args[2] != image
        assert f"Using default image: {args[2]}" in result.stdout


@pytest.mark.parametrize("value", ["# default", "null"], ids=["comment-only", "null"])
def test_setup_sandbox_comment_only_image_falls_back(checkout, tmp_path, value):
    """An empty scalar under sandbox.image uses the pinned default image."""
    (checkout / "config.yaml").write_text(f"sandbox:\n  image: {value}\n", encoding="utf-8")
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    capture = tmp_path / "docker-args.txt"
    for name, script in {
        "docker": '#!/usr/bin/env bash\nprintf "%s\\n" "$@" >> "$CAPTURE_DOCKER_ARGS"\n',
        "container": "#!/usr/bin/env bash\nexit 0\n",
    }.items():
        path = bin_dir / name
        path.write_text(script, encoding="utf-8")
        path.chmod(0o755)
    env = _env(f"{bin_dir}{os.pathsep}{os.environ['PATH']}", CAPTURE_DOCKER_ARGS=str(capture))
    result = subprocess.run([BASH, str(checkout / "scripts" / "setup-sandbox.sh")], cwd=checkout, env=env, capture_output=True, text=True, check=True)
    args = capture.read_bytes().decode("utf-8").split("\n")[:-1]
    assert args[0] == "pull"
    assert args[1] == "--"
    assert args[2] == "enterprise-public-cn-beijing.cr.volces.com/vefaas-public/all-in-one-sandbox:1.11.0"
    assert "Using default image:" in result.stdout
    assert "Using configured image:" not in result.stdout


@pytest.mark.parametrize(
    ("config", "image"),
    [
        pytest.param('sandbox:\n  "image": example.invalid/quoted-key:1\n', "example.invalid/quoted-key:1", id="double-quoted-key"),
        pytest.param("sandbox:\n  'image': 'example.invalid/single-key:2'\n", "example.invalid/single-key:2", id="single-quoted-key"),
        pytest.param("sandbox:\n  image:\n    example.invalid/next-line:3\n", "example.invalid/next-line:3", id="value-on-next-line"),
    ],
)
def test_setup_sandbox_reads_quoted_key_and_next_line_image(checkout, tmp_path, config, image):
    """YAML key quoting and next-line values resolve to the private image, never the public default."""
    (checkout / "config.yaml").write_text(config, encoding="utf-8")
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    capture = tmp_path / "docker-args.txt"
    for name, script in {
        "docker": '#!/usr/bin/env bash\nprintf "%s\\n" "$@" >> "$CAPTURE_DOCKER_ARGS"\n',
        "container": "#!/usr/bin/env bash\nexit 0\n",
    }.items():
        path = bin_dir / name
        path.write_text(script, encoding="utf-8")
        path.chmod(0o755)
    env = _env(f"{bin_dir}{os.pathsep}{os.environ['PATH']}", CAPTURE_DOCKER_ARGS=str(capture))
    result = subprocess.run([BASH, str(checkout / "scripts" / "setup-sandbox.sh")], cwd=checkout, env=env, capture_output=True, text=True, check=True)
    args = capture.read_bytes().decode("utf-8").split("\n")[:-1]
    assert args == ["pull", "--", image]
    assert f"Using configured image: {image}" in result.stdout
    assert "Using default image:" not in result.stdout
    assert "enterprise-public-cn-beijing.cr.volces.com/vefaas-public/all-in-one-sandbox" not in result.stdout


@pytest.mark.parametrize(
    "value",
    ["$SANDBOX_IMAGE_REF", "&anchor example.invalid/foo:1", "--help", '"--help"'],
    ids=["env-reference", "anchor", "option-like-plain", "option-like-quoted"],
)
def test_setup_sandbox_unresolvable_image_fails_before_pull(checkout, tmp_path, value):
    """A configured image the lookup cannot resolve must not fall back to the default."""
    (checkout / "config.yaml").write_text(f"sandbox:\n  image: {value}\n", encoding="utf-8")
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    capture = tmp_path / "docker-args.txt"
    for name, script in {
        "docker": '#!/usr/bin/env bash\nprintf "%s\\n" "$@" >> "$CAPTURE_DOCKER_ARGS"\n',
        "container": "#!/usr/bin/env bash\nexit 0\n",
    }.items():
        path = bin_dir / name
        path.write_text(script, encoding="utf-8")
        path.chmod(0o755)
    env = _env(f"{bin_dir}{os.pathsep}{os.environ['PATH']}", CAPTURE_DOCKER_ARGS=str(capture))
    result = subprocess.run([BASH, str(checkout / "scripts" / "setup-sandbox.sh")], cwd=checkout, env=env, capture_output=True, text=True, encoding="utf-8")
    assert result.returncode == 1, result.stdout + result.stderr
    assert "refusing to fall back to the default image" in result.stderr
    assert "Using default image:" not in result.stdout
    assert "Pulling image using Docker" not in result.stdout
    assert "Sandbox image pulled successfully" not in result.stdout
    assert not capture.exists()


@pytest.mark.skipif(os.name == "nt", reason="isolated POSIX PATH simulates macOS runtime discovery")
@pytest.mark.parametrize(
    ("apple_exit", "docker_available", "configured", "expected_exit", "expected_engines"),
    [
        pytest.param(0, False, True, 0, ["container"], id="apple-only-success"),
        pytest.param(0, False, False, 0, ["container"], id="apple-only-default-image-note"),
        pytest.param(1, True, True, 0, ["container", "docker"], id="apple-failure-docker-fallback"),
        pytest.param(None, False, True, 1, [], id="no-engines"),
        pytest.param(0, True, True, 0, ["container", "docker"], id="both-engines"),
    ],
)
def test_setup_sandbox_runtime_selection(checkout, tmp_path, apple_exit, docker_available, configured, expected_exit, expected_engines):
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    # Do not inherit the host PATH: an installed Docker must not mask the bug
    # or be invoked by a test. All engine commands below are local stubs.
    (bin_dir / "bash").symlink_to(BASH)
    for tool in ("sed", "grep", "awk", "head", "dirname"):
        executable = shutil.which(tool)
        if executable is None:
            pytest.skip(f"shell-script test requires {tool}")
        (bin_dir / tool).symlink_to(executable)
    scripts = {"uname": "#!/usr/bin/env bash\nprintf 'Darwin\\n'\n"}
    if apple_exit is not None:
        scripts["container"] = f'#!/usr/bin/env bash\nprintf "%s\\n" container "$@" >> "$CAPTURE_ENGINE_ARGS"\nexit {apple_exit}\n'
    if docker_available:
        scripts["docker"] = '#!/usr/bin/env bash\nprintf "%s\\n" docker "$@" >> "$CAPTURE_ENGINE_ARGS"\n'
    for name, script in scripts.items():
        path = bin_dir / name
        path.write_text(script, encoding="utf-8")
        path.chmod(0o755)

    image = "example.invalid/custom-sandbox:review"
    if configured:
        (checkout / "config.yaml").write_text(f"sandbox:\n  image: {image}\n", encoding="utf-8")
    else:
        image = "enterprise-public-cn-beijing.cr.volces.com/vefaas-public/all-in-one-sandbox:1.11.0"
    capture = tmp_path / "engine-args.txt"
    env = _env(str(bin_dir), CAPTURE_ENGINE_ARGS=str(capture))
    result = subprocess.run([BASH, str(checkout / "scripts" / "setup-sandbox.sh")], cwd=checkout, env=env, capture_output=True, text=True, check=False)

    assert result.returncode == expected_exit, result.stdout + result.stderr
    args = capture.read_text(encoding="utf-8").splitlines() if capture.exists() else []
    expected_args = []
    for engine in expected_engines:
        expected_args.extend([engine, "image", "pull", "--", image] if engine == "container" else [engine, "pull", "--", image])
    assert args == expected_args
    if expected_exit == 0:
        assert "Sandbox image pulled successfully" in result.stdout
        assert "Neither Docker nor Apple Container is available" not in result.stdout
    else:
        assert "Neither Docker nor Apple Container is available" in result.stdout
    if not configured:
        assert "NOTE: pulling this image does not make the sandbox use it." in result.stdout


# A Docker that answers the CAD check of sandbox_cad_image.sh ensure at once:
# the tag carries the stock image, and the temporary checkout has no
# docker/sandbox-cad sources, so ensure reports that and starts no build.
FAKE_DOCKER = """#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$FAKE_CALLS/docker"
case "$1 $2" in
    "image inspect")
        case "$*" in
            *Labels*) echo "<no value>" ;;
            *) echo "sha256:stock" ;;
        esac
        ;;
esac
exit 0
"""


@pytest.mark.skipif(os.name == "nt", reason="the fake uname, container and docker are POSIX executables on PATH")
@pytest.mark.parametrize(("mode", "decoy", "docker_runs"), [("allowlist", "open", True), ("open", "allowlist", False)])
def test_setup_sandbox_hands_ensure_the_gateway_config_and_its_network_mode(checkout, tmp_path, mode, decoy, docker_runs):
    """On a Mac with Apple Container, a restricted network mode still runs the sandboxes on Docker.

    The real sandbox_cad_image.sh decides from the config it is handed: without
    it, the host alone counts, and a restricted-mode Mac is told to switch to
    the stock image while its Docker never gets the tag. The backend copy is a
    decoy with the other mode, so reading anything but the Gateway's file fails.
    """
    shutil.copy2(REPO_ROOT / "scripts" / "sandbox_cad_image.sh", checkout / "scripts" / "sandbox_cad_image.sh")
    section = "sandbox:\n  use: deerflow.community.aio_sandbox:AioSandboxProvider\n  image: deerflow-sandbox-cad:local\n  network:\n    mode: {mode}\n"
    (checkout / "config.yaml").write_text(section.format(mode=mode), encoding="utf-8", newline="\n")
    (checkout / "backend" / "config.yaml").write_text(section.format(mode=decoy), encoding="utf-8", newline="\n")
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    for name, body in {"uname": "#!/usr/bin/env bash\necho Darwin\n", "container": "#!/usr/bin/env bash\nexit 0\n", "docker": FAKE_DOCKER}.items():
        (bin_dir / name).write_text(body, encoding="utf-8", newline="\n")
        (bin_dir / name).chmod(0o755)
    calls = tmp_path / "calls"
    calls.mkdir()

    result = subprocess.run(
        [BASH, str(checkout / "scripts" / "setup-sandbox.sh")],
        cwd=tmp_path,
        env=_env(f"{bin_dir}{os.pathsep}{os.environ['PATH']}", FAKE_CALLS=str(calls)),
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )

    assert result.returncode == 0, result.stdout + result.stderr
    docker_calls = (calls / "docker").read_text(encoding="utf-8").splitlines() if (calls / "docker").exists() else []
    assert not [call for call in docker_calls if call.startswith("pull")]
    if docker_runs:
        assert "info" in docker_calls
        assert any(call.startswith("image inspect") and CAD in call for call in docker_calls)
        assert "Apple Container runs the sandboxes here" not in result.stdout
    else:
        assert docker_calls == []
        assert "Apple Container runs the sandboxes here" in result.stdout


@pytest.mark.parametrize("variable", ["DEER_FLOW_CONFIG_PATH", "DEER_FLOW_PROJECT_ROOT"])
def test_setup_sandbox_reads_the_config_a_dotenv_points_the_gateway_at(checkout, tmp_path, variable):
    """The Gateway loads .env before it resolves its config file, so .env can move that file."""
    shutil.copy2(REPO_ROOT / "scripts" / "dotenv_exports.py", checkout / "scripts" / "dotenv_exports.py")
    (checkout / "config.yaml").write_text("sandbox:\n  image: example.invalid/checkout:copy\n", encoding="utf-8")
    elsewhere = tmp_path / "elsewhere"
    elsewhere.mkdir()
    (elsewhere / "config.yaml").write_text("sandbox:\n  image: example.invalid/dotenv:named\n", encoding="utf-8")
    target = elsewhere / "config.yaml" if variable == "DEER_FLOW_CONFIG_PATH" else elsewhere
    (checkout / ".env").write_text(f"{variable}={target.as_posix()}\n", encoding="utf-8")
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    capture = tmp_path / "docker-args.txt"
    (bin_dir / "docker").write_text('#!/usr/bin/env bash\nprintf "%s\\n" "$@" >> "$CAPTURE_DOCKER_ARGS"\n', encoding="utf-8")
    (bin_dir / "docker").chmod(0o755)

    result = subprocess.run(
        [BASH, str(checkout / "scripts" / "setup-sandbox.sh")],
        cwd=tmp_path,
        env=_env(f"{bin_dir}{os.pathsep}{os.environ['PATH']}", CAPTURE_DOCKER_ARGS=str(capture)),
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )

    assert result.returncode == 0, result.stdout + result.stderr
    assert capture.read_text(encoding="utf-8").splitlines() == ["pull", "--", "example.invalid/dotenv:named"]
