/**
 * The two halves of "this chat remembers what it was running with".
 *
 * `thread-workflow.test.ts` covers the pure model; this covers the hook that
 * decides *when* to read and write it, which is where the bugs were:
 *
 * - a chat opened anywhere this browser had not been showed the app default
 *   instead of the model the conversation had been using, and
 * - a brand-new chat lost its selection the moment the backend assigned it a
 *   real thread id, because every per-conversation key is stored under that id
 *   and the draft was written under a client-side placeholder.
 */
import { beforeEach, describe, expect, rs, test } from "@rstest/core";
import { act, render } from "@testing-library/react";
import { useCallback, useRef, useState } from "react";

const patches = rs.hoisted(() => ({
  calls: [] as Array<{ threadId: string; metadata: Record<string, unknown> }>,
  fail: false,
}));

rs.mock("@/core/threads/api", () => ({
  patchThreadMetadata: async (
    threadId: string,
    metadata: Record<string, unknown>,
  ) => {
    patches.calls.push({ threadId, metadata });
    if (patches.fail) {
      throw new Error("gateway down");
    }
    return { thread_id: threadId, metadata };
  },
}));

const { useThreadWorkflowMemory } =
  await import("@/components/workspace/chats/use-thread-workflow-memory");
const {
  THREAD_WORKFLOW_METADATA_KEY,
  localSelectionWins: localWins,
  runModelSeed,
} = await import("@/core/threads/thread-workflow");
const { useThreadSettings } = await import("@/core/settings");
const { getThreadContextOverride } = await import("@/core/settings/local");

type Context = Record<string, unknown>;

let applied: Array<Record<string, string>> = [];
let promote: ((threadId: string, context: never) => void) | null = null;
let setContextExternally: ((context: Context) => void) | null = null;

function Harness({
  threadId,
  metadata,
  initialContext,
  isNewThread = false,
  runModelName = null,
  runsLoading = false,
  preferRunModel = false,
  localSelectionWins = false,
}: {
  threadId: string;
  metadata: Record<string, unknown> | null | undefined;
  initialContext: Context;
  isNewThread?: boolean;
  runModelName?: string | null;
  /** The runs list has not loaded, so the run's model is not known yet. */
  runsLoading?: boolean;
  preferRunModel?: boolean;
  /** This browser holds its own selection, so `applyWorkflow` declines. */
  localSelectionWins?: boolean;
}) {
  const [context, setContext] = useState<Context>(initialContext);
  setContextExternally = setContext;
  const { recordOnPromotion } = useThreadWorkflowMemory({
    threadId,
    isNewThread,
    isMock: false,
    metadata,
    runModelName: runsLoading ? undefined : runModelName,
    preferRunModel,
    context: context as never,
    // Like the chat routes: a seed is merged into the thread's own context,
    // unless the selection this browser holds wins.
    applyWorkflow: (workflow) => {
      if (localSelectionWins) {
        return false;
      }
      applied.push(workflow as Record<string, string>);
      setContext((current) => ({ ...current, ...workflow }));
      return true;
    },
  });
  promote = recordOnPromotion as (threadId: string, context: never) => void;
  return null;
}

beforeEach(() => {
  patches.calls = [];
  patches.fail = false;
  applied = [];
  promote = null;
  setContextExternally = null;
  window.localStorage.clear();
});

describe("seeding from the conversation's own record", () => {
  test("a chat this browser has never seen adopts its recorded selection", async () => {
    await act(async () => {
      render(
        <Harness
          threadId="thread-a"
          metadata={{
            [THREAD_WORKFLOW_METADATA_KEY]: {
              model_name: "claude-opus-5",
              mode: "ultra",
              subagent_model_name: "ollama:llama3",
            },
          }}
          initialContext={{}}
        />,
      );
    });

    expect(applied).toEqual([
      {
        model_name: "claude-opus-5",
        mode: "ultra",
        subagent_model_name: "ollama:llama3",
      },
    ]);
  });

  test("a chat with no record is left alone", async () => {
    await act(async () => {
      render(<Harness threadId="thread-a" metadata={{}} initialContext={{}} />);
    });

    expect(applied).toEqual([]);
  });

  test("metadata that has not loaded yet does not seed", async () => {
    // Seeding from `undefined` would read "no record" and permanently mark the
    // thread as seeded, so the real record would never be applied.
    await act(async () => {
      render(
        <Harness
          threadId="thread-a"
          metadata={undefined}
          initialContext={{}}
        />,
      );
    });

    expect(applied).toEqual([]);
    expect(patches.calls).toEqual([]);
  });
});

