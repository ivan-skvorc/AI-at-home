"""Tests for thread-level token usage and context-window usage."""

from __future__ import annotations

from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from _router_auth_helpers import make_authed_test_app
from fastapi.testclient import TestClient
from httpx import ASGITransport, AsyncClient
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from support.subagent_batches import batch_repository as batch_repository
from support.subagent_batches import create_batch, finalize_item

from app.gateway import context_usage
from app.gateway.context_usage import _read_context_usage_breakdown, _read_request_fit
from app.gateway.pricing import build_pricing_map, lookup_pricing, token_cost
from app.gateway.routers import thread_runs
from deerflow.agents.middlewares.context_usage_middleware import CONTEXT_USAGE_KEY
from deerflow.agents.middlewares.context_window_guard_middleware import REQUEST_FIT_KEY, count_request_tokens
from deerflow.config.spend_budget_config import SpendBudgetConfig
from deerflow.runtime import aux_usage
from deerflow.runtime.runs.store.memory import MemoryRunStore
from deerflow.utils.context_budget import ContextBudget


def _aggregate_result() -> dict:
    return {
        "total_tokens": 150,
        "total_input_tokens": 90,
        "total_output_tokens": 60,
        "total_runs": 2,
        "by_model": {"unknown": {"tokens": 150, "runs": 2, "input_tokens": 90, "output_tokens": 60, "cache_read_tokens": 0, "cost": None}},
        "by_caller": {
            "lead_agent": 120,
            "subagent": 25,
            "middleware": 5,
        },
        "total_cost": None,
        "promo_total_cost": None,
        "currency": None,
        "unpriced_models": [],
        "aux": {},
    }


def _make_run_store(*, model_name: str | None = None) -> MagicMock:
    run_store = MagicMock()
    run_store.aggregate_tokens_by_thread = AsyncMock(return_value=_aggregate_result())
    runs = [{"model_name": model_name}] if model_name else []
    run_store.list_by_thread = AsyncMock(return_value=runs)
    return run_store


def _make_app(run_store: MagicMock):
    app = make_authed_test_app()
    app.include_router(thread_runs.router)
    app.state.run_store = run_store
    return app


def test_thread_token_usage_returns_stable_shape(monkeypatch: pytest.MonkeyPatch) -> None:
    aux_usage.reset_aux_usage()
    run_store = _make_run_store()
    build_context_usage = AsyncMock(return_value=None)
    monkeypatch.setattr(thread_runs, "build_context_usage", build_context_usage)
    # No pricing configured → cost fields null, aux empty. Patch the pricing map
    # so the assertion does not depend on whatever config.yaml the test env has.
    monkeypatch.setattr(thread_runs, "_thread_pricing_map", lambda: {})
    app = _make_app(run_store)

    with TestClient(app) as client:
        response = client.get("/api/threads/thread-1/token-usage")

    assert response.status_code == 200
    assert response.json() == {
        "thread_id": "thread-1",
        **_aggregate_result(),
        "total_batch_items": 0,
        # No batch items ran, so no batch spend to name.
        "batch_items_cost": None,
        "batch_items_promo_cost": None,
        # Per-step costs (fork feature). The mocked aggregate carries no
        # ``by_run``, which is exactly the pre-per-run-aggregation store shape:
        # an empty chart, not an error.
        "steps": [],
        # Nothing has been edited away, so the replaced-spend row is absent
        # rather than a "$0.00 replaced" line on every conversation.
        "superseded_cost": None,
        "superseded_promo_cost": None,
        "superseded_tokens": 0,
        "superseded_runs": 0,
        "context_usage": None,
        # The spend cap is off by default, so the header gets no budget line.
        "spend_budget": None,
        # No workflow child threads link here, so no "Workflow agents" row.
        "delegated": None,
    }
    run_store.aggregate_tokens_by_thread.assert_awaited_once_with("thread-1", include_active=False, user_id=None)
    build_context_usage.assert_awaited_once()


@pytest.mark.parametrize("tracked", [True, False])
def test_thread_token_usage_can_include_active_runs(monkeypatch: pytest.MonkeyPatch, tracked: bool) -> None:
    run_store = _make_run_store()
    build_context_usage = AsyncMock(return_value=None)
    monkeypatch.setattr(thread_runs, "build_context_usage", build_context_usage)
    app = _make_app(run_store)

    app.state.run_events_config = SimpleNamespace(track_token_usage=tracked)
    with TestClient(app) as client:
        response = client.get("/api/threads/thread-1/token-usage?include_active=true")

    assert response.status_code == 200
    assert response.json()["active_usage_tracked"] is tracked
    assert response.json()["total_tokens"] == 150
    run_store.aggregate_tokens_by_thread.assert_awaited_once_with("thread-1", include_active=True, user_id=None)


def _priced_map():
    return build_pricing_map(
        [
            SimpleNamespace(name="lead", model="lead-model", pricing={"currency": "USD", "input_per_million": 5, "output_per_million": 25}),
            SimpleNamespace(name="sub", model="sub-model", pricing={"currency": "USD", "input_per_million": 1, "output_per_million": 4}),
        ],
    )


def _priced_anthropic_map():
    """The fork's direct-Anthropic prices, so the switching-conversation math
    matches real config ($5/25, $3/15, $1/5 per 1M tokens)."""
    return build_pricing_map(
        [
            SimpleNamespace(name="Claude Opus 4.8", model="claude-opus-4-8", pricing={"currency": "USD", "input_per_million": 5, "output_per_million": 25}),
            SimpleNamespace(name="Claude Sonnet 4.6", model="claude-sonnet-4-6", pricing={"currency": "USD", "input_per_million": 3, "output_per_million": 15}),
            SimpleNamespace(name="Claude Haiku 4.5", model="claude-haiku-4-5", pricing={"currency": "USD", "input_per_million": 1, "output_per_million": 5}),
        ],
    )


@pytest.mark.anyio
async def test_cost_tracks_model_switching_across_turns():
    """The 'as the conversation goes on' property: when the selected model changes
    each turn, the cumulative cost is the sum of every turn priced at the model
    that actually ran it — no turn's tokens are cross-attributed to another
    model's rate.

    Unlike ``test_thread_token_usage_computes_model_aware_cost_and_aux`` (which
    prices a *mocked* aggregate), this drives the real cross-run per-model store
    aggregation and feeds it through the same pricing helpers the endpoint uses,
    so it pins the whole store→price chain across a multi-turn thread.
    """
    store = MemoryRunStore()
    thread = "thread-model-switch"

    async def _turn(run_id: str, model_name: str, input_tokens: int, output_tokens: int) -> None:
        total = input_tokens + output_tokens
        await store.put(run_id, thread_id=thread, status="pending", model_name=model_name)
        await store.update_run_completion(
            run_id,
            status="success",
            total_input_tokens=input_tokens,
            total_output_tokens=output_tokens,
            total_tokens=total,
            llm_call_count=1,
            lead_agent_tokens=total,
            subagent_tokens=0,
            middleware_tokens=0,
            token_usage_by_model={model_name: {"input_tokens": input_tokens, "output_tokens": output_tokens, "total_tokens": total}},
            message_count=0,
        )

    # Turn 1 on Opus, turn 2 on Sonnet, turn 3 on Haiku.
    await _turn("t1", "claude-opus-4-8", 1_000_000, 200_000)
    await _turn("t2", "claude-sonnet-4-6", 2_000_000, 400_000)
    await _turn("t3", "claude-haiku-4-5", 3_000_000, 1_000_000)

    agg = await store.aggregate_tokens_by_thread(thread)
    pricing = _priced_anthropic_map()

    # Price exactly as the endpoint does: each per-model bucket at its own rate.
    per_model_cost: dict[str, float] = {}
    total_cost = 0.0
    for model, bucket in agg["by_model"].items():
        price = lookup_pricing(pricing, model)
        assert price is not None, f"no price resolved for {model}"
        cost = token_cost(bucket["input_tokens"], bucket["output_tokens"], price, bucket["cache_read_tokens"])
        per_model_cost[model] = cost
        total_cost += cost

    # Opus 1M@$5 + 0.2M@$25 = 10 ; Sonnet 2M@$3 + 0.4M@$15 = 12 ; Haiku 3M@$1 + 1M@$5 = 8.
    assert per_model_cost["claude-opus-4-8"] == pytest.approx(10.0)
    assert per_model_cost["claude-sonnet-4-6"] == pytest.approx(12.0)
    assert per_model_cost["claude-haiku-4-5"] == pytest.approx(8.0)
    # Cumulative conversation cost is the sum, each turn billed at its own model.
    assert total_cost == pytest.approx(30.0)
    # Each turn contributes exactly one run to its own bucket — no cross-attribution.
    assert {model: bucket["runs"] for model, bucket in agg["by_model"].items()} == {
        "claude-opus-4-8": 1,
        "claude-sonnet-4-6": 1,
        "claude-haiku-4-5": 1,
    }
    assert agg["total_runs"] == 3


