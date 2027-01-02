"""Configuration for HarnessGuard tool-loop interceptor middleware."""

from __future__ import annotations

from pydantic import BaseModel, Field


class HarnessGuardConfig(BaseModel):
    """Configuration for system harness tool-loop interception, optional write-verification,
    and anti-doom-loop mechanisms."""

    enabled: bool = Field(
        default=True,
        description="Whether the HarnessGuard tool-loop interceptor middleware is enabled",
    )
    write_verify_syntax: bool = Field(
        default=False,
        description="Whether to perform pre-execution syntax validation on .py/.pyi (ast.parse), .json (json.loads), .yaml/.yml (yaml.compose_all) and .toml (tomllib) str_replace edits",
    )
    block_on_syntax_error: bool = Field(
        default=True,
        description="Whether to reject the write immediately if a syntax error is detected",
    )
    verify_before_finish: bool = Field(
        default=True,
        description=("Remind the lead agent once, before its final answer, when it edited code files in this run and ran no command afterwards, so it runs the tests or says why it could not. Applies only when the agent has the bash tool."),
    )
    check_after_edit: bool = Field(
        default=False,
        description=(
            "After a successful write_file or str_replace, run the project's own fast checker (ruff, ESLint, tsc or gofmt, only when it is already installed) on that file in the sandbox and append its first problems to the result. "
            "Advisory. Applies only when the agent has the bash tool, and never where tool approvals or a guardrail provider judge each command."
        ),
    )
    check_after_edit_timeout_seconds: int = Field(
        default=8,
        ge=1,
        le=60,
        description="Time box of one checker after an edit; a TypeScript file has two, ESLint and tsc. A checker that runs out of time in a project is skipped there for the rest of the run",
    )
    continue_announced_step: bool = Field(
        default=False,
        description=(
            'Send "Continue." once per user message when a local model (the Ollama client, with tools) ends its reply by announcing its next step in English ("Now let me run the tests:") without making the call. '
            "The chat shows a line under that reply. Hosted models are never continued."
        ),
    )
    targeted_hints_enabled: bool = Field(
        default=True,
        description="Whether to analyze tool error outputs and append actionable targeted hints",
    )
    max_repeated_error_signatures: int = Field(
        default=2,
        ge=1,
        description="Threshold of consecutive identical error signatures before triggering a critical repetition warning",
    )
    detect_alternating_loops: bool = Field(
        default=True,
        description="Whether to detect A -> B -> A -> B alternating failure patterns between different tools",
    )
    max_loop_history: int = Field(
        default=20,
        ge=5,
        description="Sliding window size of recent tool calls tracked for loop and pattern detection",
    )
    max_tracked_scopes: int = Field(
        default=1000,
        ge=10,
        description="Maximum number of tracked thread/run scopes retained in the bounded LRU history cache",
    )
