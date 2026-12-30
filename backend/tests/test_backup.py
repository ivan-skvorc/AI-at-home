"""Tests for scripts/backup.py — whole-instance backup and restore (roadmap item 8).

The load-bearing behaviors, in rough order of how badly getting them wrong hurts:

1. Credentials are excluded by default. A backup that quietly widens credential
   exposure is worse than no backup.
2. `--include-secrets` produces an owner-only archive, or nothing at all.
3. Restore refuses to write underneath a running stack.
4. Restore cannot be walked out of the target directory by a crafted archive.
5. File modes survive the round trip (0700/0600 credential dirs stay that way).
6. A SQLite database is archived as one consistent snapshot, even while the
   Gateway writes to it.
7. A backup is complete or it does not exist: an unreadable path stops it.
8. Thread files stay reachable when an archive from before the Gateway's
   one-time thread-folder rename is restored after it.
"""

from __future__ import annotations

import importlib.util
import json
import os
import sqlite3
import stat
import tarfile
from pathlib import Path

import pytest

from deerflow.config.paths import thread_directory_name
from deerflow.persistence.thread_meta.directory_upgrade import upgrade_thread_bucket, upgrade_user_thread_root

REPO_ROOT = Path(__file__).resolve().parents[2]
SCRIPT_PATH = REPO_ROOT / "scripts" / "backup.py"


