"""LLM and search provider definitions for the Setup Wizard."""

from __future__ import annotations

from dataclasses import dataclass, field, replace
from datetime import date


@dataclass
class LLMProvider:
    name: str
    display_name: str
    description: str
    use: str
    models: list[str]
    default_model: str
    env_var: str | None
    package: str | None
    # Optional: some providers use a different field name for the API key in YAML
    api_key_field: str = "api_key"
    # Extra config fields beyond the common ones (merged into YAML)
    extra_config: dict = field(default_factory=dict)
    # Per-model supports_vision overrides for providers whose models differ in
    # capability (e.g. MiniMax M3 supports vision but M2.7 is text-only). The
    # provider-level extra_config holds the default (default_model) capability.
    model_vision_overrides: dict[str, bool] = field(default_factory=dict)
    # Per-model extra_config keys to leave out for models whose API rejects
    # them (e.g. Claude Sonnet 5.6 rejects budget_tokens and thinking disabled).
    model_omitted_config: dict[str, tuple[str, ...]] = field(default_factory=dict)
    auth_hint: str | None = None
    base_url_prompt: str | None = None
    model_prompt: str | None = None
    # For generic OpenAI-compatible gateways the wizard cannot infer whether the
    # user-supplied model supports thinking/reasoning, so prompt for it explicitly.
    ask_thinking_support: bool = False
    # When non-empty, the wizard writes this whole list of ready-to-use model
    # entries (the recommended latest set for the provider's single API key)
    # instead of prompting for one model. Used so first launch can enable the
    # full model set for the detected key — e.g. Anthropic Fable/Opus/Sonnet/Haiku,
    # or the OpenRouter Claude Fable + xAI/OpenAI/Google/alternatives set. Each dict
    # is a complete `models:` entry (already carrying api_key/base_url); the
    # first entry is treated as the primary/default model.
    bundle_models: list[dict] = field(default_factory=list)
    # Optional host environment variables forwarded into sandbox.environment so
    # multimodal skills (e.g. Seedream image & Seedance video) work with one key.
    sandbox_env_vars: tuple[str, ...] = ()

    def extra_config_for(self, model_name: str) -> dict:
        """Return extra_config for a selected model, applying per-model overrides.

        Does not mutate the shared provider-level ``extra_config``.
        """
        config = dict(self.extra_config)
        if model_name in self.model_vision_overrides:
            config["supports_vision"] = self.model_vision_overrides[model_name]
        for key in self.model_omitted_config.get(model_name, ()):
            config.pop(key, None)
        return config


@dataclass
class WebProvider:
    name: str
    display_name: str
    description: str
    use: str
    env_var: str | None  # None = no API key required
    tool_name: str
    extra_config: dict = field(default_factory=dict)


@dataclass
class SearchProvider:
    name: str
    display_name: str
    description: str
    use: str
    env_var: str | None  # None = no API key required
    tool_name: str = "web_search"
    extra_config: dict = field(default_factory=dict)


OPENAI_COMPAT_THINKING_CONFIG = {
    "supports_thinking": True,
    "when_thinking_enabled": {
        "extra_body": {
            "thinking": {
                "type": "enabled",
            }
        }
    },
    "when_thinking_disabled": {
        "extra_body": {
            "thinking": {
                "type": "disabled",
            }
        }
    },
}

# Latest Claude models (Opus 5, Sonnet 5) use adaptive thinking — the
# fixed `budget_tokens` form is rejected by these models. Opus 5 / Sonnet 5 /
# Haiku 5.5 accept an explicit `thinking: {type: disabled}` when the toggle is off.
#
# Effort: each bundle entry carries `_anthropic_effort_contract()`, so the mode's
# effort is sent as `output_config.effort`. Opus 5 and Haiku 5.5 accept
# `thinking: {type: disabled}` only at effort `high` or below (400 at
# `xhigh`/`max`), so their contract's `max_without_thinking: high` lowers a
# higher request while thinking is off. The contract has no `default`: a caller
# that chooses no effort (titles, summaries, memory, IM channels) sends none and
# the API default applies.
#
# `display: summarized` is required for multi-turn tool use. These models default
# `thinking.display` to `"omitted"`, which returns thinking blocks whose `thinking`
# text is empty (only the encrypted `signature` is carried). When langchain-anthropic
# streams such a block it never sees a `thinking_delta`, so the reconstructed content
# block has no `thinking` key at all; replaying it on the next turn serializes to
# `{type: thinking, signature: ...}` with the field missing, and Anthropic rejects the
# request with `messages.N.content.0.thinking.thinking: Field required` (400). Asking
# for `summarized` makes the model return real (summarized) thinking text that streams
# and round-trips, so the block replays intact.
ANTHROPIC_ADAPTIVE_THINKING_CONFIG = {
    "supports_thinking": True,
    "when_thinking_enabled": {
        "thinking": {
            "type": "adaptive",
            "display": "summarized",
        }
    },
    "when_thinking_disabled": {
        "thinking": {
            "type": "disabled",
        }
    },
}

# Every bundled Claude but Haiku 5.5 has thinking permanently on: an explicit
# `thinking: {type: disabled}` is rejected with a 400, so neither toggle state can
# turn thinking off. Both states therefore send adaptive thinking with
# `display: summarized` — `summarized` for the same multi-turn-replay reason as the
# adaptive config above (Fable's default `omitted` display otherwise breaks tool-use
# continuation), and `adaptive` (never `disabled`) so the disable path stays a legal
# request. This supersedes the earlier empty-`when_thinking_disabled` workaround: an
# empty dict avoided the disable-400 but left Fable on its default omitted display,
# which still tripped the replay-400 whenever the toggle was off.
ANTHROPIC_ALWAYS_ON_THINKING_CONFIG = {
    "supports_thinking": True,
    "when_thinking_enabled": {
        "thinking": {
            "type": "adaptive",
            "display": "summarized",
        }
    },
    "when_thinking_disabled": {
        "thinking": {
            "type": "adaptive",
            "display": "summarized",
        }
    },
}

ANTHROPIC_BUDGET_THINKING_CONFIG = {
    "supports_thinking": True,
    "when_thinking_enabled": {
        "thinking": {
            "type": "enabled",
            "budget_tokens": 4096,
        }
    },
    "when_thinking_disabled": {
        "thinking": {
            "type": "disabled",
        }
    },
}

# No bundled Claude uses this budget form since Haiku 5.5 replaced Haiku 4.5;
# retained for backward compatibility (older callers / the `other` gateway path).
ANTHROPIC_THINKING_CONFIG = ANTHROPIC_BUDGET_THINKING_CONFIG


def _anthropic_effort_contract(*, max_without_thinking: str | None = None) -> dict:
    """The bundled Claude entries' ``reasoning:`` contract (config.example.yaml's anthropic block).

    A fresh dict per entry, so ``make setup``'s YAML dump writes it out in full
    rather than as an anchor and aliases.
    """
    effort: dict = {"path": "effort", "values": ["low", "medium", "high", "xhigh", "max"], "aliases": {"minimal": "low"}}
    if max_without_thinking is not None:
        effort["max_without_thinking"] = max_without_thinking
    return {"thinking": "optional", "dialect": "anthropic", "effort": effort}


# The Claude client that marks the stable start of each request for Anthropic's
# prompt cache; the stock ChatAnthropic sends no cache marks. The SDK already
# retries (`max_retries`), so every entry keeps the client's own loop at one
# attempt (`retry_max_attempts`) instead of multiplying the two.
CLAUDE_CHAT_MODEL = "deerflow.models.claude_provider:ClaudeChatModel"

# Latest Claude models, enabled together when the user has an ANTHROPIC_API_KEY.
# Opus and Sonnet each ship their previous generation alongside the current one
# (Opus 5.5 + Opus 5.6, Sonnet 5.5 + Sonnet 5.6); Haiku and Fable ship only the
# latest. All run adaptive thinking, which only Haiku 5.5 lets a request disable.
# Ordered most- to least-capable; the previous generation is kept alongside its
# successor so existing threads can stay pinned to it.
ANTHROPIC_BUNDLE_MODELS: list[dict] = [
    {
        "name": "claude-fable-5-2",
        "display_name": "Claude Fable 5.2 (Anthropic)",
        "use": CLAUDE_CHAT_MODEL,
        "model": "claude-fable-5-2",
        "api_key": "$ANTHROPIC_API_KEY",
        "default_request_timeout": 600.0,
        "max_retries": 2,
        "retry_max_attempts": 1,
        "max_tokens": 64000,
        "context_window": 1000000,  # Anthropic's overview, 2026-12-11 audit
        "supports_vision": True,
        **ANTHROPIC_ALWAYS_ON_THINKING_CONFIG,
        "reasoning": _anthropic_effort_contract(),
    },
    {
        "name": "claude-opus-5-6",
        "display_name": "Claude Opus 5.6 (Anthropic)",
        "use": CLAUDE_CHAT_MODEL,
        "model": "claude-opus-5-6",
        "api_key": "$ANTHROPIC_API_KEY",
        "default_request_timeout": 600.0,
        "max_retries": 2,
        "retry_max_attempts": 1,
        "max_tokens": 64000,
        "context_window": 1000000,  # Anthropic's overview, 2026-12-24 audit
        "supports_vision": True,
        **ANTHROPIC_ALWAYS_ON_THINKING_CONFIG,
        "reasoning": _anthropic_effort_contract(),
    },
    {
        "name": "claude-opus-5-5",
        "display_name": "Claude Opus 5.5 (Anthropic)",
        "use": CLAUDE_CHAT_MODEL,
        "model": "claude-opus-5-5",
        "api_key": "$ANTHROPIC_API_KEY",
        "default_request_timeout": 600.0,
        "max_retries": 2,
        "retry_max_attempts": 1,
        "max_tokens": 64000,
        "context_window": 1000000,  # 1M (Anthropic's overview; docs/model-audit-log.md, 2026-09-26 pass)
        "supports_vision": True,
        **ANTHROPIC_ALWAYS_ON_THINKING_CONFIG,
        "reasoning": _anthropic_effort_contract(),
    },
    {
        "name": "claude-sonnet-5-6",
        "display_name": "Claude Sonnet 5.6 (Anthropic)",
        "use": CLAUDE_CHAT_MODEL,
        "model": "claude-sonnet-5-6",
        "api_key": "$ANTHROPIC_API_KEY",
        "default_request_timeout": 600.0,
        "max_retries": 2,
        "retry_max_attempts": 1,
        "max_tokens": 64000,
        "context_window": 1000000,  # Anthropic's overview, 2026-12-24 audit
        "supports_vision": True,
        **ANTHROPIC_ALWAYS_ON_THINKING_CONFIG,
        "reasoning": _anthropic_effort_contract(),
    },
    {
        "name": "claude-sonnet-5-5",
        "display_name": "Claude Sonnet 5.5 (Anthropic)",
        "use": CLAUDE_CHAT_MODEL,
        "model": "claude-sonnet-5-5",
        "api_key": "$ANTHROPIC_API_KEY",
        "default_request_timeout": 600.0,
        "max_retries": 2,
        "retry_max_attempts": 1,
        "max_tokens": 64000,
        "context_window": 1000000,  # 1M (Anthropic's overview; docs/model-audit-log.md, 2026-09-28 pass)
        "supports_vision": True,
        **ANTHROPIC_ALWAYS_ON_THINKING_CONFIG,
        "reasoning": _anthropic_effort_contract(),
    },
    {
        "name": "claude-haiku-5-5",
        "display_name": "Claude Haiku 5.5 (Anthropic)",
        "use": CLAUDE_CHAT_MODEL,
        "model": "claude-haiku-5-5",
        "api_key": "$ANTHROPIC_API_KEY",
        "default_request_timeout": 600.0,
        "max_retries": 2,
        "retry_max_attempts": 1,
        "max_tokens": 64000,
        # No `context_window`: a prompt past 100K bills 5x, and the 150,000 trigger a
        # declared 1M window reaches would make that tier routine, so Haiku compacts at 32,000.
        "supports_vision": True,
        **ANTHROPIC_ADAPTIVE_THINKING_CONFIG,
        "reasoning": _anthropic_effort_contract(max_without_thinking="high"),
    },
]


