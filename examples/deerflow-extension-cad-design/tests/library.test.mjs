import assert from "node:assert/strict";
import test from "node:test";

import {
  EARLIER,
  FORMATS,
  SCHEMA,
  SINCE,
  addedPassages,
  answeredOnlyBy,
  answeringModels,
  exportable,
  fence,
  fileName,
  finished,
  jsonLine,
  keepRun,
  mapLimit,
  markdownDesign,
  markdownHead,
  markdownRun,
  noLineReason,
  runOutcome,
  runSummary,
  selectionState,
  slug,
  toOpenAI,
  toShareGPT,
  toldAs,
  toldNames,
  unwrapTool,
} from "../ui/library.js";
import { strings } from "../ui/text.js";

/** The whole Markdown file for `[{design, records}]`, as the page's export puts the parts together. */
function toMarkdown(entries, { reasoning = true, exportedAt = "" } = {}) {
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

const envelope = (content, status = "success") =>
  JSON.stringify({
    deerflow_tool_meta: { status, source: "tool_return" },
    content,
  });
const call = (id, args) => ({
  id,
  type: "function",
  function: { name: "bash", arguments: JSON.stringify(args) },
});
const TOOLS = [
  {
    type: "function",
    function: {
      name: "bash",
      description: "Run a command in the design's container.",
      parameters: {
        type: "object",
        properties: { command: { type: "string" } },
      },
    },
  },
];
const SHORT_TOOLS = [{ type: "function", function: { name: "bash" } }];

/** A run as export.py builds it: an earlier run as context, then this run, then a compaction. */
function traceRecord() {
  return {
    schema: SCHEMA,
    exported_at: "2026-11-30T12:00:00.000Z",
    options: {
      redact: true,
      strip_memory: true,
      strip_detail_note: true,
      images: false,
    },
    design: {
      id: "a".repeat(32),
      title: "Hinge bracket",
      thread_id: "thread-1",
    },
    run: {
      run_id: "run-2",
      started_at: "2026-11-30T10:00:00.000Z",
      ended_at: "2026-11-30T10:01:30.000Z",
      status: "success",
      fidelity: "detailed",
      requested: {
        model_name: "gpt-oss-120b",
        mode: "pro",
        reasoning_effort: "high",
        thinking_enabled: true,
      },
      effective_model: "gpt-oss-120b",
      parameters: { temperature: 0.6 },
      provider_models: ["gpt-oss:120b"],
      calls: 4,
      attempts: 5,
      tool_calls: 3,
      tokens: { input: 1200, output: 300 },
      reasoning_chars: 80,
      model_seconds: 4.5,
      tool_seconds: 2.5,
      truncated: false,
      detail_note: true,
      variant: "compact",
      variant_reason: "local model",
      family: "gpt-oss",
      family_key: "gpt-oss-120b",
      small_window: false,
      family_note: true,
    },
    tools: TOOLS,
    segments: [
      {
        system: "You are DeerFlow.",
        messages: [
          { role: "user", content: "A plate" },
          {
            role: "assistant",
            content: "Done.",
            tool_calls: [call("call-0", { command: "cadkit render" })],
            weight: 0,
          },
          {
            role: "tool",
            tool_call_id: "call-0",
            name: "bash",
            content: envelope("v1: 2/2 bodies rendered in 2.0 s -> v1"),
          },
          { role: "assistant", content: "v1 is ready.", weight: 0 },
          { role: "user", content: "Make the peg taller" },
          {
            role: "assistant",
            content: "Rendering the plate.",
            reasoning_content: "The peg must be 25 mm.",
            tool_calls: [call("call-1", { command: "cadkit render" })],
          },
          {
            role: "tool",
            tool_call_id: "call-1",
            name: "bash",
            content: envelope("v2: 2/2 bodies rendered in 2.5 s -> v2"),
          },
          {
            role: "assistant",
            content: null,
            reasoning_content: "Check both poses.",
            tool_calls: [
              call("call-2", { command: "cadkit check" }),
              call("call-3", { command: "cadkit views" }),
            ],
          },
          {
            role: "tool",
            tool_call_id: "call-2",
            name: "bash",
            content: envelope("v3: 0/2 bodies rendered", "error"),
          },
          {
            role: "tool",
            tool_call_id: "call-3",
            name: "bash",
            content: "views written",
          },
          {
            role: "assistant",
            content: "v2 is ready:\n```scad\ncube(1);\n```",
            reasoning_content: "All checks pass.",
          },
        ],
        trainable_from: 5,
        calls: [1, 2, 3],
      },
      {
        system: "You are DeerFlow, compacted.",
        tools: SHORT_TOOLS,
        messages: [
          { role: "user", content: "Summary of the work so far." },
          { role: "assistant", content: "Continuing.", weight: 0 },
          { role: "user", content: "Go on" },
          { role: "assistant", content: "All done." },
        ],
        trainable_from: 3,
        calls: [4],
      },
    ],
    calls: [],
  };
}

test("the formats name their files and types", () => {
  assert.deepEqual(Object.keys(FORMATS), ["markdown", "openai", "sharegpt"]);
  assert.equal(
    fileName("markdown", [{ title: "Hinge bracket" }]),
    "hinge-bracket-log.md",
  );
  assert.equal(
    fileName(
      "openai",
      [{ title: "a" }, { title: "b" }],
      new Date("2026-11-30T23:00:00Z"),
    ),
    "cad-design-logs-2026-11-30.openai.jsonl",
  );
  assert.equal(
    fileName("sharegpt", [{ title: "x" }, { title: "y" }], new Date("x")),
    "cad-design-logs-export.sharegpt.jsonl",
  );
});

test("a slug keeps letters and digits of any script and nothing else", () => {
  assert.equal(slug("Hinge Bracket v2!"), "hinge-bracket-v2");
  assert.equal(slug("Crème brûlée"), "creme-brulee");
  assert.equal(slug("铰链 支架"), "铰链-支架");
  assert.equal(slug("../../etc/passwd"), "etc-passwd");
  assert.equal(slug("  "), "design");
  assert.equal(slug(null), "design");
  assert.ok(slug("x".repeat(200)).length <= 60);
});

test("a fence is longer than any backtick run inside it", () => {
  assert.equal(fence("plain", "text"), "```text\nplain\n```\n");
  assert.equal(fence("a ```b``` c"), "````\na ```b``` c\n````\n");
  assert.equal(fence("````\n"), "`````\n````\n`````\n");
  assert.equal(fence(""), "```\n```\n");
});

test("a tool result in the harness's envelope is unwrapped, other text is not", () => {
  assert.deepEqual(unwrapTool(envelope("ok", "error")), {
    text: "ok",
    status: "error",
  });
  assert.deepEqual(unwrapTool("{not json"), {
    text: "{not json",
    status: null,
  });
  assert.deepEqual(unwrapTool('{"content":"x"}'), {
    text: '{"content":"x"}',
    status: null,
  });
  assert.deepEqual(
    unwrapTool([{ type: "text", text: "a" }, { type: "image_url" }]),
    { text: "a\n[image]", status: null },
  );
});

test("a run's versions come from its own cadkit render lines with a body rendered", () => {
  // v1 is an earlier run's (context), v3 rendered no body.
  assert.deepEqual(runOutcome(traceRecord()).versions, [2]);
  assert.deepEqual(runOutcome({ segments: [] }).versions, []);
  assert.deepEqual(runOutcome(null).versions, []);
  const summary = runSummary(traceRecord());
  assert.equal(summary.run_id, "run-2");
  assert.deepEqual(summary.requested, {
    model_name: "gpt-oss-120b",
    mode: "pro",
    reasoning_effort: "high",
  });
  assert.deepEqual(summary.versions, [2]);
  assert.deepEqual(summary.tokens, { input: 1200, output: 300 });
});

test("OpenAI JSONL: one line per run, a compacted run one per segment, system first", () => {
  const record = traceRecord();
  const lines = toOpenAI(record);
  assert.equal(lines.length, 2);
  const [first, second] = lines;
  assert.deepEqual(first.messages[0], {
    role: "system",
    content: "You are DeerFlow.",
  });
  // Every assistant message has weight and reasoning_content: an Arrow loader
  // fixes the fields from the file's first block, so none may first appear later.
  assert.deepEqual(
    first.messages.slice(1),
    record.segments[0].messages.map((m) =>
      m.role === "assistant"
        ? {
            ...m,
            reasoning_content: m.reasoning_content ?? "",
            weight: m.weight ?? 1,
          }
        : m,
    ),
  );
  for (const line of lines)
    for (const m of line.messages.filter((m) => m.role === "assistant")) {
      assert.equal(typeof m.reasoning_content, "string");
      assert.ok(m.weight === 0 || m.weight === 1);
    }
  // Tools and metadata are JSON strings, so an Arrow loader cannot merge their
  // schemas or type a column from a null or an empty list.
  assert.equal(typeof first.tools, "string");
  assert.equal(typeof first.metadata, "string");
  assert.deepEqual(JSON.parse(first.tools), TOOLS);
  const meta = JSON.parse(first.metadata);
  assert.equal(meta.trainable_from, 6);
  assert.equal(first.messages[6].content, "Rendering the plate.");
  assert.equal(meta.segment, 0);
  assert.equal(meta.segments, 2);
  assert.deepEqual(meta.versions, [2]);
  assert.equal(meta.schema, SCHEMA);
  // Every line carries the same metadata keys.
  assert.deepEqual(Object.keys(meta), Object.keys(JSON.parse(second.metadata)));
  assert.deepEqual(JSON.parse(second.tools), SHORT_TOOLS);
  assert.equal(JSON.parse(second.metadata).segment, 1);
  // The context's turns keep weight 0, the line's own 1; arguments stay JSON strings.
  assert.equal(first.messages[2].weight, 0);
  assert.equal(first.messages[6].weight, 1);
  assert.equal(
    first.messages[6].tool_calls[0].function.arguments,
    '{"command":"cadkit render"}',
  );
  // Each line is one JSON line that parses back to itself.
  const text = jsonLine(first);
  assert.ok(text.endsWith("\n") && !text.slice(0, -1).includes("\n"));
  assert.deepEqual(JSON.parse(text), first);
});

test("OpenAI JSONL without reasoning drops reasoning_content only", () => {
  const [first] = toOpenAI(traceRecord(), { reasoning: false });
  assert.ok(first.messages.every((m) => !("reasoning_content" in m)));
  assert.equal(first.messages[6].tool_calls.length, 1);
  assert.equal(first.messages[2].weight, 0);
  assert.equal(first.messages[6].weight, 1);
});

test("ShareGPT JSONL alternates human and model turns the way LLaMA-Factory checks them", () => {
  const [line, second] = toShareGPT(traceRecord());
  assert.equal(line.id, `${"a".repeat(32)}/run-2/0`);
  assert.deepEqual(JSON.parse(line.tools), TOOLS);
  const turns = line.conversations;
  assert.deepEqual(
    turns.map((t) => t.from),
    [
      "human",
      "function_call",
      "observation",
      "function_call",
      "observation",
      "gpt",
    ],
  );
  // Odd positions are human or observation, even ones gpt or function_call.
  turns.forEach((turn, i) =>
    assert.ok(
      i % 2 === 0
        ? turn.from === "human" || turn.from === "observation"
        : turn.from === "gpt" || turn.from === "function_call",
      `${i}: ${turn.from}`,
    ),
  );
  assert.equal(turns[0].value, "Make the peg taller");
  // Reasoning, then the text written beside the call, ride in the think block.
  const callTurn = turns[1].value;
  assert.ok(
    callTurn.startsWith(
      "<think>\nThe peg must be 25 mm.\n\nRendering the plate.\n</think>\n\n",
    ),
  );
  assert.deepEqual(JSON.parse(callTurn.split("</think>\n\n")[1]), {
    name: "bash",
    arguments: { command: "cadkit render" },
  });
  // Parallel calls are one list; their results one observation.
  assert.deepEqual(JSON.parse(turns[3].value.split("</think>\n\n")[1]), [
    { name: "bash", arguments: { command: "cadkit check" } },
    { name: "bash", arguments: { command: "cadkit views" } },
  ]);
  assert.ok(turns[4].value.includes("views written"));
  assert.ok(turns[4].value.includes("v3: 0/2 bodies rendered"));
  assert.equal(
    turns[5].value,
    "<think>\nAll checks pass.\n</think>\n\nv2 is ready:\n```scad\ncube(1);\n```",
  );
  assert.deepEqual(JSON.parse(second.tools), SHORT_TOOLS);
  assert.deepEqual(
    second.conversations.map((t) => t.from),
    ["human", "gpt"],
  );
});

test("ShareGPT makes each answer a target once: earlier turns ride in the system text", () => {
  const [line, second] = toShareGPT(traceRecord());
  // The earlier run is context: text after the system prompt, never a turn.
  assert.ok(
    line.system.startsWith(`You are DeerFlow.\n\n${EARLIER}\n\nUser: A plate`),
  );
  assert.ok(
    line.system.includes('Assistant called bash: {"command":"cadkit render"}'),
  );
  assert.ok(line.system.includes("Assistant: v1 is ready."));
  assert.ok(!line.conversations.some((t) => t.value.includes("v1 is ready.")));
  // After compaction, the summary and the turn kept from before are context too.
  assert.equal(
    second.system,
    `You are DeerFlow, compacted.\n\n${EARLIER}\n\nUser: Summary of the work so far.\n\nAssistant: Continuing.`,
  );

  // Three runs of one design: each answer is a target in exactly one line.
  const history = [];
  const targets = {};
  for (let run = 1; run <= 3; run++) {
    const own = [
      { role: "user", content: `prompt ${run}` },
      { role: "assistant", content: `answer ${run}` },
    ];
    const before = history.map((m) =>
      m.role === "assistant" ? { ...m, weight: 0 } : m,
    );
    const rec = {
      ...traceRecord(),
      segments: [
        {
          system: "S",
          messages: [...before, ...own],
          trainable_from: before.length + 1,
        },
      ],
    };
    for (const out of toShareGPT(rec))
      for (const turn of out.conversations)
        if (turn.from === "gpt")
          targets[turn.value] = (targets[turn.value] ?? 0) + 1;
    history.push(...own);
  }
  assert.deepEqual(targets, { "answer 1": 1, "answer 2": 1, "answer 3": 1 });
});

test("ShareGPT puts turns an earlier line holds after the prompt as text, and leaves out a call that could not be parsed", () => {
  const rec = {
    ...traceRecord(),
    segments: [
      {
        system: "S",
        // The context was rewritten mid-run: this run's first turns came before the boundary.
        messages: [
          { role: "user", content: "A plate" },
          {
            role: "assistant",
            content: "Rendering.",
            tool_calls: [call("call-1", { command: "cadkit render" })],
            weight: 0,
          },
          { role: "tool", tool_call_id: "call-1", name: "bash", content: "v1" },
          {
            role: "assistant",
            content: null,
            tool_calls: [
              {
                id: "call-bad",
                type: "function",
                function: { name: "bash", arguments: '{"command": "cad' },
              },
            ],
            weight: 0,
          },
          {
            role: "tool",
            tool_call_id: "call-bad",
            name: "bash",
            content: "Error: invalid arguments",
          },
          {
            role: "assistant",
            content: null,
            tool_calls: [call("call-2", { command: "cadkit check" })],
          },
          { role: "tool", tool_call_id: "call-2", name: "bash", content: "ok" },
          { role: "assistant", content: "v1 passes." },
        ],
        trainable_from: 3,
      },
    ],
  };
  const [line] = toShareGPT(rec);
  assert.equal(line.system, "S");
  assert.deepEqual(
    line.conversations.map((t) => t.from),
    ["human", "function_call", "observation", "gpt"],
  );
  assert.equal(
    line.conversations[0].value,
    `A plate\n\n${SINCE}\n\nAssistant: Rendering.\n\nAssistant called bash: {"command":"cadkit render"}\n\nTool result (bash): v1`,
  );
  assert.deepEqual(JSON.parse(line.conversations[1].value), {
    name: "bash",
    arguments: { command: "cadkit check" },
  });
  assert.ok(!JSON.stringify(line).includes("call-bad"));
  assert.ok(!JSON.stringify(line).includes("invalid arguments"));
  // The Markdown keeps every turn and says which ones are no target.
  const markdown = toMarkdown([{ design: rec.design, records: [rec] }]).join(
    "",
  );
  assert.ok(
    markdown.includes(
      "**Assistant** (earlier context)\n\n```markdown\nRendering.",
    ),
  );
  assert.ok(
    markdown.includes(
      "**Assistant** (not a training target)\n\n**Tool call** `bash` `call-bad`",
    ),
  );
});

test("ShareGPT without reasoning keeps a call's text in the block and drops the rest", () => {
  const [line] = toShareGPT(traceRecord(), { reasoning: false });
  assert.ok(
    line.conversations[1].value.startsWith(
      "<think>\nRendering the plate.\n</think>\n\n{",
    ),
  );
  assert.ok(line.conversations[3].value.startsWith("["));
  assert.equal(
    line.conversations[5].value,
    "v2 is ready:\n```scad\ncube(1);\n```",
  );
});

test("ShareGPT repairs a conversation a stopped run or a queued message left uneven, and keeps every answered call", () => {
  const record = {
    ...traceRecord(),
    segments: [
      {
        system: "S",
        trainable_from: 0,
        messages: [
          { role: "assistant", content: "Orphan" },
          { role: "system", content: "Date: today" },
          { role: "user", content: "One" },
          { role: "user", content: "Two" },
          {
            role: "assistant",
            content: "Trying",
            tool_calls: [call("c1", { command: "x" })],
          },
          { role: "tool", tool_call_id: "c1", name: "bash", content: "r1" },
          // A message after a result joins it; a result no call asked for goes.
          { role: "user", content: "Three" },
          { role: "tool", tool_call_id: "zz", name: "bash", content: "stray" },
          { role: "assistant", content: "A" },
          { role: "assistant", content: "B" },
          { role: "user", content: "Unanswered" },
        ],
      },
      {
        system: "S",
        trainable_from: 0,
        messages: [{ role: "user", content: "x" }],
      },
    ],
  };
  const lines = toShareGPT(record);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].system, "S\n\nDate: today");
  assert.deepEqual(lines[0].conversations, [
    { from: "human", value: "One\n\nTwo" },
    {
      from: "function_call",
      value:
        '<think>\nTrying\n</think>\n\n{"name":"bash","arguments":{"command":"x"}}',
    },
    { from: "observation", value: "r1\n\nThree" },
    { from: "gpt", value: "A\n\nB" },
  ]);
});

