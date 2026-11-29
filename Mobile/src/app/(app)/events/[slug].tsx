import { useCallback, type ReactNode } from "react";
import { Linking, Pressable, ScrollView, Share, View } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useQueryClient } from "@tanstack/react-query";
import { compact, contentKeys, Cover, eventsApi, eventWhen, useEvent, useOptimisticToggle } from "@/features/content";
import { EventDateBadge, eventCategoryColor, eventIsFull } from "@/features/content/components/EventCard";
import { eventIsPast, zoneLabel } from "@/features/content/components/EventZone";
import { env } from "@/config/env";
import { DonateButton } from "@/features/money";
import { isApiError } from "@/lib/api";
import { mediaUrl } from "@/lib/utils/media";
import { openWebPath } from "@/lib/utils/web-path";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import {
  AppText,
  Avatar,
  Button,
  Card,
  EmptyState,
  ErrorView,
  GradientButton,
  Icon,
  IconButton,
  LoadingView,
  Markdown,
  Page,
  SectionHeader,
  StatusPill,
  StickyBar,
  type IconName,
} from "@/ui";
import type { Content } from "@/types/api-types";

/** Essentials row (Design.md §11): tinted icon square, bold value, muted sub-line. */
function Essential({ icon, value, sub, children }: { icon: IconName; value: string; sub?: string; children?: ReactNode }) {
  const { spacing, radius } = useTheme();
  const a = useArea("events");
  return (
    <View style={{ flexDirection: "row", gap: spacing.md }}>
      <View style={{ width: 36, height: 36, borderRadius: radius.md, backgroundColor: alpha(a.color, "1F"), alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={20} color={a.text} />
      </View>
      <View style={{ flex: 1, gap: spacing.xxs }}>
        <AppText variant="label" style={{ fontWeight: "700" }}>
          {value}
        </AppText>
        {sub ? (
          <AppText variant="caption" tone="muted">
            {sub}
          </AppText>
        ) : null}
        {children}
      </View>
    </View>
  );
}

/** Capacity bar: green under 70 %, amber to 90 %, red above (Design.md §11). */
function CapacityBar({ count, capacity }: { count: number; capacity: number }) {
  const { colors, radius } = useTheme();
  const pct = Math.min(1, capacity > 0 ? count / capacity : 0);
  const color = pct < 0.7 ? statusColors.success : pct < 0.9 ? statusColors.warning : statusColors.danger;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`${count} of ${capacity} places taken`}
      accessibilityValue={{ min: 0, max: capacity, now: Math.min(count, capacity) }}
      style={{ height: 8, borderRadius: radius.pill, backgroundColor: colors.surfaceMuted, overflow: "hidden", borderWidth: 1, borderColor: colors.border }}
    >
      <View style={{ width: `${Math.round(pct * 100)}%`, height: "100%", backgroundColor: color, borderRadius: radius.pill }} />
    </View>
  );
}

/** Overlapping avatars + "Jane, Carlos and 23 others". */
function AttendeeStack({ attendees, total }: { attendees: Content.EventAttendee[]; total: number }) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("events");
  const shown = attendees.slice(0, 6);
  const names = attendees.slice(0, 2).map((x) => x.name.split(/\s+/)[0] ?? x.name);
  const others = Math.max(0, total - names.length);
  const sentence = names.length === 0 ? `${total} going` : others > 0 ? `${names.join(", ")} and ${others} other${others === 1 ? "" : "s"}` : names.join(" and ");
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
      <View style={{ flexDirection: "row" }}>
        {shown.map((x, i) => (
          <View key={x.userId} style={{ marginLeft: i === 0 ? 0 : -10, borderRadius: radius.pill, borderWidth: 2, borderColor: colors.ground }}>
            <Avatar uri={x.avatar} name={x.name} size={32} color={a.text} />
          </View>
        ))}
      </View>
      <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
        {sentence}
      </AppText>
    </View>
  );
}

