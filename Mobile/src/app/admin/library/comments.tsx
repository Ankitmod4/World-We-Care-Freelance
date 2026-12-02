import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { adminKey, humanize, libraryAdmin, statusColor, useAdminMutation, useAdminQuery } from "@/features/admin";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, Page, LoadingView, PageList, promptText, StatusPill } from "@/ui";
import type { AdminContent } from "@/types/api-types";

export default function ClipComments() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const a = useArea("saved");
  const { clipId = "", title } = useLocalSearchParams<{ clipId: string; title?: string }>();
  const list = useAdminQuery(adminKey("clip-comments", clipId), () => libraryAdmin.clipComments(clipId), !!clipId);
  const act = useAdminMutation(({ id, b }: { id: string; b: AdminContent.AdminClipCommentActionRequest }) => libraryAdmin.commentAction(id, b), {
    success: (r) => (r.status === "REMOVED" ? t("mobile.admin.libraryCommentRemovedToast", "Comment removed.") : t("mobile.admin.libraryCommentRestoredToast", "Comment restored.")),
    invalidate: [["admin", "clip-comments", clipId], ["admin", "library-theme"]],
  });
  const comments = list.data?.comments ?? [];
  const byId = new Map(comments.map((c) => [c.id, c]));

  const removeIt = async (c: AdminContent.AdminClipComment) => {
    const reason = await promptText({
      maxLength: 2000,
      title: t("mobile.admin.libraryCommentRemoveTitle", "Remove this comment?"),
      message: t("mobile.admin.libraryCommentRemoveMessage", "Optional note for the team (not shown to the author)."),
      confirmText: t("mobile.admin.libraryCommentRemove", "Remove"),
      destructive: true,
    });
    if (reason !== null) act.mutate({ id: c.id, b: { action: "remove", reason: reason || undefined } });
  };

  // Opened without a clipId (e.g. a bare link): nothing to moderate here.
  if (!clipId)
    return (
      <Page area="saved" title={t("mobile.admin.libraryCommentsTitle", "Clip comments 💬")}>
        <EmptyState
          emoji="💬"
          color={a.color}
          title={t("mobile.admin.libraryCommentsPick", "Open a clip to see its comments.")}
          actionLabel={t("mobile.admin.libraryCommentsPickList", "Go to the library")}
          onAction={() => router.replace("/admin/library")}
        />
      </Page>
    );

  return (
    <PageList
      area="saved"
      title={t("mobile.admin.libraryCommentsTitle", "Clip comments 💬")}
      subtitle={
        title
          ? t("mobile.admin.libraryCommentsOn", "On “{title}” · {count} comments", { title, count: t.number(comments.length) })
          : t("mobile.admin.libraryCommentsCount", "{count} comments", { count: t.number(comments.length) })
      }
      data={comments}
      keyExtractor={(c) => c.id}
      renderItem={({ item: c }) => (
        <Card style={c.parentId ? { marginLeft: spacing.xl } : undefined}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
            <AppText variant="label">
              {c.authorName}
              {c.isAnonymous ? t("mobile.admin.libraryCommentAnonymousSuffix", " (anonymous)") : ""}
            </AppText>
            <AppText variant="caption" tone="muted">
              {t("mobile.admin.libraryCommentMeta", "{ago} · {count} likes", { ago: timeAgo(c.createdAt), count: t.number(c.likeCount) })}
            </AppText>
            <StatusPill label={humanize(c.status)} color={statusColor(c.status)} />
          </View>
          {c.parentId && byId.get(c.parentId) ? (
            <AppText variant="caption" tone="muted">
              {t("mobile.admin.libraryCommentReplyingTo", "Replying to {name}", { name: byId.get(c.parentId)?.authorName ?? "" })}
            </AppText>
          ) : null}
          <AppText style={c.status === "REMOVED" ? { textDecorationLine: "line-through", color: colors.textMuted } : undefined}>{c.body}</AppText>
          {c.removedReason ? (
            <AppText variant="caption" tone="muted">
              {t("mobile.admin.libraryCommentRemovedReason", "Removed: {reason}", { reason: c.removedReason })}
            </AppText>
          ) : null}
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            {c.status === "PUBLISHED" ? (
              <Button title={t("mobile.admin.libraryCommentRemove", "Remove")} icon="remove-circle-outline" variant="danger" size="sm" disabled={act.isPending} onPress={() => void removeIt(c)} />
            ) : (
              <Button title={t("mobile.admin.libraryCommentRestore", "Restore")} icon="restore" variant="tonal" size="sm" color={statusColors.success} disabled={act.isPending} onPress={() => act.mutate({ id: c.id, b: { action: "restore" } })} />
            )}
          </View>
        </Card>
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={
        list.isPending ? <LoadingView /> : list.isError ? <ErrorView error={list.error} onRetry={() => list.refetch()} /> : <EmptyState
            emoji="💬"
            title={t("mobile.admin.libraryCommentsEmptyTitle", "No comments yet")}
            message={t("mobile.admin.libraryCommentsEmptyMessage", "Comments on this clip show up here.")}
            color={a.color}
          />
      }
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
