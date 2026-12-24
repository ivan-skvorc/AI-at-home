"""The SolidCraft editor behind the Designs page's Edit tab (FORK.md §64).

The editor is another project's web app served under DeerFlow's own address,
where the browser keeps the login. What holds it apart is a response header, a
stripped cookie and a relay script: none of them shows in the editor when it is
missing, so they are pinned here. The real container is started and checked by
docker/solidcraft/smoke.sh in CI.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
from pathlib import Path

import pytest
import yaml
from support.nginx_conf import extract_location_block, read_config

REPO_ROOT = Path(__file__).resolve().parents[2]
PROXIES = ("docker/nginx/nginx.conf", "docker/nginx/nginx.local.conf")
EDITOR_CONF = "docker/solidcraft/default.conf"
SANDBOX = "sandbox allow-scripts allow-downloads; frame-ancestors 'self'"
BASH = shutil.which("bash")
NODE = shutil.which("node")


def _service(compose: str) -> dict:
    return yaml.safe_load(read_config(f"docker/{compose}"))["services"]["solidcraft"]


def _directives(text: str) -> str:
    return re.sub(r"^\s*#.*$", "", text, flags=re.MULTILINE)


@pytest.mark.parametrize("config", PROXIES)
def test_the_proxy_keeps_the_login_away_from_the_editor(config: str) -> None:
    block = extract_location_block(read_config(config), "/solidcraft/")
    assert f'add_header Content-Security-Policy "{SANDBOX}" always;' in block
    assert 'proxy_set_header Cookie "";' in block
    assert 'proxy_set_header Authorization "";' in block
    assert "proxy_hide_header Set-Cookie;" in block


@pytest.mark.parametrize("config", (*PROXIES, EDITOR_CONF))
def test_the_editor_never_shares_deerflows_origin(config: str) -> None:
    """With allow-same-origin the editor's script could read the CSRF cookie and call the Gateway as the user."""
    assert "allow-same-origin" not in _directives(read_config(config))


def test_the_editors_own_server_sandboxes_the_page_too() -> None:
    """`make dev` publishes the editor on 127.0.0.1:8090, and cookies are not scoped by port."""
    text = read_config(EDITOR_CONF)
    assert f'set $editor_sandbox "{SANDBOX}";' in text
    page = extract_location_block(text, "/")
    assert "add_header Content-Security-Policy $editor_sandbox always;" in page
    # Without either rule the editor starts and looks right, but never answers
    # the Designs page, or draws into a small corner.
    assert r'sub_filter "<head>" "<head><script src=\"./relay.js\"></script>";' in page
    assert r"crossorigin=\"anonymous\"" in page


def test_the_service_is_one_pinned_locked_down_container_without_a_port() -> None:
    production, development = _service("docker-compose.yaml"), _service("docker-compose-dev.yaml")
    assert {**production, "networks": None} == {**development, "networks": None}
    assert "ports" not in production
    assert production["read_only"] is True
    assert production["cap_drop"] == ["ALL"]
    assert production["security_opt"] == ["no-new-privileges:true"]
    assert all(volume.endswith(":ro") for volume in production["volumes"])

    match = re.fullmatch(r"ghcr\.io/tangency-labs/solidcraft-web:([0-9.]+)@sha256:[0-9a-f]{64}", production["image"])
    assert match, production["image"]
    # A design saved by a newer SolidCraft does not open in an older one, so the
    # editor and the program in the sandbox move together.
    assert f"ARG SOLIDCRAFT_VERSION={match.group(1)}\n" in read_config("docker/sandbox-cad/Dockerfile")


def test_only_the_host_run_stack_gets_a_port_and_it_is_loopback() -> None:
    overlay = yaml.safe_load(read_config("docker/docker-compose.solidcraft.yaml"))
    assert overlay == {"services": {"solidcraft": {"ports": ["127.0.0.1:8090:8080"]}}}
    assert re.search(r"upstream solidcraft \{\s*server 127\.0\.0\.1:8090;\s*\}", read_config("docker/nginx/nginx.local.conf"))


