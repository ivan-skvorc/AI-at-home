import { expect, test, type Page } from "@playwright/test";

import { mockLangGraphAPI } from "./utils/mock-api";

const THREAD_ID = "00000000-0000-0000-0000-000000000237";

const BREAKDOWN = {
  total_tokens: 4000,
  percentage: 100,
  remaining_tokens: 0,
  system_prompt_tokens: 400,
  builtin_tools_tokens: 800,
  mcp_tools_tokens: 200,
  skill_body_tokens: 100,
  memory_tokens: 120,
  task_state_tokens: 160,
  other_injection_tokens: 20,
  conversation_tokens: 2000,
  tool_result_tokens: 200,
  model_name: "model-1",
  context_window: 4000,
  captured_at: "2026-11-13T00:00:00Z",
};

/** 2,500 of the 3,600 tokens there is room for, after the guard left some out. */
const CONTEXT_USAGE = {
  token_count: 2200,
  max_context_tokens: 4000,
  limit_tokens: 3600,
  percentage: 69.4,
  request: {
    total_tokens: 2500,
    limit_tokens: 3600,
    percentage: 69.4,
    masked_results: 3,
    elided_results: 2,
    dropped_messages: 2,
    first_kept_message_id: "h3",
    model: "model-1",
  },
  breakdown: BREAKDOWN,
};

async function mockContext(
  page: Page,
  contextUsage: () => unknown = () => CONTEXT_USAGE,
) {
  await page.route("**/api/models", (route) =>
    route.fulfill({
      json: {
        models: [
          {
            name: "model-1",
            model: "model-1",
            display_name: "Model 1",
            context_window: 4000,
            prompt_limit: 3600,
          },
        ],
        token_usage: { enabled: true },
      },
    }),
  );
  await page.route(`**/api/threads/${THREAD_ID}/token-usage*`, (route) =>
    route.fulfill({
      json: {
        thread_id: THREAD_ID,
        total_tokens: 1000,
        total_input_tokens: 800,
        total_output_tokens: 200,
        total_runs: 1,
        by_model: {},
        by_caller: { lead_agent: 1000, subagent: 0, middleware: 0 },
        context_usage: contextUsage(),
      },
    }),
  );
}

const VIEWPORTS = [
  { name: "phone", width: 390, height: 664 },
  { name: "small phone", width: 320, height: 480 },
];

