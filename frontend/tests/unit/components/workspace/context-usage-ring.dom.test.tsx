import { afterEach, describe, expect, it, rs } from "@rstest/core";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";

import { ContextUsageRing } from "@/components/workspace/context-usage-ring";
import { enUS } from "@/core/i18n/locales/en-US";
import type {
  ContextUsage,
  ContextUsageBreakdown,
} from "@/core/threads/token-usage";

rs.mock("@/core/i18n/hooks", () => ({
  useI18n: () => ({ locale: "en-US", t: enUS }),
}));

const BREAKDOWN: ContextUsageBreakdown = {
  totalTokens: 1000,
  systemPromptTokens: 100,
  builtinToolsTokens: 200,
  mcpToolsTokens: 50,
  skillBodyTokens: 25,
  memoryTokens: 30,
  taskStateTokens: 40,
  otherInjectionTokens: 5,
  conversationTokens: 500,
  toolResultTokens: 50,
  modelName: "offline",
  capturedAt: "2026-11-12T00:00:00Z",
};

const USAGE: ContextUsage = {
  tokenCount: 600,
  limitTokens: 10000,
  composedTokens: 1000,
  request: {
    totalTokens: 1000,
    limitTokens: 10000,
    maskedResults: 0,
    elidedResults: 0,
    droppedMessages: 0,
    firstKeptMessageId: null,
    model: "offline",
  },
  compactions: [],
};

function request(
  changes: Partial<NonNullable<ContextUsage["request"]>>,
): ContextUsage {
  return { ...USAGE, request: { ...USAGE.request!, ...changes } };
}

/** A picked model with room for *promptLimit* tokens. */
function picked(promptLimit: number | null, name = "picked") {
  return { name, model: `provider/${name}`, prompt_limit: promptLimit };
}

afterEach(() => {
  cleanup();
});

function ringTrigger() {
  return screen.getByTestId("context-usage-ring");
}

function circles() {
  return ringTrigger().querySelectorAll("circle");
}

async function openPopover() {
  fireEvent.click(ringTrigger());
  return screen.findByTestId("context-usage-popover");
}

