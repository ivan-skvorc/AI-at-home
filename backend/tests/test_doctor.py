"""Unit tests for scripts/doctor.py.

Run from repo root:
    cd backend && uv run pytest tests/test_doctor.py -v
"""

from __future__ import annotations

import builtins
import importlib.util
import ipaddress
import json
import sys
from pathlib import Path

import doctor
import pytest
import yaml

REPO_ROOT = Path(__file__).resolve().parents[2]


def _load_script(path: Path, name: str):
    assert path.exists(), f"{path} must exist"
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec is not None
    assert spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.mark.parametrize("host_encoding", ["ascii", "cp936"])
@pytest.mark.parametrize("stream", ["stdout", "stderr"])
def test_run_preserves_tool_diagnostics_with_invalid_utf8(monkeypatch, host_encoding, stream):
    monkeypatch.setattr(doctor.subprocess, "_text_encoding", lambda: host_encoding)
    output = "v22.0.0 ✓ 检查通过 ".encode() + b"\xff\n"
    code = f"import sys; sys.{stream}.buffer.write({output!r})"

    result = doctor._run([sys.executable, "-c", code])

    assert result == "v22.0.0 ✓ 检查通过 \ufffd"


# ---------------------------------------------------------------------------
# check_python
# ---------------------------------------------------------------------------


class TestCheckPython:
    def test_current_python_passes(self):
        result = doctor.check_python()
        assert sys.version_info >= (3, 12)
        assert result.status == "ok"


# ---------------------------------------------------------------------------
# check_pnpm
# ---------------------------------------------------------------------------


class TestCheckPnpm:
    @pytest.mark.parametrize("host_encoding", ["ascii", "cp936"])
    @pytest.mark.parametrize("returncode", [0, 7])
    def test_preserves_runner_diagnostics_with_invalid_utf8(self, tmp_path, monkeypatch, host_encoding, returncode):
        monkeypatch.setattr(doctor.subprocess, "_text_encoding", lambda: host_encoding)
        stdout = b"10.26.2\n" if returncode == 0 else "运行失败 ".encode() + b"\xff\n"
        stderr = "诊断详情 ".encode() + b"\xff\n"
        runner = tmp_path / "pnpm runner.py"
        runner.write_text(
            f"import os, sys\nassert os.getcwd() == {str(tmp_path)!r}\nassert sys.argv[1:] == ['-v']\nsys.stdout.buffer.write({stdout!r})\nsys.stderr.buffer.write({stderr!r})\nsys.exit({returncode})\n",
            encoding="utf-8",
        )
        monkeypatch.setattr(doctor, "PNPM_SCRIPT_PATH", runner)
        monkeypatch.setattr(doctor, "FRONTEND_DIR", tmp_path)

        result = doctor.check_pnpm()

        if returncode == 0:
            assert result.status == "ok"
            assert result.detail == "10.26.2"
        else:
            assert result.status == "fail"
            assert result.detail == "诊断详情 \ufffd\n运行失败 \ufffd"
            assert result.fix is not None

    def test_resolves_shared_runner_from_relative_script_path(self, monkeypatch):
        # Load the script as `scripts/doctor.py`, as a user would from the
        # repository root. The derived paths must not depend on that relative
        # invocation path.
        monkeypatch.chdir(REPO_ROOT)
        relative_doctor = _load_script(Path("scripts/doctor.py"), "deerflow_doctor_relative")

        assert relative_doctor.PNPM_SCRIPT_PATH == REPO_ROOT / "scripts" / "pnpm.py"
        assert relative_doctor.PNPM_SCRIPT_PATH.is_absolute()
        assert relative_doctor.FRONTEND_DIR == REPO_ROOT / "frontend"
        assert relative_doctor.FRONTEND_DIR.is_absolute()

    def test_uses_shared_runner_from_frontend(self, monkeypatch):
        captured = {}

        def fake_run(cmd, **kwargs):
            captured["cmd"] = cmd
            captured["kwargs"] = kwargs
            return doctor.subprocess.CompletedProcess(cmd, 0, stdout="10.26.2\n", stderr="")

        monkeypatch.setattr(doctor.subprocess, "run", fake_run)

        result = doctor.check_pnpm()

        expected_runner = doctor.Path(doctor.__file__).with_name("pnpm.py")
        assert result.status == "ok"
        assert result.detail == "10.26.2"
        assert captured["cmd"] == [sys.executable, str(expected_runner), "-v"]
        assert captured["kwargs"]["cwd"] == expected_runner.parent.parent / "frontend"
        assert captured["kwargs"]["shell"] is False
        assert captured["kwargs"]["check"] is False

    def test_runner_failure_is_reported_as_failure(self, monkeypatch):
        def fake_run(cmd, **kwargs):
            return doctor.subprocess.CompletedProcess(
                cmd,
                42,
                stdout="",
                stderr="Error: pnpm command failed with exit status 42.\n",
            )

        monkeypatch.setattr(doctor.subprocess, "run", fake_run)

        result = doctor.check_pnpm()

        assert result.status == "fail"
        assert "exit status 42" in result.detail
        assert result.fix is not None


# ---------------------------------------------------------------------------
# check_config_exists
# ---------------------------------------------------------------------------


