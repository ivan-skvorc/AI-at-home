"""``python -m scripts.benchmark.cad_bench`` (from ``backend/``), or ``make cad-bench`` from the root.

Runs the same design tasks with two or more versions of the CAD brief, or in two
or more CAD languages, on one model and the install that is running, and compares
the parts by cadkit's own measurements. It costs model calls, so only the owner starts it. See README.md.
"""

from __future__ import annotations

import argparse
import re
import sys
from datetime import datetime
from pathlib import Path

from .compare import MIN_DECIDED
from .gateway import DEFAULT_BASE_URL, MODES, Gateway
from .report import LOG, append_log, log_notice, render
from .runner import ARMS, STEPS_PER_CALL, Bench, Step, load, make_plan, makeable, new_results, preflight, remaining, revision
from .tasks import BenchError, Task, load_tasks

HERE = Path(__file__).resolve().parent
RESULTS_DIR = HERE / "results"
MEMORY_NOTE = (
    "Memory is on in this install. It learns from these runs as from any design run, and a later run is told what it learned from an earlier one, the other arm's included. "
    "To keep it out, set `memory: enabled: false` in config.yaml until the bench is done; it needs no restart."
)


def names_of(text: str) -> list[str]:
    return [name.strip() for name in text.split(",") if name.strip()]


def _arms(text: str) -> list[str]:
    arms = names_of(text)
    unknown = [arm for arm in arms if arm not in ARMS]
    if unknown or len(arms) < 2 or len(set(arms)) != len(arms):
        raise argparse.ArgumentTypeError(f"name two or more different arms of {', '.join(ARMS)}; the last one is the baseline")
    return arms


def positive(kind: type) -> object:
    def parse(text: str):
        value = kind(text)
        if value <= 0:
            raise argparse.ArgumentTypeError("must be more than 0")
        return value

    return parse


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="cad_bench", description="Compare versions of the CAD brief, or CAD languages, on one model. README.md beside this file says how.")
    parser.add_argument("--model", help="the model's name in config.yaml")
    parser.add_argument("--arms", type=_arms, default=["tuned", "standard"], help=f"comma-separated, of {', '.join(ARMS)}; the last is the baseline (default tuned,standard)")
    parser.add_argument("--tasks", type=names_of, default=None, help="comma-separated task names (default all; see --list)")
    parser.add_argument("--rounds", type=positive(int), default=1, help="how often each arm does each task (default 1)")
    parser.add_argument("--mode", choices=MODES, default="pro", help="the page's mode (default pro, the page's own)")
    parser.add_argument("--timeout-minutes", type=positive(float), default=60, help="a run longer than this is cancelled and counts as a hard failure (default 60)")
    parser.add_argument("--base-url", default=DEFAULT_BASE_URL, help=f"the running install (default {DEFAULT_BASE_URL})")
    parser.add_argument("--resume", type=Path, metavar="FILE", help="go on with an interrupted results file; its own settings apply")
    parser.add_argument("--log", action="store_true", help="add the finished result to results/log.md, and print the row")
    parser.add_argument("--delete", action="store_true", help="delete the designs this bench created once it is finished")
    parser.add_argument("--dry-run", action="store_true", help="print the plan and check the install; start nothing")
    parser.add_argument("--list", action="store_true", help="list the tasks")
    return parser


def _go_on(path: Path) -> str:
    """The command that resumes, with the path from the root: short, and free of the spaces the way to it may have."""
    root = HERE.parents[3]
    return f"make cad-bench RESUME={path.relative_to(root).as_posix() if path.is_relative_to(root) else path}"


def _same_model(model: dict, results: dict) -> None:
    """One result is about one model, and a config name can be given to another one between two sittings."""
    if model.get("model") != results["model"]["id"]:
        raise BenchError(f"{model['name']} was {results['model']['id']} when this bench began and is {model.get('model')} now. Put it back, or start a new bench.")


def _tasks(args: argparse.Namespace) -> list[Task]:
    """The tasks of a new bench: the named ones or all of them, without those an arm could only lose."""
    tasks = load_tasks(args.tasks)
    kept = makeable(tasks, args.arms)
    if left_out := [task.id for task in tasks if task not in kept]:
        note = f"Without {', '.join(left_out)}: a SolidCraft design cannot print one body inside another."
        if not kept:
            raise BenchError(note)
        print(note)
    return kept


