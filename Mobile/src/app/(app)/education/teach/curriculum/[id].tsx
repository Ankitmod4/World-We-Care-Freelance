/**
 * The teacher's curriculum editor (worldwecare.com/src/lib/course-curriculum.ts):
 *   GET    /api/user/education/courses/[id]/curriculum                → CurriculumResponse
 *   POST   …/curriculum/modules · PATCH/DELETE …/modules/[moduleId]   → { curriculum }
 *   POST   …/curriculum/lessons · PATCH/DELETE …/lessons/[lessonId]   → { curriculum }
 *   PUT    …/curriculum { modules } | { moduleId, lessons }           → { curriculum }
 *   PATCH  …/curriculum/classes/[sessionId] { moduleId }              → { curriculum }
 *
 * Modules in order, each with its lessons and classes. Move modules and
 * lessons up and down with the arrows; change or remove them with the
 * buttons. A lesson has a title, its text, an optional piece of the course's
 * learning material (a lesson video, a file or a link; upload videos on the
 * materials page) and how many minutes it takes. Classes go into a module
 * with "Move to…". Removing a module keeps its lessons and classes (they
 * move to "Other lessons"); removing a lesson removes learners' ticks for it.
 */
import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { CavalryNotice } from "@/features/cavalry";
import { classDay, curriculumApi, eduRoutes, useCurriculum, useCurriculumAction, useLesson, useMaterials } from "@/features/education";
import { errorMessage, isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useTheme } from "@/theme";
import { AppText, Button, EmptyState, ErrorView, GroupHeading, Icon, LoadingView, Page, SelectField, Skeleton, TextField, toast, useCardLook, type IconName } from "@/ui";
import type { Education as Ed } from "@/types/api-types";

/** Which form is open. A new lesson opens at the top, or inside the module it was added from (`inModule`). */
type Form = null | { kind: "module"; editing?: Ed.CurriculumModule } | { kind: "lesson"; editing?: Ed.CurriculumLesson; moduleId: string | null; inModule?: boolean };
/** Sends one change; `done` is the toast, `after` runs once it's saved (forms close then, so nothing typed is lost on an error). */
type Run = (f: () => Promise<Ed.CurriculumMutationResponse>, opts?: { done?: string; after?: () => void }) => void;

const NO_MODULE = "__none__";

