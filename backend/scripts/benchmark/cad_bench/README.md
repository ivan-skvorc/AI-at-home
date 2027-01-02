# CAD bench: which brief, or which language, makes a model's parts better?

The CAD extension can give a model its own version of the design brief
([docs/model-aware-skills.md](../../../../docs/model-aware-skills.md)), and a design can be
written in OpenSCAD, CadQuery or SolidCraft. This bench says which brief, or which language,
works better on one model: the same design tasks run both ways on the install that is running,
and cadkit's own measurements decide which parts are better. No model judges anything.

It costs model calls, on your API keys or your GPU, so only the owner starts it. Nothing
starts it by itself, and its result changes no setting: you read the table and decide.

## Run it

From the repository root, with the stack up and the CAD container on
(`make sandbox-enable MODE=container`):

```bash
make cad-bench MODEL=qwen3.8:27b DRY_RUN=1     # the plan, the largest possible cost, and whether the install is ready
make cad-bench MODEL=qwen3.8:27b               # all 14 tasks, tuned against standard: 28 design runs
make cad-bench MODEL=qwen3.8:27b ARMS=compact,standard ROUNDS=2 LOG=1
make cad-bench MODEL=qwen3.8:27b ARMS=cadquery,openscad LOG=1    # two languages
make cad-bench RESUME=backend/scripts/benchmark/cad_bench/results/<file>.json
make cad-bench LIST=1                          # the tasks
```

