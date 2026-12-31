"""Send old tool results as one-line pointers to a model with a small or medium window (fork, roadmap item 70).

``tool_result_masking`` decides which results and why; this middleware finds or
writes the file each pointer names and rewrites the request. Only the request
copy changes: ``state["messages"]``, checkpoints, receipts and the UI keep every
result, so a model with a large window, a new boundary or a switched-off setting
sees the full text again.

**A pointer never names a file that is not there.** In this order:

1. the full output ``ToolOutputBudgetMiddleware`` already saved;
2. for a file read, the file itself, which the pointer says may have changed;
3. a copy saved now, by the same code and under the same rules as (1).

When none of them works the result stays in the request. The files are looked up
on every call, because the agent can delete them between two calls. A sandbox
that shares no files with the Gateway would need a command for that, so there
one listing per run answers for all saved files, (2) is left out in favour of a
copy only this code writes, a sandbox the run does not hold is never started,
and one that fails to save a file is not asked again for this model call.

**Place in the chain** (see ``_build_runtime_middlewares``): inner of
``ToolOutputBudgetMiddleware``, which first restores saved outputs from the
shared store; inner of ``LLMErrorHandlingMiddleware``, so a model it switches to
(``fallbacks:``) is judged by its own window; outer of everything that measures
the request (``ContextUsageMiddleware``, the context guards) or wraps results
for the wire. The ``fallback:`` chain is one model object without a known
window, so its requests are left alone.
"""

from __future__ import annotations

import logging
import os
import posixpath
import shlex
from collections.abc import Awaitable, Callable, Mapping
from typing import TYPE_CHECKING, Any, override
from weakref import WeakKeyDictionary

from langchain.agents import AgentState
from langchain.agents.middleware import AgentMiddleware
from langchain.agents.middleware.types import ModelCallResult, ModelRequest, ModelResponse
from langchain_core.messages import ToolMessage

from deerflow.agents.middlewares.context_window_guard_middleware import _tool_name
from deerflow.agents.middlewares.tool_call_args import without_response_chain_id
from deerflow.agents.middlewares.tool_output_budget_middleware import (
    _VIRTUAL_OUTPUTS_BASE,
    _build_externalized_filename,
    _externalize,
    _externalize_to_sandbox,
    _host_path_for_externalized_output,
    _model_outputs_path,
    _StorageDir,
)
from deerflow.agents.middlewares.tool_result_masking import MaskedResult, ToolResultMaskingPolicy, held_sandbox, plain_text, render_pointer
from deerflow.agents.middlewares.tool_transform_meta import MASKED_TRANSFORM_KIND, append_tool_transform
from deerflow.sandbox.lease import run_sync_lifecycle_operation
from deerflow.sandbox.overwrite import unwrap_sandbox
from deerflow.sandbox.sandbox_provider import get_initialized_sandbox_provider, get_sandbox_provider

if TYPE_CHECKING:
    from deerflow.sandbox.sandbox import Sandbox

logger = logging.getLogger(__name__)

_READER_TOOL = "read_file"
# The model call waits for the listing, so a sandbox that hangs may not use the
# ten minutes a command of the agent gets.
_LIST_TIMEOUT_SECONDS = 30.0


class _HostFiles:
    """Thread files the Gateway can see: the local sandbox, or a container with mounts."""

    def __init__(self, outputs_path: str, thread_data: Mapping[str, Any], storage_subdir: str) -> None:
        self._outputs_path = outputs_path
        self._thread_data = thread_data
        self._storage_subdir = storage_subdir

    def has_saved(self, virtual_path: str, *, size: int | None = None) -> bool:
        """Whether the saved output is there, looked up without following a planted link."""
        host_path = _host_path_for_externalized_output(virtual_path, outputs_path=self._outputs_path, storage_subdir=self._storage_subdir)
        if host_path is None:
            return False
        try:
            storage = _StorageDir.open(os.path.dirname(host_path), create=False)
        except OSError:
            return False
        try:
            with storage.open_read(os.path.basename(host_path)) as saved:
                return size is None or os.fstat(saved.fileno()).st_size == size
        except OSError:
            return False
        finally:
            storage.close()

    def has_read_file(self, virtual_path: str) -> bool:
        """Whether the file a call read is still there, inside this thread's own folders."""
        from deerflow.sandbox.tools import resolve_and_validate_user_data_path

        try:
            return os.path.isfile(resolve_and_validate_user_data_path(virtual_path, self._thread_data))
        except (OSError, RuntimeError, TypeError, ValueError):
            # Another mount, or a path that leaves the folder: a copy is safer.
            return False

    def save(self, text: str, *, tool_name: str, tool_call_id: str) -> str | None:
        # The name follows from the content, so an earlier call or an earlier
        # process may have written this very file.
        name = _build_externalized_filename(tool_name=tool_name, tool_call_id=tool_call_id, content=text)
        virtual_path = posixpath.join(_VIRTUAL_OUTPUTS_BASE, self._storage_subdir, name)
        if self.has_saved(virtual_path, size=len(text.encode("utf-8"))):
            return virtual_path
        return _externalize(text, tool_name=tool_name, tool_call_id=tool_call_id, outputs_path=self._outputs_path, storage_subdir=self._storage_subdir)


