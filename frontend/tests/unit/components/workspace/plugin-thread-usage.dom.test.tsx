import {
  afterEach,
  beforeEach,
  describe,
  expect,
  rs,
  test,
} from "@rstest/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, waitFor } from "@testing-library/react";

import { usePluginThreadUsage } from "@/components/workspace/plugin-thread-usage";
import type {
  SurfaceContext,
  SurfaceThreadUsageHandle,
} from "@/core/extensions/contracts";
import { mountSurface, type HostThreadUsage } from "@/core/extensions/surfaces";
import { I18nContext } from "@/core/i18n/context";
import { enUS } from "@/core/i18n/locales/en-US";
import { threadTokenUsageQueryKey } from "@/core/threads/token-usage";

/**
 * `SurfaceContext.threadUsage` in two halves: the host hook that renders the
 * chat header's indicator inside a plugin element (real React, a real query
 * client and the real token-usage query over a fake Gateway), and the page
 * wrapper in `mountSurface` that checks what the page passes and fences the
 * handle once it or the page is gone.
 */

const state = rs.hoisted(() => ({
  tokenUsageEnabled: true,
  /** Total tokens the fake Gateway reports per thread; absent answers 404. */
  totals: {} as Record<string, number>,
  requests: [] as string[],
}));

rs.mock("@/core/api/fetcher", () => ({
  // `fetchThreadTokenUsage` passes the URL as a string.
  fetch: async (url: string) => {
    const id = decodeURIComponent(
      /\/api\/threads\/([^/]+)\/token-usage$/.exec(url)?.[1] ?? "",
    );
    state.requests.push(id);
    const total = state.totals[id];
    if (total === undefined) return new Response(null, { status: 404 });
    return Response.json({
      thread_id: id,
      total_tokens: total,
      total_input_tokens: total - 1,
      total_output_tokens: 1,
      total_runs: 1,
      by_model: {},
      by_caller: { lead_agent: total, subagent: 0, middleware: 0 },
      context_usage: {
        token_count: total,
        max_context_tokens: 1000,
        limit_tokens: 1000,
        percentage: total / 10,
      },
    });
  },
  getCsrfHeaders: () => ({}),
}));
rs.mock("@/core/models/hooks", () => ({
  useModels: () => ({
    models: [],
    tokenUsageEnabled: state.tokenUsageEnabled,
  }),
}));

let host!: HostThreadUsage;

function Harness() {
  const usage = usePluginThreadUsage();
  host = usage.host;
  return <>{usage.portals}</>;
}

function renderHost() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <I18nContext.Provider
        value={{ locale: "en-US", setLocale: () => undefined, t: enUS }}
      >
        <Harness />
      </I18nContext.Provider>
    </QueryClientProvider>,
  );
  return client;
}

/** A plugin element in the document, as a page would pass it. */
function pluginElement() {
  const element = document.createElement("div");
  document.body.append(element);
  return element;
}

/** The host's shadow root inside the plugin element. */
function shadowIn(element: HTMLElement) {
  return (
    element.querySelector('[data-slot="composer-controls-host"]')?.shadowRoot ??
    null
  );
}

function indicatorIn(element: HTMLElement) {
  return (
    shadowIn(element)?.querySelector<HTMLElement>(
      '[data-slot="plugin-thread-usage"]',
    ) ?? null
  );
}

beforeEach(() => {
  state.tokenUsageEnabled = true;
  state.totals = { t1: 321, t2: 654 };
  state.requests = [];
});

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  rs.restoreAllMocks();
});

describe("the host's thread usage indicator on a plugin page", () => {
  test("mount shows the thread's usage, setThread follows the page, and null shows nothing", async () => {
    renderHost();
    const element = pluginElement();
    let handle!: SurfaceThreadUsageHandle;
    act(() => {
      handle = host.mount(element, "t1");
    });
    await waitFor(() =>
      expect(indicatorIn(element)?.textContent).toContain("321"),
    );
    expect(indicatorIn(element)?.textContent).toContain(enUS.tokenUsage.label);

    act(() => handle.setThread("t2"));
    await waitFor(() =>
      expect(indicatorIn(element)?.textContent).toContain("654"),
    );
    // The previous thread's numbers are not carried into the next one.
    expect(indicatorIn(element)?.textContent).not.toContain("321");

    act(() => handle.setThread(null));
    expect(indicatorIn(element)).toBeNull();
    // The host element stays in place for the page's next thread.
    expect(shadowIn(element)).not.toBeNull();
    expect(state.requests).toEqual(["t1", "t2"]);
  });

  test("without token accounting it is the context badge, as in the chat header", async () => {
    state.tokenUsageEnabled = false;
    renderHost();
    const element = pluginElement();
    act(() => {
      host.mount(element, "t1");
    });
    await waitFor(() =>
      expect(
        indicatorIn(element)?.querySelector(
          `[aria-label="${enUS.contextUsage.badgeAriaLabel("32.1")}"]`,
        ),
      ).not.toBeNull(),
    );
  });

  test("refresh invalidates the current thread's token-usage query only", async () => {
    const client = renderHost();
    const invalidate = rs.spyOn(client, "invalidateQueries");
    const element = pluginElement();
    let handle!: SurfaceThreadUsageHandle;
    act(() => {
      handle = host.mount(element, "t1");
    });
    await waitFor(() =>
      expect(indicatorIn(element)?.textContent).toContain("321"),
    );

    state.totals.t1 = 400;
    act(() => handle.refresh());
    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: threadTokenUsageQueryKey("t1"),
    });
    await waitFor(() =>
      expect(indicatorIn(element)?.textContent).toContain("400"),
    );

    // With no thread there is nothing to read again.
    act(() => handle.setThread(null));
    act(() => handle.refresh());
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  test("dispose unmounts one indicator and removes its host element", async () => {
    renderHost();
    const first = pluginElement();
    const second = pluginElement();
    let handle!: SurfaceThreadUsageHandle;
    act(() => {
      handle = host.mount(first, "t1");
      host.mount(second, "t2");
    });
    await waitFor(() => {
      expect(indicatorIn(first)?.textContent).toContain("321");
      expect(indicatorIn(second)?.textContent).toContain("654");
    });
    const container = shadowIn(first)!.querySelector<HTMLElement>(
      '[data-slot="composer-controls"]',
    )!;

    act(() => handle.dispose());
    expect(first.childElementCount).toBe(0);
    // The portal is unmounted, not only detached with the host element.
    expect(container.childElementCount).toBe(0);
    expect(indicatorIn(second)?.textContent).toContain("654");
    act(() => handle.dispose());
    expect(indicatorIn(second)).not.toBeNull();
  });
});

