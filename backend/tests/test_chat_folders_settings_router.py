"""Gateway routes for the sidebar's chat-folder registry (fork feature).

``GET``/``PUT /api/settings/chat-folders`` store the folder list — id, name,
parent, display order — per user, in the shared ``ui_state.json`` bag.
Membership is *not* here: a conversation records its folder in its own
``deerflow_folder`` thread metadata, so a rename stays one write. These are
per-user UI state and carry no admin gate, unlike the multi-user-mode routes in
the same router.
"""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.gateway.routers.settings import (
    ChatFolder,
    ChatFoldersUpdate,
    get_chat_folders_setting,
    router,
    update_chat_folders_setting,
)
from deerflow.config import paths as paths_module
from deerflow.config import user_ui_state
from deerflow.runtime import user_context


@pytest.fixture(autouse=True)
def _isolated_home(tmp_path, monkeypatch):
    monkeypatch.setenv("DEER_FLOW_HOME", str(tmp_path))
    monkeypatch.setattr(paths_module, "_paths", None)
    user_ui_state.reset_cache_for_tests()
    yield
    monkeypatch.setattr(paths_module, "_paths", None)
    user_ui_state.reset_cache_for_tests()


@pytest.fixture
def anyio_backend():
    return "asyncio"


class _User:
    def __init__(self, user_id: str) -> None:
        self.id = user_id


@pytest.mark.anyio
async def test_get_defaults_to_empty():
    assert (await get_chat_folders_setting()).chat_folders == []


@pytest.mark.anyio
async def test_put_then_get_round_trips_in_display_order():
    await update_chat_folders_setting(
        ChatFoldersUpdate(chat_folders=[ChatFolder(id="f1", name="Work"), ChatFolder(id="f2", name="Personal")]),
    )

    # Cold cache: this is the "reopened after a restart" read.
    user_ui_state.reset_cache_for_tests()
    folders = (await get_chat_folders_setting()).chat_folders
    assert [(f.id, f.name) for f in folders] == [("f1", "Work"), ("f2", "Personal")]


@pytest.mark.anyio
async def test_put_returns_the_normalized_persisted_value():
    """The response is authoritative: the client adopts what actually stored."""
    resp = await update_chat_folders_setting(
        ChatFoldersUpdate(
            chat_folders=[
                ChatFolder(id="f1", name="  Work  "),
                ChatFolder(id="f1", name="Duplicate id"),  # collapses, first wins
                ChatFolder(id="f2", name="   "),  # blank name is unusable
                ChatFolder(id="f3", name="Archive"),
            ],
        ),
    )
    assert [(f.id, f.name) for f in resp.chat_folders] == [("f1", "Work"), ("f3", "Archive")]


@pytest.mark.anyio
async def test_put_caps_an_oversized_list():
    resp = await update_chat_folders_setting(
        ChatFoldersUpdate(chat_folders=[ChatFolder(id=f"f{i}", name=f"Folder {i}") for i in range(400)]),
    )
    assert len(resp.chat_folders) == user_ui_state.MAX_CHAT_FOLDERS


@pytest.mark.anyio
async def test_empty_put_clears_the_stored_list():
    await update_chat_folders_setting(ChatFoldersUpdate(chat_folders=[ChatFolder(id="f1", name="Work")]))
    assert (await update_chat_folders_setting(ChatFoldersUpdate(chat_folders=[]))).chat_folders == []
    user_ui_state.reset_cache_for_tests()
    assert (await get_chat_folders_setting()).chat_folders == []


@pytest.mark.anyio
async def test_folders_are_scoped_to_the_calling_user():
    token = user_context._current_user.set(_User("alice"))
    try:
        await update_chat_folders_setting(ChatFoldersUpdate(chat_folders=[ChatFolder(id="fa", name="Alice")]))
    finally:
        user_context._current_user.reset(token)

    token = user_context._current_user.set(_User("bob"))
    try:
        assert (await get_chat_folders_setting()).chat_folders == []
        await update_chat_folders_setting(ChatFoldersUpdate(chat_folders=[ChatFolder(id="fb", name="Bob")]))
    finally:
        user_context._current_user.reset(token)

    token = user_context._current_user.set(_User("alice"))
    try:
        assert [f.name for f in (await get_chat_folders_setting()).chat_folders] == ["Alice"]
    finally:
        user_context._current_user.reset(token)


