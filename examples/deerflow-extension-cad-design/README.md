# deerflow-extension-cad-design

The CAD design page (`/workspace/extensions/cad-design/designs`), listed in the
sidebar right under Democracy: its surface asks for
`navigation.placement: "start"`, and a host older than that key lists it under
Extensions. Each design is a conversation with the assistant beside the
versions it renders: the assistant follows the `cad-modeling` skill in the
conversation's per-thread CAD container (multi-body OpenSCAD, one STL per
body, clash and gap checks across poses and sweeps, sections and a shaded
render, print and strength checks, STEP and 3MF export), and the page shows
each version's bodies in 3D, its view images, its checks and its files.

- **It needs the per-thread container sandbox.** Run
  `make sandbox-enable MODE=container` and restart the Gateway: container mode
  uses the CAD image, which every start builds and keeps current in the
  background (sandboxes start from the stock image until it is done). Until
  then the page shows that command, and a design run is told to give the user
  the same command and stop. That holds
  whenever the host runs no per-thread containers, even with a `bash` tool:
  another sandbox provider's shell is not this container, and the AIO
  provider's external mode shares one container, and so one design folder,
  between every thread. Large STEP exports may need `DEER_FLOW_SANDBOX_MEMORY=4g` in the
  Gateway's environment (the container's cap is 2 GiB).
- **The Gateway runs no model-written code.** The backend actions store designs
  and start runs; cadkit runs in the design thread's own container.
- **Versions are folders.** A design's thread always works in
  `/mnt/user-data/outputs/design`: the model edits
  `/mnt/user-data/workspace/design/model.scad` (`model.py` in a CadQuery
  design, `model.json` in a SolidCraft one) in place, and every
  `cadkit.py cycle --design /mnt/user-data/outputs/design` writes the next
  `v<N>/` (the `.scad`, one STL per body, `assembly.glb`, `report.json` and
  `print/`) and runs `spec`, `check`, `views` and `print` on it, which add
  `spec.json`, `check.json`, `views/` and `print/print.json`; `export` adds the
  STEP files and `bodies.3mf`. The page lists and reads those folders through the host's
  thread file routes (`context.threadFiles`, outputs only, owner-checked,
  usable while a run streams), shows the newest by default, and lists them again
  on each tool result and when the run settles.
- **Each design has a language.** New design asks for OpenSCAD (with BOSL2:
  fast renders, meshes), CadQuery (true fillets and an editable STEP, slower
  renders) or SolidCraft (exact STEP, and an Edit tab), and the design keeps it
  for life, in the `design_languages` table. Cards, Library rows and the open design's bar label it with its name on its
  colour (amber OpenSCAD, blue CadQuery, green SolidCraft); the brief names the language and its
  working file. Designs from before the choice are OpenSCAD.
- **The list shows each design's newest render.** Each card shows the shaded
  render of the newest version that has one (`views/shaded.png`, else the
  first posed `shaded-<pose>.png`; the last three versions are tried), cropped
  to cadkit's iso quarter, with that version in the card's line, or "No render
  yet". The page finds it through `context.threadFiles` with the design's
  `thread_id`, only once a card scrolls near view, three cards at a time, and
  looks again when `updated_at` changes or the design was open. Nothing is
  kept in the browser's storage.
- **The tabs.** Preview draws every body of the selected version in its own
  colour, each with a show/hide switch; Views shows the PNGs; Checks summarises
  `report.json`, `check.json` and `print/print.json`; Code shows the version's
  `model.scad`, `model.py` or `model.json` read-only; Files links every file for download.
- **The Edit tab** (SolidCraft designs, `ui/editor.js`) frames SolidCraft's web
  editor, which nginx serves at `/solidcraft/`, on the shown version's
  `model.json`; a design without a version starts empty. The frame has an origin
  of its own, so the page and the editor exchange messages through the relay in
  `docker/solidcraft/relay.js`. **Save as next version** stores the changed
  design in the thread's uploads (`context.threadUploads`) and starts a run that
  puts it in place, renders and checks it; `prompt` takes its stored
  `{filename, size, version}` as `edited`, for a SolidCraft design only. A
  message sent with unsaved changes to the shown version carries them the same
  way. A newer version leaves unsaved changes in the editor, and changes that a
  run made no version of are unsaved again. The editor loads (about 110 MB) when
  the tab is opened and stays while the design is open; one that does not start
  says why, and Retry loads it again; without it the tab gives
  `make solidcraft`, or `make up` when nginx does not know the path yet. It
  fills the window by default (`Exit full window` is remembered in the browser,
  as `cad-design:editor-size`), and Save returns to the conversation.
