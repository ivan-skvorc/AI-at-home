import assert from "node:assert/strict";
import test from "node:test";

import { FOLDER } from "../ui/files.js";
import {
  MAX_RUN_FILES,
  MAX_REASON,
  OUTPUTS,
  WALK_DEPTH,
  WALK_ENTRIES,
  addedTo,
  endedWithoutVersion,
  filesSince,
  hostFolder,
  lastRunOutcome,
  olderVersions,
  pickVersion,
  runEndedLines,
  runSearchSkip,
  runStatusFailure,
  statusOf,
  strayRenders,
  timeOf,
  unreportedState,
  walkOutputs,
} from "../ui/outcomes.js";
import { strings } from "../ui/text.js";

const run = (fields = {}) => ({
  kind: "prompt",
  stopped: false,
  state: { error: null },
  newestBefore: 2,
  ...fields,
});

// The run's start as get_design and run_status give it, and file times as the
// host's listing route writes them (to the second, with an offset).
const STARTED = "2026-12-05T07:48:16Z";
const BEFORE = "2026-12-05T07:40:02+00:00";
const SAME_SECOND = "2026-12-05T07:48:16+00:00";
const AFTER = "2026-12-05T07:49:30+00:00";

const node = (path, kind = "file", modified_at = AFTER) => ({
  name: path.slice(path.lastIndexOf("/") + 1),
  path,
  kind,
  size: kind === "file" ? 10 : null,
  modified_at,
});

/**
 * A thread's outputs as the host lists them: one folder's children, or null.
 * A folder's own time is AFTER unless `folders` gives it (the time a child
 * was last added to it).
 */
function tree(paths, folders = {}) {
  const nodes = new Map();
  for (const [path, modified] of Object.entries(paths)) {
    nodes.set(path, node(path, "file", modified));
    for (let cut = path.lastIndexOf("/"); cut > OUTPUTS.length; ) {
      const folder = path.slice(0, cut);
      if (!nodes.has(folder))
        nodes.set(folder, node(folder, "directory", folders[folder] ?? AFTER));
      cut = folder.lastIndexOf("/");
    }
  }
  const listed = [];
  const list = async (folder) => {
    listed.push(folder);
    const children = [...nodes.values()].filter(
      (entry) => entry.path.slice(0, entry.path.lastIndexOf("/")) === folder,
    );
    return children.length || folder === OUTPUTS ? children : null;
  };
  return { list, listed, nodes };
}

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

test("a run made a version when the newest version's model.scad was written since it started", () => {
  const version = (modified, name = "model.scad") => [
    node(`${FOLDER}/v3/${name}`, "file", modified),
    node(`${FOLDER}/v3/views`, "directory", AFTER),
  ];
  assert.equal(
    lastRunOutcome({ newestEntries: version(AFTER), startedAt: STARTED }),
    "made",
  );
  // Both times are cut to the second: a render in the run's first second counts.
  assert.equal(
    lastRunOutcome({ newestEntries: version(SAME_SECOND), startedAt: STARTED }),
    "made",
  );
  // An older version only gained files (check, views, export): no version.
  assert.equal(
    lastRunOutcome({ newestEntries: version(BEFORE), startedAt: STARTED }),
    "none",
  );
  // Another language's version holds model.py or model.json, which cadkit copies first as it does model.scad.
  for (const file of ["model.py", "model.json"])
    assert.equal(
      lastRunOutcome({
        newestEntries: version(AFTER, file),
        startedAt: STARTED,
      }),
      "made",
    );
  assert.equal(
    lastRunOutcome({
      newestEntries: version(BEFORE, "model.py"),
      startedAt: STARTED,
    }),
    "none",
  );
  // report.json stands in for a folder without model.scad.
  assert.equal(
    lastRunOutcome({
      newestEntries: version(AFTER, "report.json"),
      startedAt: STARTED,
    }),
    "made",
  );
  // No version at all, or a folder cadkit did not make (no model.scad, no report.json).
  assert.equal(
    lastRunOutcome({ newestEntries: null, startedAt: STARTED }),
    "none",
  );
  assert.equal(
    lastRunOutcome({
      newestEntries: version(AFTER, "notes.txt"),
      startedAt: STARTED,
    }),
    "none",
  );
});

