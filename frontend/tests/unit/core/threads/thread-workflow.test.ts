/**
 * A conversation remembers what it was running with.
 *
 * The per-thread selection in `localStorage` keeps two open chats independent,
 * but it only knows the conversations *this browser* has touched — so anywhere
 * else the selection fell back to the app default and an older chat opened on
 * whichever model happened to be selected last. Recording it on the thread
 * makes it a property of the conversation instead.
 *
 * The properties below are the ones that are silent when broken: a read that
 * half-succeeds would partly override the user's live selection, a change
 * detector that is too eager would PATCH on every render, and a patch that
 * merges instead of replacing would leave a stale subagent model behind for a
 * chat that has left Ultra mode.
 */
import { describe, expect, test } from "@rstest/core";

import {
  THREAD_WORKFLOW_METADATA_KEY,
  buildThreadWorkflowPatch,
  latestRunModelName,
  localSelectionWins,
  readThreadWorkflow,
  runModelSeed,
  seedThreadWorkflow,
  workflowChanged,
  workflowOfContext,
} from "@/core/threads/thread-workflow";

const FULL = {
  model_name: "claude-opus-5",
  subagent_model_name: "ollama:llama3",
  subagent_models: { coder: "claude-opus-5", "test-runner": "ollama:llama3" },
  mode: "ultra",
  reasoning_effort: "high",
};

describe("readThreadWorkflow", () => {
  test("reads a recorded selection", () => {
    expect(
      readThreadWorkflow({ [THREAD_WORKFLOW_METADATA_KEY]: FULL }),
    ).toEqual(FULL);
  });

  test("a thread that never recorded one reports null", () => {
    // Null, not `{}` — "nothing recorded" has to be distinguishable from "an
    // empty selection", because only the first leaves the user's choice alone.
    expect(readThreadWorkflow({})).toBeNull();
    expect(readThreadWorkflow(null)).toBeNull();
    expect(readThreadWorkflow(undefined)).toBeNull();
  });

  test("drops unrecognized and non-string fields rather than failing", () => {
    expect(
      readThreadWorkflow({
        [THREAD_WORKFLOW_METADATA_KEY]: {
          model_name: "claude-opus-5",
          mode: 5,
          api_key: "sk-live-secret",
          reasoning_effort: "",
          subagent_models: { coder: 5 },
        },
      }),
    ).toEqual({ model_name: "claude-opus-5" });
  });

  test("a non-object entry reports null", () => {
    expect(
      readThreadWorkflow({ [THREAD_WORKFLOW_METADATA_KEY]: "claude-opus-5" }),
    ).toBeNull();
    expect(
      readThreadWorkflow({ [THREAD_WORKFLOW_METADATA_KEY]: ["claude-opus-5"] }),
    ).toBeNull();
  });
});

describe("workflowOfContext", () => {
  test("keeps only the workflow fields", () => {
    expect(
      workflowOfContext({
        ...FULL,
        // Per-conversation, but about how the *next* turn runs rather than what
        // this conversation is — so deliberately not recorded.
        internet_enabled: false,
        democracy_participants: ["a", "b"],
      } as Parameters<typeof workflowOfContext>[0]),
    ).toEqual(FULL);
  });

  test("an empty context records nothing", () => {
    expect(workflowOfContext({})).toEqual({});
  });
});

