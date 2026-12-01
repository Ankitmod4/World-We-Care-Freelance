import { useState } from "react";
import { View } from "react-native";
import { adminKey, liveAdmin, useAdminMutation, useAdminQuery } from "@/features/admin";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { openOnWeb } from "@/lib/utils/web-path";
import { statusColors, useArea, useTheme } from "@/theme";
import { AdminRow } from "@/features/admin";
import { Button, EmptyState, ErrorView, LoadingView, PageList, promptText, SearchField, SegmentedControl, StatusPill } from "@/ui";
import type { AdminCore } from "@/types/api-types";

type Status = "LIVE" | "IDLE" | "ENDED";
const ENDED_BY: Record<NonNullable<AdminCore.AdminStream["endedBy"]>, string> = { OWNER: "by the host", ADMIN: "by an admin", LIMIT: "time limit", STALE: "stalled" };

export default function AdminLive() {
  const { colors, spacing } = useTheme();
  const a = useArea("live");
  const [status, setStatus] = useState<Status>("LIVE");
  const [q, setQ] = useState("");
  const key = adminKey("live", status, q.trim());
  const list = useAdminQuery(key, () => liveAdmin.list({ status, q: q.trim() || undefined }), true, status === "LIVE" ? 15_000 : undefined);
  const end = useAdminMutation(({ id, reason }: { id: string; reason?: string }) => liveAdmin.end(id, { reason }), { success: "Broadcast ended.", invalidate: [["admin", "live"]] });
  const owner = useAdminMutation(({ userId, allowed }: { userId: string; allowed: boolean }) => liveAdmin.setOwner(userId, { allowed }), {
    success: (r) => (r.ended ? `Streaming blocked; ${r.ended} broadcast${r.ended === 1 ? "" : "s"} ended.` : "Streaming access updated."),
    invalidate: [["admin", "live"]],
  });
  const streams = list.data?.streams ?? [];

  const endIt = async (s: AdminCore.AdminStream) => {
    const reason = await promptText({ title: `End “${s.title}”?`, message: "The stream stops for everyone. Reason (optional, kept on the stream):", confirmText: "End broadcast", destructive: true });
    if (reason !== null) end.mutate({ id: s.id, reason: reason || undefined });
  };
  const block = async (s: AdminCore.AdminStream) => {
    if (!s.ownerUserId) return;
    if (await confirmAction({ title: `Stop ${s.ownerName} from going live?`, message: "Any broadcast they're running ends now. They aren't notified.", confirmText: "Block", destructive: true })) owner.mutate({ userId: s.ownerUserId, allowed: false });
  };

  return (
    <PageList
      area="live"
      title="Live 🎥"
      subtitle={status === "LIVE" ? `${streams.length} on air · refreshes every 15 s` : `${streams.length} shown (latest 50)`}
      controls={
        <View style={{ gap: spacing.sm }}>
          <SegmentedControl<Status>
            options={[
              { value: "LIVE", label: "🔴 Live" },
              { value: "IDLE", label: "Starting" },
              { value: "ENDED", label: "Ended" },
            ]}
            value={status}
            onChange={setStatus}
            color={a.strong}
          />
          <SearchField value={q} onChangeText={setQ} label="Search broadcasts" placeholder="Search title or host" />
        </View>
      }
      data={streams}
      keyExtractor={(s) => s.id}
      renderItem={({ item: s }) => (
        <AdminRow
          title={s.title}
          subtitle={`${s.ownerName}${s.category ? ` · ${s.category.emoji ?? ""} ${s.category.name}` : ""}`}
          pills={
            <>
              <StatusPill label={s.status === "LIVE" ? "Live" : s.status === "IDLE" ? "Starting" : "Ended"} color={s.status === "LIVE" ? statusColors.danger : statusColors.neutral} />
              {s.visibility === "UNLISTED" ? <StatusPill label="Unlisted" color={a.second} /> : null}
              {s.recording ? <StatusPill label="● Recording" color={a.color} /> : null}
              {!s.ownerCanStream ? <StatusPill label="Host blocked" color={statusColors.danger} /> : null}
            </>
          }
          meta={[
            s.status === "LIVE" ? `${s.viewerCount} watching (peak ${s.viewerPeak})` : `${s.viewCount} views · peak ${s.viewerPeak}`,
            s.startedAt ? `started ${timeAgo(s.startedAt)}` : `created ${timeAgo(s.createdAt)}`,
            s.endedBy ? `ended ${ENDED_BY[s.endedBy]}${s.endReason ? `: ${s.endReason}` : ""}` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          emoji={s.category?.emoji ?? "🎥"}
          gradient={[a.color, a.deep]}
          actions={
            <>
              {s.status !== "ENDED" ? <Button title="View" icon="open-in-new" variant="ghost" size="sm" color={a.text} onPress={() => openOnWeb(`/live/${s.slug}`)} /> : null}
              {s.status !== "ENDED" ? <Button title="End now" icon="stop-circle" variant="danger" size="sm" disabled={end.isPending} onPress={() => void endIt(s)} /> : null}
              {s.ownerUserId ? (
                s.ownerCanStream ? (
                  <Button title="Block host" icon="videocam-off" variant="ghost" size="sm" color={colors.danger} disabled={owner.isPending} onPress={() => void block(s)} />
                ) : (
                  <Button title="Allow host again" icon="videocam" variant="tonal" size="sm" color={statusColors.success} disabled={owner.isPending} onPress={() => owner.mutate({ userId: s.ownerUserId ?? "", allowed: true })} />
                )
              ) : null}
            </>
          }
        />
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={list.isPending ? <LoadingView /> : list.isError ? <ErrorView error={list.error} onRetry={() => list.refetch()} /> : <EmptyState emoji="🎥" title={status === "LIVE" ? "Nobody is live" : "Nothing here"} message="Broadcasts show up here while they run." color={a.color} />}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