const IMAGES =
  "Here are the images you've viewed:\n- **iso.png** (image/png)\n[image]";
const viewCall = (id) => ({
  id,
  type: "function",
  function: {
    name: "view_image",
    arguments: JSON.stringify({ image_path: "v1/views/iso.png" }),
  },
});

/**
 * A run that renders, looks at its render and renders again, as export.py
 * cuts it: call 2's system grew by the host's tool-result note (C, before the
 * closing date reminder D), the images
 * ride call 3's request only, so each call is a segment of its own, and each
 * later segment continues the one before from its `context_from`.
 */
function viewRun({ text = true } = {}) {
  const prompt = { role: "user", content: "A plate" };
  const a1 = {
    role: "assistant",
    content: text ? "I'll render the plate first." : "",
    reasoning_content: "R1: plan the plate.",
    tool_calls: [call("call-1", { command: "cadkit render" })],
  };
  const t1 = {
    role: "tool",
    tool_call_id: "call-1",
    name: "bash",
    content: envelope("v1: 1/1 bodies rendered in 0.1 s -> v1"),
  };
  const a2 = {
    role: "assistant",
    content: text ? "Looking at the views." : "",
    reasoning_content: "R2: look at the iso view.",
    tool_calls: [viewCall("call-2")],
  };
  const t2 = {
    role: "tool",
    tool_call_id: "call-2",
    name: "view_image",
    content: "Viewed 1 image.",
  };
  const shown = { role: "user", content: IMAGES };
  const a3 = {
    role: "assistant",
    content: "",
    reasoning_content: "R3: the hole is off; fix it.",
    tool_calls: [call("call-3", { command: "cadkit render" })],
  };
  const t3 = {
    role: "tool",
    tool_call_id: "call-3",
    name: "bash",
    content: envelope("v2: 1/1 bodies rendered in 0.1 s -> v2"),
  };
  const a4 = {
    role: "assistant",
    content: "v2 is done.",
    reasoning_content: "R4: done.",
  };
  const context = (message) => ({ ...message, weight: 0 });
  return {
    ...traceRecord(),
    tools: TOOLS,
    segments: [
      {
        system: "S\n\nD",
        messages: [prompt, a1],
        trainable_from: 1,
        context_from: null,
        continues: false,
      },
      {
        system: "S\n\nC\n\nD",
        messages: [prompt, context(a1), t1, a2],
        trainable_from: 3,
        context_from: 2,
        continues: true,
      },
      {
        system: "S\n\nC\n\nD",
        messages: [prompt, context(a1), t1, context(a2), t2, shown, a3],
        trainable_from: 6,
        context_from: 4,
        continues: true,
      },
      {
        system: "S\n\nC\n\nD",
        messages: [
          prompt,
          context(a1),
          t1,
          context(a2),
          t2,
          context(a3),
          t3,
          a4,
        ],
        trainable_from: 7,
        context_from: 6,
        continues: true,
      },
    ],
  };
}

