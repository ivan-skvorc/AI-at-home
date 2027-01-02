# Agent run control for extensions

`deerflow_extension_api.AgentRuns` is an optional, host-bound capability for
creating and continuing **full Agent runs**. Runs use Gateway's normal admission,
Agent assembly, tools, middleware, checkpoints, run records, and cancellation.
It is distinct from `ModelInvoker`, which makes one bounded model invocation.
No workflow, team roster, delegation policy, or handoff scheduler is built in.

## Acquire the capability

Unified backend actions and model tools receive `context.agent_runs`. Contributed
Gateway routes can call `require_agent_runs(request)` without importing private
host modules. An unsupported host returns `None` from `resolve_agent_runs` and
raises `NotImplementedError` from the required variant.

```python
from deerflow_extension_api import ActionContext

async def begin(payload, context: ActionContext):
    runs = context.agent_runs
    if runs is None:
        raise RuntimeError("This host does not support Agent run control")
    thread_id = await runs.create_thread(assistant_id="researcher")
    run = await runs.start(
        thread_id=thread_id,
        input={"messages": [{"role": "user", "content": payload["prompt"]}]},
        idempotency_key=payload["operation_id"],
    )
    return {"thread_id": run.thread_id, "run_id": run.run_id}
```

Gateway binds the handle from authenticated request state. Plugins cannot pass a
user ID to select another principal. Session credentials and local auth-disabled
mode are supported. PAT and internal/channel credentials deliberately do not
receive retained run control: their revocation and owner delegation require a
separate grant contract. Embedded hosts may implement the protocol themselves.
The Gateway worker carries the capability only in its reserved runtime context;
untrusted request input cannot replace it. Direct embedded or subagent execution
does not acquire it automatically.

## Configuration invalidation (API 0.2.7)

`configuration_revision(assistant_ids=[...])` returns an opaque process-local revision
for up to 32 Agent references, after rechecking the caller's `runs:create` grant.
It covers declarative app/extensions config and owner-scoped Custom Agent config/SOUL;
Agent order does not affect the revision. Missing definitions are represented as
missing and their later creation changes the revision. The host uses a per-process
HMAC key, so secret configuration is never returned or exposed as an unsalted digest.

This is a conservative invalidation guard for retained results. It does not pin the
subsequent admission atomically or attest effective run assembly, mutable memory,
referenced Skill/tool files or remote provider state. Unrelated declarative changes
can invalidate it too. Compare only within one Gateway lifetime; do not serialize
capabilities or interpret the revision as cross-process recovery authority.

## Operations

- `create_thread(assistant_id="lead_agent", thread_id=None, metadata=None)` creates
  an owned thread. A caller-chosen ID is idempotent under the ordinary thread
  creation rules. Use a stable ID when recovering uncertain creation.
- `delete_thread(thread_id)` (API 0.2.14) is the host's thread DELETE for a
  thread the caller owns: its files, checkpoints, runs and events go with it.
  A plugin that created a thread for an entity of its own, such as a design,
  calls it when that entity is deleted for good, because a thread created
  with `deerflow_listed: false` metadata has no chat-list entry where the user
  could delete it. A missing or foreign thread raises 404, work in flight 409,
  and a user without `threads:delete` 403.
- `start(thread_id, input, context=None, idempotency_key=None)` starts or continues
  the Agent associated with that existing thread. Select a Custom Agent when
  creating the thread; changing `agent_name` or bootstrapping through `context`
  is rejected. Model/context options follow normal host validation. External
  system/developer messages are rejected. Concurrent starts conflict rather than
  implicitly interrupting each other.
- `start(..., stream_mode=None)` (API 0.2.14) chooses what the run publishes to
  its stream, so a plugin page can follow it live through
  `GET /api/threads/{thread_id}/runs/{run_id}/join`, which keeps its usual owner
  check. Pass a non-empty list of distinct modes from `values`,
  `messages-tuple`, `updates` and `custom`; `messages-tuple` carries the
  model's token and tool-call chunks as they arrive. `None` keeps the host
  default, `values`. Any other value, including a bare string or a host-only
  mode such as `debug`, raises `AgentRunError(422)` before admission. Declare
  `@extension(api="0.2.14")` when you pass it, because an older host's `start`
  rejects the keyword.
