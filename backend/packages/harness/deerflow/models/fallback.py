"""Model fallback chains (fork feature).

FORK.md §3 notes that models flagged ``supports_tools: false`` stay selectable
and "tool-using subagents will simply fail at runtime". That is one instance of
a general problem: running local models means absorbing local-model failure
modes — daemon down, OOM, context overflow, no tool support — and until now the
user absorbed them by hand, one failed turn at a time. This is the reliability
cost of the fork's central bet (mix free local models with paid cloud ones), and
paying it is what makes a cost-aware routing policy safe to turn on.

The distinction this module exists to draw is between a **failure** and a
**decision**. A provider that is down, overloaded, or handed too many tokens has
failed, and trying the next model is strictly better than failing the turn. A
user interrupt, a spend cap, and a guardrail refusal are things the system
*meant* to do: retrying those on another model would defeat them and spend money
doing it. The default for anything unrecognized is therefore **not** to fall
back — an unknown bug should cost one request, not two.

The chain is **flat by construction**: a fallback model is built without its own
chain, so `a -> b -> a` is not a cycle that has to be detected, it is a shape
that cannot be expressed. That plus ``MAX_CHAIN`` is the whole bound.

Upstream later added its own ``fallbacks:`` key, resolved per caller at agent
assembly and switched by the LLM error middleware (``models/fallbacks.py``). One
model never gets both: ``fallback:`` wins when it is set, a model that sets only
``fallbacks:`` is left unwrapped here (also when the global chain is on), and
either way the members are built without chains of their own.
"""

from __future__ import annotations

import asyncio
import logging
import re
from collections.abc import Sequence
from typing import TYPE_CHECKING, Any, ClassVar, NamedTuple

from langchain_core.callbacks import AsyncCallbackManagerForLLMRun, CallbackManagerForLLMRun
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import BaseMessage
from langchain_core.outputs import ChatResult
from langchain_core.runnables import RunnableBinding
from langchain_openai.chat_models.base import BaseChatOpenAI

from deerflow.models.foreign_content import without_foreign_blocks, without_images
from deerflow.models.training_gate import LocalCardTrainingError, TrainingWaitError
from deerflow.pricing import build_pricing_map, model_price

if TYPE_CHECKING:
    from deerflow.config.app_config import AppConfig

logger = logging.getLogger(__name__)


# Substrings that identify a *recoverable* provider rejection. Matched against
# the lowercased exception text, because provider SDKs carry these as prose in
# wildly different exception classes and there is no portable error code.
_CONTEXT_LENGTH_PATTERNS = (
    "context length",
    "context_length_exceeded",
    "context window",
    "maximum context",
    "too many tokens",
    "input is too long",
    "prompt is too long",
    "reduce the length",
)

_UNSUPPORTED_TOOLS_PATTERNS = (
    "does not support tools",
    "not support tool",
    "tool calling is not supported",
    "tools is not supported",
    "tools are not supported",
    "function calling is not supported",
)

_CONNECTION_PATTERNS = (
    "connection refused",
    "connection error",
    "connection reset",
    "connect error",
    "failed to establish a new connection",
    "name or service not known",
    "temporary failure in name resolution",
    "no route to host",
    "read timeout",
    "timed out",
    "server disconnected",
    "remote end closed connection",
)

# Exception class-name fragments that mark an *intentional* stop. These never
# fall back: a cap that retries on another model is not a cap.
_INTENTIONAL_STOP_CLASS_PATTERNS = (
    "budget",
    "guardrail",
    "authorization",
    "unauthorized",
    "interrupt",
    "cancel",
    "refus",
    "moderation",
    "contentfilter",
    "content_filter",
)

_STATUS_ATTRS = ("status_code", "http_status", "status", "code")

# A bound on how many models one call may try. The flat-chain construction
# already prevents cycles; this stops a long config from turning one failed turn
# into a slow tour of every provider the user owns.
MAX_CHAIN = 3


def _status_code(error: BaseException) -> int | None:
    for attr in _STATUS_ATTRS:
        value = getattr(error, attr, None)
        if isinstance(value, int) and 100 <= value < 600:
            return value
    # httpx/openai often nest the response object.
    response = getattr(error, "response", None)
    status = getattr(response, "status_code", None)
    return status if isinstance(status, int) else None


def _looks_like(text: str, patterns: Sequence[str]) -> bool:
    return any(pattern in text for pattern in patterns)