def _muse_effort_contract() -> dict:
    """The contract of Meta's Muse models, direct and routed.

    They always reason (`none` gets a 400). With no effort sent, Muse Ember runs
    at `max` and Muse Spark at `high`, so a title or a summary would think longer
    than most turns; `medium` is this fork's default.
    """
    return {"reasoning": {"thinking": "required", "dialect": "none", "effort": {"values": ["minimal", "low", "medium", "high", "xhigh", "max"], "default": "medium"}}}


def _openrouter_model(
    name: str,
    display_name: str,
    model: str,
    *,
    supports_vision: bool = False,
    supports_thinking: bool = True,
    max_tokens: int = 32000,
    temperature: float | None = None,
    context_window: int | None = None,
    reasoning: dict | None = None,
) -> dict:
    """Build one OpenRouter model entry (shared api_key + base_url + defaults).

    ``context_window`` is set only where a provider page or the audit log gives
    the window; a declared one raises compaction to half its prompt space, up to
    ``summarization.trigger`` (an undeclared one compacts at 32,000 at most).
    """
    entry: dict = {
        "name": name,
        "display_name": display_name,
        "use": "langchain_openai:ChatOpenAI",
        "model": model,
        "api_key": "$OPENROUTER_API_KEY",
        "base_url": "https://openrouter.ai/api/v1",
        "request_timeout": 600.0,
        "max_retries": 2,
        "max_tokens": max_tokens,
    }
    if context_window is not None:
        entry["context_window"] = context_window
    if temperature is not None:
        entry["temperature"] = temperature
    entry["supports_vision"] = supports_vision
    if supports_thinking:
        entry["supports_thinking"] = True
    if reasoning is not None:
        entry["reasoning"] = reasoning
    return entry


# One OPENROUTER_API_KEY reaches every provider. Claude Fable (the flagship,
# offered here for OpenRouter-only users — every other Claude lives on the direct
# Anthropic bundle above) plus the current xAI / OpenAI / Google / Meta flagships
# and strong open alternatives (MiniMax, Qwen, Kimi, Mistral, DeepSeek, GLM,
# Nemotron). Slugs current as of 2026-07.
#
# Two slugs corrected in this refresh — both named models that never shipped, so
# selecting them failed at request time:
#   - `openai/gpt-5.5-codex` -> `openai/gpt-5.3-codex`. There is no 5.5/5.6 Codex;
#     5.3-Codex is still the newest agentic-coding variant.
#   - `google/gemini-3.5-pro` -> dropped. Gemini 3.5 Pro has slipped three times
#     and is still unreleased (Google shipped 3.6 Flash / 3.5 Flash-Lite / Flash
#     Cyber on 2026-07-21 with no Pro). The newest shipped Pro was then the older
#     `gemini-3.1-pro-preview`, which 3.5+ Flash already beat on coding, agentic
#     work and tool use — so the Gemini slot is one Flash entry, upgraded to 3.6.
#     The Pro slot lives in Google's home block: Gemini 4 Argon (GA 2026-10-13)
#     held it until Gemini 4 Carbon passed it on OpenRouter usage (2026-11-16).
#
# One flagship per lab, with two deliberate exceptions where a lab's top tier is
# really two models at very different prices: Anthropic routes **Fable 5.2 and
# Opus 5.6**, OpenAI routes **GPT-6.3 Astra and GPT-6.2 Sol**. Routing only the
# dearer of each pair bills an OpenRouter-only user 2x for work the cheaper one
# does; routing only the cheaper puts the lab's best model out of reach on that
# key. FORK.md's audit, step 3, is where the rule and its exceptions live.
# DeepSeek also routes V4.1 Flash beside V4 Pro under the acclaimed-smaller-
# sibling rule (step 2): #1 on OpenRouter's rankings in every window for three
# audits running (2026-11-16).
#
# display_name markers (kept in sync with config.example.yaml's OpenRouter block):
#   (p)                  zero-data-retention NOT guaranteed (routed via OpenRouter to
#                        a third-party provider that may log prompts) — unlike the
#                        direct Anthropic bundle above.
#
# Prices are NOT in the name. They live in `MODEL_PRICES` below and are stamped
# onto each entry as a structured `price:` / `discount:` block. A name is a
# label; a price is data, and embedding one in the other meant the number a user
# read and the number they were billed against were two copies that could drift
# — and a discount could only "end" by someone editing a string.
OPENROUTER_BUNDLE_MODELS: list[dict] = [
    # 1,000,000 (OpenRouter's smallest host window, 2026-12-11 audit).
    _openrouter_model("openrouter-fable-5-2", "Claude Fable 5.2 (OpenRouter) (p)", "anthropic/claude-fable-5.2", supports_vision=True, context_window=1000000),
    # 1,000,000 (OpenRouter's smallest host window, 2026-12-24 audit).
    _openrouter_model("openrouter-opus-5-6", "Claude Opus 5.6 (OpenRouter) (p)", "anthropic/claude-opus-5.6", supports_vision=True, context_window=1000000),
    # 500K (docs.x.ai; docs/model-audit-log.md, 2026-10-02 pass).
    _openrouter_model("openrouter-grok-4.7", "Grok 4.7 (OpenRouter) (p)", "x-ai/grok-4.7", supports_vision=True, context_window=500000),
    # 1,050,000 (OpenRouter's smallest host window, 2026-12-11 audit).
    _openrouter_model("openrouter-gpt-6.3-astra", "GPT-6.3 Astra (OpenRouter) (p)", "openai/gpt-6.3-astra", supports_vision=True, context_window=1050000),
    # 1,050,000 (OpenRouter's smallest host window, 2026-12-11 audit).
    _openrouter_model("openrouter-gpt-6.2-sol", "GPT-6.2 Sol (OpenRouter) (p)", "openai/gpt-6.2-sol", supports_vision=True, context_window=1050000),
    # 1,048,576 (OpenRouter's smallest host window, 2026-12-11 audit).
    _openrouter_model("openrouter-gemini-4-neon", "Gemini 4 Neon (OpenRouter) (p)", "google/gemini-4-neon", supports_vision=True, context_window=1048576),
    # Meta's most used model on OpenRouter (docs/model-audit-log.md, 2026-12-24 pass).
    # 1,048,576 (OpenRouter's smallest host window, 2026-12-24 audit).
    _openrouter_model(
        "openrouter-muse-ember-1.1",
        "Muse Ember 1.1 (OpenRouter) (p)",
        "meta/muse-ember-1.1",
        supports_vision=True,
        context_window=1048576,
        reasoning=_muse_effort_contract()["reasoning"],
    ),
    # 1,000,000 (OpenRouter's smallest host window, 2026-12-11 audit).
    _openrouter_model("openrouter-minimax-m4", "MiniMax M4 (OpenRouter) (p)", "minimax/minimax-m4", supports_vision=True, max_tokens=16000, temperature=1.0, context_window=1000000),
    # 1,000,000 (OpenRouter's smallest host window, 2026-12-11 audit).
    _openrouter_model("openrouter-qwen4-max", "Qwen4 Max (OpenRouter) (p)", "qwen/qwen4-max", supports_vision=True, context_window=1000000),
    # 262,144 (OpenRouter's smallest host window, 2026-12-24 audit).
    _openrouter_model("openrouter-kimi-k3.1-pro", "Kimi K3.1 Pro (OpenRouter) (p)", "moonshotai/kimi-k3.1-pro", supports_vision=True, context_window=262144),
    # 1,048,576 (OpenRouter's smallest host window, 2026-12-11 audit).
    _openrouter_model("openrouter-mistral-large-4", "Mistral Large 4 (OpenRouter) (p)", "mistralai/mistral-large-4-0", supports_vision=True, supports_thinking=False, context_window=1048576),
    # The GA build DeepSeek's own API serves as `deepseek-v4-pro`; bare `deepseek/deepseek-v4-pro` is the 0423 pre-GA build.
    # 1,000,000 (OpenRouter's smallest host window, 2026-12-11 audit).
    _openrouter_model("openrouter-deepseek-v4-pro", "DeepSeek V4 Pro (OpenRouter) (p)", "deepseek/deepseek-v4-pro-0813", context_window=1000000),
    # The snapshot DeepSeek's own `deepseek-flash` id serves (DeepSeek's change log, 2026-12-14).
    # 524,288 (OpenRouter's smallest host window, 2026-12-24 audit).
    _openrouter_model("openrouter-deepseek-v4.1-flash", "DeepSeek V4.1 Flash (OpenRouter) (p)", "deepseek/deepseek-v4.1-flash-1214", supports_vision=True, context_window=524288),
    # 262,144 (OpenRouter's smallest host window, 2026-12-24 audit).
    _openrouter_model("openrouter-glm-5.4", "GLM-5.4 (OpenRouter) (p)", "z-ai/glm-5.4", supports_vision=True, max_tokens=16000, context_window=262144),
    # 202,800 (OpenRouter's smallest host window, 2026-12-11 audit).
    _openrouter_model("openrouter-nemotron-3-ultra", "Nemotron 3 Ultra (OpenRouter) (p)", "nvidia/nemotron-3-ultra-550b-a55b", max_tokens=16000, context_window=202800),
]


# ── First-party "home" API bundles ─────────────────────────────────────────
# The direct-Anthropic bundle above enables the full Claude family on the native
# Anthropic API, while OpenRouter carries the flagships routed through one key.
# These bundles extend that same shape to every big-name lab that ships a
# first-party API: one bundle per provider, enabled when THAT provider's own key
# is present, so a lab's flagship is reachable through BOTH its home API and
# OpenRouter (the direct copy carries no `(p)` privacy caveat), and each lab's
# cheaper siblings are reachable through the home API only — mirroring how
# Anthropic's full lineup lives on the direct key while only Fable is doubled on
# OpenRouter. OpenRouter keeps its trim "one flagship per lab" set unchanged
# (including the GPT Sol + Codex double).
#
# Unlike the OpenRouter entries, these are direct/first-party, so their
# display_name carries the lab's own suffix — (OpenAI) / (xAI) / (Google) /
# (DeepSeek) / (Mistral) / (Moonshot) / (Qwen) / (MiniMax) / (z-ai), mirroring
# (Anthropic) — and never the `(p)` marker (no OpenRouter middleman). The price
# pair in the name is the provider's own list price; the OpenRouter-only promo
# stars stay on the OpenRouter entries. Slugs current as of 2026-08.
#
# The non-flagship siblings *look* like they follow each lab's tier naming, but
# that is an observation, not a rule you may apply: read every sibling id off the
# lab's own model list. Deriving one from the flagship's name is how the bundle
# came to ship `gpt-5.6-mini`, `grok-4.5-fast` and `glm-5.2-air`, none of which
# any lab released (FORK.md, audit log 2026-08-26).


