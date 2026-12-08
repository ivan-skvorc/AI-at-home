/**
 * A design's conversation as the page keeps it, kept pure so `node --test`
 * covers it.
 *
 * The `messages` action pages the thread's durable feed (`source: "feed"`,
 * rows keyed by the feed's `seq`), or falls back to the checkpoint
 * (`source: "checkpoint"`, `seq` null) on an older host or a thread without
 * feed rows. The page only ever merges what arrives into what it shows: a
 * failed, late or compacted answer never takes a message away.
 */

const record = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const isSeq = (value) => Number.isSafeInteger(value) && value > 0;

/** A row's identity: its feed position, else its message id. */
export function rowKey(row) {
  return isSeq(row?.seq) ? `s${row.seq}` : `i${row?.id ?? ""}`;
}

/**
 * Whether a row is a question the assistant asked: the result of an
 * `ask_clarification` call, which holds the question, its context and its
 * numbered options, and ends the run. Decided by the tool's name, never by
 * the text.
 */
export function isQuestion(row) {
  return (
    record(row) && row.role === "tool" && row.tool_name === "ask_clarification"
  );
}

/** An empty history: nothing shown and no cursor yet. */
export function emptyHistory() {
  return { rows: [], hasMore: false, before: null, source: null };
}

/**
 * One answer of the `messages` action, checked: its rows, whether older ones
 * exist and the host's cursor for them. A cursor is only kept with
 * `has_more`, and an answer without `source: "feed"` is the checkpoint's.
 */
export function pageOf(answer) {
  const more = answer?.has_more === true && isSeq(answer.next_before_seq);
  return {
    messages: Array.isArray(answer?.messages)
      ? answer.messages.filter(
          (row) =>
            record(row) &&
            (row.role === "user" ||
              row.role === "assistant" ||
              row.role === "tool"),
        )
      : [],
    has_more: more,
    next_before_seq: more ? answer.next_before_seq : null,
    source: answer?.source === "feed" ? "feed" : "checkpoint",
  };
}

/** The newest feed position shown, or null when no feed row is. */
export function newestSeq(rows) {
  let newest = null;
  for (const row of rows) if (isSeq(row?.seq)) newest = row.seq;
  return newest;
}

/**
 * Merge an answer of the `messages` action into the rows shown.
 *
 * Feed rows are the union by `seq`, ascending, the incoming copy winning a
 * tie: a newest page, an older page and a page in between all land in place,
 * and no feed row is ever removed. Checkpoint rows (no `seq`) stay before the
 * feed rows, which are all newer (the feed was empty when they were read),
 * until the feed brings the same message id. A checkpoint answer never
 * replaces feed rows; against checkpoint rows it only adds ids not shown, at
 * the end, so a compacted checkpoint cannot shrink the view either.
 *
 * Returns `{ rows, added, prepended }`: how many rows are new, and how many of
 * them sit before the first row that was shown.
 */
export function mergeRows(shown, incoming) {
  const before = Array.isArray(shown) ? shown.filter(record) : [];
  const fresh = Array.isArray(incoming) ? incoming.filter(record) : [];
  const shownKeys = new Set(before.map(rowKey));
  const firstShown = before.length ? rowKey(before[0]) : null;
  const feedIn = fresh.filter((row) => isSeq(row.seq));
  const checkpointIn = fresh.filter((row) => !isSeq(row.seq));

  const bySeq = new Map();
  for (const row of before) if (isSeq(row.seq)) bySeq.set(row.seq, row);
  for (const row of feedIn) bySeq.set(row.seq, row);
  const feed = [...bySeq.keys()].sort((a, b) => a - b).map((s) => bySeq.get(s));
  const feedIds = new Set(feed.map((row) => row.id).filter(Boolean));

  let checkpoint = before.filter((row) => !isSeq(row.seq));
  if (!feed.length && !checkpoint.length) {
    // A message without an id still needs a key of its own.
    checkpoint = checkpointIn.map((row, index) =>
      typeof row.id === "string" && row.id
        ? row
        : { ...row, id: `checkpoint-${index}` },
    );
  } else if (!feed.length) {
    const ids = new Set(checkpoint.map((row) => row.id));
    for (const row of checkpointIn) {
      if (typeof row.id !== "string" || !row.id || ids.has(row.id)) continue;
      ids.add(row.id);
      checkpoint.push(row);
    }
  }
  checkpoint = checkpoint.filter((row) => !row.id || !feedIds.has(row.id));

  const rows = [...checkpoint, ...feed];
  let added = 0;
  let prepended = 0;
  let reachedShown = false;
  for (const row of rows) {
    const key = rowKey(row);
    if (key === firstShown) reachedShown = true;
    if (shownKeys.has(key)) continue;
    added += 1;
    if (firstShown !== null && !reachedShown) prepended += 1;
  }
  return { rows, added, prepended };
}

