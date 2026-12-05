"""The coding skills that move work off the model (FORK.md §60).

`repo-map`, `verification-before-completion`, `writing-plans` and
`receiving-code-review` ship enabled. The first two carry scripts the model
calls instead of reasoning through the work: a ranked outline of a repository,
a repository's own check commands, and a digest of a long log. A digest that
called a failing run a pass, or a map that blew its budget on a small model,
would be worse than no script, so those are pinned here. The scripts are
imported directly and run offline.
"""

from __future__ import annotations

import ast
import importlib.util
import json
import re
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
PUBLIC = REPO_ROOT / "skills" / "public"
SKILLS = ("repo-map", "verification-before-completion", "writing-plans", "receiving-code-review")
SCRIPTS = {
    "repo_map": PUBLIC / "repo-map" / "scripts" / "repo_map.py",
    "detect_checks": PUBLIC / "verification-before-completion" / "scripts" / "detect_checks.py",
    "digest_output": PUBLIC / "verification-before-completion" / "scripts" / "digest_output.py",
}


def _load(name: str):
    spec = importlib.util.spec_from_file_location(f"offload_{name}", SCRIPTS[name])
    module = importlib.util.module_from_spec(spec)
    # dataclasses resolve annotations through sys.modules.
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def _frontmatter(skill: str) -> dict:
    text = (PUBLIC / skill / "SKILL.md").read_text(encoding="utf-8-sig")
    match = re.match(r"^---\n(.*?)\n---\n", text, re.S)
    assert match, f"{skill}: no frontmatter"
    fields = dict(re.findall(r"^([a-z-]+): (.*)$", match.group(1), re.M))
    fields["related"] = re.findall(r"related-skills: \[(.*)\]", match.group(1))
    return fields


# --- the packages -----------------------------------------------------------


@pytest.mark.parametrize("skill", SKILLS)
def test_each_skill_loads_by_its_folder_name_with_a_short_description(skill):
    fields = _frontmatter(skill)
    assert fields["name"] == skill
    # Every enabled skill's description rides in large-window system prompts.
    assert len(fields["description"]) <= 300


@pytest.mark.parametrize("skill", SKILLS)
def test_related_and_mentioned_skills_ship(skill):
    fields = _frontmatter(skill)
    text = (PUBLIC / skill / "SKILL.md").read_text(encoding="utf-8")
    names = {name.strip() for group in fields["related"] for name in group.split(",")}
    names |= set(re.findall(r"`([a-z0-9]+(?:-[a-z0-9]+)+)` skill", text))
    for name in names:
        assert (PUBLIC / name / "SKILL.md").is_file(), f"{skill} points at {name}, which does not ship"


@pytest.mark.parametrize("skill", SKILLS)
def test_script_paths_the_skill_quotes_exist(skill):
    text = (PUBLIC / skill / "SKILL.md").read_text(encoding="utf-8")
    for relative in re.findall(r"/mnt/skills/public/([a-z0-9-]+/scripts/[a-z_]+\.py)", text):
        assert (PUBLIC / relative).is_file(), relative


@pytest.mark.parametrize("name", sorted(SCRIPTS))
def test_scripts_start_no_processes_and_open_no_sockets(name):
    # The skill scanner rates any Python subprocess call an error (FORK.md §55).
    tree = ast.parse(SCRIPTS[name].read_text(encoding="utf-8"))
    imported = {alias.name.split(".")[0] for node in ast.walk(tree) if isinstance(node, ast.Import) for alias in node.names}
    imported |= {node.module.split(".")[0] for node in ast.walk(tree) if isinstance(node, ast.ImportFrom) and node.module}
    assert not imported & {"subprocess", "socket", "urllib", "http", "requests", "shutil"}
    assert "os.system" not in SCRIPTS[name].read_text(encoding="utf-8")


# --- repo_map ----------------------------------------------------------------


@pytest.fixture
def small_repo(tmp_path):
    (tmp_path / "core").mkdir()
    (tmp_path / "core" / "engine.py").write_text("class Engine:\n    def start(self, fuel, *, fast=False):\n        pass\n\ndef build_engine():\n    return Engine()\n")
    (tmp_path / "app.py").write_text("from core.engine import Engine, build_engine\n\ndef main():\n    build_engine().start(1)\n")
    (tmp_path / "cli.py").write_text("from core.engine import Engine\n\ndef run_cli():\n    Engine()\n")
    (tmp_path / "web").mkdir()
    (tmp_path / "web" / "page.tsx").write_text("export function RenderPage() {}\nexport interface PageProps {}\nexport const useEngine = () => 1;\n")
    (tmp_path / "node_modules" / "dep").mkdir(parents=True)
    (tmp_path / "node_modules" / "dep" / "index.js").write_text("export function Hidden() {}\n")
    (tmp_path / "broken.py").write_text("def oops(:\n")
    return tmp_path


