"""Downloading and deleting Ollama models in Settings → Models (fork feature, roadmap item 49).

With login off every device that reaches the server is an admin, so the limits
are the protection and come first here: the name check, the registry list, the
size cap before and during the download, one download at a time. Daemon and
registry are stand-ins below the real HTTP client, which records every address
the Gateway asked.
"""

from __future__ import annotations

import asyncio
import importlib.util
import json
import threading
import time
from pathlib import Path
from types import SimpleNamespace

import httpx
import pytest
import yaml
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.gateway import ollama_models as service
from app.gateway.deps import get_config
from app.gateway.routers import models as models_router
from app.gateway.routers import ollama_models as router
from deerflow.config import ollama_config, pulled_ollama_models
from deerflow.config.app_config import get_app_config, reload_app_config, reset_app_config
from deerflow.config.ollama_config import OllamaConfig, effective_vram_gb, sizing_vram_gb
from deerflow.subagents.local_residency import VRAM_OVERHEAD_BYTES

GIB = 1024**3
REPO_ROOT = Path(__file__).resolve().parents[2]
DAEMON = "http://pc.test:11434"
CONFIG = """sandbox:
  use: deerflow.sandbox.local:LocalSandboxProvider
models:
  - name: cloud
    use: langchain_openai:ChatOpenAI
    model: cloud
  - name: qwen3:8b
    display_name: qwen3:8b (Ollama)
    use: langchain_ollama:ChatOllama
    model: qwen3:8b
    base_url: http://pc.test:11434
"""
SHOW = {
    "capabilities": ["tools", "thinking"],
    "parameters": "temperature   1",
    "model_info": {
        "general.architecture": "qwen3",
        "qwen3.context_length": 262_144,
        "qwen3.block_count": 36,
        "qwen3.attention.head_count_kv": 8,
        "qwen3.attention.key_length": 128,
        "qwen3.attention.value_length": 128,
    },
}


def manifest(*sizes: int) -> dict:
    return {"schemaVersion": 2, "config": {"digest": "sha256:c", "size": 0}, "layers": [{"digest": f"sha256:{index}", "size": size} for index, size in enumerate(sizes)]}


def layer(digest: str, total: int, completed: int = 0) -> dict:
    return {"status": f"pulling {digest}", "digest": f"sha256:{digest}", "total": total, "completed": completed}


class _PullStream(httpx.AsyncByteStream):
    """The daemon's progress lines. ``WAIT`` holds the stream until the test lets go."""

    WAIT = object()

    def __init__(self, world: World) -> None:
        self.world = world

    async def __aiter__(self):
        for line in self.world.pull:
            if line is self.WAIT:
                while not self.world.release.is_set():
                    await asyncio.sleep(0.005)
            elif isinstance(line, Exception):
                raise line
            else:
                yield line if isinstance(line, bytes) else json.dumps(line).encode() + b"\n"

    async def aclose(self) -> None:
        self.world.stream_closed.set()


class World:
    """The PC with Ollama, and the registry."""

    def __init__(self) -> None:
        self.role = "admin"
        self.on = True
        #: The name the Gateway reaches the daemon by.
        self.host = "pc.test"
        self.installed = [{"name": "qwen3:8b", "size": 5 * GIB}, {"name": "fr-bash-r1:latest", "size": GIB}]
        self.arrives = {"name": "gemma4:12b", "size": 8 * GIB}
        self.registry: httpx.Response | Exception = httpx.Response(200, json=manifest(8 * GIB))
        self.pull: list = [{"status": "pulling manifest"}, layer("a", 8 * GIB, 8 * GIB), {"status": "success"}]
        self.pull_status = 200
        self.delete_status: int | Exception = 200
        #: The daemon deletes even though its answer is not a clean one.
        self.deletes = False
        self.release, self.stream_closed = threading.Event(), threading.Event()
        self.asked: list[tuple[str, str]] = []
        self.sent: list[dict] = []

    def handle(self, request: httpx.Request) -> httpx.Response:
        self.asked.append((request.method, str(request.url)))
        if request.url.host != self.host:
            if isinstance(self.registry, Exception):
                raise self.registry
            return self.registry
        if not self.on:
            raise httpx.ConnectError("refused", request=request)
        if request.url.path == "/api/tags":
            return httpx.Response(200, json={"models": self.installed})
        body = json.loads(request.content)
        self.sent.append(body)
        if request.url.path == "/api/show":
            return httpx.Response(200, json=SHOW)
        if request.url.path == "/api/delete":
            if self.deletes:
                self.installed = [model for model in self.installed if model["name"] != body["model"]]
            if isinstance(self.delete_status, Exception):
                raise self.delete_status
            return httpx.Response(self.delete_status)
        assert request.url.path == "/api/pull"
        if self.pull_status != 200:
            return httpx.Response(self.pull_status, json={"error": "secret of the daemon"})
        if {"status": "success"} in self.pull:
            self.installed = [*self.installed, self.arrives]
        return httpx.Response(200, stream=_PullStream(self))

    @property
    def outbound(self) -> list[str]:
        """What left for anything but the daemon."""
        return [url for _, url in self.asked if not url.startswith(DAEMON)]


