"""`GET /api/ollama/models`: what the local daemon holds, for Settings → Models (FORK.md §1).

The launch sync writes no model entry for a specialist, so this list is the only
place the owner sees that the tunes are installed.
"""

from __future__ import annotations

from types import SimpleNamespace

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.gateway import ollama_models as service
from app.gateway.routers import ollama_models
from deerflow.config.app_config import AppConfig

TAGS = {
    "models": [
        {"name": "qwen3:8b", "size": 5_200_000_000},
        {"name": "fr-hetzner-bash-r1:latest", "size": 2_500_000_000},
        {"name": "my-tune:latest"},
        {"name": "flowlang-4b-v7:latest", "size": "large"},
        {"size": 1},
        "not a model",
    ]
}

CLOUD = {"name": "cloud", "model": "cloud", "use": "langchain_openai:ChatOpenAI", "base_url": "https://api.test/v1"}
# Asked when no entry and no OLLAMA_HOST names a daemon that answers.
USUAL = ["http://host.docker.internal:11434/api/tags", "http://localhost:11434/api/tags"]


def _model(name: str, **extra) -> dict:
    return {"name": name, "model": name, "use": "langchain_ollama:ChatOllama", "base_url": "http://pc.test:11434", **extra}


@pytest.fixture
def daemon(monkeypatch, tmp_path):
    """A Gateway with the real HTTP client over a stand-in daemon.

    ``answer`` maps a host to its response; any other host refuses the connection.
    """
    monkeypatch.delenv("OLLAMA_HOST", raising=False)
    monkeypatch.setattr("deerflow.config.paths._paths", None)
    monkeypatch.setenv("DEER_FLOW_HOME", str(tmp_path))
    state = SimpleNamespace(role="admin", models=[_model("qwen3:8b")], ollama={}, answer={"pc.test": httpx.Response(200, json=TAGS)}, asked=[])

    def handle(request: httpx.Request) -> httpx.Response:
        state.asked.append(str(request.url))
        if request.url.host not in state.answer:
            raise httpx.ConnectError("refused", request=request)
        return state.answer[request.url.host]

    real_client = httpx.AsyncClient
    monkeypatch.setattr(service.httpx, "AsyncClient", lambda **kwargs: real_client(**{**kwargs, "transport": httpx.MockTransport(handle)}))
    monkeypatch.setattr(ollama_models, "get_app_config", lambda: AppConfig.model_validate({"sandbox": {"use": "test"}, "models": state.models, "ollama": state.ollama}))

    app = FastAPI()

    @app.middleware("http")
    async def sign_in(request, call_next):
        request.state.user = SimpleNamespace(id="someone", system_role=state.role)
        return await call_next(request)

    app.include_router(ollama_models.router)
    with TestClient(app) as client:
        state.get = lambda: client.get("/api/ollama/models")
        yield state


def test_only_an_admin_gets_the_list_and_nobody_else_causes_a_request(daemon):
    daemon.role = "user"
    assert daemon.get().status_code == 403
    assert daemon.asked == []


def test_each_model_carries_its_size_and_whether_it_is_a_specialist_or_configured(daemon):
    daemon.models = [_model("qwen3:8b"), _model("my-tune"), {"name": "fr-hetzner-bash-r1:latest", "model": "fr-hetzner-bash-r1:latest", "use": "langchain_openai:ChatOpenAI"}]
    daemon.ollama = {"specialist_patterns": ["my-*"]}
    response = daemon.get()
    assert response.status_code == 200
    assert response.json() == {
        "in_use": True,
        "reachable": True,
        "can_manage": True,
        "models": [
            {"name": "flowlang-4b-v7:latest", "size_bytes": None, "specialist": True, "configured": False},
            # The same id on another provider's entry is not this model.
            {"name": "fr-hetzner-bash-r1:latest", "size_bytes": 2_500_000_000, "specialist": True, "configured": False},
            # An entry without a tag means `:latest`, as it does for Ollama.
            {"name": "my-tune:latest", "size_bytes": None, "specialist": True, "configured": True},
            {"name": "qwen3:8b", "size_bytes": 5_200_000_000, "specialist": False, "configured": True},
        ],
    }
    assert daemon.asked == ["http://pc.test:11434/api/tags"]


