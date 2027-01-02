/**
 * What a conversation was last run with, recorded on the conversation itself.
 *
 * The per-thread model / subagent model / mode / reasoning effort already live
 * in `localStorage` (see `core/settings/local.ts`), which is what keeps two open
 * chats independent. But `localStorage` cannot answer the question the user
 * actually asks — *"what was this chat using?"* — because it only knows about
 * conversations **this browser** has touched, under **this origin**, since the
 * last time site data was cleared. Everywhere else the selection silently fell
 * back to the app default, so opening an old conversation showed whichever model
 * happened to be selected last rather than the one it had been talking to.
 *
 * So the selection is also written onto the thread's own metadata. That makes it
 * a property of the conversation rather than of the browser: it survives a
 * restart, follows the user to their phone, and is what a freshly-opened chat
 * reads before it decides which model to show.
 *
 * The local store stays the fast path — it is read synchronously during render,
 * while metadata arrives with a fetch — so this is a *seed*, not a replacement:
 * a thread with a local selection keeps it.
 */

import type { LocalSettings } from "@/core/settings/local";
import {
  readSubagentModels,
  sameSubagentModels,
  type SubagentModels,
} from "@/core/subagents/kind-models";

import { holdsWorkflowSelection } from "./deviation-monitor";
import { DEERFLOW_ORIGIN_KEY } from "./origin";

/** Thread-metadata key holding the conversation's own workflow selection. */
export const THREAD_WORKFLOW_METADATA_KEY = "deerflow_workflow";

/**
 * The fields recorded. Deliberately the workflow ones only: what model answered,
 * which mode it answered in, how hard it was told to think, and — in Ultra mode
 * — which models its subagents used. Not the internet switch or the Democracy
 * roster, which are about how the *next* turn should run rather than what this
 * conversation is.
 */
export type ThreadWorkflow = {
  model_name?: string;
  subagent_model_name?: string;
  subagent_models?: SubagentModels;
  mode?: string;
  reasoning_effort?: string;
};

const WORKFLOW_TEXT_FIELDS = [
  "model_name",
  "subagent_model_name",
  "mode",
  "reasoning_effort",
] as const;

type ThreadMetadata = Record<string, unknown> | null | undefined;

/**
 * Read the workflow off thread metadata.
 *
 * Metadata is a free-form bag that other writers share, and older threads have
 * no entry at all, so anything unrecognized degrades to `null` ("this
 * conversation has not recorded one") rather than to a partly-filled object
 * that would half-override the user's current selection.
 */
export function readThreadWorkflow(
  metadata: ThreadMetadata,
): ThreadWorkflow | null {
  const raw = metadata?.[THREAD_WORKFLOW_METADATA_KEY];
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }
  const workflow = pickWorkflow(raw as Record<string, unknown>);
  return Object.keys(workflow).length > 0 ? workflow : null;
}

/** Narrow a live context down to the fields worth recording. */
export function workflowOfContext(
  context: Partial<LocalSettings["context"]>,
): ThreadWorkflow {
  return pickWorkflow(context);
}

function pickWorkflow(source: Record<string, unknown>): ThreadWorkflow {
  const workflow: ThreadWorkflow = {};
  for (const field of WORKFLOW_TEXT_FIELDS) {
    const value = source[field];
    if (typeof value === "string" && value.length > 0) {
      workflow[field] = value;
    }
  }
  const subagentModels = readSubagentModels(source.subagent_models);
  if (subagentModels) {
    workflow.subagent_models = subagentModels;
  }
  return workflow;
}

/**
 * Whether `next` says something `stored` does not.
 *
 * The composer re-reports its context on every render pass that touches it, so
 * without this the chat would PATCH its own metadata continuously. Equality is
 * checked field by field rather than by serializing, because key order is not
 * meaningful and a reordered-but-identical object is not a change.
 */
export function workflowChanged(
  stored: ThreadWorkflow | null,
  next: ThreadWorkflow,
): boolean {
  if (Object.keys(next).length === 0) {
    return false;
  }
  if (stored === null) {
    return true;
  }
  return (
    WORKFLOW_TEXT_FIELDS.some((field) => stored[field] !== next[field]) ||
    !sameSubagentModels(stored.subagent_models, next.subagent_models)
  );
}

/**
 * The metadata patch that records `workflow`.
 *
 * A whole-object replace, not a merge: a conversation that leaves Ultra mode
 * must *lose* its subagent model, and a merge would leave the stale one behind
 * to be read back as this conversation's choice.
 */
export function buildThreadWorkflowPatch(
  workflow: ThreadWorkflow,
): Record<string, unknown> {
  return { [THREAD_WORKFLOW_METADATA_KEY]: workflow };
}

