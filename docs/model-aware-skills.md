# Skills chosen by model

The design behind [roadmap item 69](../roadmap.md#69-skills-chosen-by-model). Read this
before dispatching it. The item is the unit of work; this file is the contract its pull
requests share, so the phases do not invent two model signals or two sets of variants.

Nothing here is built yet. The published CAD skills it draws on are collected, unused, in
[docs/skill-library/cad/](skill-library/cad/README.md), with the research report that
judged them (`report.md` there; "rec N" below is its recommendation N).

Figures marked *measured* were taken on 2026-12-01, read-only, with the repository's own
`estimate_tokens` and sizing code. Figures marked *estimate* are to be measured in the
change that ships them. Anything not checked is marked *unverified*.

## The question, and the short answer

The owner's words (2026-12-01): "Is there a way to automate which skills get used depending
on which model is used? … Of the cloud models, I'll primarily use Claude Opus, GPT Astra
and Grok 4.7 for CAD and locally Qwen 27B (until the smaller one is tuned) or GPT OSS 120."

Yes, without a list to keep. The host already knows, for the model a run resolved and
authorized, whether it is a local Ollama model (`use` is `ChatOllama`), how much room its
window leaves before compaction, and whether it has tools and vision. Those facts choose
the text. Hand-written pins only override them. CAD design runs are the first user,
because they are where one skill text visibly does not fit every model:

- On a synced 32K Ollama entry, compaction starts at **10,118** message tokens
  (*measured*: 32,768 − 8,192 output = 24,576 prompt tokens; × 0.9 = 22,118; − the 12,000
  fixed allowance = 10,118, which is smaller than the 0.5 share of 12,288).
- Reading `SKILL.md` and its four references costs **7,039** tokens (*measured*: `SKILL.md`
  2,274, `checks.md` 1,651, `fdm.md` 1,403, `openscad.md` 1,031, `strength.md` 680), 70% of
  that room, before the model has written a line.
- The cloud entries in `config.example.yaml` carried no `context_window`, so they compacted
  at the configured 32,000 tokens, and the models behind them hold 500K–1M tokens. Since
  roadmap item 79 (2026-12-08) the Opus 5.5, Sonnet 5.5, Grok 4.7 and Grok 4.3 entries
  declare their windows and compact at up to 150,000; GPT-6.2 Astra stays at 32,000 until
  its window is sourced.
- After compaction the system message keeps the design brief; durable context keeps only
  the skill's name, path and description. A small model that does not re-read `SKILL.md`
  loses the procedure.

## What varies

There is one skill package, `skills/public/cad-modeling`, read through one path. Only the
design brief that `DesignMode` appends at `MODEL_LOGICAL` varies. Each variant is a static
string in `notes.py`, so the system message stays cacheable. Ordinary chats and subagents
get nothing and pay 0 tokens.

| Variant | Text appended on a design run | Purpose |
| --- | --- | --- |
| `standard` | Today's `DESIGN_BRIEF`, byte for byte | The control arm, the fallback for anything unknown, and what `routing: off` gives every model |
| `compact` | `standard` + `LOOP_CARD` + a short reading line: read `SKILL.md`, then the "not Python" card in `references/openscad.md` and `references/example.md` before the first write; `checks`, `fdm` and `strength` only at their step; re-read `SKILL.md` after a summary | Every local model, whatever its window: the class decides, so teacher and student share it. The brief survives compaction and the skill body does not |
| `extended` | `standard` + `LOOP_CARD` + an eager reading line: `SKILL.md` and every reference before the first render, `cadquery.md` for an editable STEP, real product sizes, and an optional look at `views/shaded.png` when `view_image` is bound | A challenger for cloud models; never a default without a measured win |
| no-tools note | A twin of `NO_CONTAINER`: this model cannot call tools, so ask the user to pick one that can, then stop | Today a tool-less model gets `NO_CONTAINER`, which tells the user to turn on container mode (*unverified* that `supports_tools: false` unbinds `bash`) |

`DETAIL_NOTE` and `NO_CONTAINER` keep their current rules. The loop card never rides a run
that carries the workflows (Ultracode) options; that run gets `standard`, the rule
`DETAIL_NOTE` already follows. The card stays under 600 characters, measured by a test.

An example card, from rec 3, to be rewritten against the trimmed skill:

```text
Loop: parse pass -> cadkit render -> check --poses -> views -> print --slice -> fix -> guide/export.
Exit 0 pass, 1 failed check, 2 could not run. Every WARNING, CLASH, PROBLEM, FAIL or ERROR line is a defect: fix it or justify it. Numbers decide.
OpenSCAD is not Python: draw shapes in modules; no return or +=.
After earlier messages are summarized, re-read /mnt/skills/public/cad-modeling/SKILL.md before the next cadkit call.
```

That card is 429 characters, about 108 tokens (*measured*).

## The model signal: `ModelTraits`

Extensions learn the model through `AgentBuildContext.model_name` today, a bare config
name. The fork's config names differ per provider (`claude-opus-5-6`,
`openrouter-opus-5-6`, `xai-grok-4.7`, `openrouter-grok-4.7`, `gpt-oss:120b`, …), and
subscription and managed models are named at run time, so a name table would need an edit
for every new entry. The extensions guide's answer to "the hooks cannot express it" is a
generic, additive contract field, and the CAD logic stays in the extension.