@pytest.mark.parametrize(
    ("launcher", "config", "stack_start", "editor_start"),
    [
        ("deploy.sh", '"$DEER_FLOW_CONFIG_PATH"', "up -d --remove-orphans --wait", '"${COMPOSE_CMD[@]}" up -d solidcraft'),
        ("docker.sh", '"$PROJECT_ROOT/config.yaml"', "$COMPOSE_CMD up --build -d", "$COMPOSE_CMD up -d solidcraft"),
        ("serve.sh", '"$_resolved_config"', None, 'bash "$REPO_ROOT/scripts/solidcraft.sh" up'),
    ],
)
def test_every_launcher_starts_the_editor_only_for_cad_sandboxes_and_survives_its_failure(launcher: str, config: str, stack_start: str | None, editor_start: str) -> None:
    text = read_config(f"scripts/{launcher}")
    start = text.index(editor_start)
    assert text.count(editor_start) == 1
    condition = f'sandbox_cad_image.sh" configured {config}; then'
    opened = text.rindex(condition, 0, start)
    assert not re.search(r"^\s*fi$", text[opened:start], re.MULTILINE)
    # `set -e` is on: without the fallback a failed download would end the launch.
    assert re.match(r" \\\n\s*\|\| echo ", text[start + len(editor_start) :])
    if stack_start:
        # Compose waits for the services it is given, so the editor is not one.
        assert text.index(stack_start) < opened
        assert not re.search(r"services=.*solidcraft", text)


@pytest.mark.skipif(BASH is None, reason="bash is required")
@pytest.mark.parametrize(("command", "call"), [("up", "up -d solidcraft"), ("stop", "stop solidcraft")])
@pytest.mark.parametrize(
    ("running", "files"),
    [
        ("", "-p deer-flow -f {}/docker-compose.yaml -f {}/docker-compose.solidcraft.yaml"),
        ("deer-flow", "-p deer-flow -f {}/docker-compose.yaml -f {}/docker-compose.solidcraft.yaml"),
        # Its nginx looks for the editor on that stack's own network.
        ("deer-flow-dev", "-p deer-flow-dev -f {}/docker-compose-dev.yaml"),
    ],
)
def test_the_script_touches_only_the_editor(tmp_path: Path, running: str, files: str, command: str, call: str) -> None:
    log = tmp_path / "docker.log"
    docker = tmp_path / "bin" / "docker"
    docker.parent.mkdir()
    docker.write_text(
        f'#!/usr/bin/env bash\nif [ "$1" = inspect ]; then [ -n "{running}" ] && echo "{running}"; exit; fi\necho "id=$DEER_FLOW_SOLIDCRAFT_CONFIG_ID $*" >> "{log}"\n',
        encoding="utf-8",
    )
    docker.chmod(0o755)
    env = {**os.environ, "PATH": f"{docker.parent}{os.pathsep}{os.environ['PATH']}"}

    result = subprocess.run([BASH, str(REPO_ROOT / "scripts" / "solidcraft.sh"), command], env=env, capture_output=True, text=True, check=False)

    assert result.returncode == 0, result.stderr
    compose = REPO_ROOT / "docker"
    [line] = log.read_text(encoding="utf-8").splitlines()
    config_id, ran = line.split(" ", 1)
    assert ran == f"compose {files.replace('{}', str(compose))} {call}"
    # The id `make up` gives it too, or the two would keep recreating it.
    assert re.fullmatch(r"id=\d+-\d+", config_id)


