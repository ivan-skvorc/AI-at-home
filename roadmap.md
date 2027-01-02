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
number stays retired like 12–15; the rest of 34, the mark on a model with an unknown window,
followed on 2027-01-01.

Item **37** came out of the prompt pass in [FORK.md §47](./FORK.md): a brand-new Flash chat on
a 14B Ollama model was refused because the system prompt and tool schemas alone outgrew its
window. That pass shrank the one prompt every model gets; item 37 is the next step, a prompt
shaped for the model that reads it.

Items **38–39** came out of tuning those windows: once each local model's `num_ctx` was
sized to its GPU and a q8_0 cache, nothing showed what a conversation actually used of it.
Both landed: the context number (38) in [FORK.md §69](./FORK.md), input and output apart on
the Token Usage page (39) in [FORK.md §48](./FORK.md). Their numbers stay retired like 12–15.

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

Items **70** — old tool results sent as pointers — and **72** — the project's own checker
after an edit — landed the same day: see [FORK.md §65 and §55](./FORK.md). Their numbers
stay retired like 12–15.

On **2027-01-01** every open item was checked against the repository once more, and what fitted
was built in one round. Finished, with their numbers retired like 12–15: **17** (FORK.md,
*Full sandbox runs*), **19** (§24), **20** (§1), **23** (§68), **34** (§45), **35** (§25), **36**
(§67), **38** (§69), **41** (§74), **49** (§71), **52** (§72), **65** (§1), **66** (§3) and **75**
(§60). **22** and **74** did not fit and are under *Deliberately not*. **18**, **25**, **37**,
**42**, **60**, **69**, **79** and **81** are built as far as this repository goes and keep what
needs the owner's phone, server, keys or decision. **24**, **40**, **67** and **68** wait, and
each says why.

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

Items **82** and **83** came from the owner's question on 2027-01-02 whether build123d, driven
by a coding agent such as OpenCode, should replace OpenSCAD and CadQuery or join them. Neither
is worth building today; the reasons are under *Deliberately not*. The look found two things that
are worth it: nobody has measured which of the languages here suits which of the owner's models
(82), and those toolkits let a person point at a face of the part (83).

---

## At a glance

Open items, one line each. The full orchestrator prompts follow.

- **18. The chat header fits a phone** — built; the owner's pass on a real phone is
  open.
- **24. Move to the maintained MCP library** — waits for the successor of the archived
  adapter to be stable; still beta on 2027-01-01.
- **25. A before-and-after score for the agent** — the bench is built; the first rows
  are the owner's.
- **37. A short prompt note per model family** — drafts and the comparison are built;
  each note waits for a recorded win.
- **40. newsdesk calls models through this fork** — waits for a caller: newsdesk has a
  client of its own now and keeps off this Gateway's network.
- **42. A chat waits for a training run** — built; a real training night, and a signal
  from a page on the PC, are open.
- **60. The deviation monitor's live acceptance** — the option is built; off and on, one
  local and one cloud model, are the owner's.
- **67. Specialists from Settings** — waits for FrontalRobotomy's runtime (its items 21,
  22, 28, 35 and 37): a published coding specialist is found by its use tag, fetched,
  scored on this machine and removed, by a press or by a level an admin sets.
- **68. A coding agent built from specialists** — parked: the first specialist measured
  passed fewer tasks than the big model alone.
- **69. CAD instructions by model: measure them** — the texts and the bench are built; the
  owner's own runs decide which of them stay.
- **79. CAD fixes: a design run as good as the vendor's own chat app** — built, with
  OpenSCAD 2026.12-RC2 in the image; Kimi's image key, item 69's bench and the owner's
  comparison are open. The fixes are listed in
  [docs/cad-parity-fixes.md](docs/cad-parity-fixes.md).
- **81. Each model family runs with its vendor's settings** — built; the owner's
  comparison, Flash's thinking and two provider details are open.
- **82. The CAD language that suits each model** — open: the bench compares languages, the
  owner's runs say which one each model writes best, and only a result brings in build123d.
- **83. Point at a face in the preview** — open: a click on the part puts the body and the
  place into the next message.

