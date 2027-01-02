"""Permission-scoped transcript projection shared by search and message navigation."""

from __future__ import annotations

import hashlib
import json
import re
from itertools import islice

from deerflow_extension_api.search import SearchMessage, SearchMessagePage, SearchThread
from sqlalchemy import column, delete, inspect, select, table

from app.gateway.conversation_access import _visible_text
from app.gateway.conversation_reader import read_visible_message_page
from app.gateway.edit_version_family import EDIT_ROOT_THREAD_ID_KEY
from deerflow.persistence.engine import get_session_factory
from deerflow.runtime.events.message_identity import message_identity
from deerflow.runtime.run_origin import is_coordination_worker_thread
from deerflow.runtime.user_context import DEFAULT_USER_ID
from deerflow.utils.messages import SUMMARY_MESSAGE_NAME, SYNTHETIC_HINT_MESSAGE_NAMES
from deerflow.utils.time import coerce_iso

# The shipped index package's tables. Named here, because their rows outlive the
# package: an install that disabled or removed it still has them.
_INDEX_REVISIONS = table("extension_workspace_search_revisions", column("thread_id"))
_INDEX_DOCUMENTS = table("extension_workspace_search_documents", column("id"), column("thread_id"))
_INDEX_FTS = table("extension_workspace_search_fts", column("docid"))
# Chats whose state one revision read covers; their ids are SQL parameters.
REVISION_BATCH = 200
_HIDDEN_BLOCK_OPENING = re.compile(r"<(current_uploads|uploaded_files|slash_skill_activation)>")
# Transcript rows that are framework control/plumbing, not chat content.
_HIDDEN_MESSAGE_NAMES = frozenset({SUMMARY_MESSAGE_NAME, "todo_reminder", "todo_completion_reminder"}) | SYNTHETIC_HINT_MESSAGE_NAMES


def workspace_search_provider(state):
    """The provider that can answer a message search, or ``None``.

    Fork: an extension whose service did not start stays registered, but its
    index has no tables. Asking it would fail the whole search, titles included.
    """
    providers = getattr(getattr(state, "extensions", None), "workspace_search_providers", ())
    if not providers or providers[0][0] in getattr(state, "failed_extension_services", ()):
        return None
    return providers[0][1]


async def delete_indexed_thread(thread_id: str) -> None:
    """Take a deleted chat out of the search index, also when the index is switched off.

    The index itself drops a chat only at its owner's next search, which may
    never come. The rows of every owner go: with multi-user mode off, each login
    that searched has some. With an in-memory database the index is a file of
    its own, which this does not reach.
    """
    session_factory = get_session_factory()
    if session_factory is None:
        return
    indexed = select(_INDEX_DOCUMENTS.c.id).where(_INDEX_DOCUMENTS.c.thread_id == thread_id)
    async with session_factory() as session, session.begin():
        connection = await session.connection()
        # The index writes the revision first as well, so the two never wait for
        # each other. The full-text rows are found through the documents.
        for target, condition in (
            (_INDEX_REVISIONS, _INDEX_REVISIONS.c.thread_id == thread_id),
            (_INDEX_FTS, _INDEX_FTS.c.docid.in_(indexed)),
            (_INDEX_DOCUMENTS, _INDEX_DOCUMENTS.c.thread_id == thread_id),
        ):
            if await connection.run_sync(lambda sync, name=target.name: inspect(sync).has_table(name)):
                await connection.execute(delete(target).where(condition))


def match_span(text: str, query: str) -> tuple[int, int] | None:
    """Where ``query`` first occurs in ``text``, case ignored, as positions in ``text``.

    Case folding can lengthen a text ("ß" becomes "ss"), so a position in the
    folded text is mapped back to the character it came from.
    """
    needle = query.casefold()
    position = text.casefold().find(needle) if needle else -1
    if position < 0:
        return None
    offsets = []
    for index, character in enumerate(text):
        offsets.extend([index] * len(character.casefold()))
        if len(offsets) >= position + len(needle):
            break
    return offsets[position], offsets[position + len(needle) - 1] + 1


