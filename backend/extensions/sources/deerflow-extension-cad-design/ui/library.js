/**
 * The Library's export: detailed-log records (`cad-design.trace/1`, built by
 * the backend's export.py) turned into files, kept pure so `node --test`
 * covers it. The page fetches one record per run and hands it here; nothing
 * here touches the DOM or the network.
 *
 * A record's `segments` are its training examples: a stretch of model calls
 * whose requests only grew by answers and tool results. Each segment's
 * `messages` are OpenAI chat messages (assistant `reasoning_content`,
 * `tool_calls` with JSON-string `arguments`, `weight: 0` on turns from an
 * earlier context), `trainable_from` is the first message the segment itself
 * produced, `context_from` the first after the previous segment's last answer,
 * `continues` says the segment goes on with the previous one's conversation,
 * and `durable_context` lists the positions of the host's durable-context
 * messages, hidden user messages it builds from the run's state (export.py).
 * `ending` holds what a run's failed or stopped last call was sent after the
 * last answer (its tool results), as context only.
 */

export const SCHEMA = "cad-design.trace/1";

/** The formats the Library offers: a file extension and a media type each. */
export const FORMATS = {
  markdown: { ext: "md", type: "text/markdown;charset=utf-8" },
  openai: { ext: "openai.jsonl", type: "application/x-ndjson;charset=utf-8" },
  sharegpt: {
    ext: "sharegpt.jsonl",
    type: "application/x-ndjson;charset=utf-8",
  },
};

const record = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const list = (value) => (Array.isArray(value) ? value : []);
const str = (value) => (typeof value === "string" ? value : "");
const join = (...parts) => parts.filter(Boolean).join("\n\n");

/** A message's content as text: text parts joined, an image as `[image]`. */
export function textOf(content) {
  if (typeof content === "string") return content;
  return list(content)
    .map((part) =>
      typeof part === "string"
        ? part
        : part?.type === "text"
          ? str(part.text)
          : part?.type === "image_url"
            ? "[image]"
            : "",
    )
    .join("\n");
}

/**
 * A tool result as the model got it may be the harness's JSON envelope
 * (`{"deerflow_tool_meta": {...}, "content": "..."}`): its text and status.
 */
export function unwrapTool(content) {
  const text = textOf(content);
  if (text.startsWith("{")) {
    try {
      const value = JSON.parse(text);
      if (
        record(value) &&
        record(value.deerflow_tool_meta) &&
        typeof value.content === "string"
      )
        return {
          text: value.content,
          status: str(value.deerflow_tool_meta.status) || null,
        };
    } catch {
      /* Plain text that starts with a brace. */
    }
  }
  return { text, status: null };
}

