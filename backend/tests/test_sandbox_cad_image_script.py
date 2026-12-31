"""scripts/sandbox_cad_image.sh and the launch paths that call it (FORK.md §58).

Per-thread container mode defaults to the CAD image, which is built on the host
and never pulled. Every launch runs ``sandbox_cad_image.sh ensure``: a current
image is left alone; a missing one is stood in for by the stock image under the
CAD tag while a background build runs; a stale one stays in use until its
rebuild succeeds. The launch never waits for, or fails on, the CAD layer.

The script runs here against a stub ``docker`` on PATH that keeps its images in
a temporary directory, from a copy of the scripts in a temporary checkout, so
its lock, failure stamp and log never touch the real ``logs/``. No test needs a
Docker daemon.
"""

from __future__ import annotations

import hashlib
import os
import re
import shutil
import signal
import subprocess
import time
from pathlib import Path

import pytest
from support.shell import find_script_bash

REPO_ROOT = Path(__file__).resolve().parents[2]
BASH = find_script_bash()
pytestmark = [
    pytest.mark.skipif(BASH is None, reason="repo shell-script tests need Git Bash on Windows"),
    pytest.mark.skipif(os.name == "nt", reason="the stub docker and the background build use POSIX process groups"),
]

CAD = "deerflow-sandbox-cad:local"
STOCK = "ghcr.io/agent-infra/sandbox:1.11.0"
LABEL = "org.deerflow.sandbox-cad.source"

# A docker CLI that keeps one file per image tag: `id=` and `label=` lines.
# Marker files in the state directory make the daemon unreachable, a pull or a
# build fail, or hold a build until the test lets it finish. Each build appends
# its pid to build.pids, so a test can tell whether a build client still runs;
# with build-plugin it also starts a child of its own, as the docker CLI runs
# the buildx plugin, and appends that pid to plugin.pids. With buildx the
# build itself runs in that child, which the client waits for as the docker CLI
# does: with its stdout on a terminal the CLI forwards no signal to the plugin,
# because the terminal signals the whole process group.
STUB_DOCKER = r"""#!/usr/bin/env bash
state="$DOCKER_STUB_STATE"
printf '%s\n' "$*" >> "$state/calls.log"
key() { printf '%s' "$1" | tr '/:' '__'; }
# The build, held by build-wait for 30 s at most, so a failing test leaves no build behind.
build_image() {
    waited=0
    while [ -f "$state/build-wait" ] && [ "$waited" -lt 600 ]; do sleep 0.05; waited=$((waited + 1)); done
    [ -f "$state/build-fails" ] && { echo "stub build failed"; exit 1; }
    printf 'id=sha256:built-%s\nlabel=%s\n' "$label" "$label" > "$state/images/$(key "$tag")"
}
find_image() {
    local f="$state/images/$(key "$1")"
    if [ ! -f "$f" ]; then
        f="$(grep -l "^id=$1\$" "$state"/images/* 2>/dev/null | head -n 1)"
    fi
    [ -n "$f" ] && [ -f "$f" ] && printf '%s\n' "$f"
}
case "$1" in
    info)
        [ -f "$state/daemon-down" ] && exit 1
        exit 0
        ;;
    image)
        [ "$2" = inspect ] || exit 1
        shift 2
        fmt=""
        if [ "$1" = "--format" ]; then fmt="$2"; shift 2; fi
        f="$(find_image "$1")" || { echo "Error: No such image: $1" >&2; exit 1; }
        id="$(sed -n 's/^id=//p' "$f")"
        label="$(sed -n 's/^label=//p' "$f")"
        case "$fmt" in
            *Labels*) printf '%s\n' "${label:-<no value>}" ;;
            *Id*) printf '%s\n' "$id" ;;
            *) printf '[{"Id": "%s"}]\n' "$id" ;;
        esac
        ;;
    pull)
        [ -f "$state/pull-fails" ] && { echo "pull failed" >&2; exit 1; }
        printf 'id=sha256:stock\nlabel=\n' > "$state/images/$(key "$2")"
        ;;
    tag)
        f="$(find_image "$2")" || exit 1
        cp "$f" "$state/images/$(key "$3")"
        ;;
    build)
        printf '%s\n' "$$" >> "$state/build.pids"
        if [ -f "$state/build-plugin" ]; then
            sleep 30 &
            printf '%s\n' "$!" >> "$state/plugin.pids"
        fi
        shift
        label="" tag=""
        while [ "$#" -gt 1 ]; do
            case "$1" in
                --label) label="${2#*=}"; shift 2 ;;
                -t) tag="$2"; shift 2 ;;
                *) shift ;;
            esac
        done
        if [ -f "$state/buildx" ]; then
            build_image &
            plugin=$!
            printf '%s\n' "$plugin" >> "$state/plugin.pids"
            if [ -t 1 ]; then
                trap : HUP INT TERM
            else
                trap 'kill -TERM "$plugin" 2>/dev/null' HUP INT TERM
            fi
            # A trapped signal ends the wait early; the client waits until the plugin is gone.
            while :; do
                wait "$plugin"
                status=$?
                kill -0 "$plugin" 2>/dev/null || exit "$status"
            done
        fi
        build_image
        ;;
    ps)
        [ -f "$state/ps" ] && cat "$state/ps"
        exit 0
        ;;
    inspect)
        sed -n "s/^$4 //p" "$state/containers"
        ;;
esac
exit 0
"""


