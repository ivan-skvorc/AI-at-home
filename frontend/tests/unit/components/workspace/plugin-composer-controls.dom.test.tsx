import {
  afterEach,
  beforeEach,
  describe,
  expect,
  rs,
  test,
} from "@rstest/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useEffect, type ReactNode } from "react";

import { PluginSurfaces } from "@/components/workspace/plugin-surfaces";
import type {
  SurfaceComposerControlsHandle,
  SurfaceComposerControlsOptions,
  SurfaceContext,
  SurfaceRunContext,
} from "@/core/extensions/contracts";
import type { LoadedContribution } from "@/core/extensions/registry";
import { I18nContext } from "@/core/i18n/context";
import { enUS } from "@/core/i18n/locales/en-US";
import { effortForSelection, getResolvedMode } from "@/core/models/reasoning";
import type { Model } from "@/core/models/types";
import { useThreadSettings } from "@/core/settings/hooks";
import { THREAD_CONTEXT_KEY_PREFIX } from "@/core/settings/local";
import {
  getThreadContextSnapshot,
  getThreadSettingsSnapshot,
  holdThreadContext,
  resolveThreadContext,
} from "@/core/settings/store";
import { threadTokenUsageQueryKey } from "@/core/threads/token-usage";

/**
 * `SurfaceContext.composerControls` with real React, the real settings store
 * and the real composer components: a plugin page gets the chat's picker,
 * mode menu and effort menu inside its own element, its choice is kept under
 * the page's scope, and nothing stays mounted after dispose or the page.
 */

const state = rs.hoisted(() => ({
  entries: [] as unknown[],
  models: [] as unknown[],
  // Next's router is stable across renders; a new one would remount the page.
  router: { push: () => undefined },
}));

rs.mock("next/navigation", () => ({
  useRouter: () => state.router,
}));
rs.mock("@/core/auth/AuthProvider", () => ({
  useAuth: () => ({ user: { id: "alice" } }),
}));
rs.mock("@/core/extensions/hooks", () => ({
  useFrontendExtensions: () => ({
    data: state.entries,
    isPending: false,
    isSuccess: true,
  }),
  useFrontendServices: () => ({}),
}));
rs.mock("@/core/models/hooks", () => ({
  useModels: () => ({ models: state.models }),
}));

const SMART = {
  id: "smart",
  name: "smart",
  model: "smart",
  display_name: "Smart Model",
  supports_thinking: true,
  supports_reasoning_effort: true,
};
const PLAIN = {
  id: "plain",
  name: "plain",
  model: "plain",
  display_name: "Plain Model",
  supports_thinking: false,
  supports_reasoning_effort: false,
};
const WORKFLOWS = {
  namespace: "community.workflows",
  module: null,
  entry: null,
  title: "Script workflows",
  description: "",
  settings: { enabled: true },
};

let mounts: { slot: HTMLElement; context: SurfaceContext }[] = [];
let disposePage = rs.fn();

/** Installs the page; with a key it mounts one set of controls itself. */
function install(
  storageKey?: string,
  onChange?: (c: SurfaceRunContext) => void,
) {
  const handles: SurfaceComposerControlsHandle[] = [];
  const entry: LoadedContribution = {
    namespace: "cad-design",
    module: "cad-design",
    entry: null,
    title: "CAD design",
    description: "",
    settings: { enabled: true },
    viewer_id: "viewer",
    extension: {
      apiVersion: 1,
      module: "cad-design",
      surfaces: [
        {
          id: "designs",
          slot: "page",
          title: "Designs",
          mount(root, context) {
            const slot = document.createElement("div");
            root.append(slot);
            mounts.push({ slot, context });
            if (storageKey !== undefined) {
              handles.push(
                context.composerControls!.mount(slot, {
                  storageKey,
                  onChange,
                }),
              );
            }
            return { dispose: disposePage };
          },
        },
      ],
    },
  };
  state.entries = [entry, ...state.entries];
  return handles;
}

