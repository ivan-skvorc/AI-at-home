import type {
  PluginSurface,
  RunStreamEvent,
  SurfaceComposerControlsHandle,
  SurfaceComposerControlsOptions,
  SurfaceContext,
  SurfaceThreadFileEntry,
  SurfaceThreadUpload,
  SurfaceThreadUsageHandle,
} from "./contracts";

/** The host side of `threadFiles`: every read takes the page-bound signal. */
export type HostThreadFiles = {
  list: (
    threadId: string,
    virtualPath: string,
    signal: AbortSignal,
  ) => Promise<SurfaceThreadFileEntry[]>;
  read: (
    threadId: string,
    virtualPath: string,
    signal: AbortSignal,
    maxBytes?: number,
  ) => Promise<ArrayBuffer>;
  url: (threadId: string, virtualPath: string, download?: boolean) => string;
};

/** The host side of `threadUploads`: every upload takes the page-bound signal. */
export type HostThreadUploads = {
  put: (
    threadId: string,
    files: File[],
    signal: AbortSignal,
  ) => Promise<SurfaceThreadUpload[]>;
};

/** The host side of `composerControls`; the page wrapper owns lifetime and errors. */
export type HostComposerControls = {
  mount: (
    element: HTMLElement,
    options: {
      storageKey?: unknown;
      /** Checked by the host (`composerSeed`), as `storageKey` is. */
      initial?: unknown;
      onChange?: SurfaceComposerControlsOptions["onChange"];
    },
  ) => SurfaceComposerControlsHandle;
};

/** The host side of `threadUsage`; the page wrapper owns lifetime and errors. */
export type HostThreadUsage = {
  mount: (
    element: HTMLElement,
    threadId: string | null,
  ) => SurfaceThreadUsageHandle;
};

function usageThread(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || value.length === 0 || value.length > 128)
    throw new TypeError("threadUsage needs a thread id string or null");
  return value;
}

