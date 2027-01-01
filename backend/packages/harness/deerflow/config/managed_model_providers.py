"""Server-owned routing for managed models; never infer a provider from its ID.

Endpoints are verified against the vendors' SDKs and operator examples; see the
source links in CONFIGURATION.md. Catalog entries contain no routing overrides.
"""

from copy import deepcopy
from dataclasses import dataclass, field
from typing import Any
from urllib.parse import urlsplit

_OPENAI = "langchain_openai:ChatOpenAI"
_ANTHROPIC = "deerflow.models.claude_provider:ClaudeChatModel"
_DEEPSEEK = "deerflow.models.patched_deepseek:PatchedChatDeepSeek"
_MINIMAX = "deerflow.models.patched_minimax:PatchedChatMiniMax"
_STEPFUN = "deerflow.models.patched_stepfun:PatchedChatStepFun"
GROK_ADAPTER = "deerflow.models.patched_grok:PatchedChatGrok"
MOONSHOT_K31_MODELS = frozenset({"kimi-k3.1-pro", "kimi-k3.1-pro-highspeed"})
# Current Claude ids with adaptive thinking and five effort levels. The
# always-on ones reject `thinking: {type: disabled}` and a forced tool choice;
# Opus 5 and Haiku 5.5 accept disabled thinking only at effort `high` or below.
ANTHROPIC_ALWAYS_ON_THINKING_MODELS = frozenset({"claude-fable-5-2", "claude-opus-5-6", "claude-opus-5-5", "claude-sonnet-5-6", "claude-sonnet-5-5"})
ANTHROPIC_ADAPTIVE_MODELS = ANTHROPIC_ALWAYS_ON_THINKING_MODELS | {"claude-opus-5", "claude-sonnet-5", "claude-haiku-5-5"}
OPENAI_GPT6_MODELS = frozenset({"gpt-6.3-astra", "gpt-6.2-astra", "gpt-6.2-sol", "gpt-6-astra", "gpt-6.1-sol", "gpt-6.1-terra", "gpt-6-sol", "gpt-6-luna"})


@dataclass(frozen=True)
class ManagedModelProvider:
    id: str
    display_name: str
    endpoint: str | None
    adapter: str = _OPENAI
    protocol: str = "openai-chat"
    endpoint_parameter: str = "base_url"
    auth_parameter: str = "api_key"
    defaults: dict[str, Any] = field(default_factory=dict)
    authentication: str = "bearer"

    def public(self) -> dict[str, Any]:
        # Only form metadata is public. Routing/adapter/defaults stay server-owned.
        return {"id": self.id, "display_name": self.display_name, "requires_api_key": self.endpoint is not None, "custom_endpoint": self.endpoint is None}


