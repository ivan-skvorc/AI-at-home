import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import type { VoiceInputErrorCode } from "./api";
import { startRecording, type ActiveRecording } from "./recorder";
import {
  DEFAULT_VOICE_SERVER_CONFIG,
  fetchVoiceServerConfig,
  supportsAudioRecording,
  transcribeRecording,
  VoiceTranscriptionError,
} from "./server-transcription";
import {
  appendSpeechTranscript,
  applyOnDeviceProcessing,
  getSpeechRecognitionConstructor,
  getSpeechRecognitionLanguage,
  mapSpeechRecognitionError,
  prepareOnDeviceRecognition,
  readSpeechRecognitionTranscript,
  resolveVoiceInputTier,
  shouldRestartSpeechRecognition,
  type BrowserSpeechRecognition,
  type SpeechRecognitionConstructor,
  type SpeechRecognitionErrorKind,
  type VoiceInputTier,
} from "./speech-recognition";
import { useVoiceInput, type VoiceInputPhase } from "./use-voice-input";

/**
 * Who handles the running session. `gateway` is the separate `voice_input:`
 * route (`/api/voice-input/transcribe`): it takes the place of the server tier
 * when `voice.stt` is off, and its endpoint is whatever the operator set, so
 * the composer must not describe it as the user's own machine.
 */
export type VoiceInputHandler = VoiceInputTier | "gateway";

export type TieredVoiceInputErrorCode =
  | VoiceInputErrorCode
  | "insecure_context"
  | "network"
  | "unsupported_language";

/** Sessions that send the audio away from this machine announce it. */
export type VoiceInputNotice = "cloud" | "grok";

type Session = {
  controller: AbortController;
  /** The draft the next transcript is appended to. */
  base: string;
  /** The draft as dictation last wrote it. */
  latest: string;
  stopping: boolean;
  lastError: SpeechRecognitionErrorKind | null;
  recognition?: BrowserSpeechRecognition;
  recording?: ActiveRecording;
  restartTimer?: ReturnType<typeof setTimeout>;
};

const RECOGNITION_ERROR_CODES: Record<
  SpeechRecognitionErrorKind,
  TieredVoiceInputErrorCode | null
> = {
  cancelled: null,
  microphone_unavailable: "microphone_unavailable",
  network: "network",
  no_speech: "no_speech",
  permission_denied: "permission_denied",
  unknown: "failed",
  unsupported_language: "unsupported_language",
};

function releaseRecognition(session: Session) {
  clearTimeout(session.restartTimer);
  session.restartTimer = undefined;
  const recognition = session.recognition;
  session.recognition = undefined;
  if (recognition) {
    recognition.onend = null;
    recognition.onerror = null;
    recognition.onresult = null;
  }
  return recognition;
}

/**
 * The composer's one dictation control (FORK.md §24): recognition on this
 * device first, then transcription through the Gateway, then the browser's
 * cloud service only where the operator allowed it.
 *
 * The on-device and cloud tiers write interim results while the user speaks;
 * the server and gateway handlers write once, after the recording stops.
 */
