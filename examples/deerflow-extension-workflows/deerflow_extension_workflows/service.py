"""Supervised workflow service using only the public AgentRuns capability."""

import asyncio
import copy
import hashlib
import json
import logging
import os
import re
import sys
import tempfile
import time
import uuid
from pathlib import Path

from deerflow_extension_api import AgentRunError, WorkspaceSnapshot
from deerflow_extension_api.plugins import ToolContext
from jsonschema import Draft202012Validator
from jsonschema.exceptions import SchemaError

from .artifacts import Artifacts
from .cluster import Cluster
from .constants import NAMESPACE as NAMESPACE
from .delivery import Delivery
from .lifecycle import Lifecycle
from .postgres import LeaseLost
from .recovery import RECOVERY_VERSION, Recovery
from .store import TERMINAL, RecordLimit, Store
from .ultracode import MODE_DOUBLE, MODES, SIZE_WARNING_AGENTS, run_limits

#: Keep equal to worker.MAX_FRAME.
FRAME = 2 * 1024 * 1024
TURN_LIMIT = 10000
AGENT_TASK_BYTES = 16000
AGENT_OUTPUT_BYTES = 12000
#: The script's return value, as JSON.
RESULT_BYTES = 12000
SCHEMA_BYTES = 4000
#: Re-asks after a schema mismatch, each under a new attempt identity.
MAX_REASKS = 2
PHASE_LIMIT = 64
#: One frame: the worker's 128 log()/phase() messages plus its 64 outstanding calls.
FRAME_MESSAGES = 128 + 64
#: A log() line, measured as ASCII-escaped JSON; a phase() title, in UTF-8.
LOG_BYTES = 160
PHASE_BYTES = 80
#: Shape of a model name, for agent({model}) and the conversation's own model.
MODEL_NAME = re.compile(r"[A-Za-z0-9._:/@+-]{1,200}")
#: Sent with every Plus and Double Plus Ultracode agent task. Children cannot answer an
#: interrupt (a question fails the step) and an answer over
#: AGENT_OUTPUT_BYTES fails the step.
RUN_NOTE = (
    "You run unattended inside a background workflow: nobody can answer questions, so never ask for clarification; "
    "make reasonable assumptions and state them. Keep your final answer under 8,000 characters (1,500 if it is mostly "
    "non-Latin text such as Chinese): summarize instead of pasting raw logs or whole files."
)
#: First and longest wait between two status polls of one running child.
POLL_SECONDS = (0.02, 1.0)
#: Copies and merges of a conversation's workspace are bounded file IO, not admission.
WORKSPACE_SECONDS = 120
#: Appended to the store's record-limit error wherever it ends a workflow.
RECORD_ADVICE = "use fewer agents or shorter tasks and answers"
WORKSPACE_MODES = {"off": ("isolated",), "read": ("isolated", "snapshot"), "write": ("isolated", "snapshot", "merge")}
logger = logging.getLogger(__name__)


def encoded(value, limit=FRAME - 1):
    raw = json.dumps(value, ensure_ascii=True, allow_nan=False, sort_keys=True)
    if len(raw.encode("utf-8")) > limit:
        raise ValueError("JSON byte limit exceeded")
    return raw


def identity(value):
    return hashlib.sha256(encoded(value).encode()).hexdigest()


def text(value, limit):
    if not isinstance(value, str) or not value.strip() or len(value.encode("utf-8")) > limit:
        raise ValueError("Invalid text or UTF-8 byte limit")
    return value


def clipped(value, limit, size):
    """Progress text within `limit` as `size` measures it, cut with '...' when longer; None when there is none.

    Progress is advisory: a long or empty log() or phase() must never end a workflow.
    """
    if not isinstance(value, str) or not value.strip():
        return None
    if size(value) <= limit:
        return value
    value = value[:limit]
    while size(value + "...") > limit:
        value = value[:-1]
    return value + "..."


def pending_input(messages):
    # Any unanswered human-input artifact in this one-step conversation stops the script.
    return any(isinstance(m.get("artifact"), dict) and isinstance(m["artifact"].get("human_input"), dict) and m["artifact"]["human_input"].get("kind") == "human_input_request" for m in messages if m.get("type", m.get("role")) == "tool")


