import { ScrollView, View } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { adminKey, humanize, postsAdmin, statusColor, useAdminCan, useAdminMutation, useAdminQuery } from "@/features/admin";
import { confirmAction } from "@/lib/utils/confirm";
import { mediaUrl } from "@/lib/utils/media";
import { timeAgo } from "@/lib/utils/time-ago";
import { openOnWeb } from "@/lib/utils/web-path";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Avatar, Button, Card, ErrorView, GroupHeading, LoadingView, Page, promptText, StatTile, StatusPill } from "@/ui";
import type { AdminCore } from "@/types/api-types";

export default function AdminPostDetail() {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("profile");
  const canPurge = useAdminCan("purgePost");
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const key = adminKey("post", id);
  const q = useAdminQuery(key, () => postsAdmin.get(id));
  const p = q.data?.item;
  const comments = q.data?.comments ?? [];
  const invalidate = [key, ["admin", "posts"], ["admin", "posts-stats"]];

  const act = useAdminMutation((b: AdminCore.AdminPostActionRequest) => postsAdmin.action(id, b), {
    success: "Post updated.",
    invalidate,
  });
  const commentAct = useAdminMutation(({ cid, b }: { cid: string; b: AdminCore.AdminCommentActionRequest }) => postsAdmin.commentAction(cid, b), {
    success: "Comment updated.",
    invalidate,
  });
  const purge = useAdminMutation(() => postsAdmin.purge(id), {
    success: (r) => `Deleted for good. ${Math.round(r.bytesFreed / 1024)} KB of media freed.`,
    invalidate: [["admin", "posts"], ["admin", "posts-stats"]],
    onSuccess: () => router.replace("/admin/posts"),
  });

  if (q.isPending) return <LoadingView />;
  if (!p) return <ErrorView error={q.error} onRetry={() => q.refetch()} />;

  const remove = async () => {
    const reason = await promptText({ title: "Remove this post?", message: "It's hidden from the feed and the author sees a “removed” label. Reason (kept for the team):", confirmText: "Remove", destructive: true });
    if (reason !== null) act.mutate({ action: "remove", reason: reason || undefined });
  };
  const removeComment = async (c: AdminCore.AdminPostComment) => {
    const reason = await promptText({ title: "Remove this comment?", message: "Reason (kept for the team):", confirmText: "Remove", destructive: true });
    if (reason !== null) commentAct.mutate({ cid: c.id, b: { action: "remove", reason: reason || undefined } });
  };
  const purgeIt = async () => {
    if (await confirmAction({ title: "Delete permanently?", message: "This erases the post, its comments, reactions, reports and media files. Owners only. It can't be undone.", confirmText: "Delete forever", destructive: true })) purge.mutate(undefined);
  };

  return (
    <Page area="profile" title="Post 🧹" subtitle={`${p.authorName}${p.isAnonymous ? " (posted anonymously)" : ""} · ${timeAgo(p.createdAt)}`} back>
      <Card color={statusColor(p.status)} tinted>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          {/* Admins see the real author even when the post is anonymous. */}
          <Avatar uri={p.authorAvatar} name={p.authorName} size={44} color={a.color} />
          <View style={{ flex: 1 }}>
            <AppText variant="label">{p.authorName}</AppText>
            <AppText variant="caption" tone="muted">
              {p.authorEmail ?? "Deleted account"}
              {p.countryName ? ` · ${p.countryName}` : ""}
            </AppText>
          </View>
          <View style={{ alignItems: "flex-end", gap: spacing.xs }}>
            <StatusPill label={humanize(p.status)} color={statusColor(p.status)} />
            {p.isFeatured ? <StatusPill label="★ Featured" color={a.second} /> : null}
          </View>
        </View>
        {p.removedReason ? <AppText variant="caption" tone="danger">Removed: {p.removedReason}</AppText> : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {p.status === "REMOVED" ? (
            <Button title="Restore" icon="restore" size="sm" color={statusColors.success} disabled={act.isPending} onPress={() => act.mutate({ action: "restore" })} />
          ) : (
            <Button title="Remove" icon="remove-circle-outline" variant="danger" size="sm" disabled={act.isPending} onPress={() => void remove()} />
          )}
          {p.status === "PENDING" ? <Button title="Approve" icon="check" size="sm" color={statusColors.success} disabled={act.isPending} onPress={() => act.mutate({ action: "restore" })} /> : null}
          <Button
            title={p.isFeatured ? "Unfeature" : "Feature"}
            icon={p.isFeatured ? "star-outline" : "star"}
            variant="tonal"
            size="sm"
            color={a.color}
            textColor={a.text}
            disabled={act.isPending}
            onPress={() => act.mutate({ action: p.isFeatured ? "unfeature" : "feature" })}
          />
          {p.authorId ? <Button title="Author" icon="person" variant="ghost" size="sm" color={a.text} onPress={() => router.push({ pathname: "/admin/users/[id]", params: { id: p.authorId ?? "" } })} /> : null}
        </View>
      </Card>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <StatTile emoji="💛" value={p.likeCount} label="Reactions" color={a.color} />
        <StatTile emoji="💬" value={p.commentCount} label="Comments" color={a.color} />
        <StatTile emoji="🔖" value={p.saveCount} label="Saves" color={a.color} />
        <StatTile emoji="🚩" value={p.reportCount} label="Reports" color={statusColors.danger} />
      </View>

      <Card padding={spacing.lg}>
        <AppText>{p.body || "(no text)"}</AppText>
        {p.images.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
            {p.images.map((img) => (
              <Image key={img.url} source={mediaUrl(img.url)} style={{ width: 200, aspectRatio: 4 / 3, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }} contentFit="cover" accessibilityLabel={img.alt ?? undefined} />
            ))}
          </ScrollView>
        ) : null}
        {p.video ? <Button title="Watch video" icon="play-circle-outline" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => openOnWeb(p.video?.url ?? "")} style={{ alignSelf: "flex-start" }} /> : null}
      </Card>

      <View style={{ gap: spacing.sm }}>
        <GroupHeading label="Comments" count={comments.length} color={a.text} />
        {comments.length === 0 ? <AppText tone="muted">No comments.</AppText> : null}
        {comments.map((c) => (
          <Card key={c.id}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
              <AppText variant="label">
                {c.authorName}
                {c.isAnonymous ? " (anonymous)" : ""}
              </AppText>
              <AppText variant="caption" tone="muted">
                {timeAgo(c.createdAt)} · {c.likeCount} reactions
              </AppText>
              <StatusPill label={humanize(c.status)} color={statusColor(c.status)} />
              {c.reportCount ? <StatusPill label={`🚩 ${c.reportCount}`} color={statusColors.danger} /> : null}
            </View>
            <AppText style={c.status === "REMOVED" ? { textDecorationLine: "line-through", color: colors.textMuted } : undefined}>{c.body}</AppText>
            {c.removedReason ? <AppText variant="caption" tone="muted">Removed: {c.removedReason}</AppText> : null}
            <View style={{ flexDirection: "row" }}>
              {c.status === "REMOVED" ? (
                <Button title="Restore" icon="restore" variant="tonal" size="sm" color={statusColors.success} disabled={commentAct.isPending} onPress={() => commentAct.mutate({ cid: c.id, b: { action: "restore" } })} />
              ) : (
                <Button title="Remove" icon="remove-circle-outline" variant="danger" size="sm" disabled={commentAct.isPending} onPress={() => void removeComment(c)} />
              )}
            </View>
          </Card>
        ))}
      </View>

      <Card color={statusColors.danger} tinted>
        <AppText variant="cardTitle">Danger zone ⚠️</AppText>
        <AppText variant="caption" tone="muted">
          Removing hides it and can be undone. Permanent delete is for owners only.
        </AppText>
        {canPurge ? (
          <View style={{ flexDirection: "row" }}>
            <Button title="Delete permanently" icon="delete-forever" variant="danger" loading={purge.isPending} onPress={() => void purgeIt()} />
          </View>
        ) : null}
      </Card>
    </Page>
  );
}
