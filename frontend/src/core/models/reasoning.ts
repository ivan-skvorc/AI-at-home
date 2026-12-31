import type { Model, ModelReasoningCapabilities } from "./types";

/** The vocabulary DeerFlow's mode presets and legacy profiles use. */
export const GENERIC_REASONING_EFFORTS = [
  "minimal",
  "low",
  "medium",
  "high",
] as const;

export type GenericReasoningEffort = (typeof GENERIC_REASONING_EFFORTS)[number];

/**
 * An effort value sent to the Gateway. Provider contracts may add values
 * outside the generic set (for example `max` or `xhigh`), so this stays open
 * while keeping autocomplete for the generic ones.
 */
export type ReasoningEffortValue = GenericReasoningEffort | (string & {});

/** Every run mode, in one place: the types and the account sync derive from it. */
export const INPUT_MODES = [
  "flash",
  "thinking",
  "pro",
  "ultra",
  "democracy",
  "ultracode",
  "double_ultracode",
] as const;

export type InputMode = (typeof INPUT_MODES)[number];

const MODE_EFFORT_PRESETS: Record<InputMode, GenericReasoningEffort> = {
  flash: "minimal",
  thinking: "low",
  pro: "medium",
  ultra: "high",
  // Democracy (fork feature) runs each panelist at Ultra's depth.
  democracy: "high",
  // Plus Ultracode and Double Plus Ultracode plan a workflow at Ultra's depth.
  ultracode: "high",
  double_ultracode: "high",
};

/**
 * The ladder for a declared contract that lists `xhigh` (Claude, ChatGPT
 * catalogs, managed GPT-6): each mode one rung up, so Pro keeps the API's
 * usual `high` and Ultra reaches `xhigh`. `max` stays a manual pick.
 */
const XHIGH_MODE_EFFORT_PRESETS: Record<InputMode, ReasoningEffortValue> = {
  flash: "minimal",
  thinking: "medium",
  pro: "high",
  ultra: "xhigh",
  democracy: "xhigh",
  ultracode: "xhigh",
  double_ultracode: "xhigh",
};

const UNSUPPORTED: ModelReasoningCapabilities = {
  thinking: "unsupported",
  effort: null,
  history: null,
  source: "legacy",
};

/**
 * Normalize a model's reasoning capabilities. Prefers the contract projected
 * by the Gateway and falls back to the legacy booleans for older backends, so
 * every caller reads one shape.
 */
export function getReasoningCapabilities(
  model: Model | null | undefined,
): ModelReasoningCapabilities {
  if (!model) {
    return UNSUPPORTED;
  }
  if (model.reasoning) {
    return model.reasoning;
  }
  return {
    thinking: model.supports_thinking ? "optional" : "unsupported",
    effort: model.supports_reasoning_effort
      ? { values: [...GENERIC_REASONING_EFFORTS], default: null, aliases: {} }
      : null,
    history: null,
    source: "legacy",
  };
}

export function supportsThinking(model: Model | null | undefined): boolean {
  return getReasoningCapabilities(model).thinking !== "unsupported";
}

export function isThinkingRequired(model: Model | null | undefined): boolean {
  return getReasoningCapabilities(model).thinking === "required";
}

/** Effort values the UI may offer for this model, in display order. */
export function getReasoningEffortOptions(
  model: Model | null | undefined,
): string[] {
  return getReasoningCapabilities(model).effort?.values ?? [];
}

/**
 * Map a requested effort onto a value the model accepts.
 *
 * - `undefined` stays `undefined` (the Gateway applies the contract default).
 * - Legacy profiles keep only their advertised generic values. A remembered
 *   contract-only value is dropped when the user switches models.
 * - Declared contracts keep accepted values, map generic values through the
 *   contract's aliases, and otherwise fall back to the contract default.
 */
export function resolveReasoningEffort(
  model: Model | null | undefined,
  requested: ReasoningEffortValue | undefined,
): ReasoningEffortValue | undefined {
  if (requested === undefined) {
    return undefined;
  }
  const capabilities = getReasoningCapabilities(model);
  if (capabilities.source === "legacy") {
    return capabilities.effort?.values.includes(requested)
      ? requested
      : undefined;
  }
  const effort = capabilities.effort;
  if (!effort) {
    return undefined;
  }
  if (effort.values.includes(requested)) {
    return requested;
  }
  const alias = effort.aliases[requested];
  if (alias !== undefined) {
    return alias;
  }
  return effort.default ?? undefined;
}

/**
 * Clamp a chat mode to what the model supports: no `thinking` mode on a model
 * without thinking, and never `flash` on a model whose thinking is required.
 *
 * Fork rule: on a model without thinking only `thinking` itself falls back to
 * `flash`. Pro, Ultra and Democracy also switch on plan mode and subagents,
 * which work on any model, and the backend already drops thinking for a model
 * that lacks it — clamping them too locked every cloud model (which defaults
 * to `supports_thinking: false`) out of them.
 */
export function getResolvedMode(
  mode: InputMode | undefined,
  model: Model | null | undefined,
): InputMode {
  const { thinking } = getReasoningCapabilities(model);
  if (thinking === "unsupported") {
    return mode === "thinking" || mode === undefined ? "flash" : mode;
  }
  if (thinking === "required") {
    if (mode === "flash") {
      return "thinking";
    }
    return mode ?? "pro";
  }
  return mode ?? "pro";
}

/** The effort a mode preset implies, mapped onto the model's contract. */
export function reasoningEffortForMode(
  mode: InputMode,
  model: Model | null | undefined,
): ReasoningEffortValue | undefined {
  const capabilities = getReasoningCapabilities(model);
  const presets =
    capabilities.source === "contract" &&
    capabilities.effort?.values.includes("xhigh")
      ? XHIGH_MODE_EFFORT_PRESETS
      : MODE_EFFORT_PRESETS;
  return resolveReasoningEffort(model, presets[mode]);
}

/**
 * The effort to send for a stored selection: the remembered value mapped onto
 * the model, else, on a declared contract with effort control, the mode's
 * rung. A legacy model keeps `undefined`, which `deriveModeContext` fills with
 * its generic preset; that fallback ignores the model, so without this a fresh
 * selection or a model switch would skip the contract's ladder.
 */
export function effortForSelection(
  model: Model | null | undefined,
  mode: InputMode,
  stored: ReasoningEffortValue | undefined,
): ReasoningEffortValue | undefined {
  const resolved = resolveReasoningEffort(model, stored);
  if (resolved !== undefined) {
    return resolved;
  }
  const capabilities = getReasoningCapabilities(model);
  return capabilities.source === "contract" && capabilities.effort
    ? reasoningEffortForMode(mode, model)
    : undefined;
}
