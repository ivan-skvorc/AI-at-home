import asyncio
import logging

from langchain.tools import tool

from deerflow.community.config_bool import coerce_bool
from deerflow.community.config_int import coerce_int
from deerflow.community.fetch_signals import (
    DEFAULT_MAX_CHARS,
    FetchEscalationSignals,
    analyze_html_for_escalation,
    coerce_max_chars,
    format_escalation_note,
    truncate_markdown,
)
from deerflow.community.jina_ai.jina_client import JinaClient, JinaHTTPFailure
from deerflow.community.url_safety import validate_hosted_fetch_url
from deerflow.config import get_app_config
from deerflow.utils.readability import ReadabilityExtractor

logger = logging.getLogger(__name__)
readability_extractor = ReadabilityExtractor()


def _coerce_proxy(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    proxy = value.strip()
    return proxy or None


def _coerce_max_chars(value: object) -> int:
    return coerce_max_chars(value, provider_name="Jina", log=logger)


def _extract_and_analyze(html_content: str, url: str, max_chars: int) -> tuple[str, FetchEscalationSignals]:
    article = readability_extractor.extract_article(html_content, url=url)
    markdown = article.to_markdown()
    signals = analyze_html_for_escalation(html_content, markdown, max_chars=max_chars)
    output = truncate_markdown(markdown, max_chars) + format_escalation_note(signals)
    return output, signals


async def _fetch_via_jina(url: str) -> tuple[str, dict | None]:
    """Fetch ``url`` through the Jina reader; return the text and its artifact."""
    url_error = validate_hosted_fetch_url(url)
    if url_error:
        return url_error, None

    jina_client = JinaClient()
    timeout = 10
    proxy = None
    trust_env = True
    max_chars = DEFAULT_MAX_CHARS
    request_options = {}
    # Config resolution stats and hashes the config files; keep it off the event loop.
    config = (await asyncio.to_thread(get_app_config)).get_tool_config("web_fetch")
    if config is not None:
        timeout = coerce_int(config.model_extra.get("timeout"), timeout)
        proxy = _coerce_proxy(config.model_extra.get("proxy"))
        trust_env = coerce_bool(config.model_extra.get("trust_env"), trust_env)
        max_chars = _coerce_max_chars(config.model_extra.get("max_chars"))
        request_options = {key: config.model_extra[key] for key in ("max_retries", "retry_budget_seconds", "max_response_bytes", "request_admission") if key in config.model_extra}
    html_content = await jina_client.crawl(url, return_format="html", timeout=timeout, proxy=proxy, trust_env=trust_env, **request_options)
    if isinstance(html_content, JinaHTTPFailure):
        content = str(html_content)
        if html_content.status_code == 401:
            content += "\n\nCheck JINA_API_KEY before retrying Jina Reader. Use another available source or report the fetch limitation."
        return content, {"deerflow_http_response": {"status_code": html_content.status_code}}
    if html_content.startswith("Error:"):
        return html_content, None
    output, signals = await asyncio.to_thread(_extract_and_analyze, html_content, url, max_chars)
    artifact = {"deerflow_fetch_signals": signals.to_artifact()} if (signals.should_escalate or signals.truncated) else None
    return output, artifact


async def fetch_url_via_jina(url: str) -> str:
    """Fetch ``url`` through the Jina reader API and return readable markdown.

    Plain importable async callable (no LangChain tool wrapper) so the
    pluggable web_fetch dispatcher can reuse the exact Jina behavior, the
    refusal of private addresses and embedded credentials included. Returns
    an ``"Error: ..."``-prefixed string on failure, matching the tool contract.
    """
    content, _ = await _fetch_via_jina(url)
    return content


@tool("web_fetch", parse_docstring=True, response_format="content_and_artifact")
async def web_fetch_tool(url: str) -> tuple[str, dict | None]:
    """Fetch the contents of a web page at a given URL.
    Only fetch EXACT URLs that have been provided directly by the user or have been returned in results from the web_search and web_fetch tools.
    This tool can NOT access content that requires authentication, such as private Google Docs or pages behind login walls.
    Do NOT add www. to URLs that do NOT have them.
    URLs must include the schema: https://example.com is a valid URL while example.com is an invalid URL.

    Args:
        url: The URL to fetch the contents of.
    """
    return await _fetch_via_jina(url)
