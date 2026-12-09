import assert from "node:assert/strict";
import test from "node:test";

import { STOPPED_EN, STOPPED_ZH, strings } from "../ui/text.js";

/** Every stop_reason the host stamps on a design run (worker.py, the guard middlewares, manager.py). */
const HOST_STOP_REASONS = [
  "loop_capped",
  "token_capped",
  "recursion_capped",
  "model_length_capped",
  "spend_capped",
  "safety_capped",
  "deviation_stopped",
  "subagent_limit_capped",
  "orphan_recovered",
];

test("every host stop reason reads as a sentence in both languages, never as its code", () => {
  for (const locale of ["en-US", "zh-CN"]) {
    const { lastRun } = strings(locale);
    const lines = new Set();
    for (const reason of HOST_STOP_REASONS) {
      const said = lastRun.stopped(reason);
      assert.equal(typeof said, "string", `${locale} ${reason}`);
      assert.ok(!said.includes(reason), `${locale} ${reason}: ${said}`);
      lines.add(said);
    }
    assert.equal(lines.size, HOST_STOP_REASONS.length, locale);
  }
  assert.deepEqual(
    Object.keys(STOPPED_EN).sort(),
    [...HOST_STOP_REASONS].sort(),
  );
  assert.deepEqual(
    Object.keys(STOPPED_ZH).sort(),
    [...HOST_STOP_REASONS].sort(),
  );
});

test("an unknown stop reason gets the generic line, not the code", () => {
  for (const [locale, generic] of [
    ["en-US", "The host stopped it before it finished."],
    ["zh-CN", "主机在它完成之前停止了它。"],
  ]) {
    const { lastRun } = strings(locale);
    for (const reason of [
      "brand_new_capped",
      "toString",
      "__proto__",
      "",
      null,
    ])
      assert.equal(lastRun.stopped(reason), generic, `${locale} ${reason}`);
  }
});

test("the reload notice and the added-files line exist in both languages", () => {
  for (const locale of ["en-US", "zh-CN"]) {
    const t = strings(locale);
    assert.equal(typeof t.errors.accountChanged, "string", locale);
    assert.match(t.lastRun.added([1, 3]), /v1.*v3/);
    assert.match(t.lastRun.none("/f", 1), /v1/);
  }
  assert.notEqual(
    strings("zh-CN").errors.accountChanged,
    strings("en").errors.accountChanged,
  );
});

test("a failed run's lines and the step limit's way on exist in both languages", () => {
  const en = strings("en").runEnded;
  const zh = strings("zh-CN").runEnded;
  for (const t of [en, zh])
    for (const key of ["error", "interrupted", "capped", "kept", "continue"])
      assert.ok(typeof t[key] === "string" && t[key], key);
  // The step limit's lines: reached, not failed; what is kept and what to do.
  assert.match(en.capped, /step limit/);
  assert.doesNotMatch(en.capped, /fail/i);
  assert.match(en.kept, /kept/);
  assert.match(en.kept, /Send a message/);
  assert.match(en.continue, /Send a message/);
  assert.doesNotMatch(en.continue, /kept/);
  assert.match(zh.capped, /步数上限/);
  assert.match(zh.kept, /保留/);
  assert.match(zh.continue, /发送一条消息/);
  assert.doesNotMatch(zh.continue, /保留/);
  for (const key of ["capped", "kept", "continue"])
    assert.notEqual(zh[key], en[key], key);
  // The same line with the limit the host's reason names.
  assert.equal(
    en.cappedAt(1000),
    "The run reached its step limit (1000 steps) before it finished.",
  );
  assert.doesNotMatch(en.cappedAt(1000), /fail/i);
  assert.match(zh.cappedAt(1000), /步数上限（1000 步）/);
  assert.notEqual(zh.cappedAt(1000), en.cappedAt(1000));
});

test("a question's label and the waiting note exist in both languages", () => {
  const en = strings("en");
  const zh = strings("zh-CN");
  for (const key of ["asks", "waitingForAnswer"]) {
    for (const t of [en, zh])
      assert.ok(typeof t[key] === "string" && t[key], key);
    assert.notEqual(zh[key], en[key], key);
  }
  // The note says the run waits, never that it made no version.
  assert.notEqual(en.waitingForAnswer, en.noNewVersion);
  assert.doesNotMatch(en.waitingForAnswer, /version/);
});
