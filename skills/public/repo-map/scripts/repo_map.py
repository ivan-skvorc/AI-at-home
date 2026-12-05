#!/usr/bin/env python3
"""Print a ranked, token-budgeted outline of a repository's definitions.

The model calls this once instead of spending turns on ls/grep/read_file to
learn a codebase's shape. Files are ranked by a personalised PageRank over
"file A mentions a name file B defines" (the idea behind aider's repo map,
re-implemented with the standard library: Python via ``ast``, other languages
via per-language regexes). Output stops at ``--budget`` tokens (4 chars each).

Exit status: 0 with the map on stdout; 2 on a usage error (stderr says why).
It starts no processes and touches no network.
"""

from __future__ import annotations

import argparse
import ast
import os
import re
import sys
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import Path

SKIP_DIRS = {
    ".git",
    ".hg",
    ".svn",
    "node_modules",
    "__pycache__",
    ".venv",
    "venv",
    "env",
    ".tox",
    ".nox",
    "dist",
    "build",
    "out",
    "target",
    "vendor",
    ".next",
    ".nuxt",
    ".cache",
    "coverage",
    ".mypy_cache",
    ".pytest_cache",
    ".ruff_cache",
    "site-packages",
    ".idea",
    ".vscode",
}
MAX_FILE_BYTES = 512 * 1024
CHARS_PER_TOKEN = 4

# Per-extension definition patterns; group "name" is the defined identifier.
_JS = [
    r"^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*(?P<name>[A-Za-z_$][\w$]*)",
    r"^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+(?P<name>[A-Za-z_$][\w$]*)",
    r"^\s*(?:export\s+)?(?:interface|type|enum)\s+(?P<name>[A-Za-z_$][\w$]*)",
    r"^\s*export\s+(?:const|let|var)\s+(?P<name>[A-Za-z_$][\w$]*)",
]
PATTERNS: dict[str, list[str]] = {
    ".js": _JS,
    ".jsx": _JS,
    ".mjs": _JS,
    ".cjs": _JS,
    ".ts": _JS,
    ".tsx": _JS,
    ".mts": _JS,
    ".go": [r"^func\s+(?:\([^)]*\)\s*)?(?P<name>[A-Za-z_]\w*)", r"^type\s+(?P<name>[A-Za-z_]\w*)\s"],
    ".rs": [r"^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:fn|struct|enum|trait|type|mod)\s+(?P<name>[A-Za-z_]\w*)"],
    ".java": [r"^\s*(?:public|protected|private|abstract|final|static|\s)*(?:class|interface|enum|record)\s+(?P<name>[A-Za-z_]\w*)"],
    ".kt": [r"^\s*(?:[a-z]+\s+)*(?:class|interface|object|fun)\s+(?P<name>[A-Za-z_]\w*)"],
    ".cs": [r"^\s*(?:public|internal|protected|private|abstract|sealed|static|partial|\s)*(?:class|interface|enum|struct|record)\s+(?P<name>[A-Za-z_]\w*)"],
    ".rb": [r"^\s*(?:def\s+(?:self\.)?|class\s+|module\s+)(?P<name>[A-Za-z_]\w*[?!]?)"],
    ".php": [r"^\s*(?:abstract\s+|final\s+)?(?:class|interface|trait|function)\s+(?P<name>[A-Za-z_]\w*)"],
    ".swift": [r"^\s*(?:public\s+|private\s+|internal\s+|open\s+)?(?:class|struct|enum|protocol|func)\s+(?P<name>[A-Za-z_]\w*)"],
    ".c": [r"^[A-Za-z_][\w\s\*]*?\b(?P<name>[A-Za-z_]\w*)\s*\([^;]*$"],
    ".h": [r"^\s*(?:typedef\s+)?(?:struct|enum|union)\s+(?P<name>[A-Za-z_]\w*)", r"^[A-Za-z_][\w\s\*]*?\b(?P<name>[A-Za-z_]\w*)\s*\([^)]*\)\s*;"],
    ".sh": [r"^\s*(?:function\s+)?(?P<name>[A-Za-z_][\w-]*)\s*\(\)\s*\{"],
}
PATTERNS[".cpp"] = PATTERNS[".cc"] = PATTERNS[".hpp"] = PATTERNS[".c"] + [r"^\s*(?:class|struct|namespace)\s+(?P<name>[A-Za-z_]\w*)"]
COMPILED = {ext: [re.compile(p) for p in pats] for ext, pats in PATTERNS.items()}
SOURCE_EXTS = {".py", *PATTERNS}
_IDENT = re.compile(r"[A-Za-z_][A-Za-z0-9_]{3,}")
# Names too generic to say one file depends on another.
_GENERIC = {
    "main",
    "init",
    "self",
    "this",
    "test",
    "setup",
    "name",
    "value",
    "data",
    "type",
    "None",
    "True",
    "False",
    "default",
    "index",
    "render",
    "props",
    "state",
    "config",
    "options",
    "result",
    "error",
    "string",
    "number",
    "object",
    "args",
    "kwargs",
}


@dataclass
class FileInfo:
    path: str
    defs: list[tuple[int, str, str]] = field(default_factory=list)  # (line, name, display)
    idents: set[str] = field(default_factory=set)


def _python_defs(text: str) -> list[tuple[int, str, str]]:
    try:
        tree = ast.parse(text)
    except (SyntaxError, ValueError, RecursionError, MemoryError):
        # Generated files can nest past the parser's recursion limit.
        return []
    out: list[tuple[int, str, str]] = []

    def visit(nodes, prefix: str) -> None:
        for node in nodes:
            if isinstance(node, ast.ClassDef):
                out.append((node.lineno, node.name, f"class {prefix}{node.name}"))
                visit(node.body, f"{prefix}{node.name}.")
            elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                args = [a.arg for a in node.args.posonlyargs + node.args.args if a.arg not in ("self", "cls")]
                if node.args.kwonlyargs:
                    args += ["*", *(a.arg for a in node.args.kwonlyargs)]
                out.append((node.lineno, node.name, f"def {prefix}{node.name}({', '.join(args)})"))

    visit(tree.body, "")
    return out


