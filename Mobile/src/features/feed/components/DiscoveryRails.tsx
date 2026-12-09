/**
 * Discovery rails: upcoming events, chat rooms, town heroes and open petitions
 * as horizontal MiniCard rails. Used on Discover (with empty hints + loading
 * placeholders) and interleaved in the Home feed as strips (web:
 * home-sections.tsx), where a strip renders nothing until it has items, and
 * a failing query never touches the posts around it.
 */
import { memo, useMemo } from "react";
import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import { router } from "expo-router";
import { useChatRooms } from "@/features/chat";
import { compact, dateBadge, eventWhen, MINI_CARD_WIDTH, MiniCard, Rail, useArticles, useCampaigns, useEvents, usePetitions } from "@/features/content";
import { useHeroHighlights } from "@/features/heroes";
// Deep imports: the live barrel pulls LiveChat, which imports this feature back.
import { StreamThumb } from "@/features/live/components/LiveCard";
import { useLiveBrowse } from "@/features/live/hooks";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, useCardLook } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";

export interface DiscoveryRailProps {
  countryId?: string;
  /** Hint when there are no items; omit to hide the rail instead (Home feed). */
  empty?: string;
  /** Show placeholder cards during the first load (Discover). Hidden otherwise. */
  showLoading?: boolean;
  style?: StyleProp<ViewStyle>;
}

const RAIL_MAX = 8;

export const EventsRail = memo(function EventsRail({ countryId = "", empty, showLoading = false, style }: DiscoveryRailProps) {
  const t = useT();
  const local = useEvents({ category: "", q: "", past: false, countryId });
  // A young community rarely has an event in your own country: widen to
  // everywhere before giving up (web EventsStrip does the same).
  const anywhere = useEvents({ category: "", q: "", past: false, countryId: "" });
  const widened = !!countryId && !local.isPending && local.events.length === 0;
  const source = widened ? anywhere : local;
  // Upcoming includes events still running; they sort first (earliest start).
  const at = Date.now();
  const isOn = (e: { startsAt: string; endsAt: string | null }) => new Date(e.startsAt).getTime() <= at && !!e.endsAt && new Date(e.endsAt).getTime() >= at;
  const anyOn = source.events.some(isOn);
  const cards = source.events.slice(0, RAIL_MAX).map((e) => {
    const b = dateBadge(e.startsAt, e.timezone);
    const on = isOn(e);
    const where = e.isOnline ? t("mobile.discover.online", "Online") : (e.city ?? e.venueName ?? t("mobile.discover.inPerson", "In person"));
    return (
      <MiniCard
        key={e.id}
        title={e.title}
        meta={`${on ? t("mobile.discover.happeningNow", "Happening now") : eventWhen(e.startsAt, e.timezone)} · ${where}`}
        uri={e.coverUrl}
        emoji={e.category?.emoji ?? "📅"}
        area="events"
        badge={{ top: b.month, bottom: b.day }}
        now={on ? t("mobile.discover.nowPill", "Now") : undefined}
        onPress={() => router.push(`/events/${e.slug}`)}
      />
    );
  });
  const title = anyOn
    ? t("mobile.discover.eventsNowNext", "On now & coming up")
    : widened
      ? t("mobile.discover.eventsWorldwide", "Happening soon, worldwide")
      : t("mobile.discover.eventsComingUp", "Coming up");
  return (
    <Rail title={title} area="events" href="/events" style={style} empty={empty} loading={showLoading && source.isPending} error={source.isError} onRetry={() => void source.refetch()}>
      {cards}
    </Rail>
  );
});

