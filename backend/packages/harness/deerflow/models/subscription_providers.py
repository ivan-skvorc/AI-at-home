"""Inference using explicitly connected subscriptions, without API billing fallback.

Credentials are resolved for each request and remain outside serializable model
state. The ChatGPT transport uses the public Sign in with ChatGPT Responses API;
the legacy Codex CLI transport and its authentication remain separate.
"""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator, Iterator
from copy import deepcopy
from typing import Any, ClassVar

import httpx
from langchain_core.callbacks import AsyncCallbackManagerForLLMRun, CallbackManagerForLLMRun
from langchain_core.language_models import LangSmithParams, LanguageModelInput
from langchain_core.language_models.chat_models import BaseChatModel, agenerate_from_stream, generate_from_stream
from langchain_core.messages import AIMessage, AIMessageChunk, BaseMessage, HumanMessage, SystemMessage, ToolMessage
from langchain_core.outputs import ChatGenerationChunk, ChatResult
from langchain_core.runnables.config import RunnableConfig, ensure_config

from deerflow.agents.interaction_policy import resolve_run_interaction_policy
from deerflow.models.assistant_payload_replay import restore_assistant_payloads, restore_reasoning_content
from deerflow.models.openai_codex_provider import CodexChatModel
from deerflow.models.openai_response import GuardedChatOpenAI
from deerflow.models.patched_grok import GrokResponsesMixin

USER_AGENT = "DeerFlow/subscription-models"
_TOOL_NAMESPACE = "deerflow"
_REASONING_ITEMS = "deerflow_subscription_reasoning"
# A read timeout is per read, not per response, so a long generation that keeps
# sending bytes is unaffected. It equals the factory's default chunk timeout
# (``_DEFAULT_STREAM_CHUNK_TIMEOUT_SECONDS``), which only starts once the
# stream is open; this one covers the wait for the response headers before it.
_DEFAULT_TRANSPORT_TIMEOUT = httpx.Timeout(240.0, connect=10.0)


def get_access_token(provider: str) -> str:
    # Keep model construction independent of credential storage initialization.
    from deerflow.models.subscriptions import get_access_token as resolve_token

    return resolve_token(provider)


def _image_url(block: Any) -> str | None:
    """The URL of an image block, if the Responses API can fetch it.

    Accepts the ``image_url`` block (dict or string form) that view_image and
    OCR emit, LangChain's standard ``image`` block by URL or base64, which the MCP
    layer emits, and the forms another provider's tool result may have stored: the
    Responses ``input_image`` and Anthropic's ``image`` with a ``source``. Only a
    ``data:`` or ``http(s)`` URL counts, as in the content-compatibility
    middleware; anything else stays text.
    """
    if not isinstance(block, dict):
        return None
    if block.get("type") in {"image_url", "input_image"}:
        value = block.get("image_url")
        url = value.get("url") if isinstance(value, dict) else value
    elif block.get("type") == "image":
        source = block["source"] if isinstance(block.get("source"), dict) else {}
        # ``data`` beside ``source_type`` is how LangChain before 1.0 named ``base64``.
        data, mime_type = source.get("data") or block.get("base64") or block.get("data"), source.get("media_type") or block.get("mime_type")
        url = source.get("url") or block.get("url")
        if url is None and isinstance(data, str) and isinstance(mime_type, str):
            url = f"data:{mime_type};base64,{data}"
    else:
        return None
    if not isinstance(url, str):
        return None
    scheme, colon, _ = url.partition(":")
    return url if colon and scheme.lower() in {"data", "http", "https"} else None


