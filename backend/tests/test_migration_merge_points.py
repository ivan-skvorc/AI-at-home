"""The fork's Alembic merge points, and the re-parenting they exist to prevent.

The fork adds its own migration branch (`0019_runs_pricing_snapshot`, FORK.md
§17) beside upstream's, so every sync where upstream extends a revision the
fork has already merged leaves Alembic with **two heads**. `upgrade head`
refuses to run against more than one and the Gateway's schema bootstrap fails
outright, so the collision itself is loud.

What is *silent* is the wrong fix. Re-parenting one branch onto the other's tip
also produces a single head, passes every other test in this suite, and leaves
any database already stamped at the re-parented revision reading as "at head"
with the other branch's DDL never applied — a wrong schema that only surfaces
at query time. This file pins the shape that distinguishes the two: one head,
reached from *both* branches, with every branch root still claiming its
original parent.
"""

from __future__ import annotations

from alembic.config import Config as AlembicConfig
from alembic.script import ScriptDirectory

from deerflow.persistence.bootstrap import _MIGRATIONS_DIR, _get_head_revision

# Branch roots, and the parent each must keep. A sync that "resolves" two heads
# by editing one of these values is the failure this file exists to catch.
ORIGINAL_PARENTS = {
    # The fork's pricing-snapshot branch (FORK.md §17) forks from 0018 and must
    # keep doing so: fork databases are stamped here.
    "0019_runs_pricing_snapshot": ("0018_oauth_identity_pg_partial",),
    # Upstream's incarnation revision keeps the id its rollback-floor binary
    # audited, and hangs off 0021 — the revision 0022_merge_pricing_projects
    # had already claimed, which is what split the tree a second time.
    "0019_thread_incarnations": ("0021_batch_acceptance",),
    # Upstream's account-preferences revision. It hung off 0022 — the revision
    # 0023_merge_pricing_scheduler had already claimed, splitting the tree a
    # third time — and was joined by 0024_merge_preferences, not by moving this
    # parent.
    #
    # Upstream then moved it itself, onto 0023_run_change_seq (#5405). That is
    # the re-parenting this file is named after, done upstream rather than here,
    # and it is recorded rather than reverted: upstream owns that branch, ships
    # 0025_repair_run_change_seq to repair databases whose stamp skipped
    # 0023_run_change_seq because of it, and the fork's merge points still reach
    # both branches (see the reachability test below). What this row keeps
    # pinning is that *nobody re-points it again* to paper over a future
    # collision — the next one gets another merge revision, as 0027 did.
    "0023_user_preferences": ("0023_run_change_seq",),
    # Upstream's notification-delivery branch. It hangs off 0026 — the revision
    # 0027_merge_preferences_mcp_tasks had already claimed, splitting the tree a
    # fourth time — and was joined by 0031_merge_prefs_notifications.
    "0027_notification_deliveries": ("0026_mcp_task_lease_tokens",),
    # Upstream's streak-boundary branch. It hangs off 0030 — the revision
    # 0031_merge_prefs_notifications had already claimed, splitting the tree a
    # fifth time — and was joined by 0038_merge_prefs_summaries.
    "0031_scheduled_streak_boundary": ("0030_notification_claim_tokens",),
    # Upstream's channel-binding branch. It hangs off 0037 — the revision
    # 0038_merge_prefs_summaries had already claimed, splitting the tree a
    # sixth time — and was joined by 0044_merge_prefs_im_notices.
    "0038_channel_thread_bindings": ("0037_project_document_summaries",),
    # Upstream's channel-runtime-config branch. It hangs off 0043 — the revision
    # 0044_merge_prefs_im_notices had already claimed, splitting the tree a
    # seventh time — and was joined by 0048_merge_prefs_oauth_tokens.
    "0044_channel_runtime_configs": ("0043_runtime_im_notices",),
    # Upstream's extension-lease revision. It hangs off 0047 — the revision
    # 0048_merge_prefs_oauth_tokens had already claimed, splitting the tree an
    # eighth time — and was joined by 0049_merge_prefs_ext_leases.
    "0048_extension_execution_leases": ("0047_mcp_oauth_tokens",),
    # Upstream's run-input / producer-fence join. It is upstream's own merge of
    # two children of 0048, which 0049_merge_prefs_ext_leases had already claimed
    # as a head, splitting the tree a ninth time — joined by
    # 0052_merge_prefs_run_inputs, not by moving either parent.
    "0051_merge_run_inputs_fencing": ("0049_run_inputs", "0050_history_seed_authority"),
    # Upstream's batch-continuation revision. It hangs off 0051, which
    # 0052_merge_prefs_run_inputs had already claimed, splitting the tree a
    # tenth time — joined by 0053_merge_prefs_batch_cont.
    "0052_batch_continuation": ("0051_merge_run_inputs_fencing",),
    # Upstream's tool-approval revision. It hangs off 0052_batch_continuation,
    # which 0053_merge_prefs_batch_cont had already claimed, splitting the tree
    # an eleventh time — joined (with its child 0054_project_memory) by
    # 0055_merge_prefs_project_mem.
    "0053_tool_approvals": ("0052_batch_continuation",),
    "0054_project_memory": ("0053_tool_approvals",),
    # Upstream's conversation-share revision. It hangs off 0054_project_memory,
    # which 0055_merge_prefs_project_mem had already claimed, splitting the tree
    # a twelfth time — joined by 0056_merge_prefs_thread_shares.
    "0055_thread_shares": ("0054_project_memory",),
    # The fork's folder-ledger revision chains onto the fork's merge head. It
    # was joined to upstream's next tip by 0073_merge_prefs_cron_cursor, not by
    # moving it onto that tip.
    "0057_folder_ledger": ("0056_merge_prefs_thread_shares",),
    # Upstream's coordination branch (one linear run up to
    # 0072_scheduled_cron_cursor). It hangs off 0055_thread_shares, which
    # 0056_merge_prefs_thread_shares had already claimed, splitting the tree a
    # thirteenth time — joined by 0073_merge_prefs_cron_cursor.
    "0056_coordination_task_state": ("0055_thread_shares",),
}

