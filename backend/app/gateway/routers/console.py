"""Read-only operations-console endpoints.

Aggregates observability data across all of the current user's threads: run
history, token spend over time, and asset counts — the data layer for an
operations dashboard or any external monitoring consumer.

This is a reporting layer, not a runtime path: it issues short-lived read-only
queries against the harness-owned ``runs`` / ``threads_meta`` tables instead of
widening the runtime ``RunStore`` surface. Requires a SQL database backend
(``database.backend: sqlite | postgres``); returns 503 on the memory backend,
which persists no run history to report on.
"""

import asyncio
import logging
from datetime import UTC, datetime, time, timedelta
from datetime import timezone as fixed_timezone
from typing import Annotated
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select

from app.gateway.authz import require_permission
from app.gateway.deps import get_current_user
from app.gateway.pricing import ModelPricing, build_pricing_map, lookup_pricing, pricing_currency, resolve_run_pricing, run_cost, token_cost, token_count
from deerflow.config import get_app_config
from deerflow.config.agents_config import list_custom_agents
from deerflow.model_ids import normalize_reported_model_name
from deerflow.persistence.engine import get_session_factory
from deerflow.persistence.run.model import RunRow
from deerflow.persistence.subagent_batches import SubagentBatchItemRow, SubagentBatchRepository, SubagentBatchRow
from deerflow.persistence.thread_meta.model import ThreadMetaRow
from deerflow.runtime.aux_usage_store import get_aux_usage_store

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/console", tags=["console"])

_ACTIVE_STATUSES = ("pending", "running")
_FAILED_STATUSES = ("error", "timeout")

# Cap the error excerpt in list responses; the full text stays on the run row.
_ERROR_EXCERPT_CHARS = 300


# ---------------------------------------------------------------------------
# Response models
# ---------------------------------------------------------------------------


class ConsoleStatsResponse(BaseModel):
    """Headline counters for the console dashboard."""

    total_runs: int = Field(..., description="All recorded runs for the current user")
    active_runs: int = Field(..., description="Runs currently pending or running")
    failed_runs: int = Field(..., description="Runs that ended in error or timeout")
    total_threads: int = Field(..., description="Conversation threads owned by the current user")
    total_agents: int = Field(..., description="Custom agents owned by the current user")
    total_tokens: int = Field(..., description="Tokens consumed across all recorded runs")
    total_cost: float | None = Field(default=None, description="Estimated spend across priced runs; null when pricing is unavailable or any call explicitly lacks usage")
    currency: str | None = Field(default=None, description="Display currency taken from the first configured pricing entry")


class ConsoleRunItem(BaseModel):
    """One run in the cross-thread run listing."""

    run_id: str
    thread_id: str
    thread_title: str | None = Field(default=None, description="Display name from threads_meta, if tracked")
    assistant_id: str | None = None
    status: str
    model_name: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None
    duration_seconds: float | None = Field(default=None, description="Wall-clock duration; live elapsed time for active runs")
    total_tokens: int = 0
    total_input_tokens: int = Field(default=0, description="Input tokens recorded for this run (cache hits included)")
    total_output_tokens: int = Field(default=0, description="Output tokens recorded for this run")
    cache_read_tokens: int = Field(default=0, description="Prompt-cache-hit input tokens, summed across the run's models; a part of input, never added to it")
    message_count: int = 0
    cost: float | None = Field(default=None, description="Estimated spend for this run; null when unpriced or any call explicitly lacks usage")
    error: str | None = Field(default=None, description="Error excerpt for failed runs")


class ConsoleRunsResponse(BaseModel):
    """Paginated cross-thread run listing, newest first."""

    runs: list[ConsoleRunItem]
    has_more: bool


class ConsoleUsageDay(BaseModel):
    """Token usage aggregated over one local-time day."""

    date: str = Field(..., description="Local date (YYYY-MM-DD) per the requested tz offset")
    total_tokens: int = 0
    input_tokens: int = 0
    output_tokens: int = 0
    cache_read_tokens: int = Field(default=0, description="Prompt-cache-hit input tokens; a part of input_tokens")
    runs: int = 0
    batch_items: int = Field(default=0, description="Subagent batch items with an attempt whose usage was written this day; those tokens are included above")
    cost: float | None = Field(default=0.0, description="Estimated spend for the day across priced runs; null when any call explicitly lacks usage")


class ConsoleUsageModelBreakdown(BaseModel):
    """Token usage attributed to one model."""

    tokens: int = 0
    runs: int = Field(default=0, description="Runs that used this model (non-exclusive)")
    cost: float | None = Field(default=None, description="Estimated spend for this model; null when unpriced or any call explicitly lacks usage")
    input_tokens: int = Field(default=0, description="Input tokens attributed to this model")
    output_tokens: int = Field(default=0, description="Output tokens attributed to this model")
    cache_read_tokens: int = Field(default=0, description="Prompt-cache-hit input tokens attributed to this model")