@pytest.fixture
def world(tmp_path, monkeypatch):
    """A Gateway with its real config loading and HTTP client, and a DeerFlow home of its own."""
    config = tmp_path / "config.yaml"
    config.write_text(CONFIG, encoding="utf-8")
    monkeypatch.setenv("DEER_FLOW_CONFIG_PATH", str(config))
    monkeypatch.setenv("DEER_FLOW_HOME", str(tmp_path / "home"))
    monkeypatch.setattr("deerflow.config.paths._paths", None)
    monkeypatch.delenv("OLLAMA_HOST", raising=False)
    reset_app_config()
    world = World()
    world.config, world.note = config, tmp_path / "home" / "ollama-models.json"
    real_client = httpx.AsyncClient
    monkeypatch.setattr(service.httpx, "AsyncClient", lambda **kwargs: real_client(**{**kwargs, "transport": httpx.MockTransport(world.handle)}))

    app = FastAPI()

    @app.middleware("http")
    async def sign_in(request, call_next):
        request.state.user = SimpleNamespace(id="someone", system_role=world.role)
        return await call_next(request)

    app.include_router(router.router)
    app.include_router(models_router.router)
    app.dependency_overrides[get_config] = get_app_config
    with TestClient(app) as client:
        world.client = client
        yield world
        world.release.set()
    reset_app_config()


def start(world: World, name: str = "gemma4:12b") -> httpx.Response:
    return world.client.post("/api/ollama/pulls", json={"name": name})


def check(world: World, name: str) -> httpx.Response:
    return world.client.post("/api/ollama/pulls/check", json={"name": name})


def state(world: World) -> dict:
    return world.client.get("/api/ollama/pulls").json()["pull"]


def reach(world: World, condition) -> dict:
    """The state once ``condition`` holds for it."""
    deadline = time.monotonic() + 10
    while not condition(current := state(world)):
        assert time.monotonic() < deadline, current
        time.sleep(0.005)
    return current


def finished(world: World) -> dict:
    return reach(world, lambda pull: pull["status"] != "pulling")


def offered(world: World) -> dict[str, dict]:
    return {model["name"]: model for model in world.client.get("/api/models").json()["models"]}


def detail(response: httpx.Response) -> tuple[int, str]:
    return response.status_code, response.json()["detail"]["code"]


# -- the limits ---------------------------------------------------------------


class TestTheName:
    @pytest.mark.parametrize(
        ("name", "full", "short"),
        [
            ("qwen3", "registry.ollama.ai/library/qwen3:latest", "qwen3:latest"),
            (" qwen3.8:27b-q4_K_M ", "registry.ollama.ai/library/qwen3.8:27b-q4_K_M", "qwen3.8:27b-q4_K_M"),
            ("someone/tune:v2", "registry.ollama.ai/someone/tune:v2", "someone/tune:v2"),
            ("registry.ollama.ai/qwen3", "registry.ollama.ai/library/qwen3:latest", "qwen3:latest"),
            ("Registry.Ollama.AI/library/qwen3:8b", "registry.ollama.ai/library/qwen3:8b", "qwen3:8b"),
            ("hf.co/bartowski/Qwen3-8B-GGUF:Q4_K_M", "hf.co/bartowski/Qwen3-8B-GGUF:Q4_K_M", "hf.co/bartowski/Qwen3-8B-GGUF:Q4_K_M"),
            ("localhost/a/b", "localhost/a/b:latest", "localhost/a/b:latest"),
            ("10.0.0.1:5000/a/b:c", "10.0.0.1:5000/a/b:c", "10.0.0.1:5000/a/b:c"),
        ],
    )
    def test_it_is_read_as_ollama_reads_it(self, name, full, short):
        ref = service.parse_model_name(name)
        assert (ref.full, ref.short) == (full, short)

    @pytest.mark.parametrize(
        "name",
        [
            "",
            "   ",
            "a" * 201,
            "https://registry.ollama.ai/library/qwen3",
            "http://pc/a/b",
            "a/b/c/d",
            "a//b",
            "/qwen3",
            "qwen3/",
            "qwen3:",
            "qwen3:8b:x",
            "..",
            "../qwen3",
            "a/../b",
            "hf.co/../../api/delete",
            "hf.co/a/..%2f..",
            ".",
            "./qwen3",
            "qwen3:..",
            "qwen3@sha256:abc",
            "user:pass@hf.co/a/b",
            "hf.co#/a/b",
            "hf.co?/a/b",
            "hf.co\\evil.test/a/b",
            "qwen3 8b",
            "qwen3\n",
            "qwen3:8b\nbase_url: http://evil.test",
            "qwen３",
            "-qwen3",
            "hf.co:99x/a/b",
            "[::1]/a/b",
        ],
    )
    def test_anything_else_is_refused_before_a_request(self, world, name):
        if name.strip() == "qwen3":  # Blank space around a pasted name is no part of it.
            assert service.parse_model_name(name).short == "qwen3:latest"
            return
        with pytest.raises(service.ModelRequestError) as refused:
            service.parse_model_name(name)
        assert (refused.value.status, refused.value.code) == (422, "invalid_name")
        for response in (check(world, name), start(world, name)):
            assert response.status_code == 422
        assert world.asked == []

    def test_a_specialist_is_refused_because_no_list_would_show_it(self, world):
        assert detail(check(world, "fr-x")) == (422, "specialist")
        assert detail(start(world, "FlowLang-4b")) == (422, "specialist")
        assert world.asked == []