describe("seeding from the model the thread's runs used", () => {
  test("a chat with no record waits for its runs, then adopts their model", async () => {
    // Until the runs load, the composer holds the browser's default. Recording
    // that would write a model the conversation never ran on.
    let rerender: (ui: React.ReactElement) => void = () => undefined;
    await act(async () => {
      ({ rerender } = render(
        <Harness
          threadId="thread-a"
          metadata={{}}
          initialContext={{ model_name: "browser-default" }}
          runsLoading
        />,
      ));
    });
    await act(async () => {
      setContextExternally?.({ model_name: "browser-default", mode: "pro" });
    });
    expect(applied).toEqual([]);
    expect(patches.calls).toEqual([]);

    await act(async () => {
      rerender(
        <Harness
          threadId="thread-a"
          metadata={{}}
          initialContext={{}}
          runModelName="run-model"
        />,
      );
    });

    expect(applied).toEqual([{ model_name: "run-model" }]);
    expect(patches.calls).toEqual([
      {
        threadId: "thread-a",
        metadata: {
          [THREAD_WORKFLOW_METADATA_KEY]: {
            model_name: "run-model",
            mode: "pro",
          },
        },
      },
    ]);
  });

  test("an extension's thread waits for its runs even when it has a record", async () => {
    // The record may be the default an older build wrote onto the child.
    await act(async () => {
      render(
        <Harness
          threadId="child"
          metadata={{
            [THREAD_WORKFLOW_METADATA_KEY]: { model_name: "default-model" },
          }}
          initialContext={{ model_name: "browser-default" }}
          runsLoading
          preferRunModel
        />,
      );
    });

    expect(applied).toEqual([]);
    expect(patches.calls).toEqual([]);
  });

  test("an extension's thread with no model anywhere yet records nothing", async () => {
    let rerender: (ui: React.ReactElement) => void = () => undefined;
    await act(async () => {
      ({ rerender } = render(
        <Harness
          threadId="child"
          metadata={{}}
          initialContext={{ model_name: "browser-default" }}
          runModelName={null}
          preferRunModel
        />,
      ));
    });
    expect(patches.calls).toEqual([]);

    // Its run reports the model once assembled; that is what it adopts.
    await act(async () => {
      rerender(
        <Harness
          threadId="child"
          metadata={{}}
          initialContext={{}}
          runModelName="run-model"
          preferRunModel
        />,
      );
    });
    expect(applied).toEqual([{ model_name: "run-model" }]);
    expect(patches.calls.map((call) => call.metadata)).toEqual([
      { [THREAD_WORKFLOW_METADATA_KEY]: { model_name: "run-model" } },
    ]);
  });

  test("for an extension's thread the run's model beats a stale record, which is rewritten once", async () => {
    await act(async () => {
      render(
        <Harness
          threadId="child"
          metadata={{
            [THREAD_WORKFLOW_METADATA_KEY]: {
              model_name: "default-model",
              mode: "pro",
            },
          }}
          initialContext={{ model_name: "browser-default" }}
          runModelName="run-model"
          preferRunModel
        />,
      );
    });

    expect(applied).toEqual([{ model_name: "run-model", mode: "pro" }]);
    // One write, of the seed: never the browser's default the composer held
    // before the seed landed.
    expect(patches.calls).toEqual([
      {
        threadId: "child",
        metadata: {
          [THREAD_WORKFLOW_METADATA_KEY]: {
            model_name: "run-model",
            mode: "pro",
          },
        },
      },
    ]);

    await act(async () => {
      setContextExternally?.({ model_name: "run-model", mode: "pro" });
    });
    expect(patches.calls).toHaveLength(1);
  });

  test("an ordinary chat keeps its record over its last run's model", async () => {
    await act(async () => {
      render(
        <Harness
          threadId="thread-a"
          metadata={{
            [THREAD_WORKFLOW_METADATA_KEY]: { model_name: "recorded-model" },
          }}
          initialContext={{}}
          runModelName="one-turn-model"
        />,
      );
    });

    expect(applied).toEqual([{ model_name: "recorded-model" }]);
    expect(patches.calls).toEqual([]);
  });
});

