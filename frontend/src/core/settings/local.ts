import type { ReasoningEffortValue } from "@/core/models/reasoning";

import type { TokenUsageInlineMode } from "../messages/usage-model";
import {
  DEFAULT_MODEL_PICKER_PREFS,
  type ModelPickerPrefs,
} from "../models/sorting";
import type { AgentThreadContext } from "../threads";
import {
  DEFAULT_DEVIATION_MONITOR_DEFAULTS,
  normalizeDeviationMonitorDefaults,
  type DeviationMonitorChatSetting,
  type DeviationMonitorDefaults,
} from "../threads/deviation-monitor";
import {
  DEFAULT_ULTRACODE_LIMITS,
  normalizeUltracodeLimits,
  type UltracodeLimits,
} from "../threads/ultracode";

import {
  NAV_LAYOUT_COOKIE,
  createDefaultNavLayout,
  encodeNavLayoutCookie,
  parseNavLayout,
  type NavLayout,
} from "./nav-layout";

export const DEFAULT_LOCAL_SETTINGS: LocalSettings = {
  notification: {
    enabled: true,
  },
  // Decorative animations (landing background, subagent "flashing lights",
  // aurora/wave shimmer) are reduced by default to keep the UI calm and cheap on
  // GPU/CPU; users who prefer the full motion can turn the toggle off from
  // Settings → Appearance. The system `prefers-reduced-motion` preference is
  // honored independently of this flag (it can only add reduction, never
  // override an explicit opt-in to motion).
  appearance: {
    reduceAnimations: true,
  },
  projectsDisplayMode: "flat",
  navLayout: createDefaultNavLayout(),
  tokenUsage: {
    headerTotal: true,
    inlineMode: "per_turn",
  },
  // Follow-up suggestions default OFF to avoid the extra per-turn LLM call
  // (and its cost). Users opt in from Settings → Suggestions and can pick which
  // model generates them (undefined = follow the workflow's selected model).
  suggestions: {
    enabled: false,
    modelName: undefined,
  },
  // Automatic conversation renaming after the first exchange. ON by default, so
  // a fresh install behaves as it did before the switch existed; `modelName`
  // undefined means "whatever config.yaml -> title.model_name says" (null there
  // = the free local fallback title, which is the shipped default).
  autoTitle: {
    enabled: true,
    modelName: undefined,
  },
  // Long-term memory defaults OFF on a fresh install so the agent does not learn
  // from / inject conversation context until the user explicitly opts in from
  // Settings → Memory. When off, the per-run `memory_enabled` flag is sent to the
  // backend which skips memory injection, extraction, and memory tools for that
  // run (the operator master switch `memory.enabled` in config.yaml still gates
  // availability on top of this per-user preference).
  memory: {
    enabled: false,
  },
  // The sidebar's chat clean-up dialog remembers its last setup here, per
  // browser: the model (`undefined` = the operator's title model), whether to
  // rename, how to file, and the cap on new folders in auto mode. Nothing here
  // is sent with a run; the dialog reads it through `readCleanupPreferences`,
  // which repairs a stale or hand-edited value.
  chatCleanup: {
    modelName: undefined,
    rename: true,
    folderMode: "auto",
    maxNewFolders: 8,
  },
  // Double Plus Ultracode's limits (Settings → Subagents). The Script
  // workflows extension clamps each to the operator's limits.
  ultracode: DEFAULT_ULTRACODE_LIMITS,
  // Settings → Deviation monitor: what a *new* chat starts with. Off, so a
  // fresh install monitors nothing; the per-chat choice itself is a
  // THREAD_SCOPED_CONTEXT_KEYS entry (`deviation_monitor`), never stored here.
  deviationMonitor: DEFAULT_DEVIATION_MONITOR_DEFAULTS,
  // Per-browser model-picker preference (sort key/direction + group-by-provider
  // toggle). Defaults to config order, ungrouped, so the picker looks unchanged
  // until the user opts into sorting/grouping.
  modelPicker: DEFAULT_MODEL_PICKER_PREFS,
  context: {
    model_name: undefined,
    mode: undefined,
    reasoning_effort: undefined,
    // The internet is ON by default — this is an opt-out, not an opt-in, so a
    // fresh install behaves exactly as it did before the switch existed. It is
    // stored per conversation (see THREAD_SCOPED_CONTEXT_KEYS): taking one chat
    // offline must not silently unplug every other open chat.
    internet_enabled: true,
  },
};

