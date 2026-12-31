"use client";

import {
  useQueries,
  useQueryClient,
  type Query,
  type QueryObserverResult,
} from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";

import { getAPIClient } from "@/core/api";
import { listenForDeletedThreads } from "@/core/folder-ledger/events";
import { isStaticWebsiteOnly } from "@/core/static-mode";

import { useInfiniteThreads } from "./hooks";
import {
  extensionParentIdOf,
  nestingAncestorsOf,
  resolveSidebarNesting,
  type SidebarNesting,
} from "./thread-children";
import {
  buildThreadListModel,
  type ThreadListModel,
} from "./thread-list-model";
import { listingOfFetchedParent } from "./thread-search-query";
import type { AgentThread } from "./types";
import { expandParents } from "./use-expanded-parents";

/**
 * How many parents the sidebar fetches on its own: the conversations that
 * loaded sub-conversations name but no loaded page holds yet.
 */
export const MAX_LOOKED_UP_PARENTS = 20;

// This tab's own placement changes reach this cache through the thread
// mutations (they patch every `["thread", "metadata", id]` entry), so a long
// stale time keeps a busy sidebar from re-reading parents. Changes made in
// another tab or on another device do not: a copy older than the thread list
// is read again (`staleTimeOfLookup`), because the list may have dropped that
// parent for being deleted or archived there.
const PARENT_LOOKUP_STALE_TIME_MS = 10 * 60 * 1000;

/**
 * How long a looked-up parent's cached copy is trusted. A copy older than the
 * loaded list is stale at once: the chat page caches a conversation under the
 * same key, and when a later list refetch no longer holds that conversation,
 * the copy would put a deleted or archived parent back into the sidebar. Only
 * a newly looked-up (or remounted) entry is read again; one already watched
 * keeps its copy until the long stale time runs out.
 */
function staleTimeOfLookup(
  lookupUpdatedAt: number,
  listUpdatedAt: number,
): number {
  return lookupUpdatedAt < listUpdatedAt ? 0 : PARENT_LOOKUP_STALE_TIME_MS;
}

const EMPTY_IDS: ReadonlySet<string> = new Set();

/** The same key and value as `useThreadMetadata` (non-mock): one cache entry. */
function threadMetadataQueryKey(threadId: string) {
  return ["thread", "metadata", threadId, false] as const;
}

function isThreadMissingError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const status: unknown = Reflect.get(error, "status");
  // 403 reads as missing, as on the chat page: never disclose that a thread
  // the viewer cannot open exists.
  return status === 403 || status === 404;
}

async function fetchParentThread(
  threadId: string,
): Promise<AgentThread | null> {
  try {
    return (await getAPIClient().threads.get(threadId)) as AgentThread;
  } catch (error) {
    if (isThreadMissingError(error)) {
      return null;
    }
    throw error;
  }
}

// Module-level so its identity is stable: the observer memoizes the combined
// value, and the memos below key on it.
function dataOfLookups(
  results: QueryObserverResult<AgentThread | null>[],
): (AgentThread | null | undefined)[] {
  return results.map((result) => result.data);
}

export type SidebarThreadList = Pick<
  ReturnType<typeof useInfiniteThreads>,
  "data" | "fetchNextPage" | "hasNextPage" | "isFetchingNextPage"
> & {
  /** The loaded pages, as `buildThreadListModel` reads them. */
  model: ThreadListModel;
  /** Every thread the lists may show, looked-up parents included. */
  byId: ReadonlyMap<string, AgentThread>;
  /** The threads to partition and render, in list order. */
  displayedThreads: readonly AgentThread[];
  /** Which thread nests under which, and where each renders. */
  nesting: SidebarNesting;
  /** The most recent loaded conversation (the delete dialog's fallback). */
  recentThreadId: string | undefined;
};

/**
 * The sidebar's chat lists, shared by the root list and the project groups so
 * both see the same threads and the same nesting.
 *
 * On top of the loaded pages it does three things:
 * - **looks up missing parents.** Sub-conversations are usually newer than
 *   their conversation, so a running workflow's steps can fill page one while
 *   the conversation sits on page two. Up to {@link MAX_LOOKED_UP_PARENTS} such
 *   parents are fetched; a listed, unarchived one joins the list (outside the
 *   200-row cap) and takes its children into its group, a hidden one (an
 *   unlisted design thread) takes them out of the lists with it, and a missing,
 *   archived or failed one leaves them top-level.
 * - **keeps the open conversation listed** even past the cap, together with
 *   the parents that nest it.
 * - **reveals the open conversation**: the groups that hold it are opened, and
 *   stay open, as a file explorer reveals the open file. The user can close
 *   them again; opening another conversation in a closed group reopens it.
 */
