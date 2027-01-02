import { expect, test } from "@rstest/core";
import { QueryClient, QueryObserver } from "@tanstack/react-query";

import {
  formatCost,
  contextFill,
  contextLimit,
  contextUsageCategories,
  contextUsageShare,
  retainThreadTokenUsagePlaceholder,
  selectContextUsage,
  selectContextUsageBreakdown,
  threadTokenUsageQueryKey,
  threadTokenUsageToCostSummary,
  threadTokenUsageToSpendBudget,
  threadTokenUsageToTokenUsage,
  type ContextUsage,
  type ContextUsageBreakdown,
} from "@/core/threads/token-usage";
import type { ThreadTokenUsageResponse } from "@/core/threads/types";

test("maps backend thread token usage to UI token usage", () => {
  const response: ThreadTokenUsageResponse = {
    thread_id: "thread-1",
    total_input_tokens: 90,
    total_output_tokens: 60,
    total_tokens: 150,
    total_runs: 2,
    by_model: { unknown: { tokens: 150, runs: 2 } },
    by_caller: {
      lead_agent: 120,
      subagent: 25,
      middleware: 5,
    },
  };

  expect(threadTokenUsageToTokenUsage(response)).toEqual({
    inputTokens: 90,
    outputTokens: 60,
    totalTokens: 150,
  });
});

test("returns null when backend thread token usage is unavailable", () => {
  expect(threadTokenUsageToTokenUsage(null)).toBeNull();
  expect(threadTokenUsageToTokenUsage(undefined)).toBeNull();
});

function baseResponse(
  overrides: Partial<ThreadTokenUsageResponse> = {},
): ThreadTokenUsageResponse {
  return {
    thread_id: "t1",
    total_input_tokens: 100,
    total_output_tokens: 50,
    total_tokens: 150,
    total_runs: 1,
    by_model: {},
    by_caller: { lead_agent: 150, subagent: 0, middleware: 0 },
    ...overrides,
  };
}

test("cost summary is null when no currency (no pricing configured)", () => {
  expect(threadTokenUsageToCostSummary(baseResponse())).toBeNull();
  expect(
    threadTokenUsageToCostSummary(baseResponse({ currency: null })),
  ).toBeNull();
  expect(threadTokenUsageToCostSummary(null)).toBeNull();
});

test("cost summary surfaces models that ran without a configured price", () => {
  // The reason a cost renders as "—": tokens were spent on models with no
  // `pricing:` block. Carrying the names lets the UI say which one to fix
  // instead of showing an unexplained dash.
  const noneP = threadTokenUsageToCostSummary(
    baseResponse({
      total_cost: null,
      currency: "USD",
      unpriced_models: ["gpt-5.6-sol", "grok-4.5"],
    }),
  );
  expect(noneP!.totalCost).toBeNull();
  expect(noneP!.unpricedModels).toEqual(["gpt-5.6-sol", "grok-4.5"]);

  // A partial total is real but understates the spend — same signal, cost set.
  const partial = threadTokenUsageToCostSummary(
    baseResponse({
      total_cost: 1.25,
      currency: "USD",
      unpriced_models: ["grok-4.5"],
    }),
  );
  expect(partial!.totalCost).toBe(1.25);
  expect(partial!.unpricedModels).toEqual(["grok-4.5"]);

  // Absent / malformed entries degrade to an empty list rather than rendering
  // a note about "undefined".
  expect(
    threadTokenUsageToCostSummary(baseResponse({ currency: "USD" }))!
      .unpricedModels,
  ).toEqual([]);
  expect(
    threadTokenUsageToCostSummary(
      baseResponse({
        currency: "USD",
        unpriced_models: ["ok", "", null, 7] as unknown as string[],
      }),
    )!.unpricedModels,
  ).toEqual(["ok"]);
});

