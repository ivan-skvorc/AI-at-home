"""Read-only feature-flag endpoint for the frontend bootstrap.

Reports which optional features are exposed over HTTP so the frontend can gate
UI and avoid firing requests that the backend would reject. Config-only flags
read through ``get_config`` so edits to ``config.yaml`` take effect on the next
request, while startup-scoped capabilities report the runtime that actually
started.
"""

import asyncio
from typing import Literal

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from app.gateway.browser_capability import browser_capability
from app.gateway.conversation_access import conversation_references_enabled
from app.gateway.deps import get_config
from app.gateway.routers.thread_activity import thread_activity_available
from app.gateway.run_models import MAX_CONVERSATION_REFERENCES
from deerflow.config.app_config import AppConfig
from deerflow.config.companion_apps_config import CompanionAppsConfig, companion_app_addresses
from deerflow.config.deviation_monitor_config import DeviationMonitorConfig
from deerflow.config.tool_approval_overrides import effective_hitl_approval
from deerflow.knowledge.providers import get_knowledge_capabilities
from deerflow.scheduler.runtime import scheduler_tools_enabled
from deerflow.subagents.capacity import configured_subagent_max_running

router = APIRouter(prefix="/api", tags=["features"])


class AgentsApiFeature(BaseModel):
    """Availability of the custom-agent management API."""

    enabled: bool = Field(..., description="Whether the agents_api routes are exposed over HTTP")


class BrowserControlFeature(BaseModel):
    """Availability of live agentic browser control."""

    enabled: bool = Field(..., description="Whether the live browser routes and UI are available")


class McpTasksFeature(BaseModel):
    """Availability of the durable MCP task runtime."""

    enabled: bool = Field(..., description="Whether durable MCP task APIs and UI are available")


class AutoTitleFeature(BaseModel):
    """Operator master switch for automatic conversation renaming (fork feature).

    The Web UI layers a per-user preference on top of this; reporting the
    operator value lets Settings grey the toggle out with an explanation
    instead of offering a switch that the server will ignore.
    """

    enabled: bool = Field(..., description="Whether config.yaml -> title.enabled allows automatic renaming")
    model_name: str | None = Field(default=None, description="Model the operator configured for titles; null means the local fallback title")


class SubagentBatchesFeature(BaseModel):
    """Persistence, worker, and process capacity for native-subagent batches."""

    enabled: bool = Field(..., description="Compatibility alias for worker_running")
    repository_available: bool = Field(..., description="Whether durable batch history APIs are available")
    worker_running: bool = Field(..., description="Whether this Gateway process is executing durable batch work")
    max_running: int = Field(..., description="Native subagent execution slots in this Gateway process")


class ConversationReferencesFeature(BaseModel):
    """Availability of explicit conversation references on run requests."""

    enabled: bool = Field(..., description="Whether the opt-in read_conversation tool is configured, so run requests may carry conversation_references")
    max_references: int = Field(..., description="Maximum conversation references accepted on one run request")


class KnowledgeBaseFeature(BaseModel):
    """Availability of capability-driven retrieval scope selection in chat."""

    scope_selection_enabled: bool = Field(
        ...,
        description="Whether chat may select a per-message knowledge retrieval scope",
    )


class ScheduledTasksFeature(BaseModel):
    """Availability of scheduled tasks in this Gateway process."""

    available: bool = Field(..., description="Whether the scheduled-task APIs have persistence (tasks can be listed and managed)")
    running: bool = Field(..., description="Whether this process's scheduler poller is running, so tasks run on schedule and new tasks can be created")
    tool_enabled: bool = Field(..., description="Whether chats can create and manage tasks and scheduled runs can stop their own schedule")
    min_interval_seconds: int = Field(..., description="Shortest interval and earliest one-time delay, in seconds")
    group_notifications: bool = Field(..., description="Whether scheduled tasks support explicitly selected group notifications")


class ThreadActivityFeature(BaseModel):
    """Availability of the activity feed and per-user read markers."""

    available: bool = Field(..., description="Whether GET /api/thread-activity, POST /api/threads/{thread_id}/read and the thread search `unread` field work (SQL persistence)")


class DeviationMonitorFeature(BaseModel):
    """Operator switch for the per-chat deviation monitor (fork feature)."""

    enabled: bool = Field(..., description="Whether config.yaml -> deviation_monitor.enabled offers the monitor, so the composer shows its button")


class CompanionAppsFeature(BaseModel):
    """Where the welcome screen's two buttons lead (fork feature)."""

    stockton_url: str | None = Field(default=None, description="Address of the Stockton news app; null hides its button")
    frontal_robotomy_url: str | None = Field(default=None, description="Address of the Frontal Robotomy training app; null hides its button")


class ToolApprovalFeature(BaseModel):
    enabled: bool = False
    default_mode: Literal["ask", "auto", "full"] = "ask"
    allowed_modes: list[Literal["ask", "auto", "full"]] = Field(default_factory=list)
    #: False: only rules are left that no mode changes, so there is nothing to choose.
    uses_modes: bool = True


class VoiceInputFeature(BaseModel):
    enabled: bool = False
    max_audio_bytes: int = 0
    max_duration_seconds: int = 0