test("nothing is decided while a run is active or when a time is unknown", () => {
  const newestEntries = [node(`${FOLDER}/v1/model.scad`, "file", BEFORE)];
  assert.equal(
    lastRunOutcome({ newestEntries, startedAt: STARTED, running: true }),
    null,
  );
  for (const startedAt of [null, undefined, "", "yesterday", 7])
    assert.equal(lastRunOutcome({ newestEntries, startedAt }), null);
  assert.equal(
    lastRunOutcome({
      newestEntries: [node(`${FOLDER}/v1/model.scad`, "file", null)],
      startedAt: STARTED,
    }),
    null,
  );
  assert.equal(timeOf(SAME_SECOND), timeOf(STARTED));
  assert.equal(timeOf("not a time"), null);
});

test("a run's files are the plain files under outputs written since it started, by path", () => {
  const entries = [
    node(`${OUTPUTS}/stand.zip`),
    node(`${OUTPUTS}/stand/v1/plate.stl`, "file", SAME_SECOND),
    node(`${OUTPUTS}/stand/v1/old.stl`, "file", BEFORE),
    node(`${OUTPUTS}/stand/v1`, "directory"),
    node(`${OUTPUTS}/stand/v1/link.stl`, "symlink"),
    node(`${OUTPUTS}/stand/v1/when.stl`, "file", null),
    node("/mnt/user-data/workspace/model.scad"),
  ];
  assert.deepEqual(
    filesSince(entries, STARTED).map((entry) => entry.path),
    [`${OUTPUTS}/stand.zip`, `${OUTPUTS}/stand/v1/plate.stl`],
  );
  assert.deepEqual(filesSince(entries, null), []);
  assert.deepEqual(filesSince(null, STARTED), []);
});

test("a render outside the design's version folders is named by its folder and newest version", () => {
  const files = [
    `${OUTPUTS}/stand/v1/report.json`,
    `${OUTPUTS}/stand/v2/report.json`,
    `${OUTPUTS}/stand/v2/print/report.json`,
    `${OUTPUTS}/v1/report.json`,
    // --design ending in v<N> nests the render one folder down.
    `${FOLDER}/v1/v1/report.json`,
    // The design's own versions are the page's.
    `${FOLDER}/v4/report.json`,
    `${OUTPUTS}/stand/v1/test/report.json`,
  ].map((path) => node(path));
  assert.deepEqual(strayRenders(files, FOLDER), [
    { folder: "outputs", n: 1 },
    { folder: "outputs/design/v1", n: 1 },
    { folder: "outputs/stand", n: 2 },
  ]);
  assert.deepEqual(strayRenders([], FOLDER), []);
});

test("the search lists outputs breadth first, skips the design's older versions and finds a render elsewhere", async () => {
  const { list, listed } = tree({
    [`${FOLDER}/v1/model.scad`]: BEFORE,
    [`${FOLDER}/v1/views/shaded.png`]: BEFORE,
    [`${FOLDER}/v2/model.scad`]: BEFORE,
    [`${FOLDER}/v2/check.json`]: AFTER,
    [`${OUTPUTS}/stand/v1/model.scad`]: AFTER,
    [`${OUTPUTS}/stand/v1/report.json`]: AFTER,
    [`${OUTPUTS}/stand/v1/print/print.json`]: AFTER,
    [`${OUTPUTS}/stand.zip`]: AFTER,
  });
  const walked = await walkOutputs(list, { skip: olderVersions(FOLDER, 2) });
  assert.equal(walked.truncated, false);
  assert.ok(!listed.some((folder) => folder.startsWith(`${FOLDER}/v1`)));
  const files = filesSince(walked.entries, STARTED).map((entry) => entry.path);
  assert.deepEqual(files, [
    `${FOLDER}/v2/check.json`,
    `${OUTPUTS}/stand.zip`,
    `${OUTPUTS}/stand/v1/model.scad`,
    `${OUTPUTS}/stand/v1/print/print.json`,
    `${OUTPUTS}/stand/v1/report.json`,
  ]);
  assert.deepEqual(strayRenders(filesSince(walked.entries, STARTED), FOLDER), [
    { folder: "outputs/stand", n: 1 },
  ]);
  // Breadth first: the root, then its folders, then theirs.
  assert.equal(listed[0], OUTPUTS);
});