# The relay with a stand-in browser. `page` runs it in a page whose screen
# matches these media queries, and in one whose editor never starts.
RELAY_HARNESS = """
const fs = require("node:fs"), vm = require("node:vm");
const source = fs.readFileSync(process.argv[1], "utf8"), T = "deerflow-solidcraft";
function page(media = [], runs = true, refuses = false) {
  const sent = [], asked = [], on = {};
  const parent = { postMessage: (message) => sent.push(message) };
  const solidcraft = {
    request: async (method, params) => {
      asked.push([method, params]);
      if (params.fail || (refuses && method === "ui.prefs")) throw new Error("no such file");
      return { ok: method };
    },
    execute: async (command, params) => { asked.push([command, params]); },
  };
  const window = runs ? { parent, solidcraft } : { parent };
  const matchMedia = (query) => ({ matches: media.includes(query) });
  vm.runInNewContext(source, { window, matchMedia, console: { warn() {} }, addEventListener: (type, handler) => { on[type] = handler; }, setTimeout, Date, Set, Error, String, Promise });
  return { sent, asked, on, ask: (data, from = parent) => on.message({ source: from, data }) };
}
const TOUCH = "(pointer: coarse)", PHONE = "(max-width: 600px), (max-height: 480px)";
(async () => {
  const mouse = page([PHONE]);
  await mouse.ask({ type: T, id: 1, method: "document.export" });
  await mouse.ask({ type: T, id: 2, method: "document.import", params: { fail: true } });
  await mouse.ask({ type: T, id: 3, method: "engine.execute", params: {} });
  await mouse.ask({ type: T, id: 4, method: "document.export" }, {});
  await mouse.ask({ type: "something-else", id: 5, method: "document.export" });
  await mouse.ask(null);
  const broken = page([], false);
  broken.on.DOMContentLoaded();
  broken.on.error({ error: new TypeError("Failed to fetch") });
  await broken.ask({ type: T, id: 6, method: "document.revision" });
  const screens = {};
  for (const [name, media, refuses] of [["phone", [TOUCH, PHONE]], ["tablet", [TOUCH]], ["refusing", [TOUCH, PHONE], true]]) {
    const touch = page(media, true, refuses);
    await Promise.all([touch.ask({ type: T, id: 7, method: "document.revision" }), touch.ask({ type: T, id: 8, method: "document.export" })]);
    screens[name] = { asked: touch.asked, sent: touch.sent };
  }
  process.stdout.write(JSON.stringify({ sent: mouse.sent, asked: mouse.asked, broken: broken.sent, screens }));
})();
"""


@pytest.fixture(scope="module")
def relayed() -> dict:
    if NODE is None:
        pytest.skip("node is required")
    result = subprocess.run([NODE, "-e", RELAY_HARNESS, str(REPO_ROOT / "docker" / "solidcraft" / "relay.js")], capture_output=True, text=True, check=False)
    assert result.returncode == 0, result.stderr
    return json.loads(result.stdout)


def test_the_relay_answers_only_the_page_around_it_and_only_document_methods(relayed: dict) -> None:
    assert relayed["asked"] == [["document.export", {}], ["document.import", {"fail": True}]]
    assert relayed["sent"] == [
        {"type": "deerflow-solidcraft", "id": 1, "result": {"ok": "document.export"}},
        {"type": "deerflow-solidcraft", "id": 2, "error": "no such file"},
        {"type": "deerflow-solidcraft", "id": 3, "error": "the editor takes no engine.execute"},
    ]
    assert relayed["broken"] == [{"type": "deerflow-solidcraft", "id": 6, "error": "Failed to fetch"}]


def test_a_touch_screen_gets_its_layout_once_before_the_first_answer(relayed: dict) -> None:
    answers = [["document.revision", {}], ["document.export", {}]]
    phone, tablet, refusing = (relayed["screens"][name] for name in ("phone", "tablet", "refusing"))
    assert phone["asked"] == [["ui.prefs", {"touchscreen_navigation": True, "ribbon_labels": False}], ["view.browser", {"visible": False}], *answers]
    assert tablet["asked"] == [["ui.prefs", {"touchscreen_navigation": True}], *answers]
    # A later editor that knows no such setting still opens and answers.
    assert refusing["sent"] == phone["sent"]
    assert [reply["id"] for reply in phone["sent"]] == [7, 8]
