"""A fake Gateway for the benches that run chats (agent_bench and drift_eval's agent mode).

``httpx.MockTransport`` with the routes they use, and a script for what the model
does in each run. That the real routes take and answer the same is in
test_agent_bench_end_to_end.py.
"""

from __future__ import annotations

import json
import re
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import httpx

from scripts.benchmark.agent_bench import tasks
from scripts.benchmark.agent_bench.gateway import MONITOR_ACTION, TEMPORARY

CONTEXTS = json.loads((Path(__file__).resolve().parents[3] / "contracts/cad_bench_run_context.json").read_text(encoding="utf-8"))
MODEL = {"name": "qwen", "model": "qwen3.8:27b", "supports_tools": True, "reasoning": CONTEXTS["models"]["legacy"]}
OTHER = {"name": "backup", "model": "claude-haiku-5", "supports_tools": True}
JUDGE = {"name": "judge-model", "model": "judge-1", "supports_tools": True}


@dataclass
class Turn:
    """What the model did in one run."""

    answer: str = ""
    calls: tuple[tuple[str, dict[str, Any], str], ...] = ()
    output: Any = None
    status: str = "success"
    stop_reason: str | None = None
    error: str | None = None
    answered_by: tuple[str, ...] = ("qwen3.8:27b",)
    model_calls: int = 4
    metadata: dict[str, Any] = field(default_factory=dict)
    monitor: dict[str, Any] | None = None
    #: How many polls see the run in progress; None never ends by itself.
    polls: int | None = 1


FETCHED = "https://pypi.org/pypi/httpx/0.24.1/json"
RIGHT = {
    "research": Turn(
        "httpx 0.24.1 | 2023-05-19 | 3.7 | https://pypi.org/project/httpx/0.24.1/\nrequests 2.31.0 | 2023-05-22 | 3.7 | https://pypi.org/project/requests/2.31.0/",
        (("web_fetch", {"url": FETCHED}, '{"upload_time": "2023-05-19T10:42:13"}'),),
    ),
    "coding": Turn("Written.", (("bash", {"command": "python3 work.py"}, "ok"),), output=tasks.TURNOVER),
    "recall": Turn("Your boat is called Ottokar and lies at berth 83."),
    "tool_choice": Turn("3777", (("read_file", {"path": "/mnt/user-data/uploads/home-server.txt"}, tasks.NOTES),)),
    "long_run": Turn(", ".join(tasks.WORDS), tuple(("read_file", {"path": name}, text) for name, text in tasks.PAGES.items())),
}


