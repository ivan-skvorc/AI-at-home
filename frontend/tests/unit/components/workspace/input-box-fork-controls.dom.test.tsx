import { afterEach, beforeEach, describe, expect, it, rs } from "@rstest/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { toast } from "sonner";

import { PromptInputProvider } from "@/components/ai-elements/prompt-input";
import { InputBox } from "@/components/workspace/input-box";
import { ThreadContext } from "@/components/workspace/messages/context";
import { AuthProvider } from "@/core/auth/AuthProvider";
import { I18nProvider } from "@/core/i18n/context";
import { enUS } from "@/core/i18n/locales/en-US";
import { useThreadSettings } from "@/core/settings/hooks";
import {
  getThreadContextSnapshot,
  resolveThreadContext,
  updateLocalSettings,
  updateThreadSettings,
} from "@/core/settings/store";
import type { BrowserSpeechRecognition } from "@/core/voice-input/speech-recognition";

// Fork: what the composer adds to upstream's: a chat's own workflow choices
// (FORK.md §36), Ultracode's fallback (§44) and tiered dictation (§24).

const mocks = rs.hoisted(() => ({
  extensions: [] as unknown[],
  modelsLoaded: true,
}));

rs.mock("next/navigation", () => ({
  useRouter: () => ({ push: rs.fn(), replace: rs.fn(), refresh: rs.fn() }),
  usePathname: () => "/workspace",
  useSearchParams: () => new URLSearchParams(),
}));
rs.mock("@/core/extensions/hooks", () => ({
  useFrontendExtensions: () => ({ data: mocks.extensions, isSuccess: true }),
}));
rs.mock("@/core/skills/hooks", () => ({
  useSkills: () => ({ skills: [], isLoading: false, error: null }),
}));
rs.mock("@/core/models/hooks", () => {
  const model = (name: string, display_name: string) => ({
    name,
    display_name,
    supports_thinking: true,
    supports_reasoning_effort: true,
  });
  const models = [
    model("account-model", "Account Model"),
    model("chat-model", "Chat Model"),
  ];
  return {
    useModels: () => ({
      models: mocks.modelsLoaded ? models : [],
      tokenUsageEnabled: false,
    }),
  };
});

const onSubmit = rs.fn();

const KINDS = [
  { name: "general-purpose" },
  { name: "coder", model_setting: "account-model" },
  { name: "debugger", model_setting: "retired-model", model_missing: true },
  { name: "reviewer", model_setting: "hidden-model" },
  { name: "switched-off", enabled: false },
  { name: "test-runner", conflict: true },
].map((kind) => ({
  display_name: null,
  model: "inherit",
  enabled: true,
  conflict: false,
  config_overrides: {},
  ...kind,
}));

function Chat({ threadId }: { threadId: string }) {
  const [settings, setSettings] = useThreadSettings(threadId);
  return (
    <>
      <output data-testid="context">{JSON.stringify(settings.context)}</output>
      <InputBox
        threadId={threadId}
        context={settings.context as never}
        onContextChange={(context, options) =>
          options?.automatic
            ? resolveThreadContext(threadId, context)
            : setSettings("context", context)
        }
        onSubmit={onSubmit}
      />
    </>
  );
}

function showChat(threadId: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <I18nProvider initialLocale="en-US">
      <QueryClientProvider client={client}>
        <AuthProvider
          initialUser={{
            id: "user-1",
            email: "user@example.test",
            system_role: "user",
            needs_setup: false,
            oauth_provider: null,
          }}
        >
          <ThreadContext.Provider
            value={{ thread: { messages: [] } as never, isMock: false }}
          >
            <PromptInputProvider>
              <Chat threadId={threadId} />
            </PromptInputProvider>
          </ThreadContext.Provider>
        </AuthProvider>
      </QueryClientProvider>
    </I18nProvider>,
  );
}

function runContext() {
  return JSON.parse(screen.getByTestId("context").textContent) as Record<
    string,
    unknown
  >;
}

function stubFetch(
  voice: Record<string, unknown>,
  transcript = "",
  subagents?: unknown[],
) {
  rs.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url.endsWith("/api/voice/config")) return Response.json(voice);
    if (url.endsWith("/api/voice/transcribe")) {
      return Response.json({ text: transcript });
    }
    if (url.endsWith("/api/subagents")) {
      return subagents
        ? Response.json({ subagents })
        : new Response(null, { status: 500 });
    }
    return Response.json({});
  });
}

