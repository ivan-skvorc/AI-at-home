# CAD design page

**Designs**, in the sidebar right under Democracy, opens a page of its own for
designing a part with the assistant. You describe the part on the left; the
assistant writes it as parametric code (OpenSCAD, CadQuery or SolidCraft, picked
on New design) in this design's own sandbox container, renders every body, checks
the bodies against each other and against the printer, and each render becomes a
version you can open on the right: the bodies in 3D, the view images, the check
results, the code and the files. It is a bundled extension,
`examples/deerflow-extension-cad-design`, on by default; the maintainer's
reasoning is in [FORK.md §58](../../FORK.md).

The assistant follows the bundled `cad-modeling` skill, the same one an ordinary
chat on a container sandbox uses. The page gives that work a fixed place: one
design, one conversation, one folder of versions. Each design keeps its own
model and its whole conversation, and a design's **Detailed log** records its
runs in full, which the **Library** exports as Markdown or as JSONL for
fine-tuning a smaller model.

## Before you start: the CAD container

**The page needs the per-thread container sandbox, which runs the CAD image.**
The model's OpenSCAD and Python run only inside that container, never in the
Gateway, so on the default sandbox (no shell for the agent) the page cannot
work. `make config` and `make setup` offer container mode when Docker is
installed; to turn it on later:

```bash
make sandbox-enable MODE=container   # per-thread containers, on the CAD image
```

Then restart (`make dev`, `make start`, `make up` or `make docker-start`).

**The CAD image sets itself up.** Container mode runs on
`deerflow-sandbox-cad:local`, built on this host and never pulled. Every start
reads the image from the `config.yaml` the Gateway loads (the project root's
when `backend/config.yaml` exists too) and checks it before the Gateway starts:

- **Current:** nothing happens.
- **Missing** (a fresh install): the stock sandbox image is pulled if needed and
  tagged as the CAD image, so the start goes on at once, and the CAD image
  builds in the background. The build log is `logs/sandbox-cad-build.log`.
  Until it is done, new sandboxes run on the stock image, which has no
  OpenSCAD: the assistant says so and stops instead of designing.
- **Out of date** (an update changed `docker/sandbox-cad/Dockerfile`, its
  `requirements.txt` or the pinned base): the previous CAD image stays in use
  while the new one builds in the background.
- **A failed build** never stops a start. The same sources are retried
  automatically once a day; `make sandbox-cad-image` builds the image now, in
  the foreground, and that build counts as current too.
- **A `logs/` or build log you cannot write** (root's, after a `sudo make dev`
  or `sudo make up`): the start names the file and starts no build. Fix its
  owner, or run `make sandbox-cad-image`.
- **Stopping a build.** Killing the pid a build reports (in its log, or
  when a second `make sandbox-cad-image` refuses to start) stops its
  `docker build` before the lock is released, so the next start cannot begin
  a second build beside it. A start that finds a build running says whether it
  runs in the background, with its log, or as `make sandbox-cad-image` in
  another terminal, whose output stays in that terminal.

A sandbox that was already running when a build finished keeps its old image
until it idles out or the Gateway restarts, so start a new design, or restart,
once the log says the build is done. An install that already ran container mode
on the stock image (`ghcr.io/agent-infra/sandbox:1.11.0`) is moved to the CAD
image by config migration 80 on its next start. It changes only that line of
`config.yaml` (and the `config_version` line), so your comments stay, unless
the same upgrade also adds a field your file lacks or runs an older migration
that rewrites the file; then the comments go and `config.yaml.bak` keeps the
original. A custom `image:` is never touched.

- **Opting out.** `make sandbox-enable MODE=container IMAGE=stock` keeps the
  stock image (and the Designs page without OpenSCAD).
- **Apple Container uses the stock image.** It cannot see a locally built
  Docker image. On a Mac with its `container` CLI, `make dev` and
  `make start` run the sandboxes on it in the open network mode, which is also
  what a section without `network:` means, so there container mode uses the
  stock image by default. The restricted modes (`allowlist`, `isolated`) need
  Docker's networks and run on Docker, so they get the CAD image as on any
  other host. When the CAD image is configured but Apple Container runs the
  sandboxes (for example after the mode went back to open), the start warns
  and names `IMAGE=stock`. `IMAGE=cad` always works under `make up` and
  `make docker-start`, whose sandboxes run on Docker.
