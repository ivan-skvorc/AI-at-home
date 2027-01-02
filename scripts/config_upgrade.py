#!/usr/bin/env python3
"""Upgrade config.yaml to match config.example.yaml.

Called by scripts/config-upgrade.sh (which resolves the file locations and the
Python environment). Kept as a real module — not inline shell Python — so the
behavior is unit-testable (backend/tests/test_config_upgrade_script.py).

Behavior:
1. Refuses to touch a config.yaml with duplicate keys (names the key and both
   line numbers) — PyYAML's last-key-wins would otherwise silently drop the
   first occurrence during the merge.
2. Runs version-specific text migrations (value replacements/renames).
3. Merges missing fields from the example into the user config. The merge is
   dict-based and only ever *adds missing keys* — it never appends a section
   that already exists.
4. Idempotent: exits without writing when the config is already at the example
   version. When only the version stamp changes (no migrations, no new keys),
   the version line is rewritten in place so user comments survive; a full
   structural re-dump happens only when new keys must be inserted.
5. The re-dump indents lists under their key and carries the ollama-sync block
   (scripts/sync-ollama-models.py) through verbatim, markers included — the
   one set of comments a later launch depends on.
6. Backs up config.yaml to config.yaml.bak before any write.
"""

from __future__ import annotations

import copy
import importlib.util
import json
import os
import platform
import re
import secrets
import shutil
import sys
from collections.abc import Callable
from pathlib import Path

import yaml

# ── Migrations ───────────────────────────────────────────────────────────────
# Each migration targets a specific version upgrade.
# 'replacements': list of (old_string, new_string) applied to the raw YAML text.
#   This handles value changes that a dict merge cannot catch.
# 'text_transform': callable(raw_text) -> (raw_text, changes), applied after the
#   replacements. For a value change scoped to one line that a plain replacement
#   cannot find safely; like 'replacements', it keeps the user's comments.
# 'data_transform': callable applied to the parsed config after text migrations.
#   For moves a text replacement cannot express (a key changing owner).

RAGFLOW_PROVIDER_KEYS = (
    "base_url",
    "api_key",
    "timeout",
    "page_size",
    "similarity_threshold",
    "vector_similarity_weight",
    "top_k",
    "max_chars_per_chunk",
    "max_total_chars",
)


def migrate_knowledge_provider_settings(data):
    """Move legacy RAGFlow settings to the provider tool, off the generic block."""
    knowledge_base = data.get("knowledge_base")
    tools = data.get("tools")
    target = None
    has_configured_knowledge_tool = False
    if isinstance(tools, list):
        has_configured_knowledge_tool = any(isinstance(tool, dict) and tool.get("group") == "knowledge" for tool in tools)
        target = next(
            (tool for tool in tools if isinstance(tool, dict) and tool.get("name") == "knowledge_search" and tool.get("use") == "deerflow.community.ragflow.tools:knowledge_search_tool"),
            None,
        )

    changes = []
    # Before the capability gate shipped, a tools-only knowledge configuration
    # was valid and enabled by the presence of the provider tool itself. Preserve
    # that provider-neutral behavior when the merge adds the example's
    # ``enabled: false`` gate. Explicit operator values still win.
    if not isinstance(knowledge_base, dict):
        if not has_configured_knowledge_tool:
            return changes
        knowledge_base = data["knowledge_base"] = {"enabled": True}
        changes.append("knowledge_base.enabled set to true (preserved configured knowledge tools)")

    if "enabled" not in knowledge_base and has_configured_knowledge_tool:
        knowledge_base["enabled"] = True
        changes.append("knowledge_base.enabled set to true (preserved configured knowledge tools)")

    for key in RAGFLOW_PROVIDER_KEYS:
        if key not in knowledge_base:
            continue
        if target is None:
            changes.append(f"knowledge_base.{key} removed (no RAGFlow knowledge_search tool configured)")
        elif key in target:
            changes.append(f"knowledge_base.{key} removed (tools.knowledge_search.{key} preserved)")
        else:
            target[key] = knowledge_base[key]
            changes.append(f"knowledge_base.{key} -> tools.knowledge_search.{key}")
        del knowledge_base[key]
    return changes


def migrate_pii_token_secret(data):
    """Persist a random token_secret for enabled redaction that has none.

    token_secret became mandatory whenever ``pii_redaction`` is enabled
    (upstream v47), so a config that enabled redaction without one fails
    startup validation after the upgrade. The ``.bak`` taken before writing
    covers the original file.
    """
    pii = data.get("pii_redaction")
    changes = []
    if not isinstance(pii, dict) or not pii.get("enabled"):
        return changes
    secret = pii.get("token_secret")
    if isinstance(secret, str) and secret.strip():
        return changes
    pii["token_secret"] = secrets.token_urlsafe(32)
    changes.append("pii_redaction.token_secret generated (required for enabled redaction; a random value was persisted to config.yaml)")
    return changes


def _plugin_identity(record) -> set[str]:
    """Names one ``plugins:`` record answers to: its name, module and package."""
    if not isinstance(record, dict):
        return set()
    identity = set()
    if isinstance(record.get("name"), str):
        identity.add(f"name:{record['name']}")
    if isinstance(record.get("use"), str):
        identity.add(f"module:{record['use'].split(':', 1)[0]}")
    if isinstance(record.get("package"), str):
        identity.add("package:" + re.sub(r"[-_.]+", "-", record["package"]).lower())
    return identity


def backfill_example_plugins(user: dict, example: dict, names) -> list[str]:
    """Append the example's ``plugins:`` records named in ``names`` that ``user`` lacks.

    For a bundled plugin that ships enabled. ``merge_missing`` is dict-based, so
    a config already listing another extension never receives the record. A
    record that already matches by name, module or package (a manual install,
    a disabled or hand-edited one) is left exactly as it is. Called only from
    the migration that introduced the plugin, so removing the record later
    sticks.
    """
    plugins = user.get("plugins")
    if plugins is None:
        plugins = []
    elif not isinstance(plugins, list):
        return []  # malformed; the Gateway's loader reports it
    added = []
    for record in example.get("plugins") or []:
        if not isinstance(record, dict) or record.get("name") not in names:
            continue
        if any(_plugin_identity(record) & _plugin_identity(existing) for existing in plugins):
            continue
        plugins.append(copy.deepcopy(record))
        added.append(f"plugins[{record['name']}] added (bundled and enabled by default)")
    if added:
        user["plugins"] = plugins
    return added


# Limits the bundled workflows record shipped with in v66, and the extension's
# hard ceilings v67 ships instead (FORK.md §46). Only a value still equal to the
# old shipped one is raised: anything an operator typed stays theirs. The
# per-user Settings → Subagents limits can then use the full range, while still
# only lowering a run.
_WORKFLOW_LIMITS_V66_TO_V67 = {
    "concurrency": (8, 16),
    "global_concurrency": (16, 32),
    "max_calls": (64, 256),
    "timeout_seconds": (3600, 14400),
}


def raise_shipped_workflow_limits(user: dict) -> list[str]:
    """Raise the bundled workflows record's untouched v66 limits to the ceilings."""
    changes = []
    for record in user.get("plugins") or []:
        if not isinstance(record, dict) or not ({"name:workflows", "module:deerflow_extension_workflows", "package:deerflow-extension-workflows"} & _plugin_identity(record)):
            continue
        config = record.get("config")
        if not isinstance(config, dict):
            continue
        for key, (shipped, ceiling) in _WORKFLOW_LIMITS_V66_TO_V67.items():
            if type(config.get(key)) is int and config[key] == shipped:
                config[key] = ceiling
                changes.append(f"plugins[{record.get('name')}].config.{key}: {shipped} -> {ceiling}")
    return changes


# The approval block as versions up to 87 shipped it: written out, switched off, and
# reviewing every tool had it been on (FORK.md, "Calls to MCP servers ask first").
_HITL_APPROVAL_V87 = {
    "enabled": False,
    "tools": [],
    "default_mode": "ask",
    "allowed_modes": ["ask", "auto"],
    "review_unknown_tools": True,
    "allow_tools": [],
    "deny_tools": [],
    "always_ask_tools": [],
    "reviewer_model": None,
    "reviewer_timeout_seconds": 30,
    "reviewer_max_input_bytes": 65536,
    "max_payload_bytes": 524288,
    "child_approval_timeout_seconds": 300,
    "non_interactive": "deny",
    "max_actions": 32,
}


def _write_out_approval_defaults(block: dict) -> list[str]:
    """Keep the meaning of an edited approval block.

    The key merge that follows would fill what the block leaves out from the
    example, whose values do not equal the code's defaults: a block that says
    ``enabled: true`` alone reviews every tool, and would stop doing so. And
    ``always_ask_tools`` filled next to the same name in ``allow_tools`` would stop
    the config from loading.
    """
    defaults = {"enabled": False, "review_unknown_tools": True, "review_mcp_tools": False, "always_ask_tools": []}
    missing = [key for key in defaults if key not in block]
    for key in missing:
        block[key] = defaults[key]
    return [f"hitl_approval.{key}: {json.dumps(defaults[key])} (written out to keep what this block does today)" for key in missing]


def switch_on_approval_for_mcp_servers(user: dict) -> list[str]:
    """Turn the untouched v87 approval block into the v88 one: only MCP servers ask.

    Any other block is the operator's and keeps its meaning.
    """
    block = user.get("hitl_approval")
    if not isinstance(block, dict):
        return []  # No block: the key merge adds the shipped one.
    if block == _HITL_APPROVAL_V87:
        block.update(enabled=True, review_unknown_tools=False, review_mcp_tools=True, allow_mcp_servers=[])
        return ["hitl_approval: calls to MCP servers wait for your approval (enabled: true, review_mcp_tools: true, review_unknown_tools: false)"]
    return _write_out_approval_defaults(block)


