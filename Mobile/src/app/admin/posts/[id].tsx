import { ScrollView, View } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { VideoPlayer } from "@/features/content";
import { AdminContentWarning, adminKey, humanize, postsAdmin, statusColor, useAdminCan, useAdminMutation, useAdminQuery } from "@/features/admin";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { mediaUrl } from "@/lib/utils/media";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Avatar, Button, Card, ErrorView, GroupHeading, LoadingView, PageList, promptText, StatTile, StatusPill } from "@/ui";
import type { AdminCore } from "@/types/api-types";

export default function AdminPostDetail() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("profile");
  const canPurge = useAdminCan("purgePost");
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const key = adminKey("post", id);
  const q = useAdminQuery(key, () => postsAdmin.get(id));
  const p = q.data?.item;
  const comments = q.data?.comments ?? [];
  const invalidate = [key, ["admin", "posts"], ["admin", "posts-stats"]];

  const act = useAdminMutation((b: AdminCore.AdminPostActionRequest) => postsAdmin.action(id, b), {
    success: t("mobile.admin.posts.postUpdated", "Post updated."),
    invalidate,
  });
  const commentAct = useAdminMutation(({ cid, b }: { cid: string; b: AdminCore.AdminCommentActionRequest }) => postsAdmin.commentAction(cid, b), {
    success: t("mobile.admin.posts.commentUpdated", "Comment updated."),
    invalidate,
  });
  const purge = useAdminMutation(() => postsAdmin.purge(id), {
    success: (r) => t("mobile.admin.posts.purged", "Deleted for good. {kb} KB of media freed.", { kb: t.number(Math.round(r.bytesFreed / 1024)) }),
    invalidate: [["admin", "posts"], ["admin", "posts-stats"]],
    onSuccess: () => router.replace("/admin/posts"),
  });

  if (q.isPending) return <LoadingView />;
  if (!p) return <ErrorView error={q.error} onRetry={() => q.refetch()} />;

  const remove = async () => {
    const reason = await promptText({ maxLength: 2000, title: t("mobile.admin.posts.removeTitle", "Remove this post?"), message: t("mobile.admin.posts.removeMessage", "It's hidden from the feed and the author sees a “removed” label. Reason (kept for the team):"), confirmText: t("mobile.admin.posts.remove", "Remove"), destructive: true });
    if (reason !== null) act.mutate({ action: "remove", reason: reason || undefined });
  };
  const removeComment = async (c: AdminCore.AdminPostComment) => {
    const reason = await promptText({ maxLength: 2000, title: t("mobile.admin.posts.removeCommentTitle", "Remove this comment?"), message: t("mobile.admin.posts.removeCommentMessage", "Reason (kept for the team):"), confirmText: t("mobile.admin.posts.remove", "Remove"), destructive: true });
    if (reason !== null) commentAct.mutate({ cid: c.id, b: { action: "remove", reason: reason || undefined } });
  };
  const purgeIt = async () => {
    if (await confirmAction({ title: t("mobile.admin.posts.purgeTitle", "Delete permanently?"), message: t("mobile.admin.posts.purgeMessageRoles", "This erases the post, its comments, reactions, reports and media files. It can't be undone."), confirmText: t("mobile.admin.posts.deleteForever", "Delete forever"), destructive: true })) purge.mutate(undefined);
  };

  // Comments are an unbounded server list: render them in the page's FlatList.
  return (
    <PageList<AdminCore.AdminPostComment>
      area="profile"
      title={t("mobile.admin.posts.detailTitle", "Post")}
      subtitle={`${p.isAnonymous ? t("mobile.admin.posts.authorAnonymous", "{name} (posted anonymously)", { name: p.authorName }) : p.authorName} · ${timeAgo(p.createdAt)}`}
      back
      refreshing={q.isRefetching}
      onRefresh={() => void q.refetch()}
      intro={
        <>
          <Card color={statusColor(p.status)} tinted>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
              {/* Admins see the real author even when the post is anonymous. */}
              <Avatar uri={p.authorAvatar} name={p.authorName} size={44} color={a.color} />
              <View style={{ flex: 1 }}>
                <AppText variant="label">{p.authorName}</AppText>
                <AppText variant="caption" tone="muted">
                  {p.authorEmail ?? t("mobile.admin.posts.deletedAccount", "Deleted account")}
                  {p.countryName ? ` · ${p.countryName}` : ""}
                </AppText>
              </View>
              <View style={{ alignItems: "flex-end", gap: spacing.xs }}>
                <StatusPill label={humanize(p.status)} color={statusColor(p.status)} />
                {p.isFeatured ? <StatusPill emoji="★" label={t("mobile.admin.posts.featured", "Featured")} color={a.second} /> : null}
              </View>
            </View>
            {p.removedReason ? <AppText variant="caption" tone="danger">{t("mobile.admin.posts.removedReason", "Removed: {reason}", { reason: p.removedReason })}</AppText> : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {p.status === "REMOVED" ? (
                <Button title={t("mobile.admin.posts.restore", "Restore")} icon="restore" size="sm" color={statusColors.success} disabled={act.isPending} onPress={() => act.mutate({ action: "restore" })} />
              ) : (
                <Button title={t("mobile.admin.posts.remove", "Remove")} icon="remove-circle-outline" variant="danger" size="sm" disabled={act.isPending} onPress={() => void remove()} />
              )}
              {p.status === "PENDING" ? <Button title={t("mobile.admin.posts.approve", "Approve")} icon="check" size="sm" color={statusColors.success} disabled={act.isPending} onPress={() => act.mutate({ action: "restore" })} /> : null}
              <Button
                title={p.isFeatured ? t("mobile.admin.posts.unfeature", "Unfeature") : t("mobile.admin.posts.feature", "Feature")}
                icon={p.isFeatured ? "star-outline" : "star"}
                variant="tonal"
                size="sm"
                color={a.color}
                textColor={a.text}
                disabled={act.isPending}
                onPress={() => act.mutate({ action: p.isFeatured ? "unfeature" : "feature" })}
              />
              <AdminContentWarning kind="post" id={p.id} sensitive={p.sensitive} invalidate={invalidate} />
              {p.authorId ? <Button title={t("mobile.admin.posts.author", "Author")} icon="person" variant="ghost" size="sm" color={a.text} onPress={() => router.push({ pathname: "/admin/users/[id]", params: { id: p.authorId ?? "" } })} /> : null}
            </View>
          </Card>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <StatTile emoji="💛" value={p.likeCount} label={t("mobile.admin.posts.statReactions", "Reactions")} color={a.color} />
            <StatTile emoji="💬" value={p.commentCount} label={t("mobile.admin.posts.statComments", "Comments")} color={a.color} />
            <StatTile emoji="🔖" value={p.saveCount} label={t("mobile.admin.posts.statSaves", "Saves")} color={a.color} />
            <StatTile emoji="🚩" value={p.reportCount} label={t("mobile.admin.posts.reports", "Reports")} color={statusColors.danger} />
          </View>

          <Card padding={spacing.lg}>
            <AppText>{p.body || t("mobile.admin.posts.noText", "(no text)")}</AppText>
            {p.images.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
                {p.images.map((img) => (
                  <Image key={img.url} source={mediaUrl(img.url)} style={{ width: 200, aspectRatio: 4 / 3, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }} contentFit="cover" accessibilityLabel={img.alt ?? undefined} />
                ))}
              </ScrollView>
            ) : null}
            {p.video ? (
              <VideoPlayer
                videoUrl={p.video.url}
                posterUrl={p.video.posterUrl}
                aspectRatio={p.video.width && p.video.height ? p.video.width / p.video.height : undefined}
                title={t("mobile.admin.posts.videoFrom", "Video from {name}", { name: p.authorName })}
                color={a.color}
              />
            ) : null}
          </Card>

          <GroupHeading label={t("mobile.admin.posts.statComments", "Comments")} count={comments.length} color={a.text} />
        </>
      }
      data={comments}
      keyExtractor={(c) => c.id}
      ItemSeparatorComponent={Gap}
      ListEmptyComponent={<AppText tone="muted">{t("mobile.admin.posts.noComments", "No comments.")}</AppText>}
      renderItem={({ item: c }) => (
          <Card>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
              <AppText variant="label">
                {c.isAnonymous ? t("mobile.admin.posts.commentAuthorAnonymous", "{name} (anonymous)", { name: c.authorName }) : c.authorName}
              </AppText>
              <AppText variant="caption" tone="muted">
                {t("mobile.admin.posts.commentMeta", "{when} · {reactions} reactions", { when: timeAgo(c.createdAt), reactions: t.number(c.likeCount) })}
              </AppText>
              <StatusPill label={humanize(c.status)} color={statusColor(c.status)} />
              {c.reportCount ? <StatusPill emoji="🚩" label={String(c.reportCount)} color={statusColors.danger} /> : null}
            </View>
            <AppText style={c.status === "REMOVED" ? { textDecorationLine: "line-through", color: colors.textMuted } : undefined}>{c.body}</AppText>
            {c.removedReason ? <AppText variant="caption" tone="muted">{t("mobile.admin.posts.removedReason", "Removed: {reason}", { reason: c.removedReason })}</AppText> : null}
            <View style={{ flexDirection: "row" }}>
              {c.status === "REMOVED" ? (
                <Button title={t("mobile.admin.posts.restore", "Restore")} icon="restore" variant="tonal" size="sm" color={statusColors.success} disabled={commentAct.isPending} onPress={() => commentAct.mutate({ cid: c.id, b: { action: "restore" } })} />
              ) : (
                <Button title={t("mobile.admin.posts.remove", "Remove")} icon="remove-circle-outline" variant="danger" size="sm" disabled={commentAct.isPending} onPress={() => void removeComment(c)} />
              )}
            </View>
          </Card>
      )}
      ListFooterComponent={
        <Card color={statusColors.danger} tinted style={{ marginTop: spacing.xl }}>
          <AppText variant="cardTitle">{t("mobile.admin.posts.dangerZone", "Danger zone")}</AppText>
          <AppText variant="caption" tone="muted">
            {t("mobile.admin.posts.dangerHintRoles", "Removing hides it and can be undone. Permanent delete needs a role that allows it.")}
          </AppText>
          {canPurge ? (
            <View style={{ flexDirection: "row" }}>
              <Button title={t("mobile.admin.posts.deletePermanently", "Delete permanently")} icon="delete-forever" variant="danger" loading={purge.isPending} onPress={() => void purgeIt()} />
            </View>
          ) : null}
        </Card>
      }
    />
  );
}

function Gap() {
  const { spacing } = useTheme();
  return <View style={{ height: spacing.sm }} />;
}