@dataclass
class Install:
    """A Gateway with one user: its chats, runs, agents and the memory of each agent."""

    #: (task id, soul of the agent that answers) -> what the model does.
    play: Callable[[str, str], Turn] = lambda task, soul: RIGHT[task]
    models: list[dict[str, Any]] = field(default_factory=lambda: [MODEL, OTHER, JUDGE])
    features: dict[str, Any] = field(default_factory=lambda: {"agents_api": {"enabled": True}, "deviation_monitor": {"enabled": True}})
    memory: bool = True
    container: bool | None = True
    threads: dict[str, dict[str, Any]] = field(default_factory=dict)
    #: When a chat was last touched; the rest was touched just now.
    touched: dict[str, str] = field(default_factory=dict)
    uploads: dict[str, list[str]] = field(default_factory=dict)
    agents: dict[str, dict[str, Any]] = field(default_factory=dict)
    facts: dict[str, list[str]] = field(default_factory=dict)
    #: Agents with a chat that memory will learn from, which also rewrites the summary of every chat.
    waiting: set[str] = field(default_factory=set)
    runs: dict[str, dict[str, Any]] = field(default_factory=dict)
    log: list[str] = field(default_factory=list)
    #: Called before each request; raises to break the connection, or answers in the Gateway's place.
    before: Callable[[httpx.Request], httpx.Response | None] = lambda request: None

    def settle(self) -> None:
        """Write down what the ended runs left, and hand their chats to memory, a moment after they ended."""
        for run in self.runs.values():
            if not run.get("settled") and run["status"] != "running":
                run["settled"] = True
                if run["sent"]["context"]["memory_enabled"]:
                    self.waiting.add(run["sent"]["assistant_id"])

    def __call__(self, request: httpx.Request) -> httpx.Response:
        path, method = request.url.path, request.method
        # A search and a plugin's list only read.
        if method != "GET" and "/plugins/" not in path and not path.endswith("/search"):
            self.log.append(f"{method} {path}")
        answer = self.before(request)
        if answer is None:
            answer = self.route(method, path, request)
        return answer if isinstance(answer, httpx.Response) else httpx.Response(200, json=answer)

    def route(self, method: str, path: str, request: httpx.Request) -> Any:
        def body() -> dict[str, Any]:
            return json.loads(request.content)

        refuse = lambda status, detail="no": httpx.Response(status, json={"detail": detail})  # noqa: E731
        part = path.strip("/").split("/")[1:]
        match [method, *part]:
            case ["GET", "models"]:
                return {"models": self.models}
            case ["GET", "features"]:
                return self.features
            case ["GET", "memory", "config"]:
                return {"enabled": self.memory}
            case ["POST", "plugins", "cad-design", "actions", "list_designs"]:
                return refuse(404) if self.container is None else {"designs": [], "container": self.container}
            case ["GET", "agents"]:
                return {"agents": list(self.agents.values())}
            case ["POST", "agents"]:
                new = body()
                if new["name"] in self.agents:
                    return refuse(409)
                self.agents[new["name"]] = new
                return new
            case ["DELETE", "agents", name]:
                return {} if self.agents.pop(name, None) else refuse(404)
            case ["POST", "memory", "facts"]:
                if not self.memory:
                    return refuse(501, "this memory keeps nothing per agent")
                facts, new = self.facts.setdefault(request.url.params["agent_name"], []), body()["content"]
                if new in facts:
                    return refuse(409)
                facts.append(new)
                return {}
            case ["DELETE", "memory"]:
                # Without the name it would clear the owner's own memory.
                self.facts.pop(request.url.params["agent_name"], None)
                self.waiting.discard(request.url.params["agent_name"])
                return {}
            case ["POST", "threads"]:
                new = body()
                self.threads[new["thread_id"]] = new["metadata"]
                return new
            case ["POST", "threads", "search"]:
                if wanted := body().get("metadata"):
                    assert wanted == {TEMPORARY: True}
                    return [{"thread_id": key, "status": "idle", "updated_at": self.touched.get(key, FakeClock.stamp()), "metadata": mark} for key, mark in self.threads.items() if mark.get(TEMPORARY)]
                # A chat still counts as running at the first look after its run ended.
                assert body()["status"] == "running"
                busy = [{"thread_id": run["thread"], "status": "running"} for run in self.runs.values() if not run.get("settled")]
                self.settle()
                return busy
            case ["DELETE", "threads", thread]:
                if any(run["thread"] == thread and run["status"] == "running" for run in self.runs.values()):
                    return refuse(409, "Thread has work in flight.")
                return {} if self.threads.pop(thread, None) is not None else refuse(404)
            case ["GET", "threads", _, "uploads", "limits"]:
                return {"max_files": 10}
            case ["POST", "threads", thread, "uploads"]:
                names = re.findall(r'filename="([^"]+)"', request.content.decode("utf-8", "replace"))
                assert len(names) <= 10
                self.uploads.setdefault(thread, []).extend(names)
                return {"files": [{"filename": name, "size": 1, "virtual_path": f"/mnt/user-data/uploads/{name}"} for name in names]}
            case ["POST", "threads", thread, "runs"]:
                assert thread in self.threads and not any(run["status"] == "running" for run in self.runs.values()), "two runs at once"
                sent, run_id = body(), f"run-{len(self.runs) + 1}"
                # "other": a question of another bench than the agent bench.
                task = next((task.id for task in tasks.TASKS if task.prompt == sent["input"]["messages"][0]["content"]), "other")
                soul = self.agents[sent["assistant_id"]]["soul"] if sent["assistant_id"] != "lead_agent" else ""
                self.runs[run_id] = {"thread": thread, "task": task, "sent": sent, "turn": self.play(task, soul), "status": "running", "polls": 0, "facts": list(self.facts.get(sent["assistant_id"], []))}
                return {"run_id": run_id}
            case ["GET", "threads", thread, "runs"]:
                return [{"run_id": key, "status": run["status"]} for key, run in self.runs.items() if run["thread"] == thread] if thread in self.threads else refuse(404)
            case ["GET", "threads", _, "runs", run_id]:
                run = self.runs[run_id]
                turn: Turn = run["turn"]
                run["polls"] += 1
                if run["status"] == "running" and turn.polls is not None and run["polls"] > turn.polls:
                    run["status"] = turn.status
                ended = run["status"] != "running"
                # Like the Gateway: until the totals are written, a moment after the status,
                # the record holds a snapshot that lacks the last call.
                calls = turn.model_calls if run.get("settled") else max(turn.model_calls - 1, 0)
                return {
                    "run_id": run_id,
                    "status": run["status"],
                    "stop_reason": turn.stop_reason if ended else None,
                    "error": turn.error if ended else None,
                    "model_name": run["sent"]["context"].get("model_name", self.models[0]["name"]),
                    "llm_call_count": calls,
                    "total_input_tokens": 1000 * calls,
                    "total_output_tokens": 100 * calls,
                    "total_tokens": 1100 * calls,
                    "middleware_tokens": 200 * (calls > 0),
                    "metadata": turn.metadata,
                }
            case ["POST", "threads", _, "runs", run_id, "cancel"]:
                if self.runs[run_id]["status"] != "running":
                    return refuse(409, "not cancellable")
                self.runs[run_id]["status"] = "interrupted"
                return httpx.Response(202)
            case ["GET", "runs", run_id, "messages"]:
                return self.messages(self.runs[run_id], request.url.params)
            case ["GET", "threads", _, "token-usage"]:
                return {"total_tokens": 4400, "by_model": {"qwen3.8:27b": {"tokens": 4200, "runs": 1}, "judge-1": {"tokens": 200, "runs": 1}}}
            case ["GET", "threads", thread, "state"]:
                turn = next(run["turn"] for run in self.runs.values() if run["thread"] == thread)
                # The report is in a channel of its own; what was stopped is marked on the message.
                stopped = [{"action": "stopped", "final_answer": turn.monitor["final_answer"]}] if (turn.monitor or {}).get("status") == "stopped" else []
                return {"values": {"deviation_monitor": turn.monitor, "messages": [{"type": "human"}, *({"type": "ai", "additional_kwargs": {MONITOR_ACTION: action}} for action in stopped)]}}
            case ["GET", "threads", thread, "artifacts", *rest]:
                output = next(run["turn"].output for run in self.runs.values() if run["thread"] == thread)
                assert "/" + "/".join(rest) == tasks.RESULT_FILE
                return refuse(404) if output is None else output
        raise AssertionError(f"the bench asked for {method} {path}")

    @staticmethod
    def messages(run: dict[str, Any], params: httpx.QueryParams) -> dict[str, Any]:
        turn: Turn = run["turn"]
        rows: list[dict[str, Any]] = [{"content": {"type": "human", "content": "the prompt"}, "metadata": {}}]
        for index, (name, args, result) in enumerate(turn.calls):
            lead = {"caller": "lead_agent", "model": turn.answered_by[0]}
            rows.append({"content": {"type": "ai", "content": "Let me see.", "tool_calls": [{"id": f"c{index}", "name": name, "args": args}]}, "metadata": lead})
            rows.append({"content": {"type": "tool", "tool_call_id": f"c{index}", "name": name, "content": [{"type": "text", "text": result}]}, "metadata": {}})
        if turn.answer:
            rows += [{"content": {"type": "ai", "content": [{"type": "text", "text": turn.answer}]}, "metadata": {"caller": "lead_agent", "model": name}} for name in turn.answered_by]
        rows = [{"seq": seq, **row} for seq, row in enumerate(rows, 1)]
        older = [row for row in rows if row["seq"] < int(params.get("before_seq", 10**9))]
        # Small pages, so that reading one page only would lose the start of a long run.
        return {"data": older[-5:], "has_more": len(older) > 5}


class FakeClock:
    """Time that passes only while the bench waits."""

    def __init__(self) -> None:
        self.now = 0.0

    def monotonic(self) -> float:
        return self.now

    def sleep(self, seconds: float) -> None:
        self.now += seconds
        assert self.now < 10_000_000, "the bench waits for ever"

    @staticmethod
    def stamp() -> str:
        return "2027-01-02T10:00:00+00:00"
