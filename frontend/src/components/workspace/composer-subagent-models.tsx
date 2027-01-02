"use client";

import { useState } from "react";

import { ModelSelectorName } from "@/components/ai-elements/model-selector";
import { PromptInputButton } from "@/components/ai-elements/prompt-input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useI18n } from "@/core/i18n/hooks";
import { lacksToolSupport } from "@/core/models/capabilities";
import type { Model } from "@/core/models/types";
import {
  kindDefaultModel,
  readSubagentModels,
  subagentModelFor,
  useSubagents,
  withSubagentModel,
} from "@/core/subagents";

import { ModelDisplayName } from "./model-picker-controls";
import {
  ModelSelect,
  type ModelSelectOption,
  NoToolSupport,
} from "./model-select";

/** `ModelSelect`'s value for "no choice here". No model has an empty name. */
const UNSET = "";

/**
 * The composer's Subagent button in Ultra and both Ultracode modes, and its
 * dialog: one model for all kinds, and one per kind (fork feature, FORK.md §3).
 *
 * The dialog writes the chat's choice at once, like the pickers beside it. A
 * kind left alone says what it then runs on: the chat's model for all kinds,
 * its default from Settings or config.yaml, or the lead's model, in the order
 * the harness applies (`choose_subagent_model`). Without a catalog the row for
 * all kinds and the rows with a choice still work.
 *
 * Plugin pages keep the single `ComposerSubagentModelPicker`: their contract
 * carries one subagent model.
 */
export function ComposerSubagentModels({
  models,
  allKinds: storedForAll,
  byKind: storedByKind,
  onChange,
}: {
  models: Model[];
  /** The chat's model for all kinds; a thread context value, so not narrowed. */
  allKinds: unknown;
  /** The chat's model per kind, likewise. */
  byKind: unknown;
  onChange: (choice: {
    subagent_model_name?: string | undefined;
    subagent_models?: Record<string, string> | undefined;
  }) => void;
}) {
  const { t } = useI18n();
  const copy = t.subagentModels;
  const [open, setOpen] = useState(false);
  const { subagents } = useSubagents();

  // The Gateway skips a chosen name that is no longer configured, so the button
  // never presents one as the model in use.
  const configured = (name: string | undefined) =>
    models.find((model) => model.name === name);
  const allKinds = typeof storedForAll === "string" ? storedForAll : undefined;
  const allKindsModel = configured(allKinds);
  const chosen = readSubagentModels(storedByKind);
  const chosenCount = Object.values(chosen ?? {}).filter(configured).length;
  const kinds = subagents
    .filter((subagent) => subagent.enabled && !subagent.conflict)
    .map((subagent) => ({
      name: subagent.name,
      label: subagent.display_name ?? subagent.name,
      defaultModel: subagent.model_missing
        ? undefined
        : kindDefaultModel(subagent),
    }));
  const kindsHaveDefaults = kinds.some((kind) => kind.defaultModel);
  // A kind chosen here that is no longer offered (switched off, deleted, or the
  // catalog did not load) keeps its row: the button counts the choice, and it
  // applies again once the kind is back.
  for (const name of Object.keys(chosen ?? {})) {
    if (!kinds.some((kind) => kind.name === name)) {
      kinds.push({ name, label: name, defaultModel: undefined });
    }
  }

  const followLead = {
    value: UNSET,
    label: copy.followLead,
    description: copy.followLeadHint,
  };
  const unsetAllKinds = kindsHaveDefaults
    ? { value: UNSET, label: copy.byKind, description: copy.byKindHint }
    : followLead;
  const unsetKind = (defaultModel: string | undefined): ModelSelectOption => {
    if (allKindsModel) return { value: UNSET, label: copy.sameAsAllKinds };
    if (!defaultModel) return followLead;
    // A default applies even when this user may not choose it, and then the
    // model list does not hold its display name.
    return {
      value: UNSET,
      label: copy.kindDefault(
        configured(defaultModel)?.display_name ?? defaultModel,
      ),
    };
  };

  const rows = [
    {
      key: UNSET,
      label: copy.allKinds,
      value: allKinds,
      unset: unsetAllKinds,
      onSelect: (model: string | undefined) =>
        onChange({ subagent_model_name: model }),
    },
    ...kinds.map((kind) => ({
      key: kind.name,
      label: kind.label,
      value: subagentModelFor(chosen, kind.name),
      unset: unsetKind(kind.defaultModel),
      onSelect: (model: string | undefined) =>
        onChange({
          subagent_models: withSubagentModel(chosen, kind.name, model),
        }),
    })),
  ];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <PromptInputButton>
          <div className="flex min-w-0 flex-col text-left">
            <span className="text-muted-foreground text-[10px] leading-none">
              {copy.button}
            </span>
            <ModelSelectorName className="w-full text-xs font-normal">
              {chosenCount > 0 ? (
                copy.byKindCount(chosenCount)
              ) : allKindsModel ? (
                <ModelDisplayName
                  displayName={allKindsModel.display_name}
                  price={allKindsModel.price}
                  variant="compact"
                />
              ) : (
                unsetAllKinds.label
              )}
            </ModelSelectorName>
          </div>
        </PromptInputButton>
      </DialogTrigger>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg"
        data-testid="subagent-models-dialog"
      >
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          {rows.map((row) => (
            <div
              key={row.key}
              className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-3"
            >
              <span className="text-sm font-medium break-words">
                {row.label}
              </span>
              <ModelSelect
                models={models}
                value={row.value ?? UNSET}
                onChange={(next) =>
                  row.onSelect(next === UNSET ? undefined : next)
                }
                options={[row.unset]}
                // A name that left the catalog: shown, so the user can replace it.
                placeholder={row.value}
                aria-label={copy.modelFor(row.label)}
                demoteLast={lacksToolSupport}
                annotate={(model) => <NoToolSupport model={model} />}
              />
            </div>
          ))}
        </div>
        <DialogFooter className="flex-row justify-between sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            disabled={allKinds === undefined && chosen === undefined}
            onClick={() =>
              onChange({
                subagent_model_name: undefined,
                subagent_models: undefined,
              })
            }
          >
            {copy.reset}
          </Button>
          <DialogClose asChild>
            <Button type="button">{copy.done}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
