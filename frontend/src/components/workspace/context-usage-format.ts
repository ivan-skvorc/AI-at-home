import type { Translations } from "@/core/i18n";
import type { ContextFill, ContextRequest } from "@/core/threads/token-usage";

/**
 * Format a context-usage percentage for display.
 *
 * Returns `null` when the percentage is unknown so callers can choose to
 * hide the indicator entirely rather than render a placeholder.
 *
 * Whole-number percentages are rendered without a decimal point; otherwise
 * a single decimal place is shown to stay readable at high resolution
 * (e.g. ``35.4%``). A non-zero value below one tenth renders as ``<0.1`` so a
 * small but real share never looks like zero.
 */
export function formatContextUsagePercentage(
  percentage: number | null | undefined,
): string | null {
  if (typeof percentage !== "number" || !Number.isFinite(percentage)) {
    return null;
  }
  const clamped = Math.max(0, percentage);
  if (clamped > 0 && clamped < 0.1) {
    return "<0.1";
  }
  return Number.isInteger(clamped) ? `${clamped}` : clamped.toFixed(1);
}

/**
 * Format a token count shown in the context-usage ring and popover.
 *
 * Every count of a thousand tokens or more uses the K suffix so the breakdown
 * rows share one unit with the window figures; smaller counts stay exact, which
 * keeps values like a handful of injected tokens readable.
 */
export function formatContextUsageTokens(tokens: number): string {
  const clamped = Number.isFinite(tokens) ? Math.max(0, tokens) : 0;
  return clamped < 1000
    ? clamped.toLocaleString()
    : `${(clamped / 1000).toFixed(1)}K`;
}

/**
 * What a context figure means and what the last request went without, one
 * sentence each, for every place the figure is shown.
 */
export function contextUsageNotes(
  fill: ContextFill,
  request: ContextRequest | null,
  t: Pick<Translations, "contextUsage">,
): string[] {
  const notes: string[] = [];
  if (fill.limitTokens != null) {
    notes.push(
      t.contextUsage.roomNote(formatContextUsageTokens(fill.limitTokens)),
    );
  }
  if (fill.estimated) notes.push(t.contextUsage.estimateNote);
  if (request?.maskedResults) {
    notes.push(t.contextUsage.maskedNote(request.maskedResults));
  }
  if (request?.elidedResults) {
    notes.push(t.contextUsage.elidedNote(request.elidedResults));
  }
  if (request?.droppedMessages) {
    notes.push(t.contextUsage.droppedNote(request.droppedMessages));
  }
  return notes;
}