PROVIDERS = (
    ManagedModelProvider("openai", "OpenAI", "https://api.openai.com/v1"),
    ManagedModelProvider("anthropic", "Anthropic", "https://api.anthropic.com", _ANTHROPIC, "anthropic-messages", defaults={"max_tokens": 4096, "retry_max_attempts": 1, "allow_cli_credentials": False}, authentication="x-api-key"),
    ManagedModelProvider("deepseek", "DeepSeek", "https://api.deepseek.com", _DEEPSEEK, endpoint_parameter="api_base"),
    ManagedModelProvider("qwen-cn", "Alibaba Cloud Bailian / Qwen (China)", "https://dashscope.aliyuncs.com/compatible-mode/v1", _DEEPSEEK, endpoint_parameter="api_base"),
    ManagedModelProvider("doubao", "Volcengine / Doubao (Beijing, API)", "https://ark.cn-beijing.volces.com/api/v3", _DEEPSEEK, endpoint_parameter="api_base"),
    ManagedModelProvider("doubao-coding", "Volcengine (Coding Plan)", "https://ark.cn-beijing.volces.com/api/coding/v3", _DEEPSEEK, endpoint_parameter="api_base"),
    ManagedModelProvider("byteplus-agent-plan", "BytePlus (Agent Plan)", "https://ark.ap-southeast.bytepluses.com/api/plan/v3", _DEEPSEEK, endpoint_parameter="api_base"),
    ManagedModelProvider("moonshot-cn", "Moonshot / Kimi (China)", "https://api.moonshot.cn/v1", _DEEPSEEK, endpoint_parameter="api_base"),
    ManagedModelProvider("zhipu-cn", "Zhipu (China, API)", "https://open.bigmodel.cn/api/paas/v4", _DEEPSEEK, endpoint_parameter="api_base"),
    ManagedModelProvider("zai", "Z.AI (International, API)", "https://api.z.ai/api/paas/v4", _DEEPSEEK, endpoint_parameter="api_base"),
    ManagedModelProvider("minimax", "MiniMax (International, API)", "https://api.minimax.io/v1", _MINIMAX, defaults={"temperature": 1.0}),
    ManagedModelProvider("minimax-cn", "MiniMax (China, API)", "https://api.minimaxi.com/v1", _MINIMAX, defaults={"temperature": 1.0}),
    ManagedModelProvider("minimax-token-plan", "MiniMax (International, Token Plan)", "https://api.minimax.io/v1", _MINIMAX, defaults={"temperature": 1.0}),
    ManagedModelProvider("minimax-cn-token-plan", "MiniMax (China, Token Plan)", "https://api.minimax.cn/v1", _MINIMAX, defaults={"temperature": 1.0}),
    ManagedModelProvider("stepfun", "StepFun", "https://api.stepfun.com/v1", _STEPFUN),
    ManagedModelProvider("openai-compatible", "Custom OpenAI-compatible", None),
)
_PROVIDER_BY_ID = {provider.id: provider for provider in PROVIDERS}


def get_managed_model_provider(provider: str) -> ManagedModelProvider:
    try:
        return _PROVIDER_BY_ID[provider]
    except KeyError:
        raise ValueError("Unknown model provider") from None


def _is_official_endpoint(base_url: str, hosts: set[str], paths: set[str]) -> bool:
    endpoint = urlsplit(base_url)
    return endpoint.scheme == "https" and endpoint.hostname in hosts and endpoint.port in (None, 443) and endpoint.path.rstrip("/") in paths


def _direct_grok_contract(model: str) -> dict[str, Any]:
    """What the stock xAI key blocks declare (config.example.yaml); nothing for a Grok id that was not measured."""
    if model not in {"grok-4.7", "grok-4.3"}:
        return {}
    effort: dict[str, Any] = {"values": ["low", "medium", "high", "xhigh"], "default": "high", "aliases": {"minimal": "low", "max": "xhigh"}}
    result: dict[str, Any] = {"supports_vision": True, "reasoning": {"thinking": "required", "dialect": "none", "effort": effort}}
    if model == "grok-4.3":
        effort["values"].insert(0, "none")
        effort["default"] = "low"
        result["reasoning"]["thinking"] = "optional"
        result["when_thinking_enabled"] = {"reasoning_effort": "medium"}
        result["when_thinking_disabled"] = {"reasoning_effort": "none"}
    return result


def resolve_managed_model_provider(base_url: str, model: str) -> dict[str, Any]:
    """The client of a custom profile, by its endpoint; old encrypted profiles depend on it.

    DeepSeek and xAI have an official endpoint that the plain client does not serve
    well. At xAI it calls Chat Completions, which loses Grok's reasoning at every
    tool call without an error. xAI's own pages name api.grok.com since December 2026.
    """
    if _is_official_endpoint(base_url, {"api.x.ai", "api.grok.com"}, {"/v1"}):
        return {"use": GROK_ADAPTER, "base_url": base_url, **_direct_grok_contract(model)}
    if _is_official_endpoint(base_url, {"api.deepseek.com"}, {"", "/v1"}):
        return {
            "use": _DEEPSEEK,
            "api_base": base_url,
            "supports_thinking": True,
            "supports_reasoning_effort": True,
            "when_thinking_enabled": {"extra_body": {"thinking": {"type": "enabled"}}},
            "when_thinking_disabled": {"extra_body": {"thinking": {"type": "disabled"}}},
        }
    return {"use": _OPENAI, "base_url": base_url}


