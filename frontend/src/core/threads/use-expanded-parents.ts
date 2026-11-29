"use client";

import { useCallback, useSyncExternalStore } from "react";

import { deserializeExpandedFolderIds } from "./chat-folders";

/**
 * Which sidebar conversations have their sub-conversation group open.
 *
 * Per browser, like the folders' expanded set, and **collapsed by default**:
 * a workflow can create dozens of sub-conversations, and an open group would
 * push the rest of the history out of view. One module-level store serves the
 * root list and every project group, and lives outside them, because the lists
 * unmount whenever the sidebar collapses or the mobile drawer closes.
 */
export const EXPANDED_PARENTS_STORAGE_KEY = "deerflow.sidebar.expanded-parents";

/**
 * Thread ids are unbounded where folder ids are not, so only the most recently
 * opened groups are remembered; the oldest falls off first.
 */
export const MAX_EXPANDED_PARENTS = 200;

const EMPTY: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();
let snapshot: ReadonlySet<string> | null = null;

function readStored(): ReadonlySet<string> {
  if (typeof window === "undefined") {
    return EMPTY;
  }
  try {
    const ids = [
      ...deserializeExpandedFolderIds(
        window.localStorage.getItem(EXPANDED_PARENTS_STORAGE_KEY),
      ),
    ];
    return new Set(ids.slice(-MAX_EXPANDED_PARENTS));
  } catch {
    // Storage blocked: groups still open and close, just not across reloads.
    return EMPTY;
  }
}

function sameIds(left: ReadonlySet<string>, right: ReadonlySet<string>) {
  if (left.size !== right.size) return false;
  for (const id of left) {
    if (!right.has(id)) return false;
  }
  return true;
}

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function write(next: Set<string>) {
  // Insertion order is recency order: drop the oldest past the bound.
  const ids = [...next].slice(-MAX_EXPANDED_PARENTS);
  snapshot = new Set(ids);
  try {
    window.localStorage.setItem(
      EXPANDED_PARENTS_STORAGE_KEY,
      JSON.stringify(ids),
    );
  } catch {
    // Storage blocked or full: the open groups reset on reload.
  }
  emit();
}

function onStorage(event: StorageEvent) {
  if (event.key !== null && event.key !== EXPANDED_PARENTS_STORAGE_KEY) {
    return;
  }
  snapshot = readStored();
  emit();
}

function subscribe(listener: () => void) {
  const first = listeners.size === 0;
  listeners.add(listener);
  if (first && typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
    // The first list to mount re-reads storage, so a sidebar opened again
    // after another tab changed the set does not show a stale one.
    const stored = readStored();
    if (snapshot === null || !sameIds(snapshot, stored)) {
      snapshot = stored;
      emit();
    }
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
      // Nothing listens for other tabs now: read storage afresh next time.
      snapshot = null;
    }
  };
}

function getSnapshot(): ReadonlySet<string> {
  snapshot ??= readStored();
  return snapshot;
}

// Server render and hydration see nothing open; the stored set arrives right
// after, so the two renders agree.
function getServerSnapshot(): ReadonlySet<string> {
  return EMPTY;
}

/** Open or close a conversation's group. */
export function toggleExpandedParent(threadId: string) {
  const next = new Set(getSnapshot());
  if (next.has(threadId)) {
    next.delete(threadId);
  } else {
    next.add(threadId);
  }
  write(next);
}

/** Open the groups of these conversations; a no-op when they all are. */
export function expandParents(threadIds: readonly string[]) {
  const current = getSnapshot();
  if (threadIds.every((threadId) => current.has(threadId))) {
    return;
  }
  const next = new Set(current);
  for (const threadId of threadIds) {
    next.add(threadId);
  }
  write(next);
}

export function useExpandedParents() {
  const expanded = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );
  const toggle = useCallback(
    (threadId: string) => toggleExpandedParent(threadId),
    [],
  );
  return { expanded, toggle };
}
