"use client";

import {
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { GatewayApiError } from "@/core/api/errors";
import { useI18n } from "@/core/i18n/hooks";
import type { Translations } from "@/core/i18n/locales/types";
import { MODELS_QUERY_KEY, useModels } from "@/core/models/hooks";
import {
  cancelOllamaPull,
  checkOllamaPull,
  deleteOllamaModel,
  loadOllamaModels,
  loadOllamaPull,
  startOllamaPull,
  type OllamaInstalledModel,
  type OllamaPull,
  type OllamaPullCheck,
} from "@/core/models/management";
import { formatContextWindow, formatModelSize } from "@/core/models/sorting";

type OllamaText = Translations["settings"]["models"]["ollama"];

const POLL_MS = 1000;

/** The text for a code the Gateway sent, or null for one this page does not know. */
function problemText(code: string | null, text: OllamaText): string | null {
  return code !== null && code in text.problems
    ? text.problems[code as keyof OllamaText["problems"]]
    : null;
}

function errorText(error: unknown, text: OllamaText, fallback: string): string {
  if (!(error instanceof GatewayApiError)) return fallback;
  if (error.code === "registry_not_allowed")
    return text.registryNotAllowed(
      String(error.params.host),
      String(error.params.allowed),
    );
  if (error.code === "invalid_request") return text.problems.invalid_name;
  return problemText(error.code, text) ?? fallback;
}

const PULL_QUERY_KEY = "ollama-pull";

/** A download or a deletion changes every list a model can stand in. */
function refreshModelLists(client: QueryClient) {
  return Promise.all(
    [["ollama-models"], ["managed-models"], MODELS_QUERY_KEY].map((queryKey) =>
      client.invalidateQueries({ queryKey }),
    ),
  );
}

/**
 * The models on the PC that runs Ollama (FORK.md §1): what is installed, a
 * download by name, and deletion. The specialists are listed apart, because the
 * launch sync writes no model entry for them and no picker shows them.
 */
export function OllamaModelsSettings({ userId }: { userId: string }) {
  const { t } = useI18n();
  const text = t.settings.models.ollama;
  const [deleting, setDeleting] = useState<OllamaInstalledModel | null>(null);
  const installed = useQuery({
    queryKey: ["ollama-models", userId],
    queryFn: ({ signal }) => loadOllamaModels(signal),
  });

  if (installed.error) return <p role="alert">{t.settings.models.failed}</p>;
  if (!installed.data) return null;
  if (!installed.data.reachable) {
    // An install that does not use Ollama has nothing to hear about it.
    if (!installed.data.in_use) return null;
    return <p className="text-muted-foreground text-sm">{text.unreachable}</p>;
  }

  const canManage = installed.data.can_manage;
  const chatModels = installed.data.models.filter((model) => !model.specialist);
  const specialists = installed.data.models.filter((model) => model.specialist);
  return (
    <>
      <div className="space-y-3 rounded-lg border p-4">
        <p className="font-medium">{text.title}</p>
        {canManage && <OllamaDownload userId={userId} />}
        <p className="text-sm font-medium">{text.installed}</p>
        {chatModels.length === 0 && (
          <p className="text-muted-foreground text-sm">{text.none}</p>
        )}
        <ul aria-label={text.installed} className="space-y-1 text-sm">
          {chatModels.map((model) => (
            <li
              key={model.name}
              className="flex flex-wrap items-center justify-between gap-x-3"
            >
              <span className="min-w-0 break-all">{model.name}</span>
              <span className="text-muted-foreground flex items-center gap-3">
                {formatModelSize(model.size_bytes)}
                {canManage && (
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={text.deleteModel(model.name)}
                    onClick={() => setDeleting(model)}
                  >
                    {text.delete}
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      </div>
      {specialists.length > 0 && <Specialists models={specialists} />}
      {deleting && (
        <DeleteDialog model={deleting} close={() => setDeleting(null)} />
      )}
    </>
  );
}

function Specialists({ models }: { models: OllamaInstalledModel[] }) {
  const { t } = useI18n();
  const text = t.settings.models.specialists;
  return (
    <div className="space-y-2 rounded-lg border p-4">
      <p className="font-medium">{text.title}</p>
      <p className="text-muted-foreground text-sm">{text.description}</p>
      <ul aria-label={text.title} className="space-y-1 text-sm">
        {models.map((model) => (
          <li key={model.name}>
            <div className="flex flex-wrap justify-between gap-x-3">
              <span className="min-w-0 break-all">{model.name}</span>
              <span className="text-muted-foreground">
                {formatModelSize(model.size_bytes)}
              </span>
            </div>
            {model.configured && (
              <p className="text-muted-foreground">{text.inModelList}</p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Check a name first, then download it. The Gateway repeats every check. */
function OllamaDownload({ userId }: { userId: string }) {
  const { t } = useI18n();
  const text = t.settings.models.ollama;
  const client = useQueryClient();
  const queryKey = [PULL_QUERY_KEY, userId];
  const [name, setName] = useState("");
  const [checked, setChecked] = useState<OllamaPullCheck | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // The Gateway holds the download, so a reload of the page finds it again.
  const state = useQuery({
    queryKey,
    queryFn: ({ signal }) => loadOllamaPull(signal),
    refetchInterval: (query) =>
      query.state.data?.pull?.status === "pulling" ? POLL_MS : false,
  });
  const pull = state.data?.pull ?? null;
  const running = pull?.status === "pulling";

  // Also when this page opens on a download that ended while it was closed: the
  // model lists are kept for the whole visit and would not show the model.
  const finished = pull?.status === "done" ? pull.name : null;
  useEffect(() => {
    if (finished !== null) void refreshModelLists(client);
  }, [finished, client]);

  async function attempt(action: () => Promise<void>) {
    setPending(true);
    setProblem(null);
    try {
      await action();
    } catch (error) {
      setProblem(errorText(error, text, t.settings.models.failed));
    } finally {
      setPending(false);
    }
  }
  const check = () =>
    attempt(async () => setChecked(await checkOllamaPull(name.trim())));
  const download = (model: string) =>
    attempt(async () => {
      client.setQueryData(queryKey, await startOllamaPull(model));
      setName("");
      setChecked(null);
    });
  const cancel = () =>
    attempt(async () => {
      client.setQueryData(queryKey, await cancelOllamaPull());
    });

  return (
    <div className="space-y-3">
      <p className="text-muted-foreground text-sm">{text.description}</p>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void check();
        }}
      >
        <Input
          aria-label={text.nameLabel}
          placeholder={text.nameLabel}
          className="min-w-0 flex-1 basis-56"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={200}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setChecked(null);
            setProblem(null);
          }}
        />
        <Button
          type="submit"
          variant="outline"
          disabled={pending || running || name.trim() === ""}
        >
          {text.check}
        </Button>
      </form>
      {problem && (
        <p role="alert" className="text-sm break-words">
          {problem}
        </p>
      )}
      {checked && !running && (
        <div className="space-y-2 text-sm">
          <p className="break-words" role="status">
            {checkText(checked, text)}
          </p>
          {!checked.over_limit && (
            <Button
              disabled={pending}
              onClick={() => void download(checked.name)}
            >
              {text.download}
            </Button>
          )}
        </div>
      )}
      {pull &&
        (running ? (
          <div className="space-y-2 text-sm">
            <p className="break-words">{text.pulling[pull.phase](pull.name)}</p>
            <PullProgress pull={pull} />
            <p className="text-muted-foreground">{text.keepsRunning}</p>
            <Button
              variant="outline"
              disabled={pending || pull.phase === "finishing"}
              onClick={() => void cancel()}
            >
              {text.cancel}
            </Button>
          </div>
        ) : (
          <PullResult pull={pull} />
        ))}
    </div>
  );
}

function checkText(check: OllamaPullCheck, text: OllamaText): string {
  const limit = formatModelSize(check.limit_bytes) ?? "";
  const size = formatModelSize(check.size_bytes);
  if (size === null) return text.sizeUnknown(check.name, limit);
  const parts = [text.size(check.name, size)];
  if (check.over_limit) parts.push(text.overLimit(limit));
  else if (check.fit !== "unknown") parts.push(text.fit[check.fit]);
  return parts.join(" ");
}

function PullProgress({ pull }: { pull: OllamaPull }) {
  const { t } = useI18n();
  const text = t.settings.models.ollama;
  const total = formatModelSize(pull.total_bytes);
  const percent = pull.total_bytes
    ? Math.min(100, Math.floor((pull.completed_bytes / pull.total_bytes) * 100))
    : 0;
  return (
    <>
      {/* The generated component does not pass its value on to a screen reader. */}
      <Progress
        value={percent}
        aria-valuenow={percent}
        aria-label={text.pulling[pull.phase](pull.name)}
      />
      {total && (
        <p className="text-muted-foreground">
          {text.progress(formatModelSize(pull.completed_bytes) ?? "0", total)}
        </p>
      )}
    </>
  );
}

function PullResult({ pull }: { pull: OllamaPull }) {
  const { t } = useI18n();
  const text = t.settings.models.ollama;
  const { models } = useModels();
  if (pull.status === "done") {
    const window = formatContextWindow(
      models.find((model) => model.name === pull.name)?.context_window,
    );
    return (
      <p role="status" className="text-sm break-words">
        {pull.selectable
          ? text.done(pull.name, window)
          : text.doneNextLaunch(pull.name)}
      </p>
    );
  }
  if (pull.status === "cancelled")
    return (
      <p role="status" className="text-sm break-words">
        {text.cancelled(pull.name)}
      </p>
    );
  return (
    <p role="alert" className="text-sm break-words">
      {text.notDownloaded(
        pull.name,
        problemText(pull.reason, text) ?? text.problems.daemon_error,
      )}
    </p>
  );
}

function DeleteDialog({
  model,
  close,
}: {
  model: OllamaInstalledModel;
  close: () => void;
}) {
  const { t } = useI18n();
  const text = t.settings.models.ollama;
  const client = useQueryClient();
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function confirm() {
    setPending(true);
    setProblem(null);
    try {
      await deleteOllamaModel(model.name);
      toast.success(text.deleted(model.name));
      close();
      await Promise.all([
        refreshModelLists(client),
        // What it says about the last download can have been about this model.
        client.invalidateQueries({ queryKey: [PULL_QUERY_KEY] }),
      ]);
    } catch (error) {
      setProblem(errorText(error, text, t.settings.models.failed));
      setPending(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="break-all">
            {text.deleteTitle(model.name)}
          </DialogTitle>
          <DialogDescription>
            {text.deleteDescription(formatModelSize(model.size_bytes))}
          </DialogDescription>
        </DialogHeader>
        {problem && <p role="alert">{problem}</p>}
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={close}>
            {t.common.cancel}
          </Button>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() => void confirm()}
          >
            {text.delete}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
