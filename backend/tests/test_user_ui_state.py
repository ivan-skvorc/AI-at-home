"""Unit tests for the per-user UI-state store (fork feature: durable chat folders).

The sidebar's folder tree used to live only in ``localStorage``, which is
per-browser *and* per-origin — so a tree the user built by hand was silently
"forgotten" whenever site data was cleared, the browser evicted storage for an
insecure-origin site, or the app was reopened on a different origin
(``localhost`` vs. a LAN/Tailscale address, both documented ways to reach this
fork). This store is the durable source of truth the browser reconciles against.
"""

from __future__ import annotations

import json
import logging
import stat
import threading
from pathlib import Path

import pytest

from deerflow.config import json_file_store, user_ui_state
from deerflow.config import paths as paths_module
from deerflow.config.json_file_store import JsonFileStore
from deerflow.config.paths import get_paths


@pytest.fixture(autouse=True)
def _isolated_home(tmp_path, monkeypatch):
    monkeypatch.setenv("DEER_FLOW_HOME", str(tmp_path))
    monkeypatch.setattr(paths_module, "_paths", None)
    user_ui_state.reset_cache_for_tests()
    yield
    monkeypatch.setattr(paths_module, "_paths", None)
    user_ui_state.reset_cache_for_tests()


def test_corrupt_state_file_degrades_to_empty(caplog):
    path = get_paths().user_dir("default") / user_ui_state.UI_STATE_FILENAME
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("{not json", encoding="utf-8")
    user_ui_state.reset_cache_for_tests()
    assert user_ui_state.get_chat_folders("default") == []


# ---------------------------------------------------------------------------
# A file that cannot be read, or not as a JSON object
# ---------------------------------------------------------------------------

DAMAGED = pytest.mark.parametrize(
    "damaged",
    [b'{"chat_folders": [{"id": "f1", "na', b'{"chat_folders": "\xff\xfe"}', b'["not", "an", "object"]', b""],
    ids=["cut short", "not UTF-8", "not an object", "empty"],
)


def _state_file(content: bytes) -> Path:
    path = get_paths().user_dir("default") / user_ui_state.UI_STATE_FILENAME
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content)
    user_ui_state.reset_cache_for_tests()
    return path


def _damaged_copies(path: Path) -> list[Path]:
    return sorted(path.parent.glob(f"{path.name}.damaged-*"))


@pytest.fixture
def unreadable(monkeypatch):
    """Make one file fail to open for reading, as a wrong owner or a bad disk does.

    A patch and not ``chmod``: a permission bit does not stop root.
    """
    blocked: set[Path] = set()
    real_open = Path.open

    def _open(self, mode="r", *args, **kwargs):
        if self in blocked and "r" in mode:
            raise PermissionError(13, "Permission denied", str(self))
        return real_open(self, mode, *args, **kwargs)

    monkeypatch.setattr(Path, "open", _open)
    return blocked


@DAMAGED
def test_a_read_of_a_damaged_file_gives_the_defaults_and_leaves_it_alone(damaged):
    path = _state_file(damaged)
    assert user_ui_state.get_chat_folders("default") == []
    assert user_ui_state.get_auto_title_preference("default") == {"enabled": True}
    assert path.read_bytes() == damaged
    assert _damaged_copies(path) == []


@DAMAGED
def test_a_write_keeps_a_damaged_file_beside_the_new_one(damaged, caplog):
    path = _state_file(damaged)
    path.chmod(0o600)
    mode = stat.S_IMODE(path.stat().st_mode)

    with caplog.at_level(logging.ERROR):
        user_ui_state.set_chat_folders("default", [{"id": "f2", "name": "New"}])

    assert json.loads(path.read_text(encoding="utf-8")) == {"chat_folders": [{"id": "f2", "name": "New"}]}
    [kept] = _damaged_copies(path)
    assert kept.read_bytes() == damaged
    assert stat.S_IMODE(kept.stat().st_mode) & ~mode == 0
    [record] = [record for record in caplog.records if record.levelno == logging.ERROR]
    assert str(path) in record.getMessage() and str(kept) in record.getMessage()


def test_a_second_damaged_file_never_replaces_the_first_copy():
    path = _state_file(b"{first")
    user_ui_state.set_chat_folders("default", [])
    path.write_bytes(b"{second")
    user_ui_state.set_chat_folders("default", [])
    assert sorted(kept.read_bytes() for kept in _damaged_copies(path)) == [b"{first", b"{second"]