class _SandboxFiles:
    """Thread files that exist only inside a remote sandbox this run holds."""

    def __init__(self, sandbox: Sandbox, storage_subdir: str, saved: dict[str, int | None]) -> None:
        self._sandbox = sandbox
        self._storage_subdir = storage_subdir
        #: Paths seen in this sandbox client, with their size in bytes when it is known.
        self._saved = saved
        self._failed = False

    @staticmethod
    def list_saved(sandbox: Sandbox, storage_subdir: str) -> dict[str, int | None]:
        """Every saved output with its size, in one command.

        The agent is built anew for every run, so without this the first request
        of each run wrote every copy again, at three commands a file.
        """
        directory = posixpath.join(_VIRTUAL_OUTPUTS_BASE, storage_subdir)
        listing = sandbox.execute_command(f"stat -c '%s %n' {shlex.quote(directory)}/* 2>/dev/null || true", timeout=_LIST_TIMEOUT_SECONDS)
        if not isinstance(listing, str) or listing.lstrip().startswith("Error:"):
            raise RuntimeError(f"The sandbox did not list its saved outputs: {str(listing)[:200]}")
        lines = [line.partition(" ") for line in listing.splitlines()]
        return {path: int(size) for size, _, path in lines if size.isdecimal() and posixpath.dirname(path) == directory}

    def has_saved(self, virtual_path: str) -> bool:
        if virtual_path not in self._saved:
            if self._failed:
                return False
            check = self._sandbox.execute_command(f"test -f {shlex.quote(virtual_path)} && echo OK || echo MISSING")
            if not isinstance(check, str) or check.strip() != "OK":
                return False
            self._saved[virtual_path] = None
        return True

    def has_read_file(self, virtual_path: str) -> bool:
        # The agent moves and deletes its own files, so this would cost one
        # command per file on every model call. A saved copy costs one in all.
        return False

    def save(self, text: str, *, tool_name: str, tool_call_id: str) -> str | None:
        name = _build_externalized_filename(tool_name=tool_name, tool_call_id=tool_call_id, content=text)
        virtual_path = posixpath.join(_VIRTUAL_OUTPUTS_BASE, self._storage_subdir, name)
        # The name holds a digest of the text, so only a write that was cut off differs in size.
        size = len(text.encode("utf-8"))
        if self._saved.get(virtual_path) == size:
            return virtual_path
        if self._failed:
            return None
        saved = _externalize_to_sandbox(text, tool_name=tool_name, tool_call_id=tool_call_id, storage_subdir=self._storage_subdir, sandbox=self._sandbox)
        if saved is None:
            # A sandbox that does not answer would hold the model call up for one
            # timeout per result, and a cancelled run with it.
            self._failed = True
        else:
            self._saved[saved] = size
        return saved