# The approval block as version 88 shipped it.
_HITL_APPROVAL_V88 = {**_HITL_APPROVAL_V87, "enabled": True, "review_unknown_tools": False, "review_mcp_tools": True, "allow_mcp_servers": []}


def ask_before_an_agent_changes_itself(user: dict) -> list[str]:
    """Give the v88 approval block the two tools that now always ask.

    A list of pre-approved MCP servers does not make a block an edited one: it says
    nothing about other tools. Every other block keeps its meaning.
    """
    block = user.get("hitl_approval")
    if not isinstance(block, dict):
        return []  # No block: the key merge adds the shipped one.
    if {**block, "allow_mcp_servers": []} == _HITL_APPROVAL_V88:
        block["always_ask_tools"] = ["update_agent", "skill_manage"]
        return ["hitl_approval.always_ask_tools: an agent asks before it changes its own instructions or a skill (update_agent, skill_manage)"]
    changes = _write_out_approval_defaults(block)
    unasked = {"update_agent", "skill_manage"} - {*(block["always_ask_tools"] or []), *(block.get("deny_tools") or [])}
    if block["enabled"] and unasked:
        # Not a change, so not returned: the file may need its version line only.
        print(f"NOTE the hitl_approval block was edited and keeps its rules. To be asked before an agent changes itself, add {', '.join(sorted(unasked))} to hitl_approval.always_ask_tools.")
    return changes


# The CAD module (``cad_build``, package ``deerflow-extension-cad``) was retired
# with migration 79 (FORK.md §51 and §58). Its record is matched by module and
# package only: an operator may have given another plugin the name ``cad``.
_RETIRED_CAD_PLUGIN = {"module:deerflow_extension_cad", "package:deerflow-extension-cad"}
_CAD_DESIGN_PLUGIN = {"module:deerflow_extension_cad_design", "package:deerflow-extension-cad-design"}


def remove_retired_cad_plugin(user: dict) -> list[str]:
    """Drop the retired CAD module's record and the design page's unused key.

    The package is no longer shipped, so a record that still names it logs an
    import error on every start (or stops the start when it is marked
    ``required``). The CAD design page no longer keeps OpenSCAD source of its
    own, so ``max_source_bytes`` left its config; the extension still accepts
    and ignores the key, so this is tidying, not a repair.
    """
    plugins = user.get("plugins")
    if not isinstance(plugins, list):
        return []
    changes = []
    kept = []
    for record in plugins:
        if _RETIRED_CAD_PLUGIN & _plugin_identity(record):
            changes.append(f"plugins[{record.get('name')}] removed (the CAD module and cad_build were retired)")
            continue
        kept.append(record)
        config = record.get("config") if _CAD_DESIGN_PLUGIN & _plugin_identity(record) else None
        if isinstance(config, dict) and "max_source_bytes" in config:
            del config["max_source_bytes"]
            changes.append(f"plugins[{record.get('name')}].config.max_source_bytes removed (no longer used)")
    if len(kept) != len(plugins):
        user["plugins"] = kept
    return changes


# Per-thread container mode defaults to the CAD image (FORK.md §58), a superset
# of the stock pinned image that every launch builds locally
# (scripts/sandbox_cad_image.sh). Migration 80 moves an existing install's exact
# stock pin over. The values equal scripts/sandbox_toggle.py's
# AIO_SANDBOX_IMAGE, CAD_SANDBOX_IMAGE, sandbox_network_mode() and
# apple_container_runtime(), copied so that this script, which every launch
# runs, imports nothing else (test_config_upgrade_script.py keeps them equal).
_AIO_PROVIDER = "deerflow.community.aio_sandbox:AioSandboxProvider"
_STOCK_SANDBOX_IMAGE = "ghcr.io/agent-infra/sandbox:1.11.0"
_CAD_SANDBOX_IMAGE = "deerflow-sandbox-cad:local"
_SANDBOX_KEY = re.compile(r"^sandbox:[ \t]*(#.*)?$")
_STOCK_IMAGE_LINE = re.compile(r"^(?P<indent>[ \t]+)image:[ \t]*(?P<quote>[\"']?)" + re.escape(_STOCK_SANDBOX_IMAGE) + r"(?P=quote)(?P<rest>[ \t]*(#.*)?)$")


def sandbox_network_mode(sandbox: object) -> str:
    """The ``network.mode`` of a parsed ``sandbox:`` section; absent means open, as in SandboxNetworkConfig."""
    network = sandbox.get("network") if isinstance(sandbox, dict) else None
    mode = network.get("mode") if isinstance(network, dict) else None
    return "open" if mode is None else str(mode)


def apple_container_runtime(network_mode: str) -> bool:
    """macOS with Apple Container's CLI and an open network mode: the AIO provider
    runs sandboxes there, and a locally built Docker tag is invisible to it. The
    restricted modes (allowlist, isolated) need Docker's networks, so the
    provider uses Docker for them even where the CLI exists."""
    return network_mode == "open" and platform.system() == "Darwin" and shutil.which("container") is not None


def _sandbox_image_line(lines: list[str]) -> int | None:
    """Index of the top-level sandbox section's own ``image:`` line, or None."""
    start = next((i for i, line in enumerate(lines) if _SANDBOX_KEY.match(line.rstrip("\r\n"))), None)
    if start is None:
        return None
    child_indent = None
    found = None
    for i in range(start + 1, len(lines)):
        body = lines[i].rstrip("\r\n")
        stripped = body.lstrip(" \t")
        if not stripped or stripped.startswith("#"):
            continue
        indent = len(body) - len(stripped)
        if indent == 0:
            break
        if child_indent is None:
            child_indent = indent
        if indent == child_indent and stripped.startswith("image:"):
            if found is not None:
                return None
            found = i
    return found


def switch_stock_sandbox_image_to_cad(raw_text: str) -> tuple[str, list[str]]:
    """Point per-thread container mode at the CAD image when it pins the exact stock tag.

    Only the AIO provider in local container mode (no ``base_url``, no
    ``provisioner_url``) whose own ``image:`` is the stock pin changes, and only
    that line's value, so comments and layout survive. A custom image, external
    or provisioner mode, the local sandbox, and a host where Apple Container runs
    this config's sandboxes are left alone. That last test reads the network
    mode of the config being upgraded, because a restricted mode runs on Docker
    even where Apple Container is installed.
    """
    try:
        data = yaml.safe_load(raw_text)
    except yaml.YAMLError:
        return raw_text, []
    sandbox = data.get("sandbox") if isinstance(data, dict) else None
    if not isinstance(sandbox, dict) or sandbox.get("use") != _AIO_PROVIDER or sandbox.get("base_url") or sandbox.get("provisioner_url") or sandbox.get("image") != _STOCK_SANDBOX_IMAGE:
        return raw_text, []
    if apple_container_runtime(sandbox_network_mode(sandbox)):
        return raw_text, []
    lines = raw_text.splitlines(keepends=True)
    index = _sandbox_image_line(lines)
    if index is None:
        return raw_text, []
    body = lines[index].rstrip("\r\n")
    match = _STOCK_IMAGE_LINE.match(body)
    if match is None:
        return raw_text, []
    quote = match.group("quote")
    lines[index] = f"{match.group('indent')}image: {quote}{_CAD_SANDBOX_IMAGE}{quote}{match.group('rest')}" + lines[index][len(body) :]
    return "".join(lines), [f"sandbox.image: {_STOCK_SANDBOX_IMAGE} -> {_CAD_SANDBOX_IMAGE} (it builds itself on the next launch)"]


# Compaction follows a large window (roadmap item 79, FORK.md §45). The shipped
# trigger was a fixed 32,000 tokens and the shipped keep ten messages; the new
# trigger is a ceiling the run model's window lowers (an undeclared window stays
# at 32,000), and the new keep is a token count lowered to half the trigger.
# Migration 81 rewrites only those exact shipped values, line by line, so the
# user's comments survive and any other value stays the user's.
_SUMMARIZATION_KEY = re.compile(r"^summarization:[ \t]*(#.*)?$")
_OLD_STOCK_TRIGGER = {"type": "tokens", "value": 32000}
_OLD_STOCK_KEEP = {"type": "messages", "value": 10}
_NEW_TRIGGER_TOKENS = 150000
_NEW_KEEP_TOKENS = 30000
_OLD_TRIGGER_COMMENT = "# Trigger when token count reaches 32000"
_OLD_KEEP_COMMENT = "# Keep the most recent 10 messages (recommended)"


def _child_block(lines: list[str], section: re.Pattern[str], key: str) -> tuple[int, int] | None:
    """``(first, end)`` lines of a top-level section's ``key:`` child and everything nested under it.

    ``end`` is exclusive; None when the section or the key is missing.
    """
    start = next((i for i, line in enumerate(lines) if section.match(line.rstrip("\r\n"))), None)
    if start is None:
        return None
    child_indent = None
    first = None
    for i in range(start + 1, len(lines)):
        body = lines[i].rstrip("\r\n")
        stripped = body.lstrip(" \t")
        if not stripped or stripped.startswith("#"):
            continue
        indent = len(body) - len(stripped)
        if indent == 0:
            return (first, i) if first is not None else None
        if child_indent is None:
            child_indent = indent
        if indent == child_indent:
            # ``yaml.safe_dump`` (``make setup``) writes a list at its key's own
            # indent: those items belong to the open key, not to a new sibling.
            if first is not None and (stripped == "-" or stripped.startswith(("- ", "-\t"))):
                continue
            if first is not None:
                return first, i
            if re.match(rf"{re.escape(key)}:([ \t]|$)", stripped):
                first = i
    return (first, len(lines)) if first is not None else None


