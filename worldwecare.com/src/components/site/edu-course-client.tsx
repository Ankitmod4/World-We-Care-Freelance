"use client";

/**
 * /education/courses/[slug]: one course.
 *
 * What the viewer may do comes from `item.me`, worked out on the
 * server (src/lib/courses.ts), never re-derived here:
 *  • signed out             → enrollBlockedReason and "Sign in"
 *  • learners               → "Who is this for?": the member and each
 *                             child, with Enrol / Leave or the
 *                             learner's blockedReason. Enrolling a
 *                             child asks the parent's consent first.
 *  • isTeacher              → "Manage this course"
 *
 * Enrol and Leave return the whole course again, so the page simply
 * replaces what it has with what came back.
 *
 * Paid courses (part 3): "Buy a place, {price}" replaces Enrol and
 * sends the buyer to Stripe Checkout (POST /checkout; the price is the
 * server's). Stripe brings them back with ?paid=1; the webhook enrols
 * them a few seconds later, so the page says so and refetches until the
 * place shows. Leaving a paid course doesn't refund (question 1.5: the
 * Finance team decides refunds), and the leave dialog says so.
 *
 * Joining (part 4): for the teacher and enrolled learners each class
 * says how it happens and, inside the join window, has "Join class"
 * (JoinClass in edu-parts.tsx). A parent with several enrolled
 * learners picks who is joining.
 */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { serverText } from "@/lib/i18n-core";
import { Img } from "@/components/ui/img";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "./confirm-dialog";
import { DonateButton } from "./donate-button";
import { TRich } from "./t-rich";
import { useToast } from "./confession-parts";
import { useLocale, useT } from "./locale-context";
import { CourseReviews } from "./edu-reviews";
import { EduCurriculum } from "./edu-curriculum";
import { EduBookingPanel } from "./edu-booking";
import { TranslatedContent, TranslationToggle, useTranslatedContent } from "./translated-content";
import { RatingLine, hoursLabel } from "./edu-extra-parts";
import {
  CategoryChip,
  Chip,
  CourseStatusPill,
  EDU_CARD,
  EDU_LINK_BTN,
  EDU_SECTION_LABEL,
  EduAvatar,
  EduBack,
  EDU_YOUNG,
  JoinClass,
  type JoinLearner,
  PriceChip,
  SessionRow,
  audienceLabel,
  levelLabel,
  sortSessions,
  usePriceLabel,
  useViewerZone,
  zoneCity,
  type EduCourseDetail,
} from "./edu-parts";

type Learner = EduCourseDetail["me"]["learners"][number];

/** After Stripe: waiting for the webhook, confirmed, or still waiting after the polls ran out. */
type PaidState = "waiting" | "done" | "slow" | null;

const enrolledKeys = (c: EduCourseDetail) =>
  (c.me.learners ?? []).filter((l) => l.enrolled).map((l) => l.key);