Add `AgentBuildContext.model: ModelTraits` (extension API 0.2.21 → 0.2.22; 0.2.19 went to `HostPolicySnapshot.max_recursion_limit`, 0.2.20 to `ActionContext.policy` and 0.2.21 to an upstream merge): a frozen
dataclass beside `HostPolicySnapshot`, every field defaulted, so an older host reads as
"unknown".

| Field | From |
| --- | --- |
| `name`, `model_id` | The resolved config entry |
| `local` | `use` is `ChatOllama`; reuse `_is_ollama_model` (now in `subagents/local_residency.py`), moved to `models/` |
| `tools`, `vision` | `supports_tools` (default true), `supports_vision` |
| `thinking` | The reasoning contract |
| `small_window`, `context_window` | `resolve_context_budget`, the rule of the FORK.md §47 switch |
| `compaction_tokens` | The token trigger after the window clamp: the message room |
| `size_bytes` | Local models only; used to make a verdict stale |

Where it is built:

- `backend/packages/extension-api/deerflow_extension_api/contracts.py` (the dataclass),
  `placement.py` (the field), `__init__.py` (`API_VERSION`, the export).
- `backend/packages/harness/deerflow/extensions/policy.py`: a new
  `project_model_traits(model_config, app_config)`.
- The lead's middleware composer in `agents/lead_agent/agent.py`, which already resolves
  `model_config` and builds `AgentBuildContext`; it receives the model left after the
  authorization fallback.
- The subagent build in `agents/middlewares/tool_error_handling_middleware.py`, with the
  subagent model's own traits. CAD does not use them; the hook stays generic.

`ModelTraits` holds narrow, derived fields and never `AppConfig`, for the reason
`HostPolicySnapshot` is narrow: exposing `AppConfig` would pin every extension to the
harness release cadence. Item 37's `prompt_profile` joins it later as one more field, so
both features read one model signal.

## The selector

A new `examples/deerflow-extension-cad-design/deerflow_extension_cad_design/variants.py`
holds a pure `choose(traits, config, verdicts, workflows) -> (variant, reason)`. The rules,
in order:

1. `variants.routing: off` gives `standard`.
2. `traits.tools is False` gives the no-tools note.
3. Workflows options on the run give `standard` ("no room beside the Ultracode brief").
4. A config pin, matched on the exact config name first, then on the family key.
5. A measured verdict from the bench, keyed by class and family. With `local_class:
   shared` (the default) one verdict covers the whole local class, so the teacher and the
   student keep identical text.
6. The class default: local gives `compact`; cloud and unknown give `standard`.
7. The feasibility clamp, applied to pins too: the variant's reading path plus 2,000
   tokens must fit under `traits.compaction_tokens`, or the choice steps down
   (`extended` → `standard` → `compact`). An unknown room counts as 10,118 for a local
   model and 32,000 for a cloud one.

**When.** At the first model call of a design run, cached per design and run the way the
narration decision is today (`middleware.py`). It holds for the whole run. A non-design run
never touches the store or the selector.

**The family key** pools evidence and matches pins; it never decides the class. Lower-case
the model id, drop everything up to the last `/` and a leading `~`, fold `:`, `.`, `_` and
spaces into `-`, and compare whole keys, never prefixes, as
`config/managed_model_providers.py` asks ("Do not broaden these to substrings").

| Ids | Key | Never equal to |
| --- | --- | --- |
| `anthropic/claude-opus-5.6`, `claude-opus-5-6` | `claude-opus-5-6` | |
| `anthropic/claude-opus-5.5`, `claude-opus-5-5` | `claude-opus-5-5` | |
| `gpt-6.2-astra`, `openai/gpt-6.2-astra` | `gpt-6-2-astra` | `gpt-6-2-astra-pro` |
| `grok-4.7`, `x-ai/grok-4.7` | `grok-4-7` | `grok-4-20`, `grok-4-7-fast` |
| `gpt-oss:120b`, `gpt-oss-120b` | `gpt-oss-120b` | `gpt-oss-20b` |
| `qwen3.8:27b` | `qwen3-8-27b` | `qwen3-8-mtp2-27b`, `qwen3-6-27b`, `qwen3-8-27b-uncensored-q5-k-s` |
| `qwen3.6:27b` | `qwen3-6-27b` | `qwen3-6-35b-a3b` |
| `qwen3.5:4b` | `qwen3-5-4b` | `qwen3-5-9b`, `fr-qwen3-5-4b-flowlang-q1`, `fr-qwen3-5-4b-flowlang-q2` |

