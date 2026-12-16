import { useState } from "react";
import { View } from "react-native";
import { AdminContentWarning, AdminRow, adminKey, CAVALRY_SECTION, liveAdmin, OWNER_VERIFIED, useAdminMutation, useAdminQuery } from "@/features/admin";
import { msg, useT, type Msg } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { router } from "expo-router";
import { statusColors, useArea, useTheme } from "@/theme";
import { Button, EmptyState, ErrorView, LoadingView, Pager, PageList, promptText, SearchField, SegmentedControl, StatusPill } from "@/ui";
import type { AdminCore } from "@/types/api-types";

type Status = "LIVE" | "IDLE" | "ENDED";
/** "ended {how}" — how the broadcast ended. */
const ENDED_BY: Record<NonNullable<AdminCore.AdminStream["endedBy"]>, Msg> = {
  OWNER: msg("mobile.admin.liveEndedByOwner", "by the host"),
  ADMIN: msg("mobile.admin.liveEndedByAdmin", "by an admin"),
  LIMIT: msg("mobile.admin.liveEndedByLimit", "time limit"),
  STALE: msg("mobile.admin.liveEndedByStale", "stalled"),
};

export default function AdminLive() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const a = useArea("live");
  const [status, setStatus] = useState<Status>("LIVE");
  const [q, setQ] = useState("");
  // History comes 50 at a time.
  const [page, setPage] = useState(1);
  const key = adminKey("live", status, q.trim(), page);
  const list = useAdminQuery(key, () => liveAdmin.list({ status, q: q.trim() || undefined, page }), true, status === "LIVE" ? 15_000 : undefined);
  const end = useAdminMutation(
    ({ id, reason, deleteRecording }: { id: string; reason?: string; deleteRecording: boolean }) => liveAdmin.end(id, { reason, deleteRecording }),
    {
      // cutOff false: marked ended, but the media server didn't confirm the host was cut off.
      success: (r) =>
        r.cutOff
          ? t("mobile.admin.liveEndedToast", "Broadcast ended.")
          : t("mobile.admin.liveNotCutOff", "Ended and its key revoked, but the streaming server didn't confirm the host was cut off. Check the server's connection in Settings."),
      invalidate: [["admin", "live"]],
    },
  );
  const removeRecording = useAdminMutation(({ id, reason }: { id: string; reason?: string }) => liveAdmin.removeRecording(id, reason), {
    success: t("mobile.admin.liveRecordingRemoved", "Recording removed."),
    invalidate: [["admin", "live"]],
  });
  const owner = useAdminMutation(({ userId, allowed }: { userId: string; allowed: boolean }) => liveAdmin.setOwner(userId, { allowed }), {
    success: (r) =>
      r.ended
        ? t.plural("mobile.admin.liveBlockedEnded", r.ended, { one: "Streaming blocked; {count} broadcast ended.", other: "Streaming blocked; {count} broadcasts ended." })
        : t("mobile.admin.liveAccessUpdated", "Streaming access updated."),
    invalidate: [["admin", "live"]],
  });
  const streams = list.data?.streams ?? [];

  const endIt = async (s: AdminCore.AdminStream) => {
    const reason = await promptText({
      maxLength: 2000,
      title: t("mobile.admin.liveEndConfirmTitle", "End “{title}”?", { title: s.title }),
      message: t("mobile.admin.liveEndConfirmMessage2", "The stream stops for everyone. The host is told this reason (optional), and it's kept on the stream:"),
      confirmText: t("mobile.admin.liveEndBroadcast", "End broadcast"),
      destructive: true,
    });
    if (reason === null) return;
    const deleteRecording = await confirmAction({
      title: t("mobile.admin.liveRemoveRecordingTitle", "Remove its recording too?"),
      message: t("mobile.admin.liveRemoveRecordingMessage", "For a prohibited broadcast, remove it so nobody can watch it later. Keep it if you only ended it for another reason."),
      confirmText: t("mobile.admin.liveRemoveRecording", "Remove recording"),
      cancelText: t("mobile.admin.liveKeepRecording", "Keep it"),
      destructive: true,
    });
    end.mutate({ id: s.id, reason: reason || undefined, deleteRecording });
  };
  const removeRecordingOf = async (s: AdminCore.AdminStream) => {
    const reason = await promptText({
      maxLength: 2000,
      title: t("mobile.admin.liveRemoveRecordingOfTitle", "Remove the recording of “{title}”?", { title: s.title }),
      message: t("mobile.admin.liveRemoveRecordingOfMessage", "Nobody will be able to watch it. Reason (optional, kept on the record):"),
      confirmText: t("mobile.admin.liveRemoveRecording", "Remove recording"),
      destructive: true,
    });
    if (reason !== null) removeRecording.mutate({ id: s.id, reason: reason || undefined });
  };
  const block = async (s: AdminCore.AdminStream) => {
    if (!s.ownerUserId) return;
    if (await confirmAction({
        title: t("mobile.admin.liveBlockConfirmTitle", "Stop {name} from going live?", { name: s.ownerName }),
        message: t("mobile.admin.liveBlockConfirmMessage", "Any broadcast they're running ends now. They aren't notified."),
        confirmText: t("mobile.admin.liveBlock", "Block"),
        destructive: true,
      })) owner.mutate({ userId: s.ownerUserId, allowed: false });
  };

  return (
    <PageList
      area="live"
      title={t("mobile.admin.liveTitle", "Live")}
      subtitle={
        status === "LIVE"
          ? t("mobile.admin.liveOnAir", "{count} on air · refreshes every 15 s", { count: t.number(streams.length) })
          : t("mobile.admin.liveShownPage", "{count} shown · page {page}", { count: t.number(streams.length), page: t.number(page) })
      }
      controls={
        <View style={{ gap: spacing.sm }}>
          <SegmentedControl<Status>
            options={[
              { value: "LIVE", emoji: "🔴", label: t("mobile.admin.liveFilterLive", "Live") },
              { value: "IDLE", label: t("mobile.admin.liveStarting", "Starting") },
              { value: "ENDED", label: t("mobile.admin.liveEnded", "Ended") },
            ]}
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
            color={a.strong}
          />
          <SearchField value={q} onChangeText={(v) => { setQ(v); setPage(1); }} label={t("mobile.admin.liveSearchLabel", "Search broadcasts")} placeholder={t("mobile.admin.liveSearchPlaceholder", "Search title or host")} />
        </View>
      }
      data={streams}
      keyExtractor={(s) => s.id}
      renderItem={({ item: s }) => (
        <AdminRow
          title={s.title}
          subtitle={`${s.ownerName}${s.category ? ` · ${s.category.name}` : ""}`}
          pills={
            <>
              <StatusPill
                label={s.status === "LIVE" ? t("mobile.admin.liveLive", "Live") : s.status === "IDLE" ? t("mobile.admin.liveStarting", "Starting") : t("mobile.admin.liveEnded", "Ended")} color={s.status === "LIVE" ? statusColors.danger : statusColors.neutral} />
              {s.visibility === "UNLISTED" ? <StatusPill label={t("mobile.admin.liveUnlisted", "Unlisted")} color={a.second} /> : null}
              {s.recording ? <StatusPill label={t("mobile.admin.liveRecording", "● Recording")} color={a.color} /> : null}
              {!s.ownerCanStream ? <StatusPill label={t("mobile.admin.liveHostBlocked", "Host blocked")} color={statusColors.danger} /> : null}
              {s.sensitive ? (
                <StatusPill
                  label={s.sensitiveLocked ? t("mobile.admin.sensitive.pillLocked", "Content warning (moderator)") : t("mobile.admin.sensitive.pill", "Content warning")}
                  color={statusColors.warning}
                />
              ) : null}
              {s.category?.section ? (
                <StatusPill emoji={CAVALRY_SECTION[s.category.section].emoji} label={t.msg(CAVALRY_SECTION[s.category.section].label)} color={CAVALRY_SECTION[s.category.section].color} />
              ) : null}
              {(s.ownerVerified ?? []).map((k) => {
                const badge = OWNER_VERIFIED[k];
                return badge ? <StatusPill key={k} emoji={badge.emoji} label={t.msg(badge.label)} color={statusColors.success} /> : null;
              })}
            </>
          }
          meta={[
            s.status === "LIVE"
              ? t("mobile.admin.liveWatching", "{count} watching (peak {peak})", { count: t.number(s.viewerCount), peak: t.number(s.viewerPeak) })
              : t("mobile.admin.liveViewsPeak", "{count} views · peak {peak}", { count: t.number(s.viewCount), peak: t.number(s.viewerPeak) }),
            s.startedAt ? t("mobile.admin.liveStartedAgo", "started {ago}", { ago: timeAgo(s.startedAt) }) : t("mobile.admin.liveCreatedAgo", "created {ago}", { ago: timeAgo(s.createdAt) }),
            s.endedBy
              ? s.endReason
                ? t("mobile.admin.liveEndedHowReason", "ended {how}: {reason}", { how: t.msg(ENDED_BY[s.endedBy]), reason: s.endReason })
                : t("mobile.admin.liveEndedHow", "ended {how}", { how: t.msg(ENDED_BY[s.endedBy]) })
              : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          emoji={s.category?.emoji ?? "🎥"}
          gradient={[a.color, a.deep]}
          actions={
            <>
              {s.status !== "ENDED" ? <Button title={t("mobile.admin.liveView", "View")} icon="open-in-new" variant="ghost" size="sm" color={a.text} onPress={() => router.push(`/live/${s.slug}`)} /> : null}
              <AdminContentWarning kind="stream" id={s.id} sensitive={s.sensitive} invalidate={[["admin", "live"]]} />
              {s.status !== "ENDED" ? <Button title={t("mobile.admin.liveEndNow", "End now")} icon="stop-circle" variant="danger" size="sm" disabled={end.isPending} onPress={() => void endIt(s)} /> : null}
              {s.hasRecording ? <Button title={t("mobile.admin.liveRemoveRecording", "Remove recording")} icon="delete-outline" variant="ghost" size="sm" color={colors.danger} disabled={removeRecording.isPending} onPress={() => void removeRecordingOf(s)} /> : null}
              {s.ownerUserId ? (
                s.ownerCanStream ? (
                  <Button
                    title={t("mobile.admin.liveBlockHost", "Block host")}
                    icon="videocam-off" variant="ghost" size="sm" color={colors.danger} disabled={owner.isPending} onPress={() => void block(s)} />
                ) : (
                  <Button
                    title={t("mobile.admin.liveAllowHost", "Allow host again")}
                    icon="videocam" variant="tonal" size="sm" color={statusColors.success} disabled={owner.isPending} onPress={() => owner.mutate({ userId: s.ownerUserId ?? "", allowed: true })} />
                )
              ) : null}
            </>
          }
        />
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={list.isPending ? <LoadingView /> : list.isError ? <ErrorView error={list.error} onRetry={() => list.refetch()} /> : <EmptyState
            emoji="🎥"
            title={status === "LIVE" ? t("mobile.admin.liveNobodyLive", "Nobody is live") : t("mobile.admin.liveNothingHere", "Nothing here")}
            message={t("mobile.admin.liveEmptyMessage", "Broadcasts show up here while they run.")}
            color={a.color}
          />}
      ListFooterComponent={
        status !== "LIVE" && (page > 1 || streams.length >= 50) ? (
          <Pager page={page} pageCount={streams.length >= 50 ? page + 1 : page} onPage={setPage} color={a.strong} />
        ) : undefined
      }
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
