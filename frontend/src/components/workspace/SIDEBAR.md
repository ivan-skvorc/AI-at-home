# Sidebar rules that break silently

Split out of [`frontend/AGENTS.md`](../../../AGENTS.md) to keep it within its
guidance budget (`scripts/check_agent_guidance.py`). Every rule here is a fork
feature (FORK.md §11, §26, §32, §35, §52, §59), and none fails a build when broken.

**No image-generation entry in the sidebar.** `workspace-header.tsx` lists
_New chat_, then Democracy, then the extension pages that ask for
`navigation.placement: "start"` (the `startEntries` slot, filled by
`PluginStartNavigation`), and never an image route. A start-placed page is the
extension's own choice, read through the generic contract, so core holds no
check for any one extension; the header itself calls no query hook, which keeps
its test free of a QueryClient. Image generation still works — the media tools are bound, `/workspace/image/new`
still renders, and asking for a picture in chat is unchanged — but the feature
is deliberately **unadvertised** (FORK.md §26), because the entry appeared on
every install including the many with no GPU behind it. Re-adding a
`SidebarMenuButton` pointing at `/workspace/image` compiles, type-checks and
renders perfectly, so the only thing standing between that and a silent revert
is `tests/unit/components/workspace/workspace-header.dom.test.tsx`, which
asserts on the link's **route** rather than its label. If you need the entry
back, change the test in the same commit so the decision is visible. The same
test pins a start-placed page right after Democracy and nowhere else, and the
_Extensions_ group dropped when no entry is left for it.

**Spend is an item of `nav-registry.ts`.** The menu under the header comes from
upstream's registry, so the fork's Spend page (FORK.md §11) is one entry in it,
between Token usage and Capability Center, plus its key in `DEFAULT_NAV_LAYOUT`
(`core/settings/nav-layout.ts`). Without the entry the page still opens by its
address and nothing fails to build. `nav-registry.test.ts` and
`workspace-nav-chat-list.dom.test.tsx` pin it.

**One sidebar chat row, everywhere.** `ThreadSidebarItem` in
`components/workspace/recent-chat-list.tsx` renders every chat row the sidebar shows —
the fork's folder-aware root list _and_ upstream's per-project groups in
`projects-section.tsx`, which imports it. Do **not** grow a second copy for one of those
lists: the row's action menu (pin, move to folder, move to project, rename, share,
export, archive, delete, select, show files) is the whole feature, and a copy that is missing an entry still
renders perfectly — the action is simply unreachable from that one list, with nothing
failing. The folder half (FORK.md §32) rides in as an optional `folderMenu` node the
caller builds, so a project group passes nothing and the submenu does not render, rather
than the row having to know which list it is in. The link is **always** `draggable`
(§32's one-drag-one-payload rule), because the same payload serves every drop target.

The two notes below moved here from `frontend/src/AGENTS.md`, whose pointer is
their entry point.

**Sidebar chat folders (FORK.md §32)** — `components/workspace/recent-chat-list.tsx`
and `chat-folder-row.tsx`, over the pure model in `core/threads/chat-folders.ts`.
Two properties in `groupThreadsByFolder` are the feature and are silent when
broken: a filed conversation appears **exactly once** (inside its folder, _not_
also at the root, and _not_ repeated in a parent when it sits in a subfolder — a
"helpful" merge that keeps it in both duplicates the whole list), and a thread
naming a folder that no longer exists falls back to the **root list** rather
than vanishing, which is what makes folder deletion safe before any metadata
cleanup lands. **Folders nest via an optional `parentId`, and the same
never-hide rule applies one level up:** `normalizeChatFolders` (mirrored by
`normalize_chat_folders` on the server) repairs a dangling parent, a cycle and
an over-depth chain by moving the folder to the **top level**, never by
dropping it — a dropped folder takes its conversations out of their folder with
no way back, and a cycle is unreachable from every root, so a renderer that
walks down from the roots loses the branch and every chat in it with no error.
Do not take `parentId` on trust anywhere. `canMoveFolderUnder` is the other
half: a folder into itself or its own descendant detaches the subtree, so the
drop target refuses the drag and the menu entry is greyed rather than hidden. A
nested row renders **inside** its parent's drop zone (which is what makes
collapse-the-branch free), so `ChatFolderRow` must `stopPropagation` on
`dragstart`/`dragover`/`drop` or the parent claims the drop and files the chat
one level too high. Branches are flattened **per partition**, after grouping,
so a branch whose parent is in another folder just renders top-level in its
own. The folder registry (id, name, order) is per-user server state
(`/api/settings/chat-folders`); membership rides on each thread's own
`deerflow_folder` metadata, so a rename is one write, not one per conversation —
do not move membership into the registry. Filing a chat must not reorder the
sidebar: the Gateway exempts a **placement-only** metadata PATCH
(`deerflow_pinned`/`deerflow_archived`/`deerflow_folder`/`deerflow_workflow`,
shape-guarded per key) from bumping `updated_at`. Sidebar rows are **always**
draggable and carry `CHAT_DND_THREAD_MIME` (`core/threads/dnd.ts`), so one drag
serves every drop target; every folder action also has a menu path because
HTML5 DnD is unreachable by keyboard. Tests:
`tests/unit/core/threads/chat-folders.test.ts`,
`tests/e2e/sidebar-chat-folders.spec.ts`.

