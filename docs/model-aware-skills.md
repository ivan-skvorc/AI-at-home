# Skills chosen by model

The design behind [roadmap item 69](../roadmap.md#69-cad-instructions-by-model-measure-them). What was
built is described in FORK.md §66; the item holds what is left, which is measuring it.

Built so far: the shared skill pass (Phase 1, FORK.md §61), the model signal (Phase 2) and
the variants, the family notes, the selector and the record (Phase 3, 2026-12-31). The bench
is built too (Phase 4, 2026-12-31) and has no result yet. *How it was built* below says where Phase 3 left this plan. The published CAD skills it
draws on are collected, unused, in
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

- On a synced 32K Ollama entry, compaction starts at a count of **10,118** tokens
  (*measured*: 32,768 − 8,192 output = 24,576 prompt tokens; × 0.9 = 22,118; − the 12,000
  fixed allowance = 10,118, which is smaller than the 0.5 share of 12,288). The count is of
  the whole request, so the messages have only about 5,060 tokens (see *The room for
  messages*).
- Reading `SKILL.md` and its four references costs **7,039** tokens (*measured*: `SKILL.md`
  2,274, `checks.md` 1,651, `fdm.md` 1,403, `openscad.md` 1,031, `strength.md` 680), 70% of
  that count and more than the messages have, before the model has written a line.
- The cloud entries in `config.example.yaml` carried no `context_window`, so they compacted
  at the configured 32,000 tokens, and the models behind them hold 500K–1M tokens. Since
  roadmap item 79 (2026-12-08) the Opus 5.5, Sonnet 5.5, Grok 4.7 and Grok 4.3 entries
  declare their windows and compact at up to 150,000; GPT-6.2 Astra stays at 32,000 until
  its window is sourced.
- After compaction the system message keeps the design brief; durable context keeps only
  the skill's name, path and description. A small model that does not re-read `SKILL.md`
  loses the procedure.

**The owner's decision of 2026-12-31**, which wins over this document wherever they differ:
the text is tuned **per family, not per model** ("Try to keep the 'tuning' per family, as in,
for all qwens or all qwens 3.8 instead of really per model"). The families are `claude-opus`,
`grok`, `gpt-sol`, `gpt-astra`, `kimi` and `deepseek` in the cloud, and `qwen`,
`muse-glimmer`, `nemotron`, `gemma` and `gpt-oss` on Ollama. A family covers its versions and
its re-tuned copies.

## How it was built

Phase 3 is smaller than the plan it started from:

- **Class picks the variant, family picks a note.** `standard` is the brief, `compact` the
  brief with a reading line and the loop card. Either may carry one note of at most 320
  characters for the model's family. The evidence for each note, and for the families that
  have none on purpose, is in [model-family-notes.md](model-family-notes.md).
- **No `extended` variant.** It was a challenger for hosted models: the card and an order to
  read every page first. Dropped on 2027-01-01, because hosted models already read the pages
  the brief names and the bench has no arm for it.
- **No feasibility clamp.** On a synced 32K entry the messages have about 5,060 tokens (*The
  room for messages*), and no reading path fits that with 2,000 to spare. `compact` has the
  shortest path there is, so a clamp would have nowhere to step down to. The reading line asks
  for the other pages only at their step, and for the part that is needed.
- **No measured verdicts in the selector.** A verdict that changes routing by itself, with its
  staleness rules, is more machinery than one owner needs: he reads the comparison and writes a
  pin. The `choose()` signature has no place for one.
- **No `local_class` switch.** Teacher and student are both local, so both get `compact`,
  whatever their windows. Their families differ, so the export takes the family's note out of
  the training text; the card stays.
- **A design can be set to a variant** (`set_variant`, a table of its own), for comparing two
  texts on one task. It beats a pin, never `routing: off`.

The sections below are the plan with these changes worked in.

## What varies

There is one skill package, `skills/public/cad-modeling`, read through one path. Only the
design brief that `DesignMode` appends at `MODEL_LOGICAL` varies. Each variant is a static
string in `notes.py`, so the system message stays cacheable. Ordinary chats and subagents
get nothing and pay 0 tokens.

| Variant | Text appended on a design run | Purpose |
| --- | --- | --- |
| `standard` | Today's `DESIGN_BRIEF`, byte for byte | The control arm, the fallback for anything unknown, and what `routing: off` gives every model |
| `compact` | `standard` + a reading line per language (after `SKILL.md`, `openscad.md` and `example.md`, or `cadquery.md`, or `solidcraft.md`, before the first write; any other page at its step) + `LOOP_CARD` | Every local model, whatever its window: the class decides, so teacher and student share it. The brief survives compaction and the skill body does not |
| A family's note | At most 320 characters after either variant (`FAMILY_NOTES`): what that family tends to get wrong in a long tool loop | Any model of a family that has one |
| no-tools note | A twin of `NO_CONTAINER`: this model cannot call tools, so ask the user to pick one that can, then stop | The host binds the tools whatever `supports_tools` says, so such a model got the plain brief and could only describe a part. It helps where the provider accepts the tool list; Ollama answers "does not support tools" before the model reads anything (*unverified* live). A server without per-thread containers still gets `NO_CONTAINER` first |

Every design run, whatever its variant and with `routing: off` too, is also not offered the
five local media tools (`MEDIA_TOOLS` in `constants.py`, since 2027-01-01; Phase 5 below).

`DETAIL_NOTE` and `NO_CONTAINER` keep their rules. A run that is told to stop gets no card and
no note. Neither rides a run that carries the workflows (Ultracode) options; that run gets
`standard`, the rule `DETAIL_NOTE` already follows. The card stays under 600 characters and
names only cadkit subcommands, both tested. It is 579 characters, about 145 tokens
(*measured* 2026-12-31), and says: `cycle` runs every check, what its three exit codes mean and that no `spec.json` means no
requirement was checked;
each defect line is a defect until the model can name why not; the geometry is fixed, never the
check; `ATTEMPT 3` stops the loop; `robust`, `guide` and `export` before files go out; read
`SKILL.md` again after a summary.

## The model signal: `ModelTraits`

Extensions learn the model through `AgentBuildContext.model_name` today, a bare config
name. The fork's config names differ per provider (`claude-opus-5-6`,
`openrouter-opus-5-6`, `xai-grok-4.7`, `openrouter-grok-4.7`, `gpt-oss:120b`, …), and
subscription and managed models are named at run time, so a name table would need an edit
for every new entry. The extensions guide's answer to "the hooks cannot express it" is a
generic, additive contract field, and the CAD logic stays in the extension.

`AgentBuildContext.model: ModelTraits` (extension API 0.2.22, built 2026-12-31) is a frozen
dataclass beside `HostPolicySnapshot`, every field `None` ("unknown") by default. An older
host's context has no `model`, which the extension reads as unknown too. `None` is not
`False`: the selector tests `traits.tools is False`.

| Field | From |
| --- | --- |
| `name`, `model_id` | The resolved config entry |
| `family` | `model_family_key(model_id)`, exported by the extension API so the host and an extension use one rule (see *The family key*) |
| `local` | `use` is `ChatOllama`: `is_ollama_model` in `models/local.py`, which the subagent residency gate uses too |
| `tools`, `vision` | `supports_tools` (true unless the entry says false), `supports_vision` |
| `thinking` | The reasoning contract: true when thinking is optional or required |
| `small_window` | `resolve_context_budget`, the rule of the FORK.md §47 switch. For an entry without a window the host takes the window of another entry with the same model id, and this trait says what the host does |
| `context_window` | The window this entry declares, unknown when it declares none. Never another entry's: a ChatGPT subscription copy shares its id with the API entry |
| `compaction_tokens` | The token trigger of the summarization middleware the build made, after the window clamp. It counts the whole request, not the message room (see *The room for messages*). Unknown when compaction is off or only a message count triggers it |
| `size_bytes` | The entry's `size_bytes`, which the Ollama sync writes from `/api/tags`; unknown for a hosted model. Used to make a verdict stale |

Where it is built:

- `backend/packages/extension-api/deerflow_extension_api/contracts.py` (the dataclass),
  `placement.py` (the field), `__init__.py` (`API_VERSION`, the export).
- `backend/packages/harness/deerflow/extensions/policy.py`:
  `project_model_traits(model_config, app_config)`. A builder also passes the summarization
  middleware it made; without one the trigger is worked out from the config by the same
  clamp, which can differ from the built one (a client may know a window the entry does not
  declare). A trait that cannot be read is unknown and never fails the build.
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

`variants.py` in the extension holds a pure `choose(traits, config, workflows, *, variant,
notes) -> Choice(variant, family, note, reason)`. The rules, in order:

1. `variants.routing: off` gives `standard` and no note, byte for byte the brief as it was.
2. Traits that are missing (a host before API 0.2.22) or unknown give the same.
3. `traits.tools is False` gives the no-tools note.
4. Workflows options on the run give `standard` and no note ("no room beside the Ultracode
   brief").
5. The variant the design was set to, if any.
6. A config pin: on the exact config name, then on the longest start of the model's id
   (`qwen3.8`, whole words), then on the family's name.
7. The class default: local gives `compact`, any other `standard`.

The family's note rides rules 5 to 7 unless `variants.notes` is off; a design's own `notes`
setting beats that switch both ways.

**The room for messages** is smaller than `traits.compaction_tokens`. Where a reply reports
its usage, as the Ollama, OpenAI and Anthropic clients do, the host compares that number with
the whole last request, system prompt and tool schemas included; so does the ChatGPT
subscription route once its catalog has named the window. Compaction then keeps the newest tokens, at most half of the
trigger, so the room is the larger of that kept tail and the trigger minus the fixed part.
*Measured* 2027-01-01 with the shipped `keep` and the fixed parts of a design run under
*Token and window budgets* (`compact` and the longest family note: 6,838 in Flash, 9,181 in
Ultra): on a synced 32K entry the messages are summarized from about 5,060 tokens in both
modes, not from 10,118; at a window of 102,400 from about 40,300 and 37,900; on a cloud entry
without a window from about 25,200 and 22,800. That is why there is no clamp: `compact` reads
about 7,100 tokens before the first write (4,600 for CadQuery, 5,100 for SolidCraft;
*measured* 2026-12-31), more than 5,060.

**When.** At the first model call of a design run, with the narration decision and kept with it
(`DesignMode.decide` in `middleware.py`), and so is whether the run can render. It holds for the
whole run. A non-design run never touches the store or the selector.

**Two readings of a model's name.** `ModelTraits.family` is exact, for the record and for
pooling evidence. The **family the text is tuned for** is broader, on purpose: `family_of` in
`variants.py` looks whether the normalised key *starts* with a family's words, with a version
allowed after any of them, so `qwen3-8-27b`, `qwen3-coder-next-latest` and
`qwen4-abliterated-latest` are all `qwen`, and `gpt-6-2-sol` is `gpt-sol`. The match ends at a
word: `qwythos-v2` is no `qwen`, `claude-sonnet-5-6` no `claude-opus`, and `gpt-oss` neither of
the cloud GPT families. An `fr-` specialist starts with no family's word and gets the general
text. A wrong guess costs a run a note of 320 characters and never its class (unless a pin
names that family), and `notes: false` or a pin by config name corrects it. A pin may also name a version, which
is matched the same way, at the start and by whole words. The log keeps both: `family` and `family_key`.

**The family key** (`ModelTraits.family`) never decides the class. Lower-case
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
| `muse-glimmer-1.5:30b` | `muse-glimmer-1-5-30b` | `muse-glimmer-1-5` (`meta/muse-glimmer-1.5`) |
| `deepseek/deepseek-v4.1-flash-1214` | `deepseek-v4-1-flash-1214` | `deepseek-flash` (DeepSeek's own id for the build it serves today) |

**Aliases.** The key reads the spelling and nothing else, so one model can have two keys, as
in the last two rows: a provider's moving name beside a dated build, and a local tag that
names its size beside a hosted id that does not. For the text that no longer matters: both are
one family. If a bench ever pools evidence by the exact key, it needs a short hand-written
table of aliases, each row with its source and date. One spelling does the
opposite: an upload that keeps the stock name in its own Ollama namespace
(`someone/qwen3.8:27b`) has the stock model's key, so it needs a pin by config name.

The key says nothing about an entry's room or capabilities, which differ between two routes
to one model (the bundled OpenRouter entry of Kimi K3.1 Pro declares 262,144 tokens, the
direct one 1,048,576). Those come from the traits of the entry that runs.

**Wiring.** `Contributor` reads `getattr(context, "model", None)`, the graceful pattern it
already uses for `sandbox_container`, and hands it to `DesignMode`, so the extension's API floor
stays at 0.2.18. `notes.py` holds `COMPACT_READING`, `LOOP_CARD`, `NO_TOOLS` and `FAMILY_NOTES`.
`__init__.py` has `DEFAULTS["variants"] = {"routing": "auto", "pins": {}, "notes": True}`,
checked by `resolve_variants`: allowed values only, unknown nested keys refused, fresh
containers returned. It reads `routing: False` as `"off"`, the precedent of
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
- **One design's own variant.** The owner-scoped action `set_variant {design_id, variant,
  notes}` keeps it in the extension's SQLite (`design_variants`), each half null for what the
  configuration says. It is for comparing two texts on one task, so it beats a config pin. The
  page has no control for it, and it is never read from a run's options.
- **Kill switch.** `routing: off` restores today's behaviour for every model. Unquoted, it
  reaches `resolve_variants` as `False`, which reads as `"off"` (see *Wiring*).
- **Record.** A logged run stores `variant`, `variant_reason`, `family`, `family_key`,
  `small_window` and the note it was sent in `trace_choices`, a table beside `trace_runs`; an
  older file opens as it is, and its runs read as null. A run that got `NO_CONTAINER` is stored as
  `standard` ("no CAD container"), so it never counts as a `compact` one. `run.*` in the `cad-design.trace/1`
  export carries them, and the Library shows them beside "Answered by" and filters on them. A
  run that is not logged leaves no record: nothing reads one. The export strips the family's
  note with `DETAIL_NOTE`, by the text the run was sent, so a reworded note is still stripped
  from an older run; the loop card stays in the training text (report §5).

**If a reviewer refuses the contract field**, the same `variants.py` runs on an exact-name
table of config names in the extension's defaults. It needs no core change and is less
automatic: every new local tag, the tuned student included, needs a table edit, and a miss
falls silently to `standard`.

## The owner's five models

This table is the plan of 2026-12-01, by model. Since the owner's decision the text follows the
family, so each row holds for its whole family; the traits still decide the class.

| Model (config names) | Traits that decide | Variant at start | Notes |
| --- | --- | --- | --- |
| **Claude Opus 5.5**: `claude-opus-5-5` (ChatAnthropic), `openrouter-opus-5-5`; key `claude-opus-5-5` | Cloud, tools, vision, thinking always on; a declared 1M `context_window` on both entries (since roadmap item 79), so compaction at 150,000 | `standard` | 1M-token window (OpenRouter catalog). A `SKILL.md` read costs about $0.009 at $4/M |
| **GPT-6.2 Astra**: `openai-gpt-6.2-astra`, `openrouter-gpt-6.2-astra`; key `gpt-6-2-astra` | Cloud, tools, vision (a `subscription-chatgpt-<slug>` copy has the vision and the window its catalog names, since 2027-01-01); no sourced window yet, so compaction at 32,000 until a model-audit pass declares one | `standard`; its family's note is benched last (most expensive) | "GPT Astra" is assumed to be GPT-6.2 Astra, the only Astra in the example config (*unverified*) |
| **Grok 4.7**: `xai-grok-4.7`, `openrouter-grok-4.7`; key `grok-4-7` | Cloud, tools, vision; a declared 500K `context_window` on both entries (since roadmap item 79), so compaction at 150,000 | `standard`; its family's note is benched first among the hosted models (cheapest, $2/$6) | Grok 4.20 and Grok 4.7 Fast have other keys and are the same family |
| **Qwen 27B**: the synced `qwen3.8:27b` (17 GB), confirmed by the owner (2026-12-03); his `ollama list` also holds `qwen3.8-mtp2:27b`, `qwen3.6:27b` and `orcarouter/Qwen3.8-27B-Uncensored:q5_K_S`, which are not it; key `qwen3-8-27b` | Local; synced 32K compacts at a count of 10,118 and a small window; the VRAM-sized window is *unverified* (it depends on the attention geometry: `qwen3.6:27b`, also 17 GB, gets 102,400 with an f16 cache or 192,512 with q8_0 on a 24 GB card) | `compact` | Its Ollama vision flag is *unverified*. If it reports vision, `view_image` is bound and its tool set differs from the teacher's |
| **gpt-oss-120b**: the synced `gpt-oss:120b`; a hand entry `gpt-oss-120b` must keep `use: ChatOllama` or be pinned | Local, text only, thinking; synced 32K compacts at a count of 10,118; sized to 24 GB, 86,016 (f16) or 131,072 (q8_0) | `compact` (the teacher) | Same variant as the student: one local class. The launch sync gives the synced entry its effort levels (FORK.md §1), so the mode's effort reaches it: `high` in Ultra |
| **The student**: base `qwen3.5:4b` (owner-confirmed 2026-12-03; the report's figures are 9B figures); key `qwen3-5-4b`; later its tune, trained from `Qwen/Qwen3.5-4B` with LLaMA-Factory template `qwen3_5` | Local, tools, thinking, vision (*re-check with `ollama show`*); synced 32K compacts at a count of 10,118 and a small window only with GPU sizing off or `--num-ctx-cap 32768` | `compact`, automatically | Its name must not start with `fr-` or `flowlang-`, or the launch sync leaves it out of every picker (FORK.md §1); the installed `fr-qwen3.5-4b-flowlang-*` tunes are coding specialists, not the CAD student. If it reports vision, `view_image` is bound and its tool set differs from the text-only teacher's |
| Anything else, or an older host | Unknown traits | `standard` | Byte-identical to today |

## What the report and the collected texts feed

| Report recommendation | Goes to | Where |
| --- | --- | --- |
| 1 parse pass, 5 sizes against requirements, 6 countable fix rules, 8 trimmed core with "Start here" and absolute paths, 9 asserts and echoed pose values | Every variant (the shared pass) | `SKILL.md`, `references/checks.md`, `references/openscad.md` |
| 2 the "OpenSCAD is not Python" card | Shared page; required before the first write in `compact` | `references/openscad.md` |
| 7 a worked example | Shared page; required in `compact` | New `references/example.md`, rendered in `docker/sandbox-cad/smoke.sh` |
| 11 a CadQuery page | Shared page, written fresh against CadQuery 2.7.0 | New `references/cadquery.md`, 3.5 KB at most |
| 13 parameter table, honest hand-off, `fdm.md` and `strength.md` additions | Shared | `SKILL.md` Steps 7–8, `fdm.md`, `strength.md` |
| 13 real product sizes | In `compact` only when the user names a product (0.5–2K tokens is 5–20% of the trigger) | The reading line |
| 3 loop card | `compact`; never `standard` or Ultracode | `notes.py` `LOOP_CARD` |
| 12 numeric eye check for models without vision | Phase 5, measured separately; cadkit `views --text` preferred to a second script | cadkit proposal |
| 13 design-state line per turn | Declined, see Phase 5 | — |
| 13 a design-run tool subset | Every variant, `routing: off` included (Phase 5) | `constants.py` `MEDIA_TOOLS` |
| 4 a bigger window | No variant; a note on window class in `docs/guide/cad-design.md` | Docs |
| 10 loop bench | No variant; it is the evaluation below | Extension and `scripts/` |
| cadkit proposals | No variant; a separate reviewed change, because cadkit's hash is pinned | — |

Which collected source informs which part is in the *Feeds* column of the
[collection's index](skill-library/cad/README.md). Wording that stays close to Prompt to
Bench (CC BY 4.0) or openscad-mcp (MIT) carries a credit line in the skill.

## Evaluation

All grading uses cadkit's numbers. There is no LLM judge, and no result changes routing: the
owner reads a comparison and writes a pin, or does not.

**The bench** is a command the owner starts, `make cad-bench MODEL=<config name>`
([README](../backend/scripts/benchmark/cad_bench/README.md)). It runs the same tasks with two
or more texts, or in two or more CAD languages, on the running install and compares the parts. Built 2026-12-31, tested offline
only: no result from a model exists yet.

- **Arms.** `tuned` forces nothing, so it is what the extension chooses for the model, with
  its family's note; `standard` and `compact` are the two variants without the note; `notes`
  is `standard` with it. An arm is held in the extension's store by `set_variant` and never
  sent with the run. `openscad`, `cadquery` and `solidcraft` compare languages instead
  (roadmap item 82, 2027-01-02): each gets the text the extension chooses. The tuning is per family, so one model speaks for its family until
  another member contradicts it.
- **Tasks.** Fourteen of our own, fully dimensioned: ten of one body, four of those for what an
  exact solid is good at (rounded edges, a shell, a loft, a fillet on one edge), and four of two
  (a cap on a jar, a print-in-place swivel, a snap clip, a knob on a D-shaft). Each names what
  a right part measures: bodies, outer size within 0.5 mm, one closed solid, volume within 1%,
  through holes, the gap between two bodies, no open print problem.
- **Runs.** Ordinary designs through the page's own actions, one run at a time, A B and then
  B A. The request equals the page's for the same model and mode: a contract file
  (`contracts/cad_bench_run_context.json`) holds the page's code and the bench to the same
  cases, and an end-to-end test starts one over the real routes.
- **Comparison.** Two runs of one task and round are a pair, decided by the first difference
  in: hard failure, expectations met, checks passed, model calls (calls between two texts only,
  because each language has its own pages to read first). The exact one-sided sign
  test counts the decided pairs (7 of 8 gives p = 0.035, 6 of 8 gives 0.145). An arm, or the
  baseline, is called better at p up to 0.1 without more hard failures, and nothing is said
  below 8 decided pairs.
  `compact` exists so that a design fits a small window, so for it "no worse" is enough: no
  more hard failures and at least half of the decided pairs.
- **Left out.** A run that a fallback model answered, or that a restart of the Gateway cut
  off, is excluded with its pair, and named.
- **Memory.** Design runs feed the install's memory and are told what is in it, so one arm's
  runs can reach the other's. The bench says so when memory is on; it changes no setting.

**Why it is smaller than the plan.** The plan had a queue inside the extension with its own
tables, hidden probe designs, a page panel, verdicts that changed the routing by themselves,
rules for when a verdict goes stale, and lazy grading of the owner's everyday runs.

- The owner is the only one who starts a bench, on one machine, so a command that can be
  interrupted and resumed does what the queue was for, without code in the Gateway.
- An automatic verdict needs the staleness rules, a panel to show it and a way to overrule
  it. A person reading fourteen pairs needs a table and one line in the configuration.
- Everyday runs are not paired: how hard each prompt was decides more than the text does.
  They could never have changed the routing, and the Library already shows each logged run
  with its variant and its counts.
- The bench's designs are in the owner's list, titled "Bench:", because looking at a part is
  the best check of its grade. `DELETE=1` removes them. Their detailed log is off, so they are
  in no training export.

**The outside probe**, unchanged: Prompt to Bench's `run_bench.py`, run from its own clone
outside the repository, before and after each fine-tune: thinking on for gpt-oss, a raised
`num_predict` and an explicit `num_ctx`.

**The acceptance check, named as such, is still open**: a full bench on the owner's machine,
`compact` against `standard` and then `tuned` against `standard`, first on `gpt-oss` and
`qwen`, then on the cloud family used most. For a local model whose family has no note,
`tuned` is `compact`, so the first bench answers both. Its rows go to
[cad-bench-log.md](cad-bench-log.md).

## Token and window budgets

The rule (roadmap, the CAD rule): 0 tokens on requests that are not design runs, and a
design run fits `FIXED_REQUEST_ALLOWANCE_TOKENS` (12,000) on a 32K window. Each pull request
re-measures and dates its figures.

Fixed tokens of an OpenSCAD design run in container mode with `bash`, *measured* 2027-01-01 with
`test_context_fit_critical.py`'s own helpers, without the five media tools (they cost 1,455
tokens more in every mode until then). The second column is the most a run can be told:
`compact`, the longest family note and, after the slash, the detailed log's note too. A CadQuery
or SolidCraft design is at most 45 tokens above these figures:

| Mode | The brief alone (`standard`), with the log's note | `compact` and the longest family note, with the log's note |
| --- | --- | --- |
| Flash, Reasoning, Pro | 6,544 / 6,604 | 6,838 / 6,898 |
| Ultra | 8,887 / 8,948 | 9,181 / 9,242 (at least 2,740 to spare) |
| Plus Ultracode | 10,420 | the same: `standard`, no card, no note |
| Double Plus Ultracode | 10,546 (12,001 with the media tools, over the allowance) | the same |

`standard` adds 0, the longest family note alone about 70, and `ModelTraits` is build-time data
that costs no prompt token. The card has a 600-character cap all the same: it rides every call
of a local model's design run.

Reading path before the first render, on demand:

| Path | Tokens | Share of 10,118 (synced 32K) | Share of 32,000 (cloud trigger) |
| --- | --- | --- | --- |
| `standard`: `SKILL.md`, `openscad.md`, `example.md`, `checks.md`, `fdm.md` and `strength.md` | about 16,700 | 165% | 52% |
| `compact`: `SKILL.md`, `openscad.md` and `example.md`; the rest by the part that is needed | about 7,100 | 70% | — |

*Measured* 2026-12-31 on the skill as it is now; it has grown since the plan (`checks.md` alone
is 6,471 tokens), so even `compact` is over what a synced 32K entry has for messages. A bigger
window helps such a model more than any text does.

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
plausibly tens of minutes per run (*unverified*). A full bench is 28 runs. Cloud runs,
estimated at about 35 calls of about 25K tokens: Grok about $1–2, Opus about $1.5–4, Astra
about $3–8 per run (*unverified*). They are ordinary runs, so the owner's spend caps apply;
a run that a cap stops also stops the bench, which can be resumed.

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

### Phase 2: the model signal (0 tokens) (done 2026-12-31)

`ModelTraits` as above; nothing reads it yet, so no request changed. *Measured* the same day
over the bundled cloud entries: one whose declared window leaves 300,000 prompt tokens or
more compacts at 150,000, GPT-6.3 Astra (1,050,000) among them, and one that declares no
window compacts at 32,000.

Tests: `ModelTraits` defaults to unknown; an `AgentBuildContext`
built without `model` still constructs; `API_VERSION` is 0.2.22; `project_model_traits` on
every bundled cloud entry (each compared with the middleware a run would get), a synced `gpt-oss:120b` at 32,768 (local, no vision,
small, compaction 10,118), `qwen3.8:27b` at a fixture window of 102,400 (not small, compaction at half its prompt space, 47,104 with an 8,192-token reply reserve; its real sized window is *unverified*), a
`subscription-chatgpt-*` copy (vision and window as its catalog says), `supports_tools: false`, and a hand entry
`gpt-oss-120b` with `ChatOllama`; an entry without a window beside another with the same model
id reports no window; the trigger counts the whole request where replies report usage; the
lead receives the traits of the model left after the
authorization fallback, and the subagent build its own model's; `test_harness_boundary.py`
passes, and no `AppConfig` is reachable from `ModelTraits`.

### Phase 3: variants, family notes, selector, record (done 2026-12-31)

`variants.py`, the texts in `notes.py`, `DEFAULTS["variants"]` with validation, the
`Contributor`, `DesignMode` and `DesignTrace` wiring, `set_variant`, the record fields, the
export and the Library filter. *How it was built* lists what was left out and why.

Tests, in the extension's `tests/` unless named:

- `test_variants.py`: every model of the owner's list to its family, on each route; every rule of
  `choose()` and their order; the checked configuration block; the card's cap and its subcommands
  against `cadkit.py --help`; the notes' cap; the reading line's files.
- `test_install.py`: the kill switch as an owner types it, unquoted through `safe_load_guarded`
  into `install()`; a record without a `variants` key; `max_source_bytes` still ignored.
- `test_middleware.py`, through the host's isolation wrapper: the order of the parts per
  language; the brief byte for byte with routing off, an unknown model or an older host; the
  same text on every call of a run; a variant in the run options ignored.
- `test_traces.py` and `library.test.mjs`: the export keeps the card, drops both notes and
  carries `run.variant*`; a log from before opens; every format names the variant.
- `backend/tests/test_context_fit_critical.py`: every mode with the most a run can be told; the
  two Ultracode modes send exactly the brief. `test_cad_design_end_to_end.py`: a synced
  `gpt-oss:120b` and `claude-opus-5-6` through the real `assemble_lead_agent`.

### Phase 4: evaluation (0 tokens in any run)

The command-line bench under *Evaluation*: `backend/scripts/benchmark/cad_bench/` with its
tasks, the target `make cad-bench`, and [cad-bench-log.md](cad-bench-log.md) for the rows that
`LOG=1` prints. Nothing was added to the extension; the bench needs its `set_variant`
action and says so when it is missing.

Tests (`backend/tests/test_bench_cad.py`, against a fake Gateway with the extension's real
actions behind it): the whole flow, resume and interruption; the grader on what cadkit wrote
for a right model of every task and for nine wrong ones, each failing for its own reason; the
order that decides a pair; the sign test and the sentence it allows; a run that a fallback
answered; an install without the action or the container; the page's request.
`backend/tests/test_cad_design_end_to_end.py` measures one design over the real routes. The
acceptance check is live and the owner's.

### Phase 5: optional, each measured on its own (1, 3 and 4 settled 2027-01-01)

1. Tool parity, `compact` without `view_image`: **declined.** The host offers that tool only to
   a model whose entry says `supports_vision`, so a text-only model never had it. Taking it
   from a local model that can see would hide the part from it.
2. The rec 12 numeric eye check, preferably as cadkit `views --text`, since a second script
   breaks the pinned "one script" test. Not built, and on no roadmap item.
3. The rec 13 design-state line: **declined.** The brief already sends the model to the newest
   `report.json` and to `spec.json`, and `cycle` prints what changed and the attempts so far.
4. A design-run tool subset: **built.** A design run is not offered `generate_image`,
   `generate_video`, `list_media_models`, `refine_start` and `refine_verdict`. A part needs no
   picture or clip, and a call to one can push a local model off the graphics card. That saves
   1,455 tokens on every call, and Double Plus Ultracode now fits the allowance in every
   language. Searching, reading and viewing images stay, for parts made to fit a product or a
   data sheet.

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
2. **Small benches.** No collected skill has a result inside a multi-body loop, and ten
   pairs detect only large differences (openscad-mcp warns that 15 tasks detect about
   40-point gaps). The bench says nothing below 8 decided pairs, and "no difference is shown"
   does not mean that two texts are equal.
3. **`compact` and the family notes ship before a bench measures them.** Traces recorded under
   them carry their variant and family, so a later change can be filtered in the Library, and
   `routing: off` or a pin undoes them.
4. **Local detection is `ChatOllama` only.** Ollama reached through an OpenAI-compatible
   entry reads as cloud; a pin fixes it, and the Library shows the reason.
5. **Fallback chains run inside the chat model**, so a fallback model receives the primary's
   brief. Chains are off by default; document it and leave such runs out of scoring.
6. **Contract widening.** Keep `ModelTraits` derived and defaulted, never `AppConfig`, so the
   change stays additive.
7. **Loop-card drift** from `SKILL.md` and `cadkit.py`: the `--help` drift test and the
   600-character cap.
8. **The bench competes with the owner's daily-PC GPU** over the tailnet: owner-started, one
   model per bench, one run at a time, cancellable.
9. **An extension-started run may not reproduce a page run's context** (model, options,
   container). `contracts/cad_bench_run_context.json` holds the page and the bench to the same
   run context, and an end-to-end test starts a bench run over the real routes.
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
14. **Student naming.** An `fr-` or `flowlang-` prefix hides the tuned model from every picker
    (FORK.md §1). A name that starts with `qwen` gives the student that family's note, which its
    training text did not hold; a name of its own (`cad-4b`) gives it `compact` alone.

## Open decisions for the owner

1. **The exact local models.** Settled 2026-12-03: "Qwen 27B" is `qwen3.8:27b` and the student
   base is `qwen3.5:4b`. Still open, on the daily PC with `ollama show`: does `qwen3.8-mtp2:27b`
   decode faster on the owner's GPU (item 20)? Is gpt-oss the synced `gpt-oss:120b` or a hand entry? Their vision and
   tools capabilities, the KV cache type, and whether `reasoning: high` is set for gpt-oss.
2. **Is "GPT Astra" GPT-6.2 Astra?** Are subscription copies of Astra or Grok used?
3. **One roadmap item or several.** Item 69 holds every phase; Phase 1 and Phase 4 could be
   items of their own.
4. **Ship `compact` as the local default with Phase 3.** Settled 2026-12-31: shipped, with the
   family notes.
5. **The teacher's recording window.** 32,768 for strict parity with a 32K student
   (recommended for recorded runs), or `--num-ctx-cap 73728` for the same small-window
   system text with more room, at the cost of a different compaction point.
6. **Tool parity**: remove `view_image` from `compact` design runs? Settled 2027-01-01: no
   (Phase 5).
7. **Collection scope.** Vendor andreahaku on its README-only MIT statement? Keep
   cadquery-llm-skill as reference? Keep all 16 text-to-cad pages, or only the three that
   feed the plan?
8. **Cloud bench budget and order** (Grok, then Opus, then Astra), and a spend cap per round.
9. **Page pins.** Settled 2026-12-31: config pins and the `set_variant` action, no control on
   the page.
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
- **No matching inside a model's name or on its display name**, and no routing on the answering
  model's `response_metadata`. Only the resolved, authorized configured model's traits decide.
  The family of the text is the one place that reads the start of a key (*Two readings of a
  model's name*).
- **No per-message `skill_references` injection**: it re-sends whole skill bodies on every
  activated turn.
- **No routing change from unpaired organic runs**; they are advisory only.
- **No per-design stickiness, and no change of variant per call or per turn.** The decision
  is per run; a model or verdict change costs one prefix-cache miss at the next run.
- **No LLM judge, and no probe started by a sync, a schedule or a scheduled task.**
- **No text per model or per version, and no second variant per family.** The owner tunes per
  family (2026-12-31, which replaced "No per-family cloud variants" here), and a family gets one
  short note, not a brief of its own: the brief and the card stay one text to maintain.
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
