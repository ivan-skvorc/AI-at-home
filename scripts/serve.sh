#!/usr/bin/env bash
#
# serve.sh — Unified DeerFlow service launcher
#
# Usage:
#   ./scripts/serve.sh [--dev|--prod] [--daemon] [--stop|--restart]
#
# Modes:
#   --dev       Development mode with hot-reload (default)
#   --prod      Production mode, pre-built frontend, no hot-reload
#   --daemon    Run all services in background (nohup), exit after startup
#
# Actions:
#   --skip-install        Skip dependency installation (faster restart)
#   --skip-frontend-build With --prod, reuse the existing .next build via `next start`
#                         instead of `next build` (opt-in; fails if no build exists)
#   --stop                Stop all running services and exit
#   --restart             Stop all services, then start with the given mode flags
#
# Examples:
#   ./scripts/serve.sh --dev                 # Gateway dev, hot reload
#   ./scripts/serve.sh --prod                # Gateway prod
#   ./scripts/serve.sh --dev --daemon        # Gateway dev, background
#   ./scripts/serve.sh --stop                # Stop all services
#   ./scripts/serve.sh --restart --dev       # Restart dev services
#
# Must be run from the repo root directory.

set -e

REPO_ROOT="$(builtin cd "$(dirname "${BASH_SOURCE[0]}")/.." >/dev/null 2>&1 && pwd -P)"
cd "$REPO_ROOT"

_pick_python() {
    local candidate
    for candidate in python3 python py; do
        # Probe through `env` as well: the frontend is launched as
        # `env PORT=3000 "$DEERFLOW_PNPM_PYTHON" ...` (FRONTEND_CMD below), and on
        # Windows/Git Bash the Microsoft Store python aliases under WindowsApps
        # are skipped by Bash's own PATH lookup yet still resolved (and fail to
        # exec) inside /usr/bin/env. A bare "$candidate" probe passes while the
        # real launch dies with: env: 'python3': No such file or directory
        if command -v "$candidate" >/dev/null 2>&1 \
            && "$candidate" -c 'import sys; raise SystemExit(0 if sys.version_info.major >= 3 else 1)' >/dev/null 2>&1 \
            && env "$candidate" -c 'import sys; raise SystemExit(0 if sys.version_info.major >= 3 else 1)' >/dev/null 2>&1; then
            printf '%s\n' "$candidate"
            return 0
        fi
    done
    return 1
}

# ── Load .env ────────────────────────────────────────────────────────────────

# .env is data, not a script: sourcing it turned `$$` into this shell's PID, ran
# backticks and `$(...)`, and ran the second word of an unquoted value with a
# space as a command. dotenv_exports.py parses it like python-dotenv, keeping the
# launcher's `$NAME` / `${NAME:-default}` / leading `~` expansion and its
# precedence over inherited variables, and prints shell-quoted exports.
if [ -f "$REPO_ROOT/.env" ]; then
    if ! DOTENV_PYTHON="$(_pick_python)"; then
        echo "✗ Python 3 is required to read .env." >&2
        exit 1
    fi
    DOTENV_EXPORTS="$("$DOTENV_PYTHON" "$REPO_ROOT/scripts/dotenv_exports.py" "$REPO_ROOT/.env")" || exit 1
    eval "$DOTENV_EXPORTS"
    unset DOTENV_PYTHON DOTENV_EXPORTS
fi

# ── Fork: passwordless by default for local use ──────────────────────────────
# This fork runs the local stack without a login wall. DEER_FLOW_AUTH_DISABLED=1
# makes the Gateway and the Next.js SSR auth check both resolve every request to
# the built-in `default` admin user, so the app is reachable (including from other
# LAN devices) with no username/password. Exported here — after .env is loaded and
# before the gateway and frontend are launched — so both child processes inherit it.
#
# It is opt-out, not forced: set DEER_FLOW_AUTH_DISABLED=0 in .env to restore the
# normal email/password login. It is also self-disabling in production — the
# backend and frontend both ignore the flag when DEER_FLOW_ENV / ENVIRONMENT is
# `prod`/`production` (see auth_disabled.py and auth-disabled-user.ts), so a real
# deployment that sets that variable keeps authentication on regardless.
# Kept as a function so tests can exercise the opt-out (test_serve_auth_default.py).
apply_default_auth_mode() {
    export DEER_FLOW_AUTH_DISABLED="${DEER_FLOW_AUTH_DISABLED:-1}"
}
apply_default_auth_mode

# ── Argument parsing ─────────────────────────────────────────────────────────

DEV_MODE=true
DAEMON_MODE=false
SKIP_INSTALL=false
SKIP_FRONTEND_BUILD=false
ACTION="start"   # start | stop | restart

