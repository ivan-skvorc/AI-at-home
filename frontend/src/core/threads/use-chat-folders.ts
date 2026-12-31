"use client";

/**
 * React state for the sidebar's chat folders (fork feature: a folder *tree* —
 * folders nest, see `chat-folders.ts` for the rules that keep it a forest).
 *
 * The server list is the source of truth (see `chat-folders-api.ts`), and the
 * query cache holds that list and nothing else. An edit that is not saved yet
 * is laid on top of it for the screen, so a save that fails leaves nothing
 * behind to undo, and nothing unsaved for the next edit to build on.
 *
 * The Gateway replaces the whole list on a write (it is at most
 * {@link MAX_CHAT_FOLDERS} short records), so a write that starts from an
 * incomplete list deletes folders. Every edit is therefore a change applied to
 * a list read just before the write, never a finished list from this browser.
 */

import {
  type QueryClient,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { useI18n } from "@/core/i18n/hooks";

import {
  addFolder,
  CHAT_FOLDERS_EXPANDED_STORAGE_KEY,
  deserializeExpandedFolderIds,
  folderSubtreeIds,
  moveFolder,
  parentIdOfFolder,
  removeFolder,
  renameFolder,
  type ChatFolder,
} from "./chat-folders";
import { fetchChatFolders, saveChatFolders } from "./chat-folders-api";

export const CHAT_FOLDERS_QUERY_KEY = ["settings", "chat-folders"] as const;

/**
 * Mutation scope of every whole-list folder write. TanStack runs mutations that
 * share a scope one after another, so PUTs land in the order they were made.
 * Exported for any other writer of the list (clean-up mode's apply step), which
 * must queue behind the sidebar's writes rather than race them.
 */
export const CHAT_FOLDERS_MUTATION_SCOPE = "chat-folders";

const EMPTY_FOLDERS: readonly ChatFolder[] = [];

/** A change to the folder list, not the list it leads to. */
type FolderEdit = {
  /** Safe to run twice: the screen may show an edit the list already holds. */
  apply: (folders: readonly ChatFolder[]) => readonly ChatFolder[];
  /**
   * Whether a list holds this edit. False after `apply` when the server's list
   * no longer takes it, because another tab deleted the folder, for example.
   */
  holds: (folders: readonly ChatFolder[]) => boolean;
  /** Runs once the server holds the edit. */
  onSaved?: () => void;
};

const PENDING_EDITS = {
  mutationKey: CHAT_FOLDERS_QUERY_KEY,
  status: "pending",
} as const;

function applyEdits(
  folders: readonly ChatFolder[],
  edits: readonly FolderEdit[],
): readonly ChatFolder[] {
  return edits.reduce((list, edit) => edit.apply(list), folders);
}

/** The edits not saved yet, oldest first, from every `useChatFolders`. */
function pendingEdits(queryClient: QueryClient): FolderEdit[] {
  return queryClient
    .getMutationCache()
    .findAll(PENDING_EDITS)
    .map((mutation) => mutation.state.variables as FolderEdit);
}

/**
 * The list the server holds. Throws when it cannot be read: an empty list here
 * would say "this user has no folders", and the next write would make it true.
 */
async function readStoredFolders(): Promise<ChatFolder[]> {
  const stored = await fetchChatFolders();
  if (!stored) {
    throw new Error("The chat folders could not be read.");
  }
  return stored;
}

async function saveEdit(edit: FolderEdit): Promise<ChatFolder[]> {
  const current = await readStoredFolders();
  const next = edit.apply(current);
  if (!edit.holds(next)) {
    throw new Error("The chat folders changed, and the edit no longer fits.");
  }
  if (next === current) {
    return current;
  }
  const stored = await saveChatFolders(next);
  if (!stored) {
    throw new Error("The chat folders could not be saved.");
  }
  return stored;
}

/** A random, collision-free folder id, with a fallback for insecure origins. */
export function newFolderId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  // `crypto.randomUUID` is unavailable on a plain-HTTP LAN deployment — the
  // fork's documented setup — so folders must still be creatable there.
  return `folder-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function readExpandedFolderIds(): Set<string> {
  if (typeof window === "undefined") {
    return new Set();
  }
  try {
    return deserializeExpandedFolderIds(
      window.localStorage.getItem(CHAT_FOLDERS_EXPANDED_STORAGE_KEY),
    );
  } catch {
    return new Set();
  }
}

export function useChatFolders() {
  const queryClient = useQueryClient();
  const { t } = useI18n();
  const copy = t.chats.folders;
  const { data, refetch } = useQuery({
    queryKey: CHAT_FOLDERS_QUERY_KEY,
    // A read that fails leaves the last good list in the cache.
    queryFn: readStoredFolders,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  const unsaved = useMutationState({
    filters: PENDING_EDITS,
    select: (mutation) => mutation.state.variables as FolderEdit,
  });
  const folders = useMemo(
    () => (data ? applyEdits(data, unsaved) : EMPTY_FOLDERS),
    [data, unsaved],
  );

  // Every edit starts from the caches, not from `folders`: the render closure
  // goes stale the moment one handler makes a second edit, so a subfolder made
  // right after its parent would not find the parent. Answers `null`, and says
  // so, while the list has never loaded: nothing can be checked against it.
  const readFoldersForEdit = useCallback((): readonly ChatFolder[] | null => {
    const stored = queryClient.getQueryData<readonly ChatFolder[]>(
      CHAT_FOLDERS_QUERY_KEY,
    );
    if (!stored) {
      toast.error(copy.notLoaded);
      // Nothing else asks again once the first read has given up, and the
      // message tells the user to retry.
      void refetch();
      return null;
    }
    return applyEdits(stored, pendingEdits(queryClient));
  }, [copy.notLoaded, queryClient, refetch]);

  const { mutate: persist } = useMutation({
    mutationKey: CHAT_FOLDERS_QUERY_KEY,
    mutationFn: saveEdit,
    // One edit at a time, in order, so each reads the list the one before it
    // left. Two at once would read the same list, and the later write would
    // delete what the earlier one added.
    scope: { id: CHAT_FOLDERS_MUTATION_SCOPE },
    async onSuccess(stored, { onSaved }) {
      // A list read already in flight may have left the server before this
      // write; landing after it, it would take the new folder off the screen.
      await queryClient.cancelQueries({ queryKey: CHAT_FOLDERS_QUERY_KEY });
      queryClient.setQueryData(CHAT_FOLDERS_QUERY_KEY, stored);
      onSaved?.();
    },
    onError() {
      // The edit leaves the screen by itself, because it is no longer pending.
      toast.error(copy.saveFailed);
      // The cached list may be old: another tab may have changed it, or the
      // write may have landed and only its answer was lost.
      void queryClient.invalidateQueries({ queryKey: CHAT_FOLDERS_QUERY_KEY });
    },
  });

  /** Save an edit; false when it changes nothing in `current`. */
  const commit = useCallback(
    (current: readonly ChatFolder[], edit: FolderEdit): boolean => {
      if (edit.apply(current) === current) {
        return false;
      }
      persist(edit);
      return true;
    },
    [persist],
  );

  // Expanded/collapsed is per browser, not per account: hydrate after mount so
  // SSR and the first client render agree, then mirror every change back. The
  // ref is the same fix as `readFoldersForEdit`: a handler that creates a
  // folder and then expands its target must see the first write.
  const [expandedFolderIds, setExpandedFolderIds] = useState<Set<string>>(
    () => new Set(),
  );
  const expandedRef = useRef<ReadonlySet<string>>(expandedFolderIds);
  useEffect(() => {
    const stored = readExpandedFolderIds();
    expandedRef.current = stored;
    setExpandedFolderIds(stored);
  }, []);

  const writeExpanded = useCallback((next: Set<string>) => {
    expandedRef.current = next;
    setExpandedFolderIds(next);
    try {
      window.localStorage.setItem(
        CHAT_FOLDERS_EXPANDED_STORAGE_KEY,
        JSON.stringify([...next]),
      );
    } catch {
      // A browser with storage blocked still gets working folders — the
      // expanded set just resets on reload.
    }
  }, []);

  const toggleFolderExpanded = useCallback(
    (folderId: string) => {
      const next = new Set(expandedRef.current);
      if (!next.delete(folderId)) {
        next.add(folderId);
      }
      writeExpanded(next);
    },
    [writeExpanded],
  );

  const expandFolder = useCallback(
    (folderId: string) => {
      if (expandedRef.current.has(folderId)) {
        return;
      }
      writeExpanded(new Set(expandedRef.current).add(folderId));
    },
    [writeExpanded],
  );

  /**
   * Create several folders in one write, all under `parentId`, answering one
   * entry per name: the new id, or `null` for a name the model refused (blank,
   * over the {@link MAX_CHAT_FOLDERS} cap, or nested too deep). A refusal does
   * not stop the names after it — a blank one in the middle still lets the
   * rest through. While the list has never loaded, every entry is `null`.
   *
   * Anything that names a new folder, such as filing a chat into it, belongs in
   * `onSaved`: when the save fails, the folder never existed.
   */
  const createFolders = useCallback(
    (
      names: readonly string[],
      parentId: string | null = null,
      onSaved?: (ids: Array<string | null>) => void,
    ): Array<string | null> => {
      const current = readFoldersForEdit();
      if (!current) {
        return names.map(() => null);
      }
      let next = current;
      const created: ChatFolder[] = [];
      const ids = names.map((name) => {
        const folder = { id: newFolderId(), name, parentId };
        const added = addFolder(next, folder);
        if (added === next) {
          return null;
        }
        next = added;
        created.push(folder);
        return folder.id;
      });
      const committed = commit(current, {
        apply: (list) =>
          created.reduce<readonly ChatFolder[]>(
            (result, folder) => addFolder(result, folder),
            list,
          ),
        holds: (list) =>
          created.every(({ id }) => list.some((folder) => folder.id === id)),
        onSaved: () => onSaved?.(ids),
      });
      if (!committed) {
        return ids;
      }
      // A brand-new folder opens, so the drop the user is about to make has a
      // visible target — and so does the folder it was created inside, or the
      // new subfolder would be created into a collapsed row and look like
      // nothing happened.
      const expanded = new Set(expandedRef.current);
      for (const { id } of created) {
        expanded.add(id);
      }
      if (parentId) {
        expanded.add(parentId);
      }
      writeExpanded(expanded);
      return ids;
    },
    [commit, readFoldersForEdit, writeExpanded],
  );

  const createFolder = useCallback(
    (
      name: string,
      parentId: string | null = null,
      onSaved?: (folderId: string) => void,
    ) =>
      createFolders([name], parentId, ([id]) => {
        if (id) {
          onSaved?.(id);
        }
      })[0] ?? null,
    [createFolders],
  );

  const rename = useCallback(
    (folderId: string, name: string) => {
      const current = readFoldersForEdit();
      if (current) {
        commit(current, {
          apply: (list) => renameFolder(list, folderId, name),
          holds: (list) => list.some((folder) => folder.id === folderId),
        });
      }
    },
    [commit, readFoldersForEdit],
  );

  /**
   * Delete a folder and the folders inside it. `onSaved` gets every id that
   * went — the caller clears `deerflow_folder` on the conversations that named
   * any of them, so a chat two levels down comes back to the root list rather
   * than pointing at a folder nobody can see. Only then: a folder whose
   * deletion was not saved comes back, and its chats must still be in it.
   */
  const remove = useCallback(
    (folderId: string, onSaved?: (removedIds: string[]) => void) => {
      const current = readFoldersForEdit();
      if (current) {
        const removedIds = folderSubtreeIds(current, folderId);
        commit(current, {
          apply: (list) => removeFolder(list, folderId),
          holds: (list) => !list.some((folder) => folder.id === folderId),
          onSaved: () => onSaved?.(removedIds),
        });
      }
    },
    [commit, readFoldersForEdit],
  );

  const move = useCallback(
    (folderId: string, parentId: string | null) => {
      const current = readFoldersForEdit();
      const moved =
        current !== null &&
        commit(current, {
          apply: (list) => moveFolder(list, folderId, parentId),
          holds: (list) =>
            list.some(
              (folder) =>
                folder.id === folderId && parentIdOfFolder(folder) === parentId,
            ),
        });
      if (moved && parentId) {
        // Same reason a new subfolder opens its parent: a folder dragged into a
        // collapsed row would simply vanish from the tree.
        writeExpanded(new Set(expandedRef.current).add(parentId));
      }
      return moved;
    },
    [commit, readFoldersForEdit, writeExpanded],
  );

  return {
    folders,
    /** False until a list has loaded; edits are refused with a message. */
    foldersLoaded: data !== undefined,
    expandedFolderIds,
    createFolder,
    createFolders,
    renameFolder: rename,
    removeFolder: remove,
    moveFolder: move,
    toggleFolderExpanded,
    expandFolder,
  };
}