class TestTheRegistry:
    def test_a_host_outside_the_list_is_named_and_never_asked(self, world):
        for name in ("hf.co/a/b", "pc.test:11434/a/b", "localhost/a/b", "169.254.169.254/a/b"):
            for response in (check(world, name), start(world, name)):
                assert detail(response) == (422, "registry_not_allowed")
                assert response.json()["detail"]["params"] == {"host": name.split("/")[0], "allowed": "registry.ollama.ai"}
        assert world.asked == []
        assert state(world) is None

    def test_only_the_manifest_of_the_checked_name_is_asked_for_over_https(self, world):
        assert check(world, "someone/tune:v2").status_code == 200
        assert world.asked == [("GET", "https://registry.ollama.ai/v2/someone/tune/manifests/v2")]

    def test_the_operator_can_add_a_host(self, world):
        world.config.write_text(CONFIG + "ollama:\n  pull_registries: [registry.ollama.ai, HF.co]\n", encoding="utf-8")
        assert check(world, "hf.co/a/b:c").status_code == 200
        assert world.outbound == ["https://hf.co/v2/a/b/manifests/c"]

    def test_a_redirect_is_not_followed(self, world):
        world.registry = httpx.Response(302, headers={"location": "http://169.254.169.254/"})
        assert check(world, "gemma4:12b").json()["size_bytes"] is None
        assert world.outbound == ["https://registry.ollama.ai/v2/library/gemma4/manifests/12b"]

    @pytest.mark.parametrize("host", ["https://hf.co", "hf.co/a", "", "a@b", "a..b", "-a", "*"])
    def test_a_setting_that_is_no_host_is_an_error_in_the_config(self, host):
        with pytest.raises(ValueError, match="registry host"):
            OllamaConfig(pull_registries=[host])


