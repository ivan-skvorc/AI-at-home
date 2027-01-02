"""``python -m scripts.benchmark.agent_bench`` (from ``backend/``), or ``make agent-bench`` from the root.

Gives the agent of the running install five everyday tasks and grades the
answers with a program, so that two setups can be compared. It costs model
calls, so only the owner starts it. See README.md.
"""

from __future__ import annotations

import argparse
import re
import sys
from datetime import datetime
from pathlib import Path

from ..cad_bench.__main__ import names_of, positive
from ..cad_bench.gateway import DEFAULT_BASE_URL, MODES
from ..cad_bench.report import log_notice
from ..cad_bench.tasks import BenchError
from .gateway import DEFAULT_CADENCE, ChatGateway, monitor_context
from .report import LOG, append_log, monitor_name, render
from .runner import Bench, load_note, new_results, plan, preflight
from .tasks import TASKS, input_tokens, load_tasks

RESULTS_DIR = Path(__file__).resolve().parent / "results"


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="agent_bench", description="Five everyday tasks on the running install, graded by a program.")
    parser.add_argument("--model", help="the model's name in config.yaml")
    parser.add_argument("--setup", default="", help="a few words on what is being tried, for the log")
    parser.add_argument("--tasks", type=names_of, default=None, help="comma-separated task names (default all; see --list)")
    parser.add_argument("--rounds", type=positive(int), default=1, help="how often each task is done (default 1; use 3 for a comparison)")
    parser.add_argument("--mode", choices=MODES, default="pro", help="the chat page's mode (default pro)")
    parser.add_argument("--timeout-minutes", type=positive(float), default=60, help="a run longer than this is cancelled and scores 0 (default 60)")
    parser.add_argument("--base-url", default=DEFAULT_BASE_URL, help=f"the running install (default {DEFAULT_BASE_URL})")
    parser.add_argument("--note", help="do every task with and without this note: a name in notes/, or the path of a .md file from the repository's root")
    parser.add_argument("--monitor", metavar="MODEL", help="let this model watch every run with the deviation monitor")
    parser.add_argument("--cadence", help=f"how often the monitor checks: steps:N, or turns:1 for the final answer only (default {DEFAULT_CADENCE})")
    parser.add_argument("--log", action="store_true", help="add the result to results/log.md, and print the row")
    parser.add_argument("--keep", action="store_true", help="keep the chats; otherwise they are deleted when the bench ends")
    parser.add_argument("--dry-run", action="store_true", help="print the plan and check the install; start nothing")
    parser.add_argument("--list", action="store_true", help="list the tasks")
    return parser


def run(args: argparse.Namespace, gateway: ChatGateway) -> int:
    if args.list:
        for task in TASKS:
            print(f"{task.id:12} {task.title}")
        return 0
    tasks = load_tasks(args.tasks)
    note = load_note(args.note) if args.note else None
    monitor = monitor_context(args.monitor, args.cadence)
    install = preflight(gateway, args.model, tasks, note=note is not None, monitor=monitor)
    results = new_results(install, mode=args.mode, tasks=[task.id for task in tasks], rounds=args.rounds, timeout_minutes=args.timeout_minutes, setup=args.setup.strip(), note=note, monitor=monitor)
    steps = plan(results)
    for number, step in enumerate(steps, 1):
        print(f"  {number:3}. {step.task}, round {step.round}{', ' + step.arm if step.arm else ''}")
    print(f"{len(steps)} chats with {args.model}, one at a time, at most {len(steps) * args.timeout_minutes / 60:g} hours; most runs take a few minutes. Monitor: {monitor_name(results['settings'])}.")
    by_id = {task.id: input_tokens(task) for task in tasks}
    print(f"They cost model calls, on your keys or your GPU: very roughly {max(sum(by_id[step.task] for step in steps) / 1e6, 0.1):.1f} million input tokens{', and the monitor calls on top' if monitor else ''}.")
    if not args.keep:
        print("At the end the chats are deleted, and their cost leaves the usage page and the spend caps with them: a cap then allows that money a second time.")
    for remark in install.remarks:
        print(remark)
    if args.dry_run:
        print("Ready. Nothing was started.")
        return 0

    # A model's name may hold characters a file name may not (qwen3.8:27b).
    path = RESULTS_DIR / f"{datetime.now():%Y-%m-%d-%H%M%S}-{re.sub(r'[^A-Za-z0-9._-]+', '-', args.model)}.json"
    print("These are real runs. Ctrl-C stops the bench and the run in progress.")
    print(f"Results: {path}")
    bench = Bench(gateway, results, path, install, keep=args.keep)
    try:
        bench.go()
    except (KeyboardInterrupt, BenchError) as exc:
        if results["runs"]:
            print(f"\nINCOMPLETE: {len(results['runs'])} of {len(steps)} runs, so this is no score of the setup and no row for the log.\n{render(results)}")
        if isinstance(exc, BenchError):
            raise
        print("\nInterrupted. The bench cannot be resumed; the runs it finished are in the results file.")
        return 130
    print(f"\n{render(results)}")
    if args.log:
        print(f"\n{log_notice(append_log(results), LOG, 'docs/agent-bench-log.md')}")
    if not args.keep:
        print("\nThe bench's chats are deleted, and their cost has left the usage page and the spend caps with them." if not results["chats"] else f"\nStill there: {', '.join(results['chats'])}.")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    if not (args.list or args.model):
        parser.error("--model is required: the model's name in config.yaml")
    try:
        return run(args, ChatGateway.from_environment(args.base_url))
    except BenchError as exc:
        print(f"agent_bench: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
