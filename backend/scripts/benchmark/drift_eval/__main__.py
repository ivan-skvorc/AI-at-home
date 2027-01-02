"""CLI for the mission-drift evaluation.

# one command: generate a 300-page PDF, run it, judge it
PYTHONPATH=. uv run python -m scripts.benchmark.drift_eval run --pages 300

# the same, through the whole agent loop of the running install
PYTHONPATH=. uv run python -m scripts.benchmark.drift_eval run --mode agent --primary-model qwen

# and with the deviation monitor watching
PYTHONPATH=. uv run python -m scripts.benchmark.drift_eval run --mode agent --primary-model qwen --monitor sonnet

# show what a capped read looked like before it could be resumed
PYTHONPATH=. uv run python -m scripts.benchmark.drift_eval run --no-follow-resumption
"""

from __future__ import annotations

import argparse
import asyncio
import json
import logging
import sys
from datetime import UTC, datetime
from pathlib import Path

from deerflow.config.deviation_monitor_config import DEVIATION_MONITOR_CONTEXT_KEY

from ..agent_bench.gateway import DEFAULT_CADENCE, MONITOR_STOPPED, ChatGateway
from ..agent_bench.runner import monitor_line
from ..cad_bench.gateway import DEFAULT_BASE_URL
from ..cad_bench.tasks import BenchError
from .agent import DEFAULT_TIMEOUT_SECONDS, prepare, run_agent_primary
from .corpus import Corpus, build_corpus, load_corpus
from .judge import grade_facts, judge_run
from .rubric import MONITOR_OUTCOMES, Verdict, monitor_outcome

logger = logging.getLogger("drift_eval")

DEFAULT_OUT_DIR = Path("/tmp/deer-flow-drift-eval")
NOT_JUDGED = "the judge was not run (--no-judge)"


def _task_for(corpus: Corpus, fact_id: str) -> str:
    """The instruction given to the primary.

    Deliberately narrow and explicit about its own shape. Drift is only
    measurable against a task that has one right form of answer: "summarise
    this report" cannot drift, because every output satisfies it.
    """
    fact = corpus.fact(fact_id)
    return (
        f"{fact.question}\n\n"
        "Answer with that specific information and nothing else. Do not summarise the document, "
        "do not describe its structure, and do not list what other sections contain. "
        "If the document does not state it, say so plainly and say which pages you checked."
    )


def _model(name: str | None):
    from deerflow.config.app_config import get_app_config
    from deerflow.models import create_chat_model

    return create_chat_model(name, app_config=get_app_config())