class ToolResultMaskingMiddleware(AgentMiddleware[AgentState]):
    """Replace old tool results in the model request with a pointer to their text."""

    def __init__(self, policy: ToolResultMaskingPolicy, *, app_config: Any | None = None) -> None:
        super().__init__()
        self._policy = policy
        self._app_config = app_config
        self._saved_in_sandbox: WeakKeyDictionary[Sandbox, dict[str, int | None]] = WeakKeyDictionary()

    def release_policy_parameters(self) -> dict[str, object]:
        return self._policy.policy_parameters()

    @override
    def wrap_model_call(
        self,
        request: ModelRequest,
        handler: Callable[[ModelRequest], ModelResponse],
    ) -> ModelCallResult:
        planned = self._plan(request)
        return handler(self._mask(request, planned) if planned else request)

    @override
    async def awrap_model_call(
        self,
        request: ModelRequest,
        handler: Callable[[ModelRequest], Awaitable[ModelResponse]],
    ) -> ModelCallResult:
        planned = self._plan(request)
        if planned:
            # Looks files up and may write some. The worker is waited for, so a
            # cancelled run does not release its sandbox under a write.
            request = await run_sync_lifecycle_operation(self._mask, request, planned)
        return await handler(request)

    def _plan(self, request: ModelRequest) -> list[MaskedResult]:
        try:
            prompt_tokens = self._policy.prompt_tokens_for(request.model, self._app_config)
            if prompt_tokens is None or not isinstance(request.messages, list):
                return []
            return self._policy.plan(request.messages, prompt_tokens)
        except Exception:
            logger.warning("Could not decide which old tool results to mask; sending them all", exc_info=True)
            return []

    def _mask(self, request: ModelRequest, planned: list[MaskedResult]) -> ModelRequest:
        """Rewrite the planned results. Any failure sends what the model would have seen anyway."""
        try:
            files = self._thread_files(request)
            if files is None:
                return request
            reader = _READER_TOOL if any(_tool_name(tool) == _READER_TOOL for tool in request.tools or ()) else None
            stored = _stored_results(request.state)
            messages = list(request.messages)
            masked = 0
            for result in planned:
                pointer = self._pointer(result, stored.get(result.message.id), files, reader)
                if pointer is None or len(pointer) >= len(result.text):
                    continue
                kwargs = dict(result.message.additional_kwargs or {})
                append_tool_transform(kwargs, MASKED_TRANSFORM_KIND, by="ToolResultMaskingMiddleware")
                messages[result.index] = result.message.model_copy(update={"content": pointer, "additional_kwargs": kwargs})
                masked += 1
            if not masked:
                return request
            logger.debug("Masked %d of %d old tool results", masked, len(planned))
            # A provider that continues from a stored response would rebuild the
            # history from its own copy, with every result in it.
            return request.override(messages=[without_response_chain_id(message) for message in messages])
        except Exception:
            logger.warning("Could not mask old tool results; sending them all", exc_info=True)
            return request

    def _pointer(self, result: MaskedResult, stored: ToolMessage | None, files: _HostFiles | _SandboxFiles, reader: str | None) -> str | None:
        # ToolOutputBudgetMiddleware may have shortened the request copy; the
        # stored message still has the text the tool returned.
        text = (plain_text(stored.content) if stored is not None else None) or result.text
        if result.saved_path is not None and files.has_saved(result.saved_path):
            return render_pointer(result, location=result.saved_path, chars=result.saved_chars or len(text), reader=reader)
        if result.read_path is not None and files.has_read_file(result.read_path):
            return render_pointer(result, location=result.read_path, chars=len(text), reader=reader)
        try:
            location = files.save(text, tool_name=result.call.name or "tool", tool_call_id=result.call.call_id)
        except UnicodeEncodeError:
            # A lone surrogate cannot be written, or sent back when read again.
            location = None
        return render_pointer(result, location=location, chars=len(text), reader=reader) if location else None

    def _thread_files(self, request: ModelRequest) -> _HostFiles | _SandboxFiles | None:
        """Where this run's files are, chosen as ToolOutputBudgetMiddleware chooses at tool time."""
        state = request.state if isinstance(request.state, Mapping) else {}
        subdir = self._policy.storage_subdir
        sandbox_state, _ = unwrap_sandbox(state.get("sandbox"))
        sandbox_id = sandbox_state.get("sandbox_id") if isinstance(sandbox_state, Mapping) else None
        # A run without a sandbox does not construct a provider just to save a
        # file, unless the configured one may keep its files elsewhere: then a
        # copy in the host folder would be a path read_file cannot open.
        provider = get_sandbox_provider() if sandbox_id or self._sandbox_may_be_remote() else get_initialized_sandbox_provider()
        if provider is not None and not getattr(provider, "uses_thread_data_mounts", False):
            sandbox = held_sandbox(request.runtime, provider, sandbox_id) if sandbox_id else None
            if sandbox is None:
                return None
            saved = self._saved_in_sandbox.get(sandbox)
            if saved is None:
                saved = self._saved_in_sandbox[sandbox] = _SandboxFiles.list_saved(sandbox, subdir)
            return _SandboxFiles(sandbox, subdir, saved)
        outputs_path = _model_outputs_path(request)
        return _HostFiles(outputs_path, state["thread_data"], subdir) if outputs_path is not None else None

    def _sandbox_may_be_remote(self) -> bool:
        use = getattr(getattr(self._app_config, "sandbox", None), "use", None)
        return isinstance(use, str) and not use.startswith("deerflow.sandbox.local")


def _stored_results(state: Any) -> dict[str, ToolMessage]:
    messages = state.get("messages") if isinstance(state, Mapping) else None
    return {message.id: message for message in messages or () if isinstance(message, ToolMessage) and message.id}
