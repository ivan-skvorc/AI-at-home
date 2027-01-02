"""Search must find the visible transcript, with the same owner and identity rules."""

from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from langgraph.store.memory import InMemoryStore
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from support.scaling import LINEAR_LIMIT, growth

from deerflow.persistence.thread_meta.memory import MemoryThreadMetaStore
from deerflow.persistence.thread_meta.model import ThreadMetaRow
from deerflow.persistence.thread_meta.sql import ThreadMetaRepository
from deerflow.runtime.events.store.memory import MemoryRunEventStore
from deerflow.runtime.runs.manager import EditReplayVisibility, RunManager


@pytest.fixture(params=["memory", "sqlite"])
async def threads(request, tmp_path):
    if request.param == "memory":
        yield MemoryThreadMetaStore(InMemoryStore())
        return
    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'threads.db'}")
    async with engine.begin() as connection:
        await connection.run_sync(ThreadMetaRow.metadata.create_all)
    yield ThreadMetaRepository(async_sessionmaker(engine, expire_on_commit=False))
    await engine.dispose()


@pytest.mark.anyio
async def test_title_query_is_literal_unicode_and_precedes_pagination(threads):
    for thread_id, title in [("a", "旧调研报告"), ("b", "新调研报告"), ("c", "无关标题"), ("d", "Straße_100%")]:
        await threads.create(thread_id, display_name=title, user_id="alice")
    await threads.create("foreign", display_name="调研报告", user_id="bob")
    assert [r["thread_id"] for r in await threads.search(query="报告", user_id="alice", limit=1, offset=1)] == ["a"]
    assert [r["thread_id"] for r in await threads.search(query="STRASSE_100%", user_id="alice")] == ["d"]
    assert [r["thread_id"] for r in await threads.search(query="%", user_id="alice")] == ["d"]
    assert len(await threads.search(query="  ", user_id="alice")) == 4


@pytest.mark.anyio
async def test_search_routes_legacy_tui_threads_to_the_default_agent(threads):
    from app.gateway.search_corpus import GatewaySearchCorpus

    for thread_id, metadata in [
        ("legacy", {"source": "tui"}),
        ("custom", {}),
        ("explicit-custom", {"source": "tui", "agent_name": "lead-agent"}),
    ]:
        await threads.create(thread_id, user_id="default", assistant_id="lead-agent", metadata=metadata)
    await threads.create("other-owner", user_id="alice", assistant_id="lead-agent", metadata={"source": "tui"})

    async def routes(owner):
        corpus = GatewaySearchCorpus(threads, None, None, owner)
        return {thread.thread_id: thread.agent_name for thread in await corpus.threads()}

    assert await routes("default") == {"legacy": None, "custom": "lead-agent", "explicit-custom": "lead-agent"}
    assert await routes("alice") == {"other-owner": "lead-agent"}


@pytest.mark.anyio
async def test_search_corpus_hides_internal_and_superseded_text_and_normalizes_ids(threads):
    from app.gateway.search_corpus import GatewaySearchCorpus

    events = MemoryRunEventStore()
    manager = AsyncMock()
    manager.list_successful_regenerate_sources.return_value = {"old"}
    manager.list_edit_replay_visibility.return_value = EditReplayVisibility()
    await threads.create("t", user_id="alice", display_name="报告")
    for run, mid, kind, extra, caller, body in [
        ("r", "u__user", "human", {"original_user_content": "原始报告"}, "lead_agent", "注入的提示"),
        ("r", "a", "ai", {}, "lead_agent", "回答报告"),
        ("r", "hidden", "ai", {"hide_from_ui": True}, "lead_agent", "隐藏报告"),
        ("old", "old", "ai", {}, "lead_agent", "旧版本报告"),
        ("r", "sub", "ai", {}, "subagent:research", "子任务报告"),
        ("r", "tool", "tool", {}, "lead_agent", "工具日志报告"),
    ]:
        await events.put(thread_id="t", run_id=run, event_type="message", category="message", content={"id": mid, "type": kind, "content": body, "additional_kwargs": extra}, metadata={"caller": caller})
    corpus = GatewaySearchCorpus(threads, events, manager, "alice")
    thread = (await corpus.threads())[0]
    page = await corpus.messages(thread, before_seq=None)
    assert [(m.message_id, m.text) for m in page.items] == [("u", "原始报告"), ("a", "回答报告")]
    assert await GatewaySearchCorpus(threads, events, manager, "bob").threads() == ()
    assert (await GatewaySearchCorpus(threads, events, manager, "bob").messages(thread, before_seq=None)).items == ()


