/**
 * Content warnings on your own post, broadcast or help request
 * (ContentWarnings in @/types/api-types):
 *   PUT /api/user/content/sensitive { kind, id, sensitive } → { sensitive, sensitiveLocked }
 * 403 when removing one a moderator added (the server's message is shown).
 * How the warning looks to viewers: SensitiveGate / SensitiveBadge in @/ui.
 */
import { useState } from "react";
import { View } from "react-native";
import { api, errorMessage } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { statusColors, useTheme } from "@/theme";
import { AppText, Button, Icon, toast } from "@/ui";
import type { ContentWarnings as CW } from "@/types/api-types";

export const contentWarningsApi = {
  setOwn: (b: CW.OwnRequest) => api.put<CW.Result>("/api/user/content/sensitive", b),
};

/**
 * Adds or removes the warning and says so in a toast. Resolves with the new
 * state, or null when the server refused (the error is toasted).
 */
export async function setOwnContentWarning(kind: CW.Kind, id: string, sensitive: boolean): Promise<CW.Result | null> {
  const t = getT();
  try {
    const r = await contentWarningsApi.setOwn({ kind, id, sensitive });
    toast(r.sensitive ? t("mobile.sensitive.added", "Content warning added.") : t("mobile.sensitive.removed", "Content warning removed."), "success");
    return r;
  } catch (e) {
    toast(errorMessage(e), "error");
    return null;
  }
}

export interface OwnContentWarningButtonProps {
  kind: CW.Kind;
  id: string;
  sensitive: boolean;
  locked: boolean;
  /** After a change: refresh or patch the cached item. */
  onChanged?: (r: CW.Result) => void;
}

/**
 * "Add content warning" / "Remove content warning" for the author; a
 * moderator's warning can't be removed, so it shows a note instead.
 */
export function OwnContentWarningButton({ kind, id, sensitive, locked, onChanged }: OwnContentWarningButtonProps) {
  const { spacing } = useTheme();
  const t = useT();
  const [busy, setBusy] = useState(false);

  if (sensitive && locked) {
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, minHeight: 36 }}>
        <Icon name="privacy-tip" size={16} color={statusColors.warning} />
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {t("mobile.sensitive.lockedByModerator", "A moderator added this warning")}
        </AppText>
      </View>
    );
  }

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    const r = await setOwnContentWarning(kind, id, !sensitive);
    setBusy(false);
    if (r) onChanged?.(r);
  };

  return (
    <Button
      title={sensitive ? t("mobile.sensitive.remove", "Remove content warning") : t("mobile.sensitive.add", "Add content warning")}
      icon={sensitive ? "visibility" : "visibility-off"}
      variant="secondary"
      size="sm"
      loading={busy}
      onPress={() => void toggle()}
    />
  );
}
