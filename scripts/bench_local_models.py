#!/usr/bin/env python3
"""Measure how fast each configured local model answers on this machine (fork feature).

Which local model gets the ordinary work depends on its speed as much as on its
quality, and the installed set changes often. This asks Ollama itself, with fixed
prompts, one model at a time, and keeps the figures so that the next run can say
what changed.

It measures every ``ChatOllama`` entry of config.yaml with the window the entry
asks for:

- load: seconds until the model is in memory, from an empty request;
- first token: seconds from sending a prompt to the first piece of the answer,
  thinking included, for a one-line prompt and for a long one. An agent request
  starts with thousands of fixed tokens, so the long one is what a chat feels like;
- tokens/s: how fast the answer is written, by Ollama's own counters;
- prompt tokens/s: how fast the long prompt is read;
- GPU: the share of the model that is on the graphics card. Anything below 100%
  explains a slow model.

A turn starts with nothing in memory and ends with the model unloaded, so the
first chat afterwards starts cold. A chat or a background job can still load a model
in the middle of a turn: that row says so, and its figures do not count. Draft-model
(MTP) decoding is not looked at: on 2026-12-31 it was confirmed for Ollama's Apple
runner only.

The rows go to ``local-model-speed.jsonl`` in the DeerFlow home, next to the
runtime settings, and not into docs/: an install that updates itself every night
must not have changes in tracked files.

Usage:
    make bench-local-models [MODEL="qwen3:8b gemma4:27b"] [DRY_RUN=1]
    bash scripts/backend-python.sh scripts/bench_local_models.py [--model NAME]...
        [--dry-run] [--json] [--no-save] [--log PATH] [--config PATH]

Exit codes: 0 when the figures of at least one model count, 1 when none do, 130
when it was interrupted. What was measured before that is kept.
"""

from __future__ import annotations

import argparse
import http.client
import importlib.util
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
LOG_NAME = "local-model-speed.jsonl"

# The longest one request may take. A model that is mostly on the CPU can need
# minutes to read the long prompt.
REQUEST_TIMEOUT_S = 600.0
UNLOAD_TIMEOUT_S = 15.0
# Ollama reports a loading time with every answer, a fraction of a second for a
# model that is in memory. From here on the model was loaded again.
LOADED_AGAIN_S = 1.0
# Longer than the pause between two requests, so nothing unloads in between.
KEEP_ALIVE = "5m"
# Options of an entry that decide how the model is placed and run. The sampling
# options are fixed below instead, so that two runs are comparable.
PLACEMENT_OPTIONS = ("num_ctx", "num_gpu", "num_thread")
SAMPLING = {"temperature": 0, "seed": 1}

SHORT_PROMPT = "Explain in a few paragraphs how a bicycle stays upright while it is moving."
SHORT_ANSWER_TOKENS = 200
# About 6,000 tokens, and never more than about half of the window.
LONG_PROMPT_CHARS = 20_000
LONG_PROMPT_CHARS_PER_WINDOW_TOKEN = 1.5
# Enough for the first visible token, also where hidden markers come before it.
LONG_ANSWER_TOKENS = 32


# No connection, a timeout, a connection that broke off, a reply that is not JSON.
_BROKEN_REPLY = (OSError, http.client.HTTPException, ValueError)


class DaemonError(Exception):
    """A request to Ollama that did not give a usable answer, in its own words."""


@dataclass(frozen=True)
class LocalModel:
    tag: str
    host: str
    options: dict = field(default_factory=dict)
    think: bool | str | None = None
    size_bytes: int | None = None


def _load_script(filename: str):
    """Load a sibling script by path: its name may not be importable."""
    spec = importlib.util.spec_from_file_location(f"_bench_{Path(filename).stem.replace('-', '_')}", Path(__file__).resolve().parent / filename)
    module = importlib.util.module_from_spec(spec)
    # Registered before it runs, or a @dataclass in it could not find its module.
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


ollama_sync = _load_script("sync-ollama-models.py")


# ── What to measure ───────────────────────────────────────────────────────────


def gateway_config_path() -> Path | None:
    """The config.yaml the Gateway loads; its .env is read into the environment on the way."""
    config_upgrade = _load_script("config_upgrade.py")
    previous = os.getcwd()
    # Relative paths in the environment count from where the Gateway runs.
    os.chdir(REPO_ROOT / "backend")
    try:
        return config_upgrade.resolve_config_path(REPO_ROOT)
    finally:
        os.chdir(previous)


