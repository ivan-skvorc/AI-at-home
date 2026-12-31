"""Config file writer for the Setup Wizard.

Writes config.yaml as a minimal working configuration and updates .env
without wiping existing user customisations where possible.
"""

from __future__ import annotations

from copy import deepcopy
from pathlib import Path
from typing import Any

import yaml

CHANNEL_CONNECTION_PROVIDERS: tuple[str, ...] = (
    "telegram",
    "slack",
    "discord",
    "feishu",
    "dingtalk",
    "wechat",
    "wecom",
)


def _project_root() -> Path:
    return Path(__file__).resolve().parents[2]


# ── .env helpers ──────────────────────────────────────────────────────────────


def read_env_file(env_path: Path) -> dict[str, str]:
    """Parse a .env file into a dict (ignores comments and blank lines)."""
    result: dict[str, str] = {}
    if not env_path.exists():
        return result
    for line in env_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        if "=" in line:
            key, _, value = line.partition("=")
            result[key.strip()] = value.strip()
    return result


def write_env_file(env_path: Path, pairs: dict[str, str]) -> None:
    """Merge *pairs* into an existing (or new) .env file.

    Existing keys are updated in place; new keys are appended.
    Lines with comments and other formatting are preserved.
    """
    lines: list[str] = []
    if env_path.exists():
        lines = env_path.read_text(encoding="utf-8").splitlines()

    updated: set[str] = set()
    new_lines: list[str] = []
    for line in lines:
        stripped = line.strip()
        if stripped and not stripped.startswith("#") and "=" in stripped:
            key = stripped.split("=", 1)[0].strip()
            if key in pairs:
                new_lines.append(f"{key}={pairs[key]}")
                updated.add(key)
                continue
        new_lines.append(line)

    for key, value in pairs.items():
        if key not in updated:
            new_lines.append(f"{key}={value}")

    env_path.write_text("\n".join(new_lines) + "\n", encoding="utf-8")


# ── config.yaml helpers ───────────────────────────────────────────────────────


def _yaml_dump(data: Any) -> str:
    return yaml.safe_dump(data, default_flow_style=False, allow_unicode=True, sort_keys=False)


def _default_tools() -> list[dict[str, Any]]:
    return [
        {"name": "image_search", "use": "deerflow.community.image_search.tools:image_search_tool", "group": "web", "max_results": 5},
        {"name": "ls", "use": "deerflow.sandbox.tools:ls_tool", "group": "file:read"},
        {"name": "read_file", "use": "deerflow.sandbox.tools:read_file_tool", "group": "file:read"},
        {"name": "glob", "use": "deerflow.sandbox.tools:glob_tool", "group": "file:read"},
        {"name": "grep", "use": "deerflow.sandbox.tools:grep_tool", "group": "file:read"},
        {"name": "write_file", "use": "deerflow.sandbox.tools:write_file_tool", "group": "file:write"},
        {"name": "str_replace", "use": "deerflow.sandbox.tools:str_replace_tool", "group": "file:write"},
        {"name": "bash", "use": "deerflow.sandbox.tools:bash_tool", "group": "bash"},
    ]


def _build_tools(
    *,
    base_tools: list[dict[str, Any]] | None,
    search_use: str | None,
    search_tool_name: str,
    search_extra_config: dict | None,
    web_fetch_use: str | None,
    web_fetch_tool_name: str,
    web_fetch_extra_config: dict | None,
    include_bash_tool: bool,
    include_write_tools: bool,
) -> list[dict[str, Any]]:
    tools = deepcopy(base_tools if base_tools is not None else _default_tools())
    tools = [tool for tool in tools if tool.get("name") not in {search_tool_name, web_fetch_tool_name, "write_file", "str_replace", "bash"}]

    web_group = "web"

    if search_use:
        search_tool: dict[str, Any] = {
            "name": search_tool_name,
            "use": search_use,
            "group": web_group,
        }
        if search_extra_config:
            search_tool.update(search_extra_config)
        tools.insert(0, search_tool)

    if web_fetch_use:
        fetch_tool: dict[str, Any] = {
            "name": web_fetch_tool_name,
            "use": web_fetch_use,
            "group": web_group,
        }
        if web_fetch_extra_config:
            fetch_tool.update(web_fetch_extra_config)
        insert_idx = 1 if search_use else 0
        tools.insert(insert_idx, fetch_tool)

    if include_write_tools:
        tools.extend(
            [
                {"name": "write_file", "use": "deerflow.sandbox.tools:write_file_tool", "group": "file:write"},
                {"name": "str_replace", "use": "deerflow.sandbox.tools:str_replace_tool", "group": "file:write"},
            ]
        )

    if include_bash_tool:
        tools.append({"name": "bash", "use": "deerflow.sandbox.tools:bash_tool", "group": "bash"})

    return tools


