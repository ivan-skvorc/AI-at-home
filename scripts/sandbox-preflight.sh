#!/usr/bin/env bash
#
# sandbox-preflight.sh — verify the containerized (AIO) sandbox can start
# before launching host-run services (invoked by scripts/serve.sh).
#
# Usage:
#   ./scripts/sandbox-preflight.sh [path/to/config.yaml]
#   ./scripts/sandbox-preflight.sh --print-gateway-config
#
# Without a path it checks the config file the Gateway loads, which
# --print-gateway-config prints (resolve_gateway_config below).
#
# Behavior by sandbox mode detected from config.yaml:
#   local        — nothing to check, exit 0
#   provisioner  — pods are managed externally, exit 0 with a note
#   aio          — require a working container runtime and ensure the sandbox
#                  image is present (pulling it on first run; the CAD image is
#                  handed to scripts/sandbox_cad_image.sh ensure). Exits non-zero
#                  with actionable guidance — including how to fall back to
#                  LocalSandboxProvider — when the environment cannot run it.
#
# Sandbox containers themselves are created per conversation by
# AioSandboxProvider, which waits up to 60s for each container's health
# endpoint and raises a clear error on timeout; this preflight ensures that
# first acquisition cannot fail on a missing daemon or a cold image pull.
#
# The file is source-guarded, so tests and the other launchers source its
# config lookups (sandbox_cad_image.sh, setup-sandbox.sh).

