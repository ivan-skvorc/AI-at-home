import { afterEach, describe, expect, it, rs } from "@rstest/core";
import { cleanup, render, screen, within } from "@testing-library/react";

import { SidebarProvider } from "@/components/ui/sidebar";
import {
  PluginNavigation,
  PluginStartNavigation,
} from "@/components/workspace/plugin-navigation";
import { WorkspaceHeader } from "@/components/workspace/workspace-header";
import type { PluginSurface } from "@/core/extensions/contracts";
import type { LoadedContribution } from "@/core/extensions/registry";

const state = rs.hoisted(() => ({
  entries: [] as unknown[],
  pathname: "/workspace/chats/new",
}));

rs.mock("next/navigation", () => ({
  useRouter: () => ({ push: rs.fn(), replace: rs.fn(), refresh: rs.fn() }),
  usePathname: () => state.pathname,
}));

// The header itself calls no query hook (it renders without a QueryClient);
// only the start-entries slot the sidebar passes in reads the plugin list.
rs.mock("@/core/extensions/hooks", () => ({
  useFrontendExtensions: () => ({ data: state.entries }),
}));

rs.mock("@/env", () => ({
  env: { NEXT_PUBLIC_STATIC_WEBSITE_ONLY: "false" },
}));

// Hermetic labels: the assertions are about which entries exist, not about
// how they are worded, so a copy edit must not turn this file red.
rs.mock("@/core/i18n/hooks", () => ({
  useI18n: () => ({
    locale: "en-US",
    changeLocale: rs.fn(),
    t: {
      sidebar: { newChat: "New chat" },
      democracy: { launch: "Democracy" },
      imageGeneration: { launch: "Image" },
      extensions: { navigation: "Extensions" },
    },
  }),
}));

afterEach(() => {
  rs.restoreAllMocks();
  cleanup();
  state.entries = [];
  state.pathname = "/workspace/chats/new";
});

function renderHeader() {
  return render(
    <SidebarProvider>
      <WorkspaceHeader />
    </SidebarProvider>,
  );
}

function page(
  id: string,
  label: string,
  placement?: "start" | "extensions",
): PluginSurface {
  return {
    id,
    slot: "page",
    title: label,
    navigation: { label, icon: "box", placement },
    mount: () => ({ dispose: () => undefined }),
  };
}

/** One enabled plugin with the given pages, as `useFrontendExtensions` returns it. */
function installPages(...surfaces: PluginSurface[]) {
  const entry: LoadedContribution = {
    namespace: "cad-design",
    module: "cad-design",
    entry: null,
    title: "CAD design",
    description: "",
    settings: { enabled: true },
    extension: { apiVersion: 1, module: "cad-design", surfaces },
  };
  state.entries = [entry];
}

/** The header and the Extensions group, wired as `workspace-sidebar.tsx` wires them. */
function renderSidebarTop() {
  return render(
    <SidebarProvider>
      <div data-testid="header">
        <WorkspaceHeader startEntries={<PluginStartNavigation />} />
      </div>
      <div data-testid="content">
        <PluginNavigation />
      </div>
    </SidebarProvider>,
  );
}

function hrefsIn(element: HTMLElement) {
  return within(element)
    .queryAllByRole("link")
    .map((link) => link.getAttribute("href") ?? "");
}

/**
 * The sidebar is the fork's shop window in the app, the way the README's
 * bullet list is outside it, and image generation was deliberately taken out
 * of both: the media tools stay bound and `/workspace/image/new` still
 * renders, but nothing offers the feature to a user whose machine may have no
 * GPU behind it.
 *
 * That is an invariant with a silent broken state. Re-adding the entry — by
 * hand, or by an upstream merge landing on this file — breaks no build, fails
 * no type check, and renders perfectly; it just puts the feature back in the
 * window. So the assertions below are written against the *link target*
 * rather than the label, because a route is what an entry point actually is,
 * and they name the two entries that must survive so that "no image entry"
 * cannot be satisfied by a header that renders nothing at all.
 */
describe("WorkspaceHeader", () => {
  it("offers no route into image generation", () => {
    renderHeader();

    const hrefs = screen
      .getAllByRole("link")
      .map((link) => link.getAttribute("href") ?? "");

    expect(hrefs.some((href) => href.startsWith("/workspace/image"))).toBe(
      false,
    );
  });

  it("still offers New chat and Democracy", () => {
    renderHeader();

    const hrefs = screen
      .getAllByRole("link")
      .map((link) => link.getAttribute("href") ?? "");

    expect(hrefs).toContain("/workspace/chats/new");
    expect(hrefs).toContain("/workspace/democracy/new");
  });

  it("lists a start-placed extension page right after Democracy, and only there", () => {
    installPages(
      page("designs", "Designs", "start"),
      page("library", "My bookmarks", "extensions"),
      page("notes", "Notes"),
    );
    state.pathname = "/workspace/extensions/cad-design/designs";
    renderSidebarTop();

    const header = hrefsIn(screen.getByTestId("header"));
    expect(header).toEqual([
      "/workspace/chats/new",
      "/workspace/democracy/new",
      "/workspace/extensions/cad-design/designs",
    ]);
    const designs = within(screen.getByTestId("header")).getByRole("link", {
      name: "Designs",
    });
    // The same look as New chat and Democracy, and active on its own page.
    expect(designs.className).toContain("text-muted-foreground");
    expect(designs.getAttribute("data-active")).toBe("true");

    // Extensions-placed and unplaced pages stay in the Extensions group.
    const content = screen.getByTestId("content");
    expect(within(content).getByText("Extensions")).toBeTruthy();
    expect(hrefsIn(content)).toEqual([
      "/workspace/extensions/cad-design/library",
      "/workspace/extensions/cad-design/notes",
    ]);
  });

  it("drops the Extensions group when every entry is placed under New chat", () => {
    installPages(page("designs", "Designs", "start"));
    renderSidebarTop();

    const content = screen.getByTestId("content");
    expect(content.childElementCount).toBe(0);
    expect(within(content).queryByText("Extensions")).toBeNull();
    expect(hrefsIn(screen.getByTestId("header"))).toContain(
      "/workspace/extensions/cad-design/designs",
    );
  });
});