test("ShareGPT keeps a view_image call and its result when the host's images follow them, with or without reasoning", () => {
  // A single context: the images message follows the view_image result in the same request.
  const record = {
    ...traceRecord(),
    segments: [
      {
        system: "S",
        trainable_from: 1,
        messages: [
          { role: "user", content: "A plate" },
          {
            role: "assistant",
            content: "",
            reasoning_content: "Render first.",
            tool_calls: [call("call-1", { command: "cadkit render" })],
          },
          { role: "tool", tool_call_id: "call-1", name: "bash", content: "v1" },
          {
            role: "assistant",
            content: "",
            reasoning_content: "Look at it.",
            tool_calls: [viewCall("call-2")],
          },
          {
            role: "tool",
            tool_call_id: "call-2",
            name: "view_image",
            content: "Viewed 1 image.",
          },
          { role: "user", content: IMAGES },
          {
            role: "assistant",
            content: "",
            tool_calls: [call("call-3", { command: "cadkit check" })],
          },
          { role: "tool", tool_call_id: "call-3", name: "bash", content: "ok" },
          { role: "assistant", content: "Done." },
        ],
      },
    ],
  };
  for (const reasoning of [true, false]) {
    const [line] = toShareGPT(record, { reasoning });
    const turns = line.conversations;
    assert.deepEqual(
      turns.map((t) => t.from),
      [
        "human",
        "function_call",
        "observation",
        "function_call",
        "observation",
        "function_call",
        "observation",
        "gpt",
      ],
      `reasoning ${reasoning}`,
    );
    const called = turns
      .filter((t) => t.from === "function_call")
      .map((t) => JSON.parse(t.value.split("</think>\n\n").at(-1)).name);
    assert.deepEqual(called, ["bash", "view_image", "bash"]);
    // The images the host added are part of what the view_image call brought back.
    assert.equal(turns[4].value, `Viewed 1 image.\n\n${IMAGES}`);
    assert.equal(turns[0].value, "A plate");
  }
  // A warning the host adds after a result joins it the same way.
  const warned = {
    ...traceRecord(),
    segments: [
      {
        system: "S",
        trainable_from: 1,
        messages: [
          { role: "user", content: "A bracket" },
          {
            role: "assistant",
            content: "",
            tool_calls: [call("call-1", { command: "cadkit render" })],
          },
          { role: "tool", tool_call_id: "call-1", name: "bash", content: "v1" },
          { role: "user", content: "[LOOP DETECTED] Stop repeating." },
          { role: "assistant", content: "Done." },
        ],
      },
    ],
  };
  const [line] = toShareGPT(warned, { reasoning: false });
  assert.deepEqual(line.conversations, [
    { from: "human", value: "A bracket" },
    {
      from: "function_call",
      value: '{"name":"bash","arguments":{"command":"cadkit render"}}',
    },
    { from: "observation", value: "v1\n\n[LOOP DETECTED] Stop repeating." },
    { from: "gpt", value: "Done." },
  ]);
});

