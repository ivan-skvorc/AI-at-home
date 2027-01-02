#!/usr/bin/env python3
"""DeerFlow Health Check (make doctor).

Checks system requirements, configuration, LLM provider, and optional
components, then prints an actionable report.

Exit codes:
  0 — all required checks passed (warnings allowed)
  1 — one or more required checks failed
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import time
from collections.abc import Mapping
from importlib import import_module
from pathlib import Path
from typing import Any, Literal

import exposure as exposure_module

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

Status = Literal["ok", "warn", "fail", "skip"]
# Mirrors deerflow.env.GITHUB_TOKEN_NAMES (pinned by test_doctor.py): either
# name satisfies a reference to the other, and an unset token is optional.
GITHUB_TOKEN_NAMES = ("GITHUB_TOKEN", "GITHUB_PERSONAL_ACCESS_TOKEN")
PNPM_SCRIPT_PATH = Path(__file__).resolve().with_name("pnpm.py")
FRONTEND_DIR = PNPM_SCRIPT_PATH.parent.parent / "frontend"


def _supports_color() -> bool:
    return hasattr(sys.stdout, "isatty") and sys.stdout.isatty()


def _c(text: str, code: str) -> str:
    if _supports_color():
        return f"\033[{code}m{text}\033[0m"
    return text


def green(t: str) -> str:
    return _c(t, "32")


def red(t: str) -> str:
    return _c(t, "31")


def yellow(t: str) -> str:
    return _c(t, "33")


def cyan(t: str) -> str:
    return _c(t, "36")


def bold(t: str) -> str:
    return _c(t, "1")


def _icon(status: Status) -> str:
    icons = {"ok": green("✓"), "warn": yellow("!"), "fail": red("✗"), "skip": "—"}
    return icons[status]


def _run(cmd: list[str]) -> str | None:
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", check=True)
        return (r.stdout or r.stderr).strip()
    except Exception:
        return None


def _parse_major(version_text: str) -> int | None:
    v = version_text.lstrip("v").split(".", 1)[0]
    return int(v) if v.isdigit() else None


def _load_yaml_file(path: Path) -> dict:
    import yaml

    with open(path, encoding="utf-8") as f:
        data = yaml.safe_load(f) or {}
    if not isinstance(data, dict):
        raise ValueError("top-level config must be a YAML mapping")
    return data


def _load_app_config(config_path: Path) -> object:
    from deerflow.config.app_config import AppConfig

    return AppConfig.from_file(str(config_path))


def _split_use_path(use: str) -> tuple[str, str] | None:
    if ":" not in use:
        return None
    module_name, attr_name = use.split(":", 1)
    if not module_name or not attr_name:
        return None
    return module_name, attr_name


def _load_json_object(path: Path) -> dict | None:
    """Load a JSON object without letting malformed CLI state abort doctor."""
    if not path.is_file():
        return None
    try:
        value = json.loads(path.read_text(encoding="utf-8-sig"))
    except (json.JSONDecodeError, OSError, UnicodeDecodeError):
        return None
    return value if isinstance(value, dict) else None


def _has_non_empty_token(value: object) -> bool:
    return isinstance(value, str) and bool(value.strip())


# Acceptance rules mirror backend/packages/harness/deerflow/models/credential_loader.py
# (``load_codex_cli_credential``, ``_extract_claude_code_credential`` + ``is_expired``), which
# stays the source of truth; keep the two in lockstep when the loader changes. The mirror is
# deliberate: importing the loader could consume the one-shot
# CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR handoff. Both sides treat a whitespace-only token
# as absent in every layout, so doctor accepts exactly the files the loader accepts.
def _codex_auth_file_has_access_token(path: Path) -> bool:
    data = _load_json_object(path)
    if data is None:
        return False
    tokens = data.get("tokens")
    nested_access_token = tokens.get("access_token") if isinstance(tokens, dict) else None
    return any(_has_non_empty_token(value) for value in (data.get("access_token"), data.get("token"), nested_access_token))


def _claude_credentials_file_has_access_token(path: Path) -> bool:
    data = _load_json_object(path)
    oauth = data.get("claudeAiOauth") if data is not None else None
    if not isinstance(oauth, dict) or not _has_non_empty_token(oauth.get("accessToken")):
        return False
    expires_at = oauth.get("expiresAt", 0)
    if isinstance(expires_at, bool) or not isinstance(expires_at, (int, float)):
        return False
    return expires_at <= 0 or time.time() * 1000 <= expires_at - 60_000


# ---------------------------------------------------------------------------
# Check result container
# ---------------------------------------------------------------------------


class CheckResult:
    def __init__(
        self,
        label: str,
        status: Status,
        detail: str = "",
        fix: str | None = None,
    ) -> None:
        self.label = label
        self.status = status
        self.detail = detail
        self.fix = fix

    def print(self) -> None:
        icon = _icon(self.status)
        detail_str = f"  ({self.detail})" if self.detail else ""
        print(f"  {icon} {self.label}{detail_str}")
        if self.fix:
            for line in self.fix.splitlines():
                print(f"      {cyan('→')} {line}")


# ---------------------------------------------------------------------------
# Individual checks
# ---------------------------------------------------------------------------


def check_python() -> CheckResult:
    v = sys.version_info
    version_str = f"{v.major}.{v.minor}.{v.micro}"
    if v >= (3, 12):
        return CheckResult("Python", "ok", version_str)
    return CheckResult(
        "Python",
        "fail",
        version_str,
        fix="Python 3.12+ required. Install from https://www.python.org/",
    )


def check_node() -> CheckResult:
    node = shutil.which("node")
    if not node:
        return CheckResult(
            "Node.js",
            "fail",
            fix="Install Node.js 22+: https://nodejs.org/",
        )
    out = _run(["node", "-v"]) or ""
    major = _parse_major(out)
    if major is None or major < 22:
        return CheckResult(
            "Node.js",
            "fail",
            out or "unknown version",
            fix="Node.js 22+ required. Install from https://nodejs.org/",
        )
    return CheckResult("Node.js", "ok", out.lstrip("v"))


def check_pnpm() -> CheckResult:
    try:
        result = subprocess.run(
            [sys.executable, str(PNPM_SCRIPT_PATH), "-v"],
            cwd=FRONTEND_DIR,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            check=False,
            shell=False,
        )
    except OSError as exc:
        return CheckResult(
            "pnpm",
            "fail",
            f"Unable to run pnpm resolver: {exc}",
            fix="Install pnpm, or install Corepack and ensure it is on PATH",
        )

    stdout = (result.stdout or "").strip()
    stderr = (result.stderr or "").strip()
    if result.returncode != 0:
        detail = "\n".join(part for part in (stderr, stdout) if part)
        return CheckResult(
            "pnpm",
            "fail",
            detail or f"pnpm resolver exited with status {result.returncode}",
            fix="Install pnpm, or install Corepack and ensure it is on PATH",
        )
    if not stdout:
        return CheckResult(
            "pnpm",
            "fail",
            stderr or "pnpm resolver returned no version",
            fix="Install pnpm, or install Corepack and ensure it is on PATH",
        )
    return CheckResult("pnpm", "ok", stdout)


def check_uv() -> CheckResult:
    if not shutil.which("uv"):
        return CheckResult(
            "uv",
            "fail",
            fix="curl -LsSf https://astral.sh/uv/install.sh | sh",
        )
    out = _run(["uv", "--version"]) or ""
    parts = out.split()
    version = parts[1] if len(parts) > 1 else out
    return CheckResult("uv", "ok", version)


def check_nginx() -> CheckResult:
    if shutil.which("nginx"):
        out = _run(["nginx", "-v"]) or ""
        version = out.split("/", 1)[-1] if "/" in out else out
        return CheckResult("nginx", "ok", version)
    return CheckResult(
        "nginx",
        "fail",
        fix=("macOS:   brew install nginx\nUbuntu:  sudo apt install nginx\nWindows: use WSL or Docker mode"),
    )


# Environment variables that choose which config file the Gateway loads.
CONFIG_LOCATION_ENV_VARS = ("DEER_FLOW_CONFIG_PATH", "DEER_FLOW_PROJECT_ROOT")


def _launcher_dotenv_values(env_path: Path, project_root: Path, inherited: dict[str, str] | None = None) -> dict[str, str]:
    """Return ``.env`` as `serve.sh` exports it, not as python-dotenv reads it.

    `serve.sh` runs `scripts/dotenv_exports.py`, which expands ``$PWD`` and
    ``$NAME`` references against the checkout. `dotenv_values` leaves them
    literal, so a `DEER_FLOW_CONFIG_PATH=$PWD/active.yaml` would hand the
    resolver the unexpanded string and look for a file by that name.

    ``inherited`` is the environment the launcher started from, before any
    ``.env`` load; references resolve against it so a later assignment in the
    file cannot change an earlier one's expansion.
    """
    from dotenv_exports import parse_dotenv

    scope = dict(os.environ if inherited is None else inherited)
    scope["PWD"] = str(project_root)
    values = dict(parse_dotenv(env_path.read_text(encoding="utf-8-sig"), scope))
    # The Gateway resolves a relative selector from its working directory,
    # `backend/`, not from wherever the doctor started.
    for name in CONFIG_LOCATION_ENV_VARS:
        value = values.get(name)
        if value and not Path(value).is_absolute():
            values[name] = str(project_root / "backend" / value)
    return values


def resolve_config_path() -> tuple[Path, CheckResult | None]:
    """Locate the config.yaml the Gateway would read.

    Delegates to the harness resolver (``DEER_FLOW_CONFIG_PATH``, then
    ``config.yaml`` under ``DEER_FLOW_PROJECT_ROOT``, then the legacy
    backend/repository-root locations) so doctor checks the same file the
    Gateway loads. When an environment override would stop the Gateway from
    starting, returns the path it names (which does not exist) and a failed
    ``config.yaml found`` result carrying the Gateway's error.
    """
    config_env = os.environ.get("DEER_FLOW_CONFIG_PATH")
    default_path = Path(os.environ.get("DEER_FLOW_PROJECT_ROOT") or ".") / "config.yaml"
    try:
        from deerflow.config.app_config import AppConfig
    except Exception as exc:
        # Keep diagnosing a broken backend environment instead of crashing
        # (any import-time failure, as in check_config_loadable); the
        # YAML-only checks still run against the most likely path.
        return Path(config_env) if config_env else default_path, CheckResult(
            "config.yaml found",
            "fail",
            f"cannot import the DeerFlow harness to resolve it ({type(exc).__name__}: {exc})",
            fix="Run 'make install'",
        )

    try:
        return AppConfig.resolve_config_path(), None
    except FileNotFoundError as exc:
        if not config_env:
            # Nothing at the default locations: a plain missing config.
            return default_path, None
        return Path(config_env), CheckResult(
            "config.yaml found",
            "fail",
            str(exc),
            fix="Point DEER_FLOW_CONFIG_PATH at an existing config.yaml, or unset it",
        )
    except ValueError as exc:
        return Path(os.environ["DEER_FLOW_PROJECT_ROOT"]) / "config.yaml", CheckResult(
            "config.yaml found",
            "fail",
            str(exc),
            fix="Point DEER_FLOW_PROJECT_ROOT at the DeerFlow checkout, or unset it",
        )


def check_config_exists(config_path: Path) -> CheckResult:
    if config_path.exists():
        return CheckResult("config.yaml found", "ok")
    return CheckResult(
        "config.yaml found",
        "fail",
        fix="Run 'make setup' to create it",
    )


def check_config_duplicate_keys(config_path: Path) -> CheckResult:
    """Fail loudly on duplicate YAML keys (PyYAML would silently keep the last).

    Motivating incident: a config.yaml with two top-level `sandbox:` blocks
    silently reverted the user to LocalSandboxProvider; the only runtime
    symptom was "bash is disabled" while their sandbox container ran fine.
    """
    if not config_path.exists():
        return CheckResult("config.yaml has no duplicate keys", "skip")
    try:
        from deerflow.config.yaml_guard import DuplicateKeyError, safe_load_guarded
    except ImportError as exc:
        return CheckResult("config.yaml has no duplicate keys", "skip", str(exc))

    try:
        with open(config_path, encoding="utf-8") as f:
            safe_load_guarded(f)
    except DuplicateKeyError as exc:
        return CheckResult(
            "config.yaml has no duplicate keys",
            "fail",
            str(exc),
            fix="Remove one of the duplicate sections from config.yaml",
        )
    except Exception:
        return CheckResult("config.yaml has no duplicate keys", "skip", "config.yaml is not parseable (see 'config.yaml loadable')")
    return CheckResult("config.yaml has no duplicate keys", "ok")


def check_config_unknown_keys(config_path: Path) -> list[CheckResult]:
    """Warn on unknown sandbox: keys and suspected typos in models: entries."""
    if not config_path.exists():
        return []
    try:
        from deerflow.config.config_lint import lint_unknown_config_keys

        data = _load_yaml_file(config_path)
    except Exception:
        return []

    return [
        CheckResult(
            "config.yaml key lint",
            "warn",
            message,
            fix="Compare with config.example.yaml",
        )
        for message in lint_unknown_config_keys(data)
    ]


def check_run_events_durable(config_path: Path) -> CheckResult:
    """Warn when a durable database is paired with an in-memory run-event store.

    Scroll-back through a long conversation is served by
    ``GET /api/threads/{id}/messages/page``, which reads the run-event store and
    nothing else. Under ``run_events.backend: memory`` that store is process
    state, so restarting the Gateway empties it — while the LangGraph checkpoint,
    durable on sqlite/postgres, keeps rendering the most recent turns. The
    conversation therefore looks intact and simply stops loading older messages
    when the reader scrolls up, with no error in any log. Nothing else in the
    stack reports this combination, which is why it gets its own check.

    ``database.backend: memory`` is not flagged: there is no session factory to
    write events through, so the in-memory event store is the only option and
    the whole install is already non-durable by choice. The exception is a
    legacy ``checkpointer:`` section of type sqlite or postgres: it keeps the
    checkpoints durable on its own, so the same silent loss occurs.
    """
    label = "run history survives a restart"
    if not config_path.exists():
        return CheckResult(label, "skip")
    try:
        data = _load_yaml_file(config_path)
    except Exception:
        return CheckResult(label, "skip", "config.yaml is not parseable (see 'config.yaml loadable')")

    database = data.get("database") or {}
    run_events = data.get("run_events") or {}
    if not isinstance(database, dict) or not isinstance(run_events, dict):
        return CheckResult(label, "skip", "unexpected config shape")

    # Mirror the schema defaults rather than assuming a key is present: a
    # config.yaml with no database section runs DatabaseConfig's memory backend,
    # and one with no run_events section gets RunEventsConfig's db backend.
    db_backend = database.get("backend", "memory")
    events_backend = run_events.get("backend", "db")

    if db_backend == "memory":
        checkpointer = data.get("checkpointer")
        checkpointer_type = checkpointer.get("type") if isinstance(checkpointer, dict) else None
        # Without a session factory run_events.backend: db falls back to the
        # in-memory store; only the jsonl backend still writes to disk.
        if checkpointer_type in ("sqlite", "postgres") and events_backend != "jsonl":
            return CheckResult(
                label,
                "warn",
                f"checkpointer.type: {checkpointer_type} with database.backend: memory",
                fix=(
                    "The checkpointer: section keeps checkpoints, but run history is held in memory:\n"
                    "older messages stop loading when you scroll back after a Gateway restart.\n"
                    "Add this to config.yaml, then restart the Gateway:\n"
                    "  database:\n"
                    "    backend: sqlite\n"
                    "    sqlite_dir: .deer-flow/data\n"
                    "History already lost to earlier restarts cannot be recovered."
                ),
            )
        return CheckResult(label, "skip", "database.backend: memory (nothing is persisted by design)")
    if events_backend != "memory":
        return CheckResult(label, "ok", f"run_events.backend: {events_backend}")
    return CheckResult(
        label,
        "warn",
        f"run_events.backend: memory with database.backend: {db_backend}",
        fix=("Older messages stop loading when you scroll back after a Gateway restart.\nSet run_events.backend: db in config.yaml, then restart the Gateway.\nHistory already lost to earlier restarts cannot be recovered."),
    )


def check_config_version(config_path: Path, project_root: Path) -> CheckResult:
    if not config_path.exists():
        return CheckResult("config.yaml version", "skip")

    try:
        import yaml

        with open(config_path, encoding="utf-8") as f:
            user_data = yaml.safe_load(f) or {}
        user_ver = int(user_data.get("config_version", 0))
    except Exception as exc:
        return CheckResult("config.yaml version", "fail", str(exc))

    example_path = project_root / "config.example.yaml"
    if not example_path.exists():
        return CheckResult("config.yaml version", "skip", "config.example.yaml not found")

    try:
        import yaml

        with open(example_path, encoding="utf-8") as f:
            example_data = yaml.safe_load(f) or {}
        example_ver = int(example_data.get("config_version", 0))
    except Exception:
        return CheckResult("config.yaml version", "skip")

    if user_ver < example_ver:
        return CheckResult(
            "config.yaml version",
            "warn",
            f"v{user_ver} < v{example_ver} (latest)",
            fix="make config-upgrade",
        )
    return CheckResult("config.yaml version", "ok", f"v{user_ver}")


def check_models_configured(config_path: Path) -> CheckResult:
    if not config_path.exists():
        return CheckResult("models configured", "skip")
    try:
        data = _load_yaml_file(config_path)
        models = data.get("models") or []
        if models:
            return CheckResult("models configured", "ok", f"{len(models)} model(s)")
        return CheckResult(
            "models configured",
            "fail",
            "no models found",
            fix="Run 'make setup' to configure an LLM provider",
        )
    except Exception as exc:
        return CheckResult("models configured", "fail", str(exc))


# The `($<in>/<out>)` pair every bundled model carries in its display_name;
# `app/gateway/pricing.py` derives a price from it when no `pricing:` block
# is configured, so a name carrying one is priceable.
_PRICE_IN_DISPLAY_NAME_RE = re.compile(r"\(\$\d+(?:\.\d+)?/\d+(?:\.\d+)?")


def check_model_pricing(config_path: Path) -> CheckResult:
    """Can the chat header actually show a cost for the configured models?

    The cost estimate has no error path: an unpriceable model contributes
    nothing and the header renders a bare `—`. That has been mistaken for a
    broken feature three times, so surface it as a real check. A model is
    priceable from an explicit `pricing:` block *or* from the `($in/out)` pair
    in its `display_name`; local Ollama models are unpriced by design and are
    reported separately rather than as a problem.
    """
    if not config_path.exists():
        return CheckResult("model pricing", "skip")
    try:
        data = _load_yaml_file(config_path)
        models = data.get("models") or []
        if not models:
            return CheckResult("model pricing", "skip")

        priceable, unpriced = [], []
        for model in models:
            if not isinstance(model, dict):
                continue
            name = model.get("name") or "?"
            display_name = str(model.get("display_name") or "")
            if isinstance(model.get("pricing"), dict) or _PRICE_IN_DISPLAY_NAME_RE.search(display_name):
                priceable.append(name)
            else:
                unpriced.append(name)

        if not priceable:
            return CheckResult(
                "model pricing",
                "warn",
                f"no price for any of {len(models)} model(s) — the chat header will show '—'",
                fix="Give each paid model a `pricing:` block, or a ($in/out) price in its display_name",
            )
        if unpriced:
            # Local models are genuinely free; naming them keeps the note
            # actionable without implying every entry must be priced.
            shown = ", ".join(unpriced[:4]) + (", ..." if len(unpriced) > 4 else "")
            return CheckResult(
                "model pricing",
                "ok",
                f"{len(priceable)} priced; unpriced (free/local?): {shown}",
            )
        return CheckResult("model pricing", "ok", f"all {len(priceable)} model(s) priced")
    except Exception as exc:
        return CheckResult("model pricing", "warn", str(exc))


def check_spend_budget(config_path: Path) -> CheckResult:
    """Is the configured currency spend cap actually enforceable?

    `spend_budget` is denominated in the pricing currency, so it silently does
    nothing when no model carries a price — the same class of silent failure the
    `model pricing` check above exists for, one level up. It also needs a SQL
    backend, because a window's spend is read from persisted run history.
    """
    if not config_path.exists():
        return CheckResult("spend budget", "skip")
    try:
        data = _load_yaml_file(config_path)
        budget = data.get("spend_budget") or {}
        if not isinstance(budget, dict) or not budget.get("enabled"):
            return CheckResult("spend budget", "skip", "not enabled")

        limits = {period: budget.get(f"{period}_limit") for period in ("daily", "weekly", "monthly")}
        configured = {period: value for period, value in limits.items() if value}
        if not configured:
            return CheckResult(
                "spend budget",
                "fail",
                "enabled with no cap configured — the Gateway will refuse to load this config",
                fix="Set at least one of spend_budget.daily_limit / weekly_limit / monthly_limit",
            )

        models = data.get("models") or []
        priceable = [model for model in models if isinstance(model, dict) and (isinstance(model.get("pricing"), dict) or _PRICE_IN_DISPLAY_NAME_RE.search(str(model.get("display_name") or "")))]
        if not priceable:
            return CheckResult(
                "spend budget",
                "warn",
                "enabled but no model carries a price, so the cap measures nothing and is not enforced",
                fix="Give each paid model a `pricing:` block, or a ($in/out) price in its display_name",
            )

        backend = str(((data.get("database") or {}) if isinstance(data.get("database"), dict) else {}).get("backend") or "sqlite").strip().lower()
        if backend == "memory":
            return CheckResult(
                "spend budget",
                "warn",
                "enabled but database.backend is memory, so there is no persisted spend history to measure a window against",
                fix="Set database.backend to sqlite or postgres in config.yaml",
            )

        summary = ", ".join(f"{period} {value:g}" for period, value in configured.items())
        window = str(budget.get("window") or "rolling")
        return CheckResult("spend budget", "ok", f"{window} window; {summary}")
    except Exception as exc:
        return CheckResult("spend budget", "warn", str(exc))


def check_config_loadable(config_path: Path) -> CheckResult:
    if not config_path.exists():
        return CheckResult("config.yaml loadable", "skip")

    try:
        _load_app_config(config_path)
        return CheckResult("config.yaml loadable", "ok")
    except Exception as exc:
        return CheckResult(
            "config.yaml loadable",
            "fail",
            str(exc),
            fix="Run 'make setup' again, or compare with config.example.yaml",
        )


def _section_disabled(section: dict) -> bool:
    """Mirror ``AppConfig._is_section_disabled`` without importing the harness.

    Only an explicit ``enabled: false`` (bool or the common string spellings)
    makes a section's missing ``$VAR`` references non-fatal at config load.
    """
    if "enabled" not in section:
        return False
    value = section.get("enabled")
    if isinstance(value, bool):
        return value is False
    if isinstance(value, str):
        return value.strip().lower() in {"false", "0", "no", "off"}
    return False


def _collect_env_placeholders(obj: object, *, disabled: bool = False) -> list[tuple[str, bool]]:
    """Return ``(var_name, in_disabled_section)`` for every ``$VAR`` in the config.

    Leniency propagates to the whole subtree of an ``enabled: false`` section,
    matching ``AppConfig.resolve_env_variables``.
    """
    refs: list[tuple[str, bool]] = []
    if isinstance(obj, str):
        if obj.startswith("$"):
            refs.append((obj[1:], disabled))
    elif isinstance(obj, dict):
        child_disabled = disabled or _section_disabled(obj)
        for value in obj.values():
            refs.extend(_collect_env_placeholders(value, disabled=child_disabled))
    elif isinstance(obj, list):
        for item in obj:
            refs.extend(_collect_env_placeholders(item, disabled=disabled))
    return refs


def check_env_placeholders(config_path: Path) -> list[CheckResult]:
    """Surface ``$VAR`` references in config.yaml that are missing from the environment.

    A missing ``$VAR`` inside an **active** section crashes the Gateway on config
    load (``AppConfig.resolve_env_variables`` raises), which an operator sees only
    as a bare nginx 502. Listing these here — before ``make up`` — turns that into
    a clear, actionable message. Missing vars inside a **disabled**
    (``enabled: false``) section no longer crash the Gateway; they are reported as
    an informational note so the operator understands why an unused placeholder is
    tolerated.
    """
    if not config_path.exists():
        return []

    try:
        import yaml
        from dotenv import load_dotenv

        env_path = config_path.parent / ".env"
        if env_path.exists():
            load_dotenv(env_path, override=False)

        with open(config_path, encoding="utf-8") as f:
            data = yaml.safe_load(f) or {}
    except Exception as exc:
        return [CheckResult("env placeholders", "fail", str(exc))]

    active_missing: list[str] = []
    disabled_missing: list[str] = []
    github_missing: list[str] = []
    github_token_set = any(os.environ.get(name) for name in GITHUB_TOKEN_NAMES)
    for var, in_disabled in _collect_env_placeholders(data):
        if os.environ.get(var):
            continue
        if var in GITHUB_TOKEN_NAMES:
            # The config loader resolves these from each other and treats an
            # unset token as anonymous GitHub access, never a load failure.
            if not github_token_set:
                github_missing.append(var)
            continue
        (disabled_missing if in_disabled else active_missing).append(var)

    results: list[CheckResult] = []
    if active_missing:
        names = ", ".join(sorted(set(active_missing)))
        results.append(
            CheckResult(
                "referenced env vars present",
                "fail",
                f"missing from environment/.env: {names}",
                fix=(f"The Gateway crashes on load (bare nginx 502) if an active section references an unset\n$VAR. Add the value(s) to .env, or set that section's `enabled: false`:\n  {names}"),
            )
        )
    else:
        results.append(CheckResult("referenced env vars present", "ok"))

    if disabled_missing:
        names = ", ".join(sorted(set(disabled_missing)))
        results.append(
            CheckResult(
                "disabled-section placeholders",
                "ok",
                f"unset but tolerated (enabled: false): {names}",
            )
        )
    if github_missing:
        names = ", ".join(sorted(set(github_missing)))
        results.append(
            CheckResult(
                "optional GitHub token",
                "ok",
                f"{names} unset: GitHub access stays anonymous (public repos only); set GITHUB_TOKEN in .env for private repos",
            )
        )
    return results


def check_memory_backend_config(config_path: Path) -> CheckResult:
    """Statically validate the selected memory backend's backend_config.

    A stale backend_config (DeerMem-only keys left in place after switching
    manager_class to openviking) used to surface only when MemoryMiddleware
    constructed the manager mid-conversation, after model tokens had already
    been spent. from_backend_config is side-effect-free, so the same errors
    can be reported here before an agent turn is accepted.
    """
    if not config_path.exists():
        return CheckResult("memory backend config", "skip")

    try:
        config = _load_app_config(config_path)
    except Exception:
        # check_config_loadable already reports load failures.
        return CheckResult("memory backend config", "skip")

    return _check_memory_backend_config(config)


def _check_memory_backend_config(config: object) -> CheckResult:
    memory = getattr(config, "memory", None)
    manager_class = str(getattr(memory, "manager_class", "") or "").strip()
    label = f"memory backend config ({manager_class or 'unspecified'})"
    if memory is None or not getattr(memory, "enabled", True):
        return CheckResult(label, "skip", "memory disabled")

    backend_config = getattr(memory, "backend_config", None) or {}
    if not _resolves_to_builtin_openviking(manager_class):
        return CheckResult(label, "skip", "no static validator for this backend")

    try:
        from deerflow.agents.memory.backends.openviking.config import OpenVikingConfig
    except Exception as exc:
        # Importing the backend package executes openviking/__init__.py, which
        # pulls pydantic and deerflow internals; a broken backend environment
        # degrades to a skip instead of crashing the report (same policy as
        # resolve_config_path).
        return CheckResult(label, "skip", str(exc))

    try:
        OpenVikingConfig.from_backend_config(dict(backend_config))
    except Exception as exc:
        detail = str(exc).strip().splitlines()[0] if str(exc).strip() else repr(exc)
        return CheckResult(label, "fail", detail, fix=_memory_backend_config_fix(detail))
    return CheckResult(label, "ok")


def _resolves_to_builtin_openviking(manager_class: str) -> bool:
    """True when manager_class resolves to the built-in OpenViking manager.

    Only the built-in backend's config contract is known here: a custom
    ``OpenVikingMemoryManager`` subclass pointed at by a dotted path owns its
    backend_config shape, so doctor must not reject it with the built-in
    rules. Resolution failures are the factory's to report (it fails loudly
    in get_memory_manager), not this check's.
    """
    try:
        from deerflow.agents.memory.backends.openviking.openviking_manager import OpenVikingMemoryManager
        from deerflow.agents.memory.manager import _resolve_manager_class
    except Exception:
        return False
    try:
        return _resolve_manager_class(manager_class) is OpenVikingMemoryManager
    except Exception:
        return False


def _memory_backend_config_fix(detail: str) -> str | None:
    """Remediation matched to the validator's failure modes; None lets the
    verbatim error speak for itself."""
    if "USER API key is missing" in detail and "; set " in detail:
        var = detail.rsplit("; set ", 1)[-1].strip().rstrip(".")
        return f"Add {var}=<your-key> to your .env file"
    if "Unknown OpenViking backend_config fields" in detail:
        return "Remove the fields named in the error from memory.backend_config, or switch manager_class back"
    if "trusted mode is no longer supported" in detail:
        return "Use a USER API key and configure owner_user_id, user_credentials, or credential_provider instead of auth_mode/account"
    if "custom HTTP client fields are no longer supported" in detail:
        return "Remove the custom HTTP client fields from memory.backend_config"
    return None


def _looks_like_key_placeholder(value: str) -> bool:
    """Recognize sample key values without logging or transmitting them."""
    normalized = value.strip().lower()
    return normalized.startswith(("your-", "replace-with-", "sk-your-", "sk-replace-with-"))


def check_llm_api_key(config_path: Path) -> list[CheckResult]:
    """Check that each model's env var is set in the environment."""
    if not config_path.exists():
        return []

    results: list[CheckResult] = []
    try:
        import yaml
        from dotenv import load_dotenv

        env_path = config_path.parent / ".env"
        if env_path.exists():
            load_dotenv(env_path, override=False)

        with open(config_path, encoding="utf-8") as f:
            data = yaml.safe_load(f) or {}

        for model in data.get("models") or []:
            # Collect all values that look like $ENV_VAR references
            def _collect_env_refs(obj: object) -> list[str]:
                refs: list[str] = []
                if isinstance(obj, str) and obj.startswith("$"):
                    refs.append(obj[1:])
                elif isinstance(obj, dict):
                    for v in obj.values():
                        refs.extend(_collect_env_refs(v))
                elif isinstance(obj, list):
                    for item in obj:
                        refs.extend(_collect_env_refs(item))
                return refs

            env_refs = _collect_env_refs(model)
            model_name = model.get("name", "default")
            for var in env_refs:
                label = f"{var} set (model: {model_name})"
                value = os.environ.get(var)
                if value and value.strip() and not _looks_like_key_placeholder(value):
                    results.append(CheckResult(label, "ok"))
                else:
                    results.append(
                        CheckResult(
                            label,
                            "fail",
                            fix=f"Set {var} to a real key in your .env file",
                        )
                    )
    except Exception as exc:
        results.append(CheckResult("LLM API key check", "fail", str(exc)))

    return results