def _home_openai_compat_model(
    name: str,
    display_name: str,
    model: str,
    *,
    api_key_env: str,
    base_url: str,
    supports_vision: bool = False,
    supports_thinking: bool = True,
    thinking_toggle: bool = False,
    max_tokens: int = 32000,
    temperature: float | None = None,
    responses_api: bool = False,
    context_window: int | None = None,
    effort_contract: dict | None = None,
    use: str = "langchain_openai:ChatOpenAI",
) -> dict:
    """Build one first-party OpenAI-compatible (`ChatOpenAI` + base_url) entry.

    ``responses_api`` routes the entry through OpenAI's Responses API. The
    gpt-6 family needs it: OpenAI rejects function tools for it on
    ``/v1/chat/completions``, and the factory's automatic switch skips any
    entry that names a ``base_url``, as every home entry does.

    ``thinking_toggle`` wires the shared ``extra_body.thinking`` enable/disable
    pair for gateways that honor it; otherwise the entry only advertises
    ``supports_thinking`` (mirroring how the OpenRouter copies of these models
    are handled — the reasoning switch is engaged without a provider-specific
    request field DeerFlow cannot verify for every lab).

    ``context_window`` is set only where a provider page or the audit log gives
    the window, as for ``_openrouter_model``.

    ``effort_contract`` holds the entry's ``reasoning:`` contract and any
    ``when_thinking_*`` templates that go with it (``_openai_gpt6_effort_contract``,
    ``_grok_effort_contract``).

    ``use`` names another client for a lab whose endpoint needs one (MiniMax, xAI).
    """
    entry: dict = {
        "name": name,
        "display_name": display_name,
        "use": use,
        "model": model,
        "api_key": f"${api_key_env}",
        "base_url": base_url,
        "request_timeout": 600.0,
        "max_retries": 2,
        "max_tokens": max_tokens,
    }
    if context_window is not None:
        entry["context_window"] = context_window
    if temperature is not None:
        entry["temperature"] = temperature
    if responses_api:
        entry["use_responses_api"] = True
        entry["output_version"] = "responses/v1"
    entry["supports_vision"] = supports_vision
    if supports_thinking:
        if thinking_toggle:
            entry.update(OPENAI_COMPAT_THINKING_CONFIG)
        else:
            entry["supports_thinking"] = True
    if effort_contract is not None:
        entry.update(effort_contract)
    return entry


def _openai_gpt6_effort_contract(*, always_reasons: bool) -> dict:
    """The direct GPT-6 entries' contract, the same as the Settings → Models preset.

    Astra and Sol always reason, at `medium` unless a mode picks another effort.
    Terra and Luna can turn reasoning off, which sends `reasoning_effort: none`.
    """
    effort: dict = {"values": ["low", "medium", "high", "xhigh", "max"], "aliases": {"minimal": "low"}}
    if always_reasons:
        effort["default"] = "medium"
        return {"reasoning": {"thinking": "required", "dialect": "none", "effort": effort}}
    effort["values"].insert(0, "none")
    return {
        "reasoning": {"thinking": "optional", "dialect": "none", "effort": effort},
        "when_thinking_enabled": {"reasoning_effort": "medium"},
        "when_thinking_disabled": {"reasoning_effort": "none"},
    }


def _grok_effort_contract(*, always_reasons: bool) -> dict:
    """The direct Grok entries' contract: the efforts api.x.ai took on 2027-01-01 (docs/cad-parity-fixes.md, F2).

    Grok 4.7 refuses `none`, so it always reasons, at xAI's own default `high` unless
    a mode picks another effort. Grok 4.3 sends `none` with thinking off. Its `default`
    answers a call with thinking on that names no effort, and wins over the template.
    """
    effort: dict = {"values": ["low", "medium", "high", "xhigh"], "default": "high", "aliases": {"minimal": "low", "max": "xhigh"}}
    if always_reasons:
        return {"reasoning": {"thinking": "required", "dialect": "none", "effort": effort}}
    effort["values"].insert(0, "none")
    effort["default"] = "low"
    return {
        "reasoning": {"thinking": "optional", "dialect": "none", "effort": effort},
        "when_thinking_enabled": {"reasoning_effort": "medium"},
        "when_thinking_disabled": {"reasoning_effort": "none"},
    }


def _home_deepseek_style_model(
    name: str,
    display_name: str,
    model: str,
    *,
    api_key_env: str,
    api_base: str,
    supports_vision: bool = False,
    max_tokens: int = 32000,
    thinking_toggle: bool = True,
    context_window: int | None = None,
) -> dict:
    """Build one first-party `PatchedChatDeepSeek` entry (DeepSeek / Moonshot).

    These labs' native endpoints honor the OpenAI-compatible ``extra_body``
    thinking toggle, so the entry ships the full enable/disable pair like the
    wizard's existing ``deepseek`` / ``kimi`` providers. Kimi K3.1 Pro does not:
    Moonshot rejects ``thinking`` and the fixed sampling parameters, so that
    entry sets ``thinking_toggle=False`` and sends neither.
    """
    entry = {
        "name": name,
        "display_name": display_name,
        "use": "deerflow.models.patched_deepseek:PatchedChatDeepSeek",
        "model": model,
        "api_base": api_base,
        "api_key": f"${api_key_env}",
        "timeout": 600.0,
        "max_retries": 2,
        "max_tokens": max_tokens,
    }
    if context_window is not None:
        entry["context_window"] = context_window
    entry["supports_vision"] = supports_vision
    entry["supports_thinking"] = True
    if thinking_toggle:
        entry.update(OPENAI_COMPAT_THINKING_CONFIG)
    return entry


def _home_gemini_model(name: str, display_name: str, model: str, *, max_tokens: int = 8192, supports_vision: bool = True, context_window: int | None = None) -> dict:
    """Build one first-party Gemini entry via the native `ChatGoogleGenerativeAI` SDK.

    The native SDK path in this repo does not wire a thinking toggle (the
    OpenRouter Gemini copy carries `supports_thinking` because OpenRouter drives
    reasoning), so these home entries advertise vision but not thinking, matching
    the existing ``google`` wizard provider. Users who want Gemini thinking use
    the OpenRouter entry or the `gemini_openai_gateway` provider.
    """
    entry = {
        "name": name,
        "display_name": display_name,
        "use": "langchain_google_genai:ChatGoogleGenerativeAI",
        "model": model,
        "api_key": "$GEMINI_API_KEY",
        "timeout": 600.0,
        "max_retries": 2,
        "max_tokens": max_tokens,
    }
    if context_window is not None:
        entry["context_window"] = context_window
    entry["supports_vision"] = supports_vision
    return entry


# OpenAI: GPT-6.3 Astra (flagship) + GPT-6.2 Sol (the cheaper half of the routed
# pair) + the two cheaper tiers. GPT-5.3 Codex left both blocks on 2026-11-13:
# OpenAI deprecated it for GPT-6 Sol. The tiers ship as Sol / Terra /
# Luna rather than a `-mini`/`-nano` pair, so `gpt-5.6-mini` never existed —
# Terra is the tier that took `mini`'s place and Luna the one below it.
# GPT-6.1 Terra (2026-10-26) replaced GPT-5.6 Terra in that tier, and GPT-6.2
# Astra and Sol (2026-11-21) replaced GPT-6 Astra and GPT-6.1 Sol, and GPT-6.3
# Astra replaced GPT-6.2 Astra on 2026-12-11, its release day. Their effort
# contracts mirror the Settings → Models preset (`_capabilities("openai", id)`).
OPENAI_HOME_BUNDLE_MODELS: list[dict] = [
    _home_openai_compat_model(
        "openai-gpt-6.3-astra",
        "GPT-6.3 Astra (OpenAI)",
        "gpt-6.3-astra",
        api_key_env="OPENAI_API_KEY",
        base_url="https://api.openai.com/v1",
        supports_vision=True,
        responses_api=True,
        effort_contract=_openai_gpt6_effort_contract(always_reasons=True),
        context_window=1050000,  # OpenAI's model page, 2026-12-11 audit
    ),
    _home_openai_compat_model(
        "openai-gpt-6.2-sol",
        "GPT-6.2 Sol (OpenAI)",
        "gpt-6.2-sol",
        api_key_env="OPENAI_API_KEY",
        base_url="https://api.openai.com/v1",
        supports_vision=True,
        responses_api=True,
        effort_contract=_openai_gpt6_effort_contract(always_reasons=True),
        context_window=1050000,  # OpenAI's own host on OpenRouter, 2026-12-11 audit
    ),
    _home_openai_compat_model(
        "openai-gpt-6.1-terra",
        "GPT-6.1 Terra (OpenAI)",
        "gpt-6.1-terra",
        api_key_env="OPENAI_API_KEY",
        base_url="https://api.openai.com/v1",
        supports_vision=True,
        responses_api=True,
        effort_contract=_openai_gpt6_effort_contract(always_reasons=False),
        context_window=1050000,  # OpenAI's model page, 2026-12-31
    ),
    _home_openai_compat_model(
        "openai-gpt-6-luna",
        "GPT-6 Luna (OpenAI)",
        "gpt-6-luna",
        api_key_env="OPENAI_API_KEY",
        base_url="https://api.openai.com/v1",
        supports_vision=True,
        max_tokens=16000,
        responses_api=True,
        effort_contract=_openai_gpt6_effort_contract(always_reasons=False),
        context_window=1050000,  # OpenAI's model page, 2026-12-31
    ),
]

# xAI: Grok 4.7 (flagship) + Grok 4.3 (the cheaper, 1M-context tier). There is
# no `grok-4.5-fast` in xAI's models table, and grok-4.5 was priced identically to
# 4.6, so 4.3 is the real cheaper pick. Prices are the <200K-prompt base tier.
#
# PatchedChatGrok calls xAI's Responses API and sends Grok's encrypted reasoning
# back after a tool call; Chat Completions has no field for it.
PATCHED_GROK = "deerflow.models.patched_grok:PatchedChatGrok"
XAI_HOME_BUNDLE_MODELS: list[dict] = [
    # 500K (docs.x.ai; docs/model-audit-log.md, 2026-10-02 pass).
    _home_openai_compat_model(
        "xai-grok-4.7",
        "Grok 4.7 (xAI)",
        "grok-4.7",
        api_key_env="XAI_API_KEY",
        base_url="https://api.x.ai/v1",
        supports_vision=True,
        context_window=500000,
        effort_contract=_grok_effort_contract(always_reasons=True),
        use=PATCHED_GROK,
    ),
    # 1M (xAI's models table; docs/model-audit-log.md, 2026-08-26 pass).
    _home_openai_compat_model(
        "xai-grok-4.3",
        "Grok 4.3 (xAI)",
        "grok-4.3",
        api_key_env="XAI_API_KEY",
        base_url="https://api.x.ai/v1",
        supports_vision=True,
        max_tokens=16000,
        context_window=1000000,
        effort_contract=_grok_effort_contract(always_reasons=False),
        use=PATCHED_GROK,
    ),
]

# Google: Gemini 4 Neon (flagship, the routed and doubled entry) + 3.8 Flash +
# 3.5 Flash-Lite (cheaper). Neon took Gemini 4 Carbon's slot, and 3.8 Flash's
# routed one, on 2026-12-11: it out-used both on OpenRouter every day from
# 12-01, while Carbon cost $4/$20 to its $3/$15. Carbon had taken Argon's slot
# the same way on 2026-11-16.
GOOGLE_HOME_BUNDLE_MODELS: list[dict] = [
    # 1,048,576 (Google's own host on OpenRouter, 2026-12-11 audit).
    _home_gemini_model("google-gemini-4-neon", "Gemini 4 Neon (Google)", "gemini-4-neon", context_window=1048576),
    # 1,048,576 (Google's own host on OpenRouter, 2026-12-11 audit).
    _home_gemini_model("google-gemini-3.8-flash", "Gemini 3.8 Flash (Google)", "gemini-3.8-flash", context_window=1048576),
    # 1,048,576 (Google's own host on OpenRouter, 2026-12-31).
    _home_gemini_model("google-gemini-3.5-flash-lite", "Gemini 3.5 Flash-Lite (Google)", "gemini-3.5-flash-lite", context_window=1048576),
]