class FeaturesResponse(BaseModel):
    """Frontend-facing feature availability flags."""

    agents_api: AgentsApiFeature
    auto_title: AutoTitleFeature
    browser_control: BrowserControlFeature
    mcp_tasks: McpTasksFeature
    subagent_batches: SubagentBatchesFeature
    conversation_references: ConversationReferencesFeature
    knowledge_base: KnowledgeBaseFeature
    scheduled_tasks: ScheduledTasksFeature
    thread_activity: ThreadActivityFeature
    run_inputs: bool = False
    sidebar_run_status: bool = False
    voice_input: VoiceInputFeature = Field(default_factory=VoiceInputFeature)
    tool_approval: ToolApprovalFeature = Field(default_factory=ToolApprovalFeature)
    deviation_monitor: DeviationMonitorFeature
    companion_apps: CompanionAppsFeature = Field(default_factory=CompanionAppsFeature)


@router.get(
    "/features",
    response_model=FeaturesResponse,
    summary="List Feature Flags",
    description="Report which optional features are available, so the frontend can gate UI before issuing requests.",
)
async def list_features(request: Request, config: AppConfig = Depends(get_config)) -> FeaturesResponse:
    """Return availability of optional frontend features."""
    browser = browser_capability(config)
    approval = await asyncio.to_thread(effective_hitl_approval, config)
    voice = getattr(config, "voice_input", None)
    subagent_batch_worker_running = bool(getattr(request.app.state, "subagent_batches_available", False))
    return FeaturesResponse(
        voice_input=VoiceInputFeature(enabled=True, max_audio_bytes=voice.max_audio_bytes, max_duration_seconds=voice.max_duration_seconds) if voice is not None else VoiceInputFeature(),
        tool_approval=ToolApprovalFeature(enabled=approval.enabled, default_mode=approval.default_mode, allowed_modes=approval.allowed_modes, uses_modes=approval.uses_modes) if approval is not None else ToolApprovalFeature(),
        run_inputs=getattr(getattr(request.app.state, "run_manager", None), "input_store", None) is not None,
        sidebar_run_status=getattr(config, "sidebar_run_status", False),
        agents_api=AgentsApiFeature(enabled=config.agents_api.enabled),
        # Config-only, so it is read through ``get_config`` on every request:
        # flipping ``title.enabled`` in config.yaml reaches the Settings page
        # without a Gateway restart.
        auto_title=AutoTitleFeature(enabled=config.title.enabled, model_name=config.title.model_name),
        browser_control=BrowserControlFeature(enabled=browser.available),
        # MCP task bindings and the submitter are startup-scoped. Report the
        # capability that actually started rather than a hot-reloaded config
        # value that would require a Gateway restart to take effect.
        mcp_tasks=McpTasksFeature(enabled=bool(getattr(request.app.state, "mcp_tasks_available", False))),
        subagent_batches=SubagentBatchesFeature(
            # Keep the historical `enabled` field as a compatibility alias
            # while exposing read persistence independently from execution.
            # A stopped/disabled worker must not hide durable history/export.
            enabled=subagent_batch_worker_running,
            repository_available=getattr(request.app.state, "subagent_batch_repo", None) is not None,
            worker_running=subagent_batch_worker_running,
            max_running=configured_subagent_max_running(),
        ),
        # Same predicate as run admission (``prepare_conversation_reader``), read
        # through ``get_config`` so enabling the tool in config.yaml shows up
        # without a restart. A UI with no entry point still needs no change here.
        conversation_references=ConversationReferencesFeature(
            enabled=conversation_references_enabled(config),
            max_references=MAX_CONVERSATION_REFERENCES,
        ),
        knowledge_base=KnowledgeBaseFeature(
            scope_selection_enabled=_knowledge_scope_selection_enabled(config, getattr(request.app.state, "extensions", None)),
        ),
        scheduled_tasks=_scheduled_tasks_feature(request, config),
        # Startup-scoped: the read repository exists only with SQL persistence.
        thread_activity=ThreadActivityFeature(available=thread_activity_available(request.app.state)),
        # Config-only, read through ``get_config`` like auto_title. A config
        # object without the block (an older embedder) offers it, as the
        # operator default does.
        deviation_monitor=DeviationMonitorFeature(enabled=getattr(getattr(config, "deviation_monitor", None), "enabled", DeviationMonitorConfig().enabled)),
        # Read per request, so an edited address shows at the next empty chat.
        companion_apps=CompanionAppsFeature(**companion_app_addresses(getattr(config, "companion_apps", None) or CompanionAppsConfig())),
    )


def _scheduled_tasks_feature(request: Request, config: AppConfig) -> ScheduledTasksFeature:
    # Repository and service are startup-scoped (same rationale as mcp_tasks):
    # report what this process actually started.
    state = request.app.state
    service = getattr(state, "scheduled_task_service", None)
    running = bool(getattr(service, "is_running", False))
    scheduler = getattr(config, "scheduler", None)
    repository_available = getattr(state, "scheduled_task_repo", None) is not None
    return ScheduledTasksFeature(
        available=repository_available,
        running=running,
        tool_enabled=running and scheduler_tools_enabled(config),
        min_interval_seconds=int(getattr(scheduler, "min_once_delay_seconds", 60)),
        group_notifications=repository_available and bool(getattr(getattr(config, "channel_connections", None), "enabled", False)),
    )


def _knowledge_scope_selection_enabled(config: AppConfig, extensions=None) -> bool:
    """Selection UI requires both a catalog and dataset filtering."""
    settings = config.knowledge_base
    if not settings.enabled or not settings.scope_selection_enabled:
        return False
    capabilities = get_knowledge_capabilities(config, extensions=extensions)
    return capabilities.supports("catalog") and capabilities.supports("dataset_filter")
