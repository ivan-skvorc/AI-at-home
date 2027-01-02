"""The local Ollama daemon as Settings → Models uses it: list, download, delete (fork feature).

With login off every device that reaches the server is an admin, so what an admin
may do here is bounded rather than trusted. The limits stand in the ``ollama:``
section of config.yaml, which no API writes:

* a name is taken apart and put together again from checked parts
  (:func:`parse_model_name`), and its registry has to be on the operator's list;
* a model over ``pull_max_gb`` is refused from its manifest, and a download that
  grows past it is stopped, because a registry can be wrong about a size or silent;
* one download runs at a time.

The Gateway talks to two places only: the daemon the model entries already use,
and ``https://<registry from the list>/v2/<checked name>``. The daemon does the
download, on whichever machine it runs, so no weights pass through here.

The state of a download is kept in memory, per Gateway process, on purpose: a
restart ends the download, and Ollama goes on where it stopped when the same model
is downloaded again. Keep one worker (GATEWAY_WORKERS) when this is used.
"""

from __future__ import annotations

import asyncio
import importlib.util
import json
import logging
import os
import re
from collections.abc import AsyncIterator
from contextlib import aclosing, asynccontextmanager
from dataclasses import dataclass, replace
from pathlib import Path
from typing import Any, Literal

import httpx
import yaml

from deerflow.config import get_app_config
from deerflow.config.app_config import AppConfig
from deerflow.config.ollama_config import DEFAULT_REGISTRY, last_daemon_address, sizing_vram_gb
from deerflow.config.pulled_ollama_models import addresses_of_deleted, record_deleted, record_pulled
from deerflow.models.local import is_ollama_model, is_specialist
from deerflow.subagents.local_residency import GIB, VRAM_OVERHEAD_BYTES

logger = logging.getLogger(__name__)

# backend/app/gateway/ollama_models.py -> repo root; backend/Dockerfile copies the
# script to the same place in the image.
SYNC_SCRIPT = Path(__file__).resolve().parents[3] / "scripts" / "sync-ollama-models.py"

TIMEOUT_SECONDS = 3.0
MAX_RESPONSE_BYTES = 4 * 1024 * 1024
MANIFEST_TIMEOUT_SECONDS = 10.0
MAX_MANIFEST_BYTES = 1024 * 1024
#: A download that sends nothing for this long has failed.
STALL_SECONDS = 300.0
MAX_LINE_BYTES = 64 * 1024
#: Room beside the weights for a window the agent can use. The real window comes
#: from the model's geometry, which only the downloaded file holds.
CONTEXT_ROOM_BYTES = 4 * GIB

# The host's daemon from inside a container, then from a Gateway on the host.
_DEFAULT_HOSTS = ("http://host.docker.internal:11434", "http://localhost:11434")
_NO_ANSWER = (TimeoutError, httpx.HTTPError, httpx.InvalidURL, KeyError, ValueError)
_MANIFEST_TYPES = "application/vnd.docker.distribution.manifest.v2+json, application/vnd.oci.image.manifest.v1+json"
_NAME_PART = re.compile(r"[A-Za-z0-9_][A-Za-z0-9._-]*")
_HOST_PART = re.compile(r"[a-z0-9][a-z0-9.-]*(?::[0-9]{1,5})?")
MAX_NAME_LENGTH = 200

Fit = Literal["fits", "tight", "too_large", "unknown"]


class ModelRequestError(Exception):
    """A request that is refused. ``code`` is what the page shows a text for."""

    def __init__(self, status: int, code: str, message: str, **params: Any) -> None:
        super().__init__(message)
        self.status, self.code, self.message, self.params = status, code, message, params


@dataclass(frozen=True)
class ModelRef:
    """An Ollama model name in its four parts, each of them checked."""

    host: str
    namespace: str
    model: str
    tag: str

    @property
    def full(self) -> str:
        return f"{self.host}/{self.namespace}/{self.model}:{self.tag}"

    @property
    def short(self) -> str:
        """The name as Ollama lists it, without the parts that are its defaults."""
        if self.host != DEFAULT_REGISTRY:
            return self.full
        return f"{self.model}:{self.tag}" if self.namespace == "library" else f"{self.namespace}/{self.model}:{self.tag}"