function renderPage(
  // A plugin page also offers the chat header's usage indicator (threadUsage),
  // which reads its thread's usage through react-query.
  client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  }),
  // What else the workspace keeps mounted beside the page, in the same root.
  behind: ReactNode = null,
) {
  return render(
    <QueryClientProvider client={client}>
      <I18nContext.Provider
        value={{ locale: "en-US", setLocale: () => undefined, t: enUS }}
      >
        {behind}
        <PluginSurfaces
          slot="page"
          namespace="cad-design"
          surfaceId="designs"
        />
      </I18nContext.Provider>
    </QueryClientProvider>,
  );
}

/** The controls' own tree: the shadow root the host attached inside the slot. */
function controlsIn(slot: HTMLElement) {
  const host = slot.querySelector<HTMLElement>(
    '[data-slot="composer-controls-host"]',
  );
  const tree = host?.shadowRoot?.querySelector<HTMLElement>(
    '[data-slot="plugin-composer-controls"]',
  );
  if (!tree) throw new Error("controls not mounted");
  return tree;
}

/** The open menu's items by their bold label (the description follows it). */
async function menuItems() {
  const items = await screen.findAllByRole("menuitem");
  return new Map(
    items.map((item) => [
      item.querySelector(".font-bold")?.textContent?.trim() ?? "",
      item,
    ]),
  );
}

async function openModeMenu(slot: HTMLElement, current: string) {
  const trigger = within(controlsIn(slot)).getByRole("button", {
    name: current,
  });
  fireEvent.pointerDown(trigger, { button: 0, pointerType: "mouse" });
  return menuItems();
}

async function chooseMode(slot: HTMLElement, current: string, next: string) {
  const item = (await openModeMenu(slot, current)).get(next);
  if (!item) throw new Error(`no ${next} in the mode menu`);
  fireEvent.click(item);
}

/** Mounts a set of controls in a new element of the page, as page code would. */
function mountControls(options: SurfaceComposerControlsOptions) {
  const slot = document.createElement("div");
  mounts[0]!.slot.append(slot);
  let handle!: SurfaceComposerControlsHandle;
  act(() => {
    handle = mounts[0]!.context.composerControls!.mount(slot, options);
  });
  return { slot, handle };
}

const storedSelection = (key: string) =>
  window.localStorage.getItem(
    `${THREAD_CONTEXT_KEY_PREFIX}plugin:alice:cad-design/designs/${key}`,
  );

beforeEach(() => {
  window.localStorage.clear();
  state.models = [SMART, PLAIN];
  state.entries = [];
  mounts = [];
  disposePage = rs.fn();
});

afterEach(() => {
  cleanup();
  document.head
    .querySelectorAll("style[data-test-host]")
    .forEach((node) => node.remove());
});