def _rewrite_block_line(lines: list[str], block: tuple[int, int], pattern: re.Pattern[str], new_value: str) -> bool:
    """Rewrite the value of the one non-comment line in *block* that matches *pattern*; False if not exactly one."""
    hits = [i for i in range(block[0] + 1, block[1]) if pattern.match(lines[i].rstrip("\r\n"))]
    if len(hits) != 1:
        return False
    body = lines[hits[0]].rstrip("\r\n")
    match = pattern.match(body)
    lines[hits[0]] = f"{match.group('lead')}{new_value}{match.group('rest')}" + lines[hits[0]][len(body) :]
    return True


def _rewrite_stock_comment(lines: list[str], block: tuple[int, int], old: str, new: str) -> None:
    for i in range(block[0] + 1, block[1]):
        body = lines[i].rstrip("\r\n")
        if body.strip() == old:
            lines[i] = body[: len(body) - len(body.lstrip(" \t"))] + new + lines[i][len(body) :]
            return


def _value_line(key: str, value: object) -> re.Pattern[str]:
    return re.compile(rf"^(?P<lead>[ \t]+(-[ \t]+)?{key}:[ \t]*){re.escape(str(value))}(?P<rest>[ \t]*(#.*)?)$")


def raise_stock_compaction(raw_text: str) -> tuple[str, list[str]]:
    """Move the exact shipped ``summarization`` trigger and keep to the values that follow a large window.

    The trigger changes only when it is the one ``tokens: 32000`` clause the
    example shipped; the keep only when it is ``messages: 10`` and the trigger
    has a ``tokens`` clause, the only kind that lowers a ``tokens`` keep: under
    a messages or fraction trigger 30,000 tokens can cover a small window's
    whole history, and compaction would remove nothing. Each change is
    the value on its own line (and the shipped comment above it), so the rest
    of the file is byte-identical. A layout the lines cannot be found in, such
    as a flow mapping, is left alone: that install keeps today's values.
    """
    try:
        data = yaml.safe_load(raw_text)
    except yaml.YAMLError:
        return raw_text, []
    summarization = data.get("summarization") if isinstance(data, dict) else None
    if not isinstance(summarization, dict):
        return raw_text, []
    lines = raw_text.splitlines(keepends=True)
    changes: list[str] = []

    trigger = summarization.get("trigger")
    if trigger == _OLD_STOCK_TRIGGER or trigger == [_OLD_STOCK_TRIGGER]:
        block = _child_block(lines, _SUMMARIZATION_KEY, "trigger")
        if block is not None and _rewrite_block_line(lines, block, _value_line("value", 32000), str(_NEW_TRIGGER_TOKENS)):
            _rewrite_stock_comment(lines, block, _OLD_TRIGGER_COMMENT, f"# Trigger when token count reaches {_NEW_TRIGGER_TOKENS}: a ceiling the model's window lowers (see config.example.yaml)")
            changes.append(f"summarization.trigger: tokens 32000 -> {_NEW_TRIGGER_TOKENS} (a ceiling: a model with no declared window still compacts at 32,000)")

    clauses = trigger if isinstance(trigger, list) else [trigger]
    has_token_trigger = any(isinstance(clause, dict) and clause.get("type") == "tokens" for clause in clauses)
    if summarization.get("keep") == _OLD_STOCK_KEEP and has_token_trigger:
        block = _child_block(lines, _SUMMARIZATION_KEY, "keep")
        if block is not None:
            candidate = list(lines)
            if _rewrite_block_line(candidate, block, _value_line("type", "messages"), "tokens") and _rewrite_block_line(candidate, block, _value_line("value", 10), str(_NEW_KEEP_TOKENS)):
                _rewrite_stock_comment(candidate, block, _OLD_KEEP_COMMENT, f"# Keep the most recent {_NEW_KEEP_TOKENS} tokens (recommended): at most half the trigger (see config.example.yaml)")
                lines = candidate
                changes.append(f"summarization.keep: messages 10 -> tokens {_NEW_KEEP_TOKENS} (lowered to half the trigger on a small window)")

    if not changes:
        return raw_text, []
    migrated = "".join(lines)
    try:
        result = yaml.safe_load(migrated)
    except yaml.YAMLError:
        return raw_text, []
    # Belt and braces: the rewrite must change exactly the values it names.
    expected = dict(summarization)
    if any(change.startswith("summarization.trigger") for change in changes):
        expected["trigger"] = {"type": "tokens", "value": _NEW_TRIGGER_TOKENS} if isinstance(trigger, dict) else [{"type": "tokens", "value": _NEW_TRIGGER_TOKENS}]
    if any(change.startswith("summarization.keep") for change in changes):
        expected["keep"] = {"type": "tokens", "value": _NEW_KEEP_TOKENS}
    if not isinstance(result, dict) or result.get("summarization") != expected or {k: v for k, v in result.items() if k != "summarization"} != {k: v for k, v in data.items() if k != "summarization"}:
        return raw_text, []
    return migrated, changes


# The stock model blocks are sent an effort (roadmap item 79, F1, F7, F8). The
# six direct Claude blocks and the four direct GPT-6 blocks shipped with no
# `reasoning:` contract, so a mode's effort never reached the API, and the
# Claude blocks kept 32,000 output tokens where Anthropic asks for 64,000 at
# `xhigh` and `max`. A dict merge never enters `models:`, so migration 82
# inserts the contract lines into each block that still holds the shipped
# thinking setup and no effort setting of its own, active or commented between
# the key-sync markers, and leaves every other line and comment where it was.
_ANTHROPIC_CHAT = "langchain_anthropic:ChatAnthropic"
_OPENAI_CHAT = "langchain_openai:ChatOpenAI"
_OPENAI_BASE_URL = "https://api.openai.com/v1"
_ALWAYS_ON_CLAUDE = frozenset({"claude-fable-5-2", "claude-opus-5-6", "claude-opus-5-5", "claude-sonnet-5-6", "claude-sonnet-5-5"})
_STOCK_CLAUDE = _ALWAYS_ON_CLAUDE | {"claude-opus-5", "claude-sonnet-5", "claude-haiku-5-5"}
_CEILING_CLAUDE = frozenset({"claude-opus-5", "claude-haiku-5-5"})
_ALWAYS_REASONING_GPT6 = frozenset({"gpt-6.3-astra", "gpt-6.2-astra", "gpt-6.2-sol"})
_STOCK_GPT6 = _ALWAYS_REASONING_GPT6 | {"gpt-6.1-terra", "gpt-6-luna"}
_ADAPTIVE_THINKING = {"thinking": {"type": "adaptive", "display": "summarized"}}
_OWN_EFFORT_KEYS = ("reasoning", "supports_reasoning_effort", "reasoning_effort", "effort", "output_config", "thinking")
_CLAUDE_OLD_MAX_TOKENS = 32000
_CLAUDE_NEW_MAX_TOKENS = 64000
_CLAUDE_CONTRACT = (
    "reasoning:",
    "  thinking: optional",
    "  dialect: anthropic",
    "  effort:",
    "    path: effort",
    "    values: [low, medium, high, xhigh, max]",
    "    aliases: {minimal: low}",
)
_CLAUDE_CEILING = ("    max_without_thinking: high   # disabled thinking is accepted only at high or below",)
_GPT6_ALWAYS_CONTRACT = (
    "reasoning:",
    "  thinking: required",
    "  dialect: none",
    "  effort:",
    "    values: [low, medium, high, xhigh, max]",
    "    default: medium",
    "    aliases: {minimal: low}",
)
_GPT6_OPTIONAL_CONTRACT = (
    "reasoning:",
    "  thinking: optional",
    "  dialect: none",
    "  effort:",
    "    values: [none, low, medium, high, xhigh, max]",
    "    aliases: {minimal: low}",
    "when_thinking_enabled:",
    "  reasoning_effort: medium",
    "when_thinking_disabled:",
    "  reasoning_effort: none",
)
_CLAUDE_OLD_DISABLED_COMMENTS = (
    "# accepted at effort <= high; DeerFlow sends no effort param, so the API default (high) applies",
    "# accepted at effort <= high; DeerFlow sends no effort param, so the API default (medium) applies",
)
_CLAUDE_NEW_DISABLED_COMMENT = "# accepted at effort <= high; max_without_thinking lowers xhigh and max to high"
# The example's prose above the anthropic key block, before and after.
_CLAUDE_OLD_NOTE = """\
  # Opus 5 / Haiku 5.5 note: they accept `thinking: {type: disabled}` only at reasoning effort
  # `high` or below (400 at `xhigh`/`max`). DeerFlow never sends an effort /
  # `output_config` parameter to ChatAnthropic (`reasoning_effort` is forwarded
  # only for models that set `supports_reasoning_effort`, which these do not), so
  # the API default (`high` on Opus 5, `medium` on Haiku 5.5) applies and the
  # disable path stays legal.
"""
_CLAUDE_NEW_NOTE = """\
  # Effort: each block's `reasoning:` contract sends the mode's effort as
  # `output_config.effort` (Flash low, Reasoning medium, Pro high, Ultra xhigh;
  # `max` only when picked by hand). Haiku 5.5, like Opus 5, accepts
  # `thinking: {type: disabled}` only at effort `high` or below (400 at
  # `xhigh`/`max`), so its `max_without_thinking: high` lowers a higher request
  # while thinking is off. A caller that chooses no effort (titles, summaries,
  # memory, IM channels) sends none, and the API default applies (`high` on Fable
  # 5.2, Opus 5, Sonnet 5 and Sonnet 5.5, `medium` on the others). `max_tokens: 64000`
  # is the room Anthropic asks for at `xhigh` and `max`, where thinking and the
  # answer share one limit.
"""
_MODELS_SECTION = re.compile(r"^models:[ \t]*(#.*)?$")
_ITEM_START = re.compile(r"^( *)-( +)\S")
# One entry, the file's lines, the same lines as the parser sees them, and the entry's span.
_EntryEdit = Callable[[object, list[str], list[str], tuple[int, int]], "tuple[dict[int, list[str]], dict, str] | None"]


