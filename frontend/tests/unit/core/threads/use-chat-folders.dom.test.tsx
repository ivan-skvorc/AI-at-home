import {
  afterEach,
  beforeEach,
  describe,
  expect,
  rs,
  test,
} from "@rstest/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";

const api = rs.hoisted(() => ({
  fetchChatFolders: rs.fn(),
  saveChatFolders: rs.fn(),
}));
const toast = rs.hoisted(() => ({ error: rs.fn() }));
rs.mock("@/core/threads/chat-folders-api", () => api);
rs.mock("sonner", () => ({ toast }));

import { I18nProvider } from "@/core/i18n/context";
import { enUS } from "@/core/i18n/locales/en-US";
import {
  CHAT_FOLDERS_EXPANDED_STORAGE_KEY,
  type ChatFolder,
} from "@/core/threads/chat-folders";
import {
  CHAT_FOLDERS_QUERY_KEY,
  useChatFolders,
} from "@/core/threads/use-chat-folders";

const EXISTING: ChatFolder[] = [{ id: "existing", name: "Existing" }];
const copy = enUS.chats.folders;

/** What the Gateway holds. `null` from a mock means it did not answer. */
let server: ChatFolder[] = [];

/** `loaded: false` starts without a folder list, as a fresh page load does. */
function setup({ loaded = true } = {}) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity },
      mutations: { retry: false },
    },
  });
  if (loaded) {
    client.setQueryData(CHAT_FOLDERS_QUERY_KEY, EXISTING);
  }
  const wrapper = ({ children }: PropsWithChildren) => (
    <I18nProvider initialLocale="en-US">
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </I18nProvider>
  );
  return { client, ...renderHook(() => useChatFolders(), { wrapper }) };
}

const names = (folders: readonly ChatFolder[] | undefined) =>
  folders?.map((folder) => folder.name);

beforeEach(() => {
  window.localStorage.clear();
  document.cookie = "locale=en-US; path=/";
  toast.error.mockReset();
  server = [...EXISTING];
  api.fetchChatFolders.mockReset().mockImplementation(async () => [...server]);
  api.saveChatFolders
    .mockReset()
    .mockImplementation(async (folders: readonly ChatFolder[]) => {
      server = [...folders];
      return [...server];
    });
});
afterEach(cleanup);

