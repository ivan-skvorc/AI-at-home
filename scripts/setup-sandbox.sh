#!/usr/bin/env bash
# Pre-pull sandbox container image for DeerFlow, the one the config file the
# Gateway loads names. The CAD image, which is built locally rather than
# pulled, goes to scripts/sandbox_cad_image.sh ensure.

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

# The Gateway reads .env before it resolves its config file, so a
# DEER_FLOW_CONFIG_PATH or DEER_FLOW_PROJECT_ROOT set there decides which file
# it loads. Read .env as data, the way serve.sh does (dotenv_exports.py never
# runs any of it), with the first Python 3 that really runs: on Git Bash a
# Microsoft Store alias is on PATH but does not.
if [ -f "$REPO_ROOT/.env" ]; then
    for _python in python3 python py; do
        if command -v "$_python" >/dev/null 2>&1 \
            && "$_python" -c 'import sys; raise SystemExit(0 if sys.version_info.major >= 3 else 1)' >/dev/null 2>&1; then
            if _exports="$("$_python" "$SCRIPT_DIR/dotenv_exports.py" "$REPO_ROOT/.env")"; then
                eval "$_exports"
            else
                echo "⚠ Cannot read .env; using the config file the environment names." >&2
            fi
            break
        fi
    done
    unset _python _exports
fi
# The preflight's lookups: the Gateway's config file (resolve_gateway_config)
# and the network mode in its sandbox: section.
# shellcheck source=scripts/sandbox-preflight.sh
. "$SCRIPT_DIR/sandbox-preflight.sh"

echo "=========================================="
echo "  Pre-pulling Sandbox Container Image"
echo "=========================================="
echo ""

# The image of the config the Gateway loads; a commented-out section names none.
# sandbox-image.sh reads it (BOM, CRLF, quotes, a value on the next line) the
# way docker.sh init does, and fails on a value it cannot resolve.
CONFIG="$(resolve_gateway_config)"
IMAGE=""
CONFIGURED=1
if [ -n "$CONFIG" ] && [ -f "$CONFIG" ]; then
    if ! IMAGE="$(bash "$SCRIPT_DIR/sandbox-image.sh" "$CONFIG")"; then
        echo "✗ Could not resolve sandbox.image from $CONFIG; refusing to fall back to the default image." >&2
        exit 1
    fi
fi

if [ -z "$IMAGE" ]; then
    # NOTE: not ":latest". The mirror's `:latest` tag is frozen on an old
    # pre-1.9.3 digest that lacks the /v1/bash/* routes required-secrets
    # skills need (see #3921/#3922) — pulling it here would defeat the whole
    # point of this pre-pull helper. Keep this pinned to a version >= 1.9.3.
    IMAGE="enterprise-public-cn-beijing.cr.volces.com/vefaas-public/all-in-one-sandbox:1.11.0"
    CONFIGURED=0
    echo "Using default image: $IMAGE"
else
    echo "Using configured image: $IMAGE"
fi

echo ""

# The CAD image is built on this host, never pulled (FORK.md §58): hand it to
# the script that builds it and keeps it current. The config goes along, so its
# Apple Container check reads the network mode: on a Mac, a restricted mode
# runs the sandboxes on Docker, where the tag is needed and works.
if [ "$IMAGE" = "$CAD_SANDBOX_IMAGE" ]; then
    echo "The CAD sandbox image is built locally, not pulled."
    warn_if_sandbox_network_unreadable "$CONFIG"
    bash "$SCRIPT_DIR/sandbox_cad_image.sh" ensure --config "$CONFIG"
    exit $?
fi

APPLE_PULL_SUCCEEDED=0
if command -v container >/dev/null 2>&1 && [ "$(uname)" = "Darwin" ]; then
    echo "Detected Apple Container on macOS, pulling image..."
    if container image pull -- "$IMAGE"; then
        APPLE_PULL_SUCCEEDED=1
        echo "✓ Sandbox image pulled successfully using Apple Container"
    else
        echo "⚠ Apple Container pull failed, will try Docker"
    fi
fi

if command -v docker >/dev/null 2>&1; then
    echo "Pulling image using Docker..."
    if docker pull -- "$IMAGE"; then
        echo ""
        echo "✓ Sandbox image pulled successfully"
    else
        echo ""
        echo "⚠ Failed to pull sandbox image (this is OK for local sandbox mode)"
    fi
elif [ "$APPLE_PULL_SUCCEEDED" -eq 0 ]; then
    echo "✗ Neither Docker nor Apple Container is available"
    echo "  Please install Docker: https://docs.docker.com/get-docker/"
    exit 1
fi

if [ "$CONFIGURED" -eq 0 ]; then
    echo ""
    echo "⚠ NOTE: pulling this image does not make the sandbox use it."
    echo "  config.yaml has no uncommented 'sandbox.image', so AioSandboxProvider"
    echo "  falls back to its own built-in default at runtime, which is still"
    echo "  pinned to ':latest' (frozen on an old pre-1.9.3 digest — see #3921)."
    echo "  To actually run on $IMAGE, add it explicitly:"
    echo ""
    echo "    sandbox:"
    echo "      image: $IMAGE"
fi
