"use client";

import {
  Archive,
  CheckSquare,
  ChevronRight,
  Clock3,
  Download,
  FileJson,
  FileText,
  FolderInput,
  FolderPlus,
  FolderTree,
  ListChecks,
  MessageCircleQuestionMark,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Share2,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { ConversationExtensionActions } from "@/components/workspace/conversation-extension-actions";
import { getAPIClient } from "@/core/api";
import { useAuth } from "@/core/auth/AuthProvider";
import { hasPermission, PERMISSIONS } from "@/core/auth/permissions";
import { useI18n } from "@/core/i18n/hooks";
import type { Translations } from "@/core/i18n/locales/types";
import { useProjects } from "@/core/projects";
import {
  isSidebarResult,
  type SidebarStatus,
} from "@/core/scheduled-tasks/sidebar-status";
import { useLocalSettings } from "@/core/settings";
import { isStaticWebsiteOnly } from "@/core/static-mode";
import {
  canMoveFolderUnder,
  canNestUnder,
  CHAT_FOLDER_DND_MIME,
  flattenFolderTree,
  folderIdOfThread,
  groupThreadsByFolder,
  MAX_CHAT_FOLDERS,
  MAX_FOLDER_DEPTH,
  type ChatFolder,
  type ChatFolderNode,
} from "@/core/threads/chat-folders";
import { CHAT_DND_THREAD_MIME } from "@/core/threads/dnd";
import { exportThread, type ThreadExportFormat } from "@/core/threads/export";
import {
  fetchThreadExportMessages,
  useMoveThreadsToFolder,
  useMoveThreadToFolder,
  useMoveThreadToProject,
  usePinThread,
  useRenameThread,
} from "@/core/threads/hooks";
import { threadOriginOf } from "@/core/threads/origin";
import { type ThreadBranchEntry } from "@/core/threads/thread-branch-tree";
import {
  effectiveFolderIdOf,
  effectiveProjectIdOf,
  flattenSidebarRows,
  type SidebarRowList,
} from "@/core/threads/thread-children";
import {
  recentListSelectionOrder,
  THREAD_SELECTING_ATTRIBUTE,
} from "@/core/threads/thread-selection";
import type { AgentThread, AgentThreadState } from "@/core/threads/types";
import { useChatFolders } from "@/core/threads/use-chat-folders";
import { useExpandedParents } from "@/core/threads/use-expanded-parents";
import { useSidebarThreadList } from "@/core/threads/use-sidebar-thread-list";
import {
  channelSourceOfThread,
  isThreadPinned,
  pathOfThread,
  titleOfThread,
} from "@/core/threads/utils";
import { env } from "@/env";
import { isIMEComposing } from "@/lib/ime";
import { cn } from "@/lib/utils";

import { ChatFolderRow, type FolderMoveTarget } from "./chat-folder-row";
import { MoveToProjectMenu, NewProjectDialog } from "./move-to-project-menu";
import {
  useSidebarSchedules,
  useSidebarThreadStatus,
} from "./sidebar-schedule-status";
import {
  useRegisterSelectionOrder,
  useSidebarSelection,
  useSidebarSelectionActive,
  useThreadSelectionStatus,
} from "./sidebar-selection";
import {
  SidebarSelectionToolbar,
  type SelectionFolderTarget,
} from "./sidebar-selection-toolbar";
import {
  ThreadOriginIcon,
  ThreadUnreadDot,
  unreadLabelOfThread,
} from "./thread-channel-source";
import { useThreadDeleteDialog } from "./thread-delete-dialog";
import { VirtualThreadList } from "./thread-list-virtualizer";
import { ThreadShareDialog } from "./thread-share-dialog";
import { useThreadArchiveAction } from "./use-thread-archive-action";

/** Stable empty list, so a lookup miss never remounts the virtualizer. */
const EMPTY_ROW_LIST: SidebarRowList = {
  rowsById: new Map(),
  threads: [],
};

/** A parent row's disclosure for the sub-conversations listed under it. */
export type ThreadSubConversations = {
  /** Every row inside the group, nested groups included. */
  count: number;
  expanded: boolean;
  /** Some row inside the group is unread (shown while it is collapsed). */
  hasUnread: boolean;
  onToggle: () => void;
};

/**
 * State for the create/rename folder dialog; `null` while it is closed.
 *
 * A create carries the conversation it was opened for, when it was opened from
 * a chat's **Move to folder ▸ New folder**: that entry reads as one action, so
 * the chat has to land in the folder the user just named. Opened from the
 * **New folder** button in the group header there is no chat to file, and
 * `threadId` is absent.
 *
 * It also carries the folder it is being created *inside* — set by a folder
 * row's **New subfolder**, absent for a top-level folder — for the same reason:
 * naming a subfolder and getting a sibling would be the same silent
 * half-failure.
 *
 * Opened from the selection toolbar's **New folder from selection…** it
 * carries every selected chat instead (`threadIds`), and all of them are filed
 * into the new folder in one bulk move.
 */
type FolderDialogState =
  | {
      mode: "create";
      threadId?: string;
      threadIds?: readonly string[];
      parentId?: string;
    }
  | { mode: "rename"; folder: ChatFolder };

/** Where `RecentChatList` sits among the selectable sections (after projects). */
const RECENT_LIST_SELECTION_RANK = [1] as const;

/**
 * A single thread row: link + hover action menu (pin, rename, share, export,
 * archive, move to project, delete) + its own rename dialog.
 *
 * One component for every place a chat row appears — the fork's folder-aware
 * root list and `ProjectsSection`'s per-project groups — because two copies of
 * this menu drift silently: a row that is missing one entry still renders, so
 * nothing fails, the action is simply unreachable from that one list.
 *
 * The folder affordances (FORK.md §32) ride in as an optional `folderMenu`
 * node rather than being rebuilt here: a project group has no folder drop
 * targets, so it passes nothing and the submenu does not render.
 *
 * Multi-select rides in the same way, from `SidebarSelectionProvider` rather
 * than a prop: while selecting, the row shows a checkbox as a **sibling** of
 * the link inside the `<li>` — never wrapping it, which would break the
 * `a[data-sidebar="menu-button"]` selectors and the link's-parent locator the
 * e2e suites use — and a click on the link toggles the row instead of
 * navigating. Without a provider nothing here changes.
 */
export function ThreadSidebarItem({
  thread,
  isActive,
  branchEntry,
  recentThreadId,
  folderMenu,
  nestDepth = 0,
  extensionParent,
  subConversations,
  inheritedProjectId = null,
}: {
  thread: AgentThread;
  isActive: boolean;
  branchEntry?: ThreadBranchEntry | undefined;
  recentThreadId?: string | undefined;
  /** The fork's **Move to folder ▸** submenu, when this list has folders. */
  folderMenu?: ReactNode;
  /** How deep inside sub-conversation groups the row sits (0: top level). */
  nestDepth?: number | undefined;
  /** The conversation an extension created this one for, when nested under it. */
  extensionParent?: AgentThread | undefined;
  /** Set on a conversation that lists sub-conversations under it. */
  subConversations?: ThreadSubConversations | undefined;
  /**
   * The project a sub-conversation renders in because its conversation is
   * there (FORK.md §59); `null` for a row that places itself.
   */
  inheritedProjectId?: string | null | undefined;
}) {
  const { t } = useI18n();
  const { user } = useAuth();
  const canDeleteThreads = hasPermission(user, PERMISSIONS.THREADS_DELETE);
  const requestDelete = useThreadDeleteDialog();
  const { mutate: renameThread } = useRenameThread();
  const { mutate: updatePinnedThread } = usePinThread();
  // The move mutation is owned here (not inside `MoveToProjectMenu`) because
  // selecting a project closes the dropdown and unmounts the menu — a
  // per-mutate `onError` registered there would be dropped before a failed
  // request settles, failing silently. This row persists, so a hook-level
  // `onError` always fires. Same ownership-hoisting precedent as the
  // `NewProjectDialog` below.
  const { mutate: moveThreadToProject } = useMoveThreadToProject({
    onError: (error) => {
      toast.error(
        error instanceof Error && error.message
          ? error.message
          : t.projects.moveFailed,
      );
    },
  });

  const handleMoveProject = useCallback(
    (projectId: string | null) => {
      moveThreadToProject({ threadId: thread.thread_id, projectId });
    },
    [moveThreadToProject, thread.thread_id],
  );
  const archiveAction = useThreadArchiveAction();
  const selectionApi = useSidebarSelection();
  const selectionStatus = useThreadSelectionStatus(thread.thread_id);
  const selecting = selectionStatus !== "off";
  const selected = selectionStatus === "selected";
  // Shift+Space on the checkbox: the click a key press synthesizes does not
  // reliably carry the modifier, so remember it from the key itself.
  const keyboardRangeRef = useRef(false);

  const [renameDialogOpen, setRenameDialogOpen] = useState(false);
  const [renameValue, setRenameValue] = useState("");
  const [newProjectDialogOpen, setNewProjectDialogOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const handleRenameSubmit = useCallback(() => {
    if (renameValue.trim()) {
      renameThread(
        { threadId: thread.thread_id, title: renameValue.trim() },
        {
          onSuccess: () => {
            setRenameDialogOpen(false);
            setRenameValue("");
          },
          onError: (error) => {
            toast.error(
              error instanceof Error && error.message
                ? error.message
                : t.common.renameFailed,
            );
          },
        },
      );
    }
  }, [renameThread, thread.thread_id, renameValue, t.common.renameFailed]);

  const handleTogglePin = useCallback(() => {
    updatePinnedThread(
      {
        threadId: thread.thread_id,
        pinned: !isThreadPinned(thread),
      },
      {
        onError: (err) => {
          toast.error(
            err instanceof Error ? err.message : t.chats.pinChatFailed,
          );
        },
      },
    );
  }, [t.chats.pinChatFailed, thread, updatePinnedThread]);

  const handleExport = useCallback(
    async (format: ThreadExportFormat) => {
      setExporting(true);
      try {
        const messages = isStaticWebsiteOnly()
          ? ((
              await getAPIClient().threads.getState<AgentThreadState>(
                thread.thread_id,
              )
            ).values?.messages ?? [])
          : await fetchThreadExportMessages(thread.thread_id);
        if (messages.length === 0) {
          toast.error(t.conversation.noMessages);
          return;
        }
        exportThread(thread, messages, format);
        toast.success(t.common.exportSuccess);
      } catch (error) {
        console.error(error);
        toast.error(t.common.exportFailed);
      } finally {
        setExporting(false);
      }
    },
    [t, thread],
  );

  const channelSource = channelSourceOfThread(thread, t);
  const origin = threadOriginOf(thread);
  const pinned = isThreadPinned(thread);
  const parentTitle = branchEntry?.parentThread
    ? titleOfThread(branchEntry.parentThread, t.pages.untitled)
    : null;
  const title = titleOfThread(thread, t.pages.untitled);
  // A nested row names what it hangs from: the conversation it branched from,
  // or the one an extension created it for. The sidebar has no tree roles, so
  // the indent alone would say nothing to a screen reader.
  const relationLabel = parentTitle
    ? t.chats.branchLabel(title, parentTitle)
    : extensionParent
      ? t.chats.subConversations.label(
          title,
          titleOfThread(extensionParent, t.pages.untitled),
        )
      : undefined;
  const {
    state: current,
    viewed,
    hasNextRunHere,
  } = useSidebarThreadStatus(thread, user?.id);
  // The open thread is being read, so it never shows the dot (the chat page
  // clears its server-side unread state).
  const unread = thread.unread === true && !isActive;
  const restoreClock = viewed && hasNextRunHere && !unread;
  const status = restoreClock
    ? "scheduled"
    : current === "stopped" || current === "paused" || viewed
      ? null
      : current;
  const statusLabel = sidebarStatusLabel(status, t);
  const baseLabel = unread
    ? unreadLabelOfThread(relationLabel ?? title, t, origin)
    : relationLabel;
  const rowLabel =
    baseLabel && statusLabel ? `${baseLabel} · ${statusLabel}` : baseLabel;
  const indicator =
    status &&
    statusLabel &&
    (restoreClock || status !== "scheduled" || origin?.kind !== "schedule") ? (
      <ThreadRunStatusIndicator status={status} label={statusLabel} />
    ) : unread ? (
      <ThreadUnreadDot />
    ) : null;
  // A collapsed group with an unread row marks its parent, the way the row
  // itself would be marked: the activity is otherwise out of sight.
  const groupUnread =
    subConversations !== undefined &&
    !subConversations.expanded &&
    subConversations.hasUnread &&
    !unread;
  const toggleLabel = subConversations
    ? (() => {
        const label = subConversations.expanded
          ? t.chats.subConversations.hide(subConversations.count, title)
          : t.chats.subConversations.show(subConversations.count, title);
        return groupUnread ? t.chats.subConversations.withUnread(label) : label;
      })()
    : undefined;
  const nested = nestDepth > 0;

  return (
    <SidebarMenuItem
      className={cn(
        "group/side-menu-item",
        // Indented with a rule on the left like a folder's children. Each row
        // is its own (virtual) item, so the rule is drawn per row and runs up
        // through the gap above it to read as one line.
        nested &&
          "before:border-sidebar-border pl-1 before:pointer-events-none before:absolute before:-top-1 before:bottom-0 before:left-0 before:border-l",
      )}
      data-nest-depth={nested ? nestDepth : undefined}
      data-selected={selected ? "true" : undefined}
      style={
        nested ? { marginLeft: `${Math.min(nestDepth, 2) * 12}px` } : undefined
      }
    >
      {selecting && (
        <input
          aria-label={t.chats.selection.selectChat(title)}
          checked={selected}
          className={cn(
            "accent-primary absolute top-2 z-10 size-4 cursor-pointer",
            subConversations ? "left-7" : "left-2",
          )}
          data-testid="thread-select-checkbox"
          type="checkbox"
          onChange={(event) => {
            const range =
              keyboardRangeRef.current ||
              ("shiftKey" in event.nativeEvent &&
                event.nativeEvent.shiftKey === true);
            keyboardRangeRef.current = false;
            selectionApi?.store.toggle(thread.thread_id, { range });
          }}
          onKeyDown={(event) => {
            keyboardRangeRef.current = event.key === " " && event.shiftKey;
          }}
        />
      )}
      {/* The group's disclosure, folder-style. A sibling of the link like the
          checkbox, never its parent: the link keeps its drag payload and the
          locators that climb from it, and a click here never navigates. */}
      {subConversations && (
        <button
          aria-expanded={subConversations.expanded}
          aria-label={toggleLabel}
          className="text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground ring-sidebar-ring absolute top-1 left-1 z-10 flex size-6 items-center justify-center rounded-md outline-hidden transition-colors focus-visible:ring-2"
          data-testid="thread-children-toggle"
          onClick={subConversations.onToggle}
          title={toggleLabel}
          type="button"
        >
          <ChevronRight
            aria-hidden="true"
            className={cn(
              "size-3.5 shrink-0 transition-transform",
              subConversations.expanded && "rotate-90",
            )}
          />
        </button>
      )}
      <SidebarMenuButton
        isActive={isActive}
        asChild
        className={cn(
          subConversations
            ? selecting
              ? "pl-12"
              : "pl-7"
            : selecting && "pl-7",
          selected && "bg-sidebar-accent/60",
        )}
      >
        <Link
          aria-label={rowLabel}
          className="text-muted-foreground min-w-0 whitespace-nowrap md:pr-2! md:group-focus-within/side-menu-item:pr-8! md:group-hover/side-menu-item:pr-8! md:group-has-[[data-state=open]]/side-menu-item:pr-8!"
          data-unread={unread ? "true" : undefined}
          data-branch-depth={
            branchEntry && branchEntry.depth > 0 ? branchEntry.depth : undefined
          }
          data-branch-parent-id={branchEntry?.parentThread?.thread_id}
          data-extension-parent-id={extensionParent?.thread_id}
          // The mobile drawer closes on any link click in its capture phase,
          // before this row could cancel it; this marker tells it a selecting
          // row's click is a toggle, not a navigation.
          {...{ [THREAD_SELECTING_ATTRIBUTE]: selecting ? "true" : undefined }}
          href={pathOfThread(thread)}
          // Always draggable: the same payload files the chat into a sidebar
          // folder and pins it as a folder's expanded area, so one drag serves
          // every drop target (FORK.md §32).
          draggable
          onDragStart={(event) => {
            event.dataTransfer.setData(CHAT_DND_THREAD_MIME, thread.thread_id);
            event.dataTransfer.setData("text/plain", title);
            event.dataTransfer.effectAllowed = "copyMove";
          }}
          onClick={
            selecting
              ? (event) => {
                  // A click toggles while selecting; Shift extends a range.
                  // Next's Link leaves modified clicks to the browser (new
                  // tab, new window), so every variant is cancelled here.
                  event.preventDefault();
                  selectionApi?.store.toggle(thread.thread_id, {
                    range: event.shiftKey,
                  });
                }
              : undefined
          }
          title={relationLabel}
        >
          {branchEntry && branchEntry.depth > 0 && (
            <span
              aria-hidden="true"
              className="text-muted-foreground/70 shrink-0 font-mono text-[10px] leading-none"
              data-testid="thread-branch-stem"
              style={{
                marginLeft: `${Math.min(branchEntry.depth - 1, 1) * 8}px`,
              }}
            >
              {branchEntry.isLastSibling ? "└─" : "├─"}
            </span>
          )}
          <ThreadOriginIcon origin={origin} />
          {pinned && (
            <Pin
              aria-hidden="true"
              className="text-muted-foreground size-3.5 shrink-0"
            />
          )}
          <span className="min-w-0 truncate">{title}</span>
          {subConversations && (
            <span
              aria-hidden="true"
              className="text-muted-foreground/70 shrink-0 text-[10px] tabular-nums"
              data-testid="thread-children-count"
            >
              {subConversations.count}
            </span>
          )}
          {(channelSource !== null || indicator !== null || groupUnread) && (
            <span className="ml-auto inline-flex shrink-0 items-center gap-1.5">
              {channelSource && (
                <span
                  className="bg-muted text-muted-foreground inline-flex h-5 max-w-14 shrink-0 items-center rounded-md px-1.5 text-[10px] font-medium"
                  title={t.threads.origin.fromProvider(channelSource.label)}
                >
                  <span className="truncate">{channelSource.label}</span>
                </span>
              )}
              {indicator}
              {/* Announced on the disclosure button, not here: the row itself
                  is read, only something inside its group is not. */}
              {groupUnread && (
                <span
                  aria-hidden="true"
                  className="bg-primary size-1.5 shrink-0 rounded-full"
                  data-testid="thread-children-unread-dot"
                />
              )}
            </span>
          )}
        </Link>
      </SidebarMenuButton>
      {env.NEXT_PUBLIC_STATIC_WEBSITE_ONLY !== "true" && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuAction
              showOnHover
              className="bg-background/50 hover:bg-background after:left-0!"
            >
              <MoreHorizontal />
              <span className="sr-only">{t.common.more}</span>
            </SidebarMenuAction>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-48 rounded-lg"
            side={"right"}
            align={"start"}
          >
            <ConversationExtensionActions
              context={{ thread }}
              placement="menu"
            />
            {/* The conversation's own folder (workspace, uploads, outputs):
                the chat page opens its side panel on the Files tab and drops
                the parameter. A second way in besides the header icon, which
                is the first control a narrow header clips. */}
            <DropdownMenuItem asChild>
              <Link
                data-testid="thread-show-files"
                href={`${pathOfThread(thread)}?panel=files`}
              >
                <FolderTree className="text-muted-foreground" />
                <span>{t.threadFiles.showFiles}</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={handleTogglePin}>
              {pinned ? (
                <PinOff className="text-muted-foreground" />
              ) : (
                <Pin className="text-muted-foreground" />
              )}
              <span>{pinned ? t.chats.unpinChat : t.chats.pinChat}</span>
            </DropdownMenuItem>
            {/* Keyboard-reachable equivalent of the drag: drag-and-drop is the
                fast path, not the only path. */}
            {folderMenu}
            <DropdownMenuItem
              onSelect={() => {
                setRenameValue(titleOfThread(thread, t.pages.untitled));
                setRenameDialogOpen(true);
              }}
            >
              <Pencil className="text-muted-foreground" />
              <span>{t.common.rename}</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={
                isStaticWebsiteOnly() ||
                !hasPermission(user, PERMISSIONS.THREADS_WRITE) ||
                !hasPermission(user, PERMISSIONS.RUNS_READ)
              }
              onSelect={() => setShareOpen(true)}
            >
              <Share2 className="text-muted-foreground" />
              <span>{t.common.share}</span>
            </DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger disabled={exporting}>
                <Download className="text-muted-foreground" />
                <span>{t.common.export}</span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuItem
                  onSelect={() => void handleExport("markdown")}
                >
                  <FileText className="text-muted-foreground" />
                  <span>{t.common.exportAsMarkdown}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void handleExport("json")}>
                  <FileJson className="text-muted-foreground" />
                  <span>{t.common.exportAsJSON}</span>
                </DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuItem
              disabled={archiveAction.isPending}
              onSelect={() => archiveAction.setArchived(thread.thread_id, true)}
            >
              <Archive className="text-muted-foreground" />
              <span>{t.chats.archiveChat}</span>
            </DropdownMenuItem>
            <MoveToProjectMenu
              thread={thread}
              inheritedProjectId={inheritedProjectId}
              onNewProject={() => setNewProjectDialogOpen(true)}
              onMoveProject={handleMoveProject}
            />
            {/* The keyboard way into multi-select: the header's Select button
                starts with nothing ticked, this starts with this row. */}
            {selectionApi && (
              <DropdownMenuItem
                data-testid="thread-select-menu-item"
                onSelect={() => {
                  if (selecting) {
                    selectionApi.store.toggle(thread.thread_id);
                  } else {
                    selectionApi.store.enter(thread.thread_id);
                  }
                }}
              >
                <CheckSquare className="text-muted-foreground" />
                <span>
                  {selected
                    ? t.chats.selection.deselect
                    : t.chats.selection.select}
                </span>
              </DropdownMenuItem>
            )}
            {canDeleteThreads && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => requestDelete({ thread, recentThreadId })}
                >
                  <Trash2 className="text-muted-foreground" />
                  <span>{t.common.delete}</span>
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      <ThreadShareDialog
        threadId={thread.thread_id}
        open={shareOpen}
        onOpenChange={setShareOpen}
      />
      {/* Rename Dialog */}
      <Dialog open={renameDialogOpen} onOpenChange={setRenameDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>{t.common.rename}</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <Input
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              placeholder={t.common.rename}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !isIMEComposing(e)) {
                  e.preventDefault();
                  handleRenameSubmit();
                }
              }}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRenameDialogOpen(false)}
            >
              {t.common.cancel}
            </Button>
            <Button onClick={handleRenameSubmit}>{t.common.save}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* New Project Dialog (mounted outside the DropdownMenu so it survives
          the menu closing when "New project…" is selected) */}
      <NewProjectDialog
        thread={thread}
        open={newProjectDialogOpen}
        onOpenChange={setNewProjectDialogOpen}
      />
    </SidebarMenuItem>
  );
}

