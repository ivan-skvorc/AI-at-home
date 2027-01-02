# Agent bench log

Results of `make agent-bench`, the owner-run score of the agent on five everyday tasks
(roadmap item 25; how it works and when a difference counts:
[backend/scripts/benchmark/agent_bench/README.md](../backend/scripts/benchmark/agent_bench/README.md)).
`make agent-bench MODEL=... SETUP="..." LOG=1` prints a row, two with `NOTE=`, and keeps it in
the bench's own `results/log.md`. Paste it here to commit it. Rows are never edited afterwards:
a new bench is a new row. Nothing reads this file, so a row changes no setting by itself.

| Column | Meaning |
| --- | --- |
| Date | The day the bench finished |
| Setup | What was being tried, in the owner's words, and the note under test (`NOTE=`) |
| Model | The config name, and the id its provider is sent |
| Mode | The chat page's mode of every run: `flash`, `thinking` or `pro` |
| Monitor | The deviation monitor's model, how often it checked and how many runs it stopped, or `off` |
| Rounds | How often each task was done |
| Score | The mean of the five task scores, 0 to 100 |
| Research to Long run | Each task's score: the share of its checks that passed, in percent. `-`: not done, or every run was left out |
| Not finished / left out | Runs that scored 0 because they ended without an answer, and runs that say nothing about the setup (another model answered, a restart, a wait for an approval) |
| Input, Output, Calls, Minutes | What one round cost: tokens, model calls and time |
| Commit | The checkout the bench ran from; "(changed)" when it had uncommitted changes |

## Results

| Date | Setup | Model | Mode | Monitor | Rounds | Score | Research | Coding | Recall | Tool choice | Long run | Not finished / left out | Input | Output | Calls | Minutes | Commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