# DeepSeek: V4 Pro (flagship) + V4.1 Flash (cheaper). V4.1 Flash's id is
# `deepseek-flash`; the old `deepseek-v4-flash` id is only temporarily routed to it.
DEEPSEEK_HOME_BUNDLE_MODELS: list[dict] = [
    # 1,000,000 (DeepSeek's pricing page, 2026-12-11 audit).
    _home_deepseek_style_model("deepseek-v4-pro", "DeepSeek V4 Pro (DeepSeek)", "deepseek-v4-pro", api_key_env="DEEPSEEK_API_KEY", api_base="https://api.deepseek.com", supports_vision=False, max_tokens=8192, context_window=1000000),
    # 1,000,000 (DeepSeek's pricing page, 2026-12-11 audit). Images: DeepSeek's vision guide, 2027-01-01; V4 Pro takes none.
    _home_deepseek_style_model("deepseek-v4.1-flash", "DeepSeek V4.1 Flash (DeepSeek)", "deepseek-flash", api_key_env="DEEPSEEK_API_KEY", api_base="https://api.deepseek.com", supports_vision=True, max_tokens=8192, context_window=1000000),
]

# Mistral: Large 4 (flagship, GA 2026-11-05) + Small 4. Mistral deprecated Large 3
# and Medium 3.5 on 2026-10-31 (retiring 2027-04-30) and named Large 4 the
# replacement for both. Mistral's model page lists no reasoning control for Large
# 4, so the family ships without thinking (matching the OpenRouter entry). Ids are
# pinned versions (`mistral-large-4-0`, `mistral-small-2603`), never a `*-latest`
# alias: an alias re-points silently, so the name, the slug and the price drift
# apart with nothing raising.
MISTRAL_HOME_BUNDLE_MODELS: list[dict] = [
    # 1,048,576 (Mistral's own host on OpenRouter, 2026-12-11 audit).
    _home_openai_compat_model("mistral-large-4", "Mistral Large 4 (Mistral)", "mistral-large-4-0", api_key_env="MISTRAL_API_KEY", base_url="https://api.mistral.ai/v1", supports_vision=True, supports_thinking=False, context_window=1048576),
    # 262,144 (256K on Mistral's model page; its own host on OpenRouter, 2026-12-31).
    _home_openai_compat_model(
        "mistral-small-4", "Mistral Small 4 (Mistral)", "mistral-small-2603", api_key_env="MISTRAL_API_KEY", base_url="https://api.mistral.ai/v1", supports_vision=True, supports_thinking=False, max_tokens=16000, context_window=262144
    ),
]

# Moonshot/Kimi: K3.1 Pro (flagship, 2026-10-23) + K3 (the previous generation,
# still widely used), via the international endpoint. Both always think and
# reject the thinking switch. K3 replaced K2.6 on 2026-11-13: K2.6 is closed to
# new Moonshot accounts and retires in late December 2026.
MOONSHOT_HOME_BUNDLE_MODELS: list[dict] = [
    _home_deepseek_style_model(
        "moonshot-kimi-k3.1-pro",
        "Kimi K3.1 Pro (Moonshot)",
        "kimi-k3.1-pro",
        api_key_env="MOONSHOT_API_KEY",
        api_base="https://api.moonshot.ai/v1",
        supports_vision=True,
        max_tokens=32768,
        thinking_toggle=False,
        context_window=1048576,  # Moonshot's own host on OpenRouter, 2026-12-11 audit
    ),
    _home_deepseek_style_model(
        "moonshot-kimi-k3",
        "Kimi K3 (Moonshot)",
        "kimi-k3",
        api_key_env="MOONSHOT_API_KEY",
        api_base="https://api.moonshot.ai/v1",
        supports_vision=True,
        max_tokens=32768,
        thinking_toggle=False,
        context_window=1048576,  # Moonshot's pricing page, 2026-12-31
    ),
]

# Qwen (Alibaba DashScope, international OpenAI-compatible endpoint): Qwen4 Max
# (flagship, pay-as-you-go from 2026-11-16, replacing Qwen3.8 Max) + 3.7 Plus
# (cheaper).
QWEN_HOME_BUNDLE_MODELS: list[dict] = [
    # 1,000,000 (Alibaba's pricing page, 2026-12-11 audit).
    _home_openai_compat_model("qwen-4-max", "Qwen4 Max (Qwen)", "qwen4-max", api_key_env="DASHSCOPE_API_KEY", base_url="https://dashscope-intl.aliyuncs.com/compatible-mode/v1", supports_vision=True, context_window=1000000),
    # 1,000,000 (Alibaba's model page, 2026-12-31). Images: Model Studio's vision page, 2027-01-01.
    _home_openai_compat_model(
        "qwen-3.7-plus", "Qwen3.7 Plus (Qwen)", "qwen3.7-plus", api_key_env="DASHSCOPE_API_KEY", base_url="https://dashscope-intl.aliyuncs.com/compatible-mode/v1", supports_vision=True, max_tokens=16000, context_window=1000000
    ),
]

# MiniMax (international endpoint): M4 (flagship) + M3.1 Flash (cheaper), both
# multimodal. M3.1 Flash replaced M2.7, which MiniMax closed to new users on
# 2026-10-19 and retires on 2026-11-18; M4 replaced M3 on 2026-12-11, once
# MiniMax listed M3 under "Legacy Models".
#
# PatchedChatMiniMax sends the output limit as MiniMax's `max_tokens` and keeps the
# model's reasoning; the stock ChatOpenAI loses both.
PATCHED_MINIMAX = "deerflow.models.patched_minimax:PatchedChatMiniMax"
MINIMAX_HOME_BUNDLE_MODELS: list[dict] = [
    # 1,000,000 (MiniMax's models page, 2026-12-11 audit).
    _home_openai_compat_model(
        "minimax-m4", "MiniMax M4 (MiniMax)", "MiniMax-M4", api_key_env="MINIMAX_API_KEY", base_url="https://api.minimax.io/v1", supports_vision=True, max_tokens=16000, temperature=1.0, context_window=1000000, use=PATCHED_MINIMAX
    ),
    # 1,000,000 (MiniMax's models page, 2026-12-11 audit).
    _home_openai_compat_model(
        "minimax-m3.1-flash",
        "MiniMax M3.1 Flash (MiniMax)",
        "MiniMax-M3.1-Flash",
        api_key_env="MINIMAX_API_KEY",
        base_url="https://api.minimax.io/v1",
        supports_vision=True,
        max_tokens=16000,
        temperature=1.0,
        context_window=1000000,
        use=PATCHED_MINIMAX,
    ),
]

# Meta: Muse Ember 1.1 (the routed flagship: Meta's most used model on OpenRouter)
# + Muse Spark 1.3 (the larger model Meta pairs it with). Muse Wonder stays out
# while Meta calls it a preview. Meta's examples name the key MODEL_API_KEY; this
# fork reads META_API_KEY, so that an unrelated variable with that general name
# never enables the block.
META_HOME_BUNDLE_MODELS: list[dict] = [
    # 1,048,576 for both (Meta's models page, 2026-12-25).
    _home_openai_compat_model(
        "meta-muse-ember-1.1", "Muse Ember 1.1 (Meta)", "muse-ember-1.1", api_key_env="META_API_KEY", base_url="https://api.meta.ai/v1", supports_vision=True, context_window=1048576, effort_contract=_muse_effort_contract()
    ),
    _home_openai_compat_model(
        "meta-muse-spark-1.3", "Muse Spark 1.3 (Meta)", "muse-spark-1.3", api_key_env="META_API_KEY", base_url="https://api.meta.ai/v1", supports_vision=True, context_window=1048576, effort_contract=_muse_effort_contract()
    ),
]

# Zhipu / z.ai: GLM-5.4 (flagship, 2026-12-11) + GLM-5.3 (the previous
# generation, which still out-used 5.4 on most days on OpenRouter) + GLM-5.3
# Flash (cheaper; replaced GLM-4.5 Air on 2026-10-02). GLM-5.4 only accepts
# thinking enabled and keeps its reasoning between turns by default
# (clear_thinking false), so it carries a reasoning contract with history
# `preserve`; its effort vocabulary is GLM-5.3 Flash's. GLM-5.3 Flash cannot disable thinking and only accepts
# low/high/max effort, so it carries the same reasoning contract as the
# standalone `zai` GLM-5.3-Flash provider below rather than the plain
# OpenAI-compatible shape GLM-5.3 uses.
ZAI_HOME_BUNDLE_MODELS: list[dict] = [
    {
        "name": "zai-glm-5.4",
        "display_name": "GLM-5.4 (z-ai)",
        "use": "deerflow.models.patched_deepseek:PatchedChatDeepSeek",
        "model": "glm-5.4",
        "api_base": "https://api.z.ai/api/paas/v4",
        "api_key": "$ZAI_API_KEY",
        "timeout": 600.0,
        "max_retries": 2,
        "temperature": 1.0,
        "top_p": 0.95,
        "max_tokens": 131072,
        "context_window": 1000000,
        "supports_vision": True,
        "stream_usage": False,
        "reasoning": {
            "thinking": "required",
            "dialect": "openai_extra_body",
            "history": "preserve",
            "effort": {
                "values": ["low", "high", "max"],
                "default": "high",
                "aliases": {"minimal": "low", "medium": "high"},
            },
        },
        "extra_body": {"tool_stream": True},
    },
    # 1,048,576 (Z.AI's own host on OpenRouter, 2026-12-11 audit).
    _home_openai_compat_model("zai-glm-5.3", "GLM-5.3 (z-ai)", "glm-5.3", api_key_env="ZAI_API_KEY", base_url="https://api.z.ai/api/paas/v4", supports_vision=False, max_tokens=16000, context_window=1048576),
    {
        "name": "zai-glm-5.3-flash",
        "display_name": "GLM-5.3 Flash (z-ai)",
        "use": "deerflow.models.patched_deepseek:PatchedChatDeepSeek",
        "model": "glm-5.3-flash",
        "api_base": "https://api.z.ai/api/paas/v4",
        "api_key": "$ZAI_API_KEY",
        "timeout": 600.0,
        "max_retries": 2,
        "temperature": 1.0,
        "top_p": 0.95,
        "max_tokens": 131072,
        "context_window": 1000000,
        "supports_vision": True,
        "stream_usage": False,
        "reasoning": {
            "thinking": "required",
            "dialect": "openai_extra_body",
            "history": "clear",
            "effort": {
                "values": ["low", "high", "max"],
                "default": "high",
                "aliases": {"minimal": "low", "medium": "high"},
            },
        },
        "extra_body": {"tool_stream": True},
    },
]

