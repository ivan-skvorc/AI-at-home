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

---

## At a glance

Open items, one line each. The full orchestrator prompts follow.

- **16. Guarded local model downloads** — new checkpoints arrive without leaving the chat,
  under limits an operator sets; never custom nodes, not even behind a flag.
- **17. Output egress for the external AIO sandbox** — a file written to
  `/mnt/user-data/outputs` either reaches the artifact panel or says loudly that it cannot.
- **18. Mobile chat layout audit** — the chat route operable one-handed at 390px, with the
  desktop layout unchanged.
- **19. Local voice** — a spoken round trip from a phone on the tailnet, with no audio
  leaving the machine on the default path.
- **20. Measure, then expose, the local speed layer** — tokens/sec and TTFT per local model,
  and draft/MTP decoding where this host actually supports it.
- **21. Local embedding retrieval for DeerMem** — paraphrase recall without shipping the
  facts to a remote memory backend.
- **22. Event triggers** — a task fires because something happened, dispatched through the
  existing run lifecycle rather than a parallel one.
- **23. An untrusted-content boundary** — provenance as a second axis beside tool-name
  gating, with the consequential tools gated on it.
- **24. Track the MCP 2026-07-28 specification** — audit the fork's deepest surface against
  the stateless core and its neighbours.
- **25. A behavioural regression suite** — opt-in, judged, out of CI; the measuring stick for
  everything above it.
- **34. A model with an unknown window says so** — an Ollama model without `num_ctx` reads
  its window from `/api/show`, and one that still has none is marked as unprotected.
- **35. Long documents fan out in Ultra and Double Plus Ultracode** — outline first, then
  parts read in parallel by children inside their own windows, reduced hierarchically.
- **36. Consequential tool calls wait for a yes** — creating a repository, pushing, sending
  or spending pauses for approval unless the operator pre-approved it.
- **37. Model-aware system prompts** — one standard prompt as small as it can be, plus tuned
  overlays for a few big-name local and cloud families, each shipped only with measurements.
- **38. Context window analytics** — the header's context number measured the way the guard
  decides, and a per-turn view of what each turn added and what compaction took back out.
- **40. One model plane for the companion apps** — newsdesk and FrontalRobotomy name a
  model; this fork performs the call, with the transport and the Grok sign-in it already
  has. They stop keeping a second copy.
- **41. Companion apps on the welcome screen** — Stockton and Frontal Robotomy open from
  an empty chat, in the light and dark themes, and not from the marketing landing page.
- **42. One card, one turn** — Ollama and training stay on the daily PC; the home server
  only serves the pages; a training run and a chat take turns on the 3090.
- **49. Ollama models from Settings** — find, size against the card, pull and delete
  without a terminal; the daemon downloads, under operator limits.
- **52. Memory that helps a coding agent** — repository-scoped facts, build/test
  procedures, a search over past conversations, and project memory the agent can write.
- **60. The deviation monitor's live acceptance** — `make drift-eval MODE=agent` with the
  monitor off and on, on one local and one cloud model: what it catches, what it stops by
  mistake, and what each check costs.
- **65. Tuned specialists stay out of the model list** — a model FrontalRobotomy tuned sits
  in the same Ollama and is never offered as a chat, lead or subagent model.
- **66. A model for each kind of subagent work** — the kinds that now ship (`reader`,
  `planner`, `reviewer`, `coder`) each get their model, and a thread's picker sets a model
  per kind instead of one for all.
- **67. Specialists from Settings** — a published coding specialist is found by its use tag,
  fetched, scored on this machine and removed; how far the fork goes by itself — use, fetch
  or train — is a level an admin presets or answers on a card in the chat.
- **68. A coding agent built from specialists** — the lead cuts the work into chunks, a
  specialist drafts each, a `coder` on a bigger model cleans it up, and the lead finishes
  the whole.
- **69. Skills chosen by model** — a CAD design run gets the skill text its model can use,
  chosen from what the host already knows about the model: a compact path and a loop card
  for every local model (the class decides, not the window), today's brief for the cloud
  models until a bench shows better, after a shared pass rewrites the skill for every model.

- **70. Old tool results masked, not summarised** — outside the last few turns a tool
  result becomes a one-line pointer to its saved output; summarisation runs later, or not.
- **71. Skills found by search on a small window** — past a count, a 32K request carries a
  search over each skill's whole text instead of every skill's name.
- **72. Checks that run themselves after an edit** — the repository's own linter or type
  checker runs on the files an edit touched, and its first errors ride the tool result.
- **73. MCP tools as code in the sandbox** — the agent calls MCP tools from a script and
  filters the data there, so a 10,000-row answer reaches the model as five rows.
- **74. Skills induced from runs that passed** — a repeated procedure is proposed as a skill
  with a script and its test, and saved only when the test passes.
- **75. Local first, cloud on a failed check** — a delegation starts on a local model and
  moves to a cloud model only on a deterministic failure signal.

- **76. CAD checks that need more geometry** — floating bodies, sealed cavities, the first
  layer, gears and screws that bind while they turn, loose fits and misaligned bores.
- **77. CAD parts the tool writes for the model** — hardware holes and fit coupons as tested
  OpenSCAD text, plus a robustness pass and an attempt ledger; threads and gears come from
  item 80's BOSL2.
- **78. CAD print and strength by tools that need new programs** — the parse pass inside
  render, per-body slicing with supports, loads across layers and an optional FEA.
- **79. CAD fixes: a design run as good as the vendor's own chat app** — the run keeps its
  context and its reasoning, the model sees its part, and the tool and the checklist stop
  holding a frontier model back; the fixes are listed in
  [docs/cad-parity-fixes.md](docs/cad-parity-fixes.md).
- **80. CAD designs in OpenSCAD with BOSL2, or in CadQuery** — **New design** asks for the
  language and the list colours each design by it; OpenSCAD designs get BOSL2's gears,
  threads and rounding, CadQuery designs true fillets and an exact STEP.

**Suggested order for 19–25.** Voice first (19), since it is the one missing modality and it
closes a live privacy leak. Then the injection boundary (23), *before* anything widens the
surface it defends. Then the two that make local models worth preferring rather than
tolerating (20, 21). Then proactive triggers and spec upkeep (22, 24). The regression suite
last (25), because every earlier item is a change it would have measured.

**Suggested order for 34–36.** 36 first: the guard from item 34 removed the likeliest cause
of the stray tool call, but not the reach — a confused model can still create a repository —
and 35 multiplies the number of agents holding write tools. Then 35, which builds on the
part sizing and window accounting that landed in FORK.md §45. 34's remainder is small and can
go any time.

**37** can start any time; its profiles are better measured once item 25's regression suite
exists, and the standard prompt can ship first on its own.

**Suggested order for 40–42.** 40 first: a button that opens a second Grok login is not
the integration. 42 before the first night FrontalRobotomy trains on the PC while anything
else wants the card. 41 last of the three, once the URLs it opens are real; its look is
specified in [docs/companion-apps.md](docs/companion-apps.md), not designed again in the
change.

**49** is independent of all of the above; it can start any time.

**Suggested order for 65–68.** 65 first, and soon: FrontalRobotomy's first tune is already
in the Ollama this fork lists. 66 any time; it needs nothing from FrontalRobotomy and is
useful without it. 67 once FrontalRobotomy's runtime exists (its items 21, 22, 28, 35 and 37).
68 last, and only if FrontalRobotomy's item 34 shows that a small model drafting and a big
one cleaning up saves anything.

**Suggested order for 70–75** (from the 2026-12-05 survey of how harnesses move work off
the model, FORK.md §60). 70 first: the cheapest and the best-measured, and it helps every
32K run. 72 before 75, whose escalation signal it provides. 71 once the skill count grows
past what the index can carry. 73 and 74 are larger and wait for a need. A stable,
cacheable prefix is not listed: `DynamicContextMiddleware` keeps the system prompt static,
`claude_provider.py` sets cache breakpoints and the usage store counts cached tokens, and
since item 79 (B1, FORK.md §62) the durable-context message right after the system prompt
no longer changes at each render, only at compaction, a skill read, a goal, task-note or
delegation change, a listed handle's first use or eviction, and a reference captured
outside a result's text (listed at once). The stock `ChatAnthropic` block still
sends no `cache_control`, so only `ClaudeChatModel` gets explicit cache breakpoints.

**Suggested order for 76–78** (from the 2026-12-05 CAD pass, FORK.md §61). 76 first: its
checks are offline and catch defects that pass today. 77 next, starting with the hardware
generator, which removes the commonest miscount. 78 last: each part needs a new waiver or
an image change. Every one lands as two pull requests, the waiver preapproval first.

