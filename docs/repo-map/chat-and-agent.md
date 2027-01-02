# Chat and the agent loop

```mermaid
flowchart LR
  subgraph chat [Chat with the agent]
    chatPage["/workspace/chats/[thread_id]"]
  end
  subgraph hist [Conversation history and scroll-back]
    histApi["POST /api/threads/{id}/history"]
  end
  subgraph mode [Per-conversation model and mode]
    modeHook["use-thread-workflow-memory.ts"]
  end
  subgraph conc [Concurrent chats]
    slots["live-chat-slots.ts"]
  end
  subgraph gasl [Gaslight mode]
    versions["message-version-switcher.tsx"]
  end
  subgraph suba [Delegate to subagents]
    taskTool["task tool"]
  end
  subgraph workers [Background workers]
    workerPanel["worker-thread-panel.tsx"]
    workerTool["start_background_task tool"]
  end
  subgraph demo [Democracy panels]
    demoPage["/workspace/democracy/new"]
  end
  subgraph ultra [Plus Ultracode]
    ultraMode["composer mode: ultracode"]
  end
  subgraph mem [Long-term memory]
    memSettings["Settings: Memory"]
  end
  subgraph sugg [Follow-up suggestions and prompt polish]
    suggApi["POST /api/threads/{id}/suggestions"]
  end
  subgraph sysp [Editable system prompt]
    syspPage["Settings: System prompt"]
  end
  subgraph win [No request bigger than the window]
    guard["context_window_guard_middleware.py"]
    masking["tool_result_masking_middleware.py"]
  end
  subgraph net [Internet switch]
    globe["composer globe"]
  end
  subgraph hitl [Clarifications and tool approvals]
    approvals["tool-approvals API"]
  end
  subgraph goal [Session goals and todos]
    goalStatus["goal-status.tsx"]
  end
  subgraph guardrails [Guardrails and safety checks]
    guardMw["guardrails/middleware.py"]
  end
  subgraph refs [Mentions and conversation references]
    sidecar["sidecar-panel.tsx"]
  end
  subgraph gates [Coding gates]
    harnessGuard["harness_guard_middleware.py"]
    editCheck["edit_check_middleware.py"]
  end
  subgraph devmon [Deviation monitor]
    devmonButton["composer compass + status bar"]
  end
  subgraph comp [Companion apps on the welcome screen]
    welcome["welcome.tsx"]
  end
  inputBox[["input-box.tsx"]]
  runContext[["core/threads/run-context.ts"]]
  threadsHooks[["core/threads/hooks.ts"]]
  leadAgent[["lead_agent/agent.py (ALL)"]]
  worker[["runtime/runs/worker.py"]]
  taskToolPy[["tools/builtins/task_tool.py"]]
  servicesPy[["gateway/services.py (ALL)"]]
  llm{{"LLM providers"}}
  runDb[("runs + run_events tables")]
  coordDb[("coordination tables")]
  checkpoints[("LangGraph checkpoints")]
  memStore[("memory store")]
  chat --> inputBox
  mode --> inputBox
  net --> inputBox
  sugg --> inputBox
  ultra --> inputBox
  devmon --> inputBox
  mode --> runContext
  net --> runContext
  demo --> runContext
  ultra --> runContext
  chat --> threadsHooks
  devmon --> threadsHooks
  conc --> threadsHooks
  hist --> threadsHooks
  chat --> servicesPy
  net --> servicesPy
  devmon --> servicesPy
  demo --> servicesPy
  servicesPy --> worker
  worker --> leadAgent
  suba --> taskToolPy
  workerTool --> worker
  workerPanel --> coordDb
  workerTool --> coordDb
  refs --> workers
  gasl --> workers
  demo --> taskToolPy
  net --> taskToolPy
  leadAgent --> llm
  worker --> runDb
  hist --> runDb
  mode --> runDb
  hist --> checkpoints
  gasl --> checkpoints
  mem --> memStore
  sysp --> leadAgent
  win --> leadAgent
  guardrails --> leadAgent
  gates --> leadAgent
  devmon --> leadAgent
  devmon --> llm
  hitl --> worker
  goal --> worker
  refs --> chat
```

