"""Design runs only: append the design brief to the system message, take out the media tools.

A lead-scoped middleware at ``Placement.MODEL_LOGICAL``, outside the context
guard, which then measures what is really sent. The host forwards only removed
tools and appended system text from this placement, and this middleware does
both on a design run: it appends the brief (notes.py), plus a line telling the
model to send the user to the setup and stop when the run cannot render in a
per-thread CAD container, and it leaves out ``MEDIA_TOOLS`` (constants.py), on
every call of the run alike. Every other model call, a delegated subagent's
included, passes unchanged, so ordinary conversations pay 0 tokens for this
extension.

A run that can render also gets what its model calls for (variants.py): a
reading line and the loop card on a local model, then its family's note. The
host describes the model the agent was built for (``AgentBuildContext.model``);
a host older than API 0.2.22 does not, and its runs get the brief alone. A
design can be set to one variant (``set_variant``), and that comes from the
store, never from the run options, which are client input. The order is the
brief, the variant's text, the family's note, the detailed-log note.

A run can render only when the host runs per-thread containers
(``HostPolicySnapshot.sandbox_container``, the same value ``get_design`` hands
the page) and the run has a ``bash`` tool. A ``bash`` tool alone is not
enough: another sandbox provider's shell is not this container, and in the AIO
provider's external mode every thread shares one container and so one design
folder. The page shows its setup banner in both, so the brief
says the same.

A design run is one whose ``plugin_options["cad-design"]`` names a live design
whose conversation is the run's own thread. The options are client input, so
the thread binding is what makes them trustworthy: the host admitted the run
on a thread the caller owns, and the store maps that thread to one design.
The brief rides the system message (the workflows extension's ultracode.py
pattern), so a custom SYSTEM_PROMPT.md still receives it.

A run of a design whose detailed log is on carries ``detail`` in the same
option (``prompt`` sets it from the store), and the brief then adds the
detailed-log note, unless the workflows extension's Ultracode options ride the
run (its brief leaves no room on a 32K model) or the design's log is full (it
stores no more calls, so there is nothing to narrate for). Whether to narrate
is decided at the run's first model call, with the variant and whether the run
can render, and kept for the run: a design set to another variant changes its next run, and near a cap the
log reads full after a call with new images that did not fit and not full
after a smaller one that did, and a note that came and went would change the
system text ahead of the whole conversation on every other call (a local
provider then prefills it all again, the model is told to narrate and then
not, and the log's segments break there). The contributor also places the
log's recorder (trace_middleware.py) at ``Placement.MODEL_PHYSICAL``.
"""

from __future__ import annotations

import asyncio
import logging
import threading
from collections import OrderedDict
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

from deerflow_extension_api import PLUGIN_OPTIONS_CONTEXT_KEY, AgentScope, MiddlewarePlacement, Placement, plugin_run_options
from langchain.agents.middleware import AgentMiddleware
from langchain_core.messages import SystemMessage

from .constants import BASH_TOOL, COMPACT, ID, MEDIA_TOOLS, NAMESPACE, OPENSCAD, STANDARD, TOOLLESS, WORKFLOWS_NAMESPACE
from .notes import COMPACT_READING, DETAIL_NOTE, FAMILY_NOTES, LOOP_CARD, NO_CONTAINER, NO_TOOLS, brief
from .store import Store
from .trace_middleware import DesignTrace, run_context
from .traces import Traces
from .variants import DEFAULTS as VARIANT_DEFAULTS
from .variants import Choice, choose

logger = logging.getLogger(__name__)

#: The runs whose decision is remembered, newest last; an older run's next call decides again.
RUNS_REMEMBERED = 256


@dataclass(frozen=True)
class Decision:
    """What one run is told besides its brief, fixed at its first model call."""

    choice: Choice
    narrates: bool
    #: The line that tells a run which cannot render, or whose model cannot call tools, to stop.
    #: Such a run gets nothing else, and there is nothing to narrate for the log.
    stop: str | None