# ── Machine-readable pricing: the single source of truth ─────────────────────
# A model's price lives here, as data, and is stamped onto the entry as a
# structured `price:` / `discount:` block. It is deliberately NOT in the
# display_name: a name is a label, and embedding the price in it meant the
# figure a user read and the figure they were billed against were two copies of
# one number that could drift apart. It also made a discount impossible to
# expire without a human editing a string, which is exactly how a chat header
# ends up advertising a promotion that ended months ago.
#
# `discount` carries the provider's temporary rate and, when the provider has
# announced one, the date it ends. Past that date the discount stops being
# applied on its own (see deerflow/pricing.py). Omitting `until` means "no end
# date announced" -- inventing one would expire a live discount early.
#
# Keep this table, the `config.example.yaml` marker blocks, and FORK.md in sync;
# `tests/test_config_integrity.py` and `tests/test_setup_wizard.py` pin it.
MODEL_PRICES: dict[str, dict] = {
    "claude-fable-5-2": {"price": {"currency": "USD", "input": 8.0, "output": 40.0, "cache_hit": 0.2}},  # 0.025x, not the usual 0.1x
    "claude-opus-5-6": {"price": {"currency": "USD", "input": 4.0, "output": 20.0, "cache_hit": 0.2}},  # 0.05x
    "claude-opus-5-5": {"price": {"currency": "USD", "input": 4.0, "output": 20.0, "cache_hit": 0.2}},  # 0.05x
    "claude-sonnet-5-6": {"price": {"currency": "USD", "input": 2.0, "output": 10.0, "cache_hit": 0.1}},  # 0.05x
    "claude-sonnet-5-5": {"price": {"currency": "USD", "input": 2.0, "output": 10.0, "cache_hit": 0.1}},  # 0.05x
    # Haiku 5.5 bills by prompt length: these are the <=100K-token rates; a longer
    # prompt pays $0.50/$2.50 (cache $0.05). Read off Anthropic's pricing page 2026-10-10.
    "claude-haiku-5-5": {"price": {"currency": "USD", "input": 0.1, "output": 0.5, "cache_hit": 0.01}},
    # DeepSeek bills peak/off-peak since 2026-08-16; these are the peak (upper-bound)
    # rates, matching config.example.yaml. Off-peak is exactly half.
    "deepseek-v4-pro": {"price": {"currency": "USD", "input": 1.32, "output": 3.96}},
    "deepseek-v4.1-flash": {"price": {"currency": "USD", "input": 0.3, "output": 1.2}},
    # Google's introductory rate, read off its own pricing page 2026-09-26.
    "google-gemini-3.8-flash": {"price": {"currency": "USD", "input": 1.5, "output": 7.5}, "discount": {"input": 0.75, "output": 3.75, "until": date(2026, 12, 31)}},
    "google-gemini-3.5-flash-lite": {"price": {"currency": "USD", "input": 0.3, "output": 2.5}},
    # The standard rate: Google's $2/$10 introductory rate through 2026-11-30 is a
    # discount that could not be read off Google's own page, so it is not shipped.
    "google-gemini-4-neon": {"price": {"currency": "USD", "input": 3.0, "output": 15.0}},
    # MiniMax made M3's 50% cut permanent (pricing page, 2026-11-10): this is the
    # <=512K-token rate, now its standard price; longer prompts bill $0.60/$2.40.
    "minimax-m4": {"price": {"currency": "USD", "input": 0.8, "output": 3.1, "cache_hit": 0.05}},
    "minimax-m3.1-flash": {"price": {"currency": "USD", "input": 0.15, "output": 0.6, "cache_hit": 0.015}},
    "mistral-large-4": {"price": {"currency": "USD", "input": 0.7, "output": 2.1, "cache_hit": 0.07}},
    "mistral-small-4": {"price": {"currency": "USD", "input": 0.15, "output": 0.6}},
    "moonshot-kimi-k3.1-pro": {"price": {"currency": "USD", "input": 2.0, "output": 10.0, "cache_hit": 0.2}},
    "moonshot-kimi-k3": {"price": {"currency": "USD", "input": 3.0, "output": 15.0, "cache_hit": 0.3}},
    "openai-gpt-6.3-astra": {"price": {"currency": "USD", "input": 8.0, "output": 40.0}},
    "openai-gpt-6.2-sol": {"price": {"currency": "USD", "input": 2.0, "output": 10.0}},
    "openai-gpt-6.1-terra": {"price": {"currency": "USD", "input": 1.0, "output": 5.0}},
    "openai-gpt-6-luna": {"price": {"currency": "USD", "input": 0.1, "output": 0.5}},
    "openrouter-fable-5-2": {"price": {"currency": "USD", "input": 8.0, "output": 40.0}},
    "openrouter-opus-5-6": {"price": {"currency": "USD", "input": 4.0, "output": 20.0}},
    "openrouter-grok-4.7": {"price": {"currency": "USD", "input": 2.0, "output": 6.0}},
    "openrouter-gpt-6.3-astra": {"price": {"currency": "USD", "input": 8.0, "output": 40.0}},
    "openrouter-gpt-6.2-sol": {"price": {"currency": "USD", "input": 2.0, "output": 10.0}},
    # OpenRouter shows 50% off on every endpoint for this model, all of them Google's
    # own, and no end date; the `until` is inherited from the home entry's
    # Google-announced window for the same introductory rate.
    "openrouter-gemini-4-neon": {"price": {"currency": "USD", "input": 3.0, "output": 15.0}},
    "openrouter-muse-ember-1.1": {"price": {"currency": "USD", "input": 0.07, "output": 0.35}},
    # MiniMax's permanent rate; the old 60%-off OpenRouter promotion ended.
    "openrouter-minimax-m4": {"price": {"currency": "USD", "input": 0.8, "output": 3.1}},
    # The list rate is Alibaba's own $1.50/$4.50 International price. OpenRouter
    # badges the model 5% off, on the one endpoint standard routing reaches; only
    # the opt-in US regional endpoint charges list (model page, 2026-12-05). No
    # end date is stated, so the discount has no `until:`.
    "openrouter-qwen4-max": {"price": {"currency": "USD", "input": 1.5, "output": 4.5}, "discount": {"input": 1.425, "output": 4.275}},
    "openrouter-kimi-k3.1-pro": {"price": {"currency": "USD", "input": 2.0, "output": 10.0, "cache_hit": 0.2}},
    "openrouter-mistral-large-4": {"price": {"currency": "USD", "input": 0.7, "output": 2.1, "cache_hit": 0.07}},
    # DeepSeek's own endpoint on the 0813 listing bills its peak/off-peak schedule;
    # this is the peak (upper-bound) rate, the same as the home block.
    "openrouter-deepseek-v4-pro": {"price": {"currency": "USD", "input": 1.32, "output": 3.96}},
    "openrouter-deepseek-v4.1-flash": {"price": {"currency": "USD", "input": 0.3, "output": 1.2}},
    "openrouter-glm-5.4": {"price": {"currency": "USD", "input": 1.4, "output": 4.4}},
    "openrouter-nemotron-3-ultra": {"price": {"currency": "USD", "input": 0.5, "output": 2.2}},
    "qwen-4-max": {"price": {"currency": "USD", "input": 1.5, "output": 4.5}},
    "qwen-3.7-plus": {"price": {"currency": "USD", "input": 0.4, "output": 1.6}},
    "xai-grok-4.7": {"price": {"currency": "USD", "input": 2.0, "output": 6.0}},
    "xai-grok-4.3": {"price": {"currency": "USD", "input": 1.25, "output": 2.5}},
    "zai-glm-5.4": {"price": {"currency": "USD", "input": 1.4, "output": 4.4}},
    "zai-glm-5.3": {"price": {"currency": "USD", "input": 1.4, "output": 4.4}},
    "zai-glm-5.3-flash": {"price": {"currency": "USD", "input": 0.15, "output": 0.5}},
    "meta-muse-ember-1.1": {"price": {"currency": "USD", "input": 0.07, "output": 0.35, "cache_hit": 0.002}},
    "meta-muse-spark-1.3": {"price": {"currency": "USD", "input": 1.25, "output": 4.25, "cache_hit": 0.15}},
}


def _apply_prices(models: list[dict]) -> list[dict]:
    """Stamp the structured `price:` / `discount:` block onto every known entry."""
    for entry in models:
        record = MODEL_PRICES.get(entry.get("name", ""))
        if record is None:
            continue
        entry.setdefault("price", dict(record["price"]))
        if "discount" in record:
            entry.setdefault("discount", dict(record["discount"]))
    return models


for _bundle in (
    ANTHROPIC_BUNDLE_MODELS,
    OPENROUTER_BUNDLE_MODELS,
    OPENAI_HOME_BUNDLE_MODELS,
    XAI_HOME_BUNDLE_MODELS,
    GOOGLE_HOME_BUNDLE_MODELS,
    DEEPSEEK_HOME_BUNDLE_MODELS,
    MISTRAL_HOME_BUNDLE_MODELS,
    MOONSHOT_HOME_BUNDLE_MODELS,
    QWEN_HOME_BUNDLE_MODELS,
    MINIMAX_HOME_BUNDLE_MODELS,
    ZAI_HOME_BUNDLE_MODELS,
    META_HOME_BUNDLE_MODELS,
):
    _apply_prices(_bundle)
del _bundle


# Registry consumed by the config-block generator, the auto-config regression
# tests, and the config.example.yaml ↔ wizard parity check: provider marker slug
# -> (gating env var, bundle). Keep this in sync with the PROVIDERS list in
# scripts/sync-api-key-models.py and the marker blocks in config.example.yaml.
HOME_API_BUNDLES: dict[str, tuple[str, list[dict]]] = {
    "openai": ("OPENAI_API_KEY", OPENAI_HOME_BUNDLE_MODELS),
    "xai": ("XAI_API_KEY", XAI_HOME_BUNDLE_MODELS),
    "google": ("GEMINI_API_KEY", GOOGLE_HOME_BUNDLE_MODELS),
    "deepseek": ("DEEPSEEK_API_KEY", DEEPSEEK_HOME_BUNDLE_MODELS),
    "mistral": ("MISTRAL_API_KEY", MISTRAL_HOME_BUNDLE_MODELS),
    "moonshot": ("MOONSHOT_API_KEY", MOONSHOT_HOME_BUNDLE_MODELS),
    "qwen": ("DASHSCOPE_API_KEY", QWEN_HOME_BUNDLE_MODELS),
    "minimax": ("MINIMAX_API_KEY", MINIMAX_HOME_BUNDLE_MODELS),
    "zai": ("ZAI_API_KEY", ZAI_HOME_BUNDLE_MODELS),
    "meta": ("META_API_KEY", META_HOME_BUNDLE_MODELS),
}


def with_thinking_support(provider: LLMProvider, supports_thinking: bool) -> LLMProvider:
    """Return a copy of *provider* with thinking-capability flags applied.

    For generic OpenAI-compatible gateways the wizard cannot infer whether the
    user-supplied model supports thinking/reasoning. When the user confirms
    support we also wire the common OpenAI-compatible enable/disable toggles so
    the runtime can switch thinking on and off; otherwise we record the
    capability as unsupported. The shared provider definition is never mutated.
    """
    if supports_thinking:
        extra_config = {**provider.extra_config, **OPENAI_COMPAT_THINKING_CONFIG}
    else:
        extra_config = {**provider.extra_config, "supports_thinking": False}
    return replace(provider, extra_config=extra_config)


