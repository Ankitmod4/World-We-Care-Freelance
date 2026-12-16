"use client";

/**
 * Money on a Rescue request posted by a verified rescue organisation:
 *  - everyone else: "Support this rescue" with a Donate button, only
 *    while payments are on (the same config check as DonateButton);
 *  - the organisation itself: what has been given towards it.
 * Renders nothing for any other request.
 */

import { useEffect, useState } from "react";
import type { AidRequestDetail } from "@/lib/aid-requests";
import type { AidGiftSummary } from "@/lib/aid-donations";
import { formatCents } from "@/lib/money";
import { timeAgo } from "@/lib/time-ago";
import { useT } from "./locale-context";
import { DonateButton } from "./donate-button";
import { AID_CARD } from "./aid-parts";

export function AidGiftsSection({ item, signedIn }: { item: AidRequestDetail; signedIn: boolean }) {
  if (item.me.canSeeGifts) return <GiftsForOrganisation requestId={item.id} />;
  if (item.acceptsDonations && !item.isOwn) return <GiveTowards item={item} signedIn={signedIn} />;
  return null;
}

function GiveTowards({ item, signedIn }: { item: AidRequestDetail; signedIn: boolean }) {
  const t = useT();
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let alive = true;
    void fetch("/api/public/donations/config", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { enabled: false }))
      .then((d: { enabled?: boolean }) => alive && setEnabled(!!d.enabled))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  if (!enabled) return null;

  return (
    <section className={`${AID_CARD} mt-4 flex flex-col gap-3 p-5 sm:flex-row sm:items-center`}>
      <div className="min-w-0 flex-1">
        <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{t("cavalry.gifts.supportTitle", "Support this rescue")}</h2>
        <p className="mt-0.5 text-[13px] leading-relaxed text-[color:var(--color-text-muted)]">
          {t(
            "cavalry.gifts.supportBlurb",
            "{name} is a verified rescue organisation. Your gift goes to them, towards this request.",
            { name: item.authorName },
          )}
        </p>
      </div>
      <DonateButton aidRequestId={item.id} causeLabel={item.title} signedIn={signedIn} />
    </section>
  );
}

function GiftsForOrganisation({ requestId }: { requestId: string }) {
  const t = useT();
  const [data, setData] = useState<AidGiftSummary | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    void fetch(`/api/user/cavalry/requests/${encodeURIComponent(requestId)}/donations`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<AidGiftSummary>) : Promise.reject(new Error())))
      .then((d) => alive && setData(d))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [requestId]);

  if (failed) return null;

  return (
    <section className={`${AID_CARD} mt-4 p-5`}>
      <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{t("cavalry.gifts.title", "Gifts towards this request")}</h2>
      {!data ? (
        <div className="mt-3 animate-pulse space-y-2" aria-hidden>
          <div className="h-6 w-28 rounded bg-[color:var(--color-surface-muted)]" />
          <div className="h-3.5 w-2/3 rounded bg-[color:var(--color-surface-muted)]" />
        </div>
      ) : (
        <>
          <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
            <span className="text-[24px] font-semibold tabular-nums tracking-[-0.02em]">{formatCents(data.totalCents, data.currency)}</span>
            <span className="text-[13px] text-[color:var(--color-text-muted)]">
              {data.count === 1
                ? t("cavalry.gifts.oneGift", "from 1 gift")
                : t("cavalry.gifts.nGifts", "from {n} gifts", { n: data.count.toLocaleString() })}
            </span>
          </p>
          <p className="mt-0.5 text-[12px] text-[color:var(--color-text-subtle)]">
            {t("cavalry.gifts.ledgerNote", "Also listed under Money, received. Only you see this.")}
          </p>
          {data.items.length === 0 ? (
            <p className="mt-3 text-[13px] text-[color:var(--color-text-muted)]">
              {t("cavalry.gifts.none", "No gifts yet. Members see a Donate button on this request while it is open.")}
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[color:var(--color-border-soft)]">
              {data.items.map((g) => (
                <li key={g.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-medium">{g.donorName ?? t("cavalry.gifts.anonymous", "Anonymous")}</p>
                    {g.message && <p className="mt-0.5 break-words text-[12.5px] text-[color:var(--color-text-muted)]">{g.message}</p>}
                    <p className="mt-0.5 text-[11.5px] text-[color:var(--color-text-subtle)]">
                      {timeAgo(t, g.createdAt)}
                      {g.status === "REFUNDED" && ` · ${t("cavalry.gifts.refunded", "Refunded")}`}
                      {g.status === "DISPUTED" && ` · ${t("cavalry.gifts.disputed", "Disputed")}`}
                    </p>
                  </div>
                  <span className="shrink-0 text-[13.5px] font-semibold tabular-nums">{formatCents(g.amountCents, g.currency)}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
