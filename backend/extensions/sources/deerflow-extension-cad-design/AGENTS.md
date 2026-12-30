# CAD design page

A full-stack plugin: the Designs page, its design store and a lead middleware
that adds the design brief to design runs. The model follows the cad-modeling
skill in the design thread's per-thread container and renders each version into
`/mnt/user-data/outputs/design/v<N>/`; the page shows those folders.
`README.md` states the limits.

```bash
cd examples/deerflow-extension-cad-design
npm ci --ignore-scripts --no-audit --no-fund && node build.mjs && node --test
../../backend/.venv/bin/python -m pytest tests -q
uv run --project ../../backend --no-sync python ../../scripts/check_extension.py .
cd ../../backend && uv run pytest tests/test_bundled_cad_design_extension.py tests/test_cad_design_end_to_end.py tests/test_context_fit_critical.py -q
cd ../frontend && pnpm exec playwright test cad-design
```

- **Model-written code runs only in the per-thread container, never in the
  Gateway.** The backend stores titles and starts runs; it renders, parses and
  serves no design file. A server-side render, check or file route breaks that
  boundary. `HostPolicySnapshot.sandbox_container` says whether the host runs
  such containers: `get_design` hands it to the page, which then shows the setup
  commands, and the middleware gives the model the setup line, because a `bash`
  tool alone may belong to another sandbox provider or to the one external
  container every thread shares.
- **The version folders are the versions.** The store keeps designs, each
  design's last run choice, its last run and its language, in the added
  `design_choices`, `design_runs` and `design_languages` tables. A design
  without a language row is OpenSCAD, so older files read unchanged; the
  language is fixed at creation because the brief, the working file and every
  version follow it. Files from the first release also hold a `versions`
  table and a `head_version_id` column; they must keep opening
  (`tests/test_store.py`), so never alter or drop the first release's objects,
  and add tables beside them. The detailed log has its own `traces.sqlite`,
  created only when a design's log is switched on.
- **The run's model and mode come from `context.composerControls`**, the host's
  chat controls; never draw a model `<select>` here
  (`frontend/src/components/workspace/MODEL_PICKER.md`). The page mounts them in
  `openDesign` with the design's own `storageKey` and disposes them on close:
  one page-wide mount shares a selection, and a design then runs on another's
  model. `prompt` forwards only allowlisted run-context keys and sets the
  `cad-design` option, the shown design folder
  (`SURFACE_PRESENTED_PATHS_CONTEXT_KEY`) and plan mode off after merging, so a
  page can never point a run at another design or switch its log, and a design
  run never plans: the page draws no to-do list. Without that folder the
  run's receipt records an undelivered render, and a run in a goal fails, when
  the model did not `present_files`, which the brief no longer asks for.
- **The conversation comes from the durable feed**, which `messages` pages
  through `AgentRuns.list_messages`, never from the checkpoint, which
  compaction rewrites. The page merges what arrives (`ui/history.js`) and never
  clears or replaces what it shows; the cursor is the host's, never one
  computed from the filtered rows. The Library's files are built in the
  browser from `export_run` records; the backend serves no file.
- **Whether a run made a version is read from the files** (`ui/outcomes.js`):
  the newest `v<N>/model.scad` (`model.py`, `model.json`) written at or after
  `last_run.started_at`, never the folder's own time, which check, views, print
  and export move on older versions. The banner comes from `get_design.last_run` and `run_status`, not
  page memory, so a reload or a reopen shows it; keep it for failed runs, and
  keep every path in the brief absolute (`tests/test_middleware.py`).
- **The page reads files only through `context.threadFiles`**, under
  `/mnt/user-data/outputs/`, and parses meshes only through cad-preview's capped
  parsers: every file in a version folder is model-written, untrusted input.
  It writes only the user's attached images and the design changed in the Edit
  tab, through `context.threadUploads`, which cannot read uploads back. The
  uploaded name goes into a command the model runs, so `actions.py` keeps it to
  `EDITED_NAME`.
- **The SolidCraft editor is another project's program in a frame with an
  origin of its own** (`ui/editor.js`, FORK.md §64): never add
  `allow-same-origin`, and ask it only through the relay. It answers only while
  the browser draws it, so another tab hides it with `opacity` and `inert`,
  never `display` or `visibility`: a message would then wait forever for the
  user's changes. It fills the window by style alone, because a frame that moves
  in the page loads its 110 MB again and loses what was drawn.
- **The built bundle is committed.** After any edit under `ui/`, run
  `node build.mjs` and commit `static/dist/` with `ui_manifest.json`, then copy
  the package over `backend/extensions/sources/deerflow-extension-cad-design`
  (without `node_modules`, `.venv` or `__pycache__`); a bundled-extension test
  fails on drift. `ui/` imports cad-preview's `ui/` by relative path, so both
  packages stay side by side in the snapshot.
- **The brief reaches only design runs** and adds 0 tokens anywhere else, a
  forged `cad-design` run option included;
  `backend/tests/test_context_fit_critical.py` measures both. The host forwards
  only appended system text and removed tools from `MODEL_LOGICAL`, so test the
  middleware through the host's wrapper (`tests/test_middleware.py`,
  `backend/tests/test_cad_design_end_to_end.py`), never bare.
- **`resolve_config` keeps accepting `max_source_bytes`** and ignores it. An
  install whose `config.yaml` has not run migration 79 still carries the key,
  and refusing an unknown key would stop the extension from loading.
- **One WebGL context per design view, released on dispose**, and meshes are
  updated in place: a context per render runs into the browser's cap.