def _stock_effort_contract(entry: object) -> tuple[str, ...] | None:
    """The lines a stock Claude or direct GPT-6 entry gains, or None when the entry is not stock."""
    if not isinstance(entry, dict) or entry.get("supports_thinking") is not True or any(key in entry for key in _OWN_EFFORT_KEYS):
        return None
    model = entry.get("model")
    if entry.get("use") == _ANTHROPIC_CHAT and model in _STOCK_CLAUDE:
        disabled = _ADAPTIVE_THINKING if model in _ALWAYS_ON_CLAUDE else {"thinking": {"type": "disabled"}}
        if entry.get("when_thinking_enabled") != _ADAPTIVE_THINKING or entry.get("when_thinking_disabled") != disabled:
            return None
        return _CLAUDE_CONTRACT + (_CLAUDE_CEILING if model in _CEILING_CLAUDE else ())
    if entry.get("use") == _OPENAI_CHAT and model in _STOCK_GPT6 and str(entry.get("base_url", "")).rstrip("/") == _OPENAI_BASE_URL:
        if "when_thinking_enabled" in entry or "when_thinking_disabled" in entry:
            return None
        return _GPT6_ALWAYS_CONTRACT if model in _ALWAYS_REASONING_GPT6 else _GPT6_OPTIONAL_CONTRACT
    return None


def _item_spans(view: list[str], start: int, end: int) -> list[tuple[int, int]] | None:
    """``(first, end)`` line spans of the block-sequence items in ``view[start:end]``; None for any other shape."""
    spans: list[tuple[int, int]] = []
    item_indent = None
    for i in range(start, end):
        stripped = view[i].lstrip(" ")
        if not stripped.strip() or stripped.startswith("#"):
            continue
        indent = len(view[i]) - len(stripped)
        if item_indent is None:
            item_indent = indent
        if indent < item_indent:
            return None
        if indent == item_indent:
            if not (stripped.rstrip() == "-" or stripped.startswith("- ")):
                return None
            if spans:
                spans[-1] = (spans[-1][0], i)
            spans.append((i, end))
    return spans


def _contract_edits(entry: dict, contract: tuple[str, ...], lines: list[str], view: list[str], span: tuple[int, int]) -> tuple[dict[int, list[str]], dict] | None:
    """The line edits that give one stock item its contract, and the entry they make; None when the lines are not found."""
    start = _ITEM_START.match(view[span[0]])
    if start is None:
        return None
    key_indent = " " * (len(start.group(1)) + 1 + len(start.group(2)))
    anchors = [i for i in range(span[0] + 1, span[1]) if view[i].startswith(f"{key_indent}supports_thinking:")]
    if len(anchors) != 1:
        return None
    anchor = anchors[0]
    body = lines[anchor].rstrip("\r\n")
    ending = lines[anchor][len(body) :]
    prefix = body[: body.index("supports_thinking:")]
    inserted = [f"{prefix}{line}" for line in contract]
    edits = {anchor: [body + (ending or "\n"), *(line + (ending or "\n") for line in inserted[:-1]), inserted[-1] + ending]}
    expected = dict(entry)
    expected.update(yaml.safe_load("\n".join(contract)))
    if entry["use"] != _ANTHROPIC_CHAT:
        return edits, expected
    if entry.get("max_tokens") == _CLAUDE_OLD_MAX_TOKENS:
        limit = re.compile(rf"^{key_indent}max_tokens:[ \t]*{_CLAUDE_OLD_MAX_TOKENS}[ \t]*(#.*)?$")
        hits = [i for i in range(span[0] + 1, span[1]) if limit.match(view[i].rstrip("\r\n"))]
        if len(hits) == 1:
            body = lines[hits[0]].rstrip("\r\n")
            match = re.match(rf"^(?P<lead>.*?max_tokens:[ \t]*){_CLAUDE_OLD_MAX_TOKENS}(?P<rest>[ \t]*(#.*)?)$", body)
            if match is not None:
                edits[hits[0]] = [f"{match.group('lead')}{_CLAUDE_NEW_MAX_TOKENS}{match.group('rest')}" + lines[hits[0]][len(body) :]]
                expected["max_tokens"] = _CLAUDE_NEW_MAX_TOKENS
    for i in range(span[0] + 1, span[1]):
        body = lines[i].rstrip("\r\n")
        if view[i].startswith(f"{key_indent}when_thinking_disabled:"):
            for old in _CLAUDE_OLD_DISABLED_COMMENTS:
                if body.endswith(old):
                    edits[i] = [body[: -len(old)] + _CLAUDE_NEW_DISABLED_COMMENT + lines[i][len(body) :]]
    return edits, expected


def _apply_edits(lines: list[str], edits: dict[int, list[str]]) -> list[str]:
    result = list(lines)
    for index in sorted(edits, reverse=True):
        result[index : index + 1] = edits[index]
    return result


def _uncomment_like_the_key_sync(line: str) -> str:
    """scripts/sync-api-key-models.py's ``uncomment_line``, which a commented block must survive."""
    new = re.sub(r"^(\s*)#\s?", r"\1", line, count=1)
    return "" if new.strip() == "" else new


def _edit_model_entries(raw_text: str, key_sync_regions: tuple[str, ...], edit: _EntryEdit) -> tuple[list[str], list[dict], list[str]]:
    """Apply ``edit`` to each active ``models:`` entry and each entry commented between the named key-sync markers.

    ``edit(entry, lines, view, span)`` returns an entry's line edits, the entry they
    must make and a description, or None to leave it alone. Lines are inserted in an
    edited line's own prefix, so a commented block stays a block the key sync can
    uncomment whole. Each pass is checked by parsing: the active ``models:`` must
    become exactly the expected entries, and so must the commented region as the key
    sync would uncomment it; a pass that does not is dropped. Returns the lines, the
    entries that changed as they were, and the descriptions.
    """
    lines = raw_text.splitlines(keepends=True)
    try:
        data = yaml.safe_load(raw_text)
    except yaml.YAMLError:
        return lines, [], []
    if not isinstance(data, dict):
        return lines, [], []
    view = [line.rstrip("\r\n") for line in lines]
    accepted: dict[int, list[str]] = {}
    changed: list[dict] = []
    changes: list[str] = []

    models = data.get("models")
    heads = [i for i, line in enumerate(view) if _MODELS_SECTION.match(line)]
    if isinstance(models, list) and len(heads) == 1:
        end = next((i for i in range(heads[0] + 1, len(view)) if _TOP_LEVEL_KEY.match(view[i])), len(view))
        spans = _item_spans(view, heads[0] + 1, end)
        if spans is not None and len(spans) == len(models):
            edits: dict[int, list[str]] = {}
            expected = list(models)
            edited_entries: list[dict] = []
            described: list[str] = []
            for position, (entry, span) in enumerate(zip(models, spans)):
                found = edit(entry, lines, view, span)
                if found is not None:
                    edits.update(found[0])
                    expected[position] = found[1]
                    edited_entries.append(entry)
                    described.append(f"models: {found[2]}")
            if edits:
                try:
                    result = yaml.safe_load("".join(_apply_edits(lines, edits)))
                except yaml.YAMLError:
                    result = None
                if isinstance(result, dict) and result.get("models") == expected and {k: v for k, v in result.items() if k != "models"} == {k: v for k, v in data.items() if k != "models"}:
                    accepted.update(edits)
                    changed.extend(edited_entries)
                    changes.extend(described)

    for slug in key_sync_regions:
        begin = next((i for i, line in enumerate(view) if f"BEGIN auto-model-config: {slug}" in line), None)
        if begin is None:
            continue
        end = next((i for i in range(begin + 1, len(view)) if f"END auto-model-config: {slug}" in view[i]), None)
        if end is None:
            continue
        region = [_uncomment_like_the_key_sync(line) for line in view]
        try:
            entries = yaml.safe_load("\n".join(region[begin + 1 : end]))
        except yaml.YAMLError:
            continue
        spans = _item_spans(region, begin + 1, end)
        if not isinstance(entries, list) or spans is None or len(spans) != len(entries):
            continue
        edits = {}
        expected = list(entries)
        edited_entries = []
        described = []
        for position, (entry, span) in enumerate(zip(entries, spans)):
            commented = all(not line.strip() or line.lstrip().startswith("#") for line in view[span[0] : span[1]])
            found = edit(entry, lines, region, span) if commented else None
            if found is not None:
                edits.update(found[0])
                expected[position] = found[1]
                edited_entries.append(entry)
                described.append(f"{slug} key block (commented): {found[2]}")
        if not edits:
            continue
        edited = _apply_edits(lines, edits)
        shift = sum(len(replacement) - 1 for index, replacement in edits.items() if index < end)
        try:
            result = yaml.safe_load("\n".join(_uncomment_like_the_key_sync(line.rstrip("\r\n")) for line in edited[begin + 1 : end + shift]))
        except yaml.YAMLError:
            continue
        if result == expected:
            accepted.update(edits)
            changed.extend(edited_entries)
            changes.extend(described)

    return _apply_edits(lines, accepted), changed, changes


