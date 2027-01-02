import re
import shlex
import subprocess
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest
from conftest import action_context
from deerflow_extension_api import SURFACE_PRESENTED_PATHS_CONTEXT_KEY, USER_WRITTEN_INPUT_CONTEXT_KEY, AgentRunError, ExtensionRuntimeDeps, HostPolicySnapshot

from deerflow_extension_cad_design.actions import ACTIONS, DESIGN_RUN_STEPS, MAX_ERROR_CHARS, MAX_MESSAGE_CHARS, MAX_SUMMARY_CHARS, MAX_TOOL_CHARS, Designs, HostSandbox, simplify_messages, summarize_args

ROOT = Path(__file__).resolve().parents[3]
FOLDER = "/mnt/user-data/outputs/design"
#: What every design run tells the host about the page: it shows the design folder itself.
#: What every prompt tells the host: the page shows the folder, and the user typed the message.
SHOWN = {SURFACE_PRESENTED_PATHS_CONTEXT_KEY: [FOLDER], USER_WRITTEN_INPUT_CONTEXT_KEY: True}


async def new_design(designs, runs, user="alice", title="Bracket"):
    return (await designs.create_design({"title": title}, action_context(user, runs)))["design"]


def test_every_declared_action_exists():
    for name in ACTIONS:
        assert callable(getattr(Designs, name)), name


def test_the_retired_actions_are_gone():
    # Versions are the run's folders now; the Gateway stores, renders and repairs nothing.
    assert not {"get_version", "save_version", "report_render", "set_head", "repair", "finalize"} & set(ACTIONS)


async def test_create_makes_a_hidden_owned_thread(designs, runs):
    design = await new_design(designs, runs)
    assert runs.threads == [{"thread_id": "thread-1", "metadata": {"cad_design_id": design["id"], "deerflow_listed": False}}]
    assert design["thread_id"] == "thread-1" and design["title"] == "Bracket"
    listed = await designs.list_designs({}, action_context("alice", runs))
    assert listed["designs"] == [{"id": design["id"], "title": "Bracket", "thread_id": "thread-1", "updated_at": design["updated_at"], "deleted_at": None, "language": "openscad"}]
    assert listed["container"] is False
    assert (await designs.list_designs({}, action_context("bob", runs)))["designs"] == []


async def test_a_design_is_created_in_the_language_picked_and_lists_with_it(designs, runs):
    context = action_context("alice", runs)
    made = (await designs.create_design({"title": "Gears", "language": "cadquery"}, context))["design"]
    assert made["language"] == "cadquery"
    assert (await designs.get_design({"design_id": made["id"]}, context))["design"]["language"] == "cadquery"
    assert [d["language"] for d in (await designs.list_designs({}, context))["designs"]] == ["cadquery"]
    assert [d["language"] for d in (await designs.library({}, context))["designs"]] == ["cadquery"]
    # An unknown language is refused before a conversation is made for it.
    for language in ("build123d", "", None, ["cadquery"]):
        with pytest.raises(ValueError, match="language must be one of openscad, cadquery, solidcraft"):
            await designs.create_design({"title": "Other", "language": language}, context)
    assert len(runs.threads) == 1


async def test_a_refused_create_deletes_its_thread(designs, runs, monkeypatch):
    import deerflow_extension_cad_design.store as store_module

    monkeypatch.setattr(store_module, "MAX_DESIGNS_PER_OWNER", 1)
    await new_design(designs, runs)
    with pytest.raises(AgentRunError) as refused:
        await new_design(designs, runs)
    assert refused.value.status_code == 409
    assert runs.deleted == ["thread-2"]


async def test_get_design_names_the_fixed_folder_and_the_host_mode(designs, runs, sandbox):
    design = await new_design(designs, runs)
    context = action_context("alice", runs)
    steps = {"default_steps": 1000, "min_steps": 20, "max_steps": 100_000}
    assert await designs.get_design({"design_id": design["id"]}, context) == {"design": design, "folder": FOLDER, "container": False, "choice": None, "last_run": None, "detailed": False, "log_full": False, **steps}
    # The Gateway hands every service the projected host policy when it starts.
    await sandbox.start(ExtensionRuntimeDeps(policy=HostPolicySnapshot(sandbox_container=True)))
    assert (await designs.get_design({"design_id": design["id"]}, context))["container"] is True
    assert (await designs.list_designs({}, context))["container"] is True
    await sandbox.start(ExtensionRuntimeDeps(policy=HostPolicySnapshot()))
    assert (await designs.get_design({"design_id": design["id"]}, context))["container"] is False


async def test_a_host_older_than_the_flag_reads_as_no_container():
    sandbox = HostSandbox()
    await sandbox.start(SimpleNamespace(policy=SimpleNamespace(token_budget_enabled=False)))
    assert sandbox.container is False
    await sandbox.start(SimpleNamespace(policy=SimpleNamespace(sandbox_container="yes")))
    assert sandbox.container is False
    await sandbox.stop()


async def test_other_users_get_404(designs, runs):
    design = await new_design(designs, runs)
    for name, payload in (
        ("get_design", {"design_id": design["id"]}),
        ("rename_design", {"design_id": design["id"], "title": "x"}),
        ("delete_design", {"design_id": design["id"]}),
        ("prompt", {"design_id": design["id"], "text": "hi"}),
        ("messages", {"design_id": design["id"]}),
        ("run_status", {"design_id": design["id"], "run_id": "run-1"}),
        ("cancel", {"design_id": design["id"], "run_id": "run-1"}),
    ):
        with pytest.raises(AgentRunError) as caught:
            await getattr(designs, name)(payload, action_context("bob", runs))
        assert caught.value.status_code == 404, name
    assert runs.started == [] and runs.cancelled == []


async def test_ids_are_validated(designs, runs):
    for payload in ({"design_id": "../x"}, {"design_id": "A" * 32}, {}):
        with pytest.raises(ValueError):
            await designs.get_design(payload, action_context("alice", runs))
    design = await new_design(designs, runs)
    with pytest.raises(ValueError):
        await designs.run_status({"design_id": design["id"], "run_id": "a/b"}, action_context("alice", runs))


async def test_without_a_session_handle_runs_are_unavailable(designs):
    with pytest.raises(AgentRunError) as caught:
        await designs.create_design({}, action_context("alice", None))
    assert caught.value.status_code == 503


async def test_rename_delete_restore_purge(designs, runs):
    design = await new_design(designs, runs)
    context = action_context("alice", runs)
    assert (await designs.rename_design({"design_id": design["id"], "title": "  New   name "}, context))["design"]["title"] == "New name"
    await designs.delete_design({"design_id": design["id"]}, context)
    trash = (await designs.list_designs({"trash": True}, context))["designs"]
    assert [d["id"] for d in trash] == [design["id"]] and trash[0]["deleted_at"]
    # The trash keeps the thread until purge, so its card can show the render too.
    assert trash[0]["thread_id"] == design["thread_id"]
    await designs.restore_design({"design_id": design["id"]}, context)
    with pytest.raises(AgentRunError):
        await designs.purge_design({"design_id": design["id"]}, context)
    await designs.delete_design({"design_id": design["id"]}, context)
    assert await designs.purge_design({"design_id": design["id"]}, context) == {"purged": True}


