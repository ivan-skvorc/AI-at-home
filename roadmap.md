# Roadmap

Candidate improvements for this fork, written as **orchestrator prompts** — each item is
self-contained enough to hand to a coding agent as a single unit of work.

The fork's thesis (see [FORK.md](./FORK.md)) is a **personal AI you host at home**:
private, cheap, reached from your phone over Tailscale, mixing free local Ollama models
with paid cloud keys. Every item below either extends that thesis or reduces a risk that
surfaced while working against it.

Nothing here is committed work. Items are ordered by dependency and value, not priority —
pick per appetite.

**Shipped items are removed, and their numbers are not reused.** Items 1–11 — the set
derived from the original comparison against upstream
[bytedance/deer-flow](https://github.com/bytedance/deer-flow) — all landed and have been
deleted from this file, and items **12–15** (local image generation through a ComfyUI
service, the GPU residency arbiter, the self-critiquing refine loop, and local video)
landed together as one change set: see [FORK.md §23](./FORK.md) and its three rows in the
post-sync feature checklist. Their numbers stay retired because the codebase cites them
(`grep -rn "roadmap item"` finds references across workflows, routers and test
docstrings), so recycling one would silently point an existing comment at unrelated work.
Removing a shipped item means removing its **At a glance** bullet in the same edit — an index
that outlives the item it points at is worse than no index.

Items **16–18** came out of working against the fork itself — gaps and loose ends noticed
while shipping earlier ones. Items **19–25** came from a different exercise: reading the
codebase against what the wider AI ecosystem settled on during 2026, and keeping only the
ideas that this fork's own thesis argues for. The rejected candidates from that pass are
recorded at the bottom of this file, because knowing what was considered and declined is
worth as much as the list itself.

Items **26–31** — Grok features beyond chat on the connected Grok subscription (the
API-reach probe and feature switches, Grok Imagine images and video, X search,
Responses-only Grok models and Grok voice) — landed together as one change set: see
[FORK.md §43](./FORK.md). Their numbers stay retired like 12–15.

Item **32** — Double Plus Ultracode, a composer mode that plans substantive work as a
workflow script on the script-workflows extension (inspired by Claude Code's *ultracode*),
with exactly-once result delivery, shared workspaces and visible workflow spend — landed as
one change set: see [FORK.md §44](./FORK.md). Its number stays retired like 12–15.

Items **33–36** came out of one incident. A local model was handed a Project Gutenberg
cookbook — Escoffier's *A Guide to Modern Cookery*, a 3.3 MB HTML file — and asked for a few
recipes a beginner could manage. It never split the book. It read on until the window was
gone, and the run ended in `github_create_repository`, creating a public repository nobody
had asked for. Each item closes one link in that chain, and every figure quoted in them was
measured on that file. Item **33** and most of **34** — the pre-call window guard and the
window-derived compaction trigger — landed together: see [FORK.md §45](./FORK.md). 33's
number stays retired like 12–15; 34 keeps only its unshipped half.

Item **37** came out of the prompt pass in [FORK.md §47](./FORK.md): a brand-new Flash chat on
a 14B Ollama model was refused because the system prompt and tool schemas alone outgrew its
window. That pass shrank the one prompt every model gets; item 37 is the next step, a prompt
shaped for the model that reads it.

Items **38–39** came out of tuning those windows: once each local model's `num_ctx` was
sized to its GPU and a q8_0 cache, nothing showed what a conversation actually used of it.
Item 38 asks for context what the cost view already does for money. Item **39** — input and
output apart on the Token Usage page, the first thing that question needs — landed: see
[FORK.md §48](./FORK.md). Its number stays retired like 12–15.

Items **40–42** came from wanting the other two apps on this machine —
[StocktonRich](https://github.com/ivan-skvorc/StocktonRich) (newsdesk, and insider
beside it) and [FrontalRobotomy](https://github.com/ivan-skvorc/FrontalRobotomy) —
to feel like parts of this one: the same models, the same Grok sign-in, the same
light and dark look, opened from the empty-chat welcome. The reasoning, the two
machines they already run on, and the look they should share are in
[docs/companion-apps.md](docs/companion-apps.md). They do not pull training into
this fork; that decision stays under *Deliberately not*.

Items **43–51** came from wanting mechanical parts out of the same chat: describe a
bracket, get a script that can be edited, a STEP file for a CAD program and an STL for the
printer, on whichever model the conversation already uses. Item 49 is the exception: it is
not CAD, and it sits among them only because of when it was written. A separate desktop app
was planned first and dropped, because the models, the three subscription sign-ins, the
agent loop and the artifact panel already live here. Item **43** — a plugin tool can write a
bounded, host-checked file into the outputs of the conversation that called it
(`ToolContext.write_output`, extension API 0.2.13) — landed: see [FORK.md §50](./FORK.md).
Item **44**, the CAD module (`cad_build`, which read a CadQuery script and performed an
allow-list of operations without running it), landed and was **removed on 2026-11-25**:
the owner moved CAD to the loop that proves itself on real parts, in which the agent writes
parametric multi-body OpenSCAD and renders, checks, slices and exports it in the
conversation's own container. That decision, the CAD sandbox image and the reworked design
page are [FORK.md §58](./FORK.md); the tombstone is §51. Both numbers stay retired like
12–15.

Items **53–59** came from a review of the open CAD items on 2026-11-21, against the code
and against published results for CAD agents. Items 46, 47, 48, 50 and 51 were rewritten
then, and the ideas the review declined are under *Deliberately not*. Item **45** — the
CAD skill, proven on real models — was merged rather than shipped. Its number stays
retired like 12–15.

Items **46**, **47**, **51** and **53–59** — the CAD model preview, the `tool_result`
acceptance leaf for delegated parts, parts of several bodies, the picture, the 3MF and
print notes, scripts the way models write them, revolve, loft and sweep, where the features
are, the FDM and hardware reference, and lettering and threads — landed together as one
change set (FORK.md §51 and §56). Their numbers stay retired like 12–15. The preview (§56)
and the generic `tool_result` leaf outlived the CAD module; the rest went with it, and the
FDM reference lives on in the rewritten `cad-modeling` skill. Items **48** (the CAD eval's
live runs) and **50** (full CadQuery scripts in a container, judged on the host) were
dropped with the module on 2026-11-25: the eval graded `cad_build`'s parts, and the
container route that item 50 gated on the eval is now the only CAD route. Their numbers
stay retired. Two acceptance checks need the owner's hardware rather than a change: the
viewer on a real phone with a GPU, and the CAD loop's print figures on a real print.

Item **60** came from the deviation monitor ([FORK.md §57](./FORK.md)), which shipped with
every model call faked at the model boundary because the machine that built it had no keys
and no GPU. It keeps only the live half: whether the monitor catches real drift on a real
model, and what it costs in time and false stops.

Items **61–64** — the design store and page, live OpenSCAD drafts, the code tab and
parameter sliders, and Finalize to CadQuery — came from wanting CAD as a place of its own
rather than a chat, and landed together as the CAD design page: see
[FORK.md §58](./FORK.md). Their numbers stay retired like 12–15. On 2026-11-25 the page was
reworked around the container loop: the browser renderer, the sliders and Finalize are
gone, and the page shows the version folders the agent renders.

On **2026-12-31** the open items were checked against what had shipped since they were
written. Items **16** (model downloads from the chat), **21** (memory search by meaning),
**71** (skills found by search) and **73** (MCP tools as code) were dropped; the reasons are
under *Deliberately not*, and their numbers stay retired like 12–15. Most others were cut to
what is still missing, and say what was left out.

Any CAD change states what it costs per request, against two rules. The design page adds
**0 tokens** to every request that is not a design run, and a design run, like every
composer mode, must fit `FIXED_REQUEST_ALLOWANCE_TOKENS` on a 32K window
(`test_context_fit_critical.py`). A count of spare tokens goes stale with the next prompt
change, so changes cite the rule and date their measurements.

Items **65–68** came from FrontalRobotomy's roadmap being re-aligned on 2026-11-28 with what
its owner wants from the pair: this fork downloads tuned coding specialists and builds a
coding agent from them, and its subagents stop all running on one model. FrontalRobotomy's
half is in its [ROADMAP.md](https://github.com/ivan-skvorc/FrontalRobotomy/blob/main/ROADMAP.md)
(items 20, 21, 22, 28, 34, 35 and 37 there); these four are this fork's. They do not pull
training into this fork: item 67's level 3 asks FrontalRobotomy to queue a run, and the
run stays there. That decision stays under *Deliberately not*.

Item **69** came from the owner's question on 2026-12-01, once the CAD design page recorded
detailed logs for distillation: can the skills a run uses follow the model that runs it?
It answers for CAD design runs first, from a research pass over published CAD skills made
the same day. The texts that pass collected are kept, unused, in
[docs/skill-library/cad/](docs/skill-library/cad/README.md) with the research report; the
design every phase of the item shares is
[docs/model-aware-skills.md](docs/model-aware-skills.md).

Item **79** came from the owner's report on 2026-12-08 that a complex part asked for in
Claude's, ChatGPT's or Grok's own chat app comes out better than the same request on the
Designs page with the same model. A review that day read the CAD route end to end and put
the gap down to the harness, not the models: the run forgets, it barely sees its part, and
it is held to a narrower tool and a longer checklist. Every fix the review found, with how
far each was checked, is in [docs/cad-parity-fixes.md](docs/cad-parity-fixes.md).

Items **76** — CAD checks that need more geometry (floating bodies, sealed cavities, the
first layer, coupled sweeps, loose fits and stops, bores, belt loops, poses that name the
model's sizes) — **77** — hardware holes and fit coupons cadkit writes, a robustness pass, an
attempt ledger and waivers for judgement calls — **78** — render's own parse pass, slicing
per body with supports, loads across the layers, a drawing per body and an optional FEA —
and **80** — designs in OpenSCAD with BOSL2
or in CadQuery, picked on New design and labelled by colour — landed: see
[FORK.md §61 and §58](./FORK.md). SolidCraft joined the two languages on 2026-12-24, with an
Edit tab to change a design by hand ([§64](./FORK.md)). Their numbers stay retired like 12–15.

---

## At a glance

Open items, one line each. The full orchestrator prompts follow.

- **17. The external sandbox says that its files stay inside** — container mode becomes the
  default of `make sandbox-enable`, and external mode warns.
- **18. The chat header fits a phone** — the last overflow at 390px, a check for it, and a
  pass on a real phone.
- **19. Answers read aloud by a local voice** — the read-aloud button without sending the
  answer to a cloud.
- **20. How fast each local model is** — tokens per second and time to first token, one
  command, a dated log.
- **22. A web address that starts a task** — one private trigger per scheduled task, with a
  cooldown and a pause.
- **23. Injected text stops at the approval card** — tests that a fetched instruction neither
  becomes a memory nor sends or spends without a yes.
- **24. Move to the maintained MCP library** — waits for the successor of the archived
  adapter to be stable.
- **25. A before-and-after score for the agent** — about five everyday tasks in `drift_eval`,
  run when asked.
- **34. A model with an unknown window says so** — a mark in Settings and the picker.
- **35. Long documents: read only the parts the question needs** — the outline first.
- **36. Consequential tool calls wait for a yes** — switch the shipped approval on, with a
  Settings switch and pre-approvals.
- **37. A short prompt note per model family** — for the lead prompt, each shipped only with
  a measurement.
- **38. The context number tells the truth** — the header shows the guard's own total and
  limit, and compaction leaves a mark.
- **40. newsdesk calls models through this fork** — one private endpoint, one Grok sign-in.
- **41. Companion apps on the welcome screen** — two optional buttons.
- **42. A chat waits for a training run** — one signal from the PC that trains.
- **49. Ollama models from Settings** — pull and delete by name, sized against the card,
  under operator limits.
- **52. Search what past conversations concluded** — a full-text index over final answers.
- **60. The deviation monitor's live acceptance** — off and on, one local and one cloud model.
- **65. Tuned specialists stay out of the model list** — a model FrontalRobotomy tuned sits
  in the same Ollama and is never offered as a chat, lead or subagent model.
- **66. A model for each kind of subagent work** — a model per kind in Settings and per
  thread, with one order of precedence.
- **67. Specialists from Settings** — a published coding specialist is found by its use tag,
  fetched, scored on this machine and removed; how far the fork goes by itself — use, fetch
  or train — is a level an admin presets or answers on a card in the chat.
- **68. A coding agent built from specialists** — parked behind FrontalRobotomy's
  measurement, then a small trial.
- **69. Skills chosen by model** — a CAD design run gets the text its model can use: a compact
  path and a loop card for every local model, today's brief for the cloud models, and a short
  note per model family.
- **70. Old tool results masked, not summarised** — outside the last few turns a tool
  result becomes a one-line pointer to its saved output; summarisation runs later, or not.
- **72. Checks that run themselves after an edit** — the repository's own linter or type
  checker runs on the files an edit touched, and its first errors ride the tool result.
- **74. A new skill with a script must pass its test** — before `skill_manage` saves it.
- **75. Local first, cloud on a failed check** — a delegation starts on a local model and
  moves to a cloud model only when a decidable check fails.
- **79. CAD fixes: a design run as good as the vendor's own chat app** — the run keeps its
  context and its reasoning, the model sees its part, and the tool and the checklist stop
  holding a frontier model back; the fixes are listed in
  [docs/cad-parity-fixes.md](docs/cad-parity-fixes.md).

**Suggested order** (2026-12-31). First the small ones that remove a trap: 65, because
FrontalRobotomy's tunes are already in the Ollama this fork lists; 36, then 23, before
anything new starts runs by itself; and 17, 18 and 34. Then what the owner would notice
daily: 66, 49, 38 and 52. 25 before the next change to a prompt, with 60 in the same session;
37 after it. 42 before regular training nights. 75 after 66 and 72. 19, 20, 22, 35, 40, 41 and
74 any time. 24, 67 and 68 wait for something outside this repository, and each says for what.

A stable, cacheable prefix is not listed: `DynamicContextMiddleware` keeps the system prompt
static, `claude_provider.py` sets cache breakpoints and the usage store counts cached tokens,
and since item 79 (B1, FORK.md §62) the durable-context message right after the system prompt
no longer changes at each render, only at compaction, a skill read, a goal, task-note or
delegation change, a listed handle's first use or eviction, and a reference captured
outside a result's text (listed at once). Since the 2026-12-30 upstream merge the stock
Claude blocks use `ClaudeChatModel`, which sets explicit cache breakpoints; an older
`config.yaml` that still names `ChatAnthropic` sends no `cache_control`.

**Suggested order for 79** (what is left after #191 to #204; see *Where item 79 stands*
in [docs/cad-parity-fixes.md](docs/cad-parity-fixes.md)). The live checks first: of what is
left, only A1's other windows rank above C1 in the table, and C1's transport is built but
switched off. Check C1's image parts and catalog keys (the key list should also answer A2)
and C2's catalogs, so that C1's flag and C2's keys land together; then the Grok halves of
B3 (the CLI proxy) and F2 (api.x.ai). Then the image, once OpenSCAD has a stable release
after 2021.01 (or the owner pins 2026.11's release candidate): a current OpenSCAD (E2), and
G4's memory and CPU limits measured in it. A1's other windows come with the next model audit.
The owner decided the attached sketch (C6, H3) and the step budget (G1) on 2026-12-12:
FORK.md §58's outputs-only line went, and each design takes its own step limit; both
landed. The B-rep body (E1) was decided on 2026-12-11 and is item 80. Item 69's
bench then measures the gain, and the owner's comparison closes the item.

**69**'s shared skill pass landed (FORK.md §61). Next, in order: the model signal, the
selector and the bench, each its own pull request. Item 37 should take the same model signal rather than
add a second one.

---

## How to use this file

Each item has a **Goal**, **Why it fits**, **Depends on**, **Scope**, **Key files**, and
**Done when**. When dispatching one to an agent, prepend the shared context block below;
the per-item text assumes it.

<details>
<summary><strong>Shared context block</strong> (prepend to every prompt)</summary>

```
You are working in the AI-at-home repo, a fork of bytedance/deer-flow. Read AGENTS.md,
backend/AGENTS.md, and frontend/AGENTS.md before starting, and FORK.md for the fork's
design intent.

Repo conventions that are not optional:
- TDD is mandatory for backend work. Tests live in backend/tests/; write the failing test
  first. Frontend tests live in frontend/tests/.
- Keep docs in sync in the same change set: README.md for user-facing changes, the
  relevant AGENTS.md for architecture changes, FORK.md for anything that becomes a
  fork-vs-upstream difference (including a row in its Post-sync feature checklist).
- Format before pushing: `cd backend && make format && make lint && make test`;
  `cd frontend && pnpm format && pnpm check && pnpm test`. CI enforces
  `ruff format --check` and `prettier --check`.
- Prefer additive blocks on stable anchors over rewrites of upstream files — this fork
  merges upstream regularly and every rewritten upstream file becomes a recurring merge
  conflict.
- New defaults must be safe for a shared deployment, or must self-disable when
  DEER_FLOW_ENV/ENVIRONMENT is prod. Follow the pattern in
  backend/app/gateway/auth_disabled.py.

Follow change_cycle.md for the change itself; where this block and that file differ, that
file wins. Work on a branch, never on main, and open the pull request when the change is
done. That step does not wait to be asked for.
```

</details>

---

## 17. The external sandbox says that its files stay inside

**Goal** — Nobody loses a file to the external sandbox mode without being told: the safer
mode is the default, and the other one names its limit.

**Why it fits** — In external mode (one shared container on `:8091`) `mounts:` are ignored
and nothing copies `/mnt/user-data/outputs` back to the host, so the agent reports success
and the artifact panel stays empty. Container mode delivers files, and the installer picks
it whenever Docker is there, but `make sandbox-enable` alone still defaults to external. A
copy-back like E2B's was considered and dropped on 2026-12-31: it is work for a mode nobody
here runs.

**Depends on** — nothing.

**Scope**

- `make sandbox-enable` without `MODE=` picks container mode.
- One Gateway startup warning and one `make doctor` line when the sandbox resolves to
  external mode: outputs do not reach the artifact panel, and which command changes it.
- Correct the comments that invite adding mounts for this in
  `docker/docker-compose.sandbox.yml`, and say in `config.example.yaml` which modes honour
  the `/mnt/user-data` contract.

**Key files** — `scripts/sandbox_toggle.py`, `scripts/doctor.py`,
`backend/packages/harness/deerflow/community/aio_sandbox/aio_sandbox_provider.py` (it already
warns about ignored mounts), `docker/docker-compose.sandbox.yml`, `config.example.yaml`.

**Done when** — the bare command enables container mode, and an external-mode install shows
the warning in the log and in `make doctor`, each naming the fix.

---

## 18. The chat header fits a phone

**Goal** — The chat route has no horizontal overflow at 390px, and everything reachable on
desktop is reachable there.

**Why it fits** — Most of the old audit was overtaken: the tab strip is gone (FORK.md §9)
and the side panels open as a sheet on a phone. What is left is the header toolbar, which
still runs past the viewport at 390px (FORK.md, known gaps), and a look at a real phone.

**Depends on** — nothing.

**Scope**

- Fix the header toolbar in `chat-instance.tsx`; what does not fit moves into a menu.
- One end-to-end check at 390px: no horizontal overflow across the header, the composer, the
  model picker and the message actions.
- A pass on the owner's phone. Desktop stays unchanged.
- Correct FORK.md §16's line that calls the artifact panel desktop-shaped.

**Key files** — `frontend/src/components/workspace/chats/chat-instance.tsx`,
`frontend/tests/e2e/`, `FORK.md`.

**Done when** — the end-to-end check passes, fails on today's header, and the owner has used
the chat on a phone.

---

## 19. Answers read aloud by a local voice

**Goal** — The existing read-aloud button speaks through a voice on this machine instead of
through Grok.

**Why it fits** — Private dictation shipped (FORK.md §24): the microphone tries a local
service first and the cloud is off by default. Read-aloud has only the Grok tier (§43), so
hearing an answer still sends its text to xAI. Small speech models run on the CPU, so the
graphics card is not involved.

**Depends on** — nothing.

**Scope**

- A `voice.tts` block beside `voice.stt`: the address of any service with the OpenAI speech
  endpoint (`/v1/audio/speech`), a voice name, and a timeout. It is preferred over Grok, and a
  failure is shown rather than retried in the cloud.
- A `make doctor` line beside the one for dictation.
- Sentence-by-sentence playback only if waiting for the whole answer proves annoying.
- No always-listening microphone and no spoken-conversation mode.

**Key files** — `backend/packages/harness/deerflow/config/` (the voice config),
`backend/app/gateway/routers/` (the voice routes), `frontend/src/core/voice-input/`,
`scripts/doctor.py`, `config.example.yaml`.

**Done when** — with a local speech service configured, the button plays its audio and no
request leaves the machine; with the service down, the reader sees why.

---

## 20. How fast each local model is

**Goal** — One command says how fast every local model answers on this machine, and keeps the
numbers.

**Why it fits** — Which model gets the ordinary work depends on speed as much as on quality,
and the installed set changes often. Nothing measures it today.

**Depends on** — nothing.

**Scope**

- An opt-in command with fixed prompts: tokens per second and time to first token per
  configured local model, one model at a time, a dated row in a log beside
  `docs/model-audit-log.md`. Not part of CI, like `scripts/audit_models.py`.
- It prints the Ollama version. Draft-model (MTP) decoding is not configured here: on
  2026-12-31 it was confirmed for Ollama's Apple runner only.

**Key files** — `scripts/bench_local_models.py` (new), `scripts/audit_models.py` (the shape),
`docs/`, `Makefile`.

**Done when** — the command reports both figures for every local model, and a second run
prints the difference to the last row.

---

## 22. A web address that starts a task

**Goal** — A scheduled task can also start because something happened: a private address is
called and the task runs.

**Why it fits** — Every "tell me when X happens" has to be written as "check every fifteen
minutes", which spends tokens on checks that find nothing and reports late. The scheduler
knows times and intervals only (`scheduler/schedules.py`). One address covers most sources: a
small script on the host can call it when a file appears, and most services can call a
webhook.

**Depends on** — nothing shipped. The payload is untrusted text, so item 36's approval should
be on first.

**Scope**

- One trigger address per scheduled task, with its own secret, dispatched through the same
  `launch_scheduled_thread_run` path as the clock. The scheduler decides when work runs and
  never grows a second way to run it.
- A cooldown that merges a burst into one run, and a pause switch on the task's page.
  `uq_scheduled_task_run_active` allows one active occurrence per task, so the merge rule is
  written down and tested with a burst of ten.
- The payload reaches the run marked as untrusted data, with a size cap.
- No built-in folder watch and no trigger on chat messages. MCP's events extension is looked
  at once its specification is settled.

**Key files** — `backend/packages/harness/deerflow/scheduler/`,
`backend/app/gateway/routers/github_webhooks.py` (the receiver to model on),
`frontend/src/app/workspace/scheduled-tasks/`, `config.example.yaml`.

**Done when** — a call with the right secret starts a run that ends in a notification on the
phone; ten calls in a second start one run; a paused trigger and a wrong secret start none.

---

## 23. Injected text stops at the approval card

**Goal** — Two promises about text the agent fetched are tested: it does not become a lasting
memory, and it cannot send or spend without a yes.

**Why it fits** — The fork reads the open web by default, so a page can carry instructions.
Item 36's approval limits the damage whatever the text's origin, which is why following each
text's origin through every step was dropped on 2026-12-31: it costs much and adds little on
top. Memory is the path that outlives a conversation, and nothing tests it.

**Depends on** — item 36.

**Scope**

- A test, and a fix if it fails: an instruction in a fetched page does not become a durable
  memory fact, also when the assistant repeats it in its answer.
- A test that a fetched page asking to send or to spend stops at the approval card.
- `SECURITY.md` says what protects against injected text and what does not.

**Key files** — `backend/packages/harness/deerflow/agents/memory/` (the extraction path),
`backend/packages/harness/deerflow/approvals/`, `SECURITY.md`.

**Done when** — both tests pass, and each fails when its protection is removed.

---

## 24. Move to the maintained MCP library

**Goal** — The fork's MCP client stands on a library somebody maintains.

**Why it fits** — `langchain-mcp-adapters`, which every MCP tool goes through, was archived on
2026-09-17 and does not accept version 2 of the MCP SDK. Nothing is broken: servers on the
new SDK still serve older clients. Its successor, `langchain.mcp`, was an alpha when this was
last checked (2026-12-31, from the issue tracker).

**Depends on** — `langchain.mcp` being stable and upstream moving to it, or a server somebody
wants that refuses the 2025-11-25 protocol. Until one of the two, this item only waits.

**Scope**

- Replace the archived adapter and move to SDK 2, keeping the session pool, the tool cache
  and the durable task drivers working. The stateless core removes sticky sessions, which is
  what `session_pool.py` is built around.
- Leave the stdio launch policy (`routers/mcp.py`) as strict as it is.
- State the protocol version the code targets in `mcp/AGENTS.md`; that line can land today.

**Key files** — `backend/packages/harness/deerflow/mcp/`, `backend/pyproject.toml`,
`backend/uv.lock`.

**Done when** — the MCP suites pass on the new library, and a server on either protocol
version works.

---

## 25. A before-and-after score for the agent

**Goal** — "Did that change make it worse" gets a number.

**Why it fits** — Item 69's notes, item 70's masking and every prompt change need a
comparison, and the only judge today is a week of use. `drift_eval` (FORK.md §25) already has
an agent mode, a pinned judge and a rubric; it needs everyday tasks.

**Depends on** — nothing. CAD keeps item 69's own bench.

**Scope**

- About five fixed tasks in `drift_eval`'s agent mode: a research question, a sandbox coding
  task, a memory recall across conversations, a tool choice with a plausible wrong answer,
  and one long run. Facts a program can check come first, the judge second.
- One dated row per model setup: score, tokens, time.
- Run when asked, never in CI: it calls real models.
- First use: item 70's masking on and off.

**Key files** — `backend/scripts/benchmark/drift_eval/`, `Makefile`, `docs/`.

**Done when** — one command writes a row for a named setup, and a setup made worse on purpose
(memory off, a much smaller model) scores lower.

---

## 34. A model with an unknown window says so

**Goal** — A model whose context window DeerFlow cannot resolve is marked as unprotected
where it is chosen.

**Why it fits** — The guard, the compaction trigger and the tool-output caps (FORK.md §45)
all switch off when the window is unknown. The Ollama sync writes a window for every model it
adds and Settings has a field for it, so few models are left without one; those give no sign
of it.

**Depends on** — nothing.

**Scope**

- `/api/models` carries a flag computed on the server, because a window can also come from
  LangChain's model profiles, which the browser cannot see.
- Settings → Models and the picker's detail line show "window unknown, overflow protection
  off" and name the key that fixes it.
- `resolve_context_budget` keeps its rule: unknown stays unknown, never a guess.

**Key files** — `backend/app/gateway/routers/models.py`,
`backend/packages/harness/deerflow/utils/context_budget.py`,
`frontend/src/core/models/management.ts`,
`frontend/src/components/workspace/model-picker-controls.tsx`.

**Done when** — an entry without a window shows the mark in both places, and one with a window
or a known profile does not.

---

## 35. Long documents: read only the parts the question needs

**Goal** — `analyze_document` looks at a long document's outline first and reads the parts
that can answer the question.

**Why it fits** — Asking a 53-part cookbook for "a few beginner-friendly recipes" reads all 53
parts today, one after another on one graphics card. A cloud model with a million-token window
reads most books whole, and parallel readers only queue on a single card, so the fan-out over
subagents was dropped on 2026-12-31 and the choice of parts was kept.

**Depends on** — nothing. The splitter (`documents/chunking.py`) and the outline extraction are
there.

**Scope**

- Before mapping, the tool reads the full outline with section sizes and picks the parts for
  the question. The upload block caps its outline at 50 headings and the cookbook has 3,338,
  so the tool reads the outline itself.
- Reading everything stays available, and is what happens when a document has no usable
  outline.
- The coverage line names what was read and what was skipped.

**Key files** — `backend/packages/harness/deerflow/documents/analysis.py`,
`backend/packages/harness/deerflow/documents/chunking.py`,
`backend/packages/harness/deerflow/tools/builtins/analyze_document_tool.py`.

**Done when** — a narrow question on the cookbook reads strictly fewer parts than a full read
and still finds the planted fact, and the coverage line says what was skipped.

---

## 36. Consequential tool calls wait for a yes

**Goal** — A tool call that changes something outside the conversation — creating a
repository, sending a message, spending — asks first on this server.

**Why it fits** — A confused model once created a public GitHub repository while it was asked
about recipes. The upstream merge of 2026-12-30 brought the hard part (`hitl_approval`):
approval cards, an automatic reviewer that treats a task's text as untrusted, and a refusal
for runs with nobody to ask. It ships switched off, so today nothing pauses.

**Depends on** — nothing. Before item 23, and before anything that starts runs by itself
(item 22).

**Scope**

- Switch it on for this install, after checking that the owner's scheduled runs still work:
  an unattended call that needs a yes is refused.
- A switch in Settings beside the existing mode picker.
- A pre-approval per MCP server or per tool, so a trusted server's reads do not ask each time.
  A server's own read-only hint stays a hint.
- The GitHub example in `extensions_config.example.json` starts read-only and uses the current
  official server.

**Key files** — `backend/packages/harness/deerflow/approvals/`, `config.example.yaml`
(`hitl_approval`), `extensions_config.example.json`,
`frontend/src/components/workspace/tool-approval-mode.tsx`, `SECURITY.md`.

**Done when** — with the GitHub server enabled, a chat's `create_repository` shows a card and
changes nothing until it is approved; a pre-approved read runs without one; and a scheduled
run's outward call is refused with its reason in the run history.

---

## 37. A short prompt note per model family

**Goal** — The lead agent's system prompt gets a few lines that fit the family of the model
reading it, where measurements show that they help.

**Why it fits** — One prompt serves every model, and families differ in how literally they take
an instruction, how much they write and how they call tools. The prompt itself was already cut
hard (FORK.md §47: about 2,500 tokens in Flash, from 7,100), so splitting it into a core and
optional sections was dropped on 2026-12-31. Item 69 gives design runs notes per family and
brings the model signal this item reads.

**Depends on** — item 69's model signal and family names. Item 25 for the measurement.

**Scope**

- One small file per family of lines to add, for the families the owner chose on 2026-12-31:
  Claude Opus, Grok, GPT Sol and Astra, Kimi, DeepSeek; Qwen, Muse Glimmer, Nemotron, Gemma
  and gpt-oss on Ollama. A family covers its versions and its re-tuned copies.
- A note ships only with a recorded comparison in which it beats the plain prompt. An unknown
  model gets the plain prompt.
- A saved `SYSTEM_PROMPT.md` (FORK.md §19) still wins. One switch turns all notes off.
- No note may push a composer mode over `FIXED_REQUEST_ALLOWANCE_TOKENS` on a small window.
- The lead prompt's "Think concisely" on a design run (moved here from item 79, E7): keep it,
  or drop it for the families whose measurement says so.

**Key files** — `backend/packages/harness/deerflow/agents/lead_agent/prompt.py`,
`backend/packages/harness/deerflow/agents/lead_agent/agent.py`, `config.example.yaml`,
`backend/tests/test_context_fit_critical.py`.

**Done when** — at least one local and one cloud family have a note with its comparison
recorded, or the comparisons say that none is worth it and the item closes with that result.

---

## 38. The context number tells the truth

**Goal** — The percentage in the chat header is the one the context guard decides by, and the
conversation shows where text was compacted or left out.

**Why it fits** — The header counts the messages alone against the whole window. It leaves out
the system prompt and the tool schemas, and ignores the room kept for the answer, so a chat
that is about to be refused can read 40%. The upstream merge brought a ring that breaks the
last request down by source, with an approximate count against the raw window.

**Depends on** — nothing. Item 70's masking is one of the things to mark.

**Scope**

- The badge and the ring use the guard's own total and limit (`estimate_request_tokens`,
  prompt space × `REQUEST_FIT_SHARE`), and the hover says what is counted. An older thread
  without a record keeps today's estimate, labelled as one.
- One small record per model call in the run's events: token counts, the limit, and what was
  masked, dropped or compacted. Numbers only, never message text.
- A mark in the conversation where compaction, the guard or masking took text out.
- No per-turn chart and no second endpoint unless the marks turn out not to be enough.

**Key files** — `backend/app/gateway/context_usage.py`,
`backend/packages/harness/deerflow/agents/middlewares/context_window_guard_middleware.py`,
`backend/packages/harness/deerflow/agents/middlewares/summarization_middleware.py`,
`frontend/src/components/workspace/context-usage-badge.tsx`.

**Done when** — a test drives one request through the guard and the badge shows the same
total and limit; a compaction leaves its mark; and no message text is stored for it.

---

## 40. newsdesk calls models through this fork

**Goal** — newsdesk names a model from this fork's list, and this fork performs the call. The
transport, the key and the Grok sign-in stay here.

**Why it fits** — newsdesk reads the published `config.example.yaml`, reimplements every
transport and signs in to Grok a second time. A model added here, or a lapsed sign-in, shows
up in one app and not in the other. FrontalRobotomy talks only to Ollama today, so moving it
brings little; its later orchestrator (its roadmap item 12) should call this rather than grow
a client. The contract is in [docs/companion-apps.md](docs/companion-apps.md).

**Depends on** — nothing shipped here.

**Scope**

- One private Gateway endpoint in the common chat-completions shape: model name, messages,
  optionally tools; streaming, and images for models that read them. Prices come back with the
  answer, so newsdesk's spend caps keep working.
- The caller never sends an address, a key or a token. An unknown name is a 404.
- "Private" is spelled out: reachable from the newsdesk container and not from the network,
  with a credential of its own.
- newsdesk moves to it first. Its own Grok sign-in and pasted keys leave in a later change,
  once a scheduled run has worked through the endpoint.
- `config.yaml` is not mounted into another container.

**Key files** — `backend/packages/harness/deerflow/models/factory.py`,
`backend/app/gateway/routers/models.py`, the nginx configs under `docker/nginx/`. In
StocktonRich: `newsdesk/llm/`.

**Done when** — a newsdesk job names a Grok-plan model, a Responses-only model and an Ollama
model through the endpoint; a test proves that the caller cannot choose the address; and a
scheduled run still answers, or skips with the reason it gives today when the PC is off.

---

## 41. Companion apps on the welcome screen

**Goal** — An empty chat offers Stockton and Frontal Robotomy as two buttons.

**Why it fits** — The two apps are how this deployment handles news and training, and today
they are two more bookmarks. Serving newsdesk under this fork's address and sharing one theme
across three repositories was dropped on 2026-12-31: a lot of upkeep for looks.

**Depends on** — nothing.

**Scope**

- Two optional buttons under the greeting on `/workspace/chats/new`, with their addresses in
  `config.yaml`, hidden when unset. Each opens the app's own tailnet address in a new tab.
- At 390px they wrap and do not cover the input. The landing page at `/` does not change.

**Key files** — `frontend/src/components/workspace/welcome.tsx`, `config.example.yaml`.

**Done when** — both buttons show when their addresses are set and neither when they are not,
and an address that is not `http` or `https` is refused when the config is read.

---

## 42. A chat waits for a training run

**Goal** — While FrontalRobotomy trains on the RTX 3090, a local chat says that it is waiting,
or uses the fallback, instead of fighting for the card.

**Why it fits** — A training run holds the card for hours. Ollama already queues ordinary chat
requests, so one lock across four apps and two machines was dropped on 2026-12-31. What is
left is training against everything else.

**Depends on** — a "training is running" signal from FrontalRobotomy on the PC, which is a
change there. Before regular training nights.

**Scope**

- The fork reads the signal before a call to a local model. When training runs, the chat says
  so and waits, or goes to the configured fallback model.
- It never stops a training run and never unloads Ollama to get ahead of one. A signal that
  cannot be read counts as "not training", and the log says so.
- A check that the card's memory budget is set (`ollama.vram_gb`, or Settings → Models): a
  remote daemon is not measured.

**Key files** — `backend/packages/harness/deerflow/models/` (the Ollama path),
`backend/packages/harness/deerflow/subagents/local_residency.py`, `config.example.yaml`,
`docs/companion-apps.md`. In FrontalRobotomy: the signal.

**Done when** — with the signal on, a local chat waits and says why, then answers when the
signal goes off; with a fallback set it answers from there; and with no signal configured
nothing changes.

---

## 49. Ollama models from Settings

**Goal** — A local model is pulled and deleted from Settings → Models, and appears in the
picker with its window sized, without a terminal.

**Why it fits** — The model list follows `ollama pull`, and the pull is still done by hand,
often from a phone. The Ollama daemon does the download itself, on whichever machine runs it,
so the Gateway never writes weights to disk. The rule for downloads in this fork is that an
operator sets the limits, not the agent.

**Depends on** — nothing. It reuses the sizing behind `ollama.vram_gb`.

**Scope**

- Admin only: pull by exact name with progress and cancel, and delete with a confirmation.
- Before the download: fits, tight, or too large for the card, from the sizing the sync uses.
- The size cap and the registry host are operator config in `config.yaml`, which the API
  cannot write.
- The existing sync runs afterwards, so a new entry gets its `num_ctx`.
- Not an agent tool, and no list of suggested models: it would go stale quickly.

**Key files** — `scripts/sync-ollama-models.py`, `backend/app/gateway/routers/models.py`,
`frontend/src/components/workspace/settings/model-settings-page.tsx`, `config.example.yaml`,
`SECURITY.md`.

**Done when** — a model over the cap and a name outside the registry are refused with the
reason; a permitted pull shows progress, survives a page reload and ends with the model
selectable and sized; and a non-admin cannot start one.

---

## 52. Search what past conversations concluded

**Goal** — The agent, and the owner, can find "how did we fix the flaky test last week" by
searching the answers of past conversations.

**Why it fits** — Conversation search matches titles only, and the memory index holds facts
only. The other half of the old item was dropped on 2026-12-31: build and test commands are
read from the repository by the shipped skills, and project rules have a reviewed path since
the upstream merge.

**Depends on** — nothing.

**Scope**

- A full-text index over the final answers of finished runs, per owner. Not over tool output.
- The conversation search uses it beside titles, and the agent gets it as a tool that is not
  bound by default on a small window, because every schema costs tokens there.
- Deleting a conversation removes its entries. The index can be rebuilt from stored runs.

**Key files** — `backend/app/gateway/routers/threads.py` (search),
`backend/packages/harness/deerflow/persistence/`, `docs/guide/`.

**Done when** — a phrase from an old answer finds its conversation, for its owner only; a
deleted conversation is not found; and the 32K context-fit check passes.

---

## 60. The deviation monitor's live acceptance

**Goal** — Measured evidence that the deviation monitor (FORK.md §57) stops real drift without
stopping runs that were on task.

**Why it fits** — The monitor shipped tested offline only, with every judge reply scripted. It
is off by default, so a small trial is enough.

**Depends on** — cloud keys and one local 32K model on the owner's host. Best run together
with item 25's first round, because both use `drift_eval`'s agent mode.

**Scope**

- A `MONITOR=<model> CADENCE=steps:3` option on `make drift-eval`, with a test of the body it
  sends. Today `agent.py` posts no run context, so every run is unmonitored.
- One local and one cloud model, each with the monitor off and on, every 3 steps. Record drift
  caught, false stops with their reasons, added time and the monitor's spend.
- Another cadence or a second judge only if the first results are unclear.
- If false stops are common, change the noise control or the prompt's bias, not the threshold
  of a critical check.

**Key files** — `backend/scripts/benchmark/drift_eval/agent.py` and `__main__.py`, the
`Makefile`, `docs/guide/deviation-monitor.md`, FORK.md §57.

**Done when** — the results hold off and on pairs for both models, and FORK.md §57 says what
the live runs showed and why its defaults stay or change.

---

## 65. Tuned specialists stay out of the model list

**Goal** — A model FrontalRobotomy tuned sits in the Ollama this fork lists, and is never
offered as a chat model, a lead, a subagent's model or a Democracy panelist.

**Why it fits** — The README's promise is that the model list follows `ollama pull`, and
`scripts/sync-ollama-models.py` writes an entry for every model the daemon holds.
FrontalRobotomy imports each tune into that same daemon as `fr-<base>-<language>-<run>`
(its FEATURES.md §7), and its first one arrived on 2026-11-14. On 2026-12-31 the daemon held
two of them and a third tune without the prefix (`flowlang-4b-v7`), all listed as chat models. Such a model is tuned on one
exact prompt, answers with a block program and calls no tools. Picked in a chat it writes
nonsense, and on an all-local install it can become the default, because the default is
the first configured model (`deerflow/subagents/config.py`).

**Depends on** — nothing.

**Scope**

- The sync recognises a specialist by its name. Every model FrontalRobotomy puts into
  Ollama — a run's tune, an adopted file, a fetched specialist — starts with `fr-`; that
  is a contract its items 22 and 35 keep, written into `docs/companion-apps.md`. Patterns
  the operator adds under `ollama:` in `config.yaml` cover anything imported by hand
  before it.
- A specialist gets no entry under `models:`. It is listed apart, with its size, so
  Settings → Models can show it in a group of its own, read-only, saying what it is and
  that the specialist tool uses it once it is scored here (items 67 and 68), and so the
  residency gate can count it on the card.
- It is never the default and never a `model_routing` target. `task(model=…)` and the task
  tool's `model_name` already fail on a name that is not configured; a test pins that this
  is what keeps a specialist out.
- An install that already synced one: the next sync removes the entry it wrote. A thread
  whose lead model was a specialist then runs on the default model, and one whose subagent
  choice was a specialist follows the lead, both with the warning the lead agent logs
  today (`_resolve_model_name` in `agents/lead_agent/agent.py`; FORK.md §3).
- No `num_ctx` is sized for it; the runtime that serves it sets its own.

**Key files** — `scripts/sync-ollama-models.py`, `backend/app/gateway/routers/models.py`,
`frontend/src/components/workspace/settings/model-settings-page.tsx`, the `ollama:` block of
`config.example.yaml`, `docs/companion-apps.md`, `FORK.md`.

**Done when** — with an `fr-…` model in a stand-in daemon, the sync writes no chat entry for
it and removes one an earlier sync wrote; no picker lists it — the composer's two, Democracy
setup, Settings → Subagents, the agent dialogs; `task(model="fr-…")` fails naming it; a
thread that had it as lead runs on the default, and one that had it as the subagent choice
follows the lead; an install holding only that model and one ordinary model defaults to
the ordinary one; and Settings → Models shows it in its own group with its size.

---

## 66. A model for each kind of subagent work

**Goal** — In a run that delegates, each kind of subagent has its own model, and a thread can
change the table.

**Why it fits** — Cheap local models can read while a stronger one writes code. The four kinds
ship (`reader`, `planner`, `reviewer`, `coder`; FORK.md §60), but every one follows the lead's
model, and the thread's picker overrides all of them with one choice. The owner's words
(2026-11-28): "in ai at home's modes where subagents are used, all subagents use the same
model."

**Depends on** — nothing. Where two local models would share the card, the residency gate
(`subagent_runtime.local_model_capacity`) stays the rule.

**Scope**

- Settings → Subagents sets the model of a built-in kind, stored outside `config.yaml` like
  managed definitions.
- The thread's second picker becomes a table: a model per kind, each "Follow lead" by default.
  `subagent_model_name` stays as the all-kinds choice, because upstream's "ask <model> to …"
  control shares that key (FORK.md §3).
- One order of precedence, written down once and pinned by a test: this call's
  `task(model=…)`; the thread's choice for the kind; the thread's choice for all kinds; the
  kind's own setting; the routing policy; the lead. Today a matching routing rule overrides a
  kind that names its own model (`task_tool.py`), against what FORK.md §15 says.
- The subagent card names the model that ran and which rule chose it. A specialist (item 65)
  is never selectable here.
- Left out on 2026-12-31: a `subagent_type` condition in `model_routing`, and a `kind` for
  workflow steps, which can already name a model.

**Key files** — `backend/packages/harness/deerflow/subagents/` (`config.py`, `registry.py`,
`routing.py`, `executor.py`, `batch_service.py`),
`backend/packages/harness/deerflow/tools/builtins/task_tool.py`,
`backend/app/gateway/routers/subagents.py`,
`frontend/src/components/workspace/input-box.tsx`,
`frontend/src/components/workspace/settings/subagent-settings-page.tsx`, FORK.md §3 and §15.

**Done when** — two kinds set to two models each run on theirs, and the cards say so; with
nothing set every delegation follows the lead as before; the thread's table beats a kind's
setting for that thread only; `task(model=…)` beats everything; a kind's setting beats a
routing rule; two local models that do not fit together run one after the other; and the
context-fit check passes.

---

## 67. Specialists from Settings

**Goal** — A coding specialist somebody published is found, fetched, scored and removed
without a terminal, and how far the fork may go by itself for a language nobody is
installed for — use what is here, fetch one, or have one trained — is the person's choice,
set ahead in Settings or asked for in the chat. A specialist writes nothing until it has
been scored on this machine.

**Why it fits** — The owner wants this fork to "download the models" FrontalRobotomy's users
publish (2026-11-28), and two days later gave the rule for it: "The user can pick out of 3
levels. If the level 1 is checked, only downloaded models are used, level 2 allows checking
and downloading form huggingface or other provider and level 3 allows for training (if the
user expects to do similar work again)", and "The levels can be popups or preset". A
specialist is not an ordinary model (item 65): it is useless without the harness that reads
what it writes, and untrusted until it has a score taken here. Both are FrontalRobotomy's
runtime, the small piece that runs beside this fork (its roadmap item 28). So the download,
the score and the levels are the runtime's (its items 22, 35 and 37), and this fork holds
the setting, the button and the card that asks. A press and an answered card keep item
49's rule: a model in a conversation cannot start a download. A preset level 2 or 3 leaves
it: a model's call starts one, inside limits the operator wrote in `config.yaml`, because the
operator sets the limits and not the agent.

**Depends on** — FrontalRobotomy's items 21 (the use tag and `specialist.toml`), 22 and 35
(fetch, adopt, score), 28 (the runtime and its door for this page) and 37 (the levels).
Item 65 here. Item 42 for the scoring run's turn on the card. The card needs a specialist
tool call in a conversation, which is item 68's entry: this item builds and tests the card
against a stand-in MCP tool, and it is first seen live with item 68.

**Scope**

- **Settings → Specialists**, admin only. What is installed, read from the runtime: the
  language, the library or area, the pack and its version, the held-out score with its
  range and date, "scored here" or "not scored", and what started it — a press, a preset,
  or whose answer to which question.
- **The setting** has four values, for everything or per language: 1, 2, 3 or *ask*. 1 is
  the default and never asks; nothing is looked up. *Ask* is what shows the card. A preset
  2 or 3 holds the languages and libraries it acts on, written one by one, and also asks
  when a name or a publisher is not on its list. The page writes it to the runtime's door;
  it is the runtime's setting, shown here.
- **The operator's ceiling, in `config.yaml`**: `specialists.max_level`, default 1, the
  highest level the page may set or a card may offer, and the publishers a preset may fetch
  from. Neither is writable through the API. A fetch a preset starts does not pass the
  Gateway, so the page refuses level 2 or 3 while the runtime's own size cap is above this
  fork's.
- **The card.** The runtime keeps the question, not the model. When its answer was "nobody
  for that" and the setting is *ask*, its door lists an open question with an id: the
  language and how often it came up. After a specialist tool call returns in a
  conversation the Gateway reads the door's open questions and shows a card built only
  from what the door returned, never from the tool's text or anything the model wrote. It
  asks in two steps. First: go on without, look for one, have one trained; nothing is
  looked up before a yes. After "look for one" it shows what was found — the repository,
  its publisher, license, size and the publisher's own scores — and asks again before the
  fetch. A press calls a new Gateway route that takes the answer to the door with its
  credential.
- **The card is new.** It is not item 36's approval, nor the tool approval this fork has
  (`deerflow/approvals/`, `hitl_approval`): those ask before a call, offer approve or
  reject, and hold the call. This one comes after an answer, offers three choices and
  holds nothing.
- **Who may answer.** Only an admin sees the card, and only an admin's interactive session
  can answer it; the route refuses a PAT and an internal call. In a non-admin's
  conversation, a channel conversation or a scheduled run no card is shown and nothing
  starts; the question waits on Settings → Specialists.
- **The job at hand goes on.** A fetch has to be scored and a training takes a whole run,
  so the answer serves the next job; this one is written by the `coder` itself (item 68).
  Where the admin chose to wait for a fetch, the tool answers "being fetched and scored,
  ask again after …" until the score is in.
- **Level 3 is asked of the door.** This fork does not train (*Deliberately not*) and holds
  one address, the door's. The door says whether it can train; the page and the card offer
  level 3 only when it says yes, and show its reason when it says no. A queued run does not
  start while a run of this fork is active: item 42's lock is taken per call, so "the card
  is free" alone would start a training between two calls of the job that asked for it. The
  Gateway tells the door when its last run ended, and the admin can set the hours a queued
  run may start in. Publishing what was trained is FrontalRobotomy's (its item 21); this
  fork uploads nothing.
- **Counted by day.** A language counts once a day however many calls named it, so one
  looping run cannot reach the number of times a preset waits for.
- **Find** by language, library or area among published specialists that carry
  FrontalRobotomy's use tag. Before anything is fetched the page shows what the model is
  for, its publisher's scores labelled as the publisher's, its license and its size, with
  the fit indicator item 49 uses.
- **Fetch** on a press, or by the level. The runtime, or the Ollama daemon it hands the
  download to, fetches at a pinned revision, checks each file against the hash
  `specialist.toml` gives, and refuses a pack or a pack version it does not hold. Progress
  streams; it can be cancelled.
- **Score** starts the runtime's held-out run, which waits its turn on the card (item 42).
  The result is shown beside the publisher's. Until it finishes the specialist is "not
  scored" and item 68 does not use it. Where the runtime says it cannot score one here —
  a specialist for a mined language needs FrontalRobotomy's sandbox to rebuild its tasks —
  the page shows that reason as it is.
- **Remove** on a press, with a confirmation that names the specialist: the runtime takes
  it off its roster and out of Ollama. One the `coder` is calling is not removed mid-call.
- **A specialist for a mined language brings templates somebody else wrote**, which expand
  into the code it writes. The page and the card link to them as code before first use
  (FrontalRobotomy's item 22).
- **Operator config, in `config.yaml`**, beside the ceiling: the runtime's address, the
  name of the environment variable that holds its credential, and a size cap. The Gateway
  refuses a fetch over its cap before asking, with its own reason. The hub's host and the
  runtime's own cap are the runtime's settings, shown read-only. An empty address hides the
  page.
- **No agent decides.** No conversation, skill or MCP entry can start a fetch, a scoring
  run, a training or a removal by itself, set a level, answer a card, or name a repository
  to fetch. A model's call can cause the question to be asked; only an admin's answer, or
  a preset inside the operator's ceiling, starts anything. The Gateway never writes weights
  to disk.
- It does not touch ComfyUI checkpoints or ordinary Ollama models (item 49).
- **Smaller first (open question, 2026-12-31).** The page that lists, finds, fetches, scores
  and removes covers most of the use. The card, the preset levels 2 and 3, the counting by day
  and the training hours could wait until the page is used. The levels were the owner's own
  request, so cutting them is the owner's call.

**Key files** — a new `backend/app/gateway/routers/specialists.py`, a new page beside
`frontend/src/components/workspace/settings/model-settings-page.tsx`, a new card under
`frontend/src/components/workspace/`, `config.example.yaml`, `SECURITY.md`,
`docs/companion-apps.md`.

**Done when** — against a stand-in runtime: an installed specialist is listed with its score
or as not scored, and with what started it; a search by language returns tagged ones with
the publisher's numbers labelled as such; a fetch over this fork's cap is refused here with
the reason; one the runtime refuses — its cap, its host, a pack version it does not hold, a
hash that does not match — shows the runtime's reason as it is; a permitted fetch shows
progress, survives a page reload and ends as not scored; Score ends with this machine's
score beside the publisher's; a removed specialist is gone from the list and from the
daemon, and the next sync writes nothing for it; with the default nothing is asked and
nothing starts; with *ask*, a "nobody for that" shows the card, built from the door's
question alone, and no request leaves the runtime until it is answered; with `max_level` 1
the page offers no level 2 or 3 and no card offers a fetch; a preset level 2 with a listed
language and publisher starts the fetch with no card, and a name it does not list asks; a
non-admin's conversation, a channel conversation and a scheduled run show no card, and the
question is listed on the page; the answer route refuses a non-admin, a PAT and an internal
call; a level-3 answer given during a run starts no training before that run ends; against
a door that reports it cannot train, level 3 is absent from the page and the card, with the
door's reason; twenty calls for one language in one run count as one; and with no runtime
address the page is absent.

---

## 68. A coding agent built from specialists

**Goal** — Asked for code, the lead cuts the work into chunks. A specialist drafts a chunk, a
`coder` on a bigger model cleans it up, builds it and tests it, and the lead finishes the
whole.

**Why it fits** — The owner's words (2026-11-30): "once the orchestrator LLM picks a language,
the subagent implementing it is split into two, one big model (for instance qwen 27B) to do
the cleanup and a base model doing the programming." The block language saves tokens by itself
(83% fewer than FastAPI with one 27B model writing both; flowlang handoff, 2026-11-07). Whether
a tuned small model adds to that or loses it is what FrontalRobotomy's item 34 measures, so
this item stays parked until that table shows a saving, and starts as a small trial.

**Depends on** — FrontalRobotomy's items 34 (the measurement), 20 (the specialist tool) and 28
(the runtime). Items 65 and 66 here.

**Scope — the trial**

- A `specialist-coding` skill in two parts: the lead cuts and delegates chunks, the `coder`
  asks for a draft, finishes it, checks it with the tool, builds and tests.
- The specialist's MCP entry as a disabled example in `extensions_config.example.json`, and
  its three tools (write, check, list) in the `coder`'s allowlist under their bound names,
  with a test that fails when key and allowlist drift apart. An MCP entry, not an extension:
  an extension's tool call is cut at 30 seconds.
- The `coder` writes the chunk itself whenever there is no draft: no tool, nobody for the
  language, the card busy, or the conversation's internet switch off. The report says so.
- A draft marked "not passed" is finished or reported as not passed, never handed on.
- The report names per chunk who drafted it and what the cleanup changed.
- With `hitl_approval` on, the three tools are pre-approved by name, or each draft waits for
  a yes.

**Only if the trial shows a gain** — an image that can run the language in the conversation's
container, waiting for a busy or training card, and holding a chunk for a specialist that is
still being fetched.

**Key files** — `backend/packages/harness/deerflow/subagents/builtins/`, a new
`skills/public/specialist-coding/`, `extensions_config.example.json`,
`docs/companion-apps.md`.

**Done when** — against a stand-in tool, an Ultra run delegates chunks that are drafted,
finished, checked and tested; every "no draft" case ends with the coder's own code and a
report that says so; a request that does not load the skill pays only its index line; and on
the owner's machine a small backend asked for in chat runs, with its tokens beside a run
without the specialist.

---

## 69. Skills chosen by model

**Goal** — A run gets the skill text its model can use, chosen automatically from what the
host already knows about that model, with CAD design runs as the first user. A shared
skill pass first rewrites `cad-modeling` and its references for every model, cloud
included. Then every local model gets a compact path through the skill and a short loop
card that survives compaction: the class decides, not the window, so the teacher and the
student see the same text even when VRAM sizing gives them large windows. A cloud model
keeps today's brief (`standard`) until a bench shows that a longer one does better; the
owner can pin any model and switch the routing off. Every run
records which text it had, so the Library can tell one teacher trace's system text from
another's.

**Why it fits** — The owner's words (2026-12-01): "Is there a way to automate which skills
get used depending on which model is used? … Of the cloud models, I'll primarily use Claude
Opus, GPT Astra and Grok 4.7 for CAD and locally Qwen 27B (until the smaller one is tuned)
or GPT OSS 120." The design page (FORK.md §58) sends one brief and one skill to all five.
On a synced 32K Ollama entry compaction starts at 10,118 message tokens, and reading the
skill with its four references costs 7,039 of them (measured 2026-12-01); the cloud entries
compacted at 32,000 although their models hold 500K–1M tokens (since item 79, Opus 5.5 and
Grok 4.7 declare their windows and compact at up to 150,000, and GPT-6.2 Astra stays at
32,000 until its window is sourced). After compaction the brief stays in
the system message and the skill body does not. A research pass over published CAD skills
the same day ([docs/skill-library/cad/](docs/skill-library/cad/README.md)) found none
written for, or shown to work on, small local models; the only measured gains came from
short idiom and worked-example prompts, on the stock Qwen3.5 9B (a 9B figure; the student base is `qwen3.5:4b`, confirmed 2026-12-03)
(Prompt to Bench, single-body tasks). Distillation needs the teacher (gpt-oss-120b) and the
student (a small Qwen) to see the same system text, so a per-model choice has to guarantee
that rather than break it.

**Depends on** — nothing shipped. FORK.md §58 (the design page, its trace recorder and the
Library export), §47 (the small-window switch it reuses) and §55 (skill learning, through
which repair patterns already reach the skill). Item 37 should take its `prompt_profile`
from the same model signal. Item 65's `fr-` rule: a tuned student that must chat and call
tools is named without that prefix.

**Scope**

- **One skill, several briefs.** `skills/public/cad-modeling` stays one package read
  through one path. What varies is the design brief `DesignMode` appends at
  `MODEL_LOGICAL`: `standard` (today's `DESIGN_BRIEF`, byte for byte, and the fallback for
  anything unknown); `compact` (standard, a loop card and a short reading line: `SKILL.md`,
  the "not Python" card and a worked example before the first write, the other references
  only at their step, `SKILL.md` again after a summary); and `extended` (standard, the card
  and an eager reading line, for large windows). A model without tools is told it cannot do
  design work. Each variant is a static string, so the system message stays cacheable.
- **A shared skill pass first.** The research report's recommendations 1, 2, 5–9, 11 and
  the text of 13 land in `SKILL.md` and its references for every model: a parse pass before
  each render, sizes compared with the requirements, fix rules a small model can count, a
  trimmed core with absolute paths, asserts and echoed pose values, a new worked example and
  a CadQuery page checked against 2.7.0. It adds no fixed token, and it lands before any
  teacher run is recorded.
- **The model signal is data the host already has.** A new `AgentBuildContext.model:
  ModelTraits` (extension API 0.2.17, every field defaulted) carries the resolved,
  authorized model's name and id, whether it is local (`use` is `ChatOllama`), tools,
  vision, thinking, its window class and compaction trigger after the clamp, and its size on
  disk. It is a narrow projection like `HostPolicySnapshot`, never `AppConfig`. Item 69 adds
  no field to model entries: the Ollama sync rewrites a synced entry's block, and an
  undeclared key is forwarded to the provider. Item 37's `prompt_profile:` stays item 37's
  design.
- **The extension chooses, with a pure function.** A new `variants.py` in the CAD extension
  picks, in order: routing off gives `standard`; no tools gives the no-tools note; Ultracode
  options on the run give `standard`; then a config pin by exact name or family key, a
  measured verdict, and the class default (local `compact`; cloud and unknown `standard`);
  and last a clamp that steps down until the reading path fits the compaction room. Teacher
  and student share one local verdict, so their system text matches. The family key (the
  model id lower-cased, vendor prefix dropped, `:` `.` `_` folded to `-`, compared whole)
  only pools evidence and matches pins: `gpt-oss-120b` never matches `gpt-oss-20b`, and
  `grok-4.7` never matches `grok-4.20`.
- **Tuned per family (the owner, 2026-12-31).** On top of the variant, a design run gets one
  short sourced note for its model's family, not for one model: Claude Opus, Grok, GPT Sol,
  GPT Astra, Kimi and DeepSeek in the cloud; Qwen, Muse Glimmer, Nemotron, Gemma and gpt-oss on
  Ollama. A family covers its versions and re-tuned copies (an "abliterated" Qwen is a Qwen).
  Every other model gets the general text. Where this differs from the lines below or from the
  design document, it wins.
- **The owner's five models at the start.** Claude Opus 5.5, GPT-6.2 Astra and Grok 4.7,
  each on its direct and its OpenRouter entry, start on `standard`, with `extended` as the
  challenger, benched Grok first (cheapest) and Astra last. Qwen 27B (`qwen3.8:27b`,
  confirmed by the owner 2026-12-03) and gpt-oss-120b start on `compact`, and the tuned student
  (base `qwen3.5:4b`) gets it by being local. The chosen tags, sizes and capabilities are
  re-checked with
  `ollama show` before the selector ships.
- **The choice holds for the run.** It is made at the run's first model call and cached per
  design and run, like the narration decision. A run that is not a design run never reads
  the store.
- **Pins and a switch.** `variants: {routing, pins, local_class}` in the cad-design block
  under `plugins:`, defaults in code and a commented example in `config.example.yaml`, so
  there is no `config_version` bump. `routing: off` restores today's brief for every model.
  PyYAML reads an unquoted `off` as `False`, so the config check reads `False` as `"off"`,
  as `config/memory_config.py` does for `mode: off`; a plain string check would fail
  `install()` and take the whole design page down with the switch meant to make it safe.
- **Recorded.** Each run stores its variant, the reason, the window class and the family
  key, in the trace and the `cad-design.trace/1` export; the Library shows them beside
  "Answered by" and filters on them. The export keeps the loop card and still strips only
  `DETAIL_NOTE`.
- **A bench decides, never a guess.** Owner-started only: 6–8 single-body and 4 multi-body
  tasks, each graded by cadkit's numbers against an `expect.json` (bodies, bounds within
  0.5 mm, closed solids, checks, print problems, a call budget), one run at a time, grouped
  by model, cancellable. `extended` replaces `standard` only on superiority (a one-sided
  sign test at p ≤ 0.1 and no more hard failures); `compact` stays for the local class on
  non-inferiority. A verdict goes stale when the variant text or the model changes.
  Ordinary runs are shown as advisory evidence and never change routing. Prompt to Bench's
  `run_bench.py` stays an outside probe, run from its own clone.
- **Phases, each its own pull request.** The shared skill pass (landed, FORK.md §61);
  the model signal; the variants, selector and record; the bench; then extras measured one
  at a time (tool parity, a design-state line, a design-run tool subset). The numeric eye
  check for text-only models landed with the skill pass as `cadkit.py section`. The collection, this item and the design doc are done.
- **What it costs every request.** A request that is not a design run: 0 tokens, as the CAD
  rule above requires. `standard` adds 0. `compact` and `extended` add an estimated 110–310
  fixed tokens to a design run, with the card under 600 characters, which leaves Ultra at
  least 1,135 tokens under `FIXED_REQUEST_ALLOWANCE_TOKENS` on a 32K window (estimates of
  2026-12-01; the change re-measures and dates them). Ultracode design runs, already over,
  get `standard`. `ModelTraits` costs no prompt token.
- **The collected texts are inputs, not skills.** `docs/skill-library/cad/` informs the
  wording; nothing there is loaded, and wording that stays close to a source carries its
  credit (Prompt to Bench's text is CC BY 4.0).
- **History search on design runs (moved here from item 79, A7, on 2026-12-08).**
  `task_continuity` (`task_note`, `history_search`, `history_read`) stays off in the stock
  config. The bench evaluates it on design runs only, after item 79's compaction fixes
  (A1, A3, A4) and only if recall failures remain. Switched on for every run, its schemas
  cost 371 tokens in short form and 767 in full, plus a contract line of about 70: the
  short form alone takes a fresh Double Plus Ultracode request (11,906 fixed tokens) past
  `FIXED_REQUEST_ALLOWANCE_TOKENS`, and every cloud request pays about 770 more.
  Design runs alone need a generic extension hook that adds tools to one run, which does
  not exist yet and is an extension-API change with its own review. The evaluation states
  the measured cost per mode and keeps non-design requests at 0 tokens.

**Key files** — `skills/public/cad-modeling/`, `tests/skills/test_cad_modeling.py`,
`docker/sandbox-cad/smoke.sh`,
`backend/packages/extension-api/deerflow_extension_api/` (`contracts.py`, `placement.py`,
`__init__.py`), `backend/packages/harness/deerflow/extensions/policy.py`,
`backend/packages/harness/deerflow/agents/lead_agent/agent.py`,
`backend/packages/harness/deerflow/agents/middlewares/tool_error_handling_middleware.py`,
`examples/deerflow-extension-cad-design/deerflow_extension_cad_design/` (`notes.py`,
`middleware.py`, `__init__.py`, a new `variants.py`, `traces.py` and `trace_middleware.py`
for the run record in `trace_runs`, `export.py`, `store.py` for page pins and unlogged
runs), `examples/deerflow-extension-cad-design/ui/` with `build.mjs`, which builds it into
the package's `static/dist`, the extension's snapshot under `backend/extensions/sources/`, `backend/tests/test_context_fit_critical.py`,
`config.example.yaml`, `docs/guide/cad-design.md`, FORK.md §58, and
[docs/model-aware-skills.md](docs/model-aware-skills.md), which holds the full design, the
phases with their tests, the risks and the owner's open decisions.

**Done when** — the shared skill pass lands with its tests and smoke render, and
`test_context_fit_critical.py` passes unchanged; an extension built without the new field
still loads, and `ModelTraits` reports locality, window class and compaction room correctly
for the six cloud entries, a synced `gpt-oss:120b` and `qwen3.8:27b`, a hand entry on
`ChatOllama` and a model without tools; `standard` is byte-identical to today's brief and
`routing: off` restores it everywhere, including written unquoted in `config.yaml`, loaded
through `safe_load_guarded` and handed to `install()`; the selector's table test covers the five models at
their default and VRAM-sized windows, pins, the clamp, Ultracode options and unknown
traits; a design run on `gpt-oss:120b` reaches the model with `compact` through the real
lead-agent assembly; every mode fits the 32K allowance with every variant except the two
Ultracode modes, which send exactly `standard`; non-design runs read nothing from the store;
the Library shows and exports each run's variant and reason; the bench grades fixture runs,
applies the sign test and marks stale verdicts; and on the owner's RTX 3090 rig, a bench
round of `compact` against `standard` on gpt-oss-120b and Qwen 27B, then `extended` against
`standard` on Grok 4.7, has dated results in FORK.md §58 — the acceptance check, named as
such.

---

## 70. Old tool results masked, not summarised

**Goal** — On a long run, a tool result older than the last few turns is replaced in the
request by a one-line pointer (tool, arguments, size, the path of its saved output), so the
window fills with reasoning and recent evidence rather than stale output.

**Why it fits** — Local 32K models are the fork's cheap tier, and their window fills with
tool output long before it fills with reasoning. JetBrains' "The Complexity Trap" (NeurIPS
2025 DL4C workshop, arXiv 2508.21433) found observation masking cut cost by more than half,
matched or beat LLM summarisation (Qwen3-Coder 480B: 53.8% → 54.8% solved), and that a
hybrid saved a further 7–11%. Masking costs no model call; summarisation costs one.

**Depends on** — nothing. The externalised tool outputs (`tool_output_budget_middleware.py`,
`TOOL_OUTPUT_PERSISTENCE.md`) already give each large result a path to point at.

**Scope**

- A request-time transform (not a state rewrite: the thread keeps every result) that masks
  tool messages outside the last N model turns; N per window class, small windows first.
- Never mask a result the current turn references, an error the model has not acted on, or
  a receipt the delegation ledger cites.
- Summarisation (`summarization_middleware.py`) triggers on what is left after masking.
- Measure with item 25's suite or `make drift-eval`: tokens per run and task outcome, masked
  and unmasked, on one local and one cloud model.

**Key files** — `agents/middlewares/` (a new masking middleware beside
`summarization_middleware.py`), `context_window_guard_middleware.py`, `config.example.yaml`.

**Done when** — a 40-tool-call run on a 32K model sends fewer tokens per request with masking
on and the same outcome; masked messages point at a file that exists; the context-fit
critical check still passes; masking is off for a model above a configured window. Since
item 79 the stock Claude Opus 5.5, Sonnet 5.5 and Grok entries declare windows of 500K–1M,
so that threshold also decides whether those cloud runs mask: choose it with them in mind.

---

## 72. Checks that run themselves after an edit

**Goal** — After a successful edit, the repository's own fast check (linter or type checker)
runs on the touched files and its first errors are appended to the tool result, the way an
editor's language server reports them.

**Why it fits** — §55 warns when an edit leaves a file unparseable and §60's
`detect_checks.py` finds a repository's check commands, but the model still has to decide
to run them. opencode feeds LSP diagnostics back after edits, and its docs recommend command
line linters where a language server is heavy. A deterministic check replaces a model's
self-review with a fact.

**Depends on** — nothing; it reuses `detect_checks.py`'s detection.

**Scope** — opt-in `harness_guard.check_after_edit`; only checks that take a file list and
finish within a few seconds (ruff, eslint, tsc on the project, gofmt, clippy is too slow);
run in the sandbox, time-boxed, result capped to a few lines; advisory like §55's syntax
warning, never a block.

**Key files** — `deerflow/sandbox/tools.py`, `harness_guard_middleware.py`,
`skills/public/verification-before-completion/scripts/detect_checks.py`.

**Done when** — an edit that introduces an unused import in a ruff project returns `OK`
plus the ruff line; a project without a fast check returns plain `OK`; a hung checker is
killed at the time box.

---

## 74. A new skill with a script must pass its test

**Goal** — When the agent saves a skill that contains a script, the save goes through only if
a test for it passes in the sandbox.

**Why it fits** — The learning loop (FORK.md §55) already reminds the agent to save a
procedure and retires unused skills. SkillsBench (arXiv 2602.12670) found that self-written
skills without checks slightly hurt (−1.3 points) while curated ones helped (+16.2).
Detecting repeated procedures automatically was dropped on 2026-12-31: the reminder covers it.

**Depends on** — nothing. It matters only while `skill_evolution` is on, which it is not by
default.

**Scope** — `skill_manage` asks for a test file when a new or changed skill has a script, runs
it in the sandbox with a time limit, and refuses the save with the test's output when it
fails. A skill without a script saves as today, and the user still approves the first save.

**Key files** — `backend/packages/harness/deerflow/tools/` (`skill_manage`),
`backend/packages/harness/deerflow/skills/learning.py`.

**Done when** — a skill whose script has no passing test cannot be saved, and the refusal
shows why.

---

## 75. Local first, cloud on a failed check

**Goal** — A delegation of a kind marked for it starts on a local model and is retried once on
a cloud model when a check that a program can decide has failed.

**Why it fits** — Local where it can be, paid where it must. No routing model is needed. The
limit is that somebody has to attach the check: acceptance criteria are optional, and only
some can be decided in code (`acceptance_checks.py`).

**Depends on** — items 66 (a model per kind) and 72 (the check that runs after an edit).

**Scope** — an optional `escalate_to` model per kind, off by default; one retry, with the local
attempt's report as context, when a decidable criterion or item 72's check failed; spend caps
count both attempts; the card names both models.

**Key files** — `backend/packages/harness/deerflow/subagents/` (`executor.py`, `routing.py`,
`acceptance_checks.py`), `backend/packages/harness/deerflow/tools/builtins/task_tool.py`.

**Done when** — a `coder` delegation whose check fails locally is retried once on the cloud
model and its card names both; one that passes, or has no decidable check, never reaches the
cloud.

---

## 79. CAD fixes: a design run as good as the vendor's own chat app

**Goal** — The same request on the same model gives a part on the Designs page that is as
good as the one the vendor's own chat app gives. The fixes are listed, grouped and marked
with how far each was checked, in [docs/cad-parity-fixes.md](docs/cad-parity-fixes.md).

**Why it fits** — The fork's point is one place for every model the owner pays for. A
review on 2026-12-08 read the code, ran no model, and found reasons in this repository for
the same model doing worse here: compaction starts at 32,000 tokens on a 500K or 1M window
and keeps about ten messages; the newest Claude models lose their earlier thinking after
every render, because the harness rewrites the front of the conversation; a
ChatGPT-subscription model never sees a render, and a model with vision sees one for a
single call, drawn without a depth buffer; and the skill holds the model to OpenSCAD
2021.01 with no library and a seven-command checklist. On the subscription routes three
fixes (C1, C2, B3) also depend on what the provider's endpoint accepts. Items 76 to 78 added
checks; this item removes what stands between a frontier model and using them.

**Depends on** — item 69's bench for the measurement in *Done when*; it is not built yet
(the model signal and the selector come before it). The fixes themselves wait on nothing
unshipped here; E2 waits on OpenSCAD's next stable release, or the owner's pick of a 2026.11
release candidate. The waiver order in FORK.md §61 applies to every cadkit change, and the rule
that a CAD change states its cost per request applies to every prompt change. The owner
removed FORK.md §58's "a page has no business with uploads" on 2026-12-12, which C6
needed. The owner decided E1 on 2026-12-11: CadQuery becomes a design language of its
own, in item 80.

**Scope** — one pull request per fix, or per few fixes that touch the same files, in the
suggested order; a cadkit change is two, the waiver preapproval first (FORK.md §61); a fix
that grows becomes its own item. The fixes, by group:

- **A. What the run remembers.** The compaction trigger follows a large window; more than
  ten messages kept; the summary shown whole; the skill's pages and the first requirements
  message survive.
- **B. What the model keeps of its reasoning.** What follows the system message stops
  being rewritten, a viewed render stays in the conversation, and Grok on the CLI proxy
  gets its reasoning back if the proxy takes it.
- **C. What the model can see.** Image input on the ChatGPT-subscription transport, then
  its flag; the Grok and Kimi catalog key read from a live answer; the section numbers for
  every model; the picker shows which models can see; a sketch can be attached.
- **D. The picture.** A depth-buffered render with edges in place of the matplotlib figure.
- **E. The tool.** One command for the check cycle; a current OpenSCAD; how to round an
  edge; the concept question no longer blocks a first version; and a B-rep body where
  OpenSCAD cannot make the shape, which item 80 delivers as a CadQuery design.
- **F. Effort and output.** Claude on the API is sent an effort; a higher mode reaches the
  model's top level; Flash does not stick to new designs; the recorded effort is the one
  sent.
- **G. Run length and guards.** A step budget counted in turns; a bash edit counts as
  progress; the write gate stops blocking the model's own writes.
- **H. Asking the user.** A question shows as a question and is a valid place to stop.

**Key files** — `config.example.yaml` (`summarization`, `tool_artifacts`, the model
blocks), `agents/middlewares/` (`summarization_middleware.py`,
`durable_context_middleware.py`, `view_image_middleware.py`,
`loop_detection_middleware.py`, `read_before_write_middleware.py`), `tools/artifact_registry.py`,
`models/` (`preserved_thinking.py`, `openai_codex_provider.py`,
`chatgpt_subscription_auth.py`, `subscriptions.py`, `factory.py`),
`skills/public/cad-modeling/` (`SKILL.md`, `references/`, `scripts/cadkit.py`),
`docker/sandbox-cad/`, `examples/deerflow-extension-cad-design/` (the design extension's
source; `backend/extensions/sources/deerflow-extension-cad-design/` is its bundled copy),
`frontend/src/core/models/reasoning.ts`, `frontend/src/core/threads/run-context.ts`.

**Status (2026-12-09)** — Most fixes landed, whole or in part, in #191 to #204;
[docs/cad-parity-fixes.md](docs/cad-parity-fixes.md) has a row for every entry and a
section on what is left. C6 (with H3) and G1 landed on 2026-12-12 after the owner's
decision, and E1 moved to item 80 on 2026-12-11. Still open: C1's flag, C2, A2's ChatGPT tag and the Grok halves of B3 and F2
wait for a live check of each endpoint; A1's other model windows wait for a model audit;
and E2, with G4's image limits after it, waits for a stable OpenSCAD release after 2021.01
(or the owner's pick of a 2026.11 release candidate) and a host with Docker that reaches
files.openscad.org; CI builds and smoke-tests the image. A7 moved to item 69, E3 to item
77 (its threads and gears on to item 80), E7's "Think concisely" to item 37 and E4's parse pass to item 78, which landed it; C4's subagent half is
declined under *Deliberately not*. B2, though landed, leaves two questions: whether its
four-image cap rises (item 69's bench), and a fallback chain's non-vision model now gets
images on more calls. The item stays until every entry is landed, declined or moved, item
69's bench shows the gain, and the owner's own comparison prompts come out as well here as
in Claude's app on the Claude API route (*Done when*).

**Done when** — every entry in `docs/cad-parity-fixes.md` is landed, declined under
*Deliberately not*, or moved to an item of its own; item 69's bench shows no fall on any
task and a gain on the complex ones on the Claude API route, and on each subscription route
as far as its endpoint allows; and the owner's own comparison prompts come out as well here
as in Claude's app on the Claude API route.

---

## Deliberately not on this roadmap

**GPU passthrough into the sandbox container.** The shipped media work (FORK.md §23)
deliberately runs ComfyUI as its own long-lived service instead. `LocalContainerBackend._start_container` builds its
`docker run` argv by hand and has no `--gpus` flag; adding one is a few lines, but sandbox
containers are per-thread, `--rm`, warm-pooled and idle-reaped, so every new conversation
would reload tens of gigabytes of weights, and a models directory is large stateful data
with no business inside an ephemeral container. The fork already answered this question
once for local inference: Ollama runs on the host and containers reach it through the
mapped host-gateway alias.

**Fine-tuning or LoRA training on the host.** Tempting next to a card that already holds
diffusion checkpoints, and wrong for this fork. Training is a long-running, stateful,
babysat job with its own dataset management and its own failure modes; the fork is an
*inference consumer* whose whole GPU story is one card with tenants that evict each other
(FORK.md §23). A training run holds the card for hours, which breaks every other feature on
the machine for as long as it runs. Where it is wanted, FrontalRobotomy runs it, reached
through its runtime's door, and a queued run starts only when no run of this fork is active
(item 67). Items 40–42 and 65–68 do not reverse this.
Item 67's level 3 asks FrontalRobotomy to queue a run, on an admin's yes or a preset inside
the operator's ceiling; the run, its data and its failures stay there.
FrontalRobotomy keeps the trainer, on the daily PC; this fork opens its page, lends it the
model list, and takes a turn on the card. The trainer does not move into the Gateway.

**A tuned specialist as a chat, lead or subagent model.** FrontalRobotomy's specialists are
tuned on one exact prompt, answer with a block program and call no tools; one inherited
sampling setting was enough to make a tuned copy close its blocks with braces
(FrontalRobotomy FEATURES.md §6, 2026-11-21). Item 65 keeps them out of every picker. A
subagent gets a model of its own from the ordinary list (item 66). The subagent the owner
describes as "split into two" is the `coder` on an ordinary model, which cleans up; the
specialist is the tool that drafts, called by the `coder`, or by the lead in a mode
without subagents (item 68).

**Memory search by meaning, and a vector database (former item 21).** The default memory
keeps at most 100 facts and puts them into the prompt within 2,000 tokens; it never searches,
so an embedding index would change almost nothing. `memory_search` belongs to the opt-in tool
mode, which ranks by words. The backend registry offers `mem0`, `honcho` and `openviking` for
anyone who wants a managed store. Revisit if memory outgrows what fits in the prompt.

**Model downloads started from the chat (former item 16).** `make comfy-model-add` already
adds an image or video model with one command and checks a checksum. A tool that lets a
conversation start a download of many gigabytes adds a risk to something done a few times a
year. Whatever is built later, the operator sets the limits and not the agent, and nothing
installs ComfyUI custom nodes: those are code that runs next to the graphics card and the
owner's files.

**Skills found by search on a small window (former item 71).** A small-window request lists 38
short names, and the descriptions already load on demand. Replacing the names with a search
saves little and risks that a small model never finds the right skill. Revisit when the names
no longer fit.

**MCP tools as code in the sandbox (former item 73).** Results over the size limit are already
saved to a file with a short preview, and tool lists load on demand, so most of the saving is
there. A bridge that lets a script call the tools is costly to build, approves less precisely
than a single call, and widens what injected text can reach.

**Building on desktop / computer-use control.** The 2026-12-30 upstream merge brought
upstream's `computer_use` ([guide](docs/guide/computer-use.md)). It ships off, starts every
session with an approval, and is never given to a subagent. This fork carries it that way
and builds nothing on it, for the reason this entry already gave. The most-starred local
agents of 2026 got there by driving the whole machine — browser, terminal, files — and the
pull is obvious. The fork already has the useful half of it: `browser_automation`, the fetch
backends, and a sandbox where code runs under a contract. Unconstrained control of the host
session is the one surface where a prompt injection stops being a bad answer and becomes a
keystroke. Items 36 and 23 exist because the *current* exposure already
needs an approval and its tests; widening the reach to the desktop before those land has the
order backwards.

**Grok's realtime Voice Agent API.** Speech-to-speech over a long-lived socket is a
different feature from the push-to-talk Grok voice tier (FORK.md §43): it needs a WebSocket audio path
through nginx, holds the microphone open for the whole session, and sends all of it to
xAI. Push-to-talk dictation and item 19's local read-aloud are what this fork wants; a realtime
cloud agent would make the opposite the default.

**Raising the context clamp until the book fits.** `scripts/sync-ollama-models.py` clamps
`num_ctx` at 32,768 so a 128K-native model does not allocate a KV cache the GPU cannot hold
(FORK.md §1). No local window holds a 539K-token cookbook anyway, and Chroma's *Context Rot*
found reliability falling with input length even inside the window. A bigger window moves
the cliff; the reading in parts that FORK.md §45 extended, and item 35, remove the need to
stand at it. Item 79's 150,000-token compaction ceiling for declared cloud windows follows
the same reasoning: 15% of a 1M window, well short of the cliff.

**A downloadable desktop app.** An installer for Windows, macOS and Linux was the first
shape of the CAD idea behind the CAD items. This fork is a server reached from a browser,
the Script workflows extension does not run on a Windows Gateway, and packaging a geometry
kernel for three systems is a project of its own. The items give up the installer and keep
everything else.

**A CAD tool that executes what the model wrote in the Gateway.** On the default sandbox
the shortcut is obvious: `exec` the script in the Gateway with a trimmed set of builtins,
or run OpenSCAD there as a "render" or a "check" of the model's file. A trimmed `exec` is
not a boundary, and the default sandbox has no shell because `LocalSandboxProvider` is not
an isolation boundary either. The rule is: model-written CAD code runs **never in the
Gateway, and only in the per-thread container** (FORK.md §58), on the CAD image that
`make sandbox-enable MODE=container IMAGE=cad` selects. An install without container mode
gets the setup commands, not a fallback. A Gateway-side MCP server or extension that runs
scripts is the same shortcut under another name. The two earlier routes are gone: item 44's
allow-list interpreter (FORK.md §51) and the first design page's renderer in the browser.

**A CAD model trained here.** Tuning a small model on CAD code is plausible on one 24 GB
card, and it is still training. It stays with FrontalRobotomy under the fine-tuning entry
above. The design page's version folders (the model, its meshes and its checks) are what
this fork could hand it.

**Driving a desktop CAD program.** SolidWorks, or any other program operated through its
window, is the computer-use surface this file declines to build on.

**build123d as the language the model writes.** CadQuery became a design language of its
own on 2026-12-11 (item 80), beside OpenSCAD; that reversed the CadQuery half of this
entry, which had accepted OpenSCAD's costs: no true fillets or chamfers, meshes rather than
an exact solid, and no analytic holes to measure. build123d stays out. It has no
head-to-head result over CadQuery and less training data behind it, and 0.13 needs OCP 8
where the image's CadQuery 2.7.0 runs on OCP 7.8, so the two cannot share a kernel. 

**STEP preview in the browser.** The CAD model preview (FORK.md §56) was once planned with
a second step that read STEP files through an OpenCascade WebAssembly build. `occt-import-js.wasm` is 7,604,031
bytes, over the 4 MiB per-asset cap; it is LGPL-2.1 and was last published in 2024-12; a
Worker in the opaque origin cannot fetch a separate WASM file; and it is a second OCCT
build that tessellates on its own. `cadkit.py` already writes each body's STL and a GLB from
the same meshes the STEP is made from, so those are the preview and the STEP is the
download.

**A hosted text-to-CAD backend.** Zoo (KittyCAD), Onshape FeatureScript and CADAM are cloud
geometry engines: the design leaves the machine, they return KCL or meshes rather than a
script the user can edit, and they charge by the minute. That is the opposite of a
local-first fork with an offline switch.

**An OS process sandbox for full scripts without Docker.** bubblewrap and srt run on Linux
only and Seatbelt on macOS only, so each covers one of the supported hosts; Ubuntu 24.04
restricts the user namespaces they need through AppArmor; and each would need its own
security review. The container is the CAD route (FORK.md §58), and an install without
Docker gets the setup commands instead.

**A FreeCAD file from a model-written script.** Item 50, since dropped, offered an image
variant that wrote a native `.FCStd` beside the STEP. Opening a crafted `.FCStd` runs code in FreeCAD
before 1.1.2 (CVE-2026-34789), so a file the model's script wrote would carry that script's
reach out of the container and onto the user's unsandboxed desktop. The STEP stays the file
to edit.

**Sending a job to a printer.** Slicing now runs in the container: the CAD image carries
PrusaSlicer (AGPL-3.0, installed from Ubuntu's archive into an image each operator builds
locally; this repository distributes no binary), and `cadkit.py print --slice` reports grams
and time without supports and writes `print.gcode`. Sending a job is a consequential action
that waits for item 36. If it is wanted, it comes later as a separate, optional extension
that takes the G-code or the 3MF from a version folder.

**A CAD-specific repair store, and other CAD extras.** Repair patterns go into the
`cad-modeling` skill's references through the skill learning loop (FORK.md §55), and each
version folder keeps the `model.scad` it was rendered from for follow-up edits. Consensus
sampling, FEA (the loop works the loads out by hand), DXF export, parameter sliders (they
left the design page with the browser renderer, and a slider that re-renders would start a
container render on every drag), and remixing uploaded STEP files have low measured value
for this user now, and each needs new UI.

**A collected CAD skill loaded as a live skill.** The published CAD skills in
`docs/skill-library/cad/` were written for other tools (an MCP server, the `cad` CLI,
agentcad, FreeCAD), and some tell the agent to install them. None was shown to work on a
small local model. Loaded beside `cad-modeling`, each would add an index line to every
small-window request and a second procedure that contradicts the first. They stay text
that item 69 reads; what it adopts is written into `cad-modeling` in this repository's own
words, with credit where the wording stays close.

**A separate public skill per model or family.** A `cad-modeling-local` beside
`cad-modeling` would put a second name into every small-window request, where the tightest
mode has about 190 tokens to spare (measured 2026-12-01: 188 under the 12,000 allowance,
Double Plus Ultracode with `shared_workspace: read`, through `test_context_fit_critical.py`'s
own helpers). It would also split `cadkit.py`'s documentation in two, and drift. Item 69 keeps one skill and varies the brief that points into it. A generic
`SKILL.<profile>.md` sibling waits until a second skill needs text per model.

**A subagent on a vision model looking at a render for a text-only lead (item 79, C4).** The
lead cannot tell which subagent models read images, so a delegation can be wasted; `task`
exists only in modes with subagents; and a line in the design brief would cost every design
run and change item 69's `standard` brief (FORK.md §61). A text-only model says in its
report that it could not look instead. Revisit once the brief or `task` names the models that
read images, which `supports_vision` on `/api/models` (item 79, C5) may make possible.
