import sqlite3

import pytest

from deerflow_extension_cad_design.store import Conflict, NotFound, Store


def test_the_file_is_created_on_first_use_only(tmp_path):
    store = Store(tmp_path / "sub" / "designs.sqlite")
    assert not store.exists()
    assert store.design_for_thread("a" * 32, "thread-1") is None
    assert not store.exists(), "the middleware's lookup must not create the file"
    assert store.list_designs("alice") == []
    assert store.exists()
    with sqlite3.connect(store.path) as db:
        assert db.execute("PRAGMA journal_mode").fetchone()[0] == "wal"
        # Versions are the run's folders: a new file has no table for them. A design's run
        # choice, last run, language, step limit and variant sit in tables of their own, never in columns on designs.
        assert [row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")] == ["designs", "design_choices", "design_runs", "design_languages", "design_steps", "design_variants"]


def test_a_relative_path_is_refused():
    with pytest.raises(ValueError):
        Store("designs.sqlite")


def test_designs_are_owner_scoped(store):
    store.create_design("alice", "a" * 32, "Bracket", "thread-1")
    assert [d["title"] for d in store.list_designs("alice")] == ["Bracket"]
    assert store.list_designs("bob") == []
    for call in (lambda: store.get_design("bob", "a" * 32), lambda: store.rename("bob", "a" * 32, "Mine"), lambda: store.set_run("bob", "a" * 32, "run-1"), lambda: store.delete("bob", "a" * 32)):
        with pytest.raises(NotFound):
            call()


def test_a_design_records_its_run(store):
    design = store.create_design("alice", "a" * 32, "One", "thread-1")
    assert set(design) == {"id", "title", "thread_id", "run_id", "created_at", "updated_at", "deleted_at", "language", "steps"}
    store.set_run("alice", "a" * 32, "run-1")
    assert store.get_design("alice", "a" * 32)["run_id"] == "run-1"
    store.set_run("alice", "a" * 32, None)
    assert store.get_design("alice", "a" * 32)["run_id"] is None


def test_the_last_run_outlives_the_run(store):
    """After a reload or a reopen the page still learns which run went last and when it began."""
    store.create_design("alice", "a" * 32, "One", "thread-1")
    assert store.last_run("alice", "a" * 32) is None
    store.set_run("alice", "a" * 32, "run-1", started_at="2026-12-05T07:00:00Z")
    assert store.last_run("alice", "a" * 32) == {"id": "run-1", "started_at": "2026-12-05T07:00:00Z"}
    # The run ends: the design is free again, and its last run stays.
    store.set_run("alice", "a" * 32, None)
    assert store.get_design("alice", "a" * 32)["run_id"] is None
    assert store.last_run("alice", "a" * 32) == {"id": "run-1", "started_at": "2026-12-05T07:00:00Z"}
    # The next run replaces it; without a start time it began now.
    store.set_run("alice", "a" * 32, "run-2")
    last = store.last_run("alice", "a" * 32)
    assert last["id"] == "run-2" and last["started_at"] >= "2026-12-05T07:00:00Z" and last["started_at"].endswith("Z")
    with pytest.raises(NotFound):
        store.last_run("bob", "a" * 32)
    # A malformed row reads as no run.
    with sqlite3.connect(store.path) as db:
        db.execute("UPDATE design_runs SET started_at=? WHERE design_id=?", ("", "a" * 32))
    assert store.last_run("alice", "a" * 32) is None
    # Purging the design takes its last run with it.
    store.delete("alice", "a" * 32)
    store.purge("alice", "a" * 32)
    with sqlite3.connect(store.path) as db:
        assert db.execute("SELECT count(*) FROM design_runs").fetchone()[0] == 0


def test_trash_restore_and_purge(store):
    store.create_design("alice", "a" * 32, "One", "thread-1")
    with pytest.raises(NotFound):
        store.purge("alice", "a" * 32)  # only from the trash
    store.delete("alice", "a" * 32)
    assert store.list_designs("alice") == []
    assert [d["id"] for d in store.list_designs("alice", trash=True)] == ["a" * 32]
    with pytest.raises(NotFound):
        store.get_design("alice", "a" * 32)
    assert store.design_for_thread("a" * 32, "thread-1") is None
    store.restore("alice", "a" * 32)
    assert store.design_for_thread("a" * 32, "thread-1") is not None
    store.delete("alice", "a" * 32)
    store.purge("alice", "a" * 32)
    assert store.list_designs("alice", trash=True) == []


def test_the_thread_binds_a_design_for_the_middleware(store):
    store.create_design("alice", "a" * 32, "One", "thread-1")
    assert store.design_for_thread("a" * 32, "thread-1")["id"] == "a" * 32
    assert store.design_for_thread("a" * 32, "thread-2") is None
    assert store.design_for_thread("b" * 32, "thread-1") is None


def test_limits(store, monkeypatch):
    import deerflow_extension_cad_design.store as module

    monkeypatch.setattr(module, "MAX_DESIGNS_PER_OWNER", 1)
    store.create_design("alice", "a" * 32, "One", "thread-1")
    with pytest.raises(Conflict):
        store.create_design("alice", "b" * 32, "Two", "thread-2")
    store.create_design("bob", "b" * 32, "Two", "thread-2")


#: The schema the first release (#176) wrote: designs with a head pointer, and stored versions.
FIRST_RELEASE = (
    "CREATE TABLE designs (id TEXT PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL, thread_id TEXT NOT NULL, head_version_id TEXT, run_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT)",
    "CREATE INDEX designs_owner ON designs(owner)",
    "CREATE TABLE versions (id TEXT PRIMARY KEY, design_id TEXT NOT NULL REFERENCES designs(id) ON DELETE CASCADE, "
    "parent_id TEXT, seq INTEGER NOT NULL, source TEXT NOT NULL, scad TEXT NOT NULL, params TEXT NOT NULL, render TEXT, final TEXT, "
    "run_id TEXT, repair_requested INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, UNIQUE(design_id, seq))",
)


def test_a_file_from_the_first_release_keeps_working_unchanged(tmp_path):
    path = tmp_path / "designs.sqlite"
    with sqlite3.connect(path) as db:
        db.execute("PRAGMA journal_mode=WAL")
        for statement in FIRST_RELEASE:
            db.execute(statement)
        db.execute("INSERT INTO designs VALUES (?,?,?,?,?,?,?,?,?)", ("a" * 32, "alice", "Old", "thread-1", "v" * 32, None, "2026-11-23T10:00:00Z", "2026-11-23T10:00:00Z", None))
        db.execute("INSERT INTO versions (id, design_id, parent_id, seq, source, scad, params, created_at) VALUES (?,?,?,?,?,?,?,?)", ("v" * 32, "a" * 32, None, 1, "model", "cube(1);", "{}", "2026-11-23T10:00:00Z"))
    with sqlite3.connect(path) as db:
        before = sorted(db.execute("SELECT type, name, sql FROM sqlite_master").fetchall())

    store = Store(path)
    (old,) = store.list_designs("alice")
    # It predates the language choice, so it has no language row and is an OpenSCAD design.
    assert (old["id"], old["title"], old["thread_id"], old["language"]) == ("a" * 32, "Old", "thread-1", "openscad")
    assert "head_version_id" not in old
    assert store.design_for_thread("a" * 32, "thread-1")["id"] == "a" * 32
    new = store.create_design("alice", "b" * 32, "New", "thread-2")
    assert [d["id"] for d in store.list_designs("alice")] == [new["id"], "a" * 32]
    store.rename("alice", "a" * 32, "Renamed")
    store.set_run("alice", "a" * 32, "run-1")
    # Purging an old design takes its stored versions with it (the cascade).
    store.delete("alice", "a" * 32)
    store.purge("alice", "a" * 32)

    with sqlite3.connect(path) as db:
        after = sorted(db.execute("SELECT type, name, sql FROM sqlite_master").fetchall())
        assert db.execute("SELECT count(*) FROM versions").fetchone()[0] == 0
        assert db.execute("SELECT head_version_id FROM designs WHERE id=?", ("b" * 32,)).fetchone()[0] is None
    # The first release's objects are byte-identical, and the only additions are the tables added since.
    assert [entry for entry in after if entry in before] == before, "the first release's schema was altered"
    assert [entry[:2] for entry in after if entry not in before] == [
        ("index", "sqlite_autoindex_design_choices_1"),
        ("index", "sqlite_autoindex_design_languages_1"),
        ("index", "sqlite_autoindex_design_runs_1"),
        ("index", "sqlite_autoindex_design_steps_1"),
        ("index", "sqlite_autoindex_design_variants_1"),
        ("table", "design_choices"),
        ("table", "design_languages"),
        ("table", "design_runs"),
        ("table", "design_steps"),
        ("table", "design_variants"),
    ]
    assert store.last_run("alice", "b" * 32) is None


def test_a_downgrade_still_reads_a_file_with_choices(tmp_path):
    """An earlier release reads designs with SELECT * and its own field list; the new tables are invisible to it."""
    store = Store(tmp_path / "designs.sqlite")
    store.create_design("alice", "a" * 32, "One", "thread-1", choice={"model_name": "qwen3:8b"})
    store.set_run("alice", "a" * 32, "run-1")
    with sqlite3.connect(store.path) as db:
        db.row_factory = sqlite3.Row
        (row,) = db.execute("SELECT * FROM designs").fetchall()
    assert set(row.keys()) == {"id", "owner", "title", "thread_id", "run_id", "created_at", "updated_at", "deleted_at"}


FAST = {"model_name": "qwen3:8b", "mode": "flash"}
SMART = {"model_name": "gpt-oss:120b", "mode": "pro", "reasoning_effort": "high"}


def test_a_design_remembers_the_choice_of_its_last_prompt(store):
    store.create_design("alice", "a" * 32, "One", "thread-1")
    assert store.choice("alice", "a" * 32) is None
    store.set_run("alice", "a" * 32, "run-1", choice=FAST)
    assert store.choice("alice", "a" * 32) == FAST
    store.set_run("alice", "a" * 32, "run-2", choice=SMART)
    assert store.choice("alice", "a" * 32) == SMART
    # Clearing the run when it ends keeps what it ran with.
    store.set_run("alice", "a" * 32, None)
    assert store.choice("alice", "a" * 32) == SMART
    with pytest.raises(NotFound):
        store.choice("bob", "a" * 32)
    store.delete("alice", "a" * 32)
    with pytest.raises(NotFound):
        store.choice("alice", "a" * 32)


def test_a_new_design_starts_from_the_given_choice_or_the_owners_most_recent(store):
    store.create_design("alice", "a" * 32, "One", "thread-1")
    store.create_design("bob", "b" * 32, "Bob's", "thread-2")
    assert store.create_design("alice", "c" * 32, "Fresh", "thread-3") and store.choice("alice", "c" * 32) is None
    store.set_run("alice", "a" * 32, "run-1", choice=FAST)
    store.set_run("bob", "b" * 32, "run-2", choice=SMART)
    # Bob's newer choice is his alone; Alice's Flash comes over as its model only.
    store.create_design("alice", "d" * 32, "Copy", "thread-4")
    assert store.choice("alice", "d" * 32) == {"model_name": "qwen3:8b"}
    # The newest record wins within the same second; a rename, which moves the list, does not count.
    store.set_run("alice", "c" * 32, "run-3", choice=SMART)
    store.rename("alice", "a" * 32, "Renamed")
    store.create_design("alice", "e" * 32, "Copy 2", "thread-5")
    assert store.choice("alice", "e" * 32) == SMART
    store.create_design("alice", "f" * 32, "Given", "thread-6", choice={"mode": "ultra"})
    assert store.choice("alice", "f" * 32) == {"mode": "ultra"}


def test_a_new_design_does_not_inherit_flash(store):
    """Flash turns thinking off where the model allows it: one quick design must not set the next.

    Both ways a new design gets its choice (the page's, or the owner's most
    recent) keep the model and drop Flash's mode and effort, so the page opens
    it in the model's default mode. Any other mode still carries over whole,
    and the design that ran in Flash keeps it (item 79 F3).
    """
    flash = {"model_name": "qwen3:8b", "mode": "flash", "reasoning_effort": "none", "subagent_model_name": "gpt-4o-mini"}
    kept = {"model_name": "qwen3:8b", "subagent_model_name": "gpt-4o-mini"}
    store.create_design("alice", "a" * 32, "Given", "thread-1", choice=flash)
    assert store.choice("alice", "a" * 32) == kept
    store.set_run("alice", "a" * 32, "run-1", choice=flash)
    assert store.choice("alice", "a" * 32) == flash, "the design that ran in Flash keeps it"
    store.create_design("alice", "b" * 32, "Recent", "thread-2")
    assert store.choice("alice", "b" * 32) == kept
    # A Flash choice with nothing else leaves the new design on the page's defaults.
    store.create_design("alice", "c" * 32, "Bare", "thread-3", choice={"mode": "flash"})
    assert store.choice("alice", "c" * 32) is None
    # Pro and its effort carry over, from the page and from the most recent.
    store.create_design("alice", "d" * 32, "Pro", "thread-4", choice=SMART)
    assert store.choice("alice", "d" * 32) == SMART
    store.create_design("alice", "e" * 32, "Pro again", "thread-5")
    assert store.choice("alice", "e" * 32) == SMART


def test_copying_a_choice_leaves_the_source_design_alone(store):
    """The list order and the page's thumbnail cache are keyed on updated_at."""
    store.create_design("alice", "a" * 32, "One", "thread-1")
    store.set_run("alice", "a" * 32, None, choice=FAST)
    with sqlite3.connect(store.path) as db:
        db.execute("UPDATE designs SET updated_at='2026-01-01T00:00:00Z' WHERE id=?", ("a" * 32,))
    store.create_design("alice", "b" * 32, "Two", "thread-2")
    assert store.get_design("alice", "a" * 32)["updated_at"] == "2026-01-01T00:00:00Z"


def test_a_purged_design_takes_its_choice_and_a_bad_row_reads_as_none(store):
    store.create_design("alice", "a" * 32, "One", "thread-1", choice=FAST)
    store.create_design("alice", "b" * 32, "Two", "thread-2", choice=FAST)
    with sqlite3.connect(store.path) as db:
        db.execute("UPDATE design_choices SET choice=? WHERE design_id=?", ("{not json", "b" * 32))
    assert store.choice("alice", "b" * 32) is None
    with sqlite3.connect(store.path) as db:
        db.execute("UPDATE design_choices SET choice=? WHERE design_id=?", ('{"model_name": 7, "mode": "pro", "other": "x"}', "b" * 32))
    assert store.choice("alice", "b" * 32) == {"mode": "pro"}
    store.delete("alice", "a" * 32)
    store.purge("alice", "a" * 32)
    with sqlite3.connect(store.path) as db:
        assert db.execute("SELECT design_id FROM design_choices").fetchall() == [("b" * 32,)]


def test_a_design_keeps_the_language_it_was_created_in(tmp_path):
    store = Store(tmp_path / "designs.sqlite")
    made = store.create_design("alice", "a" * 32, "Gears", "thread-1", language="cadquery")
    store.create_design("alice", "b" * 32, "Stand", "thread-2")
    assert made["language"] == "cadquery"
    assert {d["id"]: d["language"] for d in store.list_designs("alice")} == {"a" * 32: "cadquery", "b" * 32: "openscad"}
    assert store.design_for_thread("a" * 32, "thread-1")["language"] == "cadquery"
    store.rename("alice", "a" * 32, "Gear pair")
    store.delete("alice", "a" * 32)
    assert store.list_designs("alice", trash=True)[0]["language"] == "cadquery"
    assert store.restore("alice", "a" * 32)["language"] == "cadquery"
    with pytest.raises(ValueError, match="language must be one of openscad, cadquery, solidcraft"):
        store.create_design("alice", "c" * 32, "Other", "thread-3", language="build123d")
    # The purge takes the language row with its design.
    store.delete("alice", "a" * 32)
    store.purge("alice", "a" * 32)
    with sqlite3.connect(store.path) as db:
        assert db.execute("SELECT design_id FROM design_languages").fetchall() == [("b" * 32,)]
        # A value no release writes reads as OpenSCAD rather than failing the list.
        db.execute("UPDATE design_languages SET language='lisp'")
    assert store.get_design("alice", "b" * 32)["language"] == "openscad"


def test_a_design_keeps_the_step_limit_its_owner_chose(store):
    """design_steps: chosen at creation, changed or cleared later, gone with the design; no row reads as None."""
    plain = store.create_design("alice", "a" * 32, "Plain", "thread-1")
    assert plain["steps"] is None
    long = store.create_design("alice", "b" * 32, "Gearbox", "thread-2", steps=4000)
    assert long["steps"] == 4000
    assert [d["steps"] for d in store.list_designs("alice")] == [4000, None]
    stamp = long["updated_at"]
    assert store.set_steps("alice", "b" * 32, 300)["steps"] == 300
    assert store.get_design("alice", "b" * 32)["updated_at"] == stamp, "a setting is not work: the list order stays"
    assert store.set_steps("alice", "b" * 32, None)["steps"] is None
    for bad in (0, 100_001, True, 2.5, "500"):
        with pytest.raises(ValueError):
            store.set_steps("alice", "a" * 32, bad)
        with pytest.raises(ValueError):
            store.create_design("alice", "c" * 32, "Bad", "thread-3", steps=bad)
    with pytest.raises(NotFound):
        store.set_steps("bob", "a" * 32, 500)
    store.set_steps("alice", "a" * 32, 500)
    with sqlite3.connect(store.path) as db:
        db.execute("UPDATE design_steps SET steps='lots' WHERE design_id=?", ("a" * 32,))
    assert store.get_design("alice", "a" * 32)["steps"] is None, "a malformed row reads as the default, never as an error"
    store.delete("alice", "a" * 32)
    store.purge("alice", "a" * 32)
    with sqlite3.connect(store.path) as db:
        assert db.execute("SELECT count(*) FROM design_steps WHERE design_id=?", ("a" * 32,)).fetchone()[0] == 0


def test_a_design_set_to_a_variant_keeps_it_until_it_is_cleared(tmp_path):
    """design_variants: each half set or left to the configuration, read by the middleware without an owner."""
    store = Store(tmp_path / "designs.sqlite")
    assert store.variant("a" * 32) == (None, None) and not store.exists()
    before = store.create_design("alice", "a" * 32, "One", "thread-1")
    for given in (("compact", None), ("standard", False), (None, True), (None, None)):
        store.set_variant("alice", "a" * 32, *given)
        assert store.variant("a" * 32) == given
    assert store.get_design("alice", "a" * 32) == before, "a setting is not work, and no part of the design the page reads"
    for bad in (("extended", None), ("no-tools", None), ("", None), (True, None), (None, 1), (None, "yes")):
        with pytest.raises(ValueError):
            store.set_variant("alice", "a" * 32, *bad)
    with pytest.raises(NotFound):
        store.set_variant("bob", "a" * 32, "compact", None)
    store.set_variant("alice", "a" * 32, "compact", True)
    with sqlite3.connect(store.path) as db:
        db.execute("UPDATE design_variants SET variant='extended', notes='yes'")
    assert store.variant("a" * 32) == (None, None), "a malformed row leaves it to the configuration"
    store.delete("alice", "a" * 32)
    store.purge("alice", "a" * 32)
    with sqlite3.connect(store.path) as db:
        assert db.execute("SELECT count(*) FROM design_variants").fetchone()[0] == 0
