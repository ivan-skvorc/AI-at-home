import type { Message } from "@langchain/langgraph-sdk";

import { isRecord } from "@/lib/utils";

import { messageIdentity } from "./message-order";
import type { ContextRequest } from "./token-usage";

/**
 * One compaction of the chat (fork, item 38), written by the backend into the
 * `context_compactions` state channel: the messages before `before_message_id`
 * reach the model as a summary from `at` on.
 */
export interface ContextCompaction {
  before_message_id: string;
  removed_messages: number;
  at: string;
  /** They were steps of the reply to the named message: the line goes below it. */
  in_reply?: boolean;
}

/** A line between two messages about what the model does not get in full. */
export interface ContextMark {
  kind: "summarized" | "notSent";
  messages: number;
  /** When it happened; null for the last request, which needs no time. */
  at: string | null;
  /**
   * The answer below the line lost its first steps as well. All steps of a turn
   * are one group, so the line cannot stand at the step itself.
   */
  intoAnswer: boolean;
}

/** The channel as a list of usable records; persisted state is not trusted. */
export function readContextCompactions(value: unknown): ContextCompaction[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (mark): mark is ContextCompaction =>
      isRecord(mark) &&
      typeof mark.before_message_id === "string" &&
      typeof mark.at === "string" &&
      Number.isInteger(mark.removed_messages) &&
      (mark.removed_messages as number) > 0,
  );
}

/**
 * The newer of two readings of the channel. A run streams it and the history
 * head repeats it, but `/compact` is no run: after it only the context figures
 * are read again, and until the next run they know more than the thread values.
 */
export function latestCompactions(
  first: readonly ContextCompaction[],
  second: readonly ContextCompaction[],
): readonly ContextCompaction[] {
  const newest = (marks: readonly ContextCompaction[]) =>
    Date.parse(marks.at(-1)?.at ?? "") || 0;
  return newest(second) > newest(first) ? second : first;
}

/**
 * The lines to draw in front of each message group, by group index.
 *
 * A mark names the message it belongs in front of. When that message is not
 * among the loaded ones the line is left out: at any other place it would be
 * about other messages. Several compactions can meet at one message (the user
 * compacted twice without writing in between); they are one line.
 */
export function placeContextMarks(
  groups: readonly { messages: readonly Message[] }[],
  compactions: readonly ContextCompaction[],
  request: Pick<
    ContextRequest,
    "droppedMessages" | "firstKeptMessageId"
  > | null,
): Map<number, ContextMark[]> {
  const placed = new Map<number, ContextMark[]>();
  const droppedBefore =
    request && request.droppedMessages > 0 ? request.firstKeptMessageId : null;
  if (compactions.length === 0 && droppedBefore === null) return placed;

  const places = new Map<string, { group: number; intoAnswer: boolean }>();
  groups.forEach((group, index) => {
    group.messages.forEach((message, position) => {
      const identity = messageIdentity(message);
      if (identity) {
        places.set(identity, { group: index, intoAnswer: position > 0 });
      }
    });
  });
  const placeOf = (messageId: string) =>
    // Asked as a human message, so a turn the backend re-keyed still matches.
    places.get(messageIdentity({ type: "human", id: messageId, content: "" })!);

  for (const compaction of compactions) {
    const named = placeOf(compaction.before_message_id);
    if (!named) continue;
    const { group, intoAnswer } = compaction.in_reply
      ? { group: named.group + 1, intoAnswer: true }
      : named;
    if (group >= groups.length) continue;
    const line = placed.get(group)?.[0];
    if (line) {
      line.messages += compaction.removed_messages;
      line.at = compaction.at;
      line.intoAnswer ||= intoAnswer;
    } else {
      placed.set(group, [
        {
          kind: "summarized",
          messages: compaction.removed_messages,
          at: compaction.at,
          intoAnswer,
        },
      ]);
    }
  }
  const first = droppedBefore === null ? undefined : placeOf(droppedBefore);
  if (first) {
    const line: ContextMark = {
      kind: "notSent",
      messages: request!.droppedMessages,
      at: null,
      intoAnswer: first.intoAnswer,
    };
    placed.set(first.group, [...(placed.get(first.group) ?? []), line]);
  }
  return placed;
}
