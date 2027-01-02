"""Tests for scripts/sync-api-key-models.py.

The script is a text-surgery editor that *uncomments* the Anthropic / OpenRouter
model blocks in config.yaml (between BEGIN/END auto-model-config markers) when
the matching API key is present in .env. These tests pin:
- key detection ignores placeholders / unresolved "$VAR" / empty values;
- uncommenting produces valid YAML matching the block, and only for present keys;
- it is idempotent, never re-comments, skips already-active blocks, and no-ops
  when the markers are absent;
- the real config.example.yaml block round-trips to valid, correct YAML;
- it refuses to edit a config with duplicate top-level keys.
"""

from __future__ import annotations

import importlib.util
import re
from pathlib import Path

import pytest

yaml = pytest.importorskip("yaml")

REPO_ROOT = Path(__file__).resolve().parents[2]
SCRIPT_PATH = REPO_ROOT / "scripts" / "sync-api-key-models.py"


def _load_script():
    spec = importlib.util.spec_from_file_location("sync_api_key_models", SCRIPT_PATH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


sync_api = _load_script()


def same_model(model_id: str) -> str:
    """Compare a direct id with an OpenRouter slug's bare half.

    Case differs per API (MiniMax-M3 ↔ minimax-m3), and so does the version
    separator: Anthropic's API hyphenates it (claude-fable-5-1) where OpenRouter
    dots it (anthropic/claude-fable-5.1). Only comparisons normalise — deriving
    one spelling from the other is how an uncallable routed slug shipped.

    A trailing date stamp is the same model pinned to a snapshot. OpenRouter
    routes ``deepseek/deepseek-v4-pro-0813``, the build DeepSeek's own API
    serves as ``deepseek-v4-pro``; without this strip the home flagship looks
    undoubled.
    """
    normalized = model_id.lower().replace(".", "-")
    return re.sub(r"-\d{4,8}$", "", normalized)


# A miniature config carrying both marker blocks in the same commented shape the
# real config.example.yaml uses.
SAMPLE_CONFIG = """config_version: 1
models:
  # QUICK START prose that must never be uncommented.
  # === BEGIN auto-model-config: anthropic (uncommented at startup when ANTHROPIC_API_KEY is set) ===
  # - name: claude-opus-4-8
  #   display_name: Claude Opus 4.8
  #   use: langchain_anthropic:ChatAnthropic
  #   model: claude-opus-4-8
  #   api_key: $ANTHROPIC_API_KEY
  #   max_tokens: 32000
  #   supports_vision: true
  # === END auto-model-config: anthropic ===

  # === BEGIN auto-model-config: openrouter (uncommented at startup when OPENROUTER_API_KEY is set) ===
  # - name: openrouter-fable-5-1
  #   display_name: Claude Fable 5.1 (OpenRouter)
  #   use: langchain_openai:ChatOpenAI
  #   model: anthropic/claude-fable-5.1
  #   api_key: $OPENROUTER_API_KEY
  #   base_url: https://openrouter.ai/api/v1
  #   max_tokens: 32000
  #   supports_vision: true
  # === END auto-model-config: openrouter ===
sandbox:
  use: deerflow.sandbox.local:LocalSandboxProvider
"""


def _model_names(config_text: str) -> list[str]:
    data = yaml.safe_load(config_text)
    return [m["name"] for m in (data.get("models") or [])]


class TestKeyDetection:
    @pytest.mark.parametrize("value", ["sk-ant-realkey123", "or-1234567890", "abc"])
    def test_real_keys_detected(self, value):
        assert sync_api.looks_like_real_key(value) is True

    @pytest.mark.parametrize(
        "value",
        [None, "", "   ", "your-anthropic-api-key", "your_openrouter_key", "$ANTHROPIC_API_KEY", "<paste-key-here>"],
    )
    def test_placeholders_rejected(self, value):
        assert sync_api.looks_like_real_key(value) is False

    def test_env_file_parsing(self, tmp_path):
        env = tmp_path / ".env"
        env.write_text('ANTHROPIC_API_KEY=sk-ant-xyz\nexport OPENROUTER_API_KEY="or-abc"\n# comment\nSERPER_API_KEY=your-serper-api-key\n')
        values = sync_api.read_dotenv(env)
        assert values["ANTHROPIC_API_KEY"] == "sk-ant-xyz"
        assert values["OPENROUTER_API_KEY"] == "or-abc"
        assert values["SERPER_API_KEY"] == "your-serper-api-key"

    @pytest.mark.parametrize(
        ("line", "present"),
        [
            ('OPENAI_API_KEY="sk-abc" # mine', True),
            ("MINE=sk-abc\nOPENAI_API_KEY=$MINE", True),
            ("OPENAI_API_KEY=$NOT_SET_ANYWHERE", False),
            # Compose and python-dotenv both read the note as the value here.
            ("OPENAI_API_KEY= # paste your key", False),
            ("OPENAI_API_KEY=your-openai-api-key # GPT", False),
        ],
    )
    def test_a_key_line_is_read_like_compose(self, tmp_path, monkeypatch, line, present):
        for name in ("OPENAI_API_KEY", "MINE", "NOT_SET_ANYWHERE"):
            monkeypatch.delenv(name, raising=False)
        env = tmp_path / ".env"
        env.write_text(line + "\n", encoding="utf-8")
        assert sync_api.key_present("OPENAI_API_KEY", sync_api.read_dotenv(env)) is present


class TestUncomment:
    def test_anthropic_only(self):
        out = sync_api.sync(SAMPLE_CONFIG, {"anthropic"})
        assert _model_names(out) == ["claude-opus-4-8"]
        # OpenRouter block stayed commented.
        assert "  # - name: openrouter-fable-5-1" in out
        # Markers themselves stay commented.
        assert "# === BEGIN auto-model-config: anthropic" in out

    def test_openrouter_only(self):
        out = sync_api.sync(SAMPLE_CONFIG, {"openrouter"})
        assert _model_names(out) == ["openrouter-fable-5-1"]
        assert "  # - name: claude-opus-4-8" in out

    def test_both_keys(self):
        out = sync_api.sync(SAMPLE_CONFIG, {"anthropic", "openrouter"})
        assert _model_names(out) == ["claude-opus-4-8", "openrouter-fable-5-1"]

    def test_no_keys_is_noop(self):
        out = sync_api.sync(SAMPLE_CONFIG, set())
        assert out == SAMPLE_CONFIG

    def test_uncommented_yaml_is_valid_and_typed(self):
        out = sync_api.sync(SAMPLE_CONFIG, {"anthropic"})
        data = yaml.safe_load(out)
        entry = data["models"][0]
        assert entry["model"] == "claude-opus-4-8"
        assert entry["max_tokens"] == 32000  # stays an int, not a string
        assert entry["supports_vision"] is True

    def test_prose_comment_not_uncommented(self):
        out = sync_api.sync(SAMPLE_CONFIG, {"anthropic", "openrouter"})
        assert "  # QUICK START prose that must never be uncommented." in out

    def test_idempotent(self):
        once = sync_api.sync(SAMPLE_CONFIG, {"anthropic", "openrouter"})
        twice = sync_api.sync(once, {"anthropic", "openrouter"})
        assert once == twice

    def test_already_active_block_is_skipped(self):
        # First run activates anthropic; a second run must not duplicate it.
        once = sync_api.sync(SAMPLE_CONFIG, {"anthropic"})
        twice = sync_api.sync(once, {"anthropic"})
        assert _model_names(twice) == ["claude-opus-4-8"]

    def test_missing_markers_is_noop(self):
        text = "config_version: 1\nmodels:\n  - name: hand\n    model: x\nsandbox:\n  use: y\n"
        assert sync_api.sync(text, {"anthropic", "openrouter"}) == text

    def test_trailing_newline_preserved(self):
        assert sync_api.sync(SAMPLE_CONFIG, {"anthropic"}).endswith("\n")


class TestUncommentLine:
    def test_list_item(self):
        assert sync_api.uncomment_line("  # - name: x") == "  - name: x"

    def test_nested_key(self):
        assert sync_api.uncomment_line("  #   display_name: X") == "    display_name: X"

    def test_blank_separator_collapses(self):
        assert sync_api.uncomment_line("  #") == ""

    def test_inline_comment_preserved(self):
        # Only the leading "# " is stripped; the trailing YAML comment survives.
        assert sync_api.uncomment_line("  #       budget_tokens: 4096   # required") == "        budget_tokens: 4096   # required"

    def test_already_uncommented_unchanged(self):
        assert sync_api.uncomment_line("    display_name: X") == "    display_name: X"


class TestRealExampleConfig:
    """The shipped config.example.yaml blocks must round-trip to correct YAML."""

    def setup_method(self):
        self.text = (REPO_ROOT / "config.example.yaml").read_text()

    def test_both_blocks_present(self):
        assert sync_api.find_block(self.text.splitlines(), "anthropic") is not None
        assert sync_api.find_block(self.text.splitlines(), "openrouter") is not None

    def test_anthropic_block_enables_expected_models(self):
        out = sync_api.sync(self.text, {"anthropic"})
        data = yaml.safe_load(out)
        names = {m["model"] for m in data["models"]}
        assert {"claude-fable-5-2", "claude-opus-5-6", "claude-opus-5-5", "claude-sonnet-5-6", "claude-sonnet-5-5", "claude-haiku-5-5"}.issubset(names)
        assert not {"claude-opus-5", "claude-sonnet-5"} & names  # rolled out when Opus 5.6 and Sonnet 5.6 shipped (2026-12-21)
        assert "claude-haiku-4-5" not in names  # rolled out when Haiku 5.5 shipped (2026-10-07)
        assert all(m["api_key"] == "$ANTHROPIC_API_KEY" for m in data["models"])

    def test_anthropic_adaptive_models_request_summarized_thinking(self):
        """The adaptive Claude models (every bundled one since Haiku 5.5 replaced
        Haiku 4.5) must request `display: summarized` when thinking is enabled.
        Their default (`omitted`) returns thinking blocks with empty text, which
        langchain-anthropic drops on multi-turn tool-use replay, producing a 400
        (`messages.N.content.0.thinking.thinking: Field required`). Haiku 5.5 also
        rejects the `budget_tokens` form Haiku 4.5 took, with a 400."""
        out = sync_api.sync(self.text, {"anthropic"})
        data = yaml.safe_load(out)
        by_model = {m["model"]: m for m in data["models"]}

        for slug in ("claude-fable-5-2", "claude-opus-5-6", "claude-opus-5-5", "claude-sonnet-5-6", "claude-sonnet-5-5", "claude-haiku-5-5"):
            enabled = by_model[slug]["when_thinking_enabled"]["thinking"]
            assert enabled.get("type") == "adaptive", slug
            assert enabled.get("display") == "summarized", slug
            assert "budget_tokens" not in enabled, slug

    def test_only_haiku_ever_sends_disabled_thinking(self):
        """Every bundled Claude but Haiku 5.5 rejects `thinking: {type: disabled}` with a
        400, so none may send it on either toggle state: when thinking is "disabled" they
        keep adaptive+summarized (they cannot turn thinking off, and summarized keeps
        the multi-turn replay legal). Haiku 5.5 accepts
        and keeps `type: disabled`. Regression guard against both the disable-path 400
        and the omitted-display replay 400.

        Haiku 5.5 additionally rejects `type: disabled` above effort
        `high`; its contract's `max_without_thinking: high` lowers a higher
        request while thinking is off — see
        `test_anthropic_entries_declare_the_effort_contract` and
        `test_stock_claude_blocks_send_the_requested_effort`."""
        out = sync_api.sync(self.text, {"anthropic"})
        data = yaml.safe_load(out)
        by_model = {m["model"]: m for m in data["models"]}

        for always_on in ("claude-fable-5-2", "claude-opus-5-6", "claude-opus-5-5", "claude-sonnet-5-6", "claude-sonnet-5-5"):
            disabled = by_model[always_on]["when_thinking_disabled"]["thinking"]
            assert disabled.get("type") == "adaptive", (always_on, disabled)
            assert disabled.get("display") == "summarized", (always_on, disabled)

        assert by_model["claude-haiku-5-5"]["when_thinking_disabled"] == {"thinking": {"type": "disabled"}}

    def test_openrouter_block_enables_expected_models(self):
        out = sync_api.sync(self.text, {"openrouter"})
        data = yaml.safe_load(out)
        ids = {m["model"] for m in data["models"]}
        expected = {
            "anthropic/claude-fable-5.2",
            # Anthropic and OpenAI each route a *pair* — FORK.md step 3.
            "anthropic/claude-opus-5.6",
            "x-ai/grok-4.7",
            "openai/gpt-6.3-astra",
            "openai/gpt-6.2-sol",
            "google/gemini-4-neon",
            "meta/muse-ember-1.1",
            "minimax/minimax-m4",
            "qwen/qwen4-max",
            "moonshotai/kimi-k3.1-pro",
            "mistralai/mistral-large-4-0",
            # The GA build DeepSeek's own API serves; bare `deepseek/deepseek-v4-pro` is 0423.
            "deepseek/deepseek-v4-pro-0813",
            # The acclaimed smaller sibling (FORK.md step 2): the snapshot DeepSeek's
            # own `deepseek-flash` id serves.
            "deepseek/deepseek-v4.1-flash-1214",
            "z-ai/glm-5.4",
            "nvidia/nemotron-3-ultra-550b-a55b",
        }
        assert expected == ids
        assert all(m["api_key"] == "$OPENROUTER_API_KEY" for m in data["models"])

    def test_muse_models_never_fall_back_to_the_apis_own_effort(self):
        """With no effort named, Muse Ember runs at `max` and Muse Spark at `high`
        (Meta's reasoning page, 2026-12-25), so a title or a summary would think
        longer than most turns. Direct and routed, `medium` is sent instead."""
        from deerflow.config.app_config import AppConfig
        from deerflow.models.factory import create_chat_model

        entries = [{**m, "api_key": "test"} for m in yaml.safe_load(sync_api.sync(self.text, {"openrouter", "meta"}))["models"] if "muse" in m["model"]]
        assert {m["name"] for m in entries} == {"openrouter-muse-ember-1.1", "meta-muse-ember-1.1", "meta-muse-spark-1.3"}
        app_config = AppConfig.model_validate({"models": entries, "sandbox": {"use": "deerflow.sandbox.local:LocalSandboxProvider"}})
        for entry in entries:
            for asked, sent in ((None, "medium"), ("low", "low"), ("max", "max")):
                model = create_chat_model(entry["name"], thinking_enabled=asked is not None, app_config=app_config, attach_tracing=False, reasoning_effort=asked)
                assert model._get_request_payload("hi")["reasoning_effort"] == sent, (entry["name"], asked)

    def test_openrouter_block_has_no_unreleased_slugs(self):
        """Guard against re-introducing slugs for models that never shipped.

        Both of these were in the bundle and failed at request time:
        `openai/gpt-5.5-codex` (the Codex line stops at 5.3 — there is no 5.5 or
        5.6 Codex) and `google/gemini-3.5-pro` (delayed three times; as of
        2026-07-21 Google shipped 3.6 Flash / 3.5 Flash-Lite / Flash Cyber with
        still no 3.5 Pro)."""
        out = sync_api.sync(self.text, {"openrouter"})
        ids = {m["model"] for m in yaml.safe_load(out)["models"]}
        assert "openai/gpt-5.5-codex" not in ids
        assert "google/gemini-3.5-pro" not in ids

    def test_anthropic_entries_declare_the_effort_contract(self):
        """Every direct Claude is sent the mode's effort (roadmap item 79, F1).

        The contract writes it at `effort`, which ClaudeChatModel serializes as
        `output_config.effort`. It declares no `default`, so a caller that chooses
        nothing (titles, summaries, memory, IM channels) sends none and the API
        default applies. Haiku 5.5 rejects `thinking: {type: disabled}`
        above `high`, so only it carries `max_without_thinking: high`; a legacy
        `supports_reasoning_effort` or `reasoning_effort` beside the contract
        would be a second serialization of one setting."""
        out = sync_api.sync(self.text, {"anthropic"})
        ceiling = {"claude-haiku-5-5"}
        for entry in yaml.safe_load(out)["models"]:
            model = entry["model"]
            assert "supports_reasoning_effort" not in entry, model
            assert "reasoning_effort" not in entry, model
            expected_effort = {"path": "effort", "values": ["low", "medium", "high", "xhigh", "max"], "aliases": {"minimal": "low"}}
            if model in ceiling:
                expected_effort["max_without_thinking"] = "high"
            assert entry["reasoning"] == {"thinking": "optional", "dialect": "anthropic", "effort": expected_effort}, model

    def test_stock_claude_blocks_send_the_requested_effort(self):
        """On the wire: the effort a mode asks for reaches `output_config.effort`.

        Built through `create_chat_model` from the uncommented example block, as
        the Gateway builds them. With thinking off, Haiku 5.5 sends
        `thinking: {type: disabled}` with `xhigh` lowered to `high`, the only
        combination the API accepts; the others stay on
        adaptive thinking. With no effort requested nothing is sent."""
        from langchain_core.messages import HumanMessage

        from deerflow.config.app_config import AppConfig
        from deerflow.models.factory import create_chat_model

        entries = yaml.safe_load(sync_api.sync(self.text, {"anthropic"}))["models"]
        for entry in entries:
            entry["api_key"] = "sk-ant-test"
        app_config = AppConfig.model_validate({"models": entries, "sandbox": {"use": "deerflow.sandbox.local:LocalSandboxProvider"}})

        def payload(name: str, *, thinking: bool, effort: str | None) -> dict:
            model = create_chat_model(name, thinking_enabled=thinking, app_config=app_config, attach_tracing=False, reasoning_effort=effort)
            return model._get_request_payload([HumanMessage(content="hi")])

        for entry in entries:
            name = entry["name"]
            on = payload(name, thinking=True, effort="xhigh")
            assert on["output_config"] == {"effort": "xhigh"}, name
            assert on["thinking"] == {"type": "adaptive", "display": "summarized"}, name
            assert on["max_tokens"] == 64000, name
            assert "output_config" not in payload(name, thinking=True, effort=None), name
            # The block's client marks the message for the prompt cache.
            assert "cache_control" in on["messages"][-1]["content"][-1], name
            assert payload(name, thinking=False, effort="minimal")["output_config"] == {"effort": "low"}, name

        off = payload("claude-haiku-5-5", thinking=False, effort="xhigh")
        assert off["thinking"] == {"type": "disabled"}
        assert off["output_config"] == {"effort": "high"}
        for name in ("claude-fable-5-2", "claude-opus-5-6", "claude-opus-5-5", "claude-sonnet-5-6", "claude-sonnet-5-5"):
            off = payload(name, thinking=False, effort="xhigh")
            assert off["thinking"] == {"type": "adaptive", "display": "summarized"}, name
            assert off["output_config"] == {"effort": "xhigh"}, name

    def test_claude_blocks_that_offer_xhigh_allow_64000_output(self):
        """At `xhigh` and `max` Anthropic asks for at least 64,000 output tokens.

        Thinking and the answer share one limit, so a design turn that thinks
        hard and then writes a file at 32,000 can end on the limit with its tool
        calls removed and nothing written. Checked in the example and the wizard
        bundle, which must agree."""
        from wizard.providers import ANTHROPIC_BUNDLE_MODELS

        example = yaml.safe_load(sync_api.sync(self.text, {"anthropic"}))["models"]
        for entry in example + ANTHROPIC_BUNDLE_MODELS:
            effort = ((entry.get("reasoning") or {}).get("effort") or {}).get("values") or []
            assert entry["use"] == "deerflow.models.claude_provider:ClaudeChatModel", entry["name"]
            if {"xhigh", "max"} & set(effort):
                assert entry["max_tokens"] >= 64000, entry["name"]
        assert all(entry.get("reasoning") for entry in example + ANTHROPIC_BUNDLE_MODELS)

    def test_the_anthropic_wizard_bundle_matches_the_example(self):
        """`make setup` and the marker block write the same six entries.

        The home blocks are pinned by `TestHomeApiBlocks`; the Anthropic bundle
        is not in `HOME_API_BUNDLES`, so without this a contract or a limit
        changed on one side only would install differently by path."""
        from wizard.providers import ANTHROPIC_BUNDLE_MODELS

        active = {m["name"]: m for m in yaml.safe_load(sync_api.sync(self.text, {"anthropic"}))["models"]}
        assert set(active) == {entry["name"] for entry in ANTHROPIC_BUNDLE_MODELS}
        for entry in ANTHROPIC_BUNDLE_MODELS:
            assert active[entry["name"]] == entry, f"{entry['name']} drifted between config.example.yaml and providers.py"

    def test_example_config_default_state_has_no_active_models(self):
        # Without any key, the example config stays fully commented (0 models).
        assert sync_api.sync(self.text, set()) == self.text
        data = yaml.safe_load(self.text)
        assert (data.get("models") or []) == []


class TestHomeApiBlocks:
    """The first-party 'home' blocks (openai, xai, google, deepseek, mistral,
    moonshot, qwen, minimax, zai, meta) each enable one lab's lineup on its own key,
    mirroring the Anthropic block. They round-trip to exactly the wizard bundles."""

    def setup_method(self):
        self.text = (REPO_ROOT / "config.example.yaml").read_text()
        from wizard.providers import HOME_API_BUNDLES

        self.bundles = HOME_API_BUNDLES

    def test_every_home_slug_is_registered_and_present(self):
        registered = {slug for slug, _env in sync_api.PROVIDERS}
        for slug, (env_var, _bundle) in self.bundles.items():
            assert slug in registered, f"{slug} missing from sync PROVIDERS"
            assert (slug, env_var) in sync_api.PROVIDERS, f"{slug} env mismatch in PROVIDERS"
            assert sync_api.find_block(self.text.splitlines(), slug) is not None, f"{slug} block missing from config.example.yaml"

    def test_each_block_round_trips_to_its_wizard_bundle(self):
        """config.example.yaml ↔ scripts/wizard/providers.py must stay in sync:
        uncommenting a home block yields exactly that lab's bundle entries."""
        for slug, (_env, bundle) in self.bundles.items():
            out = sync_api.sync(self.text, {slug})
            active = {m["name"]: m for m in yaml.safe_load(out)["models"]}
            for entry in bundle:
                assert active.get(entry["name"]) == entry, f"{slug}/{entry['name']} drifted between config.example.yaml and providers.py"

    def test_a_model_its_vendor_documents_with_image_input_says_so(self):
        """DeepSeek's vision guide covers `deepseek-flash` alone and its pricing page says "Not supported" for V4 Pro;
        Alibaba's vision page covers qwen3.7-plus. The flag offers view_image, so a wrong one blinds a model or fails its run."""
        seen = {m["name"]: m["supports_vision"] for slug in ("deepseek", "qwen") for m in yaml.safe_load(sync_api.sync(self.text, {slug}))["models"]}
        assert seen == {"deepseek-v4-pro": False, "deepseek-v4.1-flash": True, "qwen-4-max": True, "qwen-3.7-plus": True}
        assert seen == {entry["name"]: entry["supports_vision"] for slug in ("deepseek", "qwen") for entry in self.bundles[slug][1]}

    def test_home_entries_use_the_labs_own_key(self):
        for slug, (env_var, _bundle) in self.bundles.items():
            out = sync_api.sync(self.text, {slug})
            for m in yaml.safe_load(out)["models"]:
                key = m.get("api_key") or m.get("gemini_api_key")
                assert key == f"${env_var}", f"{slug}/{m['name']} key {key!r}"

    def test_home_entries_carry_no_openrouter_privacy_marker(self):
        for slug, (_env, _bundle) in self.bundles.items():
            out = sync_api.sync(self.text, {slug})
            for m in yaml.safe_load(out)["models"]:
                assert "(p)" not in m["display_name"], f"{slug}/{m['name']} must not carry the OpenRouter (p) marker"

    def test_all_keys_present_enables_every_block_without_name_collision(self):
        all_slugs = {slug for slug, _env in sync_api.PROVIDERS}
        out = sync_api.sync(self.text, all_slugs)
        names = [m["name"] for m in yaml.safe_load(out)["models"]]
        assert len(names) == len(set(names)), "model names collide when every key is set"
        # 6 Anthropic + 15 OpenRouter + 24 home = 45 distinct models.
        # OpenRouter gained Opus 5 and GPT-6 Astra (the two paired labs of
        # FORK.md step 3); the OpenAI home block gained Astra's direct twin.
        # Mistral's home block lost Medium 3.5 on 2026-11-10 (deprecated, with
        # Large 4 as its replacement), GPT-5.3 Codex left both blocks on
        # 2026-11-13 (deprecated for GPT-6 Sol), and OpenRouter gained DeepSeek
        # V4.1 Flash on 2026-11-16 (the acclaimed-smaller-sibling rule). On
        # 2026-12-11 z.ai's home block gained GLM-5.4 and kept GLM-5.3, while
        # Gemini 4 Neon took Carbon's home slot. Meta's home block came on
        # 2026-12-25.
        assert len(names) == 45

    def test_openai_home_and_openrouter_gpt_are_distinct_entries(self):
        """The GPT flagship is doubled: a direct OpenAI entry AND the OpenRouter
        Astra + Sol pair both survive with distinct names."""
        out = sync_api.sync(self.text, {"openai", "openrouter"})
        by_name = {m["name"]: m for m in yaml.safe_load(out)["models"]}
        assert by_name["openai-gpt-6.2-sol"]["model"] == "gpt-6.2-sol"
        assert by_name["openai-gpt-6.2-sol"]["api_key"] == "$OPENAI_API_KEY"
        assert by_name["openrouter-gpt-6.2-sol"]["model"] == "openai/gpt-6.2-sol"
        assert by_name["openrouter-gpt-6.3-astra"]["model"] == "openai/gpt-6.3-astra"
        assert "openrouter-gpt-5.3-codex" not in by_name, "GPT-5.3 Codex is deprecated and left the bundle"


class TestFirstPartyKeyCoverage:
    """FORK.md, *Auditing the model list* step 2 — every big name gets its own key.

    A lab that ships a public API must be reachable **two ways**: a home block
    gated by that lab's own `.env` key, carrying more than just the flagship, and
    that flagship *also* on OpenRouter for users who hold only an
    `OPENROUTER_API_KEY` — the Anthropic shape (six Claudes on the direct key,
    Fable 5.2 additionally routed) generalised to Grok, GPT, Gemini, Qwen, Kimi,
    DeepSeek and the rest. Everything mechanical about that rule is pinned here,
    so the audit step needs no network.
    """

    # The lab with no first-party consumer chat API: deliberately routed-only.
    ROUTED_ONLY_PREFIXES = {"nvidia"}

    def setup_method(self):
        self.text = (REPO_ROOT / "config.example.yaml").read_text()
        self.env_example = (REPO_ROOT / ".env.example").read_text()
        from wizard.providers import HOME_API_BUNDLES

        self.bundles = HOME_API_BUNDLES
        all_slugs = {slug for slug, _env in sync_api.PROVIDERS}
        self.models = yaml.safe_load(sync_api.sync(self.text, all_slugs))["models"]

    def _env_key_section(self) -> str:
        """The '── Model provider API keys ──' block of .env.example, up to '# Optional:'."""
        _, _, rest = self.env_example.partition("Model provider API keys")
        section, sep, _ = rest.partition("# Optional:")
        assert sep, ".env.example lost its '# Optional:' marker below the provider keys"
        return section

    def test_every_provider_key_is_documented_in_env_example(self):
        """A key nobody knows to set enables nothing — and it must sit in the
        provider-key section, not down among the generic OpenAI-compatible ones."""
        section = self._env_key_section()
        for _slug, env_var in sync_api.PROVIDERS:
            assert f"# {env_var}=" in section, f"{env_var} missing from .env.example's model-provider key section"

    def test_env_example_names_the_models_each_home_key_actually_enables(self):
        """The comment beside a key is where a user decides whether to go get it.

        FORK.md's audit calls out that several places describing the roster are
        prose no test reads, and this was one of them: the 2026-08-20
        roll-forward moved Mistral Small 3 to Small 4 in `config.example.yaml`,
        `providers.py`, the sync script's docstring and the README, and left
        `.env.example` advertising Small 3. Nothing failed — the key worked, the
        block uncommented, and the only symptom was a user reading the name of a
        model this fork does not carry.
        `test_every_provider_key_is_documented_in_env_example` above checks the
        key is *present*; this checks the comment is not *lying*.

        The comment abbreviates the way a human does — it drops the lab name
        when every model in the block repeats it ("Large 4 / Small 4", "MiniMax
        M3 / M3.1 Flash") — so only a leading token shared by *every*
        display name in that bundle is allowed to go missing. Everything that
        distinguishes one model from another, the version above all, must be
        there.
        """
        section = self._env_key_section()
        stale = []
        for slug, (env_var, bundle) in self.bundles.items():
            line = next((ln for ln in section.splitlines() if f"# {env_var}=" in ln), None)
            assert line, f"{env_var} has no line in .env.example's model-provider key section"

            names = [m["display_name"].split(" (")[0].strip() for m in bundle]
            heads = {n.split()[0] for n in names}
            shared_prefix = heads.pop() if len(heads) == 1 else None

            for name in names:
                tokens = name.split()
                distinguishing = " ".join(tokens[1:]) if shared_prefix and len(tokens) > 1 else name
                if distinguishing not in line and name not in line:
                    stale.append(f"{env_var} ({slug}): comment names neither {name!r} nor {distinguishing!r}")
        assert not stale, ".env.example describes models the home block does not enable:\n  " + "\n  ".join(stale)

    def test_no_home_block_is_trimmed_to_a_lone_flagship(self):
        """The fuller lineup is the whole reason to hold a lab's own key; the
        routed flagship already covers the one-model case."""
        for slug, (_env, bundle) in self.bundles.items():
            assert len(bundle) >= 2, f"home block {slug} carries only {len(bundle)} model(s) — a lone flagship is a finding"

    def test_every_lab_with_a_home_block_has_its_flagship_doubled(self):
        """A home id names the same model as the OpenRouter slug minus its
        'provider/' prefix, as `same_model` compares them."""

        direct_ids = {same_model(m["model"]) for m in self.models if not m["name"].startswith("openrouter-")}
        routed = {same_model(m["model"].split("/", 1)[1]) for m in self.models if m["name"].startswith("openrouter-") and "/" in m["model"]}
        for slug, (_env, bundle) in self.bundles.items():
            bare = {same_model(m["model"]) for m in bundle}
            assert bare & routed, f"{slug}: no home model is doubled on OpenRouter"
        # The template case this generalises: Anthropic's Fable 5.2 is direct *and* routed.
        assert "claude-fable-5-2" in direct_ids
        assert "claude-fable-5-2" in routed

    def test_routed_claude_slugs_keep_openrouters_dotted_version(self):
        """`anthropic/claude-fable-5-1` shipped for three weeks and could not be
        called: it was derived from the direct id by prefixing `anthropic/`, while
        OpenRouter spells the version with a dot. Nothing fails until a request
        does, and the weekly audit cannot see it while OpenRouter is unreachable."""
        routed_claude = [m["model"] for m in self.models if m["name"].startswith("openrouter-") and m["model"].startswith("anthropic/")]
        assert routed_claude
        for slug in routed_claude:
            assert re.fullmatch(r"anthropic/claude-[a-z]+-\d+(\.\d+)?", slug), f"{slug} is not OpenRouter's spelling (it dots the version)"

    # FORK.md, step 3: two labs route a *pair* rather than a single flagship,
    # because their top tier is really two models a factor of two apart in price.
    PAIRED_ROUTED_LABS = {
        "anthropic": ("anthropic/claude-fable-5.2", "anthropic/claude-opus-5.6"),
        "openai": ("openai/gpt-6.3-astra", "openai/gpt-6.2-sol"),
    }

    def test_the_paired_labs_route_both_halves(self):
        """Half a pair is the silent failure this pins.

        Anthropic and OpenAI each route two models rather than one, and either
        half alone breaks an OpenRouter-only user in a way nothing reports.
        Route only the dearer (Fable, Astra) and every routed task bills at
        roughly twice what the cheaper sibling would have charged for most of
        it — the config is valid, the model answers, the bill is just wrong.
        Route only the cheaper (Opus, Sol) and the lab's best model is
        unreachable on that key, with the home block no help, because holding
        it is precisely what this user did not do.

        A roster roll-forward is how one half goes missing: the newer model
        gets upgraded, the older one is left pointing at a retired slug or
        dropped as redundant, and `test_every_lab_with_a_home_block_has_its_
        flagship_doubled` above still passes on the surviving half. So both
        halves are named here, by slug.
        """
        routed = {m["model"].lower() for m in self.models if m["name"].startswith("openrouter-")}
        for lab, pair in self.PAIRED_ROUTED_LABS.items():
            missing = [slug for slug in pair if slug.lower() not in routed]
            assert not missing, f"{lab} routes a pair (FORK.md step 3) and is missing {missing} from the OpenRouter block"

    def test_a_paired_lab_routes_both_halves_from_its_own_home_block(self):
        """The pair is a *doubling*, so each half needs its direct twin too.

        Without this, the pair could be satisfied by routed-only entries, which
        is the one shape step 3 forbids for a lab that ships a first-party API:
        a user holding the lab's own key would see fewer models than a user
        holding OpenRouter's.
        """
        direct_ids = {same_model(m["model"]) for m in self.models if not m["name"].startswith("openrouter-")}
        for lab, pair in self.PAIRED_ROUTED_LABS.items():
            for slug in pair:
                bare = same_model(slug.split("/", 1)[1])
                assert bare in direct_ids, f"{lab}: {slug} is routed but has no direct entry — the pair must be doubled, not routed-only"

    #: Routed slugs whose home API spells the same model differently, so
    #: ``same_model`` cannot pair them. Each entry is an explicit exception: it
    #: must still be routed and its home id must still exist, so a stale alias
    #: fails here instead of silently exempting a model.
    ROUTED_HOME_ALIASES = {
        # DeepSeek's own API serves this snapshot as `deepseek-flash`.
        "deepseek/deepseek-v4.1-flash-1214": "deepseek-flash",
    }

    def test_only_nvidia_stays_openrouter_only(self):
        """Every other routed lab must own a direct block; when an OpenRouter-only
        lab ships a first-party API, this fails until it gets a home block.

        Coverage is per model: every routed model of a lab outside
        ``ROUTED_ONLY_PREFIXES`` needs its direct twin, so a key holder never
        sees fewer of the lab's models than an OpenRouter user. A routed model
        whose home id is spelled differently is paired through
        ``ROUTED_HOME_ALIASES``.
        """
        direct_ids = {same_model(m["model"]) for m in self.models if not m["name"].startswith("openrouter-")}
        routed = [m["model"].lower() for m in self.models if m["name"].startswith("openrouter-") and "/" in m["model"]]

        def doubled(slug: str) -> bool:
            alias = self.ROUTED_HOME_ALIASES.get(slug)
            return same_model(slug.split("/", 1)[1]) in direct_ids or (alias is not None and same_model(alias) in direct_ids)

        uncovered = {slug.split("/", 1)[0] for slug in routed if not doubled(slug)}
        assert uncovered == self.ROUTED_ONLY_PREFIXES, f"routed-only labs drifted: {sorted(uncovered)}"
        for slug, home_id in self.ROUTED_HOME_ALIASES.items():
            assert slug in routed, f"{slug} is no longer routed; drop its alias"
            assert same_model(home_id) in direct_ids, f"{slug}'s home twin {home_id!r} left its home block"


class TestDuplicateTopLevelKeys:
    def test_duplicate_models_aborts(self):
        text = "models: []\nsandbox:\n  use: a\nmodels: []\n"
        with pytest.raises(SystemExit) as excinfo:
            sync_api.check_duplicate_top_level_keys(text, "config.yaml")
        assert "duplicate top-level key 'models'" in str(excinfo.value)

    def test_clean_config_passes(self):
        sync_api.check_duplicate_top_level_keys(SAMPLE_CONFIG, "config.yaml")