export const LOCAL_SETTINGS_KEY = "deerflow.local-settings";
// Per-conversation workflow selection (model, subagent model, mode, reasoning
// effort) is persisted per thread under this prefix so concurrent conversations
// stay independent: selecting a model in one open chat must never change the
// model selected in another. This is deliberately NOT stored in the shared
// `deerflow.local-settings` blob, which every thread reads — writing the model
// there is exactly what used to leak a selection across chats (and across tabs
// via the `storage` event).
export const THREAD_CONTEXT_KEY_PREFIX = "deerflow.thread-context.";
// Legacy key that stored only the model name per thread. Read once for
// migration so a user's currently-pinned model survives the upgrade; never
// written to anymore.
const LEGACY_THREAD_MODEL_KEY_PREFIX = "deerflow.thread-model.";
// An effort the user picked by itself, apart from the one a mode implies. A
// custom agent's own effort gives way to the first and beats the second.
export const THREAD_EFFORT_KEY_PREFIX = "deerflow.thread-reasoning-effort.";

// The context fields that are scoped per conversation. Everything else in
// `context` (e.g. `agent_name`, which is fixed by the route) stays out of the
// per-thread override.
export const THREAD_SCOPED_CONTEXT_KEYS = [
  "model_name",
  "subagent_model_name",
  // The Democracy panel is per conversation, like the model it runs on: two open
  // panels must not overwrite each other's rosters.
  "democracy_participants",
  "democracy_grading",
  "mode",
  "reasoning_effort",
  // The internet switch is per conversation for the same reason the model is:
  // an offline chat and a browsing chat are two different workflows the user is
  // running side by side.
  "internet_enabled",
  // Upstream's Ask/Auto/Full tool permission control. Per conversation, so
  // "Full" in one chat never grants unattended execution in another, and
  // because the per-thread setter drops any context key not listed here.
  "tool_approval_mode",
  // The deviation monitor (fork feature): on, its model and its cadence, per
  // conversation. Off by default — absent from DEFAULT_LOCAL_SETTINGS.context —
  // so a chat that never turned it on is never monitored. Sent by
  // `buildRunContext` only as the strict contract object.
  "deviation_monitor",
] as const;

export type ThreadContextOverride = Partial<
  Pick<LocalSettings["context"], (typeof THREAD_SCOPED_CONTEXT_KEYS)[number]>
>;

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

/**
 * Best-effort localStorage facade.
 *
 * Safari private mode, Firefox strict containers, some embedded WebViews, and
 * quotas already filled by sibling tabs throw ``SecurityError`` or
 * ``QuotaExceededError`` from ``getItem``/``setItem``. Without a guard those
 * exceptions bubble into React render handlers and break the composer /
 * settings panel. This wrapper traps every storage exception so callers can
 * always fall back to a sane default.
 */