class TestTheSizeCap:
    def test_a_model_over_the_cap_is_refused_from_its_manifest(self, world):
        world.registry = httpx.Response(200, json=manifest(50 * GIB, 31 * GIB))
        response = check(world, "gemma4:12b")
        assert response.status_code == 200
        assert (response.json()["size_bytes"], response.json()["over_limit"], response.json()["limit_bytes"]) == (81 * GIB, True, 80 * GIB)
        # The browser's check is a convenience; the start checks again by itself.
        response = start(world)
        assert detail(response) == (422, "over_limit")
        assert response.json()["detail"]["params"] == {"size_bytes": 81 * GIB, "limit_bytes": 80 * GIB}
        assert world.sent == []
        assert state(world) is None

    def test_the_cap_is_the_operators(self, world):
        world.config.write_text(CONFIG + "ollama:\n  pull_max_gb: 7.5\n", encoding="utf-8")
        assert detail(start(world)) == (422, "over_limit")

    @pytest.mark.parametrize("registry", [httpx.Response(200, json=manifest(GIB)), httpx.Response(500)], ids=["a manifest that lies", "no manifest"])
    def test_a_download_that_grows_past_the_cap_is_stopped(self, world, registry):
        world.registry = registry
        world.pull = [layer("a", 50 * GIB, GIB), layer("a", 50 * GIB, 2 * GIB), layer("b", 31 * GIB), _PullStream.WAIT, {"status": "success"}]
        assert start(world).status_code == 202
        pull = finished(world)
        assert (pull["status"], pull["reason"], pull["selectable"]) == ("refused", "over_limit", False)
        # Ollama stops when nobody reads the stream any more.
        assert world.stream_closed.wait(5)
        assert not world.release.is_set()

    def test_a_layer_without_a_total_counts_by_what_has_arrived(self, world):
        world.pull = [{"status": "pulling a", "digest": "sha256:a", "completed": 81 * GIB}, _PullStream.WAIT]
        start(world)
        assert finished(world)["reason"] == "over_limit"

    @pytest.mark.parametrize(
        "answer",
        [
            httpx.ConnectError("no route"),
            httpx.Response(401),
            httpx.Response(200, text="<html>"),
            httpx.Response(200, json=[]),
            httpx.Response(200, json={"layers": []}),
            httpx.Response(200, json={"layers": [{"size": "8"}]}),
            httpx.Response(200, json={"layers": [{"size": -1}]}),
            httpx.Response(200, json={"layers": [{"size": True}]}),
            httpx.Response(200, content=b'{"layers": [{"size": 1}], "x": "' + b"a" * service.MAX_MANIFEST_BYTES + b'"}'),
        ],
        ids=["offline", "refused", "html", "a list", "no layers", "text", "negative", "bool", "too large"],
    )
    def test_an_answer_without_a_size_is_unknown_and_not_zero(self, world, answer):
        world.registry = answer
        body = check(world, "gemma4:12b").json()
        assert (body["size_bytes"], body["fit"], body["over_limit"]) == (None, "unknown", False)

    def test_a_model_the_registry_does_not_have(self, world):
        world.registry = httpx.Response(404)
        assert detail(check(world, "gemma4:12c")) == (404, "not_found")
        assert detail(start(world, "gemma4:12c")) == (404, "not_found")
        assert world.sent == []


class TestOneAtATime:
    def test_a_second_download_is_refused_while_one_runs(self, world):
        world.pull = [layer("a", 8 * GIB, GIB), _PullStream.WAIT, {"status": "success"}]
        assert start(world).status_code == 202
        reach(world, lambda pull: pull["completed_bytes"] == GIB)
        asked = len(world.asked)
        assert detail(start(world, "qwen3.8:27b")) == (409, "busy")
        # The download that runs may not lose what it is writing either.
        world.installed = [*world.installed, world.arrives]
        response = world.client.post("/api/ollama/models/delete", json={"name": "gemma4:12b"})
        assert detail(response) == (409, "busy")
        assert [entry for entry in world.asked[asked:] if entry[0] != "GET"] == []
        world.release.set()
        assert finished(world)["status"] == "done"
        world.release.clear()
        assert start(world, "qwen3.8:27b").status_code == 202

    def test_two_requests_at_once_start_one_download(self, world, monkeypatch):
        # Both are past the door before either has asked the registry.
        manager = service.OllamaModelManager()
        world.pull = [_PullStream.WAIT]

        async def both():
            results = await asyncio.gather(manager.start("gemma4:12b"), manager.start("qwen3.8:27b"), return_exceptions=True)
            await manager.cancel()
            return results

        first, second = asyncio.run(both())
        assert first.name == "gemma4:12b"
        assert isinstance(second, service.ModelRequestError) and second.code == "busy"
        # Stopped in the same breath, and it still says that it ended.
        assert manager.pull.status == "cancelled"
        assert [body["model"] for body in world.sent] in ([], ["registry.ollama.ai/library/gemma4:12b"])


class TestWhoMay:
    CALLS = [
        ("GET", "/api/ollama/pulls", None),
        ("DELETE", "/api/ollama/pulls", None),
        ("POST", "/api/ollama/pulls", {"name": "gemma4:12b"}),
        ("POST", "/api/ollama/pulls/check", {"name": "gemma4:12b"}),
        ("POST", "/api/ollama/models/delete", {"name": "qwen3:8b"}),
    ]

    @pytest.mark.parametrize(("method", "path", "body"), CALLS)
    def test_nobody_but_an_admin_and_no_request_leaves(self, world, method, path, body):
        world.role = "user"
        assert world.client.request(method, path, json=body).status_code == 403
        assert world.asked == []

    @pytest.mark.parametrize(("method", "path", "body"), CALLS)
    def test_the_operator_can_switch_it_off(self, world, method, path, body):
        world.config.write_text(CONFIG + "ollama:\n  manage_models: false\n", encoding="utf-8")
        assert detail(world.client.request(method, path, json=body)) == (403, "managing_off")
        assert world.asked == []
        assert world.client.get("/api/ollama/models").json()["can_manage"] is False

    @pytest.mark.parametrize("path", ["/api/ollama/pulls", "/api/ollama/models/delete"])
    def test_another_website_cannot_send_it_from_a_browser(self, world, path):
        # With login off there is no CSRF token. A page of another origin can post
        # text/plain without asking first, and JSON only after a CORS preflight.
        response = world.client.post(path, content=b'{"name": "qwen3:8b"}', headers={"content-type": "text/plain"})
        assert response.status_code == 422
        assert world.asked == []