export function EduCourseClient({
  item: initial,
  signedIn,
  justPaid = false,
}: {
  item: EduCourseDetail;
  signedIn: boolean;
  /** Stripe sent the buyer back here (?paid=1). */
  justPaid?: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [toast, notify] = useToast();
  const price = usePriceLabel();
  const [item, setItem] = useState<EduCourseDetail>(initial);
  const [paidState, setPaidState] = useState<PaidState>(justPaid ? "waiting" : null);
  /** Bumped by "Check again" to run the polls once more. */
  const [pollRun, setPollRun] = useState(0);
  const startKeys = useRef(enrolledKeys(initial));
  /** "enroll:<key>", "buy:<key>" or "leave:<key>" while a call is out. */
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState<Learner | null>(null);
  /** The child whose consent box is open, and whether it's ticked. */
  const [consentFor, setConsentFor] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const zone = useViewerZone();
  const { locale } = useLocale();
  const [rating, setRating] = useState(initial.rating);
  const me = item.me;
  const base = `/api/user/education/courses/${item.id}/enroll`;
  const signInHref = `/login?next=${encodeURIComponent(`/education/courses/${item.slug}`)}`;
  const isPaid = item.priceCents > 0;
  const priceText = price(item.priceCents, item.currency);
  const canBuy = isPaid && item.paymentsEnabled;

  // Drop ?paid=1 from the address straight away, so a reload doesn't
  // announce the payment again. The notice lives in state.
  useEffect(() => {
    if (!justPaid) return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete("paid");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    } catch {
      /* leave the address as it is */
    }
  }, [justPaid]);

  // The webhook enrols the buyer a few seconds after Stripe sends them
  // back. Refetch every 3 seconds (up to ~30) until someone new is in.
  useEffect(() => {
    if (paidState !== "waiting") return;
    let alive = true;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      tries += 1;
      try {
        const res = await fetch(`/api/user/education/courses/${encodeURIComponent(initial.id)}`, { cache: "no-store" });
        const d = (await res.json().catch(() => ({}))) as { item?: EduCourseDetail };
        if (!alive) return;
        if (res.ok && d.item) {
          setItem(d.item);
          const before = new Set(startKeys.current);
          if (enrolledKeys(d.item).some((k) => !before.has(k))) {
            setPaidState("done");
            return;
          }
        }
      } catch {
        /* try again on the next tick */
      }
      if (!alive) return;
      if (tries >= 10) setPaidState("slow");
      else timer = setTimeout(() => void poll(), 3000);
    };
    timer = setTimeout(() => void poll(), 1500);
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [paidState, pollRun, initial.id]);

  /** Send the buyer to Stripe Checkout for one learner's place. */
  const buy = async (learner: Learner) => {
    if (busy || !canBuy) return;
    setBusy(`buy:${learner.key}`);
    try {
      const res = await fetch(`/api/user/education/courses/${item.id}/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          learner.isChild ? { learner: learner.key, parentConsent: consent } : { learner: "self" },
        ),
      });
      const d = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !d.url) {
        notify(serverText(t, d?.error) || t("edu.pay.startFailed", "Payment couldn't start. Try again."));
        setBusy(null);
        return;
      }
      // Leaving for Stripe: a full navigation, and `busy` stays set so the button can't be pressed twice.
      window.location.href = d.url;
    } catch {
      notify(t("edu.network", "Network error. Try again."));
      setBusy(null);
    }
  };

  const act = async (kind: "enroll" | "leave", learner: Learner) => {
    if (busy) return;
    setBusy(`${kind}:${learner.key}`);
    try {
      const res =
        kind === "enroll"
          ? await fetch(base, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(
                learner.isChild ? { learner: learner.key, parentConsent: consent } : { learner: "self" },
              ),
            })
          : await fetch(`${base}?learner=${encodeURIComponent(learner.key)}`, { method: "DELETE" });
      const d = (await res.json().catch(() => ({}))) as { item?: EduCourseDetail | null; error?: string };
      if (!res.ok) {
        notify(serverText(t, d?.error) || t("edu.actionFailed", "That didn't work. Try again."));
        return;
      }
      if (kind === "leave") setConfirmLeave(null);
      setConsentFor(null);
      setConsent(false);
      if (!d.item) {
        // Left a course that is no longer on the catalogue: nothing to show here.
        router.push("/education/learning");
        return;
      }
      setItem(d.item);
      notify(
        kind === "enroll"
          ? learner.isChild
            ? t("edu.family.childEnrolledToast", "{name} is enrolled. You'll be told if a class changes.", { name: learner.name })
            : t("edu.course.enrolledToast", "You're enrolled. You'll be told if a class changes.")
          : learner.isChild
            ? t("edu.family.childLeftToast", "{name} has left the course.", { name: learner.name })
            : t("edu.course.leftToast", "You've left the course."),
      );
    } catch {
      notify(t("edu.network", "Network error. Try again."));
    } finally {
      setBusy(null);
    }
  };

  const sessions = sortSessions(item.sessions);
  const upcoming = item.sessions.filter((s) => s.status === "SCHEDULED").length;
  const learners = me.learners ?? [];
  const showRoomNote = me.enrolled || me.isTeacher || learners.some((l) => l.enrolled);
  const children = learners.filter((l) => l.isChild);
  /** Who can join a class: the enrolled learners (a parent picks which child when there are several). */
  const joinLearners: JoinLearner[] = learners
    .filter((l) => l.enrolled)
    .map((l) => ({ key: l.key, label: l.isChild ? l.name : t("edu.family.you", "You") }));
  const forYoung = EDU_YOUNG.includes(item.audience);
  /** The class pages and assignments are for the teacher and anyone with a place. */
  const insider = me.isTeacher || learners.some((l) => l.enrolled);
  const classHref = (id: string) => `/education/courses/${encodeURIComponent(item.slug)}/classes/${encodeURIComponent(id)}`;
  // The course in the reader's language (lib/content-translate.ts, kind "course").
  const outcomesTr = useTranslatedContent("course", item.id, "outcomes", item.outcomes ?? "");
  const outcomes = outcomesTr.text.split("\n").map((l) => l.trim()).filter(Boolean);
  const day = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: zone }).format(new Date(iso));
    } catch {
      return iso.slice(0, 10);
    }
  };
  // When nobody can join for the same reason (own course, not taking students), say it once.
  const sharedBlock =
    learners.length > 0 &&
    learners.every((l) => !l.enrolled && l.blockedReason && l.blockedReason === learners[0].blockedReason)
      ? learners[0].blockedReason
      : null;

  return (
    <>
      <EduBack href="/education/courses">{t("edu.course.back", "← All courses")}</EduBack>

      {paidState && (
        <div
          role="status"
          className={
            "mb-3 flex flex-wrap items-start gap-3 rounded-[14px] px-4 py-3 text-[13px] " +
            (paidState === "done"
              ? "bg-[color:var(--color-success-soft)] text-[color:var(--color-success-ink)]"
              : "bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]")
          }
        >
          {paidState === "waiting" && (
            <span
              aria-hidden
              className="mt-0.5 h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"
            />
          )}
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              {paidState === "done"
                ? t("edu.pay.confirmed", "Payment received. Your place is confirmed.")
                : t("edu.pay.confirming", "Payment received, your place is being confirmed")}
            </p>
            <p className="mt-0.5 leading-relaxed">
              {paidState === "waiting"
                ? t("edu.pay.confirmingNote", "This usually takes a few seconds.")
                : paidState === "slow"
                  ? t(
                      "edu.pay.slowNote",
                      "If your place isn't showing yet, it's on its way. You'll get a notification as soon as it's confirmed.",
                    )
                  : t("edu.pay.confirmedNote", "You'll be told if a class changes.")}
            </p>
          </div>
          {paidState === "slow" ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setPaidState("waiting");
                setPollRun((n) => n + 1);
              }}
            >
              {t("edu.pay.checkAgain", "Check again")}
            </Button>
          ) : paidState === "done" ? (
            <button
              type="button"
              onClick={() => setPaidState(null)}
              aria-label={t("edu.pay.dismiss", "Dismiss")}
              className="-mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full hover:bg-black/5"
            >
              <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden>
                <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </button>
          ) : null}
        </div>
      )}

      {me.isTeacher && item.status !== "PUBLISHED" && (
        <div
          role="status"
          className="mb-3 rounded-[14px] bg-[color:var(--color-warning-soft)] px-4 py-3 text-[13px] text-[color:var(--color-warning-ink)]"
        >
          <p className="font-semibold">
            {item.status === "DRAFT"
              ? t("edu.course.draftNote", "This is a draft. Only you can see it until it's published.")
              : item.status === "PENDING"
                ? t("edu.course.pendingNote", "Waiting for review. Only you can see it until it's published.")
                : item.status === "REJECTED"
                  ? t("edu.course.rejectedNote", "This course was sent back. Make the changes and send it again.")
                  : item.status === "ARCHIVED"
                    ? t("edu.course.archivedNote", "Archived: it's off the catalogue. Enrolled students can still see it.")
                    : t("edu.course.removedNote", "This course was taken down by the Education team.")}
          </p>
          {item.reviewNote && <p className="mt-0.5 leading-relaxed">{item.reviewNote}</p>}
        </div>
      )}

      <article className={`${EDU_CARD} overflow-hidden`}>
        {item.coverUrl && (
          <div className="aspect-[16/7] w-full overflow-hidden bg-[color:var(--color-surface-muted)]">
            <Img src={item.coverUrl} alt="" priority className="h-full w-full object-cover" />
          </div>
        )}

        <div className="p-5">
          <div className="flex flex-wrap items-center gap-1.5">
            {item.category && (
              <Link href={`/education/courses?category=${encodeURIComponent(item.category.slug)}`}>
                <CategoryChip category={item.category} />
              </Link>
            )}
            <Chip>{levelLabel(t, item.level)}</Chip>
            <Chip>{audienceLabel(t, item.audience)}</Chip>
            <PriceChip cents={item.priceCents} currency={item.currency} />
            {me.isTeacher && <CourseStatusPill status={item.status} />}
          </div>

          <h1 className="mt-2.5 text-[22px] font-semibold leading-snug tracking-[-0.02em]"><TranslatedContent kind="course" id={item.id} field="title" text={item.title} toggle={false} /></h1>
          <p className="mt-1 text-[14.5px] leading-relaxed text-[color:var(--color-text-muted)]"><TranslatedContent kind="course" id={item.id} field="summary" text={item.summary} toggle={false} /></p>
          <a href="#reviews" className="mt-2 inline-flex hover:opacity-80">
            <RatingLine rating={rating} />
          </a>

          {/* The teacher */}
          <Link
            href={`/education/teachers/${item.teacher.id}`}
            className="mt-4 flex items-center gap-3 rounded-[12px] border border-[color:var(--color-border-soft)] p-3 transition-colors hover:border-[color:var(--color-brand)]"
          >
            <EduAvatar name={item.teacher.name} url={item.teacher.avatarUrl} />
            <span className="min-w-0">
              <span className="block text-[11.5px] text-[color:var(--color-text-subtle)]">
                {t("edu.course.taughtBy", "Taught by")}
              </span>
              <span className="block truncate text-[14px] font-semibold">{item.teacher.name}</span>
            </span>
            <span className="ml-auto shrink-0 text-[12.5px] font-medium text-[color:var(--color-brand)]">
              {t("edu.course.viewProfile", "View profile")}
            </span>
          </Link>

          <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-[color:var(--color-border-soft)] pt-3 text-[13px] sm:grid-cols-3">
            <Fact label={t("edu.course.language", "Language")}>{item.language}</Fact>
            <Fact label={t("edu.course.level", "Level")}>{levelLabel(t, item.level)}</Fact>
            <Fact label={t("edu.course.audience", "Who it's for")}>{audienceLabel(t, item.audience)}</Fact>
            <Fact label={t("edu.course.classSize", "Class size")}>
              {item.maxStudents === null
                ? t("edu.course.noLimit", "No limit")
                : t("edu.course.maxN", "Up to {n} students", { n: item.maxStudents })}
            </Fact>
            <Fact label={t("edu.course.enrolledLabel", "Enrolled")}>
              <span className="tabular-nums">
                {item.enrollmentCount === 1
                  ? t("edu.card.oneStudent", "1 student")
                  : t("edu.card.nStudents", "{n} students", { n: item.enrollmentCount })}
              </span>
              {item.isFull && (
                <span className="ml-1.5 font-semibold text-[color:var(--color-danger)]">{t("edu.card.full", "Full")}</span>
              )}
            </Fact>
            <Fact label={t("edu.course.teacherZone", "Teacher's time zone")}>{zoneCity(item.timezone)}</Fact>
            <Fact label={t("edu.course.format", "Format")}>
              {item.isOneToOne ? t("edu.card.oneToOne", "One-to-one") : t("edu.course.group", "Group class")}
            </Fact>
            <Fact label={t("edu.course.duration", "Length")}>
              {item.duration.classes === 0 ? (
                t("edu.course.noClassesShort", "No classes yet")
              ) : (
                <span className="tabular-nums">
                  {item.duration.classes === 1
                    ? t("edu.course.oneClass", "1 class")
                    : t("edu.course.nClasses", "{n} classes", { n: item.duration.classes })}
                  {" · "}
                  {hoursLabel(t, item.duration.totalMinutes)}
                  {item.duration.firstAt && item.duration.lastAt && (
                    <span className="block text-[12px] text-[color:var(--color-text-muted)]">
                      {item.duration.firstAt.slice(0, 10) === item.duration.lastAt.slice(0, 10)
                        ? day(item.duration.firstAt)
                        : t("edu.course.dateRange", "{from} to {to}", { from: day(item.duration.firstAt), to: day(item.duration.lastAt) })}
                    </span>
                  )}
                </span>
              )}
            </Fact>
            <Fact label={t("edu.pay.priceLabel", "Price")}>
              <span className="tabular-nums">
                {isPaid ? t("edu.pay.perPlace", "{price} a place", { price: priceText }) : priceText}
              </span>
            </Fact>
          </dl>

          {/* Enrol / leave */}
          <div className="mt-4 border-t border-[color:var(--color-border-soft)] pt-4">
            {!signedIn || learners.length === 0 ? (
              <BlockedLine reason={me.enrollBlockedReason ?? ""}>
                {!signedIn && (
                  <Link
                    href={signInHref}
                    className="inline-flex h-9 items-center rounded-full bg-[color:var(--color-brand)] px-4 text-[13px] font-semibold text-[color:var(--color-on-brand)] transition-colors hover:bg-[color:var(--color-brand-hover)]"
                  >
                    {t("edu.signIn", "Sign in")}
                  </Link>
                )}
              </BlockedLine>
            ) : sharedBlock ? (
              <BlockedLine reason={sharedBlock} />
            ) : (
              <>
                <h2 className={EDU_SECTION_LABEL}>{t("edu.family.whoFor", "Who is this for?")}</h2>
                <ul className="mt-2 space-y-2">
                  {learners.map((l) => {
                    const open = consentFor === l.key;
                    return (
                      <li
                        key={l.key}
                        className="rounded-[12px] border border-[color:var(--color-border-soft)] p-3"
                      >
                        <div className="flex flex-wrap items-center gap-3">
                          <EduAvatar name={l.name} url={null} size="sm" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[13.5px] font-semibold">
                              {l.isChild ? l.name : t("edu.family.you", "You")}
                            </p>
                            {l.enrolled ? (
                              <p className="text-[12px] text-[color:var(--color-success-ink)]">
                                {l.isChild
                                  ? t("edu.family.childIsEnrolled", "Enrolled by you")
                                  : t("edu.course.youreEnrolled", "You're enrolled")}
                              </p>
                            ) : l.blockedReason ? (
                              <p className="text-[12px] leading-snug text-[color:var(--color-text-muted)]">
                                {serverText(t, l.blockedReason)}
                              </p>
                            ) : (
                              <p className="text-[12px] text-[color:var(--color-text-subtle)]">
                                {l.isChild
                                  ? t("edu.family.yourChild", "Your child")
                                  : t("edu.family.yourself", "Yourself")}
                              </p>
                            )}
                          </div>
                          {l.enrolled ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setConfirmLeave(l)}
                              disabled={!!busy}
                            >
                              {l.isChild ? t("edu.family.takeOut", "Take out") : t("edu.course.leave", "Leave course")}
                            </Button>
                          ) : !l.blockedReason && !open ? (
                            <Button
                              size="sm"
                              loading={busy === `enroll:${l.key}` || busy === `buy:${l.key}`}
                              disabled={!!busy || (isPaid && !canBuy)}
                              onClick={() => {
                                if (l.isChild) {
                                  setConsentFor(l.key);
                                  setConsent(false);
                                } else if (isPaid) {
                                  void buy(l);
                                } else {
                                  void act("enroll", l);
                                }
                              }}
                            >
                              {isPaid
                                ? t("edu.pay.buyPlace", "Buy a place, {price}", { price: priceText })
                                : t("edu.course.enroll", "Enrol")}
                            </Button>
                          ) : null}
                        </div>

                        {open && (
                          <div className="mt-3 rounded-[12px] bg-[color:var(--color-surface-muted)] p-3">
                            <label className="flex items-start gap-2.5 text-[13px] leading-snug">
                              <input
                                type="checkbox"
                                checked={consent}
                                onChange={(e) => setConsent(e.target.checked)}
                                className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--color-brand)]"
                              />
                              <span>
                                {t(
                                  "edu.family.consent",
                                  "I am this child's parent or guardian and agree to them joining this course.",
                                )}
                              </span>
                            </label>
                            <p className="mt-1.5 pl-[26px] text-[12px] text-[color:var(--color-text-muted)]">
                              {t(
                                "edu.family.consentNote",
                                "The teacher sees {name}'s first name and age, and contacts only you.",
                                { name: l.name },
                              )}
                            </p>
                            {isPaid && (
                              <p className="mt-1 pl-[26px] text-[12px] text-[color:var(--color-text-muted)]">
                                {t("edu.pay.consentPayNote", "Next, you'll pay {price} through Stripe.", {
                                  price: priceText,
                                })}
                              </p>
                            )}
                            <div className="mt-2.5 flex justify-end gap-2">
                              <Button
                                variant="secondary"
                                size="sm"
                                disabled={!!busy}
                                onClick={() => {
                                  setConsentFor(null);
                                  setConsent(false);
                                }}
                              >
                                {t("edu.cancel", "Cancel")}
                              </Button>
                              <Button
                                size="sm"
                                disabled={!consent || (isPaid && !canBuy)}
                                loading={busy === `enroll:${l.key}` || busy === `buy:${l.key}`}
                                onClick={() => void (isPaid ? buy(l) : act("enroll", l))}
                              >
                                {isPaid
                                  ? t("edu.pay.buyFor", "Buy a place for {name}, {price}", {
                                      name: l.name,
                                      price: priceText,
                                    })
                                  : t("edu.family.enrollChild", "Enrol {name}", { name: l.name })}
                              </Button>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {!isPaid ? (
                  <p className="mt-2 text-[12.5px] text-[color:var(--color-text-muted)]">
                    {t("edu.course.free", "Free. You can leave at any time.")}
                  </p>
                ) : !canBuy ? (
                  <p
                    role="status"
                    className="mt-2 rounded-[10px] bg-[color:var(--color-warning-soft)] px-3 py-2 text-[12.5px] text-[color:var(--color-warning-ink)]"
                  >
                    {t(
                      "edu.pay.paymentsOff",
                      "Payments aren't switched on yet. You can't buy a place on this course for now.",
                    )}
                  </p>
                ) : (
                  <p className="mt-2 text-[12.5px] text-[color:var(--color-text-muted)]">
                    {t(
                      "edu.pay.paidNote",
                      "{price} for each learner, paid through Stripe. Card details never touch this site.",
                      { price: priceText },
                    )}
                  </p>
                )}
                {forYoung && !me.isTeacher && (
                  <p className="mt-1 text-[12.5px] text-[color:var(--color-text-muted)]">
                    {children.length === 0
                      ? t("edu.family.noChildrenHint", "Enrolling a child? Add them to your family first.")
                      : t("edu.family.childrenHint", "Children learn through your account. Teachers contact only you.")}{" "}
                    <Link href="/education/family" className="font-medium text-[color:var(--color-brand)] hover:underline">
                      {children.length === 0
                        ? t("edu.family.addChildLink", "Add a child")
                        : t("edu.family.manageLink", "Manage my children")}
                    </Link>
                  </p>
                )}
              </>
            )}

            {(me.isTeacher || me.materialCount !== null) && (
              <div className="mt-3 flex flex-wrap gap-2">
                {me.materialCount !== null && (
                  <Link href={`/education/courses/${encodeURIComponent(item.slug)}/materials`} className={EDU_LINK_BTN}>
                    {t("edu.materials.courseLink", "Learning material ({n})", { n: me.materialCount })}
                  </Link>
                )}
                {insider && (
                  <Link href={`/education/courses/${encodeURIComponent(item.slug)}/assignments`} className={EDU_LINK_BTN}>
                    {t("edu.assign.courseLink", "Assignments and quizzes")}
                  </Link>
                )}
                {me.isTeacher && (
                  <Link href={`/education/teach/${item.id}`} className={EDU_LINK_BTN}>
                    {t("edu.course.manage", "Manage this course")}
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>
      </article>

      {/* Support the teacher: the site's donation flow, paid to the course's teacher. */}
      {item.acceptsDonations && item.paymentsEnabled && item.status === "PUBLISHED" && !me.isTeacher && (
        <section className={`${EDU_CARD} mt-4 flex flex-wrap items-center gap-3 p-5`}>
          <div className="min-w-0 flex-1">
            <h2 className="text-[16px] font-semibold tracking-[-0.01em]">
              {t("edu.pay.supportTitle", "Support this teacher")}
            </h2>
            <p className="mt-0.5 text-[13px] leading-snug text-[color:var(--color-text-muted)]">
              {t("edu.pay.supportBlurb", "Enjoying the course? A donation goes to {name}, who teaches it.", {
                name: item.teacher.name,
              })}
            </p>
          </div>
          <DonateButton courseId={item.id} causeLabel={item.title} signedIn={signedIn} />
        </section>
      )}

      {/* About */}
      <section className={`${EDU_CARD} mt-4 p-5`}>
        <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{t("edu.course.about", "About this course")}</h2>
        <p className="mt-2 whitespace-pre-wrap break-words text-[15px] leading-relaxed"><TranslatedContent kind="course" id={item.id} field="description" text={item.description} /></p>
      </section>

      {/* What you'll learn */}
      {outcomes.length > 0 && (
        <section className={`${EDU_CARD} mt-4 p-5`}>
          <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{t("edu.course.outcomes", "What you'll learn")}</h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {outcomes.map((o, i) => (
              <li key={i} className="flex items-start gap-2 text-[14px] leading-snug">
                <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden className="mt-0.5 shrink-0 text-[color:var(--color-success)]">
                  <path d="M5 10.5l3.2 3L15 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="min-w-0 break-words">{o}</span>
              </li>
            ))}
          </ul>
          {outcomesTr.translated && (
            <p className="mt-2">
              <TranslationToggle state={outcomesTr} />
            </p>
          )}
        </section>
      )}

      <EduBookingPanel item={item} />

      <EduCurriculum courseId={item.id} slug={item.slug} />

      {/* Classes */}
      <section className={`${EDU_CARD} mt-4 p-5`}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{t("edu.course.classes", "Classes")}</h2>
          <span className="text-[12.5px] tabular-nums text-[color:var(--color-text-muted)]">
            {upcoming === 1
              ? t("edu.course.oneUpcoming", "1 upcoming")
              : t("edu.course.nUpcoming", "{n} upcoming", { n: upcoming })}
          </span>
        </div>
        <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)]">
          {zone === item.timezone
            ? t("edu.course.zoneSame", "Times are in your time zone ({zone}), the same as the teacher's.", {
                zone: zoneCity(zone),
              })
            : t("edu.course.zoneDiff", "Times are in your time zone ({zone}). The teacher is in {teacherZone}.", {
                zone: zoneCity(zone),
                teacherZone: zoneCity(item.timezone),
              })}
        </p>

        {sessions.length === 0 ? (
          <p className="mt-4 text-[13px] text-[color:var(--color-text-muted)]">
            {t("edu.course.noClasses", "No classes are scheduled yet.")}
          </p>
        ) : (
          <ul className="mt-4 space-y-2">
            {sessions.map((s) => (
              <SessionRow
                key={s.id}
                session={s}
                teacherZone={item.timezone}
                showClassroomNote={showRoomNote}
                teacherView={me.isTeacher}
                classHref={insider ? classHref(s.id) : null}
                footer={
                  <JoinClass
                    courseId={item.id}
                    session={s}
                    learners={joinLearners}
                    isTeacher={me.isTeacher}
                    notify={notify}
                  />
                }
              />
            ))}
          </ul>
        )}
      </section>

      <CourseReviews courseId={item.id} signedIn={signedIn} onSummary={setRating} />

      {confirmLeave && isPaid && (
        <PaidLeaveDialog
          title={
            confirmLeave.isChild
              ? t("edu.family.takeOutTitle", "Take {name} out of this course?", { name: confirmLeave.name })
              : t("edu.course.leaveTitle", "Leave this course?")
          }
          message={
            confirmLeave.isChild
              ? t(
                  "edu.pay.takeOutBody",
                  "They come off the class list and you stop getting updates for them. To bring them back you'd buy a place again.",
                )
              : t("edu.pay.leaveBody", "You'll stop getting updates about its classes. To come back you'd buy a place again.")
          }
          confirmLabel={confirmLeave.isChild ? t("edu.family.takeOut", "Take out") : t("edu.course.leave", "Leave course")}
          loading={busy === `leave:${confirmLeave.key}`}
          onConfirm={() => void act("leave", confirmLeave)}
          onCancel={() => setConfirmLeave(null)}
        />
      )}

      {confirmLeave && !isPaid && (
        <ConfirmDialog
          title={
            confirmLeave.isChild
              ? t("edu.family.takeOutTitle", "Take {name} out of this course?", { name: confirmLeave.name })
              : t("edu.course.leaveTitle", "Leave this course?")
          }
          message={
            confirmLeave.isChild
              ? t(
                  "edu.family.takeOutBody",
                  "They come off the class list and you stop getting updates for them. You can enrol them again while it has room.",
                )
              : t("edu.course.leaveBody", "You'll stop getting updates about its classes. You can enrol again while it has room.")
          }
          confirmLabel={confirmLeave.isChild ? t("edu.family.takeOut", "Take out") : t("edu.course.leave", "Leave course")}
          cancelLabel={t("edu.cancel", "Cancel")}
          loading={busy === `leave:${confirmLeave.key}`}
          onConfirm={() => void act("leave", confirmLeave)}
          onCancel={() => setConfirmLeave(null)}
        />
      )}

      {toast}
    </>
  );
}

/**
 * The leave dialog for a paid course. ConfirmDialog takes plain text,
 * and this one needs a link: leaving doesn't refund (question 1.5),
 * refunds go through support. Same look as ConfirmDialog.
 */
function PaidLeaveDialog({
  title,
  message,
  confirmLabel,
  loading,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  loading: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = useT();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [loading, onCancel]);

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={loading ? undefined : onCancel} />
      <div className="relative w-full rounded-t-2xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)] p-5 shadow-[var(--shadow-elevated)] sm:max-w-sm sm:rounded-2xl">
        <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{title}</h2>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-[color:var(--color-text-muted)]">{message}</p>
        <p className="mt-3 rounded-[10px] bg-[color:var(--color-warning-soft)] px-3 py-2 text-[13px] leading-relaxed text-[color:var(--color-warning-ink)]">
          <TRich
            text={t("edu.pay.noRefund", "Leaving doesn't refund your payment. {contact} if you need a refund.")}
            vars={{
              contact: (
                <Link href="/contact" className="font-semibold underline underline-offset-2">
                  {t("edu.pay.contactSupport", "Contact support")}
                </Link>
              ),
            }}
          />
        </p>
        <div className="mt-5 flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onCancel} disabled={loading}>
            {t("edu.cancel", "Cancel")}
          </Button>
          <Button variant="danger" className="flex-1" loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className={EDU_SECTION_LABEL}>{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}

/** A reason nobody can enrol, with an optional action beside it. */
function BlockedLine({ reason, children }: { reason: string; children?: React.ReactNode }) {
  const t = useT();
  return (
    <div className="flex flex-wrap items-center gap-3">
      {reason && (
        <p className="flex items-start gap-1.5 text-[13px] leading-snug text-[color:var(--color-text-muted)]">
          <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden className="mt-0.5 shrink-0">
            <circle cx="10" cy="10" r="7.5" stroke="currentColor" strokeWidth="1.4" />
            <path d="M10 9v4.5M10 6.5v.01" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          <span>{serverText(t, reason)}</span>
        </p>
      )}
      {children}
    </div>
  );
}
