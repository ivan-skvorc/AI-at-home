"""Grok on xAI's Responses API, with its encrypted reasoning sent back.

xAI's Chat Completions has no field for a Grok model's encrypted reasoning, so a
history sent there loses it and the model starts its thinking again after every
tool call. The request still answers 200. The Responses API takes the reasoning
items back; with ``store: false`` xAI keeps no copy, so the client must send
them (docs/cad-parity-fixes.md, B4).

LangChain's own Responses settings are not enough, for three reasons:

* The pinned langchain-openai drops the encrypted part of a streamed reasoning
  item, and DeerFlow streams every run (``_complete_responses_stream_reading``).
* It also skips the events that report a failure inside a stream, so half a
  reply passed as a whole one.
* LangChain keeps a Responses reply as OpenAI-only content blocks, which other
  adapters cannot take. Here a reply is plain text and tool calls, as on Chat
  Completions, and the reasoning items wait in ``additional_kwargs``, which only
  Grok reads.
"""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator, Iterator
from functools import wraps
from typing import Any, ClassVar

import openai
from langchain_core.language_models import LanguageModelInput
from langchain_core.messages import AIMessage, BaseMessage
from langchain_core.outputs import ChatGenerationChunk, ChatResult
from langchain_openai.chat_models import base as langchain_openai_base

from deerflow.models.foreign_content import reply_text
from deerflow.models.openai_response import GuardedChatOpenAI

logger = logging.getLogger(__name__)

REASONING_ITEMS_KEY = "deerflow_grok_reasoning"

# How xAI turns down what a request holds: an invalid argument, or a field of the wrong shape.
_REFUSED = (openai.BadRequestError, openai.UnprocessableEntityError)


def _raise_stream_failure(event: Any) -> None:
    """Raise the failure that a Responses stream names, as the SDK raises one inside a Chat Completions stream.

    langchain-openai 1.2.1 skips both events, so half a reply passed as a whole
    one and nothing asked again. ``type`` repeats the code because the error
    middleware reads there whether a retry can help.
    """
    if event.type not in {"response.failed", "error"}:
        return
    failure = event.to_dict(warnings=False)
    if event.type == "response.failed":
        failure = (failure.get("response") or {}).get("error") or {}
    code, message = failure.get("code"), failure.get("message")
    raise openai.APIError(message or "The model's reply failed before it was complete", request=None, body={"code": code, "type": code, "message": message})  # type: ignore[arg-type]


def _complete_responses_stream_reading() -> None:
    """Let langchain-openai read a streamed reasoning item when it is complete, and a stream's failure.

    langchain-openai 1.2.1 reads the item from ``response.output_item.added``
    and ignores ``response.output_item.done``. xAI sends ``encrypted_content``
    only with ``done``, and OpenAI's is final only there, so the history got an
    item without it. It also skips the events that report a failed reply
    (``_raise_stream_failure``). Newer releases read all of them; the wrapper
    then changes nothing, and it can go once the pinned release does.

    The function is shared by every ``ChatOpenAI`` in the process. Only a request
    that asks for encrypted reasoning gets any; a failed stream is an error for
    every model on the Responses API.
    """
    convert = getattr(langchain_openai_base, "_convert_responses_chunk_to_generation_chunk", None)
    if convert is None:
        logger.warning("langchain-openai has no Responses stream converter to extend; streamed Grok reasoning may not be sent back")
        return

    @wraps(convert)
    def convert_completely(event: Any, *args: Any, **kwargs: Any) -> Any:
        item = getattr(event, "item", None)
        if getattr(item, "type", None) != "reasoning":
            result = convert(event, *args, **kwargs)
            _raise_stream_failure(event)
            return result
        if event.type == "response.output_item.added":
            # Merging the chunks joins strings, so only `done` may set these two.
            event = event.model_copy(update={"item": item.model_copy(update={"encrypted_content": None, "status": None})})
            return convert(event, *args, **kwargs)
        result = convert(event, *args, **kwargs)
        if event.type != "response.output_item.done" or result[-1] is not None or not item.encrypted_content:
            return result
        # The summary has already been streamed in its own events.
        finished = event.model_copy(update={"type": "response.output_item.added", "item": item.model_copy(update={"summary": []})})
        return convert(finished, *args, **kwargs)

    langchain_openai_base._convert_responses_chunk_to_generation_chunk = convert_completely


_complete_responses_stream_reading()


def _as_plain_reply(message: BaseMessage) -> None:
    """Move the reasoning items out of the content and leave the text. ``tool_calls`` already hold the calls."""
    # Only a stream's first chunk has xAI's id. LangChain gives the run's id to a chunk
    # without one, so without this one reply would reach the page as two messages.
    message.id = None
    if not isinstance(message.content, list):
        return
    blocks = [block for block in message.content if isinstance(block, dict)]
    if reasoning := [block for block in blocks if block.get("type") == "reasoning"]:
        message.additional_kwargs[REASONING_ITEMS_KEY] = reasoning
    refusal = "".join(block.get("refusal") or "" for block in blocks if block.get("type") == "refusal")
    if refusal:
        message.additional_kwargs["refusal"] = refusal
    message.content = str(message.text) + refusal


def _reasoning_to_send(message: BaseMessage) -> list[dict]:
    """The message's reasoning items that hold ``encrypted_content``.

    One without it (a stream that broke off) is worth nothing to a server that
    stored nothing.
    """
    items = message.additional_kwargs.get(REASONING_ITEMS_KEY)
    return [item for item in items if isinstance(item, dict) and item.get("encrypted_content")] if isinstance(items, list) else []


