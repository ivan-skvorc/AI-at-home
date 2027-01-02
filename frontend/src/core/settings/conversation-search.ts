/**
 * Settings → Memory: whether the assistant may search its user's past
 * conversations (fork feature, FORK.md §72). The server keeps the choice for
 * every account and lets only administrators write it. The Search panel does
 * not depend on it.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { fetch, getCsrfHeaders } from "@/core/api/fetcher";

import { readError } from "./run-limits";

const ENDPOINT = "/api/settings/conversation-search";
const QUERY_KEY = ["settings", "conversation-search"] as const;

interface ConversationSearchSetting {
  enabled: boolean;
}

async function request(init?: RequestInit): Promise<ConversationSearchSetting> {
  const response = await fetch(ENDPOINT, init);
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  return (await response.json()) as ConversationSearchSetting;
}

export function useConversationSearchSetting() {
  return useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => request({ cache: "no-store" }),
  });
}

export function useSaveConversationSearchSetting() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (setting: ConversationSearchSetting) =>
      request({
        method: "PUT",
        headers: { "Content-Type": "application/json", ...getCsrfHeaders() },
        body: JSON.stringify(setting),
      }),
    onSuccess: (setting) => client.setQueryData(QUERY_KEY, setting),
  });
}
