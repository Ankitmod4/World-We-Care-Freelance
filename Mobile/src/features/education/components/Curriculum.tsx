/**
 * Curriculum pieces (worldwecare.com/src/lib/course-curriculum.ts):
 *
 *  - usePacingField + PacingField: "Dated classes" or "At your own pace"
 *    in the course form. A self-paced course is sent for review with at
 *    least one lesson; it needs no dated classes.
 *  - CurriculumSection: on the course page. Modules with their lessons and
 *    classes; enrolled learners see what's done (a parent picks which
 *    child) and how far through they are; visitors see the outline and
 *    "Enrol to open the lessons". Nothing shows for a dated course with no
 *    modules or lessons (its classes are listed below as before).
 *  - CurriculumLink: the row on the manage page that opens the editor.
 *  - LessonTick / CurriculumProgressBar: shared with the lesson page.
 */
import { useState } from "react";
import { Pressable, View } from "react-native";
import { router, type Href } from "expo-router";
import { useT } from "@/lib/i18n";
import { statusColors, useTheme } from "@/theme";
import { AppText, Chip, GroupHeading, Icon, ListRow, ProgressBar, Skeleton, StatusPill, useCardLook } from "@/ui";
import type { Education as Ed } from "@/types/api-types";
import { useCurriculum } from "../curriculum-api";
import { classDay, durationLabel } from "../format";

/* ── routes ────────────────────────────────────────────────── */

export const curriculumRoutes = {
  /** One lesson (the teacher and enrolled learners). `learner` keeps a parent's chosen child. */
  lesson: (slug: string, lessonId: string, learner?: string | null) =>
    router.push({ pathname: "/education/lessons/[slug]/[lessonId]", params: { slug, lessonId, ...(learner ? { learner } : {}) } } as Href),
  /** The teacher's curriculum editor. */
  editor: (id: string) => router.push({ pathname: "/education/teach/curriculum/[id]", params: { id } } as Href),
};

/* ── the course form ───────────────────────────────────────── */

export interface PacingFieldState {
  pacing: Ed.CoursePacing;
  setPacing: (v: Ed.CoursePacing) => void;
  dirty: boolean;
  /** For a new course: spread into the create body. */
  body: { pacing: Ed.CoursePacing };
  /** For an edit: only what changed. */
  patch: Partial<Ed.CourseInput>;
}

export function usePacingField(editing?: Ed.CourseDetail): PacingFieldState {
  const [pacing, setPacing] = useState<Ed.CoursePacing>(editing?.pacing ?? "SCHEDULED");
  const dirty = !!editing && pacing !== (editing.pacing ?? "SCHEDULED");
  return { pacing, setPacing, dirty, body: { pacing }, patch: dirty ? { pacing } : {} };
}

export function PacingField({ state }: { state: PacingFieldState }) {
  const { spacing } = useTheme();
  const t = useT();
  const options: { value: Ed.CoursePacing; title: string; hint: string }[] = [
    {
      value: "SCHEDULED",
      title: t("mobile.edu.pacing.scheduled", "Dated classes"),
      hint: t("mobile.edu.pacing.scheduledHint", "Students join live classes at the times you set."),
    },
    {
      value: "SELF_PACED",
      title: t("mobile.edu.pacing.selfPaced", "At your own pace"),
      hint: t("mobile.edu.pacing.selfPacedHint", "Students work through your lessons whenever suits them. Add at least one lesson before sending it for review."),
    },
  ];
  return (
    <View style={{ gap: spacing.sm + 2 }}>
      <GroupHeading label={t("mobile.edu.pacing.heading", "How the course runs")} />
      <View accessibilityRole="radiogroup" style={{ gap: spacing.sm }}>
        {options.map((o) => (
          <ChoiceCard key={o.value} title={o.title} hint={o.hint} selected={state.pacing === o.value} onPress={() => state.setPacing(o.value)} />
        ))}
      </View>
    </View>
  );
}

