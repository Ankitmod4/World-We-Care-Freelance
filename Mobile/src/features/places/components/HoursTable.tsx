import { View } from "react-native";
import { alpha, statusColors, useTheme } from "@/theme";
import { AppText, StatusPill } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";
import { cleanHours, DAY_NAMES, dayText, openState } from "../format";

/** Open-now badge from the hours (device clock). Renders nothing when no hours are listed. */
export function OpenBadge({ hours }: { hours: readonly PM.PlaceOpeningHour[] | null | undefined }) {
  const s = openState(hours);
  if (s.state === "unknown") return null;
  return <StatusPill label={s.state === "open" ? `🟢 ${s.label}` : s.label} color={s.state === "open" ? statusColors.success : statusColors.neutral} />;
}

/** Sun–Sat table with today highlighted; days without a row say "Not listed". */
export function HoursTable({ hours, color }: { hours: readonly PM.PlaceOpeningHour[]; color: string }) {
  const { colors, spacing, radius } = useTheme();
  const rows = cleanHours(hours);
  const today = new Date().getDay();
  return (
    <View style={{ gap: spacing.xxs }} accessibilityRole="list">
      {DAY_NAMES.map((name, day) => {
        const text = dayText(rows.find((h) => h.day === day));
        const isToday = day === today;
        return (
          <View
            key={name}
            accessible
            accessibilityLabel={`${name}${isToday ? " (today)" : ""}: ${text ?? "not listed"}`}
            style={{
              flexDirection: "row",
              alignItems: "center",
              minHeight: 40,
              paddingHorizontal: spacing.md,
              borderRadius: radius.md,
              backgroundColor: isToday ? alpha(color, "1A") : "transparent",
              borderWidth: isToday ? 1 : 0,
              borderColor: alpha(color, "55"),
            }}
          >
            <AppText variant="label" style={{ flex: 1, fontWeight: isToday ? "700" : "600" }}>
              {name}
              {isToday ? "  · today" : ""}
            </AppText>
            <AppText
              variant="label"
              style={{ fontVariant: ["tabular-nums"], color: text === "Closed" ? colors.danger : text ? colors.text : colors.textSubtle, fontWeight: text && text !== "Closed" ? "700" : "500" }}
            >
              {text ?? "Not listed"}
            </AppText>
          </View>
        );
      })}
    </View>
  );
}
