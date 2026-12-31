"""Cached reads and atomic writes for the small JSON files the Web UI may change."""

from __future__ import annotations

import json
import logging
import threading
from collections.abc import Callable
from pathlib import Path
from typing import Any

from deerflow.utils.atomic_write import publish_bytes_atomically
from deerflow.utils.damaged_file import keep_damaged_copy

logger = logging.getLogger(__name__)


def _signature(path: Path) -> tuple[int, int] | None:
    try:
        stat = path.stat()
    except OSError:
        return None
    return (stat.st_mtime_ns, stat.st_size)


def _load(path: Path) -> tuple[dict[str, Any], bytes | None]:
    """The file's object, plus the file's bytes when they are damaged: not a JSON object.

    An absent file is an empty object. A file that cannot be read raises
    ``OSError``, because nobody knows what it holds.
    """
    try:
        content = path.read_bytes()
    except FileNotFoundError:
        return {}, None
    try:
        data = json.loads(content.decode("utf-8"))
    except ValueError:  # neither UTF-8 nor JSON
        return {}, content
    return (data, None) if isinstance(data, dict) else ({}, content)


class JsonFileStore:
    """JSON-object files that several Gateway workers read and rewrite.

    A read parses the file again only when its ``(mtime_ns, size)`` changed, so
    hot paths stay cheap and a sibling worker's write or a hand edit is still
    picked up without a restart.
    """

    def __init__(self, label: str) -> None:
        self._label = label
        self._lock = threading.Lock()
        self._cache: dict[str, tuple[tuple[int, int] | None, dict[str, Any]]] = {}
        # Files whose last read failed, so that a hot path logs an outage once.
        self._unreadable: set[str] = set()

    def read(self, path: Path, *, strict: bool = False) -> dict[str, Any]:
        """The file's object, or ``{}`` when it is absent or damaged. The cached object: do not modify it.

        A file that cannot be read also gives ``{}``, which suits settings that
        have defaults. *strict* raises the ``OSError`` instead, for a caller
        that writes back what it read or that must not show "empty".
        """
        signature = _signature(path)
        key = str(path)
        with self._lock:
            cached = self._cache.get(key)
            # No signature: absent, or in a folder that cannot be searched. Only a read tells which.
            if signature is not None and cached is not None and cached[0] == signature:
                return cached[1]
            try:
                data, damaged = _load(path)
            except OSError as exc:
                if strict:
                    raise
                # Not cached: a repaired permission leaves the signature as it was.
                if key not in self._unreadable:
                    self._unreadable.add(key)
                    logger.warning("%s: could not read %s (%s); using defaults", self._label, path, exc)
                return {}
            self._unreadable.discard(key)
            if damaged is not None:
                logger.warning("%s: %s is not a JSON object; using defaults", self._label, path)
            self._cache[key] = (signature, data)
            return data

    def update(self, path: Path, change: Callable[[dict[str, Any]], Any]) -> None:
        """Apply *change* to the file's current contents and replace the file atomically.

        The contents are read again under the lock, so writing one key never
        drops another key a sibling worker stored since the last read.

        A write never destroys what it could not read: a file that cannot be
        read fails the write, and a damaged one is first kept beside the new one.
        """
        path.parent.mkdir(parents=True, exist_ok=True)
        with self._lock:
            data, damaged = _load(path)
            if damaged is not None:
                kept = keep_damaged_copy(path, damaged)
                logger.error("%s: %s is not a JSON object; kept it as %s and starting it again from empty", self._label, path, kept)
            change(data)
            publish_bytes_atomically(path, json.dumps(data, indent=2, sort_keys=True).encode("utf-8"))
            self._cache[str(path)] = (_signature(path), data)

    def reset(self) -> None:
        """Drop the cache so the next read parses the file again."""
        with self._lock:
            self._cache.clear()
            self._unreadable.clear()