async def test_purge_deletes_the_designs_thread_too(designs, runs):
    """The thread holds every prompt and version folder and is unlisted, so it goes with the design."""
    design = await new_design(designs, runs)
    context = action_context("alice", runs)
    await designs.delete_design({"design_id": design["id"]}, context)
    runs.delete_refuse = (409, "Thread has work in flight")
    with pytest.raises(AgentRunError) as busy:
        await designs.purge_design({"design_id": design["id"]}, context)
    assert busy.value.status_code == 409
    assert [d["id"] for d in (await designs.list_designs({"trash": True}, context))["designs"]] == [design["id"]]
    runs.delete_refuse = (404, "Thread not found")  # already gone: the row still goes
    assert await designs.purge_design({"design_id": design["id"]}, context) == {"purged": True}
    assert (await designs.list_designs({"trash": True}, context))["designs"] == []
    second = await new_design(designs, runs, title="Two")
    runs.delete_refuse = None
    await designs.delete_design({"design_id": second["id"]}, context)
    await designs.purge_design({"design_id": second["id"]}, context)
    assert runs.deleted == [second["thread_id"]]
    with pytest.raises(AgentRunError) as foreign:
        await designs.purge_design({"design_id": design["id"]}, action_context("bob", runs))
    assert foreign.value.status_code == 404


#: What the host's composer controls send for Ultra on a thinking model (``runContext()``).
ULTRA = {"model_name": "qwen3:8b", "mode": "ultra", "thinking_enabled": True, "is_plan_mode": True, "subagent_enabled": True, "reasoning_effort": "high", "subagent_model_name": "gpt-4o-mini"}


async def test_prompt_starts_a_streaming_design_run_with_the_chosen_run_context(designs, runs):
    design = await new_design(designs, runs)
    answer = await designs.prompt({"design_id": design["id"], "text": "make it taller", "context": ULTRA}, action_context("alice", runs))
    assert answer == {"run_id": "run-1", "thread_id": "thread-1"}
    started = runs.started[0]
    assert started["stream_mode"] == ["values", "messages-tuple"]
    # The chat's step budget (API 0.2.18), not the host default a run that asks for none gets.
    assert started["recursion_limit"] == DESIGN_RUN_STEPS
    assert started["input"] == {"messages": [{"role": "user", "content": "make it taller"}]}
    assert started["context"] == {**ULTRA, "is_plan_mode": False, "plugin_options": {"cad-design": {"design_id": design["id"]}}, **SHOWN}
    assert designs.store.get_design("alice", design["id"])["run_id"] == "run-1"


async def test_without_a_run_context_the_server_defaults_apply(designs, runs):
    design = await new_design(designs, runs)
    for payload in ({}, {"context": None}, {"context": {}}, {"context": {"model_name": None, "mode": None}}):
        await designs.prompt({"design_id": design["id"], "text": "a plate", **payload}, action_context("alice", runs))
        # Plan mode is off on every design run, server default or not (test_a_design_run_never_runs_in_plan_mode).
        assert runs.started[-1]["context"] == {"is_plan_mode": False, "plugin_options": {"cad-design": {"design_id": design["id"]}}, **SHOWN}


@pytest.mark.parametrize("mode", ["pro", "ultra", "ultracode", "double_ultracode"])
async def test_a_design_run_never_runs_in_plan_mode(designs, runs, mode):
    """The modes that plan in the chat run a design without it (item 79 G5).

    The page shows no to-do list, so plan mode's write_todos tool, its system
    section and its reminders only cost each request of the run and two graph
    steps a turn. The flag is sent as False, not dropped, so no value the thread
    kept turns it on; the mode and the recorded choice stay what the user picked.
    """
    design = await new_design(designs, runs)
    context = {**ULTRA, "mode": mode}
    await designs.prompt({"design_id": design["id"], "text": "a plate", "context": context}, action_context("alice", runs))
    sent = runs.started[-1]["context"]
    assert sent["is_plan_mode"] is False
    assert {key: sent[key] for key in ("mode", "thinking_enabled", "subagent_enabled", "reasoning_effort")} == {key: context[key] for key in ("mode", "thinking_enabled", "subagent_enabled", "reasoning_effort")}
    assert designs.store.choice("alice", design["id"])["mode"] == mode
    assert context["is_plan_mode"] is True, "the page's own object is not mutated"


async def test_the_run_context_keeps_only_what_the_chat_sends(designs, runs):
    design = await new_design(designs, runs)
    context = {
        **ULTRA,
        # Host-owned or unknown keys never reach the run.
        "agent_name": "other-agent",
        "is_bootstrap": True,
        "thread_id": "thread-9",
        "memory_enabled": True,
        "github_token": "secret",
        "democracy_participants": ["a", "b"],
        "democracy_grading": "boolean",
        "max_total_subagents": 6,
        "max_concurrent_subagents": 2,
    }
    await designs.prompt({"design_id": design["id"], "text": "x", "context": context}, action_context("alice", runs))
    sent = runs.started[-1]["context"]
    assert set(sent) == set(ULTRA) | {"democracy_participants", "democracy_grading", "max_total_subagents", "max_concurrent_subagents", "plugin_options", *SHOWN}
    # Like the chat, a subagent model rides only on a run that delegates.
    await designs.prompt({"design_id": design["id"], "text": "x", "context": {**ULTRA, "mode": "pro", "subagent_enabled": False}}, action_context("alice", runs))
    assert "subagent_model_name" not in runs.started[-1]["context"]


async def test_a_design_run_names_the_design_folder_as_shown_by_the_page(designs, runs):
    """The host fails a goal run that wrote outputs and presented none (``present_files``).

    The page lists every version under the design folder itself, so each
    prompt's run names that folder (API 0.2.17) and a render the model did not
    present is no failed run. The page cannot choose the paths: a copy it
    sends is dropped and the folder set after it. No other action starts a run.
    """
    design = await new_design(designs, runs)
    context = action_context("alice", runs)
    await designs.get_design({"design_id": design["id"]}, context)
    await designs.messages({"design_id": design["id"]}, context)
    assert runs.started == [] and SURFACE_PRESENTED_PATHS_CONTEXT_KEY not in runs.threads[0]["metadata"]
    for sent in (None, {}, {**ULTRA, SURFACE_PRESENTED_PATHS_CONTEXT_KEY: ["/mnt/user-data/outputs"]}, {SURFACE_PRESENTED_PATHS_CONTEXT_KEY: ["/mnt/user-data/outputs/other"]}):
        await designs.prompt({"design_id": design["id"], "text": "a plate", "context": sent}, context)
        assert runs.started[-1]["context"][SURFACE_PRESENTED_PATHS_CONTEXT_KEY] == [FOLDER], sent
    # The run's own options carry no copy: only the start context names it.
    assert SURFACE_PRESENTED_PATHS_CONTEXT_KEY not in runs.started[-1]["context"]["plugin_options"]["cad-design"]
    # The recorded choice is the model, mode and effort alone.
    assert set(designs.store.choice("alice", design["id"])) <= {"model_name", "mode", "reasoning_effort", "subagent_model_name"}
    runs.status = "success"
    await designs.run_status({"design_id": design["id"], "run_id": runs.started[-1]["run_id"]}, context)
    await designs.cancel({"design_id": design["id"], "run_id": runs.started[-1]["run_id"]}, context)
    assert len(runs.started) == 4


async def test_a_forged_design_flag_is_replaced_and_other_plugins_options_ride_along(designs, runs):
    design = await new_design(designs, runs)
    workflows = {"mode": "ultracode", "max_agents": 10, "max_parallel": 4, "max_minutes": 30, "model": "qwen3:8b"}
    forged = {"cad-design": {"design_id": "f" * 32, "extra": True}, "community.workflows": workflows}
    await designs.prompt({"design_id": design["id"], "text": "x", "context": {**ULTRA, "mode": "ultracode", "plugin_options": forged}}, action_context("alice", runs))
    options = runs.started[-1]["context"]["plugin_options"]
    assert options == {"cad-design": {"design_id": design["id"]}, "community.workflows": workflows}
    assert forged["cad-design"]["design_id"] == "f" * 32, "the page's own object is not mutated"


