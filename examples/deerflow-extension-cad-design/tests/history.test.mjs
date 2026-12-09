import assert from "node:assert/strict";
import test from "node:test";

import {
  emptyHistory,
  endedTurnStays,
  isQuestion,
  liveView,
  mergeRows,
  needsOlder,
  newestSeq,
  pageOf,
  rowKey,
  userRows,
} from "../ui/history.js";
import {
  assistantMessages,
  createRunState,
  foldRunEvent,
  toolCalls,
} from "../ui/run-stream.js";

const row = (seq, extra = {}) => ({
  id: `m-${seq}`,
  seq,
  run_id: "run-1",
  role: "assistant",
  text: `message ${seq}`,
  truncated: false,
  tool_calls: [],
  ...extra,
});
const rows = (...seqs) => seqs.map((seq) => row(seq));
const seqs = (list) => list.map((r) => r.seq);
const checkpoint = (id, extra = {}) => ({
  id,
  seq: null,
  run_id: null,
  role: "assistant",
  text: id,
  tool_calls: [],
  ...extra,
});

test("an older page goes before what is shown, and says how many rows it put there", () => {
  const merged = mergeRows(rows(10, 12, 15), rows(3, 5, 8));
  assert.deepEqual(seqs(merged.rows), [3, 5, 8, 10, 12, 15]);
  assert.equal(merged.added, 3);
  assert.equal(merged.prepended, 3);
});

test("a newest page appends, and an overlap adds each row once, the newer copy winning", () => {
  const shown = rows(1, 2, 3);
  const merged = mergeRows(shown, [
    row(3, { text: "newer copy" }),
    row(4),
    row(6),
  ]);
  assert.deepEqual(seqs(merged.rows), [1, 2, 3, 4, 6]);
  assert.equal(merged.rows[2].text, "newer copy");
  assert.equal(merged.added, 2);
  assert.equal(merged.prepended, 0);
  // Merging the same answer again changes nothing.
  const again = mergeRows(merged.rows, [row(4), row(6)]);
  assert.deepEqual(seqs(again.rows), [1, 2, 3, 4, 6]);
  assert.equal(again.added, 0);
});

test("a feed row is never removed: a short, empty or failed answer leaves every row", () => {
  const shown = rows(1, 2, 3, 4);
  assert.deepEqual(seqs(mergeRows(shown, []).rows), [1, 2, 3, 4]);
  assert.deepEqual(seqs(mergeRows(shown, rows(4)).rows), [1, 2, 3, 4]);
  assert.deepEqual(seqs(mergeRows(shown, undefined).rows), [1, 2, 3, 4]);
  // A row arriving between two shown rows lands in place.
  assert.deepEqual(seqs(mergeRows(rows(1, 5), rows(3)).rows), [1, 3, 5]);
});

test("the checkpoint never replaces the feed, and a compacted checkpoint never shrinks the view", () => {
  const feed = rows(1, 2);
  const merged = mergeRows(feed, [checkpoint("tail")]);
  assert.deepEqual(seqs(merged.rows), [1, 2]);
  assert.equal(merged.added, 0);

  // Checkpoint against checkpoint: ids not shown are added at the end.
  const before = [checkpoint("a"), checkpoint("b"), checkpoint("c")];
  const compacted = mergeRows(before, [checkpoint("c"), checkpoint("d")]);
  assert.deepEqual(
    compacted.rows.map((r) => r.id),
    ["a", "b", "c", "d"],
  );
  assert.equal(compacted.added, 1);
});

test("feed rows join checkpoint rows, which stay first until the feed brings the same message", () => {
  const before = [checkpoint("old-1"), checkpoint("m-7")];
  const merged = mergeRows(before, rows(7, 8));
  assert.deepEqual(
    merged.rows.map((r) => r.id),
    ["old-1", "m-7", "m-8"],
  );
  assert.deepEqual(merged.rows.map(rowKey), ["iold-1", "s7", "s8"]);
});

test("a first checkpoint answer keeps messages without an id, each under its own key", () => {
  const merged = mergeRows([], [checkpoint(""), checkpoint("")]);
  assert.equal(merged.rows.length, 2);
  assert.equal(new Set(merged.rows.map(rowKey)).size, 2);
});

