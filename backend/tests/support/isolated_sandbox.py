"""An isolated sandbox provider for tests that have no container engine.

Agents get a ``bash`` tool only from a provider that isolates commands, and the
tool refuses any ``LocalSandbox``. This provider wraps the local one: it keeps
its virtual paths and host-backed thread folders, and runs a test's own scripted
commands as a subprocess. It isolates nothing, so it is for tests only.
"""

from __future__ import annotations

from typing import Any

from deerflow.sandbox.local.local_sandbox_provider import LocalSandboxProvider
from deerflow.sandbox.sandbox import Sandbox
from deerflow.sandbox.sandbox_provider import SandboxProvider

_PREFIX = "isolated-test:"


def _delegate(name: str):
    def call(self, *args: Any, **kwargs: Any) -> Any:
        return getattr(self._inner, name)(*args, **kwargs)

    call.__name__ = name
    return call


class _SandboxView(Sandbox):
    def __init__(self, sandbox_id: str, inner: Sandbox) -> None:
        super().__init__(sandbox_id)
        self._inner = inner

    execute_command = _delegate("execute_command")
    read_file = _delegate("read_file")
    download_file = _delegate("download_file")
    list_dir = _delegate("list_dir")
    write_file = _delegate("write_file")
    update_file = _delegate("update_file")
    glob = _delegate("glob")
    grep = _delegate("grep")


class IsolatedTestSandboxProvider(SandboxProvider):
    uses_thread_data_mounts = True
    needs_upload_permission_adjustment = False
    supports_isolated_bash = True
    supports_agent_skill_isolation = True

    def __init__(self) -> None:
        self._local = LocalSandboxProvider()

    def acquire(self, thread_id: str | None = None, *, user_id: str | None = None) -> str:
        return _PREFIX + self._local.acquire(thread_id, user_id=user_id)

    def get(self, sandbox_id: str) -> Sandbox | None:
        inner = self._local.get(sandbox_id.removeprefix(_PREFIX)) if sandbox_id.startswith(_PREFIX) else None
        return None if inner is None else _SandboxView(sandbox_id, inner)

    def release(self, sandbox_id: str) -> None:
        self._local.release(sandbox_id.removeprefix(_PREFIX))

    def reset(self) -> None:
        self._local.reset()
