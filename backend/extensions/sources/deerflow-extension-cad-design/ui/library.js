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
 * and `continues` says the segment goes on with the previous one's
 * conversation (export.py).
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

/** cadkit render's line for a version: `v3: 2/2 bodies rendered in 2.5 s -> ...`. */
const RENDERED = /^v([1-9][0-9]{0,5}): (\d+)\/(\d+) bodies rendered/gm;

/**
 * The versions a run rendered, from its own tool results: each cadkit render
 * line with at least one body rendered. The record is the run's own evidence,
 * whereas a version folder's time changes whenever a later run adds checks or
 * views to it. A segment's last answer has its results in the next segment,
 * before that one's `trainable_from`, so a later segment is read from its
 * `context_from`.
 */
export function runOutcome(rec) {
  const versions = new Set();
  for (const [index, segment] of segmentsOf(rec).entries())
    for (const message of messagesOf(segment).slice(
      index ? contextFrom(segment) : start(segment),
    )) {
      if (message.role !== "tool") continue;
      for (const match of unwrapTool(message.content).text.matchAll(RENDERED))
        if (Number(match[2]) > 0) versions.add(Number(match[1]));
    }
  return { versions: [...versions].sort((a, b) => a - b) };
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
    requested: {
      model_name: str(requested.model_name) || null,
      mode: str(requested.mode) || null,
      reasoning_effort: str(requested.reasoning_effort) || null,
    },
    effective_model: str(run.effective_model) || null,
    provider_models: list(run.provider_models).filter(
      (name) => typeof name === "string",
    ),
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
 * Each line's metadata, with the same keys on every line of a format so a
 * dataset loader infers one schema: `trainable_from` on OpenAI lines only.
 */
function metadataOf(rec, index, count, trainableFrom) {
  const summary = runSummary(rec);
  const design = record(rec?.design) ? rec.design : {};
  return {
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
    status: summary.status,
    started_at: summary.started_at,
    ended_at: summary.ended_at,
    versions: summary.versions,
    truncated: summary.truncated,
  };
}

const withoutReasoning = (message) => {
  if (!("reasoning_content" in message)) return message;
  const { reasoning_content: _dropped, ...rest } = message;
  return rest;
};

/**
 * OpenAI chat JSONL: `{messages, tools, metadata}` per segment, the system
 * text first, because each segment is a context the model really saw. Every
 * trainable turn of a line follows its last user message, where Qwen-style
 * templates write reasoning. `metadata.trainable_from` counts the system
 * message. `tools` is a JSON string: an Arrow loader (`datasets`) merges the
 * tools' schemas into one type and fills each tool with the others' parameters
 * as null, so they are parsed only when a line is rendered.
 */
export function toOpenAI(rec, { reasoning = true } = {}) {
  const segments = segmentsOf(rec);
  return segments.map((segment, index) => {
    const system = str(segment.system);
    const messages = system ? [{ role: "system", content: system }] : [];
    for (const message of messagesOf(segment))
      messages.push(reasoning ? message : withoutReasoning(message));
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
 * one, its system text the last segment's. A rewritten context (compaction)
 * starts another.
 */
function conversationsOf(rec, segments) {
  const out = [];
  segments.forEach((segment, index) => {
    const last = out[out.length - 1];
    const messages = messagesOf(segment);
    if (last && segment.continues === true) {
      last.messages.push(...messages.slice(contextFrom(segment)));
      last.system = str(segment.system);
      return;
    }
    out.push({
      index,
      messages: [...messages],
      from: Math.min(start(segment), messages.length),
      system: str(segment.system),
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
 * view_image call's images, a warning) or grew the system text keeps the
 * run's turns structured. Tool results in a row become one observation, with
 * any message the host added after them; parallel calls one function_call
 * holding a list. Reasoning rides as `<think>…</think>` before a turn. A
 * function_call value must be JSON after that block, so the text the model
 * wrote beside a call goes into the block, after its reasoning.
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
    const system = [conversation.system];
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
 * The passage `after` adds to `before` when that is all that changed (the
 * host's tool-result note, added before the closing date reminder), else null.
 */
function addedPassage(before, after) {
  if (after.length <= before.length) return null;
  let head = 0;
  while (head < before.length && before[head] === after[head]) head += 1;
  const rest = before.length - head;
  if (after.slice(after.length - rest) !== before.slice(head)) return null;
  return after.slice(head, after.length - rest);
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
      ["Status", s.status ?? "unknown"],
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
      "> This run's log is incomplete: it reached the detailed log's size limit.\n\n";
  let system = null;
  segments.forEach((segment, i) => {
    const messages = messagesOf(segment);
    let from = start(segment);
    if (i === 0) {
      for (let k = Math.min(from, messages.length) - 1; k >= 0; k--)
        if (messages[k].role === "user") {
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
        ? addedPassage(system, text)
        : null;
    if (passage !== null)
      out += `<details><summary>System prompt, added</summary>\n\n${fence(passage.trim(), "text")}\n</details>\n\n`;
    else if (text && text !== system)
      out += `<details><summary>System prompt</summary>\n\n${fence(text, "text")}\n</details>\n\n`;
    system = text;
    messages.slice(from).forEach((message, k) => {
      out += markdownMessage(message, reasoning, from + k < start(segment));
    });
  });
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

/** Whether every call of a run was answered by `model`: a fallback's answer or an unknown model fails. */
export const answeredOnlyBy = (providerModels, model) => {
  const names = list(providerModels);
  return names.length > 0 && names.every((name) => name === model);
};

/**
 * Whether a run passes the export's filters: answered only by `model` when
 * one is chosen (the teacher, not a fallback), `finished` (it ended in
 * success and its log is whole), with a version when `versions` is set.
 */
export function keepRun(
  summary,
  { model = "", finished = false, versions = false } = {},
) {
  if (model && !answeredOnlyBy(summary.provider_models, model)) return false;
  if (finished && (summary.status !== "success" || summary.truncated))
    return false;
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