test("a reload reads further back only while a hole would stay or nothing is visible yet", () => {
  const page = (next, more = true) => ({
    has_more: more,
    next_before_seq: next,
  });
  // Shown up to seq 40: a newest page whose oldest row is 90 leaves 41..89 unread.
  assert.equal(needsOlder(page(90), 40, 5), true);
  assert.equal(needsOlder(page(41), 40, 5), false);
  assert.equal(needsOlder(page(30), 40, 5), false);
  assert.equal(needsOlder(page(90, false), 40, 5), false);
  // Nothing shown: walk back only while every row so far was hidden.
  assert.equal(needsOlder(page(90), null, 0), true);
  assert.equal(needsOlder(page(90), null, 3), false);
  assert.equal(
    needsOlder({ has_more: true, next_before_seq: null }, null, 0),
    false,
  );
});

test("an answer is checked: rows by role, the cursor only with has_more, the source named", () => {
  assert.deepEqual(
    pageOf({
      messages: [row(1), { role: "system" }, null, "x"],
      has_more: true,
      next_before_seq: 1,
      source: "feed",
    }),
    {
      messages: [row(1)],
      has_more: true,
      next_before_seq: 1,
      source: "feed",
    },
  );
  assert.deepEqual(pageOf({ messages: [], next_before_seq: 4 }), {
    messages: [],
    has_more: false,
    next_before_seq: null,
    source: "checkpoint",
  });
  assert.deepEqual(pageOf(null).messages, []);
  assert.equal(newestSeq(rows(3, 9, 4)), 4);
  assert.equal(newestSeq([checkpoint("a")]), null);
  assert.deepEqual(emptyHistory(), {
    rows: [],
    hasMore: false,
    before: null,
    source: null,
  });
});

test("the live turn leaves out what the history already holds, by id", () => {
  const run = { id: "run-2", prompt: "Make it taller", usersBefore: 1 };
  const assistant = [
    { id: "ai-1", text: "Rendering" },
    { id: "ai-2", text: "Done" },
  ];
  const calls = [
    { message: "ai-1", id: "call-1", name: "bash", summary: "render" },
    { message: "ai-2", id: "call-2", name: "bash", summary: "check" },
    { message: "ai-3", id: null, name: "bash", summary: "streaming" },
  ];
  // Nothing landed yet: everything streams below the history.
  const none = liveView(run, assistant, calls, [
    row(1, { role: "user", run_id: "run-1" }),
  ]);
  assert.equal(none.prompt, "Make it taller");
  assert.equal(none.assistant.length, 2);
  assert.equal(none.calls.length, 3);

  // The feed holds the prompt, the first answer with its call, and that call's
  // result; the answer's row may come after its tool result.
  const history = [
    row(1, { role: "user", run_id: "run-1" }),
    row(5, { role: "user", run_id: "run-2" }),
    row(7, { role: "tool", id: "t-1", tool_call_id: "call-1" }),
    row(8, {
      id: "ai-1",
      run_id: "run-2",
      tool_calls: [{ id: "call-1", name: "bash", summary: "render" }],
    }),
  ];
  const some = liveView(run, assistant, calls, history);
  assert.equal(some.prompt, null);
  assert.deepEqual(
    some.assistant.map((entry) => entry.id),
    ["ai-2"],
  );
  assert.deepEqual(
    some.calls.map((call) => call.id),
    ["call-2", null],
  );
});

test("a call id repeated from an earlier run does not hide this run's call", () => {
  const run = { id: "run-2", prompt: null };
  // Providers number calls per run: run-1 had a call-1 too.
  const history = [
    row(1, {
      id: "ai-old",
      run_id: "run-1",
      tool_calls: [{ id: "call-1", name: "bash", summary: "old" }],
    }),
  ];
  const calls = [{ message: "ai-new", id: "call-1", name: "bash" }];
  assert.equal(liveView(run, [], calls, history).calls.length, 1);
  // The run's own row with that call id stands for it, whatever its message id.
  const own = [
    ...history,
    row(2, {
      id: "ai-other",
      run_id: "run-2",
      tool_calls: [{ id: "call-1", name: "bash", summary: "new" }],
    }),
  ];
  assert.equal(liveView(run, [], calls, own).calls.length, 0);
});

test("in a checkpoint history the prompt counts as arrived once a user row was added", () => {
  const run = { id: "run-2", prompt: "Again", usersBefore: 1 };
  const before = [checkpoint("h-1", { role: "user" })];
  assert.equal(liveView(run, [], [], before).prompt, "Again");
  const after = [...before, checkpoint("h-2", { role: "user" })];
  assert.equal(userRows(after), 2);
  assert.equal(liveView(run, [], [], after).prompt, null);
  // A resumed run has no prompt of its own to show.
  assert.equal(
    liveView({ id: "run-3", prompt: null }, [], [], []).prompt,
    null,
  );
});

