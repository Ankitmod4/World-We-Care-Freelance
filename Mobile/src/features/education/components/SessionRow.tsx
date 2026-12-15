/**
 * One class: a date tile, the title, when (device time, plus the teacher's
 * clock when their zone differs), how long, its status when it isn't
 * scheduled, why it was cancelled, and the description. Teachers get
 * actions on the right (`trailing`); `footer` goes under the details
 * (how to join the class).
 */
import type { ReactNode } from "react";
import { View } from "react-native";
import { useT } from "@/lib/i18n";
import { statusColors, useTheme } from "@/theme";
import { AppText, DateTile, StatusPill } from "@/ui";
import type { Education as Ed } from "@/types/api-types";
import { classWhen, clock, differentZone, durationLabel, zoneCity } from "../format";
import { SESSION_STATUS } from "../labels";

export interface SessionRowProps {
  session: Pick<Ed.Session, "title" | "description" | "startsAt" | "endsAt" | "durationMin" | "status" | "cancelledReason"> & { recorded?: boolean };
  /** The teacher's IANA zone: adds "19:00 in Lisbon" when it differs from the device. */
  timezone?: string | null;
  /** Course title above the class (My learning). */
  courseTitle?: string;
  divider?: boolean;
  trailing?: ReactNode;
  /** Hide the description (compact lists). */
  compact?: boolean;
  /** Under the details, e.g. how to join the class. */
  footer?: ReactNode;
  /** Under the whole row, full width (not beside the date): the teacher's action bar. */
  below?: ReactNode;
}

export function SessionRow({ session: s, timezone, courseTitle, divider, trailing, compact, footer, below }: SessionRowProps) {
  const { colors, spacing, scheme, gold } = useTheme();
  const t = useT();
  const d = new Date(s.startsAt);
  const cancelled = s.status === "CANCELLED";
  const done = s.status === "COMPLETED";
  const status = SESSION_STATUS[s.status];
  const teacherClock = differentZone(timezone) ? t("mobile.edu.teacherClock", "{time} in {city}", { time: clock(t, s.startsAt, timezone), city: zoneCity(timezone) }) : null;

  return (
    <View
      style={{
        gap: spacing.sm,
        paddingVertical: spacing.md - 2,
        borderBottomWidth: divider ? 1 : 0,
        borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
      }}
    >
    <View style={{ flexDirection: "row", gap: spacing.md, opacity: done ? 0.7 : 1 }}>
      <DateTile month={t.date(d, { month: "short" })} day={d.getDate()} weekday={t.date(d, { weekday: "short" })} color={gold} size={46} />
      <View style={{ flex: 1, gap: 2 }}>
        {courseTitle ? (
          <AppText style={{ color: gold, fontSize: 12, lineHeight: 16, fontWeight: "600", letterSpacing: 1, textTransform: "uppercase" }} numberOfLines={1}>
            {courseTitle}
          </AppText>
        ) : null}
        <AppText style={[{ fontSize: 15, lineHeight: 20, fontWeight: "600" }, cancelled ? { textDecorationLine: "line-through", color: colors.textMuted } : null]}>{s.title}</AppText>
        <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 18 }}>
          {classWhen(t, s.startsAt, s.endsAt)} · {durationLabel(t, s.durationMin)}
        </AppText>
        {teacherClock ? (
          <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
            {teacherClock}
          </AppText>
        ) : null}
        {s.status !== "SCHEDULED" || (s.recorded && !cancelled) ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginTop: spacing.xs }}>
            {s.status !== "SCHEDULED" ? <StatusPill label={t.msg(status.label)} color={status.color} /> : null}
            {s.recorded && !cancelled ? <StatusPill label={t("mobile.edu.rec.pill", "Recorded")} color={statusColors.danger} /> : null}
          </View>
        ) : null}
        {cancelled && s.cancelledReason ? (
          <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18, marginTop: spacing.xxs }}>
            “{s.cancelledReason}”
          </AppText>
        ) : null}
        {!compact && s.description && !cancelled ? (
          <AppText selectable style={{ fontSize: 14, lineHeight: 20, marginTop: spacing.xs }}>
            {s.description}
          </AppText>
        ) : null}
        {footer ? <View style={{ marginTop: spacing.sm }}>{footer}</View> : null}
      </View>
      {trailing ? <View style={{ alignSelf: "flex-start" }}>{trailing}</View> : null}
    </View>
    {below}
    </View>
  );
}
