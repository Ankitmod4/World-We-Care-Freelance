/**
 * Discover: the way into everything beyond the feed. Two layouts, picked by
 * DISCOVER_LAYOUT below:
 *  - "sections" (now): search, the EXPLORE grid (with Cavalry and Education),
 *    READ, WATCH & TALK (with Confessions), then
 *    what's on right now: live streams, events on now and coming up, open
 *    petitions, running campaigns and the newest magazine articles. A section is left out when it has nothing.
 *  - "spotlight" (the PDF design, Dec 9): search, one photo card for what's
 *    happening (a live stream, else the next event), then the two grids.
 */
import { memo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Pressable, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { eventWhen, useEvents } from "@/features/content";
import { CampaignsRail, EventsRail, LiveNowRail, MagazineRail, PetitionsRail } from "@/features/feed";
import { LivePill, useLiveBrowse } from "@/features/live";
import { destination, EXPLORE_HREFS, MORE_HREFS, type Destination } from "@/features/menu/destinations";
import { useNotifications } from "@/features/notifications";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { alpha, useTheme } from "@/theme";
import { AppText, ART, Emoji, fallbackArt, GroupHeading, Icon, IconButton, Page, useCardLook, useFieldLook } from "@/ui";

type DiscoverLayout = "sections" | "spotlight";
/** Switch back to the PDF's spotlight card on top by setting this to "spotlight". */
const DISCOVER_LAYOUT = "sections" as DiscoverLayout;

/* ── EXPLORE tile: glass pill-card, gold line icon, label ── */
const ExploreTile = memo(function ExploreTile({ d }: { d: Destination }) {
  const { colors, spacing, gold, motion } = useTheme();
  const card = useCardLook();
  const t = useT();
  const title = t.msg(d.title);
  return (
    <Pressable
      onPress={() => router.push(d.href)}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={t.msg(d.hint)}
      style={({ pressed }) => ({
        ...card,
        flexGrow: 1,
        flexBasis: "40%",
        minWidth: 136,
        minHeight: 48,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm + 2,
        paddingHorizontal: spacing.md + 2,
        paddingVertical: spacing.md,
        borderRadius: 18,
        transform: [{ scale: pressed ? motion.pressScale.card : 1 }],
      })}
    >
      {d.glyph ? (
        <Emoji size={20} color={gold}>
          {d.glyph}
        </Emoji>
      ) : (
        <Icon name={d.icon} size={22} color={gold} />
      )}
      <AppText style={{ flex: 1, fontSize: 15, lineHeight: 20, fontWeight: "700", color: colors.text }}>{title}</AppText>
    </Pressable>
  );
});

function TileGrid({ hrefs }: { hrefs: readonly string[] }) {
  const { spacing } = useTheme();
  const tiles = hrefs.map(destination).filter((d): d is Destination => !!d);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
      {tiles.map((d) => (
        <ExploreTile key={d.href} d={d} />
      ))}
      {/* An odd last tile keeps its half width instead of stretching across. */}
      {tiles.length % 2 ? <View style={{ flexGrow: 1, flexBasis: "40%", minWidth: 136 }} /> : null}
    </View>
  );
}

/* ── The photo card: live now › next event › "Live" ── */
interface Spotlight {
  key: string;
  live: boolean;
  /** Small pill text when it isn't live ("Coming up"). */
  kicker?: string;
  title: string;
  meta: string;
  image: string | number;
  cta: string;
  a11y: string;
  onPress: () => void;
}

