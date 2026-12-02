import { View } from "react-native";
import { useT } from "@/lib/i18n";
import { alpha, useStatusColors, useTheme } from "@/theme";
import { AppText, StatusPill } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";
import { cleanHours, DAY_NAMES, dayText, openState } from "../format";

/** Open-now badge from the hours (device clock). Renders nothing when no hours are listed. */
export function OpenBadge({ hours }: { hours: readonly PM.PlaceOpeningHour[] | null | undefined }) {
  useT(); // re-render when the app language changes (openState translates via getT)
  const { fill } = useStatusColors();
  const s = openState(hours);
  if (s.state === "unknown") return null;
  return <StatusPill label={s.state === "open" ? `🟢 ${s.label}` : s.label} color={s.state === "open" ? fill.success : fill.neutral} />;
}

/** Sun–Sat table with today highlighted; days without a row say "Not listed". */
export function HoursTable({ hours, color }: { hours: readonly PM.PlaceOpeningHour[]; color: string }) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const rows = cleanHours(hours);
  const today = new Date().getDay();
  return (
    <View style={{ gap: spacing.xxs }} accessibilityRole="list">
      {DAY_NAMES.map((dayName, day) => {
        const name = t.msg(dayName);
        const h = rows.find((r) => r.day === day);
        const text = dayText(h);
        const closed = !!h?.closed;
        const isToday = day === today;
        return (
          <View
            key={dayName.key}
            accessible
            accessibilityLabel={
              isToday
                ? t("mobile.places.hoursRowTodayA11y", "{day} (today): {hours}", { day: name, hours: text ?? t("mobile.places.hoursNotListedLower", "not listed") })
                : t("mobile.places.hoursRowA11y", "{day}: {hours}", { day: name, hours: text ?? t("mobile.places.hoursNotListedLower", "not listed") })
            }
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
              {isToday ? t("mobile.places.hoursToday", "{day}  · today", { day: name }) : name}
            </AppText>
            <AppText
              variant="label"
              style={{ fontVariant: ["tabular-nums"], color: closed ? colors.danger : text ? colors.text : colors.textSubtle, fontWeight: text && !closed ? "700" : "500" }}
            >
              {text ?? t("mobile.places.hoursDayNotListed", "Not listed")}
            </AppText>
          </View>
        );
      })}
    </View>
  );
}