describe("ContextUsageRing", () => {
  it("renders the neutral placeholder before a snapshot exists", async () => {
    const onOpen = rs.fn();
    render(<ContextUsageRing breakdown={null} onOpen={onOpen} />);

    expect(ringTrigger().dataset.contextUsageState).toBe("empty");
    expect(ringTrigger().getAttribute("aria-label")).toBe(
      "Context composition, no data yet",
    );
    expect(circles()).toHaveLength(1);
    expect(circles()[0]?.getAttribute("stroke-dasharray")).toBe("2 3");
    // Without a known window the placeholder stays light.
    expect(circles()[0]?.getAttribute("class")).toContain("text-border");
    expect(ringTrigger().querySelector("svg")?.getAttribute("class")).toContain(
      "size-3.5",
    );

    const popover = await openPopover();
    expect(popover.getAttribute("aria-label")).toBe("Context composition");
    expect(popover.className).toContain("data-[state=open]:animate-in");
    expect(
      within(popover).getByText(
        "No composition data yet. Send a message and it will be captured.",
      ),
    ).toBeTruthy();
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("keeps a solid light track before a figure when the model's window is known", () => {
    render(<ContextUsageRing breakdown={null} model={picked(4000)} />);

    expect(ringTrigger().dataset.contextUsageState).toBe("empty");
    expect(circles()).toHaveLength(1);
    expect(circles()[0]?.getAttribute("stroke-dasharray")).toBeNull();
    expect(circles()[0]?.getAttribute("class")).toContain("text-border");
  });

  it("keeps the dashed track light before a figure when the model declares no window", () => {
    render(<ContextUsageRing breakdown={null} model={picked(null)} />);

    expect(ringTrigger().dataset.contextUsageState).toBe("empty");
    expect(circles()).toHaveLength(1);
    expect(circles()[0]?.getAttribute("stroke-dasharray")).toBe("2 3");
    expect(circles()[0]?.getAttribute("class")).toContain("text-border");
  });

  it("shows the shares of the room for one request and what is left of it", async () => {
    const onOpen = rs.fn();
    render(
      <ContextUsageRing usage={USAGE} breakdown={BREAKDOWN} onOpen={onOpen} />,
    );

    expect(ringTrigger().dataset.contextUsageState).toBe("window");
    expect(ringTrigger().getAttribute("aria-label")).toBe(
      "Context composition, 10% of the room for one request used",
    );
    // A solid track plus the filled arc.
    expect(circles()).toHaveLength(2);
    expect(circles()[0]?.getAttribute("stroke-dasharray")).toBeNull();
    expect(circles()[0]?.getAttribute("class")).toContain("text-border");

    const popover = await openPopover();
    expect(within(popover).getByText("1.0K of 10.0K tokens")).toBeTruthy();
    expect(within(popover).getByText("10%")).toBeTruthy();
    expect(
      within(popover).getByText("Share of the room for one request"),
    ).toBeTruthy();
    expect(
      within(popover).getByText(
        "10.0K is the room for one request: the model's window minus the reply, with 10% held back.",
      ),
    ).toBeTruthy();
    expect(
      within(popover).queryByText(/left out|not sent|Estimate/),
    ).toBeNull();
    expect(within(popover).getByText("9.0K remaining")).toBeTruthy();
    expect(within(popover).getByText("System prompt")).toBeTruthy();
    expect(within(popover).getByText("100 · 1%")).toBeTruthy();
    expect(within(popover).getByText("250 · 2.5%")).toBeTruthy();
    expect(within(popover).getByText("550 · 5.5%")).toBeTruthy();
    expect(within(popover).getByText("offline")).toBeTruthy();
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("shares of used tokens when the model declares no window", async () => {
    const onOpen = rs.fn();
    render(
      <ContextUsageRing
        usage={{ ...USAGE, request: null }}
        breakdown={BREAKDOWN}
        model={picked(null)}
        onOpen={onOpen}
      />,
    );

    expect(ringTrigger().dataset.contextUsageState).toBe("used-only");
    expect(ringTrigger().getAttribute("aria-label")).toBe(
      "Context composition, 1.0K tokens used",
    );
    expect(circles()).toHaveLength(1);
    expect(circles()[0]?.getAttribute("stroke-dasharray")).toBe("2 3");
    expect(circles()[0]?.getAttribute("class")).toContain("text-primary");

    const popover = await openPopover();
    expect(within(popover).getByText("1.0K tokens used")).toBeTruthy();
    expect(within(popover).getByText("Share of the tokens used")).toBeTruthy();
    expect(within(popover).queryByText(/remaining$/)).toBeNull();
    expect(within(popover).getByText("100 · 10%")).toBeTruthy();
    expect(within(popover).getByText("250 · 25%")).toBeTruthy();
    expect(within(popover).getByText("550 · 55%")).toBeTruthy();
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("draws no arc while a known window is still empty", async () => {
    render(
      <ContextUsageRing
        usage={request({ totalTokens: 0 })}
        breakdown={{
          ...BREAKDOWN,
          totalTokens: 0,
          systemPromptTokens: 0,
          builtinToolsTokens: 0,
          mcpToolsTokens: 0,
          skillBodyTokens: 0,
          memoryTokens: 0,
          taskStateTokens: 0,
          otherInjectionTokens: 0,
          conversationTokens: 0,
          toolResultTokens: 0,
        }}
      />,
    );

    expect(ringTrigger().dataset.contextUsageState).toBe("window");
    expect(ringTrigger().getAttribute("aria-label")).toBe(
      "Context composition, 0% of the room for one request used",
    );
    expect(circles()).toHaveLength(1);

    const popover = await openPopover();
    expect(within(popover).getByText("0 of 10.0K tokens")).toBeTruthy();
    expect(within(popover).getByText("10.0K remaining")).toBeTruthy();
  });

  it("expands and collapses grouped rows", async () => {
    render(<ContextUsageRing usage={USAGE} breakdown={BREAKDOWN} />);
    const popover = await openPopover();

    const tools = within(popover).getByRole("button", { name: /Tools/ });
    expect(tools.getAttribute("aria-expanded")).toBe("false");
    expect(within(popover).queryByText("Built-in")).toBeNull();

    fireEvent.click(tools);
    expect(tools.getAttribute("aria-expanded")).toBe("true");
    expect(within(popover).getByText("Built-in")).toBeTruthy();
    expect(within(popover).getByText("MCP")).toBeTruthy();

    fireEvent.click(tools);
    expect(tools.getAttribute("aria-expanded")).toBe("false");
    expect(within(popover).queryByText("Built-in")).toBeNull();
  });

  it("keeps the chevron beside the label and every number right-aligned", async () => {
    render(<ContextUsageRing usage={USAGE} breakdown={BREAKDOWN} />);
    const popover = await openPopover();

    // A leaf row has no chevron, and its number is the last item.
    const systemRow = within(popover).getByText("System prompt").closest("div");
    expect(systemRow?.querySelector("svg")).toBeNull();
    expect(systemRow?.lastElementChild?.textContent).toBe("100 · 1%");

    // An expandable row puts the chevron right after the label, so the number
    // still ends at the same right edge.
    const tools = within(popover).getByRole("button", { name: /Tools/ });
    const toolsLabel = within(tools).getByText("Tools");
    expect(toolsLabel.nextElementSibling?.tagName.toLowerCase()).toBe("svg");
    expect(toolsLabel.nextElementSibling?.getAttribute("class")).toContain(
      "size-3",
    );
    expect(tools.lastElementChild?.textContent).toBe("250 · 2.5%");
  });

  it("draws a minimum visible arc for tiny window usage", () => {
    render(
      <ContextUsageRing
        usage={request({ totalTokens: 1 })}
        breakdown={{ ...BREAKDOWN, totalTokens: 1 }}
      />,
    );

    expect(circles()).toHaveLength(2);
    const arcLength = Number.parseFloat(
      circles()[1]?.getAttribute("stroke-dasharray") ?? "",
    );
    // About 12° of the 16px ring, not the true sub-pixel share.
    expect(arcLength).toBeGreaterThan(1.4);
    expect(arcLength).toBeCloseTo((12 / 360) * 2 * Math.PI * 7, 2);
    expect(ringTrigger().getAttribute("aria-label")).toBe(
      "Context composition, <0.1% of the room for one request used",
    );
  });

  it("draws a full arc for a request that did not fit and keeps the real figure", async () => {
    render(
      <ContextUsageRing
        usage={request({ totalTokens: 12_000 })}
        breakdown={{ ...BREAKDOWN, totalTokens: 12_000 }}
      />,
    );

    expect(circles()).toHaveLength(2);
    const arcLength = Number.parseFloat(
      circles()[1]?.getAttribute("stroke-dasharray") ?? "",
    );
    expect(arcLength).toBeCloseTo(2 * Math.PI * 7, 2);

    const popover = await openPopover();
    expect(within(popover).getByText("120%")).toBeTruthy();
  });

  it("follows the picked model's room without waiting for a new request", () => {
    const ring = (promptLimit: number | null) => (
      <ContextUsageRing
        usage={USAGE}
        breakdown={BREAKDOWN}
        model={picked(promptLimit)}
      />
    );
    const { rerender } = render(ring(null));
    expect(ringTrigger().dataset.contextUsageState).toBe("used-only");
    expect(circles()).toHaveLength(1);
    expect(circles()[0]?.getAttribute("class")).toContain("text-primary");

    rerender(ring(4000));
    expect(ringTrigger().dataset.contextUsageState).toBe("window");
    expect(ringTrigger().getAttribute("aria-label")).toBe(
      "Context composition, 25% of the room for one request used",
    );
    expect(circles()).toHaveLength(2);
    expect(circles()[0]?.getAttribute("class")).toContain("text-border");

    rerender(ring(null));
    expect(ringTrigger().dataset.contextUsageState).toBe("used-only");
    expect(circles()).toHaveLength(1);
  });

  it("says what the last request went without", async () => {
    render(
      <ContextUsageRing
        usage={request({
          maskedResults: 3,
          elidedResults: 1,
          droppedMessages: 12,
        })}
        // Counted before the guard left anything out.
        breakdown={{ ...BREAKDOWN, totalTokens: 14_000 }}
      />,
    );

    const popover = await openPopover();
    expect(within(popover).getByText("1.0K of 10.0K tokens")).toBeTruthy();
    expect(
      within(popover).getByText("3 old tool results sent as file pointers"),
    ).toBeTruthy();
    expect(
      within(popover).getByText("1 old tool result left out"),
    ).toBeTruthy();
    expect(
      within(popover).getByText("12 earlier messages not sent"),
    ).toBeTruthy();
  });

  it("marks a figure counted from the stored messages as an estimate", async () => {
    // After /compact, and before the first answer, no request describes the chat.
    render(
      <ContextUsageRing
        usage={{ ...USAGE, request: null, composedTokens: null }}
        breakdown={null}
      />,
    );

    expect(ringTrigger().dataset.contextUsageState).toBe("window");
    const popover = await openPopover();
    expect(within(popover).getByText("600 of 10.0K tokens")).toBeTruthy();
    expect(
      within(popover).getByText(/^Estimate from the stored messages/),
    ).toBeTruthy();
    expect(within(popover).queryByText("System prompt")).toBeNull();
  });

  it("labels the popover with the selected model", async () => {
    render(
      <ContextUsageRing
        usage={USAGE}
        breakdown={BREAKDOWN}
        model={picked(4000, "selected-model")}
      />,
    );

    const popover = await openPopover();
    expect(within(popover).getByText("selected-model")).toBeTruthy();
    expect(within(popover).queryByText("offline")).toBeNull();
  });
});
