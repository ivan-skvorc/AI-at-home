import { expect, rs, test } from "@rstest/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { ContextUsageBadge } from "@/components/workspace/context-usage-badge";
import { enUS } from "@/core/i18n/locales/en-US";

rs.mock("@/core/i18n/hooks", () => ({
  useI18n: () => ({ t: enUS }),
}));

test("keeps a gauge placeholder visible while context usage is unavailable", () => {
  const html = renderToStaticMarkup(
    createElement(ContextUsageBadge, { contextUsage: null }),
  );

  expect(html).toContain('data-context-usage-placeholder="true"');
  expect(html).toContain('aria-label="Context window"');
});

test("renders the current percentage when context usage is available", () => {
  const html = renderToStaticMarkup(
    createElement(ContextUsageBadge, {
      contextUsage: {
        tokenCount: 20_000,
        limitTokens: 100_000,
        composedTokens: null,
        request: {
          totalTokens: 35_000,
          limitTokens: 100_000,
          maskedResults: 0,
          elidedResults: 0,
          droppedMessages: 2,
          firstKeptMessageId: "h2",
          model: "model-1",
        },
        compactions: [],
      },
    }),
  );

  expect(html).toContain("35%");
  expect(html).toContain('aria-label="Context 35% full"');
  // What the figure means, for a pointer resting on it.
  expect(html).toContain("35.0K of 100.0K tokens");
  expect(html).toContain("2 earlier messages not sent");
});

test("an answer without the guard's record counts by its composition, as in the ring", () => {
  const html = renderToStaticMarkup(
    createElement(ContextUsageBadge, {
      contextUsage: {
        tokenCount: 3_000,
        limitTokens: 168_000,
        composedTokens: 42_000,
        request: null,
        compactions: [],
      },
    }),
  );

  expect(html).toContain('aria-label="Context 25% full"');
  expect(html).not.toContain("Estimate");
});
