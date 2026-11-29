"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { useFrontendExtensions } from "@/core/extensions/hooks";
import {
  pluginNavigationPages,
  pluginPageTitle,
  type PluginNavigationPlacement,
} from "@/core/extensions/pages";
import { extensionIcon } from "@/core/extensions/registry";
import { useI18n } from "@/core/i18n/hooks";
import { cn } from "@/lib/utils";

function usePluginNavigationPages(placement: PluginNavigationPlacement) {
  const query = useFrontendExtensions();
  return pluginNavigationPages(query.data ?? [], placement);
}

/** Sidebar rows for plugin pages; each keeps a tooltip for the collapsed sidebar. */
function PluginNavigationItems({
  pages,
  muted,
}: {
  pages: ReturnType<typeof pluginNavigationPages>;
  muted?: boolean;
}) {
  const pathname = usePathname();
  const { locale } = useI18n();
  return pages.map(({ surface, href, icon }) => {
    const Icon = extensionIcon(icon);
    const title = pluginPageTitle(surface, locale);
    return (
      <SidebarMenuItem key={href}>
        <SidebarMenuButton asChild isActive={pathname === href} tooltip={title}>
          <Link href={href} className={cn(muted && "text-muted-foreground")}>
            <Icon size={16} />
            <span>{title}</span>
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  });
}

/**
 * Pages placed under New chat (`navigation.placement: "start"`): bare menu
 * items for `WorkspaceHeader`'s menu, styled like New chat and Democracy.
 */
export function PluginStartNavigation() {
  const pages = usePluginNavigationPages("start");
  return <PluginNavigationItems pages={pages} muted />;
}

/** The Extensions group; it is not rendered when no entry is left for it. */
export function PluginNavigation() {
  const pages = usePluginNavigationPages("extensions");
  const { t } = useI18n();
  if (!pages.length) return null;
  return (
    <SidebarGroup>
      <SidebarGroupLabel>{t.extensions.navigation}</SidebarGroupLabel>
      <SidebarMenu>
        <PluginNavigationItems pages={pages} />
      </SidebarMenu>
    </SidebarGroup>
  );
}
