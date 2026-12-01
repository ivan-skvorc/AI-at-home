# CAD skills for local models: what exists, and what to take for the Designs page

Research date: 2026-12-01. Scope: published agent skills (SKILL.md files and similar instruction packs) for CAD, judged for your setup: Ollama, a synced 32K window, gpt-oss-120B as the teacher and a Qwen3.5 9B as the student. Each one is compared with `skills/public/cad-modeling` and its cadkit.py loop. Nothing here was run against a live model, by me or, apart from one benchmark, by the candidates' authors.

## 1. Bottom line

No published CAD skill is built for small local models or shown to work on them. The popular ones (text-to-cad, flowful cad-skill, freecad-ai, SynapsCAD, openscad-mcp) are written for Claude-class models, and the only test of one on a Qwen model (text-to-cad issue #992) showed no gain: 64% without the skill, 60% with it.

The only measured evidence on your two models comes from a benchmark, Prompt to Bench. On its single-body OpenSCAD tasks, Qwen3.5 9B passed 0 to 2 of 16 and gpt-oss-120b passed 8 to 9 of 16 when given room to think.

Keep the repo's own skill: its numeric, text-only checks are stronger than any candidate's. From the candidates, adopt these ideas: a parse pass before each render, an "OpenSCAD is not Python" card, a worked example in the house convention, and a short loop card in the design brief. The loop card matters because the brief survives compaction and the skill body does not.

## 2. Candidates

Figures come from GitHub or PyPI pages and from clones, all seen on 2026-12-01, unless marked otherwise. "Fit" is judged against a synced 32K entry, which leaves about 10,100 message tokens before compaction.

| Name | Kind | CAD language | Target models | Quality evidence (source, date) | Local-model fit | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| [openscad-mcp](https://github.com/RobertCoop/openscad-mcp) (RobertCoop) | MCP server with 12 tools, plus a Claude Code skill | OpenSCAD; BOSL2 encouraged when installed | Claude and other MCP clients | 179 stars, 47 commits, MIT. PyPI 0.6.1 (10 Sep 2026). 4 issues, all closed. Claims about 1,500 tests. Ships a 15-task eval harness but publishes no model scores. No independent review found. | The skill is about 3.9K tokens. Wired in as MCP it adds an estimated 3K+ tokens of tool schemas (105 parameters) to every request, which would push Ultra past the 12,000-token fixed allowance. It runs OpenSCAD on the Gateway host with no sandbox. No local-model mention anywhere. | Adopt ideas |
| [cadquery-llm-skill](https://github.com/jmwright/cadquery-llm-skill) (jmwright) | Knowledge-only skill plus an Ollama Modelfile | CadQuery 2.x | Claude Code; qwen2.5-coder:14b on Ollama | 14 stars, 4 commits, last on 19 May 2026. README anecdote: open models under 14B ignore its rules. At least 8 API errors against the CadQuery 2.7.0 source (for example, radius where the function takes a diameter). Issue #1 (wrong XZ normal) has been open since 17 Oct with no reply. | SKILL.md (about 2.4K tokens) fits; the full set (about 13.6K) does not. It never runs code or checks a result. It has no frontmatter, so DeerFlow's parser would not load it. | Adopt ideas. Write your own page and copy nothing (Apache-2.0; the fork is AGPL). |
| [Prompt to Bench](https://github.com/ATinyGreenCell/prompt-to-bench) (ATinyGreenCell) | A benchmark, not a skill: prompts h0 to h4, scadreport, scadfix and fine-tune recipes | OpenSCAD, single body, built-ins only | Open models on Ollama, including gpt-oss-120b and Qwen3.5 9B; Claude | 15 stars, 79 commits, v0.4.0 on 22 Oct 2026. Tests were pre-registered, with a held-out set. One author, drafted with AI, no independent review. | The best evidence for your models: Qwen3.5 9B passed 0 to 2 of 16, gpt-oss-120b 8 to 9 of 16 with thinking on. Its prompts are about 1.2K tokens and need no tools. | Adopt ideas; use it as a probe |
| [openscad skill](https://github.com/mitsuhiko/agent-stuff/tree/main/skills/openscad) (mitsuhiko/agent-stuff) | Skill plus bash wrappers | OpenSCAD, single body | Pi agent on macOS; vision models | The repo has 3.2k stars, but the skill came in one commit (9 Jan 2026) and has no issues of its own. Aggregator ratings exist only in search snippets and are unverified. Defects found: left and right labels swapped, and an example 2 mm off its stated size. | 1.6K tokens, so it fits. Its mandatory six-image visual gate is impossible for the text-only gpt-oss-120B. PNG export needs an X display. | Adopt ideas |
| [text-to-cad, cad skill](https://github.com/earthtojake/text-to-cad) (earthtojake) | Skill plugin plus the `cad` CLI and server | build123d 0.13 plus its own `cad` API | Frontier agents (Claude Code, Codex) | 27.9k stars, 1,546 commits, release 0.11.21 (29 Nov 2026). Issue #992: "Qwen next" scored 64% without the skill and 60% with it on CADTestBench. That benchmark grades CadQuery, so the format does not match, and the issue gives no method. | Poor. SKILL.md is about 3.7K tokens; the smallest reading path for a printed part is about 13.4K, over the message room. It downloads about 750 MB on the first build, has telemetry on by default, and its OCCT 8 kernel conflicts with the image's OCP 7.8. | Adopt ideas |
| [freecad-ai](https://github.com/ghbalf/freecad-ai) (ghbalf) | FreeCAD workbench: recipe SKILL.md files plus structured tools | FreeCAD tool calls with JSON arguments; FreeCAD Python as fallback | Ollama and 26 other providers | 643 stars, 784 commits, v0.35.0-alpha (22 Nov 2026). Its only quality figure: qwen3.8 27B chose tools correctly in 106 of 114 cases against 108 before, and "smaller models were not tested" (CHANGELOG). | It needs FreeCAD. Its fixed request is about 16.5K tokens unless tool reranking is on (issue #158, open). Step-exact recipes suit small models. | Adopt ideas (LGPL: copy nothing) |
| [SynapsCAD](https://github.com/ierror/synaps-cad) (now served as timschmidt/synaps-cad) | Desktop app; its prompts are hard-coded in Rust | OpenSCAD, through its own partial compiler | Ollama, LM Studio, hosted models | 382 stars, 248 commits, last commit 5 Oct 2026 (UTC). The AI prompt has not changed since March 2026. No accuracy figure. Issue #2: a non-vision model failed because the app sent images. | Small models gain from the absence of tool calls and a short prompt (about 750 tokens). But it never sets num_ctx, and its only checks are images (256 px, no scale). | Adopt ideas |
| [cad-skill](https://github.com/flowful-ai/cad-skill) (flowful-ai) | Claude Code skill plus Python helpers | CadQuery | Claude | 762 stars, 24 commits, last on 9 Nov 2026. The helpers have tests. No reports from non-Claude models. | SKILL.md is about 6.5K tokens, about 65% of the message room. The model reviews its own work by image, and three steps wait for the user. | Ideas only. PolyForm Noncommercial: copy nothing. |

**Set aside after triage:**

- **andreahaku/openscad_claude_skill:** its 48 KB SKILL.md (about 12K tokens) does not fit a 32K window, and its evals are self-reported.
- **ModelRift openscad-skill:** 34 stars, only its own benchmark, targets Gemini, and needs an OpenSCAD 2026.x snapshot.
- **jdilla1277/agentcad:** a 7.7K-token skill with no evals.
- **Qwen-MM-Plugins FreeCAD:** needs a heavy FreeCAD install and targets large VL models.
- **iancanderson/openscad-agent and several 1 to 6-star skills:** no numeric checks.
- **nl-cad:** no quality evidence, and Prompt to Bench found its template-filling pattern does not help.
- **Research models (CAD-Coder, CAD-Recode, cadrille, BlenderLLM, CADFusion and others):** they are single-body or reconstruction models, not skills.

One useful negative result: KrishKrosh/ScadLM's README says its OpenSCAD fine-tune "didn't learn anything useful" because its dataset was too small and of low quality.

## 3. How the repo's CAD skill compares

### What it already does better

- **It checks by numbers, in text, with exit codes.** Render reports a closed solid, one shell, size, volume, mass and centre of mass for each body. Check covers clashes and gaps across poses and sampled sweeps, and print covers bed contact, overhangs, bridges, thin walls and a real PrusaSlicer slice. Export reads back every STEP, 3MF and STL, and compare proves a CadQuery rebuild matches. No candidate checks as much. The closest, openscad-mcp, has no slicer, no STEP output and no strength step.
- **It works for a text-only model.** The views summary names its section planes, and the skill says "say you could not look" when there is no vision. The mitsuhiko and flowful skills require the model to read images, and SynapsCAD's checking is images only.
- **views is already close to the best-evidenced picture.** shaded.png is a 2x2 grid of iso, front, right and top views with mm-labelled axes. CADClamp found that a four-view render with the overall size lifted a frontier model's score.
- **Model code runs only in the per-thread container.** openscad-mcp and the freecad-ai MCP server run code on the host.
- **The fixed cost is small.** The brief is about 200 tokens, on design runs only, and the skill arrives as tool results. freecad-ai's fixed request is about 16.5K tokens; openscad-mcp as an MCP server would add 3K+ to every request.
- **It is tested, budgeted and recorded.** Tests cap SKILL.md's size, context-fit tests pin the fixed cost of every mode, and the DesignTrace recorder plus the Library export are already there for distillation.

### Where it is hard on a local model

**Token cost against the window.** On a synced 32K entry: 32,768 − 8,192 reserved for output = 24,576 prompt tokens; × 0.9 = a 22,118-token request limit; minus the 12,000-token allowance = compaction at about 10,118 message tokens, keeping the last 10 messages.

| What is read | Tokens | Share of the ~10,118 message room |
| --- | --- | --- |
| Fixed request of a design run (Flash/Reasoning, Pro, Ultra) | 7,830 / 8,165 / 10,555 | Outside the room; the allowance is 12,000 |
| SKILL.md: every run, and again after each compaction | ~2,274 | 22% |
| The four reference pages | ~4,765 | 47% |
| `cadkit.py --help` (prerequisite check) | ~800 | 8% |
| Skill plus all references | ~7,040 | 70% |

Ultracode and Double Plus Ultracode design runs are already over the 12,000 allowance. After compaction, durable context keeps only the skill's path and description, so a 9B model that does not re-read SKILL.md loses the procedure, the flags and the output glossary. The 10-message keep window also drops old reads, so the read-before-write gate forces more re-reads of model.scad.

**Step count.** One clean pass takes about 15 to 20 tool calls. A realistic run with 2 or 3 fixes takes 30 to 45, mostly bash, which comes close to LoopDetection's per-tool warning (30 of the last 50 calls). Each fix costs 5 to 7 calls.

**Tool discipline.** The model must:
- do a fresh read before every edit;
- pass many flags;
- act on three exit codes and on the CLASH, tight, PROBLEM, FAIL and ERROR lines;
- write poses.json with exact pivots, axis vectors and X-then-Y-then-Z rotation order.

A wrong pose gives a silent false PASS or a false CLASH, and small models are weak at exactly this.

**Language and gaps in the skill itself:**
- The OpenSCAD convention (part, layout, BODIES on one line, place()) is bespoke. The template's module bodies are empty, and the skill has no complete worked example and no syntax card.
- cadkit prints OpenSCAD WARNING lines but they never change the exit code, and checks.md has no entry for them.
- There is no fast parse pass. render creates the next v<N> before it knows the file parses, so a typo leaves a failed version on the Designs page. CGAL renders of curved bodies take minutes each.
- The CadQuery editable-STEP branch has no reference page, so the model must recall the CadQuery 2.7 API from memory.
- Nothing compares the build against the user's numbered requirements.
- Step 1 normally ends the turn with a question, which stalls batch runs.
- The skill uses `<design>` placeholders while the brief fixes absolute paths, and a small model can mix the two.
- The loop has never run against a live model (FORK.md §58).

### Language choice

The evidence on OpenSCAD, CadQuery and build123d for small models is thin, but it points one way:
- **CADClamp** (1 star, one author) found that every Qwen model from 7B to Max "wrote OpenSCAD as if it were Python". qwen2.5-coder:7b scored 0.021 in OpenSCAD. For frontier models OpenSCAD was easier: gpt-5.1 was 88% valid in OpenSCAD against 35% in build123d.
- **Prompt to Bench:** the stock Qwen3.5-9B went from 13% to 32% on 224 tasks when given idioms, examples and a checklist.
- **jmwright's anecdote:** models under 14B slip back from CadQuery's feature style to plain booleans. That is harmless here, because compare judges only the shape.
- **text-to-cad:** its build123d 0.13 and `cad` API are newer than gpt-oss's training data. I did not check the Qwen3.5 cutoff.

No source shows a small model doing better in CadQuery or build123d than in OpenSCAD. Keep OpenSCAD. Its main small-model failure, Python habits, is cheap to target with a syntax card and a parse pass, while switching languages would throw away cadkit. Keep the CadQuery branch on the teacher unless traces show the student can do it.

## 4. Recommendations, ranked by expected effect per effort

Notes that apply to every item:
- **"Fixed" tokens** are added to every design-run request and count against the 12,000-token allowance. **"On demand" tokens** arrive as tool results when a page is read.
- **SKILL.md space:** it has about 1,150 B free under its 10 KiB test cap. Items 1, 5 and 6 fit together (about 870 B); anything more needs item 8 first.
- **cadkit.py's hash is pinned,** so every cadkit change is a proposal for a separate, reviewed change (listed after item 13).
- **Effect estimates:** where a figure is quoted, it comes from Prompt to Bench's single-body tests on the stock Qwen3.5-9B. The effect inside the multi-body loop is unmeasured.

**1. Parse pass before every render**
- **Change.** At the end of SKILL.md Step 2, add: run `openscad --export-format=csg -o /dev/null /mnt/user-data/workspace/design/model.scad 2>&1 | grep -E '^(ERROR|WARNING|ECHO)' || echo "no errors or warnings"`. Fix every ERROR and every "Ignoring unknown module/variable/function" WARNING before `cadkit.py render`.
- **Glossary.** In references/checks.md, add that a WARNING in render output is a defect even when the exit code is 0. Explain "Mixing 2D and 3D" (a stray 2D shape) and "top level object is empty" (often a failed assert).
- **Why grep and not the exit code.** On OpenSCAD 2021.01 this pass exits 1 only on a parse error. A failed assert, an unknown module or variable and a missing include all exit 0, as the skeptic checked locally. Mixing 2D and 3D shows only in a full render.
- **Files.** skills/public/cad-modeling/SKILL.md, references/checks.md.
- **Effect.** It catches the commonest small-model mistakes in a fraction of a second (an echo-format pass took 0.017 s in a local test) instead of after minutes of CGAL per body. It also stops typos from creating failed v<N> folders and saves bash calls against LoopDetection. It helps the 9B most; for the teacher it is cheap insurance.
- **Tokens.** 0 fixed. About 70 to 100 tokens in SKILL.md and 50 in checks.md. The output is usually under 100 tokens.
- **Risk.** Low. The pass is incomplete (2D/3D mixing), so cadkit's warnings still matter.

**2. An "OpenSCAD is not Python" card**
- **Change.** A new short section in references/openscad.md, in the repo's own words:
  - Shapes are drawn in modules, never assigned to variables.
  - A variable is set once per scope: there is no `+=`, `return`, `continue`, `break` or `while`. The last assignment wins, and an assignment inside `if()` does not leak out.
  - A function is one expression; use `let()`. The list comprehension syntax is `[for (i = [a:b]) e]`.
  - Give cylinder `r` or `d`, not both. With `d1` and `d2`, `d1` is the diameter at z = 0.
  - `difference()` keeps its first child. `mirror()` reflects through the origin and does not translate.
  - Set `$fn` on each primitive; the template sets `$fn = 48` globally.
  - Start a tilted cutter outside the part, so it leaves no lip.
  - Centre n features at `(i - (n-1)/2) * pitch`. A rotate_extrude profile needs x ≥ 0.
  - Keep reasoning out of the file: one short comment per variable or module.

  Add one pointer line in SKILL.md Step 2.
- **Effect.** In Prompt to Bench, the idioms list alone raised the stock 9B from 29 to 43 of 224 passes (13% to 19%). It gave no measured gain to fine-tuned 9Bs and was not tested on gpt-oss-120b. It targets CADClamp's "Qwen writes OpenSCAD as Python" finding. The comment rule targets a 9B with thinking off, which reasons inside code comments; the bloated file is then re-read before every edit.
- **Tokens.** 0 fixed. About 450 tokens more per read of openscad.md (read once per run); about 20 in SKILL.md.
- **Risk.** Low. tests/skills/test_cad_modeling.py expects exactly 2 ```openscad blocks, so use plain fences or update the test. Credit Prompt to Bench (text under CC BY 4.0) and openscad-mcp (MIT) if the wording stays close.

**3. A loop card in the design brief**
- **Change.** Add about 400 to 600 characters to DESIGN_BRIEF, or a LOOP_CARD that middleware.py places beside it. For example:

  ```
  Loop: parse pass -> cadkit render -> check --poses -> views -> print --slice -> fix -> guide/export.
  Exit 0 pass, 1 failed check, 2 could not run. Every WARNING, CLASH, PROBLEM, FAIL or ERROR line is a defect: fix it or justify it. Numbers decide.
  OpenSCAD is not Python: draw shapes in modules; no return or +=.
  After earlier messages are summarized, re-read /mnt/skills/public/cad-modeling/SKILL.md before the next cadkit call.
  ```

- **Files.** examples/deerflow-extension-cad-design/deerflow_extension_cad_design/notes.py (and middleware.py if it is kept separate), backend/tests/test_context_fit_critical.py, and the token figures in FORK.md §58.
- **Effect.** The system message survives compaction; the SKILL.md body does not. A 9B keeps the step order and the stop-on-defect rule mid-run, and needs fewer 2.3K-token re-reads. Five of the eight deep reads reached this idea independently: openscad-mcp's server instructions, jmwright's Modelfile, freecad-ai's always-sent guidance, SynapsCAD's system prompt and text-to-cad's check table. The effect is unmeasured.
- **Tokens.** About +100 to +250 fixed, on design runs only:
  - Flash and Reasoning: 7,830 to about 7,930–8,080.
  - Pro: 8,165 to about 8,265–8,415.
  - Ultra: 10,555 to about 10,655–10,805.

  All stay under 12,000. Leave the card out of Ultracode and Double Plus Ultracode, which are already over, as DETAIL_NOTE is left out. It costs 0 outside design runs.
- **Risk.** Medium-low. The pinned figures must be re-measured. Make sure the trace export keeps this text, since the student will run with it. Keep it static so the prompt stays cacheable. It is a second copy of the procedure, so a small test that each subcommand it names appears in `cadkit.py --help` would stop drift.

**4. A bigger window for the CAD entries, if VRAM allows**
- **Change.** In docs/guide/cad-design.md, recommend syncing the CAD models with a higher num_ctx cap. scripts/sync-ollama-models.py caps num_ctx at 32,768; the freecad-ai deep read found a `--num-ctx-cap` option in it, so confirm that before documenting it. At 64K: (65,536 − 8,192) × 0.9 ≈ 51,610 request tokens, so about 39,610 message tokens instead of about 10,118. The skill plus references then drop from 70% to about 18% of the room.
- **Effect.** Far fewer compactions, so the skill body stays in context. For the 9B this is probably the largest single gain on this list, if the hardware allows it.
- **Tokens.** 0 prompt tokens. The cost is KV-cache memory and slower prompts.
- **Risk.** VRAM on limited hardware, especially for the 120B. Longer traces need a larger training cutoff (see section 5). Do not raise num_predict instead: on a 32K entry that shrinks the request limit.

**5. Compare measured sizes with the requirements**
- **Change.** In SKILL.md:
  - Step 3: after each render, compare each body's size with the numbered requirements. More than 0.5 mm off a stated outer size is a defect; fix it before check or views.
  - Step 7: list each requirement beside the measured value or "not measured", and mark it OK or WRONG.
  - Step 8: put the same table under "Checks by numbers".
- **Effect.** This is a numeric check the text-only teacher can actually do, and it catches doubled or missing clearances early. In Prompt to Bench the checklist alone gained little (31 against 29 of 224, p = 0.9). Its main value is catching size errors and putting explicit spec checks into the teacher traces; all 37 near-misses in that benchmark departed from the request.
- **Tokens.** 0 fixed; about 35 to 80 in SKILL.md.
- **Risk.** Low.

**6. Fix-loop rules a small model can count**
- **Change.** In SKILL.md Step 7:
  - Number your attempts per failing check. After a third version fails the same check, stop, show the line and the three changes you tried, and ask.
  - Keep every size in the top parameter block, so most fixes are one read plus one str_replace. When a fix touches three or more places, read once and rewrite the file with write_file.
  - If a render shows the same sizes as the last version, re-read model.scad: the edit did not land.
  - Fix the geometry, never the check: add no ignore pairs and loosen no --clearance, --min-wall, --overhang or --max-bridge unless a requirement sets the value, and say so if you do.
- **Effect.** It replaces the reasoning-heavy "build the feature another way" with countable rules. It keeps runs under LoopDetection (warn at 3 identical calls, stop at 5), cuts an iteration from about 5–7 calls to 4–5, and keeps traces from teaching the student to loosen flags. In Prompt to Bench, fine-tunes through v8 rewrote their file after only 6 to 15% of feedback messages. Qwen2.5-Coder 1.5B to 7B returned byte-identical code in 31 to 32 of 32 repairs.
- **Tokens.** 0 fixed; about 110 to 150 in SKILL.md.
- **Risk.** Low. Some runs end early, which is what you want for clean traces.

**7. One complete worked example in the house convention**
- **Change.** A new references/example.md: a two-body box with a slip-fit lid (or a hinge) in part/layout/BODIES/place(). It should show clearance variables, cutters that cut through, overlapping unions, and assert() and echo() on key relations. Add its poses.json with a lift-out sweep, the exact cadkit commands, and the summary lines expected when the model is right and when it is broken (a CLASH line, "2 separate shells"). Point to it from SKILL.md Step 2. Render it in docker/sandbox-cad/smoke.sh and add it to the pinned file list in tests/skills/test_cad_modeling.py.
- **Effect.** This was the largest single prompt component in Prompt to Bench: two worked examples raised the stock 9B from 29 to 56 of 224 (13% to 25%, p = 0.0005), mostly by making first attempts build. Those examples were single-body. This one targets the bespoke convention and poses.json, two listed small-model weaknesses, and it makes teacher traces uniform.
- **Tokens.** 0 fixed. About 600 to 900 on demand (6 to 9% of the message room). For small models it can replace the fdm.md read on a first draft.
- **Risk.** Low-moderate. It must keep rendering, so pin it.

**8. Trim SKILL.md to a compact core**
- **Change.**
  - Move the Step 1 prose and the optional study, testpiece and CadQuery branches into references.
  - Write /mnt/user-data/workspace/design/model.scad and /mnt/user-data/outputs/design everywhere, instead of `<design>` and a relative model.scad.
  - Give one command per step.
  - Add a "Start here" table (step, then command, then page to read) in place of the scattered "read references/X" sentences.
- **Effect.** A re-read after compaction costs about 1.2 to 1.6K tokens instead of about 2.3K. It removes the path mix-up that can send a render to a folder the Designs page never shows, and it frees cap room for items 1, 5 and 6 plus the small additions.
- **Tokens.** Saves about 700 to 1,100 per SKILL.md read; no fixed change.
- **Risk.** Medium. It is the largest text change: the tests pin pages and caps, require every reference to be linked, and end-to-end tests may assert on wording. Do it in one pull request with items 1, 5 and 6.

**9. Make intent and poses checkable**
- **Change.**
  - In the references/openscad.md template, assert() the relations that must hold (for example the lid gap) and echo() the derived sizes.
  - In references/checks.md, say that every pivot, translation and sweep range in poses.json comes from a named variable that model.scad echoes. After a size change, compare report.json's echo lines with poses.json.
  - When writing a new poses.json, include one pose that must clash (swing past the stop), confirm it reports CLASH, then remove it or move it to `ignore`.
- **Nuance.** A failed assert prints ERROR, but the parse pass exits 0. The full render then fails with "top level object is empty", and cadkit reports a body ERROR (exit 2), so the glossary from item 1 must explain this. report.json keeps at most 50 ECHO lines.
- **Effect.** It catches stale or wrong poses (body name, pivot, axis, rotation order) that pass silently today.
- **Tokens.** 0 fixed. About 60 in openscad.md and 100 in checks.md, plus one extra check call per new poses.json.
- **Risk.** Low.

**10. First live measurement (see also section 5)**
- **Probe, outside the repo.** Run Prompt to Bench's `bench/run_bench.py` (MIT, Ollama backend) on both models before and after each fine-tune. For gpt-oss-120b, turn thinking on and raise the output cap: the script defaults to num_predict 2,048, and that cap cut off 66 of 119 of its attempts. Set num_ctx too, since Ollama defaults to 4K below 24 GiB of VRAM. Add a few tasks of your own, because its held-out set is no longer blind.
- **Loop bench, in the repo.** Write 4 to 6 design prompts with the concept already decided and objective expectations: bounds, body count, clash-free poses, number of print PROBLEMs. Grade by running cadkit on the produced v<N>, and compare SKILL.md variants A and B on both models. openscad-mcp's MIT scorers and paired sign test can be adapted. Heed its warning that 15 tasks only detect differences of about 40 points.
- **Files.** Public-skill tests under tests/ (per skills/AGENTS.md) or scripts/. Record results in FORK.md §58 "Known gaps", with a pointer in docs/guide/cad-design.md.
- **Effect.** The first evidence that any of the changes above help, and the same expectations double as a filter for distillation traces.
- **Tokens.** 0 at runtime. **Risk:** GPU time, and small task counts can mislead.

**11. A CadQuery page for the editable-STEP branch**
- **Change.** A new references/cadquery.md (3.5 KB at most), with facts checked against the installed 2.7.0 and no copied text:
  - Use the fluent API only.
  - `Workplane.box` and `.cylinder` are centred by default, so pass `centered=(True, True, False)` to match OpenSCAD.
  - `Workplane.cylinder(height, radius)`, but the free function is `cylinder(d, h)`.
  - The XZ workplane's normal is −Y. A positive cutBlind cuts outward. `workplane()` defaults to ProjectedOrigin. Call `.close()` before extrude.
  - A fillet larger than its edge gives "BRep_API: command not done".
  - Mirror the OpenSCAD tree with booleans, because compare judges only the shape.

  Add a template that prints `isValid()`, the solid count, the volume and the bounding box before export and compare. Teach looking up signatures with `inspect` in the installed package rather than shipping docs. Link the page from Step 8 and add it to the pinned file list. Add a smoke step that runs the page's code and requires compare to PASS; smoke.sh today compares only the faceted export STEP.
- **Effect.** Fewer compare failures for gpt-oss-120B, and correct teacher traces. A 9B is unlikely to learn CadQuery from a page, so keep the branch on the teacher.
- **Tokens.** 0 fixed. About 800 to 900 on demand, only on this branch; about 15 in SKILL.md.
- **Risk.** Low-moderate. Every snippet must be verified; jmwright's page shows how easily errors slip in.

**12. A numeric "check by eye" for the text-only teacher**
- **Change.**
  - **Without touching cadkit:** add Prompt to Bench's `tools/scadreport.py` as scripts/scadreport.py, and tell non-vision models in Step 5 to run it on `v<N>/print/<body>.stl`. Its MIT status comes from the LICENSE glob (the file has no SPDX line), so keep the notice. It prints horizontal slices with each hole's size and grid pitch, plus watertightness, bounding box, volume, bed contact and overhangs. Its dependencies are already in the image.
  - **As a cadkit proposal:** a `views --text` digest per plane: loops, holes with diameter and centre, area and thinnest wall.
- **Effect.** gpt-oss-120B's Step 5 becomes a real check, and the traces gain a verification step a non-vision student can copy. It targets Prompt to Bench's near-miss causes: cones upside down, holes too low, slots off centre.
- **Tokens.** 0 fixed. An estimated 250 to 750 output tokens per body per call, which is heavy on 32K, so run it only on the body that changed.
- **Risk.** Medium. A second script breaks the pinned "one script" test (check also whether anything else pins the scripts folder). It is untested on this repo's meshes.

**13. Small additions (each about 75 tokens or less, on demand unless noted)**
- **Real product sizes** (SKILL.md Step 1): when a part fits a real product, run one web_search and one web_fetch, write the source in a comment beside the variable, and list unsourced sizes as assumptions. Search results cost 0.5 to 2K message tokens, hence the cap.
- **Parameter table** (Step 8 report): 5 to 8 variables the user may change, so follow-ups become one-variable edits.
- **Honest hand-off** (Steps 7 and 8): dropping or shrinking a requested feature to get a render through is a different design, so say so. List chosen dimensions as assumptions, and name what no check covered.
- **fdm.md** (5,600 B under a 7 KiB cap): a knife-edge rule (blunt convex edges with under 45 degrees of material to the minimum wall), a note that a sealed cavity prints as infill, and a "larger than the bed" route: turn it, else identical segments, else a seam with pins, then testpiece the joint.
- **strength.md:** a print recipe tied to the loads. When the safety factor is tight, use 3 to 4 walls, 25 to 40% infill or PETG. Note that cadkit's grams and time assume 2 perimeters, 15% infill and PLA.
- **Design state each turn** (notes.py, next to VIEWING_SUFFIX): on design runs, a 40 to 80-token line per user turn giving the newest v<N> and its last check results. The system message stays static.
- **Measure a design-run tool subset:** have DesignMode drop tools a design run never uses. This might bring Ultracode design runs under 12,000. The saving is unmeasured, so measure it with the repo estimator before deciding.

**cadkit proposals (hash pinned: make these as their own reviewed change), most useful first**
1. `render`: run a parse pass before creating v<N>, and on a parse error exit 2 without a new folder.
2. `render`: exit 1 on "Ignoring unknown …", failed-assert and "Mixing 2D and 3D" warnings.
3. `render`: show a per-body change against the previous version ("bounds 60x44x16 (was 60x40x16)"), and warn "model.scad is identical to v<N-1>: your edit did not land".
4. `render --expect body=LxWxH[,tol]` (or `check --expect expect.json`): exit 1 with an EXPECT FAIL line.
5. `views --text`: a numeric section digest (item 12).
6. `check`: a capture probe that prints LOOSE when a lid or socket has more play than the clearance. Today only clashes and too-tight gaps fail, so a rattling fit passes.
7. `check`: coaxial alignment of bore stacks across bodies, and a ray probe along a bolt axis.
8. `check`: a stop finder that sweeps a joint until first contact within the clearance.
9. poses.json values written as model variable names, resolved through one echo pass.
10. A `render` "next:" line giving the exact follow-up commands, and an exit 3 meaning NOT CHECKED, never a pass.
11. `print`: bed fit per body, allowing a 90-degree turn and a margin, with the fix route named in the PROBLEM line.
12. A `cqstep` subcommand that runs a CadQuery script, writes `<body>-cq.step` and compares it in one call.
13. Parse-error hints that name the likely Python habit, using scadfix's rules as a guide. Do not vendor scadfix.py yet: it has no SPDX line and sits outside the LICENSE's MIT globs. Its bracketless_comprehension rule misfired 52 of 55 times. Live on Qwen3.8 27B it raised first files that render from 31% to 73%, but passes only from 25% to 31% (p = 0.33).

**Do not adopt:**
- **The MCP or app runtimes.** openscad-mcp would run OpenSCAD on the Gateway host with no sandbox. freecad-ai's MCP server runs unauthenticated Python. text-to-cad needs a 750 MB download, telemetry and OCCT 8.
- **A mandatory visual gate or six images per pass** (about 3.6K tokens a pass, estimated).
- **SynapsCAD's temperature of 0.1.** gpt-oss recommends 1.0.
- **A language switch.**

## 5. How this ties into the distillation plan (Detailed log and Library export)

**Teacher setup**
- Run gpt-oss-120B in Reasoning or Pro mode, in container mode, with the detailed log on. Flash records no reasoning. Ultra's subagent calls and Script-workflow steps are not logged. Ultracode modes are over the allowance and are not narrated.
- Give it room to think. In Prompt to Bench, gpt-oss-120b passed 4 to 7 of 16 with a 2,048-token output cap (66 of 119 attempts cut off), and 8 to 9 of 16 with thinking on at 16,384 (0 of 79 cut off). Its median reasoning was 5,493 characters a reply, about 1.4K tokens. The repo's num_predict of 8,192 is about six times that, so cut-offs should be rare as long as old reasoning is not carried in the history.
- Sampling: the gpt-oss README recommends temperature 1.0 and top_p 1.0. The Qwen3 README examples use 0.6, top-k 20 and top-p 0.95. I did not see the Qwen3.5 card.
- The teacher is text-only, so it never does Step 5 by eye. Either add item 12, so the traces contain a numeric eye check, or accept that the student learns none. If the student's Ollama build reports vision, it will be offered view_image with no teacher examples of using it. Consider giving the student the same tool set as the teacher when training and evaluating.
- Apply items 1 to 9 before recording traces, so the teacher demonstrates those habits.

**Language.** OpenSCAD for the student (see section 3). Keep the CadQuery branch on the teacher. If you want the student to learn it, make a share of the prompts ask for an editable STEP, and only after item 11.

**Prompts.** Settle the concept in the prompt, or script a second user turn, because Step 1 otherwise ends the turn waiting for a pick. Vary bodies, poses and print cases.

**What the student needs** (from Prompt to Bench §6.4, which fine-tuned Qwen3.5-9B):
- **Failed-then-fixed runs.** Keep teacher runs where a check failed and was then fixed, not only clean runs.
- **A second round on the student's own failures.** Run the student on new prompts, then keep its failed attempts together with the teacher's continuation, giving the student's turns weight 0. Training on its own failed attempts (v9) raised the share of feedback messages that led to a rewrite from 6–15% to 27% and 43%. The Library export already writes weight 0 for turns from an earlier context. Giving weight 0 to turns from a non-target model, instead of dropping the whole run with the "Answered by" filter, would be a change to examples/deerflow-extension-cad-design/deerflow_extension_cad_design/export.py.
- **Short reasoning.** Qwen3.5-9B with thinking on and exactly 8,192 output tokens (your reserve) built a valid part in 5 of 48 and passed 1, with most replies running out of budget or looping. With thinking off it reasoned in code comments. Distil short reasoning, and track the export's cut-off and finished flags per model.
- **Realistic expectations.** Fine-tuned 9Bs built 88 to 99% of first files, but the clean ones passed at most 3 of 16 at one sample. (v3 reached 4, but its training data paraphrased the test tasks.)
- **Verified data, not just more data.** See ScadLM's failed fine-tune in section 2.

**Data handling**
- **Line length.** An exported line opens with about 12K tokens of system prompt and tools; a short run is about 16K, and a long one tens of thousands. Set LLaMA-Factory's cutoff_len (default 2,048) and TRL's max_length (default 1,024) explicitly, or they truncate silently. Long runs exceed a 32K training context, so prefer shorter runs; the loop card and the stop rule help.
- **System prompt.** Keep the brief and the loop card in the exported system message, identical to what the student will see.
- **Leaks.** Check training prompts against evaluation prompts with token Jaccard. In Prompt to Bench a paraphrase leak (56 to 86%) inflated v3's in-family score.
- **Seeds.** Train twice with different seeds before ranking recipes; results moved by up to 3 tasks.

**Evaluation.** Use item 10: the run_bench probe for single-body OpenSCAD skill, and the cadkit-graded loop bench for the real task. The loop bench's expectations double as the acceptance filter for traces.

**Leads to check once Hugging Face and arXiv are reachable (all unverified):**
- **3DCodeVerse** (arXiv 2610.22341): a Qwen3.5-9B fine-tune reportedly reaches 84.9% execution on 3DCodeBench and 90% in OpenSCAD. This comes from secondary summaries, and it measures execution, not correctness.
- **IterCAD** (arXiv 2606.13368): a Qwen3.5-4B student trained on 20K expert and 8K repair trajectories from a Qwen3-VL-235B teacher, with SFT then geometry RL.
- **DeciCAD:** SFT of Qwen3.5-9B CAD policies; its code repository (PhysAGI/PhysCAD) is "Coming Soon".
- **Agent Distillation** (Kang et al., NeurIPS 2025): a general recipe for distilling tool-using agents into 0.5B to 7B students.
- **Hugging Face models:** Max2475/Qwen3.5-9B-OpenSCAD-Instruct (about 139 samples, no eval), coderofpears/cadquery-model, yuvit-batra/qwen2.5-coder-7b-cadquery-gguf and joshuaokolo/C3Dv0.

## 6. What could not be verified, and what was searched

**Searched:**
- About 60 web searches. Topics: CAD SKILL.md files for OpenSCAD, CadQuery, build123d, FreeCAD, Onshape, Fusion 360, KiCad, Blender and slicers; skill registries and awesome lists; MCP servers; local-model reports (Ollama, Qwen, gpt-oss, r/LocalLLaMA, Hacker News); benchmarks (CADGenBench, CADClamp, CADTestBench, BenchCAD, P3D-Bench, CADPrompt); fine-tuned CAD models and CAD-agent distillation.
- About 40 repositories cloned or read on github.com and raw.githubusercontent.com, 8 of them in depth.
- A skeptic pass re-checked the figures against the clones, the CadQuery 2.7.0 source and a local OpenSCAD 2021.01.

**Not reachable from this session:** huggingface.co, arxiv.org, reddit.com, news.ycombinator.com, ollama.com, skills.sh, tessl.io, medium.com and pub.towardsai.net, dev.to, glama.ai, lists.openscad.org, lobehub.com, explainx.ai, qai.io, modelrift.com and api.github.com. These hosts must be allowed in the session's network settings before they can be read. Everything from them is known only from search snippets and was not relied on.

**Unverifiable claims, dropped or flagged:**
- Ratings for the mitsuhiko skill (lobehub 4.7 from 3 reviews, explainx 4.6 from 50, QAI index 56, 574 installs) and the Tessl review. These were the only "well reviewed" signals for any candidate, and they are not used.
- An auto-generated page claiming text-to-cad pairs gpt-oss-120B with a Qwen3-32B small model. The repository has no such config file, so the claim conflicts with the code.
- Text-to-CadQuery's "53% to 85% with execution feedback". Unsupported and dropped; summaries give fine-tuned exact match rising from 58.8% to 69.3%, a different metric.
- Smaller items: ModelRift's "OpenSCAD beats CadQuery"; the CADDesigner build123d result; P3D-Bench's "OpenSCAD is a reliable target" (the paper exists, but I saw no per-format figures); the andrew.ooo and hackaday reviews of text-to-cad; SynapsCAD's aggregator star counts, its "Mid" rating and a Hacker News commenter's idea.
- No independent review was found for any candidate.

**Corrections applied from the skeptic check:**
- **openscad-mcp:** the server instructions are 1,171 characters (not 1,183). The tool schemas have 105 parameters (check 23, render 22, measure 21), not 117 with up to 24.
- **cadkit sweeps** are sampled at discrete steps (up to 360), not continuous, so a clash between samples can be missed.
- **cadkit views** already draws iso, front, right and top views with mm axes. The "six-view grid" idea shrinks to back, left and bottom views plus a text summary. openscad-mcp's "grounded renders" advantage shrinks to its text digest and stated mm per pixel.
- **Prompt to Bench:**
  - The last commit is 22 Oct 2026 in the author's time zone (23 Oct UTC); the deep read's "correction" to 23 Oct was not needed. v0.4.0's own DOI is 10.5281/zenodo.23584112; 23198097 is the concept DOI.
  - Qwen3 8B scored 0 of 16 only with thinking off; with it on, it scored 1.
  - The "12 at the cap" sub-figure for the laptop 9B was not found, so it is dropped.
  - Fine-tuned 9Bs: v3 reached 4 of 16 (leaked data); clean fine-tunes reached at most 3.
  - scadfix's rule list has 30 entries; "32 rules" counts sub-rule names.
  - run_bench.py, scadreport.py and scadfix.py carry no SPDX line.
- **CADClamp:** fable-5.1 scored 0.697 on one attempt, 0.761 after a text-only repair and 0.953 with a four-view render plus overall size.
- **Trivial size differences** (text-to-cad description 506 characters; freecad-ai guidance 3,677 characters) do not change any conclusion.

**Not established by anyone:** how gpt-oss-120B or a Qwen3.5 9B handles the repo's multi-body loop. FORK.md §58 says no live model has run it, and none of the candidates has a published result inside an agent loop on a model of 8B to 20B. Treat every effect estimate above as a guide for what to test first, not a promise.
