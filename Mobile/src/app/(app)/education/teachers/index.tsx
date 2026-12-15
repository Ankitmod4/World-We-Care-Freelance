/**
 * Verified teachers, a cursor page at a time:
 * GET /api/user/education/teachers?q=&subject=&country=&language=&children=1&cursor=.
 * Search by name, subject or headline; "Filters" (a bottom sheet) narrows by
 * subject, teaching language, country and teaching children, shown as
 * chips you can clear one by one; pull to refresh.
 */
import { useState } from "react";
import { View } from "react-native";
import { EMPTY_TEACHER_FILTERS, TeacherCard, TeacherFilterSheet, eduRoutes, useTeachers, type TeacherFilters } from "@/features/education";
import { useDebounced } from "@/features/places";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, Chip, EmptyState, ErrorView, LoadingMore, PageList, SearchField, SkeletonCard } from "@/ui";
import type { Education as Ed } from "@/types/api-types";

export default function TeachersScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim(), 300);
  const [filters, setFilters] = useState<TeacherFilters>(EMPTY_TEACHER_FILTERS);
  const [sheet, setSheet] = useState(false);
  const list = useTeachers({ ...filters, q });
  // The country list comes with the first page; keep the last one while a filtered page loads.
  const [countries, setCountries] = useState<NonNullable<Ed.TeachersResponse["countries"]>>([]);
  if (list.countries.length && list.countries !== countries) setCountries(list.countries);
  const countryName = countries.find((c) => c.code === filters.country)?.name ?? filters.country;
  const filtered = !!(filters.subject || filters.language || filters.country || filters.children);
  type ActiveFilter = { key: string; label: string; clear: Partial<TeacherFilters> };
  const active = ([
    filters.subject ? { key: "subject", label: t("mobile.edu.filters.subjectChip", "Subject: {v}", { v: filters.subject }), clear: { subject: "" } } : null,
    filters.language ? { key: "language", label: t("mobile.edu.filters.languageChip", "Teaches in {v}", { v: filters.language }), clear: { language: "" } } : null,
    filters.country ? { key: "country", label: countryName, clear: { country: "" } } : null,
    filters.children ? { key: "children", label: t("mobile.edu.filters.children", "Teaches children"), clear: { children: false } } : null,
  ] as (ActiveFilter | null)[]).filter((x): x is ActiveFilter => !!x);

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
    <View style={{ gap: spacing.md, marginTop: -spacing.xs }}>
      <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19 }}>
        {t("mobile.edu.teachersIntro", "Every teacher here has been verified by the World We Care team.")}
      </AppText>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        <Button
          title={filtered ? t("mobile.edu.filters.buttonCount", "Filters ({count})", { count: t.number(active.length) }) : t("mobile.edu.filters.button", "Filters")}
          icon="tune"
          variant="secondary"
          size="sm"
          onPress={() => setSheet(true)}
          accessibilityHint={t("mobile.edu.filters.buttonHint", "Find teachers by subject, language, country or teaching children")}
        />
        {active.map((f) => (
          <Chip key={f.key} label={f.label} active onPress={() => setSheet(true)} onClear={() => setFilters((x) => ({ ...x, ...f.clear }))} />
        ))}
      </View>
      <TeacherFilterSheet visible={sheet} value={filters} countries={countries} onApply={setFilters} onClose={() => setSheet(false)} />
    </View>
  );

  const empty = list.isPending ? (
    <View style={{ gap: spacing.md }}>
      <SkeletonCard />
      <SkeletonCard />
    </View>
  ) : list.isError ? (
    <ErrorView error={list.error} onRetry={() => void list.refetch()} />
  ) : q || filtered ? (
    <EmptyState
      emoji="🔍"
      title={q ? t("mobile.edu.noTeachersFor", "No teachers for “{q}”", { q }) : t("mobile.edu.filters.none", "No teachers match these filters")}
      message={t("mobile.edu.noTeachersHint", "Try a different name or subject.")}
      actionLabel={t("mobile.edu.filters.clearAll", "Clear search and filters")}
      onAction={() => {
        setSearch("");
        setFilters(EMPTY_TEACHER_FILTERS);
      }}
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