def host_side_url(base_url: str | None) -> str:
    """The address of an entry's daemon, as seen from the host this runs on.

    The entries of a Docker install name the host the way a container sees it.
    """
    url = base_url or os.environ.get("OLLAMA_HOST") or ollama_sync.DEFAULT_HOST
    if url.startswith("$"):
        url = os.environ.get(url[1:], url)
    url = ollama_sync.normalize_host(url)
    parsed = urllib.parse.urlsplit(url)
    if (parsed.hostname or "").lower() != ollama_sync.DOCKER_HOST_ALIAS:
        return url
    netloc = "localhost" + (f":{parsed.port}" if parsed.port else "")
    return urllib.parse.urlunsplit((parsed.scheme, netloc, parsed.path, parsed.query, ""))


def full_tag(name: str) -> str:
    """``qwen3`` is ``qwen3:latest`` to the daemon."""
    return name if ":" in name.rsplit("/", 1)[-1] else f"{name}:latest"


def configured_models(config: dict, wanted: list[str]) -> list[LocalModel]:
    """The Ollama entries of *config*, one per daemon and model, limited to *wanted* when given."""
    found: dict[tuple[str, str], LocalModel] = {}
    for entry in config.get("models") or []:
        if not isinstance(entry, dict) or not str(entry.get("use", "")).endswith("ChatOllama") or not entry.get("model"):
            continue
        tag = full_tag(str(entry["model"]))
        if wanted and not {str(entry.get("name")), str(entry["model"]), tag} & set(wanted):
            continue
        reasoning = entry.get("reasoning")
        model = LocalModel(
            tag=tag,
            host=host_side_url(entry.get("base_url")),
            options={key: entry[key] for key in PLACEMENT_OPTIONS if entry.get(key) is not None},
            think=reasoning if isinstance(reasoning, (bool, str)) else None,
        )
        found.setdefault((model.host, model.tag), model)
    return list(found.values())


# ── Talking to the daemon ─────────────────────────────────────────────────────


def _open(url: str, payload: dict | None = None, timeout: float = REQUEST_TIMEOUT_S):
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    request = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json"})
    try:
        return urllib.request.urlopen(request, timeout=timeout)  # noqa: S310 - the daemon the config names
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        try:
            message = json.loads(body)["error"]
        except (ValueError, KeyError, TypeError):
            message = body.strip()[:200]
        raise DaemonError(f"HTTP {exc.code}: {message}") from exc
    except _BROKEN_REPLY as exc:
        raise DaemonError(str(getattr(exc, "reason", exc))) from exc


def _json(url: str, payload: dict | None = None, timeout: float = REQUEST_TIMEOUT_S) -> dict:
    try:
        with _open(url, payload, timeout) as response:
            data = json.loads(response.read())
    except _BROKEN_REPLY as exc:
        raise DaemonError(str(exc)) from exc
    return data if isinstance(data, dict) else {}


def loaded_models(host: str) -> dict[str, dict]:
    """What the daemon holds in memory right now, by tag."""
    running = _json(f"{host}/api/ps", timeout=UNLOAD_TIMEOUT_S).get("models") or []
    return {str(item.get("name") or item.get("model")): item for item in running}


def ollama_version(host: str) -> str:
    """Only a label beside the figures, so a daemon that does not say it is measured too."""
    try:
        return str(_json(f"{host}/api/version", timeout=UNLOAD_TIMEOUT_S).get("version") or "unknown")
    except DaemonError:
        return "unknown"


def unload(host: str, tag: str) -> None:
    """Take a model out of memory and wait until it is gone.

    Never raises: a model that stays is named here and in the row it disturbs.
    """
    try:
        _json(f"{host}/api/generate", {"model": tag, "prompt": "", "stream": False, "keep_alive": 0}, UNLOAD_TIMEOUT_S)
        deadline = time.monotonic() + UNLOAD_TIMEOUT_S
        while tag in loaded_models(host):
            if time.monotonic() >= deadline:
                print(f"{tag} is still in memory {UNLOAD_TIMEOUT_S:.0f} seconds after it was told to leave.", file=sys.stderr)
                return
            time.sleep(0.2)
    except DaemonError as exc:
        print(f"{tag} could not be unloaded: {exc}", file=sys.stderr)


