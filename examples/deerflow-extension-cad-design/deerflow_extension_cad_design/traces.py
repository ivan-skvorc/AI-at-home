"""The detailed log: what each model call of a logged design run received and answered.

A design's owner can switch its detailed log on (the ``set_detailed`` action).
From then on the DesignTrace middleware (trace_middleware.py) records every
provider call of that design's runs here: the exact system text, tool list and
messages the provider received, its answer with reasoning, tool calls and
usage, the latency and the attempt. The Library exports it (export.py) for
fine-tuning a smaller model on a larger one's runs.

The log is the extension's own SQLite file, ``traces.sqlite`` beside
``designs.sqlite``. It never goes into the thread's outputs: the model can read
and edit those, it would see its own log, and the page treats them as untrusted.
It is created on the first switch, so a Gateway whose users never log creates
nothing, and an unlogged run never opens it.

Bodies are content-addressed per design: a system text, a tool list, each
message and each image is stored once however many calls resend it, and a call
keeps the ordered digests of its messages, which refer to their images by digest. Everything is keyed by design, so purging one is one DELETE
per table. Caps bound a design and an owner; past one, calls are still
counted but their bodies are not stored, and the run reads as truncated, as
does a run whose log was switched off before it ended. A log reads as full
(``stats``, ``full``) while its design is (nearly) at the design cap and its
newest call was stored without its bodies, or while the owner is (nearly) at
the owner cap and the owner's newest call, of any design, was: then every
design of the owner whose log is on, or holds runs, reads as full, because none
of them can store its next run. The page says so, and a run that starts on a
full log is not asked to narrate. Trashed designs keep their logs, which count
toward the owner's cap until they are cleared (the Library lists them) or
purged.
Parallel designs write at once: WAL, a busy timeout and one short transaction
per call.
"""

from __future__ import annotations

import json
import sqlite3
import threading
from collections.abc import Iterable, Mapping, Sequence
from contextlib import closing
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from .constants import TRACES_FILE
from .store import NotFound

#: The most one design's log may hold, and one owner's logs together.
MAX_DESIGN_BYTES = 128 * 1024 * 1024
MAX_OWNER_BYTES = 2 * 1024 * 1024 * 1024
#: A log whose newest call went unstored reads as full while less than this is left under a
#: cap; with more left, that call alone was too large (its images) and the next may fit.
FULL_SLACK = 8 * 1024 * 1024
#: SQLite binds at most 32766 variables; lookups go in chunks well below it.
_CHUNK = 500


def stamp(ms: int | None = None) -> str:
    moment = datetime.now(UTC) if ms is None else datetime.fromtimestamp(ms / 1000, UTC)
    return moment.isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _chunks(values: Sequence[str]) -> Iterable[Sequence[str]]:
    for start in range(0, len(values), _CHUNK):
        yield values[start : start + _CHUNK]


@dataclass
class Body:
    """One content-addressed body: its digest, kind and canonical JSON."""

    sha: str
    kind: str
    text: str


@dataclass
class Call:
    """One provider call of a logged run, as the middleware captured it."""

    design_id: str
    run_id: str
    thread_id: str
    requested: dict[str, Any]
    model: dict[str, Any]
    system: Body
    tools: Body
    messages: list[Body]
    request_sha: str
    detail_note: bool
    started_ms: int
    #: What was chosen for the run by its model (DesignMode.chosen); kept from its first call.
    choice: dict[str, Any] = field(default_factory=dict)
    #: The images the messages refer to (trace_middleware.stored_message), each its own body.
    images: list[Body] = field(default_factory=list)
    latency_ms: int = 0
    ok: bool = False
    response: Body | None = None
    provider_model: str | None = None
    finish_reason: str | None = None
    usage: dict[str, Any] = field(default_factory=dict)
    tool_calls: int = 0
    reasoning_chars: int = 0
    error: str | None = None