test("ShareGPT makes a run whose context only grew one structured line, each answer a target once", () => {
  for (const options of [{ text: true }, { text: false }]) {
    const record = viewRun(options);
    const lines = toShareGPT(record);
    assert.equal(lines.length, 1);
    const [line] = lines;
    assert.equal(line.id, `${"a".repeat(32)}/run-2/0`);
    // The last segment's system, with the host's note the run worked under.
    assert.equal(line.system, "S\n\nC\n\nD");
    const turns = line.conversations;
    assert.deepEqual(
      turns.map((t) => t.from),
      [
        "human",
        "function_call",
        "observation",
        "function_call",
        "observation",
        "function_call",
        "observation",
        "gpt",
      ],
    );
    assert.equal(turns[0].value, "A plate");
    assert.ok(!turns[0].value.includes(SINCE));
    assert.ok(turns[2].value.includes("v1: 1/1 bodies rendered"));
    assert.equal(turns[4].value, `Viewed 1 image.\n\n${IMAGES}`);
    assert.ok(turns[6].value.includes("v2: 1/1 bodies rendered"));
    const thoughts = turns
      .filter((t) => t.from !== "human" && t.from !== "observation")
      .map((t) => t.value.match(/^<think>\nR(\d)/)?.[1]);
    assert.deepEqual(thoughts, ["1", "2", "3", "4"]);
    assert.equal(turns[7].value, "<think>\nR4: done.\n</think>\n\nv2 is done.");
  }
  // OpenAI keeps a line per segment: every trainable turn follows the line's last user message.
  for (const line of toOpenAI(viewRun())) {
    const lastUser = line.messages.findLastIndex((m) => m.role === "user");
    const trained = line.messages
      .map((m, i) => (m.role === "assistant" && m.weight === 1 ? i : -1))
      .filter((i) => i >= 0);
    assert.ok(trained.length > 0);
    const from = JSON.parse(line.metadata).trainable_from;
    assert.ok(trained.every((i) => i > lastUser && i >= from));
  }
});