# -- the download -------------------------------------------------------------


class TestTheDownload:
    def test_the_daemon_gets_the_checked_name_with_its_registry_and_nothing_else(self, world):
        start(world, "gemma4:12b")
        finished(world)
        # In full, so that Ollama cannot read another registry out of it. Never
        # `insecure`, which lets Ollama fall back to http.
        assert world.sent[0] == {"model": "registry.ollama.ai/library/gemma4:12b", "stream": True}
        assert world.outbound == ["https://registry.ollama.ai/v2/library/gemma4/manifests/12b"]

    def test_progress_is_the_sum_over_the_layers(self, world):
        world.registry = httpx.Response(200, json=manifest(6 * GIB, 2 * GIB))
        world.pull = [{"status": "pulling manifest"}, layer("a", 6 * GIB, 6 * GIB), layer("b", 2 * GIB, GIB), layer("b", 2 * GIB, GIB), _PullStream.WAIT, {"status": "verifying sha256 digest"}, {"status": "success"}]
        body = start(world).json()["pull"]
        assert (body["name"], body["status"], body["total_bytes"]) == ("gemma4:12b", "pulling", 8 * GIB)
        pull = reach(world, lambda pull: pull["completed_bytes"] == 7 * GIB)
        assert (pull["phase"], pull["total_bytes"]) == ("downloading", 8 * GIB)
        world.release.set()
        assert finished(world)["status"] == "done"

    def test_without_a_manifest_the_total_is_what_the_daemon_has_named(self, world):
        world.registry = httpx.Response(500)
        world.pull = [layer("a", 6 * GIB, GIB), _PullStream.WAIT]
        assert start(world).json()["pull"]["total_bytes"] is None
        assert reach(world, lambda pull: pull["completed_bytes"] == GIB)["total_bytes"] == 6 * GIB

    @pytest.mark.parametrize(
        ("line", "reason"),
        [
            ({"error": "pull model manifest: file does not exist"}, "not_found"),
            ({"error": "write /home/pc/.ollama/x: no space left on device"}, "disk_full"),
            ({"error": "pull model manifest: 412: requires a newer version of Ollama"}, "ollama_outdated"),
            ({"error": "secret of the daemon"}, "daemon_error"),
            (b"not json\n", "daemon_error"),
            (b"a" * (service.MAX_LINE_BYTES + 1), "daemon_error"),
            (httpx.ReadTimeout("quiet"), "stalled"),
            (httpx.ReadError("gone"), "connection_lost"),
            # The stream ends and nobody said that it succeeded.
            ({"status": "pulling manifest"}, "connection_lost"),
        ],
        ids=["no such model", "disk", "old", "other", "garbage", "endless line", "quiet", "gone", "cut short"],
    )
    def test_a_failure_says_which_kind_and_not_what_the_daemon_wrote(self, world, line, reason):
        world.pull = [layer("a", 8 * GIB, GIB), line]
        start(world)
        pull = finished(world)
        assert (pull["status"], pull["reason"], pull["selectable"]) == ("failed", reason, False)
        assert "secret" not in json.dumps(pull) and "/home/pc" not in json.dumps(pull)
        assert "gemma4:12b" not in offered(world)

    def test_a_refusal_of_the_daemon(self, world):
        world.pull_status = 500
        start(world)
        assert finished(world)["reason"] == "daemon_error"

    def test_a_daemon_that_is_off(self, world):
        world.on = False
        assert detail(start(world)) == (503, "unreachable")
        assert detail(world.client.post("/api/ollama/models/delete", json={"name": "qwen3:8b"})) == (503, "unreachable")
        assert state(world) is None

    def test_cancel_closes_the_stream_and_a_new_download_can_start(self, world):
        world.pull = [layer("a", 8 * GIB, GIB), _PullStream.WAIT, {"status": "success"}]
        start(world)
        reach(world, lambda pull: pull["completed_bytes"] == GIB)
        assert world.client.delete("/api/ollama/pulls").json()["pull"]["status"] == "cancelled"
        assert world.stream_closed.is_set()
        assert "gemma4:12b" not in offered(world)
        assert start(world).status_code == 202

    def test_cancel_with_nothing_running_changes_nothing(self, world):
        assert world.client.delete("/api/ollama/pulls").json() == {"pull": None}

    def test_the_gateways_exit_ends_it(self, world):
        world.pull = [_PullStream.WAIT]

        async def run():
            manager = service.OllamaModelManager()
            await manager.start("gemma4:12b")
            while not world.sent:
                await asyncio.sleep(0.005)
            manager.stop()
            while manager.pull.status == "pulling":
                await asyncio.sleep(0.005)
            return manager.pull

        assert asyncio.run(run()).status == "cancelled"
        assert world.stream_closed.is_set()


