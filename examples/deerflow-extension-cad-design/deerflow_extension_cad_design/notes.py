"""What the model is told about the design.

The brief rides the system message only on design runs (middleware.py), so
ordinary conversations pay nothing for it. It is static text: the version
folders are the record, and the brief tells the model to read the newest one
instead of repeating it, which also keeps the system message cacheable.
"""

from __future__ import annotations

from .constants import FOLDER, WORKING_FILE

DESIGN_BRIEF = f"""## Design page
This conversation is a design on the user's Designs page. The page shows the newest version folder under {FOLDER}: its bodies in 3D, the view images, the checks and the files.
Follow the cad-modeling skill (read /mnt/skills/public/cad-modeling/SKILL.md first) with these fixed paths:
- Edit {WORKING_FILE} in place.
- Render with `cadkit.py render {WORKING_FILE} --design {FOLDER} --print-layout`: each render is the next version the page shows.
- Run check, views and print on {FOLDER}; export when the user asks for files or is happy.
- Before you change anything, read the newest version's report.json.
End each turn with what changed, which checks pass and what is left."""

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
