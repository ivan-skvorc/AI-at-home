# Tools, skills and integrations

```mermaid
flowchart LR
  subgraph skill [Skills]
    skillsApi["/api/skills"]
  end
  subgraph skauth [Create and review skills]
    skillManage["skill_manage tool"]
  end
  subgraph learn [Skill learning loop]
    learning["skills/learning.py"]
  end
  subgraph rskill [Bundled research skills]
    rskills["skills/public/deep-research ..."]
  end
  subgraph cskill [Bundled coding skills]
    cskills["skills/public/systematic-debugging ..."]
  end
  subgraph gitpr [Git and pull-request workflow]
    gitprSkill["skills/public/git-pr-workflow"]
  end
  subgraph mcp [MCP servers]
    mcpApi["/api/mcp/config"]
  end
  subgraph im [IM channels]
    channelsApi["/api/channels"]
  end
  subgraph gh [GitHub agents]
    ghHook["POST /api/webhooks/github"]
  end
  subgraph lark [Lark integration]
    larkApi["/api/integrations/lark"]
  end
  subgraph ext [Extensions and plugins]
    capPage["/workspace/capabilities"]
  end
  subgraph wsrch [Web search]
    webSearch["web_search tool"]
  end
  subgraph wfetch [Web fetch]
    webFetch["web_fetch tool"]
  end
  subgraph sbx [Sandbox and file tools]
    bash["bash / file tools"]
  end
  subgraph brow [Browser control]
    browserView["browser-view panel"]
  end
  subgraph comp [Computer Use]
    computerPanel["computer-session-panel.tsx"]
    computerTools["computer_* tools"]
  end
  subgraph know [Knowledge retrieval]
    knowApi["/api/knowledge"]
  end
  subgraph tui [Terminal UI]
    tuiCli["python -m deerflow.tui"]
  end
  subgraph client [Embedded client and API]
    clientPy["deerflow/client.py"]
  end
  skillsLoader[["deerflow/skills/"]]
  extConfig[["extensions_config.json"]]
  toolsPy[["tools/tools.py (ALL)"]]
  channelsMgr[["app/channels/manager.py"]]
  internetPy[["tools/internet_access.py"]]
  searxng{{"SearXNG (:8088)"}}
  cloudSearch{{"Tavily and other search APIs"}}
  camoufox{{"Camoufox browser"}}
  mcpServers{{"MCP servers"}}
  desktop{{"desktop bridge / cua-driver"}}
  extRegistry{{"Extension Registry"}}
  imPlatforms{{"Slack, Telegram, Feishu, ..."}}
  github{{"GitHub App"}}
  knowServers{{"LightRAG, RAGFlow, WeKnora"}}
  llm{{"LLM providers"}}
  sandboxC[("sandbox container / host dirs")]
  skillDirs[("skills/public + skills/custom")]
  skill --> skillsLoader
  skauth --> skillsLoader
  learn --> skillsLoader
  rskill --> skillDirs
  cskill --> skillDirs
  gitpr --> skillDirs
  skillsLoader --> skillDirs
  mcp --> extConfig
  skill --> extConfig
  ext --> extConfig
  mcp --> toolsPy
  wsrch --> toolsPy
  wfetch --> toolsPy
  sbx --> toolsPy
  ext --> toolsPy
  ext --> extRegistry
  wsrch --> internetPy
  wfetch --> internetPy
  brow --> internetPy
  comp --> internetPy
  comp --> toolsPy
  comp --> desktop
  mcp --> internetPy
  wsrch --> searxng
  wsrch --> cloudSearch
  wfetch --> camoufox
  mcp --> mcpServers
  im --> channelsMgr
  gh --> channelsMgr
  channelsMgr --> imPlatforms
  gh --> github
  lark --> imPlatforms
  know --> knowServers
  know --> toolsPy
  tui --> client
  client --> llm
  sbx --> sandboxC
  gitpr --> sbx
```