def test_thread_token_usage_prices_provider_reported_model_ids(monkeypatch: pytest.MonkeyPatch) -> None:
    """End-to-end regression for "the cost estimate always showed —".

    The store's per-model buckets are keyed by what the *provider* reported
    (``response_metadata.model_name``), not by the id in ``config.yaml``:
    LangChain records the API-resolved model, so Anthropic's undated alias comes
    back as a dated snapshot and OpenRouter appends a ``:variant`` tag. Every
    bucket therefore missed the pricing map and ``total_cost`` stayed ``None``
    while ``currency`` was set — exactly the "—" the header rendered.

    This drives the real endpoint over realistic reported ids across a
    model switch, so a regression in the id resolution fails here and not only
    in the pricing unit tests.
    """
    aux_usage.reset_aux_usage()
    run_store = _make_run_store()
    run_store.aggregate_tokens_by_thread = AsyncMock(
        return_value={
            "total_tokens": 8_600_000,
            "total_input_tokens": 6_000_000,
            "total_output_tokens": 2_600_000,
            "total_runs": 3,
            "by_model": {
                # Turn 1: direct Anthropic, alias resolved to a dated snapshot.
                "claude-opus-4-8-20260115": {"tokens": 1_200_000, "runs": 1, "input_tokens": 1_000_000, "output_tokens": 200_000, "cache_read_tokens": 0},
                # Turn 2: the user switched models mid-conversation.
                "claude-sonnet-4-6-20260115": {"tokens": 2_400_000, "runs": 1, "input_tokens": 2_000_000, "output_tokens": 400_000, "cache_read_tokens": 0},
                # Turn 3: routed through OpenRouter with a variant tag.
                "anthropic/claude-haiku-4-5:nitro": {"tokens": 4_000_000, "runs": 1, "input_tokens": 3_000_000, "output_tokens": 1_000_000, "cache_read_tokens": 0},
            },
            "by_caller": {"lead_agent": 8_600_000, "subagent": 0, "middleware": 0},
        },
    )
    monkeypatch.setattr(thread_runs, "build_context_usage", AsyncMock(return_value=None))
    monkeypatch.setattr(thread_runs, "_thread_pricing_map", _priced_anthropic_map)
    app = _make_app(run_store)

    with TestClient(app) as client:
        data = client.get("/api/threads/thread-1/token-usage").json()

    assert data["currency"] == "USD"
    # Opus 1M@$5 + 0.2M@$25 = 10 ; Sonnet 2M@$3 + 0.4M@$15 = 12 ; Haiku 3M@$1 + 1M@$5 = 8.
    assert data["by_model"]["claude-opus-4-8-20260115"]["cost"] == pytest.approx(10.0)
    assert data["by_model"]["claude-sonnet-4-6-20260115"]["cost"] == pytest.approx(12.0)
    assert data["by_model"]["anthropic/claude-haiku-4-5:nitro"]["cost"] == pytest.approx(8.0)
    assert data["total_cost"] == pytest.approx(30.0)


def _agg_with_models(by_model: dict) -> dict:
    total_in = sum(b["input_tokens"] for b in by_model.values())
    total_out = sum(b["output_tokens"] for b in by_model.values())
    return {
        "total_tokens": total_in + total_out,
        "total_input_tokens": total_in,
        "total_output_tokens": total_out,
        "total_runs": len(by_model),
        "by_model": by_model,
        "by_caller": {"lead_agent": total_in + total_out, "subagent": 0, "middleware": 0},
    }


@pytest.mark.parametrize(
    ("by_model", "expected_cost", "expected_unpriced"),
    [
        # Every model priced → no report, full total.
        (
            {"claude-opus-4-8": {"tokens": 0, "runs": 1, "input_tokens": 1_000_000, "output_tokens": 0, "cache_read_tokens": 0}},
            5.0,
            [],
        ),
        # Nothing priced → the "—" case. The models are named so the operator
        # can tell a missing pricing block from a broken feature.
        (
            {"gpt-5.6-sol": {"tokens": 0, "runs": 1, "input_tokens": 1_000_000, "output_tokens": 0, "cache_read_tokens": 0}},
            None,
            ["gpt-5.6-sol"],
        ),
        # Mixed → the total is real but understates the spend; say so.
        (
            {
                "claude-opus-4-8": {"tokens": 0, "runs": 1, "input_tokens": 1_000_000, "output_tokens": 0, "cache_read_tokens": 0},
                "grok-4.5": {"tokens": 0, "runs": 1, "input_tokens": 500_000, "output_tokens": 0, "cache_read_tokens": 0},
            },
            5.0,
            ["grok-4.5"],
        ),
        # Zero-token buckets are not "unpriced" — nothing was spent on them.
        (
            {
                "claude-opus-4-8": {"tokens": 0, "runs": 1, "input_tokens": 1_000_000, "output_tokens": 0, "cache_read_tokens": 0},
                "idle-model": {"tokens": 0, "runs": 1, "input_tokens": 0, "output_tokens": 0, "cache_read_tokens": 0},
            },
            5.0,
            [],
        ),
    ],
    ids=["all-priced", "none-priced", "partially-priced", "zero-token-bucket-ignored"],
)
def test_thread_token_usage_reports_unpriced_models(monkeypatch, by_model, expected_cost, expected_unpriced):
    """An unexplained "—" is indistinguishable from a broken cost feature.

    The endpoint therefore names any model that burned tokens without a
    configured price, so the UI can point at the model that needs one.
    """
    aux_usage.reset_aux_usage()
    run_store = _make_run_store()
    run_store.aggregate_tokens_by_thread = AsyncMock(return_value=_agg_with_models(by_model))
    monkeypatch.setattr(thread_runs, "build_context_usage", AsyncMock(return_value=None))
    monkeypatch.setattr(thread_runs, "_thread_pricing_map", _priced_anthropic_map)

    with TestClient(_make_app(run_store)) as client:
        data = client.get("/api/threads/thread-1/token-usage").json()

    assert data["unpriced_models"] == expected_unpriced
    if expected_cost is None:
        assert data["total_cost"] is None
    else:
        assert data["total_cost"] == pytest.approx(expected_cost)


def test_a_stream_duplicated_model_id_still_prices_and_is_named_once(monkeypatch):
    """The reported bug, end to end: a doubled id must not blank out the cost.

    Merging a chunk stream concatenates equal ``response_metadata`` strings, so
    a provider that repeats ``model`` on two ``finish_reason`` frames leaves
    ``deepseek/deepseek-v4-prodeepseek/deepseek-v4-pro`` in the bucket key of
    every run already persisted. Those threads must price from the operator's
    configured entry rather than reporting a model id that does not exist.
    """
    aux_usage.reset_aux_usage()
    run_store = _make_run_store()
    run_store.aggregate_tokens_by_thread = AsyncMock(
        return_value=_agg_with_models(
            {"deepseek/deepseek-v4-prodeepseek/deepseek-v4-pro": {"tokens": 0, "runs": 1, "input_tokens": 1_000_000, "output_tokens": 1_000_000, "cache_read_tokens": 0}},
        ),
    )
    monkeypatch.setattr(thread_runs, "build_context_usage", AsyncMock(return_value=None))
    monkeypatch.setattr(
        thread_runs,
        "_thread_pricing_map",
        lambda: build_pricing_map([SimpleNamespace(name="openrouter-deepseek-v4-pro", model="deepseek/deepseek-v4-pro", pricing={"currency": "USD", "input_per_million": 0.44, "output_per_million": 0.87})]),
    )

    with TestClient(_make_app(run_store)) as client:
        data = client.get("/api/threads/thread-1/token-usage").json()

    assert data["unpriced_models"] == []
    assert data["total_cost"] == pytest.approx(1.31)


