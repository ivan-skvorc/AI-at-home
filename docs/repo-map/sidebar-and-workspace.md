# Sidebar and workspace

```mermaid
flowchart LR
  subgraph fold [Sidebar chat folders]
    folderRow["chat-folder-row.tsx"]
  end
  subgraph navmenu [Customize the sidebar menu]
    navDialog["nav-customize-dialog.tsx"]
  end
  subgraph sel [Select several chats]
    selToolbar["sidebar-selection-toolbar.tsx"]
  end
  subgraph subconv [Sub-conversations]
    childModel["thread-children.ts"]
  end
  subgraph clean [Clean-up mode]
    cleanDialog["chat-cleanup-dialog.tsx"]
  end
  subgraph convTitles [Conversation titles]
    autoRename["thread-auto-rename.tsx"]
  end
  subgraph files [Conversation files and shared folders]
    filesBtn["Files button"]
  end
  subgraph upl [Upload files]
    uploadsApi["POST /api/threads/{id}/uploads"]
  end
  subgraph art [Artifacts and previews]
    artPanel["artifact-viewer.tsx"]
  end
  subgraph cadprev [CAD model preview]
    cadViewer["deerflow-extension-cad-preview"]
  end
  subgraph proj [Projects]
    projPage["/workspace/projects/[id]"]
  end
  subgraph srch [Search conversations]
    palette["command-palette.tsx"]
  end
  subgraph share [Share and export a conversation]
    shareDialog["thread-share-dialog.tsx"]
  end
  subgraph trash [Archive and trash]
    trashPage["/workspace/trash"]
  end
  subgraph agent [Custom agents]
    agentsPage["/workspace/agents"]
  end
  subgraph genag [Generate an agent from history]
    genPage["/workspace/agents/generate"]
  end
  subgraph sched [Scheduled tasks]
    schedPage["/workspace/scheduled-tasks"]
  end
  subgraph pwa [Installable PWA and push notifications]
    sw["public/sw.js"]
  end
  subgraph appear [Appearance and language]
    appearPage["Settings: Appearance"]
  end
  subgraph changes [Review workspace changes]
    changesPanel["changes panel"]
  end
  subgraph docs [Docs site and landing page]
    landing["/ and /[lang]/docs"]
  end
  sidebar[["workspace-sidebar.tsx (ALL)"]]
  recentList[["recent-chat-list.tsx"]]
  threadsRouter[["routers/threads.py"]]
  settingsRouter[["routers/settings.py"]]
  uiState[["config/user_ui_state.py"]]
  localSettings[["core/settings/local.ts (ALL)"]]
  oneshot[["utils/oneshot_llm.py"]]
  fileIcons[["file-name.tsx / file-type-icon.tsx"]]
  llm{{"LLM providers"}}
  pushSvc{{"Web Push services"}}
  ghStars{{"GitHub stars API"}}
  threadMeta[("threads_meta")]
  uiStore[("per-user UI state")]
  sandboxFs[("thread workspace on disk")]
  projDb[("projects, project_documents")]
  shareDb[("thread_shares")]
  agentDb[("agents, agent_shares, SOUL.md files")]
  fold --> recentList
  sel --> recentList
  subconv --> recentList
  subconv --> threadMeta
  fold --> sidebar
  sel --> sidebar
  navmenu --> sidebar
  navmenu --> localSettings
  sched --> recentList
  fold --> settingsRouter
  convTitles --> settingsRouter
  settingsRouter --> uiState
  uiState --> uiStore
  pwa --> uiState
  clean --> threadsRouter
  convTitles --> threadsRouter
  fold --> threadsRouter
  threadsRouter --> threadMeta
  clean --> oneshot
  convTitles --> oneshot
  oneshot --> llm
  genag --> llm
  files --> fileIcons
  upl --> fileIcons
  art --> fileIcons
  files --> sandboxFs
  upl --> sandboxFs
  art --> sandboxFs
  cadprev --> artPanel
  changes --> sandboxFs
  pwa --> pushSvc
  sched --> threadMeta
  trash --> threadMeta
  trash --> projDb
  proj --> projDb
  srch --> threadMeta
  share --> shareDb
  agent --> agentDb
  appear --> localSettings
  docs --> ghStars
```