describe("composer controls on a plugin page", () => {
  test("render the chat's controls in the page's element and send what the chat sends", async () => {
    const style = document.createElement("style");
    style.dataset.testHost = "";
    style.textContent = ".host-rule{}";
    document.head.append(style);
    const handles = install("first");
    renderPage();
    await waitFor(() => expect(mounts).toHaveLength(1));
    const slot = mounts[0]!.slot;
    await waitFor(() =>
      expect(within(controlsIn(slot)).getByText("Main agent")).toBeTruthy(),
    );
    const shadow = slot.querySelector(
      '[data-slot="composer-controls-host"]',
    )!.shadowRoot!;
    // The host's styles are copied into the controls' own shadow root only.
    expect(
      [...shadow.querySelectorAll("style")].some(
        (node) => node.textContent === ".host-rule{}",
      ),
    ).toBe(true);
    expect(within(controlsIn(slot)).getByText("Smart Model")).toBeTruthy();
    // A new selection follows the account default, resolved as a new chat's is.
    expect(handles[0]!.runContext()).toEqual({
      model_name: "smart",
      mode: "pro",
      thinking_enabled: true,
      is_plan_mode: true,
      subagent_enabled: false,
      reasoning_effort: "medium",
    });
  });

  test("a mode and a model chosen in the controls reach runContext, onChange and the page's stored selection", async () => {
    const changes: SurfaceRunContext[] = [];
    const handles = install("second", (context) => changes.push(context));
    renderPage();
    await waitFor(() => expect(mounts).toHaveLength(1));
    const slot = mounts[0]!.slot;
    await waitFor(() => controlsIn(slot));

    // The composer's modes for a thinking model; no Ultracode without Script workflows.
    const items = await openModeMenu(slot, enUS.inputBox.proMode);
    expect([...items.keys()]).toEqual([
      enUS.inputBox.flashMode,
      enUS.inputBox.reasoningMode,
      enUS.inputBox.proMode,
      enUS.inputBox.ultraMode,
    ]);
    fireEvent.click(items.get(enUS.inputBox.ultraMode)!);
    await waitFor(() =>
      expect(handles[0]!.runContext()).toMatchObject({
        mode: "ultra",
        subagent_enabled: true,
        is_plan_mode: true,
        reasoning_effort: "high",
      }),
    );
    await waitFor(() =>
      expect(changes.at(-1)).toEqual(handles[0]!.runContext()),
    );
    // Ultra brings the subagent picker, as in the composer.
    expect(within(controlsIn(slot)).getByText("Subagent")).toBeTruthy();

    // The model dialog: search, sort controls and the shared rows.
    fireEvent.click(
      within(controlsIn(slot)).getByText("Main agent").closest("button")!,
    );
    expect(
      screen.getByPlaceholderText(enUS.inputBox.searchModels),
    ).toBeTruthy();
    const plain = screen
      .getAllByRole("option")
      .find((option) => option.getAttribute("data-value") === "plain")!;
    fireEvent.click(plain);
    // Without thinking, only `thinking` falls back to `flash`: Ultra stays.
    await waitFor(() =>
      expect(handles[0]!.runContext()).toMatchObject({
        model_name: "plain",
        mode: "ultra",
      }),
    );
    const stored = JSON.parse(
      window.localStorage.getItem(
        `${THREAD_CONTEXT_KEY_PREFIX}plugin:alice:cad-design/designs/second`,
      ) ?? "{}",
    ) as Record<string, unknown>;
    expect(stored).toMatchObject({ model_name: "plain", mode: "ultra" });
  });

  test("Plus Ultracode is offered only with Script workflows and carries its plugin option", async () => {
    state.entries = [WORKFLOWS];
    const handles = install("third");
    renderPage();
    await waitFor(() => expect(mounts).toHaveLength(1));
    const slot = mounts[0]!.slot;
    await waitFor(() => controlsIn(slot));
    await chooseMode(slot, enUS.inputBox.proMode, enUS.inputBox.ultracodeMode);
    await waitFor(() =>
      expect(handles[0]!.runContext()).toMatchObject({
        mode: "ultracode",
        subagent_enabled: true,
        plugin_options: {
          "community.workflows": { mode: "ultracode", model: "smart" },
        },
      }),
    );
  });

  test("dispose and the page's unmount leave nothing mounted, and a remount mounts once", async () => {
    const handles = install("fourth");
    const view = renderPage();
    await waitFor(() => expect(mounts).toHaveLength(1));
    const slot = mounts[0]!.slot;
    await waitFor(() => controlsIn(slot));
    act(() => handles[0]!.dispose());
    expect(slot.childElementCount).toBe(0);
    // The portal is gone too, not only its host element: no controls render anywhere.
    expect(
      document.querySelectorAll('[data-slot="composer-controls-host"]'),
    ).toHaveLength(0);

    const again = mounts[0]!.context.composerControls!.mount(slot);
    await waitFor(() => controlsIn(slot));
    expect(
      slot.querySelectorAll('[data-slot="composer-controls-host"]'),
    ).toHaveLength(1);
    expect(typeof again.runContext().mode).toBe("string");
    view.unmount();
    expect(disposePage).toHaveBeenCalledTimes(1);
    expect(slot.childElementCount).toBe(0);
    expect(
      document.querySelector('[data-slot="plugin-composer-controls"]'),
    ).toBeNull();

    renderPage();
    await waitFor(() => expect(mounts).toHaveLength(2));
    await waitFor(() => controlsIn(mounts[1]!.slot));
    expect(
      mounts[1]!.slot.querySelectorAll('[data-slot="composer-controls-host"]'),
    ).toHaveLength(1);
  });
});

