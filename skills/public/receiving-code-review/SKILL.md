---
name: receiving-code-review
description: Use this skill when acting on code review feedback - PR comments, a reviewer subagent's findings or the user's review notes. Verify each point against the code before changing anything, fix what is real, push back with evidence on what is not, and re-run the checks.
license: MIT
author: AI-at-home (DeerFlow fork); practice after obra/superpowers receiving-code-review
version: 1.0.0
metadata:
  tags: [code-review, pull-request, coding]
  related-skills: [requesting-code-review, verification-before-completion, git-pr-workflow]
---

# Receiving code review

Review feedback is a claim about the code. Check it the way you would check
any claim: against the code and a run, not against the reviewer's confidence
or your wish to agree.

## 1. List every point

Number each comment or finding with its `path:line`. Mark what it asks for:
a bug, a missing test, a design change, a question, or style.

## 2. Verify each one before touching code

- **Bug**: reproduce it. Write the failing input as a test when you can; a
  reviewer's scenario that does not fail is not yet a bug.
- **Missing test**: check whether an existing test already covers it; name it
  if so.
- **Design change**: check it against the repository's own conventions and
  earlier decisions. A suggestion that contradicts a decision the user made is
  the user's call, not yours.
- **Question**: answer it from the code with a `path:line`, and change the
  code only if the answer shows it is unclear.
- **Unclear point**: ask one specific question instead of guessing.

## 3. Act

- Fix real defects one at a time, each with its test.
- Push back on a wrong point plainly, with the evidence: the test that passes,
  the line that already handles it, the decision it would undo. No apology
  and no agreement you do not hold.
- Do not widen the change beyond the review. Note unrelated problems you find
  as follow-ups.

## 4. Close the loop

Re-run the checks (the `verification-before-completion` skill) after the last
fix. Reply per point: fixed (with the commit or diff), not changed (with the
reason), or needs a decision (with the question). On GitHub, the
`git-pr-workflow` skill pushes the fixes.
