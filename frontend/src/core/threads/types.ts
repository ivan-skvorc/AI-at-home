import type { Message, Run, Thread } from "@langchain/langgraph-sdk";

import type { ReasoningEffortValue } from "@/core/models/reasoning";

import type { Todo } from "../todos";

import type { ContextCompaction } from "./context-marks";
import type {
  DeviationMonitorRunContext,
  DeviationMonitorState,
} from "./deviation-monitor";

/** Gateway status outside the SDK's closed RunStatus union. */
export type AppRunStatus = Run["status"] | "waiting_for_input";
export type AppRun = Omit<Run, "status"> & {
  status: AppRunStatus;
  /**
   * The model the run used (`RunRecord.model_name`): the requested name at
   * admission, then the effective one the worker assembled. `null` for a run
   * refused before admission or stored before the field existed.
   */
  model_name?: string | null;
};

export interface GoalState {
  objective: string;
  status: "active";
  created_at: string;
  updated_at: string;
  continuation_count: number;
  max_continuations: number;
  no_progress_count: number;
  max_no_progress_continuations: number;
  last_evaluation?: {
    satisfied: boolean;
    blocker:
      | "none"
      | "missing_evidence"
      | "needs_user_input"
      | "run_failed"
      | "external_wait"
      | "goal_not_met_yet";
    reason: string;
    evidence_summary?: string;
    run_id?: string;
    evaluated_at?: string;
    progress_key?: string;
    stand_down_reason?: string;
  };
}

/**
 * The record of the latest met goal (the `goal_outcome` channel). Only the
 * checkpoint write that clears a satisfied goal writes it, and every other
 * goal write removes it; `contracts/thread_goal_contract.json` pins the keys.
 * Named apart from the scheduled-run `GoalOutcome` in `core/scheduled-tasks`.
 */
export interface ThreadGoalOutcome {
  status: "achieved";
  objective: string;
  /** The met goal's `created_at`; empty for a goal stored without one. */
  goal_created_at: string;
  achieved_at: string;
  continuation_count: number;
  max_continuations: number;
  reason: string;
  relied_on_assumption: boolean;
  /** The reply the verdict judged: the latest visible AI message with text. */
  reply_message_id: string | null;
}

export interface ArtifactEntry {
  handle: string;
  tool_name: string;
  tool_call_id: string;
  call_index: number;
  artifact_type: string;
  display_name: string;
  real_ref: string;
  mime_type?: string | null;
  created_at?: string;
  consumed_by?: string[];
}

export interface AgentThreadState extends Record<string, unknown> {
  title: string;
  messages: Message[];
  artifacts?: string[];
  todos?: Todo[];
  goal?: GoalState | null;
  goal_outcome?: ThreadGoalOutcome | null;
  applied_run_inputs?: { run_id: string; ids: string[] } | null;
  tool_artifacts?: ArtifactEntry[];
  // Fork: the deviation monitor's status channel, narrowed by
  // `readDeviationMonitorState` wherever it is read.
  deviation_monitor?: DeviationMonitorState | null;
  // Fork: where the chat was summarized, narrowed by `readContextCompactions`
  // wherever it is read.
  context_compactions?: ContextCompaction[] | null;
}

export interface AgentClientContext {
  name?: string;
  capabilities?: Record<string, boolean>;
  preferences?: Record<string, string | number | boolean>;
}

