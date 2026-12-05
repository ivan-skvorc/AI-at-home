"""What the model is told about the design.

The brief rides the system message only on design runs (middleware.py), so
ordinary conversations pay nothing for it. It is static text: the version
folders are the record, and the brief tells the model to read the newest one
instead of repeating it, which also keeps the system message cacheable.

The page lists one folder, so the brief spells out every path in full: the
skill and cadkit's help name other folders (``<design>``, ``stand``), and every
command starts in /mnt/user-data/workspace, so a relative path or another name
renders where the page never looks. It asks for ``present_files`` because the
host ends a run that wrote outputs without presenting one of them as an error
("Artifact delivery incomplete"), and for an answer that starts "No new
version:" when no render reached the folder, because a Pro run's to-do
reminder pushes the model to say it finished.
"""

from __future__ import annotations

from .constants import FOLDER, WORKING_FILE

#: cadkit as the cad-modeling skill installs it in the CAD container.
CADKIT = "/mnt/skills/public/cad-modeling/scripts/cadkit.py"

DESIGN_BRIEF = f"""## Design page
This conversation is a design on the user's Designs page, which shows only the newest version folder under {FOLDER} and sees no other folder.
Follow the cad-modeling skill (read /mnt/skills/public/cad-modeling/SKILL.md first) with absolute paths only; its `<design>` and cadkit's example `stand` both mean `design` here:
- Edit {WORKING_FILE} in place.
- Render with `python3 {CADKIT} render {WORKING_FILE} --design {FOLDER} --print-layout`: each render is the next version; `--design` never ends in v<N>.
- Run check, views and print on {FOLDER}; export when the user asks for files or is happy.
- Read the newest version's report.json before any change.
- Before you answer, call `present_files` on files this turn wrote under {FOLDER}: the new version's model.scad, and its zip once exported.
End each turn with what changed, which checks pass and what is left. If the turn should have made a version and no render printed `v<N>: ... -> {FOLDER}/v<N>`, begin with "No new version:" and why; never say done."""

#: Added when the run cannot render in a per-thread CAD container (no container mode, or
#: no bash tool): the page cannot work, and the model must not pretend it does or run the
#: CAD code anywhere else.
NO_CONTAINER = (
    "This server runs no per-thread CAD container for this conversation, and the Designs page needs one, so run no CAD code. "
    "Tell the user to turn on per-thread container mode: `make sandbox-enable MODE=container`, then restart the Gateway; the CAD image builds itself. Then stop."
)

#: Added after the brief on a run of a design whose detailed log is on (middleware.py), so
#: the recorded run explains each step. Left out when the workflows extension's Ultracode
#: brief rides the run: with it the request has no room to spare on a 32K model
#: (backend/tests/test_context_fit_critical.py). The export strips this exact text, since
#: a model trained on the log runs without it.
DETAIL_NOTE = (
    "## Detailed log\n"
    "This run is recorded to train a smaller model. Before each tool call, say in one or two sentences what you will do and why. "
    "After each cadkit command, say what passed, what failed and what you change next, with the numbers."
)

#: Appended to the user's message when the page shows an older version than the newest.
VIEWING_SUFFIX = "\n\n[Designs page: the user is looking at v{seq} ({folder}/v{seq}), not the newest version.]"
