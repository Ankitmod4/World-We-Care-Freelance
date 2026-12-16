"use client";

/**
 * /education/courses/[slug]/materials: a course's learning material.
 *
 *  • Everyone allowed here (the teacher, enrolled learners and the
 *    parents of enrolled children) sees the material grouped as "For a
 *    class" (by class, in date order) and "General". Links open their
 *    address; files open through a five-minute link (PDFs and photos in
 *    the browser, Office files download).
 *  • The teacher (`canManage`) also adds a file or a link, edits the
 *    title, note, class (and a link's address) and removes pieces.
 *    Enrolled students are told when something new is added.
 *
 * Who may see it and what they may do come from the server
 * (src/lib/course-materials.ts); the server checks every call again.
 */

import { useRef, useState } from "react";
import Link from "next/link";
import type { CourseMaterialsResult } from "@/lib/course-materials";
import { serverText } from "@/lib/i18n-core";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/site/confirm-dialog";
import { useToast } from "@/components/site/confession-parts";
import { useLocale, useT } from "@/components/site/locale-context";
import {
  EDU_CARD,
  EDU_FIELD,
  EDU_HINT,
  EDU_LABEL,
  EDU_LINK_BTN,
  EDU_PRIMARY_LINK,
  EDU_SECTION_LABEL,
  EduBack,
  EduEmpty,
  LocalTime,
  formatWhen,
  hostOf,
  sortSessions,
  useViewerZone,
  type EduSession,
} from "@/components/site/edu-parts";
import {
  LocalDate,
  MaterialIcon,
  formatFileSize,
  materialType,
  materialTypeLabel,
  openMaterialFile,
  type EduMaterial,
} from "@/components/site/edu-material-parts";
import { EduLessonVideoUpload, EduVideoMaterialRow, useLessonVideoRefresh } from "@/components/site/edu-lesson-video";

const PANEL = "rounded-[12px] border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface-muted)] p-3";

/** What the file picker offers; the server checks the bytes, not the name. */
const ACCEPT =
  ".pdf,.jpg,.jpeg,.png,.webp,.docx,.pptx,.xlsx,application/pdf,image/jpeg,image/png,image/webp," +
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document," +
  "application/vnd.openxmlformats-officedocument.presentationml.presentation," +
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** https only, like the server. */
function httpsOk(v: string): boolean {
  try {
    return new URL(v).protocol === "https:";
  } catch {
    return false;
  }
}

/* ── not allowed ──────────────────────────────────────────────── */

export function EduMaterialsDenied({ slug }: { slug: string }) {
  const t = useT();
  const courseHref = `/education/courses/${encodeURIComponent(slug)}`;
  return (
    <>
      <EduBack href={courseHref}>{t("edu.materials.back", "← Back to the course")}</EduBack>
      <EduEmpty
        title={t("edu.materials.pageTitle", "Learning material")}
        blurb={t("edu.materials.denied", "Learning material is for the course's teacher and enrolled students.")}
      >
        <Link href={courseHref} className={EDU_PRIMARY_LINK}>
          {t("edu.materials.toCourse", "Go to the course")}
        </Link>
      </EduEmpty>
    </>
  );
}

/* ── the page ─────────────────────────────────────────────────── */