@pytest.mark.parametrize(
    "context",
    [
        "flash",
        ["mode", "flash"],
        {"mode": "turbo"},
        {"mode": True},
        {"model_name": "a b"},
        {"model_name": 7},
        {"thinking_enabled": "yes"},
        {"is_plan_mode": 1},
        {"subagent_enabled": 0},
        {"reasoning_effort": "very high"},
        {"reasoning_effort": "x" * 33},
        {"subagent_model_name": "two words"},
        {"max_total_subagents": 0},
        {"max_total_subagents": 51},
        {"max_total_subagents": True},
        {"max_concurrent_subagents": 65},
        {"max_concurrent_subagents": 2.5},
        {"democracy_participants": ["a"]},
        {"democracy_participants": ["a", "a"]},
        {"democracy_participants": [f"m{i}" for i in range(13)]},
        {"democracy_participants": "a,b"},
        {"democracy_grading": "ten_point"},
        {"plugin_options": []},
        {"plugin_options": {"x": 1}},
        {"plugin_options": {"a:b": {}}},
        {"plugin_options": {"": {}}},
        {"plugin_options": {"x": {"v": float("nan")}}},
        {"plugin_options": {"x": {"v": object()}}},
        {"plugin_options": {f"p{i}": {} for i in range(9)}},
        # The page's eight plus this design's flag is one namespace too many.
        {"plugin_options": {f"p{i}": {} for i in range(8)}},
        {"plugin_options": {"x": {"v": "y" * 4100}}},
    ],
)
async def test_an_invalid_run_context_is_refused(designs, runs, context):
    design = await new_design(designs, runs)
    with pytest.raises(ValueError):
        await designs.prompt({"design_id": design["id"], "text": "hi", "context": context}, action_context("alice", runs))
    assert runs.started == []


async def test_the_prompt_text_is_bounded(designs, runs):
    design = await new_design(designs, runs)
    for bad in ({"text": ""}, {"text": "  "}, {"text": "x" * 9000}, {}):
        with pytest.raises(ValueError):
            await designs.prompt({"design_id": design["id"], **bad}, action_context("alice", runs))
    assert runs.started == []


async def test_an_older_viewed_version_is_named_in_the_message(designs, runs):
    design = await new_design(designs, runs)
    context = action_context("alice", runs)

    async def sent(**extra):
        await designs.prompt({"design_id": design["id"], "text": "make this one taller", **extra}, context)
        return runs.started[-1]["input"]["messages"][0]["content"]

    older = await sent(viewing=2, newest=5)
    assert older.startswith("make this one taller") and f"v2 ({FOLDER}/v2)" in older and "not the newest" in older
    assert await sent(viewing=5, newest=5) == "make this one taller"
    assert await sent() == "make this one taller"
    # The page may send viewing alone, only when it is not the newest.
    assert f"v3 ({FOLDER}/v3)" in await sent(viewing=3)
    for bad in ({"viewing": 0}, {"viewing": True}, {"viewing": "2"}, {"viewing": 1.5}, {"viewing": 6, "newest": 5}, {"newest": -1}):
        with pytest.raises(ValueError):
            await designs.prompt({"design_id": design["id"], "text": "x", **bad}, context)


async def test_a_design_runs_with_the_step_limit_its_owner_chose(designs, runs, sandbox):
    """G1: New design takes a step limit, set_steps changes it, and each run asks for it."""
    context = action_context("alice", runs)
    created = (await designs.create_design({"title": "Gearbox", "steps": 4000}, context))["design"]
    assert created["steps"] == 4000
    await designs.prompt({"design_id": created["id"], "text": "go"}, context)
    assert runs.started[-1]["recursion_limit"] == 4000
    assert (await designs.set_steps({"design_id": created["id"], "steps": 300}, context))["design"]["steps"] == 300
    await designs.prompt({"design_id": created["id"], "text": "go on"}, context)
    assert runs.started[-1]["recursion_limit"] == 300
    assert (await designs.set_steps({"design_id": created["id"], "steps": None}, context))["design"]["steps"] is None
    await designs.prompt({"design_id": created["id"], "text": "again"}, context)
    assert runs.started[-1]["recursion_limit"] == DESIGN_RUN_STEPS
    with pytest.raises(ValueError):
        await designs.set_steps({"design_id": created["id"]}, context)
    for bad in (19, 100_001, True, 2.5, "500"):
        with pytest.raises(ValueError):
            await designs.set_steps({"design_id": created["id"], "steps": bad}, context)
        with pytest.raises(ValueError):
            await designs.create_design({"steps": bad}, context)
    with pytest.raises(AgentRunError) as denied:
        await designs.set_steps({"design_id": created["id"], "steps": 500}, action_context("bob", runs))
    assert denied.value.status_code == 404


async def test_the_step_range_follows_the_hosts_ceiling(designs, runs, sandbox):
    """API 0.2.19 projects max_recursion_limit; the page offers no limit the host would cut."""
    context = action_context("alice", runs)
    await sandbox.start(ExtensionRuntimeDeps(policy=HostPolicySnapshot(max_recursion_limit=1500)))
    listed = await designs.list_designs({}, context)
    assert (listed["default_steps"], listed["min_steps"], listed["max_steps"]) == (1000, 20, 1500)
    with pytest.raises(ValueError):
        await designs.create_design({"steps": 1501}, context)
    assert (await designs.create_design({"steps": 1500}, context))["design"]["steps"] == 1500
    await sandbox.start(ExtensionRuntimeDeps(policy=HostPolicySnapshot(max_recursion_limit=500)))
    design = await new_design(designs, runs)
    bounds = await designs.get_design({"design_id": design["id"]}, context)
    assert (bounds["default_steps"], bounds["max_steps"]) == (500, 500), "the default never exceeds the ceiling"
    # An older host projects no ceiling: the API's own bound applies and the host still clamps.
    await sandbox.start(SimpleNamespace(policy=SimpleNamespace(max_recursion_limit=True)))
    assert sandbox.max_steps is None


async def test_a_ceiling_raised_in_settings_shows_without_a_restart(designs, runs, sandbox):
    """API 0.2.20: each action reads the host's ceiling as it stands, over the one read at start."""
    await sandbox.start(ExtensionRuntimeDeps(policy=HostPolicySnapshot(max_recursion_limit=1000)))
    raised = SimpleNamespace(**vars(action_context("alice", runs)), policy=HostPolicySnapshot(max_recursion_limit=5000))
    assert (await designs.list_designs({}, raised))["max_steps"] == 5000
    created = (await designs.create_design({"steps": 4000}, raised))["design"]
    await designs.prompt({"design_id": created["id"], "text": "go"}, raised)
    assert runs.started[-1]["recursion_limit"] == 4000
    # No per-call policy (an older host): the ceiling read at start still bounds the page.
    older = action_context("alice", runs)
    assert (await designs.get_design({"design_id": created["id"]}, older))["max_steps"] == 1000
    with pytest.raises(ValueError):
        await designs.set_steps({"design_id": created["id"], "steps": 4000}, older)


async def test_a_design_changed_by_hand_rides_the_message_with_where_to_put_it(designs, runs):
    context = action_context("alice", runs)
    design = (await designs.create_design({"title": "Box", "language": "solidcraft"}, context))["design"]
    edited = {"filename": "edited-v3.json", "size": 48_000, "version": 3}
    await designs.prompt({"design_id": design["id"], "text": "round the corners", "edited": edited, "viewing": 3, "newest": 5}, context)
    message = runs.started[-1]["input"]["messages"][0]
    assert message["content"].startswith("round the corners\n\n[Designs page: the user is looking at v3 ")
    assert message["content"].endswith(
        "\n\n[Designs page: the user changed the design by hand, starting from v3. Before anything else, run "
        "`install -Dm644 /mnt/user-data/uploads/edited-v3.json /mnt/user-data/workspace/design/model.json`, then `cycle` it as the next version. Keep what they changed.]"
    )
    # The chat's attachment list would put the design's size and a reading hint before the model.
    assert "additional_kwargs" not in message
    # Drawn from nothing: no version to name.
    await designs.prompt({"design_id": design["id"], "text": "save", "edited": {"filename": "edited.json", "size": 155}}, context)
    assert "changed the design by hand. Before" in runs.started[-1]["input"]["messages"][0]["content"]