export default function CurriculumEditorScreen() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  const q = useCurriculum(id);
  const title = t("mobile.edu.curriculum.title", "Curriculum");
  const goBack = () => (router.canGoBack() ? router.back() : id ? router.replace({ pathname: "/education/teach/[id]", params: { id } } as Href) : router.replace("/education/teach" as Href));

  if (!q.data || !q.data.canManage) {
    const missing = !id || (isApiError(q.error) && q.error.status === 404);
    return (
      <Page area="library" title={title} back onBack={goBack}>
        {q.data || missing ? (
          <EmptyState
            emoji="🔒"
            title={t("mobile.edu.curriculum.notYoursTitle", "Only the teacher can change this")}
            message={t("mobile.edu.curriculum.notYours", "The curriculum is set by the course's teacher.")}
            actionLabel={t("mobile.edu.back", "Go back")}
            onAction={goBack}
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
      <Editor id={id} data={q.data} />
    </Page>
  );
}

function Editor({ id, data }: { id: string; data: Ed.CurriculumResponse }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const [form, setForm] = useState<Form>(null);
  const action = useCurriculumAction(id, (f: () => Promise<Ed.CurriculumMutationResponse>) => f());
  const busy = action.isPending;
  const run: Run = (f, opts) =>
    action.mutate(f, {
      onSuccess: () => {
        if (opts?.done) toast(opts.done, "success");
        opts?.after?.();
      },
      onError: (err) => toast(errorMessage(err), "error"),
    });

  const lessons = data.modules.reduce((n, m) => n + m.lessons.length, 0) + data.loose.lessons.length;
  const lockedOut = form !== null || busy;
  const moveModule = (i: number, by: -1 | 1) => {
    const ids = data.modules.map((m) => m.id);
    const j = i + by;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    run(() => curriculumApi.order(id, { modules: ids }));
  };
  const removeModule = async (m: Ed.CurriculumModule) => {
    const ok = await confirmAction({
      title: t("mobile.edu.curriculum.removeModuleTitle", "Remove “{title}”?", { title: m.title }),
      message: t("mobile.edu.curriculum.removeModule", "Its lessons and classes stay in the course, under Other lessons."),
      confirmText: t("mobile.edu.curriculum.remove", "Remove"),
      destructive: true,
    });
    if (ok) run(() => curriculumApi.removeModule(id, m.id), { done: t("mobile.edu.curriculum.moduleRemoved", "Module removed.") });
  };

  return (
    <>
      <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
        <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
          {data.course.pacing === "SELF_PACED"
            ? t("mobile.edu.curriculum.introSelfPaced", "Students work through these lessons at their own pace. Send it for review once there's at least one lesson.")
            : t("mobile.edu.curriculum.introScheduled", "Group your classes into modules and add lessons students can work through between them.")}
        </AppText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          <Button
            title={t("mobile.edu.curriculum.addModule", "Add a module")}
            icon="add"
            variant="secondary"
            size="sm"
            disabled={lockedOut || data.modules.length >= data.limits.modulesMax}
            onPress={() => setForm({ kind: "module" })}
          />
          <Button
            title={t("mobile.edu.curriculum.addLesson", "Add a lesson")}
            icon="add"
            variant="secondary"
            size="sm"
            disabled={lockedOut || lessons >= data.limits.lessonsMax}
            onPress={() => setForm({ kind: "lesson", moduleId: data.modules[data.modules.length - 1]?.id ?? null })}
          />
          <Button title={t("mobile.edu.curriculum.materials", "Learning material")} icon="folder-open" variant="ghost" size="sm" onPress={() => eduRoutes.materials(data.course.slug)} />
        </View>
      </View>

      {form?.kind === "module" && !form.editing ? <ModuleForm id={id} data={data} run={run} busy={busy} onDone={() => setForm(null)} /> : null}
      {form?.kind === "lesson" && !form.editing && !form.inModule ? <LessonForm id={id} data={data} moduleId={form.moduleId} run={run} busy={busy} onDone={() => setForm(null)} /> : null}

      {!data.modules.length && !lessons ? (
        <EmptyState
          emoji="📚"
          title={t("mobile.edu.curriculum.emptyTitle", "No modules or lessons yet")}
          message={t("mobile.edu.curriculum.empty", "Start with a module (like “Week 1”), then add lessons to it. A lesson can carry a video you upload on the materials page.")}
        />
      ) : null}

      {data.modules.map((m, i) =>
        form?.kind === "module" && form.editing?.id === m.id ? (
          <ModuleForm key={m.id} id={id} data={data} editing={m} run={run} busy={busy} onDone={() => setForm(null)} />
        ) : (
          <View key={m.id} style={[card, { padding: spacing.md + 2, gap: spacing.sm }]}>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.xs }}>
              <View style={{ flex: 1, gap: 2 }} accessible accessibilityRole="header">
                <AppText tone="subtle" style={{ fontSize: 11.5, lineHeight: 15, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" }}>
                  {t("mobile.edu.curriculum.moduleN", "Module {n}", { n: t.number(i + 1) })}
                </AppText>
                <AppText style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "700" }}>{m.title}</AppText>
                {m.summary ? (
                  <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }} numberOfLines={4}>
                    {m.summary}
                  </AppText>
                ) : null}
              </View>
              <Tool icon="arrow-upward" label={t("mobile.edu.curriculum.moveUpA11y", "Move {title} up", { title: m.title })} disabled={lockedOut || i === 0} onPress={() => moveModule(i, -1)} />
              <Tool icon="arrow-downward" label={t("mobile.edu.curriculum.moveDownA11y", "Move {title} down", { title: m.title })} disabled={lockedOut || i === data.modules.length - 1} onPress={() => moveModule(i, 1)} />
              <Tool icon="edit" label={t("mobile.edu.curriculum.editA11y", "Change {title}", { title: m.title })} disabled={lockedOut} onPress={() => setForm({ kind: "module", editing: m })} />
              <Tool icon="delete-outline" label={t("mobile.edu.curriculum.removeA11y", "Remove {title}", { title: m.title })} disabled={lockedOut} onPress={() => void removeModule(m)} />
            </View>
            <LessonList id={id} data={data} moduleId={m.id} lessons={m.lessons} form={form} setForm={setForm} run={run} busy={busy} />
            <ClassList id={id} data={data} classes={m.classes} run={run} disabled={lockedOut} />
            {form?.kind === "lesson" && !form.editing && form.inModule && form.moduleId === m.id ? (
              <LessonForm id={id} data={data} moduleId={m.id} run={run} busy={busy} onDone={() => setForm(null)} />
            ) : (
              <Button
                title={t("mobile.edu.curriculum.addLessonHere", "Add a lesson here")}
                icon="add"
                variant="ghost"
                size="sm"
                style={{ alignSelf: "flex-start" }}
                disabled={lockedOut || lessons >= data.limits.lessonsMax}
                onPress={() => setForm({ kind: "lesson", moduleId: m.id, inModule: true })}
              />
            )}
          </View>
        ),
      )}

      {data.loose.lessons.length || (data.modules.length && data.loose.classes.length) ? (
        <View style={{ gap: spacing.md }}>
          <GroupHeading label={data.modules.length ? t("mobile.edu.curriculum.otherLessons", "Other lessons") : t("mobile.edu.curriculum.lessons", "Lessons")} />
          <View style={[card, { padding: spacing.md + 2, gap: spacing.sm }]}>
            <LessonList id={id} data={data} moduleId={null} lessons={data.loose.lessons} form={form} setForm={setForm} run={run} busy={busy} />
            {data.modules.length ? <ClassList id={id} data={data} classes={data.loose.classes} run={run} disabled={lockedOut} loose /> : null}
          </View>
        </View>
      ) : null}
    </>
  );
}