/** A fenced code block whose fence is longer than any backtick run inside. */
export function fence(text, info = "") {
  const body = String(text ?? "");
  let longest = 0;
  for (const run of body.matchAll(/`+/g))
    longest = Math.max(longest, run[0].length);
  const ticks = "`".repeat(Math.max(3, longest + 1));
  const end = body === "" || body.endsWith("\n") ? "" : "\n";
  return `${ticks}${info}\n${body}${end}${ticks}\n`;
}

/** A file-name part from a title: lower-case letters and digits joined by "-". */
export function slug(title, fallback = "design") {
  const value = String(title ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return value || fallback;
}

/** The download's name: the design's for one design, else a dated one. */
export function fileName(format, designs, date = new Date()) {
  const { ext } = FORMATS[format] ?? FORMATS.markdown;
  if (designs.length === 1) return `${slug(designs[0]?.title)}-log.${ext}`;
  const day = Number.isNaN(date.getTime())
    ? "export"
    : date.toISOString().slice(0, 10);
  return `cad-design-logs-${day}.${ext}`;
}

const segmentsOf = (rec) =>
  list(rec?.segments).filter(
    (segment) => record(segment) && Array.isArray(segment.messages),
  );
const messagesOf = (segment) => segment.messages.filter(record);
const start = (segment) =>
  Number.isInteger(segment.trainable_from) && segment.trainable_from >= 0
    ? segment.trainable_from
    : 0;
const toolsOf = (rec, segment) =>
  Array.isArray(segment?.tools) ? segment.tools : list(rec?.tools);
/** Where a segment's own part starts after the first: the results of the previous segment's last answer. */
const contextFrom = (segment) =>
  Number.isInteger(segment.context_from) &&
  segment.context_from >= 0 &&
  segment.context_from <= start(segment)
    ? segment.context_from
    : start(segment);

/** The positions of a segment's durable-context messages: host context, not conversation. */
const durableAt = (segment) =>
  new Set(list(segment.durable_context).filter(Number.isInteger));

/** The tool results a failed or stopped last call was sent: context, never a target. */
const endingOf = (rec) =>
  record(rec?.ending) ? list(rec.ending.messages).filter(record) : [];

/** cadkit render's line for a version: `v3: 2/2 bodies rendered in 2.5 s -> ...`. */
const RENDERED = /^v([1-9][0-9]{0,5}): (\d+)\/(\d+) bodies rendered/gm;

/**
 * The versions a run rendered, from its own tool results: each cadkit render
 * line with at least one body rendered. The record is the run's own evidence,
 * whereas a version folder's time changes whenever a later run adds checks or
 * views to it. A segment's last answer has its results in the next segment,
 * before that one's `trainable_from`, so a later segment is read from its
 * `context_from`, and the run's last answer has them in `ending` when the
 * call after it failed.
 */
export function runOutcome(rec) {
  const versions = new Set();
  const results = segmentsOf(rec).flatMap((segment, index) =>
    messagesOf(segment).slice(index ? contextFrom(segment) : start(segment)),
  );
  for (const message of [...results, ...endingOf(rec)]) {
    if (message.role !== "tool") continue;
    for (const match of unwrapTool(message.content).text.matchAll(RENDERED))
      if (Number(match[2]) > 0) versions.add(Number(match[1]));
  }
  return { versions: [...versions].sort((a, b) => a - b) };
}

/** Finish reasons of an answer the provider cut off at its output limit. */
const CUT_OFF = new Set(["length", "max_tokens"]);

/** The run's last answer: the finish reason of its last call that answered. */
function lastFinish(rec) {
  const answered = list(rec?.calls).filter(
    (call) => record(call) && call.ok === true,
  );
  return str(answered[answered.length - 1]?.finish_reason);
}

/** A run's numbers for a design's summary and the file's metadata. */
export function runSummary(rec) {
  const run = record(rec?.run) ? rec.run : {};
  const requested = record(run.requested) ? run.requested : {};
  const tokens = record(run.tokens) ? run.tokens : {};
  const number = (value) =>
    typeof value === "number" && Number.isFinite(value) ? value : 0;
  return {
    run_id: str(run.run_id),
    started_at: str(run.started_at) || null,
    ended_at: str(run.ended_at) || null,
    status: str(run.status) || null,
    stop_reason: str(run.stop_reason) || null,
    // The last answer hit the provider's output limit: it is cut off.
    cut_off: CUT_OFF.has(lastFinish(rec)),
    error: str(rec?.ending?.error) || null,
    requested: {
      model_name: str(requested.model_name) || null,
      mode: str(requested.mode) || null,
      reasoning_effort: str(requested.reasoning_effort) || null,
    },
    effective_model: str(run.effective_model) || null,
    provider_models: list(run.provider_models).filter(
      (name) => typeof name === "string",
    ),
    // What the run was told by its model (variants.py); null on a run logged before that.
    variant: str(run.variant) || null,
    variant_reason: str(run.variant_reason) || null,
    family: str(run.family) || null,
    family_key: str(run.family_key) || null,
    small_window:
      typeof run.small_window === "boolean" ? run.small_window : null,
    calls: number(run.calls),
    attempts: number(run.attempts),
    tool_calls: number(run.tool_calls),
    tokens: { input: number(tokens.input), output: number(tokens.output) },
    model_seconds: number(run.model_seconds),
    tool_seconds: number(run.tool_seconds),
    truncated: run.truncated === true,
    versions: runOutcome(rec).versions,
  };
}

/**
 * Each line's metadata as a JSON string, like `tools`: a dataset loader that
 * stores lines in Arrow (`datasets`, so LLaMA-Factory and TRL) fixes each
 * column's type from the file's first block (10 MiB), and a value that is
 * null or an empty list there (no effort chosen, no version yet) fails every
 * later line that has one. `trainable_from` is on OpenAI lines only.
 */
function metadataOf(rec, index, count, trainableFrom) {
  const summary = runSummary(rec);
  const design = record(rec?.design) ? rec.design : {};
  return JSON.stringify({
    schema: SCHEMA,
    design_id: str(design.id),
    design_title: str(design.title),
    run_id: summary.run_id,
    segment: index,
    segments: count,
    ...(trainableFrom === undefined ? {} : { trainable_from: trainableFrom }),
    requested: summary.requested,
    effective_model: summary.effective_model,
    provider_models: summary.provider_models,
    variant: summary.variant,
    variant_reason: summary.variant_reason,
    family: summary.family,
    family_key: summary.family_key,
    small_window: summary.small_window,
    status: summary.status,
    stop_reason: summary.stop_reason,
    finished: finished(summary),
    started_at: summary.started_at,
    ended_at: summary.ended_at,
    versions: summary.versions,
    truncated: summary.truncated,
  });
}

/**
 * An assistant message with the same keys on every line: `weight` (0 for a
 * turn that is no target, else 1) and, with reasoning, `reasoning_content`
 * ("" when the model wrote none; Qwen templates render both alike). An Arrow
 * loader fixes a message's fields from the file's first block, so a key that
 * first appears later (reasoning after a Flash run) fails the load.
 */
function assistantLine(message, reasoning) {
  const { reasoning_content: thought, weight, ...rest } = message;
  return {
    ...rest,
    ...(reasoning ? { reasoning_content: str(thought) } : {}),
    weight: weight === 0 ? 0 : 1,
  };
}

/**
 * OpenAI chat JSONL: `{messages, tools, metadata}` per segment, the system
 * text first, because each segment is a context the model really saw. Every
 * trainable turn of a line follows its last user message, where Qwen-style
 * templates write reasoning. `metadata.trainable_from` counts the system
 * message. `tools` and `metadata` are JSON strings: an Arrow loader
 * (`datasets`) merges the tools' schemas into one type and fills each tool
 * with the others' parameters as null, so they are parsed only when a line is
 * rendered.
 */
export function toOpenAI(rec, { reasoning = true } = {}) {
  const segments = segmentsOf(rec);
  return segments.map((segment, index) => {
    const system = str(segment.system);
    const messages = system ? [{ role: "system", content: system }] : [];
    for (const message of messagesOf(segment))
      messages.push(
        message.role === "assistant"
          ? assistantLine(message, reasoning)
          : message,
      );
    return {
      messages,
      tools: JSON.stringify(toolsOf(rec, segment)),
      metadata: metadataOf(
        rec,
        index,
        segments.length,
        start(segment) + (system ? 1 : 0),
      ),
    };
  });
}

/** A call as LLaMA-Factory's function_call value holds it: arguments as an object. */
function callOf(call) {
  const fn = record(call?.function) ? call.function : {};
  let args = fn.arguments;
  if (typeof args === "string") {
    try {
      args = JSON.parse(args);
    } catch {
      /* Not JSON: kept as the model wrote it. */
    }
  }
  return { name: str(fn.name), arguments: args ?? {} };
}

const side = (turn) =>
  turn.from === "human" || turn.from === "observation" ? "user" : "model";

/**
 * Add a turn so the conversation keeps LLaMA-Factory's order: human or
 * observation, then gpt or function_call, alternating, starting with human.
 * Two user-side turns in a row are one: a message after a tool result (the
 * images a view_image call loaded, a loop or budget warning the host added)
 * joins that observation, so the call it answered stays a target; a tool
 * result right after a human turn answers no call and is dropped. A call
 * whose result never came (a stopped run) loses its call and keeps its text;
 * two model turns in a row are joined.
 */
function pushTurn(out, turn) {
  const last = out[out.length - 1];
  if (!last) {
    if (turn.from === "human") out.push(turn);
    return;
  }
  if (side(turn) !== side(last)) {
    out.push(turn);
    return;
  }
  if (side(turn) === "user") {
    if (turn.from === "observation" && last.from === "human") return;
    last.value = join(last.value, turn.value);
    return;
  }
  out.pop();
  if (last.from === "gpt") {
    pushTurn(out, {
      ...turn,
      text: join(last.text, turn.text),
      reasoning: join(last.reasoning, turn.reasoning),
    });
    return;
  }
  if (last.text || last.reasoning)
    pushTurn(out, { from: "gpt", text: last.text, reasoning: last.reasoning });
  pushTurn(out, turn);
}

const think = (parts) => {
  const body = join(...parts);
  return body ? `<think>\n${body}\n</think>\n\n` : "";
};

/** The heads of the context a ShareGPT line carries as text. */
export const EARLIER = "Earlier in this conversation:";
export const SINCE = "Since then:";

/**
 * Turns as plain text, for context that must be no training target: the
 * user's and the assistant's text, each call with its arguments, each tool
 * result as the model got it. System messages and reasoning are left out.
 */
export function transcript(messages) {
  const lines = [];
  for (const message of messages) {
    if (message.role === "user") lines.push(`User: ${textOf(message.content)}`);
    else if (message.role === "tool")
      lines.push(
        `Tool result${message.name ? ` (${str(message.name)})` : ""}: ${textOf(message.content)}`,
      );
    else if (message.role === "assistant") {
      const text = textOf(message.content);
      if (text) lines.push(`Assistant: ${text}`);
      for (const call of list(message.tool_calls).filter(record)) {
        const { name, arguments: args } = callOf(call);
        lines.push(
          `Assistant called ${name}: ${typeof args === "string" ? args : JSON.stringify(args)}`,
        );
      }
    }
  }
  return lines.join("\n\n");
}

/**
 * A run's conversations: segments joined while each `continues` the one before
 * (its own part from `context_from` on), so a run whose context only grew is
 * one, its system text the last segment's. The host's durable-context messages
 * are context, not turns: the conversation keeps the last segment's as
 * `durable`. A rewritten context (compaction) starts another.
 */
function conversationsOf(rec, segments) {
  const out = [];
  segments.forEach((segment, index) => {
    const last = out[out.length - 1];
    const hidden = durableAt(segment);
    const own = (begin) =>
      segment.messages.filter(
        (message, k) => k >= begin && record(message) && !hidden.has(k),
      );
    const durable = [...hidden]
      .sort((a, b) => a - b)
      .map((k) => segment.messages[k])
      .filter(record)
      .map((message) => textOf(message.content));
    if (last && segment.continues === true) {
      last.messages.push(...own(contextFrom(segment)));
      last.system = str(segment.system);
      last.durable = durable;
      return;
    }
    const messages = own(0);
    const before = [...hidden].filter((k) => k < start(segment)).length;
    out.push({
      index,
      messages,
      from: Math.min(start(segment) - before, messages.length),
      system: str(segment.system),
      durable,
      tools: toolsOf(rec, segment),
    });
  });
  return out;
}

/**
 * ShareGPT JSONL for LLaMA-Factory (`formatting: sharegpt`; columns
 * `conversations`, `system`, `tools`, and `metadata` as in `toOpenAI`, which
 * LLaMA-Factory leaves alone): one line per run, or one per context when the
 * run's context was rewritten (compaction). Segments that continue one
 * another are one line: a step that only added a message for one request (a
 * warning, or a view_image call's images on a small window), dropped a look's
 * images a newer look evicted, or grew the system text keeps the run's turns
 * structured. Tool results in a row become one observation, with
 * any message the host added after them; parallel calls one function_call
 * holding a list. Reasoning rides as `<think>…</think>` before a turn. A
 * function_call value must be JSON after that block, so the text the model
 * wrote beside a call goes into the block, after its reasoning. The host's
 * durable-context messages (the skills read, the files tool output named)
 * ride in `system` after the system text, as the run's last call had them.
 *
 * LLaMA-Factory trains every gpt and function_call turn, and reads no
 * `weight`, so a line holds only the run's own turns as turns: it starts at
 * the user message before `trainable_from` (the run's prompt). What came
 * before it (earlier runs, a compacted summary) rides in `system` as text
 * after `EARLIER`; after a compaction, turns the previous line already holds
 * follow the prompt in the human turn as text after `SINCE`. So each answer is
 * a target in one line only. An assistant turn the export marks `weight: 0`
 * after `trainable_from` (a call the provider could not parse) is left out
 * with its results, and so is a tool result no call of the turn before asked
 * for.
 */
export function toShareGPT(rec, { reasoning = true } = {}) {
  const segments = segmentsOf(rec);
  const runId = str(rec?.run?.run_id);
  const designId = str(rec?.design?.id);
  const lines = [];
  for (const conversation of conversationsOf(rec, segments)) {
    const { index, messages, from } = conversation;
    let prompt = -1;
    for (let k = from - 1; k >= 0; k--)
      if (messages[k].role === "user") {
        prompt = k;
        break;
      }
    const head = prompt < 0 ? [] : messages.slice(prompt + 1, from);
    const since = head.some((message) => message.role === "assistant");
    const system = [conversation.system, ...conversation.durable];
    for (const message of messages)
      if (message.role === "system") system.push(textOf(message.content));
    const earlier = transcript(
      messages
        .slice(0, Math.max(prompt, 0))
        .filter((message) => message.role !== "system"),
    );
    if (earlier) system.push(`${EARLIER}\n\n${earlier}`);
    const turns = [];
    let rest = messages.slice(Math.max(prompt, 0));
    if (since) {
      pushTurn(turns, {
        from: "human",
        value: join(
          textOf(messages[prompt].content),
          `${SINCE}\n\n${transcript(head.filter((m) => m.role !== "system"))}`,
        ),
      });
      rest = messages.slice(from);
    }
    // The ids of the calls the last assistant turn made: their results are its observation.
    let asked = new Set();
    rest.forEach((message, k) => {
      const own = since || Math.max(prompt, 0) + k >= from;
      if (message.role === "system") return;
      if (message.role === "assistant" && own && message.weight === 0) {
        asked = new Set();
        return;
      }
      if (message.role === "user")
        pushTurn(turns, { from: "human", value: textOf(message.content) });
      else if (message.role === "tool") {
        if (!asked.has(str(message.tool_call_id))) return;
        pushTurn(turns, {
          from: "observation",
          value: textOf(message.content),
        });
      } else if (message.role === "assistant") {
        const made = list(message.tool_calls).filter(record);
        asked = new Set(made.map((call) => str(call.id)));
        const calls = made.map(callOf);
        pushTurn(turns, {
          from: calls.length ? "function_call" : "gpt",
          text: textOf(message.content),
          reasoning: reasoning ? str(message.reasoning_content) : "",
          calls,
        });
      }
    });
    while (turns.length && side(turns[turns.length - 1]) === "user")
      turns.pop();
    if (turns.length < 2) continue;
    lines.push({
      id: `${designId}/${runId}/${index}`,
      conversations: turns.map((turn) =>
        turn.from === "gpt"
          ? { from: "gpt", value: think([turn.reasoning]) + turn.text }
          : turn.from === "function_call"
            ? {
                from: "function_call",
                value:
                  think([turn.reasoning, turn.text]) +
                  JSON.stringify(
                    turn.calls.length === 1 ? turn.calls[0] : turn.calls,
                  ),
              }
            : { from: turn.from, value: turn.value },
      ),
      system: join(...system),
      tools: JSON.stringify(conversation.tools),
      metadata: metadataOf(rec, index, segments.length),
    });
  }
  return lines;
}

// -- Markdown -------------------------------------------------------------------

/** A table cell: one line, pipes escaped. */
const cell = (value) =>
  String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/\s+/g, " ")
    .trim();
/** A heading's text: one line. */
const heading = (value) =>
  String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
/** Inline code for names the record carries (tool names, ids): no backticks inside. */
const code = (value) => `\`${String(value ?? "").replace(/`/g, "")}\``;
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const table = (rows) =>
  `| | |\n|---|---|\n${rows.map(([k, v]) => `| ${cell(k)} | ${cell(v)} |`).join("\n")}\n\n`;