function useSpotlight(): { spot: Spotlight; loading: boolean; refetch: () => Promise<unknown> } {
  const t = useT();
  const live = useLiveBrowse("");
  const events = useEvents({ category: "", q: "", past: false, countryId: "" });
  const streams = (live.data?.streams ?? []).filter((s) => s.status === "LIVE").sort((a, b) => b.viewerCount - a.viewerCount);
  const top = streams[0];
  const next = events.events[0];
  const refetch = () => Promise.allSettled([live.refetch(), events.refetch()]);
  const loading = live.isPending && events.isPending;

  if (top) {
    const watching = t.plural("mobile.discover.watching", top.viewerCount, { one: "{count} watching", other: "{count} watching" });
    const meta = [watching, top.category?.name].filter(Boolean).join(" · ");
    return {
      loading,
      refetch,
      spot: {
        key: top.id,
        live: true,
        title: top.title,
        meta,
        image: ART.circleNight,
        cta: t("mobile.discover.join", "Join"),
        a11y: t("mobile.discover.liveA11y", "Live now: {title}. {meta}. Join", { title: top.title, meta }),
        onPress: () => router.push(`/live/${top.slug}`),
      },
    };
  }
  if (next) {
    const where = next.isOnline ? t("mobile.discover.online", "Online") : (next.city ?? next.venueName ?? t("mobile.discover.inPerson", "In person"));
    const meta = `${eventWhen(next.startsAt, next.timezone)} · ${where}`;
    return {
      loading,
      refetch,
      spot: {
        key: next.id,
        live: false,
        kicker: t("mobile.discover.comingUp", "Coming up"),
        title: next.title,
        meta,
        image: mediaUrl(next.coverUrl) ?? fallbackArt(next.id),
        cta: t("mobile.discover.see", "See"),
        a11y: t("mobile.discover.nextEventA11y", "Coming up: {title}. {meta}. Open the event", { title: next.title, meta }),
        onPress: () => router.push(`/events/${next.slug}`),
      },
    };
  }
  return {
    loading,
    refetch,
    spot: {
      key: "live",
      live: false,
      kicker: t("mobile.discover.liveKicker", "Live"),
      title: t("mobile.discover.nobodyLive", "Nobody's live right now"),
      meta: t("mobile.discover.nobodyLiveHint", "Start a stream, or see who's on next"),
      image: ART.circleNight,
      cta: t("mobile.discover.open", "Open"),
      a11y: t("mobile.discover.openLiveA11y", "Nobody's live right now. Open Live"),
      onPress: () => router.push("/live"),
    },
  };
}