export function EduMaterialsClient({ initial, sessions }: { initial: CourseMaterialsResult; sessions: EduSession[] }) {
  const t = useT();
  const [toast, notify] = useToast();
  const [items, setItems] = useState<EduMaterial[]>(initial.items);
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<EduMaterial | null>(null);
  const { course, canManage, limits } = initial;
  const courseHref = `/education/courses/${encodeURIComponent(course.slug)}`;
  const signInHref = `/login?next=${encodeURIComponent(`${courseHref}/materials`)}`;
  const base = `/api/user/education/courses/${course.id}/materials`;
  useLessonVideoRefresh(base, items, setItems);

  /** A write; the server's sentence on failure, sign-in when the session ran out. */
  const call = async <D,>(key: string, url: string, init: RequestInit): Promise<D | null> => {
    if (busy) return null;
    setBusy(key);
    try {
      const res = await fetch(url, init);
      if (res.status === 401) {
        window.location.href = signInHref;
        return null;
      }
      const d = (await res.json().catch(() => ({}))) as D & { error?: string };
      if (!res.ok) {
        notify(serverText(t, d?.error) || t("edu.actionFailed", "That didn't work. Try again."));
        return null;
      }
      return d;
    } catch {
      notify(t("edu.network", "Network error. Try again."));
      return null;
    } finally {
      setBusy(null);
    }
  };

  const open = async (m: EduMaterial) => {
    if (busy) return;
    setBusy(`open:${m.id}`);
    const err = await openMaterialFile(`${base}/${m.id}/link`, t);
    setBusy(null);
    if (err === "signin") window.location.href = signInHref;
    else if (err) notify(err);
  };

  const remove = async () => {
    if (!confirmRemove) return;
    const m = confirmRemove;
    const d = await call<{ ok?: boolean }>(`del:${m.id}`, `${base}/${m.id}`, { method: "DELETE" });
    if (!d) return;
    setItems((list) => list.filter((x) => x.id !== m.id));
    setConfirmRemove(null);
    if (editing === m.id) setEditing(null);
    notify(t("edu.materials.removed", "Removed."));
  };

  // Grouped: each class (in date order), then the general material.
  const groups = new Map<string, { session: NonNullable<EduMaterial["session"]>; items: EduMaterial[] }>();
  const general: EduMaterial[] = [];
  for (const m of items) {
    if (!m.session) {
      general.push(m);
      continue;
    }
    const g = groups.get(m.session.id);
    if (g) g.items.push(m);
    else groups.set(m.session.id, { session: m.session, items: [m] });
  }
  const classGroups = [...groups.values()].sort((a, b) => a.session.startsAt.localeCompare(b.session.startsAt));
  const atLimit = items.length >= limits.perCourse;
  const notLive = course.status !== "PUBLISHED" && course.status !== "ARCHIVED";

  const row = (m: EduMaterial) =>
    editing === m.id ? (
      <li key={m.id}>
        <EditForm
          m={m}
          sessions={sessions}
          limits={limits}
          busy={busy}
          onCancel={() => setEditing(null)}
          onSave={async (body) => {
            const d = await call<{ item?: EduMaterial }>(`save:${m.id}`, `${base}/${m.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            });
            if (!d?.item) return;
            const next = d.item;
            setItems((list) => list.map((x) => (x.id === next.id ? next : x)));
            setEditing(null);
            notify(t("edu.materials.saved", "Saved."));
          }}
        />
      </li>
    ) : (
      <MaterialRow
        key={m.id}
        m={m}
        opening={busy === `open:${m.id}`}
        disabled={!!busy}
        onOpen={() => void open(m)}
        manage={
          canManage ? (
            <>
              <button
                type="button"
                onClick={() => setEditing(m.id)}
                disabled={!!busy}
                className={EDU_LINK_BTN}
              >
                {t("edu.materials.edit", "Edit")}
              </button>
              <button
                type="button"
                onClick={() => setConfirmRemove(m)}
                disabled={!!busy}
                className={`${EDU_LINK_BTN} hover:border-[color:var(--color-danger)] hover:text-[color:var(--color-danger)]`}
              >
                {t("edu.materials.remove", "Remove")}
              </button>
            </>
          ) : null
        }
      />
    );

  return (
    <>
      <EduBack href={courseHref}>{t("edu.materials.back", "← Back to the course")}</EduBack>

      <header className="mb-4">
        <h1 className="text-[22px] font-semibold tracking-[-0.02em]">{t("edu.materials.title", "Learning material")}</h1>
        <p className="mt-0.5 text-[13.5px] text-[color:var(--color-text-muted)]">
          <Link href={courseHref} className="font-medium text-[color:var(--color-brand)] hover:underline">
            {course.title}
          </Link>
        </p>
      </header>

      {canManage && (
        <AddPanel
          courseId={course.id}
          sessions={sessions}
          limits={limits}
          count={items.length}
          atLimit={atLimit}
          notLive={notLive}
          busy={busy}
          call={call}
          onAdded={(m) => {
            setItems((list) => [...list, m]);
            notify(
              course.status === "PUBLISHED"
                ? t("edu.materials.addedToast", "Added. Enrolled students get a notification.")
                : t("edu.materials.addedQuietToast", "Added."),
            );
          }}
        />
      )}

      {canManage && (
        <EduLessonVideoUpload
          courseId={course.id}
          sessions={sessions}
          maxMb={limits.videoMaxMb}
          disabled={atLimit}
          onAdded={(m) => {
            setItems((list) => [...list, m]);
            notify(t("edu.video.addedToast", "Uploaded. It's converting now; you'll see it here when it's ready."));
          }}
        />
      )}

      {items.length === 0 ? (
        <EduEmpty
          title={t("edu.materials.emptyTitle", "No learning material yet")}
          blurb={
            canManage
              ? t("edu.materials.emptyTeacher", "Add files and links for your students. Enrolled students get a notification.")
              : t("edu.materials.emptyLearner", "The teacher hasn't added any yet. You'll get a notification when they do.")
          }
        />
      ) : (
        <div className="space-y-4">
          {classGroups.length > 0 && (
            <section className={`${EDU_CARD} p-5`}>
              <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{t("edu.materials.forClass", "For a class")}</h2>
              <div className="mt-3 space-y-4">
                {classGroups.map((g) => (
                  <div key={g.session.id}>
                    <p className="text-[13.5px] font-semibold">{g.session.title}</p>
                    <p className="text-[12px] text-[color:var(--color-text-muted)]">
                      <LocalTime iso={g.session.startsAt} />
                    </p>
                    <ul className="mt-2 space-y-2">{g.items.map(row)}</ul>
                  </div>
                ))}
              </div>
            </section>
          )}
          {general.length > 0 && (
            <section className={`${EDU_CARD} p-5`}>
              <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{t("edu.materials.general", "General")}</h2>
              <ul className="mt-3 space-y-2">{general.map(row)}</ul>
            </section>
          )}
        </div>
      )}

      {confirmRemove && (
        <ConfirmDialog
          title={t("edu.materials.removeTitle", "Remove “{title}”?", { title: confirmRemove.title })}
          message={t("edu.materials.removeBody", "Students won't see it any more. A file is deleted for good.")}
          confirmLabel={t("edu.materials.remove", "Remove")}
          cancelLabel={t("edu.cancel", "Cancel")}
          loading={busy === `del:${confirmRemove.id}`}
          onConfirm={() => void remove()}
          onCancel={() => setConfirmRemove(null)}
        />
      )}

      {toast}
    </>
  );
}

/* ── one piece ────────────────────────────────────────────────── */

function MaterialRow({
  m,
  opening,
  disabled,
  onOpen,
  manage,
}: {
  m: EduMaterial;
  opening: boolean;
  disabled: boolean;
  onOpen: () => void;
  manage: React.ReactNode;
}) {
  const t = useT();
  const type = materialType(m);
  if (m.kind === "VIDEO") return <EduVideoMaterialRow m={m} manage={manage} teacher={!!manage} />;
  return (
    <li className="rounded-[12px] border border-[color:var(--color-border-soft)] p-3">
      <div className="flex items-start gap-3">
        <MaterialIcon type={type} />
        <div className="min-w-0 flex-1">
          <p className="break-words text-[14px] font-semibold leading-snug">
            {m.title}
            {m.isRecording && (
              <span className="ml-1.5 inline-flex translate-y-[-1px] items-center rounded-full bg-[color:var(--color-danger-soft)] px-2 py-0.5 align-middle text-[11px] font-semibold text-[color:var(--color-danger-ink)]">
                {t("edu.record.recordingTag", "Class recording")}
              </span>
            )}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-[color:var(--color-text-subtle)]">
            <span>{materialTypeLabel(t, type)}</span>
            {m.kind === "FILE" && m.bytes !== null && (
              <>
                <span aria-hidden>·</span>
                <span className="tabular-nums">{formatFileSize(m.bytes)}</span>
              </>
            )}
            {m.kind === "LINK" && m.url && (
              <>
                <span aria-hidden>·</span>
                <span className="truncate">{hostOf(m.url)}</span>
              </>
            )}
            <span aria-hidden>·</span>
            <span>
              {t("edu.materials.added", "Added")} <LocalDate iso={m.createdAt} />
            </span>
          </p>
          {m.note && (
            <p className="mt-1.5 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[color:var(--color-text-muted)]">
              {m.note}
            </p>
          )}
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap justify-end gap-2">
        {manage}
        {m.kind === "LINK" && m.url ? (
          <a href={m.url} target="_blank" rel="noopener noreferrer" className={EDU_LINK_BTN}>
            {t("edu.materials.openLink", "Open link")} ↗
          </a>
        ) : (
          <Button size="sm" loading={opening} disabled={disabled} onClick={onOpen}>
            {m.opensInline ? t("edu.materials.open", "Open") : t("edu.materials.download", "Download")}
          </Button>
        )}
      </div>
    </li>
  );
}

/* ── recordings (part 9) ──────────────────────────────────────── */

/**
 * "This is the recording of the class": only for a class the teacher
 * marked recorded that has started (the server checks again). Hidden
 * otherwise.
 */
function RecordingToggle({
  sessions,
  sessionId,
  checked,
  onChange,
}: {
  sessions: EduSession[];
  sessionId: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  const t = useT();
  const s = sessions.find((x) => x.id === sessionId);
  const eligible = !!s && s.recorded && s.status !== "CANCELLED" && new Date(s.startsAt).getTime() <= Date.now();
  if (!eligible) return null;
  return (
    <label className="flex items-start gap-2.5 rounded-[10px] bg-[color:var(--color-surface)] p-3 text-[13px] leading-snug">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--color-brand)]"
      />
      <span>
        <span className="font-medium">{t("edu.record.isRecording", "This is the recording of the class")}</span>
        <span className="mt-0.5 block text-[12px] text-[color:var(--color-text-muted)]">
          {t("edu.record.isRecordingHint", "It shows on the class page, and students are told it's ready. A video is best shared as a link.")}
        </span>
      </span>
    </label>
  );
}

/* ── the class picker ─────────────────────────────────────────── */

function ClassSelect({
  sessions,
  value,
  onChange,
  keep,
}: {
  sessions: EduSession[];
  value: string;
  onChange: (id: string) => void;
  /** A class to keep in the list even when cancelled (the piece's current one). */
  keep?: string | null;
}) {
  const t = useT();
  const zone = useViewerZone();
  const { locale } = useLocale();
  const options = sortSessions(sessions).filter((s) => s.status !== "CANCELLED" || s.id === keep);
  return (
    <label className="block">
      <span className={EDU_LABEL}>{t("edu.materials.classLabel", "Class (optional)")}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={EDU_FIELD}>
        <option value="">{t("edu.materials.classNone", "General, not for one class")}</option>
        {options.map((s) => (
          <option key={s.id} value={s.id}>
            {s.title} · {formatWhen(s.startsAt, zone, locale)}
          </option>
        ))}
      </select>
    </label>
  );
}

/* ── add ──────────────────────────────────────────────────────── */

type Call = <D>(key: string, url: string, init: RequestInit) => Promise<D | null>;

function AddPanel({
  courseId,
  sessions,
  limits,
  count,
  atLimit,
  notLive,
  busy,
  call,
  onAdded,
}: {
  courseId: string;
  sessions: EduSession[];
  limits: CourseMaterialsResult["limits"];
  count: number;
  atLimit: boolean;
  notLive: boolean;
  busy: string | null;
  call: Call;
  onAdded: (m: EduMaterial) => void;
}) {
  const t = useT();
  const [tab, setTab] = useState<"file" | "link">("file");
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const maxBytes = limits.fileMaxMb * 1024 * 1024;
  const urlTrim = url.trim();
  const urlOk = !urlTrim || httpsOk(urlTrim);

  const reset = () => {
    setFile(null);
    setTitle("");
    setUrl("");
    setNote("");
    setSessionId("");
    setIsRecording(false);
    setError(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const submit = async () => {
    setError(null);
    const base = `/api/user/education/courses/${courseId}/materials`;
    let d: { item?: EduMaterial } | null;
    if (tab === "file") {
      if (!file) {
        setError(t("edu.materials.chooseFile", "Choose a file."));
        return;
      }
      if (file.size > maxBytes) {
        setError(t("edu.materials.tooBig", "That file is larger than {mb} MB.", { mb: limits.fileMaxMb }));
        return;
      }
      const body = new FormData();
      body.append("file", file);
      if (title.trim()) body.append("title", title.trim());
      if (note.trim()) body.append("note", note.trim());
      if (sessionId) body.append("sessionId", sessionId);
      if (sessionId && isRecording) body.append("isRecording", "1");
      d = await call<{ item?: EduMaterial }>("add", base, { method: "POST", body });
    } else {
      if (title.trim().length < 2) {
        setError(t("edu.materials.needTitle", "Give the material a title."));
        return;
      }
      if (!urlTrim || !httpsOk(urlTrim)) {
        setError(t("edu.materials.needHttps", "Add the link. It must start with https://."));
        return;
      }
      d = await call<{ item?: EduMaterial }>("add", base, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          url: urlTrim,
          note: note.trim() || null,
          sessionId: sessionId || null,
          ...(sessionId && isRecording ? { isRecording: true } : {}),
        }),
      });
    }
    if (!d?.item) return;
    onAdded(d.item);
    reset();
  };

  const tabClass = (on: boolean) =>
    "inline-flex h-9 items-center rounded-full border px-3.5 text-[13px] font-medium transition-colors " +
    (on
      ? "border-[color:var(--color-brand)] bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]"
      : "border-[color:var(--color-border)] text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]");

  return (
    <section className={`${EDU_CARD} mb-4 p-5`}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{t("edu.materials.addTitle", "Add material")}</h2>
        <span className="text-[12.5px] tabular-nums text-[color:var(--color-text-muted)]">
          {t("edu.materials.used", "{n} of {max} used", { n: count, max: limits.perCourse })}
        </span>
      </div>
      {notLive && (
        <p className="mt-1 text-[12.5px] text-[color:var(--color-text-muted)]">
          {t("edu.materials.notLiveNote", "Students see the material once the course is published.")}
        </p>
      )}

      {atLimit ? (
        <p
          role="status"
          className="mt-3 rounded-[10px] bg-[color:var(--color-warning-soft)] px-3 py-2 text-[12.5px] text-[color:var(--color-warning-ink)]"
        >
          {t("edu.materials.atLimit", "This course has the most material it can have ({max}). Remove a piece to add another.", {
            max: limits.perCourse,
          })}
        </p>
      ) : (
        <>
          <div role="tablist" aria-label={t("edu.materials.addTitle", "Add material")} className="mt-3 flex flex-wrap gap-1.5">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "file"}
              onClick={() => {
                setTab("file");
                setError(null);
              }}
              className={tabClass(tab === "file")}
            >
              {t("edu.materials.tabFile", "Upload a file")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "link"}
              onClick={() => {
                setTab("link");
                setError(null);
              }}
              className={tabClass(tab === "link")}
            >
              {t("edu.materials.tabLink", "Add a link")}
            </button>
          </div>

          <div role="tabpanel" className={`${PANEL} mt-3 space-y-3`}>
            {tab === "file" ? (
              <label className="block">
                <span className={EDU_LABEL}>{t("edu.materials.fileLabel", "File")}</span>
                <input
                  ref={fileRef}
                  type="file"
                  accept={ACCEPT}
                  onChange={(e) => {
                    setFile(e.target.files?.[0] ?? null);
                    setError(null);
                  }}
                  className="block w-full text-[13px] text-[color:var(--color-text-muted)] file:mr-3 file:h-8 file:rounded-[10px] file:border file:border-solid file:border-[color:var(--color-border)] file:bg-[color:var(--color-surface)] file:px-3 file:text-[13px] file:font-medium file:text-[color:var(--color-text)]"
                />
                <span className={EDU_HINT}>
                  {t("edu.materials.fileHint", "PDF, photo (JPEG, PNG, WebP), Word, PowerPoint or Excel, up to {mb} MB.", {
                    mb: limits.fileMaxMb,
                  })}
                </span>
              </label>
            ) : (
              <label className="block">
                <span className={EDU_LABEL}>{t("edu.materials.urlLabel", "Link (https)")}</span>
                <Input
                  type="url"
                  inputMode="url"
                  value={url}
                  maxLength={500}
                  invalid={!urlOk}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://"
                />
                <span className={EDU_HINT}>
                  {urlOk
                    ? t("edu.materials.urlHint", "A video, a shared folder or a web page. Only enrolled students see it.")
                    : t("edu.materials.urlHttps", "The link must start with https://.")}
                </span>
              </label>
            )}

            <label className="block">
              <span className={EDU_LABEL}>
                {tab === "file" ? t("edu.materials.titleOptional", "Title (optional)") : t("edu.materials.titleLabel", "Title")}
              </span>
              <Input
                value={title}
                maxLength={limits.titleMax}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t("edu.materials.titlePlaceholder", "Lesson 1 worksheet")}
              />
              {tab === "file" && (
                <span className={EDU_HINT}>{t("edu.materials.titleHint", "Leave it empty to use the file name.")}</span>
              )}
            </label>

            <label className="block">
              <span className={EDU_LABEL}>{t("edu.materials.noteLabel", "Note (optional)")}</span>
              <Textarea rows={2} value={note} maxLength={limits.noteMax} onChange={(e) => setNote(e.target.value)} />
            </label>

            <ClassSelect
              sessions={sessions}
              value={sessionId}
              onChange={(id) => {
                setSessionId(id);
                setIsRecording(false);
              }}
            />
            <RecordingToggle sessions={sessions} sessionId={sessionId} checked={isRecording} onChange={setIsRecording} />

            {error && (
              <p role="alert" className="text-[12.5px] font-medium text-[color:var(--color-danger)]">
                {error}
              </p>
            )}

            <div className="flex justify-end">
              <Button size="sm" loading={busy === "add"} disabled={!!busy} onClick={() => void submit()}>
                {t("edu.materials.addButton", "Add material")}
              </Button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

/* ── edit ─────────────────────────────────────────────────────── */

function EditForm({
  m,
  sessions,
  limits,
  busy,
  onCancel,
  onSave,
}: {
  m: EduMaterial;
  sessions: EduSession[];
  limits: CourseMaterialsResult["limits"];
  busy: string | null;
  onCancel: () => void;
  onSave: (body: Record<string, unknown>) => Promise<void>;
}) {
  const t = useT();
  const [title, setTitle] = useState(m.title);
  const [note, setNote] = useState(m.note ?? "");
  const [url, setUrl] = useState(m.url ?? "");
  const [sessionId, setSessionId] = useState(m.session?.id ?? "");
  const [isRecording, setIsRecording] = useState(m.isRecording);
  const [error, setError] = useState<string | null>(null);
  const isLink = m.kind === "LINK";
  const urlTrim = url.trim();
  const urlOk = !isLink || httpsOk(urlTrim);

  const save = async () => {
    setError(null);
    if (title.trim().length < 2) {
      setError(t("edu.materials.needTitle", "Give the material a title."));
      return;
    }
    if (!urlOk) {
      setError(t("edu.materials.needHttps", "Add the link. It must start with https://."));
      return;
    }
    // Only what changed.
    const body: Record<string, unknown> = {};
    if (title.trim() !== m.title) body.title = title.trim();
    if ((note.trim() || null) !== m.note) body.note = note.trim() || null;
    if ((sessionId || null) !== (m.session?.id ?? null)) body.sessionId = sessionId || null;
    const recordingNow = !!sessionId && isRecording;
    if (recordingNow !== m.isRecording) body.isRecording = recordingNow;
    if (isLink && urlTrim !== m.url) body.url = urlTrim;
    if (Object.keys(body).length === 0) {
      onCancel();
      return;
    }
    await onSave(body);
  };

  return (
    <div className={`${PANEL} space-y-3`}>
      <p className="text-[13px] font-semibold">{t("edu.materials.editTitle", "Edit material")}</p>
      <label className="block">
        <span className={EDU_LABEL}>{t("edu.materials.titleLabel", "Title")}</span>
        <Input value={title} maxLength={limits.titleMax} onChange={(e) => setTitle(e.target.value)} />
      </label>
      {isLink && (
        <label className="block">
          <span className={EDU_LABEL}>{t("edu.materials.urlLabel", "Link (https)")}</span>
          <Input
            type="url"
            inputMode="url"
            value={url}
            maxLength={500}
            invalid={!urlOk}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://"
          />
          {!urlOk && <span className={EDU_HINT}>{t("edu.materials.urlHttps", "The link must start with https://.")}</span>}
        </label>
      )}
      {!isLink && m.fileName && (
        <p className="text-[12px] text-[color:var(--color-text-subtle)]">
          <span className={EDU_SECTION_LABEL}>{t("edu.materials.fileLabel", "File")}</span>{" "}
          <span className="break-all">{m.fileName}</span>
        </p>
      )}
      <label className="block">
        <span className={EDU_LABEL}>{t("edu.materials.noteLabel", "Note (optional)")}</span>
        <Textarea rows={2} value={note} maxLength={limits.noteMax} onChange={(e) => setNote(e.target.value)} />
      </label>
      <ClassSelect
        sessions={sessions}
        value={sessionId}
        onChange={(id) => {
          setSessionId(id);
          if (id !== (m.session?.id ?? "")) setIsRecording(false);
        }}
        keep={m.session?.id ?? null}
      />
      <RecordingToggle sessions={sessions} sessionId={sessionId} checked={isRecording} onChange={setIsRecording} />
      {error && (
        <p role="alert" className="text-[12.5px] font-medium text-[color:var(--color-danger)]">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" size="sm" onClick={onCancel} disabled={busy === `save:${m.id}`}>
          {t("edu.cancel", "Cancel")}
        </Button>
        <Button size="sm" loading={busy === `save:${m.id}`} disabled={!!busy} onClick={() => void save()}>
          {t("edu.materials.save", "Save")}
        </Button>
      </div>
    </div>
  );
}