def _capabilities(provider: str, model: str) -> dict[str, Any]:
    """Exact opt-in rules. Unknown IDs get no fabricated window or capabilities.

    Adapter choice is provider-wide because it preserves wire/history fields;
    thinking/vision/effort is model-specific. Do not broaden these to substrings.
    """
    result: dict[str, Any] = {"reasoning": {"thinking": "unsupported", "dialect": "none"}}
    if provider == "openai" and model in OPENAI_GPT6_MODELS:
        # Presets supply base_url, so the factory deliberately skips its
        # endpoint-agnostic GPT-6 routing fallback. Own the official route here.
        required = model in {"gpt-6.3-astra", "gpt-6.2-astra", "gpt-6.2-sol", "gpt-6-astra", "gpt-6.1-sol"}
        effort = {"values": ["low", "medium", "high", "xhigh", "max"], "aliases": {"minimal": "low"}}
        result.update(
            use_responses_api=True,
            output_version="responses/v1",
            supports_vision=True,
            reasoning={"thinking": "required" if required else "optional", "dialect": "none", "effort": effort},
        )
        if required:
            effort["default"] = "medium"
        else:
            effort["values"].insert(0, "none")
            # Pick the default effort from the effective thinking mode.
            result["when_thinking_enabled"] = {"reasoning_effort": "medium"}
            result["when_thinking_disabled"] = {"reasoning_effort": "none"}
    elif provider == "openai" and model in {"gpt-4o", "gpt-4o-mini", "gpt-4.1", "gpt-4.1-mini", "gpt-4.1-nano"}:
        result["supports_vision"] = True
    elif provider == "anthropic" and model in ANTHROPIC_ADAPTIVE_MODELS:
        # The direct key blocks' contract (config.example.yaml), with one
        # difference: the always-on ones are `required`, because the connection
        # probe forces a tool choice for any model that is not, and they reject
        # it. 64,000 output tokens is the room Anthropic asks for at xhigh and max.
        effort: dict[str, Any] = {"values": ["low", "medium", "high", "xhigh", "max"], "aliases": {"minimal": "low"}, "path": "effort"}
        required = model in ANTHROPIC_ALWAYS_ON_THINKING_MODELS
        result.update(
            supports_vision=True,
            max_tokens=64000,
            reasoning={"thinking": "required" if required else "optional", "dialect": "anthropic", "effort": effort},
            when_thinking_enabled={"thinking": {"type": "adaptive", "display": "summarized"}},
        )
        if not required:
            result["when_thinking_disabled"] = {"thinking": {"type": "disabled"}}
        if model in {"claude-opus-5", "claude-haiku-5-5"}:
            effort["max_without_thinking"] = "high"
    elif provider == "anthropic" and model in {"claude-sonnet-4-20250514", "claude-opus-4-20250514", "claude-sonnet-4-5-20250929"}:
        result.update(
            supports_vision=True, reasoning={"thinking": "optional", "dialect": "anthropic"}, when_thinking_enabled={"thinking": {"type": "enabled", "budget_tokens": 1024}}, when_thinking_disabled={"thinking": {"type": "disabled"}}
        )
    elif provider == "deepseek" and model in {"deepseek-v4-flash", "deepseek-v4-pro", "deepseek-flash"}:
        result.update(
            reasoning={"thinking": "optional", "dialect": "openai_extra_body", "history": "preserve"},
            when_thinking_enabled={"extra_body": {"thinking": {"type": "enabled"}}},
            when_thinking_disabled={"extra_body": {"thinking": {"type": "disabled"}}},
        )
        result["reasoning"]["effort"] = {"values": ["low", "medium", "high", "max", "xhigh"], "default": "low", "aliases": {"minimal": "low"}}
    elif provider in {"zai", "zhipu-cn"} and model in {"glm-4.5", "glm-4.6", "glm-4.7", "glm-5.3-flash"}:
        result.update(
            reasoning={"thinking": "optional", "dialect": "openai_extra_body", "history": "preserve"},
            when_thinking_enabled={"extra_body": {"thinking": {"type": "enabled"}}},
            when_thinking_disabled={"extra_body": {"thinking": {"type": "disabled"}}},
        )
    elif provider in {"zai", "zhipu-cn"} and model == "glm-5.4":
        # z.ai: "thinking.type only supports enabled", and from GLM-5.4 clear_thinking
        # defaults to false, so the model keeps its reasoning between turns.
        result.update(
            supports_vision=True,
            reasoning={
                "thinking": "required",
                "dialect": "openai_extra_body",
                "history": "preserve",
                "effort": {"values": ["low", "high", "max"], "default": "high", "aliases": {"minimal": "low", "medium": "high"}},
            },
        )
    elif provider == "doubao" and model == "doubao-seed-1-8-251228":
        result.update(
            supports_vision=True,
            reasoning={"thinking": "optional", "dialect": "openai_extra_body", "history": "preserve"},
            when_thinking_enabled={"extra_body": {"thinking": {"type": "enabled"}}},
            when_thinking_disabled={"extra_body": {"thinking": {"type": "disabled"}}},
        )
    elif provider == "byteplus-agent-plan" and model in {"dola-seed-2.1-turbo", "deepseek-v4.1-flash", "seed-2.0-lite", "seed-2.0-mini"}:
        result.update(
            supports_vision=True,
            reasoning={"thinking": "optional", "dialect": "openai_extra_body", "history": "preserve"},
            when_thinking_enabled={"extra_body": {"thinking": {"type": "enabled"}}},
            when_thinking_disabled={"extra_body": {"thinking": {"type": "disabled"}}},
        )
    elif provider == "byteplus-agent-plan" and model in {"deepseek-v4-pro", "deepseek-v4.1-flash-economy"}:
        result.update(
            reasoning={"thinking": "optional", "dialect": "openai_extra_body", "history": "preserve"},
            when_thinking_enabled={"extra_body": {"thinking": {"type": "enabled"}}},
            when_thinking_disabled={"extra_body": {"thinking": {"type": "disabled"}}},
        )
    elif provider == "moonshot-cn" and model == "kimi-k2.5":
        result.update(
            supports_vision=True,
            reasoning={"thinking": "optional", "dialect": "openai_extra_body", "history": "preserve"},
            temperature=1.0,
            when_thinking_enabled={"extra_body": {"thinking": {"type": "enabled"}}, "temperature": 1.0},
            when_thinking_disabled={"extra_body": {"thinking": {"type": "disabled"}}, "temperature": 0.6},
        )
    elif provider == "moonshot-cn" and model in MOONSHOT_K31_MODELS:
        result.update(
            supports_vision=True,
            reasoning={"thinking": "required", "dialect": "none", "history": "preserve", "effort": {"values": ["low", "high", "max"], "default": "max"}},
        )
    elif provider in {"minimax", "minimax-cn"} and model in {"MiniMax-M2.7", "MiniMax-M2.7-highspeed"}:
        result["reasoning"] = {"thinking": "required", "dialect": "none", "history": "preserve"}
    elif provider in {"minimax", "minimax-cn", "minimax-token-plan", "minimax-cn-token-plan"} and model in {"MiniMax-M4", "MiniMax-M3.1-Flash"}:
        result.update(supports_vision=True, reasoning={"thinking": "required", "dialect": "none", "history": "preserve"})
    elif provider in {"minimax-token-plan", "minimax-cn-token-plan"} and model == "DeepSeek-Flash":
        result.update(
            supports_vision=True,
            reasoning={"thinking": "optional", "dialect": "none", "history": "preserve"},
            when_thinking_enabled={"extra_body": {"thinking": {"type": "adaptive"}}},
            when_thinking_disabled={"extra_body": {"thinking": {"type": "disabled"}}},
        )
    elif provider in {"minimax", "minimax-cn"} and model == "MiniMax-M3":
        result.update(
            supports_vision=True,
            reasoning={"thinking": "optional", "dialect": "none", "history": "preserve"},
            when_thinking_enabled={"extra_body": {"thinking": {"type": "adaptive"}}},
            when_thinking_disabled={"extra_body": {"thinking": {"type": "disabled"}}},
        )
    return result


def resolve_preset_model(provider: str, model: str, api_key: str) -> dict[str, Any]:
    preset = get_managed_model_provider(provider)
    if preset.endpoint is None:
        raise ValueError("Custom providers require an endpoint")
    return {"use": preset.adapter, preset.endpoint_parameter: preset.endpoint, preset.auth_parameter: api_key, **deepcopy(preset.defaults), **_capabilities(provider, model)}
