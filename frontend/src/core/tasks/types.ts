import type { AIMessage } from "@langchain/langgraph-sdk";

import type { TokenUsage } from "../messages/usage";

import type { SubtaskStep } from "./steps";

/**
 * What named the model of a subagent run: this call, the chat (for the kind or
 * for all kinds), the kind's own default, or a routing rule. The order is the
 * backend's (`choose_subagent_model`). `lead` is sent only when a model was
 * named and is no longer configured.
 *
 * The last two belong to a task that had two attempts: it ran again on the
 * kind's second model, or that attempt did not finish and the first result stands.
 */
export type SubtaskModelSource =
  | "call"
  | "thread_kind"
  | "thread"
  | "kind"
  | "routing"
  | "lead"
  | "escalation"
  | "escalation_failed";

export interface SubtaskModelChoice {
  /** Absent on an event of a Gateway that only reported routing. */
  source?: SubtaskModelSource;
  rule?: string;
  reason: string;
  /** The model of the other attempt, when the task had two. */
  otherModel?: string;
}

export interface Subtask {
  id: string;
  status: "in_progress" | "completed" | "failed";
  subagent_type: string;
  description: string;
  /** Effective DeerFlow model selected for this subagent run. */
  modelName?: string;
  /**
   * Fork feature: what chose this model. Absent when nothing did and the task
   * follows the lead, so such a card shows the model alone.
   */
  routing?: SubtaskModelChoice;
  /** Latest cumulative token snapshot reported while the subagent runs. */
  usage?: TokenUsage;
  latestMessage?: AIMessage;
  /**
   * Full ordered step history (assistant turns + tool outputs) of the subagent.
   * Accumulated live from `task_running` events and backfilled on expand for
   * historical runs (#3779). Replaces the old "only latestMessage" behavior.
   */
  steps?: SubtaskStep[];
  /** Execution run that supplied the cached history for this dispatch. */
  stepsRunId?: string;
  prompt: string;
  result?: string;
  error?: string;
  /**
   * Why a guardrail cap ended the run early (``token_capped`` / ``turn_capped``
   * / ``loop_capped`` / ``model_length_capped`` /
   * ``model_stream_interrupted`` / ``time_capped``), or ``undefined`` for a clean run. The pill status stays
   * normal (``completed``/``failed``); this carries the cap detail so a future
   * badge can show "capped" without parsing result text (#3875 Phase 2).
   */
  stopReason?: string;
}
