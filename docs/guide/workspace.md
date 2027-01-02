# Workspace UI

## Token usage dashboard

Open **Token usage** in the workspace sidebar (`/workspace/usage`) to review
your recorded tokens over the last 7 or 30 days, daily input/output totals,
cache-hit input tokens by model, and paginated run history with failure filters.
Run history covers all dates independently of the selected chart period.
Conversation links use each run's recorded assistant to open the default or
matching custom-agent chat.
Periods with no recorded runs show an empty message without a date axis or
zero-filled daily details; runs with zero reported tokens still show details.

Reporting requires `runs:read` permission and a SQLite or PostgreSQL database;
it is unavailable in the static demo. Counts reflect persisted provider usage,
may be incomplete during active runs or when providers omit usage, and are not
a provider bill. Cache hits count toward input tokens. Before adding calls to
each model's totals, DeerFlow caps each call's cache hits at its input count.
The reporting window and daily totals follow your browser's time zone,
including daylight saving changes. Each run counts toward the local date it
started. If the browser's time zone is missing or unrecognized, the dashboard
uses the current UTC offset for the entire period.
The page reuses the existing `/api/console` APIs; their optional cost and currency
fields and server-side pricing configuration remain supported.
See [dashboard behavior and design](../../frontend/docs/token-usage-dashboard.md).

With token tracking enabled, `llm_call_count` includes completed calls from
the lead agent and middleware such as title generation and summarization.
For these calls, an explicit zero counts as known usage. A later report
updates the token totals without counting the call again.

When a provider omits usage, token totals still include all reported tokens.
The Console API returns `null` for the affected run's cost and for cost
totals that include the missing report, including the model, day, selected
period and overall statistics.

For subagent batches, a missing usage report also makes these costs unknown.
A retry with reported usage cannot fill in the earlier attempt's cost.
Only windows that include the missing report are affected. Batch item counts
and token summaries still reflect measured usage only. A batch model with
only missing usage reports does not add a row to the per-model breakdown.
Previously discarded reports cannot be recovered.

## Workspace

The workspace keeps a collapsed icon sidebar visible on narrow screens. Its
toggle opens the full navigation drawer; closing the drawer returns to the icon
bar without changing your saved desktop sidebar preference. Navigating to another
page also closes the mobile drawer and preserves the destination page's focus;
so does a link that only adds to the page's address, such as **Show files** on
the chat that is already open.
Dismissing the drawer returns keyboard focus to the control that opened it.
The Agents gallery header wraps to the available width so its import and create
actions remain visible beside the compact sidebar on narrow screens.

Screen readers announce the main chat button as **Send** when composing a
message and **Stop current task** while a response is streaming, in the
workspace language. Use the separate **Send update** button to queue or steer
a running task when those controls are available.
A steer pending at the final check before tool dispatch sends the agent back
to the model with the new input so it can reconsider the planned actions.

When a chat recovers a gap in its live stream, it keeps the submitted question
visible while it reloads the saved conversation and resumes the same run.

If a chat cannot reconnect to a running task's live output, it keeps checking
the task's status. When the task ends, the chat stops showing it as running and
loads its final messages without a page reload.

Next-message suggestions are off until you turn them on under
**Settings → Suggestions**, because each one costs a model call. With them on,
after a successful reply in a regular or custom-agent chat, you may see a
suggested next message in gray in the empty composer. Press **Tab** or click
**Accept** to copy it into your draft. You can edit the text before pressing
**Enter** to send. Press **Esc** or start typing to dismiss it for this turn.