class ChatGPTSubscriptionChatModel(CodexChatModel):
    """Public Responses API with the selected account's ChatGPT plan token."""

    retry_max_attempts: int = 1
    allow_reasoning_none: bool = False
    subscription_provider: ClassVar[str] = "chatgpt"

    @property
    def _llm_type(self) -> str:
        return "chatgpt-subscription-responses"

    @property
    def _responses_url(self) -> str:
        return "https://api.openai.com/v1/responses"

    def model_post_init(self, __context: Any) -> None:
        # Do not call CodexChatModel.model_post_init: that loads a CLI token and
        # selects a different, private endpoint. Subscription tokens stay local
        # to the request, including after this model has been serialized.
        self.retry_max_attempts = 1
        BaseChatModel.model_post_init(self, __context)

    @property
    def context_window(self) -> int | None:
        """The plan's window for this model, or ``None`` when its catalog named none.

        The factory puts it in the profile. ``utils.context_budget`` reads this name
        before it looks the model id up in the config, where an API entry for the
        same id has a window several times larger.
        """
        return (self.profile or {}).get("max_input_tokens")

    def _get_ls_params(self, stop: list[str] | None = None, **kwargs: Any) -> LangSmithParams:
        params = super()._get_ls_params(stop=stop, **kwargs)
        if self.context_window:
            # Compaction counts a reply's reported total only when this equals the
            # mark on the reply (_parse_response). Under OpenAI's name a trace would be
            # priced as the paid API, so the model carries the plan's own name.
            params.update(ls_provider="openai", ls_model_name=f"subscription-chatgpt-{self.model}")
        return params

    def _image_parts(self, content: Any) -> list[dict] | None:
        """Responses input parts for content that holds an image, else None.

        Upstream's ``_normalize_content`` flattens every block to text, so an
        image would reach the model as its base64 in the prompt. Content with
        no image keeps that flattening, byte for byte.
        """
        if not isinstance(content, list) or not any(_image_url(block) for block in content):
            return None
        parts = []
        for block in content:
            url = _image_url(block)
            if url is None:
                text = self._normalize_content(block)
                if text:
                    parts.append({"type": "input_text", "text": text})
                continue
            image = block.get("image_url")
            detail = (image if isinstance(image, dict) else block).get("detail")
            # The SDK marks `detail` required, and the preview endpoint is strict.
            parts.append({"type": "input_image", "image_url": url, "detail": detail if detail in {"low", "high", "auto"} else "auto"})
        return parts

    def _convert_messages(self, messages: list[BaseMessage]) -> tuple[str, list[dict]]:
        instructions = []
        input_items = []
        for message in messages:
            if isinstance(message, SystemMessage):
                content = self._normalize_content(message.content)
                if content:
                    instructions.append(content)
                continue
            parts = self._image_parts(message.content) if isinstance(message, HumanMessage | ToolMessage) else None
            if parts is not None and isinstance(message, HumanMessage):
                input_items.append({"role": "user", "content": parts})
                continue
            if isinstance(message, AIMessage):
                # With store=false the caller supplies reasoning items again on
                # tool follow-ups, including opaque encrypted reasoning state.
                for item in message.additional_kwargs.get(_REASONING_ITEMS, []):
                    if isinstance(item, dict) and item.get("type") == "reasoning":
                        input_items.append(deepcopy(item))
            # A tool result with an image goes through empty: the base class checks its
            # call id, and would paste the image as text.
            _, items = super()._convert_messages([message if parts is None else message.model_copy(update={"content": ""})])
            for item in items:
                if item.get("type") == "function_call":
                    item["namespace"] = _TOOL_NAMESPACE
                elif parts is not None and item.get("type") == "function_call_output":
                    # A list of parts is a documented output (OpenAI, Function calling).
                    item["output"] = parts
            input_items.extend(items)
        return "\n\n".join(instructions) or "You are a helpful assistant.", input_items

    def _prepare_request(self, messages: list[BaseMessage], tools: list[dict] | None, tool_choice: str | dict | bool | None) -> tuple[dict, dict]:
        # Both base call paths build their request here (sync `_call_codex_api`
        # and, since upstream #8053, async `_acall_codex_api`), so overriding
        # this one method keeps either path off the private Codex endpoint.
        instructions, input_items = self._convert_messages(messages)
        # Build an allowlisted payload: the subscription preview rejects many
        # ordinary Responses API controls, including output limits/temperature.
        # `tool_choice` is accepted because the base class passes it (upstream
        # #6898) but stays off the wire: it is not on the allowlist, and a
        # named choice has no verified form for namespaced tools.
        payload = {
            "model": self.model,
            "instructions": instructions,
            "input": input_items,
            "store": False,
            "stream": True,
            "include": ["reasoning.encrypted_content"],
        }
        if self.reasoning_effort != "none" or self.allow_reasoning_none:
            payload["reasoning"] = {"effort": self.reasoning_effort}
        if tools:
            payload["tools"] = [{"type": "namespace", "name": _TOOL_NAMESPACE, "description": "DeerFlow tools executed by this application.", "tools": self._convert_tools(tools)}]
        headers = {
            "Authorization": f"Bearer {get_access_token('chatgpt')}",
            "Content-Type": "application/json",
            "Accept": "text/event-stream",
            "User-Agent": USER_AGENT,
        }
        return headers, payload

    async def _acall_codex_api(self, messages: list[BaseMessage], tools: list[dict] | None = None, tool_choice: str | dict | bool | None = None) -> dict:
        # Resolving the token reads (and may refresh) stored credentials, so the
        # request is built off the event loop; the stream itself stays on it so
        # cancellation still closes the owned HTTP stream. No retry: a
        # subscription limit is reported, never retried (retry_max_attempts=1).
        headers, payload = await asyncio.to_thread(self._prepare_request, messages, tools, tool_choice)
        return await self._astream_response(headers, payload)

    def _parse_response(self, response: dict) -> ChatResult:
        for item in response.get("output", []):
            if item.get("type") == "function_call" and item.get("namespace") not in (None, _TOOL_NAMESPACE):
                raise ValueError("ChatGPT returned a tool outside the DeerFlow namespace")
        result = super()._parse_response(response)
        message = result.generations[0].message
        message.response_metadata["model"] = f"subscription-chatgpt-{self.model}"
        if self.context_window:
            # Only with a window. Without one compaction starts at 32,000 tokens, and a
            # reported total, which counts the system prompt and the tools too, would
            # reach that long before the messages do.
            message.response_metadata["model_provider"] = "openai"
        result.llm_output["model_name"] = f"subscription-chatgpt-{self.model}"
        reasoning = [deepcopy(item) for item in response.get("output", []) if item.get("type") == "reasoning"]
        if reasoning:
            message.additional_kwargs[_REASONING_ITEMS] = reasoning
        return result