def should_fall_back(error: BaseException) -> bool:
    """Is *error* a provider failure worth retrying on the next model?

    Deliberately conservative: unrecognized errors return ``False``. Falling
    back by default would double the cost of every bug and bury the original
    error behind a second, unrelated one.
    """
    # ── Decisions, not failures ─────────────────────────────────────────────
    if isinstance(error, asyncio.CancelledError | KeyboardInterrupt | GeneratorExit):
        return False
    class_name = type(error).__name__.lower()
    if _looks_like(class_name, _INTENTIONAL_STOP_CLASS_PATTERNS):
        return False
    # LangGraph's interrupt control-flow signal.
    if class_name in {"graphinterrupt", "nodeinterrupt"}:
        return False

    # Raised only where the operator chose to hand a call over while the card trains.
    if isinstance(error, LocalCardTrainingError):
        return True
    # Names the training, and a name can read like any of the phrases below.
    if isinstance(error, TrainingWaitError):
        return False

    text = str(error).lower()
    status = _status_code(error)

    # An auth failure is a configuration error the operator must see. Silently
    # degrading to another model hides a wrong key until the bill arrives.
    if status in {401, 403}:
        return False

    # ── Failures ────────────────────────────────────────────────────────────
    if status is not None and status >= 500:
        return True
    if isinstance(error, ConnectionError | TimeoutError | OSError):
        return True
    if _looks_like(text, _CONNECTION_PATTERNS):
        return True
    if _looks_like(text, _CONTEXT_LENGTH_PATTERNS):
        return True
    if _looks_like(text, _UNSUPPORTED_TOOLS_PATTERNS):
        return True
    if re.search(r"\b5\d\d\b", text) and "error" in text:
        return True
    return False


def uses_upstream_fallbacks(config: Any) -> bool:
    """Whether *config* leaves its fallback to upstream's ``fallbacks:`` switch.

    Both places that could build a chain ask this one question, so a model can
    never end up with a second fallback inside the first.
    """
    return bool(getattr(config, "fallbacks", None)) and not getattr(config, "fallback", None)


def resolve_fallback_chain(
    name: str,
    model_configs: dict[str, Any],
    global_chain: Sequence[str] | None = None,
    known: set[str] | None = None,
) -> list[str]:
    """Resolve the ordered fallback model names for *name*.

    Per-model ``fallback:`` wins over the global chain. The model itself is
    always removed (a global chain would otherwise retry the model that just
    failed), duplicates collapse, unknown names are dropped rather than raising,
    and the result is capped at :attr:`FallbackChatModel.MAX_CHAIN`.
    """
    config = model_configs.get(name)
    declared = getattr(config, "fallback", None) if config is not None else None
    chain = list(declared) if declared else list(global_chain or [])

    resolved: list[str] = []
    for candidate in chain:
        if not isinstance(candidate, str) or candidate == name or candidate in resolved:
            continue
        if known is not None and candidate not in known:
            logger.warning("model fallback: %r lists unknown model %r; dropping it from the chain", name, candidate)
            continue
        resolved.append(candidate)
    return resolved[:MAX_CHAIN]


def without_priced_fallbacks(app_config: AppConfig) -> AppConfig:
    """*app_config* with every model that has a price removed from all fallback chains.

    A used-up spend cap still lets a free model work (FORK.md §10). When that
    model fails, its chain must not turn the call into a paid one. The answer
    is a copy: a config that other runs hold is never changed.
    """
    pricing = build_pricing_map(app_config.models)
    priced = {model.name for model in app_config.models if model_price(pricing, model) is not None}

    def free(names: Sequence[str] | None) -> list[str]:
        return [name for name in names or () if name.strip() not in priced]

    models = [model.model_copy(update={"fallback": free(model.fallback), "fallbacks": free(model.fallbacks)}) for model in app_config.models]
    result = app_config.model_copy(
        update={
            "models": models,
            "model_fallback": app_config.model_fallback.model_copy(update={"chain": free(app_config.model_fallback.chain)}),
        }
    )
    # A copy keeps the old name index, and duplicate names resolve to the first entry.
    result._models_by_name = {model.name: model for model in reversed(models)}
    return result


