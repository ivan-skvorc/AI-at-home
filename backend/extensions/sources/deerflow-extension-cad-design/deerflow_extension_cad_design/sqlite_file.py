"""A SQLite file of this extension, created on first use.

Creation waits for the first connection so a Gateway that never opens the page
never touches DEER_FLOW_HOME. WAL and the lock timeout let parallel runs write
at once.
"""

from __future__ import annotations

import sqlite3
import threading
from contextlib import closing
from pathlib import Path

LOCK_TIMEOUT_SECONDS = 10


class SqliteFile:
    #: What creates the file's objects. Each statement leaves an existing object
    #: as it is, because files of earlier releases must keep opening.
    SCHEMA: tuple[str, ...] = ()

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
        db = sqlite3.connect(self.path, timeout=LOCK_TIMEOUT_SECONDS)
        db.row_factory = sqlite3.Row
        return db

    def _create(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with closing(sqlite3.connect(self.path, timeout=LOCK_TIMEOUT_SECONDS)) as db, db:
            db.execute("PRAGMA journal_mode=WAL")
            for statement in self.SCHEMA:
                db.execute(statement)
