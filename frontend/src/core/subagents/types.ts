export type SubagentSource = "builtin" | "config" | "managed";

export interface Subagent {
  name: string;
  display_name: string | null;
  description: string;
  system_prompt: string | null;
  tools: string[] | null;
  disallowed_tools: string[] | null;
  skills: string[] | null;
  model: string;
  /**
   * Fork: the model set for a built-in kind under Settings > Subagents. Absent
   * on a Gateway that predates it.
   */
  model_setting?: string | null;
  /**
   * Fork: the model that tries a task of this built-in kind once more when one
   * of its checks failed. Absent or null means never.
   */
  escalate_to?: string | null;
  /**
   * Fork: the model this kind names for itself left the catalog, so it follows
   * the lead. Ask this, not the model list, which leaves out what the user may
   * not choose.
   */
  model_missing?: boolean;
  thinking_enabled?: boolean | null;
  reasoning_effort?: string | null;
  max_turns: number;
  timeout_seconds: number;
  enabled: boolean;
  source: SubagentSource;
  editable: boolean;
  conflict: boolean;
  config_overrides: Record<string, unknown>;
}

/** Fork: a field that is left out keeps its value, and `null` clears it. */
export interface SubagentModelsChange {
  model?: string | null;
  escalate_to?: string | null;
}

export interface CreateManagedSubagentRequest {
  name: string;
  display_name?: string | null;
  description: string;
  system_prompt: string;
  tools?: string[] | null;
  disallowed_tools?: string[] | null;
  skills?: string[] | null;
  model?: string;
  thinking_enabled?: boolean | null;
  reasoning_effort?: string | null;
  max_turns?: number;
  timeout_seconds?: number;
  enabled?: boolean;
}

export type UpdateManagedSubagentRequest = Partial<
  Omit<CreateManagedSubagentRequest, "name">
>;