class ConsoleUsageResponse(BaseModel):
    """Daily token-usage series plus per-model breakdown for the window."""

    days: list[ConsoleUsageDay]
    by_model: dict[str, ConsoleUsageModelBreakdown]
    total_tokens: int
    total_runs: int
    # Roadmap 39. Additive, default 0: input + output can fall short of
    # total_tokens where a provider reported a total without its split, and the
    # page shows that difference as "unattributed" rather than folding it in.
    total_input_tokens: int = Field(default=0, description="Input tokens for the window (cache hits included)")
    total_output_tokens: int = Field(default=0, description="Output tokens for the window")
    total_cache_read_tokens: int = Field(default=0, description="Prompt-cache-hit input tokens for the window; a part of total_input_tokens")
    total_batch_items: int = Field(default=0, description="Subagent batch items in the window; they are not runs, but their tokens are included in the totals and by_model")
    total_cost: float | None = Field(default=None, description="Estimated spend for the window; null when pricing is unavailable or any call explicitly lacks usage")
    currency: str | None = Field(default=None, description="Display currency taken from the first configured pricing entry")


class ConsoleSpendModelRow(BaseModel):
    """Spend attributed to one model over the window."""

    model: str
    cost: float | None = Field(default=None, description="Estimated spend; null when this model has no configured price")
    tokens: int = 0
    input_tokens: int = 0
    output_tokens: int = 0
    cache_read_tokens: int = 0
    runs: int = Field(default=0, description="Runs that used this model (non-exclusive)")
    aux_calls: int = Field(default=0, description="Auxiliary (memory / suggestions) calls on this model")


class ConsoleSpendThreadRow(BaseModel):
    """Spend attributed to one conversation over the window."""

    thread_id: str
    title: str | None = None
    cost: float | None = None
    tokens: int = 0
    runs: int = 0


class ConsoleSpendCategoryRow(BaseModel):
    """Spend attributed to one feature: conversation / subagent_batches / memory / suggestions."""

    category: str
    cost: float | None = None
    tokens: int = 0


class ConsoleSpendResponse(BaseModel):
    """Where the money went over a time range (fork feature, roadmap item 3).

    Answers the question the per-thread header cannot: "where did my money go
    this month". Groups the same priced data three ways — by model, by thread,
    and by feature — over one window, so the totals of each grouping agree.
    """

    start: datetime = Field(..., description="Inclusive UTC start of the reported window")
    end: datetime = Field(..., description="Exclusive UTC end of the reported window")
    days: int
    currency: str | None = None
    total_cost: float | None = Field(default=None, description="Spend for the window; null when no pricing is configured")
    total_tokens: int = 0
    total_runs: int = 0
    by_model: list[ConsoleSpendModelRow] = Field(default_factory=list, description="Most expensive first; unpriced models sort last")
    by_thread: list[ConsoleSpendThreadRow] = Field(default_factory=list)
    by_category: list[ConsoleSpendCategoryRow] = Field(default_factory=list)
    unpriced_models: list[str] = Field(
        default_factory=list,
        description="Models that spent tokens with no configured price. Named explicitly rather than left to make the total quietly low — the same rule the chat header follows.",
    )


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _session_factory_or_503():
    sf = get_session_factory()
    if sf is None:
        raise HTTPException(
            status_code=503,
            detail="Console requires a SQL database backend; set database.backend to sqlite or postgres in config.yaml.",
        )
    return sf


def _as_utc(dt: datetime | None) -> datetime | None:
    """Normalize DB timestamps: SQLite round-trips them naive, Postgres aware."""
    if dt is None:
        return None
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt


# ---------------------------------------------------------------------------
# Pricing — real spend estimation
# ---------------------------------------------------------------------------
#
# The pricing math itself lives in ``app.gateway.pricing`` so the per-thread
# token-usage endpoint (the chat sidebar cost overview) and this console share
# one implementation. Only ``_build_pricing_map`` stays here because it reads
# ``get_app_config()`` — kept module-local so tests can patch that seam and so
# the mixed-currency warning is logged under ``console``'s logger.

_ModelPricing = ModelPricing
_pricing_currency = pricing_currency
_lookup_pricing = lookup_pricing
_token_cost = token_cost


def _token_count(value: object) -> int:
    """Coerce one stored token counter to a non-negative ``int``.

    Kept as the console's name so existing tests patch and call it here.
    The implementation lives in :func:`deerflow.pricing.token_count`, which
    ``run_cost`` uses, so a junk bucket cannot 500 either surface.
    """
    return token_count(value)