test("cost summary carries total, currency and non-zero aux counters", () => {
  const summary = threadTokenUsageToCostSummary(
    baseResponse({
      total_cost: 0.42,
      currency: "USD",
      aux: {
        memory: {
          tokens: 600,
          input_tokens: 500,
          output_tokens: 100,
          calls: 2,
          cost: 0.01,
        },
        suggestions: {
          tokens: 120,
          input_tokens: 100,
          output_tokens: 20,
          calls: 3,
          cost: null,
        },
        // Zero-token category is dropped so an enabled-but-unused feature adds no row.
        empty: {
          tokens: 0,
          input_tokens: 0,
          output_tokens: 0,
          calls: 0,
          cost: null,
        },
      },
    }),
  );
  expect(summary).not.toBeNull();
  expect(summary!.totalCost).toBe(0.42);
  expect(summary!.currency).toBe("USD");
  expect(summary!.aux).toEqual({
    memory: { tokens: 600, cost: 0.01, promoCost: null },
    suggestions: { tokens: 120, cost: null, promoCost: null },
  });
});

test("formatCost keeps precision for sub-cent amounts", () => {
  // A whole-dollar amount uses 2 decimals; a fraction-of-a-cent amount keeps
  // more so it does not round away to $0.00.
  expect(formatCost(12.5, "USD")).toBe("$12.50");
  expect(formatCost(0.0012, "USD")).toBe("$0.0012");
  expect(formatCost(0, "USD")).toBe("$0.00");
  // The header pill on a phone, which has no room for the cents.
  expect(formatCost(1234.56, "USD", { whole: true })).toBe("$1,235");
});

test("formatCost falls back to a plain code for a malformed currency", () => {
  // A malformed (non 3-letter) code makes Intl throw; formatCost must not crash.
  expect(formatCost(1.5, "BADCODE")).toBe("BADCODE 1.50");
});

test("retains placeholder usage only for the current thread", () => {
  const response: ThreadTokenUsageResponse = {
    thread_id: "thread-1",
    total_input_tokens: 90,
    total_output_tokens: 60,
    total_tokens: 150,
    total_runs: 2,
    by_model: { unknown: { tokens: 150, runs: 2 } },
    by_caller: {
      lead_agent: 120,
      subagent: 25,
      middleware: 5,
    },
  };

  expect(retainThreadTokenUsagePlaceholder(response, "thread-1")).toBe(
    response,
  );
  expect(
    retainThreadTokenUsagePlaceholder(response, "thread-2"),
  ).toBeUndefined();
  expect(retainThreadTokenUsagePlaceholder(null, undefined)).toBeUndefined();
});

test("query observer keeps same-thread data but drops it while a new thread is pending", async () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const threadA: ThreadTokenUsageResponse = {
    thread_id: "thread-a",
    total_input_tokens: 90,
    total_output_tokens: 60,
    total_tokens: 150,
    total_runs: 2,
    by_model: { unknown: { tokens: 150, runs: 2 } },
    by_caller: { lead_agent: 120, subagent: 25, middleware: 5 },
  };
  const threadB: ThreadTokenUsageResponse = {
    ...threadA,
    thread_id: "thread-b",
    total_tokens: 200,
  };
  let queryResult = Promise.resolve(threadA);
  let resolveRefresh: (value: ThreadTokenUsageResponse) => void = () =>
    undefined;
  let resolveThreadB: (value: ThreadTokenUsageResponse) => void = () =>
    undefined;
  const observer = new QueryObserver<ThreadTokenUsageResponse | null>(
    queryClient,
    {
      queryKey: threadTokenUsageQueryKey("thread-a"),
      queryFn: () => queryResult,
      placeholderData: (previous) =>
        retainThreadTokenUsagePlaceholder(previous, "thread-a"),
    },
  );
  const unsubscribe = observer.subscribe(() => undefined);

  try {
    await observer.refetch();
    expect(observer.getCurrentResult().data).toBe(threadA);

    queryResult = new Promise((resolve) => {
      resolveRefresh = resolve;
    });
    const sameThreadRefetch = observer.refetch();
    expect(observer.getCurrentResult().data).toBe(threadA);
    resolveRefresh(threadA);
    await sameThreadRefetch;

    const pendingThreadB = new Promise<ThreadTokenUsageResponse>((resolve) => {
      resolveThreadB = resolve;
    });
    observer.setOptions({
      queryKey: threadTokenUsageQueryKey("thread-b"),
      queryFn: () => pendingThreadB,
      retry: false,
      placeholderData: (previous) =>
        retainThreadTokenUsagePlaceholder(previous, "thread-b"),
    });
    expect(observer.getCurrentResult().data).toBeUndefined();
    expect(observer.getCurrentResult().isPlaceholderData).toBe(false);

    resolveThreadB(threadB);
    await observer.refetch();
    expect(observer.getCurrentResult().data).toBe(threadB);
  } finally {
    resolveRefresh(threadA);
    resolveThreadB(threadB);
    unsubscribe();
    queryClient.clear();
  }
});

