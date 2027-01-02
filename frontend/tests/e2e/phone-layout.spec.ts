import { expect, test, type Locator, type Page } from "@playwright/test";

import { mockLangGraphAPI } from "./utils/mock-api";

// What a chat looks like on a phone. The mocked chat has every header action at
// once, because each one is only wide enough to matter together with the others.

const THREAD_ID = "00000000-0000-0000-0000-000000000018";
const SIDECAR_ID = "00000000-0000-0000-0000-000000000118";
const TITLE = "Quarterly report for the northern region";

const PHONES = [
  { width: 390, height: 844 },
  { width: 360, height: 740 },
];

const PAGES = [
  {
    name: "chat",
    path: `/workspace/chats/${THREAD_ID}`,
    agent_name: undefined,
    actions: [
      "Auto rename",
      "Background tasks",
      "Scheduled tasks",
      "Files",
      "Session relations",
      "Open side chat",
      "Open browser panel",
      "Export",
    ],
  },
  {
    name: "agent chat",
    path: `/workspace/agents/test-agent/chats/${THREAD_ID}`,
    agent_name: "test-agent",
    actions: [
      "Auto rename",
      "Background tasks",
      "New chat",
      "Files",
      "Open side chat",
      "Open browser panel",
      "Export",
    ],
  },
];