def _make_model_config_name(model_name: str) -> str:
    """Derive a meaningful config model name from the provider model identifier.

    Replaces path separators and dots with hyphens so the result is a clean
    YAML-friendly identifier (e.g. "google/gemini-2.5-pro" → "gemini-2-5-pro",
    "gpt-5.4" → "gpt-5-4", "deepseek-v4-pro" → "deepseek-v4-pro").
    """
    # Take only the last path component for namespaced models (e.g. "org/model-name")
    base = model_name.split("/")[-1]
    # Replace dots with hyphens so "gpt-5.4" → "gpt-5-4"
    return base.replace(".", "-")


def _build_channel_connections_config(enabled_providers: list[str]) -> dict[str, Any]:
    selected = set(enabled_providers)
    unknown = selected.difference(CHANNEL_CONNECTION_PROVIDERS)
    if unknown:
        raise ValueError(f"Unknown channel connection provider(s): {', '.join(sorted(unknown))}")

    return {
        "enabled": bool(selected),
        **{provider: {"enabled": provider in selected} for provider in CHANNEL_CONNECTION_PROVIDERS},
    }


def build_minimal_config(
    *,
    provider_use: str,
    model_name: str,
    display_name: str,
    api_key_field: str,
    env_var: str | None,
    extra_model_config: dict | None = None,
    base_url: str | None = None,
    search_use: str | None = None,
    search_tool_name: str = "web_search",
    search_extra_config: dict | None = None,
    web_fetch_use: str | None = None,
    web_fetch_tool_name: str = "web_fetch",
    web_fetch_extra_config: dict | None = None,
    sandbox_use: str = "deerflow.sandbox.local:LocalSandboxProvider",
    sandbox_env_vars: list[str] | tuple[str, ...] | None = None,
    include_bash_tool: bool = False,
    include_write_tools: bool = True,
    channel_connection_providers: list[str] | None = None,
    ollama_vram_gb: float | None = None,
    ollama_kv_cache_type: str | None = None,
    ollama_system_ram_gb: float | None = None,
    config_version: int = 5,
    base_config: dict[str, Any] | None = None,
    model_entries: list[dict[str, Any]] | None = None,
) -> str:
    """Build the content of a minimal config.yaml.

    When *model_entries* is provided (a bundle of ready-to-use model dicts, e.g.
    the latest Anthropic or OpenRouter set), those entries are written verbatim
    and the single-model parameters (``model_name`` / ``display_name`` /
    ``extra_model_config`` / ``base_url``) are ignored for the ``models:``
    section.
    """
    from datetime import date

    today = date.today().isoformat()

    data: dict[str, Any] = deepcopy(base_config or {})
    data["config_version"] = config_version
    if model_entries:
        data["models"] = deepcopy(model_entries)
    else:
        model_entry: dict[str, Any] = {
            "name": _make_model_config_name(model_name),
            "display_name": display_name,
            "use": provider_use,
            "model": model_name,
        }
        if env_var:
            model_entry[api_key_field] = f"${env_var}"
        extra_model_fields = dict(extra_model_config or {})
        configured_base_url = extra_model_fields.pop("base_url", None)
        base_url = base_url or configured_base_url
        if base_url:
            model_entry["base_url"] = base_url
        if extra_model_fields:
            model_entry.update(extra_model_fields)
        data["models"] = [model_entry]
    base_tools = data.get("tools")
    if not isinstance(base_tools, list):
        base_tools = None
    tools = _build_tools(
        base_tools=base_tools,
        search_use=search_use,
        search_tool_name=search_tool_name,
        search_extra_config=search_extra_config,
        web_fetch_use=web_fetch_use,
        web_fetch_tool_name=web_fetch_tool_name,
        web_fetch_extra_config=web_fetch_extra_config,
        include_bash_tool=include_bash_tool and not sandbox_use.endswith(":LocalSandboxProvider"),
        include_write_tools=include_write_tools,
    )
    data["tools"] = tools
    sandbox_config = deepcopy(data.get("sandbox") if isinstance(data.get("sandbox"), dict) else {})
    sandbox_config["use"] = sandbox_use
    sandbox_config.pop("allow_host_bash", None)
    if not sandbox_use.endswith(":LocalSandboxProvider"):
        # The wizard writes AIO in per-thread container mode (no base_url), which
        # spawns its own container — pin a working image so the sandbox bash works
        # out of the box instead of the provider's broken :latest DEFAULT_IMAGE
        # fallback. The image is the one `make sandbox-enable MODE=container`
        # writes: the CAD image, which every launch builds (FORK.md §58), or the
        # stock pinned tag under Apple Container. Whether Apple Container runs
        # the sandboxes depends on the network mode of the section written here,
        # which keeps any network: mapping the base config carries.
        import sandbox_toggle  # scripts/ is on sys.path (setup_wizard.py)

        sandbox_config["image"] = sandbox_toggle.default_container_image(sandbox_toggle.sandbox_network_mode(sandbox_config))
        # Same debug-session budgets `make config` and `make sandbox-enable
        # MODE=container` write (scripts/sandbox_toggle.py): the example's
        # active block carries the host-local 600 s command deadline and no
        # idle_timeout, which reclaims a warm container (and whatever runs in
        # it) ten minutes after a turn ends.
        sandbox_config["bash_command_timeout"] = 1800
        sandbox_config.setdefault("idle_timeout", 3600)
        # The container sees only what sandbox.environment forwards; match
        # `make sandbox-enable` so a token in .env reaches git's credential
        # helper. An unset token resolves to empty (anonymous GitHub).
        if not sandbox_config.get("environment"):
            sandbox_config["environment"] = {"GITHUB_TOKEN": "$GITHUB_TOKEN"}
    if sandbox_env_vars:
        existing_env = sandbox_config.get("environment")
        sandbox_env = dict(existing_env) if isinstance(existing_env, dict) else {}
        for var_name in sandbox_env_vars:
            sandbox_env[var_name] = f"${var_name}"
        sandbox_config["environment"] = sandbox_env
    data["sandbox"] = sandbox_config
    if channel_connection_providers is not None:
        data["channel_connections"] = _build_channel_connections_config(channel_connection_providers)
    if ollama_vram_gb and ollama_vram_gb > 0:
        # Consumed by scripts/sync-ollama-models.py on every launch: sizes each
        # auto-populated Ollama entry's num_ctx to the GPU memory budget.
        ollama_section: dict[str, Any] = {"vram_gb": ollama_vram_gb}
        if ollama_kv_cache_type:
            ollama_section["kv_cache_type"] = ollama_kv_cache_type
        if ollama_system_ram_gb and ollama_system_ram_gb > 0:
            ollama_section["system_ram_gb"] = ollama_system_ram_gb
        data["ollama"] = ollama_section

    header = f"# DeerFlow Configuration\n# Generated by 'make setup' on {today}\n# Run 'make setup' to reconfigure, or edit this file for advanced options.\n# Full reference: config.example.yaml\n\n"

    return header + _yaml_dump(data)


