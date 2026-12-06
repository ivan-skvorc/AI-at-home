# thegyam-cad-agent: attribution

Upstream: https://github.com/TheGyam/cad-agent
Commit: 48c768feeb40ebc7ffc8921f2e3f571553a9f709 (2026-11-27T19:50:03+01:00)
License: MIT. License text: `LICENSE` in this folder, copied unchanged from upstream.

Copyright: "Copyright (c) 2026 TheGyam" (`LICENSE`, line 3), kept with the MIT permission notice in `LICENSE`.

The two extracts are not upstream files. Each quotes string literals from the agent's Python source, decoded into the text the model receives, with the source lines quoted verbatim below it. Decoding, and showing run-time values as `{...}` placeholders in the feedback page, are the only changes.

`README.md` is copied unchanged; its image links point at `results/` files that are not copied. Not copied: the agent, checker, benchmark and test code, the specs and the result logs, `ARCHITECTURE.md`, and `AGENTS.md` / `CLAUDE.md` (contributor guidance for the agent's own code).

These files are collected for reference and are not loaded by DeerFlow. Upstream copyright and license notices are kept.

| File here | Upstream path | How |
| --- | --- | --- |
| `README.md` | `README.md` | unmodified copy |
| `extracts/cadquery-guide.md` | `agent/loop.py:21-127` | extract: string literals decoded and joined as the code joins them, source lines quoted verbatim |
| `extracts/feedback-and-hints.md` | `agent/llm.py:17-32`, `agent/loop.py:141-156`, `agent/checker.py:95-105,267-275` | extract: templates decoded with `{...}` placeholders, source lines quoted verbatim |