**Multi-select (FORK.md §52)** — `components/workspace/sidebar-selection.tsx`
(store, provider, hosted dialogs) over the pure model in
`core/threads/thread-selection.ts`. Eight rules, each silent when broken:

- **The checkbox is a sibling of the link, never its parent.** It sits in the
  `<li>` beside the `Link`, absolutely positioned, and the link gets `pl-7`. On
  a row with a sub-conversation toggle the checkbox moves to `left-7` and the
  link gets `pl-12`.
  Wrapping the link breaks its drag payload (§32) and the e2e locators that
  climb from it (`thread-delete-confirm.spec`'s `xpath=..`,
  `a[data-sidebar="menu-button"]`). A selecting link carries
  `THREAD_SELECTING_ATTRIBUTE` (`data-thread-selecting`), which the mobile
  drawer's capture-phase handler skips so a tap ticks the row instead of closing
  the drawer. Use the constant on both sides; the handler closes the drawer for
  any other link whose path or query differs from the page's.
- **The store is per provider and sits above the sidebar frame**, next to
  `ThreadDeleteDialogProvider` in `workspace-sidebar.tsx`. The lists unmount
  when the sidebar collapses and virtualize past 60 rows, so a selection kept in
  a row or a list vanishes with it; the bulk-delete and clean-up dialogs are
  hosted by the provider for the same reason. A row reads its own status through
  `useSyncExternalStore`; a list that only needs to know whether selection is on
  uses `useSidebarSelectionActive`, because `useSidebarSelectionState`
  re-renders on every tick.
- **A range comes from the data order the lists render, never from the DOM.**
  Each list registers its rendered array (project groups at rank `[0, i]`, the
  folder tree depth-first then the root list at rank `[1]`, nothing under a
  collapsed folder, nor under a closed sub-conversation group) and
  `combineSelectionOrder` stacks them. Each list registers its visible rows
  only, from `flattenSidebarRows`. Most rows of a long list are not mounted, so
  a range read off the document skips them.
- **A finished bulk action unticks only what it handled** (`store.remove`).
  The checkboxes stay live while a move runs, and the archive toast's Undo
  settles through the same mutation, so replacing the selection with the
  failures would drop ticks the user made meanwhile.
- **`notifyThreadsDeleted` fires once per user action**, with every deleted id
  including Side Chat ids, and not at all when nothing was deleted. Bulk delete
  calls it once for the batch and must not loop over `useDeleteThread`, which
  notifies on each call; the folder ledger's deletion offer (§54) keys on it.
- **A folder edit is a change, never a finished list.** The Gateway replaces the
  whole list on a write, so a write that starts from an incomplete list deletes
  folders. Every edit in `core/threads/use-chat-folders.ts` runs under
  `scope: {id: CHAT_FOLDERS_MUTATION_SCOPE}`, one at a time, and applies its
  change to a list read just before the write; any other writer does the same.
  A read that fails throws, so it never becomes an empty list, and edits are
  refused with a message until a list has loaded once.
- **The query cache holds the server's list only.** Unsaved edits are laid on
  top of it for the screen (`useMutationState`), so a failed save undoes itself.
  Writing an optimistic list into the cache brings the unsaved folder back.
- **What depends on a folder edit waits for `onSaved`.** Filing chats into a new
  folder, or clearing them out of a deleted one, before the save lands takes
  them out of their folder for an edit that may fail.