/** The file's first lines. */
export function markdownHead({ designs, runs, exportedAt }) {
  return `# CAD design logs\n\nExported ${exportedAt} · ${count(designs, "design", "designs")} · ${count(runs, "run", "runs")} · detailed logs (${SCHEMA}).\n\n`;
}

/** The runs' different values of one field, in order. */
const distinct = (summaries, key) =>
  [...new Set(summaries.map((s) => s[key]).filter(Boolean))].join(", ");

/** A design's section head: what its exported runs add up to. */
export function markdownDesign(design, summaries) {
  const models = [...new Set(summaries.flatMap((s) => s.provider_models))];
  const versions = summaries.flatMap((s) => s.versions);
  const tokens = summaries.reduce(
    (sum, s) => ({
      input: sum.input + s.tokens.input,
      output: sum.output + s.tokens.output,
    }),
    { input: 0, output: 0 },
  );
  return `## ${heading(design?.title) || "Untitled design"}\n\n${table([
    ["Design", design?.id ?? ""],
    ["Runs", summaries.length],
    ["Answered by", models.join(", ") || "unknown"],
    ["Variant", distinct(summaries, "variant") || "not recorded"],
    ["Family", distinct(summaries, "family") || "none"],
    ["Tokens", `${tokens.input} in · ${tokens.output} out`],
    [
      "Versions",
      versions.length ? versions.map((n) => `v${n}`).join(", ") : "none",
    ],
  ])}`;
}

