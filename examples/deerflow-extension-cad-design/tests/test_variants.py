"""What a run is told, chosen by its model: the families, the rules and the configuration (variants.py)."""

import re
import subprocess
import sys
from pathlib import Path

import pytest
from deerflow_extension_api import ModelTraits, model_family_key

from deerflow_extension_cad_design.constants import LANGUAGES
from deerflow_extension_cad_design.notes import COMPACT_READING, FAMILY_NOTES, LOOP_CARD
from deerflow_extension_cad_design.variants import DEFAULTS, FAMILIES, Choice, choose, family_of, resolve_variants

SKILL = Path(__file__).resolve().parents[3] / "skills/public/cad-modeling"

#: The model ids the owner runs, on every route, by the family whose note they get.
MODELS = {
    "claude-opus": ["claude-opus-5-6", "anthropic/claude-opus-5.6", "~anthropic/claude-opus-latest", "claude-3-opus-20240229"],
    "grok": ["grok-4.7", "x-ai/grok-4.7", "grok-4.7-fast"],
    "gpt-sol": ["gpt-6.2-sol", "openai/gpt-6.2-sol"],
    "gpt-astra": ["gpt-6.3-astra", "openai/gpt-6.3-astra", "gpt-6.2-astra-pro"],
    "kimi": ["kimi-k3.1-pro", "moonshotai/kimi-k3.1-pro"],
    "deepseek": ["deepseek-flash", "deepseek/deepseek-v4.1-flash-1214"],
    "qwen": [
        "qwen3-coder-next:latest",
        "huihui_ai/Qwen4-abliterated:latest",
        "qwen3.5:122b",
        "qwen3.5:9b",
        "qwen3.5:4b",
        "qwen4:35b-a3b",
        "qwen2.5-coder:7b",
        "qwen3.6:35b",
        "qwen3.8:27b",
        "brutal-ai/qwen3.8-27b-abliterated:q5km",
        "qwen3.8-mtp2:27b",
    ],
    "muse-glimmer": ["muse-glimmer-1.5-uncensored:latest", "muse-glimmer-1.5:30b"],
    "gpt-oss": ["huihui_ai/gpt-oss-abliterated:20b", "gpt-oss:20b", "gpt-oss:120b"],
    "nemotron": ["nemotron-3.5-lightning:30b"],
    "gemma": ["gemma4:e4b", "gemma4:12b", "gemma4:26b", "gemma4:31b"],
    # Its base is a qwen, but a coding specialist follows instructions its own way.
    None: [
        "qwythos-v2:latest",
        "inkling-2-mini:latest",
        "flint-1.1:latest",
        "flowlang-4b-v7:latest",
        "fr-qwen3.5-4b-flowlang-q1:latest",
        "fr-qwen3.5-4b-flowlang-q2:latest",
        "mimo-v2.6:9b",
        "granite4.2:30b",
        "granite4.2:8b",
        "ornith-1.5:35b",
        "ornith-1.5:9b",
        "claude-sonnet-5-6",
        "gpt-6.1-terra",
        # A family's words count whole and at the start only.
        "gpt-solar",
        "grokking-1b",
        "my-qwen3:8b",
        "",
    ],
}


@pytest.mark.parametrize("family, model_id", [(family, model_id) for family, ids in MODELS.items() for model_id in ids])
def test_a_family_covers_its_versions_and_re_tuned_copies(family, model_id):
    assert family_of(model_family_key(model_id)) == family


def test_the_families_are_the_owners_and_an_unknown_key_has_none():
    assert set(FAMILIES) == {family for family in MODELS if family}
    assert set(FAMILY_NOTES) <= set(FAMILIES), "a note under another name would never ride"
    assert family_of(None) is None and family_of(7) is None


def traits(model_id="gpt-oss:120b", *, local=True, **others):
    return ModelTraits(**{"name": model_id, "model_id": model_id, "family": model_family_key(model_id), "local": local, "tools": True, **others})


LOCAL, CLOUD, OTHER = traits(), traits("claude-opus-5-6", local=False), traits("granite4.2:30b")
PINNED = {"gpt-oss:120b": "standard", "gpt-oss": "compact", "claude-opus": "compact"}
QWENS = {"qwen": "compact", "qwen3.8": "standard"}