# Every leaf the merge points must keep reachable: one per branch tip that
# existed before it was merged.
MERGED_TIPS = (
    "0019_runs_pricing_snapshot",
    "0021_batch_acceptance",
    "0022_scheduled_occurrence_seq",
    "0023_user_preferences",
    # Upstream's tip at the 2026-09-22 sync, joined by 0027_merge_preferences_mcp_tasks.
    "0026_mcp_task_lease_tokens",
    # Upstream's tip at the 2026-10-05 sync, joined by 0031_merge_prefs_notifications.
    "0030_notification_claim_tokens",
    # Upstream's tip at the 2026-10-10 sync, joined by 0038_merge_prefs_summaries.
    "0037_project_document_summaries",
    # Upstream's tip at the 2026-10-17 sync, joined by 0044_merge_prefs_im_notices.
    "0043_runtime_im_notices",
    # Upstream's tip at the 2026-10-22 sync, joined by 0048_merge_prefs_oauth_tokens.
    "0047_mcp_oauth_tokens",
    # Upstream's tip at the 2026-10-29 sync, joined by 0049_merge_prefs_ext_leases.
    "0048_extension_execution_leases",
    # Upstream's tip at the 2026-11-03 sync, joined by 0052_merge_prefs_run_inputs.
    "0051_merge_run_inputs_fencing",
    # Upstream's tip at the 2026-11-10 sync, joined by 0053_merge_prefs_batch_cont.
    "0052_batch_continuation",
    # Upstream's tip at the 2026-11-13 sync, joined by 0055_merge_prefs_project_mem.
    "0054_project_memory",
    # Upstream's tip at the 2026-11-15 sync, joined by 0056_merge_prefs_thread_shares.
    "0055_thread_shares",
    # The fork's own tip and upstream's tip at the 2026-12-30 sync, joined by
    # 0073_merge_prefs_cron_cursor.
    "0057_folder_ledger",
    "0072_scheduled_cron_cursor",
)


def _script() -> ScriptDirectory:
    config = AlembicConfig()
    config.set_main_option("script_location", str(_MIGRATIONS_DIR))
    return ScriptDirectory.from_config(config)


def test_the_migration_tree_has_exactly_one_head() -> None:
    """Two heads make `alembic upgrade head` refuse and bootstrap fail."""
    assert len(_script().get_heads()) == 1


def test_every_merged_branch_tip_is_an_ancestor_of_the_head() -> None:
    """A merge point that stops covering a branch silently skips its DDL."""
    script = _script()
    head = _get_head_revision()
    reachable = {revision.revision for revision in script.iterate_revisions(head, "base")}

    missing = [tip for tip in MERGED_TIPS if tip not in reachable]
    assert not missing, f"not reachable from head {head!r}: {missing} — a merge revision is missing or stopped naming a branch"


def test_no_branch_root_was_re_parented_to_resolve_a_collision() -> None:
    """The wrong fix for two heads, and the one nothing else fails on."""
    script = _script()
    for revision, expected_parents in ORIGINAL_PARENTS.items():
        actual = script.get_revision(revision).down_revision
        actual_parents = (actual,) if isinstance(actual, str) or actual is None else tuple(actual)
        assert actual_parents == expected_parents, (
            f"{revision} now descends from {actual_parents} rather than {expected_parents}. "
            "Two heads are joined with another merge revision, never by re-parenting a branch: "
            "a database stamped at the old parent would read as being at head with the other branch's DDL never applied."
        )


def test_every_revision_id_fits_postgres_version_column() -> None:
    """``alembic_version.version_num`` is VARCHAR(32) on Postgres.

    A merge revision is the one id this fork names itself, and the descriptive
    name it wants (``0031_merge_preferences_notifications``) is 36 characters.
    SQLite never checks the width, so the suite stays green and the first
    Postgres boot fails stamping the head.
    """
    too_long = sorted(revision.revision for revision in _script().walk_revisions() if len(revision.revision) > 32)
    assert not too_long, f"revision ids longer than 32 characters fail to stamp on Postgres: {too_long}"