### Skills
What: load skills from skills/public and skills/custom into the agent, call them with /slash commands, browse and toggle them in the capability center, install from an archive and export custom skills.
Entry points: /workspace/capabilities, slash commands in the composer, /api/skills
Files: backend/packages/harness/deerflow/skills/**, backend/app/gateway/routers/skills.py, backend/app/gateway/skill_export.py, backend/packages/harness/deerflow/agents/middlewares/skill_activation_middleware.py, frontend/src/core/skills/**, frontend/src/components/workspace/capabilities/skill-gallery.tsx, frontend/src/components/workspace/skill-usage/**, frontend/src/components/workspace/slash-skill-chip.tsx, contracts/slash_skill_contract.json
Data: skills/public, skills/custom, extensions_config.json (enabled state)
External: none
Tests: backend/tests/test_lead_agent_skills.py, backend/tests/test_slash_skills.py, backend/tests/test_skills_bundled.py, backend/tests/test_skill_export.py, backend/tests/blocking_io/test_skills_install.py, frontend/tests/unit/core/skills/export.test.ts, frontend/tests/e2e/skills-settings.spec.ts

### Create and review skills
What: the agent writes and edits skills through skill_manage as reviewed mutations, and skill-creator, skill-reviewer and find-skills help author, review and discover them.
Entry points: skill_manage tool, review_skill_package tool, /api/skill-mutations, python -m deerflow.skills.review
Files: backend/packages/harness/deerflow/tools/skill_manage_tool.py, backend/packages/harness/deerflow/skills/mutations/**, backend/packages/harness/deerflow/skills/review/**, backend/app/gateway/routers/skill_mutations.py, backend/packages/harness/deerflow/tools/builtins/review_skill_package_tool.py, skills/public/skill-creator/**, skills/public/skill-reviewer/**, skills/public/find-skills/**, contracts/skill_review/**
Data: skill_mutation_owners, skill_mutation_operations, skill_mutation_proposals, skill_mutation_assets and skill_mutation_scan_attempts tables, skills/custom
External: none
Tests: backend/tests/test_skill_manage_tool.py, backend/tests/test_skill_mutation_guard.py, backend/tests/test_skill_review_core.py, backend/tests/test_skill_reviewer_public_skill.py, tests/skills/test_skill_creator_frontmatter.py

### Skill learning loop
What: with skill_evolution on, a long run (or one that loaded a custom skill) gets one reminder before its final answer to save or patch a skill with skill_manage, unless the run is unattended and the change would be refused; every skill load is counted in a per-user ledger; a daily curator switches off agent-written skills nobody loaded for archive_unused_after_days.
Entry points: the end-of-run review, skill_manage tool, skill loads (read_file of a SKILL.md, slash activation)
Files: backend/packages/harness/deerflow/skills/learning.py, backend/packages/harness/deerflow/tools/skill_manage_tool.py, backend/packages/harness/deerflow/agents/middlewares/completion_review_middleware.py, backend/packages/harness/deerflow/agents/middlewares/skill_usage.py, backend/packages/harness/deerflow/config/skill_evolution_config.py
Data: the per-user skill ledger, per-user skill enabled state, skill history (.history/*.jsonl)
External: none
Tests: backend/tests/test_skill_learning_ledger.py, backend/tests/test_completion_review_middleware.py, backend/tests/test_skill_manage_tool.py

### Bundled research skills
What: the research, analysis and writing skills that ship in skills/public (deep research, GitHub research, data analysis, consulting analysis, paper and literature review, frontend and web design, Vercel deploy and others).
Entry points: the skills by name or slash command
Files: skills/public/deep-research/**, skills/public/github-deep-research/**, skills/public/data-analysis/**, skills/public/consulting-analysis/**, skills/public/academic-paper-review/**, skills/public/systematic-literature-review/**, skills/public/frontend-design/**, skills/public/web-design-guidelines/**, skills/public/vercel-deploy/**, skills/public/code-documentation/**, skills/public/bootstrap/**, skills/public/claude-to-deerflow/**, skills/public/surprise-me/**
Data: thread workspace
External: the services each skill names (GitHub, Vercel, ...)
Tests: tests/skills/test_data_analysis_json_export.py, tests/skills/test_github_deep_research.py, tests/skills/test_github_research_issues.py, backend/tests/test_skills_bundled.py, tests/skills/test_claude_to_deerflow.py

### Bundled coding skills
What: coding-discipline skills that ship in skills/public: systematic debugging, test-driven development, requesting code review, receiving code review, simplify code, spike, subagent-driven development, writing plans, repo-change-cycle (sets a repository up with a feature map and a three-level change cycle from the bundled setup brief), and two that hand the model a script's result: repo-map (a ranked, budgeted outline of a repository) and verification-before-completion (a repository's own check commands and a digest of a long log).
Entry points: the skills by name or slash command
Files: skills/public/systematic-debugging/**, skills/public/test-driven-development/**, skills/public/requesting-code-review/**, skills/public/simplify-code/**, skills/public/spike/**, skills/public/subagent-driven-development/**, skills/public/repo-change-cycle/**, skills/public/repo-map/**, skills/public/verification-before-completion/**, skills/public/writing-plans/**, skills/public/receiving-code-review/**, backend/packages/harness/deerflow/skills/describe.py
Data: thread workspace
External: none
Tests: tests/skills/test_coding_skills.py, tests/skills/test_offload_skills.py, backend/tests/test_change_cycle_doc.py, backend/tests/test_context_fit_critical.py

### Git and pull-request workflow
What: a bundled skill that takes a change in the sandbox through branch, commit, push and pull request.
Entry points: the git-pr-workflow skill
Files: skills/public/git-pr-workflow/**
Data: the cloned repository in the sandbox
External: GitHub (git remote, gh CLI)
Tests: tests/skills/test_git_pr_workflow.py

### MCP servers
What: connect MCP servers (shared or personal, with OAuth, each user signing in to a shared server from their own browser), expose their tools through deferred tool search, and follow long-running MCP tasks in the background tasks panel. A custom agent can hold its own credential for a server, and an administrator sets at run time which users and agent versions may use it.
Entry points: capability center MCP manager, /api/mcp/config, /api/mcp/personal/config, /api/mcp/user-oauth, /api/mcp/agent-auth, /api/threads/{thread_id}/mcp-tasks
Files: backend/packages/harness/deerflow/mcp/**, backend/app/gateway/routers/mcp.py, backend/app/gateway/routers/personal_mcp.py, backend/app/gateway/routers/mcp_tasks.py, backend/app/mcp_tasks/**, backend/packages/harness/deerflow/tools/builtins/tool_search.py, backend/packages/harness/deerflow/tools/builtins/background_tasks_tool.py, frontend/src/core/mcp/**, frontend/src/components/workspace/capabilities/mcp-plugin-manager.tsx, frontend/src/core/background-tasks/**, backend/app/gateway/routers/mcp_user_oauth.py, backend/app/gateway/routers/mcp_agent_auth.py, backend/packages/harness/deerflow/persistence/mcp_agent_grants/**, frontend/src/components/workspace/capabilities/mcp-user-connections.tsx
Data: extensions_config.json (mcpServers), mcp_oauth_tokens, mcp_agent_grants and mcp_tasks tables
External: MCP servers
Tests: backend/tests/test_mcp_client_config.py, backend/tests/test_mcp_cache.py, backend/tests/test_personal_mcp.py, backend/tests/test_tool_search.py, backend/tests/test_run_worker_mcp_tasks.py, frontend/tests/unit/core/mcp/api.test.ts, frontend/tests/e2e/mcp-settings.spec.ts, backend/tests/test_mcp_browser_oauth_protocol.py, backend/tests/test_mcp_agent_auth.py

### IM channels
What: talk to the agent from Slack, Telegram, Feishu, DingTalk, Discord, QQ, WeChat, WeCom or Buzz; connections are managed in Settings: Channels and replies stream back into the chat.
Entry points: Settings: Channels, /api/channels, the IM platforms
Files: backend/app/channels/**, backend/app/gateway/routers/channels.py, backend/app/gateway/routers/channel_connections.py, backend/app/gateway/routers/im_notification_preferences.py, backend/packages/harness/deerflow/persistence/channel_connections/**, frontend/src/components/workspace/channels/**, frontend/src/core/channels/**, frontend/src/components/workspace/settings/channels-settings-page.tsx
Data: channel_connections, channel_runtime_configs, channel_thread_bindings and channel_leases tables
External: Slack, Telegram, Feishu/Lark, DingTalk, Discord, QQ, WeChat, WeCom and Nostr (Buzz) APIs
Tests: backend/tests/test_channels_router.py, backend/tests/test_channel_connections_router.py, backend/tests/test_slack_channel_lifecycle.py, backend/tests/test_telegram_reply_threads.py, backend/tests/test_feishu_parser.py, frontend/tests/e2e/channels.spec.ts

### GitHub agents
What: a GitHub App delivers issue and pull-request events by webhook, and agents answer and act on them under configured triggers.
Entry points: POST /api/webhooks/github
Files: backend/app/gateway/github/**, backend/app/gateway/routers/github_webhooks.py, backend/app/channels/github.py, backend/packages/harness/deerflow/persistence/webhook_delivery/**
Data: webhook_deliveries table
External: GitHub App API
Tests: backend/tests/test_github_webhooks.py, backend/tests/test_github_dispatcher.py, backend/tests/test_github_channel.py, backend/tests/test_github_triggers.py

### Lark integration
What: install and authorize the Lark (Feishu) CLI so the agent can use Lark documents and messages through a credential broker.
Entry points: capability center Lark settings, /api/integrations/lark
Files: backend/packages/harness/deerflow/integrations/**, backend/app/gateway/routers/integrations.py, frontend/src/core/integrations/**, frontend/src/components/workspace/capabilities/lark-plugin-settings.tsx, docker/lark-cli-broker/**, docker/lark-cli-init/**
Data: Lark credentials in the broker
External: Lark/Feishu open platform
Tests: backend/tests/test_lark_broker.py, backend/tests/test_lark_auth_singleflight.py, frontend/tests/unit/core/integrations/lark/api.test.ts, frontend/tests/e2e/integrations.spec.ts

### Extensions and plugins
What: operator-installed extension packages add tools, pages (listed under Extensions, or right under Democracy with navigation.placement start), artifact previews and mentions (a plugin tool can hand a file to its conversation), browsed in the capability center, which also lists the public Extension Registry (NEXT_PUBLIC_EXTENSION_REGISTRY_URL; empty turns it off) and gives each extension a detail page. A plugin's backend can run agents and page a thread's durable message feed (AgentRuns, list_messages since API 0.2.16), name the output folders its page shows so a run that skipped present_files is not failed for them, and read a failed run's reason (AgentRun.error, API 0.2.17) and the host's step ceiling (HostPolicySnapshot.max_recursion_limit, API 0.2.19; read per action call from ActionContext.policy, API 0.2.20, so a ceiling changed in Settings shows without a restart), register document converters and run-event stores (API 0.2.21), read which model an agent was built for (AgentBuildContext.model, API 0.2.22), say that a run's input is what the user typed (USER_WRITTEN_INPUT_CONTEXT_KEY, API 0.2.23; otherwise memory does not learn from it), and a page can mount the chat's model controls per document key with an initial selection (composerControls) and store the user's files in a thread's uploads through the chat's upload route, write-only (threadUploads).
Entry points: /workspace/capabilities, /workspace/extensions/[namespace]/[surface_id], /api/plugins, /api/capabilities, plugins: in config.yaml
Files: backend/packages/harness/deerflow/extensions/**, backend/packages/extension-api/**, backend/packages/harness/deerflow/capabilities/**, backend/app/gateway/routers/plugins.py, backend/app/gateway/routers/capabilities.py, backend/app/gateway/extension_artifacts.py, backend/app/gateway/extension_agent_runs.py, frontend/src/core/extensions/**, frontend/src/components/workspace/capabilities/**, frontend/src/components/workspace/plugin-surfaces.tsx, examples/**
Data: extension_execution_leases table, extension state
External: the Extension Registry on deer-flow.github.io (read by the browser)
Tests: backend/tests/test_extension_loader.py, backend/tests/test_extension_manager.py, backend/tests/test_extension_isolation.py, backend/tests/test_extension_injection.py, backend/tests/test_cad_design_end_to_end.py, backend/tests/test_plugin_tools.py, backend/tests/test_capability_api.py, backend/tests/test_extension_api_contracts.py, backend/tests/test_extension_policy.py, backend/tests/test_extension_agent_runs.py, backend/tests/blocking_io/test_extension_list_messages.py, frontend/tests/unit/core/extensions/actions.dom.test.tsx, frontend/tests/unit/core/extensions/pages.test.ts, frontend/tests/unit/core/extensions/actions.test.ts, frontend/tests/unit/core/extensions/registry.test.ts, frontend/tests/unit/core/extensions/services.test.ts, frontend/tests/unit/core/extensions/composer-controls.test.ts, frontend/tests/unit/core/extensions/surfaces.dom.test.ts, frontend/tests/unit/components/workspace/plugin-page.dom.test.tsx, frontend/tests/unit/components/workspace/plugin-composer-controls.dom.test.tsx, frontend/tests/unit/components/workspace/plugin-thread-usage.dom.test.tsx, frontend/tests/unit/components/workspace/workspace-header.dom.test.tsx, frontend/tests/e2e/capability-center.spec.ts, frontend/tests/unit/core/extensions/catalog.test.ts, frontend/tests/unit/components/workspace/capabilities/extension-gallery.dom.test.tsx, frontend/tests/e2e/extension-detail.spec.ts, frontend/tests/e2e/bookmark-plugin.spec.ts

### Web search
What: web_search is a pluggable dispatcher, Tavily first with the bundled self-hosted SearXNG behind it (or SearXNG alone with no key), that reports a blocked engine as an error instead of an empty result; DeepSeek is one of the other providers, and domain filters narrow a search.
Entry points: web_search and image_search tools
Files: backend/packages/harness/deerflow/community/web_search/**, backend/packages/harness/deerflow/community/searxng/**, backend/packages/harness/deerflow/community/tavily/**, backend/packages/harness/deerflow/community/ddg_search/**, scripts/detect_searxng.py, scripts/searxng.sh, docker/searxng/**, frontend/src/components/workspace/citations/**, backend/packages/harness/deerflow/community/deepseek/**, backend/packages/harness/deerflow/community/search_filters.py
Data: none
External: SearXNG on loopback port 8088, Tavily and other search APIs
Tests: backend/tests/test_web_search_dispatcher.py, backend/tests/test_searxng_client.py, backend/tests/test_detect_searxng.py, backend/tests/test_tavily_tools.py, backend/tests/test_search_fetch_defaults.py, frontend/tests/e2e/web-search-results.spec.ts, backend/tests/test_community_config_bool.py, backend/tests/test_community_config_int.py, backend/tests/test_deepseek_tools.py, backend/tests/test_search_filters.py

### Web fetch
What: web_fetch reads pages through a local Camoufox stealth browser by default (geoip, humanize, block_webrtc), with Jina and other readers as alternatives; the Jina and Crawl4AI readers flag a page they could not read whole (drawn by JavaScript, charts, embedded frames, cut short), so the agent can move to the browser.
Entry points: web_fetch tool
Files: backend/packages/harness/deerflow/community/web_fetch/**, backend/packages/harness/deerflow/community/camoufox_fetch/**, backend/packages/harness/deerflow/community/jina_ai/**, backend/packages/harness/deerflow/community/url_safety.py, backend/packages/harness/deerflow/utils/readability.py, scripts/ensure_camoufox.py, backend/packages/harness/deerflow/community/fetch_signals.py
Data: none
External: the fetched sites, Jina reader when configured
Tests: backend/tests/test_web_fetch_dispatcher.py, backend/tests/test_camoufox_fetch.py, backend/tests/test_camoufox_stealth_options.py, backend/tests/test_ensure_camoufox.py, backend/tests/test_camoufox_runtime_deps.py, backend/tests/test_jina_client.py, backend/tests/test_community_config_bool.py, backend/tests/test_community_config_int.py, backend/tests/test_web_fetch_escalation_signals.py

### Sandbox and file tools
What: the local sandbox offers the file tools only; bash needs a per-thread container or a remote provider (E2B, BoxLite, boxd, OpenSandbox, Tenki, veFaaS), with clone-and-run of repos, exposed ports, debuggers, optional KVM and private GitHub access.
Entry points: bash, read_file, write_file, str_replace, ls and search tools, make sandbox-enable, repo-runner skill
Files: backend/packages/harness/deerflow/sandbox/**, backend/packages/harness/deerflow/community/aio_sandbox/**, backend/packages/harness/deerflow/config/sandbox_config.py, scripts/sandbox_toggle.py, scripts/sandbox_cad_image.sh, scripts/sandbox-mode.sh, scripts/sandbox-preflight.sh, scripts/setup-sandbox.sh, docker/docker-compose.sandbox.yml, docker/provisioner/**, skills/public/repo-runner/**
Data: thread workspace, uploads and outputs directories, sandbox containers
External: Docker or a remote sandbox provider
Tests: backend/tests/test_sandbox_tools_security.py, backend/tests/test_local_sandbox_command_timeout.py, backend/tests/test_aio_sandbox_provider.py, backend/tests/test_aio_sandbox_git_credentials.py, backend/tests/test_sandbox_toggle.py, backend/tests/test_sandbox_cad_image_script.py, backend/tests/test_docker_sandbox_mode_detection.py, backend/tests/test_provisioner_mount_contract.py, backend/tests/test_sandbox_preflight_script.py, backend/tests/test_serve_preflight_config.py, backend/tests/test_setup_sandbox.py, backend/tests/test_sandbox_catalog.py, backend/tests/test_sandbox_config_validation.py, backend/tests/test_boxd_sandbox_provider.py, backend/tests/test_vefaas_sandbox_provider.py

### Browser control
What: the agent drives a real browser in the sandbox while you watch (and can take over) in the live browser view.
Entry points: browser automation tools, browser view panel, /api/threads/{thread_id}/browser
Files: backend/packages/harness/deerflow/community/browser_automation/**, backend/app/gateway/routers/browser.py, backend/app/gateway/browser_capability.py, frontend/src/components/workspace/browser-view/**, backend/app/gateway/stream_auth.py
Data: browser outputs in the thread directory
External: the sites visited
Tests: backend/tests/test_browser_router.py, backend/tests/test_browser_automation.py, frontend/tests/unit/components/workspace/browser-view/browser-view-panel.dom.test.tsx, frontend/tests/e2e/browser-feature.spec.ts

### Computer Use
What: opt-in and off by default (`computer_use.enabled`): the lead agent sees and operates a desktop, either a remote runtime (`remote_cua`, for example the bundled desktop bridge) or allowed apps on this machine (`local_cua_driver`). Every session starts with a tool approval and holds a lease that expires, you can watch it live and take over, and subagents never get the tools. It needs a single Gateway process, and the internet switch blocks it.
Entry points: computer_* tools, the Capability Center panel (Computer use), GET and DELETE /api/threads/{thread_id}/computer/session, WebSocket /api/threads/{thread_id}/computer/stream
Files: backend/packages/harness/deerflow/computer/**, backend/packages/harness/deerflow/community/cua/**, backend/packages/harness/deerflow/config/computer_use_config.py, backend/packages/harness/deerflow/tracing/sanitization.py, backend/app/gateway/routers/computer.py, backend/app/gateway/computer_capability.py, backend/app/gateway/stream_auth.py, frontend/src/core/computer/**, frontend/src/core/capabilities/computer-use.ts, frontend/src/components/workspace/computer/**, frontend/src/components/workspace/messages/computer-takeover-card.tsx, frontend/src/components/workspace/capabilities/computer-use-plugin-settings.tsx, docker/desktop-bridge/**, docker/docker-compose.desktop-bridge.yaml, docker/provisioner/desktop.py, deploy/helm/deer-flow/templates/computer-desktop.yaml
Data: none (sessions and leases live in the Gateway process)
External: the desktop runtime, cua-driver when the local driver is installed
Tests: backend/tests/test_computer_capability.py, backend/tests/test_computer_middleware.py, backend/tests/test_computer_policy.py, backend/tests/test_computer_router.py, backend/tests/test_computer_session.py, backend/tests/test_computer_tools.py, backend/tests/test_computer_use_config.py, backend/tests/blocking_io/test_computer_tools.py, backend/tests/test_cua_installer.py, backend/tests/test_cua_local_backend.py, backend/tests/test_cua_remote_backend.py, backend/tests/test_desktop_bridge.py, backend/tests/test_provisioner_desktop.py, frontend/tests/unit/core/computer/api.test.ts, frontend/tests/unit/core/computer/input.test.ts, frontend/tests/unit/core/computer/protocol.test.ts, frontend/tests/unit/core/computer/stream-state.test.ts, frontend/tests/unit/core/computer/takeover.test.ts, frontend/tests/unit/components/workspace/computer/computer-session-panel.dom.test.tsx, frontend/tests/unit/components/workspace/computer/context.dom.test.tsx, frontend/tests/unit/components/workspace/computer/use-computer-stream.dom.test.tsx, frontend/tests/unit/components/workspace/messages/computer-takeover-card.dom.test.tsx, frontend/tests/unit/components/workspace/capabilities/computer-use-plugin-settings.dom.test.tsx, frontend/tests/unit/components/workspace/capabilities/computer-use-status.test.ts

### Knowledge retrieval
What: read-only knowledge sources (LightRAG and RAGFlow built in, WeKnora and others as extensions from the Extension Registry) that the agent searches and cites, scoped per agent or per run.
Entry points: knowledge scope selector, /api/knowledge, knowledge tools
Files: backend/packages/harness/deerflow/knowledge/**, backend/packages/harness/deerflow/community/lightrag/**, backend/packages/harness/deerflow/community/ragflow/**, backend/app/gateway/routers/knowledge.py, backend/app/gateway/knowledge_scope_admission.py, frontend/src/core/knowledge/**, frontend/src/components/workspace/knowledge-scope-selector.tsx, contracts/knowledge_sources.v1.json
Data: none (sources are external)
External: LightRAG, RAGFlow, WeKnora servers
Tests: backend/tests/test_knowledge_router.py, backend/tests/test_knowledge_contract.py, backend/tests/test_lightrag_tools.py, backend/tests/test_ragflow_tools.py, frontend/tests/e2e/knowledge-scope.spec.ts

### Terminal UI
What: chat with DeerFlow from a terminal with a composer, command palette and input history.
Entry points: python -m deerflow.tui
Files: backend/packages/harness/deerflow/tui/**
Data: TUI session files
External: LLM providers (through the embedded client)
Tests: backend/tests/test_tui_app.py, backend/tests/test_tui_cli.py, backend/tests/test_tui_composer.py

### Embedded client and API
What: use the agent from Python (DeerFlowClient), from LangGraph Studio and LangGraph-compatible assistants routes, or over the Gateway API with personal access tokens.
Entry points: deerflow.client.DeerFlowClient, /api/assistants, backend/langgraph.json
Files: backend/packages/harness/deerflow/client.py, backend/app/gateway/langgraph_studio.py, backend/app/gateway/routers/assistants_compat.py, backend/langgraph.json, backend/packages/harness/deerflow/persistence/personal_access_tokens/**
Data: personal_access_tokens table
External: LLM providers
Tests: backend/tests/test_client.py, backend/tests/test_client_e2e.py, backend/tests/test_langgraph_studio_routes.py, backend/tests/test_pat_auth.py
