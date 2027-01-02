"""Which model a delegated subagent runs on (fork feature).

:func:`choose_subagent_model` holds the one order of precedence, for ``task``
and ``batch_task``. The rest of the module is its fifth step, the cost-aware
routing policy.

The fork exposes the lever — a per-thread lead model and a per-thread subagent
override — but the user has to pull it every session. FORK.md's own worked
example puts Sonnet-lead / Haiku-subagents at ~63% cheaper than all-Sonnet, and
Sonnet-lead / local-subagents at ~95%. A policy turns that UI affordance into a
standing saving.

Three things keep this honest rather than clever:

**No LLM classifies the task.** Requirements are read from facts already on the
table — whether the subagent was given tools, whether it can view images,
whether the operator declared it needs thinking, and how big the prompt is.
Adding a classification call would spend money to decide how to save money, and
would make the routing decision non-deterministic.

**An explicit choice always wins.** The policy fills the *default*: it is
consulted only when neither the call, nor the chat, nor the kind names a model,
so a rule can only ever replace what would otherwise have been the lead's model.

**A model is only chosen if it can actually do the job.** A rule expresses a
preference order; capability filtering is applied to it, not merely alongside
it. Routing a tool-using subtask to a model with ``supports_tools: false``
would trade a cost saving for a failed turn, which is not a trade.
"""

from __future__ import annotations

import logging
from collections.abc import Callable, Collection, Mapping
from dataclasses import dataclass, replace
from typing import Any, Literal

logger = logging.getLogger(__name__)

# Rough characters-per-token used to size a prompt without tokenizing it. Only
# ever compared against an operator-set `max_context` threshold, so the error
# bar is far below the granularity of the decision it feeds.
_CHARS_PER_TOKEN = 4

# Headroom for what a subagent carries besides the prompt: system prompt, tool
# schemas, skill index, and the answer it has to produce.
_CONTEXT_OVERHEAD_TOKENS = 8000


@dataclass(frozen=True)
class TaskRequirements:
    """What a delegated subtask actually needs, derived without asking a model."""

    needs_tools: bool
    needs_vision: bool
    needs_thinking: bool
    estimated_context: int

    @classmethod
    def from_task(
        cls,
        *,
        tool_names: list[str] | None = None,
        prompt: str = "",
        description: str = "",
        needs_thinking: bool = False,
    ) -> TaskRequirements:
        """Read the requirements off the delegation.

        *tool_names* is the kind's own ``tools`` value: ``None`` means every
        tool, so the model must be able to call one; ``[]`` means none.
        """
        names = set(tool_names or [])
        # `view_image` is only bound when the resolved model supports vision, so
        # a kind that lists it needs such a model. A kind with every tool does
        # not: it runs without `view_image` on a model that cannot see.
        vision_tools = {"view_image"}
        business_tools = names - vision_tools
        estimated = (len(prompt) + len(description)) // _CHARS_PER_TOKEN + _CONTEXT_OVERHEAD_TOKENS
        return cls(
            needs_tools=tool_names is None or bool(business_tools),
            needs_vision=bool(names & vision_tools),
            needs_thinking=needs_thinking,
            estimated_context=estimated,
        )


# The last two belong to a second attempt (``escalation.py``): it ran on the model
# of Settings, or it did not finish and the first attempt's result stands.
ModelSource = Literal["call", "thread_kind", "thread", "kind", "routing", "lead", "escalation", "escalation_failed"]
#: The sources that are a choice made for this run, so ``model:use`` is checked.
RUN_CHOICE_SOURCES: frozenset[ModelSource] = frozenset({"call", "thread_kind", "thread"})


