"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/site/locale-context";
import type { AdminClassroomDto } from "@/lib/classroom";
import { cn } from "@/lib/utils";
import { Pill, SectionTitle, When, postJson } from "../../shared";

type SessionRef = { id: string; title: string; startsAt: string; durationMin: number; status: string };

const EARLY_MS = 15 * 60_000;
const REFRESH_MS = 20_000;

/** The class to open first: the one on now, else the latest that has started, else the first. */
function defaultSession(sessions: SessionRef[]): string | null {
  const now = Date.now();
  const live = sessions.filter((s) => s.status !== "CANCELLED");
  const on = live.find((s) => {
    const start = new Date(s.startsAt).getTime();
    return now >= start - EARLY_MS && now <= start + s.durationMin * 60_000 + EARLY_MS;
  });
  if (on) return on.id;
  const started = live.filter((s) => new Date(s.startsAt).getTime() <= now);
  return (started[started.length - 1] ?? sessions[0])?.id ?? null;
}

/**
 * Class monitoring for the Education team: pick a class and see who
 * joined it (when, last seen, in class now, muted or removed by the
 * teacher, with the reason) and its chat, read-only. A message can be
 * hidden from the students, or shown again: the same hiding the teacher
 * uses. Refreshes every 20 seconds while the class is on.
 */
