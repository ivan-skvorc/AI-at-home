import type { Model } from "./types";

/**
 * Model-picker sort/group helpers (fork feature).
 *
 * **Price** is a structured field on `/api/models` (`Model.price`), resolved
 * server-side with any discount already expiry-filtered — so the picker shows
 * the same figure the cost overview bills against, and cannot advertise a
 * promotion that has ended. `resolveModelPrice` reads it for sorting and
 * `modelNameSegments` renders it beside the name.
 *
 * **Provider** is still parsed from the `display_name` suffix (`(Anthropic)`,
 * `(OpenRouter)`, `(Ollama)`), which is the only place it exists.
 *
 * `parseModelPrice` / `splitModelNamePriceSegments` remain as the **legacy**
 * price path: a `config.yaml` written before prices moved into their own field
 * still carries `"Claude Opus 4.8 ($5/25) (Anthropic)"`, and `config_upgrade.py`
 * cannot rewrite a list entry, so those installs depend on parsing the name.
 * Every parser here is deliberately defensive: an unrecognized name yields a
 * null price (sorted last) and the `Other` provider bucket rather than throwing.
 */

export type ModelSortKey = "default" | "name" | "price";
export type ModelSortDirection = "asc" | "desc";

/** Provider group derived from the `display_name` suffix. */
export type ModelProvider = "Anthropic" | "OpenRouter" | "Ollama" | "Other";

/** Stable render/heading order for provider groups. */
export const MODEL_PROVIDER_ORDER: readonly ModelProvider[] = [
  "Anthropic",
  "OpenRouter",
  "Ollama",
  "Other",
] as const;

/** Persisted per-browser model-picker preference. */
export interface ModelPickerPrefs {
  sortKey: ModelSortKey;
  sortDir: ModelSortDirection;
  groupByProvider: boolean;
}

export const DEFAULT_MODEL_PICKER_PREFS: ModelPickerPrefs = {
  // "default" keeps the config order, so out of the box nothing changes and the
  // user opts in to name/price sorting.
  sortKey: "default",
  sortDir: "asc",
  groupByProvider: false,
};

export interface ParsedModelPrice {
  /** Current input price per 1M tokens (promo-aware — see below). */
  input: number;
  /** Current output price per 1M tokens (promo-aware). */
  output: number;
  /**
   * True when the name carries a `$list → $promo*` discount pair, i.e. the
   * `input`/`output` above are the discounted "you pay now" figures.
   */
  discounted: boolean;
  /** The fork's bundled names are USD (`$`); kept explicit for callers. */
  currency: string;
}

// A `$<in>/<out>` pair, e.g. `$5/25`, `$1.15/3.6`, `$0.28/0.87`. The leading
// `$` anchor is what keeps bare version numbers in the name (`4.8`, `3.6`,
// `GLM-5.2`) from being misread as a price.
const PRICE_PAIR = /\$\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/g;

// `price` is optional on `Model`, so including it here keeps every existing
// caller (which passes a full model) working while letting the sort read the
// server-resolved figure when it is present.
type NamedModel = Pick<Model, "display_name" | "name" | "price">;

/**
 * Extract the *current* price from a `display_name`.
 *
 * A discounted entry shows two pairs — the list price then the starred promo
 * (`($3/15 → $2/10*)`). The current price is the one you actually pay, i.e. the
 * **last** pair; the list price is the first. A single pair is both. Returns
 * `null` when the name carries no price (local Ollama, hand-added models).
 */
export function parseModelPrice(
  displayName: string | null | undefined,
): ParsedModelPrice | null {
  if (!displayName) {
    return null;
  }
  const matches = [...displayName.matchAll(PRICE_PAIR)];
  if (matches.length === 0) {
    return null;
  }
  const current = matches[matches.length - 1]!;
  const input = Number(current[1]);
  const output = Number(current[2]);
  if (!Number.isFinite(input) || !Number.isFinite(output)) {
    return null;
  }
  return {
    input,
    output,
    discounted: matches.length > 1,
    currency: "USD",
  };
}

/**
 * A piece of a `display_name` split out for colouring.
 *
 * `price` is an undiscounted model's only pair; a discounted name yields
 * `listPrice` (the standard rate you'd pay once the promo ends) and
 * `promoPrice` (what you pay now), so the picker can render them red and green
 * respectively instead of leaving two bare numbers for the eye to disambiguate.
 */
