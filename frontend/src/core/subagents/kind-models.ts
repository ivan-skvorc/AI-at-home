/**
 * The model per subagent kind (fork feature, FORK.md §3).
 *
 * A conversation can name a model for each kind (`subagent_models` in its run
 * context), and each kind has a default of its own. The Gateway decides which
 * one a delegation runs on; this module only reads and edits the two.
 */

import type { Subagent } from "./types";

/** Subagent kind to configured model name. */
export type SubagentModels = Record<string, string>;

// The Gateway's bounds (`is_valid_subagent_models`). It answers 400 for a table
// outside them, so reading applies the same ones.
const MAX_KINDS = 32;
const MAX_KIND_LENGTH = 100;
const MAX_MODEL_LENGTH = 200;

/**
 * Read a table from storage, thread metadata or settings. Entries the Gateway
 * would refuse are dropped, and a table with nothing left is `undefined`.
 */
export function readSubagentModels(value: unknown): SubagentModels | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }
  const entries = Object.entries(value)
    .filter(
      (entry): entry is [string, string] =>
        entry[0].length > 0 &&
        entry[0].length <= MAX_KIND_LENGTH &&
        typeof entry[1] === "string" &&
        entry[1].trim().length > 0 &&
        entry[1].length <= MAX_MODEL_LENGTH,
    )
    .slice(0, MAX_KINDS);
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

/** The model the chat names for `kind`. Kinds are external names: own keys only. */
export function subagentModelFor(
  models: SubagentModels | undefined,
  kind: string,
): string | undefined {
  return models && Object.hasOwn(models, kind) ? models[kind] : undefined;
}

/** The table with `kind` set to `model`, or cleared; `undefined` when empty. */
export function withSubagentModel(
  models: SubagentModels | undefined,
  kind: string,
  model: string | undefined,
): SubagentModels | undefined {
  return readSubagentModels(
    Object.fromEntries([
      ...Object.entries(models ?? {}).filter(([name]) => name !== kind),
      ...(model === undefined ? [] : [[kind, model]]),
    ]),
  );
}

export function sameSubagentModels(
  a: SubagentModels | undefined,
  b: SubagentModels | undefined,
): boolean {
  const left = Object.entries(a ?? {});
  return (
    left.length === Object.keys(b ?? {}).length &&
    left.every(([kind, model]) => subagentModelFor(b, kind) === model)
  );
}

/**
 * The model a kind names for itself, or `undefined` when it follows the lead.
 * config.yaml comes before Settings, and Settings before the definition, as in
 * the harness (`registry.get_subagent_config`). With `model_missing` the name
 * is stored but no longer used.
 */
export function kindDefaultModel(subagent: Subagent): string | undefined {
  const model =
    "model" in subagent.config_overrides
      ? subagent.config_overrides.model
      : (subagent.model_setting ?? subagent.model);
  return typeof model === "string" && model !== "inherit" ? model : undefined;
}
