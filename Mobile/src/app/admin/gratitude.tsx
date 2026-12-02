import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Image } from "expo-image";
import { adminKey, gratitudeAdmin, humanize, statusColor, useAdminCursorQuery, useAdminMutation } from "@/features/admin";
import { VideoPlayer } from "@/features/content";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useStatusColors, useTheme } from "@/theme";
import { AppText, Avatar, Button, Card, EmptyState, ErrorView, Icon, LoadingView, PageList, promptText, SegmentedControl, StatusPill } from "@/ui";
import type { AdminContent } from "@/types/api-types";

type Status = AdminContent.AdminGratitudeStatus | "ALL";

export default function GratitudeQueue() {
  const { colors, spacing, radius } = useTheme();
  const stText = useStatusColors().text;
  const t = useT();
  const a = useArea("notifications");
  const [status, setStatus] = useState<Status>("PENDING");
  const list = useAdminCursorQuery(adminKey("gratitude", status), (cursor) => gratitudeAdmin.list({ status, cursor }));
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const pending = list.data?.pages[0]?.pendingCount;

  const moderate = useAdminMutation(({ id, b }: { id: string; b: AdminContent.AdminGratitudeModerateRequest }) => gratitudeAdmin.moderate(id, b), {
    success: (r) =>
      r.item.status === "APPROVED" ? t("mobile.admin.gratitudeApprovedToast", "Approved — it's on the wall 💛") : t("mobile.admin.gratitudeRejectedToast", "Rejected. The author was told."),
    invalidate: [["admin", "gratitude"]],
  });

  const reject = async (id: string) => {
    const reason = await promptText({
      maxLength: 2000,
      title: t("mobile.admin.gratitudeRejectTitle", "Why isn't it approved?"),
      message: t("mobile.admin.gratitudeRejectMessage", "The author sees this reason."),
      confirmText: t("mobile.admin.gratitudeReject", "Reject"),
      destructive: true,
    });
    if (reason !== null) moderate.mutate({ id, b: { action: "reject", reason: reason || undefined } });
  };

  return (
    <PageList
      area="notifications"
      title={t("mobile.admin.gratitudeTitle", "Gratitude 💛")}
      subtitle={
        pending !== undefined
          ? t("mobile.admin.gratitudePendingCount", "{count} waiting for review", { count: t.number(pending) })
          : t("mobile.admin.gratitudeSubtitle", "Every entry is reviewed before it's shown")
      }
      controls={
        <SegmentedControl<Status>
          options={[
            { value: "PENDING", label: t("mobile.admin.gratitudeFilterPending", "Pending"), count: pending },
            { value: "APPROVED", label: t("mobile.admin.gratitudeFilterApproved", "Approved") },
            { value: "REJECTED", label: t("mobile.admin.gratitudeFilterRejected", "Rejected") },
            { value: "ALL", label: t("mobile.admin.gratitudeFilterAll", "All") },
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
                {item.isAnonymous ? t("mobile.admin.gratitudeAnonymousSuffix", " (posted anonymously)") : ""}
              </AppText>
              <AppText variant="caption" tone="muted">
                {t("mobile.admin.gratitudeMeta", "{ago} · {count} reactions", { ago: timeAgo(item.createdAt), count: t.number(item.heartCount) })}
              </AppText>
            </View>
            <StatusPill label={humanize(item.status)} color={statusColor(item.status)} />
          </View>
          <AppText>{item.body}</AppText>
          {item.imageUrl ? <Image source={mediaUrl(item.imageUrl)} style={{ width: "100%", aspectRatio: 4 / 3, maxHeight: 320, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }} contentFit="cover" /> : null}
          {item.video ? (
            <VideoPlayer
              videoUrl={item.video.url}
              posterUrl={item.video.posterUrl}
              aspectRatio={item.video.width && item.video.height ? item.video.width / item.video.height : undefined}
              title={t("mobile.admin.gratitudeVideoTitle", "Gratitude video by {name}", { name: item.authorName })}
              color={a.color}
            />
          ) : null}
          {item.rejectionReason ? (
            <View style={{ flexDirection: "row", gap: spacing.xs, alignItems: "center" }}>
              <Icon name="info-outline" size={16} color={stText.danger} />
              <AppText variant="caption" tone="muted">
                {item.rejectionReason}
              </AppText>
            </View>
          ) : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.sm }}>
            {item.status !== "APPROVED" ? (
              <Button title={t("mobile.admin.gratitudeApprove", "Approve")} icon="check" size="sm" color={statusColors.success} disabled={moderate.isPending} onPress={() => moderate.mutate({ id: item.id, b: { action: "approve" } })} />
            ) : null}
            {item.status !== "REJECTED" ? <Button title={t("mobile.admin.gratitudeReject", "Reject")} icon="close" variant="danger" size="sm" disabled={moderate.isPending} onPress={() => void reject(item.id)} /> : null}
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
          <EmptyState
            emoji={status === "PENDING" ? "✅" : "💛"}
            title={status === "PENDING" ? t("mobile.admin.gratitudeAllCaughtUp", "All caught up") : t("mobile.admin.gratitudeNothingHere", "Nothing here")}
            message={t("mobile.admin.gratitudeEmptyMessage", "New gratitude posts wait here until someone reviews them.")}
            color={a.color}
          />
        )
      }
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
      }}
      ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={a.color} style={{ margin: spacing.lg }} accessibilityLabel={t("mobile.admin.gratitudeLoadingMore", "Loading more entries")} /> : undefined}
      refreshing={list.isRefetching && !list.isFetchingNextPage}
      onRefresh={() => void list.refetch()}
    />
  );
}
