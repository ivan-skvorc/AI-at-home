import { expect, test } from "@playwright/test";

import { handleRunStream, mockLangGraphAPI } from "./utils/mock-api";

const MODELS = [
  {
    name: "m1",
    model: "m1",
    display_name: "Model One",
    supports_thinking: false,
    supports_reasoning_effort: false,
    supports_tools: true,
  },
  {
    name: "m2",
    model: "m2",
    display_name: "Model Two",
    supports_thinking: false,
    supports_reasoning_effort: false,
    supports_tools: false,
  },
];

test.describe("Subagent dropdown (Ultra mode)", () => {
  test("renders the Subagent model selector when Ultra mode is active", async ({
    page,
  }) => {
    mockLangGraphAPI(page);
    // Override the empty default models list.
    await page.route("**/api/models", (route) =>
      route.request().method() === "GET"
        ? route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              models: MODELS,
              token_usage: { enabled: false },
            }),
          })
        : route.fallback(),
    );
    // Preseed Ultra mode so the composer should render the subagent selector.
    await page.addInitScript(() => {
      window.localStorage.setItem(
        "deerflow.local-settings",
        JSON.stringify({ context: { mode: "ultra", model_name: "m1" } }),
      );
    });

    await page.goto("/workspace/chats/new");
    await expect(page.getByPlaceholder(/how can i assist you/i)).toBeVisible({
      timeout: 20_000,
    });

    // The subagent selector shows a "Subagent" label + "Follow lead" default.
    await expect(page.getByText("Subagent", { exact: true })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText("Follow lead", { exact: true })).toBeVisible();
  });

  test("selecting Ultra from the mode menu reveals the Subagent selector", async ({
    page,
  }) => {
    mockLangGraphAPI(page);
    await page.route("**/api/models", (route) =>
      route.request().method() === "GET"
        ? route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              models: MODELS,
              token_usage: { enabled: false },
            }),
          })
        : route.fallback(),
    );
    // Start in Pro so the mode trigger is easy to target, then switch to Ultra.
    await page.addInitScript(() => {
      window.localStorage.setItem(
        "deerflow.local-settings",
        JSON.stringify({ context: { mode: "pro", model_name: "m1" } }),
      );
    });

    await page.goto("/workspace/chats/new");
    await expect(page.getByPlaceholder(/how can i assist you/i)).toBeVisible({
      timeout: 20_000,
    });

    // Not visible while in Pro mode.
    await expect(page.getByText("Subagent", { exact: true })).toHaveCount(0);

    // Open the mode menu (trigger shows the current mode "Pro") and pick Ultra.
    await page.getByRole("button").filter({ hasText: /^Pro$/ }).first().click();
    await page.getByRole("menuitem").filter({ hasText: "Ultra" }).click();

    // Now the subagent selector appears.
    await expect(page.getByText("Subagent", { exact: true })).toBeVisible({
      timeout: 15_000,
    });
  });
});

test.describe("Subagent dropdown (narrow composer)", () => {
  test.use({ viewport: { width: 420, height: 900 } });
  test("subagent selector stays visible on a narrow composer in Ultra mode", async ({
    page,
  }) => {
    mockLangGraphAPI(page);
    await page.route("**/api/models", (route) =>
      route.request().method() === "GET"
        ? route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              models: MODELS,
              token_usage: { enabled: false },
            }),
          })
        : route.fallback(),
    );
    await page.addInitScript(() => {
      window.localStorage.setItem(
        "deerflow.local-settings",
        JSON.stringify({ context: { mode: "ultra", model_name: "m1" } }),
      );
    });
    await page.goto("/workspace/chats/new");
    await expect(page.getByPlaceholder(/how can i assist you/i)).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByText("Subagent", { exact: true })).toBeVisible({
      timeout: 15_000,
    });
  });
});

// FORK.md §3: one model for all kinds of subagent, and one per kind.
test.describe("Subagent models per kind on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("two kinds get a model each, and the run carries the table", async ({
    page,
  }) => {
    mockLangGraphAPI(page);
    await page.route("**/api/models", (route) =>
      route.request().method() === "GET"
        ? route.fulfill({
            json: { models: MODELS, token_usage: { enabled: false } },
          })
        : route.fallback(),
    );
    await page.route("**/api/subagents", (route) =>
      route.fulfill({
        json: {
          subagents: [
            { name: "general-purpose" },
            { name: "coder", model_setting: "m2" },
            { name: "test-runner" },
          ].map((kind) => ({
            display_name: null,
            description: "Does its work",
            model: "inherit",
            enabled: true,
            source: "builtin",
            editable: false,
            conflict: false,
            config_overrides: {},
            max_turns: 50,
            timeout_seconds: 900,
            ...kind,
          })),
        },
      }),
    );
    let context: Record<string, unknown> | undefined;
    await page.route("**/runs/stream", (route) => {
      context = (
        route.request().postDataJSON() as { context?: Record<string, unknown> }
      ).context;
      return handleRunStream(route);
    });
    await page.addInitScript(() => {
      window.localStorage.setItem(
        "deerflow.local-settings",
        JSON.stringify({ context: { mode: "ultra", model_name: "m1" } }),
      );
    });

    await page.goto("/workspace/chats/new");
    const textarea = page.getByPlaceholder(/how can i assist you/i);
    await expect(textarea).toBeVisible({ timeout: 20_000 });
    const trigger = page.getByRole("button", { name: /^Subagent/ });
    // Settings gives one kind a model, so "Follow lead" would be untrue.
    await expect(trigger).toHaveText("SubagentBy kind");
    await trigger.click();

    const dialog = page.getByTestId("subagent-models-dialog");
    const picker = (kind: string) =>
      dialog.getByRole("button", { name: `Model for ${kind}`, exact: true });
    await expect(picker("coder")).toHaveText("Default: Model Two");
    const box = (await dialog.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);

    for (const [kind, model] of [
      ["general-purpose", "Model One"],
      ["test-runner", "Model Two"],
    ] as const) {
      await picker(kind).click();
      await page.getByRole("option", { name: model }).click();
      await expect(picker(kind)).toHaveText(model);
    }
    await dialog.getByRole("button", { name: "Done" }).click();
    await expect(trigger).toHaveText("SubagentBy kind (2)");

    await textarea.fill("Delegate this");
    await textarea.press("Enter");
    await expect
      .poll(() => context?.subagent_models)
      .toEqual({ "general-purpose": "m1", "test-runner": "m2" });
    expect(context).not.toHaveProperty("subagent_model_name");
  });
});
