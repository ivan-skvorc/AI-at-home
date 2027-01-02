"""Optional host-bound control of full Agent runs, independent of Gateway imports."""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any, Protocol

AGENT_RUNS_RESOLVER_KEY = "deerflow_agent_runs_resolver"
AGENT_RUNS_CONTEXT_KEY = "__deerflow_extension_agent_runs"
#: Host-stamped ``additional_kwargs`` marker, ``{"namespace": ...}``, on the input
#: messages of runs a plugin-scoped handle started (API 0.2.10). Client copies are
#: stripped, so a plugin can trust it to recognize the messages it posted.
EXTENSION_MESSAGE_ORIGIN_KEY = "deerflow_extension_origin"
#: ``AgentRuns.start(context=...)`` key (API 0.2.17): the outputs the calling
#: page shows the user itself, a list of at most
#: ``SURFACE_PRESENTED_PATHS_LIMIT`` absolute virtual paths strictly below
#: ``/mnt/user-data/outputs`` (a folder covers every file below it). The host's
#: delivery check records whether a run that changed outputs presented one
#: (``present_files``), and fails a run that takes part in a goal when it did
#: not; an output under one of these paths counts as presented,
#: and the run's ``run.delivery`` receipt records it apart, as
#: ``surface_paths``, ``surface_matched_paths`` and the stage
#: ``presented_by_surface``. Entries that are not such a path (relative,
#: outside the outputs, the outputs root itself, with ``..``, ``.`` or NUL,
#: longer than 1024 characters) and a value that is not a list are ignored,
#: never an error. The host takes it from ``start`` only and strips it from
#: every other run request, so a browser client cannot set it.
SURFACE_PRESENTED_PATHS_CONTEXT_KEY = "deerflow_surface_presented_paths"
SURFACE_PRESENTED_PATHS_LIMIT = 8
#: ``AgentRuns.start(context=...)`` key (API 0.2.23): pass ``True`` when the input
#: is what the user typed, for example on the extension's own page. Without it a
#: plugin-scoped run's input counts as text somebody else wrote, and the user's
#: memory learns neither from it nor from the answer to it. Leave it out for text
#: a script, a tool or another agent produced. Only ``start`` takes it; a browser
#: client cannot set it, and an older host drops it.
USER_WRITTEN_INPUT_CONTEXT_KEY = "deerflow_user_written_input"


class AgentRunError(Exception):
    """Host rejection with an HTTP-equivalent status (403, 404, 409, 412, 422, 503)."""

    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code


@dataclass(frozen=True)
class ExecutionFence:
    """Opaque execution generation, checked atomically with durable run admission.

    The lease must exist in the host database and belong to this capability's
    user and plugin namespace. Unsupported stores fail closed. This fences new
    admission/cancellation, not arbitrary external effects from an admitted Agent.

    SQL host schema contract: extension_execution_leases has the composite key
    (namespace, resource_id), plus user_id, holder_id, epoch (BIGINT), and
    expires_at (database-clock Unix seconds). Trusted operator-installed extensions
    coordinate these rows through the shared host database. Advance epoch on each
    takeover, retain tombstones, and serialize acquisition against row locks.
    The host locks that row and checks user/holder/epoch/expiry inside admission
    and cancellation transactions. A separate database or preflight check cannot
    provide this contract. Fenced calls require heartbeat-enabled run ownership;
    start additionally requires a cross-process stream bridge.
    """

    namespace: str
    resource_id: str
    holder_id: str
    epoch: int

    def __post_init__(self):
        for value, maximum in ((self.namespace, 96), (self.resource_id, 128), (self.holder_id, 128)):
            if not isinstance(value, str) or not value or len(value) > maximum:
                raise ValueError("Invalid execution fence identity")
        if type(self.epoch) is not int or not 1 <= self.epoch < 2**63:
            raise ValueError("Invalid execution fence epoch")