for (const viewport of VIEWPORTS) {
  test(`context composition stays reachable on a ${viewport.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    mockLangGraphAPI(page, {
      agents: [{ name: "test-agent", description: "Context usage test agent" }],
      threads: [
        {
          thread_id: THREAD_ID,
          title: "Context usage",
          agent_name: "test-agent",
        },
      ],
    });

    await mockContext(page);

    await page.goto(`/workspace/agents/test-agent/chats/${THREAD_ID}`);

    const ring = page.getByTestId("context-usage-ring");
    await expect(ring).toBeVisible({ timeout: 15_000 });
    const ringBox = await ring.boundingBox();
    expect(ringBox).not.toBeNull();
    expect(ringBox!.x).toBeGreaterThanOrEqual(0);
    expect(ringBox!.x + ringBox!.width).toBeLessThanOrEqual(viewport.width + 1);
    expect(ringBox!.y + ringBox!.height).toBeLessThanOrEqual(
      viewport.height + 1,
    );
    await ring.click();

    const popover = page.getByTestId("context-usage-popover");
    await expect(popover).toBeVisible();
    for (const label of [
      "System prompt",
      "Tools",
      "Skills",
      "Memory & context",
      "Conversation",
    ]) {
      await expect(popover.getByText(label, { exact: true })).toBeVisible();
    }

    for (const text of [
      "2.5K of 3.6K tokens",
      "3.6K is the room for one request: the model's window minus the reply, with 10% held back.",
      "3 old tool results sent as file pointers",
      "2 old tool results left out",
      "2 earlier messages not sent",
    ]) {
      await expect(popover.getByText(text, { exact: true })).toBeVisible();
    }

    const box = await popover.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 1);
    expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height + 1);
  });
}

const LINE = "context-mark-line";

for (const path of [
  `/workspace/chats/${THREAD_ID}`,
  `/workspace/agents/test-agent/chats/${THREAD_ID}`,
]) {
  test(`the chat says what the model no longer gets in full: ${path}`, async ({
    page,
  }) => {
    mockLangGraphAPI(page, {
      agents: [{ name: "test-agent", description: "Context usage test agent" }],
      appendRunMessagesToHistory: true,
      threads: [
        {
          thread_id: THREAD_ID,
          title: "Context usage",
          ...(path.includes("/agents/") ? { agent_name: "test-agent" } : {}),
          messages: [1, 2, 3].flatMap((turn) => [
            { type: "human", id: `h${turn}`, content: `Question ${turn}` },
            { type: "ai", id: `a${turn}`, content: `Answer ${turn}` },
          ]),
          context_compactions: [
            {
              before_message_id: "h2",
              removed_messages: 2,
              at: "2026-07-06T09:00:00+00:00",
            },
          ],
        },
      ],
    });
    await mockContext(page);
    await page.goto(path);

    const list = page.getByTestId("main-message-list");
    const lines = list.getByTestId(LINE);
    await expect(lines).toHaveText(
      [/^2 earlier messages were summarized here\./, /^Not sent with the last/],
      { timeout: 15_000 },
    );
    // Each line stands right above the first message the model gets in full.
    expect(await list.innerText()).toMatch(
      /Answer 1\s+2 earlier[^]+Question 2\s+[^]*Answer 2\s+Not sent[^\n]+\s+Question 3/,
    );

    // The pill shows the same figure as the ring, and its menu what it means.
    const pill = page.getByRole("button", { name: /^Tokens.*69\.4% full/ });
    await expect(pill).toContainText("69%");
    await pill.click();
    await expect(page.getByTestId("token-usage-context")).toContainText(
      "2.5K of 3.6K tokens",
    );
    await page.keyboard.press("Escape");

    // After a run the page rebuilds its state from the history head, which
    // carries only the keys of contracts/thread_goal_contract.json.
    let reloads = 0;
    page.on("response", (response) => {
      if (response.url().includes(`/threads/${THREAD_ID}/history`)) reloads++;
    });
    await page.getByPlaceholder(/how can i assist you/i).fill("Question 4");
    await page.keyboard.press("Enter");
    await expect(list.getByText("Hello from DeerFlow!")).toBeVisible();
    await expect.poll(() => reloads).toBeGreaterThan(0);
    await page.waitForLoadState("networkidle");
    await expect(lines).toHaveCount(2);
  });
}

test("/compact draws the line at once", async ({ page }) => {
  let compactions: unknown[] = [];
  mockLangGraphAPI(page, {
    threads: [
      {
        thread_id: THREAD_ID,
        title: "Context usage",
        messages: [1, 2].flatMap((turn) => [
          { type: "human", id: `h${turn}`, content: `Question ${turn}` },
          { type: "ai", id: `a${turn}`, content: `Answer ${turn}` },
        ]),
      },
    ],
  });
  await mockContext(page, () => ({
    ...CONTEXT_USAGE,
    request: null,
    breakdown: null,
    compactions,
  }));
  await page.route(`**/api/threads/${THREAD_ID}/compact`, (route) => {
    compactions = [
      {
        before_message_id: "h2",
        removed_messages: 2,
        at: "2026-07-06T09:00:00+00:00",
      },
    ];
    return route.fulfill({
      json: { thread_id: THREAD_ID, compacted: true, removed_message_count: 2 },
    });
  });
  await page.goto(`/workspace/chats/${THREAD_ID}`);

  const list = page.getByTestId("main-message-list");
  await expect(list.getByText("Answer 2", { exact: true })).toBeVisible({
    timeout: 15_000,
  });
  await expect(list.getByTestId(LINE)).toHaveCount(0);

  const composer = page.getByPlaceholder(/how can i assist you/i);
  await composer.fill("/compact ");
  await composer.press("Enter");

  await expect(list.getByTestId(LINE)).toContainText(
    "2 earlier messages were summarized here.",
  );
});
