/**
 * Course review moderation (education.manage), like the website admin's
 * Reviews card on a course: every review, hidden ones included and marked
 * with the reason. "Hide" takes a reason (3+ characters) that the member who
 * wrote it is told; a hidden review isn't shown or counted in the rating.
 * "Edited since hidden" flags one its author changed afterwards.
 *
 *   /admin/education/reviews                    newest across every course
 *   /admin/education/reviews?courseId=&title=   one course's reviews
 */
import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { adminKey, eduModerationAdmin, useAdminCan, useAdminMutation, useAdminQuery } from "@/features/admin";
import { Stars } from "@/features/education";
import { useDebounced } from "@/features/places";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, Chip, EmptyState, ErrorView, LoadingView, Pager, PageList, SearchField, StatusPill, promptText, toast } from "@/ui";
import type { Education as Ed } from "@/types/api-types";

const PER_PAGE = 25;
/** Hiding needs a reason this long; the writer reads it. */
const HIDE_MIN = 3;
const FILTERS: readonly Ed.RecentReviewFilter[] = ["ALL", "HIDDEN"];

type Row = Ed.AdminReview & { course?: Ed.AdminRecentReview["course"] };

export default function AdminEducationReviews() {
  const { spacing, colors, radius } = useTheme();
  const t = useT();
  const a = useArea("admin");
  const allowed = useAdminCan("education");
  const { courseId = "", title: courseTitle = "" } = useLocalSearchParams<{ courseId?: string; title?: string }>();
  const oneCourse = !!courseId;
  const [filter, setFilter] = useState<Ed.RecentReviewFilter>("ALL");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const query = useDebounced(q.trim(), 300);

  const recent = useAdminQuery(
    adminKey("education-reviews", "recent", filter, query, page),
    () => eduModerationAdmin.recentReviews({ filter, q: query || undefined, page, perPage: PER_PAGE }),
    allowed && !oneCourse,
  );
  const course = useAdminQuery(adminKey("education-reviews", "course", courseId), () => eduModerationAdmin.courseReviews(courseId), allowed && oneCourse);

  const moderate = useAdminMutation(
    (v: { courseId: string; reviewId: string; body: Ed.ReviewModerationRequest }) => eduModerationAdmin.moderateReview(v.courseId, v.reviewId, v.body),
    {
      success: (r) => t("mobile.admin.edu.reviews.done", "Saved. {count} reviews on this course are counted.", { count: t.number(r.items.filter((x) => !x.hiddenAt).length) }),
      invalidate: [["admin", "education-reviews"], ["admin", "education-course"]],
    },
  );

  const hide = async (r: Row, cid: string) => {
    let initial = "";
    for (;;) {
      const text = await promptText({
        title: t("mobile.admin.edu.reviews.hideTitle", "Hide the review by {name}?", { name: r.author.name }),
        message: t("mobile.admin.edu.reviews.hideMessage", "It's no longer shown or counted in the rating. The member who wrote it is told, with your reason, and can change it."),
        confirmText: t("mobile.admin.edu.reviews.hide", "Hide"),
        placeholder: t("mobile.admin.edu.reviews.hidePlaceholder", "Reason (the member reads this)"),
        required: true,
        destructive: true,
        multiline: true,
        maxLength: 500,
        initial,
      });
      if (text === null) return;
      if (text.trim().length < HIDE_MIN) {
        toast(t("mobile.admin.edu.reviews.reasonShort", "Write at least {min} characters.", { min: t.number(HIDE_MIN) }), "error");
        initial = text;
        continue;
      }
      moderate.mutate({ courseId: cid, reviewId: r.id, body: { action: "hide", reason: text.trim() } });
      return;
    }
  };

  if (!allowed) {
    return (
      <PageList
        area="admin"
        title={t("mobile.admin.edu.reviews.title", "Course reviews")}
        back
        data={[]}
        renderItem={() => null}
        ListEmptyComponent={<EmptyState emoji="🔒" title={t("mobile.admin.edu.reviews.noAccess", "Only the Education team can moderate reviews")} color={a.color} />}
      />
    );
  }

  const list = oneCourse ? course : recent;
  const rows: Row[] = oneCourse
    ? (course.data?.items ?? []).filter((r) => filter === "ALL" || !!r.hiddenAt)
    : (recent.data?.items ?? []).map((r) => ({ ...r, mine: false }));
  const counts: Record<Ed.RecentReviewFilter, number | undefined> = oneCourse
    ? { ALL: course.data?.items.length, HIDDEN: course.data?.items.filter((r) => r.hiddenAt).length }
    : { ALL: recent.data?.counts.ALL, HIDDEN: recent.data?.counts.HIDDEN };
  const pageCount = recent.data ? Math.max(1, Math.ceil(recent.data.total / Math.max(1, recent.data.perPage))) : 1;
  const chipLabel: Record<Ed.RecentReviewFilter, string> = {
    ALL: t("mobile.admin.edu.reviews.filterAll", "All"),
    HIDDEN: t("mobile.admin.edu.reviews.filterHidden", "Hidden"),
  };

  return (
    <PageList
      area="admin"
      title={t("mobile.admin.edu.reviews.title", "Course reviews")}
      subtitle={oneCourse ? courseTitle || t("mobile.admin.edu.reviews.oneCourse", "One course") : t("mobile.admin.edu.reviews.subtitle", "Newest first, across every course")}
      back
      controls={
        <View style={{ gap: spacing.sm }}>
          {oneCourse ? null : (
            <SearchField
              value={q}
              onChangeText={(v) => {
                setQ(v);
                setPage(1);
              }}
              label={t("mobile.admin.edu.reviews.searchLabel", "Search reviews")}
              placeholder={t("mobile.admin.edu.reviews.searchPlaceholder", "Words, course or member")}
            />
          )}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {FILTERS.map((f) => (
              <Chip
                key={f}
                label={chipLabel[f]}
                count={counts[f]}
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
      data={rows}
      keyExtractor={(x) => x.id}
      renderItem={({ item: r }) => {
        const cid = r.course?.id ?? courseId;
        const busy = moderate.isPending && moderate.variables?.reviewId === r.id;
        return (
          <Card color={r.hiddenAt ? statusColors.warning : undefined}>
            <View
              accessible
              accessibilityLabel={t("mobile.admin.edu.reviews.rowA11y", "{count} out of 5 stars, by {name}, {when}", { count: r.rating, name: r.author.name, when: timeAgo(r.createdAt) })}
              style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}
            >
              <Stars value={r.rating} size={14} />
              <AppText variant="label" style={{ flexShrink: 1 }}>
                {r.author.name}
              </AppText>
              <AppText variant="caption" tone="muted">
                {timeAgo(r.createdAt)}
              </AppText>
            </View>
            {r.hiddenAt || r.editedSinceHidden ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
                {r.hiddenAt ? <StatusPill label={t("mobile.admin.edu.reviews.hiddenPill", "Hidden")} color={statusColors.warning} /> : null}
                {r.editedSinceHidden ? <StatusPill label={t("mobile.admin.edu.reviews.editedPill", "Edited since hidden")} color={a.color} /> : null}
              </View>
            ) : null}
            {r.course ? (
              <Button
                title={r.course.title}
                icon="school"
                size="xs"
                variant="ghost"
                textColor={a.text}
                style={{ alignSelf: "flex-start" }}
                onPress={() => router.push({ pathname: "/admin/education/[id]", params: { id: r.course!.id } })}
                accessibilityLabel={t("mobile.admin.edu.reviews.openCourse", "Open the course {title}", { title: r.course.title })}
              />
            ) : null}
            {r.body ? (
              <AppText selectable>{r.body}</AppText>
            ) : (
              <AppText tone="muted" style={{ fontStyle: "italic" }}>
                {t("mobile.admin.edu.reviews.starsOnly", "Stars only, no words.")}
              </AppText>
            )}
            {r.reply ? (
              <View style={{ backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: spacing.sm, gap: 2 }}>
                <AppText variant="caption" tone="muted">
                  {t("mobile.admin.edu.reviews.teacherReply", "The teacher's reply")}
                </AppText>
                <AppText selectable>{r.reply}</AppText>
              </View>
            ) : null}
            {r.hiddenAt ? (
              <AppText variant="caption" tone="muted">
                {[t("mobile.admin.edu.reviews.hiddenAgo", "Hidden {when}", { when: timeAgo(r.hiddenAt) }), r.hiddenReason ? `“${r.hiddenReason}”` : null].filter(Boolean).join(" · ")}
              </AppText>
            ) : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: spacing.sm }}>
              {r.hiddenAt ? (
                <Button
                  title={t("mobile.admin.edu.reviews.restore", "Show again")}
                  icon="visibility"
                  size="sm"
                  variant="tonal"
                  color={statusColors.success}
                  loading={busy}
                  disabled={moderate.isPending}
                  onPress={() => moderate.mutate({ courseId: cid, reviewId: r.id, body: { action: "restore" } })}
                />
              ) : (
                <Button
                  title={t("mobile.admin.edu.reviews.hide", "Hide")}
                  icon="visibility-off"
                  size="sm"
                  variant="danger"
                  loading={busy}
                  disabled={moderate.isPending}
                  onPress={() => void hide(r, cid)}
                />
              )}
            </View>
          </Card>
        );
      }}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={
        list.isPending ? (
          <LoadingView />
        ) : list.isError ? (
          <ErrorView error={list.error} onRetry={() => void list.refetch()} />
        ) : (
          <EmptyState
            emoji="⭐"
            title={
              query && !oneCourse
                ? t("mobile.admin.edu.reviews.noMatch", "Nothing for “{query}”", { query })
                : filter === "HIDDEN"
                  ? t("mobile.admin.edu.reviews.noneHidden", "No hidden reviews")
                  : t("mobile.admin.edu.reviews.none", "No reviews yet")
            }
            message={t("mobile.admin.edu.reviews.emptyMessage", "Students review a course once one of its classes has taken place.")}
            color={a.color}
          />
        )
      }
      ListFooterComponent={!oneCourse && recent.data ? <Pager page={recent.data.page} pageCount={pageCount} total={recent.data.total} onPage={setPage} color={a.color} /> : undefined}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