@pytest.fixture
def checkout(tmp_path: Path) -> Path:
    """A copy of the files the script reads, so logs/ is the copy's own."""
    root = tmp_path / "checkout"
    (root / "scripts").mkdir(parents=True)
    for name in ("sandbox_cad_image.sh", "sandbox-preflight.sh"):
        shutil.copy2(REPO_ROOT / "scripts" / name, root / "scripts" / name)
    shutil.copytree(REPO_ROOT / "docker" / "sandbox-cad", root / "docker" / "sandbox-cad")
    return root


class Docker:
    """The stub's state directory and the environment that puts it on PATH."""

    def __init__(self, tmp_path: Path, *, uname: str = "Linux", apple_container: bool = False):
        self.state = tmp_path / "docker-state"
        (self.state / "images").mkdir(parents=True)
        (self.state / "calls.log").touch()
        (self.state / "containers").touch()
        self.bin = tmp_path / "bin"
        self.bin.mkdir()
        scripts = {"docker": STUB_DOCKER, "uname": f"#!/usr/bin/env bash\necho {uname}\n"}
        if apple_container:
            scripts["container"] = "#!/usr/bin/env bash\nexit 0\n"
        for name, body in scripts.items():
            path = self.bin / name
            path.write_text(body, encoding="utf-8")
            path.chmod(0o755)
        self.env = {**os.environ, "PATH": f"{self.bin}{os.pathsep}{os.environ['PATH']}", "DOCKER_STUB_STATE": str(self.state)}

    def image(self, tag: str, image_id: str, label: str = "") -> None:
        (self.state / "images" / tag.replace("/", "_").replace(":", "_")).write_text(f"id={image_id}\nlabel={label}\n", encoding="utf-8")

    def read(self, tag: str) -> dict[str, str] | None:
        path = self.state / "images" / tag.replace("/", "_").replace(":", "_")
        if not path.exists():
            return None
        return dict(line.split("=", 1) for line in path.read_text(encoding="utf-8").splitlines())

    def mark(self, name: str) -> None:
        (self.state / name).touch()

    def unmark(self, name: str) -> None:
        (self.state / name).unlink()

    def calls(self, verb: str | None = None) -> list[str]:
        lines = (self.state / "calls.log").read_text(encoding="utf-8").splitlines()
        return [line for line in lines if verb is None or line.split(" ", 1)[0] == verb]

    def containers(self, rows: list[tuple[str, str, str]]) -> None:
        """Running containers as (id, name, image id)."""
        (self.state / "ps").write_text("".join(f"{cid} {name}\n" for cid, name, _ in rows), encoding="utf-8")
        (self.state / "containers").write_text("".join(f"{cid} {image}\n" for cid, _, image in rows), encoding="utf-8")

    def pids(self, process: str, count: int, timeout: float = 15.0) -> list[int]:
        """The pids of the first ``count`` build clients or plugins (``process``), once that many have started."""
        path = self.state / f"{process}.pids"
        deadline = time.monotonic() + timeout
        while True:
            pids = [int(line) for line in path.read_text(encoding="utf-8").splitlines()] if path.exists() else []
            if len(pids) >= count:
                return pids
            assert time.monotonic() < deadline, f"{count} docker build(s) never started"
            time.sleep(0.05)


@pytest.fixture
def docker(tmp_path: Path):
    stub = Docker(tmp_path)
    yield stub
    # Let a build a failed assertion left waiting finish, and end the plugins it left.
    (stub.state / "build-wait").unlink(missing_ok=True)
    for pid in stub.pids("plugin", 0):
        try:
            os.kill(pid, signal.SIGKILL)
        except ProcessLookupError:
            pass


def run(checkout: Path, docker: Docker, *args: str) -> subprocess.CompletedProcess:
    return subprocess.run([BASH, str(checkout / "scripts" / "sandbox_cad_image.sh"), *args], env=docker.env, capture_output=True, text=True, timeout=30, check=False)


def source_hash(checkout: Path) -> str:
    result = subprocess.run([BASH, str(checkout / "scripts" / "sandbox_cad_image.sh"), "source-hash"], capture_output=True, text=True, check=True)
    return result.stdout.strip()


def wait_for_build(checkout: Path, timeout: float = 15.0) -> None:
    lock = checkout / "logs" / ".sandbox-cad-build.lock"
    deadline = time.monotonic() + timeout
    while lock.exists():
        assert time.monotonic() < deadline, "the background build never released its lock"
        time.sleep(0.05)


def lock_pid(checkout: Path) -> int:
    return int((checkout / "logs" / ".sandbox-cad-build.lock" / "pid").read_text(encoding="utf-8"))


def running(pid: int) -> bool:
    """True while the process runs. A zombie has ended: an orphan stays one where no init reaps it, as in some containers."""
    result = subprocess.run(["ps", "-o", "stat=", "-p", str(pid)], capture_output=True, text=True, check=False)
    return result.returncode == 0 and not result.stdout.strip().startswith("Z")


def holds_the_lock(pid: int) -> bool:
    """The script's own test (_lock_holder_alive): a process whose args name the script."""
    result = subprocess.run(["ps", "-p", str(pid), "-o", "args="], capture_output=True, text=True, check=False)
    return result.returncode == 0 and "sandbox_cad_image" in result.stdout


# ── source-hash ──────────────────────────────────────────────────────────────


