#!/usr/bin/env python3
"""Reduce a long test, build or lint log to the lines that decide pass or fail.

Read the log from a file (or stdin) inside the sandbox and print only the
summary counts, the failing test names, the first error lines of each failure
and the log's last lines, so a multi-thousand-line run reaches the model as a
few dozen lines. It starts no processes and touches no network.

Append the command's exit status to the log (``echo "__EXIT=$?" >> log``):
when present it decides the verdict, because no set of patterns knows every
tool's way of failing. Without it the verdict comes from the log's text.

Exit status: 0 when the run passed; 1 when it failed, or when the log carries
neither an exit status nor a recognisable result (which is not a pass); 2 on a
usage error.
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

# Lines that summarise a run, per runner.
SUMMARY = re.compile(
    r"(^=+ .*\b(passed|failed|error|errors|skipped)\b.* in [\d.]+s.*=+$)"  # pytest
    r"|(^\s*Tests?:\s+.*\b(passed|failed|total)\b)"  # jest / vitest
    r"|(^\s*Test (Files|Suites):\s+)"  # vitest / jest
    r"|(^test result: (ok|FAILED)\.)"  # cargo
    r"|(^(ok|FAIL)\s+\S+\s+[\d.]+s$)"  # go test
    r"|(^\s*[✖✕x] \d+ problems?)"  # eslint
    r"|(^Found \d+ errors? in \d+ files?)"  # tsc
    r"|(^Found \d+ errors?\.)"  # tsc / ruff
    r"|(^All checks passed!$)"  # ruff
    r"|(^Success: no issues found)",  # mypy
    re.IGNORECASE,
)
FAILURE_NAME = re.compile(r"^(FAILED |ERROR |--- FAIL: |FAIL\s|\s*[✕×] |\s*● )")
ERROR_LINE = re.compile(r"(\berror\b|\bError:|Exception|Traceback|panicked at|AssertionError|^E\s{2,}|\berror\[E\d+\]|error TS\d+)", re.IGNORECASE)
FAILED_RESULT = re.compile(
    r"\b([1-9]\d*) (failed|errors?)\b|test result: FAILED|^FAIL\b|--- FAIL|[✖✕x] [1-9]\d* problems?|Found [1-9]\d* errors?|panicked at|Traceback \(most recent call last\)"
    r"|^make(\[\d+\])?: \*\*\* .*Error \d+"  # make
    r"|\bELIFECYCLE\b|^npm ERR!|^ERR_PNPM_"  # npm / pnpm / yarn scripts
    r"|\berror TS\d+"  # tsc without its summary line
    r"|^error(\[E\d+\])?:"  # rustc / cargo, clippy
    r"|coverage threshold .* not met"  # jest
    r"|^not ok \d+|^# fail\s+[1-9]"  # TAP
    r"|\bwould (be )?reformat"  # ruff format --check, black --check
    r"|^Command exited with non-zero status|^Error: Process completed with exit code [1-9]",
    re.IGNORECASE | re.MULTILINE,
)
EXIT_MARKER = re.compile(r"^(?:__EXIT=|exit[: ]\s*)(\d+)\s*$", re.MULTILINE)
PASSED_RESULT = re.compile(r"\b\d+ passed\b|test result: ok\.|^ok\s|All checks passed!|Success: no issues found|Tests?:\s+\d+ passed", re.IGNORECASE | re.MULTILINE)
ANSI = re.compile(r"\x1b\[[0-9;]*[A-Za-z]")


def digest(text: str, max_lines: int = 60, tail: int = 15) -> tuple[str, bool]:
    """Return (digest, failed). ``failed`` is True unless the log shows a pass and no failure."""
    # Colour codes sit inside the counts (`\x1b[1m1 failed`), so the verdict reads the plain text too.
    text = ANSI.sub("", text)
    lines = [line.rstrip() for line in text.splitlines()]
    summary = [line for line in lines if SUMMARY.search(line)]
    failures: list[str] = []
    errors: list[str] = []
    seen: set[str] = set()
    for line in lines:
        key = re.sub(r"\d+", "N", line.strip())
        if not line.strip() or key in seen:
            continue
        if FAILURE_NAME.match(line):
            failures.append(line)
            seen.add(key)
        elif ERROR_LINE.search(line):
            errors.append(line)
            seen.add(key)
    exits = [int(code) for code in EXIT_MARKER.findall(text)]
    if exits:
        # The command's own status outranks every pattern; a failure line still counts.
        failed = any(exits) or bool(FAILED_RESULT.search(text))
    else:
        failed = bool(FAILED_RESULT.search(text)) or not PASSED_RESULT.search(text)
    out: list[str] = [f"# digest of {len(lines)} lines: {'FAILED' if failed else 'passed'}"]
    budget = max_lines - 1
    for title, block, cap in (("summary", summary, 8), ("failing", failures, 20), ("errors (first of each kind)", errors, 20)):
        if block and budget > 2:
            # Room for the heading and, when cut, the "… N more" line.
            take = block[: min(cap, budget - 2)]
            out.append(f"## {title}")
            out.extend(line[:300] for line in take)
            budget -= len(take) + 1
            if len(block) > len(take):
                out.append(f"… {len(block) - len(take)} more")
                budget -= 1
    shown = set(out)
    rest = [line[:300] for line in lines[-tail:] if line.strip() and line[:300] not in shown]
    if rest and budget > 1:
        rest = rest[-(budget - 1) :]
        out.append(f"## last {len(rest)} other lines")
        out.extend(rest)
    return "\n".join(out) + "\n", failed


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("log", nargs="?", default="-", help="log file, or - for stdin (default)")
    parser.add_argument("--max-lines", type=int, default=60, help="digest length cap (default 60)")
    args = parser.parse_args(argv)
    if args.max_lines < 10:
        print("error: --max-lines must be at least 10", file=sys.stderr)
        return 2
    if args.log == "-":
        text = sys.stdin.read()
    else:
        path = Path(args.log)
        if not path.is_file():
            print(f"error: {path} is not a file", file=sys.stderr)
            return 2
        text = path.read_text(encoding="utf-8", errors="replace")
    result, failed = digest(text, args.max_lines)
    sys.stdout.write(result)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