# LangChain's note of a structured output's schema, for tracing. `BaseChatModel.generate` takes it out of the
# parameters; `_generate` hands it to the vendor's client, which refuses an argument that it does not know.
_TRACING_PARAMS = frozenset({"ls_structured_output_format", "structured_output_format"})
# The tool list, and the settings that a vendor refuses without one.
_TOOL_PARAMS = frozenset({"tools", "tool_choice", "parallel_tool_calls"})


class MemberWindowError(ValueError):
    """The request is longer than a local member's window.

    Worded and numbered like a provider's own refusal, so everything that handles
    one handles this: the chain moves on, and after the last member the turn ends
    with the usual words.
    """

    status_code = 400

    def __init__(self, name: str, *, limit: int, total: int) -> None:
        super().__init__(f"The conversation is too long for {name}. Its maximum context length is {limit} tokens here, and your messages resulted in {total} tokens.")


def _fit_window(name: str, client: Any, messages: list[BaseMessage], params: dict[str, Any], *, last: bool) -> tuple[list[BaseMessage], dict[str, Any]]:
    """The request as a local member's window takes it (FORK.md §14).

    The context guard measures a request against the first member's window only.
    Every other provider refuses a request that is too long for it by itself.
    Ollama drops the start without a word: the instructions and the question.

    So the tools get their short form where the window is small, as the guard
    gives it to a local model of its own. What is still too long goes to the next
    member, and for the *last* one the oldest messages are left out: the chain is
    there to answer when the chosen model is down, also in a long chat.
    """
    if not getattr(client, "num_ctx", None):
        return messages, params
    from deerflow.agents.middlewares.context_window import trim_messages_to_budget
    from deerflow.agents.middlewares.context_window_guard_middleware import count_request_tokens, tool_schemas_for_window
    from deerflow.utils.context_budget import resolve_context_budget

    budget = resolve_context_budget(client)
    if budget is None:
        return messages, params
    if params.get("tools"):
        params = {**params, "tools": tool_schemas_for_window(params["tools"], budget)}
    total = count_request_tokens(messages, tools=params.get("tools"))
    if total <= budget.request_limit:
        return messages, params
    room = budget.request_limit - count_request_tokens([], tools=params.get("tools"))
    trimmed = trim_messages_to_budget(messages, target_tokens=room, token_counter=count_request_tokens) if last and room > 0 else None
    if trimmed is None:
        raise MemberWindowError(name, limit=budget.request_limit, total=total)
    logger.warning("model %r: left out %d of %d messages to fit its window of %d tokens", name, len(messages) - len(trimmed), len(messages), budget.context_window)
    return trimmed, params


class _Member(NamedTuple):
    name: str
    model: Any
    reads_images: bool
    sends_tools: bool


def _request_for(member: _Member, messages: list[BaseMessage], params: dict[str, Any]) -> tuple[Any, list[BaseMessage], dict[str, Any]]:
    """The client behind *member*, and the history and the parameters to call it with.

    ``bind_tools`` returns a binding that holds the tools beside the client, and
    ``_generate`` called on the binding reaches the client without them. So the
    parameters get the binding's own, under the ones of this call.

    The history loses the blocks that the member cannot take back, and its
    images when the member reads text only: the members can belong to different
    providers, and the agent's middleware sees only the wrapper, not which
    member it calls.
    """
    model = member.model
    if isinstance(model, RunnableBinding):
        params = {**model.kwargs, **params}
        model = model.bound
    left_out = _TRACING_PARAMS if member.sends_tools else _TRACING_PARAMS | _TOOL_PARAMS
    params = {key: value for key, value in params.items() if key not in left_out}
    if not member.reads_images:
        messages = without_images(messages) or messages
    responses_api = isinstance(model, BaseChatOpenAI) and model._use_responses_api({**model._default_params, **params})
    return model, without_foreign_blocks(messages, model, responses_api=responses_api) or messages, params