- **A run that made no version says so in the preview pane.** Once a run has
  ended (one the page started, one it followed again after a reload, or the
  design's `last_run` when it is opened), the page checks whether the newest
  version's `model.scad` (or `model.py`, `model.json`) was written since the run's `started_at`; cadkit
  copies it into each new folder first. When it was not, a banner above the
  tabs (also in the phone's Preview pane) says that nothing was rendered into
  `/mnt/user-data/outputs/design` and the preview still shows the version on
  screen, whatever the answer says, gives the host's `stop_reason` in words,
  names a render into another folder (`outputs/<dir>/v<N>`, or a version's own
  folder such as `outputs/design/v1/v1`), and links for download the files the
  run wrote anywhere under `/mnt/user-data/outputs`, or says it wrote none.
  The search goes 4 folders deep and 200 entries wide; it leaves out the
  host's dot folders at the outputs root (`.tool-results` holds long tool
  outputs, not files the run made) and the design's older versions, except
  the one on screen and any the run added a file or folder to. A run whose
  files all went into existing versions (an export, check, views or print)
  gets a plain note that lists them instead of the warning. A failed run
  gets the banner too. Times come from the Gateway's clock and the files'
  from the host's, which match on one machine. A version without
  `report.json` reads as still rendering while a run is active and as a render
  that stopped once none is. A failed `run_status` is asked again on the next
  poll after a 5xx, a timeout, a rate limit or a network failure; any other
  4xx stops the page following the run, and a 409 (another account signed in
  on this browser) also says to reload the page.
- **A failed run says why.** Under "The run failed." the page shows the
  host's reason as plain text (`run_status.error`, the text the chat shows),
  for example "Artifact delivery incomplete: no produced output artifact was
  presented". A step-limit stop (`recursion_capped`) is not headlined as a
  failure: one line says it, with the limit the host's reason names ("The
  run reached its step limit (1000 steps) before it finished."), so the
  host's own sentence and its closing "Send a message to continue." are not
  repeated; the rest of its reason (the files it created but never
  presented) follows as it was written, then the page's own way on in the
  page's language, which says what the run rendered is kept only when it made
  a version (`ui/outcomes.js` `runEndedLines`). Reopening a design whose run
  already ended shows the banner, not this notice.
- **The chat's step budget, or the design's own.** `prompt` asks for the
  1000 steps the chat asks for (`DESIGN_RUN_STEPS`, the frontend's
  `THREAD_RUN_RECURSION_LIMIT`; extension API 0.2.18), not the host default of
  runs that ask for none (`recursion_limit`, 250), unless the design has a
  step limit of its own (`design_steps`), chosen on New design or with
  `set_steps`, from 20 to the host's ceiling
  (`HostPolicySnapshot.max_recursion_limit`, API 0.2.19; 100000 on an older
  host), read on every call from `ActionContext.policy` (API 0.2.20) so a
  ceiling raised in Settings → Run limits shows without a Gateway restart.
  The host clamps it to that ceiling and lifts it for Double Plus Ultracode,
  as it does a chat run's.
- **Attached images.** The composer's Attach image, paste or drop stores up
  to four images in the design thread's uploads (`context.threadUploads`, the
  chat composer's upload route), redrawing one that is not PNG, JPEG, WebP or
  GIF, over 4 MiB or longer than 2048 px as a JPEG (`ui/attach.js`). `prompt`
  takes their stored `{filename, size}` as `files`, sends them in the
  message's `additional_kwargs.files` as the chat does, and appends one line
  asking the model to look at each with `view_image`; `messages` shows the
  user's words without that line and the names as `files`.
- **A marked spot.** A click or tap on the part in the Preview tab marks that
  spot and puts a removable chip with the body and the place above the prompt
  (over the preview on a phone, until the Prompt tab is opened). A drag, a
  pinch, a click beside the part and a hidden body mark nothing
  (`ui/pick.js`). The chip goes with the next message that has words or an
  image, and it goes away when that run starts, when another design or version
  is opened and with its own button. The viewer draws with Y up, so the point
  and the direction the face looks are turned back to the model's axes and sent
  as data: `prompt` takes `pick` as `{version, body, point, normal}`, in
  millimetres with Z up. It refuses a version other than `viewing`, a body name
  cadkit would not take (the name goes into a command the model runs), a number
  that is not finite or lies more than 100 m out, and a direction that is not
  of length 1. One line after the user's words then gives the body, the point,
  the direction and the command that describes the face there
  (`cadkit.py face <version folder> --body=NAME --at=x,y,z`); the `=` matters,
  because a value that starts with a minus sign reads as an option without it.
  `messages` leaves that line out and returns the body and point as `pick`,
  which the bubble shows as "Marked: lid at X 12, Y -3, Z 0 mm". A message
  without a mark is sent as it was before.
- **A render is delivered by the page.** Every design run names
  `/mnt/user-data/outputs/design` as a folder the page shows the user itself
  (extension API 0.2.17), so the host's delivery check, which fails a run that
  takes part in a goal and wrote outputs without `present_files`, counts a new
  version as delivered.
  Local models often skip the call; a render they made no longer ends as
  "The run failed." beside a good version.
- **A message names an older version.** When the user writes while looking at
  an older version, the message tells the model which one
  (`prompt` with `viewing` and `newest`).
- **The chat's model picker, mode and effort, remembered by each design.** The
  composer row holds the host's composer controls (`context.composerControls`):
  the same searchable, sorted model picker, mode menu (Flash to Double Plus
  Ultracode; Democracy is not offered, because a panel needs the New-chat
  dialog's roster, and a remembered Democracy is sent as Ultra) and
  reasoning-effort menu as the chat. The page mounts them when a design opens,
  under that design's own `storageKey` (`d.<id>`, `ui/choice.js`), and disposes
  them when it closes, so two designs keep two choices and a design never runs
  on another's model. A pick is stored in this browser once it is made; until
  then the controls show the design's `choice` from `get_design` (its last
  prompt's model, mode and effort, recorded on the server), so another browser
  reopens each design on its own. A new design starts from the last choice the
  page showed or sent (`create_design` with `choice`), else the owner's most
  recent one; a Flash choice gives it only its model and subagent model, so it
  opens in the model's default mode. Each prompt sends their `runContext()`
  as `context`; `prompt` keeps only the keys the chat sends (model, mode,
  thinking, plan mode, subagents and their limits, effort, Democracy roster,
  other plugins' `plugin_options`), checks their types and bounds, drops the
  rest, and always sets the `cad-design` option itself and plan mode off: the
  page shows no to-do list, so a design run never plans. On a host without the
  controls the page shows no choice and the server's default model and mode
  apply. The Gateway still enforces model access and the mode rules.
- **The whole conversation stays.** `messages` pages the thread's durable
  message feed (`AgentRuns.list_messages`), which compaction never rewrites:
  the page shows the newest 100 messages, and **Show earlier messages** reads
  the page before them with the host's cursor (`before_seq`). The page only
  ever merges what arrives (`ui/history.js`): a failed load keeps every row
  and offers Retry, a reload reads back until it meets the rows shown, a
  reopened design shows what it showed while it reloads, a finished turn stays
  on screen until the history holds it, and the view follows the bottom only
  while the reader is there. An older host, or a thread with no feed rows
  (`run_events.backend: memory` after a restart), falls back to the
  checkpoint (`source: "checkpoint"`), which holds only what compaction kept.
- **A question shows as one.** A run that ends on `ask_clarification` shows
  its question open under "The assistant asks", with the context and numbered
  options the host wrote, not as a closed tool result (`isQuestion` in
  `ui/history.js`, by the row's `tool_name`), and its call's chip names the
  question. The note under the conversation says the assistant waits for an
  answer (`askedQuestion` in `ui/run-stream.js`) instead of that it made no
  version; the preview pane's banner still says the run made none. There is
  no form: a question with fields shows its text, and the answer goes in the
  prompt box.
- **Detailed log.** The design bar's **Detailed log** switch (`set_detailed`,
  off by default, stored on the server) records every model call of the
  design's runs in full, in the extension's own `traces.sqlite` beside
  `designs.sqlite`, never in the design's outputs. With it on, a mode that
  records no reasoning (Flash, or a model without thinking) shows "Flash
  records no reasoning; pick Reasoning or Pro". Past a cap (128 MiB a design,
  2 GiB an owner) calls are counted but not stored: the run reads as
  truncated, `get_design` and `run_status` report `log_full`, the page says so
  under the prompt, and a run that starts on a full log gets no narration
  note; the note is settled at a run's first call, so the system text holds
  for the run. At the owner cap every logged design of the owner reads as
  full, so one that has not run since says so before its run. Switching
  the log off during a run also marks that run truncated.
- **The Library.** The list bar's **Library** shows each live design's
  thumbnail, a tick box and its log's runs, size and answering models, and
  "Log full" when its log has reached a cap; a design without a logged run is
  disabled ("No detailed log"). Trashed designs' logs still count toward the
  owner cap, so `library` lists them as `trash` and the page shows them with
  **Clear log** (`clear_trace` takes a trashed design). **Select all**
  ticks every design with a log. **Export** fetches each ticked design's runs
  (`trace_runs`, then `export_run` per run, three at a time, with progress and
  Cancel) and builds one file in the browser (`ui/library.js`): Markdown (one
  `.md` for all ticked designs; a run whose last call failed or was stopped
  ends with its error and the results it was sent), OpenAI chat JSONL
  (`{messages, tools, metadata}` with `tools` and `metadata` as JSON strings
  and `weight` and `reasoning_content` on every assistant message, so a
  `datasets` loader that types columns from the first 10 MiB loads every
  line; one line per segment: a stretch of the run whose context grew only by
  answers and tool results, so its trained turns follow its last user
  message; earlier turns at `weight: 0`) or
  ShareGPT JSONL for LLaMA-Factory (`conversations` with `human`, `gpt`,
  `function_call` and `observation`, `system`, `tools` as a JSON string and
  `metadata`; one line per run, or per context after a compaction, holding
  only the run's own turns, with earlier ones in `system` as text, so each
  answer is a target once; a message the host adds after a tool result joins
  that observation, and the host's durable-context messages, built from the
  run's state, ride in `system`). Options: the model that answered (only runs it
  answered in full), include reasoning (on), redact secrets (on, done by
  `export_run`), only runs that made a version (a cadkit render line with a
  body rendered in the run's own tool results) and only finished runs
  (success with no `stop_reason` from a host cap, a last answer not cut off at
  the output limit, and a whole log). **Clear logs** deletes the
  ticked designs' logged runs after a confirm (`clear_trace`); their switches
  stay as they are. DeerFlow trains nothing.
- **The brief reaches only design runs.** A lead middleware at `MODEL_LOGICAL`
  appends a short design brief to the system message of a run whose
  `cad-design` option names a live design whose thread is the run's own;
  everything else, a forged option included, pays no tokens for it
  (`backend/tests/test_context_fit_critical.py`,
  `backend/tests/test_cad_design_end_to_end.py`). The brief gives the full
  cadkit command with absolute paths, in scripts too, and reads the skill's
  `<design>` and cadkit's `stand` as `design`, because the page lists only
  `/mnt/user-data/outputs/design`; names `str_replace` for the edit, which the
  loop detector counts as progress and a bash edit is not; names the
  requirements in `/mnt/user-data/workspace/design/spec.json` to re-read
  before a change, since compaction summarises the message that gave them;
  and asks the model to begin its answer
  with "No new version:" and why when a turn that should have made a version
  made none. It does not ask for `present_files`: the run names the design
  folder as shown by the page.
- **A design run is not offered the host's local image and video tools**
  (`MEDIA_TOOLS` in `constants.py`): a part needs none of them, their schemas
  cost more on every call than the brief, and a call to one can push a local
  model off the graphics card. The same middleware leaves them out on every call
  of the run, whatever its model and with `variants.routing: off`. Web search,
  web pages, product photos, data sheets and `view_image` stay.
- **What a run is told follows its model** (`variants.py`). The host describes
  the model the agent was built for (`AgentBuildContext.model`, extension API
  0.2.22; an older host does not, and its runs get the brief alone). A local
  model gets the `compact` variant after the brief: a line on what to read
  before the first write, and a card with the check loop, which outlives a
  summary of the conversation. Any other gets `standard`, the brief. A model of
  a known family (`FAMILIES`) also gets that family's note, at most 320
  characters (`FAMILY_NOTES` in `notes.py`). A model without tools is told to
  ask for another one. A run with the workflows options gets the brief alone,
  and so does every run with `variants.routing: off`. The choice is made at a
  run's first call and kept. A logged run keeps it (`trace_choices`), the
  export carries it (`run.variant`, `variant_reason`, `family`, `family_key`,
  `small_window`, and `family_note`: whether the run got one) and leaves the
  family's note out as it does the log's, and the Library lists and filters by it.
  A run told to stop because it cannot render is recorded as `standard` with the
  reason "no CAD container".
- **Designs and the trash.** Designs are stored per user in SQLite under
  `DEER_FLOW_HOME` (`storage_path`, default `cad-design/designs.sqlite`);
  deleted designs go to a trash inside the page. "Delete forever" also deletes
  the design's conversation thread with every version folder (`delete_thread`),
  because that thread is hidden from the chat lists.

Backend actions: `list_designs` (each design's id, title, `thread_id` and
times, with the step range `default_steps`, `min_steps` and `max_steps`),
`create_design` (optional `choice`, `language` and `steps`), `get_design` (the design, the
fixed `folder`, the host's `container` flag, the design's `choice`, its
`last_run` as `{id, started_at}` or null, kept after the run ends, and
whether its log is `detailed`), `rename_design`, `delete_design`,
`restore_design`, `purge_design` (the log too), `messages` (a page
of the conversation, each tool call as its id, name and one bounded line of
its arguments, with `has_more`, `next_before_seq` and `source`),
`prompt` (a design run, which names the design folder as shown by the page,
asks for the design's step budget and may carry attached images and a marked
spot),
`set_steps` (the design's step limit, null for the default),
`run_status` (`status`, the host's `stop_reason` for a run it capped, the
host's `error` for a failed run, cut at 2,000 characters, the run's
`started_at` when it is the design's last run, and `log_full` once it
ended), `cancel`, `set_variant` (what the design's next runs are told whatever
their model: `variant` and `notes`, each null for what the configuration says;
the page has no control for it), `set_detailed`, `library`, `trace_runs`, `export_run`
(one run as the record `cad-design.trace/1`, each call's `model` with the
effort that model was built with, when it has one) and `clear_trace`. It needs
extension API 0.2.18 (`HostPolicySnapshot.sandbox_container`,
`AgentRuns.list_messages`, `SURFACE_PRESENTED_PATHS_CONTEXT_KEY`,
`AgentRun.error`, `AgentRuns.start(recursion_limit=...)`).

Configuration (`plugins:` record `cad-design` in `config.yaml`):

```yaml
config:
  enabled: true
  storage_path: cad-design/designs.sqlite
  variants:            # optional; these are the defaults
    routing: auto      # off: every model gets the brief alone
    pins: {}           # a model's config name, the start of its id or a family: standard | compact
    notes: true        # false: no family notes
```

`max_source_bytes`, which sized the retired `scad_draft` tool, is still
accepted and ignored; config migration 79 removes it.

Tests:

```bash
cd examples/deerflow-extension-cad-design
uv pip install --python ../../backend/.venv/bin/python -e '.[dev]'
../../backend/.venv/bin/python -m pytest tests -q
```