/** A small icon button (move, change, remove). */
function Tool({ icon, label, onPress, disabled }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      hitSlop={6}
      style={({ pressed }) => ({ padding: 6, opacity: disabled ? 0.35 : pressed ? 0.6 : 1 })}
    >
      <Icon name={icon} size={19} color={colors.textMuted} />
    </Pressable>
  );
}

function LessonList({
  id,
  data,
  moduleId,
  lessons,
  form,
  setForm,
  run,
  busy,
}: {
  id: string;
  data: Ed.CurriculumResponse;
  moduleId: string | null;
  lessons: Ed.CurriculumLesson[];
  form: Form;
  setForm: (f: Form) => void;
  run: Run;
  busy: boolean;
}) {
  const { colors, spacing, scheme } = useTheme();
  const t = useT();
  const lockedOut = form !== null || busy;
  const move = (i: number, by: -1 | 1) => {
    const ids = lessons.map((l) => l.id);
    const j = i + by;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    run(() => curriculumApi.order(id, { moduleId, lessons: ids }));
  };
  const remove = async (l: Ed.CurriculumLesson) => {
    const ok = await confirmAction({
      title: t("mobile.edu.curriculum.removeLessonTitle", "Remove “{title}”?", { title: l.title }),
      message: t("mobile.edu.curriculum.removeLesson", "Students' ticks for it go too. Its learning material stays on the materials page."),
      confirmText: t("mobile.edu.curriculum.remove", "Remove"),
      destructive: true,
    });
    if (ok) run(() => curriculumApi.removeLesson(id, l.id), { done: t("mobile.edu.curriculum.lessonRemoved", "Lesson removed.") });
  };

  return (
    <>
      {lessons.map((l, i) =>
        form?.kind === "lesson" && form.editing?.id === l.id ? (
          <LessonForm key={l.id} id={id} data={data} moduleId={moduleId} editing={l} run={run} busy={busy} onDone={() => setForm(null)} />
        ) : (
          <View
            key={l.id}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.xs,
              paddingVertical: spacing.sm,
              borderTopWidth: 1,
              borderTopColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
            }}
          >
            <Icon name={l.material?.kind === "VIDEO" ? "play-circle-outline" : "menu-book"} size={19} color={colors.textMuted} />
            <View style={{ flex: 1, gap: 1, paddingLeft: spacing.xs }}>
              <AppText style={{ fontSize: 14.5, lineHeight: 20, fontWeight: "600" }} numberOfLines={3}>
                {l.title}
              </AppText>
              <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }} numberOfLines={1}>
                {[l.material ? l.material.title : null, l.durationMin ? t("mobile.edu.curriculum.minutes", "{n} min", { n: t.number(l.durationMin) }) : null].filter(Boolean).join(" · ") ||
                  t("mobile.edu.curriculum.textOnly", "Text")}
              </AppText>
            </View>
            <Tool icon="arrow-upward" label={t("mobile.edu.curriculum.moveUpA11y", "Move {title} up", { title: l.title })} disabled={lockedOut || i === 0} onPress={() => move(i, -1)} />
            <Tool icon="arrow-downward" label={t("mobile.edu.curriculum.moveDownA11y", "Move {title} down", { title: l.title })} disabled={lockedOut || i === lessons.length - 1} onPress={() => move(i, 1)} />
            <Tool icon="edit" label={t("mobile.edu.curriculum.editA11y", "Change {title}", { title: l.title })} disabled={lockedOut} onPress={() => setForm({ kind: "lesson", editing: l, moduleId })} />
            <Tool icon="delete-outline" label={t("mobile.edu.curriculum.removeA11y", "Remove {title}", { title: l.title })} disabled={lockedOut} onPress={() => void remove(l)} />
          </View>
        ),
      )}
    </>
  );
}

