import type { Message } from "@langchain/langgraph-sdk";

import type { Translations } from "@/core/i18n";
import type { AgentThread } from "@/core/threads/types";

import type { ExtensionDocumentation } from "./documentation";

export type ExtensionSettings = Readonly<
  Record<string, boolean | number | string>
>;
export type SurfaceSlot = "page";
export type ExtensionRequestOptions = Pick<
  RequestInit,
  "method" | "headers" | "body" | "signal"
>;
/** One server-sent event of a joined run; `data` is parsed JSON, or the raw text. */
export type RunStreamEvent = { event: string; data: unknown };
/** Names of the models this user can pick; `defaultName` is the user's current choice. */
export type SurfaceModels = {
  list: Array<{ name: string; display_name?: string }>;
  defaultName?: string;
};
/** One entry of a listed thread outputs folder; links are reported, never followed. */
export type SurfaceThreadFileEntry = {
  name: string;
  /** Virtual path: the listed folder, `/`, then `name`. */
  path: string;
  kind: "directory" | "file" | "symlink" | "other";
  /** Bytes for regular files, otherwise null. */
  size: number | null;
  modified_at: string | null;
};
/**
 * Read-only access to a thread's `/mnt/user-data/outputs/` tree through the
 * host's authenticated, owner-checked file routes; usable while a run is active.
 */
export type SurfaceThreadFiles = {
  /** One folder, directories first. Rejects with `status` 404 when it does not exist. */
  list: (
    threadId: string,
    virtualPath: string,
    options?: { signal?: AbortSignal },
  ) => Promise<SurfaceThreadFileEntry[]>;
  /** The file's bytes, at most `maxBytes` (default and ceiling 25 MiB). */
  read: (
    threadId: string,
    virtualPath: string,
    options?: { signal?: AbortSignal; maxBytes?: number },
  ) => Promise<ArrayBuffer>;
  /** The authenticated artifact URL, for a link or an `<img>`. */
  url: (
    threadId: string,
    virtualPath: string,
    options?: { download?: boolean },
  ) => string;
};
/** One file the host stored in a thread's uploads. */
export type SurfaceThreadUpload = {
  /** The stored name; the host renames a file whose name is taken. */
  filename: string;
  size: number;
  /** `/mnt/user-data/uploads/` then `filename`, as the agent sees it. */
  virtual_path: string;
};
/**
 * Write-only access to a thread's `/mnt/user-data/uploads/` through the chat
 * composer's owner-checked upload route, with the same limits and conversion.
 */
export type SurfaceThreadUploads = {
  /** Store the files in one request; rejects with the host's message on failure. */
  put: (
    threadId: string,
    files: File[],
    options?: { signal?: AbortSignal },
  ) => Promise<SurfaceThreadUpload[]>;
};
/** The modes the composer's dropdown offers; Democracy is launched from its own dialog. */
export type SurfaceComposerMode =
  | "flash"
  | "thinking"
  | "pro"
  | "ultra"
  | "ultracode"
  | "double_ultracode";
/**
 * What the main chat sends with a run for the controls' selection: pass it
 * as the run's context. The Gateway still enforces model access and clamps
 * the limits; `plugin_options` carries only other plugins' entries.
 */
export type SurfaceRunContext = {
  model_name?: string;
  mode: SurfaceComposerMode;
  thinking_enabled: boolean;
  is_plan_mode: boolean;
  subagent_enabled: boolean;
  reasoning_effort?: string;
  subagent_model_name?: string;
  max_total_subagents?: number;
  max_concurrent_subagents?: number;
  plugin_options?: Record<string, Record<string, unknown>>;
};
/**
 * A selection a page hands the controls to show, for example the one a
 * document last ran with. Keys the host does not know and values that fail its
 * checks are ignored.
 */
export type SurfaceComposerSelection = {
  model_name?: string;
  mode?: SurfaceComposerMode;
  reasoning_effort?: string;
  subagent_model_name?: string;
};
export type SurfaceComposerControlsOptions = {
  /**
   * Keeps a separate selection per key on one page, for example one per
   * document; 1-64 of `A-Za-z0-9._-`, `default` when absent.
   */
  storageKey?: string;
  /**
   * Shown while this browser stores no selection for the key. It is held in
   * memory and stored only once the user chooses in the controls, so a
   * selection chosen in this browser always wins over it. A value that is not
   * an object throws a `TypeError`.
   */
  initial?: SurfaceComposerSelection;
  /** Called with the new run context each time the selection changes. */
  onChange?: (context: SurfaceRunContext) => void;
};
export type SurfaceComposerControlsHandle = {
  /** A fresh copy of the run context for the current selection. */
  runContext: () => SurfaceRunContext;
  /** Unmounts the controls; the page's own cleanup also disposes them. */
  dispose: () => void;
};
/**
 * The main chat's model picker, mode menu and reasoning-effort menu, rendered
 * by the host inside a plugin element (in a shadow root of their own). The
 * selection persists per page and per `storageKey` in this browser.
 */
export type SurfaceComposerControls = {
  mount: (
    element: HTMLElement,
    options?: SurfaceComposerControlsOptions,
  ) => SurfaceComposerControlsHandle;
};
export type SurfaceThreadUsageOptions = {
  /** The thread whose usage and cost to show; null or absent shows nothing. */
  threadId?: string | null;
};
export type SurfaceThreadUsageHandle = {
  /** Shows another thread's usage and cost, or nothing with null. */
  setThread: (threadId: string | null) => void;
  /** Reads the thread's usage again, for example after a run step or when a run ends. */
  refresh: () => void;
  /** Unmounts the indicator; the page's own cleanup also disposes it. */
  dispose: () => void;
};
/**
 * The main chat's token and cost indicator for one thread, rendered by the
 * host inside a plugin element (in a shadow root of its own): the header
 * button and its menu with the cost, the per-step chart and the view presets.
 */
