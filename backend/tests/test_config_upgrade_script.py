"""Tests for scripts/config_upgrade.py (invoked by scripts/config-upgrade.sh).

Pins the config-regeneration integrity guarantees:
- duplicate-keyed configs are refused (named key + both line numbers), never
  silently collapsed by the merge round-trip;
- the upgrade is idempotent — an up-to-date config is left byte-identical with
  no backup churn;
- a version-stamp-only upgrade preserves user comments;
- the merge only ever adds missing keys (it cannot append a duplicate section).
"""

from __future__ import annotations

import importlib.util
import json
import re
import sys
import textwrap
from pathlib import Path

import pytest
import yaml

REPO_ROOT = Path(__file__).resolve().parents[2]
SCRIPT_PATH = REPO_ROOT / "scripts" / "config_upgrade.py"


def _load_script():
    spec = importlib.util.spec_from_file_location("config_upgrade", SCRIPT_PATH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


config_upgrade = _load_script()


def _load_toggle():
    spec = importlib.util.spec_from_file_location("sandbox_toggle_for_upgrade", REPO_ROOT / "scripts" / "sandbox_toggle.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _write_example(tmp_path: Path, version: int = 3) -> Path:
    example = tmp_path / "config.example.yaml"
    example.write_text(
        textwrap.dedent(
            f"""\
            config_version: {version}
            sandbox:
              use: deerflow.sandbox.local:LocalSandboxProvider
            models: []
            new_section:
              enabled: true
            """
        ),
        encoding="utf-8",
    )
    return example


class TestResolveConfigPath:
    """Which config.yaml `make config-upgrade` touches, on a host without the harness.

    Upstream #5991 made the wrapper ask the harness resolver through
    ``uv run``; this fork cannot, because a Docker-only host has no uv and the
    wrapper must stay runnable there (``test_backend_python_fallback.py``). So
    the lookup lives in ``config_upgrade.py``, and on a bare ``python3`` it
    applies the resolver's order by hand. That hand-copied order is the part
    upstream's end-to-end tests never reach — they run with the harness
    importable — and getting it wrong is silent: the upgrade reports success
    on a file the Gateway does not load.
    """

    @pytest.fixture
    def checkout(self, tmp_path, monkeypatch):
        for name in ("DEER_FLOW_CONFIG_PATH", "DEER_FLOW_PROJECT_ROOT"):
            # setenv first so teardown restores the prior state: the resolver
            # writes DEER_FLOW_PROJECT_ROOT itself, and delenv of an unset
            # name records nothing to undo, which leaked a deleted tmp root
            # into every later test that resolves a runtime path.
            monkeypatch.setenv(name, "")
            monkeypatch.delenv(name)
        # What a Docker-only host's python3 sees: no harness to import.
        monkeypatch.setitem(sys.modules, "deerflow.config.app_config", None)
        repo = tmp_path / "checkout"
        (repo / "backend").mkdir(parents=True)
        monkeypatch.chdir(repo / "backend")
        return repo

    def test_the_checkout_copy_wins_over_a_legacy_backend_copy(self, checkout):
        (checkout / "config.yaml").write_text("config_version: 1\n", encoding="utf-8")
        (checkout / "backend" / "config.yaml").write_text("config_version: 1\n", encoding="utf-8")

        assert config_upgrade.resolve_config_path(checkout) == (checkout / "config.yaml").resolve()

    def test_the_legacy_backend_copy_is_still_found_on_its_own(self, checkout):
        (checkout / "backend" / "config.yaml").write_text("config_version: 1\n", encoding="utf-8")

        assert config_upgrade.resolve_config_path(checkout) == (checkout / "backend" / "config.yaml").resolve()

    def test_a_missing_explicit_config_path_is_an_error_not_a_fallback(self, checkout, monkeypatch):
        (checkout / "config.yaml").write_text("config_version: 1\n", encoding="utf-8")
        monkeypatch.setenv("DEER_FLOW_CONFIG_PATH", str(checkout / "missing.yaml"))

        with pytest.raises(ValueError, match="DEER_FLOW_CONFIG_PATH"):
            config_upgrade.resolve_config_path(checkout)

    def test_a_relative_explicit_config_path_resolves_from_backend(self, checkout, monkeypatch):
        (checkout / "backend" / "custom.yaml").write_text("config_version: 1\n", encoding="utf-8")
        monkeypatch.setenv("DEER_FLOW_CONFIG_PATH", "custom.yaml")

        assert config_upgrade.resolve_config_path(checkout) == (checkout / "backend" / "custom.yaml").resolve()

    def test_an_invalid_project_root_is_an_error(self, checkout, monkeypatch):
        (checkout / "config.yaml").write_text("config_version: 1\n", encoding="utf-8")
        monkeypatch.setenv("DEER_FLOW_PROJECT_ROOT", str(checkout / "missing"))

        with pytest.raises(ValueError, match="DEER_FLOW_PROJECT_ROOT is set to"):
            config_upgrade.resolve_config_path(checkout)

    def test_no_config_anywhere_is_none(self, checkout):
        assert config_upgrade.resolve_config_path(checkout) is None

    def test_the_cli_prints_the_path_or_fails_with_the_reason(self, checkout, monkeypatch, capsys):
        (checkout / "config.yaml").write_text("config_version: 1\n", encoding="utf-8")
        assert config_upgrade.main(["config_upgrade.py", "--print-config-path", str(checkout)]) == 0
        assert capsys.readouterr().out == str((checkout / "config.yaml").resolve())

        monkeypatch.setenv("DEER_FLOW_CONFIG_PATH", str(checkout / "missing.yaml"))
        assert config_upgrade.main(["config_upgrade.py", "--print-config-path", str(checkout)]) == 1
        captured = capsys.readouterr()
        assert captured.out == ""
        assert captured.err.startswith("ERROR ") and "DEER_FLOW_CONFIG_PATH" in captured.err


class TestUpToDateConfig:
    def test_no_write_and_no_backup(self, tmp_path, capsys):
        example = _write_example(tmp_path, version=3)
        config = tmp_path / "config.yaml"
        # "Up to date" means complete, not merely stamped: this config carries
        # every section the example ships. A config at the same version that is
        # *missing* a section is a different case, covered by
        # TestUpstreamSectionDelivery.
        original = "config_version: 3\n# my comment\nsandbox:\n  use: custom\nmodels: []\nnew_section:\n  enabled: false\n"
        config.write_text(original, encoding="utf-8")

        rc = config_upgrade.upgrade(config, example, REPO_ROOT)

        assert rc == 0
        assert config.read_text(encoding="utf-8") == original
        assert not (tmp_path / "config.yaml.bak").exists()
        assert "already up to date" in capsys.readouterr().out


class TestDuplicateKeys:
    def test_duplicate_top_level_key_aborts_without_writing(self, tmp_path, capsys):
        example = _write_example(tmp_path)
        config = tmp_path / "config.yaml"
        original = textwrap.dedent(
            """\
            config_version: 1
            sandbox:
              use: deerflow.community.aio_sandbox:AioSandboxProvider
            sandbox:
              use: deerflow.sandbox.local:LocalSandboxProvider
            """
        )
        config.write_text(original, encoding="utf-8")

        rc = config_upgrade.upgrade(config, example, REPO_ROOT)

        assert rc == 1
        out = capsys.readouterr().out
        assert "duplicate top-level key 'sandbox'" in out
        assert "first defined at line 2" in out
        assert "duplicated at line 4" in out
        # File untouched, no backup created
        assert config.read_text(encoding="utf-8") == original
        assert not (tmp_path / "config.yaml.bak").exists()


class TestVersionBumpOnly:
    def test_comments_survive_a_version_stamp_upgrade(self, tmp_path):
        example = _write_example(tmp_path, version=3)
        config = tmp_path / "config.yaml"
        config.write_text(
            textwrap.dedent(
                """\
                config_version: 2
                # user comment that must survive
                sandbox:
                  use: custom  # inline note
                models: []
                new_section:
                  enabled: false
                """
            ),
            encoding="utf-8",
        )

        rc = config_upgrade.upgrade(config, example, REPO_ROOT)

        assert rc == 0
        text = config.read_text(encoding="utf-8")
        assert "config_version: 3" in text
        assert "# user comment that must survive" in text
        assert "# inline note" in text
        # user values untouched
        assert "enabled: false" in text
        assert (tmp_path / "config.yaml.bak").exists()


class TestMergeMissingKeys:
    def test_missing_section_is_added_once(self, tmp_path, capsys):
        example = _write_example(tmp_path, version=3)
        config = tmp_path / "config.yaml"
        config.write_text(
            "config_version: 1\nsandbox:\n  use: custom\nmodels: []\n",
            encoding="utf-8",
        )

        rc = config_upgrade.upgrade(config, example, REPO_ROOT)

        assert rc == 0
        text = config.read_text(encoding="utf-8")
        assert text.count("new_section:") == 1
        assert text.count("sandbox:") == 1  # never appends an existing section
        assert "use: custom" in text  # user value wins over example default
        assert "+ new_section" in capsys.readouterr().out

    def test_second_run_is_a_byte_identical_no_op(self, tmp_path):
        example = _write_example(tmp_path, version=3)
        config = tmp_path / "config.yaml"
        config.write_text(
            "config_version: 1\nsandbox:\n  use: custom\nmodels: []\n",
            encoding="utf-8",
        )

        assert config_upgrade.upgrade(config, example, REPO_ROOT) == 0
        after_first = config.read_text(encoding="utf-8")
        backup_after_first = (tmp_path / "config.yaml.bak").read_text(encoding="utf-8")

        assert config_upgrade.upgrade(config, example, REPO_ROOT) == 0
        assert config.read_text(encoding="utf-8") == after_first
        # backup untouched by the no-op second run
        assert (tmp_path / "config.yaml.bak").read_text(encoding="utf-8") == backup_after_first


class TestMigrations:
    def test_src_module_paths_are_rewritten(self, tmp_path):
        example = _write_example(tmp_path, version=3)
        config = tmp_path / "config.yaml"
        config.write_text(
            "config_version: 0\nsandbox:\n  use: src.sandbox.local:LocalSandboxProvider\nmodels: []\nnew_section:\n  enabled: true\n",
            encoding="utf-8",
        )

        rc = config_upgrade.upgrade(config, example, REPO_ROOT)

        assert rc == 0
        text = config.read_text(encoding="utf-8")
        assert "deerflow.sandbox.local:LocalSandboxProvider" in text
        assert "src.sandbox" not in text

    def test_run_events_memory_is_migrated_but_other_memory_backends_are_not(self, tmp_path):
        """Migration 50 flips run_events only, never a neighbouring section.

        The replacement is raw text, so the anchor matters: `backend: memory`
        also appears under `database:`, where flipping it would silently move a
        deliberately ephemeral install onto disk. Existing configs are the whole
        point of the migration — a fresh install gets the durable default from
        config.example.yaml, and an existing config.yaml keeps `memory` forever
        without it, which is a long chat that stops loading older messages after
        every Gateway restart.
        """
        example = _write_example(tmp_path, version=50)
        config = tmp_path / "config.yaml"
        config.write_text(
            "config_version: 49\nsandbox:\n  use: custom\nmodels: []\nnew_section:\n  enabled: true\ndatabase:\n  backend: memory\nrun_events:\n  backend: memory\n  track_token_usage: true\n",
            encoding="utf-8",
        )

        rc = config_upgrade.upgrade(config, example, REPO_ROOT)

        assert rc == 0
        upgraded = yaml.safe_load(config.read_text(encoding="utf-8"))
        assert upgraded["run_events"]["backend"] == "db"
        assert upgraded["database"]["backend"] == "memory"
        assert upgraded["run_events"]["track_token_usage"] is True

    def test_an_explicit_non_memory_run_events_backend_is_left_alone(self, tmp_path):
        example = _write_example(tmp_path, version=50)
        config = tmp_path / "config.yaml"
        config.write_text(
            "config_version: 49\nsandbox:\n  use: custom\nmodels: []\nnew_section:\n  enabled: true\nrun_events:\n  backend: jsonl\n",
            encoding="utf-8",
        )

        rc = config_upgrade.upgrade(config, example, REPO_ROOT)

        assert rc == 0
        assert yaml.safe_load(config.read_text(encoding="utf-8"))["run_events"]["backend"] == "jsonl"

    def test_a_fork_stamped_config_with_redaction_on_gets_a_token_secret(self, tmp_path):
        """Upstream's v47 token_secret migration must reach fork-numbered configs.

        token_secret became mandatory for enabled redaction, so a config
        without one fails startup validation after upgrading. Upstream keys the
        migration at 47, but this fork's configs were already stamped 47-57
        when upstream got there, so under that key it would never run for a
        fork install. It is keyed at 58; a v57 config is the case that proves it.
        """
        example = _write_example(tmp_path, version=58)
        config = tmp_path / "config.yaml"
        config.write_text(
            "config_version: 57\nsandbox:\n  use: custom\nmodels: []\nnew_section:\n  enabled: true\npii_redaction:\n  enabled: true\n",
            encoding="utf-8",
        )

        rc = config_upgrade.upgrade(config, example, REPO_ROOT)

        assert rc == 0
        secret = yaml.safe_load(config.read_text(encoding="utf-8"))["pii_redaction"]["token_secret"]
        assert isinstance(secret, str) and len(secret) >= 16

    def test_redaction_off_or_an_existing_secret_is_left_alone(self, tmp_path):
        example = _write_example(tmp_path, version=58)
        off = tmp_path / "off" / "config.yaml"
        kept = tmp_path / "kept" / "config.yaml"
        for path, block in ((off, "pii_redaction:\n  enabled: false\n"), (kept, "pii_redaction:\n  enabled: true\n  token_secret: mine\n")):
            path.parent.mkdir()
            path.write_text(f"config_version: 57\nsandbox:\n  use: custom\nmodels: []\nnew_section:\n  enabled: true\n{block}", encoding="utf-8")

            assert config_upgrade.upgrade(path, example, REPO_ROOT) == 0

        assert "token_secret" not in yaml.safe_load(off.read_text(encoding="utf-8"))["pii_redaction"]
        assert yaml.safe_load(kept.read_text(encoding="utf-8"))["pii_redaction"]["token_secret"] == "mine"


class TestBundledPluginDelivery:
    """Migration 66 hands existing installs the plugin a fresh one ships enabled.

    ``merge_missing`` is dict-based: a config that already lists another
    extension under ``plugins:`` would never receive the bundled workflows
    record, and Double Plus Ultracode would stay unavailable after an update.
    """

    RECORD = {
        "name": "workflows",
        "package": "deerflow-extension-workflows",
        "use": "deerflow_extension_workflows:install",
        "enabled": True,
        "required": False,
        "config": {"enabled": True, "storage_path": "workflows/workflows.sqlite", "agents": ["lead_agent"]},
    }
    BASE = "sandbox:\n  use: custom\nmodels: []\nnew_section:\n  enabled: true\n"

    def _example(self, tmp_path: Path) -> Path:
        example = _write_example(tmp_path, version=66)
        with example.open("a", encoding="utf-8") as handle:
            yaml.safe_dump({"plugins": [self.RECORD]}, handle, sort_keys=False)
        return example

    def _plugins(self, config: Path) -> list:
        return yaml.safe_load(config.read_text(encoding="utf-8"))["plugins"]

    def test_an_existing_install_gets_the_bundled_record_beside_its_own(self, tmp_path):
        config = tmp_path / "config.yaml"
        config.write_text(f"config_version: 65\n{self.BASE}plugins:\n  - name: acme\n    use: acme_ext:install\n", encoding="utf-8")

        assert config_upgrade.upgrade(config, self._example(tmp_path), REPO_ROOT) == 0

        assert self._plugins(config) == [{"name": "acme", "use": "acme_ext:install"}, self.RECORD]

    def test_a_config_without_plugins_gets_the_record(self, tmp_path):
        config = tmp_path / "config.yaml"
        config.write_text(f"config_version: 65\n{self.BASE}", encoding="utf-8")

        assert config_upgrade.upgrade(config, self._example(tmp_path), REPO_ROOT) == 0

        assert self._plugins(config) == [self.RECORD]

    def test_a_record_the_operator_already_has_is_left_alone(self, tmp_path):
        """A manual `make extension-install` or a disabled record keeps its own settings."""
        mine = {"name": "workflows", "package": "deerflow-extension-workflows", "use": "deerflow_extension_workflows:install", "enabled": False, "config": {"storage_path": "/srv/wf.sqlite"}}
        config = tmp_path / "config.yaml"
        config.write_text(f"config_version: 65\n{self.BASE}" + yaml.safe_dump({"plugins": [mine]}, sort_keys=False), encoding="utf-8")

        assert config_upgrade.upgrade(config, self._example(tmp_path), REPO_ROOT) == 0

        assert self._plugins(config) == [mine]

    def test_it_runs_once_so_removing_the_record_sticks(self, tmp_path):
        config = tmp_path / "config.yaml"
        original = f"config_version: 66\n{self.BASE}plugins: []\n"
        config.write_text(original, encoding="utf-8")

        assert config_upgrade.upgrade(config, self._example(tmp_path), REPO_ROOT) == 0

        assert config.read_text(encoding="utf-8") == original

    @pytest.mark.parametrize(
        ("launcher", "gateway_start"),
        [
            ("serve.sh", "uv run --no-sync uvicorn app.gateway.app:app"),
            ("deploy.sh", "up -d --remove-orphans --wait"),
            ("docker.sh", "$COMPOSE_CMD up --build -d"),
        ],
    )
    def test_every_launcher_upgrades_config_before_starting_the_gateway(self, launcher, gateway_start):
        """`git pull` + restart is the documented update; a launcher that skips
        the upgrade leaves an existing install without the bundled plugin."""
        text = (REPO_ROOT / "scripts" / launcher).read_text(encoding="utf-8")
        upgrade_at = text.find('scripts/config-upgrade.sh"') if launcher != "docker.sh" else text.find('"$SCRIPT_DIR/config-upgrade.sh"')
        assert upgrade_at != -1
        assert upgrade_at < text.find(gateway_start)

    def test_the_migration_names_a_record_the_shipped_example_carries(self):
        example = yaml.safe_load((REPO_ROOT / "config.example.yaml").read_text(encoding="utf-8"))
        shipped = {record["name"]: record for record in example["plugins"]}

        for name in config_upgrade.MIGRATIONS[66]["plugins_from_example"]:
            assert shipped[name]["enabled"] is True


class TestRetiredCadPluginRemoval:
    """Migration 79 removes the retired CAD module's record (FORK.md §51, §58).

    Migration 73 delivered ``cad`` (``cad_build``) to every install. The package
    is no longer shipped, so a record that still names it logs an import error
    on every start, or stops the start when it is marked ``required``. The same
    pass drops the design page's ``max_source_bytes``, which nothing reads now.
    """

    WORKFLOWS = TestBundledPluginDelivery.RECORD
    CAD = {"name": "cad", "package": "deerflow-extension-cad", "use": "deerflow_extension_cad:install", "enabled": True, "required": False, "config": {"enabled": True}}
    CAD_PREVIEW = {"name": "cad-preview", "package": "deerflow-extension-cad-preview", "use": "deerflow_extension_cad_preview:install", "enabled": True, "required": False, "config": {"enabled": True}}
    CAD_DESIGN = {
        "name": "cad-design",
        "package": "deerflow-extension-cad-design",
        "use": "deerflow_extension_cad_design:install",
        "enabled": True,
        "required": False,
        "config": {"enabled": True, "storage_path": "cad-design/designs.sqlite"},
    }
    BASE = TestBundledPluginDelivery.BASE

    def _example(self, tmp_path: Path) -> Path:
        example = _write_example(tmp_path, version=79)
        with example.open("a", encoding="utf-8") as handle:
            yaml.safe_dump({"plugins": [self.WORKFLOWS, self.CAD_PREVIEW, self.CAD_DESIGN]}, handle, sort_keys=False)
        return example

    def _upgrade(self, tmp_path: Path, plugins: list, version: int = 78) -> list:
        config = tmp_path / "config.yaml"
        config.write_text(f"config_version: {version}\n{self.BASE}" + yaml.safe_dump({"plugins": plugins}, sort_keys=False), encoding="utf-8")
        assert config_upgrade.upgrade(config, self._example(tmp_path), REPO_ROOT) == 0
        upgraded = yaml.safe_load(config.read_text(encoding="utf-8"))
        assert upgraded["config_version"] == 79
        return upgraded["plugins"]

    def test_the_bundled_record_goes_and_the_others_stay_in_order(self, tmp_path):
        shipped_design = {**self.CAD_DESIGN, "config": {**self.CAD_DESIGN["config"], "max_source_bytes": 65536}}

        plugins = self._upgrade(tmp_path, [self.WORKFLOWS, self.CAD, self.CAD_PREVIEW, shipped_design])

        assert plugins == [self.WORKFLOWS, self.CAD_PREVIEW, self.CAD_DESIGN]
        # A structural rewrite drops the file's comments; the backup keeps the original.
        backup = yaml.safe_load((tmp_path / "config.yaml.bak").read_text(encoding="utf-8"))
        assert backup["plugins"][1] == self.CAD

    @pytest.mark.parametrize(
        "record",
        [
            {"name": "parts", "package": "deerflow_extension_cad", "use": "deerflow_extension_cad:install", "enabled": False},
            {"name": "cad", "use": "deerflow_extension_cad:install", "required": True},
            {"name": "mine", "package": "Deerflow.Extension.CAD"},
        ],
        ids=["disabled-hand-install", "required-without-package", "package-only"],
    )
    def test_a_record_found_by_module_or_package_is_removed_too(self, tmp_path, record):
        assert self._upgrade(tmp_path, [self.WORKFLOWS, record]) == [self.WORKFLOWS]

    def test_another_plugin_that_is_only_named_cad_is_kept(self, tmp_path):
        theirs = {"name": "cad", "package": "acme-cad", "use": "acme_cad:install", "enabled": True}

        assert self._upgrade(tmp_path, [theirs, self.CAD_DESIGN]) == [theirs, self.CAD_DESIGN]

    def test_max_source_bytes_goes_only_from_the_design_record(self, tmp_path):
        other = {"name": "acme", "use": "acme_ext:install", "config": {"max_source_bytes": 4096}}
        hand_installed = {"name": "designs", "package": "deerflow_extension_cad_design", "use": "deerflow_extension_cad_design:install", "config": {"storage_path": "/srv/designs.sqlite", "max_source_bytes": 1024}}

        plugins = self._upgrade(tmp_path, [other, hand_installed])

        assert plugins == [other, {**hand_installed, "config": {"storage_path": "/srv/designs.sqlite"}}]

    def test_a_config_without_either_keeps_its_comments(self, tmp_path):
        config = tmp_path / "config.yaml"
        original = f"config_version: 78\n{self.BASE}# my plugins\n" + yaml.safe_dump({"plugins": [self.WORKFLOWS, self.CAD_DESIGN]}, sort_keys=False)
        config.write_text(original, encoding="utf-8")

        assert config_upgrade.upgrade(config, self._example(tmp_path), REPO_ROOT) == 0

        assert config.read_text(encoding="utf-8") == original.replace("config_version: 78", "config_version: 79", 1)

    def test_the_real_example_and_migrations_no_longer_carry_the_module(self):
        example = yaml.safe_load((REPO_ROOT / "config.example.yaml").read_text(encoding="utf-8"))
        assert example["config_version"] >= 79
        assert [entry["name"] for entry in example["plugins"]] == ["workflows", "cad-preview", "cad-design", "workspace-search"]
        assert not [entry for entry in example["plugins"] if entry["use"].startswith("deerflow_extension_cad:")]
        (design,) = [entry for entry in example["plugins"] if entry["name"] == "cad-design"]
        assert "max_source_bytes" not in design["config"]
        assert all("cad" not in migration.get("plugins_from_example", ()) for migration in config_upgrade.MIGRATIONS.values())


class TestWorkflowLimitRaise:
    """Migration 67 lifts the bundled workflows record's untouched v66 limits.

    The v66 record shipped 64 agents / 8 at once / 1 h, which stopped long
    Double Plus Ultracode runs even when the user's Settings asked for more
    (the Settings values can only lower a run). An operator's own value stays.
    """

    BASE = "sandbox:\n  use: custom\nmodels: []\nnew_section:\n  enabled: true\n"

    def _upgrade(self, tmp_path: Path, workflow_config: dict) -> dict:
        record = {"name": "workflows", "package": "deerflow-extension-workflows", "use": "deerflow_extension_workflows:install", "config": workflow_config}
        config = tmp_path / "config.yaml"
        config.write_text(f"config_version: 66\n{self.BASE}" + yaml.safe_dump({"plugins": [record]}, sort_keys=False), encoding="utf-8")
        assert config_upgrade.upgrade(config, _write_example(tmp_path, version=67), REPO_ROOT) == 0
        return yaml.safe_load(config.read_text(encoding="utf-8"))["plugins"][0]["config"]

    def test_the_shipped_v66_limits_are_raised_to_the_ceilings(self, tmp_path):
        upgraded = self._upgrade(tmp_path, {"enabled": True, "concurrency": 8, "global_concurrency": 16, "max_calls": 64, "timeout_seconds": 3600})
        assert (upgraded["concurrency"], upgraded["global_concurrency"], upgraded["max_calls"], upgraded["timeout_seconds"]) == (16, 32, 256, 14400)

    def test_an_operator_value_is_left_alone(self, tmp_path):
        upgraded = self._upgrade(tmp_path, {"enabled": True, "concurrency": 4, "max_calls": 100, "timeout_seconds": 3600})
        assert (upgraded["concurrency"], upgraded["max_calls"], upgraded["timeout_seconds"]) == (4, 100, 14400)
        assert "global_concurrency" not in upgraded

    def test_the_example_ships_the_ceilings_the_migration_targets(self):
        example = yaml.safe_load((REPO_ROOT / "config.example.yaml").read_text(encoding="utf-8"))
        shipped = next(record for record in example["plugins"] if record["name"] == "workflows")["config"]
        for key, (_, ceiling) in config_upgrade._WORKFLOW_LIMITS_V66_TO_V67.items():
            assert shipped[key] == ceiling


class TestSandboxCadImageMigration:
    """Migration 80: per-thread container mode moves from the stock pin to the CAD image.

    The CAD image is a superset of the stock one that every launch builds
    (scripts/sandbox_cad_image.sh, FORK.md §58). Only the exact stock pin of the
    AIO provider in local container mode moves, by a change to that one line,
    so the file's comments survive; nothing else is the migration's business.
    """

    CAD = "deerflow-sandbox-cad:local"
    STOCK = "ghcr.io/agent-infra/sandbox:1.11.0"
    CONTAINER = textwrap.dedent(
        """\
        config_version: 79
        # my settings
        models: []
        new_section:
          enabled: true
        sandbox:
          use: deerflow.community.aio_sandbox:AioSandboxProvider
          # Pinned image (matches docker/docker-compose.sandbox.yml).
          image: ghcr.io/agent-infra/sandbox:1.11.0  # keep
          network_proxy:
            image: ghcr.io/agent-infra/sandbox:1.11.0
          idle_timeout: 3600
          environment:
            GITHUB_TOKEN: $GITHUB_TOKEN
        tools: []
        """
    )

    @pytest.fixture(autouse=True)
    def docker_runs_the_sandboxes(self, monkeypatch):
        monkeypatch.setattr(config_upgrade.platform, "system", lambda: "Linux")

    @pytest.fixture
    def apple_container(self, monkeypatch):
        """A Mac with Apple Container's CLI, where the provider runs open-network sandboxes on it."""
        monkeypatch.setattr(config_upgrade.platform, "system", lambda: "Darwin")
        monkeypatch.setattr(config_upgrade.shutil, "which", lambda name: "/usr/local/bin/container" if name == "container" else None)

    def _upgrade(self, tmp_path: Path, text: str) -> str:
        example = _write_example(tmp_path, version=80)
        config = tmp_path / "config.yaml"
        config.write_text(text, encoding="utf-8")
        assert config_upgrade.upgrade(config, example, REPO_ROOT) == 0
        return config.read_text(encoding="utf-8")

    def test_the_stock_pin_in_container_mode_moves_and_only_that_line_changes(self, tmp_path, capsys):
        upgraded = self._upgrade(tmp_path, self.CONTAINER)

        expected = self.CONTAINER.replace("config_version: 79", "config_version: 80").replace(f"  image: {self.STOCK}  # keep", f"  image: {self.CAD}  # keep")
        assert upgraded == expected
        assert f"sandbox.image: {self.STOCK} -> {self.CAD}" in capsys.readouterr().out
        assert (tmp_path / "config.yaml.bak").read_text(encoding="utf-8") == self.CONTAINER

    @pytest.mark.parametrize("quote", ['"', "'"])
    def test_a_quoted_pin_keeps_its_quotes_also_in_a_crlf_file(self, tmp_path, quote):
        original = self.CONTAINER.replace(f"image: {self.STOCK}  # keep", f"image: {quote}{self.STOCK}{quote}").replace("\n", "\r\n")
        example = _write_example(tmp_path, version=80)
        config = tmp_path / "config.yaml"
        config.write_bytes(original.encode("utf-8"))

        assert config_upgrade.upgrade(config, example, REPO_ROOT) == 0

        # The upgrader reads with universal newlines, as it always has.
        upgraded = config.read_bytes().decode("utf-8")
        assert f"  image: {quote}{self.CAD}{quote}\n" in upgraded
        assert yaml.safe_load(upgraded)["sandbox"]["image"] == self.CAD

    @pytest.mark.parametrize(
        ("old", "new"),
        [
            ("  image: ghcr.io/agent-infra/sandbox:1.11.0  # keep", "  image: my.registry/sandbox:1.11.0-qemu"),
            ("  idle_timeout: 3600", "  idle_timeout: 3600\n  base_url: http://localhost:8091"),
            ("  idle_timeout: 3600", "  idle_timeout: 3600\n  provisioner_url: http://provisioner:8002"),
            ("  use: deerflow.community.aio_sandbox:AioSandboxProvider", "  use: deerflow.sandbox.local:LocalSandboxProvider"),
            ("  image: ghcr.io/agent-infra/sandbox:1.11.0  # keep", "  image: ghcr.io/agent-infra/sandbox:1.10.0"),
        ],
        ids=["custom-image", "external", "provisioner", "local", "another-stock-tag"],
    )
    def test_anything_but_the_exact_pin_in_container_mode_is_left_alone(self, tmp_path, old, new):
        original = self.CONTAINER.replace(old, new)

        upgraded = self._upgrade(tmp_path, original)

        assert upgraded == original.replace("config_version: 79", "config_version: 80")

    @pytest.mark.parametrize("network", ["", "  network:\n    mode: open\n"], ids=["no-network", "open"])
    def test_under_apple_container_the_stock_pin_stays(self, tmp_path, apple_container, network):
        original = self.CONTAINER.replace("  idle_timeout: 3600\n", f"  idle_timeout: 3600\n{network}")

        upgraded = self._upgrade(tmp_path, original)

        assert upgraded == original.replace("config_version: 79", "config_version: 80")

    @pytest.mark.parametrize("mode", ["allowlist", "isolated"])
    def test_a_restricted_network_mode_moves_even_where_apple_container_is_installed(self, tmp_path, apple_container, capsys, mode):
        """The provider runs a restricted mode on Docker, which sees the local tag (LocalContainerBackend._detect_runtime)."""
        original = self.CONTAINER.replace("  idle_timeout: 3600\n", f"  idle_timeout: 3600\n  network:\n    mode: {mode}\n")

        upgraded = self._upgrade(tmp_path, original)

        assert upgraded == original.replace("config_version: 79", "config_version: 80").replace(f"  image: {self.STOCK}  # keep", f"  image: {self.CAD}  # keep")
        assert f"sandbox.image: {self.STOCK} -> {self.CAD}" in capsys.readouterr().out

    def test_a_layout_it_cannot_scope_is_left_alone(self, tmp_path):
        flow = "config_version: 79\nmodels: []\nnew_section:\n  enabled: true\nsandbox: {use: deerflow.community.aio_sandbox:AioSandboxProvider, image: ghcr.io/agent-infra/sandbox:1.11.0}\n"

        assert self._upgrade(tmp_path, flow) == flow.replace("config_version: 79", "config_version: 80")

    def test_it_runs_once(self, tmp_path):
        """An operator who goes back to the stock pin after the upgrade keeps it."""
        original = self.CONTAINER.replace("config_version: 79", "config_version: 80")
        assert self._upgrade(tmp_path, original) == original

    def test_an_install_many_versions_behind_ends_on_the_cad_image(self, tmp_path):
        """Against the real example: the structural rewrite keeps the text migration's change."""
        old = textwrap.dedent(
            """\
            config_version: 60
            models: []
            sandbox:
              use: deerflow.community.aio_sandbox:AioSandboxProvider
              image: ghcr.io/agent-infra/sandbox:1.11.0
              bash_command_timeout: 1800
            """
        )
        config = tmp_path / "config.yaml"
        config.write_text(old, encoding="utf-8")

        assert config_upgrade.upgrade(config, REPO_ROOT / "config.example.yaml", REPO_ROOT) == 0

        upgraded = yaml.safe_load(config.read_text(encoding="utf-8"))
        assert upgraded["config_version"] == yaml.safe_load((REPO_ROOT / "config.example.yaml").read_text(encoding="utf-8"))["config_version"] >= 80
        assert upgraded["sandbox"]["image"] == self.CAD
        assert upgraded["sandbox"]["bash_command_timeout"] == 1800

    def test_a_section_the_toggle_wrote_on_the_real_example_keeps_every_comment(self, tmp_path):
        """The installs this migration is for, as `make sandbox-enable MODE=container` left them at version 79.

        The toggle writes no `prewarm` or output caps, keys of
        the example's local-sandbox block. Were the upgrade to add them, it would
        rewrite the whole file through `yaml.dump` and drop every comment.
        """
        real_example = REPO_ROOT / "config.example.yaml"
        example_text = real_example.read_text(encoding="utf-8")
        version = yaml.safe_load(example_text)["config_version"]
        config = tmp_path / "config.yaml"
        config.write_text(example_text.replace(f"config_version: {version}\n", "config_version: 79\n", 1), encoding="utf-8")
        assert _load_toggle().toggle("enable", config, "container", "stock") == 0
        before = config.read_text(encoding="utf-8").splitlines(keepends=True)

        assert config_upgrade.upgrade(config, real_example, REPO_ROOT) == 0

        after = config.read_text(encoding="utf-8").splitlines(keepends=True)
        assert len(after) == len(before)
        assert [(old, new) for old, new in zip(before, after, strict=True) if old != new] == [
            ("config_version: 79\n", f"config_version: {version}\n"),
            (f"  image: {self.STOCK}\n", f"  image: {self.CAD}\n"),
        ]

    def test_the_constants_are_the_toggles(self, monkeypatch):
        """This script imports nothing else, so it carries copies; they must not drift."""
        toggle = _load_toggle()
        upgrade = _load_script()
        assert upgrade._STOCK_SANDBOX_IMAGE == toggle.AIO_SANDBOX_IMAGE
        assert upgrade._CAD_SANDBOX_IMAGE == toggle.CAD_SANDBOX_IMAGE
        assert upgrade._AIO_PROVIDER == toggle.AIO_PROVIDER
        for section in (None, {}, {"network": None}, {"network": {}}, {"network": {"mode": "open"}}, {"network": {"mode": "allowlist"}}, {"network": {"mode": "isolated"}}):
            assert upgrade.sandbox_network_mode(section) == toggle.sandbox_network_mode(section)
        for system, cli in (("Darwin", "/usr/local/bin/container"), ("Darwin", None), ("Linux", "/usr/bin/container")):
            for module in (upgrade, toggle):
                monkeypatch.setattr(module.platform, "system", lambda system=system: system)
                monkeypatch.setattr(module.shutil, "which", lambda name, cli=cli: cli if name == "container" else None)
            for network_mode in ("open", "allowlist", "isolated"):
                expected = system == "Darwin" and cli is not None and network_mode == "open"
                assert upgrade.apple_container_runtime(network_mode) is toggle.apple_container_runtime(network_mode) is expected


class TestStockCompactionMigration:
    """Migration 81: the shipped compaction trigger and keep follow a large window (roadmap item 79).

    The trigger was a fixed 32,000 tokens and the keep ten messages, so a 500K
    or 1M window compacted at a 32K model's whole window. Only those exact
    shipped values move, each by a change to its own line, so the file's
    comments survive; a value the user chose is the user's.
    """

    STOCK = textwrap.dedent(
        """\
        config_version: 80
        # my settings
        models: []
        new_section:
          enabled: true
        sandbox:
          use: deerflow.sandbox.local:LocalSandboxProvider
        summarization:
          enabled: true
          model_name: null  # mine
          trigger:
            # Trigger when token count reaches 32000
            - type: tokens
              value: 32000
            # Uncomment to also trigger when message count reaches 50
            # - type: messages
            #   value: 50
          keep:
            # Keep the most recent 10 messages (recommended)
            type: messages
            value: 10
            # Alternative: Keep specific token count
            # type: tokens
            # value: 3000
          trim_tokens_to_summarize: 15564
        tools: []
        """
    )
    TRIGGER_COMMENT = "    # Trigger when token count reaches 150000: a ceiling the model's window lowers (see config.example.yaml)\n"
    KEEP_COMMENT = "    # Keep the most recent 30000 tokens (recommended): at most half the trigger (see config.example.yaml)\n"

    def _upgrade(self, tmp_path: Path, text: str) -> str:
        example = _write_example(tmp_path, version=81)
        config = tmp_path / "config.yaml"
        config.write_text(text, encoding="utf-8")
        assert config_upgrade.upgrade(config, example, REPO_ROOT) == 0
        return config.read_text(encoding="utf-8")

    def _migrated(self, text: str) -> str:
        return (
            text.replace("config_version: 80", "config_version: 81")
            .replace("    # Trigger when token count reaches 32000\n", self.TRIGGER_COMMENT)
            .replace("      value: 32000\n", "      value: 150000\n")
            .replace("    # Keep the most recent 10 messages (recommended)\n", self.KEEP_COMMENT)
            .replace("    type: messages\n    value: 10\n", "    type: tokens\n    value: 30000\n")
        )

    def test_the_stock_trigger_and_keep_move_and_only_their_lines_change(self, tmp_path, capsys):
        upgraded = self._upgrade(tmp_path, self.STOCK)

        assert upgraded == self._migrated(self.STOCK)
        assert yaml.safe_load(upgraded)["summarization"]["trigger"] == [{"type": "tokens", "value": 150000}]
        assert yaml.safe_load(upgraded)["summarization"]["keep"] == {"type": "tokens", "value": 30000}
        out = capsys.readouterr().out
        assert "summarization.trigger: tokens 32000 -> 150000" in out
        assert "summarization.keep: messages 10 -> tokens 30000" in out
        assert (tmp_path / "config.yaml.bak").read_text(encoding="utf-8") == self.STOCK

    def test_a_crlf_file_and_a_single_clause_mapping_move_too(self, tmp_path):
        original = self.STOCK.replace("    - type: tokens\n      value: 32000\n", "      type: tokens\n      value: 32000\n").replace("\n", "\r\n")
        example = _write_example(tmp_path, version=81)
        config = tmp_path / "config.yaml"
        config.write_bytes(original.encode("utf-8"))

        assert config_upgrade.upgrade(config, example, REPO_ROOT) == 0

        upgraded = yaml.safe_load(config.read_bytes().decode("utf-8"))
        assert upgraded["summarization"]["trigger"] == {"type": "tokens", "value": 150000}
        assert upgraded["summarization"]["keep"] == {"type": "tokens", "value": 30000}

    @pytest.mark.parametrize(
        ("old", "new"),
        [
            ("      value: 32000\n", "      value: 40000\n"),
            ("      value: 32000\n", "      value: 32000\n    - type: messages\n      value: 50\n"),
        ],
        ids=["another-value", "two-clauses"],
    )
    def test_a_trigger_the_user_chose_is_left_alone(self, tmp_path, old, new):
        original = self.STOCK.replace(old, new)

        upgraded = self._upgrade(tmp_path, original)

        # Everything up to the keep is byte-identical; the stock keep still moves.
        assert upgraded[: upgraded.index("  keep:")] == original[: original.index("  keep:")].replace("config_version: 80", "config_version: 81")
        assert yaml.safe_load(upgraded)["summarization"]["keep"] == {"type": "tokens", "value": 30000}

    @pytest.mark.parametrize(
        "clause",
        ["    - type: messages\n      value: 50\n", "    - type: fraction\n      value: 0.8\n"],
        ids=["messages", "fraction"],
    )
    def test_the_stock_keep_stays_where_no_token_trigger_bounds_it(self, tmp_path, clause):
        """Only a ``tokens`` trigger lowers a ``tokens`` keep (``_clamp_token_keep_to_trigger``).

        Under a messages or fraction trigger, 30,000 tokens can cover a 32K
        model's whole history: compaction fires, removes nothing, and the chat
        is refused. Ten messages always leave something to summarise.
        """
        original = self.STOCK.replace("    - type: tokens\n      value: 32000\n", clause)

        upgraded = self._upgrade(tmp_path, original)

        assert upgraded == original.replace("config_version: 80", "config_version: 81")

    def test_a_config_make_setup_wrote_moves_too(self, tmp_path):
        """``make setup`` writes the example through ``yaml.safe_dump``, which puts list items at their key's indent."""
        data = yaml.safe_load(self.STOCK)
        original = yaml.safe_dump(data, default_flow_style=False, allow_unicode=True, sort_keys=False)
        assert "  trigger:\n  - type: tokens\n    value: 32000\n" in original

        upgraded = self._upgrade(tmp_path, original)

        before, after = original.splitlines(keepends=True), upgraded.splitlines(keepends=True)
        assert [(a, b) for a, b in zip(before, after, strict=True) if a != b] == [
            ("config_version: 80\n", "config_version: 81\n"),
            ("    value: 32000\n", "    value: 150000\n"),
            ("    type: messages\n", "    type: tokens\n"),
            ("    value: 10\n", "    value: 30000\n"),
        ]

    @pytest.mark.parametrize(
        ("old", "new"),
        [("    value: 10\n", "    value: 20\n"), ("    type: messages\n    value: 10\n", "    type: tokens\n    value: 3000\n")],
        ids=["more-messages", "tokens"],
    )
    def test_a_keep_the_user_chose_is_left_alone(self, tmp_path, old, new):
        original = self.STOCK.replace(old, new)

        upgraded = self._upgrade(tmp_path, original)

        assert yaml.safe_load(upgraded)["summarization"]["keep"] == yaml.safe_load(original)["summarization"]["keep"]
        assert "    # Keep the most recent 10 messages (recommended)\n" in upgraded
        assert yaml.safe_load(upgraded)["summarization"]["trigger"] == [{"type": "tokens", "value": 150000}]

    def test_a_layout_it_cannot_scope_is_left_alone(self, tmp_path):
        flow = self.STOCK.replace(
            "  trigger:\n    # Trigger when token count reaches 32000\n    - type: tokens\n      value: 32000\n",
            "  trigger: [{type: tokens, value: 32000}]\n",
        ).replace("  keep:\n    # Keep the most recent 10 messages (recommended)\n    type: messages\n    value: 10\n", "  keep: {type: messages, value: 10}\n")

        assert self._upgrade(tmp_path, flow) == flow.replace("config_version: 80", "config_version: 81")

    def test_it_runs_once(self, tmp_path):
        """An operator who goes back to 32,000 after the upgrade keeps it."""
        original = self.STOCK.replace("config_version: 80", "config_version: 81")
        assert self._upgrade(tmp_path, original) == original

    def test_a_config_without_the_section_gets_the_new_values(self, tmp_path):
        config = tmp_path / "config.yaml"
        config.write_text("config_version: 80\nmodels: []\n", encoding="utf-8")

        assert config_upgrade.upgrade(config, REPO_ROOT / "config.example.yaml", REPO_ROOT) == 0

        summarization = yaml.safe_load(config.read_text(encoding="utf-8"))["summarization"]
        assert summarization["trigger"] == [{"type": "tokens", "value": 150000}]
        assert summarization["keep"] == {"type": "tokens", "value": 30000}

    def test_an_install_many_versions_behind_ends_on_the_new_values(self, tmp_path):
        """Against the real example: the structural rewrite keeps the text migration's change."""
        old = "config_version: 60\nmodels: []\n" + self.STOCK[self.STOCK.index("summarization:") :]
        config = tmp_path / "config.yaml"
        config.write_text(old, encoding="utf-8")

        assert config_upgrade.upgrade(config, REPO_ROOT / "config.example.yaml", REPO_ROOT) == 0

        upgraded = yaml.safe_load(config.read_text(encoding="utf-8"))
        assert upgraded["config_version"] >= 81
        assert upgraded["summarization"]["trigger"] == [{"type": "tokens", "value": 150000}]
        assert upgraded["summarization"]["keep"] == {"type": "tokens", "value": 30000}
        assert upgraded["summarization"]["trim_tokens_to_summarize"] == 15564

    def test_the_real_example_at_version_80_changes_only_those_lines(self, tmp_path):
        """An existing install that copied the example: a text-only upgrade, every comment kept."""
        real_example = REPO_ROOT / "config.example.yaml"
        example_text = real_example.read_text(encoding="utf-8")
        version = yaml.safe_load(example_text)["config_version"]
        assert "      value: 150000\n" in example_text and "    type: tokens\n    value: 30000\n" in example_text
        old = (
            example_text.replace(f"config_version: {version}\n", "config_version: 80\n", 1)
            .replace("      value: 150000\n", "      value: 32000\n", 1)
            .replace("    type: tokens\n    value: 30000\n", "    type: messages\n    value: 10\n", 1)
        )
        config = tmp_path / "config.yaml"
        config.write_text(old, encoding="utf-8")
        before = old.splitlines(keepends=True)

        assert config_upgrade.upgrade(config, real_example, REPO_ROOT) == 0

        after = config.read_text(encoding="utf-8").splitlines(keepends=True)
        assert len(after) == len(before)
        assert [(a, b) for a, b in zip(before, after, strict=True) if a != b] == [
            ("config_version: 80\n", f"config_version: {version}\n"),
            ("      value: 32000\n", "      value: 150000\n"),
            ("    type: messages\n", "    type: tokens\n"),
            ("    value: 10\n", "    value: 30000\n"),
        ]


def _load_key_sync():
    spec = importlib.util.spec_from_file_location("sync_api_key_models_for_upgrade", REPO_ROOT / "scripts" / "sync-api-key-models.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class TestModelBundleEffortMigration:
    """Migration 82: the stock Claude and direct GPT-6 blocks are sent an effort (roadmap item 79, F1, F7, F8).

    A dict merge never enters ``models:``, so an existing install's key blocks
    kept sending no effort. Only a block that still holds the shipped thinking
    setup and no effort setting of its own changes: lines are inserted after its
    ``supports_thinking: true``, and a Claude block's ``max_tokens: 32000``
    becomes 64000. The user's own comments survive (only the shipped ones that
    said no effort is sent are reworded), and a commented block between the
    markers gains the same lines, so the key sync still uncomments it whole.
    """

    CLAUDE = (
        "reasoning:",
        "  thinking: optional",
        "  dialect: anthropic",
        "  effort:",
        "    path: effort",
        "    values: [low, medium, high, xhigh, max]",
        "    aliases: {minimal: low}",
    )
    CEILING = ("    max_without_thinking: high   # disabled thinking is accepted only at high or below",)
    ASTRA = ("reasoning:", "  thinking: required", "  dialect: none", "  effort:", "    values: [low, medium, high, xhigh, max]", "    default: medium", "    aliases: {minimal: low}")
    TERRA = (
        "reasoning:",
        "  thinking: optional",
        "  dialect: none",
        "  effort:",
        "    values: [none, low, medium, high, xhigh, max]",
        "    aliases: {minimal: low}",
        "when_thinking_enabled:",
        "  reasoning_effort: medium",
        "when_thinking_disabled:",
        "  reasoning_effort: none",
    )
    OLD_COMMENT = "# accepted at effort <= high; DeerFlow sends no effort param, so the API default (high) applies"
    NEW_COMMENT = "# accepted at effort <= high; max_without_thinking lowers xhigh and max to high"

    STOCK = textwrap.dedent(
        """\
        config_version: 81
        # my settings
        models:
          # my own copy of the stock block
          - name: claude-opus-5
            display_name: Claude Opus 5 (Anthropic)
            use: langchain_anthropic:ChatAnthropic
            model: claude-opus-5
            api_key: $ANTHROPIC_API_KEY
            max_tokens: 32000
            supports_vision: true
            supports_thinking: true
            price:
              currency: USD
              input: 5.0
              output: 25.0
            when_thinking_enabled:
              thinking:
                type: adaptive
                display: summarized       # mine
            when_thinking_disabled:       # accepted at effort <= high; DeerFlow sends no effort param, so the API default (high) applies
              thinking:
                type: disabled
          # === BEGIN auto-model-config: anthropic (uncommented at startup when ANTHROPIC_API_KEY is set) ===
          # - name: claude-fable-5-2
          #   display_name: Claude Fable 5.2 (Anthropic)
          #   use: langchain_anthropic:ChatAnthropic
          #   model: claude-fable-5-2
          #   api_key: $ANTHROPIC_API_KEY
          #   max_tokens: 32000
          #   supports_vision: true
          #   supports_thinking: true
          #   when_thinking_enabled:
          #     thinking:
          #       type: adaptive
          #       display: summarized
          #   when_thinking_disabled:       # Fable can't disable thinking
          #     thinking:
          #       type: adaptive
          #       display: summarized
          # === END auto-model-config: anthropic ===

          # === BEGIN auto-model-config: openai (uncommented at startup when OPENAI_API_KEY is set) ===
          # - name: openai-gpt-6.2-astra
          #   display_name: GPT-6.2 Astra (OpenAI)
          #   use: langchain_openai:ChatOpenAI
          #   model: gpt-6.2-astra
          #   api_key: $OPENAI_API_KEY
          #   base_url: https://api.openai.com/v1
          #   max_tokens: 32000
          #   use_responses_api: true        # gpt-6 tools 400 on /v1/chat/completions
          #   supports_vision: true
          #   supports_thinking: true
          #
          # - name: openai-gpt-6.1-terra
          #   display_name: GPT-6.1 Terra (OpenAI)
          #   use: langchain_openai:ChatOpenAI
          #   model: gpt-6.1-terra
          #   api_key: $OPENAI_API_KEY
          #   base_url: https://api.openai.com/v1
          #   max_tokens: 32000
          #   use_responses_api: true        # gpt-6 tools 400 on /v1/chat/completions
          #   supports_vision: true
          #   supports_thinking: true
          # === END auto-model-config: openai ===
        new_section:
          enabled: true
        sandbox:
          use: deerflow.sandbox.local:LocalSandboxProvider
        """
    )

    @staticmethod
    def _lines(prefix: str, lines: tuple[str, ...]) -> str:
        return "".join(f"{prefix}{line}\n" for line in lines)

    def _migrated(self, text: str) -> str:
        active = "    supports_thinking: true\n    price:\n"
        fable = "  #   supports_thinking: true\n  #   when_thinking_enabled:\n"
        astra = "  #   model: gpt-6.2-astra\n"
        astra_tail = "  #   api_key: $OPENAI_API_KEY\n  #   base_url: https://api.openai.com/v1\n  #   max_tokens: 32000\n"
        astra_tail += "  #   use_responses_api: true        # gpt-6 tools 400 on /v1/chat/completions\n  #   supports_vision: true\n  #   supports_thinking: true\n"
        return (
            text.replace("config_version: 81", "config_version: 82")
            .replace("    max_tokens: 32000\n    supports_vision: true\n", "    max_tokens: 64000\n    supports_vision: true\n", 1)
            .replace(active, "    supports_thinking: true\n" + self._lines("    ", self.CLAUDE + self.CEILING) + "    price:\n")
            .replace(self.OLD_COMMENT, self.NEW_COMMENT)
            .replace("  #   max_tokens: 32000\n  #   supports_vision: true\n  #   supports_thinking: true\n  #   when", "  #   max_tokens: 64000\n  #   supports_vision: true\n  #   supports_thinking: true\n  #   when")
            .replace(fable, "  #   supports_thinking: true\n" + self._lines("  #   ", self.CLAUDE) + "  #   when_thinking_enabled:\n")
            .replace(astra + astra_tail, astra + astra_tail + self._lines("  #   ", self.ASTRA))
            .replace("  #   supports_thinking: true\n  # === END auto-model-config: openai ===", "  #   supports_thinking: true\n" + self._lines("  #   ", self.TERRA) + "  # === END auto-model-config: openai ===")
        )

    def _upgrade(self, tmp_path: Path, text: str) -> str:
        example = _write_example(tmp_path, version=82)
        config = tmp_path / "config.yaml"
        config.write_text(text, encoding="utf-8")
        assert config_upgrade.upgrade(config, example, REPO_ROOT) == 0
        return config.read_text(encoding="utf-8")

    def test_stock_blocks_gain_the_contract_and_only_their_lines_change(self, tmp_path, capsys):
        upgraded = self._upgrade(tmp_path, self.STOCK)

        assert upgraded == self._migrated(self.STOCK)
        active = yaml.safe_load(upgraded)["models"][0]
        assert active["max_tokens"] == 64000
        assert active["reasoning"]["effort"]["max_without_thinking"] == "high"
        out = capsys.readouterr().out
        assert "claude-opus-5" in out and "claude-fable-5-2" in out and "openai-gpt-6.1-terra" in out
        assert (tmp_path / "config.yaml.bak").read_text(encoding="utf-8") == self.STOCK

    def test_the_key_sync_still_uncomments_the_migrated_blocks_into_loadable_models(self, tmp_path):
        from deerflow.config.managed_model_providers import _capabilities
        from deerflow.config.model_config import ModelConfig

        upgraded = self._upgrade(tmp_path, self.STOCK)
        enabled = _load_key_sync().sync(upgraded, {"anthropic", "openai"})

        by_name = {entry["name"]: entry for entry in yaml.safe_load(enabled)["models"]}
        assert set(by_name) == {"claude-opus-5", "claude-fable-5-2", "openai-gpt-6.2-astra", "openai-gpt-6.1-terra"}
        for entry in by_name.values():
            assert ModelConfig.model_validate(entry).supports_reasoning_effort, entry["name"]
        assert by_name["claude-fable-5-2"]["max_tokens"] == 64000
        assert by_name["claude-fable-5-2"]["reasoning"]["effort"]["path"] == "effort"
        assert "max_without_thinking" not in by_name["claude-fable-5-2"]["reasoning"]["effort"]
        for name, model in (("openai-gpt-6.2-astra", "gpt-6.2-astra"), ("openai-gpt-6.1-terra", "gpt-6.1-terra")):
            preset = _capabilities("openai", model)
            assert by_name[name]["reasoning"] == preset["reasoning"]
            assert by_name[name].get("when_thinking_disabled") == preset.get("when_thinking_disabled")
            assert by_name[name]["max_tokens"] == 32000

    @pytest.mark.parametrize(
        ("old", "new"),
        [
            ("    supports_thinking: true\n", "    supports_thinking: true\n    reasoning_effort: high\n"),
            ("    supports_thinking: true\n", "    supports_thinking: true\n    reasoning:\n      thinking: optional\n      dialect: anthropic\n"),
            ("        type: disabled\n", "        type: adaptive\n"),
            ("    model: claude-opus-5\n", "    model: claude-opus-4-8\n"),
            ("    use: langchain_anthropic:ChatAnthropic\n", "    use: deerflow.models.claude_provider:ClaudeChatModel\n"),
        ],
        ids=["own-effort", "own-contract", "own-thinking", "other-model", "other-client"],
    )
    def test_a_block_the_user_changed_is_left_alone(self, tmp_path, old, new):
        original = self.STOCK.replace(old, new, 1)

        upgraded = self._upgrade(tmp_path, original)

        marker = "  # === BEGIN auto-model-config: anthropic"
        assert upgraded[: upgraded.index(marker)] == original[: original.index(marker)].replace("config_version: 81", "config_version: 82")
        # The commented blocks still move.
        assert upgraded[upgraded.index(marker) :] == self._migrated(original)[self._migrated(original).index(marker) :]

    def test_a_limit_the_user_chose_stays(self, tmp_path):
        original = self.STOCK.replace("    max_tokens: 32000\n", "    max_tokens: 48000\n", 1)

        active = yaml.safe_load(self._upgrade(tmp_path, original))["models"][0]

        assert active["max_tokens"] == 48000
        assert active["reasoning"]["dialect"] == "anthropic"

    def test_it_runs_once(self, tmp_path):
        migrated, changes = config_upgrade.add_stock_model_effort_contracts(self.STOCK)
        assert changes
        assert config_upgrade.add_stock_model_effort_contracts(migrated) == (migrated, [])
        # An operator who goes back to the old block after the upgrade keeps it.
        stamped = self.STOCK.replace("config_version: 81", "config_version: 82")
        assert self._upgrade(tmp_path, stamped) == stamped

    def test_a_crlf_file_moves_too(self, tmp_path):
        crlf = self.STOCK.replace("\n", "\r\n")
        expected = self._migrated(self.STOCK).replace("config_version: 82", "config_version: 81")

        # The transform keeps each line's own ending ...
        assert config_upgrade.add_stock_model_effort_contracts(crlf)[0] == expected.replace("\n", "\r\n")

        # ... and the upgrader reads with universal newlines, as it always has.
        config = tmp_path / "config.yaml"
        config.write_bytes(crlf.encode("utf-8"))
        assert config_upgrade.upgrade(config, _write_example(tmp_path, version=82), REPO_ROOT) == 0
        assert config.read_bytes().decode("utf-8") == self._migrated(self.STOCK)

    @pytest.mark.parametrize("bundle_name", ["ANTHROPIC_BUNDLE_MODELS", "OPENAI_HOME_BUNDLE_MODELS"])
    def test_a_config_make_setup_wrote_ends_on_the_current_bundle(self, bundle_name):
        """``make setup`` writes the bundle flush under ``models:``, with YAML anchors for the shared Claude templates."""
        import copy

        from wizard import providers
        from wizard.writer import build_minimal_config

        # The bundle moved to ClaudeChatModel after this migration, which leaves an
        # installed block's client alone.
        current = copy.deepcopy(getattr(providers, bundle_name))
        for entry in current:
            if entry["use"] == "deerflow.models.claude_provider:ClaudeChatModel":
                entry["use"] = "langchain_anthropic:ChatAnthropic"
                del entry["retry_max_attempts"]
        old = copy.deepcopy(current)
        for entry in old:
            for key in ("reasoning", "when_thinking_enabled", "when_thinking_disabled") if entry["model"].startswith("gpt-6") else ("reasoning",):
                entry.pop(key, None)
            if entry["model"].startswith("claude-"):
                entry["max_tokens"] = 32000
        text = build_minimal_config(provider_use="x", model_name="m", display_name="d", api_key_field="api_key", env_var="E", config_version=81, model_entries=old)
        assert "\n- name:" in text
        assert ("&id001" in text) == (bundle_name == "ANTHROPIC_BUNDLE_MODELS")

        migrated, changes = config_upgrade.add_stock_model_effort_contracts(text)

        assert len(changes) == len(current)
        assert yaml.safe_load(migrated)["models"] == current
        before = [line for line in text.splitlines() if "max_tokens" not in line]
        assert [line for line in migrated.splitlines() if "max_tokens" not in line and line in before] == before

    def test_the_previous_example_migrates_to_the_shipped_blocks(self):
        """The marker blocks the example ships are exactly what the migration makes of the old ones.

        The old blocks are rebuilt from today's example: the inserted lines
        dropped, the old limit and the old comments put back. The Claude client
        changed later, so both sides carry the one the blocks had then.
        """
        example = (REPO_ROOT / "config.example.yaml").read_text(encoding="utf-8")
        begin, end = (example.index(f"=== {edge} auto-model-config: anthropic") for edge in ("BEGIN", "END"))
        blocks = example[begin:end].replace("use: deerflow.models.claude_provider:ClaudeChatModel", "use: langchain_anthropic:ChatAnthropic")
        blocks, retries = re.subn(r"  #   retry_max_attempts: 1 .*\n", "", blocks)
        assert retries == blocks.count("use: langchain_anthropic:ChatAnthropic") == 6
        example = example[:begin] + blocks + example[end:]
        old_lines: list[str] = []
        region = None
        dropping = False
        disabled_comments = iter(("(high)", "(medium)"))
        for line in example.splitlines(keepends=True):
            if "=== BEGIN auto-model-config: anthropic" in line or "=== BEGIN auto-model-config: openai" in line:
                region = line.split("auto-model-config: ")[1].split()[0]
            elif "=== END auto-model-config:" in line:
                region = None
            if region is not None:
                if line.startswith(("  #   reasoning:", "  #   when_thinking_enabled:", "  #   when_thinking_disabled:")) and region == "openai" or line.startswith("  #   reasoning:"):
                    dropping = True
                    continue
                if dropping and line.startswith("  #     "):
                    continue
                dropping = False
                if region == "anthropic":
                    line = line.replace("  #   max_tokens: 64000\n", "  #   max_tokens: 32000\n")
                    if self.NEW_COMMENT in line:
                        line = line.replace(self.NEW_COMMENT, self.OLD_COMMENT.replace("(high)", next(disabled_comments)))
            old_lines.append(line)
        old = "".join(old_lines).replace(config_upgrade._CLAUDE_NEW_NOTE, config_upgrade._CLAUDE_OLD_NOTE)
        regions = "".join(old[old.index(f"BEGIN auto-model-config: {slug}") : old.index(f"END auto-model-config: {slug}")] for slug in ("anthropic", "openai"))
        assert "  #   reasoning:" not in regions and "max_tokens: 64000" not in regions and "max_without_thinking" not in regions

        migrated, changes = config_upgrade.add_stock_model_effort_contracts(old)

        assert migrated == example
        assert len(changes) == 10

    def test_an_install_many_versions_behind_ends_with_the_contract(self, tmp_path):
        """Against the real example: the structural rewrite keeps the text migration's lines."""
        stock = self.STOCK
        old = "config_version: 60\n" + stock[stock.index("models:") : stock.index("  # === BEGIN")]
        config = tmp_path / "config.yaml"
        config.write_text(old, encoding="utf-8")

        assert config_upgrade.upgrade(config, REPO_ROOT / "config.example.yaml", REPO_ROOT) == 0

        upgraded = yaml.safe_load(config.read_text(encoding="utf-8"))
        assert upgraded["config_version"] >= 82
        assert upgraded["models"][0]["max_tokens"] == 64000
        assert upgraded["models"][0]["reasoning"]["effort"]["max_without_thinking"] == "high"


class TestStockGrokMigration:
    """Migration 87: a direct xAI entry moves to xAI's Responses API and is sent an effort (roadmap item 79, B4, F2).

    On Chat Completions a Grok entry answers and loses its thinking at every tool
    call, without an error. The entry moves only when every setting in it does the
    same on the new client; one with a setting of its own for the effort, the API or
    the request stays as it is, whole.
    """

    CHAT = "langchain_openai:ChatOpenAI"
    GROK = "deerflow.models.patched_grok:PatchedChatGrok"
    FLAGSHIP = (
        "reasoning:",
        "  thinking: required",
        "  dialect: none",
        "  effort:",
        "    values: [low, medium, high, xhigh]",
        "    default: high",
        "    aliases: {minimal: low, max: xhigh}",
    )
    CHEAPER = (
        "reasoning:",
        "  thinking: optional",
        "  dialect: none",
        "  effort:",
        "    values: [none, low, medium, high, xhigh]",
        "    default: low                 # when no effort is named; it wins over when_thinking_enabled",
        "    aliases: {minimal: low, max: xhigh}",
        "when_thinking_enabled:",
        "  reasoning_effort: medium",
        "when_thinking_disabled:",
        "  reasoning_effort: none",
    )

    STOCK = textwrap.dedent(
        """\
        config_version: 86
        # my settings
        models:
          # my own copy of the stock block
          - name: my-grok
            display_name: Grok 4.7 (xAI)
            use: langchain_openai:ChatOpenAI   # the xAI key
            model: grok-4.7
            api_key: $XAI_API_KEY
            base_url: https://api.x.ai/v1
            request_timeout: 600.0
            max_retries: 2
            max_tokens: 32000
            supports_vision: true
            supports_thinking: true            # mine
            price:
              currency: USD
              input: 2.0
              output: 6.0
          # Routed, so it is not xAI's own API.
          - name: openrouter-grok-4.7
            use: langchain_openai:ChatOpenAI
            model: x-ai/grok-4.7
            api_key: $OPENROUTER_API_KEY
            base_url: https://openrouter.ai/api/v1
            supports_thinking: true
          # === BEGIN auto-model-config: xai (uncommented at startup when XAI_API_KEY is set) ===
          # - name: xai-grok-4.7
          #   display_name: Grok 4.7 (xAI)
          #   use: langchain_openai:ChatOpenAI
          #   model: grok-4.7
          #   api_key: $XAI_API_KEY
          #   base_url: https://api.x.ai/v1
          #   max_tokens: 32000
          #   supports_vision: true
          #   supports_thinking: true
          #
          # - name: xai-grok-4.3
          #   display_name: Grok 4.3 (xAI)
          #   use: langchain_openai:ChatOpenAI
          #   model: grok-4.3
          #   api_key: $XAI_API_KEY
          #   base_url: https://api.x.ai/v1
          #   max_tokens: 16000
          #   supports_vision: true
          #   supports_thinking: true
          #   price:                          # per 1M tokens
          #     currency: USD
          #     input: 1.25
          #     output: 2.5
          # === END auto-model-config: xai ===
        new_section:
          enabled: true
        sandbox:
          use: deerflow.sandbox.local:LocalSandboxProvider
        """
    )
    BLOCKS = "  # === BEGIN auto-model-config: xai"

    @staticmethod
    def _lines(prefix: str, lines: tuple[str, ...]) -> str:
        return "".join(f"{prefix}{line}\n" for line in lines)

    def _migrated(self, text: str) -> str:
        active, commented = text.replace("config_version: 86", "config_version: 87").split(self.BLOCKS)
        active = active.replace(f"use: {self.CHAT}   # the xAI key\n", f"use: {self.GROK}   # the xAI key\n")
        active = active.replace("    supports_thinking: true            # mine\n", "    supports_thinking: true            # mine\n" + self._lines("    ", self.FLAGSHIP))
        commented = commented.replace(f"use: {self.CHAT}\n", f"use: {self.GROK}\n")
        commented = commented.replace("  #   supports_thinking: true\n  #\n", "  #   supports_thinking: true\n" + self._lines("  #   ", self.FLAGSHIP) + "  #\n")
        commented = commented.replace("  #   supports_thinking: true\n  #   price:", "  #   supports_thinking: true\n" + self._lines("  #   ", self.CHEAPER) + "  #   price:")
        return active + self.BLOCKS + commented

    def _upgrade(self, tmp_path: Path, text: str) -> str:
        config = tmp_path / "config.yaml"
        config.write_text(text, encoding="utf-8")
        assert config_upgrade.upgrade(config, _write_example(tmp_path, version=87), REPO_ROOT) == 0
        return config.read_text(encoding="utf-8")

    def test_the_stock_entries_move_and_only_their_lines_change(self, tmp_path, capsys):
        upgraded = self._upgrade(tmp_path, self.STOCK)

        assert upgraded == self._migrated(self.STOCK)
        mine, routed = yaml.safe_load(upgraded)["models"]
        assert mine["use"] == self.GROK and mine["reasoning"]["effort"]["default"] == "high"
        assert routed == yaml.safe_load(self.STOCK)["models"][1]
        out = capsys.readouterr().out
        assert "my-grok" in out and "xai-grok-4.3" in out and "openrouter-grok-4.7" not in out
        assert (tmp_path / "config.yaml.bak").read_text(encoding="utf-8") == self.STOCK

    def test_the_key_sync_still_uncomments_the_moved_blocks_into_working_models(self, tmp_path):
        from deerflow.config.app_config import AppConfig
        from deerflow.models.factory import create_chat_model
        from deerflow.models.patched_grok import PatchedChatGrok

        enabled = _load_key_sync().sync(self._upgrade(tmp_path, self.STOCK), {"xai"})

        entries = [{**entry, "api_key": "test"} for entry in yaml.safe_load(enabled)["models"] if entry["base_url"] == "https://api.x.ai/v1"]
        assert [entry["name"] for entry in entries] == ["my-grok", "xai-grok-4.7", "xai-grok-4.3"]
        config = AppConfig.model_validate({"models": entries, "sandbox": {"use": "deerflow.sandbox.local:LocalSandboxProvider"}})
        for entry, flash in zip(entries, ("low", "low", "none")):
            for asked, sent in ((("xhigh", True), "xhigh"), (("minimal", False), flash)):
                model = create_chat_model(entry["name"], thinking_enabled=asked[1], reasoning_effort=asked[0], app_config=config, attach_tracing=False)
                assert isinstance(model, PatchedChatGrok)
                assert model._get_request_payload("hi")["reasoning"] == {"effort": sent}, entry["name"]

    @pytest.mark.parametrize(
        "line",
        [
            # The effort or the thinking is the owner's choice.
            "reasoning_effort: high",
            "supports_reasoning_effort: true",
            "reasoning: {thinking: optional, dialect: none}",
            "thinking: {type: enabled}",
            "when_thinking_enabled: {reasoning_effort: high}",
            "when_thinking_disabled: {reasoning_effort: low}",
            # So is the API.
            "use_responses_api: true",
            "use_responses_api: false",
            "output_version: responses/v1",
            "store: true",
            "include: [reasoning.encrypted_content]",
            # Written for a Chat Completions body, or refused by the Responses client.
            "extra_body: {reasoning_effort: high}",
            "model_kwargs: {user: me}",
            "seed: 7",
            "stop: [END]",
            "n: 1",
            "logprobs: true",
            "logit_bias: {'1': 1}",
            "frequency_penalty: 0.1",
            "presence_penalty: 0.1",
            # A key nobody has tried is not guessed at.
            "some_future_option: 1",
        ],
    )
    def test_an_entry_with_a_setting_of_its_own_stays_whole(self, tmp_path, line):
        original = self.STOCK.replace("    max_retries: 2\n", f"    max_retries: 2\n    {line}\n", 1)

        upgraded = self._upgrade(tmp_path, original)

        assert upgraded.split(self.BLOCKS)[0] == original.split(self.BLOCKS)[0].replace("config_version: 86", "config_version: 87")
        # The commented blocks still move.
        assert upgraded.split(self.BLOCKS)[1] == self._migrated(original).split(self.BLOCKS)[1]

    @pytest.mark.parametrize(
        ("old", "new"),
        [
            ("    model: grok-4.7\n", "    model: grok-4.6\n"),
            ("    base_url: https://api.x.ai/v1\n", "    base_url: https://proxy.example.com/v1\n"),
            ("    use: langchain_openai:ChatOpenAI   #", "    use: deerflow.models.patched_openai:PatchedChatOpenAI   #"),
            ("    supports_thinking: true            # mine\n", "    supports_thinking: false           # mine\n"),
        ],
        ids=["other-model", "other-endpoint", "other-client", "thinking-off"],
    )
    def test_an_entry_that_is_not_the_stock_one_stays_whole(self, tmp_path, old, new):
        original = self.STOCK.replace(old, new, 1)
        assert original != self.STOCK

        upgraded = self._upgrade(tmp_path, original)

        assert upgraded.split(self.BLOCKS)[0] == original.split(self.BLOCKS)[0].replace("config_version: 86", "config_version: 87")

    # A value for each setting that may move, and where it shows in the request (None: not in the body).
    CARRIED = {
        "description": ("Mine", None),
        "aliases": (["grok"], None),
        "timeout": (30.0, None),
        "context_window": (500000, None),
        "pricing": ({"currency": "USD", "input_per_million": 2.0, "output_per_million": 6.0}, None),
        "discount": ({"input": 1.0, "output": 3.0}, None),
        "fallback": (["other"], None),
        "fallbacks": (["other"], None),
        "request_admission": ({"requests_per_minute": 60}, None),
        "temperature": (0.5, ("temperature", 0.5)),
        "top_p": (0.9, ("top_p", 0.9)),
        "streaming": (True, None),
        "stream_usage": (True, None),
        "stream_chunk_timeout": (300.0, None),
        "default_headers": ({"x-team": "cad"}, None),
    }

    @pytest.mark.parametrize("key", CARRIED)
    def test_a_setting_that_works_on_both_clients_moves_with_its_entry(self, tmp_path, key):
        import httpx
        from support import xai_responses

        from deerflow.config.app_config import AppConfig
        from deerflow.config.model_config import ModelConfig
        from deerflow.models.factory import create_chat_model

        value, shown = self.CARRIED[key]
        original = self.STOCK.replace("    max_retries: 2\n", "    max_retries: 2\n" + f"    {key}: {json.dumps(value)}\n", 1)
        entry = yaml.safe_load(self._upgrade(tmp_path, original))["models"][0]
        assert (entry["use"], entry[key]) == (self.GROK, value)

        # The new client takes it: a key it does not know fails every request with a TypeError.
        bodies = []

        def handle(request):
            bodies.append(json.loads(request.content))
            return xai_responses.reply(bodies[-1], xai_responses.message("Hi"))

        config = AppConfig.model_validate({"models": [ModelConfig(**{**entry, "api_key": "test"})], "sandbox": {"use": "deerflow.sandbox.local:LocalSandboxProvider"}})
        with httpx.Client(transport=httpx.MockTransport(handle), trust_env=False) as client:
            model = create_chat_model(app_config=config, attach_tracing=False, http_client=client)
            assert model.invoke("hi").text == "Hi"
        assert shown is None or bodies[0][shown[0]] == shown[1]

    def test_every_setting_that_may_move_was_tried(self):
        stock = {"name", "display_name", "use", "model", "api_key", "base_url", "request_timeout", "max_retries", "max_tokens", "supports_vision", "supports_thinking", "price"}
        assert config_upgrade._GROK_CARRIED_SETTINGS == stock | set(self.CARRIED)

    def test_an_entry_already_on_the_new_client_gains_the_contract_alone(self, tmp_path):
        """Seeded from the example of 2026-12-31, or changed by hand as the guide said then."""
        original = self.STOCK.replace(f"use: {self.CHAT}   # the xAI key", f"use: {self.GROK}   # the xAI key").replace(f"  #   use: {self.CHAT}", f"  #   use: {self.GROK}")

        assert self._upgrade(tmp_path, original) == self._migrated(self.STOCK)

    def test_it_runs_once(self, tmp_path):
        migrated, changes = config_upgrade.move_stock_grok_to_the_responses_api(self.STOCK)
        assert len(changes) == 3
        assert config_upgrade.move_stock_grok_to_the_responses_api(migrated) == (migrated, [])
        # An operator who goes back to the old client after the upgrade keeps it.
        stamped = self.STOCK.replace("config_version: 86", "config_version: 87")
        assert self._upgrade(tmp_path, stamped) == stamped

    def test_a_crlf_file_moves_too(self):
        expected = self._migrated(self.STOCK).replace("config_version: 87", "config_version: 86")
        assert config_upgrade.move_stock_grok_to_the_responses_api(self.STOCK.replace("\n", "\r\n"))[0] == expected.replace("\n", "\r\n")

    def test_a_config_make_setup_wrote_ends_on_the_current_bundle(self):
        from wizard.providers import XAI_HOME_BUNDLE_MODELS
        from wizard.writer import build_minimal_config

        contract = {"reasoning", "when_thinking_enabled", "when_thinking_disabled"}
        old = [{key: value for key, value in entry.items() if key not in contract} | {"use": self.CHAT} for entry in XAI_HOME_BUNDLE_MODELS]
        text = build_minimal_config(provider_use="x", model_name="m", display_name="d", api_key_field="api_key", env_var="E", config_version=86, model_entries=old)

        migrated, changes = config_upgrade.move_stock_grok_to_the_responses_api(text)

        assert len(changes) == 2
        assert yaml.safe_load(migrated)["models"] == XAI_HOME_BUNDLE_MODELS

    @staticmethod
    def _previous_example(client: str) -> str:
        """Today's example with its xAI blocks as they were at version 86: no contract, and ``client``."""
        example = (REPO_ROOT / "config.example.yaml").read_text(encoding="utf-8")
        begin, end = (example.index(f"=== {edge} auto-model-config: xai") for edge in ("BEGIN", "END"))
        block, contracts = re.subn(r"  #   (?:reasoning|when_thinking_enabled|when_thinking_disabled):\n(?:  #     .*\n)+", "", example[begin:end])
        assert contracts == 4
        block, clients = re.subn(r"use: deerflow\.models\.patched_grok:PatchedChatGrok", f"use: {client}", block)
        assert clients == 2
        note = config_upgrade._GROK_NEW_NOTE
        assert example.count(note) == 1
        old = (example[:begin] + block + example[end:]).replace(note, config_upgrade._GROK_OLD_NOTE)
        return re.sub(r"(?m)^config_version: .*$", "config_version: 86", old)

    @pytest.mark.parametrize("client", [CHAT, GROK])
    def test_the_previous_example_migrates_to_the_shipped_blocks(self, client):
        migrated, changes = config_upgrade.move_stock_grok_to_the_responses_api(self._previous_example(client))

        assert len(changes) == 2
        assert migrated == re.sub(r"(?m)^config_version: .*$", "config_version: 86", (REPO_ROOT / "config.example.yaml").read_text(encoding="utf-8"))

    @pytest.mark.parametrize("version", [60, 81, 86])
    def test_an_update_from_an_older_config_ends_with_working_grok_models(self, tmp_path, version):
        """What ``git pull`` and a restart do on a server with an xAI key: the upgrade, then the key sync.

        Against the real example. From an older version the new sections force a structural
        rewrite, which keeps the lines that the text migration wrote.
        """
        from deerflow.config.app_config import AppConfig
        from deerflow.models.factory import create_chat_model

        key_sync = _load_key_sync()
        text = key_sync.sync(self._previous_example(self.CHAT), {"xai"}).replace("config_version: 86", f"config_version: {version}")
        if version < 86:
            text = text.replace("\ntool_output:\n", "\nmy_old_section:\n")
        config = tmp_path / "config.yaml"
        config.write_text(text, encoding="utf-8")

        assert config_upgrade.upgrade(config, REPO_ROOT / "config.example.yaml", REPO_ROOT) == 0
        upgraded = key_sync.sync(config.read_text(encoding="utf-8"), {"xai"})

        assert ("# ── xAI Grok" in upgraded) == (version == 86), "the structural rewrite drops comments; the text path keeps them"
        example = yaml.safe_load(key_sync.sync((REPO_ROOT / "config.example.yaml").read_text(encoding="utf-8"), {"xai"}))
        loaded = yaml.safe_load(upgraded)
        assert loaded["models"] == example["models"]
        assert loaded["config_version"] == example["config_version"] >= 87
        entries = [{**entry, "api_key": "test"} for entry in loaded["models"]]
        app_config = AppConfig.model_validate({"models": entries, "sandbox": {"use": "deerflow.sandbox.local:LocalSandboxProvider"}})
        for entry in entries:
            model = create_chat_model(entry["name"], thinking_enabled=True, reasoning_effort="high", app_config=app_config, attach_tracing=False)
            assert model._get_request_payload("hi")["reasoning"] == {"effort": "high"}


class TestAnExistingSandboxSection:
    """The example's live `sandbox:` block reaches only a config without a `sandbox:` section.

    A section that exists was written whole, by `make sandbox-enable`, `make
    sandbox-disable`, `make setup` or by hand, and every key of the example
    block has a SandboxConfig default, so leaving it out changes nothing at run
    time. Merging it into such a section, also into the local one
    `make sandbox-disable` writes, would force the comment-dropping rewrite on
    every version bump, and report the config as missing fields on every launch
    once it is current.
    """

    @pytest.mark.parametrize("mode", ["external", "container"])
    def test_a_toggled_section_on_the_real_example_is_current_and_left_alone(self, tmp_path, capsys, mode):
        real_example = REPO_ROOT / "config.example.yaml"
        config = tmp_path / "config.yaml"
        config.write_text(real_example.read_text(encoding="utf-8"), encoding="utf-8")
        assert _load_toggle().toggle("enable", config, mode) == 0
        (tmp_path / "config.yaml.bak").unlink()
        original = config.read_text(encoding="utf-8")
        capsys.readouterr()

        assert config_upgrade.upgrade(config, real_example, REPO_ROOT) == 0

        assert "already up to date" in capsys.readouterr().out
        assert config.read_text(encoding="utf-8") == original
        assert not (tmp_path / "config.yaml.bak").exists()

    def test_a_disabled_section_on_the_real_example_keeps_every_comment(self, tmp_path, capsys):
        """`make sandbox-enable MODE=container`, then `make sandbox-disable`, at version 79, then the upgrade.

        The disabled section names the example's own provider but carries only
        `use` and the kept `environment:`. Were the upgrade to
        add the example block's other keys, it would rewrite the file
        through `yaml.dump` and drop every comment, and once stamped current it
        would be named as missing them on every launch.
        """
        real_example = REPO_ROOT / "config.example.yaml"
        example_text = real_example.read_text(encoding="utf-8")
        version = yaml.safe_load(example_text)["config_version"]
        config = tmp_path / "config.yaml"
        config.write_text(example_text.replace(f"config_version: {version}\n", "config_version: 79\n", 1), encoding="utf-8")
        toggle = _load_toggle()
        assert toggle.toggle("enable", config, "container") == 0
        assert toggle.toggle("disable", config) == 0
        before = config.read_text(encoding="utf-8")
        assert set(yaml.safe_load(before)["sandbox"]) == {"use", "environment"}
        capsys.readouterr()

        assert config_upgrade.upgrade(config, real_example, REPO_ROOT) == 0

        after = config.read_text(encoding="utf-8")
        before_lines, after_lines = before.splitlines(keepends=True), after.splitlines(keepends=True)
        assert len(after_lines) == len(before_lines)
        assert [(old, new) for old, new in zip(before_lines, after_lines, strict=True) if old != new] == [("config_version: 79\n", f"config_version: {version}\n")]
        assert "version bumped only" in capsys.readouterr().out
        assert (tmp_path / "config.yaml.bak").read_text(encoding="utf-8") == before

        # Stamped current now: the next launch neither warns nor writes.
        (tmp_path / "config.yaml.bak").unlink()
        assert config_upgrade.upgrade(config, real_example, REPO_ROOT) == 0

        out = capsys.readouterr().out
        assert "missing" not in out and "already up to date" in out
        assert config.read_text(encoding="utf-8") == after
        assert not (tmp_path / "config.yaml.bak").exists()

    def test_a_local_section_gets_no_key_of_the_example_block(self, tmp_path):
        example = tmp_path / "config.example.yaml"
        example.write_text("config_version: 4\nsandbox:\n  use: deerflow.sandbox.local:LocalSandboxProvider\n  prewarm: false\n", encoding="utf-8")
        config = tmp_path / "config.yaml"
        original = "config_version: 3\n# mine\nsandbox:\n  use: deerflow.sandbox.local:LocalSandboxProvider\n"
        config.write_text(original, encoding="utf-8")

        assert config_upgrade.upgrade(config, example, REPO_ROOT) == 0

        assert config.read_text(encoding="utf-8") == original.replace("config_version: 3", "config_version: 4")

    def test_a_config_without_a_sandbox_section_gets_the_whole_block(self):
        example = {"sandbox": {"use": "deerflow.sandbox.local:LocalSandboxProvider", "prewarm": False}, "models": []}

        assert config_upgrade.example_to_merge({"models": []}, example) is example
        for sandbox in ({"use": "deerflow.community.aio_sandbox:AioSandboxProvider"}, {"use": "deerflow.sandbox.local:LocalSandboxProvider"}, None):
            assert config_upgrade.example_to_merge({"sandbox": sandbox}, example) == {"models": []}


def _write_example_with_tools(tmp_path: Path, version: int = 3) -> Path:
    example = tmp_path / "config.example.yaml"
    example.write_text(
        textwrap.dedent(
            f"""\
            config_version: {version}
            sandbox:
              use: deerflow.sandbox.local:LocalSandboxProvider
            models: []
            tools:
              - name: web_search
                group: web
                use: deerflow.community.searxng.tools:web_search_tool
              - name: web_fetch
                group: web
                use: deerflow.community.web_fetch.tools:web_fetch_tool
                backend: camoufox
              - name: bash
                group: bash
                use: deerflow.sandbox.tools:bash_tool
            """
        ),
        encoding="utf-8",
    )
    return example


class TestDefaultToolsBackfill:
    """An existing `tools:` list regains missing default entries on upgrade.

    merge_missing is dict-based and cannot heal a reduced list, so configs from
    older bootstraps (e.g. a wizard run that declined bash) stayed tool-less
    forever — the "agent says it has no tools" failure mode.
    """

    def test_missing_default_tools_are_appended(self, tmp_path, capsys):
        import yaml

        example = _write_example_with_tools(tmp_path, version=3)
        config = tmp_path / "config.yaml"
        config.write_text(
            textwrap.dedent(
                """\
                config_version: 1
                sandbox:
                  use: custom
                models: []
                tools:
                  - name: web_search
                    group: web
                    use: deerflow.community.ddg_search.tools:web_search_tool
                """
            ),
            encoding="utf-8",
        )

        rc = config_upgrade.upgrade(config, example, REPO_ROOT)

        assert rc == 0
        data = yaml.safe_load(config.read_text(encoding="utf-8"))
        tools_by_name = {tool["name"]: tool for tool in data["tools"]}
        # Existing entry untouched (user's provider choice wins), no duplicate.
        assert sum(1 for tool in data["tools"] if tool["name"] == "web_search") == 1
        assert tools_by_name["web_search"]["use"] == "deerflow.community.ddg_search.tools:web_search_tool"
        # Missing defaults appended from the example.
        assert tools_by_name["web_fetch"]["backend"] == "camoufox"
        assert tools_by_name["bash"]["use"] == "deerflow.sandbox.tools:bash_tool"
        out = capsys.readouterr().out
        assert "+ tools[web_fetch]" in out
        assert "+ tools[bash]" in out
        assert "+ tools[web_search]" not in out

    def test_a_new_tool_group_reaches_an_existing_list(self, tmp_path, capsys):
        # An appended tool whose group is missing from `tool_groups:` works for
        # the default agent but cannot be picked for an allowlisted custom one,
        # because the agent API lists groups from that section.
        import yaml

        example = _write_example_with_tools(tmp_path, version=3)
        text = example.read_text(encoding="utf-8").replace("tools:\n", "tool_groups:\n  - name: web\n  - name: cloud_media\ntools:\n", 1)
        example.write_text(text, encoding="utf-8")
        config = tmp_path / "config.yaml"
        config.write_text("config_version: 1\nsandbox:\n  use: custom\nmodels: []\ntool_groups:\n  - name: web\n    label: kept\ntools: []\n", encoding="utf-8")

        assert config_upgrade.upgrade(config, example, REPO_ROOT) == 0

        groups = yaml.safe_load(config.read_text(encoding="utf-8"))["tool_groups"]
        assert groups == [{"name": "web", "label": "kept"}, {"name": "cloud_media"}]
        assert "+ tool_groups[cloud_media]" in capsys.readouterr().out

    def test_backfill_second_run_is_a_no_op(self, tmp_path):
        example = _write_example_with_tools(tmp_path, version=3)
        config = tmp_path / "config.yaml"
        config.write_text(
            "config_version: 1\nsandbox:\n  use: custom\nmodels: []\ntools:\n  - name: web_search\n    group: web\n    use: deerflow.community.ddg_search.tools:web_search_tool\n",
            encoding="utf-8",
        )

        assert config_upgrade.upgrade(config, example, REPO_ROOT) == 0
        after_first = config.read_text(encoding="utf-8")
        assert config_upgrade.upgrade(config, example, REPO_ROOT) == 0
        assert config.read_text(encoding="utf-8") == after_first

    def test_absent_tools_section_is_added_wholesale(self, tmp_path):
        import yaml

        example = _write_example_with_tools(tmp_path, version=3)
        config = tmp_path / "config.yaml"
        config.write_text("config_version: 1\nsandbox:\n  use: custom\nmodels: []\n", encoding="utf-8")

        rc = config_upgrade.upgrade(config, example, REPO_ROOT)

        assert rc == 0
        data = yaml.safe_load(config.read_text(encoding="utf-8"))
        assert [tool["name"] for tool in data["tools"]] == ["web_search", "web_fetch", "bash"]

    def test_backfill_helper_ignores_non_dict_entries(self):
        user = {"tools": ["not-a-dict", {"name": "bash"}]}
        example = {"tools": [{"name": "bash"}, {"name": "web_fetch", "backend": "camoufox"}, "also-not-a-dict"]}
        added = config_upgrade.backfill_missing_default_tools(user, example)
        assert added == ["tools[web_fetch]"]
        assert user["tools"][-1] == {"name": "web_fetch", "backend": "camoufox"}


class TestUpstreamSectionDelivery:
    """The delivery trap that an upstream sync re-arms every time.

    `config_version` is the *only* thing that makes the upgrade do any work, and
    upstream's copy of it sits permanently behind the fork's — the fork bumps for
    its own sections, upstream never sees them. So when an upstream merge adds a
    top-level section, the two versions can be equal, `upgrade()` short-circuits
    on "already up to date", and every existing install keeps a config that is
    silently missing the new section forever.

    Caught live on the 2026-08-12 sync: upstream added `mcp_tasks:` while leaving
    its own `config_version` at 33; the fork was at 36, so the upgrade delivered
    nothing until the fork bumped to 37. These tests make that mechanical instead
    of a human remembering to diff the two examples.
    """

    def test_an_equal_version_config_missing_a_section_says_so_loudly(self, tmp_path, capsys):
        """The exact shape of the live failure: same version, missing section.

        A version comparison cannot see this, and it is the case that actually
        reaches users -- their config is already stamped current, so nothing marks
        it as outdated. It must not pass in silence.

        It deliberately does *not* auto-deliver: this script runs on every launch
        and the merge path would rewrite the file through `yaml.dump`, stripping
        every comment. Naming the gap and leaving the file alone is the trade.
        """
        example = _write_example(tmp_path, version=3)
        example.write_text(example.read_text(encoding="utf-8") + "mcp_tasks:\n  enabled: false\n", encoding="utf-8")
        config = tmp_path / "config.yaml"
        original = "config_version: 3\n# a comment\nsandbox:\n  use: custom\nmodels: []\nnew_section:\n  enabled: false\n"
        config.write_text(original, encoding="utf-8")

        rc = config_upgrade.upgrade(config, example, REPO_ROOT)

        out = capsys.readouterr().out
        assert rc == 0
        assert "mcp_tasks" in out, "a missing section must be named, not passed over in silence"
        assert "bump `config_version`" in out
        assert config.read_text(encoding="utf-8") == original  # untouched
        assert not (tmp_path / "config.yaml.bak").exists()

    def test_an_equal_version_config_with_nothing_missing_is_still_a_byte_identical_no_op(self, tmp_path):
        """The invariant the shape check must not cost: no spurious rewrites.

        Every launch path runs this script, so an up-to-date config must come out
        untouched -- no rewrite, no `.bak` churn, and above all no comment loss.
        """
        example = _write_example(tmp_path, version=3)
        config = tmp_path / "config.yaml"
        original = "config_version: 3\n# a comment that must survive\nsandbox:\n  use: custom\nmodels: []\nnew_section:\n  enabled: false\n"
        config.write_text(original, encoding="utf-8")

        rc = config_upgrade.upgrade(config, example, REPO_ROOT)

        assert rc == 0
        assert config.read_text(encoding="utf-8") == original
        assert not (tmp_path / "config.yaml.bak").exists()

    def test_a_version_bump_delivers_every_section_the_real_example_ships(self):
        """Runs against the actual `config.example.yaml`: when a bump does happen, everything lands.

        Guards the delivery mechanism itself -- that no top-level key in the real
        example is shaped in a way `merge_missing` skips, so bumping the version
        is always sufficient to reach an existing install.

        What this deliberately does *not* guard: whether someone *remembered* to
        bump after upstream added a section. That needs the previous example to
        compare against, so it is a git-diff step in FORK.md's post-sync
        checklist, not a unit test.
        """
        import tempfile

        import yaml

        real_example = REPO_ROOT / "config.example.yaml"
        example_data = yaml.safe_load(real_example.read_text(encoding="utf-8"))

        with tempfile.TemporaryDirectory() as tmp:
            config = Path(tmp) / "config.yaml"
            config.write_text(f"config_version: {example_data['config_version'] - 1}\nmodels: []\n", encoding="utf-8")

            rc = config_upgrade.upgrade(config, real_example, REPO_ROOT)

            assert rc == 0
            delivered = yaml.safe_load(config.read_text(encoding="utf-8"))

        missing = sorted(set(example_data) - set(delivered))
        assert not missing, f"config.example.yaml ships top-level keys a version bump never delivers: {missing}"


class TestKnowledgeProviderMigration:
    """Upstream's v46 migration, ported into this fork's extracted script.

    Upstream ships this as a ``data_transform`` inside the inline heredoc that
    ``scripts/config-upgrade.sh`` used to carry. This fork extracted that
    heredoc into ``scripts/config_upgrade.py``, which only supported text
    ``replacements`` — so the port had to add ``data_transform`` support too.

    Both halves are silent when broken. An operator crossing v46 with a
    tools-only knowledge setup would simply have the capability arrive switched
    off (the example ships ``enabled: false``), and their RAGFlow connection
    settings would be stranded on a block the provider tool no longer reads.
    Nothing raises; knowledge search just stops answering.
    """

    @staticmethod
    def _example(tmp_path: Path, version: int) -> Path:
        example = tmp_path / "config.example.yaml"
        example.write_text(
            textwrap.dedent(
                f"""\
                config_version: {version}
                sandbox:
                  use: deerflow.sandbox.local:LocalSandboxProvider
                models: []
                knowledge_base:
                  enabled: false
                """
            ),
            encoding="utf-8",
        )
        return example

    def test_a_configured_knowledge_tool_keeps_the_capability_on(self, tmp_path):
        # Before the capability gate existed, configuring the provider tool WAS
        # the way to enable knowledge search. The merge would otherwise hand
        # these installs the example's `enabled: false` and switch them off.
        example = self._example(tmp_path, version=46)
        config = tmp_path / "config.yaml"
        config.write_text(
            textwrap.dedent(
                """\
                config_version: 45
                sandbox:
                  use: custom
                models: []
                tools:
                  - name: knowledge_search
                    group: knowledge
                    use: deerflow.community.ragflow.tools:knowledge_search_tool
                """
            ),
            encoding="utf-8",
        )

        assert config_upgrade.upgrade(config, example, REPO_ROOT) == 0

        merged = yaml.safe_load(config.read_text(encoding="utf-8"))
        assert merged["knowledge_base"]["enabled"] is True

    def test_ragflow_settings_move_to_the_provider_tool(self, tmp_path):
        # The generic capability block is not where provider connection settings
        # live any more. Left behind, they read as configured while the tool
        # that needs them sees nothing.
        example = self._example(tmp_path, version=46)
        config = tmp_path / "config.yaml"
        config.write_text(
            textwrap.dedent(
                """\
                config_version: 45
                sandbox:
                  use: custom
                models: []
                knowledge_base:
                  enabled: true
                  base_url: http://ragflow.internal
                  api_key: rag-secret
                  top_k: 7
                tools:
                  - name: knowledge_search
                    group: knowledge
                    use: deerflow.community.ragflow.tools:knowledge_search_tool
                """
            ),
            encoding="utf-8",
        )

        assert config_upgrade.upgrade(config, example, REPO_ROOT) == 0

        merged = yaml.safe_load(config.read_text(encoding="utf-8"))
        tool = next(t for t in merged["tools"] if t["name"] == "knowledge_search")
        assert tool["base_url"] == "http://ragflow.internal"
        assert tool["api_key"] == "rag-secret"
        assert tool["top_k"] == 7
        # ...and are gone from the generic block, not duplicated across both.
        for key in ("base_url", "api_key", "top_k"):
            assert key not in merged["knowledge_base"]

    def test_an_operators_explicit_value_is_never_overridden(self, tmp_path):
        # Someone who deliberately turned the capability off must stay off.
        example = self._example(tmp_path, version=46)
        config = tmp_path / "config.yaml"
        config.write_text(
            textwrap.dedent(
                """\
                config_version: 45
                sandbox:
                  use: custom
                models: []
                knowledge_base:
                  enabled: false
                tools:
                  - name: knowledge_search
                    group: knowledge
                    use: deerflow.community.ragflow.tools:knowledge_search_tool
                """
            ),
            encoding="utf-8",
        )

        assert config_upgrade.upgrade(config, example, REPO_ROOT) == 0

        assert yaml.safe_load(config.read_text(encoding="utf-8"))["knowledge_base"]["enabled"] is False

    def test_no_knowledge_tool_means_no_capability_invented(self, tmp_path):
        # The migration only preserves an existing setup; it must not switch the
        # capability on for someone who never configured knowledge search.
        example = self._example(tmp_path, version=46)
        config = tmp_path / "config.yaml"
        config.write_text("config_version: 45\nsandbox:\n  use: custom\nmodels: []\n", encoding="utf-8")

        assert config_upgrade.upgrade(config, example, REPO_ROOT) == 0

        assert yaml.safe_load(config.read_text(encoding="utf-8"))["knowledge_base"]["enabled"] is False


def _load_sync_script():
    spec = importlib.util.spec_from_file_location("sync_ollama_models_for_upgrade", REPO_ROOT / "scripts" / "sync-ollama-models.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class TestOllamaSettingsSurviveUpgrade:
    """An update keeps the operator's `ollama:` section, on both write paths.

    The section only exists commented out in the example, so nothing merges it
    back once it is gone; a daemon on another machine then sizes every model at
    the flat 32K with no error. The re-dump path must also leave it in a shape
    the sync's text scanner still reads.
    """

    SETTINGS = {"kv_cache_type": "q8_0", "vram_gb": 24}

    def _example(self, tmp_path: Path, adds_keys: bool) -> Path:
        text = "config_version: 58\nmodels: []\nsandbox:\n  use: deerflow.sandbox.local:LocalSandboxProvider\n"
        if adds_keys:
            text += "new_section:\n  enabled: true\n"
        example = tmp_path / "config.example.yaml"
        example.write_text(text, encoding="utf-8")
        return example

    @pytest.mark.parametrize("adds_keys", [True, False], ids=["re-dump", "version-only"])
    def test_the_section_survives_and_the_sync_still_reads_it(self, tmp_path, adds_keys):
        sync = _load_sync_script()
        base = "config_version: 41\nmodels:\n  - name: gpt-4o\n    use: langchain_openai:ChatOpenAI\n    model: gpt-4o\nsandbox:\n  use: deerflow.sandbox.local:LocalSandboxProvider\n"
        config = tmp_path / "config.yaml"
        config.write_text(sync.sync(base, [("qwen3:8b", ["tools"], 65536)]) + "\nollama:\n  kv_cache_type: q8_0\n  vram_gb: 24\n", encoding="utf-8")

        assert config_upgrade.upgrade(config, self._example(tmp_path, adds_keys), REPO_ROOT) == 0

        upgraded = config.read_text(encoding="utf-8")
        assert yaml.safe_load(upgraded).get("ollama") == self.SETTINGS
        assert sync.parse_ollama_settings(upgraded) == {"kv_cache_type": "q8_0", "vram_gb": 24.0}


class TestOllamaSyncBlockSurvivesUpgrade:
    """The structural re-dump used to drop the ollama-sync markers and write
    ``- name:`` flush under ``models:``. The next launch's sync then kept the
    unmarked entries and appended a two-space block after them: invalid YAML
    plus duplicate model names, and a Gateway that cannot load its config.
    Reproduced on the home server going from config_version 41 to 58."""

    SYNCED = [("qwen3:8b", ["tools"], 32768), ("llava:13b", ["vision"])]

    def _v41_config(self, sync) -> str:
        base = textwrap.dedent(
            """\
            config_version: 41
            # hand-maintained cloud models
            models:
              - name: gpt-4o
                display_name: GPT-4o
                use: langchain_openai:ChatOpenAI
                model: gpt-4o
            sandbox:
              use: deerflow.sandbox.local:LocalSandboxProvider
            """
        )
        return sync.sync(base, self.SYNCED)

    def _example(self, tmp_path: Path) -> Path:
        example = tmp_path / "config.example.yaml"
        example.write_text(
            textwrap.dedent(
                """\
                config_version: 58
                models: []
                sandbox:
                  use: deerflow.sandbox.local:LocalSandboxProvider
                  mounts: []
                new_section:
                  enabled: true
                  items:
                    - one
                """
            ),
            encoding="utf-8",
        )
        return example

    @staticmethod
    def _names(text: str) -> list[str]:
        return [model["name"] for model in yaml.safe_load(text)["models"]]

    def test_upgrade_keeps_the_markers_and_indents_lists(self, tmp_path):
        sync = _load_sync_script()
        config = tmp_path / "config.yaml"
        config.write_text(self._v41_config(sync), encoding="utf-8")

        assert config_upgrade.upgrade(config, self._example(tmp_path), REPO_ROOT) == 0

        upgraded = config.read_text(encoding="utf-8")
        assert upgraded.count(sync.BEGIN_MARKER) == 1
        assert upgraded.count(sync.END_MARKER) == 1
        assert "\n- " not in upgraded  # no list flush under its parent key
        assert self._names(upgraded) == ["gpt-4o", "qwen3:8b", "llava:13b"]
        assert yaml.safe_load(upgraded)["new_section"] == {"enabled": True, "items": ["one"]}

    def test_upgrade_then_sync_twice_stays_valid_and_stable(self, tmp_path):
        sync = _load_sync_script()
        config = tmp_path / "config.yaml"
        config.write_text(self._v41_config(sync), encoding="utf-8")
        config_upgrade.upgrade(config, self._example(tmp_path), REPO_ROOT)
        upgraded = config.read_text(encoding="utf-8")

        # Same daemon contents: the launch-time sync has nothing to change.
        assert sync.sync(upgraded, self.SYNCED) == upgraded

        # A new model pulled since: the block is regenerated in place.
        pulled = [*self.SYNCED, ("mistral:7b", ["tools"])]
        once = sync.sync(upgraded, pulled)
        names = self._names(once)
        assert sorted(names) == sorted(["gpt-4o", "qwen3:8b", "llava:13b", "mistral:7b"])
        assert len(names) == len(set(names))
        assert once.count(sync.BEGIN_MARKER) == 1
        assert sync.sync(once, pulled) == once

    def test_a_config_holding_only_synced_models_keeps_its_models_key(self, tmp_path):
        sync = _load_sync_script()
        config = tmp_path / "config.yaml"
        base = "config_version: 41\nmodels:\nsandbox:\n  use: deerflow.sandbox.local:LocalSandboxProvider\n"
        config.write_text(sync.sync(base, self.SYNCED), encoding="utf-8")

        config_upgrade.upgrade(config, self._example(tmp_path), REPO_ROOT)

        upgraded = config.read_text(encoding="utf-8")
        assert self._names(upgraded) == ["qwen3:8b", "llava:13b"]
        assert sync.sync(upgraded, self.SYNCED) == upgraded

    def test_markers_match_the_sync_script(self):
        sync = _load_sync_script()
        assert config_upgrade.OLLAMA_SYNC_BEGIN == sync.BEGIN_MARKER
        assert config_upgrade.OLLAMA_SYNC_END == sync.END_MARKER


class TestRaiseStockSubagentFanout:
    """Migration 83: Ultra's helper agents go from 3 at once and 6 per run to 6 and 18 (FORK.md §63)."""

    OLD_TOTAL = "\n".join(config_upgrade._OLD_TOTAL_LINES) + "\n"
    NEW_TOTAL = "\n".join(config_upgrade._NEW_TOTAL_LINES) + "\n"
    STOCK = (
        textwrap.dedent(
            """\
            config_version: 82
            sandbox:
              use: deerflow.sandbox.local:LocalSandboxProvider
            models: []
            new_section:
              enabled: true
            subagent_runtime:
              max_running: 3
              max_queued: 64
              admission_policy: queue       # queue or reject when all slots are occupied

            # subagents:
            #   # Default timeout (seconds) for built-in subagents (default: 1800 = 30 min).
            #   timeout_seconds: 1800
            #
            """
        )
        + "{total}"
        + textwrap.dedent(
            """\
            #
            #   agents:
            #     general-purpose:
            #       timeout_seconds: 2700

            subagent_batches:
              enabled: true
            """
        )
    )

    def _upgrade(self, tmp_path: Path, text: str) -> str:
        example = _write_example(tmp_path, version=83)
        # The example's shape, so the merge has nothing to add and the file is not re-dumped.
        example.write_text(example.read_text(encoding="utf-8") + "subagent_runtime:\n  max_running: 6\nsubagents:\n  max_total_per_run: 18\n", encoding="utf-8")
        config = tmp_path / "config.yaml"
        config.write_bytes(text.encode("utf-8"))
        assert config_upgrade.upgrade(config, example, REPO_ROOT) == 0
        return config.read_bytes().decode("utf-8")

    def test_the_stock_lines_move_and_only_they_change(self, tmp_path, capsys):
        original = self.STOCK.format(total=self.OLD_TOTAL)

        upgraded = self._upgrade(tmp_path, original)

        assert upgraded == (self.STOCK.format(total=self.NEW_TOTAL).replace("config_version: 82", "config_version: 83").replace("  max_running: 3\n", "  max_running: 6\n").replace("# subagents:\n", "subagents:\n"))
        data = yaml.safe_load(upgraded)
        assert (data["subagent_runtime"]["max_running"], data["subagents"]) == (6, {"max_total_per_run": 18})
        out = capsys.readouterr().out
        assert "subagent_runtime.max_running: 3 -> 6" in out
        assert "subagents.max_total_per_run: 6 -> 18" in out
        assert (tmp_path / "config.yaml.bak").read_text(encoding="utf-8") == original

    def test_values_the_user_chose_stay(self, tmp_path):
        original = self.STOCK.format(total="").replace("  max_running: 3\n", "  max_running: 4\n").replace("# subagents:\n", "subagents:\n  max_total_per_run: 10\n")

        upgraded = self._upgrade(tmp_path, original)

        assert upgraded == original.replace("config_version: 82", "config_version: 83")

    @pytest.mark.parametrize(
        ("section", "expected"),
        [
            ("subagents:\n  timeout_seconds: 900\n  max_total_per_run: 6\n", {"timeout_seconds": 900, "max_total_per_run": 18}),
            ("subagents:\n    timeout_seconds: 900\n", {"timeout_seconds": 900, "max_total_per_run": 18}),
            ("subagents:\n# nothing set yet\n", {"max_total_per_run": 18}),
            ("", {"max_total_per_run": 18}),
        ],
        ids=["uncommented-default", "key-missing", "empty-section", "no-section"],
    )
    def test_another_layout_gets_18_per_run_without_a_redump(self, tmp_path, section, expected):
        original = self.STOCK.format(total="").replace("# subagents:\n", section)

        upgraded = self._upgrade(tmp_path, original)

        assert yaml.safe_load(upgraded)["subagents"] == expected
        # Only lines changed or added: the user's comments survive.
        assert "# queue or reject when all slots are occupied" in upgraded
        assert "#       timeout_seconds: 2700" in upgraded

    def test_a_crlf_file_moves_too(self, tmp_path):
        upgraded = self._upgrade(tmp_path, self.STOCK.format(total=self.OLD_TOTAL).replace("\n", "\r\n"))

        data = yaml.safe_load(upgraded)
        assert (data["subagent_runtime"]["max_running"], data["subagents"]) == (6, {"max_total_per_run": 18})

    def test_the_shipped_example_holds_the_new_limits_and_is_left_alone(self):
        """An upstream sync that brings back 3 and 6 fails here; the migration never rewrites a current example."""
        text = (REPO_ROOT / "config.example.yaml").read_text(encoding="utf-8")
        data = yaml.safe_load(text)

        assert (data["subagent_runtime"]["max_running"], data["subagents"]["max_total_per_run"]) == (6, 18)
        assert config_upgrade.raise_stock_subagent_fanout(text) == (text, [])
        assert 83 in config_upgrade.MIGRATIONS and data["config_version"] >= 83


class TestApprovalForMcpServers:
    """Migrations 88 and 89: the untouched approval block becomes the shipped one; any other keeps its meaning (FORK.md, roadmap item 36)."""

    SHIPPED_V87 = {
        **{"enabled": False, "tools": [], "default_mode": "ask", "allowed_modes": ["ask", "auto"], "review_unknown_tools": True},
        **{"allow_tools": [], "deny_tools": [], "always_ask_tools": [], "reviewer_model": None, "reviewer_timeout_seconds": 30},
        **{"reviewer_max_input_bytes": 65536, "max_payload_bytes": 524288, "child_approval_timeout_seconds": 300, "non_interactive": "deny", "max_actions": 32},
    }

    SHIPPED_V88 = {**SHIPPED_V87, "enabled": True, "review_unknown_tools": False, "review_mcp_tools": True, "allow_mcp_servers": []}

    def _upgrade(self, tmp_path: Path, version: int = 87, **sections) -> dict:
        config = tmp_path / "config.yaml"
        config.write_text(yaml.safe_dump({"config_version": version, "log_level": "info", **sections}), encoding="utf-8")
        assert config_upgrade.upgrade(config, REPO_ROOT / "config.example.yaml", REPO_ROOT) == 0
        return yaml.safe_load(config.read_text(encoding="utf-8"))["hitl_approval"]

    def test_an_untouched_or_absent_block_takes_the_shipped_values(self, tmp_path):
        shipped = yaml.safe_load((REPO_ROOT / "config.example.yaml").read_text(encoding="utf-8"))["hitl_approval"]
        assert (shipped["enabled"], shipped["review_mcp_tools"], shipped["review_unknown_tools"], shipped["allow_mcp_servers"]) == (True, True, False, [])
        assert shipped["always_ask_tools"] == ["update_agent", "skill_manage"]
        assert self._upgrade(tmp_path, hitl_approval=self.SHIPPED_V87) == shipped
        assert self._upgrade(tmp_path, 88, hitl_approval=self.SHIPPED_V88) == shipped
        assert self._upgrade(tmp_path) == shipped
        # Servers approved in the file say nothing about other tools.
        approved = {"allow_mcp_servers": ["github"]}
        assert self._upgrade(tmp_path, 88, hitl_approval={**self.SHIPPED_V88, **approved}) == {**shipped, **approved}

    @pytest.mark.parametrize(
        "block",
        [
            {"enabled": True},
            {"enabled": True, "tools": ["bash"], "review_unknown_tools": False},
            {"enabled": False, "non_interactive": "allow"},
            {},
            {**SHIPPED_V87, "enabled": True},
            {**SHIPPED_V87, "max_actions": 8},
            {**SHIPPED_V87, "deny_tools": ["bash"]},
            {"enabled": True, "allow_tools": ["update_agent"]},
            {**SHIPPED_V87, "enabled": True, "always_ask_tools": ["bash"]},
        ],
    )
    @pytest.mark.parametrize("version", [87, 88])
    def test_an_edited_block_means_what_it_meant(self, tmp_path, block, version):
        """The merge adds the keys a block leaves out with the example's values, which no longer equal the defaults."""
        from deerflow.config.hitl_approval_config import HitlApprovalConfig

        assert HitlApprovalConfig.model_validate(self._upgrade(tmp_path, version, hitl_approval=block)) == HitlApprovalConfig.model_validate(block)

    def test_an_edited_block_is_told_what_does_not_ask(self, tmp_path, capsys):
        computer_use = {**self.SHIPPED_V88, "always_ask_tools": ["computer_session_start"]}
        assert self._upgrade(tmp_path, 88, hitl_approval=computer_use) == computer_use
        assert "add skill_manage, update_agent to hitl_approval.always_ask_tools" in capsys.readouterr().out
        self._upgrade(tmp_path, 88, hitl_approval={**computer_use, "enabled": False})
        self._upgrade(tmp_path, 88, hitl_approval=self.SHIPPED_V88)
        assert "NOTE" not in capsys.readouterr().out
