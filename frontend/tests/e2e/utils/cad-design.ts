import { readFile } from "node:fs/promises";
import path from "node:path";

import type { Page, Route } from "@playwright/test";

export const cadDesignPackage = path.resolve(
  "../examples/deerflow-extension-cad-design/deerflow_extension_cad_design",
);
const cadFixtures = path.resolve("tests/e2e/fixtures/cad-preview");

/** The actions the package registers (actions.py ACTIONS). */
const ACTIONS = [
  "list_designs",
  "create_design",
  "get_design",
  "rename_design",
  "set_steps",
  "delete_design",
  "restore_design",
  "purge_design",
  "prompt",
  "messages",
  "run_status",
  "cancel",
  "set_detailed",
  "library",
  "trace_runs",
  "export_run",
  "clear_trace",
];

export const FOLDER = "/mnt/user-data/outputs/design";
/** The cadkit render command for a design folder, as the brief gives it. */
const renderCommand = (folder: string) =>
  `python3 /mnt/skills/public/cad-modeling/scripts/cadkit.py render /mnt/user-data/workspace/design/model.scad --design ${folder} --print-layout`;
export const RENDER_COMMAND = renderCommand(FOLDER);
/** A folder the Designs page does not show: SKILL.md's `<design>` read as cadkit's `stand` example. */
export const STAND = "/mnt/user-data/outputs/stand";
/** What the mocked model says when it answers without rendering. */
export const TEXT_ANSWER = "Which bolt size should the holes take?";
/** What the mocked model asks through ask_clarification, and the middleware's text for it. */
export const ASKED = {
  question: "Which bolt size should the holes take?",
  clarification_type: "approach_choice",
  options: ["M3", "M4"],
};
export const ASKED_TEXT = `\u{1F500} ${ASKED.question}\n\n  1. M3\n  2. M4`;
export const SCAD = `BODIES = ["plate", "peg"];
part = "plate";
if (part == "plate") cube([60, 40, 6], center = true);
if (part == "peg") translate([0, 0, 3]) cube([10, 10, 20]);
`;

/** The same two bodies as a CadQuery design's model.py (cadquery.md's contract). */
export const CQ = `import cadquery as cq
part = "plate"
BODIES = ["plate", "peg"]
def build(name):
    if name == "plate":
        return cq.Workplane().box(60, 40, 6)
    return cq.Workplane().box(10, 10, 20).translate((0, 0, 13))
`;

/** A SolidCraft design's model.json, whose features are these names. */
export const solidcraft = (...features: string[]) =>
  JSON.stringify({ format: "solidcraft/99", name: "design", features });

/** A design's language (store.py LANGUAGES): picked on New design, fixed for its life. */
const LANGUAGES = ["openscad", "cadquery", "solidcraft"] as const;
export type Language = (typeof LANGUAGES)[number];

/** A 1x1 PNG: the stand-in for cadkit's shaded and section views. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

/** A closed binary STL box from `min` to `max`, in millimetres. */
export function boxStl(min: number[], max: number[]) {
  const [x0, y0, z0] = min as [number, number, number];
  const [x1, y1, z1] = max as [number, number, number];
  const p = (x: number, y: number, z: number) => [x, y, z];
  const quads = [
    [p(x0, y0, z0), p(x0, y1, z0), p(x1, y1, z0), p(x1, y0, z0)],
    [p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1)],
    [p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1)],
    [p(x0, y1, z0), p(x0, y1, z1), p(x1, y1, z1), p(x1, y1, z0)],
    [p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), p(x0, y1, z0)],
    [p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), p(x1, y0, z1)],
  ];
  const triangles = quads.flatMap(([a, b, c, d]) => [
    [a, b, c],
    [a, c, d],
  ]);
  const bytes = Buffer.alloc(84 + 50 * triangles.length);
  bytes.writeUInt32LE(triangles.length, 80);
  triangles.forEach((corners, index) =>
    corners.flat().forEach((value, k) => {
      bytes.writeFloatLE(value!, 84 + 50 * index + 12 + 4 * k);
    }),
  );
  return bytes;
}

/** report.json as cadkit.py render writes it for the plate and the peg. */
function report(version: number, seconds = 2.5) {
  return {
    version: `v${version}`,
    model: "/mnt/user-data/workspace/design/model.scad",
    defines: [],
    bodies: {
      plate: {
        file: "plate.stl",
        size_mm: [60, 40, 6],
        min_mm: [-30, -20, -3],
        max_mm: [30, 20, 3],
        triangles: 340,
        watertight: true,
        shells: 1,
        area_mm2: 6100.5,
        volume_mm3: 14249.2,
        solid_mass_g_pla: 17.7,
      },
      peg: {
        file: "peg.stl",
        size_mm: [10, 10, 20 + version],
        min_mm: [0, 0, 3],
        max_mm: [10, 10, 23 + version],
        triangles: 12,
        watertight: true,
        shells: 1,
        area_mm2: 1000,
        volume_mm3: 2000,
        solid_mass_g_pla: 2.5,
      },
    },
    warnings: ["peg: WARNING: Ignoring unknown variable 'wal'"],
    echo: [],
    seconds,
    assembled: { clashes: [], gaps: [] },
  };
}

type Tree = Map<string, { body: Buffer; modified: string }>;

