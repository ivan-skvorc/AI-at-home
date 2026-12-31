"""Run the repository's own fast checker on a file the agent just edited.

``syntax_check.py`` parses the written text inside the Gateway. This module
asks the project instead: its linter or type checker, with its own settings,
in the sandbox the edit used. ``EditCheckMiddleware`` appends the first
problems to the edit's result (``harness_guard.check_after_edit``).

What a change here must keep:

- **Advisory.** Every failure means "not checked". A checker that crashed or is
  misconfigured is not a problem in the file, so only the exit codes a checker
  uses for "I found problems" are reported.
- **Read-only.** No ``--fix`` (also not one the project's settings ask for), no
  cache directory and no build info file: a changed file would invalidate the
  read-before-write mark, and a new one would appear in the user's repository.
- **Nothing is installed.** Only checkers that are already there run; ``npx``
  and ``uv run`` can download.
- **A time box for each checker.** ``timeout`` ends a slow checker inside the
  sandbox, the sandbox's own command timeout backs it up, and the host stops
  waiting after both. The caller passes back the checkers that ran out of time,
  so each of them costs a project the box once per run. ESLint and tsc do not
  share a box, or tsc would be given up for the time ESLint took. They run one
  after the other, because each can need 1 GB and a sandbox has 2 GB by default.
"""

from __future__ import annotations

import logging
import posixpath
import queue
import re
import shlex
import threading
import time
import uuid
from collections.abc import Iterable
from contextvars import copy_context
from dataclasses import dataclass, field

from deerflow.config.paths import VIRTUAL_PATH_PREFIX
from deerflow.sandbox.command_scope import command_owner
from deerflow.sandbox.sandbox import Sandbox

logger = logging.getLogger(__name__)

USER_DATA_ROOTS = tuple(f"{VIRTUAL_PATH_PREFIX}/{name}" for name in ("workspace", "uploads", "outputs"))

#: What the sandbox's own command timeout, and then the host, add to the time boxes.
SANDBOX_GRACE_SECONDS = 5.0
HOST_GRACE_SECONDS = 10.0

_MAX_LINES = 5
_MAX_CHARS = 600
_MAX_LINE_CHARS = 200
# Enough to count what is left out; the script stops a flood in the sandbox.
_MAX_OUTPUT_LINES = 200

_CHECKERS_BY_SUFFIX = {
    **dict.fromkeys((".py", ".pyi"), "ruff"),
    **dict.fromkeys((".js", ".jsx", ".mjs", ".cjs"), "eslint"),
    **dict.fromkeys((".ts", ".tsx", ".mts", ".cts"), "eslint tsc"),
    ".go": "gofmt",
}
_TYPESCRIPT_SUFFIXES = frozenset({".ts", ".tsx", ".mts", ".cts"})
# The exit codes that mean "I looked at the code and have something to say".
# ``gofmt -l`` exits 0 after it listed a file.
_REPORTING_CODES = {"ruff": {1}, "eslint": {1}, "tsc": {1, 2}, "gofmt": {0, 2}}
# A checker that used up its time or its memory and would do so at every edit.
# ``timeout`` reports 124, or 137 when it had to send KILL, which is also the code
# after the kernel's out-of-memory kill. Node aborts with 134 when its heap is full.
_GAVE_OUT_CODES = {124, 134, 137}

# A non-empty per-call env is also what makes the AIO sandbox run a command in a
# fresh session, away from the agent's persistent shell. An image too old for
# that endpoint answers with an error text, which reads as "not checked".
_CHECK_ENV = {"NO_COLOR": "1"}

_MARK = "@deerflow-edit-check"
_FRAME_RE = re.compile(rf"^{_MARK} (\w+) (\d+) (/.*)$")
_ESLINT_LINE_RE = re.compile(r"^\s+(\d+):(\d+)\s+error\s+(.*)$")
# typescript-eslint reports a file outside its tsconfig as a parsing error of the file.
_ESLINT_SETUP_RE = re.compile(r"parserOptions|project service|tsconfig", re.IGNORECASE)
# tsc blames the importing line for a referenced project that nobody has built
# yet (TS6305) or that does not list the imported file (TS6307).
_TSC_SETUP_RE = re.compile(r"TS630[57]:")
_ANSI_RE = re.compile(r"\x1b\[[0-9;?]*[ -/]*[@-~]")

