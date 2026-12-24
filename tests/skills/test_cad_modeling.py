"""The cad-modeling skill says what cadkit.py does, no more and no less.

The skill is prose a model follows; scripts/cadkit.py is the code it runs in the
CAD sandbox image (docker/sandbox-cad). Each can change without the other, and a
page that quotes a flag cadkit dropped costs every CAD conversation a failed
command. These tests read both and fail when they part. They run offline in the
backend environment: cadkit's heavy imports are lazy, so loading it needs neither
trimesh nor openscad. That the image holds every program and library cadkit uses
is backend/tests/test_sandbox_cad_image.py's to check.
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import re
import shlex
import sys
import types
from pathlib import Path
from unittest import mock

import pytest
import yaml

REPO_ROOT = Path(__file__).resolve().parents[2]
SKILL = REPO_ROOT / "skills" / "public" / "cad-modeling"
CADKIT = SKILL / "scripts" / "cadkit.py"
PAGES = [
    "SKILL.md",
    "references/bosl2.md",
    "references/cadquery.md",
    "references/checks.md",
    "references/elements.md",
    "references/example.md",
    "references/fdm.md",
    "references/openscad.md",
    "references/solidcraft.md",
    "references/strength.md",
]


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8-sig")


def _load():
    spec = importlib.util.spec_from_file_location("cadkit_for_skill_test", CADKIT)
    module = importlib.util.module_from_spec(spec)
    # A scripts/__pycache__ would land in the committed skill tree, which the skill review scans.
    previous = sys.dont_write_bytecode
    sys.dont_write_bytecode = True
    try:
        spec.loader.exec_module(module)
    finally:
        sys.dont_write_bytecode = previous
    return module


cadkit = _load()


class _Captured(Exception):
    """Carries cadkit's parser out of main() before it parses anything."""


def _cli() -> tuple[argparse.ArgumentParser, dict[str, argparse.ArgumentParser]]:
    """cadkit's own argparse tree, the one main() parses with (cadkit._parser), caught at parse_args."""

    def capture(self, *args, **kwargs):
        raise _Captured(self)

    with mock.patch.object(argparse.ArgumentParser, "parse_args", capture):
        try:
            cadkit.main([])
        except _Captured as caught:
            parser = caught.args[0]
    commands = next(action for action in parser._actions if isinstance(action, argparse._SubParsersAction))
    return parser, dict(commands.choices)


PARSER, COMMANDS = _cli()
FLAGS = {name: {flag for action in command._actions for flag in action.option_strings} for name, command in COMMANDS.items()}


@pytest.fixture
def numpy_only(monkeypatch):
    """cadkit's lazy import asks for numpy and trimesh; the helpers used here need numpy alone."""
    pytest.importorskip("numpy")
    monkeypatch.setitem(sys.modules, "trimesh", types.ModuleType("trimesh"))


# ---------------------------------------------------------------- the skill's shape


def test_the_skill_is_named_after_its_directory_and_says_it_needs_the_container():
    text = _read(SKILL / "SKILL.md")
    assert text.startswith("---\n")
    front = yaml.safe_load(text.split("---\n", 2)[1])
    assert front["name"] == SKILL.name == "cad-modeling"
    description = front["description"]
    assert len(description) <= 1024 and "container" in description and "openscad" in description


def test_the_skill_holds_its_pages_and_one_script():
    assert sorted(path.relative_to(SKILL).as_posix() for path in SKILL.rglob("*") if path.is_file()) == [
        "SKILL.md",
        *(page for page in PAGES if page != "SKILL.md"),
        "scripts/cadkit.py",
    ]


def test_nothing_in_the_skill_names_the_retired_cad_module():
    # cad_build and its allow-list were removed with the module (FORK.md §51); scad_draft with the old design page.
    for path in sorted(p for p in SKILL.rglob("*") if p.is_file()):
        text = _read(path).lower()
        for retired in ("cad_build", "allow-list", "allowlist", "operations.md", "scad_draft"):
            assert retired not in text, f"{path.relative_to(SKILL)} names {retired}"