test("an older page loaded during a run keeps the run's prompt until the feed brings its own user row", () => {
  // The rows shown belong to runs r5 and r6; r7 is live and began with 2 user rows shown.
  const shown = [
    row(50, { role: "user", run_id: "r5" }),
    row(51, { run_id: "r5" }),
    row(60, { role: "user", run_id: "r6" }),
    row(61, { run_id: "r6" }),
  ];
  const run = {
    id: "r7",
    prompt: "Make it taller",
    usersBefore: userRows(shown),
  };
  assert.equal(liveView(run, [], [], shown).prompt, "Make it taller");
  // "Show earlier messages" merges r1's turn before them.
  const { rows: older } = mergeRows(shown, [
    row(10, { role: "user", run_id: "r1" }),
    row(11, { run_id: "r1" }),
  ]);
  assert.equal(liveView(run, [], [], older).prompt, "Make it taller");
  // The prompt goes once the run's own user row is in the history.
  const { rows: newest } = mergeRows(older, [
    row(70, { role: "user", run_id: "r7" }),
  ]);
  assert.equal(liveView(run, [], [], newest).prompt, null);
});

test("a prompt sent before the first history load keeps its bubble when that load brings older runs", () => {
  const run = { id: "r2", prompt: "A hinge", usersBefore: userRows([]) };
  const { rows: loaded } = mergeRows(emptyHistory().rows, [
    row(1, { role: "user", run_id: "r1" }),
    row(2, { run_id: "r1" }),
  ]);
  assert.equal(liveView(run, [], [], loaded).prompt, "A hinge");
});

const chunk = (id, content, extra = {}) => ({
  event: "messages",
  data: [{ type: "AIMessageChunk", id, content, ...extra }, {}],
});
const stays = (run, state, rows) =>
  endedTurnStays(
    run,
    [...state.messages.keys()],
    assistantMessages(state),
    toolCalls(state),
    rows,
  );

test("a model call that failed mid-stream and was retried leaves the ended turn once the retry's answer is in the history", () => {
  const run = { id: "r1", prompt: "make it wider", usersBefore: 0 };
  const state = createRunState();
  // Attempt 1 streams part of its answer, then the provider stalls and the call is retried.
  foldRunEvent(state, chunk("lc_run--attempt1", "The bracket is 40 mm wi"));
  foldRunEvent(
    state,
    chunk("lc_run--attempt2", "The bracket is 40 mm wide. v2 is ready."),
  );
  const prompt = row(10, { id: "h", role: "user", run_id: "r1" });
  // The feed writes only the answer that completed.
  assert.equal(stays(run, state, [prompt]), true);
  const answered = [
    prompt,
    row(12, { id: "lc_run--attempt2", run_id: "r1", text: "v2 is ready." }),
  ];
  assert.equal(stays(run, state, answered), false);
  // Without its prompt the turn still shows something the history lacks.
  assert.equal(stays(run, state, answered.slice(1)), true);
});

test("an ended turn stays while its last streamed message has not reached the history", () => {
  const run = { id: "r1", prompt: null };
  const state = createRunState();
  foldRunEvent(
    state,
    chunk("ai-1", "Rendering", {
      tool_call_chunks: [{ index: 0, id: "call-1", name: "bash", args: "{}" }],
    }),
  );
  foldRunEvent(state, chunk("ai-2", "v1 is rea"));
  // The feed may hold the last answer back for its token counts.
  const first = [row(5, { id: "ai-1", run_id: "r1" })];
  assert.equal(stays(run, state, first), true);
  // Everything streamed is in the history.
  assert.equal(
    stays(run, state, [...first, row(7, { id: "ai-2", run_id: "r1" })]),
    false,
  );
  // Nothing streamed, nothing to keep.
  assert.equal(stays(run, createRunState(), []), false);
});

test("a clarification result is a question, any other tool row is not", () => {
  const asked = row(9, {
    role: "tool",
    tool_name: "ask_clarification",
    tool_call_id: "ask-1",
    text: "\u{1F500} Which bolt size should the holes take?\n\n  1. M3\n  2. M4",
  });
  assert.equal(isQuestion(asked), true);
  // Decided by structure, never by the text.
  assert.equal(isQuestion({ ...asked, text: "" }), true);
  assert.equal(isQuestion({ ...asked, tool_name: "bash" }), false);
  assert.equal(isQuestion({ ...asked, tool_name: undefined }), false);
  assert.equal(
    isQuestion(row(10, { text: "Which bolt size should the holes take?" })),
    false,
  );
  assert.equal(isQuestion({ ...asked, role: "assistant" }), false);
  assert.equal(isQuestion(null), false);
});