@pytest.mark.parametrize(
    "given, config, workflows, forced, expected",
    [
        # The class decides the variant, the family the note.
        (LOCAL, {}, False, {}, Choice("compact", "gpt-oss", True, "local model")),
        (CLOUD, {}, False, {}, Choice("standard", "claude-opus", True, "hosted model")),
        (OTHER, {}, False, {}, Choice("compact", None, False, "local model")),
        # A family without a note.
        (traits("deepseek-flash", local=False), {}, False, {}, Choice("standard", "deepseek", False, "hosted model")),
        # The switch wins over everything, a design's own setting included.
        (LOCAL, {"routing": "off", "pins": PINNED}, False, {"variant": "compact", "notes": True}, Choice("standard", "gpt-oss", False, "routing is off")),
        # An older host, and a model the host could not describe.
        (None, {"pins": PINNED}, False, {"variant": "compact"}, Choice("standard", None, False, "unknown model")),
        (ModelTraits(), {}, False, {}, Choice("standard", None, False, "unknown model")),
        # None is unknown, not "no": only False says the model has no tools.
        (traits(tools=None), {}, False, {}, Choice("compact", "gpt-oss", True, "local model")),
        (traits(tools=False), {"pins": PINNED}, True, {"variant": "compact"}, Choice("no-tools", "gpt-oss", False, "the model cannot call tools")),
        (LOCAL, {"pins": {"gpt-oss": "compact"}}, True, {"variant": "compact", "notes": True}, Choice("standard", "gpt-oss", False, "no room beside the Ultracode brief")),
        # A pin by config name before one by family, and the design's own setting before both.
        (LOCAL, {"pins": PINNED}, False, {}, Choice("standard", "gpt-oss", True, "pinned as gpt-oss:120b")),
        (traits("gpt-oss:20b"), {"pins": PINNED}, False, {}, Choice("compact", "gpt-oss", True, "pinned as gpt-oss")),
        # Between the two, the first words of the id: every Qwen 3.8, tunes included, or every Qwen 3.
        (traits("brutal-ai/qwen3.8-27b-abliterated:q5km"), {"pins": QWENS}, False, {}, Choice("standard", "qwen", False, "pinned as qwen3.8")),
        (traits("qwen3.5:9b"), {"pins": QWENS}, False, {}, Choice("compact", "qwen", False, "pinned as qwen")),
        (traits("qwen3.80:9b"), {"pins": QWENS}, False, {}, Choice("compact", "qwen", False, "pinned as qwen")),
        (OTHER, {"pins": {"granite4.2": "standard"}}, False, {}, Choice("standard", None, False, "pinned as granite4.2")),
        (LOCAL, {"pins": PINNED}, False, {"variant": "compact"}, Choice("compact", "gpt-oss", True, "set for this design")),
        # The notes have a switch of their own, and the design's setting wins over it both ways.
        (LOCAL, {"notes": False}, False, {}, Choice("compact", "gpt-oss", False, "local model")),
        (LOCAL, {"notes": False}, False, {"notes": True}, Choice("compact", "gpt-oss", True, "local model")),
        (LOCAL, {}, False, {"notes": False}, Choice("compact", "gpt-oss", False, "local model")),
    ],
)
def test_the_first_rule_that_applies_decides(given, config, workflows, forced, expected):
    assert choose(given, {**DEFAULTS, **config}, workflows, **forced) == expected


def test_the_window_does_not_change_the_choice():
    """A teacher sized to its card and a student at 32K get the same text."""
    for window in ({"small_window": True, "context_window": 32_768}, {"small_window": False, "context_window": 131_072}, {}):
        assert choose(traits(**window), DEFAULTS, False).variant == "compact"


def test_the_variants_block_is_checked_and_copied():
    assert resolve_variants(None) == resolve_variants({}) == {"routing": "auto", "pins": {}, "notes": True}
    # YAML reads an unquoted off as False, and an empty key as None.
    assert resolve_variants({"routing": False})["routing"] == resolve_variants({"routing": "off"})["routing"] == "off"
    assert resolve_variants({"pins": None, "notes": None}) == DEFAULTS
    given = {"pins": {"gpt-oss": "standard"}}
    resolved = resolve_variants(given)
    resolved["pins"]["qwen"] = "compact"
    resolve_variants({})["pins"]["qwen"] = "compact"
    assert given == {"pins": {"gpt-oss": "standard"}} and DEFAULTS["pins"] == {}
    for bad in (
        "off",
        [],
        {"local_class": "shared"},
        {"routing": True},
        {"routing": "on"},
        {"routing": 0},
        {"routing": []},
        {"pins": ["gpt-oss"]},
        {"pins": {"gpt-oss": "extended"}},
        # What a model without tools is told is found, never chosen.
        {"pins": {"gpt-oss": "no-tools"}},
        {"pins": {"gpt-oss": ["compact"]}},
        {"pins": {4.7: "compact"}},
        {"pins": {"": "compact"}},
        {"notes": "yes"},
        {"notes": 1},
    ):
        with pytest.raises(ValueError, match="variants"):
            resolve_variants(bad)


# -- the texts ------------------------------------------------------------------------


def test_the_added_texts_stay_short():
    """They ride every call of a design run; backend/tests/test_context_fit_critical.py measures the whole request."""
    assert len(LOOP_CARD) < 600
    assert {family: len(note) for family, note in FAMILY_NOTES.items() if len(note) > 320} == {}
    assert max(map(len, COMPACT_READING.values())) <= 320


def test_the_loop_card_names_only_cadkit_commands():
    helped = subprocess.run([sys.executable, str(SKILL / "scripts/cadkit.py"), "--help"], capture_output=True, text=True, check=True).stdout
    commands = set(re.search(r"\{([a-z,]+)\}", helped).group(1).split(","))
    named = set(re.findall(r"`([^`]+)`", LOOP_CARD))
    assert "cycle" in named and named <= commands


def test_the_reading_line_names_files_the_skill_ships():
    assert set(COMPACT_READING) == set(LANGUAGES)
    for line in COMPACT_READING.values():
        paths = re.findall(r"/mnt/skills/public/cad-modeling/(\S+\.md)", line)
        assert paths and all((SKILL / path).is_file() for path in paths)
