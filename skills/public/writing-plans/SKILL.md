---
name: writing-plans
description: Use this skill when a coding task spans several files or decisions and the user wants a plan first, or before handing work to subagents. Writes a plan of small, independently verifiable steps to a file, then executes it step by step, checking each one off against a real command.
license: MIT
author: AI-at-home (DeerFlow fork); practice after obra/superpowers writing-plans/executing-plans and opencode's plan agent
version: 1.0.0
metadata:
  tags: [planning, coding, delegation]
  related-skills: [repo-map, subagent-driven-development, verification-before-completion]
---

# Writing and executing plans

## When

Plan first when the change touches more than two or three files, has a
decision the user should see before code exists, or will be split across
subagents. A one-file fix needs no plan.

## 1. Gather only what the plan needs

- Get the shape of the code cheaply: the `repo-map` skill's script, or a
  `planner` subagent when the reading would crowd this context.
- Find the existing pattern the change should copy and note its `path:line`.
- Find the commands that verify the repository (the
  `verification-before-completion` skill's `detect_checks.py`).

## 2. Write the plan to a file

Save it as `/mnt/user-data/workspace/PLAN.md` (or beside the repository, not
inside it unless the user wants it committed):

```markdown
# Plan: <goal in one line>

Constraints: <what must not change; decisions already made>

## Steps
1. [ ] <change> — files: <paths> — verify: <command and expected result>
2. [ ] ...

## Open questions
- <decision the user owns>
```

Rules for steps:

- Each step leaves the code working and is verified on its own: name the
  test or command and what passing looks like.
- Small enough to review in one sitting: one behaviour, a few files.
- Tests for a behaviour come in the same step as the behaviour.
- Name the exact files. "Update the relevant files" is not a step.
- Note steps that share no files: they can run in parallel subagents
  (`coder` kind, one step each, with the step's verify command as its
  acceptance criterion).

Show the plan to the user and stop if an open question changes the work.

## 3. Execute

For each step in order:

1. Do the step (yourself, or one `coder` subagent per independent step).
2. Run its verify command after the last edit and read the result.
3. Tick the box in `PLAN.md` only on a passing run; write the result beside it.
4. If a step fails twice, stop and re-plan that step instead of improvising
   around it; the plan was wrong, not just the code.

Finish with the full check set, then report the plan file with every step's
result.