/** Classes in a module (or in none), each with "Move to…". */
function ClassList({ id, data, classes, run, disabled, loose }: { id: string; data: Ed.CurriculumResponse; classes: Ed.CurriculumClass[]; run: Run; disabled: boolean; loose?: boolean }) {
  const { colors, spacing, scheme } = useTheme();
  const t = useT();
  if (!classes.length) return null;
  const options = [
    ...data.modules.map((m, i) => ({ value: m.id, label: t("mobile.edu.curriculum.moduleOption", "Module {n}: {title}", { n: t.number(i + 1), title: m.title }) })),
    { value: NO_MODULE, label: t("mobile.edu.curriculum.noModule", "No module") },
  ];
  return (
    <>
      {loose ? (
        <AppText tone="subtle" style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", paddingTop: spacing.sm }}>
          {t("mobile.edu.curriculum.looseClasses", "Classes not in a module")}
        </AppText>
      ) : null}
      {classes.map((s) => (
        <View
          key={s.id}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.sm,
            paddingVertical: spacing.sm,
            borderTopWidth: 1,
            borderTopColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
          }}
        >
          <Icon name="event" size={19} color={colors.textMuted} />
          <View style={{ flex: 1, gap: 1 }}>
            <AppText style={{ fontSize: 14.5, lineHeight: 20, fontWeight: "600" }} numberOfLines={2}>
              {s.title}
            </AppText>
            <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }} numberOfLines={1}>
              {classDay(t, s.startsAt)}
            </AppText>
          </View>
          <SelectField<string>
            label={t("mobile.edu.curriculum.moveClass", "Move {title} to", { title: s.title })}
            value={s.moduleId ?? NO_MODULE}
            options={options}
            disabled={disabled}
            onChange={(v) => {
              const to = v === NO_MODULE ? null : v;
              if (to !== s.moduleId) run(() => curriculumApi.classModule(id, s.id, to), { done: t("mobile.edu.curriculum.classMoved", "Class moved.") });
            }}
            trigger={(open) => <Button title={t("mobile.edu.curriculum.moveTo", "Move to…")} variant="ghost" size="xs" disabled={disabled} onPress={open} />}
          />
        </View>
      ))}
    </>
  );
}

/* ── forms ─────────────────────────────────────────────────── */

function FormCard({ title, children }: { title: string; children: ReactNode }) {
  const { spacing, gold } = useTheme();
  const card = useCardLook();
  return (
    <View style={[card, { padding: spacing.lg - 2, gap: spacing.md, borderWidth: 1, borderColor: gold }]}>
      <AppText accessibilityRole="header" style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "700" }}>
        {title}
      </AppText>
      {children}
    </View>
  );
}