def _add_effort_contract(entry: object, lines: list[str], view: list[str], span: tuple[int, int]) -> tuple[dict[int, list[str]], dict, str] | None:
    contract = _stock_effort_contract(entry)
    found = _contract_edits(entry, contract, lines, view, span) if contract else None
    if found is None:
        return None
    sent = "the mode's effort is sent as output_config.effort" if entry["use"] == _ANTHROPIC_CHAT else "the same effort as the managed OpenAI preset"
    return *found, f"{entry.get('name') or entry.get('model')}: reasoning contract added ({sent})"


def add_stock_model_effort_contracts(raw_text: str) -> tuple[str, list[str]]:
    """Give the stock Claude and direct GPT-6 blocks their ``reasoning:`` contract, and the Claude blocks 64,000 output tokens.

    A block qualifies when it still holds the shipped client, model id and
    thinking templates and sets no effort of its own. Its lines are inserted
    right after its ``supports_thinking: true``. A Claude block's limit moves only
    from the shipped 32,000, and its shipped comments are reworded.
    """
    migrated, changed, changes = _edit_model_entries(raw_text, ("anthropic", "openai"), _add_effort_contract)
    if any(entry["use"] == _ANTHROPIC_CHAT for entry in changed):
        migrated = _reword_note(migrated, _CLAUDE_OLD_NOTE, _CLAUDE_NEW_NOTE)
    return "".join(migrated), changes


def _reword_note(lines: list[str], old_note: str, new_note: str) -> list[str]:
    """Swap a note that the example shipped for the current one, whatever the line endings."""
    old = old_note.splitlines()
    bodies = [line.rstrip("\r\n") for line in lines]
    for i in range(len(lines) - len(old) + 1):
        if bodies[i : i + len(old)] == old:
            ending = lines[i + len(old) - 1][len(bodies[i + len(old) - 1]) :] or "\n"
            return lines[:i] + [line + ending for line in new_note.splitlines()] + lines[i + len(old) :]
    return lines


# Grok on an xAI key (roadmap item 79, B4 and F2). The two direct entries shipped on
# Chat Completions, which has no field for Grok's encrypted reasoning, so every tool
# call lost it without an error, and they sent no effort. The live check of 2027-01-01
# showed that api.x.ai takes the reasoning back and which efforts it accepts.
# Migration 87 moves an entry to the Responses client and adds the contract, or leaves
# it whole. The list below is what an entry may set and still move: the shipped keys,
# DeerFlow's own metadata, and the request options that both clients take. Any other
# key keeps the entry where it is, because the OpenAI SDK raises a TypeError on a Chat
# Completions option (`seed`, `stop`, `n`, `logprobs`, `logit_bias`, the penalties) in
# every Responses request, and `extra_body` was written for the other request shape.
_XAI_BASE_URL = "https://api.x.ai/v1"
_GROK_CHAT = "deerflow.models.patched_grok:PatchedChatGrok"
_GROK_CARRIED_SETTINGS = frozenset(
    {
        *("name", "display_name", "description", "aliases", "use", "model", "api_key", "base_url"),
        *("request_timeout", "timeout", "max_retries", "max_tokens", "context_window", "supports_vision", "supports_thinking"),
        *("price", "pricing", "discount", "fallback", "fallbacks", "request_admission"),
        *("temperature", "top_p", "streaming", "stream_usage", "stream_chunk_timeout", "default_headers"),
    }
)
_GROK_CONTRACTS = {
    "grok-4.7": (
        "reasoning:",
        "  thinking: required",
        "  dialect: none",
        "  effort:",
        "    values: [low, medium, high, xhigh]",
        "    default: high",
        "    aliases: {minimal: low, max: xhigh}",
    ),
    "grok-4.3": (
        "reasoning:",
        "  thinking: optional",
        "  dialect: none",
        "  effort:",
        "    values: [none, low, medium, high, xhigh]",
        "    default: low                 # when no effort is named; it wins over when_thinking_enabled",
        "    aliases: {minimal: low, max: xhigh}",
        "when_thinking_enabled:",
        "  reasoning_effort: medium",
        "when_thinking_disabled:",
        "  reasoning_effort: none",
    ),
}
# The end of the example's prose above the xai key block, before and after.
_GROK_OLD_NOTE = """\
  # `use_responses_api`, `store: false` and `include` itself. In an entry added
  # before 2026-12-31, change `use:` by hand; nothing rewrites it.
"""
_GROK_NEW_NOTE = """\
  # `use_responses_api`, `store: false` and `include` itself. Config migration 87
  # moves an entry from before 2026-12-31, unless it sets an effort, a Responses
  # option or a request option of its own.
  # Effort: each block's `reasoning:` contract sends the mode's effort as
  # `reasoning.effort`, with the values api.x.ai took on 2027-01-01 (F2). Grok 4.7
  # always thinks: it refuses `none`, so a call that names no effort (titles,
  # summaries, memory) runs at `high`, as xAI's API does on its own. Grok 4.3 sends
  # `none` with thinking off.
"""


def _move_grok_entry(entry: object, lines: list[str], view: list[str], span: tuple[int, int]) -> tuple[dict[int, list[str]], dict, str] | None:
    """The edits that put one stock xAI entry on the Responses client with its contract."""
    if not isinstance(entry, dict) or entry.get("use") not in (_OPENAI_CHAT, _GROK_CHAT) or entry.get("supports_thinking") is not True:
        return None
    contract = _GROK_CONTRACTS.get(str(entry.get("model")))
    if contract is None or str(entry.get("base_url", "")).rstrip("/") != _XAI_BASE_URL or not entry.keys() <= _GROK_CARRIED_SETTINGS:
        return None
    found = _contract_edits(entry, contract, lines, view, span)
    if found is None:
        return None
    edits, expected = found
    name = entry.get("name") or entry["model"]
    if entry["use"] == _GROK_CHAT:
        return edits, expected, f"{name}: reasoning contract added (the mode's effort is sent as reasoning.effort)"
    client = re.compile(rf"^ *use:[ \t]*([\"']?){re.escape(_OPENAI_CHAT)}\1[ \t]*(#.*)?$")
    hits = [i for i in range(span[0] + 1, span[1]) if client.match(view[i])]
    if len(hits) != 1:
        return None
    edits[hits[0]] = [lines[hits[0]].replace(_OPENAI_CHAT, _GROK_CHAT, 1)]
    return edits, {**expected, "use": _GROK_CHAT}, f"{name}: moved to xAI's Responses API, which keeps Grok's reasoning between tool calls; reasoning contract added"


def move_stock_grok_to_the_responses_api(raw_text: str) -> tuple[str, list[str]]:
    """Move the stock direct xAI entries to ``PatchedChatGrok`` and give them their ``reasoning:`` contract."""
    migrated, changed, changes = _edit_model_entries(raw_text, ("xai",), _move_grok_entry)
    if changed:
        migrated = _reword_note(migrated, _GROK_OLD_NOTE, _GROK_NEW_NOTE)
    return "".join(migrated), changes


# Ultra's helper agents (FORK.md §63): the example shipped three at a time
# (``subagent_runtime.max_running``) and, through a commented-out block, the
# code's six per run (``subagents.max_total_per_run``). Only those exact
# shipped values change, line by line, so the user's comments survive.
_SUBAGENT_RUNTIME_KEY = re.compile(r"^subagent_runtime:[ \t]*(#.*)?$")
_SUBAGENTS_KEY = re.compile(r"^subagents:[ \t]*(#.*)?$")
_OLD_MAX_RUNNING, _NEW_MAX_RUNNING = 3, 6
_OLD_MAX_TOTAL, _NEW_MAX_TOTAL = 6, 18
_OLD_SUBAGENTS_HEADER = "# subagents:"
_OLD_TOTAL_LINES = (
    "#   # Total number of subagent delegations allowed in one lead-agent run.",
    "#   # This is a deterministic backstop against repeated planning checkpoints",
    "#   # launching legal-sized batches forever. The default 6 allows two full",
    "#   # batches at the default concurrency of 3. Valid config range: 1-50.",
    "#   # Per-request runtime context can temporarily override this with",
    "#   # `max_total_subagents`, clamped to the same 1-50 range.",
    "#   max_total_per_run: 6",
)
_NEW_TOTAL_LINES = (
    "  # Total number of subagent delegations allowed in one lead-agent run.",
    "  # This is a deterministic backstop against repeated planning checkpoints",
    "  # launching legal-sized batches forever. The fork ships 18: three full",
    "  # batches (explore, build, review) at max_running 6 (FORK.md §63); without",
    "  # this key the code default is 6. Valid config range: 1-50.",
    "  # Per-request runtime context can temporarily override this with",
    "  # `max_total_subagents`, clamped to the same 1-50 range.",
    "  max_total_per_run: 18",
)


def _section_span(lines: list[str], section: re.Pattern[str]) -> tuple[int, int] | None:
    """``(header, end)`` of the one top-level block section *section* matches; None when absent or repeated."""
    hits = [i for i, line in enumerate(lines) if section.match(line.rstrip("\r\n"))]
    if len(hits) != 1:
        return None
    for i in range(hits[0] + 1, len(lines)):
        body = lines[i].rstrip("\r\n")
        if body and not body.startswith((" ", "\t", "#")):
            return hits[0], i
    return hits[0], len(lines)


def _child_indent(lines: list[str], span: tuple[int, int]) -> str:
    """The indent of the section's first live child, or two spaces when it has none."""
    for i in range(span[0] + 1, span[1]):
        body = lines[i].rstrip("\r\n")
        stripped = body.lstrip(" \t")
        if stripped and not stripped.startswith("#"):
            return body[: len(body) - len(stripped)]
    return "  "