export function CourseClassroomAdmin({
  courseId,
  sessions,
  notify,
}: {
  courseId: string;
  sessions: SessionRef[];
  notify: (ok: boolean, msg: string) => void;
}) {
  const t = useT();
  const failed = t("admin.edu.failed", "That didn't work. Try again.");
  const [sessionId, setSessionId] = useState<string | null>(() => defaultSession(sessions));
  const [data, setData] = useState<AdminClassroomDto | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!sessionId) return;
    setLoadError(false);
    const res = await fetch(`/api/admin/education/courses/${courseId}/sessions/${sessionId}/classroom`, { cache: "no-store" }).catch(() => null);
    const d = (await res?.json().catch(() => null)) as AdminClassroomDto | null;
    if (!res?.ok || !d?.session) {
      setLoadError(true);
      return;
    }
    if (d.session.id === sessionId) setData(d);
  }, [courseId, sessionId]);

  useEffect(() => {
    setData(null);
    void load();
  }, [load]);

  const isOn = !!data?.session.isOn;
  useEffect(() => {
    if (!isOn) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, REFRESH_MS);
    return () => clearInterval(id);
  }, [isOn, load]);

  const setHidden = async (messageId: string, hide: boolean) => {
    if (!sessionId || busy) return;
    setBusy(messageId);
    const r = await postJson<AdminClassroomDto>(
      `/api/admin/education/courses/${courseId}/sessions/${sessionId}/messages/${messageId}`,
      { action: hide ? "hide" : "show" },
      failed,
    );
    setBusy(null);
    if (!r.ok) {
      notify(false, r.error);
      if (r.status === 404) await load();
      return;
    }
    setData(r.data);
    notify(true, hide ? t("admin.edu.class.hiddenDone", "Message hidden from the students.") : t("admin.edu.class.shownDone", "Message shown again."));
  };

  if (sessions.length === 0) return null;

  return (
    <Card>
      <CardBody className="p-5 sm:p-6">
        <SectionTitle>{t("admin.edu.class.title", "Class monitoring")}</SectionTitle>
        <p className="mt-1 text-[12.5px] text-[color:var(--color-text-muted)]">
          {t(
            "admin.edu.class.hint",
            "Who joined each class, and its chat. You can hide a message from the students; the teacher still sees it, marked hidden.",
          )}
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label htmlFor="admin-class-pick" className="sr-only">
            {t("admin.edu.class.pick", "Class")}
          </label>
          <select
            id="admin-class-pick"
            value={sessionId ?? ""}
            onChange={(e) => setSessionId(e.target.value)}
            className="h-9 min-w-0 max-w-full flex-1 rounded-[10px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-2.5 text-[13px]"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {`${new Date(s.startsAt).toLocaleString()} · ${s.title}${s.status === "CANCELLED" ? ` (${t("admin.edu.class.cancelled", "cancelled")})` : ""}`}
              </option>
            ))}
          </select>
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            {t("admin.edu.class.refresh", "Refresh")}
          </Button>
        </div>

        {!data ? (
          loadError ? (
            <p className="mt-4 text-[13.5px] text-[color:var(--color-text-subtle)]">
              {t("admin.edu.class.loadFailed", "Couldn't load this class.")}{" "}
              <button type="button" onClick={() => void load()} className="font-medium text-[color:var(--color-brand)] hover:underline">
                {t("admin.edu.retry", "Try again")}
              </button>
            </p>
          ) : (
            <div className="mt-3 space-y-2" aria-hidden>
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-[52px] animate-pulse rounded-[12px] bg-[color:var(--color-surface-muted)]" />
              ))}
            </div>
          )
        ) : (
          <>
            <p className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px] text-[color:var(--color-text-muted)]">
              {data.session.isOn && (
                <Pill tone="success" dot>
                  {t("admin.edu.class.onNow", "On now")}
                </Pill>
              )}
              {data.session.chatClosed && <Pill tone="warning">{t("admin.edu.class.chatClosed", "Chat closed by the teacher")}</Pill>}
              <span className="tabular-nums">
                {t("admin.edu.class.counts", "{joined} of {enrolled} joined · {inClass} in class now", {
                  joined: data.attendance.length,
                  enrolled: data.enrolled,
                  inClass: data.inClass,
                })}
              </span>
            </p>

            {/* Attendance */}
            <h3 className="mt-4 text-[13.5px] font-semibold">{t("admin.edu.class.attendance", "Attendance")}</h3>
            {data.attendance.length === 0 ? (
              <p className="mt-1 text-[13px] text-[color:var(--color-text-subtle)]">{t("admin.edu.class.nobody", "Nobody joined this class.")}</p>
            ) : (
              <ul className="mt-1.5 divide-y divide-[color:var(--color-border-soft)] rounded-[12px] border border-[color:var(--color-border-soft)]">
                {data.attendance.map((a) => (
                  <li key={a.enrollmentId} className="px-3 py-2.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
                      <span className="min-w-0 break-words font-medium">{a.name}</span>
                      {a.parentName && (
                        <span className="text-[12px] text-[color:var(--color-text-muted)]">
                          {t("admin.edu.class.childOf", "{parent}'s child", { parent: a.parentName })}
                        </span>
                      )}
                      {a.inClass && (
                        <Pill tone="success" dot>
                          {t("admin.edu.class.inClass", "In class")}
                        </Pill>
                      )}
                      {a.handRaisedAt && <Pill tone="brand">{t("admin.edu.class.hand", "Hand raised")}</Pill>}
                      {a.muted && <Pill tone="warning">{t("admin.edu.class.muted", "Muted")}</Pill>}
                      {a.removed && <Pill tone="danger">{t("admin.edu.class.removed", "Removed")}</Pill>}
                    </div>
                    <p className="mt-0.5 text-[12px] tabular-nums text-[color:var(--color-text-muted)]">
                      {t("admin.edu.class.joined", "Joined")} <When iso={a.joinedAt} withTime />
                      {" · "}
                      {t("admin.edu.class.lastSeen", "Last seen")} <When iso={a.lastSeenAt} withTime />
                      {a.removedAt && (
                        <>
                          {" · "}
                          {t("admin.edu.class.removedOn", "Removed")} <When iso={a.removedAt} withTime />
                        </>
                      )}
                    </p>
                    {a.removedReason && (
                      <p className="mt-0.5 break-words text-[12px] text-[color:var(--color-text-muted)]">
                        {t("admin.edu.class.reason", "Reason: {reason}", { reason: a.removedReason })}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {/* Chat */}
            <h3 className="mt-4 text-[13.5px] font-semibold">
              {t("admin.edu.class.chat", "Class chat")}
              {data.messages.length > 0 && (
                <span className="ml-1.5 text-[12.5px] font-normal tabular-nums text-[color:var(--color-text-muted)]">{data.messages.length}</span>
              )}
            </h3>
            {data.messages.length === 0 ? (
              <p className="mt-1 text-[13px] text-[color:var(--color-text-subtle)]">{t("admin.edu.class.noMessages", "No messages in this class.")}</p>
            ) : (
              <ol className="mt-1.5 max-h-[480px] space-y-2 overflow-y-auto pr-1">
                {data.messages.map((m) => (
                  <li
                    key={m.id}
                    className={cn(
                      "rounded-[12px] border px-3 py-2",
                      m.hidden
                        ? "border-dashed border-[color:var(--color-border)] bg-[color:var(--color-surface-muted)]"
                        : "border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)]",
                    )}
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">
                      <span className="min-w-0 break-words font-semibold">{m.authorName}</span>
                      {m.isTeacher && <Pill tone="success">{t("admin.edu.class.teacher", "Teacher")}</Pill>}
                      {m.kind === "QUESTION" && (
                        <Pill tone="brand">{m.answered ? t("admin.edu.class.answered", "Answered") : t("admin.edu.class.question", "Question")}</Pill>
                      )}
                      {m.hidden && <Pill tone="warning">{t("admin.edu.class.hidden", "Hidden")}</Pill>}
                      <span className="ml-auto tabular-nums text-[11px] text-[color:var(--color-text-subtle)]">
                        <When iso={m.createdAt} withTime />
                      </span>
                    </div>
                    <p className={cn("mt-0.5 whitespace-pre-wrap break-words text-[13px] leading-relaxed", m.hidden && "opacity-70")}>{m.body}</p>
                    <div className="mt-1 flex justify-end">
                      <Button
                        variant={m.hidden ? "secondary" : "ghost"}
                        size="sm"
                        loading={busy === m.id}
                        disabled={busy !== null}
                        onClick={() => void setHidden(m.id, !m.hidden)}
                      >
                        {m.hidden ? t("admin.edu.class.show", "Show again") : t("admin.edu.class.hide", "Hide")}
                      </Button>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </CardBody>
    </Card>
  );
}