test("the search stops at its depth and entry limits and says so", async () => {
  const deep = tree({
    [`${OUTPUTS}/a/b/c/d/e.stl`]: AFTER,
    [`${OUTPUTS}/top.stl`]: AFTER,
  });
  const walked = await walkOutputs(deep.list);
  assert.equal(WALK_DEPTH, 4);
  assert.equal(walked.truncated, true);
  assert.ok(!deep.listed.includes(`${OUTPUTS}/a/b/c/d`));
  assert.deepEqual(
    walked.entries.map((entry) => entry.path).filter((p) => p.endsWith(".stl")),
    [`${OUTPUTS}/top.stl`],
  );

  const wide = {};
  for (let i = 0; i < WALK_ENTRIES + 20; i++)
    wide[`${OUTPUTS}/f${String(i).padStart(3, "0")}.stl`] = AFTER;
  const many = await walkOutputs(tree(wide).list);
  assert.equal(many.entries.length, WALK_ENTRIES);
  assert.equal(many.truncated, true);
  assert.equal(MAX_RUN_FILES < WALK_ENTRIES, true);
});

test("the search keeps only entries the folder's listing can hold, and enters no link", async () => {
  const listed = [];
  const list = async (folder) => {
    listed.push(folder);
    if (folder !== OUTPUTS) return [node(`${folder}/inner.stl`)];
    return [
      node(`${OUTPUTS}/ok.stl`),
      { ...node(`${OUTPUTS}/ok.stl`), path: "/mnt/user-data/workspace/x" },
      { ...node(`${OUTPUTS}/a/b`), name: "a/b" },
      node(`${OUTPUTS}/link`, "symlink"),
      null,
      "text",
    ];
  };
  const walked = await walkOutputs(list);
  assert.deepEqual(
    walked.entries.map((entry) => entry.path),
    [`${OUTPUTS}/ok.stl`, `${OUTPUTS}/link`],
  );
  assert.deepEqual(listed, [OUTPUTS]);
  // An outputs root that does not exist yet holds nothing.
  assert.deepEqual(await walkOutputs(async () => null), {
    entries: [],
    truncated: false,
  });
  // Any other listing error is the caller's to report.
  await assert.rejects(
    walkOutputs(async () => {
      throw new Error("500");
    }),
  );
});

test("the older-version filter leaves the newest version, other folders and files", () => {
  const skip = olderVersions(FOLDER, 3);
  assert.equal(skip(node(`${FOLDER}/v1`, "directory")), true);
  assert.equal(skip(node(`${FOLDER}/v3`, "directory")), false);
  assert.equal(skip(node(`${FOLDER}/studies`, "directory")), false);
  assert.equal(skip(node(`${FOLDER}/v1.stl`)), false);
  assert.equal(skip(node(`${OUTPUTS}/stand/v1`, "directory")), false);
  assert.equal(skip(node(`${FOLDER}/v3/v1`, "directory")), false);
  // A design with no version keeps none of its v<N> folders either.
  assert.equal(
    olderVersions(FOLDER, null)(node(`${FOLDER}/v1`, "directory")),
    true,
  );
});