async def test_a_design_changed_by_hand_is_refused_unless_it_is_a_plain_solidcraft_file(designs, runs):
    context = action_context("alice", runs)
    made = {language: (await designs.create_design({"title": language, "language": language}, context))["design"]["id"] for language in ("openscad", "solidcraft")}
    good = {"filename": "edited.json", "size": 10}
    with pytest.raises(ValueError, match="only a SolidCraft design"):
        await designs.prompt({"design_id": made["openscad"], "text": "x", "edited": good}, context)
    # The name lands in a shell command, so nothing a shell reads as more than a name passes.
    names = ("a b.json", "$(id).json", "a;b.json", "`id`.json", "../a.json", "-r.json", ".json", "a.json\n", "a.scad", "a" * 101 + ".json", None, 7)
    bad = [{**good, "filename": name} for name in names]
    bad += [{**good, "size": size} for size in (0, -1, True, "10", None, 50 * 1024 * 1024 + 1)]
    bad += [{**good, "version": version} for version in (0, "3", True)] + [[], "edited.json", {}]
    for value in bad:
        with pytest.raises(ValueError):
            await designs.prompt({"design_id": made["solidcraft"], "text": "x", "edited": value}, context)
    assert not runs.started


async def test_the_page_shows_the_users_words_without_the_notes_on_a_changed_design(designs, runs):
    context = action_context("alice", runs)
    design = (await designs.create_design({"title": "Box", "language": "solidcraft"}, context))["design"]
    payload = {"design_id": design["id"], "text": "like this", "files": [{"filename": "sketch.png", "size": 3}], "edited": {"filename": "edited.json", "size": 10}}
    await designs.prompt(payload, context)
    sent = runs.started[-1]["input"]["messages"][0]["content"]
    assert sent.index("the user attached") < sent.index("changed the design by hand")
    assert [entry["text"] for entry in simplify_messages([{"type": "human", "content": sent}])] == ["like this"]


PICK = {"version": 3, "body": "lid", "point": [12.504, -3, -0.001], "normal": [0, -1, 0]}


async def test_a_marked_spot_tells_the_model_the_body_the_place_and_how_to_read_the_face(designs, runs):
    context = action_context("alice", runs)
    design = await new_design(designs, runs)
    payload = {"design_id": design["id"], "text": "make this hole wider", "viewing": 3, "newest": 3}
    await designs.prompt({**payload, "pick": PICK}, context)
    assert runs.started[-1]["input"]["messages"][0] == {
        "role": "user",
        "content": "make this hole wider\n\n[Designs page: the user marked a spot on body lid of v3 in the preview: x,y,z = 12.5,-3,0 mm, on a surface that faces 0,-1,0. "
        "Their message is about that spot. Run `python3 /mnt/skills/public/cad-modeling/scripts/cadkit.py face /mnt/user-data/outputs/design/v3 --body=lid --at=12.5,-3,0` "
        "to learn which face it is, then find it in the model.]",
    }
    # Without a mark the message is the user's words alone.
    await designs.prompt(payload, context)
    assert runs.started[-1]["input"]["messages"][0] == {"role": "user", "content": "make this hole wider"}


async def test_cadkit_takes_the_command_for_a_marked_spot(designs, runs):
    design = await new_design(designs, runs)
    pick = {**PICK, "body": "-lid", "point": [-12.5, 3, 0]}  # a value that starts with a minus sign is no option
    await designs.prompt({"design_id": design["id"], "text": "x", "viewing": 3, "pick": pick}, action_context("alice", runs))
    command = re.search(r"`python3 /mnt/(.+?)`", runs.started[-1]["input"]["messages"][0]["content"])[1]
    ran = subprocess.run([sys.executable, *shlex.split(command)], cwd=ROOT, capture_output=True, text=True)
    # There is no version folder here: cadkit's own ERROR line, not argparse's usage, says that it read every argument.
    assert ran.returncode == 2 and ran.stderr.startswith("ERROR: "), ran.stderr


async def test_a_marked_spot_is_checked_part_by_part(designs, runs):
    context = action_context("alice", runs)
    payload = {"design_id": (await new_design(designs, runs))["id"], "text": "x", "viewing": 3, "newest": 5}
    # The body lands in a shell command, so only what cadkit takes as a body's name passes.
    bad = [{**PICK, "body": body} for body in ("", "a b", "$(id)", "a;b", "`id`", "../lid", "lid\n", "a" * 41, None, 7)]
    numbers = ([1, 2], [1, 2, 3, 4], [1, 2, "3"], [1, 2, True], [1, 2, None], [1, 2, float("nan")], [1, 2, float("inf")], "1,2,3", None)
    bad += [{**PICK, key: value} for key in ("point", "normal") for value in numbers]
    bad += [{**PICK, "point": [0, 0, far]} for far in (100_001, -1e9, 10**400)]
    bad += [{**PICK, "normal": normal} for normal in ([0, 0, 0], [0, 0, 2], [1, 1, 1])]
    # A mark belongs to the version on screen: its coordinates name another face on any other.
    bad += [{**PICK, "version": version} for version in (5, 0, "3", True, None)]
    bad += [[], "lid", {}]
    for value in bad:
        with pytest.raises(ValueError):
            await designs.prompt({**payload, "pick": value}, context)
    with pytest.raises(ValueError, match="version on screen"):
        await designs.prompt({"design_id": payload["design_id"], "text": "x", "pick": PICK}, context)
    # A mark without words asks for nothing.
    with pytest.raises(ValueError, match="text must be"):
        await designs.prompt({**payload, "text": " ", "pick": PICK}, context)
    assert not runs.started


async def test_the_page_shows_the_marked_spot_beside_the_users_words(designs, runs):
    context = action_context("alice", runs)
    design = (await designs.create_design({"title": "Box", "language": "solidcraft"}, context))["design"]
    payload = {"design_id": design["id"], "text": "like this", "files": [{"filename": "sketch.png", "size": 3}], "edited": {"filename": "edited.json", "size": 10}}
    await designs.prompt({**payload, "pick": PICK, "viewing": 3, "newest": 3}, context)
    sent = runs.started[-1]["input"]["messages"][0]["content"]
    assert sent.index("the user marked") < sent.index("the user attached") < sent.index("changed the design by hand")
    [shown] = simplify_messages([{"type": "human", "content": sent}])
    assert (shown["text"], shown["pick"]) == ("like this", {"body": "lid", "point": [12.5, -3.0, 0.0]})
    # Only the page's own note is read, never the user's words.
    quoted = sent.split("\n\n")[1] + " That is what I saw."
    [shown] = simplify_messages([{"type": "human", "content": quoted}])
    assert shown["text"] == quoted and "pick" not in shown


async def test_attached_images_ride_the_message_as_the_chats_do(designs, runs):
    """C6: the page stores images in uploads first; the message names them for the uploads middleware."""
    design = await new_design(designs, runs)
    context = action_context("alice", runs)
    files = [{"filename": "sketch.png", "size": 1200}, {"filename": "photo (1).JPG", "size": 3_000_000}]
    await designs.prompt({"design_id": design["id"], "text": "model this bracket", "files": files}, context)
    message = runs.started[-1]["input"]["messages"][0]
    assert message["additional_kwargs"] == {"files": files}
    assert message["content"].startswith("model this bracket\n\n[Designs page: the user attached sketch.png, photo (1).JPG in /mnt/user-data/uploads/.")
    assert "view_image" in message["content"]
    await designs.prompt({"design_id": design["id"], "text": "plain", "files": []}, context)
    assert runs.started[-1]["input"]["messages"][0] == {"role": "user", "content": "plain"}, "no attachment, no extra text"
    started = len(runs.started)
    for bad in (
        "sketch.png",
        [{"filename": "../sketch.png", "size": 1}],
        [{"filename": "a/b.png", "size": 1}],
        [{"filename": "notes.pdf", "size": 1}],
        [{"filename": "sketch.png", "size": 0}],
        [{"filename": " . ", "size": 1}],
        [{"filename": "sketch.png", "size": 20 * 1024 * 1024 + 1}],
        [{"filename": "sketch.png", "size": True}],
        [{"filename": "sketch.png", "size": 1}, {"filename": "sketch.png", "size": 1}],
        [{"filename": f"{n}.png", "size": 1} for n in range(5)],
        [{"filename": "a\x00.png", "size": 1}],
    ):
        with pytest.raises(ValueError):
            await designs.prompt({"design_id": design["id"], "text": "x", "files": bad}, context)
    assert len(runs.started) == started, "a refused attachment starts no run"


