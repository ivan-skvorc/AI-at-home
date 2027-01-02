/**
 * Fork: a local model waits while FrontalRobotomy trains on its graphics card
 * (the Gateway's `models/training_gate.py`). The wait can last for hours, so the
 * running line shows it until it ends, unlike a retry, which is only a toast.
 */
export type LocalModelWait = {
  /** What holds the card, in the trainer's own words: "training qwen3.5-4b". */
  holder: string;
  /** When it began, as the trainer wrote it: "21:14". */
  since: string | null;
};

/** The wait that a custom event reports, null when it ended, undefined for any other event. */
export function readLocalModelWait(
  event: unknown,
): LocalModelWait | null | undefined {
  if (typeof event !== "object" || event === null) return undefined;
  const { type, state, holder, since } = event as Record<string, unknown>;
  if (type !== "local_model_wait") return undefined;
  if (state !== "waiting" || typeof holder !== "string") return null;
  return { holder, since: typeof since === "string" ? since : null };
}