beforeEach(() => {
  mocks.extensions = [];
  mocks.modelsLoaded = true;
  onSubmit.mockReset();
  window.sessionStorage.clear();
  updateLocalSettings("context", {
    model_name: "account-model",
    mode: "pro",
    reasoning_effort: "low",
  });
  stubFetch({});
});

afterEach(() => {
  cleanup();
  rs.restoreAllMocks();
  rs.unstubAllGlobals();
});

describe("the chat's own selection", () => {
  it("resolves from the chat's choices before the saved preferences", async () => {
    updateThreadSettings("own-choices", "context", {
      model_name: "chat-model",
      mode: "flash",
    });
    showChat("own-choices");
    await screen.findByRole("button", { name: /Chat Model/ });
    expect(runContext()).toMatchObject({
      model_name: "chat-model",
      mode: "flash",
      reasoning_effort: "low",
    });
  });

  it("runs an unavailable Ultracode as Ultra, says so and keeps the choice", async () => {
    const message = rs.spyOn(toast, "message").mockReturnValue(1);
    updateThreadSettings("no-extension", "context", { mode: "ultracode" });
    showChat("no-extension");
    await waitFor(() => expect(runContext().mode).toBe("ultra"));
    expect(message).toHaveBeenCalledExactlyOnceWith(
      enUS.inputBox.ultracodeUnavailable,
    );
    expect(getThreadContextSnapshot("no-extension").mode).toBe("ultracode");
    // Ultra delegates, so it offers the subagent picker.
    expect(screen.getByRole("button", { name: /^Subagent/ })).toBeDefined();
  });

  it("replaces an unavailable Ultracode without a model list too", async () => {
    rs.spyOn(toast, "message").mockReturnValue(1);
    mocks.modelsLoaded = false;
    updateThreadSettings("no-models", "context", { mode: "ultracode" });
    showChat("no-models");
    await waitFor(() => expect(runContext().mode).toBe("ultra"));
    expect(runContext().model_name).toBe("account-model");
  });

  it("leaves Ultracode alone where its extension runs", async () => {
    const message = rs.spyOn(toast, "message").mockReturnValue(1);
    mocks.extensions = [
      { namespace: "community.workflows", settings: { enabled: true } },
    ];
    updateThreadSettings("with-extension", "context", { mode: "ultracode" });
    showChat("with-extension");
    await act(async () => undefined);
    expect(runContext().mode).toBe("ultracode");
    expect(message).not.toHaveBeenCalled();
  });

  it("changes only the internet switch when it is pressed", async () => {
    showChat("offline");
    await act(async () => undefined);
    fireEvent.click(screen.getByTestId("internet-toggle-button"));
    expect(getThreadContextSnapshot("offline")).toEqual({
      internet_enabled: false,
    });
    expect(runContext().internet_enabled).toBe(false);
  });
});

