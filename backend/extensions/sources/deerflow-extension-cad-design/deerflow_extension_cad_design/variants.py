"""What a design run is told beyond the design brief, chosen by the model that runs it (roadmap item 69).

The host describes the model a run was built for (``AgentBuildContext.model``,
``ModelTraits``, extension API 0.2.22), and ``choose`` turns that and the
``variants`` block of the configuration into one ``Choice``:

- the **class** picks the variant: a local model gets ``compact`` (the brief, a
  reading line and the loop card), any other ``standard`` (the brief);
- the **family** picks a short note of its own (``notes.FAMILY_NOTES``).

A model nothing is known about gets the brief alone, which is also what
``routing: off`` gives every model. docs/model-aware-skills.md has the reasons.

**The family is not the host's family key.** ``ModelTraits.family`` is exact:
``qwen3-8-27b`` and ``qwen3-8-mtp2-27b`` are two keys, and the contract asks to
compare whole keys. The owner tunes the text per family, for every version and
every re-tuned copy at once (2026-12-31), so ``family_of`` reads only the words
the key starts with. The log keeps both.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

from .constants import COMPACT, STANDARD, TOOLLESS, VARIANTS
from .notes import FAMILY_NOTES

#: The families the text is tuned for. A name is also the words its models' keys start with;
#: a version may follow any of them (``qwen3``, ``gpt-6-2-sol``).
FAMILIES = ("claude-opus", "grok", "gpt-sol", "gpt-astra", "kimi", "deepseek", "qwen", "muse-glimmer", "nemotron", "gemma", "gpt-oss")
_STARTS = {family: re.compile(family.replace("-", r"[-\d]*-") + r"(?![a-z])") for family in FAMILIES}

AUTO, OFF = "auto", "off"
#: The configuration's ``variants`` block. ``pins`` maps a model's config name, the first words of
#: its id (``qwen3.8``) or a family to a variant.
DEFAULTS: dict[str, Any] = {"routing": AUTO, "pins": {}, "notes": True}


@dataclass(frozen=True)
class Choice:
    variant: str
    #: The model's family, or None for a model of no family above.
    family: str | None
    #: Whether the family's note rides the run.
    note: bool
    reason: str


def family_of(key: Any) -> str | None:
    """The family of a model by its ``ModelTraits.family`` key, or None.

    Only the start of the key counts, and only whole words: ``qwythos-v2`` is no
    qwen, and neither is ``fr-qwen3-5-4b-flowlang-q2``, a specialist whose base
    says little about how it follows instructions.
    """
    if not isinstance(key, str):
        return None
    return next((family for family, start in _STARTS.items() if start.match(key)), None)


def _pin(pins: Mapping[str, str], traits: Any, family: str | None) -> str | None:
    """The pin that fits this model best, or None: its config name, then the longest start of its id, then its family."""
    if traits.name in pins:
        return traits.name
    # Imported here: only a host that describes its models (API 0.2.22) has it, and only such a host gets this far.
    from deerflow_extension_api import model_family_key

    key = f"{traits.family or ''}-"
    starts = [pin for pin in pins if key.startswith(f"{model_family_key(pin)}-")]
    return max(starts, key=len, default=family if family in pins else None)


def resolve_variants(raw: Any) -> dict[str, Any]:
    """The checked ``variants`` block, in fresh containers. A key left empty in YAML is its default."""
    if raw is None:
        raw = {}
    if not isinstance(raw, Mapping):
        raise ValueError("variants must be a mapping")
    if unknown := set(raw) - set(DEFAULTS):
        raise ValueError(f"Unknown cad-design variants configuration: {', '.join(sorted(map(str, unknown)))}")
    resolved = {**DEFAULTS, **{key: value for key, value in raw.items() if value is not None}}
    # YAML 1.1 reads an unquoted `off` as False. The switch must work as it is typed; True means nothing here.
    if resolved["routing"] is False:
        resolved["routing"] = OFF
    if resolved["routing"] not in (AUTO, OFF):
        raise ValueError(f"variants.routing must be {AUTO} or {OFF}")
    pins = resolved["pins"]
    if not isinstance(pins, Mapping):
        raise ValueError("variants.pins must map a model's config name, the start of its id or a family to a variant")
    for name, variant in pins.items():
        if not isinstance(name, str) or not name or not isinstance(variant, str) or variant not in VARIANTS:
            raise ValueError(f"variants.pins must map a model's config name, the start of its id or a family to one of {', '.join(VARIANTS)}")
    if type(resolved["notes"]) is not bool:
        raise ValueError("variants.notes must be a boolean")
    return {**resolved, "pins": dict(pins)}


def choose(traits: Any, config: Mapping[str, Any], workflows: bool, *, variant: str | None = None, notes: bool | None = None) -> Choice:
    """What the run gets, by the first rule that applies.

    ``traits`` is the host's ``ModelTraits``, or None on a host older than API
    0.2.22. ``workflows`` says the run carries the workflows extension's options,
    whose Ultracode brief leaves no room. ``variant`` and ``notes`` are what the
    design was set to (``set_variant``): they win over the configuration's pins
    and ``notes``, never over ``routing: off``.
    """
    family = family_of(getattr(traits, "family", None))
    if config["routing"] == OFF:
        return Choice(STANDARD, family, False, "routing is off")
    if getattr(traits, "local", None) is None:
        return Choice(STANDARD, family, False, "unknown model")
    if getattr(traits, "tools", None) is False:
        return Choice(TOOLLESS, family, False, "the model cannot call tools")
    if workflows:
        return Choice(STANDARD, family, False, "no room beside the Ultracode brief")
    note = (config["notes"] if notes is None else notes) and bool(FAMILY_NOTES.get(family))
    if variant is not None:
        return Choice(variant, family, note, "set for this design")
    if (pin := _pin(config["pins"], traits, family)) is not None:
        return Choice(config["pins"][pin], family, note, f"pinned as {pin}")
    return Choice(COMPACT, family, note, "local model") if traits.local else Choice(STANDARD, family, note, "hosted model")