def check_llm_package(config_path: Path) -> list[CheckResult]:
    """Check that the LangChain provider package is installed."""
    if not config_path.exists():
        return []

    results: list[CheckResult] = []
    try:
        import yaml

        with open(config_path, encoding="utf-8") as f:
            data = yaml.safe_load(f) or {}

        seen_packages: set[str] = set()
        for model in data.get("models") or []:
            use = model.get("use", "")
            if ":" in use:
                package_path = use.split(":")[0]
                # e.g. langchain_openai → langchain-openai
                top_level = package_path.split(".")[0]
                pip_name = top_level.replace("_", "-")
                if pip_name in seen_packages:
                    continue
                seen_packages.add(pip_name)
                label = f"{pip_name} installed"
                try:
                    __import__(top_level)
                    results.append(CheckResult(label, "ok"))
                except ImportError:
                    results.append(
                        CheckResult(
                            label,
                            "fail",
                            fix=f"cd backend && uv add {pip_name}",
                        )
                    )
    except Exception as exc:
        results.append(CheckResult("LLM package check", "fail", str(exc)))

    return results


def check_llm_auth(config_path: Path) -> list[CheckResult]:
    if not config_path.exists():
        return []

    results: list[CheckResult] = []
    try:
        data = _load_yaml_file(config_path)
        for model in data.get("models") or []:
            use = model.get("use", "")
            model_name = model.get("name", "default")

            if use == "deerflow.models.openai_codex_provider:CodexChatModel":
                auth_path = Path(os.environ.get("CODEX_AUTH_PATH", "~/.codex/auth.json")).expanduser()
                if _codex_auth_file_has_access_token(auth_path):
                    results.append(CheckResult(f"Codex CLI auth available (model: {model_name})", "ok", str(auth_path)))
                else:
                    results.append(
                        CheckResult(
                            f"Codex CLI auth available (model: {model_name})",
                            "fail",
                            str(auth_path),
                            fix="Run `codex login`, or set CODEX_AUTH_PATH to an auth.json containing a valid access token",
                        )
                    )

            if use == "deerflow.models.claude_provider:ClaudeChatModel":
                credential_paths = [Path(os.environ["CLAUDE_CODE_CREDENTIALS_PATH"]).expanduser() for env_name in ("CLAUDE_CODE_CREDENTIALS_PATH",) if os.environ.get(env_name)]
                credential_paths.append(Path("~/.claude/.credentials.json").expanduser())
                configured_key = str(model.get("api_key") or "").strip()
                if configured_key.startswith("$"):
                    configured_key = (os.environ.get(configured_key[1:]) or "").strip()
                has_configured_key = bool(configured_key) and configured_key != "your-anthropic-api-key"
                has_oauth_env = has_configured_key or any(
                    (os.environ.get(name) or "").strip()
                    for name in (
                        "ANTHROPIC_API_KEY",
                        "CLAUDE_CODE_OAUTH_TOKEN",
                        "ANTHROPIC_AUTH_TOKEN",
                        "CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR",
                    )
                )
                existing_path = next((path for path in credential_paths if path.exists()), None)
                valid_path = next((path for path in credential_paths if _claude_credentials_file_has_access_token(path)), None)
                if has_oauth_env or valid_path is not None:
                    detail = "api_key configured" if has_configured_key else "env var set" if has_oauth_env else str(valid_path)
                    results.append(CheckResult(f"Claude auth available (model: {model_name})", "ok", detail))
                else:
                    results.append(
                        CheckResult(
                            f"Claude auth available (model: {model_name})",
                            "fail",
                            str(existing_path) if existing_path is not None else "",
                            fix=("Set ANTHROPIC_API_KEY / CLAUDE_CODE_OAUTH_TOKEN, or place credentials at ~/.claude/.credentials.json"),
                        )
                    )
    except Exception as exc:
        results.append(CheckResult("LLM auth check", "fail", str(exc)))
    return results