def parse_model_name(text: str) -> ModelRef:
    """Read ``[host/][namespace/]model[:tag]`` as ``ollama pull`` does.

    The result is the only thing an address or a request to the daemon is built
    from, so every part is matched against the few characters a name can have:
    no scheme, no login, no path that climbs, nothing to encode.
    """
    invalid = ModelRequestError(422, "invalid_name", "Not a model name. Write it as in `ollama pull`, for example qwen3.8:27b.")
    name = text.strip()
    *path, last = name.split("/")
    model, colon, tag = last.partition(":")
    if len(name) > MAX_NAME_LENGTH or ".." in name or len(path) > 2 or (colon and not tag):
        raise invalid
    host, namespace = DEFAULT_REGISTRY, "library"
    if len(path) == 2:
        host, namespace = path[0].lower(), path[1]
    elif path and re.search(r"[.:]", path[0]):
        host = path[0].lower()
    elif path:
        namespace = path[0]
    ref = ModelRef(host, namespace, model, tag or "latest")
    if not _HOST_PART.fullmatch(ref.host) or not all(_NAME_PART.fullmatch(part) for part in (ref.namespace, ref.model, ref.tag)):
        raise invalid
    return ref


def same_model(listed: str, ref: ModelRef) -> bool:
    """Whether a name from the daemon's list is ``ref``. Ollama ignores case in names."""
    try:
        return parse_model_name(listed).full.lower() == ref.full.lower()
    except ModelRequestError:
        return False


@dataclass(frozen=True)
class ModelCheck:
    """What is known about a model before it is downloaded."""

    name: str
    #: None when the registry did not say.
    size_bytes: int | None
    fit: Fit
    limit_bytes: int

    @property
    def over_limit(self) -> bool:
        return self.size_bytes is not None and self.size_bytes > self.limit_bytes


@dataclass(frozen=True)
class Pull:
    """One download, from its start to its end."""

    name: str
    status: Literal["pulling", "done", "failed", "cancelled", "refused"] = "pulling"
    phase: Literal["starting", "downloading", "verifying", "finishing"] = "starting"
    completed_bytes: int = 0
    total_bytes: int | None = None
    fit: Fit = "unknown"
    #: Why it did not succeed; a fixed word, never the daemon's own text.
    reason: str | None = None
    #: The model is in the model lists. False after "done" means from the next launch on.
    selectable: bool = False


class _PullEnded(Exception):
    def __init__(self, status: Literal["failed", "refused"], reason: str) -> None:
        super().__init__(reason)
        self.status, self.reason = status, reason


@asynccontextmanager
async def _client(timeout: float | httpx.Timeout) -> AsyncIterator[httpx.AsyncClient]:
    # Reading the TLS trust store is file I/O.
    verify = await asyncio.to_thread(httpx.create_ssl_context)
    async with httpx.AsyncClient(timeout=timeout, follow_redirects=False, verify=verify) as client:
        yield client


async def _fetch(method: str, url: str, *, timeout: float, max_bytes: int = MAX_RESPONSE_BYTES, **request: Any) -> bytes:
    """The body of a successful answer within the time and size limit; raises one of ``_NO_ANSWER`` otherwise."""
    async with asyncio.timeout(timeout), _client(timeout) as client, client.stream(method, url, **request) as response:
        response.raise_for_status()
        body = bytearray()
        async for chunk in response.aiter_bytes():
            body.extend(chunk)
            if len(body) > max_bytes:
                raise ValueError("the response is too large")
    return bytes(body)


def daemon_addresses(config: AppConfig) -> tuple[bool, list[str]]:
    """Return (Ollama is in use, addresses to ask). Operator settings only. Reads files."""
    entries = [model for model in config.models if is_ollama_model(model)]
    # The addresses the chats use come first. More than one can stand there, and
    # the first can be dead: `make setup` writes localhost, which is the Gateway
    # itself in a container, above the block where the sync wrote one that works.
    recorded = [url for model in entries if isinstance(url := getattr(model, "base_url", None), str) and url]
    recorded += addresses_of_deleted()
    named = os.environ.get("OLLAMA_HOST")
    # A config.yaml rebuilt while the PC with Ollama was off names no daemon at
    # all. After OLLAMA_HOST: the operator may have moved Ollama to another PC.
    last = last_daemon_address()
    addresses = [*recorded, *([named] if named else []), *([last] if last else []), *([] if named else _DEFAULT_HOSTS)]
    hosts = list(dict.fromkeys((address if "://" in address else f"http://{address}").rstrip("/") for address in addresses))
    return bool(entries or recorded or named or last), hosts