def test_the_source_hash_covers_exactly_the_two_files_and_the_base_pin(checkout):
    context = checkout / "docker" / "sandbox-cad"

    def digest(path: Path) -> str:
        return hashlib.sha256(path.read_bytes()).hexdigest()

    framed = f"base {STOCK}\nDockerfile {digest(context / 'Dockerfile')}\nrequirements.txt {digest(context / 'requirements.txt')}\n"
    first = source_hash(checkout)
    assert first == hashlib.sha256(framed.encode()).hexdigest() == source_hash(checkout)
    # The smoke test is not part of the image, so it does not move the hash.
    (context / "smoke.sh").write_text("changed", encoding="utf-8")
    assert source_hash(checkout) == first
    with (context / "requirements.txt").open("a", encoding="utf-8") as handle:
        handle.write("numpy==1.0\n")
    assert source_hash(checkout) != first


# ── ensure ───────────────────────────────────────────────────────────────────


def test_a_current_image_is_left_alone(checkout, docker):
    docker.image(CAD, "sha256:cad", source_hash(checkout))

    result = run(checkout, docker, "ensure")

    assert result.returncode == 0, result.stderr
    assert f"CAD sandbox image is current: {CAD}" in result.stdout
    assert not docker.calls("build") and not docker.calls("pull") and not docker.calls("tag")
    assert not (checkout / "logs").exists()


def test_a_missing_image_starts_from_the_stock_one_and_builds_once_in_the_background(checkout, docker):
    docker.image(STOCK, "sha256:stock")
    want = source_hash(checkout)

    result = run(checkout, docker, "ensure")

    # The tag exists before the launch goes on, so the first sandbox starts at once.
    assert result.returncode == 0, result.stderr
    assert docker.calls("tag") == [f"tag {STOCK} {CAD}"]
    assert not docker.calls("pull")
    assert "building deerflow-sandbox-cad:local in the background" in result.stdout
    assert "logs/sandbox-cad-build.log" in result.stdout and "stock image" in result.stdout
    wait_for_build(checkout)
    assert docker.calls("build") == [f"build --label {LABEL}={want} --build-arg BASE_IMAGE={STOCK} -t {CAD} {checkout / 'docker' / 'sandbox-cad'}"]
    assert docker.read(CAD) == {"id": f"sha256:built-{want}", "label": want}
    log = (checkout / "logs" / "sandbox-cad-build.log").read_text(encoding="utf-8")
    assert f"source {want}" in log and f"Built {CAD}" in log
    # The next launch finds it current.
    assert "is current" in run(checkout, docker, "ensure").stdout
    assert len(docker.calls("build")) == 1


def test_the_stock_image_is_pulled_when_it_is_missing_too(checkout, docker):
    result = run(checkout, docker, "ensure")

    assert result.returncode == 0, result.stderr
    assert docker.calls("pull") == [f"pull {STOCK}"]
    assert docker.calls("tag") == [f"tag {STOCK} {CAD}"]
    wait_for_build(checkout)


def test_a_failed_stock_pull_is_the_only_failure_and_starts_no_build(checkout, docker):
    docker.mark("pull-fails")

    result = run(checkout, docker, "ensure")

    assert result.returncode == 1
    assert f"could not pull {STOCK}" in result.stderr
    assert not docker.calls("tag") and not docker.calls("build")


def test_a_stale_cad_image_stays_in_use_while_it_rebuilds(checkout, docker):
    docker.image(CAD, "sha256:old-cad", "an-older-source")
    want = source_hash(checkout)
    docker.mark("build-wait")

    result = run(checkout, docker, "ensure")

    assert result.returncode == 0, result.stderr
    assert "sources changed" in result.stdout and "keep the previous CAD image" in result.stdout
    assert not docker.calls("tag") and not docker.calls("pull")
    assert docker.read(CAD)["id"] == "sha256:old-cad"
    docker.unmark("build-wait")
    wait_for_build(checkout)
    assert docker.read(CAD) == {"id": f"sha256:built-{want}", "label": want}


def test_a_cad_image_built_by_hand_before_labels_is_kept_while_it_rebuilds(checkout, docker):
    """`docker build` without the label, as the first release documented: an earlier CAD build, not the stand-in."""
    docker.image(STOCK, "sha256:stock")
    docker.image(CAD, "sha256:hand-built")
    docker.mark("build-wait")

    result = run(checkout, docker, "ensure")

    assert result.returncode == 0
    assert "keep the previous CAD image" in result.stdout and not docker.calls("tag")
    docker.unmark("build-wait")
    wait_for_build(checkout)


def test_the_stand_in_is_rebuilt_on_the_next_launch_when_no_build_runs(checkout, docker):
    docker.image(STOCK, "sha256:stock")
    docker.image(CAD, "sha256:stock")

    result = run(checkout, docker, "ensure")

    assert result.returncode == 0
    assert "sandboxes start from the stock image" in result.stdout and not docker.calls("tag")
    wait_for_build(checkout)
    assert docker.read(CAD)["label"] == source_hash(checkout)


def test_two_launches_never_build_at_once(checkout, docker):
    docker.image(STOCK, "sha256:stock")
    docker.mark("build-wait")

    first = run(checkout, docker, "ensure")
    second = run(checkout, docker, "ensure")

    assert first.returncode == second.returncode == 0
    assert "already running" in second.stdout
    docker.unmark("build-wait")
    wait_for_build(checkout)
    assert len(docker.calls("build")) == 1


