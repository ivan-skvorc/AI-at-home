"""Fork feature. Which models run on the local Ollama daemon, and which of those are specialists."""

from __future__ import annotations

import fnmatch
from collections.abc import Iterable

# The provider class the sync writes for every local entry. Matched on the class
# name so a `use:` written with either separator (`module:Class`, `module.Class`)
# resolves the same way.
_OLLAMA_CHAT_CLASS = "ChatOllama"

#: Names of tunes that answer one fixed prompt and call no tools. The launch sync
#: writes no model entry for them. ``scripts/sync-ollama-models.py`` runs under
#: plain python3 and holds its own copy of this rule, which
#: ``test_sync_ollama_models.py`` compares with this one.
SPECIALIST_PATTERNS = ("fr-*", "flowlang-*")


def is_ollama_model(model: object) -> bool:
    """Whether a config entry is served through the Ollama client.

    Ollama reached through an OpenAI-compatible entry reads as hosted: nothing in
    such an entry says where its endpoint runs.
    """
    use = getattr(model, "use", None)
    if not isinstance(use, str):
        return False
    return use.rsplit(":", 1)[-1].rsplit(".", 1)[-1] == _OLLAMA_CHAT_CLASS


def is_ollama_cloud_model(model: object) -> bool:
    """Whether an Ollama entry names a model of Ollama's own cloud, such as ``gpt-oss:120b-cloud``.

    The local daemon serves it, and the prompt still leaves the machine.
    """
    tag = getattr(model, "model", None)
    return isinstance(tag, str) and tag.endswith(("-cloud", ":cloud"))


def runs_on_own_card(model: object) -> bool:
    """Whether a config entry's model is computed by an Ollama of this install, not by Ollama's cloud."""
    return is_ollama_model(model) and not is_ollama_cloud_model(model)


def tagged_name(name: str) -> str:
    """``name`` with the ``:latest`` Ollama assumes when a name has no tag."""
    return name if ":" in name.rsplit("/", 1)[-1] else f"{name}:latest"


def is_specialist(name: str, extra_patterns: Iterable[str] = ()) -> bool:
    """Whether an Ollama model is a tune for one fixed prompt, by its whole name.

    ``extra_patterns`` is ``ollama.specialist_patterns``. Case is ignored, and a
    namespace counts: ``hf.co/me/fr-model`` is not one of this owner's tunes.
    """
    return any(fnmatch.fnmatchcase(name.lower(), pattern.lower()) for pattern in (*SPECIALIST_PATTERNS, *extra_patterns))
