import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";

import { OllamaModelsSettings } from "@/components/workspace/settings/ollama-models-settings";
import { fetch } from "@/core/api/fetcher";
import { enUS } from "@/core/i18n/locales/en-US";
import type {
  OllamaInstalledModel,
  OllamaPull,
  OllamaPullCheck,
} from "@/core/models/management";

rs.mock("@/core/api/fetcher", () => ({ fetch: rs.fn() }));
rs.mock("@/core/i18n/hooks", () => ({ useI18n: () => ({ t: enUS }) }));

const GIB = 1024 ** 3;
// Longer than the page waits between two looks at a running download.
const SOON = { timeout: 3000 };

type Refusal = { status: number; code: string; params?: object };
const gateway = {
  installed: [] as OllamaInstalledModel[],
  canManage: true,
  pull: null as OllamaPull | null,
  check: {} as OllamaPullCheck,
  refusal: null as Refusal | null,
  requests: [] as string[],
};

const answer = (body: unknown, status = 200) =>
  new Response(body === null ? null : JSON.stringify(body), { status });

const installed = (
  name: string,
  over: Partial<OllamaInstalledModel> = {},
): OllamaInstalledModel => ({
  name,
  size_bytes: 5 * GIB,
  specialist: false,
  configured: true,
  ...over,
});

const pull = (over: Partial<OllamaPull> = {}): OllamaPull => ({
  name: "gemma4:12b",
  status: "pulling",
  phase: "downloading",
  completed_bytes: 2 * GIB,
  total_bytes: 8 * GIB,
  reason: null,
  selectable: false,
  ...over,
});

beforeEach(() => {
  Object.assign(gateway, {
    installed: [installed("qwen3:8b")],
    canManage: true,
    pull: null,
    check: {
      name: "gemma4:12b",
      size_bytes: 8 * GIB,
      fit: "fits",
      limit_bytes: 80 * GIB,
      over_limit: false,
    },
    refusal: null,
    requests: [],
  });
  rs.mocked(fetch).mockImplementation(async (input, init) => {
    const method = init?.method ?? "GET";
    const url = input instanceof Request ? input.url : input.toString();
    const path = url.replace(/^.*?\/api\//, "");
    const sent = typeof init?.body === "string" ? ` ${init.body}` : "";
    gateway.requests.push(`${method} ${path}${sent}`);
    if (method !== "GET" && gateway.refusal) {
      const { status, ...detail } = gateway.refusal;
      return answer({ detail: { ...detail, message: "server text" } }, status);
    }
    if (path === "models")
      return answer({
        models: gateway.installed.map(({ name }) => ({
          id: name,
          name,
          model: name,
          context_window: 32_768,
        })),
        token_usage: { enabled: false },
      });
    if (path === "ollama/models")
      return answer({
        in_use: true,
        reachable: true,
        can_manage: gateway.canManage,
        models: gateway.installed,
      });
    if (path === "ollama/pulls/check") return answer(gateway.check);
    if (path === "ollama/models/delete") return answer(null, 204);
    if (method === "POST") gateway.pull = pull({ phase: "starting" });
    if (method === "DELETE") gateway.pull = pull({ status: "cancelled" });
    return answer({ pull: gateway.pull });
  });
});
afterEach(cleanup);

/** A page load: nothing is left from an earlier one but what the Gateway holds. */
function load() {
  cleanup();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <OllamaModelsSettings userId="admin" />
    </QueryClientProvider>,
  );
}

async function checkName(name: string) {
  const field = await screen.findByLabelText("Model name, as in ollama pull");
  fireEvent.change(field, { target: { value: name } });
  fireEvent.click(screen.getByRole("button", { name: "Check" }));
}

const changes = () =>
  gateway.requests.filter((request) => !request.startsWith("GET"));

test("a model is checked, downloaded across a reload, and listed when it is there", async () => {
  load();
  await checkName(" gemma4:12b ");
  expect(
    await screen.findByText(
      "gemma4:12b: 8 GiB. By its size it fits on the GPU, with some room left for its context window.",
    ),
  ).toBeTruthy();
  expect(changes()).toEqual(['POST ollama/pulls/check {"name":"gemma4:12b"}']);

  fireEvent.click(screen.getByRole("button", { name: "Download" }));
  await screen.findByText("Starting the download of gemma4:12b.");
  expect(changes()[1]).toBe('POST ollama/pulls {"name":"gemma4:12b"}');
  // One at a time, and the answer about the size has served its purpose.
  expect(screen.queryByRole("button", { name: "Download" })).toBeNull();

  gateway.pull = pull();
  const bar = { name: "Downloading gemma4:12b." };
  await screen.findByRole("progressbar", bar, SOON);

  load();
  const found = await screen.findByRole("progressbar", bar);
  expect(found.getAttribute("aria-valuenow")).toBe("25");
  expect(screen.getByText("2 GiB of 8 GiB")).toBeTruthy();

  gateway.pull = pull({ status: "done", phase: "finishing", selectable: true });
  gateway.installed.push(installed("gemma4:12b", { size_bytes: 8 * GIB }));
  expect(
    await screen.findByText(
      "gemma4:12b is downloaded and can be selected. Its context window is 32K tokens.",
      undefined,
      SOON,
    ),
  ).toBeTruthy();
  await screen.findByRole("button", { name: "Delete gemma4:12b" });
  expect(screen.queryByRole("progressbar")).toBeNull();
  expect(changes()).toHaveLength(2);

  const looks = () =>
    gateway.requests.filter((request) => request === "GET ollama/pulls").length;
  const before = looks();
  await new Promise((resolve) => setTimeout(resolve, 1200));
  expect(looks()).toBe(before);
});