export interface AgentThreadContext extends Record<string, unknown> {
  thread_id: string;
  model_name: string | undefined;
  thinking_enabled: boolean;
  is_plan_mode: boolean;
  subagent_enabled: boolean;
  subagent_model_name?: string;
  // Fork (FORK.md §3): this chat's model per subagent kind, which comes before
  // `subagent_model_name`. Sent only on a run that can delegate.
  subagent_models?: Record<string, string>;
  // Democracy panels (fork feature): the panelist models this thread dispatches
  // to. Present only on a Democracy run; a roster below quorum is no panel and
  // the backend degrades the turn to an ordinary Ultra one.
  democracy_participants?: string[];
  // How the organizer grades each panelist per turn; absent = no grading.
  democracy_grading?: "five_point" | "boolean";
  reasoning_effort?: ReasoningEffortValue;
  tool_approval_mode?: "ask" | "auto" | "full";
  agent_name?: string;
  // Per-user long-term memory opt-in. When false the backend skips memory
  // injection/extraction/tools for this run; when omitted the backend falls back
  // to the operator config default. Gated on top by config.yaml memory.enabled.
  memory_enabled?: boolean;
  // Fork: the per-user automatic-rename preference (FORK.md §33). `false` stops
  // this run from renaming the conversation; omitted falls back to the operator
  // config. Gated on top by config.yaml title.enabled.
  auto_title_enabled?: boolean;
  // Which model writes the title: a configured model name, or `""` for "rename
  // without a model call". Omitted follows config.yaml title.model_name. A name
  // the server has not configured is dropped server-side.
  auto_title_model_name?: string;
  // Per-conversation internet switch (fork feature, FORK.md §27). The composer's
  // globe toggle; scoped to the thread, so one chat can go offline while another
  // keeps browsing. When false the backend assembles the run — lead agent and
  // subagents — without any internet-reaching tool (the `web` and `browser`
  // groups, MCP servers, external ACP agents). Omitted means "no opinion" and
  // leaves the operator's configured tool list alone.
  internet_enabled?: boolean;
  // Fork: the conversation's deviation monitor. Present only while it is on,
  // and then exactly `{ enabled: true, model, cadence: { mode, every } }`
  // (steps 1-50, turns 1-20); the backend turns the monitor off for the run on
  // anything else. Stored per conversation, so one chat can be watched while
  // another is not.
  deviation_monitor?: DeviationMonitorRunContext;
  client?: AgentClientContext;
}

export type ThreadExecutionStatus =
  | "queued"
  | "running"
  | "completed"
  | "failed"
  | "waiting"
  | "stopped";

export interface AgentThread extends Thread<AgentThreadState> {
  /** Missing or null when no owned run is known. */
  execution_status?: ThreadExecutionStatus | null;
  /** Latest owned run admission, used to distinguish newer chat turns from scheduler events. */
  execution_created_at?: string | null;
  /** Thread detail only: identifies the run in the rendered message feed. */
  execution_run_id?: string | null;
  context?: AgentThreadContext;
  /**
   * Thread search only: a server-originated run of the viewer (schedule, IM,
   * GitHub, extension) changed since the viewer last opened the thread.
   * `null`/absent when unknown (another endpoint, or no SQL read state).
   */
  unread?: boolean | null;
}

export interface RunMessage {
  run_id: string;
  seq: number;
  content: Message;
  metadata: {
    caller: string;
    [key: string]: unknown;
  };
  created_at: string;
}

export interface ThreadTokenUsageModelBreakdown {
  tokens: number;
  runs: number;
  input_tokens?: number;
  output_tokens?: number;
  cache_read_tokens?: number;
  cost?: number | null;
}

export interface ThreadTokenUsageAuxBreakdown {
  tokens: number;
  input_tokens: number;
  output_tokens: number;
  calls: number;
  cost?: number | null;
  // Spend at live promotional rates, null when none of this sink's models are
  // discounted. Keeps aux rows on the same basis as the headline total.
  promo_cost?: number | null;
}

export interface ThreadContextUsageBreakdown {
  total_tokens: number;
  percentage: number | null;
  remaining_tokens: number | null;
  system_prompt_tokens: number;
  builtin_tools_tokens: number;
  mcp_tools_tokens: number;
  skill_body_tokens: number;
  memory_tokens: number;
  task_state_tokens: number;
  other_injection_tokens: number;
  conversation_tokens: number;
  tool_result_tokens: number;
  model_name: string | null;
  context_window: number | null;
  captured_at: string | null;
}

/** What the context guard recorded for the last model call (fork, item 38). */
export interface ThreadContextRequest {
  total_tokens: number;
  limit_tokens: number;
  percentage: number;
  masked_results: number;
  elided_results: number;
  dropped_messages: number;
  first_kept_message_id: string | null;
  model: string | null;
}

