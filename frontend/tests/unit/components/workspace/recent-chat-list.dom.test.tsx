import {
  afterEach,
  beforeEach,
  describe,
  expect,
  rs,
  test,
} from "@rstest/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";

const nav = rs.hoisted(() => ({ activeThreadId: null as string | null }));
// The sidebar's parent lookup is the only thread read these lists make; every
// other list read comes from the seeded cache.
const api = rs.hoisted(() => ({ getThread: rs.fn() }));

rs.mock("next/navigation", () => ({
  useRouter: () => ({ push: rs.fn(), replace: rs.fn(), refresh: rs.fn() }),
  usePathname: () =>
    nav.activeThreadId
      ? `/workspace/chats/${nav.activeThreadId}`
      : "/workspace/chats",
  useSearchParams: () => new URLSearchParams(),
  useParams: () =>
    nav.activeThreadId ? { thread_id: nav.activeThreadId } : {},
}));
rs.mock("@/core/api", () => ({
  getAPIClient: () => ({ threads: { get: api.getThread } }),
}));

import { SidebarProvider } from "@/components/ui/sidebar";
import { RecentChatList } from "@/components/workspace/recent-chat-list";
import { ThreadDeleteDialogProvider } from "@/components/workspace/thread-delete-dialog";
import { AuthProvider } from "@/core/auth/AuthProvider";
import type { User } from "@/core/auth/types";
import type { Locale } from "@/core/i18n";
import { I18nProvider } from "@/core/i18n/context";
import {
  INFINITE_THREADS_QUERY_KEY_PREFIX,
  type InfiniteThreadsData,
} from "@/core/threads/hooks";
import type { AgentThread } from "@/core/threads/types";
import { EXPANDED_PARENTS_STORAGE_KEY } from "@/core/threads/use-expanded-parents";

import { expectNoRawIdentifiers } from "../../helpers/readable";

const RUN_THREAD = "83d5133d-f8aa-4095-9bba-2aca03f8f61c";
const FEISHU_THREAD = "4b0f3c55-0c1e-4f0a-9d7e-5f1f8f0b6e21";
const GITHUB_THREAD = "f7f4a0c2-6a43-4c55-b6a8-1bb2b8e2d3a9";
const OWN_THREAD = "c04264b7-891e-451a-92af-8c084e1eed55";

function thread(
  id: string,
  title: string,
  metadata: Record<string, unknown>,
  unread: boolean,
): AgentThread {
  return {
    thread_id: id,
    created_at: "2026-10-05T12:00:00Z",
    updated_at: "2026-10-05T12:22:04Z",
    metadata,
    status: "idle",
    values: { title },
    unread,
  } as unknown as AgentThread;
}

const THREADS: AgentThread[] = [
  thread(
    RUN_THREAD,
    "Release checklist reminder · 10-05 20:21",
    { deerflow_origin: { kind: "schedule" }, scheduled_task_id: "task-1" },
    true,
  ),
  thread(
    FEISHU_THREAD,
    "Weekly numbers",
    { channel_source: { type: "im_channel", provider: "feishu" } },
    true,
  ),
  thread(
    GITHUB_THREAD,
    "Review the docs PR",
    {
      deerflow_origin: { kind: "github", provider: "github" },
      channel_source: { type: "im_channel", provider: "github" },
    },
    false,
  ),
  thread(OWN_THREAD, "Every weekday at 9am, check the release", {}, false),
];

const clients: QueryClient[] = [];

