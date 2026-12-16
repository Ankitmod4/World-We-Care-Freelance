"use client";

/**
 * The live classroom on a class page (lib/classroom, "the live classroom"):
 *
 *  • useClassPresence: the heartbeat. POST …/presence when the page opens,
 *    then every 20 seconds while the tab is visible (and at once when it
 *    comes back). It keeps "in class now" (seen in the last minute) true
 *    and brings back who is in class, raised hands, and whether the
 *    teacher muted or removed the viewer's learners;
 *  • ClassLearnerBar (learners): how many are in class, Raise / Lower hand
 *    for each learner who joined, and the teacher's mute or removal;
 *  • ClassParticipantsPanel (the teacher): everyone who joined, raised
 *    hands first and highlighted, then in class now, then who left, then
 *    removed. Lower a hand, mute / unmute in the chat, remove from this
 *    class (an optional reason; they're told) and let back in;
 *  • RemovedFromClass: what a learner sees instead of the class once the
 *    teacher removed them (the page closes on the next heartbeat).
 */

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import Link from "next/link";
import type { ClassParticipantDto, ClassPresenceDto } from "@/lib/classroom";
import { Button } from "@/components/ui/button";
import { useLocale, useT } from "./locale-context";
import { EDU_CARD, EDU_PRIMARY_LINK, EduEmpty, formatWhen, useViewerZone } from "./edu-parts";
import { eduFetch } from "./edu-extra-parts";

const REASON_MAX = 300;

/** The heartbeat. Returns the latest presence, a setter (for answers to the actions) and a beat-now. */
export function useClassPresence(
  base: string,
  initial: ClassPresenceDto,
): [ClassPresenceDto, Dispatch<SetStateAction<ClassPresenceDto>>, () => Promise<void>] {
  const t = useT();
  const [presence, setPresence] = useState<ClassPresenceDto>(initial);
  const beat = useCallback(async () => {
    const r = await eduFetch<ClassPresenceDto>(t, `${base}/presence`, { method: "POST" });
    if (r.ok && r.data) setPresence(r.data);
  }, [base, t]);
  const every = (initial.heartbeatSec || 20) * 1000;
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (!timer) timer = setInterval(() => void beat(), every);
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    const onVis = () => {
      if (document.visibilityState === "visible") {
        void beat();
        start();
      } else stop();
    };
    if (document.visibilityState === "visible") {
      void beat();
      start();
    }
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [beat, every]);
  return [presence, setPresence, beat];
}

/** Learners: who is in class, Raise / Lower hand, and the teacher's mute or removal. */
export function ClassLearnerBar({
  base,
  presence,
  setPresence,
  notify,
}: {
  base: string;
  presence: ClassPresenceDto;
  setPresence: (p: ClassPresenceDto) => void;
  notify: (msg: string) => void;
}) {
  const t = useT();
  const [busy, setBusy] = useState<string | null>(null);
  const several = presence.mine.length > 1;
  const canHand = presence.isOn;
  const joined = presence.mine.filter((m) => m.joined && !m.removed);

  const hand = async (key: string, raised: boolean) => {
    setBusy(key);
    const r = await eduFetch<ClassPresenceDto>(t, `${base}/hand`, { body: { learner: key, raised } });
    setBusy(null);
    if (!r.ok || !r.data) return notify(r.error ?? "");
    setPresence(r.data);
  };

  const muted = presence.mine.filter((m) => m.muted && !m.removed);
  const removed = presence.mine.filter((m) => m.removed);
  if (!presence.isOn && !muted.length && !removed.length) return null;

  return (
    <section className={`${EDU_CARD} mb-4 space-y-2.5 p-4`} aria-label={t("edu.live.barLabel", "In class")}>
      {presence.isOn && (
        <p className="flex items-center gap-2 text-[13px] text-[color:var(--color-text-muted)]">
          <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden>
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[color:var(--color-success)] opacity-60" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[color:var(--color-success)]" />
          </span>
          <span className="tabular-nums">
            {presence.inClass === 1
              ? t("edu.live.inClassOne", "1 student in class now")
              : t("edu.live.inClassMany", "{n} students in class now", { n: presence.inClass })}
          </span>
        </p>
      )}

      {canHand && joined.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {joined.map((m) => (
            <Button
              key={m.key}
              size="sm"
              variant={m.handRaised ? "primary" : "secondary"}
              loading={busy === m.key}
              disabled={busy !== null}
              aria-pressed={m.handRaised}
              onClick={() => void hand(m.key, !m.handRaised)}
            >
              <HandIcon />
              <span className="ml-1.5">
                {m.handRaised
                  ? several
                    ? t("edu.live.lowerFor", "Lower {name}'s hand", { name: m.isChild ? m.name : t("edu.family.you", "You") })
                    : t("edu.live.lower", "Lower hand")
                  : several
                    ? t("edu.live.raiseFor", "Raise hand for {name}", { name: m.isChild ? m.name : t("edu.family.you", "You") })
                    : t("edu.live.raise", "Raise hand")}
              </span>
            </Button>
          ))}
        </div>
      )}
      {canHand && joined.some((m) => m.handRaised) && (
        <p className="text-[12.5px] text-[color:var(--color-text-muted)]">
          {t("edu.live.handUp", "The teacher can see your raised hand.")}
        </p>
      )}
      {canHand && joined.length === 0 && removed.length === 0 && (
        <p className="text-[12.5px] text-[color:var(--color-text-muted)]">
          {t("edu.live.joinToRaise", "Join the class to raise your hand.")}
        </p>
      )}

      {muted.map((m) => (
        <p key={`mute:${m.key}`} className="rounded-[10px] bg-[color:var(--color-warning-soft)] px-3 py-2 text-[12.5px] text-[color:var(--color-warning-ink)]">
          {m.isChild
            ? t("edu.live.mutedChild", "The teacher has muted {name} in this class's chat.", { name: m.name })
            : t("edu.live.mutedSelf", "The teacher has muted you in this class's chat. You can still read it.")}
        </p>
      ))}
      {removed.map((m) => (
        <p key={`rm:${m.key}`} className="rounded-[10px] bg-[color:var(--color-danger-soft)] px-3 py-2 text-[12.5px] text-[color:var(--color-danger-ink)]">
          {m.isChild
            ? t("edu.live.removedChild", "The teacher removed {name} from this class.", { name: m.name })
            : t("edu.live.removedSelf", "The teacher removed you from this class.")}
          {m.removedReason ? ` ${t("edu.live.reason", "Reason: {reason}", { reason: m.removedReason })}` : ""}
        </p>
      ))}
    </section>
  );
}

