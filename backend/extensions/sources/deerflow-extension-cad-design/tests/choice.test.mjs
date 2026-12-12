import assert from "node:assert/strict";
import test from "node:test";

import {
  CHOICE_KEYS,
  choiceOf,
  designKey,
  initialOf,
  recordsNoReasoning,
  stepBounds,
  stepsFrom,
  turnsFor,
} from "../ui/choice.js";

// composer-controls.ts STORAGE_KEY: the host refuses any other key.
const STORAGE_KEY = /^[A-Za-z0-9._-]{1,64}$/;

test("each design has its own storage key the host accepts", () => {
  const a = "0".repeat(31) + "1";
  const b = "0".repeat(31) + "2";
  assert.equal(designKey(a), `d.${a}`);
  assert.notEqual(designKey(a), designKey(b));
  assert.match(designKey(a), STORAGE_KEY);
  // A page id may be up to 128 characters: longer ones hash, still distinct.
  const long = "x".repeat(100);
  const other = `${"x".repeat(99)}y`;
  const reversed = `y${"x".repeat(99)}`;
  for (const id of [long, other, reversed, "a".repeat(63), "a".repeat(128)])
    assert.match(designKey(id), STORAGE_KEY);
  assert.match(designKey(long), /^h\.[0-9a-f]{16}$/);
  assert.equal(designKey(long), designKey(long));
  assert.equal(
    new Set([designKey(long), designKey(other), designKey(reversed)]).size,
    3,
  );
  // 62 characters still fit as they are; 63 do not.
  assert.equal(designKey("a".repeat(62)), `d.${"a".repeat(62)}`);
  assert.match(designKey("a".repeat(63)), /^h\./);
});

test("a design remembers the model, mode and effort of a run context", () => {
  assert.deepEqual(CHOICE_KEYS, [
    "model_name",
    "mode",
    "reasoning_effort",
    "subagent_model_name",
  ]);
  assert.deepEqual(
    choiceOf({
      model_name: "smart-model",
      mode: "ultra",
      thinking_enabled: true,
      is_plan_mode: true,
      subagent_enabled: true,
      reasoning_effort: "medium",
      subagent_model_name: "fast-model",
      max_total_subagents: 4,
      plugin_options: { other: { a: 1 } },
    }),
    {
      model_name: "smart-model",
      mode: "ultra",
      reasoning_effort: "medium",
      subagent_model_name: "fast-model",
    },
  );
  // Like the server: a subagent model rides only on a run that delegates.
  assert.deepEqual(
    choiceOf({
      model_name: "fast-model",
      mode: "pro",
      subagent_model_name: "smart-model",
    }),
    { model_name: "fast-model", mode: "pro" },
  );
  assert.equal(choiceOf({ thinking_enabled: false }), null);
  assert.equal(choiceOf({ model_name: "", mode: 3 }), null);
  assert.equal(choiceOf(null), null);
  assert.equal(choiceOf(["flash"]), null);
});

test("only a plain object is handed to the controls as their initial selection", () => {
  const choice = { model_name: "fast-model" };
  assert.equal(initialOf(choice), choice);
  for (const value of [null, undefined, "fast-model", ["fast-model"], 1])
    assert.equal(initialOf(value), undefined);
});

test("Flash, or a model without thinking, records no reasoning", () => {
  assert.equal(
    recordsNoReasoning({ mode: "flash", thinking_enabled: false }),
    true,
  );
  assert.equal(
    recordsNoReasoning({ mode: "pro", thinking_enabled: false }),
    true,
  );
  assert.equal(
    recordsNoReasoning({ mode: "thinking", thinking_enabled: true }),
    false,
  );
  // No controls (an older host): nothing is known, so no hint.
  assert.equal(recordsNoReasoning(null), false);
});

test("a step limit is offered inside the server's range and read as a whole number", () => {
  const bounds = stepBounds({ default_steps: 1000, min_steps: 20, max_steps: 1500 });
  assert.deepEqual(bounds, { min: 20, max: 1500, default: 1000 });
  assert.deepEqual(stepBounds(null), { min: 20, max: 100000, default: 1000 });
  assert.deepEqual(stepBounds({ max_steps: 500, default_steps: 1000 }), { min: 20, max: 500, default: 500 });
  assert.deepEqual(stepBounds({ max_steps: 10 }), { min: 10, max: 10, default: 10 });
  assert.equal(stepsFrom(" 1200 ", bounds), 1200);
  for (const bad of ["", "19", "1501", "12.5", "1e3", "-5", "abc", null])
    assert.equal(stepsFrom(bad, bounds), null);
});

test("a step limit reads as about this many model turns", () => {
  assert.equal(turnsFor(1000), 60);
  assert.equal(turnsFor(20), 1);
  assert.equal(turnsFor(4000), 242);
});