def test_the_skill_links_every_reference_and_stays_small():
    # The body is read whole on every CAD conversation; the references load on demand.
    skill = _read(SKILL / "SKILL.md")
    for reference in sorted((SKILL / "references").iterdir()):
        assert f"references/{reference.name}" in skill, reference.name
    assert "scripts/cadkit.py" in skill
    # 10.5 KiB since BOSL2 joined the image (roadmap item 80): its include rule and its page's reading line. 11 KiB since
    # item 76's fit, stop, bores, belt and diff: one line each, about 100 tokens on every CAD conversation. 11.5 KiB since
    # item 77's hardware, coupon, robust, the ATTEMPT line and waivers.json, about 85 tokens more; the overview shrank.
    assert (SKILL / "SKILL.md").stat().st_size <= 11.5 * 1024
    assert (SKILL / "references" / "fdm.md").stat().st_size <= 7 * 1024


def test_a_designs_page_design_keeps_the_language_its_brief_names():
    """The page's brief names CadQuery or SolidCraft only on such a design; a user's ask never switches one.

    Each design's versions come from one working file, and the page labels the
    design with the language it was created in (roadmap item 80).
    """
    skill = _read(SKILL / "SKILL.md")
    flat = " ".join(skill.split())
    assert "Write OpenSCAD unless the brief names CadQuery or SolidCraft or, with no brief, the user does." in flat
    assert "A design keeps its language; for another, the user starts a new one." in flat
    # Each language's page and working file, the names cadkit reads and the Designs page shows.
    assert "for CadQuery read `references/cadquery.md`, for SolidCraft `references/solidcraft.md`" in flat
    assert cadkit.WORKING == {".py": "model.py", ".json": "model.json"} and "use `model.py` or `model.json` wherever this page says `model.scad`" in flat


def test_without_the_cad_container_the_skill_says_how_to_get_one_and_stops():
    skill = _read(SKILL / "SKILL.md")
    section = re.search(r"^## Prerequisites\n(.*?)^## ", skill, flags=re.MULTILINE | re.DOTALL).group(1)
    assert "openscad --version" in section and "cadkit.py --help" in section
    # Container mode alone: the CAD image builds itself on the next start (FORK.md §58).
    assert "`make sandbox-enable MODE=container`" in section and "builds itself" in section
    assert "sandbox-cad-image" not in section and "IMAGE=" not in section
    assert ", and stop." in section
    # Host bash runs the model's code on the Gateway's machine; the skill may only rule it out, in the same clause.
    flat = " ".join(section.split())
    for match in re.finditer("host bash", flat):
        clause = re.split(r"[,.;:]", flat[: match.start()])[-1]
        assert "never" in clause.lower(), clause
    assert all("allow_host_bash" not in _read(SKILL / page) for page in PAGES)
    makefile = _read(REPO_ROOT / "Makefile")
    assert re.search(r"^sandbox-enable:", makefile, flags=re.MULTILINE)


def test_the_prerequisite_help_formats_for_cadkit_and_every_command():
    # The prerequisite runs `cadkit.py --help`; a bare % in any help string makes argparse raise there.
    assert "robust" in PARSER.format_help()
    for name, command in COMMANDS.items():
        assert command.format_help(), name


def _section(heading: str) -> str:
    """A `## ` section of SKILL.md, its whitespace flattened."""
    found = re.search(rf"^## {re.escape(heading)}\n(.*?)^## ", _read(SKILL / "SKILL.md"), flags=re.MULTILINE | re.DOTALL)
    return " ".join(found.group(1).split())


def test_the_first_version_never_waits_for_the_users_pick():
    # A first turn that ends on a question shows no part (docs/cad-parity-fixes.md E5): the model builds the
    # mechanism the numbers favour and names the others, so every answer holds a version.
    skill = _read(SKILL / "SKILL.md")
    description = yaml.safe_load(skill.split("---\n", 2)[1])["description"]
    loop = re.search(r"^1\. (.*)$", skill, flags=re.MULTILINE).group(1)
    step = _section("Step 1: Requirements and the concept")
    for text in (description, loop, step):
        assert "user's pick" not in text and "ask the user to pick" not in text, text
    assert "Do not wait for answers before the first version" in step and "end the turn with the others" in step


def test_every_model_reads_the_cuts_as_numbers():
    # section's numbers stay in the conversation, where a picture does not, so every model reads them, not only one
    # without view_image (docs/cad-parity-fixes.md C3).
    step = _section("Step 5: Check by eye")
    assert "`cadkit.py section /mnt/user-data/outputs/<design> --at" in step
    assert re.search(r"Without `view_image`, [^.]*cadkit\.py section", step) is None
    # Older pictures leave the request (B2), so what the model saw is written down while it still sees it.
    assert "Write down what you saw" in step