test("a later segment's outcome and Markdown start at the previous answer's results", () => {
  const record = viewRun();
  // v1 was rendered by call 1, whose result only the next segment holds.
  assert.deepEqual(runOutcome(record).versions, [1, 2]);
  assert.deepEqual(runSummary(record).versions, [1, 2]);
  const markdown = toMarkdown([
    { design: record.design, records: [record] },
  ]).join("");
  assert.ok(markdown.includes("| Versions | v1, v2 |"));
  for (const result of ["v1: 1/1 bodies rendered", "v2: 1/1 bodies rendered"])
    assert.equal(markdown.split(result).length - 1, 1, result);
  // Each answer once; the images the host added are shown where the model had them.
  assert.equal(markdown.split("R2: look at the iso view.").length - 1, 1);
  assert.ok(markdown.includes(`**User**\n\n\`\`\`text\n${IMAGES}`));
  // A context that only grew is no change of context; the grown system text shows its addition.
  assert.ok(!markdown.includes("The context changed here"));
  assert.ok(
    markdown.includes(
      "<details><summary>System prompt, added</summary>\n\n```text\nC\n```",
    ),
  );
});

/** The host's durable-context message: a hidden user message built from the run's state. */
const durable = (...versions) => ({
  role: "user",
  content: `<durable_context_data>\nActive skills: cad-modeling${versions.map((n) => `\n- artifact: v${n}`).join("")}\n</durable_context_data>`,
});

/**
 * A design run logged before the host kept that message after the turn that
 * added it, as export.py cuts it: the brief's first step reads the skill, so
 * from call 2 on the durable-context message heads every request
 * (`durable_context`), and the system text gains the tool-result note (C) and
 * the host's authority contract (A) at once; here the render adds a
 * handle to that message, as the host did before it listed only handles out of
 * view (roadmap item 79, B1), and a delegation or a used handle still can.
 * Every later segment continues the one before.
 */
function durableRun() {
  const prompt = { role: "user", content: "A plate" };
  const a1 = {
    role: "assistant",
    content: "Reading the skill first.",
    reasoning_content: "R1: read the skill.",
    tool_calls: [
      {
        id: "call-1",
        type: "function",
        function: {
          name: "read_file",
          arguments: JSON.stringify({ path: "SKILL.md" }),
        },
      },
    ],
  };
  const t1 = {
    role: "tool",
    tool_call_id: "call-1",
    name: "read_file",
    content: "# CAD modeling",
  };
  const a2 = {
    role: "assistant",
    content: "",
    reasoning_content: "R2: render.",
    tool_calls: [call("call-2", { command: "cadkit render" })],
  };
  const t2 = {
    role: "tool",
    tool_call_id: "call-2",
    name: "bash",
    content: envelope("v1: 1/1 bodies rendered in 0.1 s -> v1"),
  };
  const a3 = {
    role: "assistant",
    content: "v1 is done.",
    reasoning_content: "R3: done.",
  };
  const context = (message) => ({ ...message, weight: 0 });
  return {
    ...traceRecord(),
    tools: TOOLS,
    segments: [
      {
        system: "S\n\nD",
        messages: [prompt, a1],
        trainable_from: 1,
        context_from: null,
        continues: false,
        durable_context: [],
      },
      {
        system: "S\n\nC\n\nD\n\nA",
        messages: [durable(), prompt, context(a1), t1, a2],
        trainable_from: 4,
        context_from: 3,
        continues: true,
        durable_context: [0],
      },
      {
        system: "S\n\nC\n\nD\n\nA",
        messages: [durable(1), prompt, context(a1), t1, context(a2), t2, a3],
        trainable_from: 6,
        context_from: 5,
        continues: true,
        durable_context: [0],
      },
    ],
  };
}

