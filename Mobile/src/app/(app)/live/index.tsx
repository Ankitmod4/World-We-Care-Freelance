/**
 * Live now — PUBLIC streams that are LIVE (GET /api/user/live, refreshed every
 * 30 s), category chips with live counts, "Go live" when allowed (otherwise
 * the server's reason), and a quick link to the member's own stream.
 */
import { useMemo, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { CategoryFilter } from "@/features/content";
import { LiveCard, useLiveBrowse, useMyStreams } from "@/features/live";
import { useT } from "@/lib/i18n";
import { alpha, useArea, useTheme, useTintedFill } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, Icon, IconButton, LoadingView, PageList } from "@/ui";

export default function LiveHomeScreen() {
  const { colors, spacing, radius } = useTheme();
  const tinted = useTintedFill();
  const t = useT();
  const a = useArea("live");
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ category?: string }>();
  const [category, setCategory] = useState(typeof params.category === "string" ? params.category.toLowerCase() : "");
  const q = useLiveBrowse(category);
  const mine = useMyStreams();

  const cols = width >= 700 ? 2 : 1;
  const streams = q.data?.streams ?? [];
  const blocked = q.data?.blockedReason ?? null;
  const canGoLive = !!q.data && !blocked;
  const active = (mine.data?.streams ?? []).find((s) => s.status === "LIVE") ?? (mine.data?.streams ?? []).find((s) => s.status === "IDLE");

  const chips = useMemo(
    () => (q.data?.categories ?? []).filter((c) => c.liveCount > 0 || c.slug === category).map((c) => ({ slug: c.slug, name: c.name, emoji: c.emoji, count: c.liveCount })),
    [q.data?.categories, category],
  );
  const totalViewers = streams.reduce((n, s) => n + s.viewerCount, 0);

  return (
    <PageList
      key={`cols-${cols}`}
      area="live"
      title={t("mobile.live.homeTitle", "Live now")}
      subtitle={
        streams.length
          ? t.plural("mobile.live.homeSubtitle", streams.length, { one: "{count} live · {viewers} watching", other: "{count} live · {viewers} watching" }, { viewers: t.number(totalViewers) })
          : t("mobile.live.homeSubtitleEmpty", "Watch members broadcast live, and go live yourself.")
      }
      action={canGoLive ? { label: t("mobile.live.goLive", "Go live"), icon: "sensors", onPress: () => router.push("/live/new") } : undefined}
      right={<IconButton icon="video-library" label={t("mobile.live.myStreams", "My streams")} tone="glass" onPress={() => router.push("/live/mine")} />}
      controls={<CategoryFilter options={chips} value={category} onChange={setCategory} />}
      intro={
        <View style={{ gap: spacing.md }}>
          {active ? (
            <Card tinted color={a.color} onPress={() => router.push(`/live/studio/${active.slug}`)} accessibilityLabel={t("mobile.live.openStudioFor", "Open the studio for {title}", { title: active.title })}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: a.strong }}>
                  <Icon name={active.status === "LIVE" ? "sensors" : "videocam"} size={20} color={colors.onHero} />
                </View>
                <View style={{ flex: 1 }}>
                  <AppText variant="label" style={{ color: a.text }}>
                    {active.status === "LIVE" ? t("mobile.live.youreLiveNow", "You're live right now") : t("mobile.live.streamReady", "Your stream is ready")}
                  </AppText>
                  <AppText variant="caption" tone="muted">
                    {t("mobile.live.openStudioLine", "{title} · Open the studio ›", { title: active.title })}
                  </AppText>
                </View>
              </View>
            </Card>
          ) : null}
          {blocked && !(active && /already broadcasting/i.test(blocked)) ? (
            <View accessibilityRole="text" style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-start", padding: spacing.md, borderRadius: radius.lg, backgroundColor: tinted(a.color, "12"), borderWidth: 1, borderColor: alpha(a.color, "40") }}>
              <Icon name="info-outline" size={18} color={a.text} />
              <AppText variant="caption" style={{ flex: 1, color: colors.text }}>
                <AppText variant="caption" style={{ fontWeight: "700", color: colors.text }}>{t("mobile.live.goingLiveLabel", "Going live:")} </AppText>
                {t.server(blocked)}
              </AppText>
            </View>
          ) : null}
        </View>
      }
      data={streams}
      numColumns={cols}
      columnWrapperStyle={cols > 1 ? { gap: spacing.md } : undefined}
      keyExtractor={(s) => s.id}
      renderItem={({ item }) => <LiveCard stream={item} onPress={() => router.push(`/live/${item.slug}`)} />}
      ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      ListEmptyComponent={
        q.isPending ? (
          <LoadingView />
        ) : q.isError ? (
          <ErrorView error={q.error} onRetry={() => void q.refetch()} />
        ) : q.data?.unknownCategory ? (
          <EmptyState emoji="🧭" title={t("mobile.live.categoryUnavailable", "That category isn't available")} message={t("mobile.live.categoryUnavailableHint", "It may have been retired. Have a look at everything that's live instead.")} color={a.color} actionLabel={t("mobile.live.clearFilter", "Clear filter")} onAction={() => setCategory("")} />
        ) : category ? (
          <View style={{ gap: spacing.md }}>
            <EmptyState emoji="🎥" title={t("mobile.live.emptyCategory", "Nobody's live in this category")} message={t("mobile.live.emptyCategoryHint", "Streams appear here the moment someone goes live.")} color={a.color} actionLabel={t("mobile.live.clearFilter", "Clear filter")} onAction={() => setCategory("")} />
          </View>
        ) : (
          <EmptyState
            emoji="🎥"
            title={t("mobile.live.emptyTitle", "Nobody's live right now")}
            message={
              canGoLive
                ? t("mobile.live.emptyCanGoLive", "Be the first — share a session, a talk or a moment with the community.")
                : t("mobile.live.emptyPullToRefresh", "Streams appear here the moment someone goes live. Pull down to refresh.")
            }
            color={a.color}
            actionLabel={canGoLive ? t("mobile.live.goLive", "Go live") : undefined}
            onAction={canGoLive ? () => router.push("/live/new") : undefined}
          />
        )
      }
      ListFooterComponent={
        streams.length ? (
          <View style={{ paddingTop: spacing.xl, alignItems: "center" }}>
            <Button title={t("mobile.live.myStreams", "My streams")} variant="ghost" icon="video-library" onPress={() => router.push("/live/mine")} />
          </View>
        ) : undefined
      }
      refreshing={q.isRefetching && !q.isPending}
      onRefresh={() => {
        void q.refetch();
        void mine.refetch();
      }}
    />
  );
}