def project(record, detail=True):
    result = {
        key: record[key]
        for key in (
            "id",
            "status",
            "created_at",
            "script_hash",
            "args_hash",
            "limits",
            "error",
        )
    }
    result["run_id"] = record["id"]
    result.update(
        fingerprint=record["fingerprint"],
        definition=record.get("definition"),
        configuration_revision=record.get("configuration_revision"),
        mode=record.get("mode"),
        phases=copy.deepcopy(record.get("phases", [])),
        launched_from_conversation=bool(record.get("origin_thread_id")),
    )
    if detail:
        result.update(
            checkpoints=copy.deepcopy(record.get("checkpoints", [])),
            artifacts=copy.deepcopy(record.get("artifacts", [])),
            pause_expires_at=record.get("pause_expires_at"),
            script=record["script"],
            args=record["args"],
            logs=list(record["logs"]),
            result=record.get("result"),
            steps=[
                {
                    k: v
                    for k, v in step.items()
                    if k
                    not in (
                        "input",
                        "output",
                        "configuration_evidence",
                        "input_artifacts",
                        "workspace_base",
                    )
                }
                for step in record["steps"]
            ],
        )
    # Larger fan-outs can outgrow one 60 KiB read (the model-tool result cap is
    # 64 KiB): keep the newest steps and logs and say how many were left out.
    for key in ("steps", "logs", "phases"):
        items = result.get(key)
        while items and len(encoded(result, 1 << 30).encode("utf-8")) > 60 * 1024:
            dropped = max(1, len(items) // 8)
            del items[:dropped]
            result[f"{key}_omitted"] = result.get(f"{key}_omitted", 0) + dropped
    encoded(result, 60 * 1024)
    return result


class Workflows(Cluster, Recovery, Lifecycle, Artifacts, Delivery):
    def __init__(self, config):
        self.config = config
        self.clustered = bool(config.get("storage_url"))
        self.holder_id = uuid.uuid4().hex
        self.heartbeats = {}
        self.store = None
        self.available = False
        self.workers = {}
        self.processes = {}
        self.entries = {}
        self.admissions = set()
        self.launch_lock = asyncio.Lock()
        self.control_lock = asyncio.Lock()
        self.write_lock = asyncio.Lock()
        self.global_slots = asyncio.Semaphore(config["global_concurrency"])
        self.deliveries = {}
        self.delivery_rearm = {}
        self.lockfile = None
        # Host capability restoring captured session authority; None on hosts
        # without delegated restore (unattended recovery then stays manual).
        self.agent_runs_restore = None
        self.recovery_scan = None

    async def start(self, deps):
        def initialize():
            import fcntl

            path = Path(self.config["storage_path"])
            path.parent.mkdir(parents=True, exist_ok=True)
            lock = None if self.clustered else path.with_suffix(path.suffix + ".lock").open("a+b")
            try:
                if self.clustered:
                    from .postgres import PostgresStore

                    store = PostgresStore(self.config["storage_url"], self.holder_id, self.config)
                else:
                    fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
                    store = Store(path)
                    store.interrupt_unfinished()
                # Include worker code and engine version in the conservative
                # replay compatibility guard; upgrades never silently replay.
                from importlib.metadata import version

                signature = hashlib.sha256()
                for name in (
                    "constants.py",
                    "worker.py",
                    "service.py",
                    "recovery.py",
                    "lifecycle.py",
                    "artifacts.py",
                    "cluster.py",
                    "postgres.py",
                ):
                    signature.update(Path(__file__).with_name(name).read_bytes())
                signature.update(version("quickjs").encode())
                return lock, store, signature.hexdigest()
            except BaseException:
                if lock:
                    lock.close()
                raise

        self.lockfile, self.store, self.runtime_version = await asyncio.to_thread(initialize)
        self.agent_runs_restore = getattr(deps, "agent_runs_restore", None)
        if self.clustered and deps is not None:
            from sqlalchemy import text as sql_text

            if deps.session_factory is None:
                raise ValueError("Cluster workflows require the host PostgreSQL session factory")
            async with deps.session_factory() as session:
                if session.get_bind().dialect.name != "postgresql":
                    raise ValueError("Cluster workflows require host PostgreSQL persistence")
                host_identity = tuple((await session.execute(sql_text("SELECT current_database(),current_schema(),inet_server_addr()::text,inet_server_port()"))).one())
            if host_identity != await asyncio.to_thread(self.store.database_identity):
                raise ValueError("Workflow and host must share the same PostgreSQL database and schema")
        self.available = True
        if not self.clustered:
            # Single-Gateway stores may hold recoverable records whose owner
            # minted an unattended-recovery grant before the restart. Clustered
            # stores coordinate through leases and stay on the manual path.
            self.recovery_scan = asyncio.create_task(self.recover_granted_workflows())

    async def stop(self):
        async with self.launch_lock:
            self.available = False
            scan = self.recovery_scan
            self.recovery_scan = None
            for entry in self.entries.values():
                entry["suspending"] = entry["record"]["status"] != "cancelling"
                entry["cancel"].set()
            workers = list(self.workers.values())
        # Admissions waiting for launch_lock see unavailable; committed admissions
        # held the lock through worker publication and are included above.
        if self.admissions:
            await asyncio.gather(*list(self.admissions), return_exceptions=True)
        if workers:
            await asyncio.gather(*workers, return_exceptions=True)
        if scan is not None:
            scan.cancel()
            try:
                await scan
            except asyncio.CancelledError:
                pass
            except Exception:
                logger.exception("Workflow recovery scan failed during shutdown")
        # Deliveries stay pending in the store; the next session re-arms them.
        if self.deliveries:
            deliveries = list(self.deliveries.values())
            for delivery in deliveries:
                delivery.cancel()
            await asyncio.gather(*deliveries, return_exceptions=True)
        if self.heartbeats:
            heartbeats = list(self.heartbeats.values())
            for heartbeat in heartbeats:
                heartbeat.cancel()
            await asyncio.gather(*heartbeats, return_exceptions=True)
            self.heartbeats.clear()
        if self.lockfile:
            await asyncio.to_thread(self.lockfile.close)
            self.lockfile = None

    async def wait_idle(self, run_id):
        worker = self.workers.get(run_id)
        if worker:
            await asyncio.shield(worker)

    def owner(self, context):
        if not self.available or context.settings.get("enabled") is not True:
            raise ValueError("Workflow service unavailable or disabled")
        return context.principal.user_id

    @staticmethod
    def _revoke_grant(record):
        # Withdraw the owner's standing recovery authority with the record, so
        # the next delegated operation fails closed. A live supervisor defers
        # this until its cleanup of already-admitted children finishes, since
        # that cleanup is itself an authorized use of the handle.
        grant = record.get("grant")
        if isinstance(grant, dict):
            grant["revoked"] = True

    async def save(self, owner, record):
        # SQLite commits survive cancellation of to_thread. Keep the lock and
        # observe the new revision before propagating cancellation to cleanup.
        task = asyncio.create_task(self.save_drained(owner, record))
        try:
            await asyncio.shield(task)
        except asyncio.CancelledError:
            while not task.done():
                try:
                    await asyncio.wait({task})
                except asyncio.CancelledError:
                    continue
            if not task.cancelled():
                task.exception()
            raise

    async def save_drained(self, owner, record):
        async with self.write_lock:
            try:
                record["revision"] = await asyncio.to_thread(self.store.put, owner, copy.deepcopy(record))
            except LeaseLost:
                entry = self.entries.get(record["id"])
                if entry:
                    entry["lease_lost"] = True
                    entry["cancel"].set()
                raise

    async def launch(self, payload, context):
        owner = self.owner(context)
        if context.agent_runs is None:
            raise ValueError("Session-bound AgentRuns required; PAT/internal callers unsupported")
        if set(payload) - {"request_id", "script", "args", "definition", "unattended_recovery"}:
            raise ValueError("Unexpected launch fields")
        unattended = payload.get("unattended_recovery", False)
        if type(unattended) is not bool:
            raise ValueError("unattended_recovery must be boolean")
        grant = None
        if unattended:
            capture = getattr(context.agent_runs, "capture_authority", None)
            captured = capture() if callable(capture) else None
            if isinstance(context, ToolContext) or context.interaction != "session" or captured is None:
                raise ValueError("Unattended recovery requires a session-authenticated launch")
            grant = {
                "authority": captured,
                "expires_at": time.time() + self.config["pause_timeout_seconds"],
                "revoked": False,
                "version": 1,
            }
        definition = payload.get("definition")
        if definition is not None:
            if "script" in payload or not isinstance(definition, dict):
                raise ValueError("Choose a script or an exact definition version")
            definition = await self.get_definition(definition, context)
            script = definition.pop("script")
        else:
            script = payload.get("script")
        # These reasons reach the lead (the launch tool returns a refusal as its
        # result), so they name the field and the limit it has to fit.
        try:
            encoded(text(script, 16000), 16000)
        except ValueError:
            raise ValueError("script must be non-empty text of at most 16,000 bytes once JSON-encoded (quotes, newlines and non-ASCII characters take extra bytes)") from None
        request_id = text(payload.get("request_id"), 128)
        args = copy.deepcopy(payload.get("args", {}))
        if not isinstance(args, dict):
            raise ValueError("args must be a JSON object")
        try:
            encoded(args, 4000)
        except ValueError:
            raise ValueError("args must be valid JSON of at most 4,000 bytes") from None
        limits = {
            k: self.config[k]
            for k in (
                "concurrency",
                "global_concurrency",
                "max_workflows",
                "max_workflows_per_owner",
                "admission_timeout_seconds",
                "max_calls",
                "timeout_seconds",
                "pause_timeout_seconds",
                "cpu_seconds",
                "memory_bytes",
            )
        }
        # A Plus or Double Plus Ultracode run may lower its own agent limits (the
        # user's Settings); run_limits clamps them to the operator values above,
        # and drops the wall clock for Double Plus.
        tool_launch = isinstance(context, ToolContext)
        options = context.run_options if tool_launch else {}
        per_run = run_limits(options, self.config) if tool_launch else None
        if per_run is not None:
            limits.update(per_run)
        # What the conversation chose, sent by the composer with the same
        # options (a tool sees nothing else of its run). Browser input: a value
        # that does not fit is ignored, and the host still authorizes the model.
        model = options.get("model")
        model = model if isinstance(model, str) and MODEL_NAME.fullmatch(model) else None
        script_hash = hashlib.sha256(script.encode()).hexdigest()
        args_hash = identity(args)
        fingerprint = identity(
            {
                "script_hash": script_hash,
                "args_hash": args_hash,
                "limits": limits,
                "agents": sorted(self.config["agents"]),
                "definition": definition,
            }
        )
        record = {
            "id": uuid.uuid4().hex,
            "recovery_version": RECOVERY_VERSION,
            "runtime_version": self.runtime_version,
            "journal": [],
            "definition": definition,
            "configuration_revision": await context.agent_runs.configuration_revision(assistant_ids=sorted(self.config["agents"]), durable=True) if hasattr(context.agent_runs, "configuration_revision") else None,
            "operator_revision": identity({**self.config, "agents": sorted(self.config["agents"])}),
            "checkpoints": [],
            "artifacts": [],
            "request_id": request_id,
            "fingerprint": fingerprint,
            "script_hash": script_hash,
            "args_hash": args_hash,
            "script": script,
            "args": args,
            "limits": limits,
            "created_at": time.time(),
            "status": "queued",
            "error": None,
            "steps": [],
            "logs": [],
            "result": None,
            "grant": grant,
            "mode": options.get("mode") if per_run is not None else None,
            # Defaults for every run started on this workflow's behalf: its
            # agents (step) and the result turn (delivery.py).
            "model": model,
            "internet_enabled": False if options.get("internet_enabled") is False else None,
            "phases": [],
            # The conversation that launched it: where the result is posted, the
            # workspace a step may copy, and the parent its child threads link to.
            "origin_thread_id": context.thread_id if tool_launch else None,
        }
        await self.resume_deliveries(owner, context.agent_runs)
        # SQLite threads survive caller cancellation. Retain a service-owned task
        # through commit AND supervisor publication, shielding only the caller's wait.
        admission = asyncio.create_task(self.admit(owner, record, context))
        self.admissions.add(admission)
        admission.add_done_callback(self.admission_finished)
        admitted = await asyncio.shield(admission)
        if limits["max_calls"] > SIZE_WARNING_AGENTS:
            admitted = {
                **admitted,
                "advisory": f"This workflow may start up to {limits['max_calls']} agents ({limits['concurrency']} at once). Large workflows cost more; there is no hard monetary budget.",
            }
        return admitted

    def admission_finished(self, task):
        self.admissions.discard(task)
        if not task.cancelled():
            error = task.exception()
            if error is not None:
                logger.error(
                    "Workflow background action failed (%s); inspect retained workflow and child records",
                    type(error).__name__,
                )

    async def admit(self, owner, record, context):
        async with self.launch_lock:
            self.owner(context)
            request_id, fingerprint = record["request_id"], record["fingerprint"]
            current = [e for e in self.entries.values() if e["owner"] == owner]
            # Capacity admission happens before persist, but matching retries bypass it.
            retry = await asyncio.to_thread(self.store.by_request, owner, request_id)
            if retry:
                if retry["fingerprint"] != fingerprint:
                    raise ValueError("request_id already used with different script or arguments")
                return {"run_id": retry["id"], "status": retry["status"]}
            if len(self.entries) >= self.config["max_workflows"] or len(current) >= self.config["max_workflows_per_owner"]:
                raise ValueError("Active workflow limit")
            record, created = await asyncio.to_thread(self.store.create, owner, record)
            if created:
                if record.get("origin_thread_id") and self.config["deliver_results"]:
                    # Before publication, so the supervisor cannot finish first.
                    await asyncio.to_thread(self.store.delivery_create, owner, record["id"], record["origin_thread_id"])
                self.publish(self.new_entry(owner, record, context.agent_runs))
            return {"run_id": record["id"], "status": record["status"]}

    def new_entry(self, owner, record, runs):
        return {
            "owner": owner,
            "record": record,
            "runs": runs,
            "cancel": asyncio.Event(),
            "tasks": set(),
            "slots": asyncio.Semaphore(record["limits"]["concurrency"]),
            "fault": None,
        }

    def publish(self, entry):
        run_id = entry["record"]["id"]
        self.entries[run_id] = entry
        if self.clustered:
            self.heartbeats[run_id] = asyncio.create_task(self.follow_lease(entry))
        task = asyncio.create_task(self.execute(entry))
        self.workers[run_id] = task
        task.add_done_callback(lambda t: self.worker_finished(run_id, t))

    def worker_finished(self, run_id, task):
        heartbeat = self.heartbeats.pop(run_id, None)
        if heartbeat:
            heartbeat.cancel()
        self.workers.pop(run_id, None)
        self.entries.pop(run_id, None)
        if not task.cancelled() and task.exception() is not None:
            logger.error(
                "Workflow %s supervisor failed (%s); inspect retained child records",
                run_id,
                type(task.exception()).__name__,
            )

    async def get(self, payload, context):
        owner = self.owner(context)
        await self.resume_deliveries(owner, context.agent_runs)
        record = await asyncio.to_thread(self.store.get, owner, text(payload.get("run_id"), 64))
        return {**project(record), "delivery": await asyncio.to_thread(self.store.delivery, owner, record["id"])}

    async def list(self, payload, context):
        owner = self.owner(context)
        await self.resume_deliveries(owner, context.agent_runs)
        records = await asyncio.to_thread(self.store.list, owner)
        return {"runs": [project(r, False) for r in records], "limit": 20}

    async def cancel(self, payload, context):
        task = asyncio.create_task(self.apply_cancel(payload, context))
        self.admissions.add(task)
        task.add_done_callback(self.admission_finished)
        return await asyncio.shield(task)

    async def apply_cancel(self, payload, context):
        # Serialize against recovery publication. A recovered record cannot be
        # published after a concurrent cancellation has committed.
        async with self.launch_lock:
            owner = self.owner(context)
            run_id = text(payload.get("run_id"), 64)
            record = await asyncio.to_thread(self.store.get, owner, run_id)
            entry = self.entries.get(run_id)
            if self.clustered and record["status"] not in TERMINAL:
                await self.remote_command(owner, record, context, {"kind": "cancel"})
                return {"run_id": run_id, "status": "cancelling"}
            if self.clustered and record["status"] == "recoverable":
                return await self.cancel_recovered(owner, run_id, context)
            if entry:
                entry["cancel"].set()
                entry["suspending"] = False
                if entry["record"]["status"] not in TERMINAL:
                    entry["record"]["status"] = "cancelling"
                # Defer revocation to the supervisor's cleanup: the delegated
                # handle is the authorized path that cancels children this
                # workflow already admitted, and revoking now would 403 that
                # cleanup into needs_reconciliation.
                entry["revoke_grant_on_finish"] = True
                await self.save(owner, entry["record"])
                return {"run_id": run_id, "status": "cancelling"}
            if record["status"] == "recoverable":
                if context.agent_runs is None:
                    raise ValueError("Session-bound AgentRuns required")
                record["status"] = "cancelling"
                self._revoke_grant(record)
                await self.save(owner, record)
                for row in record["steps"]:
                    if row.get("run_id") and row["status"] != "completed":
                        await self.cancel_child(context.agent_runs, row)
                uncertain = any(s["status"] not in ("completed", "queued", "cancelled") for s in record["steps"])
                record.update(
                    status="needs_reconciliation" if uncertain else "cancelled",
                    error="Inspect uncertain child effects" if uncertain else None,
                )
                await self.save(owner, record)
            return {"run_id": run_id, "status": record["status"]}

    async def delete(self, payload, context):
        owner = self.owner(context)
        run_id = text(payload.get("run_id"), 64)
        if run_id in self.entries:
            raise ValueError("Workflow is still cleaning up")
        await asyncio.to_thread(self.store.delete, owner, run_id)
        return {"deleted": True}

    async def step(self, entry, message, *, replay=False, phase=None):
        owner, record, runs = entry["owner"], entry["record"], entry["runs"]
        payload = message.get("payload")
        response = {"id": message["id"]}
        row = None
        try:
            if not isinstance(payload, dict) or not {"stepId", "agentRef", "task"} <= set(payload) or set(payload) - {"stepId", "agentRef", "task", "artifacts", "schema", "model", "workspace"}:
                raise ValueError("agent requires stepId, agentRef, task")
            step_id = text(payload["stepId"], 80)
            if not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", step_id):
                raise ValueError("stepId must contain ASCII letters, digits, underscores or hyphens")
            if payload["agentRef"] not in self.config["agents"]:
                raise ValueError("Agent reference not permitted by operator")
            schema = payload.get("schema")
            if schema is not None:
                if not isinstance(schema, dict):
                    raise ValueError("schema must be a JSON Schema object")
                encoded(schema, SCHEMA_BYTES)
                try:
                    Draft202012Validator.check_schema(schema)
                except SchemaError:
                    raise ValueError("schema is not a valid JSON Schema") from None
            # The host authorizes model:use for this name at child admission,
            # exactly as for task(model=...); this only bounds the string.
            model = payload.get("model")
            if model is not None and (not isinstance(model, str) or not MODEL_NAME.fullmatch(model)):
                raise ValueError("model must be a configured model name")
            workspace = payload.get("workspace", "isolated")
            if workspace not in ("isolated", "snapshot", "merge"):
                raise ValueError("workspace must be isolated, snapshot or merge")
            if workspace not in WORKSPACE_MODES[self.config["shared_workspace"]]:
                raise ValueError(f"The operator does not allow workspace '{workspace}'")
            origin = record.get("origin_thread_id")
            if workspace != "isolated" and not origin:
                raise ValueError("A shared workspace needs a workflow launched from a conversation")
            versions = payload.get("artifacts", [])
            if not isinstance(versions, list) or len(versions) > 16 or any(not isinstance(v, str) for v in versions):
                raise ValueError("artifacts must contain at most 16 version IDs")
            references = []
            for version in versions:
                if not self.approved_artifact(record, version):
                    raise ValueError("File version has not been approved")
                info, _ = await asyncio.to_thread(self.store.artifact, owner, record["id"], version)
                references.append(
                    {
                        "run_id": record["id"],
                        **{k: info[k] for k in ("version", "sha256", "name", "size")},
                    }
                )
            task = payload["task"]
            # An Ultracode child runs unattended and its answer has a
            # hard size limit; without saying so, a clarifying question or a long
            # report fails the step (and, uncaught, the whole workflow).
            extras = {"run_note": RUN_NOTE} if record.get("mode") in MODES else {}
            if references:
                extras.update(
                    approved_artifacts=references,
                    artifact_instruction="Read these exact versions using read_workflow_artifact (run_id, version, offset). Follow next_offset until null. Do not use source file paths.",
                )
            if schema is not None:
                extras.update(output_schema=schema, output_instruction="Reply with only a JSON value that matches output_schema: no prose and no code fence.")
            if workspace != "isolated":
                extras["workspace_note"] = "Your /mnt/user-data/workspace and uploads start as a copy of the launching conversation's." + (
                    " When you finish, your changes to workspace and outputs are merged back into it; change only the files your task names." if workspace == "merge" else " Your changes stay in this copy."
                )
            if extras:
                task = {"task": task, **extras}
            # Stable identity/input are recorded BEFORE thread creation or run admission.
            thread_id = "workflow-" + identity([record["id"], step_id])[:32]
            message_id = "workflow-" + identity([record["id"], step_id, 1])[:32]
            input = {
                "messages": [
                    {
                        "role": "user",
                        "id": message_id,
                        "content": encoded(task, AGENT_TASK_BYTES),
                    }
                ]
            }
            existing = next((s for s in record["steps"] if s["step_id"] == step_id), None) if replay else None
            if existing:
                row = existing
                if row["input"] != input or row["agent_ref"] != payload["agentRef"] or row.get("model") != model or row.get("workspace", "isolated") != workspace:
                    raise ValueError("Recovery step input changed")
                if row["status"] == "completed":
                    response["value"] = self.step_result(row)
                    return response
                if row["status"] not in ("queued", "running"):
                    raise ValueError("Child outcome requires reconciliation")
            # Revalidate after file IO; validation and reservation must not yield.
            if not existing:
                if any(s["step_id"] == step_id for s in record["steps"] + record.get("checkpoints", []) + record.get("artifacts", [])):
                    raise ValueError("Step ID already used")
                if len(record["steps"]) >= record["limits"]["max_calls"]:
                    entry["fault"] = "Total Agent call limit"
                    raise ValueError(entry["fault"])
                row = {
                    "step_id": step_id,
                    "attempt": 1,
                    "agent_ref": payload["agentRef"],
                    "thread_id": thread_id,
                    "run_id": None,
                    "status": "queued",
                    "input": input,
                    "input_artifacts": references,
                    "idempotency_key": f"{record['id']}:{message_id}:1",
                }
                for key, value in (("model", model), ("schema", schema), ("phase", phase)):
                    if value is not None:
                        row[key] = value
                if workspace != "isolated":
                    row["workspace"] = workspace
                record["steps"].append(row)
                if len(record["steps"]) == SIZE_WARNING_AGENTS + 1 and len(record["logs"]) < self.config["max_logs"]:
                    record["logs"].append(f"Size advisory: more than {SIZE_WARNING_AGENTS} agents started; large workflows cost more.")
                await self.save(owner, record)
            message_id = row.get("message_id", message_id)
            async with entry["slots"], self.global_slots, self.cluster_slot(entry, row):
                if entry["cancel"].is_set() or entry["fault"]:
                    row["status"] = "cancelled"
                    raise ValueError("Workflow stopping")
                if record.get("configuration_revision") is not None:
                    try:
                        await self.check_configuration(entry)
                    except Exception:
                        entry["fault"] = "Agent configuration changed or unavailable"
                        row["status"] = "failed"
                        if row.get("run_id") is None:
                            row["admission_rejected"] = True
                        raise
                if row["status"] == "queued":
                    row["status"] = "creating_thread"
                    await self.save(owner, record)
                    # Never cancel these awaits just because a workflow cancel was requested.
                    # Keep tracking the response so an admitted child cannot disappear.
                    async with asyncio.timeout(self.config["admission_timeout_seconds"]):
                        await runs.create_thread(
                            assistant_id=payload["agentRef"],
                            thread_id=thread_id,
                            metadata={"title": f"Workflow {record['id'][:8]} / {step_id}"},
                            # Links the child to its conversation for spend roll-up.
                            **({"parent_thread_id": origin} if origin else {}),
                        )
                    if workspace != "isolated" and "workspace_base" not in row:
                        try:
                            async with asyncio.timeout(WORKSPACE_SECONDS):
                                snapshot = await runs.copy_workspace(source_thread_id=origin, thread_id=thread_id)
                        except TimeoutError:
                            # Nothing was admitted: a plain failure, not an uncertain admission.
                            row.update(status="failed", admission_rejected=True)
                            raise ValueError("Copying the conversation workspace timed out") from None
                        row["workspace_base"] = {
                            "source_thread_id": snapshot.source_thread_id,
                            "files": dict(snapshot.files) if workspace == "merge" else {},
                            "count": len(snapshot.files),
                        }
                        await self.save(owner, record)
                    if entry["cancel"].is_set():
                        row["status"] = "cancelled"
                        raise ValueError("Workflow stopping")
                    row["status"] = "admitting"
                    await self.save(owner, record)
                    run = await self.start_child(entry, row, input, model)
                    row.update(
                        run_id=run.run_id,
                        status="running",
                        effective_assistant_id=run.assistant_id,
                    )
                    await self.save(owner, record)
                else:
                    run = await runs.get(thread_id=thread_id, run_id=row["run_id"])
                while True:
                    # Each poll is a fully authorized host call: back off per attempt,
                    # quick for short agents and at most once a second for long ones.
                    delay = POLL_SECONDS[0]
                    while True:
                        if entry["cancel"].is_set() or entry["fault"]:
                            if not entry.get("lease_lost"):
                                await self.cancel_child(runs, row, **({"record": record} if self.clustered else {}))
                            raise ValueError("Workflow stopping")
                        async with asyncio.timeout(5):
                            run = await runs.get(thread_id=thread_id, run_id=run.run_id)
                        if run.status not in ("pending", "running"):
                            break
                        # A stopping workflow sets cancel: wake for it at once instead
                        # of sleeping the whole (longer) interval.
                        try:
                            async with asyncio.timeout(delay):
                                await entry["cancel"].wait()
                        except TimeoutError:
                            pass
                        delay = min(POLL_SECONDS[1], delay * 1.5)
                    row.update(child_status=run.status, stop_reason=run.stop_reason)
                    async with asyncio.timeout(5):
                        state = await runs.get_state(thread_id=thread_id)
                    messages = state.get("values", {}).get("messages", [])
                    if state.get("next") or state.get("interrupts") or pending_input(messages):
                        row["status"] = "waiting_input"
                        # A plain workflow stops for a person. An Ultracode run is
                        # unattended: only this step fails, so a script that catches
                        # the rejection keeps its other agents and their outputs.
                        if record.get("mode") not in MODES:
                            entry["fault"] = "waiting_input"
                        raise ValueError("Child requires input; workflow resume cannot answer child interrupts")
                    if run.status != "success":
                        row["status"] = "failed"
                        raise ValueError("Agent run did not succeed" + (f": {run.stop_reason}" if run.stop_reason else ""))
                    # Dynamic context keeps X on a hidden system reminder and moves
                    # the visible human input to X__user. Never anchor on the reminder
                    # or hidden memory; genuinely later human messages still conflict.
                    marker = next(
                        (
                            i
                            for i, m in enumerate(messages)
                            if m.get("type", m.get("role")) in ("human", "user")
                            and not m.get("additional_kwargs", {}).get("hide_from_ui")
                            and (m.get("id") in (message_id, f"{message_id}__user") or m.get("additional_kwargs", {}).get("run_id") == run.run_id)
                        ),
                        None,
                    )
                    if marker is None or any(m.get("type", m.get("role")) in ("human", "user") for m in messages[marker + 1 :]):
                        row["status"] = "result_conflict"
                        raise ValueError("Thread advanced before result collection")
                    answers = [m for m in messages[marker + 1 :] if m.get("type", m.get("role")) in ("ai", "assistant") and not m.get("tool_calls")]
                    if not answers:
                        raise ValueError("Agent completed without an answer")
                    content = answers[-1].get("content")
                    # A model that thinks or has tools answers in blocks: the answer
                    # is their text, never the thinking or its signature.
                    if isinstance(content, list):
                        content = "".join(b if isinstance(b, str) else b["text"] if isinstance(b, dict) and b.get("type") == "text" and isinstance(b.get("text"), str) else "" for b in content)
                    if isinstance(content, str):
                        try:
                            output = json.loads(content)
                        except ValueError:
                            output = content
                    else:
                        output = content
                    try:
                        encoded(output, AGENT_OUTPUT_BYTES)
                    except ValueError:
                        raise ValueError(f"Agent answer exceeded the {AGENT_OUTPUT_BYTES:,}-byte limit") from None
                    problem = None
                    if schema is not None:
                        problem = next(iter(sorted(Draft202012Validator(schema).iter_errors(output), key=lambda error: list(error.absolute_path))), None)
                    if problem is None:
                        break
                    if row["attempt"] > MAX_REASKS:
                        row["status"] = "failed"
                        raise ValueError(f"Output did not match the schema after {row['attempt']} attempts: {problem.message[:160]}")
                    # Re-ask on the same child thread under a new attempt identity,
                    # persisted before admission like the first attempt.
                    row["attempt"] += 1
                    message_id = "workflow-" + identity([record["id"], step_id, row["attempt"]])[:32]
                    reask = {
                        "messages": [
                            {
                                "role": "user",
                                "id": message_id,
                                "content": encoded(
                                    {
                                        "reask": "Your previous reply did not match output_schema.",
                                        "problem": problem.message[:500],
                                        "output_schema": schema,
                                        "output_instruction": "Reply again with only a JSON value that matches output_schema: no prose and no code fence.",
                                    },
                                    AGENT_TASK_BYTES,
                                ),
                            }
                        ]
                    }
                    row.update(status="admitting", run_id=None, message_id=message_id, idempotency_key=f"{record['id']}:{message_id}:{row['attempt']}")
                    await self.save(owner, record)
                    run = await self.start_child(entry, row, reask, model)
                    row.update(run_id=run.run_id, status="running")
                    await self.save(owner, record)
                # Evidence comes from the run's completed host assembly, never a
                # fresh read of mutable configuration after the Agent finishes.
                async with asyncio.timeout(5):
                    proof = await runs.configuration_evidence(thread_id=thread_id, run_id=run.run_id)
                if proof.get("run_id") != run.run_id or proof.get("thread_id") != thread_id or proof.get("source") != "host_assembly":
                    raise ValueError("Host configuration evidence does not match child run")
                row["configuration_evidence"] = proof
                row["configuration_version"] = proof["version"]
                if workspace == "merge" and "workspace_merge" not in row:
                    base = row["workspace_base"]
                    try:
                        async with asyncio.timeout(WORKSPACE_SECONDS):
                            merged = await runs.merge_workspace(thread_id=thread_id, into_thread_id=origin, base=WorkspaceSnapshot(source_thread_id=base["source_thread_id"], files=base["files"]))
                    except TimeoutError:
                        row["status"] = "failed"
                        raise ValueError("Merging the workspace back timed out; inspect the conversation's workspace") from None
                    row["workspace_merge"] = {
                        "applied": list(merged.applied)[:100],
                        "conflicts": list(merged.conflicts)[:100],
                        "skipped": list(merged.skipped)[:100],
                        "applied_count": len(merged.applied),
                        "conflict_count": len(merged.conflicts),
                        "skipped_count": len(merged.skipped),
                    }
                    # Only the merge needed the base: a wide merge fan-out must not
                    # carry every finished step's file hashes to the record limit.
                    base["files"] = {}
                # Capture before any later turn can alter the thread checkpoint.
                row.update(
                    status="completed",
                    output=copy.deepcopy(output),
                    artifact_version=identity([record["id"], step_id, row["attempt"], output]),
                )
                response["value"] = self.step_result(row)
        except TimeoutError:
            if row and row["run_id"] is not None:
                # Admission is known. Final cleanup interrupts/observes the tracked
                # run and escalates to reconciliation only if that cleanup fails.
                row["status"] = "failed"
                entry["fault"] = "Child observation timed out; interrupting tracked run"
            else:
                if row:
                    row["status"] = "needs_reconciliation"
                entry["fault"] = "Admission timed out; inspect the stable child thread, do not replay"
            response["error"] = entry["fault"]
        except AgentRunError as exc:
            # 402 is the spend cap refusing admission: definitive, like a
            # permission rejection. No child exists and none will be retried.
            definitive = exc.status_code in (400, 402, 403, 404, 409, 422)
            if row:
                if row.get("run_id") is None and definitive:
                    row["admission_rejected"] = True
                row["status"] = "failed" if definitive else "needs_reconciliation"
            response["error"] = "Spend cap reached; no new agents were started" if exc.status_code == 402 else f"AgentRuns rejected operation ({exc.status_code})"
            entry["fault"] = response["error"]
        except RecordLimit as exc:
            # A full record is not an uncertain admission: every save leaves the
            # row saying whether a child run exists, so nothing needs inspecting.
            if row:
                row["status"] = "failed"
                if row.get("run_id") is None:
                    row["admission_rejected"] = True
            response["error"] = entry["fault"] = f"{exc}; {RECORD_ADVICE}"
        except Exception as exc:
            if row and row["status"] in ("creating_thread", "admitting"):
                row["status"] = "needs_reconciliation"
                entry["fault"] = "Uncertain admission; inspect the child thread, do not replay"
            elif row and row["status"] == "running":
                row["status"] = "failed"
            response["error"] = str(exc)[:240] if isinstance(exc, ValueError) else "Agent step failed"
        finally:
            if replay and "error" in response and not (entry["cancel"].is_set() and row is not None and row["status"] == "cancelled"):
                # A replayed step error is fenced as uncertain — unless the
                # error is the workflow stopping while its re-dispatched child
                # was already cancelled and observed, which is deterministic.
                entry["fault"] = "Recovered child outcome requires reconciliation"
                if row:
                    row["status"] = "needs_reconciliation"
            if row and "error" in response:
                row["error"] = response["error"]
            await self.save(owner, record)
        return response

    async def start_child(self, entry, row, input, model):
        """Admit one child run on the step's own model, else the conversation's.

        A child is its own run: without the conversation's choices it would use
        the server's default model, and web tools in a conversation switched
        offline. The conversation's model is a default, not a requirement: when
        the host refuses it (removed or renamed since launch, a stale browser
        tab) and admits the child without it, the record forgets it, so every
        later child and the result turn start the same way.
        """
        record = entry["record"]

        async def start(name):
            context = {"model_name": name} if name else {}
            if record.get("internet_enabled") is False:
                context["internet_enabled"] = False
            # Double Plus Ultracode children must carry the mode: the host
            # lifts its automatic limits only when runtime context says so.
            # Plus Ultracode and plain workflows stay limited.
            if record.get("mode") == MODE_DOUBLE:
                context["mode"] = MODE_DOUBLE
            async with asyncio.timeout(self.config["admission_timeout_seconds"]):
                return await entry["runs"].start(
                    thread_id=row["thread_id"],
                    input=input,
                    idempotency_key=row["idempotency_key"],
                    **({"context": context} if context else {}),
                    **self.dispatch_fence(record),
                )

        if model or not record.get("model"):
            return await start(model)
        try:
            return await start(record["model"])
        except AgentRunError as exc:
            # Definitive refusals: no run was admitted under this key.
            if exc.status_code not in (400, 403, 422):
                raise
        run = await start(None)
        record["model"] = None
        return run

    @staticmethod
    def step_result(row):
        result = {
            "artifactVersion": row["artifact_version"],
            "output": copy.deepcopy(row["output"]),
            "threadId": row["thread_id"],
            "runId": row["run_id"],
            "status": "success",
            "attempts": row.get("attempt", 1),
        }
        merged = row.get("workspace_merge")
        if merged is not None:
            result["workspace"] = {"applied": merged["applied_count"], "conflicts": merged["conflicts"], "skipped": merged["skipped_count"]}
        return result

    async def cancel_child(self, runs, row, record=None):
        try:
            async with asyncio.timeout(5):
                run = await runs.get(thread_id=row["thread_id"], run_id=row["run_id"])
                if run.status in ("pending", "running"):
                    await runs.cancel(thread_id=row["thread_id"], run_id=row["run_id"], **(self.dispatch_fence(record) if record is not None else {}))
                    run = await runs.wait(thread_id=row["thread_id"], run_id=row["run_id"], timeout=4)
                row["child_status"] = run.status
                if row["status"] == "running":
                    row["status"] = "cancelled"
        except Exception:
            row["status"] = "needs_reconciliation"

    async def execute(self, entry):
        owner, record, runs = entry["owner"], entry["record"], entry["runs"]
        process = None
        workspace = None
        final_state = {}
        try:
            if record.get("budget_deadline") is not None:
                record["remaining_seconds"] = max(0, record["budget_deadline"] - time.time())
            # An Ultracode run sets its own wall time (run_limits): shorter for
            # Plus, none for Double Plus.
            wall_seconds = record["limits"].get("timeout_seconds", self.config["timeout_seconds"])
            record["budget_deadline"] = time.time() + record.get("remaining_seconds", wall_seconds)
            record["status"] = "running"
            await self.save(owner, record)
            workspace = await asyncio.to_thread(tempfile.TemporaryDirectory, prefix="deerflow-workflow-")
            directory = workspace.name
            # -I excludes cwd/PYTHONPATH and the environment contains no host credentials.
            env = {"PATH": os.defpath, "LANG": "C.UTF-8"}
            process = await asyncio.create_subprocess_exec(
                sys.executable,
                "-I",
                str(Path(__file__).with_name("worker.py")),
                stdin=asyncio.subprocess.PIPE,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.DEVNULL,
                cwd=directory,
                env=env,
                limit=FRAME,
            )
            self.processes[record["id"]] = process
            await self.send(
                process,
                {
                    "script": record["script"],
                    "args": record["args"],
                    "cpu_seconds": self.config["cpu_seconds"],
                    "memory_bytes": self.config["memory_bytes"],
                },
            )
            async with asyncio.timeout(record.get("remaining_seconds", wall_seconds)) as deadline:
                entry["deadline"] = deadline
                turns = 0
                while True:
                    if entry["cancel"].is_set() or entry["fault"]:
                        raise ValueError(entry["fault"] or "Cancelled")
                    turns += 1
                    if turns > TURN_LIMIT:
                        raise ValueError("Worker turn limit")
                    raw = await process.stdout.readline()
                    if not raw or len(raw) > FRAME:
                        raise ValueError("Worker exited or exceeded frame limit")
                    if entry["cancel"].is_set() or entry["fault"]:
                        raise ValueError(entry["fault"] or "Cancelled")
                    frame = json.loads(raw)
                    messages = frame["messages"]
                    if not isinstance(messages, list) or len(messages) > FRAME_MESSAGES:
                        raise ValueError(f"Worker message limit ({FRAME_MESSAGES} per frame)")
                    replayed = await self.begin_frame(entry, frame)
                    if replayed is not None:
                        await self.send(process, {"responses": replayed})
                        continue
                    if any(m.get("type") in ("pause", "humanCheckpoint") for m in messages):
                        if len(messages) != 1 or entry["tasks"] or frame["outcome"] is not None:
                            raise ValueError("Checkpoint must be awaited alone, after all Agent calls")
                        response = await self.checkpoint(entry, messages[0], deadline)
                        await self.deliver_frame(entry, process, [response])
                        continue
                    if any(m.get("type") in ("captureArtifact", "readArtifact") for m in messages):
                        if len(messages) != 1 or entry["tasks"] or frame["outcome"] is not None:
                            raise ValueError("Artifact operations must be awaited alone")
                        operation = self.capture if messages[0]["type"] == "captureArtifact" else self.consume
                        response = await operation(entry, messages[0])
                        await self.deliver_frame(entry, process, [response])
                        continue
                    for message_index, message in enumerate(messages):
                        if message.get("type") == "log":
                            log_id = f"{entry['frame_index']}:{message_index}"
                            if log_id in record.get("log_ids", []):
                                continue
                            if len(record["logs"]) >= self.config["max_logs"]:
                                raise ValueError(f"Log limit: a workflow may log at most {self.config['max_logs']} lines")
                            log = clipped(message.get("text"), LOG_BYTES, lambda value: len(json.dumps(value)))
                            if log is None:
                                continue
                            record["logs"].append(log)
                            record.setdefault("log_ids", []).append(log_id)
                            await self.save(owner, record)
                        elif message.get("type") == "phase":
                            # Groups the steps that follow it on the progress page.
                            phase_id = f"{entry['frame_index']}:{message_index}"
                            if phase_id in record.get("phase_ids", []):
                                entry["phase"] = record["phase_ids"].index(phase_id)
                                continue
                            if len(record["phases"]) >= PHASE_LIMIT:
                                raise ValueError(f"Phase limit: a workflow may start at most {PHASE_LIMIT} phases")
                            title = clipped(message.get("title"), PHASE_BYTES, lambda value: len(value.encode("utf-8")))
                            if title is None:
                                continue
                            record["phases"].append({"title": title, "first_step": len(record["steps"])})
                            record.setdefault("phase_ids", []).append(phase_id)
                            entry["phase"] = len(record["phases"]) - 1
                            await self.save(owner, record)
                        elif message.get("type") == "agent":
                            if type(message.get("id")) is not int or len(entry["tasks"]) >= record["limits"]["max_calls"]:
                                raise ValueError("Pending Agent call limit")
                            entry["tasks"].add(
                                asyncio.create_task(
                                    self.step(
                                        entry,
                                        message,
                                        replay=entry.get("recover_frame", False),
                                        phase=entry.get("phase"),
                                    )
                                )
                            )
                        else:
                            raise ValueError("Unsupported worker message")
                    if frame["outcome"] is not None:
                        outcome = frame["outcome"]
                        # The script's own error comes first: a throw while other
                        # agents still run is not a script that forgot to await.
                        if outcome.get("type") != "result":
                            message = outcome.get("message")
                            raise ValueError(message[:240] if isinstance(message, str) else "Script failed or exceeded limits")
                        if entry["tasks"]:
                            raise ValueError("Script returned before awaiting Agent calls")
                        if "value" not in outcome:
                            raise ValueError("Script returned a value JSON cannot hold")
                        try:
                            encoded(outcome["value"], RESULT_BYTES)
                        except ValueError:
                            # Named, so the result turn can relaunch with a smaller return value.
                            raise ValueError(f"Script result exceeded the {RESULT_BYTES:,}-byte limit; return a summary") from None
                        final_state.update(status="completed", result=outcome["value"])
                        break
                    # Poll cancel/fault/worker exit while a response is pending. An idle worker can only progress
                    # on a response, so keep waiting here instead of sending empty frames (turns).
                    if entry["tasks"]:
                        while True:
                            finished, _ = await asyncio.wait(
                                entry["tasks"],
                                timeout=0.02,
                                return_when=asyncio.FIRST_COMPLETED,
                            )
                            if process.returncode is not None:
                                raise ValueError("Worker exited while waiting for Agent calls")
                            if finished or not frame.get("idle", False) or entry["cancel"].is_set() or entry["fault"]:
                                break
                    elif frame.get("idle", False):
                        # The job queue drained with no call outstanding: nothing can ever
                        # resolve what the script awaits. Fail now instead of exchanging
                        # (and journaling) empty frames up to the turn limit.
                        raise ValueError("Script is waiting on something no agent call can resolve")
                    else:
                        await asyncio.sleep(0.002)
                    finished = [t for t in entry["tasks"] if t.done()]
                    responses = [t.result() for t in finished]
                    entry["tasks"].difference_update(finished)
                    await self.deliver_frame(entry, process, responses)
        except TimeoutError:
            # Keep this outside asyncio.timeout: its own cancellation must first
            # leave the context manager so it can be translated to TimeoutError.
            final_state.update(
                status="failed",
                error="Checkpoint wait deadline exceeded" if record["status"] in ("paused", "waiting_approval") else "Execution deadline exceeded",
            )
        except asyncio.CancelledError:
            entry["cancel"].set()
            final_state.update(status="interrupted", error="Host interrupted; child cleanup required")
        except Exception as exc:
            final_state.update(
                status="cancelled" if entry["cancel"].is_set() else "waiting_input" if entry["fault"] == "waiting_input" else "failed",
                error=str(exc)[:240],
            )
        finally:
            entry["cancel"].set()
            if process:
                if process.returncode is None:
                    try:
                        process.kill()
                    except ProcessLookupError:
                        pass
                await process.wait()
            self.processes.pop(record["id"], None)
            if workspace:
                await asyncio.to_thread(workspace.cleanup)
            # Admission tasks run to a bounded completion; no lost response on workflow cancel.
            if entry["tasks"]:
                await asyncio.gather(*entry["tasks"], return_exceptions=True)
            if entry.get("lease_lost"):
                return
            cleanup = [self.cancel_child(runs, row, **({"record": record} if self.clustered else {})) for row in record["steps"] if row.get("run_id") and row["status"] not in ("completed", "waiting_input", "cancelled")]
            if cleanup:
                await asyncio.gather(*cleanup)
            if entry.pop("revoke_grant_on_finish", False):
                # Cleanup above was the last authorized user of the delegated
                # handle; withdraw the persisted grant before the final save.
                self._revoke_grant(record)
            if self.clustered:
                for row in record["steps"]:
                    if self.slot_releasable(row):
                        await asyncio.to_thread(self.store.release_slot, owner, record, row["step_id"])
            # Child saves must not publish a terminal workflow and retire its
            # lease before all fenced cleanup and reservation releases finish.
            record.update(final_state)
            if any(s["status"] == "needs_reconciliation" for s in record["steps"]):
                record.update(
                    status="needs_reconciliation",
                    error="Some child outcomes are uncertain; inspect their threads/runs before new work",
                )
            if entry.get("suspending") and record["status"] not in (
                "completed",
                "needs_reconciliation",
            ):
                record.update(status="recoverable", error="Gateway stopped; sign in to recover")
                if any(s["status"] not in ("queued", "completed", "running") for s in record["steps"]):
                    record.update(
                        status="needs_reconciliation",
                        error="Gateway stopped with unfinished child effects; inspect child runs",
                    )
            try:
                await self.save(owner, record)
            except RecordLimit as exc:
                await self.save_ended(owner, record, exc)
            finally:
                # A last save that fails must not also keep the result from being scheduled.
                self.entries.pop(record["id"], None)
                if record.get("origin_thread_id"):
                    self.schedule_delivery(owner, record["id"], runs)

    async def save_ended(self, owner, record, limit):
        """Store an ended record that is over the store's size limit.

        An ended workflow is never replayed or merged again, so the end is stored
        and reported instead of the run staying "running". What only a replay or a
        merge needs goes first: the journal (every task and answer a second time),
        then each step's merge base and host evidence. A record still too large
        loses its steps' tasks, and last their answers.
        """
        record.update(journal=[], journal_bytes=0)
        if record["status"] in ("failed", "recoverable"):
            record.update(status="failed", error=f"{limit}; {RECORD_ADVICE}")
        stages = ((), ("workspace_base", "configuration_evidence"), ("input", "schema", "input_artifacts", "workspace_merge"), ("output",))
        for dropped in stages:
            for row in record["steps"]:
                for key in dropped:
                    row.pop(key, None)
            try:
                return await self.save(owner, record)
            except RecordLimit:
                if dropped is stages[-1]:
                    raise

    async def send(self, process, message):
        process.stdin.write((encoded(message) + "\n").encode())
        await process.stdin.drain()