def _show_plan(plan: list[Step], settings: dict, steps: int) -> None:
    for number, step in enumerate(plan, 1):
        print(f"  {number:3}. {step.task}, round {step.round}, {step.arm}")
    pairs = len(settings["tasks"]) * settings["rounds"]
    calls = steps // STEPS_PER_CALL
    print(f"{len(plan)} design runs on {settings['model']}, one at a time: {pairs} pairs of {' and '.join(settings['arms'])}.")
    print(f"At most {len(plan) * calls:,} model calls ({calls} per run, from the step limit of {steps:,}) and {len(plan) * settings['timeout_minutes'] / 60:g} hours; most runs take far less.")
    if pairs < MIN_DECIDED:
        print(f"With fewer than {MIN_DECIDED} pairs the result will be too small to say anything; use more tasks or rounds.")


def _start(args: argparse.Namespace, gateway: Gateway) -> tuple[Bench, bool]:
    """The bench to run, from the flags or a results file, and whether anything is left to run."""
    if args.resume:
        results = load(args.resume)
        settings = results["settings"]
        if args.model and args.model != settings["model"]:
            raise BenchError(f"{args.resume} is a bench of {settings['model']}, not of {args.model}.")
        bench = Bench(gateway, results, args.resume, load_tasks(settings["tasks"]), {}, [])
        if not remaining(results) and results["current"] is None:
            return bench, False
        bench.model, bench.models, _ = preflight(gateway, settings["model"], settings["arms"])
        _same_model(bench.model, results)
        if revision() != results["revision"]:
            # The brief and the skill come from the checkout, so the runs left may be told something else.
            results["revision"]["changed"] = True
            print("The checkout has changed since this bench began. If the brief, the skill or cadkit changed with it, start a new bench instead.")
        print(f"Resuming {args.resume}: {len(results['runs'])} runs done, {len(remaining(results))} to go.")
        return bench, True
    tasks = _tasks(args)
    model, models, steps = preflight(gateway, args.model, args.arms)
    results = new_results(model, mode=args.mode, arms=args.arms, tasks=[task.id for task in tasks], rounds=args.rounds, timeout_minutes=args.timeout_minutes)
    _show_plan(remaining(results), results["settings"], steps)
    # A model's name may hold characters a file name may not (qwen3.8:27b).
    path = RESULTS_DIR / f"{datetime.now():%Y-%m-%d-%H%M%S}-{re.sub(r'[^A-Za-z0-9._-]+', '-', args.model)}.json"
    return Bench(gateway, results, path, tasks, model, models), True


def run(args: argparse.Namespace, gateway: Gateway) -> int:
    if args.list:
        for task in load_tasks():
            print(f"{task.id:16} {task.kind:7} {task.title}")
        return 0
    if args.dry_run:
        if args.resume:
            results = load(args.resume)
            settings, plan = results["settings"], remaining(results)
            print(f"{len(results['runs'])} runs of this bench are done. Left to do:")
        else:
            results = None
            settings = {"model": args.model, "arms": args.arms, "tasks": [task.id for task in _tasks(args)], "rounds": args.rounds, "timeout_minutes": args.timeout_minutes}
            plan = make_plan(settings["tasks"], settings["arms"], settings["rounds"])
        try:
            model, _, steps = preflight(gateway, settings["model"], settings["arms"])
            if results:
                _same_model(model, results)
        except BenchError as exc:
            _show_plan(plan, settings, 1000)
            print(f"Not ready: {exc}")
            return 1
        _show_plan(plan, settings, steps)
        if gateway.memory_on():
            print(MEMORY_NOTE)
        print("Ready. Nothing was started.")
        return 0

    bench, work = _start(args, gateway)
    if work:
        if gateway.memory_on():
            print(MEMORY_NOTE)
        print("These are real design runs: they cost model calls, on your keys or your GPU. Ctrl-C stops the bench and the run in progress.")
        print(f"Results: {bench.path}")
        try:
            bench.go()
        except KeyboardInterrupt:
            print(f"\nInterrupted. Go on with: {_go_on(bench.path)}")
            return 130
        except BenchError:
            print(f"Stopped. Go on with: {_go_on(bench.path)}")
            raise
    print()
    print(render(bench.results))
    if args.log:
        print(f"\n{log_notice(append_log(bench.results), LOG, 'docs/cad-bench-log.md')}")
    if args.delete:
        print(f"\nDeleted {bench.delete_designs()} designs of this bench.")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    if not (args.list or args.resume or args.model):
        parser.error("--model is required: the model's name in config.yaml")
    try:
        return run(args, Gateway.from_environment(args.base_url))
    except BenchError as exc:
        print(f"cad_bench: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
