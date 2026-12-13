/**
 * Verified teachers, a cursor page at a time: GET /api/user/education/teachers?q=&cursor=.
 * Search by name, subject or headline; pull to refresh.
 */
import { useState } from "react";
import { View } from "react-native";
import { TeacherCard, eduRoutes, useTeachers } from "@/features/education";
import { useDebounced } from "@/features/places";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, EmptyState, ErrorView, LoadingMore, PageList, SearchField, SkeletonCard } from "@/ui";
import type { Education as Ed } from "@/types/api-types";

export default function TeachersScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim(), 300);
  const list = useTeachers(q);

  const controls = (
    <SearchField
      value={search}
      onChangeText={setSearch}
      label={t("mobile.edu.searchTeachers", "Search teachers")}
      placeholder={t("mobile.edu.searchTeachersPlaceholder", "Names, subjects and languages")}
      returnKeyType="search"
      maxLength={100}
    />
  );

  const intro = (
    <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19, marginTop: -spacing.xs }}>
      {t("mobile.edu.teachersIntro", "Every teacher here has been verified by the World We Care team.")}
    </AppText>
  );

  const empty = list.isPending ? (
    <View style={{ gap: spacing.md }}>
      <SkeletonCard />
      <SkeletonCard />
    </View>
  ) : list.isError ? (
    <ErrorView error={list.error} onRetry={() => void list.refetch()} />
  ) : q ? (
    <EmptyState
      emoji="🔍"
      title={t("mobile.edu.noTeachersFor", "No teachers for “{q}”", { q })}
      message={t("mobile.edu.noTeachersHint", "Try a different name or subject.")}
      actionLabel={t("mobile.edu.clearSearch", "Clear search")}
      onAction={() => setSearch("")}
    />
  ) : (
    <EmptyState
      emoji="📚"
      title={t("mobile.edu.noTeachersTitle", "No teachers yet")}
      message={t("mobile.edu.noTeachersMessage", "Are you a teacher? Get verified to run courses here.")}
      actionLabel={t("mobile.edu.getVerified", "Get verified")}
      onAction={eduRoutes.verify}
    />
  );

  return (
    <PageList<Ed.Teacher>
      area="library"
      title={t("mobile.edu.teachers", "Teachers")}
      controls={controls}
      intro={intro}
      data={list.isError && !list.data ? [] : list.items}
      keyExtractor={(x) => x.userId}
      renderItem={({ item }) => <TeacherCard teacher={item} onPress={() => eduRoutes.teacher(item.userId)} />}
      ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      ListEmptyComponent={empty}
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (list.hasNextPage && !list.isFetchingNextPage && !list.isFetchNextPageError) void list.fetchNextPage();
      }}
      ListFooterComponent={
        list.isFetchingNextPage ? (
          <LoadingMore />
        ) : list.isFetchNextPageError ? (
          <Button title={t("mobile.edu.loadMoreRetry", "Couldn't load more · Try again")} icon="refresh" variant="ghost" size="sm" onPress={() => void list.fetchNextPage()} />
        ) : undefined
      }
      refreshing={list.isRefetching && !list.isFetchingNextPage}
      onRefresh={() => void list.refetch()}
    />
  );
}
