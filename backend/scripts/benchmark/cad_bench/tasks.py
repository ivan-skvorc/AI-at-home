"""The bench's design tasks: a prompt, and what a right part measures."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

TASKS_DIR = Path(__file__).parent / "tasks"


class BenchError(RuntimeError):
    """Something the owner has to change before the bench can go on; the text says what."""


@dataclass(frozen=True)
class Task:
    id: str
    title: str
    kind: str  # "single" or "multi", the number of bodies the part has
    prompt: str
    expect: dict[str, Any]


def load_tasks(names: list[str] | None = None, folder: Path = TASKS_DIR) -> list[Task]:
    """The tasks in ``names``, in that order; every task, single bodies first, without names."""
    found = {}
    for path in sorted(folder.glob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        found[data["id"]] = Task(**data)
    if not names:
        return sorted(found.values(), key=lambda task: (task.kind != "single", task.id))
    unknown = [name for name in names if name not in found]
    if unknown:
        raise BenchError(f"No task named {', '.join(unknown)}. The tasks are: {', '.join(found)}.")
    return [found[name] for name in dict.fromkeys(names)]
