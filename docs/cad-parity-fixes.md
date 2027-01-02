# CAD parity fixes

Every change found on 2026-12-08 that could close the gap between a design run on the
Designs page and the same request typed into the vendor's own chat app, on the same model.
Roadmap item 79 points here. Its fixes land one pull request at a time: an entry's
**Status** line says what landed, what was declined or moved and what still waits, the
table below says the same at a glance, and the section after it lists what is left.
Nothing here has been measured yet; that needs roadmap item 69's bench.

## Where this came from

The owner's report: a fairly complex part asked for in Claude's, ChatGPT's or Grok's own
chat app comes out acceptably; the same request through this fork, on the same model, comes
out worse. A review on 2026-12-08 read the CAD route end to end at `d0215b5` (the design
extension, the `cad-modeling` skill, `cadkit.py`, the CAD image, the lead agent's
middleware chain and the three model routes) and compared it with what is published about
the vendors' apps. It ran no model.

Its conclusion: the models are the same, so the gap is the harness. Three things account
for most of it.

1. **The run forgets.** Compaction starts at about 32,000 tokens however large the model's
   window, keeps about ten messages and shows the model 6,000 characters of summary. On the
   newest Claude models the earlier thinking is dropped as well.
2. **The run barely sees.** A ChatGPT-subscription model never gets a picture of its part,
   and neither does any other model not marked as having vision. A model that is marked
   gets one for a single call, and that picture is drawn without a depth buffer.
3. **The run is steered to a narrower tool and a longer checklist.** OpenSCAD 2021.01 only,
   no library, seven commands and four to seven skill pages before a first checked version.

### How far each finding was checked

Every finding had a second, independent pass that re-read the code, and this file had a
third that checked each sentence against the line it cites. No model, container or test
suite was run: the checks are code reading, offline replays of the loop detector and of
the thinking guard, and one re-creation of the picture.

| Label | Meaning |
|---|---|
| **Checked** | The second pass agreed. |
| **Checked in part** | The mechanism was confirmed; how often or how much it bites is inferred. |
| **Needs a live check** | Depends on what a provider's endpoint or catalog does, which could not be seen offline. |

File and line references are to `d0215b5`; `H/` stands for
`backend/packages/harness/deerflow/`, `X/` for
`backend/extensions/sources/deerflow-extension-cad-design/deerflow_extension_cad_design/`,
`U/` for `backend/extensions/sources/deerflow-extension-cad-design/ui/`, and `S/` for
`skills/public/cad-modeling/`. `X/` and `U/` point at the bundled copy of the design
extension, which is identical to its source in `examples/deerflow-extension-cad-design/`;
edits are made in the source and copied over.

### What the vendors' apps do differently

These are the comparison points, with their sources. Those marked *capture* come from
unofficial copies of an app's system prompt, so treat them as likely, not certain.

- **They keep the whole conversation.** Anthropic's server-side compaction starts at
  150,000 tokens by default (Anthropic's API reference as bundled with the `claude-api`
  skill, read 2026-12-08). This fork starts at 32,000.
- **They keep the model's reasoning between tool steps.** Anthropic's own harness guide
  lists a compaction trigger below the API default, compaction that keeps only a tail,
  read-before-edit gates, harness-owned to-do tools with reminders and a low `max_tokens`
  as harness code written for older models. On current ones, it says, the low trigger adds
  summary calls that can drop what the task needs later, keeping only a tail can invalidate
  kept thinking, the gates and to-do tools cost extra calls, and a low limit cuts replies
  off. It keeps a check that the file changed since it was read, and it says each removal
  is to be measured, not assumed (same source). Anthropic's 2026-04-23 postmortem showed a
  harness change alone (a lower default effort, dropped thinking history) degrading output
  with unchanged weights.
- **The model looks at its own renders, and they stay in the conversation.** Claude's app
  can install packages from PyPI in its sandbox and view the images it makes; ChatGPT's
  sandbox has `trimesh`, `shapely` and `matplotlib` but not `cadquery` (gist, 2026-03) and
  can open its own images; Grok's has a Linux sandbox with internet and an image viewer
  (*capture*, 2026-10-03).
- **They reason harder by default.** ChatGPT's Thinking mode is about the API's high to
  xhigh effort (*captures*, 2026-05 and 2026-08), where the API default is medium.