const _baseResponse = {
  thread_id: "thread-1",
  total_input_tokens: 0,
  total_output_tokens: 0,
  total_tokens: 0,
  total_runs: 0,
  by_model: {},
  by_caller: { lead_agent: 0, subagent: 0, middleware: 0 },
} satisfies ThreadTokenUsageResponse;

const _mark = {
  before_message_id: "h2",
  removed_messages: 4,
  at: "2026-07-06T00:00:00+00:00",
};

test("selectContextUsage projects the backend block to UI shape", () => {
  const response: ThreadTokenUsageResponse = {
    ..._baseResponse,
    context_usage: {
      token_count: 350,
      max_context_tokens: 1000,
      limit_tokens: 720,
      percentage: 97.2,
      request: {
        total_tokens: 700,
        limit_tokens: 720,
        percentage: 97.2,
        masked_results: 3,
        elided_results: 2,
        dropped_messages: 4,
        first_kept_message_id: "h3",
        model: "provider/model",
      },
      breakdown: _breakdownPayload,
      compactions: [_mark],
    },
  };

  expect(selectContextUsage(response)).toEqual({
    tokenCount: 350,
    limitTokens: 720,
    composedTokens: 1000,
    request: {
      totalTokens: 700,
      limitTokens: 720,
      maskedResults: 3,
      elidedResults: 2,
      droppedMessages: 4,
      firstKeptMessageId: "h3",
      model: "provider/model",
    },
    compactions: [_mark],
  });
});

test("selectContextUsage preserves nullable capacity", () => {
  const response: ThreadTokenUsageResponse = {
    ..._baseResponse,
    context_usage: {
      token_count: 200,
      max_context_tokens: null,
      percentage: null,
    },
  };

  expect(selectContextUsage(response)).toEqual({
    tokenCount: 200,
    limitTokens: null,
    composedTokens: null,
    request: null,
    compactions: [],
  });
});

test("selectContextUsage returns null when context_usage is missing", () => {
  expect(selectContextUsage(_baseResponse)).toBeNull();
  expect(
    selectContextUsage({ ..._baseResponse, context_usage: null }),
  ).toBeNull();
  expect(selectContextUsage(null)).toBeNull();
  expect(selectContextUsage(undefined)).toBeNull();
});

const PROMO_BASE: ThreadTokenUsageResponse = {
  thread_id: "t",
  total_tokens: 0,
  total_input_tokens: 0,
  total_output_tokens: 0,
  total_runs: 0,
  by_model: {},
  by_caller: { lead_agent: 0, subagent: 0, middleware: 0 },
  currency: "USD",
};

test("cost summary carries the promo total alongside the standard one", () => {
  const summary = threadTokenUsageToCostSummary({
    ...PROMO_BASE,
    total_cost: 34.75,
    promo_total_cost: 31.15,
  });
  expect(summary?.totalCost).toBe(34.75);
  expect(summary?.promoTotalCost).toBe(31.15);
});

test("cost summary promo total is null when the backend reports none", () => {
  const summary = threadTokenUsageToCostSummary({
    ...PROMO_BASE,
    total_cost: 30,
  });
  expect(summary?.promoTotalCost).toBeNull();
});