test("the host's durable context is no turn: a run that read the skill and rendered is one structured ShareGPT line", () => {
  const record = durableRun();
  const lines = toShareGPT(record);
  assert.equal(lines.length, 1);
  const [line] = lines;
  assert.deepEqual(
    line.conversations.map((t) => t.from),
    [
      "human",
      "function_call",
      "observation",
      "function_call",
      "observation",
      "gpt",
    ],
  );
  assert.equal(line.conversations[0].value, "A plate");
  // The context rides in the system text, as the run's last call had it.
  assert.equal(line.system, `S\n\nC\n\nD\n\nA\n\n${durable(1).content}`);
  assert.ok(
    !line.conversations.some((t) => t.value.includes("durable_context_data")),
  );
  // OpenAI keeps it where the model had it, before the prompt, a line per context.
  const openai = toOpenAI(record);
  assert.deepEqual(
    openai.map((l) => l.messages[1].content),
    ["A plate", durable().content, durable(1).content],
  );
  for (const l of openai) {
    const lastUser = l.messages.findLastIndex((m) => m.role === "user");
    assert.equal(l.messages[lastUser].content, "A plate");
  }
  // Markdown: no change of context, the two added passages, no host message.
  const markdown = markdownRun(record);
  assert.ok(!markdown.includes("The context changed here"));
  assert.ok(!markdown.includes("durable_context_data"));
  assert.ok(
    markdown.includes(
      "<details><summary>System prompt, added</summary>\n\n```text\nC\n\nA\n```",
    ),
  );
  assert.ok(markdown.includes("**User**\n\n```text\nA plate\n```"));
  assert.deepEqual(runOutcome(record).versions, [1]);
});

test("a later run's first line keeps the host's context in the system text, not in its earlier transcript", () => {
  const earlier = durableRun().segments[2].messages.map((m) =>
    m.role === "assistant" ? { ...m, weight: 0 } : m,
  );
  const record = {
    ...durableRun(),
    segments: [
      {
        system: "S\n\nC\n\nD\n\nA",
        messages: [
          ...earlier,
          { role: "user", content: "Thicker" },
          { role: "assistant", content: "v2 is thicker." },
        ],
        trainable_from: earlier.length + 1,
        context_from: null,
        continues: false,
        durable_context: [0],
      },
    ],
  };
  const [line] = toShareGPT(record);
  assert.deepEqual(line.conversations, [
    { from: "human", value: "Thicker" },
    { from: "gpt", value: "v2 is thicker." },
  ]);
  const [head, tail] = line.system.split(EARLIER);
  assert.ok(head.includes(durable(1).content));
  assert.ok(
    tail.includes("User: A plate") && !tail.includes("durable_context_data"),
  );
  const markdown = markdownRun(record);
  assert.ok(markdown.includes("**User**\n\n```text\nThicker\n```"));
  assert.ok(!markdown.includes("durable_context_data"));
});

test("a system text that gained the host's passages shows what was added", () => {
  assert.equal(addedPassages("S\n\nD", "S\n\nC\n\nD"), "C");
  assert.equal(addedPassages("S\n\nD", "S\n\nC\n\nD\n\nA"), "C\n\nA");
  assert.equal(addedPassages("S\n\nD", "S\n\nC\n\nD2"), null);
  assert.equal(addedPassages("S\n\nD", "S\n\nD"), null);
});

/**
 * Arrow's view of a JSONL file whose first block is its first line: each
 * value's path and type. `datasets` (LLaMA-Factory, TRL) fixes every column
 * from the first 10 MiB, about 190 lines of a real export, and then refuses a
 * field the block never had, or a value whose column it typed null.
 */
function arrowTypes(value, path = "$", out = new Map()) {
  const type =
    value === null
      ? "null"
      : Array.isArray(value)
        ? "list"
        : typeof value === "object"
          ? "struct"
          : typeof value;
  if (!out.has(path)) out.set(path, new Set());
  out.get(path).add(type);
  if (Array.isArray(value))
    for (const item of value) arrowTypes(item, `${path}[]`, out);
  else if (type === "struct")
    for (const [key, item] of Object.entries(value))
      arrowTypes(item, `${path}.${key}`, out);
  return out;
}

function loadsAfterFirstBlock(lines) {
  const block = arrowTypes(lines[0]);
  const problems = [];
  for (const line of lines.slice(1))
    for (const [path, types] of arrowTypes(line))
      for (const type of types)
        if (type !== "null" && !block.get(path)?.has(type))
          problems.push(`${path}: ${type}`);
  return problems;
}

test("every line has the types of the first: a loader that types columns from the first block loads the whole file", () => {
  // A Flash run first: no reasoning, no effort chosen, no version, an unknown model.
  const flash = traceRecord();
  flash.run.requested = { model_name: "gpt-oss-120b", mode: "flash" };
  flash.run.effective_model = null;
  flash.run.status = null;
  for (const segment of flash.segments)
    segment.messages = segment.messages.map((m) => {
      const { reasoning_content: _dropped, ...rest } = m;
      return m.role === "tool" ? { ...rest, content: "no render" } : rest;
    });
  for (const convert of [toOpenAI, toShareGPT]) {
    const lines = [flash, traceRecord(), durableRun()].flatMap((rec) =>
      convert(rec).map((line) => JSON.parse(jsonLine(line))),
    );
    assert.deepEqual(loadsAfterFirstBlock(lines), [], convert.name);
  }
});

const RENDERED_V3 = envelope("v3: 1/1 bodies rendered in 0.1 s -> v3");

test("a run whose next call failed or was stopped keeps the version its last render made", () => {
  const record = durableRun();
  record.segments = record.segments.slice(0, 2);
  record.run.status = "error";
  record.ending = {
    messages: [
      {
        role: "tool",
        tool_call_id: "call-2",
        name: "bash",
        content: RENDERED_V3,
      },
    ],
    error: "RuntimeError: provider down",
  };
  assert.deepEqual(runOutcome(record).versions, [3]);
  assert.equal(runSummary(record).error, "RuntimeError: provider down");
  const markdown = markdownRun(record);
  assert.ok(markdown.includes("| Versions | v3 |"));
  assert.ok(
    markdown.includes(
      "> The run's next model call failed (RuntimeError: provider down); it had been sent these results:",
    ),
  );
  assert.ok(markdown.includes("v3: 1/1 bodies rendered"));
  // Context only: no line trains on it.
  for (const line of [...toOpenAI(record), ...toShareGPT(record)])
    assert.ok(!JSON.stringify(line).includes("v3: 1/1"));
  record.ending.error = "CancelledError";
  assert.ok(
    markdownRun(record).includes(
      "> The run's next model call was stopped; it had been sent these results:",
    ),
  );
});