function FormButtons({ saveLabel, busy, blocker, onSave, onCancel }: { saveLabel: string; busy: boolean; blocker: string | null; onSave: () => void; onCancel: () => void }) {
  const { spacing } = useTheme();
  const t = useT();
  return (
    <View style={{ gap: spacing.sm }}>
      {blocker ? (
        <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
          {blocker}
        </AppText>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <Button title={saveLabel} size="sm" loading={busy} loadingTitle={t("mobile.edu.saving", "Saving…")} disabled={!!blocker} onPress={onSave} />
        <Button title={t("mobile.common.cancel", "Cancel")} variant="ghost" size="sm" disabled={busy} onPress={onCancel} />
      </View>
    </View>
  );
}

function ModuleForm({ id, data, editing, run, busy, onDone }: { id: string; data: Ed.CurriculumResponse; editing?: Ed.CurriculumModule; run: Run; busy: boolean; onDone: () => void }) {
  const t = useT();
  const L = data.limits;
  const [title, setTitle] = useState(editing?.title ?? "");
  const [summary, setSummary] = useState(editing?.summary ?? "");
  const tTitle = title.trim();
  const blocker =
    tTitle.length < L.titleMin
      ? t("mobile.edu.curriculum.needTitle", "Give it a title (at least {min} characters).", { min: t.number(L.titleMin) })
      : editing && tTitle === editing.title && summary.trim() === (editing.summary ?? "")
        ? t("mobile.edu.noChanges", "Nothing has changed yet.")
        : null;
  const save = () => {
    if (blocker) return;
    const body = { title: tTitle, summary: summary.trim() || null };
    run(
      () => (editing ? curriculumApi.updateModule(id, editing.id, body) : curriculumApi.addModule(id, body)),
      { done: editing ? t("mobile.edu.curriculum.saved", "Saved.") : t("mobile.edu.curriculum.moduleAdded", "Module added."), after: onDone },
    );
  };
  return (
    <FormCard title={editing ? t("mobile.edu.curriculum.editModule", "Change module") : t("mobile.edu.curriculum.newModule", "New module")}>
      <TextField
        label={t("mobile.edu.curriculum.moduleTitle", "Module title")}
        value={title}
        onChangeText={(v) => setTitle(v.slice(0, L.titleMax))}
        maxLength={L.titleMax}
        placeholder={t("mobile.edu.curriculum.moduleTitlePlaceholder", "e.g. Week 1: Getting started")}
      />
      <TextField
        label={t("mobile.edu.curriculum.moduleSummary", "What it covers (optional)")}
        value={summary}
        onChangeText={(v) => setSummary(v.slice(0, L.summaryMax))}
        multiline
        style={{ minHeight: 80 }}
      />
      <FormButtons saveLabel={editing ? t("mobile.edu.save", "Save changes") : t("mobile.edu.curriculum.addModule", "Add a module")} busy={busy} blocker={blocker} onSave={save} onCancel={onDone} />
    </FormCard>
  );
}

function LessonForm({
  id,
  data,
  moduleId,
  editing,
  run,
  busy,
  onDone,
}: {
  id: string;
  data: Ed.CurriculumResponse;
  moduleId: string | null;
  editing?: Ed.CurriculumLesson;
  run: Run;
  busy: boolean;
  onDone: () => void;
}) {
  const { spacing } = useTheme();
  const t = useT();
  // Editing: the lesson's text comes from the lesson itself.
  const detail = useLesson(editing ? id : "", editing?.id ?? "");
  const ready = !editing || (detail.data?.lesson.id === editing.id && !detail.isPlaceholderData);
  const title = editing ? t("mobile.edu.curriculum.editLesson", "Change lesson") : t("mobile.edu.curriculum.newLesson", "New lesson");

  if (!ready) {
    return (
      <FormCard title={title}>
        {detail.isError ? (
          <ErrorView error={detail.error} onRetry={() => void detail.refetch()} />
        ) : (
          <View style={{ gap: spacing.md }}>
            <Skeleton height={52} rounded={12} />
            <Skeleton height={120} rounded={12} />
          </View>
        )}
      </FormCard>
    );
  }
  return <LessonFields id={id} data={data} moduleId={moduleId} editing={editing} body={detail.data?.lesson.body ?? null} title={title} run={run} busy={busy} onDone={onDone} />;
}

function LessonFields({
  id,
  data,
  moduleId,
  editing,
  body: savedBody,
  title: heading,
  run,
  busy,
  onDone,
}: {
  id: string;
  data: Ed.CurriculumResponse;
  moduleId: string | null;
  editing?: Ed.CurriculumLesson;
  body: string | null;
  title: string;
  run: Run;
  busy: boolean;
  onDone: () => void;
}) {
  const t = useT();
  const L = data.limits;
  const materials = useMaterials(id);
  const [title, setTitle] = useState(editing?.title ?? "");
  const [body, setBody] = useState(savedBody ?? "");
  const [mod, setMod] = useState<string>(moduleId ?? NO_MODULE);
  const [materialId, setMaterialId] = useState(editing?.material?.id ?? "");
  const [minutesText, setMinutesText] = useState(editing?.durationMin ? String(editing.durationMin) : "");

  const tTitle = title.trim();
  const minutes = minutesText ? Number(minutesText) : null;
  const minutesBad = minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > L.minutesMax);
  const next = {
    title: tTitle,
    body: body.trim() || null,
    moduleId: mod === NO_MODULE ? null : mod,
    materialId: materialId || null,
    durationMin: minutes,
  };
  const patch: Partial<Ed.LessonInput> = editing
    ? {
        ...(tTitle !== editing.title ? { title: tTitle } : {}),
        ...(next.body !== (savedBody ?? null) ? { body: next.body } : {}),
        ...(next.moduleId !== moduleId ? { moduleId: next.moduleId } : {}),
        ...(next.materialId !== (editing.material?.id ?? null) ? { materialId: next.materialId } : {}),
        ...(next.durationMin !== (editing.durationMin ?? null) ? { durationMin: next.durationMin } : {}),
      }
    : next;
  const blocker =
    tTitle.length < L.titleMin
      ? t("mobile.edu.curriculum.needTitle", "Give it a title (at least {min} characters).", { min: t.number(L.titleMin) })
      : minutesBad
        ? t("mobile.edu.curriculum.needMinutes", "Minutes must be a whole number from 1 to {max}, or empty.", { max: t.number(L.minutesMax) })
        : editing && !Object.keys(patch).length
          ? t("mobile.edu.noChanges", "Nothing has changed yet.")
          : null;

  const save = () => {
    if (blocker) return;
    run(
      () => (editing ? curriculumApi.updateLesson(id, editing.id, patch) : curriculumApi.addLesson(id, next)),
      { done: editing ? t("mobile.edu.curriculum.saved", "Saved.") : t("mobile.edu.curriculum.lessonAdded", "Lesson added."), after: onDone },
    );
  };

  const items = materials.data?.items ?? [];
  const converting = items.find((m) => m.id === materialId)?.video;
  return (
    <FormCard title={heading}>
      <TextField
        label={t("mobile.edu.curriculum.lessonTitle", "Lesson title")}
        value={title}
        onChangeText={(v) => setTitle(v.slice(0, L.titleMax))}
        maxLength={L.titleMax}
        placeholder={t("mobile.edu.curriculum.lessonTitlePlaceholder", "e.g. Saying hello")}
      />
      <TextField
        label={t("mobile.edu.curriculum.lessonBody", "Lesson text (optional)")}
        value={body}
        onChangeText={(v) => setBody(v.slice(0, L.bodyMax))}
        multiline
        style={{ minHeight: 140 }}
        hint={`${t.number(body.length)} / ${t.number(L.bodyMax)}`}
      />
      {data.modules.length ? (
        <SelectField<string>
          label={t("mobile.edu.curriculum.lessonModule", "Module")}
          value={mod}
          options={[
            ...data.modules.map((m, i) => ({ value: m.id, label: t("mobile.edu.curriculum.moduleOption", "Module {n}: {title}", { n: t.number(i + 1), title: m.title }) })),
            { value: NO_MODULE, label: t("mobile.edu.curriculum.noModule", "No module") },
          ]}
          onChange={setMod}
        />
      ) : null}
      <SelectField<string>
        label={t("mobile.edu.curriculum.lessonMaterial", "Video or material (optional)")}
        value={materialId}
        options={items.map((m) => ({
          value: m.id,
          label: m.kind === "VIDEO" ? t("mobile.edu.curriculum.videoOption", "{title} (video)", { title: m.title }) : m.title,
        }))}
        onChange={setMaterialId}
        onClear={() => setMaterialId("")}
        clearLabel={t("mobile.edu.curriculum.noMaterial", "None")}
        hint={
          items.length
            ? t("mobile.edu.curriculum.materialHint", "Upload lesson videos and files on the materials page first.")
            : t("mobile.edu.curriculum.noMaterials", "Nothing on the materials page yet. Upload a lesson video or file there, then pick it here.")
        }
      />
      {converting && converting.status !== "READY" ? (
        <CavalryNotice tone={converting.status === "FAILED" ? "danger" : "neutral"} icon="info-outline" title={converting.status === "FAILED" ? t("mobile.edu.curriculum.videoFailed", "This video failed to convert") : t("mobile.edu.curriculum.videoPreparing", "This video is still being prepared")}>
          {converting.error ?? converting.message}
        </CavalryNotice>
      ) : null}
      <TextField
        label={t("mobile.edu.curriculum.lessonMinutes", "Minutes (optional)")}
        value={minutesText}
        onChangeText={(v) => setMinutesText(v.replace(/[^0-9]/g, "").slice(0, 3))}
        keyboardType="number-pad"
        error={minutesBad ? t("mobile.edu.curriculum.needMinutes", "Minutes must be a whole number from 1 to {max}, or empty.", { max: t.number(L.minutesMax) }) : undefined}
      />
      <FormButtons saveLabel={editing ? t("mobile.edu.save", "Save changes") : t("mobile.edu.curriculum.addLesson", "Add a lesson")} busy={busy} blocker={blocker} onSave={save} onCancel={onDone} />
    </FormCard>
  );
}
