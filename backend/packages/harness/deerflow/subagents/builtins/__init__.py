"""Built-in subagent configurations."""

from .bash_agent import BASH_AGENT_CONFIG
from .general_purpose import GENERAL_PURPOSE_CONFIG
from .shipped_kinds import CODER_CONFIG, NEEDS_SHELL, PLANNER_CONFIG, READER_CONFIG, REVIEWER_CONFIG

__all__ = [
    "GENERAL_PURPOSE_CONFIG",
    "BASH_AGENT_CONFIG",
    "READER_CONFIG",
    "PLANNER_CONFIG",
    "REVIEWER_CONFIG",
    "CODER_CONFIG",
    "NEEDS_SHELL",
]

# Registry of built-in subagents
BUILTIN_SUBAGENTS = {
    "general-purpose": GENERAL_PURPOSE_CONFIG,
    "bash": BASH_AGENT_CONFIG,
    # Fork (FORK.md §60): the kinds coding harnesses converged on.
    "reader": READER_CONFIG,
    "planner": PLANNER_CONFIG,
    "reviewer": REVIEWER_CONFIG,
    "coder": CODER_CONFIG,
}

# Kinds added after installs could already define agents of their own: a
# ``custom_agents`` or managed definition with one of these names keeps it
# (``registry.get_subagent_config``). ``general-purpose`` and ``bash`` keep
# upstream's rule that a built-in wins.
YIELDING_BUILTINS = frozenset({"reader", "planner", "reviewer", "coder"})
