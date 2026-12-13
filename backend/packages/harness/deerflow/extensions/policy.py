"""Extension-facing projection of host policy.

This module is intentionally independent of Gateway router and service
plumbing: lead and subagent builders need the projection even when the
Gateway-specific contribution points are not installed.
"""

from __future__ import annotations

from typing import Any

from deerflow_extension_api import HostPolicySnapshot

from deerflow.config.run_limit_overrides import effective_max_recursion_limit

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
