/** Small pieces shared by the verification screens: the status pill and the tinted note box. */
import type { ReactNode } from "react";
import { View } from "react-native";
import { useT } from "@/lib/i18n";
import { alpha, statusColors, useStatusColors, useTheme } from "@/theme";
import { AppText, Icon, StatusPill, type IconName } from "@/ui";
import type { Verification as V } from "@/types/api-types";
import { statuses } from "../labels";

type Tone = keyof typeof statusColors;

/** Colour of each status. null = not started. */
export const STATUS_TONE: Record<V.Status | "NONE", Tone> = {
  NONE: "neutral",
  DRAFT: "neutral",
  SUBMITTED: "gold",
  NEEDS_INFO: "warning",
  APPROVED: "success",
  REJECTED: "danger",
  SUSPENDED: "danger",
};

export function VerificationStatusPill({ status }: { status: V.Status | null }) {
  const t = useT();
  const key = status ?? "NONE";
  return <StatusPill label={t.msg(statuses[key].label)} color={statusColors[STATUS_TONE[key]]} />;
}

/** A tinted box with an icon and a title: the team's message, the privacy note, what's still needed. */
export function NoteBox({ tone, icon, title, children }: { tone: Tone; icon: IconName; title?: string; children: ReactNode }) {
  const { spacing, radius } = useTheme();
  const status = useStatusColors();
  return (
    <View style={{ gap: spacing.xs + 2, padding: spacing.md, borderRadius: radius.lg, backgroundColor: alpha(statusColors[tone], "1A") }}>
      {title ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Icon name={icon} size={18} color={status.text[tone]} />
          <AppText style={{ flex: 1, fontWeight: "700", color: status.text[tone] }}>{title}</AppText>
        </View>
      ) : null}
      {typeof children === "string" ? (
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          {title ? null : <Icon name={icon} size={18} color={status.text[tone]} />}
          <AppText style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>{children}</AppText>
        </View>
      ) : (
        children
      )}
    </View>
  );
}
