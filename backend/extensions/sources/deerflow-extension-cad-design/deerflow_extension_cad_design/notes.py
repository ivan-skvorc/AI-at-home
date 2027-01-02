"""What the model is told about the design.

The brief rides the system message only on design runs (middleware.py), so
ordinary conversations pay nothing for it. What may follow it depends on the
model that runs the design (variants.py): a reading line and the loop card for a
local model, and a short note for its family. It is static text: the version
folders are the record, and the brief tells the model to read the newest one
instead of repeating it, which also keeps the system message cacheable.

The page lists one folder, so the brief spells out every path in full: the
skill and cadkit's help name other folders (``<design>``, ``stand``), and every
command starts in /mnt/user-data/workspace, so a relative path or another name
renders where the page never looks. The lead prompt advises relative paths in
scripts whenever bash is bound, as it is on every design run that can render,
and the brief can only append, so it says that its rule wins in scripts too.
It names ``str_replace`` for the edit: the loop detector counts only
``write_file`` and ``str_replace`` as progress (FORK.md §42), so a model that
edits through bash looks stuck after a few versions and is told to wrap up.
It names spec.json beside the working file: compaction summarises the message
that stated the requirements, and the brief stays in the system message.
It asks for an answer that starts "No new version:" when no render reached the
folder, because models say they finished without one (design runs never run in
plan mode, actions.py, so no to-do reminder adds to it). It does not ask for
``present_files``: a design run names the folder as one the page shows the user
itself (actions.py, ``SURFACE_PRESENTED_PATHS_CONTEXT_KEY``), so the host's
delivery check counts a version under it as presented.
"""

from __future__ import annotations

from .constants import CADQUERY, FOLDER, OPENSCAD, SOLIDCRAFT, SPEC_FILE, WORKING_FILE, WORKING_FILES

#: cadkit as the cad-modeling skill installs it in the CAD container.
CADKIT = "/mnt/skills/public/cad-modeling/scripts/cadkit.py"

DESIGN_BRIEF = f"""## Design page
This conversation is a design on the user's Designs page, which shows only the newest version folder under {FOLDER} and sees no other folder.
Follow the cad-modeling skill (read /mnt/skills/public/cad-modeling/SKILL.md first) with absolute paths only, in scripts too, whatever the general instructions prefer; its `<design>` and cadkit's example `stand` both mean `design` here:
- Edit {WORKING_FILE} in place with str_replace, not bash.
- Check each change with `python3 {CADKIT} cycle {WORKING_FILE} --design {FOLDER}`: it renders the next version, then runs spec, check, views and print on it; `--design` never ends in v<N>.
- Export when the user asks for files or is happy.
- Before any change, read the newest version's report.json and the requirements in {SPEC_FILE}.
End each turn with what changed, which checks pass and what is left. If the turn should have made a version and no render printed `v<N>: ... -> {FOLDER}/v<N>`, begin with "No new version:" and why; never say done."""

#: A CadQuery design's brief: the same rules with its own working file, and the language named
#: once, so the skill's step 2 (which writes OpenSCAD unless the brief names CadQuery) and
#: cadquery.md's contract apply. The OpenSCAD brief stays byte for byte as it was.
CADQUERY_BRIEF = DESIGN_BRIEF.replace(WORKING_FILE, WORKING_FILES[CADQUERY]).replace(
    "Follow the cad-modeling skill",
    "This design is written in CadQuery: model.py as /mnt/skills/public/cad-modeling/references/cadquery.md says, never OpenSCAD.\nFollow the cad-modeling skill",
    1,
)

#: A SolidCraft design's brief. Its working file is a feature history only SolidCraft writes, so
#: the edit goes through a command file: written with ``write_file``, which the loop detector
#: counts as progress like the other languages' ``str_replace``.
SOLIDCRAFT_BRIEF = (
    DESIGN_BRIEF.replace(
        f"- Edit {WORKING_FILE} in place with str_replace, not bash.",
        f"- Change {WORKING_FILES[SOLIDCRAFT]} only by running solidcraft-cli on a command file you write with write_file.",
    )
    .replace(WORKING_FILE, WORKING_FILES[SOLIDCRAFT])
    .replace(
        "Follow the cad-modeling skill",
        "This design is written in SolidCraft: model.json as /mnt/skills/public/cad-modeling/references/solidcraft.md says, never OpenSCAD.\nFollow the cad-modeling skill",
        1,
    )
)

BRIEFS = {OPENSCAD: DESIGN_BRIEF, CADQUERY: CADQUERY_BRIEF, SOLIDCRAFT: SOLIDCRAFT_BRIEF}


def brief(language: str) -> str:
    """The brief for a design in *language*; an unknown one gets the OpenSCAD brief, as the store reads it."""
    return BRIEFS.get(language, DESIGN_BRIEF)


#: Added when the run cannot render in a per-thread CAD container (no container mode, or
#: no bash tool): the page cannot work, and the model must not pretend it does or run the
#: CAD code anywhere else.
NO_CONTAINER = (
    "This server runs no per-thread CAD container for this conversation, and the Designs page needs one, so run no CAD code. "
    "Tell the user to turn on per-thread container mode: `make sandbox-enable MODE=container`, then restart the Gateway; the CAD image builds itself. Then stop."
)

#: Added in place of all that follows when the run's model cannot call tools (variants.py): it
#: could only describe a part. The host binds the tools all the same, so this helps a model that
#: accepts the list and ignores it; Ollama refuses such a request before the model reads it.
NO_TOOLS = "The model of this conversation cannot call tools, so it can neither render nor check a part here: write no CAD code. Tell the user to pick a model that supports tools and send the message again. Then stop."

