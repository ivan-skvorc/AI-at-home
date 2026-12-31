"""Extension-facing projections of host policy and of the run's model.

This module is intentionally independent of Gateway router and service
plumbing: lead and subagent builders need the projections even when the
Gateway-specific contribution points are not installed.
"""

from __future__ import annotations

import logging
from collections.abc import Callable
from typing import Any

from deerflow_extension_api import HostPolicySnapshot, ModelTraits, model_family_key

from deerflow.config.run_limit_overrides import effective_max_recursion_limit

logger = logging.getLogger(__name__)

_UNSET = object()
_AIO_PROVIDER = "AioSandboxProvider"


def _sandbox_container(app_config: Any) -> bool:
    """Whether runs execute in per-thread containers over host-backed thread data.

    That is the AIO provider in local container mode: the provider picks a
    provisioner when ``provisioner_url`` is set and one shared external container
    when ``base_url`` is, and neither mounts the thread's host directories
    (the same rule as ``folder_ledger.mounts.mounts_effective``).
    """
    sandbox = getattr(app_config, "sandbox", None)
    use = str(getattr(sandbox, "use", "") or "")
    provider = use.rsplit(":", 1)[-1].rsplit(".", 1)[-1]
    if provider != _AIO_PROVIDER:
        return False
    return not getattr(sandbox, "base_url", None) and not getattr(sandbox, "provisioner_url", None)


def _max_recursion_limit(app_config: Any) -> int | None:
    """The run step ceiling the Gateway clamps to, or None when the config has none.

    Settings → Run limits may replace the YAML value, so this is read through
    the same override the Gateway's clamp uses (FORK.md §46).
    """
    value = getattr(app_config, "max_recursion_limit", None)
    if not isinstance(value, int) or isinstance(value, bool) or value <= 0:
        return None
    return effective_max_recursion_limit(value)


def project_host_policy(
    app_config: Any,
    *,
    token_budget_config: Any | None = None,
    max_subagents_per_run: int | None | object = _UNSET,
) -> HostPolicySnapshot:
    """Project the host's enforced limits and its sandbox mode into the public extension contract."""
    token_budget = token_budget_config if token_budget_config is not None else getattr(app_config, "token_budget", None)
    token_budget_enabled = bool(getattr(token_budget, "enabled", False))
    if max_subagents_per_run is _UNSET:
        subagents = getattr(app_config, "subagents", None)
        effective_max_subagents = getattr(subagents, "max_total_per_run", None)
    else:
        effective_max_subagents = max_subagents_per_run
    return HostPolicySnapshot(
        token_budget_enabled=token_budget_enabled,
        max_input_tokens=getattr(token_budget, "max_input_tokens", None) if token_budget_enabled else None,
        max_output_tokens=getattr(token_budget, "max_output_tokens", None) if token_budget_enabled else None,
        max_total_tokens=getattr(token_budget, "max_tokens", None) if token_budget_enabled else None,
        budget_warn_fraction=getattr(token_budget, "warn_threshold", None) if token_budget_enabled else None,
        budget_hard_fraction=getattr(token_budget, "hard_stop_threshold", None) if token_budget_enabled else None,
        max_subagents_per_run=effective_max_subagents if isinstance(effective_max_subagents, int) else None,
        sandbox_container=_sandbox_container(app_config),
        max_recursion_limit=_max_recursion_limit(app_config),
    )


def _trait[T](read: Callable[[], T | None]) -> T | None:
    """One trait, or ``None`` (unknown) when reading it fails: a trait never fails an agent build."""
    try:
        return read()
    except Exception:
        logger.warning("A model trait could not be read; extensions see it as unknown", exc_info=True)
        return None


def _compaction_tokens(model_config: Any, app_config: Any, summarization: Any) -> int | None:
    if summarization is None:
        return None
    if summarization is not _UNSET:
        return summarization.token_trigger
    from deerflow.agents.middlewares.summarization_middleware import configured_token_trigger

    return configured_token_trigger(model_config, app_config)


def project_model_traits(model_config: Any, app_config: Any, *, summarization: Any = _UNSET) -> ModelTraits:
    """Project the run's model entry into the public extension contract.

    ``summarization`` is the compaction middleware this build made for the model
    (``None`` when it made none), whose trigger is the one the run will use. Left
    out, the trigger is worked out from the config by the same clamp.

    Never raises: what cannot be read stays ``None``, which extensions read as
    unknown.
    """
    if model_config is None:
        return ModelTraits()
    # Imported here: this package sits below ``models/`` and ``agents/``.
    from deerflow.models.local import is_ollama_model
    from deerflow.models.reasoning import resolve_reasoning_contract
    from deerflow.utils.context_budget import resolve_context_budget

    model_id = _trait(lambda: model_config.model)
    # The budget the host sizes the request by. An entry that declares no window
    # gets the window of another entry with the same model id there.
    budget = _trait(lambda: resolve_context_budget(model_config, app_config))
    # The window of this entry alone. The other entry is another route, which may
    # serve another window: a ChatGPT subscription beside the API entry, or a
    # hand-written Ollama entry without num_ctx beside the synced one.
    declared = _trait(lambda: resolve_context_budget(model_config))
    return ModelTraits(
        name=_trait(lambda: model_config.name),
        model_id=model_id,
        family=_trait(lambda: model_family_key(model_id)),
        local=_trait(lambda: is_ollama_model(model_config)),
        # Not a declared field: only an entry whose model has no tools says so.
        tools=_trait(lambda: getattr(model_config, "supports_tools", True) is not False),
        vision=_trait(lambda: bool(model_config.supports_vision)),
        thinking=_trait(lambda: resolve_reasoning_contract(model_config).supports_thinking),
        small_window=budget.is_small if budget is not None else None,
        context_window=declared.context_window if declared is not None else None,
        compaction_tokens=_trait(lambda: _compaction_tokens(model_config, app_config, summarization)),
        # Written by the Ollama sync; a hosted entry has none.
        size_bytes=_trait(lambda: model_config.size_bytes),
    )