def test_a_write_fails_when_the_damaged_file_cannot_be_kept(monkeypatch):
    path = _state_file(b"{not json")

    def _full(*args):
        raise OSError(28, "No space left on device")

    monkeypatch.setattr(json_file_store, "keep_damaged_copy", _full)
    with pytest.raises(OSError, match="No space left"):
        user_ui_state.set_chat_folders("default", [{"id": "f1", "name": "Work"}])
    assert path.read_bytes() == b"{not json"


def test_a_save_retried_after_a_failed_publish_keeps_one_copy(monkeypatch):
    path = _state_file(b"{not json")

    def _full(*args):
        raise OSError(28, "No space left on device")

    with monkeypatch.context() as patched:
        patched.setattr(json_file_store, "publish_bytes_atomically", _full)
        for _ in range(3):
            with pytest.raises(OSError, match="No space left"):
                user_ui_state.set_chat_folders("default", [])
    user_ui_state.set_chat_folders("default", [])
    assert [kept.read_bytes() for kept in _damaged_copies(path)] == [b"{not json"]


def test_several_workers_that_meet_one_damaged_file_keep_one_copy(monkeypatch):
    """Each Gateway worker has its own store, so its in-process lock does not order them."""
    path = _state_file(b"{not json")
    all_read_it = threading.Barrier(4)
    real_keep = json_file_store.keep_damaged_copy

    def _keep(*args):
        all_read_it.wait(timeout=10)
        return real_keep(*args)

    monkeypatch.setattr(json_file_store, "keep_damaged_copy", _keep)
    workers = [threading.Thread(target=JsonFileStore("worker").update, args=(path, lambda data: data.update(a=1))) for _ in range(4)]
    for worker in workers:
        worker.start()
    for worker in workers:
        worker.join(timeout=10)
    assert json.loads(path.read_text(encoding="utf-8")) == {"a": 1}
    assert [kept.read_bytes() for kept in _damaged_copies(path)] == [b"{not json"]


def test_a_write_to_an_unreadable_file_fails_and_leaves_it_alone(unreadable):
    content = b'{"chat_folders": [{"id": "f1", "name": "Work"}]}'
    path = _state_file(content)
    unreadable.add(path)
    with pytest.raises(PermissionError):
        user_ui_state.set_auto_title_preference("default", {"enabled": False})
    unreadable.clear()
    assert path.read_bytes() == content
    assert _damaged_copies(path) == []


def test_an_unreadable_file_answers_defaults_until_it_can_be_read_again(unreadable, caplog):
    """Repairing a permission changes neither the time nor the size of a file,
    so a failure that were cached like an answer would last until a restart."""
    path = _state_file(b'{"auto_title": {"enabled": false}}')
    unreadable.add(path)
    with caplog.at_level(logging.WARNING):
        for _ in range(3):
            assert user_ui_state.get_auto_title_preference("default") == {"enabled": True}
    assert len(caplog.records) == 1
    unreadable.clear()
    assert user_ui_state.get_auto_title_preference("default") == {"enabled": False}


def test_a_folder_list_that_cannot_be_read_is_an_error_and_not_an_empty_list(unreadable):
    """The browser keeps its last good list on a failed read; an empty answer
    would replace that list, and the next folder change would then save it."""
    path = _state_file(b'{"chat_folders": [{"id": "f1", "name": "Work"}]}')
    unreadable.add(path)
    user_ui_state.get_auto_title_preference("default")  # a forgiving read before it must not hide the failure
    with pytest.raises(PermissionError):
        user_ui_state.get_chat_folders("default")


def test_a_device_change_fails_when_the_stored_devices_cannot_be_read(monkeypatch):
    """Adding or removing one device rewrites the whole list from a read of it."""
    device = {"endpoint": "https://push.example/1", "keys": {"p256dh": "a", "auth": "b"}}
    user_ui_state.set_push_subscriptions("default", [device])
    user_ui_state.reset_cache_for_tests()
    path = get_paths().user_dir("default") / user_ui_state.UI_STATE_FILENAME
    real_open = Path.open
    for change in (
        lambda: user_ui_state.add_push_subscription("default", {**device, "endpoint": "https://push.example/2"}),
        lambda: user_ui_state.remove_push_subscription("default", "https://push.example/2"),
    ):
        failures = iter([True])  # only the first read fails, as in a short outage

        def _open(self, *args, _failures=failures, **kwargs):
            if self == path and next(_failures, False):
                raise OSError(5, "Input/output error", str(self))
            return real_open(self, *args, **kwargs)

        with monkeypatch.context() as patched:
            patched.setattr(Path, "open", _open)
            with pytest.raises(OSError, match="Input/output error"):
                change()
    assert user_ui_state.get_push_subscriptions("default") == [device]


