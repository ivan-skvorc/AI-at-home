"""Fork feature. Which configured models run on the local Ollama daemon."""

from __future__ import annotations

# The provider class the sync writes for every local entry. Matched on the class
# name so a `use:` written with either separator (`module:Class`, `module.Class`)
# resolves the same way.
_OLLAMA_CHAT_CLASS = "ChatOllama"


def is_ollama_model(model: object) -> bool:
    """Whether a config entry is served through the Ollama client.

    Ollama reached through an OpenAI-compatible entry reads as hosted: nothing in
    such an entry says where its endpoint runs.
    """
    use = getattr(model, "use", None)
    if not isinstance(use, str):
        return False
    return use.rsplit(":", 1)[-1].rsplit(".", 1)[-1] == _OLLAMA_CHAT_CLASS