export type ModelNameSegmentKind =
  | "text"
  | "price"
  | "listPrice"
  | "promoPrice";

export interface ModelNameSegment {
  text: string;
  kind: ModelNameSegmentKind;
}

// Same anchored `$` pair as PRICE_PAIR, but non-global so `lastIndex` is not
// shared across calls, and capturing the surrounding punctuation is left to the
// caller by using match indices.
const PRICE_PAIR_ONCE = /\$\s*\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?/g;

// A whole parenthesised price group, including a starred promo pair, as legacy
// `display_name`s embed it. Used to strip the stale copy when the model also
// carries a structured price.
const PRICE_PAIR_IN_NAME =
  /\s*\(\$\d+(?:\.\d+)?\/\d+(?:\.\d+)?(?:\s*→\s*\$\d+(?:\.\d+)?\/\d+(?:\.\d+)?\*)?\)/g;

/**
 * Split a `display_name` into text and price runs for colour rendering.
 *
 * Purely presentational and deliberately total: a name with no recognizable
 * price comes back as one `text` segment, so an unparseable or hand-added model
 * still renders its full name verbatim. Only the first two pairs are classified
 * (list then promo, matching the `($list → $promo*)` convention); anything
 * further is left as text rather than guessed at.
 */
export function splitModelNamePriceSegments(
  displayName: string | null | undefined,
): ModelNameSegment[] {
  const name = displayName ?? "";
  if (!name) {
    return [];
  }
  const matches = [...name.matchAll(PRICE_PAIR_ONCE)].slice(0, 2);
  if (matches.length === 0) {
    return [{ text: name, kind: "text" }];
  }
  const discounted = matches.length > 1;
  const segments: ModelNameSegment[] = [];
  let cursor = 0;
  matches.forEach((match, index) => {
    const start = match.index ?? 0;
    if (start > cursor) {
      segments.push({ text: name.slice(cursor, start), kind: "text" });
    }
    segments.push({
      text: match[0],
      kind: !discounted ? "price" : index === 0 ? "listPrice" : "promoPrice",
    });
    cursor = start + match[0].length;
  });
  if (cursor < name.length) {
    segments.push({ text: name.slice(cursor), kind: "text" });
  }
  return segments;
}

// A trailing ` (...)` group carrying no `$` — a provider suffix (`(OpenRouter)`,
// `(Anthropic)`, `(xAI)`, ...) or the `(p)` privacy marker. Matched from the end
// and repeatedly, so a name can carry several. Excluding `$` from the class is
// what makes the price group a hard stop, without hardcoding a provider list
// (the "home" blocks add a new suffix per lab).
const TRAILING_NON_PRICE_GROUP = /\s*\([^()$]*\)\s*$/;
const PRIVACY_MARKER = /\(p\)\s*$/;

/**
 * A `display_name` shortened for a width-constrained trigger button.
 *
 * The composer's model button is capped at ~160-224px, and the price sits in the
 * *middle* of a bundled name (`GLM-5.2 ($1.15/3.6 → $0.28/0.87*) (OpenRouter) (p)`),
 * so plain truncation eats the promo half — the number the user most wants to
 * see. Dropping the provider suffix buys that space back: the provider is still
 * visible in the open list and as a group heading. The `(p)` privacy marker is
 * deliberately kept — "don't put sensitive data through this one" is worth more
 * at a glance than the provider's name, and today it is the *first* thing
 * truncation removes.
 */
export function compactModelDisplayName(
  displayName: string | null | undefined,
): string {
  const name = (displayName ?? "").trim();
  if (!name) {
    return "";
  }
  const isPrivate = PRIVACY_MARKER.test(name);
  let compact = name;
  while (TRAILING_NON_PRICE_GROUP.test(compact)) {
    const stripped = compact.replace(TRAILING_NON_PRICE_GROUP, "").trim();
    // A name that is *only* a parenthesised group (no model name left) is not
    // worth compacting — return it whole rather than an empty button.
    if (!stripped) {
      return name;
    }
    compact = stripped;
  }
  return isPrivate ? `${compact} (p)` : compact;
}

/** Derive the provider group from the `display_name` suffix. */
export function parseModelProvider(
  displayName: string | null | undefined,
): ModelProvider {
  const name = displayName ?? "";
  if (/\(openrouter\)/i.test(name)) {
    return "OpenRouter";
  }
  if (/\(anthropic\)/i.test(name)) {
    return "Anthropic";
  }
  if (/\(ollama\)/i.test(name)) {
    return "Ollama";
  }
  return "Other";
}

