# Companion apps — StocktonRich and FrontalRobotomy

The design behind roadmap items 40, 42, 67 and 68, and behind 41 and 65, which are built.
Read this before dispatching any of them.
The items are the units of work; this file is the contract they share. On 2026-12-31 items
40, 41 and 42 were cut to what is worth its upkeep: one theme across three repositories,
newsdesk behind this fork's nginx, and one lock for every caller of the card are not planned.

Built so far: the two buttons on the welcome screen (item 41, FORK.md §74), this fork's half
of the training signal (item 42, FORK.md §70), and the rule that keeps tuned specialists out
of the model list (FORK.md §1). StocktonRich and FrontalRobotomy stay their own
repositories and their own processes. This fork does not absorb their code, and
it does not train models. Item 67's level 3 asks FrontalRobotomy to queue a run,
on an admin's yes or a preset inside the operator's ceiling, and the run stays
there. Not training here is already a decision — see [roadmap.md](../roadmap.md),
*Deliberately not on this roadmap*, "Fine-tuning or LoRA training on the host".
None of these items reverses it.

## What is being united

| App | Repo | What it is | How you open it today |
| --- | --- | --- | --- |
| **AI-at-home** | this fork of [bytedance/deer-flow](https://github.com/bytedance/deer-flow) | The chat, the agents, the model list, the Grok sign-in | Nginx on port 2026, over Tailscale |
| **StocktonRich** | [ivan-skvorc/StocktonRich](https://github.com/ivan-skvorc/StocktonRich) (private) | newsdesk, the newsroom and stock-picking assistant, plus insider, the bills and lobbying ledger, in the same image | newsdesk on `127.0.0.1:2028`, insider on `127.0.0.1:2029` (Tailscale Serve on 8029). Glance reads newsdesk's status bar |
| **FrontalRobotomy** | [ivan-skvorc/FrontalRobotomy](https://github.com/ivan-skvorc/FrontalRobotomy) (private) | Tunes small open models into coding specialists. The page scores and trains, and has run on a real GPU; its tunes sit in this fork's Ollama as `fr-…` models | Loopback `127.0.0.1:8742`. `compose.yaml` is the page on the home server |

insider is not a third splash button. It already lives inside the StocktonRich
stack and already shares newsdesk's look. One Stockton button opens newsdesk;
insider stays a page in that app.

## Where it runs

Two machines, and they are not interchangeable.

**The home server** is the always-on box StocktonRich's compose already targets:
stacks under `/srv/docker/`, Tailscale Serve, Glance, the 05:30 image updater,
egress through NordVPN. It serves pages. It does not hold the GPU.

**The daily PC** is where Ollama and training run: an i9-12900K, 64 GB of RAM,
and an RTX 3090 (24 GB). newsdesk's example config already points Ollama at
that PC over the tailnet, sizes windows against `ollama.vram_gb: 24`, and
keeps `num_parallel: 1` because the card serves one model at a time. The big
local model in that example is `gpt-oss:120b` and the small one is
`gemma4:26b`. A 120B does not fit in 24 GB, so it offloads; the 64 GB of system
RAM is what makes that offload possible. Don't move those jobs onto the home
server to "simplify".

Because the Ollama daemon is on another machine, this fork cannot see the card.
`detect_dedicated_vram_gb` only measures a daemon on loopback (FORK.md, the
context-sizing section). The 24 GiB budget has to be set — `ollama.vram_gb`, or
Settings → Models → *Local GPU memory* — or every local window falls back to
the flat clamp. Item 42's setup step is that setting, not a new detector; `make doctor`
warns while it is missing.

**vast.ai** is a third place, and only for a training step that does not fit
the 3090. FrontalRobotomy [roadmap item 13](https://github.com/ivan-skvorc/FrontalRobotomy/blob/main/ROADMAP.md)
already specifies it: the training step only, a spending cap, the instance
destroyed when the run ends, nothing from `.env` copied onto the rented
machine. It stays last there. Don't build a second vast.ai client here.

**APIs** are for inference. A cloud or subscription model answering a chat, a
newsdesk job, or (later) FrontalRobotomy's orchestrator is the model plane in
item 40. Training data does not go out to an API.

## What is already shared, and what only looks shared

newsdesk already *reads* this fork, it does not *use* it:

- Cloud names, ids and prices come from the **published** `config.example.yaml`
  (`models.catalog_url` in newsdesk's example config), parsed out of the
  `auto-model-config` blocks by `newsdesk/llm/catalog.py`. A model that exists
  only in the live `config.yaml`, a subscription model, or a block the sync
  uncommented locally is invisible until somebody ports it.
- Each provider's address is pinned again in newsdesk, on purpose, so a hostile
  catalog can't redirect a key. Keep that property.
- The call itself is a second client: `newsdesk/llm/ollama.py`,
  `openai_compat.py`, `responses.py` (`use_responses_api`), `claude.py`, and
  `subscriptions.py`. The subscription endpoints, client ids and scopes are
  copied from FORK.md §41, and the Grok Responses-only path from §43. They
  drift; newsdesk's model audit exists to notice.
- Grok sign-in is a second grant, in `state/secrets/subscriptions.json`. This
  fork's grant lives in its own subscription store
  (`deerflow/models/subscriptions.py`). Two sign-ins lapse on different days.
- Keys can be pasted on newsdesk's Settings page into
  `state/secrets/api_keys.env`. This fork's keys live in `.env` and
  `config.yaml`. Two copies.

FrontalRobotomy shares less. It talks to Ollama through
`frontalrobotomy/ollama/client.py` and has no `config.yaml`, no API keys and no
Grok sign-in. Its teacher is an Ollama model. In this fork the lead and the
`coder` subagent conduct the specialists, on models from this fork's list
(item 68). FrontalRobotomy's own orchestrator is its roadmap item 12, and it is
not built. When it is, its big model should be a name from this fork's list,
not a third client.

## Item 40 — one model plane

The satellites name a model. This fork performs the call. They never see a key
or a subscription token. newsdesk was the caller item 40 was planned for; FrontalRobotomy
follows when its orchestrator exists.

**Checked 2027-01-01: not built, because nothing would call it.** newsdesk has a complete
client of its own now and its plan keeps it off this Gateway's network. roadmap.md, item 40,
says what would have to change. The rest of this section is the contract for that day.

**The transports that already exist, and that the call must keep choosing
from the model entry rather than from the caller:**

| `use` | When |
| --- | --- |
| `langchain_openai:ChatOpenAI` | OpenAI-compatible chat completions, including OpenRouter |
| the same, with `use_responses_api: true` and `output_version: responses/v1` | GPT-6, whose tools 400 on `/v1/chat/completions` (`deerflow/models/factory.py`) |
| `deerflow.models.patched_grok:PatchedChatGrok` | Grok on an xAI key, over xAI's Responses API, with its encrypted reasoning sent back |
| `langchain_anthropic:ChatAnthropic` | Claude |
| `langchain_google_genai:ChatGoogleGenerativeAI` | Gemini's native SDK |
| `langchain_ollama:ChatOllama` | The PC. `num_ctx` is the window the sync already sized |
| `deerflow.models.subscription_providers:GrokSubscriptionChatModel` | The Grok plan, through the plan's proxy, with the proxy's routing headers |
| `…:GrokResponsesSubscriptionChatModel` | A Grok model whose `apiBackend` is `responses`. Only once the grant has been shown to reach `api.x.ai`. The proxy's routing headers do not go there |
| the ChatGPT and Kimi Code subscription classes beside those | The other two sign-ins Settings already offers |

A caller that picks the transport itself will get the split newsdesk has now:
chat completions for a model that only answers on the Responses API, or a Grok
model that only exists on xAI's own API and never appears.

**The call the satellites actually need** is not a raw prompt. newsdesk's
router (`newsdesk/llm/router.py`) sends messages, optional tools, and a JSON
schema it checks itself, with one retry that includes the validation error; chat
streams; portfolio import needs vision. FrontalRobotomy's scorer sends a task
and reads the answer. Budgets, fallbacks, "the PC is off, skip the step", and
which role uses which model stay in newsdesk — they are product policy, not
transport. Prices, so those budgets mean anything, come back with the model.

**Secrets.** One `.env`, one subscription store, one Grok device sign-in, on
this fork's Settings page. newsdesk stops accepting pasted provider keys and
stops offering its own ChatGPT / Grok / Kimi sign-in once it can call through.
Until that cutover, do not delete the second grant; a half-migrated night run
should still have a model.

**The endpoint** is private to this machine, on the Gateway, and it is not a public
completion API. The satellites are the only callers, over the home server's
docker network or over localhost, with a credential that is not an API key and
is not the user's Tailscale header. A model name that isn't in the resolved
list is a 404, not a pass-through to a URL the caller supplies. Provider
addresses stay pinned inside this fork exactly as they are pinned now.

**Do not** mount `config.yaml` into the other containers so they can read the
keys. That is a second copy with a shorter path, and it throws away the "pinned
address" guarantee the moment a satellite parses `base_url` and calls it.

## The welcome screen (item 41, built)

Under the greeting of an empty chat there are two buttons, **Stockton** and **Frontal Robotomy**. Each opens its app in a new tab and is there only when its address is set. How it works and why is in FORK.md §74; the settings are in [CONFIGURATION.md](../backend/docs/CONFIGURATION.md#companion-apps-on-the-welcome-screen).

What the other two repositories keep to:

- **The address is the app's own tailnet address**, as the browser reaches it. newsdesk has one through Tailscale Serve (port 8028 on the home server). FrontalRobotomy's page listens on loopback only and refuses other host names, so its button stays hidden until FrontalRobotomy's own roadmap item 26 gives it one. Do not publish `8742`.
- **Each app keeps its own sign-in.** newsdesk keeps its `Tailscale-User-Login` check, and FrontalRobotomy's page its own credential, because that page can start a training run. Neither is proxied: this fork's nginx has no login of its own, so a proxied training page would be guarded by nothing.
- **Each app keeps its own look.** insider stays where newsdesk links it.
- **The landing page `/` has no buttons.** It is upstream's, and forced dark.

## Specialists — items 67 and 68

A specialist is a small model FrontalRobotomy tuned to write one language or library in
blocks. It is not a model for this fork's list: it answers one exact prompt with a block
program and calls no tools. Four things follow.

- **A name.** Every model FrontalRobotomy puts into Ollama starts with `fr-`. This fork's
  launch sync writes no model entry for a name that starts with `fr-`, or with `flowlang-`
  as the tunes made before that rule do, so no picker offers it. Settings → Models lists the
  installed ones (FORK.md §1).
- **A runtime.** FrontalRobotomy's runtime is a small process beside this fork that holds
  the harness, the roster of specialists and their scores, the levels, and the calls that
  write a segment, check a segment and list the specialists. This fork never imports the
  runtime and never trains; at level 3 it asks the runtime's door to queue a run, and the
  run stays there (item 67).
- **A page, and three levels.** Settings → Specialists asks that runtime to find, fetch,
  score and remove a published specialist. For a language nobody is installed for, a level
  says how far this fork goes by itself — use what is here, fetch one, or ask
  FrontalRobotomy to train one — preset on that page, inside a ceiling the operator sets,
  or answered by an admin on a card in the chat (item 67). No agent decides.
- **A tool.** The lead cuts the work into chunks; for each, a `coder` subagent gets a
  specialist's draft through the runtime's MCP server, whose three tools write a segment,
  check a segment and list the specialists. It finishes the draft, checks it, and builds
  and tests it (item 68). The draft may be unfinished; that is expected. The card is
  FrontalRobotomy's to share between a draft and a training (item 42).

## Item 42 — a chat waits for a training run

Three locks exist and none of them sees the others.

| Lock | Where it lives | What it stops |
| --- | --- | --- |
| newsdesk and insider `ollama.gpu_lock_file` (a flock on `/shared/gpu.lock` inside the server containers) | The home server's disk | newsdesk and insider using the PC at the same moment |
| This fork's GPU arbiter (`community/comfyui/arbiter.py`) and the local-model residency gate (`deerflow/subagents/local_residency.py`) | In the Gateway process | ComfyUI and a local subagent sharing a card **this process can see** |
| `frontalrobotomy/gpu.py` | Inside that one process | Two of its own jobs. Training also unloads Ollama on the PC before it starts. This fork reads it (item 42) |

A training run is Unsloth in Docker **on the PC**, for hours. The server-side
flock is not on that machine, so it does not stop the run, and the run does
not stop a chat. Both then sit on the 3090. That is the failure item 42
closes.

Ollama queues ordinary chat requests itself, so the callers of the card do not need a lock
between them. Training needs a signal, and FrontalRobotomy already has one: it holds
`<home>/gpu.lock` for the whole training and writes `training <name>` into it, also when its
page on the home server trains on the PC over SSH. This fork reads that file before each call
to a local model, tells the reader what it waits for, or uses the configured fallback when the
operator chose that. It never stops a training and never unloads Ollama to get ahead of one.
Built 2027-01-01, off until `DEER_FLOW_TRAINING_LOCK` names the file
([guide](guide/training-signal.md)).

Two things are still FrontalRobotomy's to settle. A page on the PC itself cannot be asked from
the home server until it has an address of its own (its item 26); the setting here already takes
an address that answers `{"holder": ...}`. And the lock belongs to the page: when the page stops
during a training over SSH, the lock is free while the training goes on. Its item 27 moves the
lock to the PC.

`OLLAMA_NUM_PARALLEL` stays 1.

A run on vast.ai sends no signal: the rented card is not the 3090.

## What not to do

- Don't vendor either repository into this one, and don't rewrite either app
  in Next.js to "make the integration real".
- Don't add a third model list, a third Grok login, or a `base_url` the
  satellite gets to choose.
- Don't put the buttons on `/`.
- Don't publish a new port. The home server's rule, in both stacks, is
  loopback plus Tailscale.
- Don't send training data, newsdesk's database, or subscription tokens to
  vast.ai or to a cloud model.
- Don't treat item 12 of FrontalRobotomy (the orchestrator) or item 13 (vast.ai)
  as cancelled. Item 40 is how the orchestrator gets its big model. Item 13
  stays the rented-GPU plan.