@dataclass(frozen=True)
class RoutingDecision:
    """The model and what chose it, in a shape that can be shown on the subagent card.

    ``rule`` names the routing rule when ``source`` is ``routing``. ``skipped`` is
    set when a model was named and is no longer configured; the reason then says so.
    ``other_model`` is the model of the other attempt when the task had two.
    """

    model_name: str | None
    rule: str | None
    reason: str
    source: ModelSource = "routing"
    skipped: bool = False
    other_model: str | None = None

    @property
    def config_model(self) -> str:
        """The value for ``SubagentConfig.model``, which the executor and a batch worker resolve again.

        ``inherit`` for the lead, also when the kind's own name was skipped: left
        in the config, the stale name would come back there.
        """
        return "inherit" if self.source == "lead" or self.model_name is None else self.model_name

    def as_dict(self) -> dict[str, Any]:
        facts = {"model_name": self.model_name, "source": self.source, "rule": self.rule, "reason": self.reason}
        return facts if self.other_model is None else {**facts, "other_model": self.other_model}

    def for_card(self) -> dict[str, Any] | None:
        """What the subagent card says about the model; ``None`` when nobody chose one.

        A skipped name is said too: the lead's model may cost money where the one
        that was set does not.
        """
        return None if self.source == "lead" and not self.skipped else self.as_dict()


def choose_subagent_model(
    kind: str,
    *,
    lead_model: str | None,
    configured: Collection[str],
    kind_model: str | None = None,
    call_model: str | None = None,
    call_model_name: object = None,
    thread_models: object = None,
    thread_model: object = None,
    route: Callable[[], RoutingDecision] | None = None,
) -> RoutingDecision:
    """Choose the model of one delegation to *kind*. The first step that names one wins.

    1. ``call``: this call names it, ``task(model=...)`` before
       ``task(model_name=...)``. First, because a panel whose members were moved
       to one model would still report several independent opinions.
    2. ``thread_kind``: the chat's choice for this kind, ``subagent_models`` in
       the run context.
    3. ``thread``: the chat's choice for all kinds, ``subagent_model_name``.
       Upstream's "ask <model> to ..." arrives under the same key.
    4. ``kind``: the kind's own model. That is ``subagents.agents.<kind>.model``
       in config.yaml, then the one set under Settings > Subagents, then the
       definition's (``registry.get_subagent_config`` resolves the three).
    5. ``routing``: a ``model_routing`` rule, through *route*.
    6. ``lead``: the lead's model.

    *configured* holds the names in the model catalog. In steps 2 and 4, whose
    values are stored and can outlive a model, a name that is not in it is
    skipped with a warning, the next step decides, and the reason names it. An
    empty catalog cannot adjudicate a name, so every name is accepted then.

    A ``model_name`` that contradicts the chat's choice raises ``ValueError``.
    One that repeats it *is* that choice: the lead agent makes the chat's model
    the default of the argument in the run's tool schema, so a call that omits
    it arrives with it. The caller checks that a call's model exists and that
    the user may use the chosen one.
    """

    skipped: list[str] = []

    def usable(name: object, how: str) -> str | None:
        if not isinstance(name, str) or not name.strip():
            return None
        if configured and name not in configured:
            logger.warning("Ignoring model %r, %s for subagent kind %r: it is not configured", name, how, kind)
            skipped.append(f"{name}, {how} for {kind}, is no longer configured")
            return None
        return name

    def explained(decision: RoutingDecision) -> RoutingDecision:
        return replace(decision, reason="; ".join([decision.reason, *skipped]), skipped=True) if skipped else decision

    chosen: RoutingDecision | None = None
    for_kind = usable(thread_models.get(kind), "chosen in the chat") if isinstance(thread_models, Mapping) else None
    if for_kind is not None:
        chosen = RoutingDecision(for_kind, None, f"the model chosen in the chat for {kind}", "thread_kind")
    elif thread_model is not None:
        chosen = explained(RoutingDecision(_required_model_name(thread_model), None, "the model chosen in the chat for all subagents", "thread"))
    if call_model_name is not None:
        named = _required_model_name(call_model_name)
        if chosen is None:
            chosen = RoutingDecision(named, None, "named in this call", "call")
        elif named != chosen.model_name:
            raise ValueError("The child model conflicts with the user's selection.")
    if call_model:
        chosen = RoutingDecision(call_model, None, "named in this call", "call")
    if chosen is not None:
        return chosen

    own = usable(kind_model, "set") if kind_model != "inherit" else None
    if own is not None:
        return explained(RoutingDecision(own, None, f"the model set for {kind}", "kind"))

    decision = route() if route is not None else None
    if decision is not None and decision.model_name:
        logger.info("model routing: %s -> %s (%s)", lead_model, decision.model_name, decision.reason)
        return explained(decision)
    if skipped:
        # More to the point than why no rule routed.
        return RoutingDecision(lead_model, None, "; ".join(skipped), "lead", skipped=True)
    return RoutingDecision(lead_model, None, decision.reason if decision is not None else "nothing names a model", "lead")


