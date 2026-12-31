"""Keep a file that did not parse before a writer replaces it.

A module of its own, because the Lark broker image copies ``atomic_write.py``
without ``file_lock.py``.
"""

from __future__ import annotations

import os
import stat
from contextlib import suppress
from datetime import UTC, datetime
from pathlib import Path

from deerflow.utils.atomic_write import cleanup_failed_atomic_write
from deerflow.utils.file_lock import exclusive_file_lock


def keep_damaged_copy(path: Path, content: bytes) -> Path:
    """Keep *content*, the damaged bytes of *path*, beside it before a writer replaces the file.

    Returns ``<name>.damaged-<UTC time>``, with the mode of *path* or a tighter
    one. Raises when the copy cannot be made, so that the caller does not write.

    An earlier copy with the same bytes is used again. With the lock this gives
    one copy per damaged file, also when several workers meet it at once or a
    failing save is repeated.
    """
    with exclusive_file_lock(path.with_name(f".{path.name}.lock")):
        for earlier in path.parent.glob(f"{path.name}.damaged-*"):
            with suppress(OSError):
                if earlier.read_bytes() == content:
                    return earlier
        kept = path.with_name(f"{path.name}.damaged-{datetime.now(UTC):%Y%m%dT%H%M%S.%fZ}")
        flags = os.O_CREAT | os.O_EXCL | os.O_WRONLY | getattr(os, "O_BINARY", 0)
        fd = os.open(kept, flags, stat.S_IMODE(path.stat().st_mode))
        try:
            with os.fdopen(fd, "wb") as handle:
                handle.write(content)
                handle.flush()
                os.fsync(handle.fileno())
        except BaseException:
            cleanup_failed_atomic_write(kept)
            raise
        return kept
