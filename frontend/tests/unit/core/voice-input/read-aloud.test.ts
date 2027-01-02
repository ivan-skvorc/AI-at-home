import { afterEach, describe, expect, it, rs } from "@rstest/core";

import {
  speakText,
  toSpeakableText,
  VOICE_SPEAK_ENDPOINT,
} from "@/core/voice-input/read-aloud";

describe("toSpeakableText", () => {
  it("reads the prose and drops code, link targets and markup", () => {
    const markdown = [
      "## Result",
      "",
      "The **answer** is [here](https://example.com/x) and `inline`.",
      "",
      "```python",
      "print('not read aloud')",
      "```",
      "- first item",
      "> quoted ![chart](/mnt/user-data/outputs/chart.png)",
    ].join("\n");
    const text = toSpeakableText(markdown, 1000);
    expect(text).toContain("The answer is here and inline.");
    expect(text).toContain("first item");
    expect(text).toContain("quoted chart");
    expect(text).not.toContain("print(");
    expect(text).not.toContain("https://");
    expect(text).not.toContain("#");
  });

  it("never exceeds the Gateway's limit", () => {
    expect(toSpeakableText("word ".repeat(500), 40).length).toBeLessThanOrEqual(
      40,
    );
  });
});

describe("speakText", () => {
  const home = { provider: "local", host: null } as const;

  afterEach(() => {
    rs.unstubAllGlobals();
  });

  it("sends the CSRF token the Gateway checks on a POST", async () => {
    const calls: RequestInit[] = [];
    rs.stubGlobal("document", { cookie: "csrf_token=cookie-token" });
    rs.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      calls.push(init);
      return new Response("mp3");
    });
    await speakText("Hello", home);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe("POST");
    const headers = new Headers(calls[0]?.headers);
    expect(headers.get("X-CSRF-Token")).toBe("cookie-token");
    expect(headers.get("Content-Type")).toBe("application/json");
  });

  it("posts the text with what the button named, and fails loudly on a refusal", async () => {
    const calls: [string, RequestInit][] = [];
    const audio = new Blob(["mp3"], { type: "audio/mpeg" });
    const ok = (async (url: string, init: RequestInit) => {
      calls.push([url, init]);
      return { ok: true, status: 200, blob: async () => audio };
    }) as unknown as typeof fetch;
    const named = { provider: "service", host: "speech.example.com" } as const;
    expect(await speakText("Hello", named, { fetchImpl: ok })).toBe(audio);
    expect(calls[0]?.[0]).toBe(VOICE_SPEAK_ENDPOINT);
    expect(JSON.parse(calls[0]?.[1].body as string)).toEqual({
      text: "Hello",
      ...named,
    });

    const refused = (async () =>
      new Response("<html>", { status: 503 })) as unknown as typeof fetch;
    await expect(
      speakText("Hello", home, { fetchImpl: refused }),
    ).rejects.toThrow("503");
  });

  it("gives the Gateway's own reason when it has one", async () => {
    const detail = "The speech service at http://kokoro:8880 did not answer.";
    const down = (async () =>
      Response.json({ detail }, { status: 502 })) as unknown as typeof fetch;
    await expect(speakText("Hello", home, { fetchImpl: down })).rejects.toThrow(
      detail,
    );
  });
});