export interface ThreadContextUsage {
  token_count: number;
  max_context_tokens: number | null;
  limit_tokens?: number | null;
  percentage: number | null;
  request?: ThreadContextRequest | null;
  breakdown?: ThreadContextUsageBreakdown | null;
  compactions?: ContextCompaction[];
}

export interface ThreadTokenUsageResponse {
  thread_id: string;
  active_usage_tracked?: boolean;
  total_tokens: number;
  total_input_tokens: number;
  total_output_tokens: number;
  total_runs: number;
  by_model: Record<string, ThreadTokenUsageModelBreakdown>;
  by_caller: {
    lead_agent: number;
    subagent: number;
    middleware: number;
  };
  // Real-cost overview (fork feature). Null when no models[*].pricing is
  // configured or priced models mix currencies. `aux` holds the separate
  // memory / suggestions counters keyed by category.
  total_cost?: number | null;
  // The same whole-thread total billed at any live promotional/introductory
  // rates — what the conversation costs right now, versus `total_cost`'s
  // standard rate. Null when nothing in the thread is currently discounted.
  promo_total_cost?: number | null;
  currency?: string | null;
  // Models that burned tokens here but carry no `pricing:` block, so they
  // contributed nothing to `total_cost`. Lets the UI say *which* model needs a
  // price instead of rendering an unexplained "—".
  unpriced_models?: string[];
  // What each conversation step cost, oldest first — one entry per completed
  // run, i.e. per user message and the answer to it. Powers the per-step chart
  // in the cost dropdown. Empty when the thread has no completed runs.
  steps?: ThreadTokenUsageStepResponse[];
  // Spend on runs the transcript no longer shows: turns an edited message
  // replaced, an answer a regeneration superseded, failed edit attempts. It
  // stays inside `total_cost` — the money was spent — but it is not a step of
  // the visible conversation, so `steps` excludes it and it is reported here.
  // The relation the header states: sum(steps) + superseded_cost +
  // batch_items_cost = total_cost.
  superseded_cost?: number | null;
  superseded_promo_cost?: number | null;
  superseded_tokens?: number;
  superseded_runs?: number;
  // Subagent batch items run outside any run, so their spend is inside
  // `total_cost` and outside `steps`. Both costs are null when there are none
  // or nothing in them is priced (the promo one also when nothing is discounted).
  total_batch_items?: number;
  batch_items_cost?: number | null;
  batch_items_promo_cost?: number | null;
  aux?: Record<string, ThreadTokenUsageAuxBreakdown>;
  // Real-time context window usage (upstream #3125/#3183).
  context_usage?: ThreadContextUsage | null;
  // Remaining currency spend budget (fork feature). Owner-wide rather than
  // per-thread, but it rides on this response because the header cost dropdown
  // is where the user is already looking at money. Null when the cap is off or
  // not enforceable.
  spend_budget?: ThreadSpendBudgetResponse | null;
  // Spend in child threads an extension ran for this conversation (workflow
  // agents, linked server-side). Outside `total_cost` and `steps`, because none
  // of it is a turn of this conversation. Null when there are none.
  delegated?: ThreadDelegatedUsageResponse | null;
}

export interface ThreadDelegatedUsageResponse {
  threads: number;
  runs: number;
  tokens: number;
  cost: number | null;
  promo_cost: number | null;
}

export interface ThreadTokenUsageStepResponse {
  /** 1-based: the nth user message in this thread. */
  index: number;
  run_id: string;
  created_at?: string | null;
  tokens: number;
  /** Standard-rate spend for this step; null when every model in it is unpriced. */
  cost?: number | null;
  /** This step at live promo rates; null when nothing in it is discounted. */
  promo_cost?: number | null;
}

export interface ThreadSpendBudgetLimitResponse {
  period: string;
  limit: number;
  spent: number;
  remaining: number;
  fraction: number;
}

export interface ThreadSpendBudgetResponse {
  currency?: string | null;
  limits?: ThreadSpendBudgetLimitResponse[];
  warn_threshold?: number;
  hard_stop_threshold?: number;
  exceeded?: boolean;
}