def test_write_preserves_unrelated_keys():
    """The file is a per-user UI-state bag; another key must not be clobbered.

    Includes the inert ``chat_tabs`` entry an install written before the
    keep-alive tab strip was removed still carries: it is never read, and a
    folder write must leave it alone rather than rewriting the document.
    """
    path = get_paths().user_dir("default") / user_ui_state.UI_STATE_FILENAME
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"something_else": {"a": 1}, "chat_tabs": [{"key": "k1", "threadId": "t1"}]}), encoding="utf-8")
    user_ui_state.reset_cache_for_tests()

    user_ui_state.set_chat_folders("default", [{"id": "f1", "name": "Work"}])

    data = json.loads(path.read_text(encoding="utf-8"))
    assert data["something_else"] == {"a": 1}
    assert data["chat_tabs"] == [{"key": "k1", "threadId": "t1"}]
    assert data["chat_folders"] == [{"id": "f1", "name": "Work"}]


def test_write_is_atomic_and_leaves_no_temp_file():
    user_ui_state.set_chat_folders("default", [{"id": "f1", "name": "Work"}])
    user_dir = get_paths().user_dir("default")
    assert not list(user_dir.glob("*.tmp"))


def test_out_of_band_edit_is_picked_up():
    """A sibling worker's write must be visible without a restart."""
    user_ui_state.set_chat_folders("default", [{"id": "f1", "name": "Work"}])
    path = get_paths().user_dir("default") / user_ui_state.UI_STATE_FILENAME
    # Rewrite with a different mtime so the signature check invalidates.
    path.write_text(json.dumps({"chat_folders": [{"id": "f2", "name": "Personal"}]}), encoding="utf-8")
    import os

    stat = path.stat()
    os.utime(path, (stat.st_atime, stat.st_mtime + 10))
    assert user_ui_state.get_chat_folders("default") == [{"id": "f2", "name": "Personal"}]


# ---------------------------------------------------------------------------
# Sidebar chat folders (fork feature)
# ---------------------------------------------------------------------------


def _folder(folder_id: str, name: str, parent_id: str | None = None) -> dict:
    folder = {"id": folder_id, "name": name}
    if parent_id is not None:
        folder["parentId"] = parent_id
    return folder


def _chain(length: int) -> list[dict]:
    """A nested chain ``f1 > f2 > ... > fN``, for the depth rules."""
    return [_folder(f"f{i}", f"Level {i}", None if i == 1 else f"f{i - 1}") for i in range(1, length + 1)]


def _depth(folders: list[dict], folder_id: str) -> int:
    """Depth of *folder_id* in *folders*, counting the top level as 1."""
    by_id = {folder["id"]: folder for folder in folders}
    depth = 0
    current = by_id.get(folder_id)
    seen: set[str] = set()
    while current is not None and current["id"] not in seen:
        seen.add(current["id"])
        depth += 1
        parent_id = current.get("parentId")
        current = by_id.get(parent_id) if parent_id else None
    return depth


def test_unset_user_has_no_folders():
    assert user_ui_state.get_chat_folders("default") == []


def test_folders_round_trip_in_display_order_across_a_cache_reset():
    """List order *is* the sidebar order, so it must survive a restart intact."""
    user_ui_state.set_chat_folders("default", [_folder("f1", "Work"), _folder("f2", "Personal")])
    user_ui_state.reset_cache_for_tests()
    assert user_ui_state.get_chat_folders("default") == [_folder("f1", "Work"), _folder("f2", "Personal")]


def test_folders_are_isolated_per_user():
    user_ui_state.set_chat_folders("alice", [_folder("fa", "Alice")])
    assert user_ui_state.get_chat_folders("bob") == []


def test_explicit_empty_folder_list_is_persisted():
    """Deleting the last folder is a real value, not a no-op."""
    user_ui_state.set_chat_folders("default", [_folder("f1", "Work")])
    user_ui_state.set_chat_folders("default", [])
    user_ui_state.reset_cache_for_tests()
    assert user_ui_state.get_chat_folders("default") == []


def test_malformed_folders_are_dropped_not_raised():
    stored = user_ui_state.set_chat_folders(
        "default",
        [
            "not-a-dict",
            {"id": "f1"},  # no name
            {"name": "Nameless id"},  # no id
            {"id": "  ", "name": "blank id"},
            {"id": "f2", "name": "   "},  # blank name
            _folder("  f3  ", "  Work  "),  # trimmed, kept
        ],
    )
    assert stored == [_folder("f3", "Work")]