def test_a_model_without_view_image_says_it_could_not_look():
    # cadkit tells every model to look at both images; one that cannot reports that rather than a look (C4).
    skill = " ".join(_read(SKILL / "SKILL.md").split())
    report = re.search(r"- \*\*Checks by eye\*\*:(.*?)- \*\*", skill).group(1)
    assert "could not" in report and "`section`" in report


# ---------------------------------------------------------------- the skill and cadkit


def _quoted_commands() -> list[tuple[str, str, str]]:
    """(where, command, rest of the line) for every `cadkit.py <command> ...` in the pages and cadkit itself."""
    found = []
    for where, text in [*((page, _read(SKILL / page)) for page in PAGES), ("cadkit.py", _read(CADKIT))]:
        found += [(where, command, rest) for command, rest in re.findall(r"cadkit\.py[ \t]+([a-z]+)([^\n`\"]*)", text)]
    return found


def _flags(text: str) -> list[str]:
    """Options as a command line writes them: after a space or "[", so translate(-p) is not one."""
    return re.findall(r"(?:^|(?<=[\s\[]))(--[A-Za-z0-9][\w-]*|-[A-Za-z][\w-]*)", text)


def test_every_quoted_command_and_flag_is_one_cadkit_takes():
    quoted = _quoted_commands()
    assert (
        {command for _, command, _ in quoted}
        == set(COMMANDS)
        == {"render", "cycle", "check", "views", "print", "export", "guide", "study", "testpiece", "compare", "spec", "section", "calc", "orient", "diff", "fit", "stop", "bores", "belt", "hardware", "coupon", "robust", "fea"}
    )
    for where, command, rest in quoted:
        assert command in COMMANDS, f"{where}: cadkit.py {command}"
        for flag in _flags(rest):
            assert flag in FLAGS[command], f"{where}: cadkit.py {command} has no {flag}"


#: Flags the pages name in backticks that belong to another program.
NOT_CADKIT = {
    "--system-site-packages": "python3 -m venv's, named to say what a virtual environment hides",
    "-r": "OpenSCAD's offset(delta = -r), the rounding idiom in openscad.md",
    "-wall": "OpenSCAD's offset(delta = -wall), the same idiom's inset",
}


def test_every_flag_in_inline_code_belongs_to_one_cadkit_command():
    for page in PAGES:
        text = re.sub(r"```.*?```", "", _read(SKILL / page), flags=re.DOTALL)
        for span in re.findall(r"`([^`]+)`", text):
            flags = [flag for flag in _flags(span) if flag not in NOT_CADKIT]
            named = re.match(r"(?:cadkit\.py\s+)?([a-z]+)\s", span)
            owners = [named.group(1)] if named and named.group(1) in COMMANDS else list(COMMANDS)
            if flags:
                assert any(set(flags) <= FLAGS[owner] for owner in owners), f"{page}: `{span}`"


#: Where SKILL.md keeps the working files, and the design folder whose v<N> folders the design page lists.
WORKSPACE = "/mnt/user-data/workspace/<design>/"
DESIGN = "/mnt/user-data/outputs/<design>"
#: The arguments of cadkit's commands that name a file or a folder, and where each belongs.
PATH_ARGUMENTS = {"model": WORKSPACE, "poses": WORKSPACE, "steps": WORKSPACE, "spec": WORKSPACE, "design": DESIGN, "path": DESIGN, "a": DESIGN, "b": DESIGN}


def _skill_command_lines() -> list[list[str]]:
    """The arguments of each cadkit command in SKILL.md's code blocks, as written; `<design>` stays a path."""
    blocks = re.findall(r"```bash\n(.*?)```", _read(SKILL / "SKILL.md"), flags=re.DOTALL)
    lines = [line for block in blocks for line in block.splitlines() if re.search(r"cadkit\.py [a-z]", line)]
    return [shlex.split(line.split("cadkit.py", 1)[1]) for line in lines]


