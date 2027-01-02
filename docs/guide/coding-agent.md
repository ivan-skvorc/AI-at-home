# Coding Agent: Gates, Learned Skills and Git

DeerFlow edits code in its sandbox with `read_file`, `write_file`,
`str_replace`, `grep`, `glob` and `bash`. This page covers what the fork adds
on top so the agent catches its own mistakes, gets better at your recurring
work, and hands changes over through git reliably. The reasoning and the
properties a refactor must keep are in [FORK.md §55](../../FORK.md#55-a-coding-agent-that-checks-its-work-learns-skills-and-ships-through-git).

## Gates on every edit

On by default. The first two need no configuration; the third needs a project
that has a checker.

- **An ambiguous edit is refused.** `str_replace` with `replace_all` off
  requires `old_str` to match exactly one place. When it matches several, the
  call fails with the count and the first lines it matched, and the file is
  left untouched; widen `old_str` or set `replace_all`. It used to change the
  first copy and report `OK`.
- **A write that breaks a file says so.** After a successful `write_file` or
  `str_replace` on a `.py`, `.pyi`, `.json`, `.yaml`/`.yml` or `.toml` file,
  the result carries a warning with the line of the first syntax error (for
  an edit, only when the file parsed before it). The write still happens (a
  file written in parts is broken in between). Parsing never executes the
  content. JSON with comments (`tsconfig.json`), templated YAML (Helm, Jinja)
  and files with a byte-order mark are accepted, so a correct file never gets
  a false warning. To *block* an edit that breaks a previously valid file
  instead, set `harness_guard.write_verify_syntax: true`; it uses the same
  parsers.
- **The project's own checker runs on the edited file.** After a successful
  `write_file` or `str_replace`, the result carries the checker's first
  problems, so the agent sees an unused import or a wrong type in the same
  step instead of at the end:

  ```text
  OK

  [check after edit] ruff: report.py:3:8 F401 `os` imported but unused
  (2 more)
  ```

  | File | Checker | Runs when |
  | --- | --- | --- |
  | `.py`, `.pyi` | ruff | the project configures ruff (`ruff.toml`, `.ruff.toml` or `[tool.ruff]` in `pyproject.toml`) and has it in `.venv/bin` or on the `PATH` |
  | `.js`, `.jsx`, `.mjs`, `.cjs`, `.ts`, `.tsx`, `.mts`, `.cts` | ESLint, errors only | there is an ESLint configuration and `node_modules/.bin/eslint` |
  | `.ts`, `.tsx`, `.mts`, `.cts` | tsc, lines about the edited file only | there is a `tsconfig.json` that covers the file, and `node_modules/.bin/tsc` |
  | `.go` | gofmt | the file is in a Go module and `gofmt` is on the `PATH` |

  The project is the nearest folder with those settings, from the file's own
  folder up to the workspace, uploads, outputs or mounted folder it is in. When
  `tsconfig.json` has an empty file list and only refers to other
  configurations, as in the Vite and Nx templates, tsc uses the
  `tsconfig.app.json` or `tsconfig.lib.json` next to it. A file that only a
  third configuration covers, such as `vite.config.ts`, is not type-checked.
  Nothing is installed, fixed or written. It is advice: the edit stays a
  success, and a checker that is missing, misconfigured or crashes says
  nothing. A checker reports every problem of the file, including those that
  were there before the edit.

  `harness_guard.check_after_edit` switches it off (`true` in
  `config.example.yaml`; a configuration without the key has it off).
  `harness_guard.check_after_edit_timeout_seconds` (default 8) limits each
  checker, so an edit can take that much longer: twice that for TypeScript,
  which has two checkers, and up to 10 seconds more if the sandbox itself stops
  answering. A checker that runs out of time or memory in a project is skipped
  there for the rest of the run, which is what to expect of ESLint and tsc in a
  large project unless you raise the limit. A subagent finds that out for
  itself.

  One check runs at a time in a conversation, because ESLint or tsc can take
  1 GB of a larger project's sandbox, which has 2 GB unless you raise
  `DEER_FLOW_SANDBOX_MEMORY`. An edit made in parallel waits for its turn for at
  most the time limit and then goes unchecked.

  The check needs a sandbox that offers the agent `bash`, so it does nothing
  with the local sandbox. It stays off while a guardrails provider is on or
  `hitl_approval` covers `bash`, because those judge each command and would not see
  this one. As shipped, `hitl_approval` covers calls to MCP servers and an agent's
  changes to itself only.
  Appended parts of a file are not checked. With the AIO sandbox it needs an
  image that has the `bash.exec` endpoint (1.9.3 or newer).

## Verify before finishing

`harness_guard.verify_before_finish` (default `true`). When a run edited a
source file and ran no `bash` command after its last edit, the run does not
end at the agent's first final answer: that answer stays visible, and one more
model call follows with a hidden reminder — run the tests, the linter or the
program, or say why you could not — so the second answer reports the result.
It fires at most once per run, never after a spend, token or loop cap, never
while a to-do list is open, and only when the agent has `bash`. Docs, data and
config edits do not count as code, and the check after an edit does not count as
a command the agent ran. Cost: at most one extra model call in a run
that edited code and never ran it.

## Skills the agent learns, uses and retires

Off by default, because each skill write runs a security-scan model call.
Switch it on in `config.yaml`:

```yaml
skill_evolution:
  enabled: true
  nudge_after_tool_calls: 8      # 0 = no end-of-run reminder
  archive_unused_after_days: 90  # 0 = never switch skills off
```

With it on, the loop closes like this:

1. **Learn.** The agent has the `skill_manage` tool (create, patch, edit,
   delete, supporting files). When a run took `nudge_after_tool_calls` or more
   tool calls and never called it, the end-of-run review reminds the agent once
   to save the procedure it worked out — patching an existing skill rather
   than adding a near-duplicate, and asking you before it creates a new one.
   Every write shows an approval card first. A run nobody watches, such as a
   scheduled task, cannot write skills and gets no reminder; take `skill_manage`
   out of `hitl_approval.always_ask_tools` in `config.yaml` to allow it.
2. **Use.** Your custom skills are listed in every system prompt; the agent
   loads one with `read_file`, or you name it with `/skill-name`.
3. **Improve.** When a run loaded one of your custom skills, the same review
   asks the agent to patch it now if it was wrong, incomplete or out of date.
4. **Count.** Every load is counted when it happens — a `SKILL.md` read or a
   slash activation (several skills picked at once included), by the lead
   agent or a subagent — in `{DEER_FLOW_HOME}/users/<user>/skills/_skill_ledger.json`
   (use count, first and last use). Counting runs on a background thread and
   is telemetry: a full queue or a busy ledger drops that one count.
5. **Retire.** Once a day at most, after a run, the curator switches off
   skills **the agent wrote** (the last create/delete in their history is the
   agent's create) that nobody loaded or edited for `archive_unused_after_days`.
   Skills you wrote or installed are never touched, and nothing is archived
   until that many days have passed since counting started, so an upgraded
   install does not lose skills it was using before. Switching off is the
   toggle in **Capability Center → Skills**; turn it back on there and the
   curator leaves it alone until it is loaded again, after which it is judged
   like any other agent-written skill. Toggling skills is admin-only, so the
   curator runs only for administrators (and single-user installs); other
   users' loads are still counted. Nothing is deleted: every agent write stays
   in the skill's history (`.history/<name>.jsonl`), and
   `POST /api/skills/custom/<name>/rollback` restores an earlier version.

## Coding skills from day one

Bundled under `skills/public/`, enabled by default, and updated by every
`git pull`. The first six are adapted from
[Hermes Agent](https://github.com/NousResearch/hermes-agent) (MIT; several
originally from obra/superpowers) and `git-pr-workflow` adapts parts of its
GitHub skill; each of those seven carries its `LICENSE.txt`. `repo-change-cycle`
is DeerFlow's own.

| Skill | Use it when |
| --- | --- |
| `systematic-debugging` | A bug, failing test or crash: root cause before any fix |
| `test-driven-development` | New or changed behavior that should be test-backed |
| `requesting-code-review` | Before committing: security scan, tests, an independent reviewer |
| `simplify-code` | Cleaning up recent changes (parallel reviewers in Ultra mode) |
| `spike` | Trying an idea out before building it |
| `subagent-driven-development` | Executing a multi-task plan with subagents (Ultra mode) |
| `git-pr-workflow` | Branching, committing, pushing and opening a PR from the sandbox |
| `repo-change-cycle` | Setting up a repository with a feature map and a change cycle |
| `repo-map` | Getting the shape of an unfamiliar repository in one call |
| `verification-before-completion` | Before saying "done": find the repo's checks, run them, read a digest |
| `writing-plans` | A change across several files: a plan of verified steps, then execute it |
| `receiving-code-review` | Acting on review comments: verify each point before changing code |

Turn any of them off in **Capability Center → Skills**.

### Skills that do the work in a script

Two of them hand the model a script's result instead of a dozen turns of
reading ([FORK.md §60](../../FORK.md#60-subagent-kinds-and-offload-skills-on-a-fresh-install)).
Both only read files; they start no processes and touch no network.

- `repo-map` runs `scripts/repo_map.py <repo> --budget 1500 [--focus name]`:
  each file's classes and functions with line numbers, the files the rest of
  the code uses most listed first, cut at the token budget. `--focus` puts the
  area the task names first.
- `verification-before-completion` runs `scripts/detect_checks.py <repo>`,
  which prints the repository's own format, lint, type-check, test and build
  commands from its Makefile, justfile, `package.json`, `pyproject.toml`,
  `Cargo.toml` or `go.mod`, and `scripts/digest_output.py <log>`, which reduces
  a long run to its counts, failing tests and first errors. The skill appends
  the command's exit status to the log (`__EXIT=<code>`), and that status
  decides the verdict; without it the digest reads the text and exits 1 on a
  failure it recognises **or on no result it recognises**, so an unknown run
  is not reported as a pass.

## Subagent kinds

In Ultra and the Ultracode modes the agent can delegate to these kinds, each
with its own tools. All of them run on the lead's model unless you name another:

- **For one chat**, click **Subagent** beside the model picker and choose a model
  for all kinds or for one of them.
- **For every conversation**, an admin sets it per kind under **Settings →
  Subagents**. It also applies in IM channels and scheduled runs, so a paid
  model set there costs money there too.
- **In `config.yaml`**, `subagents.agents.<kind>.model` does the same and wins
  over Settings.

The chat's choice beats the other two, and its choice for one kind beats the one
for all kinds. It also applies to a message you queue while the agent works and to
the background tasks the chat starts. The subagent's card names the model and what
chose it. If the model set for a kind is no longer configured, the kind runs on the
lead's model, and the card and Settings say so. The full order is in
[FORK.md §3](../../FORK.md#3-per-thread-subagent-model-override-ultra-mode).

**Once more on a stronger model.** Under **Settings → Subagents** an admin can give each
built-in kind a second model, "If a check fails, try once more on". It is off ("Never")
until you set it. When the agent hands over a task with a check that a program can decide,
such as "`make test` passes", and that check fails, the same task runs once more on the
second model. That model reads the task, the first report and the files it opens, and
does what is still missing. The card names both models and adds up their tokens.

- A task that passes its checks, or came with none that a program can decide, never
  reaches the second model.
- A test run that failed is enough, also in the container sandbox, where the agent's
  checklist calls every test run `UNVERIFIED` because all commands share one shell.
- A chat whose lead agent runs on a local model only uses a second model on the local
  Ollama, never a hosted one. To go from a local `coder` to a cloud model, run the lead
  on a hosted model.
- A model chosen in the chat or named for the task is never replaced.
- When you rejected a call of the first attempt, or nobody answered its card, there is no
  second one: it would ask for the same call again.
- A priced second model costs money, counts towards the spend caps and does not start when
  a cap is used up. The task can take twice as long.
- If the second attempt does not finish, you get the first result with its checklist. The
  second model may have changed files by then, and the agent is told to check them again.

| Kind | Tools | Use |
| --- | --- | --- |
| `general-purpose` | Everything but delegation | Bounded work with a clear benefit from isolation or parallelism |
| `bash` | Shell and file tools | A long shell workflow whose output would crowd the conversation |
| `reader` | Read, search, web search and fetch; **no writes, no shell** | Finding where something lives, reading long files or pages |
| `planner` | Same as `reader` | A step-by-step plan with files, risks and checks |
| `reviewer` | Read, search and `bash` for checks; **no file writes** | An independent review of a change, with tests run |
| `coder` | File tools and `bash` | One bounded change that owns its files and runs its tests |

`reviewer` and `coder` need `bash` to run anything. On a sandbox without a
shell (the stock local sandbox, which serves the file tools only) they still run with
their other tools, the agent's list of kinds says "No shell in this run", and
`coder` reports its change as unverified. Turn on the container sandbox
(`make sandbox-enable MODE=container`) for them to run tests.

**Your own agent keeps its name.** If `config.yaml` (`subagents.custom_agents`)
or Settings → Subagents already defines a `reader`, `planner`, `reviewer` or
`coder`, yours runs and Settings marks the built-in one as the conflict. An
admin can replace one of these four from Settings the same way;
`general-purpose` and `bash` cannot be replaced.

**How many at once.** The agent may start 6 helpers in one response and 18 in
one run, enough for a batch each of readers, coders and reviewers. It is still
told to use the fewest that do the job. See
[how many run at once](subagents.md#how-many-run-at-once) to change either.

### Git and pull requests

`git-pr-workflow` ships `scripts/gitflow.sh`, which the agent runs with
`bash`. Every subcommand prints JSON and fails loudly:

- `preflight` — branch, default branch, dirty files, ahead/behind, whether
  `gh` and a GitHub token are available.
- `branch NAME` — a fresh branch from the up-to-date default branch.
- `checkpoint` / `restore` — snapshot the working tree (untracked files too)
  without touching your index or history, and roll back to it.
- `commit` — stages only what you name, refuses the default branch, empty
  commits and anything that looks like a secret in the staged diff.
- `push` — retries network failures and then reads the remote ref back.
- `pr create` / `pr status` — through the GitHub API with the sandbox's
  GitHub token (or `gh`'s login when that is all there is), never twice for one
  branch, and read back before it reports a URL.
- `worktree add NAME` — a separate checkout per parallel subagent.

Private repositories authenticate through the GitHub token the sandbox
already receives ([Private GitHub repositories](../../README.md#private-github-repositories)).

### Repositories with a map and a change cycle

`repo-change-cycle` carries the setup brief this repository itself follows:
`docs/repo-map.md` (what the app does, feature by feature, and the files,
data and services each feature uses), `change_cycle.md` (test a change at
level 1, 2 or 3, keep the map current, open a PR and merge it) and
`docs/quality-exceptions.md`. Ask the agent to set up a new project "with a
repo map and change cycle", or point it at an existing one. DeerFlow's own
[change_cycle.md](../../change_cycle.md) and [repo map](../repo-map/index.md)
are the worked example.
