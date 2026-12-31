"""The preserved-thinking guard keeps Claude thinking blocks valid across prefix edits.

The tests of a conversation drive the public model calls through an offline HTTP
transport and read the request bodies DeerFlow sends, because the guard's whole
job is what reaches Anthropic. What counts as the same prefix is checked on
``guard_payload``.
"""

import json

import httpx
import pytest
from langchain.agents import create_agent
from langchain_anthropic import ChatAnthropic
from langchain_core.messages import HumanMessage, SystemMessage, ToolMessage
from langchain_core.tools import tool
from langgraph.checkpoint.memory import InMemorySaver

from deerflow.agents.middlewares.artifact_capture_middleware import ArtifactCaptureMiddleware
from deerflow.agents.middlewares.durable_context_middleware import DurableContextMiddleware
from deerflow.agents.thread_state import ThreadState
from deerflow.models.claude_provider import ClaudeChatModel, PreservedThinkingChatAnthropic
from deerflow.models.preserved_thinking import BINDING_BETA, RECORD_KEY, guard_payload, has_preserved_thinking

THINKING = {"type": "adaptive", "display": "summarized"}
BOUND_ERROR = 'messages.1.content.0: Invalid `signature` in `thinking` block. The block is bound to a different conversation. Remove the block, or set `thinking.block_binding.prefix_mismatch_behavior` to "drop_block".'


def _answer(signature: str, tool_id: str) -> dict:
    return {
        "id": f"msg_{signature}",
        "type": "message",
        "role": "assistant",
        "model": "claude-fable-5-2",
        "content": [
            {"type": "thinking", "thinking": f"plan {signature}", "signature": signature},
            {"type": "tool_use", "id": tool_id, "name": "lookup", "input": {}},
        ],
        "stop_reason": "tool_use",
        "stop_sequence": None,
        "usage": {"input_tokens": 1, "output_tokens": 1},
    }


class _Anthropic:
    """An offline Anthropic endpoint that records every request."""

    def __init__(self, *responses: httpx.Response):
        self.responses = list(responses)
        self.bodies: list[dict] = []
        self.betas: list[str | None] = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.bodies.append(json.loads(request.content))
        self.betas.append(request.headers.get("anthropic-beta"))
        return self.responses.pop(0)


@pytest.fixture(params=[PreservedThinkingChatAnthropic, ClaudeChatModel], ids=["plain", "prompt-caching"])
def provider(request) -> type[ChatAnthropic]:
    """Both guarded clients. ``ClaudeChatModel`` adds cache markers on an API key, its default."""
    return request.param


def _model(endpoint: _Anthropic, model: str = "claude-fable-5-2", provider: type[ChatAnthropic] = PreservedThinkingChatAnthropic) -> ChatAnthropic:
    chat = provider(model=model, anthropic_api_key="sk-ant-fake", max_tokens=2048, thinking=dict(THINKING))
    chat.__dict__["_client"] = chat._client.with_options(http_client=httpx.Client(transport=httpx.MockTransport(endpoint)), max_retries=0)
    return chat


def _ok(signature: str, tool_id: str) -> httpx.Response:
    return httpx.Response(200, json=_answer(signature, tool_id))


def _turn(context: str) -> list:
    # The second human message stands in for the durable-context message
    # DeerFlow inserts near the front and rewrites mid-run.
    return [SystemMessage("You are DeerFlow."), HumanMessage(context), HumanMessage("Look it up.")]


def _sent_thinking(body: dict) -> list[str]:
    return [block["signature"] for message in body["messages"] if message["role"] == "assistant" for block in message["content"] if block["type"] == "thinking"]


def test_an_unchanged_prefix_sends_the_thinking_back(provider):
    endpoint = _Anthropic(_ok("sig1", "toolu_1"), _ok("sig2", "toolu_2"))
    model = _model(endpoint, provider=provider)

    first = model.invoke(_turn("context v1"))
    assert first.response_metadata[RECORD_KEY]["previous"] is None
    model.invoke([*_turn("context v1"), first, ToolMessage("42", tool_call_id="toolu_1")])

    assert _sent_thinking(endpoint.bodies[1]) == ["sig1"]


def test_a_changed_earlier_message_leaves_the_thinking_after_it_out(provider):
    endpoint = _Anthropic(_ok("sig1", "toolu_1"), _ok("sig2", "toolu_2"))
    model = _model(endpoint, provider=provider)

    first = model.invoke(_turn("context v1"))
    model.invoke([*_turn("context v2"), first, ToolMessage("42", tool_call_id="toolu_1")])

    sent = endpoint.bodies[1]["messages"][1]
    assert _sent_thinking(endpoint.bodies[1]) == []
    assert [block["type"] for block in sent["content"]] == ["tool_use"]
    # The thread's own message keeps its thinking: only the request is trimmed.
    assert first.content[0]["type"] == "thinking"