class _SubscriptionChatOpenAI(GuardedChatOpenAI):
    """Shared OpenAI-compatible subscription transport with request-local auth.

    Built on ``GuardedChatOpenAI`` for the same reasons as every other
    OpenAI-compatible adapter: a stream cut in the middle of a tool call is
    marked (so the half-written call is dropped, not run), an empty choices list
    is a typed error, and each event loop keeps its own connections.
    """

    subscription_provider: ClassVar[str]
    subscription_endpoint: ClassVar[str]
    subscription_responses_api: ClassVar[bool] = False
    # Send a reasoning model's `reasoning_content` back on its assistant
    # messages. Off unless the provider is known to take it back: an endpoint
    # that rejects the field would fail every tool follow-up.
    replay_reasoning_content: ClassVar[bool] = False

    def __init__(self, **kwargs: Any) -> None:
        kwargs.pop("subscription_provider", None)
        kwargs.pop("openai_api_key", None)
        kwargs.pop("openai_api_base", None)
        # The fixed placeholder satisfies SDK construction. Actual auth is added
        # to each request after refresh, never saved on the model or SDK client.
        kwargs.update(api_key="deerflow-managed-subscription", base_url=self.subscription_endpoint, streaming=True, max_retries=0, use_responses_api=self.subscription_responses_api, default_headers={"User-Agent": USER_AGENT})
        if self.subscription_responses_api:
            # Nothing is stored provider-side, so reasoning survives a tool
            # follow-up only as the encrypted items replayed with the history.
            kwargs.update(store=False, include=["reasoning.encrypted_content"])
            kwargs.setdefault("output_version", "responses/v1")
        # These models come from a discovered catalog, so there is no
        # config.yaml entry to carry a timeout. With none, langchain passes
        # ``timeout=None`` to the SDK, which switches off the SDK's own default
        # and waits forever on a proxy that accepted the request and went quiet.
        if kwargs.get("timeout") is None and kwargs.get("request_timeout") is None:
            kwargs.pop("request_timeout", None)
            kwargs["timeout"] = _DEFAULT_TRANSPORT_TIMEOUT
        super().__init__(**kwargs)

    def _check_subscription_use(self) -> None:
        return None

    def _subscription_headers(self, access_token: str) -> dict[str, str]:
        return {"Authorization": f"Bearer {access_token}", "User-Agent": USER_AGENT}

    def _convert_chunk_to_generation_chunk(self, chunk: dict, default_chunk_class: type, base_generation_info: dict | None) -> ChatGenerationChunk | None:
        from deerflow.models.subscriptions import subscription_model_name

        result = super()._convert_chunk_to_generation_chunk(chunk, default_chunk_class, base_generation_info)
        if result is not None and result.generation_info and "model_name" in result.generation_info:
            # Keep subscription usage separate from separately billed API aliases.
            result.generation_info["model_name"] = subscription_model_name(self.subscription_provider, self.model_name)
        # langchain-openai drops this field. Without it a reasoning model shows
        # nothing for its whole thinking phase. Sending it back is a
        # per-provider choice (`replay_reasoning_content`).
        choices = chunk.get("choices") or []
        if result is not None and choices:
            reasoning = (choices[0].get("delta") or {}).get("reasoning_content")
            if reasoning is not None:
                result.message.additional_kwargs["reasoning_content"] = reasoning
        return result

    def _restore_assistant_payload(self, message: dict, original: AIMessage) -> None:
        restore_reasoning_content(message, original)

    def _get_request_payload(self, input_: LanguageModelInput, *, stop: list[str] | None = None, **kwargs: Any) -> dict:
        if not self.replay_reasoning_content:
            return super()._get_request_payload(input_, stop=stop, **kwargs)
        messages = self._convert_input(input_).to_messages()
        payload = super()._get_request_payload(messages, stop=stop, **kwargs)
        restore_assistant_payloads(payload.get("messages", []), messages, self._restore_assistant_payload)
        return payload

    def _stream(self, messages: list[BaseMessage], stop: list[str] | None = None, run_manager: CallbackManagerForLLMRun | None = None, **kwargs: Any) -> Iterator[ChatGenerationChunk]:
        self._check_subscription_use()
        headers = self._subscription_headers(get_access_token(self.subscription_provider))
        kwargs["extra_headers"] = {**(kwargs.get("extra_headers") or {}), **headers}
        yield from super()._stream(messages, stop=stop, run_manager=run_manager, **kwargs)

    async def _astream(self, messages: list[BaseMessage], stop: list[str] | None = None, run_manager: AsyncCallbackManagerForLLMRun | None = None, **kwargs: Any) -> AsyncIterator[ChatGenerationChunk]:
        self._check_subscription_use()
        access_token = await asyncio.to_thread(get_access_token, self.subscription_provider)
        kwargs["extra_headers"] = {**(kwargs.get("extra_headers") or {}), **self._subscription_headers(access_token)}
        async for chunk in super()._astream(messages, stop=stop, run_manager=run_manager, **kwargs):
            yield chunk

    def _generate(self, messages: list[BaseMessage], stop: list[str] | None = None, run_manager: CallbackManagerForLLMRun | None = None, **kwargs: Any) -> ChatResult:
        # Grok requires streaming on the wire even for an ordinary invoke().
        return generate_from_stream(self._stream(messages, stop=stop, run_manager=run_manager, **kwargs))

    async def _agenerate(self, messages: list[BaseMessage], stop: list[str] | None = None, run_manager: AsyncCallbackManagerForLLMRun | None = None, **kwargs: Any) -> ChatResult:
        return await agenerate_from_stream(self._astream(messages, stop=stop, run_manager=run_manager, **kwargs))


