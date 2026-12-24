#!/usr/bin/env bash
#
# solidcraft.sh — start or stop the SolidCraft editor for a host-run stack
# (the Designs page's Edit tab, FORK.md §64)
#
# Usage:
#   ./scripts/solidcraft.sh up      # start (default)
#   ./scripts/solidcraft.sh stop    # stop
#
# Runs the `solidcraft` service from docker/docker-compose.yaml under the same
# compose project as `make up` (deer-flow), plus the loopback port that only
# host-run nginx needs (docker/docker-compose.solidcraft.yaml). `make up` and
# `make docker-start` start the service themselves, without that port.
#
# The exported defaults below only satisfy compose interpolation of the other
# services in the file (their volume specs reject empty values); `up solidcraft`
# starts nothing but the editor and none of these values reach that container.

set -e

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CMD="${1:-up}"

export DEER_FLOW_HOME="${DEER_FLOW_HOME:-$REPO_ROOT/backend/.deer-flow}"
export DEER_FLOW_CONFIG_PATH="${DEER_FLOW_CONFIG_PATH:-$REPO_ROOT/config.yaml}"
export DEER_FLOW_EXTENSIONS_CONFIG_PATH="${DEER_FLOW_EXTENSIONS_CONFIG_PATH:-$REPO_ROOT/extensions_config.json}"
export DEER_FLOW_REPO_ROOT="${DEER_FLOW_REPO_ROOT:-$REPO_ROOT}"
export BETTER_AUTH_SECRET="${BETTER_AUTH_SECRET:-placeholder}"
export DEER_FLOW_INTERNAL_AUTH_TOKEN="${DEER_FLOW_INTERNAL_AUTH_TOKEN:-placeholder}"

COMPOSE=(docker compose -p deer-flow -f "$REPO_ROOT/docker/docker-compose.yaml" -f "$REPO_ROOT/docker/docker-compose.solidcraft.yaml")

case "$CMD" in
    up)
        exec "${COMPOSE[@]}" up -d solidcraft
        ;;
    stop)
        exec "${COMPOSE[@]}" stop solidcraft
        ;;
    *)
        echo "Usage: $0 [up|stop]" >&2
        exit 1
        ;;
esac
