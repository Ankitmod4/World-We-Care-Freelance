/**
 * A course's learning material: GET /api/user/education/courses/[slugOrId]/materials
 * → { course, canManage, limits, items }. Only the teacher and enrolled
 * learners (or their parent) get in; anyone else gets a 403 and a note.
 *
 * Material for a class sits under that class (title and date, in class
 * order); the rest is "General". Tap a piece to open it in the browser: a
 * link as it is, a file through a five-minute link (PDFs and photos show,
 * Office files download).
 *
 * The teacher (`canManage`) adds a file (PDF, photo, Word, PowerPoint,
 * Excel), a photo from the library or a link, with a title, a note and
 * optionally the class it is for (the classes come from the course), and
 * changes or removes each piece. "N of 50 used" shows the room left.
 */
import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams, type Href } from "expo-router";
import {
  LessonVideoUpload,
  MaterialForm,
  MaterialRow,
  classDay,
  openMaterial,
  pickMaterialFile,
  pickMaterialPhoto,
  useCourse,
  useMaterials,
  useRemoveMaterial,
  type PickedMaterialFile,
} from "@/features/education";
import { errorMessage, isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useTheme } from "@/theme";
import { AppText, Button, EmptyState, ErrorView, GroupHeading, Icon, LoadingView, Page, toast, useCardLook } from "@/ui";
import type { Education as Ed } from "@/types/api-types";

/** Which form is open: none, adding a picked file, adding a link, or changing a piece. */
type FormState = null | { kind: "file"; file: PickedMaterialFile; from: "file" | "photo" } | { kind: "link" } | { kind: "edit"; item: Ed.Material };

export default function MaterialsScreen() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const t = useT();
  const q = useMaterials(slug);
  const title = t("mobile.edu.materials.title", "Learning material");
  const goBack = () => (router.canGoBack() ? router.back() : slug ? router.replace({ pathname: "/education/courses/[slug]", params: { slug } } as Href) : router.replace("/education" as Href));

  if (!q.data) {
    const forbidden = isApiError(q.error) && q.error.status === 403;
    const missing = !slug || (isApiError(q.error) && q.error.status === 404);
    return (
      <Page area="library" title={title} back onBack={goBack}>
        {forbidden ? (
          <EmptyState
            emoji="🔒"
            title={t("mobile.edu.materials.forbiddenTitle", "Not open to you")}
            message={t("mobile.edu.materials.forbidden", "Learning material is for the course's teacher and enrolled students.")}
            actionLabel={t("mobile.edu.openCourse", "Open the course")}
            onAction={() => router.replace({ pathname: "/education/courses/[slug]", params: { slug } } as Href)}
          />
        ) : missing ? (
          <EmptyState
            emoji="🍃"
            title={t("mobile.edu.missingTitle", "This course isn't here")}
            message={t("mobile.edu.missingMessage", "It may have been archived or taken down.")}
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
      <MaterialsBody slug={slug} data={q.data} />
    </Page>
  );
}

function MaterialsBody({ slug, data }: { slug: string; data: Ed.MaterialsResponse }) {
  const [form, setForm] = useState<FormState>(null);
  return (
    <>
      {data.canManage ? <ManageBox slug={slug} data={data} form={form} setForm={setForm} /> : null}
      <MaterialList slug={slug} data={data} form={form} setForm={setForm} />
    </>
  );
}

/** The teacher: room left, add a file, a photo or a link, and the open form. */
function ManageBox({ slug, data, form, setForm }: { slug: string; data: Ed.MaterialsResponse; form: FormState; setForm: (f: FormState) => void }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  // The course's classes, for "Which class is it for?".
  const course = useCourse(slug);
  const sessions = course.data?.sessions ?? [];
  const used = data.items.length;
  const full = used >= data.limits.perCourse;

  const pick = async (from: "file" | "photo") => {
    let file: PickedMaterialFile | null;
    try {
      file = from === "file" ? await pickMaterialFile() : await pickMaterialPhoto();
    } catch {
      toast(t("mobile.edu.materials.pickFailed", "Couldn't open the picker. Try again."), "error");
      return;
    }
    if (file) setForm({ kind: "file", file, from });
  };

  const adding = form && form.kind !== "edit" ? form : null;
  const editing = form?.kind === "edit" ? form.item : undefined;

  return (
    <View style={{ gap: spacing.md }}>
      <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
        <View style={{ gap: 2 }}>
          <AppText accessibilityRole="header" style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "700" }}>
            {t("mobile.edu.materials.addHeading", "Share material with your students")}
          </AppText>
          <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
            {full
              ? t("mobile.edu.materials.full", "{used} of {max} used. Remove a piece to add another.", { used: t.number(used), max: t.number(data.limits.perCourse) })
              : t("mobile.edu.materials.used", "{used} of {max} used · files up to {mb} MB", {
                  used: t.number(used),
                  max: t.number(data.limits.perCourse),
                  mb: t.number(data.limits.fileMaxMb),
                })}
          </AppText>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          <Button
            title={t("mobile.edu.materials.addFile", "Add a file")}
            icon="description"
            variant="secondary"
            size="sm"
            disabled={full || form !== null}
            onPress={() => void pick("file")}
            accessibilityHint={t("mobile.edu.materials.addFileHint", "PDF, Word, PowerPoint, Excel or a photo")}
          />
          <Button title={t("mobile.edu.materials.addPhoto", "Add a photo")} icon="photo-library" variant="secondary" size="sm" disabled={full || form !== null} onPress={() => void pick("photo")} />
          <Button title={t("mobile.edu.materials.addLink", "Add a link")} icon="add-link" variant="secondary" size="sm" disabled={full || form !== null} onPress={() => setForm({ kind: "link" })} />
        </View>
      </View>

      {adding ? (
        <MaterialForm
          key={adding.kind === "file" ? adding.file.uri : "link"}
          courseId={slug}
          limits={data.limits}
          sessions={sessions}
          file={adding.kind === "file" ? adding.file : undefined}
          onPickAgain={adding.kind === "file" ? () => void pick(adding.from) : undefined}
          onDone={() => setForm(null)}
        />
      ) : null}
      {editing ? <MaterialForm key={editing.id} courseId={slug} limits={data.limits} sessions={sessions} editing={editing} onDone={() => setForm(null)} /> : null}
      <LessonVideoUpload courseId={slug} limits={data.limits} sessions={sessions} disabled={full || form !== null} />
    </View>
  );
}