def test_a_lock_left_by_a_dead_build_is_taken_over(checkout, docker):
    docker.image(STOCK, "sha256:stock")
    lock = checkout / "logs" / ".sandbox-cad-build.lock"
    lock.mkdir(parents=True)
    # The pid of a process that has exited.
    finished = subprocess.Popen(["sleep", "0"])
    finished.wait()
    (lock / "pid").write_text(f"{finished.pid}\n", encoding="utf-8")

    result = run(checkout, docker, "ensure")

    assert result.returncode == 0
    assert "already running" not in result.stdout
    wait_for_build(checkout)
    assert len(docker.calls("build")) == 1
    assert not (checkout / "logs" / ".sandbox-cad-build.lock.takeover").exists()


def test_a_takeover_in_progress_is_left_to_its_launch(checkout, docker):
    docker.image(STOCK, "sha256:stock")
    lock = checkout / "logs" / ".sandbox-cad-build.lock"
    lock.mkdir(parents=True)
    finished = subprocess.Popen(["sleep", "0"])
    finished.wait()
    (lock / "pid").write_text(f"{finished.pid}\n", encoding="utf-8")
    # Another launch saw the same dead lock and is replacing it right now.
    (checkout / "logs" / ".sandbox-cad-build.lock.takeover").mkdir()

    result = run(checkout, docker, "ensure")

    assert result.returncode == 0, result.stderr
    assert "already running" in result.stdout
    assert not docker.calls("build") and lock.is_dir()


def test_a_failed_build_never_fails_the_launch_and_retries_after_a_day(checkout, docker):
    docker.image(STOCK, "sha256:stock")
    docker.mark("build-fails")
    want = source_hash(checkout)

    assert run(checkout, docker, "ensure").returncode == 0
    wait_for_build(checkout)
    stamp = checkout / "logs" / ".sandbox-cad-build.failed"
    assert stamp.read_text(encoding="utf-8").split()[0] == want
    assert "The CAD image build failed" in (checkout / "logs" / "sandbox-cad-build.log").read_text(encoding="utf-8")
    # The stand-in stays, so sandboxes still start.
    assert docker.read(CAD)["id"] == "sha256:stock"

    again = run(checkout, docker, "ensure")
    assert again.returncode == 0
    assert "the last build failed" in again.stdout and "make sandbox-cad-image" in again.stdout
    assert len(docker.calls("build")) == 1

    # A day later the next launch tries again; so does one whose sources changed.
    stamp.write_text(f"{want} {int(time.time()) - 86401}\n", encoding="utf-8")
    assert run(checkout, docker, "ensure").returncode == 0
    wait_for_build(checkout)
    assert len(docker.calls("build")) == 2
    stamp.write_text(f"some-older-source {int(time.time())}\n", encoding="utf-8")
    assert run(checkout, docker, "ensure").returncode == 0
    wait_for_build(checkout)
    assert len(docker.calls("build")) == 3


def test_an_unreachable_daemon_or_no_docker_reports_without_building(checkout, docker):
    docker.mark("daemon-down")
    result = run(checkout, docker, "ensure")
    assert result.returncode == 1 and "daemon is not reachable" in result.stderr
    assert docker.calls() == ["info"]


def test_containers_on_an_older_image_are_left_running_and_counted(checkout, docker):
    docker.image(CAD, "sha256:cad", source_hash(checkout))
    docker.containers(
        [
            ("c1", "deer-flow-sandbox-a", "sha256:cad"),
            ("c2", "deer-flow-sandbox-b", "sha256:stock"),
            # Docker's name filter matches substrings; this one is not DeerFlow's.
            ("c3", "not-deer-flow-sandbox-c", "sha256:stock"),
        ]
    )

    result = run(checkout, docker, "ensure")

    assert result.returncode == 0
    assert "1 running sandbox container(s) still use an older image" in result.stdout
    assert any("label=deerflow.role=sandbox" in call for call in docker.calls("ps"))
    assert not [call for call in docker.calls() if call.split(" ", 1)[0] in {"stop", "rm", "kill"}]


@pytest.mark.parametrize(
    "sandbox",
    [
        f"  use: deerflow.community.aio_sandbox:AioSandboxProvider\n  image: {STOCK}\n",
        "  use: deerflow.community.aio_sandbox:AioSandboxProvider\n  image: my.registry/sandbox:2\n",
        f"  use: deerflow.community.aio_sandbox:AioSandboxProvider\n  base_url: http://localhost:8091\n  image: {CAD}\n",
        f"  use: deerflow.community.aio_sandbox:AioSandboxProvider\n  provisioner_url: http://provisioner:8002\n  image: {CAD}\n",
        f"  use: deerflow.sandbox.local:LocalSandboxProvider\n  image: {CAD}\n",
    ],
    ids=["stock", "custom", "external", "provisioner", "local"],
)
def test_with_a_config_it_acts_only_on_the_cad_tag_in_container_mode(checkout, docker, tmp_path, sandbox):
    config = tmp_path / "config.yaml"
    config.write_text(f"sandbox:\n{sandbox}tools: []\n", encoding="utf-8")

    result = run(checkout, docker, "ensure", "--config", str(config))

    assert result.returncode == 0 and result.stdout == "" and result.stderr == ""
    assert docker.calls() == []
    assert run(checkout, docker, "configured", str(config)).returncode == 1


