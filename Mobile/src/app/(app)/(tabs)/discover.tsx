/**
 * Discover: the way into the content module (content.md) — magazine, video
 * library, events, petitions and campaigns — with a live preview of each.
 */
import { memo } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, type Href } from "expo-router";
import { compact, Cover, dateBadge, eventWhen, useArticles, useCampaigns, useEvents, useLibraryThemes, usePetitions } from "@/features/content";
import { areas, alpha, useArea, useTheme, type AreaName } from "@/theme";
import { AppText, Icon, type IconName, Page, SectionHeader } from "@/ui";

interface Tile {
  area: AreaName;
  title: string;
  blurb: string;
  icon: IconName;
  href: Href;
}

const TILES: readonly Tile[] = [
  { area: "gratitude", title: "Gratitude wall", blurb: "Share what lifts you", icon: "volunteer-activism", href: "/gratitude" },
  { area: "articles", title: "Magazine", blurb: "Stories & ideas", icon: "auto-stories", href: "/articles" },
  { area: "library", title: "Video library", blurb: "Short, kind clips", icon: "smart-display", href: "/library" },
  { area: "events", title: "Events", blurb: "Meet up, online or near", icon: "event", href: "/events" },
  { area: "live", title: "Live now", blurb: "Watch & go live", icon: "live-tv", href: "/live" },
  { area: "chat", title: "Chat rooms", blurb: "Talk it through together", icon: "forum", href: "/chatrooms" },
  { area: "petitions", title: "Petitions", blurb: "Sign for change", icon: "how-to-vote", href: "/petitions" },
  { area: "campaigns", title: "Campaigns", blurb: "Causes to back", icon: "campaign", href: "/campaigns" },
  { area: "places", title: "Places", blurb: "Support near you", icon: "place", href: "/places" },
  { area: "heroes", title: "Town heroes", blurb: "Celebrate local kindness", icon: "emoji-people", href: "/town-heroes" },
];

const AreaTile = memo(function AreaTile({ tile }: { tile: Tile }) {
  const { colors, spacing, radius } = useTheme();
  const a = areas[tile.area];
  return (
    <Pressable
      onPress={() => router.push(tile.href)}
      accessibilityRole="button"
      accessibilityLabel={`${tile.title}. ${tile.blurb}`}
      style={({ pressed }) => ({ flexGrow: 1, flexBasis: "46%", minWidth: 150, transform: [{ scale: pressed ? 0.97 : 1 }] })}
    >
      <LinearGradient colors={[a.color, a.deep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: radius.xl, padding: spacing.md, minHeight: 112, gap: spacing.xs, overflow: "hidden" }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.glass }}>
            <Icon name={tile.icon} size={22} color={colors.onHero} />
          </View>
          <AppText style={{ fontSize: 26, lineHeight: 32 }}>{a.emoji}</AppText>
        </View>
        <AppText variant="cardTitle" style={{ color: colors.onHero }}>
          {tile.title}
        </AppText>
        <AppText variant="caption" style={{ color: colors.onHero, opacity: 0.9 }}>
          {tile.blurb}
        </AppText>
      </LinearGradient>
    </Pressable>
  );
});

interface MiniProps {
  title: string;
  meta: string;
  uri: string | null;
  emoji: string;
  area: AreaName;
  badge?: { top: string; bottom: string };
  onPress: () => void;
}