def tool_name(tool: Any) -> str | None:
    if isinstance(tool, Mapping):
        function = tool.get("function")
        return function.get("name") if isinstance(function, Mapping) else tool.get("name")
    return getattr(tool, "name", None)


class DesignMode(AgentMiddleware):
    def __init__(self, store: Store, *, container: bool = False, traces: Traces | None = None, traits: Any = None, variants: Mapping[str, Any] = VARIANT_DEFAULTS):
        super().__init__()
        self.store = store
        #: Whether the host runs per-thread containers; read from the build's host policy.
        self.container = container
        #: The detailed log, read on a logged run only: a full log stores no more calls to narrate.
        self.traces = traces
        #: The model this agent was built for, as the host describes it; None on an older host.
        self.traits = traits
        #: The configuration's ``variants`` block, resolved.
        self.variants = variants
        #: Each run's decision, by design and run, as taken at its first call.
        self._decided: OrderedDict[tuple[str, str], Decision] = OrderedDict()
        self._lock = threading.Lock()

    def design_run(self, runtime: Any) -> dict[str, Any] | None:
        """The design on a design run, else None. Touches the store only when flagged."""
        context = run_context(runtime)
        design_id = plugin_run_options(context, NAMESPACE).get("design_id")
        thread_id = context.get("thread_id")
        if not isinstance(design_id, str) or not ID.fullmatch(design_id) or not isinstance(thread_id, str) or not thread_id:
            return None
        return self.store.design_for_thread(design_id, thread_id)

    def notes(self, request: Any) -> list[str]:
        design = self.design_run(request.runtime)
        if design is None:
            return []
        language = design.get("language", "")
        decided = self.decide(design["id"], request)
        choice = decided.choice
        notes = [brief(language)]
        if decided.stop is not None:
            return [*notes, decided.stop]
        if choice.variant == COMPACT:
            notes += [COMPACT_READING.get(language, COMPACT_READING[OPENSCAD]), LOOP_CARD]
        if choice.note:
            notes.append(FAMILY_NOTES[choice.family])
        if decided.narrates:
            notes.append(DETAIL_NOTE)
        return notes

    def decide(self, design_id: str, request: Any) -> Decision:
        """What this run is told besides its brief: decided at its first model call, and kept."""
        runtime = request.runtime
        run_id = run_context(runtime).get("run_id")
        key = (design_id, run_id) if isinstance(run_id, str) and run_id else None
        if key is not None:
            with self._lock:
                if key in self._decided:
                    self._decided.move_to_end(key)
                    return self._decided[key]
        variant, notes = self._forced(design_id)
        choice = choose(self.traits, self.variants, self.workflows(runtime), variant=variant, notes=notes)
        toolless, stop = choice.variant == TOOLLESS, None
        if not self.container or not (toolless or any(tool_name(tool) == BASH_TOOL for tool in request.tools)):
            # The record says what the run was told: neither the card nor a note rides this line.
            choice, stop = Choice(STANDARD, choice.family, False, "no CAD container"), NO_CONTAINER
        elif toolless:
            stop = NO_TOOLS
        narrates = stop is None and self.detailed(runtime) and not (self.traces is not None and self._log_full(design_id))
        decided = Decision(choice, narrates, stop)
        if key is not None:
            with self._lock:
                decided = self._decided.setdefault(key, decided)
                while len(self._decided) > RUNS_REMEMBERED:
                    self._decided.popitem(last=False)
        return decided

    def chosen(self, design_id: str, run_id: str) -> dict[str, Any]:
        """What the detailed log keeps of a run's choice; empty before the run's first call."""
        with self._lock:
            decided = self._decided.get((design_id, run_id))
        if decided is None:
            return {}
        choice = decided.choice
        return {
            "variant": choice.variant,
            "variant_reason": choice.reason,
            "family": choice.family,
            "family_key": getattr(self.traits, "family", None),
            "small_window": getattr(self.traits, "small_window", None),
            # The text itself: the export takes out what this run was sent, whatever the note says by then.
            "family_note": FAMILY_NOTES[choice.family] if choice.note else None,
        }

    def _forced(self, design_id: str) -> tuple[str | None, bool | None]:
        """The variant and the note switch this design is set to; unreadable, it reads as set to neither."""
        try:
            return self.store.variant(design_id)
        except Exception:
            logger.warning("cad-design: the design's variant could not be read; the configuration decides", exc_info=True)
            return None, None

    def _log_full(self, design_id: str) -> bool:
        """Whether the log stores no more calls; an unreadable log counts as full, so the run goes on unnarrated."""
        try:
            return bool(self.traces.full(design_id))
        except Exception:
            # The log never fails a run (the recorder skips its write the same way).
            logger.warning("cad-design: the detailed log could not be read; this run is not narrated", exc_info=True)
            return True

    @staticmethod
    def workflows(runtime: Any) -> bool:
        """Whether the run carries the workflows options (their Ultracode brief leaves no room for a note)."""
        options = run_context(runtime).get(PLUGIN_OPTIONS_CONTEXT_KEY)
        return isinstance(options, Mapping) and WORKFLOWS_NAMESPACE in options

    @classmethod
    def detailed(cls, runtime: Any) -> bool:
        """A logged run without the workflows options."""
        return plugin_run_options(run_context(runtime), NAMESPACE).get("detail") is True and not cls.workflows(runtime)

    @staticmethod
    def apply(request: Any, notes: list[str]) -> Any:
        if not notes:
            return request
        current = request.system_message
        content = current.content if current is not None else ""
        text = content if isinstance(content, str) else "\n".join(part.get("text", "") if isinstance(part, dict) else str(part) for part in content)
        return request.override(
            # The same objects in the same order: the host compares them by identity.
            tools=[tool for tool in request.tools if tool_name(tool) not in MEDIA_TOOLS],
            system_message=SystemMessage(
                content="\n\n".join([text, *notes]) if text else "\n\n".join(notes),
                id=getattr(current, "id", None),
                additional_kwargs=dict(getattr(current, "additional_kwargs", None) or {}),
            ),
        )

    def wrap_model_call(self, request, handler):
        return handler(self.apply(request, self.notes(request)))

    async def awrap_model_call(self, request, handler):
        notes = await asyncio.to_thread(self.notes, request) if self._flagged(request.runtime) else []
        return await handler(self.apply(request, notes))

    @staticmethod
    def _flagged(runtime: Any) -> bool:
        return bool(plugin_run_options(run_context(runtime), NAMESPACE).get("design_id"))


class Contributor:
    def __init__(self, store: Store, traces: Traces | None = None, variants: Mapping[str, Any] = VARIANT_DEFAULTS):
        self.store = store
        self.traces = traces if traces is not None else Traces.beside(store.path)
        self.variants = variants

    def contribute_middlewares(self, app_store, context):
        if context.scope != AgentScope.LEAD:
            return ()
        # The policy is projected from the configuration this agent is built from; a host
        # older than API 0.2.15 has no such field and reads as having no container.
        container = getattr(getattr(context, "policy", None), "sandbox_container", False) is True
        # Likewise the model's traits, from API 0.2.22: without them every run gets the brief alone.
        mode = DesignMode(self.store, container=container, traces=self.traces, traits=getattr(context, "model", None), variants=self.variants)
        return (
            MiddlewarePlacement(mode, Placement.MODEL_LOGICAL, AgentScope.LEAD),
            # Lead only, like the brief: a delegated subagent's calls are not logged.
            MiddlewarePlacement(DesignTrace(self.store, self.traces, chosen=mode.chosen), Placement.MODEL_PHYSICAL, AgentScope.LEAD),
        )
