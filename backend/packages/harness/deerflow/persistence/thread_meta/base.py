"""Abstract interface for thread metadata storage.

Implementations:
- ThreadMetaRepository: SQL-backed (sqlite / postgres via SQLAlchemy)
- MemoryThreadMetaStore: wraps LangGraph BaseStore (memory mode)

All mutating and querying methods accept a ``user_id`` parameter with
three-state semantics (see :mod:`deerflow.runtime.user_context`):

- ``AUTO`` (default): resolve from the request-scoped contextvar.
- Explicit ``str``: use the provided value verbatim.
- Explicit ``None``: bypass owner filtering (migration/CLI only).
"""

from __future__ import annotations

import abc
from typing import Any, ClassVar, Final

from deerflow.runtime.user_context import AUTO, _AutoSentinel

# Cross-component metadata key. Keep in sync with
# ``frontend/src/core/threads/utils.ts`` and
# ``frontend/tests/e2e/utils/mock-api.ts``.
THREAD_PINNED_METADATA_KEY = "deerflow_pinned"
THREAD_ARCHIVED_METADATA_KEY = "deerflow_archived"

# Sidebar folder placement (fork feature). Holds the id of the user's chat
# folder the conversation was filed into, or ``None``/absent for the root list.
# The folder *registry* (id -> name, display order) lives in the per-user
# ``ui_state.json`` bag, not here: renaming a folder must not rewrite every
# thread in it. Keep in sync with ``frontend/src/core/threads/chat-folders.ts``
# and ``frontend/tests/e2e/utils/mock-api.ts``.
THREAD_FOLDER_METADATA_KEY = "deerflow_folder"

# The conversation's own workflow selection (fork feature): the model that
# answered it, the subagent models its delegating runs use (one for all kinds,
# and a table per kind), the mode, and the reasoning effort. Recorded on the
# thread so the selection is a property of the *conversation* rather than of one
# browser's ``localStorage`` — which is what made an old chat open on whatever
# model happened to be selected last. Values are display-level identifiers, so
# the store only ever validates their shape.
# Keep in sync with ``frontend/src/core/threads/thread-workflow.ts``.
THREAD_WORKFLOW_METADATA_KEY = "deerflow_workflow"
THREAD_WORKFLOW_FIELDS: frozenset[str] = frozenset({"model_name", "subagent_model_name", "mode", "reasoning_effort"})
# The one field that is a table: subagent kind to model name.
SUBAGENT_MODELS_FIELD = "subagent_models"
# Bounded because the API is untrusted input and this is echoed back on every
# thread read; a model id is far shorter than this in every real roster.
MAX_WORKFLOW_VALUE_CHARS = 200
MAX_SUBAGENT_MODELS = 32
MAX_SUBAGENT_KIND_CHARS = 100


def is_valid_subagent_models(value: object) -> bool:
    """Whether *value* is a bounded table of subagent kind to model name.

    Checked where a client sends it: on the thread record here, and in the run
    context by the Gateway. Neither end knows yet whether the names exist.
    """
    return (
        isinstance(value, dict)
        and len(value) <= MAX_SUBAGENT_MODELS
        and all(isinstance(kind, str) and 0 < len(kind) <= MAX_SUBAGENT_KIND_CHARS and isinstance(model, str) and model.strip() != "" and len(model) <= MAX_WORKFLOW_VALUE_CHARS for kind, model in value.items())
    )


def is_valid_thread_workflow(value: object) -> bool:
    """Whether *value* is the narrow workflow shape the PATCH exemption allows.

    Deliberately strict: an unrecognized key or a non-string value falls through
    to the ordinary metadata path (which bumps ``updated_at``) rather than
    quietly inheriting the "do not reorder the sidebar" exemption.
    """
    if not isinstance(value, dict):
        return False
    for key, entry in value.items():
        if key == SUBAGENT_MODELS_FIELD:
            if not is_valid_subagent_models(entry):
                return False
            continue
        if key not in THREAD_WORKFLOW_FIELDS:
            return False
        if not isinstance(entry, str) or len(entry) > MAX_WORKFLOW_VALUE_CHARS:
            return False
    return True


# Cross-component metadata key. Keep in sync with
# ``frontend/src/core/threads/utils.ts`` and
# ``frontend/tests/e2e/utils/mock-api.ts``.
THREAD_PROJECT_METADATA_KEY = "deerflow_project_id"


class _ProjectFilterUnset:
    """Sentinel for ``search(project_id=...)``: absent filter vs explicit unassigned."""

    _instance: ClassVar[_ProjectFilterUnset | None] = None

    def __new__(cls) -> _ProjectFilterUnset:
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance

    def __repr__(self) -> str:
        return "<PROJECT_FILTER_UNSET>"


