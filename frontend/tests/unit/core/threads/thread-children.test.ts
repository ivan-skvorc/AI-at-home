import { describe, expect, it } from "@rstest/core";

import {
  effectiveFolderIdOf,
  effectiveProjectIdOf,
  extensionParentIdOf,
  flattenSidebarRows,
  nestingAncestorsOf,
  resolveSidebarNesting,
} from "@/core/threads/thread-children";
import type { AgentThread } from "@/core/threads/types";

const EXTENSION = {
  deerflow_origin: { kind: "extension", namespace: "community.workflows" },
};

function thread(
  id: string,
  minute: number,
  metadata: Record<string, unknown> = {},
  unread = false,
): AgentThread {
  const at = new Date(Date.UTC(2026, 10, 1, 12, minute)).toISOString();
  return {
    thread_id: id,
    created_at: at,
    updated_at: at,
    metadata,
    status: "idle",
    values: { title: id },
    unread,
  } as unknown as AgentThread;
}

/** A thread a workflow created for `parentId`. */
function child(
  id: string,
  parentId: string,
  minute: number,
  metadata: Record<string, unknown> = {},
  unread = false,
): AgentThread {
  return thread(
    id,
    minute,
    { ...EXTENSION, deerflow_parent_thread_id: parentId, ...metadata },
    unread,
  );
}

function rows(
  threads: readonly AgentThread[],
  expanded: readonly string[] = [],
) {
  const nesting = resolveSidebarNesting(threads);
  return flattenSidebarRows(threads, nesting, new Set(expanded));
}

const ids = (list: { threads: readonly AgentThread[] }) =>
  list.threads.map((item) => item.thread_id);

describe("extensionParentIdOf", () => {
  it("reads the link only on an extension's thread", () => {
    expect(extensionParentIdOf(child("c", "p", 1))).toBe("p");
    expect(
      extensionParentIdOf(
        child("c", "  p  ", 1, {
          deerflow_origin: { kind: "extension" },
        }),
      ),
    ).toBe("p");
    // A user chat, a scheduled run: the key alone moves nothing.
    expect(
      extensionParentIdOf(thread("c", 1, { deerflow_parent_thread_id: "p" })),
    ).toBeNull();
    expect(
      extensionParentIdOf(
        thread("c", 1, {
          deerflow_origin: { kind: "schedule" },
          deerflow_parent_thread_id: "p",
        }),
      ),
    ).toBeNull();
  });

  it("treats a self, blank or malformed link as no link", () => {
    expect(extensionParentIdOf(child("c", "c", 1))).toBeNull();
    expect(extensionParentIdOf(child("c", "  ", 1))).toBeNull();
    expect(
      extensionParentIdOf(
        thread("c", 1, { ...EXTENSION, deerflow_parent_thread_id: 7 }),
      ),
    ).toBeNull();
    expect(extensionParentIdOf(thread("c", 1, EXTENSION))).toBeNull();
  });
});

describe("resolveSidebarNesting", () => {
  it("nests only extension links whose parent is loaded", () => {
    const { parentOf } = resolveSidebarNesting([
      thread("p", 1),
      child("c1", "p", 2),
      child("orphan", "missing", 3),
      thread("user", 4, { deerflow_parent_thread_id: "p" }),
    ]);
    expect([...parentOf]).toEqual([["c1", "p"]]);
  });

  it("leaves a cyclic link top-level instead of hiding both threads", () => {
    const threads = [
      child("a", "b", 1),
      child("b", "a", 2),
      child("x", "a", 3),
    ];
    const { parentOf } = resolveSidebarNesting(threads);
    expect(parentOf.size).toBe(0);
    expect(ids(rows(threads, ["a", "b"])).sort()).toEqual(["a", "b", "x"]);
  });

  it("a child follows its parent's folder, project and pin", () => {
    const parent = thread("p", 1, {
      deerflow_folder: "work",
      deerflow_project_id: "proj",
      deerflow_pinned: true,
    });
    const kid = child("c", "p", 2);
    const nesting = resolveSidebarNesting([parent, kid]);
    expect(nesting.parentOf.get("c")).toBe("p");
    expect(nesting.placementById.get("c")).toEqual({
      pinned: true,
      folderId: "work",
      projectId: "proj",
    });
    expect(effectiveFolderIdOf(kid, nesting)).toBe("work");
    expect(effectiveProjectIdOf(kid, nesting)).toBe("proj");
  });

  it("a placement of its own that matches the parent's keeps the child nested", () => {
    const nesting = resolveSidebarNesting([
      thread("p", 1, { deerflow_folder: "work", deerflow_pinned: true }),
      child("c", "p", 2, { deerflow_folder: "work", deerflow_pinned: true }),
    ]);
    expect(nesting.parentOf.get("c")).toBe("p");
  });

  it.each<
    [
      string,
      {
        deerflow_folder?: string;
        deerflow_project_id?: string;
        deerflow_pinned?: boolean;
      },
    ]
  >([
    ["filed in another folder", { deerflow_folder: "other" }],
    ["assigned to another project", { deerflow_project_id: "elsewhere" }],
    ["pinned on its own", { deerflow_pinned: true }],
  ])("a child %s keeps its own placement, top-level", (_, own) => {
    const parent = thread("p", 1);
    const kid = child("c", "p", 2, own);
    const nesting = resolveSidebarNesting([parent, kid]);
    expect(nesting.parentOf.has("c")).toBe(false);
    expect(nesting.placementById.get("c")).toEqual({
      pinned: own.deerflow_pinned === true,
      folderId: own.deerflow_folder ?? null,
      projectId: own.deerflow_project_id ?? null,
    });
    expect(ids(rows([parent, kid]))).toEqual(["c", "p"]);
  });

  it("follows a grandparent's placement through a nested child", () => {
    const nesting = resolveSidebarNesting([
      thread("p", 1, { deerflow_folder: "work" }),
      child("c", "p", 2),
      child("g", "c", 3),
    ]);
    expect(nesting.placementById.get("g")?.folderId).toBe("work");
    expect(nestingAncestorsOf("g", nesting.parentOf)).toEqual(["c", "p"]);
    expect(nestingAncestorsOf("p", nesting.parentOf)).toEqual([]);
  });
});

