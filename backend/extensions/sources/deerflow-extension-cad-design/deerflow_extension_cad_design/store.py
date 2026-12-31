"""Owner-scoped designs in one SQLite file.

A design is a title and the hidden conversation its runs use. Its versions are
not stored here: they are the folders cadkit writes in that conversation,
``/mnt/user-data/outputs/design/v<N>/``, which the page lists through the host.
Deleting a design moves it to the trash; only purging removes the row.

Files written by an earlier release also hold a ``versions`` table and a
``designs.head_version_id`` column. They keep working as they are: nothing here
reads them, inserts leave the extra column NULL, and the foreign key's cascade
removes a purged design's old version rows. The schema is never altered or
dropped, so a downgrade still opens the file. New data goes in new tables
only: ``design_choices`` holds the model, mode and effort of each design's last
prompt, ``design_runs`` the id and start time of the last run a prompt started,
``design_languages`` the language a design was created in (none: OpenSCAD),
``design_steps`` the step limit its owner chose (none: the page's default),
``design_variants`` the variant and note switch it was set to (none: the
configuration decides, variants.py), and a downgrade's ``SELECT *`` on ``designs`` never sees any of them.

The file is created on first use, not at install, so a Gateway that never opens
the page never touches DEER_FLOW_HOME. Every query that a caller reaches names
the owner, except the one the middleware uses, which binds a design to the
conversation a run executes in instead (the host already checked who owns it).
"""

from __future__ import annotations

import json
import sqlite3
import threading
import uuid
from collections.abc import Mapping
from contextlib import closing
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from .constants import CHOICE_KEYS, LANGUAGES, OPENSCAD, VARIANTS

#: Bounds that keep one owner's page loadable and the file small.
MAX_DESIGNS_PER_OWNER = 200
MAX_TITLE_CHARS = 120
#: The step limits a design may store: the host's own bounds on a run's
#: ``recursion_limit`` (API 0.2.18), which then clamps it to ``max_recursion_limit``.
MIN_STEPS, MAX_STEPS = 1, 100_000
DEFAULT_TITLE = "Untitled design"
#: The one mode a new design never starts in (``create_design``).
FLASH_MODE = "flash"
FIELDS = ("id", "title", "thread_id", "run_id", "created_at", "updated_at", "deleted_at")


class NotFound(LookupError):
    """The design does not exist for this owner."""


class Conflict(RuntimeError):
    """The request is valid but the record's state refuses it."""


def now() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds").replace("+00:00", "Z")


def new_id() -> str:
    return uuid.uuid4().hex


def clean_title(value: Any) -> str:
    if value is None:
        return DEFAULT_TITLE
    if not isinstance(value, str):
        raise ValueError("title must be text")
    title = " ".join(value.split())[:MAX_TITLE_CHARS]
    return title or DEFAULT_TITLE


