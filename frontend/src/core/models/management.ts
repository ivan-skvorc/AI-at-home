import { throwGatewayApiError } from "@/core/api/errors";
import { fetch } from "@/core/api/fetcher";
import { getBackendBaseURL } from "@/core/config";

export type ModelDraft = {
  name: string;
  display_name: string;
  provider: string;
  model: string;
  base_url?: string | null;
  api_key?: string;
  enabled: boolean;
  supports_vision: boolean | null;
  reasoning?: Record<string, unknown> | null;
  context_window: number | null;
  max_tokens: number | null;
};
export type ManagedModel = Omit<ModelDraft, "api_key"> & {
  revision: string;
  source: "managed";
  has_api_key: boolean;
  conflict?: boolean;
};
export type ManagedModelProvider = {
  id: string;
  display_name: string;
  requires_api_key: boolean;
  custom_endpoint: boolean;
};
export const loadManagedModelProviders = (signal?: AbortSignal) =>
  request<{ providers: ManagedModelProvider[] }>(
    "/providers",
    "GET",
    undefined,
    signal,
  );

export type ConfigModel = {
  name: string;
  display_name: string;
  model: string;
  source: "config";
  enabled: boolean;
};
export type SaveModelRequest = {
  config: ModelDraft;
  expected_revision: string | null;
};

async function request<T>(
  suffix: string,
  method: string,
  body?:
    | SaveModelRequest
    | ModelConnection
    | { connection: ModelConnection; model: string },
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(
    `${getBackendBaseURL()}/api/managed-models${suffix}`,
    {
      method,
      signal,
      ...(body
        ? {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {}),
    },
  );
  if (!response.ok)
    await throwGatewayApiError(response, "Model management request failed");
  return response.json() as Promise<T>;
}

export const loadManagedModels = (signal?: AbortSignal) =>
  request<{ models: (ManagedModel | ConfigModel)[] }>(
    "",
    "GET",
    undefined,
    signal,
  );
export const saveManagedModel = (body: SaveModelRequest) =>
  request<ManagedModel>("", "PUT", body);
export const testManagedModel = (
  body: SaveModelRequest,
  signal?: AbortSignal,
) =>
  request<{
    ok: boolean;
    message:
      | "success"
      | "tool_call_missing"
      | "connection_failed"
      | "authentication_failed"
      | "missing_api_key"
      | "response_limit";
  }>("/test", "POST", body, signal);

export function modelDraft(model?: ManagedModel): ModelDraft {
  return {
    name: model?.name ?? "",
    display_name: model?.display_name ?? "",
    provider: model?.provider ?? "openai",
    model: model?.model ?? "",
    ...(model?.provider === "openai-compatible"
      ? { base_url: model.base_url ?? "" }
      : {}),
    enabled: model?.enabled ?? true,
    supports_vision: model?.supports_vision ?? null,
    ...(model?.reasoning ? { reasoning: model.reasoning } : {}),
    context_window: model?.context_window ?? null,
    max_tokens: model?.max_tokens ?? null,
  };
}

/**
 * GPU memory for local Ollama context sizing (FORK.md §1). Stored by the
 * Gateway outside config.yaml so updates and the launch sync never reset it;
 * the next launch sizes every local model's window from it.
 */
export type GpuMemorySetting = {
  /** Saved here; null means config.yaml (or detection) applies. */
  vram_gb: number | null;
  /** `ollama.vram_gb` in config.yaml. */
  config_vram_gb: number | null;
  /** What the next launch sizes from; null means auto-detection. */
  effective_vram_gb: number | null;
};

export const MAX_GPU_MEMORY_GB = 1024;

async function gpuMemoryRequest(
  method: "GET" | "PUT",
  body?: { vram_gb: number | null },
  signal?: AbortSignal,
): Promise<GpuMemorySetting> {
  const response = await fetch(
    `${getBackendBaseURL()}/api/settings/ollama-vram`,
    {
      method,
      signal,
      ...(body
        ? {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {}),
    },
  );
  if (!response.ok)
    await throwGatewayApiError(response, "GPU memory request failed");
  return response.json() as Promise<GpuMemorySetting>;
}

export const loadGpuMemory = (signal?: AbortSignal) =>
  gpuMemoryRequest("GET", undefined, signal);
export const saveGpuMemory = (vram_gb: number | null) =>
  gpuMemoryRequest("PUT", { vram_gb });

/** One model the local Ollama daemon holds (FORK.md §1). */
export type OllamaInstalledModel = {
  name: string;
  /** The weights on disk; null when Ollama reports no size. */
  size_bytes: number | null;
  /** Tuned for one fixed prompt, so the launch sync writes no entry for it. */
  specialist: boolean;
  /** An Ollama entry in the model list names it. */
  configured: boolean;
};

export type OllamaModels = {
  /** An Ollama entry or `OLLAMA_HOST` exists on the server. */
  in_use: boolean;
  /** False when no daemon answered; `models` is then empty. */
  reachable: boolean;
  /** `ollama.manage_models`: the operator allows downloads and deletions. */
  can_manage: boolean;
  models: OllamaInstalledModel[];
};

/** An estimate from the size; `unknown` without a size or a known GPU memory. */
export type OllamaFit = "fits" | "tight" | "too_large" | "unknown";

/** What a download would be, asked before it starts. */
export type OllamaPullCheck = {
  /** The name as Ollama will list it. */
  name: string;
  /** Null when the registry did not say. */
  size_bytes: number | null;
  fit: OllamaFit;
  limit_bytes: number;
  over_limit: boolean;
};

/** The download that runs, or how the last one ended. The Gateway keeps it. */
export type OllamaPull = {
  name: string;
  status: "pulling" | "done" | "failed" | "cancelled" | "refused";
  phase: "starting" | "downloading" | "verifying" | "finishing";
  completed_bytes: number;
  total_bytes: number | null;
  /** A code the page has a text for; null unless it failed or was refused. */
  reason: string | null;
  /** In the model lists. False after "done" means from the next launch on. */
  selectable: boolean;
};
type OllamaPullState = { pull: OllamaPull | null };

async function ollamaRequest(
  path: string,
  method: "GET" | "POST" | "DELETE",
  options: { name?: string; signal?: AbortSignal } = {},
): Promise<Response> {
  const response = await fetch(`${getBackendBaseURL()}/api/ollama/${path}`, {
    method,
    signal: options.signal,
    ...(options.name === undefined
      ? {}
      : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: options.name }),
        }),
  });
  if (!response.ok)
    await throwGatewayApiError(response, "Ollama model request failed");
  return response;
}