export function useSidebarThreadList(
  activeThreadId?: string | null,
  { watchExecution = false }: { watchExecution?: boolean } = {},
): SidebarThreadList {
  const staticDemo = isStaticWebsiteOnly();
  const {
    data,
    dataUpdatedAt: listUpdatedAt,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteThreads(
    { archived: staticDemo ? undefined : false },
    { watchExecution },
  );
  const model = useMemo(
    () => buildThreadListModel(data?.pages ?? []),
    [data?.pages],
  );

  const activeLoaded = activeThreadId
    ? model.byId.get(activeThreadId)
    : undefined;
  const parentIdsKey = useMemo(() => {
    const ids: string[] = [];
    const seen = new Set<string>();
    const sources = activeLoaded
      ? [activeLoaded, ...model.displayedThreads]
      : model.displayedThreads;
    for (const thread of sources) {
      const parentId = extensionParentIdOf(thread);
      if (!parentId || model.byId.has(parentId) || seen.has(parentId)) {
        continue;
      }
      seen.add(parentId);
      ids.push(parentId);
      if (ids.length >= MAX_LOOKED_UP_PARENTS) {
        break;
      }
    }
    return ids.join("\n");
  }, [activeLoaded, model]);
  // A string key, so a new page with the same missing parents keeps the
  // array (and every memo below) as it was. Thread ids hold no newline.
  const parentIds = useMemo(
    () => (parentIdsKey ? parentIdsKey.split("\n") : []),
    [parentIdsKey],
  );

  const lookups = useQueries({
    queries: parentIds.map((threadId) => ({
      queryKey: threadMetadataQueryKey(threadId),
      queryFn: () => fetchParentThread(threadId),
      enabled: !staticDemo,
      staleTime: (query: Query<AgentThread | null>) =>
        staleTimeOfLookup(query.state.dataUpdatedAt, listUpdatedAt),
      retry: false,
      refetchOnWindowFocus: false,
    })),
    combine: dataOfLookups,
  });

  // A deleted parent's cached copy would keep it listed: the delete paths
  // clear the list caches, not this one. Mark it missing instead.
  const queryClient = useQueryClient();
  const parentIdsRef = useRef<readonly string[]>(parentIds);
  useEffect(() => {
    parentIdsRef.current = parentIds;
  }, [parentIds]);
  useEffect(
    () =>
      listenForDeletedThreads(
        (deletedIds) => {
          for (const threadId of deletedIds) {
            if (parentIdsRef.current.includes(threadId)) {
              queryClient.setQueryData(threadMetadataQueryKey(threadId), null);
            }
          }
        },
        { delayMs: 0 },
      ),
    [queryClient],
  );

  const { injected, hiddenParentIds } = useMemo(() => {
    const injected: AgentThread[] = [];
    const hiddenParentIds = new Set<string>();
    parentIds.forEach((threadId, index) => {
      const thread = lookups[index];
      const listing = listingOfFetchedParent(thread);
      if (listing === "listed" && thread?.thread_id === threadId) {
        injected.push(thread);
      } else if (listing === "hidden") {
        hiddenParentIds.add(threadId);
      }
    });
    return { injected, hiddenParentIds };
  }, [lookups, parentIds]);

  // A hidden parent takes its sub-conversations, and theirs, with it.
  const hiddenIds = useMemo(() => {
    if (hiddenParentIds.size === 0) {
      return EMPTY_IDS;
    }
    const hidden = new Set(hiddenParentIds);
    for (let changed = true; changed; ) {
      changed = false;
      for (const thread of model.threads) {
        const parentId = extensionParentIdOf(thread);
        if (parentId && hidden.has(parentId) && !hidden.has(thread.thread_id)) {
          hidden.add(thread.thread_id);
          changed = true;
        }
      }
    }
    return hidden;
  }, [hiddenParentIds, model.threads]);

  const known = useMemo(() => {
    const extra = injected.filter(
      (thread) => !model.byId.has(thread.thread_id),
    );
    if (hiddenIds.size === 0 && extra.length === 0) {
      return model.threads;
    }
    return [
      ...model.threads.filter((thread) => !hiddenIds.has(thread.thread_id)),
      ...extra,
    ];
  }, [hiddenIds, injected, model]);
  const byId = useMemo<ReadonlyMap<string, AgentThread>>(
    () =>
      known === model.threads
        ? model.byId
        : new Map(known.map((thread) => [thread.thread_id, thread])),
    [known, model],
  );
  const nesting = useMemo(() => resolveSidebarNesting(known), [known]);

  const displayedThreads = useMemo(() => {
    const base =
      hiddenIds.size === 0
        ? model.displayedThreads
        : model.displayedThreads.filter(
            (thread) => !hiddenIds.has(thread.thread_id),
          );
    const shown = new Set(base.map((thread) => thread.thread_id));
    const extra: AgentThread[] = [];
    const add = (threadId: string) => {
      const thread = byId.get(threadId);
      if (thread && !shown.has(threadId)) {
        shown.add(threadId);
        extra.push(thread);
      }
    };
    injected.forEach((thread) => add(thread.thread_id));
    // The open conversation renders even past the cap, with the parents that
    // nest it, so its group forms around it.
    if (activeThreadId && byId.has(activeThreadId)) {
      add(activeThreadId);
      nestingAncestorsOf(activeThreadId, nesting.parentOf).forEach(add);
    }
    return extra.length > 0 ? [...base, ...extra] : base;
  }, [activeThreadId, byId, hiddenIds, injected, model, nesting]);

  const revealKey = useMemo(
    () =>
      activeThreadId
        ? nestingAncestorsOf(activeThreadId, nesting.parentOf).join("\n")
        : "",
    [activeThreadId, nesting],
  );
  // Runs again for every conversation opened, not only for a new chain of
  // parents: two steps of one conversation share the chain, so a group the
  // user closed while on the first would otherwise hide the second. A rebuilt
  // nesting with the same chain and the same open thread leaves the user's
  // collapse alone.
  useEffect(() => {
    if (revealKey) {
      expandParents(revealKey.split("\n"));
    }
  }, [activeThreadId, revealKey]);

  return {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    model,
    byId,
    displayedThreads,
    nesting,
    recentThreadId: model.threads[0]?.thread_id,
  };
}
