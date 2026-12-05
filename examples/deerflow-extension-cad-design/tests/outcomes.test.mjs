import assert from "node:assert/strict";
import test from "node:test";

import { FOLDER } from "../ui/files.js";
import {
  MAX_RUN_FILES,
  OUTPUTS,
  WALK_DEPTH,
  WALK_ENTRIES,
  endedWithoutVersion,
  filesSince,
  lastRunOutcome,
  olderVersions,
  pickVersion,
  strayRenders,
  timeOf,
  unreportedState,
  walkOutputs,
} from "../ui/outcomes.js";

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

/** A thread's outputs as the host lists them: one folder's children, or null. */
function tree(paths) {
  const nodes = new Map();
  for (const [path, modified] of Object.entries(paths)) {
    nodes.set(path, node(path, "file", modified));
    for (let cut = path.lastIndexOf("/"); cut > OUTPUTS.length; ) {
      const folder = path.slice(0, cut);
      if (!nodes.has(folder)) nodes.set(folder, node(folder, "directory"));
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
