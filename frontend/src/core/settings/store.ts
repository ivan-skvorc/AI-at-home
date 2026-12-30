import { getReasoningCapabilities } from "@/core/models/reasoning";
import type { Model } from "@/core/models/types";

import {
  DEFAULT_LOCAL_SETTINGS,
  LOCAL_SETTINGS_KEY,
  THREAD_CONTEXT_KEY_PREFIX,
  THREAD_EFFORT_KEY_PREFIX,
  applyThreadContextOverride,
  getLocalSettings,
  getThreadContextOverride,
  pickThreadScopedContext,
  safeLocalStorage,
  saveLocalSettings,
  saveNavLayoutCookie,
  saveThreadContextOverride,
  type LocalSettings,
  type ThreadContextOverride,
} from "./local";
import type { Preferences } from "./preferences-sync";

type Listener = () => void;

export type LocalSettingsSetter = <K extends keyof LocalSettings>(
  key: K,
  value: Partial<LocalSettings[K]>,
) => void;

// Stable empty override reused for SSR / never-touched threads so
// useSyncExternalStore does not see a fresh reference on every render.
export const EMPTY_THREAD_CONTEXT: ThreadContextOverride = Object.freeze({});

const listeners = new Set<Listener>();
// Cached per-thread workflow-selection overrides. The stored object reference is
// only replaced when that thread's override actually changes, so a change to one
// thread never re-renders another thread's `useThreadSettings` subscriber.
const threadContextOverrides = new Map<string, ThreadContextOverride>();
// What the model list made of each thread's selection (a removed model's
// replacement, a mode the model cannot run), in memory only. Fork: per thread,
// because several chats stay mounted at once (FORK.md §9). In one shared slot
// two chats on different models would repair each other's mode forever.
const threadResolvedContexts = new Map<string, ThreadContextOverride>();
const threadEfforts = new Map<string, string | undefined>();

// Persist and sync only baseSettings. The active model can temporarily
// constrain the mode and effort in the snapshot used to submit a run.
let baseSettings: LocalSettings = DEFAULT_LOCAL_SETTINGS;
let resolvedSettings: LocalSettings | undefined;
let baseSettingsLoaded = false;
let storageListenerRegistered = false;
let preferenceEdit:
  | ((before: LocalSettings, after: LocalSettings) => void)
  | undefined;

/** Activate only after the workspace has identified the account. */
export function activatePreferences(
  initial: Preferences,
  edit: (before: LocalSettings, after: LocalSettings) => void,
) {
  ensureBaseSettingsLoaded();
  preferenceEdit = edit;
  const apply = (value: Preferences) => {
    if (preferenceEdit !== edit) return;
    clearResolvedContexts();
    baseSettings = {
      ...baseSettings,
      notification: { enabled: value.notification_enabled ?? true },
      context: {
        ...baseSettings.context,
        model_name: value.model_name ?? undefined,
        mode: value.mode ?? undefined,
        reasoning_effort: value.reasoning_effort ?? undefined,
      },
    };
    emitChange();
  };
  apply(initial);
  return {
    apply,
    stop: () => {
      if (preferenceEdit === edit) {
        preferenceEdit = undefined;
        baseSettings = getLocalSettings();
        clearResolvedContexts();
        emitChange();
      }
    },
  };
}

/** The saved preferences changed, so every chat resolves its selection again. */
function clearResolvedContexts() {
  resolvedSettings = undefined;
  threadResolvedContexts.clear();
}

function emitChange() {
  for (const listener of listeners) {
    listener();
  }
}

function persistLocalOnlySettings() {
  if (!preferenceEdit) {
    saveLocalSettings(baseSettings);
    return;
  }
  // Account preferences never leak back into the legacy shared-origin key.
  const legacy = getLocalSettings();
  saveLocalSettings({
    ...baseSettings,
    notification: legacy.notification,
    context: {
      ...baseSettings.context,
      model_name: legacy.context.model_name,
      mode: legacy.context.mode,
      reasoning_effort: legacy.context.reasoning_effort,
    },
  });
}

