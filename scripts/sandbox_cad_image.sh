#!/usr/bin/env bash
#
# sandbox_cad_image.sh — the one owner of the CAD sandbox image
# deerflow-sandbox-cad:local (docker/sandbox-cad, FORK.md §58): its source
# hash, its build, and the launch-time check that keeps it current.
#
# Usage:
#   bash scripts/sandbox_cad_image.sh source-hash
#   bash scripts/sandbox_cad_image.sh build
#   bash scripts/sandbox_cad_image.sh configured CONFIG
#   bash scripts/sandbox_cad_image.sh ensure [--config CONFIG] [--docker]
#
# source-hash  Prints the sha256 of three lines:
#                base <the pinned stock tag>
#                Dockerfile <sha256 of docker/sandbox-cad/Dockerfile>
#                requirements.txt <sha256 of docker/sandbox-cad/requirements.txt>
#              Nothing else goes into the image, so an update that changes
#              what it is built from (a comment included) changes the hash.
# build        Builds the image in the foreground (`make sandbox-cad-image`),
#              labelled org.deerflow.sandbox-cad.source=<hash>, so a manual
#              build counts as current. The tag moves only when the build
#              succeeds.
# configured   Exits 0 when CONFIG runs per-thread containers (the AIO provider
#              with no base_url and no provisioner_url) on the CAD tag.
# ensure       Run by every launch path before the Gateway starts (sandbox
#              preflight, deploy.sh, docker.sh init and start, setup-sandbox).
#              With --config it does nothing unless that config is
#              `configured`. --docker says Docker runs the sandboxes whatever
#              the host: deploy.sh and docker.sh pass it, because their Gateway
#              runs in a Linux container on the host's Docker daemon, where the
#              AIO provider never picks Apple Container.
#              An image with the current label: nothing to do.
#              Otherwise it never holds the launch for the CAD layer:
#                - no image carries the tag: the stock image (pulled if missing)
#                  is tagged as the CAD image, so sandboxes start at once,
#                  without the CAD tools (cadkit's own check tells the model);
#                - then, or when the image is stale, a background build
#                  starts (log: logs/sandbox-cad-build.log), which moves the
#                  tag when it succeeds. A stale CAD image stays in use until
#                  then. A lock keeps two launches from building at once, and
#                  a failed attempt at the same sources is retried
#                  automatically at most once per 24 hours. A logs/ or a log
#                  this user cannot write starts no build; the message names
#                  the file and `make sandbox-cad-image`.
#              Killing the pid a build reports (its log line, or the refusal of
#              a second `build`) stops its docker build before the lock goes.
#              Exit 0 when the tag names an image sandboxes can start from (or
#              nothing was needed), 1 only when no image carries the tag and
#              none could be provided (no Docker, an unreachable daemon, or a
#              failed pull of the stock image).
#
# Running sandbox containers are left alone: a launcher that knows the Gateway
# is down has already removed them (serve.sh's stop, make docker-stop), a
# clean Gateway shutdown destroys its own, and anywhere else a live Gateway
# may be using them. A container keeps its image until it idles out or the
# Gateway restarts; `ensure` says how many still run an older image.
#
# Portable: bash 3, GNU or BSD userland. Apple Container (macOS with the
# `container` CLI, the runtime a host-run Gateway's AIO provider picks there in
# the open network mode) cannot see a local Docker tag, so there `ensure`
# without --docker builds nothing and points to IMAGE=stock. A restricted
# network mode (read from --config) runs the sandboxes on Docker, so the tag
# is provided as on any other host.

set -u

CAD_IMAGE="deerflow-sandbox-cad:local"
# The stock tag scripts/sandbox_toggle.py pins (AIO_SANDBOX_IMAGE) and the
# Dockerfile builds FROM; backend/tests/test_sandbox_cad_image.py keeps them equal.
BASE_IMAGE="ghcr.io/agent-infra/sandbox:1.11.0"
SOURCE_LABEL="org.deerflow.sandbox-cad.source"
CONTAINER_PREFIX="deer-flow-sandbox"
RETRY_SECONDS=86400

