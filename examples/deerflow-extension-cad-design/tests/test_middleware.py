"""The design brief reaches design runs only.

The host forwards only removed tools and appended system text from a
``MODEL_LOGICAL`` middleware, so the cases that matter run through its
isolation wrapper when the host is installed (backend/.venv); the bare calls
cover the middleware's own logic on a checkout without it.
"""

import sqlite3
from types import SimpleNamespace

import pytest
from deerflow_extension_api import AgentBuildContext, AgentScope, HostPolicySnapshot, ModelTraits, Placement, model_family_key
from langchain.agents.middleware.types import ModelRequest
from langchain_core.messages import SystemMessage

from deerflow_extension_cad_design.constants import MEDIA_TOOLS
from deerflow_extension_cad_design.middleware import Contributor, DesignMode
from deerflow_extension_cad_design.notes import BRIEFS, CADQUERY_BRIEF, COMPACT_READING, DESIGN_BRIEF, DETAIL_NOTE, FAMILY_NOTES, LOOP_CARD, NO_CONTAINER, NO_TOOLS, SOLIDCRAFT_BRIEF
from deerflow_extension_cad_design.store import Store
from deerflow_extension_cad_design.trace_middleware import DesignTrace
from deerflow_extension_cad_design.variants import DEFAULTS

DESIGN = "a" * 32
OTHER_TOOL = {"type": "function", "function": {"name": "web_search", "description": "", "parameters": {}}}
BASH = {"type": "function", "function": {"name": "bash", "description": "", "parameters": {}}}


@pytest.fixture
def store(tmp_path):
    store = Store(tmp_path / "d.sqlite")
    store.create_design("alice", DESIGN, "One", "thread-1")
    return store


def request(context, tools=(OTHER_TOOL, BASH)):
    return ModelRequest(model=None, messages=[], system_message=SystemMessage(content="BASE", id="sys"), tools=list(tools), state={}, runtime=SimpleNamespace(context=context))


def flagged(thread="thread-1", design=DESIGN, detail=False, **others):
    option = {"design_id": design, "detail": True} if detail else {"design_id": design}
    return {"thread_id": thread, "plugin_options": {"cad-design": option, **others}}


def run(middleware, req):
    seen = []
    middleware.wrap_model_call(req, lambda r: seen.append(r) or "ok")
    return seen[0]


async def arun(middleware, req):
    seen = []

    async def handler(r):
        seen.append(r)
        return "ok"

    await middleware.awrap_model_call(req, handler)
    return seen[0]


def lead(container, model=None):
    """The build context of a lead agent on a host with or without per-thread containers, for one model."""
    return AgentBuildContext(scope=AgentScope.LEAD, policy=HostPolicySnapshot(sandbox_container=container), model=model or ModelTraits())


def brief(store, context, **variants):
    """The contribution that carries the brief: the one at MODEL_LOGICAL."""
    contributor = Contributor(store, variants={**DEFAULTS, **variants})
    (placed,) = [placed for placed in contributor.contribute_middlewares(None, context) if placed.placement == Placement.MODEL_LOGICAL]
    return placed


def wrapped(store, container=True, model=None, **variants):
    """DesignMode as the host injects it."""
    injection = pytest.importorskip("deerflow.extensions.injection")
    placed = brief(store, lead(container, model), **variants)
    diagnostics = []
    return injection.isolate(placed, "cad-design", diagnostics.append), diagnostics


ORDINARY = [
    {},
    {"thread_id": "thread-1"},
    # A design flag the run's own thread does not back: a forged or stale option.
    flagged(thread="thread-2"),
    flagged(design="b" * 32),
    {"thread_id": "thread-1", "plugin_options": {"cad-design": {"design_id": "../x"}}},
    {"thread_id": "thread-1", "plugin_options": {"cad-design": "a" * 32}},
]


@pytest.mark.parametrize("context", ORDINARY)
async def test_without_a_design_run_nothing_changes(store, context):
    middleware = DesignMode(store, container=True)
    for sent in (run(middleware, request(context)), await arun(middleware, request(context))):
        assert sent.tools == [OTHER_TOOL, BASH]
        assert sent.system_message.content == "BASE"


@pytest.mark.parametrize("context", ORDINARY)
def test_through_the_host_wrapper_nothing_changes_outside_a_design_run(store, context):
    middleware, diagnostics = wrapped(store)
    original = request(context)
    sent = run(middleware, original)
    assert sent.tools == original.tools and sent.system_message.content == "BASE"
    assert not diagnostics


