import { expect, test, type Page } from "@playwright/test";

import {
  mockLangGraphAPI,
  THREAD_FOLDER_METADATA_KEY,
  THREAD_PROJECT_METADATA_KEY,
  type MockThread,
} from "./utils/mock-api";

// Sub-conversations: the threads an extension created for a conversation
// (Script workflows' agent() steps) are listed under that conversation in a
// collapsible group, like a folder's chats. These tests drive the sidebar
// through the mocked thread search: the group is closed by default and counts
// its rows, opening it shows the rows indented under the parent and nowhere
// else, the choice survives a reload, opening a step's URL reveals it, a parent
// the first page does not hold is fetched on its own, a deleted parent leaves
// its steps at the top level, and a parent filed in a folder takes its steps
// along.

const PARENT = "00000000-0000-0000-0000-000000000c01";
const PLAN = "00000000-0000-0000-0000-000000000c02";
const REVIEW = "00000000-0000-0000-0000-000000000c03";
const OTHER = "00000000-0000-0000-0000-000000000c04";
const WORKFLOWS = {
  deerflow_origin: { kind: "extension", namespace: "community.workflows" },
};

function step(
  threadId: string,
  title: string,
  updatedAt: string,
  parentId = PARENT,
): MockThread {
  return {
    thread_id: threadId,
    title,
    updated_at: updatedAt,
    metadata: { ...WORKFLOWS, deerflow_parent_thread_id: parentId },
  };
}

const PARENT_THREAD: MockThread = {
  thread_id: PARENT,
  title: "Refactor the auth module",
  updated_at: "2026-11-01T10:00:00Z",
};
const OTHER_THREAD: MockThread = {
  thread_id: OTHER,
  title: "Weekly numbers",
  updated_at: "2026-11-01T10:03:00Z",
};
const THREADS: MockThread[] = [
  step(REVIEW, "Review the changes", "2026-11-01T10:06:00Z"),
  step(PLAN, "Plan the refactor", "2026-11-01T10:05:00Z"),
  OTHER_THREAD,
  PARENT_THREAD,
];

const sidebar = (page: Page) => page.locator("[data-sidebar='sidebar']");
const chatRow = (page: Page, threadId: string) =>
  sidebar(page).locator(
    `a[data-sidebar="menu-button"][href="/workspace/chats/${threadId}"]`,
  );
const groupToggle = (page: Page, threadId: string) =>
  chatRow(page, threadId)
    .locator("xpath=..")
    .getByTestId("thread-children-toggle");

async function rootListHrefs(page: Page): Promise<string[]> {
  return page
    .getByTestId("chat-root-list")
    .locator('a[data-sidebar="menu-button"]')
    .evaluateAll((links) =>
      links.map((link) => link.getAttribute("href") ?? ""),
    );
}

const path = (threadId: string) => `/workspace/chats/${threadId}`;

