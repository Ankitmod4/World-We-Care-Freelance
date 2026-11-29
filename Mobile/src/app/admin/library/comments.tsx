import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { adminKey, humanize, libraryAdmin, statusColor, useAdminMutation, useAdminQuery } from "@/features/admin";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, LoadingView, PageList, promptText, StatusPill } from "@/ui";
import type { AdminContent } from "@/types/api-types";

export default function ClipComments() {
  const { colors, spacing } = useTheme();
  const a = useArea("saved");
  const { clipId = "", title } = useLocalSearchParams<{ clipId: string; title?: string }>();
  const list = useAdminQuery(adminKey("clip-comments", clipId), () => libraryAdmin.clipComments(clipId));
  const act = useAdminMutation(({ id, b }: { id: string; b: AdminContent.AdminClipCommentActionRequest }) => libraryAdmin.commentAction(id, b), {
    success: (r) => (r.status === "REMOVED" ? "Comment removed." : "Comment restored."),
    invalidate: [["admin", "clip-comments", clipId], ["admin", "library-theme"]],
  });
  const comments = list.data?.comments ?? [];
  const byId = new Map(comments.map((c) => [c.id, c]));

  const removeIt = async (c: AdminContent.AdminClipComment) => {
    const reason = await promptText({ title: "Remove this comment?", message: "Optional note for the team (not shown to the author).", confirmText: "Remove", destructive: true });
    if (reason !== null) act.mutate({ id: c.id, b: { action: "remove", reason: reason || undefined } });
  };

  return (
    <PageList
      area="saved"
      title="Clip comments 💬"
      subtitle={title ? `On “${title}” · ${comments.length} comments` : `${comments.length} comments`}
      data={comments}
      keyExtractor={(c) => c.id}
      renderItem={({ item: c }) => (
        <Card style={c.parentId ? { marginLeft: spacing.xl } : undefined}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
            <AppText variant="label">
              {c.authorName}
              {c.isAnonymous ? " (anonymous)" : ""}
            </AppText>
            <AppText variant="caption" tone="muted">
              {timeAgo(c.createdAt)} · {c.likeCount} likes
            </AppText>
            <StatusPill label={humanize(c.status)} color={statusColor(c.status)} />
          </View>
          {c.parentId && byId.get(c.parentId) ? (
            <AppText variant="caption" tone="muted">
              Replying to {byId.get(c.parentId)?.authorName}
            </AppText>
          ) : null}
          <AppText style={c.status === "REMOVED" ? { textDecorationLine: "line-through", color: colors.textMuted } : undefined}>{c.body}</AppText>
          {c.removedReason ? (
            <AppText variant="caption" tone="muted">
              Removed: {c.removedReason}
            </AppText>
          ) : null}
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            {c.status === "PUBLISHED" ? (
              <Button title="Remove" icon="remove-circle-outline" variant="danger" size="sm" disabled={act.isPending} onPress={() => void removeIt(c)} />
            ) : (
              <Button title="Restore" icon="restore" variant="tonal" size="sm" color={statusColors.success} disabled={act.isPending} onPress={() => act.mutate({ id: c.id, b: { action: "restore" } })} />
            )}
          </View>
        </Card>
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={
        list.isPending ? <LoadingView /> : list.isError ? <ErrorView error={list.error} onRetry={() => list.refetch()} /> : <EmptyState emoji="💬" title="No comments yet" message="Comments on this clip show up here." color={a.color} />
      }
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