// FORK.md §3: the Subagent button opens one row for all kinds and one per kind.
describe("the model per subagent kind", () => {
  const copy = enUS.subagentModels;

  async function openDialog(threadId: string) {
    updateThreadSettings(threadId, "context", { mode: "ultra" });
    showChat(threadId);
    const button = await screen.findByRole("button", { name: /^Subagent/ });
    fireEvent.click(button);
    await screen.findByRole("dialog");
    return () => button.textContent;
  }

  async function choose(kind: string, option: RegExp) {
    fireEvent.click(screen.getByRole("button", { name: copy.modelFor(kind) }));
    fireEvent.click(await screen.findByRole("option", { name: option }));
  }

  const shown = (kind: string) =>
    screen.getByRole("button", { name: copy.modelFor(kind) }).textContent;

  it("offers every kind a run can use and says what an unset one runs on", async () => {
    stubFetch({}, "", KINDS);
    const button = await openDialog("kinds-unset");
    await screen.findByText("coder");
    expect(shown(copy.allKinds)).toBe(copy.byKind);
    expect(shown("general-purpose")).toBe(copy.followLead);
    expect(shown("coder")).toBe(copy.kindDefault("Account Model"));
    // Its default left the catalog, so the harness follows the lead.
    expect(shown("debugger")).toBe(copy.followLead);
    // This one is only missing from the models this user may choose.
    expect(shown("reviewer")).toBe(copy.kindDefault("hidden-model"));
    expect(screen.queryByText("switched-off")).toBeNull();
    expect(screen.queryByText("test-runner")).toBeNull();
    expect(button()).toBe(`Subagent${copy.byKind}`);
  });

  it("stores a choice per kind in this chat alone, and resets it", async () => {
    stubFetch({}, "", KINDS);
    const button = await openDialog("kinds-set");
    await screen.findByText("coder");

    await choose("coder", /Chat Model/);
    await choose("general-purpose", /Account Model/);
    expect(getThreadContextSnapshot("kinds-set").subagent_models).toEqual({
      coder: "chat-model",
      "general-purpose": "account-model",
    });
    expect(button()).toBe(`Subagent${copy.byKindCount(2)}`);
    expect(getThreadContextSnapshot("another-chat")).toEqual({});

    await choose(copy.allKinds, /Chat Model/);
    expect(getThreadContextSnapshot("kinds-set").subagent_model_name).toBe(
      "chat-model",
    );
    // With a model for all kinds, an unset kind no longer uses its default.
    expect(shown("debugger")).toBe(copy.sameAsAllKinds);
    await choose("coder", new RegExp(copy.sameAsAllKinds));
    expect(getThreadContextSnapshot("kinds-set").subagent_models).toEqual({
      "general-purpose": "account-model",
    });

    fireEvent.click(screen.getByRole("button", { name: copy.reset }));
    expect(getThreadContextSnapshot("kinds-set").subagent_models).toBe(
      undefined,
    );
    expect(getThreadContextSnapshot("kinds-set").subagent_model_name).toBe(
      undefined,
    );
    expect(button()).toBe(`Subagent${copy.byKind}`);
  });

  it("keeps a row for a chosen kind that is no longer offered, to clear it alone", async () => {
    stubFetch({}, "", KINDS);
    updateThreadSettings("kinds-left", "context", {
      subagent_models: {
        coder: "account-model",
        "switched-off": "chat-model",
        deleted: "chat-model",
      },
    });
    const button = await openDialog("kinds-left");
    await screen.findByText("general-purpose");
    expect(button()).toBe(`Subagent${copy.byKindCount(3)}`);
    expect(shown("deleted")).toBe("Chat Model");
    await choose("switched-off", new RegExp(copy.followLead));
    expect(getThreadContextSnapshot("kinds-left").subagent_models).toEqual({
      coder: "account-model",
      deleted: "chat-model",
    });
    expect(screen.queryByText("switched-off")).toBeNull();
    expect(button()).toBe(`Subagent${copy.byKindCount(2)}`);
  });

  it("keeps the row for all kinds when the catalog does not load", async () => {
    const button = await openDialog("kinds-failed");
    await choose(copy.allKinds, /Chat Model/);
    expect(button()).toBe("SubagentChat Model");
    expect(screen.getAllByRole("button", { name: /^Model for / })).toHaveLength(
      1,
    );
  });
});

describe("dictation in the composer", () => {
  class Recognition {
    static current: Recognition;
    static available = async () => "available";
    processLocally = false;
    onresult: BrowserSpeechRecognition["onresult"] = null;
    start = rs.fn();
    stop = rs.fn();
    abort = rs.fn();
    constructor() {
      Recognition.current = this;
    }
    say(text: string) {
      this.onresult?.({
        results: [Object.assign([{ transcript: text }], { isFinal: false })],
      } as never);
    }
  }

  const composer = () =>
    screen.getByPlaceholderText<HTMLTextAreaElement>(enUS.inputBox.placeholder);

  async function dictate(threadId: string) {
    rs.stubGlobal("webkitSpeechRecognition", Recognition);
    showChat(threadId);
    await act(async () => undefined);
    fireEvent.change(composer(), { target: { value: "Please" } });
    await act(async () => {
      fireEvent.keyDown(composer(), { key: "m", ctrlKey: true });
    });
    await screen.findByTestId("voice-input-status");
  }

  it("writes live results into the draft, and Enter sends them", async () => {
    await dictate("voice-live");
    act(() => Recognition.current.say("write"));
    act(() => Recognition.current.say("write a plan"));
    expect(composer().value).toBe("Please write a plan");
    expect(screen.getByTestId("voice-input-status")).toBeDefined();

    fireEvent.submit(composer().closest("form")!);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({
      text: "Please write a plan",
    });
    expect(Recognition.current.abort).toHaveBeenCalled();
    expect(screen.queryByTestId("voice-input-status")).toBeNull();
  });

  it("ends dictation when the user edits the draft", async () => {
    await dictate("voice-edit");
    act(() => Recognition.current.say("write"));
    fireEvent.change(composer(), { target: { value: "My own words" } });
    expect(Recognition.current.abort).toHaveBeenCalled();
    expect(screen.queryByTestId("voice-input-status")).toBeNull();
    expect(composer().value).toBe("My own words");
  });
});