LLM_PROVIDERS: list[LLMProvider] = [
    LLMProvider(
        name="byteplus_agentplan",
        display_name="BytePlus Agent Plan",
        description="One key for LLM, Seedream images/slides & Seedance 2.5 video (Personal & Team)",
        use="deerflow.models.patched_deepseek:PatchedChatDeepSeek",
        models=[
            "dola-seed-2.1-turbo",
            "deepseek-v4-pro",
            "deepseek-v4.1-flash",
            "deepseek-v4.1-flash-economy",
            "seed-2.0-lite",
            "seed-2.0-mini",
        ],
        default_model="dola-seed-2.1-turbo",
        env_var="BYTEPLUS_AGENTPLAN_API_KEY",
        package="langchain-deepseek",
        extra_config={
            "api_base": "https://ark.ap-southeast.bytepluses.com/api/plan/v3",
            "timeout": 600.0,
            "max_retries": 2,
            "supports_vision": True,
            "supports_reasoning_effort": True,
            **OPENAI_COMPAT_THINKING_CONFIG,
        },
        model_vision_overrides={
            "dola-seed-2.1-turbo": True,
            "deepseek-v4.1-flash": True,
            "seed-2.0-lite": True,
            "seed-2.0-mini": True,
            "deepseek-v4-pro": False,
            "deepseek-v4.1-flash-economy": False,
        },
        sandbox_env_vars=("BYTEPLUS_AGENTPLAN_API_KEY",),
    ),
    LLMProvider(
        name="volcengine",
        display_name="Volcengine Doubao",
        description="Doubao Seed with thinking support",
        use="deerflow.models.patched_deepseek:PatchedChatDeepSeek",
        models=["doubao-seed-1-8-251228"],
        default_model="doubao-seed-1-8-251228",
        env_var="VOLCENGINE_API_KEY",
        package="langchain-deepseek",
        extra_config={
            "api_base": "https://ark.cn-beijing.volces.com/api/v3",
            "timeout": 600.0,
            "max_retries": 2,
            "supports_vision": True,
            "supports_reasoning_effort": True,
            **OPENAI_COMPAT_THINKING_CONFIG,
        },
    ),
    LLMProvider(
        name="volcengine_codingplan",
        display_name="Volcengine Coding Plan",
        description="One key, multi-vendor models (Doubao/GLM/DeepSeek/Kimi/MiniMax)",
        use="deerflow.models.patched_deepseek:PatchedChatDeepSeek",
        models=[
            "doubao-seed-2.0-code",
            "doubao-seed-2.0-pro",
            "doubao-seed-2.0-lite",
            "doubao-seed-code",
            "minimax-m2.7",
            "minimax-m3",
            "glm-5.2",
            "deepseek-v4-flash",
            "deepseek-v4-pro",
            "kimi-k2.6",
            "kimi-k2.7-code",
        ],
        default_model="glm-5.2",
        env_var="VOLCENGINE_API_KEY",
        package="langchain-deepseek",
        extra_config={
            "api_base": "https://ark.cn-beijing.volces.com/api/coding/v3",
            "timeout": 600.0,
            "max_retries": 2,
            "supports_vision": True,
            "supports_reasoning_effort": True,
            **OPENAI_COMPAT_THINKING_CONFIG,
        },
        model_vision_overrides={
            "doubao-seed-2.0-code": True,
            "doubao-seed-2.0-pro": True,
            "doubao-seed-2.0-lite": True,
            "doubao-seed-code": True,
            "minimax-m2.7": False,
            "minimax-m3": True,
            "glm-5.2": False,
            "deepseek-v4-flash": False,
            "deepseek-v4-pro": False,
            "kimi-k2.6": False,
            "kimi-k2.7-code": False,
        },
    ),
    LLMProvider(
        name="zai",
        display_name="Z.AI GLM-5.3-Flash",
        description="GLM-5.3-Flash with required thinking, low/high/max effort, and native vision",
        use="deerflow.models.patched_deepseek:PatchedChatDeepSeek",
        models=["glm-5.3-flash"],
        default_model="glm-5.3-flash",
        env_var="ZAI_API_KEY",
        package="langchain-deepseek",
        extra_config={
            "api_base": "https://api.z.ai/api/paas/v4",
            "timeout": 600.0,
            "max_retries": 2,
            "temperature": 1.0,
            "top_p": 0.95,
            "max_tokens": 131072,
            "context_window": 1000000,
            "supports_vision": True,
            # Declarative reasoning contract (issue #5073). GLM-5.3-Flash cannot
            # disable thinking and only accepts low/high/max effort, so the
            # contract keeps thinking on for every foreground and background
            # call, maps DeerFlow's generic minimal/medium presets onto the
            # provider vocabulary, and serializes clear_thinking=true so the
            # model does not require exact reasoning replay after summarization.
            # `default` also governs callers that never choose an effort
            # (summarization, title generation, subagents), so it stays at
            # `high` rather than the provider's deepest `max`; `max` remains
            # selectable in the composer.
            "reasoning": {
                "thinking": "required",
                "dialect": "openai_extra_body",
                "history": "clear",
                "effort": {
                    "values": ["low", "high", "max"],
                    "default": "high",
                    "aliases": {"minimal": "low", "medium": "high"},
                },
            },
            "extra_body": {"tool_stream": True},
            # Z.AI streams terminal usage without requiring OpenAI's undocumented
            # stream_options.include_usage request field.
            "stream_usage": False,
        },
    ),
    LLMProvider(
        name="openai",
        display_name="OpenAI",
        description="GPT-6.3 Astra + GPT-6.2 Sol + GPT-6.1 Terra + GPT-6 Luna (direct OpenAI API)",
        use="langchain_openai:ChatOpenAI",
        models=[entry["model"] for entry in OPENAI_HOME_BUNDLE_MODELS],
        default_model=OPENAI_HOME_BUNDLE_MODELS[0]["model"],
        env_var="OPENAI_API_KEY",
        package="langchain-openai",
        extra_config={
            "request_timeout": 600.0,
            "max_retries": 2,
            "max_tokens": 32000,
            "supports_vision": True,
        },
        bundle_models=OPENAI_HOME_BUNDLE_MODELS,
    ),
    LLMProvider(
        name="openai_responses",
        display_name="OpenAI Responses API",
        description="GPT-5 via /v1/responses",
        use="langchain_openai:ChatOpenAI",
        models=["gpt-5", "gpt-5-mini"],
        default_model="gpt-5",
        env_var="OPENAI_API_KEY",
        package="langchain-openai",
        extra_config={
            "request_timeout": 600.0,
            "max_retries": 2,
            "use_responses_api": True,
            "output_version": "responses/v1",
            "supports_vision": True,
        },
    ),
    LLMProvider(
        name="anthropic",
        display_name="Anthropic",
        description="Latest Claude Fable 5.2, Opus 5.6, Opus 5.5, Sonnet 5.6, Sonnet 5.5 and Haiku 5.5",
        use=CLAUDE_CHAT_MODEL,
        models=["claude-fable-5-2", "claude-opus-5-6", "claude-opus-5-5", "claude-sonnet-5-6", "claude-sonnet-5-5", "claude-haiku-5-5"],
        default_model="claude-opus-5-6",
        env_var="ANTHROPIC_API_KEY",
        package="langchain-anthropic",
        extra_config={
            "default_request_timeout": 600.0,
            "max_retries": 2,
            # The SDK already retries; keep the adapter from multiplying the attempts.
            "retry_max_attempts": 1,
            "max_tokens": 32000,
            "supports_vision": True,
            **ANTHROPIC_ADAPTIVE_THINKING_CONFIG,
        },
        bundle_models=ANTHROPIC_BUNDLE_MODELS,
        # These reject budget_tokens and thinking disabled, and think without being asked.
        model_omitted_config={entry["model"]: ("when_thinking_enabled", "when_thinking_disabled") for entry in ANTHROPIC_BUNDLE_MODELS if entry["when_thinking_disabled"]["thinking"]["type"] != "disabled"},
    ),
    LLMProvider(
        name="deepseek",
        display_name="DeepSeek",
        description="DeepSeek V4 Pro + V4.1 Flash with thinking support (direct DeepSeek API)",
        use="deerflow.models.patched_deepseek:PatchedChatDeepSeek",
        models=[entry["model"] for entry in DEEPSEEK_HOME_BUNDLE_MODELS],
        default_model=DEEPSEEK_HOME_BUNDLE_MODELS[0]["model"],
        env_var="DEEPSEEK_API_KEY",
        package="langchain-deepseek",
        extra_config={
            "api_base": "https://api.deepseek.com",
            "timeout": 600.0,
            "max_retries": 2,
            "max_tokens": 8192,
            "supports_vision": False,
            **OPENAI_COMPAT_THINKING_CONFIG,
        },
        bundle_models=DEEPSEEK_HOME_BUNDLE_MODELS,
    ),
    LLMProvider(
        name="google",
        display_name="Google Gemini",
        description="Gemini 4 Neon + 3.8 Flash + 3.5 Flash-Lite (native Gemini SDK, no thinking)",
        use="langchain_google_genai:ChatGoogleGenerativeAI",
        models=[entry["model"] for entry in GOOGLE_HOME_BUNDLE_MODELS],
        default_model=GOOGLE_HOME_BUNDLE_MODELS[0]["model"],
        env_var="GEMINI_API_KEY",
        package="langchain-google-genai",
        model_prompt="Gemini model ID",
        extra_config={
            "timeout": 600.0,
            "max_retries": 2,
            "max_tokens": 8192,
            "supports_vision": True,
        },
        bundle_models=GOOGLE_HOME_BUNDLE_MODELS,
    ),
    LLMProvider(
        name="gemini_openai_gateway",
        display_name="Gemini OpenAI-compatible",
        description="Gemini thinking via an OpenAI-compatible gateway",
        use="deerflow.models.patched_openai:PatchedChatOpenAI",
        models=["google/gemini-2.5-pro-preview"],
        default_model="google/gemini-2.5-pro-preview",
        env_var="GEMINI_API_KEY",
        package="langchain-openai",
        extra_config={
            "request_timeout": 600.0,
            "max_retries": 2,
            "max_tokens": 16384,
            "supports_vision": True,
            **OPENAI_COMPAT_THINKING_CONFIG,
        },
        base_url_prompt="Gateway base URL (e.g. https://your-gateway.example/v1)",
    ),
    LLMProvider(
        name="ollama_qwen",
        display_name="Ollama Qwen3",
        description="Native local Ollama provider with thinking support",
        use="langchain_ollama:ChatOllama",
        models=["qwen3:32b"],
        default_model="qwen3:32b",
        env_var=None,
        package="langchain-ollama",
        extra_config={
            "base_url": "http://localhost:11434",
            "num_predict": 8192,
            # The vendor's advice, as in FAMILY_TUNING of sync-ollama-models.py.
            "temperature": 0.6,
            "top_p": 0.95,
            "top_k": 20,
            "reasoning": True,
            "supports_thinking": True,
            "supports_vision": False,
        },
        auth_hint="No API key is required. Ensure Ollama is running and the model is pulled.",
    ),
    LLMProvider(
        name="ollama_gemma",
        display_name="Ollama Gemma",
        description="Native local Ollama provider with vision support",
        use="langchain_ollama:ChatOllama",
        models=["gemma4:27b"],
        default_model="gemma4:27b",
        env_var=None,
        package="langchain-ollama",
        extra_config={
            "base_url": "http://localhost:11434",
            "num_predict": 8192,
            # The vendor's advice, as in FAMILY_TUNING of sync-ollama-models.py.
            "temperature": 1.0,
            "top_p": 0.95,
            "top_k": 64,
            "reasoning": True,
            "supports_thinking": True,
            "supports_vision": True,
        },
        auth_hint="No API key is required. Ensure Ollama is running and the model is pulled.",
    ),
    LLMProvider(
        name="mimo",
        display_name="Xiaomi MiMo",
        description="MiMo thinking models with reasoning replay",
        use="deerflow.models.patched_mimo:PatchedChatMiMo",
        models=["mimo-v2.5-pro", "mimo-v2.5", "mimo-v2-pro", "mimo-v2-omni", "mimo-v2-flash"],
        default_model="mimo-v2.5-pro",
        env_var="MIMO_API_KEY",
        package="langchain-openai",
        extra_config={
            "base_url": "https://api.xiaomimimo.com/v1",
            "request_timeout": 600.0,
            "max_retries": 2,
            "max_tokens": 8192,
            "supports_vision": False,
            **OPENAI_COMPAT_THINKING_CONFIG,
        },
    ),
    LLMProvider(
        name="kimi",
        display_name="Moonshot Kimi",
        description="Kimi K3.1 Pro + K3 (direct Moonshot API; both always think)",
        use="deerflow.models.patched_deepseek:PatchedChatDeepSeek",
        models=[entry["model"] for entry in MOONSHOT_HOME_BUNDLE_MODELS],
        default_model=MOONSHOT_HOME_BUNDLE_MODELS[0]["model"],
        env_var="MOONSHOT_API_KEY",
        package="langchain-deepseek",
        extra_config={
            "api_base": "https://api.moonshot.ai/v1",
            "timeout": 600.0,
            "max_retries": 2,
            "max_tokens": 32768,
            "supports_vision": True,
            **OPENAI_COMPAT_THINKING_CONFIG,
        },
        bundle_models=MOONSHOT_HOME_BUNDLE_MODELS,
        # K3.1 Pro and K3 always think and reject the thinking switch.
        model_omitted_config={
            "kimi-k3.1-pro": ("when_thinking_enabled", "when_thinking_disabled"),
            "kimi-k3": ("when_thinking_enabled", "when_thinking_disabled"),
        },
    ),
    LLMProvider(
        name="novita",
        display_name="Novita AI",
        description="DeepSeek V3.2 via OpenAI-compatible API",
        use="langchain_openai:ChatOpenAI",
        models=["deepseek/deepseek-v3.2"],
        default_model="deepseek/deepseek-v3.2",
        env_var="NOVITA_API_KEY",
        package="langchain-openai",
        extra_config={
            "base_url": "https://api.novita.ai/openai",
            "request_timeout": 600.0,
            "max_retries": 2,
            "max_tokens": 4096,
            "temperature": 0.7,
            "supports_vision": True,
            **OPENAI_COMPAT_THINKING_CONFIG,
        },
    ),
    LLMProvider(
        name="minimax",
        display_name="MiniMax",
        description="MiniMax M4 + M3.1 Flash (international OpenAI-compatible endpoint)",
        use=PATCHED_MINIMAX,
        models=[entry["model"] for entry in MINIMAX_HOME_BUNDLE_MODELS],
        default_model=MINIMAX_HOME_BUNDLE_MODELS[0]["model"],
        env_var="MINIMAX_API_KEY",
        package="langchain-openai",
        extra_config={
            "base_url": "https://api.minimax.io/v1",
            "request_timeout": 600.0,
            "max_retries": 2,
            "max_tokens": 16000,
            "temperature": 1.0,
            "supports_vision": True,
            "supports_thinking": True,
        },
        model_vision_overrides={
            "MiniMax-M2.7": False,
            "MiniMax-M2.7-highspeed": False,
        },
        bundle_models=MINIMAX_HOME_BUNDLE_MODELS,
    ),
    LLMProvider(
        name="minimax_cn",
        display_name="MiniMax CN",
        description="China OpenAI-compatible endpoint",
        use=PATCHED_MINIMAX,
        models=["MiniMax-M4", "MiniMax-M3", "MiniMax-M3.1-Flash", "MiniMax-M2.7", "MiniMax-M2.7-highspeed"],
        default_model="MiniMax-M3",
        env_var="MINIMAX_API_KEY",
        package="langchain-openai",
        extra_config={
            "base_url": "https://api.minimaxi.com/v1",
            "request_timeout": 600.0,
            "max_retries": 2,
            "max_tokens": 4096,
            "temperature": 1.0,
            "supports_vision": True,
            "supports_thinking": True,
        },
        model_vision_overrides={
            "MiniMax-M2.7": False,
            "MiniMax-M2.7-highspeed": False,
        },
    ),
    LLMProvider(
        name="openrouter",
        display_name="OpenRouter",
        description="One key: Claude Fable 5.2 + Opus 5.6, GPT-6.3 Astra + GPT-6.2 Sol, xAI/Google flagships & open alternatives",
        use="langchain_openai:ChatOpenAI",
        models=[entry["model"] for entry in OPENROUTER_BUNDLE_MODELS],
        default_model=OPENROUTER_BUNDLE_MODELS[0]["model"],
        env_var="OPENROUTER_API_KEY",
        package="langchain-openai",
        extra_config={
            "base_url": "https://openrouter.ai/api/v1",
            "request_timeout": 600.0,
            "max_retries": 2,
            "max_tokens": 16000,
        },
        bundle_models=OPENROUTER_BUNDLE_MODELS,
    ),
    LLMProvider(
        name="xai",
        display_name="xAI Grok",
        description="Grok 4.7 + Grok 4.3 (direct xAI API)",
        use=PATCHED_GROK,
        models=[entry["model"] for entry in XAI_HOME_BUNDLE_MODELS],
        default_model=XAI_HOME_BUNDLE_MODELS[0]["model"],
        env_var="XAI_API_KEY",
        package="langchain-openai",
        extra_config={
            "base_url": "https://api.x.ai/v1",
            "request_timeout": 600.0,
            "max_retries": 2,
            "max_tokens": 32000,
            "supports_vision": True,
            "supports_thinking": True,
        },
        bundle_models=XAI_HOME_BUNDLE_MODELS,
    ),
    LLMProvider(
        name="meta",
        display_name="Meta Muse",
        description="Muse Ember 1.1 + Muse Spark 1.3 (direct Meta Model API)",
        use="langchain_openai:ChatOpenAI",
        models=[entry["model"] for entry in META_HOME_BUNDLE_MODELS],
        default_model=META_HOME_BUNDLE_MODELS[0]["model"],
        env_var="META_API_KEY",
        package="langchain-openai",
        extra_config={
            "base_url": "https://api.meta.ai/v1",
            "request_timeout": 600.0,
            "max_retries": 2,
            "max_tokens": 32000,
            "supports_vision": True,
            "supports_thinking": True,
            **_muse_effort_contract(),
        },
        bundle_models=META_HOME_BUNDLE_MODELS,
    ),
    LLMProvider(
        name="mistral",
        display_name="Mistral",
        description="Mistral Large 4 + Small 4 (direct Mistral API)",
        use="langchain_openai:ChatOpenAI",
        models=[entry["model"] for entry in MISTRAL_HOME_BUNDLE_MODELS],
        default_model=MISTRAL_HOME_BUNDLE_MODELS[0]["model"],
        env_var="MISTRAL_API_KEY",
        package="langchain-openai",
        extra_config={
            "base_url": "https://api.mistral.ai/v1",
            "request_timeout": 600.0,
            "max_retries": 2,
            "max_tokens": 32000,
            "supports_vision": True,
            "supports_thinking": False,
        },
        bundle_models=MISTRAL_HOME_BUNDLE_MODELS,
    ),
    LLMProvider(
        name="qwen",
        display_name="Qwen (Alibaba DashScope)",
        description="Qwen4 Max + 3.7 Plus (international DashScope OpenAI-compatible endpoint)",
        use="langchain_openai:ChatOpenAI",
        models=[entry["model"] for entry in QWEN_HOME_BUNDLE_MODELS],
        default_model=QWEN_HOME_BUNDLE_MODELS[0]["model"],
        env_var="DASHSCOPE_API_KEY",
        package="langchain-openai",
        extra_config={
            "base_url": "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
            "request_timeout": 600.0,
            "max_retries": 2,
            "max_tokens": 32000,
            "supports_vision": False,
            "supports_thinking": True,
        },
        bundle_models=QWEN_HOME_BUNDLE_MODELS,
    ),
    LLMProvider(
        name="zai",
        display_name="Zhipu z.ai (GLM)",
        description="GLM-5.4 + GLM-5.3 + GLM-5.3 Flash (direct z.ai API)",
        use="langchain_openai:ChatOpenAI",
        models=[entry["model"] for entry in ZAI_HOME_BUNDLE_MODELS],
        default_model=ZAI_HOME_BUNDLE_MODELS[0]["model"],
        env_var="ZAI_API_KEY",
        package="langchain-openai",
        extra_config={
            "base_url": "https://api.z.ai/api/paas/v4",
            "request_timeout": 600.0,
            "max_retries": 2,
            "max_tokens": 16000,
            "supports_vision": False,
            "supports_thinking": True,
        },
        bundle_models=ZAI_HOME_BUNDLE_MODELS,
    ),
    LLMProvider(
        name="orcarouter",
        display_name="OrcaRouter",
        description="OpenAI-compatible adaptive routing gateway",
        use="langchain_openai:ChatOpenAI",
        models=["openai/gpt-5.5", "anthropic/claude-opus-4.8", "google/gemini-3.5-flash", "orcarouter/auto"],
        default_model="openai/gpt-5.5",
        env_var="ORCAROUTER_API_KEY",
        package="langchain-openai",
        extra_config={
            "base_url": "https://api.orcarouter.ai/v1",
            "request_timeout": 600.0,
            "max_retries": 2,
            "max_tokens": 8192,
            "temperature": 0.7,
        },
    ),
    LLMProvider(
        name="opper",
        display_name="Opper",
        description="EU-hosted AI gateway, 700+ models behind one OpenAI-compatible API",
        use="langchain_openai:ChatOpenAI",
        models=["claude-sonnet-4-6", "gpt-5.5", "gemini-3.8-flash", "gpt-5.4-mini"],
        default_model="claude-sonnet-4-6",
        env_var="OPPER_API_KEY",
        package="langchain-openai",
        extra_config={
            "base_url": "https://api.opper.ai/v3/compat",
            "request_timeout": 600.0,
            "max_retries": 2,
            "max_tokens": 8192,
            "temperature": 0.7,
        },
    ),
    LLMProvider(
        name="nvidia",
        display_name="NVIDIA NIM",
        description="OpenAI-compatible NVIDIA-hosted and self-hosted NIM endpoints",
        use="langchain_openai:ChatOpenAI",
        models=["nvidia/nemotron-3.5-super-vl-120b-a12b"],
        default_model="nvidia/nemotron-3.5-super-vl-120b-a12b",
        env_var="NVIDIA_API_KEY",
        package="langchain-openai",
        extra_config={
            "base_url": "https://integrate.api.nvidia.com/v1",
            "request_timeout": 600.0,
            "max_retries": 2,
            "max_tokens": 8192,
            "temperature": 0.7,
            "supports_vision": False,
        },
        model_vision_overrides={"nvidia/nemotron-3.5-super-vl-120b-a12b": True},
        base_url_prompt="NVIDIA NIM base URL",
        model_prompt="Exact model ID served by your NIM endpoint",
    ),
    LLMProvider(
        name="api_route",
        display_name="API Route",
        description="OpenAI-compatible gateway (models depend on your API key)",
        use="langchain_openai:ChatOpenAI",
        models=["gpt-6.1-sol"],
        default_model="gpt-6.1-sol",
        env_var="API_ROUTE_API_KEY",
        package="langchain-openai",
        extra_config={
            "base_url": "https://global.api-route.com/v1",
            "request_timeout": 600.0,
            "max_retries": 2,
            "max_tokens": 8192,
            "temperature": 0.7,
        },
    ),
    LLMProvider(
        name="rapid_mlx",
        display_name="Rapid-MLX (local)",
        description="OpenAI-compatible local inference on Apple Silicon",
        use="langchain_openai:ChatOpenAI",
        models=["qwen3.5-4b-4bit"],
        default_model="qwen3.5-4b-4bit",
        env_var=None,
        package="langchain-openai",
        extra_config={
            "base_url": "http://127.0.0.1:8000/v1",
            "api_key": "not-required",
        },
        base_url_prompt="Rapid-MLX base URL",
        model_prompt="Exact model ID from GET /v1/models",
        auth_hint="Rapid-MLX requires no API key. A non-secret placeholder is used by the OpenAI client.",
    ),
    LLMProvider(
        name="vllm",
        display_name="vLLM",
        description="Self-hosted OpenAI-compatible serving",
        use="deerflow.models.vllm_provider:VllmChatModel",
        models=["Qwen/Qwen3-32B", "Qwen/Qwen2.5-Coder-32B-Instruct"],
        default_model="Qwen/Qwen3-32B",
        env_var="VLLM_API_KEY",
        package=None,
        extra_config={
            "base_url": "http://localhost:8000/v1",
            "request_timeout": 600.0,
            "max_retries": 2,
            "max_tokens": 8192,
            "supports_thinking": True,
            "supports_vision": False,
            "when_thinking_enabled": {
                "extra_body": {
                    "chat_template_kwargs": {
                        "enable_thinking": True,
                    }
                }
            },
            "when_thinking_disabled": {
                "extra_body": {
                    "chat_template_kwargs": {
                        "enable_thinking": False,
                    }
                }
            },
        },
    ),
    LLMProvider(
        name="mindie",
        display_name="MindIE",
        description="Qwen3-Coder on MindIE Engine",
        use="deerflow.models.mindie_provider:MindIEChatModel",
        models=["Qwen3-Coder-480B-A35B-Instruct-Client"],
        default_model="Qwen3-Coder-480B-A35B-Instruct-Client",
        env_var="OPENAI_API_KEY",
        package=None,
        extra_config={
            "base_url": "http://localhost:8989/v1",
            "temperature": 0,
            "max_retries": 1,
            "supports_thinking": False,
            "supports_vision": False,
            "supports_reasoning_effort": False,
            "read_timeout": 900.0,
            "connect_timeout": 30.0,
            "write_timeout": 60.0,
            "pool_timeout": 30.0,
        },
    ),
    LLMProvider(
        name="codex",
        display_name="Codex CLI",
        description="Uses Codex CLI local auth (~/.codex/auth.json)",
        use="deerflow.models.openai_codex_provider:CodexChatModel",
        models=["gpt-5.4", "gpt-5-mini"],
        default_model="gpt-5.4",
        env_var=None,
        package=None,
        api_key_field="api_key",
        extra_config={"supports_thinking": True, "supports_reasoning_effort": True},
        auth_hint="Uses existing Codex CLI auth from ~/.codex/auth.json",
    ),
    LLMProvider(
        name="claude_code",
        display_name="Claude Code OAuth",
        description="Uses Claude Code local OAuth credentials",
        use="deerflow.models.claude_provider:ClaudeChatModel",
        models=["claude-sonnet-4-6", "claude-opus-4-1"],
        default_model="claude-sonnet-4-6",
        env_var=None,
        package=None,
        extra_config={"max_tokens": 4096, "supports_thinking": True},
        auth_hint="Uses Claude Code OAuth credentials from your local machine",
    ),
    LLMProvider(
        name="other",
        display_name="Other OpenAI-compatible",
        description="Custom gateway with base_url and model name",
        use="langchain_openai:ChatOpenAI",
        models=["gpt-4o"],
        default_model="gpt-4o",
        env_var="OPENAI_API_KEY",
        package="langchain-openai",
        base_url_prompt="Base URL (e.g. https://api.openai.com/v1)",
        model_prompt="Model name",
        ask_thinking_support=True,
    ),
]