test("cost summary drops a promo total identical to the standard total", () => {
  // Printing the same figure twice in green and red claims a discount that does
  // not exist, so an equal pair collapses back to a single price.
  const summary = threadTokenUsageToCostSummary({
    ...PROMO_BASE,
    total_cost: 30,
    promo_total_cost: 30,
  });
  expect(summary?.promoTotalCost).toBeNull();
});

test("aux rows carry their own promo cost, per sink", () => {
  // Memory and suggestions can each run on a different model from the
  // conversation, so a discount applies per sink rather than thread-wide.
  const summary = threadTokenUsageToCostSummary({
    ...PROMO_BASE,
    total_cost: 30,
    aux: {
      memory: {
        tokens: 600,
        input_tokens: 500,
        output_tokens: 100,
        calls: 2,
        cost: 1.15,
        promo_cost: 0.28,
      },
      suggestions: {
        tokens: 120,
        input_tokens: 100,
        output_tokens: 20,
        calls: 1,
        cost: 5,
        promo_cost: null,
      },
    },
  });
  expect(summary!.aux.memory!).toEqual({
    tokens: 600,
    cost: 1.15,
    promoCost: 0.28,
  });
  expect(summary!.aux.suggestions!).toEqual({
    tokens: 120,
    cost: 5,
    promoCost: null,
  });
});

test("an aux promo cost equal to its standard cost collapses to null", () => {
  const summary = threadTokenUsageToCostSummary({
    ...PROMO_BASE,
    total_cost: 30,
    aux: {
      memory: {
        tokens: 600,
        input_tokens: 500,
        output_tokens: 100,
        calls: 2,
        cost: 1.15,
        promo_cost: 1.15,
      },
    },
  });
  expect(summary!.aux.memory!.promoCost).toBeNull();
});

// ---------------------------------------------------------------------------
// Spend budget (roadmap item 2) — the header's "budget left" line
// ---------------------------------------------------------------------------

const BUDGET_BASE: ThreadTokenUsageResponse = {
  thread_id: "thread-budget",
  total_input_tokens: 0,
  total_output_tokens: 0,
  total_tokens: 0,
  total_runs: 0,
  by_model: {},
  by_caller: { lead_agent: 0, subagent: 0, middleware: 0 },
  currency: "USD",
};

test("no spend budget block yields no budget summary", () => {
  expect(threadTokenUsageToSpendBudget(BUDGET_BASE)).toBeNull();
  expect(threadTokenUsageToSpendBudget(undefined)).toBeNull();
});

test("a budget with no usable limit yields no budget summary", () => {
  expect(
    threadTokenUsageToSpendBudget({
      ...BUDGET_BASE,
      spend_budget: { currency: "USD", limits: [] },
    }),
  ).toBeNull();
});

test("the tightest window is the one surfaced", () => {
  const budget = threadTokenUsageToSpendBudget({
    ...BUDGET_BASE,
    spend_budget: {
      currency: "USD",
      limits: [
        { period: "daily", limit: 10, spent: 1, remaining: 9, fraction: 0.1 },
        {
          period: "weekly",
          limit: 50,
          spent: 48,
          remaining: 2,
          fraction: 0.96,
        },
      ],
      warn_threshold: 0.8,
      hard_stop_threshold: 1,
      exceeded: false,
    },
  });
  expect(budget!.tightest!.period).toBe("weekly");
  expect(budget!.tightest!.remaining).toBe(2);
  expect(budget!.limits).toHaveLength(2);
  expect(budget!.exceeded).toBe(false);
  expect(budget!.warnThreshold).toBe(0.8);
});

test("an exhausted cap is reported as exceeded", () => {
  const budget = threadTokenUsageToSpendBudget({
    ...BUDGET_BASE,
    spend_budget: {
      currency: "USD",
      limits: [
        { period: "daily", limit: 10, spent: 12, remaining: 0, fraction: 1.2 },
      ],
      exceeded: true,
    },
  });
  expect(budget!.exceeded).toBe(true);
  expect(budget!.tightest!.remaining).toBe(0);
});

