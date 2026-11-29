/**
 * Pure model for sub-conversations in the sidebar: the threads an extension
 * created *for* a conversation (Script workflows' `agent()` steps, any
 * `AgentRuns.create_thread(parent_thread_id=...)`), listed under that
 * conversation in a collapsible group, the way a folder lists its chats.
 *
 * Nothing React, nothing route-aware. The lists compose it around the branch
 * tree (`flattenThreadBranches`), whose own rules stay as they are: a user
 * branch keeps its stem, inside a sub-conversation group as well.
 *
 * Two rules from the folder tree carry over and are silent when broken:
 * a conversation appears **exactly once**, and bad or partial data never hides
 * one — a child whose parent is not loaded, or whose link is self-referencing
 * or cyclic, stays a top-level row. The one deliberate exception (a child of a
 * conversation that is itself kept out of the lists) is applied before this
 * model runs, in `thread-search-query.ts` and the sidebar's parent lookup.
 */

import { folderIdOfThread } from "./chat-folders";
import { DEERFLOW_PARENT_THREAD_KEY, threadOriginOf } from "./origin";
import {
  flattenThreadBranches,
  type ThreadBranchEntry,
} from "./thread-branch-tree";
import type { AgentThread } from "./types";
import { isThreadPinned, projectIdOfThread } from "./utils";

/** Where a conversation renders: pinned or not, which folder, which project. */
export type ThreadPlacement = {
  pinned: boolean;
  folderId: string | null;
  projectId: string | null;
};

export type SidebarNesting = {
  /**
   * Child id → parent id, for the children that follow their parent: an
   * extension origin, a loaded parent, no cycle, and no placement of their own
   * that differs from the parent's.
   */
  parentOf: ReadonlyMap<string, string>;
  /** The placement each loaded thread renders with (a child's follows its parent's). */
  placementById: ReadonlyMap<string, ThreadPlacement>;
};

/** A parent row's disclosure: how many rows its group holds, and its state. */
export type SidebarRowChildren = {
  /** Every row inside the group, nested groups included (like a folder count). */
  count: number;
  expanded: boolean;
  /** Some row inside the group is unread. */
  hasUnread: boolean;
};

export type SidebarRow = {
  thread: AgentThread;
  /** The row's place in the branch lineage of the list it renders in. */
  branchEntry: ThreadBranchEntry;
  /** 0 for a top-level row, 1 inside a parent's group, 2 inside a nested one. */
  nestDepth: number;
  /** Set when the row sits directly under the conversation it was created for. */
  extensionParent: AgentThread | undefined;
  /** Set when the row owns a group of sub-conversations. */
  children: SidebarRowChildren | null;
};

export type SidebarRowList = {
  rowsById: ReadonlyMap<string, SidebarRow>;
  /** The visible rows, top to bottom; a collapsed group's rows are absent. */
  threads: AgentThread[];
};

const EMPTY_PLACEMENT_LINKS: SidebarNesting = {
  parentOf: new Map(),
  placementById: new Map(),
};

/**
 * The conversation an extension created this thread for, or `null`.
 *
 * Only extension-origin threads count: the key is server-owned, but reading it
 * only together with the origin keeps a stray copy on another kind of thread
 * from moving it. A self link is no link.
 */
export function extensionParentIdOf(
  thread: Pick<AgentThread, "thread_id" | "metadata">,
): string | null {
  if (threadOriginOf(thread)?.kind !== "extension") {
    return null;
  }
  const raw = thread.metadata?.[DEERFLOW_PARENT_THREAD_KEY];
  if (typeof raw !== "string") {
    return null;
  }
  const parentId = raw.trim();
  return parentId && parentId !== thread.thread_id ? parentId : null;
}

function ownPlacementOf(thread: AgentThread): ThreadPlacement {
  return {
    pinned: isThreadPinned(thread),
    folderId: folderIdOfThread(thread),
    projectId: projectIdOfThread(thread),
  };
}

/** Child id → parent id over `links`, dropping every link whose ancestry loops. */
function withoutCycles(
  links: ReadonlyMap<string, string>,
): Map<string, string> {
  const hasCyclicAncestry = (threadId: string) => {
    const visited = new Set<string>([threadId]);
    let parentId = links.get(threadId);
    while (parentId) {
      if (visited.has(parentId)) {
        return true;
      }
      visited.add(parentId);
      parentId = links.get(parentId);
    }
    return false;
  };
  const acyclic = new Map<string, string>();
  for (const [childId, parentId] of links) {
    if (!hasCyclicAncestry(childId)) {
      acyclic.set(childId, parentId);
    }
  }
  return acyclic;
}

/**
 * Which loaded threads nest under which, and where each one renders.
 *
 * A child follows its parent's pin, folder and project unless it has one of
 * its own that differs (it is pinned while the parent is not, filed in another
 * folder, assigned to another project): then it keeps its own placement and
 * renders top-level wherever that puts it. Each thread still has exactly one
 * placement, so partitioning by it keeps every conversation in one place.
 */