- `start(..., context={SURFACE_PRESENTED_PATHS_CONTEXT_KEY: [...]})` (API
  0.2.17) names the output folders the plugin's page shows the user itself.
  The host records whether a run that changed files under
  `/mnt/user-data/outputs` presented one of them (`present_files`), and fails
  a run that takes part in a goal when it did not. Local models often skip
  that call even though the page already shows the files. An output under
  one of these paths counts as presented; the run's `run.delivery`
  receipt records it apart (`surface_paths`, `surface_matched_paths`, stage
  `presented_by_surface`), so the journal still says what the model itself
  presented. Pass at most `SURFACE_PRESENTED_PATHS_LIMIT` (8) absolute
  virtual paths strictly below the outputs root, for example
  `/mnt/user-data/outputs/design`; a folder covers every file below it.
  Relative paths, paths elsewhere, the outputs root itself, `..`, `.`, NUL
  and paths over 1024 characters are ignored, never an error, and so is a
  value that is not a list. The key is host state: only this handle's
  `start` sets it, and admission strips a copy that any HTTP client, the
  plugin's own browser page included, puts in `context` or `config`.
  `resume` and a queued `send_input` do not carry it. An older host drops
  the key with the other context keys it does not know, so declare
  `@extension(api="0.2.17")` when the run's verdict depends on it.
