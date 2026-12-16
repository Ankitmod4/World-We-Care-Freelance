"use client";

/**
 * One-to-one booking on the website (src/lib/course-booking.ts):
 *
 *  • useBookingFields + EduBookingFields: "One-to-one: students book times
 *    with you" and the class length, in the course form.
 *  • EduBookingPanel: on a bookable course page. Enrolled learners (or a
 *    parent, for a child) see the free times for the next four weeks in
 *    their own time zone, ask for one with a note, and see or cancel
 *    their requests. The teacher gets a pointer to the inbox.
 *  • EduTeachBookingsLink: "One-to-one bookings" on My teaching, with the
 *    number of requests waiting.
 *  • EduBookingsClient: /education/teach/bookings, the teacher's inbox
 *    (accept with an optional meeting link, decline with a reply, cancel)
 *    and the weekly availability editor.
 *
 * Shapes come from the server as TYPES only. Times arrive as UTC and are
 * shown in the viewer's zone (useViewerZone), so a parent in Lisbon and a
 * teacher in Chicago each read their own clock.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { AvailabilityDto, AvailabilityRange, BookingDto, BookingInboxDto, CourseBookingsDto } from "@/lib/course-booking";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "./confirm-dialog";
import { useToast } from "./confession-parts";
import { useLocale, useT } from "./locale-context";
import { SkeletonLines, eduFetch, hoursLabel } from "./edu-extra-parts";
import {
  EDU_BOX,
  EDU_CARD,
  EDU_HINT,
  EDU_LABEL,
  EDU_LINK_BTN,
  EDU_SECONDARY_LINK,
  EduBack,
  browserZone,
  formatWhen,
  useViewerZone,
  zoneCity,
  type EduCourseDetail,
} from "./edu-parts";

const LENGTHS = [30, 45, 60, 90, 120];
const INBOX = "/education/teach/bookings";

function chip(on: boolean): string {
  return (
    "inline-flex h-9 items-center rounded-full border px-3.5 text-[13px] font-medium tabular-nums transition-colors " +
    (on
      ? "border-[color:var(--color-brand)] bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]"
      : "border-[color:var(--color-border)] text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]")
  );
}

/* ── the course form ────────────────────────────────────────── */

export interface BookingFieldsState {
  bookable: boolean;
  setBookable: (v: boolean) => void;
  minutes: number;
  setMinutes: (v: number) => void;
  /** Spread into the course form's JSON body. */
  body: { bookable: boolean; bookingMinutes: number | null };
}

export function useBookingFields(edit: EduCourseDetail | null): BookingFieldsState {
  const [bookable, setBookable] = useState(edit?.bookable ?? false);
  const [minutes, setMinutes] = useState(edit?.bookingMinutes ?? 60);
  return { bookable, setBookable, minutes, setMinutes, body: { bookable, bookingMinutes: bookable ? minutes : null } };
}

export function EduBookingFields({ state, locked }: { state: BookingFieldsState; locked?: boolean }) {
  const t = useT();
  return (
    <section className={EDU_BOX}>
      <p className="text-[13px] font-semibold">{t("edu.book.formTitle", "One-to-one bookings")}</p>
      <label className="flex min-h-11 cursor-pointer items-start gap-2.5 text-[13.5px]">
        <input
          type="checkbox"
          checked={state.bookable}
          disabled={locked}
          onChange={(e) => state.setBookable(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--color-brand)]"
        />
        <span>
          <span className="block font-medium">{t("edu.book.formToggle", "One-to-one: students book times with you")}</span>
          <span className="block text-[12px] text-[color:var(--color-text-muted)]">
            {t(
              "edu.book.formToggleHint",
              "Enrolled students pick a time from your weekly availability, and you accept or decline. It can be sent for review without dated classes.",
            )}
          </span>
        </span>
      </label>
      {state.bookable && (
        <div>
          <span className={EDU_LABEL}>{t("edu.book.formLength", "Length of a class")}</span>
          <div role="radiogroup" aria-label={t("edu.book.formLength", "Length of a class")} className="flex flex-wrap gap-1.5">
            {LENGTHS.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={state.minutes === m}
                disabled={locked}
                onClick={() => state.setMinutes(m)}
                className={chip(state.minutes === m)}
              >
                {hoursLabel(t, m)}
              </button>
            ))}
          </div>
          <span className={EDU_HINT}>
            {t("edu.book.formAvailabilityHint", "Students see free times from your weekly availability.")}{" "}
            <Link href={INBOX} className="font-medium text-[color:var(--color-brand)] hover:underline">
              {t("edu.book.setAvailability", "Set when you're free")}
            </Link>
          </span>
        </div>
      )}
    </section>
  );
}

