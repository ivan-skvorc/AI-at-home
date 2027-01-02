"""History that the called model cannot read, in a form that it can: another provider's blocks, and images.

A thread keeps each reply as its provider wrote it: Claude's thinking with its
signature, the reasoning and function calls of OpenAI's Responses API, Gemini's
thoughts. Only that provider takes such blocks back. After a model switch
``ChatOllama`` and Gemini raise on them, Anthropic rejects a thought it did not
sign, Codex sends them as text, and the thread fails on every later turn.

:func:`without_foreign_blocks` turns a foreign reply into its text and its tool
calls on a copy. The stored reply keeps its blocks, so switching back restores
them, and a model gets its own replies back unchanged.

A reply is foreign by the provider mark that LangChain writes on it. The target
decides which marks are its own; an adapter that is not listed here gets the
history as it is.

:func:`without_images` puts a note where a model that reads text only would be
sent an image, which its API rejects.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from typing import Any

from langchain_anthropic import ChatAnthropic
from langchain_core.messages import AIMessage, ToolMessage
from langchain_openai.chat_models.base import BaseChatOpenAI

from deerflow.utils.messages import message_to_text

_ANTHROPIC = "anthropic"
_GEMINI = "google_genai"
# Not a LangChain mark: it marks Responses and Chat Completions replies alike as "openai".
_RESPONSES = "openai-responses"

# By `_llm_type`, because langchain-ollama is optional. The two ChatGPT clients
# keep their replies as plain text, so every block in a list is foreign to them.
_OWN_SOURCES_BY_LLM_TYPE: dict[str, frozenset[str]] = {
    "chat-ollama": frozenset({"ollama"}),
    "chat-google-generative-ai": frozenset({_GEMINI}),
    "codex-responses": frozenset(),
    "chatgpt-subscription-responses": frozenset(),
}

_NO_TEXT = "[This reply had no text.]"

# Image block types: standard, Chat Completions and Responses API.
IMAGE_BLOCK_TYPES = frozenset({"image", "image_url", "input_image"})
IMAGE_OMITTED_TEXT = "[Image omitted: the selected model does not support image inputs]"


def _own_sources(model: Any, *, responses_api: bool) -> frozenset[str] | None:
    """The sources whose content blocks *model* takes back, or ``None`` for an unknown adapter."""
    if isinstance(model, ChatAnthropic):
        return frozenset({_ANTHROPIC})
    if isinstance(model, BaseChatOpenAI):
        return frozenset({_RESPONSES}) if responses_api else frozenset({"openai", "deepseek"})
    return _OWN_SOURCES_BY_LLM_TYPE.get(getattr(model, "_llm_type", None))


def _source(message: AIMessage) -> str | None:
    """Which adapter wrote the list content of *message*, or ``None`` when nothing tells."""
    blocks = [block for block in message.content if isinstance(block, Mapping)]
    types = {kind for block in blocks if isinstance(kind := block.get("type"), str)}
    provider = message.response_metadata.get("model_provider")
    if provider in (None, "openai") and (message.response_metadata.get("object") == "response" or types & {"reasoning", "function_call"}):
        return _RESPONSES
    if provider is not None:
        return provider
    # LangChain before 1.0 wrote no mark. Then only Claude signed its thinking.
    if types & {"executable_code", "code_execution_result"} or any(block.get("type") == "thinking" and not block.get("signature") for block in blocks):
        return _GEMINI
    if types & {"thinking", "redacted_thinking", "tool_use", "server_tool_use"}:
        return _ANTHROPIC
    return None


def reply_text(content: Any) -> str:
    """The text in a reply's *content*, also when the model wrote it as a refusal."""
    if isinstance(content, list):
        content = [block.get("refusal") if isinstance(block, Mapping) and block.get("type") == "refusal" else block for block in content]
    return message_to_text({"content": content})


def _as_text(message: AIMessage) -> AIMessage:
    """*message* with its text as a plain string; its calls are in ``tool_calls`` already."""
    text = reply_text(message.content)
    if not text.strip():
        # Providers reject a reply that has neither text nor a call.
        text = "" if message.tool_calls or message.invalid_tool_calls else _NO_TEXT
    # `output_version` makes an adapter read the content as a list of blocks.
    metadata = {key: value for key, value in message.response_metadata.items() if key != "output_version"}
    return message.model_copy(update={"content": text, "response_metadata": metadata})


def _for_anthropic(message: AIMessage, answered: set[str]) -> AIMessage:
    """A foreign text reply without the two things that Anthropic rejects.

    Blank text: some models write a line break before a call. And a result
    without its call: a call with malformed arguments has a placeholder result,
    but ``ChatAnthropic`` sends only the calls in ``tool_calls``.
    """
    update: dict[str, Any] = {}
    if message.content and not message.content.strip():
        update["content"] = ""
    if repaired := [{"type": "tool_call", "id": call["id"], "name": call["name"], "args": {}} for call in message.invalid_tool_calls if call.get("name") and call.get("id") in answered]:
        update.update(tool_calls=[*message.tool_calls, *repaired], invalid_tool_calls=[])
    return message.model_copy(update=update) if update else message


def without_foreign_blocks(messages: Sequence[Any], model: Any, *, responses_api: bool) -> list[Any] | None:
    """Rewrite the replies in *messages* that *model* cannot take back, or ``None`` when there are none.

    ``responses_api`` says whether an OpenAI adapter sends this call to the
    Responses API. The input is never changed.
    """
    own = _own_sources(model, responses_api=responses_api)
    if own is None:
        return None
    answered = {message.tool_call_id for message in messages if isinstance(message, ToolMessage)}
    updated: list[Any] = []
    for message in messages:
        if isinstance(message, AIMessage):
            if isinstance(message.content, list) and (source := _source(message)) is not None and source not in own:
                message = _as_text(message)
            if isinstance(message.content, str) and isinstance(model, ChatAnthropic) and message.response_metadata.get("model_provider") != _ANTHROPIC:
                message = _for_anthropic(message, answered)
        updated.append(message)
    return updated if any(new is not old for new, old in zip(updated, messages, strict=True)) else None


def without_images(messages: Sequence[Any]) -> list[Any] | None:
    """Put a note in place of each image in *messages*, or ``None`` when there are none. The input is never changed."""

    def is_image(block: Any) -> bool:
        return isinstance(block, Mapping) and block.get("type") in IMAGE_BLOCK_TYPES

    updated: list[Any] = []
    for message in messages:
        if isinstance(message.content, list) and any(is_image(block) for block in message.content):
            message = message.model_copy(update={"content": [{"type": "text", "text": IMAGE_OMITTED_TEXT} if is_image(block) else block for block in message.content]})
        updated.append(message)
    return updated if any(new is not old for new, old in zip(updated, messages, strict=True)) else None