test("the cost summary carries the spend budget so no extra prop is threaded", () => {
  const summary = threadTokenUsageToCostSummary({
    ...BUDGET_BASE,
    total_cost: 1.5,
    spend_budget: {
      currency: "USD",
      limits: [
        {
          period: "daily",
          limit: 10,
          spent: 1.5,
          remaining: 8.5,
          fraction: 0.15,
        },
      ],
    },
  });
  expect(summary!.spendBudget!.tightest!.remaining).toBe(8.5);
});

test("a cost summary without a budget keeps the field null", () => {
  const summary = threadTokenUsageToCostSummary({
    ...BUDGET_BASE,
    total_cost: 1.5,
  });
  expect(summary!.spendBudget).toBeNull();
});

// --- Replaced turns (editing an earlier message) ---------------------------
//
// Editing a message replaces the turns that followed it. That spend already
// happened, so it stays inside the total; the replaced runs are no longer turns
// of the conversation, so they are not steps in the chart. The summary has to
// carry both halves for the header to reconcile them.

test("replaced spend is carried alongside the total, not folded into the steps", () => {
  const summary = threadTokenUsageToCostSummary({
    ...BUDGET_BASE,
    currency: "USD",
    total_cost: 9,
    superseded_cost: 7.5,
    superseded_tokens: 1_100_000,
    superseded_runs: 1,
    steps: [{ index: 1, run_id: "replacement", tokens: 10, cost: 1.5 }],
  });

  expect(summary!.totalCost).toBe(9);
  expect(summary!.supersededCost).toBe(7.5);
  expect(summary!.supersededRuns).toBe(1);
  expect(summary!.supersededTokens).toBe(1_100_000);
  // The chart's last cumulative point plus the replaced spend is the headline.
  const charted = summary!.steps.at(-1)!.cumulativeCost;
  expect(charted + summary!.supersededCost!).toBeCloseTo(summary!.totalCost!);
});

test("an unedited thread reports no replaced spend, so the row can be dropped", () => {
  const summary = threadTokenUsageToCostSummary({
    ...BUDGET_BASE,
    currency: "USD",
    total_cost: 1.5,
  });
  expect(summary!.supersededCost).toBeNull();
  expect(summary!.supersededRuns).toBe(0);
});

test("a replaced-spend promo equal to the standard rate is not a discount", () => {
  const summary = threadTokenUsageToCostSummary({
    ...BUDGET_BASE,
    currency: "USD",
    total_cost: 9,
    superseded_cost: 7.5,
    superseded_promo_cost: 7.5,
  });
  expect(summary!.supersededPromoCost).toBeNull();
});

test("a genuinely discounted replaced turn keeps both figures", () => {
  const summary = threadTokenUsageToCostSummary({
    ...BUDGET_BASE,
    currency: "USD",
    total_cost: 9,
    superseded_cost: 7.5,
    superseded_promo_cost: 2,
  });
  expect(summary!.supersededPromoCost).toBe(2);
});

// --- Subagent batches ---------------------------------------------------------
//
// Batch items run outside any run, so the Gateway adds their spend to the total
// and leaves it out of the steps. The row has to make up the difference.

test("the steps, the replaced turns and the batch items add up to the total", () => {
  const summary = threadTokenUsageToCostSummary({
    ...BUDGET_BASE,
    currency: "USD",
    total_cost: 12,
    superseded_cost: 7.5,
    total_batch_items: 4,
    batch_items_cost: 3,
    batch_items_promo_cost: 1.25,
    steps: [{ index: 1, run_id: "r1", tokens: 10, cost: 1.5 }],
  });

  expect(summary!.batchItems).toBe(4);
  expect(summary!.batchItemsPromoCost).toBe(1.25);
  expect(
    summary!.steps.at(-1)!.cumulativeCost +
      summary!.supersededCost! +
      summary!.batchItemsCost!,
  ).toBeCloseTo(summary!.totalCost!);
});

