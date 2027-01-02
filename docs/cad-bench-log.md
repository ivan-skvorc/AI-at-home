# CAD bench log

Results of `make cad-bench`, the owner-run comparison of two versions of the CAD brief, or of
two CAD languages, on one model (roadmap items 69 and 82; how it works and what it cannot show:
[backend/scripts/benchmark/cad_bench/README.md](../backend/scripts/benchmark/cad_bench/README.md)).
`make cad-bench MODEL=... LOG=1` prints a row and keeps it in the bench's own `results/log.md`.
Paste it here to commit it. Rows are never edited afterwards: a new bench is a new row. Nothing
reads this file, so a row changes no setting by itself.

| Column | Meaning |
| --- | --- |
| Date | The day the bench finished |
| Model | The config name, and the id its provider is sent |
| Mode | The page's mode of every run: `flash`, `thinking` or `pro` |
| Arms | The arm under test / the baseline. Texts, all in OpenSCAD: `tuned`, what the extension chooses for the model by itself; `standard`, the standard text without the family's note; `compact`, the compact text without it; `notes`, the standard text with it. Languages: `openscad`, `cadquery`, `solidcraft`, each with the text the extension chooses, so `openscad` is `tuned` under another name |
| Tasks x rounds | How many tasks each arm did, and how often. The default is 14, or 13 with `solidcraft`, which cannot print one body inside another |
| Won / lost / tied | Pairs (one task in one round) that the arm under test won, lost or tied, decided by the first difference in: hard failure, expectations met, checks passed, model calls (calls between two texts only) |
| p | The one-sided exact sign test over the decided pairs: how often a coin gives at least that many wins |
| Hard failures | Runs that did not end by themselves or left no part to measure, arm / baseline |
| Expectations | Expectations met of all expected (bodies, sizes, volumes, holes, gaps), arm / baseline |
| Calls | Median model calls of a run, arm / baseline |
| Tokens | Median input and output tokens of a run, arm / baseline |
| Commit | The checkout the bench ran from; "(changed)" when it had uncommitted changes, or was another one when the bench was resumed |
| What it allows to say | The bench's own sentence |

## Results

| Date | Model | Mode | Arms | Tasks x rounds | Won / lost / tied | p | Hard failures | Expectations | Calls | Tokens | Commit | What it allows to say |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