def _regex_defs(text: str, ext: str) -> list[tuple[int, str, str]]:
    out: list[tuple[int, str, str]] = []
    for lineno, line in enumerate(text.splitlines(), 1):
        if len(line) > 300:
            continue
        for pattern in COMPILED[ext]:
            match = pattern.match(line)
            if match and match.group("name") not in {"if", "for", "while", "switch", "return", "else"}:
                out.append((lineno, match.group("name"), line.strip().rstrip("{").strip()[:120]))
                break
    return out


def scan(root: Path, max_files: int) -> list[FileInfo]:
    files: list[FileInfo] = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS and not d.startswith("."))
        for filename in sorted(filenames):
            path = Path(dirpath) / filename
            ext = path.suffix.lower()
            if ext not in SOURCE_EXTS:
                continue
            try:
                if path.stat().st_size > MAX_FILE_BYTES:
                    continue
                text = path.read_text(encoding="utf-8", errors="replace")
            except OSError:
                continue
            defs = _python_defs(text) if ext == ".py" else _regex_defs(text, ext)
            files.append(FileInfo(path.relative_to(root).as_posix(), defs, set(_IDENT.findall(text))))
            if len(files) >= max_files:
                return files
    return files


def focus_hits(files: list[FileInfo], focus: list[str]) -> set[str]:
    """Files whose path contains a focus term or that define a focus symbol."""
    terms = [term.lower() for term in focus if term]
    return {info.path for info in files if any(term in info.path.lower() or any(term == name.lower() for _l, name, _d in info.defs) for term in terms)}


def rank(files: list[FileInfo], focus: list[str], iterations: int = 30, damping: float = 0.85) -> dict[str, float]:
    """Personalised PageRank where an edge A -> B means A mentions a name B defines."""
    definers: dict[str, set[str]] = defaultdict(set)
    for info in files:
        for _line, name, _display in info.defs:
            if len(name) >= 4 and name not in _GENERIC:
                definers[name].add(info.path)
    edges: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    for info in files:
        for ident in info.idents & definers.keys():
            targets = definers[ident] - {info.path}
            for target in targets:
                # A name defined in many files says little about any one of them.
                edges[info.path][target] += 1.0 / len(definers[ident])
    paths = [info.path for info in files]
    hits = focus_hits(files, focus)
    # Restarting the walk at the focus files lifts their neighbours too.
    weights = {info.path: (100.0 if info.path in hits else 1.0) for info in files}
    total = sum(weights.values()) or 1.0
    personal = {path: weight / total for path, weight in weights.items()}
    score = dict(personal)
    for _ in range(iterations):
        nxt = {path: (1 - damping) * personal[path] for path in paths}
        dangling = 0.0
        for path in paths:
            out = edges.get(path)
            if not out:
                dangling += score[path]
                continue
            out_total = sum(out.values())
            for target, weight in out.items():
                nxt[target] += damping * score[path] * weight / out_total
        for path in paths:
            nxt[path] += damping * dangling * personal[path]
        score = nxt
    return score


def render(files: list[FileInfo], score: dict[str, float], budget_tokens: int, max_defs: int, first: set[str] = frozenset()) -> str:
    budget = budget_tokens * CHARS_PER_TOKEN
    # Focus files lead; the rest follow by rank.
    ordered = sorted((info for info in files if info.defs), key=lambda info: (info.path not in first, -score[info.path], info.path))
    header = f"# repo map: {len(files)} source files, {sum(len(f.defs) for f in files)} definitions; most-referenced first\n"
    lines = [header]
    used = len(header)
    shown = 0
    for info in ordered:
        block = [f"{info.path}:\n"]
        for lineno, _name, display in info.defs[:max_defs]:
            block.append(f"  {lineno}: {display}\n")
        if len(info.defs) > max_defs:
            block.append(f"  … {len(info.defs) - max_defs} more\n")
        size = sum(len(line) for line in block)
        if used + size > budget:
            if shown == 0:
                lines.append("".join(block)[: max(budget - used, 0)] + "\n")
                shown = 1
            break
        lines.extend(block)
        used += size
        shown += 1
    omitted = len(ordered) - shown
    if omitted > 0:
        lines.append(f"# {omitted} more files with definitions omitted; raise --budget or pass --focus\n")
    return "".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("root", nargs="?", default=".", help="repository root (default: current directory)")
    parser.add_argument("--budget", type=int, default=2000, help="output size in tokens (default 2000)")
    parser.add_argument("--focus", action="append", default=[], help="path fragment or symbol to rank first; repeatable")
    parser.add_argument("--max-files", type=int, default=5000, help="stop scanning after this many source files")
    parser.add_argument("--max-defs", type=int, default=12, help="definitions shown per file")
    args = parser.parse_args(argv)
    root = Path(args.root)
    if not root.is_dir():
        print(f"error: {root} is not a directory", file=sys.stderr)
        return 2
    if args.budget < 50:
        print("error: --budget must be at least 50 tokens", file=sys.stderr)
        return 2
    files = scan(root, args.max_files)
    if not files:
        print(f"error: no source files found under {root}", file=sys.stderr)
        return 2
    sys.stdout.write(render(files, rank(files, args.focus), args.budget, args.max_defs, focus_hits(files, args.focus)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