interface ClassGroup {
  session: NonNullable<Ed.Material["session"]>;
  items: Ed.Material[];
}

/** For a class (each class with its date, in class order), then General. */
function MaterialList({ slug, data, form, setForm }: { slug: string; data: Ed.MaterialsResponse; form: FormState; setForm: (f: FormState) => void }) {
  const { colors, spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const remove = useRemoveMaterial(slug);
  const [opening, setOpening] = useState<string | null>(null);

  if (!data.items.length) {
    return (
      <EmptyState
        emoji="📂"
        title={t("mobile.edu.materials.emptyTitle", "No learning material yet")}
        message={
          data.canManage
            ? t("mobile.edu.materials.emptyTeacher", "Add files and links your students can open any time: notes, slides, worksheets, videos.")
            : t("mobile.edu.materials.emptyLearner", "The teacher hasn't shared any material yet. We'll tell you when they do.")
        }
      />
    );
  }

  const groups = new Map<string, ClassGroup>();
  const general: Ed.Material[] = [];
  for (const m of data.items) {
    if (!m.session) {
      general.push(m);
      continue;
    }
    const g = groups.get(m.session.id);
    if (g) g.items.push(m);
    else groups.set(m.session.id, { session: m.session, items: [m] });
  }
  const classes = [...groups.values()].sort((a, b) => a.session.startsAt.localeCompare(b.session.startsAt));
  const forClasses = classes.reduce((n, g) => n + g.items.length, 0);

  const open = async (m: Ed.Material) => {
    if (opening) return;
    setOpening(m.id);
    try {
      await openMaterial(data.course.id, m);
    } catch (err) {
      toast(errorMessage(err, t("mobile.edu.materials.openFailed", "Couldn't open it. Try again.")), "error");
    } finally {
      setOpening(null);
    }
  };

  const drop = async (m: Ed.Material) => {
    const ok = await confirmAction({
      title: t("mobile.edu.materials.removeTitle", "Remove “{title}”?", { title: m.title }),
      message: t("mobile.edu.materials.removeMessage", "Your students won't see it any more. This can't be undone."),
      confirmText: t("mobile.edu.materials.remove", "Remove"),
      destructive: true,
    });
    if (!ok) return;
    if (form?.kind === "edit" && form.item.id === m.id) setForm(null);
    remove.mutate(m.id, {
      onSuccess: () => toast(t("mobile.edu.materials.removed", "Material removed."), "success"),
      onError: (err) => toast(errorMessage(err), "error"),
    });
  };

  const rows = (items: Ed.Material[]) =>
    items.map((m, i) => (
      <MaterialRow
        key={m.id}
        item={m}
        divider={i < items.length - 1}
        opening={opening === m.id}
        onOpen={() => void open(m)}
        onEdit={data.canManage ? () => setForm({ kind: "edit", item: m }) : undefined}
        onRemove={data.canManage ? () => void drop(m) : undefined}
        actionsDisabled={form !== null || remove.isPending}
      />
    ));

  return (
    <>
      {classes.length ? (
        <View style={{ gap: spacing.md }}>
          <GroupHeading label={t("mobile.edu.materials.forAClass", "For a class")} count={forClasses} />
          {classes.map((g) => (
            <View key={g.session.id} style={[card, { paddingHorizontal: spacing.md + 2, paddingTop: spacing.md }]}>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}
                accessible
                accessibilityRole="header"
                accessibilityLabel={t("mobile.edu.materials.classA11y", "Class: {title}, {when}", { title: g.session.title, when: classDay(t, g.session.startsAt) })}
              >
                <Icon name="event" size={18} color={colors.textMuted} />
                <View style={{ flex: 1 }}>
                  <AppText style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "700" }} numberOfLines={2}>
                    {g.session.title}
                  </AppText>
                  <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
                    {classDay(t, g.session.startsAt)}
                  </AppText>
                </View>
              </View>
              {rows(g.items)}
            </View>
          ))}
        </View>
      ) : null}

      {general.length ? (
        <View style={{ gap: spacing.md }}>
          <GroupHeading label={t("mobile.edu.materials.general", "General")} count={general.length} />
          <View style={[card, { paddingHorizontal: spacing.md + 2 }]}>{rows(general)}</View>
        </View>
      ) : null}
    </>
  );
}
