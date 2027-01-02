"""The one automatic "Continue" of a local model (roadmap item 81).

Silent when broken, each in its own way:
- the sentence rule must hit an announced step and no real ending. A miss only
  leaves the chat where it was; a false hit makes a finished model start work
  nobody asked for, so the table below carries more endings than announcements;
- a question to the user is never continued: the model would read the word as
  a yes and act without the answer;
- the run is never continued past a cap, a provider stop, a tool call or an
  open to-do list, and never twice for one user message, also when compaction
  removed the first "Continue" in between;
- the reply keeps its words and carries the stamp the chat reads, in the
  checkpoint and in the history that outlives a compaction;
- a cloud model never gets it, also not when it answered as the fallback of a
  local one;
- it costs no graph step in the shipped chain, so no run reaches its step limit
  earlier (test_lead_agent_model_resolution.py).
"""

from __future__ import annotations

import asyncio
import functools
import operator
from types import SimpleNamespace
from typing import Any

import pytest
from langchain_core.messages import AIMessage, HumanMessage, RemoveMessage, ToolMessage

from deerflow.agents.middlewares.announced_step_middleware import AUTO_CONTINUE_MESSAGE_NAME, AUTO_CONTINUED_KEY, AnnouncedStepMiddleware, announces_step
from deerflow.agents.middlewares.completion_review_middleware import CompletionReviewMiddleware
from deerflow.agents.middlewares.message_utils import is_genuine_user_message
from deerflow.agents.middlewares.todo_middleware import _COMPLETION_REMINDER_RESPONSE_STOP_MARKERS, _COMPLETION_REMINDER_RUN_STOP_REASONS
from deerflow.agents.middlewares.tool_result_meta import APPROVAL_REFUSED_KEY

# Made up, plus the three quoted in github.com/warpdotdev/warp/issues/12909.
ANNOUNCEMENTS = [
    "Let me read the full runbook.",
    "Let me check what's there and whether GLM is present.",
    "I found the bug. Now I'll edit the file.",
    "Now let me run the tests:",
    "The build failed. Let me check if the header exists.",
    "I'll create the script now.",
    "Great! Now let me write the SCAD file.",
    "Ok, first let me look at the current state of the repo...",
    "**Let me fix that now.**",
    "I\u2019ll start by reading the config.",
    " I'm going to rebuild the model.",
    "Next, I will render the views.",
    "I'll help you with the build. Let me look at the Makefile first.",
    "The import is fixed. Let me run the tests to confirm:",
]
ENDINGS = [
    "Let me know if you want changes.",
    "Let me know if that works.",
    "Now everything works.",
    "Now the file is saved in /mnt/user-data/outputs.",
    "I'll remember that.",
    "I'll be here if needed.",
    "Let me know.",
    "Let me explain how it works.",
    "I'll update the tone in future replies.",
    "Should I run the tests?",
    "I'll run the tests once the upload is done.",
    "Let me check your file?",
    "Done. The part is 20 mm wide.",
    "- I'll add tests",
    "1. Let me run it",
    "```\nLet me run it.\n```",
    "Now you can open it.",
    "I'll use metric units from now on.",
    "I'll keep an eye on it.",
    "Let me summarize: the bridge holds.",
    "I'll wait.",
    "Starting everything properly now.",
    "Now: run make up.",
    "I'll add it after lunch.",
    "Let me run it again? No, it is fine.",
    "I'll leave it there.",
    "Let me be clear about the limits.",
    "I will not run it again.",
    "Let me stop here.",
    "I'll always check the units.",
    # A question or a request earlier in the reply: the last sentence waits for the answer.
    "I can delete the three folders. May I delete them? I'll start with a.",
    "May I delete them? Let me start with a.",
    "I need your confirmation before I delete anything. I'll remove the three folders then.",
    "Which of the three should go? I'll remove it.",
    "Which size should the hole be?\n\nI'll update the model with that value.",
    "Which material should it be?\n\n- PLA\n- PETG\n\nI'll update the model with it.",
    "Before I start: is the wall 2 mm or 3 mm? Then I'll build the box.",
    "Please send the measurements. I'll build the model with them.",
    "Send me the measurements. I'll build the model with them.",
    "Tell me which one has to go. I'll remove it.",
    "Waiting for confirmation. I'll remove the three folders.",
    'Reply "yes" to confirm. I\'ll proceed.',
    # A promise for later.
    "The download is running in the background. I'll continue as soon as it finishes.",
    "The file did not arrive. I'll look at it as soon as it is uploaded.",
    "The job is queued on the PC. I'll check it again in ten minutes.",
    "Send the log. I'll look at it then.",
    "That is part one. I'll continue with part two in the next message.",
    "Done. I'll run it every day at 8:00.",
    "The reminder is set. I'll check the price every morning.",
    "Noted. I'll run the tests before each commit.",
    "Let me add that the warranty ends in May.",
]
# Texts the user asked for and plain promises. Nothing in the sentence tells them
# from a step, only that no tool ran since the user's message.
ENDINGS_WITHOUT_WORK = [
    "Dear team,\n\nThe invoice was wrong. I will fix it by Friday.",
    "I will read the book.",
    "She smiled. I will try again.",
    "I am going to read a book.",
    "Understood. I'll write in German.",
    "Got it: metric units. I'll create all parts in mm.",
]