@pytest.mark.anyio
async def test_search_corpus_excludes_coordination_threads_and_keeps_ordinary_prefixed_ids(threads):
    from app.gateway.search_corpus import GatewaySearchCorpus

    metadata = {"deerflow_origin": {"kind": "extension", "namespace": "native-coordination"}}
    await threads.create("coord-worker-managed", user_id="alice", metadata=metadata)
    await threads.create("coord-worker-chosen", user_id="alice")
    corpus = GatewaySearchCorpus(threads, MemoryRunEventStore(), AsyncMock(), "alice")
    assert [thread.thread_id for thread in await corpus.threads()] == ["coord-worker-chosen"]
    managed = await corpus.thread("coord-worker-managed")
    assert managed is not None and not await corpus.owns(managed)
    assert await corpus.thread("coord-worker-chosen") is not None
    assert await threads.get("coord-worker-managed", user_id="alice") is not None


@pytest.mark.anyio
async def test_message_window_finds_unloaded_history_and_rejects_hidden_target(threads):
    from app.gateway.search_corpus import GatewaySearchCorpus

    events = MemoryRunEventStore()
    manager = AsyncMock()
    manager.list_successful_regenerate_sources.return_value = set()
    manager.list_edit_replay_visibility.return_value = EditReplayVisibility()
    await threads.create("t", user_id="alice")
    for i in range(140):
        await events.put(thread_id="t", run_id="r", event_type="message", category="message", content={"id": f"m-{i}", "type": "human" if i % 2 == 0 else "ai", "content": f"报告 {i}"})
    corpus = GatewaySearchCorpus(threads, events, manager, "alice")
    window = await corpus.around("t", "m-4", limit=3)
    assert window["target_seq"] == 5
    assert [r["seq"] for r in window["data"]] == list(range(2, 9))
    assert window["has_before"] and window["has_after"]
    manager.list_successful_regenerate_sources.return_value = {"r"}
    assert await corpus.around("t", "m-4", limit=3) is None
    assert await GatewaySearchCorpus(threads, events, manager, "bob").around("t", "m-4", limit=3) is None


@pytest.fixture
def search_provider():
    from deerflow_extension_api.search import SearchPage

    async def search(corpus, *, query, threads, limit, cursor=None):
        hits = []
        for thread in threads:
            page = await corpus.messages(thread, before_seq=None)
            hits.extend(message for message in page.items if query.casefold() in message.text.casefold())
        return SearchPage(items=tuple(hits[:limit]))

    return SimpleNamespace(search=search)


def manager():
    return RunManager()


async def put(events, thread_id, message_id, body, *, run_id="r", extra=None):
    return await events.put(thread_id=thread_id, run_id=run_id, event_type="llm.ai.response", category="message", content={"id": message_id, "type": "ai", "content": body, "additional_kwargs": extra or {}})


@pytest.mark.anyio
async def test_http_search_and_jump_are_owner_bound_and_keep_title_contract(search_provider):
    from uuid import UUID

    from _router_auth_helpers import make_authed_test_app
    from httpx import ASGITransport, AsyncClient

    from app.gateway.auth.models import User
    from app.gateway.routers import search
    from app.gateway.routers import threads as thread_routes

    user = User(id=UUID("00000000-0000-0000-0000-000000000123"), email="search@example.com", password_hash="unused")
    app = make_authed_test_app(user_factory=lambda: user, bind_current_user=True)
    app.include_router(search.router)
    app.include_router(thread_routes.router)
    app.state.thread_store = MemoryThreadMetaStore(InMemoryStore())
    app.state.run_event_store = MemoryRunEventStore()
    app.state.run_manager = manager()
    app.state.extensions = SimpleNamespace(workspace_search_providers=(("test", search_provider),))
    await app.state.thread_store.create("t", user_id=str(user.id), display_name="调研报告", assistant_id="researcher")
    await app.state.thread_store.create("other", user_id="bob", display_name="调研报告秘密")
    await put(app.state.run_event_store, "t", "old-message", "包含报告正文")
    await put(app.state.run_event_store, "other", "secret", "报告秘密")
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        title = await client.post("/api/threads/search", json={"query": "报告"})
        assert title.status_code == 200
        assert [r["thread_id"] for r in title.json()] == ["t"]
        response = await client.post("/api/search", json={"query": "报告"})
        assert response.status_code == 200, response.text
        hits = response.json()["items"]
        assert [h["type"] for h in hits] == ["thread", "message"]
        assert all(h["agent_name"] == "researcher" for h in hits)
        assert hits[1]["snippet"][1] == {"text": "报告", "matched": True}
        jump = await client.get("/api/threads/t/messages/around", params={"message_id": "old-message", "seq": 1})
        assert jump.status_code == 200, jump.text
        assert jump.json()["messages"][0]["text"] == "包含报告正文"
        assert (await client.get("/api/threads/other/messages/around", params={"message_id": "secret"})).status_code in {403, 404}
        assert (await client.post("/api/search", json={"query": "报告", "cursor": "invalid"})).status_code == 400
        await app.state.thread_store.delete("t", user_id=str(user.id))
        assert not (await client.post("/api/search", json={"query": "报告"})).json()["items"]


