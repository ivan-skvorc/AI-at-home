"""Runtime-toggleable server settings (fork feature).

These are settings a user may flip from the Web UI at runtime — as opposed to
the operator's ``config.yaml``, which the UI never rewrites. Two things live
here:

* **multi-user mode** — per-user thread isolation, default on. Server-wide, so
  the write is admin-gated (in passwordless mode the built-in ``default`` user
  is admin).
* **chat folders** — the sidebar's folder registry (id, name, parent, display
  order). Per-user UI state, so it is scoped to the caller and needs no admin
  gate.
* **automatic conversation titles** — Settings -> Conversation titles
  (FORK.md §33): the caller's opt-out and title model. Per-user, like chat
  folders, and applied at run admission to every run the user owns.
* **dependency updates** — an on-demand refresh of the Camoufox browser and the
  bundled SearXNG image. This runs commands on the host, so it is admin-gated
  like multi-user mode, and takes no input from the caller at all.
* **run limits** — Settings → Run limits replaces the spend cap, tool-call
  limits, token budgets and background step limit from ``config.yaml``
  (FORK.md §46). Server-wide, so the write is admin-gated; any signed-in user
  may read what runs enforce.
* **GPU memory** — Settings → Models stores the Ollama GPU's memory (FORK.md
  §1) outside ``config.yaml``, so updates and the launch sync never reset it.
  The next launch sizes every local model's window from it. Admin-gated write.
* **tool approvals** — Settings → Tool approvals switches the approval of calls to
  MCP servers on or off and names the servers that run without asking, on top of
  ``hitl_approval`` in ``config.yaml``. Server-wide, so the write is admin-gated;
  any signed-in user may read what runs follow.
* **conversation search** — Settings → Memory decides whether the assistant may
  search its user's past conversations (FORK.md §72). Server-wide, so the write
  is admin-gated. The Search panel does not ask for it.
"""

from __future__ import annotations

import asyncio

from fastapi import APIRouter, Request
from pydantic import BaseModel, Field, StrictBool

from app.gateway.dependency_update import get_dependency_updater
from app.gateway.deps import require_admin_user
from app.gateway.persistent_writes import run_drained_write
from deerflow.config.hitl_approval_config import AGENT_CHANGE_TOOLS, HitlApprovalConfig
from deerflow.config.ollama_config import MAX_VRAM_GB, effective_vram_gb, get_saved_vram_gb, set_saved_vram_gb
from deerflow.config.run_limit_overrides import (
    RunLimitOverrides,
    effective_loop_detection,
    effective_max_recursion_limit,
    effective_recursion_limit,
    effective_spend_budget,
    effective_subagent_token_budget,
    effective_token_budget,
    get_run_limit_overrides,
    set_run_limit_overrides,
)
from deerflow.config.runtime_settings import ASSISTANT_CONVERSATION_SEARCH_KEY, is_multi_user_mode_enabled, may_assistant_search_conversations, set_multi_user_mode, set_runtime_setting
from deerflow.config.tool_approval_overrides import ToolApprovalOverrides, effective_hitl_approval, get_tool_approval_overrides, set_tool_approval_overrides
from deerflow.config.user_ui_state import (
    MAX_AUTO_TITLE_MODEL_CHARS,
    MAX_CHAT_FOLDERS,
    get_auto_title_account_state,
    get_chat_folders,
    set_auto_title_preference,
    set_chat_folders,
)
from deerflow.runtime.user_context import get_effective_user_id

router = APIRouter(prefix="/api/settings", tags=["settings"])


class MultiUserModeResponse(BaseModel):
    """Current multi-user-mode setting."""

    multi_user_mode: bool


class MultiUserModeUpdate(BaseModel):
    """Request body to toggle multi-user mode."""

    enabled: bool


@router.get("/multi-user-mode", response_model=MultiUserModeResponse)
async def get_multi_user_mode_setting() -> MultiUserModeResponse:
    """Return whether per-user thread isolation is active (default true)."""
    return MultiUserModeResponse(multi_user_mode=await asyncio.to_thread(is_multi_user_mode_enabled))


