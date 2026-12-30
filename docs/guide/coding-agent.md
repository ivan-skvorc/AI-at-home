# Coding Agent: Gates, Learned Skills and Git

DeerFlow edits code in its sandbox with `read_file`, `write_file`,
`str_replace`, `grep`, `glob` and `bash`. This page covers what the fork adds
on top so the agent catches its own mistakes, gets better at your recurring
work, and hands changes over through git reliably. The reasoning and the
properties a refactor must keep are in [FORK.md §55](../../FORK.md#55-a-coding-agent-that-checks-its-work-learns-skills-and-ships-through-git).

## Gates on every edit

On by default; nothing to configure.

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

## Verify before finishing

`harness_guard.verify_before_finish` (default `true`). When a run edited a
source file and ran no `bash` command after its last edit, the run does not
end at the agent's first final answer: that answer stays visible, and one more
model call follows with a hidden reminder — run the tests, the linter or the
program, or say why you could not — so the second answer reports the result.
It fires at most once per run, never after a spend, token or loop cap, never
while a to-do list is open, and only when the agent has `bash`. Docs, data and
config edits do not count as code. Cost: at most one extra model call in a run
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
with its own tools. All of them run on the lead's model unless you set one
(`subagents.agents.<kind>.model` in `config.yaml`).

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
