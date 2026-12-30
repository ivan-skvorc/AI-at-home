import { expect, test, type Locator, type Route } from "@playwright/test";

import {
  mockLangGraphAPI,
  MOCK_THREAD_ID,
  MOCK_THREAD_ID_2,
} from "./utils/mock-api";

const THREADS = [
  {
    thread_id: MOCK_THREAD_ID,
    title: "First conversation",
    updated_at: "2025-06-01T12:00:00Z",
  },
  {
    thread_id: MOCK_THREAD_ID_2,
    title: "Second conversation",
    updated_at: "2025-06-02T12:00:00Z",
  },
];
const DEMO_THREAD_ID = "7cfa5f8f-a2f8-47ad-acbd-da7137baf990";
const SVG_PROMPT_THREAD_ID = "00000000-0000-0000-0000-000000000777";
const SVG_PROMPT_MARKER = "LEAK-STRICT-SVG-PROMPT-SHOULD-DISAPPEAR";
const OPTIMISTIC_PROMPT_MARKER = "LEAK-OPTIMISTIC-SVG-PROMPT-SHOULD-DISAPPEAR";

/**
 * Assert a message is in the conversation, at the bottom, tolerating the
 * virtualized list's render window.
 *
 * `virtual-message-list.tsx` renders a window around the current scroll
 * position, so a message that exists in state is only in the DOM while it is
 * inside that window. Immediately after a submit the list is *also* re-rendering
 * around a freshly fetched history page, and whether stick-to-bottom wins that
 * race decides whether the new message is inside the window at that instant.
 * Asserting once, right then, was therefore flaky — roughly half of local runs,
 * and on 2026-09-01 it lost all three CI attempts. Re-scrolling to the bottom
 * and retrying keeps what the assertion is for (the message survived the history
 * page advancing) and drops the dependency on winning that race.
 */
async function expectMessageAtBottom(scroller: Locator, message: Locator) {
  await expect(async () => {
    await scroller.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
      element.dispatchEvent(new Event("scroll"));
    });
    await expect(message).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
}

type HistoryRow = {
  run_id: string;
  seq: number;
  content: Record<string, unknown> & { id: string };
  metadata: Record<string, unknown>;
  created_at: string;
};

/**
 * Feed rows shaped like real agent turns: a question, `toolSteps` tool calls
 * each followed by its result, then the answer — so one turn is
 * `2 * toolSteps + 2` rows and a row-count page boundary falls inside a turn.
 */
function buildAgentTurnRows(turns: number, toolSteps: number): HistoryRow[] {
  const rows: HistoryRow[] = [];
  const push = (runId: string, content: HistoryRow["content"]) =>
    rows.push({
      run_id: runId,
      seq: rows.length + 1,
      content,
      metadata: { caller: "lead_agent" },
      created_at: "2025-06-03T12:00:00Z",
    });
  for (let turn = 1; turn <= turns; turn += 1) {
    const runId = `run-${turn}`;
    push(runId, {
      type: "human",
      id: `human-${turn}`,
      content: [{ type: "text", text: `Question ${turn}` }],
    });
    for (let step = 1; step <= toolSteps; step += 1) {
      const callId = `call-${turn}-${step}`;
      push(runId, {
        type: "ai",
        id: `ai-${turn}-${step}`,
        content: "",
        tool_calls: [
          { id: callId, name: "bash", args: { command: `echo ${step}` } },
        ],
      });
      push(runId, {
        type: "tool",
        id: `tool-${turn}-${step}`,
        tool_call_id: callId,
        name: "bash",
        content: `${step}`,
      });
    }
    push(runId, {
      type: "ai",
      id: `answer-${turn}`,
      content: `Answer ${turn}\n\n${"The reader is looking at this. ".repeat(30)}`,
    });
  }
  return rows;
}

