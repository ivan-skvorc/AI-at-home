import type { Translations } from "@/core/i18n/locales/types";
import { formatTokenCount, type TokenUsage } from "@/core/messages/usage";
import type { Model } from "@/core/models/types";

import type { SubtaskModelChoice } from "./types";

/** Resolve the card label when a provider omits the task tool's optional description. */
export function resolveSubtaskDescription(
  description: unknown,
  prompt: unknown,
  fallback: string,
): string {
  if (typeof description === "string" && description.trim()) {
    return description.trim();
  }
  if (typeof prompt === "string" && prompt.trim()) {
    return prompt.trim();
  }
  return fallback;
}

/** Return the user-facing label for a configured subagent model. */
export function resolveSubtaskModelLabel(
  modelName: string | undefined,
  models: Model[],
): string | undefined {
  if (!modelName) {
    return undefined;
  }
  return (
    models.find((model) => model.name === modelName)?.display_name ?? modelName
  );
}

/** What chose the model, in a word or two behind its name on the card. */
export function resolveSubtaskModelSource(
  choice: SubtaskModelChoice | undefined,
  kind: string,
  copy: Translations["subagentModels"]["source"],
  models: Model[],
): string | undefined {
  const otherModel = resolveSubtaskModelLabel(choice?.otherModel, models) ?? "";
  switch (choice?.source) {
    case "call":
      return copy.call;
    case "thread_kind":
    case "thread":
      // Not "this chat": "ask <model> to ..." names a model for one message and
      // arrives as the chat's choice for all kinds.
      return copy.chosen;
    case "kind":
      return copy.kind(kind);
    case "lead":
      return copy.missing;
    case "escalation":
      return copy.after(otherModel);
    case "escalation_failed":
      return copy.unfinished(otherModel);
    default:
      // A Gateway that only knew routing sent no source.
      if (!choice) return undefined;
      return choice.rule ? copy.rule(choice.rule) : copy.routed;
  }
}

export function formatSubtaskTokenUsage(
  usage: TokenUsage | undefined,
): string | undefined {
  return usage ? formatTokenCount(usage.totalTokens) : undefined;
}