def test_the_skill_runs_each_command_on_the_design_folder_and_cadkit_parses_it(numpy_only, tmp_path):
    skill = _read(SKILL / "SKILL.md")
    # The design page lists these folders; a render anywhere else is invisible to it.
    assert "/mnt/user-data/outputs/<design>/v<N>/" in skill and "/mnt/user-data/workspace/<design>/model.scad" in skill
    lines = _skill_command_lines()
    # One cycle renders and checks each version; the guide goes before export so the zip that export packs holds it.
    assert [argv[0] for argv in lines] == ["cycle", "guide", "export"]
    for argv in lines:
        try:
            args = PARSER.parse_args(argv)
        except SystemExit:
            pytest.fail(f"cadkit.py does not parse: {' '.join(argv)}")
        assert (args.design if args.command == "cycle" else args.path) == "/mnt/user-data/outputs/<design>"
        if getattr(args, "sections", None):
            assert cadkit._parse_sections(args.sections, {})
    cycle = PARSER.parse_args(lines[0])
    assert cycle.model == "/mnt/user-data/workspace/<design>/model.scad"
    # The line names no side file: cycle reads them from beside the model, where step 1 and step 4 write them, and
    # always checks tipping, so a stand that falls over fails before it is printed.
    assert cycle.spec is None and cycle.poses is None
    flat = " ".join(skill.split())
    assert "`/mnt/user-data/workspace/<design>/spec.json`" in flat and "Write `poses.json` next to the model before the first `cycle`" in flat
    assert "with the `spec.json` and `poses.json` beside the model" in flat and "`check --stability`" in flat
    model = tmp_path / "model.scad"
    for name in ("spec.json", "poses.json"):
        assert cadkit._side_file(model, name, None) is None
        (tmp_path / name).write_text("{}")
        assert cadkit._side_file(model, name, None) == tmp_path / name
    assert list(cadkit.CYCLE_STAGES) == ["render", "spec", "check", "views", "print"]
    export = PARSER.parse_args(lines[-1])
    assert export.step and export.threemf and export.zip


def test_the_commands_the_skill_names_in_its_prose_parse_on_the_design_folder(numpy_only):
    """study, testpiece, compare, section, orient and calc appear in sentences, not code blocks; each parses as written."""
    flat = " ".join(_read(SKILL / "SKILL.md").split())
    quoted = {match.group(1): match.group(0) for match in re.finditer(r"`cadkit\.py (study|testpiece|compare|section|orient|calc) ([^`]+)`", flat)}
    assert set(quoted) == {"study", "testpiece", "compare", "section", "orient", "calc"}
    for command in ("section", "orient", "calc"):
        args = PARSER.parse_args(shlex.split(quoted[command].strip("`").split("cadkit.py", 1)[1]))
        assert getattr(args, "path", DESIGN) == DESIGN, command
    assert PARSER.parse_args(shlex.split(quoted["calc"].strip("`").split("cadkit.py", 1)[1])).kind == "beam"
    study = PARSER.parse_args(shlex.split(quoted["study"].strip("`").split("cadkit.py", 1)[1]))
    assert study.design == "/mnt/user-data/outputs/<design>" and cadkit._parse_param(study.param, study.define)[0] == "r"
    testpiece = PARSER.parse_args(shlex.split(quoted["testpiece"].strip("`").split("cadkit.py", 1)[1]))
    assert testpiece.path == "/mnt/user-data/outputs/<design>" and testpiece.box == "x0,y0,z0,x1,y1,z1"
    compare = PARSER.parse_args(shlex.split(quoted["compare"].strip("`").split("cadkit.py", 1)[1]))
    # The editable STEP is named, and sits in the version folder, so that export finds its compare result and zips it.
    assert (compare.a, compare.b) == (f"{DESIGN}/v<N>/<body>.stl", f"{DESIGN}/v<N>/<body>-cq.step")
    assert "v<N>/<body>-cq.step" in flat and '"<body>-cq.compare.json"' not in flat
    assert 'f"{body}-cq.compare.json"' in _read(CADKIT) and 'f"{b_path.stem}.compare.json"' in _read(CADKIT)


def _skill_commands() -> list[list[str]]:
    """Every cadkit command SKILL.md writes out, in its code blocks and in its sentences, as arguments."""
    prose = " ".join(re.sub(r"```.*?```", "", _read(SKILL / "SKILL.md"), flags=re.DOTALL).split())
    return _skill_command_lines() + [shlex.split(span) for span in re.findall(r"`cadkit\.py ([a-z]+ [^`]+)`", prose)]