def _rewrite_child_value(lines: list[str], section: re.Pattern[str], key: str, old: int, new: int) -> bool:
    """Rewrite ``key: old`` to ``key: new`` on the section's one direct child line; False if not exactly one."""
    span = _section_span(lines, section)
    if span is None:
        return False
    indent = _child_indent(lines, span)
    pattern = re.compile(rf"^(?P<lead>{re.escape(indent)}{key}:[ \t]*){old}(?P<rest>[ \t]*(#.*)?)$")
    return _rewrite_block_line(lines, span, pattern, str(new))


def raise_stock_subagent_fanout(raw_text: str) -> tuple[str, list[str]]:
    """Move the shipped helper-agent limits to the fork's: 6 at once, 18 per run.

    ``subagent_runtime.max_running`` changes only from the shipped 3. For
    ``subagents.max_total_per_run`` a config without the key gets 18: the
    example's commented block, when it is still the shipped text, is
    uncommented the way the example now is; another layout gets the key added
    under its ``subagents:`` header, or a new section at the end. An explicit
    6, the commented default uncommented by hand, moves to 18; any other value
    is the user's and stays. A layout the lines cannot be found in, such as a
    flow mapping, is left alone, and the merge then adds the key.
    """
    try:
        data = yaml.safe_load(raw_text)
    except yaml.YAMLError:
        return raw_text, []
    if not isinstance(data, dict):
        return raw_text, []
    newline = "\r\n" if "\r\n" in raw_text else "\n"
    lines = raw_text.splitlines(keepends=True)
    expected = copy.deepcopy(data)
    changes: list[str] = []

    runtime = data.get("subagent_runtime")
    if isinstance(runtime, dict) and type(runtime.get("max_running")) is int and runtime["max_running"] == _OLD_MAX_RUNNING:
        if _rewrite_child_value(lines, _SUBAGENT_RUNTIME_KEY, "max_running", _OLD_MAX_RUNNING, _NEW_MAX_RUNNING):
            expected["subagent_runtime"]["max_running"] = _NEW_MAX_RUNNING
            changes.append(f"subagent_runtime.max_running: {_OLD_MAX_RUNNING} -> {_NEW_MAX_RUNNING} (helper agents at once)")

    subagents = data.get("subagents")
    total_change = f"subagents.max_total_per_run: {_OLD_MAX_TOTAL} -> {_NEW_MAX_TOTAL} (helper agents per run)"
    if "subagents" not in data:
        plain = [line.rstrip("\r\n") for line in lines]
        headers = [i for i, body in enumerate(plain) if body == _OLD_SUBAGENTS_HEADER]
        starts = [i for i in range(len(plain) - len(_OLD_TOTAL_LINES) + 1) if tuple(plain[i : i + len(_OLD_TOTAL_LINES)]) == _OLD_TOTAL_LINES]
        if len(headers) == 1 and len(starts) == 1 and headers[0] < starts[0]:
            lines[headers[0]] = "subagents:" + newline
            lines[starts[0] : starts[0] + len(_OLD_TOTAL_LINES)] = [line + newline for line in _NEW_TOTAL_LINES]
        else:
            if lines and not lines[-1].endswith(("\n", "\r")):
                lines[-1] += newline
            lines.extend([newline, "subagents:" + newline, f"  max_total_per_run: {_NEW_MAX_TOTAL}" + newline])
        expected["subagents"] = {"max_total_per_run": _NEW_MAX_TOTAL}
        changes.append(total_change)
    elif subagents is None or (isinstance(subagents, dict) and "max_total_per_run" not in subagents):
        span = _section_span(lines, _SUBAGENTS_KEY)
        if span is not None:
            lines.insert(span[0] + 1, f"{_child_indent(lines, span)}max_total_per_run: {_NEW_MAX_TOTAL}" + newline)
            expected["subagents"] = {**(subagents or {}), "max_total_per_run": _NEW_MAX_TOTAL}
            changes.append(total_change)
    elif isinstance(subagents, dict) and type(subagents.get("max_total_per_run")) is int and subagents["max_total_per_run"] == _OLD_MAX_TOTAL:
        if _rewrite_child_value(lines, _SUBAGENTS_KEY, "max_total_per_run", _OLD_MAX_TOTAL, _NEW_MAX_TOTAL):
            expected["subagents"]["max_total_per_run"] = _NEW_MAX_TOTAL
            changes.append(total_change)

    if not changes:
        return raw_text, []
    migrated = "".join(lines)
    try:
        result = yaml.safe_load(migrated)
    except yaml.YAMLError:
        return raw_text, []
    # Belt and braces: the rewrite must change exactly the values it names.
    if result != expected:
        return raw_text, []
    return migrated, changes


def keep_unlimited_fraction_triggers(data: dict) -> list[str]:
    """Keep a compaction trigger that is a share of the window without an upper limit.

    ``summarization.max_trigger_tokens`` limits a ``fraction`` trigger, and the
    example ships a number. A fraction an operator chose before had no limit, and
    the merge must not give it one. A type given as ``$VAR`` can be a fraction,
    now or later; null has no effect on the other types.
    """
    summarization = data.get("summarization")
    if not isinstance(summarization, dict) or "max_trigger_tokens" in summarization:
        return []
    trigger = summarization.get("trigger")
    clauses = trigger if isinstance(trigger, list) else [trigger]
    types = [str(clause.get("type")) for clause in clauses if isinstance(clause, dict)]
    if not any(kind == "fraction" or kind.startswith("$") for kind in types):
        return []
    summarization["max_trigger_tokens"] = None
    return ["summarization.max_trigger_tokens set to null (keeps the existing trigger; set a number of tokens to limit a fraction)"]


MIGRATIONS = {
    1: {
        "description": "Rename src.* module paths to deerflow.*",
        "replacements": [
            ("src.community.", "deerflow.community."),
            ("src.sandbox.", "deerflow.sandbox."),
            ("src.models.", "deerflow.models."),
            ("src.tools.", "deerflow.tools."),
        ],
    },
    46: {
        "description": "Preserve configured knowledge providers and move RAGFlow settings to the knowledge_search tool",
        "data_transform": migrate_knowledge_provider_settings,
    },
    50: {
        "description": "Persist run events by default so scroll-back history survives a restart",
        # Anchored on the section header, so `backend: memory` under `database:`
        # (or any other section) is untouched. Both upgrade paths run this: the
        # text migration is applied to the raw file before it is re-parsed, so
        # the merge path re-dumps the migrated value rather than the old one.
        #
        # This rewrites a value the user may have set deliberately, which the
        # merge normally never does. It is the intended exception: `memory` is
        # a data-loss setting whose only symptom is a long conversation that
        # silently stops loading older messages after a Gateway restart, and
        # an install on `database.backend: memory` is unaffected either way
        # because make_run_event_store() falls back to the in-memory store when
        # there is no session factory to write through.
        "replacements": [("run_events:\n  backend: memory", "run_events:\n  backend: db")],
    },
    58: {
        # Upstream ships this as its v47. It is keyed at the fork's version
        # instead because fork configs were already stamped 47-57 before
        # upstream reached 47, so a key of 47 would never run for them and an
        # install with redaction enabled would fail startup after upgrading.
        "description": "Generate a token_secret for configs with pii_redaction enabled (now mandatory)",
        "data_transform": migrate_pii_token_secret,
    },
    66: {
        # Double Plus Ultracode needs the Script workflows plugin, now bundled
        # (backend/extensions/sources) and enabled in the example.
        "description": "Add the bundled Script workflows plugin that Double Plus Ultracode runs on",
        "plugins_from_example": ("workflows",),
    },
    67: {
        # A long Double Plus Ultracode run stopped at the shipped 64 agents / 1 h
        # even when the user's own Settings asked for more.
        "description": "Raise the bundled workflows plugin's untouched limits to the extension's ceilings",
        "data_transform": raise_shipped_workflow_limits,
    },
    76: {
        # The CAD model preview is bundled (backend/extensions/sources) and
        # enabled in the example, so GLB and STL files open as a model; an
        # existing install gets its record once.
        "description": "Add the bundled CAD model preview that draws GLB and STL files in the artifact panel",
        "plugins_from_example": ("cad-preview",),
    },
    78: {
        # The CAD design page is bundled (backend/extensions/sources) and enabled
        # in the example; an existing install gets its record once (FORK.md §58).
        "description": "Add the bundled CAD design page",
        "plugins_from_example": ("cad-design",),
    },
    79: {
        # Migration 73 delivered the CAD module's record (`cad`, cad_build); the
        # module is retired, and the design page renders OpenSCAD in the
        # per-thread sandbox container instead (FORK.md §58). The same pass
        # drops the design page's unused `max_source_bytes`.
        "description": "Remove the retired CAD module record and the CAD design page's unused max_source_bytes",
        "data_transform": remove_retired_cad_plugin,
    },
    80: {
        # Per-thread container mode now defaults to the CAD image, which every
        # launch builds and keeps current (FORK.md §58). Only the image line
        # changes, so the user's comments survive.
        "description": "Move per-thread container mode from the stock sandbox image to the CAD image",
        "text_transform": switch_stock_sandbox_image_to_cad,
    },
    81: {
        # A 500K or 1M window compacted at 32,000 tokens and kept ten messages
        # (roadmap item 79, FORK.md §45). Only the exact shipped trigger and keep
        # change, line by line, so the user's comments survive.
        "description": "Raise the shipped compaction trigger to a 150,000-token ceiling and keep 30,000 tokens",
        "text_transform": raise_stock_compaction,
    },
    82: {
        # The stock Claude and direct GPT-6 blocks sent no effort, and the
        # Claude blocks kept 32,000 output tokens (roadmap item 79, FORK.md
        # §62). Only blocks that still hold the shipped thinking setup change,
        # by inserted lines, so the user's comments survive.
        "description": "Give the stock Claude and direct GPT-6 blocks their effort contract and the Claude blocks 64,000 output tokens",
        "text_transform": add_stock_model_effort_contracts,
    },
    83: {
        # Ultra ran three helper agents at once and six per run, too few for
        # parallel readers, coders and reviewers (FORK.md §63). Only the exact
        # shipped values change, line by line, so the user's comments survive.
        "description": "Raise the shipped helper-agent limits to 6 at once and 18 per run",
        "text_transform": raise_stock_subagent_fanout,
    },
    84: {
        # Upstream ships this as its v73, a number fork configs passed long ago.
        # Its v72, which pins `lead_agent.max_turns` to null for a config with its
        # own recursion limits, needs no port: the fork's example ships null.
        "description": "Keep existing fraction triggers without an upper limit",
        "data_transform": keep_unlimited_fraction_triggers,
    },
    87: {
        # The two direct xAI entries lost Grok's reasoning at every tool call and
        # sent no effort (roadmap item 79, FORK.md §41). Only an entry whose every
        # setting means the same on the new client moves, by line edits, so the
        # user's comments survive.
        "description": "Move the stock xAI entries to xAI's Responses API and give them their effort contract",
        "text_transform": move_stock_grok_to_the_responses_api,
    },
    88: {
        # Approval shipped switched off. It now covers what acts outside this
        # server, the calls to MCP servers; an edited block keeps its meaning.
        # The message search joins the shipped extensions (roadmap item 52).
        "description": "Ask before calls to MCP servers where the approval block is untouched; search past conversations",
        "data_transform": switch_on_approval_for_mcp_servers,
        "plugins_from_example": ("workspace-search",),
    },
    89: {
        # An agent could rewrite its own instructions or a skill for every later
        # chat without asking, also because a page it read said so.
        "description": "Ask before an agent changes its own instructions or a skill, where the approval block is untouched",
        "data_transform": ask_before_an_agent_changes_itself,
    },
    # Future migrations go here:
    # 60: {
    #     'description': '...',
    #     'replacements': [('old', 'new')],
    # },
}