for arg in "$@"; do
    case "$arg" in
        --dev)     DEV_MODE=true ;;
        --prod)    DEV_MODE=false ;;
        --daemon)  DAEMON_MODE=true ;;
        --skip-install) SKIP_INSTALL=true ;;
        --skip-frontend-build) SKIP_FRONTEND_BUILD=true ;;
        --stop)    ACTION="stop" ;;
        --restart) ACTION="restart" ;;
        *)
            echo "Unknown argument: $arg"
            echo "Usage: $0 [--dev|--prod] [--daemon] [--skip-install] [--skip-frontend-build] [--stop|--restart]"
            exit 1
            ;;
    esac
done

# ── Stop helper ──────────────────────────────────────────────────────────────

# Every deer-flow worktree (the main checkout + each linked worktree) hardcodes
# the same dev ports (8001/3000/2026), so a service started from ANY of them
# must be reclaimable from here — otherwise `make stop`/`make dev` in this
# worktree can neither kill nor take over a port held by a sibling worktree.
# DEERFLOW_ROOTS is that set of roots; processes living outside all of them
# (e.g. an unrelated project on port 3000) are still never touched.
# Sorted most-specific-first (longest path first): a linked worktree lives
# under the main checkout, so both roots are substrings of its files — checking
# the deeper root first attributes a reclaimed port to the right worktree.
DEERFLOW_ROOTS="$(
    {
        printf '%s\n' "$REPO_ROOT"
        git -C "$REPO_ROOT" worktree list --porcelain 2>/dev/null |
            awk '/^worktree /{sub(/^worktree /, ""); print}'  # whole line: paths are unquoted and may contain spaces
    } | awk 'NF && !seen[$0]++ {print length($0)"\t"$0}' | sort -rn | sed 's/^[0-9]*\t//'
)"

