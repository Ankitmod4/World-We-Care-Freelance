"use client";

/**
 * Lesson videos on the website (lib/lesson-video):
 *
 *  • EduLessonVideoUpload: the teacher sends a video (up to 500 MB) as the
 *    raw request body, with upload progress; the server then converts it.
 *  • useLessonVideoRefresh: while any lesson video on the page is still
 *    converting, the material list is fetched again every few seconds so
 *    the teacher sees the progress, then READY or why it FAILED.
 *  • EduVideoMaterialRow / LessonVideoBlock: the video in a material list
 *    or on a lesson page: its conversion state, or the player once READY.
 *    The <video> streams from the authenticated route with the member's
 *    cookie (byte ranges, so seeking works); nobody else can load it.
 *
 * LITERAL t() calls throughout, so the string extractor can see every key.
 */

import { useEffect, useRef, useState } from "react";
import { serverText } from "@/lib/i18n-core";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useLocale, useT } from "./locale-context";
import { EDU_CARD, EDU_HINT, EDU_LABEL, EDU_FIELD, formatWhen, sortSessions, useViewerZone, type EduSession } from "./edu-parts";
import { LocalDate, MaterialIcon, formatFileSize, type EduMaterial } from "./edu-material-parts";

type Video = NonNullable<EduMaterial["video"]>;

const converting = (v: Video | null | undefined) => !!v && (v.status === "UPLOADING" || v.status === "QUEUED" || v.status === "PROCESSING");

