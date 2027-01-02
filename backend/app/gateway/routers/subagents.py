"""Catalog and administrator CRUD API for subagent definitions."""

from __future__ import annotations

import asyncio
from typing import Any, Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator

from app.gateway.deps import is_admin_user, require_admin_user
from app.gateway.persistent_writes import run_drained_write
from deerflow.config.app_config import get_app_config
from deerflow.config.subagent_model_settings import get_subagent_model_setting, set_subagent_model_setting
from deerflow.persistence.managed_subagents import (
    ManagedSubagentDefinition,
    ManagedSubagentExistsError,
    get_managed_subagent_store,
)
from deerflow.persistence.managed_subagents.base import (
    MANAGED_SUBAGENT_NAME_PATTERN,
    normalize_managed_subagent_name,
)
from deerflow.subagents.builtins import BUILTIN_SUBAGENTS, YIELDING_BUILTINS

router = APIRouter(prefix="/api/subagents", tags=["subagents"])
_ADMIN_REQUIRED_DETAIL = "Admin privileges are required to manage subagents."


class SubagentResponse(BaseModel):
    name: str
    display_name: str | None = None
    description: str
    system_prompt: str | None = None
    tools: list[str] | None = None
    disallowed_tools: list[str] | None = None
    skills: list[str] | None = None
    model: str = "inherit"
    # Fork: the model an admin set for a built-in kind in Settings. It applies
    # unless config.yaml names one or an install's own agent took the name.
    model_setting: str | None = None
    # Fork: the model that tries a task once more when one of its checks failed
    # (FORK.md §60). Only a built-in kind has one, and only Settings sets it.
    escalate_to: str | None = None
    # Fork: the model this kind names for itself left the catalog, so the kind
    # follows the lead. A client cannot tell: its model list leaves out what the
    # user may not choose, and such a model still applies here.
    model_missing: bool = False
    thinking_enabled: bool | None = None
    reasoning_effort: str | None = None
    max_turns: int = 50
    timeout_seconds: int = 900
    enabled: bool = True
    source: Literal["builtin", "config", "managed"]
    editable: bool = False
    conflict: bool = False
    config_overrides: dict[str, Any] = Field(default_factory=dict)


class SubagentsListResponse(BaseModel):
    subagents: list[SubagentResponse]


class ManagedSubagentCreateRequest(BaseModel):
    name: str = Field(pattern=MANAGED_SUBAGENT_NAME_PATTERN.pattern)
    display_name: str | None = None
    description: str = Field(min_length=1)
    system_prompt: str = Field(min_length=1)
    tools: list[str] | None = None
    disallowed_tools: list[str] | None = None
    skills: list[str] | None = None
    model: str = "inherit"
    thinking_enabled: bool | None = None
    reasoning_effort: str | None = None
    max_turns: int = Field(default=50, ge=1)
    timeout_seconds: int = Field(default=900, ge=1)
    enabled: bool = True


class ManagedSubagentUpdateRequest(BaseModel):
    display_name: str | None = None
    description: str | None = Field(default=None, min_length=1)
    system_prompt: str | None = Field(default=None, min_length=1)
    tools: list[str] | None = None
    disallowed_tools: list[str] | None = None
    skills: list[str] | None = None
    model: str | None = None
    thinking_enabled: bool | None = None
    reasoning_effort: str | None = None
    max_turns: int | None = Field(default=None, ge=1)
    timeout_seconds: int | None = Field(default=None, ge=1)
    enabled: bool | None = None


class SubagentKindModelRequest(BaseModel):
    """The models of one built-in kind. A field that is left out keeps its value, and ``null`` clears it.

    Without ``model`` the kind follows the lead again. Without ``escalate_to`` a
    task whose check failed is not tried once more.
    """

    model_config = ConfigDict(extra="forbid")

    model: str | None = Field(default=None, min_length=1, max_length=200)
    escalate_to: str | None = Field(default=None, min_length=1, max_length=200)

    @model_validator(mode="after")
    def _names_a_field(self) -> SubagentKindModelRequest:
        if not self.model_fields_set:
            raise ValueError("Set model or escalate_to")
        return self


def _validate_model(model: str, app_config) -> None:
    if model == "inherit":
        return
    if app_config.get_model_config(model) is None:
        raise HTTPException(status_code=422, detail=f"Unknown model '{model}'. Use 'inherit' or a configured model name.")


def _validate_path_name(name: str, *, for_creation: bool = False) -> str:
    try:
        return normalize_managed_subagent_name(name, for_creation=for_creation)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


