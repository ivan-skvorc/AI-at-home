import type { TokenUsage } from "@/core/messages/usage";
import type { Model } from "@/core/models/types";

import type { ContextCompaction } from "./context-marks";
import type {
  ThreadTokenUsageResponse,
  ThreadTokenUsageStepResponse,
} from "./types";

export function threadTokenUsageQueryKey(threadId?: string | null) {
  return ["thread-token-usage", threadId] as const;
}

export function retainThreadTokenUsagePlaceholder(
  previous: ThreadTokenUsageResponse | null | undefined,
  threadId?: string | null,
): ThreadTokenUsageResponse | undefined {
  return previous && previous.thread_id === threadId ? previous : undefined;
}

export function threadTokenUsageToTokenUsage(
  usage: ThreadTokenUsageResponse | null | undefined,
): TokenUsage | null {
  if (!usage) {
    return null;
  }
  return {
    inputTokens: usage.total_input_tokens ?? 0,
    outputTokens: usage.total_output_tokens ?? 0,
    totalTokens: usage.total_tokens ?? 0,
  };
}

export interface AuxCostEntry {
  tokens: number;
  cost: number | null;
  /** Spend at live promo rates; null when this sink is undiscounted. */
  promoCost: number | null;
}

export interface SpendBudgetLimit {
  /** "daily" | "weekly" | "monthly". */
  period: string;
  limit: number;
  spent: number;
  remaining: number;
  /** spent / limit, so the UI can colour by proximity. */
  fraction: number;
}

export interface SpendBudgetSummary {
  currency: string | null;
  limits: SpendBudgetLimit[];
  /**
   * The window with the least headroom. A budget can have three windows; the
   * one about to bite is the only one worth a line in the header.
   */
  tightest: SpendBudgetLimit | null;
  /** A cap is spent — new runs on a priced model are refused (HTTP 402) until the window rolls. */
  exceeded: boolean;
  /** Fraction at which the agent starts getting in-context warnings. */
  warnThreshold: number;
}

/**
 * Remaining spend budget, or null when the cap is off or unenforceable.
 *
 * A spend cap is denominated in the pricing currency, so it can only be active
 * when pricing is configured — which is why this rides inside the cost summary
 * rather than needing its own prop through every chat page.
 */
export function threadTokenUsageToSpendBudget(
  usage: ThreadTokenUsageResponse | null | undefined,
): SpendBudgetSummary | null {
  const budget = usage?.spend_budget;
  if (!budget) {
    return null;
  }
  const limits: SpendBudgetLimit[] = (budget.limits ?? [])
    .filter(
      (entry) => entry && typeof entry.limit === "number" && entry.limit > 0,
    )
    .map((entry) => ({
      period: entry.period,
      limit: entry.limit,
      spent: entry.spent ?? 0,
      remaining:
        entry.remaining ?? Math.max(entry.limit - (entry.spent ?? 0), 0),
      fraction: entry.fraction ?? (entry.spent ?? 0) / entry.limit,
    }));
  if (limits.length === 0) {
    return null;
  }
  const tightest = limits.reduce((least, entry) =>
    entry.remaining < least.remaining ? entry : least,
  );
  return {
    currency: budget.currency ?? null,
    limits,
    tightest,
    exceeded: budget.exceeded === true,
    warnThreshold: budget.warn_threshold ?? 0.8,
  };
}

export interface ThreadCostStep {
  /** 1-based step number — the nth user message in the thread. */
  index: number;
  runId: string;
  /** When the step ran, for the point's tooltip. Null on older rows. */
  createdAt: string | null;
  tokens: number;
  /** What this step cost on its own, at standard rates. Null when unpriced. */
  cost: number | null;
  /** This step alone at live promo rates; null when nothing in it is discounted. */
  promoCost: number | null;
  /** Standard-rate spend for step 1 through this one, inclusive. */
  cumulativeCost: number;
  /** The same running total at live promo rates. */
  cumulativePromoCost: number;
}

