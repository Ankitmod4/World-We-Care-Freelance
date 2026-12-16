/**
 * Admin → Cavalry: completed activities in the sections this admin
 * moderates (resolved requests, the members who helped, and those
 * closed without being resolved). The "Completed" chip lists them.
 */
import { Pressable, View } from "react-native";
import { useT } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import { AppText, useCardLook, useTileMinWidth } from "@/ui";
import type { Cavalry as Cv } from "@/types/api-types";

export function AdminCompletedStats({ stats, onShowCompleted }: { stats: Cv.AidCompletedStats | undefined; onShowCompleted?: () => void }) {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("admin");
  const card = useCardLook();
  const minWidth = useTileMinWidth(120);
  if (!stats) return null;
  const tiles = [
    { n: stats.completed, label: t("mobile.admin.cavalry.completed.allTime", "Completed, all time") },
    { n: stats.completedThisMonth, label: t("mobile.admin.cavalry.completed.thisMonth", "Completed this month") },
    { n: stats.helpers, label: t("mobile.admin.cavalry.completed.helpers", "Members who helped") },
    { n: stats.closed, label: t("mobile.admin.cavalry.completed.closed", "Closed without being resolved") },
  ];
  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm }}>
        <AppText style={{ fontWeight: "600", fontSize: 14.5 }}>{t("mobile.admin.cavalry.completed.title", "Completed activities")}</AppText>
        {onShowCompleted ? (
          <Pressable onPress={onShowCompleted} accessibilityRole="button" hitSlop={8}>
            <AppText style={{ color: a.text, fontWeight: "600", fontSize: 13.5 }}>{t("mobile.admin.cavalry.completed.show", "Show completed")}</AppText>
          </Pressable>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {tiles.map((x) => (
          <View key={x.label} accessible accessibilityLabel={`${x.label}: ${x.n}`} style={{ ...card, flexGrow: 1, flexBasis: minWidth, padding: spacing.sm + 2, gap: 2 }}>
            <AppText variant="title" style={{ fontSize: 22, lineHeight: 26 }}>
              {t.number(x.n)}
            </AppText>
            <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
              {x.label}
            </AppText>
          </View>
        ))}
      </View>
    </View>
  );
}