SCRIPT_PATH="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"
SCRIPT_DIR="$(dirname "$SCRIPT_PATH")"
REPO_ROOT="$(dirname "$SCRIPT_DIR")"
CONTEXT_DIR="$REPO_ROOT/docker/sandbox-cad"
LOG_DIR="$REPO_ROOT/logs"
LOG_FILE="$LOG_DIR/sandbox-cad-build.log"
LOG_SHOWN="logs/sandbox-cad-build.log"
LOCK_DIR="$LOG_DIR/.sandbox-cad-build.lock"
FAILED_STAMP="$LOG_DIR/.sandbox-cad-build.failed"

# ── Source hash ─────────────────────────────────────────────────────────────

_sha256() {
    if command -v sha256sum >/dev/null 2>&1; then
        sha256sum | awk '{print $1}'
    elif command -v shasum >/dev/null 2>&1; then
        shasum -a 256 | awk '{print $1}'
    else
        openssl dgst -sha256 | awk '{print $NF}'
    fi
}

source_hash() {
    local dockerfile requirements
    [ -f "$CONTEXT_DIR/Dockerfile" ] && [ -f "$CONTEXT_DIR/requirements.txt" ] || return 1
    dockerfile="$(_sha256 < "$CONTEXT_DIR/Dockerfile")" || return 1
    requirements="$(_sha256 < "$CONTEXT_DIR/requirements.txt")" || return 1
    printf 'base %s\nDockerfile %s\nrequirements.txt %s\n' "$BASE_IMAGE" "$dockerfile" "$requirements" | _sha256
}

# ── Images ──────────────────────────────────────────────────────────────────

_image_id() {
    docker image inspect --format '{{.Id}}' "$1" 2>/dev/null
}

# The source label of an image, empty when it has none (the stock image).
_image_source() {
    local value
    value="$(docker image inspect --format "{{ index .Config.Labels \"$SOURCE_LABEL\" }}" "$1" 2>/dev/null)" || return 1
    [ "$value" = "<no value>" ] && value=""
    printf '%s\n' "$value"
}

# ── Config ──────────────────────────────────────────────────────────────────

# The sandbox preflight's lookups, so both read the config the same way.
_load_preflight_lookups() {
    # shellcheck source=scripts/sandbox-preflight.sh
    . "$SCRIPT_DIR/sandbox-preflight.sh"
}

# True when Apple Container, not Docker, runs this host's sandboxes. The
# preflight's own test, so the two agree: on a Mac with the `container` CLI the
# AIO provider picks Apple Container in the open network mode only, and Docker
# for allowlist and isolated, where the CAD tag works. Without a config the host
# alone decides.
_apple_container() {
    _load_preflight_lookups
    apple_container_runs_sandboxes "${1:-}"
}

configured() {
    local config="$1" image
    [ -f "$config" ] || return 1
    _load_preflight_lookups
    [ "$(detect_sandbox_mode_from_config "$config")" = "aio" ] || return 1
    [ -z "$(sandbox_base_url_from_config "$config")" ] || return 1
    image="$(sandbox_image_from_config "$config")"
    [ "$image" = "$CAD_IMAGE" ]
}

# ── Lock and failure stamp ──────────────────────────────────────────────────

_lock_holder_alive() {
    local pid="$1" args
    [ -n "$pid" ] || return 1
    if args="$(ps -p "$pid" -o args= 2>/dev/null)"; then
        # A recycled pid belongs to some other program.
        case "$args" in *sandbox_cad_image*) return 0 ;; esac
        return 1
    fi
    # A ps without -o (Git Bash): the pid alone.
    kill -0 "$pid" 2>/dev/null
}

_lock_pid() {
    local pid=""
    [ -f "$LOCK_DIR/pid" ] && read -r pid < "$LOCK_DIR/pid"
    printf '%s\n' "$pid"
}

# Who holds the lock, for the messages: a foreground `make sandbox-cad-image`
# writes to its own terminal, so only a background build has the log to follow.
_lock_holder() {
    if [ -f "$LOCK_DIR/foreground" ]; then
        printf 'by make sandbox-cad-image in another terminal, pid %s\n' "$(_lock_pid)"
    else
        printf 'in the background, pid %s, log: %s\n' "$(_lock_pid)" "$LOG_SHOWN"
    fi
}