### Chat with the agent
What: send a message to the lead agent and stream its reply, reasoning, tool calls and run status into the conversation.
Entry points: /workspace/chats/[thread_id], POST /api/threads/{thread_id}/runs/stream, POST /api/runs/stream
Files: frontend/src/app/workspace/chats/**, frontend/src/components/workspace/chats/chat-box.tsx, frontend/src/components/workspace/input-box.tsx, frontend/src/components/workspace/messages/**, frontend/src/core/threads/hooks.ts, frontend/src/core/messages/**, frontend/src/core/streamdown/**, backend/app/gateway/routers/thread_runs.py, backend/app/gateway/routers/runs.py, backend/app/gateway/services.py, backend/packages/harness/deerflow/runtime/runs/**, backend/packages/harness/deerflow/runtime/stream_bridge/**, backend/packages/harness/deerflow/agents/middlewares/**, backend/packages/harness/deerflow/agents/lead_agent/agent.py, frontend/src/components/workspace/header-overflow.tsx
Data: reads/writes the runs and run_events tables, LangGraph checkpoints, threads_meta
External: LLM providers (via backend/packages/harness/deerflow/models/factory.py)
Tests: backend/tests/test_thread_runs_page.py, backend/tests/test_run_worker_delivery.py, backend/tests/test_stream_bridge.py, backend/tests/test_client_e2e.py, frontend/tests/e2e/chat.spec.ts, frontend/tests/unit/components/workspace/messages/message-list-item.dom.test.tsx, frontend/tests/e2e/phone-layout.spec.ts

### Conversation history and scroll-back
What: reopen a conversation and scroll back through all of it, including after a Gateway restart; unread markers follow thread activity.
Entry points: POST /api/threads/{thread_id}/history, GET /api/thread-activity, sidebar chat list
Files: backend/app/gateway/routers/threads.py, backend/app/gateway/routers/thread_activity.py, backend/app/gateway/checkpoint_lineage.py, backend/app/gateway/checkpoint_retention.py, backend/packages/harness/deerflow/runtime/events/**, backend/packages/harness/deerflow/runtime/checkpointer/**, backend/packages/harness/deerflow/config/run_events_config.py, frontend/src/components/workspace/messages/virtual-message-list.tsx, frontend/src/core/threads/message-order.ts, frontend/src/core/threads/activity.ts
Data: reads run_events (db backend by default), checkpoints, thread_read_markers and thread_read_versions tables
External: none
Tests: backend/tests/test_run_history_durability.py, backend/tests/test_run_event_store.py, backend/tests/test_thread_activity_router.py, backend/tests/test_checkpoint_lineage.py, frontend/tests/e2e/thread-history.spec.ts, frontend/tests/unit/components/workspace/messages/virtual-message-list.test.ts

### Per-conversation model and mode
What: every conversation keeps its own model, subagent model (one for all kinds or one per kind), composer mode (flash, thinking, pro, ultra) and reasoning effort, recorded on the thread, including after an edit; a conversation an extension started shows the model its run used (RunResponse.model_name).
Entry points: composer model picker and mode menu, PATCH /api/threads/{thread_id}, PATCH /api/v1/auth/preferences
Files: frontend/src/components/workspace/chats/use-thread-workflow-memory.ts, frontend/src/components/workspace/chats/chat-instance.tsx, frontend/src/app/workspace/agents/[agent_name]/chats/[thread_id]/page.tsx, backend/app/gateway/routers/thread_runs.py, frontend/src/components/workspace/chats/use-chat-mode.ts, frontend/src/core/threads/thread-workflow.ts, frontend/src/core/threads/run-context.ts, frontend/src/core/models/control.ts, frontend/src/core/settings/user-preferences.ts, frontend/src/components/workspace/mode-hover-guide.tsx, backend/app/gateway/routers/user_preferences.py, backend/packages/harness/deerflow/models/selection.py, backend/packages/harness/deerflow/persistence/thread_meta/base.py
Data: threads_meta (deerflow_workflow metadata), user preferences
External: none
Tests: backend/tests/test_thread_workflow_metadata.py, backend/tests/test_user_preferences.py, backend/tests/test_model_selection.py, backend/tests/test_thread_runs_page.py, frontend/tests/unit/core/threads/thread-workflow.test.ts, frontend/tests/unit/components/chats/thread-workflow-memory.dom.test.tsx, frontend/tests/unit/core/settings/thread-context-isolation.dom.test.ts, frontend/tests/e2e/thread-workflow-memory.spec.ts, frontend/tests/e2e/child-thread-model.spec.ts

### Concurrent chats
What: a chat you leave keeps streaming in the background (live chat slots) and two conversations can run at once, while two runs in one thread still serialize.
Entry points: switching conversations mid-answer, POST /api/threads/{thread_id}/runs/stream
Files: frontend/src/core/threads/live-chat-slots.ts, frontend/src/core/threads/live-chat-slots-context.tsx, frontend/src/components/workspace/chats/chat-providers.tsx, frontend/src/components/workspace/chats/keep-alive-chat-viewport.tsx, frontend/src/components/workspace/chats/chat-instance.tsx, backend/app/gateway/run_models.py, backend/packages/harness/deerflow/runtime/runs/worker.py, backend/packages/harness/deerflow/runtime/cancellation.py
Data: runs table (one active run per thread)
External: none
Tests: backend/tests/test_concurrent_thread_runs.py, frontend/tests/unit/core/threads/live-chat-slots.test.ts, frontend/tests/unit/core/threads/live-chat-slots-busy.dom.test.tsx, frontend/tests/unit/core/threads/run-disconnect.test.ts, frontend/tests/e2e/concurrent-chats.spec.ts

### Gaslight mode
What: edit either half of a turn; an edited user message replays from there, an edited answer becomes what the assistant said, and both versions stay behind a version switcher; a mention of a worker keeps pointing at that worker in the edited message.
Entry points: message edit button, POST /api/threads/{thread_id}/branches, POST /api/threads/{thread_id}/runs/edit-regenerate/prepare
Files: frontend/src/components/workspace/messages/message-version-switcher.tsx, frontend/src/components/workspace/chats/use-edit-versions.ts, frontend/src/core/threads/edit-versions.ts, frontend/src/core/threads/pending-edit-send.ts, frontend/src/core/threads/thread-branch-tree.ts, backend/app/gateway/edit_version_family.py, backend/app/gateway/history_seed.py, backend/app/gateway/routers/threads.py, backend/app/gateway/mention_edits.py, backend/app/gateway/worker_reference_edits.py
Data: branch threads in threads_meta, seeded run_events, checkpoints
External: none
Tests: backend/tests/test_threads_router.py, frontend/tests/unit/core/threads/edit-version-answer.dom.test.tsx, frontend/tests/e2e/edit-message-versions.spec.ts, backend/tests/test_thread_regenerate_prepare.py

### Delegate to subagents
What: the lead agent hands subtasks to subagents (task tool, batches, external ACP agents) of six built-in kinds (general-purpose, bash, and the read-only reader and planner, a reviewer without write tools and a coder, which yield their names to an install's own definitions); a chat can name one model for all kinds or one per kind, and Settings one per built-in kind, local dispatch only runs as many as the GPU can hold, and acceptance criteria are judged in code, including on a plugin tool's own recorded answer (tool_result), never on files the subagent could write. The shipped config allows 6 at once and 18 per run (upstream 3 and 6), raised on update by config migration 83. An admin can name a second model per built-in kind, which tries a task once more when one of its decidable acceptance criteria failed (off by default).
Entry points: task and batch_task tools, Settings: Subagents, GET /api/threads/{thread_id}/subagent-batches, /api/subagents, PUT /api/subagents/{name}/model, the composer's Subagent button
Files: backend/packages/harness/deerflow/subagents/**, backend/packages/harness/deerflow/tools/builtins/task_tool.py, backend/packages/harness/deerflow/tools/builtins/batch_task_tool.py, backend/packages/harness/deerflow/tools/builtins/invoke_acp_agent_tool.py, backend/app/subagent_batches/**, backend/app/gateway/routers/subagents.py, backend/app/gateway/routers/subagent_batches.py, frontend/src/components/workspace/messages/subtask-card.tsx, frontend/src/components/workspace/thread-subagent-batches.tsx, frontend/src/core/tasks/**, frontend/src/components/workspace/settings/subagent-settings-page.tsx, backend/packages/harness/deerflow/config/subagent_model_settings.py, frontend/src/components/workspace/composer-subagent-models.tsx, frontend/src/core/subagents/**, backend/packages/harness/deerflow/runtime/runs/input_control.py
Data: subagent_batches and managed_subagents tables, subagent_models in runtime_settings.json (model and escalate_to per kind) and in the thread's deerflow_workflow
External: LLM providers, ACP agents when configured
Tests: backend/tests/test_task_tool_core_logic.py, backend/tests/test_shipped_subagent_kinds.py, backend/tests/test_managed_subagent_registry.py, backend/tests/test_subagents_router.py, backend/tests/test_subagent_executor.py, backend/tests/test_subagent_local_residency.py, backend/tests/test_subagent_batch_service.py, backend/tests/test_invoke_acp_agent_tool.py, backend/tests/test_acceptance_tool_result.py, frontend/tests/unit/components/workspace/messages/subtask-card.dom.test.tsx, frontend/tests/e2e/subagent-dropdown.spec.ts, backend/tests/test_batch_task_tool.py, backend/tests/test_run_input_graph.py, backend/tests/test_acceptance_checks.py, frontend/tests/unit/core/subagents/kind-models.test.ts, frontend/tests/unit/components/workspace/settings/subagent-settings-page.dom.test.tsx, frontend/tests/unit/components/workspace/input-box-fork-controls.dom.test.tsx

### Background workers
What: the agent starts a long-running task in its own conversation and keeps talking to you; the parent conversation is woken when the worker finishes, fails or needs an answer. The worker panel follows, answers, resumes and cancels a worker and lists its files, @ mentions a worker, and an expired authorization is renewed from the panel. A worker is deleted with the conversation that started it. The API can also start a task under a coordinator agent, and a private Feishu chat can start workers.
Entry points: start_background_task, send_task_followup, get_background_task and cancel_background_task tools, /api/coordination/tasks, GET /api/threads/{thread_id}/coordination-tasks, the worker panel
Files: backend/app/gateway/routers/coordination.py, backend/app/gateway/routers/threads.py, backend/app/gateway/coordination_workers.py, backend/app/gateway/coordinator_agent.py, backend/app/gateway/worker_reference_edits.py, backend/packages/harness/deerflow/coordination_runtime.py, backend/packages/harness/deerflow/coordination_references.py, backend/packages/harness/deerflow/persistence/coordination/**, backend/packages/harness/deerflow/tools/builtins/background_task_tool.py, frontend/src/core/coordination/**, frontend/src/components/workspace/coordination/**, frontend/src/components/workspace/chats/chat-instance.tsx
Data: coordination task, execution, input and grant tables; each worker is a thread with its own runs
External: LLM providers, Feishu when a private chat starts the task
Tests: backend/tests/test_coordination_task_repository.py, backend/tests/test_worker_references.py, backend/tests/test_extension_agent_runs.py, frontend/tests/unit/core/coordination/api.test.ts, frontend/tests/unit/core/coordination/references.test.ts, frontend/tests/unit/components/workspace/coordination/worker-panel.dom.test.tsx, frontend/tests/unit/components/workspace/chats/chat-page-worker.dom.test.tsx, frontend/tests/unit/components/workspace/messages/message-list-background-tasks.dom.test.tsx

### Democracy panels
What: pick an organizer and panelists; the organizer researches once, the panel answers and reviews each other anonymously, and the organizer synthesizes one answer that reports the split.
Entry points: /workspace/democracy/new, workspace header Democracy button
Files: frontend/src/app/workspace/democracy/new/page.tsx, frontend/src/components/workspace/democracy-setup.tsx, frontend/src/components/workspace/chats/use-democracy-launch.ts, frontend/src/core/threads/democracy.ts, backend/packages/harness/deerflow/agents/lead_agent/democracy.py, backend/packages/harness/deerflow/tools/builtins/task_tool.py, backend/packages/harness/deerflow/agents/middlewares/input_sanitization_middleware.py
Data: thread context (panel roster)
External: LLM providers (one per panelist)
Tests: backend/tests/test_democracy_panel.py, frontend/tests/unit/core/threads/democracy.test.ts, frontend/tests/e2e/democracy-panel.spec.ts

### Plus Ultracode
What: Plus Ultracode and Double Plus Ultracode composer modes, in which the agent answers by writing an inspectable workflow script that the bundled Script workflows extension runs, the second with the automatic limits lifted.
Entry points: composer mode menu (Plus Ultracode, Double Plus Ultracode), Settings: Subagents: Ultracode limits
Files: backend/extensions/sources/deerflow-extension-workflows/**, examples/deerflow-extension-workflows/**, backend/app/gateway/extension_workspaces.py, backend/packages/harness/deerflow/config/run_limit_overrides.py, backend/packages/harness/deerflow/agents/middlewares/subagent_limit_middleware.py, frontend/src/core/threads/ultracode.ts, frontend/src/components/workspace/settings/ultracode-limits-section.tsx, frontend/src/components/workspace/mode-hover-guide.tsx
Data: workflow runs in the extension store, extension workspaces on disk
External: LLM providers
Tests: backend/tests/test_ultracode_mode.py, backend/tests/test_bundled_workflows_extension.py, backend/tests/test_workflow_plugin.py, frontend/tests/unit/core/threads/ultracode.test.ts, frontend/tests/e2e/ultracode-mode.spec.ts

### Long-term memory
What: the agent learns facts about you and injects them into later runs, off by default and opted into per browser; pluggable backends (DeerMem, mem0, Honcho, OpenViking). An answer built on web, browser or MCP results, on a report of a subagent or on an older chat reaches memory without its text.
Entry points: Settings: Memory, GET/PUT /api/memory, memory tools
Files: backend/packages/harness/deerflow/agents/memory/**, backend/packages/harness/deerflow/agents/middlewares/memory_middleware.py, backend/app/gateway/routers/memory.py, backend/packages/harness/deerflow/config/memory_config.py, frontend/src/core/memory/**, frontend/src/components/workspace/settings/memory-settings-page.tsx, frontend/src/app/api/memory/**, docker/docker-compose.openviking.yaml, backend/packages/harness/deerflow/agents/middlewares/tool_result_sanitization_middleware.py, backend/packages/harness/deerflow/utils/messages.py
Data: memory store (per-user files or the configured backend)
External: LLM providers (extraction), mem0/Honcho/OpenViking when configured
Tests: backend/tests/test_memory_router.py, backend/tests/test_memory_middleware.py, backend/tests/test_lead_agent_memory_toggle.py, frontend/tests/e2e/memory-settings.spec.ts, frontend/tests/unit/app/api/memory-route.test.ts, backend/tests/test_tool_result_sanitization_middleware.py

### Follow-up suggestions and prompt polish
What: an opt-in follow-up on a model you pick, shown as one suggested message in the empty composer (Tab takes it, Esc drops it), and a one-click polish of the prompt you are typing.
Entry points: Settings: Suggestions, POST /api/threads/{thread_id}/suggestions, POST /api/input-polish
Files: backend/app/gateway/routers/suggestions.py, backend/app/gateway/routers/input_polish.py, backend/packages/harness/deerflow/config/suggestions_config.py, backend/packages/harness/deerflow/config/input_polish_config.py, frontend/src/core/suggestions/**, frontend/src/core/input-polish/**, frontend/src/components/workspace/settings/suggestions-settings-page.tsx, backend/packages/harness/deerflow/utils/oneshot_llm.py
Data: auxiliary usage counters
External: LLM providers
Tests: backend/tests/test_suggestions_router.py, backend/tests/test_input_polish_router.py, backend/tests/test_suggestions_model_authorization.py, frontend/tests/e2e/suggestions-settings.spec.ts, frontend/tests/unit/core/suggestions/placeholders.test.ts

### Editable system prompt
What: see the system prompt template in force, edit it and preview it with every placeholder filled in, applied without a restart.
Entry points: Settings: System prompt, GET/PUT /api/system-prompt, POST /api/system-prompt/preview
Files: backend/app/gateway/routers/system_prompt.py, backend/packages/harness/deerflow/agents/lead_agent/system_prompt_store.py, backend/packages/harness/deerflow/agents/lead_agent/prompt.py, frontend/src/components/workspace/settings/system-prompt-settings-page.tsx, frontend/src/core/system-prompt/**
Data: system prompt override file under the runtime home
External: none
Tests: backend/tests/test_system_prompt_store.py, backend/tests/test_system_prompt_router.py, backend/tests/test_lead_agent_prompt.py, frontend/tests/unit/core/system-prompt/api.test.ts

### No request bigger than the window
What: every model call is measured against the serving model's window; on a small or medium window old tool results are sent as a pointer to their file, the oldest tool results are dropped, long histories summarized or compacted (from half the prompt space up to 150,000 tokens, at 32,000 at most when the window is unknown, keeping at most half the trigger), the summary shown whole up to 32,000 characters on a large window, the skills and skill pages read named again after compaction, and tool output budgeted so a local 32K model still answers. The header pill, its menu and the composer ring show the guard's own figure, the request against the room one request has, and what was left out; the ring also breaks the request down by source. A line between the messages says where older ones were summarized or not sent. A model whose window nothing resolves is marked "window unknown".
Entry points: every model call, manual context compaction, the context usage badge and ring
Files: backend/packages/harness/deerflow/agents/middlewares/context_window_guard_middleware.py, backend/packages/harness/deerflow/agents/middlewares/summarization_middleware.py, backend/packages/harness/deerflow/agents/middlewares/durable_context_middleware.py, backend/packages/harness/deerflow/agents/middlewares/tool_output_budget_middleware.py, backend/packages/harness/deerflow/agents/middlewares/tool_result_masking.py, backend/packages/harness/deerflow/agents/middlewares/tool_result_masking_middleware.py, backend/packages/harness/deerflow/runtime/context_compaction.py, backend/packages/harness/deerflow/utils/context_budget.py, backend/app/gateway/context_usage.py, frontend/src/components/workspace/context-usage-badge.tsx, backend/packages/harness/deerflow/agents/middlewares/context_budget_middleware.py, backend/packages/harness/deerflow/agents/middlewares/context_usage_middleware.py, backend/packages/harness/deerflow/agents/middlewares/context_window.py, frontend/src/components/workspace/context-usage-ring.tsx, backend/app/gateway/routers/models.py, frontend/src/components/workspace/model-picker-controls.tsx, frontend/src/components/workspace/settings/model-settings-page.tsx, frontend/src/components/workspace/token-usage-indicator.tsx, frontend/src/components/workspace/messages/context-mark-line.tsx, frontend/src/core/threads/context-marks.ts, frontend/src/core/threads/token-usage.ts
Data: checkpoints (summaries)
External: LLM providers (summarization)
Tests: backend/tests/test_context_fit_critical.py, backend/tests/test_context_overflow_guard.py, backend/tests/test_summarization_middleware.py, backend/tests/test_durable_context_middleware.py, backend/tests/test_context_compaction.py, backend/tests/test_tool_output_budget_middleware.py, backend/tests/test_tool_result_masking_middleware.py, backend/tests/blocking_io/test_tool_result_masking.py, frontend/tests/unit/components/workspace/context-usage-badge.test.ts, backend/tests/test_context_budget_middleware.py, backend/tests/test_context_usage_middleware.py, backend/tests/test_context_usage_chain.py, frontend/tests/unit/components/workspace/context-usage-ring.dom.test.tsx, frontend/tests/e2e/context-usage.spec.ts, backend/tests/test_model_picker_metadata.py, backend/tests/test_thread_token_usage.py, backend/tests/test_thread_goal_contract.py, frontend/tests/unit/core/threads/context-marks.test.ts, frontend/tests/unit/core/threads/token-usage.test.ts, frontend/tests/unit/components/workspace/messages/context-mark-line.dom.test.tsx

### Internet switch
What: a globe on the composer takes this conversation offline: search, fetch, browser control, computer use, MCP and external agents are left out of the run, and subagents inherit it.
Entry points: composer globe toggle, run context internet_enabled
Files: backend/packages/harness/deerflow/tools/internet_access.py, backend/packages/harness/deerflow/tools/tools.py, backend/app/gateway/services.py, frontend/src/components/workspace/input-box.tsx, frontend/src/core/threads/run-context.ts, frontend/src/core/settings/local.ts
Data: per-thread setting in local settings
External: none
Tests: backend/tests/test_internet_toggle.py, frontend/tests/unit/core/threads/internet-toggle.test.ts, frontend/tests/unit/core/settings/internet-toggle-persistence.dom.test.ts, frontend/tests/e2e/internet-toggle.spec.ts

### Clarifications and tool approvals
What: the agent can stop to ask a clarifying question, and a call to an MCP server waits for your approval (ask, auto or full mode) before it runs, and so does, in every mode, a change an agent makes to its own instructions or a skill (update_agent, skill_manage); Settings: Tool approvals switches it and names the servers that run without asking.
Entry points: human input card, tool approval mode menu, POST /api/threads/{thread_id}/runs/{run_id}/tool-approvals/{request_id}, Settings: Tool approvals, GET and PUT /api/settings/tool-approvals
Files: backend/packages/harness/deerflow/approvals/**, backend/packages/harness/deerflow/tools/builtins/clarification_tool.py, backend/packages/harness/deerflow/agents/middlewares/clarification_middleware.py, backend/packages/harness/deerflow/agents/human_input.py, backend/app/gateway/hitl_approval.py, backend/app/gateway/tool_approvals.py, frontend/src/components/workspace/messages/human-input-card.tsx, frontend/src/components/workspace/tool-approval-mode.tsx, frontend/src/core/threads/tool-approvals.ts, backend/packages/harness/deerflow/config/hitl_approval_config.py, backend/packages/harness/deerflow/config/tool_approval_overrides.py, backend/app/gateway/routers/settings.py, frontend/src/components/workspace/settings/tool-approvals-settings-page.tsx, frontend/src/core/settings/tool-approvals.ts
Data: tool_approvals table, `tool_approvals` in runtime_settings.json
External: none
Tests: backend/tests/test_clarification_middleware.py, backend/tests/test_tool_approval.py, backend/tests/test_hitl_approval_api.py, frontend/tests/unit/components/workspace/messages/human-input-card.dom.test.tsx, frontend/tests/e2e/tool-approval.spec.ts, frontend/tests/unit/components/workspace/settings/tool-approvals-settings-page.dom.test.tsx

### Session goals and todos
What: set a goal for the conversation that is checked each turn, keep a todo list in plan mode (whose completion reminder lets a run with someone to answer stop on an ask_clarification question), and carry task notes and history recall between runs.
Entry points: goal status panel, POST goal from chat, write_todos tool, task notes tools
Files: backend/packages/harness/deerflow/runtime/goal.py, backend/packages/harness/deerflow/runtime/goal_progress.py, backend/packages/harness/deerflow/agents/goal_state.py, backend/packages/harness/deerflow/agents/task_continuity/**, backend/packages/harness/deerflow/agents/middlewares/todo_middleware.py, frontend/src/components/workspace/goal-status.tsx, frontend/src/components/workspace/todo-list.tsx, frontend/src/core/todos/**, contracts/thread_goal_contract.json
Data: thread state (goal, todos), task notes
External: LLM providers (goal check)
Tests: backend/tests/test_goal_from_chat_route.py, backend/tests/test_goal_operation_progress.py, backend/tests/test_task_continuity.py, backend/tests/test_todo_middleware.py, frontend/tests/unit/components/workspace/goal-status.dom.test.tsx, frontend/tests/e2e/goal-status.spec.ts

### Guardrails and safety checks
What: input sanitization, PII redaction, guardrail providers (built-in, OpenAI decisions, TypeSafe) and safety finish-reason handling that stop or redact unsafe runs.
Entry points: every run (guardrails middleware chain)
Files: backend/packages/harness/deerflow/guardrails/**, backend/packages/harness/deerflow/typesafe/**, backend/packages/harness/deerflow/openai_decisions/**, backend/packages/harness/deerflow/agents/middlewares/pii_redaction_middleware.py, backend/packages/harness/deerflow/agents/middlewares/input_sanitization_middleware.py, backend/packages/harness/deerflow/agents/middlewares/safety_finish_reason_middleware.py, backend/packages/harness/deerflow/config/guardrails_config.py
Data: none
External: OpenAI moderation decisions or TypeSafe when configured
Tests: backend/tests/test_guardrail_middleware.py, backend/tests/test_pii_redaction_middleware.py, backend/tests/test_input_sanitization_middleware.py, backend/tests/test_safety_finish_reason_middleware.py, backend/tests/test_typesafe_guardrail_provider.py

### Mentions and conversation references
What: @-mention skills, files, extensions and background workers in the composer, attach up to three earlier conversations for the agent to read, or ask about a message in a side chat (sidecar), which can also rewrite a selected part of an artifact after you review the change.
Entry points: @ in the composer, sidecar panel
Files: frontend/src/components/workspace/mentions/**, frontend/src/components/workspace/conversation-references/**, frontend/src/components/workspace/sidecar/**, frontend/src/core/sidecar/**, frontend/src/core/conversation-references/**, backend/packages/harness/deerflow/tools/conversation.py, backend/app/gateway/conversation_access.py, backend/app/gateway/conversation_reader.py, backend/packages/harness/deerflow/runtime/visible_conversation.py
Data: reads other threads' visible messages for the length of the run
External: none
Tests: backend/tests/test_read_conversation_tool.py, backend/tests/test_conversation_references_context_channel.py, frontend/tests/unit/components/workspace/conversation-references-flow.dom.test.tsx, frontend/tests/unit/core/sidecar/context.test.ts, frontend/tests/e2e/mentions.spec.ts, frontend/tests/e2e/sidecar-chat.spec.ts, backend/tests/test_visible_conversation.py

### Coding gates
What: checks that keep coding runs honest: a read of the file's current version before it is changed (the agent's own overwrite or str_replace counts as one, an append never does), a syntax check after every file write, the project's own linter or type checker run on each edited file, an ambiguous str_replace refused instead of guessed, a harness guard on risky edits, and a completion review before the agent says it is done.
Entry points: write_file and str_replace tools, the middleware chain at run end
Files: backend/packages/harness/deerflow/sandbox/syntax_check.py, backend/packages/harness/deerflow/sandbox/edit_check.py, backend/packages/harness/deerflow/agents/middlewares/edit_check_middleware.py, backend/packages/harness/deerflow/sandbox/tools.py, backend/packages/harness/deerflow/agents/middlewares/harness_guard_middleware.py, backend/packages/harness/deerflow/agents/middlewares/completion_review_middleware.py, backend/packages/harness/deerflow/config/harness_guard_config.py
Data: sandbox files
External: none
Tests: backend/tests/test_read_before_write_middleware.py, backend/tests/test_sandbox_syntax_check.py, backend/tests/test_str_replace_ambiguous_match.py, backend/tests/test_completion_review_middleware.py, backend/tests/test_harness_guard_middleware.py, backend/tests/test_edit_check_middleware.py, backend/tests/blocking_io/test_edit_check_offloop.py, backend/tests/test_aio_sandbox.py

### Deviation monitor
What: a second model, chosen per chat, checks on a cadence (every 1-50 agent steps of a reply, or before the final answer of every 1-20 turns; a reply resumed after an approval or a batch follow-up stays one turn) that the agent's recent work still serves the request; a confirmed drift stops the run with a note, or in a mode with subagents retries once with a hidden reminder first. Off in every chat; operator switch `deviation_monitor.enabled`.
Entry points: composer compass button and its dialog, the status bar above the composer on both chat pages, Settings → Deviation monitor, run context `deviation_monitor`, GET /api/features
Files: backend/packages/harness/deerflow/agents/middlewares/deviation_monitor_middleware.py, backend/packages/harness/deerflow/agents/middlewares/deviation_monitor_judge.py, backend/packages/harness/deerflow/config/deviation_monitor_config.py, backend/packages/harness/deerflow/agents/middlewares/todo_middleware.py, backend/app/gateway/services.py, backend/app/gateway/routers/features.py, backend/app/gateway/routers/threads.py, contracts/deviation_monitor_contract.json, frontend/src/core/threads/deviation-monitor.ts, frontend/src/core/features/deviation-monitor.ts, frontend/src/components/workspace/deviation-monitor/**, frontend/src/components/workspace/settings/deviation-monitor-settings-page.tsx, frontend/src/components/workspace/input-box.tsx, frontend/src/components/workspace/chats/chat-instance.tsx, frontend/src/app/workspace/agents/[agent_name]/chats/[thread_id]/page.tsx, frontend/src/components/workspace/sidecar/context.tsx, frontend/src/core/threads/hooks.ts, frontend/src/core/threads/stream-state.ts, frontend/src/core/settings/local.ts, frontend/src/core/settings/store.ts
Data: per-thread setting in local settings (`deerflow.thread-context.<id>.deviation_monitor`), per-browser defaults (`LocalSettings.deviationMonitor`), thread-state channel `deviation_monitor`, run journal usage and `middleware:deviation_monitor` events
External: LLM providers (the user-chosen monitor model)
Tests: backend/tests/test_deviation_monitor.py, backend/tests/test_deviation_monitor_graph.py, backend/tests/test_deviation_monitor_gateway.py, backend/tests/test_thread_goal_contract.py, backend/tests/blocking_io/test_deviation_monitor_offloop.py, frontend/tests/unit/core/threads/deviation-monitor.test.ts, frontend/tests/unit/core/settings/deviation-monitor-storage.dom.test.ts, frontend/tests/unit/components/workspace/deviation-monitor/deviation-monitor-control.dom.test.tsx, frontend/tests/unit/components/workspace/deviation-monitor/deviation-monitor-status.dom.test.tsx, frontend/tests/unit/components/workspace/deviation-monitor/settings-defaults.dom.test.tsx, frontend/tests/unit/components/workspace/deviation-monitor/status-helpers.test.ts, frontend/tests/e2e/deviation-monitor.spec.ts

### Companion apps on the welcome screen
What: an empty chat shows a button for the Stockton news app and one for the Frontal Robotomy training app when their addresses are set; each opens in a new tab.
Entry points: /workspace/chats/new, GET /api/features (`companion_apps`), config.yaml `companion_apps`, DEER_FLOW_STOCKTON_URL, DEER_FLOW_FRONTAL_ROBOTOMY_URL
Files: backend/packages/harness/deerflow/config/companion_apps_config.py, backend/app/gateway/routers/features.py, frontend/src/core/features/companion-apps.ts, frontend/src/core/features/api.ts, frontend/src/components/workspace/welcome.tsx, frontend/src/components/workspace/chats/chat-instance.tsx
Data: none
External: none (the browser opens the two apps; the Gateway never calls them)
Tests: backend/tests/test_features_router.py, frontend/tests/unit/components/workspace/welcome.dom.test.tsx, frontend/tests/e2e/phone-layout.spec.ts