test("the older-version filter searches the version on screen and versions the run added to", () => {
  const skip = olderVersions(FOLDER, 3, { keep: 1, since: STARTED });
  // On screen: searched whatever its time.
  assert.equal(skip(node(`${FOLDER}/v1`, "directory", BEFORE)), false);
  // A child added since the run started moved the folder's time.
  assert.equal(skip(node(`${FOLDER}/v2`, "directory", SAME_SECOND)), false);
  assert.equal(skip(node(`${FOLDER}/v2`, "directory", AFTER)), false);
  // Unchanged, or of unknown time: left out, as before.
  assert.equal(skip(node(`${FOLDER}/v2`, "directory", BEFORE)), true);
  assert.equal(skip(node(`${FOLDER}/v2`, "directory", null)), true);
  assert.equal(skip(node(`${FOLDER}/v3`, "directory", BEFORE)), false);
  // Without a start, every older version is left out but the one on screen.
  const unknown = olderVersions(FOLDER, 3, { keep: 1 });
  assert.equal(unknown(node(`${FOLDER}/v2`, "directory", AFTER)), true);
  assert.equal(unknown(node(`${FOLDER}/v1`, "directory", BEFORE)), false);
});

test("the search after a run finds an export of the version on screen and a render into its folder", async () => {
  // v2 is the newest and v1 is on screen. The run exported v1 and rendered
  // with --design .../design/v1, which nests a render in v1/v1.
  const { list, listed } = tree(
    {
      [`${FOLDER}/v1/model.scad`]: BEFORE,
      [`${FOLDER}/v1/design.zip`]: AFTER,
      [`${FOLDER}/v1/v1/model.scad`]: AFTER,
      [`${FOLDER}/v1/v1/report.json`]: AFTER,
      [`${FOLDER}/v2/model.scad`]: BEFORE,
      [`${FOLDER}/v3x/notes.txt`]: BEFORE,
    },
    { [`${FOLDER}/v1`]: AFTER, [`${FOLDER}/v2`]: BEFORE },
  );
  const walked = await walkOutputs(list, {
    skip: runSearchSkip({
      folder: FOLDER,
      newest: 2,
      shown: 1,
      startedAt: STARTED,
    }),
  });
  assert.ok(listed.includes(`${FOLDER}/v1/v1`));
  const files = filesSince(walked.entries, STARTED);
  assert.deepEqual(
    files.map((entry) => entry.path),
    [
      `${FOLDER}/v1/design.zip`,
      `${FOLDER}/v1/v1/model.scad`,
      `${FOLDER}/v1/v1/report.json`,
    ],
  );
  assert.deepEqual(strayRenders(files, FOLDER), [
    { folder: "outputs/design/v1", n: 1 },
  ]);
  // A nested render is no export: the warning stays.
  assert.equal(addedTo(files, FOLDER, [1, 2]), null);

  // Reopened later, the newest is on screen: v1's own time still says the run added to it.
  const again = tree(
    {
      [`${FOLDER}/v1/model.scad`]: BEFORE,
      [`${FOLDER}/v1/design.zip`]: AFTER,
      [`${FOLDER}/v2/model.scad`]: BEFORE,
    },
    { [`${FOLDER}/v1`]: AFTER },
  );
  const reopened = await walkOutputs(again.list, {
    skip: runSearchSkip({ folder: FOLDER, newest: 2, startedAt: STARTED }),
  });
  assert.deepEqual(
    filesSince(reopened.entries, STARTED).map((entry) => entry.path),
    [`${FOLDER}/v1/design.zip`],
  );
});

