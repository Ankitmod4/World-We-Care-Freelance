import { useCallback } from "react";
import { Linking, Pressable, ScrollView, Share, View } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useQueryClient } from "@tanstack/react-query";
import { compact, contentKeys, eventsApi, eventWhen, useEvent, useOptimisticToggle } from "@/features/content";
import { eventIsFull } from "@/features/content/components/EventCard";
import { deviceTimeZone, eventIsPast, zonedLongWhen, zoneLabel } from "@/features/content/components/EventZone";
import { useCountryName } from "@/features/content/components/PetitionCard";
import { DetailScroll, PhotoHero, TileRow } from "@/features/money/components/CauseKit";
import { env } from "@/config/env";
import { useSession } from "@/features/auth";
import { ReportButton } from "@/features/feed/components/ReportButton";
import { TranslateToggle, useTranslatedFields } from "@/features/feed";
import { DonateButton } from "@/features/money";
import { isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { openWebPath } from "@/lib/utils/web-path";
import { alpha, statusColors, useStatusColors, useTheme } from "@/theme";
import { AppText, Avatar, Button, Card, EmptyState, ErrorView, Icon, IconButton, Markdown, Page, PageSkeleton, ProgressBar, SectionHeader, StatusPill, usePageGutter } from "@/ui";
import type { Content } from "@/types/api-types";

const EVENT_FIELDS = ["title", "summary", "description"] as const;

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
            <Avatar uri={x.avatar} name={x.name} size={32} />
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
  const { colors, spacing, radius, typography, gold } = useTheme();
  const statusText = useStatusColors().text;
  const gutter = usePageGutter();
  const t = useT();
  const qc = useQueryClient();
  const { event: e, attendees } = data;
  const me = useSession((s) => s.user);
  const countryName = useCountryName(e.countryId);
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
  const label = [e.category?.name ?? (e.isOnline ? t("mobile.events.online", "Online") : t("mobile.events.kind", "Event")), countryName].filter(Boolean).join(" · ");
  const when = zonedLongWhen(e.startsAt, e.endsAt, e.timezone);
  const otherZone = e.timezone !== deviceTimeZone;

  return (
    <DetailScroll
      accessibilityLabel={e.title}
      right={<IconButton icon="ios-share" label={t("mobile.events.shareEvent", "Share this event")} tone="glass" onPress={share} />}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      {cancelled ? (
        <View
          accessibilityRole="alert"
          style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.dangerSoft, borderWidth: 1, borderColor: alpha(statusColors.danger, "55") }}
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

      <PhotoHero uri={e.coverUrl} fallbackId={e.id} label={label} aspectRatio={1.9} alt={e.title} />

      <View style={{ gap: spacing.sm, marginTop: -spacing.xs }}>
        <AppText style={[typography.page, { fontSize: 25, lineHeight: 31 }]} accessibilityRole="header">
          {tr.pick("title", e.title)}
        </AppText>
        <AppText tone="muted" style={{ fontSize: 14.5, lineHeight: 21 }}>
          {when}
          {cancelled || past ? null : (
            <>
              {" · "}
              <AppText style={{ fontSize: 14.5, lineHeight: 21, color: gold }} onPress={addToCalendar} accessibilityRole="link">
                {t("mobile.events.addToCalendarLink", "add to calendar")}
              </AppText>
            </>
          )}
        </AppText>
        {otherZone ? (
          <AppText variant="caption" tone="subtle">
            {t("mobile.events.timesIn", "Times in {zone}", { zone: zoneLabel(e.timezone, e.startsAt) })}
          </AppText>
        ) : null}
        <TranslateToggle tr={tr} color={colors.accentInk} />
      </View>

      <Card padding={spacing.md + 2} style={{ gap: 0 }}>
        {e.isOnline ? (
          <TileRow
            icon="videocam"
            title={t("mobile.events.onlineEvent", "Online event")}
            sub={
              rsvp.on
                ? e.joinUrl
                  ? t("mobile.events.joinLinkReady", "Here's your link — see you there.")
                  : rsvp.pending || refreshing // the link arrives once the RSVP is saved
                    ? t("mobile.events.joinLinkLoading", "Getting your link…")
                    : t("mobile.events.joinLinkMissing", "The host hasn't added a link yet.")
                : t("mobile.events.rsvpForLink", "RSVP to get the join link.")
            }
            onPress={rsvp.on && e.joinUrl && !cancelled ? joinOnline : undefined}
            accessibilityLabel={rsvp.on && e.joinUrl ? t("mobile.events.joinOnlineA11y", "Join the event online") : undefined}
          />
        ) : (
          <TileRow
            icon="place"
            title={e.venueName ?? e.addressLine ?? t("mobile.events.venueTba", "Venue to be announced")}
            sub={[e.venueName ? e.addressLine : null, e.city].filter(Boolean).join(", ") || undefined}
            onPress={address ? openMaps : undefined}
            accessibilityLabel={address ? t("mobile.events.openInMapsA11y", "Open {address} in maps", { address }) : undefined}
          />
        )}
      </Card>

      {blocked ? (
        <View style={{ gap: spacing.sm }}>
          {rsvp.on && !cancelled ? (
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, minHeight: 50, borderRadius: radius.lg, backgroundColor: colors.successSoft }}>
              <Icon name="check" size={20} color={statusText.success} />
              <AppText style={{ fontWeight: "600", fontSize: 15, color: statusText.success }}>{t("mobile.events.youWent", "You were going")}</AppText>
            </View>
          ) : null}
          <AppText tone={cancelled ? "danger" : "muted"} align="center" accessibilityLiveRegion="polite">
            {status}
          </AppText>
        </View>
      ) : (
        <View style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: "row", gap: spacing.md }}>
            <View style={{ flex: 1 }}>
              <Button
                title={t("mobile.events.goingButton", "Going")}
                icon={rsvp.on ? "check" : undefined}
                onPress={rsvp.on ? undefined : () => void rsvp.toggle()}
                disabled={rsvp.pending}
                accessibilityLabel={rsvp.on ? t("mobile.events.youreGoing", "You're going") : t("mobile.events.rsvpA11y", "RSVP, I'm going")}
                accessibilityState={{ selected: rsvp.on }}
              />
            </View>
            {rsvp.on ? (
              <View style={{ flex: 1 }}>
                <Button
                  title={t("mobile.events.notGoing", "Not going")}
                  variant="secondary"
                  onPress={() => void rsvp.toggle()}
                  disabled={rsvp.pending}
                  accessibilityLabel={t("mobile.events.imGoingA11y", "You're going. Tap to cancel your RSVP")}
                />
              </View>
            ) : null}
          </View>
          <AppText variant="caption" tone="muted" align="center" accessibilityLiveRegion="polite">
            {[t("mobile.events.going", "{count} going", { count: compact(rsvp.count) }), status].join(" · ")}
          </AppText>
        </View>
      )}

      {e.summary ? (
        <AppText variant="lede" tone="muted">
          {tr.pick("summary", e.summary)}
        </AppText>
      ) : null}

      {e.capacity ? (
        <Card padding={spacing.lg} style={{ gap: spacing.sm }}>
          <AppText variant="label">{t("mobile.events.placesTaken", "{count} of {capacity} places taken", { count: compact(rsvp.count), capacity: t.number(e.capacity) })}</AppText>
          <CapacityBar count={rsvp.count} capacity={e.capacity} />
        </Card>
      ) : null}

      {e.room ? (
        <Card padding={spacing.md + 2} style={{ gap: 0 }}>
          <TileRow
            icon="forum"
            title={t("mobile.events.joinChat", "Join the chat")}
            sub={t("mobile.events.chatHint", "{name} · say hi before you meet", { name: e.room.name })}
            onPress={() => openWebPath(`/chatrooms/${e.room?.slug ?? ""}`)}
            accessibilityLabel={t("mobile.events.joinChatA11y", "Join the chat: {name}", { name: e.room.name })}
          />
        </Card>
      ) : null}

      <DonateButton kind="event" id={e.id} name={e.title} slug={e.slug} when={e.status === "APPROVED" && !past} variant="tonal" />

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
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 44, opacity: pressed ? 0.8 : 1 })}
        >
          <Avatar uri={e.hostAvatarSnapshot} name={e.hostNameSnapshot} size={44} />
          <View style={{ flex: 1 }}>
            <AppText style={[typography.group, { color: gold, textTransform: "uppercase" }]}>{t("mobile.events.yourHost", "Your host")}</AppText>
            <AppText variant="cardTitle">{e.hostNameSnapshot}</AppText>
          </View>
          {e.hostUserId ? <Icon name="chevron-right" size={18} color={colors.textMuted} /> : null}
        </Pressable>
      ) : null}

      <View style={{ gap: spacing.md }}>
        <SectionHeader title={t("mobile.events.whosGoing", "Who's going · {count}", { count: compact(rsvp.count) })} />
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
                  <Avatar uri={p.avatar} name={p.name} size={36} />
                  <AppText variant="label" style={{ flex: 1 }}>
                    {p.name}
                  </AppText>
                  {p.userId === e.hostUserId ? <StatusPill label={t("mobile.events.hostPill", "Host")} color={statusColors.gold} /> : null}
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
          <SectionHeader title={t("mobile.events.about", "About this event")} />
          <Markdown text={tr.pick("description", e.description)} color={colors.accentInk} />
        </View>
      ) : null}

      {e.photos?.length ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader title={t("mobile.events.photosCount", "Photos · {count}", { count: e.photos.length })} />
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
    </DetailScroll>
  );
}

export default function EventDetailScreen() {
  const t = useT();
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const q = useEvent(slug);

  if (q.isPending) return <PageSkeleton layout="detail" />;
  if (q.isError) {
    if (isApiError(q.error) && q.error.status === 404) {
      return (
        <Page area="events" title={t("mobile.events.notFoundTitle", "Event not found")} back>
          <EmptyState
            emoji="📅"
            title={t("mobile.events.missingTitle", "This event isn't here")}
            message={t("mobile.events.missingMessage", "It may still be waiting for review, or it was removed.")}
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