def _cache_read_tokens(token_usage_by_model: object) -> int:
    """Prompt-cache-hit input tokens summed across a run's per-model buckets."""
    if not isinstance(token_usage_by_model, dict):
        return 0
    return sum(_token_count(usage.get("cache_read_tokens")) for usage in token_usage_by_model.values() if isinstance(usage, dict))


def _build_pricing_map() -> dict[str, ModelPricing]:
    """Collect per-model prices from ``models[*].pricing`` in config.yaml.

    It reads the live config, so async routes call it through
    ``asyncio.to_thread``.
    """
    try:
        models = get_app_config().models
    except Exception:  # pragma: no cover - defensive: cost display must not break the console
        logger.warning("console: failed to load model pricing from config", exc_info=True)
        return {}
    return build_pricing_map(models, logger=logger)


def _usage_is_missing(usage: dict) -> bool:
    return _token_count(usage.get("missing_usage_calls")) > 0


def _has_missing_usage(token_usage_by_model: object) -> bool:
    return isinstance(token_usage_by_model, dict) and any(isinstance(usage, dict) and _usage_is_missing(usage) for usage in token_usage_by_model.values())


def _run_cost(pricing: dict[str, ModelPricing], **kwargs) -> float | None:
    """The shared ``run_cost``, but unknown when any call explicitly lacks usage.

    Upstream's console contract: neither partial buckets nor legacy totals
    repair a run with a missing-usage call. The fork's spend page and budget
    caps deliberately keep pricing the known buckets (see ``console_spend``).
    """
    if _has_missing_usage(kwargs.get("token_usage_by_model")):
        return None
    return run_cost(pricing, **kwargs)


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------


@router.get(
    "/stats",
    response_model=ConsoleStatsResponse,
    summary="Console Stats",
    description="Headline counters (runs, threads, agents, tokens) scoped to the current user.",
)
@require_permission("runs", "read")
async def console_stats(request: Request) -> ConsoleStatsResponse:
    """Return the dashboard's headline counters."""
    sf = _session_factory_or_503()
    user_id = await get_current_user(request)
    run_where = (RunRow.operation_kind == "run",)
    if user_id:
        run_where += (RunRow.user_id == user_id,)
    thread_where = (ThreadMetaRow.user_id == user_id,) if user_id else ()

    pricing = await asyncio.to_thread(_build_pricing_map)

    async with sf() as session:
        total_runs = await session.scalar(select(func.count()).select_from(RunRow).where(*run_where)) or 0
        active_runs = await session.scalar(select(func.count()).select_from(RunRow).where(RunRow.status.in_(_ACTIVE_STATUSES), *run_where)) or 0
        failed_runs = await session.scalar(select(func.count()).select_from(RunRow).where(RunRow.status.in_(_FAILED_STATUSES), *run_where)) or 0
        total_tokens = await session.scalar(select(func.coalesce(func.sum(RunRow.total_tokens), 0)).where(*run_where)) or 0
        total_threads = await session.scalar(select(func.count()).select_from(ThreadMetaRow).where(*thread_where)) or 0

        total_cost: float | None = None
        if pricing:
            cost_rows = (
                await session.execute(
                    select(
                        RunRow.model_name,
                        RunRow.total_input_tokens,
                        RunRow.total_output_tokens,
                        RunRow.token_usage_by_model,
                        RunRow.pricing_snapshot,
                    ).where(*run_where)
                )
            ).all()
            cost_sum = 0.0
            for model_name, input_tokens, output_tokens, usage_map, snapshot in cost_rows:
                if _has_missing_usage(usage_map):
                    cost_sum = None
                    break
                cost = _run_cost(
                    pricing,
                    model_name=model_name,
                    total_input_tokens=input_tokens,
                    total_output_tokens=output_tokens,
                    token_usage_by_model=usage_map,
                    pricing_snapshot=snapshot,
                )
                if cost is not None:
                    cost_sum += cost
            total_cost = round(cost_sum, 6) if cost_sum is not None else None

    # Subagent batch items are not runs; their tokens and spend still count.
    # Each entry is one model's tokens of one item attempt, priced at that
    # model's rate with its cache hits.
    for item in await SubagentBatchRepository(sf).list_item_token_usage(user_id=user_id or None, include_missing=True):
        if _usage_is_missing(item):
            total_cost = None
            continue
        total_tokens += item["total_tokens"]
        price = _lookup_pricing(pricing, item["model_name"])
        if total_cost is not None and price is not None:
            total_cost = round(total_cost + _token_cost(item["input_tokens"], item["output_tokens"], price, item["cache_read_tokens"]), 6)

    try:
        # Filesystem scan; resolves the effective user internally (AuthMiddleware
        # sets the context for real requests, "default" in no-auth mode).
        agents = await asyncio.to_thread(list_custom_agents)
        total_agents = len(agents)
    except Exception:  # pragma: no cover - defensive: stats must not 500 on a bad agents dir
        logger.warning("console_stats: failed to list custom agents", exc_info=True)
        total_agents = 0

    return ConsoleStatsResponse(
        total_runs=total_runs,
        active_runs=active_runs,
        failed_runs=failed_runs,
        total_threads=total_threads,
        total_agents=total_agents,
        total_tokens=total_tokens,
        total_cost=total_cost,
        currency=_pricing_currency(pricing),
    )