function ChoiceCard({ title, hint, selected, onPress }: { title: string; hint: string; selected: boolean; onPress: () => void }) {
  const { spacing, gold, colors } = useTheme();
  const card = useCardLook();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={title}
      accessibilityHint={hint}
      style={({ pressed }) => [
        card,
        { padding: spacing.md, flexDirection: "row", gap: spacing.md, alignItems: "flex-start", opacity: pressed ? 0.8 : 1 },
        selected ? { borderWidth: 1.5, borderColor: gold } : null,
      ]}
    >
      <Icon name={selected ? "radio-button-checked" : "radio-button-unchecked"} size={22} color={selected ? gold : colors.textMuted} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "600" }}>{title}</AppText>
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {hint}
        </AppText>
      </View>
    </Pressable>
  );
}

/* ── small shared bits ─────────────────────────────────────── */

/** A done tick (or an empty circle), for the chosen learner. */
export function LessonTick({ done, size = 20 }: { done: boolean; size?: number }) {
  const { colors } = useTheme();
  const t = useT();
  return (
    <View accessible accessibilityLabel={done ? t("mobile.edu.curriculum.doneA11y", "Done") : t("mobile.edu.curriculum.notDoneA11y", "Not done yet")}>
      <Icon name={done ? "check-circle" : "radio-button-unchecked"} size={size} color={done ? statusColors.success : colors.textMuted} />
    </View>
  );
}

/** "2 of 5 lessons done · 40%" with a bar. */
export function CurriculumProgressBar({ progress }: { progress: Ed.CurriculumProgress }) {
  const { spacing } = useTheme();
  const t = useT();
  return (
    <View style={{ gap: spacing.xs + 2 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
        <AppText style={{ fontSize: 13.5, lineHeight: 18, fontWeight: "600", flexShrink: 1 }}>
          {t("mobile.edu.curriculum.progress", "{done} of {total} lessons done", { done: t.number(progress.done), total: t.number(progress.total) })}
        </AppText>
        <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17, marginLeft: "auto", fontVariant: ["tabular-nums"] }}>
          {t("mobile.edu.curriculum.percent", "{percent}%", { percent: t.number(progress.percent) })}
        </AppText>
      </View>
      <ProgressBar value={progress.percent / 100} accessibilityLabel={t("mobile.edu.curriculum.progressA11y", "{percent}% of the lessons done", { percent: t.number(progress.percent) })} />
    </View>
  );
}

const lessonCountOf = (c: Ed.CurriculumResponse) => c.modules.reduce((n, m) => n + m.lessons.length, 0) + c.loose.lessons.length;

/* ── the course page ───────────────────────────────────────── */