/**
 * The scalar used when sorting by price: the current (promo-aware) **output**
 * price, the dominant cost driver. `null` for unpriced models, which are always
 * ordered last regardless of direction.
 */
/**
 * The effective price for a model, preferring the server-resolved `price` field.
 *
 * The display name is a *label*; `price` is data. Preferring it means the picker
 * agrees with what the cost overview bills, prices a hand-added model whose name
 * carries no `($in/out)` pair, and — the reason this matters most — stops
 * showing a discount the moment its `until` passes, because the server already
 * dropped it. Parsing the name remains the fallback for a model with no
 * configured price, so nothing that worked before stops working.
 */
export function resolveModelPrice(
  model: Pick<Model, "display_name" | "price">,
): ParsedModelPrice | null {
  const api = model.price;
  if (api && Number.isFinite(api.input) && Number.isFinite(api.output)) {
    const discounted =
      api.discount_input != null && api.discount_output != null;
    return {
      input: discounted ? api.discount_input! : api.input,
      output: discounted ? api.discount_output! : api.output,
      discounted,
      currency: api.currency || "USD",
    };
  }
  return parseModelPrice(model.display_name);
}

/** Trim trailing zeros so 3.0 renders as `$3` and 1.15 stays `$1.15`. */
function formatRate(value: number): string {
  return String(Number(value.toFixed(4)));
}

/**
 * Segments for a model's name plus its price, for colour rendering.
 *
 * Prices are no longer embedded in `display_name` — a name is a label and a
 * price is data, and keeping the number in both places meant the figure a user
 * read and the figure they were billed against were two copies that could
 * drift, with a discount that could only "end" by someone editing a string.
 * The rendered result is deliberately identical to what the old embedded pair
 * produced: `($in/out)` in green, or a live discount as the list price in red
 * followed by the promo in green.
 *
 * The `display_name` parser stays as the fallback for configs written before
 * this change, whose names still carry the pair; when a model has both, the
 * embedded copy is stripped so the price is not rendered twice.
 */
export function modelNameSegments(
  model: Pick<Model, "display_name" | "price">,
  displayNameOverride?: string | null,
): ModelNameSegment[] {
  const name = displayNameOverride ?? model.display_name;
  const price = structuredPriceSegments(model.price);
  if (price.length === 0) {
    return splitModelNamePriceSegments(name);
  }
  const bare = (name ?? "").replace(PRICE_PAIR_IN_NAME, "").trimEnd();
  return [{ text: `${bare} `, kind: "text" }, ...price];
}

/**
 * The parenthesised price runs for a model's structured `price:` field, or `[]`
 * when it has none.
 *
 * Shared by `modelNameSegments` (which appends them to the name) and
 * `modelRowParts` (which pins them to the right edge of a row), so the two
 * renderings cannot disagree about what a discount looks like — one green pair,
 * or a red list price followed by the green promo.
 */
function structuredPriceSegments(price: Model["price"]): ModelNameSegment[] {
  if (
    !price ||
    !Number.isFinite(price.input) ||
    !Number.isFinite(price.output)
  ) {
    return [];
  }
  const list = `($${formatRate(price.input)}/${formatRate(price.output)}`;
  if (price.discount_input == null || price.discount_output == null) {
    return [{ text: `${list})`, kind: "price" }];
  }
  return [
    { text: list, kind: "listPrice" },
    {
      text: ` → $${formatRate(price.discount_input)}/${formatRate(price.discount_output)}*)`,
      kind: "promoPrice",
    },
  ];
}

/**
 * The same runs, recovered from a legacy `display_name` that embeds the pair.
 *
 * Only called once the whole `($…)` group has been located in the name, so the
 * text handed to the row is the name with exactly that group removed — a price
 * can never end up rendered twice, or half-stripped into a dangling bracket.
 */
function legacyPriceSegments(name: string): ModelNameSegment[] {
  const matches = [...name.matchAll(PRICE_PAIR_ONCE)].slice(0, 2);
  if (matches.length === 0) {
    return [];
  }
  if (matches.length === 1) {
    return [{ text: `(${matches[0]![0]})`, kind: "price" }];
  }
  return [
    { text: `(${matches[0]![0]}`, kind: "listPrice" },
    { text: ` → ${matches[1]![0]}*)`, kind: "promoPrice" },
  ];
}