# True if PID has an open file/cwd under any deer-flow worktree root. The
# trailing slash keeps a sibling dir like ".../deer-flow-notes" from matching
# the ".../deer-flow" root.
_is_deerflow_pid() {
    local pid=$1 files root

    # Daemon children inherit DEERFLOW_DAEMON_ROOT from run_service. Checking
    # it (Linux only — macOS has no /proc) identifies processes like
    # next-server that lsof misses, so the name/port reaps in stop_all can
    # claim them.
    if [ -r "/proc/$pid/environ" ] &&
        tr '\0' '\n' < "/proc/$pid/environ" 2>/dev/null | grep -Fxq "DEERFLOW_DAEMON_ROOT=$REPO_ROOT"; then
        return 0
    fi

    files=$(lsof -b -w -p "$pid" 2>/dev/null) || return 1
    while IFS= read -r root; do
        [ -n "$root" ] || continue
        case "$files" in
            *"$root"/*) return 0 ;;
        esac
    done <<< "$DEERFLOW_ROOTS"
    return 1
}

# Report ports about to be reclaimed from a *different* worktree, so stopping
# (or starting, which stops first) isn't silently killing someone else's run.
_report_reclaimed_ports() {
    local port pid files root owner
    for port in 8001 3000 2026; do
        for pid in $(lsof -nP -iTCP:"$port" -sTCP:LISTEN -t 2>/dev/null); do
            _is_deerflow_pid "$pid" || continue
            files=$(lsof -b -w -p "$pid" 2>/dev/null)
            case "$files" in *"$REPO_ROOT"/*) continue ;; esac  # this worktree — normal
            owner=""
            while IFS= read -r root; do
                [ -n "$root" ] || continue
                case "$files" in *"$root"/*) owner="$root"; break ;; esac
            done <<< "$DEERFLOW_ROOTS"
            echo "  ↻ Reclaiming port $port from another worktree: ${owner:-?}"
            break
        done
    done
}

_kill_repo_processes() {
    local pattern=$1
    local pid
    local pids=""

    while IFS= read -r pid; do
        if [ -n "$pid" ] && _is_deerflow_pid "$pid"; then
            case " $pids " in
                *" $pid "*) ;;
                *) pids="$pids $pid" ;;
            esac
        fi
    done < <(pgrep -f "$pattern" 2>/dev/null || true)

    if [ -n "$pids" ]; then
        kill $pids 2>/dev/null || true
    fi
}

_kill_repo_port() {
    local port=$1
    local pid
    local pids=""

    while IFS= read -r pid; do
        if [ -n "$pid" ] && _is_deerflow_pid "$pid"; then
            case " $pids " in
                *" $pid "*) ;;
                *) pids="$pids $pid" ;;
            esac
        fi
    done < <(lsof -nP -iTCP:"$port" -sTCP:LISTEN -t 2>/dev/null || true)

    if [ -n "$pids" ]; then
        kill -9 $pids 2>/dev/null || true
    fi
}

_is_port_listening() {
    local port=$1

    if command -v lsof >/dev/null 2>&1; then
        if lsof -nP -iTCP:"$port" -sTCP:LISTEN -t >/dev/null 2>&1; then
            return 0
        fi
    fi

    if command -v ss >/dev/null 2>&1; then
        if ss -ltn "( sport = :$port )" 2>/dev/null | tail -n +2 | grep -q .; then
            return 0
        fi
    fi

    if command -v netstat >/dev/null 2>&1; then
        if netstat -ltn 2>/dev/null | awk '{print $4}' | grep -Eq "(^|[.:])${port}$"; then
            return 0
        fi
    fi

    return 1
}

_is_repo_nginx_pid() {
    local pid=$1
    local command
    local args

    command=$(ps -p "$pid" -o comm= 2>/dev/null) || return 1
    # nginx rewrites argv[0] for master/worker processes. On macOS,
    # `ps -o comm=` can report that rewritten form instead of the binary name.
    case "$command" in
        nginx|*/nginx|nginx:*) ;;
        *) return 1 ;;
    esac

    args=$(ps -p "$pid" -o args= 2>/dev/null) || return 1
    local root
    while IFS= read -r root; do
        [ -n "$root" ] || continue
        case "$args" in
            *"$root"/docker/nginx/nginx.local.conf*|*"$root"/*) return 0 ;;
        esac
    done <<< "$DEERFLOW_ROOTS"

    _is_deerflow_pid "$pid"
}

_kill_repo_nginx() {
    local pid
    local pids=""

    if [ -f "$REPO_ROOT/logs/nginx.pid" ]; then
        read -r pid < "$REPO_ROOT/logs/nginx.pid" || true
        if [ -n "$pid" ] && _is_repo_nginx_pid "$pid"; then
            pids="$pids $pid"
        fi
    fi

    while IFS= read -r pid; do
        if [ -n "$pid" ] && _is_repo_nginx_pid "$pid"; then
            case " $pids " in
                *" $pid "*) ;;
                *) pids="$pids $pid" ;;
            esac
        fi
    done < <(pgrep -f nginx 2>/dev/null || true)

    if [ -n "$pids" ]; then
        kill -9 $pids 2>/dev/null || true
    fi
}

stop_all() {
    echo "Stopping all services..."
    _report_reclaimed_ports
    _kill_repo_processes "uvicorn app.gateway.app:app"
    _kill_repo_processes "next dev"
    _kill_repo_processes "next start"
    _kill_repo_processes "next-server"
    # -s quit finds the master through the config's pid directive. A BIND_HOST
    # copy rendered by nginx-local-conf.sh keeps the same one, and the tracked
    # config also works for --stop, which skips rendering.
    nginx -c "$REPO_ROOT/docker/nginx/nginx.local.conf" -p "$REPO_ROOT" -s quit 2>/dev/null || true
    sleep 1
    _kill_repo_nginx
    # Force-kill any survivors still holding the service ports. 2026 is included
    # so a lingering nginx (or any deer-flow process) that _kill_repo_nginx did
    # not match by name still gets reclaimed — otherwise `make dev` fails its
    # nginx port preflight.
    _kill_repo_port 8001
    _kill_repo_port 3000
    _kill_repo_port 2026
    bash ./scripts/cleanup-containers.sh deer-flow-sandbox 2>/dev/null || true
    echo "✓ All services stopped"
}

# Validate the reusable frontend build before any stop_all runs, so start and
# restart never tear down a healthy stack only to fail here. --stop is exempt.
if [ "$ACTION" != "stop" ] && ! $DEV_MODE && $SKIP_FRONTEND_BUILD; then
    if [ ! -f "$REPO_ROOT/frontend/.next/BUILD_ID" ]; then
        echo "✗ --skip-frontend-build requires an existing frontend build."
        echo "  Run 'make start' once (full build), or: cd frontend && pnpm run build"
        exit 1
    fi
fi

# Resolve the nginx config before any stop_all too: an invalid BIND_HOST must
# not tear down a running stack. Gateway and frontend always bind loopback;
# nginx is the only entry point, as in the Docker stack.
if [ "$ACTION" != "stop" ]; then
    GATEWAY_STARTUP_TIMEOUT="${DEER_FLOW_GATEWAY_STARTUP_TIMEOUT-30}"
    if [[ ! "$GATEWAY_STARTUP_TIMEOUT" =~ ^[0-9]+$ ]] || ! [ "$GATEWAY_STARTUP_TIMEOUT" -gt 0 ] 2>/dev/null; then
        echo "✗ DEER_FLOW_GATEWAY_STARTUP_TIMEOUT must be a positive integer (seconds)." >&2
        exit 1
    fi
    NGINX_CONF="$(bash "$REPO_ROOT/scripts/nginx-local-conf.sh")" || exit 1
fi

# ── Action routing ───────────────────────────────────────────────────────────

if [ "$ACTION" = "stop" ]; then
    stop_all
    exit 0
fi

# ── Config bootstrap (first-run seeding) ─────────────────────────────────────
# On a fresh checkout config.yaml does not exist yet. Rather than failing with
# "run make config first", seed it from the committed config.example.yaml
# template so `make dev` / `make start` come up on the very first run — the same
# behaviour the Docker launch paths already have (scripts/deploy.sh,
# scripts/docker.sh, which both seed a missing config). The API-key model
# auto-config below (scripts/sync-api-key-models.py) then uncomments the model
# block matching whatever provider key is present in the environment / .env.
#
# Only the repo-root config.yaml is seeded, and only when NO config resolves via
# DEER_FLOW_CONFIG_PATH / $DEER_FLOW_PROJECT_ROOT/config.yaml / backend/config.yaml /
# config.yaml — an existing config
# at any of those locations is never overwritten.
seed_missing_config() {
    if { [ -n "$DEER_FLOW_CONFIG_PATH" ] && [ -f "$DEER_FLOW_CONFIG_PATH" ]; } ||
        [ -f "${DEER_FLOW_PROJECT_ROOT:-$REPO_ROOT}/config.yaml" ] ||
        [ -f "$REPO_ROOT/backend/config.yaml" ] ||
        [ -f "$REPO_ROOT/config.yaml" ]; then
        return 0
    fi

    if [ ! -f "$REPO_ROOT/config.example.yaml" ]; then
        echo "✗ No DeerFlow config file found and no config.example.yaml to seed from."
        echo "  Run 'make setup' (recommended) or 'make config' to generate config.yaml."
        return 1
    fi

    if ! cp "$REPO_ROOT/config.example.yaml" "$REPO_ROOT/config.yaml"; then
        echo "✗ Failed to seed config.yaml from config.example.yaml."
        return 1
    fi
    echo "✓ First run: seeded config.yaml from config.example.yaml"
    echo "  Model blocks matching the provider API keys in your environment/.env are enabled automatically."
    echo "  Run 'make setup' for interactive configuration, or edit config.yaml to customize."

    # Seed the companion config files from their committed examples when missing
    # (the same set `make config` and the setup wizard create), so the first run
    # starts from a complete configuration. Best-effort — a missing companion is
    # handled gracefully downstream, so these never block startup.
    if [ ! -f "$REPO_ROOT/extensions_config.json" ]; then
        if [ -f "$REPO_ROOT/extensions_config.example.json" ]; then
            cp "$REPO_ROOT/extensions_config.example.json" "$REPO_ROOT/extensions_config.json" || true
        else
            echo '{"mcpServers":{},"skills":{}}' > "$REPO_ROOT/extensions_config.json" || true
        fi
    fi
    if [ ! -f "$REPO_ROOT/.env" ] && [ -f "$REPO_ROOT/.env.example" ]; then
        cp "$REPO_ROOT/.env.example" "$REPO_ROOT/.env" || true
    fi
    if [ ! -f "$REPO_ROOT/frontend/.env" ] && [ -f "$REPO_ROOT/frontend/.env.example" ]; then
        cp "$REPO_ROOT/frontend/.env.example" "$REPO_ROOT/frontend/.env" || true
    fi

    return 0
}

# The Gateway starts in backend/. Check an explicit selector there, and use
# that same directory for extras detection so a checkout file cannot shadow it.
CONFIG_LOOKUP_DIR="$REPO_ROOT"
if [ -n "$DEER_FLOW_CONFIG_PATH" ]; then
    CONFIG_LOOKUP_DIR="$REPO_ROOT/backend"
    if ! (cd "$CONFIG_LOOKUP_DIR" && [ -f "$DEER_FLOW_CONFIG_PATH" ]); then
        echo "✗ No DeerFlow config file found at DEER_FLOW_CONFIG_PATH=$DEER_FLOW_CONFIG_PATH (checked from $CONFIG_LOOKUP_DIR)."
        exit 1
    fi
elif ! seed_missing_config; then
    exit 1
fi

ALREADY_STOPPED=false
if [ "$ACTION" = "restart" ]; then
    stop_all
    sleep 1
    ALREADY_STOPPED=true
fi

# Mode label for banner
if $DEV_MODE; then
    MODE_LABEL="DEV (Gateway runtime, hot-reload enabled)"
else
    MODE_LABEL="PROD (Gateway runtime, optimized)"
fi

if $DAEMON_MODE; then
    MODE_LABEL="$MODE_LABEL [daemon]"
fi

# Resolve pnpm through the same runner used by make check/install. Exporting
# these values keeps paths with spaces intact when run_service invokes sh -c.
if ! DEERFLOW_PNPM_PYTHON="$(_pick_python)"; then
    echo "Python 3 is required to run pnpm."
    exit 1
fi
DEERFLOW_PNPM_RUNNER="$REPO_ROOT/scripts/pnpm.py"
export DEERFLOW_PNPM_PYTHON DEERFLOW_PNPM_RUNNER

# Frontend command
if $DEV_MODE; then
    FRONTEND_CMD='env PORT=3000 "$DEERFLOW_PNPM_PYTHON" "$DEERFLOW_PNPM_RUNNER" run dev --hostname 127.0.0.1'
    if $SKIP_FRONTEND_BUILD; then
        echo "  Note: --skip-frontend-build is ignored in dev mode (next dev does not build)."
    fi
elif $SKIP_FRONTEND_BUILD; then
    # The BUILD_ID preflight above already guarantees a reusable build exists.
    FRONTEND_CMD="env PORT=3000 BETTER_AUTH_SECRET=$($DEERFLOW_PNPM_PYTHON -c 'import secrets; print(secrets.token_hex(16))') \"\$DEERFLOW_PNPM_PYTHON\" \"\$DEERFLOW_PNPM_RUNNER\" run start --hostname 127.0.0.1"
else
    FRONTEND_CMD="env PORT=3000 BETTER_AUTH_SECRET=$($DEERFLOW_PNPM_PYTHON -c 'import secrets; print(secrets.token_hex(16))') \"\$DEERFLOW_PNPM_PYTHON\" \"\$DEERFLOW_PNPM_RUNNER\" run preview --hostname 127.0.0.1"
fi

# Runtime path defaults. Local `make dev` launches Gateway from `backend/`,
# so pin DeerFlow-owned state to the expected backend runtime directory and
# create it before uvicorn builds its reload exclude filter.
if [ -z "$DEER_FLOW_PROJECT_ROOT" ]; then
    export DEER_FLOW_PROJECT_ROOT="$REPO_ROOT"
fi

BACKEND_RUNTIME_HOME="$REPO_ROOT/backend/.deer-flow"
if [ -z "$DEER_FLOW_HOME" ]; then
    export DEER_FLOW_HOME="$BACKEND_RUNTIME_HOME"
fi

# `backend/sandbox` is excluded from uvicorn's reload watcher below. uvicorn only
# excludes an absolute path directly when it already exists as a directory;
# otherwise it globs the pattern, and Python 3.12's pathlib rejects absolute glob
# patterns with NotImplementedError, crashing `make dev` on a fresh checkout
# (#3459 / #3454). Creating it here keeps every absolute exclude on the is_dir path.
mkdir -p "$DEER_FLOW_HOME" "$BACKEND_RUNTIME_HOME" "$REPO_ROOT/backend/sandbox"
DEER_FLOW_HOME="$(cd "$DEER_FLOW_HOME" && pwd -P)"
BACKEND_RUNTIME_HOME="$(cd "$BACKEND_RUNTIME_HOME" && pwd -P)"
export DEER_FLOW_HOME

# Extra flags for uvicorn
if $DEV_MODE && ! $DAEMON_MODE; then
    GATEWAY_EXTRA_FLAGS="--reload --reload-include='*.yaml' --reload-include='.env' --reload-exclude='*.pyc' --reload-exclude='__pycache__' --reload-exclude='$REPO_ROOT/backend/sandbox' --reload-exclude='$DEER_FLOW_HOME' --reload-exclude='$BACKEND_RUNTIME_HOME'"
else
    GATEWAY_EXTRA_FLAGS=""
fi

# ── Stop existing services (skip if restart already did it) ──────────────────

if ! $ALREADY_STOPPED; then
    stop_all
    sleep 1
fi

CONFIG_UPGRADED=false
# A successful early upgrade lets extras detection use the upgraded config.
if $SKIP_INSTALL; then
    bash "$REPO_ROOT/scripts/config-upgrade.sh"
    CONFIG_UPGRADED=true
elif (cd "$REPO_ROOT/backend" && uv run --no-sync python -c "import deerflow" >/dev/null 2>&1) &&
    bash "$REPO_ROOT/scripts/config-upgrade.sh"; then
    CONFIG_UPGRADED=true
else
    echo "[serve.sh] Deferring config upgrade until after backend dependency sync"
fi

# ── Containerized (AIO) sandbox preflight ────────────────────────────────────
# When config.yaml selects the AIO sandbox provider, verify Docker (or Apple
# Container) is usable and the sandbox image is present — pulling it on first
# run — so the first conversation doesn't fail on a cold environment. The CAD
# image is never pulled: scripts/sandbox_cad_image.sh keeps it current, building
# in the background. Prints actionable errors (including the
# LocalSandboxProvider fallback) on failure.

# The config file the Gateway loads, in the order of its resolver: with both
# checkout copies present, the root one, which config-upgrade.sh just migrated.
# Every check below and the model syncs read this file, never another copy.
# The preflight holds the one shell copy of that order (resolve_gateway_config,
# which setup-sandbox.sh sources too); it prints nothing when no config exists.
_resolved_config="$(bash "$REPO_ROOT/scripts/sandbox-preflight.sh" --print-gateway-config)"

run_sandbox_preflight() {
    bash "$REPO_ROOT/scripts/sandbox-preflight.sh" "$_resolved_config" || exit 1
}

# It reads what the upgrade wrote (migration 80 moves the sandbox image), so a
# deferred upgrade defers it too.
if $CONFIG_UPGRADED; then
    run_sandbox_preflight
fi

# ── Install dependencies ────────────────────────────────────────────────────

# Resolve uv extras (postgres, etc.) from UV_EXTRAS or config.yaml so that
# `uv sync` does not wipe out optional dependencies on every restart. See
# scripts/detect_uv_extras.py and Issue #2754 for context. The detector
# whitelists extra names against `^[A-Za-z][A-Za-z0-9_-]*$`, so the unquoted
# splat below only sees valid uv argument tokens.
#
# Stderr is intentionally NOT redirected so the user sees:
#   - whitelist warnings (e.g. "ignoring invalid UV_EXTRAS entry ';'");
#   - detector crashes (e.g. unexpected Python error).
# If the detector fails, startup continues without extras.
_detect_uv_extras() {
    local detect_python=""
    # Resolve the probed Python before changing directories so a relative PATH
    # entry still points to the executable we probed at the checkout root.
    if detect_python="$(_pick_python)" && detect_python="$(command -v "$detect_python")"; then
        case "$detect_python" in
            /*|[A-Za-z]:/*) ;;
            */*) detect_python="$REPO_ROOT/$detect_python" ;;
        esac
        (
            cd "$CONFIG_LOOKUP_DIR" && "$detect_python" "$REPO_ROOT/scripts/detect_uv_extras.py"
        ) || {
            echo "[serve.sh] detect_uv_extras.py failed (exit $?) — proceeding without extras" >&2
            echo ""
        }
    fi
}