**Wiring.** `Contributor` reads `getattr(context, "model", None)`, the graceful pattern it
already uses for `sandbox_container`, and hands it to `DesignMode`. `notes.py` gains
`BRIEFS`, `LOOP_CARD` and `NO_TOOLS`. `__init__.py` gains
`DEFAULTS["variants"] = {"routing": "auto", "pins": {}, "local_class": "shared"}`,
validated by `resolve_config`: allowed values only, unknown nested keys refused. Before that
check, `resolve_config` reads `routing: False` as `"off"`, the precedent of
`config/memory_config.py` (`_yaml_off_is_the_off_mode`), and still refuses `True`.
`config.yaml` is read through PyYAML (`safe_load_guarded`), which follows YAML 1.1 and turns
an unquoted `off` into the boolean `False`. A plain string check would therefore fail
`install()` on the documented kill switch, and the loader would roll back the whole CAD
design extension, or stop the Gateway when the plugin is required.

## Overrides and the record

- **Config pins.** `variants.pins` in the cad-design block under `plugins:` in
  `config.yaml`, which is operator-controlled and not API-writable. `config.example.yaml`
  gets a commented example only; with no live key, no `config_version` bump or migration
  is needed, and a rollback to an older snapshot cannot meet an unknown key.
- **Page pins** (with the bench): an owner-only "Auto / pin to …" select in the Library,
  stored in the extension's SQLite. A config pin beats a page pin.
- **Kill switch.** `routing: off` restores today's behaviour for every model. Unquoted, it
  reaches `resolve_config` as `False`, which reads as `"off"` (see *Wiring*).
- **Record.** Each run stores `variant`, `variant_reason`, the window class and the family
  key: a new column in `trace_runs`, `run.*` in the `cad-design.trace/1` export, and a small
  per-run table for runs that are not logged. The Library shows them beside "Answered by"
  and filters on them. The export keeps stripping only the exact `DETAIL_NOTE`, so the loop
  card stays in the training text (report §5).

**If a reviewer refuses the contract field**, the same `variants.py` runs on an exact-name
table of config names in the extension's defaults. It needs no core change and is less
automatic: every new local tag, the tuned student included, needs a table edit, and a miss
falls silently to `standard`.

## The owner's five models