/** "1:05:09" / "4:07". */
export function clockLength(sec: number | null): string {
  if (!sec || sec <= 0) return "";
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

/* ── polling ─────────────────────────────────────────────────── */

/** Refetches the course's material every 4 s while a lesson video on the page is converting. */
export function useLessonVideoRefresh(materialsUrl: string, items: EduMaterial[], setItems: (fn: (list: EduMaterial[]) => EduMaterial[]) => void) {
  const busy = items.some((m) => converting(m.video));
  useEffect(() => {
    if (!busy) return;
    let alive = true;
    const timer = window.setInterval(async () => {
      const res = await fetch(materialsUrl, { cache: "no-store" }).catch(() => null);
      const d = (await res?.json().catch(() => null)) as { items?: EduMaterial[] } | null;
      if (!alive || !d?.items) return;
      const fresh = new Map(d.items.map((m) => [m.id, m]));
      setItems((list) => list.map((m) => (m.kind === "VIDEO" ? (fresh.get(m.id) ?? m) : m)));
    }, 4000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [busy, materialsUrl, setItems]);
}

/* ── the video itself ────────────────────────────────────────── */

/** Conversion progress, the failure, or the player. */
export function LessonVideoBlock({ video, title, teacher }: { video: Video; title: string; teacher: boolean }) {
  const t = useT();
  if (video.status === "READY" && video.streamUrl) {
    return (
      <div className="overflow-hidden rounded-[12px] bg-black">
        <video
          controls
          playsInline
          preload="metadata"
          poster={video.posterUrl ?? undefined}
          src={video.streamUrl}
          aria-label={title}
          controlsList="nodownload"
          className="block aspect-video max-h-[70vh] w-full bg-black object-contain"
        />
      </div>
    );
  }
  if (video.status === "FAILED") {
    return (
      <div className="rounded-[12px] bg-[color:var(--color-danger-soft)] px-3.5 py-3 text-[13px] text-[color:var(--color-danger-ink)]">
        <p className="font-semibold">{t("edu.video.failed", "This video couldn't be converted.")}</p>
        {teacher && (
          <p className="mt-0.5 break-words leading-relaxed">
            {serverText(t, video.error) || ""} {t("edu.video.failedTeacher", "Remove it and upload the video again.")}
          </p>
        )}
      </div>
    );
  }
  const pct = Math.max(2, Math.min(100, video.percent));
  return (
    <div className="rounded-[12px] border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface-muted)] px-3.5 py-3">
      <p className="text-[13px] font-medium">
        {teacher
          ? video.status === "QUEUED"
            ? t("edu.video.queued", "Waiting for a slot to convert…")
            : t("edu.video.converting", "Converting so it plays on every device…")
          : t("edu.video.preparing", "The teacher's video is being prepared. Check back in a few minutes.")}
      </p>
      {teacher && (
        <>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[color:var(--color-border-soft)]" role="progressbar" aria-valuenow={video.percent} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-[color:var(--color-brand)] transition-[width] duration-700" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-1 text-[11.5px] tabular-nums text-[color:var(--color-text-subtle)]">
            {video.percent}% · {t("edu.video.keepWorking", "You can leave this page; it carries on.")}
          </p>
        </>
      )}
    </div>
  );
}

/** A lesson video in the material list. */
export function EduVideoMaterialRow({ m, manage, teacher }: { m: EduMaterial; manage: React.ReactNode; teacher: boolean }) {
  const t = useT();
  const v = m.video;
  return (
    <li className="rounded-[12px] border border-[color:var(--color-border-soft)] p-3">
      <div className="flex items-start gap-3">
        <MaterialIcon type="video" />
        <div className="min-w-0 flex-1">
          <p className="break-words text-[14px] font-semibold leading-snug">{m.title}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-[color:var(--color-text-subtle)]">
            <span>{t("edu.materials.type.video", "Lesson video")}</span>
            {v?.durationSec ? (
              <>
                <span aria-hidden>·</span>
                <span className="tabular-nums">{clockLength(v.durationSec)}</span>
              </>
            ) : null}
            {teacher && m.bytes ? (
              <>
                <span aria-hidden>·</span>
                <span className="tabular-nums">{formatFileSize(m.bytes)}</span>
              </>
            ) : null}
            <span aria-hidden>·</span>
            <span>
              {t("edu.materials.added", "Added")} <LocalDate iso={m.createdAt} />
            </span>
          </p>
          {m.note && <p className="mt-1.5 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[color:var(--color-text-muted)]">{m.note}</p>}
        </div>
      </div>
      {v && (
        <div className="mt-2.5">
          <LessonVideoBlock video={v} title={m.title} teacher={teacher} />
        </div>
      )}
      {manage && <div className="mt-2.5 flex flex-wrap justify-end gap-2">{manage}</div>}
    </li>
  );
}

/* ── upload (the teacher) ────────────────────────────────────── */

export function EduLessonVideoUpload({
  courseId,
  sessions,
  maxMb,
  disabled,
  onAdded,
}: {
  courseId: string;
  sessions: EduSession[];
  maxMb: number;
  disabled?: boolean;
  onAdded: (m: EduMaterial) => void;
}) {
  const t = useT();
  const { locale } = useLocale();
  const zone = useViewerZone();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const xhr = useRef<XMLHttpRequest | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => () => xhr.current?.abort(), []);

  const tooBig = !!file && file.size > maxMb * 1024 * 1024;

  const send = () => {
    if (!file || tooBig || progress !== null) return;
    setError(null);
    setProgress(0);
    const q = new URLSearchParams();
    if (title.trim()) q.set("title", title.trim());
    if (sessionId) q.set("sessionId", sessionId);
    const req = new XMLHttpRequest();
    xhr.current = req;
    req.open("POST", `/api/user/education/courses/${encodeURIComponent(courseId)}/materials/video${q.size ? `?${q}` : ""}`);
    req.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    req.setRequestHeader("x-filename", encodeURIComponent(file.name.slice(0, 200)));
    req.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) setProgress(Math.min(1, e.loaded / e.total));
    };
    req.onload = () => {
      xhr.current = null;
      let d: { item?: EduMaterial; error?: string } = {};
      try {
        d = JSON.parse(req.responseText) as typeof d;
      } catch {
        /* an HTML error page (e.g. the proxy's size limit) */
      }
      setProgress(null);
      if (req.status === 401) {
        window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
        return;
      }
      if (req.status < 200 || req.status >= 300 || !d.item) {
        setError(
          req.status === 413
            ? t("edu.video.tooBigServer", "That video is larger than {mb} MB.", { mb: maxMb })
            : serverText(t, d.error) || t("edu.video.uploadFailed", "The upload didn't finish. Try again."),
        );
        return;
      }
      onAdded(d.item);
      setFile(null);
      setTitle("");
      setSessionId("");
      setOpen(false);
      if (inputRef.current) inputRef.current.value = "";
    };
    req.onerror = () => {
      xhr.current = null;
      setProgress(null);
      setError(t("edu.network", "Network error. Try again."));
    };
    req.onabort = () => {
      xhr.current = null;
      setProgress(null);
    };
    req.send(file);
  };

  if (!open) {
    return (
      <section className={`${EDU_CARD} mb-4 flex flex-wrap items-center gap-3 p-4`}>
        <MaterialIcon type="video" />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold">{t("edu.video.addTitle", "Lesson video")}</p>
          <p className="text-[12.5px] text-[color:var(--color-text-muted)]">
            {t("edu.video.addBlurb", "Upload a video up to {mb} MB. Only you, your enrolled students and the Education team can watch it.", { mb: maxMb })}
          </p>
        </div>
        <Button size="sm" variant="secondary" disabled={disabled} onClick={() => setOpen(true)}>
          {t("edu.video.add", "Upload a video")}
        </Button>
      </section>
    );
  }

  const busy = progress !== null;
  return (
    <section className={`${EDU_CARD} mb-4 space-y-3 p-4`}>
      <p className="text-[14px] font-semibold">{t("edu.video.addTitle", "Lesson video")}</p>
      <label className="block">
        <span className={EDU_LABEL}>{t("edu.video.file", "Video file")}</span>
        <input
          ref={inputRef}
          type="file"
          accept="video/*,.mp4,.mov,.m4v,.webm,.mkv"
          disabled={busy}
          onChange={(e) => {
            setError(null);
            setFile(e.target.files?.[0] ?? null);
          }}
          className="block w-full min-w-0 text-[13px] file:mr-3 file:rounded-full file:border-0 file:bg-[color:var(--color-surface-muted)] file:px-3 file:py-1.5 file:text-[13px] file:font-medium"
        />
        <span className={EDU_HINT}>
          {file
            ? `${file.name} · ${formatFileSize(file.size)}`
            : t("edu.video.fileHint", "MP4, MOV and most other video files. It's converted so it plays on every device.")}
        </span>
      </label>
      <label className="block">
        <span className={EDU_LABEL}>{t("edu.video.titleLabel", "Title (optional)")}</span>
        <Input value={title} maxLength={120} disabled={busy} onChange={(e) => setTitle(e.target.value)} placeholder={t("edu.video.titlePlaceholder", "Lesson 1: Getting started")} />
      </label>
      {sessions.length > 0 && (
        <label className="block">
          <span className={EDU_LABEL}>{t("edu.video.classLabel", "For a class (optional)")}</span>
          <select value={sessionId} disabled={busy} onChange={(e) => setSessionId(e.target.value)} className={EDU_FIELD}>
            <option value="">{t("edu.video.noClass", "General")}</option>
            {sortSessions(sessions)
              .filter((s) => s.status !== "CANCELLED")
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} · {formatWhen(s.startsAt, zone, locale)}
                </option>
              ))}
          </select>
        </label>
      )}
      {tooBig && <p className="text-[12.5px] text-[color:var(--color-danger)]">{t("edu.video.tooBig", "That video is over {mb} MB. Trim it or lower its quality first.", { mb: maxMb })}</p>}
      {error && <p className="text-[12.5px] text-[color:var(--color-danger)]">{error}</p>}
      {busy && (
        <div>
          <div className="h-1.5 overflow-hidden rounded-full bg-[color:var(--color-border-soft)]" role="progressbar" aria-valuenow={Math.round((progress ?? 0) * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-[color:var(--color-brand)]" style={{ width: `${Math.max(2, Math.round((progress ?? 0) * 100))}%` }} />
          </div>
          <p className="mt-1 text-[11.5px] tabular-nums text-[color:var(--color-text-subtle)]">
            {t("edu.video.uploading", "Uploading… {n}%", { n: Math.round((progress ?? 0) * 100) })}
          </p>
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            if (busy) xhr.current?.abort();
            else setOpen(false);
          }}
        >
          {busy ? t("edu.video.stop", "Stop upload") : t("edu.cancel", "Cancel")}
        </Button>
        <Button size="sm" disabled={!file || tooBig || busy} loading={busy} onClick={send}>
          {t("edu.video.send", "Upload")}
        </Button>
      </div>
    </section>
  );
}
