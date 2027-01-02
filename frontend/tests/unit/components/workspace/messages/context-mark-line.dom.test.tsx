import type { Message } from "@langchain/langgraph-sdk";
import { afterEach, describe, expect, it, rs } from "@rstest/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";

import { MessageList } from "@/components/workspace/messages/message-list";
import { I18nContext } from "@/core/i18n/context";
import { enUS } from "@/core/i18n/locales/en-US";
import { zhCN } from "@/core/i18n/locales/zh-CN";

// A list of steps opens files in the artifacts panel, which no test here does.
rs.mock("@/components/workspace/artifacts/context", () => ({
  useArtifacts: () => ({}),
}));

afterEach(cleanup);

const MESSAGES = [
  { type: "human", id: "h1", content: "First question" },
  { type: "ai", id: "a1", content: "First answer" },
  { type: "human", id: "h2", content: "Second question" },
  { type: "ai", id: "a2", content: "Second answer" },
] as Message[];

type Props = React.ComponentProps<typeof MessageList>;

function renderList(
  values: Record<string, unknown>,
  contextUsage?: Props["contextUsage"],
  locale: "en-US" | "zh-CN" = "en-US",
  messages: Message[] = MESSAGES,
) {
  render(
    <I18nContext.Provider
      value={{
        locale,
        setLocale: () => undefined,
        t: locale === "en-US" ? enUS : zhCN,
      }}
    >
      <QueryClientProvider client={new QueryClient()}>
        <MessageList
          threadId="thread-1"
          contextUsage={contextUsage}
          thread={
            {
              messages,
              isLoading: false,
              isThreadLoading: false,
              values,
              getMessagesMetadata: () => undefined,
            } as unknown as Props["thread"]
          }
        />
      </QueryClientProvider>
    </I18nContext.Provider>,
  );
  return [...document.querySelectorAll("[data-message-group-index]")].map(
    (row) => row.textContent ?? "",
  );
}

const SUMMARIZED = [
  { before_message_id: "h2", removed_messages: 2, at: "2026-07-06T09:00:00Z" },
];
const REQUEST = {
  totalTokens: 900,
  limitTokens: 1000,
  maskedResults: 0,
  elidedResults: 0,
  droppedMessages: 2,
  firstKeptMessageId: "h2",
  model: "model-1",
};

describe("MessageList with context marks", () => {
  it("says above the first message in full that the earlier ones were summarized", () => {
    const rows = renderList({ context_compactions: SUMMARIZED });

    expect(rows).toHaveLength(4);
    expect(rows[2]).toMatch(
      /^2 earlier messages were summarized here\. The model gets the summary in their place\..*Second question/,
    );
    expect(screen.getAllByTestId("context-mark-line")).toHaveLength(1);
    expect(
      screen.getByTestId("context-mark-line").querySelector("time"),
    ).toBeTruthy();
  });

  it("shows a /compact, which writes outside a run, without a reload", () => {
    const rows = renderList({}, { request: null, compactions: SUMMARIZED });

    expect(rows[2]).toContain("2 earlier messages were summarized here");
  });

  it("says where the last request began", () => {
    const rows = renderList({}, { request: REQUEST, compactions: [] });

    expect(rows[2]).toMatch(
      /^Not sent with the last request: 2 earlier messages\.Second question/,
    );
  });

  it("names the first steps of an answer that lost them in a long tool loop", () => {
    const steps = [1, 2, 3].flatMap((step) => [
      {
        type: "ai",
        id: `s${step}`,
        content: "",
        tool_calls: [{ id: `c${step}`, name: "read_file", args: {} }],
      },
      {
        type: "tool",
        id: `t${step}`,
        tool_call_id: `c${step}`,
        name: "read_file",
        content: "text",
      },
    ]) as Message[];
    const chat = [MESSAGES[0]!, ...steps];

    for (const mark of [
      { ...SUMMARIZED[0], before_message_id: "s3" },
      { ...SUMMARIZED[0], before_message_id: "h1", in_reply: true },
    ]) {
      const rows = renderList(
        { context_compactions: [mark] },
        null,
        "en-US",
        chat,
      );
      expect(rows[0]).toBe("First question");
      expect(rows[1]).toMatch(
        /^2 earlier messages were summarized, with the first steps of the answer below\. The model gets the summary in their place\./,
      );
      cleanup();
    }
  });

  it("has Chinese copy", () => {
    const rows = renderList({ context_compactions: SUMMARIZED }, null, "zh-CN");

    expect(rows[2]).toContain("较早的 2 条消息已在此处汇总");
  });

  it("draws no line in a chat where nothing was summarized or left out", () => {
    renderList(
      {},
      { request: { ...REQUEST, droppedMessages: 0 }, compactions: [] },
    );

    expect(screen.queryByTestId("context-mark-line")).toBeNull();
  });
});