| Model (config names) | Traits that decide | Variant at start | Notes |
| --- | --- | --- | --- |
| **Claude Opus 5.5**: `claude-opus-5-5` (ChatAnthropic), `openrouter-opus-5-5`; key `claude-opus-5-5` | Cloud, tools, vision, thinking always on; a declared 1M `context_window` on both entries (since roadmap item 79), so compaction at 150,000 | `standard`; `extended` is the challenger | 1M-token window (OpenRouter catalog). A `SKILL.md` read costs about $0.009 at $4/M |
| **GPT-6.2 Astra**: `openai-gpt-6.2-astra`, `openrouter-gpt-6.2-astra`; key `gpt-6-2-astra` | Cloud, tools, vision (a `subscription-chatgpt-<slug>` copy has vision off); no sourced window yet, so compaction at 32,000 until a model-audit pass declares one | `standard`; `extended` challenger, benched last (most expensive) | "GPT Astra" is assumed to be GPT-6.2 Astra, the only Astra in the example config (*unverified*) |
| **Grok 4.7**: `xai-grok-4.7`, `openrouter-grok-4.7`; key `grok-4-7` | Cloud, tools, vision; a declared 500K `context_window` on both entries (since roadmap item 79), so compaction at 150,000 | `standard`; `extended` challenger, benched first (cheapest, $2/$6) | Grok 4.20 and Grok 4.7 Fast are other families |
| **Qwen 27B**: the synced `qwen3.8:27b` (17 GB), confirmed by the owner (2026-12-03); his `ollama list` also holds `qwen3.8-mtp2:27b`, `qwen3.6:27b` and `orcarouter/Qwen3.8-27B-Uncensored:q5_K_S`, which are not it; key `qwen3-8-27b` | Local; synced 32K gives room 10,118 and a small window; the VRAM-sized window is *unverified* (it depends on the attention geometry: `qwen3.6:27b`, also 17 GB, gets 102,400 with an f16 cache or 192,512 with q8_0 on a 24 GB card) | `compact` | Its Ollama vision flag is *unverified*. If it reports vision, `view_image` is bound and its tool set differs from the teacher's |
| **gpt-oss-120b**: the synced `gpt-oss:120b`; a hand entry `gpt-oss-120b` must keep `use: ChatOllama` or be pinned | Local, text only, thinking; synced 32K gives room 10,118; sized to 24 GB, 86,016 (f16) or 131,072 (q8_0) | `compact` (the teacher) | Same text as the student through `local_class: shared`. Its level is set by hand as `reasoning: high` (*unverified owner config*) |
| **The student**: base `qwen3.5:4b` (owner-confirmed 2026-12-03; the report's figures are 9B figures); key `qwen3-5-4b`; later its tune, trained from `Qwen/Qwen3.5-4B` with LLaMA-Factory template `qwen3_5` | Local, tools, thinking, vision (*re-check with `ollama show`*); synced 32K gives room 10,118 and a small window only with GPU sizing off or `--num-ctx-cap 32768` | `compact`, automatically | Its name must not start with `fr-`, or item 65 hides it from every picker; the installed `fr-qwen3.5-4b-flowlang-*` tunes are coding specialists, not the CAD student. If it reports vision, `view_image` is bound and its tool set differs from the text-only teacher's |
| Anything else, or an older host | Unknown traits | `standard` | Byte-identical to today |

## What the report and the collected texts feed

| Report recommendation | Goes to | Where |
| --- | --- | --- |
| 1 parse pass, 5 sizes against requirements, 6 countable fix rules, 8 trimmed core with "Start here" and absolute paths, 9 asserts and echoed pose values | Every variant (the shared pass) | `SKILL.md`, `references/checks.md`, `references/openscad.md` |
| 2 the "OpenSCAD is not Python" card | Shared page; required before the first write in `compact` | `references/openscad.md` |
| 7 a worked example | Shared page; required in `compact`, eager in `extended` | New `references/example.md`, rendered in `docker/sandbox-cad/smoke.sh` |
| 11 a CadQuery page | Shared page, written fresh against CadQuery 2.7.0; eager in `extended` | New `references/cadquery.md`, 3.5 KB at most |
| 13 parameter table, honest hand-off, `fdm.md` and `strength.md` additions | Shared | `SKILL.md` Steps 7–8, `fdm.md`, `strength.md` |
| 13 real product sizes | Eager in `extended`; in `compact` only when the user names a product (0.5–2K tokens is 5–20% of the room) | The reading line |
| 3 loop card | `compact` and `extended`; never `standard` or Ultracode | `notes.py` `LOOP_CARD` |
| 12 numeric eye check for models without vision | Phase 5, measured separately; cadkit `views --text` preferred to a second script | cadkit proposal |
| 13 design-state line per turn; a design-run tool subset | Phase 5, measured separately | `notes.py`, beside `VIEWING_SUFFIX` |
| 4 a bigger window | No variant; a note on window class in `docs/guide/cad-design.md` | Docs |
| 10 loop bench | No variant; it is the evaluation below | Extension and `scripts/` |
| cadkit proposals | No variant; a separate reviewed change, because cadkit's hash is pinned | — |

Which collected source informs which part is in the *Feeds* column of the
[collection's index](skill-library/cad/README.md). Wording that stays close to Prompt to
Bench (CC BY 4.0) or openscad-mcp (MIT) carries a credit line in the skill.

## Evaluation

All grading uses cadkit's numbers. There is no LLM judge.

- **E0, record** (with the selector). Every design run stores its variant, reason, window
  class and family key.
- **E1, organic outcomes** (with the bench). 0 inference: graded lazily when the Library
  opens, from `trace_runs` and `trace_calls` (stop-reason caps, truncation, length
  cut-offs, unparsable tool calls, calls and tokens), from the version folders'
  `report.json`, `check.json` and `print.json` read through `AgentRuns.read_artifact`, and
  from compactions and whether `SKILL.md` was re-read after one. Runs answered by a fallback
  model are excluded. Shown per class or family and variant, with a "needs a bench round"
  flag. **It never changes routing**: unpaired runs are confounded by how hard each prompt
  was.
- **E2, loop bench** (owner-started only).
  - Tasks, each with an `expect.json`: bodies, bounds within ±0.5 mm, closed solids, check
    exit 0, a maximum of print problems and a call budget of 15–25 calls, under
    LoopDetection's warning. Tier 1: 6–8 single-body tasks of our own (Prompt to Bench's
    held-out set is no longer blind). Tier 2: 4 multi-body tasks (a lid fit, a hinge, a
    clip, a knob on a shaft) with poses and print checks.
  - Runner: an `ExtensionService` queue in SQLite, one run at a time, grouped by model so
    the 60.8 GiB model is not reloaded; it survives a Gateway restart and can be cancelled.
    Probes are ordinary design runs on hidden designs, started with a model and a forced
    variant held in the store, never taken from client options (*unverified* that
    `AgentRuns.start` from the extension can set the model and the run options exactly as
    the page does; the bench's end-to-end test must prove it). Reasoning or Pro mode, with
    effort fixed.
  - Gating: a model that passes fewer than 2 Tier-1 tasks under every variant is marked
    "not CAD-capable" and is not probed further.
  - Scoring, paired by task and ordered: hard failure, then expectations met, then checks
    passed, then cost. The incumbent wins ties.
  - Verdicts are written automatically and routing follows them. `extended` replaces
    `standard` only on **superiority**: a one-sided sign test with p ≤ 0.1 over the
    non-tied pairs (7 of 8 gives p = 0.035; 6 of 8 gives 0.145, not enough) and no more hard
    failures than the incumbent. `compact` stays for the local class on
    **non-inferiority**: no more hard failures and at least half of the non-tied pairs; it
    exists for window fit and teacher–student parity, so it only has to be no worse. A round
    stops early once the threshold is out of reach.
  - Staleness: a verdict is keyed to a hash of the variant text (brief plus skill files) and
    to the model's `size_bytes` or `model_id`. When either changes, the verdict still
    applies and is flagged for a new round. A demoted variant returns only through a new
    round.
  - Leaks: probe designs are hidden from the Designs list and left out of exports by
    default, and a token-Jaccard check runs against training prompts.
  - Order: `compact` against `standard` on gpt-oss-120b and Qwen 27B; then `extended`
    against `standard` on Grok 4.7, then Opus, then Astra.
- **E3, outside probe.** Prompt to Bench's `run_bench.py`, run from its own clone outside
  the repository, before and after each fine-tune: thinking on for gpt-oss, a raised
  `num_predict` and an explicit `num_ctx`.

**The acceptance check, named as such**: the E2 rounds above on the owner's RTX 3090 rig,
with dated results in FORK.md §58 "Known gaps".

## Token and window budgets

The rule (roadmap, the CAD rule): 0 tokens on requests that are not design runs, and a
design run fits `FIXED_REQUEST_ALLOWANCE_TOKENS` (12,000) on a 32K window. Each pull request
re-measures and dates its figures.

Fixed tokens of a design run in container mode with `bash`, the brief and the note. The
first column is FORK.md §58's measurement; the second is an *estimate* of +110 to +310
(card 108–250, reading line 30–60):

| Mode | Today | `compact` or `extended` |
| --- | --- | --- |
| Flash, Reasoning | 7,830 | about 7,940–8,140 |
| Pro | 8,165 | about 8,275–8,475 |
| Ultra | 10,555 | about 10,665–10,865 (at least 1,135 to spare) |
| Plus, Double Plus Ultracode | 12,028 / 12,153 (already over) | unchanged: `standard`, no card, so the gap does not widen |

`standard` adds 0, and `ModelTraits` is build-time data that costs no prompt token. A
growing card is the likeliest way to break Ultra's margin, hence the 600-character cap.

Reading path before the first render, on demand:

| Path | Tokens | Share of 10,118 (synced 32K) | Share of 32,000 (cloud trigger) |
| --- | --- | --- | --- |
| Today, `standard` (every page) | 7,039 *measured*; about 7.8K with `cadkit.py --help` | 70–78% | 22–24% |
| `compact`: trimmed `SKILL.md` 1.2–1.6K, `openscad.md` with the card about 1.5K, `example.md` 0.6–0.9K | about 3.3–4.0K *estimate* | 33–40% | — |
| `extended`: every page plus `example.md` and `cadquery.md` | about 8.5–9.5K *estimate* | clamped away | 27–30% |

A cloud read of `SKILL.md` at list input prices: Grok about $0.005, Opus about $0.009,
Astra about $0.018.

**Window class.** Sized by the repository's own code for a 24 GB card (the owner's KV cache
type is *unverified*): gpt-oss:120b gets 86,016 (f16) or 131,072 (q8_0), qwen3.6:27b
102,400 or 192,512; qwen3.8:27b is the same size on disk (17 GB), and its window is *unverified*
until `ollama show` gives its geometry (with qwen3.6's, it stays above the small class up to
about 17.9 GiB on disk with an f16 cache). Any window whose prompt space exceeds 65,536 switches the host prompt to
its full form, with `<available_skills>` and full tool schemas; a 32K student gets
`<skill_index>` and deferred tools. Same variant, different system text. At exactly
`--num-ctx-cap 73728` the prompt space is 65,536, still the small form, while compaction
moves to half of it, 32,768. Teacher traces are recorded in the student's window class;
which window that is stays an open decision below.

**Bench cost.** Qwen 27B (17 GB on disk for `qwen3.8:27b` and `qwen3.6:27b`) fits in VRAM; gpt-oss:120b (60.8 GiB) offloads to RAM,
plausibly tens of minutes per Tier-2 run (*unverified*). Tier-1 gating and early stop bound
a round. Cloud loop runs, estimated at about 35 calls of about 25K tokens: Grok about
$1–2, Opus about $1.5–4, Astra about $3–8 per run (*unverified*). Probes are ordinary runs,
so the owner's spend caps apply.

## Phases

Each phase is its own pull request, in this order.

### Phase 0: collected, planned (done 2026-12-01)

Roadmap item 69, this file, and the collection in `docs/skill-library/cad/` (vendored
texts with their licences and notices, link-only rows, the report, `MANIFEST.json`). Docs
only; nothing loads it.

### Phase 1: the shared skill pass (0 fixed tokens)

Recs 1, 2, 5, 6, 8, 9 and the text items of 13 in `SKILL.md` and its references; a new
`references/example.md` (rec 7) and `references/cadquery.md` (rec 11); credit lines for
Prompt to Bench and openscad-mcp. It lands before any teacher trace is recorded.

Tests: `tests/skills/test_cad_modeling.py` (the pinned file list; caps of 10 KiB for
`SKILL.md`, 7 KiB for `fdm.md`, 3.5 KB for `cadquery.md`; every reference linked; absolute
paths; the openscad fence count); `docker/sandbox-cad/smoke.sh` renders `example.md` with
its `poses.json` and runs the `cadquery.md` template through `compare` to PASS; Skill
Review CI and `test_skillscan_native`; `test_context_fit_critical.py` passes unchanged,
which is the proof of 0 fixed tokens.

### Phase 2: the model signal (0 tokens)

`ModelTraits` as above. Tests: `ModelTraits` defaults to unknown; an `AgentBuildContext`
built without `model` still constructs; `API_VERSION` is 0.2.22; `project_model_traits` on
fixtures for the six cloud entries, a synced `gpt-oss:120b` at 32,768 (local, no vision,
small, compaction 10,118), `qwen3.8:27b` at a fixture window of 102,400 (not small, compaction at half its prompt space, 47,104 with an 8,192-token reply reserve; its real sized window is *unverified*), a
`subscription-chatgpt-*` copy (no vision), `supports_tools: false`, and a hand entry
`gpt-oss-120b` with `ChatOllama`; the lead receives the traits of the model left after the
authorization fallback, and the subagent build its own model's; `test_harness_boundary.py`
passes, and no `AppConfig` is reachable from `ModelTraits`.

### Phase 3: variants, selector, record

`variants.py`, `BRIEFS`, `LOOP_CARD`, `NO_TOOLS`, `DEFAULTS["variants"]` with validation,
the `Contributor` and `DesignMode` wiring, the record fields and the Library filter (`ui/`,
then `node build.mjs` and the committed `static/dist`), the snapshot copy under
`backend/extensions/sources/deerflow-extension-cad-design`. Docs: `docs/guide/cad-design.md`
(variants, pins, the window-class note), FORK.md §58 (feature, token figures, a checklist
row), the extension's README and a commented `variants` example in `config.example.yaml`.

Tests:

- `resolve_config` rejects a bad `routing` (`True` among them), unknown variant names and
  unknown nested keys, reads `False` as `"off"`, and still accepts and ignores
  `max_source_bytes`.
- The kill switch as an owner types it: `plugins: [{name: cad-design, config: {variants:
  {routing: off}}}]`, unquoted, loaded through `safe_load_guarded` and handed to
  `install()`, installs the extension, and its design runs get `standard`. A test that
  passes the Python string `"off"` cannot catch the YAML boolean.
- `choose()`, table-driven: the five models at their default and VRAM-sized windows;
  `routing: off`, no tools, workflows options; the precedence config pin > page pin >
  verdict > default; the clamp of a pinned `extended` on a 32K local model; unknown traits
  give `standard`; `local_class: shared`.
- The family key: every equality and inequality in the table above.
- `test_middleware.py`, always through the host's isolation wrapper: `standard` is
  byte-identical to today's `DESIGN_BRIEF`; the system text is identical on every call of a
  run; non-design runs read nothing from the store.
- `test_context_fit_critical.py`, parametrized over the variants: every mode fits except the
  two Ultracode modes, which send exactly `standard` and no card.
- Drift: every cadkit subcommand named in `LOOP_CARD` appears in `cadkit.py --help`; the
  card stays under 600 characters.
- Export: `test_traces.py` and `library.test.mjs` check that the card is kept, `DETAIL_NOTE`
  is stripped and the `run.variant*` fields are present.
- End to end: `test_cad_design_end_to_end.py`, where a run built for `gpt-oss:120b` reaches
  the model with `compact` through the real `assemble_lead_agent` path.
- Snapshot: `test_bundled_cad_design_extension.py` and `make test-bundled-extensions`.

### Phase 4: evaluation

E1 and E2: `scoring.py`, `probes.py`, `probes/*.json`, the store tables, the actions
`run_probes`, `probe_status`, `cancel_probes` and `set_variant_pin`, and the Library
Variants panel. Tests: the grader on fixture version folders and trace rows, a
fallback-answered run excluded; the sign test (7 of 8 confirms, 6 of 8 does not, early stop
works); non-inferiority for `compact`; a changed variant hash makes a verdict stale and a
demoted variant needs a new round; the queue runs one at a time, survives a restart and
cancels; probe designs are hidden and left out of exports; the forced variant comes only
from the store; `cad-design.spec.ts` shows the panel's evidence and an owner pin used by
the next run; then the acceptance check, live.

### Phase 5: optional, each measured on its own

1. Tool parity: `compact` removes `view_image` on design runs (`MODEL_LOGICAL` may remove
   tools).
2. The rec 12 numeric eye check, preferably as cadkit `views --text`, since a second script
   breaks the pinned "one script" test.
3. The rec 13 design-state line.
4. A design-run tool subset, which might bring the Ultracode design runs under 12,000.

### Phase 6: only when a second skill needs per-model text

Item 37's `prompt_profile` becomes a `ModelTraits` field, and a generic core mechanism of
`SKILL.<profile>.md` siblings follows, driven by the same traits: chosen-file locations;
activation, durable context and the registry accept the variant paths; the frontmatter must
be identical. The core already pins the plain name in several places (activation accepts
only `SKILL.md`, the skill-file check reads the basename, the projection copies whole
packages), which is why this waits for a real second user.

## Risks

1. **Teacher and student in different window classes.** VRAM sizing puts both local models
   above 65,536 prompt tokens, which changes the host prompt beyond the brief. Record
   teacher traces in the student's class, record the class per run, and document it in
   `cad-design.md`.
2. **Small benches.** No collected skill has a result inside a multi-body loop, and 4–12
   pairs detect only large differences (openscad-mcp warns that 15 tasks detect about
   40-point gaps). The incumbent wins ties, `extended` needs superiority, and an `extended`
   verdict needs a second round with a fresh seed before anyone trusts it.
3. **`compact` ships as the local default before the bench measures it**, if the owner
   accepts that (open decision 4). Traces recorded under it carry their variant, so a later
   demotion can be filtered in the Library.
4. **Local detection is `ChatOllama` only.** Ollama reached through an OpenAI-compatible
   entry reads as cloud; a pin fixes it, and the Library shows the reason.
5. **Fallback chains run inside the chat model**, so a fallback model receives the primary's
   brief. Chains are off by default; document it and leave such runs out of scoring.
6. **Contract widening.** Keep `ModelTraits` derived and defaulted, never `AppConfig`, so the
   change stays additive.
7. **Loop-card drift** from `SKILL.md` and `cadkit.py`: the `--help` drift test and the
   600-character cap.
8. **The bench competes with the owner's daily-PC GPU** over the tailnet: owner-started, one
   run at a time, cancellable, grouped by model.
9. **An extension-started run may not reproduce a page run's context** (model, options,
   container). Phase 4's end-to-end test proves the probe's request equals a page run's.
