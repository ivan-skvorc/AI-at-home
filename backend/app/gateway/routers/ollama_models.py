"""Settings → Models: the local Ollama daemon's models (fork feature, FORK.md §1).

The list shows what is installed, the specialists included, which the launch sync
gives no model entry. Read live: the daemon is the only place that knows. The other
routes download and delete; what bounds them is in ``app/gateway/ollama_models.py``.
"""

from __future__ import annotations

import asyncio
from collections.abc import Awaitable
from typing import Annotated

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, StringConstraints

from app.gateway.deps import require_admin_user
from app.gateway.ollama_models import (
    MAX_NAME_LENGTH,
    Fit,
    ModelRequestError,
    OllamaModelManager,
    Pull,
    daemon_addresses,
    list_installed,
    size_of,
)
from deerflow.config import get_app_config
from deerflow.models.local import is_ollama_model, is_specialist, tagged_name
from deerflow.utils.file_io import await_drained

router = APIRouter(prefix="/api/ollama", tags=["ollama"])


class OllamaInstalledModel(BaseModel):
    name: str
    #: The weights on disk, as Ollama reports them.
    size_bytes: int | None = None
    #: Tuned for one fixed prompt, so the launch sync writes no entry for it.
    specialist: bool
    #: An Ollama entry in the model list names it.
    configured: bool


class OllamaModelsResponse(BaseModel):
    #: An Ollama entry or ``OLLAMA_HOST`` exists. Without either, a daemon that
    #: does not answer is no news: this install does not use Ollama.
    in_use: bool
    #: False when no daemon answered with a list; ``models`` is then empty.
    reachable: bool
    #: ``ollama.manage_models``: the routes below answer.
    can_manage: bool
    models: list[OllamaInstalledModel]


class ModelNameRequest(BaseModel):
    name: Annotated[str, StringConstraints(min_length=1, max_length=MAX_NAME_LENGTH)]


class ModelCheckResponse(BaseModel):
    name: str
    #: Null when the registry did not say how large the model is.
    size_bytes: int | None
    #: An estimate from the size; ``unknown`` without a size or a GPU memory setting.
    fit: Fit
    limit_bytes: int
    over_limit: bool


class PullResponse(BaseModel):
    #: The download that runs, or how the last one ended. Null since the Gateway started.
    pull: Pull | None


@router.get("/models", response_model=OllamaModelsResponse, summary="List Installed Ollama Models")
async def list_ollama_models(request: Request) -> OllamaModelsResponse:
    """List what the local daemon holds, specialists included (admin only)."""
    await require_admin_user(request, detail="Only an admin can list the installed Ollama models.")
    config = await asyncio.to_thread(get_app_config)
    in_use, hosts = await asyncio.to_thread(daemon_addresses, config)
    answer = await list_installed(hosts)
    configured = {tagged_name(model.model) for model in config.models if is_ollama_model(model)}
    return OllamaModelsResponse(
        in_use=in_use,
        reachable=answer is not None,
        can_manage=config.ollama.manage_models,
        models=[
            OllamaInstalledModel(
                name=model["name"],
                size_bytes=size_of(model),
                specialist=is_specialist(model["name"], config.ollama.specialist_patterns),
                configured=tagged_name(model["name"]) in configured,
            )
            for model in sorted(answer[1] if answer else (), key=lambda model: model["name"])
        ],
    )


async def _manager(request: Request) -> OllamaModelManager:
    """Who may: an admin, while the operator allows it. First in every route below."""
    await require_admin_user(request, detail="Only an admin can download and delete Ollama models.")
    if not (await asyncio.to_thread(get_app_config)).ollama.manage_models:
        raise HTTPException(403, {"code": "managing_off", "message": "Downloading and deleting Ollama models is switched off (ollama.manage_models in config.yaml)."})
    state = request.app.state
    if getattr(state, "ollama_model_manager", None) is None:
        state.ollama_model_manager = OllamaModelManager()
    return state.ollama_model_manager


async def _answer[T](work: Awaitable[T]) -> T:
    try:
        return await work
    except ModelRequestError as exc:
        raise HTTPException(exc.status, {"code": exc.code, "message": exc.message, "params": exc.params}) from None


@router.post("/pulls/check", response_model=ModelCheckResponse, summary="Check an Ollama Model Before Downloading")
async def check_pull(request: Request, body: ModelNameRequest) -> ModelCheckResponse:
    """Say how large a model is and whether it fits the GPU. Downloads nothing."""
    manager = await _manager(request)
    check = await _answer(manager.check(body.name))
    return ModelCheckResponse(name=check.name, size_bytes=check.size_bytes, fit=check.fit, limit_bytes=check.limit_bytes, over_limit=check.over_limit)


@router.post("/pulls", response_model=PullResponse, status_code=202, summary="Download an Ollama Model")
async def start_pull(request: Request, body: ModelNameRequest) -> PullResponse:
    """Have the daemon download a model. One runs at a time; follow it with ``GET``."""
    manager = await _manager(request)
    return PullResponse(pull=await _answer(manager.start(body.name)))


@router.get("/pulls", response_model=PullResponse, summary="Get the Ollama Download")
async def get_pull(request: Request) -> PullResponse:
    return PullResponse(pull=(await _manager(request)).pull)


@router.delete("/pulls", response_model=PullResponse, summary="Cancel the Ollama Download")
async def cancel_pull(request: Request) -> PullResponse:
    """Stop the download. What has arrived stays with Ollama, and the next try goes on from there."""
    return PullResponse(pull=await (await _manager(request)).cancel())


@router.post("/models/delete", status_code=204, response_class=Response, summary="Delete an Ollama Model")
async def delete_ollama_model(request: Request, body: ModelNameRequest) -> None:
    """Delete an installed model from Ollama. The name is in the body because it can hold ``/`` and ``:``."""
    manager = await _manager(request)
    # Drained: a browser that leaves must not part the deletion from its note.
    await _answer(await_drained(manager.delete(body.name)))