const runSpinner = (
  <svg
    aria-hidden="true"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    className="text-muted-foreground size-3 motion-safe:animate-spin"
  >
    <circle cx="8" cy="8" r="6.5" strokeOpacity=".28" />
    <path d="M8 1.5a6.5 6.5 0 0 1 6.5 6.5" strokeLinecap="round" />
  </svg>
);

const scheduleClock = (
  <Clock3
    aria-hidden="true"
    strokeWidth={1.75}
    className="text-muted-foreground size-[13px]"
  />
);

const runStatusIcons = {
  queued: runSpinner,
  running: runSpinner,
  scheduled: scheduleClock,
  waiting: (
    <MessageCircleQuestionMark
      aria-hidden="true"
      className="text-run-attention size-3.5"
    />
  ),
};

type VisibleSidebarStatus = Exclude<SidebarStatus, "stopped" | "paused">;

function sidebarStatusLabel(
  status: VisibleSidebarStatus | null | undefined,
  t: Translations,
) {
  if (status === "unmet") return t.scheduledTasks.runStatus.unmet;
  if (status === "unchecked") return t.scheduledTasks.goal.unchecked;
  return status && Object.hasOwn(t.chats.runStatus, status)
    ? t.chats.runStatus[status]
    : undefined;
}

const runResultColors = {
  completed: "bg-run-completed",
  failed: "bg-destructive",
  unmet: "bg-run-attention",
  unchecked: "bg-run-attention",
} as const;

