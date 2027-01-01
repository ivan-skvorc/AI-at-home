"""What the host tells extensions: its limits and sandbox mode, and the model a run was built for."""

from __future__ import annotations

import dataclasses
import importlib.util
from pathlib import Path
from types import SimpleNamespace

import pytest
import yaml
from deerflow_extension_api import ModelTraits, model_family_key

from deerflow.config.app_config import AppConfig
from deerflow.config.model_config import ModelConfig
from deerflow.config.sandbox_config import SandboxConfig
from deerflow.config.summarization_config import SummarizationConfig
from deerflow.extensions.policy import project_host_policy, project_model_traits

REPO_ROOT = Path(__file__).resolve().parents[2]

AIO = "deerflow.community.aio_sandbox:AioSandboxProvider"
LOCAL = "deerflow.sandbox.local:LocalSandboxProvider"


def _config(**sandbox) -> AppConfig:
    return AppConfig(sandbox=SandboxConfig(**sandbox))


@pytest.mark.parametrize(
    ("sandbox", "container"),
    [
        ({"use": AIO}, True),
        # What `make sandbox-enable MODE=container IMAGE=cad` writes: the image does not change the mode.
        ({"use": AIO, "image": "deerflow-sandbox-cad:local"}, True),
        # One shared container that `make sandbox-up` starts: no per-thread container, no host-backed outputs.
        ({"use": AIO, "base_url": "http://localhost:8091"}, False),
        ({"use": AIO, "provisioner_url": "http://provisioner:8002"}, False),
        ({"use": LOCAL}, False),
        ({"use": LOCAL, "allow_host_bash": True}, False),
        ({"use": "deerflow.community.e2b_sandbox:E2BSandboxProvider"}, False),
    ],
    ids=["aio-container", "aio-container-cad-image", "aio-external", "aio-provisioner", "local", "local-host-bash", "e2b"],
)
def test_the_sandbox_container_flag_follows_the_provider_mode(sandbox, container):
    assert project_host_policy(_config(**sandbox)).sandbox_container is container


def test_a_host_without_a_sandbox_section_reports_no_container():
    assert project_host_policy(SimpleNamespace()).sandbox_container is False


def test_the_sandbox_flag_does_not_disturb_the_limits():
    config = SimpleNamespace(
        sandbox=SimpleNamespace(use=AIO, base_url=None, provisioner_url=None),
        token_budget=SimpleNamespace(enabled=True, max_input_tokens=10, max_output_tokens=20, max_tokens=30, warn_threshold=0.5, hard_stop_threshold=0.9),
        subagents=SimpleNamespace(max_total_per_run=4),
    )
    policy = project_host_policy(config)
    assert (policy.token_budget_enabled, policy.max_input_tokens, policy.max_output_tokens, policy.max_total_tokens) == (True, 10, 20, 30)
    assert (policy.budget_warn_fraction, policy.budget_hard_fraction, policy.max_subagents_per_run) == (0.5, 0.9, 4)
    assert policy.sandbox_container is True


def test_the_step_ceiling_is_projected_only_as_a_positive_int():
    """API 0.2.19: a page offers step limits up to the ceiling the Gateway clamps every run to."""
    assert project_host_policy(SimpleNamespace(max_recursion_limit=1000)).max_recursion_limit == 1000
    for missing in (SimpleNamespace(), SimpleNamespace(max_recursion_limit=True), SimpleNamespace(max_recursion_limit=0), SimpleNamespace(max_recursion_limit="1000")):
        assert project_host_policy(missing).max_recursion_limit is None


# --- project_model_traits (API 0.2.22) ---------------------------------------