test("a matching run that gives no JSONL line says why: a full log, or no answer to train on", () => {
  // Stopped in its first call (a slow first prefill): recorded, whole, and with nothing to train on.
  const stopped = {
    schema: SCHEMA,
    design: { id: "d".repeat(32), title: "Bracket" },
    run: {
      run_id: "run-1",
      status: "interrupted",
      provider_models: [],
      truncated: false,
    },
    tools: TOOLS,
    segments: [],
    ending: { messages: [], error: "CancelledError" },
    calls: [{ seq: 1, attempt: 0, ok: false, complete: true }],
  };
  assert.equal(keepRun(runSummary(stopped)), true);
  assert.deepEqual([toOpenAI(stopped), toShareGPT(stopped)], [[], []]);
  assert.equal(noLineReason(stopped), "unanswered");
  // Logged while the log was full: its calls are counted, their bodies not stored.
  const capped = {
    ...stopped,
    run: { ...stopped.run, status: "success", truncated: true },
    calls: [{ seq: 1, attempt: 0, ok: true, complete: false }],
  };
  assert.equal(noLineReason(capped), "capped");
  // Switched off part-way: not whole, but its log was not full.
  const cut = { ...stopped, run: { ...stopped.run, truncated: true } };
  assert.equal(noLineReason(cut), "unanswered");

  const text = strings("en");
  assert.equal(
    text.exportUnstored(0, 1),
    "Nothing was exported: the 1 matching run has no model answer to train on. Markdown still lists it.",
  );
  assert.equal(
    text.exportUnstored(1),
    "Nothing was exported: the 1 matching run has no call stored in full, because the detailed log was full. Markdown still lists it.",
  );
  assert.equal(
    text.exportUnstored(2, 1),
    "Nothing was exported: 2 matching runs have no call stored in full, because the detailed log was full; 1 matching run has no model answer to train on. Markdown still lists them.",
  );
  assert.equal(
    text.exported("bracket-log.openai.jsonl", 3, 0, 2),
    "Download started: bracket-log.openai.jsonl (3 runs). 2 matching runs have no model answer to train on and add no line.",
  );
  const zh = strings("zh-CN");
  assert.ok(zh.exportUnstored(0, 1).includes("没有可用于训练的模型回答"));
  assert.ok(!zh.exportUnstored(0, 1).includes("日志已满"));
});

test("ShareGPT lines carry the run's metadata, and the export's filters pick the teacher's finished runs", () => {
  const [line] = toShareGPT(traceRecord());
  assert.deepEqual(Object.keys(line), [
    "id",
    "conversations",
    "system",
    "tools",
    "metadata",
  ]);
  const meta = JSON.parse(line.metadata);
  assert.deepEqual(meta.provider_models, ["gpt-oss:120b"]);
  assert.equal(meta.status, "success");
  assert.equal(meta.stop_reason, null);
  assert.equal(meta.finished, true);
  assert.equal(meta.truncated, false);
  assert.equal(meta.run_id, "run-2");
  assert.ok(!("trainable_from" in meta));

  const summary = runSummary(traceRecord());
  assert.equal(keepRun(summary), true);
  assert.equal(keepRun(summary, { model: "gpt-oss:120b" }), true);
  assert.equal(keepRun(summary, { model: "qwen3.5:9b" }), false);
  // A fallback answered one call: the run is not the teacher's alone.
  const mixed = { ...summary, provider_models: ["gpt-oss:120b", "qwen3.5:9b"] };
  assert.equal(keepRun(mixed, { model: "gpt-oss:120b" }), false);
  assert.equal(answeredOnlyBy([], "gpt-oss:120b"), false);
  assert.equal(
    keepRun({ ...summary, status: "interrupted" }, { finished: true }),
    false,
  );
  assert.equal(
    keepRun({ ...summary, truncated: true }, { finished: true }),
    false,
  );
  assert.equal(keepRun(summary, { finished: true }), true);
  // The host ends a run it capped as success with a reason; such a run is not finished.
  for (const reason of ["model_length_capped", "loop_capped", "token_capped"]) {
    const capped = traceRecord();
    capped.run.stop_reason = reason;
    const s = runSummary(capped);
    assert.equal(s.stop_reason, reason);
    assert.equal(finished(s), false);
    assert.equal(keepRun(s, { finished: true }), false);
    assert.equal(keepRun(s), true, "kept without the filter");
    const [capLine] = toShareGPT(capped);
    assert.deepEqual(
      [
        JSON.parse(capLine.metadata).stop_reason,
        JSON.parse(capLine.metadata).finished,
      ],
      [reason, false],
    );
  }
  // An answer the provider cut off at its output limit is no finished run either.
  const cut = traceRecord();
  cut.calls = [
    { seq: 1, attempt: 0, ok: true, finish_reason: "tool_calls" },
    { seq: 2, attempt: 0, ok: true, finish_reason: "length" },
    { seq: 3, attempt: 0, ok: false, finish_reason: null },
  ];
  assert.equal(runSummary(cut).cut_off, true);
  assert.equal(keepRun(runSummary(cut), { finished: true }), false);
  cut.calls[1].finish_reason = "stop";
  assert.equal(keepRun(runSummary(cut), { finished: true }), true);
  assert.equal(
    keepRun({ ...summary, versions: [] }, { versions: true }),
    false,
  );
  assert.deepEqual(
    answeringModels([
      { runs: 2, provider_models: ["qwen3.5:9b", "gpt-oss:120b"] },
      { runs: 1, provider_models: ["gpt-oss:120b", 3] },
      { runs: 0, provider_models: ["never-logged"] },
    ]),
    ["gpt-oss:120b", "qwen3.5:9b"],
  );
});