def check_web_search(config_path: Path) -> CheckResult:
    return check_web_tool(config_path, tool_name="web_search", label="web search configured")


def check_web_tool(config_path: Path, *, tool_name: str, label: str) -> CheckResult:
    """Warn (not fail) if a web capability is not configured."""
    if not config_path.exists():
        return CheckResult(label, "skip")

    try:
        from dotenv import load_dotenv

        env_path = config_path.parent / ".env"
        if env_path.exists():
            load_dotenv(env_path, override=False)

        data = _load_yaml_file(config_path)

        tool_entries = [t for t in (data.get("tools") or []) if isinstance(t, dict) and t.get("name") == tool_name]
        if not tool_entries:
            return CheckResult(
                label,
                "warn",
                f"no {tool_name} tool in config",
                fix=f"Run 'make setup' to configure {tool_name}",
            )

        free_providers = {
            "web_search": {
                # The dispatcher entry names no provider module, so it is matched
                # on its own path the way the web_fetch dispatcher below is. The
                # description deliberately does not name a primary: the shipped
                # config is Tavily-first, but the two are swappable and this
                # string is static. What makes the entry "configured" either way
                # is that SearXNG needs no key, so one backend always works.
                "community.web_search.tools": "web_search dispatcher (SearXNG backend needs no key)",
                "searxng": "SearXNG (self-hosted, no key needed)",
                "ddg_search": "DuckDuckGo (no key needed)",
                "youcom": "You.com (works with no key; YDC_API_KEY enables the full Search API)",
            },
            "web_fetch": {
                "community.web_fetch.tools": "web_fetch dispatcher (Camoufox local browser default, no key needed)",
                "jina_ai": "Jina AI Reader (no key needed)",
                "crawl4ai": "Crawl4AI (self-hosted, no key needed)",
            },
            "image_search": {"deerflow.community.image_search.tools": "DuckDuckGo Images (no key needed)"},
        }
        key_providers = {
            "web_search": {
                "tavily": "TAVILY_API_KEY",
                "infoquest": "INFOQUEST_API_KEY",
                "exa": "EXA_API_KEY",
                "firecrawl": "FIRECRAWL_API_KEY",
                "fastcrw": "CRW_API_KEY",
                "brave": "BRAVE_SEARCH_API_KEY",
                "serper": "SERPER_API_KEY",
                "serply": "SERPLY_API_KEY",
                "sofya": "SOFYA_API_KEY",
                "specstream": "SPECSTREAM_API_KEY",
                "tencent_wsa": "TENCENTCLOUD_WSA_APIKEY",
                "webz": "WEBZ_API_KEY",
                "groundroute": "GROUNDROUTE_API_KEY",
            },
            "web_fetch": {
                "infoquest": "INFOQUEST_API_KEY",
                "exa": "EXA_API_KEY",
                "firecrawl": "FIRECRAWL_API_KEY",
                "fastcrw": "CRW_API_KEY",
                "sofya": "SOFYA_API_KEY",
                "specstream": "SPECSTREAM_API_KEY",
                "unbrowse": "UNBROWSE_API_KEY",
                "groundroute": "GROUNDROUTE_API_KEY",
                "browserless": "BROWSERLESS_TOKEN",
            },
            "image_search": {
                "brave": "BRAVE_SEARCH_API_KEY",
                "infoquest": "INFOQUEST_API_KEY",
                "serper": "SERPER_API_KEY",
            },
            "web_capture": {
                "browserless": "BROWSERLESS_TOKEN",
            },
        }
        key_fields = {
            "web_fetch": {
                "browserless": "token",
            },
            "web_capture": {
                "browserless": "token",
            },
        }
        # Browserless treats a configured token field as authoritative, blank or
        # not, and reads BROWSERLESS_TOKEN only when the field is omitted
        # (community/browserless/tools.py). The other providers fall back to
        # their variable whenever the configured value gives no key.
        authoritative_key_providers = {"browserless"}
        # InfoQuest reads only INFOQUEST_API_KEY; an api_key field in its tool
        # config never reaches the client (community/infoquest/).
        env_only_key_providers = {"infoquest"}
        # Keyless providers that still send a key when one is set, and whether
        # they read an api_key field before the variable (Jina reads only the
        # variable).
        free_provider_keys = {"youcom": ("YDC_API_KEY", True), "jina_ai": ("JINA_API_KEY", False)}

        def _is_placeholder(value: object) -> bool:
            # Ask the runtime's owner of the rule: providers drop an .env.example
            # value, so doctor must not report it as a configured key. Without
            # the harness, the config checks already fail with the fix.
            try:
                from deerflow.utils.provider_credentials import is_template_placeholder
            except ImportError:
                return False
            return isinstance(value, str) and is_template_placeholder(value)

        def _real_key(value: object) -> bool:
            return isinstance(value, str) and bool(value.strip()) and not _is_placeholder(value)

        def _configured_key_detail(tool: dict, default_var: str, key_field: str = "api_key", *, authoritative: bool = False) -> tuple[Status, str] | None:
            configured_key = tool.get(key_field)
            if _real_key(configured_key):
                key = configured_key.strip()
                if not key.startswith("$"):
                    return ("warn", f"literal {key_field} set in config")
                env_name = key[1:]
                if _real_key(os.environ.get(env_name)):
                    return ("ok", f"{env_name} set from config")
            if authoritative and key_field in tool:
                return None
            # A blank or placeholder configured value gives no key, and the tool
            # falls back to its default variable. An unset $VAR reference never
            # gets here at runtime: config loading fails, which
            # check_config_loadable reports.
            return ("ok", f"{default_var} set") if _real_key(os.environ.get(default_var)) else None

        def _config_source(tool: dict, key_field: str) -> tuple[str, object]:
            """The configured key's name in a message, and its value after a ``$VAR`` reference."""
            value = tool.get(key_field)
            if isinstance(value, str) and value.strip().startswith("$"):
                name = value.strip()[1:]
                return name, os.environ.get(name)
            return f"{key_field} in config", value

        def _missing_key_reason(tool: dict, var: str, key_field: str, *, authoritative: bool) -> tuple[str, bool]:
            """Why no key reaches the provider, and whether a placeholder is the cause."""
            name, value = _config_source(tool, key_field)
            if authoritative and key_field in tool:
                if _is_placeholder(value):
                    return f"{name} still holds the .env.example placeholder", True
                if name == var:
                    return f"{var} not set", False
                return f"{name} is empty, and {var} is read only when {key_field} is omitted", False
            for source, candidate in ((name, value), (var, os.environ.get(var))):
                if _is_placeholder(candidate):
                    return f"{source} still holds the .env.example placeholder", True
            return f"{var} not set", False

        def _browserless_self_hosted(tool: dict) -> bool:
            base_url = str(tool.get("base_url") or "http://localhost:3032").lower()
            return "browserless.io" not in base_url

        def _delegated_backend_error(tool: dict) -> tuple[str, str] | None:
            if tool_name not in {"web_fetch", "web_capture"}:
                return None
            providers = {
                "browserless": ("Browserless", "http://localhost:3032"),
                "crawl4ai": ("Crawl4AI", "http://localhost:11235"),
                "firecrawl": ("Firecrawl", None),
                "fastcrw": ("fastCRW", "https://fastcrw.com/api"),
            }
            use = str(tool.get("use") or "")
            for provider, (provider_label, default_url) in providers.items():
                if not use.startswith(f"deerflow.community.{provider}."):
                    continue
                if tool_name == "web_capture" and provider != "browserless":
                    return None

                from deerflow.community.url_safety import validate_delegated_backend_url
                from deerflow.config.app_config import AppConfig

                # Resolve only backend settings: credential diagnostics below
                # still need the literal values and environment references.
                cfg = AppConfig.resolve_env_variables({key: tool[key] for key in ("base_url", "network_isolation_confirmed") if key in tool})
                base_url = cfg.get("base_url", default_url)
                if provider == "fastcrw" and cfg.get("base_url") is None:
                    base_url = os.environ.get("CRW_API_URL", default_url)
                if provider == "firecrawl" and base_url is None:
                    # The SDK uses its public cloud endpoint when unset.
                    return None
                confirmed = cfg.get("network_isolation_confirmed")
                confirmed = confirmed if isinstance(confirmed, bool) else isinstance(confirmed, str) and confirmed.strip().lower() in {"1", "true", "yes", "on"}
                error = validate_delegated_backend_url(base_url, network_isolation_confirmed=confirmed)
                return (provider_label, error) if error else None
            return None

        # Check every delegated backend before any provider's early success.
        # allow_private_addresses permits targets, not backend delegation.
        for tool in tool_entries:
            backend_error = _delegated_backend_error(tool)
            if backend_error:
                provider, error = backend_error
                return CheckResult(
                    label,
                    "warn",
                    f"{provider} backend: {error}",
                    fix="Configure an HTTP(S) backend URL; for a private or unverifiable backend, isolate its egress before setting network_isolation_confirmed: true. See backend/docs/CONFIGURATION.md#delegated-fetch-backend-isolation",
                )

        for tool in tool_entries:
            use = tool.get("use", "")
            for provider, detail in free_providers.get(tool_name, {}).items():
                if provider in use:
                    var, reads_config = free_provider_keys.get(provider, (None, False))
                    sources = [_config_source(tool, "api_key")] if reads_config else []
                    if var:
                        sources.append((var, os.environ.get(var)))
                    ignored = next((name for name, value in sources if _is_placeholder(value)), None)
                    if ignored:
                        detail = f"{detail}; {ignored} holds the .env.example placeholder and is ignored"
                    return CheckResult(label, "ok", detail)

        for tool in tool_entries:
            use = tool.get("use", "")
            for provider, var in key_providers.get(tool_name, {}).items():
                if provider in use:
                    key_field = key_fields.get(tool_name, {}).get(provider, "api_key")
                    authoritative = provider in authoritative_key_providers
                    # What the provider reads: an env-only provider never sees the field.
                    read = {name: value for name, value in tool.items() if name != key_field} if provider in env_only_key_providers else tool
                    key_status = _configured_key_detail(read, var, key_field=key_field, authoritative=authoritative)
                    if key_status:
                        status, detail = key_status
                        if status == "warn":
                            return CheckResult(
                                label,
                                "warn",
                                f"{provider} ({detail})",
                                fix=f"Move the {key_field} to .env as {var}=<your-key> and reference it as ${var}",
                            )
                        return CheckResult(label, "ok", f"{provider} ({detail})")
                    reason, placeholder = _missing_key_reason(read, var, key_field, authoritative=authoritative)
                    if not placeholder and provider == "browserless" and _browserless_self_hosted(tool):
                        return CheckResult(label, "ok", "browserless (self-hosted, token optional)")
                    return CheckResult(
                        label,
                        "warn",
                        f"{provider} configured but {reason}",
                        fix=f"Add {var}=<your-key> to .env, or run 'make setup'" if not (authoritative and key_field in read) else f"Set {key_field} to ${var} with the real token in .env, or remove {key_field} to use {var}",
                    )

        for tool in tool_entries:
            use = tool.get("use", "")
            split = _split_use_path(use)
            if split is None:
                return CheckResult(
                    label,
                    "fail",
                    f"invalid use path: {use}",
                    fix="Use a valid module:path provider from config.example.yaml",
                )
            module_name, attr_name = split
            try:
                module = import_module(module_name)
                getattr(module, attr_name)
            except Exception as exc:
                return CheckResult(
                    label,
                    "fail",
                    f"provider import failed: {use} ({exc})",
                    fix="Install the provider dependency or pick a valid provider in `make setup`",
                )

        return CheckResult(label, "ok")
    except Exception as exc:
        return CheckResult(label, "warn", str(exc))