async def test_a_users_message_shows_its_words_and_the_names_it_carried(designs, runs):
    design = await new_design(designs, runs)
    await designs.prompt({"design_id": design["id"], "text": "model this", "files": [{"filename": "sketch.png", "size": 3}]}, action_context("alice", runs))
    sent = runs.started[-1]["input"]["messages"][0]
    shown = simplify_messages([{"type": "human", **{key: sent[key] for key in ("content", "additional_kwargs")}}, {"type": "human", "content": "plain [Designs page: the user attached x]"}])
    assert (shown[0]["text"], shown[0]["files"]) == ("model this", ["sketch.png"]), "the model's note is not the user's words"
    assert shown[1]["text"] == "plain [Designs page: the user attached x]" and "files" not in shown[1]


async def test_run_status_releases_the_design_once_the_run_ends(designs, runs):
    design = await new_design(designs, runs)
    context = action_context("alice", runs)
    run = await designs.prompt({"design_id": design["id"], "text": "a plate"}, context)
    runs.status = "running"
    started_at = designs.store.last_run("alice", design["id"])["started_at"]
    assert await designs.run_status({"design_id": design["id"], "run_id": run["run_id"]}, context) == {"status": "running", "stop_reason": None, "error": None, "started_at": started_at}
    assert designs.store.get_design("alice", design["id"])["run_id"] == run["run_id"]
    runs.status = "success"
    # Another run's end leaves the design's own run alone.
    await designs.run_status({"design_id": design["id"], "run_id": "run-other"}, context)
    assert designs.store.get_design("alice", design["id"])["run_id"] == run["run_id"]
    # A design without a log answers that it has no full log.
    assert await designs.run_status({"design_id": design["id"], "run_id": run["run_id"]}, context) == {"status": "success", "stop_reason": None, "error": None, "started_at": started_at, "log_full": False}
    assert designs.store.get_design("alice", design["id"])["run_id"] is None


async def test_the_design_remembers_its_last_run_after_it_ends(designs, runs, monkeypatch):
    """A reload or a reopen after the run still learns which run went last and when it began.

    The page compares that start with its version folders' times to say plainly
    when a run made no version, so the start is read before the host admits the
    run: never later than the run's first file.
    """
    import deerflow_extension_cad_design.actions as actions

    design = await new_design(designs, runs)
    context = action_context("alice", runs)
    ticks = iter(range(0, 60, 9))
    monkeypatch.setattr(actions, "now", lambda: f"2026-12-05T07:00:{next(ticks):02d}Z")
    start = runs.start

    async def slow_start(**kwargs):
        # The host admits the run later than the page asked: the start is the earlier time.
        actions.now()
        return await start(**kwargs)

    monkeypatch.setattr(runs, "start", slow_start)
    run = await designs.prompt({"design_id": design["id"], "text": "a plate"}, context)
    last_run = {"id": run["run_id"], "started_at": "2026-12-05T07:00:00Z"}
    assert (await designs.get_design({"design_id": design["id"]}, context))["last_run"] == last_run
    runs.status = "success"
    assert (await designs.run_status({"design_id": design["id"], "run_id": run["run_id"]}, context))["started_at"] == "2026-12-05T07:00:00Z"
    # The run has ended and the design is free; its last run stays for the next reopen.
    assert designs.store.get_design("alice", design["id"])["run_id"] is None
    assert (await designs.get_design({"design_id": design["id"]}, context))["last_run"] == last_run
    # A run that is not the design's last one has no known start.
    assert (await designs.run_status({"design_id": design["id"], "run_id": "run-other"}, context))["started_at"] is None
    # A refused start leaves the last run as it was.
    runs.refuse = (409, "busy")
    with pytest.raises(AgentRunError):
        await designs.prompt({"design_id": design["id"], "text": "again"}, context)
    assert (await designs.get_design({"design_id": design["id"]}, context))["last_run"] == last_run


@pytest.mark.parametrize("reason", ["loop_capped", "token_capped", "recursion_capped"])
async def test_run_status_says_why_the_host_stopped_a_run(designs, runs, reason):
    design = await new_design(designs, runs)
    context = action_context("alice", runs)
    run = await designs.prompt({"design_id": design["id"], "text": "a plate"}, context)
    runs.status, runs.stop_reason = "error", reason
    assert (await designs.run_status({"design_id": design["id"], "run_id": run["run_id"]}, context))["stop_reason"] == reason
    # An empty or malformed reason from the host reads as none.
    for bad in ("", 7):
        runs.stop_reason = bad
        assert (await designs.run_status({"design_id": design["id"], "run_id": run["run_id"]}, context))["stop_reason"] is None


async def test_run_status_says_why_a_run_failed(designs, runs):
    """The host's error for a failed run (``AgentRun.error``) reaches the page, which shows it under "The run failed."."""
    design = await new_design(designs, runs)
    context = action_context("alice", runs)
    run = await designs.prompt({"design_id": design["id"], "text": "a plate"}, context)

    async def status():
        return await designs.run_status({"design_id": design["id"], "run_id": run["run_id"]}, context)

    # The host's whole message (the worker's _recursion_capped_message), passed on as written.
    capped = "The run stopped at its step limit (recursion_limit=250) before finishing. Send a message to continue."
    runs.status, runs.stop_reason, runs.error = "error", "recursion_capped", capped
    answer = await status()
    assert (answer["status"], answer["stop_reason"], answer["error"]) == ("error", "recursion_capped", capped)
    # Passed on as the host wrote it (markup too: the page sets it as text), trimmed and bounded.
    runs.stop_reason, runs.error = None, "  Artifact delivery incomplete: <b>no</b> produced output artifact was presented\n"
    assert (await status())["error"] == "Artifact delivery incomplete: <b>no</b> produced output artifact was presented"
    runs.error = "x" * (MAX_ERROR_CHARS + 10)
    assert (await status())["error"] == "x" * MAX_ERROR_CHARS + "..."
    # None when the host recorded none, or nothing readable.
    for bad in (None, "", "   ", 7):
        runs.error = bad
        assert (await status())["error"] is None
    # A host older than API 0.2.17 reports no error at all.
    runs.get = lambda **kwargs: _older_run(kwargs["run_id"])
    assert (await status())["error"] is None


async def _older_run(run_id):
    return SimpleNamespace(thread_id="thread-1", run_id=run_id, status="error", stop_reason=None)


async def test_cancel(designs, runs):
    design = await new_design(designs, runs)
    await designs.cancel({"design_id": design["id"], "run_id": "run-9"}, action_context("alice", runs))
    assert runs.cancelled == [("thread-1", "run-9")]