/* ── shared bits ────────────────────────────────────────────── */

function dayKey(iso: string, zone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

function dayTitle(iso: string, zone: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, { timeZone: zone, weekday: "long", day: "numeric", month: "long" }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

function StatusPill({ b }: { b: BookingDto }) {
  const t = useT();
  const [label, tone] = b.expired
    ? [t("edu.book.expired", "No answer"), "muted"]
    : b.status === "PENDING"
      ? [t("edu.book.pending", "Waiting for the teacher"), "warning"]
      : b.status === "ACCEPTED"
        ? [t("edu.book.accepted", "Booked"), "success"]
        : b.status === "DECLINED"
          ? [t("edu.book.declined", "Declined"), "danger"]
          : [t("edu.book.cancelled", "Cancelled"), "muted"];
  const cls =
    tone === "success"
      ? "bg-[color:var(--color-success-soft)] text-[color:var(--color-success-ink)]"
      : tone === "warning"
        ? "bg-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)]"
        : tone === "danger"
          ? "bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger-ink)]"
          : "bg-[color:var(--color-surface-muted)] text-[color:var(--color-text-muted)]";
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${cls}`}>{label}</span>;
}

/** The learner's name as the teacher should read it: "Mia (Sam's child)". */
function learnerLabel(t: ReturnType<typeof useT>, b: BookingDto): string {
  return b.learner.isChild && b.learner.parentName
    ? t("edu.book.childOf", "{name} ({parent}'s child)", { name: b.learner.name, parent: b.learner.parentName })
    : b.learner.name;
}

/** A reason or reply box with a confirm button, shown under a request. */
function ReasonBox({
  label,
  placeholder,
  confirm,
  danger,
  busy,
  onConfirm,
  onClose,
  extra,
}: {
  label: string;
  placeholder: string;
  confirm: string;
  danger?: boolean;
  busy: boolean;
  onConfirm: (text: string) => void;
  onClose: () => void;
  extra?: React.ReactNode;
}) {
  const t = useT();
  const [text, setText] = useState("");
  return (
    <div className="mt-3 space-y-2 rounded-[12px] border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface-muted)] p-3">
      {extra}
      <label className="block">
        <span className={EDU_LABEL}>{label}</span>
        <Textarea value={text} rows={2} maxLength={500} onChange={(e) => setText(e.target.value)} placeholder={placeholder} />
      </label>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" size="sm" disabled={busy} onClick={onClose}>
          {t("edu.cancel", "Cancel")}
        </Button>
        <Button variant={danger ? "danger" : "primary"} size="sm" loading={busy} onClick={() => onConfirm(text.trim())}>
          {confirm}
        </Button>
      </div>
    </div>
  );
}

/** One request, for either side. */
function BookingCard({
  b,
  zone,
  teacherView,
  showLearner,
  busy,
  onAct,
}: {
  b: BookingDto;
  zone: string;
  teacherView: boolean;
  showLearner: boolean;
  busy: boolean;
  onAct: (b: BookingDto, body: Record<string, unknown>) => Promise<boolean>;
}) {
  const t = useT();
  const { locale } = useLocale();
  const [open, setOpen] = useState<"accept" | "decline" | "cancel" | null>(null);
  const [meetingUrl, setMeetingUrl] = useState("");
  const linkOk = !meetingUrl.trim() || /^https:\/\/\S+$/i.test(meetingUrl.trim());
  const run = async (body: Record<string, unknown>) => {
    if (await onAct(b, body)) setOpen(null);
  };
  return (
    <li className="rounded-[14px] border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[14.5px] font-semibold tabular-nums">
            <time dateTime={b.startsAt}>{formatWhen(b.startsAt, zone, locale)}</time>
            <span className="font-normal text-[color:var(--color-text-muted)]"> · {hoursLabel(t, b.durationMin)}</span>
          </p>
          {teacherView ? (
            <p className="mt-0.5 break-words text-[13px] text-[color:var(--color-text-muted)]">
              {learnerLabel(t, b)} ·{" "}
              <Link href={`/education/courses/${encodeURIComponent(b.course.slug)}`} className="text-[color:var(--color-brand)] hover:underline">
                {b.course.title}
              </Link>
            </p>
          ) : showLearner ? (
            <p className="mt-0.5 text-[13px] text-[color:var(--color-text-muted)]">
              {t("edu.book.forName", "For {name}", { name: b.learner.name })}
            </p>
          ) : null}
        </div>
        <StatusPill b={b} />
      </div>
      {b.note && (
        <p className="mt-2 whitespace-pre-wrap break-words rounded-[10px] bg-[color:var(--color-surface-muted)] px-3 py-2 text-[13px]">
          <span className="font-medium">{t("edu.book.noteLabel", "Note:")}</span> {b.note}
        </p>
      )}
      {b.reply && (b.status === "DECLINED" || b.status === "CANCELLED") && (
        <p className="mt-2 whitespace-pre-wrap break-words text-[13px] text-[color:var(--color-text-muted)]">
          <span className="font-medium">{t("edu.book.replyLabel", "Reason:")}</span> {b.reply}
        </p>
      )}
      {(b.canDecide || b.canCancel || (teacherView && b.contactId)) && !open && (
        <div className="mt-3 flex flex-wrap gap-2">
          {b.canDecide && (
            <Button size="sm" disabled={busy} onClick={() => setOpen("accept")}>
              {t("edu.book.accept", "Accept")}
            </Button>
          )}
          {b.canDecide && (
            <Button variant="secondary" size="sm" disabled={busy} onClick={() => setOpen("decline")}>
              {t("edu.book.decline", "Decline")}
            </Button>
          )}
          {b.canCancel && !b.canDecide && (
            <Button variant="secondary" size="sm" disabled={busy} onClick={() => setOpen("cancel")}>
              {b.status === "ACCEPTED" ? t("edu.book.cancelClass", "Cancel class") : t("edu.book.withdraw", "Withdraw request")}
            </Button>
          )}
          {teacherView && (
            <Link href={`/messages/${b.contactId}`} className={EDU_LINK_BTN}>
              {b.learner.isChild ? t("edu.book.messageParent", "Message the parent") : t("edu.book.message", "Message")}
            </Link>
          )}
        </div>
      )}
      {open === "accept" && (
        <div className="mt-3 space-y-2 rounded-[12px] border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface-muted)] p-3">
          <label className="block">
            <span className={EDU_LABEL}>{t("edu.book.meetingLink", "Meeting link (optional)")}</span>
            <Input type="url" value={meetingUrl} invalid={!linkOk} maxLength={500} onChange={(e) => setMeetingUrl(e.target.value)} placeholder="https://" />
            <span className={EDU_HINT}>
              {t("edu.book.meetingHint", "Zoom, Meet, Jitsi… You can add or change it later from the class on the course's manage page.")}
            </span>
          </label>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => setOpen(null)}>
              {t("edu.cancel", "Cancel")}
            </Button>
            <Button size="sm" loading={busy} disabled={!linkOk} onClick={() => void run({ action: "accept", meetingUrl: meetingUrl.trim() || null })}>
              {t("edu.book.acceptConfirm", "Accept and book the class")}
            </Button>
          </div>
        </div>
      )}
      {open === "decline" && (
        <ReasonBox
          label={t("edu.book.replyField", "Reply (optional)")}
          placeholder={t("edu.book.replyPlaceholder", "e.g. I'm away that week. Could you pick a time after the 20th?")}
          confirm={t("edu.book.decline", "Decline")}
          danger
          busy={busy}
          onClose={() => setOpen(null)}
          onConfirm={(reply) => void run({ action: "decline", reply })}
        />
      )}
      {open === "cancel" && (
        <ReasonBox
          label={t("edu.book.reasonField", "Reason (optional)")}
          placeholder={t("edu.book.reasonPlaceholder", "Let the other side know why.")}
          confirm={b.status === "ACCEPTED" ? t("edu.book.cancelClass", "Cancel class") : t("edu.book.withdraw", "Withdraw request")}
          danger
          busy={busy}
          onClose={() => setOpen(null)}
          onConfirm={(reason) => void run({ action: "cancel", reason })}
        />
      )}
    </li>
  );
}

/* ── the course page ────────────────────────────────────────── */

export function EduBookingPanel({ item }: { item: EduCourseDetail }) {
  const t = useT();
  const enrolled = item.me.learners.some((l) => l.enrolled);
  if (!item.bookable) return null;
  if (item.me.isTeacher) {
    return (
      <section className={`${EDU_CARD} mt-4 flex flex-wrap items-center gap-3 p-5`}>
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{t("edu.book.title", "One-to-one classes")}</h2>
          <p className="mt-0.5 text-[13px] leading-snug text-[color:var(--color-text-muted)]">
            {t("edu.book.teacherBlurb", "Enrolled students book {length} classes from your weekly availability. Answer their requests in your inbox.", {
              length: hoursLabel(t, item.bookingMinutes ?? 60),
            })}
          </p>
        </div>
        <Link href={INBOX} className={EDU_SECONDARY_LINK}>
          {t("edu.book.openInbox", "Requests and availability")}
        </Link>
      </section>
    );
  }
  if (!enrolled) {
    return (
      <section className={`${EDU_CARD} mt-4 p-5`}>
        <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{t("edu.book.title", "One-to-one classes")}</h2>
        <p className="mt-0.5 text-[13px] leading-snug text-[color:var(--color-text-muted)]">
          {t("edu.book.notEnrolledBlurb", "Once enrolled, you pick times for {length} one-to-one classes from when the teacher is free.", {
            length: hoursLabel(t, item.bookingMinutes ?? 60),
          })}
        </p>
      </section>
    );
  }
  return <LearnerBooking item={item} />;
}

function LearnerBooking({ item }: { item: EduCourseDetail }) {
  const t = useT();
  const { locale } = useLocale();
  const zone = useViewerZone();
  const [toast, notify] = useToast();
  const [data, setData] = useState<CourseBookingsDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [learner, setLearner] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const url = `/api/user/education/courses/${encodeURIComponent(item.id)}/bookings`;

  const load = useCallback(async () => {
    const r = await eduFetch<CourseBookingsDto>(t, url);
    if (r.ok && r.data) {
      setData(r.data);
      setError(null);
    } else setError(r.error);
  }, [t, url]);
  useEffect(() => {
    void load();
  }, [load]);

  const days = useMemo(() => {
    const out: { key: string; first: string; slots: CourseBookingsDto["slots"] }[] = [];
    for (const s of data?.slots ?? []) {
      const k = dayKey(s.startsAt, zone);
      const last = out[out.length - 1];
      if (last?.key === k) last.slots.push(s);
      else out.push({ key: k, first: s.startsAt, slots: [s] });
    }
    return out;
  }, [data, zone]);
  const shownDay = days.find((d) => d.key === day) ?? days[0] ?? null;
  const who = data?.learners.length === 1 ? data.learners[0] : (data?.learners.find((l) => l.key === learner) ?? null);
  const full = !!who && !!data && who.pending >= data.limits.pendingPerEnrollment;

  const request = async () => {
    if (!picked || !who || busy) return;
    setBusy(true);
    const r = await eduFetch<CourseBookingsDto>(t, url, { body: { learner: who.key, startsAt: picked, note: note.trim() || undefined } });
    setBusy(false);
    if (!r.ok || !r.data) {
      notify(r.error ?? t("edu.actionFailed", "That didn't work. Try again."));
      if (r.status === 409) void load();
      return;
    }
    setData(r.data);
    setPicked(null);
    setNote("");
    notify(t("edu.book.requested", "Request sent. You'll get a notification when the teacher answers."));
  };

  const act = async (b: BookingDto, body: Record<string, unknown>): Promise<boolean> => {
    setBusy(true);
    const r = await eduFetch<{ item: BookingDto }>(t, `/api/user/education/bookings/${b.id}`, { body });
    setBusy(false);
    if (!r.ok) {
      notify(r.error ?? t("edu.actionFailed", "That didn't work. Try again."));
      return false;
    }
    notify(t("edu.book.cancelledToast", "Cancelled. The teacher has been told."));
    void load();
    return true;
  };

  return (
    <section className={`${EDU_CARD} mt-4 p-5`} aria-labelledby="edu-book-title">
      <h2 id="edu-book-title" className="text-[16px] font-semibold tracking-[-0.01em]">
        {t("edu.book.learnerTitle", "Book a one-to-one class")}
      </h2>
      <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)]">
        {t("edu.book.learnerBlurb", "Pick a time for a {length} class. Times are in your time zone ({zone}).", {
          length: hoursLabel(t, item.bookingMinutes ?? 60),
          zone: zoneCity(zone),
        })}
        {data?.teacherTimezone && data.teacherTimezone !== zone
          ? " " + t("edu.book.teacherZone", "The teacher is in {zone}.", { zone: zoneCity(data.teacherTimezone) })
          : ""}
      </p>

      {!data ? (
        error ? (
          <p className="mt-3 text-[13px] text-[color:var(--color-danger)]" role="alert">
            {error}
          </p>
        ) : (
          <div className="mt-3">
            <SkeletonLines n={2} />
          </div>
        )
      ) : (
        <>
          {data.learners.length > 1 && (
            <div className="mt-3">
              <span className={EDU_LABEL}>{t("edu.book.whoFor", "Who is it for?")}</span>
              <div role="radiogroup" className="flex flex-wrap gap-1.5">
                {data.learners.map((l) => (
                  <button key={l.key} type="button" role="radio" aria-checked={who?.key === l.key} onClick={() => setLearner(l.key)} className={chip(who?.key === l.key)}>
                    {l.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!data.open ? (
            <p className="mt-3 rounded-[12px] bg-[color:var(--color-surface-muted)] px-3.5 py-3 text-[13px] text-[color:var(--color-text-muted)]">
              {data.closedReason ?? t("edu.book.closed", "Booking isn't open right now.")}
            </p>
          ) : days.length === 0 ? (
            <p className="mt-3 rounded-[12px] bg-[color:var(--color-surface-muted)] px-3.5 py-3 text-[13px] text-[color:var(--color-text-muted)]">
              {t("edu.book.noSlots", "No free times in the next four weeks. Check back later, or message the teacher.")}
            </p>
          ) : (
            <>
              <div className="mt-3 -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label={t("edu.book.days", "Days")}>
                {days.map((d) => (
                  <button
                    key={d.key}
                    type="button"
                    role="tab"
                    aria-selected={shownDay?.key === d.key}
                    onClick={() => setDay(d.key)}
                    className={`${chip(shownDay?.key === d.key)} shrink-0`}
                  >
                    {new Intl.DateTimeFormat(locale, { timeZone: zone, weekday: "short", day: "numeric", month: "short" }).format(new Date(d.first))}
                  </button>
                ))}
              </div>
              {shownDay && (
                <div className="mt-2">
                  <p className="text-[13px] font-medium">{dayTitle(shownDay.first, zone, locale)}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {shownDay.slots.map((s) => (
                      <button key={s.startsAt} type="button" aria-pressed={picked === s.startsAt} onClick={() => setPicked(s.startsAt)} className={chip(picked === s.startsAt)}>
                        {formatWhen(s.startsAt, zone, locale, { timeOnly: true })}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {picked && (
                <div className="mt-3 space-y-2 rounded-[12px] border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface-muted)] p-3">
                  <p className="text-[13.5px] font-medium tabular-nums">
                    {formatWhen(picked, zone, locale, { withZone: true })}
                    {who && data.learners.length > 1 ? ` · ${who.name}` : ""}
                  </p>
                  <label className="block">
                    <span className={EDU_LABEL}>{t("edu.book.noteField", "Note to the teacher (optional)")}</span>
                    <Textarea
                      value={note}
                      rows={2}
                      maxLength={data.limits.noteMax}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder={t("edu.book.notePlaceholder", "What would you like to work on?")}
                    />
                  </label>
                  {!who ? (
                    <p className={EDU_HINT}>{t("edu.book.pickWho", "Choose who the class is for.")}</p>
                  ) : full ? (
                    <p className="text-[12.5px] text-[color:var(--color-danger)]">
                      {t("edu.book.tooMany", "{n} requests are already waiting for the teacher. Wait for an answer, or withdraw one.", {
                        n: data.limits.pendingPerEnrollment,
                      })}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button variant="ghost" size="sm" disabled={busy} onClick={() => setPicked(null)}>
                      {t("edu.cancel", "Cancel")}
                    </Button>
                    <Button size="sm" loading={busy} disabled={!who || full} onClick={() => void request()}>
                      {t("edu.book.request", "Ask for this time")}
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}

          {data.requests.length > 0 && (
            <div className="mt-5">
              <h3 className="text-[14px] font-semibold">{t("edu.book.yourRequests", "Your requests")}</h3>
              <ul className="mt-2 space-y-2">
                {data.requests.map((b) => (
                  <BookingCard key={b.id} b={b} zone={zone} teacherView={false} showLearner={data.learners.length > 1} busy={busy} onAct={act} />
                ))}
              </ul>
            </div>
          )}
        </>
      )}
      {toast}
    </section>
  );
}

/* ── My teaching: the link ──────────────────────────────────── */

export function EduTeachBookingsLink() {
  const t = useT();
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    void eduFetch<BookingInboxDto>(t, "/api/user/education/bookings").then((r) => {
      if (alive && r.data) setN(r.data.pending.length);
    });
    return () => {
      alive = false;
    };
  }, [t]);
  return (
    <Link href={INBOX} className={`${EDU_SECONDARY_LINK} gap-1.5`}>
      {t("edu.book.dashboardLink", "One-to-one bookings")}
      {n > 0 && (
        <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-[color:var(--color-brand)] px-1.5 text-[11px] font-bold tabular-nums text-[color:var(--color-on-brand)]">
          {n}
        </span>
      )}
    </Link>
  );
}

/* ── the teacher's page: inbox and availability ─────────────── */

export function EduBookingsClient() {
  const t = useT();
  const zone = useViewerZone();
  const [toast, notify] = useToast();
  const [inbox, setInbox] = useState<BookingInboxDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await eduFetch<BookingInboxDto>(t, "/api/user/education/bookings");
    if (r.ok && r.data) {
      setInbox(r.data);
      setError(null);
    } else setError(r.error);
  }, [t]);
  useEffect(() => {
    void load();
  }, [load]);

  const act = async (b: BookingDto, body: Record<string, unknown>): Promise<boolean> => {
    setBusy(true);
    const r = await eduFetch<{ item: BookingDto }>(t, `/api/user/education/bookings/${b.id}`, { body });
    setBusy(false);
    if (!r.ok) {
      notify(r.error ?? t("edu.actionFailed", "That didn't work. Try again."));
      if (r.status === 409) void load();
      return false;
    }
    const action = body.action;
    notify(
      action === "accept"
        ? t("edu.book.acceptedToast", "Booked. The class is on the course for you and this student only, and they've been told.")
        : action === "decline"
          ? t("edu.book.declinedToast", "Declined. The student has been told.")
          : t("edu.book.cancelledTeacherToast", "Cancelled. The student has been told."),
    );
    void load();
    return true;
  };

  const section = (title: string, items: BookingDto[], empty: string) => (
    <section className={`${EDU_CARD} mt-4 p-5`}>
      <h2 className="text-[16px] font-semibold tracking-[-0.01em]">
        {title}
        {items.length > 0 && <span className="ml-1.5 text-[13px] font-medium tabular-nums text-[color:var(--color-text-muted)]">{items.length}</span>}
      </h2>
      {items.length === 0 ? (
        <p className="mt-2 text-[13px] text-[color:var(--color-text-muted)]">{empty}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {items.map((b) => (
            <BookingCard key={b.id} b={b} zone={zone} teacherView showLearner busy={busy} onAct={act} />
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <>
      <EduBack href="/education/teach">{t("edu.teach.back", "← My teaching")}</EduBack>
      <header className="mb-2">
        <h1 className="text-[22px] font-semibold tracking-[-0.02em]">{t("edu.book.inboxTitle", "One-to-one bookings")}</h1>
        <p className="mt-1 max-w-[62ch] text-[13.5px] text-[color:var(--color-text-muted)]">
          {t(
            "edu.book.inboxBlurb",
            "Students on your one-to-one courses ask for times from your weekly availability. Accepting adds a private class to the course for that student only. Times are in your time zone ({zone}).",
            { zone: zoneCity(zone) },
          )}
        </p>
      </header>

      {!inbox ? (
        error ? (
          <p className={`${EDU_CARD} mt-4 p-5 text-[13px] text-[color:var(--color-danger)]`} role="alert">
            {error}
          </p>
        ) : (
          <div className={`${EDU_CARD} mt-4 p-5`}>
            <SkeletonLines n={3} />
          </div>
        )
      ) : (
        <>
          {section(t("edu.book.waiting", "Waiting for your answer"), inbox.pending, t("edu.book.noneWaiting", "No requests waiting."))}
          {section(t("edu.book.booked", "Booked"), inbox.upcoming, t("edu.book.noneBooked", "No one-to-one classes coming up."))}
          {inbox.past.length > 0 && section(t("edu.book.earlier", "Earlier"), inbox.past, "")}
        </>
      )}

      <AvailabilityEditor notify={notify} />
      {toast}
    </>
  );
}

/* ── the weekly availability editor ─────────────────────────── */

type Row = { id: number; weekday: number; start: string; end: string };

const toClock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/** "HH:MM" → minutes; an end of 00:00 means midnight at the end of the day. */
function toMinutes(v: string, isEnd: boolean): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(v);
  if (!m) return null;
  const n = Number(m[1]) * 60 + Number(m[2]);
  return isEnd && n === 0 ? 1440 : n;
}

let nextId = 1;

function AvailabilityEditor({ notify }: { notify: (msg: string) => void }) {
  const t = useT();
  const { locale } = useLocale();
  const [data, setData] = useState<AvailabilityDto | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deviceZone, setDeviceZone] = useState("UTC");
  const [confirmClear, setConfirmClear] = useState(false);

  const take = (d: AvailabilityDto) => {
    setData(d);
    setRows(d.ranges.map((r) => ({ id: nextId++, weekday: r.weekday, start: toClock(r.startMinute), end: toClock(r.endMinute) })));
    setDirty(false);
  };

  useEffect(() => {
    setDeviceZone(browserZone());
    void eduFetch<AvailabilityDto>(t, "/api/user/education/availability").then((r) => {
      if (r.ok && r.data) take(r.data);
      else setError(r.error);
    });
  }, [t]);

  // Monday first, Sunday last; 0 = Sunday on the server.
  const order = [1, 2, 3, 4, 5, 6, 0];
  const dayName = (d: number) => {
    try {
      return new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 7 + d)));
    } catch {
      return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d];
    }
  };

  const ranges: (AvailabilityRange | null)[] = rows.map((r) => {
    const s = toMinutes(r.start, false);
    const e = toMinutes(r.end, true);
    return s === null || e === null ? null : { weekday: r.weekday, startMinute: s, endMinute: e };
  });
  const minLen = data?.limits.rangeMinMinutes ?? 30;
  const rowError = (i: number): string | null => {
    const r = ranges[i];
    if (!r) return t("edu.avail.badTime", "Enter a start and an end.");
    if (r.endMinute - r.startMinute < minLen) return t("edu.avail.tooShort", "End at least {n} minutes after the start.", { n: minLen });
    const clash = ranges.some((o, j) => j !== i && o && o.weekday === r.weekday && o.startMinute < r.endMinute && r.startMinute < o.endMinute);
    return clash ? t("edu.avail.overlap", "Overlaps another time on this day.") : null;
  };
  const valid = rows.every((_, i) => !rowError(i));
  const zoneUsed = data?.profileTimezone ?? deviceZone;

  const add = (weekday: number) => {
    const same = rows.filter((r) => r.weekday === weekday);
    const lastEnd = same.length ? Math.max(...same.map((r) => toMinutes(r.end, true) ?? 0)) : 540;
    const start = same.length ? Math.min(lastEnd + 60, 1380) : 540;
    const end = Math.min(start + 180, 1440);
    setRows([...rows, { id: nextId++, weekday, start: toClock(start), end: toClock(end) }]);
    setDirty(true);
  };
  const edit = (id: number, patch: Partial<Row>) => {
    setRows(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    setDirty(true);
  };
  const remove = (id: number) => {
    setRows(rows.filter((r) => r.id !== id));
    setDirty(true);
  };

  const save = async (list: AvailabilityRange[]) => {
    setSaving(true);
    const r = await eduFetch<AvailabilityDto>(t, "/api/user/education/availability", { method: "PUT", body: { ranges: list, timezone: deviceZone } });
    setSaving(false);
    setConfirmClear(false);
    if (!r.ok || !r.data) {
      notify(r.error ?? t("edu.saveFailed", "Couldn't save it. Try again."));
      return;
    }
    take(r.data);
    notify(t("edu.avail.saved", "Your availability is saved."));
  };

  return (
    <section className={`${EDU_CARD} mt-4 p-5`} aria-labelledby="edu-avail-title">
      <h2 id="edu-avail-title" className="text-[16px] font-semibold tracking-[-0.01em]">
        {t("edu.avail.title", "When you're free")}
      </h2>
      <p className="mt-0.5 max-w-[66ch] text-[12.5px] text-[color:var(--color-text-muted)]">
        {t("edu.avail.blurb", "The times each week you can take one-to-one classes, on your own clock ({zone}). Students see them in their time zone, from 12 hours ahead to four weeks out, minus your scheduled classes.", {
          zone: zoneUsed.replace(/_/g, " "),
        })}{" "}
        {!data?.profileTimezone && (
          <>
            {t("edu.avail.noProfileZone", "Your teacher profile has no time zone, so this device's is used.")}{" "}
            <Link href="/education/teach/profile" className="font-medium text-[color:var(--color-brand)] hover:underline">
              {t("edu.avail.setZone", "Set it in your profile")}
            </Link>
          </>
        )}
      </p>
      {data?.timezone && data.timezone !== zoneUsed && (
        <p className="mt-2 rounded-[10px] bg-[color:var(--color-warning-soft)] px-3 py-2 text-[12px] text-[color:var(--color-warning-ink)]">
          {t("edu.avail.zoneChange", "These times were saved in {old}. Saving again puts them on {new} time.", {
            old: data.timezone.replace(/_/g, " "),
            new: zoneUsed.replace(/_/g, " "),
          })}
        </p>
      )}

      {!data ? (
        error ? (
          <p className="mt-3 text-[13px] text-[color:var(--color-danger)]" role="alert">
            {error}
          </p>
        ) : (
          <div className="mt-3">
            <SkeletonLines n={4} />
          </div>
        )
      ) : (
        <>
          <ul className="mt-3 divide-y divide-[color:var(--color-border-soft)]">
            {order.map((d) => {
              const mine = rows.map((r, i) => ({ r, i })).filter((x) => x.r.weekday === d);
              return (
                <li key={d} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start">
                  <span className="w-28 shrink-0 pt-2 text-[13.5px] font-medium">{dayName(d)}</span>
                  <div className="min-w-0 flex-1 space-y-2">
                    {mine.length === 0 && <p className="pt-2 text-[12.5px] text-[color:var(--color-text-subtle)]">{t("edu.avail.notFree", "Not available")}</p>}
                    {mine.map(({ r, i }) => {
                      const err = rowError(i);
                      return (
                        <div key={r.id}>
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="time"
                              step={300}
                              value={r.start}
                              aria-label={t("edu.avail.from", "From")}
                              onChange={(e) => edit(r.id, { start: e.target.value })}
                              className="h-10 w-[7.5rem] rounded-[10px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-2 text-[14px] tabular-nums outline-none focus:border-[color:var(--color-brand)]"
                            />
                            <span aria-hidden className="text-[color:var(--color-text-muted)]">
                              –
                            </span>
                            <input
                              type="time"
                              step={300}
                              value={r.end}
                              aria-label={t("edu.avail.to", "To")}
                              onChange={(e) => edit(r.id, { end: e.target.value })}
                              className="h-10 w-[7.5rem] rounded-[10px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-2 text-[14px] tabular-nums outline-none focus:border-[color:var(--color-brand)]"
                            />
                            <Button variant="ghost" size="sm" onClick={() => remove(r.id)} aria-label={t("edu.avail.remove", "Remove this time")}>
                              {t("edu.avail.removeShort", "Remove")}
                            </Button>
                          </div>
                          {err && <p className="mt-1 text-[12px] text-[color:var(--color-danger)]">{err}</p>}
                        </div>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => add(d)}
                      disabled={rows.length >= data.limits.rangesMax}
                      className="text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline disabled:opacity-50"
                    >
                      {t("edu.avail.add", "+ Add a time")}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-[color:var(--color-border-soft)] pt-3">
            {rows.length > 0 && (
              <Button variant="ghost" size="sm" disabled={saving} onClick={() => setConfirmClear(true)}>
                {t("edu.avail.clear", "Clear all")}
              </Button>
            )}
            <Button
              size="sm"
              loading={saving}
              disabled={!dirty || !valid}
              onClick={() => void save(ranges.filter((r): r is AvailabilityRange => !!r))}
            >
              {t("edu.avail.save", "Save availability")}
            </Button>
          </div>
        </>
      )}
      {confirmClear && (
        <ConfirmDialog
          title={t("edu.avail.clearTitle", "Clear your availability?")}
          message={t("edu.avail.clearBody", "Students won't be able to ask for new times until you add some. Classes already booked stay.")}
          confirmLabel={t("edu.avail.clear", "Clear all")}
          cancelLabel={t("edu.cancel", "Cancel")}
          loading={saving}
          onConfirm={() => void save([])}
          onCancel={() => setConfirmClear(false)}
        />
      )}
    </section>
  );
}