describe("workflowChanged", () => {
  test("an unrecorded thread with a real selection is a change", () => {
    expect(workflowChanged(null, { model_name: "claude-opus-5" })).toBe(true);
  });

  test("the same selection is not a change", () => {
    // The composer re-reports its context on every render pass that touches it;
    // without this the chat would PATCH its own metadata continuously.
    expect(workflowChanged(FULL, { ...FULL })).toBe(false);
    // The model per kind is an object: a rebuilt but equal one, as every read of
    // storage or metadata returns, must not PATCH the thread again.
    expect(
      workflowChanged(FULL, {
        ...FULL,
        subagent_models: {
          "test-runner": "ollama:llama3",
          coder: "claude-opus-5",
        },
      }),
    ).toBe(false);
  });

  test("key order is not a change", () => {
    expect(
      workflowChanged(FULL, {
        reasoning_effort: "high",
        mode: "ultra",
        subagent_models: { ...FULL.subagent_models },
        subagent_model_name: "ollama:llama3",
        model_name: "claude-opus-5",
      }),
    ).toBe(false);
  });

  test("a different model, mode or subagent model is a change", () => {
    expect(workflowChanged(FULL, { ...FULL, model_name: "gpt-5" })).toBe(true);
    expect(workflowChanged(FULL, { ...FULL, mode: "flash" })).toBe(true);
    expect(
      workflowChanged(FULL, {
        ...FULL,
        subagent_model_name: "claude-haiku-4-5",
      }),
    ).toBe(true);
    expect(
      workflowChanged(FULL, {
        ...FULL,
        subagent_models: { coder: "claude-opus-5" },
      }),
    ).toBe(true);
  });

  test("a dropped field is a change", () => {
    // Leaving Ultra mode drops the subagent model, and the record has to follow.
    const withoutSubagent = { ...FULL, subagent_model_name: undefined };
    delete withoutSubagent.subagent_model_name;
    expect(workflowChanged(FULL, withoutSubagent)).toBe(true);
  });

  test("an empty selection never triggers a write", () => {
    // A chat whose models have not resolved yet reports nothing; writing that
    // would erase a real recorded selection on every cold open.
    expect(workflowChanged(FULL, {})).toBe(false);
    expect(workflowChanged(null, {})).toBe(false);
  });
});

describe("buildThreadWorkflowPatch", () => {
  test("replaces the whole object rather than merging", () => {
    // A conversation that leaves Ultra mode must lose its subagent model; a
    // merge would leave the stale one to be read back as its choice.
    expect(buildThreadWorkflowPatch({ model_name: "gpt-5" })).toEqual({
      [THREAD_WORKFLOW_METADATA_KEY]: { model_name: "gpt-5" },
    });
  });
});

describe("latestRunModelName", () => {
  test("runs that have not loaded are undefined, not null", () => {
    // Undefined lets the seed wait; null would let it decide on a default.
    expect(latestRunModelName(undefined)).toBeUndefined();
    expect(latestRunModelName([])).toBeNull();
  });

  test("takes the newest run, the list being newest first", () => {
    expect(
      latestRunModelName([
        { model_name: "newest-model" },
        { model_name: "older-model" },
      ]),
    ).toBe("newest-model");
  });

  test("skips a run that recorded no model", () => {
    // A run refused before admission, or stored before the field existed.
    expect(
      latestRunModelName([
        { model_name: null },
        {},
        { model_name: "  " },
        { model_name: 7 },
        { model_name: "older-model" },
      ]),
    ).toBe("older-model");
    expect(latestRunModelName([{ model_name: null }])).toBeNull();
  });
});