class TestSentenceRule:
    @pytest.mark.parametrize("text", ANNOUNCEMENTS)
    def test_an_announced_step_is_a_hit(self, text: str) -> None:
        assert announces_step(text, tool_called=True)

    @pytest.mark.parametrize("text", ENDINGS)
    def test_a_real_ending_is_not(self, text: str) -> None:
        assert not announces_step(text, tool_called=True)

    @pytest.mark.parametrize("text", ENDINGS_WITHOUT_WORK)
    def test_what_the_model_says_about_itself_counts_only_in_a_turn_with_a_tool_call(self, text: str) -> None:
        assert not announces_step(text, tool_called=False)

    def test_let_me_counts_without_a_tool_call(self) -> None:
        assert announces_step("Let me read the full runbook.", tool_called=False)

    def test_a_question_mark_in_a_code_block_is_no_question(self) -> None:
        assert announces_step("The line is:\n```\nx = a ? b : c\n```\nLet me fix it.", tool_called=True)

    @pytest.mark.parametrize(
        "text",
        [
            "Let me re-run the tests.",
            "Now let me **run** `make test`.",
            "The log:\n```\nexit 1\n```\nLet me fix the import.",
            "The bridge is too thin.\n\nI am going to go ahead and rebuild it.\n",
            "LET ME CHECK THE LOG",
        ],
    )
    def test_spelling_emphasis_and_a_closed_code_block_do_not_hide_it(self, text: str) -> None:
        assert announces_step(text, tool_called=True)

    @pytest.mark.parametrize(
        "text",
        [
            "",
            "   \n",
            "# Let me check the log",
            "> Let me check the log.",
            "| Let me check the log. |",
            "* Let me check the log.",
            "+ Let me check the log.",
            "2) Let me check the log.",
            "```bash\nmake test\nLet me check the log.",
            "~~~\nLet me check the log.",
            "Let me check the log.\n\nThe build passes.",
            'The log says: "Let me check the file."',
            "Let me check that for you.",
            "Let me run it, please.",
            "I'll run it if the build breaks.",
            "I'll run it tomorrow.",
            "I'll fix it next time.",
            "I'll write shorter answers going forward.",
            "So now then let me check the log.",
            "Let me check " + "the log and " * 20 + "the config.",
        ],
    )
    def test_structure_address_condition_and_length_rule_it_out(self, text: str) -> None:
        assert not announces_step(text, tool_called=True)

    @pytest.mark.parametrize("text", ["Ich führe jetzt die Tests aus.", "Lass mich die Datei prüfen.", "让我检查一下文件。", "Je vais lancer les tests."])
    def test_the_rule_is_english_only(self, text: str) -> None:
        """Another language ends the turn as before: documented, and cheaper than a guess."""
        assert not announces_step(text, tool_called=True)


def _runtime(**context: Any) -> SimpleNamespace:
    return SimpleNamespace(context={"thread_id": "t", "run_id": "r", **context})


def _reply(text: str = "Now let me run the tests:", **fields: Any) -> AIMessage:
    fields["response_metadata"] = {"model_provider": "ollama", **fields.get("response_metadata", {"done_reason": "stop"})}
    fields.setdefault("id", "a1")
    return AIMessage(content=text, **fields)