describe("useChatFolders in one handler", () => {
  test("two creates keep both folders, and the second write carries both", async () => {
    const { client, result } = setup();
    let first: string | null = null;
    let second: string | null = null;
    act(() => {
      first = result.current.createFolder("Reports");
      second = result.current.createFolder("Drafts", first);
    });
    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    // Both are on the screen before either is saved.
    await waitFor(() =>
      expect(names(result.current.folders)).toEqual([
        "Existing",
        "Reports",
        "Drafts",
      ]),
    );
    expect(
      result.current.folders.find((folder) => folder.id === second)?.parentId,
    ).toBe(first);
    await waitFor(() => expect(api.saveChatFolders).toHaveBeenCalledTimes(2));
    expect(names(api.saveChatFolders.mock.calls[1]![0])).toEqual([
      "Existing",
      "Reports",
      "Drafts",
    ]);
    // Both new folders and the parent stay open: the second write to the
    // expanded set started from the first, not from the render's copy.
    expect(result.current.expandedFolderIds).toEqual(new Set([first, second]));
    expect(
      JSON.parse(
        window.localStorage.getItem(CHAT_FOLDERS_EXPANDED_STORAGE_KEY) ?? "[]",
      ),
    ).toEqual([first, second]);
    client.clear();
  });

  test("createFolders makes several in one write and answers null for a refused name", async () => {
    const { client, result } = setup();
    let ids: Array<string | null> = [];
    act(() => {
      ids = result.current.createFolders(["Alpha", "  ", "Beta"], "existing");
    });
    expect(ids).toHaveLength(3);
    expect(ids[1]).toBeNull();
    expect(ids[0]).not.toBeNull();
    expect(ids[2]).not.toBeNull();
    await waitFor(() => expect(api.saveChatFolders).toHaveBeenCalledTimes(1));
    expect(api.saveChatFolders.mock.calls[0]![0]).toEqual([
      ...EXISTING,
      { id: ids[0], name: "Alpha", parentId: "existing" },
      { id: ids[2], name: "Beta", parentId: "existing" },
    ]);
    expect(result.current.expandedFolderIds).toEqual(
      new Set([ids[0], ids[2], "existing"]),
    );
    client.clear();
  });

  test("whole-list writes run one at a time, so an older response cannot land last", async () => {
    const releases: Array<() => void> = [];
    api.saveChatFolders.mockImplementation(
      (folders: readonly ChatFolder[]) =>
        new Promise<ChatFolder[]>((resolve) => {
          releases.push(() => {
            server = [...folders];
            resolve([...server]);
          });
        }),
    );
    const { client, result } = setup();
    act(() => {
      result.current.createFolder("One");
    });
    act(() => {
      result.current.createFolder("Two");
    });
    await waitFor(() => expect(api.saveChatFolders).toHaveBeenCalledTimes(1));
    // The second PUT waits for the first instead of racing it.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(api.saveChatFolders).toHaveBeenCalledTimes(1);
    await act(async () => {
      releases[0]!();
    });
    await waitFor(() => expect(api.saveChatFolders).toHaveBeenCalledTimes(2));
    // The first response describes the older list; it must not make the
    // newer folder blink out while its own write is still in flight.
    expect(names(result.current.folders)).toEqual(["Existing", "One", "Two"]);
    await act(async () => {
      releases[1]!();
    });
    await waitFor(() =>
      expect(
        names(client.getQueryData<ChatFolder[]>(CHAT_FOLDERS_QUERY_KEY)),
      ).toEqual(["Existing", "One", "Two"]),
    );
    client.clear();
  });

  test("the server's stored list replaces the optimistic one after the latest edit", async () => {
    // The stored list is authoritative even where it differs from what the
    // client sent (its own normalization, for one).
    api.saveChatFolders.mockImplementation(
      async (folders: readonly ChatFolder[]) =>
        folders.map((folder) => ({
          ...folder,
          name: `${folder.name} (saved)`,
        })),
    );
    const { client, result } = setup();
    act(() => {
      result.current.renameFolder("existing", "Renamed");
    });
    await waitFor(() =>
      expect(
        names(client.getQueryData<ChatFolder[]>(CHAT_FOLDERS_QUERY_KEY)),
      ).toEqual(["Renamed (saved)"]),
    );
    client.clear();
  });

  test("a list read in flight during an edit cannot drop the new folder", async () => {
    let answerRead: (folders: ChatFolder[]) => void = () => undefined;
    const { client, result } = setup();
    // Only the sidebar's read hangs; the read each write starts with answers.
    api.fetchChatFolders.mockImplementationOnce(
      () =>
        new Promise<ChatFolder[]>((resolve) => {
          answerRead = resolve;
        }),
    );
    let releaseWrite: () => void = () => undefined;
    api.saveChatFolders.mockImplementation(
      (folders: readonly ChatFolder[]) =>
        new Promise<ChatFolder[]>((resolve) => {
          releaseWrite = () => {
            server = [...folders];
            resolve([...server]);
          };
        }),
    );
    act(() => {
      void client.invalidateQueries({ queryKey: CHAT_FOLDERS_QUERY_KEY });
    });
    await waitFor(() => expect(api.fetchChatFolders).toHaveBeenCalled());
    act(() => {
      result.current.createFolder("Q3");
    });
    await waitFor(() => expect(api.saveChatFolders).toHaveBeenCalledTimes(1));
    await act(async () => {
      releaseWrite();
    });
    await waitFor(() =>
      expect(
        names(client.getQueryData<ChatFolder[]>(CHAT_FOLDERS_QUERY_KEY)),
      ).toEqual(["Existing", "Q3"]),
    );
    // The read started before the edit and answers last, with the old list.
    await act(async () => {
      answerRead([...EXISTING]);
    });
    expect(names(result.current.folders)).toEqual(["Existing", "Q3"]);
    // The next edit starts from a list that still holds Q3.
    act(() => {
      result.current.createFolder("Q4");
    });
    await waitFor(() => expect(api.saveChatFolders).toHaveBeenCalledTimes(2));
    expect(names(api.saveChatFolders.mock.calls[1]![0])).toEqual([
      "Existing",
      "Q3",
      "Q4",
    ]);
    client.clear();
  });
});

