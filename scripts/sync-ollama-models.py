#!/usr/bin/env python3
"""Sync Ollama-installed models into config.yaml's models: section.

Idempotent and bounded: this script owns only the content between its
BEGIN/END markers. Hand-edited entries (cloud models, custom Ollama configs)
outside the markers are never touched.

If Ollama is not running, the script exits cleanly with no changes.

Usage:
    python3 scripts/sync-ollama-models.py [--config PATH] [--dry-run] [--verbose]
                                          [--base-url URL] [--container]
                                          [--num-ctx-cap N] [--vram-gb G]
                                          [--kv-cache-type f16|q8_0|q4_0]
                                          [--num-parallel N]
                                          [--no-vendor-settings]

Environment:
    OLLAMA_HOST: override Ollama endpoint (default: http://localhost:11434)

The endpoint the script *queries* (``--host`` / ``OLLAMA_HOST``) and the
``base_url`` it *writes* into each model entry are decoupled: a containerized
runtime (Docker paths) queries the host's Ollama over loopback but must record a
``base_url`` the container can reach. ``--container`` rewrites a loopback query
host to ``host.docker.internal`` for the written entries; ``--base-url`` sets it
explicitly (wins over ``--container``).

Context window: Ollama defaults ``num_ctx`` to 2048 tokens regardless of what a
model actually supports, which silently truncates the agent's context (system
prompt + tools + skills + memory + conversation) and is smaller than the 8192
``num_predict`` output budget the entries request. Each entry is therefore
written with an explicit ``num_ctx`` read from the model's native context length
(``/api/show`` -> ``model_info``), clamped to ``--num-ctx-cap`` (default 32768)
so a 128K-native model does not allocate an OOM-sized KV cache on a typical local
GPU. Pass ``--num-ctx-cap 0`` to use each model's full native length uncapped.

VRAM-aware sizing: when a GPU memory budget is known (``--vram-gb``, else
``ollama.vram_gb`` in config.yaml, else detected — see below), the flat cap is
replaced by a per-model estimate: the largest window whose KV cache fits next to
the model's weights within that budget, derived from the model's attention
geometry (``/api/show`` -> ``model_info``) and its on-disk size (``/api/tags``),
and never smaller than ``MIN_AGENT_NUM_CTX``, the window the agent needs.
``ollama.kv_cache_type`` / ``--kv-cache-type`` tells the sizing which KV-cache
quantization the daemon runs (``OLLAMA_KV_CACHE_TYPE``): ``q8_0`` roughly halves
the per-token cost versus the default ``f16``, roughly doubling the affordable
window. An explicit ``--num-ctx-cap`` still applies as a hard ceiling; models
whose geometry can't be read fall back to the flat-cap behavior.

Settings → Models: a GPU memory saved there (``ollama_vram_gb`` in
``runtime_settings.json`` under the DeerFlow home) wins over ``ollama.vram_gb``
and detection; only ``--vram-gb`` beats it. It lives outside config.yaml so
neither this sync nor a config upgrade can reset it.

Detection: with no budget configured and a daemon on this machine (a loopback
query host), the dedicated GPUs' memory is read with nvidia-smi / rocm-smi, by
the same detector ``make setup`` uses. A remote daemon's GPU is not this
machine's, and Apple unified memory is shared with the OS, so both keep the flat
cap unless the budget is configured. ``ollama.vram_gb: 0`` turns GPU sizing off.

Models bigger than VRAM: Ollama splits whole layers between GPU and CPU rather
than offloading MoE experts the way llama.cpp's ``--n-cpu-moe`` does, and when
the weights and KV cache do not both fit it keeps the cache and drops GPU
layers. A larger window is therefore paid for in layers, so such a model gets a
bounded share of VRAM for context (``OFFLOAD_KV_VRAM_SHARE``) with a floor the
agent can actually run in (``MIN_AGENT_NUM_CTX``) — not the 4096-token floor
that made a 128K-native model unusable, and not the whole card either.
``ollama.system_ram_gb`` / ``--system-ram-gb`` names the pool those offloaded
layers land in; it is used to warn when a model's weights exceed VRAM + RAM and
would be paged from disk.

Concurrent chats: Ollama answers ``OLLAMA_NUM_PARALLEL`` requests per model at a
time and queues the rest, so on the default of 1 a second chat cannot start
generating until the first one finishes. Tell the sizing how many slots the
daemon actually runs with ``ollama.num_parallel`` / ``--num-parallel``: Ollama
allocates a KV cache per slot, so N slots divide the affordable per-chat
``num_ctx`` by N. The two settings must agree — the daemon owns the slot count
(``OLLAMA_NUM_PARALLEL``), this one only tells the estimate about it.

Vendor settings: each entry samples the way its model was made to. The value the
model ships with in Ollama wins, then the advice of the vendor for its family
(``FAMILY_TUNING``), then temperature 0.7; each of temperature, top_p and top_k
on its own. A model with named effort levels gets them as a ``reasoning:``
contract, so the chat's effort reaches it; every other thinking model keeps
``reasoning: true``. ``ollama.vendor_settings: false`` or
``--no-vendor-settings`` writes 0.7 and ``reasoning: true`` for all, as before.

Specialists: a model tuned for one fixed prompt calls no tools, so it gets no
entry and no picker, subagent or panel can choose it. The name decides
(``SPECIALIST_PATTERNS``); ``ollama.specialist_patterns`` in config.yaml adds
patterns. An entry an earlier run wrote for one disappears on the next run, and
Settings → Models lists what was left out. A hand-written entry stays.

Settings → Models can also download and delete models while the app runs. The
Gateway keeps those changes in ``ollama-models.json`` beside
``runtime_settings.json``, because config.yaml is read-only for it. This sync
removes that file once it has written the installed models. An entry of a deleted
model outside the markers, by hand or from ``make setup``, is then offered again:
this sync does not touch it, so it has to be removed from config.yaml.

A GPU this sync detects is left in ``ollama-gpu.json`` at the same place, so that
the Gateway gives a model downloaded in between the window this sync will give it.
The address of a daemon that answered is left there too, in ``ollama-daemon.json``:
when a rebuilt config.yaml meets a daemon that is off, nothing else says that
Ollama is used here.
"""

from __future__ import annotations

import argparse
import fnmatch
import itertools
import json
import math
import os
import re
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

DEFAULT_HOST = "http://localhost:11434"
# Loopback host names that mean "this machine" — inside a container these resolve
# to the container itself, not the Docker host where a host-run Ollama listens.
_LOOPBACK_HOSTS = {"localhost", "127.0.0.1", "0.0.0.0", "::1"}
# host-gateway alias mapped into the gateway container via `extra_hosts` in the
# docker-compose files, so a container can reach a host-run Ollama.
DOCKER_HOST_ALIAS = "host.docker.internal"
BEGIN_MARKER = "# === BEGIN ollama-sync (auto-generated; regenerated on each run) ==="
END_MARKER = "# === END ollama-sync ==="
INDENT = "  "  # entries inside models: are at 2-space indent
# Output-token budget requested per entry (Ollama option: num_predict).
DEFAULT_NUM_PREDICT = 8192
# Ceiling for the auto-written context window (Ollama option: num_ctx). A model
# may advertise 128K+ natively, but allocating that much KV cache can OOM a
# typical local GPU, so the auto-populated value is clamped here; users can raise
# it by hand (or pass --num-ctx-cap 0 for uncapped) on big-memory rigs.
DEFAULT_NUM_CTX_CAP = 32768

# ── VRAM-aware context sizing ─────────────────────────────────────────────────
# When `ollama.vram_gb` is configured (config.yaml, written by `make setup`, or
# --vram-gb), the flat cap above is replaced by a per-model estimate: the largest
# window whose KV cache fits next to the model weights in that budget.
#
# Bytes per KV-cache element by Ollama's OLLAMA_KV_CACHE_TYPE. q8_0/q4_0 are
# block-quantized (32 elements + a 2-byte scale per block), hence the fractions.
KV_CACHE_BYTES_PER_ELEMENT = {"f16": 2.0, "q8_0": 34 / 32, "q4_0": 18 / 32}
DEFAULT_KV_CACHE_TYPE = "f16"
# VRAM reserved for everything that is neither weights nor KV cache: compute
# graph buffers, CUDA/ROCm/Metal context, display, fragmentation. Deliberately
# conservative. The number of concurrent slots comes from
# ``ollama.num_parallel`` (see DEFAULT_NUM_PARALLEL below) — each extra parallel
# slot multiplies the KV allocation. If the estimate is still too optimistic,
# Ollama degrades by offloading layers to CPU (slow, not fatal).
VRAM_OVERHEAD_BYTES = int(1.5 * 1024**3)
# Concurrent chats: Ollama serves ``OLLAMA_NUM_PARALLEL`` requests per model at
# once and queues the rest, so with the default of 1 a second chat's first token
# waits for the first chat to finish. Raising it is a daemon-side setting; what
# this script owns is the consequence — Ollama multiplies the requested
# ``num_ctx`` by the slot count when it allocates the KV cache
# (``opts.NumCtx * numParallel`` in its scheduler), so N slots divide the
# affordable per-chat window by N. ``ollama.num_parallel`` in config.yaml tells
# the sizing how many slots the daemon runs; the default of 1 reproduces the
# previous math exactly.
DEFAULT_NUM_PARALLEL = 1
# Smallest window GPU sizing may write. The agent's fixed request (system prompt
# + tool schemas) and its compaction trigger are measured against a 32K entry by
# the critical check (backend/tests/test_context_fit_critical.py), and with up
# to half the window kept for the reply anything smaller refuses the first
# message. When the card cannot afford it, Ollama offloads layers to CPU: slower,
# not broken. A model whose native length is shorter keeps its native length.
MIN_AGENT_NUM_CTX = 32768
# The modest per-model window the contention warning charges two co-resident
# models, so it fires only for a pair that cannot share the card even then.
MIN_VRAM_NUM_CTX = 4096
# Odd sizes buy nothing.
NUM_CTX_STEP = 2048

