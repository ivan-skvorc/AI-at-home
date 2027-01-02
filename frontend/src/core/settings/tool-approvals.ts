/**
 * Settings → Tool approvals (fork feature, FORK.md "Calls to MCP servers ask
 * first"): whether a call to an MCP server waits for a person, and which servers
 * run without asking. Both apply server-wide, so only administrators write them.
 *
 * The server keeps one override per value, and a null one means config.yaml.
 * Every PUT sends both, because it replaces the whole set.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { fetch, getCsrfHeaders } from "@/core/api/fetcher";
import { FEATURES_QUERY_KEY } from "@/core/features/query";

import { readError } from "./run-limits";

const ENDPOINT = "/api/settings/tool-approvals";
const TOOL_APPROVALS_QUERY_KEY = ["settings", "tool-approvals"] as const;

export interface ToolApprovalOverrides {
  enabled: boolean | null;
  allow_mcp_servers: string[] | null;
}

export interface ToolApprovalResponse {
  overrides: ToolApprovalOverrides;
  effective: {
    enabled: boolean;
    allow_mcp_servers: string[];
    /** An agent asks before it changes its own instructions or a skill. */
    asks_before_agent_changes: boolean;
    reviews_other_tools: boolean;
  };
  config: { enabled: boolean; allow_mcp_servers: string[] };
  personal_servers: { id: string; name: string }[];
}

export interface ApprovalServer {
  /** What `allow_mcp_servers` stores: a name, or a personal connection's id. */
  id: string;
  name: string;
  /** `unused`: allowed, but no switched-on server of this list has the name. */
  kind: "deployment" | "personal" | "unused";
  allowed: boolean;
}

/**
 * The servers the page offers: the switched-on deployment servers, the
 * caller's own connections, and every allowed entry that is neither, so that it
 * can be taken back. `deployment` is undefined while it is not known, and then
 * nothing may be called unused.
 */
export function approvalServers(
  { effective, personal_servers }: ToolApprovalResponse,
  deployment: Record<string, { enabled: boolean }> | undefined,
): ApprovalServer[] {
  const allowed = new Set(effective.allow_mcp_servers);
  const row = (id: string, name: string, kind: ApprovalServer["kind"]) => ({
    id,
    name,
    kind,
    allowed: allowed.has(id),
  });
  const rows = [
    ...Object.entries(deployment ?? {})
      .filter(([, server]) => server.enabled)
      .map(([name]) => row(name, name, "deployment")),
    ...personal_servers.map(({ id, name }) => row(id, name, "personal")),
  ];
  const listed = new Set(rows.map(({ id }) => id));
  const rest = effective.allow_mcp_servers.filter((id) => !listed.has(id));
  return [
    ...rows,
    ...rest.map((id) => row(id, id, deployment ? "unused" : "deployment")),
  ];
}

/** The list to save after one server was switched; the others keep their place. */
export function withServer(list: string[], id: string, allowed: boolean) {
  const others = list.filter((item) => item !== id);
  return allowed ? [...others, id] : others;
}

async function request(init?: RequestInit): Promise<ToolApprovalResponse> {
  const response = await fetch(ENDPOINT, init);
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  return (await response.json()) as ToolApprovalResponse;
}

export function useToolApprovals(enabled = true) {
  return useQuery({
    queryKey: TOOL_APPROVALS_QUERY_KEY,
    queryFn: () => request({ cache: "no-store" }),
    enabled,
  });
}

export function useSaveToolApprovals() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (overrides: ToolApprovalOverrides) =>
      request({
        method: "PUT",
        headers: { "Content-Type": "application/json", ...getCsrfHeaders() },
        body: JSON.stringify(overrides),
      }),
    onSuccess: (response) => {
      client.setQueryData(TOOL_APPROVALS_QUERY_KEY, response);
      // The composer shows Ask and Auto only while approval is on.
      return client.invalidateQueries({ queryKey: FEATURES_QUERY_KEY });
    },
  });
}