@pytest.mark.anyio
async def test_edit_versions_list_once_as_their_root_and_open_the_active_version(search_provider):
    # Fork (§18): a Gaslight-mode edit version is part of its root's
    # conversation, so the palette lists the family once, as the sidebar does,
    # and the root opens the version the user last switched to. The edited text
    # exists only in the version, so its message hits stay.
    from types import SimpleNamespace

    from _router_auth_helpers import make_authed_test_app
    from httpx import ASGITransport, AsyncClient

    from app.gateway.auth.models import User
    from app.gateway.routers import search

    user = User(email="versions@example.com")
    app = make_authed_test_app(user_factory=lambda: user, bind_current_user=True)
    app.include_router(search.router)
    app.state.thread_store = MemoryThreadMetaStore(InMemoryStore())
    app.state.run_event_store = MemoryRunEventStore()
    app.state.run_manager = manager()
    app.state.extensions = SimpleNamespace(workspace_search_providers=(("test", search_provider),))
    owner = str(user.id)
    await app.state.thread_store.create("root", user_id=owner, display_name="Trip plan", metadata={"deerflow_edit_active_version": "v2"})
    await app.state.thread_store.create("v2", user_id=owner, display_name="Trip plan (2)", metadata={"deerflow_edit_version": True, "edit_root_thread_id": "root"})
    await app.state.thread_store.create("dangling", user_id=owner, display_name="Trip notes", metadata={"deerflow_edit_active_version": "foreign"})
    await app.state.thread_store.create("foreign", user_id="bob", display_name="Bob's trip")
    await put(app.state.run_event_store, "root", "original", "An itinerary for Osaka")
    await put(app.state.run_event_store, "v2", "edited", "Trip plan for Kyoto")
    await put(app.state.run_event_store, "dangling", "notes", "Packing list")
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        recent = (await client.post("/api/search", json={"query": ""})).json()["items"]
        assert sorted(h["thread_id"] for h in recent) == ["dangling", "root"]
        assert {h["thread_id"]: h["open_thread_id"] for h in recent} == {"dangling": "dangling", "root": "v2"}
        hits = (await client.post("/api/search", json={"query": "Trip plan"})).json()["items"]
        assert [(h["type"], h["thread_id"]) for h in hits] == [("thread", "root"), ("message", "v2")]
        assert "open_thread_id" not in hits[1]


def test_provider_registration_rolls_back_and_rejects_duplicates():
    from deerflow.extensions.registry import ExtensionRegistry

    registry = ExtensionRegistry()
    provider = AsyncMock()
    before = registry.mark()
    with registry.attributed_to("search"):
        assert registry.workspace_search(provider)
        with pytest.raises(ValueError):
            registry.workspace_search(provider)
    assert registry.build().workspace_search_providers == (("search", provider),)
    registry.rollback_to(before)
    assert registry.build().workspace_search_providers == ()


def test_snippet_preserves_unicode_expansions_and_never_returns_markup():
    from app.gateway.routers.search import snippet

    parts = snippet("前缀 Straße <script>alert(1)</script>", "STRASSE")
    assert parts[1] == {"text": "Straße", "matched": True}
    assert "".join(p["text"] for p in parts) == "前缀 Straße <script>alert(1)</script>"