**Suggested order** (2027-01-02). Only 82 and 83 start with code here. 82's bench part comes
first, so that its language rounds run in the same session as 69's; 83 waits for nothing. Then
the owner's own runs on the server, in one session: 81's before and after with 25's first rows,
then 60 in the same session and 69's and 82's rounds once the new CAD image is built; 37 after
81 is settled. 18 needs a phone, and 42 its lock file before regular training nights. 24, 40,
67 and 68 wait for something outside this repository, and each says for what.

A stable, cacheable prefix is not listed: `DynamicContextMiddleware` keeps the system prompt
static, `claude_provider.py` sets cache breakpoints and the usage store counts cached tokens,
and since item 79 (B1, FORK.md §62) the durable-context message right after the system prompt
no longer changes at each render, only at compaction, a skill read, a goal, task-note or
delegation change, a listed handle's first use or eviction, and a reference captured
outside a result's text (listed at once). Since the 2026-12-30 upstream merge the stock
Claude blocks use `ClaudeChatModel`, which sets explicit cache breakpoints; an older
`config.yaml` that still names `ChatAnthropic` sends no `cache_control`.

**Suggested order for 79** (see *Where item 79 stands* in
[docs/cad-parity-fixes.md](docs/cad-parity-fixes.md)). The live checks ran on
2027-01-01 and settled C1, A2, B3, B4, F2 and Grok's part of C2, and the image has a current
OpenSCAD (E2). Next, item 69's bench measures the gain on the owner's server, once the new image
is built there, and the owner's comparison closes the item.

**69**'s skill pass, model signal, choice of text and bench landed (FORK.md §61 and §66); what
is left is running the bench. Item 37 should take the same model signal and family names rather
than add a second set.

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

## 18. The chat header fits a phone

**Goal** — The chat route has no horizontal overflow at 390px, and everything reachable on
desktop is reachable there.

**Where it stands (2027-01-01)** — Built: on a phone, upright or held sideways, the secondary
header actions are under **More**, and `frontend/tests/e2e/phone-layout.spec.ts` holds both
chat pages to 320 to 390px upright and to 667 and 844px sideways (FORK.md §16). It has been
seen in headless Chromium only.

**Scope** — A pass through a chat on the owner's phone: touch, the on-screen keyboard, the
browser's own bars. What it finds is a new, small fix.

**Done when** — the owner has used the chat on a phone.

---

## 24. Move to the maintained MCP library

**Goal** — The fork's MCP client stands on a library somebody maintains.

**Why it fits** — `langchain-mcp-adapters`, which every MCP tool goes through, was archived on
2026-09-17 and does not accept version 2 of the MCP SDK. Nothing is broken: servers on the
new SDK still serve older clients. Its successor, `langchain.mcp`, is in the stable `langchain`
package since 1.5.0 and still marked beta in 1.7.1 (checked 2027-01-01). Until the move, `mcp`
is held below 2.

**Checked 2027-01-01: waits.** Nothing is broken, and the successor is not stable.

**Depends on** — `langchain.mcp` being stable and upstream moving to it, or a server somebody
wants that refuses the 2025-11-25 protocol. Until one of the two, this item only waits.

**Scope**

- Replace the archived adapter and move to SDK 2, keeping the session pool, the tool cache
  and the durable task drivers working. The stateless core removes sticky sessions, which is
  what `session_pool.py` is built around.
- Leave the stdio launch policy (`routers/mcp.py`) as strict as it is.
- The fork still imports the adapter in `mcp/session_pool.py`, `mcp/task_tool_caller.py` and
  `mcp/tools.py`. Upstream imports it only in `tools.py` since 2026-12-31, so taking that
  upstream change is the first step.
- The successor needs `langchain` 1.7, `langgraph` 1.3, `langchain-core` 1.9.4 and
  `fastmcp` 4.0.11.

**Key files** — `backend/packages/harness/deerflow/mcp/`,
`backend/packages/harness/pyproject.toml`, `backend/uv.lock`.

**Done when** — the MCP suites pass on the new library, and a server on either protocol
version works.

---

## 25. A before-and-after score for the agent

**Goal** — "Did that change make it worse" gets a number.

**Built 2027-01-01** — `make agent-bench` (FORK.md §25b): five everyday tasks graded by a program. `LOG=1` prints one dated row per setup, to paste into `docs/agent-bench-log.md`.