export interface ThreadCostSummary {
  /** Estimated spend across the thread's runs, or null when unpriced. */
  totalCost: number | null;
  /**
   * The same total billed at the live promotional/introductory rates — what the
   * thread costs *now*. Null when no model in it is currently discounted, which
   * is the signal to show one price instead of the same number twice.
   */
  promoTotalCost: number | null;
  /** ISO currency code from config pricing, or null when unpriced. */
  currency: string | null;
  /** Separate memory / suggestions counters, present only when non-zero. */
  aux: Record<string, AuxCostEntry>;
  /**
   * Models that ran in this thread with no `pricing:` block configured. When
   * `totalCost` is null this is the reason it is null; when `totalCost` is set
   * the figure covers only the priced models and understates the real spend.
   */
  unpricedModels: string[];
  /**
   * Per-step cost, oldest first, with the running total carried alongside so a
   * chart can switch between "what each turn cost" and "what it had cost by
   * then" without recomputing. Empty when the thread has no priced steps.
   */
  steps: ThreadCostStep[];
  /**
   * Spend on turns the conversation no longer shows — what an edited message
   * replaced, an answer a regeneration superseded, a failed edit attempt.
   *
   * It is part of `totalCost`, because the money left the account and a total
   * that shrank when you edited a message would be a lie about the bill. It is
   * kept out of `steps` because those runs are not turns of the conversation on
   * screen: charting them would show more steps than the thread has turns and
   * make "step 3" something other than the third thing the user asked. So
   * `sum(steps) + supersededCost + batchItemsCost === totalCost`, and the
   * header says so.
   *
   * Null when nothing has been replaced, which is the signal to drop the row
   * rather than print "$0.00 replaced" on every unedited conversation.
   */
  supersededCost: number | null;
  /** The replaced spend at live promo rates; null when none of it is discounted. */
  supersededPromoCost: number | null;
  supersededTokens: number;
  supersededRuns: number;
  /**
   * Spend by subagent batch items this conversation submitted. They run outside
   * any run, so like replaced turns they are inside `totalCost` and outside
   * `steps`. Null when there are none or none of their models has a price.
   */
  batchItemsCost: number | null;
  /** The batch spend at live promo rates; null when none of it is discounted. */
  batchItemsPromoCost: number | null;
  /** How many batch items the token totals include, priced or not. */
  batchItems: number;
  /** Remaining currency spend cap, when one is configured and enforceable. */
  spendBudget: SpendBudgetSummary | null;
  /**
   * Spend by agents that workflows launched from this conversation ran on their
   * own threads (Double Plus Ultracode, FORK.md §44). Outside `totalCost`: none
   * of it is a turn of this conversation. Null when there are none or none of
   * it is priced, so the header drops the row.
   */
  delegated: {
    cost: number;
    promoCost: number | null;
    threads: number;
    runs: number;
  } | null;
}

/**
 * Turn the endpoint's per-run costs into chart-ready steps.
 *
 * Two decisions worth stating, because both are visible in the chart:
 *
 * - A step with no price keeps `cost: null` rather than `0`. Zero would draw a
 *   real point on the floor and read as "this turn was free"; null lets the
 *   chart leave a gap for a turn nothing could price (a local Ollama run).
 * - The **cumulative** series treats an unpriced step as contributing nothing,
 *   so the running total stays flat across it instead of breaking. That matches
 *   the thread total, which also skips unpriced models — the last cumulative
 *   value therefore equals the headline figure.
 */
export function threadStepsToCostSteps(
  steps: ThreadTokenUsageStepResponse[] | null | undefined,
): ThreadCostStep[] {
  let runningCost = 0;
  let runningPromo = 0;
  return (steps ?? []).map((step) => {
    const cost = step.cost ?? null;
    const rawPromo = step.promo_cost ?? null;
    // Same rule as the headline pair: an equal promo is not a discount.
    const promoCost = rawPromo != null && rawPromo !== cost ? rawPromo : null;
    runningCost += cost ?? 0;
    // An undiscounted step contributes its ordinary cost to the promo running
    // total too, so the two series stay directly comparable.
    runningPromo += promoCost ?? cost ?? 0;
    return {
      index: step.index,
      runId: step.run_id ?? "",
      createdAt: step.created_at ?? null,
      tokens: step.tokens ?? 0,
      cost,
      promoCost,
      cumulativeCost: runningCost,
      cumulativePromoCost: runningPromo,
    };
  });
}

