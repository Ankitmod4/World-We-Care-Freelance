"use client";

/**
 * Classes into the member's own calendar, as .ics files:
 *  • "Add to calendar" for one class
 *    (GET /api/user/education/courses/[id]/sessions/[sessionId]/calendar);
 *  • "Download my classes": every upcoming class of the member and their
 *    children in one file (GET /api/user/education/calendar).
 * Plain links: the browser sends the session cookie and saves the file,
 * which the phone or computer offers to open in its calendar.
 */

import { useT } from "./locale-context";
import { EDU_LINK_BTN } from "./edu-parts";

function CalendarIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden className="shrink-0">
      <rect x="3" y="4.5" width="14" height="12.5" rx="2" stroke="currentColor" strokeWidth="1.5" />
      <path d="M3 8.5h14M7 3v3M13 3v3M10 11v4M8 13h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function AddToCalendar({ courseId, sessionId, className }: { courseId: string; sessionId: string; className?: string }) {
  const t = useT();
  return (
    <a
      href={`/api/user/education/courses/${encodeURIComponent(courseId)}/sessions/${encodeURIComponent(sessionId)}/calendar`}
      download
      className={className ?? EDU_LINK_BTN}
    >
      <CalendarIcon />
      {t("edu.cal.add", "Add to calendar")}
    </a>
  );
}

export function DownloadMyClasses({ className }: { className?: string }) {
  const t = useT();
  return (
    <a
      href="/api/user/education/calendar"
      download
      className={className ?? EDU_LINK_BTN}
      title={t("edu.cal.allHint", "Every upcoming class for you and your children, as one calendar file")}
    >
      <CalendarIcon />
      {t("edu.cal.all", "Download my classes")}
    </a>
  );
}
