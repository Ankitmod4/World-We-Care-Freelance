/**
 * My streams (GET /api/user/live/mine): every stream, newest first, with
 * status. LIVE / IDLE cards open the studio or End; ended ones open the
 * watch page (chat stays readable).
 */
import { useMemo, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { LiveCard, liveApi, liveKeys, useMyStreams } from "@/features/live";
import { alpha, useArea, useTheme, useTintedFill } from "@/theme";
import { AppText, Button, EmptyState, ErrorView, Icon, LoadingView, PageList, StatTile, toast } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";

export default function MyStreamsScreen() {
  const { colors, spacing, radius } = useTheme();
  const tinted = useTintedFill();
  const t = useT();
  const a = useArea("live");
  const qc = useQueryClient();
  const q = useMyStreams();
  const [ending, setEnding] = useState<string | null>(null);
  const list = q.data?.streams ?? [];
  const blocked = q.data?.blockedReason ?? null;

  const stats = useMemo(
    () => ({
      live: list.filter((s) => s.status === "LIVE").length,
      total: list.length,
      peak: list.reduce((n, s) => Math.max(n, s.viewerPeak), 0),
    }),
    [list],
  );

  const end = async (s: L.LiveStreamCard) => {
    if (!(await confirmAction({
        title: t("mobile.live.endConfirmTitle", "End this broadcast?"),
        message: t("mobile.live.endConfirmMessage", "Everyone watching will be disconnected."),
        confirmText: t("mobile.live.end", "End"),
        destructive: true,
      }))) return;
    setEnding(s.id);
    try {
      await liveApi.end(s.slug);
      toast(t("mobile.live.broadcastEnded", "Broadcast ended"), "success");
      void qc.invalidateQueries({ queryKey: liveKeys.all });
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setEnding(null);
    }
  };

  return (
    <PageList
      area="live"
      title={t("mobile.live.myStreamsTitle", "My streams")}
      subtitle={t("mobile.live.myStreamsSubtitle", "Everything you've set up, newest first.")}
      back
      action={q.data && !blocked ? { label: t("mobile.live.goLive", "Go live"), icon: "sensors", onPress: () => router.push("/live/new") } : undefined}
      intro={
        <View style={{ gap: spacing.md }}>
          {list.length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              <StatTile emoji="🔴" value={stats.live} label={t("mobile.live.statLiveNow", "Live now")} color={a.color} />
              <StatTile emoji="🎬" value={stats.total} label={t("mobile.live.statStreams", "Streams")} color={a.color} />
              <StatTile emoji="👀" value={t.number(stats.peak)} label={t("mobile.live.statBestPeak", "Best peak")} color={a.color} />
            </View>
          ) : null}
          {blocked ? (
            <View style={{ flexDirection: "row", gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: tinted(a.color, "12"), borderWidth: 1, borderColor: alpha(a.color, "40") }}>
              <Icon name="info-outline" size={18} color={a.text} />
              <AppText variant="caption" style={{ flex: 1, color: colors.text }}>
                {t.server(blocked)}
              </AppText>
            </View>
          ) : null}
        </View>
      }
      data={list}
      keyExtractor={(s) => s.id}
      renderItem={({ item }) => (
        <LiveCard
          stream={item}
          showStatus
          onPress={() => router.push(item.status === "ENDED" ? `/live/${item.slug}` : `/live/studio/${item.slug}`)}
          footer={
            item.status === "ENDED" ? (
              <Button title={t("mobile.live.viewChat", "View chat")} size="sm" variant="secondary" icon="chat-bubble-outline" onPress={() => router.push(`/live/${item.slug}`)} />
            ) : (
              <>
                <Button title={item.status === "LIVE" ? t("mobile.live.openStudio", "Open studio") : t("mobile.live.openBroadcast", "Open broadcast")} size="sm" icon="tune" color={a.strong} onPress={() => router.push(`/live/studio/${item.slug}`)} />
                <Button title={t("mobile.live.end", "End")} size="sm" variant="danger" icon="stop-circle" loading={ending === item.id} loadingTitle={t("mobile.live.ending", "Ending…")} onPress={() => void end(item)} />
              </>
            )
          }
        />
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      ListEmptyComponent={
        q.isPending ? (
          <LoadingView />
        ) : q.isError ? (
          <ErrorView error={q.error} onRetry={() => void q.refetch()} />
        ) : (
          <EmptyState
            emoji="🎥"
            title={t("mobile.live.mineEmptyTitle", "You haven't gone live yet")}
            message={
              blocked
                ? t("mobile.live.mineEmptyBlocked", "When going live is open to you, your streams will show up here.")
                : t("mobile.live.mineEmptyHint", "Set up a stream, check your camera, and share a moment with the community.")
            }
            color={a.color}
            actionLabel={blocked ? undefined : t("mobile.live.goLive", "Go live")}
            onAction={blocked ? undefined : () => router.push("/live/new")}
          />
        )
      }
      refreshing={q.isRefetching}
      onRefresh={() => void q.refetch()}
    />
  );
}