10. **Licences.** CC BY 4.0 text needs credit wherever adapted wording stays close. The LGPL,
    PolyForm Noncommercial, README-only-MIT and unlicensed sources stay link only.
    cadquery-llm-skill's facts are each re-checked against CadQuery 2.7.0.
11. **A rollback to an older snapshot** while `variants` is set would meet
    `resolve_config`'s unknown-key refusal: defaults live in code, and the example stays
    commented.
12. **Pinned tests move**: the file list, caps, fence count and Ultra headroom, each updated
    in the same pull request that moves it.
13. **Model identities are partly confirmed**: the owner's `ollama list` (2026-12-03) holds
    `gpt-oss:120b` (65 GB) and four Qwen 27B tags (`qwen3.8:27b`, `qwen3.8-mtp2:27b`,
    `qwen3.6:27b`, `orcarouter/Qwen3.8-27B-Uncensored:q5_K_S`); the owner confirmed `qwen3.8:27b` and the student base `qwen3.5:4b` (2026-12-03). The gpt-oss
    naming and reasoning level, vision, the KV cache type and the subscription slugs are not. The selector adapts to
    whatever the sync wrote, but the tables above are re-checked against `ollama list` and
    `ollama show` before Phase 3.
14. **Student naming.** An `fr-` prefix would hide the tuned model from every picker
    (item 65).