test.describe("Sidebar sub-conversations", () => {
  test("a conversation's steps are collapsed under it, with a count", async ({
    page,
  }) => {
    mockLangGraphAPI(page, { threads: THREADS });
    await page.goto("/workspace/chats/new");

    await expect(chatRow(page, PARENT)).toBeVisible({ timeout: 15_000 });
    const toggle = groupToggle(page, PARENT);
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toHaveAccessibleName(
      "Show 2 sub-conversations of “Refactor the auth module”",
    );
    await expect(
      chatRow(page, PARENT).getByTestId("thread-children-count"),
    ).toHaveText("2");
    await expect(chatRow(page, PLAN)).toHaveCount(0);
    await expect(chatRow(page, REVIEW)).toHaveCount(0);
    // The group is lifted by its freshest step, above the newer-looking chat.
    expect(await rootListHrefs(page)).toEqual([path(PARENT), path(OTHER)]);
  });

  test("opening the group shows the steps indented under the parent only, and it stays open across a reload", async ({
    page,
  }) => {
    mockLangGraphAPI(page, { threads: THREADS });
    await page.goto("/workspace/chats/new");
    await groupToggle(page, PARENT).click();

    await expect(groupToggle(page, PARENT)).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(await rootListHrefs(page)).toEqual([
      path(PARENT),
      path(REVIEW),
      path(PLAN),
      path(OTHER),
    ]);
    await expect(chatRow(page, PLAN)).toHaveCount(1);
    await expect(chatRow(page, PLAN)).toHaveAttribute(
      "data-extension-parent-id",
      PARENT,
    );
    await expect(chatRow(page, PLAN)).toHaveAccessibleName(
      "Plan the refactor, sub-conversation of Refactor the auth module",
    );
    const parentBox = await chatRow(page, PARENT)
      .locator("xpath=..")
      .boundingBox();
    const stepBox = await chatRow(page, PLAN).locator("xpath=..").boundingBox();
    if (!parentBox || !stepBox) {
      throw new Error("a row has no box");
    }
    expect(stepBox.x).toBeGreaterThan(parentBox.x + 8);

    await page.reload();
    await expect(chatRow(page, PLAN)).toBeVisible({ timeout: 15_000 });
    await expect(groupToggle(page, PARENT)).toHaveAttribute(
      "aria-expanded",
      "true",
    );

    await groupToggle(page, PARENT).click();
    await expect(chatRow(page, PLAN)).toHaveCount(0);
    await page.reload();
    await expect(chatRow(page, PARENT)).toBeVisible({ timeout: 15_000 });
    await expect(groupToggle(page, PARENT)).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    await expect(chatRow(page, PLAN)).toHaveCount(0);
  });

  test("opening a step's URL reveals it under its parent", async ({ page }) => {
    mockLangGraphAPI(page, { threads: THREADS });
    await page.goto(path(PLAN));

    await expect(chatRow(page, PLAN)).toBeVisible({ timeout: 15_000 });
    await expect(chatRow(page, PLAN)).toHaveAttribute("data-active", "true");
    await expect(groupToggle(page, PARENT)).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  test("a parent the first page does not hold is fetched, and its group forms", async ({
    page,
  }) => {
    // Three fresh steps and 47 chats fill the first page of 50; the
    // conversation they belong to is the 51st, on page two.
    const fillers: MockThread[] = Array.from({ length: 47 }, (_, index) => ({
      thread_id: `00000000-0000-0000-0000-0000000d${String(index).padStart(4, "0")}`,
      title: `Earlier chat ${index + 1}`,
      updated_at: new Date(Date.UTC(2026, 10, 1, 9, 59 - index)).toISOString(),
    }));
    const threads: MockThread[] = [
      step(REVIEW, "Review the changes", "2026-11-01T10:06:00Z"),
      step(PLAN, "Plan the refactor", "2026-11-01T10:05:00Z"),
      step(
        "00000000-0000-0000-0000-000000000c05",
        "Write the tests",
        "2026-11-01T10:04:00Z",
      ),
      ...fillers,
      { ...PARENT_THREAD, updated_at: "2026-10-01T10:00:00Z" },
    ];
    mockLangGraphAPI(page, { threads });
    const parentReads: string[] = [];
    page.on("request", (request) => {
      if (
        request.method() === "GET" &&
        new URL(request.url()).pathname.endsWith(`/threads/${PARENT}`)
      ) {
        parentReads.push(request.url());
      }
    });
    await page.goto("/workspace/chats/new");

    await expect(groupToggle(page, PARENT)).toBeVisible({ timeout: 15_000 });
    await expect(
      chatRow(page, PARENT).getByTestId("thread-children-count"),
    ).toHaveText("3");
    expect(parentReads.length).toBeGreaterThan(0);
    await expect(chatRow(page, PLAN)).toHaveCount(0);
    expect((await rootListHrefs(page))[0]).toBe(path(PARENT));
  });

  test("deleting a parent leaves its steps at the top level", async ({
    page,
  }) => {
    mockLangGraphAPI(page, { threads: THREADS });
    await page.goto("/workspace/chats/new");
    const parent = chatRow(page, PARENT);
    await parent.hover();
    await parent
      .locator("xpath=..")
      .getByRole("button", { name: "More" })
      .click();
    await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
    const dialog = page.getByRole("dialog", {
      name: "Delete chat",
      exact: true,
    });
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(dialog).toBeHidden();

    await expect(chatRow(page, PARENT)).toHaveCount(0);
    await expect(chatRow(page, PLAN)).toBeVisible();
    await expect(chatRow(page, REVIEW)).toBeVisible();
    await expect(page.getByTestId("thread-children-toggle")).toHaveCount(0);
    await expect(chatRow(page, PLAN)).not.toHaveAttribute(
      "data-extension-parent-id",
      /.+/,
    );
    expect(await rootListHrefs(page)).toEqual([
      path(REVIEW),
      path(PLAN),
      path(OTHER),
    ]);
  });

  test("a parent filed in a folder takes its steps into the folder", async ({
    page,
  }) => {
    const folderId = "folder-work";
    mockLangGraphAPI(page, {
      threads: [
        ...THREADS.filter((thread) => thread.thread_id !== PARENT),
        {
          ...PARENT_THREAD,
          metadata: { [THREAD_FOLDER_METADATA_KEY]: folderId },
        },
      ],
      chatFolders: [{ id: folderId, name: "Work" }],
    });
    await page.goto("/workspace/chats/new");
    const folder = page.getByTestId("chat-folder-row").filter({
      hasText: "Work",
    });
    await expect(folder).toBeVisible({ timeout: 15_000 });
    await expect(folder.getByTestId("chat-folder-count")).toHaveText("3");
    await folder.getByRole("button").first().click();

    const inside = page.locator(
      `[data-testid='chat-folder-children'][data-folder-id='${folderId}']`,
    );
    await inside.getByTestId("thread-children-toggle").click();
    await expect(inside.locator(`a[href="${path(PLAN)}"]`)).toHaveAttribute(
      "data-extension-parent-id",
      PARENT,
    );
    await expect(inside.locator(`a[href="${path(REVIEW)}"]`)).toBeVisible();
    expect(await rootListHrefs(page)).toEqual([path(OTHER)]);
  });

  test("a step that follows its conversation's folder and project says so in its menus", async ({
    page,
  }) => {
    const folderId = "folder-work";
    const projectId = "project-launch";
    mockLangGraphAPI(page, {
      threads: [
        ...THREADS.filter((thread) => thread.thread_id !== PARENT),
        {
          ...PARENT_THREAD,
          metadata: {
            [THREAD_FOLDER_METADATA_KEY]: folderId,
            [THREAD_PROJECT_METADATA_KEY]: projectId,
          },
        },
      ],
      chatFolders: [{ id: folderId, name: "Work" }],
      projects: [{ id: projectId, name: "Launch" }],
    });
    await page.goto("/workspace/chats/new");
    const folder = page.getByTestId("chat-folder-row").filter({
      hasText: "Work",
    });
    await expect(folder).toBeVisible({ timeout: 15_000 });
    await folder.getByRole("button").first().click();
    const inside = page.locator(
      `[data-testid='chat-folder-children'][data-folder-id='${folderId}']`,
    );
    await inside.getByTestId("thread-children-toggle").click();
    const plan = inside.locator(`a[href="${path(PLAN)}"]`);
    await plan.hover();
    await plan
      .locator("xpath=..")
      .getByRole("button", { name: "More" })
      .click();

    // It has no folder of its own to clear, and the root list cannot hold it
    // while its conversation is filed: greyed, with the reason beside it.
    await page.getByRole("menuitem", { name: "Move to folder" }).hover();
    await expect(
      page.getByRole("menuitem", { name: "No folder" }),
    ).toHaveAttribute("aria-disabled", "true");
    await expect(
      page.getByRole("menuitem", { name: "Work", exact: true }),
    ).toHaveAttribute("aria-disabled", "true");
    await expect(page.getByTestId("thread-follows-folder-hint")).toHaveText(
      "Stays in its conversation's folder",
    );

    // The project it renders in is the checked one, with nothing to remove.
    await page.getByRole("menuitem", { name: "Move to project" }).hover();
    await expect(
      page
        .getByRole("menuitem", { name: "Launch" })
        .locator("svg.lucide-check"),
    ).toHaveCount(1);
    await expect(
      page.getByRole("menuitem", { name: "Remove from project" }),
    ).toHaveCount(0);
    await expect(page.getByTestId("thread-follows-project-hint")).toHaveText(
      "Stays in its conversation's project",
    );
  });
});
