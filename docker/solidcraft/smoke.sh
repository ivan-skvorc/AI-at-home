#!/usr/bin/env bash
#
# smoke.sh — start the SolidCraft editor as `make dev` does and check what
# default.conf adds to it, then update an nginx from before the editor and check
# that it finds it (.github/workflows/solidcraft-editor.yml, FORK.md §64).
#
# Run it after changing the pinned version or default.conf: the two sub_filter
# rules edit the release's own index.html, so a release that writes those tags
# another way would start fine and never answer the Designs page.
#
# Usage: bash docker/solidcraft/smoke.sh
#   Needs Docker and a stopped DeerFlow; uses the ports 8090 and 8091.

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
URL="http://127.0.0.1:8090"
NGINX_URL="http://127.0.0.1:8091"

# The containers carry the names of the real ones, so a running DeerFlow would lose its nginx.
if docker inspect deer-flow-nginx >/dev/null 2>&1; then
    echo "DeerFlow's nginx container exists: stop DeerFlow first (make down)" >&2
    exit 1
fi

WORK="$(mktemp -d)"
finish() {
    docker logs --tail 30 deer-flow-solidcraft 2>&1 || true
    docker rm -f deer-flow-nginx >/dev/null 2>&1 || true
    rm -rf "$WORK"
    bash "$REPO_ROOT/scripts/solidcraft.sh" stop
}
trap finish EXIT

bash "$REPO_ROOT/scripts/solidcraft.sh" up

status=starting
for _ in $(seq 60); do
    status="$(docker inspect -f '{{.State.Health.Status}}' deer-flow-solidcraft)"
    [ "$status" = healthy ] && break
    sleep 1
done
[ "$status" = healthy ] || { echo "the editor container is $status, not healthy" >&2; exit 1; }

expect() {
    # expect WHAT TEXT PATTERN
    grep -Eqi -- "$3" <<<"$2" || { printf '✗ %s\n%s\n' "$1" "$2" >&2; exit 1; }
    echo "✓ $1"
}

headers="$(curl -fsSI "$URL/")"
page="$(curl -fsS "$URL/")"
version="$(sed -n 's|.*solidcraft-web:\([0-9.]*\)@.*|\1|p' "$REPO_ROOT/docker/docker-compose.yaml")"
expect "the page is sandboxed" "$headers" '^content-security-policy: sandbox allow-scripts allow-downloads;'
expect "the relay runs first" "$page" '<head><script src="\./relay\.js"></script>'
expect "the stylesheet loads in a sandboxed page" "$page" '<link rel="stylesheet" crossorigin="anonymous" href="\./loading'
expect "the relay is served" "$(curl -fsS "$URL/relay.js")" 'deerflow-solidcraft'
expect "it is version $version" "$(curl -fsS "$URL/build.json")" "\"version\": ?\"${version//./\\.}-"

wasm="$(grep -Eo 'solidcraft-web-[0-9a-f]+_bg\.wasm' <<<"$page" | head -n 1)"
expect "a page of any origin may read the program" "$(curl -fsSI "$URL/$wasm")" '^access-control-allow-origin: \*'
expect "the program is cached" "$(curl -fsSI "$URL/$wasm")" '^cache-control: .*immutable'

# ── An update ────────────────────────────────────────────────────────────────
# `git pull` replaces nginx.conf under a running container, which keeps the old
# file until it is recreated. The launchers start it as `start_nginx` does, from
# a copy of docker/ whose nginx.conf loses the editor's route first.
cp -r "$REPO_ROOT/docker" "$WORK/docker"
start_nginx() (
    # shellcheck source=scripts/docker_launch_lib.sh
    . "$REPO_ROOT/scripts/docker_launch_lib.sh"
    export_mounted_config_ids "$WORK/docker"
    # The placeholders only satisfy the other services' volume specs.
    export PORT=8091 BIND_HOST=127.0.0.1 DEER_FLOW_HOME="$WORK" DEER_FLOW_CONFIG_PATH="$WORK/c" DEER_FLOW_EXTENSIONS_CONFIG_PATH="$WORK/e" DEER_FLOW_REPO_ROOT="$WORK" BETTER_AUTH_SECRET=placeholder DEER_FLOW_INTERNAL_AUTH_TOKEN=placeholder
    docker compose -p deer-flow -f "$WORK/docker/docker-compose.yaml" up -d --no-deps nginx
)
container() { docker inspect -f '{{.Id}}' "$1"; }
build() {
    # What nginx answers for the editor's build file, once it answers at all.
    for _ in $(seq 20); do
        curl -s -m 5 -H 'Host: localhost:2026' "$NGINX_URL/solidcraft/build.json" && return 0
        sleep 1
    done
    echo "nginx does not answer"
}

sed -i.bak 's|location /solidcraft/ {|location /before-the-editor/ {|' "$WORK/docker/nginx/nginx.conf"
start_nginx
before="$(build)"
! grep -q '"version"' <<<"$before" || { echo "the older nginx already finds the editor" >&2; exit 1; }
old="$(container deer-flow-nginx)"

mv "$WORK/docker/nginx/nginx.conf.bak" "$WORK/docker/nginx/nginx.conf"
start_nginx
expect "an updated nginx finds the editor" "$(build)" "\"version\": ?\"${version//./\\.}-"
new="$(container deer-flow-nginx)"
[ "$old" != "$new" ] || { echo "nginx was not recreated" >&2; exit 1; }

start_nginx
[ "$new" = "$(container deer-flow-nginx)" ] || { echo "nginx was recreated without a change" >&2; exit 1; }
echo "✓ a start without a change keeps the container"