- `start(..., context={USER_WRITTEN_INPUT_CONTEXT_KEY: True})` (API 0.2.23)
  says that the input is what the user typed, for example on the extension's
  own page. Without it the input of a plugin-scoped run counts as text somebody
  else wrote: the user's memory learns neither from it nor from the answer to
  it ([SECURITY.md](../../SECURITY.md#text-the-agent-reads-from-outside-fork-feature)).
  Leave it out for text that a script, a tool or another agent produced, such as
  a workflow step whose task holds an earlier step's output. Any value but
  `True` counts as absent, and no HTTP client can set it. An older host drops
  the key, so passing it needs no higher floor.
- `start(..., recursion_limit=None)` (API 0.2.18) is the run's step budget,
  the LangGraph recursion limit the web chat sends as `config.recursion_limit`
  (1000, `THREAD_RUN_RECURSION_LIMIT` in `frontend/src/core/threads/hooks.ts`).
  Without it a run gets the host default, `recursion_limit` in `config.yaml`
  (250) or its Settings → Run limits replacement, so a page that starts the
  same modes as the chat stops at a quarter of the chat's steps. Pass an
  integer from 1 to 100000; `bool`, any other type and any other value raise
  `AgentRunError(422)` before admission. The host sends it as the run's
  config, never its context, so it gets a chat run's rules: admission clamps
  it to `max_recursion_limit`, the Settings → Run limits step limit (which
  only applies to runs that ask for none) does not change it, and a Double
  Plus Ultracode run (`context["mode"] == "double_ultracode"`) has no step
  limit whatever it asks. The run record keeps the request, so a queued input
  that `dispatch_input` starts after the run asks for the same budget.
  `resume(..., recursion_limit=None)` takes the same argument: LangGraph
  reads each invocation's budget from that invocation's config and keeps
  none in the checkpoint, so a resumed run gets the host default unless the
  resume asks again, as the chat's does. Declare `@extension(api="0.2.18")`
  when you pass it, because an older host's `start` and `resume` reject the
  keyword.
- `get(thread_id, run_id)` returns an `AgentRun` with IDs, status, originating
  assistant, stop reason and, since API 0.2.17, `error`: the error the host
  recorded on the run, set when it ended with status `error` (for example the
  delivery check's or the step limit's message, the text of the run's stream
  `error` event), `None` when the host recorded none. `start`, `resume`,
  `wait` and `dispatch_input` return the same `AgentRun`. Show `error` as
  text instead of a generic "the run failed"; it can hold paths and other
  model-influenced text. An `AgentRun` from a contract older than 0.2.17 has no such field, so
  an extension that still loads on an older host reads it with
  `getattr(run, "error", None)`. It follows the normal owner-scoped run API.
- `wait(thread_id, run_id, timeout=60)` returns an `AgentRun` once the run store
  commits a pause or terminal status and the worker has finished its cleanup, such
  as the finalization of a scheduled goal. The live `get()` view can show a pause
  earlier. For tool approvals, the store commits the approval request ID and
  pause together. After `wait()` returns `waiting_for_input`, you can submit
  the matching response immediately. Another caller can still claim the slot.
  The timeout must be positive and at most 3600 seconds. Timing out or cancelling
  the wait leaves the Agent run active. Call `cancel` explicitly to stop it.
- `get_state(thread_id)` returns the latest normal thread-state projection,
  including values, next nodes and interrupt information. This is **mutable
  thread state**, not a snapshot permanently associated with a run ID. Context
  compaction replaces its `values.messages` with a short tail, so do not build
  a conversation view from it; use `list_messages`.
- `list_messages(thread_id, before_seq=None, limit=50)` (API 0.2.16) pages the
  thread's **durable message feed** backwards: the rows
  `GET /api/threads/{thread_id}/messages/page` returns to the chat. The feed is
  append-only, so it keeps every turn a compaction removed from the
  checkpoint. It returns `{"data": [...], "has_more": bool,
  "next_before_seq": int | None}` with the rows oldest first. Each row has
  `thread_id`, `run_id`, `seq`, `event_type` (`llm.human.input`,
  `llm.ai.response` or `llm.tool.result`), `category`, `content` (the
  message's `model_dump()`, with tool-call arguments and tool results whole),
  `metadata` (assistant rows carry `model`, `provider`, `usage`, token counts
  and `latency_ms`), `created_at` and `feedback`. Rows can hold whole files a
  tool read or wrote, so send a browser page only the fields it shows.

  The host applies the chat's visibility rules: middleware rows, subagent
  answers, and superseded or edit-replayed runs are left out. Rows the chat
  hides on the client are still there: `hide_from_ui` messages and subagent
  tool results (`metadata.caller` starting with `subagent:`). For the next
  older page, pass `next_before_seq` back as `before_seq`. Take it from the
  page, not from the rows you kept after filtering, and never infer missing
  rows from `seq`, which is thread-global and skips the numbers of trace rows.
  `limit` is an integer from 1 to 200 and `before_seq` a positive integer or
  `None`; anything else, `bool` included, raises `AgentRunError(422)` before
  the read. It needs `runs:read` and an owned thread, like the route.

  Keep a fallback: with `run_events.backend: memory` the feed is empty after a
  restart, and a host without a SQL database answers 503, as the chat's own
  page route does. Declare `@extension(api="0.2.16")`, or look the method up
  with `getattr` so an older host keeps working.
- `resume(thread_id, resume, idempotency_key=None, recursion_limit=None)`
  submits an explicit LangGraph interrupt response through ordinary admission.
  It never decides whether a pending action should be approved. A resume is a
  new invocation with its own step budget (`recursion_limit`, above).
- `cancel(thread_id, run_id)` requests the normal interrupt action and preserves
  checkpoints. A remote worker may acknowledge before cancellation completes;
  use `wait`/`get` to observe the final status.

Run operations use keyword-only arguments. Input and context are detached JSON objects,
limited to 256 KiB each. Idempotency keys are 1–200 characters. Action/tool handles
automatically scope keys to the registered plugin namespace; contributed routes
use `require_agent_runs(request).for_plugin("example.team")` for the same isolation.
A scoped handle cannot be rebound to another plugin. Gateway additionally scopes
keys to the user and thread. Callers may use colons in their local keys.
Reusing a key with different input is a conflict under existing admission rules.
`AgentRunError.status_code` exposes normal HTTP-equivalent rejection categories,
including denied permissions, missing resources, conflicts, and invalid input.
Unified backend actions preserve these statuses in their HTTP response.

`wait` polls immediately, then backs off from 0.25 seconds to a four-second cap.
The caller's timeout bounds the entire wait, including authorization and polling.

A completed graph invocation can have run status `success` while paused at a
LangGraph interrupt. This matches existing Gateway semantics: inspect the returned
thread state's `next`/`interrupts` before treating success as completed work.
Do not automatically resume or approve merely because a wait returned.

## Service-owned handoffs and lifetime

A trusted plugin service may retain a handle handed to it by an authenticated
action/tool and use it after that handler returns. For an A-to-B handoff, wait
for A, inspect its state and pending interrupts, apply the plugin's policy, then
create B's thread and pass the selected result as B's human input. The plugin
owns its task lifecycle, supervision, concurrency limits, retry policy, and any
durable workflow state. Action/tool handlers retain their existing 30-second
execution limit; long work belongs in a supervised plugin service.

Handles contain no cookies or bearer tokens. They delegate the original user's
permission ceiling for this process lifetime rather than storing the request.
Every operation reloads the session user, rejects deletion/password-reset token
version changes or incomplete setup, intersects current route permissions with
the original grant, and checks thread ownership. Agent/model admission uses that
fresh user. Local auth-disabled grants stop working when that mode is disabled.
Gateway revokes all handles before draining runs at shutdown.

The handle is not serializable and cannot survive a restart. Persist thread/run
IDs and workflow progress, then reacquire a capability from a newly authenticated
request to continue. Existing run/checkpoint durability and orphan recovery remain
the host's responsibility. The original route-permission ceiling cannot widen; Agent/model/tool policy
still evaluates the current user. Do not expose a retained handle to other users.

### Immutable file review and run configuration evidence

`AgentRuns.configuration_evidence(thread_id, run_id)` returns host-owned proof
recorded from actual Agent assembly before graph execution and bound to the run.
It includes actual model, safe numeric parameters and keyed versions of instructions,
model configuration, tools, Skills and policies. No raw secrets are exposed.
Missing evidence fails closed; the declarative revision remains a separate preflight
guard. Evidence describes assembly-time configuration, not external service state.

`AgentRuns.read_artifact(thread_id, path)` authorizes a bounded (2 MiB) regular
output-file snapshot, rejects symlink traversal, and reserves the thread against
concurrent runs/edits while reading off-loop. The workflow extension stores those
bytes append-only with SHA-256, approves exact versions, and serves preview and
approved consumer reads from the same snapshot (16 KiB chunks). File versions are
owner/workflow scoped; consumers cannot use an unapproved version. See the workflow
extension README for limits and `captureArtifact` / `readArtifact` examples.