@dataclass(frozen=True)
class AgentRun:
    """A run's status as the host reports it.

    ``error`` (API 0.2.17) is the error the host recorded on the run, set when
    it ended with status ``error`` (for example the delivery check's or the
    step limit's message, the text the chat shows); None when the host
    recorded none. A contract older than 0.2.17 has no such field, so an
    extension that also loads on an older host reads it with
    ``getattr(run, "error", None)``.
    """

    thread_id: str
    run_id: str
    status: str
    assistant_id: str | None = None
    stop_reason: str | None = None
    error: str | None = None


@dataclass(frozen=True)
class WorkspaceSnapshot:
    """What ``copy_workspace`` placed in a child thread: the merge base (API 0.2.10).

    ``files`` maps each copied path, relative to the user-data root (for
    example ``workspace/src/app.py``), to its SHA-256 hex digest. Retain it with
    the child; a merge compares against it, never against a fresh source read.
    """

    source_thread_id: str
    files: Mapping[str, str]


@dataclass(frozen=True)
class WorkspaceMerge:
    """Outcome of ``merge_workspace``. Conflicts and skipped paths are untouched."""

    applied: tuple[str, ...] = ()
    conflicts: tuple[str, ...] = ()
    skipped: tuple[str, ...] = ()


class AgentRuns(Protocol):
    """A process-local delegated capability bound by the host to one user.

    The host rechecks permissions and ownership on every operation. Retaining
    this handle after a handler returns permits a service to orchestrate runs;
    it is not a credential to serialize or reuse after host shutdown/restart.
    """

    def for_plugin(self, namespace: str) -> AgentRuns:
        """Partition idempotency keys without widening this user's permissions.

        Action/tool dispatch scopes handles to the registered plugin namespace.
        Contributed routes scope request-resolved handles explicitly. A scoped
        handle cannot be rebound to a different plugin.
        """
        ...

    def capture_authority(self) -> Mapping[str, Any] | None:
        """Persistable snapshot of this handle's existing authority, or None.

        Returns the mint-time ceiling (token_version, source, permissions) of
        the live session handle so a service can restore equivalent authority
        later through the host's delegated-restore capability. Capture only
        reflects authority the handle already holds; it is not a credential to
        serialize across hosts, and None means this host or handle cannot be
        restored. Hosts that predate this method lack it entirely.
        """
        ...

    async def send_input(self, *, thread_id: str, run_id: str, text: str, mode: str, request_id: str, context: Mapping[str, Any] | None = None) -> dict[str, Any]:
        """Queue a new turn or steer the active Run; never change its model."""
        ...

    async def list_inputs(self, *, thread_id: str) -> dict[str, Any]:
        """Read host-recorded input IDs/status, including across reconnects."""
        ...

    async def authorize_control(self, *, thread_id: str, run_id: str, clear_goal: bool = False) -> None:
        """Recheck cancellation and optional Goal-write authority, without a write."""
        ...

    async def dispatch_input(self, *, thread_id: str, run_id: str, input_id: str) -> AgentRun:
        """Dispatch a stored queued input after its Run, using ordinary admission."""
        ...

    async def configuration_evidence(self, *, thread_id: str, run_id: str) -> dict[str, Any]:
        """Read immutable host evidence captured from this run's actual assembly.

        Fails closed if the factory/host produced no evidence. No config re-read,
        credentials, raw instructions or mutable thread-state fallback.
        """
        ...

    async def validate_artifact_source(self, *, thread_id: str, run_id: str, idempotency_key: str) -> None:
        """Require this plugin's executing keyed Run and safe output capture.

        Checking the durable key also handles admission whose acknowledgement
        has not yet reached the plugin. Caller-selected queue state is not proof.
        """
        ...

    async def read_artifact(self, *, thread_id: str, path: str, expected_checkpoint_id: str | None = None) -> bytes:
        """Read a bounded regular output file through owner authorization.

        Returns at most 2 MiB, rejecting symlinks and concurrent mutations.
        The caller must retain these bytes to create an immutable version.
        With expected_checkpoint_id, reject a changed checkpoint under the same
        durable reservation as the read. Remote reads require sandbox authority.
        """
        ...

    async def import_artifact(self, *, thread_id: str, filename: str, content: bytes) -> dict[str, Any]:
        """Place at most 2 MiB of retained bytes in an idle thread's uploads.

        Requires a plugin-scoped handle and current thread-write authority.
        The host selects a content-addressed filename and synchronizes remote
        sandboxes. Identical calls reuse the copy; a changed destination is
        rejected without overwriting it. Returns path, filename, sha256 and size.
        Caller cancellation drains file/sandbox IO before releasing the thread.
        """
        ...

    async def configuration_revision(self, *, assistant_ids: list[str], durable: bool = False) -> str:
        """Opaque revision of declarative Agent/host configuration.

        Revalidates the caller. Includes app/extensions config and Custom Agent
        config/SOUL; excludes mutable memory, file contents referenced by tools,
        provider state and effective per-run assembly. By default compare within
        one host lifetime only. With durable=True, compare across restarts sharing the host
        signing secret; secret rotation invalidates revisions. This retains no
        grant and is an invalidation guard, not an assembly attestation.
        """
        ...

    async def create_thread(self, *, assistant_id: str = "lead_agent", thread_id: str | None = None, metadata: Mapping[str, Any] | None = None, parent_thread_id: str | None = None) -> str:
        """Create an owned thread, or return the caller's existing thread ID.

        ``parent_thread_id`` (API 0.2.10) links a new thread to a conversation
        the caller owns. The host records the link server-side, so the parent's
        token-usage overview can include the child's spend; metadata cannot forge it.
        """
        ...

    async def delete_thread(self, *, thread_id: str) -> None:
        """Delete a thread the caller owns, with its files and history (API 0.2.14).

        For a plugin that created the thread for an entity of its own and deletes
        that entity for good. It is the host's thread DELETE: a missing or foreign
        thread raises 404, work still in flight 409, and a caller without the
        threads:delete permission 403.
        """
        ...

    async def copy_workspace(self, *, source_thread_id: str, thread_id: str) -> WorkspaceSnapshot:
        """Copy the source thread's workspace and uploads into a child (API 0.2.10).

        Both threads must be the caller's, and thread data must be host-mounted
        into the sandbox; otherwise the host fails closed (409). Regular files
        only, never following links, within host file and byte bounds. Call it
        before starting the child's run and retain the returned snapshot.
        """
        ...

    async def merge_workspace(self, *, thread_id: str, into_thread_id: str, base: WorkspaceSnapshot) -> WorkspaceMerge:
        """Apply a child's workspace and output edits onto the source (API 0.2.10).

        A path is applied only while the source still holds its base version (or,
        for a new path, still lacks it); anything else is a conflict and stays
        untouched. Deletions are reported as skipped, never applied. Whether a
        script may write back at all is the calling extension's operator decision.
        """
        ...

    async def start(
        self,
        *,
        thread_id: str,
        input: Mapping[str, Any],
        context: Mapping[str, Any] | None = None,
        idempotency_key: str | None = None,
        execution_fence: ExecutionFence | None = None,
        artifact_imports: list[dict[str, Any]] | None = None,
        stream_mode: list[str] | None = None,
        recursion_limit: int | None = None,
    ) -> AgentRun:
        """Start or continue the thread's Agent with ordinary run admission.

        Scoped handles namespace local idempotency keys automatically. An active
        run conflicts; start never implicitly cancels it. execution_fence is
        host-only admission authority, never copied into Agent input/context.
        artifact_imports contains up to four import receipts (path, filename,
        sha256, size). A new run verifies the copies while holding admission,
        before constructing its Agent. Idempotent retries reuse the original Run
        without revalidating files that it may already have edited.

        stream_mode (API 0.2.14) picks what the run publishes to its stream,
        for a browser page that joins it (GET /api/threads/{id}/runs/{id}/join):
        a non-empty list of distinct values from "values", "messages-tuple",
        "updates" and "custom". None keeps the host default ("values"); any
        other value raises AgentRunError(422) before admission.

        recursion_limit (API 0.2.18) is the run's step budget, the LangGraph
        recursion limit a browser chat sends as ``config.recursion_limit``: an
        int from 1 to 100000, never a bool. The host passes it as the run's
        config, never through ``context``, so it gets a chat run's rules: it is
        clamped to the operator's ``max_recursion_limit``, and a Double Plus
        Ultracode run (``context["mode"] == "double_ultracode"``) has no step
        limit whatever it asks. None keeps the host default (``recursion_limit``
        in config.yaml, or its Settings → Run limits replacement). Any other
        value raises AgentRunError(422) before admission. A queued input that
        ``dispatch_input`` starts after this run asks for the same budget.
        """
        ...

    async def resume(self, *, thread_id: str, resume: Any, idempotency_key: str | None = None, recursion_limit: int | None = None) -> AgentRun:
        """Submit an explicit interrupt response; never approve automatically.

        recursion_limit (API 0.2.18) is the resumed run's step budget, with
        ``start``'s rules. LangGraph takes each invocation's budget from that
        invocation's config and keeps none in the checkpoint, so a resume never
        inherits what its ``start`` asked for: pass the same value again, as the
        chat does. None keeps the host default.
        """
        ...

    async def get(self, *, thread_id: str, run_id: str) -> AgentRun:
        """Read current status, including on a different Gateway worker."""
        ...

    async def get_state(self, *, thread_id: str) -> dict[str, Any]:
        """Read the thread's latest API state (values, next, interrupts, etc.).

        This is thread state, not an immutable run result. Serialize follow-up
        admissions if a plugin needs to associate output with one specific run.
        """
        ...

    async def list_messages(self, *, thread_id: str, before_seq: int | None = None, limit: int = 50) -> dict[str, Any]:
        """Page the thread's durable message feed backwards (API 0.2.16).

        Returns ``{"data": [...], "has_more": bool, "next_before_seq": int | None}``,
        the rows ``GET /api/threads/{id}/messages/page`` returns, oldest first:
        each row has ``seq``, ``run_id``, ``event_type``, ``category``,
        ``content`` (the message as a dict), ``metadata`` and ``created_at``.
        The feed is append-only, so a compaction that rewrites ``get_state``'s
        messages leaves it whole. The host applies the chat's visibility rules;
        rows the chat hides client-side (``hide_from_ui``, subagent tool rows)
        are still returned. ``seq`` is thread-global and has gaps: pass
        ``next_before_seq`` back as ``before_seq`` for the next older page.
        ``limit`` is an int from 1 to 200 and ``before_seq`` a positive int or
        None; anything else raises AgentRunError(422). Needs ``runs:read``.
        """
        ...

    async def wait(self, *, thread_id: str, run_id: str, timeout: float = 60) -> AgentRun:
        """Wait for a terminal/interrupt status, or raise TimeoutError.

        Timeout or cancellation of the caller does not cancel the Agent run.
        """
        ...

    async def cancel(self, *, thread_id: str, run_id: str, execution_fence: ExecutionFence | None = None) -> None:
        """Request interrupt, retaining checkpoints. Completion may be async.

        With execution_fence, persist only under the live extension generation;
        the existing run owner consumes the request. Unsupported hosts fail closed.
        """
        ...


def resolve_agent_runs(request: object) -> AgentRuns | None:
    """Resolve from host-authenticated request state, never a supplied user ID.

    Unsupported hosts, credentials or unstamped requests return None. Inconsistent
    authenticated identities raise PermissionError. No ambient user fallback exists.
    """
    state = getattr(getattr(request, "app", None), "state", None)
    resolver = getattr(state, AGENT_RUNS_RESOLVER_KEY, None)
    return resolver(request) if callable(resolver) else None


def require_agent_runs(request: object) -> AgentRuns:
    runs = resolve_agent_runs(request)
    if runs is None:
        raise NotImplementedError("host-bound Agent run control is unavailable")
    return runs