@pytest.mark.anyio
async def test_identity_outside_the_directory_charset_is_accepted():
    """An email-shaped identity must not blow up per-user path resolution."""
    token = user_context._current_user.set(_User("someone@example.com"))
    try:
        await update_chat_folders_setting(ChatFoldersUpdate(chat_folders=[ChatFolder(id="f1", name="Work")]))
        assert [f.id for f in (await get_chat_folders_setting()).chat_folders] == ["f1"]
    finally:
        user_context._current_user.reset(token)


@pytest.mark.anyio
async def test_folders_share_the_file_with_other_keys_without_clobbering_them():
    """Several writers share ``ui_state.json``; each must merge, not replace.

    Includes the inert ``chat_tabs`` entry an install written before the
    keep-alive tab strip was removed still carries: nothing reads it any more,
    and a folder write must leave it alone rather than rewriting the document.
    """
    user_ui_state.set_push_subscriptions("default", [{"endpoint": "https://push.example/1", "keys": {"p256dh": "a", "auth": "b"}}])
    user_ui_state._write_state("default", {"chat_tabs": [{"key": "k1", "threadId": "t1"}]})

    await update_chat_folders_setting(ChatFoldersUpdate(chat_folders=[ChatFolder(id="f1", name="Work")]))

    user_ui_state.reset_cache_for_tests()
    assert [f.id for f in (await get_chat_folders_setting()).chat_folders] == ["f1"]
    assert [entry["endpoint"] for entry in user_ui_state.get_push_subscriptions("default")] == ["https://push.example/1"]
    assert user_ui_state._read_state("default")["chat_tabs"] == [{"key": "k1", "threadId": "t1"}]


@pytest.mark.anyio
async def test_a_nested_folder_round_trips_with_its_parent():
    """``parentId`` is what makes the sidebar list a tree; a route that drops it
    on the way through flattens every subfolder on the next reload, silently."""
    await update_chat_folders_setting(
        ChatFoldersUpdate(
            chat_folders=[
                ChatFolder(id="f1", name="Work"),
                ChatFolder(id="f2", name="Invoices", parentId="f1"),
            ]
        ),
    )

    user_ui_state.reset_cache_for_tests()
    folders = (await get_chat_folders_setting()).chat_folders
    assert [(f.id, f.parentId) for f in folders] == [("f1", None), ("f2", "f1")]


@pytest.mark.anyio
async def test_a_broken_parent_link_is_repaired_in_the_authoritative_response():
    """The response is what the client adopts, so the repair has to be visible
    in it — a cycle left in the client's copy hides the branch in the sidebar
    even though the stored list is fine."""
    resp = await update_chat_folders_setting(
        ChatFoldersUpdate(
            chat_folders=[
                ChatFolder(id="f1", name="One", parentId="f2"),
                ChatFolder(id="f2", name="Two", parentId="f1"),
                ChatFolder(id="f3", name="Orphan", parentId="gone"),
            ]
        ),
    )
    parents = {f.id: f.parentId for f in resp.chat_folders}
    assert set(parents) == {"f1", "f2", "f3"}
    assert parents["f3"] is None
    # The cycle is broken by promoting exactly one of its members.
    assert None in (parents["f1"], parents["f2"])


def test_an_unreadable_file_is_a_failed_load_and_a_failed_save(monkeypatch):
    """The browser keeps its last good list on a failed load and reports a
    failed save; a 200 with an empty list would make it save that emptiness."""
    user_id = user_context.get_effective_user_id()
    user_ui_state.set_chat_folders(user_id, [{"id": "f1", "name": "Work"}])
    user_ui_state.reset_cache_for_tests()
    path = user_ui_state._state_path(user_id)
    before = path.read_bytes()
    real_open = Path.open

    def _open(self, *args, **kwargs):
        if self == path:
            raise PermissionError(13, "Permission denied", str(self))
        return real_open(self, *args, **kwargs)

    app = FastAPI()
    app.include_router(router)
    client = TestClient(app, raise_server_exceptions=False)
    with monkeypatch.context() as patched:
        patched.setattr(Path, "open", _open)
        load = client.get("/api/settings/chat-folders")
        save = client.put("/api/settings/chat-folders", json={"chat_folders": [{"id": "f2", "name": "New"}]})

    assert (load.status_code, save.status_code) == (500, 500)
    assert str(path) not in load.text + save.text
    assert path.read_bytes() == before
