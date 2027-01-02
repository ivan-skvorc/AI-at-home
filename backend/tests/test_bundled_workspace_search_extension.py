"""The workspace search extension ships installed and enabled (FORK.md, conversation search).

Unlike the three packages in ``examples/``, this one is upstream's and comes from
PyPI. It therefore has no example and no snapshot to compare: an exact version in
``backend/pyproject.toml`` and the hash in ``backend/uv.lock`` say which code
runs, and a new version is a change somebody makes and reviews here.
"""

from __future__ import annotations

import sys
import tomllib

import pytest
from packaging.requirements import Requirement
from support.bundled_extension import (
    BACKEND,
    check_migration_delivers_record,
    check_upgrade_adds_record_once,
    check_upgrade_keeps_the_operators_record,
    config_upgrade_module,
    shipped_example,
)

from deerflow.extensions.loader import ExtensionSpec, load_extensions

PACKAGE = "deerflow-extension-workspace-search"
VERSION = "0.1.0"
WHEEL_SHA256 = "470466e85e7ef6b4f2b81637810fcab10a63e1fcbeff406ba7efa2d0c7b91f85"
SDIST_SHA256 = "cf4b0f84cc55fe032b8c7dc96c19608d826c718921192017d3722f205ab55dfe"
MIGRATION = 88
RECORD = {
    "name": "workspace-search",
    "package": PACKAGE,
    "use": "deerflow_workspace_search:install",
    "enabled": True,
    "required": False,
    "table_prefix": "extension_workspace_search_",
    "config": {"path": ".deer-flow/workspace-search.db"},
}


def test_a_default_sync_installs_exactly_the_reviewed_release():
    project = tomllib.loads((BACKEND / "pyproject.toml").read_text(encoding="utf-8"))
    entries = [Requirement(entry) for entry in project["dependency-groups"]["extensions"]]
    (requirement,) = [entry for entry in entries if entry.name == PACKAGE]
    assert str(requirement.specifier) == f"=={VERSION}"
    # Pure Python: no platform has a reason to skip it.
    assert requirement.marker is None
    assert "extensions" in project["tool"]["uv"]["default-groups"]
    assert PACKAGE not in project["tool"]["uv"]["sources"]

    packages = tomllib.loads((BACKEND / "uv.lock").read_text(encoding="utf-8"))["package"]
    (locked,) = [entry for entry in packages if entry["name"] == PACKAGE]
    assert (locked["version"], locked["source"]) == (VERSION, {"registry": "https://pypi.org/simple"})
    assert locked["sdist"]["hash"] == f"sha256:{SDIST_SHA256}"
    assert [wheel["hash"] for wheel in locked["wheels"]] == [f"sha256:{WHEEL_SHA256}"]


def test_the_shipped_record_loads_as_the_one_search_provider():
    (record,) = [entry for entry in shipped_example()["plugins"] if entry["name"] == "workspace-search"]
    assert record == RECORD

    loaded, diagnostics = load_extensions([ExtensionSpec(**record)])

    assert not diagnostics, diagnostics
    assert len(loaded.workspace_search_providers) == 1
    # Its service builds the tables when the Gateway starts and stops the refresh jobs.
    assert len(loaded.services) == 1


def test_a_missing_package_is_named_as_it_is_published(monkeypatch):
    """The name made from the module is free on PyPI: following it would install a stranger's code."""
    monkeypatch.setitem(sys.modules, "deerflow_workspace_search", None)

    _, diagnostics = load_extensions([ExtensionSpec(**RECORD)])

    (diagnostic,) = diagnostics
    assert f"`uv add {PACKAGE}`" in diagnostic.message and f"`pip install {PACKAGE}`" in diagnostic.message


def test_the_table_prefix_covers_every_table_of_the_package():
    """A table outside the prefix is one ``alembic --autogenerate`` proposes to drop."""
    from deerflow_workspace_search import index

    names = [*index.metadata.tables, index._FTS]
    assert len(names) == 4
    assert all(name.startswith(RECORD["table_prefix"]) for name in names), names


def test_the_migration_step_hands_the_shipped_record_to_an_existing_list_once():
    """What MIGRATIONS[88] has to run: ``"plugins_from_example": ("workspace-search",)``."""
    acme = {"name": "acme", "use": "acme_ext:install"}
    user = {"plugins": [dict(acme)]}

    assert len(config_upgrade_module().backfill_example_plugins(user, shipped_example(), ("workspace-search",))) == 1
    assert user["plugins"] == [acme, RECORD]
    assert config_upgrade_module().backfill_example_plugins(user, shipped_example(), ("workspace-search",)) == []
    assert user["plugins"] == [acme, RECORD]


def test_an_existing_install_gets_the_record():
    check_migration_delivers_record("workspace-search", MIGRATION)


def test_the_upgrade_adds_the_record_once(tmp_path):
    check_upgrade_adds_record_once(tmp_path, RECORD, MIGRATION)


@pytest.mark.parametrize(
    "mine",
    [
        {**RECORD, "enabled": False},
        # What the install steps in docs/guide/workspace.md produced before it shipped.
        {"name": "workspace-search", "package": PACKAGE, "use": "deerflow_workspace_search:install", "enabled": True},
    ],
    ids=["disabled", "installed-by-hand"],
)
def test_the_upgrade_keeps_a_record_the_operator_wrote(tmp_path, mine):
    check_upgrade_keeps_the_operators_record(tmp_path, RECORD, MIGRATION, mine)


@pytest.mark.asyncio
async def test_a_database_that_cannot_hold_the_tables_does_not_stop_the_gateway(tmp_path):
    """A full disk or a full file fails this service alone, with a diagnostic that names it."""
    from sqlalchemy import event, text
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

    from deerflow.extensions.gateway import start_services, stop_services

    loaded, _ = load_extensions([ExtensionSpec(**RECORD)])
    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'deerflow.db'}")

    @event.listens_for(engine.sync_engine, "connect")
    def full(connection, _record):
        # One page holds the host's table below and nothing after it.
        connection.execute("PRAGMA max_page_count = 2")

    try:
        async with engine.begin() as connection:
            await connection.execute(text("CREATE TABLE host (id INTEGER)"))

        diagnostics = await start_services(loaded, None, async_sessionmaker(engine))

        assert [(item.level, item.source) for item in diagnostics] == [("error", RECORD["use"])]
        assert "full" in diagnostics[0].message
        assert await stop_services(loaded) == []
    finally:
        await engine.dispose()
