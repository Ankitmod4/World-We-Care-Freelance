import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { adminKey, articlesAdmin, humanize, statusColor, useAdminMutation, useAdminQuery } from "@/features/admin";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Avatar, Button, Card, EmptyState, ErrorView, Page, LoadingView, PageList, promptText, SegmentedControl, StatusPill } from "@/ui";
import type { AdminContent } from "@/types/api-types";

type Filter = "ALL" | AdminContent.AdminArticleCommentStatus;

/** Article comment moderation (new backend routes: GET /api/admin/articles/[id]/comments, POST /api/admin/article-comments/[id]). */
export default function ArticleComments() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const a = useArea("journal");
  const { id = "", title } = useLocalSearchParams<{ id: string; title?: string }>();
  const [filter, setFilter] = useState<Filter>("ALL");
  const list = useAdminQuery(adminKey("article-comments", id), () => articlesAdmin.comments(id), !!id);
  const act = useAdminMutation(({ commentId, b }: { commentId: string; b: AdminContent.AdminArticleCommentActionRequest }) => articlesAdmin.commentAction(commentId, b), {
    success: (r) =>
      r.status === "REMOVED"
        ? t("mobile.admin.articlesCommentRemovedToast", "Comment removed. {count} visible now.", { count: t.number(r.commentCount) })
        : t("mobile.admin.articlesCommentRestoredToast", "Comment restored. {count} visible now.", { count: t.number(r.commentCount) }),
    invalidate: [["admin", "article-comments", id], ["admin", "article", id], ["admin", "articles"]],
  });

  const all = list.data?.comments ?? [];
  const byId = new Map(all.map((c) => [c.id, c]));
  const shown = filter === "ALL" ? all : all.filter((c) => c.status === filter);
  const removedCount = all.filter((c) => c.status === "REMOVED").length;

  const remove = async (c: AdminContent.AdminArticleComment) => {
    const reason = await promptText({
      maxLength: 2000,
      title: t("mobile.admin.articlesCommentRemoveTitle", "Remove this comment?"),
      message: t("mobile.admin.articlesCommentRemoveMessage", "It disappears for members. The note is for the team only."),
      confirmText: t("mobile.admin.articlesCommentRemove", "Remove"),
      destructive: true,
    });
    if (reason !== null) act.mutate({ commentId: c.id, b: { action: "remove", reason: reason || undefined } });
  };

  // Opened without a id (e.g. a bare link): nothing to moderate here.
  if (!id)
    return (
      <Page area="journal" title={t("mobile.admin.articlesCommentsTitle", "Article comments 💬")}>
        <EmptyState
          emoji="💬"
          color={a.color}
          title={t("mobile.admin.articlesCommentsPick", "Open an article to see its comments.")}
          actionLabel={t("mobile.admin.articlesCommentsPickList", "Go to articles")}
          onAction={() => router.replace("/admin/articles")}
        />
      </Page>
    );

  return (
    <PageList
      area="journal"
      title={t("mobile.admin.articlesCommentsTitle", "Article comments 💬")}
      subtitle={
        title
          ? t("mobile.admin.articlesCommentsSubtitle", "On “{title}” · {visible} visible, {removed} removed", { title, visible: t.number(all.length - removedCount), removed: t.number(removedCount) })
          : undefined
      }
      controls={
        <SegmentedControl<Filter>
          options={[
            { value: "ALL", label: t("mobile.admin.articlesCommentsFilterAll", "All"), count: all.length },
            { value: "PUBLISHED", label: t("mobile.admin.articlesCommentsFilterVisible", "Visible"), count: all.length - removedCount },
            { value: "REMOVED", label: t("mobile.admin.articlesCommentsFilterRemoved", "Removed"), count: removedCount },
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
                {c.isAnonymous ? t("mobile.admin.articlesCommentAnonymousSuffix", " (posted anonymously)") : ""}
              </AppText>
              <AppText variant="caption" tone="muted">
                {t("mobile.admin.articlesCommentMeta", "{ago} · {count} reactions", { ago: timeAgo(c.createdAt), count: t.number(c.likeCount) })}
                {c.parentId && byId.get(c.parentId) ? t("mobile.admin.articlesCommentReplyTo", " · reply to {name}", { name: byId.get(c.parentId)?.authorName ?? "" }) : ""}
              </AppText>
            </View>
            <StatusPill label={humanize(c.status)} color={statusColor(c.status)} />
          </View>
          <AppText style={c.status === "REMOVED" ? { textDecorationLine: "line-through", color: colors.textMuted } : undefined}>{c.body}</AppText>
          {c.removedReason ? (
            <AppText variant="caption" tone="muted">
              {t("mobile.admin.articlesCommentRemovedReason", "Removed: {reason}", { reason: c.removedReason })}
            </AppText>
          ) : null}
          <View style={{ flexDirection: "row", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.sm }}>
            {c.status === "PUBLISHED" ? (
              <Button title={t("mobile.admin.articlesCommentRemove", "Remove")} icon="remove-circle-outline" variant="danger" size="sm" disabled={act.isPending} onPress={() => void remove(c)} />
            ) : (
              <Button title={t("mobile.admin.articlesCommentRestore", "Restore")} icon="restore" variant="tonal" size="sm" color={statusColors.success} disabled={act.isPending} onPress={() => act.mutate({ commentId: c.id, b: { action: "restore" } })} />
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
          <EmptyState emoji="💬" title={filter === "ALL" ? t("mobile.admin.articlesCommentsEmptyTitle", "No comments yet") : t("mobile.admin.articlesCommentsNothingHere", "Nothing here")}
            message={t("mobile.admin.articlesCommentsEmptyMessage", "Comments members leave on this article show up here.")} color={a.color} />
        )
      }
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