@pytest.mark.parametrize(
    "answer",
    [
        None,
        httpx.Response(500),
        httpx.Response(302, headers={"location": "http://elsewhere.test/"}),
        httpx.Response(200, text="<html>"),
        httpx.Response(200, json=[]),
        httpx.Response(200, json={"models": None}),
        httpx.Response(200, content=b'{"models": [], "x": "' + b"a" * service.MAX_RESPONSE_BYTES + b'"}'),
    ],
    ids=["refused", "error", "redirect", "not-json", "not-an-object", "no-list", "too-large"],
)
def test_a_daemon_that_does_not_answer_with_a_list_is_not_reachable(daemon, answer):
    # The PC that runs Ollama is often off; that is a state, not a failure.
    daemon.answer = {} if answer is None else {"pc.test": answer}
    response = daemon.get()
    assert response.status_code == 200
    assert response.json() == {"in_use": True, "reachable": False, "can_manage": True, "models": []}
    assert daemon.asked == ["http://pc.test:11434/api/tags", *USUAL]


def test_an_entry_with_a_dead_address_does_not_hide_the_daemon_the_others_use(daemon):
    # `make setup` writes localhost, which is the Gateway itself in a container;
    # the block of the sync stands below it, with the address that works.
    daemon.models = [_model("qwen3:32b", base_url="http://dead.test:11434"), _model("qwen3:8b"), _model("qwen3:4b"), _model("qwen3:14b", base_url=None)]
    body = daemon.get().json()
    assert body["reachable"] is True
    assert [model["name"] for model in body["models"] if model["configured"]] == ["qwen3:8b"]
    assert daemon.asked == ["http://dead.test:11434/api/tags", "http://pc.test:11434/api/tags"]


def test_without_an_ollama_entry_the_usual_addresses_are_tried(daemon, monkeypatch):
    # A server whose only installed models are specialists has no entry to read an address from.
    daemon.models = [CLOUD]
    daemon.answer = {"localhost": httpx.Response(200, json=TAGS)}
    assert daemon.get().json()["reachable"] is True
    assert daemon.asked == USUAL

    daemon.asked.clear()
    daemon.answer = {"gpu.test": httpx.Response(200, json=TAGS)}
    monkeypatch.setenv("OLLAMA_HOST", "gpu.test:11434")
    assert daemon.get().json()["reachable"] is True
    assert daemon.asked == ["http://gpu.test:11434/api/tags"]


def test_an_install_without_ollama_is_told_apart_from_a_daemon_that_is_off(daemon, monkeypatch):
    # Settings says that Ollama does not answer only where somebody uses it.
    daemon.models, daemon.answer = [CLOUD], {}
    assert daemon.get().json() == {"in_use": False, "reachable": False, "can_manage": True, "models": []}
    monkeypatch.setenv("OLLAMA_HOST", "gpu.test:11434")
    assert daemon.get().json() == {"in_use": True, "reachable": False, "can_manage": True, "models": []}


def test_a_daemon_the_launch_sync_found_before_is_in_use(daemon, tmp_path, monkeypatch):
    """The PC was off when config.yaml was rebuilt: no entry and no OLLAMA_HOST names Ollama."""
    daemon.models = [CLOUD]
    (tmp_path / "ollama-daemon.json").write_text('{"base_url": "http://pc.test:11434"}', encoding="utf-8")
    assert daemon.get().json()["reachable"] is True
    assert daemon.asked == ["http://pc.test:11434/api/tags"]
    daemon.answer = {}
    assert daemon.get().json() == {"in_use": True, "reachable": False, "can_manage": True, "models": []}
    # OLLAMA_HOST is the operator's word, and the note can name the PC Ollama was on before.
    monkeypatch.setenv("OLLAMA_HOST", "gpu.test:11434")
    daemon.asked.clear()
    daemon.get()
    assert daemon.asked == ["http://gpu.test:11434/api/tags", "http://pc.test:11434/api/tags"]
    monkeypatch.delenv("OLLAMA_HOST")
    (tmp_path / "ollama-daemon.json").write_text('{"base_url": 5}', encoding="utf-8")
    assert daemon.get().json()["in_use"] is False
