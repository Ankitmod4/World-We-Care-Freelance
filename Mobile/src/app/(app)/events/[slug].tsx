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
import { useSession } from "@/features/auth";
import { ReportButton } from "@/features/feed/components/ReportButton";
import { TranslateToggle, useTranslatedFields } from "@/features/feed";
import { DonateButton } from "@/features/money";
import { isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { openWebPath } from "@/lib/utils/web-path";
import { alpha, statusColors, useArea, useStatusColors, useTheme } from "@/theme";
import {
  AppText,
  Emoji,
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
  ProgressBar,
  SectionHeader,
  StatusPill,
  StickyBar,
  usePageGutter,
  type IconName,
} from "@/ui";
import type { Content } from "@/types/api-types";

const EVENT_FIELDS = ["title", "summary", "description"] as const;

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

const calendarStamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");

/** Capacity bar: green under 70 %, amber to 90 %, red above (Design.md §11). */
function CapacityBar({ count, capacity }: { count: number; capacity: number }) {
  const t = useT();
  const pct = Math.min(1, capacity > 0 ? count / capacity : 0);
  return (
    <ProgressBar
      value={pct}
      height={8}
      accessibilityLabel={t("mobile.events.placesTaken", "{count} of {capacity} places taken", { count: t.number(count), capacity: t.number(capacity) })}
    />
  );
}

/** Overlapping avatars + "Jane, Carlos and 23 others". */
function AttendeeStack({ attendees, total }: { attendees: Content.EventAttendee[]; total: number }) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("events");
  const shown = attendees.slice(0, 6);
  const names = attendees.slice(0, 2).map((x) => x.name.split(/\s+/)[0] ?? x.name);
  const others = Math.max(0, total - names.length);
  const sentence =
    names.length === 0
      ? t("mobile.events.going", "{count} going", { count: t.number(total) })
      : others > 0
        ? t.plural("mobile.events.namesAndOthers", others, { one: "{names} and {count} other", other: "{names} and {count} others" }, { names: names.join(", ") })
        : names.length === 2
          ? t("mobile.events.twoNames", "{first} and {second}", { first: names[0] ?? "", second: names[1] ?? "" })
          : (names[0] ?? "");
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
  const { colors, spacing, radius } = useTheme();
  const statusText = useStatusColors().text;
  const gutter = usePageGutter();
  const t = useT();
  const a = useArea("events");
  const qc = useQueryClient();
  const { event: e, attendees } = data;
  const me = useSession((s) => s.user);
  const catColor = eventCategoryColor(e.category, a.color);
  const cancelled = e.status === "CANCELLED";
  const past = eventIsPast(e.startsAt, e.endsAt);
  const tr = useTranslatedFields("event", e.id, EVENT_FIELDS);

  const send = useCallback(async (going: boolean) => {
    try {
      const r = await eventsApi.rsvp(e.id, going);
      return { on: r.going, count: r.rsvpCount };
    } catch (err) {
      // "This event is full" / "Event not found" (cancelled meanwhile): reload so the page shows the real state.
      void qc.invalidateQueries({ queryKey: contentKeys.events.detail(e.slug) });
      throw err;
    }
  }, [e.id, e.slug, qc]);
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
  // Same Google Calendar link as the website. The join link is only for people who are going.
  const addToCalendar = () => {
    const start = Date.parse(e.startsAt);
    const end = e.endsAt ? Date.parse(e.endsAt) : start + 2 * 60 * 60 * 1000;
    const where = e.isOnline ? ((rsvp.on && e.joinUrl) || t("mobile.events.online", "Online")) : address;
    void Linking.openURL(
      `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(e.title)}` +
        `&dates=${calendarStamp(start)}/${calendarStamp(end)}` +
        `&details=${encodeURIComponent([e.summary, url].filter(Boolean).join("\n\n"))}&location=${encodeURIComponent(where)}`,
    );
  };
  const joinOnline = () => {
    if (e.joinUrl) void WebBrowser.openBrowserAsync(e.joinUrl);
  };

  const blocked = cancelled || past || full;
  const status = cancelled
    ? t("mobile.events.statusCancelledRsvp", "This event was cancelled — RSVPs are closed.")
    : past
      ? t("mobile.events.statusEnded", "This event has ended.")
      : full
        ? t("mobile.events.statusFull", "It's full — every place is taken.")
        : rsvp.on
          ? t("mobile.events.statusGoing", "You're going! Tap again if your plans change.")
          : e.capacity
            ? t.plural("mobile.events.placesLeft", Math.max(0, e.capacity - rsvp.count), { one: "{count} place left", other: "{count} places left" })
            : t("mobile.events.statusLetHostKnow", "Let the host know you're coming.");

  const footer = (
    <StickyBar status={status} statusTone={rsvp.on && !blocked ? "success" : cancelled ? "danger" : "muted"}>
      {rsvp.on ? (
        <Button
          title={t("mobile.events.imGoing", "I'm going")}
          icon="event-available"
          variant="secondary"
          color={a.color}
          textColor={a.text}
          disabled={cancelled || past || rsvp.pending}
          onPress={() => void rsvp.toggle()}
          accessibilityLabel={t("mobile.events.imGoingA11y", "You're going. Tap to cancel your RSVP")}
          accessibilityState={{ selected: true, disabled: cancelled || past }}
        />
      ) : (
        <GradientButton
          title={full ? t("mobile.events.full", "Full") : t("mobile.events.rsvpButton", "RSVP · {count} going", { count: compact(rsvp.count) })}
          icon="event"
          gradient={[a.strong, a.deep]}
          disabled={blocked || rsvp.pending}
          onPress={() => void rsvp.toggle()}
          accessibilityLabel={full ? t("mobile.events.fullA11y", "The event is full") : t("mobile.events.rsvpA11y", "RSVP, I'm going")}
        />
      )}
    </StickyBar>
  );

  return (
    <Page
      area="events"
      title={tr.pick("title", e.title)}
      subtitle={e.hostNameSnapshot ? t("mobile.events.hostedBy", "Hosted by {name}", { name: e.hostNameSnapshot }) : undefined}
      back
      right={<IconButton icon="share" label={t("mobile.events.shareEvent", "Share this event")} tone="glass" onPress={share} />}
      footer={footer}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      {cancelled ? (
        <View
          accessibilityRole="alert"
          style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: alpha(statusColors.danger, "1F"), borderWidth: 1, borderColor: alpha(statusColors.danger, "55") }}
        >
          <Icon name="event-busy" size={22} color={statusText.danger} />
          <View style={{ flex: 1 }}>
            <AppText variant="label" style={{ color: statusText.danger, fontWeight: "700" }}>
              {t("mobile.events.cancelledTitle", "This event was cancelled")}
            </AppText>
            <AppText variant="caption" tone="muted">
              {t("mobile.events.cancelledMessage", "The organisers called it off. Everyone who RSVP'd has been told.")}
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
        {e.category ? <StatusPill emoji={e.category.emoji} label={e.category.name} color={catColor} /> : null}
        {e.isOnline ? <StatusPill label={t("mobile.events.online", "Online")} color={a.text} /> : null}
        {past && !cancelled ? <StatusPill label={t("mobile.events.ended", "Ended")} color={statusColors.neutral} /> : null}
        {full && !cancelled && !past ? <StatusPill label={t("mobile.events.full", "Full")} color={statusColors.warning} /> : null}
        {rsvp.on ? <StatusPill label={t("mobile.events.youreGoing", "You're going")} color={statusColors.success} /> : null}
      </View>

      <TranslateToggle tr={tr} color={a.text} />

      {e.summary ? (
        <View style={{ borderLeftWidth: 3, borderLeftColor: a.color, paddingLeft: spacing.md }}>
          <AppText variant="lede" tone="muted">
            {tr.pick("summary", e.summary)}
          </AppText>
        </View>
      ) : null}

      <Card padding={spacing.lg} style={{ gap: spacing.lg }}>
        <Essential icon="schedule" value={eventWhen(e.startsAt, e.timezone, e.endsAt)} sub={t("mobile.events.timesIn", "Times in {zone}", { zone: zoneLabel(e.timezone, e.startsAt) })}>
          {cancelled || past ? null : (
            <View style={{ flexDirection: "row", marginTop: spacing.xs }}>
              <Button title={t("mobile.events.addToCalendar", "Add to calendar")} icon="event" size="sm" variant="tonal" color={a.color} textColor={a.text} onPress={addToCalendar} />
            </View>
          )}
        </Essential>
        {e.isOnline ? (
          <Essential
            icon="videocam"
            value={t("mobile.events.onlineEvent", "Online event")}
            sub={
              rsvp.on
                ? e.joinUrl
                  ? t("mobile.events.joinLinkReady", "Here's your link — see you there.")
                  : rsvp.pending || refreshing // the link arrives once the RSVP is saved
                    ? t("mobile.events.joinLinkLoading", "Getting your link…")
                    : t("mobile.events.joinLinkMissing", "The host hasn't added a link yet.")
                : t("mobile.events.rsvpForLink", "RSVP to get the join link.")
            }
          >
            {rsvp.on && e.joinUrl && !cancelled ? (
              <View style={{ flexDirection: "row", marginTop: spacing.xs }}>
                <Button
                  title={t("mobile.events.joinOnline", "Join online")}
                  icon="open-in-new"
                  size="sm"
                  variant="tonal"
                  color={a.color}
                  textColor={a.text}
                  onPress={joinOnline}
                  accessibilityLabel={t("mobile.events.joinOnlineA11y", "Join the event online")}
                />
              </View>
            ) : null}
          </Essential>
        ) : (
          <Essential icon="place" value={e.venueName ?? e.addressLine ?? t("mobile.events.venueTba", "Venue to be announced")} sub={[e.venueName ? e.addressLine : null, e.city].filter(Boolean).join(", ") || undefined}>
            {address ? (
              <View style={{ flexDirection: "row", marginTop: spacing.xs }}>
                <Button
                  title={t("mobile.events.openInMaps", "Open in maps")}
                  icon="map"
                  size="sm"
                  variant="tonal"
                  color={a.color}
                  textColor={a.text}
                  onPress={openMaps}
                  accessibilityLabel={t("mobile.events.openInMapsA11y", "Open {address} in maps", { address })}
                />
              </View>
            ) : null}
          </Essential>
        )}
        <Essential
          icon="groups"
          value={
            e.capacity
              ? t("mobile.events.placesTaken", "{count} of {capacity} places taken", { count: compact(rsvp.count), capacity: t.number(e.capacity) })
              : t("mobile.events.going", "{count} going", { count: compact(rsvp.count) })
          }
          sub={e.capacity ? undefined : t("mobile.events.noLimit", "No limit on places")}
        >
          {e.capacity ? (
            <View style={{ marginTop: spacing.xs }}>
              <CapacityBar count={rsvp.count} capacity={e.capacity} />
            </View>
          ) : null}
        </Essential>
      </Card>

      {e.room ? (
        <Card color={a.color} tinted onPress={() => openWebPath(`/chatrooms/${e.room?.slug ?? ""}`)} accessibilityLabel={t("mobile.events.joinChatA11y", "Join the chat: {name}", { name: e.room.name })}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <Emoji size="lg">
              💬
            </Emoji>
            <View style={{ flex: 1 }}>
              <AppText variant="cardTitle">{t("mobile.events.joinChat", "Join the chat")}</AppText>
              <AppText variant="caption" tone="muted">
                {t("mobile.events.chatHint", "{name} · say hi before you meet", { name: e.room.name })}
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
          accessibilityLabel={
            e.hostUserId
              ? t("mobile.events.hostedByOpensA11y", "Hosted by {name}. Opens their profile", { name: e.hostNameSnapshot })
              : t("mobile.events.hostedBy", "Hosted by {name}", { name: e.hostNameSnapshot })
          }
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 44, transform: [{ scale: pressed ? 0.98 : 1 }] })}
        >
          <Avatar uri={e.hostAvatarSnapshot} name={e.hostNameSnapshot} size={44} ringColor={a.color} color={a.text} />
          <View style={{ flex: 1 }}>
            <AppText variant="micro" style={{ color: a.text, textTransform: "uppercase" }}>
              {t("mobile.events.yourHost", "Your host")}
            </AppText>
            <AppText variant="cardTitle">{e.hostNameSnapshot}</AppText>
          </View>
          {e.hostUserId ? <Icon name="chevron-right" size={22} /> : null}
        </Pressable>
      ) : null}

      <View style={{ gap: spacing.md }}>
        <SectionHeader emoji="🙋" title={t("mobile.events.whosGoing", "Who's going · {count}", { count: compact(rsvp.count) })} />
        {attendees.length ? (
          <>
            <AttendeeStack attendees={attendees} total={rsvp.count} />
            <View style={{ gap: spacing.xs }}>
              {attendees.map((p) => (
                <Pressable
                  key={p.userId}
                  onPress={() => router.push(`/u/${p.userId}`)}
                  accessibilityRole="button"
                  accessibilityLabel={t("mobile.events.opensProfileA11y", "{name}. Opens their profile", { name: p.name })}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 44, paddingVertical: spacing.xxs, opacity: pressed ? 0.7 : 1 })}
                >
                  <Avatar uri={p.avatar} name={p.name} size={36} color={a.text} />
                  <AppText variant="label" style={{ flex: 1 }}>
                    {p.name}
                  </AppText>
                  {p.userId === e.hostUserId ? <StatusPill label={t("mobile.events.hostPill", "Host")} color={a.text} /> : null}
                </Pressable>
              ))}
            </View>
            {rsvp.count > attendees.length ? (
              <AppText variant="caption" tone="muted">
                {t("mobile.events.andMore", "and {count} more", { count: compact(rsvp.count - attendees.length) })}
              </AppText>
            ) : null}
          </>
        ) : (
          <AppText tone="muted">{past || cancelled ? t("mobile.events.nobodyRsvpd", "Nobody RSVP'd.") : t("mobile.events.noOneYet", "No one yet — be the first to say you're going!")}</AppText>
        )}
      </View>

      {e.description.trim() ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader emoji="📝" title={t("mobile.events.about", "About this event")} />
          <Markdown text={tr.pick("description", e.description)} color={a.text} />
        </View>
      ) : null}

      {e.photos?.length ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader emoji="📸" title={t("mobile.events.photosCount", "Photos · {count}", { count: e.photos.length })} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gutter }} contentContainerStyle={{ gap: spacing.md, paddingHorizontal: gutter }}>
            {e.photos.map((p, i) => {
              const src = mediaUrl(p.url);
              return src ? (
                <Image
                  key={`${p.url}-${i}`}
                  source={src}
                  accessibilityLabel={p.alt || t("mobile.events.photoN", "Event photo {n}", { n: i + 1 })}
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

      {me && me.id !== e.hostUserId ? <ReportButton kind="EVENT" id={e.id} /> : null}
    </Page>
  );
}

export default function EventDetailScreen() {
  const t = useT();
  const a = useArea("events");
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const q = useEvent(slug);

  if (q.isPending) return <LoadingView />;
  if (q.isError) {
    if (isApiError(q.error) && q.error.status === 404) {
      return (
        <Page area="events" title={t("mobile.events.notFoundTitle", "Event not found")} back>
          <EmptyState
            emoji="📅"
            title={t("mobile.events.missingTitle", "This event isn't here")}
            message={t("mobile.events.missingMessage", "It may still be waiting for review, or it was removed.")}
            color={a.color}
            actionLabel={t("mobile.events.browseEvents", "Browse events")}
            onAction={() => router.replace("/events")}
          />
        </Page>
      );
    }
    return <ErrorView error={q.error} onRetry={() => void q.refetch()} />;
  }
  return <EventDetailView data={q.data} refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />;
}