async def list_installed(hosts: list[str]) -> tuple[str, list[dict[str, Any]]] | None:
    """The first address that answers with a model list, and that list."""
    for host in hosts:
        try:
            payload = json.loads(await _fetch("GET", f"{host}/api/tags", timeout=TIMEOUT_SECONDS))
            models = payload["models"] if isinstance(payload, dict) else None
            if not isinstance(models, list):
                raise ValueError("the response has no model list")
        except _NO_ANSWER as exc:
            # The address stays out of the log: an operator may have put a login in it.
            logger.info("Ollama did not list its models (%s)", type(exc).__name__)
            continue
        return host, [model for model in models if isinstance(model, dict) and isinstance(model.get("name"), str)]
    return None


def size_of(model: dict[str, Any]) -> int | None:
    """The weights on disk from a list entry, or None when the daemon reports none."""
    size = model.get("size")
    return size if type(size) is int and size > 0 else None


def estimate_fit(size_bytes: int | None, vram_gb: float | None) -> Fit:
    """How a model of this size sits on the GPU, by the same reserve the launch sync keeps."""
    if size_bytes is None or not vram_gb:
        return "unknown"
    room = vram_gb * GIB - VRAM_OVERHEAD_BYTES - size_bytes
    return "fits" if room >= CONTEXT_ROOM_BYTES else "tight" if room >= 0 else "too_large"


async def _manifest_size(ref: ModelRef) -> int | None:
    """What the registry says the model weighs, or None when it does not say.

    Ollama asks for the same address, so a 404 here is a 404 there. Any other
    failure leaves the size unknown, and the cap is then kept during the download.
    """
    url = f"https://{ref.host}/v2/{ref.namespace}/{ref.model}/manifests/{ref.tag}"
    try:
        payload = json.loads(await _fetch("GET", url, timeout=MANIFEST_TIMEOUT_SECONDS, max_bytes=MAX_MANIFEST_BYTES, headers={"Accept": _MANIFEST_TYPES}))
        sizes = [layer["size"] for layer in payload["layers"]]
        if not sizes or any(type(size) is not int or size < 0 for size in sizes):
            raise ValueError("the manifest has no sizes")
    except (*_NO_ANSWER, TypeError) as exc:
        if isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code == 404:
            raise ModelRequestError(404, "not_found", "The registry has no model with this name and tag.") from None
        logger.info("%s gave no size for a model (%s)", ref.host, type(exc).__name__)
        return None
    return sum(sizes)


def _reason(text: str) -> str:
    """Which of the failures a person can do something about the daemon's error is."""
    text = text.lower()
    for reason, signs in (
        ("disk_full", ("no space left", "not enough space", "disk full")),
        ("ollama_outdated", ("newer version of ollama",)),
        ("not_found", ("does not exist", "not found")),
    ):
        if any(sign in text for sign in signs):
            return reason
    return "daemon_error"


async def _progress_lines(response: httpx.Response) -> AsyncIterator[dict[str, Any]]:
    """The daemon's JSON lines. A line that is none, or has no end, is a failure."""
    buffer = bytearray()
    async for chunk in response.aiter_bytes():
        buffer.extend(chunk)
        *lines, rest = buffer.split(b"\n")
        if len(rest) > MAX_LINE_BYTES:
            raise _PullEnded("failed", "daemon_error")
        buffer = bytearray(rest)
        for line in lines:
            if not line.strip():
                continue
            try:
                message = json.loads(line)
            except ValueError:
                message = None
            if not isinstance(message, dict):
                raise _PullEnded("failed", "daemon_error")
            yield message


def _count(value: Any) -> int:
    return value if type(value) is int and value > 0 else 0


def _entry_for(name: str, size_bytes: int | None, show: dict[str, Any], host: str) -> dict[str, Any]:
    """The model's entry as ``scripts/sync-ollama-models.py`` writes it at the next launch.

    Built by that script and read back from its YAML, so the two cannot differ.
    """
    spec = importlib.util.spec_from_file_location("deerflow_ollama_sync", SYNC_SCRIPT)
    if spec is None or spec.loader is None:
        raise ImportError("the sync script cannot be loaded")
    sync = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(sync)

    ollama = get_app_config().ollama
    vram_gb = sizing_vram_gb(ollama.vram_gb)
    # No launch has found this daemon awake yet: look for the card as the next one
    # will. A Gateway in a container sees none, and the window is the flat one until then.
    if vram_gb is None and (detected := sync.detect_local_vram_gb(host)):
        vram_gb = detected[0]
    entry = sync.describe_model(
        name,
        show,
        size_bytes,
        ollama.model_dump(exclude_none=True),
        vram_bytes=int(vram_gb * GIB) if vram_gb else None,
        kv_cache_type=ollama.kv_cache_type,
        num_parallel=ollama.num_parallel,
        vendor_settings=ollama.vendor_settings,
    )
    return yaml.safe_load(sync.render_model(entry, host))[0]


