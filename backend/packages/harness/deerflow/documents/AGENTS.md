# Long-document handling (`deerflow/documents/`)

Fork feature. Everything here exists so a document larger than the serving
model's context window is **read in bounded pieces**, and so a PDF whose text
layer is empty is **reported** rather than summarised into fiction.

The sibling module `deerflow/utils/context_budget.py` is the shared dependency:
it resolves the serving model's usable window and is what makes every size here
follow the model instead of a constant.

## Why this exists

Uploads were already handled the right shape — the agent gets a heading outline
and is told to `read_file` ranges and `grep`, not handed the document body. But
every size limit around that was a fixed character constant calibrated for a
200K-token cloud model, and the navigation itself is a multi-step tool loop,
which is the first capability a small quantized model loses under long input. So
the documents that most need help were the ones where the loop broke down first.

Three failures, three modules:

| Failure | Module |
| --- | --- |
| A 50,000-char `read_file` result is ~40% of a 32K window in one call | `utils/context_budget.py` (+ the sandbox tools and `ToolOutputBudgetMiddleware`) |
| A scanned PDF converts "successfully" to a near-empty file | `extraction.py` (detect), `ocr.py` (read it anyway) |
| The model has to navigate 200 pages itself | `chunking.py` + `analysis.py`, surfaced as the `analyze_document` tool |

## The modules

- **`extraction.py`** — page anchors (`<!-- page: 12 -->`, emitted by
  `utils/file_conversion.py` from pymupdf4llm's `page_chunks=True`) and
  `assess_extraction`, which turns "did the conversion work?" into a number:
  characters per page. Anchors are excluded from that character count, so a scan
  of 200 blank pages does not look like 4KB of content.
- **`chunking.py`** — splits on structure (heading → page anchor → blank line →
  line break), never mid-sentence if it can help it, with a small overlap. Size
  comes from `chunk_chars_for(budget)`; every chunk carries line range, start
  page and enclosing heading so an answer can cite it.
- **`ocr.py`** — renders pages with pymupdf and transcribes each one on its own
  with a vision model. **Transcription never summarises** (see
  `TRANSCRIBE_PROMPT`): a model asked to summarise while reading is a model
  choosing what to drop before anyone has seen the document. A failed page
  leaves `FAILED_PAGE_MARKER` in place so the gap is visible. The transcript is
  cached as `<name>.ocr.md`; an all-failed run is deliberately **not** cached,
  which would make the failure permanent.
- **`selection.py`** — chooses the parts from the outline before the map stage
  (FORK.md §25). One line per part with its headings, in pieces of at most one
  map call, and a reply that is read for part numbers only. The tool asks
  for it when `documents.choose_parts` is on and the call names no `start_part`;
  `analyze_document_text` reads everything unless told otherwise, which is what
  `drift_eval` measures.
- **`analysis.py`** — map (one chunk per call, `NOTHING_RELEVANT` sentinel for
  the rest) then reduce. The reduce is **hierarchical**: notes that outgrow the
  window are merged in rounds, otherwise a long document just moves the overflow
  from the map stage to the reduce stage. `AnalysisResult.coverage_line()` states
  what was actually read — unread and unreadable parts are always said out loud.
  It reports **pages**, not just part counts, and a read stopped by `max_chunks`
  hands back the `start_part` to resume from. That cap binds on the small
  windows this module exists for and never fires on a cloud one, which is why
  the prefix was invisible. `notes_truncated` carries the same honesty to the
  reduce stage: notes dropped after the last merge round were read but are not
  in the answer.

- **`formats.py`** — books that are not PDFs (roadmap item 33, FORK.md §45):
  `estimate_extent` sizes text-like, HTML, EPUB and zip uploads from the byte
  count or the zip listing for the uploads prompt, and `read_container_text`
  gives `analyze_document` Markdown for HTML/EPUB and a zip's text/HTML members.

## Rules that are load-bearing

- **Size an upload without parsing it; bound an archive before opening it.**
  Upload conversion is off by default because it runs parsers on the host, so the
  routing estimate must not need one. Archive limits are checked against the zip
  listing first, and a zip never reaches MarkItDown's unbounded `ZipConverter`.
  HTML/EPUB stay out of `CONVERTIBLE_EXTENSIONS` (project documents would stop
  reading HTML with auto-convert off) and are converted in memory, never into a
  companion beside the upload.

- **A configured limit is a ceiling, never a floor.** `clamp_to_context` only
  lowers. An unknown window (`resolve_context_budget` returns `None`) leaves
  today's behaviour byte-identical, and an explicit `0` ("no limit") is never
  turned back on.
- **Transcribe and summarise are separate passes.** Folding them together is the
  cheaper implementation and the one that silently loses content.
- **Coverage is reported, not implied.** Every path that reads less than the
  whole document says so in the string the agent gets back — in page numbers a
  reader can check against the document, and with the `start_part` that
  continues the read. A cap that silently returns a prefix answers a different
  question than the one asked.
- **A choice of parts is never silent, and an empty one widens.** The coverage
  line names the parts that were skipped and how to read them all. When nothing
  came from the chosen parts, the same call reads the rest. Whatever the model
  replies that is not a plain list of parts means "read everything".
- **The extent an agent is shown must be the extent it will pay for.** The
  size beside an upload is the file on disk; for a PDF that is the compressed
  document, understating a linear read by an order of magnitude. The uploads
  prompt states the extracted characters, pages and approximate tokens, and
  past `documents.large_document_chars` it routes to `analyze_document`
  instead of leaving the agent to find out by exhausting its window.
- **OCR never runs on its own.** Only when a text layer is missing *and* the
  agent called `analyze_document` on that file. Enabling it cannot start
  spending vision calls by itself.

## Wiring

- `analyze_document` (`tools/builtins/analyze_document_tool.py`) is registered in
  `tools/tools.py` alongside `list_uploaded_files`, gated on `documents.enabled`.
  It resolves the upload, converts, checks quality, routes a scan through OCR,
  runs the map-reduce, writes per-part notes to
  `/mnt/user-data/outputs/document-analysis/`, and returns a bounded answer.
- `uploads_middleware._document_signals` reads the quality once per file and
  derives both signals from it: `extraction_warning` for a scan, and
  `document_extent` / `document_is_large` for a text document too big to read
  linearly. Both announce themselves in `<current_uploads>` and point at the
  tool — a scan at OCR, a large document at the map-reduce.
- Config lives in `config/documents_config.py` (`documents:` in
  `config.example.yaml`).

Drift: a unit test cannot see the failure where the run completes but answers
a different question than the one asked. `backend/scripts/benchmark/drift_eval/`
measures that end to end against facts planted at known pages
(`make drift-eval`); its `--no-follow-resumption` flag reproduces the silent
prefix read this module used to return.

Tests: `backend/tests/test_document_*.py`, `test_analyze_document_tool.py`,
`test_context_budget.py`, `test_context_aware_tool_output.py` and
`test_bench_drift_eval.py` (the drift harness itself).