test("every format says what a run was told by its model, and the Library filters by it", () => {
  const told = {
    variant: "compact",
    variant_reason: "local model",
    family: "gpt-oss",
    family_key: "gpt-oss-120b",
    small_window: false,
  };
  for (const convert of [toOpenAI, toShareGPT])
    for (const line of convert(traceRecord())) {
      const meta = JSON.parse(line.metadata);
      for (const [key, value] of Object.entries(told))
        assert.equal(meta[key], value, `${convert.name} ${key}`);
    }
  const run = markdownRun(traceRecord());
  assert.ok(run.includes("| Variant | compact (local model) |"));
  assert.ok(run.includes("| Family | gpt-oss (gpt-oss-120b) |"));
  // A run logged before the variants, and one of a model of no family.
  const old = traceRecord();
  for (const key of Object.keys(told)) delete old.run[key];
  assert.ok(markdownRun(old).includes("| Variant | not recorded |"));
  assert.ok(markdownRun(old).includes("| Family | none |"));
  const [oldLine] = toOpenAI(old);
  assert.equal(JSON.parse(oldLine.metadata).variant, null);
  const file = toMarkdown([
    { design: old.design, records: [traceRecord(), old] },
  ]).join("");
  assert.ok(file.includes("| Variant | compact |\n| Family | gpt-oss |"));

  const designs = [
    { runs: 2, variants: ["standard", "compact"], families: ["gpt-oss"] },
    { runs: 1, variants: ["standard"], families: ["claude-opus", 3] },
    { runs: 1, variants: [], families: [] },
    { runs: 0, variants: ["no-tools"], families: ["gemma"] },
  ];
  assert.deepEqual(toldNames(designs), {
    variants: ["compact", "standard"],
    families: ["claude-opus", "gpt-oss"],
  });
  const kept = (name) => designs.map((design) => toldAs(design, name));
  assert.deepEqual(kept("compact"), [true, false, false, false]);
  assert.deepEqual(kept("claude-opus"), [false, true, false, false]);
  assert.deepEqual(kept(""), [true, true, true, true]);
  // One design holds runs of both variants: the export takes the chosen one's.
  const summary = runSummary(traceRecord());
  for (const name of ["", "compact", "gpt-oss"])
    assert.equal(keepRun(summary, { told: name }), true, name);
  for (const name of ["standard", "qwen"])
    assert.equal(keepRun(summary, { told: name }), false, name);
  assert.equal(keepRun(runSummary(old), { told: "compact" }), false);

  for (const locale of ["en-US", "zh-CN"]) {
    const { logStats } = strings(locale);
    const line = logStats(1, "4 kB", "gpt-oss:120b", "compact", "gpt-oss");
    assert.ok(line.includes("compact") && line.endsWith("gpt-oss"), locale);
    assert.equal(logStats(1, "4 kB").split(" · ").length, 2, locale);
  }
});

test("Markdown: one file with a section per design and per run, prompt first, content fenced", () => {
  const record = traceRecord();
  const text = toMarkdown([{ design: record.design, records: [record] }], {
    exportedAt: "2026-11-30T12:00:00Z",
  }).join("");
  assert.ok(
    text.startsWith(
      "# CAD design logs\n\nExported 2026-11-30T12:00:00Z · 1 design · 1 run",
    ),
  );
  assert.ok(text.includes("## Hinge bracket\n"));
  assert.ok(text.includes("| Versions | v2 |"));
  assert.ok(text.includes("### Run 1 · 2026-11-30T10:00:00.000Z"));
  assert.ok(text.includes("| Asked for | gpt-oss-120b · pro · effort high |"));
  // The run starts at its own prompt; the earlier run is not repeated here.
  assert.ok(text.includes("**User**\n\n```text\nMake the peg taller\n```"));
  assert.ok(!text.includes("A plate"));
  assert.ok(text.includes("<details><summary>Reasoning</summary>"));
  assert.ok(text.includes("The peg must be 25 mm."));
  // The envelope is unwrapped; an error status is named.
  assert.ok(text.includes("v2: 2/2 bodies rendered"));
  assert.ok(!text.includes("deerflow_tool_meta"));
  assert.ok(text.includes("**Tool result** `bash` (error)"));
  // Text holding a fence gets a longer one.
  assert.ok(text.includes("````markdown\nv2 is ready:\n```scad"));
  // The compaction is said, and the new system prompt shown.
  assert.ok(text.includes("> The context changed here"));
  assert.ok(text.includes("You are DeerFlow, compacted."));
  assert.ok(text.includes("All done."));
  const plain = toMarkdown([{ design: record.design, records: [record] }], {
    reasoning: false,
  }).join("");
  assert.ok(!plain.includes("Reasoning"));
  assert.ok(!plain.includes("The peg must be 25 mm."));
});

test("Markdown keeps table cells on one line and their pipes escaped", () => {
  const record = traceRecord();
  record.run.requested.model_name = "a|b\nc";
  const text = toMarkdown([{ design: record.design, records: [record] }]).join(
    "",
  );
  assert.ok(text.includes("| Asked for | a\\|b c · pro · effort high |"));
});

test("select all counts only designs whose detailed log holds runs", () => {
  const designs = [
    { id: "a", runs: 2, bytes: 100 },
    { id: "b", runs: 0, bytes: 0, detailed: true },
    { id: "c", runs: 1, bytes: 50 },
    { id: "d" },
  ];
  assert.deepEqual(designs.map(exportable), [true, false, true, false]);
  assert.deepEqual(selectionState(designs, new Set()), {
    exportable: 2,
    count: 0,
    all: false,
    some: false,
    bytes: 0,
  });
  assert.deepEqual(selectionState(designs, new Set(["a", "b"])), {
    exportable: 2,
    count: 1,
    all: false,
    some: true,
    bytes: 100,
  });
  assert.deepEqual(selectionState(designs, new Set(["a", "c"])), {
    exportable: 2,
    count: 2,
    all: true,
    some: false,
    bytes: 150,
  });
  assert.equal(selectionState([], new Set()).all, false);
});

test("mapLimit keeps at most `limit` calls in flight and the results in order", async () => {
  let active = 0;
  let peak = 0;
  const results = await mapLimit([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
    active += 1;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, 8 - n));
    active -= 1;
    return n * 10;
  });
  assert.deepEqual(results, [10, 20, 30, 40, 50, 60, 70]);
  assert.equal(peak, 3);
  assert.deepEqual(await mapLimit([], 3, async () => 1), []);
});

test("mapLimit starts nothing new once stopped or after a failure", async () => {
  const started = [];
  let stop = false;
  await mapLimit(
    [1, 2, 3, 4, 5],
    2,
    async (n) => {
      started.push(n);
      if (n === 2) stop = true;
    },
    () => stop,
  );
  assert.deepEqual(started, [1, 2]);

  const seen = [];
  await assert.rejects(
    mapLimit([1, 2, 3, 4, 5], 1, async (n) => {
      seen.push(n);
      if (n === 2) throw new Error("boom");
    }),
    /boom/,
  );
  assert.deepEqual(seen, [1, 2]);
});