### Sidebar chat folders
What: the chat list is a tree of folders and subfolders up to five levels; a filed chat lives inside its folder, chats and folders drag around, and the virtualized list scrolls to the right rows.
Entry points: sidebar New folder, drag and drop, GET/PUT /api/settings/chat-folders
Files: frontend/src/components/workspace/chat-folder-row.tsx, frontend/src/components/workspace/recent-chat-list.tsx, frontend/src/components/workspace/thread-list-virtualizer.tsx, frontend/src/components/workspace/workspace-nav-chat-list.tsx, frontend/src/core/threads/chat-folders.ts, frontend/src/core/threads/use-chat-folders.ts, frontend/src/core/threads/dnd.ts, frontend/src/core/threads/thread-list-model.ts, backend/app/gateway/routers/settings.py, backend/packages/harness/deerflow/config/user_ui_state.py
Data: per-user UI state (folder tree), threads_meta
External: none
Tests: backend/tests/test_chat_folders_settings_router.py, backend/tests/test_user_ui_state.py, frontend/tests/unit/core/threads/chat-folders.test.ts, frontend/tests/unit/core/threads/use-chat-folders.dom.test.tsx, frontend/tests/unit/components/workspace/thread-list-scroll-margin.dom.test.tsx, frontend/tests/e2e/sidebar-chat-folders.spec.ts

### Customize the sidebar menu
What: choose which pages the sidebar shows and in what order: More, then Customize menu, drags or arrow-moves entries between the menu and the More list, and an entry the deployment does not offer stays hidden. New chat is pinned. The fork's Spend page is one of the entries.
Entry points: sidebar More menu, Customize menu
Files: frontend/src/components/workspace/nav-registry.ts, frontend/src/components/workspace/nav-customize-dialog.tsx, frontend/src/components/workspace/nav-gate.ts, frontend/src/components/workspace/workspace-nav-chat-list.tsx, frontend/src/core/settings/nav-layout.ts
Data: per-browser local settings (`navLayout` in `deerflow.local-settings`)
External: none
Tests: frontend/tests/unit/components/workspace/nav-registry.test.ts, frontend/tests/unit/components/workspace/nav-customize-dialog.test.ts, frontend/tests/unit/components/workspace/nav-customize-dialog.dom.test.tsx, frontend/tests/unit/components/workspace/workspace-nav-chat-list.dom.test.tsx, frontend/tests/unit/core/settings/nav-layout.test.ts, frontend/tests/unit/core/settings/nav-layout-store.test.ts, frontend/tests/e2e/sidebar-customization.spec.ts

### Select several chats
What: Select puts a checkbox on every sidebar row (Shift-click for a range); move the batch into a folder or a new folder, archive or delete it.
Entry points: sidebar Select button, chat row menu
Files: frontend/src/components/workspace/sidebar-selection.tsx, frontend/src/components/workspace/sidebar-selection-toolbar.tsx, frontend/src/components/workspace/thread-bulk-delete-dialog.tsx, frontend/src/components/workspace/workspace-sidebar-frame.tsx, frontend/src/core/threads/thread-selection.ts, frontend/src/core/threads/bulk.ts, frontend/src/core/threads/archive.ts
Data: threads_meta, per-user UI state
External: none
Tests: frontend/tests/unit/core/threads/thread-selection.test.ts, frontend/tests/unit/core/threads/bulk-thread-actions.dom.test.tsx, frontend/tests/unit/components/workspace/sidebar-selection.dom.test.tsx, frontend/tests/e2e/sidebar-multi-select.spec.ts