def _state(*messages: Any, **channels: Any) -> dict[str, Any]:
    return {"messages": [HumanMessage(content="fix the build", id="u1"), *messages], **channels}


def _apply(state: dict[str, Any], update: dict[str, Any], *more: Any) -> dict[str, Any]:
    """The state after the update, the way the reducer merges it, plus later messages."""
    from langgraph.graph.message import add_messages

    return {**state, "messages": [*add_messages(state["messages"], update["messages"]), *more]}


class TestGate:
    def test_an_announced_step_is_continued_once_and_the_reply_says_so(self) -> None:
        state = _state(_reply())
        update = AnnouncedStepMiddleware().after_model(state, _runtime())

        assert update is not None and update["jump_to"] == "model"
        stamped, follow_up = update["messages"]
        assert (stamped.id, stamped.content) == ("a1", "Now let me run the tests:")
        # Spelled out: the chat reads this key (message-list-item.dom.test.tsx pins it the same way).
        assert stamped.additional_kwargs == {"deerflow_auto_continued": True}
        assert AUTO_CONTINUED_KEY not in state["messages"][-1].additional_kwargs
        assert (follow_up.content, follow_up.name) == ("Continue.", AUTO_CONTINUE_MESSAGE_NAME)
        assert follow_up.additional_kwargs["hide_from_ui"] is True
        assert follow_up.additional_kwargs["deerflow_producer_kind"] == AUTO_CONTINUE_MESSAGE_NAME
        assert not is_genuine_user_message(follow_up)

    def test_text_blocks_and_inline_thinking_are_read_as_the_user_sees_them(self) -> None:
        gate = AnnouncedStepMiddleware()
        assert gate.after_model(_state(_reply([{"type": "thinking", "thinking": "done"}, {"type": "text", "text": "Let me run it."}])), _runtime()) is not None
        assert gate.after_model(_state(_reply("<think>\nLet me run it.</think>")), _runtime()) is None
        assert gate.after_model(_state(_reply("<think>\nLet me run it.</think>\nThe build passes.")), _runtime()) is None

    @pytest.mark.parametrize("stop", _COMPLETION_REMINDER_RUN_STOP_REASONS)
    def test_a_capped_run_is_never_resumed(self, stop: str) -> None:
        assert AnnouncedStepMiddleware().after_model(_state(_reply()), _runtime(stop_reason=stop)) is None

    @pytest.mark.parametrize("marker", sorted(set(_COMPLETION_REMINDER_RESPONSE_STOP_MARKERS.values())))
    def test_a_response_the_provider_stopped_is_left_alone(self, marker: str) -> None:
        assert AnnouncedStepMiddleware().after_model(_state(_reply(additional_kwargs={marker: {"reason": "x"}})), _runtime()) is None

    @pytest.mark.parametrize(
        "reply",
        [
            _reply(tool_calls=[{"name": "bash", "args": {}, "id": "c1", "type": "tool_call"}]),
            _reply(invalid_tool_calls=[{"name": "bash", "args": "{", "id": "c1", "error": "bad", "type": "invalid_tool_call"}]),
            _reply(additional_kwargs={"tool_calls": [{"id": "c1"}]}),
            _reply(additional_kwargs={"deerflow_error_fallback": True}),
            _reply(response_metadata={"done_reason": "length"}),
            _reply(response_metadata={"finish_reason": "content_filter"}),
            _reply("The build passes."),
            _reply(""),
        ],
        ids=["tool-call", "broken-call", "raw-call", "error-fallback", "length", "filter", "answer", "empty"],
    )
    def test_only_a_clean_text_reply_counts(self, reply: AIMessage) -> None:
        assert AnnouncedStepMiddleware().after_model(_state(reply), _runtime()) is None

    def test_a_reply_without_a_finish_reason_counts(self) -> None:
        assert AnnouncedStepMiddleware().after_model(_state(_reply(response_metadata={})), _runtime()) is not None

    def test_a_reply_of_a_hosted_fallback_is_left_alone(self) -> None:
        """The run's model is local, but a hosted one answered: its next call would be billed."""
        gate = AnnouncedStepMiddleware()
        assert gate.after_model(_state(_reply(response_metadata={"finish_reason": "stop", "model_provider": "openai"})), _runtime()) is None
        # Codex names no provider.
        assert gate.after_model(_state(_reply(response_metadata={"model": "gpt-5.5", "model_provider": None})), _runtime()) is None
        assert gate.after_model(_state(_reply(response_metadata={"done_reason": "stop", "model_provider": "ollama"})), _runtime()) is not None

    @pytest.mark.parametrize("wrapped", [False, True], ids=["alone", "in-a-fallback-chain"])
    @pytest.mark.parametrize("stream", [False, True], ids=["whole", "streamed"])
    def test_the_ollama_client_names_itself_on_every_reply(self, wrapped: bool, stream: bool) -> None:
        """The rule above reads a missing name as hosted, so an update that drops the name would switch the feature off."""
        import httpx
        from langchain_ollama import ChatOllama

        from deerflow.models.fallback import FallbackChatModel

        body = '{"model":"qwen3","message":{"role":"assistant","content":"Let me run the tests."},"done":false}\n{"model":"qwen3","message":{"role":"assistant","content":""},"done":true,"done_reason":"stop"}\n'
        local: Any = ChatOllama(model="qwen3", base_url="http://ollama.test", client_kwargs={"transport": httpx.MockTransport(lambda request: httpx.Response(200, text=body))})
        model = FallbackChatModel(primary=local, model_names=["qwen3"]) if wrapped else local
        reply = functools.reduce(operator.add, model.stream("go")) if stream else model.invoke("go")
        assert AnnouncedStepMiddleware().after_model(_state(AIMessage(content=reply.content, id="a1", response_metadata=reply.response_metadata)), _runtime()) is not None

    def test_i_will_counts_only_after_a_tool_call_of_this_turn(self) -> None:
        call = AIMessage(content="", tool_calls=[{"name": "bash", "args": {}, "id": "c1", "type": "tool_call"}], id="a0")
        work = [call, ToolMessage(content="1 failed", tool_call_id="c1", id="t1")]
        reply = _reply("The import is wrong. I'll fix it.")
        gate = AnnouncedStepMiddleware()

        assert gate.after_model(_state(reply), _runtime()) is None
        assert gate.after_model(_state(*work, HumanMessage(content="and now?", id="u2"), reply), _runtime()) is None
        assert gate.after_model(_state(*work, reply), _runtime()) is not None

    @pytest.mark.parametrize("tool", ["create_repository", "task"])
    def test_a_refused_approval_ends_the_turn(self, tool: str) -> None:
        """The refusal says "do not retry without new user authorization", and "Continue." would read as just that."""
        call = AIMessage(content="", tool_calls=[{"name": tool, "args": {}, "id": "c1", "type": "tool_call"}], id="a0")
        refused = ToolMessage(content="The user rejected this operation.", tool_call_id="c1", id="t1", additional_kwargs={APPROVAL_REFUSED_KEY: True})
        reply = _reply("The call was not executed. Let me try it with the gh command instead:")
        gate = AnnouncedStepMiddleware()

        assert gate.after_model(_state(call, refused, reply), _runtime()) is None
        # What the user writes next is the new authorization, or another subject.
        assert gate.after_model(_state(call, refused, HumanMessage(content="use gh", id="u2"), reply), _runtime()) is not None

    def test_the_last_message_must_be_the_reply(self) -> None:
        result = ToolMessage(content="1 passed", tool_call_id="c1")
        assert AnnouncedStepMiddleware().after_model(_state(_reply(), result), _runtime()) is None
        assert AnnouncedStepMiddleware().after_model({"messages": []}, _runtime()) is None

    def test_subagents_are_not_continued(self) -> None:
        assert AnnouncedStepMiddleware().after_model(_state(_reply()), _runtime(is_subagent=True)) is None

    @pytest.mark.parametrize(("status", "fires"), [("pending", False), ("in_progress", False), ("completed", True), ("blocked", True), ("waiting", True)])
    def test_open_todos_belong_to_the_todo_middleware(self, status: str, fires: bool) -> None:
        update = AnnouncedStepMiddleware().after_model(_state(_reply(), todos=[{"content": "x", "status": status}]), _runtime())
        assert (update is not None) is fires