export type SurfaceThreadUsage = {
  mount: (
    element: HTMLElement,
    options?: SurfaceThreadUsageOptions,
  ) => SurfaceThreadUsageHandle;
};
export type SurfaceContext = {
  namespace: string;
  locale: string;
  settings: ExtensionSettings;
  threadId?: string;
  signal: AbortSignal;
  callBackend: FrontendServices["callBackend"];
  /** Authenticated HTTP to contributed /api/extensions/ routes. Routes own authorization. */
  requestBackend?: (
    path: string,
    options?: ExtensionRequestOptions,
  ) => Promise<Response>;
  /** Host resolves current thread ownership before navigating; unavailable on older hosts. */
  openConversation?: (threadId: string) => Promise<void>;
  /**
   * Observe a run's SSE stream through the authenticated host join route. The
   * Gateway checks thread ownership; the page signal ends the stream on unmount.
   */
  joinRunStream?: (
    threadId: string,
    runId: string,
    options?: { signal?: AbortSignal },
  ) => AsyncIterable<RunStreamEvent>;
  /** A thread's output files; only paths under /mnt/user-data/outputs/. Older hosts omit it. */
  threadFiles?: SurfaceThreadFiles;
  /** Store files in a thread's uploads, as the chat composer does. Older hosts omit it. */
  threadUploads?: SurfaceThreadUploads;
  /** The host's current model list, read live; empty while it is still loading. */
  models?: SurfaceModels;
  /** The chat composer's run controls for a plugin element. Older hosts omit it. */
  composerControls?: SurfaceComposerControls;
  /** The chat header's token and cost indicator for a thread. Older hosts omit it. */
  threadUsage?: SurfaceThreadUsage;
};
export type PluginSurface = {
  id: string;
  slot: SurfaceSlot;
  title: string;
  /** Optional sidebar entry for a page surface; the host owns its URL. */
  navigation?: {
    label: string;
    labelZh?: string;
    icon?: string;
    /**
     * "start" marks a page that starts a piece of work: the host lists it
     * under New chat. The default "extensions" lists it in the Extensions
     * group. A value this host does not know reads as the default.
     */
    placement?: "start" | "extensions";
  };
  /** "full" mounts the page edge to edge under the header, without a title or page scroll. */
  layout?: "column" | "full";
  /** Mount synchronously; async work must observe context.signal. */
  mount: (
    root: HTMLElement,
    context: SurfaceContext,
  ) => { dispose: () => void };
};
export type FrontendContribution = {
  viewer_id?: string | null;
  namespace: string;
  module: string | null;
  entry: string | null;
  /** Known transports: inline-v1 and assets-v1; unknown values fail per plugin. */
  transport?: string | null;
  title: string;
  description: string;
  settings: ExtensionSettings;
  backend_actions?: string[];
  model_tools?: string[];
  documentation?: ExtensionDocumentation;
  runtime_only?: boolean;
};
export type ConversationActionContext = {
  thread: AgentThread;
  messages?: Message[];
};
export type FrontendServices = {
  callBackend: (
    action: string,
    payload: Record<string, unknown>,
  ) => Promise<unknown>;
  conversationText: (context: ConversationActionContext) => Promise<string>;
  latestVisibleAnswer?: (
    context: ConversationActionContext,
  ) => Promise<{ id: string; text: string } | null>;
  showMessage: (message: string) => void;
};
export type ConversationAction = {
  id: string;
  label: string;
  icon: string;
  available: (settings: ExtensionSettings) => boolean;
  execute: (
    context: ConversationActionContext,
    services: FrontendServices,
  ) => Promise<void>;
};
export type ConversationActionGroup = {
  label: string;
  icon: string;
  actions: ConversationAction[];
};

export type ExtensionMention = {
  namespace: string;
  provider: string;
  id: string;
  label: string;
};
export type MentionContext = Pick<
  SurfaceContext,
  "namespace" | "locale" | "settings" | "threadId" | "signal" | "callBackend"
>;
export type MentionProvider = {
  id: string;
  label: string;
  search: (
    query: string,
    context: MentionContext,
  ) => Promise<readonly { id: string; label: string; description?: string }[]>;
};

/** Optional file renderer. The host owns the URL, authorization and byte limit. */
export type ArtifactPreviewContext = {
  filename: string;
  locale: string;
  signal: AbortSignal;
  readFile: () => Promise<ArrayBuffer>;
  onError: () => void;
  /** Available after readFile; scoped to viewer, file bytes and renderer. In-memory only. */
  getReadingState?: () => unknown;
  saveReadingState?: (state: unknown) => void;
};
export type ArtifactPreviewRenderer = {
  id: string;
  /** Lowercase extensions without a dot; exact matches only. */
  extensions: string[];
  mount: (
    root: HTMLElement,
    context: ArtifactPreviewContext,
  ) => { dispose: () => void };
};

/** Browser package API v1. Modules are installed by trusted deployment operators. */
export interface FrontendExtension {
  apiVersion: 1;
  module: string;
  icon?: string;
  surfaces?: PluginSurface[];
  mentionProviders?: MentionProvider[];
  artifactPreviews?: ArtifactPreviewRenderer[];
  conversationActions?: (
    t: Translations,
    locale?: string,
  ) => ConversationActionGroup;
}