def check_web_fetch(config_path: Path) -> CheckResult:
    return check_web_tool(config_path, tool_name="web_fetch", label="web fetch configured")


def check_web_capture(config_path: Path) -> CheckResult:
    return check_web_tool(config_path, tool_name="web_capture", label="web capture configured")


def check_image_search(config_path: Path) -> CheckResult:
    return check_web_tool(config_path, tool_name="image_search", label="image search configured")


# The tool names every fresh config ships with (config.example.yaml's tools
# section). Doctor warns when one goes missing so "the agent says it has no
# tools" is diagnosable; `make config-upgrade` backfills them.
CORE_TOOL_NAMES = (
    "web_search",
    "web_fetch",
    "image_search",
    "ls",
    "read_file",
    "glob",
    "grep",
    "write_file",
    "str_replace",
    "bash",
)


def check_core_tools(config_path: Path) -> CheckResult:
    """Warn when default tools are missing from config.yaml's tools list."""
    if not config_path.exists():
        return CheckResult("default toolset present", "skip")
    try:
        data = _load_yaml_file(config_path)
        tools = data.get("tools")
        if not isinstance(tools, list) or not tools:
            return CheckResult(
                "default toolset present",
                "fail",
                "no tools section — the agent has no web/file/bash tools",
                fix="Run 'make config-upgrade' to restore the default toolset",
            )
        names = {tool.get("name") for tool in tools if isinstance(tool, dict)}
        missing = [name for name in CORE_TOOL_NAMES if name not in names]
        if missing:
            return CheckResult(
                "default toolset present",
                "warn",
                f"missing: {', '.join(missing)}",
                fix="Run 'make config-upgrade' to backfill the default toolset",
            )
        return CheckResult("default toolset present", "ok", f"{len(tools)} tool(s)")
    except Exception as exc:
        return CheckResult("default toolset present", "warn", str(exc))