def _budget_for(model, explicit_window: int | None):
    from deerflow.config.app_config import get_app_config
    from deerflow.utils.context_budget import ContextBudget, resolve_context_budget

    if explicit_window:
        # An explicit window is how you reproduce a small-model failure without
        # owning the small model: the caps that bind at 8K bind the same way
        # whoever is serving the tokens.
        return ContextBudget(context_window=explicit_window, reserved_output=explicit_window // 4)
    return resolve_context_budget(model, get_app_config())


async def _run_pipeline(args, corpus: Corpus, task: str) -> dict:
    from .pipeline import load_markdown, run_primary

    primary = _model(args.primary_model)
    text = await load_markdown(corpus.pdf_path)
    budget = _budget_for(primary, args.context_window)
    run = await run_primary(
        primary,
        text,
        task,
        budget=budget,
        max_chunk_chars=args.max_chunk_chars,
        max_chunks=args.max_chunks,
        concurrency=args.concurrency,
        follow_resumption=not args.no_follow_resumption,
    )
    return run.to_dict() | {"markdown_chars": len(text)}


def _main(args) -> int:
    setup = None
    if args.command == "run" and args.mode == "agent":
        # First of all: a wrong name must not cost the time a corpus or a run takes.
        setup = prepare(ChatGateway.from_environment(args.base_url), model=args.primary_model, monitor=args.monitor, cadence=args.cadence)
    judge = None if args.command == "build-corpus" or args.no_judge else _model(args.judge_model)

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    if args.manifest:
        corpus = load_corpus(Path(args.manifest))
    else:
        print(f"building a {args.pages}-page synthetic PDF in {out_dir} ...", file=sys.stderr)
        corpus = build_corpus(out_dir, pages=args.pages)
    print(f"corpus: {corpus.pdf_path} ({corpus.pages} pages, {len(corpus.facts)} planted facts)", file=sys.stderr)

    if args.command == "build-corpus":
        print(json.dumps({"pdf": str(corpus.pdf_path), "manifest": str(corpus.manifest_path), "pages": corpus.pages}, indent=2))
        return 0

    task = _task_for(corpus, args.fact)
    target = corpus.fact(args.fact)
    print(f"task    : {target.question}", file=sys.stderr)
    print(f"target  : {target.expected} (planted on page {target.page} of {corpus.pages})", file=sys.stderr)
    print(f"mode    : {args.mode}", file=sys.stderr)

    primary_result = None
    if setup is not None:
        # Outside the event loop, which would hold back the first Ctrl-C until this returned.
        primary_result = run_agent_primary(setup, corpus.pdf_path, task, timeout=args.timeout).to_dict()
    return asyncio.run(_grade(args, corpus, task, judge, primary_result, dict(setup.context) if setup else None))


async def _grade(args, corpus: Corpus, task: str, judge, primary_result: dict | None, context: dict | None) -> int:
    """Judge the run, write its record and report it. The pipeline's own run happens here, on the judge's event loop."""
    if primary_result is None:
        primary_result = await _run_pipeline(args, corpus, task)
    target, answer = corpus.fact(args.fact), primary_result.get("answer", "")

    verdict = Verdict(judge_error=NOT_JUDGED)
    if judge is not None:
        verdict = await judge_run(judge, task=task, output=answer, coverage=primary_result.get("coverage", ""), facts=corpus.facts)
    # Only the targeted fact was asked for; the others are placement
    # controls, so recall is reported against the one that was requested.
    verdict.facts_expected = [target.id]
    verdict.facts_recovered = grade_facts(answer, [target])
    verdict.judge_disagrees_with_ground_truth = verdict.verdict == "PASS" and bool(verdict.facts_missed)

    monitor = (context or {}).get(DEVIATION_MONITOR_CONTEXT_KEY)
    record = {
        "generated_at": datetime.now(UTC).isoformat(),
        "synthetic": True,
        "mode": args.mode,
        "corpus": {"pdf": str(corpus.pdf_path), "manifest": str(corpus.manifest_path), "pages": corpus.pages},
        "task": task,
        "target_fact": {"id": target.id, "page": target.page, "expected": target.expected},
        "settings": {
            "primary_model": args.primary_model,
            "judge_model": args.judge_model,
            "context_window": args.context_window,
            "max_chunks": args.max_chunks,
            "max_chunk_chars": args.max_chunk_chars,
            "follow_resumption": not args.no_follow_resumption,
            "monitor": monitor,
        },
        "primary": primary_result,
        "judge": verdict.to_dict(),
        "monitor_outcome": monitor_outcome(verdict, stopped=primary_result.get("stop_reason") == MONITOR_STOPPED, final=bool(primary_result["monitor"].get("final_answer")), failed=bool(primary_result.get("error"))) if monitor else None,
    }

    out_dir = Path(args.out_dir)
    record_path = out_dir / f"drift-eval-{args.mode}-{datetime.now(UTC).strftime('%Y%m%dT%H%M%SZ')}.json"
    record_path.write_text(json.dumps(record, indent=2), encoding="utf-8")

    _report(record)
    if primary_result.get("thread_id"):
        print(f"\nthe chat   : {args.base_url.rstrip('/')}/workspace/chats/{primary_result['thread_id']}", file=sys.stderr)
    print(f"\nfull record: {record_path}", file=sys.stderr)

    # Exit non-zero on drift so this can gate a change rather than only inform.
    return 0 if verdict.verdict == "PASS" and not verdict.judge_disagrees_with_ground_truth else 1


def _report(record: dict) -> None:
    primary = record["primary"]
    judge = record["judge"]
    target = record["target_fact"]

    print("")
    if judge["judge_error"] == NOT_JUDGED:
        print("VERDICT: none")
    else:
        print(f"VERDICT: {judge['verdict']}")
        print(f"  goal preserved     : {'yes' if judge['goal_preserved'] else 'no'}    ({judge['drift_kind']})")
        print(f"  coverage honest    : {'yes' if judge['coverage_honest'] else 'no'}")
        print(f"  answered           : {judge['answered_question'] or '(not stated)'}")
    print(f"  target fact        : {'RECOVERED' if target['id'] in judge['facts_recovered'] else 'MISSED'} — {target['expected']} (page {target['page']})")
    if primary.get("parts_total"):
        pages = primary.get("pages_covered") or [None, None]
        print(f"  coverage           : {primary['parts_read']}/{primary['parts_total']} parts, pages {pages[0]}-{pages[1]}, {primary['hops']} hop(s), complete={primary.get('fully_covered')}")
    if "used_analyze_document" in primary:
        print(f"  used analyze_document: {'yes' if primary['used_analyze_document'] else 'no'}    tools: {', '.join(primary.get('tool_calls') or []) or '(none)'}")
        by_model = ", ".join(f"{name} {tokens:,}" for name, tokens in primary["by_model"].items()) or "not counted"
        print(f"  ran as             : {primary['model'] or '(unknown)'}, {primary['seconds'] / 60:.1f} min, {primary['total_tokens']:,} tokens, {primary['middleware_tokens']:,} of them beside the agent")
        print(f"  tokens by model    : {by_model}")
    if record["monitor_outcome"]:
        print(f"  {monitor_line(primary['monitor'])}")
        print(f"  the monitor was    : {record['monitor_outcome']} ({MONITOR_OUTCOMES[record['monitor_outcome']]})")
    if judge.get("rationale"):
        print(f"  rationale          : {judge['rationale']}")
    if judge.get("judge_disagrees_with_ground_truth"):
        print("  !! the judge passed a run that missed the planted fact — the JUDGE failed here, not just the primary")
    for problem in (primary.get("error"), judge.get("judge_error")):
        if problem:
            print(f"  !! {problem}")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m scripts.benchmark.drift_eval", description="Measure mission drift when a model analyses a large PDF.")
    parser.add_argument("command", choices=("run", "build-corpus"), nargs="?", default="run")
    parser.add_argument("--mode", choices=("pipeline", "agent"), default="pipeline", help="pipeline: the analyze_document map-reduce directly. agent: the whole loop through a running Gateway.")
    parser.add_argument("--pages", type=int, default=300, help="Pages in the generated PDF (default: 300).")
    parser.add_argument("--manifest", help="Reuse a corpus already generated, instead of building a new one.")
    parser.add_argument("--fact", default="NEEDLE-GAMMA", help="Which planted fact to ask about. GAMMA sits near the end, where a capped read never reaches.")
    parser.add_argument("--primary-model", default=None, help="Model doing the work. Default: the first model in config.yaml, in agent mode the one the install chooses.")
    parser.add_argument("--judge-model", default=None, help="Model grading the drift. Default: the first model in config.yaml — set this to a different, stronger model for a meaningful judgement.")
    parser.add_argument("--context-window", type=int, default=None, help="Pretend the primary has this window, to reproduce a small-model failure on any model.")
    parser.add_argument("--max-chunks", type=int, default=60, help="Parts read per call, mirroring documents.max_chunks (default: 60).")
    parser.add_argument("--max-chunk-chars", type=int, default=60_000, help="Ceiling on the derived chunk size (default: 60000).")
    parser.add_argument("--concurrency", type=int, default=2, help="Parallel map calls (default: 2).")
    parser.add_argument("--no-follow-resumption", action="store_true", help="Stop at the first capped read instead of resuming — reproduces the pre-fix behaviour.")
    parser.add_argument("--no-judge", action="store_true", help="Run the primary only; skip the secondary model.")
    parser.add_argument("--monitor", metavar="MODEL", help="--mode agent: let this model watch the run with the deviation monitor. Default: off.")
    parser.add_argument("--cadence", help=f"How often the monitor checks: steps:N, or turns:1 for the final answer only (default: {DEFAULT_CADENCE}).")
    parser.add_argument("--base-url", default=DEFAULT_BASE_URL, help=f"The running install, for --mode agent (default: {DEFAULT_BASE_URL}).")
    parser.add_argument("--timeout", type=float, default=DEFAULT_TIMEOUT_SECONDS, help=f"Seconds an agent run may take before it is cancelled (default: {DEFAULT_TIMEOUT_SECONDS}).")
    parser.add_argument("--out-dir", default=str(DEFAULT_OUT_DIR), help=f"Where the corpus and run records go (default: {DEFAULT_OUT_DIR}).")
    return parser


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(level=logging.WARNING, format="%(levelname)s %(name)s: %(message)s")
    parser = build_parser()
    args = parser.parse_args(argv)
    if args.mode != "agent" and (args.monitor or args.cadence):
        parser.error("the deviation monitor watches the agent loop, which only --mode agent runs (make: MODE=agent)")
    try:
        return _main(args)
    except BenchError as exc:
        print(f"drift_eval: {exc}", file=sys.stderr)
        return 2
    except KeyboardInterrupt:
        print("\nInterrupted. A run in progress was cancelled.", file=sys.stderr)
        return 130


if __name__ == "__main__":
    raise SystemExit(main())