async def test_messages_show_any_tool_by_name_and_one_line(designs, runs):
    design = await new_design(designs, runs)
    render = "python3 /mnt/skills/public/cad-modeling/scripts/cadkit.py render /mnt/user-data/workspace/design/model.scad --design /mnt/user-data/outputs/design --print-layout\necho done"
    runs.state = {
        "values": {
            "messages": [
                {"type": "system", "content": "secret"},
                {"type": "human", "id": "1", "content": "a cube"},
                {"type": "human", "id": "h", "content": "hidden", "additional_kwargs": {"hide_from_ui": True}},
                {
                    "type": "ai",
                    "id": "2",
                    "content": [{"type": "text", "text": "Here"}],
                    "tool_calls": [
                        {"name": "bash", "args": {"description": "Render v1", "command": render}, "id": "a"},
                        {"name": "write_file", "args": {"description": "Write the model", "path": "/mnt/user-data/workspace/design/model.scad", "content": "x" * 50000}, "id": "b"},
                        {"name": "present_files", "args": {"filepaths": [f"/o/{i}.stl" for i in range(8)]}, "id": "c"},
                        {"name": "custom", "args": {"n": 3, "query": "  \n  second line wins\nthird"}, "id": "d"},
                        {"name": "nothing", "args": {"n": 3}, "id": "e"},
                    ],
                },
                {"type": "tool", "id": "3", "name": "bash", "content": "y" * 50000},
            ]
        }
    }
    shown = (await designs.messages({"design_id": design["id"]}, action_context("alice", runs)))["messages"]
    assert [m["role"] for m in shown] == ["user", "assistant", "tool"]
    assert shown[1]["text"] == "Here"
    assert shown[1]["tool_calls"] == [
        {"id": "a", "name": "bash", "summary": render.splitlines()[0]},
        {"id": "b", "name": "write_file", "summary": "/mnt/user-data/workspace/design/model.scad"},
        {"id": "c", "name": "present_files", "summary": "/o/0.stl, /o/1.stl, /o/2.stl, /o/3.stl, /o/4.stl (+3 more)"},
        {"id": "d", "name": "custom", "summary": "second line wins"},
        {"id": "e", "name": "nothing", "summary": ""},
    ]
    assert "args" not in shown[1]["tool_calls"][1], "a call's arguments (a whole file) never reach the page"
    assert shown[2]["tool_name"] == "bash" and len(shown[2]["text"]) == MAX_TOOL_CHARS + 3 and shown[2]["truncated"] is True
    assert shown[1]["truncated"] is False and shown[0]["tool_calls"] == []
    # The checkpoint path has no feed positions; it is the whole checkpoint, never its last 200.
    assert {(m["seq"], m["run_id"]) for m in shown} == {(None, None)}
    assert len(simplify_messages([{"type": "human", "content": "x"}] * 500)) == 500
    # A long answer is cut visibly, not silently.
    (long,) = simplify_messages([{"type": "ai", "content": "z" * (MAX_MESSAGE_CHARS + 10)}])
    assert long["text"].endswith("...") and long["truncated"] is True


async def test_a_clarification_chip_shows_its_question(designs, runs):
    """The model may send `clarification_type` first; the chip names the question, not "approach_choice"."""
    design = await new_design(designs, runs)
    ask = {"clarification_type": "approach_choice", "context": "Both fit the plate.", "question": "Which bolt size should the holes take?", "options": ["M3", "M4"]}
    asked = "🔀 Both fit the plate.\n\nWhich bolt size should the holes take?\n\n  1. M3\n  2. M4"
    runs.state = {
        "values": {
            "messages": [
                {"type": "human", "id": "1", "content": "A plate with two bolt holes"},
                {"type": "ai", "id": "2", "content": "", "tool_calls": [{"name": "ask_clarification", "args": ask, "id": "ask-1"}]},
                {"type": "tool", "id": "3", "name": "ask_clarification", "tool_call_id": "ask-1", "content": asked},
            ]
        }
    }
    shown = (await designs.messages({"design_id": design["id"]}, action_context("alice", runs)))["messages"]
    assert shown[1]["tool_calls"] == [{"id": "ask-1", "name": "ask_clarification", "summary": "Which bolt size should the holes take?"}]
    # The question row reaches the page whole, named by its tool, for the page to show as a question.
    assert {key: shown[2][key] for key in ("role", "tool_name", "tool_call_id", "text", "truncated")} == {"role": "tool", "tool_name": "ask_clarification", "tool_call_id": "ask-1", "text": asked, "truncated": False}
    # A bash command still names its call before anything else.
    assert summarize_args({"question": "why?", "command": "ls -la"}) == "ls -la"


def test_summaries_ignore_what_is_not_an_argument_map():
    assert summarize_args(None) == summarize_args(["ls"]) == summarize_args({}) == ""
    assert summarize_args({"command": "", "description": "Look around"}) == "Look around"
    assert summarize_args({"command": "echo " + "x" * 500}) == ("echo " + "x" * 500)[:MAX_SUMMARY_CHARS] + "..."


def test_a_non_string_mode_is_a_bad_value_not_a_server_error():
    from deerflow_extension_cad_design.actions import design_run_context

    for bad in ([], {}, ["flash"], 3):
        try:
            design_run_context({"mode": bad}, "a" * 32)
        except ValueError:
            continue
        raise AssertionError(f"mode={bad!r} was accepted")


# -- the conversation comes from the durable feed -----------------------------------


def feed_row(seq, kind, text, *, run="run-1", hidden=False, caller="lead_agent", model=None, tool_calls=None, name=None, call_id=None):
    """A row as the host's GET /messages/page returns it: the message dump plus feed fields."""
    content = {"type": kind, "id": f"m-{seq}", "content": text, "additional_kwargs": {"hide_from_ui": True} if hidden else {}}
    if tool_calls is not None:
        content["tool_calls"] = tool_calls
    if kind == "tool":
        content.update(name=name or "bash", tool_call_id=call_id or f"call-{seq}")
    metadata = {"caller": caller, **({"model": model} if model else {})}
    event = {"human": "llm.human.input", "ai": "llm.ai.response", "tool": "llm.tool.result"}[kind]
    return {"thread_id": "thread-1", "run_id": run, "event_type": event, "category": "message", "content": content, "metadata": metadata, "seq": seq, "created_at": "2026-11-30T10:00:00Z"}


def turns(count, start=1):
    """``count`` turns of prompt, tool call, tool result and answer; seq has gaps, as the real feed does."""
    rows, seq = [], start
    for turn in range(1, count + 1):
        call = {"id": f"call-{turn}", "name": "bash", "args": {"command": f"cadkit.py render {turn}"}}
        rows += [
            feed_row(seq, "human", f"prompt {turn}", run=f"run-{turn}"),
            feed_row(seq + 2, "ai", "", run=f"run-{turn}", tool_calls=[call], model="gpt-oss:120b"),
            feed_row(seq + 3, "tool", f"rendered {turn}", run=f"run-{turn}", call_id=f"call-{turn}"),
            feed_row(seq + 5, "ai", f"answer {turn}", run=f"run-{turn}", model="gpt-oss:120b"),
        ]
        seq += 7
    return rows


async def test_messages_page_the_durable_feed_back_to_the_first_prompt(designs, runs):
    design = await new_design(designs, runs)
    context = action_context("alice", runs)
    runs.rows = turns(75)  # 300 rows: past the old 200-message cap
    page = await designs.messages({"design_id": design["id"], "limit": 40}, context)
    assert page["source"] == "feed" and page["has_more"] is True and len(page["messages"]) == 40
    assert page["messages"][-1]["text"] == "answer 75" and page["next_before_seq"] == page["messages"][0]["seq"]
    shown = list(page["messages"])
    while page["has_more"]:
        page = await designs.messages({"design_id": design["id"], "limit": 40, "before_seq": page["next_before_seq"]}, context)
        shown = page["messages"] + shown
    assert [m["text"] for m in shown if m["role"] == "user"] == [f"prompt {turn}" for turn in range(1, 76)]
    assert [m["seq"] for m in shown] == [row["seq"] for row in runs.rows]
    assert runs.pages[0] == {"thread_id": "thread-1", "before_seq": None, "limit": 40}
    # Without a limit the page asks the host for 100.
    await designs.messages({"design_id": design["id"]}, context)
    assert runs.pages[-1]["limit"] == 100