class TestTheFit:
    @pytest.mark.parametrize(
        ("gib", "fit"),
        [(18.5, "fits"), (18.6, "tight"), (22.5, "tight"), (22.6, "too_large"), (70, "too_large")],
    )
    def test_it_is_estimated_from_the_size_and_the_gpu_memory(self, world, gib, fit):
        world.config.write_text(CONFIG + "ollama:\n  vram_gb: 24\n", encoding="utf-8")
        world.registry = httpx.Response(200, json=manifest(int(gib * GIB)))
        assert check(world, "gemma4:12b").json()["fit"] == fit
        # A statement, not a refusal: Ollama runs the rest on the CPU.
        assert start(world).json()["pull"]["fit"] == fit

    def test_without_a_budget_nothing_is_claimed(self, world):
        assert check(world, "gemma4:12b").json()["fit"] == "unknown"


# -- the model afterwards -----------------------------------------------------


def _sync_script():
    spec = importlib.util.spec_from_file_location("sync_for_management", REPO_ROOT / "scripts" / "sync-ollama-models.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _launch(world: World, monkeypatch, *args: str, gpu_gb: float | None = None) -> dict[str, dict]:
    """Run the launch sync against the same daemon; return the entries it left in config.yaml."""
    sync = _sync_script()
    monkeypatch.setattr(sync, "_load_vram_detector", lambda: lambda: (gpu_gb, "nvidia-smi") if gpu_gb else None)
    monkeypatch.setattr(sync, "container_ollama_warning", lambda base_url: None)
    monkeypatch.setattr(sync, "fetch_tags", lambda host, timeout=2.0: [dict(model) for model in world.installed] if world.on else None)
    monkeypatch.setattr(sync, "fetch_show", lambda host, name, timeout=5.0: SHOW)
    monkeypatch.setattr(sync.sys, "argv", ["sync", "--config", str(world.config), *(args or ("--host", DAEMON))])
    assert sync.main() == 0
    return {model["name"]: model for model in yaml.safe_load(world.config.read_text(encoding="utf-8"))["models"]}


class TestAfterwards:
    SETTINGS = "ollama:\n  vram_gb: 24\n  kv_cache_type: q8_0\n  num_parallel: 2\n  keep_alive: 30m\n  keep_alive_overrides:\n    gemma4:12b: 1h\n"

    @pytest.mark.parametrize("settings", ["", SETTINGS, "ollama:\n  vendor_settings: false\n"], ids=["bare", "everything", "no vendor settings"])
    def test_the_model_is_offered_at_once_with_the_entry_the_launch_sync_writes(self, world, monkeypatch, settings):
        world.config.write_text(CONFIG + settings, encoding="utf-8")
        assert "gemma4:12b" not in offered(world)
        start(world)
        pull = finished(world)
        assert (pull["status"], pull["selectable"]) == ("done", True)
        model = offered(world)["gemma4:12b"]
        assert model["size_bytes"] == 8 * GIB
        listed = world.client.get("/api/ollama/models").json()["models"]
        assert {entry["name"]: entry["configured"] for entry in listed}["gemma4:12b"] is True

        noted = json.loads(world.note.read_text(encoding="utf-8"))["entries"]["gemma4:12b"]
        written = _launch(world, monkeypatch)["gemma4:12b"]
        assert noted == written
        assert model["context_window"] == written["context_window"] == written["num_ctx"]

    def test_in_docker_it_gets_the_window_of_the_card_the_launch_detected(self, world, monkeypatch):
        # The sync runs on the PC, asks localhost and sees the card. The Gateway
        # runs in a container there and sees neither.
        world.host = "host.docker.internal"
        world.config.write_text(CONFIG.replace("pc.test", world.host), encoding="utf-8")
        _launch(world, monkeypatch, "--container", gpu_gb=24)
        assert check(world, "gemma4:12b").json()["fit"] == "fits"
        start(world)
        assert finished(world)["selectable"] is True
        noted = json.loads(world.note.read_text(encoding="utf-8"))["entries"]["gemma4:12b"]
        assert noted["num_ctx"] > 32_768
        assert noted == _launch(world, monkeypatch, "--container", gpu_gb=24)["gemma4:12b"]
        # Detected is not configured: nothing but the sizes may follow from it.
        assert effective_vram_gb(get_app_config().ollama.vram_gb) is None
        # 0 in the configuration is the operator's word, and a card that is gone is gone.
        assert sizing_vram_gb(0) == 0
        _launch(world, monkeypatch, "--container")
        assert sizing_vram_gb(None) is None

    def test_from_the_next_launch_on_config_yaml_is_the_only_place(self, world, monkeypatch):
        start(world)
        finished(world)
        _launch(world, monkeypatch)
        assert not world.note.exists()
        assert set(offered(world)) == {"cloud", "qwen3:8b", "gemma4:12b"}
        # Removed by hand since: nothing of the download may bring it back.
        world.installed = world.installed[:1]
        _launch(world, monkeypatch)
        assert "gemma4:12b" not in offered(world)

    def test_a_launch_while_the_pc_is_off_keeps_the_model(self, world, monkeypatch):
        start(world)
        finished(world)
        world.on = False
        _launch(world, monkeypatch)
        assert "gemma4:12b" in offered(world)

    def test_a_rebuilt_config_and_a_pc_that_is_off_still_read_as_ollama_in_use(self, world, monkeypatch):
        rebuilt = CONFIG[: CONFIG.index("  - name: qwen3:8b")]
        _launch(world, monkeypatch, "--host", DAEMON, "--dry-run")
        world.config.write_text(rebuilt, encoding="utf-8")
        assert world.client.get("/api/ollama/models").json()["in_use"] is False
        _launch(world, monkeypatch)
        world.on = False
        world.config.write_text(rebuilt, encoding="utf-8")
        _launch(world, monkeypatch)
        listed = world.client.get("/api/ollama/models").json()
        assert (listed["in_use"], listed["reachable"]) == (True, False)
        # It is on again, and the address is known without an entry.
        world.on = True
        assert world.client.get("/api/ollama/models").json()["reachable"] is True

    def test_an_entry_in_config_yaml_wins_over_the_note(self, world):
        start(world)
        finished(world)
        world.config.write_text(CONFIG + "  - {name: 'gemma4:12b', use: 'langchain_ollama:ChatOllama', model: 'gemma4:12b', context_window: 4096}\n", encoding="utf-8")
        assert offered(world)["gemma4:12b"]["context_window"] == 4096

    def test_without_the_sync_script_the_download_counts_and_the_entry_waits(self, world, monkeypatch, tmp_path):
        monkeypatch.setattr(service, "SYNC_SCRIPT", tmp_path / "gone.py")
        start(world)
        pull = finished(world)
        assert (pull["status"], pull["selectable"]) == ("done", False)
        assert "gemma4:12b" not in offered(world)

    def test_a_reload_by_hand_shows_it_too(self, world):
        start(world)
        finished(world)
        assert reload_app_config().get_model_config("gemma4:12b") is not None

    @pytest.mark.parametrize(
        "content",
        [
            "not json",
            "[]",
            '{"entries": [], "deleted": ["qwen3:8b"]}',
            '{"deleted": {"qwen3:8b": 1}}',
            '{"entries": {"x": {"name": "x", "model": "x", "use": "os:system"}}}',
            '{"entries": {"x": {"name": "y", "model": "x", "use": "langchain_ollama:ChatOllama"}}}',
            '{"entries": {"x": 1}}',
        ],
        ids=["text", "list", "wrong types", "no address", "another class", "another name", "number"],
    )
    def test_a_damaged_note_changes_nothing(self, world, content):
        world.note.parent.mkdir(parents=True, exist_ok=True)
        world.note.write_text(content, encoding="utf-8")
        assert list(offered(world)) == ["cloud", "qwen3:8b"]

    def test_a_run_that_reads_the_config_keeps_its_own_snapshot(self, world):
        before = get_app_config()
        start(world)
        finished(world)
        assert before.get_model_config("gemma4:12b") is None
        assert get_app_config() is get_app_config()


class TestDelete:
    def _delete(self, world: World, name: str) -> httpx.Response:
        return world.client.post("/api/ollama/models/delete", json={"name": name})

    def test_it_leaves_ollama_and_every_list(self, world):
        assert "qwen3:8b" in offered(world)
        assert self._delete(world, "qwen3:8b").status_code == 204
        assert ("DELETE", f"{DAEMON}/api/delete") in world.asked
        assert world.sent == [{"model": "qwen3:8b"}]
        assert list(offered(world)) == ["cloud"]
        # The hidden entry was the only place that named the daemon.
        listed = world.client.get("/api/ollama/models").json()
        assert (listed["in_use"], listed["reachable"]) == (True, True)
        assert world.outbound == []

    def test_only_what_ollama_lists_can_be_deleted(self, world):
        for name in ("gemma4:12b", "qwen3", "QWEN3:8b", "../x"):
            assert detail(self._delete(world, name)) == (404, "not_installed")
        assert world.sent == []
        assert "qwen3:8b" in offered(world)

    def test_a_specialist_stays(self, world):
        assert detail(self._delete(world, "fr-bash-r1:latest")) == (422, "specialist")
        assert world.sent == []

    def test_gone_already_counts_as_deleted(self, world):
        world.delete_status = 404
        assert self._delete(world, "qwen3:8b").status_code == 204
        assert "qwen3:8b" not in offered(world)

    def test_an_answer_that_got_lost_counts_when_the_model_is_gone(self, world):
        world.delete_status = httpx.ReadTimeout("late")
        world.deletes = True
        assert self._delete(world, "qwen3:8b").status_code == 204
        assert "qwen3:8b" not in offered(world)

    def test_a_second_try_ends_the_entry_of_a_model_that_is_gone(self, world):
        # The daemon finished after the first try had given up.
        world.delete_status = httpx.ReadTimeout("late")
        assert detail(self._delete(world, "qwen3:8b")) == (502, "daemon_error")
        world.installed = world.installed[1:]
        assert self._delete(world, "qwen3:8b").status_code == 204
        assert list(offered(world)) == ["cloud"]
        assert detail(self._delete(world, "qwen3:8b")) == (404, "not_installed")

    def test_a_refusal_leaves_the_lists_alone(self, world):
        world.delete_status = 500
        assert detail(self._delete(world, "qwen3:8b")) == (502, "daemon_error")
        assert "qwen3:8b" in offered(world)

    def test_the_entry_comes_back_with_a_new_download_or_the_next_launch(self, world, monkeypatch):
        self._delete(world, "qwen3:8b")
        world.arrives = {"name": "qwen3:8b", "size": 5 * GIB}
        world.installed = world.installed[1:]
        start(world, "qwen3:8b")
        assert finished(world)["selectable"] is True
        assert "qwen3:8b" in offered(world)
        # Pulled again on the PC itself: the launch finds config.yaml as it
        # should be and writes nothing, and the model is offered all the same.
        _launch(world, monkeypatch)
        self._delete(world, "qwen3:8b")
        assert "qwen3:8b" not in offered(world)
        before = world.config.read_text(encoding="utf-8")
        _launch(world, monkeypatch)
        assert world.config.read_text(encoding="utf-8") == before
        assert "qwen3:8b" in offered(world)

    def test_a_downloaded_model_can_be_deleted_before_the_next_launch(self, world):
        start(world)
        finished(world)
        self._delete(world, "qwen3:8b")
        assert state(world)["status"] == "done"
        assert self._delete(world, "gemma4:12b").status_code == 204
        assert list(offered(world)) == ["cloud"]
        # "Downloaded and can be selected" is over.
        assert state(world) is None


# -- what holds it together ---------------------------------------------------


def test_the_image_carries_the_script_that_writes_the_entry():
    # `scripts/` stays out of the build context, so both lines are needed. Without
    # them the download works and the model waits for the next launch.
    dockerfile = (REPO_ROOT / "backend" / "Dockerfile").read_text(encoding="utf-8")
    runtime = dockerfile[dockerfile.index("# ── Stage 3: Runtime") :]
    assert "COPY scripts/sync-ollama-models.py ./scripts/sync-ollama-models.py" in runtime
    ignored = (REPO_ROOT / ".dockerignore").read_text(encoding="utf-8").splitlines()
    assert ignored.index("!scripts/sync-ollama-models.py") > ignored.index("scripts/*")
    assert service.SYNC_SCRIPT == REPO_ROOT / "scripts" / "sync-ollama-models.py"


def test_the_script_and_the_gateway_agree_on_the_note_and_the_reserve():
    sync = _sync_script()
    assert sync.SETTINGS_MODELS_FILENAME == pulled_ollama_models.PULLED_MODELS_FILENAME
    assert sync.DETECTED_GPU_FILENAME == ollama_config.DETECTED_GPU_FILENAME
    assert sync.LAST_DAEMON_FILENAME == ollama_config.LAST_DAEMON_FILENAME
    assert sync.VRAM_OVERHEAD_BYTES == VRAM_OVERHEAD_BYTES


def test_no_agent_can_reach_it():
    """An operator sets the limits, not the agent: neither a tool nor a token scope names it."""
    for folder in ("backend/packages/harness/deerflow/tools", "backend/packages/harness/deerflow/agents"):
        for path in (REPO_ROOT / folder).rglob("*.py"):
            assert "ollama/pulls" not in path.read_text(encoding="utf-8"), path