def _load_script():
    spec = importlib.util.spec_from_file_location("deerflow_backup", SCRIPT_PATH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


backup = _load_script()


@pytest.fixture
def instance(tmp_path: Path) -> Path:
    """A minimal but realistic instance layout."""
    root = tmp_path / "deer-flow"
    home = root / "backend" / ".deer-flow"
    (home / "users" / "default" / "threads" / "t1" / "user-data" / "workspace").mkdir(parents=True)
    (home / "users" / "default" / "integrations" / "lark" / "config").mkdir(parents=True)

    (root / "config.yaml").write_text("config_version: 34\nmodels: []\n", encoding="utf-8")
    (root / "extensions_config.json").write_text(json.dumps({"skills": {}}), encoding="utf-8")
    (root / ".env").write_text("ANTHROPIC_API_KEY=sk-ant-real-secret\n", encoding="utf-8")

    (root / "skills" / "custom" / "my-skill").mkdir(parents=True)
    (root / "skills" / "custom" / "my-skill" / "SKILL.md").write_text("---\nname: my-skill\n---\n", encoding="utf-8")
    (root / "skills" / "public" / "builtin").mkdir(parents=True)
    (root / "skills" / "public" / "builtin" / "SKILL.md").write_text("---\nname: builtin\n---\n", encoding="utf-8")

    (home / "users" / "default" / "memory.json").write_text('{"version": 2}', encoding="utf-8")
    (home / "users" / "default" / "ui_state.json").write_text('{"chat_folders": []}', encoding="utf-8")
    (home / "runtime_settings.json").write_text('{"multi_user_mode": false}', encoding="utf-8")
    for name in ("aux_usage.sqlite3", "deerflow.sqlite3"):
        with sqlite3.connect(home / name) as db:
            db.execute("CREATE TABLE t (v INTEGER)")
        db.close()
    (home / "users" / "default" / "threads" / "t1" / "user-data" / "workspace" / "note.md").write_text("hi", encoding="utf-8")

    creds = home / "users" / "default" / "integrations" / "lark" / "config" / "app.json"
    creds.write_text('{"appSecret": "very-secret"}', encoding="utf-8")
    creds.chmod(0o600)
    (home / "users" / "default" / "integrations").chmod(0o700)
    return root


def _members(archive: Path) -> set[str]:
    with tarfile.open(archive, "r:gz") as tar:
        return {m.name for m in tar.getmembers()}


# ---------------------------------------------------------------------------
# What goes in
# ---------------------------------------------------------------------------


class TestCreate:
    def test_includes_the_state_a_personal_instance_accumulates(self, instance, tmp_path):
        archive = backup.create_backup(instance, tmp_path / "out")
        names = _members(archive)
        assert any(n.endswith("config.yaml") for n in names)
        assert any(n.endswith("extensions_config.json") for n in names)
        assert any("memory.json" in n for n in names)
        assert any("ui_state.json" in n for n in names)
        assert any("runtime_settings.json" in n for n in names)
        assert any("aux_usage.sqlite3" in n for n in names)
        assert any("deerflow.sqlite3" in n for n in names)
        assert any("note.md" in n for n in names)
        assert any("skills/custom/my-skill/SKILL.md" in n for n in names)

    def test_public_skills_are_not_backed_up(self, instance, tmp_path):
        # They are committed to the repo; a restore onto a clean checkout has them.
        archive = backup.create_backup(instance, tmp_path / "out")
        assert not any("skills/public" in n for n in _members(archive))

    def test_rebuildable_skill_copies_are_not_backed_up(self, instance, tmp_path):
        thread = instance / "backend" / ".deer-flow" / "users" / "default" / "threads" / "t1"
        for view in ("skills_view", "subagent_skills_views/skill.x"):
            (thread / view / "public" / "s").mkdir(parents=True)
            (thread / view / "public" / "s" / "SKILL.md").write_text("---\nname: s\n---\n", encoding="utf-8")
        names = _members(backup.create_backup(instance, tmp_path / "out"))
        assert not any("skills_view" in n for n in names)

    def test_credentials_are_excluded_by_default(self, instance, tmp_path):
        archive = backup.create_backup(instance, tmp_path / "out")
        names = _members(archive)
        assert not any("integrations" in n for n in names)
        assert not any(n.endswith(".env") for n in names)

    def test_the_manifest_records_that_secrets_were_excluded(self, instance, tmp_path):
        archive = backup.create_backup(instance, tmp_path / "out")
        with tarfile.open(archive, "r:gz") as tar:
            manifest = json.loads(tar.extractfile(f"{backup.ARCHIVE_ROOT}/{backup.MANIFEST_NAME}").read())
        assert manifest["includes_secrets"] is False
        assert manifest["version"] == backup.MANIFEST_VERSION
        assert "excluded" in manifest
        assert any("integrations" in entry for entry in manifest["excluded"])

    def test_a_missing_env_file_is_not_reported_as_excluded(self, instance, tmp_path):
        (instance / ".env").unlink()
        archive = backup.create_backup(instance, tmp_path / "out")
        with tarfile.open(archive, "r:gz") as tar:
            manifest = json.loads(tar.extractfile(f"{backup.ARCHIVE_ROOT}/{backup.MANIFEST_NAME}").read())
        assert ".env" not in manifest["excluded"]

    def test_include_secrets_opts_in_explicitly(self, instance, tmp_path):
        archive = backup.create_backup(instance, tmp_path / "out", include_secrets=True)
        names = _members(archive)
        assert any("integrations" in n and "app.json" in n for n in names)
        assert any(n.endswith(".env") for n in names)

    def test_a_secret_bearing_archive_is_owner_only(self, instance, tmp_path):
        archive = backup.create_backup(instance, tmp_path / "out", include_secrets=True)
        mode = stat.S_IMODE(archive.stat().st_mode)
        assert mode == 0o600, oct(mode)

    def test_a_secret_free_archive_is_still_not_world_readable(self, instance, tmp_path):
        archive = backup.create_backup(instance, tmp_path / "out")
        mode = stat.S_IMODE(archive.stat().st_mode)
        assert not (mode & 0o077), oct(mode)

    def test_archive_name_is_timestamped(self, instance, tmp_path):
        archive = backup.create_backup(instance, tmp_path / "out")
        assert archive.name.startswith("deerflow-backup-")
        assert archive.name.endswith(".tar.gz")

    def test_file_modes_are_recorded_in_the_archive(self, instance, tmp_path):
        archive = backup.create_backup(instance, tmp_path / "out", include_secrets=True)
        with tarfile.open(archive, "r:gz") as tar:
            member = next(m for m in tar.getmembers() if m.name.endswith("integrations/lark/config/app.json"))
            assert stat.S_IMODE(member.mode) == 0o600


# ---------------------------------------------------------------------------
# Complete or not at all
# ---------------------------------------------------------------------------


@pytest.fixture
def deny(monkeypatch):
    """Make paths unreadable the way root-owned ones are, also for a test run as root."""
    denied: set[Path] = set()
    real_open, real_scandir = Path.open, os.scandir

    def checked_open(self, *args, **kwargs):
        if self in denied:
            raise PermissionError(13, "Permission denied", str(self))
        return real_open(self, *args, **kwargs)

    def checked_scandir(path="."):
        if not isinstance(path, int) and Path(path) in denied:
            raise PermissionError(13, "Permission denied", str(path))
        return real_scandir(path)

    monkeypatch.setattr(Path, "open", checked_open)
    monkeypatch.setattr(os, "scandir", checked_scandir)
    return denied.add


class TestCompleteOrNothing:
    def test_unreadable_paths_stop_the_backup_and_are_all_named(self, instance, tmp_path, deny, capsys):
        home = instance / "backend" / ".deer-flow"
        deny(home / "users" / "default" / "threads")
        deny(home / "runtime_settings.json")

        assert backup.main(["create", "--project-root", str(instance), "--output-dir", str(tmp_path / "out")]) == 1

        error = capsys.readouterr().err
        assert "backend/.deer-flow/users/default/threads/ (Permission denied)" in error
        assert "backend/.deer-flow/runtime_settings.json (Permission denied)" in error
        assert "sudo" in error
        assert list((tmp_path / "out").iterdir()) == []

    def test_an_unreadable_credential_folder_stops_only_a_backup_that_carries_it(self, instance, tmp_path, deny):
        deny(instance / "backend" / ".deer-flow" / "users" / "default" / "integrations")

        manifest = backup.inspect_backup(backup.create_backup(instance, tmp_path / "out"))
        assert "backend/.deer-flow/users/default/integrations/" in manifest["excluded"]
        with pytest.raises(backup.BackupError, match="integrations"):
            backup.create_backup(instance, tmp_path / "secret", include_secrets=True)

    def test_a_failure_while_writing_leaves_no_archive_behind(self, instance, tmp_path, monkeypatch):
        real_add = tarfile.TarFile.add

        def add_or_fail(self, name, arcname=None, recursive=True, **kwargs):
            if arcname.endswith("/note.md"):
                raise OSError("unexpected end of data")
            real_add(self, name, arcname=arcname, recursive=recursive, **kwargs)

        monkeypatch.setattr(tarfile.TarFile, "add", add_or_fail)
        with pytest.raises(backup.BackupError, match="note.md"):
            backup.create_backup(instance, tmp_path / "out")
        assert list((tmp_path / "out").iterdir()) == []

    def test_a_file_deleted_during_the_backup_does_not_stop_it(self, instance, tmp_path, monkeypatch):
        # The Gateway keeps running and removes its temporary files.
        note = instance / "backend" / ".deer-flow" / "users" / "default" / "threads" / "t1" / "user-data" / "workspace" / "note.md"
        real_open = tarfile.open

        def open_after_delete(*args, **kwargs):
            note.unlink(missing_ok=True)
            return real_open(*args, **kwargs)

        monkeypatch.setattr(tarfile, "open", open_after_delete)
        names = _members(backup.create_backup(instance, tmp_path / "out"))
        assert any("memory.json" in n for n in names)
        assert not any("note.md" in n for n in names)


# ---------------------------------------------------------------------------
# Database handling
# ---------------------------------------------------------------------------


def _live_wal_db(path: Path, rows: int) -> sqlite3.Connection:
    """A WAL database whose committed rows sit in the -wal, not the main file —
    the state a running Gateway leaves between checkpoints."""
    db = sqlite3.connect(path, isolation_level=None)
    db.execute("PRAGMA journal_mode=WAL")
    db.execute("PRAGMA wal_autocheckpoint=0")
    db.execute("CREATE TABLE IF NOT EXISTS t (v INTEGER)")
    db.executemany("INSERT INTO t VALUES (?)", [(i,) for i in range(rows)])
    return db


def _count(path: Path) -> tuple[str, int]:
    with sqlite3.connect(path) as db:
        return db.execute("PRAGMA integrity_check").fetchone()[0], db.execute("SELECT count(*) FROM t").fetchone()[0]


class TestDatabaseBackend:
    def test_sqlite_file_is_copied_as_part_of_the_home_tree(self, instance, tmp_path):
        archive = backup.create_backup(instance, tmp_path / "out")
        assert any("deerflow.sqlite3" in n for n in _members(archive))

    def test_a_write_landing_mid_archive_cannot_split_the_database(self, instance, tmp_path, monkeypatch):
        # The Gateway keeps writing while `make backup` runs. Here a write and
        # a checkpoint land right after the main file went into the tar: a
        # file-by-file copy then pairs the pre-checkpoint main file with the
        # emptied -wal, and the 50 rows committed before the backup started
        # are gone from the archive.
        db_path = instance / "backend" / ".deer-flow" / "deerflow.sqlite3"
        live = _live_wal_db(db_path, rows=50)
        # The script reads a folder in sorted order, so the main file comes
        # before its -wal, the order that loses data.
        real_add = tarfile.TarFile.add

        def add_then_write(self, name, arcname=None, recursive=True, **kwargs):
            real_add(self, name, arcname=arcname, recursive=recursive, **kwargs)
            if arcname and arcname.endswith("/deerflow.sqlite3"):
                live.executemany("INSERT INTO t VALUES (?)", [(i,) for i in range(7)])
                live.execute("PRAGMA wal_checkpoint(TRUNCATE)")

        monkeypatch.setattr(tarfile.TarFile, "add", add_then_write)
        archive = backup.create_backup(instance, tmp_path / "out")
        live.close()

        target = tmp_path / "restored"
        backup.restore_backup(archive, target, is_running=lambda: [])
        assert _count(target / "backend" / ".deer-flow" / "deerflow.sqlite3") == ("ok", 50)

    def test_wal_sidecars_are_not_archived(self, instance, tmp_path):
        live = _live_wal_db(instance / "backend" / ".deer-flow" / "deerflow.sqlite3", rows=3)
        try:
            names = _members(backup.create_backup(instance, tmp_path / "out"))
        finally:
            live.close()
        assert any(n.endswith("/deerflow.sqlite3") for n in names)
        assert not any(n.endswith(("-wal", "-shm", "-journal")) for n in names)

    def test_the_snapshot_never_writes_to_the_live_database(self, instance, tmp_path):
        db_path = instance / "backend" / ".deer-flow" / "deerflow.sqlite3"
        live = _live_wal_db(db_path, rows=3)
        wal = db_path.with_name(db_path.name + "-wal")
        before = wal.read_bytes()
        try:
            backup.create_backup(instance, tmp_path / "out")
            assert wal.read_bytes() == before  # no checkpoint forced by the backup
        finally:
            live.close()

    def test_a_backup_run_as_root_keeps_the_owner_of_the_database(self, instance, tmp_path, monkeypatch):
        changed = []
        monkeypatch.setattr(backup.os, "geteuid", lambda: 0, raising=False)
        monkeypatch.setattr(backup.os, "chown", lambda path, uid, gid: changed.append((Path(path).name, uid, gid)), raising=False)
        backup.create_backup(instance, tmp_path / "out")
        source = (instance / "backend" / ".deer-flow" / "deerflow.sqlite3").stat()
        assert ("deerflow.sqlite3", source.st_uid, source.st_gid) in changed

    def test_restore_drops_a_stale_wal_beside_the_restored_snapshot(self, instance, tmp_path):
        archive = backup.create_backup(instance, tmp_path / "out")
        target = tmp_path / "target"
        home = target / "backend" / ".deer-flow"
        home.mkdir(parents=True)
        # Left behind by a crash of the old instance: SQLite would replay it
        # onto the restored file.
        stale = _live_wal_db(home / "deerflow.sqlite3", rows=9)
        stale.close()
        for suffix in ("-wal", "-shm"):
            (home / f"deerflow.sqlite3{suffix}").write_bytes(b"stale")

        backup.restore_backup(archive, target, is_running=lambda: [])

        assert not (home / "deerflow.sqlite3-wal").exists()
        assert not (home / "deerflow.sqlite3-shm").exists()
        assert _count(home / "deerflow.sqlite3") == ("ok", 0)

    def test_a_crafted_manifest_cannot_delete_outside_the_target(self, tmp_path):
        outside = tmp_path / "victim.db-wal"
        outside.write_text("keep me", encoding="utf-8")
        archive = tmp_path / "crafted.tar.gz"
        manifest = {"version": backup.MANIFEST_VERSION, "includes_secrets": False, "database_backend": "sqlite", "file_count": 0, "excluded": [], "sqlite_snapshots": ["../victim.db"]}
        payload = tmp_path / "manifest.json"
        payload.write_text(json.dumps(manifest), encoding="utf-8")
        with tarfile.open(archive, "w:gz") as tar:
            tar.add(payload, arcname=f"{backup.ARCHIVE_ROOT}/{backup.MANIFEST_NAME}")

        backup.restore_backup(archive, tmp_path / "target", is_running=lambda: [])
        assert outside.read_text(encoding="utf-8") == "keep me"

    def test_an_unreadable_sqlite_file_is_still_carried_and_named(self, instance, tmp_path, capsys):
        broken = instance / "backend" / ".deer-flow" / "broken.sqlite3"
        broken.write_bytes(b"SQLite format 3\x00" + b"\xff" * 64)
        archive = backup.create_backup(instance, tmp_path / "out")
        assert any(n.endswith("/broken.sqlite3") for n in _members(archive))
        manifest = backup.inspect_backup(archive)
        assert manifest["sqlite_copied_raw"] == ["backend/.deer-flow/broken.sqlite3"]
        assert "broken.sqlite3" in capsys.readouterr().err

    def test_a_database_copied_as_is_keeps_its_wal(self, instance, tmp_path, monkeypatch, capsys):
        # A user who may read a root-owned folder but not write to it: SQLite
        # needs a -shm there to open a WAL database after a crash.
        db_path = instance / "backend" / ".deer-flow" / "deerflow.sqlite3"
        live = _live_wal_db(db_path, rows=50)

        def cannot_open(source, destination):
            raise sqlite3.OperationalError("unable to open database file")

        monkeypatch.setattr(backup, "_snapshot_sqlite", cannot_open)
        archive = backup.create_backup(instance, tmp_path / "out")
        live.close()
        assert "deerflow.sqlite3" in capsys.readouterr().err

        backup.restore_backup(archive, tmp_path / "restored", is_running=lambda: [])
        assert _count(tmp_path / "restored" / "backend" / ".deer-flow" / "deerflow.sqlite3") == ("ok", 50)

    def test_postgres_is_dumped_explicitly(self, instance, tmp_path):
        (instance / "config.yaml").write_text(
            "database:\n  backend: postgres\n  url: postgresql://u:p@localhost/deerflow\n",
            encoding="utf-8",
        )
        calls = []

        def fake_dump(url, destination):
            calls.append(url)
            destination.write_text("-- pg_dump output\n", encoding="utf-8")
            return True

        archive = backup.create_backup(instance, tmp_path / "out", pg_dump=fake_dump)
        assert calls and calls[0].startswith("postgresql://")
        assert any(n.endswith(backup.PG_DUMP_NAME) for n in _members(archive))

    def test_a_failed_postgres_dump_aborts_rather_than_shipping_a_partial_backup(self, instance, tmp_path):
        (instance / "config.yaml").write_text("database:\n  backend: postgres\n  url: postgresql://u:p@h/db\n", encoding="utf-8")

        def failing_dump(url, destination):
            return False

        with pytest.raises(backup.BackupError, match="pg_dump"):
            backup.create_backup(instance, tmp_path / "out", pg_dump=failing_dump)

    def test_the_manifest_names_the_database_backend(self, instance, tmp_path):
        archive = backup.create_backup(instance, tmp_path / "out")
        with tarfile.open(archive, "r:gz") as tar:
            manifest = json.loads(tar.extractfile(f"{backup.ARCHIVE_ROOT}/{backup.MANIFEST_NAME}").read())
        assert manifest["database_backend"] == "sqlite"


# ---------------------------------------------------------------------------
# Restore safety
# ---------------------------------------------------------------------------


class TestRestoreSafety:
    def test_refuses_while_the_stack_is_running(self, instance, tmp_path):
        archive = backup.create_backup(instance, tmp_path / "out")
        with pytest.raises(backup.BackupError, match="running"):
            backup.restore_backup(archive, instance, is_running=lambda: ["Gateway (127.0.0.1:8001)"])

    def test_the_refusal_names_what_is_running_and_how_to_stop_it(self, instance, tmp_path):
        archive = backup.create_backup(instance, tmp_path / "out")
        with pytest.raises(backup.BackupError) as excinfo:
            backup.restore_backup(archive, instance, is_running=lambda: ["Gateway (127.0.0.1:8001)"])
        assert "8001" in str(excinfo.value)
        assert "make stop" in str(excinfo.value)

    def test_force_overrides_the_running_check(self, instance, tmp_path):
        archive = backup.create_backup(instance, tmp_path / "out")
        target = tmp_path / "restored"
        backup.restore_backup(archive, target, is_running=lambda: ["Gateway"], force=True)
        assert (target / "config.yaml").exists()

    def _evil_archive(self, tmp_path: Path, arcname: str, name: str) -> Path:
        """A well-formed archive — valid manifest and all — carrying one bad member.

        The manifest is real on purpose: an archive that fails the manifest gate
        never reaches the path check, so testing without one would assert
        nothing about traversal defense.
        """
        archive = tmp_path / name
        payload = tmp_path / "payload"
        payload.write_text("pwned", encoding="utf-8")
        manifest = tmp_path / "manifest.json"
        manifest.write_text(
            json.dumps({"version": backup.MANIFEST_VERSION, "includes_secrets": False, "database_backend": "sqlite", "file_count": 1, "excluded": []}),
            encoding="utf-8",
        )
        with tarfile.open(archive, "w:gz") as tar:
            tar.add(manifest, arcname=f"{backup.ARCHIVE_ROOT}/{backup.MANIFEST_NAME}")
            tar.add(payload, arcname=arcname)
        return archive

    def test_a_traversing_member_is_refused(self, tmp_path):
        archive = self._evil_archive(tmp_path, f"{backup.ARCHIVE_ROOT}/../../escaped.txt", "evil.tar.gz")
        with pytest.raises(backup.BackupError, match="unsafe"):
            backup.restore_backup(archive, tmp_path / "target", is_running=lambda: [])
        assert not (tmp_path.parent / "escaped.txt").exists()

    def test_an_absolute_member_is_refused(self, tmp_path):
        archive = self._evil_archive(tmp_path, "/etc/deerflow-pwned", "evil2.tar.gz")
        with pytest.raises(backup.BackupError, match="unsafe"):
            backup.restore_backup(archive, tmp_path / "target", is_running=lambda: [])

    def test_a_member_outside_the_archive_root_is_refused(self, tmp_path):
        archive = self._evil_archive(tmp_path, "elsewhere/payload.txt", "evil3.tar.gz")
        with pytest.raises(backup.BackupError, match="unsafe"):
            backup.restore_backup(archive, tmp_path / "target", is_running=lambda: [])

    def test_an_archive_without_a_manifest_is_refused(self, tmp_path):
        archive = tmp_path / "notours.tar.gz"
        payload = tmp_path / "payload"
        payload.write_text("x", encoding="utf-8")
        with tarfile.open(archive, "w:gz") as tar:
            tar.add(payload, arcname=f"{backup.ARCHIVE_ROOT}/random.txt")
        with pytest.raises(backup.BackupError, match="manifest"):
            backup.restore_backup(archive, tmp_path / "target", is_running=lambda: [])


# ---------------------------------------------------------------------------
# Round trip
# ---------------------------------------------------------------------------


class TestRoundTrip:
    def test_state_lands_intact_on_a_clean_target(self, instance, tmp_path):
        archive = backup.create_backup(instance, tmp_path / "out")
        target = tmp_path / "clean"
        target.mkdir()
        backup.restore_backup(archive, target, is_running=lambda: [])

        assert (target / "config.yaml").read_text(encoding="utf-8").startswith("config_version: 34")
        assert (target / "extensions_config.json").exists()
        assert (target / "skills" / "custom" / "my-skill" / "SKILL.md").exists()
        home = target / "backend" / ".deer-flow"
        assert json.loads((home / "runtime_settings.json").read_text())["multi_user_mode"] is False
        assert (home / "users" / "default" / "memory.json").exists()
        assert (home / "users" / "default" / "threads" / "t1" / "user-data" / "workspace" / "note.md").read_text() == "hi"

    def test_credential_modes_survive_the_round_trip(self, instance, tmp_path):
        archive = backup.create_backup(instance, tmp_path / "out", include_secrets=True)
        target = tmp_path / "clean2"
        backup.restore_backup(archive, target, is_running=lambda: [])
        restored = target / "backend" / ".deer-flow" / "users" / "default" / "integrations" / "lark" / "config" / "app.json"
        assert stat.S_IMODE(restored.stat().st_mode) == 0o600
        assert stat.S_IMODE((target / "backend" / ".deer-flow" / "users" / "default" / "integrations").stat().st_mode) == 0o700

    def test_restoring_a_secret_free_archive_leaves_existing_credentials_alone(self, instance, tmp_path):
        # The default archive has no integrations/; restore must not delete the
        # ones already on the target machine just because the backup omits them.
        archive = backup.create_backup(instance, tmp_path / "out")
        creds = instance / "backend" / ".deer-flow" / "users" / "default" / "integrations" / "lark" / "config" / "app.json"
        backup.restore_backup(archive, instance, is_running=lambda: [])
        assert creds.exists()

    @pytest.mark.parametrize("cleared", [True, False], ids=["cleared", "over-the-upgraded-files"])
    def test_an_archive_from_before_the_thread_folder_rename_stays_readable(self, instance, tmp_path, cleared):
        # The Gateway renames the folders of IDs with capital letters once, and
        # its marker used to survive the restore: the old names came back and
        # were never renamed again.
        home = instance / "backend" / ".deer-flow"
        threads = home / "users" / "default" / "threads"
        for thread_id in ("MyThread-A", "unrecorded"):
            (threads / thread_id / "user-data").mkdir(parents=True)
            (threads / thread_id / "user-data" / "file.txt").write_text("backed up", encoding="utf-8")
        records = [("MyThread-A", "default"), ("t1", "default")]
        archive = backup.create_backup(instance, tmp_path / "out")

        upgrade_user_thread_root(home, records)
        current = threads / thread_directory_name("MyThread-A") / "user-data" / "file.txt"
        current.write_text("changed after the update", encoding="utf-8")
        recovered = threads / ".attachment-recovery" / "unrecorded" / "user-data" / "file.txt"
        assert recovered.is_file()
        if cleared:
            for path in sorted(threads.rglob("*"), reverse=True):
                path.rmdir() if path.is_dir() else path.unlink()

        backup.restore_backup(archive, instance, is_running=lambda: [])
        upgrade_user_thread_root(home, records)

        assert current.read_text(encoding="utf-8") == "backed up"
        assert recovered.read_text(encoding="utf-8") == "backed up"
        assert (threads / "t1" / "user-data" / "workspace" / "note.md").is_file()

    def test_an_archive_from_before_the_host_path_rename_stays_readable(self, instance, tmp_path):
        bucket = instance / "backend" / ".deer-flow" / "threads"
        (bucket / "MyThread-A" / "user-data").mkdir(parents=True)
        (bucket / "MyThread-A" / "user-data" / "file.txt").write_text("backed up", encoding="utf-8")
        archive = backup.create_backup(instance, tmp_path / "out")

        upgrade_thread_bucket(bucket, ["MyThread-A"], user_data_only=True)
        current = bucket / thread_directory_name("MyThread-A") / "user-data" / "file.txt"
        current.write_text("changed after the update", encoding="utf-8")

        backup.restore_backup(archive, instance, is_running=lambda: [])
        upgrade_thread_bucket(bucket, ["MyThread-A"], user_data_only=True)
        assert current.read_text(encoding="utf-8") == "backed up"

    def test_a_restore_that_stops_halfway_leaves_every_thread_reachable(self, instance, tmp_path, monkeypatch):
        home = instance / "backend" / ".deer-flow"
        threads = home / "users" / "default" / "threads"
        ids = ["MyThread-A", "XYZ"]
        for thread_id in ids:
            (threads / thread_id / "user-data").mkdir(parents=True)
            (threads / thread_id / "user-data" / "file.txt").write_text(thread_id, encoding="utf-8")
        archive = backup.create_backup(instance, tmp_path / "out")
        records = [(thread_id, "default") for thread_id in [*ids, "t1"]]
        upgrade_user_thread_root(home, records)

        real_rename = Path.rename
        renames = []

        def rename(path, target):
            renames.append(path)
            if len(renames) == 2:
                raise PermissionError(13, "Permission denied")
            return real_rename(path, target)

        monkeypatch.setattr(backup.Path, "rename", rename)
        with pytest.raises(PermissionError):
            backup.restore_backup(archive, instance, is_running=lambda: [])
        monkeypatch.undo()

        upgrade_user_thread_root(home, records)
        for thread_id in ids:
            assert (threads / thread_directory_name(thread_id) / "user-data" / "file.txt").read_text(encoding="utf-8") == thread_id

    def test_an_archive_from_after_the_thread_folder_rename_keeps_its_marker(self, instance, tmp_path):
        home = instance / "backend" / ".deer-flow"
        upgrade_user_thread_root(home, [("t1", "default")])
        archive = backup.create_backup(instance, tmp_path / "out")
        backup.restore_backup(archive, instance, is_running=lambda: [])
        assert (home / ".user-thread-directories-v1").is_file()

    def test_inspect_reports_the_manifest_without_extracting(self, instance, tmp_path):
        archive = backup.create_backup(instance, tmp_path / "out")
        info = backup.inspect_backup(archive)
        assert info["includes_secrets"] is False
        assert info["database_backend"] == "sqlite"
        assert info["file_count"] > 0


# ---------------------------------------------------------------------------
# Running-stack detection
# ---------------------------------------------------------------------------


class TestRunningDetection:
    def test_reports_each_listening_service_by_name(self):
        running = backup.detect_running_services(probe=lambda host, port: port in (8001, 2026))
        assert len(running) == 2
        assert any("8001" in entry for entry in running)

    def test_nothing_listening_is_an_empty_list(self):
        assert backup.detect_running_services(probe=lambda host, port: False) == []


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


class TestCli:
    def test_create_then_restore_via_cli(self, instance, tmp_path, capsys):
        assert backup.main(["create", "--project-root", str(instance), "--output-dir", str(tmp_path / "out")]) == 0
        archives = list((tmp_path / "out").glob("*.tar.gz"))
        assert len(archives) == 1
        capsys.readouterr()

        target = tmp_path / "cli-restore"
        code = backup.main(["restore", str(archives[0]), "--project-root", str(target), "--force"])
        assert code == 0
        assert (target / "config.yaml").exists()

    def test_restore_refusal_exits_non_zero_with_a_readable_message(self, instance, tmp_path, capsys):
        backup.main(["create", "--project-root", str(instance), "--output-dir", str(tmp_path / "out")])
        archive = next((tmp_path / "out").glob("*.tar.gz"))
        capsys.readouterr()
        code = backup.main(["restore", str(archive), "--project-root", str(instance), "--assume-running"])
        assert code == 1
        assert "running" in capsys.readouterr().err