@pytest.mark.anyio
async def test_search_projection_matches_chat_control_message_exclusions():
    from app.gateway.search_corpus import GatewaySearchCorpus
    from deerflow.utils.messages import SYNTHETIC_HINT_MESSAGE_NAMES

    threads = MemoryThreadMetaStore(InMemoryStore())
    events = MemoryRunEventStore()
    await threads.create("t", user_id="alice")
    for name in ("summary", "todo_reminder", "todo_completion_reminder", *sorted(SYNTHETIC_HINT_MESSAGE_NAMES)):
        await events.put(thread_id="t", run_id="r", event_type="llm.ai.response", category="message", content={"type": "ai", "id": name, "name": name, "content": "hidden marker"})
    await events.put(thread_id="t", run_id="r", event_type="llm.human.input", category="message", content={"type": "human", "id": "activation", "content": "<slash_skill_activation>hidden marker</slash_skill_activation>"})
    await events.put(thread_id="t", run_id="r", event_type="llm.human.input", category="message", content={"type": "human", "id": "upload", "content": "user text<current_uploads>hidden marker</current_uploads>"})
    corpus = GatewaySearchCorpus(threads, events, manager(), "alice")
    scope = await corpus.threads()
    page = await corpus.messages(scope[0], before_seq=None)
    assert [message.text for message in page.items] == ["user text"]


def _user_row(text: str) -> dict:
    return {"event_type": "llm.human.input", "category": "message", "content": {"type": "human", "id": "u", "content": text}}


# Each pair pins what the former ``re.sub`` with a ``</\1>`` backreference left.
# A block ends only at the closing tag of its own name, and an opening whose
# closing never comes stays in the text.
@pytest.mark.parametrize(
    ("text", "kept"),
    [
        ("<uploaded_files>a<current_uploads>b</uploaded_files>c</current_uploads>d", "c</current_uploads>d"),
        ("<current_uploads>open <slash_skill_activation>s</slash_skill_activation>text", "<current_uploads>open text"),
        ("x<uploaded_files>never<current_uploads>u</current_uploads>y", "x<uploaded_files>nevery"),
        ("a<current_uploads>u</current_uploads>b<current_uploads>open", "ab<current_uploads>open"),
    ],
)
def test_search_text_strips_hidden_blocks_like_the_former_regex(text, kept):
    from app.gateway.search_corpus import visible_search_text

    assert visible_search_text(_user_row(text), thread_id="t") == ("user", kept)


@pytest.mark.parametrize(
    "make",
    [
        lambda n: "text " + "<current_uploads>" * n,
        lambda n: "text " + "<uploaded_files><slash_skill_activation>" * n + "<current_uploads>u</current_uploads>",
    ],
)
def test_search_text_strip_is_linear_in_unclosed_openings(make):
    from app.gateway.search_corpus import visible_search_text

    assert growth(lambda n: visible_search_text(_user_row(make(n)), thread_id="t"), 100) < LINEAR_LIMIT


@pytest.mark.anyio
async def test_route_filters_and_permission_boundary(monkeypatch, search_provider):

    import _router_auth_helpers as auth_helpers
    from httpx import ASGITransport, AsyncClient

    from app.gateway.auth.models import User
    from app.gateway.routers import search

    user = User(email="filters@example.com")
    app = auth_helpers.make_authed_test_app(user_factory=lambda: user, bind_current_user=True)
    app.include_router(search.router)
    app.state.thread_store = MemoryThreadMetaStore(InMemoryStore())
    app.state.run_event_store = MemoryRunEventStore()
    app.state.run_manager = manager()
    app.state.extensions = SimpleNamespace(workspace_search_providers=(("test", search_provider),))
    for tid, meta in (("active", {}), ("archived", {"deerflow_archived": True}), ("project", {"deerflow_project_id": "p"}), ("sidecar", {"deerflow_sidecar": True})):
        await app.state.thread_store.create(tid, user_id=str(user.id), display_name="报告", metadata=meta)
        await put(app.state.run_event_store, tid, "m", "报告正文")
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post("/api/search", json={"query": "报告", "archived": False, "project_id": None})
        assert response.status_code == 200, response.text
        assert [h["thread_id"] for h in response.json()["items"]] == ["active", "active"]
        monkeypatch.setattr(auth_helpers, "_STUB_PERMISSIONS", ["threads:read"])
        response = await client.post("/api/search", json={"query": "报告", "project_id": "p"})
        assert response.status_code == 200
        assert not response.json()["messages_available"]
        assert [h["type"] for h in response.json()["items"]] == ["thread"]
        assert (await client.get("/api/threads/project/messages/around?message_id=m")).status_code == 403
        monkeypatch.setattr(auth_helpers, "_STUB_PERMISSIONS", [])
        assert (await client.post("/api/search", json={"query": "报告"})).status_code == 403