# ── The ollama-sync block ────────────────────────────────────────────────────
# scripts/sync-ollama-models.py regenerates the models between these two lines
# on every launch and finds them by these exact strings. A re-dump drops
# comments, so without the markers the next sync kept the stale entries and
# appended a fresh block after them: duplicate names, and a two-space block
# after a flush list is a YAML parse error. Pinned against the sync script's
# own constants by backend/tests/test_config_upgrade_script.py.
OLLAMA_SYNC_BEGIN = "# === BEGIN ollama-sync (auto-generated; regenerated on each run) ==="
OLLAMA_SYNC_END = "# === END ollama-sync ==="

_TOP_LEVEL_KEY = re.compile(r"^[A-Za-z_][\w-]*:")
_MODELS_KEY = re.compile(r"^models:\s*(null|~|\[\])?\s*$")


class _IndentedListDumper(yaml.SafeDumper):
    """Indent block sequences under their key (``models:`` / ``  - name:``).

    PyYAML writes them flush with the key by default. That is valid YAML, but
    not the layout the example uses or the one the ollama-sync block is
    written in, and the two cannot be mixed inside one list.
    """

    def increase_indent(self, flow=False, indentless=False):
        return super().increase_indent(flow, False)


def split_ollama_sync_block(text: str) -> tuple[str, str | None]:
    """Return ``(text without the block, the block)``; block is None if absent.

    Only a complete BEGIN..END pair is cut. A lone marker is left in place, so
    the parse sees exactly what it would have seen before.
    """
    lines = text.splitlines(keepends=True)
    begin = next((i for i, line in enumerate(lines) if line.strip() == OLLAMA_SYNC_BEGIN), None)
    if begin is None:
        return text, None
    end = next((i for i in range(begin + 1, len(lines)) if lines[i].strip() == OLLAMA_SYNC_END), None)
    if end is None:
        return text, None
    return "".join(lines[:begin] + lines[end + 1 :]), "".join(lines[begin : end + 1])


def insert_ollama_sync_block(dumped: str, block: str) -> str:
    """Re-append ``block`` at the end of the dumped ``models:`` list.

    Laid out the way sync-ollama-models.py writes it (a blank line on each
    side), so the first sync after an upgrade finds nothing to change. The
    block is re-indented to the dumper's two-space list indent in case an
    earlier sync matched a flush list.
    """
    block_lines = block.rstrip("\n").splitlines()
    shift = min(len(line) - len(line.lstrip(" ")) for line in block_lines if line.strip())
    block_lines = ["  " + line[shift:] if line.strip() else "" for line in block_lines]

    lines = dumped.rstrip("\n").splitlines()
    start = next((i for i, line in enumerate(lines) if _MODELS_KEY.match(line)), None)
    if start is None:
        lines.append("models:")
        start = len(lines) - 1
    # models: holding nothing but the block dumps as null / []; the block
    # becomes its whole list again.
    lines[start] = "models:"
    end = next((i for i in range(start + 1, len(lines)) if _TOP_LEVEL_KEY.match(lines[i])), len(lines))
    return "\n".join(lines[:end] + ["", *block_lines, ""] + lines[end:]) + "\n"


def load_yaml_guard(repo_root: Path):
    """Return (safe_load_guarded, DuplicateKeyError) from the shared harness module.

    Prefers the installed ``deerflow`` package (the .sh wrapper runs this under
    the backend uv environment); falls back to loading the file directly so the
    script also works under a bare python3 that only has PyYAML.
    """
    try:
        from deerflow.config.yaml_guard import DuplicateKeyError, safe_load_guarded

        return safe_load_guarded, DuplicateKeyError
    except ImportError:
        guard_path = repo_root / "backend" / "packages" / "harness" / "deerflow" / "config" / "yaml_guard.py"
        spec = importlib.util.spec_from_file_location("_deerflow_yaml_guard", guard_path)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module.safe_load_guarded, module.DuplicateKeyError


def merge_missing(target: dict, source: dict, path: str = "") -> list[str]:
    """Recursively merge source into target, adding missing keys only."""
    added = []
    for key, value in source.items():
        key_path = f"{path}.{key}" if path else key
        if key not in target:
            target[key] = copy.deepcopy(value)
            added.append(key_path)
        elif isinstance(value, dict) and isinstance(target[key], dict):
            added.extend(merge_missing(target[key], value, key_path))
    return added


def example_to_merge(user: dict, example: dict) -> dict:
    """The example that ``merge_missing`` fills ``user`` from.

    The example's live ``sandbox:`` block reaches only a config that has no
    ``sandbox:`` section at all. A section that exists was written whole: by
    ``make sandbox-enable`` (the AIO blocks), by ``make sandbox-disable`` (the
    local provider with ``use`` only), by ``make setup`` or by hand. It is not given the example block's keys, whichever provider it
    names, because each of them has a default in SandboxConfig, so the config
    behaves the same without them. Adding them would make every version bump
    rewrite the file through ``yaml.dump`` without its comments, and would name
    them as missing on every launch of a config that is already current. A new
    sandbox key whose example value differs from its schema default therefore
    needs a migration to reach existing installs, as a changed value always
    did. The "stamped current" check in ``upgrade`` uses this same example, so
    it reports only what the upgrade would add.
    """
    if "sandbox" in user:
        return {key: value for key, value in example.items() if key != "sandbox"}
    return example


def backfill_missing_default_tools(user: dict, example: dict) -> list[str]:
    """Append example ``tools:`` and ``tool_groups:`` entries missing from the user lists.

    ``merge_missing`` is dict-based, so a ``tools:`` list that exists but lost
    default entries (e.g. a wizard run that declined bash, or a config created
    before a tool existed) would stay reduced forever. The default toolset is
    meant to be available out of the box, so missing entries are appended,
    keyed by ``name`` — existing entries (a different web_search provider,
    customized settings) are never touched or duplicated. An appended ``bash``
    entry stays runtime-inactive on the local sandbox, which has no shell, so
    this cannot widen the security boundary.
    """
    added = []
    # tool_groups first, by the same name-keyed rule: an appended tool whose
    # group is missing there still runs for the default agent, but the agent
    # API lists groups from this section, so no custom agent could select it.
    for section in ("tool_groups", "tools"):
        example_entries = example.get(section)
        user_entries = user.get(section)
        if not isinstance(example_entries, list) or not isinstance(user_entries, list):
            # An absent section is handled wholesale by merge_missing.
            continue
        existing_names = {entry.get("name") for entry in user_entries if isinstance(entry, dict)}
        for entry in example_entries:
            if not isinstance(entry, dict):
                continue
            name = entry.get("name")
            if name and name not in existing_names:
                user_entries.append(copy.deepcopy(entry))
                added.append(f"{section}[{name}]")
    return added


def replace_version_line(raw_text: str, new_version: int) -> str | None:
    """Rewrite the config_version line in place; None if it isn't present."""
    new_text, count = re.subn(r"(?m)^config_version:.*$", f"config_version: {new_version}", raw_text, count=1)
    return new_text if count else None