def test_the_newest_valid_run_is_kept_after_a_change(provider):
    endpoint = _Anthropic(_ok("sig1", "toolu_1"), _ok("sig2", "toolu_2"), _ok("sig3", "toolu_3"))
    model = _model(endpoint, provider=provider)

    first = model.invoke(_turn("context v1"))
    history = [first, ToolMessage("42", tool_call_id="toolu_1")]
    second = model.invoke([*_turn("context v2"), *history])
    model.invoke([*_turn("context v2"), *history, second, ToolMessage("43", tool_call_id="toolu_2")])

    # sig1 is still bound to "context v1"; sig2 was produced without it and stays valid.
    assert _sent_thinking(endpoint.bodies[2]) == ["sig2"]


def _as_blocks(content: str | list) -> list[dict]:
    """The blocks a content stands for, without cache markers. A string is one text block."""
    blocks = [{"type": "text", "text": content}] if isinstance(content, str) else content
    return [{key: value for key, value in block.items() if key != "cache_control"} for block in blocks]


def test_a_tool_loop_keeps_the_thinking_of_every_step(provider):
    """Prompt caching gives the newest messages a block list and leaves older ones a string.

    The first message is therefore a list in the first two requests and a
    string in the third. The guard read that as a changed prefix, and left out
    the thinking of every step before it.
    """
    endpoint = _Anthropic(*(_ok(f"sig{step}", f"toolu_{step}") for step in range(1, 6)))
    model = _model(endpoint, provider=provider).bind_tools([{"name": "lookup", "description": "Look it up.", "input_schema": {"type": "object", "properties": {}}}])

    history = [SystemMessage("You are DeerFlow."), HumanMessage("Look it up.")]
    for step in range(1, 6):
        history += [model.invoke(history), ToolMessage(f"result {step}", tool_call_id=f"toolu_{step}")]
        if step == 2:
            # What the user sends mid-run joins the tool results.
            history.append(HumanMessage("Check the price too."))

    assert [_sent_thinking(body) for body in endpoint.bodies] == [[f"sig{step}" for step in range(1, sent + 1)] for sent in range(5)]
    # Anthropic reads its cache, and accepts the thinking, only when a request
    # starts with the request before it.
    for earlier, later in zip(endpoint.bodies, endpoint.bodies[1:]):
        assert _as_blocks(later["system"]) == _as_blocks(earlier["system"])
        assert _as_blocks(later["tools"]) == _as_blocks(earlier["tools"])
        shared = later["messages"][: len(earlier["messages"])]
        assert [(message["role"], _as_blocks(message["content"])) for message in shared] == [(message["role"], _as_blocks(message["content"])) for message in earlier["messages"]]


def _text(text: str, **extra) -> dict:
    return {"type": "text", "text": text, **extra}


def _prefix(system: str | list, *messages: dict) -> str:
    return guard_payload({"model": "claude-fable-5-2", "system": system, "messages": list(messages)}, {})["prefix"]


def test_a_string_and_its_one_text_block_are_the_same_prefix():
    marker = {"cache_control": {"type": "ephemeral"}}

    as_strings = _prefix("rules", {"role": "user", "content": "ask"}, {"role": "assistant", "content": "answer"})
    as_blocks = _prefix([_text("rules", **marker)], {"role": "user", "content": [_text("ask", **marker)]}, {"role": "assistant", "content": [_text("answer")]})

    assert as_strings == as_blocks


@pytest.mark.parametrize(
    ("before", "after"),
    [
        ("ask", [_text("ask again")]),
        ("ask", [_text("ask"), _text("again")]),
        ("ask again", [_text("ask "), _text("again")]),
        ([_text("ask"), _text("again")], [_text("again"), _text("ask")]),
        ("ask", [_text("ask", citations=[{"type": "char_location", "cited_text": "ask"}])]),
        ("ask", [{"type": "document", "text": "ask"}]),
        # The API reads these two as different arguments: only a content has a string form.
        ([{"type": "tool_use", "id": "toolu_1", "name": "lookup", "input": {"q": "ask"}}], [{"type": "tool_use", "id": "toolu_1", "name": "lookup", "input": {"q": [_text("ask")]}}]),
    ],
    ids=["changed text", "added block", "split text", "other order", "citations", "other block type", "tool arguments"],
)
def test_every_other_difference_is_a_changed_prefix(before, after):
    assert _prefix("rules", {"role": "user", "content": before}) != _prefix("rules", {"role": "user", "content": after})
    if all(block["type"] == "text" for block in after):
        assert _prefix(before, {"role": "user", "content": "ask"}) != _prefix(after, {"role": "user", "content": "ask"})


