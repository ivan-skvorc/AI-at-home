"""Offline checks of the CAD sandbox image (docker/sandbox-cad, FORK.md §58).

The image is built locally, by every launch in the background or by
`make sandbox-cad-image` (scripts/sandbox_cad_image.sh), and container mode
selects it by default; nothing here builds it (test_sandbox_cad_image_script.py
runs the script against a stub docker). The sandbox-cad-image workflow builds it
and runs docker/sandbox-cad/smoke.sh. These
tests catch, without Docker, the drifts that only show once a conversation's
container starts: a base tag that no longer matches the pinned AIO image, a
layer that breaks the image's root entrypoint, and a tool or module that
cadkit.py needs but the image does not have.
"""

from __future__ import annotations

import ast
import importlib.util
import itertools
import re
import sys
from pathlib import Path

import yaml

REPO_ROOT = Path(__file__).resolve().parents[2]
IMAGE_DIR = REPO_ROOT / "docker" / "sandbox-cad"
DOCKERFILE = IMAGE_DIR / "Dockerfile"
REQUIREMENTS = IMAGE_DIR / "requirements.txt"
REFERENCES = REPO_ROOT / "skills" / "public" / "cad-modeling" / "references"
CADKIT = REPO_ROOT / "skills" / "public" / "cad-modeling" / "scripts" / "cadkit.py"
WORKFLOW = REPO_ROOT / ".github" / "workflows" / "sandbox-cad-image.yml"

# Import names of the distributions requirements.txt pins, where they differ.
IMPORT_NAME = {"cadquery-ocp": "OCP"}

# Modules trimesh loads lazily for the calls cadkit makes, found by running the
# whole loop in the image: ray casts for wall thickness (embreex, which trimesh does
# without in silence at ten times the memory), closest points (rtree), even surface
# sampling (scipy), sections (networkx, shapely), booleans (manifold3d) and the
# 3MF writer (lxml). cadkit never imports them itself, so an AST scan misses them.
TRIMESH_EXTRAS = {"embreex", "rtree", "scipy", "networkx", "shapely", "manifold3d", "lxml"}

# Modules that ship inside another distribution.
SHIPPED_WITH = {"mpl_toolkits": "matplotlib"}

# Programs the Dockerfile downloads as a release archive instead of an Ubuntu package.
DOWNLOADED_PROGRAMS = {"solidcraft-cli", "openscad"}

# Programs whose Ubuntu package has another name.
PROGRAM_PACKAGE = {"ccx": "calculix-ccx"}