def _chat(model: LocalModel, prompt: str, answer_tokens: int) -> tuple[float | None, dict]:
    """Send one prompt; return the seconds to the first token and the closing counters."""
    payload = {
        "model": model.tag,
        "messages": [{"role": "user", "content": prompt}],
        "stream": True,
        "keep_alive": KEEP_ALIVE,
        "options": {**model.options, **SAMPLING, "num_predict": answer_tokens},
    }
    if model.think is not None:
        payload["think"] = model.think
    first_token_s = None
    started = time.monotonic()
    try:
        with _open(f"{model.host}/api/chat", payload) as response:
            for line in response:
                elapsed = time.monotonic() - started
                if elapsed > REQUEST_TIMEOUT_S:
                    raise DaemonError(f"no complete answer within {REQUEST_TIMEOUT_S:.0f} seconds")
                if not line.strip():
                    continue
                chunk = json.loads(line)
                if chunk.get("error"):
                    raise DaemonError(str(chunk["error"]))
                message = chunk.get("message") or {}
                if first_token_s is None and (message.get("thinking") or message.get("content") or message.get("tool_calls")):
                    first_token_s = elapsed
                if chunk.get("done"):
                    return first_token_s, chunk
    except _BROKEN_REPLY as exc:
        raise DaemonError(str(exc)) from exc
    raise DaemonError("the answer broke off")


# ── Measuring ─────────────────────────────────────────────────────────────────


def long_prompt(num_ctx: int | None) -> str:
    """The same long text on every run, cut for a model with a small window."""
    limit = min(LONG_PROMPT_CHARS, int((num_ctx or 4_096) * LONG_PROMPT_CHARS_PER_WINDOW_TOKEN))
    goods = ("cedar planks", "copper wire", "dried beans", "window glass", "wool blankets", "lamp oil", "roof tiles")
    lines = ["These are the entries of a warehouse book."]
    length = len(lines[0])
    number = 0
    while length < limit:
        number += 1
        lines.append(f"Entry {number}: depot {number * 7 % 23 + 1} received {number * 37 % 410 + 12} crates of {goods[number % len(goods)]} on day {number * 11 % 365 + 1}.")
        length += len(lines[-1]) + 1
    lines.append("Which depot received the most crates? Explain how you found it.")
    return "\n".join(lines)


def _per_second(count, nanoseconds) -> float | None:
    return round(count / (nanoseconds / 1e9), 1) if count and nanoseconds else None


def _seconds(value: float | None) -> float | None:
    return None if value is None else round(value, 2)


def measure(model: LocalModel) -> tuple[dict, str | None]:
    """Load *model* alone and ask it both prompts.

    Returns the figures, and what disturbed the turn when they do not count.
    """
    # Whatever was loaded since the last turn would disturb every turn from here on.
    for tag in sorted(loaded_models(model.host)):
        unload(model.host, tag)
    started = time.monotonic()
    # The reply to a load request has no duration of its own, so the clock here counts.
    _json(f"{model.host}/api/generate", {"model": model.tag, "prompt": "", "stream": False, "keep_alive": KEEP_ALIVE, "options": model.options})
    load_s = time.monotonic() - started
    loaded = loaded_models(model.host)
    held = loaded.get(model.tag) or {}
    first_short_s, short = _chat(model, SHORT_PROMPT, SHORT_ANSWER_TOKENS)
    first_long_s, long = _chat(model, long_prompt(model.options.get("num_ctx")), LONG_ANSWER_TOKENS)
    figures = {
        "gpu_share": round(held["size_vram"] / held["size"], 2) if held.get("size") and held.get("size_vram") is not None else None,
        "load_s": _seconds(load_s),
        "first_token_s": _seconds(first_short_s),
        "first_token_long_s": _seconds(first_long_s),
        "tokens_per_s": _per_second(short.get("eval_count"), short.get("eval_duration")),
        "prompt_tokens_per_s": _per_second(long.get("prompt_eval_count"), long.get("prompt_eval_duration")),
        "long_prompt_tokens": long.get("prompt_eval_count"),
    }
    disturbances = []
    if others := sorted({*loaded, *loaded_models(model.host)} - {model.tag}):
        disturbances.append(f"measured beside {', '.join(others)}")
    if max(answer.get("load_duration") or 0 for answer in (short, long)) >= LOADED_AGAIN_S * 1e9:
        disturbances.append("the model was loaded again in between")
    return figures, " and ".join(disturbances) or None


# ── The log and the comparison ────────────────────────────────────────────────


def default_log_path() -> Path:
    return ollama_sync.default_runtime_settings_path().parent / LOG_NAME