/** A whole trailing `(...)` group with its contents captured. */
const TRAILING_GROUP_CAPTURE = /\s*\(([^()$]*)\)\s*$/;

/**
 * The literal provider suffix on a `display_name` — `Anthropic`, `OpenRouter`,
 * `Ollama`, and each lab's own home suffix (`xAI`, `DeepSeek`, `Z.ai`, …).
 *
 * Distinct from `parseModelProvider`, which buckets a model into one of four
 * *groups* for sorting and headings. This is what the row **shows**, so it must
 * name the actual provider rather than collapsing nine first-party labs into
 * "Other". Walks trailing groups from the right so the `(p)` privacy marker,
 * which rides after the provider, is skipped rather than reported as one; a
 * price group stops the walk (the `$` is excluded from the character class),
 * and a name that is nothing but a bracketed group has no provider at all.
 */
export function parseModelProviderLabel(
  displayName: string | null | undefined,
): string | null {
  let rest = (displayName ?? "").trim();
  for (;;) {
    const match = TRAILING_GROUP_CAPTURE.exec(rest);
    if (!match) {
      return null;
    }
    const label = (match[1] ?? "").trim();
    rest = rest.slice(0, match.index).trim();
    if (!rest) {
      return null;
    }
    if (label && label.toLowerCase() !== "p") {
      return label;
    }
  }
}

/**
 * A model's weight size, for display. Binary units on purpose: the number is
 * only interesting next to a VRAM budget, and `ollama.vram_gb` is read as GiB
 * (FORK.md §1), so quoting the weights in GB would put the two figures ~7%
 * apart in the one comparison the number exists to support.
 */
export function formatModelSize(
  bytes: number | null | undefined,
): string | null {
  if (bytes == null || !Number.isFinite(bytes) || bytes <= 0) {
    return null;
  }
  const gib = bytes / 1024 ** 3;
  if (gib < 1) {
    return `${Math.max(1, Math.round(bytes / 1024 ** 2))} MiB`;
  }
  return `${Number(gib.toFixed(1))} GiB`;
}

/**
 * A context window, abbreviated for a row.
 *
 * Windows are quoted in both conventions — 32768 is universally "32K", 200000
 * is "200K" — so the divisor is whichever one lands on a whole number, rather
 * than rendering one of the two 5% off its own advertised size.
 */
export function formatContextWindow(
  tokens: number | null | undefined,
): string | null {
  if (tokens == null || !Number.isFinite(tokens) || tokens <= 0) {
    return null;
  }
  if (tokens < 1000) {
    return String(Math.round(tokens));
  }
  const binary = tokens / 1024;
  const inK =
    Math.abs(binary - Math.round(binary)) < 0.02
      ? Math.round(binary)
      : Math.round(tokens / 1000);
  return inK >= 1000 ? `${Number((inK / 1000).toFixed(1))}M` : `${inK}K`;
}

/** A model's picker row, split into the parts the row lays out itself. */
export interface ModelRowParts {
  /** Rendered first, so the eye lands on the source before the name. */
  provider: string | null;
  /** The name with its provider suffix and price removed; `(p)` kept. */
  name: string;
  /** Price runs, pinned to the right edge of the row. `[]` when unpriced. */
  price: ModelNameSegment[];
  /** Weights on disk, e.g. `9.3 GiB`. Null for a hosted model. */
  size: string | null;
  /** Context window, e.g. `32K`. Null when the deployment configured none. */
  contextWindow: string | null;
  /** The model takes image input. False when the flag is false or absent. */
  vision: boolean;
  /** The Gateway says it knows no window. False when it does not say. */
  windowUnknown: boolean;
}

export type RowModel = Pick<
  Model,
  | "display_name"
  | "price"
  | "size_bytes"
  | "context_window"
  | "context_window_known"
  | "supports_vision"
>;

/**
 * Split a model into the pieces a picker row positions independently: provider
 * at the start of the line, name after it, price pinned to the far edge, and
 * the size/window pair on the second line.
 *
 * The old row rendered one string — `Claude Sonnet 5 (Anthropic) ($3/15)` — so
 * the price landed wherever the name happened to end and no two rows lined up.
 * Pinning it needs the price as its own node, which is the whole reason this
 * exists beside `modelNameSegments` (which is still what the width-capped
 * trigger uses, where one flowing string is the right answer).
 *
 * Total, like every other parser here: `name` is the display name minus exactly
 * the provider group and exactly the price group that was recognized, so an
 * unrecognized format is rendered verbatim rather than partially swallowed.
 */