def test_unpriced_models_empty_when_no_pricing_configured(monkeypatch):
    """With no pricing at all the cost UI is hidden, so the list stays quiet.

    Reporting every model as "unpriced" here would nag operators who simply
    never opted into cost tracking.
    """
    aux_usage.reset_aux_usage()
    run_store = _make_run_store()
    run_store.aggregate_tokens_by_thread = AsyncMock(
        return_value=_agg_with_models(
            {"gpt-5.6-sol": {"tokens": 0, "runs": 1, "input_tokens": 1_000, "output_tokens": 500, "cache_read_tokens": 0}},
        ),
    )
    monkeypatch.setattr(thread_runs, "build_context_usage", AsyncMock(return_value=None))
    monkeypatch.setattr(thread_runs, "_thread_pricing_map", dict)

    with TestClient(_make_app(run_store)) as client:
        data = client.get("/api/threads/thread-1/token-usage").json()

    assert data["currency"] is None
    assert data["total_cost"] is None
    assert data["unpriced_models"] == []


def test_thread_token_usage_computes_model_aware_cost_and_aux():
    """Cost is priced per model (subagent on a cheaper model billed correctly),
    and memory/suggestions LLM calls surface as separate priced aux counters."""
    aux_usage.reset_aux_usage()
    # A memory call on an *unpriced* model → tokens shown, cost null.
    aux_usage.record_aux_usage("thread-cost", "memory", model_name="mem-model", input_tokens=1000, output_tokens=200)
    # A suggestions call on the priced sub-model.
    aux_usage.record_aux_usage("thread-cost", "suggestions", model_name="sub-model", input_tokens=500_000, output_tokens=100_000)

    run_store = MagicMock()
    run_store.aggregate_tokens_by_thread = AsyncMock(
        return_value={
            "total_tokens": 5_000_000,
            "total_input_tokens": 3_000_000,
            "total_output_tokens": 2_000_000,
            "total_runs": 2,
            "by_model": {
                "lead-model": {"tokens": 2_000_000, "runs": 2, "input_tokens": 1_000_000, "output_tokens": 1_000_000, "cache_read_tokens": 0},
                "sub-model": {"tokens": 3_000_000, "runs": 1, "input_tokens": 2_000_000, "output_tokens": 1_000_000, "cache_read_tokens": 0},
            },
            "by_caller": {"lead_agent": 2_000_000, "subagent": 3_000_000, "middleware": 0},
        },
    )
    app = _make_app(run_store)

    try:
        with (
            patch.object(thread_runs, "_thread_pricing_map", side_effect=_priced_map),
            patch.object(thread_runs, "build_context_usage", AsyncMock(return_value=None)),
            TestClient(app) as client,
        ):
            data = client.get("/api/threads/thread-cost/token-usage").json()
    finally:
        aux_usage.reset_aux_usage()

    assert data["currency"] == "USD"
    # lead: 5 + 25 = 30 ; sub: 2*1 + 1*4 = 6 ; run total = 36.
    assert data["total_cost"] == pytest.approx(36.0)
    assert data["by_model"]["lead-model"]["cost"] == pytest.approx(30.0)
    assert data["by_model"]["sub-model"]["cost"] == pytest.approx(6.0)

    # Aux is separate from total_cost.
    assert data["aux"]["memory"]["tokens"] == 1200
    assert data["aux"]["memory"]["cost"] is None  # unpriced memory model
    assert data["aux"]["suggestions"]["calls"] == 1
    # suggestions: 0.5M @ $1/M + 0.1M @ $4/M = 0.5 + 0.4 = 0.9
    assert data["aux"]["suggestions"]["cost"] == pytest.approx(0.9)


def test_thread_token_usage_cost_null_when_no_pricing():
    aux_usage.reset_aux_usage()
    run_store = MagicMock()
    run_store.aggregate_tokens_by_thread = AsyncMock(
        return_value={
            "total_tokens": 100,
            "total_input_tokens": 60,
            "total_output_tokens": 40,
            "total_runs": 1,
            "by_model": {"m": {"tokens": 100, "runs": 1, "input_tokens": 60, "output_tokens": 40, "cache_read_tokens": 0}},
            "by_caller": {"lead_agent": 100, "subagent": 0, "middleware": 0},
        },
    )
    app = _make_app(run_store)
    with (
        patch.object(thread_runs, "_thread_pricing_map", return_value={}),
        patch.object(thread_runs, "build_context_usage", AsyncMock(return_value=None)),
        TestClient(app) as client,
    ):
        data = client.get("/api/threads/thread-x/token-usage").json()
    assert data["total_cost"] is None
    assert data["currency"] is None
    assert data["by_model"]["m"]["cost"] is None


def test_thread_token_usage_serializes_context_percentage(monkeypatch: pytest.MonkeyPatch) -> None:
    run_store = _make_run_store()
    monkeypatch.setattr(
        thread_runs,
        "build_context_usage",
        AsyncMock(
            return_value={
                "token_count": 350,
                "max_context_tokens": 1000,
                "percentage": 35.0,
            }
        ),
    )
    app = _make_app(run_store)

    with TestClient(app) as client:
        response = client.get("/api/threads/thread-1/token-usage")

    assert response.status_code == 200
    assert response.json()["context_usage"] == {
        "token_count": 350,
        "max_context_tokens": 1000,
        "limit_tokens": None,
        "percentage": 35.0,
        "request": None,
        "breakdown": None,
        "compactions": [],
    }


_REQUEST_PAYLOAD = {
    "total_tokens": 420,
    "limit_tokens": 900,
    "percentage": 46.7,
    "masked_results": 2,
    "elided_results": 1,
    "dropped_messages": 4,
    "first_kept_message_id": "h3",
    "model": "provider/model",
}


def test_thread_token_usage_serializes_context_breakdown(monkeypatch: pytest.MonkeyPatch) -> None:
    run_store = _make_run_store()
    breakdown = {
        "total_tokens": 420,
        "percentage": 42.0,
        "remaining_tokens": 580,
        "system_prompt_tokens": 100,
        "builtin_tools_tokens": 40,
        "mcp_tools_tokens": 20,
        "skill_body_tokens": 30,
        "memory_tokens": 10,
        "task_state_tokens": 5,
        "other_injection_tokens": 15,
        "conversation_tokens": 150,
        "tool_result_tokens": 50,
        "model_name": "thread-model",
        "context_window": 1000,
        "captured_at": "2026-11-12T00:00:00+00:00",
    }
    monkeypatch.setattr(
        thread_runs,
        "build_context_usage",
        AsyncMock(return_value={"token_count": 350, "max_context_tokens": 1000, "limit_tokens": 900, "percentage": 46.7, "breakdown": breakdown, "request": _REQUEST_PAYLOAD}),
    )
    app = _make_app(run_store)

    with TestClient(app) as client:
        response = client.get("/api/threads/thread-1/token-usage")

    assert response.status_code == 200
    assert response.json()["context_usage"]["breakdown"] == breakdown
    assert response.json()["context_usage"]["request"] == _REQUEST_PAYLOAD