export type Design = {
  id: string;
  title: string;
  thread_id: string;
  run_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  language: Language;
  /** The step limit its owner chose; null for the default. */
  steps: number | null;
  /** The mock's own: what get_design returns as `choice`, `detailed` and `log_full`. */
  choice?: Choice | null;
  detailed?: boolean;
  /** Its log reached the size limit: calls are counted but not stored. */
  logFull?: boolean;
  /** What get_design returns as `last_run`: the last prompted run and when it started. */
  lastRun?: { id: string; started_at: string } | null;
};

export type ActionCall = { action: string; payload: Record<string, unknown> };

/** A design's remembered model, mode and effort (actions.py CHOICE_KEYS). */
export type Choice = {
  model_name?: string;
  mode?: string;
  reasoning_effort?: string;
  subagent_model_name?: string;
};

/** One row of the `messages` action: a feed row as actions.py simplifies it. */
export type Row = {
  id: string;
  seq: number;
  run_id: string;
  role: "user" | "assistant" | "tool";
  text: string;
  truncated: boolean;
  tool_calls: { id: string; name: string; summary: string }[];
  tool_name?: string;
  tool_call_id?: string;
  model?: string;
  /** A user message's attached images, by stored name. */
  files?: string[];
  /** The spot of the part a user message marked. */
  pick?: { body: string; point: number[] };
};

/** A logged run as trace_runs lists it, and the record export_run returns. */
export type LoggedRun = { run_id: string; record: Record<string, unknown> };

const CHOICE_KEYS = [
  "model_name",
  "mode",
  "reasoning_effort",
  "subagent_model_name",
] as const;

/** What actions.py design_choice keeps of a run context. */
function choiceOf(context: unknown): Choice | null {
  if (!context || typeof context !== "object") return null;
  const value = context as Record<string, unknown>;
  const choice: Record<string, string> = {};
  for (const key of CHOICE_KEYS)
    if (typeof value[key] === "string") choice[key] = value[key];
  if (value.subagent_enabled !== true) delete choice.subagent_model_name;
  return Object.keys(choice).length ? choice : null;
}

/**
 * Who answered a logged run and how it ended: the export's filters read both.
 * `stored: false` is a run logged while the log was full: no call has its
 * bodies, so the record has no segment and reads as truncated.
 * `answered: false` is a run stopped in its first model call: recorded whole,
 * with no answer, so it has no segment either.
 */
export type LogRun = {
  model?: string;
  /** What the run was told by its model (variants.py): the variant and the family. */
  variant?: string;
  family?: string;
  status?: string;
  stopReason?: string;
  stored?: boolean;
  answered?: boolean;
};

/** A detailed-log record (export.py, cad-design.trace/1) of one run that rendered `version`. */
export function traceRecord(
  design: Design,
  runId: string,
  version: number,
  {
    model = "gpt-oss:120b",
    variant = "compact",
    family = "gpt-oss",
    status = "success",
    stopReason,
    stored = true,
    answered = true,
  }: LogRun = {},
) {
  const tools = [
    {
      type: "function",
      function: {
        name: "bash",
        description: "Run a command",
        parameters: {
          type: "object",
          properties: { command: { type: "string" } },
        },
      },
    },
  ];
  const result = JSON.stringify({
    deerflow_tool_meta: { status: "success", source: "tool_return" },
    content: `v${version}: 2/2 bodies rendered in 2.5 s -> ${FOLDER}/v${version}`,
  });
  return {
    schema: "cad-design.trace/1",
    exported_at: now(),
    options: {
      redact: true,
      strip_memory: true,
      strip_detail_note: true,
      images: false,
    },
    design: { id: design.id, title: design.title, thread_id: design.thread_id },
    run: {
      run_id: runId,
      started_at: now(),
      ended_at: now(),
      status,
      stop_reason: stopReason ?? null,
      fidelity: "detailed",
      requested: { model_name: "smart-model", mode: "pro" },
      effective_model: "smart-model",
      parameters: {},
      provider_models: [model],
      calls: 2,
      attempts: 2,
      tool_calls: 1,
      tokens: { input: 900, output: 120 },
      reasoning_chars: 30,
      model_seconds: 3.2,
      tool_seconds: 2.5,
      truncated: !stored,
      detail_note: true,
      variant,
      variant_reason: variant === "compact" ? "local model" : "hosted model",
      family,
      family_key: model.replace(/[:.]/g, "-"),
      small_window: false,
      family_note: true,
    },
    tools,
    // A run logged while the log was full has no call stored whole: no segment.
    segments: (stored && answered ? [true] : []).map(() => ({
      system: "You are DeerFlow.",
      trainable_from: 1,
      calls: [1, 2],
      messages: [
        { role: "user", content: `Render ${design.title}` },
        {
          role: "assistant",
          content: "Rendering.",
          reasoning_content: "One body per part.",
          tool_calls: [
            {
              id: `call-${runId}`,
              type: "function",
              function: {
                name: "bash",
                arguments: JSON.stringify({ command: RENDER_COMMAND }),
              },
            },
          ],
        },
        {
          role: "tool",
          tool_call_id: `call-${runId}`,
          name: "bash",
          content: result,
        },
        {
          role: "assistant",
          content: `v${version} is ready.`,
          reasoning_content: "Both bodies rendered.",
        },
      ],
    })),
    ending: answered ? null : { messages: [], error: "CancelledError" },
    // Whether each call's bodies were stored: the page tells a full log from a run with no answer.
    calls: (answered ? [1, 2] : [1]).map((seq) => ({
      seq,
      attempt: 0,
      ok: answered,
      complete: stored,
      error: answered ? null : "CancelledError",
    })),
  };
}