# True when the lock was left by a build that died (killed, a reboot).
_lock_is_stale() {
    local pid
    pid="$(_lock_pid)"
    _lock_holder_alive "$pid" && return 1
    # No pid yet: a launch that took the lock a moment ago is still starting its build.
    if [ -z "$pid" ] && [ -n "$(find "$LOCK_DIR" -maxdepth 0 -mmin -1 2>/dev/null)" ]; then
        return 1
    fi
    return 0
}

# Take the build lock: a directory, because mkdir is atomic everywhere.
# 0: taken. 1: a live build holds it. 2: logs/ cannot hold a lock (it is not
# writable, as after a `sudo make dev`, or a dead build's lock cannot be
# removed), so nothing can be running there either.
_take_lock() {
    mkdir -p "$LOG_DIR" 2>/dev/null || return 2
    mkdir "$LOCK_DIR" 2>/dev/null && return 0
    # The mkdir failed for another reason than an existing lock.
    [ -d "$LOCK_DIR" ] || return 2
    _lock_is_stale || return 1
    # Removing a dead build's lock and taking it are two steps, so a takeover
    # holds a lock of its own and checks again under it: two launches that both
    # saw the dead lock never both build, nor remove the lock the other just took.
    local takeover="$LOCK_DIR.takeover" status=1
    if ! mkdir "$takeover" 2>/dev/null; then
        [ -d "$takeover" ] || return 2
        # Left by a launch that died mid-takeover; the next launch takes over.
        if [ -n "$(find "$takeover" -maxdepth 0 -mmin +1 2>/dev/null)" ]; then
            rm -rf "$takeover" 2>/dev/null
        fi
        return 1
    fi
    if [ ! -d "$LOCK_DIR" ] || _lock_is_stale; then
        if ! rm -rf "$LOCK_DIR" 2>/dev/null; then
            status=2
        elif mkdir "$LOCK_DIR" 2>/dev/null; then
            status=0
        elif [ ! -d "$LOCK_DIR" ]; then
            # logs/ stopped being writable. Otherwise a fresh launch took it: 1.
            status=2
        fi
    fi
    rm -rf "$takeover" 2>/dev/null
    return "$status"
}

_release_lock() {
    rm -rf "$LOCK_DIR"
}

# True when the last automatic attempt at these sources failed under 24 hours ago.
_failed_recently() {
    local hash="$1" stamp_hash="" stamp_time="" now
    [ -f "$FAILED_STAMP" ] || return 1
    read -r stamp_hash stamp_time < "$FAILED_STAMP" || true
    [ "$stamp_hash" = "$hash" ] || return 1
    case "$stamp_time" in '' | *[!0-9]*) return 1 ;; esac
    now="$(date +%s)"
    [ $((now - stamp_time)) -lt "$RETRY_SECONDS" ]
}

# ── Build ───────────────────────────────────────────────────────────────────

# The pid of the running docker build client, empty when none runs.
BUILD_PID=""
# 1 in the background build, which leads a process group of its own.
BUILD_GROUP=0

# TERM to the direct children of pid $1: pkill -P (procps, macOS), else a ps
# that lists pid and ppid (procps and BSD ps both do). Git Bash has no pkill
# and its ps prints no such columns, so there nothing is signalled.
_term_children() {
    local parent="$1" pid ppid status=0
    if command -v pkill >/dev/null 2>&1; then
        pkill -TERM -P "$parent" 2>/dev/null || status=$?
        # 1 is no child; above it pkill could not match by parent, so ps does.
        [ "$status" -le 1 ] && return 0
    fi
    ps -A -o pid= -o ppid= 2>/dev/null | while read -r pid ppid; do
        [ "$ppid" = "$parent" ] && kill -TERM "$pid" 2>/dev/null
    done
    return 0
}