/**
 * Extract the real-cost overview from a thread token-usage response.
 *
 * Returns null when the backend reported no currency — i.e. no
 * `models[*].pricing` is configured — so the sidebar can hide the cost line
 * entirely rather than showing a misleading "$0".
 */
export function threadTokenUsageToCostSummary(
  usage: ThreadTokenUsageResponse | null | undefined,
): ThreadCostSummary | null {
  if (!usage?.currency) {
    return null;
  }
  const aux: Record<string, AuxCostEntry> = {};
  for (const [category, entry] of Object.entries(usage.aux ?? {})) {
    if (!entry || entry.tokens <= 0) {
      continue;
    }
    const cost = entry.cost ?? null;
    const promoCost = entry.promo_cost ?? null;
    aux[category] = {
      tokens: entry.tokens,
      cost,
      // Same rule as the headline: an equal pair is not a discount.
      promoCost: promoCost != null && promoCost !== cost ? promoCost : null,
    };
  }
  const totalCost = usage.total_cost ?? null;
  const promoTotalCost = usage.promo_total_cost ?? null;
  const supersededCost = usage.superseded_cost ?? null;
  const supersededPromoCost = usage.superseded_promo_cost ?? null;
  const batchItemsCost = usage.batch_items_cost ?? null;
  const batchItemsPromoCost = usage.batch_items_promo_cost ?? null;
  return {
    totalCost,
    // A promo total that matches the standard one carries no information, so
    // treat it as "no discount" and let the UI render a single figure.
    promoTotalCost:
      promoTotalCost != null && promoTotalCost !== totalCost
        ? promoTotalCost
        : null,
    currency: usage.currency,
    aux,
    unpricedModels: (usage.unpriced_models ?? []).filter(
      (name): name is string => typeof name === "string" && name.length > 0,
    ),
    steps: threadStepsToCostSteps(usage.steps),
    supersededCost,
    // Same rule as the headline pair: an equal promo is not a discount.
    supersededPromoCost:
      supersededPromoCost != null && supersededPromoCost !== supersededCost
        ? supersededPromoCost
        : null,
    supersededTokens: usage.superseded_tokens ?? 0,
    supersededRuns: usage.superseded_runs ?? 0,
    batchItemsCost,
    batchItemsPromoCost:
      batchItemsPromoCost != null && batchItemsPromoCost !== batchItemsCost
        ? batchItemsPromoCost
        : null,
    batchItems: usage.total_batch_items ?? 0,
    spendBudget: threadTokenUsageToSpendBudget(usage),
    delegated:
      usage.delegated?.cost != null
        ? {
            cost: usage.delegated.cost,
            // Same rule as the headline pair: an equal promo is not a discount.
            promoCost:
              usage.delegated.promo_cost != null &&
              usage.delegated.promo_cost !== usage.delegated.cost
                ? usage.delegated.promo_cost
                : null,
            threads: usage.delegated.threads,
            runs: usage.delegated.runs,
          }
        : null,
  };
}

/**
 * Format a spend amount in its currency. Small amounts keep more precision so a
 * fraction-of-a-cent conversation cost is not rounded away to "$0.00".
 */
export function formatCost(
  amount: number,
  currency: string,
  { whole = false }: { whole?: boolean } = {},
): string {
  const abs = Math.abs(amount);
  // 0 -> 2 digits; sub-cent -> up to 4; sub-milli-cent -> up to 6.
  const maximumFractionDigits = whole
    ? 0
    : abs === 0
      ? 2
      : abs < 0.01
        ? abs < 0.0001
          ? 6
          : 4
        : 2;
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits,
      minimumFractionDigits: whole ? 0 : 2,
    }).format(amount);
  } catch {
    // Unknown/invalid currency code: fall back to a plain "<CODE> <amount>".
    return `${currency} ${amount.toFixed(maximumFractionDigits)}`;
  }
}