@router.get(
    "/runs",
    response_model=ConsoleRunsResponse,
    summary="List Runs Across Threads",
    description="Cross-thread run history for the current user, newest first, joined with thread titles.",
)
@require_permission("runs", "read")
async def console_runs(
    request: Request,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0, le=2**63 - 1),
    status: str | None = Query(default=None, description="Filter by run status (e.g. running, success, error)"),
) -> ConsoleRunsResponse:
    """Return a page of the user's runs across all threads."""
    sf = _session_factory_or_503()
    user_id = await get_current_user(request)

    stmt = (
        select(RunRow, ThreadMetaRow.display_name)
        .join(ThreadMetaRow, ThreadMetaRow.thread_id == RunRow.thread_id, isouter=True)
        .where(RunRow.operation_kind == "run")
        .order_by(RunRow.created_at.desc(), RunRow.run_id.desc())
        .limit(limit + 1)
        .offset(offset)
    )
    if user_id:
        stmt = stmt.where(RunRow.user_id == user_id)
    if status:
        stmt = stmt.where(RunRow.status == status)

    async with sf() as session:
        rows = (await session.execute(stmt)).all()

    pricing = await asyncio.to_thread(_build_pricing_map)
    has_more = len(rows) > limit
    now = datetime.now(UTC)
    items: list[ConsoleRunItem] = []
    for row, display_name in rows[:limit]:
        created = _as_utc(row.created_at)
        updated = _as_utc(row.updated_at)
        if row.status in _ACTIVE_STATUSES:
            duration = (now - created).total_seconds() if created else None
        else:
            duration = (updated - created).total_seconds() if created and updated else None
        cost = _run_cost(
            pricing,
            model_name=row.model_name,
            total_input_tokens=row.total_input_tokens,
            total_output_tokens=row.total_output_tokens,
            token_usage_by_model=row.token_usage_by_model,
            # The rates this run was billed at, so a re-priced or retired model
            # cannot rewrite what an old run cost.
            pricing_snapshot=row.pricing_snapshot,
        )
        items.append(
            ConsoleRunItem(
                run_id=row.run_id,
                thread_id=row.thread_id,
                thread_title=display_name,
                assistant_id=row.assistant_id,
                status=row.status,
                model_name=row.model_name,
                created_at=created,
                updated_at=updated,
                duration_seconds=max(duration, 0.0) if duration is not None else None,
                total_tokens=row.total_tokens or 0,
                total_input_tokens=_token_count(row.total_input_tokens),
                total_output_tokens=_token_count(row.total_output_tokens),
                cache_read_tokens=_cache_read_tokens(row.token_usage_by_model),
                message_count=row.message_count or 0,
                cost=round(cost, 6) if cost is not None else None,
                error=row.error[:_ERROR_EXCERPT_CHARS] if row.error else None,
            )
        )
    return ConsoleRunsResponse(runs=items, has_more=has_more)