export const safeLocalStorage = {
  getItem(key: string): string | null {
    if (!isBrowser()) return null;
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string): boolean {
    if (!isBrowser()) return false;
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  },
  removeItem(key: string): boolean {
    if (!isBrowser()) return false;
    try {
      window.localStorage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  },
};

export interface LocalSettings {
  notification: {
    enabled: boolean;
  };
  appearance: {
    // When true, decorative/continuous animations are suppressed to reduce
    // GPU/CPU overhead and visual noise. This is combined (logical OR) with the
    // system `prefers-reduced-motion` media query at read time.
    reduceAnimations: boolean;
  };
  projectsDisplayMode: "flat" | "grouped";
  navLayout: NavLayout;
  tokenUsage: {
    headerTotal: boolean;
    inlineMode: TokenUsageInlineMode;
  };
  suggestions: {
    // Whether the follow-up suggestion chips are generated after each answer.
    enabled: boolean;
    // Model that generates the suggestions; undefined = follow the workflow's
    // selected model (the thread's current lead model).
    modelName?: string | undefined;
  };
  autoTitle: {
    // Whether a conversation is renamed automatically after its first exchange.
    // Sent to the backend as the per-run `auto_title_enabled` flag; `false`
    // stops the run from writing a title. Combined (logical AND) with the
    // operator master switch `title.enabled` in config.yaml.
    enabled: boolean;
    // Which model writes the title. `undefined` = follow the operator's
    // `title.model_name`; `""` = rename without a model call (truncate the
    // first message); a name = that model. The three states are distinct on
    // purpose — see FORK.md §33.
    modelName?: string | undefined;
  };
  memory: {
    // Whether long-term memory is used for this user. Sent to the backend as the
    // per-run `memory_enabled` flag; when false the backend skips memory
    // injection/extraction/tools for the run. Combined (logical AND) with the
    // operator master switch `memory.enabled` in config.yaml.
    enabled: boolean;
  };
  // Chat clean-up (fork feature): the dialog's last setup, per browser.
  chatCleanup: {
    // `undefined` = the operator's `title.model_name`, then the default model.
    modelName?: string | undefined;
    rename: boolean;
    // "none" = don't file; "targets" = into folders the user picks or names;
    // "auto" = the model proposes folders, reusing existing ones that fit.
    folderMode: "none" | "targets" | "auto";
    // Auto mode's cap on new folders (1-20; the Gateway enforces the range).
    maxNewFolders: number;
  };
  // Double Plus Ultracode limits (fork feature, FORK.md §44, §46): most agents
  // one workflow may start, how many at once, and its wall time in minutes.
  // Sent with each run in that mode.
  ultracode: UltracodeLimits;
  // Deviation monitor defaults for new chats (fork feature), per browser.
  deviationMonitor: DeviationMonitorDefaults;
  // How the model dropdown orders/groups its entries (fork feature). Per browser,
  // shared across threads. See `core/models/sorting.ts`.
  modelPicker: ModelPickerPrefs;
  context: Omit<
    AgentThreadContext,
    | "thread_id"
    | "is_plan_mode"
    | "thinking_enabled"
    | "subagent_enabled"
    | "subagent_model_name"
    | "model_name"
    | "reasoning_effort"
    | "memory_enabled"
    | "deviation_monitor"
  > & {
    model_name?: string | undefined;
    subagent_model_name?: string | undefined;
    tool_approval_mode?: "ask" | "auto" | "full";
    mode:
      | "flash"
      | "thinking"
      | "pro"
      | "ultra"
      | "democracy"
      | "ultracode"
      | "double_ultracode"
      | undefined;
    reasoning_effort?: ReasoningEffortValue;
    // Per-conversation internet switch (fork feature, FORK.md §27). Sent to the
    // backend in the run context; `false` strips every internet-reaching tool
    // from the run.
    internet_enabled?: boolean;
    // The chat's deviation monitor choice as stored, off included (it keeps the
    // last model and cadence for the dialog). The run carries only the strict
    // `AgentThreadContext["deviation_monitor"]` built from it.
    deviation_monitor?: DeviationMonitorChatSetting;
  };
}

export function mergeLocalSettings(
  settings?: Partial<LocalSettings>,
): LocalSettings {
  return {
    ...DEFAULT_LOCAL_SETTINGS,
    context: {
      ...DEFAULT_LOCAL_SETTINGS.context,
      ...settings?.context,
    },
    tokenUsage: {
      ...DEFAULT_LOCAL_SETTINGS.tokenUsage,
      ...settings?.tokenUsage,
    },
    suggestions: {
      ...DEFAULT_LOCAL_SETTINGS.suggestions,
      ...settings?.suggestions,
    },
    autoTitle: {
      ...DEFAULT_LOCAL_SETTINGS.autoTitle,
      ...settings?.autoTitle,
    },
    memory: {
      ...DEFAULT_LOCAL_SETTINGS.memory,
      ...settings?.memory,
    },
    chatCleanup: {
      ...DEFAULT_LOCAL_SETTINGS.chatCleanup,
      ...settings?.chatCleanup,
    },
    // Normalized from the stored value alone: it fills each missing field, and
    // it must see whether `maxMinutes` was stored to upgrade old defaults.
    ultracode: normalizeUltracodeLimits(settings?.ultracode),
    // Repaired as a whole: a hand-edited cadence must not reach a new chat.
    deviationMonitor: normalizeDeviationMonitorDefaults(
      settings?.deviationMonitor,
    ),
    modelPicker: {
      ...DEFAULT_LOCAL_SETTINGS.modelPicker,
      ...settings?.modelPicker,
    },
    notification: {
      ...DEFAULT_LOCAL_SETTINGS.notification,
      ...settings?.notification,
    },
    appearance: {
      ...DEFAULT_LOCAL_SETTINGS.appearance,
      ...settings?.appearance,
    },
    projectsDisplayMode:
      settings?.projectsDisplayMode ??
      DEFAULT_LOCAL_SETTINGS.projectsDisplayMode,
    navLayout: parseNavLayout(settings?.navLayout),
  };
}

function getThreadContextStorageKey(threadId: string): string {
  return `${THREAD_CONTEXT_KEY_PREFIX}${threadId}`;
}

/**
 * Narrow an arbitrary context patch to only the per-conversation workflow keys.
 * A key present with an `undefined` value is kept (it means "clear this
 * override", e.g. the subagent model going back to "follow lead").
 */
export function pickThreadScopedContext(
  value: Partial<LocalSettings["context"]>,
): ThreadContextOverride {
  const out: ThreadContextOverride = {};
  for (const key of THREAD_SCOPED_CONTEXT_KEYS) {
    if (Object.prototype.hasOwnProperty.call(value, key)) {
      // Copy across the picked union; the source and target key sets match.
      (out as Record<string, unknown>)[key] = value[key];
    }
  }
  return out;
}

export function getThreadContextOverride(
  threadId: string,
): ThreadContextOverride {
  if (!isBrowser()) {
    return {};
  }
  const raw = safeLocalStorage.getItem(getThreadContextStorageKey(threadId));
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === "object") {
        return pickThreadScopedContext(
          parsed as Partial<LocalSettings["context"]>,
        );
      }
    } catch {}
    return {};
  }
  // Migration: fall back to the legacy model-only per-thread key so a chat that
  // already had a pinned model keeps it after the upgrade.
  const legacyModel = safeLocalStorage.getItem(
    `${LEGACY_THREAD_MODEL_KEY_PREFIX}${threadId}`,
  );
  return legacyModel ? { model_name: legacyModel } : {};
}