test("the search leaves out the host's dot folders at the outputs root", async () => {
  const { list, listed } = tree({
    [`${OUTPUTS}/.tool-results/bash-3f9a1c.txt`]: AFTER,
    [`${OUTPUTS}/.browser-frames/frame.png`]: AFTER,
    [`${OUTPUTS}/stand/.cache/x.stl`]: AFTER,
  });
  const walked = await walkOutputs(list, {
    skip: runSearchSkip({ folder: FOLDER, newest: null, startedAt: STARTED }),
  });
  assert.ok(!listed.some((folder) => folder.includes("/.tool-results")));
  assert.deepEqual(
    filesSince(walked.entries, STARTED).map((entry) => entry.path),
    [`${OUTPUTS}/stand/.cache/x.stl`],
  );
  assert.equal(hostFolder(node(`${OUTPUTS}/.tool-results`, "directory")), true);
  assert.equal(hostFolder(node(`${OUTPUTS}/.notes`)), false);
  assert.equal(
    hostFolder(node(`${OUTPUTS}/a/.tool-results`, "directory")),
    false,
  );
  assert.equal(hostFolder(node(`${OUTPUTS}/tool-results`, "directory")), false);
});

test("a run whose files all went into existing versions only added to them", () => {
  const files = (...paths) => paths.map((path) => node(path));
  // An export of v1 and a check of v2.
  assert.deepEqual(
    addedTo(
      files(
        `${FOLDER}/v2/check.json`,
        `${FOLDER}/v1/design-v1.zip`,
        `${FOLDER}/v1/print/print.json`,
        `${FOLDER}/v1/views/shaded.png`,
      ),
      FOLDER,
      [1, 2],
    ),
    [1, 2],
  );
  // Nothing written, a file beside the versions, elsewhere, or in a version that does not exist.
  assert.equal(addedTo([], FOLDER, [1]), null);
  assert.equal(addedTo(files(`${FOLDER}/notes.txt`), FOLDER, [1]), null);
  assert.equal(addedTo(files(`${OUTPUTS}/design.zip`), FOLDER, [1]), null);
  assert.equal(addedTo(files(`${FOLDER}/v3/model.scad`), FOLDER, [1]), null);
  assert.equal(
    addedTo(
      files(`${FOLDER}/v1/design.zip`, `${OUTPUTS}/stand.zip`),
      FOLDER,
      [1],
    ),
    null,
  );
  // A render nested in a version's folder.
  assert.equal(addedTo(files(`${FOLDER}/v1/v2/model.scad`), FOLDER, [1]), null);
  // A file named like a version is still a file of v1.
  assert.deepEqual(addedTo(files(`${FOLDER}/v1/v2`), FOLDER, [1]), [1]);
});

test("a failed run_status is asked again unless the host will never answer it", () => {
  const failed = (status) => new Error(`Plugin action unavailable (${status})`);
  assert.equal(statusOf(failed(409)), 409);
  assert.equal(statusOf(new TypeError("Failed to fetch")), null);
  for (const status of [500, 502, 503, 504, 408, 429])
    assert.equal(runStatusFailure(failed(status)), "retry", String(status));
  assert.equal(runStatusFailure(new TypeError("Failed to fetch")), "retry");
  assert.equal(runStatusFailure(null), "retry");
  // The host's fetcher answers a 401 with its sign-in redirect and an error without a status.
  assert.equal(runStatusFailure(new Error("Unauthorized")), "retry");
  assert.equal(runStatusFailure(failed(409)), "accountChanged");
  for (const status of [400, 401, 403, 404, 413, 422])
    assert.equal(runStatusFailure(failed(status)), "gone", String(status));
});

test("a version without report.json is rendering during a run and stopped after it", () => {
  assert.equal(unreportedState(true), "rendering");
  assert.equal(unreportedState(false), "stopped");
});

test("the newest version shows unless the user picked an older one that still exists", () => {
  assert.equal(pickVersion([]), null);
  assert.equal(pickVersion([1, 2, 3]), 3);
  assert.equal(pickVersion([1, 2, 3], { selected: 1, follow: true }), 3);
  assert.equal(pickVersion([1, 2, 3], { selected: 1, follow: false }), 1);
  assert.equal(pickVersion([2, 3], { selected: 1, follow: false }), 3);
  assert.equal(pickVersion([1, 2], { selected: null, follow: false }), 2);
});

