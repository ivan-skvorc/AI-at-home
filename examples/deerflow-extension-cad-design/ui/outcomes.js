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

/** The most of the host's reason for a failed run the notice shows (run_status cuts at the same length). */
export const MAX_REASON = 2000;

/**
 * The sentence the host ends every step-limit error with (the worker's
 * `_recursion_capped_message`). The notice says it in the page's language
 * instead, so it is said once.
 */
const HOST_CONTINUE = /\s*Send a message to continue\.$/;

/**
 * The sentence the host opens every step-limit error with (the worker's
 * `_recursion_capped_message`), and the limit it names when it names one. The
 * notice's own line says the same, so the sentence is folded into it, its
 * number included; anything after it (the outputs the run left unpresented)
 * stays a line of its own. backend/tests/test_bundled_cad_design_extension.py
 * matches it against the worker's real messages.
 */
export const HOST_CAPPED =
  /^The run stopped at its step limit(?: \(recursion_limit=(\d{1,10})\))? before finishing\.\s*/;

/**
 * The design notice's lines for a run that ended with `status`, from
 * run_status: [] for one that neither failed nor was stopped. A failed run's
 * line is followed by the host's reason (`error`, the text the chat shows),
 * for the page to show as text, never as markup. A run the step limit stopped
 * did not fail: its line says it reached the limit, and how many steps that
 * was when the host's reason says, then the rest of that reason, then how to
 * go on, and that what it rendered is kept only when it `made` a version.
 * `t` is the locale's `runEnded` strings.
 */
export function runEndedLines(
  { status, error = null, stopReason = null, made = false },
  t,
) {
  if (status === "interrupted") return [t.interrupted];
  if (status !== "error") return [];
  const capped = stopReason === "recursion_capped";
  let headline = capped ? t.capped : t.error;
  let reason = typeof error === "string" ? error.trim() : "";
  if (capped) {
    reason = reason.replace(HOST_CONTINUE, "");
    const sentence = HOST_CAPPED.exec(reason);
    if (sentence) {
      if (sentence[1]) headline = t.cappedAt(Number(sentence[1]));
      reason = reason.slice(sentence[0].length);
    }
  }
  const lines = [headline];
  if (reason)
    lines.push(
      reason.length > MAX_REASON ? `${reason.slice(0, MAX_REASON)}...` : reason,
    );
  if (capped) lines.push(made ? t.kept : t.continue);
  return lines;
}

/**
 * Whether the run that started at `startedAt` made a version: "made" when the
 * newest version folder's working file (model.scad, a CadQuery design's
 * model.py or a SolidCraft design's model.json; else its report.json) was written since,
 * "none" when it was not or there is no version, null while a run is active or
 * when a time is unknown. `newestEntries` is that folder's listing, null when
 * the design has no version.
 *
 * cadkit render copies the working file into the new folder before anything else,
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
  const marker =
    files.get("model.scad") ??
    files.get("model.py") ??
    files.get("model.json") ??
    files.get("report.json");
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
 * The search's filter for the design folder's versions: it skips a version
 * other than the newest, unless the page shows it (`keep`) or the folder's own
 * time is at or after `since`, the run's start. The page shows those versions
 * already, and a design with many of them would use up the search before it
 * reached a folder the page does not show. A run that exported, checked or
 * rendered into an older version added a file or a folder to it, which moves
 * the folder's time, so that version is searched.
 */
export function olderVersions(
  folder,
  newest,
  { keep = null, since = null } = {},
) {
  const start = timeOf(since);
  return (entry) => {
    if (entry?.kind !== "directory" || typeof entry.path !== "string")
      return false;
    const cut = entry.path.lastIndexOf("/");
    if (entry.path.slice(0, cut) !== folder) return false;
    const match = VERSION.exec(entry.path.slice(cut + 1));
    if (!match) return false;
    const n = Number(match[1]);
    if (n === newest || n === keep) return false;
    const changed = timeOf(entry.modified_at);
    return start === null || changed === null || changed < start;
  };
}

/**
 * A folder at the outputs root whose name starts with a dot is the host's own
 * (`.tool-results` holds long tool outputs, `.browser-frames` the browser's
 * frames): process output the model reads back, never a file the run made.
 */
export function hostFolder(entry) {
  return (
    entry?.kind === "directory" &&
    typeof entry.name === "string" &&
    entry.name.startsWith(".") &&
    entry.path === `${OUTPUTS}/${entry.name}`
  );
}

/**
 * What the search after a run that made no version leaves out: the host's
 * folders, and the design's older versions that the run did not change and
 * the page does not show (olderVersions).
 */
export function runSearchSkip({ folder, newest, shown = null, startedAt }) {
  const older = olderVersions(folder, newest, {
    keep: shown,
    since: startedAt,
  });
  return (entry) => hostFolder(entry) || older(entry);
}

/**
 * The design's versions a run's files all went into, oldest first: a run that
 * exported, checked, drew views of or laid out versions it did not make, so it
 * did what was asked without a new version. Null when it wrote nothing, wrote
 * anything outside an existing version folder of `folder`, or rendered into a
 * version's folder (`<folder>/v<N>/v<M>/...`, a stray render).
 */
export function addedTo(files, folder, versions) {
  const list = Array.isArray(files) ? files : [];
  if (!list.length) return null;
  const known = new Set(Array.isArray(versions) ? versions : []);
  const found = new Set();
  for (const entry of list) {
    const path = typeof entry?.path === "string" ? entry.path : "";
    if (!path.startsWith(`${folder}/`)) return null;
    const [top, next, ...rest] = path.slice(folder.length + 1).split("/");
    const match = VERSION.exec(top);
    if (!match || !known.has(Number(match[1])) || next === undefined)
      return null;
    if (rest.length && VERSION.test(next)) return null;
    found.add(Number(match[1]));
  }
  return [...found].sort((a, b) => a - b);
}

/** The HTTP status in the host's error ("Plugin action unavailable (409)"), or null. */
export function statusOf(error) {
  const match = /\((\d{3})\)/.exec(String(error?.message ?? ""));
  return match ? Number(match[1]) : null;
}

/**
 * What a failed run_status means for following the run. "retry": a 5xx, a
 * timeout (408), a rate limit (429) or no status at all (the network, or the
 * host's own sign-in redirect on a 401, which leaves the page), where asking
 * again may succeed. "accountChanged" (409, the plugin route's answer once
 * another account signed in on this browser): no ask succeeds until the page
 * is reloaded. "gone": any other 4xx, a run the host refuses (403) or does
 * not know (404), or a request it rejects.
 */
export function runStatusFailure(error) {
  const status = statusOf(error);
  if (status === 409) return "accountChanged";
  if (status === null || status === 408 || status === 429 || status >= 500)
    return "retry";
  return status >= 400 ? "gone" : "retry";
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