@pytest.mark.anyio
async def test_the_shipped_index_finds_old_text_for_its_owner_until_the_chat_is_deleted(tmp_path):
    """The real package behind the real route, on SQLite stores as an install has them."""
    from _router_auth_helpers import make_authed_test_app
    from deerflow_extension_api import ExtensionRuntimeDeps
    from deerflow_workspace_search.index import WorkspaceSearchIndex
    from httpx import ASGITransport, AsyncClient

    from app.gateway.auth.models import User
    from app.gateway.routers import search
    from deerflow.persistence.base import Base
    from deerflow.runtime.events.store.db import DbRunEventStore
    from deerflow.runtime.user_context import reset_current_user, set_current_user

    alice, bob = User(email="alice@example.com"), User(email="bob@example.com")
    signed_in = [alice]
    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'deerflow.db'}")
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    app = make_authed_test_app(user_factory=lambda: signed_in[0], bind_current_user=True)
    app.include_router(search.router)
    app.state.thread_store = ThreadMetaRepository(sessions)
    app.state.run_event_store = DbRunEventStore(sessions)
    app.state.run_manager = manager()
    index = WorkspaceSearchIndex(wait_seconds=10)
    await index.start(ExtensionRuntimeDeps(session_factory=sessions))
    app.state.extensions = SimpleNamespace(workspace_search_providers=(("deerflow_workspace_search:install", index),))

    async def found():
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            response = await client.post("/api/search", json={"query": "glass transition of petg"})
        assert response.status_code == 200, response.text
        assert not response.json()["indexing"]
        return [(hit["thread_id"], hit["message_id"]) for hit in response.json()["items"]]

    try:
        await app.state.thread_store.create("old", user_id=str(alice.id), display_name="Filament")
        token = set_current_user(alice)
        try:
            await put(app.state.run_event_store, "old", "answer", "The glass transition of PETG is about 80 C.")
            for number in range(230):
                await put(app.state.run_event_store, "old", f"later-{number}", f"Something else {number}")
        finally:
            reset_current_user(token)

        assert await found() == [("old", "answer")]
        signed_in[0] = bob
        assert await found() == []
        signed_in[0] = alice
        await app.state.thread_store.delete("old", user_id=str(alice.id))
        assert await found() == []
        # The deleted chat's text has left the index as well, not only the answer.
        async with engine.connect() as connection:
            assert (await connection.exec_driver_sql("SELECT count(*) FROM extension_workspace_search_documents")).scalar() == 0
    finally:
        await index.stop()
        await engine.dispose()


@pytest.mark.anyio
async def test_titles_are_still_found_when_the_index_did_not_start():
    """Its service failed (a full disk, say), so asking it would answer 503 for titles too."""
    from _router_auth_helpers import make_authed_test_app
    from httpx import ASGITransport, AsyncClient

    from app.gateway.auth.models import User
    from app.gateway.routers import search

    user = User(email="titles@example.com")
    app = make_authed_test_app(user_factory=lambda: user, bind_current_user=True)
    app.include_router(search.router)
    app.state.thread_store = MemoryThreadMetaStore(InMemoryStore())
    app.state.run_event_store = MemoryRunEventStore()
    app.state.run_manager = manager()
    broken = SimpleNamespace(search=AsyncMock(side_effect=RuntimeError("no such table")))
    app.state.extensions = SimpleNamespace(workspace_search_providers=(("search:install", broken),))
    app.state.failed_extension_services = frozenset({"search:install"})
    await app.state.thread_store.create("t", user_id=str(user.id), display_name="Filament notes")

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post("/api/search", json={"query": "filament"})

    assert response.status_code == 200, response.text
    assert [hit["type"] for hit in response.json()["items"]] == ["thread"]
    assert response.json()["messages_available"] is False
    broken.search.assert_not_awaited()