def _strip_hidden_blocks(text: str) -> str:
    r"""Remove each ``<name>...</name>`` block the chat UI does not show.

    The result is what ``re.sub(r"<(current_uploads|...)>[\s\S]*?</\1>", "", text)``
    returns, in linear time. That lazy pattern scans to the end of the text from
    every opening that is never closed. When one opening of a name has no closing
    after it, no later opening of that name has one either, so those are skipped.
    """
    parts: list[str] = []
    kept_from = search_from = 0
    unclosed: set[str] = set()
    while (opening := _HIDDEN_BLOCK_OPENING.search(text, search_from)) is not None:
        name = opening.group(1)
        closing = -1 if name in unclosed else text.find(f"</{name}>", opening.end())
        if closing < 0:
            unclosed.add(name)
            search_from = opening.end()
            continue
        parts.append(text[kept_from : opening.start()])
        kept_from = search_from = closing + len(name) + 3
    parts.append(text[kept_from:])
    return "".join(parts)


def visible_search_text(row: dict, *, thread_id: str):
    """Use the transcript reader and the chat UI's display-only exclusions."""
    content = row.get("content")
    if isinstance(content, dict) and content.get("name") in _HIDDEN_MESSAGE_NAMES:
        return None
    visible = _visible_text(row, thread_id=thread_id)
    if visible and visible[0] == "user":
        text = _strip_hidden_blocks(visible[1]).strip()
        return ("user", text) if text else None
    return visible