**Open, on the owner's server**

- A first row for the daily local model and one for a cloud model: `make agent-bench MODEL=... SETUP="as it is" ROUNDS=3 LOG=1`.
- `tool_output.masking` on and off on a model with a small known window, `TASKS=long_run`.
- The proof that a setup made worse on purpose scores lower: memory switched off, and a much smaller model.

**Done when** — those rows are in the log and the worse setups score lower.

---

## 37. A short prompt note per model family

**Goal** — The lead agent's system prompt gets a few lines that fit the family of the model reading it, where measurements show that they help.

**Built 2027-01-01** — `make agent-bench MODEL=... NOTE=...` runs every task with and without a note (FORK.md §25b), and drafts for the seven families with evidence are in `backend/scripts/benchmark/agent_bench/notes/`. No chat is told any of them. Qwen, Nemotron, Muse Glimmer and DeepSeek have no draft: the evidence names no wording that helps them (`docs/model-family-notes.md`).

**Open**

- The comparisons, on the owner's server, with item 81's settings as they will stay: at least one local and one cloud family, three rounds each.
- Only for a note that won: a table from family to text and log row in the lead agent's prompt code, with one switch that turns all notes off. An unknown model gets the plain prompt and a saved `SYSTEM_PROMPT.md` (FORK.md §19) still wins. The family names and the matching rule are `family_of` in the cad-design extension's `variants.py`; the harness must not import an extension, so it keeps a small copy that a test holds equal. No note may push a composer mode over `FIXED_REQUEST_ALLOWANCE_TOKENS`.
- The lead prompt's "Think concisely" on a design run (from item 79, E7): keep it, or drop it for the families whose measurement says so. That one needs item 69's CAD bench.

**Done when** — at least one local and one cloud family have a note with its comparison recorded, or the comparisons say that none is worth it and the item closes with that result.

---

## 40. newsdesk calls models through this fork

**Goal** — newsdesk names a model from this fork's list, and this fork performs the call. The
transport, the key and the Grok sign-in stay here.

**Checked 2027-01-01: does not fit yet.** Nothing would call the endpoint. Since this was
planned, newsdesk has built a complete client of its own (`newsdesk/llm/`: keys, the ChatGPT,
Grok and Kimi plans, the Responses API, fallbacks and spend caps) and reads this fork's
`config.example.yaml` every day, so the model names, prices and call rules are shared already.
Its plan also says that it shares no network with this Gateway, which has no login. What is
left to gain is one Grok sign-in instead of two and one spend cap; against it stands a new way
in that spends the owner's money.

**Depends on** — the owner's decision to lift newsdesk's "no shared network with the Gateway",
and the client change in StocktonRich or FrontalRobotomy. Both halves belong in one round, so
that the contract is tested by its caller. The contract is in
[docs/companion-apps.md](docs/companion-apps.md).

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

## 42. A chat waits for a training run

**Goal** — While FrontalRobotomy trains on the RTX 3090, a local chat says that it is waiting,
or uses the fallback, instead of fighting for the card.

**Where it stands (2027-01-01)** — The fork's half is built (FORK.md §70,
`docs/guide/training-signal.md`): it reads FrontalRobotomy's `gpu.lock`, or an address that
answers who holds the card, before each call to a local model. Off until
`DEER_FLOW_TRAINING_LOCK` is set.

**Scope**

- One real training night on the owner's hardware: a chat waits, says why, and answers when the
  training ends.
- A training that the page on the PC itself starts. It waits for FrontalRobotomy's roadmap items
  26 (an address of its own) and 27 (the lock on the PC); then only the address is filled in here.

**Done when** — the owner has chatted through a training night.

---

## 60. The deviation monitor's live acceptance

**Goal** — Measured evidence that the deviation monitor (FORK.md §57) stops real drift without stopping runs that were on task.

**Built 2027-01-01** — `MONITOR=` and `CADENCE=` on `make drift-eval MODE=agent` and on `make agent-bench`. Agent mode runs the named model, and a program decides between caught, false stop, missed, quiet and stopped early. The last one is no verdict: a check every few steps comes before there is an answer, so whether that stop was right shows only in the same run without the monitor.