def test_build_context_usage_payload_estimates_against_the_room_for_one_request() -> None:
    assert context_usage.build_context_usage_payload(token_count=360, budget=ContextBudget(context_window=1200, reserved_output=200)) == {
        "token_count": 360,
        "max_context_tokens": 1200,
        "limit_tokens": 900,
        "percentage": 40.0,
        "request": None,
        "breakdown": None,
        "compactions": [],
    }


def test_build_context_usage_payload_prefers_the_guards_figures() -> None:
    payload = context_usage.build_context_usage_payload(token_count=360, budget=ContextBudget(context_window=1000), request=_REQUEST_PAYLOAD)

    assert payload["percentage"] == _REQUEST_PAYLOAD["percentage"] == 46.7


def test_build_context_usage_payload_counts_an_older_answer_by_its_composition() -> None:
    """A chat from before the guard kept its record: the pill read 2% and the ring 25%."""
    payload = context_usage.build_context_usage_payload(token_count=90, budget=ContextBudget(context_window=1000), breakdown={"total_tokens": 450})

    assert payload["percentage"] == 50.0


def test_build_context_usage_payload_handles_unknown_capacity() -> None:
    assert context_usage.build_context_usage_payload(token_count=350, budget=None) == {
        "token_count": 350,
        "max_context_tokens": None,
        "limit_tokens": None,
        "percentage": None,
        "request": None,
        "breakdown": None,
        "compactions": [],
    }


@pytest.mark.asyncio
async def test_resolve_thread_model_prefers_latest_run() -> None:
    run_store = _make_run_store(model_name="thread-model")
    app_config = SimpleNamespace(models=[SimpleNamespace(name="fallback-model")])

    assert await context_usage._resolve_thread_model_name(run_store, "thread-1", app_config) == "thread-model"


@pytest.mark.asyncio
async def test_resolve_thread_model_falls_back_to_first_configured_model() -> None:
    run_store = _make_run_store()
    app_config = SimpleNamespace(models=[SimpleNamespace(name="fallback-model")])

    assert await context_usage._resolve_thread_model_name(run_store, "thread-1", app_config) == "fallback-model"


@pytest.mark.asyncio
async def test_build_context_usage_counts_materialized_messages(monkeypatch: pytest.MonkeyPatch) -> None:
    messages = [SimpleNamespace(content="hello")]
    mark = {"before_message_id": "h2", "removed_messages": 4, "at": "2026-07-06T00:00:00+00:00"}
    snapshot = SimpleNamespace(values={"messages": messages, "context_compactions": [mark, {"before_message_id": "h3"}, None]})
    accessor = SimpleNamespace(aget=AsyncMock(return_value=snapshot))
    monkeypatch.setattr(
        context_usage,
        "build_thread_checkpoint_state_accessor",
        AsyncMock(return_value=(accessor, {"configurable": {"thread_id": "thread-1"}})),
    )
    model_config = SimpleNamespace(num_ctx=1000, num_predict=200)
    app_config = SimpleNamespace(
        models=[SimpleNamespace(name="fallback-model")],
        get_model_config=lambda name: model_config if name == "thread-model" else None,
    )
    monkeypatch.setattr(context_usage, "get_config", lambda: app_config)
    monkeypatch.setattr(context_usage, "_count_messages_approximately", lambda value: 250 if value == messages else 0)

    result = await context_usage.build_context_usage(
        request=SimpleNamespace(app=SimpleNamespace()),
        thread_id="thread-1",
        run_store=_make_run_store(model_name="thread-model"),
    )

    # Ollama's num_ctx counts, and the reply and the guard's margin come off it.
    assert result == {
        "token_count": 250,
        "max_context_tokens": 1000,
        "limit_tokens": 720,
        "percentage": 34.7,
        "request": None,
        "breakdown": None,
        # A record another version wrote without all its parts is left out.
        "compactions": [mark],
    }


def _snapshot_message(**counts) -> AIMessage:
    from deerflow.agents.middlewares.context_usage_middleware import CONTEXT_USAGE_KEY

    snapshot = {
        "system_prompt_tokens": 100,
        "builtin_tools_tokens": 40,
        "mcp_tools_tokens": 20,
        "skill_body_tokens": 30,
        "memory_tokens": 10,
        "task_state_tokens": 5,
        "other_injection_tokens": 15,
        "conversation_tokens": 150,
        "tool_result_tokens": 50,
        "model_name": "thread-model",
        "context_window": 1000,
        "captured_at": "2026-11-12T00:00:00+00:00",
        **counts,
    }
    return AIMessage(content="done", id="ai-1", additional_kwargs={CONTEXT_USAGE_KEY: snapshot})


@pytest.mark.asyncio
async def test_build_context_usage_reads_the_last_stamped_snapshot(monkeypatch: pytest.MonkeyPatch) -> None:
    from langchain_core.messages import HumanMessage

    older = _snapshot_message(conversation_tokens=1)
    newer = _snapshot_message(conversation_tokens=2)
    messages = [HumanMessage(content="hi"), older, newer]
    monkeypatch.setattr(
        context_usage,
        "build_thread_checkpoint_state_accessor",
        AsyncMock(return_value=(SimpleNamespace(aget=AsyncMock(return_value=SimpleNamespace(values={"messages": messages}))), {})),
    )
    model_config = SimpleNamespace(context_window=1000)
    monkeypatch.setattr(
        context_usage,
        "get_config",
        lambda: SimpleNamespace(models=[SimpleNamespace(name="fallback-model")], get_model_config=lambda name: model_config),
    )
    monkeypatch.setattr(context_usage, "_count_messages_approximately", lambda value: 250)

    result = await context_usage.build_context_usage(request=SimpleNamespace(app=SimpleNamespace()), thread_id="thread-1", run_store=_make_run_store(model_name="thread-model"))

    assert result["token_count"] == 250
    assert result["breakdown"]["total_tokens"] == 272
    assert result["breakdown"]["percentage"] == 27.2
    assert result["breakdown"]["remaining_tokens"] == 728
    assert result["breakdown"]["conversation_tokens"] == 2
    assert result["breakdown"]["model_name"] == "thread-model"


@pytest.mark.asyncio
@pytest.mark.parametrize(("other_model", "named"), [("other/model", "provider/model"), ("provider/model", None)], ids=["one entry", "two entries"])
async def test_the_recorded_limit_names_no_model_that_two_entries_share(monkeypatch: pytest.MonkeyPatch, other_model: str, named: str | None) -> None:
    """Two entries can serve one provider model with different windows. The ring
    applied the limit of the one that answered to the other as well."""
    accessor = SimpleNamespace(aget=AsyncMock(return_value=SimpleNamespace(values={"messages": [_fit_ai()]})))
    monkeypatch.setattr(context_usage, "build_thread_checkpoint_state_accessor", AsyncMock(return_value=(accessor, {})))
    models = [SimpleNamespace(name="big", model="provider/model"), SimpleNamespace(name="small", model=other_model)]
    monkeypatch.setattr(context_usage, "get_config", lambda: SimpleNamespace(models=models, get_model_config=lambda name: None))

    result = await context_usage.build_context_usage(request=SimpleNamespace(), thread_id="thread-1", run_store=_make_run_store(model_name="big"))

    assert result["request"] == {**_REQUEST_PAYLOAD, "model": named}


@pytest.mark.asyncio
async def test_build_context_usage_breakdown_is_null_without_a_snapshot(monkeypatch: pytest.MonkeyPatch) -> None:
    from langchain_core.messages import AIMessage, HumanMessage

    messages = [HumanMessage(content="hi"), AIMessage(content="plain", id="ai-1")]
    monkeypatch.setattr(
        context_usage,
        "build_thread_checkpoint_state_accessor",
        AsyncMock(return_value=(SimpleNamespace(aget=AsyncMock(return_value=SimpleNamespace(values={"messages": messages}))), {})),
    )
    monkeypatch.setattr(context_usage, "get_config", lambda: SimpleNamespace(models=[], get_model_config=lambda name: None))
    monkeypatch.setattr(context_usage, "_count_messages_approximately", lambda value: 10)

    result = await context_usage.build_context_usage(request=SimpleNamespace(app=SimpleNamespace()), thread_id="thread-1", run_store=_make_run_store())

    assert result["token_count"] == 10
    assert result["breakdown"] is None


