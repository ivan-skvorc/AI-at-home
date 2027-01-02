"""Configuration for the HITL tool-approval middleware."""

from typing import Literal

from pydantic import BaseModel, Field, PrivateAttr, field_validator, model_validator

# Tools with which an agent changes itself for every later chat: its instructions
# and choice of tools, and its skills. config.example.yaml lists them under
# always_ask_tools.
AGENT_CHANGE_TOOLS = frozenset({"update_agent", "skill_manage"})


class HitlApprovalConfig(BaseModel):
    """Operator-owned policy for runtime tool approval and independent review."""

    enabled: bool = Field(
        default=False,
        description="Enable runtime approval of selected and unknown tools",
    )
    tools: list[str] = Field(
        default_factory=list,
        description="Explicitly review these tools, including trusted read tools",
    )
    non_interactive: Literal["deny", "allow"] = Field(
        default="deny",
        description="Legacy Ask-mode unattended override; Auto uncertainty and child runs still fail closed",
    )
    max_actions: int = Field(
        default=32,
        ge=0,
        description="Maximum matching tool calls included in one approval batch; 0 disables the count limit",
    )
    default_mode: Literal["ask", "auto", "full"] = "ask"
    allowed_modes: list[Literal["ask", "auto", "full"]] = Field(default_factory=lambda: ["ask", "auto"])
    review_unknown_tools: bool = Field(default=True, description="Review unknown, extension and MCP tools, ignoring remote read-only hints")
    review_mcp_tools: bool = Field(default=False, description="Review every call to an MCP server, also when review_unknown_tools is off; a remote read-only hint is ignored")
    allow_mcp_servers: list[str] = Field(
        default_factory=list,
        description="Operator-approved MCP servers by their runtime name (the mcpServers key of a deployment server); deny_tools and always_ask_tools still win",
    )
    allow_tools: list[str] = Field(default_factory=list, description="Operator-approved tool names; mandatory authorization still applies")
    deny_tools: list[str] = Field(default_factory=list, description="Always block these tools, including in Full mode")
    always_ask_tools: list[str] = Field(default_factory=list, description="Require a human in every mode; unavailable in unattended runs")
    reviewer_model: str | None = Field(default=None, description="Model profile for a separate approval call; null reuses the execution model")
    reviewer_timeout_seconds: float = Field(default=30, gt=0, le=120, allow_inf_nan=False)
    reviewer_max_input_bytes: int = Field(default=64 * 1024, ge=1024, le=512 * 1024)
    max_payload_bytes: int = Field(default=512 * 1024, ge=1024, le=2 * 1024 * 1024)
    child_approval_timeout_seconds: float = Field(default=300, gt=0, le=3600, allow_inf_nan=False)
    # Set by the host on its own copies, never by configuration. Private attributes
    # stay out of the policy digest, which binds the paused call.
    # Reject only: the run clears a pause that was left from before the policy was
    # switched off. Pinned: one run's policy, which a later save in Settings no
    # longer changes (tool_approval_overrides.pin_hitl_approval).
    _reject_only: bool = PrivateAttr(default=False)
    _pinned: bool = PrivateAttr(default=False)

    @model_validator(mode="after")
    def _validate_policy(self):
        if not self.allowed_modes or len(set(self.allowed_modes)) != len(self.allowed_modes) or self.default_mode not in self.allowed_modes:
            raise ValueError("hitl_approval.default_mode must belong to a non-empty, unique allowed_modes list")
        for names in (self.allow_tools, self.deny_tools, self.always_ask_tools):
            self._validate_tool_names(names)
        if any(not name.strip() for name in self.allow_mcp_servers) or len(set(self.allow_mcp_servers)) != len(self.allow_mcp_servers):
            raise ValueError("hitl_approval.allow_mcp_servers must hold unique, non-empty server names")
        if set(self.allow_tools) & (set(self.deny_tools) | set(self.always_ask_tools)):
            raise ValueError("hitl_approval allow rules conflict with mandatory deny/ask rules")
        return self

    @property
    def uses_modes(self) -> bool:
        """Whether Ask, Auto or Full changes anything. Denied and always asked tools are the same in each."""
        return self.enabled and bool(self.review_unknown_tools or self.review_mcp_tools or self.tools)

    @field_validator("tools")
    @classmethod
    def _validate_tool_names(cls, value: list[str]) -> list[str]:
        seen: set[str] = set()
        for name in value:
            if not isinstance(name, str) or not name.strip():
                raise ValueError("hitl_approval.tools entries must be non-empty strings")
            if name in seen:
                raise ValueError(f"hitl_approval.tools contains duplicate entry {name!r}")
            seen.add(name)
        return value