SEARCH_PROVIDERS: list[SearchProvider] = [
    SearchProvider(
        name="searxng",
        display_name="SearXNG (self-hosted, free, no key needed)",
        description="Bundled with the Docker stacks; `make searxng` for host-run dev",
        use="deerflow.community.web_search.tools:web_search_tool",
        env_var=None,
        # Choosing SearXNG here means local-first, so it is written as the
        # PRIMARY with Tavily behind it — the reverse of the Tavily-first
        # ordering config.example.yaml ships. The Tavily fallback stays inert
        # until TAVILY_API_KEY exists, so this choice costs nothing to a user
        # who never sets one.
        extra_config={
            "backend": "searxng",
            "fallback": "tavily",
            "base_url": "http://localhost:8088",
            "max_results": 5,
        },
    ),
    SearchProvider(
        name="ddg",
        display_name="DuckDuckGo (free, no key needed)",
        description="No API key or local service required",
        use="deerflow.community.ddg_search.tools:web_search_tool",
        env_var=None,
        extra_config={"max_results": 5},
    ),
    SearchProvider(
        name="tavily",
        display_name="Tavily",
        description="Recommended, free tier available",
        use="deerflow.community.tavily.tools:web_search_tool",
        env_var="TAVILY_API_KEY",
        extra_config={"max_results": 5},
    ),
    SearchProvider(
        name="infoquest",
        display_name="InfoQuest",
        description="Higher quality vertical search, API key required",
        use="deerflow.community.infoquest.tools:web_search_tool",
        env_var="INFOQUEST_API_KEY",
        extra_config={"search_time_range": 10},
    ),
    SearchProvider(
        name="exa",
        display_name="Exa",
        description="Neural + keyword web search, API key required",
        use="deerflow.community.exa.tools:web_search_tool",
        env_var="EXA_API_KEY",
        extra_config={
            "max_results": 5,
            "search_type": "auto",
            "contents_max_characters": 1000,
        },
    ),
    SearchProvider(
        name="firecrawl",
        display_name="Firecrawl",
        description="Search + crawl via Firecrawl API",
        use="deerflow.community.firecrawl.tools:web_search_tool",
        env_var="FIRECRAWL_API_KEY",
        extra_config={"max_results": 5},
    ),
    SearchProvider(
        name="fastcrw",
        display_name="fastCRW",
        description="Firecrawl-compatible web scraper, single binary, self-host or cloud",
        use="deerflow.community.fastcrw.tools:web_search_tool",
        env_var="CRW_API_KEY",
        extra_config={"max_results": 5},
    ),
    SearchProvider(
        name="brave",
        display_name="Brave Search",
        description="Independent index, official API, API key required",
        use="deerflow.community.brave.tools:web_search_tool",
        env_var="BRAVE_SEARCH_API_KEY",
        extra_config={"max_results": 5},
    ),
    SearchProvider(
        name="serply",
        display_name="Serply",
        description="Google Search, News and Scholar results, API key required",
        use="deerflow.community.serply.tools:web_search_tool",
        env_var="SERPLY_API_KEY",
        extra_config={"max_results": 5},
    ),
    SearchProvider(
        name="sofya",
        display_name="Sofya",
        description="Search results include page content, API key required",
        use="deerflow.community.sofya.tools:web_search_tool",
        env_var="SOFYA_API_KEY",
        extra_config={"max_results": 5, "contents_max_characters": 2000},
    ),
    SearchProvider(
        name="groundroute",
        display_name="GroundRoute",
        description="One key across six engines, price-routed with failover, API key required",
        use="deerflow.community.groundroute.tools:web_search_tool",
        env_var="GROUNDROUTE_API_KEY",
        extra_config={"max_results": 5},
    ),
    SearchProvider(
        name="webz",
        display_name="Webz.io News Search",
        description="Recent news search (not general web search), API key required",
        use="deerflow.community.webz.tools:web_search_tool",
        env_var="WEBZ_API_KEY",
        extra_config={"max_results": 5},
    ),
    SearchProvider(
        name="youcom",
        display_name="You.com",
        description="Own index with extracted page snippets, free tier needs no key",
        use="deerflow.community.youcom.tools:web_search_tool",
        # No env_var: the provider falls back to You.com's keyless endpoint, so the
        # wizard should not demand a key. Operators who have one set YDC_API_KEY in
        # .env (or api_key in config.yaml) and the provider switches endpoints.
        env_var=None,
        extra_config={"max_results": 5},
    ),
    SearchProvider(
        name="specstream",
        display_name="SpecStream",
        description="Answers from the live web with a source for each result, API key required",
        use="deerflow.community.specstream.tools:web_search_tool",
        env_var="SPECSTREAM_API_KEY",
        extra_config={"max_results": 5},
    ),
]

