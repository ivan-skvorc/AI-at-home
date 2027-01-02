import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

import { SubagentSettingsPage } from "@/components/workspace/settings/subagent-settings-page";
import { fetch } from "@/core/api/fetcher";
import { useAuth } from "@/core/auth/AuthProvider";
import { enUS } from "@/core/i18n/locales/en-US";

rs.mock("@/core/auth/AuthProvider", () => ({ useAuth: rs.fn() }));
rs.mock("@/core/i18n/hooks", () => ({ useI18n: () => ({ t: enUS }) }));
rs.mock("@/core/api/fetcher", () => ({
  fetch: rs.fn(),
  getCsrfHeaders: () => ({}),
}));
rs.mock("@/core/models/hooks", () => ({
  useModels: () => ({
    models: [
      { name: "opus", display_name: "Opus" },
      { name: "chatty", display_name: "Chatty", supports_tools: false },
    ],
  }),
}));
rs.mock("@/components/workspace/settings/ultracode-limits-section", () => ({
  UltracodeLimitsSection: () => null,
}));
rs.mock("sonner", () => ({ toast: { success: rs.fn(), error: rs.fn() } }));

// FORK.md §3: the model of a built-in kind, set for every conversation.
const copy = enUS.subagentModels;

const row = (name: string, overrides: Record<string, unknown> = {}) => ({
  name,
  display_name: null,
  description: `${name} does its work`,
  model: "inherit",
  max_turns: 50,
  timeout_seconds: 900,
  enabled: true,
  source: "builtin",
  editable: false,
  conflict: false,
  config_overrides: {},
  ...overrides,
});

const signIn = (role: "admin" | "user") =>
  rs.mocked(useAuth).mockReturnValue({
    user: { id: "u", system_role: role },
  } as ReturnType<typeof useAuth>);

function showPage(subagents: unknown[]) {
  rs.mocked(fetch).mockImplementation(async (_input, init) =>
    Response.json(init?.method === "PUT" ? subagents[0] : { subagents }),
  );
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <SubagentSettingsPage />
    </QueryClientProvider>,
  );
}

const picker = (kind: string) =>
  screen.findByRole<HTMLButtonElement>("button", {
    name: copy.modelFor(kind),
  });

const secondPicker = (kind: string) =>
  screen.findByRole<HTMLButtonElement>("button", {
    name: copy.secondModelFor(kind),
  });

const writes = () =>
  rs
    .mocked(fetch)
    .mock.calls.filter(([, init]) => init?.method === "PUT")
    .map(([url, init]) => [url, JSON.parse(init?.body as string) as unknown]);

beforeEach(() => {
  signIn("admin");
});
afterEach(() => {
  cleanup();
  rs.clearAllMocks();
});

test("an admin sets a built-in kind's model and clears it again", async () => {
  showPage([row("coder"), row("debugger", { model_setting: "opus" })]);
  expect((await picker("coder")).textContent).toBe(copy.followLead);
  expect((await picker("debugger")).textContent).toBe("Opus");
  expect(screen.getByText(copy.settingsNote)).toBeDefined();

  fireEvent.click(await picker("coder"));
  fireEvent.click(await screen.findByRole("option", { name: /Opus/ }));
  await waitFor(() => expect(writes()).toHaveLength(1));
  await waitFor(async () =>
    expect((await picker("debugger")).disabled).toBe(false),
  );
  fireEvent.click(await picker("debugger"));
  fireEvent.click(
    await screen.findByRole("option", { name: new RegExp(copy.followLead) }),
  );
  await waitFor(() => expect(writes()).toHaveLength(2));
  expect(writes()).toEqual([
    [
      expect.stringMatching(/\/api\/subagents\/coder\/model$/),
      { model: "opus" },
    ],
    [
      expect.stringMatching(/\/api\/subagents\/debugger\/model$/),
      { model: null },
    ],
  ]);
});

// FORK.md §60: one more attempt on another model when a check failed.
test("the second model is never used until an admin sets one, apart from the first", async () => {
  showPage([
    row("coder", { config_overrides: { model: "opus" } }),
    row("debugger", { escalate_to: "opus" }),
    row("reviewer", { escalate_to: "retired" }),
  ]);
  const coder = await secondPicker("coder");
  expect(coder.textContent).toBe(copy.secondNever);
  // config.yaml names the first model of this kind and says nothing about a second.
  expect(coder.disabled).toBe(false);
  expect((await secondPicker("debugger")).textContent).toBe("Opus");
  expect((await secondPicker("reviewer")).textContent).toBe("retired");
  expect(screen.getByText(copy.secondNote)).toBeDefined();

  fireEvent.click(coder);
  fireEvent.click(await screen.findByRole("option", { name: /Opus/ }));
  await waitFor(() => expect(writes()).toHaveLength(1));
  await waitFor(async () =>
    expect((await secondPicker("debugger")).disabled).toBe(false),
  );
  fireEvent.click(await secondPicker("debugger"));
  fireEvent.click(
    await screen.findByRole("option", { name: new RegExp(copy.secondNever) }),
  );
  await waitFor(() => expect(writes()).toHaveLength(2));
  // Each picker sends its own field alone, so it leaves the other as it is.
  expect(writes().map(([, body]) => body)).toEqual([
    { escalate_to: "opus" },
    { escalate_to: null },
  ]);
});

test("only a kind this page decides can be changed here", async () => {
  showPage([
    row("coder", {
      config_overrides: { model: "opus" },
      model_setting: "chatty",
    }),
    row("debugger", { conflict: true }),
    row("planner", { source: "managed", editable: true }),
  ]);
  // config.yaml wins, so its model is shown and the picker is off.
  const coder = await picker("coder");
  expect(coder.textContent).toBe("Opus");
  expect(coder.disabled).toBe(true);
  // The install's own agent runs instead of this one; a managed agent has its
  // model in its editor.
  expect(screen.getAllByRole("button", { name: /^Model for / })).toHaveLength(
    1,
  );
});

test("everyone sees the models, and only an admin changes them", async () => {
  signIn("user");
  showPage([row("coder", { model_setting: "opus" })]);
  const coder = await picker("coder");
  expect(coder.textContent).toBe("Opus");
  expect(coder.disabled).toBe(true);
});

test("a stored model that left the catalog is named, with what happens now", async () => {
  showPage([
    row("coder", { model_setting: "retired", model_missing: true }),
    // Not in this user's model list, but the server still has it.
    row("reviewer", { model_setting: "hidden" }),
    // These have no picker here, and their delegations change model too.
    row("summarizer", {
      source: "managed",
      model: "ollama:gone",
      model_missing: true,
    }),
    row("linter", {
      source: "config",
      config_overrides: { model: "dropped" },
      model_missing: true,
    }),
    // Another agent took the name, so nothing runs on this one.
    row("debugger", {
      conflict: true,
      model_setting: "unused",
      model_missing: true,
    }),
  ]);
  expect((await picker("coder")).textContent).toBe("retired");
  expect(screen.getByText(copy.settingsMissing("retired"))).toBeDefined();
  expect((await picker("reviewer")).textContent).toBe("hidden");
  expect(screen.queryByText(copy.settingsMissing("hidden"))).toBeNull();
  expect(screen.getByText(copy.settingsMissing("ollama:gone"))).toBeDefined();
  expect(screen.getByText(copy.settingsMissing("dropped"))).toBeDefined();
  expect(screen.queryByText(copy.settingsMissing("unused"))).toBeNull();
});