**Suggested order for 79** (what is left after #191 to #204; see *Where item 79 stands*
in [docs/cad-parity-fixes.md](docs/cad-parity-fixes.md)). The live checks first: of what is
left, only A1's other windows rank above C1 in the table, and C1's transport is built but
switched off. Check C1's image parts and catalog keys (the key list should also answer A2)
and C2's catalogs, so that C1's flag and C2's keys land together; then the Grok halves of
B3 (the CLI proxy) and F2 (api.x.ai). Then the image, once OpenSCAD has a stable release
after 2021.01 (or the owner pins 2026.11's release candidate): a current OpenSCAD (E2), and
G4's memory and CPU limits measured in it. A1's other windows come with the next model audit.
The owner's decisions can come at any point: an attached sketch (C6, H3) reopens a line
FORK.md §58 draws, and a larger step budget (G1) follows a count of `recursion_capped`
design runs. The B-rep body (E1) was decided on 2026-12-11 and is item 80. Item 69's
bench then measures the gain, and the owner's comparison closes the item.

**80** can start any time, in the order its Scope gives: BOSL2 in the image first, because
it needs no waiver and helps every OpenSCAD design at once.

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

## 16. Guarded local model downloads

**Goal** — New checkpoints arrive without leaving the chat, under limits an operator sets
rather than limits the agent chooses.

**Why it fits** — "Local models" is only self-service if acquiring them is. But this is
the sharpest edge in the whole feature: it is unattended file download onto the host, and
its obvious extension — installing custom nodes — is arbitrary code execution against the
machine holding your GPU and your data.

**Depends on** — the shipped local media generation (former item 12; FORK.md §23).

**Scope**

- A `download_model` tool: `.safetensors` (and `.gguf`) only, host allowlist, size cap,
  checksum recorded, target directory fixed by config.
- **Operator-gated, following the extensions precedent.** The extensions system keeps its
  source list in `config.yaml` rather than the API-writable `extensions_config.json`
  specifically because that list causes code to execute with Gateway privileges. Model
  downloads deserve the same treatment: the allowlist and the target directory are
  operator config, not agent-settable.
- **Never install custom nodes.** Not behind a flag, not with a confirmation. If that
  capability is ever wanted it is its own roadmap item with its own argument.
- Do not drive ComfyUI-Manager's endpoints. They are not a stable public API and a
  breakage there would surface as an unexplained failure in an unrelated tool.
- Re-read `/object_info` after a download so the new checkpoint is selectable without a
  restart, and say plainly in the docs if a given loader still needs one.

**Key files** — `backend/packages/harness/deerflow/community/comfyui/`,
`config.example.yaml`, `SECURITY.md` (allowlist rationale),
`backend/tests/test_model_download_guards.py` (new).

**Done when** — a disallowed host, an oversized file and a non-weights extension are each
refused with a clear reason; a permitted download is selectable in the next generation
without a restart; and no code path can install a custom node.

---

## 17. Output egress for the external AIO sandbox

**Goal** — Files an agent writes to `/mnt/user-data/outputs` are viewable regardless of
which AIO sandbox mode is configured — or the mode says loudly that they are not.

**Why it fits** — This is a gap found while scoping the local media work (former item
12; FORK.md §23), and it is not specific to media. `make sandbox-enable` defaults to **external** mode (one shared container on
`:8091`). In that mode `mounts:` are ignored, `uses_thread_data_mounts` is false, and
unlike `e2b_sandbox_provider.py::_sync_outputs_to_host` there is no sandbox→host output
sync for AIO at all. `backend/app/gateway/routers/artifacts.py` resolves host paths, so
anything written inside that container is invisible to `present_files` and the artifact
panel. The failure is silent: the agent reports success and the user sees nothing.

External mode also cannot fix this with a volume, because the virtual path
`/mnt/user-data/outputs` is singular while the host directories are per-thread — which
means the honest options are a sync pass or a warning, not a compose-file tweak.

**Depends on** — nothing.

**Scope**

- Either implement a release-time output sync for AIO external mode, bounded the way E2B's
  is (per-file size cap plus aggregate file/byte/deadline ceilings, manifest-based so
  unchanged files are not re-downloaded), or decide that mode does not support outputs and
  make that explicit.
- If explicit: warn at Gateway startup when the sandbox resolves to external mode, and
  surface it in `make doctor` next to its Deployment section (`scripts/exposure.py`).
- Either way, correct the docs. `docker/docker-compose.sandbox.yml`'s comments invite
  adding mounts for this, and `config.example.yaml` describes external mode without
  mentioning that outputs do not reach the host.
- `make sandbox-enable`'s default mode is worth revisiting in the same pass: `container`
  is the mode whose `/mnt/user-data` contract actually holds.

**Key files** —
`backend/packages/harness/deerflow/community/aio_sandbox/aio_sandbox_provider.py`,
`backend/packages/harness/deerflow/community/e2b_sandbox/e2b_sandbox_provider.py` (the
bounded-sync shape to copy), `scripts/sandbox_toggle.py`, `scripts/doctor.py`,
`docker/docker-compose.sandbox.yml`, `config.example.yaml`,
`backend/tests/test_aio_sandbox.py`.

**Done when** — a file written to outputs inside an external-mode sandbox either appears
in the artifact panel or produces a warning that names the mode and the fix; and the
config documentation states which modes honour the `/mnt/user-data` contract.

---

## 18. Mobile chat layout audit

**Goal** — The chat surface is usable one-handed on a phone, not merely reachable from one.

**Why it fits** — This is the half of the PWA work (FORK.md §16) that was deliberately left
open when the rest shipped, and it is the only unfinished thing among items 1–11. Push
delivery, the installable manifest and the service worker all landed, so the fork now
does "start a sandbox run from my phone over Tailscale, pocket it, get pinged when it's
done" — right up to the moment you tap the notification and land on a desktop-shaped
layout. The remaining gap is the part the user actually touches.

**Depends on** — nothing.

**Scope**

- The keep-alive tab strip and the artifact panel are the two known offenders; both are
  still desktop-shaped on a narrow viewport.
- Audit the whole chat route at phone widths rather than only those two — composer,
  message actions, the model picker (which already has a documented clipping history at
  narrow widths), and the workspace navigation.
- Behavioural parity is the bar, not visual parity: anything reachable on desktop must be
  reachable on a phone, even if it moves into a sheet or a menu.
- Do not regress the desktop layout. This fork is used from both, and the desktop surface
  is where the long sessions happen.

**Key files** — `frontend/src/components/workspace/`, `frontend/src/app/workspace/`,
`frontend/tests/`.

**Done when** — the chat route has no horizontal overflow at 390px wide; the tab strip and
artifact panel are operable at that width; and the desktop layout is unchanged.

---

## 19. Local voice — speech in, speech out, without the audio leaving

**Goal** — Hold a spoken conversation with the instance from a phone on the tailnet, with
no audio reaching a third party.

**Why it fits** — The fork's shape is already "start a run from your phone over Tailscale,
pocket it, get pinged when it's done" (FORK.md §16). Voice is the modality that shape is
missing: the one input that works while walking or cooking, and the one the PWA cannot
fake. It is also the single place where the fork's own privacy claim currently leaks
silently — `frontend/src/core/voice-input/speech-recognition.ts` is the browser Web Speech
API, which on Chrome ships the audio to Google. A fork whose entire thesis is "your data
stays on your machine" should not have a microphone button that means the opposite without
saying so.

The hardware argument is already settled by the media work: the card that holds a diffusion
checkpoint has room for a small STT and a small TTS model, and `arbiter.py` exists
precisely to stop tenants from thrashing each other off it.

**Depends on** — the GPU residency arbiter (former item 12; FORK.md §23).

**Scope**

- STT and TTS run as their own long-lived local services reached over HTTP, the way
  ComfyUI is — not in-process, and not in the sandbox. The reasoning is the one already
  recorded under "GPU passthrough into the sandbox container": weights are large stateful
  data with no business inside a per-thread, `--rm`, warm-pooled container.
- **A resident tenant is a new arbiter concept, not a third `kind`.** `GpuTenantConfig.kind`
  is `Literal["ollama", "comfyui"]` and the semaphore is depth-1 — "one tenant at a time".
  Voice models are ~100 MB–1 GB and want to stay resident *through* a lead-model turn, which
  is the opposite of what the current eviction contract expresses. Model that explicitly
  (a pinned class that is never evicted and never evicts) rather than bolting voice onto the
  evictable path, where every spoken turn would cost a lead-model reload.
- Stream TTS against the token stream, not after the final answer. Synthesizing a finished
  response makes perceived latency the whole response, which is the difference between a
  usable voice mode and a demo.
- Push-to-talk only. An always-listening microphone is a different feature with a different
  consent story and it must not arrive as a side effect of this one.
- If the Web Speech path stays as a fallback, label it in the UI as the one that leaves the
  machine. Offering no voice is better than offering cloud voice unmarked.

**Key files** — `frontend/src/core/voice-input/`,
`frontend/src/components/workspace/input-box.tsx`,
`backend/packages/harness/deerflow/community/comfyui/arbiter.py`,
`backend/packages/harness/deerflow/config/media_config.py`, `config.example.yaml` (a
`voice:` section shaped like `media:`), `scripts/doctor.py`, `scripts/detect_comfyui.py`
(the detect-or-start precedent), `backend/tests/test_voice_service.py` (new).

**Done when** — a phone on the tailnet completes a spoken round trip; `make doctor` reports
the voice services the way it reports ComfyUI and SearXNG; the default path sends no audio
off the machine; and a spoken turn does not evict the lead model mid-answer.

---

## 20. Measure — then expose — the local speed layer

**Goal** — Know what the local models actually cost in latency, and turn on the 2026
decoding wins where this machine supports them.

**Why it fits** — The cost story (FORK.md §Cost story) rests on a boundary: free local
models do the ordinary work, paid keys do the hard work. That boundary is set by local
*speed* as much as by local quality — a subagent that answers three times slower gets routed
around by hand, and then the 95%-saving row in that table is aspirational rather than
lived. The same section already admits the gap in its own footnote: subagent quality is
something "you should benchmark on your actual tasks", and there is no benchmark.

Meanwhile the decoding layer moved. Ollama grew a `DRAFT` Modelfile directive and MTP
speculative decoding, but it landed on the MLX runner first and rolled out unevenly across
backends — which for this fork's Arch/NVIDIA host means the honest answer is *unknown*, not
*yes*. The fork drives Ollama with its defaults and exposes no knob and no measurement, so
there is currently no way to find out.

**Depends on** — nothing.

**Scope**

- A repeatable local bench: fixed prompts, tokens/sec and time-to-first-token, per configured
  local model, written where a later run can diff against it. Model it on
  `scripts/audit_models.py` — an opt-in pass with a dated log, not a CI gate — and log it
  next to `docs/model-audit-log.md`.
- Detect and report whether the installed Ollama supports draft/MTP decoding on *this*
  backend before offering to configure it. Reporting "not available on this runner" is a
  successful outcome for this item; guessing is not.
- If it is available: a config surface for pairing a small draft model with a large target,
  and wizard support for syncing both (`scripts/wizard/steps/ollama.py`,
  `scripts/sync-api-key-models.py`) so a paired setup survives a re-sync.
- Feed the numbers back to the feature that needs them: cost-aware subagent routing
  (FORK.md §15) picks models on price, and price without latency is half the decision.
- Opt-in throughout. A speculative-decoding setup that backfires on a given model/hardware
  pair is a real outcome, and the bench is what should decide it.

**Key files** — `scripts/audit_models.py` (the shape to copy), `scripts/bench_local_models.py`
(new), `docs/model-audit-log.md` (sibling log), `scripts/wizard/steps/ollama.py`,
`backend/packages/harness/deerflow/config/model_config.py`,
`backend/tests/test_local_model_bench.py` (new).

**Done when** — one command reports tokens/sec and TTFT for every configured local model and
writes a dated row; the report states plainly whether draft/MTP decoding is available on this
host; and if it is, enabling it is a documented config change whose effect the same command
measures.

---

## 21. Local embedding retrieval for DeerMem

**Goal** — Memory recall that survives the user not reusing the same words.

**Why it fits** — DeerMem's retrieval adapter is SQLite FTS5/BM25 with a substring fallback:
lexical matching, no semantics. It is a good default — rebuildable derived data, no extra
service, no vendor — and it is why the fork can ship memory that works offline. But it misses
the paraphrase, which is the ordinary case in a personal assistant ("what did I decide about
the car" against a fact stored as "chose the Skoda over the Toyota"). The alternatives the
backend registry already offers — `mem0`, `honcho`, `openviking` — all solve this by sending
the facts to someone else's service, which is the trade this fork exists to refuse.

Ollama is already running and already serves embedding models. The missing piece is small:
one more adapter behind the same `RetrievalPort`.

**Depends on** — nothing. (Sequence it after item 20 if the bench exists, so the added
latency per recall is a measured number rather than an impression.)

**Scope**

- A second `RetrievalPort` adapter using a local embedding model through the existing Ollama
  connection, selected by config, with FTS5 remaining the default and the fallback.
- Hybrid, not replacement. BM25 wins on names, IDs, and exact strings; embeddings win on
  paraphrase. Fuse both rather than swapping one for the other.
- Honour the existing derived-data contract: the vectors are rebuildable, live beside the
  FTS index, and a corrupt store is deleted and rebuilt once before falling back — the same
  discipline `retrieval.py` already applies.
- Re-embedding on a model change is a migration, not a silent degradation. Record the model
  and dimension with the index and rebuild when they change.
- No new service and no new daemon. If it needs a vector database, it is the wrong design
  for this item.

**Key files** —
`backend/packages/harness/deerflow/agents/memory/backends/deermem/deermem/core/retrieval.py`,
`.../core/storage.py` (the `RetrievalPort` boundary),
`backend/packages/harness/deerflow/config/memory_config.py`,
`backend/packages/harness/deerflow/agents/memory/AGENTS.md`,
`backend/tests/test_memory_retrieval_embeddings.py` (new).

**Done when** — a paraphrased query retrieves a fact that BM25 alone misses; FTS5 remains
the default and still works with the adapter disabled; an embedding-model change triggers a
rebuild rather than silently mixing dimensions; and recall latency is documented.

---

## 22. Event triggers — the scheduler learns to watch, not only to wait

**Goal** — A task can fire because something happened, not only because a clock said so.

**Why it fits** — The fork already has every part of a proactive assistant except the
trigger. Scheduled tasks run non-interactively through the normal run lifecycle; push
notifications survive a closed browser (FORK.md §16); the IM channels give it somewhere to
speak. What it lacks is a reason to start: `scheduler/schedules.py` understands `cron` and
one-shot times and nothing else, so every "tell me when X happens" has to be spelled as
"check every fifteen minutes whether X happened" — which burns tokens on the 95% of polls
that find nothing, and still reports late.

This is also where the protocol is going: the MCP 2026 roadmap names triggers and
event-driven updates as an explicit direction, so building the concept now means adopting a
standard later rather than inventing one.

**Depends on** — the scheduled-task MVP and the PWA push work (FORK.md §16).

**Scope**

- A trigger abstraction alongside the schedule types, dispatching through the *same*
  `launch_scheduled_thread_run` path. `backend/AGENTS.md` is explicit that the scheduler may
  decide when work runs but must not grow a parallel execution stack; that rule governs this
  item completely.
- Start with sources the fork already has credentials for rather than adding integrations:
  a filesystem watch, an IM message matching a pattern, an HTTP webhook endpoint. Resist the
  urge to ship an email trigger in the same change — it is the one that needs its own
  auth story.
- The one-active-occurrence invariant is the hard part, not the watching.
  `uq_scheduled_task_run_active` allows one non-terminal occurrence per task, and an event
  source can fire ten times in a second. Decide the coalescing rule explicitly — latest-wins,
  debounce window, or queue-one-more — and pin it with a test that fires a burst.
- Every trigger needs a rate limit and a kill switch reachable from the UI. A misconfigured
  watch on a busy directory is an infinite loop that spends money, and `spend_budget`
  (FORK.md §10) is the backstop, not the design.
- **Treat trigger payloads as untrusted input.** The content that fires a run frequently
  becomes the content the run reasons about, which is item 23's problem arriving through a
  new door.

**Key files** — `backend/packages/harness/deerflow/scheduler/schedules.py`,
`backend/packages/harness/deerflow/config/scheduler_config.py`,
`backend/app/gateway/routers/github_webhooks.py` (an existing webhook receiver to model on),
`frontend/src/app/workspace/scheduled-tasks/`, `config.example.yaml`,
`backend/tests/test_scheduler_triggers.py` (new).

**Done when** — a file appearing in a watched directory starts a run that pushes a
notification to a phone; a burst of ten events produces exactly the coalescing behaviour the
tests specify and never a second concurrent occurrence; and every trigger can be paused from
the workspace page.

---

## 23. An untrusted-content boundary for the agent loop

**Goal** — Web pages, tool output, and file contents cannot quietly redirect the agent, and
when they try, it is visible.

**Why it fits** — This fork reads the open web by default (SearXNG, Camoufox, the fetch
tools), runs MCP servers, holds cloud API keys, and can spend real money. Prompt injection
is the #1 entry in the OWASP LLM top ten and Google measured a 32% rise in injection
payloads embedded in web content over a single recent quarter — which means the fork's most
distinctive surfaces are also its most exposed ones. The defences it has are real but
partial and each covers one door: `url_safety.py` screens SSRF, the MCP stdio allowlist
screens what a config can launch, the sandbox screens what code can touch. None of them
covers the case where a page the agent *legitimately* fetched contains instructions.

There is a good anchor to build on rather than a green field: `guardrails/` already defines a
provider interface with `GuardrailDecision` / `GuardrailRequest` and an allowlist provider.
It gates tools by name today; the missing axis is provenance.

**Depends on** — nothing. Item 22 widens the surface this covers, so landing this first is
worth something.

**Scope**

- Mark content by origin at the point it enters the loop — fetched pages, tool results,
  file reads, trigger payloads — and keep the marking through summarization and memory
  extraction, which are exactly where provenance is currently lost.
- Gate the *consequential* tools on it: spending, sending (IM channels), writing outside the
  workspace, installing anything. Reading is not where the blast radius is. The capability
  framing matters more than detection — the 2026 consensus is that no filter catches every
  injection, so the design goal is a bounded blast radius, not a clean detector.
- Extend the existing guardrail provider rather than adding a parallel mechanism, so
  `guardrails_config.py` stays the one place an operator looks.
- Surface it in the UI. A blocked action the user never sees is a bug report about the agent
  being broken; the system prompt is already a text box (FORK.md §19), so this fork's
  precedent is to show the machinery rather than hide it.
- **Memory is the persistence path and deserves its own test.** An injected instruction that
  gets extracted into a durable fact survives every future conversation, which turns a
  one-page compromise into a permanent one.

**Key files** — `backend/packages/harness/deerflow/guardrails/` (provider, middleware,
builtin), `backend/packages/harness/deerflow/config/guardrails_config.py`,
`backend/packages/harness/deerflow/community/url_safety.py`,
`backend/packages/harness/deerflow/agents/memory/` (the extraction path),
`backend/packages/harness/deerflow/agents/middlewares/`, `SECURITY.md`,
`backend/tests/test_untrusted_content_boundary.py` (new).

**Done when** — a fetched page carrying an instruction to send a message or spend money is
refused with a reason naming the origin; the refusal is visible in the conversation; an
injected instruction does not reach durable memory; and ordinary browsing and tool use are
unaffected.

---

## 24. Track the MCP 2026-07-28 specification

**Goal** — The fork's largest integration surface stays current with the standard it
implements.

**Why it fits** — MCP is where this fork has invested most heavily outside the agent itself:
three transports, OAuth, per-request credential mapping, interceptors, a stdio session pool,
a durable long-running-task runtime with leases and dead-lettering. All of that is written
against a specification that moved materially in 2026 — a stateless protocol core,
multi-round-trip requests, header-based routing, cacheable list results, authorization
hardening, and a formal extensions framework — and the protocol is now under
vendor-neutral governance at the Linux Foundation rather than one vendor's roadmap.

The reason to schedule this rather than let it drift: the fork's own value here is *depth*,
and depth against a moving spec is what turns into a silent incompatibility with a server
somebody wants to use. The stateless core in particular is a direct fit — it removes sticky
sessions, which is the assumption `session_pool.py` is built around.

**Depends on** — nothing.

**Scope**

- Audit first, implement second, and write the audit down. Which spec version does the
  pinned SDK implement, which of the 2026 changes does the fork's own code assume the
  absence of, and which of them would change `session_pool.py`, `cache.py`, or the task
  drivers. This may well be the whole item.
- Cacheable list results are the cheapest concrete win and interact directly with the
  existing content-signature invalidation in `cache.py` — check them for conflict before
  adopting either.
- The extensions framework deserves a deliberate answer, not adoption by default. This repo
  already has a Python extension system with its own security posture (operator-controlled
  `plugins:` in `config.yaml`, precisely because that list executes code); an MCP-level
  extension mechanism must not become a second, weaker path to the same privileges.
- Do not weaken the stdio launch policy in the process. `routers/mcp.py`'s command/args/env
  denylists are pinned against the real launchers' behaviour and are the fork's own work,
  not the spec's.

**Key files** — `backend/packages/harness/deerflow/mcp/` (`client.py`, `session_pool.py`,
`cache.py`, `tasks/`), `backend/packages/harness/deerflow/mcp/AGENTS.md`,
`backend/app/gateway/routers/mcp.py`, `backend/pyproject.toml` (the SDK pin),
`docs/plans/` (the audit).

**Done when** — a written audit states the fork's position against each 2026-07-28 change;
anything adopted has a test; the stdio launch policy is unchanged or strengthened; and
`mcp/AGENTS.md` names the spec version the code targets.

---

## 25. A behavioural regression suite for the agent itself

**Goal** — Answer "did that change make it worse" with a number instead of a hunch.

**Why it fits** — This is the item every other item on this list wants to exist. The fork
now has twenty-three features that shape agent behaviour — fallback chains, cost-aware
routing, democracy, the editable system prompt, memory extraction — and the only current way
to tell whether a change to any of them helped is to use the thing for a week and form an
impression. The cost story asks for exactly this in its own words: swapping subagents to
local models costs "subagent quality you should benchmark on your actual tasks", and there
is nothing to benchmark with.

Note what this is *not*: observability, which the fork already has three of (LangSmith,
Langfuse, Monocle). Traces say what happened in one run. This is about whether the outcome
was good, repeatedly, across a change.

**Depends on** — nothing, but it is most valuable last: every earlier item is a change whose
effect it would measure.

**Scope**

- A small fixed set of tasks reflecting real use of *this* instance — a research question, a
  sandbox coding task, a memory recall across sessions, a tool-selection case with a
  plausible wrong answer — not a public benchmark. The point is regression detection on a
  personal deployment, not a leaderboard.
- Run against the existing tracing rather than beside it. Langfuse metadata is already
  wired at the graph root with session/user/trace attributes; a suite that emits its own
  parallel telemetry is a second thing to maintain.
- Judged, not asserted. Exact-match scoring on agent output produces a suite that fails on
  rewording, which gets muted and then ignored. Use a model as judge with the rubric in the
  repo, and pin the judge model explicitly so a judge upgrade is a visible change.
- **Opt-in and out of CI.** It calls real models and costs real money, which makes it a
  sibling of `make test-live` and `scripts/audit_models.py`, not of `make test`. Dated log,
  run when asked.
- Report per-configuration so the interesting comparison is native: the same tasks under
  all-local, mixed, and all-cloud is precisely the table FORK.md's cost story fills in with
  illustrative numbers today.

**Key files** — `backend/tests/behavioural/` (new, excluded from `make test`),
`scripts/run_behaviour_suite.py` (new), `docs/behaviour-suite-log.md` (new),
`backend/packages/harness/deerflow/tracing/`, `Makefile` (a target beside `test-live`),
`FORK.md` (the cost-story table gains real numbers).

**Done when** — one command runs the suite under a named model configuration and writes a
dated scored row; deliberately degrading a component (a worse subagent model, memory
disabled) moves the score in the expected direction; and the suite never runs in ordinary
CI.

---

## 34. A model with an unknown window says so

**Goal** — A model whose context window DeerFlow cannot resolve is either given one or
visibly marked as unprotected, instead of silently getting none of the window machinery.

**Why it fits** — The rest of item 34 landed (FORK.md §45): a pre-call guard measures every
request against the serving model's prompt space, drops the oldest tool results or refuses to
send, and compaction's token trigger caps at half a small window. Every one of those — and the
§25 tool-output caps and part sizes before them — is a no-op when `resolve_context_budget`
returns `None`, deliberately, so an unknown window behaves exactly as before. That is the safe
default and the wrong place to stop. `scripts/sync-ollama-models.py` writes `num_ctx` and
`context_window` for the models it syncs, but an Ollama model added in Settings → Models, or
by hand, carries neither — and Ollama's own default window is small (2048 or 4096 tokens by
version), so the model most likely to overflow is the one with no protection at all.

**Depends on** — nothing.

**Scope**

- For an Ollama entry without `num_ctx`, read the model's native context length from
  `/api/show` (`model_info.<arch>.context_length`) the way the sync script does, apply the
  same 32,768 clamp, and set `num_ctx` and `context_window` on the entry — at save time in
  Settings → Models, and at config load for hand-written entries.
- Mark a model with no resolvable window in Settings → Models and in the model picker's
  detail line ("window unknown — overflow protection off"), with the one config key that
  fixes it.
- Keep `resolve_context_budget`'s contract: unknown stays `None`; this item supplies the
  number, it does not guess one.

**Found while scoping (2026-11-09), decide before building:**

- Settings → Models reaches Ollama only as an `openai-compatible` custom endpoint
  (`ChatOpenAI`, `config/managed_models.py`); there is no Ollama preset. Ollama documents
  that its OpenAI API cannot set the context size (its `openai.md`; from memory, verify), so
  `num_ctx` would not reach the daemon there, and writing `context_window` alone would protect
  a window the daemon does not serve. Either save such entries as `ChatOllama`, or read the
  served length (`/api/ps`) rather than the native one.
- Config load is synchronous and re-runs on file change; an `/api/show` read there needs a
  per-(host, model) cache, a short timeout, and must stay off the event loop (the
  `make test-blocking-io` suite).
- "No resolvable window" also counts LangChain model profiles (`_profile_input_tokens`),
  which `/api/models` does not see; the UI marker needs a server-computed flag, not
  `context_window == null`.

**Key files** — `scripts/sync-ollama-models.py` (the `/api/show` read to share),
`backend/packages/harness/deerflow/models/` (the Ollama factory),
`backend/app/gateway/routers/` (managed models), `frontend/src/core/models/management.ts`,
`frontend/src/components/workspace/model-picker-controls.tsx`,
`backend/packages/harness/deerflow/utils/context_budget.py`.

**Done when** — an Ollama model added in Settings → Models without a window gets `num_ctx`
and `context_window` from `/api/show` and the guard engages for it; a model whose window
cannot be found is marked as unprotected in the UI; and a model with a configured window is
untouched.

---

## 35. Long documents fan out in Ultra and Double Plus Ultracode

**Goal** — In Ultra (subagents) and Double Plus Ultracode (script workflows), a document past
the window is split along its outline and read in parallel, each part by a child inside its
own window, then reduced hierarchically — and an outline-first plan reads only the parts the
question needs.

**Why it fits** — "Split the book into parts" is what a user expects these modes to do, and
neither does it. Ultra adds the `task` tool, but neither the lead-agent prompt nor the
subagent prompts mention `analyze_document` or splitting a document; the only steering is the
per-upload text, which FORK.md §45 extended to HTML, EPUB, text and zipped books. `analyze_document` already owns the split
(`documents/chunking.py`, sized by `chunk_chars_for`) and the hierarchical reduce, but it maps
every part with one model at `documents.concurrency: 2`, and it cannot choose parts: asking
for "a few beginner-friendly recipes" pays for all 53 parts of the cookbook. The research
points the same way. *Chain of Agents* (NeurIPS 2024) has workers read consecutive segments
and pass notes to a manager, and reports up to 10% over RAG and full-context baselines
([proceedings](https://proceedings.neurips.cc/paper_files/paper/2024/hash/ee71a4b14ec26710b39ee6be113d7750-Abstract.html)).
*Recursive Language Models* (Zhang, Kraska, Khattab, December 2025) keep the input outside
the window as a variable the model probes and slices in code before recursing on the slices,
and report inputs two orders of magnitude past the window
([arXiv 2512.24601](https://arxiv.org/abs/2512.24601)). Chroma's *Context Rot* (July 2025)
found reliability falling as input grows across the 18 models it tested, even inside their
windows ([report](https://research.trychroma.com/context-rot)) — so the target is a small
part, not one that merely fits. A Double Plus Ultracode script is already the shape RLM
describes: code that plans, fans out with `pipeline()`, and reduces.

**Depends on** — the shipped §45 work (former item 33's HTML/EPUB/zip reading and item 34's
window guard, so every child call stays inside its window) and the shipped workflows
extension (former item 32, FORK.md §44).

**Scope**

- **One part plan.** Expose the chunker as a part plan — line ranges cut at outline headings,
  sized by `chunk_chars_for` for the *child* model's budget — so `analyze_document`, Ultra and
  a workflow script agree on what a part is. A second chunker is the failure to avoid.
- **Outline first.** Before mapping, the plan reads the outline with section sizes and selects
  parts for the question; reading everything stays available, and the coverage line stays
  honest about what was skipped. The upload block caps the outline at 50 headings
  (`MAX_OUTLINE_ENTRIES`) and the cookbook has 3,338, so the plan needs the full outline from
  a tool.
- **Ultra.** When an upload is flagged large and subagents are on, the routing text names the
  plan: delegate parts to subagents — on the Ultra subagent model, FORK.md §3 — with each
  part's line range and the question, then reduce. Or move `analyze_document`'s map step onto
  subagents directly. Pick one path, not both.
- **Double Plus Ultracode.** Add a long-document recipe to the brief in `ultracode.py`: part
  plan, then `pipeline(parts, …, {concurrency})` with a `schema` for the notes, then a
  hierarchical reduce, each child reading only its own range.
- **Concurrency from the GPU.** Take it from the model's parallel slots (FORK.md §34) rather
  than a constant; on one local card, extra parallelism only queues.

**Key files** — `backend/packages/harness/deerflow/documents/chunking.py`,
`backend/packages/harness/deerflow/documents/analysis.py`,
`backend/packages/harness/deerflow/tools/builtins/analyze_document_tool.py`,
`backend/packages/harness/deerflow/agents/middlewares/uploads_middleware.py` (routing text),
`backend/extensions/sources/deerflow-extension-workflows/deerflow_extension_workflows/ultracode.py`
and its `examples/` twin, `backend/scripts/benchmark/drift_eval/`.

**Done when** — on the §25a drift corpus and on the cookbook, an Ultra run and a Double Plus
Ultracode run each return a coverage line naming every part read, recover the planted late
fact, and keep every child prompt under its model's window; an outline-first run on a narrow
question reads strictly fewer parts than a full read; and wall-clock time beats sequential
`analyze_document` on the same model and GPU.

---

## 36. Consequential tool calls wait for a yes

**Goal** — A tool call that changes something outside the conversation — creating a
repository, pushing, opening an issue, sending a message, spending — pauses for the user's
approval unless the operator pre-approved it.

**Why it fits** — In the run behind items 33–36, a model asked about recipes created a public
GitHub repository through the GitHub MCP server, whose tools include `create_repository`
beside its reads. No injected text was involved, so item 23's provenance gate would not have
caught it: the instruction came from a confused model, not from fetched content. Today the
only stop is an operator-written denylist (`guardrails` with `AllowlistProvider` and
`denied_tools`), off by default. `McpToolOverride` carries nothing but routing, and scheduled
runs are non-interactive by design, so they have nobody to ask.

**Depends on** — nothing. It shares the `guardrails/` seam with item 23, so one provider
decides both, but it is the other axis: who asked, not where the text came from.

**Scope**

- Classify every tool as **read**, **local write** (inside the thread's workspace) or
  **outward**. Built-ins declare their class. MCP tools take their server's annotations
  (`readOnlyHint`, `destructiveHint`, `openWorldHint`) as a hint only — annotations come from
  the server — so an unannotated tool, or one from an untrusted server, defaults to outward.
- An outward call pauses with a LangGraph interrupt and an approve/deny card in the chat;
  a denial returns a tool error the model sees. Scheduled and other non-interactive runs deny
  outward calls that were not pre-approved, and the run history says why.
- Operator pre-approval per server and per tool in `extensions_config.json`
  (`tools.<name>.approval: auto | ask | deny`, on `McpToolOverride`, which already accepts
  extra fields), mirrored in Settings.
- Ship the GitHub MCP example read-only. The official server takes `--read-only` or
  `GITHUB_READ_ONLY=1` and narrows by `GITHUB_TOOLSETS`
  ([docs](https://pkg.go.dev/github.com/github/github-mcp-server)); the example still
  launches the older `@modelcontextprotocol/server-github`.
- Until this lands, the stop is config: `guardrails.enabled: true` with
  `deerflow.guardrails.builtin:AllowlistProvider` and `denied_tools` listing the write tools
  of every enabled MCP server.

**Key files** — `backend/packages/harness/deerflow/guardrails/` (provider, middleware,
builtin), `backend/packages/harness/deerflow/config/guardrails_config.py`,
`backend/packages/harness/deerflow/config/extensions_config.py` (`McpToolOverride`),
`backend/packages/harness/deerflow/mcp/tools.py`, `extensions_config.example.json` (the
`github` server), `frontend/src/components/workspace/` (the approval card), `SECURITY.md`,
`backend/tests/test_consequential_tool_approval.py` (new).

**Done when** — with the GitHub MCP server enabled, an interactive chat's `create_repository`
call shows an approval card and changes nothing until approved; a denial reaches the model as
a tool error; a scheduled run's outward call is denied with a reason; read tools run without
a prompt; and an MCP tool with no annotations is treated as outward.

---

## 37. Model-aware system prompts

**Goal** — The lead agent's system prompt comes in two shapes. A **standard** prompt, as
small as it can be while keeping every rule that matters, used by default and always on a
small window. And **tuned overlays** for a few big-name model families — local (Qwen, Gemma,
Meta's Muse and Llama, DeepSeek, Mistral) and cloud (Claude, GPT, Grok, Gemini, Kimi) — each
a handful of lines that adjust the standard prompt to how that family reads instructions,
formats answers and calls tools.

**Why it fits** — FORK.md §47 measured the fixed part of a request — system prompt plus tool
schemas — at 15K–22K tokens on a synced 32K Ollama entry, which is what refused a fresh Flash
chat on `deepseek-r1:14b`. That pass cut it to 7.4K–11.4K and the Flash prompt to ~2.5K, but
it is still one prompt for every model, written for a frontier cloud model. Families differ
in ways a single prompt can only average over: how a system message is treated (some local
templates fold it into the first user turn), how tool calls are emitted through Ollama's
chat templates, how much formatting an answer gets by default, and how literally a
capitalized MUST is taken — an emphatic rule a large model needs once can make a small one
over-clarify or refuse. The fork's thesis is local and cloud side by side, so the prompt
should be good for both rather than a compromise between them. Claims like these are
hypotheses until measured, which is why every overlay ships with numbers.

**Depends on** — nothing to start the standard prompt. The overlays are better measured on
item 25's regression suite; until it exists, a fixed task set run by hand will do, recorded
in the PR.

**Scope**

- **The standard prompt.** Split `SYSTEM_PROMPT_TEMPLATE` into a minimal core — identity,
  the user-input and confidentiality boundaries, response style (overview first, detail on
  request, commands in copy-pasteable blocks), file locations, the rules the tool schemas do
  not carry — and optional sections (citation detail, skill-system detail, worked examples)
  that a large window adds back. Keep every placeholder, so a saved `SYSTEM_PROMPT.md`
  (FORK.md §19) still renders and still wins over both shapes.
- **Profiles are data, not forks of the template.** One file per family (for example
  `lead_agent/prompt_profiles/<family>.md`) of additions and replacements at named anchors,
  so an upstream sync that edits the template touches one place, and a profile cannot drop a
  security rule because it cannot see one.
- **Which profile a model gets**: an explicit `prompt_profile:` on the model entry (config
  and Settings → Models), else a match on the model id (`qwen*`, `gemma*`, `llama*`/`muse*`,
  `deepseek*`, `mistral*`, `claude*`, `gpt-*`, `grok-*`, `gemini*`, `kimi*`), else standard.
  Resolve it where the small-window decision is made (`assemble_lead_agent`), and record it
  in the assembly descriptor so a trace says which prompt a run had.
- **Measured, never guessed.** An overlay ships only with a recorded comparison against
  standard on its family: answer length, overview-first compliance, fenced and runnable
  command blocks, valid tool calls, clarification and refusal rate, and tokens per answer.
  One that does not beat standard is not shipped.
- **The critical context-fit check runs per profile**: no profile may push any composer mode
  over `FIXED_REQUEST_ALLOWANCE_TOKENS` on a small window.
- **Visible and reversible**: Settings → System prompt shows which profile each model gets,
  and an administrator can switch profiles off and fall back to standard.
- **A design run's lead prompt (moved here from item 79, E7, on 2026-12-08).** The lead
  prompt's "Think concisely" pulls against a CAD design run's work
  ([docs/cad-parity-fixes.md](docs/cad-parity-fixes.md), E7). The design brief can only
  append, so dropping the line is a change to the standard prompt or to a family's profile,
  which reaches every run on it, not only design runs; item 69's bench measures what it does
  to design runs.

**Key files** — `backend/packages/harness/deerflow/agents/lead_agent/prompt.py`,
`backend/packages/harness/deerflow/agents/lead_agent/system_prompt_store.py`,
`backend/packages/harness/deerflow/agents/lead_agent/agent.py`,
`backend/packages/harness/deerflow/config/model_config.py`,
`backend/packages/harness/deerflow/agents/assembly_descriptor.py`,
`backend/tests/test_context_fit_critical.py`,
`frontend/src/components/workspace/settings/` (the system prompt page), `scripts/benchmark/`.

**Done when** — the standard prompt renders by default, is smaller than today's and passes
the existing prompt contract tests; at least four overlays (two local families, two cloud)
ship, each with a recorded comparison that beats standard on its family; an unknown model
gets standard; a saved `SYSTEM_PROMPT.md` is untouched; and the critical context-fit check
passes for every profile.

---

## 38. Context window analytics

**Goal** — A per-conversation view of the model's context window that reads like the cost
view. It shows how full the window is now and against which limit, what fills it, and for
every turn how much was added and how much compaction or the context guard took back out.
The question it answers — why did this chat get refused, summarized or slow — is then
answered from the conversation itself, not from logs.

**Why it fits** — On a local model, context is the scarce resource, more than money, which a
local model does not spend; a 32K–190K window is this fork's everyday constraint. The fork
measures it today, but only now and only half. The header badge
(`app/gateway/context_usage.py`) counts the checkpoint's messages with LangChain's
approximate counter and divides by the configured `context_window`. That leaves out the
fixed part of every request — system prompt plus tool schemas, 7K–22K tokens per FORK.md
§47 — and divides by the whole window, though `num_predict` is reserved for the reply and
the guard fills only 90% of the rest. A chat the guard is about to refuse can read 40% in the
header. Tuning a window (`ollama.vram_gb`, `kv_cache_type`, the model choice) has no
feedback loop beyond the picker's label. The cost view already has the shape this needs:
`ThreadTokenUsageResponse.steps` gives one point per user turn, per run, with superseded runs
accounted for (FORK.md §17).

**Depends on** — nothing. It reuses the per-turn steps of the token-usage endpoint (§17),
durable run events (§28) and the guard's own estimator (`estimate_request_tokens`, §45 and
§47).

**Scope**

- **One measure: the guard's.** A model call's context is what the context guard measured for
  that call — the fixed part (system prompt plus tool schemas in the form actually sent, full
  or short), the conversation, the total, and the limit it enforced (prompt space ×
  `REQUEST_FIT_SHARE`). Where the provider reports input tokens (`usage_metadata`), record
  them beside the estimate, not instead of it: providers are not uniform about cached
  prefixes, so a provider count alone can read lower than what the window holds. Every chart
  says which number it shows.
- **Numbers, never content.** The guard and the summarization middleware emit one small
  structured record per model call into the run's events: token counts, the limit, and what
  was elided or compacted (messages and tokens, before and after). Never message text. With
  `run_events.backend: db` the history survives a restart, like scroll-back (§28).
- **Per turn, like the cost steps.** For each step: context at the turn's first model call, at
  its peak and at its end; tokens added (the user message, tool results, the answer) and
  removed (compaction, the guard eliding old tool results, `/compact`), with the turn that
  triggered a compaction marked. Subagent calls are listed under their step but kept apart
  from the lead's window, since each runs in its own.
- **A truthful badge.** The header percentage becomes the last call's total against the
  guard's limit, not the raw window, and its hover says what it counts. A thread without
  recorded calls (older threads, a run that failed before its first model call) keeps
  today's estimate, labelled as one.
- **The panel.** Clicking the badge opens a panel beside the cost overview:
  - a per-turn chart of context size, with compaction drops marked;
  - a composition bar for now — fixed, summary, user, assistant, tool results, attachments;
  - the next compaction trigger and the guard's limit, drawn as lines;
  - which model's window the chart is measured against. A model switch mid-thread changes
    the limit, and the chart shows the change rather than averaging it away.
- **One read per header render.** Extend `ThreadTokenUsageResponse.context_usage` with the
  per-step series, or add a sibling `GET /api/threads/{id}/context-usage` with the same owner
  scoping and the same handling of superseded runs as the cost steps.

**Key files** — `backend/app/gateway/context_usage.py`,
`backend/app/gateway/routers/thread_runs.py` (`ThreadContextUsage`, `ThreadTokenUsageStep`),
`backend/packages/harness/deerflow/agents/middlewares/context_window_guard_middleware.py`,
`backend/packages/harness/deerflow/agents/middlewares/summarization_middleware.py`,
`backend/packages/harness/deerflow/utils/context_budget.py`,
`frontend/src/components/workspace/context-usage-badge.tsx`,
`frontend/src/components/workspace/token-usage-indicator.tsx`,
`frontend/src/core/threads/token-usage.ts`.

**Done when**

- The badge's number equals the guard's own total for the last call, against the guard's
  limit; a test drives one request through the guard and compares the two.
- A thread's per-turn series shows the tokens added and removed by every turn, including
  each compaction and elision it went through.
- The series survives a Gateway restart on the database event store.
- No message text is stored for it.
- An older thread without records still shows today's estimate, labelled as one.
- The critical context-fit check is unchanged.

---

## 40. One model plane for the companion apps

**Goal** — newsdesk and FrontalRobotomy call a model by the name this fork already
resolved. The transport, the key and the Grok sign-in stay here. Neither app keeps a
second client or a second grant.

**Why it fits** — The fork's thesis is one personal AI, cheap because the local models
are local and the paid keys are few. newsdesk already *reads* the published
`config.example.yaml` and then reimplements every transport, and it signs in to Grok
again. FrontalRobotomy talks only to Ollama. A model added here, a Responses-only Grok
model, or a lapsed sign-in shows up in one app and not the others. The detail, including
the transports and the call shape, is [docs/companion-apps.md](docs/companion-apps.md).

**Depends on** — nothing shipped here. newsdesk's own catalog and subscription code is
the behaviour being replaced, not a dependency. FrontalRobotomy's orchestrator (its
roadmap item 12) is not required; when it is built it should call this, not grow a client.

**Scope**

- A loopback-only Gateway endpoint. The caller sends a model **name** from the resolved
  list, messages, and optionally tools. The Gateway picks the transport from the model
  entry, the way `deerflow/models/factory.py` already does: chat completions,
  `use_responses_api` for GPT-6, Anthropic, Gemini's native SDK, `ChatOllama` with the
  synced `num_ctx`, and the ChatGPT / Grok / Kimi subscription classes, including a Grok
  model that only answers on xAI's Responses API.
- The caller does not send a `base_url`, a key, or a token. An unknown name is a 404,
  not a request to a URL the caller chose. Provider addresses stay pinned in this fork.
- Streaming, and vision for the models that already declare `supports_vision`. Prices
  come back with the model so newsdesk's spend caps still mean something. newsdesk keeps
  its own budgets, fallbacks, role assignment and schema check; those are its policy.
- One Grok sign-in: this fork's Settings page. newsdesk's pasted provider keys and its
  own subscription sign-in come out only after a call through this endpoint works for
  the jobs that use them today, including a scheduled run. Don't delete the second grant
  in the same change that adds the endpoint.
- FrontalRobotomy's scorer and teacher may use the endpoint. Its training does not: a
  LoRA run is not a chat completion. Its later orchestrator (its item 12) names a model
  from this list.
- Do not mount `config.yaml` into the other containers.

**Key files** — `backend/packages/harness/deerflow/models/factory.py`,
`backend/packages/harness/deerflow/models/subscriptions.py`,
`backend/packages/harness/deerflow/models/subscription_providers.py`,
`backend/app/gateway/routers/models.py`, the nginx configs under `docker/nginx/`.
In StocktonRich: `newsdesk/llm/router.py`, `catalog.py`, `subscriptions.py`,
`ollama.py`, `openai_compat.py`, `responses.py`, `claude.py`. In FrontalRobotomy:
`frontalrobotomy/ollama/client.py`, and its roadmap item 12 when that is written.
The contract: [docs/companion-apps.md](docs/companion-apps.md).

**Done when**

- A newsdesk job and a FrontalRobotomy scoring run can both name `grok-…` on the
  connected Grok plan, an `use_responses_api` model, and an Ollama model, and the
  tokens never leave this fork's store. A test proves the caller cannot choose the
  address.
- newsdesk no longer fetches `config.example.yaml` to discover models, and no longer
  offers a second Grok sign-in. Its model audit's "port the client" step is deleted
  in the same change, because there is nothing left to port.
- A scheduled newsdesk run still answers if this fork's Gateway is up, and skips with
  the reason it skips today if the PC is off.
- No new key, token or provider URL is written into StocktonRich or FrontalRobotomy
  state, logs or diagnostics.

---

## 41. Companion apps on the welcome screen

**Goal** — An empty chat offers Stockton and Frontal Robotomy. They open already
wearing this fork's light or dark theme. The marketing landing page does not change.

**Why it fits** — The two apps are how this deployment handles news and training, and
today they are two more bookmarks on the tailnet. The welcome screen is the splash a
person actually lands on (`/workspace/chats/new`). The page at `/` is upstream's
landing and it is forced dark, so a launcher there cannot follow the theme and will
conflict on every sync.

**Depends on** — item 40 for the apps being worth opening as part of this one. The
buttons may be built against configured URLs before 40 lands, but they are not done
while each app still asks for its own Grok login. The look is specified in
[docs/companion-apps.md](docs/companion-apps.md); apply it, don't redesign it.

**Scope**

- Two buttons in `Welcome`, under the greeting: **Stockton** and **Frontal Robotomy**.
  Hidden when the URL is not configured. They open a new tab. On a 390px width they
  wrap with the greeting and do not cover the input.
- Serve newsdesk on this origin, proxied at `/apps/newsdesk/`, loopback only. Forward its
  `Tailscale-User-Login` header; do not disable that check. Frontal Robotomy is not
  proxied: its button opens the page's own address, which the page guards with its own
  credential (FrontalRobotomy roadmap item 26). Do not publish `8742`. insider is not a
  third button and not a third proxy; it stays where newsdesk already links it.
- The URLs are operator config in `config.yaml`. Empty is the default.
- Theme: a `deerflow-theme` cookie of `light`, `dark` or `system`, written by the
  existing appearance control and by these buttons. `system` follows
  `prefers-color-scheme`; an explicit choice wins over the operating system. Both
  satellites read it and grow a control that writes it back. Tokens, radius, the
  indigo accent that goes away, and the chart colours that stay are in the doc.
  Do not import this fork's CSS into those apps.
- Not on `frontend/src/app/page.tsx`.

**Key files** — `frontend/src/components/workspace/welcome.tsx`,
`frontend/src/components/workspace/chats/chat-instance.tsx`,
`frontend/src/components/theme-provider.tsx`,
`frontend/src/components/workspace/settings/appearance-settings-page.tsx`,
`frontend/src/styles/globals.css`, `docker/nginx/nginx.conf`,
`docker/nginx/nginx.local.conf`. In StocktonRich: `newsdesk/web/static/app.css`
and `newsdesk/web/templates/base.html`. In FrontalRobotomy:
`frontalrobotomy/app/static/style.css` and the page headers. The spec:
[docs/companion-apps.md](docs/companion-apps.md).

**Done when**

- A fresh chat shows both buttons when the URLs are set, and neither when they are
  not. The marketing page at `/` is unchanged and still forced dark.
- Opening Stockton does not ask for a login this fork has already satisfied, and
  does not drop the Tailscale identity check.
- Switching to light here and opening either app shows the light tokens from the
  doc; switching to dark shows the dark ones; `system` follows the operating system.
  A contrast check of newsdesk's existing status and chart colours on the new
  backgrounds is recorded, and the colours are not replaced by `--chart-*`.
- At 390px the buttons wrap and the input is still usable. Item 18's layout is
  not regressed.
- No satellite port is bound on anything but loopback.

---

## 42. One card, one turn

**Goal** — Ollama and training stay on the daily PC (i9-12900K, 64 GB RAM, RTX
3090). The home server only serves the pages. A training run and a chat take turns
on that one card, instead of both grabbing it.

**Why it fits** — The card is the scarce thing, and three locks already miss each
other: newsdesk's flock lives on the server's disk, this fork's arbiter only sees a
GPU attached to the Gateway, and FrontalRobotomy's lock only covers its own jobs.
Training runs in Docker on the PC for hours. A server-side lock cannot see it. The
layout and the three locks are drawn in
[docs/companion-apps.md](docs/companion-apps.md).

**Depends on** — nothing. It is more urgent once item 41 makes training easy to
start, so do it before that night. It does not depend on item 40.

**Scope**

- One lock on the PC, taken before any Ollama call from this fork, newsdesk, insider
  or FrontalRobotomy, and before a training or conversion container starts. Training
  takes it before it unloads Ollama. The kernel releases it if the holder dies.
- A waiter says it is waiting. It does not start a second copy of the model, and it
  does not kill a training run to answer a chat.
- `OLLAMA_NUM_PARALLEL` stays 1. Confirm the 24 GiB budget is set (`ollama.vram_gb`
  or Settings → Models → *Local GPU memory*); a remote daemon is not measured, so an
  unset budget silently flattens every window to the clamp.
- ComfyUI counts as a holder only if it is running on that card. Don't leave it on
  the home server and expect it to draw.
- vast.ai does not take this lock, and neither does an API call. FrontalRobotomy's
  roadmap item 13 stays the rented-GPU plan; don't build another one here.
- Do not move the trainer into the Gateway. The *Deliberately not* entry on
  fine-tuning still holds.

**Key files** — `backend/packages/harness/deerflow/community/comfyui/arbiter.py`,
`backend/packages/harness/deerflow/subagents/local_residency.py`,
`scripts/sync-ollama-models.py`. In StocktonRich: `newsdesk/engine/gpu.py`,
insider's matching gate, `ollama.gpu_lock_file`. In FrontalRobotomy:
`frontalrobotomy/gpu.py`, `frontalrobotomy/train/remote.py`.

**Done when**

- With a training container running on the PC, a chat and a newsdesk run wait, say
  so, and proceed when the container exits — including when it is killed. A test
  stands in for the lock; the real card is the acceptance check, named as such.
- Two of those callers cannot hold the lock at once. A dead holder does not leave
  it taken.
- No code path unloads Ollama in order to jump the queue.
- The home server still has no published port except the ones Tailscale Serve
  already fronts, and the 3090 is still the only GPU any of this uses.

---

## 49. Ollama models from Settings

**Goal** — A local model is found, sized against the card, pulled and deleted from
Settings → Models. It appears in the picker with its window sized, without a terminal.

**Why it fits** — The README's promise is that the model list follows `ollama pull`.
Acquiring the model is the half still done by hand. Item 16 set the rule for downloads in
this fork: limits an operator sets, not limits the agent chooses. The download itself is
done by the Ollama daemon through its own API, on whichever machine runs it, so the
Gateway never writes weights to disk.

**Depends on** — nothing shipped. It reuses the VRAM sizing behind `ollama.vram_gb`.

**Scope**

- Admin-only. Pull with streamed progress, cancel, delete.
- A fit indicator before the download: fits, tight, or too large for the configured card,
  from the same sizing the sync uses.
- Finding a model: a short curated list committed in the repo (name, size, tool calling,
  vision, window), plus pulling by exact name. No scraping of the Ollama website; Ollama
  documents no library-search endpoint.
- A size cap and the registry host are operator config, in `config.yaml`, not in anything
  the API can write.
- After a pull, run the existing sync so the new entry gets its `num_ctx`.
- Not an agent tool. A model in a conversation cannot start a download here. A specialist's
  fetch is item 67's, by its level and inside the operator's ceiling.
- It does not touch ComfyUI checkpoints; item 16 owns those.

**Key files** — `scripts/sync-ollama-models.py`,
`backend/app/gateway/routers/models.py`,
`frontend/src/components/workspace/settings/model-settings-page.tsx`, the `ollama:` block
of `config.example.yaml`, `SECURITY.md`.

**Done when** — a model over the cap and a name outside the registry are each refused with
the reason; a permitted pull shows progress, survives a page reload and ends with the
model selectable and sized; a non-admin cannot start one; and the context-fit critical
check passes for the newly synced entry.

---

## 52. Memory that helps a coding agent

**Goal** — The agent remembers how *this repository* is built and tested, what went wrong
last time, and how a past session solved a similar problem, without the user repeating it.

**Why it fits** — A review of `deerflow/agents/memory/` against coding work (FORK.md §55)
found long-term memory built for facts about the *user*: the extraction prompt
(`memory_update.chat.yaml`) stores only user-scoped, durable, descriptive facts and
explicitly forbids "workspace state, exact current file/commit/error state"; tool-call
turns are dropped before extraction; summaries are global per user. That is right for
preferences and wrong for "this repo's tests run with `make test` from `backend/`".
Procedures already have a home in skills (§55's learning loop); what is missing is the
small, always-relevant layer under them.

**Depends on** — nothing open. Skills (§55) stay the place for multi-step procedures.

**Scope**

- **Repository scope.** Key facts to a repository identity (the normalized `origin`
  URL, falling back to the workspace path) and inject only the facts of the repository
  the run is working in. Today the nearest thing, project memory
  (`deerflow/projects/memory.py`, 30 facts / 2 KiB), is keyed to a user-created
  conversation group with no repository field.
- **A procedure/constraint category** for "how to build, test, run, deploy here" and
  "never do X here", admitted by the deterministic gate only with evidence from a
  successful tool run in the same turn, so a guessed command never becomes memory.
- **Agent-writable project memory.** No tool reaches project facts; in `mode: tool`
  the agent can write user facts but not the conventions of the project it is in.
- **Search over past conversations.** `/threads/search` matches titles only and the FTS5
  index covers facts only; an FTS index over finished runs' final answers (not tool
  output) would let the agent find "how did we fix the flaky test last week".

**Key files** — `deerflow/agents/memory/backends/deermem/deermem/core/prompts/memory_update.chat.yaml`,
`core/storage.py`, `core/message_processing.py`, `deerflow/projects/memory.py`,
`deerflow/agents/memory/tools.py`, `app/gateway/routers/threads.py` (search).

**Done when** — a fact learned while testing repository A is injected in a later run on
A and never on B; a guessed command that failed is not stored; and the 32K critical
check still fits.

---

## 60. The deviation monitor's live acceptance

**Goal** — Measured evidence that the deviation monitor (FORK.md §57) stops real drift on
real models without stopping runs that were on task, recorded beside the drift eval's
results, and the defaults (cadence, noise control, the evidence cap) kept or changed on
that evidence.

**Why it fits** — The monitor shipped tested offline only: every judge reply was scripted,
including inside a real agent graph. Nothing yet shows how often a small local judge flags
fluent on-task work (FORK.md §25a found judges agree with fluent output more often than they
should, the opposite risk), how often the re-ask and the mechanical signals turn a true
drift into a stop, or what a check every few steps costs a local GPU in wall time and model
swaps.

**Depends on** — LLM keys and Ollama with a 32K local model on the owner's host, and
`make dev`. Nothing in this file.

**Scope**

- Give the drift eval's agent mode a way to turn the monitor on. Today
  `backend/scripts/benchmark/drift_eval/agent.py` posts `/api/runs/wait` with no run
  context, so every run is unmonitored; a `MONITOR=<model> CADENCE=steps:3` option on
  `make drift-eval` that sends the `deviation_monitor` context key, with a test of the body
  it sends, is the first change.
- Run `make drift-eval MODE=agent` on one local 32K model and one cloud model, each with the
  monitor off and with it on (every 3 steps, and every turn), the monitor model once the
  chat's own model and once a different one. Record drift caught, false stops, `unsure`
  rates, the extra wall time per run and the monitor's spend.
- A run that drifted with the monitor off and finished on task with it on (a retry in Ultra,
  or a stop that named the request) is the acceptance case; a stop on an on-task answer is a
  false stop and is recorded with its reason.
- If false stops are common, change the noise control (the re-ask, the signals) or the
  prompt's bias, not the threshold of a critical check.

**Key files** — `backend/scripts/benchmark/drift_eval/agent.py` and `__main__.py` (the
option), the `drift-eval` target in the `Makefile`,
`backend/packages/harness/deerflow/agents/middlewares/deviation_monitor_judge.py`
(prompt, evidence), `deviation_monitor_middleware.py` (noise control), `docs/guide/deviation-monitor.md`, FORK.md §57.

**Done when**

- The drift eval's results hold off/on pairs for both models, with false stops and the time
  each check added.
- FORK.md §57's known gaps no longer say that no live run happened, and the defaults are kept
  or changed with the numbers that decided it.

It costs the main agent nothing per request: no tool and no prompt text; the checks run
beside it, billed to the run.

---

## 65. Tuned specialists stay out of the model list

**Goal** — A model FrontalRobotomy tuned sits in the Ollama this fork lists, and is never
offered as a chat model, a lead, a subagent's model or a Democracy panelist.

**Why it fits** — The README's promise is that the model list follows `ollama pull`, and
`scripts/sync-ollama-models.py` writes an entry for every model the daemon holds.
FrontalRobotomy imports each tune into that same daemon as `fr-<base>-<language>-<run>`
(its FEATURES.md §7), and its first one arrived on 2026-11-14. Such a model is tuned on one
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

**Goal** — In a run that delegates, different kinds of work go to different models without
anyone choosing per call: each kind of subagent has its model, and a thread can change the
table.

**Why it fits** — The fork is cheap because local models do what they can and paid keys do
the rest. Most of the machinery is here, one piece at a time. Settings → Subagents lets an
admin create further subagent types, each with its prompt, tools and model, and
`subagents.custom_agents` does the same from `config.yaml`. A built-in type gets a model
only from `subagents.agents.<name>.model` in `config.yaml`. Ultra's second picker sends
every delegation of a thread to one model (FORK.md §3). A Democracy panelist and a workflow
step can each name theirs (FORK.md §22, the Script workflows README). And `model_routing`
picks by what a task needs. What is missing is what a person sees: the kinds now ship (FORK.md §60:
`reader`, `planner`, `reviewer`, `coder`), but every one of them inherits the lead's model,
and the thread's picker overrides every kind with one choice. The owner's words (2026-11-28): "in ai at home's modes where
subagents are used, all subagents use the same model."

**Depends on** — nothing shipped. Where two local models would share the card, the
residency gate (`subagent_runtime.local_model_capacity`) stays the rule, and item 42 the
lock.

**Scope**

- **Kinds that ship — shipped** (FORK.md §60): `reader`, `planner`, `reviewer` and
  `coder`, each with its prompt, tool allowlist and `model: inherit`; a definition an
  install already has under one of those names keeps running
  (`test_shipped_subagent_kinds.py`). The four description lines cost about 80 tokens
  of the 32K allowance; a kind added later states its count the same way.
- **Settings → Subagents sets the model of a built-in kind too**, stored outside
  `config.yaml` the way managed definitions are.
- **The thread's picker becomes a table.** The second picker, shown in Ultra and workflow
  modes, sets a model per kind, each "Follow lead" by default, instead of one for all.
  `subagent_model_name` stays as the all-kinds choice, because upstream's "ask <model> to …"
  control shares that key (FORK.md §3).
- **One order of precedence, written down once and pinned by a test**: this call's
  `task(model=…)`; then the thread's choice for the kind; then the thread's choice for all
  kinds; then the kind's own setting; then the routing policy; then the lead. Today
  routing, when a rule matches, overrides a kind that pins its own model (`task_tool.py`,
  the block after `apply_routing_policy`); this change puts the kind's setting above
  routing, which is what FORK.md §15 already says, and adds the test. The task tool's
  `model_name` keeps its rule: it must not contradict the thread's choice, or the call
  fails as it does today. Durable batches (`subagents/batch_service.py`) resolve through
  the same function.
- **Routing can match on the kind**: a `model_routing` rule gains a `subagent_type`
  condition beside `needs_tools`, `needs_vision`, `needs_thinking` and the context bounds.
- **Workflows**: `agent()` gains an optional `kind`, checked against the registered
  subagent types. A step that names one runs on that kind's model — the thread's table,
  then the kind's setting — unless it passes `model`. A step with neither behaves as
  today. The extension's API version moves, and its README says so.
- The subagent card names the model that ran and which rule chose it, as it does for
  routing today. A specialist (item 65) is never selectable anywhere here.

**Key files** — `backend/packages/harness/deerflow/subagents/config.py`, `registry.py`,
`routing.py`, `executor.py`, `batch_service.py` and `builtins/`,
`backend/packages/harness/deerflow/tools/builtins/task_tool.py`,
`backend/packages/harness/deerflow/agents/lead_agent/agent.py` and `prompt.py`,
`backend/packages/harness/deerflow/config/model_routing_config.py`,
`backend/app/gateway/routers/subagents.py`,
`backend/packages/harness/deerflow/persistence/managed_subagents/`,
`frontend/src/components/workspace/input-box.tsx`,
`frontend/src/components/workspace/settings/subagent-settings-page.tsx`,
`backend/extensions/sources/deerflow-extension-workflows/`, `config.example.yaml`,
`FORK.md` §3 and §15.

**Done when** — in one Ultra run with two kinds set to two models, each delegation runs on
its kind's model and its card names it; with nothing set, every delegation follows the lead
exactly as before, and a test compares the two; the thread's table overrides a kind's
setting for that thread only; `task(model=…)` still beats everything, by Democracy's
existing tests; a kind's own setting beats a matching routing rule, and a rule with
`subagent_type` matches that kind and no other; a definition an install already has named
`coder` still runs unchanged; two kinds set to two local models that do not fit the card
together run one after the other at the residency gate, and neither fails; and the
context-fit critical check passes with the new kinds described.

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
it the way item 16 does: a model's call starts one, inside limits the operator wrote in
`config.yaml`.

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
- It does not touch ComfyUI checkpoints (item 16) or ordinary Ollama models (item 49).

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

**Goal** — Asked for code, the lead cuts the work into chunks and picks each one's language.
For each chunk a `coder` subagent gets a specialist's draft, cleans it up, builds and tests
it. The lead cleans up the whole when the chunks are done, and the run says who wrote what.

**Why it fits** — The owner's words: this fork should "build a specialized coding agent"
(2026-11-28), and, as an example (2026-11-30): "once the orchestrator LLM picks a language,
the subagent implementing it is split into two, one big model (for instance qwen 27B) to do
the cleanup and a base model doing the programming. The base model is the tuned one,
usually a tuned qwen 4B doing programs it (it's expected to be incomplete but to cut down
the total time and resources used) and then the bigger one cleans it up. The orchestrator
then moves to the next chunk (or they're ran in paralell if the hardware allows it) and
cleans it up completely when done." A specialist is a small local model that writes in a
block language. With one 27B model writing both, flowlang took 83% fewer tokens than
FastAPI on the tasks both passed (flowlang handoff, 2026-11-07, section 7.1). That is the
language's saving; what a tuned small model adds or loses, and how early it should hand
over, is what FrontalRobotomy's item 34 measures, and this item is not started before that
table shows a saving. A specialist is also not a chat model: one prompt, block programs,
no tools. So it is a tool, and the two models around it are ordinary ones from the list.

**Depends on** — FrontalRobotomy's items 34 (the measurement, which gates this), 20 (the
specialist tool: an MCP server with three tools — write a segment, check a segment, list
the specialists) and 28 (the runtime beside this fork). Item 66 (the `coder` kind and its
model, which exist by then) and item 67 (a scored specialist, and the levels) here. Item
42: a specialist call takes the card's lock for that call, never for a subagent's whole
run, which would wait on itself.

**Scope**

- **Three roles.** The lead is the orchestrator, on the thread's model. The `coder` kind's
  own model is the one that cleans up — the local 27B in the owner's example — set like
  any kind's (item 66). The specialist is the tool.
- **The `coder` kind from item 66 gains two things**: the three specialist tools in its
  allowlist, and the `specialist-coding` skill. Nothing else about it changes.
- **A skill, `specialist-coding`, in two parts.** For the lead: cut the work into chunks
  with their interfaces, pick each chunk's language or library, and delegate one chunk per
  `coder`. For the `coder`: ask the tool for a draft of the chunk; read it; finish it —
  a draft may come back marked "not passed" with what is wrong and with the language's
  reference, and that is expected; check the result with the tool; then build and test.
  On "nobody for that", write the chunk yourself. On "busy", ask again while the entry's
  deadline allows if another draft holds the card; write it yourself if a training holds
  it or the wait ran out. On "being fetched and scored", hold the chunk or write it
  yourself when the time named has passed.
- **A draft is cleaned up, not thrown away, and never delivered unfinished.** What the
  specialist wrote is the starting point even when its checker failed it. A chunk still
  marked "not passed" after the `coder`'s cleanup is reported as such, not handed on.
- **Side by side where the hardware allows.** The lead delegates chunks together: 3 at
  once and 6 in a run by default (`subagent_runtime.max_running`,
  `subagents.max_total_per_run`). A `task` call over either is dropped, so the lead cuts
  no more chunks than the run may delegate and writes the rest itself. Each specialist
  call waits its turn for the card inside its deadline, so on one card the drafts are
  written one after another, while a cleanup on a model that is not on that card runs
  alongside. The subagent cards show what waited.
- **In a mode without subagents the lead has no `task` tool.** It is then the coder itself:
  it holds the same three tools and follows the coder's part chunk by chunk.
- **The lead finishes.** When the chunks are back it assembles them, builds and tests the
  whole, and fixes the joins.
- **The tool's entry** is a disabled example in `extensions_config.example.json`, as
  `frontalrobotomy mcp --print-config` prints it. Its key is `frontalrobotomy` with
  `tool_name_prefix` on, and the `coder`'s allowlist names the three tools as they are
  bound, `frontalrobotomy_<tool>`; a test fails if the key and the allowlist drift apart.
  The shipped example is the HTTP one, to the runtime's own container, with its credential
  read from the environment. The stdio entry is documented beside it, with a pinned
  version, a `tool_call_timeout` taken from the deadline FrontalRobotomy measured, and the
  fact that it puts the runtime inside the Gateway's container. It is an MCP entry and not
  an extension because a plugin's tool call is cut at 30 seconds
  (`deerflow/extensions/plugin_tools.py`).
- **With tool approval on** (`hitl_approval.enabled`, and item 36 when it lands) an MCP
  tool is reviewed before every call, and a subagent's call waits at most
  `child_approval_timeout_seconds`. The documented entry lists the three bound names under
  `hitl_approval.allow_tools`, and says that without them each draft waits for a yes and a
  scheduled run gets none. The level (item 67), not this approval, is what guards a fetch.
- **With the conversation's internet switch off no MCP tool is bound** (FORK.md §27), the
  local specialist tool included, so the coder writes everything itself and the report
  says why. Exempting a loopback entry from the switch is the owner's decision, not taken
  here.
- **A file, not a retyped answer.** Where the runtime and the conversation's container
  share a folder the tool writes its draft there and answers with the path; the model
  edits that file and does not type the code out again.
- **What the coder itself runs, it runs only in the per-thread container.** An install
  without container mode gets the setup commands, and the coder reports that it could not
  build or test. A flowlang program is judged by FrontalRobotomy's runtime in the
  runtime's own process, as data, through the tool's check; that verdict is the test.
  Running one in the conversation's container needs an image variant built locally with
  flowlang's runtime and its serve command (`docker/sandbox-specialist/`, a `make` target
  and an `IMAGE=` value, the way `docker/sandbox-cad` is done); until it exists the skill
  says so.
- **Without a specialist it is still a coder.** With no tool configured, or nobody scored
  for the language, it writes the chunk itself and the report says so. What happens about
  that language afterwards is the level (item 67).
- **The report** names, per chunk, who drafted it, whether the draft had passed, what the
  cleanup changed, and how many rounds it took. The cost view already prices each model
  per turn; nothing here claims a saving it did not measure.
- **What it costs every request.** The skill's body costs 0 tokens until it is loaded. Its
  index line rides every request, like any enabled skill's; the change states that count,
  with its date, against `FIXED_REQUEST_ALLOWANCE_TOKENS` on a 32K window, and
  `test_context_fit_critical.py` passes.

**Key files** — `backend/packages/harness/deerflow/subagents/builtins/` (the `coder` kind's
allowlist), a new `skills/public/specialist-coding/`, `extensions_config.example.json`,
`backend/packages/harness/deerflow/config/extensions_config.py`, a new
`docker/sandbox-specialist/` and the `Makefile`, `config.example.yaml`,
`docs/companion-apps.md`.

**Done when** — against a stand-in specialist tool, in Ultra: a task in a covered language
makes the lead delegate its chunks to `coder` subagents; each calls the tool, finishes the
draft it got, checks it with the tool, and builds and tests it in the container; a draft
marked "not passed" is finished and passes, or is reported as not passed and not handed
on; "nobody for that" ends with the coder writing the chunk itself, and the report says
so; two chunks whose drafting shares one card are both drafted by the specialist, one
after the other, and a card held by a training ends with the coder writing the chunk
itself; a job cut into more chunks than a run may delegate loses none; in a mode without
subagents the lead does the coder's part itself; with `hitl_approval` on and the three
tools in `allow_tools`, a draft raises no approval; with the internet switch off the run
completes without the tool and the report says why; the lead's last step builds and tests
the whole; with the tool not configured the run completes without it; a request that does
not load the skill carries its index line and nothing of its body; and on a real install,
with FrontalRobotomy's runtime beside the Gateway and one scored flowlang specialist, a
chat in Ultra asks for a small backend and gets one that runs — the acceptance check,
named as such.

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

## 71. Skills found by search on a small window

**Goal** — Past a skill count, a small-window request carries `describe_skill` search over
each skill's full text instead of the `<skill_index>` list of every name.

**Why it fits** — Every public skill's name rides each 32K request (FORK.md §55), and §60
spent 20 of the last 216 tokens of headroom on four names. Anthropic's tool search cut tool
definitions from ~77K to ~8.7K tokens and raised MCP-eval accuracy (Opus 4: 49% → 74%;
anthropic.com/engineering/advanced-tool-use, 2025-11-24). SkillRouter (arXiv 2603.22455)
reports that hiding the skill body from the retriever costs 31–44 points of Hit@1, so search
the body, not the description.

**Depends on** — nothing. `skills/catalog.py` already ranks by keyword.

**Scope** — index name, description and SKILL.md body (BM25 or the existing intent scorer,
no embedding model required); above a configured count on a small window, replace the
index with one line naming the search tool and the top matches for the first message; keep
slash activation working by exact name. Prove recall on the shipped skills with a table of
requests and the skill each must find.

**Key files** — `deerflow/skills/catalog.py`, `describe.py`, the `<skill_index>` render in
the lead prompt, `test_context_fit_critical.py`.

**Done when** — a 32K request with every public skill enabled is smaller than today's and
the recall table passes; large windows are unchanged.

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

## 73. MCP tools as code in the sandbox

**Goal** — The agent can call configured MCP tools from a script in the sandbox, so it can
filter, join and loop over their results there and return only what matters.

**Why it fits** — Anthropic's "Code execution with MCP" (2025-11-04) cut a Drive→Salesforce
flow from ~150K to ~2K tokens; programmatic tool calling cut tokens 37% and removed most
round trips (advanced-tool-use, 2025-11-24). Cursor measured −46.9% tokens on runs using MCP
tools after syncing their descriptions to files (cursor.com/blog/dynamic-context-discovery).

**Depends on** — item 23 (the untrusted-content boundary), because a script that calls tools
widens what injected content can reach.

**Scope** — generate one stub per MCP tool under a read-only sandbox path; a loopback bridge
the stubs call, authorised per thread with the same tool policy as direct calls; a skill
that teaches the pattern.

**Key files** — `deerflow/mcp/`, `deerflow/sandbox/`, `deerflow/authz/`, a new public skill.

**Done when** — a request that needs one field from a large MCP result returns it with the
result never entering the model's context, and a tool the thread may not call fails from
the script exactly as it fails directly.

---

## 74. Skills induced from runs that passed

**Goal** — When the same multi-step procedure succeeds more than once, the agent proposes a
skill with a script and a test for it, and the skill is saved only when its test passes.

**Why it fits** — §55's learning loop saves skills the model writes; SkillsBench (arXiv
2602.12670) found self-written skills without checks slightly hurt (−1.3 points) while
curated ones helped (+16.2). Verified induction helps: ASI (arXiv 2504.06821) +23.5% over a
static agent with 10–15% fewer steps; Agent Workflow Memory (arXiv 2409.07429) +24.6–51.1%
relative success.

**Depends on** — §55's skill ledger and `skill_manage`.

**Scope** — detect repetition from the ledger and run history; `skill_manage` gains a
create path that requires a test file and runs it in the sandbox before saving; the user
approves the first save of each skill, as today.

**Key files** — `deerflow/skills/learning.py`, `skill_manage` tool, `completion_review_middleware.py`.

**Done when** — a skill without a passing test cannot be saved through the induced path; a
procedure repeated twice yields a proposal whose test runs green in the sandbox.

---

## 75. Local first, cloud on a failed check

**Goal** — A delegation of a kind marked for it starts on a local model and is retried once
on a cloud model when a deterministic signal says the local attempt failed: its tool calls
did not parse, its acceptance criteria were not met, or its checks failed.

**Why it fits** — The fork's cost story is local where it can be, paid where it must.
RouteLLM reported up to 85% lower cost at 95% of GPT-4 quality on MT-Bench
(github.com/lm-sys/RouteLLM); this cascade needs no router model, because the subagent
acceptance checks (`acceptance_checks.py`) already decide success in code.

**Depends on** — item 66 (a model per kind), and 72 for the check signal on coding kinds.

**Scope** — a per-kind `escalate_to` model; the retry gets the local attempt's report as
context; spend caps count both attempts; the subagent card shows both models.

**Key files** — `deerflow/subagents/executor.py`, `routing.py`, `acceptance_checks.py`,
`task_tool.py`.

**Done when** — a `coder` delegation whose acceptance check fails on the local model is
retried once on the cloud model and its card names both; one that passes locally never
reaches the cloud.

---

## 76. CAD checks that need more geometry

**Goal** — `cadkit.py check` and `render` catch the defects that pass every clash test
today: a body that floats, a cavity sealed inside a body, a fit whose first layer squashes
shut, gears and screws that bind only while they turn, a fit that rattles, and bores that
do not line up across bodies.

**Why it fits** — A research pass on 2026-12-05 over published CAD agents (CADSmith, the
CADTests evaluation, FunCAD-Harness, AgentsCAD; FORK.md §61) found that the gains come from
deterministic checks the model reads, not from more prompt. Each check below is one the
model is asked to do by eye or by hand today. They were left out of §61 because each needs
its own review: a floating-body rule must tell a lid lifted in a pose from one drawn in the
air, and a coupled sweep changes the poses format.

**Depends on** — nothing shipped. Every cadkit change follows the waiver order in §61: keep
the three `subprocess.run` lines where they are, merge a manifest-only change that
preapproves the new file hash, then the change.

**Scope**

- **Floating bodies.** Per pose state, a contact graph of bodies within the clearance plus
  a ground node; a body not connected to the ground is `FLOATING`, unless a new `free` key
  in `poses.json` lists it.
- **Sealed cavities and captive parts.** A render line for an inner void (it prints as
  infill) and a print line for a body enclosed in another's cavity (print in place:
  confirm it is meant).
- **First layer.** On the print layout, a hole or a mating edge identical at z = 0.1 and
  z = 0.5 has no chamfer, so the squashed first layer closes it by about 0.2 mm.
- **Coupled sweeps.** A sweep that drives several motions from one value (two gears at
  `-z1/z2`, a screw that advances `lead` per turn, a four-bar linkage), sampled 8 to 12
  steps per tooth pitch; the expected gap of a meshing pair is about `0.94 x` the
  backlash, not the backlash.
- **Loose fits and stops.** A capture probe that prints `LOOSE` when a lid or socket has
  more play than its clearance (report proposal 6), and a stop finder that sweeps a joint
  until first contact (proposal 8).
- **Bores.** Holes merged into bores across planes, compared with the `fdm.md` hardware
  table (an M3 clearance hole modelled at 3.0 is a defect), and coaxial alignment of
  bores across bodies (proposal 7).
- **Poses from the model.** Pose values written as model variable names, resolved
  through one echo pass (proposal 9), and a located diff between two versions: the
  regions added and removed, not only the sizes `since` shows.

**Key files** — `skills/public/cad-modeling/scripts/cadkit.py`,
`references/checks.md`, `tests/skills/test_cadkit.py`, `test_cad_modeling.py`,
`.github/skill-review-waivers.v1.json`, `docker/sandbox-cad/smoke.sh`.

**Done when** — each check has an end-to-end test with a model that fails it and one that
passes, `smoke.sh` runs it in the image, and the skill's pages quote only what cadkit
prints.

## 77. CAD parts the tool writes for the model

**Goal** — Hardware features and fit coupons come from cadkit as tested OpenSCAD text the
model pastes into its own file, instead of being derived by the model each time.

**Why it fits** — The models get across-corners sizes and teardrops wrong in ways the
checks catch only after a render. A generator moves the derivation into code that a test
pins against `fdm.md` and `elements.md`. Threads and gears left this item on 2026-12-11:
item 80 installs BOSL2 in the image, whose `threading.scad` and `gears.scad` an OpenSCAD
design includes. The holes and coupons stay here, because their sizes are the fork's own
print allowances, which BOSL2 does not know.

**Depends on** — nothing shipped; the waiver order in §61.

**Scope** — `cadkit.py hardware M3 --kind clearance|tap|insert|nut-trap|counterbore
--axis z|x` (a teardrop when the axis lies along the bed), with one table pinned equal to
`fdm.md`'s; `cadkit.py coupon`, which writes and renders the fit-test coupon `fdm.md`
describes (variants, notches, the part's orientation); a robustness pass that
renders each parameter in the report's parameter table at plus and minus 10% and names the
ones that break a render, a shell count or a check; and an attempt ledger that counts the
same failing check across versions and says when to build the feature another way.

**Done when** — every generated snippet renders, `check` proves a generated nut trap with
its nut, and a test ties each table to its page.

## 78. CAD print and strength by tools that need new programs

**Goal** — The parse pass, per-body grams and supports, a load's direction across the
layers and a real stress field, where today the model runs the parse itself, the slicer
sees the whole plate and strength is a hand calculation.

**Why it fits** — Son et al. (*Self-Improving CAD Generation Agents with FEA as Feedback*,
2026) and CADEngBench judge parts by engineering behaviour. Each of these needs either a
new `subprocess` call in cadkit, so a new waiver, or a new program in the CAD image.

**Depends on** — the waiver order in §61; an image change for the solver.

**Scope** — `render` runs the parse pass itself and refuses to make a version on a parse
error (report proposal 1); `print --slice` per body, and once more with supports for each
body's support grams; `print --load body=x,y,z`, which recovers each body's print rotation
and says when a load runs across the layers; a dimensioned drawing per body in `guide.pdf`;
and an optional `fea` command (gmsh and CalculiX in `docker/sandbox-cad`), always printed
beside `calc`'s hand figure.

**Done when** — each runs in `smoke.sh` inside the image, the image size change is stated,
and `fea` agrees with `calc` within 15% on a cantilever.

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
fixes (C1, C2, B3) also depend on what the provider's endpoint accepts. Items 76 to 78 add
checks; this item removes what stands between a frontier model and using them.

**Depends on** — item 69's bench for the measurement in *Done when*; it is not built yet
(the model signal and the selector come before it). The fixes themselves wait on nothing
unshipped here; E2 waits on OpenSCAD's next stable release, or the owner's pick of a 2026.11
release candidate. The waiver order in FORK.md §61 applies to every cadkit change, and the rule
that a CAD change states its cost per request applies to every prompt change. C6 needs
the owner's decision first: it reopens FORK.md §58's "a page has no business with
uploads". The owner decided E1 on 2026-12-11: CadQuery becomes a design language of its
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
section on what is left. Still open: C6 (with H3) and G1's larger step budget wait for
the owner's decision, and E1 moved to item 80 on 2026-12-11; C1's flag, C2, A2's ChatGPT tag and the Grok halves of B3 and F2
wait for a live check of each endpoint; A1's other model windows wait for a model audit;
and E2, with G4's image limits after it, waits for a stable OpenSCAD release after 2021.01
(or the owner's pick of a 2026.11 release candidate) and a host with Docker that reaches
files.openscad.org; CI builds and smoke-tests the image. A7 moved to item 69, E3 to item
77 (its threads and gears on to item 80), E7's "Think concisely" to item 37 and E4's parse pass to item 78; C4's subagent half is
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

## 80. CAD designs in OpenSCAD with BOSL2, or in CadQuery

**Goal** — Each design is written in one language, picked when it is created: OpenSCAD with
the BOSL2 library, or CadQuery. **New design** asks which, and every card, Library row and
the open design's bar show the language as a label on its own colour, so the list tells the
two apart at a glance.

**Why it fits** — The owner's decision of 2026-12-11, after a research pass that compared
the Designs page with the vendors' chat apps. Neither Claude's app nor ChatGPT ships a CAD
skill; Claude's app installs from PyPI by default, so the model there picks its kernel and
uses ready-made gear, thread and fastener code. Here the skill holds the model to OpenSCAD
2021.01 with no library, so it derives every gear and thread from formulas and has no B-rep
fillet ([docs/cad-parity-fixes.md](docs/cad-parity-fixes.md) E1, E3). The owner allowed
both changes, and they meet only per design. One design's versions come from one working
file that every cadkit command reads. The narrow form of E1, a CadQuery body written as an
STL and brought into `model.scad` with `import()`, splits that file's parameter block, which
`study` and the report's parameter table read, and leaves a stale mesh in any version whose
CadQuery script was not run again before `cycle`. So the language is chosen per design and
fixed for its life. This reverses the CadQuery half of *Deliberately not → build123d as the
language the model writes*.

**Depends on** — nothing unshipped. The waiver order in FORK.md §61 governs every cadkit
change. The per-request cost rule holds: a request that is not a design run pays 0 tokens,
and a design run fits `FIXED_REQUEST_ALLOWANCE_TOKENS` on a 32K window. The skill page caps
in `tests/skills/` rise only with the reason stated. CI's *Sandbox CAD Image* check builds
the image and runs `smoke.sh`, which no offline test replaces.

**Scope** — four pull requests, in this order:

1. **BOSL2 in the CAD image.** `docker/sandbox-cad/Dockerfile` fetches BOSL2 v2.0.791
   (commit `9d2cf8ed906c`, 2026-12-03, BSD-2-Clause, "Requires OpenSCAD 2021.01 or later")
   by commit and sha256 and installs only its `.scad` files and `LICENSE` into OpenSCAD's
   system library folder; a test keeps the pin and the image's notice equal. The skill's
   include rule becomes: BOSL2 from the image and files written in this conversation,
   nothing else. `references/openscad.md` gets a BOSL2 card (`include <BOSL2/std.scad>`, a
   meshing `spur_gear` pair at its centre distance, `threaded_rod` with its nut, a
   `cuboid` with rounded edges), each line run on 2021.01 and its output quoted;
   `elements.md`'s gear and thread sections point to it. `smoke.sh` renders a BOSL2 gear
   pair through `cycle`.
2. **The waiver preapproval** for cadkit's next revision (FORK.md §61): the future hash on
   the existing entries. The CadQuery runner's own call cannot be preapproved, because the
   proposed manifest is checked against its revision's findings: its entry lands with
   step 3, whose skill-review stays red on that one line until the owner merges it.
3. **CadQuery in cadkit and the skill.** `render`, `cycle` and `study` take a `model.py` as
   they take a `model.scad`, under the same contract: module-level `part`, `layout` and
   `BODIES`, every size a module-level name, and one `build(name)` that draws each body where
   it sits in use and lays it flat when `layout == "print"`. cadkit runs the file in a
   child `python3 -I` with a timeout, applies `-D name=value` by replacing that top-level
   assignment as OpenSCAD's `-D` does, writes each body's STL and its exact STEP, and copies
   `model.py` into the version folder; every later command reads the version's working
   file, whichever it is. `export --step` ships a CadQuery design's exact STEP and keeps
   today's mesh STEP and the `-cq.step` branch for OpenSCAD designs. `orient` prints a
   CadQuery rotation for a `.py` design. `SKILL.md` names both languages at step 2 and sends
   each to its page; `references/cadquery.md` becomes the CadQuery loop page with a worked
   two-body example whose quoted output comes from the image, its cap raised from 3,584
   bytes. A permissive CadQuery gear or thread library joins the image only once one is
   shown to run on CadQuery 2.7.0; until then CadQuery designs take them from
   `elements.md`.
4. **The design page.** The store keeps each design's language in a new table,
   `design_languages`, beside `designs` (FORK.md §58: new data goes in new tables only). A
   design without a row is an OpenSCAD design, so every existing design opens as before.
   `create_design` takes `language` (`openscad` or `cadquery`); `list_designs`,
   `get_design` and `library` return it. **New design** asks which language, one line each:
   OpenSCAD with BOSL2 renders fast and makes meshes; CadQuery makes true fillets and an
   editable STEP and renders slower. Each card, Library row and the open design's bar carry
   a label with the language's name on its colour, so the label reads without the colour
   too. The middleware appends the brief of the design's language: the OpenSCAD brief stays
   byte for byte (item 69's `standard`), and the CadQuery brief takes its place with
   `model.py` and the CadQuery page. The Code tab, the banner's written-since check and the
   Files list read `model.py` as they read `model.scad`.

**Key files** — `docker/sandbox-cad/` (`Dockerfile`, `smoke.sh`, notices),
`skills/public/cad-modeling/` (`SKILL.md`, `references/openscad.md`,
`references/cadquery.md`, `references/elements.md`, `scripts/cadkit.py`),
`.github/skill-review-waivers.v1.json`, `examples/deerflow-extension-cad-design/`
(`store.py`, `actions.py`, `notes.py`, `middleware.py`, `ui/page.js`, `ui/outcomes.js`,
`ui/files.js`, `ui/library.js`, `ui/text.js`, `ui/style.js`) and its bundled copy,
`tests/skills/test_cad_*.py`, `backend/tests/test_context_fit_critical.py`,
`frontend/tests/e2e/cad-design.spec.ts`, FORK.md §58 and §61, the CAD design guide, and
`docs/cad-parity-fixes.md` (E1, E3).

**Status (2026-12-11)** — Step 1 merged (#206): BOSL2 v2.0.791 in the image, the include
rule, and the card as its own page, `references/bosl2.md`, rather than in `openscad.md`,
which every design run reads before its first file (FORK.md §58). Step 2 preapproved the
next cadkit hash (#207, merged). Step 3 is #208: cadkit takes a `model.py` and
`cadquery.md` is the CadQuery page; skill review stays red on its one new waiver until
the owner merges it. Step 4 waits for it: New design picks the language
(`design_languages`), the CadQuery brief names it, `SKILL.md` keeps a design in its
language, and cards, Library rows and the design's bar label it in amber or blue.

**Done when** — a design in each language renders a two-body part through `cycle` in the
image (`smoke.sh`); a BOSL2 gear pair passes `check` through a sweep; a CadQuery design's
exact STEP is read back by `export`; an existing design opens as OpenSCAD with its history;
the picker and the coloured labels show on the list, the Library and the open design
(`cad-design.spec.ts`); and both briefs fit every mode on a 32K window while a run that is
not a design run pays 0 tokens (`test_context_fit_critical.py`).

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

**A vector database service.** Item 21 deliberately adds a local embedding *adapter* behind
the existing `RetrievalPort` rather than a new daemon. A personal instance's memory is
thousands of facts, not millions; SQLite already holds the derived index; and the memory
backend registry already offers `mem0`, `honcho`, and `openviking` for anyone who wants a
managed store. Another always-on service to install, monitor, back up, and restore
(`make backup` covers what exists today) is a real cost with no matching benefit at this
scale.

**General desktop / computer-use control.** The most-starred local agents of 2026 got there
by driving the whole machine — browser, terminal, files — and the pull is obvious. The fork
already has the useful half of it: `browser_automation`, the fetch backends, and a sandbox
where code runs under a contract. What it does not have is unconstrained control of the
host session, and that is the one surface where a prompt injection stops being a bad answer
and becomes a keystroke. Item 23 exists because the *current* exposure already justifies a
provenance boundary; widening the blast radius to the desktop before that lands has the
order backwards.

**Grok's realtime Voice Agent API.** Speech-to-speech over a long-lived socket is a
different feature from the push-to-talk Grok voice tier (FORK.md §43): it needs a WebSocket audio path
through nginx, holds the microphone open for the whole session, and sends all of it to
xAI. Item 19's push-to-talk, local-first voice is the one this fork wants; a realtime cloud
agent would make the opposite the default.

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
window, is the computer-use surface this file already declines.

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