UV_EXTRAS_FLAGS="$(_detect_uv_extras)"

if ! $SKIP_INSTALL; then
    echo "Syncing dependencies..."
    if [ -n "$UV_EXTRAS_FLAGS" ]; then
        echo "  • uv extras: $UV_EXTRAS_FLAGS"
    fi
    # `--all-packages` propagates extras into workspace members (deerflow-harness
    # in particular). Required for postgres extras — see PR #2584.
    # Intentionally unquoted to splat multiple `--extra X` pairs.
    (cd backend && uv sync --locked --quiet --all-packages $UV_EXTRAS_FLAGS) || { echo "✗ Backend dependency install failed"; exit 1; }
    (cd frontend && "$DEERFLOW_PNPM_PYTHON" "$DEERFLOW_PNPM_RUNNER" install --silent) || { echo "✗ Frontend dependency install failed"; exit 1; }
    echo "✓ Dependencies synced"
else
    echo "⏩ Skipping dependency install (--skip-install)"
fi

if ! $CONFIG_UPGRADED; then
    bash "$REPO_ROOT/scripts/config-upgrade.sh"
    if ! $SKIP_INSTALL; then
        POST_UPGRADE_UV_EXTRAS_FLAGS="$(_detect_uv_extras)"
        if [ "$POST_UPGRADE_UV_EXTRAS_FLAGS" != "$UV_EXTRAS_FLAGS" ]; then
            echo "Re-syncing backend dependencies for upgraded config extras..."
            if [ -n "$POST_UPGRADE_UV_EXTRAS_FLAGS" ]; then
                echo "  • uv extras: $POST_UPGRADE_UV_EXTRAS_FLAGS"
            fi
            (cd backend && uv sync --locked --quiet --all-packages $POST_UPGRADE_UV_EXTRAS_FLAGS) || { echo "✗ Backend dependency install failed"; exit 1; }
            echo "✓ Backend dependencies re-synced"
        fi
    fi
    run_sandbox_preflight
