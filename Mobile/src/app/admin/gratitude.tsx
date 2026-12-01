import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Image } from "expo-image";
import { adminKey, gratitudeAdmin, humanize, statusColor, useAdminCursorQuery, useAdminMutation } from "@/features/admin";
import { mediaUrl } from "@/lib/utils/media";
import { timeAgo } from "@/lib/utils/time-ago";
import { openOnWeb } from "@/lib/utils/web-path";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Avatar, Button, Card, EmptyState, ErrorView, Icon, LoadingView, PageList, promptText, SegmentedControl, StatusPill } from "@/ui";
import type { AdminContent } from "@/types/api-types";

type Status = AdminContent.AdminGratitudeStatus | "ALL";

export default function GratitudeQueue() {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("notifications");
  const [status, setStatus] = useState<Status>("PENDING");
  const list = useAdminCursorQuery(adminKey("gratitude", status), (cursor) => gratitudeAdmin.list({ status, cursor }));
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const pending = list.data?.pages[0]?.pendingCount;

  const moderate = useAdminMutation(({ id, b }: { id: string; b: AdminContent.AdminGratitudeModerateRequest }) => gratitudeAdmin.moderate(id, b), {
    success: (r) => (r.item.status === "APPROVED" ? "Approved — it's on the wall 💛" : "Rejected. The author was told."),
    invalidate: [["admin", "gratitude"]],
  });

  const reject = async (id: string) => {
    const reason = await promptText({ title: "Why isn't it approved?", message: "The author sees this reason.", confirmText: "Reject", destructive: true });
    if (reason !== null) moderate.mutate({ id, b: { action: "reject", reason: reason || undefined } });
  };

  return (
    <PageList
      area="notifications"
      title="Gratitude 💛"
      subtitle={pending !== undefined ? `${pending} waiting for review` : "Every entry is reviewed before it's shown"}
      controls={
        <SegmentedControl<Status>
          options={[
            { value: "PENDING", label: "Pending", count: pending },
            { value: "APPROVED", label: "Approved" },
            { value: "REJECTED", label: "Rejected" },
            { value: "ALL", label: "All" },
          ]}
          value={status}
          onChange={setStatus}
          color={a.strong}
        />
      }
      data={items}
      keyExtractor={(x) => x.id}
      renderItem={({ item }) => (
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            {/* Admins see the real author even when the entry is anonymous. */}
            <Avatar uri={item.authorAvatar} name={item.authorName} size={36} color={a.color} />
            <View style={{ flex: 1 }}>
              <AppText variant="label">
                {item.authorName}
                {item.isAnonymous ? " (posted anonymously)" : ""}
              </AppText>
              <AppText variant="caption" tone="muted">
                {timeAgo(item.createdAt)} · {item.heartCount} reactions
              </AppText>
            </View>
            <StatusPill label={humanize(item.status)} color={statusColor(item.status)} />
          </View>
          <AppText>{item.body}</AppText>
          {item.imageUrl ? <Image source={mediaUrl(item.imageUrl)} style={{ width: "100%", aspectRatio: 4 / 3, maxHeight: 320, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }} contentFit="cover" /> : null}
          {item.video ? (
            <Button title="Watch video" icon="play-circle-outline" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => openOnWeb(item.video?.url ?? "")} style={{ alignSelf: "flex-start" }} />
          ) : null}
          {item.rejectionReason ? (
            <View style={{ flexDirection: "row", gap: spacing.xs, alignItems: "center" }}>
              <Icon name="info-outline" size={16} color={statusColors.danger} />
              <AppText variant="caption" tone="muted">
                {item.rejectionReason}
              </AppText>
            </View>
          ) : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.sm }}>
            {item.status !== "APPROVED" ? (
              <Button title="Approve" icon="check" size="sm" color={statusColors.success} disabled={moderate.isPending} onPress={() => moderate.mutate({ id: item.id, b: { action: "approve" } })} />
            ) : null}
            {item.status !== "REJECTED" ? <Button title="Reject" icon="close" variant="danger" size="sm" disabled={moderate.isPending} onPress={() => void reject(item.id)} /> : null}
          </View>
        </Card>
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={
        list.isPending ? (
          <LoadingView />
        ) : list.isError ? (
          <ErrorView error={list.error} onRetry={() => list.refetch()} />
        ) : (
          <EmptyState emoji={status === "PENDING" ? "✅" : "💛"} title={status === "PENDING" ? "All caught up" : "Nothing here"} message="New gratitude posts wait here until someone reviews them." color={a.color} />
        )
      }
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
      }}
      ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={a.color} style={{ margin: spacing.lg }} /> : undefined}
      refreshing={list.isRefetching && !list.isFetchingNextPage}
      onRefresh={() => void list.refetch()}
    />
  );
}
