import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

import { ToolApprovalsSettingsPage } from "@/components/workspace/settings/tool-approvals-settings-page";
import { fetch } from "@/core/api/fetcher";
import { useAuth } from "@/core/auth/AuthProvider";
import { useFeaturesQuery } from "@/core/features/query";
import { enUS } from "@/core/i18n/locales/en-US";
import type {
  ToolApprovalOverrides,
  ToolApprovalResponse,
} from "@/core/settings/tool-approvals";
import { isStaticWebsiteOnly } from "@/core/static-mode";

rs.mock("@/core/auth/AuthProvider", () => ({ useAuth: rs.fn() }));
rs.mock("@/core/i18n/hooks", () => ({ useI18n: () => ({ t: enUS }) }));
rs.mock("@/core/static-mode", () => ({ isStaticWebsiteOnly: rs.fn() }));
rs.mock("@/core/api/fetcher", () => ({
  fetch: rs.fn(),
  getCsrfHeaders: () => ({}),
}));
rs.mock("sonner", () => ({ toast: { success: rs.fn(), error: rs.fn() } }));

const copy = enUS.settings.toolApprovals;
const MINE = { id: "personal_1a2b", name: "notes" };

const server = { deployment: {} as Record<string, { enabled: boolean }> };
let config: ToolApprovalResponse["config"];
let stored: ToolApprovalOverrides;
let reviewsOtherTools: boolean;
let asksBeforeAgentChanges: boolean;
let sent: ToolApprovalOverrides[];
let featureRequests: number;

const answer = (): ToolApprovalResponse => ({
  overrides: stored,
  effective: {
    enabled: stored.enabled ?? config.enabled,
    allow_mcp_servers: stored.allow_mcp_servers ?? config.allow_mcp_servers,
    asks_before_agent_changes: asksBeforeAgentChanges,
    reviews_other_tools: reviewsOtherTools,
  },
  config,
  personal_servers: [MINE],
});

/** The composer's picker, which reads the same features response. */
function FeatureReader() {
  useFeaturesQuery((features) => features, { staleTime: 60_000 });
  return null;
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ToolApprovalsSettingsPage />
      <FeatureReader />
    </QueryClientProvider>,
  );
}

/** Every request of these modules passes its URL as text. */
const urlOf = (input: unknown) => (typeof input === "string" ? input : "");
const isOn = (element: HTMLElement) =>
  element.getAttribute("aria-checked") === "true";
const findServer = (name: string) =>
  screen.findByRole("switch", { name: copy.serverLabel(name) });

beforeEach(() => {
  config = { enabled: true, allow_mcp_servers: [] };
  stored = { enabled: null, allow_mcp_servers: null };
  reviewsOtherTools = false;
  asksBeforeAgentChanges = true;
  sent = [];
  featureRequests = 0;
  server.deployment = { github: { enabled: true }, files: { enabled: false } };
  rs.mocked(useAuth).mockReturnValue({
    user: { id: "u", system_role: "admin" },
  } as ReturnType<typeof useAuth>);
  rs.mocked(isStaticWebsiteOnly).mockReturnValue(false);
  rs.mocked(fetch).mockImplementation(async (input, init) => {
    const url = urlOf(input);
    if (url.includes("/mcp/")) {
      return Response.json({ mcp_servers: server.deployment });
    }
    if (url.includes("/features")) {
      featureRequests += 1;
      return Response.json({});
    }
    if (init?.method === "PUT") {
      stored = JSON.parse(init.body as string) as ToolApprovalOverrides;
      sent.push(stored);
    }
    return Response.json(answer());
  });
});
afterEach(() => {
  cleanup();
  rs.clearAllMocks();
});

