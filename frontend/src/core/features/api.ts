import { fetch } from "@/core/api/fetcher";
import { getBackendBaseURL } from "@/core/config";

export interface FeaturesResponse {
  voice_input?: {
    enabled: boolean;
    max_audio_bytes: number;
    max_duration_seconds: number;
  };
  run_inputs?: boolean;
  sidebar_run_status?: boolean;
  tool_approval?: {
    enabled: boolean;
    default_mode: "ask" | "auto" | "full";
    allowed_modes: ("ask" | "auto" | "full")[];
    /** False: no mode changes what asks. Missing from an older Gateway. */
    uses_modes?: boolean;
  };
  agents_api: { enabled: boolean };
  // Fork: the operator master switch for automatic conversation renaming
  // (config.yaml -> title). Optional so an older Gateway degrades to "on".
  auto_title?: { enabled: boolean; model_name?: string | null };
  browser_control?: { enabled: boolean };
  mcp_tasks?: { enabled: boolean };
  subagent_batches?: {
    enabled?: boolean;
    repository_available?: boolean;
    worker_running?: boolean;
    max_running?: number;
  };
  conversation_references?: {
    enabled?: boolean;
    max_references?: number;
  };
  knowledge_base?: {
    scope_selection_enabled?: boolean;
  };
  scheduled_tasks?: {
    available?: boolean;
    running?: boolean;
    tool_enabled?: boolean;
    group_notifications?: boolean;
    min_interval_seconds?: number;
  };
  thread_activity?: {
    available?: boolean;
  };
  // Fork: the operator switch for the deviation monitor (config.yaml ->
  // deviation_monitor.enabled). Absent on a Gateway that predates it.
  deviation_monitor?: {
    enabled?: boolean;
  };
  // Fork: where the welcome screen's two buttons lead (config.yaml ->
  // companion_apps, or .env). Null or absent means no button.
  companion_apps?: {
    stockton_url?: string | null;
    frontal_robotomy_url?: string | null;
  };
}

export interface ScheduledTasksFeature {
  /** The scheduled-task APIs exist on this server. */
  available: boolean;
  /** This Gateway's scheduler is running: tasks run on schedule and new tasks can be created. */
  running: boolean;
  /** Chats can create and manage tasks, and runs can pause their own schedule. */
  toolEnabled: boolean;
  /** Explicit support is required before submitting an additional Feishu group. */
  groupNotifications: boolean;
  /** Shortest interval and earliest one-time delay, in seconds. */
  minIntervalSeconds: number;
}

/**
 * Assumed when the backend sends no `scheduled_tasks` block (an older backend
 * or a test mock): the page keeps working as before, and chat-only copy (stop
 * conditions, "ask in any chat") stays hidden.
 */
export const DEFAULT_SCHEDULED_TASKS_FEATURE: ScheduledTasksFeature = {
  available: true,
  running: true,
  toolEnabled: false,
  groupNotifications: false,
  minIntervalSeconds: 60,
};

export interface ThreadActivityFeature {
  /**
   * The activity feed, read markers and unread state exist (SQL persistence).
   * When false the sidebar does not poll and chats are never marked read.
   */
  available: boolean;
  /** Optional sidebar run markers, independent of the activity feed. */
  sidebarRunStatus: boolean;
}

/** Assumed while loading, on error, and when an older backend sends no block. */
export const DEFAULT_THREAD_ACTIVITY_FEATURE: ThreadActivityFeature = {
  available: false,
  sidebarRunStatus: false,
};

export interface ConversationReferencesCapability {
  enabled: boolean;
  maxReferences: number;
}

export interface SubagentBatchesCapability {
  repositoryAvailable: boolean;
  workerRunning: boolean;
  maxRunning: number;
}

/**
 * The feature hooks in `core/features` (and `useToolApprovalFeature`) read
 * this one response through `useFeaturesQuery` (`./query.ts`) and pick their
 * block with a `select*` function below, so they share one `/api/features`
 * request. `useAgentsApiEnabled` (`core/agents/hooks.ts`) and
 * `useVoiceInputCapability` still query on their own keys; see
 * docs/quality-exceptions.md.
 */
export async function fetchFeatures(
  signal?: AbortSignal,
): Promise<FeaturesResponse> {
  const res = await fetch(`${getBackendBaseURL()}/api/features`, { signal });
  if (!res.ok) {
    throw new Error(`Failed to load features: ${res.statusText}`);
  }
  return (await res.json()) as FeaturesResponse;
}

