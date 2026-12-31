"""An xAI Responses API reply as its server sends it, for a fake HTTP transport.

The event shapes follow streams recorded from api.x.ai (vercel/ai,
``packages/xai/src/responses/__fixtures__``): a reasoning item is announced
without ``encrypted_content``, which comes only with ``response.output_item.done``.
"""

from __future__ import annotations

import json
from typing import Any

import httpx

RESPONSE_ID = "0b824fe9-3250-2588-0bbf-0810402fc822"
REASONING = {"id": f"rs_{RESPONSE_ID}", "type": "reasoning", "status": "completed", "summary": [{"type": "summary_text", "text": "Look it up."}], "encrypted_content": "sealed-reasoning=="}
CALL = {"id": f"fc_{RESPONSE_ID}_0", "type": "function_call", "status": "completed", "call_id": "call-one", "name": "lookup", "arguments": "{}"}


def message(text: str) -> dict[str, Any]:
    return {"id": f"msg_{RESPONSE_ID}", "type": "message", "role": "assistant", "status": "completed", "content": [{"type": "output_text", "text": text, "logprobs": [], "annotations": []}]}


def _item_events(index: int, item: dict[str, Any], early_reasoning: str | None) -> list[dict[str, Any]]:
    at = {"output_index": index, "item_id": item["id"]}
    started = {**item, "status": "in_progress"}
    if item["type"] == "reasoning":
        del started["encrypted_content"]
        started["summary"] = []
        if early_reasoning:
            started["encrypted_content"] = early_reasoning
        text = item["summary"][0]["text"] if item["summary"] else ""
        deltas = [{"type": "response.reasoning_summary_text.delta", "summary_index": 0, "delta": part, **at} for part in (text[:4], text[4:]) if part]
    elif item["type"] == "function_call":
        started["arguments"] = ""
        deltas = [{"type": "response.function_call_arguments.delta", "delta": item["arguments"], **at}]
    else:
        started["content"] = []
        part = item["content"][0]
        told = {"type": "response.refusal.done", "refusal": part["refusal"]} if part["type"] == "refusal" else {"type": "response.output_text.delta", "delta": part["text"], "logprobs": []}
        deltas = [{**told, "content_index": 0, **at}]
    return [{"type": "response.output_item.added", "output_index": index, "item": started}, *deltas, {"type": "response.output_item.done", "output_index": index, "item": item}]


def stream_events(model: str, *output: dict[str, Any], early_reasoning: str | None = None) -> list[dict[str, Any]]:
    """The whole stream of one reply; the last event holds the finished response.

    ``early_reasoning`` puts an unfinished ``encrypted_content`` in the item's
    first event, as OpenAI does.
    """
    response = {"id": RESPONSE_ID, "object": "response", "created_at": 1, "model": model, "status": "in_progress", "parallel_tool_calls": True, "tool_choice": "auto", "tools": [], "output": []}
    usage = {"input_tokens": 5, "output_tokens": 3, "total_tokens": 8, "input_tokens_details": {"cached_tokens": 0}, "output_tokens_details": {"reasoning_tokens": 1}}
    items = [event for index, item in enumerate(output) for event in _item_events(index, item, early_reasoning)]
    events = [{"type": "response.created", "response": response}, *items, {"type": "response.completed", "response": {**response, "status": "completed", "output": list(output), "usage": usage}}]
    return [{**event, "sequence_number": number} for number, event in enumerate(events)]


def reply(request_body: dict[str, Any], *output: dict[str, Any], early_reasoning: str | None = None) -> httpx.Response:
    """Answer one request with these output items, streamed if it asked for a stream."""
    events = stream_events(request_body["model"], *output, early_reasoning=early_reasoning)
    if not request_body.get("stream"):
        return httpx.Response(200, json=events[-1]["response"])
    return event_stream(events)


def event_stream(events: list[dict[str, Any]]) -> httpx.Response:
    data = "".join(f"event: {event['type']}\ndata: {json.dumps(event)}\n\n" for event in events)
    return httpx.Response(200, headers={"content-type": "text/event-stream"}, content=data.encode())