describe("the page wrapper around threadUsage", () => {
  function hostHandle() {
    return {
      setThread: rs.fn<(threadId: string | null) => void>(),
      refresh: rs.fn<() => void>(),
      dispose: rs.fn<() => void>(),
    };
  }

  function mountPage(fake: HostThreadUsage) {
    let usage!: NonNullable<SurfaceContext["threadUsage"]>;
    const end = mountSurface(
      document.createElement("div"),
      {
        id: "designs",
        slot: "page",
        title: "Designs",
        mount(_root, context) {
          usage = context.threadUsage!;
          return { dispose: rs.fn() };
        },
      },
      {
        namespace: "cad-design",
        locale: "en",
        settings: {},
        callBackend: rs.fn(),
        threadUsage: fake,
      },
      rs.fn(),
    );
    return { usage, end };
  }

  test("checks the page's element and thread ids; absent means null", () => {
    const handle = hostHandle();
    const mount = rs.fn<HostThreadUsage["mount"]>(() => handle);
    const { usage } = mountPage({ mount });
    const slot = document.createElement("div");

    usage.mount(slot);
    usage.mount(slot, { threadId: null });
    const kept = usage.mount(slot, { threadId: "x".repeat(128) });
    expect(mount.mock.calls.map(([, threadId]) => threadId)).toEqual([
      null,
      null,
      "x".repeat(128),
    ]);
    for (const threadId of ["", "x".repeat(129), 42, {}]) {
      expect(() => usage.mount(slot, { threadId: threadId as string })).toThrow(
        TypeError,
      );
      expect(() => kept.setThread(threadId as string)).toThrow(TypeError);
    }
    expect(() => usage.mount({} as HTMLElement)).toThrow(TypeError);
    expect(mount).toHaveBeenCalledTimes(3);
    expect(handle.setThread).not.toHaveBeenCalled();

    kept.setThread("t2");
    kept.setThread(null);
    expect(handle.setThread.mock.calls).toEqual([["t2"], [null]]);
  });

  test("calls after dispose or after the page ends do nothing", () => {
    const handles = [hostHandle(), hostHandle(), hostHandle()];
    handles[2]!.dispose.mockImplementation(() => {
      throw new Error("host cleanup failed");
    });
    let next = 0;
    const mount = rs.fn<HostThreadUsage["mount"]>(() => handles[next++]!);
    const { usage, end } = mountPage({ mount });
    const slot = document.createElement("div");

    const disposed = usage.mount(slot, { threadId: "t1" });
    disposed.dispose();
    disposed.dispose();
    disposed.setThread("t2");
    disposed.refresh();
    expect(handles[0]!.dispose).toHaveBeenCalledTimes(1);
    expect(handles[0]!.setThread).not.toHaveBeenCalled();
    expect(handles[0]!.refresh).not.toHaveBeenCalled();

    const live = usage.mount(slot, { threadId: "t1" });
    const failing = usage.mount(slot, { threadId: "t1" });
    live.refresh();
    expect(handles[1]!.refresh).toHaveBeenCalledTimes(1);
    // A host cleanup failure stays inside the wrapper.
    expect(() => failing.dispose()).not.toThrow();

    end();
    // The page's end disposes what it left mounted, once.
    expect(handles[1]!.dispose).toHaveBeenCalledTimes(1);
    live.setThread("t2");
    live.refresh();
    live.dispose();
    expect(handles[1]!.setThread).not.toHaveBeenCalled();
    expect(handles[1]!.refresh).toHaveBeenCalledTimes(1);
    expect(handles[1]!.dispose).toHaveBeenCalledTimes(1);
    expect(handles[2]!.dispose).toHaveBeenCalledTimes(1);
    expect(() => usage.mount(slot, { threadId: "t1" })).toThrow();
    expect(mount).toHaveBeenCalledTimes(3);
  });
});