# ── Models too big for VRAM ───────────────────────────────────────────────────
# Ollama does NOT offload MoE experts the way llama.cpp's --n-cpu-moe does
# (ollama/ollama#11772 is still open). It splits *whole layers* between GPU and
# CPU via num_gpu, and when a model plus its KV cache do not both fit it
# prioritises the KV cache and drops GPU layers to make room (ollama/ollama#9750).
#
# That inverts the naive intuition: for a model bigger than VRAM, a larger
# context window is not free, it is *paid for in layers*. Every GiB of KV cache
# is a GiB that stops holding weights, and layers pushed to CPU are the slow
# ones. So the window for an offloaded model is deliberately a bounded share of
# VRAM rather than "whatever fits" — the rest must stay available for layers.
OFFLOAD_KV_VRAM_SHARE = 0.25
# ...but never below MIN_AGENT_NUM_CTX: a smaller window is not a slower agent
# but one that refuses every message.

# ── Specialists ───────────────────────────────────────────────────────────────
# Names of models that answer one fixed prompt and call no tools. FrontalRobotomy
# names each tune `fr-<base>-<language>-<run>` and keeps the prefix for adopted
# and downloaded files; `flowlang-*` are the tunes made before that rule. They
# are in code because config.yaml can be rebuilt from the example at any update.
# deerflow/models/local.py holds the same rule for the Gateway; this script
# cannot import it. test_sync_ollama_models.py compares the two.
SPECIALIST_PATTERNS = ("fr-*", "flowlang-*")

# ── Vendor settings ───────────────────────────────────────────────────────────
DEFAULT_TEMPERATURE = 0.7
# (start of the normalised name, sampling the vendor advises, effort when nobody
# chooses one), by family and not by model. First match wins, and the match ends
# at a "-", so `qwen3:8b` is Qwen3 and not Qwen3.8. "Read" means the page itself
# was read on 2027-01-01; "excerpt" means it was seen only as a search excerpt
# that day, because the site is not reachable from where this was written. A
# family without a source gets no row.
FAMILY_TUNING: tuple[tuple[str, dict, str | None], ...] = (
    # Excerpt: model cards of Qwen/Qwen3.6-27B and Qwen/Qwen3.8-27B, thinking mode.
    (r"qwen3-[68]", {"temperature": 1.0, "top_p": 0.95, "top_k": 20}, None),
    # Read: README of github.com/QwenLM/Qwen3, its llama.cpp commands for the
    # thinking Qwen3-8B, taken for every size of that line (0.6b and 1.7b are
    # sizes, not point releases). Not for its Instruct builds, which do not think,
    # for the other lines that share the name, or for a point release (3.5): no
    # source was found for them.
    (
        r"qwen3(?!-(?:coder|vl|next|omni|embedding|reranker)(?:-|$)|.*-instruct(?:-|$)|-(?!0-6b|1-7b)\d+(?:-|$))",
        {"temperature": 0.6, "top_p": 0.95, "top_k": 20},
        None,
    ),
    # Read: dev.meta.ai/docs/muse-glimmer/settings.md, the same for 1.5 and 1.0.
    # Medium is its "general agentic work"; the model's own xhigh or high shares
    # the output tokens with the answer and can leave none for it.
    (r"muse-glimmer", {"temperature": 1.0, "top_p": 0.95, "top_k": 64}, "medium"),
    # Excerpt: ai.google.dev/gemma/docs/core/model_card_4. Not for older Gemmas.
    (r"gemma-?4", {"temperature": 1.0, "top_p": 0.95, "top_k": 64}, None),
    # Excerpt: build.nvidia.com/nvidia/nemotron-3.5-lightning-30b-a3b. Nemotron 3
    # splits its advice by task, so it has no row.
    (r"nemotron-?3-5", {"temperature": 1.0, "top_p": 0.95}, None),
    # Read: README of github.com/openai/gpt-oss, Recommended Sampling Parameters.
    (r"gpt-oss", {"temperature": 1.0, "top_p": 1.0}, None),
)
# The levels the Python client can send, lowest first. Ollama also knows names
# like xhigh and max, but `ollama` 0.6.1 (backend/uv.lock) refuses them while it
# builds the request, so an entry that offered one would fail in chat.
SENDABLE_EFFORT_LEVELS = ("low", "medium", "high")
# What a chat may still carry from another model: picking Ultra on Claude stores
# `xhigh`, and the stored level stays when the model changes. Without an alias it
# fell to the default, so Ultra ran below Pro. Both mean "the most there is".
HIGHER_EFFORT_LEVELS = ("xhigh", "max")


def normalize_host(host: str) -> str:
    if not host.startswith(("http://", "https://")):
        host = "http://" + host
    return host.rstrip("/")


def containerize_base_url(url: str) -> str:
    """Rewrite a loopback Ollama URL to the Docker host-gateway alias.

    Inside a container ``localhost`` is the container itself, not the host where
    a host-run Ollama listens, so a loopback ``base_url`` written for the
    containerized runtime would be unreachable. ``host.docker.internal`` (mapped
    to the host gateway via ``extra_hosts`` in the compose files) reaches it. A
    non-loopback host (a genuinely remote Ollama) is already reachable from a
    container and is returned unchanged.
    """
    parsed = urllib.parse.urlsplit(url)
    host = parsed.hostname
    if host is None or host.lower() not in _LOOPBACK_HOSTS:
        return url
    netloc = DOCKER_HOST_ALIAS + (f":{parsed.port}" if parsed.port else "")
    return urllib.parse.urlunsplit((parsed.scheme, netloc, parsed.path, parsed.query, parsed.fragment))


def resolve_base_url(query_host: str, explicit_base_url: str | None, container: bool) -> str:
    """Resolve the ``base_url`` to write into entries (see module docstring).

    Precedence: explicit ``--base-url`` > ``--container`` loopback rewrite >
    the query host itself (so a remote ``OLLAMA_HOST`` is recorded verbatim).
    """
    if explicit_base_url:
        return normalize_host(explicit_base_url)
    if container:
        return containerize_base_url(query_host)
    return query_host


def fetch_tags(host: str, timeout: float = 2.0):
    """Return installed models from /api/tags as [{"name", "size"}, ...].

    ``size`` is the on-disk model size in bytes (≈ VRAM the weights need when
    fully offloaded), used for VRAM-aware context sizing. Returns None if
    Ollama is unreachable.
    """
    try:
        with urllib.request.urlopen(f"{host}/api/tags", timeout=timeout) as resp:
            data = json.loads(resp.read())
    except (urllib.error.URLError, TimeoutError, ConnectionError, json.JSONDecodeError):
        return None
    return [{"name": m.get("name"), "size": m.get("size")} for m in data.get("models", []) if m.get("name")]