- **The cost is Docker and a large image.** The image is the pinned AIO sandbox
  (`ghcr.io/agent-infra/sandbox:1.11.0`, over 13 GB unpacked) plus OpenSCAD
  2026.12-RC2 with the BOSL2 library, PrusaSlicer 2.4, the DejaVu and Liberation fonts, and trimesh,
  manifold3d, shapely, rtree, embreex and CadQuery 2.7.0 in the image's own Python, and
  the SolidCraft 0.70.0 program (466 MB of it). A
  rebuild leaves the replaced image behind; `docker image prune` removes it.
  The image details are in
  [the CAD image](../../backend/docs/CONFIGURATION.md#the-shipped-example-the-cad-image).
- **Each design's conversation gets its own container**, with the usual
  container-mode limits: 2 GiB of memory by default, an idle timeout, and the
  shell's own network. Renders, checks and pictures fit in those 2 GiB, a plate of
  900 holes included. A STEP export of a body of more than about 50,000 triangles
  can need more; set `DEER_FLOW_SANDBOX_MEMORY=4g` in the Gateway's environment.
- **Without container mode, the page says so.** When this DeerFlow does not run
  sandbox containers, the page shows a banner with the command above. A design
  run that has no shell is told to give you the same command and stop, so it
  never pretends to have rendered anything.

## Using it

1. **Designs → New design.** The page opens on your designs. Each card shows
   the shaded render of the design's newest version that has one, cropped to
   its iso view, and the card's line names that version (`v3 · …`); a card
   says "No render yet" when none of the design's last three versions has a
   render. Coming back from a design shows its latest render. New design first
   asks which language to write it in: **OpenSCAD** (with BOSL2: fast renders
   and meshes), **CadQuery** (true fillets and an editable STEP; each body
   takes about two seconds to build) or **SolidCraft** (exact solids and STEP,
   and you can [change the design by hand](#change-a-design-by-hand)). The
   design keeps that language for all its versions, and its card, its Library
   row and the open design's bar carry the language's name on its colour, amber
   for OpenSCAD, blue for CadQuery and green for SolidCraft.
   Designs made before the choice are OpenSCAD. Under the languages,
   **Step limit** sets how many steps each of the design's runs may take:
   1000 by default, about 57 model turns, from 20 up to the server's ceiling,
   with the number of turns shown under it
   ([below](#each-design-keeps-its-model)). Describe the part
   with its sizes in millimetres, what moves and what it must fit. To show
   it, **Attach image** under the prompt adds a sketch or a photo, up to four
   a message; pasting or dropping an image into the box does the same, and
   **×** on its chip takes it off. An image alone is a message too: the page
   sends "Design from the attached image." Under the prompt are the chat's own
   controls: the model picker (search, sorting, prices, and which models read
   images: only a model marked *reads images* can look at its render), the
   mode (Flash, Reasoning, Pro, Ultra, and Plus and Double Plus Ultracode when
   Script workflows is on) and the reasoning effort. They belong to this design, apart
   from any chat's choice and any other design's: the design reopens on the
   model, mode and effort its last message ran with
   ([below](#each-design-keeps-its-model)). For a mechanism the assistant
   builds the way the numbers favour first and names the others in its answer;
   ask for one and it builds that next. It does not wait for answers before
   the first version: what you left out it chooses and lists as assumptions.
   When it asks with its question tool (`ask_clarification`), the question
   shows open under **The assistant asks**, with its options numbered, and the
   note below it says the assistant waits for your answer; one written into an
   answer shows as that answer. Reply in the prompt box.
2. **Watch it work.** The conversation follows the run live, with each tool call
   as one line. The bar at the top shows the design conversation's tokens and
   cost, the same indicator the chat header shows, and updates after each step. Every time the assistant renders, a new version appears on the
   right; the page lists the versions again after each tool result and when the
   run ends. The conversation keeps every message: **Show earlier messages** at
   its top loads older ones ([below](#the-whole-conversation)). A run that ends
   without a new version gets a banner above the tabs that says so, whatever
   the answer says ([below](#when-a-run-makes-no-version)).
3. **Look at a version.** The newest is selected by default. The tabs:
   - **Preview**: every body of the version in 3D, each in its own colour and
     with its own show and hide switch, with Fit, Top, Front and Iso views and
     the size in millimetres. A click or tap on the part
     [marks a spot](#point-at-a-spot) for your next message.
   - **Edit**: the version in SolidCraft's editor, in a SolidCraft design
     ([below](#change-a-design-by-hand)).
   - **Views**: the shaded render and the cross-sections the assistant drew.
   - **Checks**: short summaries of the render, the clash check and the print
     check (below).
   - **Code**: the version's `model.scad` (`model.py` or `model.json`), read-only.
   - **Files**: every file of the version, as download links.
4. **Talk about an older version.** Pick it in the version list and write; your
   message tells the assistant which version you are looking at. The next render
   is still the next number: versions are a history, not branches.
5. **Get the files.** Ask for them, or say you are happy: the assistant writes
   `guide.pdf` (a print and assembly guide), exports STEP and 3MF into the
   version, reads every file back against its body, and packs them into
   `design-v<N>.zip` with a manifest. The print-layout STLs are there from the
   first render.
6. **Keep a log, and export it.** Switch on **Detailed log** in the design's top
   bar before the runs you want to keep; **Library**, on the Designs list,
   exports the logs as Markdown or as JSONL for fine-tuning
   ([below](#the-detailed-log)).

At 768 px and narrower the page becomes tabs, with the conversation as one of
them.

## Point at a spot

Instead of describing where something is, click it. On the **Preview** tab a
click or a tap on the part draws a black and white target there and puts a chip
above the prompt with the body and the place, for example "Marked: lid at X 12,
Y -3, Z 0 mm". Then write what you want: "make this hole wider", "round this
edge". The assistant gets the body, the point in the model's own millimetres,
the direction the face looks and the command that tells it which face that is,
so a model that cannot read images knows the place too.

- **One spot at a time.** Another click moves it. Turning, panning and zooming
  the view, and a click beside the part, leave it where it is. Seen from behind,
  the target shows faintly through the part.
- **It goes with your next message and is gone once that run starts.** Your
  message then shows what you marked. A mark alone sends nothing: write a few
  words with it.
- **To take it off**, press **×** on the chip. Opening another version or
  another design takes it off too, because the same coordinates may be another
  face there.
- **For a hole, click its wall.** Seen straight from above, a click into a
  through hole meets nothing; turn the part until the wall shows.
- **Hide a body to reach the one behind it**, with its switch in the list of
  bodies: a hidden body cannot be marked.
- **On a phone** the chip shows over the preview, and above the prompt once you
  open the Prompt tab.

## Change a design by hand

A SolidCraft design has an **Edit** tab: a CAD program in the browser, with
sketches, a history of features and named sizes, on the version you are looking
at. A new design opens empty there, so you can also draw it yourself and let the
assistant go on from that.

- **It fills the window.** Only a row with the status and the buttons stays above
  the editor. **Exit full window** puts it back beside the conversation, and the
  tab opens that way from then on; **Full window** goes back. Save returns to the
  conversation, where the checks are reported.
- **Save as next version** hands your change to the design's container, which
  renders and checks it like any other version. It is a short run of the
  assistant, on the model the design uses: it costs a few model turns.
- **A message takes your unsaved changes along**, from whichever tab you send
  it, so "now add a lid" builds on what you drew. A line above the prompt says
  so.
- **A newer version never replaces unsaved changes.** The Edit tab then says
  which version yours start from and offers to open the newer one instead. Your
  next message does not carry them; Save still does.
- **Unsaved changes live in the open page only.** Leaving the design or closing
  the browser tab asks first; moving to another DeerFlow page does not.
- **It loads when you open the tab, about 110 MB each time**, because browsers
  keep no copy of a page that is held apart from the login. On this machine or
  the home network that is seconds. On a phone the tab says so and waits for a
  tap.
- **On a touch screen** one finger turns the view, two zoom and move it, and a
  tapped number field brings up a number pad. On a phone the editor starts
  without its Browser panel (the list of bodies and sketches; **View → Browser
  Tree** shows it) and without the names under its tools. Looking at a
  design and changing a size work well there; drawing is easier on a larger
  screen.
- **The editor starts with DeerFlow** when `config.yaml` runs the CAD container.
  When it is not running, the tab gives the command, `make solidcraft`; the
  assistant can work on the design without it. When DeerFlow was updated and its
  web server still runs the old settings, the tab says that instead: start
  DeerFlow again (`make up`). When the editor's download breaks off, the tab says
  why and **Retry** loads it again.

SolidCraft is another project's program. It runs in your browser in a frame that
can read neither your DeerFlow login nor any page of DeerFlow
([SECURITY.md](../../SECURITY.md)); the page passes it a design and takes one
back.

## When a run makes no version

The page shows only the version folders under `/mnt/user-data/outputs/design`.
A run that renders into another folder, or renders nothing, leaves the preview
as it was, even when the assistant's answer says it is done. The page says so.

- **The banner.** Once a run has ended, the page checks whether the newest
  version's `model.scad` was written after the run started; cadkit copies it
  into every new version first. When it was not, a banner above the tabs says
  "The last run made no new version: nothing was rendered into
  /mnt/user-data/outputs/design", and that there is nothing to preview or that
  the preview still shows the version on screen, "whatever its answer says".
  It shows on every tab, and on a phone in the Preview tab, which gets a dot
  while you read the conversation. Below that line it says:
  - why DeerFlow stopped the run, when it did: the run kept repeating the
    same tool calls, used up its token budget, reached its step limit or a
    spending cap, the model's answer hit its output length limit, the
    provider ended it for safety reasons, the work drifted from the request,
    it started too many subagents, or the Gateway restarted during it;
  - where it rendered instead, for a render into another folder under the
    outputs: "It rendered into outputs/stand/v1, which this page does not
    show." (a render into a version's own folder reads "outputs/design/v1/v1");
  - which files the run wrote anywhere under `/mnt/user-data/outputs`, each a
    download link with its size (the first 30, then how many more), or "It
    wrote no file under /mnt/user-data/outputs", with a pointer to the
    commands under "bash result" in the conversation.
- **An export or a check is not a warning.** When every file the run wrote
  went into versions that already existed (you asked to export, check, draw
  views of or lay out a version), the banner is a plain note instead: "The
  last run made no new version; it added these files to v1:", with the
  files as download links.
- **When it shows.** After every run, including one that failed or was
  stopped and one you followed again after reloading the page, and for the
  design's last run when you open the design later. It goes when the next run
  starts or you leave the design. A turn that only answered or asked a question
  made no version either, so it gets the banner too; when the assistant asked
  you a question with `ask_clarification`, the note in the conversation says
  it waits for your answer instead of that it made no version.
- **What it cannot show.** The page can read only `/mnt/user-data/outputs`, so
  a file the run wrote under `/mnt/user-data/workspace` is neither linked nor
  counted. The search goes 4 folders deep and stops after 200 entries, and
  says when it searched only part of the outputs. It skips DeerFlow's own
  folders at the top of the outputs (`.tool-results`, where long command
  outputs are saved for the assistant to read back) and the design's older
  versions, except the one on screen and any the run wrote into.
- **A version without `report.json`.** While a run is active it reads as
  still rendering. Once no run is, it says its render stopped before it
  finished (an error, or the command's time limit), shows the STL files it
  holds, and asks you to have the assistant render again.

**Where the files must go.** The design's instructions give the assistant the
whole command that checks each change, with absolute paths:

```bash
python3 /mnt/skills/public/cad-modeling/scripts/cadkit.py cycle /mnt/user-data/workspace/design/model.scad --design /mnt/user-data/outputs/design
```

It renders the next version with its print layout, then runs the spec, clash
and tipping, views and print checks on it, each under its own header, and ends
with one line that gives each stage's result.

Every command the assistant runs starts in `/mnt/user-data/workspace`, so a
relative path, or the folder names of the skill's and cadkit's own examples
(`<design>`, `stand`), would render where the page never looks. The
instructions and the `cad-modeling` skill therefore use absolute paths only,
in scripts too (DeerFlow's general instructions prefer relative paths in
scripts; the design's instructions say theirs win), and `--design` is always
the design folder, never a `v<N>` inside it.

**Edits and requirements.** The instructions ask the assistant to edit
`model.scad` with its `str_replace` file tool, not through the shell:
DeerFlow's loop detection counts only file-tool edits as progress, so a run
that edited through the shell repeated the same `cycle` command and was told
to wrap up after a few versions. They also name the requirements file,
`/mnt/user-data/workspace/design/spec.json`, to read with the newest
`report.json` before each change: in a long conversation compaction
summarises the message where you gave the sizes, and the file keeps them
exact.

**An honest end of turn.** The design's instructions ask for it; they cannot
force a model to follow them, which is why the banner above judges from the
files.

- **The page hands the versions over.** DeerFlow records whether a run that
  wrote output files presented one of them (`present_files`), and local models
  often skip the call. Every design run tells DeerFlow that the page shows
  `/mnt/user-data/outputs/design` itself, so a version rendered there counts
  as delivered and the assistant is not asked to present it. A run whose new
  files all lie outside that folder, such as a render into `outputs/stand`, is
  recorded as not delivered unless the assistant presents one of them. Only a
  run that takes part in a goal fails for that.
- **A failed run says why.** Under "The run failed." the page shows
  DeerFlow's reason as plain text, the message the chat shows for that run.
  For a run that takes part in a goal this can be "Artifact delivery
  incomplete: no produced output artifact was presented".
- **A step-limit stop is not a failure.** A run the step limit stopped keeps
  what it rendered, so its notice opens with one line, "The run reached its
  step limit (1000 steps) before it finished.", which takes the limit from
  DeerFlow's own reason ("The run stopped at its step limit
  (recursion_limit=1000) before finishing.") instead of repeating it. Any
  files the run created but never presented follow as DeerFlow listed them,
  then how to go on: that what it rendered is kept, when it made a version,
  and that a message continues where it stopped. The page says that last
  sentence in your language in place of DeerFlow's "Send a message to
  continue.", so it appears once. When the run stopped before it made a
  version, the preview's banner says so and the notice does not claim
  anything was kept. How many steps a run gets is
  [below](#each-design-keeps-its-model).
- **The notice belongs to a run the page followed**; a design opened after
  its run ended shows the banner above, not the notice.
- **A failed render is reported as one.** When a turn should have made a
  version and no render reached the design folder, the assistant is asked to
  begin its answer with "No new version:" and why, and never to say the work
  is done. When cadkit could not run (exit 2), the skill tells the assistant
  to fix the `ERROR` line and render again, and never to report a version,
  check or file that no command printed.
- **Design runs have no to-do list.** The page cannot show one, so a design
  run never plans, whatever the mode: the assistant gets no to-do tool and no
  to-do reminders, which saves about 335 tokens on every request of a Pro,
  Ultra or Ultracode design run, and two of each turn's steps. The mode still
  sets the reasoning and whether the assistant delegates; in the chat, Pro and
  Ultra still plan ([context guide](context.md)).

## Each design keeps its model

The model picker, the mode, the reasoning effort and, on a mode that delegates,
the subagent model under the prompt belong to the design that is open. The page
mounts them when you open a design, under that design's own key, and removes
them when you leave it, so two designs keep two choices and a design never runs
on the model you picked for another one.

- **What a design shows.** A choice you made for this design in this browser
  wins there. Without one, the design shows what its last message ran with: the
  model, mode, effort and subagent model, recorded on the server once the run
  was accepted. So another browser, or one whose storage was cleared, reopens
  each design on its own model.
- **A new design** starts from the last choice the page showed or sent. On a
  freshly loaded page it starts from the most recent choice the server
  recorded: the one a message ran with, or the one a new design started with,
  whichever came last. Flash is the exception: after a Flash message a new
  design keeps the model (and subagent model) but opens in that model's
  default mode and effort, because Flash turns thinking off where the model
  allows it.
- **A choice you never sent** stays in this browser only. Designs from before
  this change show your default model until their next message.
- **The Gateway still decides.** Model access, the mode rules and the subagent
  limits apply as in the chat, and a model that is no longer configured falls
  back as in the chat.
- **Its own step limit.** The modes are the chat's, and by default so is the
  number of steps a run may take: 1000. New design takes another number, and
  **Step limit** in the design's bar changes it for its next runs; setting it
  back to the default stores nothing, so the design follows the default. The
  field offers 20, below which one turn cannot finish, up to the server's
  step ceiling, and shows the number as about steps / 17.5 model
  turns. Each message's run gets the whole limit again. A step is one stage of the agent's
  graph, and one model turn with its tool calls passes through 17 or 18 of
  them, so 1000 steps buy at most about 58 turns in Flash, Reasoning and Pro
  and 54 in Ultra and Plus Ultracode (counted on the stock agent, 2026-12-30;
  a check that sends the model back costs more). A fix takes about four turns
  with `cycle`, so one message buys about 14 fix cycles. Design runs used to
  get 250, the default for runs that do not ask for a number, so a complex
  design stopped at its step limit where the same mode in the chat went on.
  The server's step ceiling (`max_recursion_limit`, 1000 by default) caps it
  as it caps the chat's. To go above 1000, an administrator raises
  **Step ceiling** in Settings → Run limits (up to 100,000); the page offers
  the new maximum the next time it loads a design or the list, with no
  restart. **Steps for background runs** there sets the number for runs that
  ask for none, so it changes neither chats nor designs. Double Plus Ultracode has no step limit
  here either and runs until it is done; only a spending cap stops it.

## What follows the model

Every design run gets the same short design brief. What it is told besides
follows the model that runs it, because one text does not suit a small local
model and a large hosted one. There is no list of models to keep: the server
already knows whether a model runs on your Ollama and what it is called.

| The model | Is told, after the brief |
| --- | --- |
| A local one (Ollama) | The **compact** variant: which pages of the skill to read before the first write, and a card with the check loop, which stays when a long run is summarized and the skill's own page does not |
| A hosted one | The **standard** variant: nothing more |
| Of a known family | A note of at most 320 characters on what that family tends to get wrong in a long tool run, such as ending the turn on a plan |
| One marked `supports_tools: false` | To ask you for a model that can call tools, and stop. A provider that refuses the tool list outright, as Ollama does, ends the run with its own error instead |

- **Families, not models.** The notes are written per family, so a new version
  or a re-tuned copy needs no change here. The families are `claude-opus`,
  `grok`, `gpt-sol`, `gpt-astra`, `kimi`, `deepseek`, `qwen`, `muse-glimmer`,
  `nemotron`, `gemma` and `gpt-oss`. A family is read from the start of the
  model's id, whatever version or uploader's name is around it, so
  `qwen3.8:27b`, `qwen3-coder-next` and `huihui_ai/Qwen4-abliterated` are all
  `qwen`. A model of another family, or a family without a note (`qwen`,
  `deepseek`, `muse-glimmer` and `nemotron` today), gets the general text. Why each
  family has its note, or none, is in
  [what each family is told](../model-family-notes.md).
- **What it costs.** On a synced 32K model the compact variant and the longest
  note add about 295 tokens to each model call of a design run, and the longest
  note alone about 70 on a hosted model. Ordinary chats pay nothing.
- **Settled per run.** The choice is made at a run's first model call and holds
  to its end. In Plus and Double Plus Ultracode every model gets the brief alone,
  because the Ultracode instructions leave no room.
- **A fallback model** that answers in the chosen model's place is told what the
  chosen model is told.
- **A server without per-thread containers** tells every model only that, as
  before.

Change it under `variants:` in the extension's record in `config.yaml` (see
[Configuration](#configuration)) and restart the Gateway:

- **Pin a model, a version or a family** to `standard` or `compact`, for example a local
  model large enough to need no card, or an Ollama model you reach through an
  OpenAI-compatible entry, which the server takes for a hosted one. A model is
  named by its `name:` in `models:`. A version is the start of the model's id up to
  a whole word: `qwen3.8` covers every Qwen 3.8, re-tuned copies included, and
  `qwen` every Qwen. The closest pin wins: the model's own name, then the longest
  start, then the family. A pin that fits no model changes nothing, without an
  error: a logged run says "pinned as ..." as its variant's reason when one applied.
- **`notes: false`** leaves the family notes out and keeps the variants.
- **`routing: off`** switches all of it off: every model gets the brief alone, as
  before this existed.

To compare two texts on one task, one design can be set to a variant of its own:
the backend action `set_variant` takes `design_id`, `variant` (`"standard"`,
`"compact"` or null) and `notes` (true, false or null), null leaving that half
to the configuration. It wins over a pin, not over `routing: off`, and holds for
the design's next runs. The page has no control for it.

A logged run records what it was told and why, and the Library shows and filters
by it (below).

To see whether the text helps one of your models, run
`make cad-bench MODEL=<config name> DRY_RUN=1`, and then without `DRY_RUN`
([how it works](../../backend/scripts/benchmark/cad_bench/README.md)). It costs
model calls and changes no setting. `ARMS=cadquery,openscad` compares two
languages on that model instead of two texts. While it runs, set `memory: enabled: false` in
`config.yaml` if memory is on, or one side's runs can teach the other's.

## The whole conversation

The conversation comes from the design conversation's message history, the one
the chat reads, which keeps every message. Context compaction shortens only what
the model is sent on its next turn; the page still shows everything.

- **Paging.** Opening a design shows the newest 100 messages. **Show earlier
  messages** at the top loads the 100 before them, and the view keeps your
  place.
- **Nothing shown goes away.** A load that fails keeps every message on screen
  and offers **Retry**. A design you reopen shows what it showed while it
  reloads. While a run streams, its finished steps move from the live view into
  the history, and the finished turn stays until the history holds it. The view
  follows new messages only while you are at the bottom, so you can read back
  during a run.
- **What a message shows.** An assistant message names the model that answered.
  A tool call is one line. A very long message stops at "Shortened here.":
  20,000 characters of your or the assistant's text, 4,000 of a tool's output.
  Messages the chat hides and subagents' messages are not shown.
- **What the model keeps.** A long design run is compacted: the model gets a
  summary and the newest part of the conversation. On a model whose entry
  declares a large `context_window` (most stock entries an API key switches on)
  compaction starts at 150,000 tokens, or at about half of a window of 200K to
  262K, as on the Kimi K3.1 Pro entry of OpenRouter. A ChatGPT-plan model has the
  window its catalog names: 272K starts at 136,000 tokens, 500K at 150,000 (a plan
  connected before January 2027 needs one **Refresh models** in Settings → Models →
  Subscriptions). It keeps the newest 30,000
  and shows the summary whole up to 32,000 characters. On a model with no
  declared window (Claude Haiku 5.5, whose long prompts cost five times as much,
  for example) it starts at 32,000 tokens, keeps 16,000
  and cuts a summary over 6,000 characters in the middle; adding the model's
  `context_window` to its entry lifts all three.
  The skill's reminder line keeps the path of its `SKILL.md` and, after a
  compaction, names the skill's pages the model had read, such as
  `references/openscad.md`, so it re-reads them before applying them. Before
  a compaction the line gains nothing.
- **Without a stored history.** With `run_events.backend: memory` the history
  is gone after a Gateway restart, and with `database.backend: memory` the
  Gateway cannot serve it; the page then shows the conversation's working copy
  instead, which after a compaction holds only the recent part.

## The detailed log

**Detailed log**, a switch in the design's top bar, records the design's next
runs in full, so you can train a smaller model on a larger one's CAD work
(knowledge distillation), for example a small local model on runs by a large
one. It is per design and **off by default**; the switch is stored on the
server, so it holds in every browser, and only the design's owner can turn it on.

- **What is recorded.** Every call of the main model on the design's runs, as
  the provider received it: the system prompt, the tool list and the messages,
  after every change DeerFlow makes to a request (the shortened tool
  descriptions of a small context window among them). With it the answer:
  reasoning, text, tool calls, token counts, the model that answered, how long
  the call took, and every retry. Each call also records the model as it was
  built, with the reasoning effort it was sent: the effort you picked is what
  the run asked for, and a model without effort control is sent none. A
  system prompt or tool list is stored once per design, and a message or an
  image once however many calls resend it.
- **What is not recorded.** Runs started before the switch went on. Subagent
  calls (Ultra delegates to them) and the steps a Script workflow runs in
  conversations of their own: only the main model of the design's own
  conversation is logged. Flash produces no reasoning, so with the log on and
  Flash (or a model without thinking) selected, the page says Flash records no
  reasoning; pick the Reasoning mode or Pro for runs you mean to train on.
- **What it costs.** On a logged run in Flash, Reasoning, Pro or Ultra, the
  design's instructions gain a note of about 60 tokens asking the model to say
  before each tool call what it will do and why, and after each `cadkit`
  command what passed and what it changes next, so the record explains itself.
  That note rides every model call of the run, and the answers grow by those
  sentences. In Plus and Double Plus Ultracode the note is left out, because
  the Ultracode instructions leave no room for it, so those runs are recorded
  but not narrated. Recording itself sends nothing to the model.
- **Where it lives.** In the extension's own `traces.sqlite`, next to
  `designs.sqlite` under `DEER_FLOW_HOME` (`cad-design/traces.sqlite` by
  default), created the first time a design's log is switched on, and never in
  the design's outputs, where the model could read its own log. `make backup`
  includes it. A design's log holds at most 128 MiB and one user's logs 2 GiB;
  past that, calls are still counted but no longer stored, and the run is
  marked truncated. The page then says the log is full, beside the switch and
  on the design's Library card; at the 2 GiB limit it says so for every design
  whose log is on, before any of them runs again. A run that starts on a full
  log is not asked to narrate. Whether a run narrates is settled at its first
  model call and holds for the whole run, so its instructions never change
  part-way (near a limit a call with new images may not fit while the next,
  smaller one does). A design in the Trash keeps its log, and that log
  still counts toward your 2 GiB: the Library lists it under **Logs of designs
  in the Trash** with **Clear log**, so you can free the space without
  restoring the design.
- **Privacy.** The log is stored as the model saw it: your messages, the files
  and command output it read, and the system prompt with your memory facts.
  The page lists and exports only your own designs' logs; anyone who can read
  the server's files can read `traces.sqlite`. Secrets are removed when you
  export, not when a call is recorded (below).
- **Stopping and deleting.** Switching off stops recording from the next model
  call and keeps what was recorded; a run that was going on then is marked
  truncated, because its log is not whole. **Delete forever** removes the design's log
  with the design. **Clear logs** in the Library empties the ticked designs'
  logs after you confirm, and keeps each design's switch as it was.

## The Library: exporting logs

**Library**, next to Trash on the Designs list, shows each of your designs (not
the Trash) with its thumbnail, a tick box and its log: the runs, the size, the
models that answered, the variants the runs were told and the families of their
models ([What follows the model](#what-follows-the-model)), and "Log full" when the log has reached its size
limit. A design without a logged run cannot be ticked and says "No detailed
log", or "Detailed log on · no run recorded yet". Below them, the trashed
designs that still hold a log, each with its size and **Clear log**.

1. Tick designs, or **Select all**, which ticks every design that has a log. The
   bar shows how many are ticked and roughly how large their logs are.
2. Pick a format and the options:
   - **Markdown (.md)**: one file to read. A section per design (runs, models,
     tokens, versions), then each run: a table of what was asked and what
     answered (requested model, mode and effort, configured model, answering
     models, the variant with its reason, the family, status, calls, tokens, model and tool time, versions, tools), the
     system prompt, and each turn from the run's prompt on, with reasoning
     folded in `<details>` and all text in code fences. A run whose last model
     call failed or was stopped ends with that call's error and the tool
     results it had been sent, so the version its last render made is counted.
   - **OpenAI chat JSONL**: a line per stretch of a run the model saw as one
     growing conversation, for fine-tuning with tool calls and reasoning.
   - **ShareGPT JSONL (LLaMA-Factory)**: one line per run, in LLaMA-Factory's
     ShareGPT layout, holding only that run's own turns as turns.
   - **Answered by** (any model): only runs whose every call that model
     answered, so a fallback model's answers stay out.
   - **Variant or family** (any): lists only the designs with a run that was told
     that variant, or that was started on a model of that family, whether or not
     the family has a note, and exports only those runs. A design that leaves the
     list loses its tick; **Clear logs** still clears every run of a ticked design.
     A run logged before the variants existed has neither.
   - **Include reasoning** (on), **Redact secrets** (on), **Only runs that
     made a version** (off): a run counts when its own `cadkit` render output
     reports a version with at least one body rendered, and **Only finished
     runs** (off): runs that ended in success on their own, so not stopped by
     one of DeerFlow's caps (model output length, loops, tokens, safety; the
     run still reads as success, with a `stop_reason`), whose last answer was
     not cut off at the model's output limit, and whose log is whole (neither
     the size limit nor switching the log off cut it).
3. **Export.** The page fetches each ticked design's runs three at a time, shows
   its progress and stops on **Cancel** or when you leave the Library. It then
   hands one file to the browser and says "Download started", because the
   browser may still ask where to save it. The file is named
   `<design-title>-log.<ext>` for one design, else
   `cad-design-logs-<date>.<ext>`, with `md`, `openai.jsonl` or
   `sharegpt.jsonl` as the extension. A run logged while the log was full has
   no call stored whole, and a run stopped or failed before the model answered
   has no answer to train on, so neither gives a JSONL line; the page counts
   each kind and says why, and when they are all that matched it says so
   instead of "No run matched".

**Clear logs** deletes every logged run of the ticked designs for good, after
a confirm. Their Detailed log switches stay as they were, so a design whose log
is on records its next runs again.

**DeerFlow trains nothing.** The file is built in your browser from the
recorded runs, and the training happens in your own tooling.

**What an export leaves out.** With **Redact secrets** on, text in the shape of
an API key or token (`sk-…`, GitHub `ghp_…` and `github_pat_…`, Slack `xox…-`,
AWS `AKIA…`, Google `AIza…`, Hugging Face `hf_…`), a `Bearer` token and a PEM
private key becomes `[REDACTED]`. That is pattern matching: a password, a
private address or a name in your messages stays, so read the Markdown export
before you share a dataset. Every Library export also drops the `<memory>`
facts from the system prompt, the detailed log's own note and the note for the
chosen model's family (the model you train is usually of another family), and
shows an image as `[image]`. The compact variant's reading line and loop card
stay, because a local model trained on the log gets them too. A hosted model's
runs do not hold them: to train a local model on those, pin that family to
`compact` before you record. The trained model gets the note of the family its
own name starts with: call it `cad-4b` rather than `qwen3.5-cad` if it should run
on exactly the text it was trained on.

**The JSONL lines.**

- **OpenAI chat JSONL**: `{"messages": [...], "tools": "...", "metadata": "..."}`.
  The system prompt is the first message, then the conversation as the model
  had it on the stretch's last call, then its last answer. Assistant messages
  carry `content` (`""` beside tool calls when the model wrote no text),
  `reasoning_content` (with Include reasoning on, on every assistant message:
  `""` where the model wrote none, which Qwen templates render as they render
  a missing one), `tool_calls`, whose `function.arguments` is a JSON string,
  and `weight`; a tool result is
  `{"role": "tool", "tool_call_id", "name", "content"}`. `tools` (the tool
  list) and `metadata` are JSON strings, and every assistant message has the
  same keys, because a dataset loader that stores lines in Arrow (`datasets`,
  so TRL and LLaMA-Factory) fixes every column from the first 10 MiB of the
  file, about 190 lines: a key that first appears later, or a value whose
  column was `null` there (no effort chosen on the first runs, then
  `"high"`), fails the whole load. As objects, the tools' schemas would also be
  merged into one type, giving every tool the others' parameters as `null`.
  Assistant turns from before the stretch (earlier runs of the design, the
  run's own earlier steps) carry `"weight": 0`, the stretch's own answers
  `"weight": 1`, and `metadata.trainable_from` is the index of the first
  message the stretch produced. From there on, an assistant message is the
  answer as the model gave it, even where DeerFlow later sent the model a
  shortened copy (the payload of a blocked file write is elided in later
  requests). A turn whose tool call the provider could not parse keeps that
  call with its raw `arguments`, so its error result still has its call, and
  carries `"weight": 0` too. A new stretch, so a new line
  (`metadata.segment` of `metadata.segments`), starts wherever the model's
  context changed other than by its answers and their results: once the model
  has read a skill (the design brief's first step), DeerFlow adds its
  durable-context message after that turn and keeps it there, a hidden user
  message listing the skills read and the files named by tool output no longer
  in the request (a render's result shows its own folder, so a render adds
  none; a later change adds another such message instead of rewriting the
  first); its notes on tool results and on that message are in the system
  prompt from the first call, so a tool call leaves the system prompt as it
  was; it adds a loop or budget warning for one request only, and the images a
  `view_image` call loaded for one request on a window of 64K or less, while on
  a larger one they stay after that call until newer looks push them out of the
  four-image limit; and compaction rewrites the context. So every trained turn
  of a line comes after the line's last user message, where Qwen-style chat
  templates write the reasoning. `metadata` has the same keys on every
  line: the design, the run, the requested model, mode and effort,
  `effective_model` (the configured model), `provider_models` (the names the
  provider answered with), `variant`, `variant_reason`, `family`, `family_key`
  (the exact id the family was read from) and `small_window` (what the run was
  told and why, `null` on an older log), `status`, `stop_reason` (why one of DeerFlow's caps
  ended the run, else `null`), `finished` (what **Only finished runs** keeps),
  the times, the versions and `truncated`.
- **ShareGPT JSONL**: `{"id", "conversations": [{"from", "value"}], "system",
  "tools", "metadata"}`, with `from` one of `human`, `gpt`, `function_call`
  and `observation`, alternating as LLaMA-Factory requires, `tools` as a JSON
  string, and `metadata` as in the OpenAI lines (a JSON string) without
  `trainable_from`.
  Reasoning comes first in a turn as `<think>…</think>`. A `function_call`
  value must be JSON after that block, so the text the model wrote beside a
  call goes inside the block, after the reasoning; parallel calls are one
  `function_call` holding a list, and their results one `observation`, which
  also holds what DeerFlow added after them (the images a `view_image` call
  loaded, a warning). LLaMA-Factory trains every `gpt` and `function_call`
  turn and reads no weight, so a line is one whole run from its prompt on,
  each step a structured turn: what came before (earlier runs) is text in
  `system` after "Earlier in this conversation:". DeerFlow's durable-context
  messages are no turns either: they ride in `system` after the system prompt,
  as the run's last call had them, and neither they nor a look's images leaving
  a later request split a run.
  A run whose context was
  compacted gives one line per context; after the compaction the prompt is
  followed, as text after "Since then:", by the turns the previous line
  already holds. Each answer is a training target in one line only. A turn
  whose tool call the provider could not parse is left out with its result.

Prefer the OpenAI format when the student model should learn tool calls with
their reasoning. Keep only the teacher's whole runs: pick it under **Answered
by** and tick **Only finished runs**, or filter the lines of either format on
`json.loads(line["metadata"])` (`provider_models`, and `finished`, which is
`status` success with no `stop_reason`, no cut-off last answer and not
`truncated`) before training.

### Loading an export for training

These are facts about outside tools that DeerFlow does not test. The TRL and
LLaMA-Factory lines were checked once by hand, with transformers 5.6, datasets
4.0, TRL 0.24, LLaMA-Factory 0.9.5 and the Qwen3 and Qwen3.5 templates; the
Axolotl line comes from Axolotl 0.21's source. Check them against the version
you install before a long training run.

- **Parse `tools` and `arguments` when you render, never before you load.**
  Qwen3.5 templates iterate `arguments` as a mapping and fail on a string, so
  render-time code parses both; parsed objects stored back into an Arrow
  dataset come out with the other tools' and calls' keys as `null`, which the
  template then writes into the prompt. `datasets` also gives every message
  the keys of all others, as `null`, which is why the code below drops them.
- **TRL** (`SFTTrainer`) cannot take the file as it is: `tools` and
  `metadata` are strings, and TRL reads no `weight`, so it would train the
  earlier runs' answers again in every later line, and an answer the export
  marks `"weight": 0` after `trainable_from` (it holds a call the provider
  could not parse, which is no answer to imitate). Drop the lines that hold
  such an answer, then turn each line into a prompt and a completion, split
  at `trainable_from`, and TRL trains the completion only. The completion
  holds the stretch's tool results too; for a loss on the model's turns alone
  use LLaMA-Factory. The ShareGPT file is for LLaMA-Factory only: TRL keeps
  its `human` and `gpt` roles, which chat templates do not know.

  ```python
  import json
  from datasets import load_dataset

  def trainable(line):
      """False when an answer of the line's own part is no answer to imitate."""
      k = json.loads(line["metadata"])["trainable_from"]
      return not any(m["role"] == "assistant" and m["weight"] == 0 for m in line["messages"][k:])

  def to_text(line, tokenizer):
      tools = json.loads(line["tools"])
      messages = []
      for message in line["messages"]:
          message = {k: v for k, v in message.items() if v is not None and k != "weight"}
          for call in message.get("tool_calls", []):
              try:
                  call["function"]["arguments"] = json.loads(call["function"]["arguments"])
              except ValueError:  # an unparseable call in the context before trainable_from
                  call["function"]["arguments"] = {}
          messages.append(message)
      k = json.loads(line["metadata"])["trainable_from"]
      prompt = tokenizer.apply_chat_template(messages[:k], tools=tools, tokenize=False)
      full = tokenizer.apply_chat_template(messages, tools=tools, tokenize=False)
      return {"prompt": prompt, "completion": full[len(prompt):]}

  dataset = load_dataset("json", data_files="cad-design-logs.openai.jsonl", split="train")
  dataset = dataset.filter(trainable)
  dataset = dataset.map(to_text, fn_kwargs={"tokenizer": tokenizer}, remove_columns=dataset.column_names)
  longest = max(len(tokenizer(row["prompt"] + row["completion"]).input_ids) for row in dataset)
  ```

  Check that `full` starts with `prompt` for your model's template before a
  long run; it does for the Qwen3 and Qwen3.5 templates.
- **Sequence length.** Every line opens with DeerFlow's whole system prompt
  and tool list, about 40 KB of text or roughly 10,000 tokens (more in Ultra),
  before the first user turn. The skill the model reads first adds about 10 KB, so
  even a short run (the skill read and two renders) comes to about 14,000 tokens,
  and a long run to tens of thousands. The tools' defaults are far shorter:
  LLaMA-Factory's `cutoff_len` is 2048 and TRL's `SFTConfig.max_length` is
  1024. Neither stops with an error. LLaMA-Factory keeps each answer and cuts
  what came before it down to the start of the system prompt, so the answer
  is trained without the user's request and the line's later turns are
  dropped; TRL cuts from the end, so the completion goes and nothing is
  trained. Set `cutoff_len` or `max_length` above your longest line, measured
  with the model's own tokenizer (`longest` above). A ShareGPT line holds
  about what its run's last OpenAI line holds, so the OpenAI export of the
  same runs measures both.
- **LLaMA-Factory**: list the ShareGPT file in `dataset_info.json` with
  `"formatting": "sharegpt"` and `"columns": {"messages": "conversations",
  "system": "system", "tools": "tools"}`; the `from` values are its default
  tags, and it ignores the `metadata` column. Pick the template that matches
  the model you train (`qwen3_5` for Qwen3.5).
- **Axolotl**: the OpenAI file with `type: chat_template` and
  `field_messages: messages`; it parses the `tools` and `arguments` strings
  itself, and refuses a line whose call the provider could not parse, so drop
  those lines (an assistant turn with `weight: 0` after `trainable_from`)
  first. Its per-message training flag is named by `message_field_training`;
  point it at `weight` to leave context turns out of the loss.

## What a version holds

The design's conversation always works in `/mnt/user-data/outputs/design`, the
only folder the page shows ([above](#when-a-run-makes-no-version)). The
assistant edits one working file, `/mnt/user-data/workspace/design/model.scad`,
in place with `str_replace`, and every render writes the next folder, `design/v<N>/`:

| File | What it is |
| --- | --- |
| `model.scad` | The OpenSCAD the version was rendered from |
| `<body>.stl` | One mesh per body, in millimetres, where the body sits in use |
| `assembly.glb` | All bodies in one file for viewers (metres, Y up, one node per body) |
| `report.json` | The render: each body's size, volume, whether it is a closed solid, overlaps as modelled, what changed since the version before and any OpenSCAD warning that is a defect |
| `check.json` | The clash and gap check across poses and sweeps |
| `spec.json` | Each numbered requirement the model was measured against, with OK or FAIL |
| `stability.json` | Whether the assembly tips over in each pose, with your loads |
| `section.json`, `orient-<body>.json` | Cut areas, centroids, second moments and holes; ranked ways to lay a body on the bed |
| `views/shaded*.png`, `views/sections*.png` | The shaded render, four orthographic views with hidden faces removed, edges drawn and a scale bar, and the cross-sections |
| `print/` | Every body laid flat for printing: its STLs, `report.json`, `print.json` and the slicer's `print.gcode` |
| `fea/<body>/` | A stress field from `cadkit.py fea`: `fea.json`, `fea.png` and the solver's input `fea.inp` |
| `<body>.step`, `bodies.3mf` | Written on export and read back: one STEP per body and a 3MF of the bodies |
| `export.json` | What export read back: each STL, STEP and the 3MF against the body it came from |
| `guide.pdf` | The print and assembly guide: parts, a page and a dimensioned drawing per body, the assembly steps, the checks |
| `design-v<N>.zip` | The delivery: print-layout STLs, 3MF, STEP, `model.scad`, the guide, the views, the results and `manifest.json` with each file's size and sha256 |
| `test/` | Test pieces: the bodies cut by a box around one joint, to print first, with `test.json` |
| `<body>-cq.step` | An editable STEP rebuilt in CadQuery, with `<body>-cq.compare.json` proving it matches the body |

Dimension studies go to `design/studies/<name>/<value>/`, outside the versions,
so the version list stays one entry per render.

The page reads these files through the host's thread file routes, which serve
only the design owner's own outputs and work while a run is still going.

## What the checks mean

Every check runs on the model in the container; none of them is a print. The
assistant runs them as one `cadkit.py cycle` command per version, so each
change is rendered and checked the same way.

- **Render**: a model that does not parse, or whose `assert` fails, makes no
  version at all, and the error names the line. Every body renders, is a closed
  solid and is one piece unless meant otherwise; two bodies that overlap where they sit are a clash as modelled. A
  warning that means OpenSCAD left part of the file out (an unknown name, a 2D
  shape in a 3D body, a variable set twice) fails the render, and each render
  says what changed since the last one, or that nothing did.
- **Requirements**: the assistant writes your measurable requirements to
  `spec.json` (sizes with a tolerance, pieces, mass) and `cadkit.py spec` checks
  each against the bodies, a line per value.
- **Clashes and gaps**: the bodies are moved through every pose and swing the
  assistant wrote down, and any overlap in any step is a clash; gaps under the
  clearance you asked for are marked tight, and the smallest gap is reported.
  A body that nothing holds up in a pose (drawn in the air) is `FLOATING`, unless
  the poses say a hand holds it.
  The same poses are checked for tipping: the bodies' centre of mass, with the
  loads you named (a tablet on the rest), must stay inside the footprint.
- **Views**: the sections and the shaded render (four orthographic views with
  hidden faces removed, edges drawn and a scale bar) are for the assistant to
  look at (when its model reads images) and for you to check by eye. Every
  model also reads the cuts as numbers (`cadkit.py section`: each cut's area,
  holes and their centres), which stay in the conversation where a picture
  does not, and a model that cannot read images says in its report that it
  could not look.
- **Print**: the print layout sits on the bed with a flat face; overhangs,
  bridges, one-sided ledges, thin walls and bodies close enough to fuse are
  named, the layout must fit the bed, and PrusaSlicer slices it without supports
  for grams and time, then each body alone and with supports, so a body that
  needs support is named with its grams. The settings come from the G-code
  itself, and one that differs from what was asked is a warning. The slicer's
  own warnings count as problems. A load you name on a body
  (`print --load body=0,0,-20`) is turned with the body as it prints; a load
  that pulls the layers apart is a problem. A hole on the
  bed without a chamfer fails, because the squashed first layer closes it; a
  body printed inside another is named as captive; a cavity sealed inside a body
  is named at render, since it prints as infill. A problem that is a judgement
  call (an overhang the user will support, say) can stay only in `waivers.json`
  beside the model, with its reason, which the report repeats; a part in
  mid-air, off the bed or fused to another cannot be waived.
- **Fits, stops, bores and belts**: `cadkit.py fit` measures how far a lid or
  plug moves in its socket and calls it loose past twice the clearance;
  `stop` follows a hinge or slide to its first contact; `bores` compares holes
  and nut traps with the hardware table (a bare M3 hole binds a screw) and
  checks that holes in different parts line up; `belt` says whether a belt or
  chain loop closes on whole teeth. `diff` shows where a body changed between
  two versions.
- **Parts cadkit writes**: screw holes, heat-set insert holes, nut traps and
  counterbores come from `cadkit.py hardware` at the fork's print allowances,
  as teardrops when the hole lies along the bed. `cadkit.py coupon` makes a
  small fit-test print with the size and one step either side, marked by
  notches, to print before the part.
- **Robustness and repeats**: `cadkit.py robust` tries each size at 10% either
  side and names the ones that break a body or a pose (`FRAGILE`), so a
  feature tied to one number shows before you change it. When three versions
  in a row fail the same check, `cycle` prints `ATTEMPT 3` and the assistant
  stops to ask you rather than try a fourth time.
- **Strength**: worked out from the loads you gave by `cadkit.py calc` (beams,
  snap fits, pins, flexures), with each step of the arithmetic and a safety
  factor, on the real cross-section `cadkit.py section` measured. It is a
  textbook calculation with typical material values, not a simulation. Where
  no textbook case fits the shape, `cadkit.py fea` meshes the body and solves
  it with CalculiX, and always prints the textbook figure beside it.
- **Orientation**: for a body that prints badly as laid out, `cadkit.py orient`
  ranks the ways to lay it on the bed and gives the line to paste.
- **Export**: every STEP, the 3MF and every STL are read back and compared with
  the body they came from (volume within 0.5%, bounding box within 0.05 mm); a
  mismatch fails the export and no zip is written.

The checks' own tests are in `tests/skills/test_cadkit.py`,
`tests/skills/test_cad_geometry_checks.py` and
`tests/skills/test_cad_generated_parts.py`. Skill Review CI runs
them without OpenSCAD, so the end-to-end ones skip there; run them where
OpenSCAD, trimesh and manifold3d are installed, such as inside the CAD image:
`python -m pytest tests/skills -q -rs`.

## Limits

- **No picture or clip making.** A design conversation is not offered the local
  image and video tools (ComfyUI). A part does not need them, and without them
  each step is shorter for the model. Ask for a picture or a clip in an ordinary
  chat.
- **Attached images.** At most four a message, stored in the design
  conversation's uploads with the chat's own upload route and limits. A PNG,
  JPEG, WebP or GIF of at most 4 MiB and 2048 px on its long side is sent as
  it is; anything else, a phone's HEIC photo for instance, is redrawn in the
  browser as a JPEG of at most 2048 px on a white background, so a
  transparent sketch stays readable. Only a model marked *reads images* can
  look at them; any other says it cannot and asks you to describe the image.
  The conversation shows the image's name under your message.
- **Every result is a check on the model.** Real strength, the fit to a real
  object and how your printer handles a bridge are not checked. Tell the
  assistant how a print came out; it changes the clearance or the feature.
- **The STEP is faceted** unless the assistant rebuilt the body in CadQuery.
  The export STEP is written from the mesh through CadQuery's kernel, each
  triangle a face: good for checking a fit in a CAD program, not for editing
  features. A body over 60,000 triangles is refused for STEP until it is
  rendered with a lower `$fn`. Ask for an editable STEP and the assistant
  rebuilds the body in CadQuery as `<body>-cq.step` and proves it against the
  OpenSCAD body with `cadkit.py compare` (symmetric difference under 1% of the
  volume); round features differ by about 0.3% at `$fn = 48`, because
  OpenSCAD's circles are polygons.
- **OpenSCAD is a release candidate.** The image installs 2026.12-RC2, the
  project's own AppImage, held to its SHA-256. Its Manifold backend draws most
  bodies in under a second where 2021.01 took seconds to minutes; only a
  `minkowski` of a body with round holes can still take minutes. A body gets 600
  seconds per render, and a render that runs out of time says to render again
  with more time, not to drop the feature.
- **A design made before 2027 can come out different when it is rendered
  again**, because OpenSCAD 2021.01 drew it. Parts that only touch may no longer
  join (`2 separate shells`, or `NOT A CLOSED SOLID`); a row with a count of 0 is
  now left out, where 2021.01 drew two of it; a `twist` gets finer steps, and a
  line of letters comes out about 2% wider. A file the design loads with `use`
  no longer keeps its own `$fn`, so its round parts can get coarser, and a value
  without a name after named ones (`box(a = 10, 5)`) now goes to the next free
  argument instead of the first. Some old files stop with an error: a list with
  an empty place, a revolved outline that crosses the axis by a rounding error,
  and BOSL2 loaded with `use`. Saved versions keep their files. `render`
  prints what changed since the version before (`since v3`), letters that
  shifted included, so if the exact shape of an old design matters, ask for a new
  version of it before you ask for a change.
- **2 GiB of memory by default** for the whole container, as above.
- **Two font families.** `text()` can draw with DejaVu and Liberation only.
- **One library: BOSL2.** The assistant draws gears, threads and rounded edges
  with BOSL2 v2.0.791, which the image installs; it includes nothing else
  except files it wrote. Building the image fetches OpenSCAD and BOSL2
  from github.com.
- **CadQuery designs.** Pick CadQuery on New design and the assistant writes
  the design as `model.py` in CadQuery 2.7.0 instead of OpenSCAD, and runs
  the same checks on it; the Code tab shows `model.py`. Its edges can carry true fillets, and its STEP is
  exact: faces, holes and fillets open as features in a CAD program. Each
  body takes about two seconds to build, mostly loading CadQuery. A CadQuery
  design has no gear or thread library, so the assistant draws those from
  formulas. A design keeps one language for all its versions: asking an
  OpenSCAD design for CadQuery gets a pointer to a new design, not a switch.
- **SolidCraft designs.** Pick SolidCraft on New design and the assistant writes
  the design in SolidCraft 0.70.0 as `model.json`, a file with sketches, a
  feature history and named sizes. It gets
  the same checks, and its STEP is exact. Each new version names what changed in
  the design's sizes and features since the one before. `solidcraft-cli` runs on
  x86-64 only, as CadQuery does here.
- **Designs made before this version** keep their conversation, but their
  browser-rendered drafts are no longer shown; ask the assistant to render the
  design again in the container.
- **Designs are yours.** They are stored per user and kept out of the chat list.
  **Delete** moves a design to the Trash, where you can restore it; **Delete
  forever** also deletes its conversation, every version folder and its log.
- **Whether a run made a version compares two clocks.** The run's start time is
  the Gateway's and a file's time is the machine's that holds the sandbox's
  files. On one machine they agree; with a remote provisioner or a Kubernetes
  volume, a few seconds of drift can make the banner judge a run wrongly in
  either direction.
- **A reload reads back at most 1,000 messages** to meet what the page shows.
  If more arrived while the design was open somewhere else, reload the page.
- **A log's tool list can name one tool too many.** The host drops
  `manage_current_work` from a request when no queued message waits, after the
  log has seen the request, so an exported tool list can carry it although the
  provider was not sent it.
- **Tool time in a log is an estimate**: the gap between a model call that asked
  for tools and the next call.

The design instructions reach design runs only; ordinary chats and subagents
never see them and pay no tokens for them.

## Configuration

The record is in `config.example.yaml` and was added to existing installs by
config migration 78:

```yaml
plugins:
  - name: cad-design
    package: deerflow-extension-cad-design
    use: deerflow_extension_cad_design:install
    enabled: true
    required: false
    config:
      enabled: true
      storage_path: cad-design/designs.sqlite  # relative = under DEER_FLOW_HOME
      # Optional, these are the defaults (see "What follows the model"):
      # variants:
      #   routing: auto   # off = every model gets the brief alone
      #   pins: {}        # a model's name, a version (qwen3.8) or a family -> standard | compact
      #   notes: true     # false = no short note for the model's family
```

The design store lives under `DEER_FLOW_HOME`, so `make backup` includes it,
and so does the detailed log, `traces.sqlite` beside `designs.sqlite`; the
version folders are the conversation's outputs. The log has no setting of its
own: it is switched per design on the page. Config migration 79 removes a
`max_source_bytes` key that sized the old drafts; until it runs, the key is
accepted and ignored. Turn the page off with
`make extension-disable NAME=cad-design` and restart the Gateway; the record
stays, and `make extension-enable NAME=cad-design` turns it back on.
