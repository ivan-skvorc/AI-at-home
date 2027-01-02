"""The running install, spoken to as a signed-in user's browser speaks to it: one chat per run.

``cad_bench`` has the client, the credential and the run context of a model and a mode;
this adds the routes of an ordinary chat. ``drift_eval``'s agent mode uses it too.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from typing import Any

from deerflow.config.deviation_monitor_config import DEVIATION_MONITOR_CONTEXT_KEY, parse_deviation_monitor_request

from ..cad_bench.gateway import Gateway, Refused, run_context
from ..cad_bench.runner import ACTIVE
from ..cad_bench.tasks import BenchError

#: On every chat of a bench, with the bench's id.
MARK = "agent_bench"
#: On the chats the bench deletes itself, so not on the ones ``KEEP=1`` leaves to the owner.
TEMPORARY = "agent_bench_temporary"
#: The step limit the chat page sends (THREAD_RUN_RECURSION_LIMIT in frontend/src/core/threads/hooks.ts).
#: Without it a run gets the server's own default, which a long task reaches after about 14 model calls.
RECURSION_LIMIT = 1000
MAX_MESSAGES = 200
#: An upload answers only after a PDF was converted, which takes minutes for a long one. nginx waits as long.
UPLOAD_SECONDS = 600
LEAD = "lead_agent"
DEFAULT_CADENCE = "steps:3"
#: The monitor's own stop reason (``STOP_REASON`` in deviation_monitor_middleware.py).
MONITOR_STOPPED = "deviation_stopped"
#: What the monitor leaves on a message it acted on (``ACTION_MARKER_KEY`` in deviation_monitor_judge.py).
MONITOR_ACTION = "deviation_monitor_action"


def text_of(content: Any) -> str:
    """The text of a message's content, whether a string or a list of blocks."""
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return "".join(part if isinstance(part, str) else str(part.get("text", "")) for part in content if isinstance(part, str) or (isinstance(part, dict) and part.get("type") == "text"))
    return ""


def monitor_context(model: str | None, cadence: str | None) -> dict[str, Any] | None:
    """The deviation monitor's run setting for ``MONITOR`` and ``CADENCE``; None without a monitor.

    The harness's own parser checks it. The Gateway would turn a value it does not
    like into "off" and run unmonitored, which a comparison must not hide.
    """
    if not model:
        if cadence:
            raise BenchError("CADENCE says how often the monitor checks, so it needs MONITOR=<model> as well.")
        return None
    mode, _, every = (cadence or DEFAULT_CADENCE).partition(":")
    request = parse_deviation_monitor_request({"enabled": True, "model": model, "cadence": {"mode": mode, "every": int(every) if every.isdecimal() else every}})
    if not request.enabled:
        raise BenchError(f"{cadence or model!r} is no monitor setting: {request.rejection_reason} Write CADENCE=steps:3 (1 to 50 steps) or CADENCE=turns:1.")
    if request.mode == "turns" and request.every != 1:
        raise BenchError(f"Each run is a chat of one turn, so {cadence} would never check. Use CADENCE=turns:1 or a number of steps.")
    return request.to_context()


def check_monitor(monitor: Mapping[str, Any] | None, features: Mapping[str, Any], models: Sequence[Mapping[str, Any]]) -> None:
    """Stop before the first run when this install would not monitor it."""
    if monitor is None:
        return
    if not (features.get("deviation_monitor") or {}).get("enabled"):
        raise BenchError("This install does not offer the deviation monitor. Set `deviation_monitor: enabled: true` in config.yaml, or leave MONITOR out.")
    find_model(models, str(monitor["model"]))


def find_model(models: Sequence[Mapping[str, Any]], name: str) -> Mapping[str, Any]:
    model = next((item for item in models if item.get("name") == name), None)
    if model is None:
        raise BenchError(f"No model named {name!r} in this install's config. It has: {', '.join(sorted(str(item['name']) for item in models)) or 'none'}.")
    return model


def auto_approves(features: Mapping[str, Any]) -> bool:
    """Whether a run may ask for automatic review instead of waiting for a person's yes."""
    approval = features.get("tool_approval") or {}
    return bool(approval.get("enabled")) and "auto" in (approval.get("allowed_modes") or [])