# A TERM, INT or HUP to the pid this script reports (the background build
# ignores HUP, as nohup intends) stops the docker build first, the client and
# the buildx plugin it runs, and waits for the client; only then does the exit
# (and the EXIT trap) release the lock. A lock released while the build still
# ran would let the next launch start a second build beside it. A stopped
# build records no failure: nothing failed, so the next launch builds again.
_stop_build() {
    # A second signal while the client stops must not release the lock early.
    trap '' HUP INT TERM
    if [ -n "$BUILD_PID" ]; then
        if [ "$BUILD_GROUP" -eq 1 ]; then
            # The background build's group holds only this build, so all of it
            # goes, the plugin included; this shell ignores its own copy.
            kill -TERM -- "-$$" 2>/dev/null
        else
            # A foreground build stays in the terminal's process group, so a
            # Ctrl-C reaches the client and its plugin directly, which is what
            # the docker CLI relies on: with its stdout on a terminal it
            # forwards no signal to the plugin and waits for it. A group of its
            # own would make the build a background job that Ctrl-C reaches only
            # through this trap. A kill of this script's pid reaches neither, so
            # the client's children are signalled here, before the client.
            _term_children "$BUILD_PID"
        fi
        kill -TERM "$BUILD_PID" 2>/dev/null
        wait "$BUILD_PID" 2>/dev/null
        echo "✗ $(date '+%Y-%m-%d %H:%M:%S') The CAD image build was stopped; it records no failure, so the next launch builds again." >&2
    fi
    exit "$1"
}

_build() {
    local hash="$1" status
    trap '_stop_build 129' HUP
    trap '_stop_build 130' INT
    trap '_stop_build 143' TERM
    # In the background and waited for, because bash runs a trap only after a
    # foreground command ends, and the client must stop before the lock goes.
    # Its output still goes where this script's goes (the terminal or the log).
    docker build \
        --label "$SOURCE_LABEL=$hash" \
        --build-arg "BASE_IMAGE=$BASE_IMAGE" \
        -t "$CAD_IMAGE" \
        "$CONTEXT_DIR" &
    BUILD_PID=$!
    wait "$BUILD_PID"
    status=$?
    BUILD_PID=""
    if [ "$status" -eq 0 ]; then
        rm -f "$FAILED_STAMP" 2>/dev/null
        return 0
    fi
    { mkdir -p "$LOG_DIR" && printf '%s %s\n' "$hash" "$(date +%s)" > "$FAILED_STAMP"; } 2>/dev/null
    return 1
}

cmd_build() {
    local hash rc
    if ! hash="$(source_hash)"; then
        echo "✗ Cannot read $CONTEXT_DIR/Dockerfile and requirements.txt." >&2
        return 1
    fi
    _take_lock
    rc=$?
    if [ "$rc" -eq 1 ]; then
        echo "✗ A CAD image build is already running ($(_lock_holder))." >&2
        return 1
    fi
    if [ "$rc" -eq 0 ]; then
        printf '%s\n' "$$" > "$LOCK_DIR/pid"
        : > "$LOCK_DIR/foreground"
        trap '_release_lock' EXIT
    else
        echo "⚠ Cannot write $LOG_DIR, so this build runs without the build lock and records no failure." >&2
    fi
    echo "Building $CAD_IMAGE from $BASE_IMAGE (source $hash)..."
    _build "$hash"
}

# The detached half of `ensure`: run in its own process group, so a Ctrl-C of
# the launcher in the terminal does not reach it.
cmd_background_build() {
    local hash="$1"
    # The launch has already written this pid as $! (the job and nohup exec in
    # place); writing it again keeps the lock naming this process even under a
    # nohup that forks.
    { printf '%s\n' "$$" > "$LOCK_DIR/pid"; } 2>/dev/null || true
    trap '_release_lock' EXIT
    # The launch's `set -m` made this process its group's leader.
    BUILD_GROUP=1
    echo "pid $$: building $CAD_IMAGE from $BASE_IMAGE (source $hash)"
    if _build "$hash"; then
        echo "✓ $(date '+%Y-%m-%d %H:%M:%S') Built $CAD_IMAGE; new sandboxes start from it."
        echo "  Sandboxes that were already running keep their image until they idle out or the Gateway restarts."
    else
        echo "✗ $(date '+%Y-%m-%d %H:%M:%S') The CAD image build failed. The next launch retries it after 24 hours;"
        echo "  run make sandbox-cad-image to retry now."
        return 1
    fi
}