/** The models that answered a logged run and what it was told, as trace_runs and library report them. */
const runOf = (record: Record<string, unknown>) =>
  record.run as { provider_models: string[]; variant: string; family: string };

/** An injected failure of an action (`messages`, `run_status`): the Gateway answers 500. */
class Unavailable extends Error {}

let counter = 0;
/** The store's ids: 32 lowercase hex. */
const hexId = () => (++counter).toString(16).padStart(32, "0");
// The mock's clock runs ahead by one second at every prompt. Listings and the
// store both cut times to the second, and a real run's previous version is
// written seconds before the next prompt; here a version and the next run's
// start can share a second, which would read as that run's version.
let clockAhead = 0;
const now = () => new Date(Date.now() + clockAhead).toISOString();
/** The mock's clock, for a file a test writes as a run's own. */
export const mockNow = now;
/** The store's times (store.py now()): UTC to the second. */
const stamp = () => now().replace(/\.\d{3}Z$/, "Z");
/** A listing's times (thread_files.py _modified_at): UTC to the second, with an offset. */
const listedTime = (iso: string) => iso.replace(/\.\d{3}Z$/, "+00:00");
/** Seeded versions are an hour old: no run of the test made them. */
const anHourAgo = () =>
  new Date(Date.now() + clockAhead - 3_600_000).toISOString();

/** Two models for the composer controls: one with thinking and effort, one without. */
export const MODELS = [
  {
    id: "smart-model",
    name: "smart-model",
    model: "smart-model",
    display_name: "Smart Model",
    supports_thinking: true,
    supports_reasoning_effort: true,
  },
  {
    id: "fast-model",
    name: "fast-model",
    model: "fast-model",
    display_name: "Fast Model",
    supports_thinking: false,
    supports_reasoning_effort: false,
  },
];

/** Serve MODELS from `GET /api/models`; registered after mockLangGraphAPI, so it wins. */
export async function mockModels(page: Page) {
  await page.route("**/api/models", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({
          json: { models: MODELS, token_usage: { enabled: false } },
        })
      : route.fallback(),
  );
}

/**
 * The package's backend actions over an in-memory store, and each design
 * thread's output tree as the host's file routes serve it. A prompt plays the
 * part of the model: with `render` on, it writes the next version folder the
 * way cadkit.py does and the joined stream carries the bash call and its result.
 */
export class DesignBackend {
  designs = new Map<string, Design>();
  trees = new Map<string, Tree>();
  calls: ActionCall[] = [];
  fileRequests: string[] = [];
  streams = new Map<string, string>();
  /** Each design's durable feed as the `messages` action pages it, by design id. */
  histories = new Map<string, Row[]>();
  /** Each design's detailed log, by design id. */
  logs = new Map<string, LoggedRun[]>();
  /** The next `messages` answers that fail with a 500. */
  failMessages = 0;
  private seq = 0;
  /** Whether the host runs sandbox containers (HostPolicySnapshot.sandbox_container). */
  container = true;
  /** The host's step ceiling (HostPolicySnapshot.max_recursion_limit). */
  maxSteps = 1000;
  /** Files the page stored through threadUploads: thread, name, type and size. */
  uploads: { thread: string; filename: string; type: string; size: number }[] =
    [];
  /** The text of each stored .json file, by thread and name: a design changed in the Edit tab. */
  edits = new Map<string, string>();
  /** False: the next prompt answers in text and makes no version. */
  render = true;
  /** True: the next prompt asks a question through ask_clarification and makes no version. */
  ask = false;
  /**
   * True: run_status keeps answering "running" after the joined stream has
   * ended, so the page is still following the run until the test sets it back.
   */
  holdRun = false;
  /** Where the next prompt renders: FOLDER, or a folder the page does not show (STAND). */
  renderInto = FOLDER;
  /** Files the next prompt writes, besides its render if it makes one: a zip made by hand, a saved tool output. */
  extraFiles: string[] = [];
  /** True: the next prompt's render is killed after cadkit copied model.scad (the command's time limit). */
  partial = false;
  /** The next `run_status` answers that fail with a 500. */
  failStatus = 0;
  /** How run_status says the run ended, why the host stopped it, and the error it recorded. */
  endStatus = "success";
  stopReason: string | null = null;
  endError: string | null = null;

  /** A design with `versions` rendered folders already in its thread, an hour old. */
  async seed(title: string, versions = 1, language: Language = "openscad") {
    const design = this.newDesign(title, language);
    for (let i = 0; i < versions; i++)
      await this.writeVersion(design, { modified: anHourAgo() });
    return design;
  }

  /** What list_designs and get_design say about step limits (actions.py _step_bounds). */
  private stepBounds() {
    return {
      default_steps: Math.min(1000, this.maxSteps),
      min_steps: Math.min(20, this.maxSteps),
      max_steps: this.maxSteps,
    };
  }

  private checkedSteps(value: unknown) {
    if (value === undefined || value === null) return null;
    if (
      !Number.isInteger(value) ||
      (value as number) < 20 ||
      (value as number) > this.maxSteps
    )
      throw new Error("steps out of range");
    return value as number;
  }

  calledWith(action: string) {
    return this.calls.filter((call) => call.action === action);
  }

  /** The design's feed rows, created empty. */
  rows(design: Design) {
    let rows = this.histories.get(design.id);
    if (!rows) {
      rows = [];
      this.histories.set(design.id, rows);
    }
    return rows;
  }