class TestOncePerUserMessage:
    def test_a_second_announcement_in_the_turn_ends_it_and_a_new_message_allows_another(self) -> None:
        gate, runtime = AnnouncedStepMiddleware(), _runtime()
        state = _state(_reply())
        again = _reply("Let me try again.", id="a2")

        state = _apply(state, gate.after_model(state, runtime), again)
        assert gate.after_model(state, runtime) is None

        # A message the user queued during the run starts a turn inside it.
        state["messages"] += [HumanMessage(content="use make", id="u2"), _reply("Let me run make now.", id="a3")]
        assert gate.after_model(state, runtime) is not None

    def test_the_checkpoint_alone_remembers_it(self) -> None:
        """An approval resumes the turn as another run, built anew."""
        state = _state(_reply())
        state = _apply(state, AnnouncedStepMiddleware().after_model(state, _runtime()), _reply("Let me try again.", id="a2"))
        assert AnnouncedStepMiddleware().after_model(state, _runtime(run_id="r2")) is None

    def test_a_compaction_in_between_does_not_buy_a_second_one(self) -> None:
        """A small window compacts inside one run and keeps the request, not the "Continue" after it."""
        gate, runtime = AnnouncedStepMiddleware(), _runtime()
        state = _state(_reply())
        update = gate.after_model(state, runtime)
        state = _apply(state, update)
        compacted = {"messages": [RemoveMessage(id=message.id) for message in state["messages"][1:]]}
        state = _apply(state, compacted, _reply("Let me check the log.", id="a9"))
        assert [message.id for message in state["messages"]] == ["u1", "a9"]
        assert gate.after_model(state, runtime) is None


