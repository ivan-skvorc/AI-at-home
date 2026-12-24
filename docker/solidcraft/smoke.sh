#!/usr/bin/env bash
#
# smoke.sh — start the SolidCraft editor as `make dev` does and check what
# default.conf adds to it (.github/workflows/solidcraft-editor.yml, FORK.md §64).
#
# Run it after changing the pinned version or default.conf: the two sub_filter
# rules edit the release's own index.html, so a release that writes those tags
# another way would start fine and never answer the Designs page.
#
# Usage: bash docker/solidcraft/smoke.sh   (needs Docker; uses port 8090)

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
URL="http://127.0.0.1:8090"
trap 'docker logs --tail 30 deer-flow-solidcraft 2>&1 || true; bash "$REPO_ROOT/scripts/solidcraft.sh" stop' EXIT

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