def test_the_map_ranks_the_most_used_file_first_and_skips_dependencies(small_repo, capsys):
    repo_map = _load("repo_map")
    assert repo_map.main([str(small_repo)]) == 0
    out = capsys.readouterr().out
    files = [line[:-1] for line in out.splitlines() if line and not line.startswith(("#", " "))]
    assert files[0] == "core/engine.py"
    assert "2: def Engine.start(fuel, *, fast)" in out
    assert "web/page.tsx:" in out and "RenderPage" in out and "PageProps" in out
    assert "node_modules" not in out and "Hidden" not in out


def test_focus_puts_the_named_area_first(small_repo, capsys):
    repo_map = _load("repo_map")
    repo_map.main([str(small_repo), "--focus", "page"])
    out = capsys.readouterr().out
    first = next(line for line in out.splitlines() if line and not line.startswith(("#", " ")))
    assert first == "web/page.tsx:"


def test_the_budget_caps_the_output_and_says_what_it_left_out(tmp_path, capsys):
    repo_map = _load("repo_map")
    for index in range(60):
        (tmp_path / f"module_{index}.py").write_text("".join(f"def function_{index}_{n}(argument):\n    pass\n" for n in range(10)))
    assert repo_map.main([str(tmp_path), "--budget", "200"]) == 0
    out = capsys.readouterr().out
    assert len(out) <= 200 * repo_map.CHARS_PER_TOKEN + 120
    assert re.search(r"# \d+ more files with definitions omitted", out)


@pytest.mark.parametrize(("args", "message"), [(["/no/such/dir"], "not a directory"), (["--budget", "10"], "at least 50")])
def test_usage_errors_exit_2_with_the_reason(tmp_path, capsys, args, message):
    repo_map = _load("repo_map")
    argv = args if args[0].startswith("/") else [str(tmp_path), *args]
    assert repo_map.main(argv) == 2
    assert message in capsys.readouterr().err


def test_a_generated_file_too_deep_to_parse_is_skipped_not_fatal(tmp_path, capsys):
    (tmp_path / "gen.py").write_text("X = " + "+".join(['"a"'] * 20000) + "\n")
    (tmp_path / "other.py").write_text("def kept():\n    pass\n")
    assert _load("repo_map").main([str(tmp_path)]) == 0
    assert "def kept()" in capsys.readouterr().out


def test_a_folder_without_source_exits_2(tmp_path, capsys):
    (tmp_path / "notes.txt").write_text("hello")
    assert _load("repo_map").main([str(tmp_path)]) == 2
    assert "no source files" in capsys.readouterr().err


# --- detect_checks -----------------------------------------------------------


def test_node_scripts_use_the_lockfiles_runner(tmp_path):
    detect = _load("detect_checks")
    (tmp_path / "package.json").write_text(json.dumps({"scripts": {"test": "vitest", "lint": "eslint .", "typecheck": "tsc --noEmit", "build": "vite build"}}))
    (tmp_path / "pnpm-lock.yaml").write_text("")
    assert detect.detect(tmp_path) == {"lint": ["pnpm lint"], "typecheck": ["pnpm typecheck"], "test": ["pnpm test"], "build": ["pnpm build"]}


def test_the_projects_own_targets_come_before_tool_defaults(tmp_path):
    detect = _load("detect_checks")
    (tmp_path / "Makefile").write_text("VAR := 1\ntest:\n\tpytest\nlint: deps\n\truff check .\n")
    (tmp_path / "pyproject.toml").write_text("[tool.ruff]\nline-length = 100\n[tool.pytest.ini_options]\naddopts = '-q'\n")
    (tmp_path / "uv.lock").write_text("")
    checks = detect.detect(tmp_path)
    assert checks["test"] == ["make test", "uv run pytest -q"]
    assert checks["lint"] == ["make lint", "uv run ruff check ."]
    assert "VAR" not in json.dumps(checks)


def test_rust_and_go_get_their_toolchains_checks(tmp_path):
    detect = _load("detect_checks")
    (tmp_path / "Cargo.toml").write_text("[package]\nname='x'\n")
    (tmp_path / "go.mod").write_text("module x\n")
    checks = detect.detect(tmp_path)
    assert "cargo test" in checks["test"] and "go test ./..." in checks["test"]
    # `gofmt -l` alone exits 0 with unformatted files; the check must be able to fail.
    assert 'test -z "$(gofmt -l .)"' in checks["format"]
    assert "gofmt -l ." not in checks["format"]