function ensureBaseSettingsLoaded() {
  if (baseSettingsLoaded || typeof window === "undefined") {
    return;
  }

  baseSettings = getLocalSettings();
  baseSettingsLoaded = true;
}

function ensureStorageListenerRegistered() {
  if (storageListenerRegistered || typeof window === "undefined") {
    return;
  }

  window.addEventListener("storage", handleStorage);
  storageListenerRegistered = true;
}

function mergeSettingsSection<K extends keyof LocalSettings>(
  settings: LocalSettings,
  key: K,
  value: Partial<LocalSettings[K]>,
): LocalSettings {
  const current = settings[key];
  if (
    current !== null &&
    typeof current === "object" &&
    value !== null &&
    typeof value === "object"
  ) {
    return {
      ...settings,
      [key]: {
        ...current,
        ...value,
      },
    } as LocalSettings;
  }
  return {
    ...settings,
    [key]: value,
  };
}

function readSharedSettings(): LocalSettings {
  const local = getLocalSettings();
  clearResolvedContexts();
  if (!preferenceEdit) return local;
  // Device-local fields still follow other tabs, including key removal and
  // storage.clear(). The legacy key must never replace account preferences.
  return {
    ...local,
    notification: baseSettings.notification,
    context: {
      ...local.context,
      model_name: baseSettings.context.model_name,
      mode: baseSettings.context.mode,
      reasoning_effort: baseSettings.context.reasoning_effort,
    },
  };
}

function handleStorage(event: StorageEvent) {
  if (event.storageArea && event.storageArea !== localStorage) {
    return;
  }

  ensureBaseSettingsLoaded();

  if (event.key === null) {
    baseSettings = readSharedSettings();
    saveNavLayoutCookie(baseSettings.navLayout);
    threadContextOverrides.clear();
    threadEfforts.clear();
    emitChange();
    return;
  }

  if (event.key === LOCAL_SETTINGS_KEY) {
    baseSettings = readSharedSettings();
    saveNavLayoutCookie(baseSettings.navLayout);
    emitChange();
    return;
  }

  if (event.key.startsWith(THREAD_EFFORT_KEY_PREFIX)) {
    threadEfforts.delete(event.key.slice(THREAD_EFFORT_KEY_PREFIX.length));
    emitChange();
    return;
  }
  if (!event.key.startsWith(THREAD_CONTEXT_KEY_PREFIX)) {
    return;
  }

  const threadId = event.key.slice(THREAD_CONTEXT_KEY_PREFIX.length);
  setThreadContext(threadId, getThreadContextOverride(threadId));
  emitChange();
}

