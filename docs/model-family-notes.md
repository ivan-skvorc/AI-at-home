# What each model family is told, and why

A CAD design run tells its model at most one short note for the model's family
(`FAMILY_NOTES` in the cad-design extension's `notes.py`; the mechanism is
[model-aware-skills.md](model-aware-skills.md)). This page keeps the evidence behind each
note, the reasons for the families without one, and the settings that looked more useful than
wording. It was collected on 2026-12-31 from vendor documentation, issue trackers and
published tests. **No note has been measured on a design run yet**; `make cad-bench` does that.

Drafts of the same notes for ordinary chats are in
[`backend/scripts/benchmark/agent_bench/notes/`](../backend/scripts/benchmark/agent_bench/notes/),
reworded for everyday work. **None is active**: no chat is told any of them. A note is added to
the chat prompt only after it has won a comparison with `make agent-bench MODEL=... NOTE=...`
([how that is decided](../backend/scripts/benchmark/agent_bench/README.md#prompt-notes)).

"Vendor" means that the vendor's own page describes the behaviour and the remedy. "Weak" means
one author, search results only, or a neighbouring version.

| Family | Told | Evidence |
| --- | --- | --- |
| `claude-opus` | Keep working in the turn while a check fails or something asked for is not done; an announced step, an offer or an idle question does not end it | Vendor: [Opus 5.5 guide](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-5), *Unattended agentic runs*; [Opus 5.6 guide](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-6), *Reduce unnecessary check-ins*. No line asks it to verify more: the vendor says that causes over-verification |
| `gpt-sol` | The same, for a partial pass, a plan or a suggested next step | Vendor: [GPT-6.2 guide](https://developers.openai.com/api/docs/guides/latest-model/gpt-6.2-astra.md), *Task completion* |
| `gpt-astra` | Take the likeliest reading of an unclear change, say so, and build it in this turn; close for a reader who saw none of the run | Vendor: the 6.2 guide and the [GPT-6.3 guide](https://developers.openai.com/api/docs/guides/latest-model/gpt-6.3-astra.md) |
| `kimi` | On a later turn change only what was asked and what a failing check forces | Vendor: Moonshot names the habit of doing more than asked for K3 |
| `grok` | Keep working without asking, and make the announced call in the same message | Weak: xAI's own coding agent carries this rule in its prompt ([grok-build](https://github.com/xai-org/grok-build)), but no page says that 4.7 or 4.3 has the fault |
| `gpt-oss` | There is no `apply_patch`, `container.exec` or `repo_browser` here | Weak: several reports of calls to the tools it was trained with |
| `gemma` | A call typed in the text does not run | Weak: one report of a partial gain. The first note to drop if the bench shows nothing |
| `qwen` | Nothing | The fault is well documented: it announces a step and ends the turn. The only published test of a note against it failed 20 of 20 times ([warp#12909](https://github.com/warpdotdev/warp/issues/12909)). See *What should help more* |
| `nemotron` | Nothing | It repeats calls, but the one measured prompt change brought no gain, and the loop detector already warns and stops |
| `muse-glimmer` | Nothing | The brief already follows [Meta's prompting page](https://dev.meta.ai/docs/muse-glimmer/prompting.md), and in one tester's runs added rules made it worse |
| `deepseek` | Nothing | No source for a fault in the builds served now that a note could fix |

## What should help more

These are settings and harness behaviour, for every chat and not only for design runs. They are
[roadmap item 81](../roadmap.md#81-each-model-family-runs-with-its-vendors-settings).

- **One automatic "Continue" (built 2027-01-01, not measured here).** When a reply announces a
  step and makes no call, sending "Continue" once restarts Qwen and Gemma. It needs a guard:
  after a real final answer it started work nobody asked for, 12 of 12 times. A look at the last
  sentence (it starts with "Let me", "Now" or "I'll", is no question and does not address the
  user) caught 11 of 12 stops with no false hit on 8 final answers, in the same published test:
  one tester, one session, one Qwen3.8-27B. `AnnouncedStepMiddleware` does this for local models
  (`harness_guard.continue_announced_step`), with a narrower rule: the announcement must also
  name work, such as "run", "read" or "fix", nothing in the reply may ask or address the user, and
  "I'll" counts only after a tool call. It reads English only.
- **Sampling (built 2027-01-01, not measured).** `scripts/sync-ollama-models.py` wrote temperature
  0.7 for every Ollama model. It now writes what the model states, else the vendor's values for
  its family (`FAMILY_TUNING` in the script, a source on each row). Google recommends 1.0 with
  `top_p` 0.95 and `top_k` 64 for Gemma 4, Meta the same for Muse Glimmer, and NVIDIA 1.0 with
  0.95 for Nemotron 3.5.
- **Effort (built 2027-01-01, not measured).** A local model with effort levels now runs at the
  level of the chat's mode instead of at its own default. For Muse Glimmer that default is the
  highest level, and it shares the 8,192 output tokens with the answer. Meta advises high for
  long tool loops and medium for general agent work. Both are described in
  [FORK.md §1](../FORK.md#1-auto-synced-ollama-models-in-configyaml).
- **Room for the answer.** `max_tokens` is 8,192 on the two direct DeepSeek entries and
  `num_predict` 8,192 on every synced one. Thinking counts toward both, so a long file write can
  be cut off.
- **Reasoning between tool calls.** Grok, Kimi and DeepSeek lose quality, or refuse the
  request, when their reasoning does not come back with the tool result. The direct Moonshot
  and DeepSeek entries send it; the OpenRouter entries of the same models use plain
  `ChatOpenAI` and do not.

## Changing a note

Give a reason that can be checked, and add it here. A note stays under 320 characters, in the
positive form, and says nothing the brief or `SKILL.md` already says. It must stay the same for
a whole run: Claude Opus 5.6 can refuse a request whose system prompt changed in the middle of a
conversation.
