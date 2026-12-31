#!/usr/bin/env bash
#
# deploy.sh - Build, start, or stop DeerFlow production services
#
# Commands:
#   deploy.sh                    — build + start
#   deploy.sh build              — build all images (mode-agnostic)
#   deploy.sh start              — start from pre-built images
#   deploy.sh start-nightly      — pull and start upstream nightly images
#   deploy.sh down               — stop and remove containers
#
# Sandbox mode (local / aio / provisioner) is auto-detected from config.yaml.
# Set DEER_FLOW_COMPOSE_POSTGRES=1 in the deployment env file to include PostgreSQL.
#
# Prefer `deploy.sh start` after a config-only change (e.g. editing BIND_HOST /
# PORT in .env): it restarts the pre-built images with the new environment and
# skips the slow image rebuild the bare `deploy.sh` (build + start) performs.
#
# Examples:
#   deploy.sh                    # build + start
#   deploy.sh build              # build all images
#   deploy.sh start              # start pre-built images (also: apply .env changes)
#   deploy.sh down               # stop and remove containers
#
# Must be run from the repo root directory.

set -e

case "${1:-}" in
    build|start|start-nightly|down)
        CMD="$1"
        if [ -n "${2:-}" ]; then
            echo "Unknown argument: $2"
            echo "Usage: deploy.sh [build|start|start-nightly|down]"
            exit 1
        fi
        ;;
    "")
        CMD=""
        ;;
    *)
        echo "Unknown argument: $1"
        echo "Usage: deploy.sh [build|start|start-nightly|down]"
        exit 1
        ;;
esac

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

# Shared tailnet publish + origin merging, identical to the `make docker-start` path.
# shellcheck source=scripts/tailscale_lib.sh
. "$REPO_ROOT/scripts/tailscale_lib.sh"
# Dotenv reading, the loopback co-bind decision and the detector Python, shared
# with the `make docker-start` path.
# shellcheck source=scripts/docker_launch_lib.sh
. "$REPO_ROOT/scripts/docker_launch_lib.sh"

ENV_FILE_SELECTOR="${DEER_FLOW_COMPOSE_ENV_FILE:-}"
ENV_FILE="${ENV_FILE_SELECTOR:-$REPO_ROOT/.env}"
# Docker Compose's interpolation file and service env_file must select the same
# host file. Relative selectors are rooted at this checkout, not docker/.
if command -v cygpath >/dev/null 2>&1; then
    ENV_FILE="$(cygpath -au -- "$ENV_FILE")"
