import { Loader2Icon, MicIcon, SquareIcon, XIcon } from "lucide-react";

import { PromptInputButton } from "@/components/ai-elements/prompt-input";
import { useI18n } from "@/core/i18n/hooks";
import type { VoiceInputHandler } from "@/core/voice-input/use-tiered-voice-input";
import type { VoiceInputPhase } from "@/core/voice-input/use-voice-input";
import { cn } from "@/lib/utils";

import { Tooltip } from "./tooltip";

/** Fork: only the user's own server tier says "your server" (FORK.md §24). */
function useVoiceInputText(
  phase: VoiceInputPhase,
  handler: VoiceInputHandler | null,
) {
  const { t } = useI18n();
  if (phase === "starting") return t.inputBox.voiceInputStarting;
  if (phase === "stopping") {
    return handler === "server"
      ? t.inputBox.voiceInputTranscribing
      : t.inputBox.voiceInputFinishing;
  }
  return handler === "server"
    ? t.inputBox.voiceInputServerNotice
    : t.inputBox.voiceInputListening;
}

export function VoiceInputButton({
  disabled,
  phase,
  handler,
  supported,
  onToggle,
}: {
  disabled: boolean;
  phase: VoiceInputPhase;
  handler: VoiceInputHandler | null;
  supported: boolean;
  onToggle: () => void;
}) {
  const { t } = useI18n();
  const activeText = useVoiceInputText(phase, handler);
  const active = phase !== "idle";
  const label = active
    ? t.inputBox.voiceInputStopLabel
    : t.inputBox.voiceInputStartLabel;
  const tooltip = !supported
    ? t.inputBox.voiceInputUnsupported
    : active
      ? activeText
      : t.inputBox.voiceInputStart;

  return (
    <Tooltip
      content={
        <span className="block max-w-72">
          {tooltip} {supported && "(Ctrl+M)"}
        </span>
      }
    >
      <span className="inline-flex">
        <PromptInputButton
          aria-label={label}
          aria-keyshortcuts="Control+M"
          aria-pressed={active}
          className={cn(
            // Fork: always shown, so it takes Send's height. A taller button
            // would leave a side chat's composer shorter than this one.
            "size-8 rounded-full p-0! max-sm:size-11",
            active && "text-primary bg-primary/10 hover:bg-primary/15",
          )}
          data-testid="voice-input-button"
          disabled={disabled || !supported || phase === "stopping"}
          onClick={onToggle}
        >
          {phase === "starting" || phase === "stopping" ? (
            <Loader2Icon className="size-4 motion-safe:animate-spin" />
          ) : active ? (
            <SquareIcon className="size-4 fill-current" />
          ) : (
            <MicIcon className="size-4" />
          )}
        </PromptInputButton>
      </span>
    </Tooltip>
  );
}

export function VoiceInputStatus({
  phase,
  handler,
  onCancel,
}: {
  phase: VoiceInputPhase;
  handler: VoiceInputHandler | null;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const activeText = useVoiceInputText(phase, handler);
  if (phase === "idle") return null;
  return (
    <div className="bg-secondary/60 flex items-center gap-2 rounded-lg px-3 py-1">
      <span
        className="bg-primary size-2 shrink-0 rounded-full motion-safe:animate-pulse"
        aria-hidden
      />
      <span
        role="status"
        data-testid="voice-input-status"
        className="flex-1 text-sm"
      >
        {activeText}
      </span>
      <PromptInputButton
        aria-label={t.inputBox.voiceInputCancel}
        title={`${t.inputBox.voiceInputCancel} (Esc)`}
        className="size-9 shrink-0 max-sm:size-11"
        onClick={onCancel}
      >
        <XIcon className="size-4" />
      </PromptInputButton>
    </div>
  );
}
