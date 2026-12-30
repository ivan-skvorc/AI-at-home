import asyncio
import json
import logging
import os

from langchain.tools import tool
from tavily import AsyncTavilyClient

from deerflow.community.provider_credentials import resolve_api_key
from deerflow.community.search_time_range import SearchTimeRange
from deerflow.community.url_safety import safe_public_result_url, validate_hosted_fetch_url
from deerflow.config import get_app_config
from deerflow.config.tool_config import ToolConfig
from deerflow.utils.file_io import await_drained

# Tavily's own SDK reads this when constructed without an explicit key. It is
# named here as well so the web_search dispatcher can ask "is the backup set
# up?" without constructing a client (which raises when the key is missing).
API_KEY_ENV_VAR = "TAVILY_API_KEY"

logger = logging.getLogger(__name__)

_FORMAT_ERROR = "Tavily returned an unexpected response format"
_UNSET = object()


class TavilyFormatError(ValueError):
    """A Tavily response whose shape cannot be read as results.

    Raised rather than returned so the web_search dispatcher, whose backends
    signal failure by raising, falls back on it; the direct tool turns it back
    into upstream's error payload.
    """


def _web_search_extras() -> dict:
    """The web_search tool-config extras, or {} when absent.

    ``model_extra`` is None for an entry with no extra keys, so it is coerced
    here: when Tavily runs as a *fallback*, the configured web_search entry
    belongs to the primary provider and carries no Tavily keys at all.
    """
    try:
        config = get_app_config().get_tool_config("web_search")
    except Exception:  # noqa: BLE001 - see below
        # The web_search dispatcher consults this to decide whether the Tavily
        # fallback is usable, on a path that is NOT inside its try block. A
        # config-resolution error must therefore degrade to "no config keys"
        # and let the env var answer, rather than take down web_search itself.
        return {}
    if config is None:
        return {}
    return getattr(config, "model_extra", None) or {}


def resolve_tavily_api_key() -> str | None:
    """Tavily's API key from tool config, else the environment, else None.

    Config wins so an operator can point one stack at a specific key, but the
    ordinary path is the env var loaded from the repo-root ``.env``.
    """
    extras = _web_search_extras()
    for key in ("api_key", "fallback_api_key"):
        value = extras.get(key)
        # resolve_api_key reads an .env.example placeholder as no key, so an
        # install copied from the template does not turn the fallback on.
        resolved = resolve_api_key(value) if isinstance(value, str) else None
        if resolved:
            return resolved
    return resolve_api_key(os.getenv(API_KEY_ENV_VAR))


def tavily_api_key_present() -> bool:
    """Whether Tavily is actually usable. Used to gate the dispatcher fallback."""
    return resolve_tavily_api_key() is not None


def _get_tavily_client(tool_name: str = "web_search", config: ToolConfig | None = _UNSET) -> AsyncTavilyClient:
    """Tavily client for ``tool_name``: its own key, else the environment.

    Each tool carries its own credential so ``web_fetch`` can be pointed at a
    separate key from ``web_search``. The fork adds only the env-var tail, so a
    stack that sets ``TAVILY_API_KEY`` in the repo-root ``.env`` and configures
    no key at all still works. Deliberately *not* the shared
    ``resolve_tavily_api_key`` chain: that reads the ``web_search`` entry, which
    belongs to whichever provider is configured there — borrowing it here would
    hand Serper's key to Tavily.

    ``config`` is the caller's own read of that entry, so a caller that already
    resolved config off the event loop does not resolve it again on it.
    """
    if config is _UNSET:
        config = get_app_config().get_tool_config(tool_name)
    api_key = None
    if config is not None and "api_key" in config.model_extra:
        api_key = resolve_api_key(config.model_extra.get("api_key"))
    if api_key is None:
        api_key = resolve_api_key(os.getenv(API_KEY_ENV_VAR))
    # The SDK re-reads TAVILY_API_KEY unstripped when api_key is None; "" makes a
    # blank value fail as a missing key instead.
    return AsyncTavilyClient(api_key=api_key or "")


async def _open_tavily_client(tool_name: str = "web_search", config: ToolConfig | None = _UNSET) -> AsyncTavilyClient:
    """Build the client off-loop and close it if construction is cancelled."""
    construction = asyncio.create_task(asyncio.to_thread(_get_tavily_client, tool_name, config))
    try:
        return await asyncio.shield(construction)
    except asyncio.CancelledError:

        async def close_after_construction() -> None:
            try:
                client = await construction
                await client.close()
            except Exception as exc:
                logger.error("Tavily client cleanup after cancellation failed (%s)", type(exc).__name__)

        await await_drained(close_after_construction())
        raise