@router.put("/multi-user-mode", response_model=MultiUserModeResponse)
async def update_multi_user_mode_setting(body: MultiUserModeUpdate, request: Request) -> MultiUserModeResponse:
    """Toggle multi-user mode (admin only).

    Turning it OFF makes the server show all conversations to every login/device
    (one shared workspace). The file write is offloaded so it never blocks the
    event loop.
    """
    await require_admin_user(request, detail="Only an admin can change multi-user mode.")
    await asyncio.to_thread(set_multi_user_mode, body.enabled)
    return MultiUserModeResponse(multi_user_mode=await asyncio.to_thread(is_multi_user_mode_enabled))


class ConversationSearchSetting(BaseModel):
    """Whether the assistant may search its user's past conversations."""

    enabled: StrictBool


@router.get("/conversation-search", response_model=ConversationSearchSetting)
async def get_conversation_search_setting() -> ConversationSearchSetting:
    """Return whether the assistant may search past conversations (default true)."""
    return ConversationSearchSetting(enabled=await asyncio.to_thread(may_assistant_search_conversations))


@router.put("/conversation-search", response_model=ConversationSearchSetting)
async def update_conversation_search_setting(body: ConversationSearchSetting, request: Request) -> ConversationSearchSetting:
    """Switch the assistant's conversation search for every account (admin only). Applies to the next run."""
    await require_admin_user(request, detail="Only an admin can change the assistant's conversation search.")
    await run_drained_write("Save conversation search setting", set_runtime_setting, (), ASSISTANT_CONVERSATION_SEARCH_KEY, body.enabled)
    return ConversationSearchSetting(enabled=await asyncio.to_thread(may_assistant_search_conversations))


class ChatFolder(BaseModel):
    """One sidebar folder: a stable id, the name the user typed, and its parent.

    Membership is deliberately *not* here — a conversation records its folder in
    its own ``deerflow_folder`` thread metadata. That split is what makes a
    rename one write instead of one per conversation in the folder.

    ``parentId`` is what makes the list a tree; ``None`` is a top-level folder.
    The store repairs a dangling parent, a loop, or an over-deep chain by moving
    the offending folder to the top level rather than dropping it, so a bad
    parent link can never hide the conversations filed under it.
    """

    id: str
    name: str
    parentId: str | None = None


class ChatFoldersResponse(BaseModel):
    """The caller's sidebar folders, in display order."""

    chat_folders: list[ChatFolder]


class ChatFoldersUpdate(BaseModel):
    """Replacement folder list. Over-long lists are truncated, not rejected."""

    chat_folders: list[ChatFolder] = Field(default_factory=list)


@router.get("/chat-folders", response_model=ChatFoldersResponse)
async def get_chat_folders_setting() -> ChatFoldersResponse:
    """Return the caller's sidebar folders (durable across browsers/devices)."""
    folders = await asyncio.to_thread(get_chat_folders, get_effective_user_id())
    return ChatFoldersResponse(chat_folders=[ChatFolder(**folder) for folder in folders])


@router.put("/chat-folders", response_model=ChatFoldersResponse)
async def update_chat_folders_setting(body: ChatFoldersUpdate) -> ChatFoldersResponse:
    """Replace the caller's sidebar folders; returns the persisted value.

    An empty list is a real value (the user deleted their last folder), so it is
    stored rather than ignored. The store caps the list at ``MAX_CHAT_FOLDERS``,
    drops malformed entries and repairs the ``parentId`` links into a real
    forest, so the response is the authoritative post-write state the client
    should adopt.

    Deleting a folder here never deletes a conversation: a thread still pointing
    at a folder that no longer exists falls back to the sidebar's root list.
    """
    payload = [folder.model_dump() for folder in body.chat_folders[: MAX_CHAT_FOLDERS * 4]]
    folders = await asyncio.to_thread(set_chat_folders, get_effective_user_id(), payload)
    return ChatFoldersResponse(chat_folders=[ChatFolder(**folder) for folder in folders])


class AutoTitlePreference(BaseModel):
    """The caller's automatic-rename preference (Settings -> Conversation titles).

    ``model_name`` has three states, and the wire keeps them apart: the key
    **absent** follows ``config.yaml -> title.model_name``, ``""`` renames
    without a model call, and a name picks that model. A name is checked against
    the model catalog when a run applies it, not here, because the catalog can
    change under a stored preference. ``null`` in a request reads as absent.

    ``enabled: false`` only ever switches renaming off: the operator's
    ``title.enabled: false`` still wins over ``true``.
    """

    enabled: bool = True
    model_name: str | None = Field(default=None, max_length=MAX_AUTO_TITLE_MODEL_CHARS)


