/** Decisions about runs and versions, kept pure so `node --test` covers them. */

import { FOLDER, filesByName } from "./files.js";

/** The one tree the host lets a page list: what the thread's runs wrote. */
export const OUTPUTS = "/mnt/user-data/outputs";
/** How far the search for a run's files goes: folder levels below OUTPUTS, and entries. */
export const WALK_DEPTH = 4;
export const WALK_ENTRIES = 200;
/** Folders listed at once by the search. */
const WALK_CONCURRENCY = 4;
/** A run's files the banner links at most; the rest are counted. */
export const MAX_RUN_FILES = 30;
const VERSION = /^v([1-9][0-9]{0,5})$/;
/** A render's report.json under OUTPUTS: `<folder>/v<N>/report.json`. */
const REPORT =
  /^\/mnt\/user-data\/(outputs(?:\/[^/]+)*)\/v([1-9][0-9]{0,5})\/report\.json$/;

const record = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** An ISO time in milliseconds, or null when it is missing or unreadable. */
export function timeOf(value) {
  const ms = typeof value === "string" ? Date.parse(value) : Number.NaN;
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Whether a prompt turn ended without a new version folder, so the preview did
 * not change: the model answered in text, asked a question, or its render
 * failed before cadkit made the folder. A stopped or failed run says so
 * already, and a resumed run may have rendered before the page listed.
 */
export function endedWithoutVersion(run, newest) {
  if (run?.kind !== "prompt") return false;
  if (run.stopped || run.state?.error) return false;
  return (newest ?? 0) <= (run.newestBefore ?? 0);
}

/**
 * Whether the run that started at `startedAt` made a version: "made" when the
 * newest version folder's model.scad (else its report.json) was written since,
 * "none" when it was not or there is no version, null while a run is active or
 * when a time is unknown. `newestEntries` is that folder's listing, null when
 * the design has no version.
 *
 * cadkit render copies model.scad into the new folder before anything else,
 * with a fresh time, so every version a run made has one. The folder's own
 * time says nothing: it moves whenever check, views, print or export add a
 * file to an older version.
 */
export function lastRunOutcome({
  newestEntries = null,
  startedAt,
  running = false,
} = {}) {
  if (running) return null;
  const start = timeOf(startedAt);
  if (start === null) return null;
  const files = filesByName(newestEntries ?? []);
  const marker = files.get("model.scad") ?? files.get("report.json");
  if (!marker) return "none";
  const written = timeOf(marker.modified_at);
  if (written === null) return null;
  return written >= start ? "made" : "none";
}

/**
 * The plain files among `entries` written since `startedAt`, by path, so the
 * banner can link what a run left. Entries are model-written: only plain paths
 * under OUTPUTS are kept.
 */
export function filesSince(entries, startedAt) {
  const start = timeOf(startedAt);
  if (start === null) return [];
  return (Array.isArray(entries) ? entries : [])
    .filter(
      (entry) =>
        entry?.kind === "file" &&
        typeof entry.path === "string" &&
        entry.path.startsWith(`${OUTPUTS}/`) &&
        (timeOf(entry.modified_at) ?? -Infinity) >= start,
    )
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/**
 * Renders among a run's files that went to a folder the page does not show:
 * each `<folder>/v<N>/report.json` outside the design folder's own versions,
 * as `{ folder, n }` with the folder relative to /mnt/user-data
 * ("outputs/stand"), newest first per folder.
 */
export function strayRenders(files, folder = FOLDER) {
  const found = new Map();
  for (const entry of Array.isArray(files) ? files : []) {
    const match = REPORT.exec(entry?.path ?? "");
    if (!match || `/mnt/user-data/${match[1]}` === folder) continue;
    const n = Number(match[2]);
    if (n > (found.get(match[1]) ?? 0)) found.set(match[1], n);
  }
  return [...found]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([where, n]) => ({ folder: where, n }));
}

/**
 * The search's filter: the design folder's versions other than the newest.
 * The page shows those already, and a design with many of them would use up
 * the search before it reached a folder the page does not show.
 */
export function olderVersions(folder, newest) {
  return (entry) => {
    if (entry?.kind !== "directory" || typeof entry.path !== "string")
      return false;
    const cut = entry.path.lastIndexOf("/");
    if (entry.path.slice(0, cut) !== folder) return false;
    const match = VERSION.exec(entry.path.slice(cut + 1));
    return !!match && Number(match[1]) !== newest;
  };
}

/**
 * Every entry under `root`, breadth first: `depth` folder levels and at most
 * `limit` entries, leaving out what `skip` says. `list(path)` resolves a
 * folder's entries, or null when it does not exist; any other error rejects.
 * Links and other kinds are kept but never entered. `truncated` says that a
 * limit stopped the search before it had seen everything.
 */
export async function walkOutputs(
  list,
  {
    root = OUTPUTS,
    skip = () => false,
    depth = WALK_DEPTH,
    limit = WALK_ENTRIES,
  } = {},
) {
  const entries = [];
  let truncated = false;
  let level = [root];
  for (let d = 0; d < depth && level.length && !truncated; d++) {
    const next = [];
    for (let i = 0; i < level.length && !truncated; i += WALK_CONCURRENCY) {
      const folders = level.slice(i, i + WALK_CONCURRENCY);
      const listings = await Promise.all(folders.map((path) => list(path)));
      folders.forEach((folder, k) => {
        for (const entry of Array.isArray(listings[k]) ? listings[k] : []) {
          if (truncated) return;
          if (
            !record(entry) ||
            typeof entry.name !== "string" ||
            entry.name.includes("/") ||
            entry.path !== `${folder}/${entry.name}` ||
            skip(entry)
          )
            continue;
          if (entries.length >= limit) {
            truncated = true;
            return;
          }
          entries.push(entry);
          if (entry.kind === "directory") next.push(entry.path);
        }
      });
    }
    level = next;
  }
  // Folders one level too deep to be listed may hold more.
  return { entries, truncated: truncated || level.length > 0 };
}

/**
 * A version folder without report.json: while a run is active cadkit may still
 * be rendering it; once none is, its render stopped before cadkit wrote the
 * report (an error, or the command's time limit killed it).
 */
export function unreportedState(running) {
  return running ? "rendering" : "stopped";
}

/**
 * The version to show after a listing: the newest while the user follows it
 * (the default, and after picking the newest), else the one they picked while
 * it still exists. Null when the design has no version yet.
 */
export function pickVersion(numbers, { selected = null, follow = true } = {}) {
  if (!numbers.length) return null;
  const newest = numbers[numbers.length - 1];
  if (follow || selected === null || !numbers.includes(selected)) return newest;
  return selected;
}
