import { expect, test, rs } from "@rstest/core";

import {
  buildThreadsSearchQueryOptions,
  DEFAULT_THREAD_SEARCH_PARAMS,
  listingOfFetchedParent,
  THREAD_SEARCH_REFETCH_INTERVAL_MS,
} from "@/core/threads/thread-search-query";
import type { AgentThread } from "@/core/threads/types";

function makeThread(
  threadId: string,
  metadata: Record<string, unknown> = {},
): AgentThread {
  return {
    thread_id: threadId,
    created_at: "2025-01-01T00:00:00Z",
    updated_at: "2025-01-01T00:00:00Z",
    metadata,
    status: "idle",
    values: { title: threadId, messages: [] },
  } as unknown as AgentThread;
}

test("thread search query refreshes so IM-created sessions appear in the sidebar", () => {
  const search = rs.fn();
  const options = buildThreadsSearchQueryOptions(
    { threads: { search } },
    DEFAULT_THREAD_SEARCH_PARAMS,
  );

  expect(options.refetchInterval).toBe(THREAD_SEARCH_REFETCH_INTERVAL_MS);
  expect(options.refetchIntervalInBackground).toBe(false);
  expect(options.refetchOnWindowFocus).toBe(false);
});

test("thread search hides sidecar threads from primary lists by default", async () => {
  const search = rs
    .fn()
    .mockResolvedValue([
      makeThread("primary-1"),
      makeThread("sidecar-1", { deerflow_sidecar: true }),
      makeThread("primary-2"),
    ]);
  const options = buildThreadsSearchQueryOptions(
    { threads: { search } },
    DEFAULT_THREAD_SEARCH_PARAMS,
  );

  await expect(options.queryFn()).resolves.toEqual([
    makeThread("primary-1"),
    makeThread("primary-2"),
  ]);
});

test("thread search hides edit versions so one conversation stays one entry", async () => {
  const search = rs.fn().mockResolvedValue([
    makeThread("root-1"),
    makeThread("version-1", {
      deerflow_edit_version: true,
      edit_root_thread_id: "root-1",
      edit_parent_thread_id: "root-1",
    }),
  ]);
  const options = buildThreadsSearchQueryOptions(
    { threads: { search } },
    DEFAULT_THREAD_SEARCH_PARAMS,
  );

  await expect(options.queryFn()).resolves.toEqual([makeThread("root-1")]);
});

test("thread search can explicitly include sidecar threads for parent lookup", async () => {
  const sidecar = makeThread("sidecar-1", {
    deerflow_sidecar: true,
    parent_thread_id: "parent-1",
  });
  const search = rs.fn().mockResolvedValue([sidecar]);
  const options = buildThreadsSearchQueryOptions(
    { threads: { search } },
    {
      ...DEFAULT_THREAD_SEARCH_PARAMS,
      metadata: {
        deerflow_sidecar: true,
        parent_thread_id: "parent-1",
      },
    },
  );

  await expect(options.queryFn()).resolves.toEqual([sidecar]);
});

test("thread search hides threads an extension marked unlisted", async () => {
  const search = rs
    .fn()
    .mockResolvedValue([
      makeThread("primary-1"),
      makeThread("design-1", { deerflow_listed: false, cad_design_id: "d" }),
      makeThread("listed-1", { deerflow_listed: true }),
      makeThread("odd-1", { deerflow_listed: "false" }),
    ]);
  const options = buildThreadsSearchQueryOptions(
    { threads: { search } },
    DEFAULT_THREAD_SEARCH_PARAMS,
  );

  await expect(options.queryFn()).resolves.toEqual([
    makeThread("primary-1"),
    makeThread("listed-1", { deerflow_listed: true }),
    makeThread("odd-1", { deerflow_listed: "false" }),
  ]);
});

const WORKFLOW_ORIGIN = {
  deerflow_origin: { kind: "extension", namespace: "community.workflows" },
};

test("thread search hides an extension's threads for a conversation the lists hide", async () => {
  const design = makeThread("design-1", { deerflow_listed: false });
  const step = makeThread("step-1", {
    ...WORKFLOW_ORIGIN,
    deerflow_parent_thread_id: "design-1",
  });
  const nested = makeThread("nested-1", {
    ...WORKFLOW_ORIGIN,
    deerflow_parent_thread_id: "step-1",
  });
  const listedStep = makeThread("step-2", {
    ...WORKFLOW_ORIGIN,
    deerflow_parent_thread_id: "chat-1",
  });
  // Only an extension's link moves a thread; a stray key on a user chat does not.
  const userChat = makeThread("user-1", {
    deerflow_parent_thread_id: "design-1",
  });
  const search = rs
    .fn()
    .mockResolvedValue([
      nested,
      step,
      listedStep,
      userChat,
      makeThread("chat-1"),
      design,
    ]);
  const options = buildThreadsSearchQueryOptions(
    { threads: { search } },
    DEFAULT_THREAD_SEARCH_PARAMS,
  );

  await expect(options.queryFn()).resolves.toEqual([
    listedStep,
    userChat,
    makeThread("chat-1"),
  ]);
});

test("a parent fetched on its own decides its sub-conversations' listing", () => {
  expect(listingOfFetchedParent(makeThread("chat-1"))).toBe("listed");
  expect(listingOfFetchedParent(null)).toBe("absent");
  expect(listingOfFetchedParent(undefined)).toBe("absent");
  expect(
    listingOfFetchedParent(makeThread("old", { deerflow_archived: true })),
  ).toBe("absent");
  expect(
    listingOfFetchedParent(makeThread("design", { deerflow_listed: false })),
  ).toBe("hidden");
  expect(
    listingOfFetchedParent(
      makeThread("side", { deerflow_sidecar: true, parent_thread_id: "x" }),
    ),
  ).toBe("hidden");
  expect(
    listingOfFetchedParent(
      makeThread("version", {
        deerflow_edit_version: true,
        edit_root_thread_id: "r",
        edit_parent_thread_id: "r",
      }),
    ),
  ).toBe("hidden");
});

test("ordinary threads with a similar ID remain visible", async () => {
  const worker = makeThread("coord-worker-managed", {
    deerflow_origin: { kind: "extension", namespace: "native-coordination" },
  });
  const chosen = makeThread("coord-worker-user-chosen");
  const search = rs.fn().mockResolvedValue([worker, chosen]);
  const options = buildThreadsSearchQueryOptions({ threads: { search } });
  await expect(options.queryFn()).resolves.toEqual([chosen]);
});