WEB_FETCH_PROVIDERS: list[WebProvider] = [
    WebProvider(
        name="camoufox",
        display_name="Camoufox (local browser, no key needed)",
        description="JS-capable headless browser, auto-installed on launch; DeerFlow's default",
        use="deerflow.community.web_fetch.tools:web_fetch_tool",
        env_var=None,
        tool_name="web_fetch",
        extra_config={"backend": "camoufox"},
    ),
    WebProvider(
        name="jina_ai",
        display_name="Jina AI Reader",
        description="Cloud reader API, no API key required",
        use="deerflow.community.jina_ai.tools:web_fetch_tool",
        env_var=None,
        tool_name="web_fetch",
        extra_config={"timeout": 10},
    ),
    WebProvider(
        name="exa",
        display_name="Exa",
        description="API key required",
        use="deerflow.community.exa.tools:web_fetch_tool",
        env_var="EXA_API_KEY",
        tool_name="web_fetch",
    ),
    WebProvider(
        name="infoquest",
        display_name="InfoQuest",
        description="API key required",
        use="deerflow.community.infoquest.tools:web_fetch_tool",
        env_var="INFOQUEST_API_KEY",
        tool_name="web_fetch",
        extra_config={"timeout": 10, "fetch_time": 10, "navigation_timeout": 30},
    ),
    WebProvider(
        name="firecrawl",
        display_name="Firecrawl",
        description="Search-grade crawl with markdown output, API key required",
        use="deerflow.community.firecrawl.tools:web_fetch_tool",
        env_var="FIRECRAWL_API_KEY",
        tool_name="web_fetch",
    ),
    WebProvider(
        name="groundroute",
        display_name="GroundRoute",
        description="Page fetch via routed engines, API key required",
        use="deerflow.community.groundroute.tools:web_fetch_tool",
        env_var="GROUNDROUTE_API_KEY",
        tool_name="web_fetch",
    ),
    WebProvider(
        name="fastcrw",
        display_name="fastCRW",
        description="Firecrawl-compatible web scraper with markdown output, self-host or cloud",
        use="deerflow.community.fastcrw.tools:web_fetch_tool",
        env_var="CRW_API_KEY",
        tool_name="web_fetch",
    ),
    WebProvider(
        name="sofya",
        display_name="Sofya",
        description="Page as markdown, API key required",
        use="deerflow.community.sofya.tools:web_fetch_tool",
        env_var="SOFYA_API_KEY",
        tool_name="web_fetch",
    ),
    WebProvider(
        name="unbrowse",
        display_name="Unbrowse",
        description="Page as markdown, cloud browser for JavaScript pages, API key required",
        use="deerflow.community.unbrowse.tools:web_fetch_tool",
        env_var="UNBROWSE_API_KEY",
        tool_name="web_fetch",
    ),
    WebProvider(
        name="crawl4ai",
        display_name="Crawl4AI",
        description="Self-hosted headless Chromium with markdown output, no API key required",
        use="deerflow.community.crawl4ai.tools:web_fetch_tool",
        env_var=None,
        tool_name="web_fetch",
        extra_config={"base_url": "http://localhost:11235", "timeout": 30},
    ),
    WebProvider(
        name="specstream",
        display_name="SpecStream",
        description="Page text as markdown, also PDF, Word and Excel, API key required",
        use="deerflow.community.specstream.tools:web_fetch_tool",
        env_var="SPECSTREAM_API_KEY",
        tool_name="web_fetch",
    ),
]
