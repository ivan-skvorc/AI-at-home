import { afterEach, describe, expect, it, rs } from "@rstest/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";

let query = "";
rs.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(query),
}));

rs.mock("@/core/features/api", () => ({
  ...rs.requireActual<typeof FeaturesApi>("@/core/features/api"),
  fetchFeatures: rs.fn(),
}));

import { Welcome } from "@/components/workspace/welcome";
import type * as FeaturesApi from "@/core/features/api";
import { fetchFeatures } from "@/core/features/api";
import { FEATURES_QUERY_KEY } from "@/core/features/query";
import { I18nContext } from "@/core/i18n/context";
import { enUS } from "@/core/i18n/locales/en-US";

const STOCKTON = "http://server.tailnet.example:8028";
const FRONTAL_ROBOTOMY = "https://pc.tailnet.example/runs?tab=1";

/** Renders an empty chat's greeting once the server has answered. */
async function renderWelcome(companion_apps: unknown) {
  const answer = { agents_api: { enabled: true }, companion_apps };
  if (companion_apps instanceof Error) {
    rs.mocked(fetchFeatures).mockRejectedValue(companion_apps);
  } else {
    rs.mocked(fetchFeatures).mockResolvedValue(
      answer as FeaturesApi.FeaturesResponse,
    );
  }
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <I18nContext.Provider
        value={{ locale: "en-US", setLocale: () => undefined, t: enUS }}
      >
        <Welcome />
      </I18nContext.Provider>
    </QueryClientProvider>,
  );
  expect(screen.queryAllByRole("link")).toHaveLength(0);
  await waitFor(() =>
    expect(client.getQueryState(FEATURES_QUERY_KEY)?.fetchStatus).toBe("idle"),
  );
}

const buttons = () =>
  screen
    .queryAllByRole("link")
    .map((link) => [link.textContent, link.getAttribute("href")]);

afterEach(() => {
  cleanup();
  rs.mocked(fetchFeatures).mockReset();
  query = "";
});

describe("the companion apps on the welcome screen", () => {
  it.each([
    [
      "both",
      { stockton_url: STOCKTON, frontal_robotomy_url: FRONTAL_ROBOTOMY },
      [
        ["Stockton", STOCKTON],
        ["Frontal Robotomy", FRONTAL_ROBOTOMY],
      ],
    ],
    [
      "one",
      { stockton_url: null, frontal_robotomy_url: FRONTAL_ROBOTOMY },
      [["Frontal Robotomy", FRONTAL_ROBOTOMY]],
    ],
    ["neither", { stockton_url: null, frontal_robotomy_url: null }, []],
    ["an older server", undefined, []],
    ["a failed request", new Error("503"), []],
    [
      "addresses that are not for a browser",
      { stockton_url: "javascript:alert(1)", frontal_robotomy_url: "/runs" },
      [],
    ],
  ])("shows a button per address: %s", async (_case, apps, expected) => {
    await renderWelcome(apps);
    await waitFor(() => expect(buttons()).toEqual(expected));
    // Only the buttons take the description's place on a phone.
    expect(
      screen
        .getByText(enUS.welcome.description)
        .parentElement!.classList.contains("phone:hidden"),
    ).toBe(expected.length > 0);
  });

  it("opens the app in a new tab that cannot reach back", async () => {
    await renderWelcome({ stockton_url: STOCKTON });
    const link = await screen.findByRole("link", { name: "Stockton" });
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link.title).toBe("Opens the news app in a new tab");
  });

  it("offers no app while a skill is being written", async () => {
    query = "mode=skill";
    await renderWelcome({ stockton_url: STOCKTON });
    await screen.findByText(new RegExp(enUS.welcome.createYourOwnSkill));
    expect(buttons()).toEqual([]);
  });
});
