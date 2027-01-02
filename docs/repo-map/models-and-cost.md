# Models and cost

```mermaid
flowchart LR
  subgraph oll [Auto-populated Ollama models]
    syncOllama["scripts/sync-ollama-models.py"]
  end
  subgraph apik [API-key model auto-config]
    syncKeys["scripts/sync-api-key-models.py"]
  end
  subgraph subs [Subscription models]
    subsApi["/api/subscriptions"]
  end
  subgraph prov [Model providers]
    modelsPage["Settings: Models"]
    managedApi["/api/managed-models"]
  end
  subgraph pick [Sortable model picker]
    picker["model-select.tsx"]
  end
  subgraph fall [Model fallback chains]
    fallbackPy["models/fallback.py"]
  end
  subgraph route [Cost-aware subagent routing]
    routingPy["subagents/routing.py"]
  end
  subgraph cost [Live cost overview]
    costHeader["token-usage-indicator.tsx"]
    tokenApi["GET /api/threads/{id}/token-usage"]
  end
  subgraph caps [Spend caps and run limits]
    runLimits["Settings: Run limits"]
  end
  subgraph spend [Spend page]
    spendPage["/workspace/spend"]
  end
  subgraph toku [Token usage page]
    usagePage["/workspace/usage"]
  end
  configYaml[["config.yaml (ALL)"]]
  factory[["models/factory.py"]]
  pricingPy[["deerflow/pricing.py + gateway/pricing.py"]]
  consoleRouter[["routers/console.py"]]
  taskTool[["tools/builtins/task_tool.py"]]
  ollama{{"Ollama daemon"}}
  cloud{{"Cloud LLM APIs"}}
  plans{{"ChatGPT / Grok / Kimi plans"}}
  runDb[("runs table: usage + pricing_snapshot")]
  auxDb[("aux usage counters")]
  credStore[("encrypted credential store")]
  syncOllama --> configYaml
  syncKeys --> configYaml
  syncOllama --> ollama
  oll --> factory
  prov --> factory
  subs --> factory
  fall --> factory
  factory --> cloud
  factory --> ollama
  subs --> plans
  subs --> credStore
  prov --> credStore
  pick --> pricingPy
  cost --> pricingPy
  caps --> pricingPy
  spend --> pricingPy
  cost --> consoleRouter
  spend --> consoleRouter
  toku --> consoleRouter
  route --> taskTool
  cost --> runDb
  cost --> auxDb
  caps --> runDb
  caps --> auxDb
  spend --> runDb
  toku --> runDb
```

### Auto-populated Ollama models
What: config.yaml syncs from your ollama pull list on every launch, with capabilities detected and each model's context window sized to your GPU (or the GPU memory entered in Settings: Models). Each entry carries the sampling of the model or its vendor, and the model's effort levels. Models tuned for one fixed prompt (`fr-*`, `flowlang-*`) get no entry and are listed in Settings: Models, which also downloads and deletes models on the PC that runs Ollama; a note beside runtime_settings.json offers them until the next launch. `make bench-local-models` measures how fast each of them answers. A local model that announces a step and makes no call is continued once, with a line in the chat.
Entry points: make dev / make start / make up (launch-time sync), python3 scripts/sync-ollama-models.py, make bench-local-models, GET /api/ollama/models, POST /api/ollama/models/delete, POST /api/ollama/pulls/check, POST/GET/DELETE /api/ollama/pulls
Files: scripts/sync-ollama-models.py, backend/packages/harness/deerflow/config/ollama_config.py, backend/packages/harness/deerflow/models/factory.py, frontend/src/components/workspace/settings/model-settings-page.tsx, scripts/bench_local_models.py, backend/app/gateway/routers/ollama_models.py, backend/app/gateway/ollama_models.py, backend/packages/harness/deerflow/config/pulled_ollama_models.py, backend/packages/harness/deerflow/models/local.py, backend/packages/harness/deerflow/agents/middlewares/announced_step_middleware.py, frontend/src/components/workspace/settings/ollama-models-settings.tsx, frontend/src/core/models/management.ts
Data: writes the models: block of config.yaml; ollama-models.json, ollama-gpu.json, ollama-daemon.json and local-model-speed.jsonl in the DeerFlow home
External: Ollama daemon (/api/tags, /api/show; downloads and the bench also /api/pull, /api/delete, /api/version, /api/ps, /api/generate, /api/chat), registry.ollama.ai (the size of a model before its download)
Tests: backend/tests/test_sync_ollama_models.py, backend/tests/test_ollama_lifecycle.py, backend/tests/test_docker_ollama_sync.py, backend/tests/test_context_fit_critical.py, backend/tests/test_local_model_speed.py, backend/tests/test_ollama_models_router.py, backend/tests/test_ollama_model_management.py, backend/tests/blocking_io/test_ollama_model_management.py, backend/tests/test_announced_step_middleware.py, frontend/tests/unit/components/workspace/settings/model-settings-page.dom.test.tsx, frontend/tests/unit/components/workspace/settings/ollama-models-settings.dom.test.tsx