function renderList(
  locale: Locale,
  activeThreadId: string | null = null,
  {
    threads = THREADS,
    seed,
  }: {
    threads?: AgentThread[];
    /** Writes to the query cache before the list mounts. */
    seed?: (queryClient: QueryClient) => void;
  } = {},
) {
  nav.activeThreadId = activeThreadId;
  document.cookie = `locale=${locale}; path=/`;
  // Cached thread pages never go stale, so the list renders them without a
  // backend.
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  clients.push(queryClient);
  queryClient.setQueryData<InfiniteThreadsData>(
    [...INFINITE_THREADS_QUERY_KEY_PREFIX, { archived: false }],
    {
      pages: [{ threads, hiddenCount: 0, hasMore: false }],
      pageParams: [0],
    },
  );
  seed?.(queryClient);
  const user = {
    id: "user-1",
    email: "user@example.test",
    system_role: "user",
  } as User;
  const tree = () => (
    <I18nProvider initialLocale={locale}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider initialUser={user}>
          <SidebarProvider>
            <ThreadDeleteDialogProvider>
              <RecentChatList />
            </ThreadDeleteDialogProvider>
          </SidebarProvider>
        </AuthProvider>
      </QueryClientProvider>
    </I18nProvider>
  );
  const view = render(tree());
  return {
    ...view,
    /** Client-side navigation: the sidebar stays mounted, the route changes. */
    navigate: (threadId: string | null) => {
      nav.activeThreadId = threadId;
      view.rerender(tree());
    },
  };
}

function rowLink(threadId: string): HTMLElement {
  const link = document.querySelector<HTMLElement>(
    `a[href="/workspace/chats/${threadId}"]`,
  );
  expect(link).not.toBeNull();
  return link!;
}

beforeEach(() => {
  api.getThread
    .mockReset()
    .mockRejectedValue(Object.assign(new Error("Not found"), { status: 404 }));
});

afterEach(() => {
  cleanup();
  window.localStorage.removeItem(EXPANDED_PARENTS_STORAGE_KEY);
  nav.activeThreadId = null;
  document.cookie = "locale=; max-age=0; path=/";
  clients.splice(0).forEach((client) => client.clear());
});

