"""Design runs only: append the design brief to the system message.

A lead-scoped middleware at ``Placement.MODEL_LOGICAL``, outside the context
guard, which then measures what is really sent. The host forwards only removed
tools and appended system text from this placement, and this middleware only
appends: on a design run the brief (notes.py), plus a line telling the model
to send the user to the setup and stop when the run cannot render in a
per-thread CAD container. Every other model call, a delegated subagent's
included, passes unchanged, so ordinary conversations pay 0 tokens for this
extension.

A run can render only when the host runs per-thread containers
(``HostPolicySnapshot.sandbox_container``, the same value ``get_design`` hands
the page) and the run has a ``bash`` tool. A ``bash`` tool alone is not
enough: with host bash the model's CAD code would run as a Gateway subprocess,
and in the AIO provider's external mode every thread shares one container and
so one design folder. The page shows its setup banner in both, so the brief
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
is decided at the run's first model call and kept for the run: near a cap the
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
from typing import Any

from deerflow_extension_api import PLUGIN_OPTIONS_CONTEXT_KEY, AgentScope, MiddlewarePlacement, Placement, plugin_run_options
from langchain.agents.middleware import AgentMiddleware
from langchain_core.messages import SystemMessage

from .constants import BASH_TOOL, ID, NAMESPACE, WORKFLOWS_NAMESPACE
from .notes import DETAIL_NOTE, NO_CONTAINER, brief
from .store import Store
from .trace_middleware import DesignTrace
from .traces import Traces

logger = logging.getLogger(__name__)

#: The runs whose narration is remembered, newest last; an older run's next call decides again.
RUNS_REMEMBERED = 256


def tool_name(tool: Any) -> str | None:
    if isinstance(tool, Mapping):
        function = tool.get("function")
        return function.get("name") if isinstance(function, Mapping) else tool.get("name")
    return getattr(tool, "name", None)


def _context(runtime: Any) -> Mapping[str, Any]:
    context = getattr(runtime, "context", None)
    return context if isinstance(context, Mapping) else {}


class DesignMode(AgentMiddleware):
    def __init__(self, store: Store, *, container: bool = False, traces: Traces | None = None):
        super().__init__()
        self.store = store
        #: Whether the host runs per-thread containers; read from the build's host policy.
        self.container = container
        #: The detailed log, read on a logged run only: a full log stores no more calls to narrate.
        self.traces = traces
        #: Whether each logged run narrates, by design and run, as decided at its first call.
        self._narrate: OrderedDict[tuple[str, str], bool] = OrderedDict()
        self._lock = threading.Lock()

    def design_run(self, runtime: Any) -> dict[str, Any] | None:
        """The design on a design run, else None. Touches the store only when flagged."""
        context = _context(runtime)
        design_id = plugin_run_options(context, NAMESPACE).get("design_id")
        thread_id = context.get("thread_id")
        if not isinstance(design_id, str) or not ID.fullmatch(design_id) or not isinstance(thread_id, str) or not thread_id:
            return None
        return self.store.design_for_thread(design_id, thread_id)

    def notes(self, request: Any) -> list[str]:
        design = self.design_run(request.runtime)
        if design is None:
            return []
        text = brief(design.get("language", ""))
        if self.container and any(tool_name(tool) == BASH_TOOL for tool in request.tools):
            return [text, DETAIL_NOTE] if self.narrates(design["id"], request.runtime) else [text]
        # A run that cannot render is told to stop; there is nothing to narrate for the log.
        return [text, NO_CONTAINER]

    def narrates(self, design_id: str, runtime: Any) -> bool:
        """Whether a logged run gets the note: decided at its first model call, while its log is not full, and kept."""
        if not self.detailed(runtime):
            return False
        run_id = _context(runtime).get("run_id")
        key = (design_id, run_id) if isinstance(run_id, str) and run_id else None
        if key is not None:
            with self._lock:
                if key in self._narrate:
                    self._narrate.move_to_end(key)
                    return self._narrate[key]
        decided = not (self.traces is not None and self._log_full(design_id))
        if key is not None:
            with self._lock:
                decided = self._narrate.setdefault(key, decided)
                while len(self._narrate) > RUNS_REMEMBERED:
                    self._narrate.popitem(last=False)
        return decided

    def _log_full(self, design_id: str) -> bool:
        """Whether the log stores no more calls; an unreadable log counts as full, so the run goes on unnarrated."""
        try:
            return bool(self.traces.full(design_id))
        except Exception:
            # The log never fails a run (the recorder skips its write the same way).
            logger.warning("cad-design: the detailed log could not be read; this run is not narrated", exc_info=True)
            return True

    @staticmethod
    def detailed(runtime: Any) -> bool:
        """A logged run without the workflows options (their Ultracode brief leaves no room for the note)."""
        context = _context(runtime)
        if plugin_run_options(context, NAMESPACE).get("detail") is not True:
            return False
        options = context.get(PLUGIN_OPTIONS_CONTEXT_KEY)
        return not (isinstance(options, Mapping) and WORKFLOWS_NAMESPACE in options)

    @staticmethod
    def apply(request: Any, notes: list[str]) -> Any:
        if not notes:
            return request
        current = request.system_message
        content = current.content if current is not None else ""
        text = content if isinstance(content, str) else "\n".join(part.get("text", "") if isinstance(part, dict) else str(part) for part in content)
        return request.override(
            system_message=SystemMessage(
                content="\n\n".join([text, *notes]) if text else "\n\n".join(notes),
                id=getattr(current, "id", None),
                additional_kwargs=dict(getattr(current, "additional_kwargs", None) or {}),
            )
        )

    def wrap_model_call(self, request, handler):
        return handler(self.apply(request, self.notes(request)))

    async def awrap_model_call(self, request, handler):
        notes = await asyncio.to_thread(self.notes, request) if self._flagged(request.runtime) else []
        return await handler(self.apply(request, notes))

    @staticmethod
    def _flagged(runtime: Any) -> bool:
        return bool(plugin_run_options(_context(runtime), NAMESPACE).get("design_id"))


class Contributor:
    def __init__(self, store: Store, traces: Traces | None = None):
        self.store = store
        self.traces = traces if traces is not None else Traces.beside(store.path)

    def contribute_middlewares(self, app_store, context):
        if context.scope != AgentScope.LEAD:
            return ()
        # The policy is projected from the configuration this agent is built from; a host
        # older than API 0.2.15 has no such field and reads as having no container.
        container = getattr(getattr(context, "policy", None), "sandbox_container", False) is True
        return (
            MiddlewarePlacement(DesignMode(self.store, container=container, traces=self.traces), Placement.MODEL_LOGICAL, AgentScope.LEAD),
            # Lead only, like the brief: a delegated subagent's calls are not logged.
            MiddlewarePlacement(DesignTrace(self.store, self.traces), Placement.MODEL_PHYSICAL, AgentScope.LEAD),
        )