DEFAULT_SANDBOX_IMAGE="enterprise-public-cn-beijing.cr.volces.com/vefaas-public/all-in-one-sandbox:latest"
# Built locally by scripts/sandbox_cad_image.sh, never pulled (FORK.md §58).
CAD_SANDBOX_IMAGE="deerflow-sandbox-cad:local"
SANDBOX_PREFLIGHT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# ── The config file the Gateway loads ───────────────────────────────────────
# Print it in the order of the Gateway's resolver (AppConfig.resolve_config_path):
# DEER_FLOW_CONFIG_PATH, then $DEER_FLOW_PROJECT_ROOT/config.yaml (the checkout
# when unset, as serve.sh exports it), then the legacy backend/config.yaml and
# <checkout>/config.yaml. Every check must read the file the Gateway reads:
# with both checkout copies present, the root one is the one loaded, and the
# one config-upgrade.sh migrates. Relative paths resolve from backend/, where
# the Gateway runs. A DEER_FLOW_CONFIG_PATH is printed even when it is missing,
# because the Gateway falls back to no other file. Prints nothing when no
# config exists. $1 is the checkout, this script's own by default.
#
# The one copy of the order in shell: serve.sh asks for it with
# --print-gateway-config and setup-sandbox.sh sources it. Asking
# config_upgrade.py --print-config-path instead costs a Python start;
# test_serve_preflight_config.py holds this copy to the resolver.
resolve_gateway_config() {
    local checkout="${1:-}"
    [ -n "$checkout" ] || checkout="$(cd "$SANDBOX_PREFLIGHT_DIR/.." && pwd)"
    local explicit="${DEER_FLOW_CONFIG_PATH:-}" root="${DEER_FLOW_PROJECT_ROOT:-$checkout}"
    case "$explicit" in
        "" | /* | [A-Za-z]:*) ;;
        *) explicit="$checkout/backend/$explicit" ;;
    esac
    case "$root" in
        /* | [A-Za-z]:*) ;;
        *) root="$checkout/backend/$root" ;;
    esac
    if [ -n "$explicit" ]; then
        printf '%s\n' "$explicit"
    elif [ -f "$root/config.yaml" ]; then
        printf '%s\n' "$root/config.yaml"
    elif [ -e "$checkout/backend/config.yaml" ]; then
        printf '%s\n' "$checkout/backend/config.yaml"
    elif [ -e "$checkout/config.yaml" ]; then
        printf '%s\n' "$checkout/config.yaml"
    fi
}

# ── Reading the sandbox: section ────────────────────────────────────────────
# The block-mapping walk of scripts/sandbox-mode.sh, so every launcher reads a
# config the way the Gateway's YAML loader does: a UTF-8 BOM, CRLF line endings
# (Python's write_text writes them on Windows), a comment or an anchor on a
# heading, an indented document, quoted keys, and quoted, commented or null
# scalars. A section written as a flow mapping on its heading line
# (`network: {mode: isolated}`, quoted keys and values included) is read too,
# because PyYAML, and so the Gateway and migration 80, read it. Only the
# section's own keys count, never a nested mapping's (network_proxy: image:
# ...), and the first one wins. It is not a YAML parser: an alias, a merge key
# (<<) the value may come from, a tag, or a flow mapping that goes on past its
# line is unreadable here, and the caller chooses what that means.

# Print the scalar sandbox.KEY, or sandbox.PARENT.KEY, from a config file; print
# nothing when it is absent, empty or null. A quoted value loses its quotes and
# keeps its text, so a quoted "null" stays the string null. When the value is
# there but unreadable (above), print UNREADABLE, the fourth argument; without
# one, such a value reads as absent.
_sandbox_config_value() {
    local config_file="$1" key="$2" parent="${3:-}" unreadable="${4:-}"
    [ -f "$config_file" ] || return 0
    awk -v key="$key" -v parent="$parent" -v unreadable="$unreadable" '
        # A line that is the mapping key NAME, plain or quoted.
        function key_re(name) {
            return "^[[:space:]]*(" name "|\"" name "\"|\047" name "\047)[[:blank:]]*:([[:space:]]|$)"
        }
        # The text after "NAME:" on LINE, past an anchor, which only names the node.
        function value_of(line, name) {
            sub(key_re(name), "", line)
            sub(/^[[:space:]]+/, "", line)
            sub(/^&[^[:space:]]*[[:space:]]*/, "", line)
            return line
        }
        function scalar(value,   quote, rest, end) {
            quote = substr(value, 1, 1)
            if (quote == "\"" || quote == "\047") {
                rest = substr(value, 2)
                end = index(rest, quote)
                if (end) return substr(rest, 1, end - 1)
            }
            if (value ~ /^#/) return ""
            sub(/[[:blank:]]+#.*$/, "", value)
            sub(/[[:space:]]+$/, "", value)
            if (value ~ /^(null|Null|NULL|~)?$/) return ""
            return value
        }
        function done(value) { print value; finished = 1; exit }
        function unknown() { if (unreadable != "") done(unreadable) }
        # Look NAME up in the flow mapping TEXT opens: flow_closed when it ends
        # on this line (a comment or the line ending first means it goes on),
        # flow_found and flow_raw (its value text) when NAME is a key, and
        # flow_merge when a merge key could supply it. Nested [...] and {...}
        # are stepped over; a quote opens only where a scalar starts.
        function flow_lookup(text, name,   i, n, c, next_c, depth, quote, fresh, start) {
            flow_closed = 0; flow_found = 0; flow_raw = ""; flow_merge = 0
            n = length(text); depth = 0; quote = ""; fresh = 1
            for (i = 1; i <= n; i++) {
                c = substr(text, i, 1)
                if (quote != "") {
                    if (quote == "\"" && c == "\\") i++
                    else if (c == quote) quote = ""
                    continue
                }
                if (c == " " || c == "\t") continue
                if (c == "#" && substr(text, i - 1, 1) ~ /[ \t]/) return
                if (fresh && (c == "\"" || c == "\047")) { quote = c; fresh = 0; continue }
                fresh = 0
                if (c == "{" || c == "[") {
                    if (++depth == 1) start = i + 1
                    fresh = 1
                } else if (c == "}" || c == "]") {
                    if (--depth == 0) { flow_entry(substr(text, start, i - start), name); flow_closed = 1; return }
                } else if (c == "," && depth == 1) {
                    flow_entry(substr(text, start, i - start), name)
                    start = i + 1
                    fresh = 1
                } else if (c == ":") {
                    next_c = substr(text, i + 1, 1)
                    if (next_c == "" || index(" \t,]}\"\047", next_c)) fresh = 1
                }
            }
        }
        # One "key: value" entry of a flow mapping.
        function flow_entry(entry, name,   quote, end, k, v, i, n, next_c) {
            sub(/^[[:space:]]+/, "", entry)
            sub(/[[:space:]]+$/, "", entry)
            quote = substr(entry, 1, 1)
            if (quote == "\"" || quote == "\047") {
                end = index(substr(entry, 2), quote)
                if (!end) return
                k = substr(entry, 2, end - 1)
                v = substr(entry, end + 2)
                sub(/^[[:blank:]]+/, "", v)
                if (v != "" && substr(v, 1, 1) != ":") return
                v = substr(v, 2)
            } else {
                k = entry; v = ""; n = length(entry)
                for (i = 1; i <= n; i++) {
                    if (substr(entry, i, 1) != ":") continue
                    next_c = substr(entry, i + 1, 1)
                    if (next_c == "" || next_c == " " || next_c == "\t") { k = substr(entry, 1, i - 1); v = substr(entry, i + 1); break }
                }
                sub(/[[:blank:]]+$/, "", k)
            }
            if (k == "<<") flow_merge = 1
            if (k != name || flow_found) return
            sub(/^[[:space:]]+/, "", v)
            sub(/^&[^[:space:]]*[[:space:]]*/, "", v)
            flow_found = 1
            flow_raw = v
        }
        # Settle NAME from the flow mapping TEXT.
        function from_flow(text, name) {
            flow_lookup(text, name)
            if (flow_closed && flow_found && flow_raw !~ /^[*!]/) done(scalar(flow_raw))
            if (!flow_closed || flow_found || flow_merge) unknown()
            done("")
        }
        # Settle PARENT.KEY from the flow mapping TEXT of the whole section.
        function parent_from_flow(text) {
            flow_lookup(text, parent)
            if (flow_closed && flow_found) {
                if (flow_raw ~ /^\{/) from_flow(flow_raw, key)
                if (flow_raw !~ /^[*!]/) done("")
            }
            if (!flow_closed || flow_found || flow_merge) unknown()
            done("")
        }
        BEGIN { bom = "\357\273\277" }
        NR == 1 && index($0, bom) == 1 { $0 = substr($0, length(bom) + 1) }
        { sub(/\r$/, "") }
        /^[[:space:]]*(#|$)/ || /^(---|\.\.\.)([[:space:]]|$)/ || /^%/ { next }
        {
            indent = match($0, /[^[:space:]]/)
            if (!root_indent) root_indent = indent
        }
        indent == root_indent {
            in_sandbox = 0; child_indent = 0; in_parent = 0
            if ($0 !~ key_re("sandbox")) next
            value = value_of($0, "sandbox")
            if (value == "" || value ~ /^#/) { in_sandbox = 1; next }
            if (value ~ /^\{/) {
                if (parent == "") from_flow(value, key)
                parent_from_flow(value)
            }
            if (value ~ /^[*!]/) unknown()
            next
        }
        !in_sandbox { next }
        !child_indent { child_indent = indent }
        indent == child_indent {
            in_parent = 0
            if ($0 ~ /^[[:space:]]*<<[[:blank:]]*:/) { section_merge = 1; next }
            if (parent == "") {
                if ($0 !~ key_re(key)) next
                value = value_of($0, key)
                if (value ~ /^[*!]/) unknown()
                done(scalar(value))
            }
            if ($0 !~ key_re(parent)) next
            parent_seen = 1
            value = value_of($0, parent)
            if (value == "" || value ~ /^#/) { in_parent = 1; grandchild_indent = 0; next }
            if (value ~ /^\{/) from_flow(value, key)
            if (value ~ /^[*!]/) unknown()
            done("")
        }
        !in_parent || indent < child_indent { next }
        !grandchild_indent {
            grandchild_indent = indent
            # The section on the line below its heading.
            value = $0
            sub(/^[[:space:]]+/, "", value)
            if (value ~ /^\{/) from_flow(value, key)
            if (value ~ /^[*!]/) unknown()
        }
        indent == grandchild_indent {
            if ($0 ~ /^[[:space:]]*<<[[:blank:]]*:/) { parent_merge = 1; next }
            if ($0 !~ key_re(key)) next
            value = value_of($0, key)
            if (value ~ /^[*!]/) unknown()
            done(scalar(value))
        }
        END {
            if (finished) exit
            # Not written out here, but a merge key may supply it.
            if (parent_merge || (section_merge && (parent == "" || !parent_seen))) unknown()
        }
    ' "$config_file"
}

# Print local / aio / provisioner for the given config file.
detect_sandbox_mode_from_config() {
    local config_file="$1"
    local sandbox_use=""
    local provisioner_url=""

    [ -f "$config_file" ] || { echo "local"; return; }

    sandbox_use="$(_sandbox_config_value "$config_file" use)"
    provisioner_url="$(_sandbox_config_value "$config_file" provisioner_url)"

    # The exact provider, as in sandbox-mode.sh: a provider name inside a
    # comment or inside other quoted text does not select the AIO sandbox.
    if [ "$sandbox_use" = "deerflow.community.aio_sandbox:AioSandboxProvider" ]; then
        if [ -n "$provisioner_url" ]; then
            echo "provisioner"
        else
            echo "aio"
        fi
    else
        echo "local"
    fi
}

# Print the sandbox.base_url from config.yaml (empty if unset/commented).
sandbox_base_url_from_config() {
    _sandbox_config_value "$1" base_url
}

# Print sandbox.network.mode from config.yaml: open when it is not set, the
# default of the Gateway's SandboxNetworkConfig, and unknown when the network:
# value is there but unreadable here (an alias, a merge key, a mapping over
# several lines), which the Gateway's loader may still read as any mode.
sandbox_network_mode_from_config() {
    local mode
    mode="$(_sandbox_config_value "${1:-}" mode network unknown)"
    printf '%s\n' "${mode:-open}"
}

_docker_usable() {
    command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1
}

# True (0) when Apple Container, not Docker, runs this host's per-thread
# sandboxes. The AIO provider picks it on macOS with the `container` CLI only in
# the open network mode, and keeps Docker for allowlist and isolated
# (LocalContainerBackend._detect_runtime). Without a config to read, the host
# alone decides.
#
# An unknown mode counts as restricted (Docker) only where Docker is usable,
# because only there is that guess safe whatever the mode really is: the
# preflight's Docker checks pass, and ensure provides the CAD tag a restricted
# mode needs (another image is pulled, which an open mode does not need and is
# not harmed by). Where Docker is not usable, the Docker guess would fail a
# launch that Apple Container serves in the open mode, while a restricted mode
# cannot start a sandbox on this host either way, so Apple Container is assumed.
# warn_if_sandbox_network_unreadable says which runtime was assumed.
apple_container_runs_sandboxes() {
    [ "$(uname)" = "Darwin" ] || return 1
    command -v container >/dev/null 2>&1 || return 1
    case "$(sandbox_network_mode_from_config "${1:-}")" in
        open) return 0 ;;
        unknown) ! _docker_usable ;;
        *) return 1 ;;
    esac
}

# Warn when the network mode decides the runtime here (macOS with Apple
# Container's CLI) but cannot be read, naming the runtime assumed above.
warn_if_sandbox_network_unreadable() {
    local config_file="${1:-}" assumed
    [ "$(uname)" = "Darwin" ] || return 0
    command -v container >/dev/null 2>&1 || return 0
    [ "$(sandbox_network_mode_from_config "$config_file")" = "unknown" ] || return 0
    if _docker_usable; then
        assumed="Docker, which a restricted mode needs"
    else
        assumed="Apple Container, because Docker is not usable here"
    fi
    echo "⚠ Sandbox: cannot read sandbox.network in $config_file (an alias, a merge key or a mapping over several lines)," >&2
    echo "  which picks Apple Container (open) or Docker (allowlist, isolated) on this Mac. Assuming $assumed;" >&2
    echo "  write network: as a block with mode: on its own line, or as a one-line {mode: ...}." >&2
}

# True (0) when the external sandbox answers its readiness endpoint.
_external_sandbox_healthy() {
    local base_url="$1"
    command -v curl >/dev/null 2>&1 || return 1
    curl -fsS --max-time 3 "${base_url%/}/v1/sandbox" >/dev/null 2>&1
}

_external_fallback_hint() {
    echo "  Inspect the container:   make sandbox-logs" >&2
    echo "  Or revert to local mode: make sandbox-disable" >&2
}

# External base_url mode: ensure the pre-existing sandbox container is up.
# $1 = base_url, $2 = repo root.
external_sandbox_preflight() {
    local base_url="$1"
    local repo_root="$2"
    local compose_file="$repo_root/docker/docker-compose.sandbox.yml"

    echo "Sandbox: external AIO mode detected (base_url: $base_url) — checking reachability..."

    if _external_sandbox_healthy "$base_url"; then
        echo "✓ Sandbox: external container already reachable at $base_url"
        return 0
    fi

    echo "Sandbox: $base_url is not reachable — attempting to start the bundled container..."

    local compose_cmd=""
    if docker compose version >/dev/null 2>&1; then
        compose_cmd="docker compose"
    elif command -v docker-compose >/dev/null 2>&1; then
        compose_cmd="docker-compose"
    fi

    if [ -z "$compose_cmd" ] || [ ! -f "$compose_file" ]; then
        echo "✗ Sandbox: cannot auto-start the external sandbox (docker compose or $compose_file unavailable)." >&2
        _external_fallback_hint
        return 1
    fi

    if ! $compose_cmd -f "$compose_file" up -d; then
        echo "✗ Sandbox: 'docker compose -f $compose_file up -d' failed." >&2
        _external_fallback_hint
        return 1
    fi

    # Health-poll base_url (bounded ~60s).
    local waited=0
    while [ "$waited" -lt 60 ]; do
        if _external_sandbox_healthy "$base_url"; then
            echo "✓ Sandbox: external container is ready at $base_url"
            return 0
        fi
        sleep 2
        waited=$((waited + 2))
    done

    echo "✗ Sandbox: started the container but $base_url did not become ready within 60s." >&2
    _external_fallback_hint
    return 1
}

# ── Host-run Ollama reachability (advisory) ──────────────────────────────────
# In-container code reaches host services as host.docker.internal, which maps
# to the Docker bridge gateway on Linux. A host Ollama bound to loopback only —
# its default — answers on localhost but refuses bridge-gateway connections,
# so agent-run Ollama clients inside the sandbox would get "connection
# refused". Detect that case and print the one-line fix. Advisory only: it
# never fails preflight, and stays quiet when reachability cannot be
# determined (no docker CLI, no bridge network) or on Docker Desktop (which
# proxies host loopback for host.docker.internal).

OLLAMA_DEFAULT_PORT=11434

_ollama_answers() {
    command -v curl >/dev/null 2>&1 || return 1
    curl -fsS --max-time 2 "$1/api/version" >/dev/null 2>&1
}

_docker_bridge_gateway_ip() {
    local ip
    ip="$(docker network inspect bridge --format '{{(index .IPAM.Config 0).Gateway}}' 2>/dev/null)" || return 1
    [ -n "$ip" ] || return 1
    echo "$ip"
}

_is_docker_desktop() {
    docker info --format '{{.OperatingSystem}}' 2>/dev/null | grep -qi "docker desktop"
}

warn_if_host_ollama_unreachable_from_containers() {
    _ollama_answers "http://localhost:${OLLAMA_DEFAULT_PORT}" || return 0
    _is_docker_desktop && return 0
    local gateway_ip
    gateway_ip="$(_docker_bridge_gateway_ip)" || return 0
    _ollama_answers "http://${gateway_ip}:${OLLAMA_DEFAULT_PORT}" && return 0
    echo "⚠ Ollama answers on localhost:${OLLAMA_DEFAULT_PORT} but not on the Docker bridge gateway (${gateway_ip}) — it is bound to loopback only." >&2
    echo "  Code inside the sandbox container reaches the host as host.docker.internal:${OLLAMA_DEFAULT_PORT}, so those connections will be refused." >&2
    echo "  Fix: make Ollama listen on all interfaces, then restart it:" >&2
    echo "      systemd: sudo systemctl edit ollama   # add:  [Service]  Environment=\"OLLAMA_HOST=0.0.0.0\"" >&2
    echo "      manual:  OLLAMA_HOST=0.0.0.0 ollama serve" >&2
    echo "  (Advisory only — DeerFlow's own model calls run on the host and are unaffected.)" >&2
    return 0
}

# Print the sandbox image from config.yaml, or the provider default.
sandbox_image_from_config() {
    local image
    image="$(_sandbox_config_value "$1" image)"

    if [ -n "$image" ]; then
        echo "$image"
    else
        echo "$DEFAULT_SANDBOX_IMAGE"
    fi
}

_aio_fallback_hint() {
    echo "  To keep working without Docker, switch config.yaml back to the local sandbox:" >&2
    echo "      sandbox:" >&2
    echo "        use: deerflow.sandbox.local:LocalSandboxProvider" >&2
    echo "  (the default; see 'Option 1' in config.example.yaml)" >&2
}

# Main preflight. $1 = config file path.
aio_sandbox_preflight() {
    local config_file="$1"
    local mode image

    mode="$(detect_sandbox_mode_from_config "$config_file")"

    case "$mode" in
        local)
            return 0
            ;;
        provisioner)
            echo "Sandbox: provisioner-managed AIO mode — pods are created by the provisioner service; skipping local Docker checks."
            return 0
            ;;
    esac

    # External mode: a single pre-existing container addressed by base_url.
    local base_url
    base_url="$(sandbox_base_url_from_config "$config_file")"
    if [ -n "$base_url" ]; then
        local repo_root rc
        repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
        external_sandbox_preflight "$base_url" "$repo_root"
        rc=$?
        [ "$rc" -eq 0 ] && warn_if_host_ollama_unreachable_from_containers
        return $rc
    fi

    echo "Sandbox: containerized AIO mode detected in config.yaml — checking Docker..."

    # Apple Container is a first-class runtime for this provider on macOS, in
    # the open network mode only: a restricted mode runs on Docker, so it goes
    # on to the Docker checks and the image below.
    warn_if_sandbox_network_unreadable "$config_file"
    if apple_container_runs_sandboxes "$config_file"; then
        echo "✓ Apple Container detected — sandbox containers will use it (created per conversation on first use)"
        # Apple Container cannot see the local Docker tag, so every sandbox on
        # it fails to start (a restricted-mode Mac got the tag, then the mode
        # went open). ensure says so and names the fix, which keeps that text
        # in one place; it builds nothing here and never fails the launch.
        if [ "$(sandbox_image_from_config "$config_file")" = "$CAD_SANDBOX_IMAGE" ]; then
            bash "$SANDBOX_PREFLIGHT_DIR/sandbox_cad_image.sh" ensure --config "$config_file" || true
        fi
        return 0
    fi

    if ! command -v docker >/dev/null 2>&1; then
        echo "✗ Sandbox: config.yaml selects the containerized AIO sandbox, but Docker is not installed." >&2
        echo "  Install Docker: https://docs.docker.com/get-docker/" >&2
        _aio_fallback_hint
        return 1
    fi

    if ! docker info >/dev/null 2>&1; then
        echo "✗ Sandbox: Docker is installed but the daemon is not reachable." >&2
        echo "  Start Docker (e.g. 'sudo systemctl start docker' on Linux, or open Docker Desktop) and retry." >&2
        _aio_fallback_hint
        return 1
    fi

    image="$(sandbox_image_from_config "$config_file")"
    if [ "$image" = "$CAD_SANDBOX_IMAGE" ]; then
        # A local-only tag that builds itself: scripts/sandbox_cad_image.sh keeps
        # it current, in the background, and never holds the launch for the CAD
        # layer. It fails only when no image at all carries the tag (the stock
        # image could not be pulled), the case a failed pull fails below too.
        # The config goes along, so ensure reads the same network mode and
        # image as this check did.
        if ! bash "$SANDBOX_PREFLIGHT_DIR/sandbox_cad_image.sh" ensure --config "$config_file"; then
            echo "✗ Sandbox: no image carries '$image' yet (see above)." >&2
            _aio_fallback_hint
            return 1
        fi
    elif docker image inspect "$image" >/dev/null 2>&1; then
        echo "✓ Sandbox image present: $image"
    else
        echo "Sandbox image not found locally — pulling $image"
        echo "  (first run only; this image is large and can take several minutes)"
        if ! docker pull "$image"; then
            echo "✗ Sandbox: failed to pull the sandbox image '$image'." >&2
            echo "  Check network/registry access, or pre-pull it later with: make setup-sandbox" >&2
            _aio_fallback_hint
            return 1
        fi
        echo "✓ Sandbox image pulled: $image"
    fi

    echo "✓ Sandbox: Docker ready — containers are created per conversation (readiness is health-checked with a 60s timeout)"
    warn_if_host_ollama_unreachable_from_containers
    return 0
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
    if [ "${1:-}" = "--print-gateway-config" ]; then
        resolve_gateway_config
    else
        aio_sandbox_preflight "${1:-$(resolve_gateway_config)}"
    fi
fi