class Store:
    def __init__(self, path: str | Path):
        self.path = Path(path)
        if not self.path.is_absolute():
            raise ValueError("storage_path must be absolute")
        self._ready = False
        self._lock = threading.Lock()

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
        # An earlier release's versions rows go with their design on purge.
        db.execute("PRAGMA foreign_keys=ON")
        return db

    def _create(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with closing(sqlite3.connect(self.path, timeout=10)) as db, db:
            db.execute("PRAGMA journal_mode=WAL")
            db.execute("CREATE TABLE IF NOT EXISTS designs (id TEXT PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL, thread_id TEXT NOT NULL, run_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT)")
            db.execute("CREATE INDEX IF NOT EXISTS designs_owner ON designs(owner)")
            # Added after the first release, beside designs: never a column on it.
            db.execute("CREATE TABLE IF NOT EXISTS design_choices (design_id TEXT PRIMARY KEY REFERENCES designs(id) ON DELETE CASCADE, choice TEXT NOT NULL, updated_at TEXT NOT NULL)")
            # The last run a prompt started. Unlike designs.run_id it outlives the run, so the page
            # can tell, after a reload or a reopen, whether that run left a version folder.
            db.execute("CREATE TABLE IF NOT EXISTS design_runs (design_id TEXT PRIMARY KEY REFERENCES designs(id) ON DELETE CASCADE, run_id TEXT NOT NULL, started_at TEXT NOT NULL)")
            # The language a design was created in; a design without a row is an OpenSCAD design.
            db.execute("CREATE TABLE IF NOT EXISTS design_languages (design_id TEXT PRIMARY KEY REFERENCES designs(id) ON DELETE CASCADE, language TEXT NOT NULL)")
            # The step limit the owner chose for the design's runs; no row means the page's default.
            db.execute("CREATE TABLE IF NOT EXISTS design_steps (design_id TEXT PRIMARY KEY REFERENCES designs(id) ON DELETE CASCADE, steps INTEGER NOT NULL)")
            # What the design's runs are told whatever their model, for comparing two texts on one task.
            db.execute("CREATE TABLE IF NOT EXISTS design_variants (design_id TEXT PRIMARY KEY REFERENCES designs(id) ON DELETE CASCADE, variant TEXT, notes INTEGER)")

    # -- reading ---------------------------------------------------------------

    @staticmethod
    def _design(row: sqlite3.Row) -> dict[str, Any]:
        """A design's fields, its language and its step limit.

        A row read without the joins, or an unknown language, reads as OpenSCAD;
        a missing or malformed step limit reads as None (the page's default).
        """
        keys = row.keys()
        language = row["language"] if "language" in keys else None
        steps = row["steps"] if "steps" in keys else None
        valid_steps = type(steps) is int and MIN_STEPS <= steps <= MAX_STEPS
        return {**{key: row[key] for key in FIELDS}, "language": language if language in LANGUAGES else OPENSCAD, "steps": steps if valid_steps else None}

    #: Every read of a design for a caller carries its language and its step limit.
    SELECT = "SELECT d.*, l.language, s.steps FROM designs d LEFT JOIN design_languages l ON l.design_id=d.id LEFT JOIN design_steps s ON s.design_id=d.id"

    def _owned(self, db: sqlite3.Connection, owner: str, design_id: str, *, deleted: bool | None = False) -> sqlite3.Row:
        row = db.execute(f"{self.SELECT} WHERE d.id=? AND d.owner=?", (design_id, owner)).fetchone()
        if row is None or (deleted is False and row["deleted_at"] is not None) or (deleted is True and row["deleted_at"] is None):
            raise NotFound("design unavailable")
        return row

    def list_designs(self, owner: str, *, trash: bool = False) -> list[dict[str, Any]]:
        with closing(self.connect()) as db:
            rows = db.execute(
                f"{self.SELECT} WHERE d.owner=? AND (d.deleted_at IS NOT NULL)=? ORDER BY d.updated_at DESC, d.rowid DESC",
                (owner, 1 if trash else 0),
            ).fetchall()
        return [self._design(row) for row in rows]

    def get_design(self, owner: str, design_id: str, *, deleted: bool | None = False) -> dict[str, Any]:
        with closing(self.connect()) as db:
            return self._design(self._owned(db, owner, design_id, deleted=deleted))

    # -- the run choice: model, mode and effort of a design's last prompt ------

    @staticmethod
    def _parse_choice(raw: Any) -> dict[str, str] | None:
        """A stored choice, or None. A malformed row reads as no choice, never as an error."""
        try:
            value = json.loads(raw) if isinstance(raw, str) else None
        except ValueError:
            return None
        if not isinstance(value, Mapping):
            return None
        choice = {key: value[key] for key in CHOICE_KEYS if isinstance(value.get(key), str) and value[key]}
        return choice or None

    @staticmethod
    def _put_choice(db: sqlite3.Connection, design_id: str, choice: Mapping[str, str]) -> None:
        # REPLACE gives the row a new, highest rowid: the newest write sorts first even within
        # one second or across a clock step, so "most recent" never reads a wall clock.
        db.execute("INSERT OR REPLACE INTO design_choices (design_id, choice, updated_at) VALUES (?,?,?)", (design_id, json.dumps(dict(choice), sort_keys=True), now()))

    def _recent_choice(self, db: sqlite3.Connection, owner: str) -> dict[str, str] | None:
        row = db.execute(
            "SELECT c.choice FROM design_choices c JOIN designs d ON d.id=c.design_id WHERE d.owner=? ORDER BY c.rowid DESC LIMIT 1",
            (owner,),
        ).fetchone()
        return self._parse_choice(row[0]) if row is not None else None

    def choice(self, owner: str, design_id: str) -> dict[str, str] | None:
        """The model, mode and effort the design's last prompt ran with, or None."""
        with closing(self.connect()) as db:
            self._owned(db, owner, design_id)
            row = db.execute("SELECT choice FROM design_choices WHERE design_id=?", (design_id,)).fetchone()
        return self._parse_choice(row[0]) if row is not None else None

    def last_run(self, owner: str, design_id: str) -> dict[str, str] | None:
        """The last run a prompt started, ``{id, started_at}``, kept after it ends; None before any.

        A malformed row reads as no run, never as an error.
        """
        with closing(self.connect()) as db:
            self._owned(db, owner, design_id)
            row = db.execute("SELECT run_id, started_at FROM design_runs WHERE design_id=?", (design_id,)).fetchone()
        if row is None or not all(isinstance(value, str) and value for value in (row[0], row[1])):
            return None
        return {"id": row[0], "started_at": row[1]}

    # -- for the middleware: bound to the run's conversation, not an owner -------

    def design_for_thread(self, design_id: str, thread_id: str) -> dict[str, Any] | None:
        """The live design whose conversation this is, or None. Never creates the file."""
        if not self.exists():
            return None
        with closing(self.connect()) as db:
            row = db.execute(f"{self.SELECT} WHERE d.id=? AND d.thread_id=? AND d.deleted_at IS NULL", (design_id, thread_id)).fetchone()
        return self._design(row) if row is not None else None

    def variant(self, design_id: str) -> tuple[str | None, bool | None]:
        """The variant and the note switch the design is set to, each None when the configuration decides.

        A malformed value reads as None. Never creates the file.
        """
        if not self.exists():
            return None, None
        with closing(self.connect()) as db:
            row = db.execute("SELECT variant, notes FROM design_variants WHERE design_id=?", (design_id,)).fetchone()
        if row is None:
            return None, None
        return row["variant"] if row["variant"] in VARIANTS else None, bool(row["notes"]) if row["notes"] in (0, 1) else None

    # -- writing ---------------------------------------------------------------

    @staticmethod
    def _check_steps(steps: Any) -> None:
        if steps is not None and (type(steps) is not int or not MIN_STEPS <= steps <= MAX_STEPS):
            raise ValueError(f"steps must be a whole number from {MIN_STEPS} to {MAX_STEPS}")

    def create_design(self, owner: str, design_id: str, title: str, thread_id: str, *, choice: Mapping[str, str] | None = None, language: str = OPENSCAD, steps: int | None = None) -> dict[str, Any]:
        """Create a design in ``language``. It starts from ``choice``, else from the owner's most recent one.

        ``steps`` is the step limit of its runs; None leaves it to the page's default.

        Flash is never carried over: a new design keeps the model (and the
        subagent model) but opens in that model's default mode and effort.
        Flash turns thinking off, or the effort to none, where the model allows
        it, so one quick Flash design made every later one think less. A design
        that runs in Flash still keeps Flash as its own choice.
        """
        if language not in LANGUAGES:
            raise ValueError(f"language must be one of {', '.join(LANGUAGES)}")
        self._check_steps(steps)
        stamp = now()
        with closing(self.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            if db.execute("SELECT count(*) FROM designs WHERE owner=?", (owner,)).fetchone()[0] >= MAX_DESIGNS_PER_OWNER:
                raise Conflict(f"You have {MAX_DESIGNS_PER_OWNER} designs; purge some from the trash first")
            start = dict(choice) if choice else self._recent_choice(db, owner)
            if start and start.get("mode") == FLASH_MODE:
                start = {key: value for key, value in start.items() if key not in ("mode", "reasoning_effort")}
            db.execute(
                "INSERT INTO designs (id, owner, title, thread_id, created_at, updated_at) VALUES (?,?,?,?,?,?)",
                (design_id, owner, title, thread_id, stamp, stamp),
            )
            db.execute("INSERT INTO design_languages (design_id, language) VALUES (?,?)", (design_id, language))
            if steps is not None:
                db.execute("INSERT INTO design_steps (design_id, steps) VALUES (?,?)", (design_id, steps))
            if start:
                self._put_choice(db, design_id, start)
        return self.get_design(owner, design_id)

    def rename(self, owner: str, design_id: str, title: str) -> dict[str, Any]:
        with closing(self.connect()) as db, db:
            self._owned(db, owner, design_id)
            db.execute("UPDATE designs SET title=?, updated_at=? WHERE id=?", (title, now(), design_id))
        return self.get_design(owner, design_id)

    def set_steps(self, owner: str, design_id: str, steps: int | None) -> dict[str, Any]:
        """Set the design's step limit; None returns it to the page's default.

        Leaves ``designs.updated_at`` alone: it orders the list by work done.
        """
        self._check_steps(steps)
        with closing(self.connect()) as db, db:
            self._owned(db, owner, design_id)
            if steps is None:
                db.execute("DELETE FROM design_steps WHERE design_id=?", (design_id,))
            else:
                db.execute("INSERT OR REPLACE INTO design_steps (design_id, steps) VALUES (?,?)", (design_id, steps))
        return self.get_design(owner, design_id)

    def set_variant(self, owner: str, design_id: str, variant: str | None, notes: bool | None) -> None:
        """Set the text of the design's next runs, whatever their model; None leaves it to the configuration."""
        if variant is not None and variant not in VARIANTS:
            raise ValueError(f"variant must be one of {', '.join(VARIANTS)}, or null")
        if notes is not None and type(notes) is not bool:
            raise ValueError("notes must be true, false or null")
        with closing(self.connect()) as db, db:
            self._owned(db, owner, design_id)
            db.execute("DELETE FROM design_variants WHERE design_id=?", (design_id,))
            if variant is not None or notes is not None:
                db.execute("INSERT INTO design_variants (design_id, variant, notes) VALUES (?,?,?)", (design_id, variant, notes))

    def delete(self, owner: str, design_id: str) -> dict[str, Any]:
        with closing(self.connect()) as db, db:
            self._owned(db, owner, design_id)
            db.execute("UPDATE designs SET deleted_at=? WHERE id=?", (now(), design_id))
        return self.get_design(owner, design_id, deleted=True)

    def restore(self, owner: str, design_id: str) -> dict[str, Any]:
        with closing(self.connect()) as db, db:
            self._owned(db, owner, design_id, deleted=True)
            db.execute("UPDATE designs SET deleted_at=NULL, updated_at=? WHERE id=?", (now(), design_id))
        return self.get_design(owner, design_id)

    def purge(self, owner: str, design_id: str) -> None:
        with closing(self.connect()) as db, db:
            self._owned(db, owner, design_id, deleted=True)
            db.execute("DELETE FROM designs WHERE id=?", (design_id,))

    def set_run(self, owner: str, design_id: str, run_id: str | None, *, choice: Mapping[str, str] | None = None, started_at: str | None = None) -> None:
        """Record the design's active run and, with ``choice``, what that run was started with.

        A run also becomes the design's last run (``last_run``), started at
        ``started_at`` (default now); clearing the active run with None keeps it.
        The choice goes to its own table and leaves ``designs.updated_at`` to the
        run: the list order and the page's thumbnail cache are keyed on it.
        """
        stamp = now()
        with closing(self.connect()) as db, db:
            self._owned(db, owner, design_id)
            db.execute("UPDATE designs SET run_id=?, updated_at=? WHERE id=?", (run_id, stamp, design_id))
            if run_id is not None:
                db.execute("INSERT OR REPLACE INTO design_runs (design_id, run_id, started_at) VALUES (?,?,?)", (design_id, run_id, started_at or stamp))
            if choice:
                self._put_choice(db, design_id, choice)
