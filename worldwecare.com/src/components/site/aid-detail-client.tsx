"use client";

/**
 * /cavalry/requests/[id]: one help request or incident report.
 *
 * Where every AID_UPDATE notification lands. Public, like the list;
 * what a viewer may do comes from `item.me`, worked out on the server
 * (src/lib/aid-requests.ts), never re-derived here:
 *  • volunteerBlockedReason  null → show "Offer to help" / "Respond";
 *                            otherwise show the sentence as a note.
 *  • canUpdate               the add-update box.
 *  • canChangeStatus/canEdit the author's controls.
 *  • canReport/reported      the report link.
 *
 * Every action returns the whole request again, so the page simply
 * replaces what it has with what came back.
 */

import { useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import type { AidRequestDetail, AidVolunteerDto } from "@/lib/aid-requests";
import { AID_LIMITS } from "@/lib/aid-kinds";
import { serverText } from "@/lib/i18n-core";
import { timeAgo } from "@/lib/time-ago";
import { Img } from "@/components/ui/img";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { EntryImage } from "./photo-attach";
import { ConfirmDialog } from "./confirm-dialog";
import { ReportModal, type ReportReasonOption } from "./report-modal";
import { VerifiedBadge } from "./live-clients";
import { useToast } from "./confession-parts";
import { useT } from "./locale-context";
import { OwnSensitiveToggle, SensitiveBadge, SensitiveGate } from "./sensitive-gate";
import { AidGiftsSection } from "./aid-gifts";
import {
  AID_CARD,
  AID_SECTION_LABEL,
  AidStatusPill,
  IncidentEmergencyBanner,
  KindChip,
  UrgencyPill,
  aidStatusLabel,
  placeLabel,
  sectionTitle,
  updateRoleLabel,
} from "./aid-parts";

type Item = AidRequestDetail;
type StatusTarget = "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";

const LINK_BTN =
  "inline-flex h-9 items-center gap-1.5 rounded-full border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3.5 text-[13px] font-medium text-[color:var(--color-text)] transition-colors hover:border-[color:var(--color-brand)] hover:text-[color:var(--color-brand)]";

function Avatar({ name, url, size = 40 }: { name: string; url: string | null; size?: number }) {
  const cls = size >= 40 ? "h-10 w-10 text-[13px]" : "h-8 w-8 text-[12px]";
  return url ? (
    <Img src={url} alt="" variant="thumb" className={`${cls} shrink-0 rounded-full object-cover`} />
  ) : (
    <span
      className={`${cls} flex shrink-0 items-center justify-center rounded-full bg-[color:var(--color-brand-soft)] font-semibold text-[color:var(--color-brand-ink)]`}
    >
      {name.trim().slice(0, 2).toUpperCase() || "?"}
    </span>
  );
}

function MessageIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M4 6.5A1.5 1.5 0 015.5 5h13A1.5 1.5 0 0120 6.5v9a1.5 1.5 0 01-1.5 1.5H9l-4 3.2V17H5.5A1.5 1.5 0 014 15.5v-9z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function AidDetailClient({ item: initial, signedIn }: { item: Item; signedIn: boolean }) {
  const t = useT();
  const [toast, notify] = useToast();
  const [item, setItem] = useState<Item>(initial);
  const [busy, setBusy] = useState<string | null>(null);

  const incident = item.section === "FIRST_RESPONDERS";
  const me = item.me;
  const place = placeLabel(item);
  const signInHref = `/login?next=${encodeURIComponent(`/cavalry/requests/${item.id}`)}`;

  /** Run an action that answers with `{item}`; show the server's sentence on failure. */
  const act = async (key: string, url: string, method: "POST" | "DELETE", body?: unknown): Promise<boolean> => {
    if (busy) return false;
    setBusy(key);
    try {
      const res = await fetch(url, {
        method,
        headers: body === undefined ? undefined : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const d = (await res.json().catch(() => ({}))) as { item?: Item | null; error?: string; code?: string };
      // Volunteering or responding needs the Cavalry policy accepted once:
      // read it, accept, and come straight back here.
      if (res.status === 428 && d.code === "CAVALRY_POLICY") {
        window.location.assign(`/cavalry/policy?next=${encodeURIComponent(`/cavalry/requests/${item.id}`)}`);
        return false;
      }
      if (!res.ok || !d.item) {
        notify(serverText(t, d?.error) || t("cavalry.req.actionFailed", "That didn't work. Try again."));
        return false;
      }
      setItem(d.item);
      return true;
    } catch {
      notify(t("cavalry.req.network", "Network error. Try again."));
      return false;
    } finally {
      setBusy(null);
    }
  };
  const base = `/api/user/cavalry/requests/${item.id}`;

  /* ── volunteering ── */
  const [offerMsg, setOfferMsg] = useState("");
  const offer = async () => {
    const ok = await act("offer", `${base}/volunteer`, "POST", offerMsg.trim() ? { message: offerMsg.trim() } : {});
    if (ok) {
      setOfferMsg("");
      notify(
        incident
          ? t("cavalry.req.respondSent", "Thanks. The person who reported it has been told you're responding.")
          : t("cavalry.req.offerSent", "Thanks. Your offer has been sent."),
      );
    }
  };
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const withdraw = async () => {
    const ok = await act("withdraw", `${base}/volunteer`, "DELETE");
    setConfirmWithdraw(false);
    if (ok) notify(t("cavalry.req.withdrawn", "Your offer was withdrawn."));
  };
  const decide = (v: AidVolunteerDto, action: "accept" | "decline") =>
    void act(`decide:${v.id}:${action}`, `${base}/volunteers/${v.id}`, "POST", { action });

  /* ── updates ── */
  const [updateBody, setUpdateBody] = useState("");
  const postUpdate = async () => {
    const ok = await act("update", `${base}/updates`, "POST", { body: updateBody.trim() });
    if (ok) setUpdateBody("");
  };
  const [deleteUpdate, setDeleteUpdate] = useState<string | null>(null);
  const removeUpdate = async () => {
    if (!deleteUpdate) return;
    await act("deleteUpdate", `${base}/updates/${deleteUpdate}`, "DELETE");
    setDeleteUpdate(null);
  };

  /* ── status ── */
  const [statusTarget, setStatusTarget] = useState<StatusTarget | null>(null);
  const [statusNote, setStatusNote] = useState("");
  const changeStatus = async () => {
    if (!statusTarget) return;
    const ok = await act("status", `${base}/status`, "POST", {
      status: statusTarget,
      ...(statusNote.trim() ? { note: statusNote.trim() } : {}),
    });
    if (ok) {
      setStatusTarget(null);
      setStatusNote("");
    }
  };
  const active = item.status === "OPEN" || item.status === "IN_PROGRESS";
  const statusChoices: { value: StatusTarget; label: string }[] = active
    ? [
        item.status === "OPEN"
          ? { value: "IN_PROGRESS", label: t("cavalry.req.markInProgress", "In progress") }
          : { value: "OPEN", label: t("cavalry.req.markOpen", "Back to open") },
        { value: "RESOLVED", label: t("cavalry.req.markResolved", "Resolved") },
        { value: "CLOSED", label: t("cavalry.req.markClosed", "Close") },
      ]
    : item.status === "RESOLVED" || item.status === "CLOSED"
      ? [{ value: "OPEN", label: t("cavalry.req.reopen", "Reopen") }]
      : [];

  /* ── report ── */
  const [reporting, setReporting] = useState(false);
  const reasons: ReportReasonOption[] = [
    {
      value: "MISLEADING",
      label: t("cavalry.req.reason.misleading", "Misleading or fake"),
      hint: t("cavalry.req.reason.misleadingHint", "Not a real need, or not what it says."),
    },
    {
      value: "UNSAFE",
      label: t("cavalry.req.reason.unsafe", "Unsafe"),
      hint: t("cavalry.req.reason.unsafeHint", "Could put someone in danger."),
    },
    {
      value: "PRIVACY",
      label: t("cavalry.req.reason.privacy", "Privacy"),
      hint: t("cavalry.req.reason.privacyHint", "Shares someone's address, photo or personal details."),
    },
    {
      value: "SPAM",
      label: t("cavalry.req.reason.spam", "Spam or a scam"),
      hint: t("cavalry.req.reason.spamHint", "Ads, fundraising scams, or repeated posts."),
    },
    {
      value: "OTHER",
      label: t("cavalry.req.reason.other", "Other"),
      hint: t("cavalry.req.reason.otherHint", "Something else a moderator should see."),
    },
  ];

  const mapHref =
    item.lat !== null && item.lng !== null
      ? `https://www.openstreetmap.org/?mlat=${item.lat}&mlon=${item.lng}#map=14/${item.lat}/${item.lng}`
      : null;

  const accepted = item.volunteers.filter((v) => v.status === "ACCEPTED");
  const offers = item.volunteers.filter((v) => v.status === "OFFERED");
  const declined = item.volunteers.filter((v) => v.status === "DECLINED");
  const myOffer = me.volunteer && (me.volunteer.status === "OFFERED" || me.volunteer.status === "ACCEPTED") ? me.volunteer : null;

  return (
    <>
      <nav className="mb-3 text-[13px]">
        <Link href={`/cavalry/requests?section=${item.section}`} className="text-[color:var(--color-brand)] hover:underline">
          {incident ? t("cavalry.req.backIncidents", "← Incidents") : t("cavalry.req.backRequests", "← Help requests")}
        </Link>
      </nav>

      {incident && <IncidentEmergencyBanner emergency={item.emergency} />}

      {item.status === "PENDING" && (
        <div role="status" className="mb-3 rounded-[14px] bg-[color:var(--color-warning-soft)] px-4 py-3 text-[13px] text-[color:var(--color-warning-ink)]">
          <p className="font-semibold">{t("cavalry.req.pendingTitle", "Waiting for a moderator")}</p>
          <p className="mt-0.5 leading-relaxed">
            {t(
              "cavalry.req.pendingBlurb",
              "Something in it matched our word filter, so a moderator will take a quick look before it appears. Only you can see it for now.",
            )}
          </p>
        </div>
      )}

      <article className={`${AID_CARD} p-5`}>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={AID_SECTION_LABEL}>{sectionTitle(t, item.section)}</span>
          <span aria-hidden className="text-[color:var(--color-text-subtle)]">·</span>
          <KindChip kind={item.kind} />
          <UrgencyPill urgency={item.urgency} />
          <AidStatusPill status={item.status} />
          {item.sensitive && <SensitiveBadge />}
        </div>

        <h1 className="mt-2.5 text-[21px] font-semibold leading-snug tracking-[-0.02em]">{item.title}</h1>

        <div className="mt-3 flex items-center gap-2.5">
          <Avatar name={item.authorName} url={item.author?.avatarUrl ?? null} />
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-1.5">
              {item.author ? (
                <Link href={`/u/${item.author.id}`} className="truncate text-[14px] font-semibold hover:text-[color:var(--color-brand)]">
                  {item.authorName}
                </Link>
              ) : (
                <span className="truncate text-[14px] font-semibold">{item.authorName}</span>
              )}
              {item.author && <VerifiedBadge kinds={item.author.verified} compact />}
            </p>
            <p className="text-[12px] text-[color:var(--color-text-subtle)]">{timeAgo(t, item.createdAt)}</p>
          </div>
        </div>

        {/* Signed out and sensitive: the server left the photo out, so the gate shows "Sign in to see this". */}
        {(item.photoUrl || item.contentGate === "SIGN_IN") && (
          <SensitiveGate gate={item.contentGate} signInNext={`/cavalry/requests/${item.id}`}>
            {item.photoUrl && <EntryImage src={item.photoUrl} whole />}
          </SensitiveGate>
        )}

        <p className="mt-3 whitespace-pre-wrap break-words text-[15px] leading-relaxed">{item.body}</p>

        <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-[color:var(--color-border-soft)] pt-3 text-[13px] sm:grid-cols-2">
          <div>
            <dt className={AID_SECTION_LABEL}>{t("cavalry.req.where", "Where")}</dt>
            <dd className="mt-1">
              {place ?? <span className="text-[color:var(--color-text-muted)]">{t("cavalry.req.noPlace", "Not given")}</span>}
              {mapHref && (
                <>
                  {" · "}
                  <a href={mapHref} target="_blank" rel="noopener noreferrer" className="font-medium text-[color:var(--color-brand)] hover:underline">
                    {t("cavalry.req.onMap", "Map")}
                  </a>
                </>
              )}
              <span className="mt-0.5 block text-[11.5px] text-[color:var(--color-text-subtle)]">
                {t("cavalry.req.roundedNote", "Approximate, to about 1 km.")}
              </span>
            </dd>
          </div>
          <div>
            <dt className={AID_SECTION_LABEL}>
              {incident ? t("cavalry.req.respondersHeading", "Responders") : t("cavalry.req.volunteersHeading", "Volunteers")}
            </dt>
            <dd className="mt-1 tabular-nums">
              {item.volunteersNeeded > 0
                ? incident
                  ? t("cavalry.req.respondersOf", "{n} of {needed} responders", { n: item.volunteerCount, needed: item.volunteersNeeded })
                  : t("cavalry.req.volunteersOf", "{n} of {needed} volunteers", { n: item.volunteerCount, needed: item.volunteersNeeded })
                : incident
                  ? t("cavalry.req.nResponders", "{n} responding", { n: item.volunteerCount })
                  : t("cavalry.req.notAsking", "Not asking for volunteers")}
            </dd>
          </div>
        </dl>

        {item.liveStream && (
          <Link
            href={`/live/${encodeURIComponent(item.liveStream.slug)}`}
            className="mt-3 flex items-center gap-2.5 rounded-[12px] border border-[color:var(--color-border)] px-3.5 py-2.5 transition-colors hover:border-[color:var(--color-brand)]"
          >
            {item.liveStream.status === "LIVE" ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[color:var(--color-danger)] px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[color:var(--color-on-danger)]">
                {t("cavalry.req.liveNow", "Live")}
              </span>
            ) : (
              <span className="shrink-0 rounded-full bg-[color:var(--color-surface-muted)] px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[color:var(--color-text-muted)]">
                {t("cavalry.req.broadcast", "Broadcast")}
              </span>
            )}
            <span className="min-w-0 truncate text-[13.5px] font-medium">{item.liveStream.title}</span>
          </Link>
        )}

        {/* The author's controls, and the report link for everyone else. */}
        {(me.canEdit || me.canChangeStatus || me.canReport || item.isOwn) && (
          <div className="mt-4 border-t border-[color:var(--color-border-soft)] pt-3">
            <div className="flex flex-wrap items-center gap-2">
              {me.canEdit && (
                <Link href={`/cavalry/requests/${item.id}/edit`} className={LINK_BTN}>
                  {t("cavalry.req.edit", "Edit")}
                </Link>
              )}
              {item.isOwn && (
                <OwnSensitiveToggle
                  kind="aid"
                  id={item.id}
                  sensitive={item.sensitive}
                  locked={item.sensitiveLocked}
                  buttonClassName={LINK_BTN}
                  onChanged={(r) => {
                    setItem((i) => ({ ...i, sensitive: r.sensitive, sensitiveLocked: r.sensitiveLocked }));
                    notify(
                      r.sensitive
                        ? t("content.sensitive.added", "Content warning added.")
                        : t("content.sensitive.removed", "Content warning removed."),
                    );
                  }}
                  onError={notify}
                />
              )}
              {me.canChangeStatus &&
                statusChoices.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    aria-pressed={statusTarget === s.value}
                    onClick={() => setStatusTarget(statusTarget === s.value ? null : s.value)}
                    className={
                      LINK_BTN +
                      (statusTarget === s.value ? " border-[color:var(--color-brand)] text-[color:var(--color-brand)]" : "")
                    }
                  >
                    {s.label}
                  </button>
                ))}
              {me.canReport && (
                <span className="ml-auto">
                  {me.reported ? (
                    <span className="text-[12px] text-[color:var(--color-text-subtle)]">
                      {t("cavalry.req.reported", "You reported this")}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setReporting(true)}
                      className="text-[12px] text-[color:var(--color-text-subtle)] hover:text-[color:var(--color-danger)]"
                    >
                      {t("cavalry.req.report", "Report")}
                    </button>
                  )}
                </span>
              )}
            </div>

            {statusTarget && (
              <div className="mt-3 rounded-[12px] border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface-muted)] p-3">
                <p className="text-[13px] font-medium">
                  {t("cavalry.req.statusTo", "Mark as: {status}", { status: aidStatusLabel(t, statusTarget) })}
                </p>
                <Textarea
                  className="mt-2"
                  rows={2}
                  value={statusNote}
                  maxLength={AID_LIMITS.updateMax}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder={t("cavalry.req.statusNotePlaceholder", "Add a note for the people following this (optional)")}
                  aria-label={t("cavalry.req.statusNoteLabel", "Note")}
                />
                <div className="mt-2 flex justify-end gap-2">
                  <Button variant="secondary" size="sm" onClick={() => setStatusTarget(null)} disabled={busy === "status"}>
                    {t("cavalry.req.cancel", "Cancel")}
                  </Button>
                  <Button size="sm" loading={busy === "status"} onClick={() => void changeStatus()}>
                    {t("cavalry.req.confirmStatus", "Confirm")}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </article>

      <AidGiftsSection item={item} signedIn={signedIn} />

      {/* ── volunteers / responders ── */}
      {item.status !== "PENDING" && (
        <section className={`${AID_CARD} mt-4 p-5`}>
          <h2 className="text-[16px] font-semibold tracking-[-0.01em]">
            {incident ? t("cavalry.req.respondersHeading", "Responders") : t("cavalry.req.volunteersHeading", "Volunteers")}
          </h2>
          <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)]">
            {incident
              ? t("cavalry.req.respondRule", "Only verified first responders can respond to incidents.")
              : t("cavalry.req.volunteerRule", "Any member can offer to help when volunteers are wanted. The person who asked chooses whose offer to accept.")}
          </p>

          {item.isOwn ? (
            <>
              {offers.length > 0 && (
                <>
                  <h3 className={`mt-4 mb-2 ${AID_SECTION_LABEL}`}>{t("cavalry.req.offersHeading", "Waiting for your answer")}</h3>
                  <ul className="space-y-2">
                    {offers.map((v) => (
                      <VolunteerRow key={v.id} v={v}>
                        <div className="flex gap-1.5">
                          <Button size="sm" loading={busy === `decide:${v.id}:accept`} disabled={!!busy} onClick={() => decide(v, "accept")}>
                            {t("cavalry.req.accept", "Accept")}
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={busy === `decide:${v.id}:decline`}
                            disabled={!!busy}
                            onClick={() => decide(v, "decline")}
                          >
                            {t("cavalry.req.decline", "Decline")}
                          </Button>
                        </div>
                      </VolunteerRow>
                    ))}
                  </ul>
                </>
              )}
              <h3 className={`mt-4 mb-2 ${AID_SECTION_LABEL}`}>{t("cavalry.req.acceptedHeading", "Accepted")}</h3>
              {accepted.length === 0 ? (
                <p className="text-[13px] text-[color:var(--color-text-muted)]">
                  {offers.length === 0
                    ? t("cavalry.req.noOffersYet", "No offers yet. You'll get a notification when someone offers.")
                    : t("cavalry.req.noneAccepted", "You haven't accepted anyone yet.")}
                </p>
              ) : (
                <ul className="space-y-2">
                  {accepted.map((v) => (
                    <VolunteerRow key={v.id} v={v}>
                      <Link href={`/messages/${v.userId}`} className={LINK_BTN}>
                        <MessageIcon />
                        {t("cavalry.req.message", "Message")}
                      </Link>
                    </VolunteerRow>
                  ))}
                </ul>
              )}
              {declined.length > 0 && (
                <p className="mt-3 text-[12px] text-[color:var(--color-text-subtle)]">
                  {t("cavalry.req.nDeclined", "{n} declined", { n: declined.length })}
                </p>
              )}
            </>
          ) : (
            <>
              {accepted.length > 0 && (
                <ul className="mt-4 space-y-2">
                  {accepted.map((v) => (
                    <VolunteerRow key={v.id} v={v} />
                  ))}
                </ul>
              )}

              <div className="mt-4 border-t border-[color:var(--color-border-soft)] pt-4">
                {!signedIn ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <p className="text-[13px] text-[color:var(--color-text-muted)]">
                      {incident
                        ? t("cavalry.req.signInRespond", "Sign in to respond or to follow updates.")
                        : t("cavalry.req.signInHelp", "Sign in to offer to help.")}
                    </p>
                    <Link
                      href={signInHref}
                      className="inline-flex h-9 items-center rounded-full bg-[color:var(--color-brand)] px-4 text-[13px] font-semibold text-[color:var(--color-on-brand)] transition-colors hover:bg-[color:var(--color-brand-hover)]"
                    >
                      {t("cavalry.req.signIn", "Sign in")}
                    </Link>
                  </div>
                ) : myOffer ? (
                  <div className="space-y-2.5">
                    {myOffer.status === "ACCEPTED" ? (
                      <div className="rounded-[12px] bg-[color:var(--color-success-soft)] px-3.5 py-3 text-[13px] text-[color:var(--color-success-ink)]">
                        <p className="font-semibold">
                          {incident
                            ? t("cavalry.req.acceptedResponder", "You're on it. The person who reported this accepted your response.")
                            : t("cavalry.req.acceptedVolunteer", "Your offer was accepted.")}
                        </p>
                        <p className="mt-0.5">
                          {t("cavalry.req.contactAuthor", "Message {name} to arrange the details. Share exact addresses there, not here.", {
                            name: item.authorName,
                          })}
                        </p>
                      </div>
                    ) : (
                      <p className="text-[13px] text-[color:var(--color-text-muted)]">
                        {t("cavalry.req.offerWaiting", "You offered to help. {name} will get back to you.", { name: item.authorName })}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {myOffer.status === "ACCEPTED" && item.author && (
                        <Link href={`/messages/${item.author.id}`} className={LINK_BTN}>
                          <MessageIcon />
                          {t("cavalry.req.messageName", "Message {name}", { name: item.authorName })}
                        </Link>
                      )}
                      <Button variant="secondary" size="sm" onClick={() => setConfirmWithdraw(true)} disabled={!!busy}>
                        {t("cavalry.req.withdraw", "Withdraw")}
                      </Button>
                    </div>
                  </div>
                ) : me.volunteerBlockedReason ? (
                  <p className="flex items-start gap-1.5 text-[13px] leading-snug text-[color:var(--color-text-muted)]">
                    <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden className="mt-0.5 shrink-0">
                      <circle cx="10" cy="10" r="7.5" stroke="currentColor" strokeWidth="1.4" />
                      <path d="M10 9v4.5M10 6.5v.01" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                    </svg>
                    <span>{serverText(t, me.volunteerBlockedReason)}</span>
                  </p>
                ) : (
                  <div>
                    <Textarea
                      rows={2}
                      value={offerMsg}
                      maxLength={AID_LIMITS.volunteerMessageMax}
                      onChange={(e) => setOfferMsg(e.target.value)}
                      aria-label={t("cavalry.req.offerMessageLabel", "Message (optional)")}
                      placeholder={
                        incident
                          ? t("cavalry.req.respondPlaceholder", "Your role and how soon you can be there (optional)")
                          : t("cavalry.req.offerPlaceholder", "How you can help, and when (optional)")
                      }
                    />
                    <div className="mt-2 flex items-center justify-end gap-3">
                      <span className="text-[11.5px] tabular-nums text-[color:var(--color-text-subtle)]">
                        {offerMsg.length}/{AID_LIMITS.volunteerMessageMax}
                      </span>
                      <Button size="sm" loading={busy === "offer"} onClick={() => void offer()}>
                        {incident ? t("cavalry.req.respond", "Respond") : t("cavalry.req.offer", "Offer to help")}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      )}

      {/* ── updates ── */}
      {item.status !== "PENDING" && (
        <section className={`${AID_CARD} mt-4 p-5`}>
          <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{t("cavalry.req.updatesHeading", "Updates")}</h2>
          <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)]">
            {t(
              "cavalry.req.updatesRule",
              "Updates come from the person who posted this, accepted volunteers, and verified responders or organisations.",
            )}
          </p>

          {item.updates.length === 0 ? (
            <p className="mt-4 text-[13px] text-[color:var(--color-text-muted)]">{t("cavalry.req.noUpdates", "No updates yet.")}</p>
          ) : (
            <ol className="mt-4 space-y-3 border-l-2 border-[color:var(--color-border-soft)] pl-4">
              {item.updates.map((u) => (
                <li key={u.id} className="relative">
                  <span
                    aria-hidden
                    className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-[color:var(--color-surface)] bg-[color:var(--color-brand)]"
                  />
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12.5px]">
                    {u.authorId ? (
                      <Link href={`/u/${u.authorId}`} className="font-semibold hover:text-[color:var(--color-brand)]">
                        {u.authorName}
                      </Link>
                    ) : (
                      <span className="font-semibold">{u.authorName}</span>
                    )}
                    <RoleBadge role={u.authorRole} />
                    <span className="text-[color:var(--color-text-subtle)]">{timeAgo(t, u.createdAt)}</span>
                    {u.canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteUpdate(u.id)}
                        className="ml-auto text-[12px] text-[color:var(--color-text-subtle)] hover:text-[color:var(--color-danger)]"
                      >
                        {t("cavalry.req.deleteUpdate", "Delete")}
                      </button>
                    )}
                  </div>
                  {u.statusChange && (
                    <p className="mt-1 flex items-center gap-1.5 text-[12.5px] text-[color:var(--color-text-muted)]">
                      {t("cavalry.req.statusChanged", "Marked as")} <AidStatusPill status={u.statusChange} />
                    </p>
                  )}
                  {u.body && <p className="mt-1 whitespace-pre-wrap break-words text-[14px] leading-relaxed">{u.body}</p>}
                </li>
              ))}
            </ol>
          )}

          {me.canUpdate && (
            <div className="mt-4 border-t border-[color:var(--color-border-soft)] pt-4">
              <Textarea
                rows={3}
                value={updateBody}
                maxLength={AID_LIMITS.updateMax}
                onChange={(e) => setUpdateBody(e.target.value)}
                aria-label={t("cavalry.req.addUpdateLabel", "Add an update")}
                placeholder={t("cavalry.req.addUpdatePlaceholder", "What's changed? Everyone following this gets a notification.")}
              />
              <div className="mt-2 flex items-center justify-end gap-3">
                <span className="text-[11.5px] tabular-nums text-[color:var(--color-text-subtle)]">
                  {updateBody.length}/{AID_LIMITS.updateMax}
                </span>
                <Button size="sm" loading={busy === "update"} disabled={updateBody.trim().length < 2} onClick={() => void postUpdate()}>
                  {t("cavalry.req.postUpdate", "Post update")}
                </Button>
              </div>
            </div>
          )}
        </section>
      )}

      {confirmWithdraw && (
        <ConfirmDialog
          title={t("cavalry.req.withdrawTitle", "Withdraw your offer?")}
          message={t("cavalry.req.withdrawBody", "The person who asked will no longer see you as helping.")}
          confirmLabel={t("cavalry.req.withdraw", "Withdraw")}
          cancelLabel={t("cavalry.req.cancel", "Cancel")}
          loading={busy === "withdraw"}
          onConfirm={() => void withdraw()}
          onCancel={() => setConfirmWithdraw(false)}
        />
      )}

      {deleteUpdate && (
        <ConfirmDialog
          title={t("cavalry.req.deleteUpdateTitle", "Delete this update?")}
          message={t("cavalry.req.deleteUpdateBody", "It will be removed for everyone.")}
          confirmLabel={t("cavalry.req.deleteUpdate", "Delete")}
          cancelLabel={t("cavalry.req.cancel", "Cancel")}
          loading={busy === "deleteUpdate"}
          onConfirm={() => void removeUpdate()}
          onCancel={() => setDeleteUpdate(null)}
        />
      )}

      {reporting &&
        createPortal(
          <ReportModal
            what="aid"
            endpoint={`${base}/report`}
            reasons={reasons}
            post={{ authorName: item.authorName, isAnonymous: false, body: item.title }}
            onClose={() => setReporting(false)}
            onDone={(duplicate) => {
              setReporting(false);
              setItem((i) => ({ ...i, me: { ...i.me, reported: true } }));
              notify(
                duplicate
                  ? t("cavalry.req.reportDuplicate", "You've already reported this. A moderator will look at it.")
                  : t("cavalry.req.reportThanks", "Thanks. A moderator will review it."),
              );
            }}
            onError={(msg) => {
              setReporting(false);
              notify(msg);
            }}
          />,
          document.body,
        )}

      {toast}
    </>
  );
}

function RoleBadge({ role }: { role: string }) {
  const t = useT();
  const tone =
    role === "AUTHOR"
      ? "bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]"
      : role === "VOLUNTEER"
        ? "bg-[color:var(--color-accent-soft)] text-[color:var(--color-accent-ink)]"
        : role === "ADMIN"
          ? "bg-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)]"
          : "bg-[color:var(--color-success-soft)] text-[color:var(--color-success-ink)]";
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold ${tone}`}>
      {updateRoleLabel(t, role)}
    </span>
  );
}

function VolunteerRow({ v, children }: { v: AidVolunteerDto; children?: React.ReactNode }) {
  const t = useT();
  return (
    <li className="flex flex-wrap items-start gap-3 rounded-[12px] border border-[color:var(--color-border-soft)] p-3">
      <Avatar name={v.name} url={v.avatarUrl} size={32} />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-1.5">
          <Link href={`/u/${v.userId}`} className="truncate text-[13.5px] font-semibold hover:text-[color:var(--color-brand)]">
            {v.name}
          </Link>
          <VerifiedBadge kinds={v.verified} compact />
          <span className="text-[11.5px] text-[color:var(--color-text-subtle)]">{timeAgo(t, v.createdAt)}</span>
        </p>
        {v.message && (
          <p className="mt-1 whitespace-pre-wrap break-words text-[13px] leading-snug text-[color:var(--color-text-muted)]">{v.message}</p>
        )}
      </div>
      {children && <div className="shrink-0">{children}</div>}
    </li>
  );
}