describe("RecentChatList origin markers and unread state", () => {
  test("an unread scheduled run shows the clock, its title and the dot", async () => {
    renderList("en-US");
    const link = await screen.findByRole("link", {
      name: "Scheduled run, Release checklist reminder · 10-05 20:21, unread",
    });
    expect(link.getAttribute("data-unread")).toBe("true");
    expect(
      within(link).getByRole("img", { name: "Scheduled run" }),
    ).not.toBeNull();
    const dot = within(link).getByTestId("thread-unread-dot");
    expect(dot.textContent).toBe("Unread");
    expect(dot.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });

  test("an IM thread shows its provider icon, chip and dot; a read thread has no dot", async () => {
    renderList("en-US");
    const feishu = await screen.findByRole("link", {
      name: "From Feishu, Weekly numbers, unread",
    });
    expect(
      within(feishu).getByRole("img", { name: "From Feishu" }),
    ).not.toBeNull();
    // The provider chip: localized name, "From …" tooltip.
    expect(
      within(feishu).getByText("Feishu").parentElement?.getAttribute("title"),
    ).toBe("From Feishu");
    expect(within(feishu).queryByTestId("thread-unread-dot")).not.toBeNull();

    const github = rowLink(GITHUB_THREAD);
    expect(
      within(github).getByRole("img", { name: "From GitHub" }),
    ).not.toBeNull();
    expect(within(github).queryByTestId("thread-unread-dot")).toBeNull();
    expect(github.getAttribute("aria-label")).toBeNull();

    const own = rowLink(OWN_THREAD);
    expect(within(own).queryByTestId("thread-origin-icon")).toBeNull();
    expect(within(own).queryByTestId("thread-unread-dot")).toBeNull();
  });

  test("the open thread never shows the dot, even while it is unread", async () => {
    renderList("en-US", RUN_THREAD);
    await screen.findByRole("link", {
      name: "From Feishu, Weekly numbers, unread",
    });
    const active = rowLink(RUN_THREAD);
    expect(active.getAttribute("data-active")).toBe("true");
    expect(within(active).queryByTestId("thread-unread-dot")).toBeNull();
    expect(active.getAttribute("aria-label")).toBeNull();
    expect(active.getAttribute("data-unread")).toBeNull();
    // The marker stays: it says who created the thread, not whether it is read.
    expect(
      within(active).getByRole("img", { name: "Scheduled run" }),
    ).not.toBeNull();
  });

  test("zh-CN labels read naturally", async () => {
    renderList("zh-CN");
    const run = await screen.findByRole("link", {
      name: "定时运行，Release checklist reminder · 10-05 20:21，未读",
    });
    expect(within(run).getByRole("img", { name: "定时运行" })).not.toBeNull();
    expect(within(run).getByTestId("thread-unread-dot").textContent).toBe(
      "未读",
    );
    const feishu = screen.getByRole("link", {
      name: "来自飞书，Weekly numbers，未读",
    });
    expect(
      within(feishu).getByRole("img", { name: "来自飞书" }),
    ).not.toBeNull();
    expect(
      within(feishu).getByText("飞书").parentElement?.getAttribute("title"),
    ).toBe("来自飞书");
    expect(
      within(rowLink(GITHUB_THREAD)).getByRole("img", { name: "来自 GitHub" }),
    ).not.toBeNull();
  });

  test("the list shows no raw identifiers", async () => {
    const { container } = renderList("en-US");
    await screen.findByRole("link", {
      name: "From Feishu, Weekly numbers, unread",
    });
    expectNoRawIdentifiers(container);
    expect(container.textContent).not.toContain("feishu");
    expect(container.textContent).not.toContain("channel");
  });
});

const PARENT_ID = "e9d2a7c1-5b3f-4c0e-8a61-2f4b9d7c3e10";
const PLAN_ID = "1a2b3c4d-0000-4000-8000-00000000a001";
const REVIEW_ID = "1a2b3c4d-0000-4000-8000-00000000a002";
const OTHER_ID = "7c6b5a49-3e2d-4f1a-9b8c-0d1e2f3a4b5c";
const WORKFLOWS = {
  deerflow_origin: { kind: "extension", namespace: "community.workflows" },
};

function at(minute: number, item: AgentThread): AgentThread {
  const timestamp = new Date(Date.UTC(2026, 9, 5, 12, minute)).toISOString();
  return { ...item, created_at: timestamp, updated_at: timestamp };
}

const PARENT = at(1, thread(PARENT_ID, "Refactor the auth module", {}, false));
// Before its first run ends a step has no display title, only its own name.
const PLAN = at(
  4,
  thread(
    PLAN_ID,
    "",
    {
      ...WORKFLOWS,
      deerflow_parent_thread_id: PARENT_ID,
      title: "Workflow 1a2b3c4d / plan",
    },
    true,
  ),
);
const REVIEW = at(
  3,
  thread(
    REVIEW_ID,
    "Review the changes",
    { ...WORKFLOWS, deerflow_parent_thread_id: PARENT_ID },
    false,
  ),
);
const OTHER = at(2, thread(OTHER_ID, "Weekly numbers", {}, false));
const FAMILY = [PLAN, REVIEW, OTHER, PARENT];

function rowHrefs(): string[] {
  return [
    ...document.querySelectorAll<HTMLAnchorElement>(
      'a[data-sidebar="menu-button"]',
    ),
  ].map((link) => link.getAttribute("href") ?? "");
}

const chatPath = (threadId: string) => `/workspace/chats/${threadId}`;

describe("RecentChatList sub-conversations", () => {
  test("a parent is collapsed by default, with a count and a dot for its unread step", async () => {
    renderList("en-US", null, { threads: FAMILY });
    const toggle = await screen.findByRole("button", {
      name: "Show 2 sub-conversations of “Refactor the auth module”, has new activity",
    });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    // A sibling of the link, never wrapping it.
    const parentLink = rowLink(PARENT_ID);
    expect(toggle.parentElement).toBe(parentLink.parentElement);
    expect(parentLink.contains(toggle)).toBe(false);
    expect(
      within(parentLink).getByTestId("thread-children-count").textContent,
    ).toBe("2");
    expect(
      within(parentLink).queryByTestId("thread-children-unread-dot"),
    ).not.toBeNull();
    // The parent itself is read: no row dot, no unread label.
    expect(within(parentLink).queryByTestId("thread-unread-dot")).toBeNull();
    expect(parentLink.getAttribute("aria-label")).toBeNull();
    expect(rowHrefs()).toEqual([chatPath(PARENT_ID), chatPath(OTHER_ID)]);
  });

  test("expanding lists the steps right under the parent, labelled, and the choice survives a remount", async () => {
    const view = renderList("en-US", null, { threads: FAMILY });
    fireEvent.click(
      await screen.findByRole("button", {
        name: /^Show 2 sub-conversations of “Refactor the auth module”/,
      }),
    );
    const toggle = screen.getByRole("button", {
      name: "Hide 2 sub-conversations of “Refactor the auth module”",
    });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    // The parent's group is lifted by its freshest step, above "Weekly numbers".
    expect(rowHrefs()).toEqual([
      chatPath(PARENT_ID),
      chatPath(PLAN_ID),
      chatPath(REVIEW_ID),
      chatPath(OTHER_ID),
    ]);
    expect(
      rowLink(PARENT_ID).querySelector(
        '[data-testid="thread-children-unread-dot"]',
      ),
    ).toBeNull();

    const plan = screen.getByRole("link", {
      name: "From an extension, Workflow 1a2b3c4d / plan, sub-conversation of Refactor the auth module, unread",
    });
    expect(plan.getAttribute("data-extension-parent-id")).toBe(PARENT_ID);
    expect(plan.parentElement?.getAttribute("data-nest-depth")).toBe("1");
    const review = rowLink(REVIEW_ID);
    expect(review.getAttribute("aria-label")).toBe(
      "Review the changes, sub-conversation of Refactor the auth module",
    );
    expect(
      rowLink(OTHER_ID).parentElement?.hasAttribute("data-nest-depth"),
    ).toBe(false);
    expect(
      JSON.parse(
        window.localStorage.getItem(EXPANDED_PARENTS_STORAGE_KEY) ?? "[]",
      ),
    ).toEqual([PARENT_ID]);
    expectNoRawIdentifiers(view.container);

    view.unmount();
    renderList("en-US", null, { threads: FAMILY });
    expect(
      (
        await screen.findByRole("button", {
          name: "Hide 2 sub-conversations of “Refactor the auth module”",
        })
      ).getAttribute("aria-expanded"),
    ).toBe("true");
    expect(rowHrefs()).toHaveLength(4);

    fireEvent.click(screen.getByTestId("thread-children-toggle"));
    expect(rowHrefs()).toEqual([chatPath(PARENT_ID), chatPath(OTHER_ID)]);
    expect(window.localStorage.getItem(EXPANDED_PARENTS_STORAGE_KEY)).toBe(
      "[]",
    );
  });

  test("a sidebar mounted again reads the open groups from storage", async () => {
    const view = renderList("en-US", null, { threads: FAMILY });
    await screen.findByTestId("thread-children-toggle");
    view.unmount();
    // Another tab (or an earlier visit) opened the group.
    window.localStorage.setItem(
      EXPANDED_PARENTS_STORAGE_KEY,
      JSON.stringify([PARENT_ID]),
    );
    renderList("en-US", null, { threads: FAMILY });
    await act(async () => undefined);
    expect(
      screen
        .getByTestId("thread-children-toggle")
        .getAttribute("aria-expanded"),
    ).toBe("true");
    expect(rowHrefs()).toContain(chatPath(REVIEW_ID));
  });

  test("opening a step reveals it under its parent", async () => {
    renderList("en-US", REVIEW_ID, { threads: FAMILY });
    const review = await screen.findByRole("link", {
      name: "Review the changes, sub-conversation of Refactor the auth module",
    });
    expect(review.getAttribute("data-active")).toBe("true");
    expect(
      screen
        .getByTestId("thread-children-toggle")
        .getAttribute("aria-expanded"),
    ).toBe("true");
    expect(
      JSON.parse(
        window.localStorage.getItem(EXPANDED_PARENTS_STORAGE_KEY) ?? "[]",
      ),
    ).toEqual([PARENT_ID]);
  });

  test("opening another step of a group the user closed reveals it again", async () => {
    const view = renderList("en-US", PLAN_ID, { threads: FAMILY });
    const toggle = await screen.findByTestId("thread-children-toggle");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    // The user closes the group while the first step is open.
    fireEvent.click(toggle);
    expect(rowHrefs()).toEqual([chatPath(PARENT_ID), chatPath(OTHER_ID)]);

    // A re-render on the same step leaves the user's choice alone.
    view.navigate(PLAN_ID);
    await act(async () => undefined);
    expect(rowHrefs()).toEqual([chatPath(PARENT_ID), chatPath(OTHER_ID)]);

    // Its sibling is opened from search, a link or the back button: same
    // parent chain, but a different open conversation.
    view.navigate(REVIEW_ID);
    await act(async () => undefined);
    expect(
      screen
        .getByTestId("thread-children-toggle")
        .getAttribute("aria-expanded"),
    ).toBe("true");
    expect(rowLink(REVIEW_ID).getAttribute("data-active")).toBe("true");
  });

  test("a parent no loaded page holds is looked up and gathers its steps", async () => {
    renderList("en-US", null, {
      threads: [PLAN, REVIEW, OTHER],
      seed: (queryClient) =>
        queryClient.setQueryData(
          ["thread", "metadata", PARENT_ID, false],
          PARENT,
        ),
    });
    const toggle = await screen.findByRole("button", {
      name: /^Show 2 sub-conversations of “Refactor the auth module”/,
    });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(rowHrefs()).toEqual([chatPath(PARENT_ID), chatPath(OTHER_ID)]);
  });

  test("a parent looked up after the list is read is not read again", async () => {
    renderList("en-US", null, {
      threads: [PLAN, REVIEW, OTHER],
      seed: (queryClient) =>
        queryClient.setQueryData(
          ["thread", "metadata", PARENT_ID, false],
          PARENT,
        ),
    });
    await screen.findByTestId("thread-children-toggle");
    await act(async () => undefined);
    expect(api.getThread).not.toHaveBeenCalled();
  });

  test("a parent the list dropped is read again, not shown from an older cached copy", async () => {
    // This tab opened the conversation earlier, so the chat page cached it.
    const view = renderList("en-US", null, {
      threads: FAMILY,
      seed: (queryClient) =>
        queryClient.setQueryData(
          ["thread", "metadata", PARENT_ID, false],
          PARENT,
          { updatedAt: Date.now() - 60_000 },
        ),
    });
    await screen.findByTestId("thread-children-toggle");
    expect(api.getThread).not.toHaveBeenCalled();

    // Deleted on another device: the next list refetch no longer holds it.
    const queryClient = clients.at(-1)!;
    await act(async () => {
      queryClient.setQueryData<InfiniteThreadsData>(
        [...INFINITE_THREADS_QUERY_KEY_PREFIX, { archived: false }],
        {
          pages: [
            { threads: [PLAN, REVIEW, OTHER], hiddenCount: 0, hasMore: false },
          ],
          pageParams: [0],
        },
      );
    });
    await waitFor(() =>
      expect(rowHrefs()).toEqual([
        chatPath(PLAN_ID),
        chatPath(REVIEW_ID),
        chatPath(OTHER_ID),
      ]),
    );
    expect(api.getThread).toHaveBeenCalledTimes(1);
    expect(api.getThread).toHaveBeenCalledWith(PARENT_ID);
    expect(screen.queryByTestId("thread-children-toggle")).toBeNull();
    view.unmount();
  });

  test("steps of a parent that is gone stay top-level; steps of a hidden parent leave the list", async () => {
    const view = renderList("en-US", null, {
      threads: [PLAN, REVIEW, OTHER],
      seed: (queryClient) =>
        queryClient.setQueryData(
          ["thread", "metadata", PARENT_ID, false],
          null,
        ),
    });
    await screen.findByRole("link", { name: "Weekly numbers" });
    expect(rowHrefs()).toEqual([
      chatPath(PLAN_ID),
      chatPath(REVIEW_ID),
      chatPath(OTHER_ID),
    ]);
    expect(screen.queryByTestId("thread-children-toggle")).toBeNull();
    view.unmount();

    renderList("en-US", null, {
      threads: [PLAN, REVIEW, OTHER],
      seed: (queryClient) =>
        queryClient.setQueryData(["thread", "metadata", PARENT_ID, false], {
          ...PARENT,
          metadata: { deerflow_listed: false, cad_design_id: "design-1" },
        }),
    });
    await screen.findByRole("link", { name: "Weekly numbers" });
    expect(rowHrefs()).toEqual([chatPath(OTHER_ID)]);
  });
});
