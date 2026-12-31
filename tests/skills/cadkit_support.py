"""cadkit.py, the cad-modeling skill's script, as a module, and how its tests run it.

cadkit's heavy imports are lazy, so loading it needs neither trimesh nor openscad.
"""

import json
import sys
import types
from pathlib import Path

import pytest
from skill_loader import REPO_ROOT, load_script

CADKIT = REPO_ROOT / "skills" / "public" / "cad-modeling" / "scripts" / "cadkit.py"
cadkit = load_script(CADKIT, "cadkit_under_test")


def run(capsys, *argv) -> tuple[int, str]:
    """A cadkit command's exit code and everything it printed."""
    code = cadkit.main([str(arg) for arg in argv])
    out, err = capsys.readouterr()
    return code, out + err


def poses(tmp_path, data) -> Path:
    path = tmp_path / "workspace" / "poses.json"
    path.write_text(json.dumps(data))
    return path


@pytest.fixture
def numpy_only(monkeypatch):
    """cadkit's lazy import asks for numpy and trimesh; the helpers under test use numpy alone.

    A test file takes it with ``numpy_only = cadkit_support.numpy_only``.
    """
    pytest.importorskip("numpy")
    monkeypatch.setitem(sys.modules, "trimesh", types.ModuleType("trimesh"))
