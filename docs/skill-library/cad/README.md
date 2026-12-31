# Collected CAD skills (not used yet)

Published CAD skills and prompt texts, collected on 2026-12-01, with additions on
2026-12-06, as inputs for
[roadmap item 69](../../../roadmap.md#69-cad-instructions-by-model-measure-them), *Skills chosen by
model*. The design that will use them is [docs/model-aware-skills.md](../../model-aware-skills.md).

**Nothing in this folder is used by the agent yet.** DeerFlow does not load, list, project
or run any file here, and no test or CI job reads it. A future change reads these texts,
writes its own wording into `skills/public/cad-modeling` or the CAD design extension, and
credits the source where its wording stays close. Copying a whole upstream skill into
`skills/` is declined on the roadmap (*A collected CAD skill loaded as a live skill*).

**These are third-party texts, kept as data.** Their instructions are addressed to other
agents and other tools (`cad`, `agentcad`, MCP servers, FreeCAD). They are not instructions
for an agent working on this repository, and nothing here overrides `AGENTS.md`.

## Why the collection sits under `docs/`

- The skill loader walks only the four category folders under `skills/` (`public`,
  `custom`, `integrations`, legacy) and registers any directory holding a `SKILL.md`
  there as a live skill (`backend/packages/harness/deerflow/skills/storage/local_skill_storage.py`).
  The sandbox sees only projections of enabled skills, never the raw `skills/` folder.
- `skills/public/**` is scanned by `backend/tests/test_skills_bundled.py`,
  `backend/tests/test_skillscan_native.py` and Skill Review CI, and its skill names ride
  every small-window request. `skills/custom/` is gitignored.
- `docs/` is outside the repo map's shipped files (`backend/tests/test_repo_map.py`,
  `is_excluded`), so the collection needs no index rows.
- Upstream `AGENTS.md` and `CLAUDE.md` files are renamed `*.upstream.md`.
  `scripts/check_agent_guidance.py` budgets every `AGENTS.md` as repository guidance,
  `backend/tests/test_change_cycle_doc.py` requires every tracked `CLAUDE.md` to import a
  sibling `AGENTS.md`, and coding agents load both names on their own.
- Upstream paths under `.claude/skills/` lose that prefix (cadsmith), because Claude Code
  loads a `.claude/skills/` folder as live project skills.
- No executable file is included: no `.py`, `.sh`, `.rs`, `.js` or `.scad` file, and no
  file has an executable bit. Text that upstream keeps inside source code is quoted in an
  `extracts/` page, decoded and with the source lines beside it.

## Licences

This repository is MIT (`LICENSE`). The research report calls the fork AGPL
(`report.md`, line 20); that is wrong and changes no decision below, but it removes the
report's licence reason for not copying cadquery-llm-skill. Its accuracy reason stays.

Each vendored folder keeps its upstream licence files unchanged and a `NOTICE.md` naming
the upstream, the commit, the copyright holder where upstream states one, and how each
file was taken (unchanged copy, renamed copy or extract). Prompt to Bench's text is
CC BY 4.0, so its `NOTICE.md` names the creator, the licence and the changes, and any
future wording that stays close to it carries the same credit. An upstream whose licence
cannot be met from its own text, or whose terms would sit badly in an MIT repository, is
listed by link only and nothing of it is copied. SolidCraft's separate brand licence covers
only its name, logo and icons; none of them is copied, so its `NOTICE.md` explains why that
licence file is absent.

## Vendored (13)

Sizes count the instruction files only, without licence and notice files; tokens are
characters / 4, as in the report, not a tokenizer count. "Feeds" names the part of item
69 the text informs; the variant names are defined in the design doc.

