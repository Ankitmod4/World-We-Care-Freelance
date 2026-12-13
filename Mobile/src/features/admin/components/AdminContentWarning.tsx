/**
 * "Add content warning" / "Remove content warning" for moderators
 * (PUT /api/admin/content/sensitive). Adding asks for an optional reason,
 * locks the warning (the author can't remove it) and tells the author.
 * Renders bare buttons, so it sits in a screen's own button row.
 *
 * `sensitive` undefined: the screen's data doesn't say (the admin post and
 * help-request details don't carry it yet), so both buttons show until one
 * is used.
 */
import { useState } from "react";
import type { QueryKey } from "@tanstack/react-query";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { statusColors } from "@/theme";
import { Button, promptText } from "@/ui";
import type { ContentWarnings as CW } from "@/types/api-types";
import { contentWarningsAdmin } from "../api/admin-core-api";
import { useAdminMutation } from "../hooks/use-admin";

export interface AdminContentWarningProps {
  kind: CW.Kind;
  id: string;
  sensitive?: boolean;
  /** Queries to refresh afterwards. */
  invalidate?: QueryKey[];
}

export function AdminContentWarning({ kind, id, sensitive, invalidate }: AdminContentWarningProps) {
  const t = useT();
  const [result, setResult] = useState<CW.Result | null>(null);
  const current = result?.sensitive ?? sensitive;

  const set = useAdminMutation((b: { sensitive: boolean; reason?: string }) => contentWarningsAdmin.set({ kind, id, ...b }), {
    success: (r) => (r.sensitive ? t("mobile.admin.sensitive.added", "Content warning added. The author has been told.") : t("mobile.admin.sensitive.removed", "Content warning removed.")),
    invalidate,
    onSuccess: setResult,
  });

  const add = async () => {
    const reason = await promptText({
      maxLength: 500,
      title: t("mobile.admin.sensitive.addTitle", "Add a content warning?"),
      message: t("mobile.admin.sensitive.addMessage", "Viewers are warned before they see the photos, video or broadcast. The author is told and can't remove it. Reason (optional, shown to the author):"),
      placeholder: t("mobile.admin.sensitive.reasonPlaceholder", "Optional reason"),
      confirmText: t("mobile.admin.sensitive.addConfirm", "Add warning"),
    });
    if (reason !== null) set.mutate({ sensitive: true, ...(reason.trim() ? { reason: reason.trim() } : {}) });
  };

  const remove = async () => {
    const ok = await confirmAction({
      title: t("mobile.admin.sensitive.removeTitle", "Remove the content warning?"),
      message: t("mobile.admin.sensitive.removeMessage", "It shows without a warning again. The author can add one back."),
      confirmText: t("mobile.admin.sensitive.removeConfirm", "Remove warning"),
    });
    if (ok) set.mutate({ sensitive: false });
  };

  return (
    <>
      {current !== true ? (
        <Button title={t("mobile.admin.sensitive.add", "Add content warning")} icon="visibility-off" variant="tonal" size="sm" color={statusColors.warning} disabled={set.isPending} onPress={() => void add()} />
      ) : null}
      {current !== false ? (
        <Button title={t("mobile.admin.sensitive.remove", "Remove content warning")} icon="visibility" variant="ghost" size="sm" disabled={set.isPending} onPress={() => void remove()} />
      ) : null}
    </>
  );
}