class AutoTitleAccountState(AutoTitlePreference):
    """The GET answer: the preference plus whether the account ever stored one.

    ``stored`` is read-only and GET-only. ``{"enabled": true}`` is both the
    never-set default and an explicit "on"; a browser holding an opt-out from
    before the preference moved to the account uploads it only when ``stored``
    is false, so it never overwrites an "on" saved from another device.
    """

    stored: bool = False


@router.get("/auto-title", response_model=AutoTitleAccountState, response_model_exclude_none=True)
async def get_auto_title_setting() -> AutoTitleAccountState:
    """Return the caller's auto-title preference; ``{"enabled": true, "stored": false}`` when never set."""
    preference, stored = await asyncio.to_thread(get_auto_title_account_state, get_effective_user_id())
    return AutoTitleAccountState(**preference, stored=stored)


@router.put("/auto-title", response_model=AutoTitlePreference, response_model_exclude_none=True)
async def update_auto_title_setting(body: AutoTitlePreference) -> AutoTitlePreference:
    """Replace the caller's auto-title preference; returns the stored value.

    A replace, not a patch: leaving ``model_name`` out stores "follow the
    operator's model". Applies from the next run the caller owns, whichever
    browser, device, IM channel or extension starts it.
    """
    stored = await run_drained_write(
        "Save auto-title preference",
        set_auto_title_preference,
        (),
        get_effective_user_id(),
        body.model_dump(exclude_none=True),
    )
    return AutoTitlePreference(**stored)


class DependencyUpdateResponse(BaseModel):
    """State of the on-demand Camoufox + SearXNG refresh.

    ``results`` maps each component to the updater's own outcome word — ``ok``
    (refreshed, or already current: the underlying commands are no-ops when
    nothing changed), ``skipped`` (the component is not in use, or the operator
    points at their own SearXNG), ``skipped-no-docker``, ``failed``, or
    ``timeout``. It is empty while a run is in flight and until the first run.
    """

    running: bool
    started_at: float | None = None
    finished_at: float | None = None
    results: dict[str, str] = Field(default_factory=dict)
    error: str | None = None


@router.get("/update-dependencies", response_model=DependencyUpdateResponse)
async def get_dependency_update_status() -> DependencyUpdateResponse:
    """Report whether a refresh is running and how the last one went."""
    return DependencyUpdateResponse(**get_dependency_updater().status().to_dict())


@router.post("/update-dependencies", response_model=DependencyUpdateResponse)
async def start_dependency_update(request: Request) -> DependencyUpdateResponse:
    """Refresh the Camoufox browser and the bundled SearXNG image now (admin only).

    Both are pulled on a daily throttle already; this is the "I need the newer
    build now" path. The work takes minutes and blocks, so the request only
    *starts* it — poll ``GET`` for the outcome. A second request while one is in
    flight is refused rather than queued: two concurrent pulls fight over the
    same files.
    """
    await require_admin_user(request, detail="Only an admin can update dependencies.")
    updater = get_dependency_updater()
    if not updater.begin():
        return DependencyUpdateResponse(**updater.status().to_dict())
    # Fire and forget onto a worker thread: the caller polls, and awaiting here
    # would hold an HTTP request open past every reverse-proxy read timeout.
    asyncio.get_running_loop().run_in_executor(None, updater.run)
    return DependencyUpdateResponse(**updater.status().to_dict())


class SpendCapStatus(BaseModel):
    """The spend cap runs enforce now, and whether anything can be measured."""

    enabled: bool
    daily_limit: float | None = None
    weekly_limit: float | None = None
    monthly_limit: float | None = None
    #: The pricing currency, or None when no model carries a price (the cap
    #: then measures nothing and stays off even when enabled).
    currency: str | None = None


class ToolCallLimitsStatus(BaseModel):
    enabled: bool
    warn_threshold: int
    hard_limit: int
    tool_freq_warn: int
    tool_freq_hard_limit: int
    #: YAML per-tool limits in force; empty while the page's override is set.
    tool_freq_overrides: dict[str, dict[str, int]] = Field(default_factory=dict)