/** Shadow DOM scopes styles, not privileges: packages are administrator-trusted code. */
export function mountSurface(
  container: HTMLElement,
  surface: PluginSurface,
  context: Omit<
    SurfaceContext,
    | "signal"
    | "openConversation"
    | "joinRunStream"
    | "threadFiles"
    | "threadUploads"
    | "composerControls"
    | "threadUsage"
  > & {
    openConversation?: (threadId: string, signal: AbortSignal) => Promise<void>;
    joinRunStream?: (
      threadId: string,
      runId: string,
      signal: AbortSignal,
    ) => AsyncIterable<RunStreamEvent>;
    threadFiles?: HostThreadFiles;
    threadUploads?: HostThreadUploads;
    composerControls?: HostComposerControls;
    threadUsage?: HostThreadUsage;
  },
  onError: () => void,
) {
  const abort = new AbortController();
  const bound = (signal?: AbortSignal) =>
    signal ? AbortSignal.any([abort.signal, signal]) : abort.signal;
  const files = context.threadFiles;
  const uploads = context.threadUploads;
  const controls = context.composerControls;
  const usage = context.threadUsage;
  // Every mounted set of composer controls ends with the page, disposed or not.
  const mountedControls = new Set<() => void>();
  const shadow =
    container.shadowRoot ?? container.attachShadow({ mode: "open" });
  const root = document.createElement("div");
  // A full-layout page owns the whole area; its root must not collapse to content height.
  if (surface.layout === "full") root.style.height = "100%";
  shadow.replaceChildren(root);
  let controller: { dispose: () => void } | undefined;
  const cleanup = () => {
    if (abort.signal.aborted) return;
    abort.abort();
    try {
      controller?.dispose();
    } catch {
      /* Contain plugin cleanup failures. */
    }
    for (const dispose of [...mountedControls]) dispose();
    root.remove();
  };
  try {
    controller = surface.mount(root, {
      ...context,
      signal: abort.signal,
      requestBackend: context.requestBackend
        ? async (path, options) => {
            abort.signal.throwIfAborted();
            const response = await context.requestBackend!(path, {
              ...options,
              signal: options?.signal
                ? AbortSignal.any([abort.signal, options.signal])
                : abort.signal,
            });
            abort.signal.throwIfAborted();
            return response;
          }
        : undefined,
      openConversation: context.openConversation
        ? async (threadId) => {
            abort.signal.throwIfAborted();
            await context.openConversation!(threadId, abort.signal);
          }
        : undefined,
      joinRunStream: context.joinRunStream
        ? async function* (threadId, runId, options) {
            abort.signal.throwIfAborted();
            yield* context.joinRunStream!(
              threadId,
              runId,
              options?.signal
                ? AbortSignal.any([abort.signal, options.signal])
                : abort.signal,
            );
          }
        : undefined,
      threadFiles: files
        ? {
            async list(threadId, virtualPath, options) {
              abort.signal.throwIfAborted();
              const entries = await files.list(
                threadId,
                virtualPath,
                bound(options?.signal),
              );
              abort.signal.throwIfAborted();
              return entries;
            },
            async read(threadId, virtualPath, options) {
              abort.signal.throwIfAborted();
              const bytes = await files.read(
                threadId,
                virtualPath,
                bound(options?.signal),
                options?.maxBytes,
              );
              abort.signal.throwIfAborted();
              return bytes;
            },
            url: (threadId, virtualPath, options) =>
              files.url(threadId, virtualPath, options?.download === true),
          }
        : undefined,
      threadUploads: uploads
        ? {
            async put(threadId, list, options) {
              abort.signal.throwIfAborted();
              if (
                !Array.isArray(list) ||
                list.length === 0 ||
                !list.every((file) => file instanceof File)
              )
                throw new TypeError(
                  "threadUploads needs a non-empty File list",
                );
              const stored = await uploads.put(
                threadId,
                [...list],
                bound(options?.signal),
              );
              abort.signal.throwIfAborted();
              return stored;
            },
          }
        : undefined,
      composerControls: controls
        ? {
            mount(element, options) {
              abort.signal.throwIfAborted();
              if (!(element instanceof HTMLElement))
                throw new TypeError("composerControls needs an HTMLElement");
              let disposed = false;
              const onChange = options?.onChange;
              // Every option is forwarded by name: one left out here is
              // dropped without an error.
              const handle = controls.mount(element, {
                storageKey: options?.storageKey,
                initial: options?.initial,
                onChange:
                  typeof onChange === "function"
                    ? (runContext) => {
                        if (disposed || abort.signal.aborted) return;
                        try {
                          onChange(runContext);
                        } catch {
                          /* A plugin callback cannot break the host controls. */
                        }
                      }
                    : undefined,
              });
              const dispose = () => {
                if (disposed) return;
                disposed = true;
                mountedControls.delete(dispose);
                try {
                  handle.dispose();
                } catch {
                  /* Contain host cleanup failures. */
                }
              };
              mountedControls.add(dispose);
              return { runContext: () => handle.runContext(), dispose };
            },
          }
        : undefined,
      threadUsage: usage
        ? {
            mount(element, options) {
              abort.signal.throwIfAborted();
              if (!(element instanceof HTMLElement))
                throw new TypeError("threadUsage needs an HTMLElement");
              const handle = usage.mount(
                element,
                usageThread(options?.threadId),
              );
              let disposed = false;
              const dispose = () => {
                if (disposed) return;
                disposed = true;
                mountedControls.delete(dispose);
                try {
                  handle.dispose();
                } catch {
                  /* Contain host cleanup failures. */
                }
              };
              mountedControls.add(dispose);
              return {
                setThread(threadId) {
                  if (disposed || abort.signal.aborted) return;
                  handle.setThread(usageThread(threadId));
                },
                refresh() {
                  if (disposed || abort.signal.aborted) return;
                  handle.refresh();
                },
                dispose,
              };
            },
          }
        : undefined,
      async callBackend(action, payload) {
        abort.signal.throwIfAborted();
        const result = await context.callBackend(action, payload);
        abort.signal.throwIfAborted();
        return result;
      },
    });
    if (typeof controller?.dispose !== "function")
      throw new Error("Invalid surface controller");
  } catch {
    cleanup();
    onError();
  }
  return cleanup;
}
