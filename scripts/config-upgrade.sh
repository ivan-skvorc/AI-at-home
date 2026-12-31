#!/usr/bin/env bash
#
# config-upgrade.sh - Upgrade config.yaml to match config.example.yaml
#
# Thin wrapper: delegates to scripts/config_upgrade.py (unit-testable) through
# scripts/backend-python.sh (the backend venv where `make install` built one,
# else the host python3 — a Docker-only host has no uv), which:
# 0. Resolves the config.yaml the Gateway loads (--print-config-path)
# 1. Refuses duplicate-keyed configs (names the key and both line numbers)
# 2. Runs version-specific migrations (value replacements, renames, etc.)
# 3. Merges missing fields from the example into the user config
# 4. Backs up config.yaml to config.yaml.bak before modifying.

set -e

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EXAMPLE="$REPO_ROOT/config.example.yaml"
# The project whose config.yaml is upgraded: this checkout, unless a launcher
# that runs against another root passes it (docker.sh passes its PROJECT_ROOT).
PROJECT_ROOT="${1:-$REPO_ROOT}"

if command -v cygpath >/dev/null 2>&1; then
    PROJECT_ROOT_WIN="$(cygpath -w "$PROJECT_ROOT")"
    EXAMPLE_WIN="$(cygpath -w "$EXAMPLE")"
    SCRIPT_WIN="$(cygpath -w "$REPO_ROOT/scripts/config_upgrade.py")"
else
    PROJECT_ROOT_WIN="$PROJECT_ROOT"
    EXAMPLE_WIN="$EXAMPLE"
    SCRIPT_WIN="$REPO_ROOT/scripts/config_upgrade.py"
fi

# Upgrade the config.yaml the Gateway loads: config_upgrade.py asks the harness
# resolver where it can import it, so with both <checkout>/config.yaml and
# backend/config.yaml present the checkout copy `make dev` reads is the one
# upgraded. Run from backend/, where the Gateway resolves a relative
# DEER_FLOW_CONFIG_PATH. Prints nothing when no config exists yet; a missing
# DEER_FLOW_CONFIG_PATH or invalid DEER_FLOW_PROJECT_ROOT stops here.
CONFIG="$(cd "$REPO_ROOT/backend" && bash "$REPO_ROOT/scripts/backend-python.sh" "$SCRIPT_WIN" --print-config-path "$PROJECT_ROOT_WIN")"
# Native Windows Python can end the path with CRLF.
CONFIG="${CONFIG//$'\r'/}"

if [ ! -f "$EXAMPLE" ]; then
    echo "✗ config.example.yaml not found at $EXAMPLE"
    exit 1
fi

if [ -z "$CONFIG" ]; then
    echo "No config.yaml found — creating from example..."
    cp "$EXAMPLE" "$PROJECT_ROOT/config.yaml"
    echo "OK config.yaml created. Please review and set your API keys."
    exit 0
fi

exec bash "$REPO_ROOT/scripts/backend-python.sh" "$SCRIPT_WIN" "$CONFIG" "$EXAMPLE_WIN"
