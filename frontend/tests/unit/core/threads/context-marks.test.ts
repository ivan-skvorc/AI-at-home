import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import type { Message } from "@langchain/langgraph-sdk";
import { describe, expect, it } from "@rstest/core";

import {
  latestCompactions,
  placeContextMarks,
  readContextCompactions,
  type ContextCompaction,
} from "@/core/threads/context-marks";
import {
  hasRenderedThreadStateUpdate,
  reduceThreadStateUpdates,
} from "@/core/threads/stream-state";
import type { AgentThreadState } from "@/core/threads/types";

const human = (id: string) => ({ type: "human", id, content: id }) as Message;
const ai = (id: string) => ({ type: "ai", id, content: id }) as Message;
const mark = (
  before_message_id: string,
  removed_messages = 4,
  at = "2026-07-06T09:00:00+00:00",
): ContextCompaction => ({ before_message_id, removed_messages, at });

const GROUPS = [
  { messages: [human("h1")] },
  { messages: [ai("a1"), ai("a2")] },
  { messages: [human("h2")] },
  { messages: [ai("a3")] },
];

describe("placeContextMarks", () => {
  it("puts a line in front of the group that holds the named message", () => {
    const placed = placeContextMarks(GROUPS, [mark("h2")], null);
    expect([...placed]).toEqual([
      [
        2,
        [
          {
            kind: "summarized",
            messages: 4,
            at: "2026-07-06T09:00:00+00:00",
            intoAnswer: false,
          },
        ],
      ],
    ]);
  });

  it("says that an answer's own steps went when the named message is a later one", () => {
    // All steps of a turn are one group, so the line stands above all of them.
    const [partial] = placeContextMarks(GROUPS, [mark("a2")], null).get(1)!;
    expect(partial).toMatchObject({ messages: 4, intoAnswer: true });
    // Every step went and the request stayed: the line goes below the request.
    const all = placeContextMarks(
      GROUPS,
      [{ ...mark("h1"), in_reply: true }],
      null,
    );
    expect([...all.keys()]).toEqual([1]);
    expect(all.get(1)![0]!.intoAnswer).toBe(true);
    const request = { droppedMessages: 3, firstKeptMessageId: "a2" };
    expect(placeContextMarks(GROUPS, [], request).get(1)).toEqual([
      { kind: "notSent", messages: 3, at: null, intoAnswer: true },
    ]);
  });

  it("finds a user turn the backend re-keyed, in either direction", () => {
    // DynamicContextMiddleware stores the first user message as `<id>__user`.
    expect(
      [...placeContextMarks(GROUPS, [mark("h2__user")], null)][0]?.[0],
    ).toBe(2);
    const rekeyed = [{ messages: [human("h1__user")] }];
    expect(placeContextMarks(rekeyed, [mark("h1")], null).has(0)).toBe(true);
  });

  it("draws nothing for a message that is not loaded", () => {
    expect(placeContextMarks(GROUPS, [mark("older-page")], null).size).toBe(0);
  });

  it("joins compactions that meet at one message and names the latest time", () => {
    const placed = placeContextMarks(
      GROUPS,
      [mark("h2", 4), mark("h2", 2, "2026-07-06T10:00:00+00:00")],
      null,
    );
    expect(placed.get(2)).toEqual([
      {
        kind: "summarized",
        messages: 6,
        at: "2026-07-06T10:00:00+00:00",
        intoAnswer: false,
      },
    ]);
  });

  it("says where the last request began when older messages were left out", () => {
    const request = { droppedMessages: 3, firstKeptMessageId: "h2" };
    expect(placeContextMarks(GROUPS, [mark("h2")], request).get(2)).toEqual([
      {
        kind: "summarized",
        messages: 4,
        at: "2026-07-06T09:00:00+00:00",
        intoAnswer: false,
      },
      { kind: "notSent", messages: 3, at: null, intoAnswer: false },
    ]);
    expect(
      placeContextMarks(GROUPS, [], { ...request, droppedMessages: 0 }).size,
    ).toBe(0);
  });
});

describe("latestCompactions", () => {
  const before = [mark("h1")];
  const after = [...before, mark("h2", 2, "2026-07-06T10:00:00+00:00")];

  it("takes the reading that knows the last compaction", () => {
    // /compact ran: the thread values still hold what the last run left.
    expect(latestCompactions(before, after)).toBe(after);
    expect(latestCompactions([], after)).toBe(after);
    // A run compacted again: the figures are read when it ends.
    expect(latestCompactions(after, before)).toBe(after);
    expect(latestCompactions(before, [])).toBe(before);
  });
});

describe("the context_compactions channel", () => {
  it("keeps usable records and drops the rest", () => {
    expect(
      readContextCompactions([
        mark("h2"),
        null,
        { before_message_id: 3, removed_messages: 1, at: "x" },
        mark("h1", 0),
      ]),
    ).toEqual([mark("h2")]);
    expect(readContextCompactions("broken")).toEqual([]);
    expect(readContextCompactions(undefined)).toEqual([]);
  });

  it("reaches the page while the run that compacted is still going", () => {
    const frame = {
      "DeerFlowSummarizationMiddleware.before_model": {
        context_compactions: [mark("h2")],
      },
    };
    expect(hasRenderedThreadStateUpdate(frame)).toBe(true);
    expect(
      reduceThreadStateUpdates(
        { title: "t", messages: [] } as AgentThreadState,
        frame,
      ),
    ).toEqual({ context_compactions: [mark("h2")] });
  });

  it("is on the history head the page reloads from after each run", () => {
    const contract = JSON.parse(
      readFileSync(
        resolve(
          __dirname,
          "../../../../../contracts/thread_goal_contract.json",
        ),
        "utf-8",
      ),
    ) as { history_head_keys: string[] };
    expect(contract.history_head_keys).toContain("context_compactions");
  });
});