@pytest.mark.asyncio
async def test_build_context_usage_skips_a_malformed_snapshot(monkeypatch: pytest.MonkeyPatch) -> None:
    from langchain_core.messages import AIMessage

    from deerflow.agents.middlewares.context_usage_middleware import CONTEXT_USAGE_KEY

    forged = AIMessage(content="done", id="ai-1", additional_kwargs={CONTEXT_USAGE_KEY: {"conversation_tokens": -5}})
    monkeypatch.setattr(
        context_usage,
        "build_thread_checkpoint_state_accessor",
        AsyncMock(return_value=(SimpleNamespace(aget=AsyncMock(return_value=SimpleNamespace(values={"messages": [forged]}))), {})),
    )
    monkeypatch.setattr(context_usage, "get_config", lambda: SimpleNamespace(models=[], get_model_config=lambda name: None))
    monkeypatch.setattr(context_usage, "_count_messages_approximately", lambda value: 10)

    result = await context_usage.build_context_usage(request=SimpleNamespace(app=SimpleNamespace()), thread_id="thread-1", run_store=_make_run_store())

    assert result["breakdown"] is None


@pytest.mark.asyncio
async def test_build_context_usage_returns_none_when_checkpoint_read_fails(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        context_usage,
        "build_thread_checkpoint_state_accessor",
        AsyncMock(side_effect=RuntimeError("checkpoint unavailable")),
    )
    monkeypatch.setattr(context_usage, "get_config", lambda: SimpleNamespace())

    result = await context_usage.build_context_usage(
        request=SimpleNamespace(app=SimpleNamespace()),
        thread_id="thread-1",
        run_store=_make_run_store(),
    )

    assert result is None


def _promo_pricing_map() -> dict:
    """One discounted model beside a full-price one.

    Mirrors the shipped bundle, where only some entries carry a live promo — the
    interesting case is a thread that mixes both, because the promo total has to
    bill the undiscounted model at its ordinary rate.
    """
    return build_pricing_map(
        [
            SimpleNamespace(
                name="glm-5.2",
                model="z-ai/glm-5.2",
                pricing={
                    "currency": "USD",
                    "input_per_million": 1.15,
                    "output_per_million": 3.6,
                    "promo_input_per_million": 0.28,
                    "promo_output_per_million": 0.87,
                },
            ),
            SimpleNamespace(name="opus", model="claude-opus-5", pricing={"currency": "USD", "input_per_million": 5.0, "output_per_million": 25.0}),
        ],
    )


def test_promo_total_cost_prices_the_thread_at_the_live_discount(monkeypatch):
    """`total_cost` stays the standard rate; `promo_total_cost` is what you pay now.

    Both numbers cover the *whole* thread — a model with no promo contributes
    its ordinary cost to both totals, so the pair is always comparable rather
    than being a discounted subtotal next to a full total.
    """
    aux_usage.reset_aux_usage()
    run_store = _make_run_store()
    run_store.aggregate_tokens_by_thread = AsyncMock(
        return_value=_agg_with_models(
            {
                "z-ai/glm-5.2": {"tokens": 2_000_000, "runs": 1, "input_tokens": 1_000_000, "output_tokens": 1_000_000, "cache_read_tokens": 0},
                "claude-opus-5": {"tokens": 2_000_000, "runs": 1, "input_tokens": 1_000_000, "output_tokens": 1_000_000, "cache_read_tokens": 0},
            }
        )
    )
    monkeypatch.setattr(thread_runs, "build_context_usage", AsyncMock(return_value=None))
    monkeypatch.setattr(thread_runs, "_thread_pricing_map", _promo_pricing_map)
    app = _make_app(run_store)

    with TestClient(app) as client:
        data = client.get("/api/threads/thread-1/token-usage").json()

    # standard: GLM 1.15 + 3.6 = 4.75 ; Opus 5 + 25 = 30 -> 34.75
    assert data["total_cost"] == pytest.approx(34.75)
    # promo: GLM 0.28 + 0.87 = 1.15 ; Opus undiscounted 30 -> 31.15
    assert data["promo_total_cost"] == pytest.approx(31.15)


def test_promo_total_cost_is_null_when_nothing_in_the_thread_is_discounted(monkeypatch):
    """No promo anywhere means one price, not the same number printed twice."""
    aux_usage.reset_aux_usage()
    run_store = _make_run_store()
    run_store.aggregate_tokens_by_thread = AsyncMock(return_value=_agg_with_models({"claude-opus-5": {"tokens": 2_000_000, "runs": 1, "input_tokens": 1_000_000, "output_tokens": 1_000_000, "cache_read_tokens": 0}}))
    monkeypatch.setattr(thread_runs, "build_context_usage", AsyncMock(return_value=None))
    monkeypatch.setattr(thread_runs, "_thread_pricing_map", _promo_pricing_map)
    app = _make_app(run_store)

    with TestClient(app) as client:
        data = client.get("/api/threads/thread-1/token-usage").json()

    assert data["total_cost"] == pytest.approx(30.0)
    assert data["promo_total_cost"] is None


def test_promo_total_cost_is_null_when_no_pricing_is_configured(monkeypatch):
    aux_usage.reset_aux_usage()
    run_store = _make_run_store()
    run_store.aggregate_tokens_by_thread = AsyncMock(return_value=_agg_with_models({"z-ai/glm-5.2": {"tokens": 2_000_000, "runs": 1, "input_tokens": 1_000_000, "output_tokens": 1_000_000, "cache_read_tokens": 0}}))
    monkeypatch.setattr(thread_runs, "build_context_usage", AsyncMock(return_value=None))
    monkeypatch.setattr(thread_runs, "_thread_pricing_map", dict)
    app = _make_app(run_store)

    with TestClient(app) as client:
        data = client.get("/api/threads/thread-1/token-usage").json()

    assert data["total_cost"] is None
    assert data["promo_total_cost"] is None


def test_promo_total_is_model_aware_across_lead_subagent_and_aux(monkeypatch):
    """Ultra mode: lead, subagent, and aux sinks each priced at their own rate.

    The whole point of the per-thread subagent override is that a run mixes
    models, so a single headline rate would be wrong in both directions. This
    drives the real endpoint over the ids providers actually report (a dated
    Anthropic snapshot for the lead, an OpenRouter `:variant` slug for the
    discounted subagent) and asserts the discount lands on the subagent's tokens
    only — never smeared across the lead's, and never dropped because the lead
    happens to be undiscounted.
    """
    aux_usage.reset_aux_usage()
    run_store = _make_run_store()
    run_store.aggregate_tokens_by_thread = AsyncMock(
        return_value=_agg_with_models(
            {
                # Lead: full-price Opus, reported as its dated snapshot.
                "claude-opus-5-20260115": {"tokens": 1_100_000, "runs": 1, "input_tokens": 1_000_000, "output_tokens": 100_000, "cache_read_tokens": 0},
                # Subagent: the discounted GLM, routed with a variant tag.
                "z-ai/glm-5.2:floor": {"tokens": 3_000_000, "runs": 1, "input_tokens": 2_000_000, "output_tokens": 1_000_000, "cache_read_tokens": 0},
            }
        )
    )
    # Memory extraction on the discounted model; suggestions on the full-price one.
    aux_usage.record_aux_usage("thread-1", "memory", model_name="z-ai/glm-5.2", input_tokens=1_000_000, output_tokens=0)
    aux_usage.record_aux_usage("thread-1", "suggestions", model_name="claude-opus-5", input_tokens=1_000_000, output_tokens=0)
    monkeypatch.setattr(thread_runs, "build_context_usage", AsyncMock(return_value=None))
    monkeypatch.setattr(thread_runs, "_thread_pricing_map", _promo_pricing_map)
    app = _make_app(run_store)

    with TestClient(app) as client:
        data = client.get("/api/threads/thread-1/token-usage").json()

    # Lead (standard only): 1M@$5 + 0.1M@$25 = 7.5
    assert data["by_model"]["claude-opus-5-20260115"]["cost"] == pytest.approx(7.5)
    # Subagent standard: 2M@$1.15 + 1M@$3.6 = 5.9 ; promo: 2M@$0.28 + 1M@$0.87 = 1.43
    assert data["by_model"]["z-ai/glm-5.2:floor"]["cost"] == pytest.approx(5.9)
    assert data["total_cost"] == pytest.approx(13.4)
    assert data["promo_total_cost"] == pytest.approx(8.93)
    # The lead's 7.5 is untouched by the discount — the delta is exactly the
    # subagent's saving, not a fraction of the whole thread.
    assert data["total_cost"] - data["promo_total_cost"] == pytest.approx(5.9 - 1.43)

    # Aux sinks follow the same per-model rule.
    assert data["aux"]["memory"]["cost"] == pytest.approx(1.15)
    assert data["aux"]["memory"]["promo_cost"] == pytest.approx(0.28)
    assert data["aux"]["suggestions"]["cost"] == pytest.approx(5.0)
    assert data["aux"]["suggestions"]["promo_cost"] is None