function markdownMessage(message, reasoning, context) {
  if (message.role === "user")
    return `**User**\n\n${fence(textOf(message.content), "text")}\n`;
  if (message.role === "system")
    return `**System note**\n\n${fence(textOf(message.content), "text")}\n`;
  if (message.role === "tool") {
    const { text, status } = unwrapTool(message.content);
    const label = status && status !== "success" ? ` (${cell(status)})` : "";
    return `**Tool result** ${code(message.name || "tool")}${label}\n\n${fence(text, "text")}\n`;
  }
  if (message.role !== "assistant") return "";
  let out = "**Assistant**";
  // A turn of the run itself at weight 0 holds a call the provider could not parse.
  if (message.weight === 0)
    out += context ? " (earlier context)" : " (not a training target)";
  out += "\n\n";
  const thought = str(message.reasoning_content);
  if (reasoning && thought)
    out += `<details><summary>Reasoning</summary>\n\n${fence(thought, "text")}\n</details>\n\n`;
  const text = textOf(message.content);
  if (text) out += `${fence(text, "markdown")}\n`;
  for (const call of list(message.tool_calls).filter(record)) {
    const { name, arguments: args } = callOf(call);
    const body =
      typeof args === "string" ? args : JSON.stringify(args, null, 2);
    out += `**Tool call** ${code(name)} ${code(call.id ?? "")}\n\n${fence(body, "json")}\n`;
  }
  return out;
}