describe("runModelSeed", () => {
  const BY_EXTENSION = {
    deerflow_origin: { kind: "extension", namespace: "community.workflows" },
  };
  const seed = (
    runs: { model_name?: unknown; metadata?: unknown }[] | undefined,
    extensionThread = true,
  ) => runModelSeed({ runs, failed: false, extensionThread });

  test("an ordinary chat reads its newest run and never prefers it", () => {
    expect(seed([{ model_name: "run-model" }], false)).toEqual({
      runModelName: "run-model",
      preferRunModel: false,
    });
    expect(seed(undefined, false)).toEqual({
      runModelName: undefined,
      preferRunModel: false,
    });
  });

  test("an extension's thread prefers the model of the run the extension started", () => {
    expect(seed(undefined)).toEqual({
      runModelName: undefined,
      preferRunModel: true,
    });
    expect(
      seed([
        { model_name: null, metadata: BY_EXTENSION },
        { model_name: "step-model", metadata: BY_EXTENSION },
      ]),
    ).toEqual({ runModelName: "step-model", preferRunModel: true });
    expect(seed([])).toEqual({ runModelName: null, preferRunModel: true });
  });

  test("once the user runs an extension's thread, its record wins again", () => {
    // A one-turn model choice: the user's run is newest and ran another model.
    expect(
      seed([
        { model_name: "one-turn-model", metadata: {} },
        { model_name: "step-model", metadata: BY_EXTENSION },
      ]),
    ).toEqual({ runModelName: "one-turn-model", preferRunModel: false });
    // The extension ran it again after the user: its run wins again.
    expect(
      seed([
        { model_name: "step-model", metadata: BY_EXTENSION },
        { model_name: "one-turn-model" },
      ]),
    ).toEqual({ runModelName: "step-model", preferRunModel: true });
  });

  test("a failed read is no run model, so the seed does not wait forever", () => {
    expect(
      runModelSeed({ runs: undefined, failed: true, extensionThread: true }),
    ).toEqual({ runModelName: null, preferRunModel: true });
    expect(
      runModelSeed({ runs: undefined, failed: true, extensionThread: false }),
    ).toEqual({ runModelName: null, preferRunModel: false });
  });
});

describe("seedThreadWorkflow", () => {
  const RECORDED = { model_name: "recorded-model", mode: "pro" };

  test("an ordinary chat keeps its record, loaded runs or not", () => {
    for (const runModelName of [undefined, null, "run-model"]) {
      expect(
        seedThreadWorkflow({
          recorded: RECORDED,
          runModelName,
          preferRunModel: false,
        }),
      ).toEqual(RECORDED);
    }
  });

  test("a chat with no record waits for its runs, then adopts their model", () => {
    const seed = (runModelName: string | null | undefined) =>
      seedThreadWorkflow({
        recorded: null,
        runModelName,
        preferRunModel: false,
      });
    expect(seed(undefined)).toBeUndefined();
    expect(seed("run-model")).toEqual({ model_name: "run-model" });
    expect(seed(null)).toBeNull();
  });

  test("for an extension's thread the run's model wins over the record", () => {
    const seed = (
      recorded: typeof RECORDED | null,
      runModelName: string | null | undefined,
    ) => seedThreadWorkflow({ recorded, runModelName, preferRunModel: true });
    // Even with a record, it waits for the runs: the record may be wrong.
    expect(seed(RECORDED, undefined)).toBeUndefined();
    expect(seed(RECORDED, "run-model")).toEqual({
      model_name: "run-model",
      mode: "pro",
    });
    expect(seed(null, "run-model")).toEqual({ model_name: "run-model" });
    expect(seed(RECORDED, null)).toEqual(RECORDED);
    // Nothing to show yet: wait, rather than record the browser's default.
    expect(seed(null, null)).toBeUndefined();
  });
});

describe("localSelectionWins", () => {
  const STALE = { model_name: "default-model" };
  const RUN = { model_name: "run-model" };

  test("no local selection, or only a monitor choice, never wins", () => {
    expect(localSelectionWins({}, RUN, null)).toBe(false);
    expect(
      localSelectionWins({ deviation_monitor: { enabled: true } }, RUN, STALE),
    ).toBe(false);
  });

  test("a local selection wins over a seed that keeps the record", () => {
    expect(localSelectionWins({ model_name: "picked" }, STALE, STALE)).toBe(
      true,
    );
    expect(localSelectionWins({ model_name: "picked" }, RUN, null)).toBe(true);
  });

  test("a local selection the user changed wins over the run's model", () => {
    expect(localSelectionWins({ model_name: "picked" }, RUN, STALE)).toBe(true);
  });

  test("a local copy of the stale record the run's model replaces does not", () => {
    // An older build seeded the child's local selection from the default it
    // had recorded on the thread; that copy is not anyone's choice.
    expect(
      localSelectionWins(
        { model_name: "default-model", mode: "pro" },
        RUN,
        STALE,
      ),
    ).toBe(false);
  });
});
