"use client";

/** Everything the member sent in, with Edit and the way to take each one back. */

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { EndAction, Submission, SubmissionKind } from "@/lib/submissions";
import { serverText } from "@/lib/i18n-core";
import { timeAgo } from "@/lib/time-ago";
import { ConfirmDialog } from "./confirm-dialog";
import { useT } from "./locale-context";
import { SiteShell, type ShellViewer } from "./site-shell";

const FORM: Record<SubmissionKind, string> = {
  event: "/events/new",
  petition: "/petitions/new",
  campaign: "/campaigns/new",
  place: "/places/new",
  hero: "/town-heroes/new",
};

const STATE_CLASS: Record<Submission["state"], string> = {
  review: "bg-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)]",
  rejected: "bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger-ink)]",
  live: "bg-[color:var(--color-success-soft)] text-[color:var(--color-success-ink)]",
  ended: "bg-[color:var(--color-surface-muted)] text-[color:var(--color-text-muted)]",
};

export function SubmissionsClient({ viewer, submissions }: { viewer: ShellViewer; submissions: Submission[] }) {
  const t = useT();
  const router = useRouter();
  const [ending, setEnding] = useState<Submission | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const kinds: Record<SubmissionKind, string> = {
    event: t("submissions.event", "Event"),
    petition: t("submissions.petition", "Petition"),
    campaign: t("submissions.campaign", "Campaign"),
    place: t("submissions.place", "Place"),
    hero: t("submissions.hero", "Town hero"),
  };
  const states: Record<Submission["state"], string> = {
    review: t("submissions.review", "In review"),
    rejected: t("submissions.rejected", "Not approved"),
    live: t("submissions.live", "Public"),
    ended: t("submissions.ended", "Ended"),
  };
  const ends: Record<EndAction, { button: string; title: string; message: string }> = {
    delete: {
      button: t("common.delete", "Delete"),
      title: t("submissions.deleteTitle", "Delete this?"),
      message: t("submissions.deleteMessage", "It's deleted for good, with its photos."),
    },
    cancel: {
      button: t("submissions.cancelEvent", "Cancel event"),
      title: t("submissions.cancelTitle", "Cancel this event?"),
      message: t("submissions.cancelMessage", "Everyone going will be told. This can't be undone."),
    },
    close: {
      button: t("submissions.close", "Close petition"),
      title: t("submissions.closeTitle", "Close this petition?"),
      message: t("submissions.closeMessage", "It stops taking signatures for good. The ones it has are kept."),
    },
    withdraw: {
      button: t("submissions.withdraw", "Withdraw"),
      title: t("submissions.withdrawTitle", "Withdraw this?"),
      message: t("submissions.withdrawMessage", "It's taken off the site for good."),
    },
  };

  const end = async (s: Submission) => {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/user/submissions/${s.kind}/${s.id}`, { method: "DELETE" }).catch(() => null);
    const d = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
    if (!res?.ok) setError(serverText(t, d?.error) || t("submissions.failed", "That didn't work. Try again."));
    setBusy(false);
    setEnding(null);
    router.refresh();
  };

  return (
    <SiteShell viewer={viewer}>
      <h1 className="text-[22px] font-semibold tracking-[-0.02em]">{t("submissions.title", "My submissions")}</h1>
      <p className="mt-0.5 text-[13.5px] text-[color:var(--color-text-muted)]">
        {t("submissions.subtitle", "Edit, withdraw or check on what you've sent in.")}
      </p>
      {error && (
        <p role="alert" className="mt-3 text-[13px] text-[color:var(--color-danger)]">
          {error}
        </p>
      )}

      {submissions.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] px-5 py-10 text-center text-[13.5px] text-[color:var(--color-text-muted)] shadow-card">
          {t("submissions.empty", "Events, petitions, campaigns, places and town heroes you send in show up here.")}
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {submissions.map((s) => (
            <li
              key={`${s.kind}-${s.id}`}
              className="rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] p-4 shadow-card"
            >
              <p className="flex flex-wrap items-center gap-2 text-[12px] text-[color:var(--color-text-subtle)]">
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATE_CLASS[s.state]}`}>{states[s.state]}</span>
                {kinds[s.kind]} · {timeAgo(t, s.createdAt)}
              </p>
              <p className="mt-1.5 break-words text-[15px] font-semibold">
                {s.url ? (
                  <Link href={s.url} className="hover:text-[color:var(--color-brand)]">
                    {s.title}
                  </Link>
                ) : (
                  s.title
                )}
              </p>
              {s.note && (
                <p className="mt-1 text-[13px] text-[color:var(--color-text-muted)]">
                  {t("submissions.reason", "Reason: {reason}", { reason: s.note })}
                </p>
              )}
              {(s.canEdit || s.endAction) && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {s.canEdit && (
                    <Link href={`${FORM[s.kind]}?edit=${s.id}`}>
                      <Button size="sm" variant="secondary">
                        {s.state === "live" ? t("submissions.changeTimePlace", "Change time or place") : t("common.edit", "Edit")}
                      </Button>
                    </Link>
                  )}
                  {s.endAction && (
                    <Button size="sm" variant="ghost" onClick={() => setEnding(s)}>
                      {ends[s.endAction].button}
                    </Button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {ending?.endAction && (
        <ConfirmDialog
          title={ends[ending.endAction].title}
          message={ends[ending.endAction].message}
          confirmLabel={ends[ending.endAction].button}
          cancelLabel={t("submissions.keep", "Keep it")}
          loading={busy}
          onConfirm={() => void end(ending)}
          onCancel={() => setEnding(null)}
        />
      )}
    </SiteShell>
  );
}