export const ChatRoomsRail = memo(function ChatRoomsRail({ countryId = "", empty, showLoading = false, style }: DiscoveryRailProps) {
  const t = useT();
  const rooms = useChatRooms(countryId);
  // Rooms with unread messages first, then rooms you're in, then the busiest —
  // coming back to a conversation is the step people fall off (web ChatroomStrip).
  const ranked = useMemo(
    () =>
      [...(rooms.data ?? [])].sort((a, b) => {
        if (a.unread !== b.unread) return b.unread - a.unread;
        if (a.isMember !== b.isMember) return a.isMember ? -1 : 1;
        return b.memberCount - a.memberCount;
      }),
    [rooms.data],
  );
  const cards = ranked.slice(0, RAIL_MAX).map((r) => {
    const status = r.unread > 0 ? t("mobile.discover.roomNew", "{count} new", { count: compact(r.unread) }) : r.isMember ? t("mobile.discover.roomJoined", "Joined") : r.categoryName;
    return (
      <MiniCard
        key={r.id}
        title={`${r.name}`}
        meta={[t.plural("mobile.discover.roomMembers", r.memberCount, { one: "{count} member", other: "{count} members" }, { count: compact(r.memberCount) }), status].filter(Boolean).join(" · ")}
        uri={null}
        emoji={r.emoji ?? "💬"}
        area="chat"
        onPress={() => router.push(`/chatrooms/${r.slug}`)}
      />
    );
  });
  return (
    <Rail title={t("mobile.discover.chatRooms", "Chat rooms")} area="chat" href="/chatrooms" actionLabel={t("mobile.discover.browseAll", "Browse all")} style={style} empty={empty} loading={showLoading && rooms.isPending} error={rooms.isError} onRetry={() => void rooms.refetch()}>
      {cards}
    </Rail>
  );
});

export const HeroesRail = memo(function HeroesRail({ countryId = "", empty, showLoading = false, style }: DiscoveryRailProps) {
  const t = useT();
  const heroes = useHeroHighlights(countryId);
  const cards = (heroes.data ?? []).slice(0, RAIL_MAX).map((h) => (
    <MiniCard
      key={h.id}
      title={h.heroName}
      meta={[h.town, `${h.category.name}`].filter(Boolean).join(" · ")}
      uri={h.photoUrl}
      emoji={h.category.emoji ?? "🦸"}
      area="heroes"
      onPress={() => router.push(`/town-heroes/${h.slug}`)}
    />
  ));
  return (
    <Rail title={t("mobile.discover.townHeroes", "Town heroes")} area="heroes" href="/town-heroes" style={style} empty={empty} loading={showLoading && heroes.isPending} error={heroes.isError} onRetry={() => void heroes.refetch()}>
      {cards}
    </Rail>
  );
});

export const PetitionsRail = memo(function PetitionsRail({ countryId = "", empty, showLoading = false, style }: DiscoveryRailProps) {
  const t = useT();
  const petitions = usePetitions({ category: "", open: true, countryId });
  const cards = petitions.petitions.slice(0, RAIL_MAX).map((p) => (
    <MiniCard
      key={p.id}
      title={p.title}
      meta={
        p.goal
          ? t("mobile.discover.petitionMetaGoal", "{count} / {goal} signatures · To {target}", { count: compact(p.signatureCount), goal: compact(p.goal), target: p.target })
          : t("mobile.discover.petitionMeta", "{count} signatures · To {target}", { count: compact(p.signatureCount), target: p.target })
      }
      uri={p.coverUrl}
      emoji={p.category?.emoji ?? "📜"}
      area="petitions"
      onPress={() => router.push(`/petitions/${p.slug}`)}
    />
  ));
  return (
    <Rail title={t("mobile.discover.openPetitions", "Open petitions")} area="petitions" href="/petitions" style={style} empty={empty} loading={showLoading && petitions.isPending} error={petitions.isError} onRetry={() => void petitions.refetch()}>
      {cards}
    </Rail>
  );
});

/** A MiniCard-sized stream card: the scene photo with the LIVE pill and viewers. */
const LiveMiniCard = memo(function LiveMiniCard({ stream }: { stream: L.LiveStreamCard }) {
  const { spacing, motion } = useTheme();
  const look = useCardLook();
  const t = useT();
  const meta = [stream.category?.name, stream.ownerName].filter(Boolean).join(" · ");
  return (
    <Pressable
      onPress={() => router.push(`/live/${stream.slug}`)}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.live.cardA11yLive", "{title}, by {name}, live, {count} watching", { title: stream.title, name: stream.ownerName, count: stream.viewerCount })}
      style={({ pressed }) => ({ ...look, width: MINI_CARD_WIDTH, overflow: "hidden", transform: [{ scale: pressed ? motion.pressScale.card : 1 }] })}
    >
      <StreamThumb stream={stream} viewers={stream.viewerCount} rounded={0} aspectRatio={16 / 10} />
      <View style={{ padding: spacing.md, gap: spacing.xxs }}>
        <AppText variant="label" numberOfLines={2}>
          {stream.title}
        </AppText>
        <AppText variant="caption" tone="muted" numberOfLines={1}>
          {meta}
        </AppText>
      </View>
    </Pressable>
  );
});