elif [[ "$ENV_FILE" != /* ]]; then
    ENV_FILE="$REPO_ROOT/$ENV_FILE"
fi
if [ -n "$ENV_FILE_SELECTOR" ] && [ "$CMD" != "down" ] && { [ ! -f "$ENV_FILE" ] || [ ! -r "$ENV_FILE" ]; }; then
    echo "DEER_FLOW_COMPOSE_ENV_FILE must name a readable file: $ENV_FILE" >&2
    exit 1
fi
export DEER_FLOW_COMPOSE_ENV_FILE="$ENV_FILE"
DOCKER_LAUNCH_ENV_FILE="$ENV_FILE"
# Fork: the tailnet opt-out and the API-key model sync read the same selected file.
TAILSCALE_LIB_ENV_FILE="${TAILSCALE_LIB_ENV_FILE:-$ENV_FILE}"
DOCKER_DIR="$REPO_ROOT/docker"
source "$REPO_ROOT/scripts/compose-dotenv.sh"
COMPOSE_ENV_FILE_ARGS=()
if [ -f "$ENV_FILE" ]; then
    COMPOSE_ENV_FILE_ARGS=(--env-file "$ENV_FILE")
fi
COMPOSE_CMD=(docker compose "${COMPOSE_ENV_FILE_ARGS[@]}" -p deer-flow -f "$DOCKER_DIR/docker-compose.yaml")
if [ "$CMD" = "start-nightly" ]; then
    COMPOSE_CMD+=(-f "$DOCKER_DIR/docker-compose.nightly.yaml")
fi

load_uv_extras_from_dotenv() {
    local line=""

    [ -z "${UV_EXTRAS+x}" ] || return 0
    line="$(dotenv_line UV_EXTRAS)"
    [ -n "$line" ] || return 0
    UV_EXTRAS="$(dotenv_unquote "${line#*=}")"
    export UV_EXTRAS
}

load_uv_extras_from_dotenv

# read_dotenv_value (docker_launch_lib.sh) reads one key from $ENV_FILE the way
# compose --env-file interpolates it, so the socket preflight, the tailnet port,
# the loopback co-bind and the final summary use the values the stack actually
# came up with. compose_dotenv_path below lets it ask Compose for the value
# (inline comments, quotes, ${VAR}).

# ── Fork: passwordless by default for the home-lab Docker path (make up) ──────
# The local launchers (scripts/serve.sh, make dev / make start) already default
# DEER_FLOW_AUTH_DISABLED=1 so the stack is reachable with no login wall on your
# own network. This makes `make up` (Docker prod) consistent: without it, a user
# who git-pulled and ran `make up` hit the login wall (or, combined with a
# gateway crash, a bare nginx 502) with no obvious escape hatch.
#
# It is opt-out, not forced: an explicit DEER_FLOW_AUTH_DISABLED=0 in .env
# restores the normal email/password login (read_dotenv_value honors an already
# exported shell var first, then .env). It is also self-disabling in production
# — the Gateway and the Next.js SSR auth check both ignore the flag when
# DEER_FLOW_ENV / ENVIRONMENT is `prod`/`production` (see auth_disabled.py and
# auth-disabled-user.ts). The published entry port also defaults to loopback
# (BIND_HOST=127.0.0.1), so the default surface is local-only.
#
# Exported here so docker compose interpolates it into the gateway AND frontend
# containers (docker-compose.yaml passes DEER_FLOW_AUTH_DISABLED / DEER_FLOW_ENV
# / ENVIRONMENT to both). Kept as a function so tests can exercise the opt-out
# (test_deploy_auth_default.py).
apply_default_auth_mode() {
    local current
    current="$(read_dotenv_value DEER_FLOW_AUTH_DISABLED)"
    export DEER_FLOW_AUTH_DISABLED="${current:-1}"
}

# ── Colors ────────────────────────────────────────────────────────────────────

GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

# ── Runtime paths ────────────────────────────────────────────────────────────
# Compose interpolates DEER_FLOW_HOME, DEER_FLOW_CONFIG_PATH and
# DEER_FLOW_EXTENSIONS_CONFIG_PATH into the bind mounts from the shell first and
# --env-file second. This script creates the home, persists secrets in it and
# seeds the config files before Compose runs, so it must use the same paths:
# exporting a default while $ENV_FILE sets the key would replace the operator's
# value. Each path is the shell value, else what Compose resolves from $ENV_FILE,
# else the default. A relative path is rooted at this checkout, like the
# DEER_FLOW_COMPOSE_ENV_FILE selector, and exported absolute so the script and
# the mounts name one location (Compose would root it at docker/).

# Set _DOTENV_PATH to the value Compose interpolates for one key, read from the
# JSON rendering of a stub project: the YAML rendering may quote a value, and a
# path is used verbatim. `config` writes every `$` as `$$` so its output stays
# literal, and the JSON string escapes `"`, `\`, `&`, `<`, `>`, control
# characters and U+2028/U+2029. Undo both, so the path is the one a direct
# `--env-file` run mounts. A NUL, which no environment variable can hold, fails.
# The function sets a variable instead of printing, because command
# substitution would drop a trailing newline.
compose_dotenv_path() {
    local key="$1"
    local dollar='$'
    local rest=""
    local char=""
    local code=""

    rest="$(compose_dotenv_json_value "$key" "$ENV_FILE" docker compose)" || exit 1
    rest="${rest//"$dollar$dollar"/$dollar}"

    _DOTENV_PATH=""
    while [[ "$rest" == *\\* ]]; do
        _DOTENV_PATH+="${rest%%\\*}"
        rest="${rest#*\\}"
        char="${rest:0:1}"
        rest="${rest:1}"
        case "$char" in
            \" | \\ | /) _DOTENV_PATH+="$char" ;;
            b) _DOTENV_PATH+=$'\b' ;;
            f) _DOTENV_PATH+=$'\f' ;;
            n) _DOTENV_PATH+=$'\n' ;;
            r) _DOTENV_PATH+=$'\r' ;;
            t) _DOTENV_PATH+=$'\t' ;;
            u)
                code="${rest:0:4}"
                rest="${rest:4}"
                # NUL and lone UTF-16 surrogates have no byte form to export.
                if [[ "$code" != [0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f] ]] || [ "$((16#$code))" -eq 0 ] \
                    || { [ "$((16#$code))" -ge 55296 ] && [ "$((16#$code))" -le 57343 ]; }; then
                    echo -e "${RED}✗ $key in $ENV_FILE contains a NUL character.${NC}" >&2
                    exit 1
                fi
                code=$((16#$code))
                # Encode the code point as UTF-8 through octal printf escapes,
                # which Bash 3.2 supports where `\u` does not.
                if [ "$code" -lt 128 ]; then
                    printf -v char "\\$(printf '%03o' "$code")"
                elif [ "$code" -lt 2048 ]; then
                    printf -v char "\\$(printf '%03o' $((192 | code >> 6)))\\$(printf '%03o' $((128 | code & 63)))"
                else
                    printf -v char "\\$(printf '%03o' $((224 | code >> 12)))\\$(printf '%03o' $((128 | (code >> 6) & 63)))\\$(printf '%03o' $((128 | code & 63)))"
                fi
                _DOTENV_PATH+="$char"
                ;;
            *)
                echo -e "${RED}✗ docker compose rendered $key with an escape this script cannot read: \\$char${NC}" >&2
                exit 1
                ;;
        esac
    done
    _DOTENV_PATH+="$rest"
}

if [ "$CMD" = "down" ]; then
    # Stop the project's bundled service even if its opt-in env file is gone.
    compose_postgres=1
else
    compose_postgres="$(compose_postgres_mode "$ENV_FILE" docker compose)"
fi
if [ "$compose_postgres" = "1" ]; then
    COMPOSE_CMD+=(-f "$DOCKER_DIR/docker-compose.postgres.yaml")
fi

resolve_runtime_path() {
    local key="$1"
    local value="${!1:-}"

    # A dotenv entry spells out its key, so a file that never names the key
    # cannot set it, and the common case needs no Compose call.
    if [ -z "$value" ] && [ -f "$ENV_FILE" ] && grep -qF -- "$key" "$ENV_FILE"; then
        compose_dotenv_path "$key"
        value="$_DOTENV_PATH"
    fi
    value="${value:-$2}"
    if command -v cygpath >/dev/null 2>&1; then
        value="$(cygpath -au -- "$value")"
    elif [[ "$value" != /* ]]; then
        value="$REPO_ROOT/$value"
    fi
    export "$key=$value"
}

resolve_runtime_path DEER_FLOW_HOME "$REPO_ROOT/backend/.deer-flow"
echo -e "${BLUE}DEER_FLOW_HOME=$DEER_FLOW_HOME${NC}"
export DEER_FLOW_REPO_ROOT="$REPO_ROOT" # Skills host path in DooD.
resolve_runtime_path DEER_FLOW_CONFIG_PATH "$REPO_ROOT/config.yaml"
resolve_runtime_path DEER_FLOW_EXTENSIONS_CONFIG_PATH "$REPO_ROOT/extensions_config.json"

if [ "$CMD" = "down" ]; then
    # Compose needs the resolved paths to parse the project even if those
    # mounts are unavailable. The placeholders are only for interpolation.
    export BETTER_AUTH_SECRET="${BETTER_AUTH_SECRET:-placeholder}"
    export DEER_FLOW_INTERNAL_AUTH_TOKEN="${DEER_FLOW_INTERNAL_AUTH_TOKEN:-placeholder}"
    export DEER_FLOW_POSTGRES_PASSWORD=placeholder
    "${COMPOSE_CMD[@]}" down
    exit 0
fi

# ── DEER_FLOW_HOME ────────────────────────────────────────────────────────────

# Fork: this script used to ignore a DEER_FLOW_HOME line in the env file, so an
# update can move an install that has one to a data folder without its
# conversations. Say so, because the result looks like data loss.
default_database="$REPO_ROOT/backend/.deer-flow/data/deerflow.db"
if [ -f "$default_database" ] && [ ! -f "$DEER_FLOW_HOME/data/deerflow.db" ]; then
    printf '%b⚠ DEER_FLOW_HOME (from the shell or %s) points to a folder without a database:%b\n' "$YELLOW" "$ENV_FILE" "$NC"
    printf '    %s\n' "$DEER_FLOW_HOME"
    echo "  With the default SQLite database, your conversations are still in $REPO_ROOT/backend/.deer-flow and DeerFlow will not show them."
    echo "  To use them, run 'make down', remove the DEER_FLOW_HOME setting and run 'make up' again."
fi

mkdir -p "$DEER_FLOW_HOME"

# ── DEER_FLOW_HOME writability preflight ─────────────────────────────────────

# `make docker-start` bind-mounts the host `backend/` directory into the gateway
# container, whose process runs as root, so state it creates under
# backend/.deer-flow ends up owned by root on the host. A later `make up` runs
# this script as the invoking user and only fails deep into the run with a bare
# "Permission denied" while persisting generated secrets. Detect it up front and
# print the exact recovery command instead.
fail_home_permission() {
    echo -e "${RED}✗ $1 is not $2 by '$(id -un)'.${NC}" >&2
    echo -e "${RED}  This usually happens when the dev stack (make docker-start) created it as root.${NC}" >&2
    echo -e "${YELLOW}  Recover with: sudo chown -R $(id -u):$(id -g) '$DEER_FLOW_HOME'${NC}" >&2
    exit 1
}

if [ ! -w "$DEER_FLOW_HOME" ]; then
    fail_home_permission "$DEER_FLOW_HOME" writable
fi

# ── config.yaml ───────────────────────────────────────────────────────────────

if [ ! -f "$DEER_FLOW_CONFIG_PATH" ]; then
    # Try to seed from repo (config.example.yaml is the canonical template)
    if [ -f "$REPO_ROOT/config.example.yaml" ]; then
        cp "$REPO_ROOT/config.example.yaml" "$DEER_FLOW_CONFIG_PATH"
        echo -e "${GREEN}✓ Seeded config.example.yaml → $DEER_FLOW_CONFIG_PATH${NC}"
        echo -e "${YELLOW}⚠ config.yaml was seeded from the example template.${NC}"
        echo "  Run 'make setup' to generate a minimal config, or edit $DEER_FLOW_CONFIG_PATH manually before use."
    else
        echo -e "${RED}✗ No config.yaml found.${NC}"
        echo "  Run 'make setup' from the repo root (recommended),"
        echo "  or 'make config' for the full template, then set the required model API keys."
        exit 1
    fi
else
    echo -e "${GREEN}✓ config.yaml: $DEER_FLOW_CONFIG_PATH${NC}"
fi

# ── extensions_config.json ───────────────────────────────────────────────────

if [ ! -f "$DEER_FLOW_EXTENSIONS_CONFIG_PATH" ]; then
    if [ -f "$REPO_ROOT/extensions_config.json" ]; then
        cp "$REPO_ROOT/extensions_config.json" "$DEER_FLOW_EXTENSIONS_CONFIG_PATH"
        echo -e "${GREEN}✓ Seeded extensions_config.json → $DEER_FLOW_EXTENSIONS_CONFIG_PATH${NC}"
    else
        # Create a minimal empty config so the gateway doesn't fail on startup
        echo '{"mcpServers":{},"skills":{}}' > "$DEER_FLOW_EXTENSIONS_CONFIG_PATH"
        echo -e "${YELLOW}⚠ extensions_config.json not found, created empty config at $DEER_FLOW_EXTENSIONS_CONFIG_PATH${NC}"
    fi
else
    echo -e "${GREEN}✓ extensions_config.json: $DEER_FLOW_EXTENSIONS_CONFIG_PATH${NC}"
fi

# ── config.yaml upgrade ──────────────────────────────────────────────────────
# Same step scripts/serve.sh runs on every local launch: after a `git pull`,
# merge what the update added to config.example.yaml (new sections, bundled
# plugins such as Script workflows) into config.yaml before the gateway mounts
# it. Best-effort: a host with neither backend/.venv nor PyYAML keeps its
# config and is told how to upgrade it by hand.
if [ "$CMD" != "build" ]; then
    if ! bash "$REPO_ROOT/scripts/config-upgrade.sh"; then
        echo -e "${YELLOW}⚠ config.yaml was not upgraded; run 'make config-upgrade' (needs PyYAML or 'make install').${NC}"
    fi
fi


# Compose interpolates ${BETTER_AUTH_SECRET} and ${DEER_FLOW_INTERNAL_AUTH_TOKEN}
# from the shell environment first and --env-file second. A secret the operator
# wrote to $ENV_FILE therefore only reaches the stack while this script does not
# export a competing value: generating or reloading one here would silently
# replace it. Leave a dotenv-provided secret unexported so compose parses it
# from $ENV_FILE itself, and only fall back to the persisted/generated one
# when neither the shell nor $ENV_FILE provides it.
#
# "Provided" has to mean what Compose will see, not what a KEY=VALUE grep
# finds: Compose also accepts `KEY: VALUE` lines and interpolates `${VAR}`
# inside values, so `TOKEN: abc` is set and `TOKEN=${UNSET}` is empty. Ask
# Compose itself: render a stub project whose only environment entry is
# `${KEY}`, with the same --env-file and project directory as the real
# command, and read the interpolated value back. This works on every Compose
# v2 (unlike `config --environment`, which needs 2.28), needs no daemon, and
# cannot fail on the real compose file before the secrets are decided. An
# empty or unset variable renders as `""`.
compose_interpolated_value() {
    local key="$1"
    local rendered=""
    if ! rendered="$(printf 'services:\n  probe:\n    image: scratch\n    environment:\n      DEER_FLOW_PROBE_VALUE: ${%s}\n' "$key" \
        | docker compose "${COMPOSE_ENV_FILE_ARGS[@]}" --project-directory "$DOCKER_DIR" -f - config 2>&1)"; then
        echo -e "${RED}✗ docker compose could not resolve $key from the environment and $ENV_FILE:${NC}" >&2
        printf '%s\n' "$rendered" >&2
        exit 1
    fi
    printf '%s\n' "$rendered" | sed -n 's/^[[:space:]]*DEER_FLOW_PROBE_VALUE: //p' | head -n 1
}

dotenv_provides_secret() {
    local value=""
    # The probe runs in a subshell, so its exit 1 must be re-raised here.
    value="$(compose_interpolated_value "$1")" || exit 1
    [ -n "$value" ] && [ "$value" != '""' ]
}

# ── Persisted secrets ────────────────────────────────────────────────────────
# Each secret resolves from the shell, then $ENV_FILE (left for Compose to
# read), then its file under $DEER_FLOW_HOME, then a newly generated value. A
# new value is written under umask 077 and noclobber: the file is never
# readable by others, and noclobber turns the redirection into an exclusive
# (O_EXCL) create, so when a concurrent run wins, its value is read back
# instead of ours. A writable directory can still hold a root-owned,
# unreadable file; persisted secrets are only read, so read-only files and
# overrides are valid.

# Print a new random secret: `hex` or `urlsafe` (32 bytes), or `fernet`
# (urlsafe base64 of 32 random bytes, the Fernet key format).
generate_secret() {
    local code python_bin
    case "$1" in
        hex) code='import secrets; print(secrets.token_hex(32))' ;;
        urlsafe) code='import secrets; print(secrets.token_urlsafe(32))' ;;
        fernet) code='import base64, os; print(base64.urlsafe_b64encode(os.urandom(32)).decode())' ;;
    esac
    python_bin="$(pick_detector_python || true)"
    if [ -n "$python_bin" ] && "$python_bin" -c "$code" 2>/dev/null; then
        return 0
    fi
    command -v openssl > /dev/null 2>&1 || return 1
    case "$1" in
        fernet) openssl rand -base64 32 | tr '+/' '-_' ;;
        *) openssl rand -hex 32 ;;
    esac
}

# resolve_secret NAME FILE FORMAT [NOTE]: resolve and export NAME as above.
resolve_secret() {
    local name="$1" file="$2" format="$3" note="${4:-}"
    local generated="" value=""

    if [ -n "${!name}" ]; then
        return 0
    fi
    if dotenv_provides_secret "$name"; then
        echo -e "${GREEN}✓ $name loaded from $ENV_FILE${NC}"
        return 0
    fi
    if [ ! -f "$file" ]; then
        if ! generated="$(generate_secret "$format")"; then
            echo -e "${RED}✗ Cannot generate $name: python3, python, and openssl are all unavailable.${NC}" >&2
            echo -e "${RED}  Set $name manually before running make up.${NC}" >&2
            exit 1
        fi
        if ! ( umask 077; set -o noclobber; printf '%s\n' "$generated" > "$file" ) 2>/dev/null; then
            generated=""
        fi
    fi
    if [ -n "$generated" ]; then
        export "$name=$generated"
        echo -e "${GREEN}✓ $name generated → $file$note${NC}"
        return 0
    fi
    if [ ! -r "$file" ]; then
        fail_home_permission "$file" readable
    fi
    value="$(cat "$file")"
    if [ -z "$value" ]; then
        # An empty file (a write that failed after the file was created, or a
        # truncated copy) must stop the deploy, not start it with no secret.
        echo -e "${RED}✗ $file is empty, so $name has no value.${NC}" >&2
        echo -e "${RED}  Remove the file to let deploy.sh generate a new one, or write the value into it.${NC}" >&2
        exit 1
    fi
    export "$name=$value"
    echo -e "${GREEN}✓ $name loaded from $file${NC}"
}

# Required by Next.js in production. Persisted so auth sessions survive
# container restarts.
resolve_secret BETTER_AUTH_SECRET "$DEER_FLOW_HOME/.better-auth-secret" hex

# Shared by all Gateway workers so channel workers can call internal Gateway
# APIs even when the request is handled by a different Uvicorn worker.
resolve_secret DEER_FLOW_INTERNAL_AUTH_TOKEN "$DEER_FLOW_HOME/.internal-auth-token" urlsafe

# At-rest Fernet key the Gateway encrypts stored credentials with. Losing it
# makes those credentials unreadable, so back the file up. It is persisted
# under the name the Gateway itself generates in its runtime home (the
# $DEER_FLOW_HOME bind mount), so a key either side created first is the one
# both keep.
resolve_secret DEER_FLOW_CREDENTIALS_KEY "$DEER_FLOW_HOME/.credentials_key" fernet " (back it up)"

# ── Auth mode (fork: passwordless by default on the home-lab Docker path) ────

apply_default_auth_mode
if [ "$DEER_FLOW_AUTH_DISABLED" = "1" ]; then
    echo -e "${YELLOW}⚠ DEER_FLOW_AUTH_DISABLED=1 — the stack is passwordless (every request runs as the built-in 'default' admin).${NC}"
    echo "  This is the fork's home-lab default and is self-disabling when DEER_FLOW_ENV/ENVIRONMENT=production."
    echo "  Set DEER_FLOW_AUTH_DISABLED=0 in .env to require email/password login."
else
    echo -e "${GREEN}✓ Authentication enabled (DEER_FLOW_AUTH_DISABLED=$DEER_FLOW_AUTH_DISABLED)${NC}"
fi

# ── Pick a runnable Python (used by the detectors below) ─────────────────────

_detect_python="$(pick_detector_python || true)"

# ── UV_EXTRAS auto-detection ─────────────────────────────────────────────────
# The production Dockerfile accepts UV_EXTRAS as a single build-arg token and
# adds the --extra prefix itself. Convert the detector's uv flag string
# ("--extra postgres --extra discord") to a comma-joined name token.

if [ "$CMD" = "start-nightly" ]; then
    if [ -z "$_detect_python" ]; then
        echo "Python 3 is required to check the nightly image's optional dependencies." >&2
        exit 1
    fi
    _extras_detector="$REPO_ROOT/scripts/detect_uv_extras.py"
    # Check config-derived extras even when UV_EXTRAS overrides build detection.
    _nightly_extras="$(UV_EXTRAS="" "$_detect_python" "$_extras_detector")"
    if [ -n "$UV_EXTRAS" ]; then
        _nightly_extras+=" $("$_detect_python" "$_extras_detector")"
    fi
    # The detector emits validated names as space-separated --extra flags.
    # shellcheck disable=SC2086
    for _extra in $_nightly_extras; do
        # Keep this list in sync with nightly.yaml and the Dockerfile's base extras.
        case "$_extra" in
            --extra|postgres|opensandbox|redis) ;;
            *)
                echo "The nightly Gateway image does not include the '$_extra' extra. Run make up to build with the required extras." >&2
                exit 1
                ;;
        esac
    done
elif [ -z "$UV_EXTRAS" ] && [ -n "$_detect_python" ]; then
    _uv_extras_flags="$("$_detect_python" "$REPO_ROOT/scripts/detect_uv_extras.py" 2>/dev/null || true)"
    _uv_extras=""
    set -- $_uv_extras_flags
    while [ "$#" -gt 0 ]; do
        if [ "$1" = "--extra" ] && [ "$#" -gt 1 ]; then
            if [ -z "$_uv_extras" ]; then
                _uv_extras="$2"
            else
                _uv_extras="$_uv_extras,$2"
            fi
            shift 2
        else
            shift
        fi
    done
    if [ -n "$_uv_extras" ]; then
        export UV_EXTRAS="$_uv_extras"
        echo -e "${GREEN}✓ Auto-detected UV_EXTRAS=${UV_EXTRAS} from config.yaml${NC}"
    fi
fi

# ── detect_sandbox_mode ───────────────────────────────────────────────────────

detect_sandbox_mode() {
    bash "$REPO_ROOT/scripts/sandbox-mode.sh" "$DEER_FLOW_CONFIG_PATH"
}

# ── build ────────────────────────────────────────────────────────────────────
# Build produces mode-agnostic images. No --gateway or sandbox detection needed.

if [ "$CMD" = "build" ]; then
    echo "=========================================="
    echo "  DeerFlow — Building Images"
    echo "=========================================="
    echo ""

    "${COMPOSE_CMD[@]}" build

    echo ""
    echo "=========================================="
    echo "  ✓ Images built successfully"
    echo "=========================================="
    echo ""
    echo "  Next: deploy.sh start"
    echo ""
    exit 0
fi

# ── Ollama auto-populate ──────────────────────────────────────────────────────
# Reconcile config.yaml's managed models block with the host's installed Ollama
# models before the containers mount config.yaml (mounted read-only into the
# gateway). Runs on the HOST and writes base_url http://host.docker.internal:11434
# via --container, since inside the container `localhost` is the container
# itself, not the Docker host where a host-run Ollama listens (host.docker.internal
# is mapped via extra_hosts in docker-compose.yaml). Best-effort: unreachable
# daemon = no-op. Skipped for `build` (image-only) and `down`.
if [ -n "$_detect_python" ]; then
    "$_detect_python" "$REPO_ROOT/scripts/sync-ollama-models.py" --config "$DEER_FLOW_CONFIG_PATH" --container --verbose || true
fi

# ── API-key model auto-config ─────────────────────────────────────────────────
# Enable the Anthropic / OpenRouter model blocks in config.yaml on the HOST
# before the containers mount it (mounted read-only into the gateway), when
# their keys are present in .env. Best-effort: missing key = no-op.
if [ -n "$_detect_python" ]; then
    "$_detect_python" "$REPO_ROOT/scripts/sync-api-key-models.py" --config "$DEER_FLOW_CONFIG_PATH" --env-file "$ENV_FILE" --verbose || true
fi

# ── Banner ────────────────────────────────────────────────────────────────────

echo "=========================================="
echo "  DeerFlow Production Deployment"
echo "=========================================="
echo ""

# ── Detect runtime configuration ────────────────────────────────────────────
# Only needed for start / up — determines whether provisioner is launched.

sandbox_mode="$(detect_sandbox_mode)"
echo -e "${BLUE}Sandbox mode: $sandbox_mode${NC}"

echo -e "${BLUE}Runtime: Gateway embedded agent runtime${NC}"

services="redis frontend gateway nginx"

if [ "$sandbox_mode" = "provisioner" ]; then
    services="$services provisioner"
fi

# ── SearXNG (web_search backend) ─────────────────────────────────────────────
# Reuse an existing SearXNG instance on this machine when containers can reach
# it; otherwise start the bundled service. See scripts/detect_searxng.py.

searxng_resolution="bundled"
if [ -n "$_detect_python" ]; then
    _searxng_args=(--context docker --config "$DEER_FLOW_CONFIG_PATH")
    [ -f "$ENV_FILE" ] && _searxng_args+=(--env-file "$ENV_FILE")
    searxng_resolution="$("$_detect_python" "$REPO_ROOT/scripts/detect_searxng.py" "${_searxng_args[@]}" || echo bundled)"
elif ! grep -E 'deerflow\.community\.searxng' "$DEER_FLOW_CONFIG_PATH" 2>/dev/null | grep -qv '^[[:space:]]*#'; then
    # No Python available for detection: fall back to the config grep only.
    searxng_resolution="skip"
fi

case "$searxng_resolution" in
    skip)
        echo -e "${BLUE}SearXNG: config.yaml does not use the SearXNG web_search provider — bundled service not started${NC}"
        ;;
    external\ *)
        export DEER_FLOW_SEARXNG_BASE_URL="${searxng_resolution#external }"
        echo -e "${GREEN}✓ SearXNG: using existing instance at $DEER_FLOW_SEARXNG_BASE_URL${NC}"
        ;;
    *)
        # Pin the in-network URL so a stale .env value cannot contradict the decision.
        export DEER_FLOW_SEARXNG_BASE_URL="http://searxng:8080"
        services="$services searxng"
        echo -e "${BLUE}SearXNG: no existing instance found — starting the bundled service${NC}"
        ;;
esac

# ── ComfyUI (local image/video generation) ───────────────────────────────────
# Reuse first, provision second. An instance already running on this host is
# found and exported so the stack never points at a second one; otherwise the
# bundled container is started AFTER the stack is up (it is not a service of
# this compose project — `up --remove-orphans` would delete a container it does
# not know about) and attached to the stack network, which is what makes
# `http://deer-flow-comfyui:8188` resolve from inside the gateway.
# detect_comfyui.py answers `bundled hold` when this machine cannot run it.
comfyui_resolution="skip"
comfyui_start=false
if [ -n "$_detect_python" ]; then
    _comfyui_args=(--context docker --config "$DEER_FLOW_CONFIG_PATH")
    [ -f "$ENV_FILE" ] && _comfyui_args+=(--env-file "$ENV_FILE")
    comfyui_resolution="$("$_detect_python" "$REPO_ROOT/scripts/detect_comfyui.py" "${_comfyui_args[@]}" || echo "bundled hold")"
fi

case "$comfyui_resolution" in
    external\ *)
        export DEER_FLOW_COMFYUI_BASE_URL="${comfyui_resolution#external }"
        echo -e "${GREEN}✓ ComfyUI: using existing instance at $DEER_FLOW_COMFYUI_BASE_URL${NC}"
        ;;
    "bundled start")
        comfyui_start=true
        # Exported before the gateway starts so it carries the right endpoint;
        # the name only has to resolve at chat time, not at boot.
        export DEER_FLOW_COMFYUI_BASE_URL="http://deer-flow-comfyui:8188"
        echo -e "${BLUE}ComfyUI: no existing instance found — starting the bundled container${NC}"
        ;;
    "bundled hold")
        echo -e "${BLUE}ComfyUI: nothing answered on :8188 and none was started (reason above, if any) — run 'make comfy-up' to start one; local image/video generation stays unavailable until then${NC}"
        ;;
esac

# ── DEER_FLOW_DOCKER_SOCKET (aio / pure-DooD mode only) ──────────────────────
# Only aio mode (AioSandboxProvider without provisioner_url) needs the host
# Docker socket. It is mounted via the opt-in docker-compose.dood.yaml overlay,
# appended here, so the default (local) and provisioner modes never expose the
# host daemon. Mounting the socket = root-equivalent host control; see SECURITY.md.

if [ "$sandbox_mode" = "aio" ]; then
    docker_socket="$(read_dotenv_value DEER_FLOW_DOCKER_SOCKET)"
    docker_socket="${docker_socket:-/var/run/docker.sock}"
    if [ ! -S "$docker_socket" ]; then
        # On Windows (Git Bash / MSYS), Docker Desktop mounts the default
        # /var/run/docker.sock into containers even though no host socket file exists.
        if [ "$docker_socket" = "/var/run/docker.sock" ] && [[ "$(uname -s)" =~ ^(MINGW|MSYS|CYGWIN) ]] && docker info >/dev/null 2>&1; then
            :
        else
            echo -e "${RED}⚠ Docker socket not found at $docker_socket${NC}"
            echo "  AioSandboxProvider (DooD) will not work."
            exit 1
        fi
    fi
    # On Windows (Git Bash / MSYS), exporting /var/run/docker.sock causes MSYS to
    # convert it to C:\Program Files\Git\var\run\docker.sock when invoking native
    # docker compose, triggering mkdir errors. Unsetting the default allows Compose
    # to evaluate its own default literal fallback (${DEER_FLOW_DOCKER_SOCKET:-/var/run/docker.sock}).
    if [[ "$(uname -s)" =~ ^(MINGW|MSYS|CYGWIN) ]] && [ "$DEER_FLOW_DOCKER_SOCKET" = "/var/run/docker.sock" ]; then
        unset DEER_FLOW_DOCKER_SOCKET
    fi
    echo -e "${GREEN}✓ Docker socket: $docker_socket${NC}"
    echo -e "${YELLOW}  Mounting host Docker socket into gateway (DooD = host root-equivalent). See SECURITY.md.${NC}"
    COMPOSE_CMD+=(-f "$DOCKER_DIR/docker-compose.dood.yaml")
fi

# ── CAD sandbox image (fork, FORK.md §58) ────────────────────────────────────
# The host daemon creates the per-thread containers, so when config.yaml selects
# the local-only CAD tag it must exist there before the Gateway starts. ensure
# does nothing for any other config, tags the stock image as the CAD image until
# a background build finishes, and never stops the deploy. --docker: the Gateway
# runs in a Linux container here, so its provider uses Docker even on a Mac with
# Apple Container installed.
if [ "$sandbox_mode" = "aio" ]; then
    if ! bash "$REPO_ROOT/scripts/sandbox_cad_image.sh" ensure --config "$DEER_FLOW_CONFIG_PATH" --docker; then
        echo -e "${YELLOW}⚠ No image carries the CAD sandbox tag yet, so sandboxes cannot start until one does (make sandbox-cad-image).${NC}"
    fi
fi

# Resolve the summary values before starting, so a dotenv problem stops the
# deploy up front instead of failing it after the stack is already running.
RESOLVED_PORT="$(read_dotenv_value PORT)"
RESOLVED_PORT="${RESOLVED_PORT:-2026}"
RESOLVED_BIND_HOST="$(read_dotenv_value BIND_HOST)"
RESOLVED_BIND_HOST="${RESOLVED_BIND_HOST:-127.0.0.1}"

# ── Tailnet reachability (fork) ──────────────────────────────────────────────
# Publish nginx on this host's Tailscale CGNAT address IN ADDITION to whatever
# BIND_HOST already publishes, and merge the tailnet origins into every
# allowlist that could reject a browser on another tailnet device. A no-op
# without Tailscale (or with DEER_FLOW_TAILSCALE_PUBLISH=0), so the documented
# loopback-only default is unchanged for everyone else.
DEER_FLOW_TAILNET_PORT="$RESOLVED_PORT"
tailscale_detect "$RESOLVED_PORT"
tailscale_merge_origins
if tailscale_should_publish; then
    COMPOSE_CMD+=(-f "$DOCKER_DIR/docker-compose.tailscale.yaml")
    echo -e "${GREEN}✓ Tailscale detected — also publishing on ${DEER_FLOW_TAILNET_IPV4}:${RESOLVED_PORT} (tailnet only, not the LAN).${NC}"
    tailscale_nonlocal_bind_warning
fi

# ── Loopback co-bind (fork) ──────────────────────────────────────────────────
# See should_cobind_loopback in docker_launch_lib.sh. When BIND_HOST is a single external
# interface (e.g. a Tailscale IP), also publish the entry port on 127.0.0.1 so
# the host's own http://localhost keeps working. Loopback is host-only, so this
# never widens the external surface.
LOOPBACK_COBIND=0
if [ "$(should_cobind_loopback)" = "yes" ]; then
    COMPOSE_CMD+=(-f "$DOCKER_DIR/docker-compose.loopback.yaml")
    LOOPBACK_COBIND=1
    echo -e "${GREEN}✓ Co-binding 127.0.0.1 so http://localhost stays reachable on this host (BIND_HOST=$RESOLVED_BIND_HOST).${NC}"
fi

echo ""

# ── Start / Up ───────────────────────────────────────────────────────────────

report_startup_failure() {
    local log_services=(gateway)
    if [ "$compose_postgres" = "1" ]; then
        log_services+=(postgres)
    fi

    echo -e "${RED}✗ DeerFlow services failed to become ready.${NC}" >&2
    echo '  If Docker Compose reports "unknown flag: --wait", upgrade to a version that' >&2
    echo '  supports `docker compose up --wait`.' >&2
    echo '  If it reports "env_file.0 must be a string", upgrade to Docker Compose 2.24+.' >&2
    echo "  Container status:" >&2
    "${COMPOSE_CMD[@]}" ps >&2 || true
    echo "" >&2
    echo "  Recent service logs (${log_services[*]}):" >&2
    "${COMPOSE_CMD[@]}" logs --no-color --tail 100 "${log_services[@]}" >&2 || true
}

export_mounted_config_ids "$DOCKER_DIR"

if [ "$CMD" = "start-nightly" ]; then
    # Fork: this swaps the fork's own build for upstream's, on the same data.
    echo -e "${YELLOW}⚠ The nightly images are upstream DeerFlow's: none of this fork's features are in them,${NC}"
    echo -e "${YELLOW}  and their Gateway refuses to start on a database this fork has already migrated.${NC}"
    echo -e "${YELLOW}  'make up' goes back to this checkout's own build.${NC}"
    echo "Pulling nightly images and starting containers..."
    echo ""
    # shellcheck disable=SC2086
    if ! "${COMPOSE_CMD[@]}" up --no-build --pull always -d --remove-orphans --wait --wait-timeout 180 $services; then
        report_startup_failure
        exit 1
    fi
elif [ "$CMD" = "start" ]; then
    echo "Starting containers (no rebuild)..."
    echo ""
    # shellcheck disable=SC2086
    if ! "${COMPOSE_CMD[@]}" up -d --remove-orphans --wait --wait-timeout 180 $services; then
        report_startup_failure
        exit 1
    fi
else
    # Default: build + start
    echo "Building images and starting containers..."
    echo ""
    # shellcheck disable=SC2086
    if ! "${COMPOSE_CMD[@]}" up --build -d --remove-orphans --wait --wait-timeout 180 $services; then
        report_startup_failure
        exit 1
    fi
fi

# ── SolidCraft editor (the Designs page's Edit tab, FORK.md §64) ─────────────
# Only where designs are built: a config that runs the CAD sandbox image. After
# the stack and outside its service list, so DeerFlow neither waits for the
# editor's first download nor fails with it.
if bash "$REPO_ROOT/scripts/sandbox_cad_image.sh" configured "$DEER_FLOW_CONFIG_PATH"; then
    echo "Starting the SolidCraft editor (the Designs page's Edit tab)..."
    "${COMPOSE_CMD[@]}" up -d solidcraft \
        || echo -e "${YELLOW}⚠ Could not start the SolidCraft editor — the Designs page works without its Edit tab. The next start tries again.${NC}" >&2
fi

# ── ComfyUI: start and attach once the stack network exists ──────────────────
if [ "$comfyui_start" = true ]; then
    if bash "$REPO_ROOT/scripts/comfyui.sh" up; then
        bash "$REPO_ROOT/scripts/comfyui.sh" attach deer-flow_deer-flow || true
    else
        echo -e "${YELLOW}⚠ Could not start the bundled ComfyUI container — local image/video generation will fail until one is reachable (try 'make comfy-up').${NC}" >&2
    fi
fi

echo ""
echo "=========================================="
echo "  DeerFlow is running!"
echo "=========================================="
echo ""
echo "  🌐 Application: http://localhost:${RESOLVED_PORT}"
echo "  📡 API Gateway: http://localhost:${RESOLVED_PORT}/api/*"
echo "  🤖 Runtime:     Gateway embedded"
echo "  API:            /api/langgraph/* → Gateway"
# Print every URL that actually listens, not just localhost.
tailscale_print_urls "$RESOLVED_PORT"
echo ""
if [ "$RESOLVED_BIND_HOST" = "127.0.0.1" ] || [ "$RESOLVED_BIND_HOST" = "::1" ] || [ "$RESOLVED_BIND_HOST" = "localhost" ]; then
    echo "  🔒 Bound to ${RESOLVED_BIND_HOST} — reachable from this machine only."
    echo "     To expose it, set BIND_HOST in the selected dotenv file, put TLS/auth in front, and"
    echo "     create the admin account before the host becomes reachable."
else
    echo "  ⚠️  Bound to ${RESOLVED_BIND_HOST} — reachable from the network."
    echo "     Open http://localhost:${RESOLVED_PORT} and complete first-run"
    echo "     setup now, before anyone else reaches this host."
    if [ "${LOOPBACK_COBIND:-0}" = "1" ]; then
        echo "     Also co-bound 127.0.0.1, so http://localhost:${RESOLVED_PORT} works on this host too"
        echo "     (single specific interface would otherwise refuse localhost)."
    fi
fi
echo ""

# ── Fork: effective exposure summary ─────────────────────────────────────────
# The bind line above reports one setting. Who can actually reach this instance,
# and as whom, is decided by BIND_HOST *together with* DEER_FLOW_AUTH_DISABLED,
# DEER_FLOW_ENV, multi-user mode, and the sandbox choice. scripts/exposure.py
# computes the combination; `make doctor` prints the same assessment. Diagnosis
# only — it changes nothing and never fails the launch.
if [ -n "$_detect_python" ]; then
    "$_detect_python" "$REPO_ROOT/scripts/exposure.py" --surface docker --project-root "$REPO_ROOT" --env-file "$ENV_FILE" 2>/dev/null || true
    echo ""
fi
echo "  Manage:"
echo "    make down — stop and remove containers"
echo "    Follow production logs"
if [ -n "$ENV_FILE_SELECTOR" ]; then
    printf '      DEER_FLOW_COMPOSE_ENV_FILE=%q make prod-logs\n' "$ENV_FILE_SELECTOR"
else
    echo "      make prod-logs"
fi
echo ""
echo "  Tip: config-only changes (e.g. BIND_HOST / PORT in .env) don't need a"
echo "       rebuild — apply them with 'deploy.sh start' (make up-start) instead"
echo "       of the default build+start."
echo ""