**Open, on the owner's server** (cloud keys and one local 32K model; together with item 25's first rows)

- The four runs of `docs/guide/deviation-monitor.md`, *Measuring it*: one local and one cloud model, each with the monitor off and on every 3 steps. The judge defaults to the first configured model; name a strong one with `JUDGE=`.
- For each run that was stopped early: did the run without the monitor find the fact? Then count it as a false stop. `CADENCE=turns:1` decides every stop by itself.
- `make agent-bench` with the same monitor: each stop is a candidate for a false stop.
- Another cadence or a second judge only if the first results are unclear. If false stops are common, change the noise control or the prompt's bias, not the threshold of a critical check.

**Done when** — the results hold off and on pairs for both models, and FORK.md §57 says what the live runs showed and why its defaults stay or change.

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
specialist is not an ordinary model (FORK.md §1 keeps it out of every list): it is useless
without the harness that reads what it writes, and untrusted until it has a score taken here.
Both are FrontalRobotomy's runtime, the small piece that runs beside this fork (its roadmap item 28). So the download,
the score and the levels are the runtime's (its items 22, 35 and 37), and this fork holds
the setting, the button and the card that asks. A press and an answered card keep the rule of
FORK.md §71: a model in a conversation cannot start a download. A preset level 2 or 3 leaves
it: a model's call starts one, inside limits the operator wrote in `config.yaml`, because the
operator sets the limits and not the agent.

**Checked 2027-01-01: does not fit yet.** The page would be a screen for a service that does
not exist. FrontalRobotomy (2026-12-25) has no use tag or `specialist.toml` (its item 21), no
fetch or adopt (22, 35), no runtime with a door for this page (28) and no levels (37). A page
built against a stand-in would fix a contract the other repository has not written.

**Depends on** — FrontalRobotomy's items 21 (the use tag and `specialist.toml`), 22 and 35
(fetch, adopt, score), 28 (the runtime and its door for this page) and 37 (the levels).
Item 42 for the scoring run's turn on the card. The card needs a specialist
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
- **The card is new.** It is not the tool approval this fork has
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
  the fit indicator of Settings → Models (FORK.md §71).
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
- It does not touch ComfyUI checkpoints or ordinary Ollama models (FORK.md §71).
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
(83% fewer than FastAPI with one 27B model writing both; flowlang handoff, 2026-11-07).

**Checked 2027-01-01: does not fit yet.** The measurement it was parked behind was taken, and
the answer was no. FrontalRobotomy's table of 2026-12-07 (its FEATURES.md §17): a tuned 4B
model drafting and `qwen3.8:27b` cleaning up passed 6.0 and 6.3 of 14 held-out tasks, against
8.0 for the 27B alone, with about 10% fewer of its tokens per passed task and more seconds.
The item stays because the owner means to try another specialist. If that one does not save
either, this item and 67 go together.

**Depends on** — a specialist whose `eval cascade` table shows a saving, then FrontalRobotomy's
items 20 (the specialist tool) and 28 (the runtime). A model per subagent kind is here
(FORK.md §3).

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

## 69. CAD instructions by model: measure them

**Goal** — The owner's own runs say which of the texts a design run gets by its model help,
and the ones that do not are removed.

**Where it stands (2027-01-01)** — Built: the shared skill pass (FORK.md §61), and the model
signal, the choice by class and family, the notes and the bench (FORK.md §66). A design run is
no longer offered the five local media tools (FORK.md §58). None of the texts has been measured
on a model. The design is in
[docs/model-aware-skills.md](docs/model-aware-skills.md), the evidence for each note in
[docs/model-family-notes.md](docs/model-family-notes.md).

**Why it fits** — The owner's words (2026-12-01): "Is there a way to automate which skills get
used depending on which model is used?" The notes come from vendor pages and other people's
tests, some of them weak. A text that does not help still costs tokens on every call of a run.

**Depends on** — the owner's server and GPU: the bench starts real runs. Start it after the
shorter tool list, item 79's cadkit fix (E8) and the new OpenSCAD (E2) are on that server,
because a changed tool list, skill or image makes older results a different experiment.

