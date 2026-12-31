# Host tool-output publication

Host and sandbox outputs share a filename helper whose fixed-length SHA-256
suffix hashes the raw call ID and UTF-8 content with an explicit ID-length
boundary. Repeating the same call ID and content reuses one path; changed content
or distinct raw IDs use distinct paths, including missing IDs and IDs that would
collide after sanitization. Provider IDs never appear directly in filenames.

For host storage and non-mounted sandboxes, filename hashing stays inside the
write failure boundary. Invalid UTF-8 text or call IDs return `None` before
file publication, allowing the tool wrappers to use the configured inline fallback.

`_externalize` and blob recovery create a unique sibling `.tool-output-*.tmp`
with exclusive creation and mode `0o600`. On POSIX, only the owner gets read
and write permission, even with a permissive umask. The process umask can
restrict this further. Both the directory descriptor and path fallback use
the same opener. Windows access is governed by the filesystem ACL.

Fork: a mounted container sandbox reads these files under its own user id (the
AIO image's uid 1000, while the Docker stack's Gateway writes as root), so an
owner-only file would be one the agent is told to `read_file` and cannot open.
`_let_sandbox_read` therefore adds the group and other read bits to the staging
descriptor before publication and before a blob restore replaces the file. It
uses the provider's own flags, the rule uploads follow
(`uses_thread_data_mounts` and `needs_upload_permission_adjustment`), or the
bound `aio` provider when none was constructed yet. The local provider, remote
sandboxes and callers without a sandbox keep `0o600`. The change is bound to the
descriptor the writer created, so it never follows a link the sandbox planted.
Pinned by `test_a_mounted_sandbox_can_read_saved_and_restored_output`.

Initial publication uses `newline=""` so the file holds exactly the bytes of
the stamped blob ref on every platform. Windows text mode would write CRLF,
and restore discards a file whose size or digest does not match. Blob recovery
writes in binary mode, flushes, fsyncs and closes the file before replacement.
Digest-matching local files are reused without changing their permissions.

The writer closes its file before atomically replacing the deterministic final
path. Concurrent publishers of identical output can safely reuse that path;
different output retains its own path. Ownership starts only after exclusive
creation succeeds: a collision or creation failure must not remove another
writer's pending file. An observed `OSError` or `UnicodeEncodeError` cleans only
this invocation's temp and leaves previously published content intact.

When blob storage is enabled, blob publication follows host publication. If the
blob encoding or write fails, that message uses the safety-limited inline fallback and does
not advertise the host path. It also must not unlink the deterministic final
path: a concurrent publisher may already have replaced it and durably
checkpointed that content. Remove published files only as part of inactive
thread-data maintenance.

## Sandbox-owned storage directory

A mounted sandbox can replace `outputs` or `outputs/<storage_subdir>` with a
symlink to any path on the Gateway host. On POSIX, `_StorageDir` opens both
directory levels with `O_NOFOLLOW` and names every file relative to that
descriptor, so a link planted after the check cannot redirect the operation.
The handle is search-only (`O_PATH` on Linux, `O_SEARCH` on macOS), so an
outputs directory with write and search permission but no read permission
(mode `0300`) still works, as it does for path-based writes.

- Publication: a refused link makes `_externalize` return `None` (inline
  fallback).
- Recovery: the restore path stays anchored at the thread's own outputs path
  and is never resolved through links. One handle covers inspection, the
  restored write and mismatch cleanup, so a link swapped in while the blob is
  read redirects none of them. A refused directory skips recovery. A link at
  the output file itself is never read; the restored file replaces the link.
  The output name is learnable, so the file is opened with `O_NONBLOCK` and
  read only if it is a regular file. A named pipe planted there does not
  block recovery; it is replaced like a file with the wrong bytes.

Windows has no `dir_fd` support. It refuses links and junctions by path at each
level before creating or using anything below it, which leaves a check-to-use
window there.

## Structured tool results

Standard `type=text` and `type=input_text` blocks (and legacy untyped
`{"text": ...}` dicts) are budgeted into the replacement text. Provider text
blocks (`type=text-plain` documents and `type=output_text`) also count toward
the total budget: short ones stay intact alongside budgeted ordinary text only
when the remaining text still crosses the same thresholds and the combined
output stays within budget, and otherwise all provider text blocks join the
budget together (the first carrier holds the budgeted text with its block type
and metadata, and later carriers with metadata stay in place with empty text).
Media, reasoning and unknown blocks retain their payload and any `text` field.

`type=json` payloads count toward the configured text budget, including results
that also carry media or other non-text blocks. Externalization saves the full
text/JSON rendering and replaces that portion with a synopsis; other blocks stay
in the result for providers that support them. Historical results use the same
configured fallback. Disabled budgets, raised limits and tool exemptions apply
before provider normalization. Pure text/media results without JSON retain their
existing pass-through behavior. On the model-facing copy, non-Anthropic
adapters receive an inline `text-plain` document as a text block (non-inline
`text-plain` blocks downgrade to a resource placeholder), and any `text` key on
an image block is stripped before the image URL checks with a non-empty string
caption split into a following text block; stored results and providers that
accept the native forms keep the original blocks.

## Bash exit marker