describe("recording the selection back onto the conversation", () => {
  test("seeding on mount does not write the context the seed replaces", async () => {
    // Metadata already cached: the seed and the record effect run in the same
    // commit, and the record effect still sees the pre-seed context there.
    // Writing it, then the seed, sends two PATCHes that can land in either
    // order.
    await act(async () => {
      render(
        <Harness
          threadId="thread-a"
          metadata={{
            [THREAD_WORKFLOW_METADATA_KEY]: { model_name: "recorded-model" },
          }}
          initialContext={{ model_name: "browser-default" }}
        />,
      );
    });

    expect(applied).toEqual([{ model_name: "recorded-model" }]);
    expect(patches.calls).toEqual([]);
  });

  test("a local selection that wins over the record is recorded on mount", async () => {
    await act(async () => {
      render(
        <Harness
          threadId="thread-a"
          metadata={{
            [THREAD_WORKFLOW_METADATA_KEY]: { model_name: "recorded-model" },
          }}
          initialContext={{ model_name: "picked-here" }}
          localSelectionWins
        />,
      );
    });

    expect(patches.calls.map((call) => call.metadata)).toEqual([
      { [THREAD_WORKFLOW_METADATA_KEY]: { model_name: "picked-here" } },
    ]);
  });

  test("a change is written to the thread", async () => {
    await act(async () => {
      render(
        <Harness
          threadId="thread-a"
          metadata={{}}
          initialContext={{ model_name: "claude-opus-5" }}
        />,
      );
    });

    expect(patches.calls).toEqual([
      {
        threadId: "thread-a",
        metadata: {
          [THREAD_WORKFLOW_METADATA_KEY]: { model_name: "claude-opus-5" },
        },
      },
    ]);

    await act(async () => {
      setContextExternally?.({ model_name: "gpt-5", mode: "pro" });
    });

    expect(patches.calls).toHaveLength(2);
    expect(patches.calls[1]?.metadata).toEqual({
      [THREAD_WORKFLOW_METADATA_KEY]: { model_name: "gpt-5", mode: "pro" },
    });
  });

  test("re-reporting the same selection writes nothing", async () => {
    // The composer re-reports its context on every render pass that touches it.
    await act(async () => {
      render(
        <Harness
          threadId="thread-a"
          metadata={{
            [THREAD_WORKFLOW_METADATA_KEY]: { model_name: "claude-opus-5" },
          }}
          initialContext={{ model_name: "claude-opus-5" }}
        />,
      );
    });

    await act(async () => {
      setContextExternally?.({ model_name: "claude-opus-5" });
    });

    expect(patches.calls).toEqual([]);
  });

  test("a failed write is retried on the next change, not swallowed forever", async () => {
    patches.fail = true;
    await act(async () => {
      render(
        <Harness
          threadId="thread-a"
          metadata={{}}
          initialContext={{ model_name: "claude-opus-5" }}
        />,
      );
    });
    expect(patches.calls).toHaveLength(1);

    patches.fail = false;
    await act(async () => {
      setContextExternally?.({ model_name: "claude-opus-5" });
    });

    // Same selection, but the last write never landed, so it is sent again
    // rather than being suppressed as "already stored".
    expect(patches.calls).toHaveLength(2);
  });
});