def _required_model_name(value: object) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValueError("A configured model name is required.")
    return value


def model_supports(model: Any, requirements: TaskRequirements) -> tuple[bool, str]:
    """Can *model* serve a subtask with these requirements?"""
    if requirements.needs_tools and getattr(model, "supports_tools", True) is False:
        return False, "no tool support"
    if requirements.needs_vision and not getattr(model, "supports_vision", False):
        return False, "no vision support"
    if requirements.needs_thinking and not getattr(model, "supports_thinking", False):
        return False, "no thinking support"
    context_window = getattr(model, "context_window", None)
    if context_window and requirements.estimated_context > context_window:
        return False, f"context window {context_window} < estimated {requirements.estimated_context}"
    return True, ""


def _rule_matches(rule: Any, requirements: TaskRequirements) -> bool:
    """Every condition a rule declares must hold; unset conditions are wildcards."""
    when = rule.when
    if when.needs_tools is not None and when.needs_tools != requirements.needs_tools:
        return False
    if when.needs_vision is not None and when.needs_vision != requirements.needs_vision:
        return False
    if when.needs_thinking is not None and when.needs_thinking != requirements.needs_thinking:
        return False
    if when.max_context is not None and requirements.estimated_context > when.max_context:
        return False
    if when.min_context is not None and requirements.estimated_context < when.min_context:
        return False
    return True


def resolve_routed_model(
    requirements: TaskRequirements,
    policy: Any,
    models: list[Any],
    *,
    fallback_model: str | None = None,
) -> RoutingDecision:
    """Pick the cheapest capable model the policy prefers, or leave the default.

    Returns a decision whose ``model_name`` is ``None`` when the policy does not
    apply — the caller then keeps whatever it already resolved. A decision is
    always returned (never ``None``) so the reason can be surfaced on the card
    even when nothing was routed; "why did this NOT route?" is the question an
    operator asks first.
    """
    if policy is None or not getattr(policy, "enabled", False):
        return RoutingDecision(None, None, "routing policy disabled")

    by_name = {model.name: model for model in models}

    for rule in getattr(policy, "rules", []) or []:
        if not _rule_matches(rule, requirements):
            continue
        skipped: list[str] = []
        for candidate in rule.prefer:
            model = by_name.get(candidate)
            if model is None:
                skipped.append(f"{candidate} (not configured)")
                continue
            if candidate == fallback_model:
                # Already the default; routing to it is a no-op worth reporting
                # as "matched but unchanged" rather than as a route.
                return RoutingDecision(None, rule.name, f"rule '{rule.name}' matched; {candidate} is already the default")
            ok, why = model_supports(model, requirements)
            if not ok:
                skipped.append(f"{candidate} ({why})")
                continue
            reason = f"rule '{rule.name}' matched"
            if skipped:
                reason += f"; skipped {', '.join(skipped)}"
            return RoutingDecision(candidate, rule.name, reason)

        # A rule matched but nothing in it can serve the task. Fall through to
        # the next rule rather than failing the delegation: the policy is an
        # optimization, and an unroutable subtask still has a working default.
        logger.info("model routing: rule %r matched but no candidate is capable (%s)", rule.name, "; ".join(skipped) or "empty prefer list")

    return RoutingDecision(None, None, "no rule matched")
