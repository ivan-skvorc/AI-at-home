import { cookies } from "next/headers";
import { Toaster } from "sonner";

import { QueryClientProvider } from "@/components/query-client-provider";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
// Direct file import (not the barrel): this server component must reach the
// client viewport across a proper "use client" boundary without pulling the
// whole chats barrel into the server module graph.
import { KeepAliveChatViewport } from "@/components/workspace/chats/keep-alive-chat-viewport";
import { CommandPalette } from "@/components/workspace/command-palette";
import { FolderOrphanOfferHost } from "@/components/workspace/folder-ledger/folder-orphan-offer";
import { GatewayOfflineBanner } from "@/components/workspace/gateway-offline-banner";
import { ModelLoadErrorBanner } from "@/components/workspace/model-load-error-banner";
import { SettingsDialogHost } from "@/components/workspace/settings";
import { AutoTitlePreferenceSync } from "@/components/workspace/settings/auto-title-preference-sync";
import { WorkspaceSidebarScheduleProvider } from "@/components/workspace/sidebar-schedule-status";
import { WorkspaceSettingsDeepLink } from "@/components/workspace/workspace-settings-deep-link";
import { WorkspaceSidebar } from "@/components/workspace/workspace-sidebar";
import { ExtensionPageBootstrap } from "@/core/extensions/hooks";
import {
  NAV_LAYOUT_COOKIE,
  parseNavLayoutCookie,
} from "@/core/settings/nav-layout";
import { UserPreferencesBoundary } from "@/core/settings/user-preferences-boundary";
import { LiveChatSlotsProvider } from "@/core/threads/live-chat-slots-context";
import { ReadAloudConfigProvider } from "@/core/voice-input/read-aloud-context";

function parseSidebarOpenCookie(
  value: string | undefined,
): boolean | undefined {
  if (value === "true") return true;
  if (value === "false") return false;
  return undefined;
}

export async function WorkspaceContent({
  children,
  gatewayUnavailable = false,
}: Readonly<{
  children: React.ReactNode;
  gatewayUnavailable?: boolean;
}>) {
  const cookieStore = await cookies();
  const initialSidebarOpen = parseSidebarOpenCookie(
    cookieStore.get("sidebar_state")?.value,
  );
  // The nav order is a client preference, but the cookie mirror lets the
  // first paint use it instead of the shipped order.
  const initialNavLayout = parseNavLayoutCookie(
    cookieStore.get(NAV_LAYOUT_COOKIE)?.value,
  );

  return (
    <QueryClientProvider>
      <UserPreferencesBoundary>
        <ExtensionPageBootstrap />
        <SidebarProvider className="h-screen" defaultOpen={initialSidebarOpen}>
          <WorkspaceSidebarScheduleProvider>
            <LiveChatSlotsProvider>
              <ReadAloudConfigProvider>
                <WorkspaceSidebar initialNavLayout={initialNavLayout} />
                <SidebarInset className="min-w-0">
                  <GatewayOfflineBanner
                    gatewayUnavailable={gatewayUnavailable}
                  />
                  <ModelLoadErrorBanner
                    gatewayUnavailable={gatewayUnavailable}
                  />
                  {/* Persistent keep-alive host for chat tabs. Mounted above the
                  route so navigating between chats never remounts them; hidden
                  (but still mounted) on non-chat workspace routes. */}
                  <KeepAliveChatViewport />
                  {children}
                </SidebarInset>
              </ReadAloudConfigProvider>
            </LiveChatSlotsProvider>
          </WorkspaceSidebarScheduleProvider>
        </SidebarProvider>
        <CommandPalette />
        {/* Above every route, so each delete path (sidebar, chats page,
        projects, bulk actions) reaches the folder-ledger orphan offer. */}
        <FolderOrphanOfferHost />
        <SettingsDialogHost />
        {/* Inside the preferences boundary, so an account switch remounts it
        and the new account's conversation-title preference is adopted. */}
        <AutoTitlePreferenceSync />
        <WorkspaceSettingsDeepLink />
        <Toaster position="top-center" />
      </UserPreferencesBoundary>
    </QueryClientProvider>
  );
}