async function openChat(
  page: Page,
  { path, agent_name }: (typeof PAGES)[0],
  { cost = 12.34, workerStatus = "succeeded" } = {},
) {
  mockLangGraphAPI(page, {
    scheduledTasks: [
      {
        id: "task-1",
        title: "Daily report",
        prompt: "Write the report",
        thread_id: null,
        origin_thread_id: THREAD_ID,
        schedule_type: "interval",
        schedule_spec: { seconds: 86_400 },
        timezone: "UTC",
        status: "enabled",
        next_run_at: null,
        last_run_at: null,
        last_run_id: null,
        last_error: null,
        run_count: 0,
        created_at: "2026-08-08T00:00:00+00:00",
        updated_at: "2026-08-08T00:00:00+00:00",
      },
    ],
    projects: [{ id: "project-1", name: "Northern region reporting" }],
    agents: [{ name: "test-agent", description: "Phone layout test agent" }],
    threads: [
      {
        thread_id: THREAD_ID,
        title: TITLE,
        agent_name,
        metadata: agent_name ? undefined : { deerflow_project_id: "project-1" },
        artifacts: ["/mnt/user-data/outputs/report.md"],
        messages: [
          { type: "human", id: "human", content: "Write the report" },
          { type: "ai", id: "ai", content: "The report is ready." },
        ],
      },
      {
        thread_id: SIDECAR_ID,
        title: "Side chat",
        metadata: { deerflow_sidecar: true, parent_thread_id: THREAD_ID },
        messages: [
          { type: "human", id: "side-human", content: "A side question" },
          { type: "ai", id: "side-ai", content: "A side answer." },
        ],
      },
    ],
  });
  await page.route("**/api/models", (route) =>
    route.fulfill({
      json: {
        models: [
          {
            name: "model-1",
            model: "model-1",
            display_name: "A model with a long display name",
            context_window: 200_000,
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
        total_tokens: 1_234_567,
        total_input_tokens: 1_200_000,
        total_output_tokens: 34_567,
        total_runs: 1,
        by_model: {},
        by_caller: { lead_agent: 1_234_567, subagent: 0, middleware: 0 },
        currency: "USD",
        total_cost: cost,
        context_usage: {
          token_count: 90_000,
          max_context_tokens: 200_000,
          limit_tokens: 165_600,
          // A request that did not fit: the widest figure the pill shows.
          percentage: 104.6,
          request: {
            total_tokens: 173_200,
            limit_tokens: 165_600,
            percentage: 104.6,
            masked_results: 0,
            elided_results: 0,
            dropped_messages: 0,
            first_kept_message_id: null,
            model: "model-1",
          },
        },
      },
    }),
  );
  await page.route(`**/api/threads/${THREAD_ID}/coordination-tasks?**`, (r) =>
    r.fulfill({
      json: {
        tasks: [
          {
            task: {
              id: "worker-1",
              parent_thread_id: THREAD_ID,
              parent_run_id: null,
              title: "Collect the figures",
              objective: "Collect the figures",
              status: workerStatus,
              revision: 1,
              updated_at: "2026-08-08T00:00:00+00:00",
            },
            assignment: null,
            execution: null,
            waiting_for_input: false,
            authorization_required: false,
          },
        ],
        total: 1,
        limit: 100,
        offset: 0,
      },
    }),
  );
  await page.goto(path);
  await expect(page.getByText("The report is ready.")).toBeVisible({
    timeout: 15_000,
  });
}

/** The box lies inside the viewport, left to right (a sheet slides in first). */
async function expectWithinWidth(target: Locator) {
  const { width } = target.page().viewportSize()!;
  await expect
    .poll(async () => {
      const box = await target.boundingBox();
      return box !== null && box.x >= 0 && box.x + box.width <= width;
    })
    .toBe(true);
}

async function expectNoSidewaysScroll(page: Page) {
  const { width } = page.viewportSize()!;
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(width);
}

// A phone held sideways is wider than the 640 px where the full row begins.
for (const screen of [
  { width: 667, height: 375 },
  { width: 844, height: 390 },
]) {
  for (const chat of PAGES) {
    test.describe(`${chat.name} at ${screen.width} x ${screen.height} px`, () => {
      test.use({ viewport: screen, hasTouch: true });

      test("the header fits and lists its actions under More", async ({
        page,
      }) => {
        await openChat(page, chat);
        const header = page.locator("header", { hasText: TITLE });
        await expect(header.getByText("$12.34")).toBeVisible();
        await expectWithinWidth(header.getByTestId("artifact-trigger"));
        await expectNoSidewaysScroll(page);
        const title = await header.getByText(TITLE).boundingBox();
        expect(title!.width).toBeGreaterThan(40);

        await page.getByTestId("header-more").click();
        const panel = page.getByTestId("header-more-panel");
        for (const action of chat.actions) {
          const label = panel.getByText(action, { exact: true });
          // Scrolls to it and fails when something, the composer, covers it.
          await label.click({ trial: true });
        }
      });
    });
  }
}

for (const { width, title: atLeast } of [
  { width: 360, title: 40 },
  { width: 320, title: 35 },
]) {
  for (const chat of PAGES) {
    test.describe(`${chat.name} with a long cost at ${width} px`, () => {
      test.use({ viewport: { width, height: 640 }, hasTouch: true });

      test("the title stays readable", async ({ page }) => {
        await openChat(page, chat, { cost: 1234.56 });
        const header = page.locator("header", { hasText: TITLE });
        await expect(header.getByText("$1,235")).toBeVisible();
        await expect(header.getByText("$1,234.56")).toBeHidden();
        await expectWithinWidth(header.getByTestId("artifact-trigger"));
        await expectNoSidewaysScroll(page);
        const title = await header.getByText(TITLE).boundingBox();
        expect(title!.width).toBeGreaterThan(atLeast);
      });
    });
  }
}

for (const viewport of [PHONES[0]!, { width: 844, height: 390 }]) {
  test.describe(`read-aloud at ${viewport.width} x ${viewport.height} px`, () => {
    test.use({ viewport, hasTouch: true });

    test("the speaker button is in sight", async ({ page }) => {
      await page.route("**/api/voice/config", (route) =>
        route.fulfill({
          json: {
            enabled: false,
            read_aloud: true,
            read_aloud_provider: "service",
            read_aloud_host: "kokoro",
            read_aloud_max_chars: 12_000,
          },
        }),
      );
      await openChat(page, PAGES[0]!);
      // The message's own toolbar has one too, and shows it on hover only.
      const speakers = page.getByRole("button", { name: /kokoro/i });
      const opacity = (button: Locator) =>
        button.evaluate((element) => {
          let value = 1;
          for (let at: Element | null = element; at; at = at.parentElement)
            value *= Number(getComputedStyle(at).opacity);
          return value;
        });
      await expect
        .poll(async () =>
          Math.max(...(await Promise.all((await speakers.all()).map(opacity)))),
        )
        .toBe(1);
    });
  });
}

test.describe("More by keyboard and screen reader", () => {
  test.use({ viewport: PHONES[0], hasTouch: true });

  test("the focus is never lost in the closed list", async ({ page }) => {
    await openChat(page, PAGES[0]!);
    const more = page.getByTestId("header-more");
    const panel = page.getByTestId("header-more-panel");

    // A sheet gives the focus back to its action, which is hidden by then.
    await more.focus();
    await page.keyboard.press("Enter");
    await panel.getByTestId("background-tasks-trigger").focus();
    await page.keyboard.press("Enter");
    const tasks = page.getByRole("dialog", { name: "Background tasks" });
    await expect(tasks).toBeVisible();
    await expect(panel).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(tasks).toBeHidden();
    await expect(more).toBeFocused();
    await expect(panel).toBeHidden();

    // One Escape closes the list, also when the action shows a tooltip.
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    const files = panel.getByTestId("thread-files-trigger");
    while (!(await files.evaluate((node) => node === document.activeElement))) {
      await page.keyboard.press("Tab");
    }
    await expect(page.getByRole("tooltip")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(more).toBeFocused();

    // Going on past the last action closes it as well.
    await page.keyboard.press("Enter");
    const items = panel.locator("a, button");
    await items.last().focus();
    await expect(panel).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(panel).toBeHidden();
    await expect(page.getByTestId("artifact-trigger")).toBeFocused();
  });

  for (const [workerStatus, name] of [
    ["succeeded", "More actions"],
    ["running", "More actions something is running or waiting"],
  ] as const) {
    test(`the closed list is called "${name}" with a ${workerStatus} worker`, async ({
      page,
    }) => {
      await openChat(page, PAGES[0]!, { workerStatus });
      const more = page.getByTestId("header-more");
      await expect(
        page.getByTestId("header-more-panel").locator("[aria-expanded]"),
      ).not.toHaveCount(0);
      await expect(more).toHaveAccessibleName(name);
      await expect(page.getByTestId("header-more-active")).toBeVisible({
        visible: workerStatus === "running",
      });
    });
  }
});

for (const phone of PHONES) {
  for (const chat of PAGES) {
    test.describe(`${chat.name} at ${phone.width} px`, () => {
      test.use({ viewport: phone, hasTouch: true });

      test("the header, the messages and the composer fit", async ({
        page,
      }) => {
        await openChat(page, chat);
        const header = page.locator("header", { hasText: TITLE });
        // Everything that can widen the header has arrived.
        await expect(header.getByText("$12.34")).toBeVisible();
        await expect(header.getByTestId("artifact-trigger")).toBeVisible();
        await expect(page.getByTestId("sidecar-header-trigger")).toHaveCount(1);

        await expectNoSidewaysScroll(page);
        expect(
          await header.evaluate((row) => row.scrollWidth - row.clientWidth),
        ).toBeLessThanOrEqual(0);
        const title = await header.getByText(TITLE).boundingBox();
        expect(title!.width).toBeGreaterThan(40);
        if (chat.name === "chat") {
          const project = header.getByRole("link", {
            name: /northern region/i,
          });
          const badge = await project.boundingBox();
          const pill = await header
            .getByRole("button", { name: /12\.34/ })
            .boundingBox();
          expect(badge!.x + badge!.width).toBeLessThanOrEqual(pill!.x);
        }
        await expectWithinWidth(header.getByTestId("artifact-trigger"));

        await expectWithinWidth(page.getByPlaceholder(/how can i assist you/i));
        await expectWithinWidth(
          page.getByRole("button", { name: /copy to clipboard/i }).last(),
        );
      });

      test("the open model picker fits", async ({ page }) => {
        await openChat(page, chat);
        await page
          .getByRole("button", { name: /A model with a long display name/ })
          .click();
        const picker = page.getByRole("dialog");
        await expect(picker).toBeVisible();
        await expectWithinWidth(picker);
      });

      test("every header action is under More", async ({ page }) => {
        await openChat(page, chat);
        const more = page.getByTestId("header-more");
        const panel = page.getByTestId("header-more-panel");
        await expect(panel).toBeHidden();
        await expect(more).toHaveAttribute("aria-expanded", "false");

        await more.click();
        await expect(more).toHaveAttribute("aria-expanded", "true");
        for (const action of chat.actions) {
          const label = panel.getByText(action, { exact: true });
          await expect(label).toBeVisible();
          await expectWithinWidth(label);
        }

        // A tap elsewhere and Escape close it.
        await page
          .getByTestId("main-message-list")
          .click({ position: { x: 8, y: phone.height / 2 } });
        await expect(panel).toBeHidden();
        await more.click();
        await page.keyboard.press("Escape");
        await expect(panel).toBeHidden();
        await expect(more).toBeFocused();
      });

      test("what an action opens stays open after More closes", async ({
        page,
      }) => {
        await openChat(page, chat);
        const more = page.getByTestId("header-more");
        const panel = page.getByTestId("header-more-panel");

        await more.click();
        await panel.getByTestId("background-tasks-trigger").click();
        const tasks = page.getByRole("dialog", { name: "Background tasks" });
        await expect(tasks).toBeVisible();
        await expect(panel).toBeHidden();
        await expectWithinWidth(tasks);
        await page.keyboard.press("Escape");
        await expect(tasks).toBeHidden();

        // The export menu hangs from its button, so More stays open under it.
        await more.click();
        await panel.getByRole("button", { name: "Export" }).click();
        const download = page.waitForEvent("download");
        await page.getByRole("menuitem", { name: /markdown/i }).click();
        await download;
        await expect(panel).toBeHidden();
        // A finger does not rest on the page: a pointer left over the notice
        // would keep it there, in front of the header.
        await page.mouse.move(10, 400);
        await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, {
          timeout: 15_000,
        });

        await more.click();
        await panel.getByTestId("thread-files-trigger").click();
        const files = page.getByRole("dialog");
        await expect(files.getByRole("tab", { name: "Files" })).toBeVisible();
        await expect(panel).toBeHidden();
        await expectNoSidewaysScroll(page);
      });
    });
  }
}

// The greeting hangs above the composer, so the page has to keep room for it.
// The last two are no phones: a small window, and a laptop's at 150% scaling.
for (const screen of [
  { width: 390, height: 844 },
  { width: 390, height: 664 },
  { width: 360, height: 640 },
  { width: 320, height: 568 },
  { width: 667, height: 375 },
  { width: 844, height: 390 },
  { width: 640, height: 500 },
  { width: 1280, height: 585 },
]) {
  test.describe(`an empty chat with two apps at ${screen.width} x ${screen.height} px`, () => {
    test.use({ viewport: screen, hasTouch: true });

    test("the greeting and both buttons fit above the composer", async ({
      page,
    }) => {
      mockLangGraphAPI(page, {
        features: {
          companionApps: {
            stockton_url: "http://server.example:8028",
            frontal_robotomy_url: "http://pc.example:8742",
          },
        },
      });
      await page.goto("/workspace/chats/new");
      const stockton = page.getByRole("link", { name: "Stockton" });
      const frontalRobotomy = page.getByRole("link", {
        name: "Frontal Robotomy",
      });
      const composer = page
        .locator("form")
        .filter({ has: page.getByPlaceholder(/how can i assist you/i) });
      await expect(stockton).toBeVisible({ timeout: 15_000 });

      await expectNoSidewaysScroll(page);
      // The name is there twice: for a screen reader, and as drawn.
      for (const part of [
        page.getByText("Hello, again!").last(),
        stockton,
        frontalRobotomy,
        composer,
      ]) {
        await expect(part).toBeInViewport({ ratio: 1 });
      }
      const top = (await composer.boundingBox())!.y;
      for (const button of [stockton, frontalRobotomy]) {
        const box = (await button.boundingBox())!;
        expect(box.y + box.height).toBeLessThanOrEqual(top);
        // Fails when something, the header, covers it.
        await button.click({ trial: true });
      }
    });
  });
}