class TokenBudgetStatus(BaseModel):
    enabled: bool
    max_tokens: int


class EffectiveRunLimits(BaseModel):
    spend_budget: SpendCapStatus
    loop_detection: ToolCallLimitsStatus
    token_budget: TokenBudgetStatus
    subagent_token_budget: TokenBudgetStatus
    recursion_limit: int
    max_recursion_limit: int


class RunLimitsResponse(BaseModel):
    """What runs enforce (``effective``) and which sections the page set."""

    overrides: RunLimitOverrides
    effective: EffectiveRunLimits


def _run_limits_snapshot() -> RunLimitsResponse:
    from deerflow.config import get_app_config
    from deerflow.pricing import build_pricing_map, pricing_currency

    app_config = get_app_config()
    spend = effective_spend_budget(app_config.spend_budget)
    loop = effective_loop_detection(app_config.loop_detection)
    lead_tokens = effective_token_budget(app_config.token_budget)
    # The general-purpose subagent stands for every subagent without its own
    # YAML budget; the page's override, when set, applies to all of them.
    subagent_tokens = effective_subagent_token_budget(app_config.subagents.get_token_budget_for("general-purpose", summarization_enabled=app_config.summarization.enabled))
    max_steps = effective_max_recursion_limit(app_config.max_recursion_limit)
    return RunLimitsResponse(
        overrides=get_run_limit_overrides(),
        effective=EffectiveRunLimits(
            spend_budget=SpendCapStatus(
                enabled=spend.enabled,
                daily_limit=spend.daily_limit,
                weekly_limit=spend.weekly_limit,
                monthly_limit=spend.monthly_limit,
                currency=pricing_currency(build_pricing_map(app_config.models)),
            ),
            loop_detection=ToolCallLimitsStatus(
                enabled=loop.enabled,
                warn_threshold=loop.warn_threshold,
                hard_limit=loop.hard_limit,
                tool_freq_warn=loop.tool_freq_warn,
                tool_freq_hard_limit=loop.tool_freq_hard_limit,
                tool_freq_overrides={name: {"warn": item.warn, "hard_limit": item.hard_limit} for name, item in loop.tool_freq_overrides.items()},
            ),
            token_budget=TokenBudgetStatus(enabled=lead_tokens.enabled, max_tokens=lead_tokens.max_tokens),
            subagent_token_budget=TokenBudgetStatus(enabled=subagent_tokens.enabled, max_tokens=subagent_tokens.max_tokens),
            recursion_limit=min(effective_recursion_limit(app_config.recursion_limit), max_steps),
            max_recursion_limit=max_steps,
        ),
    )


@router.get("/run-limits", response_model=RunLimitsResponse)
async def get_run_limits_setting() -> RunLimitsResponse:
    """Return the limits runs enforce now and which ones Settings replaced."""
    return await asyncio.to_thread(_run_limits_snapshot)


@router.put("/run-limits", response_model=RunLimitsResponse)
async def update_run_limits_setting(body: RunLimitOverrides, request: Request) -> RunLimitsResponse:
    """Replace the run-limit overrides (admin only); a null section uses config.yaml.

    The body is the whole override set, not a patch, so the page can clear a
    section by sending null. Applies to the next run; running ones keep the
    limits they started with.
    """
    await require_admin_user(request, detail="Only an admin can change run limits.")
    await asyncio.to_thread(set_run_limit_overrides, body)
    return await asyncio.to_thread(_run_limits_snapshot)


class OllamaVramResponse(BaseModel):
    """The GPU memory Settings saved, what config.yaml says, and which one applies."""

    #: Saved on Settings → Models; None means config.yaml (or GPU detection) applies.
    vram_gb: float | None = None
    #: ``ollama.vram_gb`` in config.yaml.
    config_vram_gb: float | None = None
    #: What the next launch sizes context windows from; None means auto-detection.
    effective_vram_gb: float | None = None


class OllamaVramUpdate(BaseModel):
    """GPU memory in GiB; null clears it. 0 turns GPU sizing off."""

    vram_gb: float | None = Field(default=None, ge=0, le=MAX_VRAM_GB, allow_inf_nan=False)


def _ollama_vram_snapshot() -> OllamaVramResponse:
    from deerflow.config import get_app_config

    configured = get_app_config().ollama.vram_gb
    return OllamaVramResponse(vram_gb=get_saved_vram_gb(), config_vram_gb=configured, effective_vram_gb=effective_vram_gb(configured))