@pytest.fixture
async def stored_chats(tmp_path):
    """Alice's corpus over SQLite stores, a way to add chats, and the statements that ran."""
    from sqlalchemy import event

    from app.gateway.search_corpus import GatewaySearchCorpus
    from deerflow.persistence.base import Base
    from deerflow.persistence.run import RunRepository
    from deerflow.runtime.events.store.db import DbRunEventStore
    from deerflow.runtime.user_context import reset_current_user, set_current_user

    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'deerflow.db'}")
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    threads, events, run_store = ThreadMetaRepository(sessions), DbRunEventStore(sessions), RunRepository(sessions)
    statements = []
    event.listen(engine.sync_engine, "before_cursor_execute", lambda conn, cursor, statement, *rest: statements.append(statement))

    async def add(thread_id, body="text"):
        if await threads.get(thread_id, user_id="alice") is None:
            await threads.create(thread_id, user_id="alice", display_name=thread_id)
        token = set_current_user(SimpleNamespace(id="alice"))
        try:
            await put(events, thread_id, body, body)
        finally:
            reset_current_user(token)

    yield SimpleNamespace(
        corpus=lambda: GatewaySearchCorpus(threads, events, RunManager(store=run_store), "alice"),
        add=add,
        threads=threads,
        run_store=run_store,
        sessions=sessions,
        statements=statements,
    )
    await engine.dispose()


@pytest.mark.anyio
async def test_a_search_over_unchanged_chats_costs_the_same_reads_for_any_number_of_them(stored_chats):
    """It was four queries for each chat on every search, 21 seconds for 5,000 chats."""
    from deerflow_extension_api import ExtensionRuntimeDeps
    from deerflow_workspace_search.index import WorkspaceSearchIndex

    index = WorkspaceSearchIndex(wait_seconds=10)
    await index.start(ExtensionRuntimeDeps(session_factory=stored_chats.sessions))

    async def reads():
        corpus = stored_chats.corpus()
        for _ in range(2):  # the first search indexes the new chats
            stored_chats.statements.clear()
            page = await index.search(corpus, query="needle", threads=await corpus.threads(), limit=5)
        assert [message.thread_id for message in page.items] == ["first"]
        return len(stored_chats.statements)

    try:
        await stored_chats.add("first", "needle")
        few = await reads()
        for number in range(30):
            await stored_chats.add(f"more-{number}")
        assert await reads() == few
    finally:
        await index.stop()


@pytest.mark.anyio
async def test_revisions_read_together_are_those_read_one_by_one(stored_chats, monkeypatch):
    from app.gateway import search_corpus

    monkeypatch.setattr(search_corpus, "REVISION_BATCH", 2)
    for number in range(5):
        await stored_chats.add(f"chat-{number}", f"text {number}")
    await stored_chats.threads.create("empty", user_id="alice")
    await stored_chats.run_store.put("again", thread_id="chat-1", user_id="alice", status="success", metadata={"regenerate_from_run_id": "r"})
    corpus = stored_chats.corpus()
    listed = await corpus.threads()
    # A provider may walk the listing in any order.
    together = {thread.thread_id: await corpus.revision(thread) for thread in (*listed[3:], *listed[:3])}

    alone = stored_chats.corpus()
    assert together == {thread.thread_id: await alone.revision(thread) for thread in listed}
    assert len(set(together.values())) == 6 and None not in together.values()


@pytest.mark.anyio
async def test_a_change_while_a_chat_is_indexed_shows_in_its_second_revision(stored_chats):
    """A provider asks before and after it reads the text; only the first answer may be read ahead."""
    for thread_id in ("grows", "replaced", "deleted", "quiet"):
        await stored_chats.add(thread_id)
    corpus = stored_chats.corpus()
    listed = {thread.thread_id: thread for thread in await corpus.threads()}
    before = {thread_id: await corpus.revision(thread) for thread_id, thread in listed.items()}

    await stored_chats.add("grows", "more")
    await stored_chats.run_store.put("again", thread_id="replaced", user_id="alice", status="success", metadata={"regenerate_from_run_id": "r"})
    await stored_chats.threads.delete("deleted", user_id="alice")

    after = {thread_id: await corpus.revision(thread) for thread_id, thread in listed.items()}
    assert {thread_id for thread_id in listed if after[thread_id] != before[thread_id]} == {"grows", "replaced", "deleted"}
    assert after["deleted"] is None