describe("a new chat becoming real", () => {
  test("the draft's selection is recorded under the id the backend assigned", async () => {
    await act(async () => {
      render(
        <Harness
          threadId="client-placeholder"
          metadata={undefined}
          initialContext={{ model_name: "claude-opus-5", mode: "ultra" }}
          isNewThread
        />,
      );
    });
    // Nothing is written for a chat the backend does not have yet.
    expect(patches.calls).toEqual([]);

    await act(async () => {
      promote?.("real-thread-id", {
        model_name: "claude-opus-5",
        mode: "ultra",
      } as never);
    });

    expect(patches.calls).toEqual([
      {
        threadId: "real-thread-id",
        metadata: {
          [THREAD_WORKFLOW_METADATA_KEY]: {
            model_name: "claude-opus-5",
            mode: "ultra",
          },
        },
      },
    ]);
  });

  test("a draft with nothing selected records nothing", async () => {
    await act(async () => {
      render(
        <Harness
          threadId="client-placeholder"
          metadata={undefined}
          initialContext={{}}
          isNewThread
        />,
      );
    });

    await act(async () => {
      promote?.("real-thread-id", {} as never);
    });

    expect(patches.calls).toEqual([]);
  });
});

describe("an extension's thread the user has run from the composer", () => {
  const BY_EXTENSION = {
    deerflow_origin: { kind: "extension", namespace: "community.workflows" },
  };
  let shown: string | undefined;

  /**
   * Wired as the chat routes are: the real per-thread settings store, the
   * real `localSelectionWins` and `runModelSeed` over the runs list.
   */
  function Chat({
    threadId,
    runs,
  }: {
    threadId: string;
    runs: { model_name: string; metadata: Record<string, unknown> }[];
  }) {
    const [settings, setSettings] = useThreadSettings(threadId);
    const settingsRef = useRef(settings);
    settingsRef.current = settings;
    shown = settings.context.model_name;
    useThreadWorkflowMemory({
      threadId,
      isNewThread: false,
      isMock: false,
      metadata: {
        ...BY_EXTENSION,
        [THREAD_WORKFLOW_METADATA_KEY]: {
          model_name: "conversation-model",
          mode: "pro",
        },
      },
      ...runModelSeed({ runs, failed: false, extensionThread: true }),
      context: settings.context,
      applyWorkflow: useCallback(
        (workflow, recorded) => {
          if (
            localWins(getThreadContextOverride(threadId), workflow, recorded)
          ) {
            return false;
          }
          setSettings("context", {
            ...settingsRef.current.context,
            ...workflow,
          } as typeof settingsRef.current.context);
          return true;
        },
        [setSettings, threadId],
      ),
    });
    return null;
  }

  test("a one-turn model on its newest run never becomes its selection", async () => {
    // The user picked conversation-model in the child (the composer wrote the
    // override and the record), then sent one turn on one-turn-model.
    window.localStorage.setItem(
      "deerflow.thread-context.child-one-turn",
      JSON.stringify({ model_name: "conversation-model", mode: "pro" }),
    );
    await act(async () => {
      render(
        <Chat
          threadId="child-one-turn"
          runs={[
            { model_name: "one-turn-model", metadata: {} },
            { model_name: "step-model", metadata: BY_EXTENSION },
          ]}
        />,
      );
    });

    expect(shown).toBe("conversation-model");
    expect(patches.calls).toEqual([]);
  });

  test("a run the extension started after the user's still shows its model", async () => {
    window.localStorage.setItem(
      "deerflow.thread-context.child-rerun",
      JSON.stringify({ model_name: "conversation-model", mode: "pro" }),
    );
    await act(async () => {
      render(
        <Chat
          threadId="child-rerun"
          runs={[
            { model_name: "step-model", metadata: BY_EXTENSION },
            { model_name: "conversation-model", metadata: {} },
          ]}
        />,
      );
    });

    expect(shown).toBe("step-model");
    expect(
      patches.calls.map(
        (call) =>
          (
            call.metadata[THREAD_WORKFLOW_METADATA_KEY] as {
              model_name: string;
            }
          ).model_name,
      ),
    ).toEqual(["step-model"]);
  });
});
