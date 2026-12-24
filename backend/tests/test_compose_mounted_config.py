"""An update recreates the containers whose mounted configuration it changed.

Compose recreates a container when its definition changes, and does not look at
the content of a mounted file. `git pull` replaces that file, so nginx kept the
old routes through `make up` until someone restarted it: a new page then failed
on every updated install and on no fresh one. The files' checksum is therefore a
label of the service. docker/solidcraft/smoke.sh updates real containers in CI.
"""

from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

import pytest
import yaml
from support.nginx_conf import read_config

REPO_ROOT = Path(__file__).resolve().parents[2]
BASH = shutil.which("bash")
COMPOSE = ("docker-compose.yaml", "docker-compose-dev.yaml")
#: Which files each id covers, relative to docker/.
FILES = {
    "DEER_FLOW_NGINX_CONFIG_ID": {"nginx/nginx.conf"},
    "DEER_FLOW_SOLIDCRAFT_CONFIG_ID": {"solidcraft/default.conf", "solidcraft/relay.js"},
}


@pytest.mark.parametrize("compose", COMPOSE)
@pytest.mark.parametrize(("service", "variable"), [("nginx", "DEER_FLOW_NGINX_CONFIG_ID"), ("solidcraft", "DEER_FLOW_SOLIDCRAFT_CONFIG_ID")])
def test_the_label_covers_every_file_the_service_mounts(compose: str, service: str, variable: str) -> None:
    definition = yaml.safe_load(read_config(f"docker/{compose}"))["services"][service]
    # Empty for a plain `docker compose` command, which must not fail for want of it.
    assert definition["labels"] == {"deer-flow.config-id": f"${{{variable}:-}}"}
    assert {volume.split(":")[0].removeprefix("./") for volume in definition["volumes"]} == FILES[variable]


@pytest.mark.skipif(BASH is None, reason="bash is required")
def test_the_id_changes_with_the_content_of_each_file_and_only_then(tmp_path: Path) -> None:
    for name in (name for names in FILES.values() for name in names):
        (tmp_path / name).parent.mkdir(exist_ok=True)
        (tmp_path / name).write_text(f"{name}\n", encoding="utf-8")

    def ids() -> dict[str, str]:
        script = f'set -e; . "$1"; export_mounted_config_ids "$2"; env | grep -E "^({"|".join(FILES)})="'
        lib = REPO_ROOT / "scripts" / "docker_launch_lib.sh"
        out = subprocess.run([BASH, "-c", script, "bash", str(lib), str(tmp_path)], capture_output=True, text=True, check=True).stdout
        return dict(line.split("=", 1) for line in out.splitlines())

    before = ids()
    assert set(before) == set(FILES) and all(before.values())
    assert ids() == before
    for variable, names in FILES.items():
        for name in names:
            path = tmp_path / name
            kept = path.read_text(encoding="utf-8")
            path.write_text(kept + "# changed\n", encoding="utf-8")
            assert {key for key, value in ids().items() if value != before[key]} == {variable}, name
            path.write_text(kept, encoding="utf-8")


@pytest.mark.parametrize(("launcher", "first_start"), [("deploy.sh", '"${COMPOSE_CMD[@]}" up '), ("docker.sh", "$COMPOSE_CMD up "), ("solidcraft.sh", '"${COMPOSE[@]}" up ')])
def test_every_launcher_sets_the_ids_before_it_starts_anything(launcher: str, first_start: str) -> None:
    text = read_config(f"scripts/{launcher}")
    assert text.index("export_mounted_config_ids ") < text.index(first_start)