def fetch_show(host: str, name: str, timeout: float = 5.0) -> dict:
    """Return the parsed /api/show payload for a model; {} on error."""
    try:
        req = urllib.request.Request(
            f"{host}/api/show",
            data=json.dumps({"name": name}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read())
    except (urllib.error.URLError, TimeoutError, ConnectionError, json.JSONDecodeError):
        return {}
    return data if isinstance(data, dict) else {}


def _run_docker(args: list, timeout: float = 5.0):
    """Run a docker CLI command, returning stdout or None on any failure."""
    try:
        completed = subprocess.run(["docker", *args], capture_output=True, text=True, timeout=timeout, check=False)
    except (OSError, subprocess.SubprocessError):
        return None
    if completed.returncode != 0:
        return None
    return completed.stdout


def _ollama_probe(host: str) -> bool:
    return fetch_tags(host, timeout=2.0) is not None


def container_ollama_warning(base_url: str, *, docker=_run_docker, probe=_ollama_probe):
    """Return a warning when a host.docker.internal base_url looks container-unreachable.

    The ``--container`` rewrite records ``host.docker.internal``, which resolves
    to the Docker bridge gateway on Linux. A host Ollama bound to loopback only —
    its default — answers on localhost but refuses bridge-gateway connections,
    so the gateway container would get "connection refused" for every model
    call. Best-effort: returns None whenever reachability cannot be determined,
    and on Docker Desktop (which proxies host loopback for the alias).
    """
    parsed = urllib.parse.urlsplit(base_url)
    if (parsed.hostname or "").lower() != DOCKER_HOST_ALIAS:
        return None
    operating_system = docker(["info", "--format", "{{.OperatingSystem}}"]) or ""
    if "docker desktop" in operating_system.lower():
        return None
    gateway_ip = (docker(["network", "inspect", "bridge", "--format", "{{(index .IPAM.Config 0).Gateway}}"]) or "").strip()
    if not gateway_ip:
        return None
    port = parsed.port or 11434
    if probe(f"http://{gateway_ip}:{port}"):
        return None
    return (
        f"WARNING: wrote base_url {base_url}, but the host's Ollama does not answer on the Docker bridge gateway ({gateway_ip}:{port}) — "
        "it is likely bound to loopback only, so containers will get 'connection refused' on every model call. "
        'Make Ollama listen on all interfaces and restart it (systemd: sudo systemctl edit ollama, add [Service] Environment="OLLAMA_HOST=0.0.0.0"; '
        "manual: OLLAMA_HOST=0.0.0.0 ollama serve)."
    )


def parse_capabilities(show: dict) -> list:
    """Return the list of capability strings from an /api/show payload."""
    return show.get("capabilities") or []


def parse_parameters(show: dict) -> dict:
    """Return the sampling values a model ships with, from ``parameters`` of /api/show.

    One ``name   value`` per line, for example ``temperature   1``. A value outside
    what the setting can mean is ignored, as if the model stated none. ``top_k 0``
    is a value: it switches the limit off.
    """
    text = show.get("parameters")
    found: dict = {}
    for name, value in re.findall(r"^(temperature|top_p|top_k)\s+(\S+)\s*$", text if isinstance(text, str) else "", re.MULTILINE):
        try:
            # Four decimals, because PyYAML reads 1e-05 as text.
            number = int(value) if name == "top_k" else round(float(value), 4)
        except ValueError:
            continue
        if {"temperature": 0 <= number <= 2, "top_p": 0 < number <= 1, "top_k": 0 <= number <= 1000}[name]:
            found[name] = number
    return found


def resolve_effort(show: dict, key: str, family_default: str | None) -> dict | None:
    """Return the ``reasoning:`` contract for a model with named effort levels, else None.

    The daemon lists the levels in ``thinking`` of /api/show, mixed with booleans
    when thinking can also be switched on or off. An older daemon lists nothing;
    gpt-oss has the same three levels on every version, all other models keep the
    plain switch there.
    """
    thinking = show.get("thinking")
    if isinstance(thinking, dict):
        values, own_default = thinking.get("values"), thinking.get("default")
    elif re.match(r"gpt-oss(?:-|$)", key):
        values, own_default = list(SENDABLE_EFFORT_LEVELS), None
    else:
        return None
    if not isinstance(values, list):
        return None
    levels = [level for level in SENDABLE_EFFORT_LEVELS if level in values]
    if not levels:
        return None
    default = next((level for level in (family_default, own_default, "medium") if level in levels), levels[-1])
    return {
        # `any(... is False)`, because 0 == False. Required makes the composer
        # drop Flash, the mode without thinking, and a caller that asks for no
        # thinking gets a level instead of an error.
        "thinking": "optional" if any(value is False for value in values) else "required",
        "levels": levels,
        "default": default,
    }


def resolve_vendor_settings(name: str, show: dict) -> dict:
    """Return what this model's entry says instead of the same values for every model.

    Keys: ``temperature``, ``top_p``, ``top_k`` and ``effort``, each only when
    something is known. The model's own sampling wins over its family's, because a
    re-tuned upload under a known name states what it was tuned for.
    """
    # The spelling `model_family_key` of deerflow_extension_api uses, without the
    # maker some uploaders put in front (`openai_gpt-oss-20b-GGUF`).
    key = re.sub(r"[:._\s]", "-", name.lower().rsplit("/", 1)[-1])
    key = re.sub(r"^(?:openai|qwen|google|nvidia|meta)-", "", key)
    sampling, family_effort = next(((values, effort) for pattern, values, effort in FAMILY_TUNING if re.match(rf"(?:{pattern})(?:-|$)", key)), ({}, None))
    return {**sampling, **parse_parameters(show), "effort": resolve_effort(show, key, family_effort)}


def parse_context_length(show: dict) -> int | None:
    """Return the model's native context length from an /api/show payload.

    Ollama reports it under ``model_info`` as ``<architecture>.context_length``
    (e.g. ``qwen3.context_length``). Falls back to any ``*.context_length`` key,
    and returns None when the payload does not expose it.
    """
    info = show.get("model_info")
    if not isinstance(info, dict):
        return None
    arch = info.get("general.architecture")
    if isinstance(arch, str):
        value = info.get(f"{arch}.context_length")
        if isinstance(value, (int, float)) and not isinstance(value, bool) and value > 0:
            return int(value)
    for key, value in info.items():
        if key.endswith(".context_length") and isinstance(value, (int, float)) and not isinstance(value, bool) and value > 0:
            return int(value)
    return None


def _positive_number(info: dict, key: str) -> float | None:
    value = info.get(key)
    if isinstance(value, (int, float)) and not isinstance(value, bool) and value > 0:
        return float(value)
    return None


def parse_kv_bytes_per_token(show: dict, kv_cache_type: str = DEFAULT_KV_CACHE_TYPE) -> float | None:
    """Estimate KV-cache bytes per context token from an /api/show payload.

    KV cache per token = KV heads summed over the layers that keep one ×
    (key_dim + value_dim) × bytes/element. Head dims come from
    ``attention.key_length``/``value_length`` when present, falling back to
    ``embedding_length / head_count``.

    Hybrid models keep a per-token cache only on their attention layers; the
    rest (linear attention, state-space) hold a fixed-size state the overhead
    reserve covers. They say so one of two ways: ``head_count_kv`` as a
    per-layer list with zeros (qwen35, qwen3next, nemotron_h), or one count plus
    ``full_attention_interval`` (qwen35moe: every Nth layer, rounded up). Costing
    every layer sized them several times too small, and a zero in the list used
    to fail it outright. Returns None when the payload doesn't expose the needed
    geometry or no layer keeps a cache; an unknown ``kv_cache_type`` is costed as
    f16 (the conservative choice).
    """
    info = show.get("model_info")
    if not isinstance(info, dict):
        return None
    arch = info.get("general.architecture")
    if not isinstance(arch, str):
        return None
    block_count = _positive_number(info, f"{arch}.block_count")
    kv_heads = None  # summed over the layers that keep a cache
    per_layer_count = _positive_number(info, f"{arch}.attention.head_count_kv")
    if per_layer_count is not None and block_count:
        interval = _positive_number(info, f"{arch}.full_attention_interval")
        attention_layers = math.ceil(block_count / interval) if interval and interval > 1 else block_count
        kv_heads = attention_layers * per_layer_count
    elif block_count:
        raw = info.get(f"{arch}.attention.head_count_kv")
        if isinstance(raw, list) and raw and all(isinstance(v, (int, float)) and not isinstance(v, bool) and v >= 0 for v in raw) and sum(raw) > 0:
            # Scaled to block_count, so a list shorter than the layer stack
            # (one entry per repeating group) still covers every layer.
            kv_heads = sum(raw) * block_count / len(raw)
    key_dim = _positive_number(info, f"{arch}.attention.key_length")
    value_dim = _positive_number(info, f"{arch}.attention.value_length")
    if key_dim is None or value_dim is None:
        head_count = _positive_number(info, f"{arch}.attention.head_count")
        embedding = _positive_number(info, f"{arch}.embedding_length")
        if head_count and embedding:
            head_dim = embedding / head_count
            key_dim = key_dim or head_dim
            value_dim = value_dim or head_dim
    if not (kv_heads and key_dim and value_dim):
        return None
    bytes_per_element = KV_CACHE_BYTES_PER_ELEMENT.get(kv_cache_type, KV_CACHE_BYTES_PER_ELEMENT[DEFAULT_KV_CACHE_TYPE])
    return kv_heads * (key_dim + value_dim) * bytes_per_element


def vram_num_ctx_limit(
    show: dict,
    weights_bytes,
    vram_bytes,
    kv_cache_type: str = DEFAULT_KV_CACHE_TYPE,
    num_parallel: int = DEFAULT_NUM_PARALLEL,
) -> int | None:
    """Largest context window worth asking Ollama for, given the GPU budget.

    Two regimes, because Ollama behaves differently either side of the line.

    **The model fits in VRAM.** ``(vram - weights - VRAM_OVERHEAD_BYTES) /
    (kv_bytes_per_token × slots)``, floored to ``NUM_CTX_STEP``. Spare VRAM has
    no better use than KV cache, so take it all.

    **The model does not fit.** Ollama splits whole layers across GPU and CPU
    (``num_gpu``), and when the weights and the KV cache do not both fit it
    keeps the KV cache and drops GPU layers to make room. A bigger window is
    therefore bought with layers, and layers on the CPU are the slow ones — so
    the window gets ``OFFLOAD_KV_VRAM_SHARE`` of VRAM and no more, leaving the
    rest to hold weights.

    **Both regimes floor at** ``MIN_AGENT_NUM_CTX``: below it the agent's own
    prompt does not fit, which is not a trade worth making however slow the
    alternative. GPU sizing can raise a window above the flat cap, never lower
    it below what the agent runs in.

    ``num_parallel`` is the daemon's ``OLLAMA_NUM_PARALLEL``: Ollama allocates a
    KV cache per slot up front, so N slots divide the affordable window by N.

    Returns None when the geometry or weights size is unknown, so callers can
    fall back to the flat cap.
    """
    per_token = parse_kv_bytes_per_token(show, kv_cache_type)
    if per_token is None or not weights_bytes or weights_bytes <= 0 or not vram_bytes or vram_bytes <= 0:
        return None
    per_token *= max(1, num_parallel)

    available = vram_bytes - weights_bytes - VRAM_OVERHEAD_BYTES
    if available > 0:
        tokens = int(available // per_token)
    else:
        # Partial offload: buy a usable window, not the largest one.
        tokens = int((vram_bytes * OFFLOAD_KV_VRAM_SHARE) // per_token)
    return max(MIN_AGENT_NUM_CTX, (tokens // NUM_CTX_STEP) * NUM_CTX_STEP)


def parse_ollama_settings(text: str) -> dict:
    """Parse the top-level ``ollama:`` section of config.yaml.

    Recognized keys: ``vram_gb`` (a non-negative number; 0 turns GPU sizing
    off), ``system_ram_gb`` (a positive number), ``kv_cache_type`` (one of
    KV_CACHE_BYTES_PER_ELEMENT), ``num_parallel`` (positive integer),
    ``keep_alive`` (opaque Ollama duration string), ``preload`` (bool), the
    nested ``keep_alive_overrides`` map of model name -> duration,
    ``specialist_patterns`` (a list of name patterns, ``[a, b]`` on one line or
    several, or one ``- a`` per line), and ``vendor_settings`` (bool; only an
    explicit "no" is kept, because on is the default), and ``training_signal``
    (a path or an address). Malformed values are dropped. Pure-text scan on
    purpose — this script runs under plain python3 with no PyYAML.
    """
    top_key = re.compile(r"^[A-Za-z_][\w-]*:")
    entry = re.compile(r"^(\s+)([A-Za-z_][\w.:-]*):\s*([^#]*)")
    list_item = re.compile(r"^(\s+)-\s+([^#]*)")
    raw: dict[str, str] = {}
    overrides: dict[str, str] = {}
    patterns: list[str] = []
    in_section = False
    # Indent of the `keep_alive_overrides:` key, so its children are attributed
    # to the map rather than read as further ollama.* settings.
    overrides_indent: int | None = None
    # The same for `specialist_patterns:`, whose items may also be flush with it.
    patterns_indent: int | None = None
    lines = iter(text.splitlines())

    def bracketed(opening: str) -> list[str]:
        """The items of a ``[a, b]`` list, read on until the line that closes it."""
        joined = ""
        for part in itertools.chain([opening], lines):
            # As in YAML, only a `#` at the start or after a space is a comment.
            bare = re.sub(r"(?:^|\s)#.*", "", part).strip()
            joined = f"{joined} {bare}".strip()
            if joined.endswith("]"):
                return joined[1:-1].split(",")
        return []

    for line in lines:
        if not in_section:
            if re.match(r"^ollama:\s*(#.*)?$", line):
                in_section = True
            continue
        if line and not line[0].isspace():
            if top_key.match(line):
                break
            continue
        if patterns_indent is not None:
            if line.lstrip().startswith("["):
                patterns.extend(bracketed(line))
                continue
            item = list_item.match(line)
            if item and len(item.group(1)) >= patterns_indent:
                patterns.append(item.group(2))
                continue
        match = entry.match(line)
        if not match:
            continue
        patterns_indent = None
        indent, key, value = len(match.group(1)), match.group(2), match.group(3).strip().strip("\"'")

        if overrides_indent is not None:
            if indent > overrides_indent:
                if value:
                    overrides[key] = value
                continue
            overrides_indent = None  # dedented back out of the map

        if key == "keep_alive_overrides":
            overrides_indent = indent
            continue
        if key == "specialist_patterns":
            patterns_indent = indent
            if value.startswith("["):
                patterns.extend(bracketed(line.split(":", 1)[1]))
            continue
        raw[key] = value

    settings: dict = {}
    try:
        vram_gb = float(raw["vram_gb"])
        # 0 is kept: it is the explicit "do not size by GPU memory", which has
        # to survive parsing to stop detection. A negative budget is a typo.
        if vram_gb >= 0:
            settings["vram_gb"] = vram_gb
    except (KeyError, ValueError):
        pass
    try:
        system_ram_gb = float(raw["system_ram_gb"])
        if system_ram_gb > 0:
            settings["system_ram_gb"] = system_ram_gb
    except (KeyError, ValueError):
        pass
    if raw.get("kv_cache_type") in KV_CACHE_BYTES_PER_ELEMENT:
        settings["kv_cache_type"] = raw["kv_cache_type"]
    try:
        num_parallel = int(raw["num_parallel"])
        if num_parallel > 0:
            settings["num_parallel"] = num_parallel
    except (KeyError, ValueError):
        pass
    # keep_alive is passed through to Ollama verbatim ("30m", "1h", "-1", "600"),
    # so it is deliberately not validated here beyond being non-empty.
    if raw.get("keep_alive"):
        settings["keep_alive"] = raw["keep_alive"]
    if raw.get("preload", "").lower() in {"true", "yes", "1"}:
        settings["preload"] = True
    if raw.get("vendor_settings", "").lower() in {"false", "no", "off", "0"}:
        settings["vendor_settings"] = False
    if raw.get("training_signal"):
        settings["training_signal"] = raw["training_signal"]
    if overrides:
        settings["keep_alive_overrides"] = overrides
    patterns = [bare for bare in (pattern.strip().strip("\"'") for pattern in patterns) if bare]
    if patterns:
        settings["specialist_patterns"] = patterns
    return settings


def is_specialist(name: str, extra_patterns=()) -> bool:
    """Whether ``name`` is a tune for one fixed prompt, kept out of the model list.

    The whole name is matched, ignoring case: ``hf.co/me/fr-model`` is somebody
    else's upload, not one of this owner's tunes.
    """
    return any(fnmatch.fnmatchcase(name.lower(), pattern.lower()) for pattern in (*SPECIALIST_PATTERNS, *extra_patterns))


def resolve_keep_alive(name: str, settings: dict, cli_keep_alive: str | None = None) -> str | None:
    """Resolve a model's ``keep_alive``: CLI > per-model override > global > none.

    Returning None means "write nothing", which leaves the daemon on its own
    5-minute default. That is the pre-existing behavior and stays the default:
    pinning weights in VRAM is a decision about the whole machine, not something
    a config sync should assume.
    """
    if cli_keep_alive:
        return cli_keep_alive
    override = (settings.get("keep_alive_overrides") or {}).get(name)
    if override:
        return override
    return settings.get("keep_alive") or None


def resolve_sizing_settings(cli_vram_gb, cli_kv_cache_type, config_text: str):
    """Resolve (vram_bytes, kv_cache_type) with CLI > config > default precedence."""
    settings = parse_ollama_settings(config_text)
    vram_gb = cli_vram_gb if cli_vram_gb is not None else settings.get("vram_gb")
    kv_cache_type = cli_kv_cache_type or settings.get("kv_cache_type") or DEFAULT_KV_CACHE_TYPE
    vram_bytes = int(vram_gb * 1024**3) if vram_gb and vram_gb > 0 else None
    return vram_bytes, kv_cache_type


def vram_budget_is_configured(cli_vram_gb, settings: dict) -> bool:
    """Whether the operator named a GPU budget — 0 included, which means "off"."""
    return cli_vram_gb is not None or "vram_gb" in settings


# Settings → Models saves the GPU memory under this key in runtime_settings.json
# (deerflow/config/ollama_config.py::VRAM_GB_SETTING_KEY), not in config.yaml.
SETTINGS_VRAM_KEY = "ollama_vram_gb"
SETTINGS_MAX_VRAM_GB = 1024.0


def default_runtime_settings_path() -> Path:
    """Where the Gateway keeps runtime_settings.json, seen from the host.

    Every launch path keeps the DeerFlow home at ``$DEER_FLOW_HOME`` when it is
    set, else ``backend/.deer-flow`` (the Docker stacks bind-mount that same
    directory into the Gateway).
    """
    home = os.environ.get("DEER_FLOW_HOME")
    base = Path(home) if home else Path(__file__).resolve().parent.parent / "backend" / ".deer-flow"
    return base / "runtime_settings.json"


def read_settings_page_vram_gb(path) -> float | None:
    """The GPU memory saved on Settings → Models, or None when none is saved.

    Unreadable or out-of-range values are reported and ignored, so config.yaml
    and detection apply exactly as before the page existed.
    """
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return None
    except (OSError, ValueError) as exc:
        print(f"[ollama-sync] could not read {path} ({exc.__class__.__name__}); ignoring the Settings GPU memory", file=sys.stderr)
        return None
    value = data.get(SETTINGS_VRAM_KEY) if isinstance(data, dict) else None
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not 0 <= value <= SETTINGS_MAX_VRAM_GB:
        print(f"[ollama-sync] ignoring invalid {SETTINGS_VRAM_KEY} in {path}", file=sys.stderr)
        return None
    return float(value)


# The Gateway notes here which models Settings → Models downloaded or deleted since
# the last launch (deerflow/config/pulled_ollama_models.py::PULLED_MODELS_FILENAME).
SETTINGS_MODELS_FILENAME = "ollama-models.json"


def forget_settings_page_models(runtime_settings_path: Path) -> None:
    """Remove that note, which stands beside runtime_settings.json.

    Called once config.yaml says what the daemon said is installed. A note that
    stayed would bring back a model removed with `ollama rm` since, or hide one
    pulled again.
    """
    note = runtime_settings_path.with_name(SETTINGS_MODELS_FILENAME)
    try:
        note.unlink()
    except FileNotFoundError:
        pass
    except OSError as exc:
        print(f"[ollama-sync] could not remove {note} ({exc.__class__.__name__}); delete it, or the model list keeps showing what Settings changed before this launch", file=sys.stderr)


# The GPU this sync detected, for the Gateway, which in a container sees neither the
# card nor that the daemon runs on the same PC. It says with it how a model fits
# (deerflow/config/ollama_config.py::DETECTED_GPU_FILENAME).
DETECTED_GPU_FILENAME = "ollama-gpu.json"


# The daemon that answered last, for the Gateway: Settings → Models says that Ollama
# is off only where it is used, and no entry says so after config.yaml was rebuilt
# (deerflow/config/ollama_config.py::LAST_DAEMON_FILENAME).
LAST_DAEMON_FILENAME = "ollama-daemon.json"


def _leave_note(note: Path, data: dict | None, without_it: str) -> None:
    """Write a note for the Gateway; None removes an older one. *without_it* is what the operator is told."""
    try:
        if data is None:
            note.unlink(missing_ok=True)
            return
        note.parent.mkdir(parents=True, exist_ok=True)
        part = note.with_name(f"{note.name}.part")
        part.write_text(json.dumps(data), encoding="utf-8")
        part.replace(note)
    except OSError as exc:
        print(f"[ollama-sync] could not update {note} ({exc.__class__.__name__}); {without_it}", file=sys.stderr)


def remember_detected_gpu(runtime_settings_path: Path, vram_gb: float | None) -> None:
    """Leave the detected GPU memory beside runtime_settings.json; None removes an older one."""
    _leave_note(
        runtime_settings_path.with_name(DETECTED_GPU_FILENAME),
        None if vram_gb is None else {"vram_gb": vram_gb},
        "Settings → Models may show a wrong fit for a download",
    )


def remember_daemon(runtime_settings_path: Path, base_url: str) -> None:
    """Leave the address the entries got beside runtime_settings.json."""
    _leave_note(
        runtime_settings_path.with_name(LAST_DAEMON_FILENAME),
        {"base_url": base_url},
        "Settings → Models may show nothing while Ollama is off",
    )


def is_loopback_host(url: str) -> bool:
    """Whether ``url`` names this machine by a loopback name or address."""
    hostname = urllib.parse.urlsplit(url).hostname
    return hostname is not None and hostname.lower() in _LOOPBACK_HOSTS


def recorded_query_host(text: str) -> str | None:
    """The daemon the managed entries point at, when it is another machine.

    Read from the first ``base_url`` inside the markers. A loopback or
    host-gateway record names the default host, which has already been asked,
    so it is not a fallback; without the markers nothing is guessed from
    hand-written entries.
    """
    in_block = False
    for line in text.splitlines():
        stripped = line.strip()
        if stripped == BEGIN_MARKER:
            in_block = True
        elif stripped == END_MARKER:
            return None
        elif in_block and stripped.startswith("base_url:"):
            value = stripped.split(":", 1)[1].split("#", 1)[0].strip().strip("\"'")
            hostname = urllib.parse.urlsplit(value).hostname
            if not hostname or is_loopback_host(value) or hostname.lower() == DOCKER_HOST_ALIAS:
                return None
            return normalize_host(value)
    return None


def reach_daemon(host: str, explicit: bool, config_text: str) -> tuple[str, list | None]:
    """Return (host, installed models), trying where the entries point when unasked.

    A launch without OLLAMA_HOST asks localhost — the wrong machine for a
    daemon elsewhere on the network, so every such launch used to skip and the
    entries an earlier OLLAMA_HOST run wrote never refreshed. When nobody named
    a host and localhost does not answer, the host those entries point at (the
    one the Gateway is already calling) is asked instead. An explicit
    OLLAMA_HOST or --host is the operator's word and is never second-guessed.
    """
    installed = fetch_tags(host)
    if installed is not None or explicit:
        return host, installed
    recorded = recorded_query_host(config_text)
    if recorded is None or recorded == host:
        return host, None
    installed = fetch_tags(recorded)
    if installed is None:
        return host, None
    return recorded, installed


def _load_vram_detector():
    """Return ``scripts/wizard/steps/ollama.py::detect_dedicated_vram_gb``, or None.

    One detector, shared with ``make setup`` and the GPU arbiter, rather than a
    second copy that drifts from it. The launch scripts run this file from
    ``scripts/``, so the plain import works there; a tool that loads it by path
    has ``scripts/`` off ``sys.path``, so it is appended (never prepended, so it
    cannot shadow anything) before giving up.
    """
    try:
        from wizard.steps.ollama import detect_dedicated_vram_gb
    except ImportError:
        scripts_dir = str(Path(__file__).resolve().parent)
        if scripts_dir not in sys.path:
            sys.path.append(scripts_dir)
        try:
            from wizard.steps.ollama import detect_dedicated_vram_gb
        except ImportError:
            return None
    return detect_dedicated_vram_gb


def detect_local_vram_gb(host: str) -> tuple[float, str] | None:
    """(GiB, source) of this machine's dedicated GPUs, when the daemon runs here.

    Only for a loopback query host: a daemon on another machine is served by
    that machine's GPU, which nothing here can measure. Dedicated GPUs only —
    unified memory is shared with the OS and its apps, so taking all of it for
    KV cache is not free the way spare VRAM is. Never raises: a failed
    detection is the flat cap, exactly the behavior before detection existed.
    """
    if not is_loopback_host(host):
        return None
    detect = _load_vram_detector()
    if detect is None:
        return None
    try:
        detected = detect()
    except Exception:
        return None
    if not detected or not detected[0] or detected[0] <= 0:
        return None
    return detected


def resolve_num_parallel(cli_num_parallel, settings: dict) -> int:
    """Resolve the daemon's concurrent-slot count: CLI > config > 1.

    Kept separate from :func:`resolve_sizing_settings` because it is not only a
    sizing input — a caller may want to report how many chats can generate at
    once without computing a context window at all.
    """
    for candidate in (cli_num_parallel, settings.get("num_parallel")):
        try:
            value = int(candidate)
        except (TypeError, ValueError):
            continue
        if value > 0:
            return value
    return DEFAULT_NUM_PARALLEL


def effective_num_ctx_cap(explicit_cap: int | None, vram_limit: int | None) -> int:
    """Cap precedence: explicit ``--num-ctx-cap`` > VRAM sizing (cap off) > flat default.

    The flat DEFAULT_NUM_CTX_CAP exists to protect a GPU of *unknown* size from a
    128K-native model; once a per-model VRAM estimate exists it subsumes that
    job, so the flat cap is disabled rather than fighting the better number.
    """
    if explicit_cap is not None:
        return explicit_cap
    if vram_limit is not None:
        return 0
    return DEFAULT_NUM_CTX_CAP


def resolve_num_ctx(native: int | None, cap: int = DEFAULT_NUM_CTX_CAP, vram_limit: int | None = None) -> int | None:
    """Resolve the ``num_ctx`` to write from a model's native context length.

    Returns the native length clamped to ``vram_limit`` (when known) and to
    ``cap`` (``cap <= 0`` disables the clamp), or None when the native length is
    unknown — in which case no ``num_ctx`` is written and Ollama keeps its own
    default.
    """
    if not native or native <= 0:
        return None
    resolved = native
    if vram_limit and vram_limit > 0:
        resolved = min(resolved, vram_limit)
    if cap and cap > 0:
        resolved = min(resolved, cap)
    return resolved


def vram_contention_warning(
    loaded: list,
    vram_bytes: int | None,
    kv_cache_type: str = DEFAULT_KV_CACHE_TYPE,
    num_parallel: int = DEFAULT_NUM_PARALLEL,
) -> str | None:
    """Warn when the two largest local models cannot be resident at once.

    This is the Ultra-mode shape: a local lead plus a local subagent means two
    sets of weights in VRAM simultaneously. Ollama does not fail in that case —
    it evicts one model to load the other, so every delegation pays a full
    reload and the run silently crawls. The sizing math is the same one that
    already computes each model's context window; this just applies it to a pair.

    Returns None when there is nothing to say (no budget configured, fewer than
    two local models, or the pair fits). Never reassigns a model choice — the
    user's picks are theirs, and a warning with real numbers is the useful thing.
    """
    if not vram_bytes or vram_bytes <= 0 or len(loaded) < 2:
        return None

    slots = max(1, num_parallel)

    def _cost(show: dict, weights: int) -> tuple[int, int]:
        """(weights, kv bytes for a modest shared window) for one resident model."""
        per_token = parse_kv_bytes_per_token(show, kv_cache_type)
        # Geometry may be unreadable; weights alone still prove non-coexistence.
        kv = int(per_token * MIN_VRAM_NUM_CTX * slots) if per_token else 0
        return weights or 0, kv

    ranked = sorted(loaded, key=lambda item: item[2] or 0, reverse=True)[:2]
    (name_a, show_a, weights_a), (name_b, show_b, weights_b) = ranked
    wa, ka = _cost(show_a, weights_a)
    wb, kb = _cost(show_b, weights_b)
    needed = wa + ka + wb + kb + VRAM_OVERHEAD_BYTES
    if needed <= vram_bytes:
        return None

    gib = 1024**3
    return (
        f"VRAM contention: {name_a} ({wa / gib:.1f} GiB) + {name_b} ({wb / gib:.1f} GiB) "
        f"need ~{needed / gib:.1f} GiB resident together (weights + a {MIN_VRAM_NUM_CTX}-token KV cache each"
        f"{f' × {slots} parallel slots' if slots > 1 else ''} "
        f"+ {VRAM_OVERHEAD_BYTES / gib:.1f} GiB overhead), but the configured budget is {vram_bytes / gib:g} GiB. "
        f"Running both at once (a local lead with a local subagent) makes Ollama evict and reload between calls. "
        f"Pair a local lead with a smaller local subagent, raise ollama.vram_gb if it understates your GPU, or use q8_0 KV cache."
    )


def offload_capacity_warning(
    loaded: list,
    vram_bytes: int | None,
    system_ram_bytes: int | None,
) -> str | None:
    """Warn when a model's weights exceed VRAM *and* system RAM together.

    Expert offload spills into system RAM; past that there is only the page
    cache, and generation drops from tokens per second to seconds per token as
    weights are read from disk for every token. Ollama does not refuse such a
    model, so nothing else says this out loud.

    Silent unless ``ollama.system_ram_gb`` is configured — the script does not
    guess how much RAM the machine has, and a wrong guess here would either cry
    wolf or miss the case entirely.
    """
    if not vram_bytes or vram_bytes <= 0 or not system_ram_bytes or system_ram_bytes <= 0:
        return None
    budget = vram_bytes + system_ram_bytes
    oversized = [(name, weights) for name, _show, weights in loaded if weights and weights > budget]
    if not oversized:
        return None

    gib = 1024**3
    listed = ", ".join(f"{name} ({weights / gib:.0f} GiB)" for name, weights in oversized)
    return (
        f"Weights exceed memory: {listed} cannot be held in VRAM + system RAM "
        f"({vram_bytes / gib:g} + {system_ram_bytes / gib:g} = {budget / gib:g} GiB). "
        f"Ollama will page the remainder from disk, which costs roughly a hundredfold in tokens/sec. "
        f"Use a smaller quantization of the same model, add system RAM, or run this one as a hosted model instead."
    )


def default_local_model(text: str) -> str | None:
    """Return the Ollama model id of ``models[0]``, or None if it is not local.

    ``models/factory.py`` resolves an unspecified model to ``config.models[0]``,
    so that entry — and only that entry — is the one worth preloading. Warming a
    different local model would heat the wrong weights and evict the right ones.
    """
    lines = text.splitlines()
    try:
        start, end = find_models_section(lines)
    except SystemExit:
        return None
    except Exception:
        return None

    entry_re = re.compile(r"^\s*-\s+(.*)$")
    first: dict[str, str] = {}
    seen_entry = False
    for line in lines[start + 1 : end]:
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        match = entry_re.match(line)
        if match:
            if seen_entry:
                break  # only models[0] matters
            seen_entry = True
            stripped = match.group(1).strip()
        elif not seen_entry:
            continue
        if ":" in stripped:
            key, _, value = stripped.partition(":")
            first.setdefault(key.strip(), value.strip().strip("\"'"))

    if "ollama" not in first.get("use", "").lower():
        return None
    return first.get("model") or first.get("name") or None


def _post_json(url: str, payload: dict, timeout: float) -> bool:
    data = json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:  # noqa: S310 - fixed loopback/daemon URL
            response.read()
        return True
    except (urllib.error.URLError, OSError, TimeoutError):
        return False


def preload_model(host: str, name: str, keep_alive: str | None = None, timeout: float = 300.0, post=_post_json) -> bool:
    """Load a model's weights into VRAM without generating a token.

    Ollama's ``/api/generate`` with an empty prompt is the documented load-only
    request. Best-effort: a daemon that is down, slow, or busy returns False and
    the caller carries on — a warm cache is an optimization, never a precondition.
    """
    payload: dict = {"model": name, "prompt": ""}
    if keep_alive:
        payload["keep_alive"] = keep_alive
    return post(f"{normalize_host(host)}/api/generate", payload, timeout)


def may_preload(settings: dict) -> bool:
    """False, and a line that says so, while FrontalRobotomy trains on the card (docs/guide/training-signal.md).

    Loading a model then takes the memory of a training that has run for hours.
    Unlike the Gateway this looks only at who is named and not at the lock: a
    name that a crashed training left behind costs a warm start, nothing else.
    """
    signal = (os.environ.get("DEER_FLOW_TRAINING_LOCK") or os.environ.get("DEER_FLOW_TRAINING_SIGNAL") or settings.get("training_signal") or "").strip()
    if not signal:
        return True
    try:
        if signal.startswith(("http://", "https://")):
            with urllib.request.urlopen(signal, timeout=2.0) as response:  # noqa: S310 - the operator's own setting
                text = json.loads(response.read())["holder"] or ""
        else:
            text = Path(signal).read_text(encoding="utf-8", errors="replace")
    except Exception:  # noqa: BLE001 - a signal that cannot be read means "no training", as in the Gateway
        return True
    if not text.startswith("training "):
        return True
    print(f"[ollama-sync] not preloading: {text.splitlines()[0][:200]}", file=sys.stderr)
    return False


def render_entry(
    name: str,
    caps: list,
    base_url: str = DEFAULT_HOST,
    num_ctx: int | None = None,
    keep_alive: str | None = None,
    size_bytes: int | None = None,
    kv_bytes_per_token: float | None = None,
    tuning: dict | None = None,
    indent: str = INDENT,
) -> str:
    """Render a single Ollama model entry as YAML at ``indent`` (2 spaces by default).

    When ``num_ctx`` is known, the entry pins the context window and keeps the
    ``num_predict`` output budget below it (reserving at least half the window
    for the prompt) so the two options stay consistent.

    The same number is also written as ``context_window``. ``num_ctx`` is a
    provider kwarg — only Ollama reads it — while ``context_window`` is the
    field the rest of the app looks at: the UI's "% context used" indicator and
    the cost-aware routing guard, which skips a model whose window cannot hold
    the prompt. Without it that guard sees ``None`` and short-circuits, so a
    large-document subagent could be routed to a model that cannot hold it —
    exactly the trade the routing config says it refuses to make.

    ``size_bytes`` is the model's on-disk weight size from ``/api/tags`` — the
    same figure this script already costs the KV cache against. It is written so
    the model picker can show how much of the GPU a model occupies before its
    context is allocated, which is what actually decides whether the window the
    entry asks for is affordable next to a second resident model. Presentation
    metadata only: it never reaches the provider client.

    ``kv_bytes_per_token`` is the other half of that footprint — what one context
    token costs in cache — and it is written because the sizing above is the only
    place it is ever computed. With it the Gateway can price a model's *resident*
    size (weights + the cache for the window this entry asks for) at dispatch
    time, which is what the subagent GPU-residency gate admits against; without
    it the runtime sees weights alone and under-counts. A model property rather
    than a plan: it does not go stale when ``num_parallel`` changes. Also never
    reaches the provider client.

    ``tuning`` is :func:`resolve_vendor_settings`; None or an absent key writes
    the same value for every model.
    """
    tuning = tuning or {}
    num_predict = DEFAULT_NUM_PREDICT
    if num_ctx is not None:
        num_predict = max(1, min(DEFAULT_NUM_PREDICT, num_ctx // 2))
    lines = [
        f"{indent}- name: {name}",
        f"{indent}  display_name: {name} (Ollama)",
        f"{indent}  use: langchain_ollama:ChatOllama",
        f"{indent}  model: {name}",
        f"{indent}  base_url: {base_url}",
    ]
    if num_ctx is not None:
        lines.append(f"{indent}  num_ctx: {num_ctx}")
        lines.append(f"{indent}  context_window: {num_ctx}")
    if size_bytes:
        lines.append(f"{indent}  size_bytes: {int(size_bytes)}")
    if kv_bytes_per_token and kv_bytes_per_token > 0:
        # Rounded to the byte: the geometry that produces it is exact, and a
        # bare float would write a 17-digit repr into a hand-edited file.
        lines.append(f"{indent}  kv_bytes_per_token: {round(float(kv_bytes_per_token), 3):g}")
    if keep_alive:
        # ChatOllama forwards keep_alive to the daemon, so the model stays
        # resident between turns instead of paying a cold start per subagent call.
        lines.append(f"{indent}  keep_alive: {keep_alive}")
    lines += [
        f"{indent}  num_predict: {num_predict}",
        f"{indent}  temperature: {tuning.get('temperature', DEFAULT_TEMPERATURE)}",
    ]
    lines += [f"{indent}  {key}: {tuning[key]}" for key in ("top_p", "top_k") if key in tuning]
    if "thinking" in caps:
        effort = tuning.get("effort")
        if effort:
            lowest, highest = effort["levels"][0], effort["levels"][-1]
            aliases = {"minimal": lowest, **dict.fromkeys(HIGHER_EFFORT_LEVELS, highest)}
            # ChatOllama takes the level in the field that otherwise holds true or
            # false, so `path` is `reasoning`. That also means a level is sent when
            # thinking is off: Flash runs at the lowest one. Quoted, because YAML
            # reads a bare off or no as a boolean.
            lines += [
                f"{indent}  reasoning:",
                f"{indent}    thinking: {effort['thinking']}",
                f"{indent}    dialect: ollama",
                f"{indent}    effort:",
                f"{indent}      values: {json.dumps(effort['levels'])}",
                f"{indent}      default: {json.dumps(effort['default'])}",
                f"{indent}      aliases: {json.dumps(aliases)}",
                f"{indent}      path: reasoning",
            ]
        else:
            # Native Ollama API toggles reasoning via reasoning:true (think:true downstream)
            lines.append(f"{indent}  reasoning: true")
        lines.append(f"{indent}  supports_thinking: true")
    if "vision" in caps:
        lines.append(f"{indent}  supports_vision: true")
    if "tools" not in caps:
        # Explicit false signals the UI to grey out the entry for subagent selection.
        lines.append(f"{indent}  supports_tools: false")
    return "\n".join(lines)


def describe_model(
    name: str,
    show: dict,
    size_bytes: int | None,
    settings: dict,
    *,
    vram_bytes: int | None,
    kv_cache_type: str,
    num_parallel: int,
    num_ctx_cap: int | None = None,
    keep_alive: str | None = None,
    vendor_settings: bool = True,
) -> tuple:
    """What the entry of one installed model says, as the tuple :func:`render_model` takes.

    ``show`` is its /api/show payload and ``settings`` the ``ollama:`` section.
    The Gateway calls this too, for a model downloaded in Settings → Models
    (backend/app/gateway/ollama_models.py), so its entry is the one the next
    launch writes.
    """
    vram_limit = vram_num_ctx_limit(show, size_bytes, vram_bytes, kv_cache_type, num_parallel)
    return (
        name,
        parse_capabilities(show),
        resolve_num_ctx(parse_context_length(show), cap=effective_num_ctx_cap(num_ctx_cap, vram_limit), vram_limit=vram_limit),
        resolve_keep_alive(name, settings, keep_alive),
        size_bytes,
        # Written whether or not a VRAM budget is configured: the Gateway needs
        # it to cost residency, and a card whose size is unknown today may be
        # declared tomorrow without another /api/show round trip.
        parse_kv_bytes_per_token(show, kv_cache_type),
        resolve_vendor_settings(name, show) if vendor_settings else None,
    )


def render_model(entry: tuple, base_url: str = DEFAULT_HOST, indent: str = INDENT) -> str:
    """Render one (name, caps, num_ctx, keep_alive, size_bytes, kv_bytes_per_token, tuning).

    Everything after ``caps`` may be left off the end, so callers with shorter
    tuples keep working.
    """
    name, caps, *tail = entry
    return render_entry(name, caps, base_url, **dict(zip(("num_ctx", "keep_alive", "size_bytes", "kv_bytes_per_token", "tuning"), tail)), indent=indent)


def check_duplicate_top_level_keys(text: str, path) -> None:
    """Abort when a top-level YAML key appears twice.

    YAML last-key-wins would make this script edit a `models:` section the
    application never sees (and would silently mask a corrupted config, e.g.
    two `sandbox:` blocks). Pure-text scan on purpose — this script runs under
    plain python3 with no PyYAML; the message format matches the shared loader
    in backend/packages/harness/deerflow/config/yaml_guard.py.
    """
    top_key = re.compile(r"^([A-Za-z_][\w-]*):")
    seen: dict[str, int] = {}
    for lineno, line in enumerate(text.splitlines(), start=1):
        match = top_key.match(line)
        if not match:
            continue
        key = match.group(1)
        if key in seen:
            raise SystemExit(f"ERROR: duplicate top-level key '{key}' in {path}: first defined at line {seen[key]}, duplicated at line {lineno}\nRemove one of the duplicate sections from config.yaml, then retry.")
        seen[key] = lineno


def find_models_section(lines):
    """Return (start, end) indices of the models: block.

    `start` is the line index of `models:`; `end` is the first line after the
    block (i.e., the next top-level YAML key, or len(lines)).
    """
    start = None
    for i, line in enumerate(lines):
        if line.rstrip() == "models:":
            start = i
            break
    if start is None:
        raise SystemExit("ERROR: 'models:' section not found in config.yaml")

    top_key = re.compile(r"^[A-Za-z_][\w-]*:")
    end = len(lines)
    for i in range(start + 1, len(lines)):
        line = lines[i]
        if not line:
            continue
        if line[0].isspace():
            continue
        if line.lstrip().startswith("#"):
            continue
        if top_key.match(line):
            end = i
            break
    return start, end


_LIST_ITEM = re.compile(r"^( *)- ")
_ITEM_NAME = re.compile(r"""^\s*(?:- )?name:\s*(['"]?)(.+?)\1\s*$""")


def list_indent(section: list) -> str:
    """The indentation of the models list's items, or INDENT if it has none.

    A config re-dumped by an older config-upgrade has its items flush with
    ``models:``; a block written at two spaces after them does not parse.
    """
    for line in section:
        match = _LIST_ITEM.match(line)
        if match:
            return match.group(1)
    return INDENT


def drop_stale_generated_items(section: list, names: set, indent: str) -> tuple[list, list]:
    """Remove unmarked entries this script wrote for ``names``; return (lines, dropped).

    Only an item carrying render_entry's own signature is removed — its
    ``use: langchain_ollama:ChatOllama`` and ``display_name: <name> (Ollama)``
    — so a hand-written entry that happens to share a model tag is kept.

    An item runs from its ``- `` line through the lines indented deeper than
    it; a comment or item at its own level ends it. Blank lines after the
    item's last line stay, so the surrounding layout does not shift.
    """
    kept, dropped = [], []
    i = 0
    while i < len(section):
        line = section[i]
        if not (line.startswith(f"{indent}- ") and not line.startswith(f"{indent}  ")):
            kept.append(line)
            i += 1
            continue
        j = i + 1
        last = i
        while j < len(section) and (not section[j].strip() or section[j].startswith(f"{indent} ")):
            if section[j].strip():
                last = j
            j += 1
        item = section[i : last + 1]
        stripped = {entry.strip().removeprefix("- ") for entry in item}
        name = next((m.group(2) for m in map(_ITEM_NAME.match, item) if m), None)
        if name in names and "use: langchain_ollama:ChatOllama" in stripped and f"display_name: {name} (Ollama)" in stripped:
            dropped.append(name)
        else:
            kept.extend(item)
        kept.extend(section[last + 1 : j])
        i = j
    return kept, dropped


def sync(text: str, models: list, base_url: str = DEFAULT_HOST, removed: frozenset[str] = frozenset()) -> str:
    """Return updated config text with the managed block regenerated.

    ``removed`` names models that are installed but get no entry (specialists).
    The block is rebuilt without them anyway; the names matter only when the
    markers are gone and their old entries stand unmarked in the list.
    """
    lines = text.splitlines()
    start, end = find_models_section(lines)

    # Strip any existing managed block inside [start+1, end)
    section = lines[start + 1 : end]
    indent = list_indent(section)
    new_section = []
    in_managed = False
    had_markers = False
    for line in section:
        s = line.strip()
        if s == BEGIN_MARKER:
            in_managed = True
            had_markers = True
            continue
        if in_managed:
            if s == END_MARKER:
                in_managed = False
            continue
        new_section.append(line)

    # Markers gone (a re-dump that dropped comments) means the entries they
    # fenced are still here, unmarked. Replace the ones about to be written
    # rather than duplicate them, and take out the ones that get no entry; with
    # the markers intact, anything outside them is the operator's and is never
    # touched.
    if not had_markers and (models or removed):
        new_section, dropped = drop_stale_generated_items(new_section, {entry[0] for entry in models} | removed, indent)
        replaced = [name for name in dropped if name not in removed]
        if replaced:
            print(f"[ollama-sync] ollama-sync markers were missing; replaced {len(replaced)} unmarked entr{'y' if len(replaced) == 1 else 'ies'} of the same name: {', '.join(replaced)}", file=sys.stderr)
        taken_out = [name for name in dropped if name in removed]
        if taken_out:
            print(f"[ollama-sync] ollama-sync markers were missing; removed {len(taken_out)} unmarked specialist entr{'y' if len(taken_out) == 1 else 'ies'}: {', '.join(taken_out)}", file=sys.stderr)

    # Trim trailing blank lines from the section
    while new_section and not new_section[-1].strip():
        new_section.pop()

    # Append the fresh managed block (only if there are models to write)
    if models:
        new_section.append("")
        new_section.append(f"{indent}{BEGIN_MARKER}")
        new_section.extend(render_model(entry, base_url, indent) for entry in models)
        new_section.append(f"{indent}{END_MARKER}")

    new_section.append("")  # blank separator before next top-level key

    final = lines[: start + 1] + new_section + lines[end:]
    out = "\n".join(final)
    if text.endswith("\n") and not out.endswith("\n"):
        out += "\n"
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    repo_root = Path(__file__).resolve().parent.parent
    ap.add_argument("--config", default=str(repo_root / "config.yaml"))
    ap.add_argument("--host", default=DEFAULT_HOST, help=f"Ollama endpoint to query (default: {DEFAULT_HOST}; OLLAMA_HOST env wins)")
    ap.add_argument("--base-url", default=None, help="base_url written into each entry (default: the query host). Wins over --container.")
    ap.add_argument("--container", action="store_true", help=f"Rewrite a loopback query host to {DOCKER_HOST_ALIAS} for the written base_url (Docker launch paths)")
    ap.add_argument("--num-ctx-cap", type=int, default=None, help=f"Hard cap for the written num_ctx (default: {DEFAULT_NUM_CTX_CAP}, or the VRAM-based estimate when a VRAM budget is configured; 0 = uncapped)")
    ap.add_argument("--vram-gb", type=float, default=None, help="GPU memory budget in GiB for per-model context sizing (default: `ollama.vram_gb` in config.yaml; unset = flat cap only)")
    ap.add_argument(
        "--system-ram-gb",
        type=float,
        default=None,
        help="System RAM in GiB that Ollama's offloaded layers can spill into (default: `ollama.system_ram_gb` in config.yaml). Only used to warn when a model's weights exceed VRAM + RAM and would page from disk.",
    )
    ap.add_argument(
        "--kv-cache-type",
        choices=sorted(KV_CACHE_BYTES_PER_ELEMENT),
        default=None,
        help="KV-cache quantization assumed by the sizing (default: `ollama.kv_cache_type` in config.yaml, else f16). Must match the daemon's OLLAMA_KV_CACHE_TYPE to be accurate.",
    )
    ap.add_argument(
        "--num-parallel",
        type=int,
        default=None,
        help="How many requests the daemon serves per model at once, i.e. its OLLAMA_NUM_PARALLEL (default: `ollama.num_parallel` in config.yaml, else 1). Each slot gets its own KV cache, so this divides the sized num_ctx.",
    )
    ap.add_argument(
        "--no-vendor-settings",
        action="store_true",
        help=f"Write temperature {DEFAULT_TEMPERATURE} and `reasoning: true` for every model instead of the vendor's sampling and the model's effort levels (also `ollama.vendor_settings: false` in config.yaml)",
    )
    ap.add_argument("--keep-alive", default=None, help="How long the daemon keeps each model resident (e.g. 30m, 1h, -1 for never unload). Default: `ollama.keep_alive` in config.yaml; unset leaves Ollama's own 5-minute default.")
    ap.add_argument(
        "--preload-only",
        action="store_true",
        help="Skip the config sync; just load the default local model (models[0]) into VRAM so the first turn is not a cold start. No-op unless `ollama.preload: true` or --preload is set.",
    )
    ap.add_argument("--preload", action="store_true", help="Preload the default local model after syncing (overrides `ollama.preload`)")
    ap.add_argument(
        "--runtime-settings",
        default=None,
        help="runtime_settings.json holding the GPU memory saved on Settings → Models (default: $DEER_FLOW_HOME/runtime_settings.json, else backend/.deer-flow/)",
    )
    ap.add_argument("--dry-run", action="store_true", help="Print result to stdout, do not write")
    ap.add_argument("--verbose", action="store_true")
    args = ap.parse_args()

    config_path = Path(args.config)
    if not config_path.exists():
        raise SystemExit(f"ERROR: config not found at {config_path}")
    original = config_path.read_text()
    check_duplicate_top_level_keys(original, config_path)
    # Settings → Models beats config.yaml; only an explicit --vram-gb beats it.
    runtime_settings_path = Path(args.runtime_settings or default_runtime_settings_path())
    vram_source = "--vram-gb"
    if args.vram_gb is None:
        saved_vram_gb = read_settings_page_vram_gb(runtime_settings_path)
        if saved_vram_gb is not None:
            args.vram_gb = saved_vram_gb
            vram_source = "Settings → Models"
    vram_bytes, kv_cache_type = resolve_sizing_settings(args.vram_gb, args.kv_cache_type, original)
    settings = parse_ollama_settings(original)
    num_parallel = resolve_num_parallel(args.num_parallel, settings)

    host = normalize_host(os.environ.get("OLLAMA_HOST") or args.host)
    host_is_explicit = bool(os.environ.get("OLLAMA_HOST")) or normalize_host(args.host) != normalize_host(DEFAULT_HOST)

    # ── Preload-only: warm the default local model, touch nothing else ───────
    # Split out so a launch script can background it: loading weights can take
    # tens of seconds, which must not sit in front of the stack starting.
    if args.preload_only:
        if not (args.preload or settings.get("preload")):
            return 0
        name = default_local_model(original)
        if not name:
            if args.verbose:
                print("[ollama-sync] default model is not an Ollama entry; nothing to preload", file=sys.stderr)
            return 0
        if not may_preload(settings):
            return 0
        keep_alive = resolve_keep_alive(name, settings, args.keep_alive)
        if preload_model(host, name, keep_alive):
            print(f"[ollama-sync] preloaded {name}" + (f" (keep_alive={keep_alive})" if keep_alive else ""), file=sys.stderr)
        elif args.verbose:
            print(f"[ollama-sync] could not preload {name} (daemon unreachable or busy); continuing", file=sys.stderr)
        return 0

    asked_host = host
    host, installed = reach_daemon(host, host_is_explicit, original)
    base_url = resolve_base_url(host, args.base_url, args.container)
    if args.verbose:
        if host != asked_host:
            print(f"[ollama-sync] {asked_host} did not answer; using {host}, where the synced entries point (set OLLAMA_HOST to choose)", file=sys.stderr)
        print(f"[ollama-sync] querying {host}; writing base_url {base_url}", file=sys.stderr)

    if installed is None:
        if args.verbose:
            print(f"[ollama-sync] {host} unreachable; skipping (no changes)", file=sys.stderr)
        return 0

    # Before anything reads the list: a specialist is not asked about, not sized,
    # not preloaded and not counted against the GPU next to a chat model.
    specialists = frozenset(model["name"] for model in installed if is_specialist(model["name"], settings.get("specialist_patterns", ())))
    installed = [model for model in installed if model["name"] not in specialists]
    if specialists and args.verbose:
        print(f"[ollama-sync] kept out of the model list (specialists): {', '.join(sorted(specialists))}", file=sys.stderr)

    # Detected only once the daemon answers, and only when no budget was named:
    # an explicit `ollama.vram_gb` (0 included) is the operator's word.
    if args.vram_gb is None:
        vram_source = "ollama.vram_gb"
    detects = vram_bytes is None and not vram_budget_is_configured(args.vram_gb, settings)
    detected = detect_local_vram_gb(host) if detects else None
    if detected:
        vram_bytes = int(detected[0] * 1024**3)
        vram_source = f"detected via {detected[1]}"
    if args.verbose:
        if vram_bytes:
            print(
                f"[ollama-sync] sizing num_ctx for {vram_bytes / 1024**3:.1f} GiB VRAM ({vram_source}; kv_cache_type={kv_cache_type}, num_parallel={num_parallel})",
                file=sys.stderr,
            )
        else:
            cap = effective_num_ctx_cap(args.num_ctx_cap, None)
            if vram_budget_is_configured(args.vram_gb, settings):
                reason = f"GPU sizing is off ({vram_source}: 0)"
            elif not is_loopback_host(host):
                reason = f"Ollama at {host} is on another machine, so its GPU cannot be detected from here; set that machine's GPU memory in Settings → Models (or ollama.vram_gb)"
            else:
                reason = "no NVIDIA/AMD GPU detected; set the GPU memory in Settings → Models (or ollama.vram_gb) to size each model"
            print(f"[ollama-sync] num_ctx capped at {cap or 'native'}: {reason}", file=sys.stderr)

    # The daemon is up, so entries will be written — check they will actually
    # be reachable from the containers that read them (best-effort, warn only).
    if args.container:
        warning = container_ollama_warning(base_url)
        if warning:
            print(f"[ollama-sync] {warning}", file=sys.stderr)

    use_vendor_settings = settings.get("vendor_settings", True) and not args.no_vendor_settings
    models = []
    resident = []
    for installed_model in installed:
        name, size_bytes = installed_model["name"], installed_model.get("size")
        show = fetch_show(host, name)
        entry = describe_model(
            name,
            show,
            size_bytes,
            settings,
            vram_bytes=vram_bytes,
            kv_cache_type=kv_cache_type,
            num_parallel=num_parallel,
            num_ctx_cap=args.num_ctx_cap,
            keep_alive=args.keep_alive,
            vendor_settings=use_vendor_settings,
        )
        models.append(entry)
        resident.append((name, show, size_bytes))
        if args.verbose:
            _, caps, num_ctx, keep_alive, *_ = entry
            vram_limit = vram_num_ctx_limit(show, size_bytes, vram_bytes, kv_cache_type, num_parallel)
            ctx_note = num_ctx if num_ctx is not None else "unknown (Ollama default)"
            vram_note = f"  vram_limit={vram_limit}" if vram_limit is not None else ""
            keep_note = f"  keep_alive={keep_alive}" if keep_alive else ""
            print(f"  - {name}  caps={caps}  num_ctx={ctx_note}{vram_note}{keep_note}", file=sys.stderr)

    # A local lead with a local subagent means two sets of weights resident at
    # once. Warn with the numbers rather than silently reassigning a model.
    contention = vram_contention_warning(resident, vram_bytes, kv_cache_type, num_parallel)
    if contention:
        print(f"[ollama-sync] {contention}", file=sys.stderr)

    # Offload spills into system RAM; past that it spills onto disk, which is
    # the difference between a slow model and an unusable one.
    system_ram_gb = args.system_ram_gb if args.system_ram_gb is not None else settings.get("system_ram_gb")
    system_ram_bytes = int(system_ram_gb * 1024**3) if system_ram_gb and system_ram_gb > 0 else None
    capacity = offload_capacity_warning(resident, vram_bytes, system_ram_bytes)
    if capacity:
        print(f"[ollama-sync] {capacity}", file=sys.stderr)

    # Tool-capable first, then alphabetical (matches dropdown order in UI)
    models.sort(key=lambda m: (0 if "tools" in m[1] else 1, m[0]))

    updated = sync(original, models, base_url=base_url, removed=specialists)

    if args.dry_run:
        sys.stdout.write(updated)
        return 0

    remember_daemon(runtime_settings_path, base_url)
    if detects:
        remember_detected_gpu(runtime_settings_path, detected[0] if detected else None)

    if updated == original:
        if args.verbose:
            print("[ollama-sync] no changes", file=sys.stderr)
        forget_settings_page_models(runtime_settings_path)
        return 0

    config_path.write_text(updated)
    forget_settings_page_models(runtime_settings_path)
    print(f"[ollama-sync] updated {config_path} with {len(models)} Ollama model(s)", file=sys.stderr)

    if args.preload or settings.get("preload"):
        name = default_local_model(updated)
        if name and may_preload(settings) and preload_model(host, name, resolve_keep_alive(name, settings, args.keep_alive)):
            print(f"[ollama-sync] preloaded {name}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