def test_a_render_that_prints_its_path_keeps_the_earlier_thinking():
    """Through the durable-context and artifact-capture middlewares (roadmap item 79, B1).

    Each render prints its output path. The artifact registry used to list
    that path in the durable message at the front of the request, so every
    render changed the prefix and the guard left out all earlier thinking.
    """
    versions = iter(("v1", "v2"))

    @tool("lookup")
    def render() -> str:
        """Render the next version."""
        return f"rendered -> /mnt/user-data/outputs/{next(versions)}/x.png"

    final = {**_answer("sig3", "unused"), "content": [{"type": "text", "text": "done"}], "stop_reason": "end_turn"}
    endpoint = _Anthropic(_ok("sig1", "toolu_1"), _ok("sig2", "toolu_2"), httpx.Response(200, json=final))
    agent = create_agent(model=_model(endpoint), tools=[render], middleware=[DurableContextMiddleware(), ArtifactCaptureMiddleware()], state_schema=ThreadState, checkpointer=InMemorySaver())

    result = agent.invoke({"messages": [HumanMessage("Render it twice.")]}, {"configurable": {"thread_id": "renders"}}, context={"thread_id": "renders"})

    assert len(endpoint.bodies) == 3
    assert [entry["real_ref"] for entry in result["tool_artifacts"]] == ["/mnt/user-data/outputs/v1/x.png", "/mnt/user-data/outputs/v2/x.png"]
    assert _sent_thinking(endpoint.bodies[1]) == ["sig1"]
    assert _sent_thinking(endpoint.bodies[2]) == ["sig1", "sig2"]


def test_a_look_keeps_its_picture_and_the_thinking_after_it(tmp_path, monkeypatch):
    """Through ViewImageMiddleware as a large-window lead agent builds it (roadmap item 79, B2).

    The picture a view_image call loaded used to ride one request: the next
    request lacked it, so the answer that had seen it no longer matched its
    prefix and the guard left its thinking out.
    """
    from io import BytesIO

    from PIL import Image

    from deerflow.agents.middlewares.view_image_middleware import ViewImageMiddleware
    from deerflow.config.paths import Paths
    from deerflow.tools.builtins.view_image_tool import view_image_tool

    paths = Paths(tmp_path)
    monkeypatch.setattr("deerflow.config.paths.get_paths", lambda: paths)
    monkeypatch.setattr("deerflow.storage.get_blob_store_if_enabled", lambda: None)
    outputs = paths.sandbox_outputs_dir("thread-test", user_id="user-test")
    outputs.mkdir(parents=True)
    picture = BytesIO()
    Image.new("RGB", (2, 2), (40, 80, 160)).save(picture, format="PNG")
    (outputs / "v1.png").write_bytes(picture.getvalue())

    @tool("lookup")
    def edit() -> str:
        """Edit the part."""
        return "edited"

    look = {
        **_answer("sig1", "toolu_1"),
        "content": [{"type": "thinking", "thinking": "plan sig1", "signature": "sig1"}, {"type": "tool_use", "id": "toolu_1", "name": "view_image", "input": {"image_path": "/mnt/user-data/outputs/v1.png"}}],
    }
    final = {**_answer("sig3", "unused"), "content": [{"type": "text", "text": "done"}], "stop_reason": "end_turn"}
    endpoint = _Anthropic(httpx.Response(200, json=look), _ok("sig2", "toolu_2"), httpx.Response(200, json=final))
    agent = create_agent(model=_model(endpoint), tools=[view_image_tool, edit], middleware=[ViewImageMiddleware(retain_viewed_images=True)], state_schema=ThreadState, checkpointer=InMemorySaver())

    agent.invoke(
        {"messages": [HumanMessage("Look at it, then fix it.")], "thread_data": {"outputs_path": str(outputs)}},
        {"configurable": {"thread_id": "thread-test"}},
        context={"user_id": "user-test", "thread_id": "thread-test"},
    )

    assert len(endpoint.bodies) == 3
    # The look's results and its picture are one user turn, the same on both later requests.
    looked = endpoint.bodies[1]["messages"][2]
    assert [block["type"] for block in looked["content"]][0] == "tool_result" and "image" in [block["type"] for block in looked["content"]]
    assert endpoint.bodies[2]["messages"][2] == looked
    assert _sent_thinking(endpoint.bodies[1]) == ["sig1"]
    assert _sent_thinking(endpoint.bodies[2]) == ["sig1", "sig2"]


