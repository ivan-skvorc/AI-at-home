import {
  afterEach,
  beforeEach,
  describe,
  expect,
  rs,
  test,
} from "@rstest/core";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";

import type { VoiceServerConfig } from "@/core/voice-input/server-transcription";
import type { BrowserSpeechRecognition } from "@/core/voice-input/speech-recognition";
import { useTieredVoiceInput } from "@/core/voice-input/use-tiered-voice-input";

// Fork: the composer's one dictation control (FORK.md §24). The tier order, the
// closed defaults and the microphone release are what these tests pin; the
// recorder and the tier rule have their own suites.

class Recognition {
  static instances: Recognition[] = [];
  static available: (() => Promise<string>) | undefined;
  processLocally = false;
  onresult: BrowserSpeechRecognition["onresult"] = null;
  onerror: BrowserSpeechRecognition["onerror"] = null;
  onend: BrowserSpeechRecognition["onend"] = null;
  start = rs.fn();
  stop = rs.fn(() => this.onend?.());
  abort = rs.fn();
  constructor() {
    Recognition.instances.push(this);
  }
  say(text: string, isFinal = false) {
    this.onresult?.({
      results: [Object.assign([{ transcript: text }], { isFinal })],
    } as never);
  }
}

class Recorder {
  static isTypeSupported = () => true;
  state = "inactive";
  mimeType = "audio/webm";
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  start() {
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob(["audio"]) });
    this.onstop?.();
  }
}

const stopTrack = rs.fn();
const getUserMedia = rs.fn<() => Promise<unknown>>();
let requests: string[] = [];
let answer: () => Promise<Response>;

function gatewayAnswers(config: Partial<VoiceServerConfig> | null) {
  rs.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url.endsWith("/api/voice/config")) {
      return config ? Response.json(config) : new Response("", { status: 502 });
    }
    requests.push(new URL(url, "http://localhost").pathname);
    return answer();
  });
}

async function setup({
  gateway = null,
  recognition = true,
}: {
  gateway?: { max_audio_bytes: number; max_duration_seconds: number } | null;
  recognition?: boolean;
} = {}) {
  if (recognition) rs.stubGlobal("webkitSpeechRecognition", Recognition);
  const calls = { onDraft: rs.fn(), onError: rs.fn(), onNotice: rs.fn() };
  const hook = renderHook(
    ({ scope }) =>
      useTieredVoiceInput({
        enabled: true,
        scope,
        locale: "en-US",
        gateway,
        ...calls,
      }),
    { initialProps: { scope: "thread-a" } },
  );
  // Let the capability answer arrive.
  await act(async () => undefined);
  await act(async () => undefined);
  return { ...hook, ...calls };
}

beforeEach(() => {
  Recognition.instances = [];
  Recognition.available = undefined;
  requests = [];
  answer = async () => Response.json({ text: "from the server" });
  stopTrack.mockClear();
  getUserMedia.mockReset().mockResolvedValue({
    getTracks: () => [{ stop: stopTrack }],
  });
  rs.stubGlobal("isSecureContext", true);
  rs.stubGlobal("MediaRecorder", Recorder);
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia },
  });
});

afterEach(() => {
  cleanup();
  rs.useRealTimers();
  rs.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "mediaDevices");
});

describe("choosing who hears the audio", () => {
  test.each([null, { server_transcription: false }])(
    "stays silent rather than using the vendor cloud when the Gateway answers %j",
    async (config) => {
      gatewayAnswers(config);
      const { result, onError, onNotice } = await setup();
      await act(() => result.current.start("Draft"));
      expect(onError).toHaveBeenCalledExactlyOnceWith("unavailable", undefined);
      expect(onNotice).not.toHaveBeenCalled();
      expect(Recognition.instances).toHaveLength(0);
      expect(getUserMedia).not.toHaveBeenCalled();
      expect(result.current.phase).toBe("idle");
    },
  );

  test("announces the vendor cloud every time it runs", async () => {
    gatewayAnswers({ allow_cloud_fallback: true });
    const { result, onNotice } = await setup();
    await act(() => result.current.start(""));
    expect(result.current.handler).toBe("cloud");
    expect(onNotice).toHaveBeenCalledExactlyOnceWith("cloud");
    expect(Recognition.instances[0]!.processLocally).toBe(false);
  });

  test("says how to fix a page that cannot open the microphone", async () => {
    rs.stubGlobal("isSecureContext", false);
    gatewayAnswers({ server_transcription: true });
    const { result, onError } = await setup();
    await act(() => result.current.start(""));
    expect(onError).toHaveBeenCalledExactlyOnceWith(
      "insecure_context",
      undefined,
    );
  });

  test("prefers the user's own server over the voice_input route", async () => {
    gatewayAnswers({
      server_transcription: true,
      transcription_provider: "xai",
    });
    const { result, onDraft, onNotice } = await setup({
      gateway: { max_audio_bytes: 1024, max_duration_seconds: 60 },
    });
    await act(() => result.current.start("Task:"));
    expect(result.current.handler).toBe("server");
    expect(onNotice).toHaveBeenCalledExactlyOnceWith("grok");
    act(() => result.current.stop());
    await waitFor(() => expect(result.current.phase).toBe("idle"));
    expect(requests).toEqual(["/api/voice/transcribe"]);
    expect(onDraft).toHaveBeenCalledExactlyOnceWith("Task: from the server");
    expect(stopTrack).toHaveBeenCalled();
  });

  test("uses the voice_input route where no own server is set", async () => {
    gatewayAnswers({});
    const { result, onDraft } = await setup({
      gateway: { max_audio_bytes: 1024, max_duration_seconds: 60 },
      recognition: false,
    });
    expect(result.current.supported).toBe(true);
    await act(() => result.current.start("Task:"));
    expect(result.current).toMatchObject({
      phase: "listening",
      handler: "gateway",
    });
    act(() => result.current.stop());
    await waitFor(() => expect(result.current.phase).toBe("idle"));
    expect(requests).toEqual(["/api/voice-input/transcribe"]);
    expect(onDraft).toHaveBeenCalledExactlyOnceWith("Task: from the server");
  });
});

