import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { adminKey, articlesAdmin, humanize, statusColor, useAdminMutation, useAdminQuery } from "@/features/admin";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Avatar, Button, Card, EmptyState, ErrorView, LoadingView, PageList, promptText, SegmentedControl, StatusPill } from "@/ui";
import type { AdminContent } from "@/types/api-types";

type Filter = "ALL" | AdminContent.AdminArticleCommentStatus;

/** Article comment moderation (new backend routes: GET /api/admin/articles/[id]/comments, POST /api/admin/article-comments/[id]). */
export default function ArticleComments() {
  const { colors, spacing } = useTheme();
  const a = useArea("journal");
  const { id = "", title } = useLocalSearchParams<{ id: string; title?: string }>();
  const [filter, setFilter] = useState<Filter>("ALL");
  const list = useAdminQuery(adminKey("article-comments", id), () => articlesAdmin.comments(id));
  const act = useAdminMutation(({ commentId, b }: { commentId: string; b: AdminContent.AdminArticleCommentActionRequest }) => articlesAdmin.commentAction(commentId, b), {
    success: (r) => (r.status === "REMOVED" ? `Comment removed. ${r.commentCount} visible now.` : `Comment restored. ${r.commentCount} visible now.`),
    invalidate: [["admin", "article-comments", id], ["admin", "article", id], ["admin", "articles"]],
  });

  const all = list.data?.comments ?? [];
  const byId = new Map(all.map((c) => [c.id, c]));
  const shown = filter === "ALL" ? all : all.filter((c) => c.status === filter);
  const removedCount = all.filter((c) => c.status === "REMOVED").length;

  const remove = async (c: AdminContent.AdminArticleComment) => {
    const reason = await promptText({ title: "Remove this comment?", message: "It disappears for members. The note is for the team only.", confirmText: "Remove", destructive: true });
    if (reason !== null) act.mutate({ commentId: c.id, b: { action: "remove", reason: reason || undefined } });
  };

  return (
    <PageList
      area="journal"
      title="Article comments 💬"
      subtitle={title ? `On “${title}” · ${all.length - removedCount} visible, ${removedCount} removed` : undefined}
      controls={
        <SegmentedControl<Filter>
          options={[
            { value: "ALL", label: "All", count: all.length },
            { value: "PUBLISHED", label: "Visible", count: all.length - removedCount },
            { value: "REMOVED", label: "Removed", count: removedCount },
          ]}
          value={filter}
          onChange={setFilter}
          color={a.strong}
        />
      }
      data={shown}
      keyExtractor={(c) => c.id}
      renderItem={({ item: c }) => (
        <Card style={c.parentId ? { marginLeft: spacing.xl } : undefined}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            {/* Admins see the real author even when the comment is anonymous. */}
            <Avatar uri={c.authorAvatar} name={c.authorName} size={32} color={a.color} />
            <View style={{ flex: 1 }}>
              <AppText variant="label">
                {c.authorName}
                {c.isAnonymous ? " (posted anonymously)" : ""}
              </AppText>
              <AppText variant="caption" tone="muted">
                {timeAgo(c.createdAt)} · {c.likeCount} reactions
                {c.parentId && byId.get(c.parentId) ? ` · reply to ${byId.get(c.parentId)?.authorName}` : ""}
              </AppText>
            </View>
            <StatusPill label={humanize(c.status)} color={statusColor(c.status)} />
          </View>
          <AppText style={c.status === "REMOVED" ? { textDecorationLine: "line-through", color: colors.textMuted } : undefined}>{c.body}</AppText>
          {c.removedReason ? (
            <AppText variant="caption" tone="muted">
              Removed: {c.removedReason}
            </AppText>
          ) : null}
          <View style={{ flexDirection: "row", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.sm }}>
            {c.status === "PUBLISHED" ? (
              <Button title="Remove" icon="remove-circle-outline" variant="danger" size="sm" disabled={act.isPending} onPress={() => void remove(c)} />
            ) : (
              <Button title="Restore" icon="restore" variant="tonal" size="sm" color={statusColors.success} disabled={act.isPending} onPress={() => act.mutate({ commentId: c.id, b: { action: "restore" } })} />
            )}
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
          <EmptyState emoji="💬" title={filter === "ALL" ? "No comments yet" : "Nothing here"} message="Comments members leave on this article show up here." color={a.color} />
        )
      }
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