/** What the context guard recorded for the last model call. */
export interface ContextRequest {
  totalTokens: number;
  limitTokens: number;
  maskedResults: number;
  elidedResults: number;
  droppedMessages: number;
  firstKeptMessageId: string | null;
  model: string | null;
}

export interface ContextUsage {
  /** Estimated tokens of the stored messages alone. */
  tokenCount: number;
  /** Room for one request on the model of the thread's last run. */
  limitTokens: number | null;
  /** Total of the composition captured with the last answer, if there is one. */
  composedTokens: number | null;
  /** Null until the thread has an answer with the guard's figures. */
  request: ContextRequest | null;
  /** Where the chat was summarized, oldest first. */
  compactions: ContextCompaction[];
}

export function selectContextUsage(
  usage: ThreadTokenUsageResponse | null | undefined,
): ContextUsage | null {
  if (!usage?.context_usage) {
    return null;
  }
  const { token_count, limit_tokens, request, breakdown, compactions } =
    usage.context_usage;
  return {
    tokenCount: token_count ?? 0,
    limitTokens: limit_tokens ?? null,
    composedTokens: breakdown?.total_tokens ?? null,
    request: request
      ? {
          totalTokens: request.total_tokens,
          limitTokens: request.limit_tokens,
          maskedResults: request.masked_results ?? 0,
          elidedResults: request.elided_results ?? 0,
          droppedMessages: request.dropped_messages ?? 0,
          firstKeptMessageId: request.first_kept_message_id ?? null,
          model: request.model ?? null,
        }
      : null,
    compactions: compactions ?? [],
  };
}

/** How full one request is, the one figure every context display shows. */
export interface ContextFill {
  usedTokens: number;
  /** Null when the model's window is unknown. */
  limitTokens: number | null;
  percentage: number | null;
  /** Counted from the stored messages alone, without the prompt and tools. */
  estimated: boolean;
}

/**
 * The fill of the last request: what the guard sent, else the composition the
 * backend captured, else the stored messages. Null when there is nothing yet.
 *
 * *model* is the one picked in the composer, which may not be the one that
 * answered last. The guard's own limit wins for the model it was recorded for,
 * because a client can know more about its window than the config does.
 */
export function contextFill(
  usage: ContextUsage | null,
  model?: Pick<Model, "model" | "prompt_limit">,
): ContextFill | null {
  const recorded = usage?.request?.totalTokens ?? usage?.composedTokens;
  const usedTokens = recorded ?? usage?.tokenCount ?? 0;
  if (recorded == null && usedTokens === 0) {
    return null;
  }
  const limitTokens = contextLimit(usage, model);
  return {
    usedTokens,
    limitTokens,
    percentage:
      limitTokens != null ? contextUsageShare(usedTokens, limitTokens) : null,
    estimated: recorded == null,
  };
}

/** Room for one request on *model*, or on the thread's own model without one. */
export function contextLimit(
  usage: ContextUsage | null,
  model?: Pick<Model, "model" | "prompt_limit">,
): number | null {
  const request = usage?.request;
  const limit =
    request && (!model || model.model === request.model)
      ? request.limitTokens
      : model
        ? model.prompt_limit
        : usage?.limitTokens;
  return limit != null && limit > 0 ? limit : null;
}

/**
 * Composition of the last model request, as captured by the backend.
 *
 * Counts are approximate tokens. They include what the context guard then left
 * out, so they can add up to more than `ContextRequest.totalTokens`.
 */
export interface ContextUsageBreakdown {
  totalTokens: number;
  systemPromptTokens: number;
  builtinToolsTokens: number;
  mcpToolsTokens: number;
  skillBodyTokens: number;
  memoryTokens: number;
  taskStateTokens: number;
  otherInjectionTokens: number;
  conversationTokens: number;
  toolResultTokens: number;
  modelName: string | null;
  capturedAt: string | null;
}