def test_no_flag_never_touches_the_store(tmp_path):
    store = Store(tmp_path / "never.sqlite")
    run(DesignMode(store), request({"thread_id": "t"}))
    assert not store.exists()


async def test_a_design_run_gets_the_brief_and_keeps_its_other_tools(store):
    middleware = DesignMode(store, container=True)
    for sent in (run(middleware, request(flagged())), await arun(middleware, request(flagged()))):
        assert sent.tools == [OTHER_TOOL, BASH]
        assert sent.system_message.content == "BASE\n\n" + DESIGN_BRIEF
        assert sent.system_message.id == "sys"


#: The media tools between other tools, one of them a tool object as the host binds them, not a schema.
VIEW_IMAGE = SimpleNamespace(name="view_image")
WITH_MEDIA = (OTHER_TOOL, *(SimpleNamespace(name=name) for name in sorted(MEDIA_TOOLS - {"generate_image"})), BASH, {"type": "function", "function": {"name": "generate_image", "description": "", "parameters": {}}}, VIEW_IMAGE)


@pytest.mark.parametrize("variants", [{}, {"routing": "off"}])
@pytest.mark.parametrize("container", [True, False])
def test_through_the_host_wrapper_a_design_run_is_not_offered_the_media_tools(store, container, variants):
    """A part needs no picture or clip, and their five schemas cost more than the brief (item 69)."""
    assert MEDIA_TOOLS == {"generate_image", "generate_video", "list_media_models", "refine_start", "refine_verdict"}
    middleware, diagnostics = wrapped(store, container=container, model=LOCAL, **variants)
    context = {**flagged(), "run_id": "run-1"}
    # Each call of a run names the same tools, whatever the store holds by then: a change would
    # make the provider read the whole conversation again.
    for _ in range(2):
        sent = run(middleware, request(context, tools=WITH_MEDIA))
        assert sent.tools == [OTHER_TOOL, BASH, VIEW_IMAGE]
        assert sent.system_message.content.startswith("BASE\n\n" + DESIGN_BRIEF)
    assert not diagnostics


@pytest.mark.parametrize("context", ORDINARY)
def test_through_the_host_wrapper_any_other_run_keeps_the_media_tools(store, context):
    middleware, diagnostics = wrapped(store)
    assert run(middleware, request(context, tools=WITH_MEDIA)).tools == list(WITH_MEDIA)
    assert not diagnostics


def test_through_the_host_wrapper_the_brief_reaches_the_model(store):
    middleware, diagnostics = wrapped(store, container=True)
    sent = run(middleware, request(flagged()))
    assert sent.system_message.content == "BASE\n\n" + DESIGN_BRIEF and sent.tools == [OTHER_TOOL, BASH]
    sent = run(middleware, request(flagged(), tools=(OTHER_TOOL,)))
    assert sent.system_message.content == "BASE\n\n" + DESIGN_BRIEF + "\n\n" + NO_CONTAINER
    assert not diagnostics


def test_through_the_host_wrapper_a_shell_without_container_mode_gets_the_setup_line(store):
    # Another sandbox provider or the AIO provider's shared external container: a bash tool is
    # bound, but not to a CAD container of the thread's own, and the page shows its setup
    # banner. The brief must say the same.
    middleware, diagnostics = wrapped(store, container=False)
    sent = run(middleware, request(flagged()))
    assert sent.system_message.content == "BASE\n\n" + DESIGN_BRIEF + "\n\n" + NO_CONTAINER
    assert sent.tools == [OTHER_TOOL, BASH] and not diagnostics


async def test_without_bash_the_model_is_told_to_send_the_user_to_the_setup(store):
    sent = await arun(DesignMode(store, container=True), request(flagged(), tools=(OTHER_TOOL,)))
    assert sent.tools == [OTHER_TOOL]
    assert sent.system_message.content.endswith(NO_CONTAINER)
    for command in ("make sandbox-enable MODE=container", "restart the Gateway", "the CAD image builds itself"):
        assert command in NO_CONTAINER
    # The image needs no command of its own: every start builds it.
    assert "sandbox-cad-image" not in NO_CONTAINER and "IMAGE=" not in NO_CONTAINER
    # A tool object (not a schema dict) named bash counts too.
    sent = await arun(DesignMode(store, container=True), request(flagged(), tools=(SimpleNamespace(name="bash"),)))
    assert NO_CONTAINER not in sent.system_message.content


