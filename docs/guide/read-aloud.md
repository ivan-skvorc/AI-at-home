# Answers read aloud by your own server

The speaker button under an answer reads it aloud. It can use two services:

| What is set up | Who reads | Where the text goes |
| --- | --- | --- |
| A speech service of your own (`voice.tts`) | That service, and only it | Nowhere, when the service runs on this machine or your private network |
| Only the Grok **voice** switch in Settings, Models, Subscriptions | Grok | To xAI |

With neither, there is no button. Its tooltip names who gets the text.

**A failure is shown and never sent to Grok instead.** When your service is down, the button says
that its address did not answer. The button promised that the text stays on your server, so the
Gateway does not ask xAI, also not when Grok's voice is switched on. The same holds when the setting
changes while a page is open: the text is not sent, and the button then names the new place.

The whole answer is spoken before the sound starts: up to 12,000 characters, without code blocks. On
a processor a long answer takes minutes, and after `voice.tts.request_timeout` (300 seconds) it is
given up.

## Set it up with Kokoro

[Kokoro-FastAPI](https://github.com/remsky/Kokoro-FastAPI) runs a small speech model on the processor.
It needs no graphics card, no key and no download after the image. Start it in the network of the
production stack, **without a published port**:

```bash
docker network ls --filter name=deer-flow     # the name is normally deer-flow_deer-flow
docker run -d --restart unless-stopped --name kokoro --network deer-flow_deer-flow \
  ghcr.io/remsky/kokoro-fastapi-cpu:v0.12.0    # the newest release tag is on its releases page
```

Then tell the Gateway about it in `.env`, and apply that without a rebuild:

```bash
echo 'DEER_FLOW_TTS_BASE_URL=http://kokoro:8880' >> .env
make up-start
```

**Why no port.** The project's own instructions use `-p 8880:8880`, which opens the service on every
network interface of the machine, and it has no login. A port bound to `127.0.0.1` is no way out: the
Gateway runs in a container and cannot reach it. Inside the shared network the two find each other by
name.

Without Docker (`make dev`), start it with `-p 127.0.0.1:8880:8880` and set
`DEER_FLOW_TTS_BASE_URL=http://localhost:8880`.

## Settings

| In `.env` | In `config.yaml` | Default |
| --- | --- | --- |
| `DEER_FLOW_TTS_BASE_URL` | `voice.tts.base_url` | empty: off |
| `DEER_FLOW_TTS_MODEL` | `voice.tts.model` | `kokoro` |
| `DEER_FLOW_TTS_VOICE` | `voice.tts.voice` | `af_heart` |
| | `voice.tts.request_timeout` | `300` seconds |

`.env` wins, and it is the place to use when an update rebuilds your `config.yaml`. The address may end
in `/v1` or not. The service decides the language by the voice; Kokoro's are mainly English, and
`http://kokoro:8880/v1/audio/voices` lists them.

Any service with the OpenAI `/v1/audio/speech` endpoint works.
[speaches](https://speaches.ai/usage/text-to-speech/) also transcribes, so one container can serve
read-aloud and [dictation](../../README.md#voice-input). It loads its models on request: download
`speaches-ai/Kokoro-82M-v1.0-ONNX` once as its page shows, and set `DEER_FLOW_TTS_MODEL` to that name.

## When it does not work

- `make doctor` has a *Voice* section with a line for each service. A container's name is only known
  inside the network, so for `http://kokoro:8880` it prints the command that asks from the Gateway.
- **"did not answer"** or **"cannot be found on your own network"**: the container is stopped, or it is
  in another network than the Gateway.
- **"did not finish within 300 seconds"**: the answer is long for this processor. Raise
  `voice.tts.request_timeout`; nginx waits 600 seconds at most.
- **The tooltip names your own service as the place the text is sent to**: its address is public, or
  its name cannot be looked up, which is also so while a container is stopped.
