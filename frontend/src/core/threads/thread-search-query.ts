import type { ThreadsClient } from "@langchain/langgraph-sdk/client";

import {
  SIDECAR_METADATA_KEY,
  shouldShowInPrimaryThreadLists,
} from "@/core/sidecar/thread";

import { isEditVersionThread } from "./edit-versions";
import { extensionParentIdOf } from "./thread-children";
import type { AgentThread, AgentThreadState } from "./types";
import { isThreadArchived } from "./utils";

type ThreadsSearchClient = {
  threads: {
    search: ThreadsClient["search"];
  };
};

export type ThreadSearchParams = NonNullable<
  Parameters<ThreadsClient["search"]>[0]
>;

export const DEFAULT_THREAD_SEARCH_PARAMS: ThreadSearchParams = {
  limit: 50,
  sortBy: "updated_at",
  sortOrder: "desc",
  select: ["thread_id", "updated_at", "values", "metadata"],
};

export const THREAD_SEARCH_REFETCH_INTERVAL_MS = 5000;

type ThreadSearchFilterParams = Pick<ThreadSearchParams, "metadata">;

export function shouldIncludeSidecarThreads(params: ThreadSearchFilterParams) {
  const metadata = params.metadata;
  return (
    typeof metadata === "object" &&
    metadata !== null &&
    !Array.isArray(metadata) &&
    Reflect.get(metadata, SIDECAR_METADATA_KEY) === true
  );
}

/** Extensions mark threads they present themselves; still reachable by URL and search. */
export const LISTED_METADATA_KEY = "deerflow_listed";

export function isUnlistedThread(thread: Pick<AgentThread, "metadata">) {
  return thread.metadata?.[LISTED_METADATA_KEY] === false;
}

/**
 * A thread the chat lists never show: a Side Chat, a hidden edit version, or a
 * thread its extension presents itself (`deerflow_listed: false`).
 */
export function isHiddenFromThreadLists(thread: Pick<AgentThread, "metadata">) {
  // Hidden edit versions are reachable only through the switcher on the message
  // they diverge at; listing them would turn one conversation into a column of
  // near-identical entries.
  return (
    !shouldShowInPrimaryThreadLists(thread) ||
    isEditVersionThread(thread) ||
    isUnlistedThread(thread)
  );
}

/**
 * How the sidebar treats the sub-conversations of a parent it fetched on its
 * own because no loaded page held it: `listed` joins the list and takes its
 * children into its group, `hidden` keeps its children out of the lists with
 * it (an unlisted design thread's workflow steps), and `absent` (not found,
 * archived, not loaded yet, failed) leaves them as top-level rows.
 */
export function listingOfFetchedParent(
  thread: AgentThread | null | undefined,
): "listed" | "hidden" | "absent" {
  if (!thread || isThreadArchived(thread)) {
    return "absent";
  }
  return isHiddenFromThreadLists(thread) ? "hidden" : "listed";
}

export function filterThreadSearchResults(
  threads: AgentThread[],
  params: ThreadSearchFilterParams,
) {
  if (shouldIncludeSidecarThreads(params)) {
    return threads;
  }
  // A thread an extension created for a conversation the lists never show
  // goes with it: an unlisted design thread's workflow steps must not pour
  // into the sidebar as orphans. Only parents in this same response are known
  // here; the sidebar looks up the rest (`useSidebarThreadList`).
  const hidden = new Set(
    threads
      .filter((thread) => isHiddenFromThreadLists(thread))
      .map((thread) => thread.thread_id),
  );
  for (let changed = hidden.size > 0; changed; ) {
    changed = false;
    for (const thread of threads) {
      const parentId = extensionParentIdOf(thread);
      if (parentId && hidden.has(parentId) && !hidden.has(thread.thread_id)) {
        hidden.add(thread.thread_id);
        changed = true;
      }
    }
  }
  return threads.filter((thread) => !hidden.has(thread.thread_id));
}

export function buildThreadsSearchQueryOptions(
  apiClient: ThreadsSearchClient,
  params: ThreadSearchParams = DEFAULT_THREAD_SEARCH_PARAMS,
) {
  return {
    queryKey: ["threads", "search", params],
    queryFn: async () => {
      const maxResults = params.limit;
      const initialOffset = params.offset ?? 0;
      const DEFAULT_PAGE_SIZE = 50;

      // Preserve prior semantics: if a non-positive limit is explicitly provided,
      // delegate to a single search call with the original parameters.
      if (maxResults !== undefined && maxResults <= 0) {
        const response =
          await apiClient.threads.search<AgentThreadState>(params);
        return filterThreadSearchResults(response as AgentThread[], params);
      }

      const pageSize =
        typeof maxResults === "number" && maxResults > 0
          ? Math.min(DEFAULT_PAGE_SIZE, maxResults)
          : DEFAULT_PAGE_SIZE;

      const threads: AgentThread[] = [];
      let offset = initialOffset;

      while (true) {
        if (typeof maxResults === "number" && threads.length >= maxResults) {
          break;
        }

        const currentLimit =
          typeof maxResults === "number"
            ? Math.min(pageSize, maxResults - threads.length)
            : pageSize;

        if (typeof maxResults === "number" && currentLimit <= 0) {
          break;
        }

        const response = (await apiClient.threads.search<AgentThreadState>({
          ...params,
          limit: currentLimit,
          offset,
        })) as AgentThread[];

        threads.push(...filterThreadSearchResults(response, params));

        if (response.length < currentLimit) {
          break;
        }

        offset += response.length;
      }

      return threads;
    },
    refetchInterval: THREAD_SEARCH_REFETCH_INTERVAL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
  };
}