**Scope** — bench rounds, started by the owner: `ARMS=compact,standard` on `gpt-oss:120b` and
`qwen3.8:27b`, then `ARMS=tuned,standard` on Grok 4.7, the cheapest hosted model with a note.
`LOG=1` prints a row for
`docs/cad-bench-log.md` and keeps it in the bench's `results/log.md`, which git ignores. A text that does not win is taken out or
pinned away; Gemma's note is the first to go.

**Key files** — `backend/scripts/benchmark/cad_bench/`, `docs/cad-bench-log.md`,
`examples/deerflow-extension-cad-design/deerflow_extension_cad_design/` (`notes.py`,
`variants.py`) and its copy under `backend/extensions/sources/`.

**Done when** — `docs/cad-bench-log.md` has a dated round for two local families and one hosted
one, and FORK.md §66 says which texts stayed and why.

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

**Depends on** — item 69's bench rounds for the measurement in *Done when*. The fixes themselves wait on nothing
unshipped here; The waiver order in FORK.md §61 applies to every cadkit change, and the rule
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

**Status (2027-01-02)** — Every entry that waits on nothing outside this repository is in;
[docs/cad-parity-fixes.md](docs/cad-parity-fixes.md) has a row for each and a section on what is
left. The owner chose the release candidate for E2 on 2027-01-01: the CAD image runs OpenSCAD
2026.12-RC2, and after measuring in it G4's limits of the image's own were declined. A rounded
CadQuery body passes (E8), and B2's two questions are closed. Still open:

- **Kimi's image key** (C2) waits for a connected Kimi plan. The owner ran the live checks on
  2027-01-01: ChatGPT and Grok plan models read images and follow the mode's effort, ChatGPT's
  window is known, and older xAI entries move to the client that keeps Grok's reasoning. Not seen
  live yet: a picture through the Grok plan, and one inside a tool result on the ChatGPT plan.
- **The final OpenSCAD release.** When it is out, the pin in `docker/sandbox-cad/Dockerfile` moves
  to it and E2's comparison is run again.

A7 is declined under *Deliberately not*, E3 moved to item 77, E1 to item 80, E7's "Think
concisely" to item 37; C4's subagent half is declined too. The item stays until every entry is
landed, declined or moved, item 69's bench shows the gain, and the owner's own comparison prompts
come out as well here as in Claude's app on the Claude API route (*Done when*).

**Done when** — every entry in `docs/cad-parity-fixes.md` is landed, declined under
*Deliberately not*, or moved to an item of its own; item 69's bench shows no fall on any
task and a gain on the complex ones on the Claude API route, and on each subscription route
as far as its endpoint allows; and the owner's own comparison prompts come out as well here
as in Claude's app on the Claude API route.

---

## 81. Each model family runs with its vendor's settings

**Goal** — A local model runs with the sampling and effort its vendor recommends, and the owner
has seen that this is better than before.

**Where it stands (2027-01-01)** — The sync writes each model's own or its vendor's sampling and
its effort levels (FORK.md §1), and one automatic "Continue" is built (FORK.md §73). Nothing was
measured: no local model was reachable when it was built, the "Continue" was tested with
scripted replies only, and the values of Qwen3.6, Qwen3.8, Gemma 4 and Nemotron 3.5 were seen
only as search excerpts.

**Scope**

- The owner compares the daily local model before and after, by hand or with item 25's bench:
  `ollama.vendor_settings: false` in `config.yaml` and a restart give the old entries until the
  next nightly rebuild. The same look shows whether the line "Stopped after announcing a step"
  appears under the right replies.
- Owner's decision: Flash on a local model still thinks. A model with levels now thinks at its
  lowest one there, and a model without levels thinks as it always did; titles and summaries
  think too. Turning it off is faster, but changes every Flash chat, and one host reports that
  Qwen without thinking repeats tool calls.
- `max_tokens` on the two direct DeepSeek entries and the effort of the Kimi entries, with the
  next model audit.
- OpenRouter's Kimi and DeepSeek entries do not send the reasoning back with a tool result. Its
  reasoning page, seen only as a search excerpt on 2027-01-01, says to send `reasoning_details`
  back; a client for it waits until an OpenRouter key is connected.
- `xhigh` and `max` on local models, when the locked `ollama` client accepts them (0.6.1 does
  not).