The subagent executor prefers an integer `deerflow_tool_meta.exit_code` stamped
by the tool producer (`source: tool_return`), so command output that prints an
exit marker cannot override the provider's execution result. Older checkpoints
and plain-string providers retain the fallback: a trailing `Exit Code: N` or a
whole-output `Command exited with code N`, then metadata/native status when no
marker exists. A model-visible rewrite of a `bash`/`bash_tool` result keeps the
original trailing marker last for this compatibility path: the preview
re-appends it after the `Access:`
footer, and the storage-unavailable fallback reserves it from `max_chars` like
sandbox truncation. The local marker regex mirrors
`sandbox.tools._BASH_EXIT_MARKER_TAIL_RE` and a test pins them together. The
persisted output is the original bytes; other tools are not rewritten.

## Unclean shutdown

SIGKILL, OOM termination, and host failure bypass exception cleanup and can leave
unique temporary files. There is no automatic stale-temp sweeper. These internal
files are excluded from workspace-change and delivery scans; `keep_recent_writes`
elides model-visible messages and does not prune files.

Remove `.tool-output-*.tmp` leftovers during thread-data maintenance only when all
Gateway processes writing the shared storage are stopped, or when deleting the
corresponding inactive thread's data. Age alone cannot prove a writer is dead,
especially across workers or shared mounts, so publication must not delete other
writers' files based on a TTL.

## Old results as pointers

Fork (roadmap item 70). `ToolResultMaskingMiddleware` rewrites the request copy
only: on a known window below `tool_output.masking.max_window_tokens`, the text
of an old tool result becomes one line with the tool, its main argument, the
size and the file to open. `tool_result_masking.py` holds the decision and does
no I/O, because compaction asks the same plan before its trigger (`expected_view`):
history that masking keeps out of the request must not start a summary. It does
once the stored text needs about 16 summary chunks: a pass that reaches its
limit of 64 keeps the history, and could then never compact it.

- **When.** A turn is one AIMessage with tool calls. The boundary moves when
  `keep_turns + step_turns` turns are visible, or when the visible results fill
  more than `VISIBLE_RESULTS_SHARE` of the prompt space; then it frees half of
  that. The newest two turns stay, or only the newest when the two fill twice
  that share. The boundary is replayed from the message list, never stored, so
  between two moves the masked prefix is byte for byte the same and a prompt
  cache keeps it. The files that the work names, and the results fetched again,
  are therefore read at the turn of the last move, not at the newest one.
- **What stays.** Everything after the last AIMessage, errors, short results,
  results with non-text blocks, skill files, results another guard replaced, the
  tools in `NEVER_MASKED_TOOLS` and the newest maskable result about a file that
  the user's latest message or the turn of the last move names. A new tool whose
  result carries the user's words, an approval or a report that exists nowhere
  else belongs in that set.
- **Fetched again.** When a call returns the text of a result that was masked at
  that moment, the new copy stays: up to `READ_FILE_SHARE` of the prompt space,
  the newest first, taken from the room of the other results. Otherwise a file
  the work keeps coming back to is read every few turns, and
  `LoopDetectionMiddleware` ends the run at the fifth equal read.
- **The file exists.** Looked up on every call, in this order: the output the
  budget middleware saved, the file a `read_file` call read, a copy saved now
  through `_externalize` / `_externalize_to_sandbox`. If none works, the result
  stays. A remote sandbox gets a copy instead of the read file's own path. One
  listing per run says which copies are there, a sandbox that fails to save one
  is not asked again in that model call, and none is started for this: until the
  run holds its sandbox the request carries every result and `expected_view`
  counts every result.
- **Neighbours.** `ContextWindowGuardMiddleware` replaces pointers last.
  `artifacts_out_of_view` counts a masked result as in view. The transform trail
  records `masked`. Read marks and receipts live in state and are untouched.

## Model-bound write elision

`wrap_model_call` can elide successful `write_file` content only in model
requests after a later successful same-path `read_file`, `write_file`, or
`str_replace` (#5328); disk remains the reference. The optimization is disabled
by default because applying it after a later action rewrites an earlier request
prefix and reduces provider prompt-cache reuse (#7319). Explicitly enable
`elide_superseded_writes` to accept that trade-off. `keep_recent_writes`
preserves the newest writes. Use the shared `tool_call_args` helpers
(`pair_tool_call_results` and argument rewriting). Controls:
`elide_superseded_writes` and `superseded_write_min_chars`.

The placeholder is framework-owned text that the model can see in its own
history, so it can be imitated. `write_file` therefore rejects a payload that
*is* the placeholder rendered from `WRITE_ELISION_PLACEHOLDER_TEMPLATE`
(`constants.py`), allowing only surrounding whitespace, instead of writing a
deliverable that is ~200 bytes of placeholder (#7319). The match is
whole-payload on purpose: a substring guard would block legitimate edits to
this repository, whose `constants.py` and docs quote the template verbatim.
Rendering and rejection derive from that one constant so they cannot drift.
The character count must be an ASCII non-negative integer. A document beginning
with the same prefix, including a quoted placeholder followed by more content,
is allowed.

Both sync and async `write_file` calls reject the placeholder before sandbox
initialization, including when the sandbox provider is unavailable.

This rejection applies only to `write_file`; `str_replace` does not validate
`new_str` against the placeholder template.
