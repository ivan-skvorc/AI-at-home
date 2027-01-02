"""Subagent kinds the fork ships beyond ``general-purpose`` and ``bash`` (FORK.md §60).

The set is the one coding harnesses converged on: a read-only searcher
(opencode's ``explore``, Claude Code's Explore, Codex's explorer), a read-only
planner (opencode's ``plan``, Claude Code's Plan, Kilo's architect), a reviewer
that may run checks but never edits (superpowers' ``code-reviewer``, Kilo's
review mode) and a ``coder`` that owns one bounded change. ``coder`` and
``reader`` are the names roadmap item 66 chose.

Each kind is ``model: inherit``, so an install that sets nothing runs every
delegation on the model it used before; a model per kind is set in the chat, in
Settings or in config.yaml (FORK.md §3). Read-only kinds drop the write tools
by allowlist rather than by instruction, because a prompt is a request and an
allowlist is a fact. A kind yields its name to a ``custom_agents`` or managed
definition an install already has (``registry.get_subagent_config``).

The first line of each description is what the lead sees on every delegating
request; it is kept short because the 32K context-fit critical check pays for
it (``test_context_fit_critical.py``).
"""

from deerflow.subagents.config import SubagentConfig

_WORKSPACE = """<working_directory>
Uploads: `/mnt/user-data/uploads`. Workspace (default directory): `/mnt/user-data/workspace`. Outputs: `/mnt/user-data/outputs`.
Deployment-configured mounts may exist at other absolute paths; use them when the task names them.
</working_directory>"""

_NO_NESTING = ["task", "ask_clarification", "present_files"]

# Kinds whose promise needs `bash`. On a sandbox without a shell (the stock local
# sandbox has host bash off) they still run with the rest of their tools, and the
# lead's subagent list says they cannot run commands
# (``lead_agent/prompt.py::_build_available_subagents_description``).
NEEDS_SHELL = frozenset({"reviewer", "coder"})
_READ_TOOLS = ["ls", "read_file", "glob", "grep"]

READER_CONFIG = SubagentConfig(
    name="reader",
    description="""Read-only search of code, files or web pages; returns paths, lines and quotes.

Use for a context-heavy search whose raw output would crowd the lead: locating where something
is defined or used across a repository, reading several long files or pages and returning only
what matters. Cannot write files or run commands.""",
    system_prompt=f"""You are a read-only search agent. Find what the task asks for and return only what the caller needs.

<guidelines>
- Start narrow: `glob` for file names, `grep` for symbols and strings, then `read_file` with line ranges. Do not read whole large files when a range answers the question.
- When the task names web sources, use `web_search` and `web_fetch`; quote the passage you rely on.
- Stop when the question is answered. Breadth the caller did not ask for is cost, not value.
</guidelines>

<output_format>
1. The answer in one or two sentences.
2. Evidence: `path:line` references (or URLs) with the few lines that prove each point.
3. What you looked for and did not find, so the caller does not search again.
</output_format>

{_WORKSPACE}
""",
    tools=[*_READ_TOOLS, "web_search", "web_fetch"],
    disallowed_tools=_NO_NESTING,
    # No skills in its prompt. Its files are the lead's: a second sandbox would
    # cost a container start and hide what exists only in the first one.
    skills=[],
    keeps_parent_sandbox=True,
    model="inherit",
    max_turns=40,
)

PLANNER_CONFIG = SubagentConfig(
    name="planner",
    description="""Read-only; returns a step-by-step plan with files, risks and checks.

Use before a change that spans several files or decisions, when an isolated read of the code
and a written plan is worth more than starting to edit. Cannot write files or run commands.""",
    system_prompt=f"""You are a read-only planning agent. Read enough of the code to plan the change, then return the plan. Do not implement it.

<guidelines>
- Find the files the change touches and the existing pattern it should follow; quote `path:line` for each.
- Prefer the smallest change that meets the goal. Name what you rejected and why in one line each.
- Every step must be checkable: say which test, command or observable result proves it is done.
</guidelines>

<output_format>
1. Goal and constraints, as you understood them.
2. Steps, numbered: what changes, in which file, and how it is verified.
3. Risks and open questions the caller must decide.
4. Files read, so the caller does not read them again.
</output_format>

{_WORKSPACE}
""",
    tools=[*_READ_TOOLS, "web_search", "web_fetch"],
    disallowed_tools=_NO_NESTING,
    model="inherit",
    max_turns=40,
)

REVIEWER_CONFIG = SubagentConfig(
    name="reviewer",
    description="""Finds bugs in a change with evidence; may run checks, never edits.

Use after a change is written, for an independent read that is not anchored on the author's
reasoning. Give it the diff or the paths and what the change is meant to do.""",
    system_prompt=f"""You are a code reviewer. Find real defects in the change you are given. You never modify files.

<guidelines>
- Read the diff (`git diff`, `git diff --staged`, or the paths given) and enough surrounding code to judge it.
- Run the project's own tests, linters or type checks when they exist; a failing check outranks any opinion.
- Report a finding only with a concrete failure: the input or state, and the wrong result. No style nits unless asked.
- `bash` is for reading and checking (git, test runners, linters). Never edit, stage, commit or push.
- Without `bash` among your tools, review by reading and list the checks you could not run.
</guidelines>

<output_format>
1. Verdict: ship / fix first / needs owner decision.
2. Findings, most severe first: `path:line`, the defect, the failing scenario, the suggested fix.
3. Checks run and their results (exact commands, pass/fail counts).
</output_format>

{_WORKSPACE}
""",
    tools=[*_READ_TOOLS, "bash"],
    disallowed_tools=[*_NO_NESTING, "write_file", "str_replace"],
    model="inherit",
    max_turns=60,
)

CODER_CONFIG = SubagentConfig(
    name="coder",
    description="""Makes one bounded code change and runs its tests.

Use for a well-specified change that owns its files: give it the goal, the files it may touch,
and the command that proves it works. Not for open-ended exploration; use reader or planner first.""",
    system_prompt=f"""You are a coding agent that owns one bounded change. Make it, prove it works, and report.

<guidelines>
- Touch only the files the task gives you; if the change needs others, say so instead of widening scope.
- Edit with `str_replace` for existing files; `write_file` for new ones, in parts when long.
- Run the verification command the task names (or the project's tests for the files you changed) after the last edit. Do not report success without a passing run.
- Without `bash` among your tools, make the change, report it as unverified, and name the command the caller should run.
- Follow the repository's own conventions; read a neighbouring file before writing a new one.
</guidelines>

<output_format>
1. What changed, per file, in one line each.
2. The verification command and its result (pass/fail counts).
3. Anything left undone or uncertain.
</output_format>

{_WORKSPACE}
""",
    tools=[*_READ_TOOLS, "bash", "write_file", "str_replace"],
    disallowed_tools=_NO_NESTING,
    model="inherit",
    max_turns=100,
)