/**
 * What `after` adds to `before` when that is all that changed, else null: one
 * passage anywhere, or whole paragraphs between `before`'s (in older logs the
 * host's tool-result note before the closing date reminder, and the
 * durable-context contract at the end, added at once). As export.py's `grew`.
 */
export function addedPassages(before, after) {
  if (after.length <= before.length) return null;
  let head = 0;
  while (head < before.length && before[head] === after[head]) head += 1;
  const rest = before.length - head;
  if (after.slice(after.length - rest) === before.slice(head))
    return after.slice(head, after.length - rest).trim();
  const old = before.split("\n\n");
  const added = [];
  let k = 0;
  for (const paragraph of after.split("\n\n")) {
    if (k < old.length && paragraph === old[k]) k += 1;
    else added.push(paragraph);
  }
  return k === old.length ? added.join("\n\n").trim() : null;
}

/** One run: its numbers, then what it did, turn by turn, its prompt first. */
export function markdownRun(rec, { reasoning = true, index = 1 } = {}) {
  const s = runSummary(rec);
  const segments = segmentsOf(rec);
  const tools = toolsOf(rec, segments[0])
    .map((tool) => str(tool?.function?.name) || str(tool?.name))
    .filter(Boolean);
  const asked = [
    s.requested.model_name ?? "default model",
    s.requested.mode,
    s.requested.reasoning_effort && `effort ${s.requested.reasoning_effort}`,
  ]
    .filter(Boolean)
    .join(" · ");
  let out = `### Run ${index}${s.started_at ? ` · ${heading(s.started_at)}` : ""}\n\n${table(
    [
      ["Run", s.run_id],
      ["Asked for", asked],
      ["Configured model", s.effective_model ?? "unknown"],
      ["Answered by", s.provider_models.join(", ") || "unknown"],
      [
        "Variant",
        s.variant
          ? `${s.variant}${s.variant_reason ? ` (${s.variant_reason})` : ""}`
          : "not recorded",
      ],
      [
        "Family",
        `${s.family ?? "none"}${s.family_key ? ` (${s.family_key})` : ""}`,
      ],
      [
        "Status",
        `${s.status ?? "unknown"}${s.stop_reason ? ` (stopped by the host: ${s.stop_reason})` : ""}${s.cut_off ? " (last answer cut off at the output limit)" : ""}`,
      ],
      [
        "Calls",
        `${count(s.calls, "model call", "model calls")} (${count(s.attempts, "attempt", "attempts")}) · ${count(s.tool_calls, "tool call", "tool calls")}`,
      ],
      ["Tokens", `${s.tokens.input} in · ${s.tokens.output} out`],
      ["Time", `${s.model_seconds} s model · ${s.tool_seconds} s tools`],
      [
        "Versions",
        s.versions.length ? s.versions.map((n) => `v${n}`).join(", ") : "none",
      ],
      ["Tools", tools.join(", ")],
    ],
  )}`;
  if (s.truncated)
    out +=
      "> This run's log is incomplete: it reached the detailed log's size limit, or the log was switched off during the run.\n\n";
  let system = null;
  segments.forEach((segment, i) => {
    const messages = messagesOf(segment);
    const hidden = durableAt(segment);
    let from = start(segment);
    if (i === 0) {
      // The run's prompt: the last user message before its own turns, never the host's context.
      for (let k = Math.min(from, messages.length) - 1; k >= 0; k--)
        if (messages[k].role === "user" && !hidden.has(k)) {
          from = k;
          break;
        }
    } else {
      // The previous answer's tool results open this segment, before its own turns.
      from = contextFrom(segment);
      if (segment.continues !== true)
        out += `> The context changed here (compaction or a new reminder); the model went on from ${count(start(segment), "earlier message", "earlier messages")} of context.\n\n`;
    }
    const text = str(segment.system);
    const passage =
      system && segment.continues === true && text !== system
        ? addedPassages(system, text)
        : null;
    if (passage !== null)
      out += `<details><summary>System prompt, added</summary>\n\n${fence(passage, "text")}\n</details>\n\n`;
    else if (text && text !== system)
      out += `<details><summary>System prompt</summary>\n\n${fence(text, "text")}\n</details>\n\n`;
    system = text;
    messages.slice(from).forEach((message, k) => {
      if (hidden.has(from + k)) return;
      out += markdownMessage(message, reasoning, from + k < start(segment));
    });
  });
  // The last answer's results, which no segment holds when the call after it failed or was stopped.
  const ending = endingOf(rec);
  if (ending.length || s.error) {
    const what = /^CancelledError\b/.test(s.error ?? "")
      ? "was stopped"
      : s.error
        ? `failed (${cell(s.error)})`
        : "did not answer";
    out += `> The run's next model call ${what}${ending.length ? "; it had been sent these results:" : "."}\n\n`;
    for (const message of ending)
      out += markdownMessage(message, reasoning, true);
  }
  return out;
}

