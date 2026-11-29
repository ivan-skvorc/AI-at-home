import { describe, expect, it } from "@rstest/core";

import { buildThreadListModel } from "@/core/threads/thread-list-model";
import type { AgentThread } from "@/core/threads/types";

function thread(id: string, updatedAt: string): AgentThread {
  return {
    thread_id: id,
    updated_at: updatedAt,
    created_at: updatedAt,
    metadata: {},
    status: "idle",
    values: {},
  } as AgentThread;
}

function pinnedThread(id: string, updatedAt: string): AgentThread {
  return {
    ...thread(id, updatedAt),
    metadata: { deerflow_pinned: true },
  };
}

describe("thread list model", () => {
  it("sorts the full thread list with pinned threads first", () => {
    const unpinned = thread("unpinned", "2026-01-02T00:00:00.000Z");
    const pinned = pinnedThread("pinned", "2026-01-01T00:00:00.000Z");

    const model = buildThreadListModel([[unpinned, pinned]]);

    expect(model.threads).toEqual([pinned, unpinned]);
    expect(model.displayedThreads).toEqual([pinned, unpinned]);
  });

  it("deduplicates once while only bounding recent sidebar rows", () => {
    const pages = Array.from({ length: 5 }, (_, page) =>
      Array.from({ length: 50 }, (_, index) => {
        const id = String(page * 50 + index);
        return thread(id, new Date(2026, 0, 1, 0, 0, Number(id)).toISOString());
      }),
    );
    pages[1]![0] = pages[0]![0]!;

    const model = buildThreadListModel(pages);

    expect(model.threads).toHaveLength(249);
    expect(model.byId.size).toBe(249);
    expect(model.displayedThreads).toHaveLength(200);
    expect(model.canLoadMore).toBe(false);
  });

  it("keeps every loaded pinned thread in addition to the recent window", () => {
    const recent = Array.from({ length: 201 }, (_, index) =>
      thread(
        `recent-${index}`,
        new Date(2026, 0, 1, 0, 0, index).toISOString(),
      ),
    );
    const pinned = pinnedThread("pinned-after-window", "2025-01-01T00:00:00Z");

    const model = buildThreadListModel([recent, [pinned]]);

    expect(model.threads).toHaveLength(202);
    expect(model.displayedThreads).toHaveLength(201);
    expect(model.displayedThreads[0]).toBe(pinned);
    expect(model.displayedThreads).not.toContain(recent.at(-1));
  });

  it("continues loading until the sidebar has 200 non-pinned rows", () => {
    const pinned = Array.from({ length: 200 }, (_, index) =>
      pinnedThread(`pinned-${index}`, "2026-01-01T00:00:00Z"),
    );

    const model = buildThreadListModel([pinned]);

    expect(model.displayedThreads).toHaveLength(200);
    expect(model.canLoadMore).toBe(true);
  });

  describe("sub-conversations and the cap", () => {
    const at = (minute: number) =>
      new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString();
    function subConversation(
      id: string,
      parentId: string,
      updatedAt: string,
    ): AgentThread {
      return {
        ...thread(id, updatedAt),
        metadata: {
          deerflow_origin: {
            kind: "extension",
            namespace: "community.workflows",
          },
          deerflow_parent_thread_id: parentId,
        },
      };
    }
    // 250 top-level chats in server order, newest first (the model keeps the
    // server's recency order).
    const roots = Array.from({ length: 250 }, (_, index) =>
      thread(`root-${index}`, at(500 - index)),
    );

    it("counts top-level rows only, and lets every loaded child of a shown parent through", () => {
      const parent = thread("parent", at(1000));
      const children = Array.from({ length: 30 }, (_, index) =>
        subConversation(`kid-${index}`, "parent", at(900 + index)),
      );

      const model = buildThreadListModel([[parent, ...children, ...roots]]);

      // 200 top-level rows (the parent and 199 chats) plus its 30 children.
      expect(model.displayedThreads).toHaveLength(230);
      for (const kid of children) {
        expect(model.displayedThreads).toContain(kid);
      }
      expect(model.displayedThreads).toContain(roots[198]);
      expect(model.displayedThreads).not.toContain(roots[199]);
      expect(model.canLoadMore).toBe(false);
    });

    it("keeps loading while a workflow's children fill the loaded pages", () => {
      const parent = thread("parent", at(0));
      const children = Array.from({ length: 300 }, (_, index) =>
        subConversation(`kid-${index}`, "parent", at(10 + index)),
      );

      const model = buildThreadListModel([[...children], [parent]]);

      expect(model.displayedThreads).toHaveLength(301);
      expect(model.canLoadMore).toBe(true);
    });

    it("a fresh child pulls its older parent into the window", () => {
      const parent = thread("parent", at(-5));
      const kid = subConversation("kid", "parent", at(5000));

      const model = buildThreadListModel([[kid, ...roots, parent]]);

      expect(model.displayedThreads).toContain(parent);
      expect(model.displayedThreads).toContain(kid);
      // The parent took a top-level slot at its child's place.
      expect(model.displayedThreads).toHaveLength(201);
      expect(model.displayedThreads).toContain(roots[198]);
      expect(model.displayedThreads).not.toContain(roots[199]);
    });

    it("a child of a parent that is not loaded is a top-level row of its own", () => {
      const orphans = Array.from({ length: 200 }, (_, index) =>
        subConversation(`orphan-${index}`, "not-loaded", at(index)),
      );

      const model = buildThreadListModel([orphans]);

      expect(model.displayedThreads).toHaveLength(200);
      expect(model.canLoadMore).toBe(false);
    });
  });

  it("returns the same normalized model for unchanged page identity", () => {
    const pages = [[thread("a", "2026-01-01T00:00:00.000Z")]];
    expect(buildThreadListModel(pages)).toBe(buildThreadListModel(pages));
  });
});