  /** Append a row to the design's feed with the next thread-global seq. */
  push(
    design: Design,
    runId: string,
    fields: Partial<Row> & Pick<Row, "id" | "role">,
  ) {
    this.seq += 3; // the feed's seq has gaps: trace rows share the sequence
    const row: Row = {
      seq: this.seq,
      run_id: runId,
      text: "",
      truncated: false,
      tool_calls: [],
      ...fields,
    };
    this.rows(design).push(row);
    return row;
  }

  /** `turns` earlier prompts and answers in the design's feed: "Turn 1" is the oldest. */
  seedHistory(design: Design, turns: number) {
    for (let n = 1; n <= turns; n++) {
      const runId = `run-old-${n}`;
      this.push(design, runId, {
        id: `old-human-${n}`,
        role: "user",
        text: `Turn ${n} prompt`,
      });
      this.push(design, runId, {
        id: `old-ai-${n}`,
        role: "assistant",
        text: `Turn ${n} answer`,
        model: "gpt-oss:120b",
      });
    }
  }

  /** A detailed log of `runs` runs, each rendering the next version number. */
  seedLog(design: Design, runs: number, run: LogRun = {}) {
    design.detailed = true;
    const logged = this.logs.get(design.id) ?? [];
    for (let i = 0; i < runs; i++) {
      const runId = `run-log-${logged.length + 1}`;
      logged.push({
        run_id: runId,
        record: traceRecord(design, runId, logged.length + 1, run),
      });
    }
    this.logs.set(design.id, logged);
  }

  private newDesign(title: string, language: Language = "openscad") {
    const id = hexId();
    const design: Design = {
      id,
      title,
      thread_id: `thread-${id.slice(-8)}`,
      run_id: null,
      created_at: now(),
      updated_at: now(),
      deleted_at: null,
      language,
      steps: null,
    };
    this.designs.set(id, design);
    this.trees.set(design.thread_id, new Map());
    return design;
  }