export function subscribe(listener: Listener): () => void {
  ensureBaseSettingsLoaded();
  ensureStorageListenerRegistered();
  // Write the cookie on first mount so a layout saved before the cookie
  // existed still reaches the server on the next load.
  saveNavLayoutCookie(baseSettings.navLayout);
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

export function getBaseSettingsSnapshot(): LocalSettings {
  ensureBaseSettingsLoaded();
  return resolvedSettings ?? baseSettings;
}

/** The active account or browser preferences before model-specific limits. */
export function getSavedContextSnapshot(): LocalSettings["context"] {
  ensureBaseSettingsLoaded();
  return baseSettings.context;
}

/**
 * The base without any chat's resolved fallback: what `useThreadSettings`
 * layers a thread's own override and its own resolution over.
 */
export function getSavedSettingsSnapshot(): LocalSettings {
  ensureBaseSettingsLoaded();
  return baseSettings;
}

export function getThreadContextSnapshot(
  threadId: string,
): ThreadContextOverride {
  ensureBaseSettingsLoaded();

  if (!threadContextOverrides.has(threadId)) {
    threadContextOverrides.set(threadId, getThreadContextOverride(threadId));
  }

  return threadContextOverrides.get(threadId) ?? EMPTY_THREAD_CONTEXT;
}

/** This chat's resolved values that differ from its choices, if any. */
export function getThreadResolvedSnapshot(
  threadId: string,
): ThreadContextOverride {
  return threadResolvedContexts.get(threadId) ?? EMPTY_THREAD_CONTEXT;
}

/** A thread's settings outside React, composed as `useThreadSettings` does. */
export function getThreadSettingsSnapshot(threadId: string): LocalSettings {
  return applyThreadContextOverride(
    applyThreadContextOverride(
      getSavedSettingsSnapshot(),
      getThreadContextSnapshot(threadId),
    ),
    getThreadResolvedSnapshot(threadId),
  );
}

/** The model this conversation has explicitly pinned, if any. */
export function getThreadModelSnapshot(threadId: string): string | undefined {
  return getThreadContextSnapshot(threadId).model_name;
}

/**
 * Replace a thread's override. A key that changed is a newer answer than the
 * one the model list resolved for it, so its resolved value goes with it.
 */
function setThreadContext(threadId: string, next: ThreadContextOverride) {
  const previous = threadContextOverrides.get(threadId) ?? EMPTY_THREAD_CONTEXT;
  threadContextOverrides.set(threadId, next);
  const resolved = threadResolvedContexts.get(threadId);
  if (!resolved) return;
  const kept = Object.fromEntries(
    Object.entries(resolved).filter(
      ([key]) =>
        previous[key as keyof ThreadContextOverride] ===
        next[key as keyof ThreadContextOverride],
    ),
  ) as ThreadContextOverride;
  setThreadResolved(threadId, kept);
}

function setThreadResolved(threadId: string, resolved: ThreadContextOverride) {
  if (Object.keys(resolved).length === 0) {
    threadResolvedContexts.delete(threadId);
  } else {
    threadResolvedContexts.set(threadId, resolved);
  }
}

type ThreadEffortChoice = { effort: string; modelName?: string };

function readThreadEffortChoice(
  threadId: string,
): ThreadEffortChoice | undefined {
  const value = threadEfforts.has(threadId)
    ? threadEfforts.get(threadId)
    : safeLocalStorage.getItem(THREAD_EFFORT_KEY_PREFIX + threadId);
  if (!value) return undefined;
  // Older clients stored the effort alone. Only a saved thread model can
  // identify its owner when returning from another chat.
  if (!value.startsWith("{"))
    return { effort: value, modelName: getThreadModelSnapshot(threadId) };
  try {
    const choice = JSON.parse(value) as Partial<ThreadEffortChoice>;
    if (
      typeof choice.effort === "string" &&
      typeof choice.modelName === "string"
    ) {
      return { effort: choice.effort, modelName: choice.modelName };
    }
  } catch {
    // Ignore a malformed browser entry.
  }
  return undefined;
}

export function getThreadEffortOverride(
  threadId?: string | null,
): string | undefined {
  return threadId ? readThreadEffortChoice(threadId)?.effort : undefined;
}

function rememberThreadEffortChoice(
  threadId: string,
  effort: string | undefined,
  modelName?: string,
) {
  const key = THREAD_EFFORT_KEY_PREFIX + threadId;
  const value =
    effort && modelName ? JSON.stringify({ effort, modelName }) : effort;
  const saved =
    value === undefined
      ? safeLocalStorage.removeItem(key)
      : safeLocalStorage.setItem(key, value);
  if (saved) threadEfforts.delete(threadId);
  else threadEfforts.set(threadId, value);
}

/** The shared context may still describe the chat we just left. */
export function reconcileThreadEffort(threadId: string, model: Model) {
  const choice = readThreadEffortChoice(threadId);
  if (!choice) return;
  const { effort, modelName } = choice;
  const options = getReasoningCapabilities(model).effort;
  const supported =
    options &&
    (options.values.includes(effort) || Object.hasOwn(options.aliases, effort));
  if ((modelName && modelName !== model.name) || !supported) {
    rememberThreadEffortChoice(threadId, undefined);
    emitChange();
  } else if (!modelName) {
    rememberThreadEffortChoice(threadId, effort, model.name);
  }
}

const applySettingsEdit: LocalSettingsSetter = (key, value) => {
  ensureBaseSettingsLoaded();
  ensureStorageListenerRegistered();

  const previous = baseSettings;
  baseSettings = mergeSettingsSection(baseSettings, key, value);
  if (resolvedSettings) {
    resolvedSettings = mergeSettingsSection(resolvedSettings, key, value);
  }
  // Each chat still on the default resolves the edited fields again.
  if (key === "context") threadResolvedContexts.clear();
  persistLocalOnlySettings();
  preferenceEdit?.(previous, baseSettings);
};

export const updateLocalSettings: LocalSettingsSetter = (key, value) => {
  applySettingsEdit(key, value);
  emitChange();
};

/** Explicit conversation-only selection; never edits account/base preferences. */
export function selectThreadModel(threadId: string, modelName: string) {
  ensureBaseSettingsLoaded();
  ensureStorageListenerRegistered();
  // Fork: the conversation's model lives in its per-thread context override
  // (FORK.md §36), not upstream's separate per-thread model key, so the choice
  // merges into the same record the composer's picker writes.
  const nextOverride: ThreadContextOverride = {
    ...getThreadContextSnapshot(threadId),
    model_name: modelName,
  };
  if (!saveThreadContextOverride(threadId, nextOverride)) {
    throw new Error("Unable to save the conversation model in this browser.");
  }
  rememberThreadEffortChoice(threadId, undefined);
  setThreadContext(threadId, nextOverride);
  emitChange();
}

export function updateThreadSettings<K extends keyof LocalSettings>(
  threadId: string,
  key: K,
  value: Partial<LocalSettings[K]>,
) {
  if (key !== "context") {
    // Anything outside `context` is a global setting that happens to have been
    // edited from a thread page, so it follows the same account-preference path
    // as `updateLocalSettings`.
    applySettingsEdit(key, value);
    emitChange();
    return;
  }

  ensureBaseSettingsLoaded();
  ensureStorageListenerRegistered();
  const edit = value as Partial<LocalSettings["context"]>;
  if ("mode" in edit || "model_name" in edit) {
    rememberThreadEffortChoice(threadId, undefined);
  } else if ("reasoning_effort" in edit) {
    // Capture the active model when the user picks the effort. An automatic
    // model must not become a saved conversation or account preference.
    rememberThreadEffortChoice(
      threadId,
      edit.reasoning_effort,
      getThreadModelSnapshot(threadId) ??
        getThreadResolvedSnapshot(threadId).model_name ??
        getBaseSettingsSnapshot().context.model_name,
    );
  }

  // Fork: workflow selection is per conversation. Merge the change into THIS
  // thread's own override and never touch the shared global base settings, so
  // changing the model/mode in one open chat cannot flip another open chat's
  // selection (same tab or, via the `storage` event, another tab). That is
  // also why it never calls `preferenceEdit`: every key in
  // THREAD_SCOPED_CONTEXT_KEYS is a per-conversation choice, so uploading it
  // as an account preference would make one chat's model the default for all
  // of them — on every device.
  const nextOverride: ThreadContextOverride = {
    ...getThreadContextSnapshot(threadId),
    ...pickThreadScopedContext(edit),
  };
  setThreadContext(threadId, nextOverride);
  saveThreadContextOverride(threadId, nextOverride);
  emitChange();
}

/**
 * Hold values in a conversation's override for this tab only, without writing
 * them to browser storage.
 *
 * A new chat's Settings default (the deviation monitor) waits here until the
 * chat is sent (`promoteThreadContext` saves it under the real thread id) or
 * the user changes a choice in it (`updateThreadSettings` saves the whole
 * override then). Written to storage straight away, every new chat opened and
 * left without a message would leave a record behind for good: a draft's id
 * is new on every visit.
 */
export function seedThreadContext(
  threadId: string,
  value: Partial<LocalSettings["context"]>,
) {
  ensureBaseSettingsLoaded();
  ensureStorageListenerRegistered();
  setThreadContext(threadId, {
    ...getThreadContextSnapshot(threadId),
    ...pickThreadScopedContext(value),
  });
  emitChange();
}

/**
 * Hold a selection in a scope's override for this tab only: what this browser
 * stores for the scope, under `value`. It replaces an earlier hold rather than
 * merging onto it, so a key the earlier hold set and `value` does not (a
 * subagent model, say) is gone, and it never sets a key to `undefined`, which
 * `applyThreadContextOverride` would spread over the account default.
 *
 * A plugin page's `initial` selection waits here: the first explicit choice
 * (`updateThreadSettings`) saves it with that choice. `seedThreadContext`
 * merges onto the tab's override instead, which keeps an earlier seed's keys.
 */
export function holdThreadContext(
  threadId: string,
  value: Partial<LocalSettings["context"]>,
) {
  ensureBaseSettingsLoaded();
  ensureStorageListenerRegistered();
  const held = Object.fromEntries(
    Object.entries(pickThreadScopedContext(value)).filter(
      ([, entry]) => entry !== undefined,
    ),
  ) as ThreadContextOverride;
  setThreadContext(threadId, {
    ...getThreadContextOverride(threadId),
    ...held,
  });
  emitChange();
}

/**
 * Save a conversation's override under the thread id the backend gave it.
 *
 * Reads this tab's override rather than storage, so a value held by
 * `seedThreadContext` is saved too; a thread created under its draft id is
 * saved in place.
 */
export function promoteThreadContext(draftThreadId: string, threadId: string) {
  if (!draftThreadId || !threadId) {
    return;
  }
  const override = getThreadContextSnapshot(draftThreadId);
  saveThreadContextOverride(threadId, override);
  if (draftThreadId === threadId) return;
  const effort = readThreadEffortChoice(draftThreadId);
  if (effort) {
    rememberThreadEffortChoice(threadId, effort.effort, effort.modelName);
  }
  if (threadContextOverrides.get(threadId) !== override) {
    setThreadContext(threadId, override);
    // The chat keeps the values it is showing until its composer resolves the
    // selection under the new id.
    setThreadResolved(threadId, getThreadResolvedSnapshot(draftThreadId));
    emitChange();
  }
}

/**
 * A resolved fallback is run context, never a saved model choice: not an
 * account edit, not a browser default, and not this conversation's own
 * selection either.
 *
 * It lands in this thread's resolved layer and in the snapshot the workspace
 * shows (`getBaseSettingsSnapshot`), both in memory, so anything better known
 * later still wins: the account preference when a slow GET arrives, or the
 * workflow the conversation recorded on another device (`deerflow_workflow`),
 * which `applyWorkflow` only adopts while the chat has no override of its own.
 */
export function resolveThreadContext(
  threadId: string,
  context: Partial<LocalSettings["context"]>,
) {
  ensureBaseSettingsLoaded();
  ensureStorageListenerRegistered();
  let override = getThreadContextSnapshot(threadId);
  // A catalog fallback can replace a retired override for this render. Drop
  // the retired override so a later account response can still take precedence.
  if (
    override.model_name &&
    "model_name" in context &&
    override.model_name !== context.model_name
  ) {
    override = { ...override };
    delete override.model_name;
    threadContextOverrides.set(threadId, override);
    // From the stored record, not this tab's copy: a new chat's held deviation
    // monitor default (`seedThreadContext`) is not a choice to save here.
    const stored = { ...getThreadContextOverride(threadId) };
    delete stored.model_name;
    saveThreadContextOverride(threadId, stored);
  }

  const shared: Partial<LocalSettings["context"]> = { ...context };
  const resolved: ThreadContextOverride = {};
  for (const [key, value] of Object.entries(pickThreadScopedContext(context))) {
    const field = key as keyof ThreadContextOverride;
    const chosen = Object.hasOwn(override, field);
    // A chat's own choices (an offline switch, a Democracy roster) must not
    // reach every other chat. The deviation monitor has no app-wide default in
    // `context` at all: in the shared snapshot it would switch the monitor on
    // for every chat in this tab that has none of its own.
    if (chosen || field === "deviation_monitor") delete shared[field];
    if (field === "deviation_monitor") continue;
    const current = chosen ? override[field] : baseSettings.context[field];
    if (current !== value) Object.assign(resolved, { [field]: value });
  }
  setThreadResolved(threadId, resolved);
  resolvedSettings = mergeSettingsSection(baseSettings, "context", shared);
  emitChange();
}