async def test_messages_survive_compaction(designs, runs):
    """Compaction leaves the checkpoint with its preserved tail; the feed still has every turn."""
    design = await new_design(designs, runs)
    runs.rows = turns(4)
    runs.state = {"values": {"messages": [{"type": "human", "id": "m-22", "content": "prompt 4"}, {"type": "ai", "id": "m-27", "content": "answer 4"}]}}
    page = await designs.messages({"design_id": design["id"]}, action_context("alice", runs))
    assert page["source"] == "feed"
    assert [m["text"] for m in page["messages"] if m["role"] == "user"] == ["prompt 1", "prompt 2", "prompt 3", "prompt 4"]


async def test_the_cursor_comes_from_the_host_page(designs, runs):
    """Hidden rows are left out of the page, never out of the cursor: no page repeats or skips."""
    design = await new_design(designs, runs)
    context = action_context("alice", runs)
    runs.rows = [feed_row(1, "human", "first"), feed_row(2, "ai", "one"), feed_row(3, "human", "image context", hidden=True), feed_row(4, "ai", "two")]
    page = await designs.messages({"design_id": design["id"], "limit": 2}, context)
    assert [m["text"] for m in page["messages"]] == ["two"] and page["next_before_seq"] == 3 and page["has_more"] is True
    hidden_only = [feed_row(1, "human", "first"), feed_row(2, "ai", "x", hidden=True), feed_row(3, "ai", "y", hidden=True)]
    runs.rows = hidden_only
    page = await designs.messages({"design_id": design["id"], "limit": 2}, context)
    # A page can be empty while older rows remain: the page must still offer "earlier".
    assert page["messages"] == [] and page["has_more"] is True and page["next_before_seq"] == 2
    older = await designs.messages({"design_id": design["id"], "limit": 2, "before_seq": 2}, context)
    assert [m["text"] for m in older["messages"]] == ["first"] and older["has_more"] is False and older["next_before_seq"] is None


async def test_messages_fall_back_to_the_checkpoint(designs, runs, monkeypatch):
    design = await new_design(designs, runs)
    context = action_context("alice", runs)
    runs.state = {"values": {"messages": [{"type": "human", "id": "1", "content": "a cube"}, {"type": "ai", "id": "2", "content": "Done."}]}}
    expected = {"messages": simplify_messages(runs.state["values"]["messages"]), "has_more": False, "next_before_seq": None, "source": "checkpoint"}
    # A thread with no feed rows (an older thread, or a memory feed after a restart).
    assert await designs.messages({"design_id": design["id"]}, context) == expected
    # A feed page before a position is the feed's answer, even when empty.
    assert (await designs.messages({"design_id": design["id"], "before_seq": 5}, context))["source"] == "feed"
    # A host older than API 0.2.16 has no feed method at all.
    monkeypatch.delattr(type(runs), "list_messages")
    assert not hasattr(runs, "list_messages")
    assert await designs.messages({"design_id": design["id"]}, context) == expected
    assert await designs.messages({"design_id": design["id"], "before_seq": 5}, context) == {"messages": [], "has_more": False, "next_before_seq": None, "source": "checkpoint"}


@pytest.mark.parametrize("status", [404, 501, 503])
async def test_messages_use_the_checkpoint_when_the_host_cannot_serve_the_feed(designs, runs, monkeypatch, status):
    """The memory database backend has no feedback store: a feed page holding a run's last answer is a 503."""
    design = await new_design(designs, runs)
    context = action_context("alice", runs)
    runs.rows = turns(2)
    runs.state = {"values": {"messages": [{"type": "human", "id": "1", "content": "a cube"}, {"type": "ai", "id": "2", "content": "Done."}]}}

    async def unavailable(**_):
        raise AgentRunError(status, "Feedback not available")

    monkeypatch.setattr(runs, "list_messages", unavailable)
    page = await designs.messages({"design_id": design["id"]}, context)
    assert page == {"messages": simplify_messages(runs.state["values"]["messages"]), "has_more": False, "next_before_seq": None, "source": "checkpoint"}
    assert await designs.messages({"design_id": design["id"], "before_seq": 5}, context) == {"messages": [], "has_more": False, "next_before_seq": None, "source": "checkpoint"}


@pytest.mark.parametrize("status", [403, 422])
async def test_a_refused_feed_read_is_not_hidden_behind_the_checkpoint(designs, runs, monkeypatch, status):
    design = await new_design(designs, runs)

    async def refused(**_):
        raise AgentRunError(status, "Permission denied: runs:read")

    monkeypatch.setattr(runs, "list_messages", refused)
    with pytest.raises(AgentRunError) as caught:
        await designs.messages({"design_id": design["id"]}, action_context("alice", runs))
    assert caught.value.status_code == status


async def test_feed_rows_simplify_like_the_chat_shows_them(designs, runs):
    design = await new_design(designs, runs)
    call = {"id": "call-1", "name": "write_file", "args": {"path": "/mnt/user-data/workspace/design/model.scad", "content": "x" * 50000}}
    runs.rows = [
        feed_row(1, "human", "a cube"),
        feed_row(2, "ai", "Writing it.", tool_calls=[call], model="gpt-oss:120b"),
        feed_row(3, "tool", "y" * 50000, name="write_file", call_id="call-1"),
        feed_row(4, "tool", "subagent's own step", caller="subagent:general-purpose"),
        feed_row(5, "ai", "hidden", hidden=True),
        {"seq": 6, "run_id": "run-1", "content": "not a message", "metadata": {}},
        feed_row(7, "ai", "z" * (MAX_MESSAGE_CHARS + 1)),
    ]
    shown = (await designs.messages({"design_id": design["id"]}, action_context("alice", runs)))["messages"]
    assert [(m["seq"], m["role"]) for m in shown] == [(1, "user"), (2, "assistant"), (3, "tool"), (7, "assistant")]
    user, answer, result, long = shown
    assert user == {"id": "m-1", "seq": 1, "run_id": "run-1", "role": "user", "text": "a cube", "truncated": False, "tool_calls": []}
    assert answer["model"] == "gpt-oss:120b" and answer["tool_calls"] == [{"id": "call-1", "name": "write_file", "summary": "/mnt/user-data/workspace/design/model.scad"}]
    assert "x" * 100 not in repr(answer), "a call's arguments never reach the page"
    assert (result["tool_name"], result["tool_call_id"], result["truncated"], len(result["text"])) == ("write_file", "call-1", True, MAX_TOOL_CHARS + 3)
    assert long["truncated"] is True and "model" not in long


@pytest.mark.parametrize("bad", [{"before_seq": 0}, {"before_seq": True}, {"before_seq": "5"}, {"before_seq": 2**63}, {"limit": 0}, {"limit": 201}, {"limit": True}, {"limit": 1.5}])
async def test_paging_arguments_are_validated(designs, runs, bad):
    design = await new_design(designs, runs)
    with pytest.raises(ValueError):
        await designs.messages({"design_id": design["id"], **bad}, action_context("alice", runs))
    assert runs.pages == []


# -- each design keeps its own model, mode and effort -------------------------------


async def test_a_prompt_records_the_designs_choice_from_the_checked_context(designs, runs):
    design = await new_design(designs, runs)
    context = action_context("alice", runs)
    await designs.prompt({"design_id": design["id"], "text": "x", "context": {**ULTRA, "agent_name": "other"}}, context)
    choice = {"model_name": "qwen3:8b", "mode": "ultra", "reasoning_effort": "high", "subagent_model_name": "gpt-4o-mini"}
    assert (await designs.get_design({"design_id": design["id"]}, context))["choice"] == choice
    # A page without composer controls sends no context: the record stays.
    await designs.prompt({"design_id": design["id"], "text": "x"}, context)
    assert (await designs.get_design({"design_id": design["id"]}, context))["choice"] == choice
    # Like the run, the record drops a subagent model on a run that does not delegate.
    await designs.prompt({"design_id": design["id"], "text": "x", "context": {**ULTRA, "mode": "pro", "subagent_enabled": False}}, context)
    assert (await designs.get_design({"design_id": design["id"]}, context))["choice"] == {"model_name": "qwen3:8b", "mode": "pro", "reasoning_effort": "high"}


