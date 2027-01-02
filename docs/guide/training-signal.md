# Local models wait while FrontalRobotomy trains

[FrontalRobotomy](https://github.com/ivan-skvorc/FrontalRobotomy) tunes small models on the same
graphics card that answers your local chats. A training holds the card for hours, and it fails when a
chat takes its memory. With the training signal set, a call to a local model waits until the training is
done, and the chat says so:

> Waiting: training qwen3.5-4b holds the graphics card (since 21:14). The answer starts when it is done.
> Stop ends the wait.

Off until you set it. Cloud and subscription models are never held back. Nothing here stops a training,
unloads a model or writes to FrontalRobotomy's files.

## Set it up

FrontalRobotomy locks a file named `gpu.lock` in its home folder for as long as a job uses the card. This
also covers its page on a home server that trains on another PC over SSH: the lock is then on the server.

**With Docker (`make up`).** In `.env`, give the file's path on this machine:

```bash
DEER_FLOW_TRAINING_LOCK=/home/you/frontalrobotomy-home/gpu.lock
```

Then run `make up-start`. That one file is mounted read-only into the Gateway, and nothing else of the
folder. It has to exist, and FrontalRobotomy makes it at its first job on the card. When it is missing
the launch says so and mounts nothing. The Docker development stack (`make docker-start`) does not mount
it.

**The file also has to be there when Docker or the PC restarts.** Docker then starts the Gateway by
itself, with the mount of the last launch. If the file is gone, because its folder was moved or its
drive is not mounted yet, the Gateway stays down and no chat works until you run `make up-start`. Docker
does not put anything in the file's place.

**Without Docker (`make dev`).** Name the file to the Gateway itself:

```bash
DEER_FLOW_TRAINING_SIGNAL=/home/you/frontalrobotomy-home/gpu.lock
```

**From an address.** `DEER_FLOW_TRAINING_SIGNAL` also takes an `http://` or `https://` address that
answers JSON with `holder`, which is what FrontalRobotomy's `/api/gpu` sends. Its page listens only on
its own machine and refuses other host names so far, so this is for later: a page that runs on the PC
with the card needs an address of its own first.

`make doctor` shows the signal under *Local Models*: the card is free, a training holds it, or the signal
cannot be read.

## Wait, or use another model

| `ollama.while_training` in `config.yaml` | What a local model does during a training |
| --- | --- |
| `wait` (default) | It waits, up to 12 hours. After that the chat says that the request was given up |
| `fallback` | It hands the call to the first model of its fallback chain that is not on this card. Without one it waits |

**`fallback` sends the chat to that model's provider and can cost money**, which is why it is not the
default. The chain is the one of `fallback:`, `fallbacks:` or `model_fallback:` in
[the configuration guide](../../backend/docs/CONFIGURATION.md#models), and spending caps apply to it as
always. A model with `fallbacks:` alone hands over only the answers of the chat itself: a subagent on it
waits, and an automatic summary, a goal check or a memory update on it is skipped until the training is
done. With `fallback:` or `model_fallback:` every call is handed over.

## What to know

- **A restart ends the waits.** A chat that waits while the Gateway restarts or is updated is stopped and
  does not answer by itself: send the message again. A memory update that waits is lost. Plan updates for
  nights without a training.
- **Messaging channels do not wait.** Slack, Telegram and the others cannot show the line above, and most
  of them give up after five minutes. A message there is answered at once with the training's name and
  time; send it again later, or switch that chat to a cloud model.

- **Titles and follow-up suggestions do not wait.** The chat is named after your question instead, and
  the suggestions stay away until the training is done. Otherwise a finished answer would look unfinished
  for hours. Small jobs on a page, such as rewriting your message, organizing chats, compacting a chat or
  checking a skill that you save, fail on a local model with the message they have for any failed call. A
  goal whose check runs on a local model stands still until your next message.
- **Memory updates wait**, in the background. Only a memory model of its own, named under
  `memory.backend_config.model`, is not held back.
- **A model is not preloaded.** With `ollama.preload` on, a launch during a training says so and loads
  nothing.
- **A subagent's time limit keeps running.** A subagent on a local model can reach it during a training.
- **A waiting chat keeps its place.** With `max_concurrent_llm_calls` set, it takes one of those places,
  and calls to cloud models can queue behind it. That limit is off by default.
- **Short jobs do not count.** FrontalRobotomy takes the same lock to score a model, which uses the local
  models itself. Only a lock whose text starts with `training` makes a chat wait.
- **A call that already runs is not stopped**, and searching your knowledge base with an Ollama embedding
  model does not wait. Both are short.
- **A signal that cannot be read counts as "no training"**, and the log says so once. A wrong path in
  `.env` never stops your chats. Only after an answer that named a training does it still count for five minutes,
  because a PC that trains can be slow to answer.
- **After you delete `gpu.lock` or its folder, run `make up-start`.** The container still holds the
  deleted file and would never see the new one locked. FrontalRobotomy itself keeps the file.
- **The lock belongs to FrontalRobotomy's page, not to the training.** When that page stops during a
  training on another PC, the training goes on and the lock is free, so chats no longer wait until the
  page follows the run again.
- **A training on a rented card sends no signal**, because it is not on your card.