_RUN_FIELDS = (
    "run_id",
    "thread_id",
    "started_at",
    "ended_at",
    "requested",
    "provider_models",
    "calls",
    "failed",
    "tool_calls",
    "input_tokens",
    "output_tokens",
    "reasoning_chars",
    "model_ms",
    "bytes",
    "truncated",
    "detail_note",
)
#: What each run was told by its model (variants.py). A run logged before that reads as None.
_CHOICE_FIELDS = ("variant", "variant_reason", "family", "family_key", "small_window", "family_note")


class Traces:
    def __init__(self, path: str | Path):
        self.path = Path(path)
        if not self.path.is_absolute():
            raise ValueError("the trace path must be absolute")
        self._ready = False
        self._lock = threading.Lock()

    @classmethod
    def beside(cls, designs_path: str | Path) -> Traces:
        """The log file next to the design store's file."""
        return cls(Path(designs_path).with_name(TRACES_FILE))

    def exists(self) -> bool:
        return self.path.exists()

    def connect(self) -> sqlite3.Connection:
        if not self._ready:
            with self._lock:
                if not self._ready:
                    self._create()
                    self._ready = True
        db = sqlite3.connect(self.path, timeout=10)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA busy_timeout=10000")
        return db

    def _create(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with closing(sqlite3.connect(self.path, timeout=10)) as db, db:
            db.execute("PRAGMA journal_mode=WAL")
            db.execute("CREATE TABLE IF NOT EXISTS trace_designs (design_id TEXT PRIMARY KEY, owner TEXT NOT NULL, detailed INTEGER NOT NULL, bytes INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL)")
            db.execute("CREATE INDEX IF NOT EXISTS trace_designs_owner ON trace_designs(owner)")
            db.execute(
                "CREATE TABLE IF NOT EXISTS trace_runs (design_id TEXT NOT NULL, run_id TEXT NOT NULL, thread_id TEXT NOT NULL, started_at TEXT NOT NULL, ended_at TEXT NOT NULL, "
                "requested TEXT NOT NULL, provider_models TEXT NOT NULL, calls INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0, tool_calls INTEGER NOT NULL DEFAULT 0, "
                "input_tokens INTEGER NOT NULL DEFAULT 0, output_tokens INTEGER NOT NULL DEFAULT 0, reasoning_chars INTEGER NOT NULL DEFAULT 0, model_ms INTEGER NOT NULL DEFAULT 0, "
                "bytes INTEGER NOT NULL DEFAULT 0, truncated INTEGER NOT NULL DEFAULT 0, detail_note INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (design_id, run_id))"
            )
            # Added after the first release, beside trace_runs: a file of an earlier one opens as it is.
            db.execute("CREATE TABLE IF NOT EXISTS trace_choices (design_id TEXT NOT NULL, run_id TEXT NOT NULL, choice TEXT NOT NULL, PRIMARY KEY (design_id, run_id))")
            db.execute("CREATE TABLE IF NOT EXISTS trace_blobs (design_id TEXT NOT NULL, sha256 TEXT NOT NULL, kind TEXT NOT NULL, body TEXT NOT NULL, bytes INTEGER NOT NULL, PRIMARY KEY (design_id, sha256))")
            db.execute(
                "CREATE TABLE IF NOT EXISTS trace_calls (design_id TEXT NOT NULL, run_id TEXT NOT NULL, seq INTEGER NOT NULL, attempt INTEGER NOT NULL, ok INTEGER NOT NULL, complete INTEGER NOT NULL, "
                "started_ms INTEGER NOT NULL, latency_ms INTEGER NOT NULL, model TEXT NOT NULL, provider_model TEXT, finish_reason TEXT, usage TEXT NOT NULL, error TEXT, "
                "request_sha TEXT NOT NULL, system_sha TEXT NOT NULL, tools_sha TEXT NOT NULL, message_shas TEXT NOT NULL, response_sha TEXT, "
                "tool_calls INTEGER NOT NULL DEFAULT 0, reasoning_chars INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (design_id, run_id, seq, attempt))"
            )
            # A design's newest call without reading its other calls: whether the log is full.
            db.execute("CREATE INDEX IF NOT EXISTS trace_calls_newest ON trace_calls(design_id, started_ms, seq, attempt)")

    # -- the switch ------------------------------------------------------------

    def detailed(self, design_id: str) -> bool:
        """Whether the design's detailed log is on. Never creates the file."""
        if not self.exists():
            return False
        with closing(self.connect()) as db:
            row = db.execute("SELECT detailed FROM trace_designs WHERE design_id=?", (design_id,)).fetchone()
        return bool(row and row["detailed"])

    def set_detailed(self, owner: str, design_id: str, on: bool) -> bool:
        """Switch the design's log on or off; the caller has checked the owner. Off creates nothing."""
        if not on and not self.exists():
            return False
        with closing(self.connect()) as db, db:
            db.execute(
                "INSERT INTO trace_designs (design_id, owner, detailed, updated_at) VALUES (?,?,?,?) ON CONFLICT(design_id) DO UPDATE SET detailed=excluded.detailed, updated_at=excluded.updated_at",
                (design_id, owner, 1 if on else 0, stamp()),
            )
        return on

    # -- writing ---------------------------------------------------------------

    def _missing(self, db: sqlite3.Connection, design_id: str, shas: Sequence[str]) -> set[str]:
        present: set[str] = set()
        for chunk in _chunks(shas):
            present.update(row[0] for row in db.execute(f"SELECT sha256 FROM trace_blobs WHERE design_id=? AND sha256 IN ({','.join('?' * len(chunk))})", (design_id, *chunk)))
        return set(shas) - present

    def record(self, call: Call) -> bool:
        """Store one provider call. Returns False when the design's log is off (nothing written)."""
        bodies = {body.sha: body for body in (call.system, call.tools, *call.messages, *call.images, *([call.response] if call.response else []))}
        with closing(self.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            design = db.execute("SELECT owner, detailed, bytes FROM trace_designs WHERE design_id=?", (call.design_id,)).fetchone()
            if design is None or not design["detailed"]:
                # Switched off during the run: what it recorded is not the whole run.
                db.execute("UPDATE trace_runs SET truncated=1 WHERE design_id=? AND run_id=? AND truncated=0", (call.design_id, call.run_id))
                return False
            missing = self._missing(db, call.design_id, list(bodies))
            new = sum(len(bodies[sha].text.encode()) for sha in missing)
            owner_bytes = db.execute("SELECT coalesce(sum(bytes), 0) FROM trace_designs WHERE owner=?", (design["owner"],)).fetchone()[0]
            complete = design["bytes"] + new <= MAX_DESIGN_BYTES and owner_bytes + new <= MAX_OWNER_BYTES
            if complete:
                db.executemany(
                    "INSERT OR IGNORE INTO trace_blobs (design_id, sha256, kind, body, bytes) VALUES (?,?,?,?,?)",
                    [(call.design_id, sha, bodies[sha].kind, bodies[sha].text, len(bodies[sha].text.encode())) for sha in missing],
                )
            else:
                new = 0
            last = db.execute(
                "SELECT seq, attempt, request_sha FROM trace_calls WHERE design_id=? AND run_id=? ORDER BY seq DESC, attempt DESC LIMIT 1",
                (call.design_id, call.run_id),
            ).fetchone()
            # A retry or a fallback model re-enters with the very same request: same call, next attempt.
            if last is not None and last["request_sha"] == call.request_sha:
                seq, attempt = last["seq"], last["attempt"] + 1
            else:
                seq, attempt = (last["seq"] + 1 if last is not None else 1), 0
            message_shas = json.dumps([body.sha for body in call.messages]) if complete else "[]"
            usage = json.dumps(call.usage, sort_keys=True, default=str)
            db.execute(
                "INSERT INTO trace_calls (design_id, run_id, seq, attempt, ok, complete, started_ms, latency_ms, model, provider_model, finish_reason, usage, error, "
                "request_sha, system_sha, tools_sha, message_shas, response_sha, tool_calls, reasoning_chars) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    call.design_id,
                    call.run_id,
                    seq,
                    attempt,
                    int(call.ok),
                    int(complete),
                    call.started_ms,
                    call.latency_ms,
                    json.dumps(call.model, sort_keys=True),
                    call.provider_model,
                    call.finish_reason,
                    usage,
                    call.error,
                    call.request_sha,
                    call.system.sha,
                    call.tools.sha,
                    message_shas,
                    call.response.sha if call.response else None,
                    call.tool_calls,
                    call.reasoning_chars,
                ),
            )
            row_bytes = new + len(message_shas) + len(usage) + 256
            begun, ended = stamp(call.started_ms), stamp(call.started_ms + call.latency_ms)
            db.execute(
                "INSERT OR IGNORE INTO trace_runs (design_id, run_id, thread_id, started_at, ended_at, requested, provider_models) VALUES (?,?,?,?,?,?,?)",
                (call.design_id, call.run_id, call.thread_id, begun, ended, json.dumps(call.requested, sort_keys=True), "[]"),
            )
            if call.choice:
                db.execute("INSERT OR IGNORE INTO trace_choices (design_id, run_id, choice) VALUES (?,?,?)", (call.design_id, call.run_id, json.dumps(call.choice, sort_keys=True)))
            run = db.execute("SELECT provider_models FROM trace_runs WHERE design_id=? AND run_id=?", (call.design_id, call.run_id)).fetchone()
            providers = json.loads(run["provider_models"])
            if call.provider_model and call.provider_model not in providers:
                providers.append(call.provider_model)
            input_tokens, output_tokens = _tokens(call.usage)
            db.execute(
                "UPDATE trace_runs SET ended_at=max(ended_at, ?), provider_models=?, calls=calls+1, failed=failed+?, tool_calls=tool_calls+?, input_tokens=input_tokens+?, "
                "output_tokens=output_tokens+?, reasoning_chars=reasoning_chars+?, model_ms=model_ms+?, bytes=bytes+?, truncated=max(truncated, ?), detail_note=max(detail_note, ?) "
                "WHERE design_id=? AND run_id=?",
                (
                    ended,
                    json.dumps(providers),
                    0 if call.ok else 1,
                    call.tool_calls,
                    input_tokens,
                    output_tokens,
                    call.reasoning_chars,
                    call.latency_ms,
                    row_bytes,
                    0 if complete else 1,
                    int(call.detail_note),
                    call.design_id,
                    call.run_id,
                ),
            )
            db.execute("UPDATE trace_designs SET bytes=bytes+?, updated_at=? WHERE design_id=?", (row_bytes, stamp(), call.design_id))
        return True

    def cut(self, design_id: str, run_id: str) -> None:
        """Mark a run whose log was switched off before it ended: its log is not whole. Never creates the file."""
        if not self.exists():
            return
        with closing(self.connect()) as db, db:
            db.execute("UPDATE trace_runs SET truncated=1 WHERE design_id=? AND run_id=? AND truncated=0", (design_id, run_id))

    # -- reading ---------------------------------------------------------------

    @staticmethod
    def _newest_unstored(db: sqlite3.Connection, design_ids: Iterable[str]) -> bool:
        """Whether the newest call of these designs, together, was stored without its bodies."""
        newest = None
        for design_id in design_ids:
            row = db.execute("SELECT started_ms, seq, attempt, complete FROM trace_calls WHERE design_id=? ORDER BY started_ms DESC, seq DESC, attempt DESC LIMIT 1", (design_id,)).fetchone()
            if row is not None and (newest is None or tuple(row)[:3] > tuple(newest)[:3]):
                newest = row
        return newest is not None and not newest["complete"]

    @classmethod
    def _owner_full(cls, db: sqlite3.Connection, owner: str) -> bool:
        """Whether the owner's logs are full: (nearly) at the owner cap, and the owner's newest call went unstored."""
        owner_bytes = db.execute("SELECT coalesce(sum(bytes), 0) FROM trace_designs WHERE owner=?", (owner,)).fetchone()[0]
        if owner_bytes <= MAX_OWNER_BYTES - FULL_SLACK:
            return False
        return cls._newest_unstored(db, [row[0] for row in db.execute("SELECT design_id FROM trace_designs WHERE owner=?", (owner,))])

    @classmethod
    def _full(cls, db: sqlite3.Connection, design_id: str, owners: dict[str, bool] | None = None) -> bool:
        """See ``full``; ``owners`` keeps each owner's fullness across the designs of one read."""
        design = db.execute("SELECT owner, detailed, bytes FROM trace_designs WHERE design_id=?", (design_id,)).fetchone()
        if design is None:
            return False
        if design["bytes"] > MAX_DESIGN_BYTES - FULL_SLACK and cls._newest_unstored(db, [design_id]):
            return True
        if not (design["detailed"] or design["bytes"] > 0):
            return False
        owners = {} if owners is None else owners
        if design["owner"] not in owners:
            owners[design["owner"]] = cls._owner_full(db, design["owner"])
        return owners[design["owner"]]

    def full(self, design_id: str) -> bool:
        """Whether the design's log is full: it stores no more calls, so its next run is not recorded.

        At the design cap, its own newest call went unstored. At the owner cap,
        the owner's newest call, of any design, went unstored, and every
        design of the owner whose log is on or holds runs reads as full: a
        design that has not run since still cannot store its next run, and
        its page should say so before the run, not after. Within ``FULL_SLACK``
        of a cap a call that did not fit (its images) and a later smaller one
        that did make the log read full and not full by turns, so the brief
        decides once per run (middleware.py). Clearing a log, a trashed
        design's among them, frees the space at once, so a design whose owner
        cap was the limit reads as not full again before its next call is stored.
        """
        if not self.exists():
            return False
        with closing(self.connect()) as db:
            return self._full(db, design_id)

    @staticmethod
    def _run(row: sqlite3.Row) -> dict[str, Any]:
        run = {key: row[key] for key in _RUN_FIELDS}
        run["requested"] = _json(run["requested"], {})
        run["provider_models"] = _json(run["provider_models"], [])
        run["truncated"] = bool(run["truncated"])
        run["detail_note"] = bool(run["detail_note"])
        choice = _json(row["choice"], {})
        return {**run, **{key: choice.get(key) for key in _CHOICE_FIELDS}}

    #: Every read of runs carries what was chosen for them.
    SELECT_RUNS = "SELECT r.*, c.choice FROM trace_runs r LEFT JOIN trace_choices c ON c.design_id=r.design_id AND c.run_id=r.run_id"

    def stats(self, design_ids: Sequence[str]) -> dict[str, dict[str, Any]]:
        """Each design's switch, log size and whether its log is full, for the Library. Never creates the file."""
        empty = {design_id: {"detailed": False, "runs": 0, "calls": 0, "bytes": 0, "first_at": None, "last_at": None, "provider_models": [], "variants": [], "families": [], "full": False} for design_id in design_ids}
        if not design_ids or not self.exists():
            return empty
        with closing(self.connect()) as db:
            for chunk in _chunks(list(design_ids)):
                marks = ",".join("?" * len(chunk))
                for row in db.execute(f"SELECT design_id, detailed, bytes FROM trace_designs WHERE design_id IN ({marks})", chunk):
                    empty[row["design_id"]].update(detailed=bool(row["detailed"]), bytes=row["bytes"])
                for row in db.execute(f"{self.SELECT_RUNS} WHERE r.design_id IN ({marks}) ORDER BY r.started_at", chunk):
                    run = self._run(row)
                    entry = empty[row["design_id"]]
                    entry["runs"] += 1
                    entry["calls"] += run["calls"]
                    entry["first_at"] = entry["first_at"] or run["started_at"]
                    entry["last_at"] = max(entry["last_at"] or "", run["ended_at"])
                    for key, values in (("provider_models", run["provider_models"]), ("variants", [run["variant"]]), ("families", [run["family"]])):
                        entry[key].extend(value for value in values if value and value not in entry[key])
            owners: dict[str, bool] = {}
            for design_id, entry in empty.items():
                entry["full"] = self._full(db, design_id, owners)
        return empty

    def runs(self, design_id: str) -> list[dict[str, Any]]:
        """The design's logged runs, oldest first."""
        if not self.exists():
            return []
        with closing(self.connect()) as db:
            rows = db.execute(f"{self.SELECT_RUNS} WHERE r.design_id=? ORDER BY r.started_at, r.rowid", (design_id,)).fetchall()
        return [self._run(row) for row in rows]

    def run(self, design_id: str, run_id: str) -> dict[str, Any]:
        if self.exists():
            with closing(self.connect()) as db:
                row = db.execute(f"{self.SELECT_RUNS} WHERE r.design_id=? AND r.run_id=?", (design_id, run_id)).fetchone()
            if row is not None:
                return self._run(row)
        raise NotFound("no detailed log for this run")

    def calls(self, design_id: str, run_id: str) -> list[dict[str, Any]]:
        """Every recorded attempt of the run, in order."""
        if not self.exists():
            return []
        with closing(self.connect()) as db:
            rows = db.execute("SELECT * FROM trace_calls WHERE design_id=? AND run_id=? ORDER BY seq, attempt", (design_id, run_id)).fetchall()
        calls = []
        for row in rows:
            call = {key: row[key] for key in row.keys() if key != "design_id"}
            call["ok"], call["complete"] = bool(call["ok"]), bool(call["complete"])
            call["model"] = _json(call["model"], {})
            call["usage"] = _json(call["usage"], {})
            call["message_shas"] = _json(call["message_shas"], [])
            calls.append(call)
        return calls

    def bodies(self, design_id: str, shas: Iterable[str]) -> dict[str, Any]:
        """The stored bodies for these digests, parsed; a body never stored is absent."""
        wanted = sorted({sha for sha in shas if isinstance(sha, str)})
        found: dict[str, Any] = {}
        if not wanted or not self.exists():
            return found
        with closing(self.connect()) as db:
            for chunk in _chunks(wanted):
                for row in db.execute(f"SELECT sha256, body FROM trace_blobs WHERE design_id=? AND sha256 IN ({','.join('?' * len(chunk))})", (design_id, *chunk)):
                    found[row["sha256"]] = json.loads(row["body"])
        return found

    # -- removing --------------------------------------------------------------

    def clear(self, design_id: str) -> None:
        """Remove the design's recorded runs; the switch stays as it is."""
        if not self.exists():
            return
        with closing(self.connect()) as db, db:
            for table in ("trace_calls", "trace_blobs", "trace_runs", "trace_choices"):
                db.execute(f"DELETE FROM {table} WHERE design_id=?", (design_id,))
            db.execute("UPDATE trace_designs SET bytes=0, updated_at=? WHERE design_id=?", (stamp(), design_id))

    def purge(self, design_id: str) -> None:
        """Remove everything of the design, its switch included."""
        if not self.exists():
            return
        with closing(self.connect()) as db, db:
            for table in ("trace_calls", "trace_blobs", "trace_runs", "trace_choices", "trace_designs"):
                db.execute(f"DELETE FROM {table} WHERE design_id=?", (design_id,))


def _json(raw: Any, default: Any) -> Any:
    try:
        value = json.loads(raw) if isinstance(raw, str) else default
    except ValueError:
        return default
    return value if isinstance(value, type(default)) else default


def _tokens(usage: Mapping[str, Any]) -> tuple[int, int]:
    def count(key: str) -> int:
        value = usage.get(key)
        return value if type(value) is int and value >= 0 else 0

    return count("input_tokens"), count("output_tokens")