def check_frontend_env(project_root: Path) -> CheckResult:
    env_path = project_root / "frontend" / ".env"
    if env_path.exists():
        return CheckResult("frontend/.env found", "ok")
    return CheckResult(
        "frontend/.env found",
        "warn",
        fix="Run 'make setup' or copy frontend/.env.example to frontend/.env",
    )


def check_sandbox(config_path: Path) -> list[CheckResult]:
    if not config_path.exists():
        return [CheckResult("sandbox configured", "skip")]

    try:
        data = _load_yaml_file(config_path)
        sandbox = data.get("sandbox")
        if not isinstance(sandbox, dict):
            return [
                CheckResult(
                    "sandbox configured",
                    "fail",
                    "missing sandbox section",
                    fix="Run 'make setup' to choose an execution mode",
                )
            ]

        sandbox_use = sandbox.get("use", "")
        tools = data.get("tools") or []
        tool_names = {tool.get("name") for tool in tools if isinstance(tool, dict)}
        results: list[CheckResult] = []

        if "LocalSandboxProvider" in sandbox_use:
            results.append(CheckResult("sandbox configured", "ok", "Local sandbox"))
            # Fork: a configured bash tool alone decides. sandbox.allow_host_bash no
            # longer gives the local sandbox one, so it gets its own line below.
            if "bash" in tool_names:
                results.append(
                    CheckResult(
                        "bash compatibility",
                        "warn",
                        "local sandbox supports workspace file tools",
                        # Fork: the toggle that writes such a provider for you.
                        fix="Select an isolated sandbox provider to use Bash: run 'make sandbox-enable MODE=container'",
                    )
                )
            if sandbox.get("allow_host_bash"):
                results.append(
                    CheckResult(
                        "sandbox.allow_host_bash",
                        "warn",
                        "ignored: the local sandbox no longer runs commands on the host",
                        fix="Remove the key from config.yaml",
                    )
                )
        elif "AioSandboxProvider" in sandbox_use or sandbox_use == "aio":
            results.append(CheckResult("sandbox configured", "ok", "Container sandbox"))
            # Fork: the rule of deerflow.config.sandbox_config.external_mode_loses_files,
            # on the raw YAML (test_doctor.py runs one table through both).
            if sandbox.get("base_url") and not sandbox.get("provisioner_url") and sandbox.get("thread_data_mounts") is not True:
                results.append(
                    CheckResult(
                        "files reach the artifact panel",
                        "warn",
                        "external mode (sandbox.base_url): files the agent writes to /mnt/user-data stay inside that one shared container",
                        fix="Run 'make sandbox-enable' for one container per conversation, then restart the Gateway",
                    )
                )
            if "bash" not in tool_names:
                results.append(
                    CheckResult(
                        "bash tool present",
                        "warn",
                        "container sandbox without a bash tool — the agent cannot run commands (git, program runs)",
                        fix="Run 'make config-upgrade' to backfill the default toolset",
                    )
                )
            if not sandbox.get("provisioner_url") and not (shutil.which("docker") or shutil.which("container")):
                results.append(
                    CheckResult(
                        "container runtime available",
                        "warn",
                        "no Docker/Apple Container runtime detected",
                        fix="Install Docker Desktop / Apple Container, or switch to local sandbox",
                    )
                )
        elif sandbox_use:
            results.append(CheckResult("sandbox configured", "ok", sandbox_use))
        else:
            results.append(
                CheckResult(
                    "sandbox configured",
                    "fail",
                    "sandbox.use is empty",
                    fix="Run 'make setup' to choose an execution mode",
                )
            )
        return results
    except Exception as exc:
        return [CheckResult("sandbox configured", "fail", str(exc))]


