/**
 * One lesson (curriculum), for the teacher and enrolled learners:
 *   GET  /api/user/education/courses/[slug]/curriculum/lessons/[lessonId]?learner= → LessonDetail
 *   POST …/curriculum/lessons/[lessonId]/done { learner, done }                     → LessonDoneResponse
 *   POST …/materials/[materialId]/link (a lesson video: a signed address for the player; a file: a short link)
 *
 * Top to bottom: the module and title, the lesson video (plays here; while
 * it is being prepared the page looks again every few seconds) or its file
 * or link, the lesson text, "Mark as done" (or "Done" with Undo) and how far
 * through the course the learner is, then the previous and next lessons.
 * A parent picks which child they're marking for (`learner`, kept from the
 * course page). The teacher sees the lesson without ticks and can open the
 * curriculum editor. Anyone else gets a 403 and a note.
 */
import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams, type Href } from "expo-router";
import {
  CurriculumProgressBar,
  LessonTick,
  LessonVideoPlayer,
  MaterialRow,
  curriculumRoutes,
  durationLabel,
  eduRoutes,
  openMaterial,
  useLesson,
  useMarkLessonDone,
} from "@/features/education";
import { errorMessage, isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, Chip, EmptyState, ErrorView, LoadingView, Page, toast, useCardLook } from "@/ui";
import type { Education as Ed } from "@/types/api-types";

export default function LessonScreen() {
  const params = useLocalSearchParams<{ slug: string; lessonId: string; learner?: string }>();
  const slug = params.slug ?? "";
  const lessonId = params.lessonId ?? "";
  const t = useT();
  const [learner, setLearner] = useState<string | null>(params.learner || null);
  const q = useLesson(slug, lessonId, learner);
  const title = t("mobile.edu.lesson.title", "Lesson");
  const goBack = () => (router.canGoBack() ? router.back() : slug ? router.replace({ pathname: "/education/courses/[slug]", params: { slug } } as Href) : router.replace("/education" as Href));

  if (!q.data) {
    const status = isApiError(q.error) ? q.error.status : 0;
    return (
      <Page area="library" title={title} back onBack={goBack}>
        {status === 403 ? (
          <EmptyState
            emoji="🔒"
            title={t("mobile.edu.lesson.forbiddenTitle", "Lessons are for enrolled students")}
            message={t("mobile.edu.lesson.forbidden", "Enrol in the course to open its lessons.")}
            actionLabel={t("mobile.edu.openCourse", "Open the course")}
            onAction={() => eduRoutes.course(slug)}
          />
        ) : status === 404 || !slug || !lessonId ? (
          <EmptyState
            emoji="🍃"
            title={t("mobile.edu.lesson.missingTitle", "This lesson isn't here")}
            message={t("mobile.edu.lesson.missing", "The teacher may have removed it.")}
            actionLabel={t("mobile.edu.openCourse", "Open the course")}
            onAction={() => eduRoutes.course(slug)}
          />
        ) : q.isPending ? (
          <LoadingView />
        ) : (
          <ErrorView error={q.error} onRetry={() => void q.refetch()} />
        )}
      </Page>
    );
  }

  return (
    <Page area="library" title={title} subtitle={q.data.course.title} back onBack={goBack} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <LessonBody slug={slug} data={q.data} onLearner={setLearner} />
    </Page>
  );
}

