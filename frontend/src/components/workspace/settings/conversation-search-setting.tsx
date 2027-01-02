"use client";

import { toast } from "sonner";

import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/core/auth/AuthProvider";
import { useI18n } from "@/core/i18n/hooks";
import {
  useConversationSearchSetting,
  useSaveConversationSearchSetting,
} from "@/core/settings/conversation-search";

/**
 * The row on Settings → Memory that lets the assistant search past
 * conversations. Everyone sees what is set; only administrators change it.
 */
export function ConversationSearchSetting() {
  const { t } = useI18n();
  const { user } = useAuth();
  const copy = t.settings.conversationSearch;
  const query = useConversationSearchSetting();
  const save = useSaveConversationSearchSetting();
  const isAdmin = user?.system_role === "admin";

  return (
    <section className="mb-4 flex items-start justify-between gap-4 rounded-md border p-4">
      <div className="min-w-0 space-y-1">
        <h3 className="text-sm font-medium">{copy.title}</h3>
        <p className="text-muted-foreground text-sm">{copy.description}</p>
        {query.isError ? (
          <p className="text-destructive text-sm" role="alert">
            {copy.loadError}
          </p>
        ) : (
          !isAdmin && (
            <p className="text-muted-foreground text-xs">{copy.adminOnly}</p>
          )
        )}
      </div>
      <Switch
        aria-label={copy.title}
        checked={query.data?.enabled ?? false}
        disabled={!isAdmin || !query.data || save.isPending}
        onCheckedChange={(enabled) =>
          save.mutate(
            { enabled },
            {
              onSuccess: () => toast.success(copy.saved),
              onError: (error) => toast.error(copy.saveError(error.message)),
            },
          )
        }
      />
    </section>
  );
}