class GrokSubscriptionChatModel(_SubscriptionChatOpenAI):
    """Grok CLI's documented subscription-backed OpenAI-compatible proxy."""

    subscription_provider: ClassVar[str] = "grok"
    subscription_endpoint: ClassVar[str] = "https://cli-chat-proxy.grok.com/v1"
    # Display only. Nobody has seen whether the proxy takes the field back: on
    # 2027-01-01 no model of the connected plan used this route, all were on api.x.ai
    # (docs/cad-parity-fixes.md B3).
    replay_reasoning_content: ClassVar[bool] = False

    def _subscription_headers(self, access_token: str) -> dict[str, str]:
        return {**super()._subscription_headers(access_token), "X-XAI-Token-Auth": "xai-grok-cli", "x-grok-model-override": self.model_name}


class GrokResponsesSubscriptionChatModel(GrokResponsesMixin, _SubscriptionChatOpenAI):
    """Grok models xAI serves only through its public Responses API, on the same grant.

    Listed only after the reach probe showed this grant is accepted by
    ``api.x.ai``. The CLI proxy's routing headers do not apply here: the
    public API takes the model from the request body.
    """

    subscription_provider: ClassVar[str] = "grok"
    subscription_endpoint: ClassVar[str] = "https://api.x.ai/v1"
    subscription_responses_api: ClassVar[bool] = True

    def _subscription_chunk(self, chunk: ChatGenerationChunk) -> ChatGenerationChunk:
        from deerflow.models.subscriptions import subscription_model_name

        # The Responses stream bypasses the chat-completions chunk converter,
        # so the usage identity is renamed here: plan usage must never be
        # priced under the same model ID's paid API alias.
        name = subscription_model_name(self.subscription_provider, self.model_name)
        if "model_name" in chunk.message.response_metadata:
            chunk.message.response_metadata["model_name"] = name
        if chunk.generation_info and "model_name" in chunk.generation_info:
            chunk.generation_info["model_name"] = name
        return chunk

    def _stream(self, messages: list[BaseMessage], stop: list[str] | None = None, run_manager: CallbackManagerForLLMRun | None = None, **kwargs: Any) -> Iterator[ChatGenerationChunk]:
        for chunk in super()._stream(messages, stop=stop, run_manager=run_manager, **kwargs):
            yield self._subscription_chunk(chunk)

    async def _astream(self, messages: list[BaseMessage], stop: list[str] | None = None, run_manager: AsyncCallbackManagerForLLMRun | None = None, **kwargs: Any) -> AsyncIterator[ChatGenerationChunk]:
        async for chunk in super()._astream(messages, stop=stop, run_manager=run_manager, **kwargs):
            yield self._subscription_chunk(chunk)