## Open decisions for the owner

1. **The exact local models.** Settled 2026-12-03: "Qwen 27B" is `qwen3.8:27b` and the student
   base is `qwen3.5:4b`. Still open, on the daily PC with `ollama show`: does `qwen3.8-mtp2:27b`
   decode faster on the owner's GPU (item 20)? Is gpt-oss the synced `gpt-oss:120b` or a hand entry? Their vision and
   tools capabilities, the KV cache type, and whether `reasoning: high` is set for gpt-oss.
2. **Is "GPT Astra" GPT-6.2 Astra?** Are subscription copies of Astra or Grok used?
3. **One roadmap item or several.** Item 69 holds every phase; Phase 1 and Phase 4 could be
   items of their own.
4. **Ship `compact` as the local default with Phase 3** (recommended: teacher traces need a
   frozen brief early, and the bench can demote it), or hold `standard` until the bench
   passes.
5. **The teacher's recording window.** 32,768 for strict parity with a 32K student
   (recommended for recorded runs), or `--num-ctx-cap 73728` for the same small-window
   system text with more room, at the cost of a different compaction point.
6. **Tool parity**: remove `view_image` from `compact` design runs?
7. **Collection scope.** Vendor andreahaku on its README-only MIT statement? Keep
   cadquery-llm-skill as reference? Keep all 16 text-to-cad pages, or only the three that
   feed the plan?