// The store keeps each scope's override in memory for the whole file, so
// every test here uses keys of its own.
describe("a selection per key, and the page's initial selection", () => {
  test("each key keeps its own selection; initial shows on a key this browser stores nothing for and is stored only with a pick", async () => {
    install();
    renderPage();
    await waitFor(() => expect(mounts).toHaveLength(1));
    const initial = {
      model_name: "smart",
      mode: "ultra" as const,
      reasoning_effort: "high",
      subagent_model_name: "plain",
    };
    const a = mountControls({ storageKey: "keys.a", initial });
    // Held before the first render: runContext() reads it straight away.
    expect(a.handle.runContext()).toMatchObject({
      ...initial,
      subagent_enabled: true,
    });
    const b = mountControls({ storageKey: "keys.b" });
    await waitFor(() => controlsIn(a.slot));
    await waitFor(() => controlsIn(b.slot));
    expect(
      within(controlsIn(a.slot)).getByText(enUS.inputBox.ultraMode),
    ).toBeTruthy();
    // Another key shows the account default, not the first key's selection.
    expect(b.handle.runContext()).toMatchObject({
      model_name: "smart",
      mode: "pro",
    });
    // Rendered and repaired, and still not in storage.
    await act(async () => undefined);
    expect(storedSelection("keys.a")).toBeNull();

    // A pick in one key stores that key's selection only.
    await chooseMode(b.slot, enUS.inputBox.proMode, enUS.inputBox.flashMode);
    await waitFor(() =>
      expect(b.handle.runContext()).toMatchObject({ mode: "flash" }),
    );
    expect(a.handle.runContext()).toMatchObject({ mode: "ultra" });
    expect(storedSelection("keys.a")).toBeNull();
    expect(JSON.parse(storedSelection("keys.b")!)).toMatchObject({
      mode: "flash",
    });

    // A pick stores the selection shown, the held keys with it.
    await chooseMode(a.slot, enUS.inputBox.ultraMode, enUS.inputBox.proMode);
    await waitFor(() =>
      expect(JSON.parse(storedSelection("keys.a") ?? "{}")).toEqual({
        model_name: "smart",
        mode: "pro",
        reasoning_effort: "medium",
        subagent_model_name: "plain",
      }),
    );
    expect(b.handle.runContext()).toMatchObject({ mode: "flash" });
  });

  test("a selection stored in this browser beats initial", async () => {
    install();
    renderPage();
    await waitFor(() => expect(mounts).toHaveLength(1));
    const first = mountControls({ storageKey: "stored.a" });
    await waitFor(() => controlsIn(first.slot));
    await chooseMode(
      first.slot,
      enUS.inputBox.proMode,
      enUS.inputBox.flashMode,
    );
    await waitFor(() => expect(storedSelection("stored.a")).not.toBeNull());
    act(() => first.handle.dispose());

    const again = mountControls({
      storageKey: "stored.a",
      initial: { model_name: "plain", mode: "ultra" },
    });
    expect(again.handle.runContext()).toMatchObject({
      model_name: "smart",
      mode: "flash",
    });
    await waitFor(() => controlsIn(again.slot));
    expect(
      within(controlsIn(again.slot)).getByText("Smart Model"),
    ).toBeTruthy();
  });

  test("a second initial replaces the first, so no key of the first lingers", async () => {
    install();
    renderPage();
    await waitFor(() => expect(mounts).toHaveLength(1));
    const first = mountControls({
      storageKey: "held.a",
      initial: {
        model_name: "smart",
        mode: "ultra",
        subagent_model_name: "plain",
      },
    });
    expect(first.handle.runContext().subagent_model_name).toBe("plain");
    act(() => first.handle.dispose());

    const second = mountControls({
      storageKey: "held.a",
      initial: { model_name: "smart", mode: "ultra" },
    });
    expect(second.handle.runContext()).toMatchObject({
      model_name: "smart",
      mode: "ultra",
    });
    expect(second.handle.runContext()).not.toHaveProperty(
      "subagent_model_name",
    );
    await waitFor(() => controlsIn(second.slot));
    await act(async () => undefined);
    expect(storedSelection("held.a")).toBeNull();
  });

  test("a held selection the model repairs stays unstored", async () => {
    install();
    renderPage();
    await waitFor(() => expect(mounts).toHaveLength(1));
    // What a run on a model without an effort setting records: its mode's effort.
    const held = mountControls({
      storageKey: "repair.a",
      initial: { model_name: "plain", mode: "ultra", reasoning_effort: "high" },
    });
    await waitFor(() => controlsIn(held.slot));
    await waitFor(() =>
      expect(
        within(controlsIn(held.slot)).getByText("Plain Model"),
      ).toBeTruthy(),
    );
    await act(async () => undefined);
    expect(held.handle.runContext()).toMatchObject({
      model_name: "plain",
      mode: "ultra",
    });
    expect(storedSelection("repair.a")).toBeNull();
  });

  test("a hold sits on what this browser stores, replaces the earlier hold and never sets a key to undefined", () => {
    const scope = "plugin:alice:cad-design/designs/store.a";
    const monitor = { enabled: true, cadence: { mode: "steps", every: 5 } };
    window.localStorage.setItem(
      `${THREAD_CONTEXT_KEY_PREFIX}${scope}`,
      JSON.stringify({ deviation_monitor: monitor }),
    );
    holdThreadContext(scope, {
      model_name: "smart",
      subagent_model_name: "plain",
    });
    // An undefined value would spread over the account default.
    holdThreadContext(scope, { model_name: undefined, mode: "pro" });
    // Strict: an own key set to undefined must fail, which `toEqual` ignores.
    expect(getThreadContextSnapshot(scope)).toStrictEqual({
      deviation_monitor: monitor,
      mode: "pro",
    });
    expect(
      JSON.parse(
        window.localStorage.getItem(`${THREAD_CONTEXT_KEY_PREFIX}${scope}`)!,
      ),
    ).toEqual({ deviation_monitor: monitor });
  });

  test("an initial that is not an object fails the mount and leaves nothing behind", async () => {
    install();
    renderPage();
    await waitFor(() => expect(mounts).toHaveLength(1));
    const slot = document.createElement("div");
    mounts[0]!.slot.append(slot);
    expect(() =>
      mounts[0]!.context.composerControls!.mount(slot, {
        storageKey: "bad.a",
        initial: "ultra" as never,
      }),
    ).toThrow(TypeError);
    expect(slot.childElementCount).toBe(0);
  });
});