### Sub-conversations
What: the conversations an extension created for a chat (each agent() step of a Script workflows run) are listed under it in the sidebar, collapsed by default behind an arrow with a count, and follow its pin, folder and project; deleting or archiving the chat leaves them at the top level, and the steps of a chat the lists hide stay hidden.
Entry points: the sidebar parent row's arrow, a sub-conversation's URL (opens its groups), AgentRuns.create_thread(parent_thread_id=...)
Files: frontend/src/core/threads/thread-children.ts, frontend/src/core/threads/use-expanded-parents.ts, frontend/src/core/threads/use-sidebar-thread-list.ts, frontend/src/core/threads/origin.ts, frontend/src/core/threads/thread-list-model.ts, frontend/src/core/threads/thread-search-query.ts, frontend/src/components/workspace/recent-chat-list.tsx, frontend/src/components/workspace/projects-section.tsx, contracts/thread_origin_contract.json
Data: threads_meta (deerflow_parent_thread_id, deerflow_origin), the open groups per browser (localStorage deerflow.sidebar.expanded-parents)
External: none
Tests: frontend/tests/unit/core/threads/thread-children.test.ts, frontend/tests/unit/core/threads/thread-list-model.test.ts, frontend/tests/unit/core/threads/thread-search-query.test.ts, frontend/tests/unit/core/threads/origin.test.ts, frontend/tests/unit/components/workspace/recent-chat-list.dom.test.tsx, frontend/tests/unit/components/workspace/sidebar-selection.dom.test.tsx, backend/tests/test_run_origin.py, backend/tests/test_threads_router.py, frontend/tests/e2e/sidebar-extension-children.spec.ts