def test_every_path_the_skill_hands_cadkit_is_absolute():
    # The bash tool starts every command in the workspace, so `render model.scad` looks for the file there rather than
    # in <design>/, exits 2 and makes no version: the design page shows nothing however the turn ends (FORK.md §58).
    tools = _read(REPO_ROOT / "backend" / "packages" / "harness" / "deerflow" / "sandbox" / "tools.py")
    assert 'command = f"cd {VIRTUAL_PATH_PREFIX}/workspace; {command}"' in tools
    assert 'VIRTUAL_PATH_PREFIX = "/mnt/user-data"' in _read(REPO_ROOT / "backend" / "packages" / "harness" / "deerflow" / "config" / "paths.py")
    skill = " ".join(_read(SKILL / "SKILL.md").split())
    assert "`--design` is the design folder, never a `v<N>`. Every command starts in `/mnt/user-data/workspace`, so a relative path lands there" in skill
    commands = _skill_commands()
    named = [argv[0] for argv in commands]
    # Each command once; the ones cycle runs need not be named again.
    assert len(named) == len(set(named)) and set(named) | set(cadkit.CYCLE_STAGES) == set(COMMANDS)
    for argv in commands:
        args = PARSER.parse_args(argv)
        for name, folder in PATH_ARGUMENTS.items():
            value = getattr(args, name, None)
            # stop's --steps is a count of sweep steps, not guide's steps file.
            assert not isinstance(value, str) or value.startswith(folder), f"SKILL.md: cadkit.py {args.command} takes {value!r}, not a path under {folder}"
        # A v<N> as the design would put the next render in v<N>/v1, which the page never lists.
        assert not re.search(r"/v(?:\d+|<N>)/?$", getattr(args, "design", "") or ""), argv
    # A flag quoted on its own, like the pose for views, names its file in full too.
    for flag, value in re.findall(r"(--poses|--steps|--design|--spec)\s+([^\s`]+)", skill):
        assert value.startswith("/mnt/user-data/"), f"SKILL.md: {flag} {value}"


def test_the_skill_states_the_exit_codes_cadkit_returns():
    skill = " ".join(_read(SKILL / "SKILL.md").split())
    assert "Exit 0 is clean, 1 means a check failed, 2 means the command could not run." in skill
    assert "Exit status: 0 pass, 1 a check failed, 2 the command could not run" in " ".join(cadkit.__doc__.split())
    # A model that reads past an exit 2 reports a version the design page never gets (FORK.md §58).
    assert "Exit 2 made no usable version, or left a check unrun: fix its ERROR line and run again; never report a version, check or file that no command printed." in skill
    # Exit 2 comes with an ERROR line: main()'s on stderr, a failed body's own in the render summary, or the line
    # cycle prints for a stage that could not run.
    source = _read(CADKIT)
    assert 'print(f"ERROR: {exc}", file=sys.stderr)' in source and "print(f\"  {name}: ERROR {info['error']}\")" in source
    assert 'print(f"  ERROR: {exc}")' in source


def _scad_blocks(page: str) -> list[str]:
    return re.findall(r"```openscad\n(.*?)```", _read(SKILL / page), flags=re.DOTALL)


def test_the_bodies_convention_the_pages_teach_is_the_one_cadkit_reads():
    blocks = _scad_blocks("SKILL.md") + _scad_blocks("references/openscad.md")
    assert len(blocks) == 2
    for block in blocks:
        bodies = cadkit._bodies_of(block, None)
        drawn = set(re.findall(r'part == "([^"]+)"', block)) - {"all"}
        assert bodies and drawn and drawn <= set(bodies), block
        assert re.search(r'^\s*part = "all";', block, flags=re.MULTILINE) and re.search(r'^\s*layout = "assembled";', block, flags=re.MULTILINE)
    template = _scad_blocks("references/openscad.md")[0]
    assert set(re.findall(r'part == "([^"]+)"', template)) - {"all"} == set(cadkit._bodies_of(template, None))
    assert set(re.findall(r'name == "([^"]+)"', template)) <= set(cadkit._bodies_of(template, None))
    # The two variables the pages say cadkit sets are the ones it passes to openscad.
    source = _read(CADKIT)
    assert "f'part=\"{name}\"'" in source and "'layout=\"print\"'" in source