def test_unpriced_subagent_model_does_not_break_the_promo_total(monkeypatch):
    """A local subagent contributes 0 to both totals and is still named."""
    aux_usage.reset_aux_usage()
    run_store = _make_run_store()
    run_store.aggregate_tokens_by_thread = AsyncMock(
        return_value=_agg_with_models(
            {
                "z-ai/glm-5.2": {"tokens": 2_000_000, "runs": 1, "input_tokens": 1_000_000, "output_tokens": 1_000_000, "cache_read_tokens": 0},
                "qwen3:32b": {"tokens": 500_000, "runs": 1, "input_tokens": 400_000, "output_tokens": 100_000, "cache_read_tokens": 0},
            }
        )
    )
    monkeypatch.setattr(thread_runs, "build_context_usage", AsyncMock(return_value=None))
    monkeypatch.setattr(thread_runs, "_thread_pricing_map", _promo_pricing_map)
    app = _make_app(run_store)

    with TestClient(app) as client:
        data = client.get("/api/threads/thread-1/token-usage").json()

    assert data["total_cost"] == pytest.approx(4.75)
    assert data["promo_total_cost"] == pytest.approx(1.15)
    assert data["unpriced_models"] == ["qwen3:32b"]


def test_spend_budget_block_reports_remaining_headroom(monkeypatch):
    """The header's budget line (roadmap item 2): what is left, per window."""
    from app.gateway.spend_budget import SpendBudgetStatus, SpendLimitStatus

    aux_usage.reset_aux_usage()
    run_store = _make_run_store()
    monkeypatch.setattr(thread_runs, "build_context_usage", AsyncMock(return_value=None))
    monkeypatch.setattr(thread_runs, "_thread_pricing_map", lambda: {})
    monkeypatch.setattr(
        thread_runs,
        "resolve_run_spend_budget",
        AsyncMock(
            return_value=SpendBudgetStatus(
                active=True,
                currency="USD",
                limits=(SpendLimitStatus("daily", 10.0, 8.5), SpendLimitStatus("weekly", 50.0, 12.0)),
                warn_threshold=0.8,
                hard_stop_threshold=1.0,
            )
        ),
    )
    app = _make_app(run_store)

    with TestClient(app) as client:
        data = client.get("/api/threads/thread-1/token-usage").json()

    budget = data["spend_budget"]
    assert budget["currency"] == "USD"
    assert budget["exceeded"] is False
    assert budget["limits"][0] == {"period": "daily", "limit": 10.0, "spent": 8.5, "remaining": 1.5, "fraction": 0.85}
    assert budget["limits"][1]["remaining"] == 38.0


def test_spend_budget_block_is_absent_when_the_cap_is_not_enforceable(monkeypatch):
    """Feature off / nothing priced / memory backend all render no budget line."""
    from app.gateway import spend_budget as sb

    aux_usage.reset_aux_usage()
    run_store = _make_run_store()
    monkeypatch.setattr(thread_runs, "build_context_usage", AsyncMock(return_value=None))
    monkeypatch.setattr(thread_runs, "_thread_pricing_map", lambda: {})
    monkeypatch.setattr(
        thread_runs,
        "resolve_run_spend_budget",
        AsyncMock(return_value=sb.inactive_status(SpendBudgetConfig(), sb.DISABLED_NO_PRICING)),
    )
    app = _make_app(run_store)

    with TestClient(app) as client:
        data = client.get("/api/threads/thread-1/token-usage").json()

    assert data["spend_budget"] is None


def test_every_chat_aux_sink_is_priced_at_its_own_model():
    """The whole "what has this chat cost me" picture, in one thread.

    The header's job is to account for **everything one conversation spends**,
    and a conversation spends money in five places that are priced separately:
    the lead model, an Ultra-mode subagent on a different model, background
    memory extraction, the follow-up suggestions call, the composer's draft
    polish, and the per-turn goal check. The last two used to be spent with
    nothing counting them at all — a header total quietly lower than the money
    that left the account, with no note explaining the gap.

    Each sink is billed at the rate of the model that actually served it, which
    is the property that makes the cheap-auxiliary-model advice in FORK.md
    ("set input_polish.model_name to your cheapest model") visible as a saving
    rather than smeared across the lead's rate.
    """
    aux_usage.reset_aux_usage()
    # Memory on an unpriced local model: real electricity, no configured price.
    aux_usage.record_aux_usage("thread-all", "memory", model_name="ollama-model", input_tokens=1000, output_tokens=200)
    # Suggestions and the goal check on the cheap model; polish on the cheap one too.
    aux_usage.record_aux_usage("thread-all", "suggestions", model_name="sub-model", input_tokens=500_000, output_tokens=100_000)
    aux_usage.record_aux_usage("thread-all", "input_polish", model_name="sub-model", input_tokens=200_000, output_tokens=50_000)
    aux_usage.record_aux_usage("thread-all", "goal", model_name="lead-model", input_tokens=100_000, output_tokens=10_000)

    run_store = MagicMock()
    run_store.aggregate_tokens_by_thread = AsyncMock(
        return_value={
            "total_tokens": 5_000_000,
            "total_input_tokens": 3_000_000,
            "total_output_tokens": 2_000_000,
            "total_runs": 2,
            "by_model": {
                "lead-model": {"tokens": 2_000_000, "runs": 2, "input_tokens": 1_000_000, "output_tokens": 1_000_000, "cache_read_tokens": 0},
                "sub-model": {"tokens": 3_000_000, "runs": 1, "input_tokens": 2_000_000, "output_tokens": 1_000_000, "cache_read_tokens": 0},
            },
            "by_caller": {"lead_agent": 2_000_000, "subagent": 3_000_000, "middleware": 0},
        },
    )
    app = _make_app(run_store)

    try:
        with (
            patch.object(thread_runs, "_thread_pricing_map", side_effect=_priced_map),
            patch.object(thread_runs, "build_context_usage", AsyncMock(return_value=None)),
            TestClient(app) as client,
        ):
            data = client.get("/api/threads/thread-all/token-usage").json()
    finally:
        aux_usage.reset_aux_usage()

    # Runs: lead 1M@$5 + 1M@$25 = 30 ; sub 2M@$1 + 1M@$4 = 6.
    assert data["total_cost"] == pytest.approx(36.0)

    aux = data["aux"]
    assert set(aux) == {"memory", "suggestions", "input_polish", "goal"}
    # Unpriced sink: tokens are still reported, cost stays null rather than 0 —
    # "nothing could price this" is a different claim from "this was free".
    assert aux["memory"]["tokens"] == 1200
    assert aux["memory"]["cost"] is None
    # suggestions on sub-model: 0.5M@$1 + 0.1M@$4 = 0.9
    assert aux["suggestions"]["cost"] == pytest.approx(0.9)
    # input_polish on sub-model: 0.2M@$1 + 0.05M@$4 = 0.4
    assert aux["input_polish"]["cost"] == pytest.approx(0.4)
    # goal on lead-model: 0.1M@$5 + 0.01M@$25 = 0.75 — NOT the sub-model rate.
    assert aux["goal"]["cost"] == pytest.approx(0.75)


