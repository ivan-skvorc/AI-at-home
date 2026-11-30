# Fork Notes — `deer-flow-2-local`

> **Vibe-coded disclaimer.** This fork was put together with heavy LLM assistance and only light human review. The two added features have been smoke-tested but not stress-tested. Treat this as a personal-use scratchpad, not production-grade work. Upstream is the source of truth for everything else: <https://github.com/bytedance/deer-flow>.

## How to use this file

**Making a change? Run the procedure in [`change_cycle.md`](change_cycle.md).**
That file is the *order of operations* at three levels — map the changed files
to features through [`docs/repo-map/`](docs/repo-map/index.md), test them,
maintain the checklist rows below, decide on the audit, and open and merge the
PR. It applies automatically to every coding-agent change request ("run
change_cycle.md level 1"). This file stays the *material*: the checks
themselves, and why each one exists.

**This file is the fork's checklist, not its brochure.** Two things are asked of
anyone — human or coding agent — who adds a feature, changes one, or merges
upstream into this fork, and both live in the two sections directly below. The
first is always due; the second is a **decision**, and usually the answer is no:

1. **Run the checks.** [Post-sync feature checklist](#post-sync-feature-checklist)
   is the list: the mechanical gates first, then one row per fork feature naming
   the exact command that proves that feature survived. Run the whole thing on
   every upstream merge or broad change; on a scoped PR, run the relevant gates
   and rows as change_cycle.md's level selects, without repeating tests already
   covered by a selected suite. What
   a _new_ feature has to ship alongside its code — README section, checklist
   row, `AGENTS.md` entry, changelog line, tests — is spelled out in
   [Adding a new fork feature](#adding-a-new-fork-feature--what-to-write-and-where).
2. **Run the model audit only when it is asked for.**
   [The model bundle and its audit](#the-model-bundle-and-its-audit) keeps the
   shipped roster honest — no retired or invented slugs, settings that match the
   model family, prices that match the provider's own page, the two-ways-in
   shape — but it is **opt-in, not part of a sync**. The manual pass means
   reading a dozen provider pages, and a roster nothing has happened to comes
   back identical, so running it by reflex spends real time and tokens to
   confirm what the last pass already said. Run it when the user asks for one.
   Bundle changes or drift from the weekly `model-audit` job merit a recommendation
   to request an audit, rather than starting one automatically. Otherwise check
   [`docs/model-audit-log.md`](docs/model-audit-log.md) for when it last ran,
   say so, and move on. change_cycle.md's *Model audit* section owns the trigger.

**The checklist is only true if you maintain it.** A silent risk uncovered by
either the gates or a feature row is a risk the next sync cannot verify, and a
row whose test no longer exists reads green and checks nothing. So:
**Add a row for a silent post-sync risk not already covered by the mechanical
gates; remove a feature's row when the feature is removed.** If a check stops being
the right one, replace it; if it stops being needed, delete it. Treat the table as code that happens to
be prose. Review the underlying tests too (change_cycle.md, *Every level* step 4);
removing a checklist row alone does not remove a redundant or obsolete test.
Sweep for rows whose test is gone on every change to the table — any path it
prints is a row to fix or delete:

```bash
# Rows quote paths relative to backend/ or frontend/ as often as from the root.
grep -oE '(backend/|frontend/)?tests/[A-Za-z0-9_/.-]+\.(py|ts|tsx)' FORK.md | sort -u \
  | while read -r p; do [ -f "$p" ] || [ -f "backend/$p" ] || [ -f "frontend/$p" ] || echo "MISSING: $p"; done
```

**Where the depth goes.** The row itself stays in this file:
`scripts/upstream_sync.py` parses that table into every auto-generated sync PR, so
a row that moves elsewhere silently disappears from the list meant to prove the
fork still works. Everything _behind_ the row can move. Keep a row to the
feature's name, the command, and the one or two asserts that are silent when
broken; when it needs more than that, put the depth in its own file — or in the
nearest `AGENTS.md`, for what an agent needs before editing the code — and link
it from the row. There is a hard budget forcing this rather than a preference:
the rendered PR body is clamped at 65,000 characters against GitHub's 65,536
limit and already overflows it, so the checklist's tail is truncated out of every
sync PR. `test_the_body_stays_within_github_limits` measures the body *after*
that clamp and cannot catch it. Measure what a row costs before adding one,
and shorten an existing row to pay for it:

```bash
python3 -c "
import importlib.util, sys, pathlib
spec = importlib.util.spec_from_file_location('us', 'scripts/upstream_sync.py')
m = importlib.util.module_from_spec(spec); sys.modules['us'] = m; spec.loader.exec_module(m)
c = m.parse_post_sync_checklist(pathlib.Path('FORK.md').read_text(encoding='utf-8'))
b = m.render_pr_body(checklist=c, gates={}, conflicts=[], upstream_sha='x', commit_count=1)
print(len(b), 'chars; truncated:', 'truncated; see FORK.md' in b)"
```

**Everything after the audit is reference.** [What this fork adds](#what-this-fork-adds)
(the numbered `### N.` sections) records _why_ each feature is shaped the way it is and which properties
a refactor must not "simplify" away; the sections after it cover setup, cost,
Tailscale, and troubleshooting. Read them when a check fails and you need to know
what the check was defending.

## Upstream sync

Pull upstream changes into this fork with:

```bash
git fetch upstream
git merge upstream/main      # merge, not rebase — see below
```

The fork's added files (`scripts/sync-ollama-models.py`, `scripts/sync-api-key-models.py`, `scripts/ensure_camoufox.py`, the input-box dropdown JSX, the `suggestions-settings-page.tsx` + its `settings-dialog.tsx` section, the task_tool.py override) are unlikely to conflict with upstream changes since they're either new files or additive blocks on stable anchors. The launch-script hooks (Ollama sync + API-key model auto-config + Camoufox fetch in `scripts/serve.sh`, `scripts/docker.sh`, `scripts/deploy.sh`, `docker/dev-entrypoint.sh`, `backend/Dockerfile`) are additive blocks on stable anchors. The auto-config's model definitions live in `config.example.yaml` (the `auto-model-config` marker blocks) and `scripts/wizard/providers.py`; if upstream restructures `task_tool.py`, `input-box.tsx`, or those launch scripts, expect a small merge.

**Merge, not rebase.** This is a long-lived, published fork whose `main` carries its own merge commits and merged PRs, so a sync is a `git merge upstream/main` — never a rebase, which would rewrite that public history, orphan the merged-PR refs, and force every overlapping-file conflict to be re-resolved commit-by-commit. Merge resolves each conflict once and keeps a clean "fork vs. upstream" audit trail.

**Three collision shapes a merge produces that no gate names for you.** They are
recorded here rather than as checklist rows because the table is over budget (see
[How to use this file](#how-to-use-this-file)) and because two of the three fail loudly
once you know to look. The 2026-09-09 sync hit all three at once:

- **Two Alembic revisions claiming the same parent.** The fork's
  `0019_runs_pricing_snapshot` (§17) and upstream's `0019_projects` both descend from
  `0018_oauth_identity_pg_partial`, so the merged tree had **two heads** and
  `alembic upgrade head` refuses to run against more than one — the Gateway's schema
  bootstrap fails before a request is served. The fix is a **no-op merge revision**
  (`0022_merge_pricing_projects`) naming both as parents, never a re-parenting of either
  branch: a database already stamped at one branch's tip would then read as being *at
  head* with the other branch's tables never created, and that is a wrong schema that
  fails silently until a query hits it. Expect this on every sync where both sides ship a
  migration — **and again whenever upstream extends a revision a merge point already
  claimed**: the 2026-09-12 sync grew `0019_thread_incarnations` →
  `0022_scheduled_occurrence_seq` off `0021_batch_acceptance`, splitting the tree a second
  time, and the answer was a second merge revision (`0023_merge_pricing_scheduler`), not a
  re-parent. The 2026-10-05 sync did it a fourth time (`0027_notification_deliveries` →
  `0030_notification_claim_tokens` off `0026`, joined by `0031_merge_prefs_notifications`) and
  added a trap of its own: the merge id is the one the fork names, and Postgres stores it in a
  `VARCHAR(32)` that SQLite never checks — the first-choice name was 36 characters, so every
  test passed and the first Postgres boot would have failed stamping head
  (`test_migration_merge_points.py::test_every_revision_id_fits_postgres_version_column`). The
  2026-10-10 sync made it five (`0031_scheduled_streak_boundary` → `0037` off `0030`, joined by
  `0038_merge_prefs_summaries`); upstream's per-revision tests pin *their* head, so each one is
  adapted to the merged head and re-upgrades through alembic after a mid-tree downgrade. The
  2026-10-22 sync made it seven (`0044_channel_runtime_configs` → `0047` off `0043`, joined by
  `0048_merge_prefs_oauth_tokens`), and the 2026-10-29 sync eight (`0048_extension_execution_leases`
  off `0047`, joined by `0049_merge_prefs_ext_leases`). The 2026-11-03 sync made it nine:
  upstream grew `0049_run_inputs` and `0049_run_producer_fencing` off `0048` and joined them at
  `0051_merge_run_inputs_fencing`, so the fork's head and that tip were two heads again, rejoined
  by `0052_merge_prefs_run_inputs`. The 2026-11-10 sync made it ten (`0052_batch_continuation` off
  `0051`, joined by `0053_merge_prefs_batch_cont`), and the 2026-11-13 sync eleven
  (`0053_tool_approvals` → `0054_project_memory` off `0052_batch_continuation`, joined by
  `0055_merge_prefs_project_mem`), and the 2026-11-15 sync twelve (`0055_thread_shares` off
  `0054_project_memory`, joined by `0056_merge_prefs_thread_shares`). The folder ledger (§54)
  then put a second fork revision, `0057_folder_ledger`, on top of that merge: it is the fork's
  head, so the next merge point names it as the fork parent, and an upstream `0057_*` is a
  sibling to join, not a conflict to renumber. The depth is in
  [`persistence/migrations/FORK_NOTES.md`](backend/packages/harness/deerflow/persistence/migrations/FORK_NOTES.md).
- **Both sides adding a function of the same name to the same module.** Git merges two
  non-overlapping additions cleanly, so `frontend/src/core/threads/api.ts` came out of
  this sync with two exported `createThread`s of different signatures. TypeScript catches
  it — but only the *duplicate*, not the resolution: unifying them is where a field
  quietly stops reaching the wire, which is why the unified shape is pinned by
  `frontend/tests/unit/core/threads/api.test.ts`.
- **Upstream starting to depend on a field the fork's _test fixture_ had been
  faking.** The 2026-09-12 sync's new ordering repair
  (`frontend/src/core/threads/message-order.ts` + `restoreLocalTurnMessageOrder`)
  reads `run_id` to tell the current turn's steps from earlier ones. The e2e mock
  had always stamped one `run_id` per *thread*; the real feed stamps one per
  *turn*. No conflict, no unit-test failure — and Gaslight mode's prompt-edit
  replay (§18) started rendering a branched thread's inherited answer **below**
  the turn replayed into it, which silently removes the version switcher. Two
  lessons, in order of how much time they save: **the mock is part of the
  contract**, so when a merge makes one spec fail, ask whether the fixture models
  what the backend actually sends before reading the product as broken; and
  compare against `origin/main` on the same commit **and the same browser build**
  before calling anything a regression. `git grep -n run_id
  frontend/tests/e2e/utils/mock-api.ts` is the check.
- **Upstream adding a `config.example.yaml` field without bumping `config_version`.**
  Upstream adds sections without bumping it, so the new keys never reach an existing
  `config.yaml` and the feature is simply absent for everyone who already installed.
  `make config-upgrade` says so in words; bump `config_version` in the example **and both
  chart copies**, then re-run it. The same holds when upstream *does* bump, to a number the fork
  has already passed: the 2026-10-22 sync's `sandbox.prewarm` arrived as upstream's 61 against
  the fork's 62, and the fork went to 63.
- **Upstream shipping a config-upgrade migration under its own version number.** The
  fork's `config_version` runs ahead of upstream's, so fork configs were stamped past
  upstream's number before upstream reached it, and a migration ported under that key
  never runs for them. Port it under the fork's *next* version: the 2026-09-26 sync's
  `pii_redaction.token_secret` generator is upstream's 47 and the fork's 58, pinned by
  `test_config_upgrade_script.py::TestMigrations::test_a_fork_stamped_config_with_redaction_on_gets_a_token_secret`.
- **Upstream putting `uv run` back into a script the fork keeps uv-free.** The 2026-09-29
  sync's #5991 made `config-upgrade.sh` ask the harness resolver through `uv run python -c`.
  It merged with no conflict, and a Docker-only host (no uv) would have failed
  `make config-upgrade` before it started; only
  `test_backend_python_fallback.py::test_the_make_targets_route_through_the_helper` said so.
  Keep upstream's intent (upgrade the file the Gateway loads), not its transport: the lookup
  is `config_upgrade.py --print-config-path` through `backend-python.sh`, with the resolver's
  order copied by hand for a host without the harness
  (`test_config_upgrade_script.py::TestResolveConfigPath`). Upstream's end-to-end tests copy
  the two delegate scripts into their throwaway checkout.
- **Upstream starting to bill something the fork already bills.** The 2026-10-05 sync's
  #6229 hands `evaluate_goal_completion` a `usage_callback` that lands the goal check's
  tokens in the run's own `token_usage_by_model` — the call §7's aux counter already
  recorded. No conflict and no failing test, just a header that counts the check twice. The
  fork now records the aux row only when no callback is passed
  (`test_aux_usage_wiring.py::test_goal_evaluator_billed_by_the_run_journal_is_not_also_aux_usage`).
  On any sync that touches token accounting, grep the new sinks against `CHAT_AUX_CATEGORIES`.
- **Upstream adding a control to a row the fork has already filled.** The fork's composer
  carries Dictate and the internet switch beside upstream's tools, so the left tool row ran
  within ~35px of its width with a side chat open. The 2026-10-05 sync's `@` button (#6063)
  wrapped "Reasoning Effort: Medium" onto a second line, and only
  `sidecar-chat.spec.ts`'s equal-height assert noticed. The trigger now drops its text
  prefix below a 40rem `@container/composer-footer` (the accessible name keeps it). When an
  upstream sync adds a composer button, run that spec, not just the unit suite.
- **Upstream starting to police a command the fork runs.** The 2026-10-10 sync's #6436
  recycles a sandbox, instead of parking it warm, after any shell command whose outcome is
  unknown, and its lark-broker tests assert that acquiring a sandbox runs no command. The fork
  installs a git credential helper in every freshly created sandbox (*Full sandbox runs*), so a
  transport failure on that best-effort setup now quarantines the container (correct, and kept),
  and the broker tests see one command. They are adapted to allow exactly
  `git_credentials.build_setup_command()` and nothing else
  (`test_aio_sandbox_provider.py::test_probe_recovery_cannot_readmit_non_broker_generation`).
- **Upstream folding a function the fork extended into a new shape.** The 2026-11-10 sync's
  #7950 rewrote `get_available_tools`' chain of list filters as one `_select_tool_configs`
  pass. The fork's internet switch (§27) and Grok-feature gate (§43) lived in the old chain,
  so the conflict offered upstream's loop without them; they are predicates in that pass now
  (`test_internet_toggle.py`, `test_grok_features.py`). Taking either side whole drops one.
- **Upstream changing a function the fork replaced.** Gaslight mode (§18) replaced upstream's
  `getLatestEditableTurn` with per-turn edit points, so the 2026-10-10 sync's "a scheduled
  launch's prompt is not editable" rule arrived as a conflict inside a function the fork no longer
  has. It is ported into `getHumanTurnEditPoints` (editable `false`, anchor kept), and upstream's
  tests are rewritten against the fork's API rather than dropped (`utils.test.ts`,
  `message-list-scheduled.dom.test.tsx`).
- **Upstream changing a contract the fork builds on, with no conflict.** The 2026-10-17 sync
  hit three. #6898 made `CodexChatModel` pass `tool_choice` to `_call_codex_api`, which the
  fork's ChatGPT-subscription subclass overrides with the old signature: every subscription
  call raised `TypeError`, and only `test_subscription_providers.py` noticed (the override now
  accepts it and keeps it off its allowlisted payload). #6645 made Tavily return a format
  error as a string, where the fork's web_search dispatcher falls back only on a raise
  (`test_web_search_dispatcher.py::test_a_malformed_tavily_reply_raises_on_the_dispatcher_path`).
  #6863 routes gpt-6 through the Responses API but skips any entry with a `base_url`, which
  every home-block entry has (`test_config_integrity.py::TestBundledGpt6Routing`). On each
  sync, grep upstream's diff for signatures of methods the fork overrides, and for return
  shapes the fork's wrappers branch on.
- **Upstream editing reference text the fork split into a sibling doc.** `CHAIN.md`,
  `DATA_FLOW.md`, `AUTHORIZATION.md`, `RUNTIME.md` and (since 2026-10-17)
  `artifacts/DELIMITED_PREVIEW.md` hold text upstream still keeps inline in the
  `AGENTS.md` beside them, and (since 2026-10-29) `scripts/STATIC_ANALYSIS.md` likewise, so
  upstream's edits arrive as a conflict in the pointer file. Taking
  either side loses them. Port them into the sibling with a three-way `git merge-file`
  (sibling, base section, upstream section), then keep the pointer. The 2026-09-29 sync also
  found a duplicate block that an earlier sync had left in `CHAIN.md`: count the numbered
  entries against upstream's. The 2026-10-22 sync renumbered all of them (upstream retired
  `SkillToolPolicyMiddleware` with allowed-tools enforcement), so `git merge-file` reported
  every later entry as a conflict: keep the fork's wording under upstream's number.
- **Upstream giving a key the fork already sends a stricter meaning.** The fork's Ultra-mode
  subagent dropdown (§3) sends `subagent_model_name` on every run; the 2026-10-22 sync's
  #7249 made the same key a run-only child-model choice that the lead agent **rejects** without
  subagents. No conflict and no failing test, and every Pro or Flash turn in a thread that had
  once picked a subagent model would have failed — as would every turn of a hard-deny Custom
  Agent (`allowed_subagents: []`) or a thread whose picked model has left `config.yaml`. The Web
  UI now sends it only on a run that can delegate, a one-run choice beats the dropdown
  (`run-context.test.ts`), the lead-agent factory drops a value that cannot apply instead of
  failing the run (`test_lead_agent_model_resolution.py::test_hard_deny_drops_a_persisted_subagent_model_instead_of_failing`),
  `task(model=...)` now clears the same `model:use` gate as `model_name`, and upstream's
  `task(model_name=...)` stands the cost-aware router (§15) down like the dropdown does
  (`test_democracy_panel.py::TestPerCallModel::test_an_explicit_child_model_choice_stands_the_routing_policy_down`).
  On each sync, grep upstream's diff for every run-context key the fork's frontend sends.
- **Upstream end-to-end tests that run a copied script in a throwaway checkout.** They copy
  only the files upstream's script needs, and the fork's version of that script calls more
  (`sandbox-preflight.sh` from `serve.sh`, `exposure.py` from `doctor.py`, `sandbox_toggle.py`
  from `configure.py` when Docker is on `PATH`). Stub or copy the fork's extra helper in the
  test's fixture with a `# Fork:` note; never strip the call from the script. The 2026-10-29 sync
  brought two more: `test_doctor_script.py` (copies `exposure.py`) and
  `test_serve_gateway_startup_timeout.py` (stubs `sandbox-preflight.sh`).
- **Upstream moving a step a fork block depends on.** The 2026-10-29 sync's #7606 stopped
  sourcing `.env` at the top of `serve.sh` and parses it as data further down. The fork's
  passwordless default reads `DEER_FLOW_AUTH_DISABLED` from that environment, so it moved below
  the new loader; left where it was, `DEER_FLOW_AUTH_DISABLED=0` in `.env` would silently stop
  opting out (`test_serve_auth_default.py::test_the_default_is_applied_after_dotenv_is_loaded`).
- **Upstream tests that read the finalization head.** The same sync's delta-resume tests expect
  the run-duration checkpoint to be the head once a paused run finishes. §33 writes a fallback
  title on every terminal status, and a delta checkpoint carries no inline messages, so an
  untitled delta thread gains a title leaf above it. The helper pins that leaf and steps past it
  (`test_delta_resume_pending_execution.py`); upstream's resume logic itself was unaffected.
- **Upstream preapproving a skill change one PR ahead.** `skill-review` trusts only the
  waiver manifest on the base branch (`.github/skill-review-waivers.v1.json`), and upstream
  lands new `preapproved_file_sha256s` in one PR and the skill change that needs them in a
  later one. A sync that brings both fails the check by design; the 2026-10-29 sync brought
  three manifest commits and two skill-creator fixes. Land the manifest, with its pin in
  `test_skill_review_waivers.py`, on `main` in its own PR first, then merge `main` into the
  sync branch so the check re-runs against the new base. On each sync, look for the manifest
  in upstream's diff before opening the PR.
- **Upstream giving a method the fork overrides an async twin.** The 2026-11-13 sync's #8053
  gave `CodexChatModel` its own async request path (`_acall_codex_api` → `_prepare_request` →
  `_astream_response`), so `ainvoke` stopped reaching the fork's ChatGPT-subscription override
  of `_call_codex_api` (§41): every async subscription call would have sent the Codex payload to
  the private Codex endpoint, with no conflict in either file. The subclass now overrides
  `_prepare_request`, which both paths call, and builds it off the event loop; both stream paths
  post to `_responses_url`. The async case of `test_subscription_providers.py` caught it, and
  its off-loop token test now covers ChatGPT too. On each sync, grep upstream's diff for a new
  async twin of any method the fork overrides.
- **Upstream shrinking the guidance budgets the fork's docs are written against.** The same
  sync's #8113 cut every `AGENTS.md` to scope, verification, traps and decisions, moved its
  README's reference detail verbatim into `docs/guide/`, and made `check_agent_guidance.py`
  cap a guide at 8 KiB, a chain at 32 KiB and the root README at 16 KiB (AG003). The fork takes
  the guide and chain budgets — fork rules that no longer fit moved into `FORK_NOTES.md` files
  beside their guides — and keeps its own README budget (224/256 KiB in the checker), because
  change_cycle.md (*Every level* step 4) makes the README the fork's feature list. README sections upstream had
  moved and the fork had not edited became links to their guide (522 KB → 224 KB); sections the
  fork had edited stayed. `test_agent_guidance_check.py` runs the real tree through the checker
  and fails on errors only. On a sync, take upstream's guide first, then re-add the fork's rules,
  sending anything long to the sibling notes file.
- **Upstream adding a composer key the fork's per-thread store drops.** The same sync's #8033
  added `tool_approval_mode` (the Ask / Auto / Full control) to the run context. The fork's
  `updateThreadSettings` keeps only `THREAD_SCOPED_CONTEXT_KEYS` from a composer edit, so the
  choice was discarded and the menu snapped back to Ask — no conflict, every unit test green,
  and only upstream's `tool-approval.spec.ts` in CI noticed. It is now a per-conversation key
  (so Full in one chat grants nothing in another), pinned by
  `thread-context-isolation.dom.test.ts`. On each sync, grep upstream's diff for new `context`
  keys a composer control edits.
- **Upstream claiming a version or a registry the fork had already filled.** The 2026-11-15
  sync hit three, none with a conflict. Its extension API 0.2.12 is workspace search, the same
  number the fork had given `ToolContext.write_output` (§50), so the fork's floor moved to
  0.2.13. Upstream's workspace-search example still declares `>=0.2.12`; on a fork 0.2.12 host
  its import of `deerflow_extension_api.search` fails, so `make extension-install` rolls back. Its `ENV_TEMPLATE_PLACEHOLDERS` must equal `.env.example`'s `your-...` values, and the
  fork's template ships seven more (model-provider keys); the fork's Tavily fallback gate (§39)
  also read `TAVILY_API_KEY` raw, so an install copied from the template turned the fallback on
  with the placeholder (`test_web_search_dispatcher.py::TestFallbackKeyGate::test_the_env_example_placeholder_is_not_a_key`).
  And its new strict event-loop tests drive run start through the thread-metadata store, where the
  fork's multi-user mode (§6) stat'ed a file inline. On each sync, grep upstream's diff for a
  bumped `API_VERSION` and for new `tests/blocking_io/` files.

**It also runs itself weekly.** `.github/workflows/upstream-sync.yml` fetches
upstream every Monday, merges (never rebases) onto a dated
`upstream-sync/<date>` branch, runs the mechanical gates below, and opens a PR
whose body is the checklist that follows — generated from this file by
`scripts/upstream_sync.py`, not copied into the workflow, so it stays current as
the fork grows. Nothing to sync means no PR.

Two behaviors are deliberate. **A conflicted merge still opens a PR**, flagged in
the title and listing every conflicted path, because a conflict is exactly when a
human is most needed and most needs to know early; the gates report as _skipped_
rather than passing, since a conflicted tree has nothing coherent to test, and
the body says not to merge it as-is. And **the job never force-pushes** — a
rejected push is reported as a warning and left alone, because the branch may
carry someone's in-progress resolution. The PR is a starting point: the feature
verification below is still a human pass, which is the whole reason the body is
a checklist rather than a green tick.

One known limitation: `GITHUB_TOKEN` may not push changes to files under
`.github/workflows/`, and upstream regularly changes theirs. When a merge touches
them the push is rejected; the PR body calls out the affected paths so the sync
can be finished locally with a personal access token.

### Post-sync feature checklist

After every upstream merge, run this checklist before pushing — passing unit tests do not prove the fork's _UI wiring_ or _launch-time scripts_ survived a large merge. Root commands run from the repo root; backend commands from `backend/`. A row's `uv run pytest …` or `pnpm test <pattern>` command is a subset of the Backend or Frontend gate below: once that gate has run on the tree, tick the row from its result and run only what the row adds — E2E specs, scripts, dry runs, manual checks. The commands are spelled out for a focused change that touches one feature (change_cycle.md level 1).

#### Critical checks

These come first, before the gates below and before any feature row, and they gate **every change that touches code, configuration or a prompt** — not only after a sync. Every test file they name is collected by `make test`, so when the Backend gate below runs it is also their run: read their result out of it first rather than running them twice on one tree. Run the commands here by themselves when `make test` is not in scope, and not at all for a change that cannot move them (prose, or a diff confined to `frontend/`). Each guards something a user loses outright and that the rest of the suite does not notice: a local model that refuses or silently truncates its first message, a private stack reachable from the network, an install that will not start after an update, a run that spends past its cap. A red critical check stops the change: fix it or take the change back out. It is environmental only when the same failure reproduces on the base revision in the same environment ([change_cycle.md](change_cycle.md#critical-checks)).

- [ ] **Critical — local models fit their window** (§30, §45, §47): `cd backend && uv run pytest tests/test_context_fit_critical.py tests/test_context_overflow_guard.py tests/test_sync_ollama_models.py -q`. A fresh request in every composer mode fits a synced 32K Ollama entry with room for the conversation, the refusal names the real limit, compaction fires before the guard refuses, and the sync writes a `num_ctx` the agent can run in, never drops the `ollama:` sizing settings, and reads the GPU memory saved in Settings → Models. The same file pins the CAD design page (§58): `test_the_cad_design_page_adds_nothing_outside_a_design_run` (0 tokens in every mode, forged flag included), `test_a_cad_design_run_fits_in_every_mode` (the brief with its no-container line) and `test_a_detailed_cad_design_run_fits_in_every_mode` (the detailed log's note in container mode with `bash`, and never beside the Ultracode brief).
- [ ] **Critical — nothing listens beyond loopback by default** (*Reaching the stack over Tailscale*): `cd backend && uv run pytest tests/test_compose_default_bind_host.py tests/test_deploy_loopback_cobind.py tests/test_docker_dev_tailnet.py -q`. A published port without an explicit bind address puts the whole stack on the LAN.
- [ ] **Critical — an existing install still starts**: `scripts/check_config_version.sh` and `cd backend && uv run pytest tests/test_config_upgrade_script.py tests/test_config_version.py tests/test_migration_merge_points.py -q`. Example and chart versions agree, the upgrade delivers new keys without breaking the file, and Alembic has one head.
- [ ] **Critical — a run cannot spend past its caps** (§10, §46): `cd backend && uv run pytest tests/test_spend_budget.py tests/test_spend_budget_config.py tests/test_spend_budget_middleware.py tests/test_run_limit_overrides.py tests/test_todo_middleware.py -q`. The money cap refuses at admission and stops a run in flight, no to-do reminder resumes a run it stopped (`spend_capped`), and Settings → Run limits reach every place a run reads a limit.

First, the mechanical gates:

- [ ] No leftover conflict markers: `git grep -nE '^(<{7}|={7}|>{7})( |$)'` returns nothing.
- [ ] Backend: `make lint && make test` (CI enforces `ruff format --check`), plus `make test-bundled-extensions` when extension host code or a bundled example changes: `bundled_extension` suites, the workflows engine's included (§46), are outside `make test`. **One failure is environmental, not yours:** `test_browser_automation.py::test_real_playwright_navigate_click_type` launches a real headless Chromium, and its only guard is `pytest.importorskip("playwright.async_api")` — which checks the _Python package_, not the _browser binary_. So on any machine whose pre-baked Playwright browsers are older than the pinned `playwright` (1.60.0 wants build `1223`; a sandbox image shipping `chromium_headless_shell-1194` is the common case), it fails with `Executable doesn't exist at …/chromium_headless_shell-<build>/…` while the other 49 tests in that file pass. It is deterministic, not a flake, and it is not a regression — confirm with `git diff HEAD@{1} HEAD -- backend/tests/test_browser_automation.py backend/packages/harness/deerflow/community/browser_automation/`, which is empty on a sync that did not touch them. Don't skip or quarantine the test, and don't run `playwright install` in an agent sandbox that pre-bakes its browsers; just note it and read the rest of the suite.
- [ ] **Upstream pinned a list the fork extends, or read from disk in a path the fork keeps disk-free.** Two shapes of the same collision, both seen on the 2026-09-02 sync, and both invisible until the suite runs. (1) An upstream test asserting an _exact_ schema — `test_task_tool_description_is_optional_but_discoverable` pins `task`'s full property list, which the fork's per-call `model=` (§22) legitimately extends; re-assert the fork's list rather than loosening the check to a subset, so a future upstream change that drops the parameter still fails loudly. (2) An upstream feature adding a config read inside a path the fork guarantees is config-free — upstream's custom-agent store put `get_app_config()` under `apply_prompt_template`, which §19's `TestConfigIndependence` requires to touch no disk because `config.yaml` is gitignored and absent in CI. The fix is to thread the already-resolved `app_config` down (`get_agent_soul` → `load_agent_soul` → `get_agent_store`), never to relax the guard: it was written strict precisely because "does it work without the file" passes while the fallback is still there, silently reading a developer's own `config.yaml`.
- [ ] **VPN-hostile defaults** (§31): `cd backend && uv run pytest tests/test_searxng_client.py tests/test_ensure_camoufox.py tests/test_camoufox_runtime_deps.py tests/test_search_fetch_defaults.py -q`. Each silent: `TestCamoufoxRuntimeLibraries::test_the_libraries_are_installed_beside_the_browser_copy` (a browser copied where it cannot run passes every presence check); `TestFetchEnvironment::test_the_fetch_call_site_actually_uses_the_scrubbed_environment` (the *call site*, not the helper — the helper tests pass against a module that cannot resolve `os`); `TestUnresponsiveEngines::test_all_engines_blocked_raises_rather_than_returning_empty` **with** `test_a_genuinely_empty_result_set_is_still_a_success` ("empty means error" breaks a no-match search) and `test_a_blocked_later_page_keeps_the_results_already_collected` (the client walks pages; only page 1 may raise); and `TestSearxngEngineMix` (the VPN-tolerant engines, and that the json/limiter deltas survived the edit). A sync that drops the apt block from `backend/Dockerfile`, or takes upstream's `_search_page` without the `unresponsive_engines` branch, is green elsewhere.
- [ ] **Offloaded-model context sizing** (§30): runs inside the first critical check (`test_sync_ollama_models.py`). Bounded on both sides: `TestVramNumCtxLimitUnderOffload::test_a_model_bigger_than_vram_gets_a_window_the_agent_can_run_in` (never under 32K) and `test_it_does_not_hand_the_whole_card_to_the_kv_cache` (Ollama pays for context in GPU layers, [#9750](https://github.com/ollama/ollama/issues/9750)); `test_a_model_that_fits_still_takes_all_the_spare_vram` pins the fits-in-VRAM path. Opposite policies for opposite regimes: do not merge the branches.
- [ ] **Local-model subagent parallelism** (§34): `cd backend && uv run pytest tests/test_subagent_local_residency.py tests/test_subagent_executor.py -k "residency or capacity" -q`. Everything this defends is silent: Ollama answers an over-dispatch by queueing inside the daemon or evicting a model, never by failing. `TestGate::test_a_model_that_fits_the_card_once_runs_one_subagent_at_a_time` and `test_a_model_the_card_holds_twice_runs_two_at_a_time` are the feature; `test_models_that_co_reside_run_in_parallel` is the half a "just serialize local models" simplification would delete. `test_a_small_model_does_not_jump_the_queue_ahead_of_a_waiting_large_one` pins strict FIFO (throughput here is bought with starvation), `test_a_model_bigger_than_the_card_runs_alone_rather_than_never` pins that an offloaded model is slow, not barred, and `test_an_unknown_model_is_not_gated_at_all` pins that a hosted model or an unsized entry dispatches exactly as before. `test_aexecute_holds_gpu_residency_for_a_local_model_for_the_whole_run` is the wiring: the gate is nested inside the process capacity slot and wraps the model call, and it goes red if either is undone.
- [ ] **Sidebar chat folders, multi-select, clean-up and sub-conversations** (§32, §52, §53, §59): `cd frontend && pnpm test chat-folders thread-selection sidebar-selection bulk-thread-actions chat-organize chat-cleanup thread-children thread-list-model recent-chat-list` and `cd backend && uv run pytest tests/test_user_ui_state.py tests/test_chat_folders_settings_router.py tests/test_chat_organize_router.py tests/test_threads_router.py -k "folder or pin or ui_state or chat_folders or recency or organize or link_of_a_child" -q`. Silent when broken, each a list that still renders: the partition both ways (`lists a filed chat inside its folder and NOT at the root`, `falls back to the root for a folder that no longer exists`) and the tree repair (`breaks a parent cycle instead of hanging or hiding the branch`, `promotes a folder whose parent is unknown rather than dropping it`), or chats duplicate or vanish; sub-conversations once with every group open, a gone parent's steps kept and a hidden one's dropped (`steps of a parent that is gone stay top-level; …`), and the cap counting top-level rows; the recency exemption, shape-guarded per key (`test_patch_thread_folder_with_a_wrong_typed_value_still_bumps_updated_at`) and `test_update_thread_state_rename_preserves_recency_only_when_asked` (SQL needs `flag_modified`), or filing and clean-up reshuffle the list; `whole-list writes run one at a time…` and `creates all new folders with a single PUT…`, or a new folder blinks out; `test_folders_and_push_subscriptions_do_not_clobber_each_other`. Add `pnpm test:e2e sidebar-chat-folders sidebar-multi-select chat-cleanup sidebar-extension-children` when the sidebar was touched (`is labelled, not a bare icon`, `a subfolder lives inside its parent`).
- [ ] **Sidebar list scroll margin** (§35): `cd frontend && pnpm test thread-list-scroll-margin thread-list-virtualizer`. The lists virtualize inside a scroll container they do not own; a stale offset selects the wrong rows and positions them correctly (an empty band, no error). Three signals each cover a hole the others do not: `re-measures on a re-render, which is how an expanding folder reports` (no dependency list, on purpose), `re-measures when a section above the list grows` **with** `re-measures and re-observes when a section mounts after the list` (the ResizeObserver/MutationObserver pair), and `still corrects itself on scroll when nothing else reported` (the backstop). `keeps the offset scroll-invariant` makes re-measuring mid-scroll safe. Add `pnpm test:e2e sidebar-long-chat-list` when the sidebar or the virtualizer was touched.
- [ ] **Automatic conversation renaming** (§33): `cd backend && uv run pytest tests/test_auto_title_preference.py tests/test_auto_title_settings_router.py tests/test_title_middleware_core_logic.py -q` and `cd frontend && pnpm test auto-title`. Silent, titles keep appearing: `test_the_title_is_written_from_after_agent_not_after_model` (an `after_model` hook titles inside the window where the user's rename gets a 409); `..._cannot_switch_renaming_on_when_the_operator_disabled_it` and `..._unconfigured_model_is_dropped_rather_than_dialled`; `distinguishes 'server default' from 'no model call'`; `_ensure_interrupted_title` on **every** terminal status. The account preference: `test_a_stored_opt_out_wins_over_the_request` (admission ANDs; honouring the browser alone keeps renaming chats from IM, schedules and other devices) and `test_an_opted_out_first_turn_gets_no_fallback_title`. Add `pnpm test:e2e auto-title-settings` when the settings dialog was touched.
- [ ] **Auto rename from the chat header** (§38): `cd backend && uv run pytest tests/test_thread_title_suggest.py -q` and `cd frontend && pnpm test auto-rename`. Silent: `..._ultra_turns_subagent_transcript_never_reaches_the_prompt`, whose **second half** bites — a `task` result is a `ToolMessage` carrying the panel's whole deliberation, so relaxing the filter still titles, after the models arguing rather than the answer. Also `..._refused_rather_than_quietly_swapped` and `applies the title through useRenameThread`. Add `pnpm test:e2e auto-rename`.
- [ ] **Scroll-back history survives a restart** (§28): `cd backend && uv run pytest tests/test_run_history_durability.py tests/test_doctor.py::TestCheckRunEventsDurable -q` (migration 50: third critical check). The failure this defends is silent in every log: with `run_events.backend: memory` the page endpoint's store is process state, so after a Gateway restart a long conversation still opens and still renders its recent turns from the checkpoint, and merely stops loading older messages when the reader scrolls up. `test_older_messages_still_page_backwards_after_a_restart` is the claim, across a real engine teardown and rebuild; `test_the_memory_store_is_what_loses_it` is the other direction, so the file goes red if durability gets "fixed" in the memory store instead of the default. **All three default sources must survive a sync independently** — `test_the_schema_default_persists_run_events` (a `config.yaml` with no `run_events:` section, and the Helm chart), `test_the_shipped_example_persists_run_events` (fresh installs copy the example verbatim, so upstream restoring `memory` there overrides the schema default), and migration 50 in `test_run_events_memory_is_migrated_but_other_memory_backends_are_not` (existing installs, which keep whatever value they were created with). An upstream merge that reverts any one of them re-breaks a different population and nothing else notices. `TestCheckRunEventsDurable` keeps `make doctor` reporting the combination for installs that never run `make config-upgrade`.
- [ ] **A reply keeps the price it was billed at** (§17): `cd backend && uv run pytest tests/test_run_pricing_snapshot.py tests/test_thread_token_usage.py tests/test_run_repository.py -q`. Cost is read from `runs.pricing_snapshot`, not recomputed from the live config, and every way that can regress is silent. `test_a_model_dropped_from_the_roster_keeps_its_cost` is the motivating case and asserts **both** directions in one test — with the snapshot the spend survives, without it the run prices to `None` — so deleting the snapshot path fails loudly instead of just making conversations cheaper. `test_a_later_price_change_does_not_rewrite_an_old_run` is the other half. Three guards exist because each is a way the fix could be worse than the bug: `test_a_currency_switch_re_prices_rather_than_summing_two_currencies`, `test_a_snapshot_cannot_switch_cost_reporting_back_on`, `test_a_discount_is_not_re_expired_on_replay`. `TestSnapshotPersistence` is the plumbing: it round-trips the SQL store, the memory store and `_with_pricing_snapshot`, and pins that a completion **retry** without a snapshot does not erase the stored value. Keep `test_the_headers_stated_relation_still_holds_across_an_edit` too: `sum(steps) + superseded_cost == total_cost` is what the cost dropdown tells the reader, and per-run pricing is what makes it an identity. A store with no `by_run` must still price its `by_model` aggregate (`tests/test_thread_token_usage.py` covers it).
- [ ] **CI's pnpm bootstrap stays retried and pinned**: `cd backend && uv run pytest tests/test_ci_pnpm_bootstrap.py -q`. A registry abort during corepack's pnpm fetch fails CI before any test (PR #106). Silent: `test_the_pnpm_download_is_retried` (the retry, on the step's shape in every workflow), `test_there_is_a_pnpm_bootstrap_to_check` (a renamed step leaves it iterating nothing), `test_every_workflow_prepares_the_version_the_repo_pins` (`packageManager` and every `corepack prepare` move together).
- [ ] **A file explorer for each conversation, and shared folders** (§49, §54): `cd backend && uv run pytest tests/test_thread_files_router.py tests/test_folder_ledger_middleware.py tests/test_folder_ledger_router.py -q` (inside the Backend gate), `make test-blocking-io`, `cd frontend && pnpm test thread-files folder-ledger`, plus `pnpm test:e2e thread-files folder-ledger`. Silent when broken: `test_symlink_escaping_user_data_is_listed_as_a_link_and_never_entered` and `test_dot_dot_traversal_never_lists_outside_user_data` (`get_artifact`'s confinement: normalize, `resolve_thread_virtual_path`, never follow a link), `test_hides_only_gateway_transient_files`; `test_shared_chain_places_it_just_outside_tool_error_handling` (moved, the recorder sees nothing and no deletion is ever offered), `test_orphans_are_not_offered_while_another_users_conversation_is_live`, and the guards against deleting data no conversation provably created, `test_a_renamed_existing_folder_is_listed_but_never_deleted` (a `mv` makes a name appear like `mkdir`) and `test_an_entry_replaced_outside_the_ledger_is_refused`.
- [ ] **A plugin tool's file output** (§50): `tests/test_plugin_tools.py` runs inside the Backend gate; also `make test-blocking-io`. Untested: upstream owns `API_VERSION`. If the merge brings its own 0.2.13, move the fork's floor past it (the example's `@extension` marker and requirement, `docs/full-stack-plugins.md`, `test_example_extension_requires_a_host_with_file_output`).
- [ ] **Deviation monitor** (§57): `cd backend && uv run pytest tests/test_deviation_monitor.py tests/test_deviation_monitor_gateway.py tests/test_deviation_monitor_graph.py tests/test_thread_goal_contract.py -q`, `cd frontend && pnpm test deviation-monitor`. Silent: the key dropped by the Gateway's `_CONTEXT_CONFIGURABLE_KEYS` or the browser's `THREAD_SCOPED_CONTEXT_KEYS`, `deviation_stopped` missing from a stop list (`test_the_stop_vocabulary_knows_deviation_stopped`), a side leaving `contracts/deviation_monitor_contract.json` (`TestSharedContract`), the POST `/history` head dropping the channel (`test_history_head_carries_exactly_the_contract_keys`), the monitor leaving its place in upstream's `lead_agent/agent.py` chain (`TestLeadChain`).
- [ ] Frontend: `pnpm check && pnpm test`. **`pnpm check` includes the formatting gate** (`prettier --check .`, eslint, `tsc --noEmit`). `pnpm format:write` fixes what the check reports; `eslint --fix` normalizes imports and optional-chains but not Prettier whitespace.
- [ ] **Changed a shared UI control? Run the whole e2e suite, not the one spec you thought of.** `pnpm test:e2e` with no filter. A control's _specs_ are not the specs in the file you edited: they are every spec that clicks that control anywhere in the app, and nothing in `pnpm check` or `pnpm test` knows the difference. Observed live on the model-picker unification — the composer's picker was swapped into five screens, the Democracy spec was found and fixed by hand, and `suggestions-settings.spec.ts` was missed entirely because it drives the _same control_ from a different page. It failed only in CI. Two rules fell out of it, both now pinned by `frontend/tests/unit/components/workspace/model-picker-sites.test.ts`: a spec must locate a shared control by that control's **own** `data-slot`, never by the ARIA role of the primitive underneath (swap the primitive and the locator silently matches nothing), and a fast unit test should assert the contract so a six-minute e2e job is not the thing that tells you.

  ```bash
  # every spec, not just the feature you touched
  cd frontend && pnpm test:e2e
  # ...and the source-level guards that fail in milliseconds instead (already inside pnpm test)
  cd frontend && pnpm test model-picker-sites lazy-panels
  ```

  In an agent sandbox the pre-baked Playwright browsers are usually older than the pinned `playwright`, so the run dies with `Executable doesn't exist at .../chromium_headless_shell-<build>`. Do **not** run `playwright install` (see the backend note below for why). Point Playwright at the browser the image _does_ have, via a local config that is never committed:

  ```bash
  ls /opt/pw-browsers   # find the build that is actually present
  # then a throwaway config setting use.launchOptions.executablePath to
  # /opt/pw-browsers/chromium-<build>/chrome-linux/chrome
  ```

  A handful of specs (artifact streaming, the Lark integration, reasoning order) are **flaky** on an older browser build; on `chromium-1194` all three, plus `subtask-card.spec.ts`'s two *running*-state cases, `reasoning-duration.spec.ts`'s two live-header cases (upstream #6057; same SSE path) and `goal-status.spec.ts`'s two Goal-met cases (same path; red on a pure `upstream/main` build too, 2026-10-10), fail **every** run — on an untouched `origin/main` as readily as on a branch. `thread-ordering.spec.ts`'s "a live compaction during submit" case is the intermittent member of the same family (observed 1-in-2 on both, same sandbox, same commit). Reproduce the baseline with a worktree whose `node_modules` is **hard-linked** (`cp -al`), not symlinked: Turbopack refuses a symlink pointing out of the project root and the build fails before a spec runs, which reads like a broken baseline. Confirm against CI on the same commit before calling one a regression, or reproduce on `origin/main` in the same sandbox: a spec CI passes and the sandbox fails is the browser, not your change. And check that your local `main` is not stale before using it as the baseline — a spec added upstream since your last fetch simply does not exist there, so it "passes" by not running, which reads exactly like your branch broke it.

  **A flake with a cause is fixed, not retried.** `thread-history.spec.ts`'s follow-ups were the other kind: the list is virtualized, so a message is only in the DOM while inside the window around the current scroll position, and asserting immediately after a submit raced the history-page refetch that re-renders that window. It failed about half of local runs and lost all three CI attempts on 2026-09-01, on a PR that had not touched it. `expectMessageAtBottom` re-scrolls to the bottom and retries, which keeps what the assertion is for. If those assertions start flaking again the race is back — find it rather than widening the timeout. §28 fixes the scroll-ownership half of that race and explains why it still cannot be pinned by a red-then-green e2e.

  **An upstream e2e can assume upstream's mount lifecycle, which the fork has changed.** Seen live on the 2026-09-03 sync: upstream PR #5045 added `thread-title-sync.spec.ts`, whose "a stale metadata response cannot restore the old title after rename" case produces its racing in-flight metadata request by navigating away to the chat list and back — relying on the thread page **remounting** to refetch. Upstream has no workspace-level live chat slots (§9); this fork keeps the thread's `<ChatInstance>` and its `useThreadMetadata` query mounted across that navigation (`syncRoute` re-selects the same slot without a remount), so no refetch fired, the test's `staleMetadataRequestStarted` gate never resolved, and it hung to a 30 000 ms timeout — green on upstream CI, red only once merged here. It is invisible to `pnpm check`/`pnpm test` and, being a title race, does not surface in the one spec file you would think to run. The fix was **not** to touch the test (loosening it would drop the invariant) but to close the real gap the fork's feature opened: a kept-alive thread never refreshed its metadata after first load, so an externally-changed title/goal stayed frozen until a full reload. `chat-instance.tsx` now background-refetches metadata when a slot returns to the foreground (`isActive` false→true), which restores the classic remount's freshness while preserving keep-alive's no-remount, keeps the cached value visible during revalidation (so `canonicalTitle` still drives the header), and makes the upstream spec pass **as written**. Pinned by `thread-title-sync.spec.ts` going green under keep-alive; the no-remount guarantee it rides on is pinned by `concurrent-chats.spec.ts` (both `[data-slot-key]` instances stay mounted across the navigation).

  **The third shape: an upstream spec asserts an upstream *policy* the fork deliberately does not have.** Seen on the 2026-09-14 sync: upstream PR #5397 added `settings-model-sync.spec.ts`, which expects a composer mode/effort edit to `PATCH /api/v1/auth/preferences`, because upstream syncs mode and reasoning effort account-wide and scopes only `model_name` per thread. This fork scopes **every** `THREAD_SCOPED_CONTEXT_KEYS` entry per conversation (§ per-conversation workflow), so a composer edit uploads nothing at all. Tell it apart from a genuine break by what the assertion is *named* for: the file's own claim — "preserves the account model" — holds more strongly here, because nothing is written. The spec is adapted to the fork's policy and its `patches` assertions pinned to exactly `[]`, never loosened to a subset, so a change that starts uploading per-conversation context still fails loudly. The same spec also needed its locators relaxed from exact label equality: the fork's model trigger renders a "Main agent" caption above the model name (a second, "Subagent", picker appears in Ultra mode), so `getByRole("button", { name: "Thread Model", exact: true })` matched nothing while the override was working perfectly.

  **Its cheaper sibling: the fork simply renders one more of something, and an upstream page-wide locator now matches twice.** Two arrived together on the 2026-09-06 sync, both from the workspace-level chat slots (§9). `agent-chat.spec.ts`'s IM-thread case visits `/workspace/chats/new` first, so that slot's composer stays mounted — hidden, but in the DOM, which strict mode still counts — and `getByPlaceholder(/how can i assist you/i)` resolves to two textareas. `thread-archive.spec.ts`'s mobile-header case measures the thread title's height, which more than one surface carries; its *custom agent* twin passed, because an agent route has no workspace slot — an asymmetry that reads as a real bug and is not. Tell this apart from the lifecycle case by the error: **`strict mode violation … resolved to 2 elements` is this one**, and the fix is scoping the locator to the surface the test names (`page.locator("header")`, `.filter({ visible: true })`), assertion untouched. A hang or timeout is the other one, and that fix belongs in the fork's code.

- [ ] **The backend suite passes with no `config.yaml` on disk.** `config.yaml` is gitignored: it exists on any machine that has run `make config` and on none of CI's runners. `make test` therefore tests a _different_ repository state locally than in CI, and the gap is silent in the direction that matters — a test that reaches for ambient config is green here and red there. Observed live on PR #71: seven tests that reached `AppConfig.from_file()` through an `app_config=None` default passed locally and failed CI with `FileNotFoundError: config.yaml file not found`. The rule for new tests is to **inject the config** (`AppConfig(sandbox=SandboxConfig(use="test"))`, or `app.dependency_overrides[get_config]` for a route) rather than letting a `None` default find the developer's file. Run the Backend gate above this way, once:

  ```bash
  [ -f config.yaml ] && mv config.yaml /tmp/config.yaml.aside             # CI has no config.yaml
  (cd backend && make lint && make test)
  [ -f /tmp/config.yaml.aside ] && mv /tmp/config.yaml.aside config.yaml  # put it back — make dev needs it
  ```

  Pinned for the prompt feature by `backend/tests/test_system_prompt_store.py::TestConfigIndependence`; the same trap applies to anything that resolves config, paths, skills, or models through a `None` default.

  **The same gap, the other direction: `TEST_POSTGRES_URI`.** CI runs a Postgres
  service; a dev box usually has none, so ~175 tests `skipif` themselves away and a
  green local `make test` is **not** evidence CI is green. The 2026-09-12 sync proved
  it: `make test` reported `17713 passed, 175 skipped` while
  `test_persistence_forward_revision_compat.py::test_old_gateway_restarts_against_forward_postgres_revision`
  was red in CI. Anything touching migrations, the alembic graph, or bootstrap must be
  run with a real Postgres before pushing — export `TEST_POSTGRES_URI` for that same
  single gate run rather than running the suite once without it and once with. The
  migration tree branches, so a
  downgrade that is single-headed upstream can leave this fork's
  `alembic_version` holding two rows:

  ```bash
  # throwaway cluster (CI uses postgres:17; 16 reproduces these). PGDATA must be
  # writable by the postgres user, so /var/tmp rather than an agent scratchpad.
  B=/usr/lib/postgresql/16/bin; D=/var/tmp/pgdata
  rm -rf $D && mkdir -p $D && chown postgres $D
  su postgres -c "$B/initdb -D $D -A trust -U postgres"
  su postgres -c "$B/pg_ctl -D $D -l /var/tmp/pg.log -o '-p 5432 -k /var/tmp' start"
  su postgres -c "$B/createdb -h /var/tmp -p 5432 -U postgres deerflow_test"
  cd backend && uv sync --all-packages --extra postgres
  TEST_POSTGRES_URI="postgresql://postgres@127.0.0.1:5432/deerflow_test?sslmode=disable" make test
  ```

- [ ] **`AGENTS.md` and README byte budgets** (upstream #8113, 2026-11-13): `cd backend && uv run pytest tests/test_agent_guidance_check.py -q` (runs inside the Backend gate) and `python3 scripts/check_agent_guidance.py` (the CI job verbatim, also the `agent-guidance` pre-commit hook on any `AGENTS.md` or root `README.md` edit). A guide may hold 8 KiB and the chain a leaf inherits (root + module + every guide down to it) 32 KiB; the fork's README has its own 256 KiB budget. CI applies them as a ratchet against the PR base, while `test_repository_guidance_has_no_checker_errors` puts the real worktree through `analyze()` with no base, so any guide or chain over a hard limit fails `make test`. **The chain is the one that bites**: a few lines in the root file are inherited by every guide, so documenting a feature can fail a module the change never touched. Run both **after** the documentation edits. When text does not fit, move it to the `FORK_NOTES.md` beside the guide (a sibling doc, never inherited) and leave a one-line pointer; trim the nearest shared ancestor first.

- [ ] **Prettier checks `frontend/`'s Markdown too — `frontend/src/AGENTS.md` included.** The
      `lint-frontend` job runs `cd frontend && pnpm format`, which is `prettier --check .` over the
      **whole directory**: every file type prettier has a parser for, minus `.prettierignore`. That
      takes in `frontend/AGENTS.md`, `frontend/CLAUDE.md` and `frontend/src/AGENTS.md` — the module
      guide the documentation-update policy sends you to on nearly every frontend change. Prettier's
      Markdown normalisation is invisible to read past: it rewrites `*emphasis*` to `_emphasis_`,
      which is what failed CI on 2026-08-31 (the image-generation prompt-mode change) — one italic,
      in a file its author did not think of as code.

  What makes this row worth reading is that **the warning already existed** (it was the second
  half of the frontend sync row above) and was walked into anyway, for the same reason as the
  `AGENTS.md` budget trap: `pnpm format` was run, and _then_ the prose was written. A third
  warning would have been the third thing to not read, so both halves were closed mechanically
  instead:
  - **`pnpm check` runs the format check first.** Every guide already said to run `pnpm check`
    before committing (`AGENTS.md`, `frontend/AGENTS.md`, `frontend/README.md`); it just was not
    true that this covered what CI gates. Now it is, and the instruction people already follow is
    the sufficient one.
  - **The pre-commit hook covers what prettier covers.** `frontend-prettier` carried
    `types_or: [javascript, tsx, ts, json, css]` — a second, hand-maintained definition of "what
    prettier formats" that had drifted from the job's, so a Markdown edit passed locally and
    failed in CI on a file the hook never opened. It now runs `--ignore-unknown` with **no type
    list at all**, letting prettier decide what it can parse (the one definition that cannot
    drift) while `.prettierignore` still applies to the paths pre-commit hands it.

  Both are pinned by `backend/tests/test_precommit_frontend_format.py`: if `check` loses the
  format step or the hook regains an extension allowlist, the gap is a test failure rather than a
  surprise in CI.

- [ ] `backend/uv.lock` reconciled: `cd backend && uv lock` (must include every fork extra — `camoufox`, `ollama`, `pymupdf` — alongside upstream's).
- [ ] Config schema in step: if the merge (or your own change) touched `config.example.yaml`'s **shape**, `config_version` is bumped, **the chart's copy is bumped with it** (`deploy/helm/deer-flow/values.yaml` _and_ that chart's `README.md` — `scripts/check_config_version.sh` fails the `validate-chart` job otherwise, and it is easy to miss because nothing outside CI reads it), and `make config-upgrade` merges the new keys into an existing `config.yaml` without clobbering hand edits. An existing install never gets a new section otherwise — the same delivery trap the pricing blocks hit (see the cost-overview row below). Verify on a copy: `python3 scripts/config_upgrade.py <copy-of-an-older-config> config.example.yaml` must report the new field and leave the rest alone. The example's live `sandbox:` block is the exception: `example_to_merge` merges it only into a config with no `sandbox:` section (§58), because every existing section was written whole (`make sandbox-enable`, `make sandbox-disable`, `make setup` or by hand) and filling it in would rewrite the file without its comments on every bump. So a new key there needs a SandboxConfig default, and a key whose example value differs from that default needs a migration to reach existing installs; the copy check above reports nothing for a config that has a `sandbox:` section, so the migration's own test is the check.
- [ ] **Upstream added a config section — bump `config_version` yourself.** This is not a rare case, it is the _expected_ one on any sync that touches `config.example.yaml`, and it fails silently. Upstream's `config_version` sits **behind** the fork's (the fork bumps for its own sections, upstream never sees them), so upstream adding a top-level key does **not** move a version number the fork compares against. `config_upgrade.py` gates delivery on that version, so at equal versions an existing install keeps a config permanently missing the new upstream section. Observed live: the `bytedance/deer-flow@main` sync of 2026-08-12 added `mcp_tasks:` while leaving upstream's `config_version` at 33; the fork was at 36, so the upgrade was a no-op until the fork bumped to 37.

  It no longer fails _silently_: `config_upgrade.py` now compares the **shape** as well as the version, and a config that is stamped current but missing a shipped section is named on stdout with the fix. It still does not auto-deliver, and that is deliberate — the script runs on every launch path and the merge branch rewrites through `yaml.dump`, so auto-delivering would silently strip every comment from a user's config (see the limitation below). Warning loudly and leaving the file byte-identical is the trade; the version bump stays the explicit gate. Pinned by `backend/tests/test_config_upgrade_script.py::TestUpstreamSectionDelivery`. **A migration that only *moves* a key needs the structural write.** This fork extracted upstream's inline upgrade heredoc into `scripts/config_upgrade.py`, which supported text `replacements` only; porting upstream's v46 knowledge migration added `data_transform`, and its edits live in the parsed dict, which the raw-text branch (taken whenever the merge adds no keys) rewrites straight over. `structural_changes` is what forces the re-dump — without it a transform runs, reports its changes, and is discarded, so the operator sees "migrated" on stdout and an unchanged file. `TestKnowledgeProviderMigration` fails on exactly that. Detect it mechanically before trusting the gate above:

  ```bash
  # top-level keys upstream added that the fork's previous example did not have
  diff <(git show HEAD:config.example.yaml   | grep -oE '^[a-z_]+:') \
       <(git show upstream/main:config.example.yaml | grep -oE '^[a-z_]+:')
  ```

  Any line the merge introduces means **bump `config_version`** (plus both chart copies) even though upstream did not, then re-run the delivery check above and confirm the new key actually appears in the upgraded copy. **Known limitation, deliberately not fixed here — and it bites exactly when this gate fires.** The two upgrade paths behave differently: a _version-stamp-only_ upgrade (no missing keys) is text surgery and preserves comments, pinned by `test_comments_survive_a_version_stamp_upgrade`. But the _merge_ path — the one that runs precisely because a new section had to be delivered — rewrites through `yaml.dump` and drops **every comment** in the user's `config.yaml` (~3300 lines of inline documentation; measured on the `mcp_tasks` delivery above). Hand-edited _values_ survive; a `.bak` is written beside the file. So the sync that finally delivers a new upstream section is also the one that strips a user's config of its documentation. Say so in the release note, and keep the `.bak` until the result has been re-read.

- [ ] **Upstream re-implemented something the fork already forked.** The fork does not only _edit_ upstream files, it sometimes _replaces_ one with its own module. When upstream later extracts or rewrites the same code into a **new** file, git reports no conflict — both sides "added" different files — and the fork silently ends up with two parallel implementations, only one of which is wired up. The dead copy then absorbs upstream's future improvements forever, invisibly. Observed live: upstream #4765 extracted the chat body into `frontend/src/components/workspace/chats/chat-page.tsx`, which duplicates the fork's `chat-instance.tsx` (the keep-alive tab renderer) but **lacks the fork's cost header**. Resolution taken: keep `chat-instance.tsx` as the single renderer, delete upstream's copy, and let the next sync raise a loud modify/delete conflict that forces a port. After every merge, list the files upstream added and check none of them shadows a fork module:

  ```bash
  git diff --diff-filter=A --name-only HEAD@{1}...upstream/main -- frontend/src backend/packages
  ```

  For each hit, confirm it is actually imported. An added upstream file that nothing references is the signature of this failure, not tidy dead code.

- [ ] **No price has crept back into a `display_name`, and every discount that _can_ have an `until` has one.** The price is data in `price:`; a copy in the name is what used to drift, and it is what makes a discount unable to end without a human editing a string.

  ```bash
  # must print nothing: a bundled name carrying a price
  grep -nE 'display_name:.*\(\$[0-9]' config.example.yaml scripts/wizard/providers.py
  # review each discount and whether the provider has announced an end date
  grep -n -A 6 '^\s*#\?\s*discount:' config.example.yaml
  ```

  The first command is a hard gate — `test_no_bundled_model_carries_its_price_in_the_display_name` and the audit's `price_in_display_name` finding both enforce it. The second is a **review, not a gate**: several providers run open-ended promotions with no announced end date, so a missing `until` is legitimate and is deliberately _not_ an audit finding (a weekly issue nobody can close is how that job becomes one people ignore). Add an `until` when the provider announces one.

  An expiry that has already passed is _not_ a failure — that is the mechanism working, and the entry is inert until someone refreshes it. Removing the stale block is tidying, not a fix. Note the two fail-closed cases while you are here, because both look like "the discount vanished": an `until` that cannot be parsed, and a run where the current time is unavailable, are both treated as expired rather than eternal. Pinned by `backend/tests/test_model_price_fields.py::TestDiscountExpiry`.

- [ ] **Model audit — decide, don't default.** A sync does not earn a model-list pass on its own: the roster drifts on the providers' schedule, so a merge that touched no model config is no evidence about it, and re-deriving an unchanged roster costs a dozen page reads for the same answer. Run the **[Auditing the model list](#auditing-the-model-list-settings--pricing)** pass **only when asked** (change_cycle.md, *Model audit*); a drift report or a bundle-touching merge earns a line recommending one, not a pass nobody requested. Otherwise quote the last dated line in [`docs/model-audit-log.md`](docs/model-audit-log.md) and tick this. When you _do_ run it, read each slug/price off the **provider's own page** — or, when it cannot be reached, off several independent sources that agree exactly, logged as corroborated (_Where a price may come from_) (`scripts/sync-api-key-models.py --dry-run` and the model-format tests below do **not** catch a stale-but-well-formed price or a since-renamed slug, because both pass against any syntactically valid entry). Regression-gate whatever you change with `python3 scripts/sync-api-key-models.py --dry-run` + `cd backend && uv run pytest tests/test_sync_api_key_models.py tests/test_setup_wizard.py` and the `price:` row's command.

Then confirm each fork feature end-to-end:

| Fork feature                                                                                            | How to verify it survived the merge                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Ollama auto-populate** (§1)                                                                           | `python3 scripts/sync-ollama-models.py --dry-run --verbose` proposes entries when the daemon is up and exits 0 with `unreachable; skipping` when it is down; logic in `backend/tests/test_sync_ollama_models.py`. **Silent when broken:** `TestWeightSizeReachesTheEntry` (`size_bytes` must reach the entry — drop it and every entry stays valid while the picker just shows no size); the key must stay in the model factory's exclude set (`test_model_factory.py::test_weight_size_never_reaches_the_provider_client`) and in `/api/models` (`test_model_picker_metadata.py`). `test_config_upgrade_script.py -k OllamaSync`: `make config-upgrade`'s re-dump must keep the BEGIN/END markers and indented lists, or the next launch's sync appends a second block — invalid YAML, duplicate names, a Gateway that will not boot; `TestConfigThatLostItsMarkers` heals a config that already lost them. |
| **Ollama daemon lifecycle** (§1)                                                                        | `cd backend && uv run pytest tests/test_ollama_lifecycle.py` covers the `keep_alive` settings parse (including the nested `keep_alive_overrides` map, whose children must **not** leak into the flat `ollama.*` settings), the resolution precedence, the rendered entry, the VRAM-contention warning, `default_local_model`, preload, and the doctor rows. Wiring: `parse_ollama_settings` / `resolve_keep_alive` / `vram_contention_warning` / `default_local_model` / `preload_model` in `scripts/sync-ollama-models.py`; the `--preload-only` **backgrounded** call in `scripts/serve.sh` right after the sync; `scripts/doctor.py::check_ollama_readiness` in the new **Local Models** section; the documented keys in `config.example.yaml`'s `ollama:` block. Model tuples grew a 4th field (`keep_alive`) — `sync()` reads the tail positionally so 2- and 3-tuple callers still work; keep that back-compatibility if the shape changes again. Preload must stay backgrounded in `serve.sh`: it blocks until the weights are loaded. Manual: set `ollama.keep_alive: 30m`, relaunch, and confirm the regenerated marker block carries `keep_alive: 30m` on every entry.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **API-key model auto-config** (§2)                                                                      | On a _copy_ of `config.example.yaml`: `ANTHROPIC_API_KEY=sk-ant-… python3 scripts/sync-api-key-models.py --config <copy> --dry-run --verbose` logs `enabled 'anthropic' model block`; with an empty env the file stays byte-identical. Pinned by `backend/tests/test_sync_api_key_models.py`. All eleven `# === BEGIN/END auto-model-config: <provider> ===` marker blocks (anthropic, openrouter, and the nine first-party home blocks: openai, xai, google, deepseek, mistral, moonshot, qwen, minimax, zai) must still be present in `config.example.yaml`, each in sync with its `*_BUNDLE_MODELS` list in `scripts/wizard/providers.py` (`HOME_API_BUNDLES` registry) and its `PROVIDERS` entry in `scripts/sync-api-key-models.py`. **The big-name shape is a rule, not a coincidence** — every lab with a public API gets its own `.env` key enabling a fuller lineup (never a lone flagship), with that flagship _also_ on OpenRouter, and **two labs route a pair**: Anthropic Fable 5.2 + Opus 5.5, OpenAI GPT-6.2 Astra + GPT-6.2 Sol (the argument is in step 3 of the [audit](#auditing-the-model-list-settings--pricing)). `TestFirstPartyKeyCoverage` fails if a key stops being documented in `.env.example`, a home block is trimmed to one model, a home flagship loses its OpenRouter twin, a lab beyond Meta/NVIDIA is left routed-only, or **half a pair goes missing** — the roll-forward failure, silent because the surviving half satisfies every other check here (`test_the_paired_labs_route_both_halves`, `test_a_paired_lab_routes_both_halves_from_its_own_home_block`). Prose no test reads (the script's `QUICK START` docstring, the README key bullet) is step 3 too.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Democracy panels** (§22)                                                                              | `cd backend && uv run pytest tests/test_democracy_panel.py` covers the properties that fail _silently_: a per-call `task(model=...)` beating both the per-thread subagent dropdown and the routing policy, an unknown model failing that delegation instead of falling back, the roster being filtered to configured models with a sub-quorum panel rendering **no** organizer section, the collect-facts-once / do-not-verify / report-dissent rules, the **standing-panel** re-briefing (all four items a follow-up dispatch must carry, and the per-turn budget line), and **grading** (contribution-not-agreement, per-turn, the two scales rendering their own wording, and an unrecognized scale meaning _no_ grading rather than a default). Also asserts `democracy_participants` and `democracy_grading` are in `_CONTEXT_CONFIGURABLE_KEYS` — drop either and every panel degrades to a plain Ultra turn with no error anywhere. `cd frontend && pnpm test democracy` covers the launch spec (quorum, duplicate rejection, count clamping), the **delegation budget** (`max_total_subagents` must exceed participants x 2, or the panel is truncated mid-run and the organizer synthesizes from whoever fit), grading round-tripping through the stash with `"off"` sent as _absent_, the file carrier being one-shot and not leaking into the next panel, the rate-multiple estimate incl. unpriced models counting as zero _and being named_, and `deriveModeContext` leaving the other four modes byte-identical. `pnpm test:e2e democracy-panel` clicks the real flow: sidebar → **its own route** (asserts no `dialog` role) → cost warning visible before _Start panel_ is enabled → a complete panel with a grading scale seeds the composer and flips the thread to Democracy → **a file attached at setup arrives staged on the chat composer** → a duplicate panelist is refused. **Two asserts are the ones that are silent when broken.** First, precedence: a routing rule that wins over `model=` still produces a confident synthesized answer, it is just several "independent" opinions from one model — verify by neutralizing the `subagent_model_override = requested_model` line and watching three `TestPerCallModel` tests go red. Second, composer seeding: the task is handed to `InputBox` as `initialValue`, **never** via `setInput`, because the textarea is uncontrolled and the draft-hydration effect runs after mount and overwrites anything written during it. That bug is invisible from the same route (the launch arrives by event, after hydration) and only appears when launching from the setup page, which is now the only way in — if the e2e seeding assertions fail, check that `initialValue` is still wired through `chat-instance.tsx`. **Manual:** open the setup page with a mixed cloud+Ollama roster and confirm the local model is named in the "no price configured" line rather than silently lowering the multiple; then ask a **follow-up** in a finished panel thread and confirm the panel runs again (subagent cards reappear) instead of the organizer answering alone — that is the standing-panel guarantee, and it lives only in the prompt.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Per-thread subagent model override** (§3, Ultra mode)                                                 | `input-box.tsx` renders the second "Subagent" `ModelSelector` only under `context.mode === "ultra"`, defaulting to "Follow lead", dimming `lacksToolSupport` models. It sets `subagent_model_name` in thread context; `_CONTEXT_CONFIGURABLE_KEYS` (`app/gateway/services.py`) forwards it; `task_tool.py` applies it as `model_override` and passes it to `SubagentExecutor`. Backend plumbing pinned by `backend/tests/test_task_tool_core_logic.py::test_task_tool_uses_subagent_model_override_for_tool_loading`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Generate an agent from history** (§20)                                                                | `cd backend && uv run pytest tests/test_agent_generation.py tests/test_agent_generation_router.py` — the pure layer (digestion, caps, `<source>` delimiter escaping, name normalization, verdict parsing) and the route (feature switches, per-source ownership, dedupe/cap, verdicts, model selection, 502 paths, aux accounting). Wiring: `app/gateway/routers/agent_generation.py` registered in `app/gateway/app.py`; `packages/harness/deerflow/agents/generation/`; `config/agent_generation_config.py` wired into `AppConfig`; frontend `core/agent-generation/` + `components/workspace/agents/agent-generator.tsx` + the **Generate from history** button in `agent-gallery.tsx`. **Five asserts must not be 'simplified' away:** `test_analyze_never_creates_the_agent_itself` (the route stays read-only — a draft must never become an agent unattended), `test_build_system_instruction_biases_toward_no_gap` (a prompt edit must not drop the bias against proposing), `test_goal_alone_does_not_remove_the_no_gap_option` (a stated goal steers the analysis but must not decide the verdict), `test_force_proposal_rejects_a_no_gap_reply` (an override the model ignores is a failure, not an answer), and the delimiter-escaping tests (a transcript, goal, or draft containing `</source>`, `</goal>`, or `</draft>` must not break out of its block). Ownership survives both overrides — `test_revision_still_checks_source_ownership` and `test_forced_draft_still_checks_source_ownership` pin that skipping the verdict never skips the authorization. `<source>`, `<goal>`, and `<draft>` are classified in `test_input_sanitization_middleware.py::_EXEMPT_BLOCK_TAGS` with the reason — that guard will fail if a future block tag is added without a decision. Also note `backend/AGENTS.md` carries only a pointer: the depth lives in `packages/harness/deerflow/agents/generation/AGENTS.md`, registered in `test_agent_guidance_check.py`'s approved list. Frontend: `cd frontend && pnpm rstest run agent-generation` covers the selection and goal-cap helpers. Manual: enable both `agent_generation.enabled` and `agents_api.enabled`, pick two conversations, and confirm a `no_gap` verdict renders as a result rather than an error; then press **Generate anyway** and confirm the overlapping agent is still named on the draft, and that a **Refine** round keeps a hand edit you made to the SOUL.md before refining.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Editable system prompt** (§19)                                                                        | Settings → System prompt must render both tabs: **Edit** (template + one-click placeholder buttons) and **Preview** (placeholders substituted; the subagent switch changes the output). Wiring: `system-prompt-settings-page.tsx` registered in `settings-dialog.tsx` as a `dynamic()` import — `frontend/tests/unit/components/workspace/lazy-panels.test.ts` counts those imports, so adding or removing a settings page must bump that number; `core/system-prompt/{api,hooks,types}.ts`; `app/gateway/routers/system_prompt.py` registered in `app/gateway/app.py`. Backend pinned by `backend/tests/test_system_prompt_store.py` (validation, persistence, render fallback, config independence) and `backend/tests/test_system_prompt_router.py` (routes + admin gate). Run both **with `config.yaml` moved aside** — the render paths reach for it through a `None` default otherwise, which is how these first passed locally and failed CI. The full list of what a prompt change must be tested with is in §19. Manual: save an override, confirm `~/.deer-flow/SYSTEM_PROMPT.md` appears and the **next** run uses it with no restart; then hand-edit that file to `{bogus}` and confirm the run still works on the built-in prompt.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Follow-up suggestions off by default + model picker** (§4)                                            | `core/settings/local.ts` defaults `suggestions.enabled=false`; Settings → Suggestions page writes `suggestions.{enabled,modelName}`; `input-box.tsx` gates on `suggestionsConfig?.enabled && localSettings.suggestions.enabled` and sends `n: maxFollowupSuggestions`, `model_name: suggestionsModelName ?? context.model_name`. The backend endpoint's `model_name` override is pinned by `backend/tests/test_suggestions_router.py`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **Memory toggle (off by default)**                                                                      | `core/settings/local.ts` defaults `memory.enabled=false`; Settings → Memory page writes it; `core/threads/hooks.ts` sends `memory_enabled` in run context; `agents/lead_agent/agent.py::_apply_memory_preference` consumes it (operator `memory.enabled: false` still wins). Frontend defaults pinned by `frontend/tests/unit/core/settings/local.test.ts`; the backend `_apply_memory_preference` behavior (override-false disables injection/extraction/tools; operator config still wins) by `backend/tests/test_lead_agent_memory_toggle.py`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **Camoufox default `web_fetch`**                                                                        | `config.example.yaml` web_fetch entry has `backend: camoufox`; `scripts/detect_uv_extras.py` emits `--extra camoufox` for it (pinned by `test_detect_uv_extras.py`). The dispatcher's code-level default — a `web_fetch` entry with no `backend:` key still routes to camoufox — is pinned by `backend/tests/test_web_fetch_dispatcher.py`; the browser auto-install by `backend/tests/test_ensure_camoufox.py` + `test_camoufox_fetch.py`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **`web_search` / `web_fetch` backends**                                                                 | `cd backend && uv run pytest tests/test_web_search_dispatcher.py tests/test_detect_searxng.py tests/test_camoufox_stealth_options.py -q`. Three silent failures. (1) **The container still has to start.** `scripts/detect_searxng.py` picks the engine out of `backend:`/`fallback:`, not a provider module path, so a matcher that only greps `deerflow.community.searxng` reads the shipped Tavily-first config as "no SearXNG" and stops auto-starting the container on every launch path, with nothing red because `skip` is a legitimate outcome (`TestDispatcherConfigIsRecognized`; `test_a_neighbouring_tools_backend_key_does_not_leak_in` because web_fetch carries a `backend:` too, and `test_searxng_as_the_fallback_counts` because it is the *fallback* that needs it now). (2) **Empty is not an error.** The web_search fallback fires only on a raised primary, never on a search that succeeded with zero results (`test_an_empty_result_set_does_not_trigger_the_fallback`), and an unconfigured primary promotes the fallback instead of failing (`TestAnUnconfiguredPrimaryPromotesTheFallback::test_a_keyless_primary_runs_the_fallback_with_no_error` — a clone with no `TAVILY_API_KEY` must still search). (3) **Camoufox stealth is optional; web_fetch is not.** A launch that fails with the anti-detection options retries bare (`test_a_rejected_stealth_option_retries_bare`), while a *missing browser* still raises rather than being masked by that retry (`test_a_missing_browser_still_raises_and_is_not_retried`) — collapsing those two turns §31's actionable `make fetch-browser` message into a second identical failure. `test_the_jina_proxy_key_does_not_reach_the_browser` keeps web_fetch's jina `proxy:` out of the browser's options.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Camoufox + SearXNG auto-update** (see _Automatic updates_)                                            | `scripts/update_camoufox_searxng.py` refreshes both; `scripts/searxng.sh` has an `update` subcommand (pull + recreate-if-running); `scripts/serve.sh` runs the updater `--if-stale 24` in the background (opt out `DEER_FLOW_AUTO_UPDATE=0`); `scripts/install_auto_update.py` + `make auto-update{,-install,-uninstall}` manage the daily `systemd --user` timer. Pinned by `backend/tests/test_update_camoufox_searxng.py`, `test_install_auto_update.py`, `test_searxng_update_script.py`. If upstream restructures `scripts/serve.sh`, re-add the throttled background `--if-stale` hook after the SearXNG block.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **PDF/Office conversion**                                                                               | `pymupdf` extra (`pymupdf4llm`) present in `backend/packages/harness/pyproject.toml`. The feature stays off by default, and the converted-Markdown companion write (distinct names for multiple convertibles, never clobbering a same-request user `.md`) is pinned by `backend/tests/test_uploads_router.py` (`test_upload_files_does_not_auto_convert_documents_by_default`, `test_upload_files_two_convertibles_get_distinct_markdown_companions`, `test_upload_files_converted_markdown_does_not_overwrite_user_markdown`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Large documents + scanned-PDF OCR** (§25)                                                             | `cd backend && uv run pytest tests/test_context_budget.py tests/test_context_aware_tool_output.py tests/test_document_extraction.py tests/test_document_chunking.py tests/test_document_ocr.py tests/test_document_analysis.py tests/test_analyze_document_tool.py` — the asserts that are silent when broken: `test_cloud_window_keeps_every_configured_value` + `test_unknown_budget_is_a_no_op` (a configured limit is a ceiling the window may lower, never a floor it raises); `test_an_explicit_disable_is_never_turned_back_on` (`0` means no limit, in both the sandbox and `tool_output` configs); `test_the_published_budget_does_not_leak_past_the_tool_call` (the ContextVar is scoped to one tool call, so a budget cannot outlive the model that produced it); `test_summarising_happens_after_transcription_not_during_it` + `test_the_instruction_forbids_summarising` (folding the two passes is cheaper and loses content); `test_anchors_do_not_count_towards_the_character_total` (else a 200-page blank scan reads as 4KB of content and never trips the sparse check); `test_a_fully_failed_document_is_not_cached` (caching an all-failed transcript makes the failure permanent); `test_notes_that_overflow_are_merged_in_rounds` (the reduce is hierarchical, or a long document just moves the overflow downstream); `test_the_ceiling_bounds_a_large_window` (`max_chunk_chars` reaches the chunker; a dead ceiling hands a 128K-window model ~55K tokens per map call); `test_a_capped_read_hands_back_the_part_to_resume_from` + `test_resuming_reads_the_next_parts_not_the_first_ones_again` (`max_chunks` returns a *prefix*, binding only on a small window, so truncation is invisible against a cloud model); `test_a_document_past_the_window_is_routed_to_analyze_document` (the size beside an upload is the *compressed* PDF, so without the extracted extent the agent reads linearly); `test_context_window_mirrors_num_ctx` in `test_sync_ollama_models.py` (without it the routing guard short-circuits on `None` for every local model). Wiring: `documents:` in `config.example.yaml` (`config_version` 54, incl. `large_document_chars`); `analyze_document` registered in `tools/tools.py` behind `documents.enabled`; `_context_clamped` at the three `sandbox/tools.py` truncation sites; `_document_quality` in `uploads_middleware.py` (scan warning + large-document routing). Manual: upload a scanned PDF with `uploads.auto_convert_documents: true` and confirm `<current_uploads>` flags it as image-based instead of showing an empty outline. Drift harness (§25a): `cd backend && uv run pytest tests/test_bench_drift_eval.py -q`, plus `make drift-eval`; silent when broken: `test_a_judge_that_passes_a_run_missing_the_fact_is_flagged` (without the planted facts a verdict is one model's opinion of another's).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Reduce animations (default on)**                                                                      | `core/appearance` (`useReducedMotion`) + `components/reduce-motion-effect.tsx`; default pinned by `local.test.ts`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Full sandbox runs**                                                                                   | `skills/public/repo-runner/`; `sandbox.expose_ports` / `extra_capabilities` / `devices` in `config.example.yaml`, honored by `LocalContainerBackend`. Container default (any Docker/Apple Container runtime, even non-interactively) + per-thread mode: `backend/tests/test_configure_script.py` + `test_docker_sandbox_mode_detection.py`; toggle: `test_sandbox_toggle.py`, runnable without uv via `scripts/backend-python.sh` (`test_backend_python_fallback.py`); forwarded `bash_command_timeout`: `test_local_sandbox_command_timeout.py` and `test_aio_sandbox.py -k TestPerCallTimeout`. **Silent when broken:** a non-positive timeout must mean *unset* (upstream's `_effective_command_timeout` let `0` through as `hard_timeout=0`, aborting at once with the outcome unknown), and the remote path must **not** pass a per-call timeout as well (`test_skill_request_scoped_secrets.py -k shared_timeout`); `expose_ports`: loopback bind, and no host publish when the API port is unpublished — `test_aio_sandbox_local_backend.py -k expose_ports`; `devices`: only `/dev/kvm`, Docker only, never `--privileged` — same file, `-k device`; the VM recipe's commands pass the bash audit — `test_sandbox_audit_middleware.py -k vm_recipe` (the recipe itself has never been run: §*Full sandbox runs*). Private-repo git: `test_aio_sandbox_git_credentials.py` — the shell writes the helper into `$HOME/.local/bin`; without it git silently ignores `GITHUB_TOKEN`. |
| **First-run config seeding**                                                                            | `scripts/serve.sh::seed_missing_config` (and the equivalents in `deploy.sh` / `docker.sh`). Pinned by `backend/tests/test_serve_config_seed.py` (seeds `config.yaml` + companion config files on first run).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Passwordless by default** (§5)                                                                        | `scripts/serve.sh::apply_default_auth_mode` exports `DEER_FLOW_AUTH_DISABLED="${DEER_FLOW_AUTH_DISABLED:-1}"` after loading `.env` (pinned by `backend/tests/test_serve_auth_default.py`); both `.env.example` files document the `=0` opt-out. Backend honors it via `auth_disabled.py`, frontend via `core/auth/auth-disabled-user.ts` (both ignore it when `DEER_FLOW_ENV`/`ENVIRONMENT` is prod).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Dev-origin defaults (§5, LAN/Tailscale)**                                                             | `frontend/src/dev-origins.js::getAllowedDevOrigins()` returns `DEFAULT_DEV_ORIGIN_PATTERNS` (private-LAN + Tailscale) merged with `DEER_FLOW_DEV_ALLOWED_ORIGINS`, unless `DEER_FLOW_DEV_ALLOWED_ORIGINS_STRICT`; wired in `next.config.js`. Pinned by `frontend/tests/unit/dev-origins.test.ts` (runs the defaults through Next's real `isCsrfOriginAllowed` matcher).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Multi-user mode toggle** (§6)                                                                         | `deerflow/config/runtime_settings.py` (`is_multi_user_mode_enabled` / `set_multi_user_mode` / `resolve_owner_scope`, default ON) gates `thread_meta` `search`/`get`/`check_access` and run-store read helpers (writes keep the real owner); `GET`/`PUT /api/settings/multi-user-mode` (`app/gateway/routers/settings.py`, PUT admin-gated). Frontend toggle + confirm dialog in `account-settings-page.tsx` via `core/settings/multi-user-mode.ts`. Pinned by `backend/tests/test_multi_user_mode.py` + `frontend/tests/unit/core/settings/multi-user-mode.test.ts`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Cost overview + aux counters** (§7)                                                                   | `deerflow/runtime/aux_usage.py` records the four per-conversation sinks in `CHAT_AUX_CATEGORIES` — memory (`agents/memory/manager.py::_host_default_extraction_callback`), suggestions and prompt polish (`utils/oneshot_llm.py::run_oneshot_llm_with_usage`), and the goal check (`runtime/goal.py::evaluate_goal_completion`) — **write-through to the durable `deerflow/runtime/aux_usage_store.py`** (`<DeerFlow home>/aux_usage.sqlite3`, kill switch `DEER_FLOW_AUX_USAGE_DB=0`). **The quietest failure: a non-graph LLM call that takes a `thread_id` and is never given a category.** No `—`, no warning; the header simply prints less than was spent. Such a call needs a `CHAT_AUX_CATEGORIES` entry and a `record_aux_usage_metadata` call in the same change set — pinned by `test_aux_usage_wiring.py`. Pinned by `backend/tests/test_pricing.py`, `test_model_ids.py`, `test_aux_usage.py`, `test_aux_usage_wiring.py`, `test_thread_token_usage.py`, `test_thread_cost_robustness.py`, `test_input_polish_router.py`, `tests/blocking_io/test_aux_usage.py` + `frontend/tests/unit/core/threads/token-usage.test.ts`. **Run `test_thread_cost_robustness.py` for any change to pricing, the run stores, or the token-usage endpoint** — it holds three properties that are silent when broken: spend survives a restart (the aggregation counts every status that spent tokens, via `COUNTED_RUN_STATUSES` — narrowing it back to `success`/`error` makes a restart delete money from the header while the spend cap keeps charging), a mid-thread model switch is priced per turn at the model that ran it, and an edited message keeps its replaced turns in `total_cost` while excluding them from `steps[]` as `superseded_*`. **The aux registry's store is a local file, so its sync API blocks.** Re-pointing the suggestions route or the `token-usage` endpoint at `record_aux_usage` / `get_thread_aux_usage` instead of the `a*` wrappers fails the strict Blockbuster anchor — do not "fix" that by marking the anchor `allow_blocking_io`; restore the offload. Nor make the memory path async: it runs on the memory updater's loop-less debounce thread, which is why the durable store is its own SQLite file rather than the async runs engine. **Three things make this render `—`, none of which raises.** (1) Provider-id resolution (`pricing.py::_pricing_lookup_candidates`): buckets are keyed by the _provider-reported_ id, not the `config.yaml` one, so exact-only matching nulls every cost — pinned by `test_thread_token_usage.py::test_thread_token_usage_prices_provider_reported_model_ids`. (2) A bundled model with no `price:` block contributes nothing — pinned by `test_config_integrity.py::TestBundledModelPricing`. (3) The reported id can be _doubled_ (LangChain's `merge_dicts` concatenates equal `response_metadata` strings, so a provider sending several `finish_reason` chunks yields `deepseek/deepseek-v4-prodeepseek/deepseek-v4-pro`), which matches nothing and prices at zero — collapsed by `deerflow/model_ids.py::normalize_reported_model_name`, pinned by `test_model_ids.py` and `test_thread_token_usage.py::test_a_stream_duplicated_model_id_still_prices_and_is_named_once`. A bug report quoting a nonexistent model id is this one. **The second one has a delivery trap:** fixing `config.example.yaml` does **not** fix an existing install (`sync-api-key-models.py` skips active provider blocks; `merge_missing` cannot add a key inside a list entry), which is why `pricing.py` still derives a price from the `($in/out)` pair in `display_name` (pinned by `test_model_price_fields.py::TestBackwardCompatibility`) and why `TestBundledModelPricing::test_every_bundled_model_is_priced` requires a `price:` block on every bundled model. **Any change to the bundled model blocks must answer: does this reach a config that already exists?** `make doctor`'s `model pricing` check warns, naming the `—` symptom, when nothing configured can be priced. **A fourth failure is silent rather than visible:** an _expired_ promo — a promotion the provider has stopped still advertises a price nobody is getting. `TestBundledModelPricing::test_discounts_are_real_discounts_and_parse_their_expiry` pins that a bundled discount is below list and its `until:` parses (an unreadable one reads as _expired_); neither test knows whether the discount is still running, so re-verify live promos as step 6 of the [model audit](#auditing-the-model-list-settings--pricing). Cost is **per model everywhere**, the promo included: run buckets and the `aux` sinks are each priced at their own model's rate (`test_promo_total_is_model_aware_across_lead_subagent_and_aux`). Manual: run an Ultra-mode turn (so a subagent model is involved) and confirm the header shows a **green** dollar amount; on a discounted model the dropdown shows the green promo total beside the red standard one; on `—` the dropdown names the unpriced model. |
| **Explicit `price:` / `discount:` fields** (§17)                                                        | `cd backend && uv run pytest tests/test_model_price_fields.py tests/test_config_integrity.py tests/test_pricing.py` (source parity: the audit row's `test_audit_models.py`; dropdown: the next row). Covers: the field precedence (`price:` > legacy `pricing:` > a `($in/out)` pair in `display_name`), the additive discount, every expiry rule, that **no bundled model carries a price in its name**, that the two synced sources ship the same price, and that the dropdown renders the price from the field. Wiring: `deerflow/pricing.py` (`parse_discount_expiry`, `_raw_from_price_fields`, `_resolve_discount_window`), the `price`/`discount` fields on `ModelConfig`, the **factory exclude set** in `models/factory.py`, `ModelPriceResponse` on `GET /api/models`, `wizard/providers.py::MODEL_PRICES`, and `core/models/sorting.ts` (`resolveModelPrice`, `modelNameSegments`). **Four properties must not be "fixed" into their opposites:** (1) an expired discount is dropped in `build_pricing_map`, so it never reaches a `ModelPricing` and no consumer re-checks the window — do not add a second expiry check downstream; (2) an unparseable `until` and an unavailable clock both mean _expired_, never _eternal_; (3) `price`/`discount` must stay in the factory's exclude set, because `ModelConfig` is `extra="allow"` and an unexcluded key is forwarded into the provider client and from there into the completion request payload; (4) the display-name price **parser stays**, as the legacy path — `config_upgrade.py` cannot add a key inside an existing list entry, so every install written before this change is priced by that parser and nothing else. Manual: set a `discount:` with `until:` in the past and confirm the header and the dropdown both show only the standard rate; confirm the dropdown still shows a price at all.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Model dropdown sorting/grouping** (§8)                                                                | `cd frontend && pnpm test sorting` exercises the parse/sort/group logic (`frontend/tests/unit/core/models/sorting.test.ts`). Wiring: `core/models/sorting.ts` (`parseModelPrice` promo-aware, `parseModelProvider`, `sortModels`, `groupModelsByProvider`, `demoteLast`); preference `modelPicker` in `core/settings/local.ts`; shared UI `components/workspace/model-picker-controls.tsx` (`ModelPickerControls` + `ModelPickerList` + `ModelDisplayName`) used by the lead + subagent pickers in `input-box.tsx` and the sidecar picker in `sidecar/sidecar-panel.tsx`; **`components/workspace/model-select.tsx` (`ModelSelect`) is the same picker packaged for every other site** — `democracy-setup.tsx`, `settings/suggestions-settings-page.tsx`, `settings/subagent-settings-page.tsx`, `agents/agent-generator.tsx`, `agents/agent-settings-dialog.tsx` — pinned by `frontend/tests/unit/components/workspace/model-select.dom.test.tsx` and, structurally, `model-picker-sites.test.ts`. **Tests locate a picker by its own `data-slot="model-select"`, never by `getByRole("combobox")`** — that role belongs to whichever primitive is underneath, so it vanished when the primitive was swapped and took `suggestions-settings.spec.ts` down with a 30s timeout while the product itself was fine. `model-picker-sites.test.ts` fails in milliseconds on both halves of that (a dropped `data-slot`, or any spec driving a model picker by the combobox role); i18n keys in `core/i18n/locales/{en-US,zh-CN}.ts`. **Row layout** (provider first, price pinned to the right edge, weights + window on the second line) is `modelRowParts` + `ModelPickerRow`, pinned by `sorting.test.ts` (`parseModelProviderLabel`, `formatModelSize`, `formatContextWindow`, `modelRowParts` — including the legacy name whose price group must be removed _whole_ rather than leaving `GLM-5.2 ( → )`), by `model-select.dom.test.tsx` (the provider leads the row, the price span carries `ml-auto`, a local model's `id · GiB · K ctx` line, and grouped mode dropping the per-row provider), and structurally by `model-picker-sites.test.ts`, which fails any component driving `ModelPickerList` without `ModelPickerRow`. **Upstream's rival picker** (`model-picker-content.tsx`: favorites, no search) must not be wired into `input-box.tsx`/`sidecar-panel.tsx`, and its e2e spec `model-favorites.spec.ts` is deleted on each sync that brings it back — `model-selector-overflow.test.ts` fails both directions; why, and the integration path: §8. Manual: open the dropdown → Sort (Default/Name/Price), direction toggle and Group-by-provider appear and reorder the list; prices render green against the right edge and the discounted entry shows its red list price beside the green promo. A whole name turning green, or an uncoloured price, means `modelNameSegments` drifted from `price:`. Then **close** the dropdown on a discounted model at a narrow width: clipping means the `w-full` on the three `ModelSelectorName` triggers was dropped (§8) — CSS with no unit test, so it needs the eye. Then check a non-chat screen (Democracy setup, Settings → Suggestions/Subagents, the agent generator, a custom agent's dialog): a plain grey list means a site was added without `ModelSelect`. |
| **Live chat slots** (§9)                                                                                 | `cd frontend && pnpm test live-chat-slots` covers the pure model (`frontend/tests/unit/core/threads/live-chat-slots.test.ts`: one slot per thread, the ceiling **declining** rather than evicting, a stable key surviving a new→real promotion) and the provider (`live-chat-slots-busy.dom.test.tsx`). Wiring: the live chat is `components/workspace/chats/chat-instance.tsx` (**fully controlled**, own provider stack via `chat-providers.tsx` with a per-instance `storageScope`); `keep-alive-chat-viewport.tsx` is mounted in `workspace-content.tsx` **above** the route inside `LiveChatSlotsProvider` and renders one instance per slot (only the active shown, the rest `display:none`); `[thread_id]/page.tsx` is a thin registrar in app builds and the classic inline `<ChatInstance>` in static-demo; state in `core/threads/live-chat-slots-context.tsx`; `ChatBox` panel ids keyed by thread id (not pathname). **The user-managed tab strip this replaced is gone on purpose** (folders do that job, §32) — a sync that reintroduces `chat-tabs*`, `/api/settings/chat-tabs` or a `chatTabs.*` i18n block is re-adding a removed feature, not restoring one. **If upstream restructures `[thread_id]/page.tsx`,** re-extract its body onto `chat-instance.tsx` and keep the registrar/classic split; watch for a barrel (`components/workspace/chats/index.ts`) import of the client viewport into the server `workspace-content.tsx` (import the file directly to keep the `"use client"` boundary). **Upstream may also extract the same body into a _new_ file** — #4765 added `chats/chat-page.tsx`, a slot-less duplicate missing the fork's cost header. An _add/add_ reports no conflict, so the duplicate silently becomes where upstream's future chat work lands; it is **deliberately deleted in this fork**. Port any delta into `chat-instance.tsx` and delete it again. |
| **A conversation's cost survives an edit** (§7)                                                          | `cd backend && uv run pytest tests/test_thread_cost_robustness.py -k EditingIntoAVersionThread`. An edit branches into a **new thread id**, so aggregating the open thread alone reported a total lower than the money spent *and* a chart missing the turns still on screen. `app/gateway/edit_version_family.py` resolves the family from thread metadata (`deerflow_edit_version*`, written by `frontend/src/core/threads/edit-versions.ts` — renaming a key on one side silently returns every conversation to single-thread costing), and the endpoint sums every member while charting only the open lineage. The asserts that are silent when broken: the version thread reports the **whole family's** total, its chart includes the inherited turn that ran in the *parent* thread, `sum(steps) + superseded_cost == total_cost` still holds across the branch, and reading the original wording through the `‹ 1/2 ›` switcher reports the **same** total. Degradation is deliberate and pinned too — no thread store, or a looping parent link, costs the open thread rather than failing the request. `is_single_thread` keeps an unedited conversation on the old path byte-for-byte. |
| **A chat remembers its own model** (§36)                                                                 | `cd backend && uv run pytest tests/test_thread_workflow_metadata.py` + `cd frontend && pnpm test thread-workflow thread-context-account-boundary && pnpm test:e2e thread-workflow-memory`. Silent failures: a loose value guard hands the `updated_at` exemption to arbitrary metadata (the sidebar stops re-sorting); a promotion without `copyThreadContextOverride` + `recordOnPromotion` (`onStart`) forgets the model on turn one; without `workflowChanged` the composer PATCHes every render; and a `resolveThreadContext` that pins its fallback as the chat's override (passwordless has no account sync) makes the chat refuse its record, then PATCH the fallback over it. |
| **A run reports its model** (§36) | `cd backend && uv run pytest tests/test_thread_runs_page.py -q`, `pnpm test:e2e child-thread-model`. Silent: `RunResponse.model_name` dropped from `_record_to_response` (`test_run_reads_return_the_effective_model`): extension threads then show and record the browser default. |
| **Update dependencies button** (§37)                                                                     | `cd backend && uv run pytest tests/test_dependency_update.py`. `POST`/`GET /api/settings/update-dependencies` drive `scripts/update_camoufox_searxng.py` on demand from **Settings → Maintenance**. Four properties, each a way it could be worse than absent: single-flight (two concurrent `docker pull`/`camoufox fetch` runs fight over the same files), the POST **returns without doing the work** (holding it open outlives every reverse-proxy read timeout), one component failing or hanging never sinks the other, and the admin gate — this runs commands on the host and takes **no** caller input. |
| **Concurrent chats** (§21)                                                                              | `cd backend && uv run pytest tests/test_concurrent_thread_runs.py` pins that two threads stream at once (the cross-thread test rendezvouses, so a process-global run lock times out instead of passing) and that two runs in one thread still serialize. `cd frontend && pnpm test run-disconnect` (plus the Live chat slots row) covers the frontend halves: every `thread.submit` sends `onDisconnect: "continue"` (the Gateway's default is `"cancel"`, and the SDK's own is derived from the `streamResumable` flag `sanitizeRunStreamOptions` strips — so it must stay explicit); `syncRoute` **retains** the slot it is leaving while that slot is streaming instead of dropping it (not retained when the slot has no real thread id yet; a full set declines rather than evicting); returning to a background chat **adopts** its instance rather than mounting a second one on the same thread; and the slot is **released** once its run leaves `busyKeys` — via an effect, so it never pre-empts the stream's own `onFinish` notification. `pnpm test:e2e concurrent-chats` is the whole user story in one run: prompt chat A with its SSE response withheld, navigate to chat B, assert both `[data-slot-key]` instances are mounted, send in B and get its answer while A is still unanswered, then release A, watch the background slot drop back to one, and reopen A to find its answer. Ollama half (inside the Ollama daemon lifecycle row; `-k "Parallel or concurrency"`): `ollama.num_parallel` parsing, CLI-over-config precedence, N slots dividing the sized `num_ctx`, slots counted in the contention warning, and the `make doctor` line.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Currency spend caps** (§10)                                                                           | Runs inside the fourth critical check, which covers the config/window math, the window aggregation (runs + auxiliary counters, owner-scoped), and the in-run warn / hard stop. Wiring: `deerflow/config/spend_budget_config.py` + the `spend_budget:` block in `config.example.yaml`; `deerflow/runtime/spend_window.py`; `app/gateway/spend_budget.py`; the **HTTP 402** admission refusal and the `__spend_budget` baseline injection in `app/gateway/services.py::start_run`; `SpendBudgetMiddleware` appended in `agents/lead_agent/agent.py` after `TokenBudgetMiddleware`; `RunJournal.current_token_usage_by_model()`; `scripts/doctor.py::check_spend_budget`; the header line via `GET /api/threads/{id}/token-usage -> spend_budget` and `core/threads/token-usage.ts::threadTokenUsageToSpendBudget`. **The pricing module moved into the harness** (`deerflow/pricing.py`) because the in-graph middleware may not import `app.*`; `app/gateway/pricing.py` is a re-export shim, and `test_pricing.py::test_gateway_shim_re_exports_the_canonical_helpers` fails if it rots. **Three invariants that are easy to break and silent when broken:** (1) an unpriced model must contribute **0**, so a fully local run is never blocked — pinned by `TestLocalModelsAreFree` and `TestLocalRunsAreNeverBlocked`; (2) in-run spend must come from the journal's **per-model** accumulator, or a cheap subagent gets billed at the lead's rate and the cap fires early on exactly the setup this fork recommends (`test_a_cheap_subagent_is_billed_at_its_own_rate`); (3) with nothing priced the feature must **self-disable with a reason**, not enforce against a permanent zero (`TestSelfDisabling`). Invariant (1) has a dark mirror: a model whose _reported_ id arrived doubled (see the cost-overview row) also prices at zero, so the cap silently stops capping on exactly the provider whose stream is affected — `_message_model_name` normalizes it through `deerflow/model_ids.py`, pinned by `test_spend_budget_middleware.py::test_a_stream_duplicated_model_id_still_counts_against_the_cap`. If upstream restructures `services.py::start_run`, re-add the admission check before `create_or_reject` and the baseline injection after `inject_authenticated_user_context` — the baseline key is `__`-prefixed precisely so `build_run_config` strips a caller-supplied copy. Manual: set a tiny `daily_limit`, run a turn on a priced model (header **Budget left** goes red, the next message 402s), then repeat on a local model and confirm it is never blocked.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Alembic merge points** (see _[Upstream sync](#upstream-sync)_)                                        | Runs inside the third critical check. Two heads are loud (bootstrap refuses to start); the row is for the *silent* wrong fix. Re-parenting one branch onto the other's tip also yields one head and passes everything else, while a database stamped at the re-parented revision reads as at head with the other branch's DDL never applied. Asserts one head, every merged tip still an ancestor of it, and each branch root still naming its original parent — so fix a collision with another merge revision, never a re-parent. `0027_merge_preferences_mcp_tasks` is the third instance (2026-09-22), which also caught **upstream re-parenting its own** `0023_user_preferences` onto `0023_run_change_seq` (#5405) — recorded, not reverted: upstream owns that branch and ships `0025_repair_run_change_seq` for the databases it stranded. Upstream migration tests assuming a linear chain must target the fork's merge points, or they build a `runs` table with no `pricing_snapshot` and the ORM fails on it. |
| **Automated upstream sync** (see _[Upstream sync](#upstream-sync)_)                                     | `cd backend && uv run pytest tests/test_upstream_sync.py` covers parsing this checklist out of FORK.md, the PR body for clean and conflicted merges, gate rendering (pass / fail / **skip**, which must stay distinguishable — a skipped gate reading as green is how a conflicted sync looks mergeable), the 65536-character GitHub body limit (the body renders past it today, so **pay for a new row by shortening one** — see [How to use this file](#how-to-use-this-file)), and workflow invariants. Wiring: `scripts/upstream_sync.py`; `.github/workflows/upstream-sync.yml` (weekly + `workflow_dispatch`). **The body is generated from this section, never copied**, so the two parsers are load-bearing: gates come from the `- [ ]` lines and features from the table rows, and renaming this heading or restructuring the table silently empties the PR body (`test_the_real_fork_md_parses` guards it). Workflow invariants pinned by tests: `git merge` never `git rebase`, no `--force` in any form, and the PR step under `if: always()` so a conflicted merge still surfaces.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Tailnet publish + origins** (see _Reaching the stack over Tailscale_)                                 | `cd backend && uv run pytest tests/test_detect_tailscale.py` (`test_docker_dev_tailnet.py`: second critical check). Wiring: `scripts/detect_tailscale.py`, `scripts/tailscale_lib.sh` (sourced by **both** `scripts/docker.sh` and `scripts/deploy.sh`), `docker/docker-compose.tailscale.yaml`. **Three properties must not be "fixed" into their opposites:** `scripts/docker.sh` must keep passing an **absolute** `--env-file $PROJECT_ROOT/.env` (it `cd`s into `docker/`, so without it the root `.env` stops reaching `ports:` — silently); the overlay's `${DEER_FLOW_TAILSCALE_IPV4:?…}` must keep no default (an empty value would collapse the mapping to a `0.0.0.0` wildcard); and no launch path may run `tailscale serve` or `tailscale serve reset` (Serve config is global to the machine and may hold the user's other rules). The opt-out is read from `.env` via `--env-file` (`TestLaunchLibraryHonorsDotenv`), and both paths warn while `ip_nonlocal_bind` is 0 (`TestNonlocalBindWarning`). Manual: with Tailscale up, `make docker-start` prints a `📱 Tailnet:` line and the URL answers from another tailnet device; with Tailscale down, nothing extra is published.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **Per-step cost chart** (§7)                                                                            | `cd backend && uv run pytest tests/test_thread_step_costs.py` (per-run aggregation ordering, per-model step pricing, the promo basis, memory/SQL parity) + `cd frontend && pnpm test cost-chart && pnpm test cost-per-step-chart`. Wiring: `by_run` in `aggregate_tokens_by_thread` (both stores, via `new_per_run_usage_entry`/`add_per_run_model_usage` in `runs/store/base.py`); `steps[]` on `GET /api/threads/{id}/token-usage`; `core/threads/cost-chart.ts` geometry; `components/workspace/cost-per-step-chart.tsx`. **Two properties must not be "fixed" into their opposites:** an unpriced step stays `null` (a zero draws a column on the floor that reads as "this turn was free"), and the y axis stays anchored at zero (a non-zero baseline exaggerates the gap between turns — the standard way a spend chart misleads). The last cumulative point must equal the headline total; a change that makes those two disagree has the chart contradicting the number printed directly above it. The exception is a conversation whose turns an edit or regeneration **replaced**: those runs leave `steps[]` but stay in `total_cost`, so there the identity is _chart + `superseded_cost` = total_. Putting superseded runs back into the series is the regression to watch for — it silently shows more steps than the conversation has turns. Pinned by `tests/test_thread_cost_robustness.py::TestEditingAnEarlierMessage` and, across an edit's thread branch, `::TestEditingIntoAVersionThread`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Deterministic cleanup of an abandoned embedded stream** (fork patch in an upstream file) | `cd backend && uv run pytest tests/test_client_stream_cleanup.py tests/test_client_langfuse_metadata.py` — `DeerFlowClient._stream_turn` holds its `_stream_with_sandbox_lease_cleanup` wrapper in a `with closing(...)` instead of leaving it as the `for` loop's anonymous iterator. **The fix is one line wide and 120 lines tall (the loop body re-indents), so a sync will conflict here; re-apply it rather than taking upstream's side.** Left unwrapped, the wrapper is finalized by refcount during frame teardown — *after* `stream()`'s `finally` has run `reset_trace_id`, and only at GC for a caller that drops the generator without closing it. Two things ride on that timing and neither raises: the **sandbox execution lease** stays held past the end of the turn, and the agent's own cleanup logs and callbacks correlate with **no trace id**. The assertion that actually pins it is `test_closing_the_stream_releases_the_lease_inside_the_turns_trace_binding` — checking merely *that* the lease came back passes on the broken code too, because frame teardown releases it either way; only the trace id bound *at release time* separates them. Upstream carries the trace half as `test_stream_abandoned_generator_cleanup_stays_inside_trace_binding`, which was red on `upstream/main` itself when this was found. **If a later sync brings an upstream fix, delete this row and the fork test with it** — do not keep two mechanisms. |
| **Model & pricing audit** (see _[Auditing the model list](#auditing-the-model-list-settings--pricing)_) | `cd backend && uv run pytest tests/test_audit_models.py` covers marker-block parsing, the wizard-bundle load, each drift kind, **new-candidate discovery** (newer than the lab's newest bundled entry, non-variant, inside the 60-day window, capped per lab), internal consistency, source parity, the report, and the CLI exit codes. Wiring: `scripts/audit_models.py`; `.github/workflows/model-audit.yml` (weekly + `workflow_dispatch`); `scripts/fixtures/model_audit_stale_catalog.json`. **The fixture is the audit's own regression test** — the workflow's first step asserts it still produces findings, because a broken audit reports "no drift" forever and every clean run afterwards is a false all-clear. Regenerate it if the bundled roster changes (the generator is described in the fixture's `_comment`). **Three properties must not be "fixed" into their opposites:** an unreachable provider yields _zero_ findings, never "every slug retired"; the job must keep exiting 0 on findings (the issue is the signal, not a red tick); and a `new_candidate` must keep expiring after 60 days, or a model the maintainer declined becomes a weekly issue that can never be closed. **The fixture deliberately covers four drift kinds, not five:** a `new_candidate` is judged against a 60-day window, so a committed fixture would stop producing one the moment its dates aged out — discovery is pinned by `TestNewCandidates` with an injected clock instead, and the fixture stays time-independent. Manual: `python3 scripts/audit_models.py --catalog scripts/fixtures/model_audit_stale_catalog.json` and confirm all four drift kinds appear with a suggested diff.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **PWA + push notifications** (§16)                                                                      | `cd backend && uv run pytest tests/test_web_push.py` plus `cd frontend && pnpm test push` cover VAPID key reuse and file mode, subscription storage (dedupe, cap, https-only), pruning a dead subscription, the run-duration threshold, and the browser-support detection. Wiring: `frontend/public/{manifest.webmanifest,sw.js,icons/}`; `metadata`/`viewport` in `src/app/layout.tsx`; `core/notification/push.ts`; `app/gateway/{web_push.py,routers/push.py,run_notifications.py}` (router registered in `app.py`, delivery composed into `deps.py::_build_run_completion_hook` **after** the scheduled-task hook); the push helpers + shared `_write_state` in `deerflow/config/user_ui_state.py`; the `webpush` extra in `packages/harness/pyproject.toml`. **Four invariants that are silent when broken:** (1) VAPID keys must be reused — regenerating invalidates every subscription with no error anywhere; (2) `vapid.json` is opened `0600`, not chmod'ed after; (3) the insecure-context branch must stay **first** in `detectPushSupport`, or a plain-HTTP LAN user is told service workers are unavailable and goes looking for a browser setting that does not exist; (4) `notify_run_completed` must never raise — it runs on the run-completion path. The service worker deliberately caches nothing; do not add asset caching without a version/cleanup strategy. Manual: open over `https://…ts.net` from a phone, install to the home screen, enable background notifications, send the test push, then run something long with the app closed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Cost-aware subagent routing** (§15)                                                                   | `cd backend && uv run pytest tests/test_model_routing.py` plus `cd frontend && pnpm test lifecycle` cover requirement derivation, capability filtering, rule ordering, the precedence rule, config validation, and the card plumbing. Wiring: `deerflow/subagents/routing.py`; `deerflow/config/model_routing_config.py` + `AppConfig.model_routing`; `task_tool.py::apply_routing_policy` (called after the per-thread override is read, before the executor is built, and it also sets `model_override` so the executor's own re-resolution cannot discard the route); the `routing` key on `task_started`; `core/tasks/lifecycle.ts::normalizeRouting`. **Three invariants that are silent when broken:** (1) an explicit per-thread selection must short-circuit _before_ the policy runs — "considering" it is not the same as standing down; (2) requirement derivation must stay free of any model call, or the decision becomes non-deterministic and costs money; (3) capability filtering must stay inside the preference loop, or a cheap model with `supports_tools: false` gets routed a tool-using subtask and the turn fails. `task_tool` resolves the config defensively (an unreadable `config.yaml` means "no policy", never a failed delegation) — `test_task_tool_core_logic.py` runs without a config and will catch a regression here. Manual: configure a `needs_tools: false` rule, run an Ultra-mode turn that delegates an extraction subtask, and confirm the card shows `(via <rule>)` with the reason in its tooltip.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Model fallback chains** (§14)                                                                         | `cd backend && uv run pytest tests/test_model_fallback.py` covers the failure/decision classification, chain resolution, the wrapper (sync + async, `bind_tools` across members), and the factory wiring. Wiring: `deerflow/models/fallback.py`; `ModelConfig.fallback` (and its entry in the factory's **exclude** set — `ModelConfig` is `extra="allow"`, so an unexcluded key is forwarded into the provider constructor and then the request payload); `deerflow/config/model_fallback_config.py` + `AppConfig.model_fallback`; `models/factory.py::_wrap_with_fallbacks`. **Four invariants that are silent when broken:** (1) unrecognized errors must keep returning `False` from `should_fall_back` — defaulting to retry doubles the cost of every bug; (2) intentional stops (interrupt, budget, guardrail, 401/403) must never fall back, or a spend cap becomes a spend multiplier; (3) chain members must keep being built with `_is_fallback_member=True`, which is what makes cycles inexpressible rather than merely unlikely; (4) the wrapper must return the serving model's result untouched, or `token_usage_by_model` bills a cloud fallback at the local model's rate of zero. Manual: point a local model's `fallback:` at a cloud model, stop the Ollama daemon mid-session, and confirm the turn completes on the fallback and the header attributes its cost to the cloud model.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Backup / restore** (§13)                                                                              | `cd backend && uv run pytest tests/test_backup.py`. Wiring: `scripts/backup.py`; `backup` / `restore` in the root `Makefile`. **Silent when broken:** (1) credentials stay excluded by default (`SECRET_PATTERNS` must match `users/*/integrations/` and `.env`); (2) the archive is created `0600` via `os.open`, never chmod'ed after; (3) extraction keeps `filter="tar"` (`data` strips the `0700` credential modes); (4) each SQLite file is an online-backup-API snapshot with its `-wal`/`-shm` left out, and restore drops stale sidecars — a plain file copy passes every other test and loses committed rows when a write lands mid-archive (`-k mid_archive`). A failed `pg_dump` keeps aborting. Manual: `make backup` with the stack up, `python3 scripts/backup.py inspect <archive>`, restore into an empty directory. |
| **Dev stack runs as the host user** (_Dev stack file ownership_)                                        | `cd backend && uv run pytest tests/test_dev_stack_host_user.py`. **Silent when broken:** a compose `user:` on the gateway (the named volumes stay root-owned and `uv sync` fails), a default for `DEER_FLOW_UID` (a guessed uid takes the user's files), or `docker.sh` losing `ensure_host_user_ids` — the stack still boots, as root, and root-owned files return to the checkout. Manual (Linux): after `make docker-start`, `find . -user 0 -not -path '*/node_modules/*'` prints nothing. |
| **Deployment exposure check** (§12)                                                                     | `cd backend && uv run pytest tests/test_exposure.py` covers the bind classification, the fact resolution (`.env` vs. process env precedence, `runtime_settings.json`, sandbox mode), every tier, and the doctor rows. Wiring: `scripts/exposure.py`; `scripts/doctor.py::check_deployment_exposure` in the new **Deployment** section; the `--surface docker` call at the end of `scripts/deploy.sh` and `--surface local` at the end of `scripts/serve.sh`. **Two things are easy to break silently:** (1) the local surface must stay pinned to the wildcard — it reads `docker/nginx/nginx.local.conf`'s address-less `listen 2026;`, so if upstream gives that config an explicit address, update `LOCAL_BIND_SOURCE`/`resolve_facts` or the check will report a bind the stack does not use; (2) `classify_bind_host` must test the Tailscale ranges **before** `is_private`, because Python classifies CGNAT (100.64.0.0/10) as private and the two tiers are deliberately different. The check must never return `fail` — a deliberately exposed home lab is not a broken install. Manual: `python3 scripts/exposure.py --surface docker`, then set `BIND_HOST=0.0.0.0` in `.env` and confirm the tier moves to `open-network` and names each contributing setting.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Spend history page** (§11)                                                                            | `cd backend && uv run pytest tests/test_console_router.py -k ConsoleSpend` covers `GET /api/console/spend`: the three groupings (model / thread / feature) agreeing with the total, unpriced models named and sorted last, the window boundary, the no-pricing state, and the 503 on the memory backend. Wiring: `ConsoleSpendResponse` in `app/gateway/routers/console.py`; `AuxUsageStore.aggregate()`; `frontend/src/core/spend/*`; `frontend/src/app/workspace/spend/page.tsx`; the sidebar entry in `components/workspace/workspace-nav-chat-list.tsx`; i18n `spend.*` in both locales. The page must keep reusing `pricing.py` rather than recomputing cost — a second formula is how the page and the chat header start disagreeing about the same run. Manual: open **Spend** in the sidebar and confirm the tables' totals match the summary tile for the same window.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Token usage input/output split** (§48) | `cd frontend && pnpm rstest run tests/unit/core/usage` and `cd backend && uv run pytest tests/test_console_router.py -k "split or carries or unattributed" -q`. Silent on a sync that takes upstream's `usage-overview.tsx` with its tests: `a total without its split is shown as unattributed, not folded into input` and `cached is a part of input and never exceeds it`. |
| **Gaslight mode — edit into a hidden version** (§18)                                                    | `cd backend && uv run pytest tests/test_threads_router.py -k answer` covers the answer half end to end: the branch rewrites only the edited assistant message, the run-event seed carries the replacement (the feed reads events, not the checkpoint), a branch without the pair is byte-unchanged, and every half-specified or out-of-turn rewrite is refused. `cd frontend && pnpm test edit-version-answer && pnpm test edit-versions && pnpm test pending-edit-send && pnpm test "core/messages/utils"` covers the version model (group keying on the base message id, lineage resolution, descendants inheriting an ancestor's position, the malformed-entry guards), the session-storage hand-off (read consumes it, so an edit never replays twice), and the per-turn edit anchors. `pnpm test:e2e edit-message-versions` drives the whole flow: edit a middle turn, land on the version with the earlier history and without the replaced answer, **the inherited answer still rendered above the replayed turn**, one sidebar entry pointing at the version, `2/2` on the edited message, switch back to `1/2`. That order assert is load-bearing and depends on a fixture contract: the mocked feed must stamp one `run_id` per **turn**, as the gateway's branch seed does (`branch-seed-{thread}-{n}`). A per-thread id makes the inherited answer look like this turn's own output, `restoreLocalTurnMessageOrder` drags it below the new human, and the switcher — anchored on that answer — silently disappears. Wiring: `core/threads/edit-versions.ts` (model + metadata keys), `pending-edit-send.ts`, `useCreateEditVersion` / `useSetActiveEditVersion` in `hooks.ts`, `chats/use-edit-versions.ts`, `messages/message-version-switcher.tsx`, `MessageList`'s `onEditMessage` / `editVersionSwitchers`, the `deerflow_edit_version` filter in `thread-search-query.ts`, and the active-version hop in `pathOfThread`. **Five things are silent when broken:** (0a) an **answer** edit must not park a pending send — the branch already carries the rewritten answer, so parking one replays the assistant's words as the user's next message; (0b) answer groups must stay namespaced (`answer:<id>`) — an answer edit on turn _k_ and a prompt edit on turn _k+1_ branch from the same message, so a shared key renders both version sets on both; (1) groups stay keyed on the **base message id** — a turn-index key merges lineages that only share an ordinal; (2) `pathOfThread` keeps honouring `deerflow_edit_active_version`, or the sidebar entry reopens version 1 forever and the edit reads as lost; (3) `takePendingEditSend` keeps _removing_ on read — a non-consuming read replays the edited turn on every remount. If upstream restores a Branch button on the assistant action row, decide deliberately: this fork removed it on purpose. Manual: edit the first message of a chat (the no-branch path), confirm the switcher appears, then reload from the sidebar and confirm you land back on the edited version.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Local image generation** (§23)                                                                        | Its tests all run under §26 (superset; re-check with `--collect-only` if that `-k` narrows). Properties §26 does not state: the template contract (typed parameters only, an unbound parameter refused rather than ignored, no path traversal in a template name, and a patched graph that cannot leak back into the cached template), validation against `/object_info` naming the node that moved _before_ anything is submitted, checkpoint resolution from the loader node's own enum (request → config → first installed) and the "not installed" message that lists what is, the SSRF guard being **used** with its documented `allow_private_addresses` opt-out rather than bypassed, the submit → poll → fetch loop against a mock transport including its wall-clock timeout, and the detector reusing an already-running ComfyUI instead of starting a second one. **Silent when broken:** the saved `<name>.workflow.json` must equal the graph that actually ran and must not carry binding metadata (otherwise "reproducible by hand" quietly stops being true); the reported seed must be the seed that reached the graph (otherwise every iteration is a fresh random draw and critique is noise); the active tool entries and the launch-time provisioning are **one decision** and must move together (owned by §26, which pins it); and the compose port must stay loopback-bound — the ComfyUI API has no authentication and can read and write host files. Manual: `make dev` on a GPU machine with no ComfyUI running, confirm the bundled container comes up on its own, ask for a picture, confirm the PNG opens in the artifact panel and that the sidecar workflow file loads in ComfyUI and reproduces it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **GPU residency arbiter** (§23)                                                                         | `cd backend && uv run pytest tests/test_gpu_arbiter.py` (doctor half runs under §26). Covers the computed policy (a small card resolves to `exclusive`, a bigger one to `shared` **on its own**, an unknown estimate or unknown budget falls back to exclusive and names why), eviction on acquire _and_ self-eviction on release, residency re-read from the services on every acquire, the `nvidia-smi` tiebreak that evicts when VRAM is held while no tenant claims it, serialization of two concurrent generations, the honest timeout instead of an unbounded queue, and the doctor row for VRAM held while idle. **Silent when broken:** Ollama's unload must stay a **per-request** `keep_alive: 0` — writing it globally reintroduces the subagent cold starts `ollama.keep_alive` exists to prevent; a cloud tenant must remain not-resident rather than gaining a branch of its own; and dropping the release-time self-eviction leaves the diffusion weights on the card, which does not fail, it just makes the next chat turn several times slower. Manual: with a local lead configured, generate twice in a row and confirm `nvidia-smi` shows an empty card between generations.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Refine loop and local video** (§23)                                                                   | `cd backend && uv run pytest tests/test_refine_session.py tests/test_comfyui_video.py` covers the frozen rubric (3–6 checkable criteria, a verdict that may not judge anything outside them, every criterion judged each round), the **server-held** counter and wall-clock budget refusing iteration N+1 with a reportable message — asserted at the tool boundary, not just in the model layer — the one-named-change rule on a retry, the session JSON audit trail, evenly spaced still selection with both endpoints included, the contact sheet, and the video tool's own timeout. **Silent when broken:** the video budget must stay a separate config value (sharing the image timeout abandons working clips; inheriting `sandbox.bash_command_timeout` abandons them sooner); a contact-sheet failure must never lose the clip that took minutes to render; and the skill's instruction text is asserted too — the seed discipline, "only view the newest result each round", the `view_image` vision constraint, and the refusal to open a second session to get around the cap are load-bearing sentences, not prose. Manual: ask for a deliberately vague image and confirm it converges within the cap; ask for an impossible one and confirm it abandons instead of spinning.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **ComfyUI on by default, models, and the generation page** (§26)                                        | `cd backend && uv run pytest tests/test_detect_comfyui.py tests/test_comfyui_models.py tests/test_comfyui_tools.py tests/test_doctor.py -k "Media or comfyui or Autostart or CLI"` plus `python3 scripts/pnpm.py rstest run image-generation workspace-header`. Covers the provisioning gate (Docker **and** a GPU start it; no GPU or no Docker holds and names the override; `DEER_FLOW_COMFYUI_AUTOSTART=0` honoured where it could run; a detector that raises reads as "no GPU"), the CLI words the launch scripts branch on (`bundled start` / `bundled hold` / `external <url>`), models-directory resolution for both integrations (bundled bind mount, `DEER_FLOW_COMFYUI_EXTERNAL_MODELS`, a container's own `…/models` mount, well-known paths, and the **refusal** when none answers), the install contract (no partial file survives a failed download or checksum mismatch, no silent replacement, a path-shaped name refused), and the setup page's handoff (stash consumed once, malformed stash discarded, the seed carrying pixel size and fallback sentence, prompt mode verbatim or write-both-halves, negative prompt dropped for a CFG-1 checkpoint, resolution snapped, capped per kind, refused rather than replaced when cleared). **Silent when broken:** active tool entries and launch-time provisioning must move together — the detector reads `config.yaml`, so commenting the entries out switches the feature off and active entries with nothing behind them fail at chat time; the tools must stay **bound** where no ComfyUI runs (that is what makes the agent fall back to the cloud skill) and `make doctor` must **skip** rather than warn there; the bundled container must stay out of the main compose project, or `up --remove-orphans` deletes it during an unrelated restart; `comfyui_models.py` must never fall back to the bundled directory for an external instance — that download succeeds and the model never loads; a `direct` prompt must reach the seed **verbatim**; the previewed size must be the snapped size that runs; and the **sidebar must offer no `/workspace/image` route** — the feature is deliberately unadvertised, so an entry re-added by hand or by a merge renders perfectly, fails nothing, and quietly puts it back in the shop window. Manual: `make comfy-models` against a running instance, `make comfy-model-add SOURCE=<url> TYPE=checkpoints`, then open `/workspace/image/new` directly (no sidebar entry leads there) → a prompt → confirm the composer is seeded, not sent, and the run produces a PNG.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Internet switch on the conversation** (§27)                                                           | `cd backend && uv run pytest tests/test_internet_toggle.py` plus `python3 scripts/pnpm.py rstest run internet-toggle`. The asserts that are silent when broken: **absent is not off** (only an explicit `False` opts out, so IM/TUI/scheduler callers keep their tools), the group classification is an **allowlist** (an unclassified group is dropped — a blocklist of `web`/`browser` passes everything else and ships the next provider group), **MCP and ACP tools go too**, a **subagent inherits** the switch from the parent run context, and the offline notice is appended to the _rendered_ prompt rather than a template placeholder an operator's saved `SYSTEM_PROMPT.md` would not have. UI wiring: `pnpm test:e2e internet-toggle` drives the composer control by its own `data-slot="internet-toggle"` — and because the composer is shared, a change to it means the **whole** `pnpm test:e2e`, not that one spec.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Tiered voice input** (§24)                                                                            | `cd backend && uv run pytest tests/test_voice_stt.py` plus `python3 scripts/pnpm.py rstest run voice-input`. The asserts that are silent when broken: `voice.allow_cloud_fallback` and `voice.stt.enabled` both default **false** and `resolveVoiceInputTier` returns `null` rather than `"cloud"` when neither local tier is available; `DEFAULT_VOICE_SERVER_CONFIG` keeps cloud off when `/api/voice/config` errors or is unreachable (fail closed, not open); `is_local_endpoint` treats Tailscale CGNAT `100.64.0.0/10` as local, so a tailnet STT service is not mislabelled as off-machine; the upload size cap refuses **before** the STT service is called; error text never echoes the service body (a transcript is speech); and `recorder.test.ts` proves the microphone track is stopped on all four exits — success, recorder error, failed construction, and abandonment. A regression in the first two reads as "voice still works" while audio goes back to the vendor.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **CAD model preview** (§56) | `cd examples/deerflow-extension-cad-preview && node --test` and `cd frontend && pnpm test:e2e cad-preview`. Silent when broken: `twenty file switches leave one live context…` (a leaked WebGL context blanks old previews only after about sixteen switches; §56 says why) and the bounding box against `report.json` (1000× off if the GLB is not read as metres). |
| **CAD design page** (§58) | `cd examples/deerflow-extension-cad-design && node --test && ../../backend/.venv/bin/python -m pytest tests -q`, `cd backend && uv run pytest tests/test_bundled_cad_design_extension.py tests/test_cad_design_end_to_end.py tests/test_sandbox_cad_image.py tests/test_extension_agent_runs.py -q`, `cd frontend && pnpm test composer-controls plugin-composer-controls plugin-thread-usage model-selector-overflow surfaces && pnpm test:e2e cad-design`; tokens in the first critical check. Silent when broken: the brief lost in the host's isolation wrapper and the version folders unread through the host routes (`test_cad_design_end_to_end.py`), the image's `FROM` off the pin, snapshot drift, a page-wide `composerControls.mount` or a shared `storageKey` (every design shows one selection and runs on another's model: `cad-design.spec.ts` "each design keeps its own model…"), `initial` not forwarded by `surfaces.ts`, a merging hold or a repair that stores a held selection (`surfaces.dom.test.ts`, `plugin-composer-controls.dom.test.tsx` "a selection per key, and the page's initial selection"), `messages` back on the checkpoint, a cursor computed from the filtered rows or a page that clears its history (`test_actions.py` `test_messages_survive_compaction` and `test_the_cursor_comes_from_the_host_page`, `history.test.mjs`), the detailed log's flag taken from the page or reaching a non-design run, or a recorder that changes the request (`test_traces.py`, `test_actions.py::test_the_detailed_switch_is_the_stores_never_the_pages`, `test_cad_design_end_to_end.py::test_a_logged_design_run_records_what_the_model_received`), an export that trains on a request's rewritten copy of an answer or on an earlier run's turns again (`test_traces.py::test_a_trainable_turn_is_the_answer_as_recorded_not_a_rewritten_copy`, `library.test.mjs` "ShareGPT makes each answer a target once"), the note beside the Ultracode brief (`test_a_detailed_cad_design_run_fits_in_every_mode`), `threadUsage` dropped from `plugin-surfaces.tsx` (`plugin-composer-controls.dom.test.tsx` "PluginSurfaces hands the page threadUsage, and it renders the indicator"; the key is optional, so tsc and the page only hide the slot). `cad_build` and the browser renderer were removed on purpose (§51); a sync must not restore them. |
| **CAD image smoke** (§58) | `make sandbox-cad-image && bash docker/sandbox-cad/smoke.sh` (Docker; CI `sandbox-cad-image.yml`): the cadkit loop inside the image as uid 1000 (render through `export --zip`, `guide`, `study`, `testpiece`, `compare`), which no offline test runs. |
| **CAD image sets itself up** (§58) | `cd backend && uv run pytest tests/test_sandbox_cad_image_script.py tests/test_sandbox_toggle.py tests/test_setup_wizard.py -q && uv run pytest tests/test_config_upgrade_script.py -q -k SandboxCadImageMigration`. Silent when broken: a launcher that stops calling `sandbox_cad_image.sh ensure` (a sync rewriting `serve.sh`, `sandbox-preflight.sh`, `deploy.sh`, `docker.sh` or `setup-sandbox.sh`; the two Docker launchers pass `--docker`) leaves a config on the local-only tag with no image after the next update, and every sandbox fails to start; an upstream move of the AIO pin moves the image's base, so the pin in `sandbox_toggle.py`, `config_upgrade.py`, `sandbox_cad_image.sh`, the Makefile and the Dockerfile moves together, and migration 80 matches only the old pin. |

**Integration points that tend to need a hand** (where upstream refactors collide with fork additions — check these first when tests fail): the AIO sandbox provider (upstream's cross-instance ownership store adds instance attributes that minimal test fixtures built via `__new__` must seed), the skills tool-policy path (upstream's dynamic `SkillToolPolicyMiddleware` vs. any fork static filtering — reconcile onto the middleware and drop dead build-time filters), `scripts/check.py`'s Docker diagnostics (any upstream test that mocks `run_command` with a strict dict must tolerate the extra `docker` calls), and the `task_tool.py` / `input-box.tsx` model-override plumbing.

For environments that cannot reach `github.com/bytedance/deer-flow` directly (e.g. network-restricted CI or sandboxed agents), the **Mirror Upstream** workflow (`.github/workflows/mirror-upstream.yml`, manual `workflow_dispatch`) fetches upstream `main` on a GitHub runner and publishes the delta as a git bundle on the `upstream-sync-data` branch of this fork. Fetch that branch, extract the bundle parts (`cat upstream-delta.bundle.part.* > upstream.bundle`), and `git fetch <bundle> upstream-main-mirror` to get full upstream history locally. (The workflow cannot push the mirrored branch directly: `GITHUB_TOKEN` is not allowed to create or update workflow files, and upstream regularly changes theirs.)

## The model bundle and its audit

**The shape the bundle must keep: every big name is reachable two ways.** That
is the whole design, and the audit below exists to keep both halves true.

- **Through OpenRouter, on a single key.** Each lab's critically acclaimed
  flagship carries an OpenRouter entry — Claude Fable 5.2 and Opus 5.5, Grok,
  GPT-6.2 Astra and GPT-6.2 Sol, Gemini, Kimi K3.1 Pro, DeepSeek, Qwen, MiniMax,
  Mistral Large, GLM, Llama, Nemotron — so a user holding nothing but an
  `OPENROUTER_API_KEY` still reaches all of them.
- **Through each lab's own API, with a fuller lineup.** That same flagship
  appears again in the lab's **home block**, this time beside its siblings:
  `ANTHROPIC_API_KEY` brings Fable 5.2, Opus 5.5, Opus 5, Sonnet 5.5, Sonnet 5 and
  Haiku 5.5, and `OPENAI_API_KEY`, `GEMINI_API_KEY`, `XAI_API_KEY`,
  `DEEPSEEK_API_KEY`, `DASHSCOPE_API_KEY`, `MOONSHOT_API_KEY`, `MISTRAL_API_KEY`,
  `MINIMAX_API_KEY` and `ZAI_API_KEY` do the same for their families. Holding a
  lab's own key is what buys the depth; the routed flagship covers everyone else.

**`config.yaml` is generated from whichever keys are in `.env`.**
`scripts/sync-api-key-models.py` runs on every launch path, reads the
environment, and uncomments exactly the `auto-model-config` marker blocks whose
key is present — one key produces one block, eight keys produce eight, and
neither case needs a hand edit. That is why a home block trimmed to a lone
flagship, or a home flagship with no OpenRouter twin, is a **finding** rather
than a matter of taste: it silently narrows what a given `.env` can produce.
`TestFirstPartyKeyCoverage` in `backend/tests/test_sync_api_key_models.py` pins
the machine-readable half of the rule; the prose copies it cannot read are step 3
of the audit.

**The bundled model list is a living list — keep it current.** Providers ship, rename, retire, and re-price models faster than upstream DeerFlow moves, so treat the roster as something to revisit periodically, not a one-time setup. Three things stay honest on each pass — _which_ models are bundled, their _format/settings_, and their _pricing_ — and each has its own criteria below, gathered into a single periodic checklist in _Auditing the model list_.

### Which models to keep in the bundle

The shipped set is deliberately a curated "big names" list, not a catalog dump. When refreshing it, keep to this exact shape:

- **Anthropic (direct key) — the Claude lineup, by family generation:**
  - **Opus** and **Sonnet** each keep their **previous generation _and_ the current one** — i.e. Opus 5 + Opus 5.5, Sonnet 5 + Sonnet 5.5. These are the tiers people pin threads to, so the outgoing model stays alongside its successor rather than being dropped the day the successor ships.
  - **Haiku** and **Fable** keep **only the latest** — Haiku 5.5, Fable 5.2. The small/cheap tier and the top "most capable" tier each only need their current model; nobody pins an old Haiku or an old Fable. Haiku 5.5 replaced Haiku 4.5 on 2026-10-10, three days after release; Fable 5.2 replaced Fable 5.1 on 2026-11-23, once the preserved-thinking guard (`models/preserved_thinking.py`) let it run.
  - When a new generation ships (say Opus 6), the rule rolls forward mechanically: the new model joins, the now-second-newest Opus stays as the previous-generation pin, and the third-oldest drops. Opus 5.5 was the first roll (2026-09-26): Opus 4.8 left the bundle. Sonnet 5.5 was the second (2026-09-28): Sonnet 4.6 left.
- **Fable and Opus 5.5 also via OpenRouter.** Fable 5.2 and Opus 5.5 are the two Claudes that also get an OpenRouter entry (the paired-lab rule in step 3 of the audit), for users who only hold an `OPENROUTER_API_KEY` and still want the top tier. Every **other** Claude lives **only** on the direct Anthropic block — routing an already-direct Claude through OpenRouter just adds the `(p)` privacy caveat and a middleman for no benefit.
- **First-party "home" block per big-name lab.** Every lab that ships its own API gets a direct block, gated by that lab's own key, carrying that lab's lineup on its native/OpenAI-compatible endpoint — the same shape as the Anthropic block above. Currently: **OpenAI** (`OPENAI_API_KEY`), **xAI** (`XAI_API_KEY`), **Google** (`GEMINI_API_KEY`, native SDK), **DeepSeek** (`DEEPSEEK_API_KEY`), **Mistral** (`MISTRAL_API_KEY`), **Moonshot** (`MOONSHOT_API_KEY`), **Qwen/Alibaba** (`DASHSCOPE_API_KEY`), **MiniMax** (`MINIMAX_API_KEY`), **Zhipu/z.ai** (`ZAI_API_KEY`). Two open-weight labs are deliberately **OpenRouter-only** — **Meta Llama** and **NVIDIA Nemotron** have no clean first-party consumer chat API, so they keep just their routed flagship. Each home block carries the flagship (**doubled** with the OpenRouter entry) **plus a small fuller family** — the same "a lab's direct key deserves its real lineup" logic that gives the Anthropic block six Claudes. Keep the home families tight (flagship + 1–2 acclaimed/cheaper siblings, like OpenAI's Sol + Codex + Mini); the trim-aggressively rule below still applies. Home entries carry the lab's own name suffix (`(OpenAI)`, `(xAI)`, …), **never** `(p)` (they're direct), and use the lab's own list price (no OpenRouter promo star).
- **OpenRouter — the "big names," one main model each.** One flagship entry per major lab: **xAI** (Grok), **OpenAI/ChatGPT** (GPT), **Google** (Gemini), **DeepSeek**, **Moonshot/Kimi**, **Qwen**, **Mistral**, plus the other strong open models that make sense (**Zhipu/GLM**, **MiniMax**, Meta **Llama**, NVIDIA **Nemotron**). **Mostly just the main model per lab** — add a _second, smaller_ model only when that smaller one is itself **critically acclaimed** in its own right (the precedent was OpenAI's GPT-5.3 Codex, the widely-praised agentic-coding variant, beside the GPT-6 Astra + GPT-6.1 Sol pair, until OpenAI deprecated it and it left the bundle on 2026-11-13; the current case is **DeepSeek V4.1 Flash** beside V4 Pro, routed from 2026-11-16 after three audits at #1 on OpenRouter's rankings in every window). Don't list every size a lab offers. This trim set is kept **as-is** even though the labs now also have home blocks — the doubled flagship is the point.
- **A previous generation stays only where people are still choosing it.** The Anthropic rule above — Opus and Sonnet keep the outgoing 4.x beside the current 5 — is a shape, not an Anthropic privilege. Any lab's previous flagship earns the same second slot when it is _independently_ still in demand: the acclaim signal below, showing the old version holding its own share after the successor shipped. Absent that evidence the default is the mechanical roll-forward (new flagship in, previous one out), which is what happened to Grok 4.5, Qwen3.7 Max and GLM-5.2. Two generations of one tier is the ceiling; a third is never kept, and the cheap/small tiers (Haiku, Fable, the Flash/Lite/Mini picks) keep only their latest either way — nobody pins an old one.
- **Cost spread.** Keep at least one genuinely cheap option live (Haiku, Gemini Flash, GLM/MiniMax) so the mixed-model cost story in this doc holds in practice.

#### What "critically acclaimed" means here, and where to read it

The phrase decides two things above — whether a **second, smaller sibling** joins its flagship, and whether a **previous generation** keeps its slot — so it needs a source rather than a feeling. Everything else in this section is verified against a page; this was the one criterion that wasn't, which is how it came to mean "the agent had heard of it".

**The signal is OpenRouter's own popularity surfaces**: the rankings and trending boards, the weekly token-share movers, and whatever "new & noteworthy" shelf the site is currently running. A model climbing those was chosen by people _after_ trying it, on the same marketplace the bundle already treats as authoritative for routed prices — which is the closest thing to acclaim that can be read off a page and dated. Read it the way a price is read (_Where a price may come from_): name the surface and the date in [the audit log](docs/model-audit-log.md), so the next pass can tell a model that is still rising from one that had a good week eighteen months ago.

Two things that look like acclaim and aren't: a **launch post** (the lab wrote it) and a **benchmark table** (the lab chose the benchmarks). Sustained third-party usage is the evidence; the rest is the announcement.

**A rising star is a pointer, not an entry.** `ox-alpha` is the shape worth remembering: a cloaked model appears on OpenRouter under a codename, tops the trending board for a week or two, and then turns out to be some lab's next flagship wearing a mask. The codename is an alias by another route, so bundling one breaks the same rule as `*-latest` — it moves while the entry's name and `price:` stay where a human left them, and at unmasking it stops resolving at all. So **note it and wait**: when the model is named and priced under its real slug, bundle _that_, and the trending run is the evidence that earned it the entry.

Rule of thumb: the full Opus/Sonnet previous-plus-current Claude set on the Anthropic key; a tight first-party home block (flagship + 1–2 siblings) for every lab that has its own API; Fable 5.2 + Opus 5.5 and each lab's flagship also on OpenRouter; one recognizable flagship per big-name lab on OpenRouter (a second only if the smaller model is acclaimed on its own); and nothing that isn't a flagship or a deliberate budget pick. Trim aggressively — a long list dilutes the picker and the auto-config.

### Keep the model format current, and free of deprecated fields

Provider APIs change model IDs and request-shape rules faster than upstream DeerFlow does, so a refresh must re-validate the _format_, not just swap names. Before committing a model-block change:

- **Model IDs / slugs** — confirm each `model:` is the exact current id (Anthropic bare ids like `claude-opus-5`; OpenRouter `provider/model` slugs). A wrong or unreleased id fails at request time, not at load. When unsure of a live slug, verify against the provider's / OpenRouter's catalog rather than guessing.
- **Thinking config matches the model family** — the adaptive Claude models (every bundled one: Fable 5.2, Opus 5.5, Opus 5, Sonnet 5.5, Sonnet 5, Haiku 5.5) reject the old `thinking: {type: enabled, budget_tokens: N}` form with a 400; use `type: adaptive`. Only pre-adaptive models (Haiku 4.5 and older, none bundled) still take `budget_tokens` (min 1024, `< max_tokens`). Fable 5.2, Opus 5.5 and Sonnet 5.5 additionally reject `type: disabled`, so their disabled state must stay on adaptive. Sampling params (`temperature`/`top_p`/`top_k`) are rejected on the newest Claude models — don't add them to those entries.
- **No deprecated fields** — drop anything the provider has removed (e.g. `budget_tokens` on adaptive models, `output_format` in favour of `output_config.format`, retired tool-version strings). If a `supports_*` flag no longer maps to a real capability, remove it.
- **`supports_thinking: true` is load-bearing** — without it DeerFlow silently runs the model in non-thinking mode even with the UI toggle on.
- **Pricing uses one currency** — the console cost display sums across models, so every priced entry must share a currency; mixed currencies disable the feature. Write the price as `price:` (`input` / `output`, optional `cache_hit`, optional `currency`) with an optional `discount:` beside it (§17); the older `pricing:` block (`input_per_million` / `output_per_million` / `input_cache_hit_per_million`) is still read for configs written before that. Prices are per 1M tokens either way. `TestBundledModelPricing::test_price_blocks_are_well_formed_and_single_currency` pins the rule across the whole bundle.
- **Regression-test the change** — `python3 scripts/sync-api-key-models.py --dry-run` must still uncomment the block cleanly, and `cd backend && uv run pytest tests/test_sync_api_key_models.py tests/test_config_integrity.py` must stay green.

### The legacy `pricing:` block — the pre-§17 spelling, still read

**A new entry takes `price:` / `discount:` (§17), not this block.** What follows is the older spelling — a `pricing:` block on the model entry — which the loader still reads so every `config.yaml` written before §17 keeps pricing itself, and which every rule in this subsection describes. An explicit `price:` wins wherever both are present, and no bundled entry ships a `pricing:` block any more. Read this when you meet one in an existing config; do not write a new one:

```yaml
models:
  - name: Claude Opus 4.8 ($5/25) (Anthropic)
    use: langchain_anthropic:ChatAnthropic
    model: claude-opus-4-8
    max_tokens: 8192
    supports_thinking: true
    # ...other per-model settings...
    pricing: # optional; powers the console real-cost display
      currency: USD # ISO code (USD, CNY, ...); see the one-currency rule below
      input_per_million: 5.0 # price per 1M input tokens (cache MISS)
      output_per_million: 25.0 # price per 1M output tokens
      input_cache_hit_per_million: 0.5 # optional; prompt-cache reads ≈ 0.1x input
      promo_input_per_million: 2.5 # optional; a live discount — see below
      promo_output_per_million: 12.5
      promo_input_cache_hit_per_million: 0.25
```

The logic that block feeds, and the rules for writing it:

- **Prices are per 1,000,000 tokens**, in the stated `currency`. `input_per_million` is the cache-_miss_ input price; `output_per_million` is the output price.
- **`promo_*_per_million` is an optional live discount, and it is strictly additive.** When a provider is currently discounting a model (an OpenRouter promotion, an Anthropic introductory window — see _Display-name conventions_ below), the promo rate goes here **beside** the standard one, never instead of it. Cost is still **billed at the standard rate**, because a promo can end at any time and a silently-too-low estimate is worse than a slightly-high one; the promo exists so the chat header can show what the conversation costs _today_ (green) next to what it costs once the discount lapses (red). Both directions are required — a half-specified promo, a non-positive one, or one **above** the list price is a config error and the loader drops the whole promo with a warning rather than honouring part of it. `promo_input_cache_hit_per_million` follows the same optional/fallback rule as its standard counterpart.
- **`input_cache_hit_per_million` is optional.** Prompt-cache-hit input tokens are billed at this rate; **omit it and cache hits fall back to the miss price** (`input_per_million`) — a deliberate conservative upper bound. For Anthropic, cache reads run ≈ 0.1× the input price, so `input/10` is the right figure. The console is cache-aware: it reads each run's `token_usage_by_model` input/output split plus accumulated `cache_read` tokens and prices them separately.
- **One currency across every priced model.** The console sums cost across models, so a mix of currencies is meaningless — if two priced models declare different `currency` values, cost reporting is **disabled entirely** (the cost/currency fields go null) rather than producing an invalid total. Pick one currency and price every `pricing:` block in it.
- **The display-name parser is the legacy path, and it must stay.** Every _bundled_ model now ships a structured `price:` block and no price in its name (§17), but a `config.yaml` written before that change carries the old `($<in>/<out>)` names and nothing else — so when a model entry has neither `price:` nor a `pricing:` block, `app/gateway/pricing.py::derive_pricing_from_display_name` still reads that pair (and any starred promo) straight out of `display_name`. **This is what makes the feature work on an existing install, and it is not a convenience.** Shipping blocks in `config.example.yaml` only ever reaches a _brand-new_ `config.yaml`: `sync-api-key-models.py` skips a provider block whose models are already active (correct — it must not duplicate them) and `config_upgrade.py`'s `merge_missing` is dict-based, so it cannot add a key inside an existing list entry. Anyone who ran DeerFlow before a price shipped therefore keeps that model active and **unpriced forever**, and their chat header stays on `—` no matter how many times the example is corrected. Reproduced end to end: an upgraded config with 13 active models and 0 `pricing:` blocks produced `no changes` from both launch-path regenerators. An explicit block always wins over the derived one, and a malformed explicit block is _not_ silently replaced by the name's price — that is an operator error worth surfacing. Pinned by `test_model_price_fields.py::TestBackwardCompatibility` (`test_display_name_derivation_still_works`, `test_a_legacy_pricing_block_still_prices`) and `TestExplicitPriceField::test_price_wins_over_the_display_name` — deleting the parser to "simplify" the pricing loader silently un-prices every install written before §17.
- **Pricing is optional and additive.** A model with no `pricing:` block yields `cost: null` (it just doesn't contribute to the total); when _no_ model is priced, the console omits cost columns. `ModelConfig` is `extra="allow"`, so adding the block needs no schema change.
- **What ships priced: everything.** All **42** bundled paid models across all eleven marker blocks carry a `price:` block, in both synced sources. This is load-bearing, not a nicety — a model without one contributes nothing to the total, so a conversation run entirely on unpriced models reports **no cost at all**. Shipping only the Anthropic block priced is exactly what made the chat header render `—` for anyone using another provider. Only Ollama (populated at runtime, genuinely free) stays unpriced. The price is **data, in one place**: `config.example.yaml` carries the block literally and `scripts/wizard/providers.py::MODEL_PRICES` holds the same figures for the wizard, with `test_config_integrity.py::TestBundledModelPricing::test_the_wizard_bundles_and_the_example_agree` asserting the two agree. It is deliberately **not** derived from the display name any more — see §17. `cache_hit` is set only where the lab publishes a cache-read rate and the audit read it: the Anthropic entries (0.1x input, 0.05x on Opus 5.5 and Sonnet 5.5, 0.025x on Fable 5.2), Kimi K3.1 Pro, Mistral Large 4 and MiniMax M3.1 Flash; every other block omits it and cache hits fall back to the full input price, the documented conservative upper bound. Two entries are currently discounted, both Google's introductory rate on Gemini 3.8 Flash: **the Google home block** (`until: 2026-12-31`, read off Google's own pricing page on 2026-09-26) and **its routed copy** (OpenRouter's model page shows the same 50% off on every endpoint, all of them Google's own, read 2026-11-10; OpenRouter states no end date, so the routed `until:` is inherited from the home entry's Google-announced window). **MiniMax M3** carried the routed promotion until 2026-11-10, when MiniMax's own page showed its 50% cut as *permanent*: `$0.30/1.20` became its plain price in both places and the routed discount was deleted — the same "intro made permanent" case as Claude Sonnet 5. Claude Sonnet 5 was the first: it launched on a `$2/10` introductory rate against a `$3/15` list, and on 2026-08-10 Anthropic made that rate **permanent** (the scheduled 2026-09-01 increase will not happen), so the discount was removed and `$2/10` is now its plain standard price — the intro window ending _upward_ into a list price is the case the mechanism was built for, and it ending _downward_ into the list price is the case it also has to survive. GLM-5.2's 76%-off promotion left with the entry when the roster rolled forward to GLM-5.3 — a discount belongs to the model it was quoted for, so it is not carried across a version bump. Pinned by `backend/tests/test_config_integrity.py::TestBundledModelPricing` (every model priced, no price in any name, well-formed, single-currency, discounts below list with a readable expiry, and the two sources agree).
- **Keep it current with the roster.** The `pricing:` block is part of the same living bundle as the model list — refresh it on the same cadence as slugs and thinking config (see _Auditing the model list_ below), reading each figure off the provider's own model page — or, when that page is unreachable, off several independent sources that agree (_Where a price may come from_) — never from memory.

### Display-name conventions (label, source suffix, privacy marker)

Bundled `display_name`s are labels: the model, its source suffix — `(Anthropic)` for the direct Anthropic API or `(OpenRouter)` for OpenRouter-routed models — and any trailing `(p)` marker. E.g. `Kimi K3 (OpenRouter) (p)`, `Claude Sonnet 5.5 (Anthropic)`. The price is **not** in the name; it lives in the model's `price:` block (§17), and the model dropdown renders it from there, so the figure in the picker is the same one the cost overview bills against rather than a second copy that can drift.

A **discount** is not in the name either — it is the entry's own `discount:` block (§17), and the dropdown and the chat header render the pair from there (list red, promo green). Two sources of discount qualify, and both are written the same way:

- **OpenRouter promotions.** As of 2026-11-10: **Gemini 3.8 Flash** (`$1.50/7.50` list, `$0.75/3.75` discounted, 50% off on every endpoint — the one OpenRouter entry currently carrying a `discount:`). OpenRouter has no promotions page (`/promotions` and `/discounts` 404); read the "N% off" badge on the model page itself, and only count a discount that applies to every endpoint the request can route to, not one host's own markdown. (**MiniMax M3** ran 60% off until MiniMax made a 50% cut permanent; **GLM-5.2** ran 76% off until the roster rolled forward to GLM-5.3 — neither discount was carried over.) Derive the list price from the page's discounted figure and its stated discount (`list = discounted / (1 − discount)`), so both numbers stay internally consistent.
- **Anthropic introductory pricing.** A newly launched Claude can ship at an intro rate below its standard list price for a fixed window. **Claude Sonnet 5** was the worked example: it launched at `$2/10` against a `$3/15` list, through 2026-08-31. An intro window can end in _either_ direction, and the 2026-08-25 audit caught the second: on 2026-08-10 Anthropic made the `$2/10` rate permanent and cancelled the 2026-09-01 rise, so the right edit was to delete the `discount:` block **and** lower `price:` to `$2/10` — not to let the window lapse back up to a `$3/15` nobody is charged. When an intro window simply expires, delete the `discount:` block and leave `price:` at the list rate.

  An `until:` is what lets a discount end without anyone editing anything, so add one the moment a provider announces an end date; an open-ended promotion legitimately has none. Two asserts hold this shape: `TestBundledModelPricing::test_discounts_are_real_discounts_and_parse_their_expiry` fails if a bundled discount is not below its list price, or if its `until:` cannot be parsed — an unparseable one resolves to _expired_, so it would otherwise switch the discount off in silence — and `test_no_bundled_model_carries_its_price_in_the_display_name` fails if any price, discounted or list, is put back into a name.

The privacy marker rides only on the OpenRouter entries:

- **`(p)` — privacy caveat (zero-data-retention not guaranteed).** OpenRouter routes each request to a third-party provider that may log or retain prompts, unlike the direct Anthropic entries (or local Ollama). Every OpenRouter entry carries `(p)`; the direct Anthropic bundle and Ollama models do not. It flags "don't put sensitive data through this one" at a glance — steer private work to the direct Anthropic or local models. This is a routing property, so `(p)` stays on an OpenRouter entry regardless of which underlying lab it points at (the Fable-via-OpenRouter entry carries it too).

Rules for keeping it honest:

- **A price is a rough figure, not billing truth.** Round to a clean pair; prompt-cache discounts and provider-variant routing shift the real number. There is only one copy to keep exact — the entry's `price:` block — because the model dropdown, the chat header, the spend page and the budget caps all render from it. "Rough" therefore means _choose_ a clean number once; it never means a second, approximate copy somewhere else.
- **Verify, never invent — and corroborate when you cannot verify.** When adding or re-pricing a model, read the current figure off the provider's / OpenRouter's own model page (and, for an OpenRouter discount, the "N% off" badge on the model's OpenRouter page, counted only when it applies to every endpoint). When that page cannot be reached, _Where a price may come from_ permits a figure that **several independent sources state identically**, recorded as corroborated in [the audit log](docs/model-audit-log.md) so the next pass re-checks it; a discount never qualifies. Do not carry a price from memory for a model past your knowledge cutoff — that is what neither tier allows.
- **Refresh `price:` when you re-slug or re-tier a model, and `discount:` when a promo starts or ends**, the same way you re-check the slug and thinking config above — a stale price is worse than none. When a promo ends, delete the `discount:` block; when one starts, add it, with an `until:` if the provider announced an end date. Never put either figure back into `display_name`.
- **Keep both model sources in sync.** A model's price lives in two places that must match: the `price:`/`discount:` blocks in `config.example.yaml`'s marker blocks (the auto-config path) and `scripts/wizard/providers.py::MODEL_PRICES` (`make setup`). Edit both, or a user gets a priced model on one path and an unpriced one on the other — `test_the_wizard_bundles_and_the_example_agree` fails if they diverge. The `(p)` marker lives in the same two places; keep it in sync too.

### Auditing the model list (settings + pricing)

**The trigger for this pass is the weekly audit job, not the calendar.**
`.github/workflows/model-audit.yml` runs `scripts/audit_models.py` every Monday:
it reads both synced sources and diffs them against the live OpenRouter catalog,
then opens (or updates) a single `model-audit`-labelled issue listing retired or
renamed slugs, list prices that moved, promotions that started or ended, and
**newer models from labs the bundle already carries** (`new_candidate`) — with a
suggested diff. It **never commits a price**: a price is confirmed against the
provider's own page, or — when that page cannot be reached — against several
independent sources that agree, and recorded as such (_Where a price may come
from_, below). Both are judgements a person makes and writes down; a wrong
automated price is worse than a stale one because it is wrong with confidence and
silences the next audit. An unreachable provider is reported as _skipped_, never as drift,
so the job does not become a weekly red tick people learn to ignore. The issue
closes itself when a later run comes back clean.

Two things the job checks without any network, so they hold for every provider:
that no entry has had a price put back into its `display_name` (the
`price_in_display_name` finding — a second copy of a number that is already
data, which is the drift §17 removed), and that the two synced sources still
agree with each other. Providers without a machine-readable
catalog are listed as skipped in the issue — for those, the manual steps below
are still the whole audit. Run it yourself any time with
`python3 scripts/audit_models.py`, or against the deliberately stale fixture
(`--catalog scripts/fixtures/model_audit_stale_catalog.json`) to confirm the
audit itself still detects drift. **That fixture is regenerated by hand and
belongs to the roster**, so a roll-forward that skips it leaves routed models
out of the catalog, where they read as `retired` — findings for models nothing
retired, indistinguishable from the one slug it deletes on purpose. Merely
producing findings proves nothing, which is why `TestStaleFixture` now also
pins the *shape* its `_comment` promises: exactly one absent slug, and exactly
four findings, one per drift kind. Found live on 2026-09-15, two roster rolls
after both halves of the paired-lab rule went missing.

Run this pass **when that issue reports drift, when someone asks for an audit, or when you change the bundle yourself** — and not otherwise. Inside [the change cycle](change_cycle.md#model-audit-only-when-asked) the rule is narrower still: it runs **only when the request asks for one in words**, and turns the other two reasons into a line in the report recommending an audit rather than a pass nobody asked for. That is deliberate — an audit run as a reflex at the end of an unrelated change is the one most likely to be hurried, and a hurried price is wrong with confidence. It is deliberately **not** a standing step of every upstream merge: models, prices and promos shift on the providers' schedule rather than upstream's, so a sync is evidence about upstream and no evidence at all about the roster. The cheap half is already automatic — the weekly job diffs the catalog for free and stays quiet when nothing moved. The expensive half is this one, a human or agent reading provider pages one at a time, and spending it on a roster nothing has happened to buys a re-derivation of the previous answer. When it is warranted it keeps the enabled models, their per-model settings, and their prices honest. Everything below lives in the **two synced sources** — the `config.example.yaml` marker blocks and `scripts/wizard/providers.py` — so apply every change to both.

1. **Roster & order.** The bundle stays grouped by provider in this order: **Anthropic** (direct) → **OpenRouter** → the **first-party "home" blocks** (OpenAI, xAI, Google, DeepSeek, Mistral, Moonshot, Qwen, MiniMax, z-ai — in `config.example.yaml`'s FIRST-PARTY HOME API BLOCKS section) → **Ollama** (populated at runtime by `scripts/sync-ollama-models.py`, so it lands after the static blocks). Keep the "one flagship per big-name lab + a couple of cheaper picks" shape from _Which models to keep in the bundle_ above, and keep each lab's flagship **doubled** (home + OpenRouter).
2. **Discovery — what belongs in the roster and isn't in it yet.** Every other step in this pass keeps the models already bundled honest; this is the only one that can **grow** the list, and it is the one the fork kept skipping. Every automated check asks about entries the config already carries, so a lab shipping a new flagship is invisible to all of them: the 2026-08-20 pass found **four** labs a generation behind at once, caught by eye rather than by any gate. Start from the **OpenRouter catalog** (`https://openrouter.ai/api/v1/models`, no key required) rather than from memory, and work three questions:
   - **A newer model from a lab already bundled.** `scripts/audit_models.py` does this half for you: it groups the catalog by lab prefix and raises a **`new_candidate`** finding for any non-variant slug whose `created` date is newer than the newest entry that lab has in the bundle (three per lab, newest first). Treat it as a prompt, never an instruction — the finding says only _this exists_; _Which models to keep in the bundle_ decides whether it belongs. A candidate is reported for **60 days** from its release and then stops (`NEW_CANDIDATE_WINDOW_DAYS`), so one you deliberately declined ages out on its own instead of becoming a weekly issue nobody can close — the same reason an open-ended discount is not a finding. Write the decline in [the audit log](docs/model-audit-log.md) so the next pass doesn't re-litigate it.
   - **A smaller sibling that has become acclaimed in its own right.** GPT-5.3 Codex beside Sol was the precedent (it left on 2026-11-13, deprecated and down to #227 on OpenRouter), and the rule for judging it is _What "critically acclaimed" means here_ above: OpenRouter's own trending and ranking surfaces, named and dated in the log — not a launch post, not a benchmark table.
   - **A lab that isn't in the bundle at all.** A name you don't carry sitting near the top of those same surfaces is the trigger for a new OpenRouter entry; if that lab also ships a public consumer API, it earns a **home block**, which is exactly how step 3 says the list grows. A cloaked codename (`ox-alpha`) is a pointer to watch, not an entry to add — bundle the model once it is unmasked, named and priced.

   Nothing found here skips the rest of the pass: a new entry still needs a verified slug (step 4), settings that match its family (step 5), a price with a source (step 6), a `(p)` or lab suffix (step 7), and **both** synced sources edited (step 1).
3. **First-party key coverage — every big name gets its own `.env` key.** Every big-name lab that ships a public API must be reachable **two ways**: a **home block gated by that lab's own key**, carrying a fuller lineup, _and_ its flagship on **OpenRouter**, for users who hold only an `OPENROUTER_API_KEY`. This is the Anthropic shape generalised — `ANTHROPIC_API_KEY` lights up six Claudes while only Fable 5.2 and Opus 5.5 are _also_ routed — so `XAI_API_KEY` → Grok, `OPENAI_API_KEY` → ChatGPT/GPT, `GEMINI_API_KEY` → Gemini, `DASHSCOPE_API_KEY` → Qwen, `MOONSHOT_API_KEY` → Kimi, `DEEPSEEK_API_KEY` → DeepSeek, and the remaining home labs all behave the same way. A key drifts out of exactly one place at a time, and there are **seven** of them, so check all seven:
   - **`config.example.yaml`** — an `auto-model-config: <provider>` marker block gated on that key, holding **more than the flagship**: flagship + 1–2 acclaimed or cheaper siblings. A home block that is a lone flagship is itself a finding — the fuller lineup _is_ the reason to hold the lab's own key, and the routed flagship already covers the other case. **Then re-read the `QUICK START` comment at the top of `models:` in the same file** — it lists every key → lineup a second time, in prose no test parses, and it is the copy a user actually reads while editing the file. It had drifted three roster rolls behind (Grok 4.5, Qwen3.7 Max, GLM-5.2) by 2026-08-26.
   - **`scripts/wizard/providers.py`** — the same lineup in `HOME_API_BUNDLES`, so `make setup` and the launch-path sync enable an identical set. Its `LLMProvider(...)` entry for the lab also carries a prose `description=` that names the models; that string is what `make setup` prints, and no test reads it either.
   - **`scripts/sync-api-key-models.py`** — the `(slug, ENV_VAR)` pair in `PROVIDERS`, **and** the key → lineup line in its `QUICK START` docstring. That docstring is one of the four entries no test reads, so it is where a roster roll-forward silently leaves a stale model name behind.
   - **`.env.example`** — a commented `# <LAB>_API_KEY=your-…-api-key` line in the **Model provider API keys** section (not down in the generic OpenAI-compatible list), naming the models it unlocks and, where the key is not obvious to obtain, the console that issues it. A key nobody knows to set enables nothing.
   - **`README.md`** — the §2 leading bullet's _A big name's own key present_ line, which is where a user actually learns the option exists. The other six are wiring; this one is the advertisement, and a lab missing from it is a feature nobody uses.

   Four of the seven are prose that **no test can read** — `providers.py`'s `description=`, `config.example.yaml`'s `QUICK START` comment, the sync script's `QUICK START` docstring, and the README bullet. Those are where a roll-forward goes stale unnoticed; read all four by eye every pass. **`.env.example` used to be a fifth and is now pinned**: `test_env_example_names_the_models_each_home_key_actually_enables` compares each home key's trailing comment against the display names that key enables, after the 2026-09-05 pass found it still advertising Mistral Small 3 three weeks after the roll-forward updated the other four. It allows only a lab prefix every model in the block repeats to be abbreviated away, so "Large 4 / Small 4" passes and a stale version does not. The remaining four are prose in free-form sentences and are not mechanisable the same way — the eye is still the only check.

   Then confirm the **doubling** still holds: each home flagship's bare id appears in the OpenRouter block as `<provider>/<same id>` (modulo the version separator — OpenRouter dots Claude versions, `anthropic/claude-fable-5.2` ↔ `claude-fable-5-2` — case — `minimax/minimax-m3` ↔ MiniMax's own `MiniMax-M3` — and a trailing date stamp, where OpenRouter pins the snapshot the home id serves: `deepseek/deepseek-v4-pro-0813` ↔ `deepseek-v4-pro`).

   **Two labs route a pair rather than a single flagship, and that is the rule for them, not a drift to clean up.** Anthropic routes **Fable 5.2 _and_ Opus 5.5**; OpenAI routes **GPT-6.2 Astra _and_ GPT-6.2 Sol**. Both pairs exist because the lab's top tier is really two models a factor of two or more apart in price — Fable 5.2 `$8/$40` beside Opus 5.5 `$4/$20`, GPT-6.2 Astra `$8/$40` beside GPT-6.2 Sol `$2/$10` — and either half alone fails an OpenRouter-only user in a way that is invisible from the config: route only the dearer and every routed task is billed at two to four times what the cheaper model would have charged for most of it; route only the cheaper and the lab's best model is simply unreachable on that key, with the home block no help because holding it is the thing this user did not do. A lab whose flagship is a single model keeps a single routed entry — the exception is about the *shape of the lab's top tier*, not a licence to route two of everything, and adding a third to either pair needs the same argument made again. `TestFirstPartyKeyCoverage::test_the_paired_labs_route_both_halves` pins both pairs by name so a roster roll-forward that upgrades one half and forgets the other fails loudly instead of quietly halving the choice.

   The routed slot also does **not** have to be a flagship at all. Step 2's *acclaimed smaller sibling* rule applies here too: Google's routed entry is **Gemini 3.8 Flash** rather than a Pro, because Flash is what that lab is actually known for at this generation, and GPT-5.3 Codex rode beside the OpenAI pair on the same grounds until it was deprecated. Judge those the way step 2 says — OpenRouter's own trending and ranking surfaces, named and dated in [the log](docs/model-audit-log.md) — not by tier name. `TestFirstPartyKeyCoverage` in `backend/tests/test_sync_api_key_models.py` pins the machine-readable half of this — every registered key documented in `.env.example`'s provider section, no home block trimmed to a lone flagship, every home flagship doubled, and **exactly** `meta-llama` + `nvidia` left routed-only — so that half needs no network. The four prose copies above are the ones it cannot read for you. **When a lab that was OpenRouter-only ships a first-party consumer API, give it a home block**; that is how the list grows. OpenRouter-only is reserved for labs with no such API — currently **Meta Llama** and **NVIDIA Nemotron**, whose flagships stay routed and alone.

4. **Slugs.** Confirm each `model:` is the exact current id (bare Anthropic ids like `claude-opus-5`; OpenRouter `provider/model` slugs; **home** blocks use each lab's own bare id — the OpenRouter slug minus its `provider/` prefix, e.g. `openai/gpt-6.2-sol` → `gpt-6.2-sol`, `z-ai/glm-5.3` → `glm-5.3` — **except Anthropic**, whose API hyphenates the version where OpenRouter dots it: `claude-fable-5-2` direct, `anthropic/claude-fable-5.2` routed. Read each spelling off its own catalog; the 2026-09-02 pass derived `anthropic/claude-fable-5-1` from the direct id and it shipped uncallable until 2026-09-26). A wrong/unreleased id fails at request time, not at load — verify against the provider's / OpenRouter's catalog, never from memory. **The cheaper siblings need this more than the flagships do**, because a lab's tier naming invites you to _derive_ the sibling's id instead of reading it, and the derived one looks right: the 2026-08-26 pass found three bundled entries — `gpt-5.6-mini`, `grok-4.5-fast`, `glm-5.2-air` — that were named that way and pointed at models no lab ever shipped. Two of the three carried a _plausible_ price, because the price had been taken from the real model the name was groping for, so nothing about the entry looked wrong until a request failed. Enumerate the lab's model list and pick the sibling **off it**; never spell one out of the flagship's name. **Never bundle a `*-latest` alias, either.** An alias moves on its own while the entry's name and `price:` stay where a human left them, so the three halves silently come to describe three different models and nothing raises — `mistral-medium-latest` was found sitting at Medium 3's price on 2026-08-20, and `mistral-small-latest` did the identical thing on 2026-09-02, still labelled "Small 3" at $0.10/$0.30 while serving Small 4 at $0.15/$0.60. Pin the dated/versioned id (`mistral-small-2603`, `mistral-medium-3-5`) and let the audit roll it forward deliberately; the automatic follow is not worth an entry that cannot be wrong out loud.
5. **Per-model settings.** Sanity-check `max_tokens`, `supports_vision`, `supports_thinking`, `temperature`, and the thinking config against the model family (adaptive Claude vs. Haiku budget vs. OpenAI-compatible `extra_body` toggles — see _Keep the model format current_ above). `supports_thinking: true` is load-bearing; drop deprecated fields. Confirm each home block's `base_url`/`api_base` and env var match the lab (e.g. `https://api.x.ai/v1` + `XAI_API_KEY`); Google's home block uses the native `ChatGoogleGenerativeAI` SDK with `gemini_api_key` and no thinking toggle.
6. **Pricing.** Read each price off the provider's / OpenRouter's own model page — or, when that page cannot be reached, off several independent sources that agree exactly, logged as corroborated (_Where a price may come from_, below). Refresh the model's `price:` block (all 42 bundled paid models carry one; `config.example.yaml` holds them literally and `scripts/wizard/providers.py::MODEL_PRICES` holds the same figures for the wizard, and `TestBundledModelPricing::test_the_wizard_bundles_and_the_example_agree` fails if the two ever disagree). Then add a `discount:` block — never a price in the name — for **any** currently discounted model, sourced from the **"N% off" badge** on the model's OpenRouter page, counted only when it applies to every endpoint — OpenRouter has no promotions page — (derive list as `list = discounted / (1 − discount)`) **or** an Anthropic **introductory-pricing** window (a newly launched Claude below its standard rate for a fixed window). Re-read the provider's note as well as its table: an intro window can end by lapsing _up_ to the list price **or** by the lab making the intro rate permanent, and the second means lowering `price:` and deleting `discount:` (what happened to Sonnet 5 on 2026-08-10). Delete the `discount:` block in **both** synced sources when a promo or intro window ends, or the header keeps advertising a discount nobody is getting; give it an `until:` the moment the provider announces an end date, and let that expire it instead. **Home entries use the lab's own list price with no discount** (the OpenRouter promo is a routing property that stays on the OpenRouter copy). Keep `price:` exact: `input`/`output` stay the **standard** rate — the conservative upper bound, which cost is billed against even while a discount is live — and `discount:` carries the reduced figures beside it.
7. **Privacy marker.** Every OpenRouter entry carries `(p)` (zero-data-retention not guaranteed); the direct Anthropic, first-party **home**, and Ollama entries do not (they hit the lab directly, no middleman). Add `(p)` to any new OpenRouter entry, and the lab's own name suffix (`(OpenAI)`, `(xAI)`, …) to any new home entry.
8. **Regression-test.** `python3 scripts/sync-api-key-models.py --dry-run` must still uncomment the blocks cleanly, and `cd backend && uv run pytest tests/test_sync_api_key_models.py tests/test_setup_wizard.py tests/test_config_integrity.py` must stay green.

#### Where a price may come from: verified, corroborated, or left alone

A price is only worth shipping if you can say where it came from. Three tiers, in
order of preference — use the first one that is actually available on the day:

1. **Verified — the provider's own page.** The lab's own pricing or model page
   (or, for an OpenRouter discount, the model page's "N% off" badge on every
   endpoint). For an **OpenRouter** entry, that
   model's OpenRouter page _is_ the authoritative page, because OpenRouter's
   rate is what the entry bills at. This is the standard, and the only tier that
   needs no note.
2. **Corroborated — several independent sources that state the same figure.**
   When the authoritative page cannot be reached — an egress-restricted
   environment, a provider behind a login, a page that is simply down — a price
   **may** be taken from **two or more independent sources that agree exactly**.
   This is an allowed outcome, not a rule being bent: leaving a lab's current
   flagship out of the bundle, or shipping it with **no** `price:` block, is
   worse, because an unpriced model contributes _nothing_ to every cost total
   (§17) and so under-reports spend silently. Conditions, all of them:
   - **Independent means independent.** Two sites reprinting one launch post, a
     tracker and its own API, or an aggregator and the mirror that scraped it,
     are **one** source. Prefer sources that had to look separately: a routing
     marketplace's model page, a comparison site that dates its figures, the
     lab's own docs when its pricing page is what is unreachable.
   - **They must agree exactly, on both numbers.** Input _and_ output. A
     disagreement is a **stop**, not an input to a judgement call — never
     average, never take the lower or the higher, never round the gap away. Two
     sources that differ mean the price is unknown; fall to tier 3.
   - **Standard rate only, never a discount.** A promotion or intro window is
     the most volatile figure on the page and the one whose absence costs
     nothing, since spend is billed at the standard rate either way (§17). A
     discount that cannot be read off the provider's own page is not
     shipped, and a discount is never carried across a version bump.
   - **Record it in [the audit log](docs/model-audit-log.md).** Name the model, the figure, and that it was
     corroborated. This is the whole point of allowing the tier: a corroborated
     price nobody knows to re-check is precisely the wrong-with-confidence
     failure the verify rule exists to prevent, and a named list defeats that by
     **directing** the next pass instead of being silenced by it.
3. **Neither — leave the entry alone.** No authoritative page and no agreeing
   sources means the price is unknown. Keep what is already shipped, log the
   provider as unreachable, move on. **Never carry a price from memory**, and
   never let a model past your knowledge cutoff keep a figure you have not seen
   this pass — that is the one thing no tier permits.

The same three tiers cover a **slug** when the catalogs behind step 4 cannot be
reached; a wrong slug fails loudly at request time, so it is the less dangerous
of the two, but it gets logged the same way.

**The automated job stays at tier 1.** `scripts/audit_models.py` still never
commits a price. Corroboration is a judgement someone makes and writes down —
naming what they read and what agreed — not something a weekly cron can assert
on its own.

#### Audit log

Each pass is recorded in **[`docs/model-audit-log.md`](docs/model-audit-log.md)**
— what was checked, which providers were reachable, and what changed. Read it
before deciding whether to run an audit at all: a dated line saying the roster was
verified last week is usually the whole answer, and it is cheaper than re-deriving
it. Append a pass when you run one; never rewrite an old entry.

## What this fork adds

Convenience features on top of upstream, designed around running DeerFlow locally with mixed cloud + local models (more are covered in the sections further down):

### Adding a new fork feature — what to write, and where

A feature that only exists in code is a feature the next person deletes by accident. Every fork addition lands the same documents — and useful test coverage, reused or extended as needed — in the **same change set** as the code, and the two guidance files below are byte-budgeted, so where the depth goes is a decision, not a preference.

- **`README.md` — the user-facing half.** Add a `###` subsection under **Core Features** (or a top-level `##` if the feature is not a core-agent behavior, the way _Scheduled Tasks_ and _Backup and Restore_ sit on their own). Write it for someone deciding whether to turn the feature on, not for someone maintaining it. Cover, in this order and in prose rather than a bare list:
  - **What it is, in one paragraph**, naming the UI entry point (the page and the button) so the reader can find it. If it replaces or sits beside an existing flow, say which and how they differ.
  - **The interesting behavior**, especially any outcome a user would not expect — a feature that is allowed to say "no", a step that is deliberately read-only, a default that is off. Bold the surprising part; that sentence is what makes the section worth reading.
  - **The limits that bite**: size caps, ownership scoping, anything digested or truncated before a model sees it. Users hit these and file bugs otherwise.
  - **How to turn it on**, with the literal `config.yaml` block, every key that matters, and any _other_ switch it depends on. State the default explicitly — "off by default" is not implied by an example that shows `enabled: true`.
  - **Add the anchor to the Table of Contents** in the same edit. The TOC is hand-maintained; a section missing from it is a section nobody browses to.
  - **Add a bullet to the leading list** in the blockquote at the top of the file ("On top of upstream, it adds — out of the box:"). That list is the fork's shop window and is meant to be **exhaustive** — every fork upgrade gets a line, with its own emoji, in the same change set that adds the feature. It is not a summary of the section below it: write two or three sentences that lead with what a user _gets_, name the surprising behavior, and say what it costs to turn on (a config key, a daemon setting, nothing). A feature that is documented everywhere except here is a feature nobody discovers, because this list is as far as most readers get.
- **`FORK.md` — this file, the maintainer's half.** Add a numbered `### N.` section under _What this fork adds_ covering the reasoning the README deliberately omits: why the design is shaped this way, which properties are load-bearing, and what a future refactor must not "simplify" away. Add a row to the [Post-sync feature checklist](#post-sync-feature-checklist) only for a silent risk not already covered by the mechanical gates, following [How to use this file](#how-to-use-this-file). Name **the exact command that verifies it** and the specific asserts that are silent when broken; `scripts/upstream_sync.py` renders the row into every auto-generated sync PR. The rule runs both ways: **a feature that is removed takes its row with it**, and a check that is replaced is replaced in the row too — see [How to use this file](#how-to-use-this-file) for why a stale row is worse than a missing one, and for when the depth behind a row belongs in its own file.
- **The nearest `AGENTS.md` — the agent's half.** Invariants an AI coding agent needs _before_ editing the code go beside the code, in the module-local guide. **Do not grow the root or module files**: `backend/tests/test_agent_guidance_check.py` is a hard assert (soft budgets: root 16 KiB, module 28 KiB, local 40 KiB), the root file runs within a few dozen bytes of its budget, and _documenting a feature can fail CI on its own_. Put the depth in a local `AGENTS.md` next to the code, leave a one-line pointer in the module file, and register the new path in that test's approved-guidance list.
- **The checks themselves — reuse coverage, fill gaps, and prune.** Follow change_cycle.md (*Every level* step 4). Name existing tests that prove the contract; extend them or add tests only for uncovered behavior. Use `backend/tests/` for Python, `frontend/tests/unit/` for logic and hooks, and `frontend/tests/e2e/` when a user workflow needs browser coverage. Extend the existing script tests for launch behavior. Review and remove proven unnecessary tests in the affected area, recording retained coverage or deliberately retired behavior in the PR. Two rules apply to new behavioral coverage:
  - **Prove the test detects the regression.** Run it before the fix or safely reproduce the old behavior in isolation, then run its final form after the change. Explain when a failing reproduction is impractical. A test that passes both ways pins nothing, and the fork is full of invariants — a per-thread lock, a stripped request option, a default that must stay off — where the broken state is _silent_ and every other test stays green.
  - **Pin the property, not the implementation.** Name the thing that would be quietly "simplified" away and assert on that: the option that must reach the wire, the lock that must stay scoped, the branch that must decline rather than evict. Then say so in the row and in the local `AGENTS.md`, so the next person reads why before they refactor.
- **`CHANGELOG.md` — the release half.** One `### Added` bullet under `## [Unreleased]`, written from the user's perspective and leading with what changed for them, not with the module you touched. Name the config key and its default in the same bullet.
- **Config, if the feature has any.** **Any** new key means bumping `config_version` **and both chart copies** (`deploy/helm/deer-flow/values.yaml` and that chart's `README.md`) — `scripts/check_config_version.sh` is CI's `validate-chart` job, and nothing outside CI reads those copies. It is tempting to assume a single leaf key inside an existing section is exempt; it is not. `config_upgrade.py` compares the **shape**, nested keys included, and at equal versions it _warns and writes nothing_, so an existing install keeps a config permanently missing the key while every launch path prints the warning. Don't reason about it — prove it, on a copy of the previous example:

  ```bash
  git show HEAD:config.example.yaml > /tmp/prev-config.yaml
  python3 scripts/config_upgrade.py /tmp/prev-config.yaml config.example.yaml
  ```

  It must print `+ <your key>` and stamp the new version. If it instead says _stamped current but is missing N field(s)_, the bump is missing.

### 1. Auto-synced Ollama models in `config.yaml`

`scripts/sync-ollama-models.py` queries the local Ollama daemon (or remote, via `OLLAMA_HOST`) and reconciles `config.yaml`'s `models:` section with whatever you have installed via `ollama pull`. Capabilities (`thinking`, `vision`, `tools`) are detected via `/api/show` and translated into DeerFlow's `supports_*` flags.

**Context window (`num_ctx`).** Ollama defaults `num_ctx` to just **2048 tokens** regardless of what a model actually supports — small enough to silently truncate the agent's context (system prompt + tools + skills + memory + conversation), and smaller than the 8192-token `num_predict` output budget the entries request. The sync therefore reads each model's **native context length** from `/api/show` (`model_info.<arch>.context_length`) and writes an explicit `num_ctx`, clamped to **32768** so a 128K-native model doesn't allocate an OOM-sized KV cache on a typical local GPU. Override the clamp with `--num-ctx-cap N` (or `--num-ctx-cap 0` for each model's full native length). `num_predict` is kept at or below half the window so there's always room for the prompt.

**VRAM-aware sizing.** Once DeerFlow knows how much GPU memory you have, the flat 32768 clamp is replaced by a **per-model estimate**: the largest window whose KV cache fits next to that model's weights in your budget. The math uses each model's attention geometry from `/api/show` (layers × KV heads × head dims, so GQA models are costed correctly, and hybrid models only for the layers that keep a cache: a per-layer `head_count_kv` with zeros, or `full_attention_interval`) and its weights size from `/api/tags`, minus a conservative overhead reserve; the result is floored to 2048-token steps and **never below 32768** (`MIN_AGENT_NUM_CTX`, §30) — sizing can raise a window above the clamp, never shrink it below what the agent runs in. A 3B model on a 24 GB card gets its full native window; a 32B model on the same card gets what actually fits.

**The budget is detected when none is set.** With the daemon on this machine (a loopback query host), each launch reads the dedicated GPUs' memory through `detect_dedicated_vram_gb`, the nvidia-smi / rocm-smi half of the one detector `make setup` and the GPU arbiter also use. A remote daemon runs on a GPU nothing here can measure, and Apple unified memory is shared with the OS, so both keep the flat clamp unless configured. Detection feeds the sync only: the runtime GPU-residency gate (§34) still engages on a configured `vram_gb` alone, so finding a card never starts serializing subagents. Without it every model got the same 32768 window, the identical-limit report that prompted it. `make setup` writes the value (Apple's 75% Metal budget included), or set it by hand; `vram_gb: 0` turns sizing off:

```yaml
ollama:
  vram_gb: 16 # GPU memory budget in GiB
  kv_cache_type: q8_0 # optional; must match the daemon's OLLAMA_KV_CACHE_TYPE
```

`kv_cache_type: q8_0` sizes for a quantized KV cache — near-lossless, roughly half the per-token memory, so roughly **double the affordable window**. It only _assumes_ the setting: KV-cache quantization is a server-side Ollama env var that DeerFlow can't set per request, so enable it on the daemon (`sudo systemctl edit ollama` → `Environment="OLLAMA_KV_CACHE_TYPE=q8_0"`; older Ollama also needs `OLLAMA_FLASH_ATTENTION=1`). Models without flash-attention support silently fall back to f16 on the server — worst case the estimate is optimistic and Ollama offloads a few layers to CPU (slower, not fatal). An explicit `--num-ctx-cap` still applies as a hard ceiling, and models whose geometry can't be read keep the flat-cap behavior. `--vram-gb` / `--kv-cache-type` override the config per run.

**The `ollama:` section is the operator's.** The sync reads it and never writes it, and `make config-upgrade` keeps it on both of its write paths in a shape the sync still reads. Both are pinned inside the critical checks (`TestOllamaSettingsSurviveEverySync`, `TestOllamaSettingsSurviveUpgrade`). It matters most for a daemon on another machine, whose GPU cannot be detected, so its `vram_gb` exists only there. The section ships commented out in the example, so nothing merges it back: a `config.yaml` replaced by a fresh copy of the example loses it silently, and every window drops to 32K. That is how it was lost once; no launch, update or sync path does it.

**Or set it in Settings → Models.** The *Local GPU memory* field stores the budget as `ollama_vram_gb` in `runtime_settings.json` under the DeerFlow home (`PUT /api/settings/ollama-vram`, admin-only), outside `config.yaml` entirely: no sync, upgrade or replaced config can lose it. It wins over `ollama.vram_gb` and detection; only `--vram-gb` beats it, and `0` turns sizing off. The sync runs on the host before the containers start, so it finds the file at `$DEER_FLOW_HOME/runtime_settings.json`, else `backend/.deer-flow/` (the directory the Docker stacks bind-mount into the Gateway); the Gateway's residency gate (§34) reads it through `ollama_config.effective_vram_gb`. Both apply at the next launch: the Gateway cannot rerun the sync, because `config.yaml` is read-only in its container. The key and its 0–1024 bounds are spelled in both places, pinned to agree by `TestGpuMemorySavedInSettings` in `test_sync_ollama_models.py`.

**Weight size (`size_bytes`).** The sizing math above already reads each model's on-disk size from `/api/tags` to decide how much KV cache fits beside it; that number is now also _written_ into the entry as `size_bytes`, and the model picker renders it next to the context window (`qwen3:8b · 5.2 GiB · 32K ctx`). It answers the question the window alone cannot: a 20 GiB model and a 32K window do not both fit on a 24 GiB card, and the way you used to find that out was to select the model and notice the daemon had quietly offloaded layers to CPU. It is presentation metadata only — like `price:` and `context_window` it must stay in the model factory's exclude set (§17's trap), because `ModelConfig` is `extra="allow"` and an unexcluded key is forwarded into the provider client's completion request. A daemon that reports no size writes no key.

The script is **idempotent and bounded** — it only owns content between its `BEGIN ollama-sync` / `END ollama-sync` markers. Anything you've hand-edited outside that block (cloud models, custom Ollama overrides) is never touched.

**The markers are the one set of comments `make config-upgrade` must keep.** When an upgrade has keys to add, `scripts/config_upgrade.py` re-dumps `config.yaml`, and a re-dump drops comments. It used to drop these markers too and write `- name:` flush under `models:`; the next launch's sync then kept the unmarked entries and appended a two-space block after them — a PyYAML `ParserError` plus duplicate names, and a Gateway that cannot load its config (reproduced going from `config_version` 41 to 58). The upgrade now cuts the block out, markers included, before parsing, dumps with lists indented under their key, and re-appends the block verbatim at the end of `models:` in the sync's own layout, so the first sync after an upgrade changes nothing. For a config an older upgrade already damaged, the sync follows the list's existing indentation and, only when the markers are missing, replaces the unmarked entries that carry its own signature (`use: langchain_ollama:ChatOllama` plus `display_name: <name> (Ollama)`) instead of duplicating them; a hand-written entry that shares a tag is kept. Pinned by `TestOllamaSyncBlockSurvivesUpgrade` and `TestConfigThatLostItsMarkers`.

It is hooked into **every launch path**, so however you start DeerFlow your Ollama list is refreshed automatically. If the daemon is unreachable, the script no-ops with no changes:

| Path                                  | Where it runs                                        | `base_url` written into entries          |
| ------------------------------------- | ---------------------------------------------------- | ---------------------------------------- |
| `make dev` / `make start` (+ daemons) | `scripts/serve.sh`                                   | `http://localhost:11434` (local runtime) |
| `make docker-start` (Docker dev)      | `scripts/docker.sh`, on the host before `compose up` | `http://host.docker.internal:11434`      |
| `make up` (Docker prod)               | `scripts/deploy.sh`, on the host before `compose up` | `http://host.docker.internal:11434`      |

**Why the base_url differs on the Docker paths.** The sync always _queries_ the host's Ollama over loopback, but inside a container `localhost` is the container itself, not the host where Ollama listens. So for the Docker paths the sync writes `http://host.docker.internal:11434` (the `--container` flag; `host.docker.internal` is mapped to the host gateway via `extra_hosts` in the compose files, and is already in the gateway's `NO_PROXY`). `config.yaml` is edited on the host **before** the containers mount it, so this works even though the gateway mounts `config.yaml` read-only. A genuinely remote `OLLAMA_HOST` (a non-loopback host) is recorded verbatim on every path, since it is reachable from both host and container. **A later launch without `OLLAMA_HOST` falls back to it**: the Docker paths never read `.env` into the sync, so they asked `localhost`, found nothing, and skipped, and the block that earlier run wrote never refreshed (models or windows). When no host was named and `localhost` does not answer, the sync asks the host its own entries point at, which is the one the Gateway already calls. An explicit `OLLAMA_HOST` or `--host` is never second-guessed. That machine's GPU cannot be detected from here, so its windows need the GPU memory from Settings → Models (or `ollama.vram_gb`), and the launch log says so. Pinned by `TestDaemonOnAnotherMachine`.

> **Host-run Ollama + Docker:** for `host.docker.internal` to reach it, Ollama must listen on all interfaces (`OLLAMA_HOST=0.0.0.0 ollama serve`), not just `127.0.0.1` (its default). Otherwise the container can resolve the host but the connection is refused. The Docker launch paths now detect this: when the sync writes `host.docker.internal` entries but the host's Ollama doesn't answer on the Docker bridge gateway, it prints the exact fix (advisory only; Docker Desktop, which proxies host loopback, is exempt). The AIO sandbox containers additionally map the alias themselves and default `OLLAMA_HOST=http://host.docker.internal:11434` into the container env, so agent-run Ollama clients inside the sandbox target the host daemon out of the box — `make dev`'s sandbox preflight prints the same advisory when the host daemon is loopback-bound.

```bash
# Manual run (local runtime — base_url localhost)
python3 scripts/sync-ollama-models.py --verbose

# Manual run for a containerized runtime (base_url host.docker.internal)
python3 scripts/sync-ollama-models.py --container --verbose

# Dry-run (prints proposed config to stdout, doesn't write)
python3 scripts/sync-ollama-models.py --dry-run

# Remote Ollama (queried and written verbatim on every path)
OLLAMA_HOST=http://server.lan:11434 python3 scripts/sync-ollama-models.py

# Explicit base_url override (wins over --container)
python3 scripts/sync-ollama-models.py --base-url http://ollama:11434

# Use each model's full native context window (no 32768 clamp)
python3 scripts/sync-ollama-models.py --num-ctx-cap 0
```

**Daemon lifecycle (`keep_alive`, preload, contention).** The sizing above stops
at the config file; the daemon itself was unmanaged, and three things followed
from that.

_Every subagent call paid a cold start._ Ollama unloads a model ~5 minutes after
its last call. In a turn where the lead thinks for a while and then delegates,
the local subagent's weights have already been evicted and get reloaded from
disk before it can answer — the cost landing on exactly the local-subagent
configuration this fork recommends. `ollama.keep_alive` is now written into
every synced entry (and forwarded by `ChatOllama` to the daemon), with
`ollama.keep_alive_overrides` for per-model values:

```yaml
ollama:
  keep_alive: 30m # "1h", a bare number of seconds, or -1 to never unload
  preload: true # warm models[0] at launch
  keep_alive_overrides:
    qwen3:8b: 1h
```

Unset leaves the daemon's own default, which is the prior behavior — pinning
weights in VRAM is a decision about the whole machine, so the sync does not
assume it.

_The first message of a session was always slow._ `ollama.preload: true` loads
`models[0]` (which is what `models/factory.py` resolves an unspecified model to)
into VRAM at launch, via `/api/generate` with an empty prompt — the load-only
request, no tokens generated. `scripts/serve.sh` runs it **backgrounded**:
loading weights can take tens of seconds and must never sit in front of the
stack starting. It is best-effort in both directions — a busy or absent daemon
is a no-op, and a cloud `models[0]` means there is nothing local to warm.

_Two local models could not both be resident, silently._ A local lead with a
local subagent means two sets of weights in VRAM at once. Ollama does not fail
there — it evicts one to load the other, so every delegation pays a full reload
and the run just crawls. When `vram_gb` is set, the sync now warns at launch
with the real numbers, reusing the same geometry math as the context sizing:

```
[ollama-sync] VRAM contention: qwen3:32b (19.9 GiB) + qwen3:14b (8.9 GiB) need
~30.3 GiB resident together (weights + a 4096-token KV cache each + 1.5 GiB
overhead), but the configured budget is 24 GiB. …
```

A warning, and only a warning: it never silently reassigns the user's model
choice. `make doctor` gained a matching **Local Models** section — daemon
reachable, configured models actually pulled (naming the `ollama pull` for any
that are not), and whether `keep_alive` is set. All warn-only; a deliberately
stopped daemon is not a broken install.

### 2. API-key model auto-config in `config.yaml`

A companion to the Ollama sync for **cloud** models. `scripts/sync-api-key-models.py` runs on every launch, reads the provider API keys in your `.env` (falling back to the process environment), and **uncomments** the matching ready-to-use model block in `config.yaml` — so the right models are enabled on first start with no manual editing.

| `.env` key present   | Models enabled                                                                                                                                                                                                                              | Provider / `use`                                                             |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `ANTHROPIC_API_KEY`  | Claude **Fable 5.2**, **Opus 5.5**, **Opus 5**, **Sonnet 5.5**, **Sonnet 5**, **Haiku 5.5**                                                                                                                                                   | direct Anthropic API (`langchain_anthropic:ChatAnthropic`)                   |
| `OPENROUTER_API_KEY` | Claude **Fable 5.2**, **Opus 5.5**, **Grok 4.7**, **GPT-6.2 Astra**, **GPT-6.2 Sol**, **Gemini 3.8 Flash**, **Llama 4 Maverick**, **MiniMax M3**, **Qwen4 Max**, **Kimi K3.1 Pro**, **Mistral Large 4**, **DeepSeek V4 Pro**, **DeepSeek V4.1 Flash**, **GLM-5.3**, **Nemotron 3 Ultra** | OpenRouter (`langchain_openai:ChatOpenAI` + `base_url`) |
| `OPENAI_API_KEY`     | **GPT-6.2 Astra**, **GPT-6.2 Sol**, **GPT-6.1 Terra**, **GPT-6 Luna**                                                                                                                                                                   | direct OpenAI API (`langchain_openai:ChatOpenAI`)           |
| `XAI_API_KEY`        | **Grok 4.7**, **Grok 4.3**                                                                                                                                                                                                                  | direct xAI API (`langchain_openai:ChatOpenAI` + `base_url`)                  |
| `GEMINI_API_KEY`     | **Gemini 3.8 Flash**, **3.5 Flash-Lite**, **4 Carbon**                                                                                                                                                                                      | native Gemini SDK (`langchain_google_genai:ChatGoogleGenerativeAI`)          |
| `DEEPSEEK_API_KEY`   | **DeepSeek V4 Pro**, **V4.1 Flash**                                                                                                                                                                                                         | direct DeepSeek API (`deerflow.models.patched_deepseek:PatchedChatDeepSeek`) |
| `MISTRAL_API_KEY`    | **Mistral Large 4**, **Small 4**                                                                                                                                                                                                            | direct Mistral API (`langchain_openai:ChatOpenAI` + `base_url`)              |
| `MOONSHOT_API_KEY`   | **Kimi K3.1 Pro**, **Kimi K3**                                                                                                                                                                                                            | direct Moonshot API (`deerflow.models.patched_deepseek:PatchedChatDeepSeek`) |
| `DASHSCOPE_API_KEY`  | **Qwen4 Max**, **Qwen3.7 Plus**                                                                                                                                                                                                             | Alibaba DashScope (`langchain_openai:ChatOpenAI` + `base_url`)               |
| `MINIMAX_API_KEY`    | **MiniMax M3**, **MiniMax M3.1 Flash**                                                                                                                                                                                                      | direct MiniMax API (`langchain_openai:ChatOpenAI` + `base_url`)              |
| `ZAI_API_KEY`        | **GLM-5.3**, **GLM-5.3 Flash**                                                                                                                                                                                                              | direct z.ai API (`langchain_openai:ChatOpenAI` + `base_url`)                 |

The first two rows are the aggregators; the rest are **first-party "home" API blocks**, one per big-name lab that ships its own API. This mirrors how Anthropic is handled — a lab's full lineup lives on the lab's own key, and the flagship is _doubled_: it's reachable through both its home API AND OpenRouter (the direct copy carries no `(p)` privacy caveat) — with Anthropic and OpenAI doubling a **pair**, per step 3 of the audit. So with a lab's own key set, its cheaper siblings light up on the home API only, while its flagship exists on both. OpenRouter keeps its trim "one flagship per lab" set unchanged — except where a smaller sibling is acclaimed in its own right (step 2), which is why **DeepSeek V4.1 Flash** is routed beside V4 Pro.

Every block is independent: each key present enables its own block, and blocks never collide because their `name:`s are provider-prefixed (`openai-gpt-6.2-sol` on the direct block vs. `openrouter-gpt-6.2-sol` on the routed one, just as **Fable 5.2** appears once direct and once via OpenRouter). The adaptive Claude models (Fable 5.2, Opus 5.5, Opus 5, Sonnet 5.5, Sonnet 5) use adaptive thinking — always on for Fable 5.2, Opus 5.5 and Sonnet 5.5 (Haiku takes an explicit budget); DeepSeek and Moonshot home entries ship the OpenAI-compatible `extra_body` thinking toggle, and every thinking-capable entry ships `supports_thinking: true` so DeerFlow's thinking toggle actually engages. (Gemini's home entries go through the native SDK, which has no thinking toggle here — use the OpenRouter Gemini entry or a `gemini_openai_gateway` for Gemini thinking; Mistral Large is not a reasoning model, matching its OpenRouter entry.)

**Bounded and idempotent — safe on a hand-edited config.** The script owns only the model entries between a provider's `# === BEGIN auto-model-config: <provider> ===` / `# === END … ===` markers in `config.yaml` (shipped in `config.example.yaml`, so `make config` copies them in). It:

- **only ever uncomments**, never re-comments — a model you enabled by hand is never turned back off;
- **skips a block whose models are already active**, so a config written by `make setup` (or by hand) is never duplicated;
- **no-ops when the key is missing** or is still a placeholder (`your-…`, empty, or an unresolved `$VAR`);
- **no-ops when the markers are absent** (an older `config.yaml` predating this feature) — nothing to uncomment;
- refuses to run against a config with duplicate top-level keys (same guard as the Ollama sync).

It is hooked into **every launch path**, right after the Ollama sync, so however you start DeerFlow the block is enabled once your key is in place:

| Path                                  | Where it runs                                            |
| ------------------------------------- | -------------------------------------------------------- |
| `make dev` / `make start` (+ daemons) | `scripts/serve.sh` (reads the `.env` it already sourced) |
| `make docker-start` (Docker dev)      | `scripts/docker.sh`, on the host before `compose up`     |
| `make up` (Docker prod)               | `scripts/deploy.sh`, on the host before `compose up`     |

On the Docker paths `config.yaml` is edited on the host **before** the containers mount it (read-only), same as the Ollama sync. `make setup` still enables the identical sets interactively (`scripts/wizard/providers.py` is the shared source of truth for the model definitions).

```bash
# Manual run (reads repo-root .env and config.yaml)
python3 scripts/sync-api-key-models.py --verbose

# Preview without writing
python3 scripts/sync-api-key-models.py --dry-run

# Point at a specific config / env file
python3 scripts/sync-api-key-models.py --config config.yaml --env-file .env --verbose
```

Model ids current as of 2026-07 — edit the block in `config.example.yaml` (or `config.yaml` after it is enabled) to add, drop, or re-slug models.

The roster this script enables — which models are bundled, how their settings and
prices are kept current, and the periodic audit that checks all three — is its own
section: [The model bundle and its audit](#the-model-bundle-and-its-audit).

### 3. Per-thread subagent model override (Ultra mode)

A second model selector appears next to the lead-model picker when **Ultra mode** (subagents enabled) is active. Default is "Follow lead" (subagents inherit the lead model, identical to upstream behavior). Pick anything else and `task` tool delegations route to that model instead.

Backend reads `subagent_model_name` from the LangGraph thread context in `task_tool.py` and overrides the resolved subagent model. Frontend stores the choice in `AgentThreadContext` only — **ephemeral per thread**, no localStorage. Switch threads and it resets to "Follow lead".

Since the 2026-10-22 sync the key is shared with upstream's scoped child-model control ("ask <model> to …", #7249), which treats it as a run-only choice: the Gateway writes it to the runtime context alone, the lead agent authorizes it and **rejects it on a run without subagents**, and `task` refuses a `model_name` that contradicts it. So `buildRunContext` sends it only when the run can delegate, a one-run choice beats the dropdown, and the lead-agent factory follows the lead (with a warning in the log) when the agent disallows subagents or the picked model is no longer configured. The selection stands cost-aware routing (§15) down whichever way it arrived; `task(model=...)` (§22) still outranks it.

Models flagged `supports_tools: false` (only Ollama models that don't report the tools capability) appear at the bottom of the list, dimmed, with a "(no tool support)" annotation. Still selectable in case the flag is wrong; tool-using subagents will simply fail at runtime.

### 4. Follow-up suggestions off by default (+ model picker)

Upstream generates the clickable follow-up-question chips after every answer via an extra one-shot LLM call. That is real per-turn cost you may not want, so this fork defaults it **off** and makes it a first-class, per-user preference.

- **Default off.** The client-side setting `suggestions.enabled` defaults to `false` (`frontend/src/core/settings/local.ts`), so a fresh browser makes no suggestion calls. The frontend only requests suggestions when the server master switch (`config.yaml → suggestions.enabled`, unchanged) **and** the per-user toggle are both on.
- **Toggle in settings.** A new **Settings → Suggestions** page (`suggestions-settings-page.tsx`) exposes the toggle. If the operator has disabled suggestions server-side, the toggle is greyed with an explanatory hint.
- **Model picker.** Under the toggle, a dropdown chooses which model writes the questions. The first option, **"Follow workflow selection"** (`modelName: undefined`), reuses the thread's current model — identical to the previous behavior. Pick any configured model instead (e.g. a cheap one) and it is sent as the suggestions request's `model_name`; the backend endpoint already accepts that override, so no backend change was needed.

The preference lives in `localStorage` (`deerflow.local-settings`) alongside the other client settings — per-browser, not per-thread. The goal is purely cost control: leave it off, or point it at a cheap model, and the suggestion feature stops being a silent tax on every turn.

### 5. Passwordless by default (local use)

Upstream ships a full email/password (plus optional SSO) login wall: on first run you create an admin through `/initialize`, and every browser then has to log in. For a personal machine — and especially for reaching the app from another device on your LAN — that wall is pure friction. This fork **defaults the local stack to no login at all**.

The mechanism is upstream's own `DEER_FLOW_AUTH_DISABLED` switch, which both the Gateway (`backend/app/gateway/auth_disabled.py`) and the Next.js SSR auth check (`frontend/src/core/auth/auth-disabled-user.ts`) already honor: when set, every request resolves to the built-in `default` admin user, the login/setup pages are skipped, and there is no password to manage. The fork just turns it **on by default** at launch:

- **Where it's wired.** `scripts/serve.sh` exports `DEER_FLOW_AUTH_DISABLED="${DEER_FLOW_AUTH_DISABLED:-1}"` (in the `apply_default_auth_mode` helper) right after loading `.env`, before the gateway and frontend are launched, so **both** child processes inherit it. This covers every local path: `make dev`, `make start`, and their `--daemon` variants. The Docker **prod** path (`make up` / `scripts/deploy.sh`) has a matching `apply_default_auth_mode` helper that resolves the value from `.env` (via `read_dotenv_value`, which honors an already-exported shell var first) and defaults it to `1`, then exports it; `make up` prints a warning line when auth ends up off. Because `deploy.sh` doesn't source `.env` into the shell and the frontend container reads only `frontend/.env`, `docker-compose.yaml` forwards `DEER_FLOW_AUTH_DISABLED` **and** the production markers `DEER_FLOW_ENV` / `ENVIRONMENT` to **both** the gateway and frontend `environment:` blocks — otherwise the two containers could disagree on whether auth is on. (Before this fix, `make up` was _not_ wired with the default, so a home-lab Docker deploy hit the login wall unexpectedly — see "Troubleshooting: nginx 502 after `make up`" below.)
- **Opt-out, not forced.** Set `DEER_FLOW_AUTH_DISABLED=0` in `.env` to restore the normal email/password login. Any explicit value you set (0 or 1) is preserved — the default only fills in the unset case. Both `.env.example` files document the toggle.
- **Self-disabling in production.** The flag is ignored whenever `DEER_FLOW_ENV` / `ENVIRONMENT` is `prod`/`production` (enforced in both `auth_disabled.py` and `auth-disabled-user.ts`), so a real deployment that sets that variable keeps authentication on regardless of this default. The Docker stack also publishes its entry port on `127.0.0.1` (loopback) by default (`BIND_HOST`), so the default surface is local-only.
- **LAN note.** Because there's no login, any device that can reach the server (e.g. `http://<your-ip>:2026`) is in — that's the point, but it also means anyone on your network is too. Keep it to trusted networks, or flip `DEER_FLOW_AUTH_DISABLED=0` and use the login.
- **Dev-server access from other devices works out of the box too.** Next.js gates its dev resources (`/_next/*`, fonts, HMR) with `allowedDevOrigins` — an unlisted host 403s the client bundles, so the page renders but never hydrates (visible shell, dead buttons, no input box). To match the passwordless-for-LAN default, `frontend/src/dev-origins.js` now **defaults that allowlist to the private-LAN and Tailscale ranges** (`10.*`, `172.*`, `192.168.*`, `100.*` Tailscale CGNAT, `**.ts.net` MagicDNS, `*.local`), so `make dev` reached from a phone on the network or over Tailscale hydrates without extra config. `DEER_FLOW_DEV_ALLOWED_ORIGINS` still adds hosts the defaults miss (a custom domain, an IPv6 literal); `DEER_FLOW_DEV_ALLOWED_ORIGINS_STRICT=1` drops the built-in defaults for upstream's stricter behavior. Dev-only — production builds ignore `allowedDevOrigins`. Pinned by `frontend/tests/unit/dev-origins.test.ts` (which runs the defaults through Next's real matcher).

`config.yaml` is unchanged; this is purely an environment default, so it ships in the fork (via `serve.sh` / `deploy.sh` + the `.env.example` docs) rather than per-install. Pinned by `backend/tests/test_serve_auth_default.py` (local launcher) and `backend/tests/test_deploy_auth_default.py` (Docker prod launcher opt-out precedence + the compose forwarding of `DEER_FLOW_AUTH_DISABLED` / `DEER_FLOW_ENV` / `ENVIRONMENT` to both containers).

### 6. Multi-user mode toggle (combine or isolate histories)

Upstream scopes every conversation to an owner `user_id`, so each login only sees its own threads. That's right for a shared deployment, but it has a sharp edge on a personal fork: once you go passwordless (§5) the effective user is always `default`, yet any conversations created back when login was on live under real account ids — so they're "stranded", invisible under `default`, and the phone and PC appear to have separate histories. **Multi-user mode** is a toggle for exactly this.

- **What it does.** ON (default) = upstream behavior, per-login thread isolation. OFF = one shared workspace: thread listing and per-thread access ignore the owner filter, so **every conversation is visible regardless of which login or device created it** — including the stranded pre-passwordless ones.
- **Where it lives.** Settings → Account, as a switch (admin-only; in passwordless mode the built-in `default` user is admin). Turning it OFF pops a confirmation explaining it will combine all histories; turning it back ON is immediate and restores isolation. It is a **server-wide** setting (not a per-browser preference) — that's what makes it actually merge phone + PC — persisted as JSON under the DeerFlow home dir (`runtime_settings.json`), read hot (no restart), never touching the operator's `config.yaml`.
- **How it's wired.** `deerflow/config/runtime_settings.py` owns the setting plus `resolve_owner_scope()` — a read/access resolver that returns `None` (no owner filter) when the mode is OFF and otherwise defers to the normal `resolve_user_id`. The thread-metadata store (`search`/`get`/`check_access`) and run-store read helpers use it, so the sidebar lists everything and any thread can be opened/continued; `check_access` returning True covers every `owner_check` route guard in one place. **Writes still stamp the real owner**, so re-enabling isolation cleanly restores each login's own view. Gateway `GET`/`PUT /api/settings/multi-user-mode` reads/toggles it (PUT admin-gated).
- **Security.** With it OFF, anyone who can reach the server sees all conversations — the same trust model as passwordless. Leave it ON on any shared/public deployment.

- **Off the event loop.** Reading the mode stats `runtime_settings.json` (and re-reads it after a change, so a sibling worker's toggle is seen), so the async repositories call `resolve_owner_scope` and `is_multi_user_mode_enabled` through `asyncio.to_thread`. Upstream's strict gate in `tests/blocking_io/test_run_start_config_reads.py` and `test_goal_from_chat.py` fails on any inline call.
- **Shares stay owner-only with the mode OFF.** Upstream's public share link resolves only while the share's `owner_id` is the thread row's `user_id`, so sharing another login's (or a NULL-owner legacy) conversation would mint a link that is dead from the start. `capture_share` refuses that with 403 before any snapshot or row is stored (`test_shares_router.py::test_shared_workspace_refuses_sharing_another_logins_thread`).

Pinned by `backend/tests/test_multi_user_mode.py` (setting round-trip, owner-scope bypass, thread isolation ON vs OFF, admin-gated API) and `frontend/tests/unit/core/settings/multi-user-mode.test.ts`.

### 7. Live cost overview in the conversation header (model-aware) + memory/suggestions counters

The conversation header already showed a token counter (input / output / total for the whole thread). This fork adds a **real-cost estimate** next to it, and — because a personal deployment mixes premium, cheap, and free-local models on purpose (§"Why mix local and cloud" below) — makes it **model-aware** so the number reflects what you actually spent, not a single headline rate.

- **Where the price comes from.** Each model's `price:` block in `config.yaml` (`currency`, `input`, `output`, optional `cache_hit`) plus an optional `discount:` beside it — the fields §17 introduced; the legacy `pricing:` block (`input_per_million`, `promo_*_per_million`, …) and the price-in-the-name parser are still read for configs written before that, in that order of precedence. **All 42 bundled paid models ship priced** on both the auto-config and `make setup` paths, so the estimate works out of the box whichever provider you use; only unpriced local Ollama models contribute nothing. No price anywhere → the cost line simply hides (token counts still show).
- **The cost is green, and a live discount shows both prices.** The figure reads as money rather than as another token counter, so it is rendered in green (`text-emerald-500`) in both the header pill and the dropdown. When any model in the thread is currently discounted, the dropdown shows **two** totals side by side — the green one is what the conversation costs at today's promo rate, the red one (`text-red-500`) is the same thread billed at the standard rate it reverts to when the promo ends — with a `promo rate now` / `standard rate` legend beneath. Both totals cover the **whole** thread: an undiscounted model contributes its ordinary cost to each, so the pair is directly comparable rather than being a discounted subtotal beside a full total. The header pill stays a single number (what you actually pay now); there is no room there to label a pair. `promo_total_cost` is null — and the UI falls back to one green figure — when nothing in the thread is discounted, or when the promo total happens to equal the standard one, because printing the same number twice in two colours claims a discount that does not exist.
- **A missing price explains itself.** A model that burned tokens with no price configured is reported in the endpoint's `unpriced_models`, and the header names it: _"No cost shown: no price is configured for `<model>`"_ when nothing was priceable, or _"Excludes `<model>` — no price configured, so the real cost is higher"_ when the total covers only some of the run. Without this a hand-added model silently renders a bare `—` (or a quietly low total), which is indistinguishable from the feature being broken — the exact failure that hid the two bugs above.
- **Model-aware, so subagents are billed correctly.** The cost is summed from each run's **per-model** `token_usage_by_model` split, not a flat rate on the thread total. A run whose lead was Opus and whose subagents ran on Haiku or a local Ollama model is priced Opus-for-Opus and Haiku-for-Haiku — the lever this fork exposes (§3, the per-thread subagent model dropdown) shows up directly in the number. Prompt-cache hits are billed at the cache-hit rate when configured (a conservative upper bound otherwise), reusing the exact same cache-aware math as the ops console.
- **Provider-reported model ids are resolved back to your config entry.** `token_usage_by_model` buckets are keyed by what the _provider_ reported (`response_metadata.model_name`), which is routinely **not** the id in `config.yaml`: LangChain records the API-resolved model, so Anthropic hands back the dated snapshot its alias resolved to (`claude-opus-5` → `claude-opus-5-20260115`), OpenAI does the same, OpenRouter appends `:variant` routing tags, and a routed slug carries a `vendor/` prefix. Exact-string matching therefore found **no** price for any bucket, so every per-model `cost` was null and `total_cost` stayed null while `currency` was set — which is exactly the `—` the header rendered from the day this feature shipped. `lookup_pricing` now tries a small ordered set of normalized forms by **exact** lookup (never a prefix scan, so a normalization can only ever hit a model the operator actually configured): the reported id, then with the `vendor/` prefix peeled, the `:variant` tag dropped, and a terminal date stamp (`-20260115`, `-2026-01-15`, `@20260115`) removed. Most-specific-first, so a configured OpenRouter copy is still billed at its own routed price rather than the direct entry its slug reduces to; the date pattern is deliberately narrow, so a genuinely different sibling (`claude-opus-5-turbo`) stays unpriced instead of inheriting a neighbour's rate. Ollama tags (`qwen3:8b`) match exactly first and are unaffected.
- **A streamed model id can arrive doubled, and is collapsed before anything prices it.** The reported id is not always _reported_: for a streamed response LangChain assembles it chunk by chunk with `merge_dicts`, which **concatenates** two equal strings under the same `response_metadata` key. `langchain_openai` writes `model_name` on every chunk carrying a `finish_reason`, and some OpenAI-compatible providers (OpenRouter among them) send more than one such chunk — so the assembled message says `deepseek/deepseek-v4-prodeepseek/deepseek-v4-pro`, and its `finish_reason` says `stopstop`. Nothing raises: the id simply matches no configured model, so every token it burned counted as unpriced and the header fell back to `—` while the unpriced note named a model that does not exist. `deerflow.model_ids.normalize_reported_model_name` collapses a whole id repeated end to end, applied where a reported id is read — the run journal's per-model buckets (the single write path for every cost consumer), the subagent token collector, the one-shot LLM used by the memory/suggestions counters, and `SpendBudgetMiddleware`'s message fallback, where an unrecognized model prices at **zero** and would leave a capped account uncapped on exactly that provider. The rule is deliberately narrow — **only** an exact whole-string repetition, never a mismatched pair (`claude-opus-5claude-haiku-4-5`) or a partial one (`claude-opus-5claude-opus-5-20260115`), because guessing which half is real would bill one model at another's rate, and that is worse than showing no cost. Runs already persisted with the doubled key need no migration: `lookup_pricing` tries the collapsed form as one of its candidates, and the two store aggregations plus the console's spend/usage reports normalize on read, so an old bucket merges into the model it names instead of standing as a second, unpriced row. Pinned by `backend/tests/test_model_ids.py` and cases in `test_pricing.py`, `test_token_usage_by_model.py`, `test_thread_token_usage.py`, `test_console_router.py` and `test_spend_budget_middleware.py`.
- **Ollama / unpriced = $0.** A model with no `pricing:` block contributes nothing to the cost — local inference is treated as free even though it burns electricity. The header's **?** tooltip says exactly this so the number is never mistaken for a billing statement.
- **Everything the conversation spends is counted, not just its runs.** Four LLM calls never become a graph run, so none of their tokens reach the thread's run totals: background **memory** extraction (§"Long-term memory off by default"), follow-up **suggestions** (§4), the composer's **prompt polish** rewrite, and the per-turn **goal** completion check. (Since the 2026-10-05 sync upstream bills the goal check into the run it evaluates whenever the worker passes its journal's `usage_callback`, so the **Goal check** row now only collects the callback-less calls — counting it in both places would bill it twice.) Each is tracked in a small **durable** per-thread registry and shown as its **own** priced counter in the header dropdown when non-zero, so you can see what each costs on top of the conversation itself. The registry survives a Gateway restart — see _Durable auxiliary counters_ below.
- **The rule, because it is what makes the number trustworthy: an unrecorded sink is not free, it is invisible.** A missing counter does not show a warning or a `—`; the header simply prints a total _lower_ than the money that left the account, and nothing on screen distinguishes that from a cheap conversation. Two sinks shipped that way and were found by this audit rather than by a bug report:
  - **`input_polish`** is the one that mattered most, because `input_polish.enabled` is **`true` out of the box** — it is the only auxiliary sink a user pays for without having opted into anything. Every press of the composer's polish button was a real provider call charged to nobody.
  - **`goal`** fires once per turn for as long as a goal is active on the thread, and again for every hidden continuation, from the run worker _after_ the graph run has finished — which is exactly why its tokens have no run left to attach to. On a long-running goal it is not a rounding error.
    So the rule now stated in `deerflow/runtime/aux_usage.py`: **a new non-graph LLM call that takes a `thread_id` gets a category in `CHAT_AUX_CATEGORIES` in the same change set that adds it.** The one deliberate exception is `agent_generation`, which reads several conversations and belongs to none of them; it is billed to a synthetic thread id so it appears on the spend page's feature table rather than in one chat's header.
- **One unpacking of `usage_metadata`, not one per call site.** Every sink reads the same response shape — `input_tokens` / `output_tokens` / `total_tokens` plus a cache-hit count nested under `input_token_details.cache_read`. That nesting is the part a hand-written fifth copy drops, and a dropped cache-read count bills a cached prompt at the full input rate. `aux_usage.usage_metadata_kwargs` owns it, and `record_aux_usage_metadata` / `arecord_aux_usage_metadata` are what the sinks call. The routers keep their own `try/except` **on top of** the helper's: "a broken counter never breaks the feature it is counting" has to hold when a layer _beneath_ the call site changes, not only when the store is down.

**Where it's wired.**

| Piece                                                                                                                  | Location                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shared pricing math (build map, provider-id resolution, per-token cost, per-run cost, one-currency guard, promo rates) | `backend/app/gateway/pricing.py` — extracted from `routers/console.py` so the console and the thread endpoint price identically. `_pricing_lookup_candidates` owns the provider-reported-id normalization, so the console, the thread endpoint, and the memory/suggestions aux counters all resolve ids the same way. `_parse_promo_rates` validates a discount (both directions, positive, at or below list) and `ModelPricing.promo()` hands it back as an ordinary `ModelPricing`, so `token_cost` prices a promo through the same formula as a standard rate rather than a second one that could drift                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Bundled model prices                                                                                                   | All 43 paid entries carry a `price:` block in `config.example.yaml`'s marker blocks, mirrored by `scripts/wizard/providers.py::MODEL_PRICES`; a test asserts the two agree, and no price may appear in a `display_name` (§17)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Thread cost endpoint                                                                                                   | `GET /api/threads/{id}/token-usage` (`routers/thread_runs.py`) now returns `total_cost`, `promo_total_cost` (the same whole-thread total at live discount rates, null when nothing is discounted), `currency`, `unpriced_models` (models that spent tokens with no configured price), per-model `cost`/`input`/`output`/`cache_read`, `superseded_cost`/`superseded_promo_cost`/`superseded_tokens`/`superseded_runs` (spend on turns an edit or regeneration replaced — inside the total, outside the chart), and an `aux` map (memory/suggestions tokens+cost). The store aggregation (`runs/store/memory.py`, `persistence/run/sql.py`, shared `new_by_model_usage_entry()`) now carries the per-model input/output/cache-read split the pricing needs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Auxiliary-usage registry                                                                                               | `backend/packages/harness/deerflow/runtime/aux_usage.py` — thread-safe, bounded (LRU over 4096 threads), and **durable**: a write-through cache over `runtime/aux_usage_store.py`, a small dedicated SQLite file at `<DeerFlow home>/aux_usage.sqlite3`. `CHAT_AUX_CATEGORIES` names the four per-conversation sinks. Memory records via `_host_default_extraction_callback` (`agents/memory/manager.py`, the **synchronous** API — it runs on a loop-less debounce thread); suggestions via `run_oneshot_llm_with_usage` (`utils/oneshot_llm.py`) from `routers/suggestions.py`; prompt polish the same way from `routers/input_polish.py`; the goal check from `runtime/goal.py::evaluate_goal_completion`, and upstream's `/goal from-chat` objective synthesis from `runtime/goal_synthesis.py::synthesize_goal_objective` (same `goal` category, recorded before its verdict is parsed, so an unclear answer is billed too; the 2026-11-15 sync shipped it unbilled). The goal check reads the served model off `response_metadata` (the evaluator usually runs on the configured default, so the requested name is `None`) and normalizes it through `deerflow.model_ids` like every other reader of a provider-reported id. Async callers go through `arecord_aux_usage_metadata` / `aget_thread_aux_usage`, which offload the file IO |
| Frontend                                                                                                               | `token-usage-indicator.tsx` renders the green cost (plus the red standard rate and its legend while a promo is live) + `?` tooltip + aux rows + the unpriced-model note; `core/threads/token-usage.ts` (`threadTokenUsageToCostSummary`, `formatCost`); both chat pages pass the summary; i18n `tokenUsage.cost` / `costHint` / `unpricedOnly` / `unpricedPartial` / `promoRate` / `standardRate` / `memory` / `suggestions`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

**Cost per step — which turn got expensive.** The totals answer "what has this conversation cost". They structurally cannot answer _which turn_ cost it, which is the question a thread that switches models mid-conversation actually raises. A small chart in the cost dropdown does, with a toggle between the two readings:

- **x axis = steps.** One step is one completed run — a user message and the answer to it — numbered from 1 in the order the conversation happened, not in whatever order a store returned the rows. A resumed or replayed run can land in the thread index out of order, so both stores sort by `created_at` explicitly (pinned by `test_runs_recorded_out_of_order_are_still_chronological`).
- **Two modes, and the form changes with them, because the job does.** _Each step_ is a magnitude comparison across discrete turns → **columns**. _Running total_ is a trend → a **line with an area wash**. Drawing a running total as columns would imply each bar is an independent quantity; drawing discrete turns as a line would imply the cost moved continuously between them. The last cumulative point equals the headline total by construction — pinned by `test_steps_sum_to_the_thread_total` (backend) and `the last cumulative value equals the thread total` (frontend), because a chart that disagrees with the number printed directly above it is worse than no chart. The one thread where those two numbers legitimately differ is one whose turns have been **replaced** by an edit; there the identity becomes _chart + replaced = total_, and the header prints the replaced figure between them so the difference is named rather than discovered (see _Three things a real conversation does to the estimate_ below).
- **A step is priced exactly the way the thread is** — each model in that run at its own rate, through the same `lookup_pricing` / `token_cost` helpers. An Ultra-mode step whose subagent ran on a cheap model is not billed at the lead's rate, and the promo basis follows the same rule as `promo_total_cost`: null when nothing in the step is discounted, so the UI never prints the same number twice in two colours.
- **An unpriced step is a gap, not a zero.** A local Ollama turn draws no column at all. A bar on the floor reads as "this turn was free", which is a different claim from "nothing could price this turn". The _cumulative_ series treats it as contributing nothing, so the running total stays flat across it — matching the thread total, which also skips unpriced models.
- **The y axis always starts at zero.** A non-zero baseline exaggerates the difference between turns, which is the standard way a spend chart misleads. Pinned by `the y scale starts at zero so near-identical turns look near-identical`.
- **No charting dependency.** The chart is hand-rolled inline SVG: the repo enforces route asset budgets (`pnpm perf:check`), and pulling in a charting library for one 64px sparkline would spend that budget badly. The geometry lives in `core/threads/cost-chart.ts`, separate from the component, so the maths is unit-testable — an off-by-one in a scale is invisible at that size but makes the chart lie about money.
- **One series, so no legend; one direct label, not a number on every point.** Per-step labels the most expensive turn, cumulative labels where the total ended. The series colour is emerald-600 (`#059669`) rather than the emerald-500 used for the cost text: 600 is the step that passes the lightness band, chroma floor, and 3:1 contrast against **both** the light and dark chart surfaces, so one validated step serves both themes with no theme-conditional colour.

**Three things a real conversation does to the estimate.** A cost number is only worth showing if it still tells the truth after the conversation has been lived in. Three ordinary events break a naive implementation, and each one is now pinned by `backend/tests/test_thread_cost_robustness.py`:

- **The Gateway restarts, or you press stop, or a run times out.** Those tokens were already sent to the provider and already persisted — the journal flushes a per-model progress snapshot while the run is alive, and the worker writes the final one whatever status the run ends in. But the aggregation counted only `success` and `error`, so a restart **deleted money from the header**: `RunManager.shutdown` marks every in-flight run `interrupted`, and an interrupted run's spend simply stopped existing. Worse, it stopped existing _only there_ — `resolve_spend_budget_status` and the spend console price every run row in the window regardless of status, so the same tokens kept counting against the currency cap shown two lines below the total that had just forgotten them. The counted set is now one shared constant, `runs/store/base.py::COUNTED_RUN_STATUSES` (`success`, `error`, `timeout`, `interrupted`, and since the 2026-11-10 sync `waiting_for_input`: a run paused for tool-call approval has already billed the call that proposed the tool, and its resume is a separate row), used by both stores; `pending` stays out because a queued run that never reached a model has nothing to count, and `running` stays opt-in behind `include_active`. Two tests keep the set honest as the lifecycle grows: one asserts every `RunStatus` member is either counted, active, or explicitly `pending` — a new status cannot join the enum and silently fall out of the bill — and one asserts every terminal status the spend cap charges for also reaches the header.
- **The model changes mid-conversation**, which is the entire point of a deployment that mixes premium, cheap, and local models. This already worked — each run carries its own `token_usage_by_model` split and each turn is priced at the rate of the model that ran it — and is now pinned per-turn as well as per-thread, together with the realistic way a historical thread loses its price: a model **removed from `config.yaml`** later on. That turn draws no column (a gap, not a zero), the total keeps every turn it can still price, and `unpriced_models` names the one it cannot.
- **You edit an earlier message.** Editing supersedes the turns that followed it, and the transcript stops showing them — but the money was spent, and a total that shrank when you edited a message would be a lie about the bill. So the spend **stays in `total_cost`**, and what changes is where it is drawn: those runs are no longer turns of the conversation, so they are no longer steps of the chart. Leaving them in was the actual defect — the chart showed more steps than the thread had turns, and "step 3" was not the third thing the user asked, silently, with no way to tell replaced work from real. The endpoint now asks the same visibility rules the message history uses (`_default_history_hidden_run_ids`: edit sources, failed edit attempts, superseded regenerations), drops those runs from `steps[]`, renumbers what is left so step _n_ is the _n_th visible turn, and reports the discarded spend once as `superseded_cost` / `superseded_promo_cost` / `superseded_tokens` / `superseded_runs`. The header renders it as a **Replaced turns** row between the total and the chart — the two numbers it reconciles — with a tooltip saying why it is inside one and outside the other. `null`, not `0.0`, when nothing was replaced, so an unedited conversation gets no row rather than a permanent "$0.00 replaced". The lookup is wrapped: a run manager that is missing or throwing degrades to charting every run, because a broken counter must never take down the counter it is counting.

**Where the per-step data comes from.** `aggregate_tokens_by_thread` gained a `by_run` list beside `by_model` — one entry per completed run, oldest first, each keeping its own per-model split. Both stores build it through the shared `new_per_run_usage_entry` / `add_per_run_model_usage` helpers in `runs/store/base.py` so the memory and SQL aggregations cannot drift (pinned by `test_memory_and_sql_stores_agree_on_by_run`). The endpoint turns that into `steps[]`; a store that predates the field degrades to an empty chart rather than an error.

**Verify it works.** The pricing math and the endpoint are both offline-testable, so the backend tests are the fast gate:

```bash
cd backend && uv run pytest tests/test_pricing.py tests/test_thread_token_usage.py tests/test_aux_usage.py tests/test_aux_usage_wiring.py
cd backend && uv run pytest tests/test_thread_step_costs.py   # per-step costs: ordering, per-model pricing, promo basis, store parity
cd backend && uv run pytest tests/test_thread_cost_robustness.py  # RUN THIS FOR ANY PRICING/RUN-STORE CHANGE: restart, mid-thread model switch, edited message
cd backend && uv run pytest tests/test_input_polish_router.py tests/test_suggestions_router.py   # the two composer sinks' routes
cd backend && uv run pytest tests/blocking_io/test_aux_usage.py   # the durable aux store's IO stays off the event loop
make doctor      # 'model pricing' names the symptom when nothing configured can be priced
cd backend && uv run pytest tests/test_config_integrity.py -k BundledModelPricing   # every model priced; name pair == pricing block; promo pair == promo block
cd frontend && pnpm test token-usage                                                 # cost summary incl. promo + aux promo collapse + replaced-turn spend
cd frontend && pnpm test cost-chart && pnpm test cost-per-step-chart                  # chart geometry + the per-step/cumulative toggle
```

Then in the browser (`make dev` → open a chat that has run at least one turn): the header pill shows a **green** dollar amount; opening it shows **Estimated cost** in green, the **Cost per step** chart beneath it (switch the toggle and confirm the columns give way to a rising line whose end label matches the total above), and — if any model in the thread is currently discounted — a red standard total beside it with the `promo rate now` / `standard rate` legend. Run an **Ultra-mode** turn with the subagent set to a discounted model (Gemini 3.8 Flash is the one currently discounted, at home and on OpenRouter, until 2026-12-31) and a full-price lead: the gap between the two totals should equal the subagent's saving only. Memory/suggestions rows are green and priced per their own model. Press the composer's **polish** button once and confirm a **Prompt polish** row appears (it is on by default, so this is the row most installs will actually see), and set a goal on the thread: its checks now land in the run's own total rather than a **Goal check** row, which stays empty for ordinary web runs. **Then restart the Gateway** (`make stop && make dev`) and reopen the same thread: every auxiliary row must come back with the same totals — that is the durability half, and it is the one thing a unit test cannot show you end to end. `<DeerFlow home>/aux_usage.sqlite3` is the file behind them.

**Durable auxiliary counters.** The memory and suggestions counters used to be process-local and reset on every Gateway restart. That was fine for a display counter and a bad foundation for a budget or a spend report, so they are now persisted.

- **Where.** `runtime/aux_usage_store.py`, a small dedicated SQLite file at `<DeerFlow home>/aux_usage.sqlite3` (default `backend/.deer-flow/`). Set `DEER_FLOW_AUX_USAGE_DB=<path>` to move it, or `DEER_FLOW_AUX_USAGE_DB=0` to go back to the old process-local counter.
- **Why a dedicated store and not the runs DB.** Memory usage is recorded from the memory updater's debounce worker — an ordinary `threading.Timer` thread with **no event loop** — and the application database is an async SQLAlchemy engine bound to the Gateway's loop. Reaching it would need a queue drained by that loop, which only works while a Gateway is running and loses whatever has not drained at shutdown. A plain `sqlite3` connection is usable from any thread, so one code path serves the Gateway, the embedded client, and the TUI; it commits where the call happens (nothing to lose on a hard crash); it needs no synchronous Postgres driver and no alembic revision; and aux usage has no foreign key into `runs`, so co-locating it buys nothing.
- **The in-memory registry is still there, as a write-through cache**, hydrated from the store on a thread's first touch — so the header keeps reading from memory. The LRU cap (4096 threads) now evicts _cache entries_ rather than data: an evicted thread re-hydrates on its next touch.
- **Rows are append-only events with a `recorded_at`**, so a later spend window or attribution report can slice by date without a schema migration.
- **It is best-effort.** A store that cannot be opened or written logs one warning and the counter falls back to process-local for that run; memory extraction and chat responses are never disturbed.
- **Blocking IO.** The store is a local file, so `record_aux_usage` / `get_thread_aux_usage` touch the disk. They are safe from any thread (that is the point) but not from the event loop; async callers use `arecord_aux_usage` / `aget_thread_aux_usage`, pinned by `backend/tests/blocking_io/test_aux_usage.py`.
- **Multi-worker caveat.** The cache is per process, so with several Gateway workers one worker's header can lag a sibling's aux writes until that thread re-hydrates (restart or LRU eviction). The persisted totals are always complete; only a cached view can be behind. The fork's target is a single-process personal deployment.

**Caveats (deliberate).** Cost reflects **persisted runs only** (in-flight stream deltas aren't priced until the run completes). All priced models must share one currency (mixed currencies disable cost, same rule as the console).

**Tests (does it calculate correctly?).**

- `backend/tests/test_pricing.py` — the pricing math end-to-end: per-million pricing, cache-hit vs miss, the multi-model (subagent) run cost, unpriced/zero-priced skipping, and the mixed-currency guard. Also pins the **provider-reported id resolution** that made the header show `—`: Anthropic dated snapshots, OpenAI dashed-date and Vertex `@date` suffixes, OpenRouter `:variant` tags, a routed slug falling back to a direct entry, a configured routed copy still winning over that direct entry, sibling models never inheriting each other's rate (`claude-opus-4-8-…` vs `claude-opus-5`), an unconfigured/local id still resolving to `None`, and candidate ordering. `TestPricingDerivedFromDisplayName` covers the fallback that reaches existing installs — derivation from the name, the promo pair and Anthropic cache rate carried through, an explicit block always winning, a malformed explicit block _not_ falling back, an unpriced name (Ollama, bare version numbers) staying unpriced, and a cross-check that the derived figures equal what `providers.py` generates for every bundled shape. `TestPromoPricing` covers the additive discount: promo rates exposed as a standalone `ModelPricing`, promo cache-hit accounting, `run_cost` still billing the standard rate, and every way an invalid promo (half-specified, malformed, zero/negative, above list) is dropped **whole** while the standard price survives.
- `backend/tests/test_aux_usage.py` — the registry: accumulation, category/model/thread isolation, deep-copy reads, the LRU cap, and thread-safety under concurrent writers. Plus **durability**: totals identical across a simulated restart (`reset_aux_usage_cache()` drops the cache and store handle, keeps the file), a post-restart write extending the hydrated totals instead of replaying them, a read miss never taking an LRU slot, an evicted thread re-hydrating rather than losing data, a second reader of the same file seeing the same totals, the `DEER_FLOW_AUX_USAGE_DB=0` kill switch restoring the old process-local behaviour, an unusable store degrading to the cache with exactly one warning, path resolution (default/disabled/explicit), the SQLite store's own aggregation, and the async wrappers.
- `backend/tests/test_aux_usage_wiring.py` — every sink actually records into the registry: memory (`_host_default_extraction_callback`), suggestions (`_record_suggestions_usage`), **prompt polish** (driven through the real `polish_input` route, asserting the bucket is keyed on the _provider-reported_ id rather than the configured override, that a draft polished before the thread exists records nothing, and that a broken counter still returns the rewrite the user has already paid for), and the **goal** check (through the real `evaluate_goal_completion`, including a stream-doubled reported id being collapsed before it can price at zero). Then all four through one simulated restart. The two new sinks' tests are the ones that go red if their `arecord_aux_usage_metadata` call is removed, while every other test in the suite stays green — which is the failure mode being pinned: silent under-counting, not an error. Plus the shared `usage_metadata_kwargs`: the nested `input_token_details.cache_read` survives, a non-mapping `usage` means "nothing to record" rather than a crash, and a missing details block reads as zero.
- `backend/tests/blocking_io/test_aux_usage.py` — the strict Blockbuster anchor: `arecord_aux_usage` / `aget_thread_aux_usage` must offload the store's SQLite IO, so pointing the suggestions route or the `token-usage` endpoint back at the synchronous registry API fails CI instead of quietly stalling the event loop on every answer.
- `backend/tests/test_thread_token_usage.py` — the endpoint computes model-aware `total_cost`, per-model cost, and priced/unpriced `aux` counters (a worked example: Opus lead + cheap subagent + memory-on-unpriced + suggestions-on-priced), and nulls everything when no pricing is configured. `test_every_chat_aux_sink_is_priced_at_its_own_model` is the whole "what has this chat cost me" picture in one thread — lead, a subagent on a different model, and all four auxiliary sinks — asserting each is billed at the rate of the model that actually served it, which is what makes the _"point `input_polish.model_name` at your cheapest model"_ advice visible as a saving rather than smeared across the lead's rate. `test_aux_sinks_survive_a_gateway_restart_at_the_endpoint` drives durability through the **real endpoint**; note that it has to set `DEER_FLOW_AUX_USAGE_DB` to a per-test file, because `conftest` points the store at `0` (durability off) to keep the rest of the suite off the disk — without that override the test passes for the wrong reason, an empty registry equalling an empty registry. `test_cost_tracks_model_switching_across_turns` pins the **"as the conversation goes on" property**: three turns on three different priced models (Opus → Sonnet → Haiku) drive the _real_ cross-run per-model store aggregation through the _real_ pricing helpers, asserting the cumulative cost is the sum of each turn billed at the model that actually ran it — no turn's tokens cross-attributed to another model's rate. `test_thread_token_usage_prices_provider_reported_model_ids` is the end-to-end regression for the `—` bug: it drives the **real endpoint** over the ids providers actually report (dated Anthropic snapshots plus an OpenRouter `:variant` slug) across a mid-conversation model switch and asserts a non-null cumulative cost — so a regression in the id resolution fails at the endpoint, not only in the pricing unit tests. Five further tests pin `promo_total_cost`: a mixed thread (one discounted model + one full-price) where the promo total bills the undiscounted model at its ordinary rate; null on both the no-promo and no-pricing-at-all paths; `test_promo_total_is_model_aware_across_lead_subagent_and_aux`, the Ultra-mode shape — full-price lead (dated Anthropic snapshot) + **discounted subagent** (OpenRouter `:variant` slug) + memory on the discounted model + suggestions on the full-price one, asserting the saving equals the subagent's alone rather than being smeared across the lead's tokens; and `test_unpriced_subagent_model_does_not_break_the_promo_total`, where a local Ollama subagent contributes 0 to both totals and is still named in `unpriced_models`.
- `backend/tests/test_token_usage_by_model.py`, `test_run_repository.py`, `test_persistence_scaffold.py` — updated for the enriched `by_model` shape (now carrying the input/output/cache-read split). `test_token_usage_by_model.py` also pins the store's cross-run merge when the lead model changes between turns, and memory/SQL-store parity (`test_memory_and_sql_stores_agree`).
- `backend/tests/test_thread_cost_robustness.py` — **the file to run and to extend whenever anything touching pricing, the run stores, or the token-usage endpoint changes.** It is organised as the three events above, and each section fails for a distinct reason: (1) an `interrupted` or `timeout` run keeps its spend in the total and is priced like any other turn, a `pending` run adds nothing, the SQL and memory stores agree on all of it, every `RunStatus` is deliberately counted or excluded, and the counted set covers everything the spend cap charges for; (2) a mid-thread model switch prices each turn at the model that ran it, and a model later dropped from `config.yaml` is named in `unpriced_models` while the rest of the total survives; (3) a replaced turn stays in `total_cost`, leaves `steps[]`, renumbers the survivors, and is reported as `superseded_cost` — with `sum(steps) + superseded_cost == total_cost` asserted directly, failed edit attempts and superseded regenerations both counted as replaced, an unedited thread reporting `null` rather than `0.0`, and both degradation paths (no run manager, and a visibility lookup that throws) charting every step instead of failing the request.
- `frontend/tests/unit/core/threads/token-usage.test.ts` — `threadTokenUsageToCostSummary` (null without currency, drops zero-token aux rows, carries `promoTotalCost` and nulls it when absent **or** equal to the standard total), the replaced-turn fields (the summary carries them beside the total, `charted + replaced == total`, an unedited thread reports null, and a replaced-turn promo equal to its standard rate collapses to null like every other pair), and `formatCost` (sub-cent precision, malformed-currency fallback).

### 8. Sortable / groupable model dropdown

The model picker can be **sorted by name or by price**, ascending or descending, and optionally **grouped by provider** (Anthropic / OpenRouter / Ollama). With a couple of dozen bundled models across premium cloud, cheap cloud, and local tiers (§2), the flat config-ordered list is hard to scan — this lets you line the models up by cost or name, or collapse them into provider sections, in one click.

- **Where the data comes from.** Price is a structured field on `/api/models` (§17): the server resolves it through `deerflow/pricing.py` and returns it with any discount already expiry-filtered, so the picker cannot advertise a promotion that has ended. `core/models/sorting.ts::resolveModelPrice` prefers that field and `modelNameSegments` renders it as the same coloured pair the old embedded text produced. Provider is still parsed from the `(Anthropic)`/`(OpenRouter)`/`(Ollama)` suffix by `parseModelProvider`. The display-name price parser (`parseModelPrice`) is retained as the fallback for a config written before prices moved into their own field, and for hand-added models that follow the old convention; an unpriced model sorts last and an unknown suffix groups under "Other", so the parse still degrades gracefully rather than throwing.
- **The price is coloured in the list.** `modelNameSegments` composes the name and the entry's `price:` field (§17) into text and price runs so `ModelDisplayName` can paint the price green (`text-emerald-500`) — the money in a wall of model ids, matching the header's cost figure. A discounted entry gets both halves coloured: the **promo** green (what you pay now) and the **list** price red (`text-red-500`, what it reverts to), the same green/red pairing the cost overview uses in §7. `splitModelNamePriceSegments` remains underneath as the **legacy** path, splitting the pair out of a `display_name` for configs written before §17 (and stripping an embedded copy when a model has both, so the price is never rendered twice). It is purely presentational and total: a model with no resolvable price renders verbatim as one text segment, and the segments always rejoin to the original string, so no model can lose characters to the split. Used by all three pickers (lead, subagent, sidecar) in both the trigger label and the list row.
- **The collapsed trigger keeps the price, not the provider.** The composer's model button is capped at `max-w-40` / `sm:max-w-56`, and the price sits in the _middle_ of a bundled name, so the promo half — the number you most want — was the first thing lost. Two changes fix it, and both are needed. (1) `compactModelDisplayName` drops trailing non-price groups (`(OpenRouter)`, `(Anthropic)`, and each lab's own home suffix) while keeping the `(p)` privacy marker, which is worth more at a glance than the provider and was previously truncated away first; the full name stays on hover via `title` and in the open list. (2) `ModelDisplayName variant="compact"` lays the segments out so only the **leading model name** may ellipsize — the price pair and `(p)` are `shrink-0`. **The host `ModelSelectorName` must carry `w-full`**, which is the actual pre-existing bug: it sits in a `flex-col items-start` container where its own `flex-1` sizes the _cross_ axis (height), so it defaulted to `fit-content`, rendered **past** the capped button, and its `truncate` never fired at all. Measured in Chromium: a bundled promo name is 315px inside a 160px button; with `w-full` it is bounded to 142px and both prices stay visible at `max-w-40` and `sm:max-w-56` alike. If a trigger ever shows a clipped price again, check that `w-full` is still on all three `ModelSelectorName` triggers before touching the segment logic.
- **A row is three columns, not one string: provider, name, price at the edge.** The row used to render one `display_name` — `Claude Sonnet 5 (Anthropic) ($3/15)` — so the one number worth comparing across two dozen models landed wherever each name happened to end, and no two rows lined up. `modelRowParts` splits what `modelNameSegments` joins: the provider leads (as the **literal** suffix, so `(xAI)` reads "xAI" rather than being collapsed into the four-way sort bucket's "Other"), the name follows, and the price is pinned with `ml-auto`. Only the **name** may ellipsize — provider and price are `shrink-0`, the same rule the compact trigger follows, because a truncated price is worse than a truncated name. The splitter is total in the same way the segment splitter is: `name` is the display name minus exactly the provider group and exactly the price group that were _recognized_, so an unrecognized format is rendered verbatim rather than half-swallowed into `GLM-5.2 ( → )`. Grouped mode drops the per-row provider, which the section heading already carries. The trigger button keeps `modelNameSegments` — one flowing string is the right answer inside 160px.
- **The second line carries what a local model costs you in GPU.** Beside the model id: the weights on disk and the context window the entry was sized for (`qwen3:8b · 5.2 GiB · 32K ctx`), from `size_bytes` (§1) and `context_window` on `/api/models`. Those two are one question — a 20 GiB model and a 32K window do not both fit on a 24 GiB card — and a hosted model, which has neither, shows the id alone rather than empty slots. Sizes are **GiB, not GB**: the number only matters next to `ollama.vram_gb`, which is read as GiB, and quoting the weights base-10 would put the two figures ~7% apart in the one comparison the number exists for.
- **Every picker renders rows through `ModelPickerRow`.** Four sites drew that markup by hand (the composer's two pickers, the sidecar, and `ModelSelect`), which is the same silent drift as the flat-list bug below one level down: a hand-rolled row is not an error, it just lines up with nothing and drops the local model's size on that one screen. `model-picker-sites.test.ts` fails any component that drives `ModelPickerList` without it.
- **What the controls do.** Sort key `Default` (config order, the out-of-the-box default so nothing changes until you opt in) / `Name` / `Price`; a direction toggle (disabled for `Default`); and a **Group by provider** switch. Price sorts on the current **output** price (the dominant cost driver); unpriced models always sink to the bottom in both directions. The subagent picker additionally keeps tool-incapable models last (§3's `(no tool support)` rule) via the sorter's `demoteLast` option, and its "Follow lead" entry stays pinned at the top. While you type in the search box, `cmdk` orders by match relevance (the sort governs the browse order).
- **Where it lives.** The preference (`{ sortKey, sortDir, groupByProvider }`) is persisted **per browser** in `deerflow.local-settings` (`core/settings/local.ts`, `modelPicker`) — shared across threads _and across screens_, unlike the per-thread model selection. Shared UI in `components/workspace/model-picker-controls.tsx` (`ModelPickerControls` + `ModelPickerList` + `ModelDisplayName`). i18n keys live in `core/i18n/locales/{en-US,zh-CN}.ts`.
- **It is the picker _everywhere_ a model is chosen, which it was not at first.** The composer's picker got all of the above; every other screen that selects a model kept a bare Radix `<Select>` listing `config.yaml` order with the price as undifferentiated grey text — democracy mode's panelist and organizer rows, the follow-up **suggestions** model, the **subagent** default in Settings, the **agent generator**, and a custom agent's own model in its settings dialog. That is the difference between picking a model and hunting for one, and **the inconsistency was itself the bug**: the same roster behaved differently depending on which screen you opened it from, and a sort chosen in the chat did nothing in Settings. `components/workspace/model-select.tsx` (`ModelSelect`) is that picker extracted — same `ModelPickerControls`, same `ModelPickerList`, same `ModelDisplayName`, same `modelPicker` preference — and all five sites now use it. **Anything that selects a model uses `ModelSelect`; mapping `models` into `SelectItem`s is how the two behaviours drift apart again.**
  - It is built on `ModelSelector` (a Radix Dialog + a cmdk `Command`), the same primitive as the composer's picker — which is what makes them visually identical, and what lets it nest inside the settings dialog and the agent dialog, both of which already stack dialogs. A `Popover` would have needed a new `@radix-ui` dependency against the route asset budgets `pnpm perf:check` enforces.
  - `options` carries the pinned pseudo-rows every picker has — "Follow lead", "Use the default model", "Inherit". They stay **above** the models under any sort or grouping, because each is the _absence_ of a choice; sorting one in among the models by name or price would be meaningless.
  - Democracy's panelist list previously pre-sorted through `sortModelsByToolSupport`. A pre-sorted array is silently discarded by a picker that re-sorts what it is handed, so that ordering is now `demoteLast={lacksToolSupport}` — the same option the composer's subagent picker uses. `sortModelsByToolSupport` had no remaining caller and was deleted along with its tests.
  - The literal `(no tool support)` annotation was hardcoded in two places in `input-box.tsx`; it is now `t.inputBox.noToolSupport`, so all three tool-aware pickers annotate identically and the string is translated.
- **A picker is found in a test by `data-slot="model-select"`, never by an ARIA role.** This one was learned the expensive way. The e2e specs located these pickers with `getByRole("combobox")` — the role of whatever primitive happened to be underneath, which was Radix `Select`. Replacing that primitive with the dialog + cmdk picker deleted the role, and `suggestions-settings.spec.ts` died on a 30-second timeout against a locator matching nothing. **Nothing in the product was broken**: the spec was coupled to an implementation detail of a component it did not own, and it went red only in CI, after review. `ModelSelect` therefore publishes its own contract — a `data-slot` that is present regardless of what the picker is built from — and every spec targets that. Democracy's _grading_ dropdown is still a real `<Select>` and legitimately still uses the `combobox` role; the rule is about model pickers.
  - `frontend/tests/unit/components/workspace/model-picker-sites.test.ts` is the guard, and it is deliberately a **unit** test: it fails in milliseconds where the e2e job takes six minutes to report the same thing. It pins both directions — the `data-slot` contract cannot be dropped from the component, no e2e spec may drive a model picker by the `combobox` role, each of the five converted sites still imports `ModelSelect`, and no component anywhere under `src/components` may map `models` into `SelectItem`s. Verified by breaking each: removing the `data-slot` fails one test, reverting the suggestions page to a flat `<Select>` fails two.

Pinned by `frontend/tests/unit/core/models/sorting.test.ts` (price/provider parsing incl. the promo pair and bare-version-number guard, name/price/default sorting, unpriced-last, `demoteLast`, provider grouping, `splitModelNamePriceSegments` — single vs. promo pair, the exact-reassembly property, no-price and empty names, and no shared regex state between calls — and `compactModelDisplayName` — provider suffix dropped, `(p)` kept, the price group never stripped, first-party home suffixes handled without a hardcoded list, a name that would compact to nothing returned whole, and the promo pair surviving in all three legacy-format names it is fed — those strings are pre-§17 fixtures for the display-name path, not the current bundle, where only Gemini 3.8 Flash is discounted and no name carries a price at all). The _layout_ half (does the price actually stay on screen?) is CSS, so no unit test covers it — it was verified by measuring the real cascade in Chromium, and the `w-full` note above is the regression guard.

**Verify it works.** The parsing/sorting/grouping is pure logic, so the unit test is the fast gate:

```bash
cd frontend && pnpm test sorting              # sorting.test.ts: parse price/provider, sort, group, demoteLast, price-segment split, compact trigger name
cd frontend && pnpm test model-select         # model-select.dom.test.tsx: the shared picker renders the controls, honours the shared preference, pins pseudo-options, colours the price
cd frontend && pnpm test model-picker-sites   # the structural guard: the data-slot contract, no combobox-role locators, every site on ModelSelect and ModelPickerRow, no flat lists
cd frontend && pnpm test:e2e suggestions-settings democracy-panel   # the two specs that actually click a converted picker
```

Then check the wiring end-to-end in the browser (`make dev` → open a chat): the model dropdown shows a **Sort** toggle (`Default` / `Name` / `Price`), a direction button (disabled on `Default`), and a **Group by provider** switch. `Price` orders by the current (promo-aware) output price with local/unpriced models last; `Group by provider` splits the list into Anthropic / OpenRouter / Ollama sections. Each row's price is green, and a discounted model (Gemini 3.8 Flash, at home or on OpenRouter) shows its list price red beside the green promo. **Select it and close the dropdown**: the collapsed button must still show both prices (the provider suffix is dropped to make room; hover for the full name). Check it at a narrow window width too — that is where it used to clip. Read a row left to right: the provider, then the name, then the price **against the right edge** — scan down and the prices form a column. With a local model installed, its row's second line reads `<id> · <weights> · <window> ctx`; a cloud model's shows the id alone. Turn **Group by provider** on and the per-row provider disappears (the heading says it). The choice persists across reloads and threads (`deerflow.local-settings → modelPicker`). Confirm the same controls appear in the **Ultra-mode subagent** picker (no-tool models still sink to the bottom, "Follow lead" stays pinned) and the **sidecar** picker.

**Then leave the chat**, because that is the half that used to be missing. With a sort still selected, open each of these and confirm the _same_ dropdown — search box, Sort toggle, Group-by-provider switch, coloured prices, and the sort you just picked already applied: **Democracy** setup (both the organizer row and each panelist row; a no-tool model must sink to the bottom of a panelist list), **Settings → Suggestions** ("Follow the workflow's model" pinned at the top), **Settings → Subagents** → edit a subagent ("Inherit" pinned, no-tool models demoted and annotated), **Agents → Generate from history**, and a custom agent's **settings dialog** (both pin "Use the default model"). A bare grey list on any of them means that site was added without `ModelSelect`. Full frontend gate: `pnpm check && pnpm test`.

**Upstream now ships a rival picker.** Its 2026-09-22 `model-picker-content.tsx` (favorites, no search) replaced this pair upstream and deleted `ai-elements/model-selector.tsx`; the fork keeps its own picker and keeps that component alive. Repointing `composer-run-controls.tsx` (the composer's pickers, also mounted on plugin pages) or `sidecar-panel.tsx` at upstream's compiles, type-checks and renders — it just silently trades search, sorting, grouping and prices for favorites. `model-selector-overflow.test.ts` fails both directions (the fork's three pieces missing, or upstream's components wired in). Upstream's e2e spec `model-favorites.spec.ts` is **deleted on each sync that brings it back**: it locates the trigger by the bare model name, which this fork's trigger prefixes with "Main agent"/"Subagent", so all four tests fail before any favorites assertion. Delete it again, or integrate favorites into `ModelPickerList`/`ModelPickerRow` — the store arrived intact in `core/models/{favorites-store,favorites,use-model-favorites}.ts` — and rewrite the spec against this fork's DOM. The 2026-11-10 sync's `model-catalog.spec.ts` is the same shape: its catalog-import half (Settings → Models) runs as written, while its second half (the searchable "Choose a model" dialog, the *Recently used* group, provider-group keyboard order) drives upstream's picker and is cut with a `Fork:` note; upstream's `core/models/{catalog,recent}.ts` arrived unwired for the same reason.

### 9. Live chat slots (a chat you leave keeps answering)

Upstream shows one live chat at a time: the sidebar lists your conversations, and clicking one navigates the single content pane — switching away tears the previous chat down (its stream, scroll position, and artifact panel are gone until you come back and reload). This fork lifts the live chat **above** the route so the chat you are looking at, plus any chat still answering after you left it, stay mounted.

**This replaced a user-managed tab strip** (drag conversations onto a strip to pin them; persisted server-side per user). The strip was removed once [sidebar folders](#32-folders-in-the-sidebar-chat-tree) shipped: filing a conversation is the durable way to keep it to hand, and a pinned strip was a second, competing place to do the same thing — with its own drop-target rules, its own persistence, and its own reconciliation bugs. What is left is the half that was never a preference: a chat cannot be unmounted while it is still answering, because unmounting it is what made leaving a chat feel like cancelling it.

- **What "keep-alive" means here.** The live chat was lifted out of the route into a persistent, workspace-level viewport (`keep-alive-chat-viewport.tsx`) mounted **above** the Next route, so navigating between chats never unmounts them. It renders one chat instance for the current chat plus one per background chat, and only the active one is shown — `display:none` on the rest keeps React state, DOM scroll position, and the SDK stream alive. Background chats survive navigating to other workspace pages too (the whole viewport is just hidden). The new→real rewrite uses `history.replaceState`, not the Next router, so nothing remounts.
- **A search hit opens only in the routed chat.** Every slot reads the same URL, so `SearchableMessageList` (`search-message-window.tsx`) opens upstream's `?message=` context window only when the route's last path segment is its own thread; every other slot keeps its `<MessageList>` mounted and fetches nothing (`search-message-window.dom.test.tsx`).
- **A background slot is scoped to one run, and nothing is persisted.** Leaving a chat that is streaming retains its slot (reusing the slot key, so the instance is not torn down); the provider releases it once that slot leaves `busyKeys`. The release runs in an effect, i.e. after the stream's own `onFinish`, so it can never pre-empt the "conversation finished" notification. There is no stored set to reconcile, no `localStorage` cache, and no `/api/settings/chat-tabs` — an install written before the removal keeps an inert `chat_tabs` key in its `ui_state.json`, which is simply never read.
- **Two deliberate limits.** A brand-new chat whose thread the backend has not created yet is **not** retained (a background slot is addressed by thread id, which it does not have), and the background set is capped at `MAX_BACKGROUND_CHAT_SLOTS` (8) — each one holds a live instance, so the ceiling is a resource guard. In both cases the run still survives server-side (`onDisconnect: "continue"`) and is rejoined on the next visit.
- **The single chat is a reusable, controlled component.** `[thread_id]/page.tsx`'s body became `chat-instance.tsx` — **fully controlled** (the owner owns `threadId`/`isNewThread`; the instance reports its new→real promotion up) and wrapping its own provider stack with a per-instance `storageScope` so several artifacts panels never collide on one pathname. In app builds the route page is a thin **registrar** that reports the route and renders nothing; in **static-demo** builds the feature is off and the page renders the classic inline chat (the demo pre-renders these pages and enforces route asset budgets). Custom-agent chats keep the classic single-chat rendering.
- **Metadata revalidates on foreground, because nothing remounts to do it.** The classic single pane refetched a thread's metadata (`useThreadMetadata` — title, goal) every time you navigated back to it, because the page remounted. Keeping the instance mounted removed that free refresh: a kept-alive thread's title/goal would freeze at first-load and only a full reload picked up a change made elsewhere (a rename in another browser, another client). `chat-instance.tsx` restores it explicitly — a background refetch fired when a slot returns to the foreground (`isActive` transitions false→true, skipping the first mount, which the query already fetches). It is a background revalidation, so the cached value stays on screen while it runs (the header's `canonicalTitle` never blanks). This is also what makes the upstream title-sync race spec pass — see the post-sync checklist's e2e-collision note.

**Where it's wired.**

| Piece                                                     | Location                                                                                                                          |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Pure slot model (retain/release/promote)                  | `frontend/src/core/threads/live-chat-slots.ts`                                                                                    |
| Slot state + route/busy coordination                      | `frontend/src/core/threads/live-chat-slots-context.tsx` (`LiveChatSlotsProvider` / `useLiveChatSlots`)                             |
| Persistent viewport                                       | `frontend/src/components/workspace/chats/keep-alive-chat-viewport.tsx`                                                            |
| Extracted controlled chat + its providers                 | `frontend/src/components/workspace/chats/chat-instance.tsx`, `chat-providers.tsx`                                                 |
| Route registrar / classic fallback                        | `frontend/src/app/workspace/chats/[thread_id]/page.tsx`                                                                            |
| Shell mount                                               | `frontend/src/app/workspace/workspace-content.tsx`                                                                                |
| Sidebar drag payload (shared with folders)                | `frontend/src/core/threads/dnd.ts` (`CHAT_DND_THREAD_MIME`)                                                                        |

Pinned by `frontend/tests/unit/core/threads/live-chat-slots.test.ts` (the pure model: one slot per thread, the ceiling declining rather than evicting, and the stable key surviving a new→real promotion) and `frontend/tests/unit/core/threads/live-chat-slots-busy.dom.test.tsx` (the provider: a busy chat retained on the way out, an idle one not, a not-yet-created one not, a full set declining, returning to a background chat adopting its instance rather than mounting a second, and the slot released once its run lands).

**Verify it works.**

```bash
cd frontend && pnpm test live-chat-slots     # pure model + the provider's route/busy coordination
cd frontend && pnpm test:e2e concurrent-chats  # the whole user story, end to end
```

Then end-to-end (`make dev`): ask one chat for something slow, switch to another chat while it is still answering, confirm both instances are in the DOM (`[data-slot-key]` × 2) and the second chat answers normally; when the first answer lands you get its notification and the background instance is dropped again. Full frontend gate: `pnpm format && pnpm check && pnpm test`.

### 10. Currency spend caps (`spend_budget`)

§7 made cost **visible**. This makes it **bounded**: a cap in real money over a
day, week, or month, in whatever single currency your `models[*].pricing` blocks
use.

Upstream's `token_budget` does not fill this hole. It is per-run and counted in
tokens, and in a fork whose premise is mixing Opus, Haiku and free local Ollama
in one session a token is not a unit of cost — 200k tokens is $5 or $0 depending
on which model burned them. So `spend_budget` mirrors `token_budget`'s shape
(`enabled`, limits, `warn_threshold`, `hard_stop_threshold`) and changes the
unit:

```yaml
spend_budget:
  enabled: true
  daily_limit: 5.00 # in the pricing currency
  weekly_limit: 25.00
  monthly_limit: 80.00
  window: rolling # or `calendar` (since local midnight / Monday / the 1st)
  tz_offset_minutes: 0 # local offset for `calendar` boundaries
  warn_threshold: 0.8
  hard_stop_threshold: 1.0
```

- **Two enforcement points, one number.** At **run admission** the Gateway sums
  the window and refuses a new run with **HTTP 402** when a cap is already spent
  (`Spend budget exhausted: the daily cap of 5 USD is already at 5.12 USD…`).
  **During a run**, `SpendBudgetMiddleware` — modelled directly on
  `TokenBudgetMiddleware` — injects an in-context warning at `warn_threshold` and
  at `hard_stop_threshold` strips tool calls so the agent produces a final answer
  from what it has. It never raises; a budget stop is an orderly wrap-up. The
  admission check also hands the run its window **baseline**, and the middleware
  adds the live run's own spend on top, so one long run cannot blow through a cap
  it started just under. That holds for one run. Runs admitted together — the
  agents of a script workflow, up to 16 at once — each carry the same baseline
  and count only their own spend, so together they can end above the cap by up
  to one agent's remaining allowance each (§44, *Still applied*). Known from
  reading the code on 2026-11-11, not reproduced, and not fixed.
- **Admission reads the run's own config snapshot.** `start_run` passes
  `run_ctx.app_config` to `resolve_run_spend_budget`, so the cap checked is the one
  the run executes under and nothing loads config on the event loop; a caller
  without a snapshot loads it in a worker. The admission's broad `except` turns any
  failure into "not enforcing", which once hid a strict-gate trip, so
  `tests/blocking_io/test_run_start_config_reads.py` also asserts that warning
  never fires.
- **Billed per model, so the fork's own lever shows up.** In-run spend is read
  from the `RunJournal`'s live per-model accumulator (a new
  `current_token_usage_by_model()`), which already folds subagent usage in by
  model. A premium lead with Haiku or local subagents is therefore billed
  Opus-for-Opus and Haiku-for-Haiku, exactly like the header. Without that, a
  cheap subagent would be billed at the lead's rate and a cap would fire early on
  precisely the configuration this fork recommends.
- **Unpriced models cost 0, so a local run is never blocked.** This is a hard
  requirement, not a side effect of a sparse pricing map: the whole point of
  local models is that they are free, and a spend cap that stops a fully local
  session would break the fork's central promise.
- **What counts.** Persisted run costs **plus** the durable memory/suggestions
  counters from §7 — those are real money and would otherwise be invisible to a
  budget. Both are priced through the one shared pricing module.
- **It self-disables rather than guessing.** With **no model priced**, a currency
  budget has nothing to measure, so the feature turns itself off with a reason
  instead of enforcing a cap against a permanent `0` (which would never fire) or
  against nothing (which would block everything). Same for
  `database.backend: memory`, which keeps no spend history to measure a window
  against. `make doctor`'s **`spend budget`** check names whichever applies, and
  the agent build logs a warning. `enabled: true` with no limit set is a config
  error and fails loudly at load — turning the feature on and configuring nothing
  to enforce is a mistake, not a preference.
- **Where it shows.** The header cost dropdown gains a **Budget left** line for
  the window with the least headroom (green → amber past the warn threshold →
  red once spent), plus an explicit note when the cap is reached. Only the
  tightest window is shown; three rows of headroom is noise.

**Where it's wired.**

| Piece                  | Location                                                                                                                                                                                                                                           |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Config                 | `deerflow/config/spend_budget_config.py` (`SpendBudgetConfig`, `SpendLimit`), `spend_budget:` block in `config.example.yaml`, `AppConfig.spend_budget`                                                                                             |
| Window math            | `deerflow/runtime/spend_window.py` (`resolve_window_start`, rolling vs. calendar)                                                                                                                                                                  |
| Accounting + admission | `backend/app/gateway/spend_budget.py` (`resolve_spend_budget_status`, `SpendBudgetStatus`, `exhausted_message`); the 402 and the baseline injection live in `app/gateway/services.py::start_run`                                                   |
| In-run enforcement     | `deerflow/agents/middlewares/spend_budget_middleware.py`, appended in `agents/lead_agent/agent.py` after `TokenBudgetMiddleware`                                                                                                                   |
| Live per-model usage   | `deerflow/runtime/journal.py::RunJournal.current_token_usage_by_model()`                                                                                                                                                                           |
| Pricing                | `deerflow/pricing.py` — **moved out of `app/gateway/pricing.py`** so the in-graph middleware can price without importing `app.*` (the harness boundary). `app/gateway/pricing.py` is now a re-export shim, so every existing importer is unchanged |
| Header line            | `GET /api/threads/{id}/token-usage` → `spend_budget`; `core/threads/token-usage.ts::threadTokenUsageToSpendBudget`; `components/workspace/token-usage-indicator.tsx`                                                                               |
| Diagnostic             | `scripts/doctor.py::check_spend_budget`                                                                                                                                                                                                            |

**Verify it works.**

```bash
cd backend && uv run pytest tests/test_spend_budget_config.py tests/test_spend_budget.py tests/test_spend_budget_middleware.py
cd backend && uv run pytest tests/blocking_io/test_aux_usage.py   # the window read stays off the event loop
cd backend && uv run pytest tests/test_doctor.py -k TestCheckSpendBudget
cd frontend && pnpm test token-usage                               # the header's budget line
make doctor                                                        # 'spend budget' names why a cap is not enforced
```

Then in the browser (`make dev`): set `spend_budget.enabled: true` with a
deliberately tiny `daily_limit` (say `0.01`), run a turn on a **priced** model,
and the header dropdown's **Budget left** goes red; the next message is refused
with the 402 message. Set the limit back, switch the thread to a **local Ollama**
model, and confirm the same tiny cap never blocks it — that is the rule the whole
feature is built around.

### 11. Spend history and attribution (`/workspace/spend`)

The header answers "what is this conversation costing". This answers the question
a person actually asks at the end of a month. A new workspace page beside
`/workspace/scheduled-tasks` reports one window three ways:

- **By feature** — conversation vs. memory vs. suggestions, so the two
  off-by-default background features from §7 are finally accountable in a
  cross-thread view rather than only per thread.
- **By model** — most expensive first, with unpriced models sorted **last** and
  labelled, never as if they were the cheapest.
- **By conversation** — with thread titles, so an expensive chat is identifiable.

Windows are 7 / 30 / 90 days. The three groupings are derived from the same
priced rows, so their totals agree — pinned by a test that asserts exactly that.

- **No second cost calculation.** The endpoint reuses `pricing.py` end to end
  (`run_cost` for runs, `token_cost` for the auxiliary sinks), so a model can
  never be billed differently here than in the chat header. That includes the
  **shared** `run_cost`, not the console's `_run_cost`: since the 2026-10-05 sync
  upstream's stats/runs/usage pages treat a run with a missing-usage call as
  unpriced, and routing this page through that guard would drop a run's known
  spend from its thread and "conversation" rows while `by_model` still counted it
  (`TestConsoleSpend::test_a_call_with_missing_usage_keeps_the_runs_known_spend`).
- **Unpriced models are named.** When nothing is priced the page says so and why;
  when only some models are, it names the ones missing a price and warns that the
  real cost is higher — the same rule the header follows, for the same reason (a
  quietly low total is indistinguishable from a broken feature).
- **Token counts work before pricing does**, so the page is useful on a config
  with no `pricing:` blocks at all.

**Where it's wired.**

| Piece                | Location                                                                                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Endpoint             | `GET /api/console/spend?days=N` in `backend/app/gateway/routers/console.py` (`ConsoleSpendResponse`)                                                                           |
| Auxiliary range read | `deerflow/runtime/aux_usage_store.py::AuxUsageStore.aggregate(since, until, thread_ids)` — the time-sliceable read the append-only `recorded_at` row shape was added for in §7 |
| Frontend client      | `frontend/src/core/spend/{api,hooks,types}.ts`                                                                                                                                 |
| Page + nav           | `frontend/src/app/workspace/spend/page.tsx`, entry in `components/workspace/workspace-nav-chat-list.tsx`, i18n `spend.*`                                                       |

**Verify it works.**

```bash
cd backend && uv run pytest tests/test_console_router.py -k ConsoleSpend
cd frontend && pnpm check && pnpm test
```

Then in the browser (`make dev`): open **Spend** in the sidebar. With pricing
configured the three tables agree with the summary total; switch the window and
the figures move. On a config with no prices the tables still show tokens and the
page explains why there is no cost.

### 12. Effective deployment exposure check

Passwordless auth, multi-user mode off, and a non-loopback `BIND_HOST` are
simultaneously this fork's happy path and its worst-case security posture. Each
setting is individually documented and individually defensible. The
_combination_ is what decides who can reach the instance and as whom — and until
now nothing computed it, so the operator had to hold three settings in three
different files in their head at once.

`scripts/exposure.py` computes it. `make doctor` reports it, and the same
assessment prints at the end of `make up` and `make dev`, where it is actually
read.

**It changes no default.** This is diagnosis only — the defaults are the fork's
deliberate choice, and the check never returns a `fail`, so a home lab that is
exposed on purpose does not make `make doctor` exit non-zero.

**Two entry surfaces, and they do not share a bind address.** This is the part
that is easy to get wrong by reading `.env` alone:

| Entry                             | Bind address              | Set by                                                                                                    |
| --------------------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------- |
| `make up` (Docker)                | `${BIND_HOST:-127.0.0.1}` | `.env` → the published compose port; **loopback by default**                                              |
| `make dev` / `make start` (local) | every interface           | `docker/nginx/nginx.local.conf`'s `listen 2026;` has **no address**, so `BIND_HOST` does not apply at all |

So the local dev stack is on the LAN even when `.env` says `BIND_HOST=127.0.0.1`.
That is not a regression — it is what the local nginx config has always done —
but it was invisible. `make doctor` now prints one row per entry.

**Tiers.**

| Tier              | When                                                                      | Reported as                                                                                               |
| ----------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `local-only`      | the bind is loopback                                                      | ✓ ok, one line, no nagging — every other setting is irrelevant if nobody outside this machine can connect |
| `trusted-network` | reachable, but either auth is on, or the reach is a tailnet / private LAN | ⚠ warn                                                                                                    |
| `open-network`    | no login wall **and** a wildcard / public / unclassifiable bind           | ⚠ warn, naming every contributing setting                                                                 |

A Tailscale bind is deliberately not the same as `0.0.0.0`: 100.64.0.0/10 and
`fd7a:115c:a1e0::/48` are classified as `tailscale`, not `private`, because a
tailnet is a device-authenticated overlay. (Python's own `is_private` reports
CGNAT as private, so the ordering in `classify_bind_host` is load-bearing.)
`should_cobind_loopback` in `scripts/docker_launch_lib.sh` (used by `deploy.sh`
and `docker.sh`) already treats the two differently; this matches it.

**Contributing settings are only named when they can matter.** Multi-user mode
off on a loopback-only box is the documented personal-server default, not a
finding — it is reported as contributing only once the instance is reachable
_and_ passwordless. Same for `allow_host_bash`, which becomes "anyone on this
network gets host code execution" only under those same two conditions. A
`DEER_FLOW_AUTH_DISABLED=1` that is neutralized by `DEER_FLOW_ENV=production`
is credited as such rather than counted against the deployment.

| Piece            | Where                                                                               |
| ---------------- | ----------------------------------------------------------------------------------- |
| Assessment       | `scripts/exposure.py` (`classify_bind_host`, `resolve_facts`, `assess`)             |
| Doctor check     | `scripts/doctor.py::check_deployment_exposure` (one row per entry surface)          |
| Launch summaries | `scripts/deploy.sh` (after the bind line), `scripts/serve.sh` (after the logs line) |
| Tests            | `backend/tests/test_exposure.py`                                                    |

**Verify it works.**

```bash
cd backend && uv run pytest tests/test_exposure.py
python3 scripts/exposure.py --surface docker      # or --surface local, --format json
```

### 13. Whole-instance backup and restore (`make backup` / `make restore`)

There is per-feature memory import/export, but nothing snapshotted `.deer-flow`
**as a unit**: memory, threads, folders, runtime settings, uploads, the
databases. A personal AI accumulates months of that on one machine with no
redundancy, which is exactly the deployment shape this fork targets.

```bash
make backup                              # → backups/deerflow-backup-YYYYmmdd-HHMMSS.tar.gz
make backup INCLUDE_SECRETS=1            # also .env + integration tokens (see below)
make restore ARCHIVE=backups/….tar.gz    # refuses while a stack is running
python3 scripts/backup.py inspect <file> # read the manifest without extracting
```

**What is in it.** `config.yaml`, `extensions_config.json`, the DeerFlow home
tree (`backend/.deer-flow` and a repo-root `.deer-flow`), and `skills/custom`.
Public skills are deliberately out — they are committed, so a restore onto a
clean checkout already has them. Rebuildable caches are out too (`skills_view`,
`.retrieval`, `__pycache__`, browser frames, staged `.upload-*.part` files).

**The secrets decision, stated rather than defaulted.** Credentials are
**excluded** unless you ask for them. Integration credentials under
`users/{user_id}/integrations/` are `0700`/`0600` for a reason and `.env` holds
every API key; copying them into a world-readable tarball in `~/Downloads` turns
a durability feature into a credential-exfiltration feature nobody asked for.
`--include-secrets` (`INCLUDE_SECRETS=1`) opts in, and then:

- the archive is created `0600` **from the first byte** — opened with an explicit
  mode rather than chmod'ed afterwards, because an archive that is briefly
  world-readable while it is written is world-readable;
- the manifest records `includes_secrets`, so a restore can say what it is about
  to write;
- restoring a secret-_free_ archive leaves the target's existing credentials in
  place rather than deleting what the backup does not carry.

**Databases are handled explicitly, not hoped for.** With
`database.backend: sqlite` every SQLite file in the home tree (recognized by its
header, not its extension) is archived as a snapshot taken through SQLite's
online backup API over a read-only connection, so `make backup` is safe with the
stack running: a write landing mid-backup can no longer pair a main file from one
moment with a `-wal` from another — a file-by-file copy lost all 50 committed
rows in the regression test. The `-wal`/`-shm`/`-journal` sidecars stay out (the
snapshot holds every committed page), and restore deletes stale ones beside a
restored snapshot, which SQLite would otherwise replay onto it. A file with the
header that SQLite cannot read is carried as-is and named in the manifest
(`sqlite_copied_raw`) rather than dropped. With `postgres`, `pg_dump --no-owner --no-privileges` runs into the archive, and
a failed dump **aborts the backup** — a snapshot with no database in it is worse
than an error, because you only find out at restore time. Restore writes the
dump beside the config and tells you to load it; it never touches a live
database on your behalf.

**Restore refuses to run underneath a live stack.** Writing over SQLite that a
Gateway holds open, and over thread directories an active run is using, is how a
recovery becomes a second outage. `restore` probes the Gateway (8001) and nginx
(2026) ports and stops with the list of what is up and the `make stop` fix;
`--force` / `FORCE=1` is the deliberate override.

**Permissions survive; ownership is documented, not faked.** Extraction uses
`tarfile`'s `filter="tar"`, which keeps the recorded mode bits (so `0700`
credential directories come back `0700`) while still rejecting absolute paths
and traversal. The `data` filter would have stripped exactly the modes this
feature exists to preserve. Ownership can only be restored as root, so it is not
attempted — which also makes this the recovery path for the root-owned-files
problem in the Arch / DooD section: restore as your own user and the tree comes
back owned by you.

**Archive safety is enforced on the way in.** Every member must live under
`deerflow-backup/`, with no absolute path and no `..` component, and the archive
must carry a readable DeerFlow manifest — an arbitrary tarball is refused rather
than extracted over your instance.

| Piece   | Where                                                                                                |
| ------- | ---------------------------------------------------------------------------------------------------- |
| Script  | `scripts/backup.py` (`create_backup`, `restore_backup`, `inspect_backup`, `detect_running_services`) |
| Targets | `make backup` / `make restore` in the root `Makefile`                                                |
| Tests   | `backend/tests/test_backup.py`                                                                       |

### 14. Model fallback chains

§3 above notes that models flagged `supports_tools: false` stay selectable and
"tool-using subagents will simply fail at runtime". That is one instance of a
general problem: running local models means absorbing local-model failure modes
— daemon down, OOM, context overflow, no tool support — and the user was
absorbing them by hand, one lost turn at a time. This is the reliability cost of
the fork's central bet, and paying it is what makes a cost-aware routing policy
safe to turn on.

```yaml
models:
  - name: qwen3:8b
    fallback: [claude-haiku-5] # per-model, wins over the global chain

model_fallback: # default for models that declare none
  enabled: false # off by default
  chain: [claude-haiku-5]
```

**A failure falls back; a decision does not.** That distinction is the whole
design. A provider that is down, overloaded, or handed too many tokens has
failed, and trying the next model beats losing the turn. A user interrupt, a
spend cap (§10), and a guardrail refusal are things the system _meant_ to do —
retrying those on another model would defeat them **and spend money doing it**.
A 401/403 is a third case: a bad key is a config error you need to see, not
something to paper over until the bill arrives.

| Falls back                                   | Does not                                               |
| -------------------------------------------- | ------------------------------------------------------ |
| connection failure / timeout to the provider | user interrupt (`CancelledError`, LangGraph interrupt) |
| context-length rejection                     | spend or token cap                                     |
| unsupported tool calls                       | guardrail / moderation refusal                         |
| provider 5xx                                 | 401 / 403, and any plain 4xx that is not context/tools |

Anything unrecognized also does **not** fall back: defaulting to "retry on
another model" would double the cost of every bug and bury the original error
behind a second, unrelated one.

**Cycles are not detected, they are inexpressible.** A chain member is built
_without_ its own chain, so `a → b → a` is not a shape the config can produce;
`MAX_CHAIN` (3) bounds the rest. A member that cannot be constructed — missing
key, bad class path — is dropped with a warning rather than taking down the
model the user actually selected: degrading to "no fallback" always beats
degrading to "no model".

**Cost stays correct for free, and that is load-bearing.** The wrapper returns
the serving model's result untouched, so the `response_metadata.model_name` that
`RunJournal` keys `token_usage_by_model` on already names whichever model ran.
Rewriting it to the primary's name would bill a cloud fallback at a local
model's rate of zero — silently wrong in the direction of the spend cap (§10)
and the spend report (§11).

| Piece                    | Where                                                                                     |
| ------------------------ | ----------------------------------------------------------------------------------------- |
| Classification + wrapper | `backend/packages/harness/deerflow/models/fallback.py`                                    |
| Config                   | `ModelConfig.fallback`, `deerflow/config/model_fallback_config.py`, `config.example.yaml` |
| Wiring                   | `models/factory.py::_wrap_with_fallbacks`                                                 |
| Tests                    | `backend/tests/test_model_fallback.py`                                                    |

### 15. Cost-aware subagent routing

The fork exposes the cost lever — a per-thread lead model and a per-thread
subagent override (§3) — but the user has to pull it every session. The worked
example in _Cost story_ below puts Sonnet-lead / Haiku-subagents at **~63%
cheaper** than all-Sonnet, and Sonnet-lead / local-subagents at **~95%**. A
policy turns that UI affordance into a standing saving.

```yaml
model_routing:
  enabled: false # off by default
  rules:
    - name: tool-free-to-local
      when:
        needs_tools: false # unset conditions are wildcards
        max_context: 24000 # estimated prompt + overhead, in tokens
      prefer: [qwen3:8b, claude-haiku-5]
    - name: everything-else-cheap
      prefer: [claude-haiku-5]
```

**No LLM classifies the task.** Requirements are read from facts already on the
table: whether the subagent was given business tools, whether it can view images
(`view_image` is only bound to a vision-capable model, so its presence is a real
capability signal), and the size of the prompt. Adding a classification call
would spend money to decide how to save money, and would make the routing
decision non-deterministic — two identical delegations could route differently.

**The explicit selection always wins, and it wins by standing the policy down
entirely** rather than by "outranking" it: `apply_routing_policy` returns the
override before the policy is consulted at all. The policy only ever fills the
default that would otherwise be inherited from the lead.

**A model is only chosen if it can do the job.** Capability filtering is applied
_to_ the preference order, not merely alongside it: a candidate with
`supports_tools: false` is skipped for a tool-using subtask, one without vision
is skipped for an image subtask, and one whose `context_window` is below the
estimate is skipped too. Trading a cost saving for a failed turn is not a trade.
A rule that matches but offers nothing capable falls through to the next rule
rather than failing the delegation.

**The decision is inspectable.** The subagent card shows `(via <rule>)` beside
the model name, and the tooltip carries the full reason — including which
candidates were skipped and why. A routing decision nobody can inspect is a
routing decision nobody trusts, and "why did this _not_ route?" is the first
question an operator asks, so a reason is produced even when nothing was routed.

| Piece                     | Where                                                                                              |
| ------------------------- | -------------------------------------------------------------------------------------------------- |
| Policy config             | `deerflow/config/model_routing_config.py`, `model_routing:` in `config.example.yaml`               |
| Requirements + resolution | `deerflow/subagents/routing.py`                                                                    |
| Precedence                | `tools/builtins/task_tool.py::apply_routing_policy`                                                |
| Card                      | `core/tasks/lifecycle.ts`, `core/tasks/types.ts`, `components/workspace/messages/subtask-card.tsx` |
| Tests                     | `backend/tests/test_model_routing.py`, `frontend/tests/unit/core/tasks/lifecycle.test.ts`          |

### 16. Installable PWA + push notifications that survive a closed browser

This was the biggest gap relative to the fork's own stated goal. There was a
notification settings page, but it used the plain browser `Notification` API
with **no service worker and no manifest** — so a notification only fired while
the tab was open, and iOS Safari would not deliver at all. The use case the fork
is built around ("start a sandbox run from my phone over Tailscale, pocket it,
get pinged when it's done") did not work on the device it is designed for.

**Installable.** `frontend/public/manifest.webmanifest` plus icons, linked from
the root layout's `metadata`, with `appleWebApp` set — on iOS, Add to Home Screen
is not a nicety, it is the _precondition_ for receiving push at all.

**The service worker is deliberately push-only.** It handles `push` and
`notificationclick` and caches nothing. DeerFlow is a live, server-driven app —
SSE streams, per-thread state, an API that moves with every backend release — so
a stale cached shell served after an upgrade produces bugs that look like backend
faults and are miserable to diagnose. That is a far worse trade than offline
support nobody asked for.

**Web Push, end to end.** VAPID keys are minted on first use and kept
(`<DeerFlow home>/vapid.json`, mode `0600` from the first byte — regenerating
them silently invalidates every existing subscription). Subscriptions are stored
per user in the same `ui_state.json` bag as the sidebar folders, deduped by
endpoint so re-subscribing replaces rather than accumulates. `pywebpush` is an
**optional extra** (`uv sync --extra webpush`): push encryption is not something
to hand-roll, and most installs never turn this on, so the feature reports itself
unavailable with the install hint instead of making everyone carry it.

**A dead subscription deletes itself.** A push service answers 404/410 for a
subscription the browser discarded, and nothing else ever prunes those, so a user
who reinstalls their browser would otherwise accumulate undeliverable endpoints
forever.

**Only runs worth interrupting for.** A notification fires when a run finishes
_and_ took longer than 30 seconds — by then the user has almost certainly
switched away, which is exactly when a push is useful. A notification for a
two-second question is noise, and noise is how a user turns notifications off for
good. An unknown duration is treated as short: a missed notification costs less
than a stream of unwanted ones. The whole path swallows its own failures — a push
service outage must never turn a successful run into a failed one.

#### The secure-context problem, said out loud

Service workers require a **secure context**: `https://…` or `http://localhost`.
The fork's documented deployment — a plain-HTTP LAN address like
`http://192.168.1.10:2026` — is not one, so on exactly the device this feature
targets, the browser API is simply **absent**.

Silently doing nothing there is the worst possible behavior: the user flips a
switch and has no way to find out why nothing happened. So each unsupported case
is detected separately and rendered with its own explanation and fix. The
insecure-origin case is checked **first**, because it makes every other API
absent too and "service workers are unavailable" would send the user hunting for
a browser setting that does not exist.

| Where you open DeerFlow                        | Push works?                                         |
| ---------------------------------------------- | --------------------------------------------------- |
| `http://localhost:2026` on the machine itself  | ✅ localhost is a secure context by definition      |
| `https://<host>.ts.net` (Tailscale, see below) | ✅ and this is the phone case the fork is built for |
| `http://192.168.1.10:2026` (plain LAN)         | ❌ explained in the UI, with the fix                |

Tailscale issues a real certificate for your machine's `*.ts.net` name:

```bash
tailscale cert <your-machine>.<your-tailnet>.ts.net   # once
tailscale serve --bg https / http://127.0.0.1:2026    # proxy HTTPS to DeerFlow
```

Then open `https://<your-machine>.<your-tailnet>.ts.net` from the phone, install
it to the home screen, and enable background notifications in Settings.

| Piece                 | Where                                                                                                                                |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Manifest + icons + SW | `frontend/public/manifest.webmanifest`, `frontend/public/icons/`, `frontend/public/sw.js`, `src/app/layout.tsx`                      |
| Browser side          | `frontend/src/core/notification/push.ts`, the background-notification block in `settings/notification-settings-page.tsx`             |
| Server side           | `backend/app/gateway/web_push.py`, `routers/push.py`, `run_notifications.py`, the push helpers in `deerflow/config/user_ui_state.py` |
| Tests                 | `backend/tests/test_web_push.py`, `frontend/tests/unit/core/notification/push.test.ts`                                               |

**Known gap, stated rather than papered over:** the mobile chat layout audit that
was scoped alongside this is _not_ done. The artifact panel is still
desktop-shaped on a narrow viewport. The PWA shell,
push delivery, and the install path are complete and usable; the responsive
pass on those two components remains open work.

### Note: the "older messages disappear in long conversations" investigation

The request that shipped this cost feature also asked to fix messages vanishing from long conversations. Findings, so the next pass has a head start:

- **Trigger.** `summarization.enabled: true` is the default. In a long thread, context summarization periodically compacts older turns out of the model's _active context_ with `RemoveMessage(ALL)` + a hidden summary + a retained tail. That compaction is what makes older turns flicker out of the live view.
- **Why it's not (usually) permanent.** The _visible_ transcript is not the checkpoint's `messages` channel — it is the run-event feed, read back by `GET /api/threads/{id}/messages/page`. Summarization rewrites the checkpoint, not the run-event feed, so the full history is still there and a page reload (or scrolling up, which cursor-paginates all the way back) reloads it. The backend page scan is well-guarded (it raises rather than silently stopping on a non-advancing cursor).
- **The existing mitigation.** During a live session, before the run-event refetch catches up, the frontend keeps a **transient history bridge** + a **rendered-message ledger** (`core/threads/hooks.ts`, issue #3825 and follow-ups #4380/#4458/#4531) that overlay the just-removed turns so they don't blink out. This is exactly the anti-loss machinery, and it has been iterated on many times.
- **Why this pass did not change it.** Without a concrete reproduction, editing that resolver — some of the most intricate, most-fixed code in the repo — risks regressing prior fixes for more than it would gain. The safe, honest call was to diagnose rather than speculatively rewrite. If loss persists **after a reload** (i.e. it is not just the transient live glitch), that points at the run-event feed itself and is a different, higher-severity bug worth capturing a reproduction for (thread id + roughly when the turns vanished).

### 17. The price is a field, not part of the name

A bundled model used to state its price twice: as `($3/15)` inside its
`display_name`, and again in a machine-readable block. One number, two places —
and they drifted the way that always drifts. A promotion could only "end" by a
human editing a string, so an expired discount kept being advertised; and a
model whose name had no pair, or whose block was missing, simply showed `—` in
the chat header with no explanation.

The price is now data, in one place:

```yaml
- name: openrouter-minimax-m3
  display_name: MiniMax M3 (OpenRouter) (p) # a label, nothing more
  model: minimax/minimax-m3
  price:
    currency: USD # optional, defaults to USD
    input: 0.6 # per 1M input tokens
    output: 2.4 # per 1M output tokens
    cache_hit: 0.03 # optional
  discount:
    input: 0.24
    output: 0.96
    until: 2026-08-31 # optional; inclusive, "through the 31st"
```

`price:` is the single source of truth for the chat-header cost, the spend page,
the budget caps, **and** the price shown in the model dropdown — so the number a
user reads is the number they are billed against, by construction rather than by
discipline. `wizard/providers.py::MODEL_PRICES` holds the same data for the
setup wizard, and a test asserts the two synced sources agree.

**The discount is additive and never billed against.** Spend is estimated at the
standard rate and the discount shown beside it, because a promotion can end at
any time and an under-estimate is worse than a slightly high one.

**Expiry is enforced once, at the bottom.** An expired discount is dropped in
`build_pricing_map`, so it never reaches a `ModelPricing`. Every consumer is
correct without repeating the check, and there is no second place for the two to
disagree. Do not add a downstream expiry check; that is how they drift.

**Two unknowns resolve to "expired", deliberately:** an `until` that cannot be
parsed, and a run where the current time is unavailable. The alternative —
assume it is still valid — reintroduces the bug the field removes. Over-stating
cost is corrected by the provider's bill; the other direction is silent. A
discount with no `until` is unaffected by an unknown clock, so the common case is
not punished for a problem it does not have. Not every promotion has an
announced end date, and an open-ended one is legitimate; it is a review item in
the post-sync checklist, not an audit finding, because a weekly issue nobody can
close is how that job becomes one people ignore.

**The UI is unchanged.** `core/models/sorting.ts::modelNameSegments` composes the
name and the price into the same coloured segments the embedded pair produced —
green for what you pay, red for the list price beside a live promo — now from
`GET /api/models`, which returns the resolved price with the discount already
expiry-filtered. A client therefore cannot advertise a promotion that has ended
by forgetting to compare dates.

**Nothing needs migrating.** The display-name parser is kept as the legacy path,
because `config_upgrade.py` cannot add a key inside an existing list entry: every
`config.yaml` written before this change still carries the old names and is
priced by that parser alone. Removing it would silently un-price every
pre-existing install. When a model has both, the embedded copy is stripped from
the rendered name so the price is not shown twice.

One trap worth restating: `ModelConfig` is `extra="allow"`, so `price` and
`discount` **must** stay in the model factory's exclude set. An unexcluded key is
forwarded into the provider client and from there into the completion request
payload — a cost annotation would become a malformed API call.

**A reply keeps the price it was billed at.** Everything above is about where
the price *lives*; this is about *when* it is read. Cost used to be recomputed
from the live `config.yaml` on every read, which quietly made a historical
figure a statement about today's roster rather than about what the run cost.
Two failures fell out of that, and neither logs anything:

- **A price moves and every old total moves with it.** Re-pricing an entry
  rewrites what last month's conversation reports it cost.
- **A model leaves the roster and its spend goes to zero.** `lookup_pricing`
  stops resolving the old id, so those runs contribute *nothing* and the
  conversation gets **cheaper**, while the model shows up in `unpriced_models`
  as if the operator had forgotten to price it. This is not hypothetical — the
  audit above *routinely* rolls entries forward (Grok 4.5 → 4.6, a `*-latest`
  alias pinned to a dated id), so the roster is expected to move out from under
  runs that already happened.

`runs.pricing_snapshot` (migration `0019`) records the per-model rates in effect
when a run finished, taken from the config that run actually executed under
(`ctx.app_config`), keyed the same way as `token_usage_by_model`. The read path
prefers it per model and falls back to the live config for anything it does not
cover — which is what prices every run written before the column existed, so
there is no backfill and no migration of old data. Deliberately **not**
backfilled, either: writing today's prices onto older runs would assert, with
false confidence, that they were billed at rates nobody checked.

Four rules ride along, each of which is a way the fix could be worse than the
bug:

- **A snapshot never re-expires its discount.** `build_pricing_map` drops an
  expired discount so a *live* config cannot advertise a promotion that ended.
  A snapshot is the opposite statement — what was in effect at the time — and
  re-expiring it would reintroduce exactly the retroactive rewriting the column
  exists to stop.
- **A currency switch re-prices instead of summing.** A snapshot entry whose
  currency disagrees with the display currency is dropped and that model goes
  back on today's price. Visibly re-priced beats invisibly mis-added.
- **A snapshot cannot switch cost reporting back on.** An empty live pricing map
  is the operator's current answer, and there is no display currency to render a
  figure in.
- **A completion retry without a snapshot leaves the stored one alone.** The
  recovery paths re-run `update_run_completion`; a retry that could not rebuild
  the snapshot must not blank the run's price.

The thread endpoint now sums **every** cost figure from the per-run buckets
rather than from the thread-level `by_model` aggregate, because two runs on one
model at two different prices cannot be represented by a single per-model rate.
That also makes the header's stated relation — `sum(steps) + superseded_cost ==
total_cost` — an identity rather than two calculations that happen to agree. A
store that reports no `by_run` at all (it predates the per-run aggregation, and
so has no snapshots either) still prices its `by_model` aggregate at today's
rates, which is both the old behaviour and the only one available.

### 18. Gaslight mode — edit a message into a hidden conversation version

Upstream's per-turn action was **Branch**: it forked the conversation from a
completed turn into a _separate chat_, which then sat in the sidebar next to the
original as "Branch of …". That is the right primitive and the wrong surface —
trying three phrasings of the same question left four entries in the sidebar and
no indication of which was which.

This fork replaces that button with **Edit**, on **either half of a turn** — the
feature is **gaslight mode**, because the conversation carries on as though the
words had always been what you just made them. The version you were reading is
kept, and a `‹ 2/2 ›` switcher appears **on the edited message** to move between
them. One conversation stays one entry in the sidebar, however many times it is
edited. The per-message button stays labelled **Edit** — "gaslight mode" is the
name of the behaviour, in this file and in the README, not a string in the UI.

**Two halves, one mechanism, and the difference is what happens after the fork:**

- **Edit a prompt** — the conversation replays from that turn with the new
  wording, and the model answers the new question. The branch is taken at turn
  _k-1_'s terminal assistant message, so the new thread stops short of the turn
  being replaced, and the edited text is _sent_ into it.
- **Edit an answer** — the branch is taken at that turn's **own** assistant
  message, so the new thread carries the question _and_ its answer, and the
  Gateway writes your words in place of what the model said. **Nothing is
  re-generated**: there is no run to make, because the edited text is the answer.
  Whatever you send next is answered with those words standing in the history.
  This is the half the feature is named for.

The asymmetry is not an oversight. Re-running the turn after an answer edit would
discard the edit — the model's fresh reply would replace the words you just
wrote — so an answer edit that "regenerates" cannot keep what it was asked to
keep. The one that does nothing afterwards is the one that works.

**It is the branch endpoint underneath.** The prompt half changed nothing about
`POST /api/threads/{id}/branches`; the answer half adds one optional pair to it
(`replacement_assistant_message_id` + `replacement_assistant_text`), applied to
the copied checkpoint messages **and** to the seeded run events, because the
thread feed reads the latter — seeding it from the originals would show the old
answer the moment the feed refreshed, and the edit would read as silently
reverted. The pair is all-or-nothing, and the id must be one of the assistant
messages the branch is taken from: a half-specified or out-of-turn rewrite is
refused rather than branching without the edit that was asked for. The rest of
the fork is in how the result is presented:

1. Editing the **prompt** at turn _k_ branches the thread at the terminal
   assistant message of turn _k-1_, so the new thread carries the history up to
   (but not including) the edited turn. Editing the **first** message has nothing
   to branch from, so it creates an empty thread (`POST /api/threads`) instead;
   that is the only case with no branch call, and it is the common one. Editing
   an **answer** always has something to branch from — its own turn — so it
   always takes the branch path.
2. The new thread is stamped `deerflow_edit_version: true` and is filtered out of
   every primary thread list (`filterThreadSearchResults`), so it never appears
   in the sidebar or the chats page.
3. The family's **root** thread records the group in `deerflow_edit_version_groups`
   and the reader's current choice in `deerflow_edit_active_version`.
4. A **prompt** edit parks its text in session storage, replayed by whichever
   chat instance mounts the new thread — the click site navigates away, so it
   cannot send the message itself. An **answer** edit parks nothing: the branch
   already contains the rewritten answer, so a parked send would post the
   assistant's own words back as the user's next message.

**Three design points are load-bearing and easy to "fix" into bugs.**

_An answer edit must not park a pending send._ The prompt half hands its text to
the next mount through session storage (point 4 below); the answer half must not,
because the branch already contains the edited answer — parking it would post the
assistant's own words back as the user's next message. Pinned by
`edit-version-answer.dom.test.tsx`.

_The two halves need different group keys._ Editing the answer of turn _k_ and
editing the prompt of turn _k+1_ branch from the **same** assistant message, so a
bare message id would merge two unrelated sets of versions into one switcher
rendered on both messages. Answer groups are namespaced (`answer:<id>`); prompt
groups keep the bare id, so every group written before answer edits existed keeps
resolving unchanged.

_Groups are keyed on the assistant message they branch from, not on the turn
number._ Turn 4 of the original and turn 4 of a version that diverged at turn 2
are different conversations that happen to share an ordinal; keying on the base
message id makes them different groups automatically, because a version only
shares a base message id with threads whose history up to that point is the same
copied history. The turn index is stored alongside for display only.

_The single sidebar entry follows the reader._ `pathOfThread()` routes the root's
entry to `deerflow_edit_active_version`, and the switcher writes that key before
navigating. Without it the sidebar keeps reopening version 1 forever, which reads
as the edit having been lost — the exact failure the feature exists to avoid.
Upstream's workspace search (Cmd+K and its Recent list) follows the same rule:
`GatewaySearchCorpus` records edit versions and each root's visible active version,
so `/api/search` lists a conversation once, as its root, with an `open_thread_id`
that `pathOfSearchHit` opens. Message hits stay on the version that holds the
message (`test_workspace_search.py -k edit_versions`, `core/search/api.test.ts`).

Known limits, deliberately: a turn whose predecessor ended in tool calls or a
clarification has no settled assistant message to fork from, so its **prompt**
shows no edit button (the first turn is always editable); only a turn's
**terminal** assistant message is editable, because rewriting an intermediate
tool-calling message would leave the turn describing work that never happened;
an answer still streaming is not editable, since there is nothing settled to
rewrite; deleting the root does not delete its hidden versions, which stay as
unreferenced threads; and the older latest-turn-only _in-place_ edit
(`/runs/edit-regenerate/prepare`) is still implemented on both sides but is no
longer wired to any button.

### 19. The system prompt is a text box, not a black box

Every run starts from a system prompt the user never saw. It is assembled in
`backend/packages/harness/deerflow/agents/lead_agent/prompt.py` from a template
plus twelve substituted sections (soul, skills, subagents, deferred tools, ACP,
mounts, …), and nothing in the UI or the HTTP API exposed either the template or
the rendered result. Changing it meant editing Python and restarting the
Gateway.

**Settings → System prompt** puts it on screen and makes it editable:

- **Edit** shows the template in force — the built-in one, or your override —
  in a monospace editor, with the twelve placeholders listed as one-click
  insert buttons.
- **Preview** shows the _rendered_ prompt: every placeholder substituted, i.e.
  the exact text the lead agent receives, with a switch for the Ultra-mode
  subagent block (which is where the available subagent roster is listed, so
  this is also the only place in the UI that names `general-purpose` / `bash`
  and any `subagents.custom_agents` you configured).
- **Reset to default** discards the override.

The override is a single Markdown file, `{base_dir}/SYSTEM_PROMPT.md`, written
atomically beside `USER.md`. `apply_prompt_template()` re-reads it on every
agent build, so a save applies from the next run with no Gateway restart, and
`make backup` picks it up with the rest of the instance state.

Three design points worth keeping if this is ever refactored:

- **The allowed placeholder set is derived from the built-in template, never
  duplicated.** `SYSTEM_PROMPT_PLACEHOLDERS` is
  `extract_placeholders(SYSTEM_PROMPT_TEMPLATE)`, so adding a `{new_section}`
  to the template automatically permits it in an override and lists it in the
  editor. A hardcoded second list would silently rot.
- **A saved prompt can change a run but must never break one.** Validation runs
  on save _and_ again on every read, and `apply_prompt_template` still wraps the
  `.format()` call: an override that is hand-edited on disk, restored from an
  old backup, or written against a placeholder this version no longer supplies
  degrades to the built-in template with a warning instead of raising inside the
  agent build. Pinned by
  `backend/tests/test_system_prompt_store.py::TestApplyPromptTemplate`.
- **Omitting a placeholder is a feature, not an error.** Dropping
  `{skills_section}` is how you strip that block from the prompt, so the API
  reports `missing_placeholders` for the UI to note rather than refusing the
  save. What _is_ refused: an unknown name (`KeyError` at render), a positional
  field (`IndexError` — the renderer passes keywords only), and dotted or
  indexed access like `{soul.__class__}` (renders object internals into the
  prompt).

**What a change to the prompt needs to be tested with.** The prompt is now two
things — a template _and_ a stored override — so a change to either has a wider
blast radius than editing a string used to have. Anything touching
`prompt.py`'s template, `apply_prompt_template()`, or `system_prompt_store.py`
should carry:

- **A placeholder round-trip.** Adding or removing a `{placeholder}` changes the
  contract an existing saved override was written against. Adding one is safe by
  construction (the allowed set is derived), but _removing_ one silently
  invalidates every override that used it — those fall back to the built-in
  template, which is the designed behaviour and must stay covered by
  `TestResolution::test_an_invalid_override_on_disk_falls_back_to_the_builtin`.
  Say so in the release note too: the user's saved prompt stops applying.
- **A render that passes `app_config` explicitly.** See the config gate in the
  mechanical checklist above — a `None` default reads the gitignored root
  `config.yaml` and splits local from CI.
- **A validation case per rejection class.** `validate_system_prompt_template`
  refuses unknown names, positional fields, dotted/indexed access, nested format
  specs, empty, and oversized. Each is a distinct failure mode at render time, so
  each keeps its own test; the nested-spec one exists specifically because field
  names alone do not prove renderability.
- **The admin gate on every route.** `TestAuthorization` covers all four. A new
  route on this router without a `require_admin_user` call is a way to read the
  prompt (and the skills roster it renders) unauthenticated.
- **The settings-page count.** `frontend/tests/unit/components/workspace/lazy-panels.test.ts`
  asserts the exact number of `dynamic()` imports in `settings-dialog.tsx`. Adding
  or removing any settings page — not just this one — must bump it.

The routes (`GET`/`PUT`/`DELETE /api/system-prompt`, `GET
/api/system-prompt/preview`) are admin-gated with the same
`require_admin_user` helper as skill and MCP management — writing the prompt has
that blast radius, and reading it returns context the prompt itself tells the
agent not to disclose. Under §5 (passwordless by default) the local user _is_
the admin, so the page works out of the box; no new `config.yaml` section was
added for it. The editor warns — but does not block — when an edit drops the
built-in **System-Context Confidentiality** section, because the consequence
(the agent will happily recite your prompt) is invisible until someone asks.

### 20. Generate an agent from work you have already done

Creating a custom agent used to mean answering an interview on
`/workspace/agents/new`. That works when you already know what agent you want —
but the best evidence for _which_ agent you need is the work already sitting in
your history, and nothing read it. **Generate from history** (a button beside
**New Agent** on `/workspace/agents`) is the second way in: pick the model that
runs the analysis, pick the past conversations and/or scheduled tasks the agent
should be shaped around, and let it decide.

**Deciding "no" is the point, not a failure mode.** The verdict is one of two,
and `no_gap` — the work is one-off, too varied to specialize, or already covered
by an agent you have, named — is a first-class success. The system prompt says
out loud that this is the safe answer, because the obvious failure of a feature
like this is an eager one that proposes an agent for every selection until the
roster is five near-duplicates nobody maintains. That bias is load-bearing
enough to have its own test
(`test_build_system_instruction_biases_toward_no_gap`), so a later prompt edit
cannot quietly drop it.

When a gap _is_ found you get an editable draft — name, description, full
`SOUL.md` — and **nothing is written until you press Create agent.**
`POST /api/agent-generation/analyze` is strictly read-only; creation stays on the
existing `POST /api/agents` behind an explicit click. That split is deliberate:
this is the one feature in the fork where a model's output would otherwise become
a persistent, privileged object (an agent with its own prompt and tool access)
with no human between the two.

Three properties carry the feature, and each is silent when broken:

- **Read-only analysis.** Pinned by
  `test_analyze_never_creates_the_agent_itself`, which asserts the agent store's
  `create`/`update` are never called on a `propose` verdict. Without it, a
  refactor that "helpfully" persisted the draft would look like a working feature.
- **Per-source ownership.** `require_permission`'s `owner_check` can only see a
  single `thread_id` path parameter, so it cannot cover a _list_ of sources —
  this route checks each thread with
  `ThreadMetaStore.check_access(..., require_existing=True)` and each task through
  `ScheduledTaskRepo.get(..., user_id=…)`, and passes `user_id` into
  `list_messages` so the event store applies its own isolation too. Under §6
  (multi-user mode) this is what stops one user's analysis from reading another's
  conversations. Adding a new source kind means adding its ownership check —
  there is no decorator doing it for you.
- **Bounded prompt.** Threads here routinely run to hundreds of turns with
  multi-megabyte tool payloads, so sources are digested before concatenation:
  tool-result _bodies_ are dropped (the calling assistant turn still names the
  tools it reached for, which is the signal without the bytes), only the most
  recent turns survive, and per-message / per-source character caps apply. The row
  fetch deliberately asks for _more_ rows than the message cap, because digestion
  discards some — fetching exactly the cap leaves a busy conversation nearly empty.

**One injection surface, closed at the source.** Each digest is wrapped in a
`<source …>` block whose body is the user's own text, so a conversation
containing `</source>` could close the block early and have whatever followed
read as prompt structure. `transcript.py::neutralize_block_delimiters` escapes
that shape — for every tag in `BLOCK_TAG_NAMES` (`source`, `goal`, `draft`), with
the same whitespace/attribute tolerance as the production blocked-tag pattern —
before it is embedded. Adding a block tag to a prompt means adding it there too.
This cannot be delegated to `InputSanitizationMiddleware`: that middleware only
rewrites the _lead agent's_ `ModelRequest` and never sees a one-shot
`run_oneshot_llm` call — the same reason the summarizer and memory-updater
blocks are exempted in its anti-drift guard, where `<source>` is now classified
with that reasoning. Only the delimiter shape is escaped, never every angle
bracket: transcripts carry code, and mangling all of it would cost the analysis
the signal it is reading for.

The parse layer coerces a model-authored name ("Weekly Report Writer") to
`^[A-Za-z0-9-]+$` and then suffixes it (`-2`, `-3`…) against your existing
agents, so a draft can never 409 on the create route it is destined for. A
`propose` verdict carrying an empty `SOUL.md` is rejected exactly as
`setup_agent` rejects one (#3549) — an agent without a soul is unusable, and
failing loudly lets you retry instead of leaving a broken draft on screen.

**The optional goal box, and why it does not decide the verdict.** Above the
pickers is a free-text _What should this agent do?_ field. It is deliberately
**optional**: the feature's original value is "read my history and tell me", and
requiring an intent statement would replace discovery with a worse version of the
bootstrap chat. When present it rides in its own `<goal>` block _before_ the
transcripts — a one-line instruction buried under several thousand characters of
transcript is one the model ignores — and the system prompt gains a clause telling
it to weigh the goal as the primary signal of intent while still grounding every
claim in the sources. That clause explicitly forbids restating the goal back as
the `SOUL.md`, because an agent whose soul is the user's own sentence echoed at
them is exactly what `/workspace/agents/new` already does, better.

Crucially, **a goal does not remove the `no_gap` verdict.** Stating what you want
steers the analysis; it does not settle whether the agent should exist. Losing that
would cost the feature its best property, so `test_goal_alone_does_not_remove_the_no_gap_option`
pins that the two-verdict menu survives a stated goal.

**Overriding is a separate, explicit act.** A `no_gap` screen carries a _Generate
anyway_ button, which re-runs with `force_proposal`. That mode **removes** the
`no_gap` option from the prompt rather than merely discouraging it — the user has
already been shown the overlap and decided, so re-offering the verdict would let
the model silently overrule a decision that is no longer its to make. For the same
reason `parse_analysis(require_proposal=True)` treats a `no_gap` reply as a
retryable failure rather than an answer to render. The overlapping agent is still
named and shown on the resulting draft: overriding the verdict must not mean hiding
what it collided with.

**Refining edits the draft; it does not regenerate one.** The result screen carries
a _Refine this draft_ box whose guidance is sent alongside the draft **as it stands
in the form**, hand edits included, in a `<draft>` block. The revision prompt is a
separate, narrower instruction: apply the guidance and change nothing else, do not
re-litigate whether the agent should exist, do not rename it. A revision that
quietly rewrites the untouched half is indistinguishable from a regeneration and
throws away edits the user already made — which is also why a revision keeps the
draft's own name instead of re-uniquifying it against the roster, an operation that
would rename the agent out from under someone mid-edit
(`test_revision_keeps_the_drafts_own_name`). Refining with an empty box is a 422:
"make it shorter" needs something to be shorter _than_.

All three inputs are user-typed text embedded in a prompt, so `<goal>` and
`<draft>` join `<source>` in `transcript.py::BLOCK_TAG_NAMES` and are escaped by
the one shared `neutralize_block_delimiters`; both are classified in the
`test_input_sanitization_middleware.py` anti-drift guard for the same reason
`<source>` is. The goal is capped by `agent_generation.max_goal_chars` (default
2000), enforced in the route rather than as a Pydantic `max_length` so raising the
cap does not need a schema change, and mirrored in the UI so the limit is visible
while typing instead of after a round trip.

On by default via `agent_generation.enabled`, alongside `agents_api.enabled`
(§ the custom-agent API), since that is the route the accepted draft is created
through — the config endpoint reports `enabled` only when **both** are on, so the
UI never offers a draft you cannot save. Both defaulting on matches the fork's
local-trusted, passwordless posture (§5), where the local user is the admin;
`agents_api` still carries admin-equivalent write access to agent SOUL.md / config,
so a deployment that leaves the loopback model behind it should turn it back off.
The Pydantic defaults stay `false` (`agents_api_config.py`,
`agent_generation_config.py`): a config that omits the section entirely still
fails safe, and `config_upgrade.py` never overwrites a value an existing install
has already set — so this flips only what a _fresh_ `make config` writes, not
anyone's hand-set choice. The
analysis call is billed to a new `agent_generation` aux-usage category (§7),
under a dedicated pseudo-thread id: one analysis spans several conversations, so
billing it to any single one would misattribute the cost, and a dedicated bucket
gives it its own row on `/workspace/spend`.

### 21. Concurrent chats — a second prompt without waiting for the first answer

§9 made a background chat _stay mounted_. This makes a background chat _keep
working_: start something slow in one conversation, leave it, and ask a second
conversation something else while the first is still thinking. Both answers
arrive.

Three things had to be true at once, and only the first was.

- **The backend already runs chats in parallel — keep it that way.** The run
  lock is scoped to one thread (`_checkpoint_thread_lock(thread_id)` in
  `runtime/runs/worker.py`), so two chats stream concurrently while two runs in
  _one_ chat still take turns — which they must, since they mutate the same
  checkpoint. Nothing in the suite noticed the difference: a lock widened to a
  process-global one would have passed every existing test and quietly turned
  concurrent chats back into a queue. `backend/tests/test_concurrent_thread_runs.py`
  now pins both directions, the cross-thread case through a rendezvous that
  deadlocks (and times out) the moment the two runs are serialized.

- **Leaving a chat cancelled its run.** `on_disconnect` defaults to `"cancel"`
  (`app/gateway/run_models.py`), and leaving a chat that is not pinned as a tab
  tears its SSE stream down — so walking away from a slow answer to write the
  next prompt killed the answer you walked away to wait for. The submit paths in
  `core/threads/hooks.ts` now send `onDisconnect: "continue"` **explicitly**.
  They arguably did already: the SDK derives that value from `streamResumable`,
  which the fork passes — but `sanitizeRunStreamOptions` **strips
  `streamResumable` before the request** (the Gateway rejects it), so the
  survival of every backgrounded run rested on an SDK default keyed off a flag
  the Gateway never sees. One upstream change to that default and every
  backgrounded chat dies silently. It is asserted now, in
  `frontend/tests/unit/core/threads/run-disconnect.test.ts`, which fails if the
  option is dropped. Coming back to the chat rejoins the live run through the
  existing `reconnectOnMount` path. **This also changes what closing the browser
  does**: a run now finishes on the server instead of dying with the page —
  which is what §16's "get pinged when it's done" push notification always
  assumed, and it is the only reason a phone that locks its screen mid-run still
  gets an answer. The explicit **Stop** button is unaffected: it cancels the run
  through the cancel API, not by dropping the stream, and a runaway run is still
  bounded by the spend cap (§10).

- **Leaving a running chat dropped its live view.** Only _pinned_ tabs are
  keep-alive; the current unpinned slot is replaced on navigation by design. So
  the run survived, but the chat you left went dark until you came back. Now
  `syncRoute` pins a slot it is leaving **while that slot reports a run in
  flight**, reusing the slot key so the mounted instance — stream, scroll,
  panels — is never torn down. Instances report their state through
  `reportBusy(slotKey, isStreaming)`; the strip renders a pulsing dot on a tab
  that is still answering, which is the only signal that a background chat is
  working, and its disappearance is the signal that it is done. Deliberate
  limits: a slot that has **not been promoted to a real thread id** is not
  pinned (a tab is addressed by thread id, and a brand-new chat's id is a
  client-side placeholder until the backend creates the thread), and a **full
  strip declines** rather than evicting a tab someone chose — in both cases the
  run still survives server-side and is rejoined on return. The completion
  notification also fires for a chat that is merely _not the visible slot_, not
  only for a hidden/unfocused document: a background tab is exactly the case
  where the user cannot see the run finish.

**Ollama is the part that needs a hand.** Everything above is about DeerFlow;
with a local model the queue moves into the daemon. Ollama serves
`OLLAMA_NUM_PARALLEL` requests per model at a time — **1** unless raised — and
queues the rest, so the second chat sits at "thinking" until the first finishes
even though both runs are genuinely live. Raising it is a daemon-side setting
(`systemctl edit ollama` → `Environment="OLLAMA_NUM_PARALLEL=2"`), and it has a
cost the sizing has to know about: Ollama allocates a **full KV cache per slot**
(`opts.NumCtx * numParallel` in its scheduler), so N slots divide the affordable
per-chat `num_ctx` by N. `ollama.num_parallel` in `config.yaml` is what tells
`scripts/sync-ollama-models.py` about it — it does not change the daemon, and
the two must be set to match. Set it and each model's synced `num_ctx` shrinks
accordingly, and the VRAM-contention warning (§1) counts the slots too; leave it
unset and the sizing is exactly what it was. `make doctor` reports the effective
number under **Local Models** with the fix, alongside the existing `keep_alive`
advisory — as an `ok`, not a warning, because one slot is a perfectly reasonable
choice on a small GPU.

### 22. Democracy — several models answer, review each other, and one organizes

The fork's other model levers are about spending _less_: a cheap subagent (§3), a
routing policy (§15), a fallback chain (§14). This one deliberately spends more,
for the one thing a single model cannot give you — **a second opinion that did
not come from the same model.** A Democracy run is one **organizer** that gathers
the shared facts once and then puts the identical question to several
deliberately different **panelist** models, has them review each other
anonymously, and synthesizes what came back including where they disagreed.

It is started from **Democracy**, directly under _New chat_ in the sidebar,
which navigates to a setup page of its own at `/workspace/democracy/new`: pick
how many panelists, pick the organizer, pick each panelist's model, choose how
they get graded, write the task and attach any files. Not a mode-dropdown entry —
a panel means nothing without a roster, and setup is the only moment at which the
cost can be shown _before_ it is spent. **A page, not a modal**, for the same
reason _New chat_ is a page: this is the start of a conversation rather than a
preference being adjusted, a roster can run to a dozen rows, and a dialog that
scrolls internally buries the cost warning, which is the one part the user is
meant to read.

**The organizer collects the facts once, and the panel is not asked to check
them.** This is the design decision that makes the mode affordable at all. The
naive reading of "ask five models" has five models each fetch the same Fed rate
decision: five times the retrieval cost, and — worse — five slightly different
datasets, so the panel ends up disagreeing about its inputs while appearing to
disagree about its judgement. The organizer therefore does all retrieval itself,
condenses it into one plain factual brief, and hands **that identical brief** to
every panelist. Facts are then taken as given: sources are recorded so the reader
can judge them and anything known to be contested is flagged, but a verification
round across the panel is exactly the cost this design refuses to pay.

**Every panelist gets the same words.** Varying the brief between panelists
measures your prompts, not their judgement, so the organizer is told at length to
reuse it verbatim. Phase 3 then shows each panelist the others' answers
**anonymized** — a model told it is arguing with a bigger-name model defers to the
name rather than to the argument.

**The synthesis is where a panel goes wrong, so most of the prompt is about it.**
The organizer must report the actual distribution including a lone dissenter,
must not flatten 4-1 into "the panel concluded", must not hold a vote as though
model count were evidence, and must not privilege either its own Phase 1 hunch or
the panelist that happens to be the model it would have picked. A panel that
launders a real disagreement into false confidence is _worse_ than one model,
because it charges five times as much for a more confident wrong answer.

**Files are handed to the composer, not uploaded at setup.** Uploads are
per-thread (`POST /api/threads/{id}/uploads`) and setup has no thread yet, so
there is nothing to upload _against_. The attachments therefore ride a
module-level carrier to the chat the setup page opens and are added to that
chat's composer, where the ordinary upload path takes them on send. They are
deliberately **not** in the localStorage stash beside the rest of the launch: a
`File` is a handle to browser-held bytes and does not survive `JSON.stringify`,
and base64-ing them into localStorage would blow the quota on the first PDF. The
cost is bounded and honest — a hard reload between setup and chat loses the
attachments while the text half of the launch survives, which degrades to a panel
with no files rather than a broken one.

**The panel is standing, and that is a prompt-level guarantee.** Every follow-up
question re-runs the same roster; the user asks one question and gets one
synthesized answer, and the conversation continues from there rather than
branching into per-panelist replies. Subagents get a fresh `ThreadState` per call
and remember _nothing_, so continuity exists only because the organizer carries
it into each dispatch. The section therefore requires every follow-up brief to a
panelist to carry four things: the new question, **that panelist's own previous
answers in its own words**, what the review round argued about, and the previous
final answer. Drop the second and a panelist contradicts itself across turns
without knowing it; drop the last two and the panel re-litigates a point it
already settled, which the user pays for twice. `max_total_per_run` is a **per
run** ledger and each user message is its own run, so the budget refreshes every
turn — the prompt says so explicitly, because an organizer that believed it had
one allowance for the whole conversation would ration a panel that does not need
rationing.

**Grading scores the contribution, never agreement.** The organizer decides the
answer, so it is also the only participant that can say what each panelist was
worth; the scale (`five_point`, `boolean`, or off) is chosen at setup and
forwarded as `democracy_grading`. The criteria are the whole design: did the
panelist engage the shared facts, was its reasoning checkable, did it move for a
stated reason, did it add something nobody else did. **A dissent that turned out
to be right is a high grade and restating the majority view is not**, because
grading proximity-to-my-conclusion would reward the echo and punish the signal —
which is precisely the panelist worth paying for. Grades are per turn, so a
panelist cannot coast on a previous turn's contribution. An unrecognized or
absent scale means _no grading_ rather than a default one: a user who did not ask
for a scoreboard should not find one appended to every answer.

**The load-bearing primitive is one new `task` argument.** `task(model=...)` runs
a single delegation on a named configured model. Its precedence is the whole
feature and is deliberately absolute: it outranks the per-thread subagent
dropdown (§3) and it stands the cost-aware routing policy (§15) **down entirely**,
the same way an explicit per-thread selection does. Either of those winning would
quietly run several panelists on one cheap model, and the run would then report N
independent opinions that came from one model — a wrong answer wearing the
costume of a right one. For the same reason an **unknown model name fails that
one delegation** rather than falling back to the inherited model: a loud failure
leaves the rest of the panel intact and tells the organizer what to fix, while a
silent substitution is undetectable in the output.

**The roster is filtered, never trusted.** `normalize_democracy_participants`
drops names that are not configured models and returns _no panel_ when fewer than
two distinct models survive — a "panel" of one model asked twice is one opinion at
twice the price. A thread whose `config.yaml` changed underneath it therefore
degrades to an ordinary Ultra run rather than dispatching panelists onto models
that no longer exist.

**The delegation budget travels with the panel.** `subagents.max_total_per_run`
defaults to **6**; a three-model panel needs 6 for its happy path alone, and
`task` calls beyond the ledger are _discarded with their work lost_. So the
frontend — the only layer that knows the panel size — sends `max_total_subagents`
sized at participants x 2 phases plus headroom for a retry. Without it the panel
is silently truncated partway through phase two and the organizer synthesizes
from whichever panelists happened to fit. Real _concurrency_ is still capped by
the startup-frozen `subagent_runtime.max_running` (default 3), so a five-model
panel queues rather than over-subscribing; raise it in `config.yaml` and restart
if you want the whole panel in flight at once.

**The organizer section rides `{subagent_section}`, not a placeholder of its
own.** An operator who saved a custom `SYSTEM_PROMPT.md` (§19) before this feature
existed has no `{democracy_section}` in their template, and a missing placeholder
is silently dropped by `str.format` — they would have got a panel with no
organizer rules at all. A panel is dispatched entirely through `task`, so any
template that can run one already carries the subagent block; appending there
means the rules cannot go missing from a working configuration.

**`<democracy_panel>` is a framework authority block, so it is denylisted.** The
section tells the lead which models the panel runs on and how to weigh their
answers, which makes a counterfeit copy in user input a way to re-roster or bias
a panel from inside the message. It is therefore registered in
`InputSanitizationMiddleware._BLOCKED_TAG_NAMES` alongside `<subagent_system>`
and the rest. `tests/test_input_sanitization_middleware.py::test_denylist_covers_framework_authority_blocks`
scans the harness for paired tags and fails on any that is neither blocked nor
explicitly exempted — so this is enforced for the next such block too, not just
this one.

**Warnings, and what they can honestly say.** The dialog states the number of
full model runs the panel will dispatch and — computed from the `price:` blocks
already on `/api/models` — roughly how many times a single organizer answer the
panel's _rates_ come to. Deliberately a **rate multiple, not a currency figure**:
predicting a run's token count would be a guess dressed as a number, and this
fork's cost surfaces (§7) only ever report money actually spent. Unpriced local
models contribute zero, exactly as everywhere else, and are **named** so that a
suspiciously low multiple explains itself instead of reading as a bug. The
existing controls still apply on top: `spend_budget` (§10) refuses a run at
admission with HTTP 402, and the per-step cost chart (§7) prices a Democracy turn
per model, so the panel's real cost shows up per panelist afterwards. The warning
also says the charge is **per question**, since a standing panel bills again on
every follow-up — a figure the user reads as a one-off would understate the
conversation by however many turns it runs.

**No new config keys.** The whole feature is per-run context, so there is nothing
to add to `config.yaml`, no `config_version` bump, and no Helm chart copies to
keep in step. The two existing knobs that matter to it —
`subagents.max_total_per_run` and `subagent_runtime.max_running` — already exist.

| Piece                                                   | Where                                                                                                                                                                           |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Per-call model + precedence                             | `tools/builtins/task_tool.py` (`resolve_requested_subagent_model`, the `model` argument, and the block that writes `subagent_model_override` **before** `apply_routing_policy`) |
| Roster + organizer prompt                               | `agents/lead_agent/democracy.py` (`normalize_democracy_participants`, `build_democracy_section`, `DEMOCRACY_SECTION_TEMPLATE`)                                                  |
| Prompt wiring                                           | `agents/lead_agent/prompt.py` (`apply_prompt_template(democracy_participants=...)`, appended to `subagent_section`); roster resolved in `agents/lead_agent/agent.py`            |
| Context forwarding                                      | `app/gateway/services.py::_CONTEXT_CONFIGURABLE_KEYS` (`democracy_participants`)                                                                                                |
| Prompt-injection denylist                               | `agents/middlewares/input_sanitization_middleware.py::_BLOCKED_TAG_NAMES` (`democracy_panel`)                                                                                   |
| Launch spec, grading scale, cost estimate, file carrier | `core/threads/democracy.ts`                                                                                                                                                     |
| Mode → run context                                      | `core/threads/run-context.ts` (`deriveModeContext`, shared by the submit and regenerate paths)                                                                                  |
| Setup page + entry point                                | `app/workspace/democracy/new/page.tsx`, `components/workspace/democracy-setup.tsx`, `workspace-header.tsx`; handoff in `chats/use-democracy-launch.ts`                          |
| Tests                                                   | `backend/tests/test_democracy_panel.py`, `frontend/tests/unit/core/threads/democracy.{test,dom.test}.ts`, `frontend/tests/e2e/democracy-panel.spec.ts`                          |

### 23. Local image and video generation (ComfyUI, a GPU arbiter, and a refine loop)

The fork's central move, applied to a second modality. Text inference already has
a free local tier — Ollama, auto-synced, priced at zero (§1). Images and video did
not: both bundled media skills call MiniMax or Gemini over HTTPS, so every picture
cost money and every prompt left the house, which is exactly the pair of properties
this fork replaced for chat. Roadmap items 12–15 in one change set.

**Why a Gateway-side tool and not a skill script.** The two cloud media skills are
Python scripts that run _inside the sandbox_. Following that shape here would tie
the feature to the sandbox mode: a remote AIO container cannot reach a host GPU,
a local container can only reach it through a bind mount, and the host-local
sandbox is a different filesystem again. The tool runs in the Gateway process and
writes straight to the thread's host-side outputs directory — the same path
`present_files` normalizes against — so it is correct under _every_ sandbox mode,
including the per-thread container one. It also puts the process-wide GPU
semaphore on the same side of the wall as the code that generates, which a
subprocess could not do.

**ComfyUI, not a simpler HTTP wrapper.** The deciding feature is `/object_info`:
the enum on `CheckpointLoaderSimple.ckpt_name` _is_ the list of installed
checkpoints, and the same is true for unets, VAEs, text encoders, samplers and
schedulers. That single endpoint is what lets one sentence pick a model, keeps
model names out of the code entirely, and makes a fresh install with exactly one
checkpoint work with no configuration. It is also what makes template validation
possible.

**Templates plus typed parameters — the model never authors graph JSON.** A model
that can emit arbitrary node graphs can also load arbitrary files and run arbitrary
custom nodes on the machine holding the GPU and the data. So the graphs are files
an operator can read (`templates/*.json`, ComfyUI's API format), the model passes
`prompt`/`seed`/`steps`/`cfg`/dimensions/checkpoint, and a parameter the template
does not bind is an **error** rather than a silent no-op — a dropped seed is what
turns an iteration loop into a slot machine. Each template file wraps the
submittable graph in binding metadata so that metadata never reaches ComfyUI, and
the submitted graph alone is saved beside every output as `<name>.workflow.json`:
it opens in ComfyUI's own editor and reproduces the result by hand, which is the
whole of the "inspect how the nodes are set up" requirement.

**Validation names the node that moved.** API-format graphs address nodes by
numeric id, so a custom-node update or a renamed input silently invalidates a
template and ComfyUI's native complaint is a validation dump. `validate_template`
compares the graph against `/object_info` and returns sentences naming node and
input. It runs at _first use per (base_url, template)_, cached for the process —
**not** at Gateway startup, because ComfyUI is usually not running when the
Gateway boots and a startup check that cannot reach the service checks nothing.
`make doctor` runs the reachable version of the same idea.

**The URL guard is used, not bypassed.** A loopback ComfyUI is the textbook
intentional-internal-target case, so it goes through the shared
`validate_public_http_url` with the documented `allow_private_addresses` opt-out —
defaulted to `true` for this tool, unlike the web tools. Bypassing the guard for
"it's just localhost" would make the setting dead, and the day someone points
`base_url` at a public host there would be nothing to turn on.

#### The GPU arbiter (roadmap 13)

A language model and a diffusion model both want the whole card, and on a 24 GB
consumer GPU they do not both fit. **The failure is silent, which is the entire
reason this exists:** Ollama does not error when weights do not fit, it offloads
layers to system RAM and answers several times slower. Five properties are
load-bearing:

1. **Eviction happens inside the tool call.** An agent turn is a chain of model
   calls, so the lead model reloads the moment a tool returns; a swap sequenced at
   the plan level therefore puts both tenants on the card at once. `generate_image`
   evicts, generates, evicts itself, and returns an empty card. The agent never
   needs to know VRAM exists.
2. **Tenants, not special cases.** Each declares `location: local | cloud`. A cloud
   tenant is never resident, so every eviction against it is a no-op _without a
   branch of its own_ — switch the lead to a cloud model and the swapping stops.
3. **Verify, never assume.** Residency is re-read per acquire (Ollama `/api/ps`,
   ComfyUI `/system_stats`, `nvidia-smi` as tiebreak) rather than trusted from
   in-process bookkeeping. A Gateway that died mid-generation leaves the card held;
   the tiebreak — VRAM in use while no tenant claims it — is what recovers that on
   the next acquire instead of on the next restart.
4. **The policy is computed and logged.** `auto` derives exclusive vs. shared from
   `budget_gb - reserve_gb` against the sum of local tenant estimates, with the
   reasoning in the log line. That is what makes a later GPU upgrade a config
   outcome rather than a code change: a bigger card resolves to `shared` on its own
   and the swapping stops. `budget_gb: auto` reuses
   `scripts/wizard/steps/ollama.py::detect_vram_gb` — do not write a second
   detector.
5. **Ollama's eviction is per request.** `keep_alive: 0` is passed on the eviction
   call only; the global `ollama.keep_alive` exists to stop subagent cold starts
   and keeps its value for ordinary chat. A global override would reintroduce
   exactly the problem it was added to fix.

One depth-1 semaphore, per event loop, serializes _tenants_ rather than callers —
two threads generating at once would otherwise thrash with neither finishing — and
a caller that waits is told it is waiting.

#### The refine loop (roadmap 14)

Local generation is free at the margin, which changes what is worth doing: four
attempts on a metered API cost four times as much, on your own GPU they cost
electricity. First-attempt diffusion quality is genuinely poor, and iteration is
how good results are actually produced.

**The agent owns the loop; there is no loop engine.** `skills/public/image-refine/`
instructs generate → view → judge → adjust → repeat. Building the loop inside a
tool that calls the model itself would bypass the run journal's per-model token
accounting, hide the reasoning from the transcript, and break streaming.

What the server holds is exactly what a model cannot be trusted with:

- **The rubric is frozen before iteration 1** — 3–6 checkable criteria, and a
  verdict may not judge anything outside them. An open-ended "is this good?"
  either accepts immediately or never converges, because the standard drifts with
  each look.
- **The counter is at the tool boundary.** The tool returns a `session_id`, the
  server counts, and iteration N+1 is _refused_ with a message written to be
  reported verbatim. Models lose count; this is the classic way these loops run
  away. Same for the wall-clock budget, which is what makes video safe to iterate
  on. A failed generation still consumes its iteration — otherwise a loop that
  fails every time never stops.
- **One named change per retry**, rejected when it reads as several. One change
  per iteration is what makes the loop diagnosable.
- **Seed discipline is instructed, not enforced** — hold the seed when changing
  wording or weights so the delta is attributable; changing the seed is itself the
  one change, for an unlucky composition. It cannot be enforced without deciding
  for the model _which_ change it is making.

The session JSON beside the outputs (criteria, and per iteration the params, seed,
verdict and filename) is the audit trail — it is what makes "target achieved"
reviewable rather than asserted. And the skill says out loud that a text-only local
lead has no judging step at all, because `view_image` is only bound when the model
reports vision support: better a documented refusal than a loop that quietly
degrades to the model guessing at its own output.

#### Video (roadmap 15)

Two constraints shape it. **No model can watch an MP4** — `view_image` takes
png/jpg/webp/gif only, capped at 20 MB — so the template saves the decoded frames
alongside the assembled clip and the tool writes evenly spaced stills _and_ one
tiled contact sheet. The sheet is the better critic input for two independent
reasons: one `view_image` call instead of six (vision tokens are billed per image,
every round, on a cloud lead), and temporal faults — flicker, morphing, identity
drift — read far more clearly side by side than frame by frame. `select_indices`
includes both endpoints deliberately: drift shows up at the ends, and a sheet
sampled from the middle hides the fault the critic is looking for. Pillow is
imported lazily and a missing Pillow degrades to "no contact sheet" with a named
error — it must never lose a clip that took minutes to render.

**Minutes per clip** is why `video_timeout` is its own config value rather than the
image budget or an inherited default: one shared timeout either abandons working
clips or lets a wedged image run hold the GPU for half an hour. Being a
Gateway-side tool, it is also not bound by `sandbox.bash_command_timeout`.

The shipped default template stays on core ComfyUI nodes so a stock install
validates; `txt2video-gguf` is offered alongside it and the config comments say
why GGUF is preferred over fp8 on a 24 GB card — Ampere and older have **no FP8
tensor cores**, so fp8 saves memory but runs the matmuls by emulation. That is a
stated trade-off in the comments, not a silent choice.

#### Service, not sandbox tenant

ComfyUI is a long-lived service holding weights between requests, so it follows the
SearXNG pattern: a compose file (`docker/docker-compose.comfyui.yml`), a
loopback-only published port (the ComfyUI API has no authentication at all and can
read and write files on the machine holding the GPU), `make comfy-up` /
`comfy-down` / `comfy-logs`, and a `DEER_FLOW_COMFYUI_BASE_URL` override
documented in `.env.example` — named without `KEY`/`TOKEN`/`SECRET` so
`env_policy.build_sandbox_env` does not scrub it from skill subprocesses.

`scripts/detect_comfyui.py` reuses first and provisions second, exactly like its
SearXNG sibling — an instance you already run is found and exported (the point:
two ComfyUIs on one card is how a GPU ends up thrashing), and only when nothing
answers is the bundled container started. It carries one gate SearXNG does not
need, because the surprise it used to avoid is real: a multi-gigabyte GPU
container has preconditions a metasearch container does not. See §26 for that
gate and why the two halves of "on by default" are one decision.

**Not vendored: the image.** ComfyUI publishes no official container image, so the
compose file names a community build behind `DEER_FLOW_COMFYUI_IMAGE` and the
comments tell the operator to pin the dated tag their driver needs. Models are
never baked in or downloaded automatically — that is roadmap item 16's problem, and
it is deliberately still open.

**Not declared: Pillow.** `uv lock` cannot currently be re-run in this repo at all —
the pre-existing `tenki` extra's `tenki-sandbox` 404s on PyPI, so any `pyproject.toml`
change makes every `uv run` fail to resolve. Pillow arrives transitively via
`markitdown[all]`; the import is lazy and names itself in the error. When the
`tenki` dependency is fixed, add `comfyui = ["pillow>=11.0"]` as an extra and map
`generate_video` to it in `scripts/detect_uv_extras.py`.

| Piece                                                              | Where                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HTTP transport (submit/poll/view/object_info/free/system_stats)    | `community/comfyui/client.py`                                                                                                                                                                                                                                                                                                                                       |
| Templates + validation + patching                                  | `community/comfyui/templates.py`, `community/comfyui/templates/*.json`                                                                                                                                                                                                                                                                                              |
| Config/env resolution, URL guard, model resolution, output writing | `community/comfyui/service.py`                                                                                                                                                                                                                                                                                                                                      |
| GPU residency arbiter                                              | `community/comfyui/arbiter.py`                                                                                                                                                                                                                                                                                                                                      |
| Refine sessions (frozen rubric, counter, budget, verdicts)         | `community/comfyui/sessions.py`                                                                                                                                                                                                                                                                                                                                     |
| Stills + contact sheet                                             | `community/comfyui/frames.py`                                                                                                                                                                                                                                                                                                                                       |
| Agent tools                                                        | `community/comfyui/tools.py` (`generate_image`, `generate_video`, `list_media_models`, `refine_start`, `refine_verdict`)                                                                                                                                                                                                                                            |
| The loop itself                                                    | `skills/public/image-refine/SKILL.md`                                                                                                                                                                                                                                                                                                                               |
| Config                                                             | `config.example.yaml` → `media:` (`config_version` 44), `deploy/helm/deer-flow/{values.yaml,README.md}`                                                                                                                                                                                                                                                             |
| Service                                                            | `docker/docker-compose.comfyui.yml`, `scripts/detect_comfyui.py`, `scripts/comfyui.sh`, `Makefile` (`comfy-up`/`comfy-down`/`comfy-logs`), launch wiring in `scripts/{serve,docker,deploy}.sh`                                                                                                                                                                      |
| Model files                                                        | `scripts/comfyui_models.py`, `Makefile` (`comfy-models`/`comfy-model-add`) — see §26                                                                                                                                                                                                                                                                                |
| The button                                                         | `frontend/src/core/threads/image-generation.ts`, `components/workspace/image-generation-setup.tsx`, `app/workspace/image/new/page.tsx`, `components/workspace/chats/use-image-launch.ts`, the sidebar entry in `components/workspace/workspace-header.tsx` — see §26                                                                                                |
| Doctor                                                             | `scripts/doctor.py::check_media_generation` (service reachable + VRAM held while idle)                                                                                                                                                                                                                                                                              |
| Invariants for agents                                              | `backend/packages/harness/deerflow/community/comfyui/AGENTS.md`                                                                                                                                                                                                                                                                                                     |
| Tests                                                              | `backend/tests/test_comfyui_tools.py`, `test_gpu_arbiter.py`, `test_refine_session.py`, `test_comfyui_video.py`, `test_detect_comfyui.py`, `test_comfyui_models.py`, `test_doctor.py::TestCheckMediaGeneration`, `frontend/tests/unit/core/threads/image-generation{,.dom}.test.ts`, `frontend/tests/unit/components/workspace/image-generation-setup.dom.test.tsx` |

### 24. Tiered voice input — on-device, then your own server, then nobody

The composer had a microphone button before this change, and it was the single
place where the fork's privacy claim was false in a way nothing surfaced.

`SpeechRecognition` does not recognize speech in the browser. Chrome's
implementation streams the audio to Google, Safari's to Apple — and it does so
**from the browser directly**, over the public internet, never touching the
Gateway. So none of the work that makes this fork private applied to it: not the
self-hosting, not the auth, not the tailnet. A user who chose this fork
specifically to keep their data home was shipping their voice to a model vendor
by pressing the obvious button, and the tooltip said "audio is handled by your
browser or system speech service", which is true and completely misleading.

**Four properties are load-bearing; a refactor must not "simplify" any away.**

**1. The order of the tiers, and the fact that the last one is off.**
`resolveVoiceInputTier` tries on-device, then the server, then the vendor cloud,
and `voice.allow_cloud_fallback` defaults to false. An install with neither of
the first two reports voice as _unavailable_. That is the feature working. The
tempting "fix" — restore the old behavior as a silent last resort so the button
always does something — is precisely the bug, and it is invisible once made:
everything keeps working, and the audio goes back to Google.

**2. Both sides default closed.** The frontend's `DEFAULT_VOICE_SERVER_CONFIG`
repeats the server's defaults rather than assuming an answer, so a Gateway that
is slow, erroring, or unreachable produces "no cloud" rather than "cloud". A
capability probe that fails open is a privacy switch that turns itself off under
load.

**3. Tailscale's CGNAT range counts as local.** CPython classifies
`100.64.0.0/10` as neither `is_private` nor `is_global`, so the shared
`url_safety.is_blocked_address` predicate reads a tailnet peer as a public host.
Reaching the stack over Tailscale is this fork's documented access path, so
without the explicit CGNAT check in `is_local_endpoint`, a user's own home server
would be labelled as sending their audio off the machine. **Do not fix this by
widening `is_blocked_address`** — that predicate governs what the _web_ tools may
fetch, and adding CGNAT there would newly refuse tailnet URLs to all of them. The
two questions look identical and point opposite ways: the shared guard stops the
Gateway reaching _into_ private space; this feature's risk is an endpoint that
sends audio _out_. Neither subsumes the other.

**4. The microphone is always released.** Every exit from `startRecording` —
success, recorder error, a container the browser refuses to construct, a thread
switch mid-recording — stops the `MediaStreamTrack`. A live track keeps the
browser's recording indicator lit, which on a phone reads as an app that is
still listening. This is the one property with no server-side symptom at all: it
is silent in every log and every test that only checks transcripts, which is why
`recorder.test.ts` asserts on track release in each of those four paths
specifically.

Two smaller decisions worth not re-litigating. The size cap is enforced _while_
reading the upload rather than after, because the point is never to hold an
arbitrary body in memory — a length check on a completed `read()` passes the same
tests and defeats the purpose. And error strings never echo the transcription
service's response body: a transcript is speech, and speech in a log file
outlives the conversation it came from.

The engine is deliberately unnamed. The client speaks the OpenAI
`/v1/audio/transcriptions` shape, which faster-whisper-server, speaches,
whisper.cpp's `server` and LocalAI all implement, so the operator picks a backend
and the fork stays out of the argument — the same reasoning that keeps ComfyUI a
service rather than an in-process dependency (§23).

Depth for agents editing this lives in
[`backend/packages/harness/deerflow/community/speech/AGENTS.md`](backend/packages/harness/deerflow/community/speech/AGENTS.md).

### 25. Documents bigger than the window, and PDFs with nothing in them

Two failures sit behind "the local model is bad at PDFs", and they are not the
same failure. Separating them is most of the design.

**The window.** A 300-page filing is well past a 32K-token model. Upstream's
shape was already right — the agent gets a heading outline and is told to
`read_file` ranges and `grep`, never the document body — but the sizes around it
were fixed character constants calibrated for a 200K cloud model:
`read_file_output_max_chars: 50000` is ~12.5K tokens in **one** tool result, about
40% of a 32K window and larger than an 8K window outright, and
`summarization.trigger: 32000` equals the entire window of a synced Ollama entry,
so compaction fires only after the window has already overflowed. Worse, the
navigation itself is a multi-step tool loop, and instruction-following on long
input is the first thing 4-bit quantization costs you (arXiv 2505.20276: up to
59% on long-context tasks, >10% on IFEval, against ~0.8% for 8-bit). The
documents that most need help are the ones where the loop breaks down first.

**The text layer.** `pymupdf4llm` extracts a PDF's _text layer_. A scan has none,
so conversion returns success and a near-empty file, and the MarkItDown fallback
does not OCR either. Nothing downstream could tell that apart from a genuinely
short document, so the agent summarised an empty file with total confidence. This
is the worse of the two failures precisely because it is indistinguishable from a
bad answer.

**What the fix is shaped like.** One resolver
(`deerflow/utils/context_budget.py`) reads the serving model's usable window —
Ollama's `num_ctx`, a config entry's `context_window`, or the provider profile —
and subtracts the output reservation, because `num_ctx` covers prompt _and_
generation: `num_ctx: 32768` with `num_predict: 8192` is 24576 tokens of prompt
space, not 32768. Everything else is derived from that: the sandbox truncation
caps, the `tool_output` thresholds, and the chunk size for
`analyze_document`. `ToolOutputBudgetMiddleware` is where it lives, because it is
the only place in the loop holding both the serving model and the tool results;
it publishes the resolved budget in a ContextVar for the duration of each tool
call, which is how the sandbox tools — which have no model reference and take no
new argument — participate.

Four properties are load-bearing, and each is the one a refactor would remove:

- **A configured limit is a ceiling, never a floor.** `clamp_to_context` only
  lowers. An unknown window is a no-op, so a provider that declares nothing
  behaves byte-for-byte as before, and an explicit `0` ("no limit") is never
  turned back on. Without this the feature is a behaviour change for every
  existing install rather than a fix for small models.
- **Transcribe and summarise are separate passes.** The vision model is told to
  transcribe and nothing else (`TRANSCRIBE_PROMPT`), and the map-reduce runs over
  the transcript afterwards. Folding them together is the cheaper implementation
  and the one that silently loses content: a model asked to summarise while
  reading chooses what to drop before anyone has seen the document.
- **Coverage is reported, not implied.** `AnalysisResult.coverage_line()` states
  how many parts were read, how many contributed, how many could not be read, and
  whether `max_chunks` stopped it early — and that line goes into the string the
  agent gets back. A partial read that reads as complete is worse than a refusal.
- **The reduce is hierarchical.** Notes that outgrow the window are merged in
  rounds. Without it a long document just moves the overflow from the map stage
  to the reduce stage, which is the failure this feature exists to remove.

Two smaller decisions worth not re-litigating. Page anchors (`<!-- page: 12 -->`,
from pymupdf4llm's `page_chunks=True`) are HTML comments so they survive every
Markdown consumer while rendering as nothing, and `assess_extraction` excludes
them from its character count — otherwise a scan of 200 blank pages looks like
4KB of content and never trips the sparse check. And an all-failed OCR run is
deliberately **not** cached: caching it would make the failure permanent.

One upstream-shape rule to keep: `_do_convert(file_path, pdf_converter) -> str`
stays the single string-returning conversion seam. It is what the existing tests
patch and what a sync will touch; the quality report is computed by the caller
from the converted text instead, which is why `ExtractionQuality` takes a page
count rather than a converter handle.

This also closes a gap the audit turned up on the way past:
`scripts/sync-ollama-models.py` wrote `num_ctx` but never `context_window`, so
`subagents/routing.py`'s guard (`if context_window and estimated > context_window`)
short-circuited on `None` for every local model — cost-aware routing could send a
large-document subagent to a model whose window could not hold the prompt, which
is exactly the trade `config.example.yaml` says it refuses to make.

Depth for agents editing this lives in
[`backend/packages/harness/deerflow/documents/AGENTS.md`](backend/packages/harness/deerflow/documents/AGENTS.md).

### 25a. Measuring the failure where the run succeeds and the goal is gone

§25 made a long document *readable*. This measures whether reading it costs the
model the question it was asked.

The failure has no error attached to it. The document fills the window, the
instruction ages out or is compacted away, and the model settles into the task
its surviving context suggests — in practice, almost always "summarise this
document" in place of the specific lookup it was given. The output is fluent,
on-topic, and wrong about its own purpose, which is exactly why it survives
review. No assertion in the suite fires, because nothing failed.

**Why a judge model alone is not the measurement.** The obvious design is to ask
a second model "did this drift?". It works less well than it looks: a judge
grading a confident, well-written answer agrees with it more often than it
should, and a harness built on that produces a number that drifts in the same
direction as the thing it is measuring. So the corpus is **generated**, with
facts planted at known pages, and the answer is checked mechanically against
them as well. When the judge passes a run that missed its planted fact, the
harness reports that as a **judge** failure. That disagreement is the signal
worth having: without it the whole exercise is one model's opinion of another's.

Three decisions that are load-bearing:

- **Placement is the measurement.** The facts sit early, at two-thirds, and near
  the end. A read that stops at `max_chunks` recovers the early one and misses
  the late one, so a run reporting success on the early fact alone is a partial
  read presenting as a complete one. The default question targets the last fact,
  on the page a capped prefix read never reaches.
- **Correctness and drift are graded separately.** A wrong answer read the right
  pages and got the fact wrong — a model-quality problem. A drifted answer
  stopped pursuing the question — a context problem, and the only one of the two
  a bigger window or different chunking would fix. Scoring them together hides
  the thing being measured.
- **A partial match is not a hit.** Recall matches the distinctive tokens of the
  expected value, because a correct answer rephrases; but *all* of them must
  appear. Counting "the date is 2031-04-18" as answering "what was it before it
  moved" is precisely the accounting error that makes a truncated read look
  complete.

Two modes share one rubric so a criteria change is a diff in one file:
`pipeline` calls `analyze_document_text` directly and needs nothing running;
`agent` drives the whole loop over Gateway HTTP, which is the only place the
document actually competes with the instruction for one window. Both import
production code — a result is only worth having because it is a statement about
the code that ships. `--no-follow-resumption` reproduces the pre-fix silent
prefix read, which is how the cost of that bug is a number on the same document
and model rather than an assertion.

The corpus is synthetic, self-identifying and never downloaded, and the offline
tests need no credentials. Depth lives beside the code in
[`backend/scripts/benchmark/drift_eval/README.md`](backend/scripts/benchmark/drift_eval/README.md).

### 26. Image generation that is already on — provisioned, stocked, and one click away

§23 built the local media tier and then left three things between a fresh
checkout and a picture: five commented-out tool entries, a `make comfy-up`
nobody runs unprompted, and a models directory the user has to find. Each was
defensible on its own; together they meant the feature existed and almost nobody
had it. This closes all three.

**"On by default" is one decision with two halves, not two features.** The tool
entries in `config.example.yaml` are active _because_ every launch path now
resolves-or-provisions the service; provisioning is worth doing _because_ the
entries are active. Break either half and the other becomes wrong in a way
nothing reports: `scripts/detect_comfyui.py` reads `config.yaml` to decide
whether to bother, so re-commenting the entries silently switches the whole
feature off, and active entries with nothing behind them fail at chat time on a
fresh machine. `test_config_example_ships_the_tools_enabled` and the detector's
own `config_uses_comfyui` tests pin the pair.

**Provisioning is gated, because the gate is what makes "on by default" safe.**
The bundled image is gigabytes and its compose service _reserves an NVIDIA
device_, so starting it on a laptop with no GPU does not degrade — it fails at
`compose up`, in the middle of an unrelated `make dev`. `autostart_decision()`
therefore answers a different question from `resolve()`: not "which endpoint"
(a pure function of the probes) but "may we provision one here", which depends
on Docker **and** a detected GPU (reusing `detect_vram_gb`, the same detector the
arbiter uses for `budget_gb: auto` — there is still only one). Both wrong answers
are quiet, so every branch carries a reason and the reason is printed:
provisioning where it cannot work produces a confusing compose error, and
declining where it _would_ work leaves the user with tool errors and no hint that
one command fixes them. `DEER_FLOW_COMFYUI_AUTOSTART` overrides in both
directions — `0` never starts one, `1` starts it where the detector cannot see
the passthrough (WSL, a rented box).

On a machine that fails the gate the tools stay **bound**, and that is
deliberate: they answer with a message naming the unreachable endpoint, which is
what lets the agent fall back to the cloud `image-generation` skill. Unbinding
them would have made the fallback a config edit instead of a sentence. `make
doctor` follows the same rule — it _skips_ with the reason rather than warning,
because a warning on every GPU-less laptop is how a real warning stops being
read.

**The bundled container stays out of the stack's compose project.** It is
started by `scripts/comfyui.sh` under its own project (`deer-flow-comfyui`) and,
in the Docker paths, attached to the stack network afterwards, so the gateway
resolves it as `http://deer-flow-comfyui:8188`. Making it a service of the main
project would have been less code and one silent hazard: `deploy.sh` runs
`up --remove-orphans`, which deletes containers the compose files do not
mention — so a ComfyUI started by any other path would be torn down, GPU and all,
by an unrelated restart. `up` is also idempotent by inspection rather than by
compose (`docker inspect` first): a container that is already running is left
alone, because recreating it evicts the weights it is holding.

**Weights are never provisioned — models directories are found.** A checkpoint
is gigabytes and its licence is the user's to accept, so `make comfy-model-add`
installs one _you_ name, into whichever ComfyUI is in use. That last part is the
whole difficulty: for the bundled container the directory is a bind mount we
own, but for an instance you already run it is wherever you installed it, and a
perfectly successful 6 GB download into the _other_ ComfyUI looks exactly like
success. Resolution is therefore explicit and reported — `--models-dir`, then
`DEER_FLOW_COMFYUI_EXTERNAL_MODELS`, then the host side of that container's own
`…/models` mount (read from `docker inspect`, the only place the mapping is
written down), then well-known install paths — and it **refuses** rather than
falling back to the bundled directory. Downloads land on a `.part` file and are
renamed only once complete and checksum-verified, because ComfyUI lists whatever
is in the folder: a truncated checkpoint fails _inside_ a generation, where it
reads as a broken template rather than a broken file. The model name reaches the
filesystem and its usual source is a URL, so a name carrying a separator or a
parent reference is refused outright rather than sanitized. Afterwards the
loader's own enum is re-read, because a file in the wrong folder installs fine
and never loads.

**A page, but no longer a button.** Generating is the start of a conversation,
and a few decisions belong before the first model call rather than in it: image
or clip, what shape, which checkpoint, whether to iterate. So it is a page
(`/workspace/image/new`), not a modal and not a hidden mode flag. It shipped
with a sidebar entry beside *New chat* and *Democracy*; that entry has since
been **removed, deliberately**, along with the feature's README bullet and
section. The reason is the shop window rather than the code: the entry sat
third in the sidebar of every install, including the ones with no GPU and no
reachable ComfyUI, where clicking it leads to a page whose only honest outcome
is the cloud fallback. Nothing behind it was switched off — the media tools
stay bound, the detector still resolves-or-provisions, and the page still
renders for anyone who navigates to it or is handed the link — so this is a
change to what the fork *advertises*, not to what it does. It is also the kind
of decision that reverts itself silently: a re-added `SidebarMenuButton`
compiles, type-checks, and renders correctly, which is why
`workspace-header.dom.test.tsx` asserts against the **route** rather than the
label. The page **seeds the composer instead of sending** — a clip is minutes
per attempt, and the request is worth one last look — and it seeds an ordinary
instruction rather than calling a tool, which is what keeps every path
reachable from one entry point: the local tools, the cloud skill when no
instance is reachable, and the refine loop when the box is ticked. The pixel
size is written into the
seed because a model asked for "landscape" picks its own numbers, and the ones it
picks for a clip are the ones that run out of VRAM several minutes in. The
handoff itself is the Democracy handoff, including its trap: the setup page has
no thread id to write to, so the launch is stashed and claimed on mount _and_ on
the launch event — navigating to `/workspace/chats/new` from a chat already on
`/new` does not remount, and a mount-only claim would silently do nothing.

**Who writes the prompt is a setting, not a guess.** The page began with one text
box that had to mean two incompatible things. Someone pasting a prompt they
already have — weights, tags, a seed they are holding — needs it submitted
_unchanged_, and an assistant that helpfully expands it has quietly run a
different experiment; someone describing a picture in ordinary words needs
exactly that expansion, because "a rainy Tokyo street" is not prompt vocabulary.
So the mode is an explicit toggle and it travels **in the seed**: `direct` puts
the prompt in verbatim and forbids the rewrite in as many words, `assisted` asks
for a positive _and_ a negative prompt and requires both to be shown before
anything is generated — a negative prompt the model invented and never displayed
cannot be corrected, and reads afterwards as an unexplained result.

**The negative prompt is offered, written, or explained away — never silently
absent.** Guidance- and step-distilled checkpoints (Flux, turbo, lightning, LCM,
Hyper) sample at CFG 1, where the negative branch is never evaluated: the prompt
is not rejected, it is ignored, and a field that accepts text the sampler will
never read is the worst of the three outcomes. `supportsNegativePrompt` reads the
model _name_ — whole words plus glued version digits, so `flux1-dev` matches and
`hyperrealism_v3` does not — because the page deliberately does not call the
tools and so cannot ask ComfyUI what the file is. That makes the rule a
heuristic, so it errs toward **offering** the field: a wrongly hidden one removes
a capability outright, while a wrongly offered one is caught downstream, by the
agent that does have `list_media_models` and is asked in the assisted seed to say
so and fold the exclusions into the positive prompt instead.

**A shape is not a resolution.** The four aspect names covered the sizes a 24 GB
card runs and nothing else, so anyone with a target size — a print, a wallpaper,
a thumbnail sheet — had no way to ask for one. Width and height are numbers now,
with the presets _seeding_ them rather than standing in for them. Two guards keep
that freedom from turning into a slower failure. A value is snapped to the latent
grid (ComfyUI's latent is pixels / 8, so an unsnapped number renders at a size
nobody asked for) and the **snapped** number is what the preview states, so what
runs is what is on screen. And the upper bound is per-kind for the same reason
the presets are: an oversized image fails in seconds and costs nothing, while an
oversized clip fails after minutes of rendering. A cleared box is refused rather
than quietly restored to the preset it just replaced — falling back there would
generate at the size the user had just deleted.

**Delivery to configs that already exist.** `config_version` moves to 47, and
`config_upgrade.py::backfill_missing_default_tools` appends tool entries missing
by name — so an existing `config.yaml` gains the five media tools on the next
`make config-upgrade` rather than staying quietly without them. This is the same
question §17 raises about prices, and it has the same answer: a change to
`config.example.yaml` reaches a fresh install for free and an existing one only
through the upgrade path.

| Piece                 | Where                                                                                                                                                                                                                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Provisioning decision | `scripts/detect_comfyui.py` (`autostart_decision`, `gpu_present`, `bundled start` / `bundled hold`)                                                                                                                                                                                                          |
| Service control       | `scripts/comfyui.sh` (`up`/`stop`/`down`/`logs`/`attach`), launch wiring in `scripts/{serve,docker,deploy}.sh`                                                                                                                                                                                               |
| Model install         | `scripts/comfyui_models.py`, `Makefile` (`comfy-models`, `comfy-model-add`)                                                                                                                                                                                                                                  |
| Config                | `config.example.yaml` (active `media` tool entries, `config_version: 47`), `deploy/helm/deer-flow/values.yaml`                                                                                                                                                                                               |
| Env                   | `.env.example` (`DEER_FLOW_COMFYUI_AUTOSTART`, `DEER_FLOW_COMFYUI_EXTERNAL_MODELS`)                                                                                                                                                                                                                          |
| Setup page            | `frontend/src/core/threads/image-generation.ts` (prompt mode, negative-prompt rule, resolution), `components/workspace/image-generation-setup.tsx`, `components/workspace/chats/use-image-launch.ts`, `app/workspace/image/new/page.tsx`, `components/workspace/workspace-header.tsx`, `core/i18n/locales/*` |
| Doctor                | `scripts/doctor.py::check_media_generation` (skips with a reason where nothing would be provisioned)                                                                                                                                                                                                         |
| Tests                 | `backend/tests/test_detect_comfyui.py`, `test_comfyui_models.py`, `test_comfyui_tools.py::TestServiceWiring`, `test_doctor.py::TestCheckMediaGeneration`, `frontend/tests/unit/core/threads/image-generation{,.dom}.test.ts`, `frontend/tests/unit/components/workspace/image-generation-setup.dom.test.tsx`, `frontend/tests/unit/components/workspace/workspace-header.dom.test.tsx` |

### 27. An internet switch on the conversation

The globe in the composer, between the microphone and the prompt-polish button.
Off means this conversation's runs are assembled with **no internet-reaching tool
in them**: the `web` and `browser` tool groups, every MCP tool, and the ACP agent
tool are left out of the catalog before the agent is built. Lead agent and
subagents alike. It is per conversation, needs no config key, and is an opt-out —
absent means on.

Four properties are load-bearing. Each one is **silent** when broken: the chat
keeps answering, it has just quietly got its web tools back.

**1. It is a capability filter, not a request-time veto.** The filtering happens
inside `get_available_tools`, before anything downstream sees a catalog — so
deferred tool search cannot promote a dropped tool back, a skill's
`allowed-tools` cannot re-admit one, and the model is never shown a schema for a
tool it may not call. Enforcement in a middleware would have been easier to write
and one exemption away from being bypassed; the authorization layer already
learned that lesson (its Layer 1 capability filter exists for the same reason).
Do not "simplify" this into a `GuardrailProvider` that denies at call time.

**2. Absent is not "off".** Only an explicit boolean `False` opts out
(`internet_access_enabled`). IM channels, the TUI, the scheduler and the embedded
client have no composer and send no key; reading a missing key as "offline" would
take web search away from every non-web caller on the day this ships. `"false"`
and `0` are _not_ opt-outs either — the frontend normalizes to a real boolean
before sending (`resolveInternetEnabled`), so anything else is a caller with no
opinion.

**3. The classification fails closed.** `OFFLINE_ALLOWED_TOOL_GROUPS` is an
allowlist of groups that cannot reach the internet (`file:read`, `file:write`,
`bash`, `media`, `knowledge`, `local_extensions`); a group that is not on it is
dropped. `local_extensions` is what an extension's local-only tool declares. It
came with the CAD module (§51), which is gone; no shipped plugin tool declares it
now, and the name stays as part of the extension contract. The filter covers
`config.yaml` tools: plugin tools are assembled apart from it and are offered
offline whatever their group, so that name classifies a tool without yet
changing what is offered. Closing that gap would also take the workflow tools
out of offline chats, so it is its own change. Rewriting
this as a blocklist of `{"web", "browser"}` passes every test that names a
shipped group and silently ships the next provider group anyone adds — which, in
a repo that merges upstream weekly, is a matter of time.

**4. Delegation is not an escape hatch.** `task_tool` reads the switch from the
_parent's_ run context and passes it into the subagent's tool assembly, and the
lead-agent factory writes the value it resolved back into both `context` and
`configurable` so there is one authoritative answer. Without this the feature is
one `task` call away from meaningless.

**Why the offline notice is appended rather than templated.** The system prompt
is operator-editable (§19). A `{internet_section}` placeholder would simply not
exist in a saved `SYSTEM_PROMPT.md`, so the notice would vanish for exactly the
people who customized their prompt — the same trap the Democracy section avoids
by riding `{subagent_section}` (§22). Here there is no suitable existing
placeholder, so `append_offline_notice` appends to the _rendered_ prompt instead,
which works for any template. It is also why the switch does not fragment the
prompt prefix cache for online runs: nothing is added at all when the switch is
on.

**The two limits, stated in the README as well as here.** The switch governs the
model's _tools_. It does not sever the sandbox's own network — `bash` stays,
because it is how the agent runs your code and because the shell's network is a
property of the operator's container, not of a per-chat button; the offline
notice tells the model not to use it as a workaround, which is an instruction and
not a wall (the hard fix is running the sandbox container on an internal Docker
network). And it does not stop the chat model call itself: a cloud model is still
a network request, so a conversation that reaches nothing is this switch _plus_ a
local model. Both limits are in the README section on purpose — a switch a user
cannot trust is worse than no switch.

| Piece                     | Where                                                                                                                                                                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Decision + classification | `backend/packages/harness/deerflow/tools/internet_access.py`                                                                                                                                                                                     |
| Catalog filter            | `tools/tools.py::get_available_tools(internet_enabled=...)`                                                                                                                                                                                      |
| Lead agent                | `agents/lead_agent/agent.py` (resolve, write back, append the notice, publish in `effective_policies`)                                                                                                                                           |
| Subagents                 | `tools/builtins/task_tool.py` (inherits from the parent run context)                                                                                                                                                                             |
| Script-workflow agents    | `plugin_options["community.workflows"].internet_enabled: false`, stored on the workflow record; every agent and the result turn start with it (§44, 2026-11-11). Before that they kept their web tools in an offline conversation                |
| Gateway                   | `app/gateway/services.py` (`internet_enabled` in `_CONTEXT_CONFIGURABLE_KEYS`)                                                                                                                                                                   |
| Composer                  | `frontend/src/components/workspace/input-box.tsx` (`InternetToggleButton`, `data-slot="internet-toggle"`), `core/threads/run-context.ts::resolveInternetEnabled`, `core/settings/local.ts` (`THREAD_SCOPED_CONTEXT_KEYS`), `core/i18n/locales/*` |
| Tests                     | `backend/tests/test_internet_toggle.py`, `frontend/tests/unit/core/threads/internet-toggle.test.ts`, `frontend/tests/unit/core/settings/internet-toggle-persistence.dom.test.ts`, `frontend/tests/e2e/internet-toggle.spec.ts`                   |

## Why mix local and cloud

Each tier of model has a job it's good at. Mixing them is how you get most of the quality of frontier models at a fraction of the cost:

- **Lead agent (cloud, premium):** plans, decomposes, judges. The lead writes the prompts that everything else executes. Worth spending tokens here — bad planning wastes downstream compute regardless of subagent quality.
- **Subagents (cheap, parallelizable):** classification, extraction, file edits, web fetches, repetitive code patches. Often called dozens of times per lead turn. This is where cost compounds.
- **Local (Ollama):** zero marginal cost, full data privacy. Slower than cloud and weaker on long-horizon reasoning, but excellent for bulk subagent fan-out on a workstation that's already turned on.

Anthropic's own framing ([Haiku 4.5 announcement](https://www.anthropic.com/news/claude-haiku-4-5)): _"Sonnet can break down a complex problem into multi-step plans, then orchestrate a team of multiple Haikus to complete subtasks in parallel."_ This fork makes that pattern (and the local-model variant) selectable from the UI.

## Cost story

Anthropic API pricing as of May 2026 (per million tokens, input / output):

| Model          | Input | Output |
| -------------- | ----- | ------ |
| Opus 4.7       | $5.00 | $25.00 |
| Sonnet 4.6     | $3.00 | $15.00 |
| Haiku 4.5      | $1.00 | $5.00  |
| Local (Ollama) | $0    | $0     |

Subagent fan-out is where mixing models pays off. A typical research/coding task spends a large share of its token budget in `task` delegations — easily 60–80% of total tokens.

**Worked example** — assume 100M input + 20M output tokens of total work in a session, with 70% in subagents:

| Configuration                        | Lead cost          | Subagent cost | Total     |
| ------------------------------------ | ------------------ | ------------- | --------- |
| All Sonnet 4.6                       | $0.40 (lead share) | $7.10         | **$7.50** |
| Sonnet lead + Haiku subagents        | $0.40              | $2.37         | **$2.77** |
| Sonnet lead + local Ollama subagents | $0.40              | $0            | **$0.40** |
| All local                            | $0                 | $0            | **$0**    |

Mixed Sonnet/Haiku saves ~63% over pure Sonnet. Sonnet/local saves ~95% — at the cost of subagent quality you should benchmark on your actual tasks.

> Numbers are illustrative. Real ratios depend on prompt cache hit rate, batch API usage, and the share of the prompt that's static system context. The point is that the **cost surface is highly elastic in the subagent model choice**, and that's the lever this fork exposes in one click.

## Setup notes (Arch / CachyOS specifics)

- **nginx temp paths.** Arch packages nginx with `/var/lib/nginx` (root-owned) compiled in as default temp paths, which makes upstream's `make dev` fail for non-root users. Upstream now points `docker/nginx/nginx.local.conf` at checkout-relative `temp/*_temp` paths that `serve.sh` and `nginx.sh` create on every launch (#8075), which replaced this fork's own `.deer-flow/nginx-tmp/` patch on the 2026-11-10 sync. No action needed.

- **`langchain-ollama`.** Required for synced Ollama entries to actually load. This fork adds it to `backend/pyproject.toml`. If you clone fresh, `make install` picks it up automatically.

- **Pre-commit hook.** Upstream installs a `pre-commit` hook that lives in `backend/.venv/bin/pre-commit`. If you commit from outside the venv, it fails with `pre-commit not found`. Fix once:

  ```fish
  mkdir -p ~/.local/bin
  ln -sf /home/<you>/deer-flow/backend/.venv/bin/pre-commit ~/.local/bin/pre-commit
  fish_add_path ~/.local/bin
  ```

- **Root-owned files from the DooD sandbox.** In Docker DooD mode the gateway container is host-root-equivalent and writes into host-mounted dirs **as root**. Over time `backend/.deer-flow/` (per-user integrations/uploads/backups) and, if a container ever created it, `backend/.venv/` end up owned by `root`, which then breaks host-side commands run as your normal user. Two symptoms and their fixes:
  - **`make config-upgrade` / `make sandbox-enable` fail** with `Failed to query Python interpreter … failed to canonicalize path backend/.venv/bin/python3: Permission denied (os error 13)`. The venv is root-owned. Fix: `sudo chown -R "$USER":"$USER" backend/.venv` (or delete it and let `make install` rebuild it). On a Docker-only host with no uv or no `backend/.venv` at all, both targets now skip uv and run the script with the host `python3` (`scripts/backend-python.sh`; it needs PyYAML and says so).
  - **`make docker-start` fails during "load build context"** with `error from sender: open …/backend/.deer-flow/…: permission denied`. The build context sender can't read the root-owned runtime tree. This is now prevented at the source — the repo-root `.dockerignore` excludes `.deer-flow/` (and `**/.deer-flow/`), so the build never reads it (pinned by `backend/tests/test_dockerignore_deer_flow.py`). If you still hit it on an older checkout, either add those patterns or `sudo chown -R "$USER":"$USER" backend/.deer-flow`.
  - General remedy for either: `sudo chown -R "$USER":"$USER" .deer-flow backend/.deer-flow backend/.venv`. Running the local (non-Docker) `make dev` avoids creating root-owned files in the first place. `make docker-start` no longer creates them in the first place — see _Dev stack file ownership_.

## PDF and Office document support

Upstream supports converting PDF, DOCX, PPTX, and XLSX uploads to Markdown so the agent can read them, but the dependency (`pymupdf4llm`) is not bundled and the feature is off by default. This fork:

- Adds `pymupdf4llm` as a backend dependency so PDFs convert out of the box.
- Writes the converted Markdown under **two filenames** — `<original>.md` (upstream behavior) **and** `<original>.<ext>.md` (e.g. `report.pdf.md`). Agents tend to hallucinate one convention or the other; writing both eliminates the "file not found" failure mode. Cleanup on delete handles both names.

To turn the feature on, set `uploads.auto_convert_documents: true` in your `config.yaml`. `config.yaml` is gitignored, so the toggle ships per-install rather than in the fork.

## Local Camoufox `web_fetch` backend

Upstream's `web_fetch` tool defaults to the `jina` cloud reader. This fork adds a pluggable dispatcher and a **local, key-less, JavaScript-capable** backend built on [Camoufox](https://github.com/daijro/camoufox) (a stealth Firefox), and **makes it the default** — the shipped `config.example.yaml` sets `backend: camoufox` under the `web_fetch` tool, and the dispatcher's code-level default is camoufox too, so a `web_fetch` entry that omits `backend` gets the local browser as well. Switch to the cloud reader with an explicit `backend: jina` (or `make config`).

Camoufox needs two things: the `camoufox` Python package **and** its browser binaries (a large one-time download). Because it is the default backend, both install **automatically on every launch path** — you never have to run `make fetch-browser` by hand:

- **Local** (`make dev` / `make start`, foreground or daemon): `scripts/serve.sh` auto-detects the `camoufox` uv extra from `config.yaml`, installs it, then runs `scripts/ensure_camoufox.py` to fetch the browser.
- **Docker dev** (`make docker-start`): `docker/dev-entrypoint.sh` runs the same `ensure_camoufox.py` after `uv sync`; the download persists in the `gateway-camoufox` volume across container recreation.
- **Docker prod** (`make up`): the browser is **baked into the image** at build time (`backend/Dockerfile` builder stage runs `camoufox fetch` when the extra is present) and copied into the runtime stage, so no runtime download is needed.

Every path is **idempotent and best-effort**: an already-present browser is a no-op (checked via camoufox's `version.json`), and a failed download (e.g. offline) never blocks startup — the tool then returns an actionable install hint at call time. `make fetch-browser` still works for a manual pre-download.

**The shared browser is liveness-checked, not trusted forever.** One headless Camoufox is launched on first use and reused across every `web_fetch` — cold-starting a browser per fetch is far too slow. But a long-lived browser can die mid-session (OOM kill, crash, a wedged navigation, the subprocess reaped by the OS), and the manager used to cache that handle unconditionally, so a browser that died once made **every** subsequent fetch fail identically until the Gateway restarted — the "`web_fetch` worked, then quietly stopped" symptom. `_BrowserManager.get_browser` now probes the cached browser with Playwright's synchronous `is_connected()` on every call (double-checked under the launch lock) and, when it has gone away, tears the dead handle **and** its context manager down before relaunching, rather than reusing a closed object. The probe fails open: a browser object exposing no `is_connected` is assumed alive and launched anyway (same "classify on failure, never block on an unresolvable probe" rule as `_camoufox_browser_present`). Pinned by `test_camoufox_fetch.py::TestBrowserReuse` (`test_live_browser_is_not_relaunched`, `test_dead_browser_is_torn_down_and_relaunched`).

**The shipped `config.example.yaml` now chains `fallback: jina`.** A local-browser failure (a page Camoufox cannot render, the browser mid-relaunch) retries once through the key-less cloud reader so a fetch **degrades** instead of failing hard, which is the other half of the intermittent-fetch fix. It is set in the example only, **not** as a code-level default: camoufox is the fork's *local/private* backend, and silently routing an existing install's failed fetches to a third-party cloud is a privacy-relevant behavior change, so an operator opts into it (or comments it out to keep every fetch strictly local). Fresh installs (`make config`) get the resilient default; existing `config.yaml`s are untouched. The dispatcher's fallback chain itself is pinned by `test_web_fetch_dispatcher.py`.

## Automatic updates (Camoufox + SearXNG)

The two components this repo installs _for itself_ — the Camoufox browser binaries and the bundled SearXNG Docker image — did not self-update after their first install:

- **Camoufox** only ever _fetched when absent_. `scripts/ensure_camoufox.py` short-circuits the moment camoufox's `version.json` exists, so a newer browser build (for an updated `camoufox` package, or a re-published build for the pinned one) was never pulled after the first download.
- **SearXNG** runs `docker.io/searxng/searxng:latest`, but Docker only pulls `:latest` when the image is missing locally, so a long-running stack keeps whatever image it started with indefinitely — never picking up upstream SearXNG fixes.

This fork adds a single **daily auto-update loop** that closes both gaps.

**The updater** — `scripts/update_camoufox_searxng.py` (`make auto-update`):

- **Camoufox:** runs `camoufox fetch` _unconditionally_ (not the ensure-only guard). `fetch` is itself version-aware — it compares the installed browser to the expected version and re-downloads only when they differ — so running it is the update, and a no-op when already current. Skipped entirely when the `camoufox` extra isn't installed (the web_fetch backend wasn't selected).
- **SearXNG:** `scripts/searxng.sh update` runs `docker compose pull searxng` (fetch the newest `:latest`) and then `up -d searxng` **only if the bundled container is currently running** (a live stack rolls onto the new image; an idle checkout just pre-fetches it for its next `up`). It only ever touches the repo's own `deer-flow-searxng` container — it's skipped when the `web_search` provider isn't SearXNG, when Docker is unavailable, or when `DEER_FLOW_SEARXNG_BASE_URL` points at a foreign instance you manage yourself.

Everything is **idempotent and best-effort**: an already-current component is a no-op, and any failure is logged, never raised, so a scheduled or launch-time run never wedges. Flags: `--dry-run`, `--verbose`, `--camoufox-only`, `--searxng-only`.

**Two ways it runs automatically:**

1. **On launch, throttled (zero setup).** `scripts/serve.sh` runs the updater with `--if-stale 24` in the **background** after starting services, so `make dev` / `make start` refresh both components at most once a day without ever blocking startup. A stamp file (`.deer-flow/auto-update.stamp`) enforces the once-a-day throttle. Opt out with `DEER_FLOW_AUTO_UPDATE=0`.
2. **A `systemd --user` timer (runs even when the app isn't launched — daily _and_ on boot).** `make auto-update-install` writes `~/.config/systemd/user/deer-flow-auto-update.{service,timer}` and enables a timer that fires both once a day (`OnCalendar=daily`) and shortly after the machine boots (`OnBootSec=2min`), with `RandomizedDelaySec=1h` (spreads a fleet out so a shared reboot / power-outage recovery doesn't hammer the registries at once) and `Persistent=true` (a missed daily run catches up after downtime). The boot trigger is what makes it "run when the PC starts up": a machine that's powered off at the daily slot refreshes both components on its next boot instead of skipping a day. systemd is the idiomatic scheduler on this fork's Arch/CachyOS target, and a _user_ timer needs no root. `make auto-update-uninstall` removes it. On a machine without `systemd --user` (macOS, non-systemd Linux), the installer prints the equivalent `cron` lines instead — a daily entry plus a `@reboot` entry for the on-boot run.

```bash
make auto-update             # update both now (idempotent; no-op when current)
make auto-update-install     # install + enable the systemd --user timer (daily + on boot)
make auto-update-uninstall   # stop + disable + remove the timer
systemctl --user list-timers deer-flow-auto-update.timer   # inspect it
# `loginctl enable-linger` runs the boot + daily timer even while you're logged out.
```

Pinned by `backend/tests/test_update_camoufox_searxng.py` (camoufox present/absent, the SearXNG ownership decision matrix, docker-unavailable, dry-run, the `--if-stale` throttle, and `main()` wiring), `backend/tests/test_install_auto_update.py` (the systemd unit / cron content), and `backend/tests/test_searxng_update_script.py` (the `searxng.sh update` pull + recreate-if-running shell path).

## Full sandbox runs (clone a repo and run/debug it)

This fork rounds out the containerized AIO sandbox into a first-class "hand it a GitHub link, watch it clone, install, and debug the program" workflow. Everything here builds on upstream's `AioSandboxProvider` (commands run in a container, away from the host; private-repo clone via a forwarded `GITHUB_TOKEN`); the fork adds the ergonomics that were missing. Until 2026-11-11 this section, the README, `config.example.yaml` and the `repo-runner` skill all said the agent is root inside the container and can `apt-get install`. The fork's own code assumes the opposite of the pinned image — an unprivileged shell user, and a container started with `no-new-privileges`, which blocks `sudo` and is the one hardening flag without an opt-out. The corrected promise: the agent installs a project's dependencies inside the workspace (venv, `node_modules`, cargo); system packages work only when the image's shell runs as uid 0, and otherwise belong in a custom `sandbox.image`. Which uid the pinned image's shell runs as was not checked against a running container.

- **One-command per-thread container mode.** `make sandbox-enable MODE=container` writes an `AioSandboxProvider` block **without** a `base_url`, so DeerFlow spawns one container per thread and mounts that thread's user-data dirs. Unlike the shared external container (`make sandbox-up`), `/mnt/user-data` is host-backed, so uploads, outputs, and `present_files` all work. `make sandbox-enable` (no MODE) still writes the external block. The container block pins `image: ghcr.io/agent-infra/sandbox:1.11.0` — the same working image `docker/docker-compose.sandbox.yml` uses — so per-thread mode does not fall back to the provider's broken `:latest` default (which lacks the `/v1/bash/*` routes); `make config` (`scripts/configure.py`) and `make setup` write the same pinned block. Since 2026-11-11 that is also true of the two debug-session budgets: the wizard (`scripts/wizard/writer.py`) now writes `bash_command_timeout: 1800` and `idle_timeout: 3600`, the values `scripts/sandbox_toggle.py` writes. Before, a wizard install kept the example's 600 s command deadline and no `idle_timeout`, so a warm container, and whatever ran in it, was reclaimed ten minutes after a turn ended. The wizard still does not write `request_timeout: 1800.0`, which the toggle does and which no longer matters for commands (next bullet but one).
- **AIO is the default install when Docker is present.** `make config` (`scripts/configure.py`) and `make setup` both default to this container sandbox whenever a Docker/Apple Container runtime is detected — non-interactively too — falling back to the local sandbox only when no runtime exists. So a fresh clone with Docker installed lands on the containerized AIO sandbox out of the box; `make sandbox-disable` reverts to the local sandbox in one command.
- **Timeouts that survive real installs.** `sandbox.bash_command_timeout` is forwarded to the AIO sandbox per command, not just to the host-local sandbox, so a long `pip install`/`cargo build` no longer dies at the old fixed 600s. It is a wall-clock deadline on both AIO paths (the persistent shell and the env-bearing `bash.exec` path): a foreground command is ended at the deadline even while it is still printing output, so a long wait belongs in a background process that is polled. Each command carries its own HTTP request budget derived from that value, so `request_timeout` does not have to follow it; it governs only session creation and the file/list calls. Until 2026-11-11 this bullet called the shell path's timeout an idle one and described a one-shot warning when the value exceeded `request_timeout`. Neither matched the code: there is no such warning, and "raise both together" was unnecessary advice.
- **Reach the program under debug from your browser.** `sandbox.expose_ports: [8000]` publishes container ports 1:1 to the host loopback in local container mode, so a dev server the agent starts is reachable at `localhost:8000`. With a non-loopback `DEER_FLOW_SANDBOX_HOST` (the Docker-outside-of-Docker case) the port follows the sandbox API's own bind — the address that host resolves to — rather than `0.0.0.0`; upstream hardened that path because the API port beside it is an unauthenticated shell endpoint. `DEER_FLOW_SANDBOX_BIND_HOST=0.0.0.0` restores the broad bind, and wants a firewall in front of it. Upstream's controlled-egress mode (`sandbox.network`) is the one place `expose_ports` publishes nothing at all: it puts the container on an internal network reached only through a relay proxy and leaves the sandbox API port unpublished, so a debug port published to the host there would be a silent hole in the isolation that mode exists to provide — debugging with `expose_ports` means leaving `network.mode` open.
- **Private repos over `GITHUB_TOKEN`, on the pinned image.** At sandbox creation `git_credentials.py` installs a credential helper that reads `GITHUB_TOKEN` from the container environment at call time. The sandbox's own shell writes it into `$HOME/.local/bin` and registers it with `git config --global`. It used to go through the file API into `/usr/local/bin`, which the unprivileged 1.11.0 image refuses: the helper was never installed, public clones kept working, private clones and pushes did not authenticate, and the log showed a pydantic `ResponseFileWriteResult` validation error instead of the permission problem. `AioSandbox.write_file` now turns that parse failure into an `OSError` naming the path and what the server returned. Pinned by `test_aio_sandbox_git_credentials.py`, which also runs the install command under a local `sh` and has a real `git credential fill` answer from the token.
- **One GitHub token, two names, never a startup failure.** `@modelcontextprotocol/server-github` reads only `GITHUB_PERSONAL_ACCESS_TOKEN`; the example handed it `GITHUB_TOKEN`, so the GitHub MCP server ran anonymous (public repos, 60 requests an hour, writes refused) with nothing in any log. `extensions_config.example.json` now maps `GITHUB_PERSONAL_ACCESS_TOKEN: $GITHUB_TOKEN`, and `deerflow.env.config_env_value` makes the two names aliases for every `$` reference in both config files. Neither set resolves to an empty string: `make config` / `make sandbox-enable` write `GITHUB_TOKEN: $GITHUB_TOKEN` into the active sandbox section whether or not a token exists, and the strict resolver refused the whole config on a fresh Docker install without one. `make setup`'s container sandbox now forwards the token too (it forwarded nothing), and `make doctor` mirrors the alias (`GITHUB_TOKEN_NAMES`) and reports an unset token as optional. Pinned by `test_config_env_resolution.py::TestGitHubTokenNames`, `test_mcp_client_config.py -k github_example`, `test_doctor.py -k github` and `test_setup_wizard.py -k container_sandbox`.
- **Native debuggers.** `sandbox.extra_capabilities: [SYS_PTRACE]` adds `--cap-add` flags (Docker only) so `gdb`/`strace` can attach.
- **A `repo-runner` public skill** (`skills/public/repo-runner/`) that encodes the whole loop: clone into the workspace → detect the toolchain → install deps in an isolated venv/`node_modules` → run (backgrounding servers) → iterate on failures → report reproducible commands. Its prerequisite check is `id -u && uname -a`. It stops only when the bash tool reports host bash disabled; a non-zero uid means carry on, skip `apt-get` and `sudo`, and install workspace-locally. It used to stop when `whoami` was not root, which contradicts the hardened container it is meant for.
- **Hardware-accelerated VMs, opt-in (2026-11-11).** `sandbox.devices: [/dev/kvm]` (config v70) forwards the host's KVM device into each per-thread Docker container as `--device /dev/kvm:/dev/kvm:rw`, so a QEMU guest started in the sandbox runs on KVM instead of software emulation. Before it there was no config key that reached KVM in per-thread mode: an unknown `devices:` key was ignored, and a `/dev/kvm` entry in `sandbox.mounts` only becomes a bind mount. The key is an allowlist of exactly that one path (`ALLOWED_SANDBOX_DEVICES` in `deerflow/config/sandbox_config.py`, enforced in the `SandboxConfig` validator and again in `LocalContainerBackend.__init__`): any other value, `host:container:perm` forms included, fails config validation, and the container is never run `--privileged`. **It is off by default because of what it costs.** `/dev/kvm` hands the host kernel's KVM ioctl interface to model-authored code in a container that already runs `seccomp=unconfined`, so a KVM bug becomes a host-escape path, and whatever runs inside the guest is invisible to the bash audit. It adds no capability, no other device and no host filesystem access, and guest RAM and CPU stay inside the container's cgroup limits. What an operator has to know before setting it:
  - The Docker host must **have** `/dev/kvm` (Docker Desktop on macOS and a cloud VM without nested virtualization do not), or **every** sandbox start fails. The error appends a hint naming `sandbox.devices` when Docker's text names the device. DeerFlow cannot check first: under Docker-outside-of-Docker it does not see the host's `/dev`.
  - The node keeps the host's mode and group inside the container. On Debian/Ubuntu that is `0660 root:kvm`, which the sandbox's unprivileged shell user cannot open, so QEMU still falls back to emulation until the host has the udev rule from `config.example.yaml` (`KERNEL=="kvm", MODE="0666"`, which lets every local host user use KVM). No post-start root `chmod` was added, deliberately.
  - Guest RAM counts against the container's 2g memory limit; raise `DEER_FLOW_SANDBOX_MEMORY` in the Gateway environment for a larger guest.
  - A container adopted from before the key was set has no device until it is recreated, and `make sandbox-enable MODE=container` run from another mode writes a fresh sandbox section, so `devices:` has to be set again afterwards (the block it writes carries a commented hint); run when the section is already in container mode, it changes only the `image:` line (to the stock tag, or to the CAD image with `IMAGE=cad`), so `devices:` stays and only a custom `image:` has to be set again.
- **A VM needs a sandbox image that already contains QEMU, and none is shipped.** With `sudo` blocked, `apt-get install qemu-*` cannot succeed at run time, so the route is a custom `sandbox.image` built `FROM` the pinned tag and rebuilt when the pin moves. A derived image was proposed in that change — `docker/sandbox-vm/Dockerfile` adding `qemu-system-x86` (or `qemu-system-arm` and `qemu-efi-aarch64`), `qemu-utils`, `genisoimage` and `openssh-client`, with a `make sandbox-vm-image` target and a test that its `FROM` equals the pinned tag — and was **not shipped**: it adds a file and a Makefile target the owner has not approved, and its build assumes the base image's default user is root, which is unverified. Whether the pinned image already ships any QEMU binary was not checked either. Without KVM a guest still runs under TCG — software emulation, slow — which needs no device and no capability. The CAD image (§58) later shipped in exactly that shape for OpenSCAD and a slicer (`docker/sandbox-cad/`, `make sandbox-cad-image`, a `FROM` test, its own CI build), and its build showed that the base image's entrypoint starts as root and drops to its own user, so a layer can install as root; a VM image would follow it.
- **A VM recipe in `repo-runner`.** The skill's *When the project needs a virtual machine* section gives the agent a path it had no guidance for: probe first (`id -u`, `uname -m`, `nproc`, the cgroup memory limit, `/dev/kvm`, `qemu-system-$(uname -m)` and the helper binaries); stop and tell the user a QEMU-capable sandbox image is required when QEMU is absent; use KVM only when `/dev/kvm` is readable and writable, otherwise TCG with a warning that it is slow; keep every file under `/mnt/user-data/workspace/vm/`, the only path that persists; build a cloud-init NoCloud seed with `genisoimage`/`cloud-localds` or serve it over HTTP, never with `dd`/`mkfs`, which the bash audit blocks; launch headless and daemonized with user-mode networking and SSH forwarded on `127.0.0.1:2222`; poll in short commands rather than one long foreground wait; and re-check the pidfile at the start of every later turn, because Stop in the run that started it, a recycled container, warm eviction beyond `replicas` or a Gateway shutdown kills the guest. `test_sandbox_audit_middleware.py::test_repo_runner_vm_recipe_commands_are_not_blocked` pins that the audit lets the recipe's commands through; nothing pins that the recipe works.
- **None of the VM path has been run.** That change was made with no Docker daemon, no `/dev/kvm` and no QEMU available. What is verified: the allowlist, the `docker run` argument list with `subprocess.run` stubbed, the audit classification of the recipe's commands, and the skill review gate. What is not: (1) the uid the pinned image's shell runs as; (2) whether that user can open a forwarded `/dev/kvm`, with and without the udev rule; (3) that Docker's error for a missing device contains the device path, which the `sandbox.devices` hint depends on; (4) which of `qemu-system-*`, `qemu-img`, `genisoimage`/`cloud-localds`, `ssh`, `setsid` and `python3` the pinned image ships; (5) the recipe end to end, including the HTTP seed form, the aarch64 additions and whether a daemonized QEMU survives a transient session or a hard timeout; (6) guest egress through the sandbox proxy in allowlist mode; (7) that a rootless device node keeps the host's mode and group. On a Linux Docker host with KVM, this answers 1, 2, 4 and 7 (drop `--device ...` for the no-KVM baseline):

  ```bash
  c=$(docker run -d --rm --device /dev/kvm:/dev/kvm:rw --cap-drop=ALL \
        --cap-add=CHOWN --cap-add=FOWNER --cap-add=SETUID --cap-add=SETGID --cap-add=DAC_OVERRIDE \
        --security-opt no-new-privileges --security-opt seccomp=unconfined --memory 2g \
        -p 127.0.0.1:18080:8080 ghcr.io/agent-infra/sandbox:1.11.0) && sleep 25 \
    && curl -s -X POST http://127.0.0.1:18080/v1/shell/exec -H 'Content-Type: application/json' \
        -d '{"command":"id; ls -l /dev/kvm; [ -r /dev/kvm ] && [ -w /dev/kvm ] && echo kvm-rw || echo kvm-denied; command -v qemu-system-$(uname -m) qemu-img genisoimage cloud-localds ssh setsid python3"}'
  docker rm -f "$c"
  ```

  The `/v1/shell/exec` path was written from memory of the sandbox API and is itself unverified; if it differs, set `sandbox.devices: [/dev/kvm]` and ask the agent to run the quoted command through its bash tool. For (3), run `docker run --rm --device /dev/kvm ghcr.io/agent-infra/sandbox:1.11.0 true` on a host without `/dev/kvm` and check that the error contains `/dev/kvm`.

The `expose_ports` / `extra_capabilities` / `devices` keys are local-container-mode only; in external/provisioner mode they are warned-as-ignored (declare `ports:` / `cap_add:` / `devices:` in `docker/docker-compose.sandbox.yml` instead, which carries a commented `/dev/kvm` entry). `devices` is also ignored, with a warning, on Apple Container. Unlike `devices`, `extra_capabilities` is not validated — `ALL` is accepted. Anything installed outside the mounted workspace (global or user-level pip/npm, and system packages where the image allows them) is lost when a container is recycled, so keep a project's dependencies in a workspace-local venv — the skill does this by default. Raise `sandbox.idle_timeout` to keep a warmed-up debug environment alive longer between turns.

## Troubleshooting: nginx 502 after `make up`

**Symptom.** After a `git pull` + `make up` (Docker prod, containerized AiO sandbox), `http://localhost:2026` returned a bare nginx **502 Bad Gateway**. nginx was up on `:2026`, but the upstream gateway was not healthy, so nginx had nothing to proxy to. A stack that had previously worked passwordless suddenly wanted a login, and even the login/health routes 502'd.

**What actually happened.** Two independent problems stacked into one opaque failure:

1. **The gateway hard-crashed on config load.** `AppConfig.resolve_env_variables` raised `ValueError: Environment variable … not found` for **any** `$VAR` in `config.yaml` that wasn't set in the environment — _even when the block that referenced it was `enabled: false`_. A leftover `channels.slack` / `channels.telegram` block with `bot_token: $SLACK_BOT_TOKEN` and no token in `.env` was enough to take the whole gateway down. Because the crash happened at startup, the only external symptom was nginx's generic 502 — no hint about the missing variable.
2. **`make up` was silently re-enabling auth.** The fork's passwordless default was wired only into the local launchers (`serve.sh`); the Docker prod path (`deploy.sh`) left `DEER_FLOW_AUTH_DISABLED` unset, so `make up` came up with the login wall on. A home-lab user who expected "no login on my own network" got one, with no obvious escape hatch.

**The immediate workaround** (what unblocked the box):

```fish
# .env
DEER_FLOW_AUTH_DISABLED=1
# make sure DEER_FLOW_ENV / ENVIRONMENT are not prod/production (that forces auth back on)

# config.yaml: don't leave a live $SLACK_BOT_TOKEN etc. for a channel you haven't set up
make sandbox-enable MODE=container
make config-upgrade
make down && make up
```

**The in-repo fixes so it can't recur:**

- **A disabled section no longer crashes the gateway on a missing `$VAR`.** `AppConfig.resolve_env_variables` now propagates a "lenient" flag through the subtree of any `enabled: false` section: a missing `$VAR` there resolves to an empty string with a `WARNING` instead of raising. **Active** config stays strict — a missing API key for an _enabled_ model still fails loudly at startup, which is the behavior you want. So a leftover placeholder for a channel you never turned on is tolerated, while a real misconfiguration still surfaces. Pinned by `backend/tests/test_config_env_resolution.py`.
- **`make doctor` lists referenced-but-missing `$VARS` before you start.** A new check (`scripts/doctor.py::check_env_placeholders`) scans `config.yaml`, and for any `$VAR` that isn't set it reports: a **failure** ("The Gateway crashes on load (bare nginx 502) if an active section references an unset `$VAR`") when the section is active, or an informational **note** ("unset but tolerated (enabled: false)") when it's disabled. `make doctor` is the recommended one-liner after a `git pull` and before `make up`. Pinned by `backend/tests/test_doctor.py::TestCheckEnvPlaceholders`.
- **`make up` is passwordless by default** (see §5). `deploy.sh` now defaults `DEER_FLOW_AUTH_DISABLED=1` (opt-out via `.env`), forwards it plus the production markers to both containers, and prints a warning when auth is off — so the home-lab Docker path matches `make dev` / `make start` instead of surprising you with a login wall. Production (`DEER_FLOW_ENV`/`ENVIRONMENT=production`) still forces auth on.

**Recommended post-update flow:**

```bash
git pull
make config-upgrade   # merge any new config fields; never leaves live placeholders for disabled features
make doctor           # catches missing $VARS + reports the auth posture, before the stack starts
make up
```

`make config-upgrade` only ever _adds missing keys_ from `config.example.yaml` (whose channel blocks ship fully commented out), so it never injects a live `$PLACEHOLDER` for a feature you haven't enabled; combined with the lenient-resolution fix above, an uncommented-but-disabled block is now harmless.

## Troubleshooting: after an update — container name conflict, then localhost refused

Two more things that can bite right after `git pull` + `make up`, in the order they tend to appear.

### Container name conflict on `make up`

**Symptom.** `make up` fails with `Error response from daemon: Conflict. The container name "/deer-flow-gateway" (or -nginx / -frontend / -searxng) is already in use by container …`.

**Why.** The prod stack pins fixed `container_name:`s (`deer-flow-gateway`, etc.). If a container with that name is left behind — a previous stack that wasn't brought down cleanly, a crashed run, or a container created outside the current Compose project (e.g. a different `-p` project name, or the Docker **dev** stack sharing a name) — `docker compose up` refuses to clobber it and errors instead of recreating it.

**Fix.** Bring the old stack down first, which removes the named containers, then bring it up:

```bash
make down    # removes the named containers for the deer-flow project
make up
```

If a stray container survives `make down` (created outside the project), remove it by name: `docker rm -f deer-flow-gateway` (repeat for `-nginx` / `-frontend` / `-searxng`), then `make up`. **Look out for this when you change `container_name:` or add a service in `docker/docker-compose.yaml`** — a rename leaves the old name orphaned, and any host with the previous name still present will conflict until it is removed.

### `localhost` refused on the host, but it works over Tailscale from another device

**Symptom.** After `make up`, `http://localhost:2026` on the machine running the stack returns **connection refused**, yet the app is reachable from your phone over Tailscale (or another device on the LAN). Nothing is wrong with the app — it's the bind.

**Why.** `BIND_HOST` is a **single bind interface, not an allowlist**. The entry port is published as `${BIND_HOST}:${PORT}:2026`, so setting `BIND_HOST` to your Tailscale IP (e.g. `100.x.y.z`) to reach the app from your phone binds **only** that interface. The host's own `localhost` is a different interface (loopback), so nothing is listening there and the connection is refused. (`BIND_HOST=0.0.0.0` binds _all_ interfaces including loopback, which is why the all-interfaces case doesn't hit this.)

**Fix (now automatic).** `scripts/deploy.sh` detects when `BIND_HOST` is a single specific interface — set, but not loopback (`127.0.0.1`/`::1`/`localhost`) and not a wildcard (`0.0.0.0`/`::`) — via `should_cobind_loopback`, and appends `docker/docker-compose.loopback.yaml`, which **also** publishes the entry port on `127.0.0.1`. So with `BIND_HOST=100.x.y.z` the port is now bound on **both** the Tailscale interface and loopback: the phone reaches it over Tailscale _and_ `http://localhost:2026` works on the host. Loopback is host-only, so this never widens the external surface. `make up` prints a `✓ Co-binding 127.0.0.1 …` line when it's active. Compose concatenates the two `ports` entries (verified with `docker compose config`), so the base external mapping is untouched. Pinned by `backend/tests/test_deploy_loopback_cobind.py` (the decision function + the overlay's shape).

**Look out for this when you touch the port/bind wiring** — `docker/docker-compose.yaml`'s `nginx.ports`, the `should_cobind_loopback` predicate, or the overlay. If you make the base compose publish a wildcard by default, or add another loopback mapping, you can double-bind `127.0.0.1:${PORT}` and collide on the port (`bind: address already in use`); the predicate deliberately skips the overlay for loopback and wildcard binds for exactly that reason. The still-simplest way to reach the app from both the host and the network without any of this is `BIND_HOST=0.0.0.0` (behind your own firewall/TLS).

## Dev stack file ownership

**`make docker-start` no longer leaves root-owned files in the checkout.** `docker/docker-compose-dev.yaml` bind-mounts the checkout read-write (`../:/app/project`, `../backend/`, `../skills`, `../logs`) into a gateway that starts as root, so everything it created — the SQLite database and thread data under `backend/.deer-flow`, `backend/sandbox`, `logs/`, `skills/custom`, `__pycache__` — landed on the host owned by root, and the next `git pull` / `git clean` as the normal user needed `sudo chown -R`.

- **The gateway drops to the host user.** `scripts/docker.sh` exports `DEER_FLOW_UID` / `DEER_FLOW_GID` from `id -u` / `id -g` (Linux only; Docker Desktop already maps bind-mount ownership to the host user). Step 0 of `docker/dev-entrypoint.sh`, still root, hands every **root-owned** path the Gateway writes to that uid — HOME (`/root`, with the uv and Camoufox cache volumes), the `.venv` volume, `logs/`, `backend/`, `skills/`, and the project mount minus `node_modules`/`.git`/`.next` — then re-execs itself under `setpriv`, joining the DooD socket's group when that socket is mounted and no other supplementary group. Only root-owned entries change hands, so it is a no-op after the first start, and it heals a checkout an older root-run stack left behind.
- **Why not compose `user:`.** Started unprivileged, nothing could give the named volumes (root-owned, from the image) to the uid, so `uv sync` fails; and the DooD socket's gid is only known at runtime.
- **No bytecode in the tree.** `PYTHONDONTWRITEBYTECODE=1` on the gateway; imports compile on each start, a dev-only cost.
- **Read-only where nothing writes.** The frontend's `src/` and `public/` mounts are `:ro` — the dev server never writes its sources. `/app/project` stays read-write on purpose: the Gateway writes `config.yaml` / `extensions_config.json` there (settings UI, MCP toggles, ollama-sync), by rename within the directory.
- **Docker-created mount points.** A bind-mount source that does not exist yet, and the mount point of the `gateway-venv` volume nested in `backend/`, are created by the Docker daemon as root, so `docker.sh` creates `logs/` and `backend/.venv` first, as you. An empty `.venv` is harmless to a later host `uv sync`, which builds into it.

`DEER_FLOW_UID=0 make docker-start` restores the old run-as-root behavior. Known remainder: the frontend container still runs as root and writes `logs/frontend.log`; `logs/` itself is yours, so the file deletes normally, and the gateway hands it back on its next start. Verified by running the real entrypoint in a `python:3.12-slim-bookworm` container (the full gateway image was not built): a fresh start left no root-owned path in the checkout, leftovers from a root run were handed to the given uid with `node_modules` untouched, and the Gateway phase ran as `uid=1234 gid=1234 groups=[<socket gid>]`; the previous entrypoint on the same fresh tree ran as uid 0 and left `backend/.deer-flow`, `backend/sandbox` and `logs/gateway.log` owned by root. Pinned by `backend/tests/test_dev_stack_host_user.py`.

## Reaching the stack over Tailscale (both Docker paths)

The fork's whole point is a personal AI you reach from your phone, so tailnet access is a supported mode rather than something you re-derive after every upgrade. Both `make docker-start` and `make up` detect Tailscale on start and make the stack reachable from your other tailnet devices, with **no `.env` edit and nothing to redo after a `git pull`**.

**What broke, and why it was two bugs wearing one symptom.** The security change that made nginx loopback-only (`${BIND_HOST:-127.0.0.1}:${PORT:-2026}:2026`) is correct for LAN/WAN and silently ended tailnet access. The documented escape hatch — set `BIND_HOST` in the repo-root `.env` — then turned out not to work at all on the Docker-dev path:

- **Root `.env` never reached port interpolation.** `scripts/docker.sh` built its compose command with no `--env-file` and then `cd docker/`, so Compose resolved `${BIND_HOST}` / `${PORT}` against `docker/.env` — a file that does not exist. `env_file: ../.env` on a service only populates that _container's_ environment; it has no effect on **interpolation**, which is what a `ports:` entry uses. So the setting was read, appeared to work, and changed nothing. `make up` / `scripts/deploy.sh` was already correct here (it passes `--env-file "$ENV_FILE"`), which is exactly why the two paths disagreed.
- **`BIND_HOST` is one interface, not an allowlist.** Pointing it at the tailnet IP publishes _only_ that address and refuses the host's own `localhost` (the section below covers that footgun on its own).

**The fix: publish an extra port, never widen the bind.** `scripts/detect_tailscale.py` reads `tailscale status --json` and reduces it to this machine's tailnet IPv4 and MagicDNS name. When it finds one, the launch scripts append `docker/docker-compose.tailscale.yaml`, which publishes nginx on `<tailscale-ipv4>:${PORT}:2026` **in addition to** the loopback default. `100.64.0.0/10` is CGNAT — routable only inside your tailnet — so this does not expose the LAN or the internet the way `0.0.0.0` would. Compose concatenates `ports` across `-f` files, so the base mapping is untouched.

**Publishing the port is only half the fix, and the missing half is the one that looks like a Tailscale problem.** A browser on another tailnet device sends `Origin: http://100.x:2026` (or `https://<magicdns>.ts.net` through Serve). If those origins are not in the allowlists, the shell loads and every API call 403s — which reads as "Tailscale is broken", not "an origin list is short". So the same pass merges the detected origins into `GATEWAY_CORS_ORIGINS`, `DEER_FLOW_TRUSTED_ORIGINS`, and `DEER_FLOW_DEV_ALLOWED_ORIGINS`. The merge **only ever adds**: user entries keep their exact spelling and their position, duplicates are dropped on a normalized comparison so re-running a launch script is idempotent, and an operator who wrote `*` is left alone rather than silently narrowed.

The other origin-side pieces were already right and are worth knowing so they are not "fixed" into a regression: `docker/nginx/nginx.conf` maps an upstream `X-Forwarded-Proto` (added for the behind-another-TLS-proxy case, which is exactly the `tailscale serve` shape), the Gateway's `_request_origin` honours `X-Forwarded-Proto` / `X-Forwarded-Host`, and `frontend/src/dev-origins.js` already ships `100.*.*.*` and `**.ts.net` in its default dev-origin patterns.

**Two access styles, and the banner prints whichever is live:**

| URL                            | Requires                      | Notes                                                                                                                                          |
| ------------------------------ | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `http://<tailscale-ipv4>:2026` | Detection only                | The compatibility URL — what bookmarks and phones already use. Plain HTTP, so **not** a secure origin: Web Push stays unavailable on it.       |
| `https://<magicdns>.ts.net`    | `tailscale serve` on the host | A real certificate, so PWA install and Web Push work. Serve terminates TLS and forwards to loopback, so it needs no published port of its own. |

**Serve is never run for you, and never reset.** `tailscale serve` usually needs `--operator=$USER` or sudo, so a launch path that ran it would either prompt or fail; the banner prints the exact command instead. More importantly, Serve config is **global to the machine** and may carry rules for your other services — so DeerFlow never runs `tailscale serve reset` on stop, and `tailscale_serve_is_active` is a read-only status probe. Pinned by `test_the_library_never_runs_tailscale_serve_itself` and `test_stop_and_down_never_reset_tailscale_serve`.

**Do not use `https://100.x.y.z`.** The certificate is issued for the MagicDNS _name_, not the IP, so an HTTPS URL on the bare address is a certificate error every time. `tailnet_origins` deliberately never emits it — allowlisting an origin that can only ever fail to load helps nobody.

**Opt out** with `DEER_FLOW_TAILSCALE_PUBLISH=0` in `.env`, for a host that is on a tailnet but should not serve DeerFlow to it. Without Tailscale running, none of this applies: nothing extra is published and the default stays `127.0.0.1`. The launch scripts never source `.env`, so `scripts/tailscale_lib.sh` hands the detector the repo-root `.env` (`--env-file`) and it resolves the toggle the way `BIND_HOST` is resolved: an exported shell variable wins, then the last `.env` assignment. Before that, a `.env`-only opt-out was silently ignored and the publish and origin merge happened anyway — pinned by `TestPublishToggleFromDotenv` and `TestLaunchLibraryHonorsDotenv` in `backend/tests/test_detect_tailscale.py`.

**Set `net.ipv4.ip_nonlocal_bind=1` on a host that publishes on its tailnet IP.** After a reboot Docker restarts nginx as soon as the daemon is up, which can be before `tailscale0` holds its address. The publish on `<tailscale-ipv4>:${PORT}` then fails — `failed to bind host port 100.x.y.z:2026/tcp: cannot assign requested address` — and because it is one container, the `127.0.0.1` mapping goes down with it until the next `make up`. The sysctl lets a socket bind an address the host does not hold yet; traffic flows once Tailscale brings the address up. One drop-in, applied at every boot by `systemd-sysctl` (which runs before `docker.service`):

```bash
echo 'net.ipv4.ip_nonlocal_bind = 1' | sudo tee /etc/sysctl.d/99-deerflow-tailnet.conf
sudo sysctl --system
```

It is host-wide, and what it permits is only the *bind*: nothing can receive traffic for an address the host does not own. Both launch paths print this command (`tailscale_nonlocal_bind_warning`) whenever they publish on the tailnet while the sysctl reads `0`; it stays a warning because a kernel setting is the host owner's call. Verified against Docker 29.3.1: with `0` the container fails with exactly the error above, with `1` it starts.

**Look out for this when you touch the launch scripts.** The `--env-file` in `scripts/docker.sh` is load-bearing — drop it, or make it relative, and the root `.env` silently stops reaching `ports:` again. The overlay's `${DEER_FLOW_TAILSCALE_IPV4:?…}` is also deliberate: giving it a default would let `"${VAR}:${PORT}:2026"` collapse to `"${PORT}:2026"` on an empty value, which binds `0.0.0.0` — the exact wildcard the overlay exists to avoid. Pinned by `backend/tests/test_detect_tailscale.py` and `backend/tests/test_docker_dev_tailnet.py`, the latter including the regression that a repo-root `.env` `BIND_HOST` reaches the publish and that a stray `docker/.env` cannot mask it.

### 28. Scrolling back through a long conversation

Loading a conversation does not load all of it. `useThreadHistory` is a
TanStack infinite query that fetches the newest 50 rows from
`GET /api/threads/{id}/messages/page` and pages backwards by cursor; an
IntersectionObserver on a sentinel above the list asks for the next page as the
reader reaches the top. That part was always right. Holding the reader's place
while a page lands was not.

**Three things owned `scrollTop` at once.** Past 60 message groups
(`VIRTUALIZATION_THRESHOLD`) the list virtualizes, and from then on
`use-stick-to-bottom`, `@tanstack/react-virtual`'s measurement corrections, and
the component's own prepend anchor were all writing scroll position against
each other. The sharp edge is in the library: `handleScroll` clears
`escapedFromLock` on _any_ downward scroll and cannot tell the anchor restore
from the reader choosing to go back to the newest turn. It defers that decision
by 1ms so its own ResizeObserver can mark the event resize-driven — so whether
the lock survived a prepend was a race, and losing it scrolled the reader to
the bottom of the thread they were scrolling back through.

What changed, all in `virtual-message-list.tsx`:

- **The restore holds the lock open.** A prepend that lands while the reader is
  away from the bottom calls `stopScroll()` and keeps `isAtBottom` revoked for
  `PREPEND_STICK_SUPPRESSION_MS` — comfortably past that 1ms deferral, which
  makes the outcome deterministic rather than load-dependent.
- **Growth at the front is not growth at the tail.** `resolveListGrowth`
  classifies a list change as `append` / `prepend` / `none`, and only an append
  may pull the viewport to the newest turn. A loaded history page grows the
  list too, and used to be read as new content arriving.
- **The restore runs before anything else may scroll.** Effect order is the
  contract: the position restore settles first, and the stick-to-bottom effect
  then reads the suppression window it opened.
- **The static list restores too, from the DOM.** Below the threshold the rows
  are real DOM with real heights, so the restore reads the anchor row itself,
  never a virtualizer estimate. It used to be left to CSS scroll anchoring,
  which does nothing for a scroller at offset 0 — exactly where the load-more
  sentinel fires — so each older page parked the reader at its top and the
  turns in between were skipped. Anchors are kept in viewport terms on both
  paths, which is what lets a thread cross the threshold — as a loaded page
  routinely makes it — without losing the reader.
- **The anchor is never the list's first group while another is on screen.**
  Pages are cut by row count and an agent turn is many rows, so the newest page
  nearly always opens mid-turn; the older page completes that turn by merging
  into group 0, which re-keys it. Anchored there, the restore found nothing and
  did nothing. `pickPrependAnchor` passes over index 0.
- **A virtualized restore is re-seated on the measured row.** Its offset is
  built from estimates for every row the page brought in, and virtual-core
  judges whether to compensate a re-measured row from its own scroll offset,
  which has not caught up with the restore — so it does not. `settleAnchorOnRow`
  corrects against the rendered row for a few frames; without it the reader
  lands a few hundred pixels off.
- **The row estimate is learned, not fixed.** A page of never-rendered rows is
  prepended at `estimateSize()` each, and the whole error lands above the
  viewport. `createRowHeightEstimator` is a clamped moving average over this
  thread's measured rows, replacing a 176px constant that matched no real
  thread.

**On testing this.** The lock race is not deterministically reproducible in a
clean run — the same reason the `thread-history.spec.ts` flake above showed up
only under load, and CPU throttling heavy enough to flip the ordering stalls
the app instead. So the coverage is layered rather than pretending otherwise:
`virtual-message-list-helpers.test.ts` tests the two extracted decisions
directly, `virtual-message-list.test.ts` pins the wiring and the effect
ordering in milliseconds, and `thread-history.spec.ts`'s "keeps the reader's
place when an older history page loads" asserts the invariant against a real
layout engine, holding the older-page response until the reader has scrolled
back so the prepend lands into a parked viewport. Do not rewrite that last one
to assert it goes red on the old code; it does not, and the comment says why.
Its two "completes the top turn" siblings are the other kind: deterministic,
and red on the old code. They feed rows shaped like agent turns — a question,
tool calls and results, an answer — with the page boundary inside a turn, which
one-row-per-group fixtures cannot express, and each goes red on its own line:
the static restore, the first-group skip, and the re-seat.

**The page endpoint is the only source, so its store has to be durable.**
Everything above is about holding the reader's place while a page lands. A
separate failure stops the page from existing at all, and it looks nothing like
a scroll bug: after restarting the machine the Gateway runs on, a long
conversation opens normally, shows its most recent turns, and then simply stops
loading older ones when the reader scrolls up.

`GET /api/threads/{id}/messages/page` reads the **run-event store** and nothing
else. Upstream ships `run_events.backend: memory`, which makes that store
process state — so a Gateway restart empties it, while the LangGraph checkpoint
(durable on the default `database.backend: sqlite`) keeps supplying the recent
window through thread state. The two sources disagreeing is what produces the
symptom: `mergeMessages` still renders a populated thread, the page endpoint
returns `has_more: false`, the IntersectionObserver sentinel therefore never
fires, and **no error is logged on either side**. On a chat long enough to have
been compacted, every turn before the compaction point is simply gone from the
UI.

The fork's default is `run_events.backend: db`. It writes into the same
`deerflow.db` the checkpointer already uses, so durability costs no extra setup,
and `make_run_event_store()` still falls back to the memory store when
`database.backend: memory` leaves no session factory — an install that wants
ephemeral runs is unaffected. Three things had to move together, because any one
alone reaches only some installs:

- **`RunEventsConfig.backend` defaults to `db`** — covers a `config.yaml` with no
  `run_events:` section, and the Helm chart, which embeds no such section.
- **`config.example.yaml` ships `db`** (`config_version: 50`) — covers fresh
  installs, which copy the example verbatim rather than falling back to the
  schema default.
- **`config_upgrade.py` migration 50 rewrites `run_events:\n  backend: memory`**
  — covers existing installs, whose `config.yaml` would otherwise keep the value
  it was created with forever. This is the one place the upgrade rewrites a
  value the user may have set on purpose; it is anchored on the section header
  so `backend: memory` under `database:` is untouched, and it is justified by
  `memory` being a data-loss setting whose only symptom is silent.

For an install that never runs `make config-upgrade`, `make doctor` reports the
combination directly (`run history survives a restart`). History already lost to
earlier restarts is not recoverable — the rows were never written.

That check had a blind spot until 2026-11-11: it assumed a missing `database:`
section meant sqlite, but the schema default is `memory`. A config that keeps
its checkpoints through a legacy `checkpointer:` section (`type: sqlite` or
`postgres`) and has no `database:` section therefore runs the in-memory feed
while its checkpoints survive — the same silent loss — and was reported `ok`.
It now gets a `warn` with the fix (`database: backend: sqlite`,
`sqlite_dir: .deer-flow/data`), a config with neither section is reported
`skip` instead of `ok`, and `run_events.backend: jsonl` is not warned because
it writes to disk without a session factory. The Gateway itself still logs
nothing for this combination; only `make doctor` says it.

`make_run_event_store(None)` resolves `RunEventsConfig()`'s defaults rather than
hardcoding a backend of its own. That looked like tidying and is not: the two
paths silently diverging is exactly how a caller ends up with less durability
than its configuration asked for.

**On testing this.** The durability claim is provable in a way the lock race
above is not, so it is pinned end to end rather than by layers.
`test_run_history_durability.py` writes messages through a real SQLite-backed
store, tears the engine down, rebuilds it — a restart, as far as the store is
concerned — and asserts the backward `before_seq` page still returns the older
turns and that `seq` continues from the persisted maximum instead of restarting
at 1 (a reset would interleave new turns underneath old ones). Its
`test_the_memory_store_is_what_loses_it` asserts the other direction, so the
file fails if someone "fixes" durability by making the memory store persist
instead of changing the default. `test_no_config_resolves_the_same_store_as_default_config`
is the divergence guard, and both default sources — schema and example — are
asserted separately because either one alone still reaches real installs.

**A durable store only keeps what is written to it (2026-11-11).** A debugging
pass found scroll-back complete in exactly one case: a conversation that was
never edited, whose runs all reached the model, and whose feed was not empty
when it was compacted. The feed is the only place a message lives once
compaction has removed it from the checkpoint, so each of the other cases lost
turns for good, without an error. What holds now:

- **An edited version keeps the whole history.** `POST /api/threads/{id}/branches`
  seeded the new thread's feed from the branch checkpoint alone, so editing a
  message in a compacted conversation produced a version that began at the
  compaction point with nothing to page back to. `_branch_seed_messages` now
  reads the parent's visible feed up to the branch point — the newest feed row
  among the checkpoint's messages — in 200-row pages
  (`_BRANCH_SEED_FEED_PAGE_SIZE`) under the same user scope as `/messages/page`,
  and `_merge_branch_seed` lays the checkpoint over it. The checkpoint copy wins
  for a message in both, because that copy carries the edit; a message the feed
  repeats (the journal rewrites the last user message on a resume, and a steered
  answer with its correction) becomes one row with the newest content at the
  earliest position, the rule the frontend already applies; partial answers
  kept after Stop are inherited. The cost: every edit copies the parent's whole
  visible history into the new version thread.
- **The review of that seed found three holes, closed the same day.** A hidden
  date reminder carries the id of the question it was attached to, and after
  compaction the reminder is what the checkpoint keeps. The merge let it stand
  in for the question's feed row, and the seed never writes a reminder, so the
  edited version lost its first question — the case the fix exists for. A
  checkpoint message now stands in for a feed row only when the seed would
  write a row for it and the kind matches (`_branch_seed_row_key`). The
  identity lookup runs in chunks of 400, because SQLite refuses an expression
  deeper than 1,000 and a longer checkpoint fell back, silently, to the old
  checkpoint-only seed. Pinned by `test_branch_of_a_compacted_thread_keeps_the_question_its_reminder_is_keyed_to`
  and `test_branch_of_a_long_thread_is_seeded_from_the_parent_feed_on_sqlite`.
- **A user message whose run never reached the model is journaled.** The human
  row was written at the lead agent's first model call. A run stopped during a
  long compaction, or one whose sandbox did not start, left the question in the
  checkpoint only. `RunJournal.record_unjournaled_human_input()` writes it; the
  worker calls it in its finish path before the final flush, for every terminal
  status, and it is a no-op once a model call has captured the message. It is
  deliberately not part of `flush`, which also runs after evidence admission has
  closed and would drop the row silently.
- **`/compact` seeds an empty feed first.** `POST /api/threads/{id}/compact`
  back-fills an empty feed from the checkpoint
  (`ensure_checkpoint_history_seeded`, under `goal_thread_lock` and before the
  checkpoint-write reservation) the way a run start does. A seed that fails
  aborts the compaction; a run in flight still answers 409.
- **Message rows are written as they arrive.** The journal batched every row
  until 20 events (`flush_threshold`) had accumulated, so a hard kill could lose
  up to 19 events of the active run. `_flush_if_due` now starts a write as soon
  as a human input, AI response or tool result is buffered; only trace rows wait
  for the threshold. The cost is one `put_batch` per message row.
- **A failed first history page can be retried.** With no page loaded there was
  no pager and no control. The chat now keeps the **Load more** button as a
  manual retry (`useThreadHistory.loadFailed` → `historyLoadFailed` →
  `MessageList`). It is a separate flag on purpose: `hasMore` also arms the
  scroll sentinel, which would re-request a Gateway that is still down in a
  loop, and holds back the "this thread does not exist" redirect.

The pins are `test_threads_router.py`
(`test_branch_of_a_compacted_thread_seeds_the_history_its_checkpoint_lost`,
`test_branch_answer_edit_wins_over_the_parent_feed_copy`,
`test_compact_seeds_an_empty_feed_before_it_removes_messages`),
`test_run_journal.py`
(`test_run_ending_before_the_first_model_call_keeps_its_human_message`,
`test_message_rows_reach_the_store_without_waiting_for_the_threshold`),
`test_run_worker_rollback.py`, `test_doctor.py::TestCheckRunEventsDurable` and,
for the retry, `local-turn-order.dom.test.tsx` and
`message-list-scheduled.dom.test.tsx`. All of it runs inside `make test` and
`pnpm test`; none of it was exercised through a live Gateway and browser in
that change.

**The bounds that remain.** Scroll-back has no cap on pages, messages or
events, but it is not unconditional:

- **It needs a durable store.** With `database.backend: memory` the feed is
  process state whatever `run_events.backend` says, and a restart empties it.
- **Nothing lost earlier comes back.** Messages that were never written — before
  the `db` default, or by the four paths above before they were closed — are
  not recoverable, and a version edited before 2026-11-11 keeps the short
  history it was seeded with.
- **An edit falls back to the checkpoint** when the parent feed holds none of
  the checkpoint's messages (a legacy or emptied feed) or cannot be read; the
  second case logs a warning. That is the seed every edit got before.
- **A hard kill can still lose a row** while its own write is in flight, or when
  the callback runs with no event loop. An AI response that carries no usage
  stays deferred until the next event or flush, as before, so the provider's
  usage replay still lands on it.
- **Editing reaches back 400 raw checkpoints**
  (`_BRANCH_HISTORY_RAW_SCAN_LIMIT`, twice `_BRANCH_HISTORY_SCAN_LIMIT`'s 200);
  beyond that an edit returns 409. This limits editing, not reading.
- **A failed page is not retried for ever.** The query gives up after
  TanStack's default retries and shows "Failed to load thread history." A
  failed older page keeps `hasMore`, so the sentinel re-arms; a failed first
  page waits for the button.
- **Every run finish refetches every loaded page** in sequence — twenty pages
  loaded means twenty requests after each turn. That is a real cost and the
  churn the scroll has to survive, but it is an optimisation touching the
  reconciliation path this file's neighbours warn about, so it was deliberately
  left out of a scroll fix and still is.
- **Trace rows are cut at 10,240 bytes; messages never are.** A subagent's step
  timeline pages up to 50,000 steps per subtask.

### 29. An edited message keeps the conversation's model

Editing a message branches the conversation into a **new thread id**
(`useCreateEditVersion` -> `branchThreadFromTurn`), and every per-conversation
setting is stored under the thread id — that is the whole point of
`THREAD_SCOPED_CONTEXT_KEYS` and the reason selecting a model in one chat does
not leak into another (§ the thread-context isolation tests). The fork was
never carried over, so the version read no override and fell back to the app
defaults: an edit silently moved the conversation onto the default model, and
took the mode, reasoning effort, internet switch and Democracy panel with it.

`copyThreadContextOverride(source, target)` copies the override onto the new
thread id before anything routes to it. Branching a thread happens on one path,
the edit version (`useCreateEditVersion` → `branchThreadFromTurn`); the new-chat
promotion in `components/workspace/chats/chat-instance.tsx` (`onStart`) copies it
too, as a placeholder-to-real-id move rather than a branch. It is a copy, not a
share: changing the model in the
version must not reach back into its parent. Pinned by
`tests/unit/core/settings/thread-context-isolation.dom.test.ts`.

### 30. A model bigger than VRAM gets a window the agent can actually run in

`vram_num_ctx_limit` computed `available = vram - weights - overhead` and, when
that went negative, returned `MIN_VRAM_NUM_CTX` — so a 120B model advertising a
128K native window was written into `config.yaml` as `num_ctx: 4096`. That is
below the floor the constant exists to defend: the agent's system prompt, tool
schemas, skills and memory do not fit in 4096 tokens. The class of model a 24 GiB
card runs best was the class the sync quietly made unusable.

**The first fix for this was wrong, and the way it was wrong is worth keeping.**
It assumed Ollama offloads MoE *experts* the way llama.cpp's `--n-cpu-moe` does,
and sized the window against the ~2% of weights that would stay resident — which
would have handed gpt-oss-120b a 131072-token window on a 24 GiB card. Ollama
does not do that. [ollama/ollama#11772](https://github.com/ollama/ollama/issues/11772)
is still open; Ollama splits **whole layers** across GPU and CPU via `num_gpu`,
and each layer carries its own experts.

The consequence inverts the intuition. Per
[ollama/ollama#9750](https://github.com/ollama/ollama/issues/9750), when the
weights and the KV cache do not both fit, Ollama **keeps the cache and drops GPU
layers to make room**. So for an offloaded model a larger context window is not
free — it is *paid for in layers*, and layers pushed to the CPU are the slow
ones. An unbounded window would have been a different silent failure from the
one it replaced: not "unusable", but "usable and inexplicably crawling".

So the sizing is bounded on both sides, and that is the property to preserve:

- **`OFFLOAD_KV_VRAM_SHARE` (0.25)** caps what the KV cache may take of VRAM
  once a model no longer fits, leaving the rest to hold weights. Raising this to
  "whatever fits" reintroduces the layer eviction above.
- **`MIN_AGENT_NUM_CTX` (32768)** is the floor for both paths. This section
  first chose 16384 for the offload path and kept 4096 for "barely fits"; with
  half the window kept for the reply, both refused a new chat's first message
  (8,192 prompt tokens is under Flash's 7,395-token fixed request plus the
  guard's 10% margin). The critical check's
  `test_no_window_the_launch_sync_writes_is_smaller_than_this_one` ties the
  floor to the window that check measures.
- **Above the floor the fits-in-VRAM path is untouched.** Spare VRAM has no
  better use than KV cache, so that branch still takes all of it.

Pre-existing tests changed contract deliberately: `test_no_room_floors_at_minimum`
became `test_no_room_takes_the_agent_floor`, and
`test_tight_vram_limits_the_window` became
`test_tight_vram_never_writes_a_window_the_agent_cannot_run_in`. Each asserted a
window this section calls the bug, so re-asserting the floor is the point rather
than a loosened check.

`ollama.system_ram_gb` (optional, unset by default, detected by `make setup`)
names the pool those offloaded layers land in. It is warn-only:
`offload_capacity_warning` names any installed model whose weights exceed VRAM +
RAM together, the state where Ollama pages from disk and generation drops to
seconds per token. It never reassigns a model choice — the rule
`vram_contention_warning` already follows. That warning stays costed at **total**
weights, because whole-layer offload means two big models really do evict each
other.

### 31. The three defaults that made a fresh install fail on a VPN

Found by debugging a clean Docker dev stack on Arch behind NordVPN, where
`web_fetch` failed for an entire agent run and `web_search` went dead partway
through. Three independent defects, none of which surfaces as an error at
install time; the first two are the ones that made the stack look broken.

**Camoufox was installed without the libraries it loads.** The runtime stage is
`python:3.12-slim-bookworm` and it copied `/root/.cache/camoufox` in without any
GTK/X11 stack, so the browser was on disk and could not execute
(`libgtk-3.so.0: cannot open shared object file` → `Couldn't load XPCOM`). This
is worse than a missing browser: **every presence check passes**, because the
binary really is there. `browser_present()` looks for `version.json`,
`ensure_camoufox` calls an existing install a no-op, and `make doctor` reports
nothing — the failure appears only at agent runtime, on every clean build, for
the *default* `web_fetch` backend. The install is now in the same stage as the
`COPY`, and `test_camoufox_runtime_deps.py` asserts that adjacency, because the
bug is precisely a browser copied into a stage that cannot run it. The list is
the headless subset by hand; `playwright install-deps firefox` pulls ~130
packages / 406 MB, mostly fonts and xvfb that headless never touches.

**A stale `GITHUB_TOKEN` turned a working anonymous path into a hard failure.**
Camoufox resolves its release through the GitHub API. Anonymous calls return 200
(or 403 when rate-limited) — a **401 proves a credential was sent and rejected**,
and camoufox treats that as fatal rather than retrying anonymously ("Synced 0
versions from 0 repos"). The gateway loads the whole repo-root `.env` via
`env_file`, and that is where `GITHUB_TOKEN` lives for the sandbox, so the
default Docker path hands the fetch a token it never needed.
`fetch_environment()` strips it for that subprocess only — a copy, so nothing
else in the process loses the token. Scoping the variable out of the gateway
entirely would mean abandoning `env_file` and enumerating every key, which trades
one failure for a maintenance burden; the surgical fix is at the one call site
that is harmed by it. **`test_the_fetch_call_site_actually_uses_the_scrubbed_environment`
is the load-bearing test, not the helper tests beside it**: the first version of
this fix passed every `fetch_environment` unit test and would have raised
`NameError` on the real path, because the module never imported `os`.

**SearXNG's engine failures were discarded.** The client read `data["results"]`
and ignored `unresponsive_engines`. When every engine is blocked SearXNG answers
**HTTP 200 with an empty array** and names the failures in that field, then
benches each blocked engine for ~180 seconds. Reported as a successful empty
search, the agent re-queries immediately, which re-triggers the block and
extends the suspension — a search tool that works for the first few calls of a
run and then returns nothing for the rest. The tell is timing: a suspended query
answers in ~50 ms because nothing is being contacted.

The distinction the fix rests on is that **an empty result set is ambiguous** and
only `unresponsive_engines` disambiguates it. Nothing matched → still an empty
success. Every engine blocked → `SearxngEnginesUnavailableError`, naming the
engines and the suspension window so the agent can back off instead of
amplifying. Partial failure with some results → not an error at all; degraded
beats failed. Those three cases are three tests, and collapsing them into "empty
means error" would break the first one silently. `_format_unresponsive` tolerates
any shape upstream sends, because failing to parse a diagnostic must never become
the failure being diagnosed.

Two shipped defaults were set for a fast unfiltered connection and changed with
them: `web_fetch` had `timeout: 10` for a **full Firefox render** (raised to 30,
matching every other timeout in the file), and the bundled SearXNG ran the stock
engine mix — Google CSE, DuckDuckGo, Brave, Startpage, all four of which block
datacenter and VPN exits. `mojeek`, `qwant` and `bing` are now enabled by name so
a blocked consumer engine costs some results rather than all of them. **Do not
"fix" that list by adding the four blockers back**; they are the failure, not the
fallback. `fallback: jina` stays commented out on purpose: it routes every
fetched URL through a third party, which is the one thing the local-first default
exists to prevent, so it is an informed choice rather than a silent default.

Note that a suspension is time-based and survives an IP change — the SearXNG
container must be restarted to clear it.

### 32. Folders in the sidebar chat tree

The side list was one flat, recency-ordered column: pinning kept a handful of conversations at the top, and everything else scrolled. This fork adds **folders**, and they behave the way a file manager's do — a conversation dropped into a folder is *inside* it and **no longer in the list outside it**, the folder collapses to a single row you open with the arrow beside its name, and **folders nest inside folders**. Create one with the **New folder** button beside the "Recent chats" heading, file conversations by dragging them onto a folder (or via **Move to folder** in a chat's row menu), nest a folder by dragging it onto another (or via **New subfolder** / **Move folder to** in its own menu), and rename or delete a folder from that same **⋯** menu — the same affordance the conversation rows already carry.

- **"Inside" means inside — that is the whole feature.** `groupThreadsByFolder` partitions the loaded list before anything renders it, and the two properties it guarantees are the ones a refactor would quietly break. First, **a conversation appears exactly once**: a filed chat is absent from the root list, not merely also shown in a folder — a duplicate would make the sidebar unreadable and is the state this feature exists to avoid. Second, **bad data never hides a conversation**: a thread whose `deerflow_folder` names a folder that no longer exists (deleted on another device, or dropped by the store's normalization) falls back to the **root list**. That fallback is what makes folder deletion safe — the chats reappear in the list the instant the folder is gone, before any metadata is rewritten, so a failed cleanup write can never swallow a conversation.
- **The tree is a `parentId` on each folder, and the store is what guarantees it is a *forest*.** Nesting is one optional field — `parentId`, absent for a top-level folder — rather than a nested document, because the flat list is what every other operation already works on: a rename, a delete and a reorder all stay one pass over one array, and a flat list still round-trips byte-for-byte through the feature. What a flat list cannot enforce for itself is the shape, so both `normalizeChatFolders` and its Python mirror `normalize_chat_folders` repair the parent links on **every** read and write: a parent that names no folder, a chain that loops, and anything deeper than `MAX_FOLDER_DEPTH` (5) are all fixed. **The repair is always "move it to the top level", never "drop it"** — that is the same rule as the thread fallback above, applied one level up. A dropped folder takes the conversations filed inside it out of their folder with no way back; a folder that surfaces at the top is visible, named, and one drag from where it belongs. A cycle is the case worth naming: it is unreachable from every root, so a renderer that walks down from the roots loses the whole branch **and every chat in it** with no error anywhere. Repairs are applied one folder at a time with the depths re-derived in between, because orphaning the *shallowest* offender of an over-deep chain brings everything below it back into range in one move.
- **The rules that keep a drag from destroying the tree.** `canMoveFolderUnder` refuses three moves, and all three are silent disasters if allowed: a folder into itself, a folder into its own descendant (both detach the subtree from every root — the folders stop rendering and their chats fall back to the root list, with nothing saying why), and a move that would push the deepest descendant past the depth limit. The refusals are surfaced *before* the gesture wherever possible rather than after it: a folder already at the limit does not accept a folder drag at all (its `dragover` never calls `preventDefault`), **New subfolder** is disabled on it, and an invalid target in **Move folder to ▸** is greyed rather than hidden — a target that silently disappears reads as a bug, a greyed one reads as a rule.
- **A nested row lives inside its parent's drop zone, so the innermost target has to claim the drop.** A subfolder renders inside the parent's expanded child area — which is what makes collapsing a parent collapse the whole branch for free, since the branch lives in the element that stops rendering. The cost is that a drop on the child bubbles to the parent's handler, which files the chat one level too high; that looks exactly like a drag that missed. `ChatFolderRow` therefore calls `stopPropagation` on `dragover`, `drop` **and** `dragstart`. The count on a folder row is likewise the **whole subtree**, not the direct members: a collapsed parent reading "0" while holding twenty conversations is the same class of lie.
- **Deleting a folder deletes its subfolders, and never a conversation.** The subtree goes, the way a file manager works — leaving a subfolder behind would make it an orphan that only reappears because the normalizer promotes it, which is a repair, not a behaviour anyone asked for. Every loaded chat filed **anywhere in the subtree** has its `deerflow_folder` cleared, not just the direct members, and anything not loaded is caught by the unknown-folder fallback.
- **The registry and the membership are stored in two different places, on purpose.** The folder list — id, name, display order — is per-user server state in `{base_dir}/users/{user_id}/ui_state.json`, exposed as `GET`/`PUT /api/settings/chat-folders`, ungated for the same reason: it is per-user UI state, not a server-wide setting. *Which* conversation is in *which* folder rides on that conversation's own thread metadata (`deerflow_folder`). Renaming a folder is therefore one small write instead of one write per conversation inside it, and a conversation carries its filing with it wherever the thread record goes. Do not "simplify" this by storing member ids in the registry: a rename is the cheap operation, and a membership list would need reconciling against every delete, branch and edit-version the thread list already performs.
- **Filing a chat must not reorder the sidebar.** The list is recency-ordered, so a PATCH that bumped `updated_at` would shove the conversation the user just dragged to the top and reshuffle everything under their cursor mid-gesture. The Gateway's `PATCH /api/threads/{id}` therefore recognizes a **narrow placement-only patch** — `deerflow_pinned` and/or `deerflow_folder`, nothing else — and skips the touch. It is the same exemption pin/unpin already had, generalized. It is **shape-guarded per key**, not granted on the key name: a patch smuggling a non-string folder value, or mixing a placement key with ordinary metadata, falls back to the endpoint's normal recency contract rather than silently buying the exemption.
- **Two folder edits in one handler must both land.** Every edit in `use-chat-folders.ts` reads the latest list from the query cache rather than the render closure, and `createFolders(names, parentId)` makes several folders in **one** write, answering each new id (or `null` for a refused name); `createFolder` is built on it. The save mutation runs under `scope: {id: CHAT_FOLDERS_MUTATION_SCOPE}` (`"chat-folders"`), so whole-list PUTs go one at a time, and a response is adopted only for the latest edit, by an edit counter per query client: the cache cannot answer that by identity, because `setQueryData` structurally shares and holds a copy, never the array an edit wrote. Each edit also cancels a folder-list read in flight, which would otherwise land the pre-edit list on top of it and make the next edit save the new folder away. Without these, *New folder from selection* (§52) and clean-up mode (§53) create a folder and then lose it: the second write starts from the stale list, or an older response lands last and the newer folder blinks out. Any other writer of the folder list uses the same scope; clean-up's apply does its fresh read **and** its write inside it.
- **One drag, one payload.** A sidebar chat row advertises its thread id under `application/x-deerflow-thread-id` (`core/threads/dnd.ts`), which is what files the chat into a folder. Rows are **always** draggable. A folder row is a drag source too, advertising its own id under a **separate** `application/x-deerflow-folder-id` MIME — separate because a target decides what it accepts by reading the type list, and that is what lets a folder accept a chat while refusing a folder it cannot take. Drop targets are explicit and disjoint: a folder header (a chat, or a folder to nest), a folder's expanded child area (a chat), and the root list container (a chat out of its folder, or a folder back to the top level — without it a nested folder could only ever be promoted through its own menu). Nothing else accepts a drop, so there is no ambiguous middle ground where a drag silently does nothing or does the wrong thing.
- **Drag-and-drop is the fast path, never the only path.** Native HTML5 DnD is unusable by keyboard and by screen readers, so every folder operation also exists in a menu: **Move to folder ▸** in a chat's row menu (with the folder tree indented one step per level, a **No folder** entry, and a **New folder** shortcut), and **New subfolder**, **Move folder to ▸** (with a **Top level** entry), rename and delete in the folder's own menu. The group header's control is a real button, it sits **beside the heading rather than at the sidebar's right edge**, and it is **labelled "New folder" rather than drawn as a bare `+`**. Two passes were needed to learn the same lesson twice: an unlabelled icon a sidebar-width from the words it belongs to is in the DOM without being findable, and moved next to those words it is *still* only findable by a reader who already knows folders exist — a 16px glyph against a 12px muted heading reads as part of the title. The words are what turn it into an invitation, so they are rendered, not hidden in an `sr-only` span that satisfies a text assertion while showing the reader nothing. The header is also rendered **whether or not anything is under it** — a workspace with no conversations is exactly where the first folder gets made, and a group that returns nothing until a chat exists takes the only control that creates one with it.
- **Expanded/collapsed is per browser; the folders themselves are not.** Which folders are open lives in `localStorage` under one key — the same tree can reasonably be open on a desktop and collapsed on a laptop, and it is the one piece of this feature nobody would miss after a data clear. A folder the user *just created* is opened automatically, so the drop they are about to make has a visible target — and so is the folder it was created **inside**, or a new subfolder would appear in a collapsed row and read as nothing having happened. Re-parenting a folder opens its new parent for the same reason. Everything else — names, order, membership — is server state that follows the user across browsers and devices.
- **Branches are flattened per partition, not once over the whole list.** `flattenThreadBranches` runs on each folder's threads *after* the partition, so a branch whose parent sits in a different folder simply renders top-level in its own folder. The alternative — teaching the branch tree about folders — would have to choose between showing a child outside its folder and hiding it entirely, and both break a rule above.
- **Sub-conversations follow the same two rules (§59).** A thread an extension created for a conversation is computed into its parent's folder unless it has a folder of its own, and one with a different folder renders top-level in that folder, so it still appears exactly once. A parent that is gone leaves it top-level, never hidden.

**Where it's wired.**

| Piece                                                                     | Location                                                                                                                                                                       |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Pure model (create/rename/remove/**move**, tree repair, the grouping rules) | `frontend/src/core/threads/chat-folders.ts`                                                                                                                                    |
| Durable per-user registry + API                                          | `backend/packages/harness/deerflow/config/user_ui_state.py` (`get_chat_folders` / `set_chat_folders` / `normalize_chat_folders`); `GET`/`PUT /api/settings/chat-folders` in `backend/app/gateway/routers/settings.py` |
| Placement-only PATCH exemption                                           | `backend/app/gateway/routers/threads.py` (`_is_ui_placement_metadata_patch`); key in `deerflow/persistence/thread_meta/base.py`                                                 |
| Registry client                                                          | `frontend/src/core/threads/chat-folders-api.ts` (`fetchChatFolders` returns `null` for "unknown", so an unreachable gateway never collapses the tree)                          |
| Folder state, optimistic edits, per-browser expanded set, `createFolders`, the save scope | `frontend/src/core/threads/use-chat-folders.ts`                                                                                                                |
| Move mutations (one chat, a selection)                                   | `frontend/src/core/threads/hooks.ts` (`useMoveThreadToFolder`, `useMoveThreadsToFolder`)                                                                                       |
| Sidebar tree + folder row                                                | `frontend/src/components/workspace/recent-chat-list.tsx`, `chat-folder-row.tsx`                                                                                                |
| i18n                                                                      | `core/i18n/locales/{en-US,zh-CN}.ts` (`chats.folders.*`)                                                                                                                       |

Pinned by `frontend/tests/unit/core/threads/chat-folders.test.ts` (the pure model — the exactly-once partition **at every level**, the unknown-folder and unknown-*parent* fallbacks, the cycle and depth repairs, the move rules, subtree deletion, order preservation inside a partition, the cap and the defensive parsers) and `frontend/tests/e2e/sidebar-chat-folders.spec.ts` (create from the `+` — including where it sits relative to the heading, measured, and on a workspace with no conversations at all — drag a chat in and confirm it left the root list, collapse/expand by the arrow, drag back out, rename and delete from the folder menu, the row menu's non-drag path, reload persistence, and the nesting workflow: a subfolder rendering inside its parent's own child area, a folder dragged in and back out again, and a parent's delete returning the chats from its subfolders).

`frontend/tests/unit/core/threads/use-chat-folders.dom.test.tsx` pins the hook: two creates in one handler keep both folders, `createFolders` writes once and answers `null` for a refused name, and whole-list writes run one at a time (removing the `scope` fails it).

The two halves the pure model cannot see are pinned separately:

- `backend/tests/test_user_ui_state.py` — the registry in the shared per-user bag: cold-cache round-trip in display order, per-user isolation, an explicit empty list persisting, malformed/duplicate/oversized input degrading rather than raising, folders and tabs not clobbering each other in the one file, and the tree repairs (a nested folder round-tripping with **no** `parentId` key on a top-level one, an unknown or wrong-typed parent promoting rather than dropping, a cycle broken, an over-deep chain pulled back from the top of the breach).
- `backend/tests/test_chat_folders_settings_router.py` — the routes: round-trip (including `parentId`, which a route that drops it flattens every subfolder on the next reload), the normalized response being authoritative — the repair has to be visible in the body the client adopts, not only in the stored file — the cap, an explicit clear, per-user scoping, and an email-shaped identity not breaking per-user path resolution.
- `backend/tests/test_threads_router.py` — the no-touch exemption, in **both** directions: a folder move and a folder clear preserve `updated_at`, and a wrong-typed folder value or a placement key mixed with ordinary metadata still bumps it. Collapsing those into "the key is present" is exactly the silent regression the pair exists to catch.

**Verify it works.**

```bash
cd frontend && corepack pnpm test chat-folders
cd frontend && corepack pnpm test:e2e sidebar-chat-folders
cd backend && uv run pytest tests/test_user_ui_state.py tests/test_chat_folders_settings_router.py -q
cd backend && uv run pytest tests/test_threads_router.py -k "folder or pin" -q
```

Then end-to-end (`make dev`): click **New folder** beside the sidebar's "Recent chats" heading, name a folder, drag a conversation onto it → it disappears from the list and appears under the folder; click the arrow to collapse and expand; drag it back onto the list below → it leaves the folder; make a second folder and drag it onto the first → it nests inside and indents, and collapsing the parent hides it; file a chat into the subfolder and confirm the parent's count includes it; rename and delete the parent from its **⋯** menu and confirm the conversations come back rather than going with it; reload and confirm the tree and its contents are still there.

### 33. Renaming a conversation is a setting, and it waits for the answer

Upstream renames a thread from its first exchange and gives you no say in it: the
behaviour is `config.yaml -> title`, which a *user* never sees. Two things were
wrong with that on a personal deployment. It is an LLM call you did not ask for
(off by default upstream only in the sense that `model_name` is `null`, which
silently degrades to truncating your first message), and it fired from
`after_model` — inside the agent loop, right after the first model call — which
is the one window in which the user is *forbidden* to rename the conversation
themselves.

**Why the timing matters, and is not cosmetic.** A manual rename is
`POST /api/threads/{id}/state`, and that route holds `reserve_checkpoint_write`,
which raises `ConflictError` → **409 "Thread has a run in flight. Update state
after the run finishes."** while a run is live. So the automatic rename used to
land during the exact stretch in which the user's own rename is refused: you
watch the sidebar entry change under you and cannot correct it until the answer
finishes. Moving the hook to `after_agent` puts the automatic rename in the same
window the user gets their manual one back. That is the whole design goal of the
move, and a refactor that pushes it back into the loop for latency reasons is
undoing the feature, not optimizing it.

- **`after_agent`, not `after_model` — pinned by identity, not by name.**
  LangChain's agent factory decides where a middleware's node goes by comparing
  the bound method against `AgentMiddleware`'s base implementation:
  `after_agent`/`aafter_agent` become the graph's **exit node**, `after_model`
  runs once per model call *inside* the loop. `test_auto_title_preference.py`
  asserts on exactly those four comparisons, so the test pins the graph position
  rather than a method name — renaming the hook back is red, and so is adding an
  `after_model` override "as well".
- **The golden replay is the proof, and it moved on purpose.**
  `tests/fixtures/replay/write_read_file.ultra.events.json` records the SSE
  key-sequence of a real recorded turn. Before the move, `title` appeared in the
  `values` frames from **index 6 onward** — mid-run, while the user's own rename
  was still being refused with a 409. It now appears only in the **last** frame
  before `end`. A merge that puts the hook back in the loop shows up there as a
  golden diff, which is the most direct evidence this feature works that the
  suite has. Regenerate it with `DEERFLOW_WRITE_GOLDEN=1 uv run pytest
  tests/test_replay_golden.py` only when you mean to change the timing.
- **The prompt now describes the answer, not the tool scaffolding.** At
  `after_model` on a tool-using turn the only assistant message is the
  tool-call message, whose text content is usually empty, so the title was
  written from the request alone. `_get_title_assistant_message` takes the
  **last** assistant message that carries text — which at `after_agent` is the
  final answer — and falls back to the first. This is a consequence of the move,
  not a separate feature: revert it and titles quietly get worse on every turn
  that used a tool, with nothing failing.
- **The clarification exit had to be covered, or a whole class of conversation
  is never named.** `ask_clarification` ends the run with `Command(goto=END)`,
  which LangGraph honors directly and which therefore **bypasses the
  `after_agent` node**. That is fine for most middleware and fatal here, because
  `_should_generate_title` requires *exactly one* user message: miss the first
  turn and the second turn has two, so the conversation stays *New Conversation*
  **permanently**. The worker's existing `_ensure_interrupted_title` — written
  for cancelled runs — now runs on every terminal status instead of only
  `interrupted`. Its cost on the ordinary success path is **one**
  `aget_tuple`, and the ordering matters: `_checkpoint_title` is read *before*
  `wait_for_prior_finalizing`, because that wait is an unbounded poll loop that
  used to be reached only by cancelled runs. Widening the guard without moving
  the read first would let one stuck older run hold up the finalization of every
  completed run on the thread. Do not narrow the guard back to `interrupted` to
  save the read either: the failure it prevents is silent and permanent.
- **The per-run preference is a one-way opt-out, and the model name is
  validated.** `apply_auto_title_preference` (in `config/title_config.py`, so
  both the lead-agent factory and the run worker resolve it the same way) layers
  two context keys on the operator's block. `auto_title_enabled: false` disables
  renaming for the run; an explicit `true` deliberately changes nothing, so a
  browser can never switch on a feature the operator turned off — the same
  contract as `memory_enabled` (§ *Long-term memory off by default*).
  `auto_title_model_name` is checked against `app_config.models` and **dropped**
  when it names a model the operator has not configured; that string arrives
  from a client, and honoring it unchecked is how a client picks the run's
  model. A config object with no `models` attribute at all means "no catalog to
  check against" and accepts the name — not the same as a configured-but-empty
  catalog, which rejects everything.
- **Three states for the model, and two of them look alike.** The key being
  **absent** means "keep `config.yaml -> title.model_name`"; the **empty string**
  means "clear it — rename without a model call". Collapsing them is the silent
  regression: send `""` for both and a user who configured a title model server
  side quietly stops getting it; omit for both and a user who asked for no model
  call quietly starts paying for one. The account store, its route and the
  browser's copy keep the same three states (key absent / `""` / a name; `null`
  on the wire reads as absent), and `autoTitleRunContext()` omits the key rather
  than sending `undefined`.
- **The preference is the account's, and the Gateway applies it at run
  admission.** It used to live only in the browser that set it, so a run that
  never saw that browser — another device or origin, the PWA, an IM channel, the
  scheduler, an extension or workflow child run, a queued input — was renamed
  regardless; that was the reported bug, "the setting is being ignored". It is
  now `auto_title` in `{base_dir}/users/{user_id}/ui_state.json`
  (`get_auto_title_preference`, merged through the same locked writer as the
  chat folders), served by `GET`/`PUT /api/settings/auto-title`, and `start_run`
  reads it for the run's **owner** right after the user context is injected
  (`apply_stored_auto_title_preference`). Every run start passes there, which is
  why the read is at admission and not in each caller. Two rules a refactor must
  keep. **Opt-out is AND**: a stored `false` beats a request's `true` (a stale tab
  must not re-enable what the user switched off elsewhere), a request's `false`
  stays, and `true` is never written into the run, so the harness keeps its
  one-way contract. **The model is the request's when the request carries the
  key** (`""` included), else the stored one. A store that cannot be read is
  logged and the run is admitted; the read runs in a worker thread
  (`test_run_start_reads_the_stored_auto_title_preference_off_the_loop` asserts
  the value reached the run, because a swallowed blocking error would only log).
  The terminal UI and the embedded `DeerFlowClient` do not go through the
  Gateway and keep `config.yaml`, by design. Test trap: admission reads the real
  DeerFlow home, so `tests/conftest.py` stubs `get_auto_title_preference` to the
  default whenever `app.gateway.services` is loaded; a test of the stored value
  re-binds the real reader.
- **An opted-out run writes no fallback title either.** The worker's end-of-run
  fallback (`_ensure_interrupted_title`) is skipped, before any wait, when the
  run context says `auto_title_enabled is False` — with or without an
  `app_config`; without one it used to fall back to the global title config and
  rename an opted-out chat anyway. The guard keeps only that boolean: an earlier
  version kept a local copy of the run context, which pinned the run journal past
  the run.
- **The browser is a cache that writes through.** `AutoTitlePreferenceSync`
  (mounted in `workspace-content.tsx`) adopts the account value once per
  workspace session and account; every explicit change goes through
  `setAutoTitlePreference` (`core/settings/auto-title-sync.ts`), which updates
  the local copy at once and PUTs the full value, one save at a time in the order
  made, rolling the switch back with a toast to the last value the server
  confirmed when the newest save fails. A new writer that calls
  `setSettings("autoTitle", …)` directly changes this browser only. An
  unreachable Gateway is "unknown", never on or off, and the static demo stays
  local. **The upgrade case is deliberate:** the GET cannot tell "never set" from
  an explicit `true`, so a purely server-authoritative first hydration would
  switch renaming back on for exactly the people who had turned it off. The first
  hydration in a browser without the per-browser marker
  `deerflow.auto-title.server-synced` uploads a non-default local value when the
  account still reads as the default; after any successful sync the account
  wins. The GET answer carries `"stored": bool` (`get_auto_title_account_state`,
  pinned by `test_get_tells_a_never_set_account_from_an_explicit_on`), and the
  client (`parseAutoTitleAccountState`) uploads only on `stored: false`, so an
  origin first opened after the upgrade never overwrites an explicit "on" saved
  from another device; both would otherwise read as `{"enabled": true}`. A
  Gateway without the flag falls back to the shape check. The run context reads the in-memory settings snapshot the switch renders,
  not `localStorage`, so a browser whose storage throws still sends its opt-out.

**Where it's wired.**

| Piece                                                     | Location                                                                                                       |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| The hook, and the assistant-message selection             | `backend/packages/harness/deerflow/agents/middlewares/title_middleware.py`                                      |
| The per-run resolver (pure, shared by both call sites)    | `backend/packages/harness/deerflow/config/title_config.py` (`apply_auto_title_preference`)                      |
| Applied to the config the middleware chain is built from  | `backend/packages/harness/deerflow/agents/lead_agent/agent.py` (`_assemble_lead_agent`)                         |
| Clarification / cancellation fallback                     | `backend/packages/harness/deerflow/runtime/runs/worker.py` (`_ensure_interrupted_title`, now on every status)   |
| Context allowlist (without it the toggle is a no-op)      | `backend/app/gateway/services.py` (`_CONTEXT_CONFIGURABLE_KEYS`)                                                |
| Operator master switch, for the greyed-out toggle          | `backend/app/gateway/routers/features.py` (`auto_title` in `GET /api/features`)                                |
| Per-account store and route                               | `deerflow/config/user_ui_state.py` (`get_`/`set_auto_title_preference`); `GET`/`PUT /api/settings/auto-title` in `app/gateway/routers/settings.py` |
| Applied at run admission                                  | `backend/app/gateway/services.py` (`apply_stored_auto_title_preference`, called in `start_run`)                  |
| Browser copy, sync and the run-context keys               | `frontend/src/core/settings/{local,auto-title-api,auto-title-sync}.ts`, `components/workspace/settings/auto-title-preference-sync.tsx`, `frontend/src/core/threads/run-context.ts` (`autoTitleRunContext`) |
| Settings page                                              | `frontend/src/components/workspace/settings/auto-title-settings-page.tsx`                                       |
| i18n                                                       | `core/i18n/locales/{en-US,zh-CN}.ts` + `types.ts` (`settings.autoTitle.*`)                                      |

**No new config keys.** The page reads `title.enabled` and `title.model_name`,
which already existed, so `config_version` is deliberately **not** bumped and the
Helm chart copies are untouched. Adding a key here later does need the full
`scripts/check_config_version.sh` dance described at the top of this section.

Pinned by `backend/tests/test_auto_title_preference.py` (the hook identity, the
final-answer prompt, the opt-out direction, the dropped model name, the three
model states, the context allowlist, and `TestTheStoredPreferenceAppliesAtAdmission`
driving the real `start_run`: a stored opt-out wins over an explicit `true`, the
stored model fills only an absent key, an IM-shaped run reads its connection
owner's preference and never another user's, a store failure admits the run;
plus `test_an_opted_out_first_turn_gets_no_fallback_title` for the worker),
`test_user_ui_state.py` and `test_auto_title_settings_router.py` (normalization,
replace semantics, the absent key staying absent on the wire, per-user scoping,
no clobbering of the chat folders), and on the frontend
`tests/unit/core/threads/auto-title.test.ts` (the wire shape of the three
states, every send path, the default, the merge for settings written before the
toggle existed, the snapshot read), `core/settings/auto-title-sync.dom.test.tsx`
(adopt, upload once, roll back, order of saves) and
`settings/auto-title-settings-page.dom.test.tsx`, plus
`frontend/tests/e2e/auto-title-settings.spec.ts` for the page itself: the
default-on toggle, the picker starting on *Server default*, a model pick and
*No model call* reaching the account as a name and as `""`, switching off
reaching the next run, an account value saved elsewhere winning in a fresh
browser, and the greyed-out toggle explaining the operator's `title.enabled`.

**Verify it works.**

```bash
cd backend && uv run pytest tests/test_auto_title_preference.py tests/test_auto_title_settings_router.py tests/test_user_ui_state.py tests/test_title_middleware_core_logic.py tests/test_title_generation.py tests/test_features_router.py -q
cd backend && uv run pytest tests/blocking_io/test_run_start_config_reads.py -q
cd frontend && corepack pnpm test auto-title lazy-panels
cd frontend && corepack pnpm test:e2e auto-title-settings
```

Then end-to-end (`make dev`): open **Settings → Conversation titles**, leave it
on, start a chat and confirm the sidebar entry changes **only after the answer
finishes** (and that **Rename** in the chat's ⋯ menu works at that same moment).
Pick a model in the dropdown and start another chat — the new title should read
like a summary rather than a truncation. Turn the switch off, start a third chat,
and confirm it stays *New Conversation*; then open the workspace in a second
browser, or message the bot from a connected IM channel, and confirm that chat
stays unnamed too.

### 34. Local models get as much parallelism as the GPU actually has

Enable subagents, pick a local model, ask for five things at once, and the fork
dispatched three of them concurrently — because `subagent_runtime.max_running`
is 3. That number is chosen once, at startup, with no idea which model the work
will land on. For a hosted model it is the right shape. For a 20 GiB model on a
24 GiB card it is a number about the wrong resource.

**Nothing failed, which is why nobody noticed.** Ollama does not reject an
over-dispatch. One model, more concurrent requests than `OLLAMA_NUM_PARALLEL`
slots: the extras queue *inside the daemon*, invisible to the Gateway, while
each subagent's own `timeout_seconds` runs down against a request that has not
started. Two different local models that do not co-reside — an Ultra-mode lead
on one and subagents on another (§3), or a cost-routing rule that picked a
second one (§15) — and the daemon evicts one to load the other, on every
alternation. Both look identical from outside: local subagents are slow, and no
log says why. That is the same class of silent failure the ComfyUI GPU arbiter
was built for (§23), one layer down.

So the gate asks the question per dispatch instead of once per process, against
numbers the sync already measured. Five subagents on a model that fits once run
one at a time; on a model the card holds twice, two at a time; on models that
co-reside, all of them at once. Four properties are load-bearing:

- **"Fits twice" is two different questions, and answering both with one number
  gets one of them wrong.** Ollama never loads a second copy of a model it
  already has resident — concurrency there is `OLLAMA_NUM_PARALLEL` slots
  against the one copy, whose KV cache `scripts/sync-ollama-models.py` already
  sized for exactly that many slots (§30). Distinct models each need their own
  residency, so those are bounded by a VRAM ledger instead. A single
  "max concurrent local subagents" knob cannot express both.
- **Strict FIFO, deliberately at some cost to throughput.** Admitting a small
  model past a queued large one is free throughput and unbounded starvation for
  the large one, which is the failure the gate exists to prevent rather than a
  tuning opportunity. A model whose footprint exceeds the whole card is charged
  the whole card, so it runs *alone* rather than *never* — it is not
  un-runnable, it is offloaded and slow (§30).
- **The wait is bounded by its own timeout, not by the process one.**
  `subagent_runtime.queue_timeout_seconds` is 300s and bounds a wait for a
  process slot. Reusing it here would fail the fifth of five deliberately
  serialized subagents for being fifth, turning a slow answer into a failed one
  — the fix causing a worse symptom than the bug.
  `local_model_capacity.queue_timeout_seconds` is 1800s for that reason. When it
  does expire the subagent fails as an *admission* failure
  (`LocalModelResidencyTimeout` subclasses `SubagentCapacityError`), so it never
  reads as the delegated work having failed. The wait it bounds is not *new*
  wall-clock time — three sub-agents on a card that holds one take the same
  three slots of time whether the daemon serializes them or this does; what
  changes is that the waiting is visible, bounded, and tunable instead of
  happening inside Ollama. One consequence is worth knowing: the parent's poll
  window is derived from `subagents.timeout_seconds` (1800s → ~1860s) and it
  starts at dispatch, so a serialized batch whose *total* time exceeds that
  window loses its last item to the parent's timeout. That ceiling is unchanged
  by this feature — it applied to the invisible daemon queue too — but it is now
  a number you can reason about.
- **Unknown means ungated, never guessed.** No `ollama.vram_gb`, a hosted
  model, an entry with no `size_bytes`: every one of those dispatches exactly as
  it did before this feature existed. Inventing a footprint would serialize work
  on precisely the deployments that gave the gate the least information.

**Where the numbers come from, and the one new field.** `size_bytes` and
`num_ctx` were already written per entry; the missing term was the KV cache's
per-token cost, which the sync computes for its own sizing and threw away. It is
now written as `kv_bytes_per_token`, so the Gateway can price a model's resident
footprint as *weights + the cache for the window this entry asks for* rather
than weights alone. It is a property of the model, not of this machine, so it
does not go stale when `num_parallel` changes. A config synced before this
change carries no such field; that model is costed at its weights and flagged as
an estimate — it under-counts, which still bounds dispatch better than not
bounding it, and `make dev` re-runs the sync anyway.

**What it deliberately does not do.** It does not consult the daemon. The
ComfyUI arbiter re-reads residency from the services on every acquire because
another process owns that state; this gate arbitrates *this* process's own
dispatches against measurements the sync already took, so bookkeeping is
authoritative and no HTTP round trip sits in front of a subagent. It also does
not stop a local lead and a local subagent from evicting each other — that is
inherent to choosing two models, is already warned about at sync time by
`vram_contention_warning`, and no admission policy can fix it. And it assumes
one Ollama host: a `models:` list split across two machines' daemons would be
costed against one budget.

| Piece            | Where                                                                                  |
| ---------------- | -------------------------------------------------------------------------------------- |
| Plan and gate    | `deerflow/subagents/local_residency.py`                                                |
| Config           | `subagent_runtime.local_model_capacity`, top-level `ollama:` (`deerflow/config/ollama_config.py`) |
| Acquisition      | `SubagentExecutor._aexecute` — inside the process capacity slot, around the whole run   |
| Footprint metadata | `scripts/sync-ollama-models.py::render_entry`, `ModelConfig.kv_bytes_per_token`       |
| Tests            | `backend/tests/test_subagent_local_residency.py`, `test_subagent_executor.py`, `test_sync_ollama_models.py` |

### 35. The sidebar list that scrolled to nowhere

Past 60 rows (`VIRTUALIZATION_THRESHOLD`) the sidebar's chat lists virtualize,
and virtualization here is unusual in one way: the lists do **not** own a scroll
container. Folders (§32) mean there are several lists — one per open folder plus
the root list — and they all scroll inside the sidebar's single
`[data-sidebar="content"]`. So each list has to tell `@tanstack/react-virtual`
its own offset inside that shared container, as `scrollMargin`. That number is
what maps a scroll position onto a row index.

**It was measured once, in a layout effect keyed on the list's own item count.**
Everything that moves a list sits *above* it and moves without that count
changing:

- a folder expands one render after mount, when the per-browser expanded set
  hydrates from `localStorage` (§32) — several hundred pixels, on the very first
  paint the user sees;
- the channels list swaps its skeletons for rows, and the nav list grows an
  "Agents" row, when their queries resolve;
- the window resizes, or a font lands and reflows a section above.

**A stale margin does not misplace a row — it selects the wrong rows.** The
virtualizer picks which items to mount from `scrollOffset` against the margin,
then the component positions each mounted row *relative to its own container*.
The choosing is wrong and the positioning is right, so the mounted rows are drawn
a fixed distance below the band the reader is looking at, and that band is empty.
Conversations in it cannot be scrolled to: they are not in the DOM while their
region is on screen, and scrolling further only slides the hole along. At the
very bottom the range clamps to the last index, so the newest and the oldest
handful still render — which is exactly why this reads as "the middle of my
history is gone" rather than "the sidebar is broken".

**And it is worst after a restart**, which is the part that made it look
haunted. A warm client-side navigation already has the sections above the list
cached at their final heights, and any later page of chats changed the item
count and silently re-measured. A cold load is the one case where every section
settles *after* the single measurement and nothing changes the count again.

The fix is in `frontend/src/components/workspace/thread-list-virtualizer.tsx`:
`useThreadListScrollMargin` keeps the number honest for as long as the list is
mounted, from three signals, because no one of them covers the others.

- **Every render, in a layout effect with no dependency list.** A re-render is
  the cheapest signal that this subtree moved — an opening folder is exactly
  this — and a layout effect lands the correction before the browser paints the
  wrong window. The write is guarded by an equality check, so a no-op
  measurement costs two `getBoundingClientRect` calls and no render.
- **A `ResizeObserver` over the scroll container, the list, and the container's
  own sections**, with a `MutationObserver` keeping that set current as sections
  mount and unmount. A sibling section growing re-renders *it*, not this
  component, so React alone never reports it — this is the cold-load case, and
  the sidebar renders several of its sections conditionally, so the set of boxes
  to watch is not fixed at mount.
- **A passive `scroll` listener as the backstop.** The margin is
  scroll-invariant (`rootTop - parentTop + scrollTop`), so re-reading it during
  a scroll is free of side effects and self-heals anything the observers missed
  before the reader can reach a row a stale margin would have hidden.

**Do not collapse the three into one.** They fail in different directions: the
render pass cannot see a sibling grow, the observers cannot see a change that
resizes no box, and the scroll backstop only fires once the reader has already
started moving. Each on its own leaves a real path to the same silent hole.

**Not addressed here, deliberately.** `MAX_VISIBLE_THREADS` in
`thread-list-model.ts` still bounds the sidebar at 200 non-pinned conversations
and turns pagination off at that point — filed and unfiled alike, since folders
partition the same loaded window. That is a deliberate performance bound with
its own tests, not the bug above; conversations past it are reached from the
chats page, and raising it is a separate change with its own measurements.

While in the same file: **Move to folder ▸ New folder** created the folder and
left the conversation where it was. The entry reads as one action, and the
folder appearing made it look like the action had happened, so the chat quietly
stayed in the list. The create dialog now carries the thread it was opened from
and files it as soon as the folder is named; opened from the `+` in the group
header there is no thread and nothing moves.

| Piece                          | Where                                                                                     |
| ------------------------------ | ----------------------------------------------------------------------------------------- |
| Margin measurement + observers | `frontend/src/components/workspace/thread-list-virtualizer.tsx` (`useThreadListScrollMargin`) |
| Sidebar tree that moves it     | `frontend/src/components/workspace/recent-chat-list.tsx`                                    |
| Unit tests                     | `frontend/tests/unit/components/workspace/thread-list-scroll-margin.dom.test.tsx`, `thread-list-virtualizer.test.ts` |
| E2E                            | `frontend/tests/e2e/sidebar-long-chat-list.spec.ts`, `sidebar-chat-folders.spec.ts`         |

**On testing this.** The unit tests drive each signal directly — happy-dom has
no layout engine, so the rects are stated by the test and the observers are
fired by hand — and five of the eight go red against the single-measurement
version. What they cannot prove is that a real browser agrees, so
`sidebar-long-chat-list.spec.ts` seeds 80 root conversations and 30 in a folder,
loads every page first (so no later fetch can re-measure for it), opens the
folder, and asserts that the sidebar's visible band actually contains
conversation rows. Zero rows in the band *is* the bug, stated the way the user
meets it.

### 36. A conversation remembers which model it was on

Every chat already had its own model, subagent model, mode and reasoning effort (§16): selecting one in an open chat never touched another. But the selection lived only in `localStorage`, which knows about the conversations **this browser** has touched, under **this origin**, since the last time site data was cleared. Everywhere else there was no override to read, so the composer fell back to the app default — and opening an older conversation showed whichever model happened to be selected last rather than the one it had been talking to.

Two things were wrong, and the second one was worse because it happened on every single new chat:

- **A conversation this browser had not seen had no record at all.** Reaching the same server from a phone, from a second browser, or after a site-data clear meant every chat looked identical. So the selection is now written onto the **thread's own metadata** (`deerflow_workflow`) as well: model, subagent model, mode, reasoning effort. A chat with no local override adopts what the conversation recorded; a chat that *has* one keeps it, because that is what the user is looking at right now. The local store stays the fast path — it is read synchronously during render, while metadata arrives with a fetch — so this is a seed, not a replacement.
- **A new chat forgot its model on its first turn.** A brand-new chat is addressed by a client-generated placeholder id until the first send, and the backend then assigns a *different* id. Every per-conversation key is stored under the thread id, so the moment the conversation became real its selection was orphaned under the placeholder and the composer snapped back to the app default — having just answered on the model the user picked. `onStart` now carries the override across (`copyThreadContextOverride`) and records it under the real id.

**A fallback is not a choice.** The composer resolves a model and mode the moment the model list loads, before a chat's metadata has arrived — on a second device, on every chat after the first, because the model list is cached app-wide. Passwordless mode has no account sync, and there that fallback used to be pinned as the chat's own override, so the recorded workflow was refused as "this browser already has a selection" and the next edit PATCHed the fallback over the record. `resolveThreadContext` now repairs only keys the chat already overrides and puts everything else in the in-memory base.

**Changing a model is not activity.** The sidebar is recency-ordered, so a metadata PATCH that bumped `updated_at` would shove the conversation to the top the moment its model changed — reshuffling the list under the user's cursor. The workflow key therefore joins the pin/archive/folder keys in the Gateway's narrow "placement" exemption, with its own strict value guard: an unknown key or a non-string value falls through to the ordinary path rather than inheriting the exemption. That guard is the load-bearing part — a loose one hands the exemption to arbitrary metadata writes and the sidebar quietly stops re-sorting.

**A conversation an extension started shows the model its run used (2026-11-29).** The owner asked that the sub-conversations of §59 show the model they ran on. A thread an extension creates (a Script workflows `agent()` step, §44) carries no `deerflow_workflow`, and its run names no model, so the seed had nothing to read: the picker showed this browser's default, and the record effect then PATCHed that default onto the child as its `deerflow_workflow`. From then on every device seeded the wrong model, silently, because the write is placement-only. The seed now reads the runs too:

- **The run reports its model.** `RunResponse.model_name` (`backend/app/gateway/routers/thread_runs.py`) is filled from `RunRecord.model_name`: the requested name at admission, the effective one after the agent's default, `models[0]` or a fallback was resolved, and `null` when none was recorded. Every route built on `_record_to_response` returns it: `/runs`, `/runs/page`, `/runs/{run_id}` and the run-create responses. No migration. The browser reads it as `AppRun.model_name` through `latestRunModelName`: `undefined` while the runs load, then the newest run's non-blank model (the list is newest first), or `null`.
- **`seedThreadWorkflow` decides.** An ordinary chat keeps its record; with none it waits for the runs, then adopts the last run's model, or nothing. A one-turn model choice would make "the last run" misreport the conversation's selection, so the record wins wherever there is one. A thread whose `deerflow_origin.kind` is `extension` always waits for the runs: the run's model replaces the record's `model_name`, the record's other fields stay, and the differing record is rewritten once. With neither a record nor a run model it keeps waiting, so the browser's default is never written onto a child; a failed runs read counts as no run model. While the seed waits, the record effect waits too.
- **Only a run the extension started is the witness (`runModelSeed`).** The runs list is read newest first, and a run counts as the extension's when its server-owned `metadata.deerflow_origin.kind` is `extension` (the Gateway stamps it on `AgentRuns` launches and drops client copies). Once a run the user started from the composer is newer, the child is a conversation like any other: its record wins, so a model chosen for one turn ("Main task, this turn", which puts that model on the run) never becomes its selection or its record. A later run the extension starts makes its model the witness again.
- **A local copy of a stale record is not the user's choice.** `localSelectionWins` keeps a selection this browser holds, with one exception: a local `model_name` equal to the stale record the run's model replaces. An older build copied that record into the browser's own override on a child's second open, so without the exception the fix would stay invisible in exactly the browsers that had opened a child twice. The cost: a model picked in an extension's thread without sending is replaced by the run's model on the next open.
- **The mount race.** With metadata and runs both cached, the seed and the record effect run in one commit, and the record effect PATCHed the pre-seed context. It now waits for the seed's context (`seedContextRef`), and only when `applyWorkflow` reports that it applied the seed, so a local selection that wins over the record is still recorded on mount, as before.
- **No new request.** Both routes read the runs with `useThreadRuns` on `useThreadStream`'s query key. The custom-agent route (`app/workspace/agents/[agent_name]/chats/[thread_id]/page.tsx`) had no seed or record at all and showed the account preference over the agent's model; it now wires the hook too, without the promotion record, which that route never had.

Unchanged: which model a workflow child runs on (§44), and the mode and effort a child shows, still the user's defaults because child runs send no mode keys.

| Piece                          | Where                                                                                            |
| ------------------------------ | ------------------------------------------------------------------------------------------------ |
| Pure model (read/narrow/diff, `latestRunModelName`, `runModelSeed`, `seedThreadWorkflow`, `localSelectionWins`) | `frontend/src/core/threads/thread-workflow.ts` |
| Seed + record + promotion      | `frontend/src/components/workspace/chats/use-thread-workflow-memory.ts` (params `runModelName`, `preferRunModel`; `applyWorkflow(workflow, recorded) => boolean`), wired in `chat-instance.tsx` and in `app/workspace/agents/[agent_name]/chats/[thread_id]/page.tsx` (no promotion there) |
| Run's effective model          | `RunResponse.model_name` in `backend/app/gateway/routers/thread_runs.py`; `AppRun.model_name` in `frontend/src/core/threads/types.ts` |
| Metadata key + value guard     | `backend/packages/harness/deerflow/persistence/thread_meta/base.py` (`is_valid_thread_workflow`) |
| PATCH exemption                | `backend/app/gateway/routers/threads.py` (`_UI_PLACEMENT_METADATA_GUARDS`)                        |

Pinned by `backend/tests/test_thread_runs_page.py::test_run_reads_return_the_effective_model` (the field on `/runs`, `/runs/page` and `/runs/{run_id}`) and `::test_run_reads_return_the_origin_of_a_run_an_extension_started` (the run's `deerflow_origin`, which `runModelSeed` reads); `frontend/tests/unit/core/threads/thread-workflow.test.ts` (`latestRunModelName`, `runModelSeed`, `seedThreadWorkflow`, `localSelectionWins`, among them "a local copy of the stale record the run's model replaces does not" and "once the user runs an extension's thread, its record wins again"); `frontend/tests/unit/components/chats/thread-workflow-memory.dom.test.tsx` ("an extension's thread with no model anywhere yet records nothing", "for an extension's thread the run's model beats a stale record, which is rewritten once", "seeding on mount does not write the context the seed replaces", "a local selection that wins over the record is recorded on mount", "a one-turn model on its newest run never becomes its selection"); and `frontend/tests/e2e/child-thread-model.spec.ts` (a child, a child carrying a default an older build recorded, a child the user ran with a one-turn model, and a custom agent's child; the mock's `MockThread.run_model_name` and `run_origin`).

**Verify it works.**

```bash
cd backend  && uv run pytest tests/test_thread_workflow_metadata.py tests/test_thread_runs_page.py -q
cd frontend && pnpm test thread-workflow thread-context-account-boundary
cd frontend && pnpm test:e2e thread-workflow-memory child-thread-model
```

Then end-to-end: pick a distinctive model in a chat and send; open a different conversation and confirm the picker changes to *that* chat's model rather than staying on the last one; start a new chat, pick a model, send, and confirm the picker still shows it after the answer lands. Then open a Script workflows `agent()` step under its conversation (§59) and confirm the picker shows the model its run used, not the account default or `models[0]`.

### 37. Updating the browser and search image on demand

Camoufox and the bundled SearXNG image already refresh themselves — daily, on a timer or throttled at launch (see *Automatic updates*). This adds the **Settings → Maintenance → Update now** button for the case that throttle is in the way: page fetches started failing, or search stopped returning results, and the answer is "pull the newer build now" rather than "wait until tomorrow". Without it the only route was an SSH session on the host running `make auto-update`, which is precisely the thing a self-hosted box is supposed to spare you.

It drives `scripts/update_camoufox_searxng.py` — the same implementation the Makefile target and the launch hook use, imported by path rather than reimplemented, so the three cannot drift. Four properties hold it up, each a way the button could be worse than not existing:

- **Single-flight.** Two concurrent `camoufox fetch` / `docker compose pull` runs fight over the same files, and nothing downstream would report the corruption. A second request while one is in flight is refused, not queued.
- **The POST returns without doing the work.** A Docker pull takes minutes; holding the HTTP request open outlives every reverse-proxy read timeout, so the user would see a 504 for a refresh that actually succeeded. The request starts the run and the page polls — and only while a run is in flight, so an idle settings page never talks to the gateway on a timer.
- **One component cannot sink the other.** A machine with no Docker still gets its browser refreshed; a raising or hanging component is reported as `failed`/`timeout` and the other still runs. The outcome per component is shown, including "not in use — skipped", because a silent success on a component that was never touched is a lie.
- **Admin-gated, and no caller input.** This runs commands on the host. The work is a fixed pair of actions with no parameters, so nothing from the request reaches a command line, and the route is gated like multi-user mode on top of that.

| Piece                | Where                                                                              |
| -------------------- | ---------------------------------------------------------------------------------- |
| Single-flight runner | `backend/app/gateway/dependency_update.py`                                         |
| Routes               | `GET`/`POST /api/settings/update-dependencies` in `backend/app/gateway/routers/settings.py` |
| Client               | `frontend/src/core/settings/dependency-update.ts`                                  |
| Settings page        | `frontend/src/components/workspace/settings/maintenance-settings-page.tsx`         |

**Verify it works.**

```bash
cd backend && uv run pytest tests/test_dependency_update.py -q
```

Then end-to-end: **Settings → Maintenance → Update now**, and confirm the button goes to "Updating…", the per-component outcome appears when it finishes, and a machine without Docker reports the SearXNG half as skipped rather than failed.

### 38. Renaming a conversation on demand, on a model you pick

§33 made the automatic rename a setting; it still fires exactly **once**, at the
end of the first turn, on whichever model `config.yaml -> title` names. That is
the wrong moment often enough to matter. A conversation that opened with "quick
question about the build" and turned into a three-hour refactor is still filed
under the quick question, and the only fix was the ⋯ menu's **Rename** and a
name typed by hand.

**Auto rename** is the same machinery behind a button in the chat header. Press
it, pick a model, press **Run**, and the conversation is renamed from what is
actually in it now. The model is chosen per press rather than per install,
because the choice is a different one here: the automatic rename runs on every
new conversation and wants a cheap model, while a deliberate rename of a
conversation that mattered can afford a good one.

**What the model is shown is the narrow part, and it is the whole feature.** The
automatic rename runs *inside* the graph, with the turn's messages in hand. This
one reads a persisted checkpoint back, where a turn looks nothing like what the
user saw: tool-call scaffolding with empty content, `hide_from_ui` reminders,
and — on an **Ultra** or Democracy turn — the entire subagent deliberation,
because a `task` result is a `ToolMessage` and carries every word the panel
exchanged. That transcript is routinely an order of magnitude longer than the
answer, so feeding it to a title model does not merely waste tokens: it
*dominates* the prompt, and the conversation ends up named after the models
arguing with each other rather than after the reply on screen.
`extract_visible_exchanges` therefore drops `ToolMessage`s outright, drops
anything the UI hides, and takes as the answer for a turn the **last** AI
message that carries text — the final answer, not the scaffolding that preceded
it. The user's own words win over the model-facing rewrite
(`original_user_content`), so a turn with an attachment is titled from the
question rather than from `<uploaded_files>`.

- **Two calls, and merging them is the regression.** `POST
  /api/threads/{id}/title/suggest` only *reads*: it returns a title and the
  client applies it through the ordinary rename. A rename is a checkpoint write
  and the Gateway refuses one with **409** while a run is in flight, which only
  `POST /{id}/state` enforces (it holds `reserve_checkpoint_write`). Writing the
  title on the suggest route too would put that rule in a second place that
  cannot honour it. On the client the same reasoning runs the other way:
  `useAutoRenameThread` *delegates* to `useRenameThread` rather than
  re-implementing its cache dance — cancel pending snapshot reads **before**
  writing the title into the caches, or a list response that started earlier
  restores the old name a moment later.
- **An unconfigured model is refused, not swapped.** This is a deliberate
  divergence from §33. `apply_auto_title_preference` *drops* a model name the
  operator has not configured, because the run must still finish; here the user
  pressed a button naming a model, so going ahead on a different one spends
  their money on a choice they did not make. It is a **400**, and the dialog
  shows the Gateway's own words. The name arrives from a browser and selects
  what spends money, so it is checked against `app_config.models` either way.
- **`runs:create`, not `threads:read`.** The route reads no more than `GET
  /{id}/state` already hands the same caller, but it spends a model call doing
  it, so a read-only role must not be able to press it. `owner_check` scopes it
  to the caller's own conversation, and it is deliberately read-style (no
  `require_existing`) so a thread predating `threads_meta` can still be renamed.
- **The operator's master switch covers the button too.** `title.enabled: false`
  is how an operator stops DeerFlow spending model calls on names, and a manual
  rename spends the same kind of call — honouring the switch only on the
  automatic path would leave a button that quietly bills them for the thing they
  turned off. The route answers 404 and the header hides the button on the same
  `GET /api/features` flag the Settings page greys its toggle on. Nothing else in
  the suite notices if this is dropped, because the button still works.
- **It is billed to the conversation.** A new `title` auxiliary sink, alongside
  memory / suggestions / input_polish / goal. A user-triggered paid call that
  nothing counts makes the chat header understate the thread by exactly the
  amount the user chose to spend on naming it.
- **One preference, two entry points.** The dialog reads the same
  `autoTitle.modelName` that **Settings → Conversation titles** does and saves a
  pick through `setAutoTitlePreference`, so it reaches the account (§33) and a
  model chosen here is already chosen there, on every device; a failed save rolls
  the remembered pick back quietly, since the rename itself already succeeded.
  With the user's switch **off** the button stays, and its tooltip and the
  dialog say it renames this conversation once and leaves the setting off — a
  hidden button would read as the opt-out having broken manual renaming. A stored name that has
  since left `config.yaml` falls back to *Server default* rather than
  preselecting a value the Gateway would refuse. The dialog's picker is the
  shared `ModelSelect` (§8) — its "no model call" row is deliberately **absent**,
  because a rename with no model call just truncates the first message, which is
  not worth a dialog and a button press.

**Where it's wired.**

| Piece                                                | Location                                                                          |
| ---------------------------------------------------- | --------------------------------------------------------------------------------- |
| Visible-exchange extraction (pure, the Ultra rule)   | `backend/packages/harness/deerflow/utils/title_transcript.py`                      |
| The route                                            | `POST /{thread_id}/title/suggest` in `backend/app/gateway/routers/threads.py`      |
| Cost accounting                                      | `AUX_CATEGORY_TITLE` in `backend/packages/harness/deerflow/runtime/aux_usage.py`   |
| API client                                           | `frontend/src/core/threads/api.ts` (`suggestThreadTitle`)                          |
| suggest → rename                                     | `frontend/src/core/threads/auto-rename.ts` (`useAutoRenameThread`)                 |
| Title cleaning, shared with clean-up mode (§53)      | `clean_title` in `backend/packages/harness/deerflow/utils/title_transcript.py`     |
| Header button and dialog                             | `frontend/src/components/workspace/thread-auto-rename.tsx`                         |
| Mounted in both chat headers                         | `components/workspace/chats/chat-instance.tsx`, `app/workspace/agents/[agent_name]/chats/[thread_id]/page.tsx` |
| i18n                                                 | `core/i18n/locales/{en-US,zh-CN}.ts` + `types.ts` (`autoRename.*`, `tokenUsage.autoRenameCost`) |

**No new config keys.** The route reads `title.max_words` / `title.max_chars` /
`title.model_name`, which already existed, so `config_version` is deliberately
**not** bumped and the Helm chart copies are untouched.

**Verify it works.**

```bash
cd backend && uv run pytest tests/test_thread_title_suggest.py tests/test_aux_usage_wiring.py -q
cd frontend && corepack pnpm test auto-rename
cd frontend && corepack pnpm test:e2e auto-rename
```

The shared-preference pin is `thread-auto-rename.dom.test.tsx` ("the picked
model is the model that runs…", "the remembered model is where the picker
starts", and the tooltip and dialog note with the switch off); it replaced a
source-text check in `auto-rename.test.ts`.

Then end-to-end (`make dev`): open a conversation with at least two turns, press
**Auto rename**, pick a model, press **Run**, and confirm the header *and* the
sidebar entry both change. Run one Ultra/Democracy turn first and confirm the
name describes the answer rather than the panel's deliberation. Press it while a
run is in flight and confirm the failure is the rename's own 409 message, not a
silent no-op.

## Credits

All credit for the underlying system goes to the [ByteDance DeerFlow](https://github.com/bytedance/deer-flow) team. This fork wires convenience features around their work.

### 39. A search backup for a blocked connection

§31 fixed the *defaults* that made search fail on a VPN — the engine mix, the
timeout, and reporting a blocked engine as an error rather than an empty
success. It did not fix the underlying fact, which is that **SearXNG scrapes
consumer engines and therefore inherits your IP's reputation**. From a
commercial VPN exit or any datacenter range, Google, DuckDuckGo, Brave and
Startpage can all block at once; no engine mix survives that, because the block
is at the network tier, before any query is parsed. §31's error is the correct
behaviour and it still leaves the agent with no results.

So `web_search` gains what `web_fetch` already had: a dispatcher with a second
backend. `deerflow.community.web_search.tools:web_search_tool` resolves
`backend:` and an optional `fallback:`, with `DEER_FLOW_WEB_SEARCH_BACKEND`
overriding both — the same resolution order, the same shape, deliberately, so
there is one pattern to learn rather than two.

**The shipped ordering is Tavily first, SearXNG behind it**, while the *code*
default stays `searxng` so a `config.yaml` predating the dispatcher keeps
working untouched. The ordering is a judgement, not a law: a keyed API is
authenticated and so is immune to the IP reputation problem above, which makes
it the one that still answers from a blocked exit. It costs privacy — with this
ordering a query reaches a third party first — and the swap back is two values,
documented in `config.example.yaml` and the README beside the trade itself.

**An unconfigured primary promotes the fallback rather than failing.**
`_backend_is_available` gates *both* slots. A Tavily primary with no
`TAVILY_API_KEY` is not attempted-and-failed; it is skipped, and SearXNG runs as
the only backend with no error at all. This is what makes a Tavily-first default
safe to ship: a fresh clone that has never seen a key searches locally and works,
instead of failing every query on a credential it was never given. Promotion also
consumes the fallback slot, so the promoted backend runs exactly once and reports
for itself — `test_the_promoted_fallback_is_not_retried_as_its_own_fallback`.
The one case that is still attempted is a keyless primary with *no* fallback
configured: there is nothing to promote, and skipping it would turn a missing key
into silence instead of the error the user needs.

**The fallback fires on a raised primary, never on an empty result.** This is
the whole design, and it is §31's distinction re-used one layer up. SearXNG
answers `HTTP 200` with an empty array both when nothing matched and when every
engine was blocked; §31 made the second case raise
`SearxngEnginesUnavailableError` while leaving the first an ordinary success.
The dispatcher keys off exactly that: an exception is a real failure worth
falling back from, an empty list is an answer. Collapsing the two — "no results,
try the backup" — is the tempting simplification and it is silently expensive:
every genuinely zero-match query would spend a metered third-party credit and,
worse, **leave the machine**, which is the one thing the local-first default
exists to prevent. `test_an_empty_result_set_does_not_trigger_the_fallback`
is the load-bearing test, and it is the only thing that goes red when someone
makes that change.

**A key-bearing backend is inert without its key, in either slot.**
`_backend_is_available` asks the provider, and Tavily answers from tool config
or `TAVILY_API_KEY`, each through `resolve_api_key`, so the `.env.example`
placeholder counts as no key. In the *fallback* slot that means a stack naming
`fallback: tavily` without a key behaves as if the fallback were absent: it is
skipped and **the primary's own failure is reported verbatim**, because a Tavily
credentials error would bury the failure the user actually needs to read. That
resolution runs *outside* the dispatcher's try block, so `_web_search_extras`
swallows a config error and lets the env var answer — a missing `config.yaml`
must not take down `web_search` through an availability check.

**Tavily's SDK is synchronous**, so `search_via_tavily` wraps it in
`asyncio.to_thread`. A blocking HTTP call on the agent's event loop stalls every
other in-flight run; `make test-blocking-io` exists for this class of bug, and
`test_search_via_tavily_is_a_coroutine_function` fails loudly if a refactor
unwraps it rather than letting it degrade into a production stall.

**The silent break this change nearly shipped.** `scripts/detect_searxng.py`
decides whether to auto-start the bundled container by grepping the active
config for `deerflow.community.searxng`. The dispatcher names
`deerflow.community.web_search` and selects the engine with a `backend:` key, so
the shipped `config.example.yaml` read as "no SearXNG" and **every launch path
stopped starting the container** — with nothing red anywhere, because `skip` is
a legitimate outcome of that script. `config_uses_searxng` now understands both
shapes, including an omitted `backend:` (searxng is the default) and SearXNG as
the *fallback* of a Tavily-primary stack. The match is scoped to the
`- name: web_search` block rather than the whole file, because `backend:` is not
unique to this entry — `web_fetch` carries `backend: camoufox` — and a file-wide
scan would read a neighbour's key as this one's and start a container nothing
uses. `scripts/wizard/providers.py` writes the dispatcher entry too, so
`make setup` and `make config` produce the same search behaviour.

`scripts/doctor.py` had the same shape of gap, one notch less severe:
`check_web_tool` matches a provider by substring of `use`, and the dispatcher's
path contains neither `searxng` nor `tavily`, so the check still returned `ok`
but with an **empty description** — a diagnostic tool reporting nothing about
what is configured. It now carries a `community.web_search.tools` entry in
`free_providers`, exactly as the web_fetch dispatcher already did. The pattern
worth remembering: **anything that identifies a provider by grepping the `use`
string breaks when a tool becomes a dispatcher**, and the failures are quiet
because each of these scripts has a legitimate do-nothing outcome.

**Why this depth is here and not in an `AGENTS.md`.** `backend/AGENTS.md` is at
its budget: the effective chain it feeds `deerflow/runtime/AGENTS.md` had **47
bytes** of headroom (and `agents/middlewares/` 168) against the 98304-byte hard
limit that `test_agent_guidance_check.py` enforces, so the 1786-byte section
this feature first landed there broke three chains at once. Any guidance
addition to `backend/AGENTS.md` now needs a matching deletion. `deerflow/community/`
has no guide of its own — worth adding, since thirty-odd providers share these
contracts — and a file there would cost the over-budget chains nothing, as they
are siblings rather than descendants.

**What this does not fix.** Page *fetching* has the same IP-reputation problem
and keeps its own answer (`fallback: jina`, §31, plus the stealth options in
§40). Stock quotes are unfixed by either: they fail at the network tier on a
plain HTTP request, so they need a keyed data API rather than a better browser.

### 40. Camoufox was a stealth browser with its stealth switched off

`web_fetch`'s default backend is Camoufox, a Firefox fork whose entire purpose
is defeating bot detection. It was launched like this, and this was the whole
configuration:

```python
AsyncCamoufox(headless=True)
```

Every anti-detection option Camoufox offers was left at its default. The
expensive one is **`geoip`**: with it, Camoufox reads the exit IP and aligns
timezone, locale and geolocation to it. Without it the browser reports the
*host's* timezone and locale while the connection leaves from wherever the VPN
chose — a Swiss exit IP on a browser claiming a different timezone. That
mismatch is a stronger and cheaper signal than anything the fingerprint layer
can fix, and it was being handed over on every fetch by a tool installed
specifically to avoid it. `humanize` (cursor motion) and `block_webrtc` (the
classic way a real address leaks out from behind a proxy) were likewise unused.

All three now default on, and every one is overridable from a `camoufox:` block
on the `web_fetch` entry, with `null` handing a decision back to Camoufox.

**The retry is the part that matters.** These options can fail for reasons that
have nothing to do with the page being fetched: an unsupported keyword on an
older Camoufox, a geoip database that was never downloaded, a `proxy` that is
refusing connections. §31 is the cautionary tale — a browser that was *present*
but unrunnable made every fetch fail while every presence check passed. So a
launch that raises with stealth options is retried **bare**, which is exactly
how it launched before this section existed, and the failure is logged loudly
enough to act on. Stealth is optional; `web_fetch` is not.

Two things that retry must not do, both tested:

- **It must not mask a missing browser.** `_looks_like_missing_browser` is
  checked *before* the retry, so the actionable "run `make fetch-browser`"
  message survives instead of becoming a second identical failure
  (`test_a_missing_browser_still_raises_and_is_not_retried`).
- **It must not fire when there is nothing to degrade to.** With every option
  set to `null` the launch carries no stealth, so a failure is the answer rather
  than the trigger for a pointless second attempt.

**The `proxy` key is deliberately namespaced.** `web_fetch` already documents a
top-level `proxy:` — for the *jina* backend, a different process on a different
network path. Reading that key here would silently repoint a user's jina proxy
at the browser, so Camoufox's proxy lives inside the `camoufox:` block and
`test_the_jina_proxy_key_does_not_reach_the_browser` keeps it that way.

**Not verified end to end in CI.** The option *assembly* and the degradation
path are unit-tested against a stubbed `AsyncCamoufox`; a real launch with
`geoip=True` needs the browser binaries and a geoip database, which the test
environment does not have. The retry is what makes that acceptable: the
un-verified path fails safe, into the launch that was shipping before.

### 41. Subscription accounts in model settings

Settings → Models now connects the operator's ChatGPT, Grok, and Kimi Code
subscriptions and discovers the account catalog. This follows managed models'
effective-snapshot path instead of changing YAML: YAML and manually managed names
win collisions, the current run keeps its snapshot, and later calls observe
refresh/disconnect. Existing API-key and Ollama population remain independent.

The OAuth grants and device-flow secrets live in a separate encrypted store under
runtime-home `subscriptions/`, using the existing managed-model atomic writer and
cross-process config lock. Refresh rotation is serialized across workers; revoked
grants hide discovered models. Device polls are owner-bound, paced and expiring.
Network, encryption and filesystem work stay off the Gateway event loop, with
persistent mutations drained across cancellation.

ChatGPT uses the public SIWC Responses endpoint. Its documented loopback login
cannot return directly from a remote browser to this server. Settings now starts
authorization with server-owned PKCE and accepts a manually pasted loopback
return URL. This removes the script requirement; it is a DeerFlow manual handoff,
not an OpenAI-documented remote-browser flow. A packaged local helper and protected
JSON import remain available as the documented-flow fallback. Both
identity and access grants are signature-verified against fixed OpenAI metadata;
client identity, audience, subject, expiry, scopes and fresh-login nonce are
checked. Pending browser attempts are encrypted, owner-bound, expiring and fenced
by a one-time generation. Only the exact saved loopback origin/path is accepted;
pasted URLs are never fetched. Replacing an attempt or disconnecting invalidates
older completions. Issued registrations survive a failed exchange and disconnect,
without retaining disconnected tokens; valid grants are saved before discovery
so a catalog outage does not strand renewable access. A helper import cannot
replace the server's persisted host identity. Configuration snapshots never wait
on provider HTTP calls.

Grok uses the first-party device protocol and documented subscription proxy,
including its per-model routing header and mandatory streaming. Kimi's supported
third-party path uses a subscription key and the real DeerFlow identity; inherited
non-interactive run policy is checked before auth or inference. No browser cookies
or spoofed CLI identities are used. Account-specific discovery does not promise
inference entitlement; provider limits are surfaced without paid fallbacks.
Subscription usage reports distinct model identities so API price aliases cannot
silently price plan usage as API spend.

**A request that is accepted and never answered (2026-11-11).** A Grok
subscription model could sit on "Working" for ever. One cause was on the client
side and reproducible against a local server that accepts a request and stays
silent: Grok and Kimi subscription models were built with no transport timeout
at all (`connect`, `read`, `write` and `pool` all `None`). They come from the
discovered catalog, so there is no `config.yaml` entry to carry a
`request_timeout`, and with none langchain passes `timeout=None`, which
switches off the SDK's own default. The 240-second `stream_chunk_timeout` only
starts once response headers have arrived; nothing bounded the wait before
them — no SDK retry, no fallback chain, no run-level watchdog.

- **A default transport timeout.** `_SubscriptionChatOpenAI` (the base of
  `GrokSubscriptionChatModel`, `GrokResponsesSubscriptionChatModel` and
  `KimiSubscriptionChatModel`) now sets `httpx.Timeout(240.0, connect=10.0)`
  when neither `timeout` nor `request_timeout` is given. The read timeout is per
  read, so a long generation that keeps sending bytes is unaffected. An explicit
  value is kept; an explicit `None` counts as not given, so there is no way to
  ask for an unbounded wait, and there is still no config key. ChatGPT
  subscription models are a different class (`CodexChatModel`) and were not
  changed.
- **The usual retries, then a visible message.** A stalled request raises
  `openai.APITimeoutError`, already classified transient, and uses the
  configured `llm_call.retry_max_attempts` like every other OpenAI network
  error — three attempts by default, so up to 3 × 240 s of dead air before the
  ordinary error message. This change first gave it a tighter two-attempt
  budget; the 2026-11-10 upstream sync pins the configured budget for SDK
  timeouts (`test_sync_openai_network_errors_exhaust_the_configured_budget`),
  so the override was dropped when the two met in the merge.
- **Grok reasoning is shown.** `reasoning_content` deltas were extracted for
  Kimi only, so a Grok reasoning model looked idle for its whole thinking phase.
  The extraction moved into the shared base class. It is display only: Kimi
  still replays the field in follow-up requests, Grok does not, and the
  Responses-API Grok class is unaffected (its chunks have no `choices`).

Not established: whether the live Grok proxy stalls this way (no credentials
were available, so the fix was tested against fakes), and whether xAI's proxy
emits `reasoning_content` deltas at all. The sync `_stream` path gets the same
transport timeout but still has no chunk timer. Two other suspects stay open: a
429 with a long `Retry-After` is slept through with only a transient toast, and
the chat's "Working (Ns)" counts from turn start whatever the stream is doing,
so a client stall and a server stall look the same. To tell them apart next
time, read `logs/gateway.log`: a pre-header hang used to leave no line at all
for the model call, while the others log "Transient LLM error on attempt" or a
`stream_chunk_timeout` warning. Pins:
`test_subscription_providers.py::test_proxy_requests_are_bounded_unless_the_caller_set_a_timeout`
and
`test_llm_error_handling_middleware.py::test_a_stalled_subscription_request_is_retried_once_then_reported`.

Coverage: `test_subscriptions.py`, `test_chatgpt_subscription_auth.py`, and
`test_subscription_providers.py`; settings tests extend
`model-settings-page.dom.test.tsx`, with the browser workflow in
`subscription-models.spec.ts`. These already run in the mechanical module gates,
so no duplicate post-sync checklist command was added. No existing tests became
obsolete: the legacy Codex provider still has a distinct contract.
The settings workflow checks also prove the administrator can discover the panel;
a separate presence-only test was consolidated into that coverage.
The browser-return workflow replaces the old helper-first UI assertions; the
helper's protocol and signed-grant tests remain useful for its fallback path.

### 42. An edit is progress, so a debug session is not a loop

**Why.** Loop detection stopped real coding work. Its identical-call layer
counted the test command across a whole debug session — edit, run
`pytest -x`, edit, run it again — and the command is byte-identical every
time, so the fifth fix hit the hard limit and the run was forced to a final
answer mid-task; the third already told the model to "wrap up now". Its
frequency layer did the same to `bash`, which a setup-and-test session calls
far more than 30 times in 50.

**What changed.** A model response containing `write_file` or `str_replace`
counts as progress: it drops the read/run calls recorded before it from both
layers, and the run-again-after-an-edit pattern stays under every threshold.
Nothing else was loosened. The same call repeated with no edit between is
still a loop (reads are not progress), re-applying one edit is still caught
(edit entries stay in the history), edits still count toward their own
frequency limit within one window, and a call that already drew a warning keeps
counting even across a save (the warning asks for one, so the save must not
launder the loop). A run that keeps making distinct edits is bounded by its
`recursion_limit`, not by loop detection. Edits made through `bash` (`sed -i`, heredocs) are not
recognised as progress, so repo work should edit through the file tools —
which also gets it read-before-write protection.

Pinned by `TestWorkspaceEditProgress` in
`backend/tests/test_loop_detection_middleware.py`, both directions; the
mechanism is in `backend/docs/LOOP_DETECTION.md`, *Edits are progress*. It
runs in `make test` and fails loudly, so it has no checklist row.

### 43. Grok features beyond chat: Imagine, X search, voice

**Why.** §41 connected a Grok subscription for chat through the CLI proxy, but
the same grant can drive xAI's public API: Grok Imagine (images, edits, video),
X search, text-to-speech and transcription (xAI announced subscription use in
third-party agents on 2026-05-15). A plan the operator already pays for was
reaching one feature in five. Each one sends data to xAI, so each is an opt-in
beside the local tiers, never a replacement for them.

**Reach is measured, not assumed.** The Grok sign-in requests `api:access` with
the Grok CLI's public client ID, and whether xAI's API accepts that grant is a
per-plan fact some subscribers report as "no". `_probe_grok` therefore runs on
connect and on Refresh, with no generation: the model listing grouped by
`output_modalities`, and the voice list. Only a 401/403 is a verdict
(`not_on_plan`, switch locked). An outage or a listing that omits a family reads
`unknown` and stays switchable: locking on silence would let a change in xAI's
listing take a paid feature away with no error anywhere. The probe never raises,
so it cannot cost a working chat connection.

**Off by default, decided twice.** Switches live in the encrypted Grok record,
admin-only through `PATCH /api/subscriptions/grok/features`, and a new grant
starts with all of them off. The run's tool list filters on
`AppConfig._subscription_features`, read from the same snapshot as the
subscription models so one run sees one answer; each call then re-checks the
switch while resolving its token (`grok_api_access`). The first keeps a dead
tool out of the schema, the second makes "off" bind mid-run.

**`cloud_media` is its own group** because `media` is offline-safe for local
ComfyUI. Put a Grok tool there and the per-conversation internet switch (§27)
keeps sending prompts to xAI. `x_search` sits in `web`.

**The rest of the shape follows ComfyUI's (§23):** Gateway-side tools writing to
the host outputs path, a reproduction record beside every output
(`.request.json`, source images by path), no retries on plan quota. Downloads
from xAI's temporary links are pinned to `download_hosts` and never carry the
token. Grok video has no contact sheet because the backend has no decoder;
adding one is its own dependency decision.

**Voice is gated on the Grok switch alone**, not on `voice.allow_cloud_fallback`,
which means the *browser's* vendor cloud; conflating them would let one opt-in
send audio to two companies. A configured local STT always wins, and its failures
are never retried in the cloud — the composer would otherwise label a local tier
while audio left the machine. Read-aloud has no local tier yet (roadmap item 19).

**Responses-only Grok models** (`apiBackend: responses`), dropped by §41's
catalog, are listed once the probe shows API reach, on
`GrokResponsesSubscriptionChatModel`: LangChain's Responses mode with
`store: false` plus encrypted reasoning replay, and the usage identity renamed
on the Responses stream, which bypasses the chat-completions converter §41
relied on.

**Extension-first:** recorded exception — the tools need the core-owned Grok
credential, and the extension contract has no credential capability.

**What was not verified.** No xAI endpoint was reachable from the build
environment, so every wire shape (probe listing, Imagine, video polling,
`x_search` citations, `/v1/tts`, `/v1/stt`) is taken from docs.x.ai and pinned
with offline doubles. The first live connection is the real check; the probe
badges are designed to make a mismatch visible rather than silent.

**Imagine runs on the subscription host, not the public API (2026-11-07).** The
first live connections were the check, and they failed it: image and video were
unavailable to signed-in Grok plans. On `api.x.ai` a subscription token bills the
developer team's pay-as-you-go credits, so a plan that includes Imagine gets HTTP
403 `personal-team-blocked:spending-limit` there ("You have run out of credits or
need a Grok subscription"), and a public-API 403 on the probe also locked both
switches as "not on your plan". The subscription's own host — `GROK_BASE`, the
one chat already uses — serves the same `/images/generations`, `/images/edits`,
`/videos/generations` and `/videos/{id}` routes against the plan's quota, with
results on `imgen.x.ai` / `vidgen.x.ai` (inside the default `download_hosts`);
CLIProxyAPI hit and fixed the same thing
([router-for-me/CLIProxyAPI#5335](https://github.com/router-for-me/CLIProxyAPI/issues/5335)).
`XaiClient` now routes `image` and `video` there with the CLI's
`X-XAI-Token-Auth: xai-grok-cli` header; X search and voice stay on the public
API. The probe still reads only the public API, so it no longer decides image or
video: both read `unknown` (switchable), and a plan without Imagine refuses the
first request with the tool's ordinary 401/403 message. Do not move media back to
`XAI_API`, and do not let a public-API verdict lock them again. Still unverified
live: whether `x_search` on the public API meets the same credit refusal for a
subscription token.

Coverage: `test_grok_features.py`, `test_grok_xai_tools.py`, the Responses case in
`test_subscription_providers.py`, the Grok tier in `test_voice_stt.py`, the
`tool_groups` backfill in `test_config_upgrade_script.py`, and the frontend
`model-settings-page.dom.test.tsx`, `read-aloud.test.ts` and `voice-tiers.test.ts`.
All run inside `make test` / `pnpm test` and fail loudly, so no checklist row
was added (see *How to use this file*). Depth for agents:
`backend/packages/harness/deerflow/community/xai/AGENTS.md`.

### 44. Double Plus Ultracode — the plan moves into a script

**Why.** Ultra keeps the plan in the lead's context: every `task` result lands
there, `_build_subagent_section` is tuned to *avoid* delegating, and the defaults
cap a run at 3 parallel and 6 total calls. Claude Code's *ultracode*, which this
is named after and inspired by, takes the opposite shape: the model writes a
script, a runtime executes it, intermediate results stay in script variables and
only the final answer reaches the conversation. Roadmap item 32 asked for that
shape on top of the script-workflows extension, which already ran generated
JavaScript in a capability-free QuickJS worker with journal-replay recovery. What
it lacked was scale, a way back into the conversation, a workspace children could
share, visible spend, and the mode itself.

**Extension-first, with four generic hooks (extension API 0.2.10).** The mode's
behaviour lives in the extension; core gained only contracts any extension can
use:

- `plugin_options` — a run-context key addressed to plugins by namespace. Run-only
  (written to the runtime context, never to checkpointed `configurable`, so a later
  channel or scheduled run cannot inherit it), bounded to 8 namespaces and 4 KiB,
  400 on a malformed value. Tools read their slice as `ToolContext.run_options`,
  middleware through `plugin_run_options(runtime.context, namespace)`. The values
  are user input: the extension clamps every limit to its operator config, so the
  Settings numbers can only make a run smaller.
- `deerflow_extension_origin` — the Gateway stamps `{"namespace": ...}` on the input
  messages of a run a **plugin-scoped** AgentRuns handle started, from the host-set
  run origin, and strips client copies (`_SERVER_OWNED_MESSAGE_METADATA_KEYS`). The
  frontend renders such a message as the extension's card (never editable), and the
  extension's middleware tells the lead it is untrusted agent output. A browser
  cannot make its text look posted by an extension, and an extension cannot pass as
  the user.
- `create_thread(parent_thread_id=...)` — a server-owned child-thread link
  (`deerflow_parent_thread_id`, reserved thread metadata). The parent's
  `/token-usage` reports linked children as `delegated`, outside `total_cost`, so the
  header's `sum(steps) + superseded_cost == total_cost` identity still holds.
- `copy_workspace` / `merge_workspace` — host file copies between two of one user's
  thread user-data roots (`app/gateway/extension_workspaces.py`). Descriptor-relative
  IO with `O_NOFOLLOW` throughout: links and special files are skipped, never
  followed. A merge applies a file only while the parent still holds the snapshot
  version (or still lacks a new path); everything else is a conflict and untouched;
  deletions are reported, never applied; uploads are never written back. It needs
  `uses_thread_data_mounts` and fails closed (409) on a synced sandbox. Merges into
  one parent are serialized in-process.

**The mode is one run option.** The composer's `ultracode` mode (shown as Plus
Ultracode; it used to be labeled Double Plus Ultracode) is Ultra's flags plus
`plugin_options["community.workflows"] = {mode, max_agents, max_parallel,
max_minutes}`, plus, since 2026-11-11, two optional keys that describe the
conversation: `model` (the model this run is sent with, a one-turn choice
included; omitted when the conversation names none) and `internet_enabled: false`
(sent only when the conversation's internet switch, §27, is off). The extension
stores both on the workflow record and ignores a malformed value rather than
failing on it. They exist because a workflow's agents and its result turn are
runs of their own: without them every agent used the server's default model,
with web tools, whatever the conversation had chosen.
`deriveModeContext` overwrites `plugin_options` with `undefined` on every other
mode except `double_ultracode`, because a stale value would put a workflow brief
on a run nobody asked to plan as a script. A message queued behind an active run
(`POST /api/threads/{id}/runs/{run_id}/inputs`) used to keep `mode` and drop the
options, which turned a queued Plus or Double Plus message into a different kind
of run; `submit_run_input` now stores the sanitized `plugin_options` beside
`mode` and answers 400 for a malformed one, as a new run does. A queued message
still inherits the source run's client `recursion_limit`. The extension's `UltracodeMode`
middleware appends the brief to the system message (so a saved `SYSTEM_PROMPT.md`
still gets it) and, without a session-bound AgentRuns handle, says the mode is
unavailable instead of silently answering as Ultra. Until §58's host fix the
brief never reached the model: the isolation wrapper around contributed
middleware handed on the original request, and the tests called the middleware
bare. `test_cad_design_end_to_end.py` now checks it on a real run. The composer offers both
modes only when `/api/plugins` lists `community.workflows` enabled, and moves a
remembered selection to Ultra with a toast.

**Double Plus Ultracode is the same run with the host's automatic limits
lifted** — not with no stop at all; *No automatic limits* below lists what is
lifted and everything that still ends a run. Its id is `double_ultracode`, a new
value so a stored `ultracode` preference keeps the limited mode. The extension
treats both ids as ultracode (same brief, same clamped agent and parallel
limits) and appends one extra instruction on the double mode. It also starts
each workflow agent with `context.mode = "double_ultracode"`. The mode
description states that this is token-risky and meant for extremely large
tasks, names the lifted limits, and says the workflow's own agent-count and size
limits still apply and that a spend cap applies only if one is set. Ordinary
chats should stay on Plus Ultracode.

**The return path is exactly once.** On a terminal workflow launched from a
conversation the extension posts `[Workflow result] ...` through the plugin-scoped
handle with idempotency key `workflow-result:<run>`: the host admits at most one run
per key, so a retry or a second Gateway gets the same run back. Delivery state is a
separate `workflow_deliveries` row, not a record field, because PostgreSQL mode fences
every record write with the execution lease, which retires at terminal status. A busy
conversation (active run, open question, interrupt) is retried, never interrupted;
cancelled workflows post nothing; the message text is a deterministic function of the
finished record so retries send identical input. Handles are process-local, so after
a restart a pending delivery waits for the owner's next authenticated workflow action.

**The result turn carries the launching run's options (2026-11-11).** The run
that receives a result was started with `{mode}` for Double Plus and with nothing
for Plus, so a follow-up workflow the lead launched from it lost the mode, the
user's Settings limits, the model and the internet switch — a Double Plus
follow-up was limited by accident. `delivery.result_context(record)` now rebuilds
the context from the record on every attempt: `plugin_options` with `mode`,
`max_agents`, `max_parallel`, `max_minutes` (Plus only; Double Plus has no wall
clock to pass on) and the stored `model` / `internet_enabled: false`; plus
`model_name` and `internet_enabled: false` for the turn itself, and
`mode: "double_ultracode"` for Double Plus. Every agent a workflow starts gets
the same `model_name` (a step's own `agent({model})` wins) and the same
switched-off internet. The planning brief is not added on a result turn: the
lead gets the result note, and in Double Plus the limits-off sentence. Two costs
to know. A Double Plus conversation can now chain follow-up workflows with no
automatic limit; the result note's "if a follow-up workflow fails too, tell the
user what is left and why" is the only brake. And an inherited model the host
later rejects ends the workflow at its first agent and leaves the result at
"Delivery deferred (400)". A result run the spend cap refuses (402) is retried
like a busy conversation for up to 24 hours (`BUSY_WAIT_SECONDS`) with the note
"Spend cap reached; the result is posted once a new run is allowed"; with a
weekly or monthly window the wait can end first, and the result then waits for
the owner's next workflow action.

**Script API and limits.** `phase()` groups steps; `pipeline()` keeps at most its
window of agent calls pending. `agent({schema})` validates host-side
(`jsonschema`) and re-asks up to twice on the same child thread under new attempt
identities, persisted before admission like the first attempt, so an uncertain re-ask
is still reconciliation and never a replay. `agent({model})` passes `model_name` in
the child's run context, where the lead-agent factory enforces `model:use`. Ceilings
rose to 16 at once, 32 globally, 256 per workflow and 4 hours; `max_calls` stays far
below ultracode's 1,000 because every step rewrites the whole record. A spend-cap 402
is now a definitive pre-admission rejection, a clean failure that releases the slot,
rather than an uncertain admission.

**The script API and its limits as they are now (2026-11-11).** A parity pass
against the reference found the shape right and the scale wrong: four of its
defects could end an ordinary fan-out or make the mode unusable. What changed,
in the extension only:

- **Frames are 2 MiB** on both sides of the worker bridge (`worker.MAX_FRAME`,
  `service.FRAME`; they were 128 KiB), which holds 64 pending calls with
  16,000-byte tasks issued in one JavaScript turn.
- **Calls past 64 wait instead of failing.** At most 64 `agent()` calls are
  outstanding at the host; up to 1,000 more wait in the worker and are issued in
  call order, and `parallel()` takes 1,000 thunks (it took 64). Past that the
  call rejects with "More than 1,064 agent() calls are unresolved".
- **`pipeline()` takes stages.** `pipeline(items, stage1, stage2, ...[, {concurrency}])`
  runs each item through the stages in order; later stages are called as
  `(previousResult, item, index)`. A second function used to be ignored silently.
  The one-function form is unchanged.
- **An answer delivered as content blocks is its text.** The joined text of the
  text blocks (thinking excluded) is what gets parsed, measured against the
  12,000 bytes and validated, so `agent({schema})` works on models that answer
  in blocks.
- **Progress text is cut, not fatal.** A `log()` line keeps 160 bytes of
  ASCII-escaped JSON (about 26 CJK characters) and a `phase()` title 80 UTF-8
  bytes; longer text is cut and marked `...`, empty text is skipped. The counts
  stay fatal and their errors name them: `max_logs` lines, 64 phases, 128
  `log()`/`phase()` calls without an `await` in between.
- **Errors name their limit, and the script's own error wins.** A script that
  throws, a syntax error and an unserializable return value report themselves
  instead of "returned before awaiting"; "Agent run did not succeed" carries the
  child's stop reason; an oversized return value fails with "Script result
  exceeded the 12,000-byte limit; return a summary"; the posted failure lists up
  to 20 unfinished steps as `<step> (<status>): <error>` and `(+N more)`. A
  script whose job queue drains with no call outstanding fails at once with
  "Script is waiting on something no agent call can resolve" — in Double Plus,
  which has no wall clock, it used to exchange empty frames up to the
  10,000-turn limit.
- **The record cap no longer strands a run.** The recovery journal is capped at
  3 MiB of tasks and answers (it was 4 MiB) so its clean failure fires before
  the store's 8 MiB record limit. A record that still reaches 8 MiB at its
  final save drops the journal, stores the end state and posts the result
  instead of staying `running` for ever; a run that would have been
  `recoverable` ends `failed`, and an already completed, cancelled or
  needs-reconciliation record keeps its status.
- **A child that needs input fails only its step** in the two Ultracode modes
  (the call rejects; a script that catches it continues). Plain workflows still
  end `waiting_input`.
- **The status poll backs off** from 20 ms by ×1.5 to one second per attempt (it
  was a fixed 20 ms, about 50 authorized host calls a second per running agent),
  and a stopping workflow wakes the wait at once.
- **A refused launch is an ordinary tool result.** `launch_workflow` returns
  `{"launched": false, "error": "<reason, at most 240 characters>"}` and starts
  nothing, so the lead can read "Active workflow limit", "request_id already
  used with different script or arguments", or which of script (16,000 bytes
  once JSON-encoded) and args (4,000 bytes) was too large, and fix it. The
  browser's launch action still answers 422.
- **Step outputs are reachable.** The new model tool `inspect_workflow_step`
  (`run_id`, `step_id`) returns `{step_id, status, attempt, output}` for one
  completed step of the caller's own workflow. It makes the finished work of a
  failed or over-size run readable; it does not resume or replay anything. The
  extension now registers seven model tools.
- **Retention prunes instead of refusing.** 100 records are kept per user. At
  the limit a launch removes that user's oldest completed, failed or cancelled
  record whose result is not still waiting to be posted, with its captured
  files; records in `waiting_input`, `needs_reconciliation`, `recoverable` or
  `interrupted` are never removed automatically. The launch is refused only when
  nothing can go.

The brief and the `launch_workflow` description now state these limits to the
lead (allowed `agentRef`s, the workspace policy, the result size with its
non-Latin figure, the step tool, where progress and cancel live, that a later
phase may be a new workflow), and the Script workflows page labels a run with
its real mode — a Plus run used to be labelled "Double Plus Ultracode run". The
price is context: the fixed request of an Ultracode run on a 32K model is now
11,838 tokens (Plus) and 11,963 (Double Plus) of the 12,000 that §47 allows,
measured with `shared_workspace: off` and with the bundled CAD tool (§51) on
every request. That tool, about 150 tokens, was removed on 2026-11-25, so both
figures predate the removal and today's are lower by about that much;
`test_context_fit_critical.py` holds the current ones to the allowance. The
`read` and `write` sentences are about 25 and 15 tokens
longer, which the critical check now measures too. Two operational notes: `worker.py`, `service.py`,
`lifecycle.py`, `recovery.py` and `postgres.py` are hashed into
`runtime_version`, so a workflow left `recoverable` by the previous build cannot
be recovered after this update (it stays inspectable); and the backend venv
holds a built copy of the snapshot, so `uv sync` is what makes the installed
package match after a refresh.

**Found by the review of that pass, fixed the same day.** An ended record still
over the 8 MiB store limit after dropping its journal sheds, in order, each
step's merge base and host evidence, then tasks and schemas, then answers,
until it fits — so the run always ends and its result is always scheduled; a
`merge` step keeps its file hashes only until the merge is applied. `log()` and
`phase()` are counted apart from agent calls (128 a turn; the host frame takes
192 messages), so a fan-out wider than 64 that logs once per call no longer
fails at the 65th line. The conversation's model is a default, not a
requirement: a child start the host refuses with 400, 403 or 422 is retried
once without it and the record forgets it, and the result turn drops it the
same way (with the PostgreSQL store that drop is repeated per delivery attempt
rather than stored). `inspect_workflow_step` answers a refusal as
`{found: false, error}`, the result message carries the whole run id, and a
script that returns a function or a symbol fails with an error that says so.
Left as found: an `agent()` call that waited in the queue is shown under the
phase current when it was issued, not when it was called (display only). On the
host side, a run input reads `plugin_options` only in queue mode — absent or
null means none, a malformed value is refused with 400, a steer input ignores
the key — and a `/compact` refused with 409 no longer back-fills a memory or
JSONL feed first.

**Inspired by Claude Code's ultracode, not identical to it.** The shape is the
same — a script in an isolated worker, a background run, only the final value
returns. These parts of the reference are still absent, and nothing here should
be read as promising them:

- no `budget` object: a script cannot read or divide a token budget;
- no nested `workflow()`: a script cannot start another workflow, only the lead
  can, after reading a result;
- no `meta` header on the script;
- no progress tree in the chat: while a workflow runs the conversation shows
  nothing, and steps, phases and logs appear only on the Script workflows page;
- no resume or replay for the lead: recovery is a browser action after a Gateway
  restart, and `inspect_workflow_step` only reads finished outputs.

`agent()` also differs: it rejects on failure instead of returning null, and
takes no effort, label or worktree options. None of this was exercised against a
real model, Gateway or sandbox in that pass — the probes and tests use the
suite's fake AgentRuns host.

**No automatic limits (2026-11-09).** A Double Plus run still ended with
`recursion_limit=1000`: the 2026-11-07 pass gave its runs the operator's step
ceiling, and the web lead pins exactly that. The mode is now Plus Ultracode with
the host's own limits on how long a run may go on removed. This section used to
add "only the model finishing ends it", and the composer said the same; that was
never true, and the 2026-11-11 pass replaced the sentence in both places with
the two lists below.
`deerflow/config/run_limit_overrides.py` owns the test
(`run_limits_suspended(context)`: `context["mode"] == "double_ultracode"`) and the
`UNLIMITED_STEPS` / `UNLIMITED_SECONDS` stand-ins (2**31 - 1: still numbers for
LangGraph and asyncio, never reached). What it lifts, and where:

- **Steps.** `apply_double_ultracode_step_limit` (`app/gateway/services.py`) sets
  `UNLIMITED_STEPS` on any run whose context says the mode — the lead, each
  workflow agent, the result follow-up — **whatever the client sent**, past
  `max_recursion_limit`, so the composer's pinned 1000 cannot cap it again.
- **Tool-call limits and token budgets.** `LoopDetectionMiddleware` and
  `TokenBudgetMiddleware` return early on that context.
- **`task` subagents.** `task_tool` passes `limits_suspended=True` and
  `timeout_seconds=UNLIMITED_SECONDS` (its poll loop reads the same value);
  `SubagentExecutor` stamps the mode into the child's context and runs it with
  `UNLIMITED_STEPS`, so `max_turns`, loop detection and the subagent token
  budget stand down too. Durable `task_batch` items keep their limits.
- **Workflow wall clock.** The extension's `run_limits` gives the double mode
  `NO_WALL_CLOCK_SECONDS`, ignoring both Settings minutes and the operator's
  `timeout_seconds`; the brief says "no time limit".
- **The result turn.** `delivery.py` starts the follow-up run with
  `mode: "double_ultracode"` in its context (derived from the record, so retries
  stay identical), so the lead finishing the work keeps the mode; since
  2026-11-11 it carries the rest of the launching run's options too (*The result
  turn carries the launching run's options* above).
- **The per-run `task` total (2026-11-11).** `SubagentLimitMiddleware` stood
  down for nothing in this mode, so once a Double Plus lead had used its total
  (`subagents.max_total_per_run`, default 6, or the `max_total_subagents`
  override) further `task` calls were stripped and the run ended with
  `subagent_limit_capped`. It now consults `run_limits_suspended`: no call is
  stripped for the total and the stop reason is not stamped. Plus Ultracode and
  every other mode keep the total. **The lead's system prompt still states it**
  in Double Plus ("max 6 per run; excess calls are discarded", from
  `lead_agent/prompt.py`), where nothing enforces it any more: threading the
  suspension through `apply_prompt_template` touches the pinned prompt tests
  and was left out, so the model is told a limit it does not have.

**Still applied in Double Plus Ultracode — every automatic stop that remains.**
None of these consults `run_limits_suspended`; Plus Ultracode has them all too.

- **The spend cap, when one is set** (§10). It is off by default, so a stock
  install has no money bound on a Double Plus run, and any signed-in caller can
  request the mode. It applies to the lead, each workflow agent and the result
  run. **Parallel workflow agents can overshoot it.** Each agent is its own run
  and checks only its own spend on top of a window total fixed when it was
  admitted, so agents admitted together each see the same remaining allowance:
  up to 16 at once per workflow (32 globally) can each spend it. The overshoot
  is bounded by concurrency, not unbounded — run rows persist progress every few
  seconds, so a later admission sees the siblings' spend and gets 402, which
  fails the workflow — and it was established by reading the code, not
  reproduced live. Refreshing the baseline during a run is a separate design
  change that was not made.
- **The workflow's agent count and parallelism.** `max_calls` in total and
  `concurrency` at once (the user's Settings → Subagents values, never above the
  operator's 256 / 16; 32 across all workflows). A call past the total fails
  the whole workflow, whether the script catches it or not; calls past the
  parallel limit wait.
- **The fixed size limits.** Script 16,000 bytes once JSON-encoded and args
  4,000; a task 16,000 bytes and an agent answer 12,000 (that call rejects); the
  script's return value 12,000 bytes as JSON — about 8,000 characters, 1,500 if
  mostly non-Latin — (the workflow fails; step outputs stay readable); `max_logs`
  lines, 64 phases, 128 progress calls without an `await`; 1,064 unresolved
  calls; 3 MiB of tasks and answers and 8 MiB per record; a workspace copy over
  1,000 files, 16 MiB per file or 64 MiB (fails the workflow, caught or not).
- **The script worker's sandbox.** 10,000 worker turns, cumulative `cpu_seconds`
  and `memory_bytes`.
- **A configuration change during the run.** Before each agent starts the
  extension compares a revision that hashes the whole app config and the
  extensions config. Editing `config.yaml`, or toggling a skill or an MCP server
  in Settings (which writes `extensions_config.json`), fails the workflow at the
  next agent start with "Agent configuration changed or unavailable", even when
  the script catches the rejection. It is a deliberate safety guard and was not
  narrowed.
- **The active and retained workflow limits.** `max_workflows_per_owner` (2) and
  `max_workflows` (4) active at once by default (ceilings 8 and 16;
  `config.example.yaml` does not raise them). A Double Plus workflow has no wall
  clock, so two long ones block every further launch by that user until one
  ends. 100 records are retained, pruned as described above.
- **The fixed 5-second observation timeouts**, unchanged: the child status poll,
  the state read, the configuration evidence and the configuration revision
  each have five seconds, and a timeout there faults the whole workflow.
  Whether they fire under 16 parallel agents on a loaded Gateway was not
  established. Admission has its own bounded timeout.
- **Provider-side stops.** A tool call cut off at the model's output cap ends
  the turn as `model_length_capped`; a provider safety stop ends it as
  `safety_capped`; a transient LLM error is retried up to three attempts (two
  for a timeout) and then reported, and the circuit breaker can refuse calls
  after repeated failures; the context guard fails a request that cannot fit
  the model's window even after compaction.
- **`/goal` caps.** 8 continuations, 2 without progress.
- **`task` calls per response** (execution capacity, default 3) and the limits
  of durable `task_batch` items.
- **Sandbox command timeouts**, which return an error to the model rather than
  ending the run.

The warning matches that list. The 2026-11-07 pass made it a warning:
hovering or focusing the Double Plus menu option, before anyone selects it, and
the mode button while it is selected, shows `ModeWarning` (an alert icon, "Token-risky:
runs until the task is finished", and the description) after 100 ms instead of a
plain 500 ms tip on the selected mode only. A tooltip needs hover or focus,
which a touch screen never gives, and nobody hovers the button when a chat opens
already in the mode, at submit time or while a run streams — so the mode could
be used without the warning ever being shown. Since 2026-11-11
`DoubleUltracodeNotice` (`mode-hover-guide.tsx`) keeps one line in the composer
header, above the text area, for as long as the mode is selected: the alert icon
and the same title, `role="note"`, nothing for Plus Ultracode. The tooltip still
carries the full text. The title was left as it is although "runs until the task
is finished" is close to the promise removed from the description. The Run
limits page says "Double Plus Ultracode ignores all of them except the spend
cap" (§46). And the chat pages refused a per-task
model in Plus/Double Plus Ultracode and Democracy ("Subtasks are disabled. Enable
Ultra mode first.") because the check was `mode === "ultra"`; `modeUsesSubagents`
in `run-context.ts` is now the one answer, used by `deriveModeContext` too.

**What a future refactor must not simplify away.** Writing `plugin_options` to
`configurable` (it would persist into every later run of the thread); dropping
`EXTENSION_MESSAGE_ORIGIN_KEY` from the server-owned set (browsers could forge the
card); keying the delivery on anything but the workflow run (exactly-once rests on the
host's idempotency); storing delivery state in the lease-fenced record; following links
or applying deletions in a merge; and counting `delegated` inside `total_cost`.

**Bundled and on by default.** The extension stays in `examples/deerflow-extension-workflows`, where its tests run, and ships as the extension manager would install it: a committed snapshot in `backend/extensions/sources/deerflow-extension-workflows` (the Docker build context excludes `examples/`), an `extensions` group entry marked `sys_platform != 'win32'` (QuickJS has no Windows wheel; the worker is POSIX-only), and an enabled `plugins:` record in `config.example.yaml`. The record's `storage_path` is relative, which the extension resolves under `DEER_FLOW_HOME`, since a container and a local launch see different absolute homes. Its `pyproject.toml` sets uv `cache-keys` over the package files: uv rebuilds a directory dependency only when its `pyproject.toml` changes by default, so a `git pull` that changed only code kept the old build installed. Existing installs get the record from `config_upgrade.py` migration 66 (`plugins_from_example`), which appends it once and leaves any record matching by name, module or package alone; `deploy.sh` and `docker.sh` now run the config upgrade before starting, as `serve.sh` always did. `backend/ruff.toml` force-excludes `extensions/sources`, so neither `make format` nor the pre-commit hook restyles the snapshot. After editing the example, refresh the snapshot with a plain copy (`rsync -a --delete --exclude __pycache__ examples/deerflow-extension-workflows/ backend/extensions/sources/deerflow-extension-workflows/`); `make extension-upgrade` re-runs `uv add`, which appends a second, unmarked group entry that Windows would then try to build. An upstream sync that touches the example fails `test_bundled_workflows_extension.py` until it is refreshed.

Coverage: `test_ultracode_mode.py` (limits clamp, brief gating, phase/pipeline,
delivery once/busy/restart/cancel, schema re-asks, per-step model, workspace policy,
402, size advisory), `test_extension_host_api_0_2_10.py` (run-only options, marker
stamping and stripping, parent links, delegated roll-up, copy/merge safety),
`test_workflow_plugin.py`, `test_user_preferences_fork_modes.py`, and the frontend
`ultracode.test.ts`, `ultracode-submit.dom.test.ts`, `utils.test.ts`, `origin.test.ts`,
`token-usage.test.ts` and `tests/e2e/ultracode-mode.spec.ts`; the bundling by `test_bundled_workflows_extension.py` and `test_config_upgrade_script.py -k BundledPluginDelivery`. All run inside
`make test` / `pnpm test` / `pnpm test:e2e` and fail loudly, so no checklist row was
added (the table is over its budget; see *How to use this file*), **except
`test_workflow_plugin.py`**: since the 2026-11-15 sync it carries upstream's
`bundled_extension` marker, so the core shards skip it. It runs under
`cd backend && make test-bundled-extensions` (and CI's Bundled Extension Tests), which the
Backend gate names for any change to extension host code or a bundled example. Depth for agents:
`examples/deerflow-extension-workflows/AGENTS.md` and the extensions guide.

The 2026-11-11 pass is pinned in the same files: `test_ultracode_mode.py` and
`test_workflow_plugin.py`, the latter outside `make test` (queueing, stages, block answers, named limits, record
overflow, result context, pruning, the step tool, refused launches),
`test_subagent_limit_middleware.py`
(`test_only_double_ultracode_is_not_stopped_by_the_per_run_total`),
`test_run_inputs.py` (`test_a_queued_input_keeps_its_plugin_options`) and the
frontend `mode-hover-guide.dom.test.tsx`. Not run in that pass: the e2e spec,
whose `plugin_options` expectation changed; `verify_browser.mjs`; and the
Docker-gated `test_workflow_gateway_acceptance.py`.

### 45. Books that are not PDFs, and requests that do not fit the window

Roadmap items 33 and 34, from one incident: a local model was handed a 3.3 MB
Project Gutenberg HTML cookbook, never split it, read on until the window was
gone, and ended the run in `github_create_repository`. §25 already had the
machinery — `analyze_document`, window-sized parts, the "this does not fit"
routing — and none of it engaged, for two separate reasons.

**The routing never fired.** `_document_quality()` reads a converted Markdown
companion, and nothing else set `document_is_large`. Upload conversion covers PDF
and Office only and is **off by default** (`uploads.auto_convert_documents`,
because it runs third-party parsers on the host before sandbox isolation), so on
a default install no upload was routed at all, and an HTML book showed the agent
zero outline entries and no preview. `deerflow/documents/formats.py` sizes
text-like, HTML, EPUB and zip uploads **without parsing them**: the byte count
(an upper bound on the characters, and exactly what `read_file` returns for HTML,
markup included) or the declared sizes in a zip's central directory.
`UploadsMiddleware._document_signals` uses it only when there is no companion,
and an estimate never raises the OCR warning — a short text file is short, not
scanned.

**`analyze_document` read markup and bytes.** It read anything not in
`CONVERTIBLE_EXTENSIONS` as plain text: the cookbook was 79 parts of raw HTML at
a synced 32K entry, past `max_chunks: 60`, against 53 parts of MarkItDown output,
and a zip was compressed bytes. HTML, EPUB and zip now go through
`read_container_text`. Three decisions to keep:

- **HTML and EPUB are not added to `CONVERTIBLE_EXTENSIONS`.** That set also
  gates project documents, where a convertible extension takes the conversion
  path — or the `conversion_disabled` decline — *before* the text heuristic, so
  adding `.html` would make HTML project documents unreadable whenever
  auto-convert is off. The conversion is scoped to `analyze_document`.
- **Conversion is in memory; no companion is written.** A companion is reused as
  the document on every later read, and `<name>.md` can collide with a file the
  user uploaded — `convert_file_to_markdown` writes with `write_text`.
- **An archive is bounded from its listing before any member is opened**:
  1,000 files, 64 MiB unpacked, no encrypted member, no path leaving the archive,
  no nested archive. MarkItDown's `ZipConverter` `read()`s every member and
  recurses into nested archives with no bound, and `EpubConverter` streams every
  chapter; a zip is never handed to the former, and an EPUB reaches the latter
  only after the same check. `zipfile` stops a member at its declared size (a
  member that inflates past it fails its CRC instead), which is what makes the
  listing a real bound.

**Nothing bounded the sum.** Every protection was per value (each tool result
clamped to a share of the window) or late (compaction at 32,000 tokens, the whole
window of a synced Ollama entry). Ollama does not reject an oversized prompt — it
truncates it and keeps the tail, so the instructions and the question go first.
`ContextWindowGuardMiddleware` estimates the whole request — system prompt, bound
tool schemas, messages — against the serving model's prompt space and, over it,
replaces the oldest tool results with a placeholder until it fits; if it still
cannot fit it is **not sent**, and the run ends with a `deerflow_error_fallback`
message naming the model and its window, so it is recorded as failed. Properties a
refactor must not "simplify" away:

- **Only tool results before the last assistant message are elided**, oldest
  first. The results the model is about to read, and every non-tool message —
  system prompt, the user's question — always survive, and the elision is in the
  request view only: state, checkpoints and the journal keep the original.
- **Refuse, never truncate.** A request that cannot fit is not sent; sending it is
  exactly the silent truncation this exists to remove.
- **Placement**: right after `ModelContentCompatibilityMiddleware` in both the lead
  and the subagent chain — inner of every built-in request transform, outer of the
  `MODEL_PHYSICAL` extension anchor, whose final-request guarantee
  `test_extension_placement_guarantees.py` pins.
- **The estimate errs high.** `estimate_tokens` counts UTF-8 continuation bytes
  twice — four ASCII characters per token, about a token per CJK character — and
  the guard aims at 90% of the prompt space, because the tool schemas riding on
  every call are JSON, which tokenizes nearer three characters per token. An
  unknown window is a no-op, as for every other budget helper.

Compaction also fires earlier: `_clamp_token_triggers_to_window` lowers each
absolute `tokens` trigger to half the run model's prompt space. Half, because
LangChain's trigger counts messages only and the system prompt and tool schemas
ride outside that count. The configured value stays a ceiling: a cloud window
keeps 32,000. On a small window §47 lowers it further, to what the guard leaves
after those fixed tokens — 10,118 on a synced 32K entry, not 12,288.

Still open from item 34: an unknown window stays silent — a managed Ollama model
without `num_ctx` gets none of this. Probing `/api/show` and flagging such models
in Settings → Models remain on the roadmap.

Coverage: `test_document_formats.py` (archive bounds read from the listing,
nothing decompressed while surveying, HTML/EPUB/zip reading, size estimates),
`test_document_extraction.py` (`TestUploadsMiddlewareEstimatedExtent`, and the
§25 extent tests, which now drive the production `_document_signals` instead of
re-deriving it), `test_analyze_document_tool.py` (`TestBooksThatAreNotPdfs`),
and `test_context_overflow_guard.py` (fit, no-op, elision, schema cost, refusal,
the CJK estimate, the trigger clamp and the wiring of both chains). All run inside
`make test` and fail loudly, so no checklist row was added (the table is over
its budget; see *How to use this file*). Depth for agents: `documents/AGENTS.md` and
`agents/middlewares/CHAIN.md`.

### 46. Run limits in Settings, and workflows that keep going

**Why.** A Double Plus Ultracode run asked to merge upstream and run the change
cycle ended with "I stopped before the change cycle… nothing has been committed".
Nothing had failed: a limit had fired. Every limit that can end a run early —
the spend cap, `loop_detection` (30 calls to one tool inject "wrap up now", 50
strip tool calls), the lead and subagent token budgets (the subagent one is on by
default), the 250-step default for runs that send no `recursion_limit` — lived in
`config.yaml`, which the UI never rewrites, and the workflow layer added its own
stops: 64 agents and one hour as shipped, a `parallel()` that fails the whole
workflow on one agent's error, a 12,000-byte answer cap no agent was told about,
an unanswerable clarifying question, a result delivery that gave up after about
an hour of a busy chat, and a result note that told the lead never to relaunch.

**Overrides, not a config writer.** `deerflow/config/run_limit_overrides.py` keeps
one optional section per limit under `run_limits` in `runtime_settings.json` (the
store multi-user mode already used; `set_runtime_setting` now writes any key
atomically without dropping the others). `effective_*` helpers merge a section
over the YAML value at every place a run reads the limit: lead assembly
(`lead_agent/agent.py`), the subagent chain
(`build_subagent_runtime_middlewares`), spend status and admission
(`app/gateway/spend_budget.py`, offloaded with `to_thread`), and the Gateway's
step default (`_resolve_gateway_recursion_limits`, still clamped to
`max_recursion_limit`). Settings → Run limits (`run-limits-settings-page.tsx`,
admin-only nav entry) reads `GET /api/settings/run-limits` (any signed-in user)
and writes `PUT` (admin, the whole override set; a null section means
config.yaml).

**What a future refactor must not simplify away.**

- **A section is a complete replacement.** A saved tool-call section clears YAML
  `tool_freq_overrides`, and a saved token budget clears `max_input_tokens` /
  `max_output_tokens` and per-subagent YAML budgets. Merging field by field would
  let a `bash: 150/300` override keep stopping a run the page shows as unlimited.
- **Every read site goes through `effective_*`.** A site that reads
  `app_config.<limit>` directly silently ignores the page;
  `test_run_limit_overrides.py::TestRunsReadTheOverride` fails for each of the
  five sites with the wiring removed.
- **An invalid stored section falls back to config.yaml, per section, logged at
  error level.** A hand-edited file must never stop every run.
- **Tests never see the developer's saved limits.** The autouse
  `_isolate_run_limit_overrides` fixture in `tests/conftest.py` rebinds the
  reader, because `backend/.deer-flow/runtime_settings.json` is the same file a
  local `make dev` writes.
- **The web composer still pins `recursion_limit: 1000`.** The step override is
  for runs that send none; raising `max_recursion_limit` stays an operator edit.
  Double Plus Ultracode runs ignore both (§44, *No automatic limits*).

**Workflows.** The brief now tells the lead to catch each `agent()` (a settle
wrapper) because `parallel()` is `Promise.all` and a rejection ends the workflow;
`test_a_caught_agent_failure_does_not_end_the_workflow` runs that exact pattern.
Plus and Double Plus Ultracode children get a `run_note` in their task (unattended, answer
under 8,000 characters) — only ultracode runs, so a plain workflow's task stays
byte-identical to what its script wrote. Plugin runs cannot set the server-owned
`non_interactive` flag (a forged one would auto-confirm risk prompts), so the note
is the boundary-respecting fix. `max_minutes` joins the run options and is clamped
to the operator's `timeout_seconds`; the supervisor reads the record's limit, not
the config. Delivery counts a busy conversation as waiting, not as a failed
attempt, up to `BUSY_WAIT_SECONDS` (24 h). The result note now asks the lead to
finish unfinished work or launch one smaller follow-up, never the same workflow.

**What the page says about Double Plus, and what changed around it
(2026-11-11).** The page description now ends "Double Plus Ultracode ignores all
of them except the spend cap." — the spend cap is set on that same page and
still applies, so a bare "ignores these limits" would have been false. Several
of the stops in *Why* above moved again in that pass; §44 has the detail:

- The user's agents, parallelism and minutes (Settings → Subagents) now reach
  the result turn and a message queued behind an active run. Both used to lose
  them, so a Plus follow-up workflow ran on the operator's limits and a queued
  Plus or Double Plus message ran as a different kind of run.
- The agents and the result turn inherit the conversation's model and a
  switched-off internet.
- The unanswerable clarifying question: in the two Ultracode modes a child that
  needs input fails only its own step.
- The 12,000-byte cap: the brief and the launch tool now state it, an oversized
  script result names the limit, and `inspect_workflow_step` reads the finished
  steps of a run that hit it.
- A result run the spend cap refuses is waited out like a busy conversation
  (24 h at most) instead of being dropped.
- The result note also tells the lead to launch a planned next phase as a new
  workflow. "Never relaunch the same workflow unless the user asks" stays.

The page still cannot lift what §44 lists under *Still applied*: those are the
workflow's own limits, provider stops and the spend cap, not `run_limits`
sections.

**Defaults move up, chosen values stay.** The example ships the extension's
ceilings; config v67 (`raise_shipped_workflow_limits`) raises only values equal
to the v66 shipped ones. The browser does the same: a stored `{64, 8}` without
`maxMinutes` is the old default saved whole, so `normalizeUltracodeLimits` moves
it to the new defaults, which is why `mergeLocalSettings` passes the stored object
unmerged.

Coverage: `test_run_limit_overrides.py` (replacement semantics, strict
validation, invalid-section fallback, the five read sites, admin gate),
`test_ultracode_mode.py` (minutes clamp, record wall clock, run note on ultracode
runs only, caught failure, busy wait past `MAX_ATTEMPTS`, brief text),
`test_config_upgrade_script.py::TestWorkflowLimitRaise`, and the frontend
`run-limits.test.ts`, `run-limits-settings-page.dom.test.tsx` and
`ultracode.test.ts`. All run inside `make test` / `pnpm test` and fail loudly, so
no checklist row was added (the table is over its budget;
see *How to use this file*). Depth for agents: `deerflow/config/AGENTS.md` and
`examples/deerflow-extension-workflows/AGENTS.md`.

### 47. Local models fit their window from the first message, and answers lead with the result

**Why.** A brand-new Flash chat on `deepseek-r1:14b` (a synced entry:
`num_ctx: 32768`, `num_predict: 8192`) was refused with "the next request needs
about 22,910 tokens, and the window leaves 24,576 for the prompt". Two things were
wrong. The message quoted the prompt space while the §45 guard enforces 90% of it
(22,118), so a refusal that was correct read as a bug. And nothing about the chat
was large: the system prompt and tool schemas alone had grown, one harmless
addition at a time, to **15,122 tokens for Flash and 22,044 for Double Plus
Ultracode on the stock config** — 74 tokens of room — before memory, bash or MCP
servers. No test measured that sum on the real build. A second defect hid behind
it: §45's compaction trigger (half the prompt space, 12,288) sat above the room
the guard left for messages, so a long text-only chat was refused instead of
compacted.

**The fixed part of the request is sized to the window.** `ContextBudget.is_small`
(prompt space ≤ 65,536 — what a local GPU serves) switches on, whatever the config
says:

- **Short-form tool schemas** (`short_tool_schema`, in the guard, request view
  only): the same names, parameter structure, types, enums and required lists;
  descriptions cut to their opening sentences (280 characters, 120 per
  parameter); schema `title`s dropped; pydantic's optional `anyOf [T, null]` +
  `default: null` reduced to `T`. **Always** on a small window, not only when over,
  so the request prefix — and the server's KV cache — stays stable. On a larger
  window short form is the last step before a refusal. A call is still validated
  against the real tool, so the short form can lose guidance, never correctness.
- **Skills listed by name** (`describe_skill`, upstream's deferred discovery) and
  **MCP schemas behind `tool_search`**, decided in `assemble_lead_agent` from the
  serving model's budget; the subagent executor defers MCP the same way for a
  small child model. An enabled MCP server binds dozens of full schemas otherwise.
- **A compaction trigger that leaves room**: on a small window, at most
  `REQUEST_FIT_SHARE` × prompt space − `FIXED_REQUEST_ALLOWANCE_TOKENS` (12,000).

Result on the stock config and a synced 32K entry, as the guard sends it: Flash
7,579 tokens (14,539 left for the conversation), Pro 7,915, Ultra 10,305, Plus
Ultracode 11,838, Double Plus Ultracode 11,963 (10,155 left). The two Ultracode
figures were 11,354 and 11,434 until 2026-11-11, when the brief gained the
limits the lead was never told and the extension a seventh tool (§44), and each
figure rose by 144 on 2026-11-15, when the CAD module's tool began to ride every
request (§51), and by 5 on 2026-11-16 with its loop wording and the `cad-modeling`
skill's name in the index. The CAD tool was removed on 2026-11-25 (§51, §58), so
every figure above predates that and is lower now by about the tool's 150
tokens; they were not measured again. `test_context_fit_critical.py` holds every
mode and both workflows options to the allowance, so new brief or tool text has
to replace old text; a count of spare tokens goes stale with the next prompt
change, so none is quoted here.
Measured with `shared_workspace: off` unless said otherwise.

**The refusal says what is true.** It states the room the guard really allows,
how it is derived (window, reply reservation, 10% estimating margin), how much of
the request is system prompt and tool definitions, and, when those are most of
it, says so and points at `num_ctx` / `ollama.vram_gb` / fewer tools instead of
"start a new chat", which would be just as large.

**The prompts got shorter, and answer overview-first.** Every mode's
`<response_style>` now says: lead with the answer, overview by default and detail
only on request, no preamble or recap, every command in a fenced, language-tagged,
copy-pasteable block with no `$` prompt or output mixed in. The citations block
lost its worked report (rules kept; since the 2026-11-10 sync its one example is
a placeholder, not an invented fact, as upstream's #7986 asked), the interactive
clarification block is upstream's #7986 text since that sync — continue
independent work, make reversible assumptions, ask when an essential decision or
authorization is missing — which replaced the clarify-first rules the fork had
compressed and is shorter still, plan mode's todo section and tool description
stopped repeating each other, Democracy's synthesis opens with the panel's
answer and split, and the Ultracode result note asks for an overview first.
The text cuts save ~1,200 tokens in every mode; with skills listed by name on a small window, Flash's whole prompt went from ~7,100 to ~2,500 tokens. The subagent routing section
and the confidentiality block are upstream's and pinned by their tests; they
were left alone.

**Critical checks.** `test_context_fit_critical.py` builds the real lead agent
from `config.example.yaml` plus a synced 32K entry in every composer mode,
including both Ultracodes with the workflows extension's own brief and tools, and
fails when the fixed part outgrows the allowance, when the guard would refuse a
first message, or when compaction would fire after the guard refuses. It is the
first of the [critical checks](#critical-checks) change_cycle.md runs on every
change. Raising the allowance is a product decision about how much conversation a
32K model keeps, not a fix.

**What a future refactor must not simplify away.** The short form keeping names
and parameter structure exact (a renamed or reshaped parameter is a failed tool
call); not descending into `enum`, `default`, `const` or `examples` (a parameter
*named* `title` or `description` lives under `properties` and must survive);
shortening in the request view only, never on the bound tool; the small-window
decisions being made from the serving model's budget rather than a config flag
the operator has to know about; and the trigger staying below the guard's room.
On an upstream sync that edits the shortened prompt blocks, keep the fork's
wording and port any new rule into it — the critical check fails if the merge
brings the old size back.

Coverage: `test_context_fit_critical.py`, `test_context_overflow_guard.py`
(short form on small and large windows, the refusal text, the trigger),
`test_lead_agent_prompt.py` (response style, clarification rules),
`test_grok_features.py` and `test_grok_xai_tools.py` (the §43 route),
`test_recursion_limit_default.py` and `test_gateway_services.py` (§44: no
step limit in Double Plus), and the frontend `mode-hover-guide.dom.test.tsx` and
`ultracode.test.ts`. The first is the first critical check; the rest run inside
`make test` / `pnpm test` and fail loudly. Depth for agents:
`agents/middlewares/CHAIN.md`, `lead_agent/AGENTS.md`, `community/xai/AGENTS.md`.

### 48. Input and output apart on the Token Usage page

**Why.** The Token usage page (`/workspace/usage`, upstream's dashboard over the
`/api/console` reads) showed one total almost everywhere, though the rows under
it already carried the split. Input and output answer different questions: input
is the context resent on every call — what grows with a long conversation, its
tool results and attachments, and what fills a local model's window (roadmap
38's question) — while output is the model writing, priced several times higher
on a cloud model. A heavy day is only actionable once you can tell which it was.

**What changed.** The headline tile lists input (with its cache-hit part) and
output beneath the total, each with its share; each day's bar stacks cached
input, the rest of input, output and any unattributed rest, with a legend; the
model table gains input, cache-hit and output columns, and each run row input
and output with its cache hits. The backend additions are additive and default
to 0: `ConsoleUsageResponse.total_input_tokens` / `total_output_tokens` /
`total_cache_read_tokens`, `ConsoleUsageDay.cache_read_tokens`,
`ConsoleUsageModelBreakdown.output_tokens`, and the run rows' stored
`total_input_tokens` / `total_output_tokens` plus `cache_read_tokens` summed over
the run's per-model buckets. The frontend falls back to summing the days when an
older Gateway omits the window totals.

**What must not be simplified away.** One rule, in one place
(`splitTokens`, `frontend/src/core/usage/format.ts`): input + output +
unattributed = total, and cached ≤ input. Cached is **a part of input**, never
added on top of it. A total reported without its split is shown as its own
**unattributed** part, never folded into input or output — folding it in is the
tempting simplification, and it makes a provider that omits usage look like a
day of long contexts. Parts larger than their total raise the total rather than
showing a negative remainder. The per-day table keeps upstream's columns.

**On an upstream sync.** The page, its tests and `console.py` are upstream
files. A conflict there is resolved by keeping the split on both sides; taking
upstream's version of `usage-overview.tsx` and its tests together drops the
feature without a red test anywhere, which is why it has a checklist row.

Coverage: `backend/tests/test_console_router.py` (the split per window, day,
model and run; a total without its split), `frontend/tests/unit/core/usage/`
(`format.test.ts` for the add-up and cached-within-input rules,
`dashboard.dom.test.tsx` and `runs.dom.test.tsx` for the tile, bar, model row
and run row) and `frontend/tests/e2e/usage-dashboard.spec.ts`. Reporting
contract: `frontend/docs/token-usage-dashboard.md`.


### 49. A file explorer for each conversation, and a live timer that keeps the run's start

**What.** A **Files** button in the chat header opens the right-hand artifacts
panel on a **Files** tab: a tree of the conversation's sandbox folder
(`/mnt/user-data` — `workspace/`, `uploads/`, `outputs/` and whatever a run
creates), opened one directory at a time. Files open in the artifacts viewer or
download. **Show files** in a chat's sidebar menu, and any `?panel=files` chat
URL, open the same tab. The tab says that this folder is deleted with the
conversation and lists the shared mount folders the conversation used (§54).
The backend half is one fork-owned router,
`app/gateway/routers/thread_files.py` (`GET /api/threads/{id}/files?path=…`);
files keep opening through `get_artifact`, so the explorer adds a listing, not a
second way to read a file.

**Why core, not an extension.** The explorer needs the chat's right-hand panel
and the thread's ownership check, and plugin surfaces cannot add a panel to the
chat yet (right-side panels are a follow-up design in
`docs/full-stack-plugins.md`). It extends the artifacts surface that is already
core, in a separate module so upstream merges stay conflict-free.

**What a refactor must not simplify away.**

- **Confinement is `get_artifact`'s, step for step.** The same `threads:read`
  owner check and trusted-internal owner override, `posixpath.normpath` before
  the prefix check (an encoded `..` arrives decoded), then
  `resolve_thread_virtual_path`. Entries are classified without following
  links: a link is listed as a link, and entering it is a new request that is
  confined again.
- **The scan reads the directory that was checked, not the path again.** The
  agent can write below `user-data` between the check and the scan, so the
  listed directory is opened one component at a time from the user-data root,
  each relative to its parent's descriptor with `O_NOFOLLOW`, and scanned through
  that descriptor; a component swapped for a link is a 404, never a listing of
  the host. A review reproduced the leak with a path-based scan (25 of 300 racing
  requests listed an outside directory);
  `test_a_directory_swapped_for_an_outside_link_after_the_check_is_never_listed`
  pins it. `get_artifact` still reads by path after resolving (pre-existing).
- **Listings are bounded on both sides**: 500 entries returned and a 10,000-entry
  scan, so a `node_modules` folder neither floods the browser nor pins a file-IO
  worker. `truncated` and `total` say so; the UI shows "N more not shown".
- **Only transient Gateway files are hidden** (upload staging and artifact-edit
  temporaries). A dotfile the agent wrote is content.
- The scan runs off the event loop (`run_file_io`), pinned by
  `tests/blocking_io/test_thread_files_router.py`.
- **The button has to be findable, so it carries a word and sits early.** As
  an unlabelled folder icon at the end of the header it was overlooked ("where
  is the Files button?") and was the first control the header clipped. It now
  shows **Files** (`t.threadFiles.title`) right after the token indicator, in
  both chat headers. The label follows the **header's** width, not the
  viewport's — an open side panel narrows the chat without changing the
  viewport — so both headers are named containers (`@container/chat-header`).
  The controls row cannot shrink and cuts off its last controls, so the label
  shows only where the full row still fits with it: from `@[48rem]/chat-header`
  on a chat page and `@[60rem]` on an agent's (`header="agent"`: its badge and
  **New chat** come first). Earlier, the word pushed Artifacts off the edge.
  Without that ancestor the button is icon-only. The aria-label stays "Show files", which the e2e locators use.
  In Chinese, *Artifacts* became 产物 so the two buttons no longer share 文件.
- **`?panel=files` opens one commit after it is seen, and only for its own
  chat.** `ThreadFilesDeepLink` closes Side Chat, calls `showFiles()`, then
  `router.replace`s the URL without `panel` (other parameters kept). Opening in
  the same commit is undone by `ArtifactsProvider`, which restores its saved
  panel state in a parent effect that runs after the child's
  (`thread-files-entry.dom.test.tsx` fails if it opens in one step). It acts only
  when the URL path names its own thread, because a kept-alive chat stays
  mounted for another thread while the URL already names the next one
  (`frontend/tests/unit/core/thread-files/deep-link.test.ts` pins
  `routeShowsThread` and that only `panel` is stripped).
- **The own-folder note is unconditional.** `threadFiles.ownFolderNote` and the
  delete confirmation say `/mnt/user-data` goes with the chat; the shared-folder
  section below it is what can outlive one.

**The live timer.** "Working… (1m 4s)" counts from the active run's
server-recorded start (upstream #8007), so reopening the page mid-run keeps the
real elapsed time. Two gaps fell back to the moment the page joined the run and
are closed: Run inputs can report an active run the cached runs list predates
(started from another tab, a channel or a schedule), so the list is read again —
once per run (`active-run-rejoin.dom.test.tsx`); and the sidecar and New-agent
chats now pass the start too. The time is a focusable `role="timer"` whose hover
and accessible description say where it counts from: the server's start ("Running
since 14:32"), or, until the server reports it, when this page began following
the run (`message-list-run-activity.dom.test.tsx`,
`tests/e2e/run-timer-reopen.spec.ts`).

### 50. A plugin tool can hand a file to its conversation

**Why.** "Evaluate an extension first" had a gap. The extension contract could
place at most 2 MiB into an *idle* thread's uploads (`AgentRuns.import_artifact`),
so a tool that produces a file in the middle of a run could not be an extension.
That is why ComfyUI (§23) and the Grok media tools (§43) live in core and write
through `write_output`. A tool with no credential to protect should not need core.

**What.** Extension API 0.2.13 adds `ToolContext.write_output(name, content)`. A
model tool supplies a file name and bytes; the host writes the file into the
outputs of the conversation that called the tool and returns its virtual path.
The write happens in the Gateway, so it works under every sandbox provider,
including the default `LocalSandboxProvider` with no shell. The contract, limits
and error codes are in
[docs/full-stack-plugins.md](docs/full-stack-plugins.md#files-a-tool-writes-into-its-conversation);
the host side is `extensions/plugin_tools.py`.

**The decisions, and what was rejected.**

- **One method on `ToolContext`, errors as `HostCapabilityError` codes.** The
  host binds a per-call writer (`output_writer`); a host that binds none answers
  `UNSUPPORTED`. Rejected: returning files in the tool result (the tool could not
  learn the path the host chose), a new error type, and a filesystem-like object
  with read or delete.
- **Caps are `plugin_outputs.max_file_bytes` (8 MiB) and `max_call_bytes`
  (32 MiB) in `config.yaml`.** The UI never rewrites that file, and the writer
  takes the caps only from the `AppConfig` the worker pinned, or from the file.
  Rejected: an environment variable (invisible to `make config-upgrade`), a
  per-plugin `host_access` grant (the capability would be off until an operator
  hand-edited the managed `plugins:` block), and a plugin setting or run option
  (the plugin or the client could raise its own cap).
- **The API floor is 0.2.13, additively.** The fork shipped it as 0.2.12; the
  2026-11-15 sync brought upstream's own 0.2.12 (workspace search, no
  `write_output`), so the floor moved past it. An extension declares the floor
  with `@extension(api="0.2.13")` and its package requirement. An older host
  refuses it when the install resolves (the harness pins the contract exactly) or
  at startup (the loader names both versions). Rejected: a registration-time
  capability query, a second mechanism beside the floor.
- **The destination is the run's own thread, checked at each write.** The writer
  derives the outputs directory from the server-owned run context (thread id and
  resolved user) and requires the run state's `thread_data.outputs_path` to name
  the same directory; otherwise it writes nothing (`FORBIDDEN`). A delegated
  subagent runs with the lead's thread id and thread data, so its files land in
  the lead's shared outputs with no extra rule. Rejected: the `AgentRuns` handle
  as authority. `import_artifact` uses it for an idle thread, but subagent,
  channel and scheduled runs deliberately carry no handle, and the capability
  would not work there while the built-in media tools do.

**What must not be simplified away.**

- **The tool names no thread, user or directory.** `write_output` has two
  parameters. A third one is how a file ends up in another conversation. The
  writer also ends with its call, so a handle an extension kept writes nothing.
- **Refused before the first byte.** The name check and both caps run before
  anything is written, and the per-call total is reserved in the same step, so
  concurrent writes of one call cannot pass the cap together.
- **Separators and `..` are refused, not rewritten.** `write_output` in
  `community/comfyui/service.py` replaces unsafe characters, which is right for
  a name core minted and wrong for one a model influenced.
- **Never replace, never follow.** The plugin path calls the shared writer with
  `exclusive=True`: an existing file, or a link the sandbox planted in outputs,
  makes the host take the next free name. The built-in callers keep the default
  and their timestamped names.
- **A returned path is in both places.** A sandbox that does not mount thread
  data gets the same bytes through the run's own sandbox (`update_file`, as the
  upload and artifact-edit routes do). If that copy fails, the host copy is
  removed and the write fails. `import_artifact`'s remote publisher is not
  reused: it is bound to uploads and 2 MiB, moves 48 KiB per command, and is left
  unchanged.
- **Artifacts are registered only for a call that returns.** The wrapper returns
  a `Command` with the tool message and the paths, as the built-in tools do.
  Files written before a handler raised or timed out stay listed in the Files
  view and are not presented as results. As with built-in tools, a subagent's
  registration stays in the subagent's state; its files are still in the shared
  outputs.
- **The write stays off the event loop** (`tests/blocking_io/test_extension_artifacts.py`).

**On an upstream sync.** `plugins.py`, `plugin_tools.py`, `app_config.py` and the
example extension are upstream files; the fork's parts are additive blocks.
Upstream also owns the API version. If upstream ships its own 0.2.13, the fork's
capability moves to the merged version, floor and documentation included; the
checklist row says where.

Coverage: `backend/tests/test_plugin_tools.py` (the write and its artifact, an
unsafe name, both caps and the look-alike config, no replacement, another
conversation, a subagent, the non-mounted sandbox, an older host, the example's
tool through a real `ToolNode`), the blocking-I/O test above, and the example
package's own tests.

### 51. A CAD module that builds a part without running the model's code (removed)

**Removed on 2026-11-25.** This section described `examples/deerflow-extension-cad`:
one tool, `cad_build`, that read a CadQuery script, performed an allow-list of
operations in a child process of the Gateway, measured the STEP it wrote and
handed over files only for a part that passed; the bundled snapshot, the `cad`
uv group (about 1.7 GB of geometry kernel on every sync), the `--no-group cad`
retries, the Gateway image's OpenGL blocks, `make doctor`'s test cube, and the
`cad_eval` benchmark (`make cad-eval`) that graded it on ground truth. The
section is in git history.

**Why it went.** The owner chose, on 2026-11-25, to follow the loop that proves
itself on real parts: the agent writes parametric multi-body OpenSCAD, renders
each body, checks the meshes by numbers and by eye, checks print and strength,
and iterates. That loop needs a shell, so it runs in the per-thread container,
and §58 records it. An allow-list reader refuses part of what models write
(callables, the Sketch API, control flow that depends on a build), and checking a
mechanism through its poses and sweeps needs the meshes where a script can move
them. Keeping `cad_build` beside the container loop meant two CAD paths, and
about 150 tokens on every request of every install for the one that was not
used.

**What is left behind.** An operator's `cad` record in `config.yaml`, which
migration 73 delivered, stays until config migration 79 removes it (matched by
module and package, not by name); until then the Gateway logs that it cannot
import the package and starts without it, or stops if the record was marked
`required`. Migration 73 no longer delivers anything. The generic hooks the
module brought stay, because they are not CAD-specific: `ToolContext.write_output`
(§50, extension API 0.2.13), the `tool_result:<namespace>/<tool>` acceptance
leaf for delegated deliverables (`subagents/ACCEPTANCE_CHECKS.md`,
`docs/guide/subagents.md`), and the offline-safe `local_extensions` tool group
(§27). The `cad-modeling` skill keeps its name and was rewritten for the
container loop (§58). Re-adding an in-Gateway CAD interpreter is a reversal of
the rule under §58, not a restoration.

### 52. Several conversations at once: select, move, archive, delete

**Why.** Folders (§32) made filing possible one chat at a time, by drag or menu.
Tidying a long history that way is tedious, and there was no way to delete or
archive a batch. **Select** beside **New folder** (or **Select** in a row's menu,
the keyboard path) puts a checkbox on every sidebar chat row; a toolbar then
moves, archives, deletes or cleans up (§53) the ticked chats, and **New folder
from selection…** creates a folder and files them into it.

**Bulk actions are client loops over the existing routes, on purpose.** There is
no server bulk endpoint: each chat goes through the route its single action
already uses (the placement-only `PATCH` for a move and an archive, `DELETE
/api/threads/{id}` with the private Side Chat cascade for a delete), so
ownership, the 409 for a thread with work in flight and the recency exemption
apply per chat unchanged. `settleWithConcurrency` keeps at most four moves or
archives in flight (`BULK_THREAD_CONCURRENCY`), each success is written into the
caches, and the caches are invalidated **once** at the end, not per chat. A failure is
reported per chat with its HTTP status (busy for 409, no permission for 403);
failed chats stay ticked, the chats the action handled are unticked
(`store.remove`, not a replace: the checkboxes stay live while a move runs, so a
tick made or removed meanwhile is kept), and **nothing retries on its own**. Delete stays a hard delete with a destructive confirmation that names the
count and up to five titles and says it cannot be undone.

**What a refactor must not simplify away.**

- **The checkbox is a sibling of the link, never its parent.** It sits in the
  `<li>` beside the `Link`, absolutely positioned, with the link padded. The
  link stays `draggable` with the same payload (§32), and the e2e locators
  (`thread-delete-confirm.spec`'s `xpath=..`, `a[data-sidebar="menu-button"]`)
  keep working. While selecting, a click, Ctrl/Cmd-click or Shift-click on the
  row toggles and calls `preventDefault`; the link carries
  `data-thread-selecting` (`THREAD_SELECTING_ATTRIBUTE`, one constant for the
  row and the drawer), and the mobile drawer's capture-phase close handler
  skips such links, so ticking a row on a phone does not close the drawer. For
  any other link it closes when the path **or the query** changes: the row
  menu's **Show files** on the open chat only adds `?panel=files`.
- **The selection lives in a store per provider that sits above the sidebar
  frame.** The chat lists unmount when the sidebar collapses and virtualize past
  60 rows (§35), so a selection held in a row or a list would vanish with it.
  The bulk-delete and clean-up dialogs are hosted by the provider for the same
  reason. Rows read their own status with `useSyncExternalStore` and re-render
  only when it flips; a list that only needs to know whether selection is on
  uses `useSidebarSelectionActive`, because `useSidebarSelectionState`
  re-renders on every tick. Without a provider every hook answers "not
  selecting", so a row rendered alone behaves as before.
- **A range comes from the data order the lists render, never from the DOM.**
  Most rows of a long list are not mounted, so each list registers its rendered
  array in display order: open project groups first (rank `[0, i]`, archived
  projects after active ones), then the folder tree depth-first with subfolders
  before a folder's own chats, then the root list (rank `[1]`); anything under a
  collapsed folder or a closed sub-conversation group (§59) is left out, because
  each list registers only the visible rows `flattenSidebarRows` returns. Ticking
  a parent ticks only the parent. A range takes the state the clicked row switches
  to, as in a mail client, and with no anchor in the current order it is a plain
  toggle. **Select all** ticks every row shown and keeps already-ticked rows in a
  folder that has since collapsed. The selection is pruned against the loaded
  thread map, but not while the list has no data after a reset.
- **One deletion notice per user action.** `useDeleteThreads` deletes one chat
  at a time, reports `{deleted, deletedSidecarIds, failed}`, and calls
  `notifyThreadsDeleted` **once** with every deleted id, Side Chat ids included,
  and not at all when nothing was deleted. It does not loop over
  `useDeleteThread`, which notifies per call. The folder ledger's orphan offer
  (§54) keys on that notice. Only the open chat, if deleted, gets the forced
  reset and `router.replace` to a new chat; the others get a non-forced reset,
  which frees their live slots (§9).
- **New folder from selection is one fold.** It goes through
  `createFolders(names, parentId)` and the scoped save of §32; two creates from
  the render closure would each start from the same stale list.
- **Escape belongs to whatever has focus.** It leaves selection mode only from
  inside the sidebar or with nothing focused, and never while focus is in a
  text field or a Radix menu, dialog or the mobile drawer is open.
- **Archive is one toast with one Undo** for the whole batch
  (`useThreadsArchiveAction`); N single archives would stack N toasts, each
  undoing one chat. The Undo restores exactly the archived chats through the
  same mutation, and the toolbar ignores that restore's settle, so it never
  rewrites the selection the user has built since.

**Where it's wired.**

| Piece | Location |
| --- | --- |
| Pure model: toggle, range, select all, prune, rendered order | `frontend/src/core/threads/thread-selection.ts` |
| Bounded-concurrency runner, per-item failure | `frontend/src/core/threads/bulk.ts` |
| Store, provider, hooks, hosted dialogs | `frontend/src/components/workspace/sidebar-selection.tsx` |
| Toolbar, bulk-delete dialog | `components/workspace/sidebar-selection-toolbar.tsx`, `thread-bulk-delete-dialog.tsx` |
| Bulk mutations | `core/threads/hooks.ts` (`useMoveThreadsToFolder`, `useDeleteThreads`), `core/threads/archive.ts` (`useArchiveThreads`), `components/workspace/use-thread-archive-action.ts` |
| Rows, Select button, row menu (**Select**, **Show files**) | `components/workspace/recent-chat-list.tsx`, `projects-section.tsx`; provider in `workspace-sidebar.tsx`; drawer exception in `workspace-sidebar-frame.tsx` |
| i18n | `core/i18n/locales/*` (`chats.selection.*`) |

The rules an agent needs before editing the sidebar are in
`frontend/src/components/workspace/SIDEBAR.md`.

**No new config keys**, so `config_version` is not bumped.

Pinned by `frontend/tests/unit/core/threads/thread-selection.test.ts` (ranges in
both directions, the rendered-order walk that leaves collapsed folders out, the
concurrency bound), `bulk-thread-actions.dom.test.tsx` (a 409 fails that chat
only, one invalidation, one ledger notice with the Side Chat ids, none when
nothing was deleted; placement-only move bodies), `use-chat-folders.dom.test.tsx`
(§32), `components/workspace/sidebar-selection.dom.test.tsx` (the checkbox beside
a still-draggable link, a Shift-click run from a folder into the root list, Move,
New folder from selection, Archive, Delete including the open chat, a failed
delete staying for **Try again**, Delete gated on `threads:delete`, Clean up
passing the ids or `null`, the row's selecting marker, ticks changed during a
move kept, one archive toast whose Undo restores exactly the archived chats and
leaves the selection alone), `workspace-sidebar-frame.dom.test.tsx` (the drawer
stays open for a selecting row and closes for a query-only link) and
`frontend/tests/e2e/sidebar-multi-select.spec.ts`.

### 53. Clean-up mode: a model you pick renames and files conversations

**Why.** A long history is badly named (the first message, or a title from the
first turn) and unfiled. **Clean up…** in the selection toolbar (§52), or
**Clean up all…** with nothing ticked, has a model the user picks read each
conversation, suggest a clearer title and a folder, and file the chats into
folders the user names or folders it proposes. The user reviews and edits the
plan before anything is written.

**Two read-only routes; the client applies the plan through the ordinary
ones.** `POST /api/threads/{id}/organize/suggest` reads one conversation and
answers a title plus a folder choice (targets mode), a free category (auto
mode) or nothing to file. `POST /api/chat-organize/consolidate` merges the
categories of an auto-mode pass into folders. Neither writes, for the reason §38
gives for the rename: a title write is a checkpoint write, refused with 409
while a run is in flight, and only `POST /state` enforces that. The approved plan
is applied with one whole-list `PUT /api/settings/chat-folders`, the
placement-only `PATCH`, and `POST /state` with the new `preserve_recency`.

**What a refactor must not simplify away.**

- **Applying never reorders the sidebar.** The move PATCH carries only
  `{metadata: {deerflow_folder}}`; any other key loses the recency exemption
  (§32). A rename is `POST /api/threads/{id}/state {values: {title},
  preserve_recency: true}`: the display-name sync then leaves `updated_at` alone
  (`update_display_name(..., touch=False)` on the store interface and both
  stores, memory and SQL). The SQL store must call
  `flag_modified(row, "updated_at")` for that, because the column's `onupdate`
  hook bumps it otherwise — the same trap `update_metadata`
  already handles. Without `preserve_recency` a rename bumps recency as before.
- **New folders are one fold over a fresh read, inside the folder-save scope.**
  `foldNewFolders` reuses an existing folder by name (ignoring case),
  de-duplicates, stops at the 50-folder cap and makes at most one PUT; the fresh
  `fetchChatFolders` read and that write run inside a `useMutation` with
  `scope: {id: CHAT_FOLDERS_MUTATION_SCOPE}`, so they queue behind the sidebar's
  own folder writes (§32). Moves go only into ids the stored response contains;
  an unreadable folder list writes nothing at all.
- **The preview's "No changes" state means the model proposed nothing.** It is
  decided when the preview opens, not from the live plan: an edit that takes
  back the last change (a cleared title, a merge into *Don't file these*) keeps
  the rows and the focused field, or only *Back* and a paid re-run could undo it.
- **Every write skips a no-op** (a chat already in its folder, a title that is
  already the title), so applying the same plan twice writes nothing. A rename
  and a move are independent: a refused rename (409, run in flight) does not
  undo the move. Failed rows stay ticked under *Review again*; nothing retries.
- **The model cannot invent a folder.** In targets mode it answers an index
  into the offered list (or an exact name), mapped back to an id on the server;
  an unknown existing id in a consolidation answer is distrusted on the client.
- **Refusals come before reading.** Unknown model 400 (never swapped, as in
  §38), `authorize_model_use` 403 **before** the conversation is read (and, for
  consolidate, before ownership is probed), the run-admission spend check 402
  (§10). Consolidate checks every `thread_id` with `require_existing` (404),
  because it bills them. The client stops the whole pass, aborting calls in
  flight, on 400, 401, 402, 403 or 422, since every remaining call would fail
  the same way; per-conversation errors (404, 409 `empty`, 502, 504) are listed
  and the pass continues.
- **Billed to real conversations, before parsing.** Each suggest call is
  recorded under the new auxiliary category `organize` on its own thread (§7);
  an unusable reply was paid for too. The consolidation call is split evenly
  across the real thread ids whose labels it merged, the remainder on the first
  share; a synthetic thread id would fall outside the per-user spend cap, which
  counts only the owner's threads. A new aux category needs a
  `CHAT_AUX_CATEGORIES` entry, `test_aux_usage_wiring.py`, and an
  `auxCategoryLabel` case in `token-usage-indicator.tsx`
  (`token-usage-aux-labels.test.ts` reads the backend list and fails otherwise).
- **The prompt is bounded and fits a 32K local model.** The digest keeps the
  first two and the last visible exchange (`extract_visible_exchanges`, the §38
  rule: no tool results, nothing hidden) plus a compacted thread's summary,
  redacts every field whole when `pii_redaction.enabled` **before** cutting
  each message and the whole digest, and is fitted to the model's window
  (422 `too_many_for_model` when the folder list cannot fit). Existing folder
  names are not redacted, so they can be matched back. The worst cases are in
  the first critical check (`test_context_fit_critical.py`).
- **Consolidation is deterministic first.** Categories equal after ignoring case
  and punctuation (keeping "C++" and "C#" apart) merge without a model, and one
  equal to an existing folder's name maps to it; the model, and the spend check,
  run only when at least two labels are still apart. A new folder needs
  `min_group_size` members (the client sends 1 when fewer than four
  conversations got a category, else 2) and new folders are capped at
  min(`max_new_folders`, 50 − existing). An unusable consolidation reply keeps
  the deterministic plan (200) and is still billed.
- **The operator's switch covers renaming, not filing.** With `title.enabled:
  false` the route forces `rename_disabled`, answers a mode-`none` request
  without reading or spending, and the dialog greys its switch.
- **Pace follows the model.** One conversation at a time on a model with
  `size_bytes` (a local one) or one that cannot be resolved, three on a hosted
  one; at most 200 conversations per pass, the same cap the consolidate route
  enforces. The setup (model, rename, mode, new-folder cap) is remembered per
  browser in `localSettings.chatCleanup`, not on the account.

**Where it's wired.**

| Piece | Location |
| --- | --- |
| Digest, prompts, parsing, deterministic merge, folder cap, split billing (pure) | `backend/packages/harness/deerflow/utils/chat_organize.py` |
| The two routes | `backend/app/gateway/routers/chat_organize.py` |
| `preserve_recency` | `ThreadStateUpdateRequest` in `app/gateway/routers/threads.py`; `update_display_name(touch=)` in `deerflow/persistence/thread_meta/{base,memory,sql}.py` |
| Aux category | `AUX_CATEGORY_ORGANIZE` in `deerflow/runtime/aux_usage.py`; label in `components/workspace/token-usage-indicator.tsx` |
| Client: API, run, plan, apply | `frontend/src/core/threads/chat-organize.ts` |
| Dialog (setup, preview, result) | `frontend/src/components/workspace/chat-cleanup/` (`ChatCleanupDialog`, loaded on first open) |
| i18n | `core/i18n/locales/*` (`chatCleanup.*`, `tokenUsage.organizeCost`) |

**No new config keys**: the routes read the existing `title` block and
`pii_redaction`, so `config_version` is not bumped.

Pinned by `backend/tests/test_chat_organize.py` (digest, redaction before the
cut, parsing, the deterministic merge, the cap, the split),
`test_chat_organize_router.py` (the refusal order, `test_the_route_only_reads`,
billing to the real thread and the split across real threads, the operator's
switch), `test_threads_router.py::test_update_thread_state_rename_preserves_recency_only_when_asked`
(memory and SQL; the SQL case fails without `flag_modified`), the two organize
cases in `test_context_fit_critical.py`, `blocking_io/test_chat_organize_offloop.py`,
`test_thread_title_suggest.py::TestTitleCleaning` (the shared `clean_title`), and
on the frontend `tests/unit/core/threads/chat-organize.test.ts` (one PUT, moves
only into stored ids, re-applying writes nothing, the read and write in the
serialized slot, the placement-only PATCH body, `preserve_recency`, the 402 stop),
`chat-cleanup/chat-cleanup-dialog.dom.test.tsx` (including Apply's folder read
and write waiting behind a sidebar folder PUT still in flight, which fails
without the scope), `chat-cleanup/cleanup-preview.dom.test.tsx`, `token-usage-aux-labels.test.ts`,
`model-picker-sites.test.ts` (the setup uses the shared `ModelSelect`, §8) and
`tests/e2e/chat-cleanup.spec.ts`.

### 54. Shared folders remember which conversations wrote to them (the folder ledger)

**Why.** "What happens to a conversation's folder when the conversation is
deleted?" has two answers. Its own folder, `/mnt/user-data` (`workspace/`,
`uploads/`, `outputs/`), belongs to exactly that conversation and was already
deleted with it by `DELETE /api/threads/{id}`; the Files tab and the delete
confirmation now say so (§49). A **writable custom `sandbox.mounts` entry** is
different: every conversation and every user shares it, it outlives all of
them, and nothing recorded who created or changed what in it. The ledger
records, per top-level entry of such a mount, which conversations created,
edited or inherited it and an edit log, shows that under **Shared folders** in
the Files tab, and, after the last conversation involved is deleted, **offers**
to delete the folder. It never deletes one on its own.

**How it is filled.** `FolderLedgerMiddleware` watches the tool calls that write
there. `write_file` (write or append) and `str_replace` (edit) count only when
the normalized result is exactly `"OK"`; before the call the host entry is
checked with `lstat` in a worker thread: missing means this conversation created
it (`observed_create`), present or an invisible host means `preexisting`. `bash`
is best effort: literal `<mount>/<name>` references are probed before and after,
an entry that appeared is `inferred_shell`, an entry the command removed retires
its row (so the next creator of that name is credited), and an invisible host
records nothing. Read-only mounts, `/mnt/user-data`, the ACP workspace and the
skills root are never tracked, and the longest matching mount wins. Rows live in
four tables (`folder_ledger_folders`, `_touches`, `_events`, `_dismissals`;
migration `0057_folder_ledger`): a folder is unique per (mount, name) among live
rows and bound to its host entry (`host_root`, `host_entry` = `st_dev:st_ino`),
a touch is per (folder, user, thread) with a tombstone, events are capped at 200
per folder, and a dismissal is per (folder, user).

**What a refactor must not simplify away.**

- **Offered, never automatic, and narrow.** Deletion needs, in order: the folder
  is visible to the caller (404 otherwise, no existence oracle); a tool write saw
  it being created (`observed_create` only: 403 `shell_inferred` or
  `preexisting` otherwise, because a `mv` of existing data makes a name appear
  during a command just as `mkdir` does); the caller's conversation created it,
  or the caller is an admin (403 `not_creator`); `confirm_name` equals its name;
  the name is one path segment; the mount is still configured **writable**,
  still points at the recorded host directory and is visible to the Gateway (422
  `mount_unavailable` / `changed` / `host_not_visible`; an unreadable config
  counts as unavailable, never as default); no live conversation uses it (409
  `in_use`); and the entry on disk is still the recorded one (422 `changed`).
  The orphan dialog ticks nothing, lists non-deletable folders under *Kept* with
  their reason, and **Don't ask again** dismisses for the caller only, until new
  activity.
- **The row is bound to the entry, not just the name.** A recorded call that
  saw the bound entry before it ran moves the binding to the entry it left (a
  bare file rewritten by an atomic replace gets a new inode); nothing else
  moves it. A repointed mount or a folder replaced outside the ledger therefore
  stops matching, and the delete refuses it rather than remove data DeerFlow
  never saw created.
- **The delete is confined.** `deerflow.folder_ledger.fs` opens the mount root as
  a directory descriptor, checks the entry without following links, then
  `rmtree(name, dir_fd=…)` or `unlink`; it refuses a link, a special file, a
  target containing another mount's host root or DeerFlow's `base_dir`, and a
  platform that cannot do this safely. It never removes the mount root. The
  removal and the `deleted_at` mark run together under `await_drained`.
- **Liveness is computed at query time, across every user.** A touch is live
  when it is not tombstoned, its `threads_meta` row exists, and it is not a
  hidden edit version (§18) or Side Chat whose root or parent row is gone.
  Orphans are selected only through the caller's own touches (every login's
  with multi-user mode off, matching the thread routes' owner scope), but any
  other user's live conversation keeps the folder, and liveness is checked on
  every candidate before the answer is capped. `DELETE /api/threads/{id}`
  tombstones the thread's touches and a branch inherits the parent's live
  touches as `inherited`, both best effort (`routers/threads.py`); a missed
  tombstone is harmless because a missing `threads_meta` row already reads as
  deleted. A write clears its thread's tombstone, because thread ids come back
  (a stale tab, an IM binding) and the recreated conversation uses the folder.
- **The recorder's chain position is its contract.** It is appended just before
  `ToolErrorHandlingMiddleware`, only when a writable mount is configured, so
  every gate outside it (authorization, audit, read-before-write, the harness
  guard, tool-progress short circuits) has already let the call through and the
  result it reads is normalized. Being in the shared base chain is what makes
  subagent writes count (`CHAIN.md` entry 14b).
- **It writes through the synchronous engine in a worker thread.** The recorder
  also runs on the subagents' persistent loop, where the Gateway's loop-bound
  async pool must not be used, so it uses `database.app_sync_sqlalchemy_url`
  like project memory, waits at most 10 s, and **fails open** everywhere: a
  ledger error never changes a tool result.
- **Other users stay anonymous.** The folder detail shows another user's
  conversation as a stable `other-<16 hex>` pseudonym with no title or run id;
  the detail is visible only to the creator and to users with a touch (to every
  login with multi-user mode off).
- **Only providers that honour mounts record anything**: the local provider and
  AIO in local-container mode. An external AIO `base_url` or a provisioner
  ignores the mounts, so the recorder does too. Without a SQL session factory
  (`database.backend: memory`) it does nothing and the routes answer
  `available: false` (lists) or 503.
- **The frontend's offer hangs on one notice per user action.** Every delete path
  calls `notifyThreadsDeleted(ids)` exactly once, Side Chat ids included
  (`useDeleteThread` on success, and with the Side Chat ids alone when the
  parent's delete fails after they went; `useDeleteThreads` per batch, §52);
  `FolderOrphanOfferHost` (mounted in `workspace-content.tsx`) coalesces notices
  for 300 ms, asks `POST /orphans` once (in chunks of 500 ids), and opens the
  dialog only when something comes back. A failed lookup only logs.

**Known gaps.** Changes made outside DeerFlow, MCP filesystem writes and shell
paths built at run time are invisible, so a folder can look unused when it is
not; the delete still requires the creator or an admin and an explicit tick in
a dialog that starts with nothing ticked (the client sends `confirm_name`; it
guards against a wrong id, not a typo). Read-only shell commands that name a
folder count as touches, which only keeps folders longer. Under AIO with
Docker-out-of-Docker, a `host_path` that happens to exist inside the Gateway
container as a different directory would be judged against the wrong directory.
A delete racing a brand-new first write has a small window between the live
check and the removal. A folder removed outside DeerFlow and recreated by
another conversation keeps its first creator until the delete refuses it, and a
filesystem that hands the recreated folder the old inode number defeats the
binding check.

**On an upstream sync.** `0057_folder_ledger` chains onto
`0056_merge_prefs_thread_shares` and is the fork's migration head, so the next
merge point names it as the fork parent
(`persistence/migrations/FORK_NOTES.md`; `test_migration_merge_points.py` pins
the parent). The chain insertion is a fork block in upstream's
`tool_error_handling_middleware.py`, and the delete and branch hooks are fork
blocks in `routers/threads.py`.

**Where it's wired.**

| Piece | Location |
| --- | --- |
| Tables, async repository, sync recorder store | `backend/packages/harness/deerflow/persistence/folder_ledger/`; migration `versions/0057_folder_ledger.py` |
| Mount classifier, bash references, host probes; confined delete | `deerflow/folder_ledger/mounts.py`, `deerflow/folder_ledger/fs.py` |
| Recorder and its chain position | `deerflow/agents/middlewares/folder_ledger_middleware.py`, `tool_error_handling_middleware.py` |
| Routes and thread hooks | `backend/app/gateway/routers/folder_ledger.py` (`/api/folder-ledger/*`); calls from `routers/threads.py` |
| Client, event bus | `frontend/src/core/folder-ledger/` (`api.ts`, `events.ts`) |
| Files-tab section, delete confirmation, orphan offer | `components/workspace/thread-files/thread-shared-folders.tsx`, `thread-delete-dialog.tsx`, `folder-ledger/folder-orphan-offer.tsx` |
| i18n | `core/i18n/locales/*` (`folderLedger.*`, `threadFiles.ownFolderNote`) |

**No new config keys**: it reads the existing `sandbox.mounts` and `database`
blocks, so `config_version` is not bumped.

Pinned by `backend/tests/test_folder_ledger_middleware.py` (attribution, only an
exact OK counts, untracked paths, fail-open, the chain position
`test_shared_chain_places_it_just_outside_tool_error_handling`, providers that
ignore mounts, the entry binding, a removed folder retiring its row),
`test_folder_ledger_repository.py` (first-writer races, a straggling write
not keeping a folder, a reused thread id keeping it, liveness across users and
for hidden dependents, live folders never crowding out an orphan, per-user
dismissal, the binding; its PostgreSQL half needs `TEST_POSTGRES_URI`),
`test_folder_ledger_router.py` (scoping, the shared workspace, pseudonyms, every
refusal including a renamed folder, a repointed mount and a replaced entry, the
data-root protection, 409 when used again, per-user dismiss, the
`threads:delete` gate),
`test_migration_0057_folder_ledger.py`, `blocking_io/test_folder_ledger_offloop.py`,
`test_threads_router.py::test_branch_and_delete_hand_the_folder_ledger_its_thread_lifecycle`,
and on the frontend `tests/unit/core/folder-ledger/{api,events}.test.ts`,
`folder-ledger/folder-orphan-offer.dom.test.tsx` (one lookup per burst, nothing
pre-checked, no retry), `thread-files/thread-shared-folders.dom.test.tsx`,
`thread-delete-dialog.dom.test.tsx`, `core/threads/delete-thread.dom.test.tsx`
and `tests/e2e/folder-ledger.spec.ts`.

### 55. A coding agent that checks its work, learns skills and ships through git

The goal was parity with a mature [Hermes Agent](https://github.com/NousResearch/hermes-agent)
install on coding work: a closed learning loop for skills, gates that catch a
model's coding mistakes from facts rather than from its own account, reliable
git/PR primitives, and a non-empty skill library on a fresh install. User
reference: [docs/guide/coding-agent.md](docs/guide/coding-agent.md).

**Edit gates** (`deerflow/sandbox/tools.py`, `deerflow/sandbox/syntax_check.py`).
`str_replace` documented "must appear exactly once" and replaced the first
match anyway, reporting `OK`; it now refuses with the count and lines and
leaves the file alone. A successful write of a `.py`/`.json`/`.yaml`/`.toml`
file whose result no longer parses gets a warning appended after `OK`. Three
properties are load-bearing:

- **Advisory, not a block.** `write_file`'s own size policy tells the model to
  write long files in parts, so a half-written file is legitimately broken in
  between. The opt-in blocking gate (`harness_guard.write_verify_syntax`) stays
  the only block, and only refuses an edit that breaks a file that parsed
  before. Both use one parser set (`verify_content_syntax` delegates to
  `check_syntax`), so they never disagree.
- **No false positives.** JSON with comments and trailing commas, templated
  YAML (`{{`/`{%`/`{#`), YAML custom tags (`yaml.compose_all`, not
  `safe_load`) and a leading BOM are accepted; an edit warns only when the
  file parsed before it and no longer does; a parser failure that is not a
  syntax error (Python's 4,300-digit integer limit) means "not checked", and a
  checker that raises falls back to plain `OK`. A warning on a correct file
  costs a turn of second-guessing and teaches the model to ignore the warning.
  For JSON with comments the reported line comes from the comment-stripped
  parse (comments are blanked, so lines and columns stay put).
- **Success is the first line, `OK`.** The folder ledger
  (`folder_ledger_middleware._succeeded`) and the frontend's write preview
  (`frontend/src/core/artifacts/preview.ts`) used to compare the whole result
  to `OK`; both now accept a first line of exactly `OK` with a non-error
  status, so a write carrying the warning is still attributed and previewed.
  The ambiguity refusal starts with `Error:` and counts overlapping matches.

**Verify before finishing and the learning nudge** (`deerflow/agents/middlewares/completion_review_middleware.py`).
One middleware, registered just before `TodoMiddleware` in the lead chain, so
the reverse-order `after_model` lets an open to-do list's reminder go first.
It mirrors the todo completion reminder: a clean final answer is held back
**once per (thread, run)** and the next request carries one hidden
`HumanMessage` (`hide_from_ui`), restored on a failed model call so the retry
still sees it. It honors the same stops (`loop_capped`, `token_capped`,
`spend_capped`, safety/length markers, error fallback, tool-call intent) by
importing the todo middleware's constants, so a cap can never be resumed by
this gate. The verify line needs code edited (by suffix: docs, data and config
are not code) after the last `bash` call, a successful edit, and `bash` bound;
the learning lines need `skill_evolution.enabled` and `skill_manage` bound.
The turn starts at the last human message that is not a hidden or
`*reminder`-named framework message.

**The skill ledger and curator** (`deerflow/skills/learning.py`). With skill
evolution on, every skill load is counted **when it happens**, in
`skill_usage.record_skill_usage` — the one funnel for `SKILL.md` reads and
slash activations (multi-select included), for the lead and for subagents —
on a bounded background executor, into `<user skills root>/_skill_ledger.json`.
After each run the curator is queued behind that run's loads and runs at most
daily, switching off agent-written skills unused for
`archive_unused_after_days`. Do not "simplify" these away:

- **Counted at the load, not reconstructed at the end.** Reading the turn at
  `after_agent` missed subagent loads, loads summarization compacted away and
  multi-skill selections, and re-counted Goal continuations.
- **Outside the projected tree.** A ledger under the custom-skill root changed
  the sandbox projection's source digest on every write and forced a rebuild;
  beside `_skill_states.json` only that file's contents are hashed.
- **Agent-written from the current lifecycle**: the last `create`/`delete`/
  `human_delete` record must be a `create` by `author: agent`, so a skill the
  user installs after an agent skill of that name was deleted is never touched.
- **A switch, not a deletion, and only where it can be undone**: the per-user
  enabled state Capability Center → Skills toggles, which is admin-only, so
  the curator runs only when `user_role` is `admin` or absent. Once archived the
  curator leaves the skill alone until its next load.
- **Last activity, with a floor**: the latest of its last load, last write and
  file mtime, never earlier than `tracking_since` (the ledger's first save), so
  an upgraded install does not archive skills it used before counting began.
- **Crash-safe telemetry**: a cross-process lock around read-modify-write; a
  read error or lock timeout skips the write, only an undecodable file starts
  fresh; the archived marker is saved before each switch-off and the prompt
  caches are refreshed even when a later save fails.

One limit remains: the nudge's tool-call count and the "patch your custom
skill" line read the turn as it stands after compaction, so a very long run
can be under-counted — which errs toward not reminding.

**Bundled coding skills** (`skills/public/`). Six skills adapted from Hermes
Agent (MIT; several from obra/superpowers), each with its `LICENSE.txt` and
author credit and with Hermes tool names mapped to DeerFlow's, plus
`git-pr-workflow` (`scripts/gitflow.sh`: branch, checkpoint/restore outside
the real index, commit with secret and default-branch refusals, push with retry
and read-back, idempotent PR create/status through the GitHub REST API with the
sandbox token or `gh`'s login, worktrees for parallel subagents). The shell
script is the only place it starts processes; its Python helpers (JSON
formatting, the staged-diff secret scan, the REST client) spawn nothing,
because the skill scanner rates any Python `subprocess` call an error, and a
waiver cannot be landed ahead of a brand-new file (a proposed waiver must match
a finding already in the tree) and `repo-change-cycle` (the setup
brief this repository follows, in `references/setup-brief.md`). Public skills
are read in place and enabled by default, which is what makes "a fresh install
is not empty, and updates improve it" true. **Every enabled public skill's
name rides each small-window request** (`<skill_index>`): before these skills
the 32K critical check had 9 tokens of headroom in Double Plus Ultracode, so
the index boilerplate in `deerflow/skills/describe.py` was reworded tighter
than upstream's (same instructions) to pay for them. An upstream sync that
restores the long form fails `test_context_fit_critical.py` loudly; pay again
rather than raise the allowance.

**Change cycle and repo map.** `CHANGE_CYCLE.md` became `change_cycle.md`,
restructured to the setup brief (levels 1–3, the sync point, the PR summary,
merge on green), keeping the critical checks, the README duty and the opt-in
model audit. The FORK.md checklist's budget and stale-row commands moved to
*How to use this file*. `docs/repo-map/` maps every shipping file to features
and `backend/tests/test_repo_map.py` keeps it honest (coverage, stale rows,
features with existing tests, boards). `docs/quality-exceptions.md` records
redundancies level 3 keeps on purpose.

**Config** (`config_version` 75): `harness_guard.verify_before_finish` (true),
`skill_evolution.nudge_after_tool_calls` (8) and
`skill_evolution.archive_unused_after_days` (90). The upgrade merges the new
keys into existing installs; `skill_evolution.enabled` keeps its value.

No checklist row: the backend tests run inside `make test` and fail loudly;
the skill tests run in Skill Review CI on every change under `skills/public/`.
Pinned by `backend/tests/test_str_replace_ambiguous_match.py` (refusal, file
untouched, the warning path; red on the old code),
`test_sandbox_syntax_check.py` (the accepted shapes beside the real errors),
`test_completion_review_middleware.py` (once per run, every stop, open to-dos,
the hidden retry-safe reminder, the code-suffix and after-last-edit rules, the
learning lines' preconditions, the ledger hand-off failing open),
`test_skill_learning_ledger.py` (agent-written only, last activity, the user's
re-enable winning, daily cadence), `test_change_cycle_doc.py`,
`test_repo_map.py`, and `tests/skills/test_coding_skills.py` /
`test_git_pr_workflow.py`.

### 56. CAD models you can turn in the file preview

**Why.** The CAD module (§51, since removed) shipped bundled and on, and its GLB
and STL files could only be downloaded: on a phone, looking at a part meant a
second app. Its picture covered the first look; this added rotation. Roadmap
item 46. It now shows the bodies and `assembly.glb` that the `cad-modeling`
skill's `cadkit.py` renders in the per-thread container (§58), and any other GLB
or STL.

**What.** `examples/deerflow-extension-cad-preview`, a browser-only package on
the host's `artifactPreviews` contract, in the Office preview's layout: no tool
and no route. A `.glb`, `.stl` or `*.failed.glb` in the artifact panel, the
reader or the Files view becomes a model with Fit, Reset, Top, Front and Iso,
an edges toggle, and a `role="status"` line giving the bounding box in
millimetres in the CAD frame (Z up). A failed GLB carries a banner naming its
report. The package README holds the user's half (limits, units, build);
`docs/guide/file-previews.md` the guide.

**Bundled and on by default,** the way the CAD module was: a snapshot in
`backend/extensions/sources/deerflow-extension-cad-preview`, an
extensions-group entry and a `[tool.uv.sources]` path in
`backend/pyproject.toml` with no platform marker (the Python half is a
registration and the rest is built browser assets), an enabled `plugins:` record
in `config.example.yaml`, and a `config_upgrade.py` migration that names
`cad-preview` alone, as migration 73 did for `cad`: migration 76, so
`config_version` is 76 in the example and both chart copies. Like every
migration that delivers a record, it rewrites `config.yaml` without its comments
and keeps the original as `config.yaml.bak`; the release note says so.
Rejected: off by default.
A viewer that waits for an operator leaves every default CAD user with files
they can only download, and the parsers, not the switch, are what contain a
hostile file. `make extension-disable NAME=cad-preview` turns it off, and GLB
and STL files go back to the download fallback.

**The decisions, and what was rejected.**

- **three.js 0.187.0, pinned exactly and bundled.** Its core is 565 KB
  minified (140 KB gzip) against Babylon's 1.54 MB; model-viewer has no STL
  loader and pulls its decoders from a CDN; Online3DViewer fetches its parts
  from jsdelivr at run time. Nothing is fetched from outside the server.
  `build.mjs` fails an asset over 3 MiB, under the host's 4 MiB cap.
- **A package of its own.** Viewing a model needs no geometry kernel, and the
  viewer reads any GLB or STL, not only one CAD tool's.
- **One self-contained module Worker per file.** Plugin assets are served with
  `Content-Security-Policy: sandbox`, so the Worker's origin is opaque: it can
  neither import further chunks nor fetch, and `new Worker(url)` needs a
  same-origin URL (`docs/full-stack-plugins.md` now states both). It gets its
  own copy of the bytes, answers with fixed codes only, and is terminated when
  it answers, after 15 seconds, or when the preview closes.
- **Counts are summed from the file's declarations and checked before anything
  is allocated:** 1,000,000 triangles, 1,000,000 vertices, 20,000 primitives
  or nodes, a 4 MiB JSON chunk, a node depth of 64. GLB is a strict glTF 2.0
  subset (no `uri` buffers, no `extensionsRequired`, triangles only, every
  accessor, buffer view and index bounded, node cycles refused); an STL is
  binary whenever 84 + 50 n equals its length, even with a `solid` header.
  Feature edges are computed in the Worker and skipped above 600,000 triangles.
- **GLB is metres and Y-up, STL millimetres and Z-up.** `cadkit.py` writes
  `assembly.glb` in metres and Y-up from its millimetre, Z-up bodies (the CAD
  module wrote a root scale of 0.001 for the same reason), so this viewer, like
  any glTF tool, shows the real size; a GLB with millimetre vertices and no
  scale reads 1000 times too large. A part of several bodies (one node each) is
  drawn whole in one draw call, with a group range per node.
- **No STEP preview.** An OpenCascade WebAssembly build is 7,604,031 bytes,
  over the per-asset cap, LGPL-2.1, cannot be fetched by an opaque-origin
  Worker, and would tessellate differently from the kernel that wrote the
  part. The GLB or STL is the preview and the STEP the download (roadmap.md,
  *Deliberately not*).
- **One generic host change.** `frontend/src/core/artifacts/binary-preview.ts`
  throws a named `PreviewTooLargeError`, and `MountedPreview` says the file is
  larger than the 25 MiB preview limit (en-US, zh-CN) and offers no retry;
  before, an oversize file read as one that could not be opened.

**What must not be simplified away.**

- **One WebGL context per mount, released in `dispose()`.** The order is the
  README's: the pending frame, observers, controls, geometries and materials,
  render lists, `renderer.dispose()`, `forceContextLoss()`, the canvas shrunk
  and removed, the Worker terminated, Blob URLs revoked. Browsers keep about
  sixteen live contexts, and a leak shows only after many file switches, as
  older previews going blank. A mount already aborted creates no context, and a
  lost context says *Display lost* and offers *Reload*.
- **Render on demand.** No animation loop, no damping, no auto-rotation: the
  e2e idle-frame check fails on any of them.
- **No allocation before the caps.** A test proves no large typed array exists
  when a cap is hit; a new glTF feature is a new check with a hostile fixture.
- **The theme is read, not copied.** The edge colour is resolved from
  `--foreground` and resolved again when the theme changes, without a remount.

**Known gaps.** There was no real phone and no GPU where it was built: 390 px
was emulated and WebGL ran on SwiftShader, so a real phone with a GPU browser is
the owner's acceptance check. At 390 px the chat header's toolbar
(`chat-instance.tsx`, a row that does not shrink) runs past the viewport behind
the panel's sheet, with or without this package, so the spec checks page-level
overflow only from 600 px up; it checks the viewer's own box at every width. A 3MF gets the download fallback. The bounding box is measured
on the triangles, so a curved face can read up to the mesh tolerance under a
report that measured an exact solid. The `*.failed.glb` banner was named for the
CAD module's failed builds; no shipped tool writes that name now, and it stays
for any tool that does.

**On an upstream sync.** The package is fork-only. Upstream owns the host files
it touches: `binary-preview.ts` (the named error), `plugin-artifact-preview.tsx`
(the reason in `MountedPreview`), the i18n locales, `catalog.ts` and
`bundled-documentation.json`. An upstream change to how previews mount and
unmount is where a context leak would come from, and only the e2e spec sees it,
which is why this feature has a checklist row. A sync that touches the example
fails `test_bundled_cad_preview_extension.py` until the snapshot is refreshed
(leaving out `node_modules`, `.venv` and `__pycache__`).

Coverage: the package's `node --test` suites (`glb`, `stl`, `mesh` and
`worker-client`: hostile files, and an indexed GLB of three vertices with more
than a million index triplets refused before allocation) and its
`test_registration.py`; `scripts/check_extension.py` on the package; the
frontend `binary-preview.test.ts` and `plugin-artifact-preview.dom.test.tsx`;
`frontend/tests/e2e/cad-preview.spec.ts` (a GLB, an STL, a failed GLB and a GLB
of two bodies in the panel and the reader at 1440 and 390 px, the bounding box
against `report.json` within 0.1 mm, both download fallbacks, twenty file
switches with one live context, no idle frames, the theme switch, and GLB and
STL unchanged with the plugin absent or disabled); and
`backend/tests/test_bundled_cad_preview_extension.py`, which also holds
migration 76's cases (delivered once to an install on version 75, a removal
that sticks, an operator's own record left alone); `test_config_upgrade_script.py`
only pins the example's plugin order (`workflows`, `cad-preview`, `cad-design`).

### 57. A deviation monitor: a second model keeps the run on the request

**Why.** A long run drifts without failing. The agent reads a large document,
the request ages out of the window or is compacted away, and the model settles
into what its remaining context suggests, usually "summarise this", in place of
the question asked. The run completes and nothing errors. `make drift-eval`
(§25a) measures that failure offline; this catches it in a live run. The
deterministic guards (the context-window guard, loop detection, HarnessGuard,
the token and spend caps) see sizes and repetition, not whether the work still
serves the request.

**What.** A per-chat monitor, off in every chat. The compass button in the
composer's tool row opens a dialog: the monitor model (the shared `ModelSelect`)
and a cadence (every 1-50 agent steps, every 1-20 turns, or every turn). The
run context carries `deviation_monitor: {enabled: true, model, cadence: {mode,
every}}`; `DeviationMonitorMiddleware` on the lead chain asks the monitor model
for `on_task` / `drifting` / `unsure` and, on a confirmed drift, stops the run
or, in a mode with subagents, retries once. A status bar above the composer on
both chat pages reads the `deviation_monitor` thread-state channel, and
**Settings → Deviation monitor** holds per-browser defaults for new chats. The
operator block `deviation_monitor:` (`enabled: true`, `judge_timeout_seconds`
60, `max_evidence_chars` 24000) offers it; `GET /api/features` reports
`deviation_monitor.enabled` so the composer hides the button when it is off.
`config_version` is 77 in the example and both chart copies; `config_upgrade.py`
delivers the block by shape, so no migration. User guide:
`docs/guide/deviation-monitor.md`.

**Core, not an extension.** The extension contract was evaluated first, as the
root `AGENTS.md` requires. A contributed middleware runs inside
`IsolatedMiddleware`, which is fail-open and observational: it mirrors no
`can_jump_to`, so it cannot jump back to the model, and it cannot strip a
response's tool calls or stamp a run stop reason. A warn-only monitor could ship
as an extension; one that stops a run, or retries it once, changes the agent
loop, which is core's job (precedent: CompletionReview, §55). Adding an
intercepting, fail-closed contribution kind to the public extension API for one
feature was rejected as more surface than the feature. Judge calls are billed
through the run journal directly rather than through `observe_system_model_call`,
because `SystemOperationKind` has no monitor kind and adding one changes the
public API.

**The owner's choices.**

- **On drift, stop the run.** In a mode with subagents (Ultra's `task`,
  Democracy, Plus and Double Plus Ultracode's workflows: `subagent_enabled`, a
  workflow `mode`, or workflow `plugin_options`) the first confirmed drift
  retries once instead: the drifting calls are dropped, a visible notice is
  added, and the next model call carries a request-only hidden
  `HumanMessage(name="deviation_monitor_reminder", hide_from_ui)` restating the
  request and asking for smaller pieces through subagents. A second confirmed
  drift in the same reply stops it, and so does the first in an Ultra or
  Democracy run whose `task` delegations are used up (the per-run total, or
  `subagent_limit_capped`), since every `task` call the retry asked for would
  be stripped.
- **The user picks the model with the shared picker**, preselected from the
  chat's last monitor model, else the Settings default, else the chat's model.
- **The agent waits for each check.** No parallel judge: on one local GPU a
  parallel check queues behind the main model or evicts it, and a blocking
  check leaves no task to drain before the end-of-run journal snapshot.
- **Cadence: every X steps, every N turns, or every turn.** A turn is one user
  message and the agent's work on it. A turn check runs once per turn, at the
  final answer that CompletionReview and the to-do list let stand.
- **Per chat, with Settings defaults** that a new chat has written into its own
  override; an existing chat never picks them up.

**Decisions, and why.**

- **A step check judges a response before its tool calls run**, so a stop
  prevents the drifting actions rather than reporting them.
- **Steps, the turn counter and the one retry belong to the user turn, not the
  run.** An approval resume, a batch follow-up and a goal wakeup are new runs
  over the same user message; counted per run, a reply that pauses for approval
  every two steps was never checked at "every 3 steps", counted as several
  turns, and could retry once per resume. The channel keeps the turn's
  bookkeeping (`turn`, the user message's `request_id`, `retried`, and
  `last_checked_step`), and a run over the same message starts from it, its
  step count from the turn's responses still in the thread (the last check is
  the floor when compaction removed some). A response an inner `after_model`
  (the to-do reminder, the completion review) sends straight back to the model
  never reaches this middleware's `after_model`; the next `before_model` counts
  it, and a step check is due once `every` steps have passed since the last
  one, so a due step that was sent back is checked at the next response.
- **Noise control.** A `drifting` verdict is asked once more; the monitor acts
  when both agree, or when one does and a mechanical signal (a partial read, a
  truncated or elided result, three or more failed tool calls in the turn, a
  HarnessGuard flag, a compaction in the run, a full window) backs it. The
  thread keeps its summary for good, so only a summary that changed since the
  run started is a signal; an older one is evidence. A
  malformed reply, a timeout or a provider error is `unsure`: shown, never acted
  on. The prompt says "when in doubt, on task", because a false stop costs the
  user's run. §25a's warning that a judge agrees with fluent output is why a
  single verdict never acts alone without a signal.
- **A stop reuses the money cap's shape**: tool calls removed with
  `clone_ai_message_with_tool_calls`, text kept, a note appended to the same
  message (same id), `deviation_stopped` stamped on `runtime.context`, the run
  record `success` with that stop reason. A stopped final answer stays visible
  with the note, marked off-task by `additional_kwargs.deviation_monitor_action`.
  The note is in `content`, so IM channels and older clients show it too. The
  marker also carries the note, so the next check shows the held-back response
  as the agent wrote it plus a neutral `Harness:` line, never the monitor's own
  verdict as the agent's words (and never as a signal, which would confirm the
  next drift on one verdict).
- **`deviation_stopped` joins both stop lists** (`_COMPLETION_REMINDER_RUN_STOP_REASONS`
  and `GOAL_RUN_HARD_STOP_REASONS`), the goal and scheduled-notes contracts, the
  IM notice texts and the goal bar's copy, so no to-do reminder, completion
  review or goal continuation resumes a stopped run, and the monitor never
  checks or resumes a run a loop, token or spend cap stopped. As with the other
  hard stops (`test_goal_worker.py`), the goal check still runs on the visible
  answer: the goal is met only if it says so, and otherwise stands down with
  `deviation_stopped` unless it names another blocker.
- **Evidence is sized to the monitor model's window** (`configured_model_budget`,
  `estimate_tokens`, `REQUEST_FIT_SHARE`), capped by `max_evidence_chars`: the
  request verbatim, goal and to-dos, the last six steps of the turn (older ones
  shorter), the compaction summary, the signals and a capped excerpt of the
  latest tool result framed as data and JSON-encoded like the step results, so
  a `>>>` in it cannot close the frame. Older steps go first; **the request is
  never cut**, and when it alone does not fit the check is skipped as `unsure`.
  Otherwise the monitor would repeat the silent truncation it exists to catch.
- PII is redacted as `runtime/goal.py` does. The monitor model is authorized at
  run start with `authorize_selected_model`; a refusal shows as `off` with the
  reason. Judge calls are billed in-run (`middleware:deviation_monitor`), so the
  spend caps see them from the next step. The sync embedded-client path runs
  the same check.
- **The main request gains nothing**: no tool, no system-prompt text, only the
  retry's hidden reminder, so `test_context_fit_critical.py` is unchanged.
- **The client omits the key while the chat's monitor is off**, and absent means
  off with nothing written. The write that starts a turn is `on_track` with
  `last_checked_step: null`, which the bar shows as **Watching**: no check has
  run in this turn yet. `drifting` is one unconfirmed flag after the re-check,
  so the bar says "not confirmed", never "re-checking".
- **The bar follows what the running run was sent.** A run reads the chat's
  choice once, at submit, so a change made during it shows as applying from the
  next message instead of hiding a bar whose run is still monitored, or showing
  Watching over a run nobody checks. Once idle, a report older than the newest
  run is not current (an unmonitored run writes nothing). The run builder reads
  the stored choice through `normalizeDeviationMonitorSetting`, as the button
  and the bar do, so a damaged choice they show as on is sent as shown.
- **A new chat's Settings default is held in memory** (`seedThreadContext`)
  until the chat is sent (`promoteThreadContext`) or the user changes a choice
  in it, so a new chat left without a message leaves no `localStorage` record;
  a default model that left `config.yaml` is dropped once the model list has
  loaded.
- **Advisory, not a security boundary.** Text the agent read can steer the
  monitor's model too.

**Pieces.**

| Piece | Where |
| --- | --- |
| When to check and what to do; the state channel | `deerflow/agents/middlewares/deviation_monitor_middleware.py` |
| Evidence, prompt, parse, call, billing | `deerflow/agents/middlewares/deviation_monitor_judge.py` |
| Operator block, per-run parser, rejection codes | `deerflow/config/deviation_monitor_config.py`, `config/app_config.py` |
| Registration, right outer of CompletionReview | `deerflow/agents/lead_agent/agent.py` |
| Stop vocabulary | `todo_middleware.py`, `runtime/runs/schemas.py`, `app/scheduler/notification_text.py`, `contracts/thread_goal_contract.json`, `contracts/scheduled_goal_notes_contract.json`, the goal bar's `deviationStopped` copy |
| Gateway: canonical context key, server-owned channel, features flag, history head | `app/gateway/services.py`, `routers/features.py`, `routers/threads.py` |
| Journal tag | `runtime/events/catalog.py`, `contracts/run_event_stream_contract.json` |
| Run context, defaults, channel reader | `frontend/src/core/threads/deviation-monitor.ts`, `core/threads/hooks.ts` (`buildRunContext`), `core/threads/stream-state.ts`, `core/settings/local.ts`, `core/features/deviation-monitor.ts` |
| Button, dialog, status bar, new-chat seeding | `frontend/src/components/workspace/deviation-monitor/`, `input-box.tsx`, both chat pages |
| Settings page | `frontend/src/components/workspace/settings/deviation-monitor-settings-page.tsx` |
| The shapes both sides read | `contracts/deviation_monitor_contract.json` |

**What must not be simplified away.**

- `deviation_monitor` in the Gateway's `_CONTEXT_CONFIGURABLE_KEYS` and the
  browser's `THREAD_SCOPED_CONTEXT_KEYS`: either list drops the key silently,
  and the button lights up over a run nobody checks.
- `buildRunContext` sends the key explicitly through `deviationMonitorRunContext`;
  the settings spread would put a switched-off `{enabled: false, …}` on the wire.
- The POST `/history` head projects the channel, or the bar falls back to
  Watching after every run and reload.
- The middleware stays right outer of CompletionReview and outer of the
  context-window guard: its reverse-order `after_model` must see their verdicts
  and the cap stamps first, and the guard must measure the retry reminder.

**Known gaps.** No live model acceptance ran here: there were no LLM keys and no
GPU, so every model call is faked at the model boundary (a real `create_agent`
graph and a real `create_chat_model` path with a fake chat model included). The
owner's acceptance is `make drift-eval MODE=agent` with the monitor off and on,
on the same real model; the eval's agent mode sends no run context yet, so
roadmap item 60 first gives it an option that turns the monitor on. Turns mode has no `checking` status,
because whether a response is the final answer is known only after the model
call. Subagents are not monitored inside their own loops; only what they return
is judged. The turn is keyed on the user message's id, so a resume after
compaction removed that message starts a new turn (its count and its retry),
and a compaction made by the first step of a resumed run is not a signal. `GOAL_RUN_HARD_STOP_REASONS` still lacks `spend_capped`
(pre-existing, a separate decision).

**On an upstream sync.** Upstream owns `services.py`, `routers/threads.py`,
`lead_agent/agent.py`, `todo_middleware.py`, `runs/schemas.py` and the i18n
locales; a refactor of any of them can drop a list entry or the history
projection without a visible failure, which is why this feature has a checklist
row.

Coverage: `backend/tests/test_deviation_monitor.py` (request parser, evidence,
judge parse, cadence, the turn scope across runs, stop, noise control,
subagent retry, skips, run start,
billing, the sync path, the operator block, the stop vocabulary, and
`TestSharedContract`, which regenerates the contract fixture's run-start
write, stop message and stop state from the middleware),
`test_deviation_monitor_graph.py` (a real graph: a stop before the drifting tool
runs, the retry reminder, a response sent back by an inner middleware, chain
order), `test_deviation_monitor_gateway.py` (canonical context, server-owned
channel, features), `test_thread_goal_contract.py` (the POST `/history` head
projects the channel), `test_goal_worker.py` (the goal after a
`deviation_stopped` run),
`tests/blocking_io/test_deviation_monitor_offloop.py`; the frontend
`tests/unit/core/threads/deviation-monitor.test.ts` (with the contract fixture),
`tests/unit/core/settings/deviation-monitor-storage.dom.test.ts`,
`tests/unit/components/workspace/deviation-monitor/` and
`tests/e2e/deviation-monitor.spec.ts`, whose stop case renders the fixture's
real stop message.

### 58. CAD design page and the CAD container

**Why.** Iterating on a part is looking, not reading. Roadmap items 61-64 asked
for CAD as a place of its own: the conversation on one half of the screen, the
part on the other, and a version for every render. The first release (2026-11-23)
drafted OpenSCAD that the viewer's browser rendered, with sliders and a Finalize
step that ported the draft to CadQuery for the CAD module's `cad_build` (§51).
On 2026-11-25 the owner chose the loop that proves itself on real parts instead:
the agent writes parametric multi-body OpenSCAD, renders each body with the
`openscad` CLI, checks the meshes in Python (clashes across poses and sweeps,
gaps), looks at cross-sections and a shaded render, checks the print (overhangs,
bridges, thin walls, a slicer without supports) and the strength (hand
calculations), writes STEP through CadQuery's kernel, iterates and delivers.
That loop needs a shell and a set of tools, so it runs in the per-thread
container, `cad_build` and the in-browser renderer were removed, and this page
became a view of what the agent renders there. The decision behind it: model
code runs **never in the Gateway, and only in the per-thread container**.

**What.**

- **The page.** `examples/deerflow-extension-cad-design`, a full-stack plugin
  (namespace `cad-design`, MIT): `/workspace/extensions/cad-design/designs`
  (sidebar **Designs**, right under New chat through `navigation.placement:
  "start"`, §59; `layout: "full"`), the Designs list and a Trash, one
  hidden conversation per design (`metadata.deerflow_listed: false`), the chat
  pane following the run live (`joinRunStream`), and on the right the selected
  version (the newest by default) with Preview (each body's STL from
  `report.json`, one colour and a show and hide switch per body), Views (the
  PNGs), Checks (bounded summaries of `report.json`, `check.json` and
  `print/print.json`), Code (`model.scad`, read-only) and Files (download
  links). It lists the versions again on each tool result while a run streams
  and when the run settles, and shows the setup commands when the host is not in
  container mode.
- **Designs under New chat (2026-11-29).** The owner asked for the entry right
  under New chat, like Democracy: Designs starts a piece of work, as those two
  do, and the Extensions group scrolls away with the content below the fixed
  header. `ui/index.js` declares
  `navigation: { label: "Designs", labelZh: "设计", icon: "box", placement:
  "start" }`; the host lists it through the generic placement of §59, so core
  holds no check for this plugin. A host without the key lists it under
  Extensions, at the same URL.
- **The list shows each design's newest render (2026-11-29).** The owner asked
  for a picture on each design's card. `list_designs` returns each design's
  `thread_id` (no store change), and the page finds the picture through
  `context.threadFiles` alone: it lists `/mnt/user-data/outputs/design`, tries
  the newest `THUMB_TRIES` (3) `v<N>` folders, newest first, and in each one's
  `views/` takes `shaded.png`, else the first posed `shaded*.png` by name, never
  a section; a file over `MAX_THUMB_BYTES` (8 MiB) is skipped for the next
  candidate. The card shows it with `threadFiles.url` plus `?t=<modified_at>`
  (`freshUrl` in `ui/files.js`, which the Views tab now uses too), and its line
  names that version (`v<N> · <time>`), or it says "No render yet". CSS crops
  the image to its top-left quarter, the iso view of cadkit's 2×2 shaded figure;
  `ui/style.js` notes the coupling, and a changed figure layout shows the wrong
  quarter, visibly. An IntersectionObserver rooted at the list (200px margin)
  starts a lookup only for a card near view, at most three at once
  (`THUMB_CONCURRENCY`), so a long list pays only for the cards the user can
  see. Finished results are cached in memory per design and `updated_at`;
  closing a design drops its entry, because a run still going when the user
  leaves does not bump `updated_at` again. A new list load, opening a design
  and `dispose` abort the lookups in flight, and a superseded `list_designs`
  answer is no longer drawn. A failed lookup leaves a blank box and no notice:
  the picture is a preview, and a notice per card would bury the list.
  Rejected: a thumbnail the backend renders or stores (the Gateway serves no
  design file of its own) and a `localStorage` cache.
- **`context.threadUsage`, a generic host hook.** `mount(element, { threadId? })`
  renders the chat header's token and cost indicator for a thread
  (`TokenUsageIndicator`, or `ContextUsageBadge` when token accounting is off),
  in a shadow root through a portal like `composerControls`
  (`plugin-thread-usage.tsx`, `usePluginThreadUsage`), reading the owner-checked
  usage route. It returns `setThread(threadId | null)`, `refresh()`, which
  invalidates that thread's token-usage query only, and `dispose()`. The page
  wrapper in `core/extensions/surfaces.ts` checks the element and the thread id
  (a string of 1 to 128 characters, or null) and ignores calls after dispose or
  after the page ends. The Designs page mounts it in its top bar for the
  design's conversation and refreshes it after each run step and when a run
  ends. It shipped on main without a test (`cb80d0040`);
  `plugin-thread-usage.dom.test.tsx` now pins the hook with a real QueryClient
  and the real token-usage query over a fake fetcher, and the wrapper with a
  fake host. Silent when broken: a `Surface` that stops calling
  `usePluginThreadUsage` leaves the page without the indicator and with no
  error.
- **The store keeps designs and each design's last choice.** Sixteen backend
  actions (`actions.py`): `list_designs` (id, title, `thread_id` and times per
  design), `create_design` (an optional `choice`), `get_design` (with the fixed
  `folder`, the host's `container` flag, the design's `choice` and whether its
  log is `detailed`), `rename_design`, `delete_design`, `restore_design`,
  `purge_design` (which deletes the thread through `delete_thread`, then the
  design's log, then the design), `prompt` (with an optional `viewing` version:
  when it is not the newest, the user's message gets a short suffix naming it),
  `messages`, `run_status`, `cancel`, and for the detailed log `set_detailed`,
  `library`, `trace_runs`, `export_run` and `clear_trace`. No plugin tool and no
  contributed route remain. `designs.sqlite` gained one additive table,
  `design_choices` (purge cascades to it); the first release's objects are
  byte-identical.
- **Each design keeps its model (2026-11-30).** The owner found that opening
  design A after picking a model in design B showed, and ran on, B's model: the
  page mounted `composerControls` once, under the default key, so every design
  shared one selection. `openDesign` now mounts the controls under the design's
  own `storageKey` (`ui/choice.js::designKey`: `d.<id>`, or `h.` plus a 64-bit
  FNV-1a hash for an id over 62 characters) and `closeDesign` disposes them.
  The server records each design's choice too: after `runs.start` admits a
  `prompt` that carried a context, the model, mode, effort and subagent model
  (`CHOICE_KEYS`, taken from the checked context) go into `design_choices`, a
  table of their own so that `designs.updated_at`, which orders the list and
  keys the thumbnail cache, does not move. `get_design` returns it as `choice`,
  and the page hands it to the host as `composerControls`' new `initial`
  option: a selection stored in this browser wins, then `initial`, then the
  account default. The host holds `initial` in the tab's memory and stores it
  only with the user's first pick; automatic repairs of a held selection (a
  removed model, an effort the model lacks, Ultracode without workflows) stay
  in memory as well (`repairSelection`), because `resolveThreadContext` would
  store the server's choice, which would then beat every newer record in that
  browser. A later mount of the same key replaces the hold instead of merging
  it, so no subagent model of an earlier design lingers. `create_design` takes
  a checked `choice` (the page sends the last one it showed or sent) or copies
  the owner's most recent row. Designs from before the change show the account
  default until their next prompt. Rejected: switching one mounted control in
  place (a new host handle for the same result) and keeping the choice only in
  `localStorage` (another browser would reopen every design on the default).
- **The whole conversation stays (2026-11-30).** The owner found older messages
  missing. Two causes: `messages` read the checkpoint, whose `values.messages`
  compaction replaces with a summary tail, and kept only the newest 200; and
  the page cleared or overwrote its history on several paths (a failed load, a
  reopen, a run's end). `messages` now pages the thread's durable message feed
  through `AgentRuns.list_messages` (extension API 0.2.16, below), the rows the
  chat's `/messages/page` reads, which compaction never rewrites:
  `{design_id, before_seq?, limit?}` (100 by default, at most 200) returns
  `{messages, has_more, next_before_seq, source}`. Hidden rows (`hide_from_ui`,
  subagent and middleware callers) are filtered out, and the cursor is always
  the host page's `next_before_seq`: `seq` is thread-global with gaps, so a
  filtered page can be short, or empty while `has_more`. Text is cut at 20,000
  characters (4,000 for tool output) with `truncated`. The page
  (`ui/history.js`) only merges: feed rows are a union by `seq`, a checkpoint
  answer never replaces feed rows, a failed load keeps every row and offers
  Retry, a newest load walks back (at most 10 pages) until it meets the rows
  shown, the live turn is deduped against the history by message id (provider
  call ids repeat across runs, so a call id alone counts only within one run),
  and the finished turn stays until the history holds it. A host without the
  method, or an empty feed (`run_events.backend: memory` after a restart),
  falls back to the checkpoint, marked `source: "checkpoint"`, and so does a
  feed read the host refuses with 404, 501 or 503: with `database.backend:
  memory` there is no feedback store, and `/messages/page` answers 503 for any
  page holding a run's last answer (`test_actions.py`,
  `test_messages_use_the_checkpoint_when_the_host_cannot_serve_the_feed`).
  Among feed rows, a live run's prompt has arrived only when a user row carries
  its run id; the count of user rows since the run began applies to
  checkpoint rows only, so an older page loaded during a run keeps the prompt.
  An ended run's turn leaves once the history holds its prompt and its last
  streamed message (`history.js::endedTurnStays`): a model call that failed
  mid-stream and was retried streamed under an id the feed never writes.
- **The detailed log (2026-11-30).** The owner wants to fine-tune a small local
  model on the CAD runs of a large one (knowledge distillation), because his
  hardware is limited. Nothing in the host keeps what a model call received
  (assembly evidence holds digests only), so a second lead middleware,
  `DesignTrace` (`trace_middleware.py`), records it:
  - **Placement.** `Placement.MODEL_PHYSICAL`, lead only, observational: inner
    of every request transform (tool-result envelopes, elision, system
    coalescing, the context guard's short tool schemas), so it sees what the
    provider receives, and a retry or fallback re-enters it as another attempt.
    It hands on the request it got, and the host's wrapper would drop anything
    else. `DesignMode` stays at `MODEL_LOGICAL`; the lead stack reads
    `DesignMode`, `LLMErrorHandling`, `ContextWindowGuard`, `DesignTrace`,
    outer to inner.
  - **The switch is the server's.** `set_detailed {design_id, on}` stores it in
    the log's own file; `prompt` reads it and sets
    `plugin_options["cad-design"].detail` after the merge, so a page cannot
    switch a run's logging. The recorder checks that run option first and
    touches no store without it, then requires the thread binding
    (`design_for_thread`) and the switch still on at every call: a forged flag
    on the owner's own design thread records nothing, and switching off stops
    at the next call.
  - **The trace store.** `traces.sqlite`, at
    `Path(storage_path).with_name("traces.sqlite")`, created on the first
    switch, in WAL mode with a busy timeout; every write goes through
    `asyncio.to_thread` and fails open. Its tables are keyed by design
    (`trace_designs`, `trace_runs`, `trace_blobs`, `trace_calls`), so purging a
    design is one DELETE per table. The system text, the tool list (in request
    order, which is part of the prompt) and each message are stored once per
    design under their sha256; a call keeps the ordered digests, the answer,
    usage, provider model, latency and attempt (a call whose request digest
    equals the previous call's is that call's next attempt). Each image part
    is a body of its own (kind `image`), and its message keeps
    `{"type": "image_ref", "sha"}` in its place; the host's view-image message
    (`ViewImageMiddleware`) is built for every request with a random
    `view-image-context:` id, which is left out of its digest. Without both, a
    view step stored all its images again, and a retry after one (ViewImage
    sits inner of `LLMErrorHandling`) was logged as a new call
    (`test_traces.py::test_an_image_is_stored_once_and_a_retry_after_a_view_is_the_next_attempt`).
    `export_run` reads image bodies only with `images: true`, which the page
    never sends. Caps: 128 MiB per
    design, 2 GiB per owner; past one, calls are counted, bodies are not
    stored, and the run reads as truncated. The model's identity is its class
    and model id, never its URL, headers or keys.
  - **The note, and the budget rule.** A logged run's brief gains
    `notes.DETAIL_NOTE` (239 characters, about 60 tokens) asking the model to
    say before each tool call what it will do and after each cadkit command
    what passed and what it changes next. It rides only when the run can
    render (container and `bash`) and no `community.workflows` option rides,
    because beside the Ultracode brief nothing fits under
    `FIXED_REQUEST_ALLOWANCE_TOKENS`. Measured in container mode with `bash`,
    the brief and the note: 7,830 tokens in Flash and Reasoning, 8,165 in Pro,
    10,555 in Ultra. Rejected: a user-message suffix (it fades after
    compaction) and a larger allowance.
  - **Not recorded:** subagent calls (the recorder is lead only) and Script
    workflow steps, which run in their own threads. Flash gives no reasoning,
    so the page shows a hint when the log is on and the run context has
    `mode === "flash"` or `thinking_enabled === false`.
- **The Library and its export (2026-11-30).** The owner asked to see the
  designs' thumbnails, tick designs or select all, and export their logs as
  Markdown or other formats for distillation. **Library**, a view toggle beside
  Trash in the list bar, loads `library` (the owner's live designs with their
  switch, runs, calls, bytes, times and provider models; it never creates
  `traces.sqlite`) through the existing token-guarded list load and thumbnail
  lookup. Export calls `trace_runs` per ticked design and `export_run` per run,
  three at a time, with Cancel. `export_run` builds the record
  `cad-design.trace/1` in Python (`export.py`): the run (requested model, mode
  and effort; `effective_model` from `configuration_evidence`, null on a 404 or
  409; provider models; tokens; model seconds and approximate tool seconds),
  the tool list, every call with retries and failures, and **segments**: a
  stretch of calls whose requests only grew, with a new one at compaction or
  any other rewrite (a view step too: the image message rides one request),
  each the last call's request plus its answer in OpenAI chat form, reasoning
  recovered by message id, and context turns before `trainable_from` at
  `weight: 0`. From `trainable_from` on, an assistant turn is the recorded
  answer (`export.as_answered`: its text and reasoning, the copy's calls with
  the answer's arguments by call id), because the recorder sits inner of
  `ReadBeforeWrite`, which elides a blocked write's payload in every later
  request: exporting the copy trained the student on the placeholder. A
  turn with `invalid_tool_calls` keeps them as calls with raw `arguments`
  (the host answers each with an error result for its id) and gets
  `weight: 0`. By default it redacts key and token shapes
  and PEM private keys, strips `<memory>` blocks and the note, and replaces
  images with `[image]`. The page (`ui/library.js`) converts each record as it
  arrives to Markdown, OpenAI chat JSONL (a line per run, or per segment) or
  ShareGPT JSONL for LLaMA-Factory, and hands one Blob to the browser through an
  `<a download>`. LLaMA-Factory trains every model turn and reads no weight,
  so a ShareGPT line starts at the prompt before `trainable_from` and carries
  what came before as text in `system`, and turns between that prompt and
  `trainable_from` as text in the human turn; a line per segment of the whole
  conversation made the first run's answers targets once per later run. **Clear logs** in the same bar calls `clear_trace` for the
  ticked designs after a `window.confirm`, keeps their switches and reloads the
  Library. Rejected: a contributed zip route (its own principal, CSRF and
  authorization handling, and it would serve design files the backend must not
  serve), the log in the thread's outputs (the model could read and edit its
  own log, and the page treats outputs as untrusted), and the run-event store
  as the log (it keeps no system prompt, tool list or request as sent).
- **Versions are folders.** A design's thread always works in
  `/mnt/user-data/outputs/design`: the model edits
  `/mnt/user-data/workspace/design/model.scad` in place, and every
  `cadkit.py render --design /mnt/user-data/outputs/design --print-layout`
  writes the next `v<N>/` (the `.scad`, one STL per body, `assembly.glb`,
  `report.json` and `print/`; `check`, `views` and `export` then add
  `check.json`, `views/`, the STEP files and `bodies.3mf`).
- **The brief.** A lead middleware at `MODEL_LOGICAL` (`DesignMode`) appends a
  short brief (808 characters) to the system message of a design run: the page
  shows the newest version folder; follow the `cad-modeling` skill with the
  fixed paths; read the newest `report.json` before changing anything; end each
  turn with what changed, which checks pass and what is left. When the host runs no per-thread containers (`sandbox_container` false, which includes host bash and the external AIO container) or the request has no `bash` tool, it adds one line telling the model to run no CAD code, give the user the setup commands and stop. Everything else gets nothing.
- **`context.threadFiles`, a generic host hook.** `list(threadId, path, {signal})`,
  `read(threadId, path, {signal, maxBytes})` and `url(threadId, path, {download})`
  on `SurfaceContext`, for any plugin page. They accept only plain paths at or
  under `/mnt/user-data/outputs/` (no `.`, `..`, empty segment, backslash or
  control character), and go through the host's owner-checked routes
  `GET /api/threads/{tid}/files?path=...` (`routers/thread_files.py`) and
  `GET /api/threads/{tid}/artifacts/<path>` (`routers/artifacts.py`), which work
  while a run is active. A read is capped at 25 MiB even without a
  Content-Length.
- **`context.composerControls`, a generic host hook.** `mount(element, {storageKey, initial, onChange})`
  renders `composer-run-controls.tsx`, the components `InputBox` renders (mode
  menu, reasoning-effort menu, main and subagent model pickers), through a portal
  from the page's React tree into a shadow root inside the plugin's element that
  holds copies of the document's stylesheets, and returns `runContext()` and
  `dispose()`. `runContext()` is `core/extensions/composer-controls.ts::pluginRunContext`,
  built on `deriveModeContext` like the chat's `buildRunContext`. The selection is
  a per-thread settings scope `plugin:<account>:<namespace>/<page>/<key>`, never an
  account preference; the Designs page uses one key per design. `initial`
  (2026-11-30) is a selection the page shows while this browser stores none for
  the key, held in memory until the user's first pick (above). Democracy is not offered (the composer's menu has no roster
  either); a remembered Democracy is sent as Ultra. The Designs page sends it with
  every prompt as `context`; `actions.py::design_run_context` keeps an allowlist
  with type, enum and bound checks, drops the rest and sets
  `plugin_options["cad-design"]` after merging; the Gateway still applies its own
  model access, reasoning contract and subagent clamps to the run. The owner asked
  for the page's model choice to be the chat's own; a flat `<select>` broke §8.
  Silent when broken: a plugin `<select>` of `context.models` is the flat list
  again on that page, and an action that forwards the client's `plugin_options`
  unmerged can point a run at another design. Pinned by
  `composer-controls.test.ts`, `surfaces.dom.test.ts`,
  `plugin-composer-controls.dom.test.tsx`, `model-picker-sites.test.ts`,
  `model-selector-overflow.test.ts`, the package's `tests/test_actions.py`,
  `test_cad_design_end_to_end.py::test_the_page_run_context_reaches_the_run_and_a_forged_design_flag_is_replaced`
  and `cad-design.spec.ts`.
- **`HostPolicySnapshot.sandbox_container`** (extension API 0.2.14 → 0.2.15,
  additive): `project_host_policy()` sets it when `sandbox.use` is the AIO
  provider in local container mode (no `base_url`, no `provisioner_url`), the
  only mode that mounts the thread's host directories. `get_design` and
  `list_designs` return it as `container`.
- **`AgentRuns.list_messages`** (extension API 0.2.15 → 0.2.16, additive,
  2026-11-30): `list_messages(*, thread_id, before_seq=None, limit=50)` pages a
  thread's durable message feed backwards with the rows and visibility rules of
  `GET /api/threads/{id}/messages/page` (no middleware rows, no subagent
  answers, no superseded runs; `hide_from_ui` and subagent tool rows are left
  for the caller to filter), under `runs:read` and the owner check. The host
  method checks `limit` (an int from 1 to 200) and `before_seq` (a positive int
  below 2^63, or None; bools refused) itself, because the route function
  called directly skips FastAPI's Query bounds and a value past BIGINT would
  come back as a 500. The harness pins `deerflow-extension-api==0.2.16`, and
  the package declares `@extension(api="0.2.16")` and `>=0.2.16,<0.3`.
- **The CAD image.** `docker/sandbox-cad/Dockerfile` with `requirements.txt`:
  `FROM` the pinned `ghcr.io/agent-infra/sandbox:1.11.0` (Ubuntu 22.04, Python
  3.10), apt `openscad` (2021.01), `prusa-slicer` (2.4), `fonts-dejavu-core` and
  `fonts-liberation2`, and pip `trimesh`, `manifold3d`, `shapely`, `rtree` and
  `cadquery==2.7.0` with `cadquery-ocp==7.8.1.1.post1` into the image's own
  `python3`, every package the image already ships held at its version by a
  constraints file. Its local tag is `deerflow-sandbox-cad:local`.
  `docker/sandbox-cad/smoke.sh` runs the whole cadkit loop in the image
  as uid 1000 without capabilities, under the default memory cap and with no
  network; `.github/workflows/sandbox-cad-image.yml` builds the image and runs
  the smoke when `docker/sandbox-cad/**`, `skills/public/cad-modeling/**`, the
  toggle or `scripts/sandbox_cad_image.sh` change. The operator's half is in
  `backend/docs/CONFIGURATION.md` (*The shipped example: the CAD image*).
- **The CAD image sets itself up (2026-11-28).** The owner asked that it run
  automatically after an update or a fresh install, without
  `make sandbox-cad-image` and `IMAGE=cad` by hand:
  - **It is per-thread container mode's default image** wherever Docker runs
    the sandboxes: `scripts/sandbox_toggle.py enable --mode container` (so
    `make config`'s offer and `make sandbox-enable MODE=container`) and the
    setup wizard (`scripts/wizard/writer.py`) write it; `IMAGE=stock` writes
    the stock pin, `IMAGE=cad` stays accepted. It is a superset of the stock
    image, so nothing that ran there stops working. The toggle edits the
    config file the Gateway loads, through `config_upgrade.resolve_config_path`
    (the root `config.yaml` before `backend/config.yaml`), and refuses a
    missing `DEER_FLOW_CONFIG_PATH` file or an invalid `DEER_FLOW_PROJECT_ROOT`
    instead of editing a fallback file.
  - **Apple Container is the exception.** The provider runs the sandboxes on
    it on macOS with the `container` CLI and `sandbox.network.mode` open (an
    absent mode is open): `LocalContainerBackend._detect_runtime`, which the
    preflight, `setup-sandbox.sh`, `sandbox_cad_image.sh`, the toggle, the
    wizard and migration 80 copy, each reading the network mode of the config
    it acts on. Apple Container cannot see a locally built Docker tag, so
    there the default stays the stock pin, migration 80 skips, and `ensure`
    does nothing, except with `--docker`: `deploy.sh` and `docker.sh` pass it,
    because the Gateway of `make up` and `make docker-start` runs in a Linux
    container whose provider always uses Docker, so an explicit `IMAGE=cad`
    works under those two (the toggle's warning says it applies to `make dev`
    and `make start`). The restricted modes (allowlist, isolated) need
    Docker's networks, so the provider keeps Docker for them on a Mac too, and
    the CAD image is the default and is built there as on any other host.
    When the CAD tag is configured but Apple Container runs the sandboxes (a
    restricted section got the tag, then went open), the preflight warns
    through `ensure` and names `IMAGE=stock`. A `network:` the shell cannot
    read (an alias, a merge key, a mapping over several lines) is warned
    about too; it counts as restricted only where Docker is usable, the one
    guess that cannot fail a launch whatever the mode is.
  - **One script owns the image**, `scripts/sandbox_cad_image.sh`:
    `source-hash` (the sha256 of `base <pin>`, `Dockerfile <sha256>` and
    `requirements.txt <sha256>`), `build` (foreground, `make sandbox-cad-image`,
    labelled `org.deerflow.sandbox-cad.source=<hash>`, so a manual build counts
    as current), `configured CONFIG` and `ensure [--config CONFIG] [--docker]`. Every
    launch path calls `ensure` before the Gateway starts when the configured
    image is the CAD tag: the preflight (`make dev`, `make start`),
    `deploy.sh` (`make up`, `make up-start`), `docker.sh init` and `start`
    (`make docker-init`, `make docker-start`) and `setup-sandbox.sh`
    (`make setup-sandbox`). The preflight and `setup-sandbox.sh` check the
    config file the Gateway loads (`resolve_gateway_config` in
    `sandbox-preflight.sh`, the one shell copy of
    `AppConfig.resolve_config_path`): with both copies present that is the
    root `config.yaml`, the one migration 80 moved, not `backend/config.yaml`.
    They read the layouts the Gateway's YAML loader accepts: CRLF line
    endings, a BOM, a comment on the `sandbox:` line, quoted scalars and a
    one-line `network: {mode: ...}`. A current label: nothing. No image under
    the tag: the stock image (pulled if missing) is tagged as the CAD image, so
    sandboxes start at once without the CAD tools (cadkit's prerequisite
    check tells the model), and a background build starts. A stale image (an
    update changed the Dockerfile, the requirements or the pin) stays in use
    while it rebuilds. The build runs detached in its own process group
    (`nohup`, `set -m`), logs to `logs/sandbox-cad-build.log`, holds the lock
    `logs/.sandbox-cad-build.lock` (a dead holder's lock is taken over; a
    `logs/` that cannot hold a lock, root-owned after a `sudo make dev`, is
    reported as such and `make sandbox-cad-image` then builds without it; so is
    a log this user cannot append to, which would otherwise fail the build's
    own redirect and leave a lock waiting for a build that never ran), and
    moves the tag only when it succeeds. Killing the pid a build reports (its
    log line, or the refusal of a second `build`) stops its `docker build`,
    the buildx plugin included, before the lock goes, so the next launch
    cannot start a second build beside it; a failed attempt writes
    `logs/.sandbox-cad-build.failed` and the same sources are retried
    automatically once per 24 hours (`make sandbox-cad-image` retries now).
    `git pull` and a relaunch is the whole update.
  - **Running sandboxes are never removed.** Where the Gateway is known to be
    down the launchers already removed them (`serve.sh`'s stop,
    `make docker-stop`), a clean Gateway shutdown destroys its own, and
    anywhere else a live Gateway may be using them; the provider re-adopts a
    labelled container whatever its image. `ensure` counts the ones on an
    older image and says they keep it until they idle out or the Gateway
    restarts.
  - **The launch never fails for the CAD layer.** `ensure` exits 1 only when
    no image carries the tag and none could be provided (no Docker, an
    unreachable daemon, a failed pull of the stock image): the preflight then
    fails the way a failed stock pull already did, and the Docker launchers
    warn and go on.
  - **Opt out** with `make sandbox-enable MODE=container IMAGE=stock`.
- **The skill.** `skills/public/cad-modeling` (`SKILL.md`, `references/openscad.md`,
  `checks.md`, `fdm.md`, `strength.md`) and `scripts/cadkit.py` (`render`,
  `check`, `views`, `print`, `export [--step] [--3mf] [--zip]`, `guide`, `study`,
  `testpiece`, `compare`; exit 0 pass, 1 a check failed, 2 could not run; a
  summary on stdout, `ERROR` on stderr). `export` reads every file it delivers
  back (each STEP re-imported with OCP: one solid per piece of the body, closed
  shells, volume within 0.5% and box within 0.05 mm of its mesh; `bodies.3mf` per
  body; each STL against `report.json`) and fails, without a zip, on a mismatch;
  `--zip` packs `<design>-v<N>.zip` with `manifest.json` (sizes and sha256), only
  regular files inside the version folder. `study` renders into
  `<design>/studies/<name>/<value>/`, outside the versions the page lists;
  `testpiece` writes `v<N>/test/`. An editable `<body>-cq.step` joins the zip only
  after a passing `compare` against `<body>.stl` on its current bytes. The four
  later commands came from the activity log of another CAD agent the owner
  tested (export read-back, an assembly guide, studies "across radii", a front
  test piece, a CadQuery rebuild of a STEP); the log had step titles only, so
  each is this fork's own reading of what the step did. It works in any
  container-mode chat; the page only fixes the paths.
- **Config migration 79** removes the retired `cad` record (matched by module or
  package, not by name) and the unused `max_source_bytes` from the `cad-design`
  record. Like every structural migration it rewrites `config.yaml` without its
  comments and keeps `config.yaml.bak`. Migration 73 no longer delivers `cad`.
- **Config migration 80** moves an existing install to the CAD image: when the
  sandbox section uses the AIO provider in local container mode (no
  `base_url`, no `provisioner_url`) and its own `image:` is exactly
  `ghcr.io/agent-infra/sandbox:1.11.0`, that one line's value becomes
  `deerflow-sandbox-cad:local` (quotes and an inline comment kept). It is a
  `text_transform`, a new migration kind in `scripts/config_upgrade.py`: a
  callable on the raw text, decided from the parsed config. A config at version
  79 with every field the example ships keeps its comments: only the image and
  `config_version` lines change. An upgrade that also adds a field or runs a
  structural migration (migration 79, for an older install) rewrites the file
  without comments as before, with `config.yaml.bak`. For that to hold for the
  section `make sandbox-enable` writes, `example_to_merge` merges the example's
  live sandbox block (`allow_host_bash`, `prewarm`, the output caps; all
  defaulted) only into a config with no `sandbox:` section. Every existing
  section was written whole: by `make sandbox-enable`, by `make sandbox-disable`
  (the local provider with `use` and `allow_host_bash` only), by `make setup` or
  by hand. Before, the block's keys forced that rewrite on every bump and a
  "missing 6 field(s)" notice on every launch of a current config. The first
  fix compared providers, so the section `make sandbox-disable` writes, which
  names the example's own provider, still got them. A sandbox key whose
  example value differs from its SandboxConfig default therefore needs a
  migration to reach existing installs, as a changed value always did.
  A custom image, external or provisioner mode, the local sandbox and an Apple
  Container host in the open network mode are left alone; a local-sandbox
  install is not moved to container mode, a security and Docker decision the
  Designs page leaves to the user. `config_version` is 80 in the example and
  both chart copies.

The package README holds the user's half, `docs/guide/cad-design.md` the guide,
and the package `AGENTS.md` the agent's half.

**Bundled and on by default,** like `cad-preview` (§56): a snapshot in
`backend/extensions/sources/deerflow-extension-cad-design`, an extensions-group
entry and a `[tool.uv.sources]` path in `backend/pyproject.toml` with no platform
marker (the Python half needs only the extension API and LangChain, both already in the Gateway; the rest is built browser assets), an enabled `plugins:` record in `config.example.yaml`,
and migration 78, which delivered `cad-design` alone. `make extension-disable
NAME=cad-design` turns it off and keeps the record. Rejected: off by default. The
page costs nothing on a chat request (below), and without the container it says
what to run instead of failing.

**The decisions, and what was rejected.**

- **Model code runs only in the per-thread container; the Gateway executes
  nothing.** The backend stores titles and starts runs; it renders, parses and
  serves no design file of its own. Rejected: OpenSCAD in the Gateway, as a
  render or as a check of the model's file. There is no Gateway execution route,
  and a server-side render is the shortcut that roadmap.md's *Deliberately not*
  declines under another name.
- **The in-browser OpenSCAD renderer was dropped.** It rendered the draft for the
  user, but the model could not check what it could not render: it saw only a
  summary on its next turn, and could not move bodies through poses, cut
  sections, slice, or export STEP. It also cost an 8 MB GPL engine, a hash check
  that had to work without `crypto.subtle` over a tailnet's plain http, and a
  Worker time limit. The package is MIT again.
- **`cad_build` was not kept as a fallback.** Two CAD paths would give the model
  two procedures to choose between, and the tool cost about 150 tokens on every
  request of every install (§51).
- **Versions are the folders, not store rows.** The files are the record the
  model reads back (`report.json` first), so a second copy in SQLite could only
  drift from them. Files from the first release also hold a `versions` table and
  a `head_version_id` column; they keep opening and are never altered, and their
  drafts are no longer shown.
- **One fixed folder per design's thread.** Each design has its own thread, so a
  fixed path keeps the brief static (and cacheable) and the page's lookup
  trivial.
- **The page reads files through a generic host hook, not a route of its own.**
  The first release served finalized files through a contributed route; the host
  already has owner-checked file routes, and any plugin that shows a thread's
  outputs needs the same access. Outputs only, because a page has no business
  with uploads or the workspace.
- **Container mode is a host fact in the extension contract.** The page cannot
  probe the sandbox itself, and an additive `HostPolicySnapshot` field reaches
  the backend without a new service. A host older than 0.2.15 reads as no
  container.
- **The image installs into the base `python3` with a constraints file**, so the
  agent's `python3` has the libraries and the CAD wheels cannot move numpy or
  matplotlib under the image's Jupyter. CadQuery is 2.7.0 because 2.8.0 needs
  Python 3.11. The image is built locally and never published: nothing would
  keep a registry copy current with the pin.
- **The brief rides the system message, not a skill**, because it must reach
  every design run and no other; the skill stays the procedure, shared with
  ordinary container chats. The workflows extension's `ultracode.py` pattern
  appends it after the prompt, so a custom `SYSTEM_PROMPT.md` still receives it.
- **The design flag is trusted only through the thread.** `plugin_options` is
  client input, so a design run is one whose `design_id` names a live design
  whose conversation is the run's own thread (`Store.design_for_thread`).
- **Generic host hooks from the first release, each usable by any plugin**
  (extension API 0.2.13 → 0.2.14):
  - `AgentRuns.start(..., stream_mode=[...])`, a subset of `values`,
    `messages-tuple`, `updates`, `custom` (anything else is a 422 before
    admission): any plugin page that starts a run needs the tokens and
    tool-call chunks to show it live; debug and checkpoint modes stay host-only.
  - `AgentRuns.delete_thread`: the host's ordinary thread DELETE (owner check,
    409 while a run is in flight, the same cleanup). Any plugin that creates a
    thread for an entity of its own needs it when that entity is deleted for
    good, because the user has no chat-list entry to delete it from.
  - `SurfaceContext.joinRunStream(threadId, runId, {signal})`: the
    authenticated `GET /api/threads/{tid}/runs/{rid}/join`, ids validated, SSE
    parsed, stopped by the page signal; the Gateway keeps its ownership check.
    Rejected: hosting the chat's own conversation view inside a plugin page, a
    far larger contract for one consumer.
  - `PluginSurface.layout: "full"`: a page that owns its panes and scrolling
    (any editor or canvas) cannot live in the centred column.
  - `SurfaceContext.models`: the user's model list, names only, so any page
    that starts a run offers the same choice as the composer; the Gateway still
    enforces model access.
  - The `box` icon on the navigation allowlist.
  - `metadata.deerflow_listed === false` hides a thread from the chat lists
    (`filterThreadSearchResults`), like Side Chat threads: any plugin that
    presents its threads itself sets it. The thread stays reachable by URL and
    keeps its search corpus.
  - A `MODEL_LOGICAL` model wrapper may adjust the request it hands on
    (`IsolatedMiddleware(adjusts_model_requests=True)`, set by
    `injection.isolate` from the placement; `admit_model_request_adjustment`):
    remove bound tools and append to the system message, nothing else. Another
    model, messages or tool choice, an added tool or a rewritten system message
    is refused with one warning per agent build, and the original request goes
    on; every other placement and every tool call stays observational, now with
    that warning instead of silence. The position is outer of retries and of the
    context guard, so the guard measures what is sent. Rejected: an opt-out from
    the wrapper (a broken plugin would break runs), a new placement or API field
    (the placement already says where), and carrying the brief as a hidden input
    message.
- **Viewer reuse by relative import.** `ui/` imports cad-preview's STL parser,
  mesh preparation and limits from `../../deerflow-extension-cad-preview/ui/`
  and builds its model Worker, so both packages stay side by side in the
  snapshot; three.js is pinned at cad-preview's 0.187.0.

**The first release's brief never reached the model.** The host's isolation
wrapper handed the original request downstream, by the first extension
contract's design, so the middleware's brief and tool filter were dropped on
every call, and its tests called it bare, past the wrapper. The fix is the
`MODEL_LOGICAL` adjustment above; `backend/tests/test_cad_design_end_to_end.py`
drives the page's `prompt` action through the real Gateway, loader, run worker
and lead agent with only the chat model faked, and `test_context_fit_critical.py`
measures through the wrapper. The same fix made the Ultracode brief reach the
model (§44).

**What must not be simplified away.**

- **The brief costs 0 tokens outside design runs, measured through the host's
  wrapper.** `DesignMode` returns before touching the store when the run carries
  no design flag, and a forged flag whose design is not the thread's own gets
  nothing. It works only because the host forwards a `MODEL_LOGICAL`
  adjustment; a test of the bare middleware proves nothing.
  `test_context_fit_critical.py` measures both directions in every mode, and the
  design run's longest form (brief plus the no-container line) within
  `FIXED_REQUEST_ALLOWANCE_TOKENS`. The middleware is registered even when the
  record starts disabled, because an administrator can switch the plugin on at
  runtime.
- **`threadFiles` checks the path before any request.** The routes confine paths
  again, but the hook is what keeps a page from asking for uploads, the
  workspace or another route at all.
- **Every file in a version folder is model-written, untrusted input.** JSON is
  parsed with bounds and shown with `textContent`, never `innerHTML`; meshes are
  parsed only by cad-preview's capped parser in a Worker; model text in the
  conversation pane is `textContent` too.
- **One WebGL context per design view, released on dispose, meshes updated in
  place** (§56's reason).
- **The image's `FROM` equals the pinned tag** (`backend/tests/test_sandbox_cad_image.py`):
  the toggle pins `ghcr.io/agent-infra/sandbox:1.11.0` because the mirror's
  `:latest` lacks the `/v1/bash/*` routes, and an image built from another base
  can fail in ways only a live sandbox shows.
- **The snapshot equals the example.** After any change under `ui/`, rebuild
  (`node build.mjs`), commit `static/dist/` and `ui_manifest.json`, and copy the
  package over the snapshot without `node_modules`, `.venv` or `__pycache__`.
- **The old store schema is never altered**, and `resolve_config` keeps accepting
  `max_source_bytes`: an install that has not run migration 79 must still load.
  New records go into tables of their own (`design_choices`) or the log's own
  file.
- **One composer mount per open design, under the design's key.** A page-wide
  mount, or a shared key, brings back the original bug with no error: every
  design shows one selection and a design runs on another's model.
- **The host's hold replaces, and a held selection is repaired in memory.**
  `surfaces.ts` forwards each option by name, so an `initial` it stops
  forwarding is dropped silently and the page shows the account default.
  `holdThreadContext` replaces the earlier hold (`seedThreadContext` would merge
  it, and an earlier design's subagent model would linger). Repairing a held
  selection through `resolveThreadContext` stores the server's choice on the
  first mount of any model without an effort setting, and from then on it beats
  every newer record in that browser.
- **The conversation comes from the feed, the cursor from the host, and the
  page only merges.** A `messages` that reads the checkpoint loses what
  compaction removed; a cursor computed from the filtered rows skips or repeats
  rows across `seq` gaps; a page that replaces or clears its rows on a failed or
  short answer loses messages it showed.
- **The recorder only observes, and the log switch comes from the store.** A
  `MODEL_PHYSICAL` recorder that hands on a changed request is overruled by the
  host's wrapper, so the log would no longer equal what was sent; a `detail`
  flag taken from the page, or checked without the thread binding, would log
  runs the owner never switched on, and an unflagged run must open no store.
- **No note beside the Ultracode brief.** The note costs about 60 tokens a call;
  in the Ultracode modes there is no room for it (below).

**Known gaps.** No live model run happened here (no LLM keys, no GPU): the brief
and the page were exercised with faked runs, and the skill's loop only by its
offline tests and the image smoke. The image was built and the smoke passed
locally, as uid 1000 under the sandbox's hardening flags, but it has never run
under the Gateway's own `docker run` on the owner's host, with the image's
services started. OpenSCAD 2021.01 has no Manifold backend, so renders are
CGAL-slow on curved booleans. The STEP is faceted: written from the mesh, each
triangle a face, and refused above 60,000 triangles per body. The container's
2 GiB default memory can be short for a big STEP export
(`DEER_FLOW_SANDBOX_MEMORY=4g`). `text()` has only the DejaVu and Liberation
fonts. The first launch after an install or an update that changes the image
sources starts the build in the background, so the first design conversation
may run on the stock stand-in (no OpenSCAD) and keeps that container until it
idles out or the Gateway restarts; the automatic build was exercised against a
stub `docker` and once against a real daemon with a trivial Dockerfile, not
through a full CAD build started by `make dev` on the owner's host. Docker
Desktop on macOS with the `container` CLI installed also gets the stock image
by default, even under `make up`, where the Gateway's own Linux container would
use Docker; there `IMAGE=cad` has to be asked for, and then works under `make up`
and `make docker-start` only.
The replaced image of a rebuild stays behind as a dangling image until
`docker image prune`. A list thumbnail changes only when the design's
`updated_at` changes or the design is opened and closed, so a run that ends
while the list is open keeps the older picture; the listing route's 500-entry
cap applies to the thumbnail lookup as it does to the design view. A dropped run
stream is not resumed; the page polls the run's status and lists the versions
when it ends. The page on a real phone with a GPU browser is still the owner's
acceptance check.
The detailed log was exercised with faked models only: no export has been
loaded by a real trainer or rendered by a real tokenizer, so validate one line
with the student model's chat template before a long training run. ShareGPT
puts the text a model wrote beside a tool call inside the `<think>` block,
because LLaMA-Factory's `function_call` value must be JSON after it. Tool
seconds in a record are the gaps between calls, an estimate. The host's
`RunInputMiddleware` removes `manage_current_work` from a request inner of the
`MODEL_PHYSICAL` anchor when no queued input waits, so a log's tool list can
name that tool although the provider was not sent it; the fix belongs in the
anchors of `extensions/stack.py` or that middleware's position. A newest-history
load walks back at most 10 pages (1,000 messages) to meet the rows shown, and
the per-design history cache is in memory only. In container mode, a design run in Plus and Double Plus Ultracode
with the workflows options the page forwards measures 12,028 and 12,153 fixed
tokens against the 12,000 allowance; this predates the log (the first budget
test built the run without the Ultracode brief and without `bash`), the log
adds nothing there, and closing it is the owner's choice: a shorter brief on
Ultracode design runs, a shorter Ultracode brief or a larger allowance.

**On an upstream sync.** The package, the image, the skill and cadkit are
fork-only. Upstream owns every host file the page needs:
`backend/app/gateway/extension_agent_runs.py` (`stream_mode`, `delete_thread`),
`deerflow/extensions/isolation.py` and `injection.py` (the `MODEL_LOGICAL`
adjustment; an upstream rewrite that drops it silently takes the brief away
again, which `test_cad_design_end_to_end.py` catches), `deerflow/extensions/policy.py`
and `deerflow_extension_api/contracts.py` (`sandbox_container`),
`deerflow_extension_api/agent_runs.py` and `API_VERSION` (`list_messages`, 0.2.16),
`backend/app/gateway/routers/thread_files.py` and `artifacts.py` (the routes
under `threadFiles`), the extension docs `middleware.mdx` and `index.mdx` in both
locales, `frontend/src/core/extensions/` (`services.ts`, `surfaces.ts`,
`contracts.ts`, `registry.ts`, `catalog.ts`, `bundled-documentation.json`),
`components/workspace/plugin-page.tsx`, `plugin-surfaces.tsx` (which also mounts the fork's `plugin-thread-usage.tsx` for `threadUsage`), `plugin-navigation.tsx` and `workspace-header.tsx` (the placement under New chat, §59) and `input-box.tsx` (whose controls now live in the fork's `composer-run-controls.tsx`, mounted on plugin pages by `plugin-composer-controls.tsx`; keep the two in step, which `model-selector-overflow.test.ts` and `plugin-composer-controls.dom.test.tsx` check),
`core/threads/thread-search-query.ts` and the i18n locales, plus
`core/extensions/composer-controls.ts` and `core/settings/store.ts`
(`composerSeed`, `holdThreadContext`, the `initial` hold) and
`routers/thread_runs.py` (the message page `list_messages` calls). If upstream
brings its own 0.2.14, 0.2.15 or 0.2.16, move the fork's floor past it (the
package's `@extension` marker and requirement in both copies, its
`test_install.py`, the harness pin, `backend/uv.lock`,
`docs/full-stack-plugins.md`, `backend/docs/extension-agent-runs.md`). An upstream change to the run stream's
event shapes breaks the live chat pane silently (`ui/run-stream.js`; the
versions still list when the run ends), a change to thread listing can bring
hidden design threads back into the sidebar, and a change to the AIO pin moves
the image's base: rebuild and run the smoke. A sync that touches the example
fails `test_bundled_cad_design_extension.py` until the snapshot is refreshed.

Coverage: the package's `node --test` suites (`build` — the manifest, the asset
caps, a model Worker that fetches and imports nothing, no WebAssembly or code
editor in the bundle; `files` — version folders, the outputs-only design
folder, hostile `report.json` entries cut or capped, the check summaries;
the list thumbnail's choice of render, its size cap, the newest-first search
capped at `THUMB_TRIES` and the fresh URL; `outcomes`, `run-stream`;
`choice` — the per-design key and the choice; `history` — merging that never
removes a row, the host's cursor, live calls deduped by message id across runs;
`library` — the three formats, LLaMA-Factory's turn order, select all, the
three-at-a-time export) and its pytest suites (`test_store` with a file from
the first release and the additive `design_choices`, `test_actions` (the feed
paged back to the first prompt and across compaction, the cursor from the host
page, the checkpoint fallback, the choice recorded only after an admitted
start, `test_the_detailed_switch_is_the_stores_never_the_pages`),
`test_middleware` through the host wrapper (the note, and
`test_the_detail_note_stays_out_beside_the_ultracode_brief`), `test_traces`
(an ordinary run touches no store, a forged or unswitched flag records nothing,
`test_the_recorder_only_observes_through_the_host_wrapper`, fail-open, bodies
stored once, the caps, the record's segments, redaction, purge, and the log off
the event loop), `test_install` (API 0.2.16), `test_cad_design_registration`); `scripts/check_extension.py`
on the package; `backend/tests/test_bundled_cad_design_extension.py` (snapshot
equality, the install on every host, the shipped record, a record from before
migration 79, the host mode the backend reads, and migration 78's cases);
`test_cad_design_end_to_end.py` (the brief, and the setup line without `bash`,
reach the model on a real design run; an ordinary chat, with or without a forged
flag, gets nothing; the owner reads a version folder through the routes the page
uses; the Ultracode brief arrives;
`test_the_conversation_pages_the_durable_feed_and_the_design_keeps_its_choice`;
`test_a_logged_design_run_records_what_the_model_received`, where the logged
system text equals what the model got and an ordinary chat with a forged flag
leaves no log); `test_context_fit_critical.py`
(`test_a_detailed_cad_design_run_fits_in_every_mode`);
`test_extension_isolation.py` and `test_extension_injection.py`;
`test_extension_policy.py` (`sandbox_container` by provider mode);
`test_extension_agent_runs.py` (`test_list_messages_*`: backward pages, what a
compaction removed, bad paging refused before any read, `runs:read`, a foreign
thread's 404) and `blocking_io/test_extension_list_messages.py`; `test_config_upgrade_script.py -k RetiredCadPluginRemoval`
(migration 79) and `-k SandboxCadImageMigration` (migration 80: the exact pin
in container mode only, comments kept, also for a section the toggle wrote on
the real example, Apple Container skipped in the open network mode only, an
install many versions behind) and `-k AnExistingSandboxSection`
(`example_to_merge`, also for the section `make sandbox-disable` writes);
`test_sandbox_toggle.py` (the CAD default, `--image stock`
and `cad`, the Apple Container rule by network mode, the Gateway's config file
edited); `test_setup_wizard.py` (the wizard's
image); `test_sandbox_preflight_script.py` (every config layout the lookups
read, the network mode in shell and Python alike, the Apple Container branch
and its CAD-tag warning, an unreadable mode); `test_serve_preflight_config.py`
(the shell copy of the Gateway's config order against the real resolver, and
`serve.sh` handing that file to every check); `test_setup_sandbox.py` (the
Gateway's config and its network mode handed to `ensure`);
`test_sandbox_cad_image.py` (the pin in the toggle, the Makefile and
the script, the tools and modules cadkit needs, exact
requirements, the held base packages, the workflow's paths, the labelled
`make sandbox-cad-image`); `test_sandbox_cad_image_script.py` (the script on a
stub `docker`: the source hash, a current image left alone, the stock stand-in
and one background build, the lock and a dead holder's lock, the 24-hour retry,
a stale image kept while it rebuilds, the launch never failed by the CAD layer,
an unwritable `logs/` or log never taken for a running build, a killed build
stopping its `docker build` first, `--config` scoping, Apple Container by
network mode and `--docker`; the preflight, `setup-sandbox.sh` and
`docker.sh init` calling it only for the CAD tag, and `deploy.sh` and
`docker.sh start` with `--docker` after the config upgrade); the frontend
`services.test.ts` (`joinRunStream`, `threadFiles` paths and bounded reads),
`composer-controls.test.ts` ("a page's initial selection"),
`plugin-composer-controls.dom.test.tsx` ("a selection per key, and the page's
initial selection"), `surfaces.dom.test.ts` (the `initial` forward), `plugin-page.dom.test.tsx`,
`plugin-thread-usage.dom.test.tsx` (`threadUsage`), `pages.test.ts` and
`workspace-header.dom.test.tsx` (the placement, §59) and
`thread-search-query.test.ts`; `tests/skills/test_cadkit.py` and
`tests/skills/test_cad_modeling.py`; the e2e
`frontend/tests/e2e/cad-design.spec.ts` (a streamed run that shows a new
version's bodies, views, checks, code and files; the Designs link in the
sidebar header, once; each card's newest render, an older version's when the
newest has none, or "No render yet", and the newest after a run; a card that
looks for its render only near view; a turn without a version; an
older version named in the prompt; the 390 px tabs; no WebGL; no container;
"each design keeps its own model, a new design starts from the last choice, and
another browser reopens each on its own"; "older messages load with Show
earlier messages and survive a failed load and a run's end"; "the Detailed log
switch is the design's, and Flash says it records no reasoning"; "the Library
shows each design's render, select all ticks every design with a log, and
Export downloads the logs");
and `docker/sandbox-cad/smoke.sh` in the image workflow.

### 59. Sub-conversations under their conversation, and plugin pages under New chat

**Why.** An extension that works for a conversation creates conversations of its
own: each `agent()` step of a Script workflows run (§44) is a thread made with
`AgentRuns.create_thread(parent_thread_id=...)`. The sidebar listed every one at
the top level, marked *From an extension*, so one workflow pushed the user's
history out of view and nothing said which chat a step belonged to. On
2026-11-29 the owner asked for them under their parent, nested and collapsible
"in a similar manner to how folders are displayed", and for **Designs** (§58)
right under New chat, like Democracy. Both are generic: core code names no
extension.

**What.**

- **Which threads nest.** A thread nests under its parent when its
  `deerflow_origin.kind` is `extension` and `metadata.deerflow_parent_thread_id`
  names another loaded thread (`extensionParentIdOf`, `resolveSidebarNesting`
  in `core/threads/thread-children.ts`). The key is `DEERFLOW_PARENT_THREAD_KEY`
  in `core/threads/origin.ts`, mirroring `deerflow/runtime/run_origin.py`, and
  `parent_thread_key` in `contracts/thread_origin_contract.json`. The link is
  server-owned (§44: owner-checked, set once at creation, stripped from client
  create and PATCH bodies), so a client cannot nest one chat under another. A
  self link, a cycle and a parent that is not loaded leave the thread
  top-level. User branches still go through `flattenThreadBranches`; a branch
  of a sub-conversation keeps its stem inside the group.
- **The row.** A parent gets a folder-style chevron (`thread-children-toggle`, a
  `<button>` with `aria-expanded`, a sibling of the link before it in the
  `<li>`), an `aria-hidden` count (`thread-children-count`, every row inside the
  group, nested groups and branches included) and, while collapsed, an unread
  dot (`thread-children-unread-dot`) for a hidden row with new activity; the
  toggle's label then ends ", has new activity". Children are ordinary
  `ThreadSidebarItem` rows of the same `VirtualThreadList`, indented 12px per
  level up to two (`data-nest-depth`), with `data-extension-parent-id` on the
  link and the label "Title, sub-conversation of Parent". i18n:
  `chats.subConversations.{show,hide,withUnread,label}`. `titleOfThread` falls
  back to a non-blank `metadata.title` while `values.title` is empty, so a step
  reads "Workflow 1a2b3c4d / plan" before its first run titles it.
- **Open and closed.** Groups start collapsed. The open set is one module-level
  `useSyncExternalStore` store (`core/threads/use-expanded-parents.ts`) shared by
  the root list and the project groups, saved per browser under
  `deerflow.sidebar.expanded-parents` with the 200 most recently opened ids
  (`MAX_EXPANDED_PARENTS`); the server snapshot is empty, the first list to
  mount re-reads storage, and other tabs follow the `storage` event. Opening a
  sub-conversation, by link or URL, writes its chain of parents into the store
  (`expandParents`), the way a file explorer reveals the open file, and the user
  can close the group again.
- **Placement.** A child follows its parent's effective pin, folder and project
  (`effectiveFolderIdOf`, `effectiveProjectIdOf`; `groupThreadsByFolder` takes
  an optional `folderOf` resolver, and both lists partition by the effective
  project). A child with a pin, folder or project of its own that differs from
  the parent's keeps its whole placement and renders top-level there. A pinned
  parent takes its unpinned children; a child pinned alone stays among the
  pins. A child that follows its parent cannot reach the root list or "no
  project" on its own while the parent is filed or assigned, because having no
  folder or project of its own is how it follows. The row menus and the moves
  therefore read the effective placement (`effectiveFolderIdOf`,
  `nesting.parentOf`): **Move to folder ▸ No folder** and the parent's folder
  are greyed, with the `followsFolder` hint; a drop on the root list or a bulk
  move to it writes nothing for that child and says why in an info toast
  (`keptInFolder`); **Move to project** checks the parent's project
  (`ThreadSidebarItem`'s `inheritedProjectId`), offers no removal and shows the
  `followsProject` hint. i18n: `chats.subConversations.{followsFolder,
  followsProject,keptInFolder,keptInFolderHint}`.
- **Order and the cap.** Groups rank by their freshest row, nested rows
  included, so a running workflow lifts its conversation; children are newest
  first and pinned roots keep their order. `buildThreadListModel`'s 200-row
  window counts top-level rows only: every loaded child of a shown parent
  passes, and a top-level conversation takes its slot at its freshest member's
  position, so a fresh child brings its older parent into the window.
- **Parents no page holds.** `useSidebarThreadList(activeThreadId)`
  (`core/threads/use-sidebar-thread-list.ts`, used by `RecentChatList` and
  `GroupedProjectList`) looks up to `MAX_LOOKED_UP_PARENTS` (20) parents that
  displayed children name, through `apiClient.threads.get` on
  `useThreadMetadata`'s key `["thread","metadata",id,false]` (10-minute stale
  time, no retry, skipped in static-demo mode). A cached copy older than the
  thread list is read again before it counts: the chat page caches the same
  entry, and a parent the list just dropped may have been deleted or archived
  in another tab or on another device. `listingOfFetchedParent`
  (`thread-search-query.ts`) sorts each one: `listed` joins the list as a root
  outside the cap and every by-id map (prune, toolbar, move, folder delete);
  `hidden` hides its children with it; `absent` (missing, archived, failed,
  loading) leaves them top-level. A 403 reads as missing, as on the chat page.
  It listens to `listenForDeletedThreads`, because the delete paths leave that
  cache entry. The open thread and the parents that nest it are always listed.
- **The Chats page stays flat.** The nesting is the sidebar's.
- **Plugin pages under New chat.** `PluginSurface.navigation.placement?:
  "start" | "extensions"` (`core/extensions/contracts.ts`).
  `pluginNavigationPlacement` (`core/extensions/pages.ts`) returns `"start"`
  only for exactly `"start"`, and `pluginNavigationPages(entries, placement)`
  filters `pluginPages` by it, so a page appears in one place.
  `PluginStartNavigation` (`plugin-navigation.tsx`) renders those entries as
  `SidebarMenuItem`s styled like New chat and Democracy, with the title as a
  tooltip in the collapsed sidebar; `WorkspaceHeader` takes them through its
  `startEntries` slot, right after Democracy, and calls no query hook itself.
  `PluginNavigation` lists the rest and drops the **Extensions** group when
  nothing is left. `registry.ts` leaves the key unvalidated on purpose.

**The decisions, and what was rejected.**

- **Never hide a conversation, with one exception** (§32's rule one level over).
  A child of a deleted, archived or unknown parent surfaces at the top level.
  Only a child of a conversation the lists hide on purpose (unlisted, a Side
  Chat, a hidden edit version) is hidden with it, because a design thread's
  (`deerflow_listed: false`, §58) workflow steps would otherwise pour into the
  sidebar as orphans with no conversation to open them from; they stay
  reachable by URL. `filterThreadSearchResults` drops those within one
  response, transitively, so the Chats page and `useThreads` hide them too when
  the parent is in the same page; across pages only the sidebar's lookup knows.
- **No cascade.** Deleting or archiving a parent touches nothing else. Rejected:
  taking the steps along, which deletes conversations the user never saw in the
  confirmation.
- **The inheritance is computed, never written.** No metadata key joins the
  placement-only PATCH exemption (§32), and a parent's move moves its group with
  no write per child. A child's own placement wins because the user chose it,
  and keeping it top-level there is what keeps every conversation listed
  exactly once. The cost: a following child cannot be taken to the root list
  or out of its parent's project by itself. Rejected: a marker meaning "at the
  root, not following", which would add a key to the exemption (and, for
  projects, to the server-owned project column) for a rare move; the user
  files the step in another folder or moves its conversation, and the UI says
  so rather than accepting a move that changes nothing.
- **Children are rows of the one list.** A nested virtualizer would need its own
  scroll margin (§35) and would hide its rows from the selection order (§52).
  `flattenSidebarRows` returns the visible rows only, so a range skips a closed
  group as it skips a collapsed folder, and ticking a parent ticks only the
  parent.
- **A reveal, not a forced open set.** A set forced at render time while a child
  is open would make the chevron do nothing.
- **Collapsed by default.** A workflow can create dozens of steps; an open group
  would push the rest of the history out of view.
- **The placement is a generic contract hint, not a Designs entry in core.** The
  root rule puts business logic in extensions. An unknown value reads as the
  default and never fails the module, because rejecting it would let a future
  value break a whole extension on an older host. The header still never lists
  an image route (§26).

**What must not be simplified away**, each silent when broken:

- Every conversation once with every group open, and a cycle never hiding both
  threads: `thread-children.test.ts` "lists every conversation exactly once when
  every group is open" and "leaves a cyclic link top-level instead of hiding
  both threads".
- A gone parent leaves its steps visible, a hidden one takes them along:
  `recent-chat-list.dom.test.tsx` "steps of a parent that is gone stay
  top-level; steps of a hidden parent leave the list";
  `thread-search-query.test.ts` "thread search hides an extension's threads for
  a conversation the lists hide" and "a parent fetched on its own decides its
  sub-conversations' listing"; e2e "deleting a parent leaves its steps at the
  top level". A parent deleted elsewhere must not return from the chat page's
  cached copy: "a parent the list dropped is read again, not shown from an
  older cached copy".
- A following child's moves read the effective placement:
  `sidebar-selection.dom.test.tsx` "a step dropped on the root list stays in
  its conversation's folder, and says so" and "Move to the root list moves the
  filed chats and reports the steps that stay"; e2e "a step that follows its
  conversation's folder and project says so in its menus". Reading the own
  keys again makes the root list accept a drop that writes nothing.
- The reveal runs for every conversation opened, not only for a new chain of
  parents: `recent-chat-list.dom.test.tsx` "opening another step of a group
  the user closed reveals it again". Keyed on the chain alone, a sibling step
  opened after the user closed the group has no row.
- The cap: `thread-list-model.test.ts` "counts top-level rows only, and lets
  every loaded child of a shown parent through" and "a fresh child pulls its
  older parent into the window". Counting children against the 200 rows lets a
  busy workflow push older chats out of the sidebar with nothing failing.
- The selection order: `sidebar-selection.dom.test.tsx` "a range runs through an
  open group's rows and skips a closed group's".
- The link on both sides of the wire: `backend/tests/test_run_origin.py::test_contract_matches_the_module`,
  `origin.test.ts` "the frontend key and kinds equal the contract fixture", and
  `backend/tests/test_threads_router.py::test_thread_search_echoes_the_link_of_a_child_an_extension_created`.
- The placement: `pages.test.ts` "a sidebar entry is placed under New chat only
  when it asks for start" and "an unknown placement never fails the module";
  `workspace-header.dom.test.tsx` "lists a start-placed extension page right
  after Democracy, and only there", "drops the Extensions group when every
  entry is placed under New chat" and "offers no route into image generation".

**Where it's wired.**

| Piece | Location |
| --- | --- |
| Pure model: link, nesting, placement, visible rows | `frontend/src/core/threads/thread-children.ts` |
| Open set, per browser | `frontend/src/core/threads/use-expanded-parents.ts` |
| Shared list hook, parent lookup, reveal | `frontend/src/core/threads/use-sidebar-thread-list.ts` |
| The cap | `frontend/src/core/threads/thread-list-model.ts` |
| Hidden parents, fetched-parent listing | `frontend/src/core/threads/thread-search-query.ts` |
| Folder resolver | `frontend/src/core/threads/chat-folders.ts` (`groupThreadsByFolder`) |
| Key, title fallback | `frontend/src/core/threads/origin.ts`, `utils.ts` (`titleOfThread`); `contracts/thread_origin_contract.json` |
| Rows, toggle | `frontend/src/components/workspace/recent-chat-list.tsx`, `projects-section.tsx` |
| Placement | `frontend/src/core/extensions/contracts.ts`, `pages.ts`; `components/workspace/plugin-navigation.tsx`, `workspace-header.tsx`, `workspace-sidebar.tsx` |
| i18n | `core/i18n/locales/*` (`chats.subConversations.*`) |

The rules an agent needs before editing the sidebar are in
`frontend/src/components/workspace/SIDEBAR.md`. User docs:
`docs/guide/workspace.md#sub-conversations` and `docs/full-stack-plugins.md`
(`navigation.placement`, threads made with `parent_thread_id`). **No new config
keys**, so `config_version` is not bumped.

**Known gaps.** A group's count is the children loaded so far; opening a group
does not fetch the rest. Only one level of missing parents is fetched, and the
lookup is a full thread GET (checkpoint values included) for up to 20 parents.
The single-delete dialog does not say that the sub-conversations stay. The Chats
page hides the steps of a hidden parent only when the parent is in the same page.

**On an upstream sync.** Upstream owns `projects-section.tsx`,
`workspace-header.tsx`, `plugin-navigation.tsx` and `frontend/src/core/extensions/`;
a rewrite that renders its own chat rows or its own Extensions group drops the
nesting or the placement with no error, which the tests above catch. A change to
thread listing can bring a hidden parent's steps back into the sidebar.

**Verify it works.**

```bash
cd frontend && pnpm test thread-children thread-list-model thread-search-query chat-folders recent-chat-list sidebar-selection workspace-header extensions/pages core/threads/origin
cd frontend && pnpm test:e2e sidebar-extension-children
cd backend && uv run pytest tests/test_run_origin.py tests/test_threads_router.py -k "contract or link_of_a_child" -q
```

Then end-to-end (`make dev`, Script workflows on): run a Plus Ultracode request
in a chat; its steps appear under the chat, collapsed, with a count; open the
group and a step, reload, and the group is still open; file the chat into a
folder and the steps go with it; delete the chat and the steps return to the
main list. **Designs** sits right under Democracy.