def _response_objects(data: object, container: str) -> list[dict] | None:
    """Return the object entries of a Tavily response container, or None if malformed.

    A missing or null container is empty; a container that is not a list, or a
    non-empty list holding no objects, is malformed: the caller reports a format
    error rather than returning a result the agent would misread.
    """
    if not isinstance(data, dict):
        logger.error("Tavily returned unexpected payload type: %s", type(data).__name__)
        return None
    value = data.get(container)
    if value is None:
        return []
    if not isinstance(value, list):
        logger.error("Tavily returned unexpected '%s' payload type: %s", container, type(value).__name__)
        return None
    objects = [item for item in value if isinstance(item, dict)]
    if value and not objects:
        logger.error("Tavily returned '%s' with no usable result objects", container)
        return None
    return objects


async def _search_tavily(query: str, time_range: SearchTimeRange | None = None) -> str:
    """Tavily search returning a JSON array of {title, url, snippet}."""
    # Config resolution stats and hashes the config files; keep it off the event
    # loop, and build the client from the same read.
    config = (await asyncio.to_thread(get_app_config)).get_tool_config("web_search")
    extras = (getattr(config, "model_extra", None) or {}) if config is not None else {}
    max_results = extras.get("max_results", 5)

    search_kwargs: dict[str, object] = {"max_results": max_results}
    for key in ("include_domains", "exclude_domains"):
        if key in extras:
            search_kwargs[key] = extras[key]
    if search_kwargs.get("include_domains"):
        search_kwargs["include_domains_mode"] = "filter"
    if time_range is not None:
        search_kwargs["time_range"] = time_range
    client = await _open_tavily_client(config=config)
    try:
        res = await client.search(query, **search_kwargs)
    finally:
        await client.close()
    results = _response_objects(res, "results")
    if results is None:
        raise TavilyFormatError(_FORMAT_ERROR)
    normalized_results = [
        {
            "title": result.get("title") or "",
            "url": safe_public_result_url(result.get("url")),
            "snippet": result.get("content") or "",
        }
        for result in results
    ]
    return json.dumps(normalized_results, indent=2, ensure_ascii=False)


async def search_via_tavily(query: str, time_range: SearchTimeRange | None = None) -> str:
    """Tavily search for the web_search dispatcher.

    Native async since the SDK moved to ``AsyncTavilyClient``: the one blocking
    step, the config read, is offloaded inside, so this is awaited directly.
    """
    return await _search_tavily(query, time_range)


@tool("web_search", parse_docstring=True)
async def web_search_tool(query: str, time_range: SearchTimeRange | None = None) -> str:
    """Search the web.

    Args:
        query: The query to search for.
        time_range: Optional relative publication/update window. Use only when the request requires recent results.
    """
    try:
        return await _search_tavily(query, time_range)
    except TavilyFormatError:
        return json.dumps({"error": _FORMAT_ERROR, "query": query}, ensure_ascii=False)


@tool("web_fetch", parse_docstring=True)
async def web_fetch_tool(url: str) -> str:
    """Fetch the contents of a web page at a given URL.
    Only fetch EXACT URLs that have been provided directly by the user or have been returned in results from the web_search and web_fetch tools.
    This tool can NOT access content that requires authentication, such as private Google Docs or pages behind login walls.
    Do NOT add www. to URLs that do NOT have them.
    URLs must include the schema: https://example.com is a valid URL while example.com is an invalid URL.

    Args:
        url: The URL to fetch the contents of.
    """
    target_error = validate_hosted_fetch_url(url)
    if target_error:
        return target_error
    # Config resolution stats and hashes the config files; keep it off the event loop.
    client = await _open_tavily_client("web_fetch")
    try:
        res = await client.extract([url])
    finally:
        await client.close()
    failed = _response_objects(res, "failed_results")
    if failed is None:
        return f"Error: {_FORMAT_ERROR}"
    if failed:
        error = failed[0].get("error")
        return f"Error: {error}" if error else "Error: Extraction failed"
    results = _response_objects(res, "results")
    if results is None:
        return f"Error: {_FORMAT_ERROR}"
    if not results:
        return "Error: No results found"
    result = results[0]
    # Extract results guarantee a URL and content, but not a page title.
    title = result.get("title") or result.get("url") or url
    raw_content = result.get("raw_content")
    if not isinstance(raw_content, str):
        raw_content = "" if raw_content is None else str(raw_content)
    return f"# {title}\n\n{raw_content[:4096]}"
