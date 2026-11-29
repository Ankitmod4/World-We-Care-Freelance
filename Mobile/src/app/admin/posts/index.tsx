import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { AdminRow, adminKey, postsAdmin, useAdminQuery } from "@/features/admin";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { Chip, EmptyState, ErrorView, LoadingView, Pager, PageList, SearchField, StatTile, StatusPill } from "@/ui";
import type { AdminCore } from "@/types/api-types";

const FILTERS: readonly { value: AdminCore.AdminPostStatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "reported", label: "Reported" },
  { value: "published", label: "Published" },
  { value: "pending", label: "Pending" },
  { value: "removed", label: "Removed" },
];

export default function AdminPosts() {
  const { spacing } = useTheme();
  const a = useArea("profile");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<AdminCore.AdminPostStatusFilter>("all");
  const [featured, setFeatured] = useState(false);
  const [page, setPage] = useState(1);
  const stats = useAdminQuery(adminKey("posts-stats"), postsAdmin.stats);
  const list = useAdminQuery(adminKey("posts", q.trim(), status, featured ? "featured" : "", page), () =>
    postsAdmin.list({ q: q.trim() || undefined, status, featured: featured ? "1" : undefined, page, perPage: 20 }),
  );
  const s = stats.data;
  const d = list.data;

  return (
    <PageList
      area="profile"
      title="Post moderation 🧹"
      subtitle="Community wall posts and their comments"
      action={{ label: "Reports", icon: "flag", onPress: () => router.push("/admin/reports") }}
      controls={
        <View style={{ gap: spacing.sm }}>
          <SearchField value={q} onChangeText={(t) => { setQ(t); setPage(1); }} label="Search posts" placeholder="Search text or author" />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {FILTERS.map((f) => (
              <Chip key={f.value} label={f.label} color={a.color} activeColor={a.strong} textColor={a.text} active={status === f.value} onPress={() => { setStatus(f.value); setPage(1); }} />
            ))}
            <Chip label="★ Featured" color={a.second} activeColor={a.strong} active={featured} onPress={() => { setFeatured((v) => !v); setPage(1); }} />
          </View>
        </View>
      }
      intro={
        s ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <StatTile emoji="✍️" value={s.postsPublished} label={`of ${s.postsTotal} live`} color={a.color} />
            <StatTile emoji="🧹" value={s.postsRemoved} label="Removed" color={a.color} />
            <StatTile emoji="💬" value={s.commentsTotal} label="Comments" color={a.color} />
            <StatTile emoji="🚩" value={s.reportsOpen} label="Open reports" color={statusColors.danger} onPress={() => router.push("/admin/reports")} />
            <StatTile emoji="✅" value={s.reportsResolvedLast7d} label="Resolved 7d" color={statusColors.success} />
          </View>
        ) : null
      }
      data={d?.items ?? []}
      keyExtractor={(p) => p.id}
      renderItem={({ item: p }) => (
        <AdminRow
          title={p.body.slice(0, 120) || (p.images.length ? "📷 Photo post" : p.video ? "🎬 Video post" : "(empty)")}
          subtitle={`${p.authorName}${p.isAnonymous ? " (posted anonymously)" : ""}${p.countryName ? ` · ${p.countryName}` : ""}`}
          status={p.status}
          pills={
            <>
              {p.isFeatured ? <StatusPill label="★ Featured" color={a.second} /> : null}
              {p.reportCount ? <StatusPill label={`🚩 ${p.reportCount} reports`} color={statusColors.danger} /> : null}
            </>
          }
          meta={`${p.likeCount} reactions · ${p.commentCount} comments · ${timeAgo(p.createdAt)}`}
          imageUrl={p.images[0]?.url ?? p.video?.posterUrl ?? null}
          emoji="✍️"
          gradient={[a.color, a.deep]}
          onPress={() => router.push({ pathname: "/admin/posts/[id]", params: { id: p.id } })}
        />
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={list.isPending ? <LoadingView /> : list.isError ? <ErrorView error={list.error} onRetry={() => list.refetch()} /> : <EmptyState emoji="🧹" title="Nothing here" message="Try another filter." color={a.color} />}
      ListFooterComponent={d ? <Pager page={d.page} pageCount={d.totalPages} total={d.total} onPage={setPage} color={a.color} /> : undefined}
      refreshing={list.isRefetching}
      onRefresh={() => {
        void list.refetch();
        void stats.refetch();
      }}
    />
  );
}