export async function fetchAgentsApiEnabled(): Promise<boolean> {
  return (await fetchFeatures()).agents_api.enabled;
}

export interface AutoTitleCapability {
  /** config.yaml -> title.enabled. */
  enabled: boolean;
  /** config.yaml -> title.model_name; null means the local fallback title. */
  modelName: string | null;
}

export function selectAutoTitleCapability(
  features: FeaturesResponse,
): AutoTitleCapability {
  const feature = features.auto_title;
  return {
    // Fail open: a Gateway that predates the field still renames conversations,
    // so reporting "disabled" would grey out a toggle that in fact works.
    enabled: feature?.enabled ?? true,
    modelName: feature?.model_name ?? null,
  };
}

export function selectBrowserControlEnabled(
  features: FeaturesResponse,
): boolean {
  return features.browser_control?.enabled ?? false;
}

export function selectMcpTasksEnabled(features: FeaturesResponse): boolean {
  return features.mcp_tasks?.enabled ?? false;
}

export function selectSubagentBatchesCapability(
  features: FeaturesResponse,
): SubagentBatchesCapability {
  const feature = features.subagent_batches;
  const legacyEnabled = feature?.enabled ?? false;
  return {
    repositoryAvailable: feature?.repository_available ?? legacyEnabled,
    workerRunning: feature?.worker_running ?? legacyEnabled,
    maxRunning: feature?.max_running ?? 0,
  };
}

export function selectConversationReferencesCapability(
  features: FeaturesResponse,
): ConversationReferencesCapability {
  const capability = features.conversation_references;
  const maxReferences = capability?.max_references;
  return {
    enabled: capability?.enabled === true,
    maxReferences:
      typeof maxReferences === "number" &&
      Number.isInteger(maxReferences) &&
      maxReferences > 0
        ? maxReferences
        : 0,
  };
}

export function selectKnowledgeBaseFeature(features: FeaturesResponse): {
  scopeSelectionEnabled: boolean;
} {
  const feature = features.knowledge_base;
  return {
    scopeSelectionEnabled: feature?.scope_selection_enabled ?? false,
  };
}

export function selectScheduledTasksFeature(
  features: FeaturesResponse,
): ScheduledTasksFeature {
  const feature = features.scheduled_tasks;
  const defaults = DEFAULT_SCHEDULED_TASKS_FEATURE;
  const minInterval = feature?.min_interval_seconds;
  return {
    available:
      typeof feature?.available === "boolean"
        ? feature.available
        : defaults.available,
    running:
      typeof feature?.running === "boolean"
        ? feature.running
        : defaults.running,
    toolEnabled:
      typeof feature?.tool_enabled === "boolean"
        ? feature.tool_enabled
        : defaults.toolEnabled,
    groupNotifications: feature?.group_notifications === true,
    minIntervalSeconds:
      typeof minInterval === "number" &&
      Number.isInteger(minInterval) &&
      minInterval > 0
        ? minInterval
        : defaults.minIntervalSeconds,
  };
}

export interface DeviationMonitorFeature {
  /** The operator offers the monitor: the composer shows its button. */
  enabled: boolean;
}

/**
 * Fail closed, unlike the rename switch: a Gateway without the block does not
 * read `context.deviation_monitor`, so offering the button there would let a
 * user turn on a monitor that never runs.
 */
export function selectDeviationMonitorFeature(
  features: FeaturesResponse,
): DeviationMonitorFeature {
  return { enabled: features.deviation_monitor?.enabled === true };
}

export interface CompanionApps {
  /** Address of the Stockton news app; null has no button. */
  stocktonUrl: string | null;
  /** Address of the Frontal Robotomy training app; null has no button. */
  frontalRobotomyUrl: string | null;
}

/** The server checks the address too; this is what keeps it a safe link here. */
function webAddress(value: unknown): string | null {
  if (typeof value !== "string" || !URL.canParse(value)) return null;
  return ["http:", "https:"].includes(new URL(value).protocol) ? value : null;
}

export function selectCompanionApps(features: FeaturesResponse): CompanionApps {
  const apps = features.companion_apps;
  return {
    stocktonUrl: webAddress(apps?.stockton_url),
    frontalRobotomyUrl: webAddress(apps?.frontal_robotomy_url),
  };
}

export function selectThreadActivityFeature(
  features: FeaturesResponse,
): ThreadActivityFeature {
  return {
    available: features.thread_activity?.available === true,
    sidebarRunStatus: features.sidebar_run_status === true,
  };
}