export function modelRowParts(model: RowModel): ModelRowParts {
  const raw = model.display_name ?? "";
  // `compactModelDisplayName` already means "the name without its trailing
  // non-price groups, keeping `(p)`" — exactly the name with the provider
  // suffix lifted off.
  const withoutProvider = compactModelDisplayName(raw);
  const bare = withoutProvider.replace(PRICE_PAIR_IN_NAME, "").trim();
  const structured = structuredPriceSegments(model.price);
  const legacy =
    structured.length === 0 && bare !== withoutProvider.trim()
      ? legacyPriceSegments(withoutProvider)
      : [];
  return {
    provider: parseModelProviderLabel(raw),
    name: bare,
    price: structured.length > 0 ? structured : legacy,
    size: formatModelSize(model.size_bytes),
    contextWindow: formatContextWindow(model.context_window),
    vision: model.supports_vision === true,
    windowUnknown: model.context_window_known === false,
  };
}

export function modelPriceSortValue(model: NamedModel): number | null {
  const price = resolveModelPrice(model);
  return price ? price.output : null;
}

function compareByName(a: NamedModel, b: NamedModel): number {
  return (a.display_name ?? a.name).localeCompare(b.display_name ?? b.name);
}

export interface ModelSortOptions<T extends NamedModel = NamedModel> {
  /**
   * Models matching this predicate are forced below every non-matching model
   * (within the whole list, or within each provider group when grouping), then
   * ordered among themselves by the same key. Used to keep tool-incapable
   * models at the bottom of the subagent picker (FORK.md §3) regardless of the
   * chosen sort. Relies on a stable sort to preserve incoming order within a
   * partition under the `default` key (guaranteed on Node and modern browsers).
   */
  demoteLast?: (model: T) => boolean;
}

/**
 * Return a new array of `models` ordered by the given preference. `default`
 * keeps the incoming (config) order and ignores direction. When sorting by
 * price, unpriced models sink to the bottom in both directions.
 */
export function sortModels<T extends NamedModel>(
  models: readonly T[],
  prefs: Pick<ModelPickerPrefs, "sortKey" | "sortDir">,
  options: ModelSortOptions<T> = {},
): T[] {
  const list = [...models];
  const demote = options.demoteLast;
  if (prefs.sortKey === "default" && !demote) {
    return list;
  }
  const factor = prefs.sortDir === "asc" ? 1 : -1;
  list.sort((a, b) => {
    if (demote) {
      const da = demote(a) ? 1 : 0;
      const db = demote(b) ? 1 : 0;
      if (da !== db) {
        return da - db;
      }
    }
    if (prefs.sortKey === "default") {
      // Stable sort keeps the incoming order within each partition.
      return 0;
    }
    if (prefs.sortKey === "price") {
      const pa = modelPriceSortValue(a);
      const pb = modelPriceSortValue(b);
      if (pa === null && pb === null) {
        return compareByName(a, b);
      }
      // Unpriced always last, independent of sort direction.
      if (pa === null) {
        return 1;
      }
      if (pb === null) {
        return -1;
      }
      if (pa !== pb) {
        return (pa - pb) * factor;
      }
      return compareByName(a, b);
    }
    return compareByName(a, b) * factor;
  });
  return list;
}

export interface ModelGroup<T extends NamedModel> {
  provider: ModelProvider;
  models: T[];
}

/**
 * Bucket `models` by provider (in `MODEL_PROVIDER_ORDER`) and sort within each
 * bucket by the same preference. Empty buckets are omitted.
 */
export function groupModelsByProvider<T extends NamedModel>(
  models: readonly T[],
  prefs: Pick<ModelPickerPrefs, "sortKey" | "sortDir">,
  options: ModelSortOptions<T> = {},
): ModelGroup<T>[] {
  const buckets = new Map<ModelProvider, T[]>();
  for (const model of models) {
    const provider = parseModelProvider(model.display_name);
    const bucket = buckets.get(provider);
    if (bucket) {
      bucket.push(model);
    } else {
      buckets.set(provider, [model]);
    }
  }
  const groups: ModelGroup<T>[] = [];
  for (const provider of MODEL_PROVIDER_ORDER) {
    const bucket = buckets.get(provider);
    if (bucket && bucket.length > 0) {
      groups.push({ provider, models: sortModels(bucket, prefs, options) });
    }
  }
  return groups;
}
