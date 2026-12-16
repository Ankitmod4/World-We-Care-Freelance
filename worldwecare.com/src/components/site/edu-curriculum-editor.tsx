"use client";

/**
 * "Curriculum" on /education/teach/[id] (lib/course-curriculum): the
 * teacher builds the course's modules and lessons.
 *
 *  • Modules: add, rename (with a short summary), move up and down, delete
 *    (its lessons and classes stay, in "Other lessons").
 *  • Lessons: add, edit (title, text, one of the course's materials such as
 *    a lesson video, minutes, module), move up and down within their
 *    module, delete.
 *  • Classes: put each dated class into a module.
 *
 * Every write answers with the whole curriculum, which replaces what the
 * page has. LITERAL t() calls throughout for the string extractor.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { CourseCurriculum, CurriculumLesson } from "@/lib/course-curriculum";
import { serverText } from "@/lib/i18n-core";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "./confirm-dialog";
import { useToast } from "./confession-parts";
import { useT } from "./locale-context";
import { EDU_CARD, EDU_FIELD, EDU_HINT, EDU_LABEL, EDU_LINK_BTN, LocalTime } from "./edu-parts";
import { materialType, materialTypeLabel, type EduMaterial } from "./edu-material-parts";
import { lessonHref } from "./edu-curriculum";

type Form =
  | { kind: "module"; id: string | null }
  | { kind: "lesson"; id: string | null; moduleId: string | null };

type Confirm = { kind: "module" | "lesson"; id: string; title: string };

const PANEL = "rounded-[12px] border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface-muted)] p-3";
const ICON_BTN =
  "inline-flex h-8 min-w-8 items-center justify-center rounded-full border border-[color:var(--color-border)] px-2 text-[13px] text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)] disabled:opacity-40";

function swap<T>(list: T[], i: number, j: number): T[] {
  const out = [...list];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

export function EduCurriculumEditor({ courseId, slug, pacing }: { courseId: string; slug: string; pacing: "SCHEDULED" | "SELF_PACED" }) {
  const t = useT();
  const [toast, notify] = useToast();
  const [data, setData] = useState<CourseCurriculum | null>(null);
  const [materials, setMaterials] = useState<EduMaterial[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const base = `/api/user/education/courses/${encodeURIComponent(courseId)}`;

  const load = useCallback(async () => {
    const [c, m] = await Promise.all([
      fetch(`${base}/curriculum`, { cache: "no-store" }).catch(() => null),
      fetch(`${base}/materials`, { cache: "no-store" }).catch(() => null),
    ]);
    const cd = (await c?.json().catch(() => null)) as CourseCurriculum | null;
    const md = (await m?.json().catch(() => null)) as { items?: EduMaterial[] } | null;
    if (c?.ok && cd) setData(cd);
    if (m?.ok && md?.items) setMaterials(md.items);
  }, [base]);

  useEffect(() => {
    void load();
  }, [load]);

  /** A write that answers with { curriculum }. */
  const call = async (key: string, url: string, method: "POST" | "PATCH" | "PUT" | "DELETE", body?: unknown): Promise<boolean> => {
    if (busy) return false;
    setBusy(key);
    try {
      const res = await fetch(url, {
        method,
        headers: body === undefined ? undefined : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const d = (await res.json().catch(() => ({}))) as { curriculum?: CourseCurriculum; error?: string };
      if (!res.ok || !d.curriculum) {
        notify(serverText(t, d.error) || t("edu.actionFailed", "That didn't work. Try again."));
        if (res.status === 409) void load();
        return false;
      }
      setData(d.curriculum);
      return true;
    } catch {
      notify(t("edu.network", "Network error. Try again."));
      return false;
    } finally {
      setBusy(null);
    }
  };

  if (!data) {
    return (
      <section className={`${EDU_CARD} mt-4 p-5`} aria-hidden>
        <div className="h-4 w-28 animate-pulse rounded bg-[color:var(--color-surface-muted)]" />
        <div className="mt-4 h-16 animate-pulse rounded-[12px] bg-[color:var(--color-surface-muted)]" />
      </section>
    );
  }

  const canManage = data.canManage;
  const allClasses = [...data.modules.flatMap((m) => m.classes), ...data.loose.classes].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const lessonTotal = data.modules.reduce((n, m) => n + m.lessons.length, 0) + data.loose.lessons.length;
  const moveModule = (i: number, j: number) =>
    void call(`mod-move`, `${base}/curriculum`, "PUT", { modules: swap(data.modules, i, j).map((m) => m.id) });
  const moveLesson = (list: CurriculumLesson[], moduleId: string | null, i: number, j: number) =>
    void call(`les-move`, `${base}/curriculum`, "PUT", { moduleId, lessons: swap(list, i, j).map((l) => l.id) });

  const lessonList = (lessons: CurriculumLesson[], moduleId: string | null) => (
    <ul className="mt-2 space-y-1.5">
      {lessons.map((l, i) =>
        form?.kind === "lesson" && form.id === l.id ? (
          <li key={l.id}>
            <LessonForm
              data={data}
              materials={materials}
              lesson={l}
              busy={busy}
              onCancel={() => setForm(null)}
              onSave={async (body) => {
                if (await call(`les-save:${l.id}`, `${base}/curriculum/lessons/${l.id}`, "PATCH", body)) {
                  setForm(null);
                  notify(t("edu.curriculum.saved", "Saved."));
                }
              }}
            />
          </li>
        ) : (
          <li key={l.id} className="flex flex-wrap items-center gap-2 rounded-[10px] border border-[color:var(--color-border-soft)] px-3 py-2">
            <span className="min-w-0 flex-1">
              <Link href={lessonHref(slug, l.id)} className="block break-words text-[14px] font-medium leading-snug hover:underline">
                {l.title}
              </Link>
              <span className="block text-[12px] text-[color:var(--color-text-subtle)]">
                {[l.durationMin ? t("edu.curriculum.minutes", "{n} min", { n: l.durationMin }) : null, l.material ? `${materialTypeLabel(t, materialType({ kind: l.material.kind, mime: null }))}: ${l.material.title}` : null]
                  .filter(Boolean)
                  .join(" · ") || t("edu.curriculum.textOnly", "Text only")}
              </span>
            </span>
            {canManage && (
              <span className="flex shrink-0 flex-wrap gap-1">
                <button type="button" className={ICON_BTN} disabled={!!busy || i === 0} onClick={() => moveLesson(lessons, moduleId, i, i - 1)} aria-label={t("edu.curriculum.upA11y", "Move up")}>
                  ↑
                </button>
                <button type="button" className={ICON_BTN} disabled={!!busy || i === lessons.length - 1} onClick={() => moveLesson(lessons, moduleId, i, i + 1)} aria-label={t("edu.curriculum.downA11y", "Move down")}>
                  ↓
                </button>
                <button type="button" className={ICON_BTN} disabled={!!busy} onClick={() => setForm({ kind: "lesson", id: l.id, moduleId })}>
                  {t("edu.curriculum.edit", "Edit")}
                </button>
                <button type="button" className={`${ICON_BTN} hover:text-[color:var(--color-danger)]`} disabled={!!busy} onClick={() => setConfirm({ kind: "lesson", id: l.id, title: l.title })}>
                  {t("edu.curriculum.delete", "Delete")}
                </button>
              </span>
            )}
          </li>
        ),
      )}
      {form?.kind === "lesson" && form.id === null && form.moduleId === moduleId && (
        <li>
          <LessonForm
            data={data}
            materials={materials}
            lesson={null}
            moduleId={moduleId}
            busy={busy}
            onCancel={() => setForm(null)}
            onSave={async (body) => {
              if (await call("les-new", `${base}/curriculum/lessons`, "POST", body)) {
                setForm(null);
                notify(t("edu.curriculum.lessonAdded", "Lesson added."));
              }
            }}
          />
        </li>
      )}
      {canManage && !form && (
        <li>
          <button type="button" className={EDU_LINK_BTN} disabled={!!busy} onClick={() => setForm({ kind: "lesson", id: null, moduleId })}>
            + {t("edu.curriculum.addLesson", "Add a lesson")}
          </button>
        </li>
      )}
    </ul>
  );

  return (
    <section className={`${EDU_CARD} mt-4 p-5`} aria-labelledby="edu-curr-edit-title">
      <h2 id="edu-curr-edit-title" className="text-[16px] font-semibold tracking-[-0.01em]">
        {t("edu.curriculum.title", "Curriculum")}
      </h2>
      <p className="mt-1 text-[13.5px] leading-relaxed text-[color:var(--color-text-muted)]">
        {pacing === "SELF_PACED"
          ? t("edu.curriculum.editBlurbSelf", "Students work through these lessons at their own pace and tick each one off. Group them into modules if it helps. Add at least one lesson before you send the course for review.")
          : t("edu.curriculum.editBlurbScheduled", "Group your classes into modules and add lessons students can work through between classes.")}
      </p>
      {pacing === "SELF_PACED" && lessonTotal === 0 && (
        <p className="mt-2 rounded-[10px] bg-[color:var(--color-warning-soft)] px-3 py-2 text-[12.5px] text-[color:var(--color-warning-ink)]">
          {t("edu.curriculum.needLesson", "A self-paced course needs at least one lesson before it can be sent for review.")}
        </p>
      )}
      <p className="mt-1 text-[12.5px] text-[color:var(--color-text-subtle)]">
        {t("edu.curriculum.videoHint", "To add a lesson video, upload it under Learning material, then pick it in the lesson.")}{" "}
        <Link href={`/education/courses/${encodeURIComponent(slug)}/materials`} className="font-medium text-[color:var(--color-brand)] hover:underline">
          {t("edu.materials.title", "Learning material")}
        </Link>
      </p>

      <div className="mt-4 space-y-4">
        {data.modules.map((m, i) => (
          <div key={m.id} className={PANEL}>
            {form?.kind === "module" && form.id === m.id ? (
              <ModuleForm
                initial={m}
                busy={busy}
                onCancel={() => setForm(null)}
                onSave={async (body) => {
                  if (await call(`mod-save:${m.id}`, `${base}/curriculum/modules/${m.id}`, "PATCH", body)) setForm(null);
                }}
              />
            ) : (
              <div className="flex flex-wrap items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[color:var(--color-text-subtle)]">
                    {t("edu.curriculum.moduleN", "Module {n}", { n: i + 1 })}
                  </p>
                  <p className="break-words text-[15px] font-semibold leading-snug">{m.title}</p>
                  {m.summary && <p className="mt-0.5 whitespace-pre-wrap break-words text-[13px] text-[color:var(--color-text-muted)]">{m.summary}</p>}
                </div>
                {canManage && (
                  <span className="flex shrink-0 flex-wrap gap-1">
                    <button type="button" className={ICON_BTN} disabled={!!busy || i === 0} onClick={() => moveModule(i, i - 1)} aria-label={t("edu.curriculum.upA11y", "Move up")}>
                      ↑
                    </button>
                    <button type="button" className={ICON_BTN} disabled={!!busy || i === data.modules.length - 1} onClick={() => moveModule(i, i + 1)} aria-label={t("edu.curriculum.downA11y", "Move down")}>
                      ↓
                    </button>
                    <button type="button" className={ICON_BTN} disabled={!!busy} onClick={() => setForm({ kind: "module", id: m.id })}>
                      {t("edu.curriculum.edit", "Edit")}
                    </button>
                    <button type="button" className={`${ICON_BTN} hover:text-[color:var(--color-danger)]`} disabled={!!busy} onClick={() => setConfirm({ kind: "module", id: m.id, title: m.title })}>
                      {t("edu.curriculum.delete", "Delete")}
                    </button>
                  </span>
                )}
              </div>
            )}
            {lessonList(m.lessons, m.id)}
            {m.classes.length > 0 && (
              <p className="mt-2 text-[12px] text-[color:var(--color-text-muted)]">
                {t("edu.curriculum.classesInModule", "Classes: {list}", { list: m.classes.map((c) => c.title).join(", ") })}
              </p>
            )}
          </div>
        ))}

        <div className={data.modules.length ? PANEL : ""}>
          {data.modules.length > 0 && <p className="text-[14px] font-semibold">{t("edu.curriculum.otherLessons", "Other lessons")}</p>}
          {data.modules.length > 0 && data.loose.lessons.length === 0 && !(form?.kind === "lesson" && form.moduleId === null && form.id === null) && (
            <p className="mt-1 text-[12.5px] text-[color:var(--color-text-subtle)]">{t("edu.curriculum.noLoose", "Lessons not in a module show here.")}</p>
          )}
          {lessonList(data.loose.lessons, null)}
        </div>

        {canManage &&
          (form?.kind === "module" && form.id === null ? (
            <div className={PANEL}>
              <ModuleForm
                initial={null}
                busy={busy}
                onCancel={() => setForm(null)}
                onSave={async (body) => {
                  if (await call("mod-new", `${base}/curriculum/modules`, "POST", body)) {
                    setForm(null);
                    notify(t("edu.curriculum.moduleAdded", "Module added."));
                  }
                }}
              />
            </div>
          ) : (
            !form && (
              <Button size="sm" variant="secondary" disabled={!!busy || data.modules.length >= data.limits.modulesMax} onClick={() => setForm({ kind: "module", id: null })}>
                + {t("edu.curriculum.addModule", "Add a module")}
              </Button>
            )
          ))}

        {canManage && allClasses.length > 0 && data.modules.length > 0 && (
          <div>
            <p className="text-[14px] font-semibold">{t("edu.curriculum.classesTitle", "Classes in modules")}</p>
            <p className={EDU_HINT}>{t("edu.curriculum.classesHint", "Choose the module each dated class belongs to.")}</p>
            <ul className="mt-2 space-y-1.5">
              {allClasses.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-[10px] border border-[color:var(--color-border-soft)] px-3 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-[13.5px] font-medium">{c.title}</span>
                    <span className="block text-[12px] text-[color:var(--color-text-muted)]">
                      <LocalTime iso={c.startsAt} />
                    </span>
                  </span>
                  <select
                    value={c.moduleId ?? ""}
                    disabled={!!busy}
                    aria-label={t("edu.curriculum.classModuleA11y", "Module for {title}", { title: c.title })}
                    onChange={(e) => void call(`cls:${c.id}`, `${base}/curriculum/classes/${c.id}`, "PATCH", { moduleId: e.target.value || null })}
                    className={`${EDU_FIELD} w-auto min-w-0 max-w-[220px]`}
                  >
                    <option value="">{t("edu.curriculum.noModule", "No module")}</option>
                    {data.modules.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {confirm && (
        <ConfirmDialog
          title={
            confirm.kind === "module"
              ? t("edu.curriculum.deleteModuleTitle", "Delete the module “{title}”?", { title: confirm.title })
              : t("edu.curriculum.deleteLessonTitle", "Delete the lesson “{title}”?", { title: confirm.title })
          }
          message={
            confirm.kind === "module"
              ? t("edu.curriculum.deleteModuleBody", "Its lessons and classes stay, under Other lessons.")
              : t("edu.curriculum.deleteLessonBody", "Students' ticks for it go too. Its material stays in Learning material.")
          }
          confirmLabel={t("edu.curriculum.delete", "Delete")}
          cancelLabel={t("edu.cancel", "Cancel")}
          loading={busy === "delete"}
          onConfirm={async () => {
            const url = confirm.kind === "module" ? `${base}/curriculum/modules/${confirm.id}` : `${base}/curriculum/lessons/${confirm.id}`;
            if (await call("delete", url, "DELETE")) setConfirm(null);
          }}
          onCancel={() => setConfirm(null)}
        />
      )}
      {toast}
    </section>
  );
}

function ModuleForm({
  initial,
  busy,
  onSave,
  onCancel,
}: {
  initial: { title: string; summary: string | null } | null;
  busy: string | null;
  onSave: (body: { title: string; summary: string | null }) => void | Promise<void>;
  onCancel: () => void;
}) {
  const t = useT();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [summary, setSummary] = useState(initial?.summary ?? "");
  const ok = title.trim().length >= 2;
  return (
    <div className="space-y-2.5">
      <label className="block">
        <span className={EDU_LABEL}>{t("edu.curriculum.moduleTitle", "Module title")}</span>
        <Input value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} placeholder={t("edu.curriculum.moduleTitlePlaceholder", "Week 1: The basics")} />
      </label>
      <label className="block">
        <span className={EDU_LABEL}>{t("edu.curriculum.moduleSummary", "What it covers (optional)")}</span>
        <Textarea value={summary} rows={2} maxLength={2000} onChange={(e) => setSummary(e.target.value)} />
      </label>
      <div className="flex flex-wrap justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onCancel}>
          {t("edu.cancel", "Cancel")}
        </Button>
        <Button size="sm" disabled={!ok || !!busy} loading={!!busy && busy.startsWith("mod-")} onClick={() => void onSave({ title: title.trim(), summary: summary.trim() || null })}>
          {t("edu.curriculum.save", "Save")}
        </Button>
      </div>
    </div>
  );
}

function LessonForm({
  data,
  materials,
  lesson,
  moduleId,
  busy,
  onSave,
  onCancel,
}: {
  data: CourseCurriculum;
  materials: EduMaterial[];
  lesson: CurriculumLesson | null;
  moduleId?: string | null;
  busy: string | null;
  onSave: (body: Record<string, unknown>) => void | Promise<void>;
  onCancel: () => void;
}) {
  const t = useT();
  const [title, setTitle] = useState(lesson?.title ?? "");
  const [body, setBody] = useState("");
  const [loaded, setLoaded] = useState(!lesson);
  const [materialId, setMaterialId] = useState(lesson?.material?.id ?? "");
  const [minutes, setMinutes] = useState(lesson?.durationMin ? String(lesson.durationMin) : "");
  const [mod, setMod] = useState(lesson ? (lesson.moduleId ?? "") : (moduleId ?? ""));

  // The outline doesn't carry lesson text: fetch it for editing.
  useEffect(() => {
    if (!lesson) return;
    let alive = true;
    void fetch(`/api/user/education/courses/${encodeURIComponent(data.course.id)}/curriculum/lessons/${encodeURIComponent(lesson.id)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { lesson?: { body: string | null } } | null) => {
        if (!alive) return;
        setBody(d?.lesson?.body ?? "");
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
    return () => {
      alive = false;
    };
  }, [lesson, data.course.id]);

  const n = Number(minutes);
  const minutesOk = minutes.trim() === "" || (Number.isInteger(n) && n >= 1 && n <= data.limits.minutesMax);
  const ok = title.trim().length >= data.limits.titleMin && minutesOk && loaded;
  return (
    <div className="space-y-2.5 rounded-[12px] border border-[color:var(--color-brand)] bg-[color:var(--color-surface)] p-3">
      <label className="block">
        <span className={EDU_LABEL}>{t("edu.curriculum.lessonTitle", "Lesson title")}</span>
        <Input value={title} maxLength={data.limits.titleMax} onChange={(e) => setTitle(e.target.value)} placeholder={t("edu.curriculum.lessonTitlePlaceholder", "Greetings and introductions")} />
      </label>
      <label className="block">
        <span className={EDU_LABEL}>{t("edu.curriculum.lessonBody", "The lesson")}</span>
        <Textarea
          value={body}
          rows={6}
          maxLength={data.limits.bodyMax}
          disabled={!loaded}
          onChange={(e) => setBody(e.target.value)}
          placeholder={t("edu.curriculum.lessonBodyPlaceholder", "Explain the topic, give examples and say what to practise.")}
        />
      </label>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <label className="block sm:col-span-2">
          <span className={EDU_LABEL}>{t("edu.curriculum.lessonMaterial", "Video or material (optional)")}</span>
          <select value={materialId} onChange={(e) => setMaterialId(e.target.value)} className={EDU_FIELD}>
            <option value="">{t("edu.curriculum.noMaterial", "None")}</option>
            {materials.map((m) => (
              <option key={m.id} value={m.id}>
                {materialTypeLabel(t, materialType(m))}: {m.title}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={EDU_LABEL}>{t("edu.curriculum.lessonMinutes", "Minutes (optional)")}</span>
          <Input value={minutes} inputMode="numeric" onChange={(e) => setMinutes(e.target.value.replace(/[^0-9]/g, ""))} placeholder="20" />
        </label>
      </div>
      {data.modules.length > 0 && (
        <label className="block">
          <span className={EDU_LABEL}>{t("edu.curriculum.lessonModule", "Module")}</span>
          <select value={mod} onChange={(e) => setMod(e.target.value)} className={EDU_FIELD}>
            <option value="">{t("edu.curriculum.noModule", "No module")}</option>
            {data.modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
        </label>
      )}
      {!minutesOk && <p className="text-[12px] text-[color:var(--color-danger)]">{t("edu.curriculum.minutesRange", "Minutes go from 1 to {max}.", { max: data.limits.minutesMax })}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onCancel}>
          {t("edu.cancel", "Cancel")}
        </Button>
        <Button
          size="sm"
          disabled={!ok || !!busy}
          loading={!!busy && busy.startsWith("les-")}
          onClick={() =>
            void onSave({
              title: title.trim(),
              body: body.trim() || null,
              materialId: materialId || null,
              durationMin: minutes.trim() === "" ? null : n,
              moduleId: mod || null,
            })
          }
        >
          {t("edu.curriculum.save", "Save")}
        </Button>
      </div>
    </div>
  );
}