### Local models wait for a training
What: while FrontalRobotomy holds its gpu.lock for a training, calls to Ollama models wait and the chat says so, or go to a fallback model.
Entry points: DEER_FLOW_TRAINING_LOCK (make up), DEER_FLOW_TRAINING_SIGNAL, ollama.training_signal and ollama.while_training in config.yaml, make doctor
Files: backend/packages/harness/deerflow/models/training_gate.py, backend/packages/harness/deerflow/config/ollama_config.py, backend/packages/harness/deerflow/models/factory.py, backend/packages/harness/deerflow/models/fallback.py, backend/packages/harness/deerflow/runtime/runs/worker.py, backend/app/channels/manager.py, docker/docker-compose.training-signal.yaml, scripts/deploy.sh, scripts/sync-ollama-models.py, scripts/doctor.py, frontend/src/core/threads/local-model-wait.ts, frontend/src/components/workspace/messages/run-duration.tsx
Data: none (reads the lock file, never writes)
External: FrontalRobotomy's gpu.lock, or an address that answers its holder
Tests: backend/tests/test_training_gate.py, backend/tests/test_channels.py, backend/tests/test_ollama_lifecycle.py, backend/tests/test_deploy_env_file.py, backend/tests/test_doctor.py

### API-key model auto-config
What: a cloud API key in .env uncomments the matching model block in config.yaml on the next launch, one flagship per lab plus a routed OpenRouter set; a block declares `context_window` only where a source gives it, identically in both synced sources, and the direct Claude and GPT-6 blocks declare the effort contract that sends the mode's effort.
Entry points: launch-time sync, python3 scripts/sync-api-key-models.py
Files: scripts/sync-api-key-models.py, config.example.yaml, scripts/wizard/providers.py
Data: writes the models: block of config.yaml
External: none (keys are only detected)
Tests: backend/tests/test_sync_api_key_models.py, backend/tests/test_config_integrity.py, backend/tests/test_audit_models.py, backend/tests/test_setup_wizard.py

### Subscription models
What: connect a ChatGPT plan in the browser, sign in to Grok with a device code or add a Kimi Code key; the plan's models populate the picker, with encrypted server-side credentials. backend/scripts/cad_endpoint_checks.py asks the connected endpoints what they accept (images, reasoning, efforts) and prints a block that is safe to paste.
Entry points: Settings: Models: Subscriptions, /api/subscriptions, backend/scripts/cad_endpoint_checks.py
Files: backend/app/gateway/routers/subscriptions.py, backend/packages/harness/deerflow/models/subscriptions.py, backend/packages/harness/deerflow/models/subscription_providers.py, backend/packages/harness/deerflow/models/chatgpt_subscription_auth.py, backend/packages/harness/deerflow/models/openai_codex_provider.py, backend/packages/harness/deerflow/models/patched_grok.py, backend/scripts/cad_endpoint_checks.py, frontend/src/components/workspace/settings/subscription-settings.tsx, frontend/src/core/models/subscriptions.ts
Data: encrypted per-user credentials, discovered model list
External: ChatGPT, xAI Grok and Kimi Code plan endpoints
Tests: backend/tests/test_subscriptions.py, backend/tests/test_subscription_providers.py, backend/tests/test_chatgpt_subscription_auth.py, backend/tests/test_patched_grok.py, backend/tests/test_cad_endpoint_checks.py, frontend/tests/unit/components/workspace/settings/model-settings-page.dom.test.tsx, frontend/tests/e2e/subscription-models.spec.ts