function EventDetailView({ data, refreshing, onRefresh }: { data: Content.EventDetailResponse; refreshing: boolean; onRefresh: () => void }) {
  const { colors, spacing, radius, typography } = useTheme();
  const a = useArea("events");
  const qc = useQueryClient();
  const { event: e, attendees } = data;
  const catColor = eventCategoryColor(e.category, a.color);
  const cancelled = e.status === "CANCELLED";
  const past = eventIsPast(e.startsAt, e.endsAt);

  const send = useCallback(async () => {
    const r = await eventsApi.rsvp(e.id);
    return { on: r.going, count: r.rsvpCount };
  }, [e.id]);
  const settled = useCallback(() => {
    void qc.invalidateQueries({ queryKey: contentKeys.events.mine });
    void qc.invalidateQueries({ queryKey: contentKeys.events.all });
  }, [qc]);
  const rsvp = useOptimisticToggle({ on: e.going, count: e.rsvpCount }, send, settled);

  const full = !rsvp.on && eventIsFull({ capacity: e.capacity, rsvpCount: rsvp.count });
  const address = [e.venueName, e.addressLine, e.city].filter(Boolean).join(", ");
  const url = `${env.apiUrl}/events/${e.slug}`;

  const share = () => {
    void Share.share({ title: e.title, message: `${e.title} — ${eventWhen(e.startsAt, e.timezone, e.endsAt)}\n${url}`, url });
  };
  const openMaps = () => {
    void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`);
  };
  const joinOnline = () => {
    if (e.joinUrl) void WebBrowser.openBrowserAsync(e.joinUrl);
  };

  const blocked = cancelled || past || full;
  const status = cancelled
    ? "This event was cancelled — RSVPs are closed."
    : past
      ? "This event has ended."
      : full
        ? "It's full — every place is taken."
        : rsvp.on
          ? "You're going! 🎉 Tap again if your plans change."
          : e.capacity
            ? `${Math.max(0, e.capacity - rsvp.count)} place${e.capacity - rsvp.count === 1 ? "" : "s"} left`
            : "Let the host know you're coming.";

  const footer = (
    <StickyBar status={status} statusTone={rsvp.on && !blocked ? "success" : cancelled ? "danger" : "muted"}>
      {rsvp.on ? (
        <Button
          title="I'm going ✓"
          icon="event-available"
          variant="secondary"
          color={a.color}
          textColor={a.text}
          disabled={cancelled || past || rsvp.pending}
          onPress={() => void rsvp.toggle()}
          accessibilityLabel="You're going. Tap to cancel your RSVP"
          accessibilityState={{ selected: true, disabled: cancelled || past }}
        />
      ) : (
        <GradientButton
          title={full ? "Full" : `RSVP · ${compact(rsvp.count)} going`}
          icon="event"
          gradient={[a.strong, a.deep]}
          disabled={blocked || rsvp.pending}
          onPress={() => void rsvp.toggle()}
          accessibilityLabel={full ? "The event is full" : "RSVP, I'm going"}
        />
      )}
    </StickyBar>
  );

  return (
    <Page
      area="events"
      title={`${e.title} ${e.category?.emoji ?? a.emoji}`}
      subtitle={e.hostNameSnapshot ? `Hosted by ${e.hostNameSnapshot}` : undefined}
      back
      right={<IconButton icon="share" label="Share this event" tone="glass" onPress={share} />}
      footer={footer}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      {cancelled ? (
        <View
          accessibilityRole="alert"
          style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: alpha(statusColors.danger, "1F"), borderWidth: 1, borderColor: alpha(statusColors.danger, "55") }}
        >
          <Icon name="event-busy" size={22} color={statusColors.danger} />
          <View style={{ flex: 1 }}>
            <AppText variant="label" style={{ color: statusColors.danger, fontWeight: "700" }}>
              This event was cancelled
            </AppText>
            <AppText variant="caption" tone="muted">
              The organisers called it off. Everyone who RSVP'd has been told.
            </AppText>
          </View>
        </View>
      ) : null}

      <Cover uri={e.coverUrl} emoji={e.category?.emoji ?? a.emoji} palette={a} aspectRatio={16 / 10} rounded={radius.xl} alt={e.title}>
        <View style={{ position: "absolute", top: spacing.md, left: spacing.md }}>
          <EventDateBadge iso={e.startsAt} timezone={e.timezone} size={64} />
        </View>
      </Cover>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {e.category ? <StatusPill label={`${e.category.emoji ? `${e.category.emoji} ` : ""}${e.category.name}`} color={catColor} /> : null}
        {e.isOnline ? <StatusPill label="Online" color={a.text} /> : null}
        {past && !cancelled ? <StatusPill label="Ended" color={statusColors.neutral} /> : null}
        {full && !cancelled && !past ? <StatusPill label="Full" color={statusColors.warning} /> : null}
        {rsvp.on ? <StatusPill label="You're going" color={statusColors.success} /> : null}
      </View>

      {e.summary ? (
        <View style={{ borderLeftWidth: 3, borderLeftColor: a.color, paddingLeft: spacing.md }}>
          <AppText style={{ ...typography.body, fontStyle: "italic", color: colors.textMuted }}>{e.summary}</AppText>
        </View>
      ) : null}

      <Card padding={spacing.lg} style={{ gap: spacing.lg }}>
        <Essential icon="schedule" value={eventWhen(e.startsAt, e.timezone, e.endsAt)} sub={`Times in ${zoneLabel(e.timezone, e.startsAt)}`} />
        {e.isOnline ? (
          <Essential
            icon="videocam"
            value="Online event"
            sub={rsvp.on ? (e.joinUrl ? "Here's your link — see you there." : "The host hasn't added a link yet.") : "RSVP to get the join link."}
          >
            {rsvp.on && e.joinUrl && !cancelled ? (
              <View style={{ flexDirection: "row", marginTop: spacing.xs }}>
                <Button title="Join online" icon="open-in-new" size="sm" variant="tonal" color={a.color} textColor={a.text} onPress={joinOnline} accessibilityLabel="Join the event online" />
              </View>
            ) : null}
          </Essential>
        ) : (
          <Essential icon="place" value={e.venueName ?? e.addressLine ?? "Venue to be announced"} sub={[e.venueName ? e.addressLine : null, e.city].filter(Boolean).join(", ") || undefined}>
            {address ? (
              <View style={{ flexDirection: "row", marginTop: spacing.xs }}>
                <Button title="Open in maps" icon="map" size="sm" variant="tonal" color={a.color} textColor={a.text} onPress={openMaps} accessibilityLabel={`Open ${address} in maps`} />
              </View>
            ) : null}
          </Essential>
        )}
        <Essential icon="groups" value={e.capacity ? `${compact(rsvp.count)} of ${e.capacity} places taken` : `${compact(rsvp.count)} going`} sub={e.capacity ? undefined : "No limit on places"}>
          {e.capacity ? (
            <View style={{ marginTop: spacing.xs }}>
              <CapacityBar count={rsvp.count} capacity={e.capacity} />
            </View>
          ) : null}
        </Essential>
      </Card>

      {e.room ? (
        <Card color={a.color} tinted onPress={() => openWebPath(`/chatrooms/${e.room?.slug ?? ""}`)} accessibilityLabel={`Join the chat: ${e.room.name}`}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <AppText style={{ fontSize: 26, lineHeight: 32 }} accessibilityElementsHidden importantForAccessibility="no">
              💬
            </AppText>
            <View style={{ flex: 1 }}>
              <AppText variant="cardTitle">Join the chat</AppText>
              <AppText variant="caption" tone="muted" numberOfLines={1}>
                {e.room.name} · say hi before you meet
              </AppText>
            </View>
            <Icon name="chevron-right" size={24} color={a.text} />
          </View>
        </Card>
      ) : null}

      <DonateButton kind="event" id={e.id} name={e.title} slug={e.slug} when={e.status === "APPROVED" && !past} />

      {e.hostNameSnapshot ? (
        <Pressable
          disabled={!e.hostUserId}
          onPress={() => e.hostUserId && router.push(`/u/${e.hostUserId}`)}
          accessibilityRole={e.hostUserId ? "button" : "text"}
          accessibilityLabel={`Hosted by ${e.hostNameSnapshot}${e.hostUserId ? ". Opens their profile" : ""}`}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 44, transform: [{ scale: pressed ? 0.98 : 1 }] })}
        >
          <Avatar uri={e.hostAvatarSnapshot} name={e.hostNameSnapshot} size={44} ringColor={a.color} color={a.text} />
          <View style={{ flex: 1 }}>
            <AppText variant="micro" style={{ color: a.text, textTransform: "uppercase" }}>
              Your host
            </AppText>
            <AppText variant="cardTitle">{e.hostNameSnapshot}</AppText>
          </View>
          {e.hostUserId ? <Icon name="chevron-right" size={22} /> : null}
        </Pressable>
      ) : null}

      <View style={{ gap: spacing.md }}>
        <SectionHeader title={`🙋 Who's going · ${compact(rsvp.count)}`} />
        {attendees.length ? (
          <>
            <AttendeeStack attendees={attendees} total={rsvp.count} />
            <View style={{ gap: spacing.xs }}>
              {attendees.map((p) => (
                <Pressable
                  key={p.userId}
                  onPress={() => router.push(`/u/${p.userId}`)}
                  accessibilityRole="button"
                  accessibilityLabel={`${p.name}. Opens their profile`}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 44, paddingVertical: spacing.xxs, opacity: pressed ? 0.7 : 1 })}
                >
                  <Avatar uri={p.avatar} name={p.name} size={36} color={a.text} />
                  <AppText variant="label" style={{ flex: 1 }} numberOfLines={1}>
                    {p.name}
                  </AppText>
                  {p.userId === e.hostUserId ? <StatusPill label="Host" color={a.text} /> : null}
                </Pressable>
              ))}
            </View>
            {rsvp.count > attendees.length ? (
              <AppText variant="caption" tone="muted">
                and {compact(rsvp.count - attendees.length)} more
              </AppText>
            ) : null}
          </>
        ) : (
          <AppText tone="muted">{past || cancelled ? "Nobody RSVP'd." : "No one yet — be the first to say you're going! ✨"}</AppText>
        )}
      </View>

      {e.description.trim() ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader title="📝 About this event" />
          <Markdown text={e.description} color={a.text} />
        </View>
      ) : null}

      {e.photos?.length ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader title={`📸 Photos · ${e.photos.length}`} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md }}>
            {e.photos.map((p, i) => {
              const src = mediaUrl(p.url);
              return src ? (
                <Image
                  key={`${p.url}-${i}`}
                  source={src}
                  accessibilityLabel={p.alt || `Event photo ${i + 1}`}
                  style={{ width: 220, aspectRatio: 4 / 3, borderRadius: radius.lg, backgroundColor: colors.surfaceMuted }}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={150}
                />
              ) : null;
            })}
          </ScrollView>
        </View>
      ) : null}
    </Page>
  );
}

export default function EventDetailScreen() {
  const a = useArea("events");
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const q = useEvent(slug);

  if (q.isPending) return <LoadingView />;
  if (q.isError) {
    if (isApiError(q.error) && q.error.status === 404) {
      return (
        <Page area="events" title="Event not found 🔍" back>
          <EmptyState
            emoji="📅"
            title="This event isn't here"
            message="It may still be waiting for review, or it was removed."
            color={a.color}
            actionLabel="Browse events"
            onAction={() => router.replace("/events")}
          />
        </Page>
      );
    }
    return <ErrorView error={q.error} onRetry={() => void q.refetch()} />;
  }
  return <EventDetailView data={q.data} refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />;
}