def write_config_yaml(
    config_path: Path,
    *,
    provider_use: str,
    model_name: str,
    display_name: str,
    api_key_field: str,
    env_var: str | None,
    extra_model_config: dict | None = None,
    base_url: str | None = None,
    search_use: str | None = None,
    search_tool_name: str = "web_search",
    search_extra_config: dict | None = None,
    web_fetch_use: str | None = None,
    web_fetch_tool_name: str = "web_fetch",
    web_fetch_extra_config: dict | None = None,
    sandbox_use: str = "deerflow.sandbox.local:LocalSandboxProvider",
    sandbox_env_vars: list[str] | tuple[str, ...] | None = None,
    include_bash_tool: bool = False,
    include_write_tools: bool = True,
    channel_connection_providers: list[str] | None = None,
    ollama_vram_gb: float | None = None,
    ollama_kv_cache_type: str | None = None,
    ollama_system_ram_gb: float | None = None,
    model_entries: list[dict[str, Any]] | None = None,
) -> None:
    """Write (or overwrite) config.yaml with a minimal working configuration."""
    # Read config_version from config.example.yaml if present
    config_version = 5
    example_path = config_path.parent / "config.example.yaml"
    if example_path.exists():
        try:
            import yaml as _yaml

            raw = _yaml.safe_load(example_path.read_text(encoding="utf-8")) or {}
            config_version = int(raw.get("config_version", 5))
            example_defaults = raw
        except Exception:
            example_defaults = None
    else:
        example_defaults = None

    content = build_minimal_config(
        provider_use=provider_use,
        model_name=model_name,
        display_name=display_name,
        api_key_field=api_key_field,
        env_var=env_var,
        extra_model_config=extra_model_config,
        base_url=base_url,
        search_use=search_use,
        search_tool_name=search_tool_name,
        search_extra_config=search_extra_config,
        web_fetch_use=web_fetch_use,
        web_fetch_tool_name=web_fetch_tool_name,
        web_fetch_extra_config=web_fetch_extra_config,
        sandbox_use=sandbox_use,
        sandbox_env_vars=sandbox_env_vars,
        include_bash_tool=include_bash_tool,
        include_write_tools=include_write_tools,
        channel_connection_providers=channel_connection_providers,
        ollama_vram_gb=ollama_vram_gb,
        ollama_kv_cache_type=ollama_kv_cache_type,
        ollama_system_ram_gb=ollama_system_ram_gb,
        config_version=config_version,
        base_config=example_defaults,
        model_entries=model_entries,
    )
    config_path.write_text(content, encoding="utf-8")
