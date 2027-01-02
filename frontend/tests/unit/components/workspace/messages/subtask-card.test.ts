import { describe, expect, it } from "@rstest/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { SubtaskCard } from "@/components/workspace/messages/subtask-card";
import { I18nContext } from "@/core/i18n/context";
import { enUS } from "@/core/i18n/locales/en-US";
import { SubtaskContext } from "@/core/tasks/context";
import type { Subtask } from "@/core/tasks/types";

function baseTask(overrides: Partial<Subtask> = {}): Subtask {
  return {
    id: "task-1",
    status: "in_progress",
    subagent_type: "researcher",
    description: "Research the topic",
    prompt: "Find sources",
    ...overrides,
  };
}

describe("SubtaskCard", () => {
  it("renders a failed fallback snapshot ahead of stale in-progress context state", () => {
    const html = renderCard({
      contextTask: baseTask({ status: "in_progress" }),
      fallbackTask: baseTask({
        status: "failed",
        error: "Subtask failed",
      }),
    });

    expect(html).toContain("Subtask failed");
    expect(html).not.toContain("Running subtask");
  });

  it("renders a completed fallback snapshot ahead of stale in-progress context state", () => {
    const html = renderCard({
      contextTask: baseTask({
        status: "in_progress",
        steps: [
          {
            kind: "tool",
            message_index: 1,
            text: "Collected sources",
            truncated: false,
          },
        ],
      }),
      fallbackTask: baseTask({
        status: "completed",
        result: "done",
      }),
    });

    expect(html).toContain("Subtask completed");
    expect(html).not.toContain("Running subtask");
  });

  it.each([
    [{ source: "call", reason: "named in this call" }, "this call"],
    // Not "this chat": a choice for one message arrives as "thread" too.
    [{ source: "thread_kind", reason: "for coder" }, "your choice"],
    [{ source: "thread", reason: "for all" }, "your choice"],
    [{ source: "kind", reason: "the model set" }, "set for coder"],
    [{ source: "routing", rule: "cheap", reason: "matched" }, "via cheap"],
    // Sent for the lead's model only when the one that was set is gone.
    [{ source: "lead", reason: "gone" }, "set model missing"],
    // Two attempts: the card names both models, whichever result it shows.
    [
      { source: "escalation", reason: "a check failed", otherModel: "qwen" },
      "after qwen",
    ],
    [
      {
        source: "escalation_failed",
        reason: "it was down",
        otherModel: "sonnet",
      },
      "sonnet did not finish",
    ],
    // A Gateway that only knew routing sends no source.
    [{ rule: "cheap", reason: "matched" }, "via cheap"],
    [{ reason: "no rule matched" }, "routed"],
  ] satisfies [Subtask["routing"], string][])(
    "says what chose the model: %o",
    (routing, label) => {
      const html = renderCard({
        fallbackTask: baseTask({
          status: "completed",
          subagent_type: "coder",
          modelName: "opus",
          routing,
        }),
      });
      expect(html).toContain(`(${label})`);
      expect(html).toContain(`title="opus — ${routing.reason}"`);
    },
  );

  it("shows the model alone when the task followed the lead", () => {
    const html = renderCard({
      fallbackTask: baseTask({ status: "completed", modelName: "opus" }),
    });
    expect(html).toContain('title="opus"');
    expect(html.replace(/<[^>]*>/g, " ")).not.toContain("(");
  });
});

function renderCard({
  contextTask,
  fallbackTask,
}: {
  contextTask?: Subtask;
  fallbackTask: Subtask;
}) {
  const tasks = contextTask ? { [contextTask.id]: contextTask } : {};
  const queryClient = new QueryClient();

  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      {
        client: queryClient,
      },
      createElement(
        I18nContext.Provider,
        {
          value: {
            locale: "en-US",
            setLocale: () => undefined,
            t: enUS,
          },
        },
        createElement(
          SubtaskContext.Provider,
          {
            value: {
              tasks,
              tasksRef: { current: tasks },
              setTasks: () => undefined,
            },
          },
          createElement(SubtaskCard, {
            taskId: fallbackTask.id,
            isLoading: false,
            fallbackTask,
          }),
        ),
      ),
    ),
  );
}
