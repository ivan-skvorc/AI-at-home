import assert from "node:assert/strict";
import test from "node:test";

import { endedWithoutVersion, pickVersion } from "../ui/outcomes.js";

const run = (fields = {}) => ({
  kind: "prompt",
  stopped: false,
  state: { error: null },
  newestBefore: 2,
  ...fields,
});

test("a prompt turn that made no new version folder says so", () => {
  assert.equal(endedWithoutVersion(run(), 2), true);
  assert.equal(endedWithoutVersion(run({ newestBefore: 0 }), 0), true);
  assert.equal(endedWithoutVersion(run(), 3), false);
});

test("stopped, failed and resumed runs say nothing about versions", () => {
  assert.equal(endedWithoutVersion(run({ stopped: true }), 2), false);
  assert.equal(
    endedWithoutVersion(run({ state: { error: "The run failed." } }), 2),
    false,
  );
  assert.equal(endedWithoutVersion(run({ kind: "resume" }), 2), false);
  assert.equal(endedWithoutVersion(null, 2), false);
});

test("the newest version shows unless the user picked an older one that still exists", () => {
  assert.equal(pickVersion([]), null);
  assert.equal(pickVersion([1, 2, 3]), 3);
  assert.equal(pickVersion([1, 2, 3], { selected: 1, follow: true }), 3);
  assert.equal(pickVersion([1, 2, 3], { selected: 1, follow: false }), 1);
  assert.equal(pickVersion([2, 3], { selected: 1, follow: false }), 3);
  assert.equal(pickVersion([1, 2], { selected: null, follow: false }), 2);
});
