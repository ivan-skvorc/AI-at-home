"""Unit tests for the Setup Wizard (scripts/wizard/).

Run from repo root:
    cd backend && uv run pytest tests/test_setup_wizard.py -v
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest
import sandbox_toggle
import yaml
from wizard import ui as wizard_ui
from wizard.providers import (
    ANTHROPIC_BUNDLE_MODELS,
    HOME_API_BUNDLES,
    LLM_PROVIDERS,
    OPENROUTER_BUNDLE_MODELS,
    SEARCH_PROVIDERS,
    WEB_FETCH_PROVIDERS,
    LLMProvider,
    with_thinking_support,
)
from wizard.steps import channels as channels_step
from wizard.steps import llm as llm_step
from wizard.steps import ollama as ollama_step
from wizard.steps import search as search_step
from wizard.writer import (
    build_minimal_config,
    read_env_file,
    write_config_yaml,
    write_env_file,
)


class TestProviders:
    def test_llm_providers_not_empty(self):
        assert len(LLM_PROVIDERS) >= 8

    def test_llm_providers_cover_config_example_families(self):
        providers = {provider.name: provider for provider in LLM_PROVIDERS}

        expected = {
            "byteplus_agentplan",
            "volcengine",
            "zai",
            "openai",
            "openai_responses",
            "ollama_qwen",
            "ollama_gemma",
            "anthropic",
            "google",
            "gemini_openai_gateway",
            "mimo",
            "deepseek",
            "kimi",
            "novita",
            "minimax",
            "minimax_cn",
            "openrouter",
            "nvidia",
            "vllm",
            "mindie",
            "codex",
            "claude_code",
        }
        assert expected.issubset(providers)

        assert providers["openai_responses"].extra_config["use_responses_api"] is True
        assert providers["gemini_openai_gateway"].use == "deerflow.models.patched_openai:PatchedChatOpenAI"
        assert providers["mimo"].use == "deerflow.models.patched_mimo:PatchedChatMiMo"
        assert providers["deepseek"].use == "deerflow.models.patched_deepseek:PatchedChatDeepSeek"
        assert providers["minimax"].use == "deerflow.models.patched_minimax:PatchedChatMiniMax"
        assert providers["minimax_cn"].use == "deerflow.models.patched_minimax:PatchedChatMiniMax"
        assert providers["volcengine"].extra_config["api_base"] == "https://ark.cn-beijing.volces.com/api/v3"
        assert providers["byteplus_agentplan"].extra_config["api_base"] == "https://ark.ap-southeast.bytepluses.com/api/plan/v3"
        assert providers["byteplus_agentplan"].sandbox_env_vars == ("BYTEPLUS_AGENTPLAN_API_KEY",)

    def test_byteplus_agentplan_vision_and_sandbox_env_wiring(self):
        provider = next(p for p in LLM_PROVIDERS if p.name == "byteplus_agentplan")
        assert provider.default_model == "dola-seed-2.1-turbo"
        assert provider.extra_config_for("dola-seed-2.1-turbo")["supports_vision"] is True
        assert provider.extra_config_for("deepseek-v4.1-flash")["supports_vision"] is True
        assert provider.extra_config_for("deepseek-v4-pro")["supports_vision"] is False
        assert provider.extra_config_for("deepseek-v4.1-flash-economy")["supports_vision"] is False

        content = build_minimal_config(
            provider_use=provider.use,
            model_name=provider.default_model,
            display_name=f"{provider.display_name} / {provider.default_model}",
            api_key_field=provider.api_key_field,
            env_var=provider.env_var,
            extra_model_config=provider.extra_config_for(provider.default_model),
            sandbox_env_vars=provider.sandbox_env_vars,
        )
        data = yaml.safe_load(content)
        model = data["models"][0]
        assert model["api_base"] == "https://ark.ap-southeast.bytepluses.com/api/plan/v3"
        assert model["api_key"] == "$BYTEPLUS_AGENTPLAN_API_KEY"
        assert data["sandbox"]["environment"]["BYTEPLUS_AGENTPLAN_API_KEY"] == "$BYTEPLUS_AGENTPLAN_API_KEY"

    def test_nvidia_nim_defaults_and_self_hosted_base_url(self):
        provider = next(p for p in LLM_PROVIDERS if p.name == "nvidia")

        assert provider.use == "langchain_openai:ChatOpenAI"
        assert provider.env_var == "NVIDIA_API_KEY"
        assert provider.default_model == "nvidia/nemotron-3.5-super-vl-120b-a12b"
        assert provider.extra_config["base_url"] == "https://integrate.api.nvidia.com/v1"
        assert provider.extra_config_for(provider.default_model)["supports_vision"] is True
        assert provider.extra_config_for("meta/llama-3.1-8b-instruct")["supports_vision"] is False
        assert provider.base_url_prompt == "NVIDIA NIM base URL"
        assert provider.model_prompt == "Exact model ID served by your NIM endpoint"

    def test_zai_glm_flash_declares_the_reasoning_contract(self):
        """GLM-5.3-Flash cannot disable thinking and only accepts low/high/max (issue #5073).

        The profile opts into the declarative contract instead of the former
        base-``extra_body`` workaround, which restores its effort control.
        """
        provider = next(p for p in LLM_PROVIDERS if p.name == "zai")
        config = provider.extra_config_for("glm-5.3-flash")

        assert provider.use == "deerflow.models.patched_deepseek:PatchedChatDeepSeek"
        assert provider.env_var == "ZAI_API_KEY"
        assert config["api_base"] == "https://api.z.ai/api/paas/v4"
        assert config["reasoning"] == {
            "thinking": "required",
            "dialect": "openai_extra_body",
            "history": "clear",
            "effort": {
                "values": ["low", "high", "max"],
                # Background callers (summarization, title, subagents) never
                # choose an effort, so the default must not be the provider's
                # deepest and most expensive level; `max` stays selectable.
                "default": "high",
                "aliases": {"minimal": "low", "medium": "high"},
            },
        }
        assert "supports_thinking" not in config
        assert "supports_reasoning_effort" not in config
        assert "when_thinking_enabled" not in config
        assert "when_thinking_disabled" not in config
        assert config["extra_body"] == {"tool_stream": True}

    def test_zai_glm_flash_contract_is_preserved_in_generated_config(self):
        provider = next(p for p in LLM_PROVIDERS if p.name == "zai")
        content = build_minimal_config(
            provider_use=provider.use,
            model_name=provider.default_model,
            display_name=provider.display_name,
            api_key_field=provider.api_key_field,
            env_var=provider.env_var,
            extra_model_config=provider.extra_config,
        )

        model = yaml.safe_load(content)["models"][0]
        assert model["model"] == "glm-5.3-flash"
        assert model["api_key"] == "$ZAI_API_KEY"
        assert model["reasoning"]["thinking"] == "required"
        assert model["reasoning"]["effort"]["values"] == ["low", "high", "max"]
        assert model["extra_body"] == {"tool_stream": True}

    def test_zai_glm_flash_generated_config_loads_as_a_required_thinking_model(self):
        from deerflow.config.model_config import ModelConfig
        from deerflow.models.reasoning import resolve_reasoning_contract, resolve_reasoning_request

        provider = next(p for p in LLM_PROVIDERS if p.name == "zai")
        content = build_minimal_config(
            provider_use=provider.use,
            model_name=provider.default_model,
            display_name=provider.display_name,
            api_key_field=provider.api_key_field,
            env_var=provider.env_var,
            extra_model_config=provider.extra_config,
        )
        model = ModelConfig(**yaml.safe_load(content)["models"][0])
        contract = resolve_reasoning_contract(model)

        assert model.supports_thinking is True
        assert model.supports_reasoning_effort is True
        resolved = resolve_reasoning_request(contract, thinking_enabled=False, reasoning_effort="minimal")
        assert resolved.thinking_enabled is True
        assert resolved.reasoning_effort == "low"
        background = resolve_reasoning_request(contract, thinking_enabled=False, reasoning_effort=None)
        assert background.reasoning_effort == "high"

    def test_minimax_vision_is_per_model(self):
        """M3 supports vision; M2.7 variants are text-only.

        The provider-level extra_config carries the default (M3) capability, but
        extra_config_for() must drop vision when an M2.7 model is selected.
        """
        providers = {provider.name: provider for provider in LLM_PROVIDERS}

        for name in ("minimax", "minimax_cn"):
            provider = providers[name]
            assert provider.extra_config["supports_vision"] is True
            assert provider.extra_config_for("MiniMax-M3")["supports_vision"] is True
            assert "MiniMax-M3.1-Flash" in provider.models
            assert provider.extra_config_for("MiniMax-M3.1-Flash")["supports_vision"] is True
            assert "when_thinking_disabled" not in provider.extra_config_for("MiniMax-M3.1-Flash")
            assert provider.extra_config_for("MiniMax-M2.7")["supports_vision"] is False
            assert provider.extra_config_for("MiniMax-M2.7-highspeed")["supports_vision"] is False
            # Override must not mutate the shared provider-level config.
            assert provider.extra_config["supports_vision"] is True

    @pytest.mark.parametrize(
        ("provider_name", "expected_host"),
        [
            ("minimax", "api.minimax.io"),
            ("minimax_cn", "api.minimaxi.com"),
        ],
    )
    def test_minimax_wizard_generated_config_uses_patched_minimax_wire_contract(
        self,
        provider_name: str,
        expected_host: str,
        tmp_path,
        monkeypatch: pytest.MonkeyPatch,
    ):
        """Wizard-generated MiniMax configs must route through PatchedChatMiniMax via AppConfig and create_chat_model."""
        import json

        import httpx
        import langsmith
        from langchain_core.messages import HumanMessage, ToolMessage

        from deerflow.config.app_config import AppConfig
        from deerflow.models.factory import create_chat_model
        from deerflow.models.patched_minimax import PatchedChatMiniMax

        monkeypatch.setenv("MINIMAX_API_KEY", "test-minimax-key")
        monkeypatch.delenv("OPENAI_PROXY", raising=False)

        provider = next(p for p in LLM_PROVIDERS if p.name == provider_name)
        content = build_minimal_config(
            provider_use=provider.use,
            model_name=provider.default_model,
            display_name=provider.display_name,
            api_key_field=provider.api_key_field,
            env_var=provider.env_var,
            extra_model_config=provider.extra_config_for(provider.default_model),
        )
        config_path = tmp_path / "config.yaml"
        config_path.write_text(content, encoding="utf-8")
        model_cfg = yaml.safe_load(content)["models"][0]
        assert model_cfg["use"] == "deerflow.models.patched_minimax:PatchedChatMiniMax"

        captured: list[tuple[httpx.Request, dict]] = []

        def _handler(request: httpx.Request) -> httpx.Response:
            captured.append((request, json.loads(request.content.decode("utf-8"))))
            if len(captured) == 1:
                message = {
                    "role": "assistant",
                    "content": None,
                    "reasoning_details": [{"text": "step 1"}],
                    "tool_calls": [
                        {
                            "id": "call_weather_1",
                            "type": "function",
                            "function": {
                                "name": "get_weather",
                                "arguments": '{"city": "Tokyo"}',
                            },
                        }
                    ],
                }
                finish_reason = "tool_calls"
            else:
                message = {
                    "role": "assistant",
                    "content": "    example()\n",
                }
                finish_reason = "stop"
            return httpx.Response(
                200,
                json={
                    "id": f"chatcmpl-minimax-test-{len(captured)}",
                    "object": "chat.completion",
                    "created": 1700000000,
                    "model": model_cfg["model"],
                    "choices": [
                        {
                            "index": 0,
                            "message": message,
                            "finish_reason": finish_reason,
                        }
                    ],
                },
            )

        app_config = AppConfig.from_file(str(config_path))
        http_client = httpx.Client(transport=httpx.MockTransport(_handler))
        try:
            chat_model = create_chat_model(
                app_config=app_config,
                attach_tracing=False,
                http_client=http_client,
            )
            assert isinstance(chat_model, PatchedChatMiniMax)
            history = [
                HumanMessage(content="hello", name="user-input"),
                HumanMessage(content="summary", name="summary"),
            ]
            with langsmith.tracing_context(enabled=False):
                first_result = chat_model.invoke(history)
                second_result = chat_model.invoke(
                    [
                        *history,
                        first_result,
                        ToolMessage(content="Sunny 22C", tool_call_id="call_weather_1"),
                    ]
                )
        finally:
            http_client.close()

        assert len(captured) == 2
        request, wire = captured[0]
        assert request.url.host == expected_host
        assert request.headers.get("authorization") == "Bearer test-minimax-key"
        assert all("name" not in msg for msg in wire["messages"] if msg.get("role") == "user")
        # Fork: the international preset allows a longer answer than the China one.
        assert wire.get("max_tokens") == provider.extra_config["max_tokens"] == {"minimax": 16000, "minimax_cn": 4096}[provider_name]
        assert "max_completion_tokens" not in wire
        assert wire.get("reasoning_split") is True
        assert first_result.additional_kwargs.get("reasoning_content") == "step 1"
        assert [tc["id"] for tc in first_result.tool_calls] == ["call_weather_1"]

        second_request, second_wire = captured[1]
        assert second_request.url.host == expected_host
        assistant_messages = [msg for msg in second_wire["messages"] if msg.get("role") == "assistant"]
        assert len(assistant_messages) == 1
        assert assistant_messages[0].get("reasoning_content") == "step 1"
        assert [tc["id"] for tc in assistant_messages[0].get("tool_calls", [])] == ["call_weather_1"]
        assert second_result.content == "    example()\n"

    def test_anthropic_preset_excludes_retired_sonnet_4_5(self):
        anthropic = next(provider for provider in LLM_PROVIDERS if provider.name == "anthropic")

        assert "claude-sonnet-4-5" not in anthropic.models
        # Fork: the preset offers the bundle's models, with its primary one as default.
        assert anthropic.default_model == "claude-opus-5-6"
        assert anthropic.default_model in anthropic.models
        assert "claude-opus-4-5" not in anthropic.models

    def test_anthropic_preset_does_not_stack_adapter_retries_on_the_sdk(self):
        anthropic = next(provider for provider in LLM_PROVIDERS if provider.name == "anthropic")

        assert anthropic.extra_config["max_retries"] == 2
        assert anthropic.extra_config["retry_max_attempts"] == 1

    def test_always_thinking_claudes_omit_rejected_thinking_templates(self):
        """They reject budget_tokens and thinking disabled; Haiku 5.5, which takes the latter, keeps both."""
        providers = {provider.name: provider for provider in LLM_PROVIDERS}
        anthropic = providers["anthropic"]
        # Fork: the Anthropic default is the bundle's primary model (FORK.md §2),
        # and its other Claude models think adaptively rather than on a budget.
        assert anthropic.default_model == "claude-opus-5-6"

        for model in ("claude-fable-5-2", "claude-opus-5-6", "claude-opus-5-5", "claude-sonnet-5-6", "claude-sonnet-5-5"):
            config = anthropic.extra_config_for(model)
            assert "when_thinking_enabled" not in config, model
            assert "when_thinking_disabled" not in config, model

        haiku = anthropic.extra_config_for("claude-haiku-5-5")
        assert haiku["when_thinking_enabled"]["thinking"]["type"] == "adaptive"
        assert haiku["when_thinking_disabled"]["thinking"]["type"] == "disabled"
        # Omission must not mutate the shared provider-level config.
        assert "when_thinking_enabled" in anthropic.extra_config

    def test_anthropic_preset_uses_claude_chat_model(self):
        """API-key Anthropic setup has to reach the class that writes cache marks."""
        anthropic = next(provider for provider in LLM_PROVIDERS if provider.name == "anthropic")

        assert anthropic.use == "deerflow.models.claude_provider:ClaudeChatModel"

    def test_config_example_anthropic_preset_uses_claude_chat_model(self):
        example = (Path(__file__).resolve().parents[2] / "config.example.yaml").read_text(encoding="utf-8")
        block = example.split("# Example: Anthropic Claude model", 1)[1].split("# Example: Google Gemini model", 1)[0]

        assert "use: deerflow.models.claude_provider:ClaudeChatModel" in block
        assert "langchain_anthropic" not in block

    def test_extra_config_for_returns_provider_config_without_override(self):
        """Providers without per-model overrides return their config unchanged."""
        providers = {provider.name: provider for provider in LLM_PROVIDERS}
        openai = providers["openai"]
        assert openai.extra_config_for("gpt-5") == openai.extra_config

    def test_llm_providers_have_required_fields(self):
        for p in LLM_PROVIDERS:
            assert p.name
            assert p.display_name
            assert p.use
            assert ":" in p.use, f"Provider '{p.name}' use path must contain ':'"
            assert p.models
            assert p.default_model in p.models

    def test_search_providers_have_required_fields(self):
        for sp in SEARCH_PROVIDERS:
            assert sp.name
            assert sp.display_name
            assert sp.use
            assert ":" in sp.use

    def test_search_and_fetch_include_firecrawl(self):
        assert any(provider.name == "firecrawl" for provider in SEARCH_PROVIDERS)
        assert any(provider.name == "firecrawl" for provider in WEB_FETCH_PROVIDERS)

    def test_web_fetch_providers_have_required_fields(self):
        for provider in WEB_FETCH_PROVIDERS:
            assert provider.name
            assert provider.display_name
            assert provider.use
            assert ":" in provider.use
            assert provider.tool_name == "web_fetch"

    def test_at_least_one_free_search_provider(self):
        """At least one search provider needs no API key."""
        free = [sp for sp in SEARCH_PROVIDERS if sp.env_var is None]
        assert free, "Expected at least one free (no-key) search provider"

    def test_at_least_one_free_web_fetch_provider(self):
        free = [provider for provider in WEB_FETCH_PROVIDERS if provider.env_var is None]
        assert free, "Expected at least one free (no-key) web fetch provider"


class TestBundleProviders:
    """Anthropic / OpenRouter enable a whole latest-model set from one key."""

    def test_anthropic_bundle_has_latest_models(self):
        provider = next(p for p in LLM_PROVIDERS if p.name == "anthropic")
        assert provider.default_model == "claude-opus-5-6"
        assert provider.default_model in provider.models
        assert [m["model"] for m in provider.bundle_models] == [
            "claude-fable-5-2",
            "claude-opus-5-6",
            "claude-opus-5-5",
            "claude-sonnet-5-6",
            "claude-sonnet-5-5",
            "claude-haiku-5-5",
        ]
        by_model = {m["model"]: m for m in provider.bundle_models}
        # Fable, Opus and Sonnet must use adaptive thinking (budget_tokens 400s) and
        # cannot disable it (400 on type: disabled).
        for model in ("claude-fable-5-2", "claude-opus-5-6", "claude-opus-5-5", "claude-sonnet-5-6", "claude-sonnet-5-5"):
            assert by_model[model]["when_thinking_enabled"]["thinking"]["type"] == "adaptive", model
            assert by_model[model]["when_thinking_disabled"]["thinking"]["type"] == "adaptive", model
        # Haiku 5.5 rejects Haiku 4.5's budget form (400); it is adaptive, and unlike
        # the always-on ones it accepts an explicit disable.
        assert by_model["claude-haiku-5-5"]["when_thinking_enabled"]["thinking"]["type"] == "adaptive"
        assert by_model["claude-haiku-5-5"]["when_thinking_disabled"]["thinking"]["type"] == "disabled"
        # One shared key + native Anthropic provider on every entry.
        assert all(m["api_key"] == "$ANTHROPIC_API_KEY" for m in provider.bundle_models)
        # The client that writes cache marks, without its own retries on top of the SDK's.
        assert all(m["use"] == "deerflow.models.claude_provider:ClaudeChatModel" for m in provider.bundle_models)
        assert all((m["max_retries"], m["retry_max_attempts"]) == (2, 1) for m in provider.bundle_models)
        assert all(m["supports_thinking"] is True for m in provider.bundle_models)

    def test_openrouter_bundle_covers_requested_providers(self):
        provider = next(p for p in LLM_PROVIDERS if p.name == "openrouter")
        assert provider.default_model in provider.models
        bundle_ids = [m["model"] for m in provider.bundle_models]
        # Anthropic and OpenAI each route a *pair* (FORK.md step 3): their top
        # tier is really two models a factor of two apart in price, and either
        # half alone misprices or strands an OpenRouter-only user. This
        # previously asserted Opus 5 was NOT routed — the old one-flagship rule.
        # Every Claude *below* the pair still lives only on the direct bundle,
        # which is what the Sonnet/Haiku exclusions below hold.
        assert "anthropic/claude-fable-5.2" in bundle_ids
        assert "anthropic/claude-opus-5.6" in bundle_ids
        assert "openai/gpt-6.3-astra" in bundle_ids
        assert "openai/gpt-6.2-sol" in bundle_ids
        for below_the_pair in ("anthropic/claude-opus-5.5", "anthropic/claude-sonnet-5.6", "anthropic/claude-haiku-5.5"):
            assert below_the_pair not in bundle_ids, f"{below_the_pair} belongs to the direct Anthropic bundle only"

        assert any(m.startswith("x-ai/") for m in bundle_ids)
        assert any(m.startswith("openai/") for m in bundle_ids)
        assert any(m.startswith("google/") for m in bundle_ids)
        # The requested open alternatives.
        for prefix in ("minimax/", "qwen/", "deepseek/", "z-ai/", "nvidia/"):
            assert any(m.startswith(prefix) for m in bundle_ids), prefix
        # One OpenRouter key + base_url reaches all of them.
        assert all(m["api_key"] == "$OPENROUTER_API_KEY" for m in provider.bundle_models)
        assert all(m["base_url"] == "https://openrouter.ai/api/v1" for m in provider.bundle_models)
        assert all(m["use"] == "langchain_openai:ChatOpenAI" for m in provider.bundle_models)

    def test_home_api_providers_now_have_bundles(self):
        """The first-party 'home' labs enable a full lineup from one key, like
        Anthropic/OpenRouter — no longer single-model providers."""
        providers = {p.name: p for p in LLM_PROVIDERS}
        # marker slug -> wizard provider name (moonshot's block rides the `kimi` provider)
        for slug in ("openai", "xai", "google", "deepseek", "mistral", "qwen", "minimax", "zai", "meta"):
            assert providers[slug].bundle_models, f"{slug} should carry a home bundle"
        assert providers["kimi"].bundle_models, "moonshot/kimi should carry a home bundle"

    def test_genuinely_single_model_providers_still_have_no_bundle(self):
        providers = {p.name: p for p in LLM_PROVIDERS}
        for name in ("volcengine", "openai_responses", "novita", "mimo", "minimax_cn", "vllm", "mindie", "codex", "claude_code", "other"):
            assert providers[name].bundle_models == [], name

    def test_bundle_model_names_are_unique(self):
        for bundle in (ANTHROPIC_BUNDLE_MODELS, OPENROUTER_BUNDLE_MODELS, *(b for _, b in HOME_API_BUNDLES.values())):
            names = [m["name"] for m in bundle]
            assert len(names) == len(set(names))

    def test_all_bundle_model_names_globally_unique(self):
        """Every bundled model `name:` is unique across Anthropic + OpenRouter +
        the home blocks, so nothing collides when several keys are set."""
        all_names: list[str] = []
        for bundle in (ANTHROPIC_BUNDLE_MODELS, OPENROUTER_BUNDLE_MODELS, *(b for _, b in HOME_API_BUNDLES.values())):
            all_names += [m["name"] for m in bundle]
        assert len(all_names) == len(set(all_names))

    def test_only_entries_with_a_sourced_window_declare_one(self):
        """A declared window lets a model compact at up to 150,000 tokens (roadmap item 79, A1).

        Each value is cited in docs/model-audit-log.md or docs/model-aware-skills.md.
        Haiku 5.5 stays undeclared on purpose: a prompt past 100K bills five times
        as much, and a declared 1M window would make that tier routine. A new
        entry gets a window only with a source, after a model-audit pass.
        """
        declared = {m["name"]: m["context_window"] for bundle in (ANTHROPIC_BUNDLE_MODELS, OPENROUTER_BUNDLE_MODELS, *(b for _, b in HOME_API_BUNDLES.values())) for m in bundle if "context_window" in m}
        assert declared == {
            "claude-fable-5-2": 1_000_000,
            "claude-opus-5-6": 1_000_000,
            "claude-opus-5-5": 1_000_000,
            "claude-sonnet-5-6": 1_000_000,
            "claude-sonnet-5-5": 1_000_000,
            # Routed: the smallest window among the slug's OpenRouter hosts, since
            # OpenRouter may send a request to any of them (2026-12-24 audit).
            "openrouter-fable-5-2": 1_000_000,
            "openrouter-opus-5-6": 1_000_000,
            "openrouter-grok-4.7": 500_000,
            "openrouter-gpt-6.3-astra": 1_050_000,
            "openrouter-gpt-6.2-sol": 1_050_000,
            "openrouter-gemini-4-neon": 1_048_576,
            "openrouter-muse-ember-1.1": 1_048_576,
            "openrouter-minimax-m4": 1_000_000,
            "openrouter-qwen4-max": 1_000_000,
            "openrouter-kimi-k3.1-pro": 262_144,
            "openrouter-mistral-large-4": 1_048_576,
            "openrouter-deepseek-v4-pro": 1_000_000,
            "openrouter-deepseek-v4.1-flash": 524_288,
            "openrouter-glm-5.4": 262_144,
            "openrouter-nemotron-3-ultra": 202_800,
            # Home: the lab's own page, else the lab's own host on OpenRouter.
            "openai-gpt-6.3-astra": 1_050_000,
            "openai-gpt-6.2-sol": 1_050_000,
            "openai-gpt-6.1-terra": 1_050_000,
            "openai-gpt-6-luna": 1_050_000,
            "xai-grok-4.7": 500_000,
            "xai-grok-4.3": 1_000_000,
            "google-gemini-4-neon": 1_048_576,
            "google-gemini-3.8-flash": 1_048_576,
            "google-gemini-3.5-flash-lite": 1_048_576,
            "deepseek-v4-pro": 1_000_000,
            "deepseek-v4.1-flash": 1_000_000,
            "mistral-large-4": 1_048_576,
            "mistral-small-4": 262_144,
            "moonshot-kimi-k3.1-pro": 1_048_576,
            "moonshot-kimi-k3": 1_048_576,
            "qwen-4-max": 1_000_000,
            "qwen-3.7-plus": 1_000_000,
            "minimax-m4": 1_000_000,
            "minimax-m3.1-flash": 1_000_000,
            "zai-glm-5.4": 1_000_000,
            "zai-glm-5.3": 1_048_576,
            "zai-glm-5.3-flash": 1_000_000,
            "meta-muse-ember-1.1": 1_048_576,
            "meta-muse-spark-1.3": 1_048_576,
        }


class TestHomeApiBundleProviders:
    """First-party 'home' blocks: one per big-name lab with its own API, gated by
    that lab's own key, mirroring how the Anthropic bundle is handled."""

    def test_registry_covers_the_first_party_labs(self):
        assert set(HOME_API_BUNDLES) == {"openai", "xai", "google", "deepseek", "mistral", "moonshot", "qwen", "minimax", "zai", "meta"}

    def test_each_bundle_is_wired_into_a_wizard_provider(self):
        bundle_owner = {id(p.bundle_models): p for p in LLM_PROVIDERS if p.bundle_models}
        for slug, (_env, bundle) in HOME_API_BUNDLES.items():
            provider = bundle_owner.get(id(bundle))
            assert provider is not None, f"{slug} bundle not wired into any wizard provider"
            assert provider.bundle_models == bundle
            assert provider.default_model in provider.models

    def test_every_entry_uses_the_labs_own_key(self):
        for slug, (env_var, bundle) in HOME_API_BUNDLES.items():
            for entry in bundle:
                key = entry.get("api_key") or entry.get("gemini_api_key")
                assert key == f"${env_var}", f"{slug}/{entry['name']} key {key!r}"
                assert entry["use"] and ":" in entry["use"]

    def test_home_entries_carry_no_privacy_marker_and_use_lab_suffix(self):
        # (p) is an OpenRouter-only routing caveat; home entries are direct.
        suffix = {
            "openai": "(OpenAI)",
            "xai": "(xAI)",
            "google": "(Google)",
            "deepseek": "(DeepSeek)",
            "mistral": "(Mistral)",
            "moonshot": "(Moonshot)",
            "qwen": "(Qwen)",
            "minimax": "(MiniMax)",
            "zai": "(z-ai)",
            "meta": "(Meta)",
        }
        for slug, (_env, bundle) in HOME_API_BUNDLES.items():
            for entry in bundle:
                assert "(p)" not in entry["display_name"], entry["name"]
                assert suffix[slug] in entry["display_name"], entry["name"]

    def test_flagships_are_doubled_with_openrouter(self):
        """Each lab's flagship exists on BOTH its home block and OpenRouter (the
        same slug, minus the OpenRouter provider prefix) — the whole point of the
        home blocks. GPT keeps its Sol + Codex double on OpenRouter."""
        openrouter_ids = {m["model"] for m in OPENROUTER_BUNDLE_MODELS}
        home_ids = {m["model"] for _, (_e, b) in HOME_API_BUNDLES.items() for m in b}

        def routed(bare: str) -> bool:
            # `gpt-6.2-sol` is doubled as some `<provider>/gpt-6.2-sol` OpenRouter
            # slug; the id casing can differ per API (MiniMax's own API uses
            # `MiniMax-M3`, OpenRouter uses `minimax/minimax-m3`). The routed slug
            # may also pin the dated snapshot the home id serves:
            # `deepseek/deepseek-v4-pro-0813` is what DeepSeek's `deepseek-v4-pro`
            # serves, while bare `deepseek/deepseek-v4-pro` is the 0423 pre-GA build.
            for slug in openrouter_ids:
                routed_bare = slug.split("/", 1)[-1].lower()
                if bare.lower() in {routed_bare, re.sub(r"-\d{4,8}$", "", routed_bare)}:
                    return True
            return False

        assert "deepseek/deepseek-v4-pro-0813" in openrouter_ids
        for flagship in ("gpt-6.2-sol", "gpt-6.3-astra", "grok-4.7", "gemini-4-neon", "deepseek-v4-pro", "mistral-large-4-0", "kimi-k3.1-pro", "MiniMax-M4", "glm-5.4", "qwen4-max", "muse-ember-1.1"):
            assert flagship in home_ids, f"{flagship} missing from a home block"
            assert routed(flagship), f"{flagship} not doubled on OpenRouter"


class TestBuildMinimalConfig:
    def test_produces_valid_yaml(self):
        content = build_minimal_config(
            provider_use="langchain_openai:ChatOpenAI",
            model_name="gpt-4o",
            display_name="OpenAI / gpt-4o",
            api_key_field="api_key",
            env_var="OPENAI_API_KEY",
        )
        data = yaml.safe_load(content)
        assert data is not None
        assert "models" in data
        assert len(data["models"]) == 1
        model = data["models"][0]
        assert model["name"] == "gpt-4o"
        assert model["use"] == "langchain_openai:ChatOpenAI"
        assert model["model"] == "gpt-4o"
        assert model["api_key"] == "$OPENAI_API_KEY"

    def test_search_tool_included(self):
        content = build_minimal_config(
            provider_use="langchain_openai:ChatOpenAI",
            model_name="gpt-4o",
            display_name="OpenAI",
            api_key_field="api_key",
            env_var="OPENAI_API_KEY",
            search_use="deerflow.community.tavily.tools:web_search_tool",
            search_extra_config={"max_results": 5},
        )
        data = yaml.safe_load(content)
        search_tool = next(t for t in data.get("tools", []) if t["name"] == "web_search")
        assert search_tool["max_results"] == 5

    def test_openrouter_defaults_are_preserved(self):
        content = build_minimal_config(
            provider_use="langchain_openai:ChatOpenAI",
            model_name="google/gemini-2.5-flash-preview",
            display_name="OpenRouter",
            api_key_field="api_key",
            env_var="OPENROUTER_API_KEY",
            extra_model_config={
                "base_url": "https://openrouter.ai/api/v1",
                "request_timeout": 600.0,
                "max_retries": 2,
                "max_tokens": 8192,
                "temperature": 0.7,
            },
        )
        data = yaml.safe_load(content)
        model = data["models"][0]
        assert model["base_url"] == "https://openrouter.ai/api/v1"
        assert model["request_timeout"] == 600.0
        assert model["max_retries"] == 2
        assert model["max_tokens"] == 8192
        assert model["temperature"] == 0.7

    def test_web_fetch_tool_included(self):
        content = build_minimal_config(
            provider_use="langchain_openai:ChatOpenAI",
            model_name="gpt-4o",
            display_name="OpenAI",
            api_key_field="api_key",
            env_var="OPENAI_API_KEY",
            web_fetch_use="deerflow.community.jina_ai.tools:web_fetch_tool",
            web_fetch_extra_config={"timeout": 10},
        )
        data = yaml.safe_load(content)
        fetch_tool = next(t for t in data.get("tools", []) if t["name"] == "web_fetch")
        assert fetch_tool["timeout"] == 10

    def test_no_search_tool_when_not_configured(self):
        content = build_minimal_config(
            provider_use="langchain_openai:ChatOpenAI",
            model_name="gpt-4o",
            display_name="OpenAI",
            api_key_field="api_key",
            env_var="OPENAI_API_KEY",
        )
        data = yaml.safe_load(content)
        tool_names = [t["name"] for t in data.get("tools", [])]
        assert "web_search" not in tool_names
        assert "web_fetch" not in tool_names

    def test_sandbox_included(self):
        content = build_minimal_config(
            provider_use="langchain_openai:ChatOpenAI",
            model_name="gpt-4o",
            display_name="OpenAI",
            api_key_field="api_key",
            env_var="OPENAI_API_KEY",
        )
        data = yaml.safe_load(content)
        assert "sandbox" in data
        assert "use" in data["sandbox"]
        assert data["sandbox"]["use"] == "deerflow.sandbox.local:LocalSandboxProvider"
        assert "allow_host_bash" not in data["sandbox"]

    @pytest.mark.parametrize("include_bash_tool", [False, True])
    def test_local_config_omits_bash_tool(self, include_bash_tool):
        content = build_minimal_config(
            provider_use="langchain_openai:ChatOpenAI",
            model_name="gpt-4o",
            display_name="OpenAI",
            api_key_field="api_key",
            env_var="OPENAI_API_KEY",
            include_bash_tool=include_bash_tool,
        )
        data = yaml.safe_load(content)
        tool_names = [t["name"] for t in data.get("tools", [])]
        assert "bash" not in tool_names

    def test_can_enable_container_sandbox_and_bash(self, monkeypatch):
        monkeypatch.setattr(sandbox_toggle.platform, "system", lambda: "Linux")
        content = build_minimal_config(
            provider_use="langchain_openai:ChatOpenAI",
            model_name="gpt-4o",
            display_name="OpenAI",
            api_key_field="api_key",
            env_var="OPENAI_API_KEY",
            sandbox_use="deerflow.community.aio_sandbox:AioSandboxProvider",
            include_bash_tool=True,
            # What `make setup` really starts from: config.example.yaml's
            # active sandbox block, which carries the host-local 600 s budget.
            base_config={"sandbox": {"bash_command_timeout": 600}},
        )
        data = yaml.safe_load(content)
        assert data["sandbox"]["use"] == "deerflow.community.aio_sandbox:AioSandboxProvider"
        assert "allow_host_bash" not in data["sandbox"]
        # The debug-session timeouts match what `make config` and
        # `make sandbox-enable MODE=container` write. Without them a wizard
        # install alone reclaimed a warm container (and the dev server or VM in
        # it) ten minutes after a turn, and cut every command at 600 s.
        toggle_block = yaml.safe_load("\n".join(sandbox_toggle.build_enabled_container_section(None)))["sandbox"]
        assert data["sandbox"]["bash_command_timeout"] == toggle_block["bash_command_timeout"] == 1800
        assert data["sandbox"]["idle_timeout"] == toggle_block["idle_timeout"] == 3600
        # A working image is pinned so the container sandbox bash works out of the
        # box rather than falling back to the provider's broken :latest default:
        # the CAD image `make sandbox-enable MODE=container` writes, which every
        # launch builds FROM the stock pin (FORK.md §58).
        assert data["sandbox"]["image"] == "deerflow-sandbox-cad:local" == sandbox_toggle.CAD_SANDBOX_IMAGE
        # The container only sees what sandbox.environment forwards: without
        # this, a token in .env never reached git and private clones failed.
        assert data["sandbox"]["environment"] == {"GITHUB_TOKEN": "$GITHUB_TOKEN"}
        tool_names = [t["name"] for t in data.get("tools", [])]
        assert "bash" in tool_names

    @pytest.mark.parametrize(
        ("network", "image"),
        [
            (None, sandbox_toggle.AIO_SANDBOX_IMAGE),
            ({"mode": "open"}, sandbox_toggle.AIO_SANDBOX_IMAGE),
            ({"mode": "allowlist", "allow_domains": ["pypi.org"]}, sandbox_toggle.CAD_SANDBOX_IMAGE),
            ({"mode": "isolated"}, sandbox_toggle.CAD_SANDBOX_IMAGE),
        ],
        ids=["no-network", "open", "allowlist", "isolated"],
    )
    def test_container_sandbox_on_a_mac_with_apple_container_follows_the_network_mode(self, monkeypatch, network, image):
        # Apple Container cannot see a locally built Docker tag, but the provider
        # runs only open-network sandboxes on it; a restricted mode needs Docker,
        # which can. The mode is the one of the section written, which keeps
        # the base config's network: mapping.
        monkeypatch.setattr(sandbox_toggle.platform, "system", lambda: "Darwin")
        monkeypatch.setattr(sandbox_toggle.shutil, "which", lambda name: "/usr/local/bin/container" if name == "container" else None)
        content = build_minimal_config(
            provider_use="langchain_openai:ChatOpenAI",
            model_name="gpt-4o",
            display_name="OpenAI",
            api_key_field="api_key",
            env_var="OPENAI_API_KEY",
            sandbox_use="deerflow.community.aio_sandbox:AioSandboxProvider",
            include_bash_tool=True,
            base_config={"sandbox": {"network": network}} if network is not None else None,
        )
        sandbox = yaml.safe_load(content)["sandbox"]
        assert sandbox["image"] == image
        assert sandbox.get("network") == network

    def test_can_disable_write_tools(self):
        content = build_minimal_config(
            provider_use="langchain_openai:ChatOpenAI",
            model_name="gpt-4o",
            display_name="OpenAI",
            api_key_field="api_key",
            env_var="OPENAI_API_KEY",
            include_write_tools=False,
        )
        data = yaml.safe_load(content)
        tool_names = [t["name"] for t in data.get("tools", [])]
        assert "write_file" not in tool_names
        assert "str_replace" not in tool_names

    def test_config_version_present(self):
        content = build_minimal_config(
            provider_use="langchain_openai:ChatOpenAI",
            model_name="gpt-4o",
            display_name="OpenAI",
            api_key_field="api_key",
            env_var="OPENAI_API_KEY",
            config_version=5,
        )
        data = yaml.safe_load(content)
        assert data["config_version"] == 5

    def test_model_entries_written_verbatim(self):
        entries = [
            {
                "name": "a",
                "display_name": "A",
                "use": "langchain_openai:ChatOpenAI",
                "model": "prov/a",
                "api_key": "$OPENROUTER_API_KEY",
                "base_url": "https://openrouter.ai/api/v1",
            },
            {
                "name": "b",
                "display_name": "B",
                "use": "langchain_openai:ChatOpenAI",
                "model": "prov/b",
                "api_key": "$OPENROUTER_API_KEY",
                "base_url": "https://openrouter.ai/api/v1",
            },
        ]
        content = build_minimal_config(
            provider_use="langchain_openai:ChatOpenAI",
            model_name="ignored-when-entries-given",
            display_name="ignored",
            api_key_field="api_key",
            env_var="OPENROUTER_API_KEY",
            model_entries=entries,
        )
        data = yaml.safe_load(content)
        assert [m["model"] for m in data["models"]] == ["prov/a", "prov/b"]
        assert data["models"][0]["api_key"] == "$OPENROUTER_API_KEY"
        assert data["models"][1]["base_url"] == "https://openrouter.ai/api/v1"

    def test_model_entries_do_not_mutate_source(self):
        entries = [{"name": "a", "use": "x:Y", "model": "m"}]
        build_minimal_config(
            provider_use="x:Y",
            model_name="m",
            display_name="A",
            api_key_field="api_key",
            env_var=None,
            model_entries=entries,
        )
        assert entries == [{"name": "a", "use": "x:Y", "model": "m"}]

    def test_anthropic_bundle_writes_all_models(self):
        content = build_minimal_config(
            provider_use="langchain_anthropic:ChatAnthropic",
            model_name="claude-opus-5-6",
            display_name="Anthropic",
            api_key_field="api_key",
            env_var="ANTHROPIC_API_KEY",
            model_entries=ANTHROPIC_BUNDLE_MODELS,
        )
        data = yaml.safe_load(content)
        assert [m["model"] for m in data["models"]] == [
            "claude-fable-5-2",
            "claude-opus-5-6",
            "claude-opus-5-5",
            "claude-sonnet-5-6",
            "claude-sonnet-5-5",
            "claude-haiku-5-5",
        ]
        fable = data["models"][0]
        assert fable["when_thinking_enabled"]["thinking"]["type"] == "adaptive"
        assert fable["api_key"] == "$ANTHROPIC_API_KEY"

    def test_cli_provider_does_not_emit_fake_api_key(self):
        content = build_minimal_config(
            provider_use="deerflow.models.openai_codex_provider:CodexChatModel",
            model_name="gpt-5.4",
            display_name="Codex CLI",
            api_key_field="api_key",
            env_var=None,
        )
        data = yaml.safe_load(content)
        model = data["models"][0]
        assert "api_key" not in model

    def test_responses_api_provider_defaults_are_preserved(self):
        provider = next(p for p in LLM_PROVIDERS if p.name == "openai_responses")
        content = build_minimal_config(
            provider_use=provider.use,
            model_name=provider.default_model,
            display_name=provider.display_name,
            api_key_field=provider.api_key_field,
            env_var=provider.env_var,
            extra_model_config=provider.extra_config,
        )
        data = yaml.safe_load(content)
        model = data["models"][0]
        assert model["use_responses_api"] is True
        assert model["output_version"] == "responses/v1"
        assert model["supports_vision"] is True

    def test_patched_thinking_provider_defaults_are_preserved(self):
        provider = next(p for p in LLM_PROVIDERS if p.name == "mimo")
        content = build_minimal_config(
            provider_use=provider.use,
            model_name=provider.default_model,
            display_name=provider.display_name,
            api_key_field=provider.api_key_field,
            env_var=provider.env_var,
            extra_model_config=provider.extra_config,
        )
        data = yaml.safe_load(content)
        model = data["models"][0]
        assert model["use"] == "deerflow.models.patched_mimo:PatchedChatMiMo"
        assert model["base_url"] == "https://api.xiaomimimo.com/v1"
        assert model["api_key"] == "$MIMO_API_KEY"
        assert model["supports_thinking"] is True
        assert model["when_thinking_enabled"]["extra_body"]["thinking"]["type"] == "enabled"
        assert model["when_thinking_disabled"]["extra_body"]["thinking"]["type"] == "disabled"

    def test_can_enable_selected_channel_connections(self):
        content = build_minimal_config(
            provider_use="langchain_openai:ChatOpenAI",
            model_name="gpt-4o",
            display_name="OpenAI",
            api_key_field="api_key",
            env_var="OPENAI_API_KEY",
            channel_connection_providers=["feishu", "slack"],
        )

        data = yaml.safe_load(content)
        channel_connections = data["channel_connections"]

        assert channel_connections["enabled"] is True
        assert channel_connections["feishu"]["enabled"] is True
        assert channel_connections["slack"]["enabled"] is True
        assert channel_connections["telegram"]["enabled"] is False
        assert channel_connections["discord"]["enabled"] is False
        assert channel_connections["dingtalk"]["enabled"] is False
        assert channel_connections["wechat"]["enabled"] is False
        assert channel_connections["wecom"]["enabled"] is False

    def test_channel_connections_disabled_when_no_channels_selected(self):
        content = build_minimal_config(
            provider_use="langchain_openai:ChatOpenAI",
            model_name="gpt-4o",
            display_name="OpenAI",
            api_key_field="api_key",
            env_var="OPENAI_API_KEY",
            channel_connection_providers=[],
        )

        data = yaml.safe_load(content)
        channel_connections = data["channel_connections"]

        assert channel_connections["enabled"] is False
        assert all(not config["enabled"] for provider, config in channel_connections.items() if provider != "enabled")


class TestThinkingSupport:
    def test_other_provider_requests_thinking_prompt(self):
        other = next(p for p in LLM_PROVIDERS if p.name == "other")
        assert other.ask_thinking_support is True

    def test_with_thinking_support_enabled_wires_toggles(self):
        other = next(p for p in LLM_PROVIDERS if p.name == "other")
        original = dict(other.extra_config)

        updated = with_thinking_support(other, True)

        assert updated.extra_config["supports_thinking"] is True
        assert updated.extra_config["when_thinking_enabled"]["extra_body"]["thinking"]["type"] == "enabled"
        assert updated.extra_config["when_thinking_disabled"]["extra_body"]["thinking"]["type"] == "disabled"
        # The shared provider singleton must not be mutated.
        assert other.extra_config == original

    def test_with_thinking_support_disabled_marks_unsupported(self):
        other = next(p for p in LLM_PROVIDERS if p.name == "other")

        updated = with_thinking_support(other, False)

        assert updated.extra_config["supports_thinking"] is False
        assert "when_thinking_enabled" not in updated.extra_config


class TestLLMStep:
    @pytest.mark.parametrize("override", [False, True])
    def test_nvidia_nim_self_hosted_config(self, monkeypatch, tmp_path, override):
        provider_index = next(i for i, p in enumerate(LLM_PROVIDERS) if p.name == "nvidia")
        monkeypatch.setattr(llm_step, "ask_choice", lambda *_args, **_kwargs: provider_index)
        prompts = []

        def ask_text(prompt, default="", **_kwargs):
            prompts.append((prompt, default))
            if override:
                return "http://localhost:8000/v1" if len(prompts) == 1 else "my-nim-model"
            return default

        monkeypatch.setattr(llm_step, "ask_text", ask_text)
        monkeypatch.setattr(llm_step, "ask_secret", lambda _prompt: "key")
        result = llm_step.run_llm_step()

        assert prompts == [
            ("NVIDIA NIM base URL", "https://integrate.api.nvidia.com/v1"),
            (
                "Exact model ID served by your NIM endpoint",
                "nvidia/nemotron-3.5-super-vl-120b-a12b",
            ),
        ]
        config_path = tmp_path / "config.yaml"
        write_config_yaml(
            config_path,
            provider_use=result.provider.use,
            model_name=result.model_name,
            display_name=result.provider.display_name,
            api_key_field=result.provider.api_key_field,
            env_var=result.provider.env_var,
            extra_model_config=result.provider.extra_config_for(result.model_name),
            base_url=result.base_url,
        )
        model = yaml.safe_load(config_path.read_text())["models"][0]
        assert model["base_url"] == ("http://localhost:8000/v1" if override else "https://integrate.api.nvidia.com/v1")
        assert model["model"] == ("my-nim-model" if override else "nvidia/nemotron-3.5-super-vl-120b-a12b")
        assert model["supports_vision"] is (not override)

    @pytest.mark.parametrize("override", [False, True])
    def test_rapid_mlx_keyless_config(self, monkeypatch, tmp_path, override):
        provider_index = next(i for i, p in enumerate(LLM_PROVIDERS) if p.name == "rapid_mlx")
        monkeypatch.setattr(llm_step, "ask_choice", lambda *_args, **_kwargs: provider_index)
        prompts = []

        def ask_text(prompt, default="", **_kwargs):
            prompts.append((prompt, default))
            if override:
                return "http://host.docker.internal:8000/v1" if len(prompts) == 1 else "my-exact-model-id"
            return default

        monkeypatch.setattr(llm_step, "ask_text", ask_text)
        monkeypatch.setattr(
            llm_step,
            "ask_secret",
            lambda *_args: pytest.fail("keyless provider requested a secret"),
        )
        monkeypatch.setattr(
            llm_step,
            "ask_yes_no",
            lambda *_args, **_kwargs: pytest.fail("unexpected capability prompt"),
        )
        result = llm_step.run_llm_step()
        assert prompts == [
            ("Rapid-MLX base URL", "http://127.0.0.1:8000/v1"),
            ("Exact model ID from GET /v1/models", "qwen3.5-4b-4bit"),
        ]
        assert result.api_key is None
        assert result.provider.env_var is None
        config_path = tmp_path / "config.yaml"
        write_config_yaml(
            config_path,
            provider_use=result.provider.use,
            model_name=result.model_name,
            display_name=result.provider.display_name,
            api_key_field=result.provider.api_key_field,
            env_var=result.provider.env_var,
            extra_model_config=result.provider.extra_config_for(result.model_name),
            base_url=result.base_url,
        )
        model = yaml.safe_load(config_path.read_text())["models"][0]
        assert model["use"] == "langchain_openai:ChatOpenAI"
        assert model["api_key"] == "not-required"
        assert model["base_url"] == ("http://host.docker.internal:8000/v1" if override else "http://127.0.0.1:8000/v1")
        assert model["model"] == ("my-exact-model-id" if override else "qwen3.5-4b-4bit")
        assert not any(key in model for key in ("supports_thinking", "supports_vision", "reasoning"))
        assert LLM_PROVIDERS[provider_index].extra_config["base_url"] == "http://127.0.0.1:8000/v1"

    def test_model_selection_defaults_to_provider_default_model(self, monkeypatch):
        provider = LLMProvider(
            name="test",
            display_name="Test",
            description="provider",
            use="langchain_openai:ChatOpenAI",
            models=["first-model", "default-model"],
            default_model="default-model",
            env_var="TEST_API_KEY",
            package="langchain-openai",
        )
        prompts: list[tuple[str, int | None]] = []

        def fake_choice(prompt, options, default=None):
            prompts.append((prompt, default))
            return default if default is not None else 0

        monkeypatch.setattr(llm_step, "LLM_PROVIDERS", [provider])
        monkeypatch.setattr(llm_step, "ask_choice", fake_choice)
        monkeypatch.setattr(llm_step, "ask_secret", lambda _prompt: "key")
        monkeypatch.setattr(llm_step, "print_header", lambda *_args, **_kwargs: None)
        monkeypatch.setattr(llm_step, "print_info", lambda *_args, **_kwargs: None)
        monkeypatch.setattr(llm_step, "print_success", lambda *_args, **_kwargs: None)

        result = llm_step.run_llm_step()

        assert result.model_name == "default-model"
        assert prompts == [("Enter choice", None), ("Select model", 1)]

    def test_bundle_provider_skips_model_selection(self, monkeypatch):
        bundle = [
            {"name": "m1", "display_name": "M1", "use": "u:C", "model": "prov/m1", "api_key": "$BUNDLE_API_KEY"},
            {"name": "m2", "display_name": "M2", "use": "u:C", "model": "prov/m2", "api_key": "$BUNDLE_API_KEY"},
        ]
        provider = LLMProvider(
            name="bundleprov",
            display_name="Bundle",
            description="latest set",
            use="u:C",
            models=["prov/m1", "prov/m2"],
            default_model="prov/m1",
            env_var="BUNDLE_API_KEY",
            package=None,
            bundle_models=bundle,
        )
        choice_calls: list[str] = []

        def fake_choice(prompt, options, default=None):
            choice_calls.append(prompt)
            return 0

        monkeypatch.setattr(llm_step, "LLM_PROVIDERS", [provider])
        monkeypatch.setattr(llm_step, "ask_choice", fake_choice)
        monkeypatch.setattr(llm_step, "ask_secret", lambda _prompt: "key")
        monkeypatch.setattr(llm_step, "print_header", lambda *_args, **_kwargs: None)
        monkeypatch.setattr(llm_step, "print_info", lambda *_args, **_kwargs: None)
        monkeypatch.setattr(llm_step, "print_success", lambda *_args, **_kwargs: None)

        result = llm_step.run_llm_step()

        # Only the provider was chosen — the per-model picker is skipped for bundles.
        assert choice_calls == ["Enter choice"]
        assert result.model_name == "prov/m1"
        assert result.bundle_models == bundle
        assert result.api_key == "key"

    def test_base_url_prompt_is_used_for_custom_gateway(self, monkeypatch):
        provider = LLMProvider(
            name="gateway",
            display_name="Gateway",
            description="provider",
            use="langchain_openai:ChatOpenAI",
            models=["gateway/model"],
            default_model="gateway/model",
            env_var="GATEWAY_API_KEY",
            package="langchain-openai",
            base_url_prompt="Gateway URL",
        )

        monkeypatch.setattr(llm_step, "LLM_PROVIDERS", [provider])
        monkeypatch.setattr(llm_step, "ask_choice", lambda *_args, **_kwargs: 0)
        monkeypatch.setattr(llm_step, "ask_text", lambda *_args, **_kwargs: "https://gateway.example/v1")
        monkeypatch.setattr(llm_step, "ask_secret", lambda _prompt: "key")
        monkeypatch.setattr(llm_step, "print_header", lambda *_args, **_kwargs: None)
        monkeypatch.setattr(llm_step, "print_info", lambda *_args, **_kwargs: None)
        monkeypatch.setattr(llm_step, "print_success", lambda *_args, **_kwargs: None)

        result = llm_step.run_llm_step()

        assert result.base_url == "https://gateway.example/v1"

    def test_other_gateway_prompts_and_enables_thinking(self, monkeypatch):
        provider = LLMProvider(
            name="other",
            display_name="Other OpenAI-compatible",
            description="Custom gateway",
            use="langchain_openai:ChatOpenAI",
            models=["gpt-4o"],
            default_model="gpt-4o",
            env_var="OPENAI_API_KEY",
            package="langchain-openai",
            base_url_prompt="Base URL",
            model_prompt="Model name",
            ask_thinking_support=True,
        )

        monkeypatch.setattr(llm_step, "LLM_PROVIDERS", [provider])
        monkeypatch.setattr(llm_step, "ask_choice", lambda *_args, **_kwargs: 0)
        monkeypatch.setattr(llm_step, "ask_text", lambda *_args, **_kwargs: "custom-thinking-model")
        monkeypatch.setattr(llm_step, "ask_secret", lambda _prompt: "key")
        monkeypatch.setattr(llm_step, "ask_yes_no", lambda *_args, **_kwargs: True)
        monkeypatch.setattr(llm_step, "print_header", lambda *_args, **_kwargs: None)
        monkeypatch.setattr(llm_step, "print_info", lambda *_args, **_kwargs: None)
        monkeypatch.setattr(llm_step, "print_success", lambda *_args, **_kwargs: None)

        result = llm_step.run_llm_step()

        assert result.model_name == "custom-thinking-model"
        assert result.provider.extra_config["supports_thinking"] is True
        assert result.provider.extra_config["when_thinking_enabled"]["extra_body"]["thinking"]["type"] == "enabled"

    def test_other_gateway_declined_thinking_marks_unsupported(self, monkeypatch):
        provider = LLMProvider(
            name="other",
            display_name="Other OpenAI-compatible",
            description="Custom gateway",
            use="langchain_openai:ChatOpenAI",
            models=["gpt-4o"],
            default_model="gpt-4o",
            env_var="OPENAI_API_KEY",
            package="langchain-openai",
            base_url_prompt="Base URL",
            model_prompt="Model name",
            ask_thinking_support=True,
        )

        monkeypatch.setattr(llm_step, "LLM_PROVIDERS", [provider])
        monkeypatch.setattr(llm_step, "ask_choice", lambda *_args, **_kwargs: 0)
        monkeypatch.setattr(llm_step, "ask_text", lambda *_args, **_kwargs: "plain-model")
        monkeypatch.setattr(llm_step, "ask_secret", lambda _prompt: "key")
        monkeypatch.setattr(llm_step, "ask_yes_no", lambda *_args, **_kwargs: False)
        monkeypatch.setattr(llm_step, "print_header", lambda *_args, **_kwargs: None)
        monkeypatch.setattr(llm_step, "print_info", lambda *_args, **_kwargs: None)
        monkeypatch.setattr(llm_step, "print_success", lambda *_args, **_kwargs: None)

        result = llm_step.run_llm_step()

        assert result.provider.extra_config["supports_thinking"] is False
        assert "when_thinking_enabled" not in result.provider.extra_config

    def test_byteplus_agentplan_sandbox_sharing_is_opt_in(self, monkeypatch):
        provider = next(p for p in LLM_PROVIDERS if p.name == "byteplus_agentplan")
        asked: list[tuple[str, bool]] = []

        monkeypatch.setattr(llm_step, "LLM_PROVIDERS", [provider])
        monkeypatch.setattr(llm_step, "ask_choice", lambda *_args, **_kwargs: 0)
        monkeypatch.setattr(llm_step, "ask_secret", lambda _prompt: "bp-secret")
        monkeypatch.setattr(llm_step, "print_header", lambda *_args, **_kwargs: None)
        monkeypatch.setattr(llm_step, "print_info", lambda *_args, **_kwargs: None)
        monkeypatch.setattr(llm_step, "print_success", lambda *_args, **_kwargs: None)

        def decline(prompt, default=True):
            asked.append((prompt, default))
            return False

        monkeypatch.setattr(llm_step, "ask_yes_no", decline)
        declined = llm_step.run_llm_step()

        assert asked == [("Share BYTEPLUS_AGENTPLAN_API_KEY with sandboxes?", False)]
        assert declined.sandbox_env_vars == ()
        declined_cfg = yaml.safe_load(
            build_minimal_config(
                provider_use=declined.provider.use,
                model_name=declined.model_name,
                display_name=declined.provider.display_name,
                api_key_field=declined.provider.api_key_field,
                env_var=declined.provider.env_var,
                extra_model_config=declined.provider.extra_config_for(declined.model_name),
                sandbox_env_vars=declined.sandbox_env_vars or None,
            )
        )
        assert "environment" not in declined_cfg["sandbox"]

        monkeypatch.setattr(llm_step, "ask_yes_no", lambda *_args, **_kwargs: True)
        accepted = llm_step.run_llm_step()
        assert accepted.sandbox_env_vars == ("BYTEPLUS_AGENTPLAN_API_KEY",)
        accepted_cfg = yaml.safe_load(
            build_minimal_config(
                provider_use=accepted.provider.use,
                model_name=accepted.model_name,
                display_name=accepted.provider.display_name,
                api_key_field=accepted.provider.api_key_field,
                env_var=accepted.provider.env_var,
                extra_model_config=accepted.provider.extra_config_for(accepted.model_name),
                sandbox_env_vars=accepted.sandbox_env_vars or None,
            )
        )
        assert accepted_cfg["sandbox"]["environment"]["BYTEPLUS_AGENTPLAN_API_KEY"] == "$BYTEPLUS_AGENTPLAN_API_KEY"


class TestChannelsStep:
    def test_returns_selected_channel_keys(self, monkeypatch):
        monkeypatch.setattr(channels_step, "print_header", lambda *_args, **_kwargs: None)
        monkeypatch.setattr(channels_step, "print_info", lambda *_args, **_kwargs: None)
        monkeypatch.setattr(channels_step, "print_success", lambda *_args, **_kwargs: None)
        monkeypatch.setattr(channels_step, "ask_multi_choice", lambda *_args, **_kwargs: [0, 3, 6])

        result = channels_step.run_channels_step()

        assert result.enabled_providers == ["telegram", "feishu", "wecom"]

    def test_empty_selection_disables_channel_connections(self, monkeypatch):
        monkeypatch.setattr(channels_step, "print_header", lambda *_args, **_kwargs: None)
        monkeypatch.setattr(channels_step, "print_info", lambda *_args, **_kwargs: None)
        monkeypatch.setattr(channels_step, "print_success", lambda *_args, **_kwargs: None)
        monkeypatch.setattr(channels_step, "ask_multi_choice", lambda *_args, **_kwargs: [])

        result = channels_step.run_channels_step()

        assert result.enabled_providers == []


class TestWizardUi:
    def test_multi_choice_blank_requires_input_without_default(self, monkeypatch):
        answers = iter(["", "2"])
        monkeypatch.setattr("builtins.input", lambda _prompt: next(answers))

        assert wizard_ui.ask_multi_choice("Pick", ["First", "Second"], default=None) == [1]

    def test_multi_choice_blank_accepts_empty_default(self, monkeypatch):
        monkeypatch.setattr("builtins.input", lambda _prompt: "")

        assert wizard_ui.ask_multi_choice("Pick", ["First", "Second"], default=[]) == []


# ---------------------------------------------------------------------------
# writer.py — env file helpers
# ---------------------------------------------------------------------------


class TestEnvFileHelpers:
    def test_write_and_read_new_file(self, tmp_path):
        env_file = tmp_path / ".env"
        write_env_file(env_file, {"OPENAI_API_KEY": "sk-test123"})
        pairs = read_env_file(env_file)
        assert pairs["OPENAI_API_KEY"] == "sk-test123"

    def test_update_existing_key(self, tmp_path):
        env_file = tmp_path / ".env"
        env_file.write_text("OPENAI_API_KEY=old-key\n")
        write_env_file(env_file, {"OPENAI_API_KEY": "new-key"})
        pairs = read_env_file(env_file)
        assert pairs["OPENAI_API_KEY"] == "new-key"
        # Should not duplicate
        content = env_file.read_text()
        assert content.count("OPENAI_API_KEY") == 1

    def test_preserve_existing_keys(self, tmp_path):
        env_file = tmp_path / ".env"
        env_file.write_text("TAVILY_API_KEY=tavily-val\n")
        write_env_file(env_file, {"OPENAI_API_KEY": "sk-new"})
        pairs = read_env_file(env_file)
        assert pairs["TAVILY_API_KEY"] == "tavily-val"
        assert pairs["OPENAI_API_KEY"] == "sk-new"

    def test_preserve_comments(self, tmp_path):
        env_file = tmp_path / ".env"
        env_file.write_text("# My .env file\nOPENAI_API_KEY=old\n")
        write_env_file(env_file, {"OPENAI_API_KEY": "new"})
        content = env_file.read_text()
        assert "# My .env file" in content

    def test_read_ignores_comments(self, tmp_path):
        env_file = tmp_path / ".env"
        env_file.write_text("# comment\nKEY=value\n")
        pairs = read_env_file(env_file)
        assert "# comment" not in pairs
        assert pairs["KEY"] == "value"


# ---------------------------------------------------------------------------
# writer.py — write_config_yaml
# ---------------------------------------------------------------------------


class TestWriteConfigYaml:
    def test_generated_config_loadable_by_appconfig(self, tmp_path):
        """The generated config.yaml must be parseable (basic YAML validity)."""

        config_path = tmp_path / "config.yaml"
        write_config_yaml(
            config_path,
            provider_use="langchain_openai:ChatOpenAI",
            model_name="gpt-4o",
            display_name="OpenAI / gpt-4o",
            api_key_field="api_key",
            env_var="OPENAI_API_KEY",
        )
        assert config_path.exists()
        with open(config_path) as f:
            data = yaml.safe_load(f)
        assert isinstance(data, dict)
        assert "models" in data

    def test_copies_example_defaults_for_unconfigured_sections(self, tmp_path):
        example_path = tmp_path / "config.example.yaml"
        example_path.write_text(
            yaml.safe_dump(
                {
                    "config_version": 5,
                    "log_level": "info",
                    "token_usage": {"enabled": True},
                    "tool_groups": [{"name": "web"}, {"name": "file:read"}, {"name": "file:write"}, {"name": "bash"}],
                    "tools": [
                        {
                            "name": "web_search",
                            "group": "web",
                            "use": "deerflow.community.ddg_search.tools:web_search_tool",
                            "max_results": 5,
                        },
                        {
                            "name": "web_fetch",
                            "group": "web",
                            "use": "deerflow.community.jina_ai.tools:web_fetch_tool",
                            "timeout": 10,
                        },
                        {
                            "name": "image_search",
                            "group": "web",
                            "use": "deerflow.community.image_search.tools:image_search_tool",
                            "max_results": 5,
                        },
                        {"name": "ls", "group": "file:read", "use": "deerflow.sandbox.tools:ls_tool"},
                        {"name": "write_file", "group": "file:write", "use": "deerflow.sandbox.tools:write_file_tool"},
                        {"name": "bash", "group": "bash", "use": "deerflow.sandbox.tools:bash_tool"},
                    ],
                    "sandbox": {
                        "use": "deerflow.sandbox.local:LocalSandboxProvider",
                        "allow_host_bash": False,
                    },
                    "summarization": {"max_tokens": 2048},
                },
                sort_keys=False,
            )
        )

        config_path = tmp_path / "config.yaml"
        write_config_yaml(
            config_path,
            provider_use="langchain_openai:ChatOpenAI",
            model_name="gpt-4o",
            display_name="OpenAI / gpt-4o",
            api_key_field="api_key",
            env_var="OPENAI_API_KEY",
        )
        with open(config_path) as f:
            data = yaml.safe_load(f)

        assert data["log_level"] == "info"
        assert data["token_usage"]["enabled"] is True
        assert data["tool_groups"][0]["name"] == "web"
        assert data["summarization"]["max_tokens"] == 2048
        assert any(tool["name"] == "image_search" and tool["max_results"] == 5 for tool in data["tools"])

    def test_config_version_read_from_example(self, tmp_path):
        """write_config_yaml should read config_version from config.example.yaml if present."""

        example_path = tmp_path / "config.example.yaml"
        example_path.write_text("config_version: 99\n")

        config_path = tmp_path / "config.yaml"
        write_config_yaml(
            config_path,
            provider_use="langchain_openai:ChatOpenAI",
            model_name="gpt-4o",
            display_name="OpenAI",
            api_key_field="api_key",
            env_var="OPENAI_API_KEY",
        )
        with open(config_path) as f:
            data = yaml.safe_load(f)
        assert data["config_version"] == 99

    def test_model_base_url_from_extra_config(self, tmp_path):
        config_path = tmp_path / "config.yaml"
        write_config_yaml(
            config_path,
            provider_use="langchain_openai:ChatOpenAI",
            model_name="google/gemini-2.5-flash-preview",
            display_name="OpenRouter",
            api_key_field="api_key",
            env_var="OPENROUTER_API_KEY",
            extra_model_config={"base_url": "https://openrouter.ai/api/v1"},
        )
        with open(config_path) as f:
            data = yaml.safe_load(f)
        assert data["models"][0]["base_url"] == "https://openrouter.ai/api/v1"


class TestSearchStep:
    def test_reuses_api_key_for_same_provider(self, monkeypatch):
        monkeypatch.setattr(search_step, "print_header", lambda *_args, **_kwargs: None)
        monkeypatch.setattr(search_step, "print_success", lambda *_args, **_kwargs: None)
        monkeypatch.setattr(search_step, "print_info", lambda *_args, **_kwargs: None)

        search_exa_idx = next(i for i, p in enumerate(search_step.SEARCH_PROVIDERS) if p.name == "exa")
        fetch_exa_idx = next(i for i, p in enumerate(search_step.WEB_FETCH_PROVIDERS) if p.name == "exa")
        choices = iter([search_exa_idx, fetch_exa_idx])
        prompts: list[str] = []

        def fake_choice(_prompt, _options, default=0):
            return next(choices)

        def fake_secret(prompt):
            prompts.append(prompt)
            return "shared-api-key"

        monkeypatch.setattr(search_step, "ask_choice", fake_choice)
        monkeypatch.setattr(search_step, "ask_secret", fake_secret)

        result = search_step.run_search_step()

        assert result.search_provider is not None
        assert result.fetch_provider is not None
        assert result.search_provider.name == "exa"
        assert result.fetch_provider.name == "exa"
        assert result.search_api_key == "shared-api-key"
        assert result.fetch_api_key == "shared-api-key"
        assert prompts == ["EXA_API_KEY"]


class TestOllamaSizingStep:
    """VRAM detection parsers + the optional Ollama context-sizing step."""

    def test_parse_nvidia_smi_sums_gpus(self):
        assert ollama_step.parse_nvidia_smi_gib("24576\n24576\n") == 48.0

    def test_parse_nvidia_smi_rejects_garbage(self):
        assert ollama_step.parse_nvidia_smi_gib("N/A\n") is None

    def test_parse_rocm_smi_sums_cards(self):
        payload = '{"card0": {"VRAM Total Memory (B)": "17179869184"}, "card1": {"VRAM Total Memory (B)": "17179869184"}}'
        assert ollama_step.parse_rocm_smi_gib(payload) == 32.0

    def test_parse_rocm_smi_rejects_garbage(self):
        assert ollama_step.parse_rocm_smi_gib("not json") is None

    def test_detect_prefers_nvidia_smi(self):
        def run(args, timeout=5.0):
            return "16384\n" if args[0] == "nvidia-smi" else None

        assert ollama_step.detect_vram_gb(run=run, system=lambda: "Linux") == (16.0, "nvidia-smi")

    def test_detect_falls_back_to_rocm_smi(self):
        def run(args, timeout=5.0):
            return '{"card0": {"VRAM Total Memory (B)": "17179869184"}}' if args[0] == "rocm-smi" else None

        detected = ollama_step.detect_vram_gb(run=run, system=lambda: "Linux")
        assert detected == (16.0, "rocm-smi")

    def test_detect_uses_metal_budget_on_macos(self):
        def run(args, timeout=5.0):
            return str(32 * 1024**3) if args[0] == "sysctl" else None

        detected = ollama_step.detect_vram_gb(run=run, system=lambda: "Darwin")
        assert detected is not None
        gib, source = detected
        assert gib == 32 * ollama_step.APPLE_METAL_FRACTION
        assert "Metal" in source

    def test_detect_returns_none_without_gpu_tools(self):
        assert ollama_step.detect_vram_gb(run=lambda *_a, **_k: None, system=lambda: "Linux") is None

    def test_dedicated_detection_finds_gpus_but_not_unified_memory(self):
        # What the launch sync sizes from when ollama.vram_gb is unset: memory
        # a GPU owns. Unified memory is shared with the OS and its apps, so a
        # Mac keeps the flat cap unless the budget is configured.
        def nvidia(args, timeout=5.0):
            return "24576\n" if args[0] == "nvidia-smi" else None

        def mac(args, timeout=5.0):
            return str(32 * 1024**3) if args[0] == "sysctl" else None

        assert ollama_step.detect_dedicated_vram_gb(run=nvidia) == (24.0, "nvidia-smi")
        assert ollama_step.detect_dedicated_vram_gb(run=mac) is None
        assert ollama_step.detect_vram_gb(run=mac, system=lambda: "Darwin") is not None

    def _silence(self, monkeypatch):
        for name in ("print_header", "print_info", "print_success"):
            monkeypatch.setattr(ollama_step, name, lambda *_args, **_kwargs: None)
        monkeypatch.setattr(ollama_step, "detect_vram_gb", lambda *_args, **_kwargs: None)

    def test_step_collects_vram_and_q8(self, monkeypatch, capsys):
        self._silence(monkeypatch)
        monkeypatch.setattr(ollama_step, "ask_text", lambda *_args, **_kwargs: "16")
        monkeypatch.setattr(ollama_step, "ask_yes_no", lambda *_args, **_kwargs: True)

        result = ollama_step.run_ollama_step("Step 1/5")

        assert result.vram_gb == 16.0
        assert result.kv_cache_type == "q8_0"
        # The exact server-side setting must be shown when q8_0 is chosen.
        assert "OLLAMA_KV_CACHE_TYPE=q8_0" in capsys.readouterr().out

    def test_step_defaults_to_f16_when_q8_declined(self, monkeypatch):
        self._silence(monkeypatch)
        monkeypatch.setattr(ollama_step, "ask_text", lambda *_args, **_kwargs: "16")
        monkeypatch.setattr(ollama_step, "ask_yes_no", lambda *_args, **_kwargs: False)

        result = ollama_step.run_ollama_step("Step 1/5")

        assert result.vram_gb == 16.0
        assert result.kv_cache_type is None

    def test_blank_input_skips_sizing(self, monkeypatch):
        self._silence(monkeypatch)
        monkeypatch.setattr(ollama_step, "ask_text", lambda *_args, **_kwargs: "")

        result = ollama_step.run_ollama_step("Step 1/5")

        assert result.vram_gb is None
        assert result.kv_cache_type is None


class TestOllamaSectionInConfig:
    def test_ollama_section_written_when_vram_provided(self):
        content = build_minimal_config(
            provider_use="langchain_ollama:ChatOllama",
            model_name="qwen3:32b",
            display_name="Ollama / qwen3:32b",
            api_key_field="api_key",
            env_var=None,
            ollama_vram_gb=16.0,
            ollama_kv_cache_type="q8_0",
        )
        data = yaml.safe_load(content)
        assert data["ollama"] == {"vram_gb": 16.0, "kv_cache_type": "q8_0"}

    def test_kv_cache_type_omitted_when_unset(self):
        content = build_minimal_config(
            provider_use="langchain_ollama:ChatOllama",
            model_name="qwen3:32b",
            display_name="Ollama / qwen3:32b",
            api_key_field="api_key",
            env_var=None,
            ollama_vram_gb=16.0,
        )
        data = yaml.safe_load(content)
        assert data["ollama"] == {"vram_gb": 16.0}

    def test_no_ollama_section_without_vram(self):
        content = build_minimal_config(
            provider_use="langchain_openai:ChatOpenAI",
            model_name="gpt-test",
            display_name="GPT Test",
            api_key_field="api_key",
            env_var="OPENAI_API_KEY",
        )
        data = yaml.safe_load(content)
        assert "ollama" not in data


class TestSystemRamDetection:
    """MoE expert offload spills into system RAM, so the sizing needs to know it."""

    def test_reads_meminfo_on_linux(self):
        meminfo = "MemTotal:       65780132 kB\nMemFree:         1234 kB\n"
        assert abs(ollama_step.parse_meminfo_gib(meminfo) - 62.73) < 0.05

    def test_meminfo_without_memtotal_is_none(self):
        assert ollama_step.parse_meminfo_gib("MemFree: 1234 kB\n") is None

    def test_malformed_meminfo_is_none(self):
        assert ollama_step.parse_meminfo_gib("MemTotal:  not-a-number kB\n") is None

    def test_detect_prefers_meminfo_then_sysctl(self):
        detected = ollama_step.detect_system_ram_gb(
            read_meminfo=lambda: "MemTotal:       65780132 kB\n",
            run=lambda *_a, **_k: None,
        )
        assert abs(detected - 62.73) < 0.05

    def test_detect_falls_back_to_sysctl(self):
        detected = ollama_step.detect_system_ram_gb(
            read_meminfo=lambda: None,
            run=lambda args, **_k: str(64 * 1024**3) if "hw.memsize" in args else None,
        )
        assert abs(detected - 64.0) < 0.01

    def test_detect_returns_none_when_nothing_reports(self):
        assert ollama_step.detect_system_ram_gb(read_meminfo=lambda: None, run=lambda *_a, **_k: None) is None


class TestSystemRamInConfig:
    def test_system_ram_written_when_provided(self):
        content = build_minimal_config(
            provider_use="langchain_ollama:ChatOllama",
            model_name="qwen3:32b",
            display_name="Ollama / qwen3:32b",
            api_key_field="api_key",
            env_var=None,
            ollama_vram_gb=24.0,
            ollama_system_ram_gb=64.0,
        )
        data = yaml.safe_load(content)
        assert data["ollama"] == {"vram_gb": 24.0, "system_ram_gb": 64.0}

    def test_system_ram_omitted_when_unset(self):
        content = build_minimal_config(
            provider_use="langchain_ollama:ChatOllama",
            model_name="qwen3:32b",
            display_name="Ollama / qwen3:32b",
            api_key_field="api_key",
            env_var=None,
            ollama_vram_gb=24.0,
        )
        data = yaml.safe_load(content)
        assert "system_ram_gb" not in data["ollama"]


class TestCamoufoxDefaultFetchProvider:
    """The wizard's default web_fetch must match DeerFlow's repo-wide default:
    the web_fetch dispatcher with the local Camoufox browser backend."""

    def test_camoufox_is_the_first_and_default_fetch_provider(self):
        first = WEB_FETCH_PROVIDERS[0]
        assert first.name == "camoufox"
        assert first.use == "deerflow.community.web_fetch.tools:web_fetch_tool"
        assert first.env_var is None  # key-less, works out of the box
        assert first.extra_config == {"backend": "camoufox"}
        assert first.tool_name == "web_fetch"

    def test_writer_emits_the_dispatcher_entry_with_camoufox_backend(self):
        provider = WEB_FETCH_PROVIDERS[0]
        content = build_minimal_config(
            provider_use="langchain_openai:ChatOpenAI",
            model_name="gpt-test",
            display_name="GPT Test",
            api_key_field="api_key",
            env_var="OPENAI_API_KEY",
            web_fetch_use=provider.use,
            web_fetch_extra_config=provider.extra_config,
        )
        data = yaml.safe_load(content)
        fetch_tool = next(t for t in data["tools"] if t["name"] == "web_fetch")
        assert fetch_tool["use"] == "deerflow.community.web_fetch.tools:web_fetch_tool"
        assert fetch_tool["backend"] == "camoufox"


class TestExecutionStepDefaults:
    """Out-of-the-box execution: container sandbox + bash when Docker exists.

    The container sandbox is the only mode with bash (and therefore
    git/clone-and-debug); the local sandbox has file tools only.
    """

    def _run(self, monkeypatch, *, runtime_available, choice_return, yes_no_returns=None):
        from wizard.steps import execution as execution_step

        calls = {"choice_default": None, "yes_no": []}
        monkeypatch.setattr(execution_step, "container_runtime_available", lambda: runtime_available)

        def fake_choice(prompt, options, default=None):
            calls["choice_default"] = default
            return choice_return

        def fake_yes_no(prompt, default=True):
            calls["yes_no"].append((prompt, default))
            if yes_no_returns is not None:
                return yes_no_returns.pop(0)
            return default  # simulate pressing Enter

        monkeypatch.setattr(execution_step, "ask_choice", fake_choice)
        monkeypatch.setattr(execution_step, "ask_yes_no", fake_yes_no)
        monkeypatch.setattr(execution_step, "print_header", lambda *a, **k: None)
        monkeypatch.setattr(execution_step, "print_info", lambda *a, **k: None)
        result = execution_step.run_execution_step()
        return result, calls

    def test_mode_defaults_to_container_when_runtime_present(self, monkeypatch):
        _result, calls = self._run(monkeypatch, runtime_available=True, choice_return=1)
        assert calls["choice_default"] == 1

    def test_mode_defaults_to_local_without_runtime(self, monkeypatch):
        _result, calls = self._run(monkeypatch, runtime_available=False, choice_return=0)
        assert calls["choice_default"] == 0

    def test_container_mode_enter_through_enables_bash(self, monkeypatch):
        """Pressing Enter through the container path yields bash on."""
        result, calls = self._run(monkeypatch, runtime_available=True, choice_return=1)
        bash_prompt, bash_default = calls["yes_no"][0]
        assert "bash" in bash_prompt.lower()
        assert bash_default is True
        assert result.include_bash_tool is True
        assert result.sandbox_use == "deerflow.community.aio_sandbox:AioSandboxProvider"

    def test_local_mode_offers_no_bash_at_all(self, monkeypatch):
        """Fork: the local sandbox lost its shell upstream, so only the write tools are asked about."""
        result, calls = self._run(monkeypatch, runtime_available=True, choice_return=0)
        assert [prompt for prompt, _default in calls["yes_no"] if "bash" in prompt.lower()] == []
        assert result.include_bash_tool is False
        assert result.include_write_tools is True
        assert result.sandbox_use == "deerflow.sandbox.local:LocalSandboxProvider"

    def test_container_runtime_available_uses_path_lookup(self, monkeypatch):
        from wizard.steps import execution as execution_step

        monkeypatch.setattr(execution_step.shutil, "which", lambda _name: None)
        assert execution_step.container_runtime_available() is False
        monkeypatch.setattr(execution_step.shutil, "which", lambda name: "/usr/bin/docker" if name == "docker" else None)
        assert execution_step.container_runtime_available() is True