/** The whole Markdown file for `[{design, records}]`, as Blob parts. */
export function toMarkdown(
  entries,
  { reasoning = true, exportedAt = "" } = {},
) {
  const parts = [
    markdownHead({
      designs: entries.length,
      runs: entries.reduce((n, entry) => n + entry.records.length, 0),
      exportedAt,
    }),
  ];
  for (const { design, records } of entries) {
    parts.push(markdownDesign(design, records.map(runSummary)));
    records.forEach((rec, i) =>
      parts.push(markdownRun(rec, { reasoning, index: i + 1 })),
    );
  }
  return parts;
}

// -- selection and fetching -------------------------------------------------------

/** A design the Library can export: its detailed log holds at least one run. */
export const exportable = (design) =>
  Number.isInteger(design?.runs) && design.runs > 0;

/** The select-all box and the count line: how many are ticked, of how many, and their log size. */
export function selectionState(designs, selected) {
  const candidates = list(designs).filter(exportable);
  const chosen = candidates.filter((design) => selected.has(design.id));
  return {
    exportable: candidates.length,
    count: chosen.length,
    all: candidates.length > 0 && chosen.length === candidates.length,
    some: chosen.length > 0 && chosen.length < candidates.length,
    bytes: chosen.reduce(
      (sum, design) => sum + (Number.isFinite(design.bytes) ? design.bytes : 0),
      0,
    ),
  };
}