def test_aux_sinks_survive_a_gateway_restart_at_the_endpoint(tmp_path, monkeypatch):
    """Reopening a thread after a restart must not make it look cheaper.

    The runs half is durable because it lives in the run store; this is the aux
    half, driven through the real endpoint so a regression in the registry's
    hydrate-on-read path fails here and not only in the registry's own tests.

    ``conftest`` points the aux store at ``DEER_FLOW_AUX_USAGE_DB=0`` (durability
    off) so the rest of the suite stays off the disk; this test is about
    durability, so it opts into a real per-test SQLite file. Without that
    override it passes for the wrong reason — an empty registry equals an empty
    registry.
    """
    from app.gateway import spend_budget as sb

    monkeypatch.setenv("DEER_FLOW_AUX_USAGE_DB", str(tmp_path / "aux_usage.sqlite3"))
    aux_usage.reset_aux_usage()
    run_store = _make_run_store()
    # No cap configured; injected rather than resolved so the test does not
    # reach for an ambient config.yaml (which CI does not have).
    inactive = sb.inactive_status(SpendBudgetConfig(), sb.DISABLED_NO_PRICING)

    def read() -> dict:
        app = _make_app(run_store)
        with (
            patch.object(thread_runs, "_thread_pricing_map", side_effect=_priced_map),
            patch.object(thread_runs, "build_context_usage", AsyncMock(return_value=None)),
            patch.object(thread_runs, "resolve_run_spend_budget", AsyncMock(return_value=inactive)),
            TestClient(app) as client,
        ):
            return client.get("/api/threads/thread-restart/token-usage").json()

    try:
        for category, model in (("input_polish", "sub-model"), ("goal", "lead-model")):
            aux_usage.record_aux_usage("thread-restart", category, model_name=model, input_tokens=200_000, output_tokens=50_000)
        before = read()["aux"]

        # The "closed the laptop" shape: cache and store handle dropped, the
        # SQLite file left on disk exactly as a restart leaves it.
        aux_usage.reset_aux_usage_cache()

        assert read()["aux"] == before
        assert before["input_polish"]["cost"] == pytest.approx(0.4)
    finally:
        aux_usage.reset_aux_usage()


def _stamped_ai(*, tokens: int = 10, window: int = 100) -> AIMessage:
    return AIMessage(
        content="answer",
        additional_kwargs={
            CONTEXT_USAGE_KEY: {
                "conversation_tokens": tokens,
                "context_window": window,
                "model_name": "thread-model",
                "captured_at": "2026-11-13T00:00:00+00:00",
            }
        },
    )


def _fit_ai(**changes) -> AIMessage:
    stamp = {"total": 420, "limit": 900, "masked_results": 2, "elided_results": 1, "dropped_messages": 4, "first_kept_message_id": "h3", "model": "provider/model", **changes}
    return AIMessage(content="answer", additional_kwargs={REQUEST_FIT_KEY: stamp})


def test_read_request_fit_follows_the_same_rule_as_the_breakdown() -> None:
    assert _read_request_fit([HumanMessage(content="q"), _fit_ai(total=1), HumanMessage(content="q2"), _fit_ai()]) == _REQUEST_PAYLOAD
    assert _read_request_fit([_fit_ai(), HumanMessage(content="next")]) == _REQUEST_PAYLOAD
    assert _read_request_fit([_fit_ai(), AIMessage(content="an answer without a record")]) is None
    assert _read_request_fit([HumanMessage(content="q")]) is None


def test_tool_results_after_the_last_answer_are_added_to_its_figures() -> None:
    """``ask_clarification`` and a stopped run end on a tool result. Dropping the
    record there made a chat at 45% read 0.2% until the next answer."""
    question = ToolMessage(content="Which of the two did you mean? " * 20, name="ask_clarification", tool_call_id="call-1")
    added = count_request_tokens([question])
    assert added > 100

    fit = _read_request_fit([_fit_ai(), question, HumanMessage(content="the first")])
    assert fit == {**_REQUEST_PAYLOAD, "total_tokens": 420 + added, "percentage": round((420 + added) / 900 * 100, 1)}

    breakdown = _read_context_usage_breakdown([HumanMessage(content="q"), _stamped_ai(tokens=10), question])
    assert (breakdown["conversation_tokens"], breakdown["tool_result_tokens"], breakdown["total_tokens"]) == (10, added, 10 + added)


def test_read_request_fit_reads_a_refusal_as_more_than_full() -> None:
    assert _read_request_fit([_fit_ai(total=1800)])["percentage"] == 200.0


@pytest.mark.parametrize(
    "changes",
    [{"total": -1}, {"total": "420"}, {"limit": 0}, {"limit": None}, {"dropped_messages": True}, {"first_kept_message_id": 3}, {"model": ["x"]}],
    ids=lambda changes: repr(changes),
)
def test_read_request_fit_skips_a_malformed_stamp(changes: dict) -> None:
    """Checkpoints written by other versions or integrations are untrusted."""
    assert _read_request_fit([_fit_ai(**changes)]) is None


def test_read_breakdown_returns_the_newest_stamped_response() -> None:
    messages = [
        HumanMessage(content="q1"),
        _stamped_ai(tokens=10, window=100),
        HumanMessage(content="q2"),
        _stamped_ai(tokens=20, window=200),
    ]

    payload = _read_context_usage_breakdown(messages)

    assert payload is not None
    assert payload["total_tokens"] == 20
    assert payload["context_window"] == 200


def test_read_breakdown_keeps_the_last_request_across_a_new_user_turn() -> None:
    messages = [HumanMessage(content="q"), _stamped_ai(tokens=10), HumanMessage(content="next")]

    assert _read_context_usage_breakdown(messages) is not None


def test_read_breakdown_skips_a_snapshot_the_context_has_grown_past() -> None:
    messages = [
        HumanMessage(content="q"),
        _stamped_ai(),
        ToolMessage(content="result", tool_call_id="call-1"),
        AIMessage(content="an answer without a snapshot"),
    ]

    assert _read_context_usage_breakdown(messages) is None


def test_thread_token_usage_adds_batch_items_as_subagent_work(monkeypatch: pytest.MonkeyPatch) -> None:
    run_store = _make_run_store()
    monkeypatch.setattr(thread_runs, "build_context_usage", AsyncMock(return_value=None))
    app = _make_app(run_store)
    monkeypatch.setattr(thread_runs, "_thread_pricing_map", dict)
    batch_repo = MagicMock()
    batch_repo.list_item_token_usage = AsyncMock(
        return_value=[
            {"item_id": "item-1", "model_name": "model-a", "at": None, "input_tokens": 200, "output_tokens": 60, "total_tokens": 260, "cache_read_tokens": 0},
            # The same item's retry: one item, two attempts.
            {"item_id": "item-1", "model_name": "model-a", "at": None, "input_tokens": 100, "output_tokens": 40, "total_tokens": 140, "cache_read_tokens": 0},
            {"item_id": "item-2", "model_name": None, "at": None, "input_tokens": 8, "output_tokens": 2, "total_tokens": 10, "cache_read_tokens": 0},
        ]
    )
    app.state.subagent_batch_repo = batch_repo

    with TestClient(app) as client:
        response = client.get("/api/threads/thread-1/token-usage")

    assert response.status_code == 200
    data = response.json()
    assert data["total_tokens"] == 150 + 410
    assert data["total_input_tokens"] == 90 + 308
    assert data["total_output_tokens"] == 60 + 102
    assert data["total_runs"] == 2
    assert data["total_batch_items"] == 2
    # Fork: each model row also carries its input/output/cache split and cost.
    assert data["by_model"] == {
        "unknown": {"tokens": 150 + 10, "runs": 2, "input_tokens": 90 + 8, "output_tokens": 60 + 2, "cache_read_tokens": 0, "cost": None},
        "model-a": {"tokens": 400, "runs": 0, "input_tokens": 300, "output_tokens": 100, "cache_read_tokens": 0, "cost": None},
    }
    assert data["by_caller"] == {"lead_agent": 120, "subagent": 25 + 410, "middleware": 5}
    batch_repo.list_item_token_usage.assert_awaited_once_with(user_id=None, thread_id="thread-1")


