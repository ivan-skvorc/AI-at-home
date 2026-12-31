"""Rejoin the fork's folder-ledger head with upstream's cron-cursor revision.

Revision ID: 0073_merge_prefs_cron_cursor
Revises: 0057_folder_ledger, 0072_scheduled_cron_cursor
Create Date: 2026-12-30

The thirteenth instance of the shape ``0023_merge_pricing_scheduler`` first
named. ``0056_merge_prefs_thread_shares`` joined the fork's merge head to
upstream's ``0055_thread_shares``, and the fork put ``0057_folder_ledger`` on
top of it. Upstream then extended ``0055_thread_shares`` with
``0056_coordination_task_state`` through ``0072_scheduled_cron_cursor``, so the
tree has two heads once more. ``alembic upgrade head`` refuses to run against
more than one, and the Gateway's schema bootstrap fails before a single request
is served.

The fix is another no-op merge point, not a re-parenting: see
``0031_merge_prefs_notifications`` for why. The id stays within Postgres's
``VARCHAR(32)`` version column.

There is no schema change here: a merge revision exists to join the graph.
"""

from __future__ import annotations

from collections.abc import Sequence

# revision identifiers, used by Alembic.
revision: str = "0073_merge_prefs_cron_cursor"
down_revision: str | Sequence[str] | None = ("0057_folder_ledger", "0072_scheduled_cron_cursor")
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """No-op: this revision only joins two independent branches."""


def downgrade() -> None:
    """No-op: splitting the branches again needs no schema change."""