test.describe("Thread history", () => {
  test("sidebar shows existing threads", async ({ page }) => {
    mockLangGraphAPI(page, { threads: THREADS });

    await page.goto("/workspace/chats/new");

    // Both thread titles should appear in the sidebar
    await expect(page.getByText("First conversation")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText("Second conversation")).toBeVisible();
  });

  test("clicking a thread in sidebar navigates to it", async ({ page }) => {
    mockLangGraphAPI(page, { threads: THREADS });

    await page.goto("/workspace/chats/new");

    // Wait for sidebar to populate
    const firstThread = page.getByText("First conversation");
    await expect(firstThread).toBeVisible({ timeout: 15_000 });

    // Click on the first thread
    await firstThread.click();

    // Should navigate to that thread's URL
    await page.waitForURL(`**/workspace/chats/${MOCK_THREAD_ID}`);
    await expect(page).toHaveURL(new RegExp(MOCK_THREAD_ID));
  });

  test("clicking blank space in a sidebar thread row navigates to it", async ({
    page,
  }) => {
    mockLangGraphAPI(page, { threads: THREADS });

    await page.goto("/workspace/chats/new");

    const sidebar = page.locator("[data-sidebar='sidebar']");
    const firstThreadItem = sidebar
      .locator("[data-sidebar='menu-item']")
      .filter({ hasText: "First conversation" })
      .first();
    await expect(firstThreadItem).toBeVisible({ timeout: 15_000 });

    const firstThreadLink = firstThreadItem.getByRole("link");
    await expect(firstThreadLink).toBeVisible();

    const box = await firstThreadLink.boundingBox();
    expect(box).not.toBeNull();
    if (!box) {
      return;
    }

    await firstThreadLink.click({ position: { x: 4, y: box.height / 2 } });

    await page.waitForURL(`**/workspace/chats/${MOCK_THREAD_ID}`);
    await expect(page).toHaveURL(new RegExp(MOCK_THREAD_ID));
  });

  test("existing thread loads historical messages", async ({ page }) => {
    mockLangGraphAPI(page, { threads: THREADS });

    // Navigate directly to an existing thread
    await page.goto(`/workspace/chats/${MOCK_THREAD_ID}`);

    // The historical AI response should be displayed
    await expect(
      page.getByText("Response in thread First conversation"),
    ).toBeVisible({ timeout: 15_000 });
  });

  test("starts no queued chat read after the chat is left", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const nativeFetch = window.fetch;
      const calls: Array<{ view: string; request: string }> = [];
      Object.assign(window, { threadCalls: calls });
      window.fetch = (input, init) => {
        const url = input instanceof Request ? input.url : String(input);
        if (!init?.signal?.aborted) {
          const body = typeof init?.body === "string" ? init.body : "";
          calls.push({
            view: window.location.pathname,
            request: `${url} ${body}`,
          });
        }
        return nativeFetch(input, init);
      };
    });
    mockLangGraphAPI(page, { threads: THREADS });

    const held: Array<() => Promise<void>> = [];
    let holding = false;
    for (const pattern of [
      "**/api/langgraph/threads/*/history",
      "**/api/langgraph/threads/search",
      /\/api\/langgraph\/threads\/[^/]+$/,
    ]) {
      await page.route(pattern, (route) => {
        if (!holding) return route.fallback();
        held.push(() => route.fallback());
      });
    }

    await page.goto("/workspace/chats");
    const sidebar = page.locator("[data-sidebar='sidebar']").first();
    const chat = (threadId: string) =>
      sidebar.locator(`a[href='/workspace/chats/${threadId}']`);
    await expect(chat(MOCK_THREAD_ID)).toBeVisible();
    await expect(chat(MOCK_THREAD_ID_2)).toBeVisible();

    holding = true;
    for (const threadId of [MOCK_THREAD_ID, MOCK_THREAD_ID_2, MOCK_THREAD_ID]) {
      await chat(threadId).click();
      await page.waitForURL(`**/workspace/chats/${threadId}`);
    }
    await expect.poll(() => held.length).toBeGreaterThanOrEqual(4);

    await sidebar.locator("a[href='/workspace/chats']").first().click();
    await page.waitForURL("**/workspace/chats");
    holding = false;
    await Promise.all(held.map((release) => release().catch(() => undefined)));

    await chat(MOCK_THREAD_ID).click();
    await expect(
      page.locator("main").getByText("Response in thread First conversation"),
    ).toBeVisible();

    const lateCalls = await page.evaluate(
      (threadIds) =>
        (
          window as unknown as {
            threadCalls: Array<{ view: string; request: string }>;
          }
        ).threadCalls.filter(
          ({ view, request }) =>
            !view.startsWith("/workspace/chats/") &&
            request.includes("/api/") &&
            !request.includes("/api/thread-activity") &&
            threadIds.some((threadId) => request.includes(threadId)),
        ),
      [MOCK_THREAD_ID, MOCK_THREAD_ID_2],
    );
    expect(lateCalls).toEqual([]);
  });

  test("shows the conversation outline only at the long-chat threshold", async ({
    page,
  }) => {
    const turns = (count: number, prefix: string) =>
      Array.from({ length: count }, (_, turn) => [
        {
          type: "human",
          id: `${prefix}-human-${turn}`,
          content: `${prefix} question ${turn}`,
        },
        {
          type: "ai",
          id: `${prefix}-ai-${turn}`,
          content: `${prefix} answer ${turn}`,
        },
      ]).flat();
    mockLangGraphAPI(page, {
      threads: [
        {
          thread_id: MOCK_THREAD_ID,
          title: "Four turns",
          messages: turns(4, "Short"),
        },
        {
          thread_id: MOCK_THREAD_ID_2,
          title: "Five turns",
          messages: turns(5, "Long"),
        },
      ],
    });

    await page.goto(`/workspace/chats/${MOCK_THREAD_ID}`);
    await expect(page.getByText("Short answer 3")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId("conversation-outline-trigger")).toBeHidden();

    await page.goto(`/workspace/chats/${MOCK_THREAD_ID_2}`);
    await expect(page.getByText("Long answer 4")).toBeVisible({
      timeout: 15_000,
    });
    await expect(
      page.getByTestId("conversation-outline-trigger"),
    ).toBeVisible();
  });

  test("keeps a thousand-turn history DOM bounded while preserving navigation", async ({
    page,
  }) => {
    const messages = Array.from({ length: 1_000 }, (_, turn) => [
      {
        type: "human",
        id: `long-human-${turn}`,
        content: `Long history question ${turn}`,
      },
      {
        type: "ai",
        id: `long-ai-${turn}`,
        content: `Long history answer ${turn}`,
      },
    ]).flat();
    mockLangGraphAPI(page, {
      threads: [
        {
          thread_id: MOCK_THREAD_ID,
          title: "Virtualized long history",
          updated_at: "2025-06-03T12:00:00Z",
          messages,
        },
      ],
    });

    await page.goto(`/workspace/chats/${MOCK_THREAD_ID}`);
    await expect(page.getByText("Long history answer 999")).toBeVisible({
      timeout: 15_000,
    });

    const conversation = page.getByRole("log");
    await expect
      .poll(() => conversation.locator("[data-index]").count())
      .toBeLessThan(60);

    const outlineTrigger = page.getByTestId("conversation-outline-trigger");
    await expect(outlineTrigger).toBeVisible();
    await outlineTrigger.click();
    const outlineMenu = page.getByTestId("conversation-outline-menu");
    await outlineMenu
      .getByText("Long history question 0", { exact: true })
      .click();

    const targetQuestion = conversation.getByText("Long history question 0", {
      exact: true,
    });
    const targetAnswer = conversation.getByText("Long history answer 0", {
      exact: true,
    });
    await expect(targetQuestion).toBeVisible({ timeout: 15_000 });
    await expect
      .poll(async () => {
        const questionBox = await targetQuestion.boundingBox();
        const conversationBox = await conversation.boundingBox();
        if (!questionBox || !conversationBox) {
          return Number.POSITIVE_INFINITY;
        }
        return questionBox.y - conversationBox.y;
      })
      .toBeLessThan(200);
    const questionBox = await targetQuestion.boundingBox();
    const answerBox = await targetAnswer.boundingBox();
    expect(questionBox).not.toBeNull();
    expect(answerBox).not.toBeNull();
    expect(questionBox!.y).toBeLessThan(answerBox!.y);
    expect(await conversation.locator("[data-index]").count()).toBeLessThan(60);

    await expect(
      outlineMenu
        .getByText("Long history question 0", { exact: true })
        .locator(".."),
    ).toHaveAttribute("aria-current", "location");
  });

  test("keeps rendered messages ordered when the latest history page advances", async ({
    page,
  }) => {
    const originalPrompt = "/ppt-master Build the quarterly presentation";
    const followUpPrompt = "Continue with the approved default layout";
    const olderRows = Array.from({ length: 50 }, (_, index) => {
      const seq = index + 1;
      if (index === 0) {
        return {
          run_id: "run-initial",
          seq,
          content: {
            type: "human",
            id: "history-prompt",
            content: [{ type: "text", text: originalPrompt }],
          },
          metadata: { caller: "lead_agent" },
          created_at: "2025-06-03T12:00:00Z",
        };
      }
      if (index === 1) {
        return {
          run_id: "run-initial",
          seq,
          content: {
            type: "ai",
            id: "history-answer",
            content: "Initial design is ready",
          },
          metadata: { caller: "lead_agent" },
          created_at: "2025-06-03T12:00:01Z",
        };
      }
      return {
        run_id: "run-initial",
        seq,
        content: {
          type: "ai",
          id: `history-step-${seq}`,
          content: `Historical presentation step ${seq}`,
          ...(index === 49
            ? { additional_kwargs: { turn_duration: 704 } }
            : {}),
        },
        metadata: { caller: "lead_agent" },
        created_at: "2025-06-03T12:00:02Z",
      };
    });
    const initialRows = Array.from({ length: 50 }, (_, index) => {
      const seq = index + 51;
      return {
        run_id: "run-initial",
        seq,
        content: {
          type: "ai",
          id: `history-step-${seq}`,
          content: `Historical presentation step ${seq}`,
        },
        metadata: { caller: "lead_agent" },
        created_at: "2025-06-03T12:00:03Z",
      };
    });
    const shiftedRows = Array.from({ length: 50 }, (_, index) => {
      const seq = index + 101;
      return {
        run_id: "run-shifted",
        seq,
        content: {
          type: "ai",
          id: `shifted-step-${seq}`,
          content: `New presentation step ${seq}`,
        },
        metadata: { caller: "lead_agent" },
        created_at: "2025-06-03T12:01:00Z",
      };
    });
    let latestPageRequestCount = 0;
    let cursorPageRequestCount = 0;

    mockLangGraphAPI(page, {
      threads: [
        {
          thread_id: MOCK_THREAD_ID,
          title: "Long presentation task",
          updated_at: "2025-06-03T12:00:00Z",
          // This scenario exercises persisted run-event pagination. Keep the
          // checkpoint empty so its generic mock messages do not interfere
          // with optimistic -> server reconciliation after the follow-up.
          messages: [],
        },
      ],
    });
    await page.route(
      new RegExp(`/api/threads/${MOCK_THREAD_ID}/messages/page(?:\\?.*)?$`),
      async (route) => {
        if (route.request().method() !== "GET") {
          return route.fallback();
        }

        const beforeSeq = new URL(route.request().url()).searchParams.get(
          "before_seq",
        );
        const isLatestPage = beforeSeq === null;
        const rows = isLatestPage
          ? latestPageRequestCount === 0
            ? initialRows
            : shiftedRows
          : beforeSeq === "101"
            ? initialRows
            : olderRows;
        const hasMore = isLatestPage || beforeSeq === "101";
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            data: rows,
            has_more: hasMore,
            next_before_seq: hasMore ? (rows[0]?.seq ?? null) : null,
          }),
        });
        if (isLatestPage) {
          latestPageRequestCount += 1;
        } else {
          cursorPageRequestCount += 1;
        }
      },
    );

    await page.goto(`/workspace/chats/${MOCK_THREAD_ID}`);
    await expect
      .poll(() => cursorPageRequestCount, { timeout: 15_000 })
      .toBeGreaterThan(0);
    const conversation = page.getByRole("log");
    const scroller = conversation.locator(":scope > div").first();
    await scroller.dispatchEvent("wheel", { deltaY: -1_000 });
    await scroller.evaluate((element) => {
      element.scrollTop = 0;
      element.dispatchEvent(new Event("scroll"));
    });
    await expect(page.getByText(originalPrompt)).toBeVisible({
      timeout: 15_000,
    });
    await scroller.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
      element.dispatchEvent(new Event("scroll"));
    });
    await expect(page.getByText("Took 11m 44s")).toBeVisible();

    const latestPageRequestsBeforeSubmit = latestPageRequestCount;
    const textarea = page.locator("textarea[name='message']");
    await textarea.fill(followUpPrompt);
    await textarea.press("Enter");

    await expect
      .poll(() => latestPageRequestCount, { timeout: 15_000 })
      .toBeGreaterThan(latestPageRequestsBeforeSubmit);
    await expectMessageAtBottom(scroller, page.getByText(followUpPrompt));

    let preservedDurationFound = false;
    for (let step = 0; step <= 12; step += 1) {
      await scroller.evaluate((element, ratio) => {
        element.scrollTop =
          (element.scrollHeight - element.clientHeight) * ratio;
        element.dispatchEvent(new Event("scroll"));
      }, step / 12);
      if (await page.getByText("Took 11m 44s").isVisible()) {
        preservedDurationFound = true;
        break;
      }
    }
    expect(preservedDurationFound).toBe(true);

    await scroller.evaluate((element) => {
      element.scrollTop = 0;
      element.dispatchEvent(new Event("scroll"));
    });
    await expect(page.getByText(originalPrompt)).toBeVisible();
    await expectMessageAtBottom(scroller, page.getByText(followUpPrompt));
  });

  test("keeps the reader's place when an older history page loads", async ({
    page,
  }) => {
    // Every row here is its own message group, so the thread is comfortably
    // past VIRTUALIZATION_THRESHOLD and the virtualized path is the one under
    // test — the static list never had this problem.
    const buildRows = (label: string, firstSeq: number, count: number) =>
      Array.from({ length: count }, (_, index) => {
        const seq = firstSeq + index;
        return {
          run_id: `run-${label}`,
          seq,
          content: {
            type: "ai",
            id: `${label}-step-${seq}`,
            content: `${label} step ${seq}`,
          },
          metadata: { caller: "lead_agent" },
          created_at: "2025-06-03T12:00:00Z",
        };
      });
    const olderRows = buildRows("Older", 1, 60);
    const latestRows = buildRows("Latest", 61, 60);
    const oldestLatestSeq = 61;
    let olderPageRequested = false;
    // The load-more sentinel sits above the list, so opening the thread already
    // asks for the next page. Holding that response until the reader has
    // scrolled back is what makes this a test of a prepend *into* a scrolled-up
    // viewport, rather than one that lands before the reader is anywhere.
    let releaseOlderPage!: () => void;
    const olderPageGate = new Promise<void>((resolve) => {
      releaseOlderPage = resolve;
    });

    mockLangGraphAPI(page, {
      threads: [
        {
          thread_id: MOCK_THREAD_ID,
          title: "Scrolling back",
          updated_at: "2025-06-03T12:00:00Z",
          messages: [],
        },
      ],
    });
    await page.route(
      new RegExp(`/api/threads/${MOCK_THREAD_ID}/messages/page(?:\\?.*)?$`),
      async (route) => {
        if (route.request().method() !== "GET") {
          return route.fallback();
        }
        const beforeSeq = new URL(route.request().url()).searchParams.get(
          "before_seq",
        );
        const isLatestPage = beforeSeq === null;
        if (!isLatestPage) {
          olderPageRequested = true;
          await olderPageGate;
        }
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            data: isLatestPage ? latestRows : olderRows,
            has_more: isLatestPage,
            next_before_seq: isLatestPage ? oldestLatestSeq : null,
          }),
        });
      },
    );

    await page.goto(`/workspace/chats/${MOCK_THREAD_ID}`);
    const conversation = page.getByRole("log");
    const scroller = conversation.locator(":scope > div").first();
    await expect(page.getByText("Latest step 120")).toBeVisible({
      timeout: 15_000,
    });

    // Scroll back the way a reader does. The wheel event is what tells
    // stick-to-bottom the reader left the bottom deliberately; setting
    // scrollTop alone would not exercise the lock this test is about.
    await scroller.dispatchEvent("wheel", { deltaY: -2_000 });
    await scroller.evaluate((element) => {
      element.scrollTop = 0;
      element.dispatchEvent(new Event("scroll"));
    });
    const anchorRow = page.getByText(`Latest step ${oldestLatestSeq}`, {
      exact: true,
    });
    await expect(anchorRow).toBeVisible({ timeout: 15_000 });
    // Reaching the top asks for the next page; the gate holds it there so the
    // prepend lands while the reader is parked, which is the case under test.
    await expect.poll(() => olderPageRequested, { timeout: 15_000 }).toBe(true);

    // 60 older turns land above everything on screen. Wait on the *newest* of
    // them — the row directly above where the reader is parked, and so inside
    // the render window. The oldest is 60 rows up and deliberately not
    // rendered, which is the point of virtualizing.
    releaseOlderPage();
    await expect(page.getByText("Older step 60", { exact: true })).toBeAttached(
      { timeout: 15_000 },
    );

    // The invariant, asserted against a real layout engine: the row the reader
    // was looking at is still the row on screen, and the list did not travel to
    // the newest turn.
    //
    // This does not *reproduce* the stick-to-bottom lock race — that one turns
    // on whether a 1ms deferral wins, so a clean run passes with or without the
    // fix (the same reason the flake documented in FORK.md showed up only under
    // load). It guards the property that race breaks, so a future change that
    // breaks it deterministically is caught here.
    await expect(anchorRow).toBeVisible();
    await expect(
      page.getByText("Latest step 120", { exact: true }),
    ).toBeHidden();
    const distanceFromBottom = await scroller.evaluate(
      (element) =>
        element.scrollHeight - element.scrollTop - element.clientHeight,
    );
    expect(distanceFromBottom).toBeGreaterThan(100);
  });

  // A history page is cut by row count, not at turn boundaries, and an agent
  // turn is many rows (every tool call and result is one). So the newest page
  // almost always starts partway through a turn, and the older page completes
  // that turn by merging into the list's first group — changing its key. The
  // test above cannot see this: its rows are one group each, cut cleanly.
  for (const shape of [
    // Under VIRTUALIZATION_THRESHOLD: the static list, where the browser's own
    // scroll anchoring was trusted to hold the place — and does nothing for a
    // scroller at offset 0, which is exactly where the load-more sentinel fires.
    { name: "static", turns: 6, toolSteps: 10, splitTurn: 4 },
    // Past it from the first page: the virtualized list's own restore.
    { name: "virtualized", turns: 30, toolSteps: 2, splitTurn: 6 },
  ]) {
    test(`keeps the reader's place when an older page completes the top turn (${shape.name} list)`, async ({
      page,
    }) => {
      const rows = buildAgentTurnRows(shape.turns, shape.toolSteps);
      // Two rows into the split turn's tool steps: the newest page opens on a
      // tool result whose call — and whose question — are on the older page.
      const splitSeq =
        rows.find((row) => row.content.id === `human-${shape.splitTurn}`)!.seq +
        2;
      let olderPageRequested = false;
      let releaseOlderPage!: () => void;
      const olderPageGate = new Promise<void>((resolve) => {
        releaseOlderPage = resolve;
      });

      mockLangGraphAPI(page, {
        threads: [
          {
            thread_id: MOCK_THREAD_ID,
            title: "Agent turns",
            updated_at: "2025-06-03T12:00:00Z",
            messages: [],
          },
        ],
      });
      await page.route(
        new RegExp(`/api/threads/${MOCK_THREAD_ID}/messages/page(?:\\?.*)?$`),
        async (route) => {
          if (route.request().method() !== "GET") {
            return route.fallback();
          }
          const isLatestPage =
            new URL(route.request().url()).searchParams.get("before_seq") ===
            null;
          if (!isLatestPage) {
            olderPageRequested = true;
            await olderPageGate;
          }
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              data: rows.filter((row) =>
                isLatestPage ? row.seq >= splitSeq : row.seq < splitSeq,
              ),
              has_more: isLatestPage,
              next_before_seq: isLatestPage ? splitSeq : null,
            }),
          });
        },
      );

      await page.goto(`/workspace/chats/${MOCK_THREAD_ID}`);
      const scroller = page.getByRole("log").locator(":scope > div").first();
      await expect(
        page.getByText(`Answer ${shape.turns}`, { exact: true }),
      ).toBeVisible({ timeout: 15_000 });

      await scroller.dispatchEvent("wheel", { deltaY: -2_000 });
      await scroller.evaluate((element) => {
        element.scrollTop = 0;
        element.dispatchEvent(new Event("scroll"));
      });
      await expect
        .poll(() => olderPageRequested, { timeout: 15_000 })
        .toBe(true);

      // The split turn's answer is the second group, right under the partial
      // first one. It is what the reader is looking at, and where it sits
      // relative to the viewport is the whole property.
      const anchorRow = page.getByText(`Answer ${shape.splitTurn}`, {
        exact: true,
      });
      const offsetInViewport = async () => {
        const [row, viewport] = await Promise.all([
          anchorRow.boundingBox(),
          scroller.boundingBox(),
        ]);
        return row && viewport ? row.y - viewport.y : Number.NaN;
      };
      await expect(anchorRow).toBeVisible();
      const before = await offsetInViewport();

      releaseOlderPage();
      // The question the older page brings sits directly above the anchor, so
      // it is inside the render window of either list.
      await expect(
        page.getByText(`Question ${shape.splitTurn}`, { exact: true }),
      ).toBeAttached({ timeout: 15_000 });

      await expect
        .poll(async () => Math.abs((await offsetInViewport()) - before), {
          timeout: 5_000,
        })
        .toBeLessThanOrEqual(4);
      await expect(anchorRow).toBeVisible();
      expect(
        await scroller.evaluate((element) => element.scrollTop),
      ).toBeGreaterThan(0);
    });
  }

  test("shows a completed run duration once in the final reasoning header", async ({
    page,
  }) => {
    mockLangGraphAPI(page, {
      threads: [
        {
          thread_id: MOCK_THREAD_ID,
          title: "Multi-step duration",
          updated_at: "2025-06-03T12:00:00Z",
          messages: [
            {
              type: "human",
              id: "msg-human-duration",
              content: [{ type: "text", text: "Complete several steps" }],
            },
            {
              type: "ai",
              id: "msg-ai-duration-1",
              content: "Intermediate result",
              additional_kwargs: { turn_duration: 114 },
            },
            {
              type: "ai",
              id: "msg-ai-duration-2",
              content: "Final result",
              additional_kwargs: {
                turn_duration: 114,
                reasoning_content: "Final synthesis reasoning",
              },
            },
          ],
        },
      ],
    });

    await page.goto(`/workspace/chats/${MOCK_THREAD_ID}`);
    await expect(page.getByText("Final result")).toBeVisible({
      timeout: 15_000,
    });

    await expect(page.getByTestId("run-duration")).toHaveCount(1);
    await expect(page.getByText("Took 1m 54s")).toBeVisible();
    const disclosure = page.getByRole("button", {
      name: "Took 1m 54s Reasoning",
      exact: true,
    });
    await expect(disclosure).toBeVisible();
    await expect(disclosure).toHaveAttribute("aria-expanded", "false");
    await disclosure.click();
    await expect(page.getByText("Final synthesis reasoning")).toBeVisible();
    await disclosure.press("Enter");
    await expect(page.getByText("Final synthesis reasoning")).not.toBeVisible();
    const headerBox = await disclosure.boundingBox();
    const answerBox = await page
      .getByText("Final result", { exact: true })
      .boundingBox();
    expect(headerBox!.y + headerBox!.height).toBeLessThan(answerBox!.y);
    await expect(
      page.getByRole("button", { name: "Reasoning", exact: true }),
    ).toHaveCount(0);
  });

  test("input box recalls previous prompts with arrow keys", async ({
    page,
  }) => {
    const firstPrompt = "Summarize the latest quarterly report";
    const secondPrompt = "Turn the summary into an action plan";

    mockLangGraphAPI(page, {
      threads: [
        {
          thread_id: MOCK_THREAD_ID,
          title: "Prompt history conversation",
          updated_at: "2025-06-03T12:00:00Z",
          messages: [
            {
              type: "human",
              id: "msg-human-prompt-history-1",
              content: [{ type: "text", text: firstPrompt }],
            },
            {
              type: "ai",
              id: "msg-ai-prompt-history-1",
              content: "First answer",
            },
            {
              type: "human",
              id: "msg-human-prompt-history-2",
              content: [{ type: "text", text: secondPrompt }],
            },
            {
              type: "ai",
              id: "msg-ai-prompt-history-2",
              content: "Second answer",
            },
          ],
        },
      ],
    });

    await page.goto(`/workspace/chats/${MOCK_THREAD_ID}`);
    await expect(page.getByText("Second answer")).toBeVisible({
      timeout: 15_000,
    });

    const textarea = page.locator("textarea[name='message']");
    await expect(textarea).toBeVisible();

    await textarea.focus();
    await textarea.press("ArrowUp");
    await expect(textarea).toHaveValue(secondPrompt);

    await textarea.press("ArrowUp");
    await expect(textarea).toHaveValue(firstPrompt);

    await textarea.press("ArrowDown");
    await expect(textarea).toHaveValue(secondPrompt);

    await textarea.press("ArrowDown");
    await expect(textarea).toHaveValue("");

    await textarea.fill("draft should not be overwritten");
    await textarea.press("ArrowUp");
    await expect(textarea).toHaveValue("draft should not be overwritten");
  });

  test("deleting an inactive chat keeps the current chat open", async ({
    page,
  }) => {
    mockLangGraphAPI(page, { threads: THREADS });

    await page.goto(`/workspace/chats/${MOCK_THREAD_ID}`);
    await expect(
      page.getByText("Response in thread First conversation"),
    ).toBeVisible({ timeout: 15_000 });

    const sidebar = page.locator("[data-sidebar='sidebar']");
    const inactiveThreadItem = sidebar
      .locator("[data-sidebar='menu-item']")
      .filter({
        has: page.getByRole("button", { name: /more/i }),
        hasText: "Second conversation",
      })
      .first();
    await expect(inactiveThreadItem).toBeVisible();
    await inactiveThreadItem.hover();
    await inactiveThreadItem.getByRole("button", { name: /more/i }).click();
    await page.getByRole("menuitem", { name: /delete/i }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Delete", exact: true })
      .click();

    await expect(page).toHaveURL(new RegExp(MOCK_THREAD_ID));
    await expect(
      page.getByText("Response in thread First conversation"),
    ).toBeVisible();
    await expect(sidebar.getByText("Second conversation")).toHaveCount(0);
  });

  test("new chat does not show previous thread messages after client-side navigation", async ({
    page,
  }) => {
    mockLangGraphAPI(page, {
      threads: [
        {
          thread_id: SVG_PROMPT_THREAD_ID,
          title: "SVG artifact prompt",
          updated_at: "2025-06-03T12:00:00Z",
          messages: [
            {
              type: "human",
              id: "msg-human-svg-prompt",
              content: [
                {
                  type: "text",
                  text: `请严格执行：\n1. 使用 write_file 创建 /mnt/user-data/outputs/shared.svg，内容包含 ${SVG_PROMPT_MARKER}\n2. 最终回复只输出 Markdown 图片。`,
                },
              ],
            },
            {
              type: "ai",
              id: "msg-ai-svg-prompt",
              content: "![shared artifact](/mnt/user-data/outputs/shared.svg)",
            },
          ],
        },
      ],
    });

    await page.goto(`/workspace/chats/${SVG_PROMPT_THREAD_ID}`);
    await expect(page.getByText(SVG_PROMPT_MARKER)).toBeVisible({
      timeout: 15_000,
    });

    await page
      .locator("[data-sidebar='sidebar'] a[href='/workspace/chats/new']")
      .click();
    await page.waitForURL("**/workspace/chats/new");

    await expect(page.getByText(SVG_PROMPT_MARKER)).toBeHidden();
    await expect(page.getByPlaceholder(/how can i assist you/i)).toBeVisible();
  });

  test("new chat does not show previous optimistic user message after client-side navigation", async ({
    page,
  }) => {
    mockLangGraphAPI(page, {
      threads: [
        {
          thread_id: MOCK_THREAD_ID_2,
          title: "Destination conversation",
          updated_at: "2025-06-04T12:00:00Z",
        },
      ],
    });

    const metadataOnlyStream = async (route: Route) => {
      const body = [
        {
          event: "metadata",
          data: {
            run_id: "00000000-0000-0000-0000-000000000778",
            thread_id: MOCK_THREAD_ID,
          },
        },
        { event: "end", data: {} },
      ]
        .map((e) => `event: ${e.event}\ndata: ${JSON.stringify(e.data)}\n\n`)
        .join("");

      await route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body,
      });
    };

    await page.route("**/api/langgraph/runs/stream", metadataOnlyStream);
    await page.route(
      "**/api/langgraph/threads/*/runs/stream",
      metadataOnlyStream,
    );

    await page.goto("/workspace/chats/new");
    const textarea = page.getByPlaceholder(/how can i assist you/i);
    await expect(textarea).toBeVisible({ timeout: 15_000 });
    await textarea.fill(
      `请严格执行：使用 write_file 创建 shared.svg，内容包含 ${OPTIMISTIC_PROMPT_MARKER}。`,
    );
    await textarea.press("Enter");

    await expect(page.getByText(OPTIMISTIC_PROMPT_MARKER)).toBeVisible();

    await page.getByText("Destination conversation").click();
    await page.waitForURL(`**/workspace/chats/${MOCK_THREAD_ID_2}`);
    await expect(page.getByText(OPTIMISTIC_PROMPT_MARKER)).toHaveCount(0);

    await page
      .locator("[data-sidebar='sidebar'] a[href='/workspace/chats/new']")
      .click();
    await page.waitForURL("**/workspace/chats/new");

    await expect(page.getByText(OPTIMISTIC_PROMPT_MARKER)).toHaveCount(0);
    await expect(page.getByPlaceholder(/how can i assist you/i)).toBeVisible();
  });

  test("new chat resets immediately after a history-only thread URL update", async ({
    page,
  }) => {
    mockLangGraphAPI(page);

    await page.goto("/workspace/chats/new");
    const textarea = page.getByPlaceholder(/how can i assist you/i);
    await expect(textarea).toBeVisible({ timeout: 15_000 });
    await textarea.fill("Message that must disappear in the next new chat");
    await textarea.press("Enter");
    await expect(page.getByText("Hello from DeerFlow!")).toBeVisible({
      timeout: 15_000,
    });

    // A newly created chat changes the URL with history.replaceState so the
    // active stream is not remounted. Reproduce that history-only transition:
    // the canonical pathname becomes the UUID while useParams can stay "new".
    await page.evaluate((threadId) => {
      history.replaceState(null, "", `/workspace/chats/${threadId}`);
    }, MOCK_THREAD_ID);

    const newChatLink = page.locator(
      "[data-sidebar='sidebar'] a[href='/workspace/chats/new']",
    );
    await expect(page).toHaveURL(
      new RegExp(`/workspace/chats/${MOCK_THREAD_ID}$`),
    );
    await expect(newChatLink).toHaveAttribute("data-active", "false");

    // One click must reset the chat without a second click or unrelated UI
    // interaction forcing another render.
    await newChatLink.click();
    await expect(page).toHaveURL(/\/workspace\/chats\/new$/);
    await expect(page.getByText("Hello from DeerFlow!")).toHaveCount(0);
    await expect(textarea).toBeVisible();
  });

  test("retrying deletion of the active newly created chat returns to the new chat screen", async ({
    page,
  }) => {
    mockLangGraphAPI(page);
    let cleanupAttempts = 0;
    await page.route(/\/api\/threads\/[^/]+$/, (route) => {
      if (route.request().method() === "DELETE" && ++cleanupAttempts === 1) {
        return route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ detail: "Local cleanup failed" }),
        });
      }
      return route.fallback();
    });

    await page.goto("/workspace/chats/new");
    const textarea = page.getByPlaceholder(/how can i assist you/i);
    await expect(textarea).toBeVisible({ timeout: 15_000 });
    await textarea.fill("What should disappear after deletion?");
    await textarea.press("Enter");

    await expect(page.getByText("Hello from DeerFlow!")).toBeVisible({
      timeout: 15_000,
    });

    const sidebar = page.locator("[data-sidebar='sidebar']");
    const recentThreadItem = sidebar
      .locator("[data-sidebar='menu-item']")
      .filter({
        has: page.getByRole("button", { name: /more/i }),
        hasText: "New Chat",
      })
      .first();
    await expect(recentThreadItem).toBeVisible();
    await recentThreadItem.hover();
    await recentThreadItem.getByRole("button", { name: /more/i }).click();
    await page.getByRole("menuitem", { name: /delete/i }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Delete", exact: true })
      .click();

    // Remote deletion succeeded, but local cleanup failed. Keep the dialog
    // and streamed content until the user retries the remaining cleanup.
    await expect(
      page.getByText("Local cleanup failed", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.getByText("Hello from DeerFlow!")).toBeVisible();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Delete", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toBeHidden();
    expect(cleanupAttempts).toBe(2);

    await expect(page).toHaveURL(/\/workspace\/chats\/new$/);
    await expect(page.getByText("Previous question")).toHaveCount(0);
    await expect(page.getByText("Hello from DeerFlow!")).toHaveCount(0);
    await expect(page.getByPlaceholder(/how can i assist you/i)).toBeVisible();

    await page.goto(`/workspace/chats/${MOCK_THREAD_ID}`);
    await page.waitForURL("**/workspace/chats/new");
    await expect(page.getByText("Hello from DeerFlow!")).toHaveCount(0);
    await expect(page.getByPlaceholder(/how can i assist you/i)).toBeVisible();
  });

  test("mock thread does not load real backend run history", async ({
    page,
  }) => {
    mockLangGraphAPI(page, {
      threads: [
        {
          thread_id: DEMO_THREAD_ID,
          title: "Forecasting 2026 Trends and Opportunities",
          updated_at: "2025-06-01T12:00:00Z",
          messages: [
            {
              type: "human",
              id: `run-human-${DEMO_THREAD_ID}`,
              content: [
                {
                  type: "text",
                  text: "This run-message endpoint should not be called.",
                },
              ],
            },
          ],
        },
      ],
    });
    const backendRunHistoryUrls: string[] = [];
    await page.route(
      /\/api\/langgraph\/threads\/[^/]+\/runs(?:\?|$)/,
      (route) => {
        if (
          route.request().method() === "GET" &&
          route
            .request()
            .url()
            .includes(`/api/langgraph/threads/${DEMO_THREAD_ID}/runs`)
        ) {
          backendRunHistoryUrls.push(route.request().url());
          return route.fulfill({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({
              error: "mock=true must not load real runs",
            }),
          });
        }
        return route.fallback();
      },
    );
    await page.route(
      /\/api\/threads\/[^/]+\/runs\/[^/]+\/messages(?:\?|$)/,
      (route) => {
        if (
          route.request().method() === "GET" &&
          route.request().url().includes(`/api/threads/${DEMO_THREAD_ID}/runs/`)
        ) {
          backendRunHistoryUrls.push(route.request().url());
          return route.fulfill({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({
              error: "mock=true must not load real run messages",
            }),
          });
        }
        return route.fallback();
      },
    );

    await page.goto(`/showcase/${DEMO_THREAD_ID}`);

    await expect(
      page.getByText("What might be the trends and opportunities in 2026?"),
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByText("I've created a modern, minimalist website"),
    ).toBeVisible();
    expect(backendRunHistoryUrls).toEqual([]);
  });

  test("public showcase rejects unknown thread IDs", async ({ page }) => {
    const response = await page.goto("/showcase/not-a-bundled-demo");

    expect(response?.status()).toBe(404);
  });

  test("chats list page shows all threads", async ({ page }) => {
    mockLangGraphAPI(page, { threads: THREADS });

    await page.goto("/workspace/chats");

    // Both threads should be listed in the main content area
    const main = page.locator("main");
    await expect(main.getByText("First conversation")).toBeVisible({
      timeout: 15_000,
    });
    await expect(main.getByText("Second conversation")).toBeVisible();
  });

  test("IM channel threads show their source in thread lists", async ({
    page,
  }) => {
    mockLangGraphAPI(page, {
      threads: [
        {
          thread_id: MOCK_THREAD_ID,
          title: "Feishu conversation",
          updated_at: "2025-06-03T12:00:00Z",
          metadata: {
            channel_source: {
              type: "im_channel",
              provider: "feishu",
              chat_id: "oc_mock",
            },
          },
        },
      ],
    });

    await page.goto("/workspace/chats/new");

    const sidebarThread = page.locator(
      `a[href='/workspace/chats/${MOCK_THREAD_ID}']`,
    );
    await expect(sidebarThread).toBeVisible({ timeout: 15_000 });
    await expect(
      sidebarThread.getByRole("img", { name: "From Feishu" }),
    ).toBeVisible();

    await page.goto("/workspace/chats");

    const mainThread = page
      .locator("main")
      .locator(`a[href='/workspace/chats/${MOCK_THREAD_ID}']`);
    await expect(mainThread.getByText("Feishu conversation")).toBeVisible({
      timeout: 15_000,
    });
    await expect(mainThread.getByText("Feishu", { exact: true })).toBeVisible();
    await expect(
      mainThread.getByRole("img", { name: "From Feishu" }),
    ).toBeVisible();
  });
});