class TestHistory:
    def test_the_stamped_reply_reaches_the_run_history(self) -> None:
        recorded: list[AIMessage] = []
        journal = SimpleNamespace(record_auto_continued_response=recorded.append)
        update = AnnouncedStepMiddleware().after_model(_state(_reply()), _runtime(__run_journal=journal))
        assert update is not None and recorded == [update["messages"][0]]

    def test_a_journal_that_fails_does_not_stop_the_run(self) -> None:
        def fail(_message: AIMessage) -> None:
            raise RuntimeError("store down")

        journal = SimpleNamespace(record_auto_continued_response=fail)
        assert AnnouncedStepMiddleware().after_model(_state(_reply()), _runtime(__run_journal=journal)) is not None


def _app_config(*, use: str = "langchain_ollama:ChatOllama", enabled: bool = True, continue_announced_step: bool = True, **entry: Any) -> Any:
    from deerflow.config.app_config import AppConfig

    return AppConfig.model_validate(
        {
            "models": [{"name": "m", "use": use, "model": "m", **entry}],
            "sandbox": {"use": "deerflow.sandbox.local:LocalSandboxProvider"},
            "harness_guard": {"enabled": enabled, "continue_announced_step": continue_announced_step},
        }
    )


class TestFromAppConfig:
    def test_built_for_a_local_model(self) -> None:
        assert isinstance(AnnouncedStepMiddleware.from_app_config(_app_config(), "m"), AnnouncedStepMiddleware)

    @pytest.mark.parametrize(
        "changed",
        [{"use": "langchain_openai:ChatOpenAI"}, {"use": "langchain_anthropic:ChatAnthropic"}, {"continue_announced_step": False}, {"enabled": False}, {"supports_tools": False}],
        ids=["openai", "anthropic", "setting-off", "guard-off", "no-tools"],
    )
    def test_not_built_otherwise(self, changed: dict[str, Any]) -> None:
        assert AnnouncedStepMiddleware.from_app_config(_app_config(**changed), "m") is None

    @pytest.mark.parametrize("name", [None, "unknown"])
    def test_not_built_without_a_known_model(self, name: str | None) -> None:
        assert AnnouncedStepMiddleware.from_app_config(_app_config(), name) is None

    def test_the_schema_default_is_off(self) -> None:
        from deerflow.config.harness_guard_config import HarnessGuardConfig

        assert HarnessGuardConfig().continue_announced_step is False

    def test_the_shipped_configuration_runs_it(self) -> None:
        """This server's config.yaml is rebuilt from the example, so the live key is what switches it on."""
        from pathlib import Path

        import yaml

        example = yaml.safe_load((Path(__file__).resolve().parents[2] / "config.example.yaml").read_text(encoding="utf-8"))
        assert example["harness_guard"]["continue_announced_step"] is True