/**
 * Whether a newest load must read the next older page: its pages have not
 * reached the newest row shown before it (a hole would stay between them), or,
 * with nothing shown yet, they hold no visible row at all.
 */
export function needsOlder(page, shownNewest, rowsSoFar) {
  if (page?.has_more !== true || !isSeq(page.next_before_seq)) return false;
  if (shownNewest === null) return rowsSoFar === 0;
  return page.next_before_seq > shownNewest + 1;
}

/**
 * The part of a followed run the history does not show yet: streamed
 * assistant messages whose ids no row carries, their tool calls likewise, and
 * the prompt until a user row of the run has arrived. The feed's AI row has
 * the streamed message's id, and may arrive after its tool result, so this
 * matches by id, never by position. Provider tool-call ids repeat across
 * runs, so a call id counts only among the run's own assistant rows. A
 * feed row carries its run id, so among feed rows only the run's own user row
 * is its prompt: an older page loaded during the run brings user rows of
 * earlier runs. A checkpoint row has no run id: there the prompt counts as
 * arrived once the history holds more checkpoint user rows than when the run
 * began (`userRows`).
 */
export function liveView(run, assistant, calls, rows) {
  const ids = new Set();
  const ownCalls = new Set();
  let users = 0;
  let ownPrompt = false;
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!record(row)) continue;
    if (typeof row.id === "string" && row.id) ids.add(row.id);
    const own = !!run?.id && row.run_id === run.id;
    if (row.role === "user") {
      if (!isSeq(row.seq)) users += 1;
      if (own) ownPrompt = true;
    }
    if (own)
      for (const call of Array.isArray(row.tool_calls) ? row.tool_calls : [])
        if (typeof call?.id === "string" && call.id) ownCalls.add(call.id);
  }
  const arrived =
    ownPrompt ||
    (Number.isInteger(run?.usersBefore) && users > run.usersBefore);
  return {
    prompt: run?.prompt && !arrived ? run.prompt : null,
    assistant: (assistant ?? []).filter((entry) => !ids.has(entry.id)),
    calls: (calls ?? []).filter(
      (call) => !ids.has(call.message) && !(call.id && ownCalls.has(call.id)),
    ),
  };
}

/**
 * Whether an ended run's turn must stay on screen. It leaves once the history
 * holds all it streamed, or once the history holds its prompt and the last
 * message it streamed (`order` is the streamed message ids, oldest first). A
 * model call that failed mid-stream and was retried (a timeout, a dropped
 * connection, a fallback) streamed its partial text under an id the feed never
 * writes, while each answer that completed reaches the feed in order: with the
 * last one there, nothing more will come. A run whose last call failed keeps
 * what it streamed, beside its error.
 */
export function endedTurnStays(run, order, assistant, calls, rows) {
  const left = liveView(run, assistant, calls, rows);
  if (!left.prompt && !left.assistant.length && !left.calls.length)
    return false;
  if (left.prompt) return true;
  const ids = Array.isArray(order) ? order : [];
  const last = ids[ids.length - 1];
  return !(
    typeof last === "string" &&
    last &&
    (Array.isArray(rows) ? rows : []).some((row) => row?.id === last)
  );
}

/**
 * How many checkpoint user rows (no feed position) the history holds: a run's
 * prompt has arrived once there are more. Feed rows are matched by run id.
 */
export const userRows = (rows) =>
  (Array.isArray(rows) ? rows : []).filter(
    (row) => row?.role === "user" && !isSeq(row.seq),
  ).length;