export function CurriculumSection({ item }: { item: Ed.CourseDetail }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const [learner, setLearner] = useState<string | null>(null);
  const q = useCurriculum(item.slug || item.id, learner);

  if (!q.data) {
    // A dated course usually has no curriculum: only hold room for one that is self-paced.
    if (q.isError || item.pacing !== "SELF_PACED") return null;
    return (
      <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]} accessibilityLabel={t("mobile.ui.loading", "Loading…")}>
        <Skeleton width={120} height={14} />
        <Skeleton height={40} rounded={10} />
        <Skeleton height={40} rounded={10} />
      </View>
    );
  }

  const c = q.data;
  const lessons = lessonCountOf(c);
  const hasModules = c.modules.length > 0;
  if (!hasModules && lessons === 0 && (!c.canManage || c.course.pacing !== "SELF_PACED")) return null;
  const minutes = [...c.modules.flatMap((m) => m.lessons), ...c.loose.lessons].reduce((n, l) => n + (l.durationMin ?? 0), 0);
  const meta = [
    c.course.pacing === "SELF_PACED" ? t("mobile.edu.pacing.selfPaced", "At your own pace") : null,
    t.plural("mobile.edu.curriculum.lessonCount", lessons, { one: "{count} lesson", other: "{count} lessons" }),
    minutes ? durationLabel(t, minutes) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const open = (l: Ed.CurriculumLesson) => (c.canOpen ? () => curriculumRoutes.lesson(item.slug, l.id, c.learnerKey) : undefined);
  const openClass = (s: Ed.CurriculumClass) => (c.canOpen && s.status !== "CANCELLED" ? () => router.push({ pathname: "/education/classes/[slug]/[sessionId]", params: { slug: item.slug, sessionId: s.id } } as Href) : undefined);

  return (
    <View style={{ gap: spacing.md }}>
      <GroupHeading label={t("mobile.edu.curriculum.title", "Curriculum")} />
      <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {meta}
        </AppText>
        {c.learners.length > 1 ? (
          <View style={{ gap: spacing.xs + 2 }}>
            <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
              {t("mobile.edu.curriculum.whose", "Showing progress for")}
            </AppText>
            <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {c.learners.map((l) => (
                <Chip key={l.key} label={l.name} active={c.learnerKey === l.key} onPress={() => setLearner(l.key)} />
              ))}
            </View>
          </View>
        ) : null}
        {c.progress && c.progress.total > 0 ? <CurriculumProgressBar progress={c.progress} /> : null}
        {lessons === 0 && !hasModules ? (
          <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
            {t("mobile.edu.curriculum.emptyTeacher", "No lessons yet. Add them from Manage course.")}
          </AppText>
        ) : null}
        {c.role === "visitor" && lessons > 0 ? (
          <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
            {t("mobile.edu.curriculum.enrolToOpen", "Enrol to open the lessons.")}
          </AppText>
        ) : null}
      </View>

      {c.modules.map((m, i) => (
        <View key={m.id} style={[card, { paddingHorizontal: spacing.md + 2, paddingTop: spacing.md, paddingBottom: spacing.xs }]}>
          <View style={{ gap: 2, paddingBottom: spacing.xs }} accessible accessibilityRole="header">
            <AppText tone="subtle" style={{ fontSize: 11.5, lineHeight: 15, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" }}>
              {t("mobile.edu.curriculum.moduleN", "Module {n}", { n: t.number(i + 1) })}
            </AppText>
            <AppText style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "700" }}>{m.title}</AppText>
            {m.summary ? (
              <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
                {m.summary}
              </AppText>
            ) : null}
          </View>
          {m.lessons.map((l, j) => (
            <LessonLine key={l.id} lesson={l} onPress={open(l)} divider={j < m.lessons.length - 1 || m.classes.length > 0} />
          ))}
          {m.classes.map((s, j) => (
            <ClassLine key={s.id} session={s} onPress={openClass(s)} divider={j < m.classes.length - 1} />
          ))}
          {!m.lessons.length && !m.classes.length ? (
            <AppText tone="subtle" style={{ fontSize: 12.5, lineHeight: 17, paddingVertical: spacing.sm }}>
              {t("mobile.edu.curriculum.moduleEmpty", "Nothing in this module yet.")}
            </AppText>
          ) : null}
        </View>
      ))}

      {c.loose.lessons.length ? (
        <View style={[card, { paddingHorizontal: spacing.md + 2, paddingTop: hasModules ? spacing.md : 0, paddingBottom: spacing.xs }]}>
          {hasModules ? (
            <AppText accessibilityRole="header" style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "700", paddingBottom: spacing.xs }}>
              {t("mobile.edu.curriculum.otherLessons", "Other lessons")}
            </AppText>
          ) : null}
          {c.loose.lessons.map((l, j) => (
            <LessonLine key={l.id} lesson={l} onPress={open(l)} divider={j < c.loose.lessons.length - 1} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function LessonLine({ lesson: l, onPress, divider }: { lesson: Ed.CurriculumLesson; onPress?: () => void; divider: boolean }) {
  const { colors, spacing, scheme } = useTheme();
  const t = useT();
  const video = l.material?.kind === "VIDEO";
  const meta = [video ? t("mobile.edu.curriculum.video", "Video") : l.material ? t("mobile.edu.curriculum.withMaterial", "With material") : null, l.durationMin ? durationLabel(t, l.durationMin) : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "link" : undefined}
      accessibilityLabel={[l.title, meta, l.done === null ? null : l.done ? t("mobile.edu.curriculum.doneA11y", "Done") : t("mobile.edu.curriculum.notDoneA11y", "Not done yet")].filter(Boolean).join(", ")}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        paddingVertical: spacing.md - 2,
        opacity: pressed ? 0.7 : 1,
        borderBottomWidth: divider ? 1 : 0,
        borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
      })}
    >
      {l.done !== null ? <LessonTick done={l.done} /> : <Icon name={video ? "play-circle-outline" : "menu-book"} size={20} color={colors.textMuted} />}
      <View style={{ flex: 1, gap: 2 }}>
        <AppText style={{ fontSize: 14.5, lineHeight: 20, fontWeight: "600" }} numberOfLines={3}>
          {l.title}
        </AppText>
        {meta ? (
          <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }} numberOfLines={1}>
            {meta}
          </AppText>
        ) : null}
      </View>
      {onPress ? <Icon name="chevron-right" size={18} color={colors.textMuted} /> : null}
    </Pressable>
  );
}

