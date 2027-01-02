"""Neutralize prompt-injection control tokens in untrusted tool results.

DeerFlow already treats the genuine user message as untrusted and neutralizes
framework/injection tags in it (see ``InputSanitizationMiddleware``). Remote
content that the agent *fetches* — web page bodies and search snippets returned
by ``web_fetch`` / ``web_search`` / ``image_search``, the target site's
response-status text surfaced by ``web_capture``, and the page text and
element names returned by the ``browser_*`` tools — is equally untrusted, yet
it entered the model context verbatim. A page the attacker controls could embed
a forged ``<system-reminder>`` block (or a ``--- END USER INPUT ---`` marker) and
have it reach the model as authoritative framework context.

This middleware narrows that gap by applying the *same* structural
neutralization (``neutralize_untrusted_tags``) to the results of the first-party
network tools, so a fetched ``<system-reminder>`` is escaped to
``&lt;system-reminder&gt;`` exactly like it would be in direct user input. It
deliberately targets only the remote-content tools: local tool output (bash,
file reads) is left untouched so legitimate code/log content is never mangled.

Scope: the built-in network tools are matched by name
(``_REMOTE_CONTENT_TOOL_NAMES``), and MCP-sourced tools are matched by their
``deerflow_mcp`` metadata tag (third-party remote code, untrusted by default).
Local tool output (bash, file reads) is left untouched so legitimate code/log
content is never mangled.

It also marks every result that brought outside content into the chat
(``OUTSIDE_CONTENT_KEY``), because only here is it known which tool a result came
from. Memory reads the mark (``own_messages_for_memory``). That set is wider than
the neutralized one: see ``OUTSIDE_CONTENT_TOOL_NAMES``.
"""

from __future__ import annotations

import logging
from collections.abc import Awaitable, Callable
from dataclasses import replace as dc_replace
from typing import override

from langchain.agents import AgentState
from langchain.agents.middleware import AgentMiddleware
from langchain_core.messages import ToolMessage
from langgraph.prebuilt.tool_node import ToolCallRequest
from langgraph.types import Command

from deerflow.agents.middlewares.tool_transform_meta import append_tool_transform
from deerflow.constants import CONVERSATION_SEARCH_TOOL_NAME, CONVERSATION_TOOL_NAME
from deerflow.tools.mcp_metadata import is_mcp_tool
from deerflow.tools.tool_provenance import is_plugin_tool, plugin_tool_is_local
from deerflow.utils.messages import OUTSIDE_CONTENT_KEY

logger = logging.getLogger(__name__)

# Tool names whose results are attacker-influenceable remote content. The
# first-party search/fetch providers all normalize to ``web_fetch`` /
# ``web_search`` / ``image_search`` (see community/*/tools.py), so the set stays
# provider-agnostic. ``web_capture`` (Browserless screenshot) additionally
# surfaces the target site's response-status text (``X-Response-Status``, a
# free-form reason phrase controlled by whatever server is being captured) into
# its result message, so it is untrusted remote content too and belongs here.
# The agentic browser tools return text the visited page controls: every
# page-state result carries the page URL, title and interactive element names,
# and ``browser_get_text`` returns the visible text. ``browser_screenshot`` and
# ``browser_close`` return only fixed DeerFlow text, so they are not listed.
# ``x_search`` (fork) returns what people posted on X.
# The gate is name-based for the first-party web tools; MCP-sourced tools are
# covered by their ``deerflow_mcp`` metadata tag instead (every MCP server is
# third-party remote code, so its results are untrusted regardless of what the
# tool is named). A name heuristic for MCP tools (matching fetch/search/crawl
# substrings) is intentionally avoided because it would also mangle legitimate
# *local* tool output (e.g. a ``file_search`` result).
_REMOTE_CONTENT_TOOL_NAMES: frozenset[str] = frozenset(
    {
        "web_fetch",
        "web_search",
        "image_search",
        "web_capture",
        "browser_navigate",
        "browser_snapshot",
        "browser_click",
        "browser_type",
        "browser_back",
        "browser_get_text",
        "x_search",
    }
)

# Fork: the tools whose results count as outside content for memory, by name.
# Besides the remote ones these are
# - helpers, whose sources the lead cannot see: a page that a subagent, a
#   background worker or an ACP agent read comes back as that helper's own words;
# - the screen of a controlled computer, which shows pages and other programs;
# - the user's old chats. Memory has already learned what it may from them, and
#   they also hold what it must not learn: replies that were kept from it because
#   of their sources, another person's chat opened from a share, and chats held
#   while memory was off. An answer that repeats such text must not let it in.
# Listing a tool here never costs anything the user says, only the assistant's
# own wording in that turn.
OUTSIDE_CONTENT_TOOL_NAMES: frozenset[str] = _REMOTE_CONTENT_TOOL_NAMES | {
    "task",
    "read_batch_result",
    "get_background_task",
    "invoke_acp_agent",
    "computer_observe",
    CONVERSATION_TOOL_NAME,
    CONVERSATION_SEARCH_TOOL_NAME,
}


