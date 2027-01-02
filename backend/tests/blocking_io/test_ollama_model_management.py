"""Ollama downloads and deletions keep their file work off the loop (fork feature).

The routes read ``config.yaml``, the note beside it, the TLS trust store and the
sync script, and write the note. A download runs for minutes on the Gateway's one
loop, and ends in a handler that turns any exception into a failed download, so
``done`` and ``selectable`` are what show that nothing blocked.
"""

from __future__ import annotations

import asyncio
import json
from types import SimpleNamespace

import httpx
import pytest
from fastapi import FastAPI

from app.gateway import ollama_models as service
from app.gateway.routers import ollama_models as router
from deerflow.config.app_config import get_app_config, reset_app_config

CONFIG = """sandbox: {use: deerflow.sandbox.local:LocalSandboxProvider}
models:
  - {name: old, use: 'langchain_ollama:ChatOllama', model: 'old:latest', base_url: 'http://pc.test:11434'}
"""


@pytest.fixture
def gateway(tmp_path, monkeypatch):
    config = tmp_path / "config.yaml"
    config.write_text(CONFIG, encoding="utf-8")
    monkeypatch.setenv("DEER_FLOW_CONFIG_PATH", str(config))
    monkeypatch.setenv("DEER_FLOW_HOME", str(tmp_path / "home"))
    monkeypatch.setattr("deerflow.config.paths._paths", None)
    monkeypatch.delenv("OLLAMA_HOST", raising=False)
    reset_app_config()

    def handle(request: httpx.Request) -> httpx.Response:
        if request.url.host != "pc.test":
            return httpx.Response(200, json={"layers": [{"size": 2}]})
        if request.url.path == "/api/pull":
            lines = [{"status": "pulling a", "digest": "sha256:a", "total": 2, "completed": 2}, {"status": "success"}]
            return httpx.Response(200, content=b"".join(json.dumps(line).encode() + b"\n" for line in lines))
        return httpx.Response(200, json={"models": [{"name": "old:latest", "size": 1}, {"name": "new:latest", "size": 2}], "capabilities": ["tools"]})

    real_client = httpx.AsyncClient
    monkeypatch.setattr(service.httpx, "AsyncClient", lambda **kwargs: real_client(**{**kwargs, "transport": httpx.MockTransport(handle)}))
    app = FastAPI()

    @app.middleware("http")
    async def sign_in(request, call_next):
        request.state.user = SimpleNamespace(id="someone", system_role="admin")
        return await call_next(request)

    app.include_router(router.router)
    yield real_client(transport=httpx.ASGITransport(app=app), base_url="http://test")
    reset_app_config()


@pytest.mark.asyncio
async def test_a_download_and_a_deletion_keep_file_work_off_the_loop(gateway):
    async with gateway as client:
        checked = await client.post("/api/ollama/pulls/check", json={"name": "new"})
        assert checked.json()["size_bytes"] == 2
        assert (await client.post("/api/ollama/pulls", json={"name": "new"})).status_code == 202
        while (pull := (await client.get("/api/ollama/pulls")).json()["pull"])["status"] == "pulling":
            await asyncio.sleep(0.01)
        assert (pull["status"], pull["selectable"]) == ("done", True)

        assert (await client.post("/api/ollama/models/delete", json={"name": "old:latest"})).status_code == 204
        listed = (await client.get("/api/ollama/models")).json()
        assert {model["name"]: model["configured"] for model in listed["models"]} == {"new:latest": True, "old:latest": False}
    config = await asyncio.to_thread(get_app_config)
    assert [model.name for model in config.models] == ["new:latest"]