def test_the_brief_names_the_fixed_paths_and_stays_short():
    for text in (
        "/mnt/user-data/outputs/design",
        "/mnt/user-data/workspace/design/model.scad",
        " cycle ",
        "/mnt/skills/public/cad-modeling/SKILL.md",
        "report.json",
        # The requirements, which compaction summarises away from the conversation (item 79 A6).
        "the requirements in /mnt/user-data/workspace/design/spec.json",
        # The edit tool the loop detector counts as progress; a bash edit is not (item 79 G2).
        "in place with str_replace, not bash",
    ):
        assert text in DESIGN_BRIEF, text
    # 1100 until the brief spelled out the whole command, the path rules and the honest ending;
    # 1510 while it also asked for present_files, which the run's surface claim made needless.
    # cycle (one command for render, spec, check, views and print) made it 24 characters shorter.
    # 1350 -> 1470 (2026-12-08, item 79 A6, E7, G2): the brief names spec.json, str_replace and
    # that its absolute paths hold in scripts too, over the lead prompt's relative-path advice;
    # design runs dropped plan mode at the same time, which saves far more than this costs.
    # backend/tests/test_context_fit_critical.py measures the whole request.
    assert len(DESIGN_BRIEF) + len(NO_CONTAINER) <= 1470


@pytest.mark.parametrize(("language", "its_brief"), [("cadquery", CADQUERY_BRIEF), ("solidcraft", SOLIDCRAFT_BRIEF)])
def test_a_design_in_another_language_gets_its_own_brief_through_the_host_wrapper(tmp_path, language, its_brief):
    store = Store(tmp_path / "d.sqlite")
    store.create_design("alice", DESIGN, "Gears", "thread-1", language=language)
    middleware, diagnostics = wrapped(store, container=True)
    assert run(middleware, request(flagged())).system_message.content == "BASE\n\n" + its_brief
    assert run(middleware, request(flagged(), tools=(OTHER_TOOL,))).system_message.content == "BASE\n\n" + its_brief + "\n\n" + NO_CONTAINER
    assert not diagnostics


def test_the_cadquery_brief_is_the_openscad_brief_with_its_working_file_and_one_line():
    """The OpenSCAD brief stays byte for byte (item 69's standard); the CadQuery one differs only where it must."""
    command = "cadkit.py cycle /mnt/user-data/workspace/design/model.py --design /mnt/user-data/outputs/design"
    assert command in CADQUERY_BRIEF and "model.scad" not in CADQUERY_BRIEF
    assert "/mnt/skills/public/cad-modeling/references/cadquery.md" in CADQUERY_BRIEF and "never OpenSCAD" in CADQUERY_BRIEF
    added = [line for line in CADQUERY_BRIEF.splitlines() if line not in DESIGN_BRIEF.replace("model.scad", "model.py").splitlines()]
    assert len(added) == 1 and added[0].startswith("This design is written in CadQuery")
    # The one line costs about 30 tokens on a CadQuery design run; test_context_fit_critical.py measures the request.
    assert len(CADQUERY_BRIEF) - len(DESIGN_BRIEF) <= 125
    # SKILL.md's step 2 writes OpenSCAD unless the brief names CadQuery (tests/skills/test_cad_modeling.py).
    assert "CadQuery" not in DESIGN_BRIEF and "SolidCraft" not in DESIGN_BRIEF


def test_the_solidcraft_brief_differs_in_its_language_and_how_it_is_edited():
    """model.json is only SolidCraft's to write: the brief must not ask for str_replace on it."""
    command = "cadkit.py cycle /mnt/user-data/workspace/design/model.json --design /mnt/user-data/outputs/design"
    assert command in SOLIDCRAFT_BRIEF and "model.scad" not in SOLIDCRAFT_BRIEF and "str_replace" not in SOLIDCRAFT_BRIEF
    shared = DESIGN_BRIEF.replace("model.scad", "model.json").splitlines()
    added = [line for line in SOLIDCRAFT_BRIEF.splitlines() if line not in shared]
    assert len(added) == 2
    assert added[0].startswith("This design is written in SolidCraft") and "/mnt/skills/public/cad-modeling/references/solidcraft.md" in added[0]
    # write_file is what the loop detector counts as progress here (FORK.md §42).
    assert "solidcraft-cli" in added[1] and "write_file" in added[1]
    assert len(SOLIDCRAFT_BRIEF) - len(DESIGN_BRIEF) <= 180