fi

DETECT_PYTHON="$(_pick_python || true)"

# ── Ollama auto-populate ─────────────────────────────────────────────────────
# Reconcile config.yaml's managed models block with the models installed in the
# local (or OLLAMA_HOST) Ollama daemon before the gateway reads config. This
# runtime is local, so entries keep base_url http://localhost:11434 (no
# --container rewrite — that is for the Docker launch paths). Best-effort: an
# unreachable daemon is a no-op, and a duplicate-key abort is swallowed here
# because the gateway re-checks and fails loudly on startup anyway.
if [ -n "$DETECT_PYTHON" ]; then
    # The same file the preflight checked: the one the Gateway reads its models from.
    _ollama_config="$_resolved_config"
    "$DETECT_PYTHON" "$REPO_ROOT/scripts/sync-ollama-models.py" --config "$_ollama_config" --verbose || true

    # ── Fork: preload the default local model ────────────────────────────────
    # Backgrounded on purpose: loading weights can take tens of seconds and must
    # not sit in front of the stack starting. --preload-only is a no-op unless
    # `ollama.preload: true` is configured and models[0] is an Ollama entry.
    ("$DETECT_PYTHON" "$REPO_ROOT/scripts/sync-ollama-models.py" --config "$_ollama_config" --preload-only >/dev/null 2>&1 || true) &