@pytest.mark.parametrize("image", [CAD, f'"{CAD}"  # the default'])
def test_with_a_container_mode_config_on_the_cad_tag_it_ensures(checkout, docker, tmp_path, image):
    config = tmp_path / "config.yaml"
    config.write_text(f"sandbox:\n  use: deerflow.community.aio_sandbox:AioSandboxProvider\n  network_proxy:\n    image: proxy:1\n  image: {image}\n", encoding="utf-8")
    docker.image(CAD, "sha256:cad", source_hash(checkout))

    assert run(checkout, docker, "configured", str(config)).returncode == 0
    result = run(checkout, docker, "ensure", "--config", str(config))

    assert result.returncode == 0 and "is current" in result.stdout


def test_apple_container_cannot_see_the_tag_so_nothing_is_built(checkout, tmp_path):
    docker = Docker(tmp_path, uname="Darwin", apple_container=True)

    result = run(checkout, docker, "ensure")

    assert result.returncode == 0
    assert "Apple Container" in result.stdout and "IMAGE=stock" in result.stdout
    assert docker.calls() == []


def test_the_docker_launchers_build_the_tag_on_a_mac_with_apple_container_too(checkout, tmp_path):
    """`make up` and `make docker-start` run the Gateway in a Linux container, whose provider uses Docker."""
    docker = Docker(tmp_path, uname="Darwin", apple_container=True)
    docker.image(STOCK, "sha256:stock")

    result = run(checkout, docker, "ensure", "--docker")

    assert result.returncode == 0, result.stderr
    assert "Apple Container" not in result.stdout
    assert docker.calls("tag") == [f"tag {STOCK} {CAD}"]
    wait_for_build(checkout)
    assert docker.read(CAD)["label"] == source_hash(checkout)


@pytest.mark.parametrize(
    ("network", "apple"),
    [
        ("", True),
        ("  network:\n    mode: open\n", True),
        ("  network:\n    mode: allowlist\n    allow_domains:\n      - pypi.org\n", False),
        ("  network:\n    mode: isolated\n", False),
    ],
    ids=["no-network-section", "open", "allowlist", "isolated"],
)
def test_on_a_mac_with_apple_container_the_configs_network_mode_picks_the_runtime(checkout, tmp_path, network, apple):
    """The AIO provider takes Apple Container in the open mode only; a restricted mode runs on Docker, which sees the tag."""
    docker = Docker(tmp_path, uname="Darwin", apple_container=True)
    docker.image(STOCK, "sha256:stock")
    config = tmp_path / "config.yaml"
    config.write_text(f"sandbox:\n  use: deerflow.community.aio_sandbox:AioSandboxProvider\n  image: {CAD}\n{network}", encoding="utf-8")

    result = run(checkout, docker, "ensure", "--config", str(config))

    assert result.returncode == 0, result.stderr
    if apple:
        assert "Apple Container" in result.stdout and "IMAGE=stock" in result.stdout
        assert docker.calls() == []
    else:
        assert "Apple Container" not in result.stdout and "in the background" in result.stdout
        assert docker.calls("tag") == [f"tag {STOCK} {CAD}"]
        wait_for_build(checkout)
        assert docker.read(CAD)["label"] == source_hash(checkout)


# mkdir and rm that fail on the build lock the way an unwritable logs/ makes
# them fail (root-owned after a `sudo make dev`), also for a test run as root.
LOCKED_OUT = r"""#!/usr/bin/env bash
for arg in "$@"; do
    case "$arg" in
        *.sandbox-cad-build.lock*) echo "$(basename "$0"): $arg: Permission denied" >&2; exit 1 ;;
    esac
done
PATH="${PATH#*:}" exec "$(basename "$0")" "$@"
"""


@pytest.fixture
def locked_out(docker):
    for name in ("mkdir", "rm"):
        path = docker.bin / name
        path.write_text(LOCKED_OUT, encoding="utf-8")
        path.chmod(0o755)
    return docker


@pytest.mark.parametrize("stale_lock", [False, True], ids=["no-lock", "a-dead-builds-lock"])
def test_an_unwritable_logs_dir_is_never_taken_for_a_running_build(checkout, locked_out, stale_lock):
    docker = locked_out
    docker.image(STOCK, "sha256:stock")
    lock = checkout / "logs" / ".sandbox-cad-build.lock"
    (checkout / "logs").mkdir()
    if stale_lock:
        lock.mkdir()
        finished = subprocess.Popen(["sleep", "0"])
        finished.wait()
        (lock / "pid").write_text(f"{finished.pid}\n", encoding="utf-8")

    ensured = run(checkout, docker, "ensure")

    assert ensured.returncode == 0, ensured.stderr
    assert "already running" not in ensured.stdout
    assert "cannot write" in ensured.stderr and "make sandbox-cad-image" in ensured.stderr
    assert docker.calls("tag") == [f"tag {STOCK} {CAD}"] and not docker.calls("build")

    # The command the message names builds, without the lock.
    built = run(checkout, docker, "build")

    assert built.returncode == 0, built.stdout + built.stderr
    assert "already running" not in built.stderr and "without the build lock" in built.stderr
    assert docker.read(CAD)["label"] == source_hash(checkout)