def test_the_brief_leaves_no_other_folder_to_render_into():
    """The page lists one folder; the skill and cadkit's help name others.

    Every command starts in /mnt/user-data/workspace, the skill writes
    ``/mnt/user-data/outputs/<design>`` and cadkit's help ``.../outputs/stand``,
    and cadkit reports success for any ``--design``: a render anywhere else
    ends with a clean summary and nothing on the page.
    """
    # One command renders the next version and checks it, so no check is run on another folder either.
    command = "python3 /mnt/skills/public/cad-modeling/scripts/cadkit.py cycle /mnt/user-data/workspace/design/model.scad --design /mnt/user-data/outputs/design"
    assert f"`{command}`" in DESIGN_BRIEF and "then runs spec, check, views and print on it" in DESIGN_BRIEF
    for rule in (
        "shows only the newest version folder under /mnt/user-data/outputs/design and sees no other folder",
        "absolute paths only",
        # The lead prompt advises relative paths in scripts whenever bash is bound (item 79 E7).
        "absolute paths only, in scripts too, whatever the general instructions prefer",
        "`<design>` and cadkit's example `stand` both mean `design` here",
        "`--design` never ends in v<N>",
    ):
        assert rule in DESIGN_BRIEF, rule
    # Every path the brief gives is absolute.
    for word in DESIGN_BRIEF.replace("`", " ").replace("(", " ").split():
        if "/" in word and word != "v<N>:":
            assert word.startswith("/mnt/"), word


def test_the_brief_asks_for_an_honest_ending_and_no_presented_file():
    """Models say they finished when no render reached the folder.

    Without a render line for this folder the answer starts "No new version:".
    The brief no longer asks for ``present_files``: a design run names the
    folder as shown by the page (test_actions.py), which meets the host's
    delivery check, and local models skipped the call anyway.
    """
    assert 'no render printed `v<N>: ... -> /mnt/user-data/outputs/design/v<N>`, begin with "No new version:" and why; never say done' in DESIGN_BRIEF
    assert "present_files" not in DESIGN_BRIEF


def test_a_trashed_design_gets_no_brief(store):
    store.delete("alice", DESIGN)
    assert run(DesignMode(store, container=True), request(flagged())).system_message.content == "BASE"


def test_the_contributor_is_lead_only(store):
    placed = Contributor(store).contribute_middlewares(None, lead(True))
    # The brief outer of retries and the guard; the detailed log's recorder inner of every transform.
    assert [(p.placement, type(p.middleware)) for p in placed] == [(Placement.MODEL_LOGICAL, DesignMode), (Placement.MODEL_PHYSICAL, DesignTrace)]
    assert {p.scope for p in placed} == {AgentScope.LEAD}
    assert placed[1].middleware.store is store and placed[1].middleware.traces.path == store.path.with_name("traces.sqlite")
    # The brief is the lead's: a delegated subagent works from the task the lead writes it.
    assert Contributor(store).contribute_middlewares(None, SimpleNamespace(scope=AgentScope.SUBAGENT)) == ()


def test_the_contributor_reads_container_mode_from_the_build_policy(store):
    def container(context):
        return brief(store, context).middleware.container

    assert container(lead(True)) is True
    assert container(lead(False)) is False
    # The default policy, and a host older than API 0.2.15 whose policy lacks the field.
    assert container(AgentBuildContext(scope=AgentScope.LEAD)) is False
    assert container(SimpleNamespace(scope=AgentScope.LEAD, policy=SimpleNamespace())) is False
    assert container(SimpleNamespace(scope=AgentScope.LEAD)) is False


# -- the detailed log's note ----------------------------------------------------------


async def test_a_logged_design_run_gets_the_detail_note_after_the_brief(store):
    middleware = DesignMode(store, container=True)
    for sent in (run(middleware, request(flagged(detail=True))), await arun(middleware, request(flagged(detail=True)))):
        assert sent.system_message.content == "BASE\n\n" + DESIGN_BRIEF + "\n\n" + DETAIL_NOTE
    assert DETAIL_NOTE not in run(middleware, request(flagged())).system_message.content


