"""Names shared by the actions, the middleware and the store."""

from __future__ import annotations

import re

NAMESPACE = "cad-design"
#: The one folder a design's thread renders into. Each design has its own thread, so
#: the path is fixed; cadkit writes every render as the next ``v<N>/`` under it, and
#: those folders are the design's versions.
FOLDER = "/mnt/user-data/outputs/design"
#: The working file the model edits in place; every render copies it into its version.
WORKING_FILE = "/mnt/user-data/workspace/design/model.scad"
#: The languages a design is written in, picked on New design and fixed for its life: one
#: design's versions come from one working file. A design stored before the choice existed
#: has no language row and is an OpenSCAD design.
OPENSCAD = "openscad"
CADQUERY = "cadquery"
SOLIDCRAFT = "solidcraft"
LANGUAGES = (OPENSCAD, CADQUERY, SOLIDCRAFT)
#: Each language's working file; cadkit copies it into every version under its own name.
WORKING_FILES = {OPENSCAD: WORKING_FILE, CADQUERY: "/mnt/user-data/workspace/design/model.py", SOLIDCRAFT: "/mnt/user-data/workspace/design/model.json"}
#: The numbered requirements the skill writes beside the working file; cadkit's ``cycle``
#: checks each version against it (``spec``), and the brief names it so the model re-reads
#: them once compaction has summarised the message that stated them.
SPEC_FILE = "/mnt/user-data/workspace/design/spec.json"
#: The tool a run needs to drive cadkit; without it the run has no container shell.
BASH_TOOL = "bash"
#: The host's local image and video tools, which a design run is not offered (middleware.py).
#: A part needs no picture or clip, the five schemas cost more tokens on every call than the
#: brief does, and a call to one can push a local model off the graphics card. The tools that
#: search, read and show images stay: a part is often made to fit a product or a data sheet.
MEDIA_TOOLS = frozenset({"generate_image", "generate_video", "list_media_models", "refine_start", "refine_verdict"})
ID = re.compile(r"[0-9a-f]{32}")
RUN_ID = re.compile(r"[A-Za-z0-9_-]{1,128}")
#: The run-context keys a design remembers from its last prompt and a new design starts
#: from: the model, mode and effort the host's composer controls show for it.
CHOICE_KEYS = ("model_name", "mode", "reasoning_effort", "subagent_model_name")
#: What a design run is told besides its brief (variants.py): nothing, the reading line and the
#: loop card, or, for a model that cannot call tools, to stop. The last is found, never chosen.
STANDARD = "standard"
COMPACT = "compact"
VARIANTS = (STANDARD, COMPACT)
TOOLLESS = "no-tools"
#: The workflows extension's run-option namespace. Its Ultracode brief rides any run
#: that carries these options, which leaves no room for the detailed log's note, the loop
#: card or a family's note.
WORKFLOWS_NAMESPACE = "community.workflows"
#: The detailed log's own file, beside ``designs.sqlite`` (traces.py).
TRACES_FILE = "traces.sqlite"
#: Where a stored message held an image: the image is a log body of its own, by digest.
IMAGE_REF = "image_ref"
#: The ``additional_kwargs`` flag of the host's durable-context messages (DurableContextMiddleware):
#: hidden user messages built from the run's state, one at the head and one per later change.
DURABLE_CONTEXT = "durable_context_data"