# Arguments: file, root folder, seconds, checkers, "<checker> <project>" lines to skip.
# The project of a checker is the nearest folder, from the file's own up to the
# root folder, that holds its settings. The detection follows
# skills/public/verification-before-completion/scripts/detect_checks.py.
_SCRIPT = r"""
exec 2>/dev/null
file=$1 top=$2 limit=$3 checkers=$4 slow=$5
[ -f "$file" ] && command -v timeout >/dev/null || exit 0
export NO_COLOR=1
unset FORCE_COLOR CLICOLOR_FORCE
newline='
'

nearest() {
  at=${file%/*}
  until "$@" "$at"; do
    [ "$at" != "$top" ] && [ -n "$at" ] || return 1
    at=${at%/*}
  done
  printf '%s\n' "$at"
}
holds() { [ -x "$2/$1" ]; }
has_ruff_settings() {
  [ -f "$1/ruff.toml" ] || [ -f "$1/.ruff.toml" ] || grep -q '^[[:space:]]*\[tool\.ruff[].]' "$1/pyproject.toml"
}
has_eslint_settings() {
  for settings in "$1"/eslint.config.* "$1"/.eslintrc*; do
    [ -f "$settings" ] && return 0
  done
  grep -q '"eslintConfig"' "$1/package.json"
}
has_tsconfig() { [ -f "$1/tsconfig.json" ]; }
# The Vite and Nx templates keep a tsconfig.json with an empty file list that only
# refers to other configurations. tsc checks nothing with it and reports success.
tsc_settings() {
  if grep -q '"files"[[:space:]]*:[[:space:]]*\[[[:space:]]*\]' "$1/tsconfig.json"; then
    for settings in tsconfig.app.json tsconfig.lib.json; do
      [ -f "$1/$settings" ] && printf '%s\n' "$settings" && return
    done
  fi
  printf '%s\n' tsconfig.json
}
has_go_module() { [ -f "$1/go.mod" ]; }

check() {
  name=$1 project=$2
  shift 2
  case "$newline$slow$newline" in *"$newline$name $project$newline"*) return ;; esac
  # TERM first: the Rust timeout of Ubuntu 26.04 sends TERM to the whole process
  # group but KILL to the checker alone, and a child that lives on keeps $() waiting.
  output=$(CDPATH= cd -- "$project" && timeout -k 1 "$limit" "$@" 2>&1 </dev/null)
  code=$?
  if [ "$name" = tsc ]; then
    output=$(printf '%s\n' "$output" | grep -F -- "${file#"$project"/}(")
  fi
  printf '\n%s %s %s %s\n' '@MARK@' "$name" "$code" "$project"
  printf '%s\n' "$output" | head -n @LINES@ | head -c 20000
}

for checker in $checkers; do
  case $checker in
    ruff)
      project=$(nearest has_ruff_settings) || continue
      if home=$(nearest holds .venv/bin/ruff); then
        tool=$home/.venv/bin/ruff
      else
        tool=$(command -v ruff) || continue
      fi
      check ruff "$project" "$tool" check --no-fix --no-fix-only --no-cache --force-exclude \
        --quiet --output-format concise -- "${file#"$project"/}"
      ;;
    eslint)
      project=$(nearest has_eslint_settings) || continue
      home=$(nearest holds node_modules/.bin/eslint) || continue
      check eslint "$project" "$home/node_modules/.bin/eslint" --no-color --quiet --format stylish \
        -- "${file#"$project"/}"
      ;;
    tsc)
      project=$(nearest has_tsconfig) || continue
      home=$(nearest holds node_modules/.bin/tsc) || continue
      # An incremental or composite project writes its build info even with
      # --noEmit, and refuses --incremental false. Sending the file to /dev/null
      # suits every project.
      check tsc "$project" "$home/node_modules/.bin/tsc" -p "$(tsc_settings "$project")" --noEmit --pretty false \
        --incremental --tsBuildInfoFile /dev/null
      ;;
    gofmt)
      project=$(nearest has_go_module) || continue
      tool=$(command -v gofmt) || continue
      check gofmt "$project" "$tool" -l -e -- "${file#"$project"/}"
      ;;
  esac
done
exit 0
""".replace("@MARK@", _MARK).replace("@LINES@", str(_MAX_OUTPUT_LINES))