@router.get(
    "/usage",
    response_model=ConsoleUsageResponse,
    summary="Token Usage Over Time",
    description="Daily token-usage series (zero-filled) plus per-model breakdown over the requested window.",
)
@require_permission("runs", "read")
async def console_usage(
    request: Request,
    days: int = Query(default=14, ge=1, le=90),
    tz_offset_minutes: int = Query(default=0, ge=-840, le=840, description="UTC offset in minutes for day bucketing when timezone is omitted"),
    timezone: Annotated[str | None, Query(max_length=128, description="IANA time zone that overrides tz_offset_minutes for day bucketing")] = None,
) -> ConsoleUsageResponse:
    """Aggregate token usage by local day and by model."""
    sf = _session_factory_or_503()
    user_id = await get_current_user(request)

    if timezone is None:
        tz = fixed_timezone(timedelta(minutes=tz_offset_minutes))
    else:
        try:
            tz = await asyncio.to_thread(ZoneInfo, timezone)
        except (ZoneInfoNotFoundError, ValueError, OSError) as exc:
            raise HTTPException(status_code=422, detail="Invalid time zone") from exc

    today_local = datetime.now(tz).date()
    start_local = today_local - timedelta(days=days - 1)
    window_start_utc = datetime.combine(start_local, time.min, tzinfo=tz).astimezone(UTC)

    stmt = select(RunRow).where(RunRow.operation_kind == "run", RunRow.created_at >= window_start_utc)
    if user_id:
        stmt = stmt.where(RunRow.user_id == user_id)

    async with sf() as session:
        rows = (await session.execute(stmt)).scalars().all()

    day_buckets: dict[str, ConsoleUsageDay] = {}
    for i in range(days):
        d = (start_local + timedelta(days=i)).isoformat()
        day_buckets[d] = ConsoleUsageDay(date=d)

    pricing = await asyncio.to_thread(_build_pricing_map)
    currency = _pricing_currency(pricing)
    by_model: dict[str, ConsoleUsageModelBreakdown] = {}
    total_tokens = 0
    total_input_tokens = 0
    total_output_tokens = 0
    total_cache_read_tokens = 0
    total_runs = 0
    total_cost = 0.0 if pricing else None
    missing_models: set[str] = set()
    missing_model_prices: set[int] = set()

    def mark_missing_model(model: str, price: _ModelPricing | None) -> None:
        missing_models.add(model.lower())
        if price is not None:
            # Configured name/provider-ID aliases share this entry. Equal
            # rates on an unrelated model are not aliases.
            missing_model_prices.add(id(price))

    for row in rows:
        created = _as_utc(row.created_at)
        if created is None:
            continue
        local_date = created.astimezone(tz).date().isoformat()
        bucket = day_buckets.get(local_date)
        if bucket is None:
            # Row sits just outside the local window (UTC-window over-fetch); skip.
            continue
        run_tokens = row.total_tokens or 0
        run_input = _token_count(row.total_input_tokens)
        run_output = _token_count(row.total_output_tokens)
        run_cached = _cache_read_tokens(row.token_usage_by_model)
        bucket.total_tokens += run_tokens
        bucket.input_tokens += run_input
        bucket.output_tokens += run_output
        bucket.cache_read_tokens += run_cached
        bucket.runs += 1
        total_tokens += run_tokens
        total_input_tokens += run_input
        total_output_tokens += run_output
        total_cache_read_tokens += run_cached
        total_runs += 1

        # The rates this run was billed at, so a re-priced or retired model
        # cannot rewrite what an old run cost. The run and its per-model rows
        # share this one map, so the rows add up to the run.
        run_pricing = resolve_run_pricing(pricing, row.pricing_snapshot, currency=currency, logger=logger)
        run_cost = _run_cost(
            run_pricing,
            model_name=row.model_name,
            total_input_tokens=row.total_input_tokens,
            total_output_tokens=row.total_output_tokens,
            token_usage_by_model=row.token_usage_by_model,
        )
        if _has_missing_usage(row.token_usage_by_model):
            bucket.cost = None
            total_cost = None
        elif run_cost is not None:
            if bucket.cost is not None:
                bucket.cost = round(bucket.cost + run_cost, 6)
            if total_cost is not None:
                total_cost = round(total_cost + run_cost, 6)

        usage_map = row.token_usage_by_model or {}
        if isinstance(usage_map, dict) and usage_map:
            for model, usage in usage_map.items():
                # See the spend report below: a doubled id from an older row is
                # collapsed so one model reads as one breakdown entry.
                model = normalize_reported_model_name(model) or "unknown"
                entry = by_model.setdefault(model, ConsoleUsageModelBreakdown())
                entry.runs += 1
                if not isinstance(usage, dict):
                    continue
                entry.tokens += _token_count(usage.get("total_tokens"))
                entry.input_tokens += _token_count(usage.get("input_tokens"))
                entry.output_tokens += _token_count(usage.get("output_tokens"))
                entry.cache_read_tokens += _token_count(usage.get("cache_read_tokens"))
                if _usage_is_missing(usage):
                    # The live entry, which aliases share; a recorded price is
                    # a new object for each run.
                    mark_missing_model(model, _lookup_pricing(pricing, model))
                price = _lookup_pricing(run_pricing, model)
                if price is not None:
                    model_cost = _token_cost(_token_count(usage.get("input_tokens")), _token_count(usage.get("output_tokens")), price, _token_count(usage.get("cache_read_tokens")))
                    entry.cost = round((entry.cost or 0.0) + model_cost, 6)
        elif row.model_name and run_tokens > 0:
            # Legacy rows predating token_usage_by_model: fall back to the run's model.
            entry = by_model.setdefault(row.model_name, ConsoleUsageModelBreakdown())
            entry.tokens += run_tokens
            entry.input_tokens += run_input
            entry.output_tokens += run_output
            entry.runs += 1
            if run_cost is not None:
                entry.cost = round((entry.cost or 0.0) + run_cost, 6)

    # Subagent batch items run outside any run. Each entry is one model's
    # tokens of one item attempt, dated by when that attempt's usage was
    # written and priced at that model's rate with its cache hits. Items record
    # no price, so the rate is today's.
    batch_items = await SubagentBatchRepository(sf).list_item_token_usage(user_id=user_id or None, updated_since=window_start_utc, include_missing=True)
    window_items: set[str] = set()
    day_items: dict[str, set[str]] = {}
    for item in batch_items:
        at = _as_utc(item["at"])
        day = at.astimezone(tz).date().isoformat() if at is not None else None
        bucket = day_buckets.get(day) if day is not None else None
        if bucket is None:
            continue
        model = item["model_name"] or "unknown"
        price = _lookup_pricing(pricing, item["model_name"])
        if _usage_is_missing(item):
            mark_missing_model(model, price)
            bucket.cost = None
            total_cost = None
            continue
        bucket.total_tokens += item["total_tokens"]
        bucket.input_tokens += item["input_tokens"]
        bucket.output_tokens += item["output_tokens"]
        bucket.cache_read_tokens += item["cache_read_tokens"]
        day_items.setdefault(day, set()).add(item["item_id"])
        bucket.batch_items = len(day_items[day])
        total_tokens += item["total_tokens"]
        total_input_tokens += item["input_tokens"]
        total_output_tokens += item["output_tokens"]
        total_cache_read_tokens += item["cache_read_tokens"]
        window_items.add(item["item_id"])
        entry = by_model.setdefault(model, ConsoleUsageModelBreakdown())
        entry.tokens += item["total_tokens"]
        entry.input_tokens += item["input_tokens"]
        entry.output_tokens += item["output_tokens"]
        entry.cache_read_tokens += item["cache_read_tokens"]
        if price is not None:
            item_cost = _token_cost(item["input_tokens"], item["output_tokens"], price, item["cache_read_tokens"])
            entry.cost = round((entry.cost or 0.0) + item_cost, 6)
            if bucket.cost is not None:
                bucket.cost = round(bucket.cost + item_cost, 6)
            if total_cost is not None:
                total_cost = round(total_cost + item_cost, 6)
    total_batch_items = len(window_items)

    # Missing usage stays unknown even if a later known bucket or legacy row
    # shares this model. Do not restore its quote by treating None as zero.
    for model, entry in by_model.items():
        price = _lookup_pricing(pricing, model)
        if model.lower() in missing_models or (price is not None and id(price) in missing_model_prices):
            entry.cost = None

    return ConsoleUsageResponse(
        days=list(day_buckets.values()),
        by_model=by_model,
        total_tokens=total_tokens,
        total_runs=total_runs,
        total_input_tokens=total_input_tokens,
        total_output_tokens=total_output_tokens,
        total_cache_read_tokens=total_cache_read_tokens,
        total_batch_items=total_batch_items,
        total_cost=total_cost,
        currency=currency,
    )