def _ollama_installed_models(host: str) -> list[str] | None:
    """List model names the daemon has, or None when it is unreachable."""
    import json
    import urllib.error
    import urllib.request

    try:
        with urllib.request.urlopen(f"{host.rstrip('/')}/api/tags", timeout=2.0) as response:  # noqa: S310 - fixed daemon URL
            data = json.loads(response.read().decode("utf-8"))
    except (urllib.error.URLError, OSError, ValueError, TimeoutError):
        return None
    return [m.get("name", "") for m in data.get("models", []) if isinstance(m, dict)]


def check_ollama_readiness(config_path: Path, probe=_ollama_installed_models) -> list[CheckResult]:
    """Is the local-model half of a mixed local/cloud setup actually ready?

    `scripts/sync-ollama-models.py` computes a VRAM-aware context window per
    model and then stops at the config file — nothing verified that the daemon
    is up, that the models the config names are still pulled, or that anything
    keeps them resident between turns. Each of those fails at chat time as a
    slow or broken run with no obvious cause.

    Warn-only: a machine with the daemon deliberately stopped is not a broken
    install, and local models are optional in the first place.
    """
    if not config_path.exists():
        return [CheckResult("local models", "skip")]
    try:
        data = _load_yaml_file(config_path)
    except Exception as exc:
        return [CheckResult("local models", "warn", str(exc))]

    models = [m for m in (data.get("models") or []) if isinstance(m, dict)]
    local = [m for m in models if "ollama" in str(m.get("use") or "").lower()]
    if not local:
        return [CheckResult("local models", "skip", "no Ollama models configured")]

    host = str(local[0].get("base_url") or os.environ.get("OLLAMA_HOST") or "http://localhost:11434")
    installed = probe(host)
    if installed is None:
        return [
            CheckResult(
                "local model daemon",
                "warn",
                f"{host} unreachable — configured Ollama models will fail at chat time",
                fix="Start it with 'ollama serve' (or `systemctl --user start ollama`), or select a cloud model in the picker",
            )
        ]

    results = [CheckResult("local model daemon", "ok", f"{host}, {len(installed)} model(s) installed")]

    installed_set = set(installed)
    wanted = {str(m.get("model") or m.get("name")) for m in local}
    # An entry may name `qwen3:8b` while `ollama list` reports `qwen3:8b`; a bare
    # name also matches the daemon's implicit `:latest` tag.
    missing = sorted(name for name in wanted if name not in installed_set and f"{name}:latest" not in installed_set)
    if missing:
        results.append(
            CheckResult(
                "local models installed",
                "warn",
                f"configured but not pulled: {', '.join(missing)}",
                fix="\n".join(f"ollama pull {name}" for name in missing),
            )
        )
    else:
        results.append(CheckResult("local models installed", "ok", f"{len(wanted)} configured, all present"))

    keep_alive_values = {str(m.get("keep_alive")) for m in local if m.get("keep_alive") is not None}
    if keep_alive_values:
        results.append(CheckResult("local model keep_alive", "ok", ", ".join(sorted(keep_alive_values))))
    else:
        results.append(
            CheckResult(
                "local model keep_alive",
                "ok",
                "not set — Ollama unloads each model ~5 min after its last call, so subagent turns pay a cold start",
                fix="Set `ollama.keep_alive: 30m` in config.yaml and re-run a launch (the sync writes it into each entry)",
            )
        )

    results.append(_ollama_concurrency_result(data))
    return results


def _ollama_concurrency_result(data: Mapping[str, Any]) -> CheckResult:
    """How many chats a local model can actually answer at the same time.

    Ollama serves ``OLLAMA_NUM_PARALLEL`` requests per model concurrently and
    queues the rest, so on the default of 1 a second chat sits at "thinking"
    until the first one finishes — the concurrent-chat equivalent of the
    keep_alive cold start above. The daemon owns the real setting; config.yaml's
    ``ollama.num_parallel`` is what tells the model sync to divide each model's
    sized ``num_ctx`` across those slots (each slot allocates its own KV cache).
    Reported, never enforced: one slot is a perfectly reasonable choice on a
    small GPU.
    """
    section = data.get("ollama")
    raw = section.get("num_parallel") if isinstance(section, Mapping) else None
    try:
        slots = int(raw)
    except (TypeError, ValueError):
        slots = 0
    if slots > 1:
        return CheckResult(
            "local model concurrency",
            "ok",
            f"ollama.num_parallel={slots} — up to {slots} chats generate at once (the daemon must run with OLLAMA_NUM_PARALLEL={slots} to match)",
        )
    return CheckResult(
        "local model concurrency",
        "ok",
        "one request at a time — a second chat cannot start generating until the first one finishes",
        fix=(
            'Raise the daemon\'s slot count (sudo systemctl edit ollama -> [Service] Environment="OLLAMA_NUM_PARALLEL=2"), '
            "set `ollama.num_parallel: 2` in config.yaml to match, and re-run a launch so each model's num_ctx is resized for the extra KV cache"
        ),
    )