export function saveThreadContextOverride(
  threadId: string,
  override: ThreadContextOverride,
): boolean {
  if (!isBrowser()) {
    return false;
  }
  const key = getThreadContextStorageKey(threadId);
  // Persist only defined values; an override with nothing left to store is
  // removed so a reset chat falls back cleanly to the app default.
  const persisted = Object.fromEntries(
    Object.entries(override).filter(([, v]) => v !== undefined),
  );
  if (Object.keys(persisted).length === 0) {
    // The legacy model key would otherwise bring a cleared model back.
    safeLocalStorage.removeItem(`${LEGACY_THREAD_MODEL_KEY_PREFIX}${threadId}`);
    return safeLocalStorage.removeItem(key);
  }
  return safeLocalStorage.setItem(key, JSON.stringify(persisted));
}

/**
 * Carry a conversation's per-thread workflow selection onto a thread forked
 * from it.
 *
 * Editing a message branches the conversation into a *new thread id*, and every
 * per-conversation key — the model above all — is stored under that id. Without
 * this the fork reads no override and falls back to the app defaults, so
 * editing a message silently moves the conversation onto a different model
 * (and mode, reasoning effort, internet switch, and Democracy panel) than the
 * turn it is replacing.
 *
 * Copying rather than sharing keeps the two threads independent afterwards:
 * changing the model in the version must not reach back into its parent.
 */
export function copyThreadContextOverride(
  sourceThreadId: string,
  targetThreadId: string,
) {
  if (!isBrowser() || !sourceThreadId || !targetThreadId) {
    return;
  }
  if (sourceThreadId === targetThreadId) {
    return;
  }
  saveThreadContextOverride(
    targetThreadId,
    getThreadContextOverride(sourceThreadId),
  );
  const effort = safeLocalStorage.getItem(
    `${THREAD_EFFORT_KEY_PREFIX}${sourceThreadId}`,
  );
  if (effort) {
    safeLocalStorage.setItem(
      `${THREAD_EFFORT_KEY_PREFIX}${targetThreadId}`,
      effort,
    );
  }
}

export function applyThreadContextOverride(
  settings: LocalSettings,
  override: ThreadContextOverride,
): LocalSettings {
  return {
    ...settings,
    context: {
      ...settings.context,
      ...override,
    },
  };
}

export function getLocalSettings(): LocalSettings {
  if (!isBrowser()) {
    return DEFAULT_LOCAL_SETTINGS;
  }
  const json = safeLocalStorage.getItem(LOCAL_SETTINGS_KEY);
  try {
    if (json) {
      const settings = JSON.parse(json) as Partial<LocalSettings>;
      return mergeLocalSettings(settings);
    }
  } catch {}
  return DEFAULT_LOCAL_SETTINGS;
}

export function saveLocalSettings(settings: LocalSettings) {
  if (!isBrowser()) {
    return;
  }
  safeLocalStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(settings));
  saveNavLayoutCookie(settings.navLayout);
}

let lastNavLayoutCookie: string | undefined;

/**
 * Mirrors the layout into the cookie the workspace layout reads on the server.
 * The write is skipped while the value is unchanged so unrelated settings
 * saves (model, token usage) do not touch the cookie jar.
 */
export function saveNavLayoutCookie(layout: NavLayout) {
  // Node tests stub `window` without a document, and the server never calls
  // this; only the browser can write cookies.
  if (!isBrowser() || typeof document === "undefined") {
    return;
  }
  const value = encodeNavLayoutCookie(layout);
  if (value === lastNavLayoutCookie) {
    return;
  }
  lastNavLayoutCookie = value;
  document.cookie = `${NAV_LAYOUT_COOKIE}=${value}; path=/; max-age=31536000; samesite=lax`;
}