/** What a removed learner sees instead of the class. */
export function RemovedFromClass({ presence, courseHref }: { presence: ClassPresenceDto; courseHref: string }) {
  const t = useT();
  const only = presence.mine.length === 1 ? presence.mine[0] : null;
  const reason = presence.mine.find((m) => m.removedReason)?.removedReason ?? null;
  return (
    <EduEmpty
      title={t("edu.live.removedTitle", "You've left this class")}
      blurb={
        (only?.isChild
          ? t("edu.live.removedBlurbChild", "The teacher removed {name} from this class, so they can't rejoin it. They're still enrolled in the course.", { name: only.name })
          : t("edu.live.removedBlurb", "The teacher removed you from this class, so you can't rejoin it. You're still enrolled in the course.")) +
        (reason ? ` ${t("edu.live.reason", "Reason: {reason}", { reason })}` : "")
      }
    >
      <Link href={courseHref} className={EDU_PRIMARY_LINK}>
        {t("edu.materials.toCourse", "Go to the course")}
      </Link>
    </EduEmpty>
  );
}

type Group = "hand" | "in" | "left" | "removed";

function groupOf(p: ClassParticipantDto): Group {
  return p.removed ? "removed" : p.handRaisedAt ? "hand" : p.inClass ? "in" : "left";
}

