"use client";

import type { Message } from "@langchain/langgraph-sdk";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { mountComposerControlsShell } from "@/core/extensions/composer-controls";
import type { HostThreadUsage } from "@/core/extensions/surfaces";
import { useModels } from "@/core/models/hooks";
import { useLocalSettings } from "@/core/settings";
import { useThreadTokenUsage } from "@/core/threads/hooks";
import {
  selectContextUsage,
  threadTokenUsageQueryKey,
  threadTokenUsageToCostSummary,
  threadTokenUsageToTokenUsage,
} from "@/core/threads/token-usage";

import { ContextUsageBadge } from "./context-usage-badge";
import { TokenUsageIndicator } from "./token-usage-indicator";

type Mounted = {
  id: number;
  container: HTMLElement;
  threadId: string | null;
};

// A plugin page has no streamed messages of its own: the indicator shows what
// the Gateway recorded for the thread, refreshed when the page says a step ended.
const NO_MESSAGES: Message[] = [];

/**
 * The host side of `SurfaceContext.threadUsage` for one plugin page: the chat
 * header's token and cost indicator for a thread the page names, rendered
 * through a portal so it keeps the workspace's providers (models, settings,
 * language, queries).
 */
export function usePluginThreadUsage(): {
  host: HostThreadUsage;
  portals: ReactNode;
} {
  const [mounted, setMounted] = useState<Mounted[]>([]);
  const queryClient = useQueryClient();
  const client = useRef(queryClient);
  client.current = queryClient;
  const nextId = useRef(0);
  const host = useMemo<HostThreadUsage>(
    () => ({
      mount(element, threadId) {
        const shell = mountComposerControlsShell(element);
        nextId.current += 1;
        const id = nextId.current;
        let current = threadId;
        setMounted((list) => [
          ...list,
          { id, container: shell.container, threadId },
        ]);
        return {
          setThread(next) {
            current = next;
            setMounted((list) =>
              list.map((item) =>
                item.id === id ? { ...item, threadId: next } : item,
              ),
            );
          },
          refresh() {
            if (!current) return;
            void client.current.invalidateQueries({
              queryKey: threadTokenUsageQueryKey(current),
            });
          },
          dispose() {
            setMounted((list) => list.filter((item) => item.id !== id));
            shell.remove();
          },
        };
      },
    }),
    [],
  );
  const portals = mounted.map((entry) =>
    createPortal(
      <PluginThreadUsage threadId={entry.threadId} />,
      entry.container,
      String(entry.id),
    ),
  );
  return { host, portals };
}

/** The chat header's indicator for one thread, as `ChatInstance` renders it. */
export function PluginThreadUsage({ threadId }: { threadId: string | null }) {
  const { tokenUsageEnabled } = useModels();
  const [localSettings, setLocalSettings] = useLocalSettings();
  const usage = useThreadTokenUsage(threadId ?? undefined);
  if (!threadId) return null;
  const contextUsage = selectContextUsage(usage.data);
  return (
    <div
      className="text-foreground flex items-center"
      data-slot="plugin-thread-usage"
    >
      {tokenUsageEnabled ? (
        <TokenUsageIndicator
          threadId={threadId}
          // The page owns its run and calls `refresh()` when it ends; the host
          // follows no stream here, so it does not poll an active run.
          isStreamActive={false}
          backendUsage={threadTokenUsageToTokenUsage(usage.data)}
          costSummary={threadTokenUsageToCostSummary(usage.data)}
          contextUsage={contextUsage}
          enabled={tokenUsageEnabled}
          messages={NO_MESSAGES}
          preferences={localSettings.tokenUsage}
          onPreferencesChange={(preferences) =>
            setLocalSettings("tokenUsage", preferences)
          }
        />
      ) : (
        <ContextUsageBadge contextUsage={contextUsage} />
      )}
    </div>
  );
}
