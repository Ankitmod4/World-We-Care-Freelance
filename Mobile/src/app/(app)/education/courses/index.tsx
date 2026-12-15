/**
 * The course catalogue, a cursor page at a time:
 * GET /api/user/education/courses?category=&language=&level=&audience=&teacherId=&q=&sort=&cursor=
 * Category picker; newest / starting soon / most popular; level and
 * audience chips; one-to-one or group classes, free only, and "Top rated";
 * search (titles, summaries, teachers) and teaching language.
 * `?category=<slug>`, `?sort=soon` and `?teacherId=` preselect.
 */
import { useCallback, useState, type ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { CategoryFilter } from "@/features/content";
import { AUDIENCES, COURSE_FORMATS, COURSE_SORTS, CourseCard, LEVELS, eduRoutes, useCourseCategories, useCourses, type CourseFilters } from "@/features/education";
import { useDebounced } from "@/features/places";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, Chip, EmptyState, ErrorView, IconButton, LoadingMore, PageList, SearchField, SkeletonCard, TextField, usePageGutter } from "@/ui";
import type { Education as Ed } from "@/types/api-types";

/** One sideways-scrolling row of chips. */
function ChipRow({ label, children }: { label: string; children: ReactNode }) {
  const { spacing } = useTheme();
  const gutter = usePageGutter();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -gutter }}
      contentContainerStyle={{ paddingHorizontal: gutter, gap: spacing.sm, alignItems: "center", paddingVertical: spacing.xxs }}
      accessibilityRole="tablist"
      accessibilityLabel={label}
    >
      {children}
    </ScrollView>
  );
}

const SORTS = new Set(["new", "soon", "popular", "rating"]);