class FallbackChatModel(BaseChatModel):
    """Delegate to the first model in the chain that answers.

    Token attribution is a non-goal here precisely because it is automatic: the
    wrapper returns the serving model's ``ChatResult`` untouched, so the
    ``response_metadata.model_name`` that ``RunJournal`` keys
    ``token_usage_by_model`` on already names whichever model actually ran. That
    is load-bearing for the spend cap and the spend report — rewriting it to the
    primary's name would bill a cloud fallback at a local model's rate of zero.
    """

    # Module-level MAX_CHAIN, not a class attribute: an annotated attribute on a
    # pydantic model becomes a *field*, not a constant.
    MAX_CHAIN: ClassVar[int] = MAX_CHAIN

    primary: Any
    fallbacks: list[Any] = []
    model_names: list[str] = []
    # Whether each member reads images and calls tools, the primary first. A missing entry, like None, is unknown: the member gets them.
    supports_vision: list[bool | None] = []
    supports_tools: list[bool | None] = []

    @property
    def _llm_type(self) -> str:
        return f"deerflow-fallback[{'>'.join(self.model_names)}]"

    def _members(self) -> list[_Member]:
        """The chain in order.

        A member without tools gets them while a later member has some: its
        refusal is what moves the call there, and the flag can be wrong. With
        none left to move to, the refusal would end the turn, so that member
        answers in words.
        """

        def says_no(flags: list[bool | None], index: int) -> bool:
            return index < len(flags) and flags[index] is False

        models = [self.primary, *self.fallbacks]
        last_with_tools = max((index for index in range(len(models)) if not says_no(self.supports_tools, index)), default=-1)
        members = []
        for index, model in enumerate(models):
            name = self.model_names[index] if index < len(self.model_names) else (f"fallback-{index}" if index else "primary")
            members.append(_Member(name, model, reads_images=not says_no(self.supports_vision, index), sends_tools=index <= last_with_tools))
        return members

    def _generate(self, messages: list[BaseMessage], stop: list[str] | None = None, run_manager: CallbackManagerForLLMRun | None = None, **kwargs: Any) -> ChatResult:
        last_error: BaseException | None = None
        members = self._members()
        for index, member in enumerate(members):
            try:
                client, history, params = _request_for(member, messages, kwargs)
                if index:
                    history, params = _fit_window(member.name, client, history, params, last=index == len(members) - 1)
                result = client._generate(history, stop=stop, run_manager=run_manager, **params)
            except BaseException as exc:  # noqa: BLE001 - re-raised below unless recoverable
                last_error = exc
                if not should_fall_back(exc) or index == len(members) - 1:
                    raise
                logger.warning("model %r failed (%s: %s); falling back to %r", member.name, type(exc).__name__, exc, members[index + 1].name)
                continue
            if index:
                logger.warning("model %r served this call after %r failed", member.name, members[0].name)
            return result
        raise last_error  # pragma: no cover - the loop always raises or returns

    async def _agenerate(self, messages: list[BaseMessage], stop: list[str] | None = None, run_manager: AsyncCallbackManagerForLLMRun | None = None, **kwargs: Any) -> ChatResult:
        last_error: BaseException | None = None
        members = self._members()
        for index, member in enumerate(members):
            try:
                client, history, params = _request_for(member, messages, kwargs)
                if index:
                    history, params = _fit_window(member.name, client, history, params, last=index == len(members) - 1)
                result = await client._agenerate(history, stop=stop, run_manager=run_manager, **params)
            except BaseException as exc:  # noqa: BLE001 - re-raised below unless recoverable
                last_error = exc
                if not should_fall_back(exc) or index == len(members) - 1:
                    raise
                logger.warning("model %r failed (%s: %s); falling back to %r", member.name, type(exc).__name__, exc, members[index + 1].name)
                continue
            if index:
                logger.warning("model %r served this call after %r failed", member.name, members[0].name)
            return result
        raise last_error  # pragma: no cover

    def bind_tools(self, tools: Sequence[Any], **kwargs: Any) -> FallbackChatModel:
        """Bind tools across the whole chain, tolerating a member that cannot.

        A local model with no tool support is precisely why the chain exists, so
        a member that raises on ``bind_tools`` is kept unbound rather than
        failing the build — it will be skipped at call time by the
        unsupported-tools classification.
        """

        def _bind(model: Any) -> Any:
            try:
                return model.bind_tools(tools, **kwargs)
            except (NotImplementedError, AttributeError, TypeError) as exc:
                logger.warning("model in fallback chain cannot bind tools (%s); leaving it unbound", exc)
                return model

        return FallbackChatModel(
            primary=_bind(self.primary),
            fallbacks=[_bind(model) for model in self.fallbacks],
            model_names=list(self.model_names),
            supports_vision=list(self.supports_vision),
            supports_tools=list(self.supports_tools),
        )


def chosen_model(model: Any) -> Any:
    """The model the person chose: the first member of a chain, or *model* itself."""
    chain = model.bound if isinstance(model, RunnableBinding) else model
    return chain.primary if isinstance(chain, FallbackChatModel) else model