test("batch items without a price or a discount add no batch figure", () => {
  const unpriced = threadTokenUsageToCostSummary({
    ...BUDGET_BASE,
    currency: "USD",
    total_cost: 1.5,
    total_batch_items: 2,
    batch_items_cost: null,
  });
  // No figure means no row, while the token totals still count the items.
  expect(unpriced!.batchItemsCost).toBeNull();
  expect(unpriced!.batchItems).toBe(2);

  const undiscounted = threadTokenUsageToCostSummary({
    ...BUDGET_BASE,
    currency: "USD",
    total_cost: 9,
    batch_items_cost: 7.5,
    batch_items_promo_cost: 7.5,
  });
  expect(undiscounted!.batchItemsPromoCost).toBeNull();
});

// --- Workflow agents (Double Plus Ultracode, FORK.md §44) -------------------
//
// A workflow's agents run on their own threads. That spend is real but it is no
// turn of this conversation, so it stays out of the total and the chart and is
// carried as its own row.

test("workflow agent spend is its own row, outside the total", () => {
  const summary = threadTokenUsageToCostSummary({
    ...BUDGET_BASE,
    currency: "USD",
    total_cost: 1.5,
    delegated: {
      threads: 3,
      runs: 4,
      tokens: 900,
      cost: 2.25,
      promo_cost: 2.25,
    },
  });
  expect(summary!.totalCost).toBe(1.5);
  expect(summary!.delegated).toEqual({
    cost: 2.25,
    // Equal to the standard figure, so not a discount.
    promoCost: null,
    threads: 3,
    runs: 4,
  });
});

test("a thread with no workflow agents, or none priced, drops the row", () => {
  for (const delegated of [
    undefined,
    null,
    { threads: 1, runs: 1, tokens: 10, cost: null, promo_cost: null },
  ]) {
    const summary = threadTokenUsageToCostSummary({
      ...BUDGET_BASE,
      currency: "USD",
      total_cost: 1.5,
      delegated,
    });
    expect(summary!.delegated).toBeNull();
  }
});

const _breakdownPayload: NonNullable<
  NonNullable<ThreadTokenUsageResponse["context_usage"]>["breakdown"]
> = {
  total_tokens: 1000,
  percentage: 10,
  remaining_tokens: 9000,
  system_prompt_tokens: 100,
  builtin_tools_tokens: 200,
  mcp_tools_tokens: 50,
  skill_body_tokens: 25,
  memory_tokens: 30,
  task_state_tokens: 40,
  other_injection_tokens: 5,
  conversation_tokens: 500,
  tool_result_tokens: 50,
  model_name: "offline",
  context_window: 10000,
  captured_at: "2026-11-12T00:00:00Z",
};