/** Horizontal preview card used by every rail. */
const MiniCard = memo(function MiniCard({ title, meta, uri, emoji, area, badge, onPress }: MiniProps) {
  const { colors, spacing, radius } = useTheme();
  const a = areas[area];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${meta}`}
      style={({ pressed }) => ({ width: 220, borderRadius: radius.xl - 2, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, overflow: "hidden", transform: [{ scale: pressed ? 0.98 : 1 }] })}
    >
      <Cover uri={uri} emoji={emoji} palette={a} aspectRatio={16 / 10} rounded={0}>
        {badge ? (
          <View style={{ position: "absolute", top: spacing.sm, left: spacing.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.xxs, borderRadius: radius.md, backgroundColor: colors.surface, alignItems: "center" }}>
            <AppText variant="micro" style={{ color: a.strong }}>
              {badge.top}
            </AppText>
            <AppText variant="cardTitle">{badge.bottom}</AppText>
          </View>
        ) : null}
      </Cover>
      <View style={{ padding: spacing.md, gap: spacing.xxs }}>
        <AppText variant="label" numberOfLines={2}>
          {title}
        </AppText>
        <AppText variant="caption" tone="muted" numberOfLines={1}>
          {meta}
        </AppText>
      </View>
    </Pressable>
  );
});

function Rail({ title, area, href, children, empty }: { title: string; area: AreaName; href: Href; children: React.ReactNode[]; empty: string }) {
  const { spacing } = useTheme();
  const a = useArea(area);
  return (
    <View style={{ gap: spacing.sm }}>
      <SectionHeader title={title} actionLabel="See all" onAction={() => router.push(href)} color={a.text} />
      {children.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md, paddingRight: spacing.md }}>
          {children}
        </ScrollView>
      ) : (
        <View style={{ padding: spacing.md, borderRadius: 16, backgroundColor: alpha(a.color, "12") }}>
          <AppText variant="caption" tone="muted">
            {empty}
          </AppText>
        </View>
      )}
    </View>
  );
}

export default function DiscoverScreen() {
  const { spacing } = useTheme();
  const articles = useArticles("", "");
  const events = useEvents({ category: "", q: "", past: false, countryId: "" });
  const petitions = usePetitions({ category: "", open: true, countryId: "" });
  const campaigns = useCampaigns({ category: "", live: true, countryId: "" });
  const themes = useLibraryThemes();

  const refreshing = articles.isRefetching || events.isRefetching || petitions.isRefetching || campaigns.isRefetching || themes.isRefetching;
  const refresh = () => {
    void articles.refetch();
    void events.refetch();
    void petitions.refetch();
    void campaigns.refetch();
    void themes.refetch();
  };

  return (
    <Page area="discover" title="Discover 🧭" subtitle="Stories, clips, meetups and causes from the community." refreshing={refreshing} onRefresh={refresh}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
        {TILES.map((t) => (
          <AreaTile key={t.area} tile={t} />
        ))}
      </View>

      <Rail title="📅 Coming up" area="events" href="/events" empty="No upcoming events yet — host the first one!">
        {events.events.slice(0, 8).map((e) => {
          const b = dateBadge(e.startsAt, e.timezone);
          return (
            <MiniCard
              key={e.id}
              title={e.title}
              meta={`${eventWhen(e.startsAt, e.timezone)} · ${e.isOnline ? "Online" : (e.city ?? e.venueName ?? "In person")}`}
              uri={e.coverUrl}
              emoji={e.category?.emoji ?? "📅"}
              area="events"
              badge={{ top: b.month, bottom: b.day }}
              onPress={() => router.push(`/events/${e.slug}`)}
            />
          );
        })}
      </Rail>

      <Rail title="📰 Fresh reads" area="articles" href="/articles" empty="New articles land here soon.">
        {articles.articles.slice(0, 8).map((x) => (
          <MiniCard
            key={x.id}
            title={x.title}
            meta={[x.category?.name, x.readMinutes ? `${x.readMinutes} min read` : null].filter(Boolean).join(" · ")}
            uri={x.coverUrl}
            emoji="📰"
            area="articles"
            onPress={() => router.push(`/articles/${x.slug}`)}
          />
        ))}
      </Rail>

      <Rail title="🎬 Video themes" area="library" href="/library" empty="The library is being filled with clips.">
        {(themes.data ?? []).slice(0, 8).map((t) => (
          <MiniCard key={t.id} title={`${t.emoji ?? "🎬"} ${t.name}`} meta={`${t.clipCount} clips · ${compact(t.followerCount)} followers`} uri={t.coverUrl} emoji={t.emoji ?? "🎬"} area="library" onPress={() => router.push(`/library/${t.slug}`)} />
        ))}
      </Rail>

      <Rail title="📜 Open petitions" area="petitions" href="/petitions" empty="No open petitions — start one for a cause you care about.">
        {petitions.petitions.slice(0, 8).map((p) => (
          <MiniCard
            key={p.id}
            title={p.title}
            meta={`${compact(p.signatureCount)}${p.goal ? ` / ${compact(p.goal)}` : ""} signatures · To ${p.target}`}
            uri={p.coverUrl}
            emoji={p.category?.emoji ?? "📜"}
            area="petitions"
            onPress={() => router.push(`/petitions/${p.slug}`)}
          />
        ))}
      </Rail>

      <Rail title="📣 Live campaigns" area="campaigns" href="/campaigns" empty="No live campaigns right now.">
        {campaigns.campaigns.slice(0, 8).map((c) => (
          <MiniCard
            key={c.id}
            title={`${c.emoji ? `${c.emoji} ` : ""}${c.title}`}
            meta={`${compact(c.supporterCount)} supporters${c.category ? ` · ${c.category.name}` : ""}`}
            uri={c.coverUrl}
            emoji={c.emoji ?? c.category?.emoji ?? "📣"}
            area="campaigns"
            onPress={() => router.push(`/campaigns/${c.slug}`)}
          />
        ))}
      </Rail>
    </Page>
  );
}