/** The teacher: who is in class, raised hands first, with the controls. */
export function ClassParticipantsPanel({
  base,
  presence,
  setPresence,
  enrolled,
  recorded,
  notify,
}: {
  base: string;
  presence: ClassPresenceDto;
  setPresence: (p: ClassPresenceDto) => void;
  enrolled: number;
  recorded: boolean;
  notify: (msg: string) => void;
}) {
  const t = useT();
  const zone = useViewerZone();
  const { locale } = useLocale();
  const [busy, setBusy] = useState<string | null>(null);
  const [removing, setRemoving] = useState<ClassParticipantDto | null>(null);
  const list = presence.participants ?? [];

  const act = async (p: ClassParticipantDto, action: "lower" | "mute" | "unmute" | "remove" | "readmit", reason?: string): Promise<string | null> => {
    setBusy(`${action}:${p.enrollmentId}`);
    const r = await eduFetch<ClassPresenceDto>(t, `${base}/participants`, {
      body: { action, enrollmentId: p.enrollmentId, ...(reason ? { reason } : {}) },
    });
    setBusy(null);
    if (!r.ok || !r.data) return r.error ?? "";
    setPresence(r.data);
    if (action === "remove") notify(t("edu.live.removedDone", "{name} was removed from this class and told.", { name: p.name }));
    if (action === "readmit") notify(t("edu.live.readmitDone", "{name} can rejoin this class.", { name: p.name }));
    return null;
  };

  const run = async (p: ClassParticipantDto, action: "lower" | "mute" | "unmute" | "readmit") => {
    const err = await act(p, action);
    if (err) notify(err);
  };

  const heading: Record<Group, string> = {
    hand: t("edu.live.groupHands", "Raised hands"),
    in: t("edu.live.groupIn", "In class now"),
    left: t("edu.live.groupLeft", "Joined earlier, left"),
    removed: t("edu.live.groupRemoved", "Removed from this class"),
  };

  return (
    <section className={`${EDU_CARD} p-4`}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{t("edu.live.participants", "Students in this class")}</h2>
        <span className="text-[12.5px] tabular-nums text-[color:var(--color-text-muted)]">
          {t("edu.live.counts", "{in} in class now · {joined} of {total} joined", { in: presence.inClass, joined: list.length, total: enrolled })}
        </span>
      </div>
      {presence.handsRaised > 0 && (
        <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[color:var(--color-brand-tint)] px-2.5 py-1 text-[12.5px] font-semibold text-[color:var(--color-brand-ink)]">
          <HandIcon />
          {presence.handsRaised === 1
            ? t("edu.live.handsOne", "1 raised hand")
            : t("edu.live.handsMany", "{n} raised hands", { n: presence.handsRaised })}
        </p>
      )}
      {list.length === 0 ? (
        <p className="mt-2 text-[13px] text-[color:var(--color-text-muted)]">{t("edu.classroom.nobodyYet", "Nobody has joined yet.")}</p>
      ) : (
        <ul className="mt-2">
          {list.map((p, i) => {
            const g = groupOf(p);
            const first = i === 0 || groupOf(list[i - 1]) !== g;
            const when = p.inClass
              ? t("edu.live.joinedAt", "Joined {time}", { time: formatWhen(p.joinedAt, zone, locale, { timeOnly: true }) })
              : p.lastSeenAt
                ? t("edu.live.lastSeen", "Last seen {time}", { time: formatWhen(p.lastSeenAt, zone, locale, { timeOnly: true }) })
                : t("edu.live.joinedAt", "Joined {time}", { time: formatWhen(p.joinedAt, zone, locale, { timeOnly: true }) });
            return (
              <li key={p.enrollmentId}>
                {first && (
                  <p className="mb-1 mt-3 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[color:var(--color-text-subtle)]">
                    {heading[g]}
                  </p>
                )}
                <div
                  className={
                    "mb-1.5 rounded-[12px] px-3 py-2.5 " +
                    (g === "hand"
                      ? "border border-[color:var(--color-brand-soft)] bg-[color:var(--color-brand-tint)]"
                      : g === "removed"
                        ? "border border-dashed border-[color:var(--color-border)] opacity-75"
                        : "border border-[color:var(--color-border-soft)]")
                  }
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
                    {g === "in" || g === "hand" ? (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-[color:var(--color-success)]" aria-hidden />
                    ) : (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-[color:var(--color-border)]" aria-hidden />
                    )}
                    <span className="min-w-0 break-words font-semibold">{p.name}</span>
                    {p.parentName && (
                      <span className="text-[12px] text-[color:var(--color-text-muted)]">
                        {t("edu.live.childOf", "{parent}'s child", { parent: p.parentName })}
                      </span>
                    )}
                    {p.handRaisedAt && <Tag tone="brand">{t("edu.live.handRaised", "Hand raised")}</Tag>}
                    {p.muted && !p.removed && <Tag tone="warning">{t("edu.live.muted", "Muted")}</Tag>}
                    {recorded && !p.recordingConsent && <Tag tone="muted">{t("edu.classroom.noConsent", "No recording consent")}</Tag>}
                    <span className="ml-auto tabular-nums text-[11.5px] text-[color:var(--color-text-subtle)]">{when}</span>
                  </div>
                  {p.removed && p.removedReason && (
                    <p className="mt-1 break-words text-[12px] text-[color:var(--color-text-muted)]">
                      {t("edu.live.reason", "Reason: {reason}", { reason: p.removedReason })}
                    </p>
                  )}
                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[12px] font-semibold">
                    {p.handRaisedAt && (
                      <LinkButton disabled={busy !== null} onClick={() => void run(p, "lower")} tone="brand">
                        {t("edu.live.lowerHand", "Lower hand")}
                      </LinkButton>
                    )}
                    {!p.removed && (
                      <LinkButton disabled={busy !== null} onClick={() => void run(p, p.muted ? "unmute" : "mute")}>
                        {p.muted ? t("edu.live.unmute", "Unmute in chat") : t("edu.live.mute", "Mute in chat")}
                      </LinkButton>
                    )}
                    {p.removed ? (
                      <LinkButton disabled={busy !== null} onClick={() => void run(p, "readmit")} tone="brand">
                        {t("edu.live.readmit", "Let back in")}
                      </LinkButton>
                    ) : (
                      <LinkButton disabled={busy !== null} onClick={() => setRemoving(p)} tone="danger">
                        {t("edu.live.remove", "Remove from class")}
                      </LinkButton>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {removing && (
        <RemoveDialog
          name={removing.name}
          loading={busy === `remove:${removing.enrollmentId}`}
          onCancel={() => setRemoving(null)}
          onConfirm={async (reason) => {
            const err = await act(removing, "remove", reason);
            if (!err) setRemoving(null);
            return err;
          }}
        />
      )}
    </section>
  );
}

function RemoveDialog({
  name,
  loading,
  onCancel,
  onConfirm,
}: {
  name: string;
  loading: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => Promise<string | null>;
}) {
  const t = useT();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [loading, onCancel]);
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="remove-learner-title">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={loading ? undefined : onCancel} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          void onConfirm(reason.trim()).then((err) => err && setError(err));
        }}
        className="relative w-full rounded-t-2xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)] p-5 shadow-[var(--shadow-elevated)] sm:max-w-md sm:rounded-2xl"
      >
        <h2 id="remove-learner-title" className="text-[16px] font-semibold tracking-[-0.01em] break-words">
          {t("edu.live.removeTitle", "Remove {name} from this class?", { name })}
        </h2>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-[color:var(--color-text-muted)]">
          {t(
            "edu.live.removeIntro",
            "They leave the class page, can't rejoin this class or post in its chat, and are told (a parent, for a child). They stay enrolled in the course. You can let them back in.",
          )}
        </p>
        <label htmlFor="remove-reason" className="mt-3 block text-[12.5px] font-medium">
          {t("edu.live.reasonLabel", "Reason (optional, they read this)")}
        </label>
        <textarea
          id="remove-reason"
          ref={ref}
          rows={3}
          maxLength={REASON_MAX}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="mt-1 w-full resize-none rounded-[10px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 py-2 text-[14px] outline-none focus:border-[color:var(--color-brand)]"
        />
        {error && (
          <p role="alert" className="mt-1 text-[12.5px] text-[color:var(--color-danger-ink)]">
            {error}
          </p>
        )}
        <div className="mt-4 flex gap-2">
          <Button type="button" variant="secondary" className="flex-1" onClick={onCancel} disabled={loading}>
            {t("edu.cancel", "Cancel")}
          </Button>
          <Button type="submit" variant="danger" className="flex-1" loading={loading}>
            {t("edu.live.removeConfirm", "Remove")}
          </Button>
        </div>
      </form>
    </div>
  );
}

function LinkButton({ tone, disabled, onClick, children }: { tone?: "brand" | "danger"; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  const color =
    tone === "brand" ? "text-[color:var(--color-brand)]" : tone === "danger" ? "text-[color:var(--color-danger-ink)]" : "text-[color:var(--color-text-muted)]";
  return (
    <button type="button" disabled={disabled} onClick={onClick} className={`${color} hover:underline disabled:opacity-50`}>
      {children}
    </button>
  );
}

function Tag({ tone, children }: { tone: "brand" | "warning" | "muted"; children: React.ReactNode }) {
  const cls =
    tone === "brand"
      ? "bg-[color:var(--color-brand)] text-[color:var(--color-on-brand)]"
      : tone === "warning"
        ? "bg-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)]"
        : "bg-[color:var(--color-surface-muted)] text-[color:var(--color-text-muted)]";
  return <span className={`inline-flex shrink-0 items-center rounded-full px-1.5 py-px text-[10.5px] font-semibold ${cls}`}>{children}</span>;
}

/** A raised hand (line drawing). */
function HandIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden className="shrink-0">
      <path
        d="M8 11V5.5a1.5 1.5 0 0 1 3 0V10m0-5.5V4a1.5 1.5 0 0 1 3 0v6m0-4.5a1.5 1.5 0 0 1 3 0V12m0-3.5a1.5 1.5 0 0 1 3 0V15a7 7 0 0 1-7 7h-.6a7 7 0 0 1-5.5-2.7L4.3 15.6a1.6 1.6 0 0 1 2.4-2.1L8 15"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
