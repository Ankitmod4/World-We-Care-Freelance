/**
 * Event building blocks (Design.md §7): the calendar date tile and the agenda
 * row card used by the calendar, "My events" and the Discover hub.
 */
import type { ReactNode } from "react";
import { View } from "react-native";
import { getT, useT } from "@/lib/i18n";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Card, DateTile, Icon, StatusPill } from "@/ui";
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
  /** Dark backing and white text, for sitting on a photo. */
  onMedia?: boolean;
}

/** Date tile (`<DateTile>`): coloured month band, big day number, tiny weekday — in the event's zone. */
export function EventDateBadge({ iso, timezone, size = 60, onMedia }: EventDateBadgeProps) {
  const a = useArea("events");
  const { month, day } = dateBadge(iso, timezone);
  const weekday = zonedWeekday(iso, timezone);
  return <DateTile month={month} day={day} weekday={weekday} color={a.strong} size={size} onMedia={onMedia} />;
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

/** Event card: wide cover with the date on it, then pills, title, when, where and who's going. */
export function EventRow({ event, onPress, pills, footer }: EventRowProps) {
  const { colors, spacing, radius } = useTheme();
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

  const line = (icon: "schedule" | "place" | "videocam" | "groups", text: string) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
      <Icon name={icon} size={15} color={a.text} />
      <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
        {text}
      </AppText>
    </View>
  );
  const cancelled = event.status === "CANCELLED";
  const showFull = full && !cancelled && !past;

  return (
    <Card onPress={onPress} color={a.color} accessibilityLabel={spoken} padding={0} style={{ overflow: "hidden", gap: 0 }}>
      <Cover uri={event.coverUrl} emoji={event.category?.emoji ?? a.emoji} palette={a} aspectRatio={16 / 8} rounded={0} alt={event.title} thumb>
        <View style={{ position: "absolute", top: spacing.sm, left: spacing.sm, right: spacing.sm, flexDirection: "row", alignItems: "flex-start", gap: spacing.xs }}>
          <EventDateBadge iso={event.startsAt} timezone={event.timezone} size={52} onMedia />
          <View style={{ flex: 1 }} />
          {cancelled || showFull ? (
            <View style={{ borderRadius: radius.pill, backgroundColor: colors.surface }}>
              {cancelled ? (
                <StatusPill label={t("mobile.events.cancelled", "Cancelled")} color={statusColors.danger} />
              ) : (
                <StatusPill label={t("mobile.events.full", "Full")} color={statusColors.warning} />
              )}
            </View>
          ) : null}
        </View>
      </Cover>

      <View style={{ padding: spacing.md, gap: spacing.xs }}>
        {pills || event.category ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginBottom: spacing.xxs }}>
            {pills}
            {event.category ? <StatusPill emoji={event.category.emoji} label={event.category.name} color={catColor} /> : null}
          </View>
        ) : null}
        <AppText variant="cardTitle" style={cancelled ? { textDecorationLine: "line-through", color: colors.textMuted } : undefined}>
          {event.title}
        </AppText>
        {line("schedule", when)}
        {line(event.isOnline ? "videocam" : "place", place)}
        {line("groups", going)}
        {footer}
      </View>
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