fi

# ── API-key model auto-config ────────────────────────────────────────────────
# Enable the Anthropic / OpenRouter model blocks in config.yaml when their keys
# are present in .env (already loaded above). Best-effort: no key = no-op, and a
# duplicate-key abort is swallowed because the gateway re-checks on startup.
if [ -n "$DETECT_PYTHON" ]; then
    "$DETECT_PYTHON" "$REPO_ROOT/scripts/sync-api-key-models.py" --config "$_ollama_config" --verbose || true
fi

# ── Camoufox browser ─────────────────────────────────────────────────────────
# When config selects the camoufox web_fetch backend, detect_uv_extras added the
# `camoufox` uv extra above and `uv sync` installed the package. Fetch the
# browser binaries too so the backend works end-to-end without a manual
# `make fetch-browser`. Idempotent + best-effort (no-op when camoufox is not
# installed or the browser is already present).
(cd backend && uv run --no-sync python "$REPO_ROOT/scripts/ensure_camoufox.py") || true

# ── SearXNG (web_search backend) ─────────────────────────────────────────────
# Reuse an existing SearXNG instance on this machine when one is running;
# otherwise start the bundled container (scripts/detect_searxng.py decides).

# The file the Gateway loads, as for the preflight above: it is where the
# Gateway reads its web_search and ComfyUI settings from.
_searxng_resolution="skip"
if [ -n "$DETECT_PYTHON" ]; then
    _searxng_resolution="$("$DETECT_PYTHON" "$REPO_ROOT/scripts/detect_searxng.py" --context host --config "$_resolved_config" || echo bundled)"