function LessonBody({ slug, data, onLearner }: { slug: string; data: Ed.LessonDetail; onLearner: (key: string) => void }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const l = data.lesson;
  const m = l.material;
  const [opening, setOpening] = useState(false);
  const go = (id: string) => router.replace({ pathname: "/education/lessons/[slug]/[lessonId]", params: { slug, lessonId: id, ...(data.learnerKey ? { learner: data.learnerKey } : {}) } } as Href);

  const open = async () => {
    if (!m || opening) return;
    setOpening(true);
    try {
      await openMaterial(data.course.id, m);
    } catch (err) {
      toast(errorMessage(err, t("mobile.edu.materials.openFailed", "Couldn't open it. Try again.")), "error");
    } finally {
      setOpening(false);
    }
  };

  return (
    <>
      <View style={{ gap: spacing.xs + 2 }}>
        {l.module ? (
          <AppText tone="subtle" style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" }}>
            {l.module.title}
          </AppText>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
          {data.done !== null ? (
            <View style={{ paddingTop: 3 }}>
              <LessonTick done={data.done} size={22} />
            </View>
          ) : null}
          <AppText accessibilityRole="header" style={{ flex: 1, fontSize: 21, lineHeight: 27, fontWeight: "700" }}>
            {l.title}
          </AppText>
        </View>
        {l.durationMin ? (
          <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
            {durationLabel(t, l.durationMin)}
          </AppText>
        ) : null}
      </View>

      {data.learners.length > 1 ? (
        <View style={{ gap: spacing.xs + 2 }}>
          <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
            {t("mobile.edu.lesson.forWhom", "Marking for")}
          </AppText>
          <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {data.learners.map((x) => (
              <Chip key={x.key} label={x.name} active={data.learnerKey === x.key} onPress={() => onLearner(x.key)} />
            ))}
          </View>
        </View>
      ) : null}

      {m?.kind === "VIDEO" ? <LessonVideoPlayer courseId={data.course.id} material={m} /> : null}
      {m && m.kind !== "VIDEO" ? (
        <View style={[card, { paddingHorizontal: spacing.md + 2 }]}>
          <MaterialRow item={m} opening={opening} onOpen={() => void open()} />
        </View>
      ) : null}

      {l.body ? (
        <AppText selectable style={{ fontSize: 15.5, lineHeight: 23 }}>
          {l.body}
        </AppText>
      ) : !m ? (
        <AppText tone="muted" style={{ fontSize: 14, lineHeight: 20 }}>
          {t("mobile.edu.lesson.empty", "The teacher hasn't added anything to this lesson yet.")}
        </AppText>
      ) : null}

      {data.done !== null ? <DoneBox slug={slug} data={data} /> : null}
      {data.canManage ? (
        <Button title={t("mobile.edu.lesson.edit", "Edit the curriculum")} icon="edit" variant="secondary" size="sm" style={{ alignSelf: "flex-start" }} onPress={() => curriculumRoutes.editor(data.course.id)} />
      ) : null}

      {data.prev || data.next ? (
        <View style={{ gap: spacing.sm }}>
          {data.next ? (
            <Button
              title={t("mobile.edu.lesson.next", "Next: {title}", { title: data.next.title })}
              icon="chevron-right"
              variant="secondary"
              onPress={() => go(data.next!.id)}
              accessibilityLabel={t("mobile.edu.lesson.nextA11y", "Next lesson: {title}", { title: data.next.title })}
            />
          ) : null}
          {data.prev ? (
            <Button
              title={t("mobile.edu.lesson.prev", "Previous: {title}", { title: data.prev.title })}
              icon="chevron-left"
              variant="ghost"
              onPress={() => go(data.prev!.id)}
              accessibilityLabel={t("mobile.edu.lesson.prevA11y", "Previous lesson: {title}", { title: data.prev.title })}
            />
          ) : null}
        </View>
      ) : null}
    </>
  );
}

/** "Mark as done" (or "Done" with Undo) and how far through the course. */
function DoneBox({ slug, data }: { slug: string; data: Ed.LessonDetail }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const mark = useMarkLessonDone(slug, data.lesson.id);
  const name = data.learners.length > 1 ? data.learners.find((x) => x.key === data.learnerKey)?.name : null;

  const toggle = (done: boolean) =>
    mark.mutate(
      { learner: data.learnerKey ?? undefined, done },
      {
        onSuccess: (r) => {
          if (!done) return;
          if (r.progress.total > 0 && r.progress.done >= r.progress.total) toast(t("mobile.edu.lesson.allDone", "Every lesson done. Well done!"), "success");
          else toast(t("mobile.edu.lesson.marked", "Marked as done."), "success");
        },
        onError: (err) => toast(errorMessage(err), "error"),
      },
    );

  return (
    <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
      {data.done ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
          <LessonTick done />
          <AppText style={{ flex: 1, fontSize: 15, lineHeight: 20, fontWeight: "600" }}>
            {name ? t("mobile.edu.lesson.doneFor", "Done for {name}", { name }) : t("mobile.edu.lesson.done", "Done")}
          </AppText>
          <Button title={t("mobile.edu.lesson.undo", "Undo")} icon="undo" variant="ghost" size="sm" loading={mark.isPending} onPress={() => toggle(false)} />
        </View>
      ) : (
        <Button
          title={name ? t("mobile.edu.lesson.markFor", "Mark as done for {name}", { name }) : t("mobile.edu.lesson.mark", "Mark as done")}
          icon="done"
          loading={mark.isPending}
          onPress={() => toggle(true)}
        />
      )}
      {data.progress && data.progress.total > 0 ? <CurriculumProgressBar progress={data.progress} /> : null}
    </View>
  );
}