8. **Cloud bench budget and order** (Grok, then Opus, then Astra), and a spend cap per round.
9. **Page pins** with the bench, or config pins only.
10. **Item 37**: say now that its `prompt_profile` becomes a `ModelTraits` field?

## What not to do

- **No core skill gate, and no hiding of skills per model in ordinary chats, now.**
  `available_skills` is computed before the model is resolved in `assemble_lead_agent`. A
  gate belongs with item 37 once a second skill needs it.
- **No separate public skill per model or family**, such as `cad-modeling-local`: a second
  index name rides every small-window request, where the tightest mode has about 190 tokens
  to spare (*measured* 2026-12-01: 188 under the 12,000 allowance, Double Plus Ultracode
  with `shared_workspace: read`, `test_context_fit_critical.py`'s own helpers on the stock
  config). It also splits cadkit's documentation and drifts. The roadmap declines it.
- **Item 69 adds no field to model entries**, such as a `skill_profile:`; the selector reads
  only traits the host already derives. The Ollama sync rewrites a synced entry's block, and
  the wizard and the API-key sync would have to emit the field. `ModelConfig` has
  `extra="allow"`, so an undeclared key is forwarded to the provider, and a new field would
  have to be declared and kept out of the provider kwargs (`models/factory.py`,
  `_MODEL_METADATA_FIELDS`). Item 37's own `prompt_profile:` on the model entry stays item
  37's design; whether item 37 says now that its resolved profile becomes a `ModelTraits`
  field is open decision 10.
