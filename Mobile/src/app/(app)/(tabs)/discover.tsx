/**
 * Discover: the way into the content module (content.md) — magazine, video
 * library, events, chat rooms, town heroes, petitions and campaigns — with a
 * live preview of each.
 */
import { memo, useState } from "react";
import { Pressable, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, type Href } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { chatKeys } from "@/features/chat";
import { compact, contentKeys, MiniCard, Rail, useArticles, useCampaigns, useLibraryThemes } from "@/features/content";
import { ChatRoomsRail, EventsRail, HeroesRail, PetitionsRail } from "@/features/feed";
import { heroesKeys } from "@/features/heroes";
import { areas, useTheme, type AreaName } from "@/theme";
import { AppText, Icon, type IconName, Page } from "@/ui";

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

export default function DiscoverScreen() {
  const { spacing } = useTheme();
  const qc = useQueryClient();
  const articles = useArticles("", "");
  const campaigns = useCampaigns({ category: "", live: true, countryId: "" });
  const themes = useLibraryThemes();
  // The events / rooms / heroes / petitions rails own their queries: refresh them by key.
  const [refreshingRails, setRefreshingRails] = useState(false);

  const refreshing = refreshingRails || articles.isRefetching || campaigns.isRefetching || themes.isRefetching;
  const refresh = () => {
    void articles.refetch();
    void campaigns.refetch();
    void themes.refetch();
    setRefreshingRails(true);
    void Promise.allSettled(
      [contentKeys.events.all, contentKeys.petitions.all, chatKeys.roomsAll, heroesKeys.all].map((queryKey) => qc.refetchQueries({ queryKey, type: "active" })),
    ).finally(() => setRefreshingRails(false));
  };

  return (
    <Page area="discover" title="Discover 🧭" subtitle="Stories, clips, meetups and causes from the community." refreshing={refreshing} onRefresh={refresh}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
        {TILES.map((t) => (
          <AreaTile key={t.area} tile={t} />
        ))}
      </View>

      <EventsRail showLoading empty="No upcoming events yet — host the first one!" />

      <Rail title="📰 Fresh reads" area="articles" href="/articles" loading={articles.isPending} empty="New articles land here soon.">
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

      <Rail title="🎬 Video themes" area="library" href="/library" loading={themes.isPending} empty="The library is being filled with clips.">
        {(themes.data ?? []).slice(0, 8).map((t) => (
          <MiniCard key={t.id} title={`${t.emoji ?? "🎬"} ${t.name}`} meta={`${t.clipCount} clips · ${compact(t.followerCount)} followers`} uri={t.coverUrl} emoji={t.emoji ?? "🎬"} area="library" onPress={() => router.push(`/library/${t.slug}`)} />
        ))}
      </Rail>

      <ChatRoomsRail showLoading empty="No chat rooms open yet — check back soon." />

      <HeroesRail showLoading empty="Nobody nominated yet. Know someone who quietly makes things better?" />

      <PetitionsRail showLoading empty="No open petitions — start one for a cause you care about." />

      <Rail title="📣 Live campaigns" area="campaigns" href="/campaigns" loading={campaigns.isPending} empty="No live campaigns right now.">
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
