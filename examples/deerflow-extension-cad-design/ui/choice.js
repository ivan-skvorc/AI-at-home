/**
 * Each design's own model, mode and effort, kept pure so `node --test` covers it.
 *
 * The host keeps a composer-controls selection per `storageKey` (1-64 of
 * `A-Za-z0-9._-`), so each design mounts the controls under its own key and a
 * pick in one design never shows in, or runs, another.
 */

/** The run-context keys a design remembers (constants.py CHOICE_KEYS). */
export const CHOICE_KEYS = [
  "model_name",
  "mode",
  "reasoning_effort",
  "subagent_model_name",
];

const KEY = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * The controls' storage key for a design: `d.<id>` while that fits, else a
 * 64-bit hash of the id. Two FNV-1a passes, one from each end, and no
 * `crypto.subtle`, which a plain-http tailnet page does not have. Ids are
 * `[A-Za-z0-9_-]` (the store's are 32 hex), a subset of the key's characters.
 */
export function designKey(id) {
  const value = String(id);
  const plain = `d.${value}`;
  if (value.length <= 62 && KEY.test(plain)) return plain;
  let a = 0x811c9dc5;
  let b = 0x9e3779b9;
  for (let i = 0; i < value.length; i++) {
    a = Math.imul(a ^ value.charCodeAt(i), 0x01000193) >>> 0;
    b = Math.imul(b ^ value.charCodeAt(value.length - 1 - i), 0x01000193) >>> 0;
  }
  const hex = (n) => n.toString(16).padStart(8, "0");
  return `h.${hex(a)}${hex(b)}`;
}

/**
 * What a design remembers of a run context: the model, mode, effort and, on a
 * run that delegates, the subagent model, as the backend's `design_choice`
 * keeps them. Null when the context names none of them.
 */
export function choiceOf(runContext) {
  if (
    runContext === null ||
    typeof runContext !== "object" ||
    Array.isArray(runContext)
  )
    return null;
  const choice = {};
  for (const key of CHOICE_KEYS) {
    const value = runContext[key];
    if (typeof value === "string" && value) choice[key] = value;
  }
  if (runContext.subagent_enabled !== true) delete choice.subagent_model_name;
  return Object.keys(choice).length ? choice : null;
}

/** A server's `choice` as the controls' `initial` option: a plain object, else undefined. */
export function initialOf(choice) {
  return choice !== null && typeof choice === "object" && !Array.isArray(choice)
    ? choice
    : undefined;
}

/** Whether a run in this context records no reasoning (Flash, or a model without thinking). */
export function recordsNoReasoning(runContext) {
  if (runContext === null || typeof runContext !== "object") return false;
  return runContext.mode === "flash" || runContext.thinking_enabled === false;
}

/**
 * One model turn with its tool calls passes through 16 or 17 of the agent's
 * steps (docs/guide/cad-design.md, counted on the stock agent), so a step
 * limit is shown as about this many turns.
 */
export const STEPS_PER_TURN = 16.5;

/**
 * The step range the server offers (`default_steps`, `min_steps`,
 * `max_steps` from list_designs or get_design), with the backend's own
 * defaults when a field is missing or malformed.
 */
export function stepBounds(loaded) {
  const whole = (value, fallback) =>
    Number.isInteger(value) && value > 0 ? value : fallback;
  const max = whole(loaded?.max_steps, 100000);
  const min = Math.min(whole(loaded?.min_steps, 20), max);
  const fallback = Math.min(Math.max(whole(loaded?.default_steps, 1000), min), max);
  return { min, max, default: fallback };
}

/** A typed step limit inside `bounds`, or null when it is not a whole number in range. */
export function stepsFrom(value, bounds) {
  const raw = String(value ?? "").trim();
  if (!/^\d{1,6}$/.test(raw)) return null;
  const steps = Number(raw);
  return steps >= bounds.min && steps <= bounds.max ? steps : null;
}

/** About how many model turns `steps` buys; at least 1. */
export function turnsFor(steps) {
  return Math.max(1, Math.floor(steps / STEPS_PER_TURN));
}