@pytest.mark.parametrize("with_runs", [True, False], ids=["runs-and-batch", "batch-only"])
def test_batch_items_are_priced_once_and_named_apart_from_the_steps(monkeypatch: pytest.MonkeyPatch, with_runs: bool) -> None:
    """Batch spend is inside the total, outside the steps, and never billed twice.

    The batch-only case has no ``by_run`` rows, which is also the shape of a
    store that predates them: the fallback that prices the per-model aggregate
    must not see the batch tokens.
    """
    aux_usage.reset_aux_usage()
    run_usage = {"input_tokens": 1_000_000, "output_tokens": 0, "cache_read_tokens": 0}
    agg = _agg_with_models({"lead-model": {"tokens": 1_000_000, "runs": 1, **run_usage}} if with_runs else {})
    if with_runs:
        agg["by_run"] = [{"run_id": "r1", "created_at": "2026-12-01T00:00:00+00:00", "tokens": 1_000_000, "by_model": {"lead-model": {"total_tokens": 1_000_000, **run_usage}}}]
    run_store = _make_run_store()
    run_store.aggregate_tokens_by_thread = AsyncMock(return_value=agg)
    monkeypatch.setattr(thread_runs, "build_context_usage", AsyncMock(return_value=None))
    monkeypatch.setattr(thread_runs, "_thread_pricing_map", _priced_map)
    app = _make_app(run_store)
    app.state.subagent_batch_repo = MagicMock()
    app.state.subagent_batch_repo.list_item_token_usage = AsyncMock(
        return_value=[
            {"item_id": "item-1", "model_name": "sub-model", "at": None, "input_tokens": 2_000_000, "output_tokens": 500_000, "total_tokens": 2_500_000, "cache_read_tokens": 0},
            {"item_id": "item-2", "model_name": "local-model", "at": None, "input_tokens": 10, "output_tokens": 0, "total_tokens": 10, "cache_read_tokens": 0},
        ]
    )

    with TestClient(app) as client:
        data = client.get("/api/threads/thread-1/token-usage").json()

    # sub-model: 2M@$1 + 0.5M@$4 = 4; the lead's run: 1M@$5 = 5.
    steps_cost = sum(step["cost"] for step in data["steps"])
    assert steps_cost == pytest.approx(5.0 if with_runs else 0.0)
    assert data["batch_items_cost"] == pytest.approx(4.0)
    assert data["batch_items_promo_cost"] is None
    assert data["total_cost"] == pytest.approx(steps_cost + 4.0)
    assert data["by_model"]["sub-model"]["cost"] == pytest.approx(4.0)
    assert data["unpriced_models"] == ["local-model"]
    assert data["total_batch_items"] == 2


@pytest.mark.asyncio
async def test_thread_omits_batch_item_with_only_missing_usage(batch_repository, monkeypatch: pytest.MonkeyPatch) -> None:
    await create_batch(batch_repository, count=1)
    [item] = await batch_repository.claim_items(now=datetime.now(UTC), lease_owner="worker", lease_seconds=60, limit=1)
    assert await finalize_item(batch_repository, item["id"], owner="worker", succeeded=True, missing_usage={"actual": 1})

    monkeypatch.setattr(thread_runs, "build_context_usage", AsyncMock(return_value=None))
    app = _make_app(MemoryRunStore())
    app.state.subagent_batch_repo = batch_repository
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get("/api/threads/thread-1/token-usage")

    assert response.status_code == 200
    data = response.json()
    assert data["total_batch_items"] == data["total_runs"] == data["total_tokens"] == 0
    assert data["by_model"] == {}


@pytest.mark.asyncio
async def test_thread_token_usage_http_includes_settled_non_success_runs(monkeypatch: pytest.MonkeyPatch) -> None:
    """HTTP route must return tokens from interrupted, timed-out, and paused runs."""
    run_store = MemoryRunStore()
    await run_store.put("r-success", thread_id="thread-1", status="pending", model_name="m-lead")
    await run_store.update_run_completion(
        "r-success",
        status="success",
        total_input_tokens=60,
        total_output_tokens=40,
        total_tokens=100,
        lead_agent_tokens=100,
        token_usage_by_model={"m-lead": {"input_tokens": 60, "output_tokens": 40, "total_tokens": 100}},
    )
    await run_store.put("r-interrupted", thread_id="thread-1", status="pending", model_name="m-lead")
    await run_store.update_run_completion(
        "r-interrupted",
        status="interrupted",
        total_input_tokens=30,
        total_output_tokens=20,
        total_tokens=50,
        lead_agent_tokens=35,
        subagent_tokens=15,
        token_usage_by_model={"m-lead": {"input_tokens": 30, "output_tokens": 20, "total_tokens": 50}},
    )
    await run_store.put("r-timeout", thread_id="thread-1", status="pending", model_name="m-timeout")
    await run_store.update_run_completion(
        "r-timeout",
        status="timeout",
        total_input_tokens=20,
        total_output_tokens=10,
        total_tokens=30,
        lead_agent_tokens=30,
        token_usage_by_model={"m-timeout": {"input_tokens": 20, "output_tokens": 10, "total_tokens": 30}},
    )
    await run_store.put("r-paused", thread_id="thread-1", status="pending", model_name="m-pause")
    await run_store.update_run_completion(
        "r-paused",
        status="waiting_for_input",
        total_input_tokens=15,
        total_output_tokens=5,
        total_tokens=20,
        lead_agent_tokens=20,
        token_usage_by_model={"m-pause": {"input_tokens": 15, "output_tokens": 5, "total_tokens": 20}},
    )
    await run_store.put("r-running", thread_id="thread-1", status="pending", model_name="m-active")
    await run_store.update_status("r-running", "running")
    await run_store.update_run_progress(
        "r-running",
        total_input_tokens=7,
        total_output_tokens=3,
        total_tokens=10,
        lead_agent_tokens=10,
        token_usage_by_model={"m-active": {"input_tokens": 7, "output_tokens": 3, "total_tokens": 10}},
    )
    await run_store.put("r-pending", thread_id="thread-other", status="pending", model_name="m-pending")

    monkeypatch.setattr(thread_runs, "build_context_usage", AsyncMock(return_value=None))
    app = _make_app(run_store)

    with TestClient(app) as client:
        settled_resp = client.get("/api/threads/thread-1/token-usage")
        active_resp = client.get("/api/threads/thread-1/token-usage?include_active=true")

    assert settled_resp.status_code == 200
    settled = settled_resp.json()
    assert settled["total_runs"] == 4
    assert settled["total_tokens"] == 200
    assert settled["total_input_tokens"] == 125
    assert settled["total_output_tokens"] == 75
    assert settled["by_caller"] == {"lead_agent": 185, "subagent": 15, "middleware": 0}
    # Fork: each model row also carries its input/output/cache split and cost.
    assert {model: {"tokens": row["tokens"], "runs": row["runs"]} for model, row in settled["by_model"].items()} == {
        "m-lead": {"tokens": 150, "runs": 2},
        "m-timeout": {"tokens": 30, "runs": 1},
        "m-pause": {"tokens": 20, "runs": 1},
    }

    assert active_resp.status_code == 200
    active = active_resp.json()
    assert active["total_runs"] == 5
    assert active["total_tokens"] == 210
    assert (active["by_model"]["m-active"]["tokens"], active["by_model"]["m-active"]["runs"]) == (10, 1)