def test_duplicate_folder_ids_collapse_first_wins():
    stored = user_ui_state.set_chat_folders("default", [_folder("f1", "First"), _folder("f1", "Second")])
    assert stored == [_folder("f1", "First")]


def test_folder_count_is_capped():
    stored = user_ui_state.set_chat_folders(
        "default",
        [_folder(f"f{i}", f"Folder {i}") for i in range(user_ui_state.MAX_CHAT_FOLDERS * 3)],
    )
    assert len(stored) == user_ui_state.MAX_CHAT_FOLDERS


def test_folder_name_is_length_capped():
    stored = user_ui_state.set_chat_folders("default", [_folder("f1", "n" * 500)])
    assert len(stored[0]["name"]) == user_ui_state.MAX_FOLDER_NAME_CHARS


def test_non_list_folder_value_degrades_to_empty():
    path = get_paths().user_dir("default") / user_ui_state.UI_STATE_FILENAME
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"chat_folders": {"f1": "Work"}}), encoding="utf-8")
    user_ui_state.reset_cache_for_tests()
    assert user_ui_state.get_chat_folders("default") == []


def test_folders_and_push_subscriptions_do_not_clobber_each_other():
    """Both keys share one file; each writer must merge, never replace."""
    user_ui_state.set_push_subscriptions("default", [{"endpoint": "https://push.example/1", "keys": {"p256dh": "a", "auth": "b"}}])
    user_ui_state.set_chat_folders("default", [_folder("f1", "Work")])
    user_ui_state.reset_cache_for_tests()
    assert [entry["endpoint"] for entry in user_ui_state.get_push_subscriptions("default")] == ["https://push.example/1"]
    assert user_ui_state.get_chat_folders("default") == [_folder("f1", "Work")]


def test_a_nested_folder_keeps_its_parent_and_a_top_level_one_has_no_key():
    """The absent key is the property: a stored ``parentId: None`` would stop a
    flat list round-tripping byte-for-byte through the tree feature."""
    stored = user_ui_state.set_chat_folders("default", [_folder("f1", "Work"), _folder("f2", "Invoices", "f1")])
    user_ui_state.reset_cache_for_tests()
    assert user_ui_state.get_chat_folders("default") == [
        {"id": "f1", "name": "Work"},
        {"id": "f2", "name": "Invoices", "parentId": "f1"},
    ]
    assert "parentId" not in stored[0]


def test_a_folder_with_an_unknown_parent_is_promoted_not_dropped():
    """Dropping it would take the chats filed inside it out of their folder with
    no way back; promoting it leaves them visible, named and one drag away."""
    stored = user_ui_state.set_chat_folders("default", [_folder("f2", "Invoices", "gone")])
    assert stored == [{"id": "f2", "name": "Invoices"}]


def test_a_parent_cycle_is_broken_rather_than_hiding_the_branch():
    """A cycle is unreachable from every root, so a renderer that walks down from
    the roots silently loses every folder in it — and every chat filed there."""
    stored = user_ui_state.set_chat_folders(
        "default",
        [
            _folder("f1", "One", "f2"),
            _folder("f2", "Two", "f1"),
            _folder("f3", "Self", "f3"),
        ],
    )
    assert sorted(folder["id"] for folder in stored) == ["f1", "f2", "f3"]
    # Every survivor is reachable from a root: no folder is left in a loop.
    for folder in stored:
        assert 1 <= _depth(stored, folder["id"]) <= user_ui_state.MAX_FOLDER_DEPTH


def test_an_over_deep_chain_is_pulled_back_into_range_from_the_top_of_the_breach():
    depth = user_ui_state.MAX_FOLDER_DEPTH
    stored = user_ui_state.set_chat_folders("default", _chain(depth + 2))
    # Nothing is lost, and nothing is left deeper than the limit.
    assert len(stored) == depth + 2
    for folder in stored:
        assert _depth(stored, folder["id"]) <= depth
    # Orphaning the *shallowest* offender fixes the whole tail in one move.
    assert _depth(stored, f"f{depth + 1}") == 1
    assert _depth(stored, f"f{depth + 2}") == 2


def test_a_wrong_typed_parent_degrades_to_a_top_level_folder():
    stored = user_ui_state.set_chat_folders("default", [_folder("f1", "Work"), {"id": "f2", "name": "Invoices", "parentId": 7}])
    assert stored == [{"id": "f1", "name": "Work"}, {"id": "f2", "name": "Invoices"}]


# ---------------------------------------------------------------------------
# Automatic conversation titles (fork feature)
# ---------------------------------------------------------------------------


