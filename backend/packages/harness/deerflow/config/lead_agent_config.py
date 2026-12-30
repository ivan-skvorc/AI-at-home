from pydantic import BaseModel, Field, ValidationInfo, field_validator

from deerflow.config._boolean_guards import reject_boolean


def positive_recursion_limit(value: object) -> int | None:
    """Accept only positive integer step limits, excluding booleans."""
    return value if isinstance(value, int) and not isinstance(value, bool) and value > 0 else None


class LeadAgentConfig(BaseModel):
    """Operator-owned budget for Lead Agent runs."""

    # Fork: off by default (upstream ships 50). Settings -> Run limits
    # (FORK.md §46) and Double Plus Ultracode (§44) own the step budget here, and
    # the web UI sends its own step limit; a second, shorter budget would end
    # long runs at a limit no page shows. An operator can still opt in.
    max_turns: int | None = Field(
        default=None,
        ge=1,
        description=(
            "Turn budget for Lead Agent runs (one turn = one model call plus the tools it runs). "
            "The runtime converts it into LangGraph super-steps from the assembled middleware chain. "
            "Null (the default) uses the top-level recursion_limit as a raw super-step default instead."
        ),
    )

    @field_validator("max_turns", mode="before")
    @classmethod
    def _reject_boolean_max_turns(cls, value: object, info: ValidationInfo) -> object:
        return reject_boolean(value, info, kind="an integer")