@router.get("/ollama-vram", response_model=OllamaVramResponse)
async def get_ollama_vram_setting() -> OllamaVramResponse:
    """Return the GPU memory local-model context windows are sized from."""
    return await asyncio.to_thread(_ollama_vram_snapshot)


@router.put("/ollama-vram", response_model=OllamaVramResponse)
async def update_ollama_vram_setting(body: OllamaVramUpdate, request: Request) -> OllamaVramResponse:
    """Save the GPU memory (admin only). Applies from the next launch."""
    await require_admin_user(request, detail="Only an admin can change the GPU memory.")
    await asyncio.to_thread(set_saved_vram_gb, body.vram_gb)
    return await asyncio.to_thread(_ollama_vram_snapshot)


class ToolApprovalValues(BaseModel):
    """The two values the page edits, as a policy answers them."""

    #: Calls to MCP servers wait for a yes. A config.yaml that reviews only other
    #: tools has its policy on and still answers no here.
    enabled: bool
    allow_mcp_servers: list[str]


class EffectiveToolApproval(ToolApprovalValues):
    """What runs follow now."""

    #: An agent asks before it changes its own instructions or a skill, as shipped.
    asks_before_agent_changes: bool
    #: config.yaml has rules for further tools too, which the page cannot change and
    #: must not deny.
    reviews_other_tools: bool


class PersonalMcpServer(BaseModel):
    """One of the caller's own connections and the id ``allow_mcp_servers`` knows it by.

    The id is a digest of the owner and the whole connection, so a pre-approval
    covers exactly this connection: another person's of the same name, or this one
    after an edit, asks again.
    """

    id: str
    name: str


class ToolApprovalResponse(BaseModel):
    overrides: ToolApprovalOverrides
    effective: EffectiveToolApproval
    config: ToolApprovalValues
    personal_servers: list[PersonalMcpServer]


def _tool_approval_values(policy: HitlApprovalConfig) -> dict[str, object]:
    asks = policy.enabled and (policy.review_mcp_tools or policy.review_unknown_tools)
    return {"enabled": asks, "allow_mcp_servers": policy.allow_mcp_servers}


def _tool_approval_snapshot(user_id: str) -> ToolApprovalResponse:
    from deerflow.config import get_app_config
    from deerflow.mcp.user_config import enabled_personal_servers

    app_config = get_app_config()
    effective = effective_hitl_approval(app_config)
    always_asked = set(effective.always_ask_tools)
    return ToolApprovalResponse(
        overrides=get_tool_approval_overrides(),
        effective=EffectiveToolApproval(
            **_tool_approval_values(effective),
            asks_before_agent_changes=effective.enabled and always_asked >= AGENT_CHANGE_TOOLS,
            reviews_other_tools=bool(effective.enabled and (effective.review_unknown_tools or effective.tools or effective.deny_tools or always_asked - AGENT_CHANGE_TOOLS)),
        ),
        config=ToolApprovalValues(**_tool_approval_values(app_config.hitl_approval)),
        personal_servers=[PersonalMcpServer(id=server_id, name=name) for name, server_id in enabled_personal_servers(user_id).items()],
    )


@router.get("/tool-approvals", response_model=ToolApprovalResponse)
async def get_tool_approval_setting() -> ToolApprovalResponse:
    """Return whether calls to MCP servers wait for a yes, and which servers need none."""
    return await asyncio.to_thread(_tool_approval_snapshot, get_effective_user_id())


@router.put("/tool-approvals", response_model=ToolApprovalResponse)
async def update_tool_approval_setting(body: ToolApprovalOverrides, request: Request) -> ToolApprovalResponse:
    """Replace the saved tool approval settings (admin only); a null value uses config.yaml.

    The body is the whole set, not a patch. A server name nobody uses today is
    kept: it may be another person's connection, or one that is switched off.
    Applies to the next run. A card that is open meanwhile is refused when it is
    answered, because the policy it was shown under is gone.
    """
    await require_admin_user(request, detail="Only an admin can change tool approvals.")
    await asyncio.to_thread(set_tool_approval_overrides, body)
    return await asyncio.to_thread(_tool_approval_snapshot, get_effective_user_id())