async def test_a_refused_start_records_no_choice(designs, runs):
    """A model the user may not use (a 403 at admission) is not remembered for the design."""
    design = await new_design(designs, runs)
    context = action_context("alice", runs)
    runs.refuse = (403, "Model not allowed")
    with pytest.raises(AgentRunError):
        await designs.prompt({"design_id": design["id"], "text": "x", "context": ULTRA}, context)
    assert (await designs.get_design({"design_id": design["id"]}, context))["choice"] is None


async def test_a_new_design_takes_the_pages_choice_or_the_most_recent(designs, runs):
    context = action_context("alice", runs)
    first = await new_design(designs, runs)
    await designs.prompt({"design_id": first["id"], "text": "x", "context": {"model_name": "qwen3:8b", "mode": "flash"}}, context)
    copied = await designs.create_design({"title": "Copy"}, context)
    # The model carries over; Flash does not, so the page opens it in the model's default mode.
    assert copied["choice"] == {"model_name": "qwen3:8b"}
    assert (await designs.get_design({"design_id": copied["design"]["id"]}, context))["choice"] == copied["choice"]
    given = await designs.create_design({"title": "Given", "choice": {"model_name": "gpt-oss:120b", "mode": "pro", "thinking_enabled": True}}, context)
    assert given["choice"] == {"model_name": "gpt-oss:120b", "mode": "pro"}
    other = await designs.create_design({"title": "Bob's"}, action_context("bob", runs))
    assert other["choice"] is None, "another owner's choice never carries over"


@pytest.mark.parametrize("choice", ["flash", ["mode"], {"mode": "turbo"}, {"model_name": "a b"}, {"reasoning_effort": "very high"}, {"subagent_model_name": 3}])
async def test_a_bad_choice_is_refused_before_a_thread_is_made(designs, runs, choice):
    with pytest.raises(ValueError):
        await designs.create_design({"title": "x", "choice": choice}, action_context("alice", runs))
    assert runs.threads == []


# -- the detailed log ---------------------------------------------------------------


async def test_the_detailed_switch_is_the_stores_never_the_pages(designs, runs, store):
    design = await new_design(designs, runs)
    context = action_context("alice", runs)
    forged = {"plugin_options": {"cad-design": {"design_id": design["id"], "detail": True}}}
    await designs.prompt({"design_id": design["id"], "text": "x", "context": forged}, context)
    assert runs.started[-1]["context"]["plugin_options"]["cad-design"] == {"design_id": design["id"]}
    assert not designs.traces.exists(), "an unlogged design never creates the log file"
    assert await designs.set_detailed({"design_id": design["id"], "on": True}, context) == {"detailed": True}
    assert (await designs.get_design({"design_id": design["id"]}, context))["detailed"] is True
    unforged = {"plugin_options": {"cad-design": {"design_id": design["id"], "detail": False}}}
    await designs.prompt({"design_id": design["id"], "text": "x", "context": unforged}, context)
    assert runs.started[-1]["context"]["plugin_options"]["cad-design"] == {"design_id": design["id"], "detail": True}
    assert designs.traces.path == store.path.with_name("traces.sqlite")
    await designs.set_detailed({"design_id": design["id"], "on": False}, context)
    await designs.prompt({"design_id": design["id"], "text": "x", "context": {}}, context)
    assert runs.started[-1]["context"]["plugin_options"]["cad-design"] == {"design_id": design["id"]}


async def test_switching_the_log_off_on_a_never_logged_design_creates_nothing(designs, runs):
    design = await new_design(designs, runs)
    assert await designs.set_detailed({"design_id": design["id"], "on": False}, action_context("alice", runs)) == {"detailed": False}
    assert not designs.traces.exists()


@pytest.mark.parametrize("on", [None, "yes", 1])
async def test_the_switch_takes_a_boolean(designs, runs, on):
    design = await new_design(designs, runs)
    with pytest.raises(ValueError):
        await designs.set_detailed({"design_id": design["id"], "on": on}, action_context("alice", runs))


async def test_the_log_actions_are_the_owners_only(designs, runs):
    design = await new_design(designs, runs)
    for name, payload in (
        ("set_detailed", {"design_id": design["id"], "on": True}),
        ("trace_runs", {"design_id": design["id"]}),
        ("export_run", {"design_id": design["id"], "run_id": "run-1"}),
        ("clear_trace", {"design_id": design["id"]}),
    ):
        with pytest.raises(AgentRunError) as caught:
            await getattr(designs, name)(payload, action_context("bob", runs))
        assert caught.value.status_code == 404, name
    assert (await designs.library({}, action_context("bob", runs)))["designs"] == []
    assert not designs.traces.exists()


async def test_an_owner_sets_what_a_designs_next_runs_are_told(designs, runs):
    context = action_context("alice", runs)
    design = await new_design(designs, runs)
    given = {"design_id": design["id"], "variant": "standard", "notes": False}
    assert await designs.set_variant(given, context) == {"variant": "standard", "notes": False}
    assert designs.store.variant(design["id"]) == ("standard", False)
    assert await designs.set_variant({"design_id": design["id"], "variant": None, "notes": None}, context) == {"variant": None, "notes": None}
    assert designs.store.variant(design["id"]) == (None, None)
    for bad in ({"variant": "compact"}, {"notes": True}, {"variant": "extended", "notes": None}, {"variant": None, "notes": "yes"}):
        with pytest.raises(ValueError):
            await designs.set_variant({"design_id": design["id"], **bad}, context)
    with pytest.raises(AgentRunError) as caught:
        await designs.set_variant(given, action_context("bob", runs))
    assert caught.value.status_code == 404


async def test_the_library_lists_the_owners_live_designs_with_their_logs(designs, runs):
    context = action_context("alice", runs)
    logged, plain, trashed = [await new_design(designs, runs, title=title) for title in ("Logged", "Plain", "Trashed")]
    await designs.set_detailed({"design_id": logged["id"], "on": True}, context)
    await designs.delete_design({"design_id": trashed["id"]}, context)
    library = (await designs.library({}, context))["designs"]
    assert {entry["id"] for entry in library} == {logged["id"], plain["id"]}
    entry = next(entry for entry in library if entry["id"] == logged["id"])
    assert entry == {
        "id": logged["id"],
        "title": "Logged",
        "thread_id": logged["thread_id"],
        "updated_at": logged["updated_at"],
        "language": "openscad",
        "detailed": True,
        "runs": 0,
        "calls": 0,
        "bytes": 0,
        "first_at": None,
        "last_at": None,
        "provider_models": [],
        "variants": [],
        "families": [],
        "full": False,
    }
    assert next(entry for entry in library if entry["id"] == plain["id"])["detailed"] is False
    # A trashed design without a log is not listed among the logs to clear.
    assert (await designs.library({}, context))["trash"] == []


async def test_purge_takes_the_designs_log_with_it(designs, runs):
    design = await new_design(designs, runs)
    context = action_context("alice", runs)
    await designs.set_detailed({"design_id": design["id"], "on": True}, context)
    await designs.delete_design({"design_id": design["id"]}, context)
    runs.delete_refuse = (409, "Thread has work in flight")
    with pytest.raises(AgentRunError):
        await designs.purge_design({"design_id": design["id"]}, context)
    assert designs.traces.detailed(design["id"]), "a refused purge keeps the log with the design"
    runs.delete_refuse = None
    await designs.purge_design({"design_id": design["id"]}, context)
    assert not designs.traces.detailed(design["id"])
    assert designs.traces.stats([design["id"]])[design["id"]]["detailed"] is False