def test_the_detail_note_stays_out_beside_the_ultracode_brief(store):
    # The workflows options bring the Ultracode brief; with it a 32K model has no room for the note.
    workflows = {"community.workflows": {"mode": "ultracode"}}
    sent = run(DesignMode(store, container=True), request(flagged(detail=True, **workflows)))
    assert sent.system_message.content == "BASE\n\n" + DESIGN_BRIEF


def test_a_full_log_gets_no_detail_note(store):
    # A full log stores no more calls, so there is nothing to narrate for.
    full = SimpleNamespace(full=lambda design_id: design_id == DESIGN)
    assert run(DesignMode(store, container=True, traces=full), request(flagged(detail=True))).system_message.content == "BASE\n\n" + DESIGN_BRIEF
    # A run that is not logged never reads the log.
    unread = SimpleNamespace(full=lambda design_id: pytest.fail("the log was read"))
    assert run(DesignMode(store, container=True, traces=unread), request(flagged())).system_message.content == "BASE\n\n" + DESIGN_BRIEF


def test_an_unreadable_log_never_fails_the_run(store):
    # A corrupt or locked traces.sqlite: the call goes on with the brief, unnarrated, as the recorder skips its write.
    def broken(design_id):
        raise sqlite3.OperationalError("database is locked")

    middleware = DesignMode(store, container=True, traces=SimpleNamespace(full=broken))
    assert run(middleware, request(flagged(detail=True))).system_message.content == "BASE\n\n" + DESIGN_BRIEF


def test_a_run_that_cannot_render_gets_the_setup_line_not_the_note(store):
    for middleware, tools in ((DesignMode(store, container=False), (OTHER_TOOL, BASH)), (DesignMode(store, container=True), (OTHER_TOOL,))):
        sent = run(middleware, request(flagged(detail=True), tools=tools))
        assert sent.system_message.content == "BASE\n\n" + DESIGN_BRIEF + "\n\n" + NO_CONTAINER


@pytest.mark.parametrize("context", ORDINARY)
def test_a_detail_flag_without_a_design_run_adds_nothing(store, context):
    options = context.get("plugin_options", {}).get("cad-design")
    if isinstance(options, dict):
        context = {**context, "plugin_options": {"cad-design": {**options, "detail": True}}}
    assert run(DesignMode(store, container=True), request(context)).system_message.content == "BASE"


def test_through_the_host_wrapper_the_detail_note_reaches_the_model(store):
    middleware, diagnostics = wrapped(store, container=True)
    sent = run(middleware, request(flagged(detail=True)))
    assert sent.system_message.content == "BASE\n\n" + DESIGN_BRIEF + "\n\n" + DETAIL_NOTE and sent.tools == [OTHER_TOOL, BASH]
    assert not diagnostics


def test_the_detail_note_stays_short():
    # About 60 tokens; backend/tests/test_context_fit_critical.py measures the whole request.
    assert len(DETAIL_NOTE) <= 400


# -- what the model decides (variants.py) -----------------------------------------------


def model(model_id, **others):
    return ModelTraits(**{"name": model_id, "model_id": model_id, "family": model_family_key(model_id), "local": True, "tools": True, **others})


LOCAL, CLOUD = model("gpt-oss:120b"), model("claude-opus-5-6", local=False)


def told(middleware, context=None, tools=(OTHER_TOOL, BASH)):
    """The passages a run's system text gained."""
    sent = run(middleware, request(context or flagged(), tools=tools)).system_message.content
    assert sent.startswith("BASE\n\n")
    return sent.removeprefix("BASE\n\n")


@pytest.mark.parametrize("language", list(BRIEFS))
def test_through_the_host_wrapper_a_local_model_gets_the_card_and_its_familys_note(store, language):
    store.create_design("alice", "c" * 32, "Part", "thread-c", language=language)
    middleware, diagnostics = wrapped(store, model=LOCAL)
    context = flagged("thread-c", "c" * 32, detail=True)
    # The detailed-log note stays last, so a run reads the same with its log on or off up to there.
    assert told(middleware, context) == "\n\n".join([BRIEFS[language], COMPACT_READING[language], LOOP_CARD, FAMILY_NOTES["gpt-oss"], DETAIL_NOTE])
    assert not diagnostics


def test_through_the_host_wrapper_a_hosted_model_gets_its_familys_note_only(store):
    middleware, diagnostics = wrapped(store, model=CLOUD)
    assert told(middleware) == DESIGN_BRIEF + "\n\n" + FAMILY_NOTES["claude-opus"] and not diagnostics