| Variable | Meaning | Default |
| --- | --- | --- |
| `MODEL` | The model's name in `config.yaml` | needed |
| `ARMS` | Two or more of the arms below; the last one is the baseline the others are compared with | `tuned,standard` |
| `TASKS` | Task names, comma-separated | all 14 |
| `ROUNDS` | How often each arm does each task. Decide it before you start: adding rounds until a difference shows up finds one by chance | 1 |
| `MODE` | The page's mode: `flash`, `thinking` or `pro` | `pro`, the page's own |
| `TIMEOUT` | Minutes after which a run is cancelled and counts as a hard failure | 60 |
| `BASE_URL` | The running install | `http://localhost:2026` |
| `RESUME` | Go on with this results file; its own settings apply. With `DRY_RUN=1` it shows what is left | |
| `LOG=1` | Add the result to `results/log.md` and print the row, see [The log](#the-log) | off |
| `DELETE=1` | Delete the designs this bench created when it is finished, and no others | off |

| Arm | Language | Text |
| --- | --- | --- |
| `tuned` | OpenSCAD | What the extension chooses for this model by itself, with its family's note |
| `standard` | OpenSCAD | The standard text, without the note |
| `compact` | OpenSCAD | The compact text, without the note |
| `notes` | OpenSCAD | The standard text with the note |
| `openscad` | OpenSCAD | The extension's choice: `tuned` under another name |
| `cadquery` | CadQuery | The extension's choice |
| `solidcraft` | SolidCraft | The extension's choice |

**Compare like with like**: a text arm with a text arm, and a language with a language.
`cadquery` against `standard` changes the text too where the extension would choose another
one for the model, and the result does not say which of the two did it.

**Check that the arms differ.** They need not. Under `variants: {routing: off}` in the
cad-design block of `config.yaml` every design gets the standard text, whatever an arm asks
for: take that line out first, unless you compare languages. The bench cannot see it. A config
pin changes what `tuned` and the language arms are told. For a family without a note, `tuned`
is only `compact` on a local model and `standard` on a hosted one, and `notes` is `standard`.
For a hosted model whose family has a note, `tuned` is what `notes` forces. The bench refuses
two arms that would be the same text that way, and `openscad` with `tuned`, which are always
the same design. It takes a model for a local one when its entry in `config.yaml` has a
`size_bytes`. The Ollama sync writes that; an entry you wrote by hand may lack it.

The tuning is per family, so bench one model of a family (one of the Qwen 3.8 models, say)
and read the result as the family's until another member contradicts it. A language result
speaks for the model that ran and no other: in published tests the order of the languages
changes from model to model.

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
page calls, so you can open it there afterwards (its title starts with "Bench:"). A language is
what you would pick on New design. A text arm is held in the extension's store with
`set_variant`, and a language arm leaves the text alone; the request that starts the run is the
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
Two hard failures are never decided by calls, and neither are two languages: each has its own
pages of the skill for the model to read first, OpenSCAD one more than CadQuery on a small
model, so the calls would say how long those are. Tokens, tool calls and time are shown but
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

What it cannot show: fourteen tasks are not your parts; a hole in the wrong place passes when the
count and the volume are right, because cadkit's files do not hold positions; strength, looks
and the answer's text are not graded; and a changed task, skill or model weight makes older
results a different experiment. The results file and the log row hold the commit for that.

### Comparing two languages

It shows in which language this model, with this install's skill, more often makes the part it
was asked for. Each design gets the text the extension would give yours in that language, so
the language and its page of the skill are judged together, not the language alone. Only a
part that is more right wins a pair. When both languages make nearly every part right, most
pairs are ties, and the sentence says that the result is too small: take the language you like.

Read the pairs by task, not only the total. Ten tasks are plain shapes that every language
draws alike. Four have what an exact-solid language does in one command and OpenSCAD has to
construct: `pen_block` (rounded outer edges), `corner_tray` (an even shell), `hose_adapter` (a
loft) and `post_plate` (a fillet on one edge). A win on the ten alone says that the model writes
the language more safely; only the four can show that exact solids are worth having.
`TASKS=pen_block,corner_tray,hose_adapter,post_plate ROUNDS=3` gives these four twelve pairs; a
sentence needs eight that are decided.

What it cannot show:

- **What an exact solid is good for afterwards.** A CadQuery or SolidCraft design also leaves an
  exact STEP, whose holes and fillets a CAD program can change. The grader measures meshes.
- **How easily a design is changed.** Every run is one prompt on a new design.
- **Libraries.** No task needs a gear or a thread. OpenSCAD has both through BOSL2 and SolidCraft
  has commands for them; CadQuery has neither here.
- **A print-in-place part in SolidCraft.** cadkit lays the bodies of a SolidCraft design side by
  side to print, so none can print inside another, and that arm would lose `swivel_ring`
  whatever the model did. With a `solidcraft` arm the bench leaves that task out for every arm
  and says so.

## The log

`LOG=1` writes the row into `results/log.md`, which git ignores, and prints it. The committed
[docs/cad-bench-log.md](../../../../docs/cad-bench-log.md) explains the columns, and a row gets there
by hand: paste it on the machine you commit from. The bench does not write that file, because
on a server that updates itself with `git pull` a changed file of the repository stops every
update as soon as the repository changes it too.

## Tasks

`tasks/*.json`, ours and fully dimensioned: ten single bodies (drill guide, cable comb, flanged
spacer, gusset bracket, vent grille, funnel, pen block with rounded edges, L-shaped tray with
an even wall, square to round hose adapter, post with a filleted foot) and four of two bodies
(jar with a cap, print-in-place swivel, snap clip with its rod, knob on a D-shaft). No prompt
names a language. All of them run by default, for a text comparison too: your parts have
rounded edges as well, and a task left out by default would make two kinds of result.

A new task needs, in `backend/tests/fixtures/cad_bench/`:

- a reference model in OpenSCAD, and one in CadQuery when the shape is one the two build
  differently (the first ten tasks are older and have OpenSCAD only);
- what cadkit wrote for each in `evidence.json`, under `right` and `right_cadquery`. The
  grader's test then proves that a right part passes, faceted or exact;
- one wrong part under `wrong`, with the edit that made it: the test proves that it fails.

Render each in the CAD image with `cadkit.py cycle`, with a `spec.json` (and a `poses.json` for
several bodies) beside it. Four of the first ten drafts failed their own print check that way.

Choose expectations that both kinds of solid meet. Straight and round shapes differ by 0.3% at
most, but a loft is not one shape: between the same square and circle, a stretched skin
(OpenSCAD's `hull`) holds 3% more than straight lines from edge to arc (`loft` in CadQuery and
SolidCraft, or `skin` in BOSL2). The hose adapter's loft is therefore a third of the part, and
the volume it asks for lies between the two, 0.5% from each.

Measured 2027-01-02: the four newest tasks were also built in SolidCraft 0.70, and the first
ten in CadQuery 2.7.0. Each met every expectation.

## Offline tests

```bash
cd backend && PYTHONPATH=. uv run pytest tests/test_bench_cad.py -q
```

They run the whole flow against a fake Gateway with the extension's real actions behind it.
`tests/test_cad_design_end_to_end.py` runs one task over the real routes.