class KimiSubscriptionChatModel(_SubscriptionChatOpenAI):
    """Kimi Code subscription inference with interactive-use admission."""

    subscription_provider: ClassVar[str] = "kimi"
    subscription_endpoint: ClassVar[str] = "https://api.kimi.ai/coding/v1"
    replay_reasoning_content: ClassVar[bool] = True

    def _check_subscription_use(self, config: RunnableConfig | None = None) -> None:
        policy_config = dict(ensure_config(config))
        if config is not None and "context" in config:
            # Runtime context is a DeerFlow extension to RunnableConfig; retain
            # its shape rather than ensure_config moving it under configurable.
            policy_config["context"] = config["context"]
        if not resolve_run_interaction_policy(policy_config).allows_clarification:
            raise ValueError("Kimi Code subscriptions require an interactive user session; choose an API-backed model for unattended runs")

    def invoke(self, input: LanguageModelInput, config: RunnableConfig | None = None, *, stop: list[str] | None = None, **kwargs: Any) -> AIMessage:
        # BaseChatModel consumes explicit config without binding it as child
        # context. Check before it disappears; the stream hooks still check
        # inherited context for calls made directly by graph internals.
        self._check_subscription_use(config)
        return super().invoke(input, config=config, stop=stop, **kwargs)

    async def ainvoke(self, input: LanguageModelInput, config: RunnableConfig | None = None, *, stop: list[str] | None = None, **kwargs: Any) -> AIMessage:
        self._check_subscription_use(config)
        return await super().ainvoke(input, config=config, stop=stop, **kwargs)

    def stream(self, input: LanguageModelInput, config: RunnableConfig | None = None, *, stop: list[str] | None = None, **kwargs: Any) -> Iterator[AIMessageChunk]:
        self._check_subscription_use(config)
        yield from super().stream(input, config=config, stop=stop, **kwargs)

    async def astream(self, input: LanguageModelInput, config: RunnableConfig | None = None, *, stop: list[str] | None = None, **kwargs: Any) -> AsyncIterator[AIMessageChunk]:
        self._check_subscription_use(config)
        async for chunk in super().astream(input, config=config, stop=stop, **kwargs):
            yield chunk

    def _restore_assistant_payload(self, message: dict, original: AIMessage) -> None:
        super()._restore_assistant_payload(message, original)
        if message.get("tool_calls") and message.get("content") is None:
            message["content"] = ""