### Model providers
What: talk to any configured LLM (OpenAI-compatible, Claude, vLLM, MindIE, DeepSeek and other patched providers) and add or edit models from Settings: Models through managed models and the model catalog. One reasoning policy maps each mode's effort onto the model's contract: a contract that lists xhigh climbs to it in Ultra, and an effort above the contract's ceiling without thinking is lowered. Provider presets give exact model ids their capabilities, such as thinking, effort and a 64K output limit on the current Claude ids.
Entry points: Settings: Models, /api/managed-models, POST /api/models/resolve
Files: backend/packages/harness/deerflow/models/**, backend/app/gateway/routers/managed_models.py, backend/app/gateway/routers/models.py, backend/app/gateway/model_discovery.py, backend/packages/harness/deerflow/config/managed_models.py, frontend/src/core/models/**, frontend/src/components/workspace/settings/model-settings-page.tsx, frontend/src/components/workspace/settings/model-catalog-dialog.tsx, docker/docker-compose.cli-auth.yaml
Data: managed model entries, encrypted provider credentials
External: LLM provider APIs
Tests: backend/tests/test_model_factory.py, backend/tests/test_managed_provider_presets.py, backend/tests/test_reasoning_contract.py, frontend/tests/unit/core/models/reasoning.test.ts, backend/tests/test_managed_models.py, backend/tests/test_claude_provider_thinking.py, backend/tests/test_preserved_thinking.py, backend/tests/test_model_content_compatibility_middleware.py, backend/tests/test_patched_openai.py, backend/tests/test_vllm_provider.py, frontend/tests/unit/core/models/api.test.ts, frontend/tests/e2e/model-management.spec.ts

### Sortable model picker
What: every screen that picks a model uses one picker: sort by name or price, group by provider, search, prices in one column, and under its id a local model's weights and window and "reads images" on a model with vision.
Entry points: composer model picker, every settings model dropdown
Files: frontend/src/components/workspace/model-select.tsx, frontend/src/components/workspace/model-picker-content.tsx, frontend/src/components/workspace/model-picker-controls.tsx, frontend/src/components/ai-elements/model-selector.tsx, frontend/src/core/models/sorting.ts, frontend/src/core/models/favorites.ts, backend/packages/harness/deerflow/pricing.py
Data: per-browser picker preferences
External: none
Tests: frontend/tests/unit/core/models/sorting.test.ts, frontend/tests/unit/components/workspace/model-select.dom.test.tsx, frontend/tests/unit/components/workspace/model-picker-sites.test.ts, backend/tests/test_model_picker_metadata.py, frontend/tests/e2e/model-catalog.spec.ts

### Model fallback chains
What: a retryable failure (daemon down, context overflow, no tool support, provider 5xx) degrades to the next model listed under fallback (upstream's `fallbacks` list is read too, and `fallback` wins when both are set); cancels, spend caps and guardrail refusals never fall back. Each member is sent the tools, and a text-only member a note in place of a picture; a member without tools passes the call on, or answers in words when it is the last resort. The chain counts with the window of the model that was chosen, and a request too long for a local member goes to the next one.
Entry points: fallback: (or fallbacks:) on a model entry in config.yaml
Files: backend/packages/harness/deerflow/models/fallback.py, backend/packages/harness/deerflow/models/foreign_content.py, backend/packages/harness/deerflow/config/model_fallback_config.py, backend/packages/harness/deerflow/models/factory.py, backend/packages/harness/deerflow/agents/middlewares/llm_error_handling_middleware.py, backend/packages/harness/deerflow/models/fallbacks.py
Data: none
External: LLM providers
Tests: backend/tests/test_model_fallback.py, backend/tests/test_llm_error_handling_middleware.py, backend/tests/test_model_fallbacks.py

### Cost-aware subagent routing
What: a policy sends delegated subtasks to the cheapest model that can do them, never one lacking the tools, vision or context window; off until you write a policy. A model the call, the chat or the kind names always wins.
Entry points: model_routing: in config.yaml, task tool
Files: backend/packages/harness/deerflow/subagents/routing.py, backend/packages/harness/deerflow/config/model_routing_config.py, backend/packages/harness/deerflow/tools/builtins/task_tool.py, frontend/src/components/workspace/messages/subtask-card.tsx, frontend/src/core/tasks/lifecycle.ts
Data: none
External: none
Tests: backend/tests/test_model_routing.py, frontend/tests/unit/core/tasks/lifecycle.test.ts

### Live cost overview
What: an estimated cost per conversation in the chat header, priced per model from config.yaml and stamped on each run, including auxiliary calls, replaced turns and a per-step price graph.
Entry points: chat header cost button, GET /api/threads/{thread_id}/token-usage
Files: frontend/src/components/workspace/token-usage-indicator.tsx, frontend/src/components/workspace/cost-per-step-chart.tsx, frontend/src/core/threads/token-usage.ts, frontend/src/core/threads/cost-chart.ts, backend/app/gateway/pricing.py, backend/packages/harness/deerflow/pricing.py, backend/packages/harness/deerflow/runtime/aux_usage.py, backend/packages/harness/deerflow/runtime/aux_usage_store.py, backend/packages/harness/deerflow/agents/middlewares/token_usage_middleware.py, backend/app/gateway/edit_version_family.py
Data: runs table (token usage and pricing_snapshot), auxiliary usage counters
External: none
Tests: backend/tests/test_pricing.py, backend/tests/test_thread_token_usage.py, backend/tests/test_thread_step_costs.py, backend/tests/test_run_pricing_snapshot.py, backend/tests/test_thread_cost_robustness.py, backend/tests/test_model_price_fields.py, backend/tests/test_aux_usage.py, frontend/tests/unit/core/threads/token-usage.test.ts, frontend/tests/unit/components/workspace/cost-per-step-chart.dom.test.tsx, frontend/tests/e2e/phone-layout.spec.ts

### Spend caps and run limits
What: a daily, weekly or monthly spend cap in your currency (warn, then refuse), plus the tool-call loop limits, token budgets, background step limit and the step ceiling every run is clamped to (which also bounds the Designs page's step limits), all editable under Settings: Run limits. `lead_agent.max_turns` in config.yaml can count model turns instead of steps and is unset here. A second attempt of a subagent on a priced model is checked against the cap before it starts.
Entry points: Settings: Run limits, spend_budget: in config.yaml, HTTP 402 at run admission
Files: backend/packages/harness/deerflow/agents/middlewares/spend_budget_middleware.py, backend/packages/harness/deerflow/config/spend_budget_config.py, backend/packages/harness/deerflow/config/run_limit_overrides.py, backend/packages/harness/deerflow/runtime/spend_window.py, backend/app/gateway/spend_budget.py, backend/packages/harness/deerflow/agents/middlewares/loop_detection_middleware.py, backend/packages/harness/deerflow/agents/middlewares/token_budget_middleware.py, frontend/src/components/workspace/settings/run-limits-settings-page.tsx, frontend/src/core/settings/run-limits.ts, backend/packages/harness/deerflow/agents/middlewares/turn_budget_middleware.py, backend/packages/harness/deerflow/config/lead_agent_config.py
Data: runs table and auxiliary counters (window aggregation), run limit overrides file
External: none
Tests: backend/tests/test_spend_budget.py, backend/tests/test_spend_budget_config.py, backend/tests/test_spend_budget_middleware.py, backend/tests/test_run_limit_overrides.py, backend/tests/test_loop_detection_middleware.py, frontend/tests/unit/components/workspace/settings/run-limits-settings-page.dom.test.tsx, frontend/tests/unit/core/settings/run-limits.test.ts, backend/tests/test_run_recursion_capped.py, backend/tests/test_loop_detection_result_progress.py

### Spend page
What: where the money went over 7, 30 or 90 days, broken down by model, conversation and feature, unpriced models named and sorted last.
Entry points: /workspace/spend, GET /api/console/spend
Files: frontend/src/app/workspace/spend/page.tsx, frontend/src/core/spend/**, backend/app/gateway/routers/console.py, backend/packages/harness/deerflow/runtime/spend_window.py, frontend/src/components/workspace/nav-registry.ts, frontend/src/core/settings/nav-layout.ts
Data: runs table, auxiliary usage counters
External: none
Tests: backend/tests/test_console_router.py, frontend/tests/unit/components/workspace/nav-registry.test.ts

### Token usage page
What: token totals by day, model and run, each split into input and output with the cache-hit part of input marked.
Entry points: /workspace/usage, GET /api/console/usage, GET /api/console/runs
Files: frontend/src/app/workspace/usage/page.tsx, frontend/src/components/workspace/usage/**, frontend/src/core/usage/**, backend/app/gateway/routers/console.py, backend/packages/harness/deerflow/agents/middlewares/token_usage_middleware.py
Data: runs table
External: none
Tests: backend/tests/test_console_router.py, backend/tests/test_token_usage_by_model.py, frontend/tests/unit/core/usage/dashboard.dom.test.tsx, frontend/tests/unit/core/usage/format.test.ts, frontend/tests/e2e/usage-dashboard.spec.ts