const _breakdown: ContextUsageBreakdown = {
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

test("selectContextUsageBreakdown projects the backend snapshot to UI shape", () => {
  const response: ThreadTokenUsageResponse = {
    ..._baseResponse,
    context_usage: {
      token_count: 1000,
      max_context_tokens: 10000,
      percentage: 10,
      breakdown: _breakdownPayload,
    },
  };

  expect(selectContextUsageBreakdown(response)).toEqual(_breakdown);
});

test("selectContextUsageBreakdown returns null without a snapshot", () => {
  expect(selectContextUsageBreakdown(_baseResponse)).toBeNull();
  expect(
    selectContextUsageBreakdown({
      ..._baseResponse,
      context_usage: {
        token_count: 1,
        max_context_tokens: null,
        percentage: null,
        breakdown: null,
      },
    }),
  ).toBeNull();
  expect(selectContextUsageBreakdown(null)).toBeNull();
  expect(selectContextUsageBreakdown(undefined)).toBeNull();
});

test("contextUsageCategories groups the flat counts exhaustively", () => {
  const categories = contextUsageCategories(_breakdown);
  expect(categories.map((category) => [category.key, category.tokens])).toEqual(
    [
      ["systemPrompt", 100],
      ["tools", 250],
      ["skills", 25],
      ["memoryContext", 75],
      ["conversation", 550],
    ],
  );
  expect(
    categories.reduce((total, category) => total + category.tokens, 0),
  ).toBe(_breakdown.totalTokens);
  expect(categories[1]?.subcategories).toEqual([
    { key: "builtinTools", tokens: 200 },
    { key: "mcpTools", tokens: 50 },
  ]);
  expect(categories[3]?.subcategories).toEqual([
    { key: "memory", tokens: 30 },
    { key: "taskState", tokens: 40 },
    { key: "otherInjection", tokens: 5 },
  ]);
  expect(categories[4]?.subcategories).toEqual([
    { key: "conversationMessages", tokens: 500 },
    { key: "toolResults", tokens: 50 },
  ]);
});

test("contextUsageShare guards against a missing denominator", () => {
  expect(contextUsageShare(250, 1000)).toBe(25);
  expect(contextUsageShare(0, 1000)).toBe(0);
  expect(contextUsageShare(1, 0)).toBeNull();
  expect(contextUsageShare(Number.NaN, 1000)).toBeNull();
  expect(contextUsageShare(1, Number.POSITIVE_INFINITY)).toBeNull();
});

const _usage: ContextUsage = {
  tokenCount: 400,
  limitTokens: 4000,
  composedTokens: 1000,
  request: {
    totalTokens: 800,
    limitTokens: 4000,
    maskedResults: 0,
    elidedResults: 0,
    droppedMessages: 0,
    firstKeptMessageId: null,
    model: "provider/model",
  },
  compactions: [],
};
const _composed: ContextUsage = { ..._usage, request: null };
const _estimate: ContextUsage = { ..._composed, composedTokens: null };

test("contextFill shows what the guard sent, not what was counted before it", () => {
  expect(contextFill(_usage)).toEqual({
    usedTokens: 800,
    limitTokens: 4000,
    percentage: 20,
    estimated: false,
  });
});

test("contextFill falls back to the composition, then to the stored messages", () => {
  expect(contextFill(_composed)).toMatchObject({
    usedTokens: 1000,
    percentage: 25,
    estimated: false,
  });
  expect(contextFill(_estimate)).toMatchObject({
    usedTokens: 400,
    percentage: 10,
    estimated: true,
  });
  expect(contextFill(null)).toBeNull();
  expect(contextFill({ ..._estimate, tokenCount: 0 })).toBeNull();
});

test("contextFill measures against the picked model's room and may pass 100", () => {
  const small = { model: "other/small", prompt_limit: 640 };
  expect(contextFill(_usage, small)).toMatchObject({
    limitTokens: 640,
    percentage: 125,
  });
  const unknown = { model: "other/unknown", prompt_limit: null };
  expect(contextFill(_usage, unknown)).toMatchObject({
    usedTokens: 800,
    limitTokens: null,
    percentage: null,
  });
});

test("contextFill keeps sub-tenth precision for the formatter", () => {
  const large = { model: "other/large", prompt_limit: 16_000_000 };
  expect(contextFill(_usage, large)?.percentage).toBeCloseTo(0.005, 6);
});

test("contextLimit trusts the guard for the model it was recorded for", () => {
  // The config can know less about a window than the client the run used.
  const same = { model: "provider/model", prompt_limit: 3000 };
  expect(contextLimit(_usage, same)).toBe(4000);
  expect(contextLimit(_estimate, same)).toBe(3000);
  expect(contextLimit(_estimate)).toBe(4000);
  expect(contextLimit(null, same)).toBe(3000);
  // Two entries share the provider's name: the record does not say whose room it was.
  const shared = { ..._usage, request: { ..._usage.request!, model: null } };
  expect(contextLimit(shared, same)).toBe(3000);
  expect(contextLimit(shared)).toBe(4000);
  // An older Gateway sends no prompt_limit.
  expect(contextLimit(_usage, { model: "other" })).toBeNull();
});