export function selectContextUsageBreakdown(
  usage: ThreadTokenUsageResponse | null | undefined,
): ContextUsageBreakdown | null {
  const breakdown = usage?.context_usage?.breakdown;
  if (!breakdown) {
    return null;
  }
  return {
    totalTokens: breakdown.total_tokens ?? 0,
    systemPromptTokens: breakdown.system_prompt_tokens ?? 0,
    builtinToolsTokens: breakdown.builtin_tools_tokens ?? 0,
    mcpToolsTokens: breakdown.mcp_tools_tokens ?? 0,
    skillBodyTokens: breakdown.skill_body_tokens ?? 0,
    memoryTokens: breakdown.memory_tokens ?? 0,
    taskStateTokens: breakdown.task_state_tokens ?? 0,
    otherInjectionTokens: breakdown.other_injection_tokens ?? 0,
    conversationTokens: breakdown.conversation_tokens ?? 0,
    toolResultTokens: breakdown.tool_result_tokens ?? 0,
    modelName: breakdown.model_name ?? null,
    capturedAt: breakdown.captured_at ?? null,
  };
}

export type ContextUsageCategoryKey =
  | "systemPrompt"
  | "tools"
  | "skills"
  | "memoryContext"
  | "conversation";

export type ContextUsageSubcategoryKey =
  | "builtinTools"
  | "mcpTools"
  | "memory"
  | "taskState"
  | "otherInjection"
  | "conversationMessages"
  | "toolResults";

export interface ContextUsageSubcategory {
  key: ContextUsageSubcategoryKey;
  tokens: number;
}

export interface ContextUsageCategory {
  key: ContextUsageCategoryKey;
  tokens: number;
  subcategories: ContextUsageSubcategory[];
}

/**
 * Group the flat backend counts into the five top-level segments the popover
 * shows. The five groups are exhaustive: their token sum equals the snapshot
 * total, which is what the bar and the percentages rely on.
 */
export function contextUsageCategories(
  breakdown: ContextUsageBreakdown,
): ContextUsageCategory[] {
  return [
    {
      key: "systemPrompt",
      tokens: breakdown.systemPromptTokens,
      subcategories: [],
    },
    {
      key: "tools",
      tokens: breakdown.builtinToolsTokens + breakdown.mcpToolsTokens,
      subcategories: [
        { key: "builtinTools", tokens: breakdown.builtinToolsTokens },
        { key: "mcpTools", tokens: breakdown.mcpToolsTokens },
      ],
    },
    {
      key: "skills",
      tokens: breakdown.skillBodyTokens,
      subcategories: [],
    },
    {
      key: "memoryContext",
      tokens:
        breakdown.memoryTokens +
        breakdown.taskStateTokens +
        breakdown.otherInjectionTokens,
      subcategories: [
        { key: "memory", tokens: breakdown.memoryTokens },
        { key: "taskState", tokens: breakdown.taskStateTokens },
        { key: "otherInjection", tokens: breakdown.otherInjectionTokens },
      ],
    },
    {
      key: "conversation",
      tokens: breakdown.conversationTokens + breakdown.toolResultTokens,
      subcategories: [
        {
          key: "conversationMessages",
          tokens: breakdown.conversationTokens,
        },
        { key: "toolResults", tokens: breakdown.toolResultTokens },
      ],
    },
  ];
}

export function contextUsageShare(
  tokens: number,
  denominator: number,
): number | null {
  if (!Number.isFinite(tokens) || !Number.isFinite(denominator)) {
    return null;
  }
  if (denominator <= 0) {
    return null;
  }
  // Round away binary-float noise (550 / 1000 * 100 is 55.00000000000001),
  // which would otherwise render as "55.0%" instead of "55%".
  return Math.round((tokens / denominator) * 100 * 10_000) / 10_000;
}