_start_background_build() {
    local hash="$1" rc
    _take_lock
    rc=$?
    if [ "$rc" -eq 1 ]; then
        echo "running"
        return 0
    fi
    if [ "$rc" -ne 0 ]; then
        echo "unwritable $LOG_DIR"
        return 0
    fi
    # A log logs/ can hold but this user cannot append to (root's, after a
    # `sudo make up`) would fail the build's own redirect, so the build would
    # never run while the lock it was given waited for it.
    if ! { : >> "$LOG_FILE"; } 2>/dev/null; then
        _release_lock
        echo "unwritable $LOG_FILE"
        return 0
    fi
    printf '\n=== %s: CAD image build, source %s ===\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$hash" >> "$LOG_FILE"
    # Job control gives the build its own process group; nohup keeps it past a
    # closed terminal. Its output goes to the log, never to the launcher.
    set -m
    nohup bash "$SCRIPT_PATH" _background-build "$hash" < /dev/null >> "$LOG_FILE" 2>&1 &
    # The job and nohup exec in place, so $! is the build's own pid, the one it
    # writes itself and reports in the log. Writing it here too means a build
    # that dies before its first line leaves a dead holder, which the next
    # launch takes over, not a lock without a pid, which counts as starting up.
    { printf '%s\n' "$!" > "$LOCK_DIR/pid"; } 2>/dev/null || true
    set +m
    echo "started"
}

# ── Ensure ──────────────────────────────────────────────────────────────────

# Count the DeerFlow sandbox containers running an image other than $1.
_older_containers() {
    local current="$1" count=0 id name image
    while read -r id name; do
        [ -n "$id" ] || continue
        # Docker's name filter matches substrings; keep the anchored prefix only.
        case "$name" in "$CONTAINER_PREFIX"-*) ;; *) continue ;; esac
        image="$(docker inspect --format '{{.Image}}' "$id" 2>/dev/null)" || continue
        [ "$image" = "$current" ] || count=$((count + 1))
    done <<EOF
$(docker ps --filter "name=$CONTAINER_PREFIX-" --filter "label=deerflow.role=sandbox" --format '{{.ID}} {{.Names}}' 2>/dev/null)
EOF
    printf '%s\n' "$count"
}

_report_older_containers() {
    local count
    count="$(_older_containers "$1")"
    if [ "$count" -gt 0 ]; then
        echo "  $count running sandbox container(s) still use an older image; they keep it until they idle out or the Gateway restarts."
    fi
}

_provide_fallback() {
    if ! docker image inspect "$BASE_IMAGE" >/dev/null 2>&1; then
        echo "CAD sandbox image: pulling the stock sandbox image $BASE_IMAGE first (first run only; it is large)..."
        if ! docker pull "$BASE_IMAGE"; then
            echo "✗ CAD sandbox image: could not pull $BASE_IMAGE, so no image carries $CAD_IMAGE yet." >&2
            echo "  Check network and registry access, then start again." >&2
            return 1
        fi
    fi
    if ! docker tag "$BASE_IMAGE" "$CAD_IMAGE"; then
        echo "✗ CAD sandbox image: could not tag $BASE_IMAGE as $CAD_IMAGE." >&2
        return 1
    fi
}