- **They are free to pick the kernel.** Published results put B-rep code (build123d,
  CadQuery) ahead for complex parts on frontier models, and OpenSCAD as the most robust on
  cheaper models (CADGenBench, a vendor's blog, 2026-10-30). Two tests read on 2027-01-02 show
  no such lead on frontier models: roadmap item 82.

## The fixes at a glance

Ordered by expected gain for the work, largest first: the thirteen larger fixes, then the
smaller ones in the same order. The order is a judgement, not a measurement.

| # | Fix | Size | Status |
|---|---|---|---|
| A1 | Compaction starts at a share of a large window, not at 32,000 | Config and a pinned test | Landed (#191, the 2026-12-11 model audit's 29 windows, and the last six on 2026-12-31); Haiku 5.5 stays undeclared on purpose |
| B1 | The front of the conversation stops changing, so Claude's thinking survives | Middleware | Landed (#200: handles listed once their result leaves the request) |
| F1 | Claude on the API is sent an effort | Config, a mode table and a pinned test | Landed (#201: the ceiling field and the `xhigh` mode ladder; #202: the stock Claude contracts) |
| D1 | The model's picture is drawn with a depth buffer and edges | `cadkit.py`, and the page's card | Landed (#194; `cadkit.py` only, the card unchanged) |
| B2 | A viewed render stays in the conversation | Middleware | Landed (#195: the skill's step 5 sentence; #203: the middleware half) |
| E4 | One cadkit command runs the whole check cycle | `cadkit.py`, skill text | Landed (#194; the parse pass inside `render` with item 78) |
| C1 | ChatGPT-subscription models can see a render | Transport, then a flag | Landed (#198: the transport; 2027-01-01: the flag, from the plan's catalog) |
| G2 | The loop detector counts a bash edit as progress | Middleware or brief text | Landed (#199: the brief line; the detector unchanged) |
| G3 | The read-before-write gate stops blocking the model's own writes | Middleware | Landed (#193) |
| E6 | The skill shows how to round an edge | Skill text | Landed (#195) |
| E2 | A current OpenSCAD with the Manifold backend | Image | Landed (2027-01-01: the release candidate 2026.12-RC2, the owner's pick) |
| G1 | The step budget counts turns | Config or runtime | Landed (#199: the docs; 2026-12-12: each design's own step limit, chosen on New design and shown in turns) |
| E1 | A B-rep body where OpenSCAD cannot make the shape | Owner's decision | Decided 2026-12-11: moved to item 80, CadQuery as a design language of its own |
| E8 | A rounded CadQuery body is a closed solid | `cadkit.py` | Landed (2027-01-01) |
| A3 | More than ten messages kept | Config and a migration | Landed (#191) |
| A4 | The summary is not cut in the middle | Middleware | Landed (#191) |
| F2 | A higher mode buys more reasoning | Mode table and config | Landed (#201: ChatGPT; #202: Claude; 2027-01-01: Grok, on a key and on the plan) |
| C2 | Grok and Kimi vision rests on a key nobody has seen | Catalog parsing and fixtures | Landed for Grok (2027-01-01: from xAI's own model list); Kimi's key waits for a connected Kimi plan |
| F8 | A larger output limit | Config and a migration | Landed (#202: the six direct Claude blocks; the others keep theirs) |
| A5 | The skill's pages survive compaction | Middleware | Landed (#204: the reminder names the pages read) |
| E5 | The concept question does not block the first version | Skill text | Landed (#195) |
| B3 | Grok on the CLI proxy is sent its own reasoning back | Transport, then a live check | Closed (#198: one replay switch; 2027-01-01: no Grok plan model uses the proxy, so nothing to switch on) |
| B4 | Grok on an xAI key keeps its reasoning between tool calls | Model adapter, then a live check | Landed (2026-12-31), confirmed live on 2027-01-01; config migration 87 moves older entries |
| C3 | The section numbers go to every model | Skill text | Landed (#195) |
| F7 | The direct OpenAI key block sends no effort | Config | Landed (#202) |
| F6 | A Claude model added in Settings → Models gets `max_tokens` 4096 and no thinking | Managed presets | Landed (#202) |
| G4 | Room to render | `cadkit.py`, then image limits | Landed (#194: bodies side by side); limits of the image's own declined on 2027-01-01, after measuring, with two memory faults of `print` and `views` mended |
| A6 | The first requirements message is kept word for word | Brief text | Landed (#199: the brief names `spec.json`; the first message is not pinned) |
| H1 | A question shows as a question | Page | Landed (#197) |
| H2 | A question is a valid place to stop | Reminder text | Landed (#197) |
| G5 | Plan mode on a design run | Extension | Landed (#199) |
| A2 | One measure of "full" for every route | Transport, then a live check | Landed (#191: the FORK.md §45 correction; 2027-01-01: the tag, with the window from the plan's catalog) |
| E7 | The general prompt stops arguing with the brief | Brief text | Landed in part (#199: the path clause); "Think concisely" moved to item 37 (2026-12-08) |
| C4 | A text-only model says it could not look, or asks one that can | Skill text | Landed in part (#195: the report line); the subagent half declined under *Deliberately not* (the lead cannot tell which subagents read images) |
| C5 | The Designs page shows which models can see | Gateway field and pickers | Landed (#196) |
| F3 | Flash does not stick to new designs | Extension | Landed (#199) |
| F4 | The recorded effort is the one sent | Extension and harness logs | Landed (#199: the extension half; #201: the harness half) |
| F5 | "None" picked by hand is not turned into "medium" | Model factory | Landed (#201) |
| C6 | A sketch or photo can be attached to a design | A host hook and the page | Landed (2026-12-12: `threadUploads`, after the owner removed FORK.md §58's outputs-only line) |
| H3 | Attachments | See C6 | Landed with C6 (2026-12-12) |
| A7 | History search for design runs | Config, then a hook | Declined (2027-01-01) |
| E3 | Threads, gears and hardware | cadkit modules | Landed: hardware and coupons in item 77, threads and gears in item 80's BOSL2 (2026-12-11) |

## Where item 79 stands (2026-12-09)

What has landed came in #191 to #204; #192 is the waiver preapproval that
#194's cadkit change needed (FORK.md §61). By group:

- **A.** A1 in part, A3 and A4 in #191, with A2's FORK.md §45 correction; A6 in #199;
  A5 in #204.
- **B.** B1 in #200; B2's skill sentence in #195 and its middleware half in #203; B3's
  offline half in #198; B4 on 2026-12-31.
- **C.** C1's transport in #198; C3 and C4's report line in #195; C5 in #196.
- **D.** D1 in #194.
- **E.** E4 in #194; E5 and E6 in #195; E7's path clause in #199.
- **F.** F3 and F4's extension half in #199; F1's ceiling and ladder, F2's ChatGPT half,
  F4's harness half and F5 in #201; F1's stock Claude contracts, F2's Claude half, F6, F7
  and F8 in #202.
- **G.** G3 in #193; G4's cadkit half in #194; G1's docs, G2's brief line and G5 in #199.
- **H.** H1 and H2 in #197.

What is not fully landed, and what each part waits on:

- **The owner's decision.** E1 was decided on 2026-12-11 and moved to roadmap item 80. On
  2026-12-12 the owner removed FORK.md §58's outputs-only line, which landed C6 and H3,
  and asked for a step limit chosen per design, which landed G1: the default stays 1000,
  and a larger budget is now each design's owner's choice, up to the server's ceiling.
- **A live check of an endpoint.** Only C2's Kimi half, for when a Kimi plan is connected. The
  owner ran [the live checks](#the-live-checks-in-one-command) on 2027-01-01 with a ChatGPT and
  a Grok plan, which settled C1, A2, B3, B4, F2 and Grok's part of C2.
- **A source.** Nothing: the six windows A1 still missed got one on 2026-12-31.
- **A release and an image build.** Nothing: on 2027-01-01 the owner chose the release
  candidate, which landed E2, and the renders measured in its image closed G4's limits half.
  When the final OpenSCAD release is out, the pin moves to it and E2's comparison is run again.
- **Moved, on 2026-12-08.** E3 to item 77. E7's "Think concisely" to item 37, whose Scope names
  it. E4's parse pass to item 78, which put it inside `render` on 2026-12-11, so `cycle` runs
  it too. A7 went to item 69 and was declined there on 2027-01-01.
- **Declined.** C4's subagent half, because the lead cannot tell which subagent models read
  images (FORK.md §61; revisit once the brief or `task` names them), now under the
  roadmap's *Deliberately not*. The alternatives not taken where another fix
  landed stay with their entries, among them B1's two proposed layouts, A5's kept pages,
  A6's pinned first message (FORK.md §58) and G2's detector change (FORK.md §42).

B2's two open questions were settled on 2027-01-01 (its last Status line). No fix has been
measured: item 79 stays on the roadmap until every entry above is landed, declined or moved,
item 69's bench shows the gain, and the owner's own comparison prompts come out as well here as
in Claude's app on the Claude API route (the roadmap's *Done when*).

## The live checks, in one command

`backend/scripts/cad_endpoint_checks.py` asks every open question once, through the
repository's own clients and the grants it already stores. On the host whose Gateway is
connected:

```bash
docker exec deer-flow-gateway sh -c "cd /app/backend && .venv/bin/python scripts/cad_endpoint_checks.py"
```

It sends at most 30 requests besides a token refresh (`--dry-run` lists them and sends
none), never retries one, and sends no trace to LangSmith even where the server has tracing
on. On api.x.ai, F2's questions stop at 16 tokens each and B4's three at 256, to which
Grok's reasoning is added; together they cost cents at most. The rest use a little of each
plan. It prints key names, model ids, true or false, window sizes and HTTP statuses, never a
token, an account, a header or a body, so the block it ends with can be pasted into a chat
or an issue. It switches nothing on. A provider that is not connected is skipped.

An `image-key` line ends with what the key says for which model. The catalog parser reads two
of those states as they are: `true` and `list-with-image`. `list-naming-WORD`, `str-naming-WORD`
and `str-true` mean the key is there in another form, so `catalog_reads_images` needs a rule for
that form in the same change; the key alone would leave the flag off.

What to change for each answer. `P/` stands for `H/models/`.

| Line in the block | Answer | Change |
|---|---|---|
| `C1 chatgpt image` and `C1 chatgpt catalog image-key KEY` | `yes`, and a key separates the models that see | `P/subscriptions.py`, `_VISION_KEYS`: `"chatgpt": ("KEY",)`. Add the printed shape as a fixture in `test_chatgpt_subscription_auth.py`. Takes effect at the next catalog refresh; the view_image schema (about 155 tokens) then rides every request to those models |
| | `yes`, but `image-key none` | The owner chooses between every listed model (`"supports_vision": True` in `discover_chatgpt_models`) and staying off |
| | `no` | Nothing: record the code here. It closes C1 if an image key marks the model that was asked; with `image-key none` only the first listed model was asked, and another one may still see |
| `C1 chatgpt catalog window-key KEY` | sizes per model | A2: `discover_chatgpt_models` stores `item["KEY"]` as `context_window`, and `ChatGPTSubscriptionChatModel` sets `response_metadata["model_provider"] = "openai"` in `_parse_response`, with a `_get_ls_params` that returns the same `ls_provider`: the reported total counts only when the two agree. All in one change, or compaction starts earlier than today |
| | `window-key none` | Nothing: A2's tag is declined |
| `C2 grok-proxy catalog image-key KEY`, `C2 kimi catalog image-key KEY` | a key that is not `supports_image_in` or `supports_vision` | `_VISION_KEYS["grok"]` or `["kimi"]` gains `"KEY"`; a dotted name such as `_meta.KEY` works as printed. For Grok only if `C2 grok-proxy image` says `yes` |
| | `image-key none` | Nothing for Grok: `_probe_grok` reads `C2 xai language-models image-key`'s list for the models served by api.x.ai, and a proxy model stays blind |
| `C2 grok-proxy image` | `no` | Proxy models stay blind: `_VISION_KEYS["grok"] = ()` if the catalog claims otherwise |
| `B3 grok-proxy reasoning` | `yes` | `P/subscription_providers.py`, `GrokSubscriptionChatModel.replay_reasoning_content = True`, and the Grok halves of `test_proxy_tools_always_stream_refresh_and_preserve_kimi_reasoning` and `test_reasoning_replay_is_one_switch_on_the_shared_base` turn round. It shows the field is accepted, not that the model reads it |
| | `no` or `nothing-to-send` | Display only stays; record it here and in FORK.md §41 |
| `F2 grok-4.7`, `F2 grok-4.3` | `accepts=` a list and `made-up-value=refused` | The two xAI blocks in `config.example.yaml` and `XAI_HOME_BUNDLE_MODELS` in `scripts/wizard/providers.py` gain the `reasoning:` contract under F2, with exactly the listed values; an alias stays only for a value that was refused. Accepted does not mean different: xAI says grok-4.5 takes `xhigh` and runs it as `high` |
| | `made-up-value=accepted` | Nothing: the endpoint ignores the field |
| `B4 grok-4.7` | `yes … damaged-copy=refused` | The stock entries already send the reasoning back. Record it under B4, and add a config migration that moves an xAI entry already in `config.yaml` to `deerflow.models.patched_grok:PatchedChatGrok`, as migration 82 did for Claude and GPT-6 |
| | `nothing-to-send` | xAI streamed no encrypted reasoning. Compare the stream with `backend/tests/support/xai_responses.py`: the fault is in `P/patched_grok.py` or in a changed event |
| | `no …; without it: ok` | xAI refuses the items. A run still works, because the adapter asks again without them after any 400 or 422, but every later request of the thread then costs a refused one: put `use: langchain_openai:ChatOpenAI` back in the files the F2 row names and in the owner's `config.yaml`, and record the code under B4 |
| | `unclear accepted …, but a damaged copy: ok` | The items are taken and perhaps not read. Leave the entries as they are and record it under B4 |
| `C1 chatgpt image`, `C2 grok-proxy image` | `unclear accepted, but the colour was not named` | The endpoint took the picture and the model did not name its colour, so the flag stays off. Run it once more; if it repeats, record it as a `no` |
| any other | `unclear` or `stopped` | The account, the quota or the network failed, not the question, also when the provider said so inside a stream it had opened: run it again later. `stopped:` with a token code such as `invalid_grant` means the grant has to be connected again in Settings → Models |

## Rules every fix here has to meet

The repository already records these; the entries below do not repeat them.

- **Cost per request.** A CAD change adds 0 tokens to a request that is not a design run,
  and a design run still fits `FIXED_REQUEST_ALLOWANCE_TOKENS` on a 32K window (roadmap,
  opening; FORK.md §58).
- **The brief is fixed text on every design run.** A line added to it (A6, G2) counts
  against that allowance, and it changes the `standard` brief that roadmap item 69 keeps
  byte for byte for cloud models until its bench says otherwise.
- **A tool's description rides every request that offers the tool,** not only design runs.
  The wording fixes in B2 and G3 replace text there, or go in the skill and the brief.
- **The skill's pages are held to sizes by tests.** `SKILL.md` is 10,104 bytes of 10,240,
  `references/openscad.md` 8,304 of 8,500 and `references/cadquery.md` 3,498 of 3,584
  (`tests/skills/test_cad_modeling.py:126`, `tests/skills/test_cad_openscad_card.py:163-164`,
  `tests/skills/test_cad_worked_example.py:166`). Every skill-text fix (B2, C3, C4, E5, E6
  and E1's CadQuery body) replaces text or raises a cap, and says which.
- **A cadkit change is two pull requests,** the waiver preapproval first (FORK.md §61).

## A. What the run remembers

**A1. Compaction starts at a share of a large window.** *Checked.*
`summarization.trigger` is a fixed 32,000 tokens (`config.example.yaml:4115-4118`).
`_clamp_token_triggers_to_window` only ever lowers it
(`H/agents/middlewares/summarization_middleware.py:1282-1311`), and no stock Anthropic,
OpenRouter, OpenAI or xAI block declares a `context_window` (`config.example.yaml:375-968`),
so a model with a 500K or 1M window compacts at 32,000 tokens, a figure that is the whole
window of a 32K local model (the clamp brings such a model down to 10,118).
`test_a_large_window_keeps_the_configured_trigger` pins this
(`backend/tests/test_context_overflow_guard.py:293-300`).

It is tighter than the number suggests. On the Claude API route and the Grok subscription
route the figure compared with 32,000 is the provider's reported total for the whole
previous request. FORK.md's last figure for the fixed part of a full-size Flash request is
15,122 tokens, taken before its §47 pass cut about 1,200 tokens of prompt text from every
mode (FORK.md:5338-5341, 5399); it records no later figure for a large window, and a
design run adds bash and the brief. That leaves at most about 18,000 tokens for the
conversation, and the reading the skill requires (SKILL.md and four reference pages,
46,539 characters) is about 11,600 to 14,100 of them. The first compaction can land around
the first render, and may recur every few steps after that. These figures are arithmetic
on FORK.md's older measurement, not measured on a run.

The fix: declare `context_window` on the stock cloud blocks and make the trigger a
fraction of it (the `type: fraction` clause exists), or a token value of 150,000 or more
for a model with a window that large. Local models keep today's behaviour only while a
`tokens` clause stays in the trigger: the clamp lowers `tokens` clauses and leaves a
`fraction` clause alone, and a fraction clause is dropped for a model with no declared
window (`1247-1268`, `1306-1309`). What it costs: more input tokens per call on a paid
model up to the new trigger, and fewer summary calls; the spend caps are unchanged. The
first critical check (local models fit their window) must stay green, and the pinned test
changes with the behaviour.

Two recorded positions bear on it. What shipped under roadmap item 34 only lowers the
trigger for a small window, and FORK.md §45 records the other half as intended ("The
configured value stays a ceiling: a cloud window keeps 32,000", FORK.md:5208-5209), so this
fix changes that paragraph with the code. And the roadmap's note on context rot
(*Deliberately not → Raising the context clamp until the book fits*) is a reason to stop
well short of the window, not a reason to stay at 32,000.

**Status (2026-12-08):** landed in #191, in part. The stock trigger is 150,000 tokens,
a ceiling the run model's window lowers to half its prompt space; a window the clamp cannot
resolve is held to 32,000 (`UNKNOWN_WINDOW_TRIGGER_TOKENS`). `context_window` is declared,
with its source, only where the repository has one: Claude Opus 5.5 and Sonnet 5.5 (1M),
OpenRouter Opus 5.5 (1M), xAI and OpenRouter Grok 4.7 (500K) and xAI Grok 4.3 (1M), in both
synced sources, with `scripts/audit_models.py` checking their parity. Haiku 5.5 stays
undeclared because of its 100K price tier; Fable 5.2, Opus 5, Sonnet 5, the GPT-6 family
(GPT-6.2 Astra among them) and the other OpenRouter entries wait for a model-audit pass to
source their windows. `config_version` 81's migration moves only the exact shipped trigger;
existing model entries get their window by hand or by re-installing the bundle. FORK.md §45.

**Status (2026-12-11):** the model audit sourced 29 more windows: every routed entry, from
the smallest window among its OpenRouter hosts, and the home entries whose lab's page or own
OpenRouter host gives one (`docs/model-audit-log.md`). GPT-6.1 Terra, GPT-6 Luna, Gemini 3.5
Flash-Lite, Mistral Small 4, Kimi K3 and Qwen3.7 Plus have no source yet, and Haiku 5.5 stays
undeclared on purpose.

**Status (2026-12-31):** landed. The last six have a source: OpenAI's model pages (GPT-6.1
Terra and GPT-6 Luna, 1,050,000), Moonshot's pricing page (Kimi K3, 1,048,576), Alibaba's model
page (Qwen3.7 Plus, 1,000,000), Mistral's model page with its own OpenRouter host (Mistral
Small 4, 262,144) and Google's own OpenRouter host (Gemini 3.5 Flash-Lite, 1,048,576).
Compaction starts at 150,000 tokens at most, below the prompt sizes at which Terra (272K) and
Qwen3.7 Plus (256K) bill more. Haiku 5.5 is the one stock entry without a window, on purpose.

**A2. One measure of "full" for every route.** *Checked.* The ChatGPT-subscription
transport returns no `model_provider` tag (`H/models/openai_codex_provider.py:552-555`), so
on that route only the character estimate applies and compaction waits for about 128,000
characters of messages. The same config gives each vendor a different working memory.
FORK.md:5205-5207 still says the trigger counts messages only.

**Status (2026-12-08):** the FORK.md §45 correction landed with A1; the trigger compares the
reported whole-request total on every tagged route. The tag on the ChatGPT-subscription
transport is not built: without a window for that route, A1's 32,000 fallback compared
with the whole-request total would compact earlier than today. It waits on whether
the ChatGPT `/models` payload carries a window, and under which key, which the
[live checks](#the-live-checks-in-one-command) print.

**Status (2027-01-01):** landed. The live catalog gives `context_window` for all nine models,
272,000 or 500,000, and `max_context_window` 872,000, which is not used. Discovery stores the
first; with it compaction starts at 136,000 or 150,000 tokens, and a reply's reported total
counts, because its `model_provider` and the client's `ls_provider` both say `openai`. A model
without a window keeps the 32,000 fallback and the estimate. It takes effect at the next
**Refresh models**. FORK.md §41.

**A3. More than ten messages kept.** *Checked.* `keep` is 10 messages
(`config.example.yaml:4135-4138`), about five tool rounds. Keep by tokens, or raise it for
a large window.

**Status (2026-12-08):** landed in #191. The stock keep is 30,000 tokens, lowered to half
the lowest effective token trigger (16,000 on an unknown window, 5,059 on a synced 32K
entry), so a tokens keep can never cover the whole history and stop compaction; migration
81 moves only the exact shipped `messages: 10`, and only under a `tokens` trigger. FORK.md §45.

**A4. The summary is not cut in the middle.** *Checked.* The model sees the summary only
through `DurableContextMiddleware`, cut to 6,000 characters: the first 4,000, "...", the
last 1,995 (`H/agents/middlewares/durable_context_middleware.py:40`, `73-85`). The
summariser is not told the limit, and nothing caps the stored summary: up to about 7,800
tokens of it (half of `trim_tokens_to_summarize`) are carried whole into the next
compaction (`H/agents/middlewares/summarization_middleware.py:642-656`). A parameter table
in the middle vanishes silently. Raise the limit for a large window, or tell the
summariser what will be shown.

**Status (2026-12-08):** landed in #191. On a known window above 64K prompt tokens the
summary is shown whole up to 32,000 characters; small and unknown windows keep 6,000. The
summariser is not told a limit. FORK.md §62.

**A5. The skill's pages survive compaction.** *Checked.* Only a `SKILL.md` read is
captured, and it comes back as one line of name, description and path, under a heading
that says to re-read the file before applying it; `references/*.md` get no reminder at all
(`config.example.yaml:4154-4161`, `H/agents/middlewares/skill_context.py:216-225`). A full
re-read costs another 12,000 to 14,000 tokens against the same ceiling. Either list the
reference pages in the reminder, or keep the pages a design run has read. Roadmap item
69's loop card does part of this for local models.

**Status (2026-12-08):** landed in #204. The reminder lists the pages: a successful read
of any file under a skill's folder is recorded on that skill's line, and after compaction
the line ends `(pages read: references/openscad.md, ...)`. A page is named only once its
first read has left the request, so nothing changes before compaction (B1). Keeping the
pages was rejected (12,000 to 15,000 tokens on every later call with today's pages).
FORK.md §62.

**A6. The first requirements message is kept word for word.** *Checked in part.* Only the
latest user message survives verbatim
(`H/agents/middlewares/summarization_middleware.py:1079-1112`). In a design of several
turns the message with the dimensions is summarised away, and `spec.json` on disk becomes
the only exact record. Pin the design's first message, or have the brief name `spec.json`
as the record to re-read.

**Status (2026-12-08):** landed in #199: the design brief names
`/mnt/user-data/workspace/design/spec.json` (`constants.SPEC_FILE`, the file `cycle` reads
beside the model, checked against `SKILL.md`) to read with the newest `report.json` before
any change. The first message is not pinned: that would reverse
`_preserve_required_context`'s recorded decision (FORK.md §58).

**A7. History search for design runs.** *Checked.* `task_continuity` is off in the stock
config (`config.example.yaml:4094-4099`); switched on, it adds `task_note`,
`history_search` and `history_read`. Whether switching it on helps a design run was not
tested.

**Status (2026-12-08):** moved to roadmap item 69. Switched on for every run it breaks the
first critical check (a fresh Double Plus Ultracode request goes past
`FIXED_REQUEST_ALLOWANCE_TOKENS`) and adds about 770 tokens to every cloud request; design
runs alone need an extension hook that adds tools to one run, which does not exist; and
whether it helps needs item 69's bench. It is revisited there after A1, A3 and A4.

**Status (2027-01-01):** declined with item 69's other extras, under the roadmap's *Deliberately
not*. Since A1 and A4 a large window compacts at 150,000 tokens and the summary is shown whole,
and since A6 `spec.json` is the record the brief names. Revisit if a run forgets what was asked.

Roadmap item 70 (old tool results masked, not summarised) is written for 32K local models
and is off above a configured window, so it helps a cloud design run only if that window
is set to include it; it is not repeated in this list.

## B. What the model keeps of its own reasoning

**B1. The front of the conversation stops changing.** *Checked in part, with an offline
replay of the repository's own guard and registry functions on a scripted cadkit loop; no
live run.* Every Claude API model is built with a guarded client
(`H/models/factory.py:594-602`), and the guard acts for the models that keep their
thinking between tool steps: `claude-fable-5-1` and `claude-mythos-5-1` and later, and
Opus, Sonnet and Haiku from 5.5 on (`H/models/preserved_thinking.py:53`, `159`). Before
each request it leaves out the thinking of every earlier turn whose request prefix no
longer matches the one it was produced under, and keeps only the newest unbroken run
(`_kept_turns`, `124-146`). The guard is not the cause: without it the API would reject
the request with a 400 (Claude Fable 5.2) or, on the other models, reject it or bill the
stale reasoning (`5-8`). The cause is named in the module's own docstring (`8-20`): the
harness changes that prefix itself.

How it happens on a design run: the hidden durable-context message is inserted right after
the system messages (`H/agents/middlewares/durable_context_middleware.py:463-512`,
`H/agents/middlewares/message_utils.py:75-86`) and carries the artifact registry, listed
newest first (`H/tools/artifact_registry.py:480-520`). Every tool result whose text holds a
`/mnt/user-data/...` path adds an entry, even for a path already listed
(`H/agents/middlewares/artifact_capture_middleware.py:87-128`). cadkit prints such a path
after `render` (two entries with `--print-layout`: `S/scripts/cadkit.py:571`, `580`),
`views` (`842-844`), `spec`, `export`, `guide`, `study`, `testpiece` and `compare`; it
prints none after `check`, `print`, `calc`, `section` or `orient`. `write_file` and
`str_replace` add none (they return "OK"), but a read adds one entry per such path in the
file's text: nine for `SKILL.md`, four for `references/example.md`, two for
`references/openscad.md`; `glob` and `grep` add the paths they list. So the model loses
all its earlier thinking on the step after each render, each views result and each such
read, not on every step. Compaction rewrites the same block and does it again. Where
prompt caching is on, each change also empties the cache from that message onward; in
this repository only `ClaudeChatModel` sets cache breakpoints
(`H/models/claude_provider.py:165-166`), and the stock `ChatAnthropic` block sets none.

The fix: list the registry append-only, or at the tail of the request, in place of
newest-first at the front. The switch that exists today is
`tool_artifacts.inject_model_context: false` (`config.example.yaml:3126-3136`), which
removes the list from the model's view altogether. De-duplicating by path would not help a
render, since each one makes a new version folder. The guard leaves `claude-opus-5` and
`claude-sonnet-5` alone, so they are unaffected; the ChatGPT-subscription route replays
its reasoning as encrypted items (`H/models/subscription_providers.py:76-81`, `134-136`)
and is unaffected too. The roadmap's note under *Suggested order for 70–75* says a stable,
cacheable prefix already ships. That holds for the system prompt; the message placed right
after it is the part that changes, and that note is corrected when this lands.

**Status (2026-12-08):** landed in #200, by neither fix proposed above: appending inside
the front message still changes its bytes, and a tail block rebuilt per request is in every
turn's prefix and gone from the next request. The registry now lists only handles whose
reference no tool result in the request shows (`artifacts_out_of_view`), so a render, a
views result or a skill-page read leaves the message unchanged until compaction removes the
result; structured-only references are listed at once, as before. The other sources that
still change the front (compaction, a skill read, goal, task-note and ledger changes, a
listed handle's first use, the one-time system passages, request-only reminders at the
tail) are unchanged. Shown offline through the guarded Anthropic client; no live run. The
roadmap note is corrected. FORK.md §62.

**B2. A viewed render stays in the conversation.** *Checked in part.* `view_image` stores
only metadata and returns "Successfully read image"
(`H/tools/builtins/view_image_tool.py:314-318`). The pixels are added to the one model call
that follows each view round and never enter the thread
(`H/agents/middlewares/view_image_middleware.py:45-51`, `425-463`, `529-534`). That call
gets the newest four images viewed so far (`22`, `386-388`), so the second version's look
also carries the first version's pair. The calls after it (the read the write gate asks
for, the edit, the render) carry no picture. The files stay on disk and the model may view
them again, but nothing tells it the picture was there for one reply: not the tool's
description, the skill or the brief. On a model the guard acts for, each look also drops
all thinking kept so far, because the image message was part of that turn's prefix and is
gone from the next request (`H/models/preserved_thinking.py:135-139`). No test covers that
case.

The fix: store a viewed image as real message content, with a cap on how many are kept.
The cheaper half: say in the skill's step 5 that the picture is there for one reply, so
the model writes down what it saw.

**Status (2026-12-08):** the cheaper half landed in #195: step 5 says "Write down what
you saw; older pictures leave the conversation", which holds before and after the
middleware half, so it does not say "one reply". The middleware half is not in #195
(FORK.md §61).

**Status (2026-12-08):** the middleware half landed in #203, without writing the image
into state, which #4267 and #4138 forbid: a lead agent on a window above 64K of prompt (or
an unknown one) builds `ViewImageMiddleware(retain_viewed_images=True)`, which puts each
view round's image message back right after the round's results on every request, the same
bytes under a per-round id, while the newest whole rounds fit the existing four-image and
28 MiB caps; an older round is evicted whole. Small windows, subagents and the SDK keep the
one-call message. Shown offline through the guarded Anthropic client (both earlier turns'
thinking sent after a look; before, none); no live run. The cap stays four (whether to raise
it waits for item 69's bench), and a fallback chain's non-vision model now gets images on more
calls (open). The skill's step 5 sentence, the cheaper half, landed in #195. FORK.md §62.

**Status (2027-01-01):** both questions are closed. The cap stays four: that is both pictures of
the newest two versions, which is what comparing a fix needs. Older pictures stay on disk, more of
them would be billed on every later call, and item 69's bench cannot test it, because its arms
change only the brief. A text-only model of a fallback chain gets a note in place of each picture:
upstream's `fallbacks:` did that already, and the fork's `fallback:` chain does now. That chain
also sends the tools, which it never did, so a design run can use it at all. FORK.md §14.

**B3. Grok on the CLI proxy is sent its own reasoning back.** *Checked; the fix needs a
live check.* A Grok subscription has two routes. The CLI-proxy route keeps
`reasoning_content` for display and never sends it back
(`H/models/subscription_providers.py:181-188`, `212-219`); the Responses route replays
encrypted reasoning items (`154-158`, `222-253`). Which Grok models land on which route
comes from the live catalog (`H/models/subscriptions.py:481-487`), and whether the proxy
would accept its reasoning back was not established.

**Status (2026-12-08):** the offline half landed in #198; Grok's proxy stays display
only until the live check below. Sending `reasoning_content` back is now one class switch on
the shared base, `replay_reasoning_content` (`H/models/subscription_providers.py`): Kimi
turns it on and its own override keeps only its empty-content fix, so its payload is byte
for byte what it was; Grok's proxy and the Responses route keep it off. 0 tokens until it
turns on. FORK.md §41.

*Live check for B3:* the `B3` line of [the live checks](#the-live-checks-in-one-command). It
runs a two-step tool call on a Grok CLI-proxy reasoning model, looks for streamed
`reasoning_content`, and sends the follow-up with the switch on for that one question. A
refusal counts only when the same follow-up works without the field.
`test_grok_proxy_takes_its_reasoning_back_live` in `test_subscription_providers.py` asks the
same from a checkout, for a model you name in `GROK_SUBSCRIPTION_TEST_MODEL`.

**Status (2027-01-01):** nothing to switch on. The check found no saved model on the CLI proxy:
every model of the connected Grok plan runs on `api.x.ai`, where the encrypted reasoning
already goes back (B4). Whether the proxy takes `reasoning_content` stays unknown, so its
models keep it for display only.

**B4. Grok on an xAI key keeps its reasoning between tool calls.** *Checked; found on
2026-12-31, after the review.* The two direct entries, `xai-grok-4.7` and `xai-grok-4.3`,
called Chat Completions, which has no field for a Grok model's encrypted reasoning. A design
run therefore lost all of Grok's thinking at every tool call, and nothing showed it.

What xAI's own pages say, read on 2026-12-31:

- [Troubleshooting reasoning](https://docs.grok.com/developers/advanced-api-usage/troubleshooting-reasoning):
  a client that loses the reasoning between turns or tool calls still gets a 200, and the
  results can get worse. `/v1/chat/completions` cannot carry encrypted reasoning, so such a
  conversation belongs on `/v1/responses`. A client that keeps the history itself sends
  `store: false` and `include: ["reasoning.encrypted_content"]` on every request, and sends
  every output item back unchanged and in order. A shortened or edited item is refused with a
  400, "Could not decrypt the provided encrypted_content".
- [Best practices](https://docs.grok.com/developers/model-capabilities/text/best-practices):
  Chat Completions is deprecated, and sending the reasoning back improves multi-turn and agent
  work a great deal. `max_output_tokens` limits the visible output, not the reasoning.
- [Reasoning](https://docs.grok.com/developers/model-capabilities/text/reasoning): reasoning
  from another team's key may be ignored with a 200. On the Responses API the effort is
  `reasoning.effort`, with the values under F2.
- [The Responses reference](https://docs.grok.com/developers/rest-api-reference/inference/responses):
  `store` is true unless the request says otherwise, and a stored reply is kept for 30 days
  ([generate text](https://docs.grok.com/developers/model-capabilities/text/generate-text)).
  A tool result may be a list with text and images, so a render that a tool returns stays in
  its result; on Chat Completions DeerFlow has to move it to a user message.
- [Multi-turn caching](https://docs.grok.com/developers/advanced-api-usage/prompt-caching/multi-turn):
  earlier reasoning is part of the cached prompt, and a history that lost it is cached only up
  to that turn. What goes back is billed as input, usually at the cached rate
  ([comparison](https://docs.grok.com/developers/model-capabilities/text/comparison)).

Setting `use_responses_api: true`, `output_version: responses/v1`, `store: false` and `include`
on the old entries was tried first, over two turns through the model factory with a fake
transport. It does not do the job, for three reasons:

- **A streamed run loses the encrypted part.** xAI sends it only when the item is complete
  (`response.output_item.done`; seen in streams recorded from api.x.ai by the Vercel AI SDK).
  The pinned langchain-openai 1.2.1 reads the item when it is announced and ignores its end, so
  the next request holds an empty item. DeerFlow streams every run. A call that is not
  streamed works.
- **The thread can no longer change models.** LangChain stores such a reply as OpenAI-only
  content blocks. `ChatOllama` and Gemini raise an error on them, and the ChatGPT-plan client
  pastes them into the prompt as JSON.
- **A failed stream looks finished.** The same version skips the two events that report a
  failure inside a stream (`error` and `response.failed`), so half an answer passed as the
  whole one and nothing asked again. Chat Completions raises there.

**Status (2026-12-31):** landed, on xAI's documentation; no request has reached xAI yet.
Both entries use `PatchedChatGrok` (`H/models/patched_grok.py`), in `config.example.yaml`
and in the `make setup` bundle. It sets the four options itself, reads the encrypted part
when the item is complete, keeps a reply as plain text and tool calls, and keeps the
reasoning items beside it, where only Grok reads them. A thread can go from Grok to a local
model and back. If xAI refuses a request that holds such items (400 or 422, whatever it
says), the request is sent once more without them, which is what Chat Completions would have
got. A failure inside a stream is raised, so the usual retry applies.
`GrokResponsesSubscriptionChatModel` had all three faults, although it asked for the
encrypted reasoning, and shares the fix. Only the reasoning items go back exactly as they
came. The text and the calls go back without xAI's item ids and with the arguments written
as JSON again, and a reply goes back as reasoning, then text, then calls, also when Grok had
reasoned again after the text. Tests: `test_patched_grok.py`, and
`test_subscription_providers.py` with the recorded stream shape. FORK.md §41.

*An existing install* kept Chat Completions until config migration 87 (status of 2027-01-01
below). `openrouter-grok-4.7` is not changed.

*Live check for B4:* the `B4` line of [the live checks](#the-live-checks-in-one-command). It
makes one tool call on grok-4.7 through the entry's own client, streamed, and sends the
encrypted reasoning back with the result. It then sends a damaged copy, which xAI says it
refuses: only that refusal shows that the endpoint reads the items.

**Status (2027-01-01):** confirmed on the owner's server for grok-4.7: the reasoning was taken
back and the damaged copy refused. Config migration 87 moves a stock grok-4.7 or grok-4.3
entry that is already in `config.yaml` to `PatchedChatGrok` and adds the contract under F2; an
entry with effort, Responses or request options of its own stays as it is. A model added in
Settings → Models at `https://api.x.ai/v1` had the same fault and gets the same client.
Grok-4.3's replay was not asked. Tests: `test_config_upgrade_script.py` and
`test_managed_provider_presets.py`. FORK.md §41.

## C. What the model can see

**C1. ChatGPT-subscription models can see a render.** *Checked; the fix needs a live
check.* Every discovered ChatGPT-subscription model is stored with `supports_vision: False`
as a literal (`H/models/chatgpt_subscription_auth.py:61-68`), so `view_image` is never
offered (`H/tools/tools.py:297-299`). Flipping the flag alone makes things worse:
`_normalize_content` flattens every content block to text
(`H/models/openai_codex_provider.py:241-267`), so each render would be pasted into the
prompt as base64. The order is: build image input parts in the transport, confirm the
plan-token Responses endpoint accepts them, then set the flag from the catalog.

**Status (2026-12-08):** the transport half landed in #198; the flag waits for the live
check below. `ChatGPTSubscriptionChatModel` (the fork-owned
`H/models/subscription_providers.py`) sends the images in a user message as Responses
`input_image` parts, with `detail`, where it would have pasted each block's JSON into the
prompt; text-only content goes out byte for byte as before, and upstream's
`openai_codex_provider.py` is untouched. Discovered models keep `supports_vision: False`,
with a comment that points here, so nothing sends a ChatGPT model an image yet and the
change costs 0 tokens. FORK.md §41.

*Live check for C1:* the `C1` lines of [the live checks](#the-live-checks-in-one-command). It
sends a 64-pixel green square through `ChatGPTSubscriptionChatModel` and asks its colour, and
prints every key of the plan's `/models` items with what each image key says per model.

**Status (2026-12-31):** the flag is one name away. `discover_chatgpt_models` reads it through
`catalog_reads_images`, and `_VISION_KEYS` names no key for ChatGPT, so every model stays
`supports_vision: False` until the check has shown one.

**Status (2027-01-01):** landed. The plan's endpoint named the colour of the picture, and
`input_modalities` lists `image` for all nine models, so `_VISION_KEYS["chatgpt"]` names that
key. An image inside a tool result now goes out as an image part of the result, where the flag
alone would have pasted its base64 as text; OpenAI documents that form, and it was not part of
the check. It takes effect at the next **Refresh models**; `view_image`'s schema (about 155
tokens) then rides every request to these models. FORK.md §41.

**C2. Grok and Kimi vision rests on a key nobody has seen.** *Needs a live check.* A model
gets vision only when its catalog entry has a top-level `supports_image_in` or
`supports_vision` (`H/models/subscriptions.py:510-511`). No test catalog has either key,
and the one test that looks at the result asserts False
(`backend/tests/test_subscriptions.py:79-99`). If the live catalog names the capability
differently, every Grok-subscription model runs blind. Read one live catalog answer and
add a fixture for it.

**Status (2026-12-08):** no code: guessing more key names could offer `view_image` to an
endpoint that rejects images, failing every run after a look. The live-check steps landed
with C1's transport.

*Live check for C2:* the `C2` lines of [the live checks](#the-live-checks-in-one-command). It
reads the Grok CLI proxy's, xAI's and Kimi's model lists, prints their key names, and sends the
Grok proxy the same picture as C1.

**Status (2026-12-31):** `_catalog` reads the key through `catalog_reads_images`, fail-closed and
per provider: a flag must be literally true, a list of input types must hold `"image"`, and a
dotted name reaches into `_meta`. Which names count is unchanged until the check has shown one.

**Status (2027-01-01):** landed for Grok. The CLI proxy's catalog has no image key and no saved
model used the proxy, so `_VISION_KEYS["grok"]` is empty and a proxy model stays blind. A model
on `api.x.ai` reads images when xAI's `/language-models` lists `image` among its
`input_modalities`, as it did for all seven; `_probe_grok` reads that list on connect and on
**Refresh models**. An outage keeps the last answer, a refusal costs only the flags, and a name
that the list describes in two ways stays blind. No picture has gone to `api.x.ai` on the plan
yet; the form sent is the one xAI documents, and a GIF, which it does not read, goes as a note. Kimi was not connected, so its two names stay
unconfirmed. FORK.md §43.

**Status (2027-01-01, later):** two stock entries on a key were blind as well, and their vendors'
pages settle it without a request: DeepSeek V4.1 Flash and Qwen3.7 Plus now say
`supports_vision: true`, and DeepSeek V4 Pro keeps `false` (`docs/model-audit-log.md`). Kimi's key
is what is left of C2.

**C3. The section numbers go to every model.** *Checked.* `cadkit.py section --at` prints
each cut's area, holes and centres as text that stays in the thread, but in the
check-by-eye step the skill offers it only "Without `view_image`" (`S/SKILL.md:137-139`);
elsewhere it comes up only for measuring a hole (`S/references/elements.md:24-26`) and for
a stress calculation (`S/references/strength.md:98-100`). Offer it to vision models in
that step too.

**Status (2026-12-08):** landed in #195: step 5 sends every model to `cadkit.py section`
after the pictures, because its numbers stay in the conversation; without `view_image`
they are all the model sees (FORK.md §61).

**C4. A text-only model says it could not look, or asks one that can.** *Checked.* The
model is told to look (`S/scripts/cadkit.py:842-844`) and to report "Checks by eye"
(`S/SKILL.md:189`) whether or not it has pixels. A subagent on a vision model shares the
sandbox and could look and report (`H/tools/builtins/task_tool.py:1241-1267`); nothing in
the skill or the brief suggests it.

**Status (2026-12-08):** the report half landed in #195: *Checks by eye* is what the
images and `section` showed, or that the model could not look. The subagent half is
declined: the lead cannot tell which subagent models read images, so a delegation can be
wasted; `task` exists only in modes with subagents; and a line in the brief would cost
every design run and change item 69's `standard` brief. Revisit it when the brief or
`task` names the models that read images, which C5 may make possible (FORK.md §61).

**C5. The Designs page shows which models can see.** *Checked.* `/api/models` has no vision
field (`backend/app/gateway/routers/models.py:84-98`), so a model that cannot inspect its
render looks the same in the picker as one that can.

**Status (2026-12-08):** landed in #196: `/api/models` returns `supports_vision`, and
every picker row (the Designs page's included, through the composer's controls) ends its
second line with *reads images* for a model that has it (FORK.md §8). ChatGPT-plan
models stay unmarked until C1 sets their flag; Grok and Kimi follow the catalog key C2
is about.

**C6. A sketch or photo can be attached to a design.** *Checked; reopens a recorded
line.* A design prompt is text only, 1 to 8,000 characters (`X/actions.py:53`, `504-505`,
`517-523`; the page's box has the same limit, `U/page.js:446`), and the page has no file
input, paste or drop handler. A vendor's app accepts a drawing. Attaching a file means the
page puts it into the design conversation's uploads, and FORK.md §58 keeps a plugin page
to the outputs folder ("a page has no business with uploads or the workspace",
FORK.md:7293-7294), so this fix reopens that line and needs a host hook of its own.

**Status (2026-12-12):** landed. The owner removed that line. The page's Attach image button,
paste or drop stores up to four images in the design conversation's uploads through the
new write-only `threadUploads` hook (the chat composer's upload route), redrawing a photo
that is too large or of a type view_image cannot read as a 2048 px JPEG. The message
carries them as the chat's do (`additional_kwargs.files`), with one line asking the model
to look at each with view_image (FORK.md §58, *A sketch or photo, and a step limit per
design*).

## D. The picture the model looks at

**D1. A depth buffer and edges.** *Checked.* Each view in `shaded.png` is one matplotlib
`Poly3DCollection` holding every body, flat-shaded, sorted by depth per polygon with no
depth buffer and no edge lines (`S/scripts/cadkit.py:683-708`): four views in a 12 x 9
inch figure at 110 dpi, so 1320 x 990 pixels and about 660 x 495 per view including the
axes (`711-735`). The review re-created it on a two-body enclosure: faces shatter and
inner faces show through outer ones.

The user sees this picture as well, in two places: the Views tab lists it with the section
pictures, and each design's card in the list shows its top-left quarter, the iso view
(`U/files.js:234-271`, `U/style.js:44-50`). The Preview tab is separate and better: a WebGL
view of each body's STL, with edge lines (`U/viewer.js:16`, `37-58`, `183`). So the model
judges the shape from the worse of the two pictures the page has.

The fix: a render with a real depth buffer, edge or silhouette lines, and one view per
image or larger panels. Two routes, neither tried: OpenSCAD's own PNG export (it needs a
display or an off-screen context in the container), or a small z-buffer rasteriser in
Python over the meshes cadkit already loads. A new figure layout changes the card's crop
in the same change (FORK.md §58). `sections.png` is the more reliable of the two pictures
today and stays.

**Status (2026-12-08):** landed in #194: a numpy scanline depth buffer over the meshes
cadkit measured, with edges at body changes, folds over 30 degrees and depth steps, Lambert
shading, orthographic front, right and top views titled with their directions and a scale
bar per panel; `guide.pdf` and `study`'s `compare.png` draw the same picture. OpenSCAD's
PNG export was not used: it needs a display in 2021.01 and a new `subprocess` call. The
image keeps 1320 x 990 in four quarters with the iso view top-left, so the card's crop
needed no change. On the review's enclosure the four views take 0.7 s instead of 6.8 s
(FORK.md §61).

## E. The tool the model is told to use

**E1. A B-rep body where OpenSCAD cannot make the shape.** *Checked; the owner's decision.*
This reopens *Deliberately not on this roadmap → CadQuery or build123d as the language the
model writes*, which accepted "no true fillets or chamfers, meshes rather than an exact
solid". It is listed because the review found it to be the largest single difference in
what the model is allowed to do, not because that decision was wrong for local models.

What the review established: CadQuery 2.7.0 and its kernel are already in the image and
importable from the first command (`docker/sandbox-cad/requirements.txt:6-11`), so "cannot
use B-rep" is an instruction, not a technical limit. `cadkit.py render` takes only a
`.scad` (`S/scripts/cadkit.py:3296`), and the skill allows CadQuery only for one opt-in
export (`S/SKILL.md:176-180`).

A narrow form that keeps the decision's reason (every check runs on the OpenSCAD meshes):
a body that needs a fillet, a loft or a shell may be built in CadQuery, written as an STL,
and brought into `model.scad` with `import()`. The include rule bans only files "you did
not write in this conversation" (`S/SKILL.md:84-85`), so a file the model wrote is allowed,
and the skill's OpenSCAD page already has one body `import()` another's STL
(`S/references/openscad.md:135-139`). Not tried. build123d would need an image rebuild and
cannot share the kernel, as that entry already says.

**Status (2026-12-11):** decided. The owner allowed CadQuery, and roadmap item 80 makes it
a design language of its own rather than this narrow form: the language is picked on **New
design** and fixed for the design's life, because one design's versions come from one
working file, and an imported CadQuery STL splits that file's parameters and goes stale
when its script is not run again before `cycle`. build123d stays declined. cadkit takes a
CadQuery `model.py` since item 80's third step: each body built in a child `python3`, its
exact STEP kept by `export` (FORK.md §58).

**E2. A current OpenSCAD.** *Checked in part.* The image installs Ubuntu's OpenSCAD
(`docker/sandbox-cad/Dockerfile:18-21`), which the skill's own page gives as 2021.01
(`S/references/openscad.md:4`). `_openscad_flags` already adds `--backend=manifold` when
the build offers it (`S/scripts/cadkit.py:425-432`); 2021.01 does not, so every render is
CGAL, one process per body with a limit of 600 seconds each, and a second pass over the
made bodies with `--print-layout`. A current build is an image change, and the size change
is stated with it. The speed gain was not measured here, and the image could not be run
for this review.

**Status (2026-12-09):** not built. Neither Ubuntu 22.04 nor 24.04 packages anything newer
than 2021.01, and OpenSCAD has no stable release after it: on 2026-12-09 the newest tags are
`openscad-2026.11-RC0` and `-RC1`. The plan is the release AppImage pinned by URL and
sha256 and extracted at build time, then every OpenSCAD claim in the skill re-run and every
quoted line in `example.md` regenerated inside the built image, with the image's size
measured before and after. It waits for that release, or the owner's choice to pin the
release candidate, and for a host with Docker: the environment of these changes had no
Docker daemon, and its proxy refused files.openscad.org. CI's *Sandbox CAD Image* check
builds the image and runs `smoke.sh` on the pull request, but `smoke.sh` checks exit statuses
and the files each step writes, so it neither regenerates `example.md` nor measures the image.

**Status (2026-12-31):** still not built, and the recommendation is to wait for the release. No
stable release follows 2021.01: the newest GitHub release is the pre-release
`openscad-2026.11-RC1` (15 December), and `openscad-2026.12-RC2` was tagged on 30 December with
no files yet, so RC1 is about to be replaced and the final version will be 2026.12 or later.
What a pin would take, read from RC1's files without running them:

- **The download.** GitHub mirrors the files, so files.openscad.org is not needed:
  `https://github.com/openscad/openscad/releases/download/openscad-2026.11-RC1/OpenSCAD-2026.11-RC1-x86_64.AppImage`,
  84,175,352 bytes, sha256
  `da0af79fc39b76f6e754c91b9a361d2b91658ea5af4d938e23e060368ec929e3` (computed here, and the
  same in the release's `.sha256` file). There is no Debian package and no arm64 build. It is
  built on Ubuntu 22.04, the CAD image's own base, and needs glibc 2.34.
- **The Dockerfile.** `openscad` leaves the apt list; the AppImage is fetched, held to its hash
  like SolidCraft's archive and unpacked with `--appimage-extract` (a build has no FUSE) to
  `/opt/openscad`, with a link in `/usr/local/bin`. It leaves out the GL, EGL, X, fontconfig,
  freetype, harfbuzz and gmp libraries that apt's `openscad` pulled in, so those are named in the
  apt list. BOSL2 goes to the unpacked `usr/share/openscad/libraries`, the folder this build
  searches, and `test_sandbox_cad_image.py` pins the old path. Unpacked it is 294 MB (it carries
  Qt 6 and a Python), before what apt's version frees.
- **cadkit.** `_openscad_flags` finds `--backend` by itself, and every warning in
  `DEFECT_WARNING` is still in RC1's program, word for word.
- **The skill.** `references/openscad.md` and `bosl2.md` name 2021.01, and `example.md` quotes its
  output, so all three are re-run in the built image.

The risk is in designs that exist already. RC1's own notes list changed results: a
`rotate_extrude` with an angle now starts at 0 instead of 180 degrees, an extra comma is an
error, and new names (`object`, `fill`, `textmetrics`) are built in. A saved design rendered
again can therefore change, and a release candidate can still change under the pin.

**Status (2027-01-01):** landed. The owner chose the release candidate, and its files for
2026.12-RC2 were out. The image installs that AppImage as planned above, held to its SHA-256,
without the Python and the headers it carries (147 MB that no render opens). The plan missed
one library: the base image's own `libexpat1` is too old for the AppImage, so the apt list
names it, which updates it. Old and new image were built and compared with 2 GiB and 2 CPUs:

| | OpenSCAD 2021.01 | 2026.12-RC2 |
|---|---|---|
| Image, as `docker images` counts it | 15.55 GB | 15.81 GB |
| `smoke.sh` | 85 s | 70 s |
| A plate of 247 holes | 38.3 s, 272 MB | 0.19 s, 111 MB |
| A chain of 36 hulls of spheres | 45.2 s, 401 MB | 0.37 s, 113 MB |
| Twelve spheres cut from a sphere, `$fn = 100` | 128 s, 1577 MB | 0.46 s, 171 MB |
| A BOSL2 herringbone gear, 24 teeth | 5.5 s, 292 MB | 0.34 s, 127 MB |
| A BOSL2 thread, M40 x 100 mm | 18.7 s, 859 MB | 0.78 s, 260 MB |
| 60 hulls of spheres, `$fn = 100` | killed at 1.9 GB after 45 s | 3.5 s, 542 MB |
| The ten bodies of `make cad-bench` | 22.0 s | 1.5 s |
| 160 documented BOSL2 examples: closed solids, time | 136, 1169 s | 152, 214 s |

Volumes, sizes and shells agree except where a meaning changed. Three things needed a change in
`cadkit.py` as well (FORK.md §61): the Manifold backend leaves triangles that enclose nothing
where surfaces meet, which made cadkit call 141 of 150 sound plates open (E8); the warning for a
misspelt argument has new words (the 2026-12-31 status was wrong that every warning is the same);
and OpenSCAD, the old one too, leaves out a shape it cannot build and exits 0, which now fails the
render. Still slow is a `minkowski` of a body with round holes or a curved hollow, from 16 s to
over 110 s. Every OpenSCAD statement and quoted line of the skill was run again in the new image.
FORK.md §58 lists what changes when a saved design is rendered again.

**E3. Threads, gears and hardware.** Covered by roadmap item 77; no library is allowed
(`S/SKILL.md:84-85`), so they are hand-built from formulas today.

**Status (2026-12-08):** moved to roadmap item 77 (`cadkit.py hardware`, `coupon`, and
library-free thread and gear modules), as item 79's *Done when* allows. Item 79 changes
nothing for it.

**Status (2026-12-11):** the owner allowed a library. Threads and gears moved on to roadmap
item 80, which installs BOSL2 in the CAD image for OpenSCAD designs; item 77 keeps the
hardware holes and the coupon.

**Status (2026-12-11, later):** item 77 landed (`cadkit.py hardware`, `coupon`, `robust`,
the attempt ledger and `waivers.json`; FORK.md §61), and item 80 landed with BOSL2. E3 is
closed.

**E4. One command for the check cycle.** *Checked.* Before a first version counts as
checked the model runs 7 commands, writes 2 side files, makes 2 `view_image` calls and
reads 4 to 7 skill pages; every fix repeats 6 commands and 2 views (`S/SKILL.md:157-158`).
At roughly 10 turns a cycle that is what spends the step budget (G1) and fills the window
(A1). A `cadkit.py cycle` that runs parse, render, spec, check, views and print and prints
one report cuts a cycle to about three turns. Roadmap item 78 already moves the parse pass
into `render`; this goes further in the same direction as FORK.md §61.

**Status (2026-12-08):** landed in #194 as `cadkit.py cycle`: render with the print
layout, then spec, check with stability, views and print on the new version, a header per
stage, one verdict line and the worst stage's exit status; the skill and the design brief
run it. Correction: item 78 is not built, so `render` does not run the parse pass, and
`cycle` leaves it out too, because running it needs a new `subprocess` call the waiver
order cannot allow; the parse stays its own command before `cycle`. A fix is about four
turns, not three (FORK.md §58, §61).

**Status (2026-12-11):** the parse pass landed with item 78. `render`, and so `cycle`, runs
OpenSCAD's `.csg` evaluation first, and again with `layout="print"` when the model has a
`layout`; a parse error or a failed `assert()` exits 2 with no version folder. The skill no
longer asks for a separate parse, so a fix is back to about three turns (FORK.md §61).

**E5. The concept question does not block the first version.** *Checked.* For anything
that moves or carries load the skill has the model settle the concept before any code
and, when two or three mechanisms differ in a way the user would care about, offer them
and ask the user to pick (`S/SKILL.md:58-63`); step 1 of its loop ends with "the user's
pick" (`20`), so a first turn can end with a question and no part. Let the model state its
pick and build it, and offer the others in the report. See H1 and H2 for why the question
is easy to miss, or is not waited for.

**Status (2026-12-08):** landed in #195: step 1 builds the mechanism the numbers favour,
ends the turn with the others, one line each, and asks its questions after the draft; the
skill's description, its loop and the CAD guide say the same (FORK.md §61).

**E6. How to round an edge.** *Checked.* The skill never shows how to round an edge in
OpenSCAD. Its mentions of chamfers and fillets are a 0.5 mm bed-edge chamfer "not a fillet"
(`S/references/fdm.md:45-46`), a 45 degree chamfer under a ledge (`43-44`,
`S/references/checks.md:182-183`), entry chamfers, a root fillet for strength, and a limit
on fillet size on the CadQuery page, which covers only the opt-in STEP
(`S/references/cadquery.md:25-27`). Neither worked example rounds an edge: one is a box and
lid made of cubes (`S/references/example.md:30-41`), the other a knob turned from a
straight-sided profile with `rotate_extrude()` and cut with cylinders (`136-142`). The
skill warns that `minkowski` and a `hull` of many parts are slow and says to prefer
`offset` on 2D shapes (`S/references/openscad.md:132-134`), but never shows `offset`
rounding a corner, so the text steers every model toward boxy parts. Add an idiom for
rounded edges that renders fast, and one worked example that uses it.

**Status (2026-12-08):** landed in #195: `openscad.md` shows
`offset(r = r) offset(delta = -r)` (8,492 of its 8,500 bytes, cap unchanged), and
`example.md` ends with a tray rounded that way, which renders in 0.1 s on OpenSCAD 2021.01;
an end-to-end test renders it, and `smoke.sh` does in the image (FORK.md §61).

**E7. The general prompt stops arguing with the brief.** *Checked in part.* A design run
gets the whole lead prompt with the brief appended (`X/middleware.py:146-157`). Two of
that prompt's lines pull against the brief. For scripts and commands it says to prefer
relative paths and to avoid hardcoding `/mnt/user-data/...` "when a relative path from the
workspace is enough" (`H/agents/lead_agent/prompt.py:1236-1237`), where the brief demands
absolute paths only (`X/notes.py:28`). It says "Keep it short ... no closing recap"
(`752`), where the brief ends every turn with what changed, which checks pass and what is
left (`X/notes.py:33`). Two more pull against the work, not the brief: "Think concisely"
(`712`), and "Call independent tools in parallel" (`777`), which the write gate blocks
when two calls in one turn edit the same file (G3). Roadmap item 37 (model-aware system
prompts) is the natural home.

**Status (2026-12-08):** the path clause landed in #199: the brief's absolute paths
hold "in scripts too, whatever the general instructions prefer", after the lead prompt's
relative-path lines. "Think concisely" moves to roadmap item 37 (model-aware prompts); the
parallel calls were G3's (#193: a same-turn edit it blocks goes through next turn without
a read); "no closing recap" is not a conflict, because the brief's end-of-turn report,
appended last, asks for a status, not a recap of the answer.

**E8. A rounded CadQuery body is a closed solid.** *Checked; found on 2027-01-01, not in the
review.* `render` called a correct CadQuery body `NOT A CLOSED SOLID` when three fillets meet at
a corner (`box(30, 20, 10).edges().fillet(2)`), and the same for a sphere, a cone and a domed
cut. `render` then exited 1, `check --stability` had no weight for the body and `export` failed
its exact STEP, which tells the model to rebuild a part that is right, or to drop the fillet. In 12
random sizes each of an all-edge fillet, a top fillet, a filleted shell, a sphere, a half sphere, a cone
and a revolved dome, all 84 were refused; so were 10 of 12 boxes with a round pocket.

The cause is in the STL. OpenCASCADE writes triangles at the pole of a sphere patch or the tip of
a cone whose two corners become one point in the file's 32-bit numbers, and a reader that joins
equal points counts each as an open shell. OpenSCAD's Manifold backend (E2) has the same fault
where a hole cut in 2D meets its chamfer cut in 3D, and adds pairs of equal flat triangles that
face each other.

**Status (2027-01-01):** landed. `render` takes such triangles out of each STL it makes, and every
later command reads the file without them. In the same 144 CadQuery bodies none is open any more.
Of 169 OpenSCAD models whose STL was open on 2026.12-RC2, 166 are closed; the other three have
surfaces that share an edge. OpenSCAD 2021.01's files stay as they were. Two facing
triangles that cover an area are a wall of no thickness, a fault of the model, so they stay and
`render` still reports them. A version rendered earlier keeps its old message until the next
render. FORK.md §61.

## F. How hard the model thinks, and how much it may write

**F1. Claude on the API is sent an effort.** *Checked.* No `effort` reaches the Anthropic
client in any mode (`H/models/factory.py:653-669`); a test pins it
(`backend/tests/test_sync_api_key_models.py:287`). The API default therefore applies:
high on most current models, medium on Opus 5.5 and Haiku 5.5 (Anthropic's API reference
as bundled with the `claude-api` skill, read 2026-12-08). The client has the field and the
managed-model contract accepts `effort` and `output_config.effort`
(`H/config/managed_models.py:103`), so the fix is to declare the contract on the stock
blocks and map the modes to it.

The pin has a recorded reason: Opus 5 and Haiku 5.5 accept `thinking: {type: disabled}`
only at effort `high` or below, so sending no effort keeps Flash legal
(`config.example.yaml:366-371`). The mode map must send `high` or lower, or nothing,
wherever thinking is disabled, and the pinned test changes with it. It costs output tokens
on a paid model; the spend caps stand.

**Status (2026-12-08):** landed in #201, in part. `reasoning.effort.max_without_thinking`
lowers a request above it while thinking is off, in the shared policy so the effort
recorded is the effort sent; a contract whose values include `xhigh` gets the ladder
Reasoning `medium`, Pro `high`, Ultra and the modes built on it `xhigh` (`max` by hand
only), and `effortForSelection` gives a contract model with no remembered effort its
mode's rung at the seven places a stored effort is resolved. The stock Claude contracts,
the wizard bundle, the comments and their migration came with #202 (F7, F8). FORK.md
§62.

**Status (2026-12-08):** landed in #202: the rest. The six stock Claude blocks in
`config.example.yaml` and the `make setup` bundle declare
`reasoning: {thinking: optional, dialect: anthropic, effort: {path: effort, values: [low,
medium, high, xhigh, max], aliases: {minimal: low}}}`, with no default, so a caller that
chooses no effort still sends none; Opus 5 and Haiku 5.5 add
`max_without_thinking: high`. The old pin (no effort on these blocks) is replaced by
`test_anthropic_entries_declare_the_effort_contract` and
`test_stock_claude_blocks_send_the_requested_effort`, which builds each block and reads
`output_config.effort` off the client. Migration 82 (`config_version` 82) inserts the
contract into an existing install's stock blocks, active or commented between the key
markers, and keeps the operator's own comments, rewording only the shipped ones that said
no effort is sent. FORK.md §62.

**F2. A higher mode buys more reasoning.** *Checked.* Reasoning, Pro and Ultra send the
same model parameters on Claude and Grok; only plan mode and subagents differ. On a
ChatGPT-subscription model Ultra stops at "high" even when the catalog lists "xhigh"
(`frontend/src/core/models/reasoning.ts:29-39`,
`frontend/src/core/threads/run-context.ts:51-66`).

**Status (2026-12-08):** the ChatGPT half landed in #201 with F1's ladder: on a catalog
that lists `xhigh`, Ultra, Democracy and both Ultracodes send `xhigh`, Pro `high` and
Reasoning `medium` (`reasoning.test.ts`, and on the wire
`test_subscription_providers.py`). The Grok half is blocked on a live check of
api.x.ai: which `reasoning_effort` values grok-4.7 and grok-4.3 accept, if any.

**Status (2026-12-31):** xAI's reasoning page (docs.grok.com, read that day) names them: grok-4.7
takes `low`, `medium`, `high` and `xhigh`, starts at `high` and refuses `none` with a 400;
grok-4.3 takes `none`, `low` and `medium` and starts at `low`. For grok-4.3 the page is not
consistent: its text gives `high` to grok-4.5 and later, while the model data inside the same
page lists `high` and `xhigh` for grok-4.3 too. The `F2` lines of
[the live checks](#the-live-checks-in-one-command) settle it on the owner's account. Until then
both blocks send no effort, so every mode runs at xAI's default. If the answer matches the text,
the blocks gain these contracts, tried offline through the model factory; if grok-4.3 accepts
`high` and `xhigh`, they join its `values` and leave its `aliases`, and `max` maps to `xhigh`:

```yaml
# xai-grok-4.7: Flash low, Reasoning medium, Pro high, Ultra xhigh; high when nothing is asked
reasoning:
  thinking: required
  dialect: none
  effort:
    values: [low, medium, high, xhigh]
    default: high
    aliases: {minimal: low, max: xhigh}

# xai-grok-4.3: none with thinking off, else low or medium; a mode that asks for more gets medium
reasoning:
  thinking: optional
  dialect: none
  effort:
    values: [none, low, medium]
    default: low
    aliases: {minimal: low, high: medium, xhigh: medium, max: medium}
when_thinking_enabled:
  reasoning_effort: medium
when_thinking_disabled:
  reasoning_effort: none
```

Today's default on grok-4.7 is `high`, so with the contract Flash and Reasoning would think less
than now, and Ultra more. Since B4 both entries call the Responses API; the same contracts reach
it as `reasoning.effort` (tried offline). The `F2` lines still ask Chat Completions, and xAI
documents the same values for both.

**Status (2026-12-08):** the Claude half landed in #202 with F1's stock contracts: the
six stock Claude blocks send Flash `low`, Reasoning `medium`, Pro `high` and Ultra `xhigh`
as `output_config.effort`, where every mode ran at the API default before
(`test_stock_claude_blocks_send_the_requested_effort`).

**Status (2027-01-01):** the Grok half landed. api.x.ai took `low`, `medium`, `high` and `xhigh`
on grok-4.7 and refused `none`; grok-4.3 took all five; a made-up value was refused on both. Both
blocks declare those values, so grok-4.3 has `high` and `xhigh` in `values`, not in `aliases` as
sketched above. Both send Reasoning `medium`, Pro `high` and Ultra `xhigh`. Flash is `none` on
grok-4.3 and becomes Reasoning on grok-4.7. A title, summary or memory call sends `high` on
grok-4.7 and `none` on grok-4.3. Migration 87 adds the contracts to an existing install.
The check asked Chat Completions; the entries send the value as `reasoning.effort` on the
Responses API, which xAI documents for both models. Accepted does not mean different: the text of
xAI's page describes only `none`, `low` and `medium` for grok-4.3, while its model data lists all
five (`test_patched_grok.py::test_each_mode_sends_its_effort_from_the_stock_entry`). FORK.md §41.

**Status (2027-01-01):** landed for the Grok plan. Asked over Chat Completions, the grant took
`low`, `medium`, `high` and `xhigh` on grok-4.7 and refused `none`; on grok-4.3 it took all five.
The plan's models get their contract from the efforts that xAI's `/language-models` names for
each, whose values the check did not print. With the values above, Flash sends `low` to grok-4.7
when a client asks for it (the chat does not offer Flash there) and `none` to grok-4.3;
Reasoning sends `medium`, Pro `high` and Ultra `xhigh`. So grok-4.7 thinks less than before in
Reasoning, where it ran at `high`, and grok-4.3 more, where it ran at `low`. A model listed
without `xhigh` sends `low`, `medium` and `high` in those modes, so grok-4.5 also thinks less in
Pro. A multi-agent model gets no contract, because its effort is a number of agents.
FORK.md §43.

**F3. Flash does not stick to new designs.** *Checked.* A new design copies the last
choice (`X/store.py:193`, `U/page.js:1365-1369`), so one Flash run starts later designs in
Flash: thinking disabled on `claude-opus-5`, `claude-sonnet-5` and `claude-haiku-5-5`,
effort none on a ChatGPT model that lists it.

**Status (2026-12-08):** landed in #199: `Store.create_design` drops Flash's mode and
effort from a new design's start, from the page's choice and from the most recent alike,
and keeps the model and subagent model; the page then opens the model's default mode. No
bundle rebuild.

**F4. The recorded effort is the one sent.** *Checked.* A Claude run in Pro is stored and
logged as "medium" though nothing is sent (`X/actions.py:209-211`,
`H/agents/lead_agent/agent.py:1167-1171`). The design traces are kept for distillation, so
the label matters.

**Status (2026-12-08):** landed in two halves. The extension half (#199): each logged
call's `model` in `cad-design.trace/1` carries the `effort` its chat model was built with,
and none when it has none. The harness half (#201): the "Create Agent" log, the run
metadata and the assembly descriptor record the resolved effort, `null` for a model without
effort control, while the factory still gets the raw request (FORK.md §62).

**F5. "None" picked by hand is not turned into "medium"** on a ChatGPT-subscription model
in a thinking mode (`H/models/factory.py:696-701`). *Checked.*

**Status (2026-12-08):** landed in #201. For a declared contract the Codex block sends
the resolved effort as chosen, `none` included; thinking off still forces `none`, and a
legacy Codex profile keeps its filter and `medium` fallback (FORK.md §41).

**F6. A Claude model added in Settings → Models** gets `max_tokens` 4096 unless the form's
maximum output tokens field is filled in, and thinking "unsupported" for every id but
three Claude 4 and 4.5 ids (`H/config/managed_model_providers.py:39`, `110-112`).
*Checked; outside the stock config.*

**Status (2026-12-08):** landed in #202. The six current Claude ids get vision,
`max_tokens` 64,000 (the form's field still wins), adaptive summarized thinking and the
stock blocks' effort contract. Fable 5.2, Opus 5.5 and Sonnet 5.5 are `required` there,
because the connection probe forces a tool choice on any model that is not and these
three reject it; Opus 5, Sonnet 5 and Haiku 5.5 are `optional`, with Opus 5 and Haiku
5.5 capped at `high` while thinking is off. The three Claude 4 and 4.5 ids keep their
preset (`test_managed_provider_presets.py`). FORK.md §62.

**F7. The direct OpenAI key block sends no effort** (`config.example.yaml:853-925`).
*Checked.*

**Status (2026-12-08):** landed in #202. The four direct GPT-6 blocks and the
`make setup` bundle carry the Settings → Models preset's contract,
`_capabilities("openai", id)`: Astra and Sol always reason, at `medium` unless the mode
picks another effort; Terra and Luna can turn reasoning off, which sends
`reasoning_effort: none`. `test_direct_gpt6_entries_declare_the_managed_preset_contract`
holds the blocks to the preset; migration 82 moves existing installs. FORK.md §62.

**F8. A larger output limit.** *Checked in part.* Most stock key blocks set
`max_tokens: 32000` (for example `config.example.yaml:383`, `407`, `862`, `945`); six
smaller ones set 16,000 (`655`, `730`, `778`, `814`, `916`, `961`). The limit is shared by
the thinking and the file write of one turn. A turn that ends on the limit has its tool
calls removed and a notice put in their place, and the run ends there: the file that turn
was writing is never written and no new version is rendered, though versions rendered
earlier in the run stay
(`H/agents/middlewares/model_length_finish_reason_middleware.py:165-192`). How often a
design turn reaches it was not measured. It ties to F1: the bundled reference asks for at
least 64,000 at the two highest effort levels.

**Status (2026-12-08):** landed in #202 for the six direct Claude blocks only: their
`max_tokens` is 64,000 in `config.example.yaml`, the `make setup` bundle and the managed
Claude presets, since they now take `xhigh` and `max`. Migration 82 moves a block that
still holds the shipped 32,000; a limit the operator chose stays. The other stock blocks
keep their limits; `test_claude_blocks_that_offer_xhigh_allow_64000_output` pins the six
blocks' 64,000. FORK.md §62.

## G. How long a run may go, and what stops it

**G1. The step budget counts turns.** *Checked in part.* A design run gets 1,000 graph
steps (`X/actions.py:52`, `522`; `config.example.yaml:222-229`). By a static count of the
lead chain one model turn costs 16 to 20 steps, so a message buys 50 to 60 tool-calling
turns: the first version and about four fix cycles before "The run stopped at its step
limit" (`H/runtime/runs/worker.py:382`, `2051-2068`). The graph was not run to confirm the
count. E4 cuts the turns a cycle needs to about a third; the other lever is a budget
counted in turns.

**Status (2026-12-08):** docs landed in #199, measured with
`turn_budget.count_turn_steps` on the stock lead chain: a turn costs 16 steps in Flash and
Reasoning, 18 in the chat's Pro and 19 in its Ultra and Ultracode, plus 13 a message (15
with plan mode), so 1000 steps buy at most about 61, 54 and 51 turns; with G5 a Pro design
run gets 61 and an Ultra or Plus Ultracode one 58. `config.example.yaml` and the guide said
a step was an LLM call or a round of tool calls; both now give these figures. A larger
budget stays the owner's cost decision, after E4 and a count of `recursion_capped` design
runs.

**Status (2026-12-12):** landed as a per-design choice. New design takes a step limit,
from 20 to the server's `max_recursion_limit` (projected to plugins as
`HostPolicySnapshot.max_recursion_limit`, extension API 0.2.19), shown as about steps / 16.5
model turns; the design's bar changes it for its next runs. The default stays 1000. A
budget counted in turns would need a counter the host does not have; the step limit is the
one the host enforces.

**G2. A bash edit counts as progress.** *Checked, with a replay of the detector.* Only
`write_file` and `str_replace` re-arm the loop counters
(`H/agents/middlewares/loop_detection_middleware.py:118`, `602-607`). A model that edits
`model.scad` with `sed` or a heredoc repeats byte-identical cadkit commands and is told to
"wrap up now" at its third to fifth version (`266-282`), and a model that obeys stops with
checks unrun. With the file tools 40 cycles replayed without a warning. The cheap fix is
one line in the brief naming the edit tool; the full fix counts a changed file, or
cadkit's `since v<N>` line, as progress.

**Status (2026-12-08):** the brief line landed in #199 ("Edit … in place with
str_replace, not bash"), tied to the detector's `_WORKSPACE_EDIT_TOOLS` by a test. The
full fix was not taken: the detector sees only the model's message, and FORK.md §42 keeps
bash edits out of progress on purpose.

**G3. The write gate stops blocking the model's own writes.** *Checked.* A write needs a
`read_file` of the current file first
(`H/agents/middlewares/read_before_write_middleware.py:70-71`, `412`). A ranged read is
enough (`482`), but: a write never refreshes the mark, so the first fix after the model's
own `write_file` is blocked; of several edits to one file in one turn only one lands and
the rest are blocked (`backend/tests/test_read_before_write_middleware.py:378`), although
the lead prompt asks for parallel calls; `cat` or `grep` does not open the gate; and
`str_replace`'s description does not mention ranged reads. Let a successful write stamp
the mark, and say "a ranged read is enough" where the model will read it. The gate's
check that the file changed since it was read is the part to keep.

**Status (2026-12-08):** landed in #193: a successful overwrite or `str_replace` stamps
the version it wrote, an edit's mark counts only while the read or overwrite it was made
on is still in the messages, and an append never stamps. Both full tool descriptions now
say a ranged read is enough and the model's own edits keep it current, in shorter text; the
short `str_replace` form a 32K model gets ends before that clause, as before. Of two
edits to one file in one turn only the first still lands, but the other goes through next
turn without a read; `cat` and `grep` still do not open the gate (FORK.md §62).

**G4. Room to render.** *Checked in part.* The container has 2 GB and 2 CPUs by default
(`H/community/aio_sandbox/local_backend.py:265-266`). A body may take 600 seconds
(`S/scripts/cadkit.py:3300`), bodies render one after another, and the skill's own render
command adds `--print-layout`, which renders each made body a second time (`S/SKILL.md:92`,
`S/scripts/cadkit.py:563-566`). One bash call gets 1,800 seconds in the sandbox section the
toggle script writes for container mode (`scripts/sandbox_toggle.py:271`; without that
line the default is 600). So four slow renders, which is two bodies with `--print-layout`
or four without, can hit the bash deadline before any body hits its own. The model then
sees only "Command timed out after 1800 seconds and was terminated", and the new version
folder has no report. When one body passes 600 seconds and the command survives, the error
says "lower $fn or simplify", which teaches the model to drop fillets. E2 comes first;
then limits for the CAD image, and bodies rendered side by side. No render was run.

**Status (2026-12-08):** partly landed in #194: bodies render side by side, as many as
the container's CPU quota allows (2 by default, at most 4, one with Manifold), a body the
memory cap kills is rendered again alone, the timeout message says to keep the feature,
and `cycle` prints and flushes each stage, so a shell timeout keeps what finished. The
CAD image's own memory and CPU limits wait for E2 and a render measured in the image
(FORK.md §61).

**Status (2027-01-01):** the limits half is declined; the image keeps the 2 GiB and 2 CPUs of
every sandbox. Measured in the image, the services that start with the container take
0.55 GB of the 2, and OpenSCAD 2026.12-RC2 needs little of the rest:

| Body | Triangles | 2 GB, 2 CPUs | 4 GB, 4 CPUs |
|---|---|---|---|
| 60 hulls of spheres, `$fn = 100` | 49,500 | 5.6 s, 549 MB | 11.3 s, 552 MB |
| Twelve spheres cut from a sphere, `$fn = 180` | 182,600 | 3.7 s, 455 MB | 4.7 s, 429 MB |
| A plate of 897 holes, `$fn = 100` | 362,400 | 8.7 s, 468 MB | 8.3 s, 464 MB |
| A `minkowski` of an open box with 28 holes | 86,200 | 29 s, 686 MB | 27 s, 641 MB |
| A knurl of 144 twisted cuts, `$fn = 180` | 1,746,000 | killed after 30 s | 106 s, 2738 MB |

The host was busy, so seconds vary; the processor time was the same with 2 and 4 CPUs, which is
why more CPUs buy nothing. Only the knurl needs more memory, and a lower `$fn` is its way out.
The old program was worse off with more: the hulls were not done after 240 s with 6 GB, at
5.6 GB. Two other steps come closer to the cap. A STEP export of a
52,000-triangle body took 1.3 GB and 364 s, so one near its limit of 60,000 needs
`DEER_FLOW_SANDBOX_MEMORY=4g`, as the guide says. The other was `print`.

`print` casts 3,000 rays to find thin walls, and trimesh did that through `rtree`, with lists of
candidates that grow with the mesh. With the services on it was killed for a 40 mm M8 bolt at
`$fn = 48` (12,700 triangles), a ball at `$fn = 128` (16,400), a ball with twelve dents at
`$fn = 48` (15,000) and a plate of 380 holes (74,500); the old OpenSCAD's meshes need the same.
That is no reason for a higher limit: the twelve spheres took over 5 GB. The image now
installs `embreex`, trimesh's own binding to a ray tracer, which trimesh picks by itself: the same
checks took 0.14 to 0.17 GB, with the same figures on 126 bodies, and cadkit is unchanged. A whole
`cycle` with the services on now passes for an M8 x 60 bolt at `$fn = 64`, for the ball with twelve
dents at `$fn = 180` (186,000 triangles, 460 MB) and for a plate of 700 holes (137,000 triangles, 1.3 GB).

`views` of a plate with more holes than that took 1.4 GB at 176,000 triangles, and `cycle` was
killed. The cause was one matplotlib line for each segment of a section, and cadkit now draws a cut as
one collection: the same pictures in 0.40 GB and 8 s instead of 62. In 2 GiB with the services
on a whole `cycle` passes for plates of 900 holes at `$fn = 48`, 72 and 100 (176,000, 263,000 and
362,000 triangles; 0.40, 0.51 and 0.66 GB). What is left is a STEP near its limit, and comparing a
finely curved body with a version drawn with another `$fn`: 1.1 GB for a ball of 187,000 triangles.

**G5. Plan mode on a design run.** *Checked in part.* Pro and Ultra (and Democracy and
both Ultracode modes) run in plan mode (`frontend/src/core/threads/run-context.ts:92-93`),
which adds `write_todos` (`H/agents/lead_agent/agent.py:384-419`, `606-607`) and two
reminders: the list restated once compaction has removed the `write_todos` call
(`H/agents/middlewares/todo_middleware.py:203-242`), and the completion reminder of H2
(`359-421`). The prompt offers the tool for work of three or more steps and does not
require it. Anthropic's harness guide lists a to-do tool the model must call, with its
reminders, among the guards a current model no longer needs, and says to keep a task list
only where the UI shows it; the Designs page does not show the list. Whether they hurt a
design run here was not tested.

**Status (2026-12-08):** landed in #199: `design_run_context` sets `is_plan_mode` False
on every design run, so Pro, Ultra and the Ultracode modes lose `write_todos` and its
reminders there (335 tokens a request and 2 steps a turn fewer); a Plus Ultracode design
run in container mode now fits the 12,000 allowance (11,903), and Double Plus is still 28
over (12,028). H2 then concerns chats only.

**Status (2027-01-01):** Double Plus Ultracode fits too. A design run is no longer offered the
five local media tools (roadmap item 69), 1,455 tokens less on every call: 10,546 to 10,589
fixed tokens in that mode, by CAD language, where it was 12,001 to 12,044 just before.

## H. Asking the user

**H1. A question shows as a question.** *Checked.* `ask_clarification` ends the run on its
tool message, with no assistant reply after it
(`H/agents/middlewares/clarification_middleware.py:538-543`). The Designs page has no view
for a question: it shows the call as a chip holding the first line of its first text
argument, cut at 200 characters (`U/run-stream.js:25`, `168-179`), and the question itself
inside a collapsed tool-result block (`U/page.js:2260-2274`).

**Status (2026-12-08):** landed in #197: the question shows open under "The assistant
asks", the chip names the question, and the note says the run waits for an answer; the
banner is unchanged (FORK.md §58).

**H2. A question is a valid place to stop.** *Checked in part.* In Pro and Ultra a
question asked in plain text while to-dos are open draws the completion reminder, which
sends the model back to work up to twice in a run
(`H/agents/middlewares/todo_middleware.py:359-421`; the cap is at `255`). The reminder says
to continue and has no case for a question, so the model can go on to build on its own
guess of the mechanism; that it does was not observed.

**Status (2026-12-08):** landed in #197: in an interactive run the reminder also says to
ask with `ask_clarification` and stop; runs without a human get the old text (FORK.md §58).
Whether models stop better was not measured (item 69's bench).

**H3. Attachments.** See C6.

## What would show the gap closing

No fix above has been measured. Roadmap item 69's bench (tasks graded by cadkit's numbers
against an `expect.json`), which is not built yet, is the instrument: the same tasks, on
the Claude API route and each subscription route, before and after a fix. A comparison
with a vendor's app has to be done by hand, since the apps have no API that reproduces
them.

The review's own estimate, at medium confidence: parity is reachable on the Claude API
route, where every fix is in this repository. On the subscription routes it is partial,
because C1, C2 and B3 depend on what the providers' endpoints accept.
