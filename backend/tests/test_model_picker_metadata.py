"""`/api/models` exposes what a picker row needs to size a local model.

Fork feature. A model's weights and its context window are the two halves of one
question — a 20 GiB model and a 32K window do not both fit on a 24 GiB card —
and both live in `config.yaml`, where the frontend cannot see them. Until they
were returned here the picker could only show a name and a price, so choosing a
local model meant guessing and then watching the daemon offload to CPU.

The failure mode is silent, which is what these pin: dropping either field from
the response leaves every row valid and every test elsewhere green, and simply
renders no size for any model — indistinguishable from a daemon that never
reported one.

The same holds for `supports_vision` (roadmap item 79, C5): a model that cannot
look at an image is offered no `view_image`, so it cannot check its own render,
and without the field the picker draws it exactly like one that can.

And for `context_window_known` (roadmap item 34): the guard against an oversized
request does nothing for a model whose window nobody can name, and the window can
come from a place the browser cannot see, LangChain's profile of the model.
"""

from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.gateway.deps import get_config
from app.gateway.routers import models as models_router
from deerflow.config.app_config import AppConfig
from deerflow.config.model_config import ModelConfig
from deerflow.config.sandbox_config import SandboxConfig
from deerflow.config.token_usage_config import TokenUsageConfig
from deerflow.models.factory import create_chat_model
from deerflow.utils.context_budget import resolve_context_budget, window_is_known

LOCAL = ModelConfig(
    name="qwen3:8b",
    model="qwen3:8b",
    display_name="qwen3:8b (Ollama)",
    use="langchain_ollama:ChatOllama",
    context_window=32768,
    num_predict=8192,
    size_bytes=5_200_000_000,
)
HOSTED = ModelConfig(
    name="claude",
    model="claude-opus-5",
    display_name="Claude Opus 5 (Anthropic)",
    use="langchain_anthropic:ChatAnthropic",
    supports_vision=True,
)


def _client(models: list[ModelConfig] | None = None) -> TestClient:
    config = AppConfig(
        models=models or [LOCAL, HOSTED],
        sandbox=SandboxConfig(use="deerflow.sandbox.local:LocalSandboxProvider"),
        token_usage=TokenUsageConfig(enabled=False),
    )
    app = FastAPI()
    app.include_router(models_router.router)
    # Injected rather than resolved: `config.yaml` is gitignored, so a test that
    # falls back to `AppConfig.from_file()` passes locally and fails CI.
    app.dependency_overrides[get_config] = lambda: config
    return TestClient(app)


def _by_name(payload: dict) -> dict:
    return {model["name"]: model for model in payload["models"]}


class TestListModels:
    def test_a_local_model_reports_its_weights_and_window(self):
        models = _by_name(_client().get("/api/models").json())
        assert models["qwen3:8b"]["size_bytes"] == 5_200_000_000
        assert models["qwen3:8b"]["context_window"] == 32768

    def test_a_hosted_model_reports_neither_rather_than_zero(self):
        # Null is what tells the row to show nothing. A 0 would render as a
        # size, and a wrong one, on every cloud model in the list.
        models = _by_name(_client().get("/api/models").json())
        assert models["claude"]["size_bytes"] is None
        assert models["claude"]["context_window"] is None

    def test_a_model_reports_the_room_one_request_has(self):
        # Fork, roadmap item 38: the context ring divides by this when another
        # model is picked. Window minus reply, with the guard's 10% held back;
        # null, not 0, when the window is unknown.
        models = _by_name(_client().get("/api/models").json())
        assert models["qwen3:8b"]["prompt_limit"] == int((32_768 - 8_192) * 0.9)
        assert models["claude"]["prompt_limit"] is None

    def test_a_model_that_reads_images_says_so(self):
        # The row's "reads images" mark comes from this field alone. False, not
        # missing, for a text-only model: the picker shows nothing for either.
        models = _by_name(_client().get("/api/models").json())
        assert models["claude"]["supports_vision"] is True
        assert models["qwen3:8b"]["supports_vision"] is False


class TestGetModel:
    def test_the_single_model_route_agrees_with_the_list(self):
        # Both routes build `ModelResponse` through `_model_response`; a route
        # that stopped using it would drop a field from one and not the other,
        # a difference nothing else would notice.
        client = _client()
        for name in ("qwen3:8b", "claude"):
            listed = _by_name(client.get("/api/models").json())[name]
            single = client.get(f"/api/models/{name}").json()
            assert single["size_bytes"] == listed["size_bytes"]
            assert single["context_window"] == listed["context_window"]
            assert single["supports_vision"] == listed["supports_vision"]
            assert single["context_window_known"] == listed["context_window_known"]


