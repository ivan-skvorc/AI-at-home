#!/usr/bin/env python3
"""Print the commands that verify a repository: lint, type-check, test, build.

Reads the project's own manifests (package.json, Makefile, justfile,
pyproject.toml, Cargo.toml, go.mod) so the model does not spend turns
discovering how this repository checks itself. It only reads files: it starts
no processes and touches no network. Commands are printed, never run.

Exit status: 0 with one command per line (or JSON with --json); 1 when no
check was found; 2 on a usage error.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

try:
    import tomllib
except ModuleNotFoundError:  # Python < 3.11
    tomllib = None

KINDS = ("format", "lint", "typecheck", "test", "build")
# Script/target names that mean each kind, most specific first.
NAMES = {
    "format": ("format:check", "fmt-check", "format-check", "check-format"),
    "lint": ("lint", "eslint", "ruff"),
    "typecheck": ("typecheck", "type-check", "tsc", "check-types", "types", "mypy"),
    "test": ("test", "tests", "test:unit", "unit"),
    "build": ("build",),
}
# A combined `check` target usually runs lint and types together.
COMBINED = ("check", "verify", "ci")


def _add(found: dict[str, list[str]], kind: str, command: str) -> None:
    if command not in found.setdefault(kind, []):
        found[kind].append(command)


def _node(root: Path, found: dict[str, list[str]]) -> None:
    manifest = root / "package.json"
    if not manifest.is_file():
        return
    try:
        scripts = json.loads(manifest.read_text(encoding="utf-8")).get("scripts") or {}
    except (OSError, ValueError, AttributeError):
        return
    if (root / "pnpm-lock.yaml").exists():
        runner = "pnpm"
    elif (root / "yarn.lock").exists():
        runner = "yarn"
    elif (root / "bun.lockb").exists() or (root / "bun.lock").exists():
        runner = "bun run"
    else:
        runner = "npm run"
    for kind in KINDS:
        for name in NAMES[kind]:
            if name in scripts:
                _add(found, kind, f"{runner} {name}")
                break
    for name in COMBINED:
        if name in scripts:
            _add(found, "lint", f"{runner} {name}")
            break


# A rule line: one or more names before a single colon (not `:=` or `::=`).
_MAKE_RULE = re.compile(r"^([A-Za-z0-9_.%/ -]+?)\s*:(?![:=])", re.MULTILINE)
_JUST_RECIPE = re.compile(r"^@?([A-Za-z0-9_-]+)(?:\s+[^:\n]*)?:(?!=)", re.MULTILINE)


def _make_targets(text: str) -> set[str]:
    return {name for group in _MAKE_RULE.findall(text) for name in group.split()}


def _just_targets(text: str) -> set[str]:
    return set(_JUST_RECIPE.findall(text))


def _first_file(root: Path, names: tuple[str, ...]) -> Path | None:
    return next((root / name for name in names if (root / name).is_file()), None)


def _make(root: Path, found: dict[str, list[str]]) -> None:
    for names, tool, parse in ((("GNUmakefile", "makefile", "Makefile"), "make", _make_targets), (("justfile", "Justfile", ".justfile"), "just", _just_targets)):
        path = _first_file(root, names)
        if path is None:
            continue
        try:
            targets = parse(path.read_text(encoding="utf-8", errors="replace"))
        except OSError:
            continue
        for kind in KINDS:
            for name in NAMES[kind]:
                if name in targets:
                    _add(found, kind, f"{tool} {name}")
                    break
        for name in COMBINED:
            if name in targets:
                _add(found, "lint", f"{tool} {name}")
                break


def _python(root: Path, found: dict[str, list[str]]) -> None:
    pyproject = root / "pyproject.toml"
    text = ""
    data: dict = {}
    if pyproject.is_file():
        try:
            text = pyproject.read_text(encoding="utf-8")
            data = tomllib.loads(text) if tomllib else {}
        except (OSError, ValueError):
            data = {}
    has_python = bool(text) or (root / "setup.py").is_file() or (root / "requirements.txt").is_file()
    if not has_python:
        return
    prefix = "uv run " if (root / "uv.lock").exists() else ("poetry run " if (root / "poetry.lock").exists() else "")
    tool = data.get("tool", {}) if isinstance(data, dict) else {}
    if "ruff" in tool or "[tool.ruff" in text or (root / "ruff.toml").exists():
        _add(found, "format", f"{prefix}ruff format --check .")
        _add(found, "lint", f"{prefix}ruff check .")
    if "mypy" in tool or "[tool.mypy" in text or (root / "mypy.ini").exists():
        _add(found, "typecheck", f"{prefix}mypy .")
    if "pyright" in tool or (root / "pyrightconfig.json").exists():
        _add(found, "typecheck", f"{prefix}pyright")
    pytest_config = "pytest" in tool or "[tool.pytest" in text or (root / "pytest.ini").exists() or (root / "conftest.py").exists()
    if pytest_config or (root / "tests").is_dir():
        _add(found, "test", f"{prefix}pytest -q")


def _rust_go(root: Path, found: dict[str, list[str]]) -> None:
    if (root / "Cargo.toml").is_file():
        _add(found, "format", "cargo fmt --check")
        _add(found, "lint", "cargo clippy --all-targets -- -D warnings")
        _add(found, "test", "cargo test")
    if (root / "go.mod").is_file():
        # `gofmt -l` lists files and always exits 0; the test makes a listing fail.
        _add(found, "format", 'test -z "$(gofmt -l .)"')
        _add(found, "lint", "go vet ./...")
        _add(found, "test", "go test ./...")
        _add(found, "build", "go build ./...")


def detect(root: Path) -> dict[str, list[str]]:
    """Commands per kind, the project's own scripts before tool defaults."""
    found: dict[str, list[str]] = {}
    for probe in (_make, _node, _python, _rust_go):
        probe(root, found)
    return {kind: found[kind] for kind in KINDS if kind in found}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("root", nargs="?", default=".", help="repository root (default: current directory)")
    parser.add_argument("--json", action="store_true", help="print {kind: [commands]} as JSON")
    args = parser.parse_args(argv)
    root = Path(args.root)
    if not root.is_dir():
        print(f"error: {root} is not a directory", file=sys.stderr)
        return 2
    checks = detect(root)
    if not checks:
        print(f"no lint, type-check, test or build command found under {root}; read its README or CI config", file=sys.stderr)
        return 1
    if args.json:
        print(json.dumps(checks, indent=2))
    else:
        for kind, commands in checks.items():
            for command in commands:
                print(f"{kind}\t{command}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