export function resolveSidebarNesting(
  threads: readonly AgentThread[],
): SidebarNesting {
  if (threads.length === 0) {
    return EMPTY_PLACEMENT_LINKS;
  }
  const byId = new Map(threads.map((thread) => [thread.thread_id, thread]));
  const candidates = new Map<string, string>();
  for (const thread of threads) {
    const parentId = extensionParentIdOf(thread);
    if (parentId && byId.has(parentId)) {
      candidates.set(thread.thread_id, parentId);
    }
  }
  const links = withoutCycles(candidates);

  const parentOf = new Map<string, string>();
  const placementById = new Map<string, ThreadPlacement>();
  const placementOf = (thread: AgentThread): ThreadPlacement => {
    const cached = placementById.get(thread.thread_id);
    if (cached) return cached;
    const own = ownPlacementOf(thread);
    const parentId = links.get(thread.thread_id);
    const parent = parentId ? byId.get(parentId) : undefined;
    let placement = own;
    if (parent) {
      const inherited = placementOf(parent);
      const follows =
        (!own.pinned || inherited.pinned) &&
        (own.folderId === null || own.folderId === inherited.folderId) &&
        (own.projectId === null || own.projectId === inherited.projectId);
      if (follows) {
        placement = inherited;
        parentOf.set(thread.thread_id, parent.thread_id);
      }
    }
    placementById.set(thread.thread_id, placement);
    return placement;
  };
  threads.forEach(placementOf);
  return { parentOf, placementById };
}

/** The folder a thread renders in: its own, or the one its parent renders in. */
export function effectiveFolderIdOf(
  thread: AgentThread,
  nesting: SidebarNesting,
): string | null {
  const placement = nesting.placementById.get(thread.thread_id);
  return placement ? placement.folderId : folderIdOfThread(thread);
}

/** The project a thread renders under: its own, or its parent's. */
export function effectiveProjectIdOf(
  thread: AgentThread,
  nesting: SidebarNesting,
): string | null {
  const placement = nesting.placementById.get(thread.thread_id);
  return placement ? placement.projectId : projectIdOfThread(thread);
}

/** The thread's nesting ancestors, nearest first (empty for a top-level one). */
export function nestingAncestorsOf(
  threadId: string,
  parentOf: ReadonlyMap<string, string>,
): string[] {
  const ancestors: string[] = [];
  const seen = new Set<string>([threadId]);
  let parentId = parentOf.get(threadId);
  while (parentId && !seen.has(parentId)) {
    ancestors.push(parentId);
    seen.add(parentId);
    parentId = parentOf.get(parentId);
  }
  return ancestors;
}

function recencyOf(thread: AgentThread): number {
  const timestamp = Date.parse(thread.updated_at ?? thread.created_at ?? "");
  return Number.isFinite(timestamp) ? timestamp : 0;
}

/**
 * One partition (a folder's chats, the root list, a project group) as the rows
 * it renders, with each parent's group spliced in right under the parent and
 * left out while the parent is collapsed.
 *
 * Composition, not a second tree: the branch tree runs once over the whole
 * partition to learn which branch belongs to which conversation, so a branch
 * of a sub-conversation joins that sub-conversation's group; then it runs again
 * over each group, which gives every list its branch stems and recency order.
 * Groups are ordered by their freshest row, nested rows included, so a running
 * workflow lifts its conversation to the top as a new branch does.
 */