class TestContextWindowKnown:
    """False means that the context guard has no window to hold a request to."""

    CLAUDE = "deerflow.models.claude_provider:ClaudeChatModel"
    # Left without a window on purpose in config.example.yaml, and no profile has it.
    HAIKU = ModelConfig(name="haiku", model="claude-haiku-5-5", use=CLAUDE)

    def _known(self, *models: ModelConfig) -> dict[str, bool]:
        listed = _by_name(_client(list(models)).get("/api/models").json())
        return {name: model["context_window_known"] for name, model in listed.items()}

    def test_an_entry_nobody_knows_the_window_of(self):
        assert self._known(self.HAIKU, LOCAL) == {"haiku": False, "qwen3:8b": True}

    def test_the_flag_adds_no_number_to_what_the_guard_uses(self):
        # Known only to the profile: the flag says so, the budget of the entry
        # stays None, because nothing may guess a window for the guard.
        entry = ModelConfig(name="haiku-4-5", model="claude-haiku-4-5", use=self.CLAUDE)
        config = AppConfig(models=[entry, self.HAIKU], sandbox=SandboxConfig(use="deerflow.sandbox.local:LocalSandboxProvider"))
        assert self._known(entry, self.HAIKU) == {"haiku-4-5": True, "haiku": False}
        assert resolve_context_budget(entry, config) is None
        assert resolve_context_budget(self.HAIKU, config) is None

    @pytest.mark.parametrize("window", [{"context_window": 200_000}, {"num_ctx": 32_768}])
    def test_a_window_on_the_entry(self, window):
        assert self._known(ModelConfig(name="m", model="some-model", use="langchain_ollama:ChatOllama", **window)) == {"m": True}

    def test_a_window_on_an_earlier_entry_of_the_same_model(self):
        # The guard looks the running model up by its id and takes the first entry.
        first = ModelConfig(name="declared", model="claude-haiku-5-5", use=self.CLAUDE, context_window=200_000)
        assert self._known(first, self.HAIKU) == {"declared": True, "haiku": True}
        # The picker's figure is the guard's too, or the ring would read "unknown" beside a header with a percentage.
        listed = _by_name(_client([first, self.HAIKU]).get("/api/models").json())
        assert listed["haiku"]["prompt_limit"] == listed["declared"]["prompt_limit"] == resolve_context_budget(first).request_limit
        assert _client([first, self.HAIKU]).get("/api/models/haiku").json()["prompt_limit"] == listed["haiku"]["prompt_limit"]

    def test_no_client_is_built_to_find_out(self, monkeypatch):
        # Building a client looks for credentials and logs what it finds.
        from deerflow.models.claude_provider import ClaudeChatModel

        def refuse(*_args, **_kwargs):
            raise AssertionError("the model list built a client")

        monkeypatch.setattr(ClaudeChatModel, "__init__", refuse)
        known = ModelConfig(name="sonnet-4-5", model="claude-sonnet-4-5", use=self.CLAUDE)
        assert self._known(known, self.HAIKU) == {"sonnet-4-5": True, "haiku": False}

    def test_an_entry_with_a_list_of_betas(self):
        # Anthropic's lookup reads the betas, and a list cannot be a cache key.
        entry = ModelConfig(name="beta", model="claude-sonnet-4-5", use=self.CLAUDE, betas=["context-1m-2025-08-07"])
        assert self._known(entry) == {"beta": True}

    @pytest.mark.parametrize("use", ["deerflow.utils.context_budget:ContextBudget", "not_a_module_at_all:Model"])
    def test_a_class_without_the_hook_or_a_missing_one_does_not_fail_the_list(self, use):
        assert self._known(ModelConfig(name="odd", model="odd-model", use=use), LOCAL) == {"odd": False, "qwen3:8b": True}

    @pytest.mark.parametrize(
        ("use", "model_id"),
        [
            (CLAUDE, "claude-sonnet-4-5"),
            ("langchain_openai:ChatOpenAI", "gpt-5"),
            ("langchain_google_genai:ChatGoogleGenerativeAI", "gemini-2.5-pro"),
            ("langchain_google_genai:ChatGoogleGenerativeAI", "models/gemini-2.5-flash-001"),
            ("deerflow.models.gemini:GeminiChatModel", "gemini-2.5-flash"),
            ("langchain_ollama:ChatOllama", "qwen3:8b"),
            ("deerflow.models.patched_deepseek:PatchedChatDeepSeek", "deepseek-chat"),
            ("deerflow.models.patched_mimo:PatchedChatMiMo", "mimo-v2"),
            ("deerflow.models.patched_minimax:PatchedChatMiniMax", "MiniMax-M2"),
            ("deerflow.models.patched_openai:PatchedChatOpenAI", "gpt-5"),
            ("deerflow.models.patched_stepfun:PatchedChatStepFun", "step-3"),
            ("deerflow.models.mindie_provider:MindIEChatModel", "qwen3"),
            ("deerflow.models.vllm_provider:VllmChatModel", "qwen3"),
        ],
    )
    def test_the_flag_says_what_the_running_client_will_know(self, use, model_id):
        # The client fills its profile in more than one way, and the flag has to
        # follow each of them without a client.
        for model_id in (model_id, "no-such-model"):
            model = ModelConfig(name="m", model=model_id, use=use, api_key="test-key", base_url="http://model.test/v1")
            config = AppConfig(models=[model], sandbox=SandboxConfig(use="deerflow.sandbox.local:LocalSandboxProvider"))
            client = create_chat_model(name="m", app_config=config, attach_tracing=False)
            assert window_is_known(model, config) is (resolve_context_budget(client, config) is not None), model_id
