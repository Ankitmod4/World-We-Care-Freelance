/**
 * One message in a support conversation, for members and for the team.
 *  - `side="right"`: the reader's own side (the member, or the team on the admin screen), in Aurora.
 *  - `side="left"`: the other side, in glass.
 *  - SYSTEM messages sit in the middle as a muted line.
 *  - Staff notes (`internal`, admin screen only) get a tinted box with a lock, so nobody
 *    mistakes one for a reply the member can read.
 */
import { memo } from "react";
import { View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { alpha, statusColors, useStatusColors, useTheme } from "@/theme";
import { AppText, Icon } from "@/ui";
import type { Support as S } from "@/types/api-types";

export interface ThreadMessageProps {
  message: S.Message;
  side: "left" | "right";
  /** Same author as the message above: no name line, tighter gap. */
  joined?: boolean;
}

export const ThreadMessage = memo(function ThreadMessage({ message: m, side, joined }: ThreadMessageProps) {
  const { colors, spacing, gradients, scheme } = useTheme();
  const status = useStatusColors();
  const t = useT();
  const right = side === "right";
  const when = `${t.date(m.createdAt, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} · ${timeAgo(m.createdAt)}`;

  if (m.authorType === "SYSTEM") {
    return (
      <View style={{ alignItems: "center", gap: 2, marginTop: spacing.md, paddingHorizontal: spacing.lg }} accessibilityRole="text">
        <AppText tone="muted" align="center" style={{ fontSize: 13, lineHeight: 18, fontStyle: "italic" }} selectable>
          {m.body}
        </AppText>
        <AppText tone="muted" style={{ fontSize: 11.5, lineHeight: 15 }}>
          {when}
        </AppText>
      </View>
    );
  }

  const big = 20;
  const small = 6;
  const corners = right
    ? { borderTopLeftRadius: big, borderBottomLeftRadius: big, borderTopRightRadius: joined ? small : big, borderBottomRightRadius: small }
    : { borderTopRightRadius: big, borderBottomRightRadius: big, borderTopLeftRadius: joined ? small : big, borderBottomLeftRadius: small };
  const dark = scheme === "dark";
  const note = m.internal;
  const solid = right && !note;
  const look = note
    ? { backgroundColor: alpha(statusColors.warning, dark ? "26" : "1F"), borderWidth: 1, borderColor: alpha(statusColors.warning, "80"), borderStyle: "dashed" as const }
    : solid
      ? { backgroundColor: gradients.aurora[0] }
      : dark
        ? { backgroundColor: "rgba(255,255,255,0.055)", borderWidth: 1, borderColor: "rgba(255,255,255,0.1)" }
        : { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border };

  return (
    <View
      style={{ alignItems: right ? "flex-end" : "flex-start", marginTop: joined ? 4 : spacing.md, gap: 4 }}
      accessible
      accessibilityLabel={[
        note ? t("mobile.support.staffNoteA11y", "Staff note, not shown to the member") : null,
        t("mobile.support.messageA11y", "{name}: {text}", { name: m.authorName, text: m.body }),
        when,
      ]
        .filter(Boolean)
        .join(". ")}
    >
      {joined ? null : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.xs }}>
          {note ? <Icon name="lock-outline" size={13} color={status.text.warning} /> : m.authorType === "ADMIN" && !right ? <Icon name="support-agent" size={14} color={colors.textMuted} /> : null}
          <AppText style={{ fontSize: 12.5, lineHeight: 16, fontWeight: "600", color: note ? status.text.warning : colors.textMuted }} numberOfLines={1}>
            {note ? t("mobile.support.staffNoteBy", "Staff note · {name}", { name: m.authorName }) : m.authorName}
          </AppText>
        </View>
      )}
      <View style={{ maxWidth: "86%", overflow: "hidden", ...corners, ...look }}>
        {solid ? (
          <LinearGradient colors={[gradients.aurora[0], gradients.aurora[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
        ) : null}
        <View style={{ paddingHorizontal: 14, paddingVertical: 10 }}>
          <AppText selectable style={{ fontSize: 14.5, lineHeight: 20, color: solid ? "#ffffff" : colors.text }}>
            {m.body}
          </AppText>
        </View>
      </View>
      <AppText tone="muted" style={{ fontSize: 11.5, lineHeight: 15, paddingHorizontal: spacing.xs }}>
        {when}
      </AppText>
    </View>
  );
});

/** Whether the message above was written by the same side (for `joined`). Staff notes never join replies. */
export function sameAuthorAbove(list: readonly S.Message[], i: number): boolean {
  const prev = i > 0 ? list[i - 1] : undefined;
  const cur = list[i];
  if (!prev || !cur) return false;
  return prev.authorType === cur.authorType && prev.authorName === cur.authorName && prev.internal === cur.internal && cur.authorType !== "SYSTEM";
}