/**
 * The model the conversation's newest run used (`RunRecord.model_name`, the
 * effective model the worker stored after assembly).
 *
 * `undefined` means the runs have not loaded, so a caller can wait rather than
 * decide on a default; `null` means no run reports one (a run refused before
 * admission, or one stored before the field existed). The list is newest
 * first, and a run without a model is skipped rather than ending the search.
 */
export function latestRunModelName(
  runs: readonly { model_name?: unknown }[] | undefined,
): string | null | undefined {
  if (runs === undefined) {
    return undefined;
  }
  for (const run of runs) {
    if (typeof run.model_name === "string" && run.model_name.trim()) {
      return run.model_name.trim();
    }
  }
  return null;
}

/** A run as the runs list returns it, for the fields the seed reads. */
type RunForSeed = { model_name?: unknown; metadata?: unknown };

/** Whether an extension started the run: its server-owned origin says so. */
function startedByExtension(run: RunForSeed): boolean {
  const metadata = run.metadata;
  if (typeof metadata !== "object" || metadata === null) {
    return false;
  }
  const origin: unknown = Reflect.get(metadata, DEERFLOW_ORIGIN_KEY);
  return (
    typeof origin === "object" &&
    origin !== null &&
    Reflect.get(origin, "kind") === "extension"
  );
}

/**
 * What `seedThreadWorkflow` reads from an opening conversation's runs.
 *
 * A thread an extension created takes the model of the newest run the
 * extension started, and that model beats the record. Once the user has run
 * the thread from the composer since, it is a conversation like any other:
 * its record (what the composer wrote) wins, and a model the user picked for
 * one turn never becomes its selection. `failed` is a runs read that failed,
 * which reads as "no run model" so the seed does not wait forever.
 */
export function runModelSeed({
  runs,
  failed,
  extensionThread,
}: {
  runs: readonly RunForSeed[] | undefined;
  failed: boolean;
  extensionThread: boolean;
}): { runModelName: string | null | undefined; preferRunModel: boolean } {
  if (failed) {
    return { runModelName: null, preferRunModel: extensionThread };
  }
  if (!extensionThread || runs === undefined) {
    return {
      runModelName: latestRunModelName(runs),
      preferRunModel: extensionThread,
    };
  }
  for (const run of runs) {
    if (!startedByExtension(run)) {
      // The user ran it from the composer after the extension's last run.
      return { runModelName: latestRunModelName(runs), preferRunModel: false };
    }
    const modelName = latestRunModelName([run]);
    if (modelName) {
      return { runModelName: modelName, preferRunModel: true };
    }
  }
  return { runModelName: null, preferRunModel: true };
}

/**
 * What an opening conversation adopts, from its own record and its newest
 * run's model. `undefined` means "wait": what it needs has not loaded yet.
 *
 * - An ordinary chat keeps its record: a model picked for one turn would make
 *   "the last run" misreport the conversation's selection. Without a record it
 *   adopts the model its last run used, which beats the browser's default.
 * - A thread an extension created and the user has not run since
 *   (`preferRunModel`, see `runModelSeed`) was never shown in a composer, so
 *   its run is the only witness of its model, and a record on it may be a
 *   default an older build wrote there. The run's model wins over the record;
 *   with neither, it waits, so the browser's default is never recorded as
 *   what the child ran on.
 */
export function seedThreadWorkflow({
  recorded,
  runModelName,
  preferRunModel,
}: {
  recorded: ThreadWorkflow | null;
  runModelName: string | null | undefined;
  preferRunModel: boolean;
}): ThreadWorkflow | null | undefined {
  if (preferRunModel) {
    if (runModelName === undefined) {
      return undefined;
    }
    if (runModelName) {
      return { ...(recorded ?? {}), model_name: runModelName };
    }
    return recorded ?? undefined;
  }
  if (recorded !== null) {
    return recorded;
  }
  if (runModelName === undefined) {
    return undefined;
  }
  return runModelName ? { model_name: runModelName } : null;
}

/**
 * Whether the selection this browser holds for a thread wins over `seed`.
 *
 * A local selection is what the user is looking at, so it normally wins. The
 * exception is a local model that only copies the record `seed` replaces: an
 * older build seeded a child thread's local selection from a default it had
 * recorded on the thread, and that copy is not a choice anyone made.
 */
export function localSelectionWins(
  override: Record<string, unknown>,
  seed: ThreadWorkflow,
  recorded: ThreadWorkflow | null,
): boolean {
  if (!holdsWorkflowSelection(override)) {
    return false;
  }
  const replaced = recorded?.model_name;
  return (
    replaced === undefined ||
    seed.model_name === replaced ||
    override.model_name !== replaced
  );
}