def test_the_poses_example_is_one_cadkit_accepts(tmp_path, numpy_only):
    page = _read(SKILL / "references" / "checks.md")
    example = re.search(r"```json\n(.*?)```", page, flags=re.DOTALL).group(1)
    data = json.loads(example)
    named = {body for pose in data["poses"] for body in pose.get("place", {})}
    named |= {body for pose in data["poses"] if "sweep" in pose for body in pose["sweep"].get("bodies", [pose["sweep"].get("body")])}
    named |= {body for pair in data["ignore"] for body in pair}
    path = tmp_path / "poses.json"
    path.write_text(example)
    bodies = sorted(named)
    for pose in cadkit._read_poses(path, bodies)["poses"]:
        assert len(cadkit._pose_states(pose, bodies)) == pose.get("sweep", {}).get("steps", 1), pose["name"]
    assert f"Up to {cadkit.MAX_SWEEP_STEPS} steps" in page


#: Words the pages quote from cadkit's answers. A message reworded there is reworded on the page.
QUOTED = [
    "CLASH as modelled: ",
    "NOT A CLOSED SOLID",
    "separate shells",
    "top level object is empty",
    "render took longer than",
    "states, worst at [",
    "smallest gap",
    "PROBLEM",
    "held on one side only",
    "thinnest wall",
    "samples thinner than",
    "above the bed",
    "no flat face on the bed",
    "may fuse",
    "slicer:",
    "slicer says:",
    "read back as written",
    "zip not written",
    "left out of the zip",
    "passes:",
    "no value passes",
    "assigns no",
    "left out, the box misses them",
    "holds nothing of",
    "volume differs by",
    "bounding boxes by at most",
    "symmetric difference",
    "largest surface deviation",
    "the edit did not land",
    "DEFECT: ",
    "OpenSCAD warning(s)",
    "in the design:",
    "feature(s) of model.json fail",
    "no print face marked, or its face is gone",
    "SPEC OK",
    "SPEC FAIL",
    "TIPS at [",
    "outside the footprint",
    "smallest margin",
    "bed contact",
    "unsupported",
    "cuts nothing",
    "shells, largest first",
    "reference, not printed",
    "references, not printed",
    "reshaped inside the same box (centre of mass",
    "DEPRECATED",
    "through-hole(s) (want",
    "none within",
    "nearest ",
    "extra hole",
    "not listed",
    "too loose",
    "too tight",
    "outline not round",
    " round, ",
    "already matched to listed hole",
    "is not a closed solid",
    "past check's",
]


@pytest.mark.parametrize("phrase", QUOTED)
def test_a_message_the_pages_quote_is_one_cadkit_gives(phrase):
    assert any(phrase in _read(SKILL / page) for page in PAGES), "no page quotes it any more: drop it from QUOTED"
    assert phrase in _read(CADKIT), "cadkit no longer says this: reword the page"


def test_the_spec_example_is_one_cadkit_accepts_and_names_every_key(tmp_path):
    """checks.md's spec.json is the one place the model learns the keys: each is cadkit's, and each is explained."""
    page = _read(SKILL / "references" / "checks.md")
    example = re.findall(r"```json\n(.*?)```", page, flags=re.DOTALL)[1]
    path = tmp_path / "spec.json"
    path.write_text(example)
    items = cadkit._read_spec(path)
    used = {key for item in items for key in item}
    assert used == cadkit.SPEC_KEYS - {"note"}, "the example shows every key cadkit takes"
    section = page.split("## spec.json", 1)[1].split("## Reading the answers", 1)[0]
    for key in used - {"id"}:
        assert f"`{key}`" in section or f'`"{key}"' in section, key
    # Its pose is one the poses example on the same page has.
    poses = json.loads(re.findall(r"```json\n(.*?)```", page, flags=re.DOTALL)[0])
    assert {item["pose"] for item in items if "pose" in item} <= {pose["name"] for pose in poses["poses"]}
    assert cadkit.HOLE_TOLERANCE_MM == 0.2 and "(0.2 mm unless given)" in " ".join(section.split())


def test_the_pages_name_the_reference_prefix_cadkit_reads():
    # A body the pages call a reference must be one cadkit leaves out of print, export and the masses.
    assert cadkit.REF_PREFIX == "ref_" and cadkit._is_ref("ref_tablet") and not cadkit._is_ref("tablet_ref")
    for page in ("SKILL.md", "references/openscad.md", "references/checks.md"):
        assert "`ref_" in _read(SKILL / page), page
    assert "`--load ref_tablet@x,y,z:N`" in " ".join(_read(SKILL / "references" / "checks.md").split())
    assert cadkit._parse_loads(["ref_tablet@0,40,120:4.9"], ["base", "ref_tablet"])[0]["body"] == "ref_tablet"


