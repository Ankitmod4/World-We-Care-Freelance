/** Tinted notes on the Confession Wall: your own confession's status, and "you can't post right now". */
import type { ReactNode } from "react";
import { View } from "react-native";
import { useT } from "@/lib/i18n";
import { alpha, statusColors, useStatusColors, useTheme } from "@/theme";
import { AppText, Icon, type IconName } from "@/ui";
import type { Confessions as Cf } from "@/types/api-types";

type Tone = keyof typeof statusColors;

/** A tinted box with an icon, a title and a line or two. */
export function Notice({ tone, icon, title, children }: { tone: Tone; icon: IconName; title: string; children?: ReactNode }) {
  const { spacing, radius } = useTheme();
  const status = useStatusColors();
  return (
    <View accessibilityRole="summary" style={{ gap: spacing.xs + 2, padding: spacing.md, borderRadius: radius.lg, backgroundColor: alpha(statusColors[tone], "1A") }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Icon name={icon} size={18} color={status.text[tone]} />
        <AppText style={{ flex: 1, fontWeight: "700", color: status.text[tone] }}>{title}</AppText>
      </View>
      {typeof children === "string" ? <AppText style={{ fontSize: 14, lineHeight: 20 }}>{children}</AppText> : children}
    </View>
  );
}

/** A moderator has stopped this member from posting and commenting on the wall. */
export function WallClosedNotice() {
  const t = useT();
  return (
    <Notice tone="neutral" icon="info-outline" title={t("mobile.confess.closedTitle", "You can't post on the wall right now")}>
      {t("mobile.confess.closedMessage", "You can still read and react, but posting and commenting are paused for your account. Contact support if you think this is a mistake.")}
    </Notice>
  );
}

/** Your own confession while it isn't live: why it waits, or why it came down. Nothing for a live one. */
export function ConfessionStatusBanner({ item }: { item: Cf.Item }) {
  const t = useT();
  if (!item.isOwn || item.status === "APPROVED") return null;
  if (item.status === "PENDING") {
    return (
      <Notice tone="warning" icon="hourglass-empty" title={t("mobile.confess.pendingTitle", "Waiting for a quick check")}>
        {item.heldReason === "WORDS"
          ? t("mobile.confess.pendingWords", "It has a word from our filter list, so a moderator will look at it before it goes on the wall. Only you can see it until then. You can edit it meanwhile.")
          : t("mobile.confess.pendingReview", "A moderator checks every confession before it goes on the wall. Only you can see it until then.")}
      </Notice>
    );
  }
  const removed = item.status === "REMOVED";
  return (
    <Notice
      tone="danger"
      icon={removed ? "remove-circle-outline" : "highlight-off"}
      title={removed ? t("mobile.confess.removedTitle", "Taken down by a moderator") : t("mobile.confess.rejectedTitle", "Not approved")}
    >
      <View style={{ gap: 4 }}>
        <AppText style={{ fontSize: 14, lineHeight: 20 }}>
          {removed
            ? t("mobile.confess.removedMessage", "It's no longer on the wall. Only you can see it.")
            : t("mobile.confess.rejectedMessage", "It didn't go on the wall. Only you can see it.")}
        </AppText>
        {item.rejectionReason ? (
          <AppText style={{ fontSize: 14, lineHeight: 20 }}>
            <AppText style={{ fontSize: 14, lineHeight: 20, fontWeight: "700" }}>{t("mobile.confess.reasonLabel", "Reason:")}</AppText> {item.rejectionReason}
          </AppText>
        ) : null}
      </View>
    </Notice>
  );
}