[Suggestions](../../backend/docs/CONFIGURATION.md#follow-up-suggestions)
can appear even if the settings finish loading after the reply. Stopped or
failed replies do not trigger suggestions. Switching chats or models, attaching
a file, or adding a quote dismisses the suggestion, even if it is still loading.
Searching the model picker keeps the suggestion available.

Fill in selected template fields before sending or using **Send update**.
You can send bracketed text you type yourself, including
a replacement of an entire field with the same spelling. An edit that covers
only part of the field and preserves its text keeps the field unfinished.
A partially changed field becomes unfinished again if consecutive edits in
the same spot restore its original text. For example, delete the closing bracket
and the following comma, then retype the bracket in place. Dragging the field
to another position within the same draft keeps it unfinished.

Drafts keep unfinished fields across reloads and reference edits. Undo and
redo restore the corresponding send check, including after pasting into a draft
with references. A draft restored by undo survives an older send of identical
text. Polishing preserves the field or keeps the original draft if the rewrite
cannot identify it. Choosing a new template cancels the current polish request.

### Run status in the sidebar

Set the top-level `sidebar_run_status` key to `true` in `config.yaml` and
refresh the workspace to show these markers. It is off by default. Turning it
off preserves the original unread indicators and does not affect scheduling.

Recent chats and chats grouped under projects have one status slot on the right.
Hover over a marker for its label; screen readers can read the label too.

| Marker | Meaning |
| --- | --- |
| Thin rotating ring | A chat run is queued or a run is in progress. Hover to distinguish the two; with reduced motion enabled the ring stays still. |
| Small gray clock | A scheduled task is waiting to run. |
| Amber question bubble | Waiting for your answer or approval. Open the chat to respond. |
| Solid blue dot | Completed. |
| Solid red dot | Failed or timed out. |
| Solid amber dot | The scheduled goal was not met or could not be checked. Hover to distinguish them. |

Chat-created schedules appear on their chat's row. Schedules without a chat
stay on the Scheduled Tasks page. A chat's origin clock stays visible regardless
of its run status. Once the open chat displays a result, its result dot clears in
this browser even with the sidebar closed. The original unread dot is controlled
separately by the server. Once a result is viewed, a recurring task with a next
run in the same chat returns to the waiting clock on the right unless the
original unread dot is shown. A manual pause has no run marker. An automatic
pause after three missed goals preserves the last amber outcome. A browser shows
new results from when it first uses the feature, including runs it saw in progress,
without reviving historical results. Runs stopped
from the composer have no status marker.

Only structured requests show the reply marker. Older runs recorded as
successful before this feature are not backfilled.

### Background workers

The background worker panel shows progress and artifacts and lets you review
tool approvals. In the panel or the full worker conversation, answer the
current clarification card or use
**Reply to worker** when the worker pauses for a text answer. Each question
has its own reply draft. Your unfinished follow-up returns after the pause.
Use **Continue this worker** in the panel to write a follow-up. Sending a
follow-up to a completed or failed worker reopens it. In the full worker
conversation, use **Queue** to send a text update while it is running.

If a background worker’s authorization expires, select **Renew authorization**
in its panel or full conversation to resume sending messages and replying to
requests.

## Companion apps on the welcome screen

An empty chat can show two buttons under the greeting, **Stockton** and
**Frontal Robotomy**. Each opens that app in a new browser tab. A button is
there only when its address is set; see
[the two settings](../../backend/docs/CONFIGURATION.md#companion-apps-on-the-welcome-screen).

## Customize the sidebar menu

Open the **More** entry in the sidebar and choose **Customize menu**. Drag the
handle beside an entry to reorder it within its group, or drag it between the
menu and **More**. While a dragged entry is over the other group, a line marks
where it will land. Releasing the pointer outside both groups cancels the drag.
The arrow button on each row moves an entry between the two
groups without dragging, and the dialog saves every change immediately.

**New chat** sits above the main menu and cannot be moved; **Search** and
**Chats** are ordinary entries in the shipped order, Search first. Entries the
current user cannot see, such as
**Token usage** without `runs:read`, are not offered in the dialog. An entry
whose feature is switched off, such as **Agents** when the agents API is
disabled, stays visible and can be rearranged, but remains inert and is greyed
out with a "feature not enabled" reason in the menu, in **More**, and in the
customization dialog. A server state that still leaves the page usable does not
grey the entry: while the scheduler is paused, **Scheduled tasks** stays a
normal link and the page explains that automatic runs are off. Moving an entry
into **More** changes only the sidebar, not the page's route or its permissions.
**Search** can be collapsed into **More**, and **⌘K / Ctrl+K** continues to
open search.

The layout is saved in this browser, not on the account: accounts signed in to
the same browser share it, and another browser or device keeps its own menu.
Cleared storage or an unreadable layout falls back to the shipped order, and
entries added in a newer version are inserted at the position their default
order implies even when an older saved layout does not mention them. A saved
entry whose visible neighbors are all hidden stays at the end of its group.

## Search conversations and messages

Use **Search** in the sidebar or **⌘K / Ctrl+K** to find conversation titles and
visible user/assistant message text, including code. Filter by conversations or
messages and include archived chats. Results show matching excerpts; selecting a
message opens its historical context, with earlier/later navigation and a **Return
to latest messages** button. Type `>` for new chat, settings and keyboard commands.
Title search is built in. Message search comes from upstream's
[workspace search extension](https://github.com/deer-flow/deerflow-extension-workspace-search#readme),
which this fork ships installed and enabled. Its first search reads the whole
history once and shows progress while indexing, which takes minutes when there are
thousands of chats; later searches read the text of changed chats only. The extension sends nothing anywhere: the index is in
DeerFlow's own database. It holds your messages' text several times over and takes
about seven times the size of that text (measured with generated chats), so the
database and its backups grow by that much. Deleting a chat removes its text from
the index as well, even while message search is off.

To turn message search off, run this from the checkout root and restart the
Gateway. Titles are still searched. The index of your other chats stays in the
database.

```bash
make extension-disable NAME=workspace-search
```

The command changes `config.yaml`. Where that file is written anew from
`config.example.yaml`, set `enabled: false` for `workspace-search` there instead,
or message search is on again after the next update.

### What the assistant can search

Ask about something from an earlier chat ("which filament did we settle on?") and
the assistant can look it up with the `search_conversations` tool. It gives the
tool one to five words and gets up to five conversations, newest match first when
the matches are equally good, each with its title, date, link and up to two short
excerpts: what was said, and how the assistant answered. It does not get whole
conversations. Archived chats are found too. The current chat and its edited
versions, Side Chats and other people's chats never are.

The tool is there only in a chat you started in the browser, with a model whose
window is large; a model with a small window (about 64K tokens or less) never gets
it, because its request has no room for it. Runs from messaging apps, schedules,
webhooks, API tokens and workflows do not have it, and neither do subagents. A
custom agent that restricts its tool groups needs the `conversation` group.

What it finds becomes part of the chat you are in, so the model provider of that
chat receives those excerpts. If you keep private material in chats with a local
model and talk to a cloud model in others, decide whether you want that. An
administrator switches it off under **Settings > Memory**, "The assistant can
search your earlier chats". The choice applies to every account on the server from
the next message on, and updates keep it. A run that is already working keeps the
tool until it ends, and excerpts that an earlier message brought into a chat stay
there. The Search panel does not depend on the switch. The same value is
available as `GET` and `PUT /api/settings/conversation-search`. Turning message
search off as above takes the tool away as well.

Conversations from before messages were stored separately are found after you
opened or searched them once in the browser.

### PostgreSQL upgrade

When upgrading from a version that predates serialized index refreshes, stop
every Gateway process sharing the workspace search index and wait for them all
to exit. Then start the upgraded processes. Use the same sequence when rolling
back across this change. Mixed versions can deadlock refreshes and repeatedly
rebuild the same index.

After upgrading the workspace search extension, each user's first message search
rebuilds any PostgreSQL thread indexes created before concurrent refreshes were
serialized. This clears duplicate hits even for conversations that have not changed.

## Chat Archive

Deleting a chat from the sidebar requires confirmation showing its title. Deletion removes the conversation, its text in the search index and its own folder (`/mnt/user-data`, with every file in it) and cannot be undone. Its edited versions, its Side Chats and the background tasks it started go with it, each with its own folder; if one of them is still working, nothing is deleted until it ends (a running background task is stopped instead). Conversations a workflow started from it and remembered facts stay. Folders it used in a writable custom mount are kept; see [Shared folders](sandbox.md#shared-folders-in-writable-mounts).

Use **Archive chat** in a recent chat's sidebar menu to hide completed work while keeping its messages, files, and original link. The success message offers **Undo**. Open **Chats → Archived** to find archived conversations and restore them individually; an open archived conversation also shows a restore button in its header. Search filters the titles of loaded conversations, with **Load more** for older entries.

Archive and restore preserve the chat's activity time and pinned state. Archiving does not stop a running task or pause its schedules, and new activity does not automatically restore it. Use the existing Delete action when you intend to remove a conversation and its files.

## Chat folders

The sidebar's chat list is a tree. **New folder** in the *Recent chats* header
creates one; drag conversations onto it, or use **Move to folder** in a chat's
**⋯** menu. A folder's own **⋯** menu holds **New subfolder**, **Move folder
to**, **Rename** and **Delete**, and folders can be dragged onto each other.
Folders nest up to five levels. The count beside a folder's name covers
everything below it, so a collapsed folder never reads as empty, and collapsing
a folder collapses its whole branch.

A filed conversation is listed inside its folder and nowhere else. Deleting a
folder deletes its subfolders but never the conversations, which return to the
main list at once. A conversation whose folder no longer exists (deleted from
another browser, say) is shown in the main list, and a folder whose parent is
gone reappears at the top level, so no branch can hide the chats inside it.

Folder names, their order and which chat is in which folder are stored per user
on the server and follow you to other browsers and devices; only which folders
are expanded is per browser. There are at most 50 folders. Filing a chat does not
count as activity, so it keeps its place in the recency order. Nothing to
configure. A folder change the server could not save is undone with a message,
and until your folders have loaded once, changes to them are refused.

The folders are in `users/<user>/ui_state.json` in the DeerFlow home. If the
server cannot read that file, the sidebar keeps the folders it already shows and
a change fails with the same message. If the file can be read but is damaged,
the sidebar shows no folders. The next change then starts a new file, keeps the
damaged one beside it as `ui_state.json.damaged-<UTC time>` and logs an error
with both paths, so you can copy the old names back by hand. The other settings
that the server saves for these pages (`runtime_settings.json`,
`SYSTEM_PROMPT.md`) are kept in the same way.

## Sub-conversations

Some extensions run work for a conversation in conversations of their own: each
`agent()` step of a
[Script workflows](../../README.md#script-workflows-bundled-extension) run is
one. The sidebar lists
these sub-conversations under the conversation they were made for, the way a
folder holds its chats. The parent row has an arrow and a count; press the arrow
to show or hide them. Groups start collapsed, so one workflow does not push your
history out of view, and a dot on a collapsed parent says that one of its hidden
sub-conversations has new activity. Opening a sub-conversation, from a link or
its URL, opens the groups that hold it. Which groups are open is remembered per
browser.

A sub-conversation sits wherever its conversation sits: pinned, in the same
folder, in the same project. If you pin it, file it in another folder or move it
to another project yourself, it stays where you put it and is listed there as a
chat of its own. Without a folder or project of its own it always follows its
conversation, so it cannot go to the main list or leave the project on its own:
**Move to folder ▸ No folder** is greyed on it with the reason beside it,
**Move to project** offers no removal, and dropping it on the main list leaves
it where it is and says so. Move the conversation instead, or file the
sub-conversation in another folder.
A group is placed by its most recent activity, so a running workflow lifts its
conversation to the top, and the newest sub-conversation comes first inside
it. Ticking a parent ticks only the parent, and a Shift-click range skips the
rows of a collapsed group, as it skips a collapsed folder.

Deleting or archiving a conversation leaves its sub-conversations alone: they
move to the main list. A sub-conversation of a conversation the lists never
show, such as a design's own conversation on the
[CAD design page](cad-design.md), stays out of the lists too, and still opens
from its URL. The **Chats** page stays a flat list.

When you open a sub-conversation, its model picker shows the model its run
used, not your default model, and the conversation remembers that model. Once
you send a message in it yourself, it keeps the model you picked there, as any
chat does; a model you chose for one turn only does not stick.

## Selecting several chats

**Select** beside **New folder** in the *Recent chats* header, or **Select** in a
chat's sidebar menu, puts a checkbox on every chat row. Click a row or its
checkbox to tick it, Shift-click (or Shift+Space on a checkbox) to tick the run
between it and the last row you toggled, in the order the sidebar shows them,
including rows in other open folders and project groups. **Select all** ticks
every chat the sidebar is showing; chats in a collapsed folder or not yet loaded
are not included. Escape, **Cancel** or **Done** leaves selection mode; Escape
typed into a text field, or one that closes a menu or dialog, does not.

The toolbar moves the ticked chats into a folder, out of their folders (**No
folder**) or into a **New folder from selection…**; archives them with one
**Undo** for the batch; deletes them after a confirmation that names the count
and up to five titles; or opens [chat clean-up](#chat-clean-up). Delete is shown
only with the `threads:delete` permission. Moving never changes the sidebar's
recency order. Each chat is a separate request: moves and archives at most four
at a time, deletes one at a time. A chat that fails stays ticked with its reason
(a chat whose run is still going cannot be deleted until it ends), the rest
proceed, and nothing is retried automatically. A finished move or archive unticks
only the chats it handled: a chat you ticked or unticked while it ran keeps that
state, and the archive's **Undo** leaves the selection alone. Deleting the open chat takes you to a new chat.

## Chat clean-up

**Clean up…** in the selection toolbar, or **Clean up all…** with nothing ticked
(the 200 most recent unarchived chats), has a model propose a title and a folder
for each conversation. Choose the model (**Server default** is the server's title
model), whether to rename, and how to file: **Don't file**, **Into my folders**
(folders you tick or name; a typed name is created only if the model used it),
or **Auto-generate folders** (1–20 new folders, default 8, reusing an existing
folder whose name matches). The setup is remembered per browser.

**Analyze** reads without writing: one model call per conversation, one at a time
on a local model and three at a time on a hosted one, plus at most one grouping
call in auto mode. The review screen lets you edit titles and folders, untick
rows, and rename or merge proposed folders; an edit that leaves nothing to apply
(a cleared title, a merge into **Don't file these**) keeps the rows on screen so
you can take it back. **Apply** then creates new folders in one write
(never past the 50-folder limit), moves chats and renames them without changing
their place in the recency order. Failed rows stay ticked under **Review again**;
nothing is retried automatically, and applying the same plan again writes
nothing.

The model sees the first two and the last visible exchange plus a compacted
conversation's summary, cut to a few hundred characters per message; with
`pii_redaction.enabled` personal data is redacted first. Each call is billed to
its conversation under **Chat clean-up**, and the grouping call is split across
the conversations it grouped. A used-up spend cap refuses only a model that has a
price. That refusal, an unknown model or a model you may not use stops the whole
pass; per-conversation failures (empty, timed out, unusable reply) are listed. With `title.enabled: false` in `config.yaml`
renaming is unavailable and filing still works. The routes are documented in
[API.md](../../backend/docs/API.md#chat-clean-up).

## Conversation files

The labelled **Files** button in a chat's header, right after the token counter,
opens the side panel on the conversation's file tree (`/mnt/user-data`). Below a
header width of about 48rem (60rem on an agent's chat page, whose header also
holds the agent badge and **New chat**) it shows only its icon, so the word never
pushes the header's last controls off the edge. **Show files** in a chat's
sidebar menu opens the chat on that tab through `?panel=files`; the parameter is
removed once the panel opens. The tab notes that this folder is deleted together
with the conversation, and lists the [shared folders](sandbox.md#shared-folders-in-writable-mounts)
the conversation created or edited.

The tree covers the agent's scratch work in `workspace/` (a cloned repository, a
virtual environment, intermediate data), your attachments in `uploads/` and the
deliverables in `outputs/`, opened one directory at a time with each file's size
and last change. Any file previews in the artifacts viewer or downloads,
including files the agent never presented, and open folders refresh every few
seconds while a run is working.

- **Read-only, and confined to the conversation.** The listing comes from
  `GET /api/threads/{thread_id}/files?path=…`, which applies the artifacts
  endpoint's owner check and path confinement: nothing outside the
  conversation's own folder is listed, and a symbolic link is shown as a link,
  never followed. Editing stays where it was, for text files in `outputs/`.
- **Large folders say they were cut.** A listing returns at most 500 entries (a
  `node_modules` folder ends with "N more not shown"), and in-flight upload and
  edit temporary files are hidden.
- **The folder has to be on the host.** With the local sandbox and in
  per-conversation container mode it is. A shared external sandbox container
  (`make sandbox-up`) keeps the workspace inside the container, where the
  explorer, like the artifacts panel, cannot see it.

## Conversation titles

A new conversation is renamed once, at the end of its first turn. The Gateway
refuses a rename while a run is in flight (which is why **Rename** does nothing
mid-answer), so the title is written once the answer exists and describes it
too; a first turn that ends by asking you a clarifying question is renamed as
well. **Settings → Conversation titles** turns this off and picks the **Title
model**: **No model call** (your first message, shortened; the shipped default),
a configured model (it reads at most 500 characters of the first question and of
the answer), or **Server default** (`title.model_name` in `config.yaml`).
`title.max_words` and `title.max_chars` bound the title, the shortened first
message included. `title.enabled: false` turns renaming off for everyone and
greys out the switch with an explanation.

**Settings → Conversation titles** is stored per account
(`GET`/`PUT /api/settings/auto-title`) and applied by the Gateway to every run
you own: other devices and browsers, IM channels, scheduled tasks, workflow and
extension child runs. A switch turned off anywhere wins over a browser that still
sends "on". The browser keeps a copy for the switch and reloads it from the
account once per workspace session; a failed save puts the switch back with an
error. The terminal UI and the embedded client do not use the Gateway and follow
`config.yaml` only. The first time an updated browser connects to an account
that has never saved the setting, it copies its own earlier choice there.

**Auto rename** in the chat header renames one conversation on demand from what
is in it now, on a model you pick per press; **Server default** uses the model
`config.yaml` names, and the choice is remembered in your account and shared with
the settings page. It reads the first two exchanges as you saw them: tool
results, hidden scaffolding and an Ultra or Democracy panel's deliberation are
left out, and a turn's answer is the final reply. With `pii_redaction.enabled`
personal data is redacted first. It spends one call, counted in the
conversation's cost under **Chat rename**, and is refused while a run is in
flight, for a model removed from `config.yaml` and for a model your role may not
use. With the switch off it still renames one conversation on request and says
so; with `title.enabled: false` it is not shown.