describe("the page's repairs and the chats this tab keeps mounted", () => {
  // The shapes `/api/models` gives a Claude model and an OpenRouter one.
  const EFFORT = {
    ...SMART,
    name: "effort",
    display_name: "Effort Model",
    reasoning: {
      effort: {
        values: ["low", "medium", "high", "xhigh", "max"],
        default: null,
        aliases: {},
      },
      thinking: "optional",
      source: "contract",
    },
  };
  const NO_EFFORT = {
    ...SMART,
    name: "no-effort",
    display_name: "No Effort Model",
    reasoning: { effort: null, thinking: "optional", source: "legacy" },
  };

  /**
   * The chat shown last, which the workspace keeps mounted, hidden, while a
   * plugin page is open: InputBox's automatic resolution, sent where
   * ChatInstance sends it (`resolveThreadContext`).
   */
  function ChatBehind({ threadId }: { threadId: string }) {
    const [settings] = useThreadSettings(threadId);
    const context = settings.context;
    useEffect(() => {
      const models = state.models as Model[];
      const model =
        models.find((item) => item.name === context.model_name) ?? models[0]!;
      const mode = getResolvedMode(context.mode, model);
      const effort = effortForSelection(model, mode, context.reasoning_effort);
      if (
        context.model_name === model.name &&
        context.mode === mode &&
        context.reasoning_effort === effort
      ) {
        return;
      }
      resolveThreadContext(threadId, {
        ...context,
        model_name: model.name,
        mode,
        reasoning_effort: effort,
      });
    }, [context, threadId]);
    return null;
  }

  test("a design on a model without an effort setting opens beside a chat whose model has one", async () => {
    state.models = [EFFORT, NO_EFFORT];
    // Neither stores an effort: the chat pinned only its model, and a model
    // without an effort setting stores none. Both read it from the default.
    window.localStorage.setItem(
      `${THREAD_CONTEXT_KEY_PREFIX}chat-behind`,
      JSON.stringify({ model_name: "effort" }),
    );
    const stored = { model_name: "no-effort", mode: "ultra" };
    window.localStorage.setItem(
      `${THREAD_CONTEXT_KEY_PREFIX}plugin:alice:cad-design/designs/beside.a`,
      JSON.stringify(stored),
    );
    install();
    renderPage(undefined, <ChatBehind threadId="chat-behind" />);
    await waitFor(() => expect(mounts).toHaveLength(1));
    const errors: string[] = [];
    const spy = rs
      .spyOn(console, "error")
      .mockImplementation((...args: unknown[]) => {
        errors.push(String(args[0]));
      });
    try {
      // Before the fix each repaired the default the other way, and React
      // stopped the page: "Maximum update depth exceeded" (error #185).
      const design = mountControls({ storageKey: "beside.a" });
      await waitFor(() =>
        expect(
          within(controlsIn(design.slot)).getByText("No Effort Model"),
        ).toBeTruthy(),
      );
      await act(async () => undefined);
      expect(errors.filter((line) => line.includes("Maximum update"))).toEqual(
        [],
      );
      expect(design.handle.runContext()).toMatchObject({
        model_name: "no-effort",
        mode: "ultra",
      });
    } finally {
      spy.mockRestore();
    }
    // Fork: what the model list resolves for one chat stays with that chat, so
    // the page has nothing to undo and holds only its own selection, while the
    // chat keeps the effort its model needs.
    const scope = "plugin:alice:cad-design/designs/beside.a";
    expect(getThreadContextSnapshot(scope)).toEqual(stored);
    expect(
      getThreadSettingsSnapshot(scope).context.reasoning_effort,
    ).toBeUndefined();
    expect(JSON.parse(storedSelection("beside.a")!)).toEqual(stored);
    const chat = getThreadSettingsSnapshot("chat-behind").context;
    expect(chat.reasoning_effort).toBeDefined();
    expect(chat.reasoning_effort).toBe(
      effortForSelection(EFFORT as Model, chat.mode!, undefined),
    );
  });
});

describe("the chat header's usage indicator on a plugin page", () => {
  test("PluginSurfaces hands the page threadUsage, and it renders the indicator", async () => {
    install("usage");
    // Usage already read, so the indicator renders without a Gateway.
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    client.setQueryData(threadTokenUsageQueryKey("t1"), null);
    renderPage(client);
    await waitFor(() => expect(mounts).toHaveLength(1));
    const usage = mounts[0]!.context.threadUsage;
    // Optional in the contract, so a page only hides its slot without it:
    // nothing else fails when the host stops passing it.
    expect(usage).toBeDefined();
    const element = document.createElement("div");
    mounts[0]!.slot.append(element);
    act(() => {
      usage!.mount(element, { threadId: "t1" });
    });
    await waitFor(() =>
      expect(
        element
          .querySelector('[data-slot="composer-controls-host"]')
          ?.shadowRoot?.querySelector('[data-slot="plugin-thread-usage"]'),
      ).toBeTruthy(),
    );
  });
});