def _neutralize_content(content: object) -> object:
    """Return *content* with untrusted tags neutralized, preserving its shape.

    Handles the two shapes a ToolMessage content can take:

    * plain ``str`` (what every web tool returns today);
    * a list of content blocks — bare ``str`` elements and
      ``{"type": "text", "text": ...}`` text blocks are rewritten; non-text
      blocks (images, etc.) pass through untouched. The bare-``str`` case
      mirrors ``ToolOutputBudgetMiddleware._message_text``, which already
      anticipates ``str`` items inside a content list.
    """
    # Imported lazily so this module can be loaded even when a test stubs the
    # input-sanitization module, and to mirror the codebase's deferred-import style.
    from deerflow.agents.middlewares.input_sanitization_middleware import neutralize_untrusted_tags

    if isinstance(content, str):
        return neutralize_untrusted_tags(content)
    if isinstance(content, list):
        rebuilt: list[object] = []
        for block in content:
            if isinstance(block, str):
                rebuilt.append(neutralize_untrusted_tags(block))
            elif isinstance(block, dict) and block.get("type") == "text" and isinstance(block.get("text"), str):
                rebuilt.append({**block, "text": neutralize_untrusted_tags(block["text"])})
            else:
                rebuilt.append(block)
        return rebuilt
    return content


def _sanitize_tool_message(message: ToolMessage) -> ToolMessage:
    """Return a copy of *message* with its content neutralized, or the original."""
    new_content = _neutralize_content(message.content)
    if new_content == message.content:
        return message
    new_kwargs = dict(message.additional_kwargs or {})
    append_tool_transform(new_kwargs, "sanitized", by="ToolResultSanitizationMiddleware")
    return message.model_copy(update={"content": new_content, "additional_kwargs": new_kwargs})


def _sanitize_result(result: ToolMessage | Command) -> ToolMessage | Command:
    """Neutralize a tool-call result (``ToolMessage`` or ``Command``)."""
    if isinstance(result, ToolMessage):
        return _sanitize_tool_message(result)
    update = getattr(result, "update", None)
    if isinstance(update, dict):
        messages = update.get("messages")
        if isinstance(messages, list) and any(isinstance(m, ToolMessage) for m in messages):
            new_messages = [_sanitize_tool_message(m) if isinstance(m, ToolMessage) else m for m in messages]
            if new_messages != messages:
                return dc_replace(result, update={**update, "messages": new_messages})
    return result


def _mark_outside_content(result: ToolMessage | Command) -> None:
    """Mark the tool messages of *result* in place, so a clean result stays the same object."""
    update = getattr(result, "update", None)
    messages = update.get("messages") if isinstance(update, dict) else [result]
    for message in messages if isinstance(messages, list) else ():
        if isinstance(message, ToolMessage):
            message.additional_kwargs[OUTSIDE_CONTENT_KEY] = True


class ToolResultSanitizationMiddleware(AgentMiddleware[AgentState]):
    """Escape injection/framework tags in remote tool results before the model sees them.

    Results of the first-party network tools (``web_fetch`` / ``web_search`` /
    ``image_search`` / ``web_capture``) and of the browser tools that return
    page content are rewritten; every other tool's output is returned
    unchanged. Mirrors the user-input guardrail so untrusted remote content and
    untrusted user input receive the same structural neutralization.

    Scope: the built-in web tools are covered by name (``_REMOTE_CONTENT_TOOL_NAMES``),
    and every MCP-sourced tool is covered via its ``deerflow_mcp`` metadata tag —
    an MCP server is third-party remote code, so its results are untrusted by
    default. Neutralization only touches structural control tokens, so benign MCP
    content passes through unchanged.
    """

    def _should_sanitize(self, request: ToolCallRequest) -> bool:
        if request.tool_call.get("name") in _REMOTE_CONTENT_TOOL_NAMES:
            return True
        return is_mcp_tool(getattr(request, "tool", None))

    def _finish(self, request: ToolCallRequest, result: ToolMessage | Command) -> ToolMessage | Command:
        tool = getattr(request, "tool", None)
        remote = self._should_sanitize(request)
        # An extension's tool counts unless it declares that it works on this
        # machine only, as for the internet switch (FORK.md section 27).
        if remote or request.tool_call.get("name") in OUTSIDE_CONTENT_TOOL_NAMES or (is_plugin_tool(tool) and not plugin_tool_is_local(tool)):
            _mark_outside_content(result)
        return _sanitize_result(result) if remote else result

    @override
    def wrap_tool_call(
        self,
        request: ToolCallRequest,
        handler: Callable[[ToolCallRequest], ToolMessage | Command],
    ) -> ToolMessage | Command:
        return self._finish(request, handler(request))

    @override
    async def awrap_tool_call(
        self,
        request: ToolCallRequest,
        handler: Callable[[ToolCallRequest], Awaitable[ToolMessage | Command]],
    ) -> ToolMessage | Command:
        return self._finish(request, await handler(request))