test("a failed run's notice gives the host's reason under its line, and after the step limit how to go on", () => {
  for (const locale of ["en-US", "zh-CN"]) {
    const t = strings(locale).runEnded;
    // The host's whole message (worker.py _recursion_capped_message): its
    // opening sentence is the notice's own line, which takes the limit it
    // names, and its closing sentence is said once, in the page's language.
    const cause =
      "The run stopped at its step limit (recursion_limit=1000) before finishing.";
    const capped = `${cause} Send a message to continue.`;
    const step = {
      status: "error",
      error: capped,
      stopReason: "recursion_capped",
    };
    const reached = t.cappedAt(1000);
    // Not "The run failed.": it reached the limit, and kept the version it made.
    assert.deepEqual(
      runEndedLines({ ...step, made: true }, t),
      [reached, t.kept],
      locale,
    );
    // No version made: nothing said to be kept, only the way on.
    for (const made of [false, undefined])
      assert.deepEqual(
        runEndedLines({ ...step, made }, t),
        [reached, t.continue],
        locale,
      );
    // Outputs it left unpresented stay in the host's words, a line of their own.
    const listed =
      "Created but not presented: /mnt/user-data/outputs/notes.md and 2 more.";
    assert.deepEqual(
      runEndedLines(
        { ...step, error: `${cause} ${listed} Send a message to continue.` },
        t,
      ),
      [reached, listed, t.continue],
    );
    // A host message that names no limit: the plain line, nothing repeated.
    assert.deepEqual(
      runEndedLines(
        {
          ...step,
          error:
            "The run stopped at its step limit before finishing. Send a message to continue.",
        },
        t,
      ),
      [t.capped, t.continue],
    );
    // A reason in other words (another host) stays under the plain line.
    assert.deepEqual(
      runEndedLines({ ...step, error: "Recursion limit of 25 reached" }, t),
      [t.capped, "Recursion limit of 25 reached", t.continue],
    );
    // Without the host's reason the way on is still said.
    assert.deepEqual(
      runEndedLines({ status: "error", stopReason: "recursion_capped" }, t),
      [t.capped, t.continue],
    );
    // Said once: the limit, and the host's English closing sentence, which is
    // gone in either language.
    for (const lines of [
      runEndedLines({ ...step, made: true }, t),
      runEndedLines(step, t),
    ]) {
      assert.equal(
        lines.filter((line) => line.includes("Send a message")).length,
        locale === "en-US" ? 1 : 0,
        locale,
      );
      assert.equal(
        lines.filter((line) => /step limit|步数上限/.test(line)).length,
        1,
        locale,
      );
    }
    // Any other failure: the reason as the host wrote it, nothing more.
    const delivery =
      "Artifact delivery incomplete: no produced output artifact was presented";
    for (const made of [false, true])
      assert.deepEqual(
        runEndedLines({ status: "error", error: `  ${delivery}\n`, made }, t),
        [t.error, delivery],
      );
    assert.deepEqual(
      runEndedLines(
        { status: "error", error: delivery, stopReason: "loop_capped" },
        t,
      ),
      [t.error, delivery],
    );
    // No reason (an older host, an empty or non-text one): the line alone.
    for (const error of [null, undefined, "", "   ", 7, { message: "x" }])
      assert.deepEqual(runEndedLines({ status: "error", error }, t), [t.error]);
    // A stopped run and a run that did not fail.
    assert.deepEqual(
      runEndedLines({ status: "interrupted", error: "cancelled" }, t),
      [t.interrupted],
    );
    for (const status of ["success", "running", undefined])
      assert.deepEqual(runEndedLines({ status, error: "x" }, t), []);
  }
  // Markup is returned as the text it is; a long reason is cut.
  const t = strings("en").runEnded;
  assert.deepEqual(runEndedLines({ status: "error", error: "<b>x</b>" }, t), [
    t.error,
    "<b>x</b>",
  ]);
  const [, cut] = runEndedLines(
    { status: "error", error: "y".repeat(MAX_REASON + 50) },
    t,
  );
  assert.equal(cut, `${"y".repeat(MAX_REASON)}...`);
});