test("what cannot be downloaded says why and offers no button", async () => {
  load();
  Object.assign(gateway.check, { over_limit: true, size_bytes: 90 * GIB });
  await checkName("gemma4:12b");
  expect(
    await screen.findByText(
      /^gemma4:12b: 90 GiB\. That is more than the limit of 80 GiB/,
    ),
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Download" })).toBeNull();

  for (const [refusal, text] of [
    [
      {
        status: 422,
        code: "registry_not_allowed",
        params: { host: "hf.co", allowed: "registry.ollama.ai" },
      },
      /^Downloads from hf\.co are not allowed\. Allowed: registry\.ollama\.ai\./,
    ],
    [{ status: 422, code: "specialist" }, /^A name like this marks a model/],
    [{ status: 404, code: "not_found" }, /^The registry has no model/],
    [{ status: 500, code: "new_code" }, enUS.settings.models.failed],
  ] satisfies [Refusal, RegExp | string][]) {
    gateway.refusal = refusal;
    await checkName(refusal.code);
    expect(await screen.findByText(text)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Download" })).toBeNull();
  }
});

test("an unknown size is said, and too large for the GPU is no refusal", async () => {
  load();
  Object.assign(gateway.check, { size_bytes: null, fit: "unknown" });
  await checkName("gemma4:12b");
  expect(
    await screen.findByText(
      /did not say how large it is\. The download stops if it grows past 80 GiB/,
    ),
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "Download" })).toBeTruthy();

  gateway.check = { ...gateway.check, size_bytes: 40 * GIB, fit: "too_large" };
  await checkName("gemma4:27b");
  expect(
    await screen.findByText(/It needs more than the GPU memory/),
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "Download" })).toBeTruthy();
});

test("a download can be cancelled until its last step", async () => {
  gateway.pull = pull({ phase: "finishing" });
  load();
  const cancel = await screen.findByRole("button", { name: "Cancel download" });
  expect(cancel).toHaveProperty("disabled", true);

  gateway.pull = pull();
  await waitFor(() => expect(cancel).toHaveProperty("disabled", false), SOON);
  fireEvent.click(cancel);
  expect(await screen.findByText(/gemma4:12b was cancelled/)).toBeTruthy();
  expect(changes()).toEqual(["DELETE ollama/pulls"]);
});

test.each([
  [
    { status: "failed", reason: "disk_full" },
    "gemma4:12b was not downloaded. The disk of the PC that runs Ollama is full.",
  ],
  [
    { status: "refused", reason: "over_limit" },
    "gemma4:12b was not downloaded. It is larger than the limit (ollama.pull_max_gb in config.yaml).",
  ],
  [
    { status: "failed", reason: "a later Gateway's word" },
    "gemma4:12b was not downloaded. Ollama reported an error. Its own log says more.",
  ],
  [
    { status: "done", selectable: false },
    "gemma4:12b is downloaded. It appears in the model lists after the next launch.",
  ],
] satisfies [Partial<OllamaPull>, string][])(
  "a download that ended with $0.status, $0.reason",
  async (end, text) => {
    gateway.pull = pull(end);
    load();
    expect(await screen.findByText(text)).toBeTruthy();
  },
);

test("a model is deleted after a question, and a refusal keeps the question open", async () => {
  gateway.installed.push(
    installed("fr-bash-r1:latest", { specialist: true, configured: false }),
  );
  gateway.pull = pull({ name: "qwen3:8b", status: "done", selectable: true });
  load();
  fireEvent.click(
    await screen.findByRole("button", { name: "Delete qwen3:8b" }),
  );
  // A specialist belongs to the program that made it.
  expect(
    screen.queryByRole("button", { name: /fr-bash-r1/, hidden: true }),
  ).toBeNull();
  const dialog = within(await screen.findByRole("dialog"));
  expect(dialog.getByText("Delete qwen3:8b from Ollama?")).toBeTruthy();
  expect(dialog.getByText(/^This frees 5 GiB\./)).toBeTruthy();
  expect(
    dialog.getByText(/a custom agent set to it uses the first model/),
  ).toBeTruthy();
  expect(changes()).toEqual([]);

  gateway.refusal = { status: 502, code: "daemon_error" };
  fireEvent.click(dialog.getByRole("button", { name: "Delete" }));
  expect(await dialog.findByText(/^Ollama reported an error/)).toBeTruthy();

  Object.assign(gateway, { refusal: null, pull: null, installed: [] });
  fireEvent.click(dialog.getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("No models are installed.")).toBeTruthy();
  expect(changes().at(-1)).toBe(
    'POST ollama/models/delete {"name":"qwen3:8b"}',
  );
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() =>
    expect(screen.queryByText(/qwen3:8b is downloaded/)).toBeNull(),
  );
});

test("switched off by the operator it only lists", async () => {
  gateway.canManage = false;
  load();
  expect(await screen.findByText("qwen3:8b")).toBeTruthy();
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(gateway.requests).toEqual(["GET ollama/models"]);
});
