"""Cached reads and atomic writes for the small JSON files the Web UI may change."""

from __future__ import annotations

import json
import logging
import threading
from collections.abc import Callable
from pathlib import Path
from typing import Any

from deerflow.utils.atomic_write import publish_bytes_atomically

logger = logging.getLogger(__name__)


def _signature(path: Path) -> tuple[int, int] | None:
    try:
        stat = path.stat()
    except OSError:
        return None
    return (stat.st_mtime_ns, stat.st_size)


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

    def _load(self, path: Path) -> dict[str, Any]:
        try:
            with path.open("r", encoding="utf-8") as handle:
                data = json.load(handle)
        except FileNotFoundError:
            return {}
        except (OSError, json.JSONDecodeError) as exc:
            logger.warning("%s: could not read %s (%s); using defaults", self._label, path, exc)
            return {}
        return data if isinstance(data, dict) else {}

    def read(self, path: Path) -> dict[str, Any]:
        """The file's object, or ``{}`` when it is absent or unreadable. The cached object: do not modify it."""
        signature = _signature(path)
        key = str(path)
        with self._lock:
            cached = self._cache.get(key)
            if cached is not None and cached[0] == signature:
                return cached[1]
            data = self._load(path)
            self._cache[key] = (signature, data)
            return data

    def update(self, path: Path, change: Callable[[dict[str, Any]], Any]) -> None:
        """Apply *change* to the file's current contents and replace the file atomically.

        The contents are read again under the lock, so writing one key never
        drops another key a sibling worker stored since the last read.
        """
        path.parent.mkdir(parents=True, exist_ok=True)
        with self._lock:
            data = self._load(path)
            change(data)
            publish_bytes_atomically(path, json.dumps(data, indent=2, sort_keys=True).encode("utf-8"))
            self._cache[str(path)] = (_signature(path), data)

    def reset(self) -> None:
        """Drop the cache so the next read parses the file again."""
        with self._lock:
            self._cache.clear()
