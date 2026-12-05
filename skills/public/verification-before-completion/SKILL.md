---
name: verification-before-completion
description: Use this skill before saying code work is done, fixed or passing. Find the repository's own lint, type-check and test commands with a script, run them, and read a digest of the output instead of the whole log. No completion claim without a passing run shown.
license: MIT
author: AI-at-home (DeerFlow fork); practice after obra/superpowers and Hermes Agent
version: 1.0.0
metadata:
  tags: [verification, testing, lint, offload]
  related-skills: [test-driven-development, systematic-debugging, requesting-code-review]
---

# Verification before completion

## The rule

"Done", "fixed" and "tests pass" are claims about a command's output. Make
them only after running that command in this turn, after your last edit, and
quote its result line. A run before the last edit proves nothing about the
code as it is now.

## 1. Find the checks (one call)

The two scripts are `scripts/detect_checks.py` and `scripts/digest_output.py`.

```bash
python3 /mnt/skills/public/verification-before-completion/scripts/detect_checks.py /mnt/user-data/workspace/myrepo
```

It reads `Makefile`, `justfile`, `package.json` (with the right runner from the
lockfile), `pyproject.toml`, `Cargo.toml` and `go.mod` and prints
`kind<TAB>command` lines for `format`, `lint`, `typecheck`, `test` and `build`,
the project's own targets first. It runs nothing. Exit 1 means it found none:
read the README or the CI workflow (`.github/workflows/`) for the commands.

Prefer the project's own target (`make test`, `pnpm test`) over a tool default
when both are listed: it carries the project's flags.

## 2. Run them, keep the log out of the context

```bash
cd /mnt/user-data/workspace/myrepo && make test > /tmp/check.log 2>&1; echo "__EXIT=$?" >> /tmp/check.log
python3 /mnt/skills/public/verification-before-completion/scripts/digest_output.py /tmp/check.log
```

Always append the `__EXIT=` line: the command's own exit status decides the
verdict, because no pattern list knows every tool's way of failing. The digest
prints the summary counts, failing test names, the first line of each kind of
error and the log's last lines, within 60 lines (`--max-lines`). Exit 0 means
the run passed; exit 1 means it failed, or that the log has neither an exit
status nor a result the digest recognises, which is not a pass. Read the full
log with `read_file` line ranges only around a failure the digest points at.

Run the fastest check first (format, lint, type-check), then the tests for
the files you changed, then the full suite if the change is broad.

## 3. Report

- Quote the command and its result line (`12 passed in 3.4s`, `exit 0`).
- A failing or skipped check is reported as failing or skipped, with its
  output, never as done.
- A check you could not run (missing tool, no network) is named as not run,
  with the reason.

## Red flags

- "Should pass now", "looks correct", "I'm confident": these replace a run.
- The test count dropped since the last run: a test was skipped or deleted.
- Only the new test ran: run the affected suite too.