# ---------------------------------------------------------------------------
# Spend attribution (fork feature, roadmap item 3)
# ---------------------------------------------------------------------------
#
# The chat header answers "what is this conversation costing". This answers the
# question a person actually asks at the end of a month. It is mostly a view
# over data already collected: persisted run costs (priced per model through the
# shared ``run_cost``) plus the durable auxiliary counters (memory extraction and
# follow-up suggestions), which are real spend and are otherwise invisible in
# any cross-thread report.


def _aux_rows_for_threads(thread_ids: list[str] | None, start: float, end: float):
    """Auxiliary usage rows in the window (blocking SQLite read — offload it)."""
    store = get_aux_usage_store()
    if store is None:
        return []
    return store.aggregate(since=start, until=end, thread_ids=thread_ids)


@router.get(
    "/spend",
    response_model=ConsoleSpendResponse,
    summary="Spend History and Attribution",
    description="Where the money went over a time range, grouped by model, thread, and feature.",
)
@require_permission("runs", "read")
async def console_spend(
    request: Request,
    days: int = Query(default=30, ge=1, le=365, description="Window length in days, ending now"),
) -> ConsoleSpendResponse:
    """Aggregate run and auxiliary spend over a window, three ways."""
    sf = _session_factory_or_503()
    user_id = await get_current_user(request)

    end = datetime.now(UTC)
    start = end - timedelta(days=days)

    run_where = [RunRow.operation_kind == "run", RunRow.created_at >= start]
    threads_stmt = select(ThreadMetaRow.thread_id, ThreadMetaRow.display_name, ThreadMetaRow.user_id)
    batch_threads_stmt = select(SubagentBatchItemRow.id, SubagentBatchRow.thread_id).join(SubagentBatchRow, SubagentBatchRow.id == SubagentBatchItemRow.batch_id).where(SubagentBatchItemRow.updated_at >= start)
    if user_id:
        run_where.append(RunRow.user_id == user_id)
        batch_threads_stmt = batch_threads_stmt.where(SubagentBatchRow.user_id == user_id)
        # The caller's own threads, plus the ones the caller only ran something
        # in: a shared workspace (multi-user mode off) has threads of other owners.
        threads_stmt = threads_stmt.where(
            or_(
                ThreadMetaRow.user_id == user_id,
                ThreadMetaRow.thread_id.in_(select(RunRow.thread_id).where(*run_where)),
                ThreadMetaRow.thread_id.in_(select(SubagentBatchRow.thread_id).where(SubagentBatchRow.user_id == user_id)),
            )
        )

    async with sf() as session:
        rows = (await session.execute(select(RunRow).where(*run_where))).scalars().all()
        threads = (await session.execute(threads_stmt)).all()
        batch_threads = dict((await session.execute(batch_threads_stmt)).all())
    thread_titles = {thread_id: title for thread_id, title, _ in threads}
    owned_threads = [thread_id for thread_id, _, owner in threads if owner == user_id] if user_id else None
    batch_items = await SubagentBatchRepository(sf).list_item_token_usage(user_id=user_id or None, updated_since=start)

    pricing = await asyncio.to_thread(_build_pricing_map)
    currency = _pricing_currency(pricing)

    by_model: dict[str, ConsoleSpendModelRow] = {}
    by_thread: dict[str, ConsoleSpendThreadRow] = {}
    unpriced: set[str] = set()
    total_tokens = 0
    total_runs = 0
    conversation_cost: float | None = None

    for row in rows:
        total_runs += 1
        total_tokens += row.total_tokens or 0
        thread_row = by_thread.setdefault(row.thread_id, ConsoleSpendThreadRow(thread_id=row.thread_id, title=thread_titles.get(row.thread_id)))
        thread_row.runs += 1
        thread_row.tokens += row.total_tokens or 0

        # The rates this run was billed at, so a re-priced or retired model
        # cannot rewrite what an old run cost. The run and its per-model rows
        # share this one map, so the groupings agree.
        run_pricing = resolve_run_pricing(pricing, row.pricing_snapshot, currency=currency, logger=logger)
        # The shared ``run_cost``, not the console's ``_run_cost``: a call that
        # lacks usage must not erase the run's known spend from the page the
        # budget caps are read against.
        cost = run_cost(
            run_pricing,
            model_name=row.model_name,
            total_input_tokens=row.total_input_tokens,
            total_output_tokens=row.total_output_tokens,
            token_usage_by_model=row.token_usage_by_model,
        )
        if cost is not None:
            conversation_cost = round((conversation_cost or 0.0) + cost, 6)
            thread_row.cost = round((thread_row.cost or 0.0) + cost, 6)

        usage_map = row.token_usage_by_model if isinstance(row.token_usage_by_model, dict) else {}
        if usage_map:
            for model, usage in usage_map.items():
                # Rows written before the source normalization landed can carry
                # a doubled id (see ``deerflow.model_ids``). Normalized here so
                # one model is one row rather than two, and so the report does
                # not print a model id that does not exist.
                model = normalize_reported_model_name(model) or "unknown"
                entry = by_model.setdefault(model, ConsoleSpendModelRow(model=model))
                entry.runs += 1
                if not isinstance(usage, dict):
                    continue
                model_input = _token_count(usage.get("input_tokens"))
                model_output = _token_count(usage.get("output_tokens"))
                model_cache = _token_count(usage.get("cache_read_tokens"))
                entry.tokens += _token_count(usage.get("total_tokens"))
                entry.input_tokens += model_input
                entry.output_tokens += model_output
                entry.cache_read_tokens += model_cache
                price = _lookup_pricing(run_pricing, model)
                if price is not None:
                    entry.cost = round((entry.cost or 0.0) + _token_cost(model_input, model_output, price, model_cache), 6)
                elif pricing and (model_input or model_output):
                    unpriced.add(model)
        elif row.model_name and (row.total_tokens or 0) > 0:
            # Legacy row predating token_usage_by_model.
            entry = by_model.setdefault(row.model_name, ConsoleSpendModelRow(model=row.model_name))
            entry.runs += 1
            entry.tokens += row.total_tokens or 0
            entry.input_tokens += row.total_input_tokens or 0
            entry.output_tokens += row.total_output_tokens or 0
            if cost is not None:
                entry.cost = round((entry.cost or 0.0) + cost, 6)
            elif pricing:
                unpriced.add(row.model_name)

    # Subagent batch items run outside any run and keep their own usage. They are
    # their own category, because the conversation figure is what the runs cost.
    # Like the auxiliary calls below, they record no price and take today's.
    batch_cost: float | None = None
    batch_tokens = 0
    for item in batch_items:
        model = normalize_reported_model_name(item["model_name"]) or "unknown"
        total_tokens += item["total_tokens"]
        batch_tokens += item["total_tokens"]
        entry = by_model.setdefault(model, ConsoleSpendModelRow(model=model))
        entry.tokens += item["total_tokens"]
        entry.input_tokens += item["input_tokens"]
        entry.output_tokens += item["output_tokens"]
        entry.cache_read_tokens += item["cache_read_tokens"]
        thread_id = batch_threads.get(item["item_id"])
        thread_row = by_thread.setdefault(thread_id, ConsoleSpendThreadRow(thread_id=thread_id, title=thread_titles.get(thread_id))) if thread_id else None
        if thread_row is not None:
            thread_row.tokens += item["total_tokens"]
        price = _lookup_pricing(pricing, model)
        if price is None:
            if pricing and (item["input_tokens"] or item["output_tokens"]):
                unpriced.add(model)
            continue
        cost = _token_cost(item["input_tokens"], item["output_tokens"], price, item["cache_read_tokens"])
        entry.cost = round((entry.cost or 0.0) + cost, 6)
        batch_cost = round((batch_cost or 0.0) + cost, 6)
        if thread_row is not None:
            thread_row.cost = round((thread_row.cost or 0.0) + cost, 6)

    # Auxiliary sinks: memory extraction and follow-up suggestions are never
    # graph runs, so without this they would be missing from every cross-thread
    # spend figure while still costing real money.
    aux_rows = await asyncio.to_thread(_aux_rows_for_threads, owned_threads, start.timestamp(), end.timestamp())
    aux_cost_by_category: dict[str, float | None] = {}
    aux_tokens_by_category: dict[str, int] = {}
    for aux in aux_rows:
        totals = aux.totals
        aux_input = _token_count(totals.get("input_tokens"))
        aux_output = _token_count(totals.get("output_tokens"))
        aux_cache = _token_count(totals.get("cache_read_tokens"))
        aux_total_tokens = _token_count(totals.get("total_tokens"))
        # Same treatment as the run rows above: an aux record written before the
        # source normalization landed can name a doubled model id.
        aux_model_name = normalize_reported_model_name(aux.model_name) or "unknown"
        total_tokens += aux_total_tokens
        aux_tokens_by_category[aux.category] = aux_tokens_by_category.get(aux.category, 0) + aux_total_tokens

        entry = by_model.setdefault(aux_model_name, ConsoleSpendModelRow(model=aux_model_name))
        entry.tokens += aux_total_tokens
        entry.input_tokens += aux_input
        entry.output_tokens += aux_output
        entry.cache_read_tokens += aux_cache
        entry.aux_calls += _token_count(totals.get("calls"))

        thread_row = by_thread.setdefault(aux.thread_id, ConsoleSpendThreadRow(thread_id=aux.thread_id, title=thread_titles.get(aux.thread_id)))
        thread_row.tokens += aux_total_tokens

        price = _lookup_pricing(pricing, aux_model_name)
        if price is None:
            if pricing and (aux_input or aux_output):
                unpriced.add(aux_model_name)
            continue
        cost = _token_cost(aux_input, aux_output, price, aux_cache)
        entry.cost = round((entry.cost or 0.0) + cost, 6)
        thread_row.cost = round((thread_row.cost or 0.0) + cost, 6)
        aux_cost_by_category[aux.category] = round((aux_cost_by_category.get(aux.category) or 0.0) + cost, 6)

    by_category: list[ConsoleSpendCategoryRow] = []
    conversation_tokens = total_tokens - batch_tokens - sum(aux_tokens_by_category.values())
    if conversation_tokens or conversation_cost is not None:
        by_category.append(ConsoleSpendCategoryRow(category="conversation", cost=conversation_cost, tokens=conversation_tokens))
    if batch_tokens or batch_cost is not None:
        by_category.append(ConsoleSpendCategoryRow(category="subagent_batches", cost=batch_cost, tokens=batch_tokens))
    for category in sorted(set(aux_tokens_by_category) | set(aux_cost_by_category)):
        by_category.append(ConsoleSpendCategoryRow(category=category, cost=aux_cost_by_category.get(category), tokens=aux_tokens_by_category.get(category, 0)))

    total_cost: float | None = None
    if pricing:
        priced = [row.cost for row in by_model.values() if row.cost is not None]
        total_cost = round(sum(priced), 6) if priced else 0.0

    # Most expensive first; unpriced models sort last rather than as free.
    model_rows = sorted(by_model.values(), key=lambda row: (row.cost is None, -(row.cost or 0.0), -row.tokens))
    thread_rows = sorted(by_thread.values(), key=lambda row: (row.cost is None, -(row.cost or 0.0), -row.tokens))

    return ConsoleSpendResponse(
        start=start,
        end=end,
        days=days,
        currency=currency,
        total_cost=total_cost,
        total_tokens=total_tokens,
        total_runs=total_runs,
        by_model=model_rows,
        by_thread=thread_rows,
        by_category=by_category,
        unpriced_models=sorted(unpriced),
    )
