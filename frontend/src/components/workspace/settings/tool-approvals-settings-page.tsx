"use client";

import { Loader2Icon } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/core/auth/AuthProvider";
import { useI18n } from "@/core/i18n/hooks";
import { useMCPConfig } from "@/core/mcp/hooks";
import {
  approvalServers,
  useSaveToolApprovals,
  useToolApprovals,
  withServer,
  type ToolApprovalOverrides,
  type ToolApprovalResponse,
} from "@/core/settings/tool-approvals";
import { isStaticWebsiteOnly } from "@/core/static-mode";

import { SettingsSection } from "./settings-section";

/**
 * Settings → Tool approvals (fork feature): the switch for approving calls to
 * MCP servers, and the servers that run without asking. Server-wide, so the nav
 * entry is hidden for everyone but administrators and the page guards again in
 * case a deep link opens it. A switch saves at once; there is no draft.
 */
export function ToolApprovalsSettingsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const copy = t.settings.toolApprovals;
  const canManage = user?.system_role === "admin" && !isStaticWebsiteOnly();
  const query = useToolApprovals(canManage);

  return (
    <SettingsSection title={copy.title} description={copy.description}>
      {!canManage ? (
        <p className="text-muted-foreground text-sm">{copy.adminOnly}</p>
      ) : query.data ? (
        <ToolApprovals data={query.data} />
      ) : query.isError ? (
        <div className="space-y-2">
          <p className="text-destructive text-sm">{copy.loadError}</p>
          <Button variant="outline" size="sm" onClick={() => query.refetch()}>
            {copy.retry}
          </Button>
        </div>
      ) : (
        <Loader2Icon
          className="text-muted-foreground size-4 animate-spin"
          aria-hidden
        />
      )}
    </SettingsSection>
  );
}

function ToolApprovals({ data }: { data: ToolApprovalResponse }) {
  const { t } = useI18n();
  const copy = t.settings.toolApprovals;
  const save = useSaveToolApprovals();
  const deployment = useMCPConfig("deployment");
  const { effective, overrides } = data;
  const servers = approvalServers(data, deployment.config?.mcp_servers);

  const change = (values: Partial<ToolApprovalOverrides>) =>
    save.mutate(
      { ...overrides, ...values },
      {
        onSuccess: () => toast.success(copy.saved),
        onError: (error) => toast.error(copy.saveError(error.message)),
      },
    );

  const source = (key: keyof ToolApprovalOverrides) =>
    overrides[key] === null ? (
      <Badge variant="outline">{copy.sourceYaml}</Badge>
    ) : (
      <>
        <Badge variant="secondary">{copy.sourceSettings}</Badge>
        <Button
          variant="link"
          size="sm"
          className="h-auto p-0"
          disabled={save.isPending}
          onClick={() => change({ [key]: null })}
        >
          {copy.useYaml}
        </Button>
      </>
    );

  return (
    <div className="space-y-4">
      <section className="flex items-start justify-between gap-4 rounded-md border p-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-medium">{copy.askTitle}</h3>
            {source("enabled")}
          </div>
          <p className="text-muted-foreground text-sm">
            {effective.enabled ? copy.askOn : copy.askOff}{" "}
            {effective.asks_before_agent_changes && `${copy.agentChangesAsk} `}
            {/* Off goes back to config.yaml, which may have the whole policy off. */}
            {effective.asks_before_agent_changes &&
              data.config.enabled &&
              `${copy.agentChangesStay} `}
            {effective.reviews_other_tools
              ? copy.otherToolsAsk
              : copy.otherToolsNever}
          </p>
        </div>
        <Switch
          aria-label={copy.askTitle}
          checked={effective.enabled}
          disabled={save.isPending}
          onCheckedChange={(enabled) => change({ enabled })}
        />
      </section>

      {effective.enabled && (
        <section className="space-y-3 rounded-md border p-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-medium">{copy.serversTitle}</h3>
              {source("allow_mcp_servers")}
            </div>
            <p className="text-muted-foreground text-sm">
              {copy.serversDescription}
            </p>
          </div>
          {deployment.error && (
            <p className="text-destructive text-sm" role="alert">
              {copy.serversLoadError}
            </p>
          )}
          {servers.length === 0 ? (
            !deployment.isLoading &&
            !deployment.error && (
              <p className="text-muted-foreground text-sm">
                {copy.serversEmpty}
              </p>
            )
          ) : (
            <ul className="divide-y">
              {servers.map((server) => (
                <li
                  key={server.id}
                  className="flex items-center justify-between gap-4 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm break-all">{server.name}</p>
                    {server.kind !== "deployment" && (
                      <p className="text-muted-foreground text-xs">
                        {server.kind === "personal"
                          ? copy.serverPersonal
                          : copy.serverUnused}
                      </p>
                    )}
                  </div>
                  <Switch
                    aria-label={copy.serverLabel(server.name)}
                    checked={server.allowed}
                    disabled={save.isPending}
                    onCheckedChange={(allowed) =>
                      change({
                        allow_mcp_servers: withServer(
                          effective.allow_mcp_servers,
                          server.id,
                          allowed,
                        ),
                      })
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <p className="text-muted-foreground text-xs">{copy.appliesNext}</p>
    </div>
  );
}