class TestCheckConfigExists:
    def test_missing_config(self, tmp_path):
        result = doctor.check_config_exists(tmp_path / "config.yaml")
        assert result.status == "fail"
        assert result.fix is not None

    def test_present_config(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\n")
        result = doctor.check_config_exists(cfg)
        assert result.status == "ok"


# ---------------------------------------------------------------------------
# resolve_config_path
# ---------------------------------------------------------------------------


@pytest.fixture
def runtime_path_env(monkeypatch):
    """Clear the runtime path variables and restore them after the test.

    ``main()`` defaults ``DEER_FLOW_PROJECT_ROOT`` in ``os.environ`` the way
    ``make dev`` does. ``monkeypatch.delenv`` records nothing for an unset
    variable, so set each one first to make teardown remove what main() adds.
    """
    for name in ("DEER_FLOW_CONFIG_PATH", "DEER_FLOW_PROJECT_ROOT"):
        monkeypatch.setenv(name, "")
        monkeypatch.delenv(name)
    return monkeypatch


class TestResolveConfigPath:
    def test_uses_config_path_env(self, tmp_path, runtime_path_env):
        cfg = tmp_path / "elsewhere.yaml"
        cfg.write_text("config_version: 5\n")
        runtime_path_env.setenv("DEER_FLOW_CONFIG_PATH", str(cfg))
        runtime_path_env.setenv("DEER_FLOW_PROJECT_ROOT", str(tmp_path / "root"))

        assert doctor.resolve_config_path() == (cfg, None)

    def test_missing_config_path_env_fails(self, tmp_path, runtime_path_env):
        (tmp_path / "config.yaml").write_text("config_version: 5\n")
        missing = tmp_path / "missing.yaml"
        runtime_path_env.setenv("DEER_FLOW_CONFIG_PATH", str(missing))
        runtime_path_env.setenv("DEER_FLOW_PROJECT_ROOT", str(tmp_path))

        path, failure = doctor.resolve_config_path()

        assert path == missing
        assert failure is not None
        assert failure.status == "fail"
        assert "DEER_FLOW_CONFIG_PATH" in failure.detail
        assert "DEER_FLOW_CONFIG_PATH" in failure.fix

    def test_uses_config_under_project_root_env(self, tmp_path, runtime_path_env):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\n")
        runtime_path_env.setenv("DEER_FLOW_PROJECT_ROOT", str(tmp_path))

        assert doctor.resolve_config_path() == (cfg, None)

    def test_missing_project_root_env_fails(self, tmp_path, runtime_path_env):
        missing_root = tmp_path / "missing-root"
        runtime_path_env.setenv("DEER_FLOW_PROJECT_ROOT", str(missing_root))

        path, failure = doctor.resolve_config_path()

        assert not path.exists()
        assert failure is not None
        assert failure.status == "fail"
        assert "DEER_FLOW_PROJECT_ROOT" in failure.detail
        assert "DEER_FLOW_PROJECT_ROOT" in failure.fix

    def test_no_config_anywhere_is_a_plain_missing_config(self, tmp_path, runtime_path_env):
        from deerflow.config import app_config

        runtime_path_env.setattr(app_config, "_legacy_config_candidates", lambda: ())
        runtime_path_env.setenv("DEER_FLOW_PROJECT_ROOT", str(tmp_path))

        path, failure = doctor.resolve_config_path()

        assert path == tmp_path / "config.yaml"
        assert failure is None
        assert doctor.check_config_exists(path).fix == "Run 'make setup' to create it"

    @pytest.mark.parametrize("error", [ImportError("no module"), TypeError("ABI mismatch"), SyntaxError("bad syntax")], ids=lambda e: type(e).__name__)
    def test_unimportable_harness_is_reported_not_raised(self, tmp_path, runtime_path_env, error):
        # A broken backend environment is exactly what doctor must diagnose,
        # whatever the harness raises while its module body executes.
        real_import = builtins.__import__

        def broken_import(name, *args, **kwargs):
            if name == "deerflow.config.app_config":
                raise error
            return real_import(name, *args, **kwargs)

        runtime_path_env.setattr(builtins, "__import__", broken_import)
        runtime_path_env.setenv("DEER_FLOW_PROJECT_ROOT", str(tmp_path))

        path, failure = doctor.resolve_config_path()

        assert path == tmp_path / "config.yaml"
        assert failure is not None
        assert failure.status == "fail"
        assert "harness" in failure.detail
        assert type(error).__name__ in failure.detail
        assert failure.fix == "Run 'make install'"


# ---------------------------------------------------------------------------
# check_config_version
# ---------------------------------------------------------------------------


class TestCheckConfigVersion:
    def test_up_to_date(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\n")
        example = tmp_path / "config.example.yaml"
        example.write_text("config_version: 5\n")
        result = doctor.check_config_version(cfg, tmp_path)
        assert result.status == "ok"

    def test_outdated(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 3\n")
        example = tmp_path / "config.example.yaml"
        example.write_text("config_version: 5\n")
        result = doctor.check_config_version(cfg, tmp_path)
        assert result.status == "warn"
        assert result.fix is not None

    def test_missing_config_skipped(self, tmp_path):
        result = doctor.check_config_version(tmp_path / "config.yaml", tmp_path)
        assert result.status == "skip"


# ---------------------------------------------------------------------------
# check_run_events_durable
# ---------------------------------------------------------------------------


class TestCheckRunEventsDurable:
    """The one place that reports a Gateway whose scroll-back history is ephemeral.

    Nothing else surfaces the combination: the conversation opens, recent turns
    render from the checkpoint, and older messages just never load when the
    reader scrolls up. `make config-upgrade` fixes configs that run it; doctor
    is what tells everyone else.
    """

    def test_durable_database_with_memory_events_warns_with_a_fix(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("database:\n  backend: sqlite\nrun_events:\n  backend: memory\n")
        result = doctor.check_run_events_durable(cfg)
        assert result.status == "warn"
        assert result.fix is not None
        assert "run_events.backend: db" in result.fix

    def test_db_events_pass(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("database:\n  backend: sqlite\nrun_events:\n  backend: db\n")
        assert doctor.check_run_events_durable(cfg).status == "ok"

    def test_an_absent_run_events_section_takes_the_durable_default(self, tmp_path):
        # Mirrors RunEventsConfig's default. Reading the missing key as
        # "memory" would warn at every install that never wrote the section.
        cfg = tmp_path / "config.yaml"
        cfg.write_text("database:\n  backend: sqlite\n")
        assert doctor.check_run_events_durable(cfg).status == "ok"

    def test_memory_database_is_skipped_not_warned(self, tmp_path):
        # There is no session factory to write events through, so the memory
        # event store is the only option and the install is ephemeral by choice.
        cfg = tmp_path / "config.yaml"
        cfg.write_text("database:\n  backend: memory\nrun_events:\n  backend: memory\n")
        assert doctor.check_run_events_durable(cfg).status == "skip"

    @pytest.mark.parametrize("checkpointer_type", ["sqlite", "postgres"])
    def test_legacy_checkpointer_without_a_database_section_warns(self, tmp_path, checkpointer_type):
        # DatabaseConfig defaults to memory, so the feed lives in process memory
        # while the legacy checkpointer section keeps the checkpoints durable.
        cfg = tmp_path / "config.yaml"
        cfg.write_text(f"checkpointer:\n  type: {checkpointer_type}\n")
        result = doctor.check_run_events_durable(cfg)
        assert result.status == "warn"
        assert result.fix is not None
        # run_events is already db here; the missing piece is the database section.
        assert "backend: sqlite" in result.fix
        assert "run_events.backend: db" not in result.fix

    def test_an_absent_database_section_is_not_reported_durable(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 1\n")
        assert doctor.check_run_events_durable(cfg).status == "skip"

    def test_legacy_checkpointer_with_a_jsonl_feed_is_not_warned(self, tmp_path):
        # JSONL needs no session factory, so this feed does survive a restart.
        cfg = tmp_path / "config.yaml"
        cfg.write_text("checkpointer:\n  type: sqlite\nrun_events:\n  backend: jsonl\n")
        assert doctor.check_run_events_durable(cfg).status != "warn"

    def test_missing_config_skipped(self, tmp_path):
        assert doctor.check_run_events_durable(tmp_path / "config.yaml").status == "skip"


# ---------------------------------------------------------------------------
# check_config_loadable
# ---------------------------------------------------------------------------


class TestCheckConfigLoadable:
    def test_loadable_config(self, tmp_path, monkeypatch):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\n")
        monkeypatch.setattr(doctor, "_load_app_config", lambda _path: object())
        result = doctor.check_config_loadable(cfg)
        assert result.status == "ok"

    def test_invalid_config(self, tmp_path, monkeypatch):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\n")

        def fail(_path):
            raise ValueError("bad config")

        monkeypatch.setattr(doctor, "_load_app_config", fail)
        result = doctor.check_config_loadable(cfg)
        assert result.status == "fail"
        assert "bad config" in result.detail


# ---------------------------------------------------------------------------
# check_models_configured
# ---------------------------------------------------------------------------


class TestCheckModelsConfigured:
    def test_no_models(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nmodels: []\n")
        result = doctor.check_models_configured(cfg)
        assert result.status == "fail"

    def test_one_model(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nmodels:\n  - name: default\n    use: langchain_openai:ChatOpenAI\n    model: gpt-4o\n    api_key: $OPENAI_API_KEY\n")
        result = doctor.check_models_configured(cfg)
        assert result.status == "ok"

    def test_missing_config_skipped(self, tmp_path):
        result = doctor.check_models_configured(tmp_path / "config.yaml")
        assert result.status == "skip"

    def test_commented_out_models_block(self, tmp_path):
        # config.example.yaml ships a `models:` key whose entries are all
        # commented out, so it parses as None rather than an empty list.
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nmodels:\n  # - name: default\n")
        result = doctor.check_models_configured(cfg)
        assert result.status == "fail"


# ---------------------------------------------------------------------------
# check_llm_api_key
# ---------------------------------------------------------------------------


class TestCheckLLMApiKey:
    def test_key_set(self, tmp_path, monkeypatch):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nmodels:\n  - name: default\n    use: langchain_openai:ChatOpenAI\n    model: gpt-4o\n    api_key: $OPENAI_API_KEY\n")
        monkeypatch.setenv("OPENAI_API_KEY", "sk-test")
        results = doctor.check_llm_api_key(cfg)
        assert any(r.status == "ok" for r in results)
        assert all(r.status != "fail" for r in results)

    def test_key_missing(self, tmp_path, monkeypatch):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nmodels:\n  - name: default\n    use: langchain_openai:ChatOpenAI\n    model: gpt-4o\n    api_key: $OPENAI_API_KEY\n")
        monkeypatch.delenv("OPENAI_API_KEY", raising=False)
        results = doctor.check_llm_api_key(cfg)
        assert any(r.status == "fail" for r in results)
        failed = [r for r in results if r.status == "fail"]
        assert all(r.fix is not None for r in failed)
        assert any("OPENAI_API_KEY" in (r.fix or "") for r in failed)

    @pytest.mark.parametrize(
        "placeholder",
        ["your-openai-api-key", "replace-with-your-totokens-api-key", "   "],
    )
    def test_placeholder_key_is_not_reported_as_ready(self, tmp_path, monkeypatch, placeholder):
        cfg = tmp_path / "config.yaml"
        cfg.write_text(
            "models:\n  - name: relay\n    use: langchain_openai:ChatOpenAI\n    model: gpt-6-luna\n    api_key: $RELAY_API_KEY\n",
            encoding="utf-8",
        )
        monkeypatch.setenv("RELAY_API_KEY", placeholder)

        results = doctor.check_llm_api_key(cfg)

        assert len(results) == 1
        assert results[0].status == "fail"
        assert "RELAY_API_KEY" in (results[0].fix or "")

    def test_missing_config_returns_empty(self, tmp_path):
        results = doctor.check_llm_api_key(tmp_path / "config.yaml")
        assert results == []

    def test_commented_out_models_block_returns_empty(self, tmp_path):
        # Regression: iterating a null `models:` raised TypeError, which the
        # broad handler rendered as "('NoneType' object is not iterable)".
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nmodels:\n  # - name: default\n")
        results = doctor.check_llm_api_key(cfg)
        assert results == []


# ---------------------------------------------------------------------------
# check_llm_auth
# ---------------------------------------------------------------------------


class TestCheckLLMAuth:
    def test_codex_auth_file_missing_fails(self, tmp_path, monkeypatch):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nmodels:\n  - name: codex\n    use: deerflow.models.openai_codex_provider:CodexChatModel\n    model: gpt-5.4\n")
        monkeypatch.setenv("CODEX_AUTH_PATH", str(tmp_path / "missing-auth.json"))
        results = doctor.check_llm_auth(cfg)
        assert any(result.status == "fail" and "Codex CLI auth available" in result.label for result in results)

    def test_codex_auth_file_without_token_fails(self, tmp_path, monkeypatch):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nmodels:\n  - name: codex\n    use: deerflow.models.openai_codex_provider:CodexChatModel\n    model: gpt-5.4\n")
        auth_path = tmp_path / "auth.json"
        auth_path.write_text("{}")
        monkeypatch.setenv("CODEX_AUTH_PATH", str(auth_path))

        results = doctor.check_llm_auth(cfg)

        assert any(result.status == "fail" and "Codex CLI auth available" in result.label for result in results)

    def test_codex_auth_file_with_supported_token_shapes_passes(self, tmp_path, monkeypatch):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nmodels:\n  - name: codex\n    use: deerflow.models.openai_codex_provider:CodexChatModel\n    model: gpt-5.4\n")
        auth_path = tmp_path / "auth.json"
        monkeypatch.setenv("CODEX_AUTH_PATH", str(auth_path))

        for payload in (
            '{"access_token": "codex-token"}',
            '{"token": "codex-token"}',
            '{"tokens": {"access_token": "codex-token"}}',
        ):
            auth_path.write_text(payload)
            results = doctor.check_llm_auth(cfg)

            assert any(result.status == "ok" and "Codex CLI auth available" in result.label for result in results)

    def test_claude_oauth_env_passes(self, tmp_path, monkeypatch):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nmodels:\n  - name: claude\n    use: deerflow.models.claude_provider:ClaudeChatModel\n    model: claude-sonnet-4-6\n")
        monkeypatch.setenv("CLAUDE_CODE_OAUTH_TOKEN", "token")
        results = doctor.check_llm_auth(cfg)
        assert any(result.status == "ok" and "Claude auth available" in result.label for result in results)

    def test_claude_explicit_api_key_passes_without_cli_credentials(self, tmp_path, monkeypatch):
        monkeypatch.setenv("HOME", str(tmp_path))
        monkeypatch.setenv("USERPROFILE", str(tmp_path))
        monkeypatch.setenv("CLAUDE_CODE_CREDENTIALS_PATH", str(tmp_path / "missing.json"))
        for name in ("ANTHROPIC_API_KEY", "CLAUDE_CODE_OAUTH_TOKEN", "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR"):
            monkeypatch.delenv(name, raising=False)
        monkeypatch.setenv("TEAM_ANTHROPIC_KEY", "sk-ant-api03-inert")
        head = "config_version: 5\nmodels:\n  - name: claude\n    use: deerflow.models.claude_provider:ClaudeChatModel\n    model: claude-sonnet-4-6\n"

        for key_line, expected in (
            ("    api_key: sk-ant-api03-inert\n", "ok"),
            ("    api_key: $TEAM_ANTHROPIC_KEY\n", "ok"),
            ("    api_key: $UNSET_TEAM_KEY\n", "fail"),
            ("    api_key: your-anthropic-api-key\n", "fail"),
        ):
            cfg = tmp_path / "config.yaml"
            cfg.write_text(head + key_line)
            results = doctor.check_llm_auth(cfg)
            assert any(result.status == expected and "Claude auth available" in result.label for result in results), key_line

    def test_claude_credentials_file_without_token_fails(self, tmp_path, monkeypatch):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nmodels:\n  - name: claude\n    use: deerflow.models.claude_provider:ClaudeChatModel\n    model: claude-sonnet-4-6\n")
        credentials_path = tmp_path / "credentials.json"
        credentials_path.write_text("{}")
        monkeypatch.setenv("CLAUDE_CODE_CREDENTIALS_PATH", str(credentials_path))
        monkeypatch.setenv("HOME", str(tmp_path))
        for name in ("ANTHROPIC_API_KEY", "CLAUDE_CODE_OAUTH_TOKEN", "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR"):
            monkeypatch.delenv(name, raising=False)

        results = doctor.check_llm_auth(cfg)

        assert any(result.status == "fail" and "Claude auth available" in result.label for result in results)

    def test_claude_expired_credentials_file_fails(self, tmp_path, monkeypatch):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nmodels:\n  - name: claude\n    use: deerflow.models.claude_provider:ClaudeChatModel\n    model: claude-sonnet-4-6\n")
        credentials_path = tmp_path / "credentials.json"
        credentials_path.write_text('{"claudeAiOauth": {"accessToken": "expired-token", "expiresAt": 1}}')
        monkeypatch.setenv("CLAUDE_CODE_CREDENTIALS_PATH", str(credentials_path))
        monkeypatch.setenv("HOME", str(tmp_path))
        for name in ("ANTHROPIC_API_KEY", "CLAUDE_CODE_OAUTH_TOKEN", "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR"):
            monkeypatch.delenv(name, raising=False)

        results = doctor.check_llm_auth(cfg)

        assert any(result.status == "fail" and "Claude auth available" in result.label for result in results)

    def test_claude_credentials_file_with_token_passes(self, tmp_path, monkeypatch):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nmodels:\n  - name: claude\n    use: deerflow.models.claude_provider:ClaudeChatModel\n    model: claude-sonnet-4-6\n")
        credentials_path = tmp_path / "credentials.json"
        credentials_path.write_text('{"claudeAiOauth": {"accessToken": "claude-token"}}')
        monkeypatch.setenv("CLAUDE_CODE_CREDENTIALS_PATH", str(credentials_path))
        monkeypatch.setenv("HOME", str(tmp_path))
        for name in ("ANTHROPIC_API_KEY", "CLAUDE_CODE_OAUTH_TOKEN", "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR"):
            monkeypatch.delenv(name, raising=False)

        results = doctor.check_llm_auth(cfg)

        assert any(result.status == "ok" and "Claude auth available" in result.label for result in results)

    def test_codex_auth_file_with_malformed_json_fails(self, tmp_path, monkeypatch):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nmodels:\n  - name: codex\n    use: deerflow.models.openai_codex_provider:CodexChatModel\n    model: gpt-5.4\n")
        auth_path = tmp_path / "auth.json"
        auth_path.write_text("not json")
        monkeypatch.setenv("CODEX_AUTH_PATH", str(auth_path))

        results = doctor.check_llm_auth(cfg)

        assert any(result.status == "fail" and "Codex CLI auth available" in result.label for result in results)

    def test_codex_auth_file_with_non_object_json_fails(self, tmp_path, monkeypatch):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nmodels:\n  - name: codex\n    use: deerflow.models.openai_codex_provider:CodexChatModel\n    model: gpt-5.4\n")
        auth_path = tmp_path / "auth.json"
        auth_path.write_text('["access_token"]')
        monkeypatch.setenv("CODEX_AUTH_PATH", str(auth_path))

        results = doctor.check_llm_auth(cfg)

        assert any(result.status == "fail" and "Codex CLI auth available" in result.label for result in results)

    def test_codex_auth_path_pointing_at_directory_fails(self, tmp_path, monkeypatch):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nmodels:\n  - name: codex\n    use: deerflow.models.openai_codex_provider:CodexChatModel\n    model: gpt-5.4\n")
        auth_path = tmp_path / "auth.json"
        auth_path.mkdir()
        monkeypatch.setenv("CODEX_AUTH_PATH", str(auth_path))

        results = doctor.check_llm_auth(cfg)

        assert any(result.status == "fail" and "Codex CLI auth available" in result.label for result in results)

    def test_codex_auth_file_with_blank_token_fails(self, tmp_path, monkeypatch):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nmodels:\n  - name: codex\n    use: deerflow.models.openai_codex_provider:CodexChatModel\n    model: gpt-5.4\n")
        auth_path = tmp_path / "auth.json"
        auth_path.write_text('{"access_token": "   "}')
        monkeypatch.setenv("CODEX_AUTH_PATH", str(auth_path))

        results = doctor.check_llm_auth(cfg)

        assert any(result.status == "fail" and "Codex CLI auth available" in result.label for result in results)

    def test_claude_credentials_file_with_invalid_expires_at_fails(self, tmp_path, monkeypatch):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nmodels:\n  - name: claude\n    use: deerflow.models.claude_provider:ClaudeChatModel\n    model: claude-sonnet-4-6\n")
        credentials_path = tmp_path / "credentials.json"
        monkeypatch.setenv("CLAUDE_CODE_CREDENTIALS_PATH", str(credentials_path))
        monkeypatch.setenv("HOME", str(tmp_path))
        for name in ("ANTHROPIC_API_KEY", "CLAUDE_CODE_OAUTH_TOKEN", "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR"):
            monkeypatch.delenv(name, raising=False)

        for expires_at in ("soon", True, [1]):
            credentials_path.write_text(json.dumps({"claudeAiOauth": {"accessToken": "claude-token", "expiresAt": expires_at}}))
            results = doctor.check_llm_auth(cfg)

            assert any(result.status == "fail" and "Claude auth available" in result.label for result in results), expires_at

    def test_undecodable_auth_file_keeps_other_model_results(self, tmp_path, monkeypatch):
        cfg = tmp_path / "config.yaml"
        cfg.write_text(
            "config_version: 5\nmodels:\n"
            "  - name: codex\n    use: deerflow.models.openai_codex_provider:CodexChatModel\n    model: gpt-5.4\n"
            "  - name: claude\n    use: deerflow.models.claude_provider:ClaudeChatModel\n    model: claude-sonnet-4-6\n"
        )
        auth_path = tmp_path / "auth.json"
        auth_path.write_bytes(b'{"access_token": "\xff\xfe"}')
        monkeypatch.setenv("CODEX_AUTH_PATH", str(auth_path))
        monkeypatch.setenv("CLAUDE_CODE_OAUTH_TOKEN", "claude-token")

        results = doctor.check_llm_auth(cfg)

        assert any(result.status == "fail" and "Codex CLI auth available" in result.label for result in results)
        assert any(result.status == "ok" and "Claude auth available" in result.label for result in results)

    def test_commented_out_models_block_returns_empty(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nmodels:\n  # - name: default\n")
        assert doctor.check_llm_auth(cfg) == []
        assert doctor.check_llm_package(cfg) == []


# ---------------------------------------------------------------------------
# check_web_search
# ---------------------------------------------------------------------------


class TestCheckWebSearch:
    def test_ddg_always_ok(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text(
            "config_version: 5\nmodels:\n  - name: default\n    use: langchain_openai:ChatOpenAI\n    model: gpt-4o\n    api_key: $OPENAI_API_KEY\ntools:\n  - name: web_search\n    use: deerflow.community.ddg_search.tools:web_search_tool\n"
        )
        result = doctor.check_web_search(cfg)
        assert result.status == "ok"
        assert "DuckDuckGo" in result.detail

    def test_searxng_ok(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text(
            "config_version: 5\nmodels:\n  - name: default\n    use: langchain_openai:ChatOpenAI\n    model: gpt-4o\n    api_key: $OPENAI_API_KEY\n"
            "tools:\n  - name: web_search\n    use: deerflow.community.searxng.tools:web_search_tool\n    base_url: http://localhost:8088\n"
        )
        result = doctor.check_web_search(cfg)
        assert result.status == "ok"
        assert "SearXNG" in result.detail

    def test_web_search_dispatcher_is_recognized_as_keyless(self, tmp_path):
        """The dispatcher names no provider module, so it needs its own entry.

        doctor matches a provider by substring of `use`, and
        `deerflow.community.web_search.tools` contains neither "searxng" nor
        "tavily". Without an entry the check still returned ok but with an EMPTY
        description — a diagnostic that says nothing about what is configured.
        """
        cfg = tmp_path / "config.yaml"
        cfg.write_text(
            "config_version: 55\nmodels:\n  - name: default\n    use: langchain_openai:ChatOpenAI\n    model: gpt-4o\n    api_key: $OPENAI_API_KEY\n"
            "tools:\n  - name: web_search\n    use: deerflow.community.web_search.tools:web_search_tool\n"
            "    backend: searxng\n    fallback: tavily\n    base_url: http://localhost:8088\n"
        )
        result = doctor.check_web_search(cfg)
        assert result.status == "ok"
        assert result.detail, "the dispatcher must report what it is, not an empty detail"
        assert "SearXNG" in result.detail

    def test_a_tavily_fallback_does_not_demand_an_api_key(self, tmp_path, monkeypatch):
        """`fallback: tavily` with no key is a configured stack, not a broken one.

        The fallback is inert without TAVILY_API_KEY and SearXNG still answers,
        so doctor must not warn the user into setting a key they did not ask for.
        """
        monkeypatch.delenv("TAVILY_API_KEY", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text(
            "config_version: 55\nmodels:\n  - name: default\n    use: langchain_openai:ChatOpenAI\n    model: gpt-4o\n    api_key: $OPENAI_API_KEY\n"
            "tools:\n  - name: web_search\n    use: deerflow.community.web_search.tools:web_search_tool\n"
            "    backend: searxng\n    fallback: tavily\n"
        )
        result = doctor.check_web_search(cfg)
        assert result.status == "ok"

    def test_commented_out_tools_block_warns_without_traceback(self, tmp_path):
        # config.example.yaml ships a `tools:` key whose entries can all be
        # commented out, so it parses as None rather than an empty list.
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  # - name: web_search\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "warn"
        assert result.detail == "no web_search tool in config"

    def test_scalar_tools_entry_warns_without_traceback(self, tmp_path):
        # A bare string entry is not a mapping; `t.get("name")` used to raise
        # AttributeError, which the broad handler rendered as the check result.
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - web_search\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "warn"
        assert result.detail == "no web_search tool in config"

    def test_tavily_with_key_ok(self, tmp_path, monkeypatch):
        monkeypatch.setenv("TAVILY_API_KEY", "tvly-test")
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.tavily.tools:web_search_tool\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "ok"

    def test_tavily_without_key_warns(self, tmp_path, monkeypatch):
        monkeypatch.delenv("TAVILY_API_KEY", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.tavily.tools:web_search_tool\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "warn"
        assert result.fix is not None
        assert "make setup" in result.fix

    def test_infoquest_ignores_a_configured_api_key_like_its_client(self, tmp_path, monkeypatch):
        """InfoQuest reads only INFOQUEST_API_KEY, so an api_key field must not make doctor report it configured."""
        from deerflow.community.infoquest.infoquest_client import InfoQuestClient

        monkeypatch.setenv("MY_INFOQUEST_KEY", "iq-real-key")
        monkeypatch.setenv("INFOQUEST_API_KEY", "your-infoquest-api-key")
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.infoquest.tools:web_search_tool\n    api_key: $MY_INFOQUEST_KEY\n")

        result = doctor.check_web_search(cfg)

        assert result.status == "warn"
        assert result.detail == "infoquest configured but INFOQUEST_API_KEY still holds the .env.example placeholder"
        assert InfoQuestClient().api_key_set is False

    @pytest.mark.parametrize("tool_name", ["web_search", "web_fetch"])
    def test_groundroute_key_is_checked(self, tmp_path, monkeypatch, tool_name):
        """Every GroundRoute call needs a key; doctor used to report ok without one."""
        monkeypatch.delenv("GROUNDROUTE_API_KEY", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text(f"config_version: 5\ntools:\n  - name: {tool_name}\n    use: deerflow.community.groundroute.tools:{tool_name}_tool\n")
        check = doctor.check_web_search if tool_name == "web_search" else doctor.check_web_fetch

        result = check(cfg)
        assert result.status == "warn"
        assert result.detail == "groundroute configured but GROUNDROUTE_API_KEY not set"

        monkeypatch.setenv("GROUNDROUTE_API_KEY", "gr-real-key")
        assert check(cfg).status == "ok"

    def test_youcom_names_an_ignored_placeholder_in_config(self, tmp_path, monkeypatch):
        """You.com drops it and uses the keyless endpoint, so the status stays ok but the field is named."""
        from types import SimpleNamespace

        from deerflow.community.youcom import tools as youcom

        monkeypatch.delenv("YDC_API_KEY", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.youcom.tools:web_search_tool\n    api_key: your-tavily-api-key\n")

        result = doctor.check_web_search(cfg)

        assert result.status == "ok"
        assert result.detail.endswith("; api_key in config holds the .env.example placeholder and is ignored")
        monkeypatch.setattr(youcom, "get_app_config", lambda: SimpleNamespace(get_tool_config=lambda name: SimpleNamespace(model_extra={"api_key": "your-tavily-api-key"})))
        assert youcom._resolve_tool_settings("web_search")[0] is None

    def test_tavily_with_env_template_placeholder_warns(self, tmp_path, monkeypatch):
        """The runtime drops an ``.env.example`` value, so doctor must not call it configured."""
        monkeypatch.setenv("TAVILY_API_KEY", "your-tavily-api-key")
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.tavily.tools:web_search_tool\n    api_key: $TAVILY_API_KEY\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "warn"
        assert result.detail == "tavily configured but TAVILY_API_KEY still holds the .env.example placeholder"
        assert "TAVILY_API_KEY" in (result.fix or "")

    def test_literal_placeholder_in_config_falls_back_to_the_env_key(self, tmp_path, monkeypatch):
        """``resolve_api_key`` drops the literal placeholder and the provider reads the environment instead."""
        monkeypatch.setenv("SERPER_API_KEY", "real-serper-key")
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.serper.tools:web_search_tool\n    api_key: your-serper-api-key\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "ok"
        assert result.detail == "serper (SERPER_API_KEY set)"

    def test_literal_placeholder_in_config_is_named_when_no_env_key_backs_it(self, tmp_path, monkeypatch):
        monkeypatch.delenv("TAVILY_API_KEY", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.tavily.tools:web_search_tool\n    api_key: your-tavily-api-key\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "warn"
        assert result.detail == "tavily configured but api_key in config still holds the .env.example placeholder"

    def test_key_that_only_mentions_your_is_configured(self, tmp_path, monkeypatch):
        """Doctor and the runtime share one rule: ``sk-your-...`` is a key both of them use."""
        monkeypatch.setenv("TAVILY_API_KEY", "sk-your-tavily-api-key")
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.tavily.tools:web_search_tool\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "ok"

    def test_brave_with_key_ok(self, tmp_path, monkeypatch):
        monkeypatch.setenv("BRAVE_SEARCH_API_KEY", "bsa-test")
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.brave.tools:web_search_tool\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "ok"

    def test_brave_without_key_warns(self, tmp_path, monkeypatch):
        monkeypatch.delenv("BRAVE_SEARCH_API_KEY", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.brave.tools:web_search_tool\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "warn"
        assert result.fix is not None
        assert "BRAVE_SEARCH_API_KEY" in result.fix

    def test_brave_with_inline_api_key_warns(self, tmp_path, monkeypatch):
        monkeypatch.delenv("BRAVE_SEARCH_API_KEY", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text('config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.brave.tools:web_search_tool\n    api_key: "inline-key"\n')
        result = doctor.check_web_search(cfg)
        assert result.status == "warn"
        assert "literal api_key set in config" in result.detail
        assert "BRAVE_SEARCH_API_KEY" in (result.fix or "")

    def test_brave_with_api_key_env_ref_ok(self, tmp_path, monkeypatch):
        monkeypatch.setenv("BRAVE_SEARCH_API_KEY", "bsa-test")
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.brave.tools:web_search_tool\n    api_key: $BRAVE_SEARCH_API_KEY\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "ok"
        assert "BRAVE_SEARCH_API_KEY set from config" in result.detail

    def test_sofya_with_key_ok(self, tmp_path, monkeypatch):
        monkeypatch.setenv("SOFYA_API_KEY", "test-key")
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.sofya.tools:web_search_tool\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "ok"
        assert "sofya" in result.detail

    def test_sofya_without_key_warns(self, tmp_path, monkeypatch):
        monkeypatch.delenv("SOFYA_API_KEY", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.sofya.tools:web_search_tool\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "warn"
        assert "SOFYA_API_KEY" in (result.fix or "")

    def test_specstream_with_key_ok(self, tmp_path, monkeypatch):
        monkeypatch.setenv("SPECSTREAM_API_KEY", "test-key")
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.specstream.tools:web_search_tool\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "ok"
        assert "specstream" in result.detail

    def test_specstream_without_key_warns(self, tmp_path, monkeypatch):
        monkeypatch.delenv("SPECSTREAM_API_KEY", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.specstream.tools:web_search_tool\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "warn"
        assert "SPECSTREAM_API_KEY" in (result.fix or "")

    def test_serper_with_key_ok(self, tmp_path, monkeypatch):
        monkeypatch.setenv("SERPER_API_KEY", "test-key")
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.serper.tools:web_search_tool\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "ok"
        assert "serper" in result.detail

    def test_serper_without_key_warns(self, tmp_path, monkeypatch):
        monkeypatch.delenv("SERPER_API_KEY", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.serper.tools:web_search_tool\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "warn"
        assert "SERPER_API_KEY" in (result.fix or "")

    def test_serper_inline_api_key_warns(self, tmp_path, monkeypatch):
        monkeypatch.delenv("SERPER_API_KEY", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.serper.tools:web_search_tool\n    api_key: inline-key\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "warn"
        assert "literal api_key set in config" in result.detail
        assert "SERPER_API_KEY" in (result.fix or "")

    def test_serper_config_env_ref_ok(self, tmp_path, monkeypatch):
        monkeypatch.setenv("SERPER_API_KEY", "test-key")
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.serper.tools:web_search_tool\n    api_key: $SERPER_API_KEY\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "ok"
        assert "SERPER_API_KEY set from config" in result.detail

    def test_serper_unresolved_env_ref_falls_back_to_default_var(self, tmp_path, monkeypatch):
        # The referenced $VAR is unset, but the default SERPER_API_KEY is set,
        # which the tool uses as a runtime fallback; report ok rather than warn.
        monkeypatch.delenv("MY_CUSTOM_SERPER_KEY", raising=False)
        monkeypatch.setenv("SERPER_API_KEY", "test-key")
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.serper.tools:web_search_tool\n    api_key: $MY_CUSTOM_SERPER_KEY\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "ok"
        assert "SERPER_API_KEY set" in result.detail

    def test_serper_unresolved_env_ref_without_default_warns(self, tmp_path, monkeypatch):
        # Neither the referenced $VAR nor the default SERPER_API_KEY is set.
        monkeypatch.delenv("MY_CUSTOM_SERPER_KEY", raising=False)
        monkeypatch.delenv("SERPER_API_KEY", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.serper.tools:web_search_tool\n    api_key: $MY_CUSTOM_SERPER_KEY\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "warn"
        assert "SERPER_API_KEY" in (result.fix or "")

    def test_tencent_wsa_without_key_warns(self, tmp_path, monkeypatch):
        monkeypatch.delenv("TENCENTCLOUD_WSA_APIKEY", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.tencent_wsa.tools:web_search_tool\n")

        result = doctor.check_web_search(cfg)

        assert result.status == "warn"
        assert "tencent_wsa configured but TENCENTCLOUD_WSA_APIKEY not set" in result.detail
        assert "TENCENTCLOUD_WSA_APIKEY" in (result.fix or "")

    def test_serply_with_key_ok(self, tmp_path, monkeypatch):
        monkeypatch.setenv("SERPLY_API_KEY", "test-key")
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.serply.tools:web_search_tool\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "ok"
        assert "serply" in result.detail

    def test_serply_without_key_warns(self, tmp_path, monkeypatch):
        monkeypatch.delenv("SERPLY_API_KEY", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.serply.tools:web_search_tool\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "warn"
        assert "SERPLY_API_KEY" in (result.fix or "")

    def test_no_search_tool_warns(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools: []\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "warn"
        assert result.fix is not None
        assert "make setup" in result.fix

    def test_missing_config_skipped(self, tmp_path):
        result = doctor.check_web_search(tmp_path / "config.yaml")
        assert result.status == "skip"

    def test_invalid_provider_use_fails(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.not_real.tools:web_search_tool\n")
        result = doctor.check_web_search(cfg)
        assert result.status == "fail"


# ---------------------------------------------------------------------------
# check_web_fetch
# ---------------------------------------------------------------------------


class TestCheckWebFetch:
    def test_jina_always_ok(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_fetch\n    use: deerflow.community.jina_ai.tools:web_fetch_tool\n")
        result = doctor.check_web_fetch(cfg)
        assert result.status == "ok"
        assert "Jina AI" in result.detail

    @pytest.mark.usefixtures("delegated_backend_dns")
    def test_browserless_fetch_explicit_token_wins_over_the_environment(self, tmp_path, monkeypatch):
        """``web_fetch`` builds the same client as ``web_capture``, so the configured token is authoritative there too."""
        from deerflow.community.browserless.tools import _get_browserless_client

        monkeypatch.setenv("BROWSERLESS_TOKEN", "browserless-real-token")
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_fetch\n    use: deerflow.community.browserless.tools:web_fetch_tool\n    base_url: https://production-sfo.browserless.io\n    token: your-github-token\n")

        result = doctor.check_web_fetch(cfg)

        assert result.status == "warn"
        assert result.detail == "browserless configured but token in config still holds the .env.example placeholder"
        assert _get_browserless_client("web_fetch", cfg={"base_url": "https://production-sfo.browserless.io", "token": "your-github-token"}).token == ""

    def test_jina_names_the_ignored_template_placeholder(self, tmp_path, monkeypatch):
        """The runtime drops it and fetches anonymously; doctor says so instead of staying silent."""
        monkeypatch.setenv("JINA_API_KEY", "your-jina-api-key")
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_fetch\n    use: deerflow.community.jina_ai.tools:web_fetch_tool\n")
        result = doctor.check_web_fetch(cfg)
        assert result.status == "ok"
        assert result.detail == "Jina AI Reader (no key needed); JINA_API_KEY holds the .env.example placeholder and is ignored"

    def test_firecrawl_without_key_warns(self, tmp_path, monkeypatch):
        monkeypatch.delenv("FIRECRAWL_API_KEY", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_fetch\n    use: deerflow.community.firecrawl.tools:web_fetch_tool\n")
        result = doctor.check_web_fetch(cfg)
        assert result.status == "warn"
        assert "FIRECRAWL_API_KEY" in (result.fix or "")

    def test_sofya_without_key_warns(self, tmp_path, monkeypatch):
        monkeypatch.delenv("SOFYA_API_KEY", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_fetch\n    use: deerflow.community.sofya.tools:web_fetch_tool\n")
        result = doctor.check_web_fetch(cfg)
        assert result.status == "warn"
        assert "SOFYA_API_KEY" in (result.fix or "")

    def test_specstream_without_key_warns(self, tmp_path, monkeypatch):
        monkeypatch.delenv("SPECSTREAM_API_KEY", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_fetch\n    use: deerflow.community.specstream.tools:web_fetch_tool\n")
        result = doctor.check_web_fetch(cfg)
        assert result.status == "warn"
        assert "SPECSTREAM_API_KEY" in (result.fix or "")

    def test_unbrowse_with_key_ok(self, tmp_path, monkeypatch):
        monkeypatch.setenv("UNBROWSE_API_KEY", "test-key")
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_fetch\n    use: deerflow.community.unbrowse.tools:web_fetch_tool\n")
        result = doctor.check_web_fetch(cfg)
        assert result.status == "ok"
        assert "unbrowse" in result.detail

    def test_unbrowse_without_key_warns(self, tmp_path, monkeypatch):
        monkeypatch.delenv("UNBROWSE_API_KEY", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_fetch\n    use: deerflow.community.unbrowse.tools:web_fetch_tool\n")
        result = doctor.check_web_fetch(cfg)
        assert result.status == "warn"
        assert "UNBROWSE_API_KEY" in (result.fix or "")

    def test_no_fetch_tool_warns(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools: []\n")
        result = doctor.check_web_fetch(cfg)
        assert result.status == "warn"
        assert result.fix is not None

    def test_invalid_provider_use_fails(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_fetch\n    use: deerflow.community.not_real.tools:web_fetch_tool\n")
        result = doctor.check_web_fetch(cfg)
        assert result.status == "fail"


# ---------------------------------------------------------------------------
# check_web_capture
# ---------------------------------------------------------------------------


@pytest.fixture
def delegated_backend_dns(monkeypatch):
    """Keep backend screening real while replacing external DNS."""
    from deerflow.community import url_safety

    def resolve(host):
        if host == "missing.invalid":
            return []
        if host == "mixed.invalid":
            return [ipaddress.ip_address("93.184.216.34"), ipaddress.ip_address("10.0.0.5")]
        return [ipaddress.ip_address("93.184.216.34")]

    monkeypatch.setattr(url_safety, "resolve_host_addresses", resolve)


@pytest.mark.usefixtures("delegated_backend_dns")
class TestCheckDelegatedBackends:
    @pytest.fixture(autouse=True)
    def provider_keys(self, monkeypatch):
        monkeypatch.setenv("FIRECRAWL_API_KEY", "test-key")
        monkeypatch.setenv("CRW_API_KEY", "test-key")
        monkeypatch.delenv("CRW_API_URL", raising=False)

    def _config(self, tmp_path, provider, *, tool_name="web_fetch", **extra):
        cfg = tmp_path / "config.yaml"
        tool = {"name": tool_name, "use": f"deerflow.community.{provider}.tools:{tool_name}_tool", **extra}
        cfg.write_text(json.dumps({"config_version": 5, "tools": [tool]}), encoding="utf-8")
        return cfg

    @pytest.mark.parametrize("provider", ["browserless", "crawl4ai", "firecrawl", "fastcrw"])
    @pytest.mark.parametrize("base_url", ["http://10.0.0.5:3000", "http://missing.invalid:3000", "http://mixed.invalid:3000"])
    def test_private_or_unverifiable_backend_warns(self, tmp_path, provider, base_url):
        result = doctor.check_web_fetch(self._config(tmp_path, provider, base_url=base_url))

        assert result.status == "warn"
        assert "backend" in result.detail
        assert "network_isolation_confirmed" in result.detail
        assert "CONFIGURATION.md#delegated-fetch-backend-isolation" in result.fix

    @pytest.mark.parametrize("provider", ["browserless", "crawl4ai"])
    def test_localhost_default_warns(self, tmp_path, provider):
        result = doctor.check_web_fetch(self._config(tmp_path, provider))

        assert result.status == "warn"
        assert "network_isolation_confirmed" in result.detail

    @pytest.mark.parametrize("provider", ["browserless", "crawl4ai", "firecrawl", "fastcrw"])
    def test_isolated_private_backend_ok(self, tmp_path, provider):
        result = doctor.check_web_fetch(self._config(tmp_path, provider, base_url="http://10.0.0.5:3000", network_isolation_confirmed=True))

        assert result.status == "ok"

    @pytest.mark.parametrize("provider", ["browserless", "crawl4ai", "firecrawl", "fastcrw"])
    def test_public_backend_needs_no_acknowledgement(self, tmp_path, provider):
        result = doctor.check_web_fetch(self._config(tmp_path, provider, base_url="https://public.invalid"))

        assert result.status == "ok"

    @pytest.mark.parametrize("provider", ["browserless", "crawl4ai", "firecrawl", "fastcrw"])
    def test_private_target_opt_in_does_not_authorize_backend(self, tmp_path, provider):
        result = doctor.check_web_fetch(self._config(tmp_path, provider, base_url="http://10.0.0.5:3000", allow_private_addresses=True))

        assert result.status == "warn"
        assert "network_isolation_confirmed" in result.detail

    @pytest.mark.parametrize("provider", ["browserless", "crawl4ai", "firecrawl", "fastcrw"])
    def test_invalid_scheme_warns_even_when_isolation_confirmed(self, tmp_path, provider):
        result = doctor.check_web_fetch(self._config(tmp_path, provider, base_url="ftp://public.invalid", network_isolation_confirmed=True))

        assert result.status == "warn"
        assert "Only http:// and https://" in result.detail

    def test_fastcrw_env_backend_is_screened(self, tmp_path, monkeypatch):
        monkeypatch.setenv("CRW_API_URL", "http://127.0.0.1:3000")

        result = doctor.check_web_fetch(self._config(tmp_path, "fastcrw"))

        assert result.status == "warn"
        assert "network_isolation_confirmed" in result.detail

    def test_fastcrw_config_endpoint_takes_precedence_over_env(self, tmp_path, monkeypatch):
        monkeypatch.setenv("CRW_API_URL", "http://127.0.0.1:3000")

        result = doctor.check_web_fetch(self._config(tmp_path, "fastcrw", base_url="https://public.invalid"))

        assert result.status == "ok"

    @pytest.mark.parametrize("provider", ["firecrawl", "fastcrw"])
    def test_cloud_defaults_need_no_acknowledgement(self, tmp_path, provider):
        result = doctor.check_web_fetch(self._config(tmp_path, provider))

        assert result.status == "ok"

    def test_env_endpoint_and_acknowledgement_are_resolved(self, tmp_path, monkeypatch):
        monkeypatch.setenv("FETCH_BACKEND", "http://10.0.0.5:3000")
        monkeypatch.setenv("FETCH_ISOLATED", "false")
        cfg = self._config(tmp_path, "crawl4ai", base_url="$FETCH_BACKEND", network_isolation_confirmed="$FETCH_ISOLATED")

        assert doctor.check_web_fetch(cfg).status == "warn"
        monkeypatch.setenv("FETCH_ISOLATED", "true")
        assert doctor.check_web_fetch(cfg).status == "ok"

    def test_dotenv_backend_is_screened(self, tmp_path, monkeypatch):
        monkeypatch.setenv("FETCH_BACKEND", "")  # Restore the environment after load_dotenv.
        monkeypatch.delenv("FETCH_BACKEND")
        (tmp_path / ".env").write_text("FETCH_BACKEND=http://10.0.0.5:3000\n", encoding="utf-8")

        result = doctor.check_web_fetch(self._config(tmp_path, "crawl4ai", base_url="$FETCH_BACKEND"))

        assert result.status == "warn"
        assert "network_isolation_confirmed" in result.detail

    def test_other_provider_does_not_mask_unsafe_backend(self, tmp_path):
        cfg = self._config(tmp_path, "crawl4ai")
        data = json.loads(cfg.read_text(encoding="utf-8"))
        data["tools"].insert(0, {"name": "web_fetch", "use": "deerflow.community.jina_ai.tools:web_fetch_tool"})
        cfg.write_text(json.dumps(data), encoding="utf-8")

        result = doctor.check_web_fetch(cfg)

        assert result.status == "warn"
        assert "network_isolation_confirmed" in result.detail

    def test_search_policy_is_unchanged(self, tmp_path):
        result = doctor.check_web_search(self._config(tmp_path, "fastcrw", tool_name="web_search", base_url="http://10.0.0.5:3000"))

        assert result.status == "ok"


@pytest.mark.usefixtures("delegated_backend_dns")
class TestCheckWebCapture:
    def test_browserless_self_host_without_confirmation_warns(self, tmp_path, monkeypatch):
        monkeypatch.delenv("BROWSERLESS_TOKEN", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_capture\n    use: deerflow.community.browserless.tools:web_capture_tool\n    base_url: http://localhost:3032\n")

        result = doctor.check_web_capture(cfg)

        assert result.status == "warn"
        assert "network_isolation_confirmed" in result.detail
        assert "CONFIGURATION.md#delegated-fetch-backend-isolation" in result.fix

    def test_browserless_isolated_self_host_without_token_ok(self, tmp_path, monkeypatch):
        monkeypatch.delenv("BROWSERLESS_TOKEN", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text(
            "config_version: 5\ntools:\n  - name: web_capture\n    use: deerflow.community.browserless.tools:web_capture_tool\n    base_url: http://localhost:3032\n    network_isolation_confirmed: true\n",
            encoding="utf-8",
        )

        result = doctor.check_web_capture(cfg)

        assert result.status == "ok"
        assert "self-hosted" in result.detail

    def test_private_target_opt_in_does_not_authorize_capture_backend(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text(
            "config_version: 5\ntools:\n  - name: web_capture\n    use: deerflow.community.browserless.tools:web_capture_tool\n    allow_private_addresses: true\n",
            encoding="utf-8",
        )

        result = doctor.check_web_capture(cfg)

        assert result.status == "warn"
        assert "network_isolation_confirmed" in result.detail

    def test_browserless_token_env_ref_ok(self, tmp_path, monkeypatch):
        monkeypatch.setenv("BROWSERLESS_TOKEN", "browserless-test")
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_capture\n    use: deerflow.community.browserless.tools:web_capture_tool\n    base_url: https://production-sfo.browserless.io\n    token: $BROWSERLESS_TOKEN\n")

        result = doctor.check_web_capture(cfg)

        assert result.status == "ok"
        assert "BROWSERLESS_TOKEN set from config" in result.detail

    def test_browserless_cloud_without_token_warns(self, tmp_path, monkeypatch):
        monkeypatch.delenv("BROWSERLESS_TOKEN", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_capture\n    use: deerflow.community.browserless.tools:web_capture_tool\n    base_url: https://production-sfo.browserless.io\n")

        result = doctor.check_web_capture(cfg)

        assert result.status == "warn"
        assert "BROWSERLESS_TOKEN" in (result.fix or "")

    @pytest.mark.parametrize(
        ("token", "detail"),
        [
            ("your-github-token", "browserless configured but token in config still holds the .env.example placeholder"),
            ('""', "browserless configured but token in config is empty, and BROWSERLESS_TOKEN is read only when token is omitted"),
        ],
        ids=["placeholder", "blank"],
    )
    def test_browserless_explicit_token_wins_over_the_environment(self, tmp_path, monkeypatch, token, detail):
        """Browserless reads BROWSERLESS_TOKEN only when ``token`` is omitted, so a valid variable cannot rescue the field."""
        from deerflow.community.browserless.tools import _get_browserless_client

        monkeypatch.setenv("BROWSERLESS_TOKEN", "browserless-real-token")
        cfg = tmp_path / "config.yaml"
        cfg.write_text(f"config_version: 5\ntools:\n  - name: web_capture\n    use: deerflow.community.browserless.tools:web_capture_tool\n    base_url: https://production-sfo.browserless.io\n    token: {token}\n")

        result = doctor.check_web_capture(cfg)

        assert result.status == "warn"
        assert result.detail == detail
        assert "remove token to use BROWSERLESS_TOKEN" in (result.fix or "")
        runtime_token = _get_browserless_client("web_capture", cfg={"base_url": "https://production-sfo.browserless.io", "token": "" if token == '""' else token}).token
        assert runtime_token == "", "doctor must warn exactly when the client sends no token"

    def test_browserless_token_reference_to_an_unset_variable_names_it_once(self, tmp_path, monkeypatch):
        monkeypatch.delenv("BROWSERLESS_TOKEN", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_capture\n    use: deerflow.community.browserless.tools:web_capture_tool\n    base_url: https://production-sfo.browserless.io\n    token: $BROWSERLESS_TOKEN\n")

        result = doctor.check_web_capture(cfg)

        assert result.status == "warn"
        assert result.detail == "browserless configured but BROWSERLESS_TOKEN not set"

    def test_browserless_self_hosted_still_warns_about_a_placeholder_token(self, tmp_path, monkeypatch):
        """A self-hosted token is optional, but a placeholder shows the operator meant to set one."""
        monkeypatch.setenv("BROWSERLESS_TOKEN", "your-github-token")
        cfg = tmp_path / "config.yaml"
        cfg.write_text(
            "config_version: 5\ntools:\n  - name: web_capture\n    use: deerflow.community.browserless.tools:web_capture_tool\n    base_url: http://localhost:3032\n    network_isolation_confirmed: true\n    token: $BROWSERLESS_TOKEN\n"
        )

        result = doctor.check_web_capture(cfg)

        assert result.status == "warn"
        assert result.detail == "browserless configured but BROWSERLESS_TOKEN still holds the .env.example placeholder"

    def test_browserless_operator_chosen_token_is_a_token(self, tmp_path, monkeypatch):
        """Only shipped template values are placeholders; ``your-review-team-token`` is a token someone chose."""
        monkeypatch.setenv("BROWSERLESS_TOKEN", "your-review-team-token")
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_capture\n    use: deerflow.community.browserless.tools:web_capture_tool\n    base_url: https://production-sfo.browserless.io\n    token: $BROWSERLESS_TOKEN\n")

        result = doctor.check_web_capture(cfg)

        assert result.status == "ok"
        assert "BROWSERLESS_TOKEN set from config" in result.detail


# ---------------------------------------------------------------------------
# check_image_search
# ---------------------------------------------------------------------------


class TestCheckImageSearch:
    def test_ddg_always_ok(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: image_search\n    use: deerflow.community.image_search.tools:image_search_tool\n")
        result = doctor.check_image_search(cfg)
        assert result.status == "ok"
        assert "DuckDuckGo" in result.detail

    def test_serper_with_key_ok(self, tmp_path, monkeypatch):
        monkeypatch.setenv("SERPER_API_KEY", "test-key")
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: image_search\n    use: deerflow.community.serper.tools:image_search_tool\n")
        result = doctor.check_image_search(cfg)
        assert result.status == "ok"
        assert "serper" in result.detail

    def test_serper_without_key_warns(self, tmp_path, monkeypatch):
        monkeypatch.delenv("SERPER_API_KEY", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: image_search\n    use: deerflow.community.serper.tools:image_search_tool\n")
        result = doctor.check_image_search(cfg)
        assert result.status == "warn"
        assert "SERPER_API_KEY" in (result.fix or "")

    def test_serper_inline_api_key_warns(self, tmp_path, monkeypatch):
        monkeypatch.delenv("SERPER_API_KEY", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: image_search\n    use: deerflow.community.serper.tools:image_search_tool\n    api_key: inline-key\n")
        result = doctor.check_image_search(cfg)
        assert result.status == "warn"
        assert "literal api_key set in config" in result.detail
        assert "SERPER_API_KEY" in (result.fix or "")

    def test_serper_config_env_ref_without_env_warns(self, tmp_path, monkeypatch):
        monkeypatch.delenv("SERPER_API_KEY", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: image_search\n    use: deerflow.community.serper.tools:image_search_tool\n    api_key: $SERPER_API_KEY\n")
        result = doctor.check_image_search(cfg)
        assert result.status == "warn"
        assert "SERPER_API_KEY" in (result.fix or "")

    def test_brave_image_search_with_key_ok(self, tmp_path, monkeypatch):
        monkeypatch.setenv("BRAVE_SEARCH_API_KEY", "bsa-test")
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: image_search\n    use: deerflow.community.brave.tools:image_search_tool\n")
        result = doctor.check_image_search(cfg)
        assert result.status == "ok"
        assert "brave" in result.detail

    def test_brave_image_search_without_key_warns(self, tmp_path, monkeypatch):
        monkeypatch.delenv("BRAVE_SEARCH_API_KEY", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: image_search\n    use: deerflow.community.brave.tools:image_search_tool\n")
        result = doctor.check_image_search(cfg)
        assert result.status == "warn"
        assert "BRAVE_SEARCH_API_KEY" in (result.fix or "")

    def test_brave_image_search_inline_api_key_warns(self, tmp_path, monkeypatch):
        monkeypatch.delenv("BRAVE_SEARCH_API_KEY", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: image_search\n    use: deerflow.community.brave.tools:image_search_tool\n    api_key: inline-key\n")
        result = doctor.check_image_search(cfg)
        assert result.status == "warn"
        assert "literal api_key set in config" in result.detail
        assert "BRAVE_SEARCH_API_KEY" in (result.fix or "")

    def test_infoquest_with_key_ok(self, tmp_path, monkeypatch):
        monkeypatch.setenv("INFOQUEST_API_KEY", "test-key")
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: image_search\n    use: deerflow.community.infoquest.tools:image_search_tool\n")
        result = doctor.check_image_search(cfg)
        assert result.status == "ok"
        assert "infoquest" in result.detail

    def test_no_image_search_tool_warns(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools: []\n")
        result = doctor.check_image_search(cfg)
        assert result.status == "warn"
        assert result.fix is not None

    def test_invalid_provider_use_fails(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: image_search\n    use: deerflow.community.not_real.tools:image_search_tool\n")
        result = doctor.check_image_search(cfg)
        assert result.status == "fail"


# ---------------------------------------------------------------------------
# check_env_file
# ---------------------------------------------------------------------------


class TestCheckEnvFile:
    def test_missing(self, tmp_path):
        result = doctor.check_env_file(tmp_path)
        assert result.status == "warn"

    def test_present(self, tmp_path):
        (tmp_path / ".env").write_text("KEY=val\n")
        result = doctor.check_env_file(tmp_path)
        assert result.status == "ok"


# ---------------------------------------------------------------------------
# check_frontend_env
# ---------------------------------------------------------------------------


class TestCheckFrontendEnv:
    def test_missing(self, tmp_path):
        result = doctor.check_frontend_env(tmp_path)
        assert result.status == "warn"

    def test_present(self, tmp_path):
        frontend_dir = tmp_path / "frontend"
        frontend_dir.mkdir()
        (frontend_dir / ".env").write_text("KEY=val\n")
        result = doctor.check_frontend_env(tmp_path)
        assert result.status == "ok"


# ---------------------------------------------------------------------------
# check_sandbox
# ---------------------------------------------------------------------------


class TestCheckSandbox:
    def test_missing_sandbox_fails(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\n")
        results = doctor.check_sandbox(cfg)
        assert results[0].status == "fail"

    def test_commented_out_tools_block_reports_no_traceback(self, tmp_path):
        # Regression: iterating a null `tools:` raised TypeError, which the
        # broad handler rendered as "('NoneType' object is not iterable)".
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nsandbox:\n  use: deerflow.sandbox.local:LocalSandboxProvider\ntools:\n  # - name: bash\n")
        results = doctor.check_sandbox(cfg)
        # Empty `tools:` means no bash tool, so the path is deterministic.
        assert len(results) == 1
        assert results[0].status == "ok"
        assert results[0].detail == "Local sandbox"

    @pytest.mark.parametrize("legacy_setting", ["false", "true"])
    def test_local_sandbox_with_bash_tool_points_to_isolated_provider(self, tmp_path, legacy_setting):
        cfg = tmp_path / "config.yaml"
        cfg.write_text(f"config_version: 5\nsandbox:\n  use: deerflow.sandbox.local:LocalSandboxProvider\n  allow_host_bash: {legacy_setting}\ntools:\n  - name: bash\n    use: deerflow.sandbox.tools:bash_tool\n", encoding="utf-8")
        results = doctor.check_sandbox(cfg)
        [warning] = [result for result in results if result.label == "bash compatibility"]
        assert warning.status == "warn"
        assert "isolated sandbox provider" in warning.fix

    def test_allow_host_bash_is_reported_as_ignored_and_not_as_a_bash_tool(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nsandbox:\n  use: deerflow.sandbox.local:LocalSandboxProvider\n  allow_host_bash: true\ntools:\n  - name: read_file\n    use: deerflow.sandbox.tools:read_file_tool\n", encoding="utf-8")
        [warning] = [result for result in doctor.check_sandbox(cfg) if result.status == "warn"]
        assert warning.label == "sandbox.allow_host_bash"
        assert "ignored" in warning.detail

    def test_container_sandbox_without_runtime_warns(self, tmp_path, monkeypatch):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nsandbox:\n  use: deerflow.community.aio_sandbox:AioSandboxProvider\ntools: []\n")
        monkeypatch.setattr(doctor.shutil, "which", lambda _name: None)
        results = doctor.check_sandbox(cfg)
        assert any(result.label == "container runtime available" and result.status == "warn" for result in results)

    def test_container_sandbox_without_bash_tool_warns(self, tmp_path):
        """A container sandbox with no bash tool means the agent cannot run commands at all."""
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nsandbox:\n  use: deerflow.community.aio_sandbox:AioSandboxProvider\ntools:\n  - name: web_search\n    use: deerflow.community.searxng.tools:web_search_tool\n")
        results = doctor.check_sandbox(cfg)
        bash_result = next(result for result in results if result.label == "bash tool present")
        assert bash_result.status == "warn"
        assert "config-upgrade" in bash_result.fix

    def test_container_sandbox_with_bash_tool_does_not_warn_about_bash(self, tmp_path, monkeypatch):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nsandbox:\n  use: deerflow.community.aio_sandbox:AioSandboxProvider\ntools:\n  - name: bash\n    use: deerflow.sandbox.tools:bash_tool\n")
        monkeypatch.setattr(doctor.shutil, "which", lambda _name: "/usr/bin/docker")
        results = doctor.check_sandbox(cfg)
        assert all(result.label != "bash tool present" for result in results)

    @pytest.mark.parametrize(
        ("section", "loses_files"),
        [
            pytest.param({"base_url": "http://localhost:8091"}, True, id="external"),
            pytest.param({"base_url": "http://localhost:8091", "thread_data_mounts": False}, True, id="external-not-shared"),
            pytest.param({"base_url": "http://localhost:8091", "use": "deerflow.community.aio_sandbox.aio_sandbox_provider:AioSandboxProvider"}, True, id="external-long-path"),
            pytest.param({"base_url": "http://localhost:8091", "use": "aio"}, True, id="external-short-id"),
            pytest.param({}, False, id="container"),
            pytest.param({"base_url": ""}, False, id="empty-base-url"),
            pytest.param({"base_url": "http://localhost:8091", "provisioner_url": "http://provisioner:8002"}, False, id="provisioner"),
            pytest.param({"base_url": "http://localhost:8091", "thread_data_mounts": True}, False, id="shared-storage"),
            pytest.param({"base_url": "http://localhost:8091", "use": "deerflow.sandbox.local:LocalSandboxProvider"}, False, id="local"),
        ],
    )
    def test_external_mode_warns_that_files_stay_in_the_container(self, tmp_path, monkeypatch, section, loses_files):
        """Doctor reads the raw YAML, so it repeats the rule the Gateway warns by; both answer this table."""
        from deerflow.config.sandbox_config import SandboxConfig, external_mode_loses_files

        section = {"use": "deerflow.community.aio_sandbox:AioSandboxProvider", **section}
        assert external_mode_loses_files(SandboxConfig.model_validate(section)) is loses_files

        cfg = tmp_path / "config.yaml"
        cfg.write_text(yaml.safe_dump({"config_version": 5, "sandbox": section, "tools": [{"name": "bash", "use": "deerflow.sandbox.tools:bash_tool"}]}), encoding="utf-8")
        monkeypatch.setattr(doctor.shutil, "which", lambda _name: "/usr/bin/docker")
        warnings = [result for result in doctor.check_sandbox(cfg) if result.label == "files reach the artifact panel"]
        assert [warning.status for warning in warnings] == (["warn"] if loses_files else [])
        if loses_files:
            assert "make sandbox-enable" in warnings[0].fix


# ---------------------------------------------------------------------------
# check_core_tools
# ---------------------------------------------------------------------------


_ALL_CORE_TOOLS_YAML = "tools:\n" + "".join(f"  - name: {name}\n    use: example.module:{name}_tool\n" for name in doctor.CORE_TOOL_NAMES)


class TestCheckCoreTools:
    def test_missing_config_skipped(self, tmp_path):
        result = doctor.check_core_tools(tmp_path / "config.yaml")
        assert result.status == "skip"

    def test_full_default_toolset_ok(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text(f"config_version: 5\n{_ALL_CORE_TOOLS_YAML}")
        result = doctor.check_core_tools(cfg)
        assert result.status == "ok"

    def test_missing_tools_are_named_in_warning(self, tmp_path):
        """The wizard-declined-bash case: bash and web_fetch absent from the list."""
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\ntools:\n  - name: web_search\n    use: deerflow.community.searxng.tools:web_search_tool\n  - name: ls\n    use: deerflow.sandbox.tools:ls_tool\n")
        result = doctor.check_core_tools(cfg)
        assert result.status == "warn"
        assert "bash" in result.detail
        assert "web_fetch" in result.detail
        assert "config-upgrade" in result.fix

    def test_no_tools_section_fails(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nmodels: []\n")
        result = doctor.check_core_tools(cfg)
        assert result.status == "fail"
        assert "config-upgrade" in result.fix


# ---------------------------------------------------------------------------
# main() exit code
# ---------------------------------------------------------------------------


def _fake_checkout(tmp_path: Path, monkeypatch) -> Path:
    """Point doctor at an empty checkout under ``tmp_path``.

    The harness's legacy config fallback is pinned to the same checkout, so
    whether the real repository has a ``config.yaml`` cannot leak in.
    """
    from deerflow.config import app_config

    repo_root = tmp_path / "repo"
    scripts_dir = repo_root / "scripts"
    scripts_dir.mkdir(parents=True)
    fake_doctor = scripts_dir / "doctor.py"
    fake_doctor.write_text("# test-only shim for __file__ resolution\n")

    monkeypatch.chdir(repo_root)
    monkeypatch.setattr(doctor, "__file__", str(fake_doctor))
    monkeypatch.setattr(
        app_config,
        "_legacy_config_candidates",
        lambda: (repo_root / "backend" / "config.yaml", repo_root / "config.yaml"),
    )
    return repo_root


class TestMainExitCode:
    def test_returns_int(self, tmp_path, runtime_path_env, capsys):
        """main() should return 0 or 1 without raising."""
        monkeypatch = runtime_path_env
        _fake_checkout(tmp_path, monkeypatch)
        monkeypatch.delenv("OPENAI_API_KEY", raising=False)
        monkeypatch.delenv("TAVILY_API_KEY", raising=False)

        exit_code = doctor.main()

        captured = capsys.readouterr()
        output = captured.out + captured.err

        assert exit_code in (0, 1)
        assert output
        assert "config.yaml" in output
        assert ".env" in output


# ---------------------------------------------------------------------------
# check_env_placeholders
# ---------------------------------------------------------------------------


class TestCheckEnvPlaceholders:
    def test_missing_var_in_active_section_fails(self, tmp_path, monkeypatch):
        monkeypatch.delenv("TELEGRAM_BOT_TOKEN", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nchannels:\n  telegram:\n    enabled: true\n    bot_token: $TELEGRAM_BOT_TOKEN\n")
        results = doctor.check_env_placeholders(cfg)
        present = next(r for r in results if r.label == "referenced env vars present")
        assert present.status == "fail"
        assert "TELEGRAM_BOT_TOKEN" in present.detail
        assert "502" in present.fix

    def test_missing_var_in_disabled_section_is_tolerated(self, tmp_path, monkeypatch):
        monkeypatch.delenv("SLACK_BOT_TOKEN", raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nchannels:\n  slack:\n    enabled: false\n    bot_token: $SLACK_BOT_TOKEN\n")
        results = doctor.check_env_placeholders(cfg)
        present = next(r for r in results if r.label == "referenced env vars present")
        assert present.status == "ok"
        note = next(r for r in results if r.label == "disabled-section placeholders")
        assert note.status == "ok"
        assert "SLACK_BOT_TOKEN" in note.detail

    def test_present_var_passes(self, tmp_path, monkeypatch):
        monkeypatch.setenv("TELEGRAM_BOT_TOKEN", "123:abc")
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nchannels:\n  telegram:\n    enabled: true\n    bot_token: $TELEGRAM_BOT_TOKEN\n")
        results = doctor.check_env_placeholders(cfg)
        present = next(r for r in results if r.label == "referenced env vars present")
        assert present.status == "ok"

    def test_no_config_returns_empty(self, tmp_path):
        assert doctor.check_env_placeholders(tmp_path / "missing.yaml") == []

    _SANDBOX_TOKEN = "config_version: 5\nsandbox:\n  use: deerflow.community.aio_sandbox:AioSandboxProvider\n  environment:\n    GITHUB_TOKEN: $GITHUB_TOKEN\n"

    def test_an_unset_github_token_is_optional_not_a_load_failure(self, tmp_path, monkeypatch):
        for name in doctor.GITHUB_TOKEN_NAMES:
            monkeypatch.delenv(name, raising=False)
        cfg = tmp_path / "config.yaml"
        cfg.write_text(self._SANDBOX_TOKEN)
        results = doctor.check_env_placeholders(cfg)
        assert next(r for r in results if r.label == "referenced env vars present").status == "ok"
        note = next(r for r in results if r.label == "optional GitHub token")
        assert note.status == "ok"
        assert "GITHUB_TOKEN" in note.detail

    def test_the_github_token_counts_as_present_under_either_name(self, tmp_path, monkeypatch):
        monkeypatch.delenv("GITHUB_TOKEN", raising=False)
        monkeypatch.setenv("GITHUB_PERSONAL_ACCESS_TOKEN", "github_pat_example")
        cfg = tmp_path / "config.yaml"
        cfg.write_text(self._SANDBOX_TOKEN)
        results = doctor.check_env_placeholders(cfg)
        assert next(r for r in results if r.label == "referenced env vars present").status == "ok"
        assert not any(r.label == "optional GitHub token" for r in results)

    def test_the_alias_names_mirror_the_harness(self):
        from deerflow.env import GITHUB_TOKEN_NAMES

        assert doctor.GITHUB_TOKEN_NAMES == GITHUB_TOKEN_NAMES


class TestCheckModelPricing:
    """`make doctor` must be able to explain a `—` cost estimate.

    The cost display has no error path — an unpriceable model contributes
    nothing and the header renders a bare dash — so this is the one place a
    user can find out *why* before reading source.
    """

    @staticmethod
    def _config(tmp_path, models: str):
        cfg = tmp_path / "config.yaml"
        cfg.write_text(f"config_version: 5\nmodels:\n{models}")
        return cfg

    def test_explicit_pricing_block_counts_as_priced(self, tmp_path):
        cfg = self._config(
            tmp_path,
            "  - name: m\n    display_name: Some Model\n    pricing:\n      currency: USD\n      input_per_million: 1\n      output_per_million: 2\n",
        )
        result = doctor.check_model_pricing(cfg)
        assert result.status == "ok"
        assert "1 model(s) priced" in result.detail

    def test_price_in_display_name_counts_as_priced(self, tmp_path):
        # The upgrade path for an existing install: no `pricing:` block, but the
        # name carries the pair the backend derives from.
        cfg = self._config(tmp_path, "  - name: m\n    display_name: Grok 4.5 ($2/6) (OpenRouter) (p)\n")
        result = doctor.check_model_pricing(cfg)
        assert result.status == "ok"
        assert "1 model(s) priced" in result.detail

    def test_no_priceable_model_warns_with_the_symptom(self, tmp_path):
        cfg = self._config(tmp_path, "  - name: m\n    display_name: Some Model\n  - name: n\n    display_name: Another\n")
        result = doctor.check_model_pricing(cfg)
        assert result.status == "warn"
        assert "—" in result.detail, "the check must name the symptom the user actually sees"
        assert "pricing:" in result.fix

    def test_mixed_priced_and_local_models_pass_and_name_the_unpriced(self, tmp_path):
        cfg = self._config(
            tmp_path,
            "  - name: cloud\n    display_name: Grok 4.5 ($2/6) (OpenRouter) (p)\n  - name: qwen3:32b\n    display_name: qwen3:32b (Ollama)\n",
        )
        result = doctor.check_model_pricing(cfg)
        # A local model is free by design, so this is informational, not a problem.
        assert result.status == "ok"
        assert "qwen3:32b" in result.detail

    def test_bare_version_number_is_not_mistaken_for_a_price(self, tmp_path):
        cfg = self._config(tmp_path, "  - name: m\n    display_name: Gemini 3.6 Flash\n")
        assert doctor.check_model_pricing(cfg).status == "warn"

    def test_missing_config_or_no_models_skips(self, tmp_path):
        assert doctor.check_model_pricing(tmp_path / "nope.yaml").status == "skip"
        cfg = tmp_path / "config.yaml"
        cfg.write_text("config_version: 5\nmodels: []\n")
        assert doctor.check_model_pricing(cfg).status == "skip"

    def test_malformed_config_warns_instead_of_raising(self, tmp_path):
        cfg = tmp_path / "config.yaml"
        cfg.write_text("models:\n  - [unclosed\n")
        assert doctor.check_model_pricing(cfg).status == "warn"


class TestCheckSpendBudget:
    """`make doctor` must explain a spend cap that is on but doing nothing.

    A currency budget silently measures nothing when no model carries a price —
    the same class of silent failure `model pricing` exists for, one level up.
    """

    @staticmethod
    def _config(tmp_path, body: str):
        cfg = tmp_path / "config.yaml"
        cfg.write_text(f"config_version: 34\n{body}")
        return cfg

    _PRICED_MODEL = "models:\n  - name: m\n    display_name: Some Model ($1/2)\n"

    def test_skipped_when_not_enabled(self, tmp_path):
        cfg = self._config(tmp_path, "spend_budget:\n  enabled: false\n")
        assert doctor.check_spend_budget(cfg).status == "skip"

    def test_missing_section_is_skipped(self, tmp_path):
        assert doctor.check_spend_budget(self._config(tmp_path, "log_level: info\n")).status == "skip"

    def test_enabled_with_a_limit_and_a_priced_model_is_ok(self, tmp_path):
        cfg = self._config(tmp_path, f"spend_budget:\n  enabled: true\n  daily_limit: 5.0\n  window: calendar\n{self._PRICED_MODEL}")
        result = doctor.check_spend_budget(cfg)
        assert result.status == "ok"
        assert "calendar" in result.detail
        assert "daily 5" in result.detail

    def test_enabled_with_no_limit_fails_because_the_gateway_will_not_load(self, tmp_path):
        cfg = self._config(tmp_path, f"spend_budget:\n  enabled: true\n{self._PRICED_MODEL}")
        result = doctor.check_spend_budget(cfg)
        assert result.status == "fail"
        assert "daily_limit" in result.fix

    def test_enabled_without_any_priced_model_warns(self, tmp_path):
        cfg = self._config(tmp_path, "spend_budget:\n  enabled: true\n  daily_limit: 5.0\nmodels:\n  - name: local\n    display_name: Qwen3 8B (Ollama)\n")
        result = doctor.check_spend_budget(cfg)
        assert result.status == "warn"
        assert "measures nothing" in result.detail

    def test_memory_backend_warns_because_there_is_no_history(self, tmp_path):
        cfg = self._config(tmp_path, f"spend_budget:\n  enabled: true\n  daily_limit: 5.0\ndatabase:\n  backend: memory\n{self._PRICED_MODEL}")
        result = doctor.check_spend_budget(cfg)
        assert result.status == "warn"
        assert "no persisted spend history" in result.detail

    def test_missing_config_file_is_skipped(self, tmp_path):
        assert doctor.check_spend_budget(tmp_path / "nope.yaml").status == "skip"


class TestCheckMediaGeneration:
    """`make doctor` must surface VRAM held while nothing is generating.

    That is the silent case the GPU arbiter exists for: a Gateway that died
    mid-generation leaves the diffusion weights resident, nothing errors, and
    the next local chat turn merely runs several times slower because Ollama
    offloaded layers to system RAM.
    """

    @staticmethod
    def _config(tmp_path, body: str):
        cfg = tmp_path / "config.yaml"
        cfg.write_text(f"config_version: 44\n{body}")
        return cfg

    _ENABLED = "tools:\n  - name: generate_image\n    use: deerflow.community.comfyui.tools:generate_image_tool\n"

    def test_skipped_when_the_media_tools_are_not_enabled(self, tmp_path):
        cfg = self._config(tmp_path, "tools:\n  - name: image_search\n    use: deerflow.community.image_search.tools:image_search_tool\n")
        results = doctor.check_media_generation(cfg)
        assert [r.status for r in results] == ["skip"]

    def test_commented_out_tool_entries_do_not_enable_the_check(self, tmp_path):
        cfg = self._config(tmp_path, "tools:\n  # - name: generate_image\n  #   use: deerflow.community.comfyui.tools:generate_image_tool\n")
        assert doctor.check_media_generation(cfg)[0].status == "skip"

    def test_an_unreachable_service_warns_with_the_fix(self, tmp_path):
        cfg = self._config(tmp_path, self._ENABLED)
        results = doctor.check_media_generation(cfg, probe=lambda _url: None, autostart=lambda: (True, "Docker and a GPU are available"))
        assert results[0].status == "warn"
        assert "make comfy-up" in results[0].fix

    def test_a_machine_that_never_auto_starts_one_is_skipped_rather_than_warned(self, tmp_path):
        """The tools ship enabled, so 'unreachable' must not cry wolf.

        On a GPU-less laptop nothing is wrong: no launch would have started a
        ComfyUI there, and the cloud generation skill still works. Warning on
        every `make doctor` run is how a real warning stops being read.
        """
        cfg = self._config(tmp_path, self._ENABLED)
        results = doctor.check_media_generation(cfg, probe=lambda _url: None, autostart=lambda: (False, "no GPU detected"))
        assert [r.status for r in results] == ["skip"]
        assert "no GPU detected" in results[0].detail

    def test_a_free_card_is_ok(self, tmp_path):
        cfg = self._config(tmp_path, self._ENABLED)
        results = doctor.check_media_generation(cfg, probe=lambda _url: {"devices": [{"torch_vram_total": 0}]}, nvidia_used=lambda: 200.0)
        assert [r.status for r in results] == ["ok", "ok"]
        assert "free" in results[1].detail

    def test_held_vram_while_idle_warns_and_says_how_to_free_it(self, tmp_path):
        cfg = self._config(tmp_path, self._ENABLED)
        results = doctor.check_media_generation(cfg, probe=lambda _url: {"devices": [{"torch_vram_total": 8 * 1024**3}]}, nvidia_used=lambda: 9000.0)
        residency = results[1]
        assert residency.status == "warn"
        assert "8.0 GiB" in residency.detail
        assert "/free" in residency.fix

    def test_vram_used_by_other_processes_is_reported_but_not_blamed_on_comfyui(self, tmp_path):
        cfg = self._config(tmp_path, self._ENABLED)
        results = doctor.check_media_generation(cfg, probe=lambda _url: {"devices": [{"torch_vram_total": 0}]}, nvidia_used=lambda: 12000.0)
        assert results[1].status == "ok"
        assert "other processes" in results[1].detail

    def test_the_base_url_comes_from_config_when_no_env_override(self, tmp_path, monkeypatch):
        monkeypatch.delenv("DEER_FLOW_COMFYUI_BASE_URL", raising=False)
        cfg = self._config(tmp_path, self._ENABLED + "media:\n  comfyui:\n    base_url: http://gpu-box:8188\n")
        seen = []

        def probe(url):
            seen.append(url)
            return None

        doctor.check_media_generation(cfg, probe=probe)
        assert seen == ["http://gpu-box:8188"]


class TestCheckVoiceServices:
    """Dictation and read-aloud each name a service that nothing else looks at before the first click."""

    @pytest.fixture(autouse=True)
    def _no_addresses_from_the_developer(self, monkeypatch):
        for name in ("DEER_FLOW_STT_BASE_URL", "DEER_FLOW_TTS_BASE_URL"):
            monkeypatch.delenv(name, raising=False)

    @staticmethod
    def _config(tmp_path, body: str = "{}\n"):
        config = tmp_path / "config.yaml"
        config.write_text(body, encoding="utf-8")
        return config

    def test_both_are_skipped_while_nothing_is_set(self, tmp_path):
        def probe(url):  # pragma: no cover - must not run
            raise AssertionError(url)

        results = doctor.check_voice_services(self._config(tmp_path), probe=probe)
        assert [(r.label, r.status) for r in results] == [("dictation service", "skip"), ("read-aloud service", "skip")]
        assert all(r.status == "skip" for r in doctor.check_voice_services(tmp_path / "missing.yaml", probe=probe))

    def test_a_service_that_answers_is_ok_and_is_asked_below_v1_once(self, tmp_path, monkeypatch):
        asked = []
        monkeypatch.setenv("DEER_FLOW_TTS_BASE_URL", "http://reader:secret@127.0.0.1:8880/v1/")
        config = self._config(tmp_path, "voice:\n  stt:\n    enabled: true\n    base_url: http://127.0.0.1:8000\n  tts:\n    base_url: http://ignored:1\n")
        results = doctor.check_voice_services(config, probe=lambda url: asked.append(url))
        assert asked == ["http://127.0.0.1:8000/v1/models", "http://reader:secret@127.0.0.1:8880/v1/models"]
        assert [r.status for r in results] == ["ok", "ok"]
        assert "http://127.0.0.1:8880" in results[1].detail and "secret" not in results[1].detail

    def test_one_that_does_not_answer_is_a_warning_with_the_address(self, tmp_path):
        config = self._config(tmp_path, "voice:\n  tts:\n    base_url: http://192.168.1.50:8880\n")
        result = doctor.check_voice_services(config, probe=lambda url: "connection refused")[1]
        assert result.status == "warn" and "http://192.168.1.50:8880" in result.detail and "connection refused" in result.detail

    def test_a_container_name_is_left_to_the_gateway_container(self, tmp_path, monkeypatch):
        """Only the compose network knows `kokoro`; a warning on each run would report a service that works."""
        monkeypatch.setenv("DEER_FLOW_TTS_BASE_URL", "http://kokoro:8880")
        result = doctor.check_voice_services(self._config(tmp_path), probe=lambda url: doctor.UNKNOWN_HOST)[1]
        assert result.status == "skip" and "docker exec deer-flow-gateway curl" in result.fix and "http://kokoro:8880/v1/models" in result.fix
        monkeypatch.setenv("DEER_FLOW_TTS_BASE_URL", "http://speech.example.com")
        assert doctor.check_voice_services(self._config(tmp_path), probe=lambda url: doctor.UNKNOWN_HOST)[1].status == "warn"

    def test_the_probe_tells_an_answer_from_none(self):
        import threading
        from http.server import BaseHTTPRequestHandler, HTTPServer

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response({"/v1/models": 200, "/other/v1/models": 404}.get(self.path, 502))
                self.end_headers()

            def log_message(self, *args):
                pass

        server = HTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        root = f"http://127.0.0.1:{server.server_port}"
        try:
            assert doctor._voice_probe(f"{root}/v1/models") is None
            # whisper.cpp's server has no model list and transcribes all the same.
            assert doctor._voice_probe(f"{root}/other/v1/models") is None
            assert "502" in doctor._voice_probe(f"{root}/broken")
        finally:
            server.shutdown()
            server.server_close()
        assert doctor._voice_probe(f"{root}/v1/models")
        assert doctor._voice_probe("http://no-such-host.invalid/v1/models") == doctor.UNKNOWN_HOST


class TestMainConfigResolution:
    def test_missing_config_path_env_fails_even_with_a_checkout_config(self, tmp_path, runtime_path_env, capsys):
        repo_root = _fake_checkout(tmp_path, runtime_path_env)
        (repo_root / "config.yaml").write_text("config_version: 5\nmodels: []\n")
        runtime_path_env.setenv("DEER_FLOW_CONFIG_PATH", str(tmp_path / "missing.yaml"))

        exit_code = doctor.main()

        output = capsys.readouterr().out
        assert exit_code == 1
        assert "✗ config.yaml found" in output
        assert "DEER_FLOW_CONFIG_PATH" in output
        # The checkout's config.yaml is not the one the Gateway would read, so
        # nothing is reported about it.
        assert "— config.yaml loadable" in output
        assert "— models configured" in output

    def test_checks_the_config_named_by_config_path_env(self, tmp_path, runtime_path_env, capsys):
        _fake_checkout(tmp_path, runtime_path_env)
        cfg = tmp_path / "custom.yaml"
        cfg.write_text("config_version: 5\nmodels: []\n")
        runtime_path_env.setenv("DEER_FLOW_CONFIG_PATH", str(cfg))

        doctor.main()

        output = capsys.readouterr().out
        assert "✓ config.yaml found" in output
        assert "✗ models configured  (no models found)" in output

    @pytest.mark.parametrize("project_root_env", [None, ""], ids=["unset", "empty"])
    def test_defaults_project_root_to_the_checkout_like_make_dev(self, tmp_path, runtime_path_env, capsys, project_root_env):
        repo_root = _fake_checkout(tmp_path, runtime_path_env)
        # `make dev` runs from backend/, but serve.sh pins an unset or empty
        # runtime root to the checkout, so the Gateway prefers
        # <checkout>/config.yaml over the legacy backend/config.yaml.
        # Resolving from the cwd would pick the backend copy instead.
        if project_root_env is not None:
            runtime_path_env.setenv("DEER_FLOW_PROJECT_ROOT", project_root_env)
        backend_dir = repo_root / "backend"
        backend_dir.mkdir()
        runtime_path_env.chdir(backend_dir)
        (backend_dir / "config.yaml").write_text("config_version: 5\nmodels: []\n")
        (repo_root / "config.yaml").write_text("config_version: 5\nmodels:\n  - name: checkout-model\n")

        doctor.main()

        output = capsys.readouterr().out
        assert "✓ config.yaml found" in output
        assert "✓ models configured  (1 model(s))" in output

    def test_missing_project_root_env_fails(self, tmp_path, runtime_path_env, capsys):
        repo_root = _fake_checkout(tmp_path, runtime_path_env)
        (repo_root / "config.yaml").write_text("config_version: 5\nmodels: []\n")
        runtime_path_env.setenv("DEER_FLOW_PROJECT_ROOT", str(tmp_path / "missing-root"))

        exit_code = doctor.main()

        output = capsys.readouterr().out
        assert exit_code == 1
        assert "✗ config.yaml found" in output
        assert "DEER_FLOW_PROJECT_ROOT" in output

    def test_dotenv_config_path_overrides_the_shell_like_make_dev(self, tmp_path, runtime_path_env, capsys):
        # serve.sh sources .env over the shell, so the Gateway loads the .env
        # config even when the shell exports a different (missing) one.
        repo_root = _fake_checkout(tmp_path, runtime_path_env)
        cfg = tmp_path / "from-dotenv.yaml"
        cfg.write_text("config_version: 5\nmodels:\n  - name: dotenv-model\n")
        (repo_root / ".env").write_text(f"DEER_FLOW_CONFIG_PATH={cfg}\n")
        runtime_path_env.setenv("DEER_FLOW_CONFIG_PATH", str(tmp_path / "missing.yaml"))

        doctor.main()

        output = capsys.readouterr().out
        assert "✓ config.yaml found" in output
        assert "✓ models configured  (1 model(s))" in output

    def test_resolved_launcher_view_wins_over_reexpanding_the_dotenv(self, tmp_path, runtime_path_env, capsys):
        # The support bundle resolves the checkout `.env` against the launcher's
        # runtime root and hands the selectors over already expanded. Re-reading
        # `.env` here would expand `${DEER_FLOW_PROJECT_ROOT:-profile}` against
        # the bundle's defaulted root, pick the checkout `profile/active.yaml`,
        # and report a different file than the archive's own summary.
        repo_root = _fake_checkout(tmp_path, runtime_path_env)
        (repo_root / "backend" / "profile").mkdir(parents=True)
        (repo_root / "profile").mkdir()
        resolved = repo_root / "backend" / "profile" / "active.yaml"
        resolved.parent.mkdir(parents=True, exist_ok=True)
        resolved.write_text("config_version: 5\nmodels:\n  - name: resolved-model\n")
        (repo_root / "profile" / "active.yaml").write_text("config_version: 5\nmodels: []\n")
        (repo_root / ".env").write_text("DEER_FLOW_CONFIG_PATH=${DEER_FLOW_PROJECT_ROOT:-profile}/active.yaml\n")
        runtime_path_env.setenv("DEER_FLOW_LAUNCHER_VIEW_RESOLVED", "1")
        runtime_path_env.setenv("DEER_FLOW_PROJECT_ROOT", str(repo_root))
        runtime_path_env.setenv("DEER_FLOW_CONFIG_PATH", str(resolved))

        doctor.main()

        output = capsys.readouterr().out
        assert "✓ config.yaml found" in output
        assert "✓ models configured  (1 model(s))" in output

    def test_dotenv_project_root_overrides_the_shell_like_make_dev(self, tmp_path, runtime_path_env, capsys):
        repo_root = _fake_checkout(tmp_path, runtime_path_env)
        (repo_root / "config.yaml").write_text("config_version: 5\nmodels:\n  - name: checkout-model\n")
        (repo_root / ".env").write_text(f"DEER_FLOW_PROJECT_ROOT={repo_root}\n")
        runtime_path_env.setenv("DEER_FLOW_PROJECT_ROOT", str(tmp_path / "missing-root"))

        doctor.main()

        output = capsys.readouterr().out
        assert "✓ config.yaml found" in output
        assert "✓ models configured  (1 model(s))" in output

    def test_empty_dotenv_config_path_clears_the_shell_value_like_make_dev(self, tmp_path, runtime_path_env, capsys):
        # Sourcing `DEER_FLOW_CONFIG_PATH=` exports an empty value, which the
        # resolver skips, so the Gateway falls back to <checkout>/config.yaml.
        repo_root = _fake_checkout(tmp_path, runtime_path_env)
        (repo_root / "config.yaml").write_text("config_version: 5\nmodels:\n  - name: checkout-model\n")
        (repo_root / ".env").write_text("DEER_FLOW_CONFIG_PATH=\n")
        runtime_path_env.setenv("DEER_FLOW_CONFIG_PATH", str(tmp_path / "missing.yaml"))

        doctor.main()

        output = capsys.readouterr().out
        assert "✓ config.yaml found" in output
        assert "✓ models configured  (1 model(s))" in output

    @pytest.mark.parametrize(
        ("name", "value", "found"),
        [
            ("DEER_FLOW_CONFIG_PATH", "~/cfg.yaml", True),
            ("DEER_FLOW_PROJECT_ROOT", "~/repo", True),
            # bash leaves a quoted tilde literal, so the Gateway fails too.
            ("DEER_FLOW_CONFIG_PATH", '"~/cfg.yaml"', False),
        ],
        ids=["config-path", "project-root", "quoted-config-path"],
    )
    def test_dotenv_location_tilde_expands_like_source(self, tmp_path, runtime_path_env, capsys, name, value, found):
        # serve.sh's `source .env` expands an unquoted leading `~` (bash tilde
        # expansion in an assignment) and keeps a quoted one literal.
        repo_root = _fake_checkout(tmp_path, runtime_path_env)
        # An empty HOME can make Corepack download pnpm. Keep the real doctor
        # subprocess but resolve the version locally, as in TestCheckPnpm.
        runner = repo_root / "scripts" / "pnpm.py"
        runner.write_text("import sys\nassert sys.argv[1:] == ['-v']\nprint('10.26.2')\n", encoding="utf-8")
        runtime_path_env.setattr(doctor, "PNPM_SCRIPT_PATH", runner)
        runtime_path_env.setattr(doctor, "FRONTEND_DIR", repo_root)
        for home_var in ("HOME", "USERPROFILE"):
            runtime_path_env.setenv(home_var, str(tmp_path))
        (tmp_path / "cfg.yaml").write_text("config_version: 5\nmodels:\n  - name: home-model\n")
        (repo_root / "config.yaml").write_text("config_version: 5\nmodels:\n  - name: checkout-model\n")
        (repo_root / ".env").write_text(f"{name}={value}\n")

        exit_code = doctor.main()

        output = capsys.readouterr().out
        if found:
            assert "✓ config.yaml found" in output
            assert "✓ models configured  (1 model(s))" in output
        else:
            assert exit_code == 1
            assert "✗ config.yaml found" in output
            assert str(Path("~/cfg.yaml")) in output

    def test_dotenv_reference_expands_against_the_inherited_environment(self, tmp_path, runtime_path_env, capsys):
        # serve.sh expands `.env` before the Gateway's own load, so
        # `${NAME:-default}` sees only what the launcher inherited. A later
        # assignment in the same file must not fill it again.
        repo_root = _fake_checkout(tmp_path, runtime_path_env)
        (repo_root / "backend").mkdir()
        (repo_root / "backend" / "default.yaml").write_text("config_version: 5\nmodels: []\n")
        (repo_root / "backend" / "alternate.yaml").write_text("config_version: 5\nmodels:\n  - name: alternate-model\n")
        (repo_root / ".env").write_text("DEER_FLOW_CONFIG_PATH=${BUNDLE_FIXTURE_CONFIG:-default.yaml}\nBUNDLE_FIXTURE_CONFIG=alternate.yaml\n")

        doctor.main()

        output = capsys.readouterr().out
        assert "✓ config.yaml found" in output
        assert "✗ models configured  (no models found)" in output
