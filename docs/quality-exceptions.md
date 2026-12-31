# Quality exceptions

Redundancies kept on purpose. [change_cycle.md](../change_cycle.md) level 3
logs every quality finding it does not fix here, and checks each entry's
"Fix when" condition on every run: once the condition is met, the redundancy
is fixed and the entry deleted. Entries whose condition still holds are not
reported again.

Format (one entry per redundancy):

```markdown
### <what is duplicated, in a few words>
Where: <the files>
What: <the redundancy>
Why kept: <a cost estimate, a technical constraint, an external dependency, or "needs owner decision">
Fix when: <a condition anyone can check>
Added: <YYYY-MM-DD>, <PR link>
```

### Remaining thread-id resolver variants
Where: mcp/tools.py:459 _extract_thread_id; agents/middlewares/summarization_middleware.py:182 _resolve_thread_id; agents/middlewares/sandbox_audit_middleware.py:1246 _get_thread_id; tools/skill_manage_tool.py:112 _get_thread_id; community/browser_automation/tools.py:79 _thread_id; agents/middlewares/artifact_capture_middleware.py:83 _thread_id; agents/middlewares/harness_guard_middleware.py:226 _get_thread_id; agents/middlewares/todo_middleware.py:842 _get_thread_id and agents/middlewares/tool_progress_middleware.py:327 _thread_id (upstream's, the same rule twice); sandbox/tools.py:2301 _resolve_runtime_thread_id; inline lookups in tools/builtins/task_tool.py:1262, tools/builtins/batch_task_tool.py:394 and :656, tools/builtins/background_task_tool.py:32, tools/builtins/invoke_acp_agent_tool.py:312, coordination_references.py:223, and in the view_image/uploads/thread_data/memory/safety_finish_reason middlewares (all paths under backend/packages/harness/deerflow/)
What: These still re-implement the 'thread id from runtime context, else RunnableConfig, else ambient config' lookup. Each one differs from utils.thread_id.runtime_thread_id in at least one rule: what counts as absent (None, falsy or non-string), whether it reads runtime.config or the ambient LangGraph config, the fallback value ('default', '' or None), or str() coercion.
Why kept: Folding any one of them into runtime_thread_id changes behavior for at least one input at that site, for example mcp/tools returning 'default' or str(non-string), or summarization skipping runtime.config. Together they also touch more than 10 files owned by several areas (mcp, community, sandbox audit, summarization, memory). That needs an owner decision on one uniform semantics.
Fix when: For each site, either its tests pin that the site's absent, empty and non-string cases match runtime_thread_id (with or without ambient), or the owner decides on one uniform rule. Then replace the local variant with runtime_thread_id, one area per change.
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### SpendBudgetMiddleware keys context-less runs by id(runtime)
Where: backend/packages/harness/deerflow/agents/middlewares/spend_budget_middleware.py:211 _get_run_id
What: When the context has no run_id, it returns str(id(runtime)). LangGraph builds a new Runtime per graph node, so the key changes from node to node, and CPython can reuse the address after garbage collection. Pending spend warnings and stop reasons for such a run can then miss, or attach to a later invocation. LoopDetection, HarnessGuard and TokenBudget anchor on Runtime.control through utils.run_scope.
Why kept: needs owner decision: moving to run_scope.invocation_run_id (with release in after_agent) changes how spend warnings and stop reasons are keyed for runs without a run_id, which is a behavior change in a fork-only money control (FORK.md spend caps).
Fix when: The spend-cap owner confirms that a context-less invocation should be one spend scope, as in TokenBudgetMiddleware, and a test pins the warning crossing graph nodes in a context-less run.
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### Async checkpointer builds the database: backend in its own copy
Where: backend/packages/harness/deerflow/runtime/checkpointer/async_provider.py (_async_checkpointer_from_database vs _async_checkpointer + store/provider.py::_resolve_store_config)
What: _async_checkpointer_from_database repeats _async_checkpointer's memory, sqlite and postgres branches for the unified database section. _select_inner_checkpointer could be _async_checkpointer(_resolve_store_config(app_config)), as make_store already is.
Why kept: The path itself is no obstacle: DatabaseConfig already resolves sqlite_dir to an absolute path, and on 2026-12-31 resolve_sqlite_conn_str returned the same string for relative, dotted, absolute, symlinked, empty, '~/x', 'file:foo' and ':memory:' values (only a deerflow.db that is itself a symlink gives another string, for the same file). What is left is the code change: no test pins the equality yet, and tests/test_checkpointer.py:768 and :800 pin the path helper that would go.
Fix when: A test shows resolve_sqlite_conn_str(DatabaseConfig.sqlite_path) == DatabaseConfig.sqlite_path for every accepted sqlite_dir (relative, absolute, symlinked). Then collapse _select_inner_checkpointer onto _async_checkpointer and the shared resolver.
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### MCP config API models repeat the harness MCP models field by field
Where: backend/app/gateway/routers/mcp.py (McpServerConfigResponse, McpOAuthConfigResponse, McpUserScopedAuthConfigResponse, McpContextHeadersConfigResponse) vs backend/packages/harness/deerflow/config/extensions_config.py
What: The request and response models of /api/mcp/config re-declare every field of the harness models. Their validators are now shared (F2), but the field lists still have to be kept in step by hand.
Why kept: These models are the public HTTP API schema. They also differ on purpose: token_url is optional, there is no cwd field, and extra='allow' preserves round-trips. Deriving them from the harness models would change the OpenAPI contract, which is a public API change.
Fix when: The /api/mcp/config schema is allowed to change (an API version bump), or the harness models get an API-projection variant that the Gateway can reuse.
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### Dead module-global copies of summarization/tool_search/guardrails/authorization config
Where: backend/packages/harness/deerflow/config/app_config.py:_apply_singleton_configs (load_summarization/tool_search/guardrails/authorization_config_from_dict) and the matching _<name>_config globals plus get/set/load/reset functions in summarization_config.py, tool_search_config.py, guardrails_config.py and authorization_config.py
What: Confirmed: no production code reads these four globals. Every reader goes through get_app_config(); authz uses app.gateway.authz._get_route_authorization_config. Only tests touch the accessors. tests/test_client_e2e.py:142 monkeypatches `_summarization_config` to disable summarization, which is a no-op because nothing reads it.
Why kept: Too costly: the full removal touches 13 files, over the 10-file budget. The 13 are app_config.py, the four config modules, and tests test_app_config_reload, test_app_config_explicit_path, test_authorization_provider, test_cad_design_end_to_end, test_client_e2e, test_guardrail_middleware, test_runtime_lifecycle_e2e and test_tool_search. The count below misses test_client_e2e, which names the global inside a longer path. The functions are also importable from the published deerflow-harness package.
Fix when: `grep -rlE 'get_summarization_config|set_summarization_config|load_summarization_config_from_dict|get_tool_search_config|load_tool_search_config_from_dict|get_guardrails_config|load_guardrails_config_from_dict|reset_guardrails_config|get_authorization_config|load_authorization_config_from_dict|reset_authorization_config|"_summarization_config"|"_tool_search_config"|"_guardrails_config"' backend --include=*.py | wc -l` is 9 or fewer, or the owner approves a 13-file change
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### duckdb is a core harness dependency used only by a public skill
Where: backend/packages/harness/pyproject.toml dependencies (duckdb>=1.4.4)
What: Only skills/public/data-analysis/scripts/analyze.py and .github/workflows/skill-review-ci.yml import duckdb. No harness or app code does.
Why kept: The reason it was kept is gone: since the upstream merge of 2026-12-30 the local sandbox has no shell, so the skill script no longer runs in the Gateway's Python. Upstream still lists the dependency, and removing it needs a backend re-lock and another source of duckdb for the skill-review workflow, which imports it from the backend environment.
Fix when: A dependency PR drops duckdb from pyproject.toml, re-locks the backend, and installs tests/skills/requirements.txt in skill-review-ci.yml
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### Inline truthy string sets outside the shared coerce_bool
Where: aio_sandbox/local_backend.py:520, projects/documents.py:591, config/tracing_config.py:122, tui/cli.py:118, app/gateway/auth/session_cookie.py:35, app/gateway/routers/uploads.py:423, app/gateway/routers/github_webhooks.py:83, docker/provisioner/app.py:549 _env_flag (its own container, without the harness)
What: Each module builds its own {"1","true","yes","on"} membership test.
Why kept: These are not copies of coerce_bool. Most read environment variables with no false set and no default. Folding them would change which inputs count as false or unset, and several sit outside this group's ownership (app/, sandbox providers).
Fix when: A shared env-flag helper with the same semantics (truthy set, else False) is added to deerflow.utils, or one of these sites needs to accept the false strings
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### Inline dialect INSERT choices and duplicate _dialect validators in persistence
Where: persistence/notification_deliveries/sql.py:212, scheduled_task_events/sql.py:74, mcp_oauth_tokens/sql.py:157 and :318, channel_leases/sql.py:70, channel_connections/sql.py:780, user/preferences.py:21, user/im_notifications.py:59 and :87, coordination/sql.py:214, mcp_agent_grants/sql.py:35, subagent_batches/sql.py:367
What: These sites use `sqlite_insert if dialect == ... else pg_insert` inline. mcp_oauth_tokens and channel_leases each define a `_dialect(session)` validator with the same shape.
Why kept: Different shape from the folded helper. Several validate the dialect once and reuse the name for other dialect-specific SQL (db_now); others fall back without raising for unknown dialects. Folding them changes error behavior for unsupported dialects and touches more than 10 files together with tests.
Fix when: `grep -rn 'def _dialect(session' backend/packages/harness/deerflow/persistence --include='*.py'` finds a third validator, or the owner approves one rule for unsupported dialects. Then fold the sites onto dialect_insert.
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### Web Push calls skip the CSRF header and ignore a failed unsubscribe
Where: frontend/src/core/notification/push.ts:170,192,206
What: subscribeToPush, unsubscribeFromPush and sendTestPush send POST with the global fetch, not core/api/fetcher, so no X-CSRF-Token header is sent. When auth is enabled, the Gateway's CSRFMiddleware (should_check_csrf; /api/push/* is not exempt) answers 403. unsubscribeFromPush also ignores res.ok and unsubscribes in the browser anyway, so the server keeps a dead endpoint. Verified: push.ts has no imports.
Why kept: Fixing it changes behavior: push subscription starts working with auth on, and unsubscribe must handle the failure. That is a bug fix that needs its own PR and tests (push.test.ts), not a quality refactor.
Fix when: A bug-fix PR switches push.ts to core/api/fetcher fetch (or adds the CSRF header) and checks the unsubscribe response, with a push.test.ts case asserting the X-CSRF-Token header on POST.
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### useAgentsApiEnabled still sends its own /api/features request
Where: frontend/src/core/agents/hooks.ts:21-27 (queryKey ["features","agents_api"]), frontend/src/core/agents/api.ts:3
What: The feature hooks share the ["features"] query (core/features/query.ts). useAgentsApiEnabled still queries through fetchAgentsApiEnabled under its own key, and the merged useVoiceInputCapability (core/voice-input/capability.ts:12, keyed by viewer) sends a third request when the microphone asks for it.
Why kept: Moving it onto useFeaturesQuery also means removing the fetchAgentsApiEnabled re-export from agents/api.ts and updating the task-form-dialog.dom.test.tsx mock of that export. That takes this finding to 11 files, over the 10-file limit.
Fix when: Do it as its own change: useAgentsApiEnabled uses useFeaturesQuery(selectAgentsApiEnabled, { staleTime: 0, refetchOnMount: true }), fetchAgentsApiEnabled and its re-export are removed, and task-form-dialog.dom.test.tsx mocks fetchFeatures instead. Done when grep -rn '"features", "' frontend/src finds only core/voice-input/capability.ts.
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### About 22 modules parse Gateway error bodies themselves
Where: frontend/src/core/{subagents,projects,agents,agent-generation,system-prompt,trash,artifacts,mcp,memory,folder-ledger,thread-files,uploads,threads,integrations/lark,capabilities,settings,voice-input,skills,workspace-changes}/..., frontend/src/components/workspace/input-box-helpers.ts
What: These modules read {detail} from error responses with their own code instead of core/api/errors.ts (parseGatewayApiError / throwGatewayApiError). Messages and the handling of structured detail differ from module to module.
Why kept: The fix touches more than 10 files, and error text visible to users would change.
Fix when: Split the change into area-sized PRs of 10 files or fewer, each moving a group of modules onto throwGatewayApiError with tests for the message it shows. Done when grep for '"detail" in' and 'body.detail' in frontend/src/core finds only core/api/errors.ts and core/auth/types.ts (parseAuthError unwraps the auth routes' typed {code, message} envelope, so it stays).
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### Five byte formatters with different visible formats
Where: frontend/src/components/workspace/messages/message-list-item.tsx:989 formatBytes; frontend/src/core/uploads/file-validation.ts:120 formatUploadSize; frontend/src/core/models/sorting.ts:393 formatModelSize; frontend/src/components/workspace/artifacts/artifact-file-preview.tsx:75 formatArtifactBytes; frontend/src/components/workspace/capabilities/skill-export-dialog.tsx:112 bytes (inline)
What: formatBytes prints decimal-looking 'KB/MB' labels (1024-based), '—' for 0 and no GiB. formatUploadSize drops a trailing .0 ('50 MiB'). formatModelSize prints whole MiB below 1 GiB, then GiB with one decimal. formatArtifactBytes prints KiB below 1 MiB and MiB above it, so 1048575 B reads '1024.0 KiB' and 5 GiB reads '5120.0 MiB'. The one in skill-export-dialog.tsx prints B, KiB and MiB with at most one decimal in the reader's locale. formatFileSize always prints one decimal and moves up a unit at 1024.
Why kept: Merging them changes visible text, and the tests pin each format (file-validation.test.ts, sorting.test.ts). The owner has to pick the format. A level-3 commit moved formatArtifactBytes onto formatFileSize and was reverted, because it changed sizes of 1023.95 KiB and up and GiB-sized files.
Fix when: The owner picks one display format per context. Then they go through formatFileSize, with an option for trailing-zero trimming, plus formatModelSize kept for the VRAM comparison.
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### Two formatRunDuration functions with different output
Where: frontend/src/core/usage/format.ts:18 and frontend/src/core/messages/run-duration.ts:127
What: The usage page prints Intl unit text ('1.5 min', '42 sec'). The chat duration badge prints localized parts ('1m 30s', with a less-than-a-second label). They share a name and have different signatures.
Why kept: Unifying them changes visible duration text on one surface. Needs owner decision.
Fix when: The owner chooses one duration format for usage and chat. Until then, renaming one (for example formatUsageRunDuration) removes the name clash without changing output.
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### Unreachable model-picker-content.tsx and model favorites
Where: frontend/src/components/workspace/model-picker-content.tsx, frontend/src/core/models/{favorites,favorites-store,use-model-favorites,recent}.ts
What: Nothing renders model-picker-content.tsx, and favorites and recent models are used only from it (recent.ts also imports ./favorites, so the four go together). MODEL_PICKER.md:30-48 documents that this is upstream's code, carried unchanged until favorites are integrated into the fork's picker.
Why kept: Kept on purpose so upstream syncs stay clean (MODEL_PICKER.md). Deleting it is a product and sync decision.
Fix when: Favorites are integrated into the fork's picker, or upstream drops model-picker-content.tsx. Then delete or wire the files and update MODEL_PICKER.md.
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### Duplicate memory proxy route handlers
Where: frontend/src/app/api/memory/route.ts and frontend/src/app/api/memory/[...path]/route.ts
What: Both files define the same BACKEND_BASE_URL, buildBackendUrl and proxyRequest. They are reachable only without nginx, which proxies /api/memory itself (docker/nginx/nginx.conf:154).
Why kept: Logged by direction of the task. Merging into an optional catch-all route would change which methods /api/memory accepts.
Fix when: Someone decides whether the Next.js memory proxy is still needed without nginx. If it is, move proxyRequest into a shared non-route module beside the two route.ts files. If not, delete both and document the route.
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### Remaining production audit advisories in transitive dependencies
Where: frontend/package.json via @streamdown/mermaid (mermaid <11.16.1, dompurify, lodash-es), @langchain/core (langsmith <0.6.0, uuid), @langchain/langgraph-sdk (uuid), nextra (zod <4.6.6, brace-expansion, minimatch, parse5), ai (@ai-sdk/provider-utils <4.0.33), katex <0.18.2 (direct, low)
What: On 2026-12-30, after the upstream merge, pnpm audit --prod reported 56 vulnerabilities (11 high, 35 moderate, 10 low). All are transitive except katex.
Why kept: Fixing them means upgrading @streamdown/mermaid, @langchain/*, nextra or ai, or adding pnpm overrides. Mermaid and markdown rendering behavior could change, and nextra's zod is held on purpose (pnpm-workspace.yaml override, nextra issue 5036).
Fix when: A dependency PR upgrades each parent to a release that pulls the patched versions (or adds a tested pnpm override) and runs pnpm test, pnpm build and the mermaid/markdown E2E. Done when pnpm audit --prod reports no high findings.
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### API docs live at /api/docs locally but /docs in Docker and Helm
Where: docker/nginx/nginx.local.conf (location /api/docs, /api/redoc) vs docker/nginx/nginx.conf and deploy/helm/deer-flow/templates/configmap-nginx.yaml (location /docs, /redoc)
What: The same Gateway docs are served under different public paths per deployment.
Why kept: Unifying them changes a public URL; needs an owner decision.
Fix when: The owner picks one public path. Then change the losing config(s) and delete the two RENAMED entries in backend/tests/test_nginx_route_parity.py; the test fails until both are done.
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### Helm browser and computer streams lack the connect/send timeouts
Where: deploy/helm/deer-flow/templates/configmap-nginx.yaml, locations ~ ^/api/threads/[^/]+/browser/stream and ~ ^/api/threads/[^/]+/computer/stream
What: Docker and local set proxy_connect_timeout and proxy_send_timeout to 600s on both WebSocket streams. Helm sets only proxy_read_timeout 600s, so it falls back to nginx's 60s defaults. Found by the new parity test.
Why kept: deploy/helm is outside this group's files, and the fix changes Helm runtime behavior.
Fix when: Someone who owns the Helm chart adds the two directives to both locations. Then delete the (HELM, browser/stream) and (HELM, computer/stream) entries in test_nginx_route_parity.DIRECTIVE_DIFFERENCES; the test fails until they are removed.
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### Helm frontend location forces Connection: upgrade on every request
Where: deploy/helm/deer-flow/templates/configmap-nginx.yaml, location /
What: Helm sends `proxy_set_header Connection 'upgrade'` and has no `map $http_upgrade $connection_upgrade`. Docker and local send $connection_upgrade, so only real upgrade requests are marked. Found by the parity test.
Why kept: deploy/helm is outside this group's files, and the fix changes Helm behavior.
Fix when: The Helm owner adds the map and uses $connection_upgrade. Then delete the (HELM, '/') parity allowlist entry.
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### Local nginx forwards X-Forwarded-Proto $scheme (no $forwarded_proto map)
Where: docker/nginx/nginx.local.conf, every location (and its rendered copy from scripts/nginx-local-conf.sh)
What: Behind a TLS-terminating proxy in front of `make dev` (Caddy, Traefik, tailscale serve), the Gateway sees http. Docker's comment says this leads to a 403 'Cross-site auth request denied' on login and to dropped Secure cookie flags. Docker and Helm preserve the upstream scheme through the map. Found by the parity test.
Why kept: This is a behavior change to the local stack, and docker/** was in scope only for parity-test inputs.
Fix when: The owner of docker/nginx adds the forwarded_proto map to nginx.local.conf. Then delete the (LOCAL, '*') entry in test_nginx_route_parity.DIRECTIVE_DIFFERENCES.
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### make clean on Windows deletes nothing and still prints Cleanup complete
Where: Makefile clean target (SHELL := cmd.exe on Windows_NT)
What: Under cmd.exe, `rm -rf ... 2>/dev/null || true` fails, and the `-` prefix hides the error. Windows users are told the runtime data was deleted when it was not. The Q3 check is POSIX-only on purpose.
Why kept: Making it really delete changes Windows behavior. Needs an owner decision.
Fix when: The owner agrees Windows `make clean` should delete. Then move the delete and survival check into a script run through $(RUN_SHELL_SCRIPT) (Git Bash), and drop the ifneq guard.
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### Exposure summary reports local nginx as every-interface
Where: scripts/exposure.py resolve_facts (surface == 'local' hard-codes 0.0.0.0, wildcard) and the scripts/serve.sh comment above the exposure call
What: Verified: docker/nginx/nginx.local.conf listens on 127.0.0.1:2026 and [::1]:2026, and scripts/nginx-local-conf.sh renders BIND_HOST. The summary still says wildcard.
Why kept: Bug fix that changes the output of make dev and make doctor (an output change).
Fix when: The owner accepts the changed output. Then resolve the local bind from BIND_HOST (default 127.0.0.1) the way nginx-local-conf.sh does, and update test_exposure.
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### Upstream history docs kept in docs/
Where: docs/superpowers/
What: Upstream-owned plans and specs of finished work. Upstream has dropped the other history docs that were listed here.
Why kept: Upstream owns them, and deleting them creates sync conflicts.
Fix when: Upstream drops them, or the owner decides to delete them in the fork.
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### Three compose services are written out twice
Where: docker/docker-compose.yaml:38 redis, :255 searxng, :280 solidcraft; docker/docker-compose-dev.yaml:44 redis, :320 searxng, :345 solidcraft
What: The production and the development stack each define redis, searxng and solidcraft in full, and only `networks` differs (deer-flow against deer-flow-dev). gateway, frontend, nginx and provisioner differ on purpose, and the other compose files are overlays or services of their own.
Why kept: The fix is a shared base file used through `extends`. The compose tests read the raw YAML (test_compose_default_bind_host.py pins every service in both files), so they would no longer see these services, and docker-compose.yaml is upstream's.
Fix when: The compose tests read the merged configuration (`docker compose config`), or the owner approves the base file together with the test change.
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### setup-uv step repeated across workflows
Where: .github/workflows/*.yml
What: 15 workflows use astral-sh/setup-uv.
Why kept: The fix touches more than 10 files.
Fix when: The owner approves a composite action or reusable workflow for uv setup.
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### MiniMax helpers duplicated across generation skills
Where: skills/public/{image,music,podcast,video}-generation/scripts/generate.py
What: Verified: all four reference minimax.
Why kept: Each skill ships self-contained; sharing code across skills breaks that packaging.
Fix when: The skill packaging supports a shared library resource.
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### README/Install.md clone bytedance/deer-flow
Where: README.md (Quick Start, the `git clone` line and the raw Install.md link above it), Install.md:3 and :38, docs/guide/configuration.md:114, and the same two lines in README_{fr,ja,ko,pt,ru,zh}.md
What: Verified: the fork's install instructions clone upstream.
Why kept: Owner decision on which repository installs should point to.
Fix when: The owner chooses the canonical clone URL.
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### DingTalk channel opens one HTTP client per OpenAPI call
Where: backend/app/channels/dingtalk.py (each OpenAPI call runs `async with await _open_http_client(...)`)
What: Every token fetch, send and download builds and closes its own client, so no connection is reused across calls. A level-3 commit pooled one client and was reverted: stop() closed it under in-flight requests, and a call after stop() rebuilt a client that nothing ever closed.
Why kept: A pooled client needs a lifecycle the channel does not have yet, and the per-call cost is small at IM message rates.
Fix when: The pooled client is created in start(), calls after stop() refuse (as the QQ channel's request paths do when the client is None or closed), and stop() waits for in-flight calls before aclose(), with a test for each of the three.
Added: 2026-11-21, [#171](https://github.com/ivan-skvorc/AI-at-home/pull/171)

### The setup wizard lists Z.AI twice
Where: scripts/wizard/providers.py:1117 (upstream, "Z.AI GLM-5.3-Flash") and :1512 (fork, "Zhipu z.ai (GLM)")
What: Two entries of LLM_PROVIDERS are named `zai` and use ZAI_API_KEY. The first writes GLM-5.3-Flash. The second writes GLM-5.4, GLM-5.3 and the same GLM-5.3-Flash, so it contains the first, and the menu does not say so. A lookup by name also depends on how it is written: `next(...)` in backend/tests/test_setup_wizard.py:122, :148 and :169 finds upstream's entry, a dict by name (:494) finds the fork's.
Why kept: needs owner decision: removing one takes a choice out of the setup menu, and the first entry is upstream's, so deleting it is a merge conflict at each sync.
Fix when: The owner picks one entry. If upstream's goes, the three tests above move to the flash block in ZAI_HOME_BUNDLE_MODELS.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### A failed chat-folder read can overwrite the stored folders, and a failed save is silent
Where: frontend/src/core/threads/use-chat-folders.ts (queryFn, readFolders, persist), frontend/src/core/threads/chat-folders-api.ts (fetchChatFolders, saveChatFolders)
What: fetchChatFolders returns null when the Gateway does not answer. The query turns that null into an empty list, which replaces the last good list in the cache. Every folder edit starts from that cached list and saves the whole list, and the Gateway replaces what it stored. One failed refetch followed by "new folder" therefore saves a list holding only the new folder. Verified with a probe test: folders A and B loaded, a refetch failed, creating C sent only C. A failed save also shows nothing: onSuccess ignores the null, and the unsaved folder stays on screen until a reload.
Why kept: needs owner decision: this is a data-loss bug, and the fix changes behavior (edits are refused while the list has never loaded, and a failed save shows a toast). It needs its own bug-fix PR.
Fix when: A bug-fix PR makes the queryFn throw on null so React Query keeps the last good list, refuses edits before the first successful load, and reports a failed save, with a failed-refetch-then-create case in the chat folders suite.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### Dictation and read-aloud requests skip the CSRF header
Where: frontend/src/core/voice-input/server-transcription.ts (fetchVoiceServerConfig, transcribeRecording), frontend/src/core/voice-input/read-aloud.ts (speakText)
What: Both POSTs (/api/voice/transcribe and /api/voice/speak) default to the browser's global fetch, not core/api/fetcher, so no X-CSRF-Token header is sent. Verified with a probe test. When auth is enabled, the Gateway's should_check_csrf does not exempt these paths, so it should answer 403 (read from the code, not run against a Gateway). The upstream client in the same folder, voice-input/api.ts, uses the shared fetcher and is correct.
Why kept: Fixing it changes behavior: dictation through the own server and read-aloud start working with auth on, and a 401 redirects to the login page. That is a bug fix that needs its own PR and tests. It is the same defect as "Web Push calls skip the CSRF header", so one PR can fix both.
Fix when: A bug-fix PR defaults fetchImpl to the fetch of core/api/fetcher in both files and asserts the X-CSRF-Token header on both POSTs in tests/unit/core/voice-input.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### Dead upstream landing components, their two npm packages and one voice helper
Where: frontend/src/components/ui/{galaxy.jsx,galaxy.css,magic-bento.tsx,magic-bento.css,terminal.tsx}; frontend/package.json (gsap, ogl); frontend/src/core/voice-input/api.ts appendVoiceTranscript
What: Nothing imports the three components (1,553 lines with their CSS). gsap is used only by magic-bento.tsx and ogl only by galaxy.jsx. appendVoiceTranscript is used only by its own test, because the fork's composer uses appendSpeechTranscript.
Why kept: All of it is upstream's, unchanged in the fork. The components are unused in upstream too (checked at 9a5c4d554), and upstream's composer still uses appendVoiceTranscript. Deleting upstream files costs a merge conflict each time upstream touches them, plus a lockfile edit. Because nothing imports the components, they should not reach a bundle (not measured).
Fix when: Upstream deletes them (`git cat-file -e upstream/main:frontend/src/components/ui/galaxy.jsx` fails), or the owner approves deleting them in the fork. Then remove gsap and ogl from package.json and pnpm-lock.yaml in the same change.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### The agent generator polls its own thread list
Where: frontend/src/components/workspace/agents/agent-generator.tsx:113; frontend/src/core/threads/hooks.ts useThreads; frontend/src/core/threads/thread-search-query.ts buildThreadsSearchQueryOptions
What: useThreads loads 50 conversations and refetches them every 5 seconds. Its only user is the source picker of the agent generator. The sidebar already holds the thread list under the infinite query, and useThreadActivity refreshes both lists when something changes. The separate ["threads", "search"] cache also has to be kept in step by every rename, move, archive and delete.
Why kept: Every fix changes behavior. The sidebar's query leaves out archived conversations, which the picker offers today, and a list without the poll is refreshed only on mount, by this tab's own changes, and by the activity feed where features.thread_activity is on. thread-search-query.test.ts pins the interval.
Fix when: The owner decides whether archived conversations stay selectable as sources. Then the generator reads useInfiniteThreads, and useThreads and the upkeep of ["threads", "search"] are removed. Done when `grep -rn "useThreads()" frontend/src` finds nothing.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### The composer reads /api/voice/config outside the shared query
Where: frontend/src/core/voice-input/use-tiered-voice-input.ts (mount effect) vs frontend/src/core/voice-input/read-aloud.ts useVoiceServerConfig
What: Read-aloud shares the voice configuration through one query. The dictation hook fetches the same endpoint again for every mounted composer, and it keeps its old answer after a sign-in change in the subscription settings until the composer mounts again.
Why kept: Moving it onto the shared query changes what the microphone does after a failed read. fetchVoiceServerConfig answers a failure with the closed defaults, and the shared query refetches when the window gets focus, so one failed refetch would switch the own-server microphone off until a later refetch. Today the composer keeps the answer it loaded on mount.
Fix when: fetchVoiceServerConfig throws on a failed read, so the shared query keeps its last good answer and the defaults apply only while nothing has loaded. That also changes read-aloud, which now hides its button after a failed read. Then use-tiered-voice-input.ts calls useVoiceServerConfig and drops its effect.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### Two microphone recorders behind one microphone button
Where: frontend/src/core/voice-input/recorder.ts with pickRecordingMimeType and supportsAudioRecording in server-transcription.ts (fork) vs frontend/src/core/voice-input/use-voice-input.ts (upstream); both used by use-tiered-voice-input.ts
What: Each recorder has its own support check, container choice, getUserMedia call and microphone release. The user sees one button. A fix to microphone cleanup or format choice has to be made twice.
Why kept: use-voice-input.ts is upstream's, unchanged. The container lists differ (the fork tries webm/opus, webm, ogg/opus, mp4; upstream tries webm/opus, mp4, ogg/opus), and only the upstream recorder enforces a size and a time limit. One recorder would change the uploaded format in some browsers.
Fix when: Someone checks that /api/voice/transcribe and /api/voice-input/transcribe both accept every container of one shared list. Then one recorder module returns the recorded blob with optional limits, and the tier hook chooses only the upload client.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### Small frontend helpers that upstream defines more than once
Where: isRecord in core/computer/api.ts, core/computer/protocol.ts, core/messages/tool-calls.ts and core/settings/nav-layout.ts (original: lib/utils.ts); escapeXmlAttribute in components/workspace/input-box.tsx and core/sidecar/context.ts; extractDomain in components/workspace/citations/citation-link.tsx and core/citations/sources.ts; errorToastMessage in components/workspace/projects/project-documents-section.tsx and components/workspace/trash/trash-view.tsx; BADGE_TONE in components/workspace/messages/scheduled-task-card.tsx and components/workspace/scheduled-tasks/task-detail.tsx; TERMINAL in core/scheduled-tasks/actions.ts and task-detail.tsx; isNotFound in core/scheduled-tasks/hooks.ts and scheduled-task-card.tsx (all under frontend/src/)
What: Private copies with identical bodies. isRecord in core/messages/human-input.ts and core/tasks/lifecycle.ts is not a copy: it accepts arrays on purpose.
Why kept: Every copy is upstream's own code, most of it in files the fork has not changed, and together they touch more than 10 files. Each edit costs merge conflicts to save a few lines. The copies the fork had added were removed in this change.
Fix when: Upstream shares one of them, or one of these files is changed in the fork for another reason (fold that copy then). Done when `grep -rnE "^(const BADGE_TONE|const TERMINAL:|function (isNotFound|escapeXmlAttribute|extractDomain|errorToastMessage)\()" frontend/src --include=*.ts --include=*.tsx` finds no name twice, and `grep -rn "function isRecord(" frontend/src` finds only lib/utils.ts, human-input.ts and lifecycle.ts.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### The spend cap's hard stop leaves tool_use blocks in list content
Where: backend/packages/harness/deerflow/agents/middlewares/spend_budget_middleware.py `_build_hard_stop_update`; compare `clone_ai_message_with_tool_calls` in tool_call_metadata.py
What: The hard stop empties tool_calls but keeps the tool_use or function_call blocks of a message whose content is a list. Upstream's helper removes both, and middlewares/AGENTS.md asks for it. Anthropic and OpenAI Responses reject such a message on every later request, so the chat stays blocked.
Why kept: needs owner decision: it is a behaviour bug, and the fix changes the stored message for list content.
Fix when: The owner agrees. Then build the message with clone_ai_message_with_tool_calls(msg, [], content=TokenBudgetMiddleware._append_text(...)) and add a list-content case to test_spend_budget_middleware.py.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### A second Markdown copy of a converted project document survives its purge
Where: backend/packages/harness/deerflow/utils/file_conversion.py:286-303; projects/documents.py:317-325; projects/trash.py:81-95
What: The conversion writes `<name>.<ext>.md` beside the source even when the caller names an output path. A project document is converted from its stored original, and the purge removes only the original and derived/converted.md, so the text of a deleted document stays on disk. A name of about 250 characters also makes the conversion fail.
Why kept: needs owner decision: it is a behaviour bug that changes which files are written and purged, and FORK.md describes the second name as a feature.
Fix when: The owner agrees. Then write only the given path when output_path is set, let the purge also remove original/<name>.md left by earlier versions, and correct FORK.md "PDF and Office document support".
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### analyze_document and the uploads notice guess the converted file by name
Where: backend/packages/harness/deerflow/tools/builtins/analyze_document_tool.py:76-81, 201-217; agents/middlewares/uploads_middleware.py `_document_quality`; the record is in uploads/companions.py `resolve_companion`
What: Both look for `<name>.md` beside the upload instead of asking the ownership record which Markdown belongs to it. A user's own report.md next to report.pdf is then read as the conversion of the PDF.
Why kept: needs owner decision: it is a behaviour bug, and tests pin the guess (test_analyze_document_tool.py, test_document_extraction.py).
Fix when: The owner agrees. Then both call resolve_companion, and a test covers an upload with an unrelated Markdown file of the same name.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### The Auto rename button sends text without redaction
Where: backend/app/gateway/routers/threads.py `_title_suggest_prompt` and `suggest_thread_title`; compare title_middleware.py and utils/chat_organize.py
What: With pii_redaction on, automatic titles and the clean-up mode redact the conversation before they send it to a model. The manual rename route sends the same text unredacted.
Why kept: needs owner decision: it is a behaviour bug, found in a review that changes no behaviour.
Fix when: The owner agrees. Then pass the exchanges through redact_texts(..., config.pii_redaction) before render_exchanges and cover it in test_thread_title_suggest.py.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### Run-finished push notifications are never sent
Where: backend/app/gateway/run_notifications.py:36-43; RunRecord times in runtime/runs/manager.py; backend/tests/test_web_push.py
What: The run's created_at and updated_at are ISO strings. Subtracting them raises TypeError, which is swallowed, so no notification goes out. The link is /chat/<id>, but the page is /workspace/chats/<id>. The test's fake record uses datetimes and pins the wrong link.
Why kept: needs owner decision: fixing it starts notifications that no user receives today.
Fix when: The owner agrees. Then parse the ISO times, correct the link, and let the test use a real RunRecord.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### Two model-calling routes skip the model:use permission check
Where: backend/app/gateway/routers/threads.py `suggest_thread_title`; backend/app/gateway/routers/agent_generation.py `analyze_sources`
What: Their sibling routes call authorize_model_use before a model call, these two do not. analyze_sources also does not check the model name against the configured models.
Why kept: needs owner decision: the check makes requests fail with 403 or 400 that work today.
Fix when: The owner agrees. Then call authorize_model_use after resolve_title_model_name (app/gateway/oneshot_requests.py) in both routes and test a user without the permission.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### Four scripts parse .env with their own code
Where: scripts/detect_tailscale.py:93-114, scripts/exposure.py:98-112, scripts/detect_searxng.py:138-160 (also used by detect_comfyui.py and comfyui_models.py), scripts/sync-api-key-models.py:106-137; the complete parser is `parse_dotenv` in scripts/dotenv_exports.py
What: Each copy treats comments, quotes or `export` differently. `DEER_FLOW_TAILSCALE_PUBLISH=0 # comment` is not read as off, so the stack still publishes on the tailnet.
Why kept: needs owner decision: one parser changes what some existing .env files mean, including whether the port is published.
Fix when: The owner agrees. Then all four import parse_dotenv, and test_detect_tailscale.py covers a commented opt-out.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### The spend cap and per-model figures use live prices, not the recorded ones
Where: backend/app/gateway/spend_budget.py:230-237 and 268-274; backend/app/gateway/routers/console.py (/spend by model, /usage)
What: Each run stores the price it ran at (RunRow.pricing_snapshot). The cap and the per-model tables multiply tokens by today's price instead. A re-priced model counts differently afterwards, and a model removed from the config counts zero, which loosens the cap.
Why kept: needs owner decision: it changes the figures shown and when the cap stops a run.
Fix when: The owner agrees. Then both read pricing_snapshot first and the live price only when a run has none, with a test for a removed model.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### The dev stack ignores DEER_FLOW_DEV_ALLOWED_ORIGINS from .env on a tailnet
Where: scripts/tailscale_lib.sh `tailscale_merge_origins`, called by scripts/docker.sh
What: The merge starts from the shell's value only. When Tailscale is up and the operator set the list in .env, the exported result holds the tailnet origins alone and wins over the .env value.
Why kept: needs owner decision: it is a behaviour bug, and reading .env changes which origins the dev server accepts.
Fix when: The owner agrees. Then start from `read_dotenv_value DEER_FLOW_DEV_ALLOWED_ORIGINS` (docker_launch_lib.sh) and add the case to test_merging_only_widens_the_dev_server_allowlist.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### The launchers' search check without Python misses the default web_search
Where: scripts/docker_launch_lib.sh `resolve_searxng_service`
What: On a host without Python the function looks only for `deerflow.community.searxng` in config.yaml. The default web_search tool also uses SearXNG, but such a config gets "bundled service not started".
Why kept: needs owner decision: it starts one more container on those hosts. The host needs Python for the other detectors anyway.
Fix when: The owner agrees. Then the check also accepts deerflow.community.web_search, with a test that hides Python from PATH.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### Two copies of the decoder for a value rendered by Compose
Where: scripts/deploy.sh `compose_dotenv_path`; scripts/docker.sh `_decode_compose_json_string`
What: Both undo the same JSON escapes and doubled dollar signs. They differ in the error text only.
Why kept: Both copies are upstream's code. Moving one into a shared file costs a conflict at each merge that touches either script.
Fix when: `git show upstream/main:scripts/docker.sh | grep -c _decode_compose_json_string` prints 0, or upstream moves the decoder into a sourced file.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### Two shell readers of config.yaml's sandbox section
Where: scripts/sandbox-mode.sh and scripts/sandbox-image.sh (used by deploy.sh, docker.sh, setup-sandbox.sh); scripts/sandbox-preflight.sh:91-286, 455-464 (used by serve.sh and sandbox_cad_image.sh)
What: They give different answers for `sandbox: {use: ...}` on one line, for YAML anchors, and for provisioner_url or image on the next line.
Why kept: The first two are upstream's. Aligning them changes the sandbox mode chosen for such files and rewrites tests on both sides (test_docker_sandbox_mode_detection.py, test_sandbox_preflight_script.py).
Fix when: Upstream changes sandbox-mode.sh, or a user reports a config that starts in the wrong mode. Then both read through one function.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### The Designs page summarizes a tool call in Python and in JavaScript
Where: examples/deerflow-extension-cad-design/deerflow_extension_cad_design/actions.py:88-91, 361-388; ui/run-stream.js:18-26, 148-182
What: Both write the one-line text of a tool call. Python shortens long items and adds "(+N more)", JavaScript does not, so a running and a reloaded run show different text.
Why kept: Making them agree changes text the user sees, and the live stream never passes through the Python code.
Fix when: The owner picks one wording. Then both sides are tested against one shared list of examples.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### Three upstream tests are copies of another test
Where: backend/tests/test_channel_user_id_env.py:153 and :249; backend/tests/test_todo_middleware.py:258 and :477; backend/tests/test_serper_endpoints.py:72 and test_serper_retries.py:269
What: Each pair checks the same thing with the same code.
Why kept: The files are upstream's. Deleting a copy saves seconds and costs a merge conflict.
Fix when: Upstream deletes one of a pair, or the fork takes over the file.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### The two CAD viewers carry the same three.js scene code
Where: examples/deerflow-extension-cad-design/ui/viewer.js; examples/deerflow-extension-cad-preview/ui/viewer.js
What: Scene, lights, camera, controls and resize handling are written in both.
Why kept: Sharing them touches about 14 files (two sources, two bundles, two manifests, two snapshots and tests) and needs browser tests of both viewers.
Fix when: One of the two viewers' scene set-up changes for another reason. Then move the scene into a module of cad-preview that both import.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### Small message and async helpers that exist several times
Where: `_append_text` in token_budget_middleware.py, subagent_limit_middleware.py and loop_detection_middleware.py, `_append_user_message` in safety_finish_reason_middleware.py; `_run_sync` in deviation_monitor_middleware.py, `_run_async_from_sync` in client.py, `_run_async_install` in skills/installer.py; `_normalize_content` in title_middleware.py and models/openai_codex_provider.py, `normalize_content` in utils/title_transcript.py (all under backend/packages/harness/deerflow/)
What: Three groups of short helpers: add a note to message content, run a coroutine from sync code, and flatten message content to text. The append variants differ for empty text.
Why kept: All but `_run_sync` and `normalize_content` are upstream's. The fork's own duplicates of the first group are gone, and a shared helper for the other two would have a single fork user.
Fix when: Upstream adds a shared helper for one of the groups, or a second fork file needs one.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### The exposure check calls the local stack open to every interface
Where: scripts/exposure.py (LOCAL_BIND_SOURCE, the `local` branches at :200 and :289); backend/tests/test_exposure.py
What: The check says that `make dev` and `make start` listen on every interface and ignore BIND_HOST. Since the loopback change, docker/nginx/nginx.local.conf listens on 127.0.0.1 and [::1], and serve.sh renders another address only when BIND_HOST is set. The README names the error.
Why kept: needs owner decision: the warning tier of the local stack would drop from open to local-only, and a check that says "closed" needs its own test against the rendered config.
Fix when: The owner agrees. Then the local surface resolves BIND_HOST as the docker surface does, and the README sentence about the known error goes.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### The ComfyUI address the launchers pick never reaches the Gateway container
Where: scripts/docker_launch_lib.sh `resolve_comfyui_service`; docker/docker-compose.yaml and docker/docker-compose-dev.yaml, gateway `environment`
What: `make up` and `make docker-start` export DEER_FLOW_COMFYUI_BASE_URL for a detected or a bundled ComfyUI, but no compose file passes it on. Unless `.env` or `media.comfyui.base_url` names an address, the Gateway container calls http://localhost:8188, which is itself, while the banner says that an instance is used.
Why kept: needs owner decision: it is a behaviour bug, and passing the variable starts to override `media.comfyui.base_url` in config.yaml.
Fix when: The owner agrees. Then both compose files pass the variable, and test_launch_uses_the_detected_searxng_and_comfyui reads the gateway's rendered environment.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)

### The login and setup pages animate although reduced motion is asked for
Where: frontend/src/app/(auth)/login/page.tsx:260; frontend/src/app/(auth)/setup/page.tsx:238 and :313; frontend/src/components/ui/flickering-grid.tsx
What: FlickeringGrid draws on a canvas, which the reduced-motion rules in globals.css cannot stop, and no caller checks useReducedMotion().
Why kept: The pages are upstream's, and the fix changes what a visitor sees.
Fix when: Upstream adds the check, or one of the two pages is changed in the fork for another reason.
Added: 2026-12-31, [#236](https://github.com/ivan-skvorc/AI-at-home/pull/236)
