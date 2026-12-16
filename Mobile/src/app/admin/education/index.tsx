/**
 * The Education review queue (education.manage): every new course waits
 * here before it is published. The other chips show published, sent back,
 * archived, taken down and draft courses.
 */
import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import {
  adminKey,
  COURSE_AUDIENCE,
  COURSE_FILTER,
  COURSE_FILTERS,
  COURSE_LEVEL,
  COURSE_STATUS,
  audienceNeedsChildren,
  coursesAdmin,
  EduModerationLinks,
  useAdminQuery,
} from "@/features/admin";
import { useDebounced } from "@/features/places";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, Chip, EmptyState, ErrorView, LoadingView, Pager, PageList, SearchField, StatusPill } from "@/ui";
import type { Education as Ed } from "@/types/api-types";

const PER_PAGE = 25;

export default function AdminEducationCourses() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("admin");
  const [filter, setFilter] = useState<Ed.CourseAdminFilter>("PENDING");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const query = useDebounced(q.trim(), 300);

  const list = useAdminQuery(adminKey("education-courses", filter, query, page), () =>
    coursesAdmin.list({ filter, q: query || undefined, page, perPage: PER_PAGE }),
  );

  const d = list.data;
  const counts = d?.counts;
  const pageCount = d ? Math.max(1, Math.ceil(d.total / Math.max(1, d.perPage))) : 1;

  return (
    <PageList
      area="admin"
      title={t("mobile.admin.edu.title", "Courses")}
      subtitle={
        counts
          ? t("mobile.admin.edu.subtitleCounts", "{waiting} waiting · {published} published", { waiting: t.number(counts.PENDING), published: t.number(counts.PUBLISHED) })
          : t("mobile.admin.edu.subtitle", "Education course review")
      }
      controls={
        <View style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <Button
              title={t("mobile.admin.edu.categories", "Subjects")}
              icon="category"
              size="sm"
              variant="tonal"
              color={a.color}
              textColor={a.text}
              onPress={() => router.push({ pathname: "/admin/categories/[kind]", params: { kind: "course" } })}
            />
            <EduModerationLinks />
          </View>
          <SearchField
            value={q}
            onChangeText={(v) => {
              setQ(v);
              setPage(1);
            }}
            label={t("mobile.admin.edu.searchLabel", "Search courses")}
            placeholder={t("mobile.admin.edu.searchPlaceholder", "Search the title, summary or teacher")}
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {COURSE_FILTERS.map((f) => (
              <Chip
                key={f}
                label={t.msg(COURSE_FILTER[f])}
                count={counts?.[f]}
                color={a.color}
                activeColor={a.strong}
                textColor={a.text}
                active={filter === f}
                onPress={() => {
                  setFilter(f);
                  setPage(1);
                }}
              />
            ))}
          </View>
        </View>
      }
      data={d?.items ?? []}
      keyExtractor={(x) => x.id}
      renderItem={({ item }) => {
        const st = COURSE_STATUS[item.status];
        const aud = COURSE_AUDIENCE[item.audience];
        const when =
          item.status === "PENDING" && item.submittedAt
            ? t("mobile.admin.edu.submittedAgo", "sent {when}", { when: timeAgo(item.submittedAt) })
            : t("mobile.admin.edu.changedAgo", "changed {when}", { when: timeAgo(item.updatedAt) });
        return (
          <Card
            color={st.color}
            onPress={() => router.push({ pathname: "/admin/education/[id]", params: { id: item.id } })}
            accessibilityLabel={`${t.msg(st.label)}. ${item.title}. ${item.teacher.name}`}
          >
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
              <StatusPill label={t.msg(st.label)} color={st.color} />
              <StatusPill emoji={aud.emoji} label={t.msg(aud.label)} color={audienceNeedsChildren(item.audience) ? statusColors.warning : a.color} />
              <StatusPill label={t.msg(COURSE_LEVEL[item.level])} color={a.color} />
              {item.category ? <StatusPill emoji={item.category.emoji ?? undefined} label={item.category.name} color={a.color} /> : null}
            </View>
            <AppText variant="label" numberOfLines={2}>
              {item.title}
            </AppText>
            <AppText numberOfLines={3} tone="muted">
              {item.summary}
            </AppText>
            <AppText variant="caption" tone="muted">
              {[
                item.teacher.name,
                item.language,
                when,
                t.plural("mobile.admin.edu.classCount", item.sessionCount, { one: "{count} class", other: "{count} classes" }),
                t.plural("mobile.admin.edu.studentCount", item.enrollmentCount, { one: "{count} student", other: "{count} students" }),
              ]
                .filter(Boolean)
                .join(" · ")}
            </AppText>
          </Card>
        );
      }}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={
        list.isPending ? (
          <LoadingView />
        ) : list.isError ? (
          <ErrorView error={list.error} onRetry={() => list.refetch()} />
        ) : (
          <EmptyState
            emoji={filter === "PENDING" && !query ? "✅" : "🎓"}
            title={
              query
                ? t("mobile.admin.edu.noMatch", "Nothing for “{query}”", { query })
                : filter === "PENDING"
                  ? t("mobile.admin.edu.emptyPending", "No courses waiting for review")
                  : t("mobile.admin.edu.emptyTitle", "No courses here")
            }
            message={t("mobile.admin.edu.emptyMessage", "New courses wait here until someone on the Education team publishes them or sends them back.")}
            color={a.color}
          />
        )
      }
      ListFooterComponent={d ? <Pager page={d.page} pageCount={pageCount} total={d.total} onPage={setPage} color={a.color} /> : undefined}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
