#!/usr/bin/env python3
"""Whole-instance backup and restore (fork feature).

DeerFlow has per-feature memory import/export, but nothing snapshots
``.deer-flow`` *as a unit*: memory, threads, chat tabs, runtime settings,
uploads, integration credentials. A personal AI accumulates months of that on a
single machine with no redundancy — which is exactly the deployment shape this
fork targets.

Usage:
    python3 scripts/backup.py create [--output-dir DIR] [--include-secrets]
    python3 scripts/backup.py restore ARCHIVE [--force]
    python3 scripts/backup.py inspect ARCHIVE

## The secrets decision

**Credentials are excluded by default.** Integration credentials under
``users/{user_id}/integrations/`` are ``0700``/``0600`` for a reason, and ``.env``
holds every API key. A backup that quietly copies those into a
world-readable tarball in ``~/Downloads`` is worse than no backup at all — it
turns a durability feature into a credential-exfiltration feature that nobody
asked for.

``--include-secrets`` opts in explicitly. The resulting archive is written
``0600`` (owner-only) and refuses to exist otherwise, and the manifest records
the choice so a restore can say what it is about to write. A restore of a
secret-free archive leaves the target's existing credentials alone rather than
deleting what the backup does not carry.

## SQLite while the Gateway is running

``create`` does not need the stack stopped. Every SQLite database is archived
as a snapshot taken through SQLite's online backup API (a read-only connection
to the live file), so a write landing mid-backup cannot pair a main file from
one moment with a ``-wal`` from another. The ``-wal``/``-shm``/``-journal``
sidecars are left out — the snapshot already holds every committed page — and
``restore`` deletes any stale ones beside a restored snapshot, which SQLite
would otherwise replay onto it.

## No partial backup

``create`` stops and names the paths when it cannot read an included folder or
file, because an update is undone from this archive alone. The
archive is written under a ``.part`` name and renamed when it is complete, so a
``.tar.gz`` in the output folder is always whole.

## Restore against a running stack

Refused. Writing underneath a live Gateway means half-restored SQLite next to a
process holding the old file open, and thread directories changing under an
active run. ``restore`` probes the Gateway and nginx ports and stops with the
list of what is up; ``--force`` is the deliberate override.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import shutil
import socket
import sqlite3
import stat
import subprocess
import sys
import tarfile
import tempfile
from collections.abc import Callable, Iterable
from pathlib import Path

ARCHIVE_ROOT = "deerflow-backup"
MANIFEST_NAME = "manifest.json"
MANIFEST_VERSION = 1
PG_DUMP_NAME = "postgres.dump.sql"

# Ports that mean "a stack is up on this machine". Both are the fork's defaults:
# nginx is the published entry, the Gateway is what actually holds the database.
RUNNING_PORTS: tuple[tuple[str, str, int], ...] = (
    ("Gateway", "127.0.0.1", 8001),
    ("nginx", "127.0.0.1", 2026),
)

# The DeerFlow home trees, relative to the project root.
DATA_FOLDERS: tuple[str, ...] = ("backend/.deer-flow", ".deer-flow")

# Paths relative to the project root, included as a unit. `.env` is listed here
# but filtered out by SECRET_PATTERNS below unless --include-secrets: it must be
# a candidate for the opt-in to be able to carry it at all.
INCLUDED_PATHS: tuple[str, ...] = (
    "config.yaml",
    "extensions_config.json",
    ".env",
    *DATA_FOLDERS,
    "skills/custom",
)

# Excluded unless --include-secrets. Matched against the POSIX relative path.
SECRET_PATTERNS: tuple[str, ...] = (
    r"(^|/)\.env$",
    r"(^|/)integrations/",
)

# Never worth carrying: rebuildable caches and transient scratch.
ALWAYS_EXCLUDED: tuple[str, ...] = (
    r"(^|/)(skills_view|subagent_skills_views)(/|$)",
    r"(^|/)\.retrieval(/|$)",
    r"(^|/)__pycache__(/|$)",
    r"(^|/)browser-frames(/|$)",
    r"\.upload-[^/]*\.part$",
)


# First 16 bytes of every SQLite 3 database file, whatever its extension
# (.db, .sqlite3, checkpoints.db ...).
SQLITE_HEADER = b"SQLite format 3\x00"
SQLITE_SIDECAR_SUFFIXES: tuple[str, ...] = ("-wal", "-shm", "-journal")

# The Gateway renames thread folders whose ID holds a capital letter once per
# data folder, and a marker file stops it from doing so again (deerflow/
# persistence/thread_meta/directory_upgrade.py). Each entry: the marker, the
# folders that hold the thread folders, and the part of a thread folder it moves.
THREAD_FOLDER_UPGRADES: tuple[tuple[str, str, str], ...] = (
    (".user-thread-directories-v1", "users/*/threads", ""),
    ("threads/.host-thread-user-data-v1", "threads", "user-data"),
)
THREAD_FOLDER_RECOVERY = ".attachment-recovery"

# How many unreadable paths one error names.
MAX_NAMED_PATHS = 20


class BackupError(RuntimeError):
    """A refusal or a failure that must stop the operation, not degrade it."""


# ---------------------------------------------------------------------------
# Inspection helpers
# ---------------------------------------------------------------------------


def _probe_port(host: str, port: int, timeout: float = 0.35) -> bool:
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except OSError:
        return False


def detect_running_services(probe: Callable[[str, int], bool] = _probe_port) -> list[str]:
    """Names of DeerFlow services currently accepting connections locally."""
    return [f"{name} ({host}:{port})" for name, host, port in RUNNING_PORTS if probe(host, port)]


def _read_database_settings(config_path: Path) -> tuple[str, str | None]:
    """Return ``(backend, url)`` from config.yaml's ``database:`` section.

    A pure-text scan, like the sibling sync scripts: this runs under plain
    python3 from the repo root, with no guarantee the backend venv exists.
    """
    if not config_path.exists():
        return "sqlite", None
    backend, url = "sqlite", None
    in_section = False
    try:
        lines = config_path.read_text(encoding="utf-8").splitlines()
    except OSError:
        return backend, url
    for line in lines:
        if not in_section:
            if re.match(r"^database:\s*(#.*)?$", line):
                in_section = True
            continue
        if line and not line[0].isspace():
            if re.match(r"^[A-Za-z_][\w-]*:", line):
                break
            continue
        match = re.match(r"^\s+([A-Za-z_][\w-]*):\s*([^#]*)", line)
        if not match:
            continue
        key, value = match.group(1), match.group(2).strip().strip("\"'")
        if key == "backend" and value:
            backend = value.lower()
        elif key == "url" and value:
            url = value
    return backend, url


def _run_pg_dump(url: str, destination: Path) -> bool:
    if not shutil.which("pg_dump"):
        return False
    try:
        with destination.open("wb") as handle:
            result = subprocess.run(["pg_dump", "--no-owner", "--no-privileges", url], stdout=handle, stderr=subprocess.PIPE, check=False)
    except OSError:
        return False
    if result.returncode != 0:
        sys.stderr.write((result.stderr or b"").decode("utf-8", "replace"))
        return False
    return True


# ---------------------------------------------------------------------------
# Create
# ---------------------------------------------------------------------------


def _matches(rel_path: str, patterns: Iterable[str]) -> bool:
    return any(re.search(pattern, rel_path) for pattern in patterns)


def _collect(project_root: Path, include_secrets: bool) -> tuple[list[tuple[Path, str]], list[tuple[Path, str]], list[str]]:
    """Walk the included paths, returning ``(files, directories, skipped_secret_paths)``.

    Raises ``BackupError`` when an included folder or file cannot be read. A
    credential that the backup leaves out anyway does not have to be readable.
    """
    files: list[tuple[Path, str]] = []
    directories: list[tuple[Path, str]] = []
    skipped: list[str] = []
    unreadable: list[str] = []

    def relative_name(path: str | Path) -> str:
        return Path(path).relative_to(project_root).as_posix()

    def is_left_out_secret(rel: str) -> bool:
        return not include_secrets and _matches(rel, SECRET_PATTERNS)

    def folder_error(exc: OSError) -> None:
        # os.walk calls this for a folder it cannot list and then goes on.
        rel = relative_name(exc.filename)
        if is_left_out_secret(f"{rel}/"):
            skipped.append(f"{rel}/")
        elif not isinstance(exc, FileNotFoundError):  # Deleted during the walk.
            unreadable.append(f"{rel}/ ({exc.strerror})")

    def add_file(path: Path) -> None:
        rel = relative_name(path)
        if _matches(rel, ALWAYS_EXCLUDED):
            return
        if is_left_out_secret(rel):
            skipped.append(rel)
            return
        if os.path.islink(path):
            # Archived as a link, so the file behind it need not be readable.
            if os.path.isfile(path):
                files.append((path, rel))
            return
        try:
            # Not is_file(): newer Pythons answer False when they may not look at the file.
            if not stat.S_ISREG(path.stat().st_mode):
                return
            path.open("rb").close()
        except FileNotFoundError:
            return  # Deleted during the walk.
        except OSError as exc:
            unreadable.append(f"{rel} ({exc.strerror})")
            return
        files.append((path, rel))

    for relative in INCLUDED_PATHS:
        source = project_root / relative
        if not os.path.lexists(source):
            continue  # Nothing there, so nothing to name as left out either.
        if not source.is_dir():
            add_file(source)
            continue
        for folder, subfolders, names in os.walk(source, onerror=folder_error):
            subfolders[:] = sorted(name for name in subfolders if not _matches(relative_name(Path(folder, name)), ALWAYS_EXCLUDED))
            # A link to a folder is listed here but not walked; it is archived as a link.
            links = [Path(folder, name) for name in subfolders if os.path.islink(Path(folder, name))]
            for directory in [Path(folder), *links]:
                rel = relative_name(directory)
                if not is_left_out_secret(f"{rel}/"):
                    directories.append((directory, rel))
            for name in sorted(names):
                add_file(Path(folder, name))
    if unreadable:
        named = "".join(f"\n  {entry}" for entry in unreadable[:MAX_NAMED_PATHS])
        if len(unreadable) > MAX_NAMED_PATHS:
            named += f"\n  ... and {len(unreadable) - MAX_NAMED_PATHS} more"
        raise BackupError(f"cannot read {len(unreadable)} path(s), so no archive was written:{named}\nFiles that the Docker Gateway wrote belong to root: run the same command again with sudo.")
    return files, directories, skipped


def _is_sqlite(path: Path) -> bool:
    try:
        with path.open("rb") as handle:
            return handle.read(len(SQLITE_HEADER)) == SQLITE_HEADER
    except OSError:
        return False


def _snapshot_sqlite(source: Path, destination: Path) -> None:
    """Copy one consistent state of ``source`` via SQLite's online backup API.

    The source is opened read-only, so the backup never checkpoints or
    otherwise writes the live database; a busy writer only delays it.
    """
    destination.parent.mkdir(parents=True, exist_ok=True)
    src = sqlite3.connect(f"{source.resolve().as_uri()}?mode=ro", uri=True, timeout=30)
    try:
        dst = sqlite3.connect(destination)
        try:
            src.backup(dst)
        finally:
            dst.close()
    finally:
        src.close()
    # Archive the snapshot under the original's mode, mtime and owner. copystat
    # leaves the owner out, so a backup run with sudo would hand the database of
    # a Gateway that runs as another user back to root.
    shutil.copystat(source, destination)
    if hasattr(os, "geteuid") and os.geteuid() == 0:  # Windows has neither.
        owner = source.stat()
        os.chown(destination, owner.st_uid, owner.st_gid)


def _stage_sqlite(files: list[tuple[Path, str]], staging: Path) -> tuple[list[tuple[Path, str]], list[str], list[str]]:
    """Swap each SQLite database for a staged snapshot and drop its sidecars.

    Returns ``(files, snapshotted, copied_raw)``. A file with the SQLite header
    that SQLite cannot read is archived as-is and named, rather than dropped
    or allowed to abort the whole backup. Its ``-wal`` or ``-journal`` goes with
    it, because the plain file lacks what is still in there.
    """
    databases = {rel for path, rel in files if _is_sqlite(path)}
    staged: list[tuple[Path, str]] = []
    snapshotted: list[str] = []
    copied_raw: list[str] = []
    for path, rel in files:
        if any(rel.endswith(suffix) and rel[: -len(suffix)] in databases for suffix in SQLITE_SIDECAR_SUFFIXES):
            continue
        if rel not in databases:
            staged.append((path, rel))
            continue
        snapshot = staging / rel
        try:
            _snapshot_sqlite(path, snapshot)
        except sqlite3.Error as exc:
            print(f"warning: {rel}: SQLite could not read it ({exc}); archived the file as-is, which is only reliable if nothing was writing to it", file=sys.stderr)
            copied_raw.append(rel)
            staged.extend(entry for entry in files if entry[1] in (rel, f"{rel}-wal", f"{rel}-journal"))
            continue
        snapshotted.append(rel)
        staged.append((snapshot, rel))
    return staged, sorted(snapshotted), sorted(copied_raw)


def _add_to_archive(tar: tarfile.TarFile, path: Path, rel: str) -> None:
    try:
        tar.add(path, arcname=f"{ARCHIVE_ROOT}/{rel}", recursive=False)
    except FileNotFoundError:
        pass  # A running Gateway deleted it, such as a temporary file.
    except OSError as exc:
        raise BackupError(f"could not archive {rel}, so no archive was written: {exc}") from exc


def create_backup(
    project_root: Path,
    output_dir: Path,
    *,
    include_secrets: bool = False,
    pg_dump: Callable[[str, Path], bool] = _run_pg_dump,
    now: dt.datetime | None = None,
) -> Path:
    """Write one timestamped archive of everything this instance accumulated."""
    project_root = Path(project_root)
    if not project_root.exists():
        raise BackupError(f"project root not found: {project_root}")

    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    files, directories, skipped = _collect(project_root, include_secrets)
    backend, url = _read_database_settings(project_root / "config.yaml")

    stamp = (now or dt.datetime.now()).strftime("%Y%m%d-%H%M%S")
    archive = output_dir / f"deerflow-backup-{stamp}.tar.gz"

    with tempfile.TemporaryDirectory() as scratch:
        extra: list[tuple[Path, str]] = []
        files, sqlite_snapshots, sqlite_copied_raw = _stage_sqlite(files, Path(scratch) / "sqlite")

        if backend.startswith("postgres"):
            if not url:
                raise BackupError("database.backend is postgres but no database.url is configured; cannot dump")
            dump_path = Path(scratch) / PG_DUMP_NAME
            if not pg_dump(url, dump_path):
                raise BackupError(f"pg_dump failed (is pg_dump installed and {url.split('@')[-1]} reachable?) — refusing to write a backup with no database in it")
            extra.append((dump_path, PG_DUMP_NAME))

        manifest = {
            "version": MANIFEST_VERSION,
            "created_at": (now or dt.datetime.now()).isoformat(timespec="seconds"),
            "project_root": str(project_root),
            "includes_secrets": include_secrets,
            "database_backend": backend,
            "file_count": len(files) + len(extra),
            "excluded": sorted(set(skipped)),
            "sqlite_snapshots": sqlite_snapshots,
            "sqlite_copied_raw": sqlite_copied_raw,
        }
        manifest_path = Path(scratch) / MANIFEST_NAME
        manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        extra.append((manifest_path, MANIFEST_NAME))

        # Create owner-only from the start: an archive that is briefly
        # world-readable while it is being written is still world-readable.
        partial = archive.with_name(f"{archive.name}.part")
        try:
            fd = os.open(partial, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
            with os.fdopen(fd, "wb") as raw, tarfile.open(fileobj=raw, mode="w:gz") as tar:
                # Directory entries carry the modes that matter (0700 on
                # integrations/), which per-file adds alone would not restore.
                for path, rel in [*files, *directories, *extra]:
                    _add_to_archive(tar, path, rel)
            os.replace(partial, archive)
        finally:
            partial.unlink(missing_ok=True)

    return archive


# ---------------------------------------------------------------------------
# Inspect / restore
# ---------------------------------------------------------------------------


def inspect_backup(archive: Path) -> dict:
    """Read the manifest without extracting anything."""
    with tarfile.open(archive, "r:gz") as tar:
        try:
            handle = tar.extractfile(f"{ARCHIVE_ROOT}/{MANIFEST_NAME}")
            if handle is None:
                raise KeyError(MANIFEST_NAME)
            return json.loads(handle.read().decode("utf-8"))
        except (KeyError, json.JSONDecodeError) as exc:
            raise BackupError(f"{archive} has no readable DeerFlow backup manifest — refusing to treat it as one ({exc})") from exc


def _safe_members(tar: tarfile.TarFile) -> list[tarfile.TarInfo]:
    """Members re-rooted under the target, rejecting anything that escapes it."""
    members: list[tarfile.TarInfo] = []
    for member in tar.getmembers():
        name = member.name
        if name.startswith("/") or ".." in Path(name).parts:
            raise BackupError(f"unsafe path in archive: {name!r} — refusing to extract")
        if not (name == ARCHIVE_ROOT or name.startswith(f"{ARCHIVE_ROOT}/")):
            raise BackupError(f"unsafe path in archive: {name!r} is outside {ARCHIVE_ROOT}/ — refusing to extract")
        member.name = name[len(ARCHIVE_ROOT) + 1 :] if name != ARCHIVE_ROOT else "."
        if member.name in ("", ".", MANIFEST_NAME, PG_DUMP_NAME):
            continue
        members.append(member)
    return members


def _rewind_thread_folder_upgrade(project_root: Path, archived: set[str]) -> None:
    """Let the Gateway's thread-folder rename run again after an older restore.

    An archive from before the rename brings the old folder names back, and the
    Gateway would not look there. So drop the marker it finds in a data folder,
    unless the archive holds that marker too. Two leftovers of the first rename
    are moved out of the way of the second: a folder that the archive brings
    back under its old name gets that name again, because two spellings of one
    thread both end up in recovery, and the recovery folder is renamed, because
    a name it already holds would stop the Gateway from starting.
    """
    for data_folder in DATA_FOLDERS:
        for marker_name, buckets, moved in THREAD_FOLDER_UPGRADES:
            marker = project_root / data_folder / marker_name
            covered = f"{data_folder}/{buckets.partition('/')[0]}/"
            if f"{data_folder}/{marker_name}" in archived or not marker.is_file() or not any(name.startswith(covered) for name in archived):
                continue
            # First, so that a rename that fails below cannot leave a thread
            # under its old name with nothing left to rename it again.
            marker.unlink()
            for bucket in (project_root / data_folder).glob(buckets):
                recovery = bucket / THREAD_FOLDER_RECOVERY
                if recovery.is_dir():
                    recovery.rename(bucket / f"{THREAD_FOLDER_RECOVERY}.before-restore-{dt.datetime.now():%Y%m%d-%H%M%S}")
                prefix = f"{bucket.relative_to(project_root).as_posix()}/"
                for thread_id in {name[len(prefix) :].partition("/")[0] for name in archived if name.startswith(prefix)}:
                    renamed = bucket / f"~{thread_id.encode().hex()}" / moved
                    original = bucket / thread_id / moved
                    if renamed.is_dir() and not original.exists():
                        original.parent.mkdir(exist_ok=True)
                        renamed.rename(original)


def restore_backup(
    archive: Path,
    project_root: Path,
    *,
    is_running: Callable[[], list[str]] = detect_running_services,
    force: bool = False,
) -> dict:
    """Extract an archive over ``project_root``, refusing unsafe situations."""
    archive = Path(archive)
    project_root = Path(project_root)
    if not archive.exists():
        raise BackupError(f"archive not found: {archive}")

    manifest = inspect_backup(archive)

    if not force:
        running = is_running()
        if running:
            raise BackupError(f"DeerFlow is running ({', '.join(running)}) — restoring underneath a live Gateway corrupts the database it has open. Run `make stop` (or `make down`) first, or pass --force if you are certain.")

    project_root.mkdir(parents=True, exist_ok=True)
    with tarfile.open(archive, "r:gz") as tar:
        members = _safe_members(tar)
        # A -wal left beside a restored database (a crash of the old instance)
        # would be replayed onto it by the next connection. The manifest is
        # archive input, so only paths _safe_members already vetted qualify.
        extracted = {member.name for member in members if member.isfile()}
        for rel in [*manifest.get("sqlite_snapshots", []), *manifest.get("sqlite_copied_raw", [])]:
            if rel not in extracted:
                continue
            for suffix in SQLITE_SIDECAR_SUFFIXES:
                (project_root / f"{rel}{suffix}").unlink(missing_ok=True)
        _rewind_thread_folder_upgrade(project_root, {member.name for member in members})
        # filter="tar" keeps the recorded permission bits (0700 on credential
        # dirs) while still refusing absolute paths and traversal; "data" would
        # strip exactly the modes this feature exists to preserve. Ownership is
        # only restorable as root, which is documented rather than attempted.
        tar.extractall(path=project_root, members=members, filter="tar")

        if manifest.get("database_backend", "").startswith("postgres"):
            handle = tar.extractfile(f"{ARCHIVE_ROOT}/{PG_DUMP_NAME}")
            if handle is not None:
                dump_target = project_root / PG_DUMP_NAME
                dump_target.write_bytes(handle.read())
                dump_target.chmod(0o600)
                manifest["postgres_dump_written_to"] = str(dump_target)

    return manifest


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Back up and restore a whole DeerFlow instance.")
    repo_root = Path(__file__).resolve().parents[1]
    sub = parser.add_subparsers(dest="command", required=True)

    create = sub.add_parser("create", help="Write a timestamped archive of this instance")
    create.add_argument("--project-root", default=str(repo_root))
    create.add_argument("--output-dir", default=str(repo_root / "backups"))
    create.add_argument(
        "--include-secrets",
        action="store_true",
        help="Also archive .env and users/*/integrations/ (API keys, OAuth tokens). The archive is written owner-only (0600); treat it as a credential file.",
    )

    restore = sub.add_parser("restore", help="Extract an archive over this instance")
    restore.add_argument("archive")
    restore.add_argument("--project-root", default=str(repo_root))
    restore.add_argument("--force", action="store_true", help="Restore even if a stack appears to be running")
    restore.add_argument("--assume-running", action="store_true", help=argparse.SUPPRESS)

    inspect = sub.add_parser("inspect", help="Print an archive's manifest without extracting")
    inspect.add_argument("archive")

    args = parser.parse_args(argv)

    try:
        if args.command == "create":
            archive = create_backup(Path(args.project_root), Path(args.output_dir), include_secrets=args.include_secrets)
            manifest = inspect_backup(archive)
            print(f"Backup written: {archive}")
            print(f"  {manifest['file_count']} file(s), database backend: {manifest['database_backend']}")
            if manifest["includes_secrets"]:
                print("  ⚠ This archive CONTAINS credentials (.env, integration tokens). It is mode 0600 — keep it that way.")
            else:
                print(f"  Credentials excluded ({len(manifest['excluded'])} path(s)). Re-run with --include-secrets to carry them.")
            return 0

        if args.command == "restore":
            probe = (lambda: ["a stack (assumed)"]) if args.assume_running else detect_running_services
            manifest = restore_backup(Path(args.archive), Path(args.project_root), is_running=probe, force=args.force)
            print(f"Restored {manifest['file_count']} file(s) from {args.archive} into {args.project_root}")
            if manifest.get("postgres_dump_written_to"):
                print(f"  Postgres dump written to {manifest['postgres_dump_written_to']} — load it yourself with `psql < {PG_DUMP_NAME}`; this script does not touch a live database.")
            if not manifest.get("includes_secrets"):
                print("  This archive carried no credentials; any .env / integration tokens already on this machine were left untouched.")
            return 0

        info = inspect_backup(Path(args.archive))
        print(json.dumps(info, indent=2))
        return 0

    except (BackupError, OSError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