export function flattenSidebarRows(
  partition: readonly AgentThread[],
  nesting: SidebarNesting,
  expanded: ReadonlySet<string>,
): SidebarRowList {
  const inPartition = new Set(partition.map((thread) => thread.thread_id));
  const byId = new Map(partition.map((thread) => [thread.thread_id, thread]));

  const extensionParentOf = new Map<string, string>();
  for (const thread of partition) {
    const parentId = nesting.parentOf.get(thread.thread_id);
    if (parentId && inPartition.has(parentId)) {
      extensionParentOf.set(thread.thread_id, parentId);
    }
  }

  // Branch lineage over the whole partition, exactly as the branch tree forms it.
  const branchParentOf = new Map<string, string>();
  if (extensionParentOf.size > 0) {
    for (const entry of flattenThreadBranches(partition)) {
      if (entry.parentThread) {
        branchParentOf.set(
          entry.thread.thread_id,
          entry.parentThread.thread_id,
        );
      }
    }
  }

  // The row each thread hangs from: its extension parent, else its branch
  // parent. A loop through both kinds of link is dropped, never followed.
  const displayCandidates = new Map<string, string>(branchParentOf);
  for (const [childId, parentId] of extensionParentOf) {
    displayCandidates.set(childId, parentId);
  }
  const displayParentOf = withoutCycles(displayCandidates);

  // The group a thread is listed in: the parent that owns it, or `null` for
  // the partition's top level. A branch is listed where its branch parent is.
  const ownerCache = new Map<string, string | null>();
  const ownerOf = (threadId: string): string | null => {
    const cached = ownerCache.get(threadId);
    if (cached !== undefined) return cached;
    const parentId = displayParentOf.get(threadId);
    let owner: string | null = null;
    if (parentId) {
      owner =
        extensionParentOf.get(threadId) === parentId
          ? parentId
          : ownerOf(parentId);
    }
    ownerCache.set(threadId, owner);
    return owner;
  };

  const topLevel: AgentThread[] = [];
  const groups = new Map<string, AgentThread[]>();
  for (const thread of partition) {
    const owner = ownerOf(thread.thread_id);
    if (owner === null || !byId.has(owner)) {
      topLevel.push(thread);
      continue;
    }
    const members = groups.get(owner);
    if (members) {
      members.push(thread);
    } else {
      groups.set(owner, [thread]);
    }
  }

  const countCache = new Map<string, number>();
  const groupSize = (threadId: string): number => {
    const cached = countCache.get(threadId);
    if (cached !== undefined) return cached;
    countCache.set(threadId, 0);
    const members = groups.get(threadId) ?? [];
    const size = members.reduce(
      (total, member) => total + 1 + groupSize(member.thread_id),
      0,
    );
    countCache.set(threadId, size);
    return size;
  };
  const unreadCache = new Map<string, boolean>();
  const groupHasUnread = (threadId: string): boolean => {
    const cached = unreadCache.get(threadId);
    if (cached !== undefined) return cached;
    unreadCache.set(threadId, false);
    const unread = (groups.get(threadId) ?? []).some(
      (member) => member.unread === true || groupHasUnread(member.thread_id),
    );
    unreadCache.set(threadId, unread);
    return unread;
  };
  const recencyCache = new Map<string, number>();
  const nestedRecency = (thread: AgentThread): number => {
    const cached = recencyCache.get(thread.thread_id);
    if (cached !== undefined) return cached;
    recencyCache.set(thread.thread_id, recencyOf(thread));
    const recency = (groups.get(thread.thread_id) ?? []).reduce(
      (latest, member) => Math.max(latest, nestedRecency(member)),
      recencyOf(thread),
    );
    recencyCache.set(thread.thread_id, recency);
    return recency;
  };

  // The branch tree orders a list by its branch groups; re-rank the unpinned
  // groups by their freshest row including sub-conversations. Stable, so ties
  // keep the branch tree's order, and pinned groups keep theirs, first.
  const orderedList = (threads: readonly AgentThread[]) => {
    const entries = flattenThreadBranches(threads);
    if (groups.size === 0) return entries;
    const runs: ThreadBranchEntry[][] = [];
    for (const entry of entries) {
      if (entry.depth === 0 || runs.length === 0) {
        runs.push([entry]);
      } else {
        runs.at(-1)!.push(entry);
      }
    }
    const pinnedRuns = runs.filter((run) => isThreadPinned(run[0]!.thread));
    const recentRuns = runs.filter((run) => !isThreadPinned(run[0]!.thread));
    const runRecency = (run: readonly ThreadBranchEntry[]) =>
      run.reduce(
        (latest, entry) => Math.max(latest, nestedRecency(entry.thread)),
        0,
      );
    recentRuns.sort((left, right) => runRecency(right) - runRecency(left));
    return [...pinnedRuns, ...recentRuns].flat();
  };

  const rowsById = new Map<string, SidebarRow>();
  const visible: AgentThread[] = [];
  const emitted = new Set<string>();
  const emitList = (threads: readonly AgentThread[], nestDepth: number) => {
    for (const entry of orderedList(threads)) {
      const { thread } = entry;
      if (emitted.has(thread.thread_id)) continue;
      emitted.add(thread.thread_id);
      const parentId = extensionParentOf.get(thread.thread_id);
      const ownsGroup = groups.has(thread.thread_id);
      const isExpanded = ownsGroup && expanded.has(thread.thread_id);
      rowsById.set(thread.thread_id, {
        thread,
        branchEntry: entry,
        nestDepth,
        extensionParent:
          parentId && displayParentOf.get(thread.thread_id) === parentId
            ? byId.get(parentId)
            : undefined,
        children: ownsGroup
          ? {
              count: groupSize(thread.thread_id),
              expanded: isExpanded,
              hasUnread: groupHasUnread(thread.thread_id),
            }
          : null,
      });
      visible.push(thread);
      if (isExpanded) {
        emitList(groups.get(thread.thread_id) ?? [], nestDepth + 1);
      }
    }
  };
  emitList(topLevel, 0);
  return { rowsById, threads: visible };
}