PROJECT_FILTER_UNSET: Final = _ProjectFilterUnset()


class InvalidMetadataFilterError(ValueError):
    """Raised when all client-supplied metadata filter keys are rejected."""


class ThreadOwnershipConflictError(Exception):
    """Raised when create would overwrite a thread owned by another user."""


class ThreadMetaStore(abc.ABC):
    @abc.abstractmethod
    async def create(
        self,
        thread_id: str,
        *,
        assistant_id: str | None = None,
        user_id: str | None | _AutoSentinel = AUTO,
        display_name: str | None = None,
        metadata: dict | None = None,
        project_id: str | None = None,
    ) -> dict:
        """Create a thread row; when ``project_id`` is set, validate the
        project inside the insert transaction and raise
        ``ProjectNotAssignableError`` on failure (no partial row)."""

    @abc.abstractmethod
    async def claim_unowned(self, thread_id: str, owner: str) -> bool:
        """Atomically claim a legacy row whose owner is ``None``.

        Returns ``True`` only when this call changed ``user_id`` from ``None``
        to ``owner``. Missing and already-owned rows return ``False``.
        """

    @abc.abstractmethod
    async def set_project(self, thread_id: str, project_id: str | None, *, user_id: str | None | _AutoSentinel = AUTO) -> bool:
        """Atomically move a thread into/out of a project (RFC v2 §5.2).

        Returns False when the thread is missing/foreign, or the target
        project is missing/foreign/archived. Must not touch ``updated_at``.
        """

    @abc.abstractmethod
    async def get(self, thread_id: str, *, user_id: str | None | _AutoSentinel = AUTO) -> dict | None:
        pass

    @abc.abstractmethod
    async def search(
        self,
        *,
        metadata: dict[str, Any] | None = None,
        query: str | None = None,
        status: str | None = None,
        archived: bool | None = None,
        project_id: str | None | _ProjectFilterUnset = PROJECT_FILTER_UNSET,
        exclude_managed_workers: bool = False,
        limit: int = 100,
        offset: int = 0,
        user_id: str | None | _AutoSentinel = AUTO,
    ) -> list[dict[str, Any]]:
        """Search threads.

        ``archived=None`` includes all threads; False includes legacy rows
        without a true archive flag. Filtering precedes pagination.

        Results are ordered with pinned threads first
        (``metadata.deerflow_pinned is True``), then by ``updated_at`` and
        ``thread_id`` descending within each group.
        """
        pass

    @abc.abstractmethod
    async def update_display_name(
        self,
        thread_id: str,
        display_name: str,
        *,
        remove_metadata_keys: tuple[str, ...] = (),
        touch: bool = True,
        user_id: str | None | _AutoSentinel = AUTO,
    ) -> None:
        """Set the thread's display name and drop ``remove_metadata_keys``.

        When ``touch`` is ``True`` (default) ``updated_at`` is refreshed, so a
        rename bumps recency ordering like any other change. Pass
        ``touch=False`` for a rename that is housekeeping rather than activity
        (a bulk organize pass), so the sidebar keeps its order.
        """
        pass

    @abc.abstractmethod
    async def update_status(self, thread_id: str, status: str, *, user_id: str | None | _AutoSentinel = AUTO) -> None:
        pass

    @abc.abstractmethod
    async def update_metadata(self, thread_id: str, metadata: dict, *, touch: bool = True, user_id: str | None | _AutoSentinel = AUTO) -> None:
        """Merge ``metadata`` into the thread's metadata field.

        Existing keys are overwritten by the new values; keys absent from
        ``metadata`` are preserved. No-op if the thread does not exist
        or the owner check fails.

        When ``touch`` is ``True`` (default) the row's ``updated_at`` is
        refreshed so the change bumps recency ordering. Pass ``touch=False``
        for metadata that is not conversation activity (e.g. pin/unpin) so the
        thread keeps its place in ``updated_at``-sorted lists.
        """
        pass

    @abc.abstractmethod
    async def update_owner(self, thread_id: str, owner_user_id: str, *, user_id: str | None | _AutoSentinel = AUTO) -> None:
        """Move a thread metadata row to a new owner.

        Intended for trusted internal repair/migration paths. No-op if the
        row does not exist or the caller fails the owner check.
        """
        pass

    @abc.abstractmethod
    async def check_access(self, thread_id: str, user_id: str, *, require_existing: bool = False) -> bool:
        """Check if ``user_id`` has access to ``thread_id``."""
        pass

    @abc.abstractmethod
    async def delete(self, thread_id: str, *, user_id: str | None | _AutoSentinel = AUTO) -> None:
        pass
