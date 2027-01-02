"use client";

import { FoldVertical, Scissors } from "lucide-react";

import { useI18n } from "@/core/i18n/hooks";
import { browserTimeZone, formatTaskTime } from "@/core/scheduled-tasks/format";
import type { ContextMark } from "@/core/threads/context-marks";

/**
 * Says between two messages that the ones above reach the model as a summary,
 * or did not reach it with the last request. They all stay in the chat, so
 * without the line nothing tells the reader (fork, item 38). The look is the
 * scheduled-task line's: both are notes of the host inside the conversation.
 */
export function ContextMarkLine({ mark }: { mark: ContextMark }) {
  const { t, locale } = useI18n();
  const summarized = mark.kind === "summarized";
  const Icon = summarized ? FoldVertical : Scissors;
  const time =
    mark.at &&
    formatTaskTime(mark.at, {
      timeZone: browserTimeZone(),
      locale,
      labels: t.scheduledTasks.time,
    });
  return (
    <div
      data-testid="context-mark-line"
      data-kind={mark.kind}
      className="bg-muted/40 text-muted-foreground flex w-full items-start gap-2.5 rounded-lg border border-dashed px-3 py-2 text-sm"
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p className="text-foreground/80 min-w-0 flex-1 break-words">
        {summarized
          ? t.contextUsage.summarizedLine(mark.messages, mark.intoAnswer)
          : t.contextUsage.notSentLine(mark.messages, mark.intoAnswer)}
        {time && mark.at && (
          <>
            {" "}
            <time
              dateTime={mark.at}
              className="text-muted-foreground ml-1 text-xs whitespace-nowrap"
            >
              {time}
            </time>
          </>
        )}
      </p>
    </div>
  );
}