- **No substring, prefix or display-name matching**, and no routing on the answering model's
  `response_metadata`. Only the resolved, authorized configured model's traits decide.
- **No per-message `skill_references` injection**: it re-sends whole skill bodies on every
  activated turn.
- **No routing change from unpaired organic runs**; they are advisory only.
- **No per-design stickiness, and no change of variant per call or per turn.** The decision
  is per run; a model or verdict change costs one prefix-cache miss at the next run.
- **No LLM judge, and no probe started by a sync, a schedule or a scheduled task.**
- **No per-family cloud variants** (Claude, GPT, Grok) without a measured family-specific
  failure.
- **No collected third-party skill loaded live.** Nothing from the collection goes under
  `skills/public` or `skills/custom`; no MCP server, FreeCAD runtime, `cad` CLI or agentcad.
  The roadmap declines it.
- **No raise of the default `num_ctx` clamp.** Only the existing per-rig `--num-ctx-cap` and
  VRAM sizing are documented.
- **No language switch** to CadQuery or build123d, **no mandatory visual gate or six-image
  pass**, and **no SynapsCAD temperature of 0.1**.
- **No Settings column or `/api/models` profile field** in this work; the Library shows the
  variant and its reason.
- **No training in this fork.** FrontalRobotomy owns tuning; this work makes sure the traces
  carry the text the student will see.
