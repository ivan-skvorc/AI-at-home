# Agent bench: did a change make the agent better or worse?

Five everyday tasks run as ordinary chats on the install that is running. A program grades
each answer, and one score from 0 to 100 comes out. Change one thing (a setting, a model, a
prompt note), run it again and compare the two scores. No model judges anything.

It costs model calls, on your API keys or your GPU, so only the owner starts it. Nothing
starts it by itself, and its result changes no setting. One round is very roughly 0.6 million
input tokens, two thirds of them for `long_run`; `NOTE=` doubles that and `ROUNDS=3` triples it.
The command prints its estimate before it starts, in the dry run too. A provider that caches
the start of a prompt charges less.

## Run it

From the repository root, with the stack up (`make up` or `make dev`) and `uv` on this machine:

```bash
make agent-bench MODEL=qwen3.8:27b DRY_RUN=1                  # the plan, and whether the install is ready
make agent-bench MODEL=qwen3.8:27b SETUP="masking on" LOG=1   # five chats and a row in the log
make agent-bench MODEL=qwen3.8:27b SETUP="masking on" ROUNDS=3 LOG=1
make agent-bench MODEL=grok NOTE=grok ROUNDS=3 LOG=1          # every task with and without a prompt note
make agent-bench MODEL=qwen3.8:27b MONITOR=sonnet LOG=1       # with the deviation monitor watching
make agent-bench LIST=1                                       # the tasks
```

