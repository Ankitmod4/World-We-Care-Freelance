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
import { confirmAction } from "@/lib/utils/confirm";
import { LiveCard, liveApi, liveKeys, useMyStreams } from "@/features/live";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Button, EmptyState, ErrorView, Icon, LoadingView, PageList, StatTile, toast } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";

export default function MyStreamsScreen() {
  const { colors, spacing, radius } = useTheme();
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
    if (!(await confirmAction({ title: "End this broadcast?", message: "Everyone watching will be disconnected.", confirmText: "End", destructive: true }))) return;
    setEnding(s.id);
    try {
      await liveApi.end(s.slug);
      toast("Broadcast ended", "success");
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
      title="My streams 🎬"
      subtitle="Everything you've set up, newest first."
      back
      action={q.data && !blocked ? { label: "Go live", icon: "sensors", onPress: () => router.push("/live/new") } : undefined}
      intro={
        <View style={{ gap: spacing.md }}>
          {list.length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              <StatTile emoji="🔴" value={stats.live} label="Live now" color={a.color} />
              <StatTile emoji="🎬" value={stats.total} label="Streams" color={a.color} />
              <StatTile emoji="👀" value={stats.peak.toLocaleString()} label="Best peak" color={a.color} />
            </View>
          ) : null}
          {blocked ? (
            <View style={{ flexDirection: "row", gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: alpha(a.color, "12"), borderWidth: 1, borderColor: alpha(a.color, "40") }}>
              <Icon name="info-outline" size={18} color={a.text} />
              <AppText variant="caption" style={{ flex: 1, color: colors.text }}>
                {blocked}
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
              <Button title="View chat" size="sm" variant="secondary" icon="chat-bubble-outline" onPress={() => router.push(`/live/${item.slug}`)} />
            ) : (
              <>
                <Button title={item.status === "LIVE" ? "Open studio" : "Open broadcast"} size="sm" icon="tune" color={a.strong} onPress={() => router.push(`/live/studio/${item.slug}`)} />
                <Button title="End" size="sm" variant="danger" icon="stop-circle" loading={ending === item.id} loadingTitle="Ending…" onPress={() => void end(item)} />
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
            title="You haven't gone live yet"
            message={blocked ? "When going live is open to you, your streams will show up here." : "Set up a stream, check your camera, and share a moment with the community."}
            color={a.color}
            actionLabel={blocked ? undefined : "Go live"}
            onAction={blocked ? undefined : () => router.push("/live/new")}
          />
        )
      }
      refreshing={q.isRefetching}
      onRefresh={() => void q.refetch()}
    />
  );
}
