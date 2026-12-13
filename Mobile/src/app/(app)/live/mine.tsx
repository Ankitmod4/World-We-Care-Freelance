/**
 * My streams (GET /api/user/live/mine), as in the design: UPCOMING (live or
 * not started yet) and PAST, each a text card with a status pill. LIVE /
 * IDLE cards open the studio or End; ended ones open the watch page (chat
 * stays readable).
 */
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { OwnContentWarningButton } from "@/features/content";
import { LiveCard, liveApi, liveKeys, useMyStreams } from "@/features/live";
import { useTheme } from "@/theme";
import { AppText, Button, EmptyState, ErrorView, Icon, LoadingView, Page, SectionHeader, toast, useCardLook } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";

export default function MyStreamsScreen() {
  const { colors, spacing, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const qc = useQueryClient();
  const q = useMyStreams();
  const [ending, setEnding] = useState<string | null>(null);
  const list = q.data?.streams ?? [];
  const blocked = q.data?.blockedReason ?? null;

  const upcoming = list.filter((s) => s.status !== "ENDED");
  const past = list.filter((s) => s.status === "ENDED");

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

  const renderCard = (item: L.LiveStreamCard): ReactNode => (
    <LiveCard
      key={item.id}
      stream={item}
      showStatus
      onPress={() => router.push(item.status === "ENDED" ? `/live/${item.slug}` : `/live/studio/${item.slug}`)}
      footer={
        <>
          {item.status === "ENDED" ? (
            <Button title={t("mobile.live.viewChat", "View chat")} size="sm" variant="secondary" icon="chat-bubble-outline" onPress={() => router.push(`/live/${item.slug}`)} />
          ) : (
            <>
              <Button title={item.status === "LIVE" ? t("mobile.live.openStudio", "Open studio") : t("mobile.live.openBroadcast", "Open broadcast")} size="sm" variant="secondary" icon="tune" onPress={() => router.push(`/live/studio/${item.slug}`)} />
              <Button title={t("mobile.live.end", "End")} size="sm" variant="danger" icon="stop-circle" loading={ending === item.id} loadingTitle={t("mobile.live.ending", "Ending…")} onPress={() => void end(item)} />
            </>
          )}
          <OwnContentWarningButton kind="stream" id={item.id} sensitive={item.sensitive} locked={item.sensitiveLocked} onChanged={() => void qc.invalidateQueries({ queryKey: liveKeys.all })} />
        </>
      }
    />
  );

  return (
    <Page
      area="live"
      title={t("mobile.live.myStreamsTitle", "My streams")}
      back
      action={q.data && !blocked ? { label: t("mobile.live.goLive", "Go live"), icon: "add", onPress: () => router.push("/live/new") } : undefined}
      refreshing={q.isRefetching}
      onRefresh={() => void q.refetch()}
    >
      {blocked ? (
        <View style={{ ...card, flexDirection: "row", gap: spacing.sm + 2, padding: spacing.md + 2 }}>
          <Icon name="info-outline" size={18} color={gold} />
          <AppText variant="caption" style={{ flex: 1, color: colors.text, fontSize: 14, lineHeight: 20 }}>
            {t.server(blocked)}
          </AppText>
        </View>
      ) : null}
      {q.isPending ? (
        <LoadingView />
      ) : q.isError ? (
        <ErrorView error={q.error} onRetry={() => void q.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState
          emoji="🎥"
          title={t("mobile.live.mineEmptyTitle", "You haven't gone live yet")}
          message={
            blocked
              ? t("mobile.live.mineEmptyBlocked", "When going live is open to you, your streams will show up here.")
              : t("mobile.live.mineEmptyHint", "Set up a stream, check your camera, and share a moment with the community.")
          }
          actionLabel={blocked ? undefined : t("mobile.live.goLive", "Go live")}
          onAction={blocked ? undefined : () => router.push("/live/new")}
        />
      ) : (
        <>
          {upcoming.length ? (
            <View style={{ gap: spacing.md - 2 }}>
              <SectionHeader title={t("mobile.live.upcoming", "Upcoming")} />
              {upcoming.map(renderCard)}
            </View>
          ) : null}
          {past.length ? (
            <View style={{ gap: spacing.md - 2 }}>
              <SectionHeader title={t("mobile.live.past", "Past")} />
              {past.map(renderCard)}
            </View>
          ) : null}
        </>
      )}
    </Page>
  );
}