def _explicit_overrides(name: str, app_config) -> dict[str, Any]:
    override = app_config.subagents.agents.get(name)
    if override is None:
        return {}
    result: dict[str, Any] = {}
    for field in ("timeout_seconds", "max_turns", "model", "thinking_enabled", "reasoning_effort", "skills"):
        if field not in override.model_fields_set:
            continue
        value = getattr(override, field)
        if value is not None:
            result[field] = value
    return result


def _overrides_builtin(name: str, app_config: Any) -> bool:
    """Whether a built-in keeps *name* against a config or managed definition.

    Only the fork's yielding kinds (FORK.md §60) give their name up, so an
    operator can replace one; upstream's built-ins keep theirs, and a
    definition under their name is the one excluded.
    """
    return name in BUILTIN_SUBAGENTS and name not in YIELDING_BUILTINS


def _builtin_row(name: str, app_config: Any, managed: list[ManagedSubagentDefinition], *, include_system_prompt: bool) -> SubagentResponse:
    definition = BUILTIN_SUBAGENTS[name]
    setting = get_subagent_model_setting(name)
    return SubagentResponse(
        name=name,
        description=definition.description,
        system_prompt=definition.system_prompt if include_system_prompt else None,
        tools=definition.tools,
        disallowed_tools=definition.disallowed_tools,
        skills=definition.skills,
        model=definition.model,
        model_setting=setting.model,
        escalate_to=setting.escalate_to,
        thinking_enabled=definition.thinking_enabled,
        reasoning_effort=definition.reasoning_effort,
        max_turns=definition.max_turns,
        timeout_seconds=definition.timeout_seconds,
        source="builtin",
        # A yielding built-in is the excluded one when an install defines its name.
        conflict=name in YIELDING_BUILTINS and (name in app_config.subagents.custom_agents or any(item.enabled and item.name == name for item in managed)),
        config_overrides=_explicit_overrides(name, app_config),
    )


def _catalog(include_system_prompt: bool) -> SubagentsListResponse:
    app_config = get_app_config()
    config_names = set(app_config.subagents.custom_agents)
    store = get_managed_subagent_store(app_config)
    managed = store.list()
    items = [_builtin_row(name, app_config, managed, include_system_prompt=include_system_prompt) for name in BUILTIN_SUBAGENTS]

    for name, definition in app_config.subagents.custom_agents.items():
        items.append(
            SubagentResponse(
                name=name,
                description=definition.description,
                system_prompt=definition.system_prompt if include_system_prompt else None,
                tools=definition.tools,
                disallowed_tools=definition.disallowed_tools,
                skills=definition.skills,
                model=definition.model,
                thinking_enabled=definition.thinking_enabled,
                reasoning_effort=definition.reasoning_effort,
                max_turns=definition.max_turns,
                timeout_seconds=definition.timeout_seconds,
                source="config",
                conflict=_overrides_builtin(name, app_config),
                config_overrides=_explicit_overrides(name, app_config),
            )
        )

    for definition in managed:
        items.append(
            SubagentResponse(
                **definition.model_dump(exclude={"system_prompt"}),
                system_prompt=definition.system_prompt if include_system_prompt else None,
                source="managed",
                editable=True,
                conflict=definition.name in config_names or _overrides_builtin(definition.name, app_config),
                config_overrides=_explicit_overrides(definition.name, app_config),
            )
        )
    for item in items:
        own = item.config_overrides.get("model") or item.model_setting or item.model
        item.model_missing = own != "inherit" and app_config.get_model_config(own) is None
    source_order = {"builtin": 0, "config": 1, "managed": 2}
    items.sort(key=lambda item: (item.name, source_order[item.source]))
    return SubagentsListResponse(subagents=items)


@router.get("", response_model=SubagentsListResponse, summary="List Subagents")
async def list_subagents(request: Request) -> SubagentsListResponse:
    """List the runtime catalog; prompts remain visible only to admins."""
    include_system_prompt = await is_admin_user(request)
    return await asyncio.to_thread(_catalog, include_system_prompt)


@router.post("", response_model=SubagentResponse, status_code=201, summary="Create Managed Subagent")
async def create_managed_subagent(request: Request, body: ManagedSubagentCreateRequest) -> SubagentResponse:
    await require_admin_user(request, detail=_ADMIN_REQUIRED_DETAIL, pat_scope="subagents:write")
    _validate_path_name(body.name, for_creation=True)
    try:
        definition = ManagedSubagentDefinition(**body.model_dump(exclude_none=True))
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail=exc.errors()) from exc
    app_config = await asyncio.to_thread(get_app_config)
    _validate_model(definition.model, app_config)
    if _overrides_builtin(definition.name, app_config) or definition.name in app_config.subagents.custom_agents:
        raise HTTPException(status_code=409, detail=f"Subagent name '{definition.name}' is reserved by a built-in or config.yaml definition.")
    store = get_managed_subagent_store(app_config)
    try:
        await run_drained_write("Create managed subagent", store.create, (ManagedSubagentExistsError,), definition)
    except ManagedSubagentExistsError:
        raise HTTPException(status_code=409, detail=f"Managed subagent '{definition.name}' already exists")
    return SubagentResponse(
        **definition.model_dump(exclude={"system_prompt"}),
        system_prompt=definition.system_prompt,
        source="managed",
        editable=True,
        config_overrides=_explicit_overrides(definition.name, app_config),
    )