def read_log(path: Path) -> list[dict]:
    """The stored rows. A line that cannot be read is left out, and a missing log is an empty one."""
    try:
        lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    except FileNotFoundError:
        return []
    except OSError as exc:
        print(f"The earlier figures could not be read: {exc}", file=sys.stderr)
        return []
    rows = []
    for line in lines:
        try:
            row = json.loads(line)
        except ValueError:
            continue
        if isinstance(row, dict) and row.get("model"):
            rows.append(row)
    return rows


def append_log(path: Path, row: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a", encoding="utf-8") as log:
        log.write(json.dumps(row) + "\n")


def last_row(rows: list[dict], row: dict) -> dict | None:
    """The newest stored row of the same model on the same daemon, one with the same window first."""
    same = [old for old in rows if (old.get("model"), old.get("host")) == (row["model"], row["host"])]
    same_window = [old for old in same if old.get("num_ctx") == row["num_ctx"]]
    return (same_window or same or [None])[-1]


def describe_change(row: dict, old: dict | None) -> str:
    """What changed since *old*, and what else was different then."""
    if old is None:
        return "first measurement"
    changes = []
    for label, key in (("tokens/s", "tokens_per_s"), ("first token (long prompt)", "first_token_long_s")):
        now, then = row.get(key), old.get(key)
        if isinstance(now, (int, float)) and isinstance(then, (int, float)) and then > 0:
            changes.append(f"{label} {(now / then - 1) * 100:+.0f}%")
    text = (", ".join(changes) or "no figure to compare") + f" since {str(old.get('date'))[:10]}"
    differences = [f"{label} was {old.get(key)}" for label, key in (("num_ctx", "num_ctx"), ("Ollama", "ollama_version")) if old.get(key) != row.get(key)]
    if old.get("size_bytes") != row.get("size_bytes"):
        differences.append("the model file was another one")
    return text + (f" ({', '.join(differences)})" if differences else "")


def _last_column(row: dict) -> str:
    if row.get("error"):
        return f"failed: {row['error']}"
    if row.get("disturbed"):
        return f"does not count: {row['disturbed']}"
    return row["change"]


def render_table(rows: list[dict]) -> str:
    """One line per model. The last column says what changed, or why a row does not count."""
    table = [("model", "GPU", "load s", "first token s", "(long prompt)", "tokens/s", "prompt tokens/s", "change")]
    for row in rows:
        share = row.get("gpu_share")
        figures = [row.get(key) for key in ("load_s", "first_token_s", "first_token_long_s", "tokens_per_s", "prompt_tokens_per_s")]
        cells = ["-" if share is None else f"{share:.0%}", *("-" if figure is None else str(figure) for figure in figures)]
        table.append((row["model"], *cells, _last_column(row)))
    widths = [max(len(line[column]) for line in table) for column in range(len(table[0]))]
    return "\n".join("  ".join([line[0].ljust(widths[0]), *(cell.rjust(width) for cell, width in zip(line[1:-1], widths[1:-1])), line[-1]]) for line in table)


# ── The command ───────────────────────────────────────────────────────────────


def _look_at(host: str) -> tuple[dict[str, int | None], list[str]]:
    """The models a daemon holds on disk, with their sizes, and those it has in memory."""
    tags = ollama_sync.fetch_tags(host, timeout=UNLOAD_TIMEOUT_S)
    if tags is None:
        raise DaemonError(f"no Ollama answers at {host}")
    try:
        in_memory = sorted(loaded_models(host))
    except DaemonError as exc:
        # Without this nobody can tell whether a model is measured alone.
        raise DaemonError(f"the Ollama at {host} does not say what is in memory ({exc})") from exc
    return {full_tag(item["name"]): item["size"] for item in tags}, in_memory


def _find_installed(models: list[LocalModel], skipped: list[str]) -> tuple[list[LocalModel], dict[str, list[str]]]:
    """Keep the models their daemon holds; return them with what each daemon has in memory.

    A daemon that cannot be used costs its own models and no others.
    """
    installed: dict[str, dict[str, int | None]] = {}
    in_memory: dict[str, list[str]] = {}
    unusable: dict[str, str] = {}
    present = []
    for model in models:
        if model.host not in installed and model.host not in unusable:
            try:
                installed[model.host], in_memory[model.host] = _look_at(model.host)
            except DaemonError as exc:
                unusable[model.host] = str(exc)
        if model.host in unusable:
            skipped.append(f"{model.tag}: {unusable[model.host]}")
        elif model.tag not in installed[model.host]:
            skipped.append(f"{model.tag}: not installed (ollama pull {model.tag})")
        elif model.tag.endswith(("-cloud", ":cloud")):
            skipped.append(f"{model.tag}: runs in Ollama's cloud, not on this machine")
        else:
            present.append(LocalModel(model.tag, model.host, model.options, model.think, installed[model.host][model.tag]))
    return present, in_memory


def _parse_args(argv: list[str] | None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--model", action="append", default=[], metavar="NAME", help="measure only this model; repeat it for several")
    parser.add_argument("--dry-run", action="store_true", help="list what would be measured and load nothing")
    parser.add_argument("--json", action="store_true", help="print the result as JSON instead of a table")
    parser.add_argument("--no-save", action="store_true", help="compare with the last run but store nothing")
    parser.add_argument("--log", type=Path, default=None, help=f"where the figures are kept, as a full path (default: {LOG_NAME} in the DeerFlow home)")
    parser.add_argument("--config", type=Path, default=None, help="the config.yaml to read, as a full path (default: the one the Gateway loads; only then is .env read)")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = _parse_args(argv)
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(errors="replace")
    import yaml

    try:
        config_path = args.config or gateway_config_path()
        if config_path is None:
            raise ValueError("there is no config.yaml yet; run make config")
        config = yaml.safe_load(config_path.read_text(encoding="utf-8-sig")) or {}
    except (OSError, ValueError, yaml.YAMLError) as exc:
        print(f"The configuration could not be read: {exc}", file=sys.stderr)
        return 1

    skipped = [f"{name}: config.yaml has no Ollama entry of this name" for name in args.model if not configured_models(config, [name])]
    models, in_memory = _find_installed(configured_models(config, args.model), skipped)
    versions = {host: ollama_version(host) for host in in_memory}
    for host, version in versions.items():
        print(f"Ollama {version} at {host}", file=sys.stderr)
    for note in skipped:
        print(f"Skipped {note}", file=sys.stderr)
    if not models:
        print("There is no local model to measure.", file=sys.stderr)
        return 1
    log_path = args.log or default_log_path()

    for host, tags in in_memory.items():
        if tags:
            print(f"In memory at {host}: {', '.join(tags)}. If a chat is using it now, the figures will be wrong.", file=sys.stderr)
    if args.dry_run:
        for model in models:
            print(f"{model.tag} at {model.host}, num_ctx {model.options.get('num_ctx', 'left to Ollama')}")
        print(f"{len(models)} model(s) would be measured. Nothing was loaded.", file=sys.stderr)
        return 0
    print("Every model is loaded and unloaded in turn, so the first chat afterwards starts cold.", file=sys.stderr)
    # On every daemon before the first turn, because two of them can share one card.
    for host, tags in in_memory.items():
        for tag in tags:
            unload(host, tag)

    earlier = read_log(log_path)
    saving = not args.no_save
    rows: list[dict] = []
    interrupted = False
    try:
        for position, model in enumerate(models, start=1):
            print(f"[{position}/{len(models)}] {model.tag}", file=sys.stderr)
            row = {
                "date": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "model": model.tag,
                "host": model.host,
                "num_ctx": model.options.get("num_ctx"),
                "size_bytes": model.size_bytes,
                "ollama_version": versions[model.host],
            }
            try:
                figures, disturbed = measure(model)
            except DaemonError as exc:
                rows.append({**row, "error": str(exc)})
                continue
            finally:
                unload(model.host, model.tag)
            row.update(figures)
            if disturbed:
                rows.append({**row, "disturbed": disturbed})
                continue
            if saving:
                try:
                    append_log(log_path, row)
                except OSError as exc:
                    saving = False
                    print(f"The figures are not kept: {exc}. Another place can be given with --log.", file=sys.stderr)
            rows.append({**row, "change": describe_change(row, last_row(earlier, row))})
    except KeyboardInterrupt:
        interrupted = True
        print("Interrupted.", file=sys.stderr)

    if args.json:
        print(json.dumps({"rows": rows, "skipped": skipped, "log": str(log_path) if saving else None}, indent=2))
    elif rows:
        print(render_table(rows))
    measured = [row for row in rows if "change" in row]
    if saving and measured:
        print(f"Kept in {log_path}", file=sys.stderr)
    if interrupted:
        return 130
    return 0 if measured else 1


if __name__ == "__main__":
    sys.exit(main())