### Clean-up mode
What: a model you pick reads the selected conversations (or your 200 most recent), suggests clearer titles and files them into folders, shown as a preview you accept.
Entry points: Clean up... in the selection toolbar, POST /api/threads/{thread_id}/organize/suggest, POST /api/chat-organize/consolidate
Files: frontend/src/components/workspace/chat-cleanup/**, frontend/src/core/threads/chat-organize.ts, backend/app/gateway/routers/chat_organize.py, backend/packages/harness/deerflow/utils/chat_organize.py, backend/packages/harness/deerflow/runtime/aux_usage.py
Data: threads_meta titles, per-user folder tree, auxiliary usage counters
External: LLM providers
Tests: backend/tests/test_chat_organize.py, backend/tests/test_chat_organize_router.py, frontend/tests/unit/core/threads/chat-organize.test.ts, frontend/tests/unit/components/workspace/chat-cleanup/chat-cleanup-dialog.dom.test.tsx, frontend/tests/e2e/chat-cleanup.spec.ts

### Conversation titles
What: automatic titles that cost no model call by default (or use a cheap model, or are off), saved to your account, plus an Auto rename button that names a chat from what is in it now.
Entry points: Settings: Conversation titles, chat header Auto rename, POST /api/threads/{thread_id}/title/suggest
Files: backend/packages/harness/deerflow/agents/middlewares/title_middleware.py, backend/packages/harness/deerflow/config/title_config.py, backend/packages/harness/deerflow/utils/title_transcript.py, backend/app/gateway/routers/threads.py, backend/app/gateway/routers/settings.py, frontend/src/components/workspace/thread-auto-rename.tsx, frontend/src/components/workspace/thread-title.tsx, frontend/src/components/workspace/settings/auto-title-settings-page.tsx, frontend/src/core/settings/auto-title-sync.ts, frontend/src/core/threads/auto-rename.ts
Data: threads_meta title, per-user UI state (title preference)
External: LLM providers (when a title model is set)
Tests: backend/tests/test_auto_title_preference.py, backend/tests/test_auto_title_settings_router.py, backend/tests/test_title_middleware_core_logic.py, backend/tests/test_thread_title_suggest.py, frontend/tests/unit/core/threads/auto-title.test.ts, frontend/tests/unit/components/workspace/thread-auto-rename.dom.test.tsx, frontend/tests/e2e/auto-title-settings.spec.ts

### Conversation files and shared folders
What: a Files explorer per conversation (workspace, uploads, outputs) and a record of which conversations wrote to a shared sandbox mount, with an edit log and an orphan offer on delete.
Entry points: chat header Files button, GET /api/threads/{thread_id}/files, /api/folder-ledger
Files: backend/app/gateway/routers/thread_files.py, backend/app/gateway/routers/folder_ledger.py, backend/packages/harness/deerflow/folder_ledger/**, backend/packages/harness/deerflow/agents/middlewares/folder_ledger_middleware.py, frontend/src/components/workspace/thread-files/**, frontend/src/components/workspace/folder-ledger/**, frontend/src/core/thread-files/**, frontend/src/core/folder-ledger/**
Data: thread workspace on disk, folder_ledger_folders, folder_ledger_events, folder_ledger_touches and folder_ledger_dismissals tables
External: none
Tests: backend/tests/test_thread_files_router.py, backend/tests/test_folder_ledger_middleware.py, backend/tests/test_folder_ledger_router.py, frontend/tests/unit/components/workspace/thread-files/thread-shared-folders.dom.test.tsx, frontend/tests/e2e/thread-files.spec.ts, frontend/tests/e2e/folder-ledger.spec.ts

### Upload files
What: attach files to a message; PDF, DOCX, PPTX and XLSX uploads are converted to Markdown (pymupdf4llm) so the agent can read them, and an extension can register a converter for more formats. Files attached to a message that waits its turn are held outside the sandbox until its run starts. A plugin page stores files through the same route (threadUploads, write-only), as the CAD design page does for a sketch or photo and for a design changed by hand.
Entry points: composer attachment button, POST /api/threads/{thread_id}/uploads
Files: backend/app/gateway/routers/uploads.py, backend/app/gateway/upload_ingestion.py, backend/packages/harness/deerflow/uploads/**, backend/packages/harness/deerflow/agents/middlewares/uploads_middleware.py, backend/packages/harness/deerflow/utils/file_conversion.py, frontend/src/core/uploads/**, frontend/src/components/workspace/input-attachment.tsx, backend/app/gateway/run_input_files.py, backend/app/gateway/run_input_cleanup.py
Data: thread uploads directory
External: none
Tests: backend/tests/test_uploads_router.py, backend/tests/test_uploads_manager.py, backend/tests/test_uploads_middleware_core_logic.py, frontend/tests/unit/core/uploads/api.test.ts, frontend/tests/e2e/file-transfer.spec.ts, backend/tests/test_file_conversion.py, backend/tests/test_run_inputs.py

### Artifacts and previews
What: files the agent presents open in the artifact panel with previews for Markdown, code, tables, images and, through preview extensions, GLB and STL models (the bundled CAD model preview) and Word, Excel and PowerPoint (office preview, installed from the Extension Registry), and download as files or an archive; a file over the 25 MiB preview limit says so and offers the download. A passage selected in a preview can be quoted to the agent or sent to the sidecar for a rewrite.
Entry points: artifact panel, /artifacts/view, GET /api/threads/{thread_id}/artifacts/{path}
Files: backend/app/gateway/routers/artifacts.py, backend/app/gateway/artifact_archive.py, backend/packages/harness/deerflow/tools/builtins/present_file_tool.py, backend/packages/harness/deerflow/agents/middlewares/artifact_capture_middleware.py, frontend/src/components/workspace/artifacts/**, frontend/src/core/artifacts/**, frontend/src/app/artifacts/**, frontend/src/components/workspace/sidecar/artifact-rewrite-review.tsx
Data: thread outputs directory
External: none
Tests: backend/tests/test_artifacts_router.py, backend/tests/test_artifact_capture_middleware.py, backend/tests/test_artifact_archive.py, frontend/tests/unit/core/artifacts/api.test.ts, frontend/tests/unit/core/artifacts/binary-preview.test.ts, frontend/tests/unit/components/workspace/artifacts/plugin-artifact-preview.dom.test.tsx, frontend/tests/e2e/artifact-preview.spec.ts, frontend/tests/e2e/cad-preview.spec.ts, frontend/tests/unit/components/workspace/artifacts/artifact-selection.dom.test.tsx, frontend/tests/unit/core/artifacts/selection.test.ts, frontend/tests/e2e/artifact-selection.spec.ts

### CAD model preview
What: a `.glb` or `.stl` file, the CAD design page's versions among them, opens as a model you can rotate in the artifact panel, the reader and the Files view, with its bounding box in millimetres and no motion of its own; a bundled browser extension (three.js) parses each file in a Worker that checks every count before it allocates, and the original still downloads.
Entry points: artifact panel, /artifacts/view, the Files view; make extension-disable NAME=cad-preview
Files: examples/deerflow-extension-cad-preview/**, backend/extensions/sources/deerflow-extension-cad-preview/**
Data: thread outputs directory (read through the artifact route)
External: none (three.js is bundled; nothing is fetched from a CDN)
Tests: examples/deerflow-extension-cad-preview/tests/glb.test.mjs, examples/deerflow-extension-cad-preview/tests/stl.test.mjs, examples/deerflow-extension-cad-preview/tests/mesh.test.mjs, examples/deerflow-extension-cad-preview/tests/worker-client.test.mjs, examples/deerflow-extension-cad-preview/tests/test_registration.py, backend/tests/test_bundled_cad_preview_extension.py, frontend/tests/e2e/cad-preview.spec.ts

### Projects
What: group conversations into a project with its own instructions, memory and a document shelf the agent can search. Rules kept in the project memory carry versions, and a change the agent proposes waits for the owner's review.
Entry points: /workspace/projects/[id], /api/projects, /api/projects/{project_id}/documents
Files: backend/app/gateway/routers/projects.py, backend/app/gateway/routers/project_documents.py, backend/app/gateway/routers/project_thread_files.py, backend/packages/harness/deerflow/projects/**, frontend/src/components/workspace/projects/**, frontend/src/core/projects/**, frontend/src/app/workspace/projects/**, backend/app/gateway/project_rules.py
Data: projects and project_documents tables
External: none
Tests: backend/tests/test_projects_router.py, backend/tests/test_project_document_search.py, frontend/tests/unit/app/projects-page.dom.test.tsx, frontend/tests/unit/core/projects/documents-api.test.ts, frontend/tests/e2e/project-documents.spec.ts, backend/tests/test_project_memory.py

### Search conversations
What: search conversation titles from the Search panel (Cmd/Ctrl+K); it also searches message text, with the shipped deerflow-extension-workspace-search, and jumps to the message in context. The agent has the same search as a tool in a browser chat on a large window.
Entry points: command palette, POST /api/search, GET /api/threads/{thread_id}/messages/around, agent tool search_conversations, Settings: Memory (the agent's search on or off), GET/PUT /api/settings/conversation-search, make extension-disable NAME=workspace-search
Files: backend/app/gateway/routers/search.py, backend/app/gateway/search_corpus.py, frontend/src/components/workspace/command-palette.tsx, frontend/src/components/workspace/search-message-window.tsx, frontend/src/core/search/**, frontend/src/core/threads/thread-search-query.ts, backend/app/gateway/conversation_search.py, backend/packages/harness/deerflow/tools/conversation_search.py, frontend/src/components/workspace/settings/conversation-search-setting.tsx, frontend/src/core/settings/conversation-search.ts
Data: threads_meta (titles); run_events is the corpus the extension indexes; extension_workspace_search_* tables (the index), plugins: workspace-search in config.yaml, assistant_conversation_search in runtime_settings.json
External: none
Tests: backend/tests/test_workspace_search.py, frontend/tests/unit/core/search/api.test.ts, frontend/tests/unit/core/threads/thread-search-query.test.ts, frontend/tests/e2e/workspace-search.spec.ts, backend/tests/test_conversation_search_tool.py, backend/tests/test_bundled_workspace_search_extension.py, backend/tests/test_setup_agent_http_e2e_real_server.py, backend/tests/test_history_batch_queries.py, backend/tests/test_threads_router.py, backend/tests/test_gateway_services.py, frontend/tests/unit/components/workspace/settings/memory-settings-page.dom.test.tsx

### Share and export a conversation
What: publish a read-only snapshot link of a conversation, open it at /share, fork it, or export the conversation as a file.
Entry points: thread share dialog, export button, POST /api/threads/{thread_id}/shares, /share/[share_token]
Files: backend/app/gateway/routers/shares.py, backend/app/gateway/share_snapshot.py, backend/app/gateway/share_fork.py, frontend/src/components/workspace/thread-share-dialog.tsx, frontend/src/components/shares/**, frontend/src/app/share/**, frontend/src/core/shares/**, frontend/src/components/workspace/export-trigger.tsx, frontend/src/core/threads/export.ts
Data: thread_shares table
External: none
Tests: backend/tests/test_shares_router.py, backend/tests/test_share_snapshots.py, frontend/tests/unit/core/threads/export.test.ts, frontend/tests/unit/components/shares/thread-share-dialog.dom.test.tsx, frontend/tests/e2e/share-snapshot.spec.ts

### Archive and trash
What: archive a conversation out of the list, delete it with confirmation (its edited versions, Side Chats and background workers go with it), and restore or purge deleted project documents from the trash.
Entry points: chat row menu Archive and Delete, /workspace/trash, /api/trash
Files: backend/app/gateway/routers/trash.py, backend/app/gateway/routers/threads.py, backend/packages/harness/deerflow/projects/trash.py, frontend/src/components/workspace/trash/**, frontend/src/components/workspace/thread-archive-status.tsx, frontend/src/components/workspace/use-thread-archive-action.ts, frontend/src/components/workspace/thread-delete-dialog.tsx, frontend/src/core/trash/**, frontend/src/app/workspace/trash/page.tsx
Data: threads_meta (archived flag), project documents
External: none
Tests: backend/tests/test_trash_router.py, backend/tests/test_threads_router.py, backend/tests/test_thread_archive.py, frontend/tests/unit/core/threads/delete-thread.dom.test.tsx, frontend/tests/unit/core/trash/api.test.ts, frontend/tests/unit/core/threads/archive.dom.test.tsx, frontend/tests/e2e/thread-archive.spec.ts

### Custom agents
What: create agents with their own SOUL.md, model, skills and tools, and chat with them. An administrator can share an agent with groups their OIDC provider asserts (agent_storage.backend: db); members use it and cannot change it. Letting agents work together in a team is an extension from the Extension Registry.
Entry points: /workspace/agents, /workspace/agents/new, /workspace/agents/[agent_name]/chats/[thread_id], /api/agents, GET/PUT /api/agents/{name}/shares
Files: backend/app/gateway/routers/agents.py, backend/packages/harness/deerflow/tools/builtins/setup_agent_tool.py, backend/packages/harness/deerflow/tools/builtins/update_agent_tool.py, backend/packages/harness/deerflow/persistence/agents/**, backend/packages/harness/deerflow/config/agents_config.py, frontend/src/components/workspace/agents/**, frontend/src/core/agents/**, frontend/src/app/workspace/agents/**
Data: agents and agent_shares tables, agent SOUL.md files
External: none
Tests: backend/tests/test_custom_agent.py, backend/tests/test_setup_agent_tool.py, backend/tests/test_agents_router_model_settings.py, frontend/tests/unit/core/agents/api.test.ts, frontend/tests/e2e/agent-chat.spec.ts

### Generate an agent from history
What: point a model at past conversations and get an editable draft agent, or a verdict that no new agent is needed and which existing one covers the work.
Entry points: /workspace/agents/generate, POST /api/agent-generation/analyze
Files: backend/app/gateway/routers/agent_generation.py, backend/packages/harness/deerflow/agents/generation/**, backend/packages/harness/deerflow/config/agent_generation_config.py, frontend/src/components/workspace/agents/agent-generator.tsx, frontend/src/core/agent-generation/**, frontend/src/app/workspace/agents/generate/page.tsx
Data: reads thread history; writes nothing until you save the draft
External: LLM providers
Tests: backend/tests/test_agent_generation.py, backend/tests/test_agent_generation_router.py, frontend/tests/unit/core/agent-generation/selection.test.ts

### Scheduled tasks
What: run a prompt on a cron schedule or once, follow its runs and goal notes, and get notified in the app or an IM channel. With `sidebar_run_status` on (off by default) the chat list marks conversations whose run is live or has finished.
Entry points: /workspace/scheduled-tasks, /api/scheduled-tasks, scheduled task tools
Files: backend/app/scheduler/**, backend/app/gateway/routers/scheduled_tasks.py, backend/packages/harness/deerflow/scheduler/**, backend/packages/harness/deerflow/tools/scheduled_tasks.py, backend/packages/harness/deerflow/persistence/scheduled_tasks/**, frontend/src/components/workspace/scheduled-tasks/**, frontend/src/core/scheduled-tasks/**, frontend/src/app/workspace/scheduled-tasks/page.tsx, contracts/scheduled_task_errors_contract.json, frontend/src/components/workspace/sidebar-schedule-status.tsx
Data: scheduled_tasks, scheduled_task_runs, scheduled_task_events and notification_deliveries tables
External: IM channels for notifications
Tests: backend/tests/test_scheduled_task_events.py, frontend/tests/unit/app/scheduled-tasks-page.dom.test.tsx, frontend/tests/unit/core/scheduled-tasks/cron.test.ts, frontend/tests/e2e/scheduled-tasks.spec.ts, backend/tests/test_scheduled_task_dispatch_race.py, backend/tests/test_scheduled_task_queue.py, backend/tests/test_scheduled_task_repository.py, backend/tests/test_numeric_config_guards.py, frontend/tests/unit/core/scheduled-tasks/sidebar-status.test.ts

### Installable PWA and push notifications
What: add the app to your home screen and get a Web Push notification when a long run finishes, or waits for an approval, with the browser closed.
Entry points: Settings: Notifications, /api/push, frontend/public/manifest.webmanifest
Files: frontend/public/sw.js, frontend/public/manifest.webmanifest, frontend/public/icons/**, frontend/src/core/notification/**, frontend/src/components/workspace/settings/notification-settings-page.tsx, backend/app/gateway/routers/push.py, backend/app/gateway/web_push.py, backend/app/gateway/run_notifications.py
Data: push subscriptions and VAPID keys in per-user UI state
External: browser Web Push services
Tests: backend/tests/test_web_push.py, frontend/tests/unit/core/notification/push.test.ts, frontend/tests/e2e/settings-notification.spec.ts

### Appearance and language
What: theme, interface language and reduced motion (decorative animations off by default and honoring the OS setting), remembered per browser.
Entry points: Settings: Appearance, language switcher
Files: frontend/src/components/workspace/settings/appearance-settings-page.tsx, frontend/src/components/reduce-motion-effect.tsx, frontend/src/components/theme-provider.tsx, frontend/src/core/appearance/**, frontend/src/core/i18n/**, contracts/ui_locales.v1.json
Data: browser local settings
External: none
Tests: frontend/tests/unit/core/appearance/reduced-motion.test.ts, frontend/tests/unit/core/settings/local.test.ts, frontend/tests/unit/core/i18n/translations.test.ts, frontend/tests/e2e/chat-language-preference.spec.ts

### Review workspace changes
What: see which files the agent created or changed during a run, as a summary with diffs.
Entry points: changes panel in the conversation
Files: backend/packages/harness/deerflow/workspace_changes/**, frontend/src/components/workspace/changes/**, frontend/src/core/workspace-changes/**
Data: thread workspace snapshots
External: none
Tests: backend/tests/test_workspace_changes.py, frontend/tests/unit/core/workspace-changes/summary.test.ts, frontend/tests/e2e/workspace-changes.spec.ts

### Docs site and landing page
What: the public landing page, blog, bilingual docs site and demo showcase threads served by the frontend.
Entry points: /, /[lang]/docs, /blog, /showcase/[thread_id]
Files: frontend/src/app/page.tsx, frontend/src/app/[lang]/**, frontend/src/app/blog/**, frontend/src/app/showcase/**, frontend/src/components/landing/**, frontend/src/components/docs/**, frontend/src/content/**, frontend/public/demo/**, frontend/scripts/build-search-index.mjs, frontend/src/core/static-mode.ts
Data: static content files
External: GitHub stars API (github-stars route)
Tests: frontend/tests/unit/content/docs-links.test.ts, frontend/tests/unit/app/docs-search.test.ts, frontend/tests/unit/app/github-stars.test.ts, frontend/tests/e2e/landing.spec.ts, frontend/tests/e2e/docs-localized-links.spec.ts