def _as_grok_history(message: BaseMessage) -> BaseMessage:
    """An assistant message as Grok takes it: its reasoning items, then its text, then its calls.

    Content blocks and item ids of another provider's Responses API are left out.
    """
    if not isinstance(message, AIMessage):
        return message
    content = _reasoning_to_send(message)
    if text := reply_text(message.content):
        content.append({"type": "text", "text": text})
    return AIMessage(content=content, tool_calls=message.tool_calls, invalid_tool_calls=message.invalid_tool_calls)


# docs.grok.com/developers/model-capabilities/images/understanding (read 2027-01-01) names these and ICO.
_IMAGE_TYPES = ("data:image/jpeg", "data:image/jpg", "data:image/png", "data:image/webp", "data:image/x-icon", "data:image/vnd.microsoft.icon")


def _without_unreadable_images(item: dict) -> dict:
    """The input item with a note in place of each inline image whose type xAI does not take.

    A picture stays in the thread, so one refused GIF, which ``view_image`` and
    an upload both allow, would fail every later turn.
    """
    field = "output" if item.get("type") == "function_call_output" else "content"
    parts = item.get(field)
    if not isinstance(parts, list):
        return item

    def readable(part: Any) -> bool:
        url = part.get("image_url") if isinstance(part, dict) and part.get("type") == "input_image" else None
        return not isinstance(url, str) or not url.lower().startswith("data:") or url.lower().startswith(_IMAGE_TYPES)

    if all(readable(part) for part in parts):
        return item
    note = {"type": "input_text", "text": "[Image omitted: xAI reads JPEG, PNG, WebP and ICO. Convert it to PNG to look at it.]"}
    return {**item, field: [part if readable(part) else note for part in parts]}


class GrokResponsesMixin:
    """Keeps Grok's encrypted reasoning with the thread and sends it back.

    For a ``GuardedChatOpenAI`` subclass on the Responses API with
    ``store: false`` and ``include: [reasoning.encrypted_content]``.
    """

    # Off only where a refusal is the answer being looked for (scripts/cad_endpoint_checks.py).
    retry_without_refused_reasoning: ClassVar[bool] = True

    def _without_reasoning(self, messages: list[BaseMessage], error: openai.APIStatusError) -> list[BaseMessage]:
        """The history to try again with after xAI refused one that holds reasoning; else the error is raised again.

        The items stay in the thread, so without this every later turn would
        fail. xAI documents one wording for a refused item and may use others,
        so any refusal gets the second request, which is what Chat Completions
        would have got. If the reasoning was not the cause, xAI refuses that one
        too and the caller sees its answer.
        """
        if not self.retry_without_refused_reasoning or not any(_reasoning_to_send(message) for message in messages):
            raise error
        logger.warning("xAI refused a request with encrypted reasoning in its history (HTTP %s); sending it again without the reasoning", error.status_code)
        return [message.model_copy(update={"additional_kwargs": {key: value for key, value in message.additional_kwargs.items() if key != REASONING_ITEMS_KEY}}) for message in messages]

    def _get_request_payload(self, input_: LanguageModelInput, *, stop: list[str] | None = None, **kwargs: Any) -> dict:
        messages = [_as_grok_history(message) for message in self._convert_input(input_).to_messages()]
        payload = super()._get_request_payload(messages, stop=stop, **kwargs)
        # LangChain writes `"id": null` on a text that came without an id.
        items = ({key: value for key, value in item.items() if key != "id" or value is not None} for item in payload["input"])
        payload["input"] = [_without_unreadable_images(item) for item in items]
        return payload

    # A refusal comes before the first chunk, so the second request repeats no output.

    def _stream(self, messages: list[BaseMessage], *args: Any, **kwargs: Any) -> Iterator[ChatGenerationChunk]:
        try:
            for chunk in super()._stream(messages, *args, **kwargs):
                _as_plain_reply(chunk.message)
                yield chunk
        except _REFUSED as error:
            for chunk in super()._stream(self._without_reasoning(messages, error), *args, **kwargs):
                _as_plain_reply(chunk.message)
                yield chunk

    async def _astream(self, messages: list[BaseMessage], *args: Any, **kwargs: Any) -> AsyncIterator[ChatGenerationChunk]:
        try:
            async for chunk in super()._astream(messages, *args, **kwargs):
                _as_plain_reply(chunk.message)
                yield chunk
        except _REFUSED as error:
            async for chunk in super()._astream(self._without_reasoning(messages, error), *args, **kwargs):
                _as_plain_reply(chunk.message)
                yield chunk

    def _generate(self, messages: list[BaseMessage], *args: Any, **kwargs: Any) -> ChatResult:
        try:
            result = super()._generate(messages, *args, **kwargs)
        except _REFUSED as error:
            result = super()._generate(self._without_reasoning(messages, error), *args, **kwargs)
        _as_plain_reply(result.generations[0].message)
        return result

    async def _agenerate(self, messages: list[BaseMessage], *args: Any, **kwargs: Any) -> ChatResult:
        try:
            result = await super()._agenerate(messages, *args, **kwargs)
        except _REFUSED as error:
            result = await super()._agenerate(self._without_reasoning(messages, error), *args, **kwargs)
        _as_plain_reply(result.generations[0].message)
        return result


class PatchedChatGrok(GrokResponsesMixin, GuardedChatOpenAI):
    """A Grok model on an xAI API key. The entry needs only ``base_url: https://api.x.ai/v1``."""

    use_responses_api: bool | None = True
    output_version: str | None = "responses/v1"
    store: bool | None = False
    include: list[str] | None = ["reasoning.encrypted_content"]
