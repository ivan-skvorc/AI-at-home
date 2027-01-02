"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Folder } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { type PromptInputMessage } from "@/components/ai-elements/prompt-input";
import { Button } from "@/components/ui/button";
import { ArtifactTrigger } from "@/components/workspace/artifacts";
import { BrowserTrigger } from "@/components/workspace/browser-view";
import { ContextUsageBadge } from "@/components/workspace/context-usage-badge";
import { ThreadWorkersTrigger } from "@/components/workspace/coordination/session-relations-card";
import { WorkerAuthorizationAlert } from "@/components/workspace/coordination/worker-authorization-alert";
import {
  useWorkerDrafts,
  WorkerComposer,
} from "@/components/workspace/coordination/worker-composer";
import { DeviationMonitorStatus } from "@/components/workspace/deviation-monitor/deviation-monitor-status";
import { useDeviationMonitorNewChatDefault } from "@/components/workspace/deviation-monitor/use-new-chat-default";
import { ExportTrigger } from "@/components/workspace/export-trigger";
import { GoalStatus } from "@/components/workspace/goal-status";
import { HeaderOverflow } from "@/components/workspace/header-overflow";
import {
  InputBox,
  type InputBoxSubmitOptions,
} from "@/components/workspace/input-box";
import { KnowledgeScopeSelector } from "@/components/workspace/knowledge-scope-selector";
import { MESSAGE_LIST_DEFAULT_PADDING_BOTTOM } from "@/components/workspace/messages";
import { ThreadContext } from "@/components/workspace/messages/context";
import { HumanInputCard } from "@/components/workspace/messages/human-input-card";
import { SearchableMessageList as MessageList } from "@/components/workspace/search-message-window";
import { useMarkOpenSidebarResult } from "@/components/workspace/sidebar-schedule-status";
import {
  SidecarProvider,
  SidecarTrigger,
} from "@/components/workspace/sidecar";
import { ThreadArchiveStatus } from "@/components/workspace/thread-archive-status";
import { ThreadAutoRename } from "@/components/workspace/thread-auto-rename";
import { ThreadBackgroundTasks } from "@/components/workspace/thread-background-tasks";
import { ThreadExtensionActions } from "@/components/workspace/thread-extension-actions";
import {
  ThreadFilesDeepLink,
  ThreadFilesTrigger,
} from "@/components/workspace/thread-files";
import { ThreadRunInputs } from "@/components/workspace/thread-run-inputs";
import { ThreadScheduledTasksButton } from "@/components/workspace/thread-scheduled-tasks-button";
import { ThreadSubagentBatches } from "@/components/workspace/thread-subagent-batches";
import { ThreadTitle } from "@/components/workspace/thread-title";
import { TodoList } from "@/components/workspace/todo-list";
import { TokenUsageIndicator } from "@/components/workspace/token-usage-indicator";
import { useActiveGoal } from "@/components/workspace/use-active-goal";
import { Welcome } from "@/components/workspace/welcome";
import { WorkspaceSidebarTrigger } from "@/components/workspace/workspace-sidebar-trigger";
import { GatewayApiError } from "@/core/api/errors";
import { useAuth } from "@/core/auth/AuthProvider";
import { hasPermission, PERMISSIONS } from "@/core/auth/permissions";
import {
  authorizeCoordinationTask,
  cancelCoordinationTask,
  COORDINATION_TASKS_QUERY_KEY,
  getCoordinationTaskByThread,
  invalidateWorkerThreadQueries,
  resumeCoordinationTask,
  submitCoordinationInput,
  useCoordinationTaskByThread,
  useThreadCoordinationTasks,
  useWorkerTaskInputs,
  workerApprovalState,
  workerPauseKey,
  workerReplyState,
} from "@/core/coordination";
import {
  useBrowserControlEnabled,
  useKnowledgeBaseEnabled,
} from "@/core/features";
import { useI18n } from "@/core/i18n/hooks";
import {
  ALL_KNOWLEDGE_SCOPE,
  buildKnowledgeScopeSnapshot,
  KNOWLEDGE_SCOPE_KEY,
  type KnowledgeScopeSelection,
} from "@/core/knowledge";
import {
  buildHumanInputResponseText,
  hasOpenHumanInputRequest,
  type HumanInputRequest,
  type HumanInputResponse,
} from "@/core/messages/human-input";
import { isHiddenFromUIMessage } from "@/core/messages/utils";
import { modelTaskInput } from "@/core/models/control";
import { useModels } from "@/core/models/hooks";
import { useModelControl } from "@/core/models/use-model-control";
import { notificationBody } from "@/core/notification/body";
import { useNotification } from "@/core/notification/hooks";
import { useProject } from "@/core/projects";
import { useThreadScheduledTaskEvents } from "@/core/scheduled-tasks/events";
import { useScheduleToolResultRefresh } from "@/core/scheduled-tasks/hooks";
import {
  useLocalSettings,
  useThreadSettings,
  type LocalSettings,
} from "@/core/settings";
import { getThreadContextOverride } from "@/core/settings/local";
import {
  promoteThreadContext,
  resolveThreadContext,
  selectThreadModel,
} from "@/core/settings/store";
import { createThread } from "@/core/threads/api";
import {
  INFINITE_THREADS_QUERY_KEY_PREFIX,
  useThreadMetadata,
  useThreadRuns,
  useThreadStream,
  useThreadTokenUsage,
} from "@/core/threads/hooks";
import { useMaybeLiveChatSlots } from "@/core/threads/live-chat-slots-context";
import { threadOriginOf } from "@/core/threads/origin";
import { modeUsesSubagents } from "@/core/threads/run-context";
import {
  localSelectionWins,
  runModelSeed,
  type ThreadWorkflow,
} from "@/core/threads/thread-workflow";
import {
  selectContextUsage,
  threadTokenUsageToCostSummary,
  selectContextUsageBreakdown,
  threadTokenUsageToTokenUsage,
} from "@/core/threads/token-usage";
import {
  pathOfThread,
  projectIdOfThread,
  textOfMessage,
} from "@/core/threads/utils";
import { uuid } from "@/core/utils/uuid";
import { env } from "@/env";
import { cn } from "@/lib/utils";

import { ChatBox } from "./chat-box";
import { ChatProviders } from "./chat-providers";
import { useSpecificChatMode } from "./use-chat-mode";
import { useDemocracyLaunch } from "./use-democracy-launch";
import { useEditVersions, usePendingEditSend } from "./use-edit-versions";
import { useImageLaunch } from "./use-image-launch";
import { useMarkOpenThreadRead } from "./use-mark-open-thread-read";
import { useThreadWorkflowMemory } from "./use-thread-workflow-memory";

export type ChatInstanceProps = {
  // Stable identity of the mounted slot. The owner sets this as the React key,
  // so it never changes for the instance's lifetime — including across a
  // new→real promotion, which is what keeps the instance mounted (keep-alive).
  slotKey: string;
  // Controlled by the owner. For a background slot this is that chat's thread id;
  // for the transient/new slot it is the route thread. On promotion the owner
  // updates it (via onThreadStarted) rather than the instance owning it.
  threadId: string;
  isNewThread: boolean;
  isMock: boolean;
  // Whether this is the visible slot. Background instances stay mounted and
  // keep streaming, but must not perform route-affecting side effects (URL
  // rewrites, redirects, composer seeding).
  isActive: boolean;
  onThreadStarted?: (slotKey: string, realThreadId: string) => void;
};