test("lists the switched-on servers and the caller's own, and saves one by its id", async () => {
  renderPage();
  expect(isOn(await findServer("github"))).toBe(false);
  // A server that is switched off cannot be called, so it is not offered.
  expect(screen.queryByText("files")).toBeNull();

  fireEvent.click(await findServer(MINE.name));
  await waitFor(() =>
    expect(sent).toEqual([{ enabled: null, allow_mcp_servers: [MINE.id] }]),
  );
  await waitFor(async () =>
    expect(isOn(await findServer(MINE.name))).toBe(true),
  );
});

test("the switch saves at once, keeps the list, and refreshes what the composer shows", async () => {
  stored = { enabled: null, allow_mcp_servers: ["github"] };
  renderPage();
  const ask = await screen.findByRole("switch", { name: copy.askTitle });
  await waitFor(() => expect(featureRequests).toBe(1));
  fireEvent.click(ask);
  await waitFor(() =>
    expect(sent).toEqual([{ enabled: false, allow_mcp_servers: ["github"] }]),
  );
  expect(await screen.findByText(copy.askOff, { exact: false })).toBeTruthy();
  // An agent's changes to itself ask with the switch off too, and the page says so.
  expect(screen.getByText(copy.agentChangesAsk, { exact: false })).toBeTruthy();
  expect(
    screen.getByText(copy.agentChangesStay, { exact: false }),
  ).toBeTruthy();
  // With approval off there is nothing to exempt a server from.
  expect(screen.queryByText(copy.serversTitle)).toBeNull();
  await waitFor(() => expect(featureRequests).toBe(2));
});

test("an allowed entry no server answers to stays visible and can be taken back", async () => {
  stored = { enabled: null, allow_mcp_servers: ["github", "gone"] };
  renderPage();
  expect(isOn(await findServer("gone"))).toBe(true);
  expect(await screen.findByText(copy.serverUnused)).toBeTruthy();
  fireEvent.click(await findServer("gone"));
  await waitFor(() =>
    expect(sent).toEqual([{ enabled: null, allow_mcp_servers: ["github"] }]),
  );
  await waitFor(() => expect(screen.queryByText("gone")).toBeNull());
});

test("config.yaml applies again for one value and the other stays", async () => {
  stored = { enabled: true, allow_mcp_servers: ["github"] };
  renderPage();
  const [useYaml] = await screen.findAllByRole("button", {
    name: copy.useYaml,
  });
  fireEvent.click(useYaml!);
  await waitFor(() =>
    expect(sent).toEqual([{ enabled: null, allow_mcp_servers: ["github"] }]),
  );
});

test("the page never claims that other tools do not ask when config.yaml makes them", async () => {
  reviewsOtherTools = true;
  renderPage();
  expect(
    await screen.findByText(copy.otherToolsAsk, { exact: false }),
  ).toBeTruthy();
  expect(screen.queryByText(copy.otherToolsNever, { exact: false })).toBeNull();
});

test("the page does not say that the question stays when config.yaml has approval off", async () => {
  stored = { enabled: true, allow_mcp_servers: null };
  config = { ...config, enabled: false };
  renderPage();
  expect(
    await screen.findByText(copy.agentChangesAsk, { exact: false }),
  ).toBeTruthy();
  expect(
    screen.queryByText(copy.agentChangesStay, { exact: false }),
  ).toBeNull();
});

test("the page does not promise a question config.yaml took away", async () => {
  asksBeforeAgentChanges = false;
  renderPage();
  expect(await screen.findByText(copy.askOn, { exact: false })).toBeTruthy();
  expect(screen.queryByText(copy.agentChangesAsk, { exact: false })).toBeNull();
});

test("non-admins never load the settings", () => {
  rs.mocked(useAuth).mockReturnValue({
    user: { id: "u", system_role: "user" },
  } as ReturnType<typeof useAuth>);
  renderPage();
  expect(screen.getByText(copy.adminOnly)).toBeTruthy();
  expect(
    rs
      .mocked(fetch)
      .mock.calls.filter(([url]) => urlOf(url).includes("tool-approvals")),
  ).toEqual([]);
});