class TestRealAgentGraph:
    @staticmethod
    def _run(responses: list[AIMessage], *, invoke_async: bool, in_review: bool = True) -> tuple[list[list[Any]], dict[str, Any]]:
        from langchain.agents import create_agent
        from langchain_core.language_models.fake_chat_models import FakeMessagesListChatModel
        from langchain_core.tools import tool
        from pydantic import PrivateAttr

        class _Capturing(FakeMessagesListChatModel):
            _seen: list[list[Any]] = PrivateAttr(default_factory=list)

            def bind_tools(self, tools, *, tool_choice=None, **kwargs):
                return self

            def _generate(self, messages, stop=None, run_manager=None, **kwargs):
                self._seen.append(list(messages))
                return super()._generate(messages, stop=stop, run_manager=run_manager, **kwargs)

        @tool
        def bash(command: str) -> str:
            """Run a command."""
            return "1 passed"

        for reply in responses:
            reply.response_metadata = {"model_provider": "ollama"}
        model = _Capturing(responses=responses)
        # The shipped chain runs it inside the completion review; it is a middleware of its own only without one.
        gate = AnnouncedStepMiddleware()
        graph = create_agent(model=model, tools=[bash], middleware=[CompletionReviewMiddleware(announced_step=gate) if in_review else gate])
        state = {"messages": [("user", "fix the build")]}
        context = {"thread_id": "graph-thread", "run_id": "graph-run"}
        result = asyncio.run(graph.ainvoke(state, context=context)) if invoke_async else graph.invoke(state, context=context)
        return model._seen, result

    @pytest.mark.parametrize("in_review", [True, False], ids=["in-the-review", "alone"])
    @pytest.mark.parametrize("invoke_async", [False, True], ids=["sync", "async"])
    def test_the_announced_call_is_made_after_one_continue(self, invoke_async: bool, in_review: bool) -> None:
        seen, result = self._run(
            [
                AIMessage(content="I fixed the import. Now let me run the tests:"),
                AIMessage(content="", tool_calls=[{"name": "bash", "args": {"command": "make test"}, "id": "b1", "type": "tool_call"}]),
                AIMessage(content="The tests pass."),
            ],
            invoke_async=invoke_async,
            in_review=in_review,
        )

        assert len(seen) == 3
        assert [message.content for message in seen[1]] == ["fix the build", "I fixed the import. Now let me run the tests:", "Continue."]
        human, announced, follow_up, call, output, answer = result["messages"]
        assert announced.additional_kwargs[AUTO_CONTINUED_KEY] is True
        assert follow_up.name == AUTO_CONTINUE_MESSAGE_NAME
        assert call.tool_calls and output.content == "1 passed"
        assert answer.content == "The tests pass." and AUTO_CONTINUED_KEY not in answer.additional_kwargs

    def test_a_model_that_announces_again_ends_the_run(self) -> None:
        seen, result = self._run([AIMessage(content="Let me run the tests."), AIMessage(content="Let me run the tests now.")], invoke_async=False)
        assert len(seen) == 2 and result["messages"][-1].content == "Let me run the tests now."

    def test_a_real_answer_costs_no_extra_call(self) -> None:
        seen, result = self._run([AIMessage(content="The build works. Let me know if you want tests.")], invoke_async=False)
        assert len(seen) == 1 and len(result["messages"]) == 2

    def test_a_question_is_never_answered_for_the_user(self) -> None:
        """ "Continue." reads as a yes, and the next call would delete the folders."""
        call = AIMessage(content="", tool_calls=[{"name": "bash", "args": {"command": "rm -r a b c"}, "id": "b1", "type": "tool_call"}])
        look = AIMessage(content="", tool_calls=[{"name": "bash", "args": {"command": "ls"}, "id": "b0", "type": "tool_call"}])
        seen, result = self._run([look, AIMessage(content="There are three old folders. May I delete them? I'll start with a."), call], invoke_async=False)
        assert len(seen) == 2 and result["messages"][-1].content.endswith("I'll start with a.")