  /**
   * The next v<N> folder of `folder`, as cadkit render, check, views and print
   * leave it; `partial` leaves only the model.scad (or model.py) render copies first.
   * `source` is a SolidCraft design's own text.
   */
  async writeVersion(
    design: Design,
    {
      folder = FOLDER,
      partial = false,
      modified = now(),
      source,
    }: {
      folder?: string;
      partial?: boolean;
      modified?: string;
      source?: string;
    } = {},
  ) {
    const tree = this.trees.get(design.thread_id)!;
    const numbers = [...tree.keys()]
      .filter((key) => key.startsWith(`${folder}/`))
      .map((key) => /^v(\d+)\//.exec(key.slice(folder.length + 1)))
      .filter((match) => match)
      .map((match) => Number(match![1]));
    const n = Math.max(0, ...numbers) + 1;
    const base = `${folder}/v${n}`;
    const plate = await readFile(path.join(cadFixtures, "mounting-plate.stl"));
    const put = (name: string, body: Buffer | string) =>
      tree.set(`${base}/${name}`, {
        body: typeof body === "string" ? Buffer.from(body) : body,
        modified,
      });
    const json = (value: unknown) => JSON.stringify(value, null, 2);
    if (design.language === "cadquery") put("model.py", CQ);
    else if (design.language === "solidcraft")
      put("model.json", source ?? solidcraft(`by-the-model-${n}`));
    else put("model.scad", SCAD);
    if (partial) return n;
    put("plate.stl", plate);
    put("peg.stl", boxStl([0, 0, 3], [10, 10, 23 + n]));
    put("assembly.glb", Buffer.alloc(16));
    put("report.json", json(report(n)));
    put(
      "check.json",
      json({
        version: `v${n}`,
        clearance_mm: 0.3,
        states: 13,
        clashes: 1,
        results: [
          {
            pose: "swing",
            state: "peg=30",
            clashes: [
              { pair: ["peg", "plate"], overlap_mm3: 1.25, where: "x 0..1" },
            ],
            gaps: [],
          },
        ],
      }),
    );
    put("views/shaded.png", PNG);
    put("views/sections.png", PNG);
    put("print/plate.stl", plate);
    put("print/report.json", json({ ...report(n), version: `v${n}/print` }));
    put(
      "print/print.json",
      json({
        version: `v${n}/print`,
        bed_mm: [220, 220, 250],
        layout_mm: [80, 40, 6],
        problems: ["peg: bridge spans 14 mm (> 10) at x 0..14"],
        slicer: {
          filament_g: "21.3",
          time: "1h 2m",
          settings: "0.4 mm nozzle, 0.2 mm layers, 2 perimeters",
          gcode: "print.gcode",
        },
      }),
    );
    put("print/print.gcode", "; gcode\n");
    design.updated_at = now();
    return n;
  }

  /** Write `extraFiles` into the design's thread, as the run's own. */
  private writeExtra(design: Design) {
    const tree = this.trees.get(design.thread_id)!;
    for (const file of this.extraFiles)
      tree.set(file, { body: Buffer.from("PK"), modified: now() });
  }

  /** Remove v<N>/views/: the model rendered that version without running views. */
  dropViews(design: Design, n: number) {
    const tree = this.trees.get(design.thread_id)!;
    for (const key of [...tree.keys()])
      if (key.startsWith(`${FOLDER}/v${n}/views/`)) tree.delete(key);
  }

  private design(payload: Record<string, unknown>) {
    const design = this.designs.get(String(payload.design_id));
    if (!design) throw new Error("design unavailable");
    return design;
  }

  async handle(
    action: string,
    payload: Record<string, unknown>,
  ): Promise<unknown> {
    switch (action) {
      case "list_designs":
        return {
          designs: [...this.designs.values()]
            .filter((d) => !!d.deleted_at === !!payload.trash)
            .map(
              ({ id, title, thread_id, updated_at, deleted_at, language }) => ({
                id,
                title,
                thread_id,
                updated_at,
                deleted_at,
                language,
              }),
            ),
          container: this.container,
          ...this.stepBounds(),
        };
      case "create_design": {
        const language = LANGUAGES.find(
          (name) => name === (payload.language ?? "openscad"),
        );
        if (!language)
          throw new Error(`language must be one of ${LANGUAGES.join(", ")}`);
        const steps = this.checkedSteps(payload.steps);
        const design = this.newDesign("Untitled design", language);
        design.steps = steps;
        // The page's choice, else the most recent one any design recorded.
        const recent = [...this.designs.values()]
          .reverse()
          .find((d) => d !== design && d.choice)?.choice;
        design.choice = choiceOf(payload.choice) ?? recent ?? null;
        return { design, choice: design.choice };
      }
      case "get_design": {
        const design = this.design(payload);
        return {
          design,
          folder: FOLDER,
          container: this.container,
          choice: design.choice ?? null,
          detailed: design.detailed === true,
          log_full: design.detailed === true && design.logFull === true,
          last_run: design.lastRun ?? null,
          ...this.stepBounds(),
        };
      }
      case "set_steps": {
        const design = this.design(payload);
        design.steps = this.checkedSteps(payload.steps);
        return { design };
      }
      case "prompt": {
        const design = this.design(payload);
        const runId = `run-${hexId().slice(-8)}`;
        design.run_id = runId;
        // Read before the run starts, so no file of the run is older, and a
        // second after every file an earlier run wrote.
        clockAhead += 1000;
        design.lastRun = { id: runId, started_at: stamp() };
        // Recorded once the run is admitted, and only when the page sent a context.
        if (payload.context !== undefined)
          design.choice = choiceOf(payload.context);
        this.push(design, runId, {
          id: `human-${runId}`,
          role: "user",
          text: String(payload.text),
          ...(Array.isArray(payload.files)
            ? {
                files: (payload.files as { filename: string }[]).map(
                  (file) => file.filename,
                ),
              }
            : {}),
          ...(payload.pick ? { pick: payload.pick as Row["pick"] } : {}),
        });
        if (this.ask) {
          // ClarificationMiddleware ends the run on the call; its result is the question.
          this.streams.set(runId, askStream(runId));
          this.push(design, runId, {
            id: `ai-${runId}`,
            role: "assistant",
            text: "",
            tool_calls: [
              {
                id: "call-ask",
                name: "ask_clarification",
                summary: ASKED.question,
              },
            ],
          });
          this.push(design, runId, {
            id: `tool-${runId}`,
            role: "tool",
            tool_name: "ask_clarification",
            tool_call_id: "call-ask",
            text: ASKED_TEXT,
          });
          return { run_id: runId, thread_id: design.thread_id };
        }
        if (!this.render) {
          this.writeExtra(design);
          this.streams.set(runId, answerStream(runId));
          this.push(design, runId, {
            id: `ai-${runId}`,
            role: "assistant",
            text: TEXT_ANSWER,
          });
          return { run_id: runId, thread_id: design.thread_id };
        }
        // The model's part: render the next version in the container.
        const folder = this.renderInto;
        const edited = payload.edited as { filename: string } | undefined;
        const n = await this.writeVersion(design, {
          folder,
          partial: this.partial,
          source:
            edited && this.edits.get(`${design.thread_id}/${edited.filename}`),
        });
        this.writeExtra(design);
        const result = this.partial
          ? "Error: the command was stopped after 600 s"
          : `v${n}: 2/2 bodies rendered in 2.5 s${folder === FOLDER ? "" : ` -> ${folder}/v${n}`}`;
        this.streams.set(runId, renderStream(runId, n, folder, result));
        this.push(design, runId, {
          id: `ai-${runId}`,
          role: "assistant",
          text: "Rendering the plate and the peg.",
          tool_calls: [
            { id: "call-render", name: "bash", summary: renderCommand(folder) },
          ],
        });
        this.push(design, runId, {
          id: `tool-${runId}`,
          role: "tool",
          tool_name: "bash",
          tool_call_id: "call-render",
          text: result,
        });
        this.push(design, runId, {
          id: `ai-${runId}-end`,
          role: "assistant",
          text: `v${n} is ready.`,
        });
        if (design.detailed) {
          const logged = this.logs.get(design.id) ?? [];
          logged.push({ run_id: runId, record: traceRecord(design, runId, n) });
          this.logs.set(design.id, logged);
        }
        return { run_id: runId, thread_id: design.thread_id };
      }
      case "run_status": {
        const design = this.design(payload);
        if (this.failStatus > 0) {
          this.failStatus -= 1;
          throw new Unavailable("run_status unavailable");
        }
        // Known for the design's last run only (actions.py run_status).
        const last = design.lastRun;
        const started_at =
          last && last.id === payload.run_id ? last.started_at : null;
        if (this.holdRun)
          return {
            status: "running",
            stop_reason: null,
            error: null,
            started_at,
          };
        if (design.run_id === payload.run_id) design.run_id = null;
        return {
          status: this.endStatus,
          stop_reason: this.stopReason,
          error: this.endError,
          started_at,
          log_full: design.detailed === true && design.logFull === true,
        };
      }
      case "messages": {
        const design = this.design(payload);
        if (this.failMessages > 0) {
          this.failMessages -= 1;
          throw new Unavailable("messages unavailable");
        }
        // The host's page: the newest `limit` rows before `before_seq`, oldest first.
        const before =
          typeof payload.before_seq === "number"
            ? payload.before_seq
            : Number.MAX_SAFE_INTEGER;
        const limit = typeof payload.limit === "number" ? payload.limit : 100;
        const older = this.rows(design).filter((row) => row.seq < before);
        const page = older.slice(-limit);
        const more = older.length > page.length;
        if (!page.length && typeof payload.before_seq !== "number")
          return {
            messages: [],
            has_more: false,
            next_before_seq: null,
            source: "checkpoint",
          };
        return {
          messages: page,
          has_more: more,
          next_before_seq: more ? page[0]!.seq : null,
          source: "feed",
        };
      }
      case "set_detailed": {
        const design = this.design(payload);
        design.detailed = payload.on === true;
        return { detailed: design.detailed };
      }
      case "library":
        return {
          // Trashed designs whose logs still count toward the owner's space.
          trash: [...this.designs.values()]
            .filter((d) => d.deleted_at && this.logs.get(d.id)?.length)
            .map((design) => ({
              id: design.id,
              title: design.title,
              runs: this.logs.get(design.id)!.length,
              bytes: this.logs.get(design.id)!.length * 40_000,
            })),
          designs: [...this.designs.values()]
            .filter((d) => !d.deleted_at)
            .map((design) => {
              const logged = this.logs.get(design.id) ?? [];
              return {
                id: design.id,
                title: design.title,
                thread_id: design.thread_id,
                updated_at: design.updated_at,
                language: design.language,
                detailed: design.detailed === true,
                runs: logged.length,
                calls: logged.length * 2,
                bytes: logged.length * 40_000,
                first_at: logged.length ? design.created_at : null,
                last_at: logged.length ? design.updated_at : null,
                provider_models: [
                  ...new Set(
                    logged.flatMap(
                      ({ record }) => runOf(record).provider_models,
                    ),
                  ),
                ],
                variants: [
                  ...new Set(logged.map(({ record }) => runOf(record).variant)),
                ],
                families: [
                  ...new Set(logged.map(({ record }) => runOf(record).family)),
                ],
                full: logged.length > 0 && design.logFull === true,
              };
            }),
        };
      case "trace_runs": {
        const design = this.design(payload);
        return {
          runs: (this.logs.get(design.id) ?? []).map(({ run_id, record }) => ({
            run_id,
            thread_id: design.thread_id,
            provider_models: runOf(record).provider_models,
            variant: runOf(record).variant,
            family: runOf(record).family,
          })),
        };
      }
      case "export_run": {
        const design = this.design(payload);
        const logged = (this.logs.get(design.id) ?? []).find(
          (run) => run.run_id === payload.run_id,
        );
        if (!logged) throw new Error("no detailed log for this run");
        return { record: logged.record };
      }
      case "clear_trace": {
        // A trashed design's log too: it counts toward the owner's space.
        const design = this.design(payload);
        this.logs.delete(design.id);
        for (const other of this.designs.values()) other.logFull = false;
        return { cleared: true };
      }
      case "rename_design": {
        const design = this.design(payload);
        design.title = String(payload.title);
        return { design };
      }
      default:
        throw new Error(`unexpected action ${action}`);
    }
  }

  /**
   * A folder's own time as a file system keeps it: when a child was last
   * added to it. A file was added when it was written; a subfolder when its
   * first file was.
   */
  private folderTime(tree: Tree, folder: string) {
    const added = new Map<string, string>();
    for (const [key, file] of tree) {
      if (!key.startsWith(`${folder}/`)) continue;
      const [name, ...rest] = key.slice(folder.length + 1).split("/");
      const seen = added.get(name!);
      // A file's time, or the earliest file time in a subfolder.
      if (seen === undefined || (rest.length && file.modified < seen))
        added.set(name!, file.modified);
    }
    const times = [...added.values()].sort();
    return times.length ? listedTime(times[times.length - 1]!) : null;
  }

  /** GET /api/threads/{tid}/files?path=: one directory of the thread's tree. */
  list(threadId: string, folder: string) {
    const tree = this.trees.get(threadId);
    if (!tree) return null;
    const children = new Map<string, Record<string, unknown>>();
    for (const [key, file] of tree) {
      if (!key.startsWith(`${folder}/`)) continue;
      const [name, ...rest] = key.slice(folder.length + 1).split("/");
      const child = `${folder}/${name}`;
      children.set(
        name!,
        rest.length
          ? {
              name,
              path: child,
              kind: "directory",
              size: null,
              modified_at: this.folderTime(tree, child),
            }
          : {
              name,
              path: child,
              kind: "file",
              size: file.body.length,
              modified_at: listedTime(file.modified),
            },
      );
    }
    if (!children.size) return null;
    return {
      path: folder,
      exists: true,
      entries: [...children.values()],
      truncated: false,
      total: children.size,
    };
  }
}

const sse = (events: { event: string; data: unknown }[]) =>
  events
    .map(
      ({ event, data }) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`,
    )
    .join("");

/** A joined run whose model only answers in text. */
function answerStream(runId: string) {
  return sse([
    { event: "metadata", data: { run_id: runId } },
    {
      event: "messages",
      data: [
        { type: "AIMessageChunk", id: `ai-${runId}`, content: TEXT_ANSWER },
        { langgraph_node: "model" },
      ],
    },
    { event: "end", data: null },
  ]);
}

/** A joined run whose model asks a question through ask_clarification, which ends it. */
function askStream(runId: string) {
  const args = JSON.stringify(ASKED);
  return sse([
    { event: "metadata", data: { run_id: runId } },
    {
      event: "messages",
      data: [
        {
          type: "AIMessageChunk",
          id: `ai-${runId}`,
          content: "",
          tool_call_chunks: [
            { index: 0, id: "call-ask", name: "ask_clarification", args },
          ],
        },
        { langgraph_node: "model" },
      ],
    },
    {
      event: "messages",
      data: [
        {
          type: "tool",
          id: `tool-${runId}`,
          tool_call_id: "call-ask",
          name: "ask_clarification",
          content: ASKED_TEXT,
        },
        { langgraph_node: "tools" },
      ],
    },
    { event: "end", data: null },
  ]);
}

/**
 * One joined run as the Gateway streams it for stream_mode
 * ["values", "messages-tuple"]: text, the bash call's arguments in pieces,
 * the tool's answer, the closing text, then `end`.
 */
function renderStream(
  runId: string,
  n: number,
  folder: string,
  result: string,
) {
  const args = JSON.stringify({
    description: "Render the next version",
    command: renderCommand(folder),
  });
  const half = Math.floor(args.length / 2);
  const meta = { langgraph_node: "model" };
  const chunk = (fields: Record<string, unknown>, id = `ai-${runId}`) => ({
    event: "messages",
    data: [{ type: "AIMessageChunk", id, content: "", ...fields }, meta],
  });
  return sse([
    { event: "metadata", data: { run_id: runId } },
    chunk({ content: "Rendering the plate and the peg." }),
    chunk({
      tool_call_chunks: [
        {
          index: 0,
          id: "call-render",
          name: "bash",
          args: args.slice(0, half),
        },
      ],
    }),
    chunk({
      tool_call_chunks: [
        { index: 0, id: null, name: null, args: args.slice(half) },
      ],
    }),
    {
      event: "messages",
      data: [
        {
          type: "tool",
          id: `tool-${runId}`,
          tool_call_id: "call-render",
          name: "bash",
          content: result,
        },
        { langgraph_node: "tools" },
      ],
    },
    chunk({ content: `v${n} is ready.` }, `ai-${runId}-end`),
    { event: "end", data: null },
  ]);
}

const CONTENT_TYPES: Record<string, string> = {
  ".json": "application/json",
  ".png": "image/png",
  ".stl": "model/stl",
  ".scad": "text/plain",
};

/**
 * Serve the cad-design package's built module graph with the Gateway's asset
 * policy (`Content-Security-Policy: sandbox`, so the STL Worker runs in an
 * opaque origin), and answer its actions, run joins and thread file routes
 * from `backend`.
 */
export async function mockCadDesign(page: Page, backend: DesignBackend) {
  const manifest = JSON.parse(
    await readFile(path.join(cadDesignPackage, "ui_manifest.json"), "utf8"),
  ) as { entry: string; files: string[] };
  const prefix = `/api/plugins/cad-design/assets/${"d".repeat(64)}/`;
  await page.route("**/api/plugins", (route) =>
    route.fulfill({
      json: [
        {
          viewer_id: "default",
          namespace: "cad-design",
          module: "cad-design",
          entry: `${prefix}${manifest.entry}`,
          transport: "assets-v1",
          title: "CAD designs / CAD 设计",
          description: "",
          settings: { enabled: true },
          backend_actions: ACTIONS,
          model_tools: [],
        },
      ],
    }),
  );
  // Worker requests belong to the context, not to the page.
  await page
    .context()
    .route("**/api/plugins/cad-design/assets/**", async (route) => {
      const filename = new URL(route.request().url()).pathname.slice(
        prefix.length,
      );
      if (!manifest.files.includes(filename))
        return route.fulfill({ status: 404 });
      return route.fulfill({
        contentType: "text/javascript",
        headers: { "Content-Security-Policy": "sandbox" },
        body: await readFile(path.join(cadDesignPackage, filename)),
      });
    });
  await page.route(
    "**/api/plugins/cad-design/actions/*",
    async (route: Route) => {
      const action = new URL(route.request().url()).pathname.split("/").pop()!;
      const payload = (route.request().postDataJSON() ?? {}) as Record<
        string,
        unknown
      >;
      backend.calls.push({ action, payload });
      try {
        await route.fulfill({ json: await backend.handle(action, payload) });
      } catch (error) {
        await route.fulfill({
          status: error instanceof Unavailable ? 500 : 404,
          json: { detail: String((error as Error).message) },
        });
      }
    },
  );
  await page.route("**/api/threads/*/runs/*/join", (route) => {
    const runId = new URL(route.request().url()).pathname.split("/")[5]!;
    const body = backend.streams.get(runId);
    if (body === undefined) return route.fulfill({ status: 404 });
    return route.fulfill({
      status: 200,
      contentType: "text/event-stream",
      body,
    });
  });
  // The host's upload route, as threadUploads posts to it: a taken name gets a suffix.
  await page.route(/\/api\/threads\/[^/]+\/uploads$/, async (route) => {
    const thread = decodeURIComponent(
      new URL(route.request().url()).pathname.split("/")[3]!,
    );
    const body = route.request().postDataBuffer() ?? Buffer.alloc(0);
    const type = route.request().headers()["content-type"] ?? "";
    const form = await new Response(Uint8Array.from(body), {
      headers: { "content-type": type },
    }).formData();
    const files: Record<string, string | number>[] = [];
    for (const entry of form.getAll("files")) {
      if (typeof entry === "string") continue;
      let filename = entry.name;
      const taken = (name: string) =>
        backend.uploads.some((u) => u.thread === thread && u.filename === name);
      for (let n = 1; taken(filename); n++)
        filename = entry.name.replace(/(\.[^.]+)$/, `_${n}$1`);
      if (filename.endsWith(".json"))
        backend.edits.set(`${thread}/${filename}`, await entry.text());
      backend.uploads.push({
        thread,
        filename,
        type: entry.type,
        size: entry.size,
      });
      files.push({
        filename,
        size: entry.size,
        path: `/data/${filename}`,
        virtual_path: `/mnt/user-data/uploads/${filename}`,
        artifact_url: `/api/threads/${thread}/artifacts/mnt/user-data/uploads/${filename}`,
      });
    }
    return route.fulfill({
      json: { success: true, files, message: "", skipped_files: [] },
    });
  });
  await page.route(/\/api\/threads\/[^/]+\/files(?:\?|$)/, (route) => {
    const url = new URL(route.request().url());
    const threadId = decodeURIComponent(url.pathname.split("/")[3]!);
    const folder = url.searchParams.get("path") ?? "";
    backend.fileRequests.push(`list ${folder}`);
    const listing = backend.list(threadId, folder);
    return listing
      ? route.fulfill({ json: listing })
      : route.fulfill({
          status: 404,
          json: { detail: `Directory not found: ${folder}` },
        });
  });
  await page.route(/\/api\/threads\/[^/]+\/artifacts\//, (route) => {
    const url = new URL(route.request().url());
    const [, , , threadId, , ...rest] = url.pathname.split("/");
    const file = `/${rest.map(decodeURIComponent).join("/")}`;
    backend.fileRequests.push(
      `read ${file}${url.searchParams.get("download") ? " (download)" : ""}`,
    );
    const found = backend.trees.get(decodeURIComponent(threadId!))?.get(file);
    if (!found) return route.fulfill({ status: 404 });
    return route.fulfill({
      contentType:
        CONTENT_TYPES[path.extname(file)] ?? "application/octet-stream",
      body: found.body,
    });
  });
}

/**
 * How often the stand-in editor loaded, and what is wrong with it: not `served`,
 * an nginx from before it (`stale`), or a download that breaks off.
 */
export type EditorServer = {
  loads: number;
  served: boolean;
  stale: boolean;
  breaks: boolean;
};

/**
 * A stand-in for the SolidCraft editor at /solidcraft/ (docker/solidcraft): the
 * real relay and the real sandbox header around a page with one button, which
 * adds a feature. Like the editor, it answers only while the browser draws it.
 */
export async function mockEditor(page: Page): Promise<EditorServer> {
  const server = { loads: 0, served: true, stale: false, breaks: false };
  const relay = await readFile(
    path.resolve("../docker/solidcraft/relay.js"),
    "utf8",
  );
  const document = `<!doctype html><html><head><script src="./relay.js"></script></head><body>
<p id="design"></p><button id="draw">Draw a hole</button><script>
let text = ${JSON.stringify(solidcraft())}, revision = 1;
const show = () => { document.querySelector("#design").textContent = text; };
const at = () => ({ document_id: "d", revision });
const answers = {
  "ui.prefs": () => ({}),
  "document.revision": at,
  "document.saved": at,
  "document.export": () => ({ ...at(), text }),
  "document.import": (params) => { text = params.text; revision += 1; show(); return { errors: 0 }; },
};
document.querySelector("#draw").onclick = () => {
  const design = JSON.parse(text);
  design.features.push("hole");
  text = JSON.stringify(design); revision += 1; show();
};
show();
window.solidcraft = { request: async (method, params) => {
  await new Promise(requestAnimationFrame);
  return answers[method](params);
}, execute: async () => ({}) };
</script></body></html>`;
  await page.route(/\/solidcraft\//, (route) => {
    const file = new URL(route.request().url()).pathname.slice(12);
    if (server.stale)
      return route.fulfill({
        status: 404,
        contentType: "text/html",
        body: "<!doctype html><title>404</title>",
      });
    if (!server.served) return route.fulfill({ status: 502, body: "" });
    if (file === "build.json")
      return route.fulfill({ json: { version: "0.70.0-test" } });
    if (file === "relay.js")
      return route.fulfill({
        contentType: "application/javascript",
        body: relay,
      });
    server.loads += 1;
    return route.fulfill({
      contentType: "text/html",
      headers: {
        "content-security-policy":
          "sandbox allow-scripts allow-downloads; frame-ancestors 'self'",
      },
      body: server.breaks
        ? document.replace(
            "window.solidcraft = ",
            'setTimeout(() => { throw new Error("Failed to fetch"); }, 50); window.unused = ',
          )
        : document,
    });
  });
  return server;
}
