"""Restored tool outputs retain the mounted sandbox's file access contract."""

import json
import os
import stat
import subprocess
import sys
from types import SimpleNamespace

import pytest

from deerflow.agents.middlewares import tool_output_budget_middleware as mw


@pytest.mark.skipif(os.name == "nt", reason="POSIX permission bits are not available on Windows")
@pytest.mark.parametrize("mask", [0o000, 0o022, 0o002, 0o077], ids=["unmasked", "default", "group-shared", "private"])
@pytest.mark.parametrize("hook", ["sync", "async"])
def test_blob_restore_keeps_outputs_owner_only(tmp_path, mask, hook):
    # umask is process-global: isolate changes from middleware worker threads.
    script = """
import asyncio
import json
import os
from pathlib import Path
import stat
import sys
from types import SimpleNamespace

from langchain.agents.middleware.types import ModelRequest
from langchain_core.messages import ToolMessage
from deerflow.agents.middlewares import tool_output_budget_middleware as mw
from deerflow.config.tool_output_config import ToolOutputConfig
from deerflow.storage.backends.local_fs import LocalFsBlobStore

root = Path(sys.argv[1])
os.umask(int(sys.argv[2]))
store = LocalFsBlobStore(root / "blobs")
mw.get_blob_store_if_enabled = lambda: store
content = "complete tool output\\n" * 2000
producer_outputs = root / "gateway-a" / "outputs"
runtime = SimpleNamespace(state={"thread_data": {"outputs_path": str(producer_outputs)}}, context={"thread_id": "thread-1"}, config={})
tool_request = SimpleNamespace(tool_call={"name": "remote_executor", "id": "call-1"}, runtime=runtime)
middleware = mw.ToolOutputBudgetMiddleware(config=ToolOutputConfig(max_chars=1000, externalize_min_chars=1000))
message = middleware.wrap_tool_call(tool_request, lambda request: ToolMessage(content=content, name="remote_executor", tool_call_id="call-1"))
assert mw.TOOL_OUTPUT_BLOB_KEY in message.additional_kwargs
payload = message.additional_kwargs[mw.TOOL_OUTPUT_BLOB_KEY]
relative = Path(payload["storage_subdir"]) / payload["virtual_path"].rsplit("/", 1)[1]
original = producer_outputs / relative
assert original.read_bytes() == content.encode()
modes = [stat.S_IMODE(original.stat().st_mode)]
# Recover only the checkpointed message and a shared real blob store.
restored_message = ToolMessage.model_validate_json(message.model_dump_json())
for scenario in ("missing", "mismatched"):
    outputs = root / scenario / "outputs"
    destination = outputs / relative
    if scenario == "mismatched":
        destination.parent.mkdir(parents=True)
        destination.write_bytes(b"stale output")
    request = ModelRequest(model=None, messages=[restored_message], tools=[], state={"thread_data": {"outputs_path": str(outputs)}})
    def handler(prepared):
        assert destination.read_bytes() == content.encode()
        modes.append(stat.S_IMODE(destination.stat().st_mode))
        return []
    if sys.argv[3] == "async":
        async def async_handler(prepared):
            return handler(prepared)
        asyncio.run(middleware.awrap_model_call(request, async_handler))
    else:
        middleware.wrap_model_call(request, handler)
    assert list(destination.parent.iterdir()) == [destination]
print(json.dumps({"modes": modes}))
"""
    completed = subprocess.run([sys.executable, "-c", script, str(tmp_path), str(mask), hook], capture_output=True, text=True, timeout=30, check=True)
    assert json.loads(completed.stdout)["modes"] == [0o600] * 3