fi

case "$_searxng_resolution" in
    skip)
        ;;
    external\ *)
        export DEER_FLOW_SEARXNG_BASE_URL="${_searxng_resolution#external }"
        echo "✓ SearXNG: using existing instance at $DEER_FLOW_SEARXNG_BASE_URL"
        ;;
    *)
        if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
            echo "Starting the bundled SearXNG container (web_search backend)..."
            bash "$REPO_ROOT/scripts/searxng.sh" up \
                || echo "⚠ Could not start the bundled SearXNG container — web_search will fail until one is available (try 'make searxng')." >&2
        else
            echo "⚠ SearXNG: no running instance found and Docker is unavailable." >&2
            echo "  web_search will fail until a SearXNG instance is reachable (config.yaml defaults to http://localhost:8088)." >&2
            echo "  Start Docker and run 'make searxng', or switch the web_search tool in config.yaml to another provider." >&2
        fi
        ;;
esac

# ── ComfyUI (local image/video generation) ───────────────────────────────────
# Reuse first, provision second — the same shape as SearXNG above, with one
# extra gate. An instance you already run is found and exported (two ComfyUIs on
# one card is how a GPU ends up thrashing). Otherwise the bundled container is
# started for you, but ONLY when this machine can actually run it: the image is
# gigabytes and reserves an NVIDIA device, so detect_comfyui.py answers
# `bundled hold` on a Docker-less or GPU-less host and says why instead of
# failing at `compose up`. DEER_FLOW_COMFYUI_AUTOSTART=0 opts out entirely.
if [ -n "$DETECT_PYTHON" ]; then
    _comfyui_resolution="$("$DETECT_PYTHON" "$REPO_ROOT/scripts/detect_comfyui.py" --context host --config "$_resolved_config" || echo "bundled hold")"
    case "$_comfyui_resolution" in
        external\ *)
            export DEER_FLOW_COMFYUI_BASE_URL="${_comfyui_resolution#external }"
            echo "✓ ComfyUI: using existing instance at $DEER_FLOW_COMFYUI_BASE_URL"
            ;;
        "bundled start")
            echo "Starting the bundled ComfyUI container (local image/video generation)..."
            bash "$REPO_ROOT/scripts/comfyui.sh" up \
                || echo "⚠ Could not start the bundled ComfyUI container — image/video generation will fail until one is reachable (try 'make comfy-up')." >&2
            ;;
        "bundled hold")
            echo "⚠ ComfyUI: no instance answered on :8188 and none was started (reason above, if any) — 'make comfy-up' starts one." >&2
            echo "  Local image/video generation stays unavailable until one is reachable; the cloud image-generation skill still works." >&2
            ;;
    esac
fi

# ── SolidCraft editor (the Designs page's Edit tab, FORK.md §64) ─────────────
# Only where designs are built: a config that runs the CAD sandbox image. The
# first start downloads the editor; nothing else needs it, so a failure warns.
if bash "$REPO_ROOT/scripts/sandbox_cad_image.sh" configured "$_resolved_config"; then
    echo "Starting the SolidCraft editor container (the Designs page's Edit tab)..."
    bash "$REPO_ROOT/scripts/solidcraft.sh" up \
        || echo "⚠ Could not start the SolidCraft editor — the Designs page works without its Edit tab (try 'make solidcraft')." >&2
fi

# ── Daily Camoufox + SearXNG auto-update (throttled) ─────────────────────────
# Neither the Camoufox browser binaries nor the bundled SearXNG :latest image
# self-update after their first install. Refresh them at most once a day, in the
# background so launch is never blocked, giving `make dev`/`start` users daily
# updates with no extra setup. `make auto-update-install` adds a systemd timer
# that runs the same script even when the app isn't launched. Opt out with
# DEER_FLOW_AUTO_UPDATE=0.
if [ "${DEER_FLOW_AUTO_UPDATE:-1}" != "0" ]; then
    (cd backend && uv run --no-sync python "$REPO_ROOT/scripts/update_camoufox_searxng.py" --if-stale 24 >/dev/null 2>&1) &
fi

# ── Banner ───────────────────────────────────────────────────────────────────