def check_local_card(config_path: Path, ask=None) -> list[CheckResult]:
    """What this machine cannot see by itself about the card behind the local models.

    Its memory, when Ollama runs on another PC: without the number every window
    and the subagent queue are sized blind. And whether a training holds it, when
    the operator named FrontalRobotomy's signal. Warn-only.
    """
    from urllib.parse import urlsplit

    from deerflow.config.ollama_config import effective_vram_gb, is_training_signal
    from deerflow.models.training_gate import ask_training_signal

    try:
        data = _load_yaml_file(config_path) if config_path.exists() else {}
    except Exception:
        return []  # check_ollama_readiness reports the file
    section = data.get("ollama") if isinstance(data.get("ollama"), Mapping) else {}
    results: list[CheckResult] = []

    local = [model for model in (data.get("models") or []) if isinstance(model, Mapping) and "ollama" in str(model.get("use") or "").lower()]
    if local:
        address = str(local[0].get("base_url") or os.environ.get("OLLAMA_HOST") or "http://localhost:11434")
        try:
            host = urlsplit(address if "://" in address else f"http://{address}").hostname or ""
        except ValueError:
            host = ""
        if host not in {"", "localhost", "127.0.0.1", "0.0.0.0", "::1", "host.docker.internal"} and effective_vram_gb(section.get("vram_gb")) is None:
            results.append(
                CheckResult(
                    "GPU memory of the Ollama PC",
                    "warn",
                    f"Ollama runs at {host}, and the memory of a card on another PC cannot be seen from here; context windows are sized without it",
                    fix="Set Local GPU memory in Settings -> Models, or `ollama.vram_gb: 24` in config.yaml (24 for a 24 GB card)",
                )
            )

    # The Gateway container sees the lock under another path (docker-compose.training-signal.yaml); this script runs beside the file.
    signal = str(os.environ.get("DEER_FLOW_TRAINING_LOCK") or os.environ.get("DEER_FLOW_TRAINING_SIGNAL") or section.get("training_signal") or "").strip()
    if not signal:
        return results
    fix = "Correct DEER_FLOW_TRAINING_LOCK or DEER_FLOW_TRAINING_SIGNAL in .env (docs/guide/training-signal.md)"
    if not is_training_signal(signal):
        results.append(CheckResult("training signal", "warn", "it is neither an absolute path nor an http(s) address, so local models do not wait for a training", fix=fix))
        return results
    try:
        holder = (ask or ask_training_signal)(signal)
    except Exception as exc:
        results.append(CheckResult("training signal", "warn", f"cannot be read ({type(exc).__name__}), so local models do not wait for a training", fix=fix))
    else:
        results.append(CheckResult("training signal", "ok", f"{holder}; calls to local models wait for it" if holder else "no training holds the card"))
    return results


def _comfyui_tools_enabled(data: Mapping[str, Any]) -> bool:
    tools = data.get("tools")
    if not isinstance(tools, list):
        return False
    return any(isinstance(tool, Mapping) and "deerflow.community.comfyui" in str(tool.get("use") or "") for tool in tools)


def _comfyui_probe(base_url: str) -> dict | None:
    """Read ComfyUI's /system_stats, or None when it is unreachable."""
    import json
    import urllib.error
    import urllib.request

    try:
        with urllib.request.urlopen(f"{base_url.rstrip('/')}/system_stats", timeout=2.0) as response:  # noqa: S310 - fixed service URL
            return json.loads(response.read().decode("utf-8"))
    except (urllib.error.URLError, OSError, ValueError, TimeoutError):
        return None


def _comfyui_autostart_decision() -> tuple[bool, str]:
    """Would a launch start the bundled ComfyUI here? Reuses the detector."""
    try:
        from detect_comfyui import autostart_decision  # noqa: PLC0415 - sibling script, resolved at call time

        return autostart_decision(env=os.environ)
    except Exception as exc:  # pragma: no cover - a broken import must not break doctor
        return (True, f"could not read the auto-start decision ({exc})")


def check_media_generation(config_path: Path, probe=_comfyui_probe, nvidia_used=None, autostart=None) -> list[CheckResult]:
    """Is local image/video generation ready, and is the GPU actually free?

    The second half is the one that matters day to day. A Gateway that died
    mid-generation leaves model weights resident, and nothing complains: the
    next local chat turn just runs several times slower because Ollama silently
    offloaded layers to system RAM. This surfaces that as a row instead.

    Warn-only. The tools ship **on**, so "unreachable" has to distinguish two
    cases or it cries wolf on every GPU-less laptop: a machine a launch would
    have provisioned (something is wrong — warn) versus one where auto-start is
    off or impossible (nothing is wrong — skip, and say what would change it).
    """
    if not config_path.exists():
        return [CheckResult("local media generation", "skip")]
    try:
        data = _load_yaml_file(config_path)
    except Exception as exc:
        return [CheckResult("local media generation", "warn", str(exc))]

    if not _comfyui_tools_enabled(data):
        return [CheckResult("local media generation", "skip", "ComfyUI media tools not enabled in config.yaml")]

    media = data.get("media") if isinstance(data.get("media"), Mapping) else {}
    comfy = media.get("comfyui") if isinstance(media.get("comfyui"), Mapping) else {}
    base_url = str(os.environ.get("DEER_FLOW_COMFYUI_BASE_URL") or comfy.get("base_url") or "http://localhost:8188")

    stats = probe(base_url)
    if stats is None:
        would_start, reason = (autostart or _comfyui_autostart_decision)()
        if not would_start:
            return [
                CheckResult(
                    "local media generation",
                    "skip",
                    f"{base_url} unreachable and no instance is auto-started here ({reason}) — the cloud image-generation skill still works",
                )
            ]
        return [
            CheckResult(
                "ComfyUI service",
                "warn",
                f"{base_url} unreachable — generate_image / generate_video will fail at chat time",
                fix="Start it with 'make comfy-up', or set media.comfyui.base_url / DEER_FLOW_COMFYUI_BASE_URL to an instance you already run",
            )
        ]

    results = [CheckResult("ComfyUI service", "ok", base_url)]
    results.append(_gpu_residency_result(stats, nvidia_used))
    return results


def _gpu_residency_result(stats: Mapping[str, Any], nvidia_used=None) -> CheckResult:
    """VRAM held while nothing is generating is the silent-degradation case."""
    devices = stats.get("devices") if isinstance(stats.get("devices"), list) else []
    torch_held_bytes = 0.0
    for device in devices:
        if isinstance(device, Mapping):
            torch_held_bytes += float(device.get("torch_vram_total") or 0)
    held_gb = torch_held_bytes / 1024**3

    if nvidia_used is None:

        def nvidia_used() -> float | None:
            output = _run(["nvidia-smi", "--query-gpu=memory.used", "--format=csv,noheader,nounits"])
            if not output:
                return None
            total = 0.0
            for line in output.splitlines():
                try:
                    total += float(line.strip())
                except ValueError:
                    continue
            return total

    used_mb = nvidia_used()
    if held_gb >= 0.5:
        return CheckResult(
            "GPU residency",
            "warn",
            f"ComfyUI is holding {held_gb:.1f} GiB while nothing is generating — a local chat model will offload layers to RAM and run several times slower",
            fix="The arbiter frees it on the next generation; to free it now: curl -X POST " + 'http://localhost:8188/free -d \'{"unload_models":true,"free_memory":true}\'',
        )
    if used_mb is not None and used_mb >= 1024:
        return CheckResult("GPU residency", "ok", f"ComfyUI holds nothing; {used_mb:.0f} MiB in use by other processes (local models, desktop)")
    return CheckResult("GPU residency", "ok", "card is free")


UNKNOWN_HOST = "no such host"


def _voice_probe(url: str) -> str | None:
    """Why nothing useful answers at ``url``, or None when something does.

    A 404 counts as an answer: whisper.cpp's server has no list of models.
    """
    import socket
    import urllib.error
    import urllib.request

    try:
        with urllib.request.urlopen(url, timeout=3.0):  # noqa: S310 - the operator's own service
            return None
    except urllib.error.HTTPError as exc:
        return f"HTTP {exc.code}" if exc.code >= 500 else None
    except urllib.error.URLError as exc:
        return UNKNOWN_HOST if isinstance(exc.reason, socket.gaierror) else str(exc.reason)
    except (OSError, ValueError) as exc:
        return str(exc) or type(exc).__name__