def test_a_model_without_preserved_thinking_is_left_alone():
    endpoint = _Anthropic(_ok("sig1", "toolu_1"), _ok("sig2", "toolu_2"))
    model = _model(endpoint, model="claude-opus-5")

    first = model.invoke(_turn("context v1"))
    model.invoke([*_turn("context v2"), first, ToolMessage("42", tool_call_id="toolu_1")])

    assert _sent_thinking(endpoint.bodies[1]) == ["sig1"]


@pytest.mark.parametrize(
    ("model", "expected"),
    [
        ("claude-fable-5-2", True),
        ("claude-fable-5-1", True),
        ("claude-opus-5-6", True),
        ("claude-opus-5-5", True),
        ("claude-sonnet-5-6", True),
        ("claude-haiku-5-5-20261007", True),
        ("claude-opus-5", False),
        ("claude-sonnet-5", False),
        ("claude-fable-5", False),
    ],
)
def test_which_models_are_guarded(model, expected):
    assert has_preserved_thinking(model) is expected


@pytest.mark.asyncio
async def test_a_streamed_answer_carries_one_intact_record():
    events = [
        {"type": "message_start", "message": {**_answer("sig1", "toolu_1"), "content": [], "stop_reason": None}},
        {"type": "content_block_start", "index": 0, "content_block": {"type": "thinking", "thinking": "", "signature": ""}},
        {"type": "content_block_delta", "index": 0, "delta": {"type": "thinking_delta", "thinking": "plan"}},
        {"type": "content_block_delta", "index": 0, "delta": {"type": "signature_delta", "signature": "sig1"}},
        {"type": "content_block_stop", "index": 0},
        {"type": "content_block_start", "index": 1, "content_block": {"type": "text", "text": ""}},
        {"type": "content_block_delta", "index": 1, "delta": {"type": "text_delta", "text": "done"}},
        {"type": "content_block_stop", "index": 1},
        {"type": "message_delta", "delta": {"stop_reason": "end_turn", "stop_sequence": None}, "usage": {"output_tokens": 2}},
        {"type": "message_stop"},
    ]
    body = "".join(f"event: {event['type']}\ndata: {json.dumps(event)}\n\n" for event in events)
    model = PreservedThinkingChatAnthropic(model="claude-fable-5-2", anthropic_api_key="sk-ant-fake", max_tokens=2048, thinking=dict(THINKING))
    transport = httpx.MockTransport(lambda request: httpx.Response(200, headers={"content-type": "text/event-stream"}, content=body.encode()))
    model.__dict__["_async_client"] = model._async_client.with_options(http_client=httpx.AsyncClient(transport=transport), max_retries=0)

    message = None
    async for chunk in model.astream(_turn("context v1")):
        message = chunk if message is None else message + chunk

    record = message.response_metadata[RECORD_KEY]
    assert set(record) == {"prefix", "previous"} and len(record["prefix"]) == 64


def test_a_rejected_request_is_retried_once_with_drop_block(provider):
    endpoint = _Anthropic(_ok("sig1", "toolu_1"), httpx.Response(400, json={"type": "error", "error": {"type": "invalid_request_error", "message": BOUND_ERROR}}), _ok("sig2", "toolu_2"))
    model = _model(endpoint, provider=provider)

    first = model.invoke(_turn("context v1"))
    # The endpoint refuses sig1 as if the guard had missed a change.
    model.invoke([*_turn("context v1"), first, ToolMessage("42", tool_call_id="toolu_1")])

    assert len(endpoint.bodies) == 3
    assert "block_binding" not in endpoint.bodies[1]["thinking"]
    assert endpoint.bodies[2]["thinking"]["block_binding"] == {"prefix_mismatch_behavior": "drop_block"}
    assert BINDING_BETA in (endpoint.betas[2] or "")
    assert "block_binding" not in model.thinking


def test_another_bad_request_is_not_retried():
    endpoint = _Anthropic(httpx.Response(400, json={"type": "error", "error": {"type": "invalid_request_error", "message": "max_tokens: too large"}}))
    model = _model(endpoint)

    with pytest.raises(Exception, match="max_tokens"):
        model.invoke(_turn("context v1"))
    assert len(endpoint.bodies) == 1