def test_a_log_this_user_cannot_append_to_starts_no_build_and_leaves_no_lock(checkout, docker):
    """logs/ is writable, but the log is not (root's after a `sudo make up`): the build's own redirect would fail."""
    docker.image(STOCK, "sha256:stock")
    log = checkout / "logs" / "sandbox-cad-build.log"
    # A directory fails the >> redirect even for root, as a root-owned log does for the user.
    log.mkdir(parents=True)

    ensured = run(checkout, docker, "ensure")

    assert ensured.returncode == 0, ensured.stderr
    assert "in the background" not in ensured.stdout and "already running" not in ensured.stdout
    assert f"cannot write {log} (fix its owner" in ensured.stderr and "make sandbox-cad-image" in ensured.stderr
    assert not (checkout / "logs" / ".sandbox-cad-build.lock").exists()
    assert docker.calls("tag") == [f"tag {STOCK} {CAD}"] and not docker.calls("build")

    # The command the message names builds at once; it writes no log, so it keeps the lock.
    built = run(checkout, docker, "build")

    assert built.returncode == 0, built.stdout + built.stderr
    assert "already running" not in built.stderr and "without the build lock" not in built.stderr
    assert docker.read(CAD)["label"] == source_hash(checkout)
    assert not (checkout / "logs" / ".sandbox-cad-build.lock").exists()


def test_a_background_build_that_dies_at_once_leaves_a_dead_holder_not_a_starting_lock(checkout, docker):
    """The launch writes the build's pid, so the next one takes the lock over instead of waiting a minute."""
    docker.image(STOCK, "sha256:stock")
    # A nohup that fails before the build's first line, as a broken install would.
    nohup = docker.bin / "nohup"
    nohup.write_text("#!/usr/bin/env bash\nexit 126\n", encoding="utf-8")
    nohup.chmod(0o755)

    assert run(checkout, docker, "ensure").returncode == 0

    pid = lock_pid(checkout)
    deadline = time.monotonic() + 10
    while holds_the_lock(pid):
        assert time.monotonic() < deadline, "the failed spawn never exited"
        time.sleep(0.05)
    nohup.unlink()
    built = run(checkout, docker, "build")

    assert built.returncode == 0, built.stdout + built.stderr
    assert "already running" not in built.stderr
    assert docker.read(CAD)["label"] == source_hash(checkout)


# ── build ────────────────────────────────────────────────────────────────────


def test_a_manual_build_carries_the_label_so_it_counts_as_current(checkout, docker):
    want = source_hash(checkout)

    result = run(checkout, docker, "build")

    assert result.returncode == 0, result.stdout + result.stderr
    assert docker.calls("build") == [f"build --label {LABEL}={want} --build-arg BASE_IMAGE={STOCK} -t {CAD} {checkout / 'docker' / 'sandbox-cad'}"]
    assert not (checkout / "logs" / ".sandbox-cad-build.lock").exists()
    assert "is current" in run(checkout, docker, "ensure").stdout


def test_a_manual_build_waits_its_turn_behind_a_running_one(checkout, docker):
    docker.image(STOCK, "sha256:stock")
    docker.mark("build-wait")
    assert run(checkout, docker, "ensure").returncode == 0

    result = run(checkout, docker, "build")

    assert result.returncode == 1 and "already running" in result.stderr
    docker.unmark("build-wait")
    wait_for_build(checkout)
    assert len(docker.calls("build")) == 1