Tests: `tests/unit/core/threads/thread-selection.test.ts`,
`tests/unit/core/threads/bulk-thread-actions.dom.test.tsx`,
`tests/unit/core/threads/use-chat-folders.dom.test.tsx`,
`tests/unit/components/workspace/sidebar-selection.dom.test.tsx`,
`tests/e2e/sidebar-multi-select.spec.ts`.

**Sub-conversations (FORK.md §59)** — the threads an extension created for a
conversation (Script workflows' `agent()` steps, say) list under it, over the
pure model in `core/threads/thread-children.ts`. Seven rules, each silent when
broken:

- **Only an extension's link nests.** A thread nests when its origin kind is
  `extension` and `metadata.deerflow_parent_thread_id` names another loaded
  thread. The link is server-owned, so a client cannot nest one chat under
  another. A self link, a cycle or a missing parent leaves the thread
  top-level, never hidden.
- **Never hide a conversation, with one exception.** A child of a deleted,
  archived or unknown parent renders top-level. Only a child of a conversation
  the lists hide on purpose (unlisted, a Side Chat, a hidden edit version) is
  hidden with it, so a design thread's workflow steps do not pour into the
  sidebar as orphans. `filterThreadSearchResults` drops those within one
  response; `useSidebarThreadList` looks up to 20 parents no loaded page holds
  and sorts each with `listingOfFetchedParent`. Deleting or archiving a parent
  does not touch its children.
- **A child inherits its parent's placement unless it has its own.** It follows
  the parent's effective pin, folder and project; a placement of its own that
  differs keeps it top-level there. Each conversation still appears exactly
  once, and the inheritance is computed, never written, so no metadata key
  joins the placement-only PATCH exemption. Having no folder or project of its
  own is how a child follows, so it cannot reach the root list or "no project"
  by itself: the menus and moves read the effective placement, grey those
  targets with a hint, and report a drop on the root list instead of
  accepting one that writes nothing.
- **Children are rows of the one list.** `flattenSidebarRows` returns the
  visible rows only, flattened into the same `VirtualThreadList`. A nested
  virtualizer would break the scroll margin below and the selection order
  above.
- **The 200-row cap counts top-level rows** (`buildThreadListModel`): every
  loaded child of a shown parent passes, and a fresh child brings its older
  parent into the window.
- **One expanded store, collapsed by default.** `use-expanded-parents.ts` is a
  module-level store shared by the root list and the project groups, because
  the lists unmount with the sidebar. It is per browser
  (`deerflow.sidebar.expanded-parents`, the 200 most recently opened). Opening
  a child writes its chain of parents into the store, as a file explorer
  reveals the open file; a set forced at render time would make the chevron do
  nothing while a child is open.
- **The toggle is a sibling of the link**, before it in the `<li>`, like the
  checkbox, so the link's drag payload and the e2e locators that climb from it
  keep working.

Tests: `tests/unit/core/threads/thread-children.test.ts`,
`tests/unit/core/threads/thread-list-model.test.ts`,
`tests/unit/core/threads/thread-search-query.test.ts`,
`tests/unit/components/workspace/recent-chat-list.dom.test.tsx`,
`tests/unit/components/workspace/sidebar-selection.dom.test.tsx`,
`tests/e2e/sidebar-extension-children.spec.ts`.

**The sidebar's chat lists virtualize inside a scroll container they do not own
(FORK.md §35).** Past 60 rows `VirtualThreadList` mounts a window, but the
scrolling ancestor is the sidebar's single `[data-sidebar="content"]` — shared
with the nav list, the channels list and every open folder — so each list has
to hand the virtualizer its own offset into it (`scrollMargin`). Measuring that
once is the bug that hid the middle of a long history: a stale offset picks the
wrong rows while positioning them correctly, so the band the reader is looking
at is simply empty and nothing errors. `useThreadListScrollMargin` re-measures
from three signals that fail in different directions — every render (an opening
folder), a ResizeObserver/MutationObserver pair over the container's sections (a
sibling settling on a cold load, which re-renders _it_, not this list), and a
passive scroll listener as the backstop. Do not reduce them to one, and do not
give the layout effect a dependency list. Tests:
`tests/unit/components/workspace/thread-list-scroll-margin.dom.test.tsx`,
`tests/e2e/sidebar-long-chat-list.spec.ts`.