def chat_context(model: Mapping[str, Any] | None, mode: str, *, features: Mapping[str, Any], monitor: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """The context of a bench's run: the page's for this model and mode, without memory and without a title.

    Memory is off because it learns from every chat it sees and would keep the
    bench's made-up facts. Without a model the install's default answers.
    """
    context = {**(run_context(model, mode) if model else {}), "memory_enabled": False, "auto_title_enabled": False}
    if auto_approves(features):
        context["tool_approval_mode"] = "auto"
    if monitor is not None:
        context[DEVIATION_MONITOR_CONTEXT_KEY] = dict(monitor)
    return context


def waiting_for(record: Mapping[str, Any]) -> str:
    """Why a paused run waits, with the tools it wants to use."""
    actions = ((record.get("metadata") or {}).get("hitl_approval") or {}).get("actions") or []
    tools = sorted({str(action["tool_name"]) for action in actions if isinstance(action, dict) and action.get("tool_name")})
    return f"waits for an approval ({', '.join(tools)})" if tools else "waits for an approval"


class ChatGateway(Gateway):
    def features(self) -> dict[str, Any]:
        return self._json("GET", "/api/features")

    # -- chats -------------------------------------------------------------------------------

    def create_thread(self, thread_id: str, metadata: Mapping[str, Any]) -> None:
        """A chat under an id of the caller's, so that a lost answer leaves no chat nobody knows of."""
        self._json("POST", "/api/threads", json={"thread_id": thread_id, "metadata": dict(metadata)})

    def temporary_chats(self) -> list[dict[str, Any]]:
        """The chats that benches made for themselves and that still exist."""
        return self._json("POST", "/api/threads/search", json={"metadata": {TEMPORARY: True}, "limit": 1000})

    def delete_thread(self, thread_id: str) -> None:
        self._request("DELETE", f"/api/threads/{thread_id}")

    def upload(self, thread_id: str, files: Mapping[str, str | bytes]) -> list[dict[str, Any]]:
        """Put the files into the chat's uploads folder; the entries are what a message carries for them."""
        path, items = f"/api/threads/{thread_id}/uploads", list(files.items())
        size = max(1, int(self._json("GET", f"{path}/limits").get("max_files") or 1))
        stored: list[dict[str, Any]] = []
        for start in range(0, len(items), size):
            answer = self._json("POST", path, files=[("files", item) for item in items[start : start + size]], timeout=UPLOAD_SECONDS)
            if skipped := answer.get("skipped_files"):
                raise BenchError(f"The Gateway did not store {', '.join(skipped)}.")
            stored += answer["files"]
        return [{"filename": entry["filename"], "size": entry["size"], "path": entry["virtual_path"], "status": "uploaded"} for entry in stored]

    # -- runs --------------------------------------------------------------------------------

    def start(self, thread_id: str, text: str, context: Mapping[str, Any], *, files: Sequence[Mapping[str, Any]] = (), agent: str | None = None) -> str:
        """Start the run in the background. nginx cuts an answer that is silent for ten minutes, so nothing waits on it."""
        message: dict[str, Any] = {"role": "user", "content": text}
        if files:
            # The uploads notice is built from this field and from nowhere else.
            message["additional_kwargs"] = {"files": [dict(entry) for entry in files]}
        body = {"assistant_id": agent or LEAD, "input": {"messages": [message]}, "config": {"recursion_limit": RECURSION_LIMIT}, "context": dict(context)}
        return self._json("POST", f"/api/threads/{thread_id}/runs", json=body)["run_id"]

    def runs(self, thread_id: str) -> list[dict[str, Any]]:
        return self._json("GET", f"/api/threads/{thread_id}/runs")

    def cancel(self, thread_id: str, run_id: str) -> None:
        self._request("POST", f"/api/threads/{thread_id}/runs/{run_id}/cancel")

    def stop(self, thread_id: str) -> bool:
        """Cancel what runs in the chat, if anything does.

        It asks the chat and not the caller: an interruption can come before the
        answer that names the run.
        """
        try:
            active = [run["run_id"] for run in self.runs(thread_id) if run["status"] in ACTIVE]
            for run_id in active:
                self.cancel(thread_id, run_id)
        except Refused as exc:
            # 404: the chat was not created yet. 409: the run ended by itself just now.
            if exc.status not in (404, 409):
                raise
            return False
        return bool(active)

    def run_messages(self, run_id: str) -> list[dict[str, Any]]:
        """Every message the run recorded, oldest first. The chat's state would lack what a summary replaced."""
        rows: list[dict[str, Any]] = []
        before: dict[str, int] = {}
        while True:
            page = self._json("GET", f"/api/runs/{run_id}/messages", params={"limit": MAX_MESSAGES, **before})
            rows = page["data"] + rows
            if not page.get("has_more") or not page["data"]:
                return rows
            before = {"before_seq": page["data"][0]["seq"]}

    def usage(self, thread_id: str) -> dict[str, Any]:
        """Tokens by model and the cost of the chat, as its header shows them."""
        return self._json("GET", f"/api/threads/{thread_id}/token-usage")

    def monitor_state(self, thread_id: str) -> dict[str, Any]:
        """The deviation monitor's last report in this chat; empty when it never wrote one.

        ``final_answer`` says what a stop ended: the answer, or the work on the way
        there. It is None without a stop.
        """
        values = self._json("GET", f"/api/threads/{thread_id}/state")["values"]
        state = values.get(DEVIATION_MONITOR_CONTEXT_KEY) or {}
        if not state:
            return {}
        actions = [(message.get("additional_kwargs") or {}).get(MONITOR_ACTION) or {} for message in values.get("messages") or []]
        final = next((action.get("final_answer") for action in reversed(actions) if action.get("action") == "stopped"), None)
        return {**{key: state.get(key) for key in ("status", "checks", "reason", "drift_kind", "retried")}, "final_answer": final}

    # -- the bench's own agent and its memory ------------------------------------------------

    def agents(self) -> list[dict[str, Any]]:
        return self._json("GET", "/api/agents")["agents"]

    def create_agent(self, name: str, description: str, soul: str) -> None:
        self._json("POST", "/api/agents", json={"name": name, "description": description, "soul": soul})

    def delete_agent(self, name: str) -> None:
        self._request("DELETE", f"/api/agents/{name}")

    def remember(self, agent: str, fact: str) -> None:
        """Store one fact in the agent's own memory."""
        self._json("POST", "/api/memory/facts", params={"agent_name": agent}, json={"content": fact, "category": "context", "confidence": 1.0})

    def forget(self, agent: str) -> None:
        """Clear the agent's memory and drop what was waiting to be learned from its last chat."""
        self._request("DELETE", "/api/memory", params={"agent_name": agent})

    def container_on(self) -> bool | None:
        """Whether chats get a container with a shell; None when this install does not say."""
        try:
            return self.action("list_designs", {}).get("container") is True
        except BenchError:
            return None