/** The models that answered the Library's logged runs, for the export's model filter: each name once, sorted. */
export function answeringModels(designs) {
  const names = new Set();
  for (const design of list(designs).filter(exportable))
    for (const name of list(design.provider_models))
      if (typeof name === "string" && name) names.add(name);
  return [...names].sort((a, b) => a.localeCompare(b));
}

/** The variants and the families of the Library's logged runs, for its filter: each name once, sorted. */
export function toldNames(designs) {
  const names = (key) =>
    [
      ...new Set(
        list(designs)
          .filter(exportable)
          .flatMap((design) => list(design[key]))
          .filter((name) => typeof name === "string" && name),
      ),
    ].sort((a, b) => a.localeCompare(b));
  return { variants: names("variants"), families: names("families") };
}

/**
 * Whether a design has a logged run of `name`, a variant or a model's family
 * (no name is both), or whether one run is; an empty name lets all through.
 */
export const toldAs = (entry, name) =>
  !name ||
  [
    ...list(entry?.variants),
    ...list(entry?.families),
    entry?.variant,
    entry?.family,
  ].includes(name);

/**
 * Whether a run finished on its own with its whole log: it ended in success,
 * the host did not stop it at a cap (`stop_reason`: model length, loop,
 * tokens, safety), its last answer was not cut off at the output limit, and
 * its log was neither capped nor switched off part-way.
 */