def _note_pulled(name: str, size_bytes: int | None, show: dict[str, Any], host: str) -> None:
    record_pulled(_entry_for(name, size_bytes, show, host))


class OllamaModelManager:
    """Checks, downloads and deletes for one Gateway process."""

    def __init__(self) -> None:
        #: The download that runs, or the last one and how it ended.
        self.pull: Pull | None = None
        self._task: asyncio.Task[None] | None = None
        # Held while a download is being admitted or a model deleted.
        self._door = asyncio.Lock()

    def _running(self) -> bool:
        return self._task is not None and not self._task.done()

    async def check(self, text: str) -> ModelCheck:
        """What a download of ``text`` would be. Refuses a name that may not be downloaded."""
        ref = parse_model_name(text)
        return await self._check(ref, await asyncio.to_thread(get_app_config))

    async def _check(self, ref: ModelRef, config: AppConfig) -> ModelCheck:
        allowed = config.ollama.pull_registries
        if ref.host not in allowed:
            raise ModelRequestError(
                422,
                "registry_not_allowed",
                f"Models may not be downloaded from {ref.host}. Allowed: {', '.join(allowed) or 'none'} (ollama.pull_registries in config.yaml).",
                host=ref.host,
                allowed=", ".join(allowed),
            )
        if is_specialist(ref.short, config.ollama.specialist_patterns):
            raise ModelRequestError(422, "specialist", "A model with this name is tuned for one fixed prompt, so no model list would offer it.")
        size = await _manifest_size(ref)
        vram_gb = await asyncio.to_thread(sizing_vram_gb, config.ollama.vram_gb)
        return ModelCheck(ref.short, size, estimate_fit(size, vram_gb), int(config.ollama.pull_max_gb * GIB))

    async def start(self, text: str) -> Pull:
        """Start a download, after the same checks again: the browser's word is not enough."""
        ref = parse_model_name(text)
        if self._door.locked() or self._running():
            raise ModelRequestError(409, "busy", "Ollama is still downloading or deleting a model. Try again when it has finished.")
        async with self._door:
            config = await asyncio.to_thread(get_app_config)
            check = await self._check(ref, config)
            if check.over_limit:
                raise ModelRequestError(422, "over_limit", "The model is larger than ollama.pull_max_gb in config.yaml allows.", size_bytes=check.size_bytes, limit_bytes=check.limit_bytes)
            host, _ = await self._daemon(config)
            self.pull = Pull(check.name, total_bytes=check.size_bytes, fit=check.fit)
            self._task = asyncio.create_task(self._run(host, ref, check), name="ollama-pull")
            # Let it begin: a task cancelled before its first step would never say that it ended.
            await asyncio.sleep(0)
            return self.pull

    async def cancel(self) -> Pull | None:
        """Stop the download. Ollama keeps what has arrived and goes on from there next time."""
        if self._running():
            # Past the last byte there is nothing left to stop, only an entry to lose.
            if self.pull is not None and self.pull.phase != "finishing":
                self._task.cancel()
            await asyncio.wait({self._task})
        return self.pull

    def stop(self) -> None:
        """End the download with the Gateway, which has no time to wait for it."""
        if self._running():
            self._task.cancel()

    async def delete(self, name: str) -> None:
        """Delete an installed model from Ollama and hide its entry."""
        async with self._door:
            config = await asyncio.to_thread(get_app_config)
            host, installed = await self._daemon(config)
            present = any(model["name"] == name for model in installed)
            # Gone, but still offered: an earlier try gave up before the daemon had
            # finished. Only the entry is left to end.
            if not present and not any(is_ollama_model(model) and model.model == name for model in config.models):
                raise ModelRequestError(404, "not_installed", "Ollama does not have this model.")
            if is_specialist(name, config.ollama.specialist_patterns):
                raise ModelRequestError(422, "specialist", "A model tuned for one fixed prompt belongs to the program that made it. Delete it with `ollama rm`.")
            last_pulled = self.pull is not None and same_model(name, parse_model_name(self.pull.name))
            if last_pulled and self._running():
                raise ModelRequestError(409, "busy", "This model is being downloaded.")
            if present:
                await self._delete(host, name)
            await asyncio.to_thread(record_deleted, name, host)
            if last_pulled:
                # The page would go on saying that the model can be selected.
                self.pull = None

    async def _delete(self, host: str, name: str) -> None:
        try:
            await _fetch("DELETE", f"{host}/api/delete", timeout=MANIFEST_TIMEOUT_SECONDS, json={"model": name})
        except _NO_ANSWER as exc:
            if isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code == 404:
                return
            # The answer can be late or lost although the model is deleted, so the list decides.
            answer = await list_installed([host])
            if answer is None or any(model["name"] == name for model in answer[1]):
                logger.warning("Ollama did not delete a model (%s)", type(exc).__name__)
                raise ModelRequestError(502, "daemon_error", "Ollama did not delete the model.") from None

    async def _daemon(self, config: AppConfig) -> tuple[str, list[dict[str, Any]]]:
        _, hosts = await asyncio.to_thread(daemon_addresses, config)
        answer = await list_installed(hosts)
        if answer is None:
            raise ModelRequestError(503, "unreachable", "Ollama does not answer.")
        return answer

    def _set(self, **changes: Any) -> None:
        self.pull = replace(self.pull, **changes)

    async def _run(self, host: str, ref: ModelRef, check: ModelCheck) -> None:
        try:
            await self._download(host, ref, check)
            self._set(phase="finishing")
            self._set(selectable=await self._offer(host, ref), status="done")
        except _PullEnded as ended:
            self._set(status=ended.status, reason=ended.reason)
        except asyncio.CancelledError:
            self._set(status="cancelled")
            raise
        except httpx.TimeoutException:
            self._set(status="failed", reason="stalled")
        except httpx.HTTPStatusError:
            self._set(status="failed", reason="daemon_error")
        except httpx.HTTPError:
            self._set(status="failed", reason="connection_lost")
        except Exception:
            logger.exception("The download of an Ollama model failed")
            self._set(status="failed", reason="daemon_error")
        logger.info("Ollama download of %s: %s%s", self.pull.name, self.pull.status, f" ({self.pull.reason})" if self.pull.reason else "")

    async def _download(self, host: str, ref: ModelRef, check: ModelCheck) -> None:
        """Have the daemon download ``ref`` and follow it. Leaving the stream makes Ollama stop."""
        totals: dict[str, int] = {}
        completed: dict[str, int] = {}
        # In full, so that the daemon cannot read another registry out of the name
        # than the one that was checked. Never `insecure`: that allows plain http.
        request = {"model": ref.full, "stream": True}
        async with _client(httpx.Timeout(MANIFEST_TIMEOUT_SECONDS, read=STALL_SECONDS)) as client, client.stream("POST", f"{host}/api/pull", json=request) as response:
            response.raise_for_status()
            async with aclosing(_progress_lines(response)) as lines:
                async for line in lines:
                    if error := line.get("error"):
                        logger.warning("Ollama could not download %s: %s", check.name, str(error)[:300])
                        raise _PullEnded("failed", _reason(str(error)))
                    status, digest = line.get("status"), line.get("digest")
                    if status == "success":
                        return
                    if isinstance(digest, str) and (line.get("total") or line.get("completed")):
                        completed[digest] = _count(line.get("completed"))
                        totals[digest] = max(_count(line.get("total")), completed[digest])
                        if sum(totals.values()) > check.limit_bytes:
                            raise _PullEnded("refused", "over_limit")
                        self._set(phase="downloading", completed_bytes=sum(completed.values()), total_bytes=max(check.size_bytes or 0, sum(totals.values())))
                    elif isinstance(status, str) and status.startswith(("verifying", "writing")):
                        self._set(phase="verifying")
        raise _PullEnded("failed", "connection_lost")

    async def _offer(self, host: str, ref: ModelRef) -> bool:
        """Put the new model into the model lists. False leaves that to the next launch."""
        try:
            answer = await list_installed([host])
            model = next(model for model in (answer[1] if answer else ()) if same_model(model["name"], ref))
            show = json.loads(await _fetch("POST", f"{host}/api/show", timeout=MANIFEST_TIMEOUT_SECONDS, json={"model": model["name"]}))
            if not isinstance(show, dict):
                raise ValueError("the response is no model description")
            await asyncio.to_thread(_note_pulled, model["name"], size_of(model), show, host)
        except Exception as exc:
            # The download itself succeeded, and the next launch writes the entry.
            logger.warning("A downloaded Ollama model gets its entry at the next launch (%s)", type(exc).__name__)
            return False
        return True