describe("dictating on the device", () => {
  test("keeps what is dictated on the device after the browser ends a pause", async () => {
    Recognition.available = async () => "available";
    gatewayAnswers({ allow_cloud_fallback: true });
    const { result, onDraft, onNotice } = await setup();
    await act(() => result.current.start("Draft"));
    expect(result.current.handler).toBe("on_device");

    const first = Recognition.instances[0]!;
    act(() => first.say("one", true));
    expect(onDraft).toHaveBeenLastCalledWith("Draft one");
    act(() => first.onend?.());
    await waitFor(() => expect(Recognition.instances).toHaveLength(2));
    const second = Recognition.instances[1]!;
    // Losing the flag here would send the rest of the dictation to the vendor.
    expect(second.processLocally).toBe(true);
    act(() => second.say("two"));
    expect(onDraft).toHaveBeenLastCalledWith("Draft one two");
    expect(onNotice).not.toHaveBeenCalled();

    act(() => result.current.stop());
    expect(result.current.phase).toBe("idle");
  });

  test("reports a refused microphone once and stops", async () => {
    Recognition.available = async () => "available";
    gatewayAnswers({});
    const { result, onError } = await setup();
    await act(() => result.current.start(""));
    act(() => {
      Recognition.instances[0]!.onerror?.({ error: "not-allowed" } as never);
      Recognition.instances[0]!.onend?.();
    });
    expect(onError).toHaveBeenCalledExactlyOnceWith("permission_denied");
    expect(result.current.phase).toBe("idle");
    expect(Recognition.instances).toHaveLength(1);
  });
});

describe("leaving the conversation", () => {
  test("releases the microphone and drops the recording", async () => {
    gatewayAnswers({ server_transcription: true });
    const { result, rerender, onDraft } = await setup();
    await act(() => result.current.start("Draft"));
    expect(result.current.phase).toBe("listening");
    rerender({ scope: "thread-b" });
    expect(result.current.phase).toBe("idle");
    expect(stopTrack).toHaveBeenCalled();
    expect(requests).toEqual([]);
    expect(onDraft).not.toHaveBeenCalled();
  });

  test("releases a microphone granted after the user left", async () => {
    let grant!: (stream: unknown) => void;
    getUserMedia.mockReturnValue(
      new Promise((resolve) => {
        grant = resolve;
      }),
    );
    gatewayAnswers({ server_transcription: true });
    const { result, rerender } = await setup();
    let started!: Promise<void>;
    act(() => {
      started = result.current.start("Draft");
    });
    await waitFor(() => expect(getUserMedia).toHaveBeenCalled());
    rerender({ scope: "thread-b" });
    await act(async () => {
      grant({ getTracks: () => [{ stop: stopTrack }] });
      await started;
    });
    expect(stopTrack).toHaveBeenCalled();
    expect(result.current.phase).toBe("idle");
  });

  test("ignores a transcript that arrives late", async () => {
    let reply!: (response: Response) => void;
    answer = () =>
      new Promise((resolve) => {
        reply = resolve;
      });
    gatewayAnswers({ server_transcription: true });
    const { result, rerender, onDraft, onError } = await setup();
    await act(() => result.current.start("Draft"));
    act(() => result.current.stop());
    expect(result.current.phase).toBe("stopping");
    await waitFor(() => expect(requests).toHaveLength(1));
    rerender({ scope: "thread-b" });
    await act(async () => reply(Response.json({ text: "stale" })));
    expect(onDraft).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });
});

test("shows the server's own words when transcription fails", async () => {
  answer = async () =>
    Response.json({ detail: "The speech service is down." }, { status: 502 });
  gatewayAnswers({ server_transcription: true });
  const { result, onError } = await setup();
  await act(() => result.current.start("Draft"));
  act(() => result.current.stop());
  await waitFor(() => expect(result.current.phase).toBe("idle"));
  expect(onError).toHaveBeenCalledExactlyOnceWith(
    "failed",
    "The speech service is down.",
  );
});