export async function loadOllamaModels(signal?: AbortSignal) {
  const response = await ollamaRequest("models", "GET", { signal });
  return response.json() as Promise<OllamaModels>;
}
export async function checkOllamaPull(name: string) {
  const response = await ollamaRequest("pulls/check", "POST", { name });
  return response.json() as Promise<OllamaPullCheck>;
}
export async function startOllamaPull(name: string) {
  const response = await ollamaRequest("pulls", "POST", { name });
  return response.json() as Promise<OllamaPullState>;
}
export async function loadOllamaPull(signal?: AbortSignal) {
  const response = await ollamaRequest("pulls", "GET", { signal });
  return response.json() as Promise<OllamaPullState>;
}
export async function cancelOllamaPull() {
  const response = await ollamaRequest("pulls", "DELETE");
  return response.json() as Promise<OllamaPullState>;
}
/** The name travels in the body, because it can hold `/` and `:`. */
export async function deleteOllamaModel(name: string): Promise<void> {
  await ollamaRequest("models/delete", "POST", { name });
}

/** Parse the GiB field: "" clears (null), anything not in range is invalid. */
export function parseGpuMemoryInput(text: string): number | null | undefined {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const value = Number(trimmed);
  return Number.isFinite(value) && value >= 0 && value <= MAX_GPU_MEMORY_GB
    ? value
    : undefined;
}

export type ModelConnection = {
  provider: string;
  base_url?: string;
  api_key?: string;
  saved_model_name?: string;
  expected_revision?: string;
};
export type CatalogModel = { id: string; configured: boolean };
export const discoverModels = (body: ModelConnection, signal?: AbortSignal) =>
  request<{ models: CatalogModel[]; truncated: boolean }>(
    "/discover",
    "POST",
    body,
    signal,
  );
export type ImportResult =
  | { status: "saved" | "existing"; model: ManagedModel }
  | {
      status: "failed";
      message: Awaited<ReturnType<typeof testManagedModel>>["message"];
    };
export const importCatalogModel = (
  connection: ModelConnection,
  model: string,
  signal?: AbortSignal,
) => request<ImportResult>("/import", "POST", { connection, model }, signal);