def upgrade(config_path: Path, example_path: Path, repo_root: Path) -> int:
    safe_load_guarded, duplicate_key_error = load_yaml_guard(repo_root)

    raw_text = config_path.read_text(encoding="utf-8")
    try:
        user = safe_load_guarded(raw_text, source=str(config_path)) or {}
    except duplicate_key_error as exc:
        print(f"✗ {exc}")
        print("  Remove one of the duplicate sections from config.yaml, then retry.")
        return 1

    with open(example_path, encoding="utf-8") as f:
        example = safe_load_guarded(f) or {}

    user_version = user.get("config_version", 0)
    example_version = example.get("config_version", 0)

    if user_version >= example_version:
        # An equal version does not mean an equal shape. Upstream merges add
        # sections to config.example.yaml without touching config_version --
        # upstream's copy of it sits permanently behind the fork's, because the
        # fork bumps for its own sections and upstream never sees them. Trusting
        # the version alone here is what let the 2026-08-12 sync's `mcp_tasks:`
        # reach a fresh config.yaml and no existing one: the delivery silently
        # depended on a human noticing and bumping. Decide on the shape instead.
        #
        # Deliberately warn rather than deliver. This script runs on every launch
        # path, and the merge branch below rewrites through yaml.dump, which drops
        # every comment in the user's config. Silently rewriting a config -- and
        # destroying its inline documentation -- because the example grew a
        # section is a worse outcome than the missing section. So: name it, keep
        # the file byte-identical, and let the version bump stay the explicit gate.
        probe = copy.deepcopy(user)
        pending = merge_missing(probe, example_to_merge(probe, example))
        pending.extend(backfill_missing_default_tools(probe, example))
        if pending:
            print(f"! config.yaml is stamped current (version {user_version}) but is missing {len(pending)} field(s) the example ships:")
            for name in pending:
                print(f"    - {name}")
            print("  Nothing was written. If you maintain this fork, bump `config_version` in")
            print("  config.example.yaml (and both chart copies) so this reaches existing installs;")
            print("  upstream adds sections without bumping it. Then re-run `make config-upgrade`.")
            return 0
        print(f"OK config.yaml is already up to date (version {user_version}).")
        return 0

    print(f"Upgrading config.yaml: version {user_version} -> {example_version}")
    print()

    # Apply migrations in order for versions (user_version, example_version]
    migrated = []
    for version in range(user_version + 1, example_version + 1):
        migration = MIGRATIONS.get(version)
        if not migration:
            continue
        for old, new in migration.get("replacements", []):
            if old in raw_text:
                raw_text = raw_text.replace(old, new)
                migrated.append(f"{old} -> {new}")
        text_transform = migration.get("text_transform")
        if text_transform:
            raw_text, changes = text_transform(raw_text)
            migrated.extend(changes)

    # Re-parse after text migrations. The ollama-sync block is parsed out of
    # the data the merge sees and carried through the re-dump as text instead;
    # its entries are regenerated by the next sync anyway.
    body_text, ollama_block = split_ollama_sync_block(raw_text)
    user = safe_load_guarded(body_text, source=str(config_path)) or {}

    # Structured migrations run on the parsed config, after the text pass.
    # Their edits live only in ``user``, so they force the structural write
    # below: the raw-text path rewrites the original file and would drop them.
    structural_changes: list[str] = []
    for version in range(user_version + 1, example_version + 1):
        migration = MIGRATIONS.get(version)
        transform = migration.get("data_transform") if migration else None
        if transform:
            structural_changes.extend(transform(user))
        bundled = migration.get("plugins_from_example") if migration else None
        if bundled:
            structural_changes.extend(backfill_example_plugins(user, example, bundled))
    migrated.extend(structural_changes)

    if migrated:
        print(f"Applied {len(migrated)} migration(s):")
        for m in migrated:
            print(f"  ~ {m}")
        print()

    added = merge_missing(user, example_to_merge(user, example))
    added.extend(backfill_missing_default_tools(user, example))
    user["config_version"] = example_version

    backup = config_path.with_suffix(".yaml.bak")
    shutil.copy2(config_path, backup)
    print(f"Backed up to {backup.name}")

    if added or structural_changes:
        # New keys, or a migration that moved one, must be written structurally
        # — full re-dump (comments in the user file are lost on this path; the
        # backup keeps them). A structured migration can add no keys at all and
        # still have changed the file, which is why it is checked here: the
        # raw-text branch below rewrites only the version line, so it would
        # silently discard everything the transform did.
        dumped = yaml.dump(user, Dumper=_IndentedListDumper, default_flow_style=False, allow_unicode=True, sort_keys=False)
        if ollama_block is not None:
            dumped = insert_ollama_sync_block(dumped, ollama_block)
        config_path.write_text(dumped, encoding="utf-8")
        if added:
            print(f"Added {len(added)} new field(s):")
            for a in added:
                print(f"  + {a}")
    else:
        # Version stamp (plus any text migrations) only: rewrite the raw text
        # so user comments and layout survive.
        new_text = replace_version_line(raw_text, example_version)
        if new_text is None:
            new_text = f"config_version: {example_version}\n{raw_text}"
        config_path.write_text(new_text, encoding="utf-8")
        print("No changes needed (version bumped only).")

    print()
    print(f"OK config.yaml upgraded to version {example_version}.")
    print("  Please review the changes and set any new required values.")
    return 0


def resolve_config_path(repo_root: Path) -> Path | None:
    """Return the config.yaml the Gateway loads, or None when none exists yet.

    Asks the harness resolver rather than copying its order (upstream #5991):
    with both <checkout>/config.yaml and backend/config.yaml present, `make dev`
    reads the checkout copy, and upgrading the other one reports success on a
    file nothing loads. The harness is importable on the uv branch of
    scripts/backend-python.sh. A Docker-only host runs this with a bare python3
    that has no harness (the reason this is not a `uv run` in the wrapper), so
    there the same order is applied by hand.

    Raises ValueError with the Gateway's own message when DEER_FLOW_CONFIG_PATH
    names a missing file or DEER_FLOW_PROJECT_ROOT is invalid: the Gateway
    would not start, so no fallback file may be upgraded in its place.
    Relative paths resolve against the working directory, which the wrapper
    sets to backend/ because that is where the Gateway runs.
    """
    _load_env_like_the_gateway(repo_root)
    # serve.sh replaces an unset or empty runtime root with the checkout.
    if not os.environ.get("DEER_FLOW_PROJECT_ROOT"):
        os.environ["DEER_FLOW_PROJECT_ROOT"] = str(repo_root)

    try:
        from deerflow.config.app_config import AppConfig
    except ImportError:
        return _resolve_config_path_without_harness(repo_root)
    try:
        return AppConfig.resolve_config_path().resolve()
    except FileNotFoundError as exc:
        if os.environ.get("DEER_FLOW_CONFIG_PATH"):
            raise ValueError(str(exc)) from exc
        return None


def _load_env_like_the_gateway(repo_root: Path) -> None:
    """Load the env file the Gateway would, without overriding the shell.

    An explicit DEER_FLOW_ENV_FILE wins over the checkout .env (upstream
    #6845): loading the checkout file first would shadow the
    selected file's values, since neither load overrides. The harness owns the
    selector's rules and raises ValueError for an unreadable file; a host
    without the harness reads the selected file with plain python-dotenv.
    """
    try:
        from deerflow.env import load_selected_env_file
    except ImportError:
        load_selected_env_file = None
    if load_selected_env_file is not None and load_selected_env_file():
        return
    try:
        from dotenv import load_dotenv
    except ImportError:
        return
    selected = os.environ.get("DEER_FLOW_ENV_FILE") if load_selected_env_file is None else None
    if selected:
        if not Path(selected).is_file():
            raise ValueError("DEER_FLOW_ENV_FILE must point to a readable UTF-8 regular file. Check the path and permissions; relative paths use the backend process working directory.")
        load_dotenv(selected, override=False, encoding="utf-8")
        return
    # Named explicitly: python-dotenv's own search starts from the caller's
    # file, which need not be this checkout.
    load_dotenv(repo_root / ".env", override=False)


def _resolve_config_path_without_harness(repo_root: Path) -> Path | None:
    """The harness resolver's order, for a host that cannot import it."""
    if explicit := os.environ.get("DEER_FLOW_CONFIG_PATH"):
        path = Path(explicit)
        if not path.exists():
            raise ValueError(f"Config file specified by environment variable `DEER_FLOW_CONFIG_PATH` not found at {path}")
        return path.resolve()
    env_root = os.environ["DEER_FLOW_PROJECT_ROOT"]
    root = Path(env_root).resolve()
    if not root.exists():
        raise ValueError(f"DEER_FLOW_PROJECT_ROOT is set to '{env_root}', but the resolved path '{root}' does not exist.")
    if not root.is_dir():
        raise ValueError(f"DEER_FLOW_PROJECT_ROOT is set to '{env_root}', but the resolved path '{root}' is not a directory.")
    for candidate in (root / "config.yaml", repo_root / "backend" / "config.yaml", repo_root / "config.yaml"):
        if candidate.is_file():
            return candidate.resolve()
    return None


def main(argv: list[str]) -> int:
    if len(argv) == 3 and argv[1] == "--print-config-path":
        try:
            config_path = resolve_config_path(Path(argv[2]))
        except ValueError as exc:
            print(f"ERROR {exc}", file=sys.stderr)
            return 1
        if config_path is not None:
            sys.stdout.write(str(config_path))
        return 0
    if len(argv) != 3:
        print("usage: config_upgrade.py CONFIG_PATH EXAMPLE_PATH", file=sys.stderr)
        print("       config_upgrade.py --print-config-path REPO_ROOT", file=sys.stderr)
        return 2
    config_path = Path(argv[1])
    example_path = Path(argv[2])
    repo_root = Path(__file__).resolve().parent.parent
    if not example_path.is_file():
        print(f"✗ config.example.yaml not found at {example_path}")
        return 1
    return upgrade(config_path, example_path, repo_root)


if __name__ == "__main__":
    sys.exit(main(sys.argv))
