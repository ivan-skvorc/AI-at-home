import { expect, test, type Page } from "@playwright/test";

import { mockLangGraphAPI, type MockThread } from "./utils/mock-api";

/**
 * A conversation an extension started (a Script workflows `agent()` step) shows
 * the model it ran on (FORK.md §36).
 *
 * The child is created with no recorded selection and requests no model, so
 * the composer used to show the browser's default (`models[0]` here) and then
 * record that default on the child as what it ran on. The run record holds the
 * effective model, and it wins: over nothing, and over a record an older build
 * wrote.
 */

const CHILD_ID = "00000000-0000-0000-0000-00000000c41d";
const EXTENSION_ORIGIN = {
  kind: "extension",
  namespace: "community.workflows",
};

function childThread(metadata: Record<string, unknown> = {}): MockThread {
  return {
    thread_id: CHILD_ID,
    title: "Workflow 1234abcd / review",
    metadata: { deerflow_origin: EXTENSION_ORIGIN, ...metadata },
    run_model_name: "recorded-model",
    // The extension started its run, as `AgentRuns` stamps it.
    run_origin: EXTENSION_ORIGIN,
  };
}

async function serveModels(page: Page) {
  await page.route("**/api/models", (route) =>
    route.fulfill({
      json: {
        models: [
          {
            name: "first-model",
            display_name: "First Model",
            supports_thinking: true,
          },
          {
            name: "recorded-model",
            display_name: "Recorded Model",
            supports_thinking: true,
          },
        ],
      },
    }),
  );
}

async function collectWorkflowPatches(page: Page) {
  const patches: Array<Record<string, unknown>> = [];
  await page.route(`**/api/threads/${CHILD_ID}`, async (route) => {
    if (route.request().method() === "PATCH") {
      const body = route.request().postDataJSON() as {
        metadata?: Record<string, unknown>;
      };
      if (body.metadata && "deerflow_workflow" in body.metadata) {
        patches.push(
          body.metadata.deerflow_workflow as Record<string, unknown>,
        );
      }
    }
    await route.fallback();
  });
  return patches;
}

test("a child thread shows the model its run used, not the default", async ({
  page,
}) => {
  mockLangGraphAPI(page, { threads: [childThread()] });
  await serveModels(page);
  const patches = await collectWorkflowPatches(page);

  await page.goto(`/workspace/chats/${CHILD_ID}`);

  await expect(
    page.getByRole("button", { name: /Recorded Model/ }),
  ).toBeVisible({ timeout: 15_000 });
  // The run's model is recorded; the default never is.
  await expect
    .poll(() => patches.map((patch) => patch.model_name))
    .toContain("recorded-model");
  await page.waitForTimeout(500);
  expect(patches.map((patch) => patch.model_name)).not.toContain("first-model");
});

test("the run's model replaces a default an older build recorded on the child", async ({
  page,
}) => {
  // The older build wrote the default onto the thread, then copied it into
  // this browser's own selection the next time the child was opened.
  mockLangGraphAPI(page, {
    threads: [
      childThread({ deerflow_workflow: { model_name: "first-model" } }),
    ],
  });
  await page.addInitScript((threadId) => {
    window.localStorage.setItem(
      `deerflow.thread-context.${threadId}`,
      JSON.stringify({ model_name: "first-model" }),
    );
  }, CHILD_ID);
  await serveModels(page);
  const patches = await collectWorkflowPatches(page);

  await page.goto(`/workspace/chats/${CHILD_ID}`);

  await expect(
    page.getByRole("button", { name: /Recorded Model/ }),
  ).toBeVisible({ timeout: 15_000 });
  // The record is rewritten with the run's model. A later write may add the
  // mode the composer resolves, but none puts the default back.
  await expect
    .poll(() => patches.map((patch) => patch.model_name))
    .toContain("recorded-model");
  await page.waitForTimeout(500);
  expect(new Set(patches.map((patch) => patch.model_name))).toEqual(
    new Set(["recorded-model"]),
  );
});

test("after the user runs the child with a one-turn model, its record wins", async ({
  page,
}) => {
  // The user picked Recorded Model here, then sent one turn on First Model
  // ("this turn only"): the newest run is the user's, on the one-turn model.
  mockLangGraphAPI(page, {
    threads: [
      {
        ...childThread({ deerflow_workflow: { model_name: "recorded-model" } }),
        run_model_name: "first-model",
        run_origin: undefined,
      },
    ],
  });
  await serveModels(page);
  const patches = await collectWorkflowPatches(page);

  await page.goto(`/workspace/chats/${CHILD_ID}`);

  await expect(
    page.getByRole("button", { name: /Recorded Model/ }),
  ).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(500);
  expect(patches.map((patch) => patch.model_name)).not.toContain("first-model");
});

test("a custom agent's child thread shows the model its run used", async ({
  page,
}) => {
  mockLangGraphAPI(page, {
    threads: [{ ...childThread(), agent_name: "test-agent" }],
    agents: [
      {
        name: "test-agent",
        description: "A test agent for E2E tests",
        system_prompt: "You are a test agent.",
      },
    ],
  });
  await serveModels(page);
  const patches = await collectWorkflowPatches(page);

  await page.goto(`/workspace/agents/test-agent/chats/${CHILD_ID}`);

  await expect(
    page.getByRole("button", { name: /Recorded Model/ }),
  ).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(500);
  expect(patches.map((patch) => patch.model_name)).not.toContain("first-model");
});
