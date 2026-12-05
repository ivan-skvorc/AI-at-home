---
name: repo-map
description: Use this skill at the start of work in an unfamiliar repository, or before planning a change that spans files, to get a ranked outline of its classes and functions in one call instead of many ls/grep/read_file turns. A script ranks files by how often others use what they define.
license: MIT
author: AI-at-home (DeerFlow fork); method after aider's repo map and Hermes Agent's codebase-inspection
version: 1.0.0
metadata:
  tags: [codebase, exploration, context, offload]
  related-skills: [writing-plans, systematic-debugging]
---

# Repo map

## Why

Learning a codebase by listing directories and opening files costs a turn and
its output per file. `scripts/repo_map.py` does that reading in the sandbox and
returns only a budgeted outline: each file's classes and functions with line
numbers, most-referenced files first. One call replaces the first ten or twenty
exploration turns, and the outline stays small enough for a 32K local model.

## Run it

```bash
python3 /mnt/skills/public/repo-map/scripts/repo_map.py /mnt/user-data/workspace/myrepo --budget 1500
```

- `--focus <path-or-symbol>` (repeatable) ranks matching files and the files
  around them first. Use the names from the user's request: `--focus auth --focus LoginForm`.
- `--budget <tokens>` caps the output (default 2000). Ask for less on a small
  model, more for a broad refactor.
- Exit 0 prints the map; exit 2 prints the reason on stderr (no such directory,
  no source files).

It reads Python with `ast` and JavaScript/TypeScript, Go, Rust, Java, Kotlin,
C#, Ruby, PHP, Swift, C/C++ and shell with patterns, skipping dependency and
build folders (`node_modules`, `.venv`, `dist`, `target` and the like).

## Then

1. Read only the files the map ranks highest for the task, with `read_file`
   line ranges at the definitions it lists.
2. Use `grep` for a specific symbol the map does not show; the map lists
   definitions, not every use.
3. Re-run with `--focus` when the task moves to another area instead of
   widening the budget.

## Limits

The ranking is lexical: a name counts as used wherever it appears as a word,
so very common names are ignored and dynamic dispatch is invisible. Treat the
order as a reading list, not as a call graph.