def test_restore_creation_collision_preserves_other_writers_temp(tmp_path, monkeypatch):
    destination = tmp_path / "output.txt"
    destination.write_bytes(b"previous complete output")
    other_temp = tmp_path / ".tool-output-collision.tmp"
    other_temp.write_bytes(b"another writer's pending output")
    monkeypatch.setattr(mw, "uuid", SimpleNamespace(uuid4=lambda: SimpleNamespace(hex="collision")))

    assert mw._write_restored_output(str(destination), b"replacement") is False

    assert destination.read_bytes() == b"previous complete output"
    assert other_temp.read_bytes() == b"another writer's pending output"
    assert set(tmp_path.iterdir()) == {destination, other_temp}


@pytest.mark.parametrize("operation", ["fsync", "replace"])
def test_restore_failure_preserves_published_output_and_cleans_owned_temp(tmp_path, monkeypatch, operation):
    destination = tmp_path / "output.txt"
    destination.write_bytes(b"previous complete output")

    def fail(*args, **kwargs):
        raise OSError("storage unavailable")

    monkeypatch.setattr(mw.os, operation, fail)

    assert mw._write_restored_output(str(destination), b"replacement") is False

    assert destination.read_bytes() == b"previous complete output"
    assert list(tmp_path.iterdir()) == [destination]


# Fork: the Docker stack's Gateway writes as root and the AIO sandbox reads as uid 1000.
_MOUNTED_CONTAINER = SimpleNamespace(uses_thread_data_mounts=True, needs_upload_permission_adjustment=True)
_LOCAL = SimpleNamespace(uses_thread_data_mounts=True, needs_upload_permission_adjustment=False)
_REMOTE = SimpleNamespace(uses_thread_data_mounts=False, needs_upload_permission_adjustment=True)


@pytest.mark.skipif(os.name == "nt", reason="POSIX permission bits are not available on Windows")
@pytest.mark.parametrize(
    ("provider", "bound", "mode"),
    [
        (_MOUNTED_CONTAINER, None, 0o644),
        # Saved before the first sandbox tool constructs the bound provider.
        (None, "aio", 0o644),
        (_LOCAL, "aio", 0o600),
        (_REMOTE, None, 0o600),
        (None, "local", 0o600),
        (None, None, 0o600),
    ],
    ids=["mounted-container", "bound-not-started", "local", "remote", "bound-local", "no-sandbox"],
)
def test_a_mounted_sandbox_can_read_saved_and_restored_output(tmp_path, monkeypatch, provider, bound, mode):
    monkeypatch.setattr(mw, "get_initialized_sandbox_provider", lambda: provider)
    monkeypatch.setattr(mw, "get_active_sandbox_binding", lambda: SimpleNamespace(provider_id=bound) if bound else None)

    virtual_path = mw._externalize("full output", tool_name="web_search", tool_call_id="c1", outputs_path=str(tmp_path), storage_subdir="sub")
    restored = tmp_path / "sub" / "restored.txt"
    assert mw._write_restored_output(str(restored), b"full output") is True

    saved = tmp_path / "sub" / virtual_path.rsplit("/", 1)[1]
    assert [stat.S_IMODE(path.stat().st_mode) for path in (saved, restored)] == [mode, mode]


@pytest.mark.skipif(os.name == "nt", reason="POSIX permission bits are not available on Windows")
def test_the_sandbox_read_bits_do_not_reach_a_planted_link(tmp_path, monkeypatch):
    monkeypatch.setattr(mw, "get_initialized_sandbox_provider", lambda: _MOUNTED_CONTAINER)
    secret = tmp_path / "gateway-secret"
    secret.write_text("secret")
    secret.chmod(0o600)
    storage = tmp_path / "outputs" / "sub"
    storage.mkdir(parents=True)
    destination = storage / "output.txt"
    destination.symlink_to(secret)

    assert mw._write_restored_output(str(destination), b"restored") is True

    assert stat.S_IMODE(secret.stat().st_mode) == 0o600
    assert secret.read_text() == "secret"
    assert not destination.is_symlink()
    assert stat.S_IMODE(destination.stat().st_mode) == 0o644