def check_root(path: object, roots: Iterable[str]) -> str | None:
    """The root folder ``path`` lies in when a checker knows its suffix, else ``None``.

    The search for a project never leaves this folder. The longest match wins,
    so a mount inside another mount is its own root.
    """
    if not isinstance(path, str) or not path.startswith("/") or ".." in path.split("/") or not path.isprintable():
        return None
    path = posixpath.normpath(path)
    if posixpath.splitext(path)[1].lower() not in _CHECKERS_BY_SUFFIX:
        return None
    return max((root for root in roots if path.startswith(f"{root}/")), key=len, default=None)


@dataclass(frozen=True)
class EditCheckResult:
    #: The block to append to the edit's result, or ``None`` when there is nothing to say.
    report: str | None = None
    #: "<checker> <project>" for each checker that used up its time box or its memory.
    slow: frozenset[str] = frozenset()
    #: The time box did not hold in this sandbox, so another check could hang as well.
    overran: bool = False


class EditCheck:
    """One check of one edited file. ``run`` blocks: call it off the event loop.

    The command gets an execution scope of its own. It therefore does not wait
    behind a command the agent is running, and ``cancel`` stops this command
    without cancelling the agent's.
    """

    def __init__(self, path: str, root: str, *, timeout_seconds: float, slow: Iterable[str] = ()) -> None:
        self.path = posixpath.normpath(path)
        self.timeout_seconds = timeout_seconds
        suffix = posixpath.splitext(self.path)[1].lower()
        checkers = _CHECKERS_BY_SUFFIX[suffix]
        self._ignore_parse_errors = suffix in _TYPESCRIPT_SUFFIXES
        self._scope = f"edit-check:{uuid.uuid4().hex}"
        self._sandbox: Sandbox | None = None
        self._cancelled = False
        self._longest_run = timeout_seconds * len(checkers.split())
        arguments = (self.path, root, str(int(timeout_seconds)), checkers, "\n".join(sorted(slow)))
        self.command = " ".join(["sh -c", *map(shlex.quote, (_SCRIPT, "edit-check", *arguments))])

    def cancel(self) -> None:
        self._cancelled = True
        cancel = getattr(self._sandbox, "request_command_cancel", None)
        if callable(cancel):
            cancel(self._scope)

    def run(self, sandbox: Sandbox) -> EditCheckResult:
        self._sandbox = sandbox
        if self._cancelled:
            return EditCheckResult()
        answers: queue.SimpleQueue[str | None] = queue.SimpleQueue()
        # A thread of its own, so that a sandbox client that hangs costs a
        # daemon thread and not the tool call.
        threading.Thread(target=copy_context().run, args=(self._execute, sandbox, answers), name="deerflow-edit-check", daemon=True).start()
        started = time.monotonic()
        try:
            output = answers.get(timeout=self._longest_run + HOST_GRACE_SECONDS)
        except queue.Empty:
            self.cancel()
            logger.info("The check after an edit did not answer in time; it stays off for this run")
            return EditCheckResult(overran=True)
        overran = time.monotonic() - started >= self._longest_run + SANDBOX_GRACE_SECONDS
        reports, slow = self._read(output) if isinstance(output, str) else ([], frozenset())
        return EditCheckResult(report=_render(reports), slow=slow, overran=overran)

    def _execute(self, sandbox: Sandbox, answers: queue.SimpleQueue[str | None]) -> None:
        output = None
        options = {"env": dict(_CHECK_ENV), "timeout": self._longest_run + SANDBOX_GRACE_SECONDS}
        try:
            try:
                with command_owner(sandbox, self._scope):
                    scoped = getattr(sandbox, "execute_command_in_scope", None)
                    # A duck-typed provider may predate the scoped method, as in the bash tool.
                    output = scoped(self.command, scope_id=self._scope, **options) if callable(scoped) else sandbox.execute_command(self.command, **options)
            finally:
                release = getattr(sandbox, "release_command_scope", None)
                if callable(release):
                    release(self._scope)
        except Exception:
            logger.debug("The check after an edit could not run", exc_info=True)
        finally:
            answers.put(output)

    def _read(self, output: str) -> tuple[list[_Report], frozenset[str]]:
        reports: list[_Report] = []
        slow: set[str] = set()
        lines: list[str] = []
        frames: list[tuple[str, int, str, list[str]]] = []
        for line in output.replace("\r\n", "\n").split("\n"):
            if frame := _FRAME_RE.match(line):
                lines = []
                frames.append((frame[1], int(frame[2]), frame[3], lines))
            else:
                lines.append(line)
        for checker, code, project, lines in frames:
            if code in _GAVE_OUT_CODES:
                slow.add(f"{checker} {project}")
                logger.info("%s ran out of time or memory in %s; it is skipped there for the rest of the run", checker, project)
            elif code in _REPORTING_CODES.get(checker, ()):
                if problems := self._problems(checker, project, lines):
                    reports.append(_Report(checker, problems, capped=len(lines) >= _MAX_OUTPUT_LINES))
            elif code:
                logger.debug("%s could not check %s (exit code %d): %s", checker, self.path, code, " ".join(lines)[:300])
        return reports, frozenset(slow)

    def _problems(self, checker: str, project: str, lines: list[str]) -> list[str]:
        """The checker's lines about this file, as ``name:line:column message``."""
        name = posixpath.basename(self.path)
        relative = posixpath.relpath(self.path, project)
        if checker == "eslint":
            # stylish prints the file once and indents its problems.
            found = [match for line in lines if (match := _ESLINT_LINE_RE.match(line)) and not self._is_eslint_setup_problem(match[3])]
        elif checker == "tsc":
            found = [match for line in lines if (match := re.match(rf"{re.escape(relative)}\((\d+),(\d+)\): error (.*)", line)) and not _TSC_SETUP_RE.match(match[3])]
        else:
            found = [match for line in lines if (match := re.match(rf"{re.escape(relative)}:(\d+):(\d+): (.*)", line))]
        problems = [_one_line(f"{name}:{match[1]}:{match[2]} {match[3]}") for match in found]
        if checker == "gofmt" and relative in lines:
            problems.append(f"{name} is not formatted the way gofmt writes it")
        return problems

    def _is_eslint_setup_problem(self, message: str) -> bool:
        # Named directly, a TypeScript file also reaches a JavaScript-only
        # configuration, whose parser rejects correct type annotations.
        return message.startswith("Parsing error") and (self._ignore_parse_errors or _ESLINT_SETUP_RE.search(message) is not None)


@dataclass(frozen=True)
class _Report:
    checker: str
    problems: list[str] = field(default_factory=list)
    capped: bool = False


def _one_line(text: str) -> str:
    """Checker output quotes the file, so no control character of it reaches the model."""
    text = " ".join("".join(char if char.isprintable() else " " for char in _ANSI_RE.sub("", text)).split())
    return text if len(text) <= _MAX_LINE_CHARS else text[: _MAX_LINE_CHARS - 3] + "..."


def _render(reports: list[_Report]) -> str | None:
    if not reports:
        return None
    per_checker = -(-_MAX_LINES // len(reports))
    chars_left = _MAX_CHARS
    blocks: list[str] = []
    for report in reports:
        shown: list[str] = []
        for problem in report.problems[:per_checker]:
            if shown and len(problem) > chars_left:
                break
            shown.append(problem)
            chars_left -= len(problem)
        block = f"[check after edit] {report.checker}: " + "\n".join(shown)
        if hidden := len(report.problems) - len(shown):
            block += f"\n({hidden}{'+' if report.capped else ''} more)"
        blocks.append(block)
    return "\n".join(blocks)