def test_multi_target_rules_and_a_capitalised_justfile_are_read(tmp_path):
    detect = _load("detect_checks")
    (tmp_path / "Makefile").write_text(".PHONY: lint test\nlint test: deps\n\techo\nOUT ::= x\n")
    (tmp_path / "Justfile").write_text("build target='x':\n  cargo build\n")
    checks = detect.detect(tmp_path)
    assert checks["lint"] == ["make lint"] and checks["test"] == ["make test"]
    assert checks["build"] == ["just build"]


def test_no_checks_exits_1_and_points_at_the_readme(tmp_path, capsys):
    assert _load("detect_checks").main([str(tmp_path)]) == 1
    assert "README" in capsys.readouterr().err


# --- digest_output -------------------------------------------------------------

PYTEST_FAIL = "\n".join(["collected 40 items", *(f"tests/test_x.py::test_{n} PASSED" for n in range(300)), "FAILED tests/test_x.py::test_bad - AssertionError: 1 != 2", "E       assert 1 == 2", "=== 1 failed, 39 passed in 2.10s ==="])


@pytest.mark.parametrize(
    ("log", "failed"),
    [
        (PYTEST_FAIL, True),
        ("collected 3 items\n...\n=== 3 passed in 0.10s ===", False),
        ("Test Files  1 failed | 4 passed (5)\nTests  2 failed | 30 passed (32)", True),
        ("Tests:       12 passed, 12 total", False),
        ("running 4 tests\ntest result: FAILED. 3 passed; 1 failed", True),
        ("test result: ok. 4 passed; 0 failed", False),
        ("--- FAIL: TestThing (0.00s)\nFAIL\texample.com/x\t0.01s", True),
        ("ok  \texample.com/x\t0.01s", False),
        ("src/a.ts(3,1): error TS2304: Cannot find name 'x'.\nFound 1 error in 1 file.", True),
        ("thread 'main' panicked at src/main.rs:2:5", True),
        ("Building...\nDone.", True),  # no recognisable result is not a pass
        # Failure shapes the first review found read as a pass after an earlier pass line.
        ("\x1b[31m\x1b[1m1 failed\x1b[0m, 3 passed in 1.0s", True),
        ("Tests: 5 passed, 5 total\nJest: coverage threshold for branches (80%) not met: 61%\n ELIFECYCLE  Test failed.", True),
        ("Success: no issues found in 40 source files\nsrc/app.ts(3,7): error TS2322: x\nmake: *** [Makefile:4: check] Error 2", True),
        ("test result: ok. 3 passed; 0 failed\nerror: could not compile `foo` (lib) due to 1 previous error", True),
        ("ok 1 - a\nnot ok 2 - b\n# fail 1", True),
        ("=== 10 passed in 1.2s ===\n1 file would be reformatted", True),
        ("npm ERR! code ELIFECYCLE", True),
        # The appended exit status decides, whatever the text looks like.
        ("custom tool output\n__EXIT=0", False),
        ("=== 3 passed in 0.10s ===\n__EXIT=1", True),
        ("=== 3 passed in 0.10s ===\n__EXIT=0", False),
        ("1 failed\n__EXIT=0", True),  # a failure line still counts
    ],
)
def test_the_digest_never_calls_a_failing_or_unknown_run_a_pass(log, failed):
    _text, result = _load("digest_output").digest(log)
    assert result is failed


def test_a_long_failing_log_shrinks_to_its_failure(tmp_path, capsys):
    digest_output = _load("digest_output")
    log = tmp_path / "run.log"
    log.write_text(PYTEST_FAIL)
    assert digest_output.main([str(log)]) == 1
    out = capsys.readouterr().out
    assert len(out.splitlines()) <= 60
    assert "FAILED tests/test_x.py::test_bad" in out
    assert "1 failed, 39 passed" in out
    assert "test_150 PASSED" not in out


def test_the_digest_stays_within_max_lines_when_sections_are_cut(tmp_path, capsys):
    digest_output = _load("digest_output")
    log = "\n".join([*(f"FAILED tests/test_{n}.py::test_x - AssertionError" for n in range(40)), *(f"E   ValueError: case {chr(65 + n % 26)}{n}" for n in range(40)), "=== 40 failed in 2s ==="])
    text, failed = digest_output.digest(log, max_lines=20)
    assert failed and len(text.splitlines()) <= 20


def test_the_skill_appends_the_exit_status_the_digest_reads():
    text = (PUBLIC / "verification-before-completion" / "SKILL.md").read_text(encoding="utf-8")
    assert 'echo "__EXIT=$?" >> /tmp/check.log' in text
    assert _load("digest_output").EXIT_MARKER.search("__EXIT=3")


def test_digest_usage_errors_exit_2(tmp_path, capsys):
    digest_output = _load("digest_output")
    assert digest_output.main([str(tmp_path / "missing.log")]) == 2
    assert digest_output.main(["--max-lines", "3", str(tmp_path)]) == 2
