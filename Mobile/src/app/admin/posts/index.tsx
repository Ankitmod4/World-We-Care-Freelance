import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { AdminRow, adminKey, postsAdmin, useAdminMutation, useAdminQuery } from "@/features/admin";
import { msg, useT, type Msg } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { Button, Chip, EmptyState, ErrorView, LoadingView, Pager, PageList, promptText, SearchField, StatTile, StatusPill } from "@/ui";
import type { AdminCore } from "@/types/api-types";

const FILTERS: readonly { value: AdminCore.AdminPostStatusFilter; label: Msg }[] = [
  { value: "all", label: msg("mobile.admin.posts.filterAll", "All") },
  { value: "reported", label: msg("mobile.admin.posts.filterReported", "Reported") },
  { value: "published", label: msg("mobile.admin.posts.filterPublished", "Published") },
  { value: "pending", label: msg("mobile.admin.posts.filterPending", "Pending") },
  { value: "removed", label: msg("mobile.admin.posts.filterRemoved", "Removed") },
];

export default function AdminPosts() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("profile");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<AdminCore.AdminPostStatusFilter>("all");
  const [featured, setFeatured] = useState(false);
  const [page, setPage] = useState(1);
  const stats = useAdminQuery(adminKey("posts-stats"), postsAdmin.stats);
  const list = useAdminQuery(adminKey("posts", q.trim(), status, featured ? "featured" : "", page), () =>
    postsAdmin.list({ q: q.trim() || undefined, status, featured: featured ? "1" : undefined, page, perPage: 20 }),
  );
  // Quick moderation from the list (same POST /posts/[id]/action as the detail screen).
  const act = useAdminMutation(({ id, b }: { id: string; b: AdminCore.AdminPostActionRequest }) => postsAdmin.action(id, b), {
    success: t("mobile.admin.posts.postUpdated", "Post updated."),
    invalidate: [["admin", "posts"], ["admin", "posts-stats"], ["admin", "post"]],
  });
  const remove = async (id: string) => {
    const reason = await promptText({ maxLength: 2000, title: t("mobile.admin.posts.removeTitle", "Remove this post?"), message: t("mobile.admin.posts.removeMessage", "It's hidden from the feed and the author sees a “removed” label. Reason (kept for the team):"), confirmText: t("mobile.admin.posts.remove", "Remove"), destructive: true });
    if (reason !== null) act.mutate({ id, b: { action: "remove", reason: reason || undefined } });
  };
  const s = stats.data;
  const d = list.data;

  return (
    <PageList
      area="profile"
      title={t("mobile.admin.posts.title", "Post moderation")}
      subtitle={t("mobile.admin.posts.subtitle", "Community wall posts and their comments")}
      action={{ label: t("mobile.admin.posts.reports", "Reports"), icon: "flag", onPress: () => router.push("/admin/reports") }}
      controls={
        <View style={{ gap: spacing.sm }}>
          <SearchField value={q} onChangeText={(v) => { setQ(v); setPage(1); }} label={t("mobile.admin.posts.searchLabel", "Search posts")} placeholder={t("mobile.admin.posts.searchPlaceholder", "Search text or author")} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {FILTERS.map((f) => (
              <Chip key={f.value} label={t.msg(f.label)} color={a.color} activeColor={a.strong} textColor={a.text} active={status === f.value} onPress={() => { setStatus(f.value); setPage(1); }} />
            ))}
            <Chip label={t("mobile.admin.posts.featured", "Featured")} color={a.second} activeColor={a.strong} textColor={a.text} active={featured} onPress={() => { setFeatured((v) => !v); setPage(1); }} />
          </View>
        </View>
      }
      intro={
        s ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <StatTile emoji="✍️" value={s.postsPublished} label={t("mobile.admin.posts.statLive", "of {total} live", { total: t.number(s.postsTotal) })} color={a.color} />
            <StatTile emoji="🧹" value={s.postsRemoved} label={t("mobile.admin.posts.statRemoved", "Removed")} color={a.color} />
            <StatTile emoji="💬" value={s.commentsTotal} label={t("mobile.admin.posts.statComments", "Comments")} color={a.color} />
            <StatTile emoji="🚩" value={s.reportsOpen} label={t("mobile.admin.posts.statOpenReports", "Open reports")} color={statusColors.danger} onPress={() => router.push("/admin/reports")} />
            <StatTile emoji="✅" value={s.reportsResolvedLast7d} label={t("mobile.admin.posts.statResolved7d", "Resolved 7d")} color={statusColors.success} />
          </View>
        ) : null
      }
      data={d?.items ?? []}
      keyExtractor={(p) => p.id}
      renderItem={({ item: p }) => (
        <AdminRow
          title={p.body.slice(0, 120) || (p.images.length ? t("mobile.admin.posts.photoPost", "Photo post") : p.video ? t("mobile.admin.posts.videoPost", "Video post") : t("mobile.admin.posts.empty", "(empty)"))}
          subtitle={`${p.isAnonymous ? t("mobile.admin.posts.authorAnonymous", "{name} (posted anonymously)", { name: p.authorName }) : p.authorName}${p.countryName ? ` · ${p.countryName}` : ""}`}
          status={p.status}
          pills={
            <>
              {p.isFeatured ? <StatusPill emoji="★" label={t("mobile.admin.posts.featured", "Featured")} color={a.second} /> : null}
              {p.reportCount ? <StatusPill emoji="🚩" label={t.plural("mobile.admin.posts.reportCount", p.reportCount, { one: "{count} report", other: "{count} reports" })} color={statusColors.danger} /> : null}
            </>
          }
          meta={t("mobile.admin.posts.rowMeta", "{reactions} reactions · {comments} comments · {when}", { reactions: t.number(p.likeCount), comments: t.number(p.commentCount), when: timeAgo(p.createdAt) })}
          imageUrl={p.images[0]?.url ?? p.video?.posterUrl ?? null}
          emoji="✍️"
          gradient={[a.color, a.deep]}
          onPress={() => router.push({ pathname: "/admin/posts/[id]", params: { id: p.id } })}
          actions={
            <>
              {p.status === "REMOVED" ? (
                <Button title={t("mobile.admin.posts.restore", "Restore")} icon="restore" variant="tonal" size="sm" color={statusColors.success} disabled={act.isPending} onPress={() => act.mutate({ id: p.id, b: { action: "restore" } })} />
              ) : p.status === "PENDING" ? (
                <Button title={t("mobile.admin.posts.approve", "Approve")} icon="check" variant="tonal" size="sm" color={statusColors.success} disabled={act.isPending} onPress={() => act.mutate({ id: p.id, b: { action: "restore" } })} />
              ) : null}
              {p.status !== "REMOVED" ? <Button title={t("mobile.admin.posts.remove", "Remove")} icon="remove-circle-outline" variant="ghost" size="sm" color={statusColors.danger} disabled={act.isPending} onPress={() => void remove(p.id)} /> : null}
              <Button
                title={p.isFeatured ? t("mobile.admin.posts.unfeature", "Unfeature") : t("mobile.admin.posts.feature", "Feature")}
                icon={p.isFeatured ? "star-outline" : "star"}
                variant="ghost"
                size="sm"
                color={a.text}
                disabled={act.isPending}
                onPress={() => act.mutate({ id: p.id, b: { action: p.isFeatured ? "unfeature" : "feature" } })}
              />
            </>
          }
        />
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={list.isPending ? <LoadingView /> : list.isError ? <ErrorView error={list.error} onRetry={() => list.refetch()} /> : <EmptyState emoji="🧹" title={t("mobile.admin.posts.emptyTitle", "Nothing here")} message={t("mobile.admin.posts.emptyHint", "Try another filter.")} color={a.color} />}
      ListFooterComponent={d ? <Pager page={d.page} pageCount={d.totalPages} total={d.total} onPage={setPage} color={a.color} /> : undefined}
      refreshing={list.isRefetching}
      onRefresh={() => {
        void list.refetch();
        void stats.refetch();
      }}
    />
  );
}