describe("useChatFolders when the Gateway does not answer", () => {
  test("a failed refetch keeps the folders, and the next edit saves them too", async () => {
    const { client, result } = setup();
    api.fetchChatFolders.mockResolvedValueOnce(null);
    await act(async () => {
      await client.invalidateQueries({ queryKey: CHAT_FOLDERS_QUERY_KEY });
    });
    expect(names(result.current.folders)).toEqual(["Existing"]);

    act(() => {
      result.current.createFolder("New");
    });
    await waitFor(() => expect(api.saveChatFolders).toHaveBeenCalledTimes(1));
    expect(names(server)).toEqual(["Existing", "New"]);
    client.clear();
  });

  test("an edit is refused, with a message, until the list has loaded once", async () => {
    api.fetchChatFolders.mockResolvedValue(null);
    const { client, result } = setup({ loaded: false });
    await waitFor(() =>
      expect(client.getQueryState(CHAT_FOLDERS_QUERY_KEY)?.status).toBe(
        "error",
      ),
    );
    expect(result.current.foldersLoaded).toBe(false);
    expect(result.current.folders).toEqual([]);
    api.fetchChatFolders.mockImplementation(async () => [...server]);
    const saved = rs.fn();
    act(() => {
      expect(result.current.createFolder("New", null, saved)).toBeNull();
    });
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith(copy.notLoaded);

    // The refusal asked for the list again, so the same edit works once the
    // Gateway answers, without a page reload.
    await waitFor(() => expect(result.current.foldersLoaded).toBe(true));
    expect(api.saveChatFolders).not.toHaveBeenCalled();
    expect(saved).not.toHaveBeenCalled();
    act(() => {
      result.current.createFolder("New", null, saved);
    });
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
    expect(names(server)).toEqual(["Existing", "New"]);
    client.clear();
  });

  test("a user who has no folders yet can create the first one", async () => {
    server = [];
    const { client, result } = setup({ loaded: false });
    await waitFor(() => expect(result.current.foldersLoaded).toBe(true));
    act(() => {
      result.current.createFolder("First");
    });
    await waitFor(() => expect(names(server)).toEqual(["First"]));
    expect(toast.error).not.toHaveBeenCalled();
    client.clear();
  });

  test("a failed save is reported and leaves the screen on what the server holds", async () => {
    const { client, result } = setup();
    // Down completely: the write fails and so does every read after it.
    api.fetchChatFolders.mockResolvedValue(null);
    api.saveChatFolders.mockResolvedValue(null);
    const saved = rs.fn();
    act(() => {
      result.current.createFolder("Lost", null, saved);
    });
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(toast.error).toHaveBeenCalledWith(copy.saveFailed);
    await waitFor(() =>
      expect(names(result.current.folders)).toEqual(["Existing"]),
    );
    expect(saved).not.toHaveBeenCalled();
    client.clear();
  });

  test("of two quick edits, only the one that failed is undone", async () => {
    const { client, result } = setup();
    let failFirst: () => void = () => undefined;
    api.saveChatFolders.mockImplementationOnce(
      () =>
        new Promise<null>((resolve) => {
          failFirst = () => resolve(null);
        }),
    );
    act(() => {
      result.current.createFolder("One");
    });
    await waitFor(() => expect(api.saveChatFolders).toHaveBeenCalledTimes(1));
    act(() => {
      result.current.createFolder("Two");
    });
    await waitFor(() =>
      expect(names(result.current.folders)).toEqual(["Existing", "One", "Two"]),
    );
    await act(async () => {
      failFirst();
    });
    await waitFor(() =>
      expect(names(result.current.folders)).toEqual(["Existing", "Two"]),
    );
    expect(names(server)).toEqual(["Existing", "Two"]);
    expect(toast.error).toHaveBeenCalledTimes(1);
    client.clear();
  });
});

describe("useChatFolders in two browser tabs", () => {
  test("an edit keeps a folder another tab added since this one loaded", async () => {
    const { client, result } = setup();
    server = [...EXISTING, { id: "other-tab", name: "Other tab" }];
    act(() => {
      result.current.renameFolder("existing", "Renamed");
    });
    await waitFor(() =>
      expect(names(server)).toEqual(["Renamed", "Other tab"]),
    );
    await waitFor(() =>
      expect(names(result.current.folders)).toEqual(["Renamed", "Other tab"]),
    );
    client.clear();
  });

  test("an edit of a folder another tab deleted is reported, not dropped silently", async () => {
    const { client, result } = setup();
    server = [];
    const saved = rs.fn();
    act(() => {
      result.current.createFolder("Inside", "existing", saved);
    });
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(copy.saveFailed),
    );
    await waitFor(() => expect(result.current.folders).toEqual([]));
    expect(saved).not.toHaveBeenCalled();
    expect(api.saveChatFolders).not.toHaveBeenCalled();
    client.clear();
  });
});
