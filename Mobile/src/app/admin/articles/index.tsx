import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { AdminRow, adminKey, articlesAdmin, categoriesAdmin, useAdminQuery } from "@/features/admin";
import { useDebounced } from "@/features/places";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { useArea, useTheme } from "@/theme";
import { Chip, EmptyState, ErrorView, LoadingView, Pager, PageList, SearchField, SegmentedControl, StatusPill } from "@/ui";
import type { AdminContent } from "@/types/api-types";

type Status = AdminContent.AdminArticleStatus | "ALL";

export default function AdminArticles() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("journal");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<Status>("ALL");
  const [categoryId, setCategoryId] = useState("");
  const [page, setPage] = useState(1);
  const query = useDebounced(q.trim(), 300);
  const categories = useAdminQuery(adminKey("categories", "article"), () => categoriesAdmin.list("article"));
  const list = useAdminQuery(adminKey("articles", query, status, categoryId, page), () =>
    articlesAdmin.list({ q: query || undefined, status, categoryId: categoryId || undefined, page, perPage: 20 }),
  );
  const d = list.data;

  const filter = <T,>(fn: (v: T) => void) => (v: T) => {
    fn(v);
    setPage(1);
  };

  return (
    <PageList
      area="journal"
      title={t("mobile.admin.articlesTitle", "Articles")}
      subtitle={d ? t.plural("mobile.admin.articlesCount", d.total, { one: "{count} article", other: "{count} articles" }) : t("mobile.admin.articlesSubtitle", "Magazine stories")}
      action={{ label: t("mobile.admin.articlesNew", "New"), icon: "add", onPress: () => router.push("/admin/articles/new") }}
      controls={
        <View style={{ gap: spacing.sm }}>
          <SearchField value={q} onChangeText={filter(setQ)} label={t("mobile.admin.articlesSearchLabel", "Search articles")} placeholder={t("mobile.admin.articlesSearchPlaceholder", "Search title or excerpt")} />
          <SegmentedControl<Status>
            options={[
              { value: "ALL", label: t("mobile.admin.articlesFilterAll", "All") },
              { value: "PUBLISHED", label: t("mobile.admin.articlesFilterLive", "Live") },
              { value: "DRAFT", label: t("mobile.admin.articlesFilterDrafts", "Drafts") },
              { value: "ARCHIVED", label: t("mobile.admin.articlesFilterArchived", "Archived") },
            ]}
            value={status}
            onChange={filter(setStatus)}
            color={a.strong}
          />
          {categories.data?.length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              <Chip label={t("mobile.admin.articlesAllCategories", "All categories")} color={a.color} activeColor={a.strong} textColor={a.text} active={!categoryId} onPress={() => filter(setCategoryId)("")} />
              {categories.data
                .filter((c) => c.count > 0)
                .map((c) => (
                  <Chip
                    key={c.id}
                    label={c.name}
                    emoji={c.emoji ?? undefined}
                    count={c.count}
                    color={a.color}
                    activeColor={a.strong}
                    textColor={a.text}
                    active={categoryId === c.id}
                    onPress={() => filter(setCategoryId)(c.id)}
                  />
                ))}
            </View>
          ) : null}
        </View>
      }
      data={d?.articles ?? []}
      keyExtractor={(x) => x.id}
      renderItem={({ item }) => (
        <AdminRow
          title={item.title}
          subtitle={item.excerpt}
          status={item.status}
          pills={
            <>
              {item.isFeatured ? <StatusPill emoji="★" label={t("mobile.admin.articlesFeaturedPill", "Featured")} color={a.strong} /> : null}
              {item.category ? <StatusPill label={item.category.name} color={a.color} /> : null}
            </>
          }
          meta={t("mobile.admin.articlesRowMeta", "{author} · {minutes} min · {views} views · {likes} likes · {comments} comments · updated {ago}", {
            author: item.authorName,
            minutes: item.readMinutes,
            views: t.number(item.viewCount),
            likes: t.number(item.likeCount),
            comments: t.number(item.commentCount),
            ago: timeAgo(item.updatedAt),
          })}
          imageUrl={item.coverUrl}
          emoji="📄"
          gradient={[a.color, a.deep]}
          onPress={() => router.push({ pathname: "/admin/articles/[id]", params: { id: item.id } })}
        />
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={
        list.isPending ? (
          <LoadingView />
        ) : list.isError ? (
          <ErrorView error={list.error} onRetry={() => list.refetch()} />
        ) : (
          <EmptyState
            emoji="📄"
            title={q.trim() ? t("mobile.admin.articlesNoMatch", "Nothing for “{query}”", { query: q.trim() }) : t("mobile.admin.articlesEmptyTitle", "No articles here yet")}
            message={t("mobile.admin.articlesEmptyMessage", "Write the first story for the magazine.")}
            color={a.color}
            actionLabel={t("mobile.admin.articlesWrite", "Write an article")}
            onAction={() => router.push("/admin/articles/new")}
          />
        )
      }
      ListFooterComponent={d ? <Pager page={d.page} pageCount={d.pageCount} total={d.total} onPage={setPage} color={a.color} /> : undefined}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
