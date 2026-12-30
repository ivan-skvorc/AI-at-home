"use client";

import { UsersRoundIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode } from "react";

import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { useI18n } from "@/core/i18n/hooks";
import { env } from "@/env";
import { cn } from "@/lib/utils";

import { NAV_ITEMS } from "./nav-registry";
import { useWorkspaceSidebarExpanded } from "./workspace-sidebar-frame";
import { WorkspaceSidebarTrigger } from "./workspace-sidebar-trigger";

export function WorkspaceHeader({
  className,
  startEntries,
}: {
  className?: string;
  /**
   * Menu items listed right after Democracy: the extension pages placed under
   * New chat. A slot, so this header calls no query hook of its own.
   */
  startEntries?: ReactNode;
}) {
  const { t } = useI18n();
  const { isMobile } = useSidebar();
  const isSidebarOpen = useWorkspaceSidebarExpanded();
  const pathname = usePathname();
  const newChat = NAV_ITEMS.find((item) => item.key === "new-chat");
  const newChatTarget =
    newChat?.target.kind === "link" ? newChat.target : undefined;
  const NewChatIcon = newChat?.icon;
  return (
    <>
      <div
        className={cn(
          "group/workspace-header flex h-12 flex-col justify-center",
          className,
        )}
      >
        {!isSidebarOpen ? (
          <div className="group-has-data-[collapsible=icon]/sidebar-wrapper:-translate-y flex w-full cursor-pointer items-center justify-center">
            <div
              className={cn(
                "text-primary block pt-1 font-serif group-hover/workspace-header:hidden",
                isMobile && "hidden",
              )}
            >
              DF
            </div>
            <WorkspaceSidebarTrigger
              className={cn(
                "pl-2",
                !isMobile && "hidden group-hover/workspace-header:block",
              )}
            />
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            {env.NEXT_PUBLIC_STATIC_WEBSITE_ONLY === "true" ? (
              <Link href="/" className="text-primary ml-2 font-serif">
                DeerFlow
              </Link>
            ) : (
              <div className="text-primary ml-2 cursor-default font-serif">
                DeerFlow
              </div>
            )}
            <WorkspaceSidebarTrigger />
          </div>
        )}
      </div>
      <SidebarMenu>
        <SidebarMenuItem>
          {newChat && newChatTarget && NewChatIcon && (
            <SidebarMenuButton
              isActive={newChatTarget.matches(pathname)}
              asChild
            >
              <Link className="text-muted-foreground" href={newChatTarget.href}>
                <NewChatIcon size={16} />
                <span>{newChat.label(t)}</span>
              </Link>
            </SidebarMenuButton>
          )}
        </SidebarMenuItem>
        {/* Democracy sits directly under New chat because it is the same kind of
            action — start a conversation — and it navigates to its own setup
            page for the same reason New chat navigates: the roster and the cost
            warning need a page, not a modal over whatever was already open. */}
        <SidebarMenuItem>
          <SidebarMenuButton
            isActive={pathname.startsWith("/workspace/democracy")}
            asChild
          >
            <Link
              className="text-muted-foreground"
              href="/workspace/democracy/new"
            >
              <UsersRoundIcon size={16} />
              <span>{t.democracy.launch}</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
        {startEntries}
        {/* No image-generation entry here, deliberately. Generation still
            works — the media tools stay bound and `/workspace/image/new`
            still renders — but the feature is no longer advertised in the
            sidebar or the README, so the shop window does not promise a GPU
            this install may not have. Re-adding a SidebarMenuButton pointing
            at `/workspace/image` is how that decision gets silently undone,
            which is what `workspace-header.dom.test.tsx` watches for. */}
      </SidebarMenu>
    </>
  );
}
