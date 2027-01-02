# Generation, media and documents

```mermaid
flowchart LR
  subgraph img [Local image and video generation]
    imgPage["/workspace/image/new"]
    comfyTools["comfyui tools"]
  end
  subgraph grok [Grok Imagine and voice]
    xaiTools["xai tools"]
    readAloud["read-aloud-button.tsx"]
  end
  subgraph voice [Voice input]
    mic["composer microphone"]
    voiceApi["/api/voice"]
    voiceInputApi["/api/voice-input"]
  end
  subgraph design [CAD design page]
    designPage["/workspace/extensions/cad-design/designs"]
    cadSkill["cad-modeling skill, cadkit.py"]
    cadImage["CAD sandbox image (docker/sandbox-cad)"]
    cadBench["make cad-bench"]
  end
  subgraph bigdoc [Big documents on small models]
    analyze["analyze_document tool"]
    driftEval["make drift-eval"]
  end
  subgraph media [Media generation skills]
    mediaSkills["skills/public/*-generation"]
  end
  subsSettings[["subscription-settings.tsx"]]
  internetPy[["tools/internet_access.py"]]
  contextBudget[["utils/context_budget.py"]]
  sandbox[["sandbox tools"]]
  comfy{{"ComfyUI (loopback :8188)"}}
  xai{{"xAI Grok API"}}
  whisper{{"Whisper-compatible STT server"}}
  sttProvider{{"configured transcription provider"}}
  llm{{"LLM providers (vision OCR)"}}
  solidcraft{{"SolidCraft editor (/solidcraft/)"}}
  outputs[("thread outputs directory")]
  designDb[("cad-design/designs.sqlite + traces.sqlite")]
  runEvents[("run_events (durable message feed)")]
  comfyTools --> comfy
  xaiTools --> xai
  readAloud --> voiceApi
  voiceApi --> whisper
  voiceInputApi --> sttProvider
  voiceApi --> xai
  grok --> subsSettings
  grok --> internetPy
  analyze --> contextBudget
  analyze --> llm
  img --> outputs
  design --> sandbox
  design --> solidcraft
  design --> outputs
  design --> designDb
  design --> runEvents
  media --> sandbox
  media --> outputs
```