export const finished = (summary) =>
  summary.status === "success" &&
  !summary.stop_reason &&
  !summary.cut_off &&
  !summary.truncated;

/** Whether every call of a run was answered by `model`: a fallback's answer or an unknown model fails. */
export const answeredOnlyBy = (providerModels, model) => {
  const names = list(providerModels);
  return names.length > 0 && names.every((name) => name === model);
};

/**
 * Why a run that passed the filters gives no JSONL line: `capped` when the
 * detailed log was full during it (a call was counted but its bodies not
 * stored), else `unanswered`: it holds no answer to train on, as when it was
 * stopped or failed in its first call. The page says which, so a run stopped
 * early does not send the user to clear logs that are not full.
 */
export const noLineReason = (rec) =>
  list(rec?.calls).some((call) => record(call) && call.complete === false)
    ? "capped"
    : "unanswered";

/**
 * Whether a run passes the export's filters: answered only by `model` when
 * one is chosen (the teacher, not a fallback), told as `told` (`toldAs`),
 * `finished` (`finished`), with a version when `versions` is set.
 */
export function keepRun(
  summary,
  { model = "", told = "", finished: whole = false, versions = false } = {},
) {
  if (!toldAs(summary, told)) return false;
  if (model && !answeredOnlyBy(summary.provider_models, model)) return false;
  if (whole && !finished(summary)) return false;
  return !versions || summary.versions.length > 0;
}

/**
 * `fn` over `items`, at most `limit` at a time, results in order. Nothing new
 * starts once `stopped()` is true or a call has failed; the first failure
 * rejects once the calls in flight have finished.
 */
export async function mapLimit(items, limit, fn, stopped = () => false) {
  const results = new Array(items.length);
  let next = 0;
  let failure = null;
  const worker = async () => {
    while (next < items.length && !failure && !stopped()) {
      const index = next++;
      try {
        results[index] = await fn(items[index], index);
      } catch (error) {
        failure ??= { error };
      }
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(Math.max(1, limit), items.length) }, worker),
  );
  if (failure) throw failure.error;
  return results;
}

/** One JSONL line. */
export const jsonLine = (value) => `${JSON.stringify(value)}\n`;