function SpotlightCard({ spot }: { spot: Spotlight }) {
  const { colors, spacing, radius, gold, motion, scheme } = useTheme();
  const { fontScale } = useWindowDimensions();
  return (
    <Pressable
      onPress={spot.onPress}
      accessibilityRole="button"
      accessibilityLabel={spot.a11y}
      style={({ pressed }) => ({
        borderRadius: radius.card,
        overflow: "hidden",
        minHeight: 170 * Math.max(1, fontScale * 0.9),
        justifyContent: "space-between",
        backgroundColor: scheme === "dark" ? "#1c1838" : "#2a2546",
        transform: [{ scale: pressed ? motion.pressScale.card : 1 }],
      })}
    >
      <Image source={spot.image} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={150} accessibilityElementsHidden />
      <LinearGradient
        colors={["rgba(10,8,30,0)", "rgba(10,8,30,0.35)", "rgba(10,8,30,0.88)"]}
        locations={[0.3, 0.55, 1]}
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
        pointerEvents="none"
      />
      <View style={{ padding: spacing.md, flexDirection: "row" }}>
        {spot.live ? (
          <LivePill />
        ) : spot.kicker ? (
          <View style={{ paddingHorizontal: spacing.sm + 2, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: "rgba(20,16,40,0.62)" }}>
            <AppText variant="pill" style={{ color: "#ffffff", letterSpacing: 0.8, textTransform: "uppercase" }}>
              {spot.kicker}
            </AppText>
          </View>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: spacing.md, paddingHorizontal: spacing.md + 2, paddingBottom: spacing.md + 2, paddingTop: spacing.xl }}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText style={{ fontSize: 17, lineHeight: 22, fontWeight: "700", color: "#ffffff" }}>{spot.title}</AppText>
          <AppText style={{ fontSize: 13.5, lineHeight: 18, color: "rgba(255,255,255,0.82)" }}>{spot.meta}</AppText>
        </View>
        <View
          style={{
            minHeight: 32,
            paddingHorizontal: spacing.lg - 2,
            borderRadius: radius.pill,
            borderWidth: 1,
            borderColor: alpha(colors.accent, "aa"),
            backgroundColor: "rgba(60,48,30,0.55)",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <AppText style={{ fontSize: 14, lineHeight: 18, fontWeight: "500", color: scheme === "dark" ? gold : colors.accent }}>{spot.cta}</AppText>
        </View>
      </View>
    </Pressable>
  );
}

/** The search box: opens Search (it isn't a field itself). */
function SearchEntry() {
  const { colors, spacing, motion } = useTheme();
  const look = useFieldLook(false);
  const t = useT();
  const placeholder = t("mobile.discover.searchPlaceholder", "Search people, posts, events, places…");
  return (
    <Pressable
      onPress={() => router.push("/search")}
      accessibilityRole="search"
      accessibilityLabel={t("mobile.discover.searchA11y", "Search people, posts, events and places")}
      style={({ pressed }) => ({
        ...look,
        borderRadius: 18,
        minHeight: 52,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm + 2,
        paddingHorizontal: spacing.md + 2,
        paddingVertical: spacing.sm,
        transform: [{ scale: pressed ? motion.pressScale.card : 1 }],
      })}
    >
      <Icon name="search" size={20} color={colors.textMuted} />
      <AppText style={{ flex: 1, fontSize: 14.5, lineHeight: 20, color: colors.textMuted }}>{placeholder}</AppText>
    </Pressable>
  );
}

/** Old layout's top block: search, then the spotlight photo card. */
function SpotlightTop() {
  const { spacing } = useTheme();
  const { spot } = useSpotlight();
  return (
    <View style={{ gap: spacing.md - 1, marginTop: -spacing.xs }}>
      <SearchEntry />
      <SpotlightCard key={spot.key} spot={spot} />
    </View>
  );
}

/** What's on now. Each rail renders nothing until it has items. */
function NowSections() {
  const { spacing } = useTheme();
  const style = { marginTop: spacing.xs };
  return (
    <>
      <LiveNowRail style={style} />
      <EventsRail style={style} />
      <PetitionsRail style={style} />
      <CampaignsRail style={style} />
      <MagazineRail style={style} />
    </>
  );
}

export default function DiscoverScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const qc = useQueryClient();
  const notes = useNotifications();
  const sections = DISCOVER_LAYOUT === "sections";
  // Local flag: the queries poll in the background, which must not show the pull spinner.
  const [refreshing, setRefreshing] = useState(false);
  const refresh = () => {
    setRefreshing(true);
    // Everything this screen shows (live, petitions, campaigns, magazine, badge).
    void qc.refetchQueries({ type: "active" }).finally(() => setRefreshing(false));
  };

  return (
    <Page
      area="discover"
      title={t("mobile.discover.title", "Discover")}
      back={false}
      menu
      right={<IconButton icon="notifications-none" label={t("mobile.discover.notifications", "Notifications")} tone="glass" badge={notes.unread || undefined} onPress={() => router.push("/notifications")} />}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      {sections ? (
        <View style={{ marginTop: -spacing.xs }}>
          <SearchEntry />
        </View>
      ) : (
        <SpotlightTop />
      )}

      <View style={{ gap: spacing.md }}>
        <GroupHeading label={t("mobile.discover.explore", "Explore")} />
        <TileGrid hrefs={EXPLORE_HREFS} />
      </View>

      <View style={{ gap: spacing.md, paddingTop: spacing.xs }}>
        <GroupHeading label={t("mobile.discover.readWatchTalk", "Read, watch & talk")} />
        <TileGrid hrefs={MORE_HREFS} />
      </View>

      {sections ? <NowSections /> : null}
    </Page>
  );
}