def test_the_print_defaults_fdm_md_states_are_cadkits():
    page = " ".join(_read(SKILL / "references" / "fdm.md").split())
    nozzle, layer, overhang, wall, *bed = re.search(
        r"The defaults of `cadkit.py print` match this page: a ([\d.]+) mm nozzle, ([\d.]+) mm layers, ([\d.]+) degree overhangs, ([\d.]+) mm walls, a (\d+) x (\d+) x (\d+) mm bed\.", page
    ).groups()
    assert COMMANDS["print"].get_default("overhang") == float(overhang)
    assert COMMANDS["print"].get_default("min_wall") == float(wall)
    assert cadkit._parse_bed(COMMANDS["print"].get_default("bed")) == [float(v) for v in bed]
    source = _read(CADKIT)
    assert f'"--nozzle-diameter", "{nozzle}"' in source and f'"--layer-height", "{layer}"' in source


# ---------------------------------------------------------------- fdm.md


def _fdm_table() -> dict[float, dict[str, float]]:
    """The hardware table of fdm.md as {thread size: {column: number}}."""
    page = _read(SKILL / "references" / "fdm.md")
    header = next(line for line in page.splitlines() if line.startswith("| Size |"))
    columns = [cell.strip() for cell in header.strip("|").split("|")]
    rows = {}
    for line in page.splitlines():
        match = re.match(r"^\| M(\d+(?:\.\d+)?) \|", line)
        if match:
            cells = [cell.strip() for cell in line.strip("|").split("|")]
            rows[float(match.group(1))] = {name: float(cell.split(" ")[0]) for name, cell in zip(columns[1:], cells[1:])}
    return rows


def test_every_hole_in_the_fdm_table_clears_its_metal_part():
    rows = _fdm_table()
    assert list(rows) == [2, 2.5, 3, 4, 5]
    for size, row in rows.items():
        assert size < row["Clearance, ISO 273 medium"] < row["Model at"], size
        assert row["Nut across flats, ISO 4032"] < row["Nut trap across flats"], size
        assert size < row["Insert hole"], size
        # The page's own rules: model a hole 0.2 mm over its size, a nut trap 0.3 mm over across flats.
        assert row["Model at"] == pytest.approx(row["Clearance, ISO 273 medium"] + 0.2), size
        assert row["Nut trap across flats"] == pytest.approx(row["Nut across flats, ISO 4032"] + 0.3), size
    for column in next(iter(rows.values())):
        values = [row[column] for row in rows.values()]
        assert values == sorted(values) and len(set(values)) == len(values), column


# ---------------------------------------------------------------- strength.md and calc


def test_calc_works_with_the_material_values_strength_md_states():
    """calc's MATERIALS is strength.md's table: the low end of the tensile range, shear, E and the snap strains."""
    page = _read(SKILL / "references" / "strength.md")
    header = next(line for line in page.splitlines() if line.startswith("| Material |"))
    columns = [cell.strip() for cell in header.strip("|").split("|")]
    rows = {}
    for line in page.splitlines():
        cells = [cell.strip() for cell in line.strip("|").split("|")]
        if line.startswith("| ") and len(cells) == len(columns) and cells[0] not in ("Material", "---"):
            row = dict(zip(columns, cells))
            numbers = {name: [float(v) for v in re.findall(r"\d+(?:\.\d+)?", value)] for name, value in row.items()}
            for material in (m.strip() for m in row["Material"].split("/")):
                rows[material] = numbers
    assert set(rows) == set(cadkit.MATERIALS)
    for material, values in cadkit.MATERIALS.items():
        row = rows[material]
        assert values["tensile"] == row["Tensile strength"][0], material
        assert values["shear"] == next(v for k, v in row.items() if k.startswith("Shear"))[-1], material
        assert values["E"] == row["Young's modulus"][0] * 1000, material
        once, repeated = row["Snap strain, once / repeated"]
        assert (values["snap_once"], values["snap_repeated"]) == (pytest.approx(once / 100), pytest.approx(repeated / 100)), material