def check_voice_services(config_path: Path, probe=_voice_probe) -> list[CheckResult]:
    """Do the services behind dictation (`voice.stt`) and read-aloud (`voice.tts`) answer?

    Warn-only: both are optional, and both show their own error on a click.
    """
    from urllib.parse import urlsplit, urlunsplit

    try:
        data = _load_yaml_file(config_path) if config_path.exists() else {}
    except Exception as exc:
        return [CheckResult("voice services", "warn", str(exc))]
    voice = data.get("voice") if isinstance(data.get("voice"), Mapping) else {}
    stt = voice.get("stt") if isinstance(voice.get("stt"), Mapping) else {}
    tts = voice.get("tts") if isinstance(voice.get("tts"), Mapping) else {}
    stt_url = (os.environ.get("DEER_FLOW_STT_BASE_URL") or stt.get("base_url") or "http://localhost:8000") if stt.get("enabled") is True else ""
    tts_url = os.environ.get("DEER_FLOW_TTS_BASE_URL") or tts.get("base_url") or ""

    results: list[CheckResult] = []
    for label, address, unset in (
        ("dictation service", stt_url, "voice.stt.enabled is not true; on-device dictation needs no service"),
        ("read-aloud service", tts_url, "voice.tts.base_url is not set"),
    ):
        address = str(address).strip().rstrip("/").removesuffix("/v1")
        if not address:
            results.append(CheckResult(label, "skip", unset))
            continue
        try:
            parts = urlsplit(address)
            host = parts.hostname or ""
        except ValueError:
            results.append(CheckResult(label, "warn", "the address is not a web address"))
            continue
        shown = urlunsplit(parts._replace(netloc=parts.netloc.rpartition("@")[2]))
        problem = probe(f"{address}/v1/models")
        if problem is None:
            results.append(CheckResult(label, "ok", shown))
        elif problem == UNKNOWN_HOST and "." not in host:
            results.append(
                CheckResult(
                    label,
                    "skip",
                    f"{shown} looks like a container's name, which only the Gateway container can look up",
                    fix=f"Check it from there: docker exec deer-flow-gateway curl -sS {shown}/v1/models",
                )
            )
        else:
            results.append(CheckResult(label, "warn", f"{shown} is not reachable: {problem}", fix="Start the service, or correct its address (docs/guide/read-aloud.md, config.yaml section voice)"))
    return results


def check_deployment_exposure(project_root: Path, env: Mapping[str, str] | None = None) -> list[CheckResult]:
    """Report the *effective* network exposure of each entry surface (fork feature).

    Passwordless + multi-user-mode-off + a non-loopback bind is this fork's happy
    path and its worst case at the same time. Each setting is individually
    defensible and separately documented; nothing computed the combination, which
    is the only thing that decides who can reach the instance and as whom.

    Diagnosis only: no default changes, and the result is never a ``fail`` — the
    loopback-only default is correct and must not nag, and a deliberately exposed
    home lab must not make ``make doctor`` exit non-zero.
    """
    results: list[CheckResult] = []
    for surface, label in (("docker", "make up"), ("local", "make dev")):
        try:
            result = exposure_module.assess_project(project_root, surface=surface, env=env)
        except Exception as exc:
            results.append(CheckResult(f"network exposure ({label})", "warn", str(exc)))
            continue

        # CheckResult.print already prefixes every fix line with an arrow, so the
        # per-factor fix is indented plainly rather than carrying a second one.
        fix_lines: list[str] = []
        for factor in result.factors:
            if not factor.contributes:
                continue
            fix_lines.append(factor.detail)
            if factor.fix:
                fix_lines.append(f"  {factor.fix}")
        detail = f"{result.tier} — {result.headline}"
        results.append(CheckResult(f"network exposure ({label})", result.status, detail, fix="\n".join(fix_lines) or None))
    return results


def check_env_file(project_root: Path) -> CheckResult:
    env_path = project_root / ".env"
    if env_path.exists():
        return CheckResult(".env found", "ok")
    return CheckResult(
        ".env found",
        "warn",
        fix="Run 'make setup' or copy .env.example to .env",
    )


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------


def main() -> int:
    # Keep reporting usable on terminals and pipes with legacy encodings.
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")

    project_root = Path(__file__).resolve().parents[1]

    # The support bundle resolves the launcher view and hands it over whole
    # (`DEER_FLOW_LAUNCHER_VIEW_RESOLVED`): the selectors and the selected env
    # file are already expanded against the checkout the launcher saw, and the
    # runtime root is the one the bundle defaulted. Re-reading `.env` here would
    # re-expand `${DEER_FLOW_PROJECT_ROOT:-profile}` against that default and
    # name a different config file than the archive. Trust the handover.
    launcher_resolved = os.environ.get("DEER_FLOW_LAUNCHER_VIEW_RESOLVED") == "1"

    # Load .env early so key checks work
    try:
        from dotenv import load_dotenv

        env_path = project_root / ".env"
        if launcher_resolved:
            # Only the non-selector credentials still come from the checkout
            # `.env`; a real key check reads them after this load.
            if env_path.exists():
                load_dotenv(env_path, override=False)
        elif env_path.exists():
            # `make dev` (scripts/serve.sh) sources .env over the shell, so
            # for the variables that choose the config file, .env wins. Expand
            # them the way the launcher and the Gateway do, not the raw text
            # python-dotenv keeps; otherwise the doctor names a file that does
            # not exist. Resolve them against the inherited environment: the
            # `load_dotenv` below would otherwise let a later `.env` assignment
            # fill a reference the launcher left at its default.
            launcher_values = _launcher_dotenv_values(env_path, project_root, dict(os.environ))
            load_dotenv(env_path, override=False)
            for name in CONFIG_LOCATION_ENV_VARS:
                value = launcher_values.get(name)
                if value is not None:
                    os.environ[name] = value
    except ImportError:
        pass

    # serve.sh then replaces an unset or empty runtime root with the
    # checkout, so config resolution and the loadable check see what the
    # Gateway sees. A relative runtime root is resolved from the Gateway's
    # working directory, `backend/`; leaving it relative would resolve it from
    # whatever directory ran the doctor instead.
    if not os.environ.get("DEER_FLOW_PROJECT_ROOT"):
        os.environ["DEER_FLOW_PROJECT_ROOT"] = str(project_root)
    elif not Path(os.environ["DEER_FLOW_PROJECT_ROOT"]).is_absolute():
        os.environ["DEER_FLOW_PROJECT_ROOT"] = str(project_root / "backend" / os.environ["DEER_FLOW_PROJECT_ROOT"])
    config_path, config_failure = resolve_config_path()

    print()
    print(bold("DeerFlow Health Check"))
    print("═" * 40)

    sections: list[tuple[str, list[CheckResult]]] = []

    # ── System Requirements ────────────────────────────────────────────────────
    sys_checks = [
        check_python(),
        check_node(),
        check_pnpm(),
        check_uv(),
        check_nginx(),
    ]
    sections.append(("System Requirements", sys_checks))

    # ── Configuration ─────────────────────────────────────────────────────────
    cfg_checks: list[CheckResult] = [
        check_env_file(project_root),
        check_frontend_env(project_root),
        config_failure or check_config_exists(config_path),
        check_config_duplicate_keys(config_path),
        check_config_version(config_path, project_root),
        check_config_loadable(config_path),
        check_run_events_durable(config_path),
        check_memory_backend_config(config_path),
        check_models_configured(config_path),
        check_model_pricing(config_path),
        check_spend_budget(config_path),
        check_core_tools(config_path),
        *check_env_placeholders(config_path),
        *check_config_unknown_keys(config_path),
    ]
    sections.append(("Configuration", cfg_checks))

    # ── LLM Provider ──────────────────────────────────────────────────────────
    llm_checks: list[CheckResult] = [
        *check_llm_api_key(config_path),
        *check_llm_auth(config_path),
        *check_llm_package(config_path),
    ]
    sections.append(("LLM Provider", llm_checks))

    # ── Web Capabilities ─────────────────────────────────────────────────────
    search_checks = [
        check_web_search(config_path),
        check_web_fetch(config_path),
        check_web_capture(config_path),
        check_image_search(config_path),
    ]
    sections.append(("Web Capabilities", search_checks))

    # ── Sandbox ──────────────────────────────────────────────────────────────
    sandbox_checks = check_sandbox(config_path)
    sections.append(("Sandbox", sandbox_checks))

    # ── Local models ─────────────────────────────────────────────────────────
    sections.append(("Local Models", [*check_ollama_readiness(config_path), *check_local_card(config_path)]))

    # ── Local media generation ───────────────────────────────────────────────
    sections.append(("Local Media", check_media_generation(config_path)))

    # ── Voice ────────────────────────────────────────────────────────────────
    sections.append(("Voice", check_voice_services(config_path)))

    # ── Deployment exposure ──────────────────────────────────────────────────
    sections.append(("Deployment", check_deployment_exposure(project_root)))

    # ── Render ────────────────────────────────────────────────────────────────
    total_fails = 0
    total_warns = 0

    for section_title, checks in sections:
        print()
        print(bold(section_title))
        for cr in checks:
            cr.print()
            if cr.status == "fail":
                total_fails += 1
            elif cr.status == "warn":
                total_warns += 1

    # ── Summary ───────────────────────────────────────────────────────────────
    print()
    print("═" * 40)
    if total_fails == 0 and total_warns == 0:
        print(f"Status: {green('Ready')}")
        print(f"Run {cyan('make dev')} to start DeerFlow")
    elif total_fails == 0:
        print(f"Status: {yellow(f'Ready ({total_warns} warning(s))')}")
        print(f"Run {cyan('make dev')} to start DeerFlow")
    else:
        print(f"Status: {red(f'{total_fails} error(s), {total_warns} warning(s)')}")
        print("Fix the errors above, then run 'make doctor' again.")

    print()
    return 0 if total_fails == 0 else 1


if __name__ == "__main__":
    # Parsed here rather than inside main(): the unit tests call main() in-process
    # under pytest, whose argv must not reach argparse.
    parser = argparse.ArgumentParser(
        prog="python scripts/doctor.py",
        description=("DeerFlow Health Check (make doctor): checks system requirements, configuration, LLM provider, and optional components, then prints an actionable report."),
    )
    parser.parse_args()
    sys.exit(main())