**Key files** — `scripts/sync-ollama-models.py`, `backend/tests/test_sync_ollama_models.py`,
`config.example.yaml`.

**Done when** — the daily local model was compared before and after, and the other
points are decided or moved to the model audit.

---

## 82. The CAD language that suits each model

**Goal** — The owner's own runs say which CAD language each model writes best, New design says
so, and a further language comes in only if it wins.

**Why it fits** — OpenSCAD is the default because small models write it best (FORK.md §64), which
was never measured here. In other people's tests the order depends on the model, and none was found
in which a local model of the owner's size writes CadQuery. One of them points both ways: its
weakest hosted model did far better in OpenSCAD than in CadQuery, and every Qwen model it ran wrote
OpenSCAD as if it were Python, which CadQuery is.

**Checked 2027-01-02** — what is published, read at the source and recounted:

| Test | Models | build123d | CadQuery | OpenSCAD |
| --- | --- | --- | --- | --- |
| [CADClamp](https://github.com/ChristianNHill/cadclamp) v0.2 (2026-10-03), 47 parts, mean score from 0 to 1 | 10 frontier models | 0.871 | 0.879 | 0.899 |
| The same | GPT-5.1 | 0.043 | 0.208 | 0.356 |
| [972 programs](https://github.com/TheTesla/ai-3d-cad-research) (2026-12-24), parts that survive an edit, of 162 | 3 Claude models | 139 | 140 | 153 |

The differences between build123d and CadQuery are noise in both tests. The first ran build123d
0.11.1. The second ran 0.15.0, was written by an AI system and was commissioned by the author of a
competing tool. Both used CadQuery 2.8.0, and the image has 2.7.0.

**Depends on** — nothing for the first two steps. The rounds need the owner's server, like
item 69's.

**Scope**

1. *The bench compares languages.* An arm of `make cad-bench` names a language; today
   `runner.py` creates every design as OpenSCAD. Grading reads cadkit's own reports, so it stays
   as it is. Add three or four tasks with rounded edges, a shell and a loft, each with a reference
   model: the ten that exist leave them out, so an exact-solid language could not show a gain.
2. *CadQuery says how far a fillet may go.* CadQuery answers a radius that is too large with
   `BRep_API: command not done`. cadkit can search for the largest one that works (0.08 to 0.21 s
   in three cases) and name it beside the line of `model.py`. This is a cadkit change, so the
   waiver comes first (FORK.md §61).
3. *The owner's rounds.* OpenSCAD against CadQuery on `qwen3.8:27b`, `gpt-oss:120b` and one hosted
   model, in `docs/cad-bench-log.md`.
4. *New design says which language suits the chosen model*, where a round was decided. The owner
   still picks, and a model without a round gets no hint.
5. *build123d, only for a reason*: CadQuery wins on a model the owner uses, so that exact solids
   written in Python are worth a second try, or the owner wants sheet metal with a flat pattern,
   which was not found in any language here. Then it is first tried on an image built for the
   trial, with step 1's arm, and it stays only if it beats CadQuery there or draws the sheet metal
   the owner asked for.

**If step 5 is reached** (measured 2027-01-02) — build123d 0.15.0 has a kernel package of its own
(`nanocct`) and needs Python 3.12. The image's `python3` is 3.10, but its base also carries
`/opt/python3.12`, so build123d gets an environment of its own: about 0.6 GB. With a 35-line trial
patch cadkit ran its check cycle on a build123d box and lid. No version has everything: 0.15.0 has
sheet metal, but the threads of `bd_warehouse` fail on it; 0.13.0 has the threads and no sheet
metal. Models mix the old kernel's names into 0.15 code, so one line of the skill page has to
forbid `OCP`. Each request of such a design costs about 30 tokens more, as CadQuery's does; naming
the language in `SKILL.md` costs every CAD chat a few, and no other chat pays anything.

**Key files** — `backend/scripts/benchmark/cad_bench/` (`runner.py`, `tasks/`),
`skills/public/cad-modeling/scripts/cadkit.py`, `skills/public/cad-modeling/references/cadquery.md`,
`examples/deerflow-extension-cad-design/` and its copy under `backend/extensions/sources/`; for
step 5 also `docker/sandbox-cad/` and `scripts/sandbox_cad_image.sh`.

**Done when** — the log has a language round for one local and one hosted model, New design shows
the result or FORK.md §58 says that there is no difference, and step 5 is answered from those
rounds: build123d was tried and is in or out, or nothing gave a reason to try it.

---

## 83. Point at a face in the preview

**Goal** — The owner clicks a face of the part on the Designs page and writes "make this hole
wider", and the model knows which hole.

**Why it fits** — It is the one thing found in the build123d toolkits, such as
[text-to-cad](https://github.com/earthtojake/text-to-cad), that the Designs page lacks; its
run-and-fix loop, pictures, measuring and checks are here already. Today the place is described in
words or marked on a screenshot, which a model without vision cannot read. It needs no new
language, and it works for every design. How much it helps is not measured.

**Depends on** — nothing.

**Scope**

- A click (a tap on a phone, told apart from turning the part) marks the spot in the viewer and
  adds a removable chip to the prompt box: the body, the point in millimetres and the direction
  the face looks. The viewer draws with Y up and the model has Z up, so both are turned back.
- The chip becomes one line of the message. A run without a chip costs nothing more.
- On a design with exact STEP files the model can ask cadkit for the face at that point: flat or
  round, and its size or diameter. That is a second step, and a cadkit change (FORK.md §61).
- Left out: naming the line of code that made the face, drawing on the picture, and measuring
  between two clicks.

**Key files** — `examples/deerflow-extension-cad-design/ui/` (`viewer.js`, `page.js`, `text.js`)
and its copy under `backend/extensions/sources/`, `frontend/tests/e2e/cad-design.spec.ts`.

**Done when** — in the page's e2e test a click on a known face of a two-body design sends that
body and point, a drag sends nothing, and the owner has changed a part this way on the phone.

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
(item 67). Items 40, 42, 67 and 68 do not reverse this.
Item 67's level 3 asks FrontalRobotomy to queue a run, on an admin's yes or a preset inside
the operator's ceiling; the run, its data and its failures stay there.
FrontalRobotomy keeps the trainer, on the daily PC; this fork opens its page, lends it the
model list, and takes a turn on the card. The trainer does not move into the Gateway.

**A tuned specialist as a chat, lead or subagent model.** FrontalRobotomy's specialists are
tuned on one exact prompt, answer with a block program and call no tools; one inherited
sampling setting was enough to make a tuned copy close its blocks with braces
(FrontalRobotomy FEATURES.md §6, 2026-11-21). The launch sync keeps them out of every picker
(FORK.md §1). A subagent gets a model of its own from the ordinary list (FORK.md §3). The subagent the owner
describes as "split into two" is the `coder` on an ordinary model, which cleans up; the
specialist is the tool that drafts, called by the `coder`, or by the lead in a mode
without subagents (item 68).

**A web address of its own per scheduled task (was item 22, dropped 2027-01-01).** A
script on the server can already start a task with `POST
/api/scheduled-tasks/{id}/trigger`, and a task has one active run at most; the
[guide](docs/guide/scheduled-tasks.md) has the line to copy. An outside service cannot
reach this server, which listens on loopback and the tailnet only, so a second address
with a secret and a payload would only add a way in for text nobody checked. Worth
another look when the server becomes reachable from outside, or when a source has to
hand over data with the call.

**A new skill with a script must pass a test first (was item 74, dropped 2027-01-01).**
It would guard a tool that is off: `skill_evolution.enabled` is false in the stock
config, which is what this server runs. `skill_manage` saves one file per call, so a
script and its test cannot arrive together, and the test would be written by the same
model whose script it judges. A script already has to pass the static scan and a plain
"allow" from the scanner model. Worth another look when `skill_evolution` is switched on
here.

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
keystroke. FORK.md §67 and §68 exist because the *current* exposure already needed an approval
and its tests; they do not make a wider reach safe.

**Grok's realtime Voice Agent API.** Speech-to-speech over a long-lived socket is a
different feature from the push-to-talk Grok voice tier (FORK.md §43): it needs a WebSocket audio path
through nginx, holds the microphone open for the whole session, and sends all of it to
xAI. Push-to-talk dictation and local read-aloud (FORK.md §24) are what this fork wants; a realtime
cloud agent would make the opposite the default.

**Raising the context clamp until the book fits.** `scripts/sync-ollama-models.py` clamps
`num_ctx` at 32,768 so a 128K-native model does not allocate a KV cache the GPU cannot hold
(FORK.md §1). No local window holds a 539K-token cookbook anyway, and Chroma's *Context Rot*
found reliability falling with input length even inside the window. A bigger window moves
the cliff; the reading in parts of FORK.md §25 and §45, which picks the parts from the
headings, removes the need to stand at it. Item 79's 150,000-token compaction ceiling for declared cloud windows follows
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

**build123d in place of OpenSCAD or CadQuery.** CadQuery became a design language of its
own on 2026-12-11 (item 80), beside OpenSCAD; that reversed the CadQuery half of this
entry, which had accepted OpenSCAD's costs: no true fillets or chamfers, meshes rather than
an exact solid, and no analytic holes to measure. build123d was looked at again on 2027-01-02.
Two of the three old reasons no longer hold: there are head-to-head results, and since 0.15 its
kernel can live beside CadQuery's. The results are a tie with CadQuery, with OpenSCAD level or
ahead (item 82 has the figures), so a swap gains nothing and costs working parts. A design keeps
its language for life, so the designs made in the removed one could not be changed any more;
cadkit reads every STEP, and writes an OpenSCAD design's, with CadQuery's kernel; and with
OpenSCAD go the default, BOSL2's gears and threads and every reference model of the bench. As a
third exact-solid language beside CadQuery and SolidCraft it needs a reason measured here first
(item 82, step 5).

**OpenCode, or another coding agent, as the CAD agent.** In the build123d toolkits it is the
host and not an ingredient: text-to-cad names 24 such programs, and no published result for
OpenCode with build123d was found (2027-01-02). The loop it brings, a shell that runs the code and
reads the error, is the one this fork already runs in the conversation's container. Attached through
`acp_agents`, which works today, it runs beside the Gateway and not in that container, so code the
model wrote would leave the container; its model calls appear in no usage record and count towards
no spend cap; and its own rules allow every shell command unless the operator sets them to ask.
Revisit if a test with the same model shows better parts from its loop.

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
locally; this repository distributes no binary), and `cadkit.py print --slice` reports the
plate's grams and time and each body's grams without and with supports, and writes
`print.gcode`. Sending a job is a consequential action and would have to ask first,
as calls to MCP servers do (FORK.md §67). If it is wanted, it comes later as a separate, optional extension that takes the G-code or the 3MF
from a version folder.

**A CAD-specific repair store, and other CAD extras.** Repair patterns go into the
`cad-modeling` skill's references through the skill learning loop (FORK.md §55), and each
version folder keeps the `model.scad` it was rendered from for follow-up edits. Consensus
sampling, DXF export, parameter sliders (they left the design page with the browser
renderer, and a slider that re-renders would start a container render on every drag), and
remixing uploaded STEP files have low measured value for this user now, and each needs new
UI.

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

**More text or tools on a CAD design run (item 69's extras).** An order to read every
skill page first (`extended`): hosted models already read the pages the brief names, and
the bench has no arm for it. `view_image` left out for a text-only model: it is offered
only to a model with `supports_vision` already, and taking it from a local model that
can see would hide the part from it. A line with the design's state: the brief already
sends the model to the newest `report.json` and `spec.json`, and `cycle` prints what
changed and the attempts so far. More than four images at once (item 79, B2): four are
both pictures of the newest two versions, which is what comparing a fix needs, and more
would be billed on every later call.

**History search on design runs (item 79, A7).** `task_continuity` stays off there:
compaction now starts at 150,000 tokens on a large window, the summary is shown whole,
and `spec.json` is the record of the requirements. It would need a new extension hook
and up to 767 tokens on every call. Revisit if a run forgets what was asked.

**A subagent on a vision model looking at a render for a text-only lead (item 79, C4).** The
lead cannot tell which subagent models read images, so a delegation can be wasted; `task`
exists only in modes with subagents; and a line in the design brief would cost every design
run and change item 69's `standard` brief (FORK.md §61). A text-only model says in its
report that it could not look instead. Revisit once the brief or `task` names the models that
read images, which `supports_vision` on `/api/models` (item 79, C5) may make possible.