def _script(name: str):
    spec = importlib.util.spec_from_file_location(name.replace("-", "_"), REPO_ROOT / "scripts" / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _shipped_summarization() -> SummarizationConfig:
    example = (REPO_ROOT / "config.example.yaml").read_text(encoding="utf-8")
    return SummarizationConfig(**yaml.safe_load(example)["summarization"])


def _models_config(*models: ModelConfig, summarization: SummarizationConfig | None = None) -> AppConfig:
    return AppConfig(models=list(models), sandbox=SandboxConfig(use=LOCAL), summarization=summarization or _shipped_summarization())


def _synced(name: str, caps: list[str], num_ctx: int, size_bytes: int) -> ModelConfig:
    """The entry scripts/sync-ollama-models.py writes, from the script itself."""
    (entry,) = yaml.safe_load(_script("sync-ollama-models").render_entry(name, caps, num_ctx=num_ctx, size_bytes=size_bytes))
    return ModelConfig(**entry)


def _bundled_cloud_models() -> list[ModelConfig]:
    """Every cloud entry config.example.yaml enables when its provider's key is set."""
    script = _script("sync-api-key-models")
    example = (REPO_ROOT / "config.example.yaml").read_text(encoding="utf-8")
    # The `$NAME` keys are resolved by the config loader, which these entries skip.
    enabled = script.sync(example, {slug for slug, _ in script.PROVIDERS}).replace(": $", ": key-")
    return [ModelConfig(**entry) for entry in yaml.safe_load(enabled)["models"]]


def _built_token_trigger(model: ModelConfig, config: AppConfig) -> int | None:
    from deerflow.agents.middlewares.summarization_middleware import create_summarization_middleware

    middleware = create_summarization_middleware(app_config=config, run_model_name=model.name, skip_memory_flush=True)
    assert middleware is not None
    assert middleware.release_policy_parameters()["profile_model"] == model.name, "the run model could not be built"
    return middleware.token_trigger


def test_a_synced_local_model_projects_its_window_and_compaction_room():
    gpt_oss = _synced("gpt-oss:120b", ["tools", "thinking"], 32_768, 65_000_000_000)
    qwen = _synced("qwen3.8:27b", ["tools", "thinking", "vision"], 102_400, 17_000_000_000)
    config = _models_config(gpt_oss, qwen)

    assert project_model_traits(gpt_oss, config) == ModelTraits(
        name="gpt-oss:120b",
        model_id="gpt-oss:120b",
        family="gpt-oss-120b",
        local=True,
        tools=True,
        vision=False,
        thinking=True,
        small_window=True,
        context_window=32_768,
        compaction_tokens=10_118,
        size_bytes=65_000_000_000,
    )
    assert project_model_traits(qwen, config) == ModelTraits(
        name="qwen3.8:27b",
        model_id="qwen3.8:27b",
        family="qwen3-8-27b",
        local=True,
        tools=True,
        vision=True,
        thinking=True,
        # A window sized to the GPU's memory is not small although the model is local.
        small_window=False,
        context_window=102_400,
        compaction_tokens=47_104,
        size_bytes=17_000_000_000,
    )


def test_every_bundled_cloud_model_projects_what_its_entry_declares():
    models = _bundled_cloud_models()
    config = _models_config(*models)
    assert len(models) > 10
    assert {model.supports_thinking for model in models} == {True, False}, "both answers are needed to test the thinking trait"
    for model in models:
        traits = project_model_traits(model, config)
        assert (traits.name, traits.model_id, traits.family) == (model.name, model.model, model_family_key(model.model)), model.name
        assert (traits.local, traits.tools, traits.vision, traits.size_bytes) == (False, True, model.supports_vision, None), model.name
        assert traits.thinking is model.supports_thinking, model.name
        assert (traits.context_window, traits.small_window) == (model.context_window, None if model.context_window is None else False), model.name
        assert traits.compaction_tokens == _built_token_trigger(model, config), model.name
        if model.context_window is None:
            assert traits.compaction_tokens == 32_000, model.name
    # The point of the key: a lab's model is one family on its own API and on OpenRouter.
    by_family: dict[str | None, set[str]] = {}
    for model in models:
        by_family.setdefault(model_family_key(model.model), set()).add("openrouter" if "openrouter.ai" in str((model.model_extra or {}).get("base_url")) else "direct")
    assert sum(len(routes) == 2 for routes in by_family.values()) >= 3


def test_a_large_declared_window_compacts_at_the_shipped_ceiling():
    declared = ModelConfig(name="big", use="langchain_openai:ChatOpenAI", model="vendor/big", max_tokens=32_000, context_window=1_000_000)
    traits = project_model_traits(declared, _models_config(declared))
    assert (traits.context_window, traits.small_window, traits.compaction_tokens) == (1_000_000, False, 150_000)


@pytest.mark.parametrize(
    ("catalog_says", "vision", "window", "compaction"),
    [
        # A record saved before the catalog's image and window keys were read, or a catalog without them.
        ({}, False, (None, None), 32_000),
        ({"input_modalities": ["text", "image"], "context_window": 272_000}, True, (272_000, False), 136_000),
    ],
    ids=["silent", "seen"],
)
def test_a_chatgpt_subscription_copy_has_what_its_catalog_says(monkeypatch, catalog_says, vision, window, compaction):
    from deerflow.models import chatgpt_subscription_auth

    catalog = {"models": [{"slug": "gpt-6.3-astra", "visibility": "list", "supported_reasoning_levels": [{"effort": "low"}, {"effort": "high"}], **catalog_says}]}
    response = SimpleNamespace(raise_for_status=lambda: None, content=b"{}", json=lambda: catalog)
    monkeypatch.setattr(chatgpt_subscription_auth.httpx, "get", lambda *args, **kwargs: response)
    (profile,) = chatgpt_subscription_auth.discover_chatgpt_models("token")
    model = ModelConfig(**profile)

    traits = project_model_traits(model, _models_config(model))
    assert (traits.name, traits.family) == ("subscription-chatgpt-gpt-6.3-astra", "gpt-6-3-astra")
    assert (traits.local, traits.tools, traits.vision, traits.thinking) == (False, True, vision, True)
    # Without a window the host compacts at its fallback.
    assert (traits.context_window, traits.small_window, traits.compaction_tokens) == (*window, compaction)


@pytest.mark.parametrize(
    ("other", "undeclared"),
    [
        (
            ModelConfig(name="openai-astra", use="langchain_openai:ChatOpenAI", model="gpt-6.3-astra", api_key="key", max_tokens=32_000, context_window=1_050_000),
            ModelConfig(name="subscription-astra", use="langchain_openai:ChatOpenAI", model="gpt-6.3-astra", api_key="key"),
        ),
        (
            ModelConfig(name="gpt-oss:120b", use="langchain_ollama:ChatOllama", model="gpt-oss:120b", num_ctx=86_016, context_window=86_016, num_predict=8_192),
            ModelConfig(name="gpt-oss-120b", use="langchain_ollama:ChatOllama", model="gpt-oss:120b"),
        ),
    ],
    ids=["subscription-beside-the-api-entry", "hand-entry-beside-the-synced-one"],
)
def test_the_window_is_the_entrys_own_and_never_another_routes(other, undeclared):
    """The host sizes such a request by the other entry; the trait must not call that this entry's window."""
    config = _models_config(other, undeclared)
    traits = project_model_traits(undeclared, config)
    assert traits.context_window is None
    assert project_model_traits(other, config).context_window == other.context_window
    # What the host does with the request stays what the traits say it does.
    assert traits.small_window is False
    assert traits.compaction_tokens == _built_token_trigger(undeclared, config)


def test_a_model_without_tools_says_so():
    synced = _synced("deepseek-r1:14b", ["thinking"], 32_768, 9_000_000_000)
    assert project_model_traits(synced, _models_config(synced)).tools is False


@pytest.mark.parametrize("use", ["langchain_ollama:ChatOllama", "langchain_ollama.ChatOllama"])
def test_a_hand_written_ollama_entry_is_local_and_shares_the_synced_family(use):
    hand = ModelConfig(name="gpt-oss-120b", use=use, model="gpt-oss-120b")
    traits = project_model_traits(hand, _models_config(hand))
    assert (traits.local, traits.family, traits.size_bytes) == (True, model_family_key("gpt-oss:120b"), None)


def test_the_built_middleware_decides_the_compaction_room():
    """A build passes its own middleware: only that one knows a fraction trigger's count, or that there is none."""
    model = ModelConfig(name="cloud", use="langchain_openai:ChatOpenAI", model="cloud", api_key="key", max_tokens=8_000, context_window=100_000)
    config = _models_config(model, summarization=SummarizationConfig(enabled=True, trigger={"type": "fraction", "value": 0.3}, max_trigger_tokens=None))

    assert project_model_traits(model, config).compaction_tokens is None
    assert project_model_traits(model, config, summarization=SimpleNamespace(token_trigger=30_000)).compaction_tokens == 30_000
    assert _built_token_trigger(model, config) == 30_000
    assert project_model_traits(model, _models_config(model), summarization=None).compaction_tokens is None


def test_the_compaction_count_is_of_the_whole_request_where_replies_report_usage():
    """The contract tells extensions that ``compaction_tokens`` is not the room left for messages.

    On a synced 32K entry the system prompt and the tool schemas use up most of
    it, so messages well below it are summarized.
    """
    from langchain_core.messages import AIMessage, HumanMessage

    from deerflow.agents.middlewares.summarization_middleware import create_summarization_middleware

    model = _synced("qwen3:8b", ["tools"], 32_768, 5_000_000_000)
    config = _models_config(model)
    middleware = create_summarization_middleware(app_config=config, run_model_name=model.name, skip_memory_flush=True)
    trigger = project_model_traits(model, config, summarization=middleware).compaction_tokens

    def compacts(whole_request: int | None) -> bool:
        usage = {} if whole_request is None else {"usage_metadata": {"input_tokens": whole_request - 10, "output_tokens": 10, "total_tokens": whole_request}}
        messages = [message for turn in range(12) for message in (HumanMessage("word " * 400, id=f"h{turn}"), AIMessage("ok", id=f"a{turn}", response_metadata={"model_provider": "ollama"}, **usage))]
        assert middleware.token_counter(messages) < trigger, "the messages alone stay under the count"
        return middleware._prepare_compaction({"messages": messages}) is not None

    assert not compacts(None)
    assert not compacts(trigger - 1)
    assert compacts(trigger)


@pytest.mark.parametrize(
    "summarization",
    [
        SummarizationConfig(enabled=False, trigger={"type": "tokens", "value": 1_000}),
        SummarizationConfig(enabled=True, trigger=None),
        SummarizationConfig(enabled=True, trigger={"type": "messages", "value": 50}),
    ],
    ids=["off", "never-automatic", "messages-only"],
)
def test_no_token_trigger_leaves_the_compaction_room_unknown(summarization):
    model = _synced("qwen3:8b", ["tools"], 32_768, 5_000_000_000)
    traits = project_model_traits(model, _models_config(model, summarization=summarization))
    assert traits.compaction_tokens is None
    assert (traits.local, traits.context_window) == (True, 32_768)


def test_the_traits_carry_plain_values_and_nothing_of_the_host_config():
    """An extension that could reach AppConfig here would be pinned to the harness release."""
    model = _synced("qwen3:8b", ["tools"], 32_768, 5_000_000_000)
    values = dataclasses.asdict(project_model_traits(model, _models_config(model))).values()
    assert {type(value) for value in values} == {str, bool, int}


def test_a_trait_that_cannot_be_read_is_unknown_and_never_fails_the_build(monkeypatch):
    class Broken:
        def __getattr__(self, name):
            raise RuntimeError(name)

    assert project_model_traits(None, _models_config()) == ModelTraits()
    assert project_model_traits(Broken(), Broken(), summarization=Broken()) == ModelTraits()

    model = _synced("qwen3:8b", ["tools"], 32_768, 5_000_000_000)
    monkeypatch.setattr("deerflow.models.local.is_ollama_model", lambda model: 1 / 0)
    traits = project_model_traits(model, _models_config(model))
    assert traits.local is None
    assert (traits.tools, traits.compaction_tokens) == (True, 10_118), "one broken reader leaves the others alone"
