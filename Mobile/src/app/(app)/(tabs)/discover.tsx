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
import { msg, useT, type Msg } from "@/lib/i18n";
import { areas, useTheme, useTileLook, type AreaName } from "@/theme";
import { AppText, Icon, type IconName, Page } from "@/ui";

interface Tile {
  area: AreaName;
  title: Msg;
  blurb: Msg;
  icon: IconName;
  href: Href;
}

const TILES: readonly Tile[] = [
  { area: "gratitude", title: msg("mobile.discover.tileGratitude", "Gratitude wall"), blurb: msg("mobile.discover.tileGratitudeBlurb", "Share what lifts you"), icon: "volunteer-activism", href: "/gratitude" },
  { area: "articles", title: msg("mobile.discover.tileArticles", "Magazine"), blurb: msg("mobile.discover.tileArticlesBlurb", "Stories & ideas"), icon: "auto-stories", href: "/articles" },
  { area: "library", title: msg("mobile.discover.tileLibrary", "Video library"), blurb: msg("mobile.discover.tileLibraryBlurb", "Short, kind clips"), icon: "smart-display", href: "/library" },
  { area: "events", title: msg("mobile.discover.tileEvents", "Events"), blurb: msg("mobile.discover.tileEventsBlurb", "Meet up, online or near"), icon: "event", href: "/events" },
  { area: "live", title: msg("mobile.discover.tileLive", "Live now"), blurb: msg("mobile.discover.tileLiveBlurb", "Watch & go live"), icon: "live-tv", href: "/live" },
  { area: "chat", title: msg("mobile.discover.tileChat", "Chat rooms"), blurb: msg("mobile.discover.tileChatBlurb", "Talk it through together"), icon: "forum", href: "/chatrooms" },
  { area: "petitions", title: msg("mobile.discover.tilePetitions", "Petitions"), blurb: msg("mobile.discover.tilePetitionsBlurb", "Sign for change"), icon: "how-to-vote", href: "/petitions" },
  { area: "campaigns", title: msg("mobile.discover.tileCampaigns", "Campaigns"), blurb: msg("mobile.discover.tileCampaignsBlurb", "Causes to back"), icon: "campaign", href: "/campaigns" },
  { area: "places", title: msg("mobile.discover.tilePlaces", "Places"), blurb: msg("mobile.discover.tilePlacesBlurb", "Support near you"), icon: "place", href: "/places" },
  { area: "heroes", title: msg("mobile.discover.tileHeroes", "Town heroes"), blurb: msg("mobile.discover.tileHeroesBlurb", "Celebrate local kindness"), icon: "emoji-people", href: "/town-heroes" },
];

const AreaTile = memo(function AreaTile({ tile }: { tile: Tile }) {
  const { spacing, radius } = useTheme();
  const t = useT();
  const a = areas[tile.area];
  const title = t.msg(tile.title);
  const blurb = t.msg(tile.blurb);
  const look = useTileLook(a.color, [a.color, a.deep]);
  return (
    <Pressable
      onPress={() => router.push(tile.href)}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${blurb}`}
      style={({ pressed }) => ({ flexGrow: 1, flexBasis: "46%", minWidth: 150, transform: [{ scale: pressed ? 0.97 : 1 }] })}
    >
      <LinearGradient colors={look.fill} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flexGrow: 1, borderRadius: radius.xl, padding: spacing.md, minHeight: 112, gap: spacing.xs, overflow: "hidden" }}>
        {/* The same icon again, large and faint, as decoration. */}
        <View style={{ position: "absolute", right: -14, top: -10, opacity: 0.12 }} pointerEvents="none">
          <Icon name={tile.icon} size={92} color={look.icon} />
        </View>
        <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: look.disc }}>
          <Icon name={tile.icon} size={22} color={look.icon} />
        </View>
        <AppText variant="cardTitle" style={{ color: look.title }}>
          {title}
        </AppText>
        <AppText variant="caption" style={{ color: look.body }}>
          {blurb}
        </AppText>
      </LinearGradient>
    </Pressable>
  );
});

export default function DiscoverScreen() {
  const { spacing } = useTheme();
  const t = useT();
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
    <Page area="discover" title={t("mobile.discover.title", "Discover")} subtitle={t("mobile.discover.subtitle", "Stories, clips, meetups and causes from the community.")} refreshing={refreshing} onRefresh={refresh}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
        {TILES.map((tile) => (
          <AreaTile key={tile.area} tile={tile} />
        ))}
      </View>

      <EventsRail showLoading empty={t("mobile.discover.eventsEmpty", "No upcoming events yet — host the first one!")} />

      <Rail title={t("mobile.discover.freshReads", "Fresh reads")} area="articles" href="/articles" loading={articles.isPending} error={articles.isError} onRetry={() => void articles.refetch()} empty={t("mobile.discover.articlesEmpty", "New articles land here soon.")}>
        {articles.articles.slice(0, 8).map((x) => (
          <MiniCard
            key={x.id}
            title={x.title}
            meta={[x.category?.name, x.readMinutes ? t("mobile.content.minRead", "{min} min read", { min: x.readMinutes }) : null].filter(Boolean).join(" · ")}
            uri={x.coverUrl}
            emoji="📰"
            area="articles"
            onPress={() => router.push(`/articles/${x.slug}`)}
          />
        ))}
      </Rail>

      <Rail title={t("mobile.discover.videoThemes", "Video themes")} area="library" href="/library" loading={themes.isPending} error={themes.isError} onRetry={() => void themes.refetch()} empty={t("mobile.discover.libraryEmpty", "The library is being filled with clips.")}>
        {(themes.data ?? []).slice(0, 8).map((th) => (
          <MiniCard
            key={th.id}
            title={th.name}
            meta={`${t.plural("mobile.library.clipsCount", th.clipCount, { one: "{count} clip", other: "{count} clips" })} · ${t.plural("mobile.library.followersCount", th.followerCount, { one: "{count} follower", other: "{count} followers" }, { count: compact(th.followerCount) })}`}
            uri={th.coverUrl}
            emoji={th.emoji ?? "🎬"}
            area="library"
            onPress={() => router.push(`/library/${th.slug}`)}
          />
        ))}
      </Rail>

      <ChatRoomsRail showLoading empty={t("mobile.discover.roomsEmpty", "No chat rooms open yet — check back soon.")} />

      <HeroesRail showLoading empty={t("mobile.discover.heroesEmpty", "Nobody nominated yet. Know someone who quietly makes things better?")} />

      <PetitionsRail showLoading empty={t("mobile.discover.petitionsEmpty", "No open petitions — start one for a cause you care about.")} />

      <Rail title={t("mobile.discover.liveCampaigns", "Live campaigns")} area="campaigns" href="/campaigns" loading={campaigns.isPending} error={campaigns.isError} onRetry={() => void campaigns.refetch()} empty={t("mobile.discover.campaignsEmpty", "No live campaigns right now.")}>
        {campaigns.campaigns.slice(0, 8).map((c) => (
          <MiniCard
            key={c.id}
            title={`${c.title}`}
            meta={[t.plural("mobile.campaigns.supportersCount", c.supporterCount, { one: "{count} supporter", other: "{count} supporters" }, { count: compact(c.supporterCount) }), c.category?.name].filter(Boolean).join(" · ")}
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
