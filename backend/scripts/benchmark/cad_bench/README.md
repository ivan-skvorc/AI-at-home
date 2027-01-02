# CAD bench: does a tuned brief make a model's parts better?

The CAD extension can give a model its own version of the design brief
([docs/model-aware-skills.md](../../../../docs/model-aware-skills.md)). This bench says
whether that helps on one model: the same design tasks run with two briefs on the install
that is running, and cadkit's own measurements decide which parts are better. No model judges
anything.

It costs model calls, on your API keys or your GPU, so only the owner starts it. Nothing
starts it by itself, and its result changes no setting: you read the table and decide.

## Run it

From the repository root, with the stack up and the CAD container on
(`make sandbox-enable MODE=container`):

```bash
make cad-bench MODEL=qwen3.8:27b DRY_RUN=1     # the plan, the largest possible cost, and whether the install is ready
make cad-bench MODEL=qwen3.8:27b               # all 10 tasks, tuned against standard: 20 design runs
make cad-bench MODEL=qwen3.8:27b ARMS=compact,standard ROUNDS=2 LOG=1
make cad-bench RESUME=backend/scripts/benchmark/cad_bench/results/<file>.json
make cad-bench LIST=1                          # the tasks
```

| Variable | Meaning | Default |
| --- | --- | --- |
| `MODEL` | The model's name in `config.yaml` | needed |
| `ARMS` | Two or more of the arms below; the last one is the baseline the others are compared with | `tuned,standard` |
| `TASKS` | Task names, comma-separated | all 10 |
| `ROUNDS` | How often each arm does each task. Decide it before you start: adding rounds until a difference shows up finds one by chance | 1 |
| `MODE` | The page's mode: `flash`, `thinking` or `pro` | `pro`, the page's own |
| `TIMEOUT` | Minutes after which a run is cancelled and counts as a hard failure | 60 |
| `BASE_URL` | The running install | `http://localhost:2026` |
| `RESUME` | Go on with this results file; its own settings apply. With `DRY_RUN=1` it shows what is left | |
| `LOG=1` | Add the result to `results/log.md` and print the row, see [The log](#the-log) | off |
| `DELETE=1` | Delete the designs this bench created when it is finished, and no others | off |

| Arm | What it forces |
| --- | --- |
| `tuned` | Nothing: what the extension chooses for this model by itself, with its family's note |
| `standard` | The standard text, without the note |
| `compact` | The compact text, without the note |
| `notes` | The standard text with the note |

**Check that the arms differ.** They need not. Under `variants: {routing: off}` in the
cad-design block of `config.yaml` every design gets the standard text, whatever an arm asks
for: take that line out first. The bench cannot see it. A config pin changes what `tuned`
is. For a family without a note, `tuned` is only `compact` on a local model and `standard` on
a hosted one, and `notes` is `standard`. For a hosted model whose family has a note, `tuned`
is what `notes` forces. The bench refuses two arms that would be the same text that way. It
takes a model for a local one when its entry in `config.yaml` has a `size_bytes`. The Ollama
sync writes that; an entry you wrote by hand may lack it.

The tuning is per family, so bench one model of a family (one of the Qwen 3.8 models, say)
and read the result as the family's until another member contradicts it.

**Memory.** Where memory is on, as in the example configuration, it learns from these runs as
from any design run, and a later run is told what it learned from an earlier one, the other
arm's included. That blurs the comparison and leaves "Bench:" parts in your memory. The bench
says so when it finds memory on. Set `memory: enabled: false` in `config.yaml` until the bench
is done; it needs no restart. The switch under Settings → Memory does not reach design runs.

**With a login.** The default install has none and needs no credential. With
`DEER_FLOW_AUTH_DISABLED=0`, set `DEER_FLOW_API_TOKEN` to the value of the `access_token`
cookie of your signed-in browser. It is your session: keep it out of files and shell
history (`read -rs DEER_FLOW_API_TOKEN && export DEER_FLOW_API_TOKEN`). The bench reads it
from the environment only and never writes it down. A personal access token (`dfp_...`) does
not work, on purpose: the Gateway starts no design run for one.

## What a run is

Each task and arm gets an ordinary design of its own, made with the same actions the Designs
page calls, so you can open it there afterwards (its title starts with "Bench:"). The arm is
held in the extension's store with `set_variant`; the request that starts the run is the
page's for the same model and mode, which the tests pin.

One run at a time. The arms take turns, A B and then B A, so a machine that gets slower or a
provider with a bad hour falls on both. Ctrl-C cancels the run in progress. The results file
in `results/` (ignored by git) is written after every run; resuming keeps what is finished
and does the interrupted run again, on a new design. If the Gateway was away and the run could
not be cancelled, resuming cancels it first, and starts nothing while it cannot.

The bench stops, and can be resumed, when the model does not answer at all, when your spend
cap stops a run, or when the Gateway stays away for five minutes: the next runs would end the
same way and say nothing about a brief. It does not resume once the model's name in
`config.yaml` stands for another model id, and it says so when the checkout has changed, since
the brief may have changed with it.

## How a part is graded

From the newest version folder, against the task's `expect`:

- **Expectations**: the right bodies; each one's outer size within 0.5 mm, in any
  orientation; one closed solid; its volume within 1%; its number of through holes; the gap
  between two bodies as assembled; and for the print-in-place task, that one body prints
  inside the other.
- **Checks**: cadkit's `spec` passed (the model writes that list itself), its pose check
  found no clash and nothing floating (parts of several bodies), and its print check left no
  open problem. A check that never ran did not pass. Slicer warnings are not counted, because
  only a run that asked for a slice gets them.
- **Hard failure**: the run was capped, failed or ran out of time, or left no version that
  rendered.

Two runs of the same task and round make a pair. The better one is decided by the first
difference in this order: hard failure, expectations met, checks passed, fewer model calls.
Two hard failures are never decided by calls. Tokens, tool calls and time are shown but
decide nothing. The host records no count of graph steps, so tool calls stand in for them.

**Excluded runs** are named and take their pair with them: a run that a fallback model
answered, in part or whole; one that a restart of the Gateway cut off; and one that was
stopped from outside the bench. Model names are compared without the date of a build
(`claude-haiku-5-20261001` is `claude-haiku-5`). If the provider reports a name that no entry
of your config has, the bench takes it for the provider's own spelling and prints it under the
table; check it.

## What the result allows to say

The bench counts the pairs each arm won and gives the exact one-sided sign test: how often a
coin would win at least that many. 7 of 8 gives p = 0.035, 6 of 8 gives 0.145. It prints one
sentence, and that is all the numbers carry:

- under 8 decided pairs, the result is too small, whatever the count says;
- p up to 0.1 without more hard failures: that arm is better on these tasks, and the same rule
  holds for the baseline;
- p up to 0.1 with more hard failures: it won more pairs but is not shown to be better;
- otherwise no difference is shown, which is not the same as "they are equal".

`compact` exists so that a design fits a small window. For it the question is whether it is
no worse: no more hard failures than `standard`, and at least half of the decided pairs.

What it cannot show: ten tasks are not your parts; a hole in the wrong place passes when the
count and the volume are right, because cadkit's files do not hold positions; strength, looks
and the answer's text are not graded; and a changed task, skill or model weight makes older
results a different experiment. The results file and the log row hold the commit for that.

## The log

`LOG=1` writes the row into `results/log.md`, which git ignores, and prints it. The committed
[docs/cad-bench-log.md](../../../../docs/cad-bench-log.md) explains the columns, and a row gets there
by hand: paste it on the machine you commit from. The bench does not write that file, because
on a server that updates itself with `git pull` a changed file of the repository stops every
update as soon as the repository changes it too.

## Tasks

`tasks/*.json`, ours and fully dimensioned: six single bodies (drill guide, cable comb,
flanged spacer, gusset bracket, vent grille, funnel) and four of two bodies (jar with a cap,
print-in-place swivel, snap clip with its rod, knob on a D-shaft). All in OpenSCAD.

A new task needs a reference model in `backend/tests/fixtures/cad_bench/` and what cadkit
wrote for it in `evidence.json` there: the grader's test then proves that a right part passes.
Render it in the CAD image with `cadkit.py cycle`, with a `spec.json` (and a `poses.json` for
several bodies) beside it. Four of the first ten drafts failed their own print check that way.

## Offline tests

```bash
cd backend && PYTHONPATH=. uv run pytest tests/test_bench_cad.py -q
```

They run the whole flow against a fake Gateway with the extension's real actions behind it.
`tests/test_cad_design_end_to_end.py` runs one task over the real routes.