def test_a_foreground_build_is_named_as_one_and_not_sent_to_the_log(checkout, docker):
    """`make sandbox-cad-image` writes to its own terminal, so the log holds none of its output."""
    docker.image(STOCK, "sha256:stock")
    docker.mark("build-wait")
    manual = subprocess.Popen([BASH, str(checkout / "scripts" / "sandbox_cad_image.sh"), "build"], cwd=checkout, env=docker.env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        docker.pids("build", 1)
        holder = lock_pid(checkout)
        expected = f"already running (by make sandbox-cad-image in another terminal, pid {holder})"

        refused = run(checkout, docker, "build")
        launched = run(checkout, docker, "ensure")

        assert refused.returncode == 1 and expected in refused.stderr and "log:" not in refused.stderr
        assert launched.returncode == 0 and expected in launched.stdout
        assert "sandbox-cad-build.log" not in launched.stdout and "in the background" not in launched.stdout
    finally:
        docker.unmark("build-wait")
        manual.wait(timeout=30)
    assert manual.returncode == 0
    assert len(docker.calls("build")) == 1
    assert not (checkout / "logs" / ".sandbox-cad-build.lock").exists()


# ── Stopping a build ─────────────────────────────────────────────────────────


def test_killing_the_pid_a_background_build_reports_stops_its_docker_build_first(checkout, docker):
    """A lock released while `docker build` still ran would let the next launch start a second build beside it."""
    docker.image(STOCK, "sha256:stock")
    docker.mark("build-wait")
    docker.mark("build-plugin")
    assert run(checkout, docker, "ensure").returncode == 0
    [client] = docker.pids("build", 1)
    holder = lock_pid(checkout)
    log = checkout / "logs" / "sandbox-cad-build.log"
    # The pid the log and a refused `build` name is the one to kill.
    assert f"pid {holder}: building" in log.read_text(encoding="utf-8")
    assert f"already running (in the background, pid {holder}, log: logs/sandbox-cad-build.log)" in run(checkout, docker, "build").stderr

    os.kill(holder, signal.SIGTERM)
    wait_for_build(checkout)

    # The client and its plugin went before the lock did.
    [plugin] = docker.pids("plugin", 1)
    assert not running(client) and not running(plugin)
    assert "build was stopped" in log.read_text(encoding="utf-8")
    # Stopped, not failed: the next launch builds again at once, and only once.
    assert not (checkout / "logs" / ".sandbox-cad-build.failed").exists()
    docker.unmark("build-plugin")
    again = run(checkout, docker, "ensure")
    assert "in the background" in again.stdout and "already running" not in again.stdout
    first, second = docker.pids("build", 2)
    assert first == client and running(second)
    docker.unmark("build-wait")
    wait_for_build(checkout)
    assert len(docker.calls("build")) == 2
    assert docker.read(CAD)["label"] == source_hash(checkout)


@pytest.mark.parametrize(("signum", "status"), [(signal.SIGTERM, 143), (signal.SIGINT, 130), (signal.SIGHUP, 129)], ids=["TERM", "INT", "HUP"])
def test_stopping_a_manual_build_stops_its_docker_build_before_the_lock_goes(checkout, docker, tmp_path, signum, status):
    docker.mark("build-wait")
    # Files, not pipes: a build client left running would hold a pipe open.
    with (tmp_path / "build.out").open("w", encoding="utf-8") as out:
        build = subprocess.Popen([BASH, str(checkout / "scripts" / "sandbox_cad_image.sh"), "build"], env=docker.env, stdout=out, stderr=subprocess.STDOUT)
    try:
        [client] = docker.pids("build", 1)
        assert lock_pid(checkout) == build.pid

        build.send_signal(signum)

        assert build.wait(timeout=15) == status
        assert not running(client)
        assert not (checkout / "logs" / ".sandbox-cad-build.lock").exists()
        assert not (checkout / "logs" / ".sandbox-cad-build.failed").exists()
    finally:
        if build.poll() is None:
            build.kill()
            build.wait()


@pytest.mark.parametrize("lookup", ["pkill", "ps"])
def test_killing_a_manual_build_on_a_terminal_stops_its_buildx_plugin_too(checkout, docker, tmp_path, lookup):
    """On a terminal the docker CLI forwards no signal to the buildx plugin: the terminal signals the whole process group.

    A kill of the script's pid alone reaches neither, so the script signals the client's children itself.
    """
    docker.mark("build-wait")
    docker.mark("buildx")
    if lookup == "ps":
        # A pkill that cannot match by parent (its usage error) leaves the lookup to ps.
        pkill = docker.bin / "pkill"
        pkill.write_text('#!/usr/bin/env bash\nprintf "%s\\n" "$*" >> "$DOCKER_STUB_STATE/pkill.calls"\nexit 2\n', encoding="utf-8")
        pkill.chmod(0o755)
    master, terminal = os.openpty()
    try:
        with (tmp_path / "build.err").open("w", encoding="utf-8") as err:
            build = subprocess.Popen([BASH, str(checkout / "scripts" / "sandbox_cad_image.sh"), "build"], env=docker.env, stdin=subprocess.DEVNULL, stdout=terminal, stderr=err)
        try:
            [client] = docker.pids("build", 1)
            [plugin] = docker.pids("plugin", 1)

            build.send_signal(signal.SIGTERM)

            assert build.wait(timeout=15) == 143
            assert not running(plugin) and not running(client)
            assert docker.read(CAD) is None
            assert "build was stopped" in (tmp_path / "build.err").read_text(encoding="utf-8")
            assert not (checkout / "logs" / ".sandbox-cad-build.lock").exists()
            assert not (checkout / "logs" / ".sandbox-cad-build.failed").exists()
            if lookup == "ps":
                assert (docker.state / "pkill.calls").read_text(encoding="utf-8") == f"-TERM -P {client}\n"
        finally:
            if build.poll() is None:
                build.kill()
                build.wait()
    finally:
        os.close(master)
        os.close(terminal)


# ── The launch paths ─────────────────────────────────────────────────────────


@pytest.fixture
def launcher_checkout(tmp_path: Path) -> Path:
    """A checkout whose sandbox_cad_image.sh only records how it was called."""
    root = tmp_path / "launcher"
    (root / "scripts").mkdir(parents=True)
    for name in ("sandbox-preflight.sh", "setup-sandbox.sh", "docker.sh", "tailscale_lib.sh", "docker_launch_lib.sh", "compose-dotenv.sh", "sandbox-mode.sh", "sandbox-image.sh"):
        shutil.copy2(REPO_ROOT / "scripts" / name, root / "scripts" / name)
    fake = root / "scripts" / "sandbox_cad_image.sh"
    fake.write_text(
        '#!/usr/bin/env bash\nprintf "%s\\n" "$*" >> "$CAD_SCRIPT_CALLS"\nif [ "$1" = configured ]; then grep -q "image: deerflow-sandbox-cad:local" "$2"; exit $?; fi\nexit "${CAD_SCRIPT_EXIT:-0}"\n',
        encoding="utf-8",
    )
    return root


def _launcher_env(docker: Docker, tmp_path: Path, **extra: str) -> dict[str, str]:
    return {**docker.env, "CAD_SCRIPT_CALLS": str(tmp_path / "cad-calls.log"), **extra}


def _cad_calls(tmp_path: Path) -> list[str]:
    path = tmp_path / "cad-calls.log"
    return path.read_text(encoding="utf-8").splitlines() if path.exists() else []


AIO = "sandbox:\n  use: deerflow.community.aio_sandbox:AioSandboxProvider\n  image: {image}\n"


@pytest.mark.parametrize("exit_code", [0, 1])
def test_the_preflight_hands_the_cad_tag_to_ensure_and_never_pulls_it(launcher_checkout, docker, tmp_path, exit_code):
    config = tmp_path / "config.yaml"
    config.write_text(AIO.format(image=CAD), encoding="utf-8")

    result = subprocess.run(
        [BASH, str(launcher_checkout / "scripts" / "sandbox-preflight.sh"), str(config)],
        env=_launcher_env(docker, tmp_path, CAD_SCRIPT_EXIT=str(exit_code)),
        capture_output=True,
        text=True,
        check=False,
    )

    # The config goes along, so ensure reads the network mode and image the preflight read.
    assert _cad_calls(tmp_path) == [f"ensure --config {config}"]
    assert not docker.calls("pull")
    assert result.returncode == exit_code
    if exit_code:
        # Only when no image carries the tag at all, the case a failed pull of the stock image fails too.
        assert "no image carries" in result.stderr and "LocalSandboxProvider" in result.stderr


def test_the_preflight_pulls_any_other_image_without_ensure(launcher_checkout, docker, tmp_path):
    config = tmp_path / "config.yaml"
    config.write_text(AIO.format(image=STOCK), encoding="utf-8")

    result = subprocess.run([BASH, str(launcher_checkout / "scripts" / "sandbox-preflight.sh"), str(config)], env=_launcher_env(docker, tmp_path), capture_output=True, text=True, check=False)

    assert result.returncode == 0, result.stderr
    assert _cad_calls(tmp_path) == []
    assert docker.calls("pull") == [f"pull {STOCK}"]


@pytest.mark.parametrize(("image", "builds"), [(CAD, True), (f"'{CAD}'", True), (STOCK, False)])
def test_setup_sandbox_builds_the_cad_tag_instead_of_pulling_it(launcher_checkout, docker, tmp_path, image, builds):
    # setup-sandbox reads the config the Gateway loads: its own checkout's.
    config = launcher_checkout / "config.yaml"
    config.write_text(AIO.format(image=image), encoding="utf-8")
    env = {key: value for key, value in _launcher_env(docker, tmp_path).items() if key not in {"DEER_FLOW_CONFIG_PATH", "DEER_FLOW_PROJECT_ROOT"}}

    result = subprocess.run([BASH, str(launcher_checkout / "scripts" / "setup-sandbox.sh")], cwd=tmp_path, env=env, capture_output=True, text=True, check=False)

    assert result.returncode == 0, result.stdout + result.stderr
    assert _cad_calls(tmp_path) == ([f"ensure --config {config}"] if builds else [])
    assert docker.calls("pull") == ([] if builds else [f"pull -- {STOCK}"])


@pytest.mark.parametrize(("image", "builds"), [(CAD, True), (STOCK, False)])
def test_docker_init_builds_the_cad_tag_instead_of_pulling_the_default(launcher_checkout, docker, tmp_path, image, builds):
    (launcher_checkout / "config.yaml").write_text(AIO.format(image=image), encoding="utf-8")

    result = subprocess.run([BASH, str(launcher_checkout / "scripts" / "docker.sh"), "init"], env=_launcher_env(docker, tmp_path), capture_output=True, text=True, check=False)

    assert result.returncode == 0, result.stdout + result.stderr
    # Docker runs the sandboxes of `make docker-start` even on a Mac with Apple Container.
    assert _cad_calls(tmp_path) == ([f"configured {launcher_checkout / 'config.yaml'}", "ensure --docker"] if builds else [f"configured {launcher_checkout / 'config.yaml'}"])
    assert bool(docker.calls("pull")) is not builds


@pytest.mark.parametrize(
    ("launcher", "config", "gateway_start"),
    [
        ("deploy.sh", '"$DEER_FLOW_CONFIG_PATH"', "up -d --remove-orphans --wait"),
        ("docker.sh", '"$PROJECT_ROOT/config.yaml"', "$COMPOSE_CMD up --build -d"),
    ],
)
def test_the_docker_launchers_ensure_after_the_config_upgrade_and_before_the_gateway(launcher, config, gateway_start):
    """`git pull` and a relaunch is the update: migration 80 may have just selected the tag.

    Their Gateway runs in a Linux container on the host's Docker daemon, so
    `--docker` keeps the Apple Container skip of a host-run Gateway out.
    """
    text = (REPO_ROOT / "scripts" / launcher).read_text(encoding="utf-8")
    call = f'sandbox_cad_image.sh" ensure --config {config} --docker'
    assert text.count(call) == 1, call
    at = text.index(call)
    upgrade_at = text.find("config-upgrade.sh")
    assert -1 < upgrade_at < at < text.index(gateway_start)
    # Inside the per-thread container branch, which is still open at the call,
    # and a failure only warns.
    opener = 'if [ "$sandbox_mode" = "aio" ]; then'
    branch = text.rfind(opener, 0, at)
    assert branch != -1
    indent = text[text.rfind("\n", 0, branch) + 1 : branch]
    assert f"\n{indent}fi\n" not in text[branch:at]
    assert re.search(r"if ! bash [^\n]*" + re.escape(call), text)
