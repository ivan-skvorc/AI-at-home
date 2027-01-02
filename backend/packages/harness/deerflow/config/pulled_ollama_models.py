"""Ollama models downloaded or deleted in Settings → Models, until the next launch (fork feature).

``scripts/sync-ollama-models.py`` writes the installed models into ``config.yaml``
at every launch. Between two launches nothing can: ``make up`` mounts
``config.yaml`` read-only, and no API writes it. So a model that Settings
downloads or deletes is noted in ``ollama-models.json`` under the DeerFlow home,
and every config read puts the note on top of the file:

* ``entries``: the entries of downloaded models, exactly as the sync will write
  them. A name that ``config.yaml`` has wins.
* ``deleted``: models whose entries in ``config.yaml`` are hidden, each with the
  address of the daemon. A hidden entry can be the only place that names it.

The launch sync removes the file once the daemon has told it what is installed,
because its own entries in ``config.yaml`` are right again from then on. When the
PC that runs Ollama is off at a launch, the note stays. An entry outside the sync's
markers, by hand or from ``make setup``, is the operator's: the sync leaves it, so a
deleted model that has one is offered again until the entry is removed by hand.
"""

from __future__ import annotations

import logging
import threading
from collections.abc import Callable
from pathlib import Path
from typing import TYPE_CHECKING, Any

from deerflow.config.json_file_store import JsonFileStore
from deerflow.config.model_config import ModelConfig
from deerflow.models.local import is_ollama_model, tagged_name
from deerflow.utils.file_lock import exclusive_file_lock

if TYPE_CHECKING:
    from deerflow.config.app_config import AppConfig

logger = logging.getLogger(__name__)

#: ``scripts/sync-ollama-models.py`` names it too.
PULLED_MODELS_FILENAME = "ollama-models.json"

_store = JsonFileStore("ollama_models")
_lock = threading.Lock()
# (config as read from the file, note, config with the note on top)
_cache: tuple[AppConfig, dict[str, Any], AppConfig] | None = None


def _path() -> Path:
    from deerflow.config.paths import get_paths

    return get_paths().base_dir / PULLED_MODELS_FILENAME


def _update(change: Callable[[dict[str, Any], dict[str, str]], None]) -> None:
    path = _path()
    path.parent.mkdir(parents=True, exist_ok=True)

    def apply(data: dict[str, Any]) -> None:
        entries, deleted = _contents(data)
        change(entries, deleted)
        data.clear()
        data.update(entries=entries, deleted=deleted)

    with exclusive_file_lock(path.with_name(f"{path.name}.lock")):
        _store.update(path, apply)


def record_pulled(entry: dict[str, Any]) -> None:
    """Offer a downloaded model until ``config.yaml`` has it. ``entry`` is what the sync writes."""
    ModelConfig.model_validate(entry)

    def change(entries: dict[str, Any], deleted: dict[str, str]) -> None:
        entries[entry["name"]] = entry
        deleted.pop(tagged_name(entry["name"]), None)

    _update(change)


def record_deleted(name: str, base_url: str) -> None:
    """Hide a model deleted from the daemon at ``base_url`` until the next launch."""

    def change(entries: dict[str, Any], deleted: dict[str, str]) -> None:
        entries.pop(name, None)
        deleted[tagged_name(name)] = base_url

    _update(change)


def addresses_of_deleted() -> list[str]:
    """The daemons whose models were deleted. Without them, deleting the last model would lose the daemon."""
    return list(_contents(_store.read(_path()))[1].values())


def _contents(data: dict[str, Any]) -> tuple[dict[str, Any], dict[str, str]]:
    entries, deleted = data.get("entries"), data.get("deleted")
    return (
        dict(entries) if isinstance(entries, dict) else {},
        {name: url for name, url in deleted.items() if isinstance(url, str)} if isinstance(deleted, dict) else {},
    )


def _models(entries: dict[str, Any]) -> list[ModelConfig]:
    models = []
    for name, entry in entries.items():
        try:
            model = ModelConfig.model_validate(entry)
            # The file says what Ollama holds. It must not become a second place
            # that names classes to import.
            if model.name != name or not is_ollama_model(model):
                raise ValueError("not an entry of this model")
        except ValueError as exc:
            logger.warning("ollama_models: ignoring a damaged entry in %s (%s)", PULLED_MODELS_FILENAME, type(exc).__name__)
            continue
        models.append(model)
    return models


def merge_pulled_ollama_models(config: AppConfig) -> AppConfig:
    """``config`` with the downloads and deletions since the last launch; never changes ``config``."""
    global _cache
    data = _store.read(_path())
    if not data:
        return config
    with _lock:
        # The store returns the same object until the file changes.
        if _cache is not None and _cache[0] is config and _cache[1] is data:
            return _cache[2]
        entries, deleted = _contents(data)
        kept = [model for model in config.models if not (is_ollama_model(model) and tagged_name(model.model) in deleted)]
        names = {model.name for model in kept}
        result = config.model_copy(update={"models": [*kept, *(model for model in _models(entries) if model.name not in names)]})
        result._models_by_name = {model.name: model for model in result.models}
        _cache = (config, data, result)
        return result