class GatewaySearchCorpus:
    def __init__(self, thread_store, event_store, run_manager, user_id: str, *, request=None):
        self.thread_store = thread_store
        self.event_store = event_store
        self.run_manager = run_manager
        self.user_id = user_id
        self.request = request
        # Fork (§18): Gaslight-mode edit versions stay in the corpus, because an
        # edited message exists only in its version, but thread hits list a
        # conversation once, as its root, which opens the active version.
        self.edit_version_ids: set[str] = set()
        self.active_edit_versions: dict[str, str] = {}
        # Fork: what the agent's search needs besides. The corpus lists every
        # login's chats when multi-user mode is off, as the sidebar does, but the
        # agent reads only those of the run's owner; and a conversation and its
        # edit versions are one result, not several copies of it.
        self.own_thread_ids: set[str] = set()
        self.edit_roots: dict[str, str] = {}
        # Chats of the last listing whose state has not been read yet, and states
        # read ahead for the provider, which asks for every chat on every search.
        self._unread: dict[SearchThread, None] = {}
        self._states: dict[SearchThread, tuple[int, list[str]]] = {}

    async def threads(self) -> tuple[SearchThread, ...]:
        result = []
        offset = 0
        edit_versions, active_versions = set(), {}
        own_threads, edit_roots = set(), {}
        while True:
            rows = await self.thread_store.search(user_id=self.user_id, limit=200, offset=offset, exclude_managed_workers=True)
            for row in rows:
                if self._hidden(row):
                    continue
                metadata = row.get("metadata") or {}
                # Fork (§18): metadata is client-writable, so only a non-empty
                # string is a candidate for the active version.
                if row.get("user_id") == self.user_id:
                    own_threads.add(row["thread_id"])
                if metadata.get("deerflow_edit_version") is True:
                    edit_versions.add(row["thread_id"])
                    if isinstance(root := metadata.get(EDIT_ROOT_THREAD_ID_KEY), str) and root:
                        edit_roots[row["thread_id"]] = root
                elif isinstance(active := metadata.get("deerflow_edit_active_version"), str) and active:
                    active_versions[row["thread_id"]] = active
                result.append(self.project_thread(row))
            offset += len(rows)
            if len(rows) < 200:
                # Fork (§18): a root opens only a version this user can see; the
                # version may sit on a later page than its root.
                visible = {thread.thread_id for thread in result}
                self.edit_version_ids = edit_versions
                self.own_thread_ids, self.edit_roots = own_threads, edit_roots
                self.active_edit_versions = {root: active for root, active in active_versions.items() if active in visible}
                self._unread, self._states = dict.fromkeys(result), {}
                return tuple(result)

    @staticmethod
    def _hidden(row):
        metadata = row.get("metadata") or {}
        return metadata.get("deerflow_sidecar") is True or is_coordination_worker_thread(row["thread_id"], metadata)

    @staticmethod
    def project_thread(row) -> SearchThread:
        from app.gateway.services import custom_agent_name

        metadata = row.get("metadata") or {}
        assistant_id = row.get("assistant_id")
        # Older terminal sessions stored the built-in agent with a hyphen, also a valid custom agent name.
        if assistant_id == "lead-agent" and row.get("user_id") == DEFAULT_USER_ID and metadata.get("source") == "tui" and not metadata.get("agent_name"):
            assistant_id = None
        try:
            agent_name = custom_agent_name(assistant_id)
        except (TypeError, ValueError):
            agent_name = None
        return SearchThread(
            thread_id=row["thread_id"],
            incarnation=str(row.get("incarnation") or row.get("created_at") or ""),
            title=row.get("display_name") or "",
            updated_at=coerce_iso(row.get("updated_at", "")),
            agent_name=agent_name,
            project_id=metadata.get("deerflow_project_id"),
            archived=metadata.get("deerflow_archived") is True,
        )

    async def thread(self, thread_id: str) -> SearchThread | None:
        row = await self.thread_store.get(thread_id, user_id=self.user_id)
        if row is None or (row.get("metadata") or {}).get("deerflow_sidecar") is True:
            return None
        return self.project_thread(row)

    async def seed_legacy_history(self, thread: SearchThread) -> None:
        if self.request is None or await self.event_store.list_messages(thread.thread_id, limit=1, user_id=None):
            return
        row = await self.thread_store.get(thread.thread_id, user_id=self.user_id)
        if row is None or self.project_thread(row).incarnation != thread.incarnation:
            return
        from app.gateway.services import ensure_checkpoint_history_seeded

        await ensure_checkpoint_history_seeded(self.request, thread_id=thread.thread_id, assistant_id=row.get("assistant_id"))

    async def owns(self, thread: SearchThread) -> bool:
        row = await self.thread_store.get(thread.thread_id, user_id=self.user_id)
        return bool(row and str(row.get("incarnation") or row.get("created_at") or "") == thread.incarnation and not self._hidden(row))

    async def revision(self, thread: SearchThread) -> str | None:
        """What changes when the visible text of ``thread`` does, or ``None`` when it is gone.

        The first question after a listing is answered from a read of many chats
        at once; the listing itself has just said that the chat is there. Every
        later question reads the chat again, so a provider that asks before and
        after it reads the text still notices a change in between.
        """
        state = await self._state_read_ahead(thread)
        # A chat without messages can be one from before the run-event feed.
        if state is None or (not state[0] and self.request is not None):
            if not await self.owns(thread):
                return None
            await self.seed_legacy_history(thread)
            (state,) = await self._read_states([thread])
        return hashlib.sha256(json.dumps([thread.incarnation, thread.updated_at, *state]).encode()).hexdigest()

    async def _state_read_ahead(self, thread: SearchThread) -> tuple[int, list[str]] | None:
        if thread in self._unread:
            # The next chats of the listing come along: providers walk it in order.
            batch = [thread, *islice((other for other in self._unread if other != thread), REVISION_BATCH - 1)]
            for listed in batch:
                del self._unread[listed]
            self._states.update(zip(batch, await self._read_states(batch), strict=True))
        return self._states.pop(thread, None)

    async def _read_states(self, threads: list[SearchThread]) -> list[tuple[int, list[str]]]:
        """Newest message and hidden runs of each chat, in two reads for all of them."""
        ids = [thread.thread_id for thread in threads]
        latest = await self.event_store.latest_message_seqs(ids, user_id=self.user_id)
        hidden = await self.run_manager.list_replay_hidden_run_ids(ids, user_id=self.user_id)
        return [(latest.get(thread_id, 0), sorted(hidden.get(thread_id, ()))) for thread_id in ids]

    @staticmethod
    def project(thread: SearchThread, row: dict) -> SearchMessage | None:
        visible = visible_search_text(row, thread_id=thread.thread_id)
        content = row.get("content")
        identity = message_identity(content) if isinstance(content, dict) else None
        if not visible or not identity:
            return None
        return SearchMessage(thread.thread_id, thread.incarnation, identity.removeprefix("message:"), row["run_id"], row["seq"], visible[0], visible[1], coerce_iso(row.get("created_at", "")))

    async def messages(self, thread: SearchThread, *, before_seq: int | None) -> SearchMessagePage:
        if not await self.owns(thread):
            return SearchMessagePage()
        rows, more = await self._page(thread.thread_id, limit=200, before_seq=before_seq)
        items = tuple(message for row in rows if (message := self.project(thread, row)) is not None)
        return SearchMessagePage(items, rows[0]["seq"] if more else None)

    async def _page(self, thread_id: str, *, limit: int, before_seq=None, after_seq=None):
        return await read_visible_message_page(
            event_store=self.event_store,
            run_manager=self.run_manager,
            thread_id=thread_id,
            user_id=self.user_id,
            limit=limit,
            before_seq=before_seq,
            after_seq=after_seq,
            message_filter=lambda row: visible_search_text(row, thread_id=thread_id) is not None and message_identity(row.get("content", {})) is not None,
        )

    async def around(self, thread_id: str, message_id: str, *, limit: int = 20, seq: int | None = None) -> dict | None:
        row = await self.thread_store.get(thread_id, user_id=self.user_id)
        if row is None or (row.get("metadata") or {}).get("deerflow_sidecar") is True:
            return None
        await self.seed_legacy_history(self.project_thread(row))
        # Walk backward from the head so later versions win even when they
        # live on another storage page. Sequence hints never select old text.
        rows = await self.latest_rows(thread_id)
        index = next((i for i, item in enumerate(rows) if message_identity(item["content"]) == f"message:{message_id}"), None)
        if index is None or (seq is not None and rows[index]["seq"] != seq):
            return None
        target = rows[index]
        seq = target["seq"]
        left, right = max(0, index - limit), min(len(rows), index + limit + 1)
        older, newer = rows[left:index], rows[index + 1 : right]
        has_before, has_after = left > 0, right < len(rows)
        # Recheck ownership/incarnation after the asynchronous history reads.
        current = await self.thread_store.get(thread_id, user_id=self.user_id)
        if current is None or current.get("incarnation") != row.get("incarnation"):
            return None
        return {"data": older + [target] + newer, "target_seq": seq, "has_before": has_before, "has_after": has_after}

    async def latest_rows(self, thread_id: str) -> list[dict]:
        latest = {}
        before = None
        while True:
            rows, more = await self._page(thread_id, limit=200, before_seq=before)
            for row in reversed(rows):
                latest.setdefault(message_identity(row["content"]), row)
            if not more:
                break
            before = rows[0]["seq"]
        return sorted(latest.values(), key=lambda row: row["seq"])

    async def latest_message(self, thread: SearchThread, message_id: str) -> SearchMessage | None:
        if not await self.owns(thread):
            return None
        before = None
        while True:
            rows, more = await self._page(thread.thread_id, limit=200, before_seq=before)
            for row in reversed(rows):
                if message_identity(row["content"]) == f"message:{message_id}":
                    return self.project(thread, row)
            if not more:
                return None
            before = rows[0]["seq"]