export function useTieredVoiceInput({
  enabled,
  scope,
  locale,
  gateway,
  onDraft,
  onError,
  onNotice,
}: {
  enabled: boolean;
  /** Changing it abandons the session, so a transcript cannot land elsewhere. */
  scope: string;
  locale: string;
  /** Recording limits of the `voice_input:` route; null when it is off. */
  gateway: { max_audio_bytes: number; max_duration_seconds: number } | null;
  /** The whole draft, with what was dictated appended to it. */
  onDraft: (draft: string) => void;
  onError: (code: TieredVoiceInputErrorCode, detail?: string) => void;
  onNotice: (notice: VoiceInputNotice) => void;
}) {
  const [config, setConfig] = useState(DEFAULT_VOICE_SERVER_CONFIG);
  const [browser, setBrowser] = useState<{
    recognition: SpeechRecognitionConstructor | null;
    recording: boolean;
  }>({ recognition: null, recording: false });
  const [ownPhase, setOwnPhase] = useState<VoiceInputPhase>("idle");
  const [tier, setTier] = useState<VoiceInputTier | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const gatewayBaseRef = useRef("");
  const callbacks = useRef({ onDraft, onError, onNotice });
  useLayoutEffect(() => {
    callbacks.current = { onDraft, onError, onNotice };
  }, [onDraft, onError, onNotice]);

  useEffect(() => {
    setBrowser({
      recognition: getSpeechRecognitionConstructor(window),
      recording: supportsAudioRecording(),
    });
    // The Gateway is the only side that knows whether a local transcription
    // service exists and whether the vendor cloud tier is permitted at all.
    let cancelled = false;
    void fetchVoiceServerConfig().then((next) => {
      if (!cancelled) setConfig(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const {
    phase: gatewayPhase,
    supported: gatewaySupported,
    start: startGateway,
    stop: stopGateway,
    abort: abortGateway,
  } = useVoiceInput({
    enabled: enabled && gateway !== null,
    scope,
    maxBytes: gateway?.max_audio_bytes ?? 0,
    maxSeconds: gateway?.max_duration_seconds ?? 0,
    onTranscript: (text) =>
      callbacks.current.onDraft(
        appendSpeechTranscript(gatewayBaseRef.current, text),
      ),
    onError: (code) => callbacks.current.onError(code),
  });

  const finish = useCallback((session: Session) => {
    if (sessionRef.current !== session) return;
    sessionRef.current = null;
    releaseRecognition(session);
    setOwnPhase("idle");
    setTier(null);
  }, []);

  /**
   * Abandon the session without a transcript and release the microphone.
   * Skipping the release leaves the browser's recording indicator lit after a
   * conversation switch, which reads as an app that is still listening.
   */
  const abort = useCallback(() => {
    abortGateway();
    const session = sessionRef.current;
    if (!session) return;
    session.controller.abort();
    session.recording?.cancel();
    const recognition = releaseRecognition(session);
    try {
      recognition?.abort();
    } catch {
      // Browser implementations can throw when the recognizer already ended.
    }
    finish(session);
  }, [abortGateway, finish]);

  useLayoutEffect(() => {
    if (!enabled) abort();
    return abort;
  }, [abort, enabled, scope]);

  const fail = useCallback(
    (session: Session, code: TieredVoiceInputErrorCode, detail?: string) => {
      if (sessionRef.current !== session) return;
      finish(session);
      callbacks.current.onError(code, detail);
    },
    [finish],
  );

  const listen = useCallback(
    (
      session: Session,
      Recognition: SpeechRecognitionConstructor,
      onDevice: boolean,
    ) => {
      const recognition = new Recognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = getSpeechRecognitionLanguage(locale);
      recognition.maxAlternatives = 1;
      // Only the on-device tier sets this. On the cloud tier the flag is
      // deliberately left alone: asking for local processing on a browser that
      // ignores it would make the session look local when it is not.
      if (onDevice && !applyOnDeviceProcessing(recognition)) {
        fail(session, "unavailable");
        return;
      }
      session.lastError = null;
      session.recognition = recognition;

      recognition.onresult = (event) => {
        if (sessionRef.current !== session) return;
        session.latest = appendSpeechTranscript(
          session.base,
          readSpeechRecognitionTranscript(event.results).text,
        );
        callbacks.current.onDraft(session.latest);
      };
      recognition.onerror = (event) => {
        if (sessionRef.current !== session) return;
        const kind = mapSpeechRecognitionError(event.error);
        session.lastError = kind;
        if (!session.stopping && shouldRestartSpeechRecognition(kind)) return;
        const code = RECOGNITION_ERROR_CODES[kind];
        if (code) callbacks.current.onError(code);
      };
      recognition.onend = () => {
        if (sessionRef.current !== session) return;
        if (
          session.stopping ||
          !shouldRestartSpeechRecognition(session.lastError)
        ) {
          finish(session);
          return;
        }
        // Browsers end recognition after a pause. Keep listening until the
        // user stops, on the same tier: a restart that lost the on-device flag
        // would quietly send the rest of the dictation to the vendor.
        releaseRecognition(session);
        session.base = session.latest;
        session.restartTimer = setTimeout(
          () => listen(session, Recognition, onDevice),
          150,
        );
      };

      try {
        recognition.start();
        setOwnPhase("listening");
      } catch {
        fail(session, "failed");
      }
    },
    [fail, finish, locale],
  );

  const start = useCallback(
    async (draft: string) => {
      if (!enabled || sessionRef.current || gatewayPhase !== "idle") return;
      const session: Session = {
        controller: new AbortController(),
        base: draft,
        latest: draft,
        stopping: false,
        lastError: null,
      };
      sessionRef.current = session;
      setOwnPhase("starting");

      // The tier is chosen per session: on-device availability depends on the
      // language, and installing a language pack changes the answer.
      const onDeviceReady = config.prefer_on_device
        ? await prepareOnDeviceRecognition(
            browser.recognition,
            getSpeechRecognitionLanguage(locale),
          )
        : false;
      if (sessionRef.current !== session) return;

      const viaGateway = !config.server_transcription && gateway !== null;
      const nextTier = resolveVoiceInputTier({
        onDeviceReady,
        serverTranscription: config.server_transcription || viaGateway,
        allowCloudFallback: config.allow_cloud_fallback,
        recognitionSupported: browser.recognition !== null,
        recordingSupported: viaGateway ? gatewaySupported : browser.recording,
      });

      if (!nextTier) {
        // "This page isn't a secure origin" has a fix the user can act on:
        // open the https:// address instead of the plain-HTTP one.
        fail(
          session,
          !browser.recording && (config.server_transcription || viaGateway)
            ? "insecure_context"
            : "unavailable",
        );
        return;
      }

      if (nextTier === "server" && viaGateway) {
        gatewayBaseRef.current = draft;
        finish(session);
        void startGateway();
        return;
      }

      setTier(nextTier);
      if (nextTier !== "server") {
        // The one tier that leaves the machine says so every time it runs.
        if (nextTier === "cloud") callbacks.current.onNotice("cloud");
        listen(session, browser.recognition!, nextTier === "on_device");
        return;
      }

      // Grok's transcription is a server tier that still leaves the machine;
      // it says so every time, like the browser's cloud tier.
      if (config.transcription_provider === "xai") {
        callbacks.current.onNotice("grok");
      }
      try {
        const recording = await startRecording();
        // Permission can resolve after a cancel or a conversation switch.
        if (sessionRef.current !== session) {
          recording.cancel();
          return;
        }
        session.recording = recording;
        setOwnPhase("listening");
      } catch (error) {
        fail(
          session,
          error instanceof Error && error.name === "NotAllowedError"
            ? "permission_denied"
            : "microphone_unavailable",
        );
      }
    },
    [
      browser,
      config,
      enabled,
      fail,
      finish,
      gateway,
      gatewayPhase,
      gatewaySupported,
      listen,
      locale,
      startGateway,
    ],
  );

  /**
   * Stop and transcribe on the user's own server.
   *
   * A 503 means the server tier is not configured after all; that is reported
   * plainly rather than silently retried through the browser's cloud service,
   * which is the fallback this whole feature exists to avoid by accident.
   */
  const transcribe = useCallback(
    async (session: Session, recording: ActiveRecording) => {
      setOwnPhase("stopping");
      try {
        const { blob, fileName } = await recording.stop();
        if (sessionRef.current !== session) return;
        const text = await transcribeRecording(blob, {
          fileName,
          signal: session.controller.signal,
        });
        if (sessionRef.current !== session) return;
        finish(session);
        if (text) {
          callbacks.current.onDraft(appendSpeechTranscript(session.base, text));
        } else {
          callbacks.current.onError("no_speech");
        }
      } catch (error) {
        fail(
          session,
          "failed",
          error instanceof VoiceTranscriptionError ? error.message : undefined,
        );
      }
    },
    [fail, finish],
  );

  const stop = useCallback(() => {
    const session = sessionRef.current;
    if (!session) {
      stopGateway();
      return;
    }
    if (session.stopping) return;
    session.stopping = true;
    if (session.recording) {
      void transcribe(session, session.recording);
      return;
    }
    if (!session.recognition) {
      // Still waiting for the tier, the permission or a restart.
      abort();
      return;
    }
    setOwnPhase("stopping");
    try {
      session.recognition.stop();
    } catch {
      finish(session);
    }
  }, [abort, finish, stopGateway, transcribe]);

  const handler: VoiceInputHandler | null =
    gatewayPhase !== "idle" ? "gateway" : tier;
  return {
    phase: ownPhase !== "idle" ? ownPhase : gatewayPhase,
    handler,
    supported:
      browser.recognition !== null ||
      (config.server_transcription && browser.recording) ||
      (gateway !== null && gatewaySupported),
    start,
    stop,
    abort,
  };
}