@router.put("/{name}", response_model=SubagentResponse, summary="Update Managed Subagent")
async def update_managed_subagent(name: str, request: Request, body: ManagedSubagentUpdateRequest) -> SubagentResponse:
    await require_admin_user(request, detail=_ADMIN_REQUIRED_DETAIL, pat_scope="subagents:write")
    name = _validate_path_name(name)
    app_config = await asyncio.to_thread(get_app_config)
    store = get_managed_subagent_store(app_config)
    try:
        existing = await asyncio.to_thread(store.get, name)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail=f"Managed subagent '{name}' not found")
    changes = body.model_dump(exclude_unset=True)
    updated = existing.model_copy(update=changes)
    # model_copy does not re-run validation, so round-trip through the model.
    try:
        updated = ManagedSubagentDefinition.model_validate(updated.model_dump())
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail=exc.errors()) from exc
    _validate_model(updated.model, app_config)
    try:
        await run_drained_write("Update managed subagent", store.update, (FileNotFoundError,), updated)
    except FileNotFoundError:
        # The definition may be deleted by another administrator after the
        # read above. Preserve the endpoint's not-found contract instead of
        # leaking that race as a 500.
        raise HTTPException(status_code=404, detail=f"Managed subagent '{name}' not found")
    conflict = _overrides_builtin(updated.name, app_config) or updated.name in app_config.subagents.custom_agents
    return SubagentResponse(
        **updated.model_dump(exclude={"system_prompt"}),
        system_prompt=updated.system_prompt,
        source="managed",
        editable=True,
        conflict=conflict,
        config_overrides=_explicit_overrides(updated.name, app_config),
    )


def _store_kind_models(name: str, changes: dict[str, str | None]) -> SubagentResponse:
    """Check that *changes* can apply to built-in kind *name*, store them and return the kind's row."""
    app_config = get_app_config()
    managed = get_managed_subagent_store(app_config).list()
    row = _builtin_row(name, app_config, managed, include_system_prompt=True)
    if row.conflict:
        raise HTTPException(status_code=409, detail=f"This installation defines its own subagent '{name}'. Set the model there.")
    if "model" in changes and "model" in row.config_overrides:
        raise HTTPException(status_code=409, detail=f"config.yaml sets the model of '{name}' under subagents.agents, and that value applies.")
    for model in changes.values():
        if model is not None and app_config.get_model_config(model) is None:
            raise HTTPException(status_code=422, detail=f"Unknown model '{model}'. Use a configured model name, or null to clear the setting.")
    stored = set_subagent_model_setting(name, changes)
    return row.model_copy(update={"model_setting": stored.model, "escalate_to": stored.escalate_to})


@router.put("/{name}/model", response_model=SubagentResponse, summary="Set the Models of a Built-in Subagent")
async def set_subagent_kind_model(name: str, request: Request, body: SubagentKindModelRequest) -> SubagentResponse:
    """Fork (FORK.md §3, §60): the model one built-in kind runs on in every conversation, and the one that tries again.

    No ``pat_scope``: a token that may manage subagent definitions does not
    decide which model the shipped kinds spend on.
    """
    await require_admin_user(request, detail=_ADMIN_REQUIRED_DETAIL)
    name = _validate_path_name(name)
    if name not in BUILTIN_SUBAGENTS:
        raise HTTPException(status_code=404, detail=f"'{name}' is not a built-in subagent")
    return await run_drained_write("Set subagent model", _store_kind_models, (HTTPException,), name, body.model_dump(exclude_unset=True))


@router.delete("/{name}", status_code=204, summary="Delete Managed Subagent")
async def delete_managed_subagent(name: str, request: Request) -> None:
    await require_admin_user(request, detail=_ADMIN_REQUIRED_DETAIL, pat_scope="subagents:write")
    name = _validate_path_name(name)
    app_config = await asyncio.to_thread(get_app_config)
    store = get_managed_subagent_store(app_config)
    if not await run_drained_write("Delete managed subagent", store.delete, (), name):
        raise HTTPException(status_code=404, detail=f"Managed subagent '{name}' not found")