/** Streams on air right now, busiest first. Nothing at all when nobody is live. */
export const LiveNowRail = memo(function LiveNowRail({ style }: Pick<DiscoveryRailProps, "style">) {
  const t = useT();
  const live = useLiveBrowse("");
  const streams = useMemo(() => (live.data?.streams ?? []).filter((s) => s.status === "LIVE").sort((a, b) => b.viewerCount - a.viewerCount), [live.data]);
  return (
    <Rail title={t("mobile.discover.liveNow", "Live now")} area="live" href="/live" style={style}>
      {streams.slice(0, RAIL_MAX).map((s) => (
        <LiveMiniCard key={s.id} stream={s} />
      ))}
    </Rail>
  );
});

/** Campaigns running now. */
export const CampaignsRail = memo(function CampaignsRail({ countryId = "", empty, showLoading = false, style }: DiscoveryRailProps) {
  const t = useT();
  const campaigns = useCampaigns({ category: "", live: true, countryId });
  const cards = campaigns.campaigns.slice(0, RAIL_MAX).map((c) => (
    <MiniCard
      key={c.id}
      title={c.title}
      meta={[t.plural("mobile.discover.campaignSupporters", c.supporterCount, { one: "{count} supporter", other: "{count} supporters" }, { count: compact(c.supporterCount) }), c.category?.name].filter(Boolean).join(" · ")}
      uri={c.coverUrl}
      emoji={c.emoji ?? c.category?.emoji ?? "📣"}
      area="campaigns"
      onPress={() => router.push(`/campaigns/${c.slug}`)}
    />
  ));
  return (
    <Rail title={t("mobile.discover.campaignsNow", "Campaigns")} area="campaigns" href="/campaigns" style={style} empty={empty} loading={showLoading && campaigns.isPending} error={campaigns.isError} onRetry={() => void campaigns.refetch()}>
      {cards}
    </Rail>
  );
});

/** The newest magazine articles. */
export const MagazineRail = memo(function MagazineRail({ empty, showLoading = false, style }: DiscoveryRailProps) {
  const t = useT();
  const articles = useArticles("", "");
  const cards = articles.articles.slice(0, RAIL_MAX).map((a) => (
    <MiniCard
      key={a.id}
      title={a.title}
      meta={[a.category?.name, a.readMinutes ? t("mobile.discover.readMinutes", "{count} min read", { count: a.readMinutes }) : null].filter(Boolean).join(" · ")}
      uri={a.coverUrl}
      emoji="📰"
      area="articles"
      onPress={() => router.push(`/articles/${a.slug}`)}
    />
  ));
  return (
    <Rail title={t("mobile.discover.magazine", "Magazine")} area="articles" href="/articles" style={style} empty={empty} loading={showLoading && articles.isPending} error={articles.isError} onRetry={() => void articles.refetch()}>
      {cards}
    </Rail>
  );
});

export type DiscoveryStripKind = "events" | "rooms" | "heroes" | "petitions";

/** Home-feed order and slots: each strip sits after post N (web feed-client.tsx: i === 2, 5, 7, 9). */
export const DISCOVERY_STRIPS: readonly { kind: DiscoveryStripKind; afterIndex: number }[] = [
  { kind: "events", afterIndex: 2 },
  { kind: "rooms", afterIndex: 5 },
  { kind: "heroes", afterIndex: 7 },
  { kind: "petitions", afterIndex: 9 },
];

/** One Home-feed strip; renders nothing while loading or when empty. */
export const DiscoveryStrip = memo(function DiscoveryStrip({ kind, countryId, style }: { kind: DiscoveryStripKind; countryId: string; style?: StyleProp<ViewStyle> }) {
  switch (kind) {
    case "events":
      return <EventsRail countryId={countryId} style={style} />;
    case "rooms":
      return <ChatRoomsRail countryId={countryId} style={style} />;
    case "heroes":
      return <HeroesRail countryId={countryId} style={style} />;
    case "petitions":
      return <PetitionsRail countryId={countryId} style={style} />;
  }
});
