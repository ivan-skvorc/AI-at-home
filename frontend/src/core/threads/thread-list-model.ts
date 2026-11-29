import { nestingAncestorsOf, resolveSidebarNesting } from "./thread-children";
import type { AgentThread } from "./types";
import { isThreadPinned, sortPinnedThreads } from "./utils";

const MAX_VISIBLE_THREADS = 200;
const modelCache = new WeakMap<object, ThreadListModel>();

export type ThreadListModel = {
  byId: ReadonlyMap<string, AgentThread>;
  threads: readonly AgentThread[];
  displayedThreads: readonly AgentThread[];
  canLoadMore: boolean;
};

/**
 * The loaded thread pages as the sidebar lists them: de-duplicated, pinned
 * first, every pinned conversation plus the 200 most recent unpinned ones.
 *
 * The 200 counts **top-level** rows only. A sub-conversation (a thread an
 * extension created for a conversation, which renders inside its parent's
 * group) never takes a slot: it passes with its parent, and a fresh one pulls
 * its parent into the window at its own position, the way the group is
 * ordered by its freshest row. Counting them would cut a workflow's group short
 * and stop pagination with far fewer visible rows than the cap.
 */
export function buildThreadListModel(
  pages: readonly (readonly AgentThread[])[],
): ThreadListModel {
  const cacheKey = pages as object;
  const cached = modelCache.get(cacheKey);
  if (cached) return cached;

  const byId = new Map<string, AgentThread>();
  for (const page of pages) {
    for (const thread of page) {
      if (!byId.has(thread.thread_id)) {
        byId.set(thread.thread_id, thread);
      }
    }
  }
  const threads = [...byId.values()];
  const sortedThreads = sortPinnedThreads(threads);
  const { parentOf } = resolveSidebarNesting(threads);
  const rootOf = (threadId: string) =>
    nestingAncestorsOf(threadId, parentOf).at(-1) ?? threadId;
  const rootIsPinned = (rootId: string) => {
    const root = byId.get(rootId);
    return root ? isThreadPinned(root) : false;
  };

  const shownRoots = new Set<string>();
  for (const thread of sortedThreads) {
    if (isThreadPinned(thread)) continue;
    const rootId = rootOf(thread.thread_id);
    if (rootIsPinned(rootId) || shownRoots.has(rootId)) continue;
    if (shownRoots.size >= MAX_VISIBLE_THREADS) break;
    shownRoots.add(rootId);
  }
  const displayedThreads = sortedThreads.filter((thread) => {
    if (isThreadPinned(thread)) return true;
    const rootId = rootOf(thread.thread_id);
    return rootIsPinned(rootId) || shownRoots.has(rootId);
  });
  const model: ThreadListModel = {
    byId,
    threads: sortedThreads,
    displayedThreads,
    canLoadMore: shownRoots.size < MAX_VISIBLE_THREADS,
  };
  modelCache.set(cacheKey, model);
  return model;
}