def test_without_a_known_model_or_with_routing_off_the_brief_is_as_it_was(store):
    for given, variants in ((None, {}), (LOCAL, {"routing": "off"}), (CLOUD, {"routing": "off"}), (model("some-hosted-model", local=False), {})):
        assert told(wrapped(store, model=given, **variants)[0]) == DESIGN_BRIEF
    # A host older than API 0.2.22 has no such field on its build context.
    older = SimpleNamespace(scope=AgentScope.LEAD, policy=SimpleNamespace(sandbox_container=True))
    assert told(brief(store, older).middleware) == DESIGN_BRIEF


def test_a_run_that_cannot_render_is_told_to_stop_and_nothing_else(store):
    # A model without tools is not sent to the container setup, unless the server has no container either.
    toolless = model("gemma4:e4b", tools=False)
    assert told(wrapped(store, model=toolless)[0]) == DESIGN_BRIEF + "\n\n" + NO_TOOLS
    assert told(wrapped(store, container=False, model=toolless)[0]) == DESIGN_BRIEF + "\n\n" + NO_CONTAINER
    assert told(wrapped(store, container=False, model=LOCAL)[0]) == DESIGN_BRIEF + "\n\n" + NO_CONTAINER
    assert told(wrapped(store, model=LOCAL)[0], tools=(OTHER_TOOL,)) == DESIGN_BRIEF + "\n\n" + NO_CONTAINER


def test_beside_the_ultracode_brief_every_model_gets_the_brief_alone(store):
    workflows = {"community.workflows": {"mode": "ultracode"}}
    for given in (LOCAL, CLOUD):
        assert told(wrapped(store, model=given)[0], flagged(detail=True, **workflows)) == DESIGN_BRIEF


def test_a_designs_own_variant_wins_over_a_pin_and_not_over_the_switch(store):
    store.set_variant("alice", DESIGN, "standard", False)
    pins = {"pins": {"gpt-oss": "compact"}}
    assert told(wrapped(store, model=LOCAL, **pins)[0]) == DESIGN_BRIEF
    store.set_variant("alice", DESIGN, "compact", True)
    assert told(wrapped(store, model=CLOUD)[0]) == "\n\n".join([DESIGN_BRIEF, COMPACT_READING["openscad"], LOOP_CARD, FAMILY_NOTES["claude-opus"]])
    assert told(wrapped(store, model=CLOUD, routing="off")[0]) == DESIGN_BRIEF


def test_a_variant_in_the_run_options_is_ignored(store):
    """The options are client input: a page or a script must not choose what the model is told."""
    context = flagged()
    context["plugin_options"]["cad-design"].update(variant="compact", notes=True, variants={"routing": "off"})
    assert told(wrapped(store, model=CLOUD, notes=False)[0], context) == DESIGN_BRIEF


async def test_a_run_keeps_its_text_when_its_design_is_set_to_another_variant(store):
    """The system text leads every request: a change in it part-way makes a local provider read it all again."""
    middleware, _ = wrapped(store, model=LOCAL)
    first = told(middleware, {**flagged(), "run_id": "run-1"})
    store.set_variant("alice", DESIGN, "standard", False)
    assert told(middleware, {**flagged(), "run_id": "run-1"}) == first and LOOP_CARD in first
    assert (await arun(middleware, request({**flagged(), "run_id": "run-1"}))).system_message.content == "BASE\n\n" + first
    assert told(middleware, {**flagged(), "run_id": "run-2"}) == DESIGN_BRIEF


def test_whether_a_run_can_render_is_settled_at_its_first_call_too(store):
    """A request without the shell part-way must not swap the card for the container setup, nor back."""
    middleware, _ = wrapped(store, model=LOCAL)
    for run_id, first, later in (("run-1", (BASH,), ()), ("run-2", (), (BASH,))):
        context = {**flagged(), "run_id": run_id}
        assert told(middleware, context, tools=first) == told(middleware, context, tools=later)


def test_an_unreadable_variant_never_fails_the_run(store, monkeypatch, caplog):
    def broken(design_id):
        raise sqlite3.OperationalError("database is locked")

    monkeypatch.setattr(store, "variant", broken)
    assert told(DesignMode(store, container=True, traits=CLOUD)) == DESIGN_BRIEF + "\n\n" + FAMILY_NOTES["claude-opus"]
    assert "the configuration decides" in caplog.text