export default function CoursesScreen() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const params = useLocalSearchParams<{ category?: string; sort?: string; teacherId?: string; q?: string; level?: string; audience?: string; language?: string; format?: string; free?: string }>();
  const [category, setCategory] = useState(params.category ?? "");
  const [sort, setSort] = useState<CourseFilters["sort"]>(SORTS.has(params.sort ?? "") ? (params.sort as CourseFilters["sort"]) : "new");
  const [level, setLevel] = useState<Ed.CourseLevel | "">(LEVELS.some((l) => l.value === params.level) ? (params.level as Ed.CourseLevel) : "");
  const [audience, setAudience] = useState<Ed.CourseAudience | "">(AUDIENCES.some((a) => a.value === params.audience) ? (params.audience as Ed.CourseAudience) : "");
  const [teacherId, setTeacherId] = useState(params.teacherId ?? "");
  const [search, setSearch] = useState(params.q ?? "");
  const [language, setLanguage] = useState(params.language ?? "");
  const [format, setFormat] = useState<CourseFilters["format"]>(params.format === "one-to-one" || params.format === "group" ? params.format : "");
  const [free, setFree] = useState(params.free === "1");
  const [searching, setSearching] = useState(!!(params.q || params.language));
  const q = useDebounced(search.trim(), 300);
  const lang = useDebounced(language.trim(), 300);

  const categories = useCourseCategories();
  const filters: CourseFilters = { category, language: lang, level, audience, teacherId, q, sort, format, free };
  const list = useCourses(filters);
  const filtered = !!(category || level || audience || teacherId || q || lang || format || free);
  const teacherName = teacherId ? list.items.find((c) => c.teacher.id === teacherId)?.teacher.name : undefined;

  const clear = () => {
    setCategory("");
    setLevel("");
    setAudience("");
    setTeacherId("");
    setSearch("");
    setLanguage("");
    setFormat("");
    setFree(false);
  };

  const open = useCallback((item: Ed.CourseCard) => eduRoutes.course(item.slug), []);

  const controls = searching ? (
    <View style={{ gap: spacing.sm }}>
      <SearchField
        value={search}
        onChangeText={setSearch}
        label={t("mobile.edu.searchLabel", "Search courses")}
        placeholder={t("mobile.edu.searchPlaceholder", "Search titles, summaries and teachers")}
        returnKeyType="search"
        autoFocus={!search}
        maxLength={100}
      />
      <TextField
        label={t("mobile.edu.languageFilter", "Teaching language")}
        value={language}
        onChangeText={(v) => setLanguage(v.slice(0, 40))}
        placeholder={t("mobile.edu.languageFilterPlaceholder", "e.g. English")}
        maxLength={40}
      />
    </View>
  ) : undefined;

  const intro = (
    <View style={{ gap: spacing.md, marginTop: searching ? 0 : -spacing.xs }}>
      <CategoryFilter
        options={(categories.data ?? []).map((c) => ({ slug: c.slug, name: c.name, emoji: c.emoji, count: c.courseCount }))}
        value={category}
        onChange={setCategory}
      />
      <ChipRow label={t("mobile.edu.sortA11y", "Sort courses")}>
        {COURSE_SORTS.map((s) => (
          <Chip key={s.value} label={t.msg(s.label)} active={sort === s.value} onPress={() => setSort(s.value)} />
        ))}
        <View style={{ width: 1, height: 22, marginHorizontal: spacing.xs, backgroundColor: colors.border }} />
        <Chip label={t("mobile.edu.anyLevel", "Any level")} active={!level} onPress={() => setLevel("")} />
        {LEVELS.map((l) => (
          <Chip key={l.value} label={t.msg(l.label)} active={level === l.value} onPress={() => setLevel(level === l.value ? "" : l.value)} />
        ))}
      </ChipRow>
      <ChipRow label={t("mobile.edu.audienceA11y", "Who it's for")}>
        <Chip label={t("mobile.edu.anyAudience", "Anyone")} active={!audience} onPress={() => setAudience("")} />
        {AUDIENCES.map((a) => (
          <Chip key={a.value} label={t.msg(a.label)} emoji={a.emoji} active={audience === a.value} onPress={() => setAudience(audience === a.value ? "" : a.value)} />
        ))}
      </ChipRow>
      <ChipRow label={t("mobile.edu.formatA11y", "Class format and price")}>
        <Chip label={t("mobile.edu.anyFormat", "Any format")} active={!format} onPress={() => setFormat("")} />
        {COURSE_FORMATS.map((f) => (
          <Chip key={f.value} label={t.msg(f.label)} active={format === f.value} onPress={() => setFormat(format === f.value ? "" : f.value)} />
        ))}
        <View style={{ width: 1, height: 22, marginHorizontal: spacing.xs, backgroundColor: colors.border }} />
        <Chip label={t("mobile.edu.freeOnly", "Free only")} active={free} onPress={() => setFree((x) => !x)} />
      </ChipRow>
      {teacherId ? (
        <View style={{ flexDirection: "row" }}>
          <Chip
            label={teacherName ? t("mobile.edu.byTeacher", "By {name}", { name: teacherName }) : t("mobile.edu.oneTeacher", "One teacher")}
            active
            onClear={() => setTeacherId("")}
            onPress={() => setTeacherId("")}
          />
        </View>
      ) : null}
      {list.unknownCategory && category ? (
        <AppText variant="caption" tone="muted">
          {t("mobile.edu.unknownCategory", "That category isn't there any more, so here are all courses.")}
        </AppText>
      ) : null}
      {filtered ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
            {q ? t("mobile.edu.resultsFor", "Results for “{q}”", { q }) : t("mobile.edu.results", "Results")}
          </AppText>
          <Button title={t("mobile.edu.clear", "Clear")} icon="close" variant="ghost" size="sm" onPress={clear} accessibilityLabel={t("mobile.edu.clearFilters", "Clear filters")} />
        </View>
      ) : null}
    </View>
  );

  const empty = list.isPending ? (
    <View style={{ gap: spacing.md }}>
      <SkeletonCard />
      <SkeletonCard />
    </View>
  ) : list.isError ? (
    <ErrorView error={list.error} onRetry={() => void list.refetch()} />
  ) : filtered ? (
    <EmptyState
      emoji="🔍"
      title={q ? t("mobile.edu.noResultsFor", "Nothing for “{q}”", { q }) : t("mobile.edu.noResults", "No courses match")}
      message={t("mobile.edu.noResultsHint", "Try another category, level or search.")}
      actionLabel={t("mobile.edu.clearFilters", "Clear filters")}
      onAction={clear}
    />
  ) : (
    <EmptyState emoji="📚" title={t("mobile.edu.emptyTitle", "No courses yet")} message={t("mobile.edu.emptyMessage", "Verified teachers are getting their first courses ready. Check back soon.")} />
  );

  return (
    <PageList<Ed.CourseCard>
      area="library"
      title={t("mobile.edu.coursesTitle", "Courses")}
      right={
        <IconButton
          icon={searching ? "close" : "search"}
          label={searching ? t("mobile.edu.closeSearch", "Close search") : t("mobile.edu.searchLabel", "Search courses")}
          tone="glass"
          selected={searching}
          onPress={() => {
            if (searching) {
              setSearch("");
              setLanguage("");
            }
            setSearching((x) => !x);
          }}
        />
      }
      controls={controls}
      intro={intro}
      data={list.isError && !list.data ? [] : list.items}
      keyExtractor={(c) => c.id}
      renderItem={({ item }) => <CourseCard item={item} onPress={() => open(item)} />}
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