echo ""
echo "=========================================="
echo "  Starting DeerFlow"
echo "=========================================="
echo ""
echo "  Mode: $MODE_LABEL"
if ! $DEV_MODE && $SKIP_FRONTEND_BUILD; then
    echo "  (frontend: reusing existing build)"
fi
echo ""
echo "  Services:"
echo "    Gateway     → localhost:8001  (REST API + agent runtime)"
echo "    Frontend    → localhost:3000  (Next.js)"
echo "    Nginx       → localhost:2026  (reverse proxy)"
echo ""

# ── Cleanup handler ──────────────────────────────────────────────────────────

cleanup() {
    local status="${1:-0}"
    trap - INT TERM
    echo ""
    stop_all
    exit "$status"
}

trap 'cleanup 130' INT
trap 'cleanup 143' TERM

# ── Helper: start a service ──────────────────────────────────────────────────

# run_service NAME COMMAND PORT TIMEOUT
# In daemon mode, wraps with nohup. Waits for port to be ready.
run_service() {
    local name="$1" cmd="$2" port="$3" timeout="$4"

    if _is_port_listening "$port"; then
        echo "✗ $name cannot start because port $port is already in use."
        echo "  If it belongs to this worktree, run 'make stop'; otherwise free the port manually."
        cleanup 1
    fi

    echo "Starting $name..."
    if $DAEMON_MODE; then
        # Tag the daemon so every descendant (pnpm → next → next-server)
        # carries DEERFLOW_DAEMON_ROOT in its environment, letting
        # _is_deerflow_pid recognize it at stop time.
        nohup env DEERFLOW_DAEMON_ROOT="$REPO_ROOT" sh -c "$cmd" > /dev/null 2>&1 &
    else
        sh -c "$cmd" &
    fi

    bash ./scripts/wait-for-port.sh "$port" "$timeout" "$name" || {
        local logfile="logs/$(echo "$name" | tr '[:upper:]' '[:lower:]' | tr ' ' '-').log"
        echo "✗ $name failed to start."
        [ -f "$logfile" ] && tail -20 "$logfile"
        if [ "$name" = "Gateway" ]; then
            echo "  Check logs/gateway.log for startup errors. If Gateway is still initializing,"
            echo "  increase DEER_FLOW_GATEWAY_STARTUP_TIMEOUT (seconds; current: $GATEWAY_STARTUP_TIMEOUT)."
        fi
        cleanup 1
    }
    echo "✓ $name started on localhost:$port"
}

# ── Start services ───────────────────────────────────────────────────────────

mkdir -p logs
mkdir -p temp/client_body_temp temp/proxy_temp temp/fastcgi_temp temp/uwsgi_temp temp/scgi_temp

# 1. Gateway API
run_service "Gateway" \
    "cd backend && PYTHONPATH=. uv run --no-sync uvicorn app.gateway.app:app --host 127.0.0.1 --port 8001 $GATEWAY_EXTRA_FLAGS > ../logs/gateway.log 2>&1" \
    8001 "$GATEWAY_STARTUP_TIMEOUT"

# 2. Frontend
run_service "Frontend" \
    "cd frontend && $FRONTEND_CMD > ../logs/frontend.log 2>&1" \
    3000 300

# 3. Nginx
run_service "Nginx" \
    "nginx -g 'daemon off;' -c '$NGINX_CONF' -p '$REPO_ROOT' > logs/nginx.log 2>&1" \
    2026 10

# ── Ready ────────────────────────────────────────────────────────────────────

echo ""
echo "=========================================="
echo "  ✓ DeerFlow is running!  [$MODE_LABEL]"
echo "=========================================="
echo ""
echo "  🌐 http://localhost:2026"
if [ "${BIND_HOST:-127.0.0.1}" != "127.0.0.1" ]; then
    echo "  ⚠ Nginx also accepts connections on BIND_HOST=$BIND_HOST."
    echo "    Complete first-run setup at /setup before other machines can reach it."
fi
echo ""
echo "  Routing: Frontend → Nginx → Gateway"
echo "  API:     /api/langgraph/*  →  Gateway agent runtime"
echo "           /api/*              →  Gateway REST API (8001)"
echo ""
echo "  📋 Logs: logs/{gateway,frontend,nginx}.log"
echo ""

# ── Fork: effective exposure summary ─────────────────────────────────────────
# `make dev` runs nginx from docker/nginx/nginx.local.conf, whose `listen 2026;`
# has no address — so the local stack is on every interface regardless of
# BIND_HOST (which only applies to the published Docker port). Combined with the
# passwordless default above, that is worth saying out loud where it is read.
# scripts/exposure.py owns the assessment; `make doctor` prints the same one.
if [ -n "$DETECT_PYTHON" ]; then
    "$DETECT_PYTHON" "$REPO_ROOT/scripts/exposure.py" --surface local --project-root "$REPO_ROOT" 2>/dev/null || true
    echo ""
fi

if $DAEMON_MODE; then
    echo "  🛑 Stop: make stop"
    # Detach — trap is no longer needed
    trap - INT TERM
else
    echo "  Press Ctrl+C to stop all services"
    wait
fi
