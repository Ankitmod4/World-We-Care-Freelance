/**
 * Event building blocks (Design.md §7): the calendar date tile and the agenda
 * row card used by the calendar, "My events" and the Discover hub.
 */
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { getT, useT } from "@/lib/i18n";
import { statusColors, useTheme } from "@/theme";
import { AppText, Card, DateTile, StatusPill } from "@/ui";
import type { Content } from "@/types/api-types";
import { compact, dateBadge, eventWhen } from "../format";
import { eventIsPast, zonedShortTime, zonedWeekday } from "./EventZone";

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

/** Date tile (`<DateTile>`): violet tile, gold day number and weekday — in the event's zone. */
export function EventDateBadge({ iso, timezone, size = 60, onMedia }: EventDateBadgeProps) {
  const { gold } = useTheme();
  const { month, day } = dateBadge(iso, timezone);
  const weekday = zonedWeekday(iso, timezone);
  return <DateTile month={month} day={day} weekday={weekday} color={gold} size={size} onMedia={onMedia} />;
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

/** Event card from the designs: date tile, title, "9 AM · Nyali Beach"; status pills and a footer when given. */
export function EventRow({ event, onPress, pills, footer }: EventRowProps) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const full = eventIsFull(event);
  const past = eventIsPast(event.startsAt, event.endsAt);
  const when = eventWhen(event.startsAt, event.timezone, event.endsAt);
  const place = event.isOnline ? t("mobile.events.online", "Online") : event.venueName || event.city || t("mobile.events.venueTba", "Venue to be announced");
  const line = `${zonedShortTime(event.startsAt, event.timezone)} · ${place}`;
  const going = event.capacity
    ? t("mobile.events.goingWithPlaces", "{count} going · {places} places", { count: compact(event.rsvpCount), places: t.number(event.capacity) })
    : t("mobile.events.going", "{count} going", { count: compact(event.rsvpCount) });
  const cancelled = event.status === "CANCELLED";
  const showFull = full && !cancelled && !past;
  const spoken = [
    event.title,
    when,
    eventPlace(event),
    going,
    cancelled ? t("mobile.events.cancelled", "Cancelled") : showFull ? t("mobile.events.full", "Full") : null,
    onPress ? t("mobile.events.opensEvent", "Opens the event") : null,
  ]
    .filter(Boolean)
    .join(". ");

  const body = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md + 2 }}>
      <EventDateBadge iso={event.startsAt} timezone={event.timezone} size={46} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText style={[{ fontSize: 16.5, lineHeight: 22, fontWeight: "600" }, cancelled ? { textDecorationLine: "line-through", color: colors.textMuted } : null]}>{event.title}</AppText>
        <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19 }}>
          {line}
        </AppText>
        {pills || cancelled || showFull ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginTop: spacing.xs }}>
            {pills}
            {cancelled ? <StatusPill label={t("mobile.events.cancelled", "Cancelled")} color={statusColors.danger} /> : null}
            {showFull ? <StatusPill label={t("mobile.events.full", "Full")} color={statusColors.warning} /> : null}
          </View>
        ) : null}
      </View>
    </View>
  );

  if (footer) {
    return (
      <Card padding={spacing.md + 2} style={{ gap: spacing.md }}>
        <Pressable onPress={onPress} disabled={!onPress} accessibilityRole="button" accessibilityLabel={spoken} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
          {body}
        </Pressable>
        {footer}
      </Card>
    );
  }
  return (
    <Card onPress={onPress} accessibilityLabel={spoken} padding={spacing.md + 2}>
      {body}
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
