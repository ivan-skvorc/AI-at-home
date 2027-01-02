# Subagents: fork notes

Reference detail for [AGENTS.md](AGENTS.md), which holds the rules. Each
feature's rationale is in the FORK.md section named beside it.

## Which model a delegation runs on (FORK.md §3, §15, §22)

`routing.py::choose_subagent_model` returns the model together with what chose it
(`source`, and the `rule` when routing did). The order is in its docstring and is
pinned by `tests/test_model_routing.py::TestOrderOfPrecedence`. Three things
around it are easy to break:

- **The thread's table and the schema default.** With an all-kinds choice, the lead
  agent makes that model the default of `model_name` in the run's tool schema, and
  LangChain sends a default on every call that omits the argument. So a
  `model_name` equal to the chat's choice is reported as the chat's, and a run with
  a table (`subagent_models`) gets no such default, or each kind in the table would
  be called with another model and refused.
- **A kind's model in Settings belongs to the built-in definition only**
  (`config/subagent_model_settings.py`, read by `registry.get_subagent_config`). An
  install's own agent under the same name never gets it.
- **A stored name can outlive its model.** The chat's entry for a kind and the
  kind's own model are skipped with a warning then, and `config_model` puts
  `inherit` back, because the executor would read the stale name again.

`task(model=...)` pins one delegation to a named configured model, for a
Democracy panel or a genuinely model-specific specialist. It is the first step on
purpose: the chat's choice or the routing policy (FORK.md §15) winning would run
several panelists on one model while the run reports N independent opinions.

An unknown name **fails that delegation** (`resolve_requested_subagent_model`)
instead of falling back to the inherited model, because a silent substitution is
undetectable in the output, while a failed delegation leaves the rest of the
panel intact. A caller with no readable model catalog cannot adjudicate the name
and accepts it as given.

Upstream's `model_name` and the run context's `subagent_model_name` and
`subagent_models` are authorized by `deerflow.models.selection` like `model=`; a
kind's own model is the operator's choice and is not.

Pinned by `tests/test_democracy_panel.py::TestPerCallModel`; routing by
`tests/test_model_routing.py`.

## One second attempt when a check failed (FORK.md §60)

`escalation.py` decides and words it; `task_tool.py` runs it. `_delegate_task` returns a
`_SecondAttempt` instead of a result, and `task_tool` comes back with it as `retry_of`.
What a later change can break without an error:

- **`recorded_failure` is no verdict.** `acceptance_checks.py` sets it on a `tests_passed`
  leaf when the newest matching run shows a failure, also where the leaf stays unverified
  (the container's shared shell, a failing `cd repo && make test`). Only
  `escalation.py::failed_checks` reads it, and the stored verdict drops it. Nothing may
  mark a criterion as met or as failed from it.
- **One task, one end.** The first attempt emits no `task_completed`, and a second one
  that does not finish emits no end either: its caller then ends the task with the first
  result. Two ends would store two `subagent.end` rows. That result ends with a note when
  the second attempt ran, because its work may have changed the files since.
- **The card merges steps by `message_index` and replaces its token total.** So the second
  attempt starts both where the first one stopped. The journal gets each attempt's own
  records, never the sum.
- **The second attempt needs a gate of its own** (`RunInputControl.renew_child`). The
  executor closes the first gate after its result is visible, which would end input
  delivery in the middle of the second attempt. The result id stays, because a pending
  result may carry it.
- **Every refusal and every error keeps the first result.** In particular
  `second_attempt_refusal` keeps a chat on a local model away from hosted ones. A new
  way to choose or to run a model needs a case in
  `tests/test_task_tool_core_logic.py::test_a_chat_on_a_local_model_never_gets_a_hosted_second_attempt`.

## GPU residency for local models (`local_residency.py`, FORK.md §34)

`max_running` is chosen at startup and cannot know which model a dispatch will
use; for a local model the card is the real ceiling. The reservation is acquired
inside the capacity slot in `SubagentExecutor._aexecute`, so every holder of a
reservation is already running and a release is always pending.

There are two limits, both real and not collapsible into one: one resident model
serves `ollama.num_parallel` callers (Ollama never loads a second copy), and
distinct models are bounded by a VRAM ledger. Admission is strict FIFO, because
skipping a waiting large model starves it. A model larger than the card is
charged the whole card, so it runs alone rather than never. Anything the plan
lacks numbers for is ungated rather than guessed.

The subagent's time limit starts after this wait, like after the wait for a
process slot. Whoever waits for a subagent therefore adds
`configured_local_residency_wait_seconds(model, gate)` to its own patience: the
task tool's poll budget and the executor's synchronous backstop both do.

Pinned by `tests/test_subagent_local_residency.py`.

## Double Plus Ultracode suspends run limits (FORK.md §44)

Context `mode` `double_ultracode` (`run_limits_suspended`, in
`config/run_limit_overrides.py`) makes `LoopDetectionMiddleware` and the token
budget skip their hard stops. `task` subagents inherit the mode with no turn or
time limit: the task tool sets the child's timeout to unlimited and passes
`limits_suspended` to `SubagentExecutor`, which writes the mode into the child's
context, lifts its recursion limit and leaves `max_turns` out of the middleware
build, so `FinalTurnMiddleware` never asks that child for its report. Pinned by
`tests/test_ultracode_mode.py`, `tests/test_subagent_final_turn.py` and the
limit-middleware tests.