function ClassLine({ session: s, onPress, divider }: { session: Ed.CurriculumClass; onPress?: () => void; divider: boolean }) {
  const { colors, spacing, scheme } = useTheme();
  const t = useT();
  const when = `${classDay(t, s.startsAt)} · ${durationLabel(t, s.durationMin)}`;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "link" : undefined}
      accessibilityLabel={[t("mobile.edu.curriculum.classA11y", "Class: {title}", { title: s.title }), when].join(", ")}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        paddingVertical: spacing.md - 2,
        opacity: pressed ? 0.7 : 1,
        borderBottomWidth: divider ? 1 : 0,
        borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
      })}
    >
      {s.attended !== null ? <LessonTick done={s.attended} /> : <Icon name="event" size={20} color={colors.textMuted} />}
      <View style={{ flex: 1, gap: 2 }}>
        <AppText style={{ fontSize: 14.5, lineHeight: 20, fontWeight: "600" }} numberOfLines={2}>
          {s.title}
        </AppText>
        <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }} numberOfLines={1}>
          {when}
        </AppText>
      </View>
      {s.status === "CANCELLED" ? <StatusPill label={t("mobile.edu.curriculum.cancelled", "Cancelled")} color={statusColors.neutral} /> : null}
    </Pressable>
  );
}

/* ── the manage page ───────────────────────────────────────── */

/** "Curriculum" → the editor (modules and lessons). */
export function CurriculumLink({ item }: { item: Ed.CourseDetail }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const q = useCurriculum(item.id);
  if (!item.me.canEdit) return null;
  const lessons = q.data ? lessonCountOf(q.data) : null;
  const modules = q.data?.modules.length ?? 0;
  const subtitle =
    lessons === null
      ? t("mobile.edu.curriculum.rowHint", "Modules and lessons your students work through")
      : lessons || modules
        ? [
            modules ? t.plural("mobile.edu.curriculum.moduleCount", modules, { one: "{count} module", other: "{count} modules" }) : null,
            t.plural("mobile.edu.curriculum.lessonCount", lessons, { one: "{count} lesson", other: "{count} lessons" }),
          ]
            .filter(Boolean)
            .join(" · ")
        : item.pacing === "SELF_PACED"
          ? t("mobile.edu.curriculum.rowNeedLesson", "Add at least one lesson before sending it for review")
          : t("mobile.edu.curriculum.rowHint", "Modules and lessons your students work through");
  return (
    <View style={{ ...card, paddingHorizontal: spacing.md + 2 }}>
      <ListRow icon="menu-book" title={t("mobile.edu.curriculum.rowTitle", "Curriculum")} subtitle={subtitle} onPress={() => curriculumRoutes.editor(item.id)} />
    </View>
  );
}