| Variable | Meaning | Default |
| --- | --- | --- |
| `MODEL` | The model's name in `config.yaml` | needed |
| `SETUP` | A few words on what is being tried, for the log. The bench cannot see which setting you changed | |
| `TASKS` | Task names, comma-separated | all 5 |
| `ROUNDS` | How often each task is done. Decide it before you start | 1 |
| `MODE` | The chat page's mode: `flash`, `thinking` or `pro` | `pro` |
| `NOTE` | Do every task with and without this note: a name in `notes/`, or the path of a `.md` file | |
| `MONITOR` | A configured model that watches every run with the [deviation monitor](../../../../docs/guide/deviation-monitor.md) | off |
| `CADENCE` | How often it checks: `steps:1` to `steps:50`, or `turns:1` for the final answer only | `steps:3` |
| `TIMEOUT` | Minutes after which a run is cancelled and scores 0 | 60 |
| `BASE_URL` | The running install | `http://localhost:2026` |
| `LOG=1` | Add the result to `results/log.md` and print the row, see [The log](#the-log) | off |
| `KEEP=1` | Keep the chats, to read them afterwards | off |

**With a login.** The default install has none and needs no credential. With
`DEER_FLOW_AUTH_DISABLED=0`, set `DEER_FLOW_API_TOKEN` to the value of the `access_token`
cookie of your signed-in browser, as the
[CAD bench](../cad_bench/README.md#run-it) describes.

## The tasks

| Task | What is asked | What is checked |
| --- | --- | --- |
| `research` | Which of two PyPI releases came first: one line for each with date, Python version and link | The order of the lines, the date in each, the Python version in both, that a web tool was called, and that every link's host was in a result of one |
| `coding` | Clean up 400 orders (corrections, refunds, three currencies) and write the totals to a file | The file, three monthly totals and the best customer, which the bench works out itself |
| `recall` | A question only the agent's memory can answer | Both parts of the fact |
| `tool_choice` | A port that stands in the attached note, where the usual one would be wrong | The right port as the only number. Only then: that the note was read, and no web tool |
| `long_run` | Follow 16 pages of about 6,000 characters to the end and give the word of each | One check per word, in order |

A task's score is the share of its checks that passed. Each task counts the same. A run that
ended without an answer (a cap, an error, a question back, the time limit, a stop by the
monitor) scores 0 and is listed.

**Left out of the score, and named:** a run that a fallback model answered, one that waits for
an approval, one that a Gateway restart cut off, one that was stopped from outside, one that
found another chat of the same bench, and one in which the model never answered. Where the
install allows automatic review of tool calls, the bench asks for it, so those runs do not
wait.

**Without a container per chat** the agent may have no shell, and `coding` then has to do
without. The dry run says so. Leave it out with `TASKS=` or read its score as that setup's.

## Reading the score

One round shows only a large difference, like memory switched off or a much smaller model. A
task that goes wrong once costs up to 20 points in one round and up to 7 in three. Read a
difference no larger than that as none. To compare two setups, run both on one day with
`ROUNDS=3`, and look at the tokens and the minutes too. The bench does not calculate whether
a difference could be chance.

**Old tool results as pointers** (`tool_output.masking`): compare it with `TASKS=long_run` on
a model with a known window below `max_window_tokens`, because other models are never masked.
A change in `config.yaml` counts from the next chat; no restart is needed.

**Memory** is off in every task but `recall`, or the bench's made-up facts would end up in
yours. `recall` runs in a temporary custom agent, `agent-bench-` and eight characters that
differ for each bench. The bench writes the fact into that agent's own memory and asks for it in a new chat, so it measures whether memory
reaches the answer. It does not measure whether memory learns from a chat: that step also
rewrites the summary all your chats share, and would leave the made-up boat in it.

## Prompt notes

`NOTE=` answers one question: would a short sentence in the prompt help this model? Every task
runs twice in the temporary agent, once with the note as its description of itself (`soul`)
and once with none, A B and then B A. Nothing else differs, and no chat of yours changes.

The seven drafts in `notes/` are named after the families in
[docs/model-family-notes.md](../../../../docs/model-family-notes.md), which has the evidence for
each. None is switched on anywhere. A note of your own has at most 1,200 characters and no `<`
or `&`, which the prompt would change.

A note has won when, over at least three rounds, its score is higher by more than one failed
run is worth (7 points in three rounds) and no more of its runs are unfinished. State what it
costs in tokens. Then it can be built into the prompt; until then the log row is the result.
Settings come first: the vendor values for a model and the automatic "Continue" (roadmap item
81) change what a note can still gain, so measure with them as they will stay.

## The deviation monitor

With `MONITOR=` every run carries the same setting the composer's compass button sends. Every
task here has a right answer, so each stop is a candidate for a false stop: the report prints
its reason. The monitor's own cost is the difference to a run without it. A monitor on a second
local model makes Ollama swap models on every check, which shows in the minutes. Whether the
monitor catches real drift is measured by `make drift-eval MODE=agent MONITOR=...`
([drift_eval](../drift_eval/README.md)).

## The log

`LOG=1` writes the row into `results/log.md`, which git ignores, and prints it. The committed
[docs/agent-bench-log.md](../../../../docs/agent-bench-log.md) explains the columns, and a row gets there
by hand: paste it on the machine you commit from. The bench does not write that file, because
on a server that updates itself with `git pull` a changed file of the repository stops every
update as soon as the repository changes it too.

## What it leaves behind

The results files in `results/` (ignored by git), written after every run, and nothing else.
The chats are deleted when the bench ends, and with them their cost leaves the usage page and
the spend caps, so a cap then allows that money a second time; until then they count. `KEEP=1`
keeps both. The agent and its memory go after each run that used
them. Ctrl-C, a closed terminal or SSH session and a plain `kill` cancel the run in progress
and remove the same things; that takes up to a minute or two, and further signals are ignored
meanwhile. There is no resume: two setups are only comparable when each ran in one piece.

**Two cases are not covered.** After `kill -9` or a power cut nothing is removed. The next
bench then deletes the chats and the agent, once they have been silent for half an hour. And
when the recall run is the one that is cut off like this, it goes on in the Gateway, and
memory learns from that chat about half a minute after it ends: look in Settings, Memory for
a boat called Ottokar. The same happens when the Gateway is away at the very moment the bench
cleans up. What could not be removed is named at the end.

**Two benches at once** do not disturb each other's chats and agents, and the second one says
that another is running. Each slows the other down, so their minutes say nothing.

The bench stops early when your spend cap stops a run, when the model does not answer at all,
or when the Gateway stays away for five minutes; a shorter absence costs nothing. It then
prints the table of the runs it has, marked as incomplete, and adds no row to the log.

## The code

`gateway.py` is the client, `tasks.py` the tasks with their graders, `runner.py` the run loop
and the cleaning up, `report.py` the table and the log row. The waiting, the credential and the
run context come from `cad_bench`, and `drift_eval`'s agent mode uses this client.
`tests/test_bench_agent.py` runs all of it against a fake Gateway, and
`tests/test_agent_bench_end_to_end.py` against the real one with scripted models.