describe("flattenSidebarRows", () => {
  const PARENT = thread("p", 1);
  const OLD = child("c-old", "p", 2);
  const NEW = child("c-new", "p", 5, {}, true);
  const OTHER = thread("other", 3);

  it("is collapsed by default: the parent counts its group, the rows stay out", () => {
    const list = rows([NEW, OTHER, OLD, PARENT]);
    expect(ids(list)).toEqual(["p", "other"]);
    expect(list.rowsById.get("p")?.children).toEqual({
      count: 2,
      expanded: false,
      hasUnread: true,
    });
    expect(list.rowsById.get("other")?.children).toBeNull();
    expect(list.rowsById.has("c-new")).toBe(false);
  });

  it("an open group lists its rows right under the parent, newest first", () => {
    const list = rows([NEW, OTHER, OLD, PARENT], ["p"]);
    expect(ids(list)).toEqual(["p", "c-new", "c-old", "other"]);
    const nested = list.rowsById.get("c-new")!;
    expect(nested.nestDepth).toBe(1);
    expect(nested.extensionParent?.thread_id).toBe("p");
    expect(nested.branchEntry.depth).toBe(0);
    expect(list.rowsById.get("p")?.children?.expanded).toBe(true);
    expect(list.rowsById.get("p")?.nestDepth).toBe(0);
  });

  it("orders a group by its freshest row, so a running workflow lifts its conversation", () => {
    // The parent itself is older than `other`; its newest child is not.
    expect(ids(rows([OTHER, PARENT, OLD, NEW]))).toEqual(["p", "other"]);
    expect(ids(rows([OTHER, PARENT, OLD]))).toEqual(["other", "p"]);
  });

  it("a user branch of a sub-conversation keeps its stem inside the group", () => {
    const branch = thread("b", 6, {
      deerflow_branch: true,
      branch_parent_thread_id: "c-old",
    });
    const list = rows([PARENT, OLD, NEW, branch], ["p"]);
    expect(ids(list)).toEqual(["p", "c-old", "b", "c-new"]);
    const row = list.rowsById.get("b")!;
    expect(row.nestDepth).toBe(1);
    expect(row.branchEntry.depth).toBe(1);
    expect(row.branchEntry.parentThread?.thread_id).toBe("c-old");
    expect(row.extensionParent).toBeUndefined();
    expect(list.rowsById.get("p")?.children?.count).toBe(3);
    // Collapsed, the branch goes with the group.
    expect(ids(rows([PARENT, OLD, NEW, branch]))).toEqual(["p"]);
  });

  it("a branch of a top-level conversation is untouched", () => {
    const branch = thread("b", 6, {
      deerflow_branch: true,
      branch_parent_thread_id: "p",
    });
    const list = rows([PARENT, branch, OLD]);
    expect(ids(list)).toEqual(["p", "b"]);
    expect(list.rowsById.get("b")?.branchEntry.depth).toBe(1);
    expect(list.rowsById.get("b")?.nestDepth).toBe(0);
  });

  it("nests a group inside a group, counting every row below the parent", () => {
    const threads = [PARENT, OLD, child("g", "c-old", 4)];
    expect(rows(threads, ["p"]).rowsById.get("c-old")?.children?.count).toBe(1);
    expect(rows(threads).rowsById.get("p")?.children?.count).toBe(2);
    const open = rows(threads, ["p", "c-old"]);
    expect(ids(open)).toEqual(["p", "c-old", "g"]);
    expect(open.rowsById.get("g")?.nestDepth).toBe(2);
    // The inner group's own state does not leak through a closed outer one.
    expect(ids(rows(threads, ["c-old"]))).toEqual(["p"]);
  });

  it("a child whose parent is in another partition renders top-level here", () => {
    const nesting = resolveSidebarNesting([PARENT, OLD]);
    const list = flattenSidebarRows([OLD], nesting, new Set(["p"]));
    expect(ids(list)).toEqual(["c-old"]);
    expect(list.rowsById.get("c-old")?.nestDepth).toBe(0);
  });

  it("a pinned parent takes its children; a child pinned alone stays among the pins", () => {
    const pinned = thread("pp", 1, { deerflow_pinned: true });
    const list = rows(
      [
        pinned,
        child("pp-kid", "pp", 9),
        child("solo", "p", 8, { deerflow_pinned: true }),
        PARENT,
        OTHER,
      ],
      ["pp"],
    );
    expect(ids(list)).toEqual(["pp", "pp-kid", "solo", "other", "p"]);
  });

  it("lists every conversation exactly once when every group is open", () => {
    const threads = [
      PARENT,
      OLD,
      NEW,
      OTHER,
      child("g", "c-new", 7),
      child("orphan", "gone", 8),
      thread("b", 9, { deerflow_branch: true, branch_parent_thread_id: "g" }),
      child("loop-a", "loop-b", 10),
      child("loop-b", "loop-a", 11),
    ];
    const all = threads.map((item) => item.thread_id);
    const open = ids(rows(threads, all));
    expect(open).toHaveLength(threads.length);
    expect([...open].sort()).toEqual([...all].sort());
  });
});