#: The first line of the ``compact`` variant (variants.py), by the design's language: what to read
#: before the first write, and nothing else yet. On a synced 32K Ollama entry the conversation is
#: summarized from about 5,000 tokens of messages, less than SKILL.md and every reference take.
_REFERENCES = "/mnt/skills/public/cad-modeling/references"
_READ_LATER = "Open any other reference only at the step that names it, and read only the part you need."
COMPACT_READING = {
    OPENSCAD: f"After SKILL.md read {_REFERENCES}/openscad.md and {_REFERENCES}/example.md before the first write. OpenSCAD is not Python: draw shapes in modules; no return, no +=. {_READ_LATER}",
    CADQUERY: f"After SKILL.md read {_REFERENCES}/cadquery.md before the first write. {_READ_LATER}",
    SOLIDCRAFT: f"After SKILL.md read {_REFERENCES}/solidcraft.md before the first write. {_READ_LATER}",
}

#: The loop on one card, the rest of the ``compact`` variant: a small window loses SKILL.md at its
#: first summary, and the system message stays. Under 600 characters, and every word in backticks
#: is a cadkit subcommand (both tested), so it cannot grow or drift unseen.
LOOP_CARD = """## Loop card
- `cycle` runs every check. Exit 0: all that ran pass; without spec.json no requirement was checked. Exit 1: a check failed. Exit 2: it could not run; fix its ERROR line and run it again.
- Each SPEC FAIL, CLASH, TIPS, FLOATING, PROBLEM, WARNING or ERROR line is a defect until you can name why it is not. Say its cause, change the geometry, never the check, and run `cycle` again.
- On an ATTEMPT 3 line, stop and ask the user.
- Before files go out: `robust`, `guide`, `export`.
- When earlier messages were summarized, read SKILL.md again before the next command."""

#: One short note per model family (``variants.FAMILIES``), at most 320 characters each: what this
#: family needs told in a long tool loop, for every version and re-tuned copy of it. The export
#: strips a run's note, like ``DETAIL_NOTE``: the model trained on the log is of another family.
#: ``deepseek``, ``qwen``, ``nemotron`` and ``muse-glimmer`` have none on purpose: no wording is
#: known to help them. docs/model-family-notes.md has the evidence behind each line.
FAMILY_NOTES: dict[str, str] = {
    "claude-opus": (
        "While a check fails or something asked for is not done, keep working in this turn: "
        "a summary that announces the next step, an offer to carry on or a question that blocks nothing does not end it. "
        "Stop when the checks pass, an ATTEMPT line prints or only the user can decide."
    ),
    "grok": (
        "While a check fails or something asked for is not done, keep working in this turn without asking whether to go on. "
        "When you say you will edit, render or check, make that tool call in the same message. "
        "Stop when the checks pass, an ATTEMPT line prints or only the user can decide."
    ),
    "gpt-sol": (
        "While a check fails or something asked for is not done, keep working in this turn: a partial pass, a plan or a suggested next step does not end it. Stop when the checks pass, an ATTEMPT line prints or only the user can decide."
    ),
    "gpt-astra": ("When a change request is unclear, take the likeliest reading, say what you assumed, and build and render it in this turn; do not propose it and wait. Write the closing message for a reader who saw none of the run."),
    "kimi": "On a later turn, change only what the user asked for and what a failing check forces. Offer any other improvement in the closing message instead of building it.",
    "gpt-oss": "There is no apply_patch, container.exec or repo_browser tool here: edit files as this brief says and run commands with bash.",
    "gemma": "A call or command typed in your text does not run: make every call a real tool call.",
}

#: Added last, after the brief and what the variant adds, on a run of a design whose detailed log is on (middleware.py), so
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

#: Appended to the user's message when they marked a spot of the part in the preview (actions.py
#: _pick). The words come first and say "this hole"; this line says which. The command asks cadkit
#: for the face there: ``=`` because argparse reads a value that starts with ``-`` as an option.
#: A message without a mark is sent as it was, so it costs nothing.
PICKED_SUFFIX = (
    "\n\n[Designs page: the user marked a spot on body {body} of v{version} in the preview: x,y,z = {at} mm, on a surface that faces {normal}. Their message is about that spot. "
    "Run `python3 {cadkit} face {folder}/v{version} --body={body} --at={at}` to learn which face it is, then find it in the model.]"
)

#: Appended to the user's message when it carries attached images; the uploads middleware lists
#: them for the model, and only a model with vision has ``view_image``. Messages without
#: attachments are sent as they were, so they cost nothing.
ATTACHED_SUFFIX = "\n\n[Designs page: the user attached {names} in /mnt/user-data/uploads/. Look at each with view_image before you design from it; if you cannot view images, say so and ask the user to describe them.]"

#: Appended last to the user's message when it carries a design they changed by hand in the Edit
#: tab (a SolidCraft design only). The page can store a file only in the thread's uploads, so the
#: model puts it in place (``install -D``: a design drawn from nothing has no folder yet). The
#: design itself is never quoted: it is long, and cadkit says what changed.
EDITED_SUFFIX = "\n\n[Designs page: the user changed the design by hand{since}. Before anything else, run `install -Dm644 /mnt/user-data/uploads/{name} {file}`, then `cycle` it as the next version. Keep what they changed.]"