### Local image and video generation
What: image and short video generation on a local ComfyUI that is provisioned and stocked at startup, with a GPU residency arbiter shared with Ollama and a judged refine loop.
Entry points: /workspace/image/new (by URL only), ComfyUI generation tools, make comfy-*
Files: backend/packages/harness/deerflow/community/comfyui/**, backend/packages/harness/deerflow/config/media_config.py, scripts/comfyui.sh, scripts/comfyui_models.py, scripts/detect_comfyui.py, docker/docker-compose.comfyui.yml, frontend/src/app/workspace/image/new/page.tsx, frontend/src/components/workspace/image-generation-setup.tsx, frontend/src/components/workspace/chats/use-image-launch.ts, frontend/src/core/threads/image-generation.ts
Data: thread outputs directory, ComfyUI model folder
External: ComfyUI on loopback port 8188
Tests: backend/tests/test_comfyui_tools.py, backend/tests/test_comfyui_models.py, backend/tests/test_comfyui_video.py, backend/tests/test_gpu_arbiter.py, backend/tests/test_refine_session.py, backend/tests/test_detect_comfyui.py, frontend/tests/unit/components/workspace/image-generation-setup.dom.test.tsx, frontend/tests/unit/core/threads/image-generation.test.ts

### Grok Imagine and voice
What: on a connected Grok plan an administrator can switch on Grok Imagine image and video generation, X search and Grok voice (read answers aloud, transcribe speech).
Entry points: Settings: Models: Grok features, read-aloud button, xAI tools
Files: backend/packages/harness/deerflow/community/xai/**, backend/app/gateway/routers/voice.py, frontend/src/components/workspace/read-aloud-button.tsx, frontend/src/components/workspace/settings/subscription-settings.tsx
Data: Grok subscription credentials, thread outputs directory
External: xAI Grok API
Tests: backend/tests/test_grok_features.py, backend/tests/test_grok_xai_tools.py, frontend/tests/unit/core/voice-input/read-aloud.test.ts

### Voice input
What: one microphone button that tries Chrome's on-device recognition, then a Whisper-compatible service on your machine (`voice.stt`), then the transcription model under `voice_input` when `voice.stt` is off; the browser vendor's cloud is opt-in. Answers can be read aloud by a speech service of your own (`voice.tts`), and then never by Grok.
Entry points: composer microphone, POST /api/voice/transcribe, POST /api/voice-input/transcribe, read-aloud button, POST /api/voice/speak
Files: frontend/src/core/voice-input/**, backend/app/gateway/routers/voice.py, backend/packages/harness/deerflow/community/speech/**, backend/packages/harness/deerflow/config/voice_config.py, backend/app/gateway/routers/voice_input.py, backend/packages/harness/deerflow/config/voice_input_config.py, frontend/src/components/workspace/voice-input-controls.tsx, frontend/src/components/workspace/read-aloud-button.tsx, backend/packages/harness/deerflow/community/speech/tts_client.py
Data: none
External: browser speech recognition, a local Whisper-compatible STT server, the transcription provider set under voice_input, a local service with the OpenAI speech endpoint (`voice.tts`)
Tests: backend/tests/test_voice_stt.py, frontend/tests/unit/core/voice-input/voice-tiers.test.ts, frontend/tests/unit/core/voice-input/recorder.test.ts, frontend/tests/unit/core/voice-input/speech-recognition.test.ts, backend/tests/test_voice_input.py, backend/tests/blocking_io/test_voice_input.py, backend/tests/test_nginx_voice_input.py, frontend/tests/unit/core/voice-input/use-tiered-voice-input.dom.test.ts, frontend/tests/unit/core/voice-input/use-voice-input.dom.test.ts, frontend/tests/unit/core/voice-input/api.test.ts, frontend/tests/e2e/voice-input.spec.ts

### CAD design page
What: describe a part or mechanism and the agent designs it in the conversation's container the way a CAD engineer would: parametric multi-body OpenSCAD (the concept the numbers favour built first, questions after the draft, round edges drawn in 2D), each body rendered with the openscad CLI, clashes and gaps checked through every pose and swing (trimesh and manifold3d), sections and a depth-buffered shaded render with edges it looks at, each cut's area and holes it reads as numbers whether or not it can see, print checks with a support-free PrusaSlicer run and each body sliced alone and with supports, the settings read back from the G-code, a named load judged against the layers as printed, the numbered requirements checked from spec.json (sizes, mass, through-hole counts, holes at a section, a gap range per pair), ref_ reference bodies that are checked but never printed or exported, each stray shell located, a tipping check per pose with the user's loads, bodies drawn in the air (FLOATING), sealed voids, holes the first layer squashes shut, parts printed captive, fit play (fit), a joint's first contact (stop), bores against the hardware table and across bodies (bores), belt loops on whole teeth (belt), where a change landed (diff), poses that name the model's sizes and coupled sweeps, hardware holes and fit coupons cadkit writes (hardware, coupon), sizes tried at 10% either side (robust), a cycle that counts a check failing three versions running and reads print waivers, the face at a point (face), the largest CadQuery fillet that works named in the error, cross-section properties, ranked print orientations with the place() line to paste, load calculations worked out by cadkit (beams, snap fits, pins, flexures), a stress field from gmsh and CalculiX printed beside calc's figure (fea), a render that parses the model first and makes no version on a parse error or failed assert, renders bodies side by side, fails on OpenSCAD warnings that drop part of the model and says what changed since the last version, one cycle command that renders a version and runs spec, check, views and print on it, and STEP and 3MF at the end, each read back against its body, with a print and assembly guide PDF with a dimensioned drawing per body, a zip with a manifest, dimension studies, joint test pieces and a compare that proves a CadQuery rebuild (cadkit.py in the cad-modeling skill, on the CAD sandbox image). A SolidCraft design (model.json, built by solidcraft-cli) goes through the same commands, and render says what a hand edit changed in it; the SolidCraft web editor runs beside the stack at /solidcraft/, sandboxed away from the login, and the page's Edit tab frames it: a hand edit is saved as the next version, or goes along with the next message. Designs, right under Democracy in the sidebar, opens a list whose cards show each design's newest render, and a design page with the conversation on one half and the newest version on the other: its bodies in 3D, the view images, the checks and the files; every render is a version folder, and a run that ends without one gets a banner saying why the host stopped it, where it rendered instead and which files it wrote under the outputs (judged from the design's last run, so a reload or a reopen shows it too). A click or tap on the part in Preview marks a spot: the next message carries its body, its point in the model's millimetres, the way the face looks and the cadkit face command (prompt's pick). A question the agent asks with ask_clarification shows open as its question, and the note says the run waits for an answer. Every design run names the design folder as shown by the page, so a render the model never passed to present_files is delivered, and a failed run shows the host's reason under "The run failed."; a step-limit stop is headlined as reaching the limit, not as a failure, and says once that a message continues it (and that its render is kept, when it made one); design runs ask for the chat's 1000-step budget, or the step limit the design was given on New design or later in its bar (20 to the server's step ceiling, which Settings: Run limits can raise past 1000 and the page reads on each load, shown as about how many model turns), and never run in plan mode; a message can carry up to four attached sketches or photos (Attach image, paste or drop; redrawn as a 2048 px JPEG when too large or of a type view_image cannot read), stored in the design thread's uploads and named for view_image, and the brief tells the model to edit with str_replace and re-read spec.json. Each design keeps its own model, mode and effort (a per-design composerControls key, seeded from the choice its last admitted prompt recorded; a new design takes the owner's last model, but not Flash), and its whole conversation, paged from the durable message feed so compaction loses nothing. A per-design Detailed log records every lead model call of the design's runs as the provider received it, with its answer and the effort its model was built with, in the extension's own traces.sqlite (DesignTrace at MODEL_PHYSICAL, observational); the Library view lists designs with thumbnails, tick boxes and Select all, and exports their logs as Markdown, OpenAI chat JSONL or ShareGPT JSONL for fine-tuning a smaller model, built in the browser. What a design run is told follows its model (variants.py): a local model also gets a reading line and a loop card that survive compaction, a known family a short note, with pins per model, version or family in the plugin's variants: config; the log and the Library keep which text a run had, and make cad-bench compares two of them, or two CAD languages, on one model over the running install. The same skill works from an ordinary chat. Model-written code runs only in the per-thread container, never in the Gateway. Host hooks it uses: AgentRuns.start stream_mode and delete_thread (extension API 0.2.14), HostPolicySnapshot.sandbox_container (0.2.15), AgentRuns.list_messages (0.2.16), SURFACE_PRESENTED_PATHS_CONTEXT_KEY and AgentRun.error (0.2.17), AgentRuns.start recursion_limit (0.2.18), HostPolicySnapshot.max_recursion_limit (0.2.19), ActionContext.policy (0.2.20), AgentBuildContext.model (0.2.22), USER_WRITTEN_INPUT_CONTEXT_KEY (0.2.23), configuration_evidence, joinRunStream, threadFiles, threadUploads, composerControls (the chat's own model picker, mode and effort, with its storageKey and initial options), threadUsage (the chat header's token and cost indicator), models, layout full, the box icon, navigation placement start, the deerflow_listed hide flag and the MODEL_LOGICAL request adjustment that carries its brief (Extensions and plugins). A design run is not offered the local image and video tools.
Entry points: /workspace/extensions/cad-design/designs, the cad-modeling skill, make sandbox-enable MODE=container (the CAD image by default; IMAGE=stock opts out), every launch path's scripts/sandbox_cad_image.sh ensure (builds the image in the background), make sandbox-cad-image, scripts/solidcraft.sh (make solidcraft, make solidcraft-stop; every launch path starts the editor when the CAD image is configured, and recreates it when its mounted files changed), /solidcraft/, make cad-bench MODEL=<config name> (starts real design runs), make extension-disable NAME=cad-design
Files: examples/deerflow-extension-cad-design/**, backend/extensions/sources/deerflow-extension-cad-design/**, skills/public/cad-modeling/**, docker/sandbox-cad/**, scripts/sandbox_cad_image.sh, docker/solidcraft/**, docker/docker-compose.solidcraft.yaml, scripts/solidcraft.sh, backend/scripts/benchmark/cad_bench/**, contracts/cad_bench_run_context.json
Data: design store (SQLite at cad-design/designs.sqlite under DEER_FLOW_HOME, with the design_choices, design_runs, design_languages and design_steps tables), the images a message attached and the designs changed in the Edit tab (the design thread's /mnt/user-data/uploads/), the detailed log (cad-design/traces.sqlite beside it, created on the first switch), the thread's durable message feed (run_events, read through AgentRuns.list_messages), the per-design composer selection (localStorage deerflow.thread-context.plugin:<user>:cad-design/designs/d.<id>), the design's hidden thread and its outputs directory (/mnt/user-data/outputs/design/v<N>/), the image build's log, lock and failure stamp (logs/sandbox-cad-build.log, logs/.sandbox-cad-build.lock, logs/.sandbox-cad-build.failed)
External: Docker and the CAD sandbox image (Ubuntu and PyPI packages, OpenSCAD, BOSL2 and solidcraft-cli fetched when the image is built; nothing at run time), the SolidCraft editor image (ghcr.io, fetched on its first start)
Tests: examples/deerflow-extension-cad-design/tests/test_store.py, examples/deerflow-extension-cad-design/tests/test_actions.py, examples/deerflow-extension-cad-design/tests/test_middleware.py, examples/deerflow-extension-cad-design/tests/test_install.py, examples/deerflow-extension-cad-design/tests/test_cad_design_registration.py, examples/deerflow-extension-cad-design/tests/test_traces.py, examples/deerflow-extension-cad-design/tests/test_variants.py, examples/deerflow-extension-cad-design/tests/build.test.mjs, examples/deerflow-extension-cad-design/tests/files.test.mjs, examples/deerflow-extension-cad-design/tests/run-stream.test.mjs, examples/deerflow-extension-cad-design/tests/outcomes.test.mjs, examples/deerflow-extension-cad-design/tests/text.test.mjs, examples/deerflow-extension-cad-design/tests/choice.test.mjs, examples/deerflow-extension-cad-design/tests/attach.test.mjs, examples/deerflow-extension-cad-design/tests/pick.test.mjs, examples/deerflow-extension-cad-design/tests/editor.test.mjs, examples/deerflow-extension-cad-design/tests/history.test.mjs, examples/deerflow-extension-cad-design/tests/library.test.mjs, tests/skills/test_cad_modeling.py, tests/skills/test_cadkit.py, tests/skills/test_cad_elements.py, tests/skills/test_cad_worked_example.py, tests/skills/test_cad_openscad_card.py, tests/skills/test_cad_bosl2.py, tests/skills/test_cad_geometry_checks.py, tests/skills/test_cad_generated_parts.py, tests/skills/test_cad_print_strength.py, backend/tests/test_skill_review_waivers.py, backend/tests/test_bundled_cad_design_extension.py, backend/tests/test_cad_design_end_to_end.py, backend/tests/test_context_fit_critical.py, backend/tests/test_bench_cad.py, backend/tests/test_extension_policy.py, backend/tests/test_extension_agent_runs.py, backend/tests/blocking_io/test_extension_list_messages.py, backend/tests/test_sandbox_cad_image.py, backend/tests/test_sandbox_cad_image_script.py, backend/tests/test_solidcraft_editor.py, backend/tests/test_compose_mounted_config.py, backend/tests/test_sandbox_toggle.py, backend/tests/test_config_upgrade_script.py, backend/tests/test_setup_wizard.py, frontend/tests/unit/core/extensions/composer-controls.test.ts, frontend/tests/unit/core/extensions/services.test.ts, frontend/tests/unit/core/extensions/surfaces.dom.test.ts, frontend/tests/unit/components/workspace/plugin-composer-controls.dom.test.tsx, frontend/tests/unit/components/workspace/plugin-thread-usage.dom.test.tsx, frontend/tests/e2e/cad-design.spec.ts

### Big documents on small models
What: analyze_document reads a PDF, EPUB, HTML or zipped book in parts sized for the serving model, reading only the parts its headings point at when they help, transcribes scanned PDFs with a vision model, and make drift-eval checks that long-document answers stay on the question.
Entry points: analyze_document tool, make drift-eval (MODE=agent MONITOR= runs the whole agent with the deviation monitor)
Files: backend/packages/harness/deerflow/documents/**, backend/packages/harness/deerflow/tools/builtins/analyze_document_tool.py, backend/packages/harness/deerflow/utils/context_budget.py, backend/packages/harness/deerflow/config/documents_config.py, backend/scripts/benchmark/drift_eval/**
Data: thread uploads directory
External: LLM providers (vision OCR, judge model for drift-eval)
Tests: backend/tests/test_analyze_document_tool.py, backend/tests/test_document_analysis.py, backend/tests/test_document_chunking.py, backend/tests/test_document_extraction.py, backend/tests/test_document_ocr.py, backend/tests/test_document_formats.py, backend/tests/test_bench_drift_eval.py, backend/tests/test_document_selection.py, backend/tests/test_agent_bench_end_to_end.py

### Media generation skills
What: bundled skills that make images, videos, music, podcasts, slide decks, charts and newsletters inside the sandbox.
Entry points: the skills in the composer or by name (/image-generation, /ppt-generation, ...)
Files: skills/public/image-generation/**, skills/public/image-refine/**, skills/public/video-generation/**, skills/public/music-generation/**, skills/public/podcast-generation/**, skills/public/ppt-generation/**, skills/public/chart-visualization/**, skills/public/newsletter-generation/**
Data: thread outputs directory
External: the generation APIs each skill names
Tests: tests/skills/test_image_generation.py, tests/skills/test_video_generation.py, tests/skills/test_music_generation.py, tests/skills/test_podcast_generation.py, tests/skills/test_ppt_transparency.py, tests/skills/test_chart_visualization.py

### Agent bench
What: five everyday tasks run as chats on the running install and are graded by a program, so that two setups, a prompt note or the deviation monitor can be compared by one score.
Entry points: make agent-bench MODEL=<config name> (starts real chats), docs/agent-bench-log.md (rows pasted by hand)
Files: backend/scripts/benchmark/agent_bench/**, backend/tests/support/bench_gateway.py
Data: backend/scripts/benchmark/agent_bench/results/ (ignored by git, log.md included); its chats and its agent are deleted
External: the LLM provider of the benched model and of the monitor; PyPI through the install's web tools (research task)
Tests: backend/tests/test_bench_agent.py, backend/tests/test_agent_bench_end_to_end.py