def test_a_never_set_auto_title_preference_is_on_and_follows_the_operator_model():
    """No ``model_name`` key is the "follow config.yaml" state, not ``""``."""
    assert user_ui_state.get_auto_title_preference("default") == {"enabled": True}


def test_auto_title_preference_round_trips_across_a_cache_reset():
    user_ui_state.set_auto_title_preference("default", {"enabled": False, "model_name": "cheap-model"})
    user_ui_state.reset_cache_for_tests()
    assert user_ui_state.get_auto_title_preference("default") == {"enabled": False, "model_name": "cheap-model"}


def test_auto_title_preference_is_isolated_per_user():
    user_ui_state.set_auto_title_preference("alice", {"enabled": False})
    assert user_ui_state.get_auto_title_preference("bob") == {"enabled": True}


def test_auto_title_set_is_a_replace_so_the_operator_model_can_be_chosen_again():
    user_ui_state.set_auto_title_preference("default", {"enabled": True, "model_name": "cheap-model"})
    assert user_ui_state.set_auto_title_preference("default", {"enabled": True}) == {"enabled": True}
    user_ui_state.reset_cache_for_tests()
    assert user_ui_state.get_auto_title_preference("default") == {"enabled": True}


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        (None, {"enabled": True}),
        ("off", {"enabled": True}),
        ({}, {"enabled": True}),
        # Only a real boolean opts out: an unreadable value must not invent one.
        ({"enabled": "false"}, {"enabled": True}),
        ({"enabled": 0}, {"enabled": True}),
        ({"enabled": False}, {"enabled": False}),
        # "" is "rename without a model call", distinct from an absent key.
        ({"enabled": True, "model_name": ""}, {"enabled": True, "model_name": ""}),
        ({"enabled": True, "model_name": "  cheap-model  "}, {"enabled": True, "model_name": "cheap-model"}),
        # Unusable names drop the key (follow the operator) rather than
        # collapsing into "" (no model call) or a truncated, different name.
        ({"enabled": True, "model_name": "   "}, {"enabled": True}),
        ({"enabled": True, "model_name": None}, {"enabled": True}),
        ({"enabled": True, "model_name": 7}, {"enabled": True}),
        ({"enabled": True, "model_name": "m" * (user_ui_state.MAX_AUTO_TITLE_MODEL_CHARS + 1)}, {"enabled": True}),
        ({"enabled": True, "model_name": "m" * user_ui_state.MAX_AUTO_TITLE_MODEL_CHARS}, {"enabled": True, "model_name": "m" * user_ui_state.MAX_AUTO_TITLE_MODEL_CHARS}),
        ({"enabled": True, "extra": "ignored"}, {"enabled": True}),
    ],
)
def test_auto_title_preference_normalization(raw, expected):
    assert user_ui_state.normalize_auto_title_preference(raw) == expected


def test_a_corrupt_stored_auto_title_value_degrades_to_the_default():
    path = get_paths().user_dir("default") / user_ui_state.UI_STATE_FILENAME
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"auto_title": ["not", "a", "mapping"]}), encoding="utf-8")
    user_ui_state.reset_cache_for_tests()
    assert user_ui_state.get_auto_title_preference("default") == {"enabled": True}


def test_auto_title_and_the_other_ui_state_keys_do_not_clobber_each_other():
    """One ``ui_state.json`` per user holds folders, push devices and this
    preference; every writer merges, so none of them erases another."""
    user_ui_state.set_chat_folders("default", [{"id": "f1", "name": "Work"}])
    user_ui_state.set_push_subscriptions("default", [{"endpoint": "https://push.example/1", "keys": {"p256dh": "a", "auth": "b"}}])

    user_ui_state.set_auto_title_preference("default", {"enabled": False, "model_name": ""})
    user_ui_state.set_chat_folders("default", [{"id": "f1", "name": "Work"}, {"id": "f2", "name": "Personal"}])

    user_ui_state.reset_cache_for_tests()
    assert user_ui_state.get_auto_title_preference("default") == {"enabled": False, "model_name": ""}
    assert [folder["id"] for folder in user_ui_state.get_chat_folders("default")] == ["f1", "f2"]
    assert [entry["endpoint"] for entry in user_ui_state.get_push_subscriptions("default")] == ["https://push.example/1"]


def test_mutating_a_returned_auto_title_value_does_not_change_the_stored_one():
    """The written dict doubles as the cache entry; a caller that edits its
    result must not change what the next run reads."""
    stored = user_ui_state.set_auto_title_preference("default", {"enabled": False})
    stored["enabled"] = True
    assert user_ui_state.get_auto_title_preference("default") == {"enabled": False}