def _load_toggle():
    spec = importlib.util.spec_from_file_location("sandbox_toggle", REPO_ROOT / "scripts" / "sandbox_toggle.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _instructions() -> list[tuple[str, str]]:
    """The Dockerfile as (INSTRUCTION, arguments), continuation lines joined."""
    joined = re.sub(r"\\\n", " ", DOCKERFILE.read_text(encoding="utf-8"))
    result = []
    for line in joined.splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        keyword, _, rest = stripped.partition(" ")
        result.append((keyword.upper(), rest.strip()))
    return result


def _apt_packages() -> set[str]:
    packages: set[str] = set()
    for keyword, rest in _instructions():
        if keyword == "RUN" and "apt-get install" in rest:
            after = rest.split("apt-get install", 1)[1].split("&&", 1)[0]
            packages |= {word for word in after.split() if not word.startswith("-")}
    return packages


def _args() -> dict[str, str]:
    return {name: value for keyword, rest in _instructions() if keyword == "ARG" for name, _, value in [rest.partition("=")]}


def _run_with(text: str) -> str:
    return next(rest for keyword, rest in _instructions() if keyword == "RUN" and text in rest)


def _pins() -> dict[str, str]:
    pins = {}
    for line in REQUIREMENTS.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#"):
            name, _, version = line.partition("==")
            pins[name.lower()] = version
    return pins


def _requirement_comments() -> str:
    return "\n".join(line for line in REQUIREMENTS.read_text(encoding="utf-8").splitlines() if line.lstrip().startswith("#"))


def _import_check_modules() -> set[str]:
    """Top-level modules the build's `python3 -c "import ..."` line imports."""
    modules: set[str] = set()
    for keyword, rest in _instructions():
        if keyword == "RUN":
            for statement in re.findall(r'python3 -c "([^"]*)"', rest):
                for part in statement.split(";"):
                    part = part.strip()
                    if part.startswith("import "):
                        modules |= {name.strip().split(".")[0] for name in part[len("import ") :].split(",")}
    return modules


def _cadkit_imports() -> set[str]:
    tree = ast.parse(CADKIT.read_text(encoding="utf-8"))
    names: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            names |= {alias.name.split(".")[0] for alias in node.names}
        elif isinstance(node, ast.ImportFrom) and node.level == 0 and node.module:
            names.add(node.module.split(".")[0])
    return {name for name in names if name not in sys.stdlib_module_names and name != "__future__"}


def _script_variable(name: str) -> str:
    match = re.search(rf'^{name}="([^"]+)"$', (REPO_ROOT / "scripts" / "sandbox_cad_image.sh").read_text(encoding="utf-8"), re.MULTILINE)
    assert match, f"sandbox_cad_image.sh defines no {name}"
    return match.group(1)


def _makefile_variable(name: str) -> str:
    match = re.search(rf"^{name}\s*=\s*(\S+)\s*$", (REPO_ROOT / "Makefile").read_text(encoding="utf-8"), re.MULTILINE)
    assert match, f"Makefile defines no {name}"
    return match.group(1)


def test_the_base_image_is_the_tag_the_toggle_pins():
    toggle = _load_toggle()
    instructions = _instructions()
    args = [rest for keyword, rest in instructions if keyword == "ARG" and rest.startswith("BASE_IMAGE=")]
    assert args == [f"BASE_IMAGE={toggle.AIO_SANDBOX_IMAGE}"]
    assert [rest for keyword, rest in instructions if keyword == "FROM"] == ["${BASE_IMAGE}"]
    # The script every launch and `make sandbox-cad-image` run builds FROM the same
    # tag, and builds the tag container mode selects; the workflow reads the Makefile's.
    assert _script_variable("BASE_IMAGE") == _makefile_variable("SANDBOX_AIO_IMAGE") == toggle.AIO_SANDBOX_IMAGE == toggle.NAMED_IMAGES["stock"]
    assert _script_variable("CAD_IMAGE") == _makefile_variable("SANDBOX_CAD_IMAGE") == toggle.CAD_SANDBOX_IMAGE == toggle.NAMED_IMAGES["cad"]
    # The preflight hands exactly that tag to the script.
    assert f'CAD_SANDBOX_IMAGE="{toggle.CAD_SANDBOX_IMAGE}"' in (REPO_ROOT / "scripts" / "sandbox-preflight.sh").read_text(encoding="utf-8")
    assert f'image="${{1:-{toggle.CAD_SANDBOX_IMAGE}}}"' in (IMAGE_DIR / "smoke.sh").read_text(encoding="utf-8")


def test_the_layer_leaves_the_root_entrypoint_alone():
    """The base entrypoint starts as root, creates the shell user and drops to it."""
    instructions = _instructions()
    users = [rest for keyword, rest in instructions if keyword == "USER"]
    assert not users or users[-1] in {"root", "0", "0:0", "root:root"}, f"the image ends on USER {users[-1]}"
    overrides = [keyword for keyword, _ in instructions if keyword in {"ENTRYPOINT", "CMD"}]
    assert not overrides, f"the layer overrides {overrides}; the AIO services would not start"


def test_the_binaries_cadkit_and_the_skill_run_are_installed():
    source = CADKIT.read_text(encoding="utf-8")
    packages = _apt_packages()
    # One lookup per line; `which("a") or which("b")` names the same tool twice.
    lookups = [re.findall(r'shutil\.which\("([^"]+)"\)', line) for line in source.splitlines()]
    lookups = [names for names in lookups if names]
    assert lookups, "cadkit.py no longer looks up any program; update this test"
    for names in lookups:
        if set(names) & DOWNLOADED_PROGRAMS:
            continue
        assert any(PROGRAM_PACKAGE.get(name, name).lower() in packages for name in names), f"cadkit.py runs {names}, which the image does not install"
    # references/openscad.md promises text() with these two font families.
    assert {"fonts-dejavu-core", "fonts-liberation2"} <= packages


def test_every_module_cadkit_needs_is_pinned_or_provided_by_the_base():
    pins = _pins()
    pinned_modules = {IMPORT_NAME.get(name, name) for name in pins}
    base_note = _requirement_comments()
    needed = {SHIPPED_WITH.get(name, name) for name in _cadkit_imports() | TRIMESH_EXTRAS}
    missing = []
    for module in sorted(needed):
        if module in pinned_modules:
            continue
        # The base image's own packages are held, not pinned, and the comment
        # in requirements.txt names each one it relies on.
        if re.search(rf"\b{re.escape(module)}\b", base_note):
            continue
        missing.append(module)
    assert not missing, f"cadkit.py needs {missing}, which requirements.txt neither pins nor names as provided by the base image"


def test_the_build_imports_what_it_installs():
    """A wheel that installs but fails to import breaks the build, not a conversation."""
    checked = _import_check_modules()
    pinned_modules = {IMPORT_NAME.get(name, name) for name in _pins()}
    # cadquery imports OCP, so importing cadquery checks both.
    assert pinned_modules - {"OCP"} <= checked, f"the build never imports {sorted(pinned_modules - {'OCP'} - checked)}"
    # trimesh falls back to rtree without a word when embreex does not load, so the build asks trimesh itself.
    assert "assert trimesh.ray.has_embree" in _run_with("import trimesh")
    # The two base packages cadkit imports by name are checked too.
    assert {"matplotlib", "lxml"} <= checked


def test_requirements_are_exact_pins():
    lines = [line.strip() for line in REQUIREMENTS.read_text(encoding="utf-8").splitlines() if line.strip() and not line.lstrip().startswith("#")]
    assert lines
    for line in lines:
        assert re.fullmatch(r"[A-Za-z0-9_.-]+==[A-Za-z0-9_.+!-]+", line), f"not an exact pin: {line!r}"


def test_the_base_packages_are_held_at_their_versions():
    """The CAD wheels must not move numpy or matplotlib under the image's Jupyter."""
    pip_lines = [rest for keyword, rest in _instructions() if keyword == "RUN" and "pip install" in rest]
    assert pip_lines
    for line in pip_lines:
        assert "pip freeze" in line and re.search(r"pip install [^&]*-c \S+", line), line


def test_the_workflow_runs_on_changes_to_the_image_and_the_skill():
    # BaseLoader keeps GitHub Actions' `on` key instead of YAML 1.1's boolean True.
    workflow = yaml.load(WORKFLOW.read_text(encoding="utf-8"), Loader=yaml.BaseLoader)
    for event in ("pull_request", "push"):
        paths = workflow["on"][event]["paths"]
        for path in ("docker/sandbox-cad/**", "skills/public/cad-modeling/**", "scripts/sandbox_toggle.py", "scripts/sandbox_cad_image.sh", ".github/workflows/sandbox-cad-image.yml"):
            assert path in paths, f"{event} does not run on {path}"
    assert workflow["permissions"] == {"contents": "read"}
    steps = [step.get("run", "") for job in workflow["jobs"].values() for step in job["steps"]]
    assert any("make sandbox-cad-image" in run for run in steps)
    assert any("docker/sandbox-cad/smoke.sh" in run for run in steps)


def test_make_sandbox_cad_image_is_the_scripts_labelled_build():
    """A manual build carries the source label, so the next launch counts it as current."""
    recipe = re.search(r"^sandbox-cad-image:\n((?:\t.*\n)+)", (REPO_ROOT / "Makefile").read_text(encoding="utf-8"), re.MULTILINE)
    assert recipe, "the Makefile has no sandbox-cad-image target"
    assert recipe.group(1).strip() == "@$(RUN_SHELL_SCRIPT) ./scripts/sandbox_cad_image.sh build"
    script = (REPO_ROOT / "scripts" / "sandbox_cad_image.sh").read_text(encoding="utf-8")
    assert '--label "$SOURCE_LABEL=$hash"' in script and 'SOURCE_LABEL="org.deerflow.sandbox-cad.source"' in script


def test_the_image_builds_without_buildkit():
    """`docker build` falls back to the legacy builder on a host without the buildx plugin.

    It stops at BuildKit-only syntax, at that instruction and after the downloads, so such a
    host would keep its old image (or the stock one without CAD tools) and say so only in a log.
    """
    text = DOCKERFILE.read_text(encoding="utf-8")
    assert not re.search(r"^#\s*(syntax|check)\s*=", text, flags=re.MULTILINE)
    for keyword, rest in _instructions():
        flags = {word.split("=")[0] for word in itertools.takewhile(lambda word: word.startswith("--"), rest.split())}
        assert flags <= {"--from", "--chown"}, f"{keyword} {flags} needs BuildKit"
        assert "<<" not in rest, f"{keyword} with a heredoc needs BuildKit"


def test_every_file_that_goes_into_the_image_moves_its_source_hash():
    """A copied file the hash leaves out would never reach an installed server: its image would still count as current.

    scripts/sandbox_cad_image.sh hashes the Dockerfile and requirements.txt (test_sandbox_cad_image_script.py).
    """
    copied = {word for keyword, rest in _instructions() if keyword == "COPY" for word in rest.split()[:-1] if not word.startswith("--")}
    assert copied == {"requirements.txt"}


def test_bosl2_is_held_to_one_commit_and_is_the_version_the_skill_names():
    """The skill's BOSL2 page quotes measured gaps from one BOSL2 release (roadmap item 80).

    A moved tag or a bumped version would change the gears and threads under that
    page's numbers, so the clone is checked against a full commit and the page names
    the same tag. Only OpenSCAD's built-in library folder is searched without
    OPENSCADPATH, which the agent's shell may not carry.
    """
    args = _args()
    version, commit = args["BOSL2_VERSION"], args["BOSL2_COMMIT"]
    assert re.fullmatch(r"v2\.0\.\d+", version) and re.fullmatch(r"[0-9a-f]{40}", commit)
    run = next(rest for keyword, rest in _instructions() if keyword == "RUN" and "BelfrySCAD/BOSL2" in rest)
    assert '--branch "${BOSL2_VERSION}"' in run and 'rev-parse HEAD)" = "${BOSL2_COMMIT}"' in run
    assert "/opt/openscad/usr/share/openscad/libraries/BOSL2" in run and "LICENSE" in run
    page = (REFERENCES / "bosl2.md").read_text(encoding="utf-8")
    assert f"BOSL2 {version} (BSD-2-Clause)" in page
    # The build renders an include, so a library the image's OpenSCAD cannot read fails the build.
    check = next(rest for keyword, rest in _instructions() if keyword == "RUN" and "openscad --version" in rest)
    assert "include <BOSL2/std.scad>" in check


def test_solidcraft_is_one_checked_release_and_the_version_the_skill_names():
    """solidcraft-cli reads the design files the Designs page's editor saves, so both stay on one release.

    The archive is held to its SHA-256, the image keeps its licences, and the build
    runs the program, so a download that is not the tested one fails the build.
    """
    args = _args()
    version = args["SOLIDCRAFT_VERSION"]
    assert re.fullmatch(r"\d+\.\d+\.\d+", version) and re.fullmatch(r"[0-9a-f]{64}", args["SOLIDCRAFT_SHA256"])
    run = next(rest for keyword, rest in _instructions() if keyword == "RUN" and "tangency-labs/solidcraft" in rest)
    assert run.index('"${SOLIDCRAFT_SHA256}') < run.index("sha256sum -c") < run.index("tar -xzf"), "the archive is unpacked before it is checked"
    assert "/usr/local/bin/solidcraft-cli" in run
    assert any("solidcraft-cli --version" in rest for keyword, rest in _instructions() if keyword == "RUN")
    page = (REFERENCES / "solidcraft.md").read_text(encoding="utf-8")
    assert f"A design made in SolidCraft {version.rsplit('.', 1)[0]} keeps" in page
    assert "solidcraft-cli" in DOWNLOADED_PROGRAMS and 'shutil.which("solidcraft-cli")' in CADKIT.read_text(encoding="utf-8")


def test_openscad_is_one_checked_release_and_the_version_the_skill_names():
    """The project's own AppImage (docs/cad-parity-fixes.md, E2): held to its SHA-256 before anything in it runs.

    The build renders as the agent's uid with an empty environment and fails unless the
    Manifold backend drew the shape and trimesh reads it as closed. So a download that is
    not the tested one, or a base image without a library it needs, leaves the old image in use.
    """
    version, digest = _args()["OPENSCAD_VERSION"], _args()["OPENSCAD_SHA256"]
    assert re.fullmatch(r"20\d\d\.\d\d(-RC\d+)?", version) and re.fullmatch(r"[0-9a-f]{64}", digest)
    run = _run_with("openscad/openscad/releases")
    assert "curl -fsSL" in run, "without -f a page that says 404 would be taken for the program"
    assert run.index('"${OPENSCAD_SHA256}') < run.index("sha256sum -c") < run.index("chmod +x") < run.index("--appimage-extract"), "the AppImage runs before it is checked"
    assert "/opt/openscad" in run and "|| true" not in run
    # A plain link: what OpenSCAD writes and what its exit status hides is judged in cadkit.py, which changes without a build.
    assert "ln -s /opt/openscad/usr/bin/openscad /usr/local/bin/openscad" in run
    assert "openscad" not in _apt_packages()
    # The AppImage's Python library calls a function the base image's own libexpat1 lacks, so apt has to update it.
    assert "libexpat1" in _apt_packages()
    check = _run_with("openscad --version")
    assert "--reuid=1000" in check and "env -i" in check and "--backend=manifold" in check
    assert "grep -q '3D object (manifold)'" in check and "trimesh.load('check.stl').is_volume" in check
    assert f"The image's OpenSCAD is {version}," in " ".join((REFERENCES / "openscad.md").read_text(encoding="utf-8").split())
