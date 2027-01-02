import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

import { MemorySettingsPage } from "@/components/workspace/settings/memory-settings-page";
import { fetch } from "@/core/api/fetcher";
import { useAuth } from "@/core/auth/AuthProvider";
import { enUS } from "@/core/i18n/locales/en-US";

rs.mock("@/core/auth/AuthProvider", () => ({ useAuth: rs.fn() }));
rs.mock("@/core/i18n/hooks", () => ({
  useI18n: () => ({ t: enUS, locale: "en-US" }),
}));
rs.mock("@/core/api/fetcher", () => ({
  fetch: rs.fn(),
  getCsrfHeaders: () => ({}),
}));
rs.mock("@/core/memory/api", () => ({
  loadMemory: () => Promise.resolve(null),
  loadMemoryConfig: () => Promise.resolve({ enabled: true }),
}));
rs.mock("sonner", () => ({ toast: { success: rs.fn(), error: rs.fn() } }));

const copy = enUS.settings.conversationSearch;
let stored: boolean | null;

beforeEach(() => {
  stored = true;
  rs.mocked(fetch).mockImplementation((url, init) => {
    expect(url).toBe("/api/settings/conversation-search");
    if (init?.method === "PUT") {
      stored = (JSON.parse(init.body as string) as { enabled: boolean })
        .enabled;
    }
    return Promise.resolve(
      stored === null
        ? new Response("{}", { status: 500 })
        : Response.json({ enabled: stored }),
    );
  });
});

afterEach(cleanup);

function renderPage(role: string) {
  rs.mocked(useAuth).mockReturnValue({
    user: { system_role: role },
  } as ReturnType<typeof useAuth>);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemorySettingsPage />
    </QueryClientProvider>,
  );
  return screen.getByRole<HTMLButtonElement>("switch", { name: copy.title });
}

const isOn = (row: HTMLElement) => row.getAttribute("aria-checked") === "true";

test("an administrator takes the search over earlier chats from the assistant", async () => {
  const row = renderPage("admin");
  await waitFor(() => expect(isOn(row)).toBe(true));
  expect(screen.getByText(copy.description)).toBeTruthy();

  fireEvent.click(row);
  await waitFor(() => expect(isOn(row)).toBe(false));
  expect(stored).toBe(false);
});

test("everyone else sees what is set and cannot change it", async () => {
  const row = renderPage("user");
  await waitFor(() => expect(isOn(row)).toBe(true));
  expect(row.disabled).toBe(true);
  expect(screen.getByText(copy.adminOnly)).toBeTruthy();
});

test("a setting that did not load is not shown as a choice", async () => {
  stored = null;
  const row = renderPage("admin");
  await screen.findByText(copy.loadError);
  expect(row.disabled).toBe(true);
});