function ThreadRunStatusIndicator({
  status,
  label,
}: {
  status: VisibleSidebarStatus;
  label: string;
}) {
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className="inline-grid size-4 shrink-0 place-items-center"
    >
      {isSidebarResult(status) ? (
        <span
          aria-hidden="true"
          className={cn("size-2 rounded-full", runResultColors[status])}
        />
      ) : (
        runStatusIcons[status]
      )}
    </span>
  );
}

export function RecentChatList() {
  const { enabled: watchExecution } = useSidebarSchedules();
  const { t } = useI18n();
  const pathname = usePathname();
  const { thread_id: threadIdFromPath } = useParams<{
    thread_id: string;
    agent_name?: string;
  }>();
  // The loaded pages plus the parents of loaded sub-conversations, the open
  // conversation past the cap, and the nesting — shared with the project
  // groups so both lists place every conversation the same way.
  const {
    data: infiniteThreads,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    model: threadListModel,
    byId: threadsById,
    displayedThreads,
    nesting,
    recentThreadId,
    // This list is mounted whenever the sidebar is open, so it alone keeps the
    // shared query fresh while a listed run works; the project groups read it.
  } = useSidebarThreadList(threadIdFromPath, { watchExecution });
  const { expanded: expandedParents, toggle: toggleParentExpanded } =
    useExpandedParents();

  const [localSettings] = useLocalSettings();
  // Static-demo mode never renders project groups (`ProjectsSection` is hidden
  // and project queries stay off), so a persisted "grouped" preference must
  // behave as flat — otherwise assigned threads would vanish from this list.
  const projectGrouped =
    localSettings.projectsDisplayMode === "grouped" && !isStaticWebsiteOnly();
  // Project discovery doubles as the exclusion oracle for grouped mode: an
  // assigned thread may leave this list ONLY when its project group can
  // actually render in `ProjectsSection`. Any query error (or not-yet-loaded
  // data) yields `null` → exclude nothing (fail-visible), and a thread whose
  // project id is unknown to both lists stays here too. TanStack dedupes these
  // shared queries with `GroupedProjectList`.
  const activeProjectsQuery = useProjects("active", {
    enabled: projectGrouped,
  });
  const archivedProjectsQuery = useProjects("archived", {
    enabled: projectGrouped,
  });
  const knownProjectIds = useMemo(() => {
    const activeProjects = activeProjectsQuery.data;
    const archivedProjects = archivedProjectsQuery.data;
    if (
      activeProjectsQuery.isError ||
      archivedProjectsQuery.isError ||
      !activeProjects ||
      !archivedProjects
    ) {
      return null;
    }
    return new Set(
      [...activeProjects, ...archivedProjects].map((project) => project.id),
    );
  }, [
    activeProjectsQuery.data,
    activeProjectsQuery.isError,
    archivedProjectsQuery.data,
    archivedProjectsQuery.isError,
  ]);
  // In grouped mode, project-assigned threads render under their project header
  // in `ProjectsSection`; this list keeps only unassigned threads — plus any
  // assigned thread whose project cannot render a group (unknown id, or project
  // discovery failed/loading), so no chat silently vanishes. The folder
  // partition below runs on what survives: a chat filed in a folder *and*
  // assigned to a project belongs to the project group, and the folder tree
  // here would otherwise show it a second time. A sub-conversation goes where
  // its parent goes unless it has a project of its own.
  const visibleThreads = useMemo(
    () =>
      projectGrouped && knownProjectIds
        ? displayedThreads.filter((thread) => {
            const projectId = effectiveProjectIdOf(thread, nesting);
            return projectId === null || !knownProjectIds.has(projectId);
          })
        : displayedThreads,
    [projectGrouped, displayedThreads, knownProjectIds, nesting],
  );

  const {
    folders,
    foldersLoaded,
    expandedFolderIds,
    createFolder,
    renameFolder: renameChatFolder,
    removeFolder,
    moveFolder,
    toggleFolderExpanded,
    expandFolder,
  } = useChatFolders();

  // Partition first, then flatten each partition's branches and groups. A
  // chat inside a folder is deliberately absent from the root list, and a chat
  // pointing at a folder that no longer exists falls back to the root list
  // rather than disappearing (see `groupThreadsByFolder`). A sub-conversation
  // files under its parent's folder unless it is filed somewhere itself.
  const grouped = useMemo(
    () =>
      groupThreadsByFolder(visibleThreads, folders, (thread) =>
        effectiveFolderIdOf(thread, nesting),
      ),
    [visibleThreads, folders, nesting],
  );
  const rootList = useMemo(
    () => flattenSidebarRows(grouped.ungrouped, nesting, expandedParents),
    [expandedParents, grouped.ungrouped, nesting],
  );
  const folderTree = grouped.tree;
  // Every folder in the tree, parents first — for the flat things a tree still
  // needs: the "Move to folder" menus, and knowing whether any folder exists.
  const flatFolderNodes = useMemo(
    () => flattenFolderTree(folderTree),
    [folderTree],
  );
  // Branches are flattened per folder, *after* the partition — a branch whose
  // parent sits in a different folder renders top-level in its own folder. A
  // subfolder's chats are its own, never rolled into the parent's list. Each
  // list holds the visible rows only: a collapsed group's rows are left out.
  const folderRowLists = useMemo(
    () =>
      new Map(
        flatFolderNodes.map((node) => [
          node.folder.id,
          flattenSidebarRows(node.threads, nesting, expandedParents),
        ]),
      ),
    [expandedParents, flatFolderNodes, nesting],
  );
  const folderDepths = useMemo(() => {
    const depths = new Map<string, number>();
    const walk = (nodes: readonly ChatFolderNode[], depth: number) => {
      for (const node of nodes) {
        depths.set(node.folder.id, depth);
        walk(node.children, depth + 1);
      }
    };
    walk(folderTree, 1);
    return depths;
  }, [folderTree]);
  // The rows exactly as rendered below — folders depth-first, an open folder's
  // subfolders before its own chats, then the root list — so a shift-click
  // range is drawn over what the user sees. The DOM cannot answer this: past
  // 60 rows most of them are not mounted. A collapsed group's rows are not in
  // the lists, so they stay out of a range like a collapsed folder's.
  const selectionOrder = useMemo(
    () =>
      recentListSelectionOrder({
        tree: folderTree,
        expandedFolderIds,
        folderThreadIds: new Map(
          [...folderRowLists].map(([folderId, list]) => [
            folderId,
            list.threads.map((thread) => thread.thread_id),
          ]),
        ),
        rootThreadIds: rootList.threads.map((thread) => thread.thread_id),
      }),
    [expandedFolderIds, folderRowLists, folderTree, rootList.threads],
  );
  useRegisterSelectionOrder(
    "recent-chat-list",
    RECENT_LIST_SELECTION_RANK,
    selectionOrder,
  );
  const selectionApi = useSidebarSelection();
  // Only the mode, not the ticks: a tick re-renders its own row (and the
  // toolbar), never this whole list.
  const selectionActive = useSidebarSelectionActive();
  // A ticked chat that left the loaded list — deleted, archived or moved away
  // from another tab — must not stay in a count the user is about to act on.
  // Skipped while the list has no data (a reset after archiving): an empty
  // list then means "loading", not "everything is gone".
  useEffect(() => {
    if (!selectionApi || !infiniteThreads) {
      return;
    }
    selectionApi.store.prune((threadId) => threadsById.has(threadId));
  }, [infiniteThreads, selectionApi, threadsById]);

  // Every folder row's **Move folder to ▸** list, built once for the whole tree
  // rather than once per rendered row. `canMoveFolderUnder` walks the list to
  // answer each pair, so asking it inside each row's render is cubic in the
  // folder count — at the 50-folder ceiling that is milliseconds of work on
  // every sidebar re-render, and the sidebar re-renders while a chat streams.
  const moveTargetsByFolder = useMemo(() => {
    const targets = new Map<string, FolderMoveTarget[]>();
    for (const node of flatFolderNodes) {
      targets.set(
        node.folder.id,
        flatFolderNodes
          .filter((candidate) => candidate.folder.id !== node.folder.id)
          .map((candidate) => ({
            folder: candidate.folder,
            depth: folderDepths.get(candidate.folder.id) ?? 1,
            disabled: !canMoveFolderUnder(
              folders,
              node.folder.id,
              candidate.folder.id,
            ),
          })),
      );
    }
    return targets;
  }, [flatFolderNodes, folderDepths, folders]);
  const selectionFolderTargets = useMemo<SelectionFolderTarget[]>(
    () =>
      flatFolderNodes.map(({ folder }) => ({
        folder,
        depth: folderDepths.get(folder.id) ?? 1,
      })),
    [flatFolderNodes, folderDepths],
  );

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const element = sentinelRef.current;
    if (!element || !hasNextPage || !threadListModel.canLoadMore) {
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting && hasNextPage && !isFetchingNextPage) {
          void fetchNextPage();
        }
      },
      { rootMargin: "120px 0px 120px 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    threadListModel.canLoadMore,
  ]);

  const { mutate: moveThreadToFolder } = useMoveThreadToFolder();

  // Create/rename folder dialog state
  const [folderDialog, setFolderDialog] = useState<FolderDialogState | null>(
    null,
  );
  const [folderNameValue, setFolderNameValue] = useState("");
  const [isRootDropTarget, setIsRootDropTarget] = useState(false);

  const handleMoveToFolder = useCallback(
    (threadId: string, folderId: string | null) => {
      const current = threadsById.get(threadId);
      // Where the row renders, not its own key: a sub-conversation shown in
      // its conversation's folder is already there.
      if (current && effectiveFolderIdOf(current, nesting) === folderId) {
        return;
      }
      if (folderId === null && nesting.parentOf.has(threadId)) {
        // With no folder of its own a sub-conversation follows its
        // conversation, so the root list cannot hold it while the
        // conversation is filed. Say so rather than accept a drop that
        // changes nothing.
        toast.info(t.chats.subConversations.keptInFolder(1), {
          description: t.chats.subConversations.keptInFolderHint,
        });
        return;
      }
      if (folderId) {
        // The drop had a target the user could see; keep it visible so the
        // conversation does not appear to vanish into a collapsed folder.
        expandFolder(folderId);
      }
      moveThreadToFolder(
        { threadId, folderId },
        {
          onError: (err) => {
            toast.error(
              err instanceof Error && err.message
                ? err.message
                : t.chats.folders.moveFailed,
            );
          },
        },
      );
    },
    [
      expandFolder,
      moveThreadToFolder,
      nesting,
      t.chats.folders.moveFailed,
      t.chats.subConversations,
      threadsById,
    ],
  );

  const { mutateAsync: moveThreadsToFolder, isPending: isMovingThreads } =
    useMoveThreadsToFolder();

  /**
   * File the selected chats into `folder` (or back to the root list). Chats
   * already there are skipped rather than re-written; whatever fails stays
   * ticked so the user can see what is left and try again. Only the chats
   * this move handled are unticked: the checkboxes stay live while it runs,
   * and a tick made meanwhile belongs to the next action.
   */
  const handleMoveSelection = useCallback(
    async (threadIds: readonly string[], folder: ChatFolder | null) => {
      const folderId = folder?.id ?? null;
      // Sub-conversations that follow a filed conversation cannot go to the
      // root list (see `handleMoveToFolder`); they are reported, not skipped
      // without a word.
      let keptInFolder = 0;
      const toMove = threadIds.filter((threadId) => {
        const current = threadsById.get(threadId);
        if (!current) {
          return true;
        }
        if (effectiveFolderIdOf(current, nesting) === folderId) {
          return false;
        }
        if (folderId === null && nesting.parentOf.has(threadId)) {
          keptInFolder += 1;
          return false;
        }
        return true;
      });
      if (folderId) {
        expandFolder(folderId);
      }
      if (keptInFolder > 0) {
        toast.info(t.chats.subConversations.keptInFolder(keptInFolder), {
          description: t.chats.subConversations.keptInFolderHint,
        });
      }
      if (toMove.length === 0) {
        selectionApi?.store.remove(threadIds);
        return;
      }
      let failedIds: Set<string>;
      try {
        const result = await moveThreadsToFolder({
          threadIds: toMove,
          folderId,
        });
        failedIds = new Set(result.failed.map((failure) => failure.threadId));
        const moved = result.succeeded.length;
        if (moved > 0) {
          // Grouped by project, a project's chat keeps rendering in its project
          // group whatever folder it is filed in, so the move looks like it did
          // nothing there. Say so instead of leaving the user to guess.
          const stayInProjects =
            folderId && projectGrouped && knownProjectIds
              ? result.succeeded.filter((threadId) => {
                  const current = threadsById.get(threadId);
                  const projectId = current
                    ? effectiveProjectIdOf(current, nesting)
                    : null;
                  return projectId !== null && knownProjectIds.has(projectId);
                }).length
              : 0;
          toast.success(
            folder
              ? t.chats.selection.moved(moved, folder.name)
              : t.chats.selection.movedToRoot(moved),
            stayInProjects > 0
              ? {
                  description:
                    t.chats.selection.movedProjectChatsHint(stayInProjects),
                }
              : undefined,
          );
        }
        if (failedIds.size > 0) {
          toast.error(t.chats.selection.moveFailed(failedIds.size));
        }
      } catch (error) {
        console.error("Failed to move chats:", error);
        toast.error(t.chats.folders.moveFailed);
        return;
      }
      selectionApi?.store.remove(
        threadIds.filter((threadId) => !failedIds.has(threadId)),
      );
    },
    [
      expandFolder,
      knownProjectIds,
      moveThreadsToFolder,
      nesting,
      projectGrouped,
      selectionApi,
      t,
      threadsById,
    ],
  );

  const handleFolderDialogSubmit = useCallback(() => {
    const name = folderNameValue.trim();
    if (!folderDialog || !name) {
      return;
    }
    if (folderDialog.mode === "create") {
      const { threadId, threadIds } = folderDialog;
      const created = createFolder(
        name,
        folderDialog.parentId ?? null,
        // Only a saved folder takes chats: one filed into a folder that does
        // not exist leaves its old folder and shows at the root.
        (folderId) => {
          if (threadId) {
            handleMoveToFolder(threadId, folderId);
          }
          if (threadIds && threadIds.length > 0) {
            void handleMoveSelection(threadIds, { id: folderId, name });
          }
        },
      );
      if (created === null) {
        // Before the list has loaded, the hook refused and said so itself.
        if (foldersLoaded) {
          toast.error(t.chats.folders.limitReached(MAX_CHAT_FOLDERS));
        }
        return;
      }
    } else {
      renameChatFolder(folderDialog.folder.id, name);
    }
    setFolderDialog(null);
    setFolderNameValue("");
  }, [
    createFolder,
    folderDialog,
    folderNameValue,
    foldersLoaded,
    handleMoveSelection,
    handleMoveToFolder,
    renameChatFolder,
    t.chats.folders,
  ]);

  const handleDeleteFolder = useCallback(
    (folder: ChatFolder) => {
      // Deleting a folder takes its subfolders with it, the way a file manager
      // works — but never the conversations. Clear the pointer on every loaded
      // chat filed anywhere in the subtree so its metadata does not keep naming
      // a folder that is gone; anything not loaded is covered by the grouping
      // fallback, which lists an unknown folder id at the root. Both wait for
      // the save: a folder that could not be deleted keeps its chats.
      removeFolder(folder.id, (removedIds) => {
        const removed = new Set(removedIds);
        const members = displayedThreads.filter((thread) => {
          const folderId = folderIdOfThread(thread);
          return folderId !== null && removed.has(folderId);
        });
        for (const thread of members) {
          moveThreadToFolder({ threadId: thread.thread_id, folderId: null });
        }
        toast.success(t.chats.folders.deleted(folder.name));
      });
    },
    [displayedThreads, moveThreadToFolder, removeFolder, t.chats.folders],
  );

  const handleMoveFolder = useCallback(
    (folderId: string, parentId: string | null) => {
      if (moveFolder(folderId, parentId)) {
        return;
      }
      // The model refused it. The only refusal a user can provoke deliberately
      // is nesting too deep (dropping a folder into its own descendant is
      // already refused by the drop target and disabled in the menu), so say
      // which limit stopped it rather than doing nothing at all.
      if (!canMoveFolderUnder(folders, folderId, parentId)) {
        toast.error(t.chats.folders.depthLimitReached(MAX_FOLDER_DEPTH));
      }
    },
    [folders, moveFolder, t.chats.folders],
  );

  const renderThreadRow = useCallback(
    (thread: AgentThread, rowList: SidebarRowList) => {
      const row = rowList.rowsById.get(thread.thread_id);
      // A sub-conversation that follows its conversation renders in the
      // conversation's folder and project, so the menus check those.
      const effectiveFolder = effectiveFolderIdOf(thread, nesting);
      const follows = nesting.parentOf.has(thread.thread_id);
      const followsFolder = follows && effectiveFolder !== null;
      return (
        <ThreadSidebarItem
          key={thread.thread_id}
          thread={thread}
          isActive={pathOfThread(thread) === pathname}
          branchEntry={row?.branchEntry}
          nestDepth={row?.nestDepth}
          extensionParent={row?.extensionParent}
          subConversations={
            row?.children
              ? {
                  ...row.children,
                  onToggle: () => toggleParentExpanded(thread.thread_id),
                }
              : undefined
          }
          recentThreadId={recentThreadId}
          inheritedProjectId={
            follows ? effectiveProjectIdOf(thread, nesting) : null
          }
          folderMenu={
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <FolderInput className="text-muted-foreground" />
                <span>{t.chats.folders.moveTo}</span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                {/* Parents before children, indented one step per level, so the
                  menu reads as the tree the sidebar is showing rather than a
                  flat list of names that repeat across branches. */}
                {flatFolderNodes.map(({ folder }) => (
                  <DropdownMenuItem
                    key={folder.id}
                    disabled={folder.id === effectiveFolder}
                    onSelect={() =>
                      handleMoveToFolder(thread.thread_id, folder.id)
                    }
                  >
                    <span
                      className="truncate"
                      style={{
                        paddingLeft: `${((folderDepths.get(folder.id) ?? 1) - 1) * 12}px`,
                      }}
                    >
                      {folder.name}
                    </span>
                  </DropdownMenuItem>
                ))}
                {flatFolderNodes.length > 0 && <DropdownMenuSeparator />}
                <DropdownMenuItem
                  disabled={effectiveFolder === null || followsFolder}
                  onSelect={() => handleMoveToFolder(thread.thread_id, null)}
                >
                  <span>{t.chats.folders.none}</span>
                </DropdownMenuItem>
                {followsFolder && (
                  // Why None is greyed on a row shown inside a folder: it has
                  // no folder of its own to clear.
                  <DropdownMenuItem
                    data-testid="thread-follows-folder-hint"
                    disabled
                  >
                    <span className="text-xs">
                      {t.chats.subConversations.followsFolder}
                    </span>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => {
                    setFolderNameValue("");
                    // Opened from this chat's menu, so the chat moves into the
                    // folder as soon as it is named.
                    setFolderDialog({
                      mode: "create",
                      threadId: thread.thread_id,
                    });
                  }}
                >
                  <FolderPlus className="text-muted-foreground" />
                  <span>{t.chats.folders.new}</span>
                </DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          }
        />
      );
    },
    [
      flatFolderNodes,
      folderDepths,
      handleMoveToFolder,
      nesting,
      pathname,
      recentThreadId,
      t,
      toggleParentExpanded,
    ],
  );

  /**
   * One folder and everything under it, recursively.
   *
   * A subfolder is rendered *inside* its parent's expanded child area, above
   * the conversations, so the indentation and the collapse behaviour come out
   * of the same nesting the data has — collapsing a parent hides its whole
   * branch because the branch lives inside the element that stops rendering.
   */
  const renderFolderNode = useCallback(
    (node: ChatFolderNode, depth: number): React.ReactNode => {
      const { folder } = node;
      const isExpanded = expandedFolderIds.has(folder.id);
      // A folder cannot be moved into itself or into its own descendants, and
      // an over-deep target is refused too. Those entries are shown *disabled*
      // rather than hidden: a target that silently disappears reads as a bug, a
      // greyed one reads as a rule.
      const moveTargets = moveTargetsByFolder.get(folder.id) ?? [];
      return (
        <div key={folder.id} className="flex w-full flex-col gap-1">
          <ChatFolderRow
            canNest={canNestUnder(folders, folder.id)}
            count={node.totalThreadCount}
            depth={depth}
            folder={folder}
            isExpanded={isExpanded}
            moveTargets={moveTargets}
            onDelete={() => handleDeleteFolder(folder)}
            onDropFolder={(draggedId) => handleMoveFolder(draggedId, folder.id)}
            onDropThread={(threadId) => handleMoveToFolder(threadId, folder.id)}
            onMoveFolder={(parentId) => handleMoveFolder(folder.id, parentId)}
            onNewSubfolder={() => {
              setFolderNameValue("");
              setFolderDialog({ mode: "create", parentId: folder.id });
            }}
            onRename={() => {
              setFolderNameValue(folder.name);
              setFolderDialog({ mode: "rename", folder });
            }}
            onToggle={() => toggleFolderExpanded(folder.id)}
          />
          {isExpanded && (
            <div
              className="border-sidebar-border ml-3 flex w-[calc(100%-0.75rem)] flex-col gap-1 border-l pl-1"
              data-folder-id={folder.id}
              data-testid="chat-folder-children"
              onDragOver={(event) => {
                if (!event.dataTransfer.types.includes(CHAT_DND_THREAD_MIME)) {
                  return;
                }
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
              }}
              onDrop={(event) => {
                const threadId =
                  event.dataTransfer.getData(CHAT_DND_THREAD_MIME);
                if (!threadId) {
                  return;
                }
                event.preventDefault();
                handleMoveToFolder(threadId, folder.id);
              }}
            >
              {node.children.map((child) => renderFolderNode(child, depth + 1))}
              {node.threads.length === 0 ? (
                // Only when the folder holds nothing at all: a folder with
                // subfolders and no chats of its own is not empty.
                node.children.length === 0 && (
                  <p className="text-muted-foreground/70 px-2 py-1 text-xs">
                    {t.chats.folders.empty}
                  </p>
                )
              ) : (
                <VirtualThreadList
                  estimateSize={36}
                  gap={4}
                  items={folderRowLists.get(folder.id)?.threads ?? []}
                  scrollParentSelector='[data-sidebar="content"]'
                  renderItem={(thread) =>
                    renderThreadRow(
                      thread,
                      folderRowLists.get(folder.id) ?? EMPTY_ROW_LIST,
                    )
                  }
                />
              )}
            </div>
          )}
        </div>
      );
    },
    [
      expandedFolderIds,
      folderRowLists,
      folders,
      handleDeleteFolder,
      handleMoveFolder,
      handleMoveToFolder,
      moveTargetsByFolder,
      renderThreadRow,
      t.chats.folders.empty,
      toggleFolderExpanded,
    ],
  );

  // The root list is how you get *out* of a folder, for a chat and for a folder
  // alike: without a folder target here, a nested folder could only ever be
  // promoted through its own menu.
  const handleRootDragOver = useCallback((event: React.DragEvent) => {
    const types = event.dataTransfer.types;
    if (
      !types.includes(CHAT_DND_THREAD_MIME) &&
      !types.includes(CHAT_FOLDER_DND_MIME)
    ) {
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setIsRootDropTarget(true);
  }, []);

  const handleRootDrop = useCallback(
    (event: React.DragEvent) => {
      const threadId = event.dataTransfer.getData(CHAT_DND_THREAD_MIME);
      const folderId = event.dataTransfer.getData(CHAT_FOLDER_DND_MIME);
      setIsRootDropTarget(false);
      if (threadId) {
        event.preventDefault();
        handleMoveToFolder(threadId, null);
        return;
      }
      if (!folderId) {
        return;
      }
      event.preventDefault();
      handleMoveFolder(folderId, null);
    },
    [handleMoveFolder, handleMoveToFolder],
  );

  // The group renders even with nothing under it. It is the only way into the
  // feature — the **New folder** button lives in this header — and a workspace
  // with no conversations yet is exactly where someone goes looking for it.
  // Returning null here made the control unreachable until a chat existed, and
  // took a just-created empty folder down with it.
  const isStaticWebsite = env.NEXT_PUBLIC_STATIC_WEBSITE_ONLY === "true";
  return (
    <>
      <SidebarGroup>
        <SidebarGroupLabel className="gap-1">
          <span className="truncate" data-testid="recent-chats-label">
            {!isStaticWebsite ? t.sidebar.recentChats : t.sidebar.demoChats}
          </span>
          {/* Beside the words, and it says what it does in words of its own.
              Two earlier passes at this control were still invisible in
              practice: at the sidebar's right edge it read as chrome, and
              moved next to the heading it was a 16px glyph touching a 12px
              muted label — decoration on a title, not an invitation to click.
              An icon is only a shorthand for readers who already know the
              feature exists, and this button *is* how they find out it does,
              so it carries its label and a border that makes it a button on
              sight. `shrink-0` keeps it whole and lets the heading truncate:
              the control is the part that must survive a narrow sidebar. */}
          {!isStaticWebsite && (
            <button
              className="text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground border-sidebar-border ring-sidebar-ring flex h-5 shrink-0 items-center gap-1 rounded-md border px-1.5 text-[11px] font-medium outline-hidden transition-colors focus-visible:ring-2"
              data-testid="chat-folder-create"
              onClick={() => {
                setFolderNameValue("");
                setFolderDialog({ mode: "create" });
              }}
              title={t.chats.folders.new}
              type="button"
            >
              <FolderPlus className="size-3.5 shrink-0" />
              <span>{t.chats.folders.new}</span>
            </button>
          )}
          {/* Labelled for the same reason as New folder: it is how a reader
              finds out multi-select exists at all. */}
          {!isStaticWebsite && selectionApi && (
            <button
              className="text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground border-sidebar-border ring-sidebar-ring data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground flex h-5 shrink-0 items-center gap-1 rounded-md border px-1.5 text-[11px] font-medium outline-hidden transition-colors focus-visible:ring-2"
              data-active={selectionActive}
              data-testid="chat-selection-toggle"
              onClick={() => {
                if (selectionActive) {
                  selectionApi.store.exit();
                } else {
                  selectionApi.store.enter();
                }
              }}
              title={
                selectionActive
                  ? t.chats.selection.done
                  : t.chats.selection.select
              }
              type="button"
            >
              <ListChecks className="size-3.5 shrink-0" />
              <span>
                {selectionActive
                  ? t.chats.selection.done
                  : t.chats.selection.select}
              </span>
            </button>
          )}
        </SidebarGroupLabel>
        <SidebarGroupContent className="group-data-[collapsible=icon]:pointer-events-none group-data-[collapsible=icon]:-mt-8 group-data-[collapsible=icon]:opacity-0">
          {selectionActive && !isStaticWebsite && (
            <SidebarSelectionToolbar
              folderTargets={selectionFolderTargets}
              isMoving={isMovingThreads}
              onMoveToFolder={(threadIds, folder) =>
                void handleMoveSelection(threadIds, folder)
              }
              onNewFolderFromSelection={(threadIds) => {
                setFolderNameValue("");
                setFolderDialog({ mode: "create", threadIds });
              }}
              recentThreadId={recentThreadId}
              threadsById={threadsById}
            />
          )}
          <SidebarMenu>
            {folderTree.length > 0 && (
              <div
                className="flex w-full flex-col gap-1 pb-1"
                data-testid="chat-folder-list"
              >
                {folderTree.map((node) => renderFolderNode(node, 1))}
              </div>
            )}
            {/* Keep pagination at the old list boundary when this switches to virtual rows. */}
            <div
              className={cn(
                "flex w-full flex-col gap-1 rounded-md",
                isRootDropTarget && "bg-sidebar-accent/50",
              )}
              data-testid="chat-root-list"
              onDragOver={handleRootDragOver}
              onDragLeave={() => setIsRootDropTarget(false)}
              onDrop={handleRootDrop}
              style={{ overflowAnchor: "none" }}
            >
              <VirtualThreadList
                estimateSize={36}
                gap={4}
                items={rootList.threads}
                scrollParentSelector='[data-sidebar="content"]'
                renderItem={(thread) => renderThreadRow(thread, rootList)}
              />
              {rootList.threads.length === 0 && folderTree.length > 0 && (
                <p
                  className="text-muted-foreground/70 border-sidebar-border mx-2 my-1 rounded-md border border-dashed px-2 py-3 text-center text-xs"
                  data-testid="chat-root-list-empty-hint"
                >
                  {t.chats.folders.rootDropHint}
                </p>
              )}
              {hasNextPage && threadListModel.canLoadMore && (
                <>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="mx-2 my-1 w-[calc(100%-1rem)] justify-center text-xs"
                    onClick={() => void fetchNextPage()}
                    disabled={isFetchingNextPage}
                    data-testid="recent-chat-list-load-more"
                  >
                    {isFetchingNextPage
                      ? t.chats.loadingMore
                      : t.chats.loadOlderChats}
                  </Button>
                  <div
                    ref={sentinelRef}
                    aria-hidden="true"
                    className="h-px w-full"
                    data-testid="recent-chat-list-sentinel"
                  />
                </>
              )}
            </div>
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>

      {/* Create / rename folder dialog */}
      <Dialog
        open={folderDialog !== null}
        onOpenChange={(open) => {
          if (!open) {
            setFolderDialog(null);
            setFolderNameValue("");
          }
        }}
      >
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>
              {folderDialog?.mode === "rename"
                ? t.chats.folders.rename
                : t.chats.folders.new}
            </DialogTitle>
            {folderDialog?.mode === "create" && folderDialog.threadIds && (
              <DialogDescription>
                {t.chats.selection.newFolderFromSelectionDescription(
                  folderDialog.threadIds.length,
                )}
              </DialogDescription>
            )}
          </DialogHeader>
          <div className="py-4">
            <Input
              autoFocus
              data-testid="chat-folder-name-input"
              value={folderNameValue}
              onChange={(e) => setFolderNameValue(e.target.value)}
              placeholder={t.chats.folders.namePlaceholder}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !isIMEComposing(e)) {
                  e.preventDefault();
                  handleFolderDialogSubmit();
                }
              }}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setFolderDialog(null);
                setFolderNameValue("");
              }}
            >
              {t.common.cancel}
            </Button>
            <Button
              disabled={folderNameValue.trim().length === 0}
              onClick={handleFolderDialogSubmit}
            >
              {t.common.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