/**
 * A single live chat, extracted from the chat route page so it can be mounted
 * either inline (classic single chat) or several-at-once inside the keep-alive
 * tab viewport. It owns its full provider stack; the owner owns thread-id state.
 */
export function ChatInstance(props: ChatInstanceProps) {
  return (
    <ChatProviders storageScope={props.slotKey}>
      <ChatInstanceContent {...props} />
    </ChatProviders>
  );
}

function ChatInstanceContent({
  slotKey,
  threadId,
  isNewThread,
  isMock,
  isActive,
  onThreadStarted,
}: ChatInstanceProps) {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const canStopStreaming = hasPermission(user, PERMISSIONS.RUNS_CANCEL);
  const router = useRouter();
  const searchParams = useSearchParams();
  const hasWorkerThreadId = threadId.startsWith("coord-worker-");
  const workerDataEnabled =
    !isNewThread && !isMock && hasPermission(user, PERMISSIONS.RUNS_READ);
  const {
    data: workerTask,
    error: workerTaskError,
    refetch: refreshSummary,
    expectInput,
  } = useCoordinationTaskByThread(
    workerDataEnabled && hasWorkerThreadId ? threadId : undefined,
  );
  const {
    data: taskInputs,
    error: taskInputsError,
    refetch: refreshInputs,
  } = useWorkerTaskInputs(workerTask);
  const workerNotFound =
    workerTaskError instanceof GatewayApiError &&
    workerTaskError.status === 404;
  const workerLookupUnresolved =
    hasWorkerThreadId &&
    (!workerDataEnabled ||
      (!workerNotFound && (workerTask === undefined || !!workerTaskError)));
  const isManagedWorkerThread =
    workerTask !== undefined || workerLookupUnresolved;
  const { data: workerTasks } = useThreadCoordinationTasks(
    workerDataEnabled && !isManagedWorkerThread ? threadId : undefined,
  );
  const parentThreadId = workerTask?.task.parent_thread_id;
  const workerStatus = workerTask?.task.status;
  const workerSettled =
    workerStatus === "succeeded" || workerStatus === "failed";
  const workerAuthorizationRequired =
    workerTask?.authorization_required === true;
  const canRenewWorkerAuthorization = hasPermission(
    user,
    PERMISSIONS.RUNS_CREATE,
  );
  const canCreateRuns =
    canRenewWorkerAuthorization &&
    !workerLookupUnresolved &&
    !workerAuthorizationRequired &&
    workerStatus !== "cancelled" &&
    workerStatus !== "cancelling";
  // Project-scoped new chat: `/workspace/chats/new?project={id}` assigns the
  // thread to the project on the FIRST submit — primarily via an explicit
  // `POST /api/threads` pre-create with `project_id`, with the run-request
  // metadata seed as the fallback channel (the SDK's own threads.create
  // strips the reserved key, so the seed alone races the sidebar). Only
  // meaningful while the thread is still lazy (`isNewThread`); once
  // materialized the URL is replaced with the thread route and the param is
  // gone. Invalid ids are dropped by backend admission.
  const projectParam = isNewThread ? searchParams.get("project") : null;
  // `isNewThread` tracks whether the backend has the thread yet — gates the
  // SDK's history fetch (see issue #2746).  `isWelcomeMode` is the visual
  // welcome layout (centered input, hero, quick actions); we flip it to false
  // the moment the user submits so the UI animates immediately, even though
  // `isNewThread` stays true until the backend actually creates the thread.
  const [isWelcomeMode, setIsWelcomeMode] = useState(isNewThread);
  const queryClient = useQueryClient();
  const refreshWorkerTasks = useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: COORDINATION_TASKS_QUERY_KEY,
    });
  }, [queryClient]);
  const renewWorkerAuthorization = useMutation({
    mutationFn: authorizeCoordinationTask,
    retry: false,
    onError: () => toast.error(t.coordinationTasks.actionFailed),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: COORDINATION_TASKS_QUERY_KEY }),
  });
  const [settings, setSettings] = useThreadSettings(threadId);
  const modelControl = useModelControl(
    `${user?.id ?? "anonymous"}:${threadId}`,
    locale,
  );
  const prepareModelControl = modelControl.prepare;
  const [modelChoiceSummary, setModelChoiceSummary] = useState("");
  useEffect(() => setModelChoiceSummary(""), [threadId, user?.id]);
  const [localSettings, setLocalSettings] = useLocalSettings();
  const { enabled: browserControlEnabled } = useBrowserControlEnabled();
  const { tokenUsageEnabled } = useModels();
  const threadTokenUsage = useThreadTokenUsage(
    isNewThread || isMock ? undefined : threadId,
    { enabled: !isMock },
  );
  const threadMetadata = useThreadMetadata(threadId, {
    enabled: !isNewThread && !isMock,
    isMock,
  });
  // Keep-alive tabs (fork feature) keep this instance — and its metadata query —
  // mounted while the thread sits in a background tab, so React Query never
  // refetches on navigation the way a classic remount would. Without this, a
  // kept-alive thread's title/goal freeze at first-load and only a full reload
  // picks up a change made elsewhere (e.g. a rename in another tab or client).
  // Refetch metadata each time the slot returns to the foreground; it is a
  // background revalidation, so the cached value stays visible while it runs.
  const refetchMetadataRef = useRef(threadMetadata.refetch);
  refetchMetadataRef.current = threadMetadata.refetch;
  const wasActiveRef = useRef(isActive);
  useEffect(() => {
    const wasActive = wasActiveRef.current;
    wasActiveRef.current = isActive;
    if (isNewThread || isMock) {
      return;
    }
    // Only on a background→foreground transition: the first-mount fetch is
    // already issued by the query itself, so re-fetching here too would double it.
    if (isActive && !wasActive) {
      void refetchMetadataRef.current();
    }
  }, [isActive, isNewThread, isMock]);
  // A saved thread that exists on the server is being read while open:
  // clears its unread dot (sidebar and chats list) on every device. Keep-alive
  // (fork): a background slot is mounted but not being read, so only the
  // visible slot counts as open.
  const markThreadRead = useMarkOpenThreadRead(threadId, {
    enabled: isActive && !isNewThread && !isMock && threadMetadata.data != null,
  });
  // Lifecycle lines of schedules created in this chat ("Paused by agent",
  // "Finished"); they stay after the task is deleted.
  const scheduledTaskEvents = useThreadScheduledTaskEvents(threadId, {
    isNewThread,
    enabled: !isMock,
  });
  const backendTokenUsage = threadTokenUsageToTokenUsage(threadTokenUsage.data);
  const backendCostSummary = threadTokenUsageToCostSummary(
    threadTokenUsage.data,
  );
  const contextUsage = selectContextUsage(threadTokenUsage.data);
  const contextUsageBreakdown = selectContextUsageBreakdown(
    threadTokenUsage.data,
  );
  const [mounted, setMounted] = useState(false);
  // Read by the promotion callbacks, which fire long after they were built.
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  // The runs list, for the model the newest run used. Same query key as the
  // one `useThreadStream` reads, so this shares its cache and adds no request.
  const threadRuns = useThreadRuns(
    isNewThread || isMock ? undefined : threadId,
    { enabled: !isMock },
  );
  // A conversation remembers what it was running with (model, subagent model,
  // mode, reasoning effort). The local per-thread store only knows the chats
  // this browser has touched, so without this an older conversation opened
  // anywhere else fell back to the app default rather than its own model.
  const { recordOnPromotion } = useThreadWorkflowMemory({
    threadId,
    isNewThread,
    // A background worker's thread has no composer selection to remember.
    isMock: isMock || hasWorkerThreadId,
    metadata: threadMetadata.data?.metadata,
    // A child thread an extension started was never shown in a composer: the
    // model its run used is the only witness of what it ran on, until the
    // user runs it from the composer. A failed read is "no run model", or
    // seeding would wait forever: the query does not retry.
    ...runModelSeed({
      runs: threadRuns.data,
      failed: threadRuns.isError,
      extensionThread: threadMetadata.data
        ? threadOriginOf(threadMetadata.data)?.kind === "extension"
        : false,
    }),
    context: settings.context,
    applyWorkflow: useCallback(
      (workflow: ThreadWorkflow, recorded: ThreadWorkflow | null) => {
        // A selection this browser already holds for the thread wins: it is
        // what the user is looking at. The record is the fallback for a chat
        // this browser has not seen before.
        // A deviation monitor choice alone (a new chat gets one from the
        // Settings default) is not a workflow selection, and neither is a
        // local copy of the stale record a run's model replaces.
        if (
          localSelectionWins(
            getThreadContextOverride(threadId),
            workflow,
            recorded,
          )
        ) {
          return false;
        }
        // Only the recorded fields: the rest of the context can be values the
        // model list resolved, which are not this chat's choices.
        setSettings("context", workflow as Partial<LocalSettings["context"]>);
        return true;
      },
      [setSettings, threadId],
    ),
  });

  // Only the visible slot seeds the composer from ?mode=skill; background
  // instances share the same route params and must not fight over it.
  useSpecificChatMode(isActive);
  // Settings → Deviation monitor applies to a chat as it starts (fork).
  useDeviationMonitorNewChatDefault({
    threadId,
    isNewThread,
    enabled: isActive && !isMock,
  });
  // A Democracy launch (sidebar → setup dialog) lands here: the dialog stashes
  // the panel, this new chat claims it and becomes the panel's thread.
  const { seededTask: democracyTask } = useDemocracyLaunch({
    enabled: isActive,
    isNewThread,
    applyLaunch: (launch) =>
      setSettings("context", {
        mode: "democracy",
        model_name: launch.organizer,
        democracy_participants: launch.participants,
        // "off" is stored as absent so the thread context matches what the
        // backend is sent, rather than carrying a sentinel it would ignore.
        democracy_grading:
          launch.grading === "off" ? undefined : launch.grading,
      }),
  });
  // A generation launch (sidebar → image setup page) lands the same way, and
  // only seeds the composer: no thread context to set, because which tool can
  // serve the request is a runtime fact the agent resolves.
  const { seededPrompt: imagePrompt } = useImageLaunch({
    enabled: isActive,
    isNewThread,
  });
  // Route-affecting side effects (URL rewrite on new→real, "thread gone"
  // redirect) must run only for the visible slot, read through a ref so the
  // stream callbacks always see the latest value.
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;

  useEffect(() => {
    setMounted(true);
  }, []);

  // Keep welcome layout in sync when the controlled thread changes (tab switch,
  // "new chat").  Submitting flips the layout via onSend below — `isNewThread`
  // stays true until onStart, so this effect is harmless during that submit.
  useEffect(() => {
    setIsWelcomeMode(isNewThread);
  }, [isNewThread]);

  const { showNotification } = useNotification();
  // Null outside the keep-alive viewport (static-demo / showcase render a bare
  // instance), so every use below stays optional.
  const reportBusy = useMaybeLiveChatSlots()?.reportBusy;
  const { scopeSelectionEnabled } = useKnowledgeBaseEnabled();
  const selectorVisible =
    scopeSelectionEnabled && env.NEXT_PUBLIC_STATIC_WEBSITE_ONLY !== "true";
  // The file explorer lists a thread the Gateway has; mock threads and the
  // static demo have none.
  const threadFilesEnabled =
    !isNewThread && !isMock && env.NEXT_PUBLIC_STATIC_WEBSITE_ONLY !== "true";
  const [knowledgeScope, setKnowledgeScope] =
    useState<KnowledgeScopeSelection | null>(null);
  const previousConversationRef = useRef({ threadId, isNewThread });

  useEffect(() => {
    setKnowledgeScope((current) => {
      if (!selectorVisible) return null;
      return current ?? ALL_KNOWLEDGE_SCOPE;
    });
  }, [selectorVisible]);

  useEffect(() => {
    const previous = previousConversationRef.current;
    if (
      previous.threadId !== threadId ||
      previous.isNewThread !== isNewThread
    ) {
      const isNewThreadRouteReplacement = previous.isNewThread && !isNewThread;
      if (!isNewThreadRouteReplacement) {
        setKnowledgeScope(selectorVisible ? ALL_KNOWLEDGE_SCOPE : null);
      }
    }
    previousConversationRef.current = { threadId, isNewThread };
  }, [isNewThread, selectorVisible, threadId]);

  const currentKnowledgeScopeSnapshot = useMemo(
    () =>
      selectorVisible && knowledgeScope
        ? buildKnowledgeScopeSnapshot(knowledgeScope)
        : null,
    [knowledgeScope, selectorVisible],
  );

  const {
    thread,
    pendingUsageMessages,
    sendMessage,
    sendInput,
    runInputs,
    canSendInput,
    activeRunId,
    activeRunStartedAt,
    localModelWait,
    latestRunStartedAt,
    regenerateMessage,
    isUploading,
    isHistoryLoading,
    isStreamActive,
    hasMoreHistory,
    historyLoadFailed,
    loadMoreHistory,
    approvalRequests: streamApprovals,
    hasPendingApproval: streamHasPendingApproval,
    submitHitlApproval,
    waitingForInputRunIds,
  } = useThreadStream({
    threadId: isNewThread ? undefined : threadId,
    displayThreadId: threadId,
    hiddenFromThreadLists: workerTask !== undefined,
    ...(workerTask?.assignment?.assistant_id
      ? { assistantId: workerTask.assignment.assistant_id }
      : {}),
    context: settings.context,
    isMock,
    // onSend only animates the UI; do NOT flip `isNewThread` here — the
    // LangGraph SDK eagerly fetches /history the moment it receives a
    // thread id and assumes the thread exists on the backend (issue #2746).
    onSend: () => {
      setIsWelcomeMode(false);
    },
    onStart: (createdThreadId) => {
      // ! Important: Never use next.js router for navigation in this case,
      // otherwise it will cause the thread to re-mount and lose all states. Use
      // native history API instead — and only for the visible slot, so a
      // background tab starting a run never hijacks the address bar.
      if (isActiveRef.current) {
        history.replaceState(null, "", `/workspace/chats/${createdThreadId}`);
      }
      // The backend has just assigned this conversation a *different* id from
      // the client-side placeholder it was drafted under, and every
      // per-conversation key is stored under the thread id. Carry the selection
      // across before anything reads it, or the chat forgets — on its very
      // first turn — which model it just answered with.
      // Read from this tab, not storage: a new chat's Settings default is held
      // in memory until now (`seedThreadContext`).
      promoteThreadContext(threadId, createdThreadId);
      recordOnPromotion(createdThreadId, settingsRef.current.context);
      onThreadStarted?.(slotKey, createdThreadId);
    },
    onFinish: (state) => {
      if (isManagedWorkerThread) refreshWorkerTasks();
      // A run in this thread ended (a send, or a joined scheduled run) while
      // it is open: it has been read. A background slot (fork keep-alive) has
      // not been read; the hook is disabled there, so this is a no-op.
      markThreadRead();
      // A background tab is exactly the case this notification is for: the
      // user moved on to another chat and cannot see this one finish.
      if (document.hidden || !document.hasFocus() || !isActiveRef.current) {
        const lastMessage = state.messages.at(-1);
        showNotification(state.title, {
          body: notificationBody(
            lastMessage ? textOfMessage(lastMessage) : null,
          ),
        });
      }
    },
    restInterrupts: threadMetadata.data?.interrupts,
    restInterruptsLoading: threadMetadata.isLoading,
    restInterruptsError: threadMetadata.isError,
    restInterruptsUpdatedAt: threadMetadata.dataUpdatedAt,
  });

  // Report the run state to the slot provider: it decides whether leaving this
  // chat should pin it (so it keeps streaming in the background) and renders
  // the running indicator on the chip.
  const isStreaming = thread.isLoading;
  useEffect(() => {
    reportBusy?.(slotKey, isStreaming);
  }, [reportBusy, slotKey, isStreaming]);
  useEffect(() => {
    return () => reportBusy?.(slotKey, false);
  }, [reportBusy, slotKey]);
  // Fork: a background slot shows nobody its result, so only the visible one
  // may mark it viewed.
  useMarkOpenSidebarResult(
    isNewThread || isMock || !isActive ? null : threadId,
    threadMetadata.data,
    !isHistoryLoading && !thread.isLoading,
    thread.messages,
    scheduledTaskEvents.data,
  );

  const hasThreadMessages = thread.messages.length > 0;
  const workerExecution = workerTask?.execution;
  const workerRunId = workerExecution?.run_id;
  // The task can acknowledge an input before its next run is admitted.
  useEffect(() => {
    if (workerRunId) invalidateWorkerThreadQueries(queryClient, threadId);
  }, [queryClient, threadId, workerRunId, workerExecution?.status]);
  const pendingWorkerInput = workerExecution?.pending_input;
  const { approvalRequests, approvalExecutionId } = workerApprovalState(
    workerExecution,
    streamApprovals,
  );
  const hasPendingApproval =
    streamHasPendingApproval || approvalRequests.length > 0;
  const workerDrafts = useWorkerDrafts();
  const canReply = canCreateRuns && !hasPendingApproval;
  // The search result belongs to the visible chat, not to a background slot.
  const viewingSearchResult = isActive && !!searchParams.get("message");
  const { activeRequestId, needsReply: workerNeedsReply } = useMemo(
    () =>
      workerReplyState(
        canReply ? workerTask : undefined,
        viewingSearchResult ? [] : thread.messages,
      ),
    [canReply, workerTask, thread.messages, viewingSearchResult],
  );
  const hasOpenHumanInputCard = useMemo(
    () =>
      isManagedWorkerThread
        ? !!activeRequestId
        : hasOpenHumanInputRequest(
            thread.messages,
            (message) => !isHiddenFromUIMessage(message),
          ),
    [activeRequestId, isManagedWorkerThread, thread.messages],
  );
  const workerExecutionError = workerTask?.waiting_for_input
    ? undefined
    : workerExecution?.error;
  // A schedule_task result refreshes the header button and cards at once.
  useScheduleToolResultRefresh(isMock ? null : threadId, thread.messages);

  useEffect(() => {
    if (
      isActive &&
      !isNewThread &&
      !isMock &&
      !isManagedWorkerThread &&
      threadMetadata.data === null &&
      !threadMetadata.isLoading &&
      !threadMetadata.isFetching &&
      !isHistoryLoading &&
      !hasMoreHistory &&
      !hasThreadMessages
    ) {
      router.replace("/workspace/chats/new");
    }
  }, [
    hasMoreHistory,
    hasThreadMessages,
    isActive,
    isHistoryLoading,
    isManagedWorkerThread,
    isMock,
    isNewThread,
    router,
    threadMetadata.data,
    threadMetadata.isFetching,
    threadMetadata.isLoading,
  ]);

  // Born assigned: pre-create the thread row with its project so the sidebar
  // lists it under the project immediately. Idempotent server-side on
  // `thread_id`, so retrying the same first message (same `threadId` while
  // `isNewThread`) reuses the existing row instead of double-creating. This
  // is the sole membership channel — run requests never carry the project
  // key.
  //
  // Also runs before InputBox issues a `/goal <condition>` PUT (via
  // `onPrepareThread`): the goal endpoint materializes a missing thread row
  // itself, and an unassigned row would make this later idempotent create a
  // membership no-op.
  const ensureProjectThread = useCallback(async () => {
    if (!projectParam) {
      return;
    }
    try {
      const created = await createThread({ threadId, projectId: projectParam });
      // Keep confirmed membership available while the first metadata read is pending
      // or fails after the composer materializes this new project thread.
      queryClient.setQueryData(
        ["thread", "metadata", threadId, false],
        created,
      );
      void queryClient.invalidateQueries({
        queryKey: INFINITE_THREADS_QUERY_KEY_PREFIX,
      });
    } catch (error) {
      // Any failure (e.g. the project was deleted/archived between page load
      // and submit): do NOT submit unassigned. Reject so PromptInput keeps
      // the composer's text for a retry; the send in-flight guard is never
      // engaged on this path, so retrying works immediately.
      toast.error(t.projects.projectUnavailable);
      throw error;
    }
  }, [threadId, projectParam, queryClient, t]);

  // Submission fence. The cleanup runs when `threadId` changes (conversation
  // switch on a persisted page — sidebar navigation keeps this component
  // mounted), when the new-chat project scope changes (the sidebar "New
  // chat" link can drop `?project=` without a pathname change), when the
  // worker task changes, or on unmount. A stale project pre-create must
  // not start a run in the abandoned conversation, and a late worker
  // receipt must not rewrite the new URL or clear the new composer.
  const submissionEpochRef = useRef(0);
  const workerFollowUp = useRef<Promise<unknown> | null>(null);
  const [workerFollowUpBusy, setWorkerFollowUpBusy] = useState(false);
  useEffect(() => {
    setWorkerFollowUpBusy(false);
    return () => {
      submissionEpochRef.current += 1;
      workerFollowUp.current = null;
    };
  }, [threadId, projectParam, workerTask?.task.id, user?.id]);

  const [workerReplyBusy, setWorkerReplyBusy] = useState(false);
  const workerReplyAttempts = useRef(
    new Map<
      string,
      {
        value: string;
        requestId: string;
        expectedInterruptId?: string;
        pending: boolean;
      }
    >(),
  );

  async function resumeWorkerReply(
    value: string,
    expectedInterruptId?: string,
  ) {
    if (!canReply || !workerTask?.waiting_for_input || !workerExecution?.id) {
      throw new Error("Worker reply is unavailable");
    }
    const pauseKey = workerPauseKey(workerTask.task.id, workerExecution);
    const previous = workerReplyAttempts.current.get(pauseKey);
    if (previous?.pending) {
      throw new Error("A worker reply is pending");
    }
    const attempt =
      previous?.value === value &&
      previous.expectedInterruptId === expectedInterruptId
        ? previous
        : {
            value,
            requestId: uuid(),
            expectedInterruptId,
            pending: false,
          };
    workerReplyAttempts.current.set(pauseKey, attempt);
    attempt.pending = true;
    setWorkerReplyBusy(true);
    try {
      await resumeCoordinationTask(workerTask.task.id, {
        value,
        requestId: attempt.requestId,
        expectedExecutionId: workerExecution.id,
        expectedInterruptId: attempt.expectedInterruptId,
      });
      workerReplyAttempts.current.delete(pauseKey);
    } catch (error) {
      toast.error(t.coordinationTasks.actionFailed);
      throw error;
    } finally {
      attempt.pending = false;
      setWorkerReplyBusy(false);
      refreshWorkerTasks();
      invalidateWorkerThreadQueries(queryClient, threadId);
    }
  }

  const handleSubmit = useCallback(
    async (message: PromptInputMessage, options?: InputBoxSubmitOptions) => {
      const onSent = () => {
        // Fork (live chat slots): a send that settles after the user moved to
        // another chat must leave that chat's address alone.
        if (isActiveRef.current) {
          const url = new URL(window.location.href);
          url.searchParams.delete("message");
          url.searchParams.delete("message_seq");
          history.replaceState(
            null,
            "",
            `${url.pathname}${url.search}${url.hash}`,
          );
        }
        options?.onSent?.();
      };

      const submissionEpoch = submissionEpochRef.current;
      setModelChoiceSummary("");
      if (isManagedWorkerThread) {
        if (
          !canCreateRuns ||
          !workerTask ||
          workerTask.waiting_for_input ||
          workerFollowUp.current
        ) {
          throw new Error("Worker follow-up is unavailable");
        }
        const attempt = submitCoordinationInput(workerTask.task.id, {
          content: message.text,
          requestId: options?.workerRequestId ?? uuid(),
        });
        workerFollowUp.current = attempt;
        setWorkerFollowUpBusy(true);
        try {
          const receipt = await attempt;
          expectInput(workerTask.task.id, receipt.sequence);
        } catch (error) {
          if (workerFollowUp.current === attempt)
            toast.error(t.coordinationTasks.actionFailed);
          throw error;
        } finally {
          if (workerFollowUp.current === attempt) {
            workerFollowUp.current = null;
            setWorkerFollowUpBusy(false);
          }
          refreshWorkerTasks();
          invalidateWorkerThreadQueries(queryClient, threadId);
        }
        if (submissionEpochRef.current !== submissionEpoch) {
          // Retire only the old draft. PromptInput now belongs to another chat.
          options?.onSent?.();
          throw new Error("thread-submission-stale");
        }
        onSent();
        return;
      }
      const choice = await prepareModelControl(message.text);
      const modelInput = modelTaskInput(
        message.text,
        choice,
        options?.additionalKwargs,
      );
      if (submissionEpochRef.current !== submissionEpoch)
        throw new Error("thread-submission-stale");
      const runModelContext: Record<string, unknown> = {};
      if (choice?.model_name) {
        if (choice.scope === "task") {
          if (
            !modeUsesSubagents(
              options?.resolvedSelection?.mode ?? settings.context.mode,
            )
          ) {
            toast.error(
              locale.startsWith("zh")
                ? "当前未启用子任务，请先启用 Ultra 模式。"
                : "Subtasks are disabled. Enable Ultra mode first.",
            );
            throw new Error("subtasks-disabled");
          }
          runModelContext.subagent_model_name = choice.model_name;
        } else {
          runModelContext.model_name = choice.model_name;
          runModelContext.model_selection_requested = choice.model_name;
        }
      }
      await ensureProjectThread();
      // Conversation switched (or the page unmounted) while the project
      // pre-create was pending: drop the submission. Reject silently — the
      // user has already moved on, so a toast would land on the new
      // conversation — and PromptInput keeps the current composer text.
      if (submissionEpochRef.current !== submissionEpoch) {
        throw new Error("thread-submission-stale");
      }
      if (
        choice?.scope === "conversation" &&
        !modelInput.text &&
        message.files.length === 0 &&
        isNewThread &&
        !projectParam
      ) {
        await createThread({ threadId });
        if (submissionEpochRef.current !== submissionEpoch)
          throw new Error("thread-submission-stale");
      }
      if (choice?.model_name) {
        if (choice.scope === "conversation")
          try {
            selectThreadModel(threadId, choice.model_name);
          } catch (error) {
            toast.error(
              locale.startsWith("zh")
                ? "无法在浏览器保存本对话的默认模型，请检查存储权限。"
                : "Unable to save this conversation's default model. Check browser storage permissions.",
            );
            throw error;
          }
        const label =
          choice.candidates.find((item) => item.name === choice.model_name)
            ?.label ?? choice.model_name;
        const scopeLabel = locale.startsWith("zh")
          ? ({
              task: "本次子任务",
              turn: "仅本次主任务",
              conversation: "本对话默认模型",
            } as const)
          : ({
              task: "This subtask",
              turn: "This turn only",
              conversation: "Conversation default",
            } as const);
        setModelChoiceSummary(`${scopeLabel[choice.scope!]} · ${label}`);
      } else setModelChoiceSummary("");
      const scopedOptions = currentKnowledgeScopeSnapshot
        ? {
            ...options,
            additionalKwargs: {
              ...options?.additionalKwargs,
              [KNOWLEDGE_SCOPE_KEY]: currentKnowledgeScopeSnapshot,
            },
          }
        : options;
      if (
        choice?.scope === "turn" &&
        !modelInput.text &&
        message.files.length === 0
      ) {
        toast.info(
          locale.startsWith("zh")
            ? "请补充这次需要处理的任务。"
            : "Please include the task to run with this model.",
        );
        throw new Error("model-task-missing");
      }
      if (
        choice?.scope === "conversation" &&
        !modelInput.text &&
        message.files.length === 0
      ) {
        if (isNewThread) {
          // Fork (live chat slots): promote the draft the way onStart does —
          // same id, now real — and only rewrite the URL from the visible slot.
          if (isActiveRef.current) {
            history.replaceState(null, "", `/workspace/chats/${threadId}`);
          }
          // settingsRef still holds the render from before selectThreadModel
          // ran: record the default just saved, not the model it replaced.
          recordOnPromotion(threadId, {
            ...settingsRef.current.context,
            model_name:
              choice.model_name ?? settingsRef.current.context.model_name,
          });
          onThreadStarted?.(slotKey, threadId);
        }
        options?.onSent?.();
        toast.success(
          locale.startsWith("zh")
            ? "已设置本对话的默认模型。"
            : "Conversation default model saved.",
        );
        return;
      }
      const executionOptions = {
        ...scopedOptions,
        onSent,
        additionalKwargs: {
          ...scopedOptions?.additionalKwargs,
          ...modelInput.additionalKwargs,
        },
      };
      const sendPromise = sendMessage(
        threadId,
        { ...message, text: modelInput.text },
        runModelContext,
        executionOptions,
      );
      if (message.files.length > 0) {
        return sendPromise;
      }
      void sendPromise;
    },
    [
      canCreateRuns,
      currentKnowledgeScopeSnapshot,
      isManagedWorkerThread,
      expectInput,
      queryClient,
      refreshWorkerTasks,
      sendMessage,
      threadId,
      ensureProjectThread,
      prepareModelControl,
      settings.context.mode,
      locale,
      isNewThread,
      projectParam,
      recordOnPromotion,
      onThreadStarted,
      slotKey,
      t.coordinationTasks.actionFailed,
      workerTask,
    ],
  );

  async function handleSubmitHumanInput(
    request: HumanInputRequest,
    response: HumanInputResponse,
  ) {
    if (!canCreateRuns) return false;
    const text = buildHumanInputResponseText(request, response);
    if (isManagedWorkerThread) {
      if (request.request_id !== activeRequestId) return false;
      try {
        await resumeWorkerReply(text, request.request_id);
        return true;
      } catch {
        return false;
      }
    }
    let sent = false;
    await sendMessage(
      threadId,
      {
        text,
        files: [],
      },
      undefined,
      {
        additionalKwargs: {
          hide_from_ui: true,
          human_input_response: response,
          ...(currentKnowledgeScopeSnapshot
            ? { [KNOWLEDGE_SCOPE_KEY]: currentKnowledgeScopeSnapshot }
            : {}),
        },
        onSent: () => {
          sent = true;
        },
      },
    );
    return sent;
  }
  const handleSubmitApproval = useCallback(
    (
      request: (typeof approvalRequests)[number],
      responses: Parameters<typeof submitHitlApproval>[2],
    ) => canCreateRuns && submitHitlApproval(threadId, request, responses),
    [canCreateRuns, submitHitlApproval, threadId],
  );
  const handleStop = useCallback(async () => {
    if (!isManagedWorkerThread) {
      await thread.stop();
      return;
    }
    try {
      const { task } =
        workerTask ?? (await getCoordinationTaskByThread(threadId));
      await cancelCoordinationTask(task.id, task.revision);
    } catch {
      toast.error(t.coordinationTasks.actionFailed);
    } finally {
      refreshWorkerTasks();
      invalidateWorkerThreadQueries(queryClient, threadId);
    }
  }, [
    isManagedWorkerThread,
    queryClient,
    refreshWorkerTasks,
    t.coordinationTasks.actionFailed,
    thread,
    threadId,
    workerTask,
  ]);
  const handleRegenerate = useCallback(
    (messageId: string, supersededMessageIds: string[]) =>
      regenerateMessage(threadId, messageId, supersededMessageIds),
    [regenerateMessage, threadId],
  );
  const editVersionsEnabled =
    !isManagedWorkerThread &&
    !isNewThread &&
    !isMock &&
    env.NEXT_PUBLIC_STATIC_WEBSITE_ONLY !== "true";
  const {
    editVersionSwitchers,
    handleEditMessage,
    handleSelectEditVersion,
    isReady: isEditVersionsReady,
    isCreatingEditVersion,
  } = useEditVersions({
    threadId,
    threadMetadata: threadMetadata.data?.metadata,
    isThreadMetadataLoading: threadMetadata.isLoading,
    enabled: editVersionsEnabled,
    title: thread.values.title,
  });
  usePendingEditSend({
    threadId,
    // Only the visible slot replays: a background tab must not start a run the
    // user cannot see, and the "new" slot has no version thread to replay into.
    enabled: editVersionsEnabled && isActive && !isHistoryLoading,
    sendMessage,
  });

  const tokenUsageInlineMode = tokenUsageEnabled
    ? localSettings.tokenUsage.inlineMode
    : "off";
  const hasTodos = (thread.values.todos?.length ?? 0) > 0;
  const browserEnabled = !isNewThread && !isMock && browserControlEnabled;
  const { activeGoal, hasGoal, goalOutcome, setLocalGoal } = useActiveGoal(
    threadId,
    thread.values.goal,
    thread.values.goal_outcome,
    thread.messages,
  );

  // Project affiliation chip: shown once the materialized thread's metadata
  // carries `deerflow_project_id` (written by the create/move endpoints and
  // exposed here read-only).
  const affiliatedProjectId =
    !isNewThread && !isMock && threadMetadata.data
      ? projectIdOfThread(threadMetadata.data)
      : null;
  // A goal blocks edit-and-rerun server-side; show the pencil locked.
  // Fork: editing creates a hidden version (FORK.md §18), so readiness is the
  // edit-versions hook's, not upstream's branch mutation.
  const editBase =
    isEditVersionsReady &&
    !isUploading &&
    !thread.isLoading &&
    !isCreatingEditVersion &&
    !hasOpenHumanInputCard &&
    !hasPendingApproval;

  return (
    <ThreadContext.Provider value={{ thread, isMock }}>
      <SidecarProvider
        parentThreadId={threadId}
        context={settings.context}
        isMock={isMock}
      >
        <ThreadFilesDeepLink
          threadId={threadId}
          enabled={threadFilesEnabled && isActive}
        />
        <ChatBox
          threadId={threadId}
          browserEnabled={browserEnabled}
          filesEnabled={threadFilesEnabled}
          workerTasks={workerTasks}
          allowWorkerReferences={!isManagedWorkerThread}
        >
          <div className="relative flex size-full min-h-0 justify-between">
            <header
              className={cn(
                // A named container: header labels (Files) follow the chat
                // column's width, which an open side panel narrows.
                "@container/chat-header absolute top-0 right-0 left-0 flex h-12 shrink-0 items-center gap-2 px-2 sm:px-4",
                // The open More list reaches down to the composer on a low screen.
                "has-[[data-header-more-open]]:z-40",
                isWelcomeMode
                  ? "bg-background/0 z-40 backdrop-blur-none"
                  : "bg-background/80 z-30 shadow-xs backdrop-blur",
              )}
            >
              {!isMock && <WorkspaceSidebarTrigger className="md:hidden" />}
              <div className="flex min-w-0 flex-1 items-center gap-2 text-sm font-medium">
                {parentThreadId && (
                  <Link
                    href={pathOfThread(parentThreadId)}
                    title={t.coordinationTasks.back}
                    aria-label={t.coordinationTasks.back}
                    className="hover:bg-muted flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 text-xs"
                  >
                    <ArrowLeft className="size-3" />
                    <span className="hidden sm:inline">
                      {t.coordinationTasks.back}
                    </span>
                  </Link>
                )}
                <ThreadTitle
                  threadId={threadId}
                  thread={thread}
                  canonicalTitle={threadMetadata.data?.values?.title}
                />
                {!isNewThread &&
                  !isMock &&
                  env.NEXT_PUBLIC_STATIC_WEBSITE_ONLY !== "true" && (
                    <ThreadArchiveStatus
                      threadId={threadId}
                      metadata={threadMetadata.data?.metadata}
                    />
                  )}
                {affiliatedProjectId && (
                  <ProjectAffiliationBadge projectId={affiliatedProjectId} />
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {tokenUsageEnabled ? (
                  <TokenUsageIndicator
                    threadId={isNewThread || isMock ? undefined : threadId}
                    isStreamActive={isStreamActive}
                    backendUsage={backendTokenUsage}
                    costSummary={backendCostSummary}
                    contextUsage={contextUsage}
                    enabled={tokenUsageEnabled}
                    messages={thread.messages}
                    pendingMessages={pendingUsageMessages}
                    preferences={localSettings.tokenUsage}
                    onPreferencesChange={(preferences) =>
                      setLocalSettings("tokenUsage", preferences)
                    }
                  />
                ) : (
                  <ContextUsageBadge contextUsage={contextUsage} />
                )}
                <HeaderOverflow
                  leading={
                    <>
                      {!isNewThread &&
                        !isMock &&
                        env.NEXT_PUBLIC_STATIC_WEBSITE_ONLY !== "true" && (
                          <ThreadAutoRename
                            threadId={threadId}
                            disabled={thread.isLoading}
                          />
                        )}
                      {!isNewThread &&
                        !isMock &&
                        env.NEXT_PUBLIC_STATIC_WEBSITE_ONLY !== "true" && (
                          <ThreadBackgroundTasks threadId={threadId} />
                        )}
                      {!isNewThread &&
                        !isMock &&
                        env.NEXT_PUBLIC_STATIC_WEBSITE_ONLY !== "true" && (
                          <ThreadSubagentBatches threadId={threadId} />
                        )}
                      {!isNewThread && !isMock && (
                        <ThreadScheduledTasksButton threadId={threadId} />
                      )}
                    </>
                  }
                >
                  {/* Ahead of the icon-only triggers: the row cannot shrink, so
                the last controls are the ones clipped. The Files panel also
                holds the Artifacts tab. */}
                  {threadFilesEnabled && <ThreadFilesTrigger />}
                  <ThreadWorkersTrigger />
                  <SidecarTrigger />
                  {browserEnabled && <BrowserTrigger />}
                  <ExportTrigger threadId={threadId} />
                  <ThreadExtensionActions threadId={threadId} />
                </HeaderOverflow>
                <ArtifactTrigger />
              </div>
            </header>
            <main className="flex min-h-0 max-w-full grow flex-col">
              <div className="flex min-h-0 flex-1 justify-center">
                <MessageList
                  activeRunId={activeRunId}
                  activeRunStartedAt={activeRunStartedAt}
                  localModelWait={localModelWait}
                  archiveDownloadsEnabled={
                    isNewThread || isMock || threadMetadata.data != null
                  }
                  className={cn("size-full", !isWelcomeMode && "pt-10")}
                  testId="main-message-list"
                  threadId={threadId}
                  thread={thread}
                  scheduledTaskEvents={scheduledTaskEvents.data}
                  contextUsage={contextUsage}
                  enableConversationOutline
                  enableConversationQuotes={!isManagedWorkerThread}
                  paddingBottom={MESSAGE_LIST_DEFAULT_PADDING_BOTTOM}
                  hasMoreHistory={hasMoreHistory}
                  historyLoadFailed={historyLoadFailed}
                  loadMoreHistory={loadMoreHistory}
                  isHistoryLoading={isHistoryLoading}
                  tokenUsageInlineMode={tokenUsageInlineMode}
                  approvalRequests={approvalRequests}
                  approvalExecutionId={approvalExecutionId}
                  approvalMetadataLoading={
                    hasPendingApproval && approvalRequests.length === 0
                  }
                  approvalMetadataError={
                    hasPendingApproval &&
                    approvalRequests.length === 0 &&
                    threadMetadata.isError
                  }
                  onReloadApprovalMetadata={() => threadMetadata.refetch()}
                  waitingForInputRunIds={waitingForInputRunIds}
                  onSubmitApproval={
                    !canCreateRuns ? undefined : handleSubmitApproval
                  }
                  canRegenerate={
                    !isManagedWorkerThread &&
                    !isNewThread &&
                    !isMock &&
                    env.NEXT_PUBLIC_STATIC_WEBSITE_ONLY !== "true" &&
                    !isUploading &&
                    !thread.isLoading &&
                    !hasPendingApproval
                  }
                  onRegenerateMessage={
                    isManagedWorkerThread ? undefined : handleRegenerate
                  }
                  canEdit={editBase && !hasGoal}
                  editLockedByGoal={editBase && hasGoal}
                  onEditMessage={handleEditMessage}
                  editVersionSwitchers={editVersionSwitchers}
                  onSelectEditVersion={handleSelectEditVersion}
                  activeHumanInputRequestId={activeRequestId}
                  onSubmitHumanInput={
                    !canCreateRuns ||
                    (isManagedWorkerThread && !activeRequestId) ||
                    isMock ||
                    env.NEXT_PUBLIC_STATIC_WEBSITE_ONLY === "true"
                      ? undefined
                      : handleSubmitHumanInput
                  }
                />
              </div>
              <div
                className={cn(
                  "right-0 bottom-0 left-0 z-30 flex justify-center px-3 sm:px-4",
                  isWelcomeMode ? "absolute" : "relative shrink-0 pb-4",
                )}
              >
                <div
                  className={cn(
                    "relative w-full",
                    isWelcomeMode &&
                      "-translate-y-[calc(50vh-48px)] sm:-translate-y-[calc(50vh-96px)]",
                    // In a low window, half the screen up leaves no room for the
                    // greeting with its app buttons. Stay 152px below the top:
                    // the header (48), the greeting (88), the input's lift (16).
                    // vh, because the workspace is 100vh high.
                    isWelcomeMode &&
                      "has-[[data-companion-apps]]:-translate-y-[clamp(0px,100vh-100%-152px,50vh-48px)] sm:has-[[data-companion-apps]]:-translate-y-[clamp(0px,100vh-100%-152px,50vh-96px)]",
                    isWelcomeMode
                      ? "max-w-(--container-width-sm)"
                      : "max-w-(--container-width-md)",
                  )}
                >
                  {(hasGoal || goalOutcome !== null || hasTodos) && (
                    <div
                      className={cn(
                        "right-0 left-0 z-0",
                        isWelcomeMode ? "absolute -top-4" : "relative",
                      )}
                    >
                      <div
                        className={cn(
                          "right-0 bottom-0 left-0 flex flex-col",
                          isWelcomeMode ? "absolute" : "relative",
                        )}
                      >
                        <GoalStatus
                          goal={activeGoal}
                          outcome={goalOutcome}
                          isRunning={thread.isLoading}
                          hasOpenHumanInputCard={hasOpenHumanInputCard}
                          hasPendingApproval={hasPendingApproval}
                          approvalMetadataError={
                            hasPendingApproval &&
                            approvalRequests.length === 0 &&
                            threadMetadata.isError
                          }
                        />
                        {hasTodos && (
                          <TodoList
                            className="bg-background/5"
                            todos={thread.values.todos ?? []}
                            hidden={false}
                          />
                        )}
                      </div>
                    </div>
                  )}
                  {!isManagedWorkerThread && modelControl.request && (
                    <div className="mb-3" data-testid="model-selection-card">
                      <HumanInputCard
                        request={modelControl.request}
                        onSubmit={(response) => modelControl.choose(response)}
                      />
                    </div>
                  )}
                  {modelChoiceSummary && (
                    <p
                      className="text-muted-foreground mb-2 text-sm"
                      data-testid="model-selection-applied"
                    >
                      {modelChoiceSummary}
                    </p>
                  )}
                  {!isWelcomeMode && (
                    <DeviationMonitorStatus
                      className="mb-2"
                      setting={settings.context.deviation_monitor}
                      state={thread.values.deviation_monitor}
                      isRunning={thread.isLoading}
                      runStartedAt={activeRunStartedAt}
                      latestRunStartedAt={latestRunStartedAt}
                      onChange={(deviation_monitor) =>
                        setSettings("context", { deviation_monitor })
                      }
                    />
                  )}
                  {workerTask?.authorization_required && (
                    <div className="mb-2">
                      <WorkerAuthorizationAlert
                        canRenew={canRenewWorkerAuthorization}
                        busy={renewWorkerAuthorization.isPending}
                        onRenew={() =>
                          renewWorkerAuthorization.mutate(workerTask.task.id)
                        }
                      />
                    </div>
                  )}
                  {mounted ? (
                    <div className="w-full">
                      {workerTask && (workerTaskError ?? taskInputsError) && (
                        <div
                          role="alert"
                          className="text-muted-foreground mb-2 flex items-center gap-2 px-3 text-sm"
                        >
                          {t.coordinationTasks.loadFailed}
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              void (workerTaskError
                                ? refreshSummary()
                                : refreshInputs())
                            }
                          >
                            {t.coordinationTasks.retry}
                          </Button>
                        </div>
                      )}
                      <ThreadRunInputs
                        inputs={runInputs}
                        taskInputs={taskInputs}
                        threadId={isNewThread || isMock ? undefined : threadId}
                        isRunning={thread.isLoading}
                        canCreate={
                          canCreateRuns && !workerTask?.waiting_for_input
                        }
                        canCancel={canStopStreaming}
                      />
                      {workerSettled &&
                        canCreateRuns &&
                        !thread.isLoading &&
                        !hasPendingApproval && (
                          <p className="text-muted-foreground mb-2 px-3 text-xs">
                            {t.coordinationTasks.sendingReopensWorker}
                          </p>
                        )}
                      {workerExecutionError && (
                        <p
                          role="alert"
                          className="text-destructive mb-2 px-3 text-sm break-words"
                        >
                          {workerExecutionError}
                        </p>
                      )}
                      {workerNeedsReply && workerTask ? (
                        <WorkerComposer
                          item={workerTask}
                          draftState={workerDrafts}
                          busy={
                            isUploading || isHistoryLoading || workerReplyBusy
                          }
                          onSubmit={(message) =>
                            resumeWorkerReply(
                              message,
                              pendingWorkerInput?.interrupt_id ??
                                pendingWorkerInput?.request?.request_id,
                            )
                          }
                        />
                      ) : (
                        <InputBox
                          className={cn(
                            "bg-background/5 w-full",
                            isWelcomeMode && "-translate-y-2 sm:-translate-y-4",
                          )}
                          isWelcomeMode={isWelcomeMode}
                          threadId={threadId}
                          managedWorkerMode={isManagedWorkerThread}
                          workerTaskId={workerTask?.task.id}
                          projectId={
                            isManagedWorkerThread
                              ? undefined
                              : (projectParam ?? affiliatedProjectId)
                          }
                          draftThreadId={isNewThread ? "new" : threadId}
                          knowledgeScopeControl={
                            !isManagedWorkerThread &&
                            selectorVisible &&
                            knowledgeScope ? (
                              <KnowledgeScopeSelector
                                agentName="lead_agent"
                                disabled={
                                  thread.isLoading ||
                                  isUploading ||
                                  hasPendingApproval
                                }
                                selection={knowledgeScope}
                                onChange={setKnowledgeScope}
                              />
                            ) : undefined
                          }
                          autoFocus={isWelcomeMode}
                          status={
                            thread.error
                              ? "error"
                              : thread.isLoading
                                ? "streaming"
                                : "ready"
                          }
                          context={settings.context}
                          initialValue={democracyTask ?? imagePrompt}
                          extraHeader={
                            isWelcomeMode &&
                            !hasGoal &&
                            !hasTodos && (
                              <Welcome mode={settings.context.mode} />
                            )
                          }
                          disabled={
                            isMock ||
                            env.NEXT_PUBLIC_STATIC_WEBSITE_ONLY === "true" ||
                            isUploading ||
                            (!isManagedWorkerThread && modelControl.busy) ||
                            (!isNewThread && isHistoryLoading) ||
                            hasPendingApproval
                          }
                          inputLocked={
                            hasPendingApproval ||
                            workerFollowUpBusy ||
                            workerAuthorizationRequired ||
                            workerTask?.waiting_for_input
                          }
                          contextUsage={contextUsage}
                          contextUsageBreakdown={contextUsageBreakdown}
                          contextUsageEnabled={tokenUsageEnabled}
                          onContextUsageOpen={() => {
                            void threadTokenUsage.refetch();
                          }}
                          onContextChange={(context, options) => {
                            if (options?.automatic)
                              resolveThreadContext(threadId, context);
                            else setSettings("context", context);
                          }}
                          onGoalChange={setLocalGoal}
                          onPrepareThread={ensureProjectThread}
                          onReferenceFileAttached={() => {
                            if (!isNewThread) return;
                            // Fork (live chat slots): the owner holds thread-id
                            // state, so promote the draft the way onStart does —
                            // same id, now real — and only rewrite the URL from
                            // the visible slot.
                            if (isActiveRef.current) {
                              history.replaceState(
                                null,
                                "",
                                `/workspace/chats/${threadId}`,
                              );
                            }
                            recordOnPromotion(
                              threadId,
                              settingsRef.current.context,
                            );
                            onThreadStarted?.(slotKey, threadId);
                          }}
                          onSubmit={handleSubmit}
                          onBusySubmit={
                            canSendInput &&
                            canCreateRuns &&
                            !workerTask?.waiting_for_input
                              ? sendInput
                              : undefined
                          }
                          onStop={handleStop}
                          canStopStreaming={canStopStreaming}
                          canCreateRuns={canCreateRuns}
                        />
                      )}
                    </div>
                  ) : (
                    <div
                      aria-hidden="true"
                      className={cn(
                        "bg-background/5 h-32 w-full rounded-2xl",
                        isWelcomeMode && "-translate-y-2 sm:-translate-y-4",
                      )}
                    />
                  )}
                  {env.NEXT_PUBLIC_STATIC_WEBSITE_ONLY === "true" && (
                    <div className="text-muted-foreground/67 w-full translate-y-12 text-center text-xs">
                      {t.common.notAvailableInDemoMode}
                    </div>
                  )}
                </div>
              </div>
            </main>
          </div>
        </ChatBox>
      </SidecarProvider>
    </ThreadContext.Provider>
  );
}

/**
 * Small chip in the chat header linking to the thread's project. Hidden
 * while the project lookup is pending or when it fails (e.g. the project
 * was deleted) — an unresolvable affiliation degrades silently.
 */
function ProjectAffiliationBadge({ projectId }: { projectId: string }) {
  const { data: project } = useProject(projectId);
  if (!project) {
    return null;
  }
  return (
    <Link
      href={`/workspace/projects/${encodeURIComponent(project.id)}`}
      aria-label={project.name}
      className="text-muted-foreground hover:text-foreground inline-flex max-w-40 shrink-0 items-center gap-1 truncate rounded-full border px-2 py-0.5 text-xs font-normal transition-colors max-[22rem]:hidden"
    >
      <Folder className="size-3 shrink-0" />
      {/* On a phone the chat's own title needs the width. */}
      <span className="phone:hidden truncate">{project.name}</span>
    </Link>
  );
}
