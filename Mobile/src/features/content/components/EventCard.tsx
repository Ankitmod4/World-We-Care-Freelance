/**
 * Event building blocks (Design.md §7): the calendar date tile and the agenda
 * row card used by the calendar, "My events" and the Discover hub.
 */
import type { ReactNode } from "react";
import { View } from "react-native";
import { getT, useT } from "@/lib/i18n";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Card, Icon, StatusPill } from "@/ui";
import type { Content } from "@/types/api-types";
import { compact, dateBadge, eventWhen } from "../format";
import { Cover } from "./Cover";
import { eventIsPast, zonedWeekday } from "./EventZone";

const HEX6 = /^#[0-9a-f]{6}$/i;

/** A category's own colour when it is a usable #RRGGBB, else the events colour. */
export function eventCategoryColor(category: { color: string | null } | null | undefined, fallback: string): string {
  return category?.color && HEX6.test(category.color) ? category.color : fallback;
}

/** "Juhu Beach · Mumbai", "Online", or null. */
export function eventPlace(e: { isOnline: boolean; venueName: string | null; city: string | null }): string {
  const t = getT();
  if (e.isOnline) return t("mobile.events.online", "Online");
  return [e.venueName, e.city].filter(Boolean).join(" · ") || t("mobile.events.venueTba", "Venue to be announced");
}

/** True when the event has a capacity and every place is taken. */
export function eventIsFull(e: { capacity: number | null; rsvpCount: number }): boolean {
  return e.capacity !== null && e.capacity > 0 && e.rsvpCount >= e.capacity;
}

export interface EventDateBadgeProps {
  iso: string;
  timezone?: string | null;
  /** Tile width; height follows. */
  size?: number;
}

/** Date tile: coloured month band, big day number, tiny weekday — in the event's zone. */
export function EventDateBadge({ iso, timezone, size = 60 }: EventDateBadgeProps) {
  const { colors, radius } = useTheme();
  const a = useArea("events");
  const { month, day } = dateBadge(iso, timezone);
  const weekday = zonedWeekday(iso, timezone);
  return (
    <View
      accessible
      accessibilityLabel={`${weekday} ${day} ${month}`}
      style={{ width: size, borderRadius: radius.md + 2, overflow: "hidden", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}
    >
      <View style={{ backgroundColor: a.strong, paddingVertical: 2, alignItems: "center" }}>
        <AppText style={{ fontSize: 11, lineHeight: 14, fontWeight: "800", letterSpacing: 0.8, color: colors.onHero }}>{month}</AppText>
      </View>
      <View style={{ alignItems: "center", paddingTop: 2, paddingBottom: 4 }}>
        <AppText style={{ fontSize: Math.round(size * 0.4), lineHeight: Math.round(size * 0.48), fontWeight: "800", fontVariant: ["tabular-nums"] }}>{day}</AppText>
        <AppText style={{ fontSize: 9, lineHeight: 11, fontWeight: "700", letterSpacing: 0.6, color: colors.textMuted }}>{weekday}</AppText>
      </View>
    </View>
  );
}

/** The fields an agenda row needs — shared by EventCard and MyHostedEvent. */
export type EventRowData = Pick<
  Content.EventCard,
  "id" | "slug" | "title" | "coverUrl" | "startsAt" | "endsAt" | "timezone" | "isOnline" | "venueName" | "city" | "capacity" | "rsvpCount" | "status" | "category"
>;

export interface EventRowProps {
  event: EventRowData;
  onPress?: () => void;
  /** Extra pills (status) shown with the category pill. */
  pills?: ReactNode;
  /** Content under the meta lines (e.g. a rejection reason). */
  footer?: ReactNode;
}

/** Agenda row: date tile · title, when, where, pills · cover thumbnail. */
export function EventRow({ event, onPress, pills, footer }: EventRowProps) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const a = useArea("events");
  const catColor = eventCategoryColor(event.category, a.color);
  const full = eventIsFull(event);
  const past = eventIsPast(event.startsAt, event.endsAt);
  const when = eventWhen(event.startsAt, event.timezone, event.endsAt);
  const place = eventPlace(event);
  const going = event.capacity
    ? t("mobile.events.goingWithPlaces", "{count} going · {places} places", { count: compact(event.rsvpCount), places: t.number(event.capacity) })
    : t("mobile.events.going", "{count} going", { count: compact(event.rsvpCount) });
  const spoken = [
    event.title,
    when,
    place,
    going,
    event.status === "CANCELLED" ? t("mobile.events.cancelled", "Cancelled") : null,
    onPress ? t("mobile.events.opensEvent", "Opens the event") : null,
  ]
    .filter(Boolean)
    .join(". ");

  return (
    <Card
      onPress={onPress}
      color={a.color}
      accessibilityLabel={spoken}
    >
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        <EventDateBadge iso={event.startsAt} timezone={event.timezone} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <AppText variant="cardTitle" numberOfLines={2} style={event.status === "CANCELLED" ? { textDecorationLine: "line-through", color: colors.textMuted } : undefined}>
            {event.title}
          </AppText>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
            <Icon name="schedule" size={14} color={a.text} />
            <AppText variant="caption" tone="muted" numberOfLines={1} style={{ flex: 1 }}>
              {when}
            </AppText>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
            <Icon name={event.isOnline ? "videocam" : "place"} size={14} color={a.text} />
            <AppText variant="caption" tone="muted" numberOfLines={1} style={{ flex: 1 }}>
              {place}
            </AppText>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
            <Icon name="groups" size={14} color={a.text} />
            <AppText variant="caption" tone="muted" numberOfLines={1}>
              {going}
            </AppText>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginTop: spacing.xxs }}>
            {pills}
            {event.category ? <StatusPill label={`${event.category.emoji ? `${event.category.emoji} ` : ""}${event.category.name}`} color={catColor} /> : null}
            {event.status === "CANCELLED" ? <StatusPill label={t("mobile.events.cancelled", "Cancelled")} color={statusColors.danger} /> : null}
            {full && event.status !== "CANCELLED" && !past ? <StatusPill label={t("mobile.events.full", "Full")} color={statusColors.warning} /> : null}
          </View>
        </View>
        <Cover uri={event.coverUrl} emoji={event.category?.emoji ?? a.emoji} palette={a} size={64} rounded={12} />
      </View>
      {footer}
    </Card>
  );
}

export interface EventCardProps {
  event: Content.EventCard;
  onPress?: () => void;
}

/** Calendar card for one event (stable public signature — used by Discover). */
export function EventCard({ event, onPress }: EventCardProps) {
  return <EventRow event={event} onPress={onPress} />;
}