| Name | Upstream at the pinned commit | Licence | Why vendored | Files | Size | CAD language | Target models | Report verdict | Feeds |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [openscad-mcp](openscad-mcp/) | [RobertCoop/openscad-mcp @ `bde0b238c29c`](https://github.com/RobertCoop/openscad-mcp/tree/bde0b238c29c45408fef6f54aae7a1a14d5b64ee) | MIT | Permissive; its two tool-independent texts are the closest published loop card and syntax card | `skills/openscad-design/SKILL.md`, `AGENTS.upstream.md`, 2 extracts of `src/openscad_mcp/reference.py` (conventions brief, cheatsheet) | 28,633 B, ~7.2K | OpenSCAD (BOSL2 when installed) | Claude Code and other MCP clients; no local-model mention | Adopt ideas; not the MCP runtime, which runs OpenSCAD on the Gateway host | The loop card and the "OpenSCAD is not Python" card (recs 2, 3); its design loop shapes `extended`'s reading line; its scorers and paired sign test shape the bench |
| [cadquery-llm-skill](cadquery-llm-skill/) | [jmwright/cadquery-llm-skill @ `270c94be1289`](https://github.com/jmwright/cadquery-llm-skill/tree/270c94be12897eea3fbfa450be43d1803a67cca7) | Apache-2.0 | Permissive; **reference only**, because the report counts at least 8 API errors against CadQuery 2.7.0 | `SKILL.md` (no frontmatter), 4 concept pages, 2 pattern pages, the Ollama `Modelfile` (text) | 57,346 B, ~14.3K | CadQuery 2.x | Claude Code; the Modelfile targets qwen2.5-coder:14b | Adopt ideas; write our own page | Facts for the new `references/cadquery.md` (rec 11), each re-checked against CadQuery 2.7.0 |
| [prompt-to-bench](prompt-to-bench/) | [ATinyGreenCell/prompt-to-bench @ `fc460a4a2f57`](https://github.com/ATinyGreenCell/prompt-to-bench/tree/fc460a4a2f57e956f2790888c7e7c7ec5bc1dc43) | CC BY 4.0 (text), MIT (code) | The only texts with a measured effect on the owner's local models (stock Qwen3.5-9B; gpt-oss-120b) | 4 system prompts (`bench/prompts/`), `tutorial/claude-code/CLAUDE.upstream.md`, 1 extract of `bench/run_bench.py` (repair feedback) | 19,180 B, ~4.8K | OpenSCAD, single body, built-ins only | Open models on Ollama (Qwen3.5 9B, gpt-oss-120b and others) and Claude | Adopt ideas; use it as a probe | The not-Python card (rec 2), the worked example (rec 7), the fix-loop wording (rec 6) and the loop card; its `run_bench.py` is the outside probe (E3), run from upstream, never vendored |
| [mitsuhiko-openscad](mitsuhiko-openscad/) | [mitsuhiko/agent-stuff `skills/openscad` @ `0865c849befd`](https://github.com/mitsuhiko/agent-stuff/tree/0865c849befd2021490679f96a8dee58c84ac857/skills/openscad) | Apache-2.0 | Permissive and short | `skills/openscad/SKILL.md` (its `tools/*.sh` are not included) | 6,315 B, ~1.6K | OpenSCAD, single body | Pi agent on macOS with a vision model | Adopt ideas; not its mandatory visual gate | `extended`'s optional look at `views/shaded.png`, never a required gate |
| [text-to-cad](text-to-cad/) | [earthtojake/text-to-cad @ `bc9d27d8b271`](https://github.com/earthtojake/text-to-cad/tree/bc9d27d8b271c797c9d3d3ede56ddbca1eb0cd24) | MIT | Permissive; the most-used CAD skill, kept whole so its review order can be read in place | `skills/cad/SKILL.md` and its 16 reference pages | 192,668 B, ~48.2K | build123d 0.13 and its own `cad` API | Frontier coding agents (Claude Code, Codex) | Adopt ideas; not the runtime (750 MB download, telemetry on, OCCT 8) | `model-contract` feeds rec 5 (sizes against requirements); `inspection-and-validation` and `snapshot-review` feed `extended`'s review order; `manufacturing-printing` feeds rec 13's `fdm.md` additions. Its CLI is never run |
| [synaps-cad](synaps-cad/) | [ierror/synaps-cad @ `a63c4c95fade`](https://github.com/ierror/synaps-cad/tree/a63c4c95fade75b63b010c614abe8f1d5eeba950) (now shown as timschmidt/synaps-cad, same commit) | MIT OR Apache-2.0 | Permissive; a short prompt written for Ollama among other providers | 2 extracts of `src/plugins/ai_chat.rs` (system prompt, verification prompt) | 12,290 B, ~3.1K | OpenSCAD through its own partial compiler | 11 provider adapters, Ollama included | Adopt ideas; not its temperature 0.1 | The per-round checklist shape of the loop card; evidence that a short prompt with no tool calls suits local models |
| [agentcad-skill](agentcad-skill/) | [jdilla1277/agentcad-skill @ `9d035f23983f`](https://github.com/jdilla1277/agentcad-skill/tree/9d035f23983fb023250a9f50a08c5527c428e698) | Apache-2.0 | Permissive; **reference only**, because it requires `pip install agentcad` | `SKILL.md` | 30,969 B, ~7.7K | build123d (CadQuery optional) | Coding agents via skills.sh and ClawHub; no model named | Set aside: 7.7K tokens, no evals | Ideas for `extended` only |
| [thegyam-cad-agent](thegyam-cad-agent/) | [TheGyam/cad-agent @ `48c768feeb40`](https://github.com/TheGyam/cad-agent/tree/48c768feeb40ebc7ffc8921f2e3f571553a9f709) | MIT | Permissive; **the best local-model evidence found**: a ~500-token guide measured on gpt-oss-120b, 59% → 76% (p = 0.003), and 47% → 75% on parts written after it | `README.md` (the benchmark), 2 extracts of `agent/*.py` (system prompt and three guide versions; tool, feedback and checker hints) | 40,924 B, ~10.1K (guide v1 alone ~0.5K) | CadQuery 2.x, one solid | `openai/gpt-oss-120b` on Groq, the only model tested | Not in the report; ideas adopted in the 2026-12-06 skill pass | Hole requirements in `spec.json`, shell locations in render output, a round worked example; evidence that a small-window guide stays short and example-led (below) |
| [solidcraft](solidcraft/) | [tangency-labs/solidcraft `skills/` @ `73af38a98a49`](https://github.com/tangency-labs/solidcraft/tree/73af38a98a4942934a17dae122b1163a33d93758/skills) | MIT OR Apache-2.0 (brand licence not applicable: no name, logo or icon copied) | Permissive; its checking and editing skills say how to prove a parametric part over its whole parameter range, which no other entry does | `skills/README.md`, 7 `SKILL.md` (modeling, editing, checking, mechanisms, sheetmetal, reporting, plugins) and 5 reference pages incl. `reference/porting.md`; not its scripts or templates | 152,451 B, ~38.1K | SolidCraft's JSON command API over MCP | Claude Code and other MCP clients, SolidCraft's own chat; no model named | Not in the report; ideas adopted in the 2026-12-06 skill pass | Parameter ranges tested at both ends, whole-number counts, expected volume change |
| [openscad-cad-skills](openscad-cad-skills/) | [Altern92/openscad-cad-skills @ `8d1a6a0d00c7`](https://github.com/Altern92/openscad-cad-skills/tree/8d1a6a0d00c7a7e50516d36b3c386c89e684528e) | MIT | Permissive; frozen upstream (its successor `scad-rust` is not reviewed); the longest list of declared expectations a checker enforces | 3 `SKILL.md` (openscad-cad, openscad-organic, scad-modeler), 18 reference pages, `references/retrieval.md`; not its scripts | 377,286 B, ~93.7K | OpenSCAD (BOSL2) | Claude Code; its agent eval used Claude Sonnet | Not in the report; ideas adopted in the 2026-12-06 skill pass | Hole requirements (`EXPECTED_HOLE`), a gap range per pair (`min_gap_mm`/`max_gap_mm`); ideas for `extended` |
| [pthompson-openscad-skill](pthompson-openscad-skill/) | [pthompson8594/openscad-skill @ `bda21f810b1b`](https://github.com/pthompson8594/openscad-skill/tree/bda21f810b1b1398250f313a83f1ea10188e6f5b) | MIT | Permissive; numbers before pixels, with reference parts and per-pair checks | `openscad/SKILL.md`, `openscad/reference/cheatsheet.md`; not its scripts or libraries | 41,115 B, ~10.2K | OpenSCAD 2025 with Manifold | Claude apps with code execution, Claude Code | Not in the report; ideas adopted in the 2026-12-06 skill pass | `ref_` keep-out bodies (its `hw_` parts), a gap range per pair |
| [cadsmith](cadsmith/) | [JonFermin/cadsmith `make-mechanism` @ `00c334dd4202`](https://github.com/JonFermin/cadsmith/tree/00c334dd4202116091e2cca75296333757947366/.claude/skills/make-mechanism) | MIT | Permissive; the only mechanism skill with a joints, studies and targets API and a 10-line summary | `make-mechanism/SKILL.md`, `make-mechanism/references/mech-api.md` (moved out of `.claude/skills/`); not its code | 40,233 B, ~10.0K | build123d with its own `mech` framework | Claude Code; no model named | Not in the report; reference only | Ideas for `extended`'s mechanism checks; backs the gap range per pair (`allow_contact` depth) |
| [openscad-part-design](openscad-part-design/) | [nneves/openscad-part-design @ `ff6a0fadff26`](https://github.com/nneves/openscad-part-design/tree/ff6a0fadff265595fbdad7f9de3233da78798d2a) | MIT | Permissive; a short brief-to-print loop with keep-out solids and a stored printer profile | `openscad-part-design/SKILL.md` and its 5 reference pages; not its template or evals | 34,520 B, ~8.6K | OpenSCAD, through an OpenSCAD MCP server or the CLI | Claude Code | Not in the report; ideas adopted in the 2026-12-06 skill pass | `ref_` keep-out bodies (cable, plug, fingers) |

### What cad-agent measured

It is the only collected source with a controlled result on an open-weight model, and its
README gives the logs behind each number. On `openai/gpt-oss-120b`, 30 specs, three runs per
condition, paired exact McNemar tests:

- The ~500-token guide raised the pass rate from 59% to 76% (p = 0.003) and first-attempt
  passes from 13% to 39%. On 12 parts written after the guide it went from 47% to 75%.
- A wrong hole count was the most frequent remaining failure, with and without the guide.
- All four of guide v1's examples were boxes, so the model built round flanges as square
  blocks. Guide v2 added one round-part note and one tested round example: 81% against 53%
  without help, and 6 of 6 round flanges against 1 of 6.
- Self-written lesson memory did not help (47% against 59%, not significant), and wrong
  lessons passed its filter.
- Longer prompts went with more rejected tool calls: four or more lessons took malformed
  calls from 5% to 21–32%, the guide to 12–14%. Guide v3's two extra notes cost a third more
  tokens and the model ignored them.

The manifest's notes cite the README line behind each figure.

## Link only (10)

Nothing of these is in the repository. Sizes were measured on clones at the commits named.

| Name | Upstream at the pinned commit | Licence | Why link only | Files (upstream) | Size | CAD language | Target models | Report verdict | Feeds |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| freecad-ai | [ghbalf/freecad-ai @ `64d53074d3d2`](https://github.com/ghbalf/freecad-ai/tree/64d53074d3d201d7d93737bf56fd05272fcfd365) | LGPL-2.1 (code), CC0 (icons); the skill texts are named by neither | LGPL-2.1 is the only grant that could cover the texts; a copy would stay LGPL inside an MIT repository, with dated change notices on every edit | 9 `skills/*/SKILL.md` recipes, `freecad_ai/core/system_prompt.py` | 57,854 B, ~14.4K | FreeCAD tool calls with JSON arguments; FreeCAD Python as fallback | Ollama and 26 other providers | Adopt ideas; copy nothing | rec 8's "one command per step" style, as an idea; its changelog holds the only Qwen 27B evidence (qwen3.8 27B, tool choice only) |
| flowful cad-skill | [flowful-ai/cad-skill @ `ebc80490a67b`](https://github.com/flowful-ai/cad-skill/tree/ebc80490a67b566b30c4a22407acd9f569650958) | PolyForm Noncommercial 1.0.0 | Noncommercial only, which an MIT repository cannot pass on | `SKILL.md`, `design-review.md` | 33,721 B, ~8.4K | CadQuery | Claude Code | Ideas only; copy nothing | Ideas for `extended` only |
| andreahaku openscad_claude_skill | [andreahaku/openscad_claude_skill @ `3483e23dd4c5`](https://github.com/andreahaku/openscad_claude_skill/tree/3483e23dd4c5b41144ba69dac13d7b56ecdf0c0c) | "MIT" in its README only; no licence file, no copyright line | The MIT condition (keep the copyright and permission notice) cannot be met from upstream text. It becomes vendorable if upstream adds a licence file | `SKILL.md` (48 KB, 8 modes), 2 reference pages | 65,196 B, ~16.2K | OpenSCAD | Claude Code | Set aside: does not fit a 32K window; self-reported evals | Ideas for `extended`; the window objection does not apply to the cloud models. Vendoring is an open decision |
| ModelRift openscad-skill | [ModelRift/openscad-skill @ `b0f0c041cec6`](https://github.com/ModelRift/openscad-skill/tree/b0f0c041cec60af7e7e62f5694e5e05d16e1eed4) | None stated | All rights reserved by default | `SKILL.md` | 13,375 B, ~3.3K | OpenSCAD 2026.x snapshot | Gemini / Antigravity, Codex | Set aside: own benchmark only, targets Gemini | Nothing |
| rahutchinson 3d-modeling-skill | [rahutchinson/3d-modeling-skill @ `0c65cdc52688`](https://github.com/rahutchinson/3d-modeling-skill/tree/0c65cdc5268881bd11d8cd35548d0f222d3395d3) | MIT | Vendorable, but it adds one idea, a coupon or gauge sweep before a long print (`references/test-first.md`), which the fork's design page already has (a joint cut out as a short test print, one dimension tried side by side) | `SKILL.md`, 10 reference pages | 82,041 B, ~20.4K | build123d to STEP, or OpenSCAD | Claude Code | Not in the report; link only, nothing new | Nothing |
| thalisantunes 3d-print-gate | [thalisantunes/mcp-openscad `skills/3d-print-gate` @ `5cd8e5034961`](https://github.com/thalisantunes/mcp-openscad/tree/5cd8e5034961f8f2e62058e967ffa40e3ded4f6b/skills/3d-print-gate) | MIT | Thin: a pre-slicing checklist for its server's own mesh tools with fixed thresholds that the fork's checks already cover | `skills/3d-print-gate/SKILL.md` | 5,917 B, ~1.5K | OpenSCAD and STL | MCP clients of its server | Not in the report; link only, thin | Nothing |
| clawd-maf cad-agent | [clawd-maf/cad-agent @ `5bbf71687012`](https://github.com/clawd-maf/cad-agent/tree/5bbf716870128af0e6e1ac49fff6a315e79a417a) | PolyForm Small Business 1.0.0 plus a Perimeter restriction | Not open source: only for organisations under 100 people and USD 1M revenue, and never for a competing product | `SKILL.md` | 5,789 B, ~1.4K | build123d in a rendering container | Any agent; no model named | Not in the report; copy nothing | Nothing |
| jonnyk2 forge-cad | [jonnyk2/forge-cad @ `363e78ef2a46`](https://github.com/jonnyk2/forge-cad/tree/363e78ef2a46483482df90c6f7af2d12a20148f7) | None stated | No licence file or statement anywhere, so all rights are reserved by default | `docs/WRITING_PARTS.md` (sent as the system prompt), `forge/ai.py:46-59` | 7,688 B, ~1.9K | Forge's own Python part API | Claude via the Anthropic API | Not in the report; copy nothing | Nothing |
| open-replicator | [JimmyPang02/open-replicator @ `18436cc9e77f`](https://github.com/JimmyPang02/open-replicator/tree/18436cc9e77f1dd8376f7b67266d796ff490f039) | MIT for its own skills; none for `reference/replicator-original/` | Its skills point into `reference/replicator-original/`, about 120 texts copied verbatim from a proprietary tool that ship without a licence (its README, lines 82 and 88-90) | 5 `skills/replicator-*/SKILL.md` | 23,368 B, ~5.8K | build123d, tscircuit | Cursor agents | Not in the report; copy nothing | Nothing |
| dawiddutoit custom-claude | [dawiddutoit/custom-claude @ `17b45a90a696`](https://github.com/dawiddutoit/custom-claude/tree/17b45a90a69608ebd6630d865da20711cf432013) | "MIT" in its README only; no licence file, no copyright line | As andreahaku: the MIT condition cannot be met from upstream text. It becomes vendorable if upstream adds a licence file | 5 OpenSCAD skills (`SKILL.md` and reference pages) in a large personal collection | 134,861 B, ~33.5K | OpenSCAD | Claude Code | Not in the report; link only | Nothing |

## Upstream changes since the pinned commits

Three collected upstreams have newer commits than the ones pinned here, checked on
2026-12-06. None changes anything this collection uses, so none is re-vendored and the pins
stay:

- text-to-cad at `93bdb1a`: a version bump and a `CAD_PRINTER` note.
- agentcad-skill at `2b44ac5`: experimental flags and an MCP viewer section.
- freecad-ai at `24673da`: code only.

## Other files

- `MANIFEST.json` holds the same facts in machine-readable form: per file its upstream
  path, bytes, approximate tokens and SHA-256, plus each upstream's notes. For the
  2026-12-06 additions the notes cite the upstream file and line each adopted idea came
  from.
- `report.md` is the research report of 2026-12-01 that judged these candidates against
  `skills/public/cad-modeling`. Lines 1–324 are committed unchanged, so the manifest's
  `report.md:N` citations point at the lines they name (the highest is 320). The five lines
  after the "Not established by anyone" paragraph were cut: a pointer to the research
  session's scratch notes, which are not in the repository, and a note from the research
  agent to its caller saying the report had not been saved, which is false here. Its
  recommendations 1–13 are what item 69's shared skill pass adopts. One of its statements is
  superseded: the fork is MIT, not AGPL (line 20).

## Checking the collection

Every vendored file and licence file matches its manifest hash, and nothing is executable:

```bash
cd docs/skill-library/cad
python3 -I -c 'import hashlib,json,os
m=json.load(open("MANIFEST.json"))
bad=[os.path.join(u["name"],f["path"]) for u in m["upstreams"] if u["vendored"]
     for f in u["files"]+u["license_files"]
     if hashlib.sha256(open(os.path.join(u["name"],f["path"]),"rb").read()).hexdigest()!=f["sha256"]]
print("mismatched:",bad or "none")'
find . -type f -perm /111
```

To refresh an upstream, clone it at a new commit into an empty scratch folder, copy only
instruction text and licence files, rename any `AGENTS.md`, `CLAUDE.md` or `GEMINI.md`,
and update its `NOTICE.md`, this table and `MANIFEST.json` together.