cmd_ensure() {
    local config="" docker_runs=0 current_id source state hash started meanwhile
    while [ "$#" -gt 0 ]; do
        case "$1" in
            --config)
                [ "$#" -ge 2 ] || { echo "usage: sandbox_cad_image.sh ensure [--config CONFIG] [--docker]" >&2; return 2; }
                config="$2"
                shift 2
                ;;
            --docker)
                docker_runs=1
                shift
                ;;
            *)
                echo "usage: sandbox_cad_image.sh ensure [--config CONFIG] [--docker]" >&2
                return 2
                ;;
        esac
    done
    if [ -n "$config" ] && ! configured "$config"; then
        return 0
    fi
    if [ "$docker_runs" -eq 0 ] && _apple_container "$config"; then
        echo "CAD sandbox image: Apple Container runs the sandboxes here and cannot see the local Docker tag $CAD_IMAGE;"
        echo "  use the stock image instead: make sandbox-enable MODE=container IMAGE=stock"
        return 0
    fi
    if ! command -v docker >/dev/null 2>&1; then
        echo "✗ CAD sandbox image: Docker is not installed, so $CAD_IMAGE cannot be provided." >&2
        return 1
    fi
    if ! docker info >/dev/null 2>&1; then
        echo "✗ CAD sandbox image: the Docker daemon is not reachable, so $CAD_IMAGE cannot be provided." >&2
        return 1
    fi

    hash="$(source_hash)" || hash=""
    current_id="$(_image_id "$CAD_IMAGE")" || current_id=""
    if [ -n "$current_id" ]; then
        source="$(_image_source "$CAD_IMAGE")" || source=""
        if [ -n "$hash" ] && [ "$source" = "$hash" ]; then
            echo "✓ CAD sandbox image is current: $CAD_IMAGE"
            _report_older_containers "$current_id"
            return 0
        fi
        # The stock image's own ID is the stand-in; anything else is an earlier
        # CAD build (labelled, or built by hand before builds carried a label).
        if [ -n "$source" ] || [ "$current_id" != "$(_image_id "$BASE_IMAGE")" ]; then
            state="stale"
            meanwhile="sandboxes keep the previous CAD image"
        else
            state="stock"
            meanwhile="sandboxes start from the stock image, without the CAD tools"
        fi
    else
        _provide_fallback || return 1
        current_id="$(_image_id "$CAD_IMAGE")" || current_id=""
        state="new"
        meanwhile="sandboxes start from the stock image, without the CAD tools"
    fi

    if [ -z "$hash" ]; then
        echo "⚠ CAD sandbox image: $CONTEXT_DIR is incomplete, so $CAD_IMAGE cannot be built; meanwhile $meanwhile." >&2
        return 0
    fi
    if _failed_recently "$hash"; then
        echo "⚠ CAD sandbox image: the last build failed (log: $LOG_SHOWN); the next automatic try is after 24 hours, or run make sandbox-cad-image now. Meanwhile $meanwhile."
        return 0
    fi
    started="$(_start_background_build "$hash")"
    case "$started:$state" in
        running:*)
            echo "CAD sandbox image: a build of $CAD_IMAGE is already running ($(_lock_holder)); until it is done, $meanwhile."
            ;;
        unwritable\ *)
            echo "⚠ CAD sandbox image: cannot write ${started#unwritable } (fix its owner or permissions), so no background build started; run make sandbox-cad-image. Meanwhile $meanwhile." >&2
            ;;
        started:stale)
            echo "CAD sandbox image: the image sources changed, so $CAD_IMAGE is rebuilding in the background (log: $LOG_SHOWN); until it is done, $meanwhile."
            ;;
        *)
            echo "CAD sandbox image: building $CAD_IMAGE in the background, which takes several minutes (log: $LOG_SHOWN); until it is done, $meanwhile."
            ;;
    esac
    [ -n "$current_id" ] && _report_older_containers "$current_id"
    return 0
}

# ── Main ────────────────────────────────────────────────────────────────────

main() {
    case "${1:-}" in
        source-hash)
            source_hash
            ;;
        build)
            cmd_build
            ;;
        configured)
            [ "$#" -eq 2 ] || { echo "usage: sandbox_cad_image.sh configured CONFIG" >&2; return 2; }
            configured "$2"
            ;;
        ensure)
            shift
            cmd_ensure "$@"
            ;;
        _background-build)
            cmd_background_build "${2:-}"
            ;;
        *)
            echo "usage: sandbox_cad_image.sh {source-hash|build|configured CONFIG|ensure [--config CONFIG] [--docker]}" >&2
            return 2
            ;;
    esac
}

main "$@"
