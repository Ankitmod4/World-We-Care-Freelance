"use client";

/**
 * The donations ledger — money in, to match the payout queue's money
 * out.
 *
 * There was no such page. An admin could see every withdrawal request
 * and not one donation: not what came in, not who from, not that a
 * chargeback had landed, and not that the Stripe webhook had gone
 * quiet and stranded every payment of the last three days. The failure
 * this is really built for is that last one, which is why "waiting on
 * Stripe" is a banner and not a tab.
 *
 * The donor's name IS shown on an anonymous gift, because an admin
 * handling a refund or a complaint has to know who paid. It is marked
 * anonymous so it is never repeated back to the recipient.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSearchParams } from "next/navigation";
import { formatCents, parseAmountToCents } from "@/lib/money";

interface Row {
  id: string;
  status: string;
  grossCents: number;
  netCents: number;
  stripeFeeCents: number;
  refundedCents: number;
  feeUnknown: boolean;
  currency: string;
  message: string | null;
  isAnonymous: boolean;
  donorName: string | null;
  donorEmail: string | null;
  recipientName: string | null;
  causeTitle: string | null;
  stripeSessionId: string | null;
  stripePaymentIntentId: string | null;
  createdAt: string;
  succeededAt: string | null;
  availableAt: string | null;
  disputedAt: string | null;
  purpose: "DONATION" | "COURSE_FEE";
  refundReason: string | null;
  needsEnrolment: boolean;
}

interface Totals {
  byStatus: Record<string, { count: number; grossCents: number; netCents: number }>;
  collectedCents: number;
  stripeFeesCents: number;
  feeUnknownCount: number;
  strandedCount: number;
}

const money = (cents: number, currency = "usd") => formatCents(cents, currency);
const when = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });

const TABS = ["SUCCEEDED", "PENDING", "REFUNDED", "DISPUTED", "FAILED", "ALL"] as const;

const BADGE: Record<string, string> = {
  SUCCEEDED: "bg-[color:var(--color-success-soft)] text-[color:var(--color-success-ink)]",
  PENDING: "bg-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)]",
  REFUNDED: "bg-[color:var(--color-surface-muted)] text-[color:var(--color-text-subtle)]",
  DISPUTED: "bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger-ink)]",
  FAILED: "bg-[color:var(--color-surface-muted)] text-[color:var(--color-text-subtle)]",
};

const LABEL: Record<string, string> = {
  SUCCEEDED: "Received",
  PENDING: "Waiting on Stripe",
  REFUNDED: "Refunded",
  DISPUTED: "Charged back",
  FAILED: "Failed",
  ALL: "All",
};

const PAGE = 50;

export function AdminDonationsClient() {
  // ?q= from a support ticket's "Open the payment" link finds that payment.
  const initialQ = useSearchParams().get("q") ?? "";
  const [status, setStatus] = useState<string>(initialQ ? "ALL" : "SUCCEEDED");
  const [purpose, setPurpose] = useState<"" | "DONATION" | "COURSE_FEE">("");
  const [q, setQ] = useState(initialQ);
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [refunding, setRefunding] = useState<Row | null>(null);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setRows(null);
    const sp = new URLSearchParams({ status, q, page: String(page), take: String(PAGE) });
    if (purpose) sp.set("purpose", purpose);
    const res = await fetch(`/api/admin/donations?${sp}`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) {
      setError("Couldn't load the donations.");
      setRows([]);
      return;
    }
    const d = (await res.json()) as { donations: Row[]; totals: Totals };
    setError(null);
    setRows(d.donations);
    setTotals(d.totals);
  }, [status, q, purpose, page]);

  // What is left of it to refund, on the scale of what the payer paid.
  const leftOf = (r: Row) => (r.netCents > 0 ? Math.round(r.grossCents * (1 - r.refundedCents / r.netCents)) : 0);

  const refund = async () => {
    if (!refunding) return;
    const cents = refundAmount.trim() ? parseAmountToCents(refundAmount) : null;
    if (refundAmount.trim() && (cents === null || cents < 1 || cents > leftOf(refunding))) {
      setError(`Enter an amount up to ${money(leftOf(refunding), refunding.currency)}, or leave it empty to refund all of it.`);
      return;
    }
    if (refundReason.trim().length < 3) {
      setError("Give a reason. The person who paid will see it.");
      return;
    }
    setBusy(true);
    const res = await fetch(`/api/admin/donations/${refunding.id}/refund`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: refundReason.trim(), ...(cents !== null ? { amountCents: cents } : {}) }),
    }).catch(() => null);
    const d = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
    setBusy(false);
    if (!res?.ok) {
      setError(d?.error ?? "The refund didn't go through.");
      return;
    }
    setRefunding(null);
    setRefundAmount("");
    setRefundReason("");
    setFlash("Refunded. The person who paid has been told.");
    await load();
  };

  const enrol = async (r: Row) => {
    setBusy(true);
    const res = await fetch(`/api/admin/donations/${r.id}/enrol`, { method: "POST" }).catch(() => null);
    const d = (await res?.json().catch(() => ({}))) as { enrolled?: boolean; error?: string } | undefined;
    setBusy(false);
    if (!res?.ok) setError(d?.error ?? "Couldn't enrol them.");
    else if (!d?.enrolled) setError("There's no place to give (the course or the child's profile is gone, or another payment holds it). Refund it instead.");
    else setFlash("Enrolled. They've been told.");
    await load();
  };

  useEffect(() => {
    const t = setTimeout(() => void load(), q ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  const ccy = rows?.[0]?.currency ?? "usd";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em]">Donations</h1>
          <p className="mt-0.5 text-[13.5px] text-[color:var(--color-text-muted)]">
            Everything that came in, and what happened to it.
          </p>
        </div>
        <Link href="/admin/payouts">
          <Button variant="secondary" size="sm">Payouts</Button>
        </Link>
      </div>

      {/* The one that means something is broken RIGHT NOW. A donation
          that reached Stripe and never came back is a webhook that
          isn't being delivered, and every minute it stays that way is
          another donor charged and not credited. */}
      {totals && totals.strandedCount > 0 && (
        <button
          type="button"
          onClick={() => setStatus("PENDING")}
          className="w-full rounded-[12px] border border-[color:var(--color-danger-soft)] bg-[color:var(--color-danger-soft)] px-4 py-2.5 text-left text-[13px] font-medium text-[color:var(--color-danger-ink)]"
        >
          {totals.strandedCount} donation{totals.strandedCount === 1 ? "" : "s"} reached Stripe and
          were never confirmed. That is the webhook, not the payment — check the endpoint and
          signing secret in Stripe settings.
        </button>
      )}

      {totals && totals.feeUnknownCount > 0 && (
        <p className="rounded-[12px] border border-[color:var(--color-warning-soft)] bg-[color:var(--color-warning-soft)] px-4 py-2.5 text-[13px] text-[color:var(--color-warning-ink)]">
          {totals.feeUnknownCount} donation{totals.feeUnknownCount === 1 ? " was" : "s were"}{" "}
          credited without a readable Stripe fee, so the platform absorbed it.
        </p>
      )}

      {totals && (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Collected", money(totals.collectedCents, ccy), "after refunds and chargebacks"],
            ["Stripe kept", money(totals.stripeFeesCents, ccy), "processing fees"],
            ["Charged back", money(totals.byStatus.DISPUTED?.grossCents ?? 0, ccy),
              `${totals.byStatus.DISPUTED?.count ?? 0} donation${(totals.byStatus.DISPUTED?.count ?? 0) === 1 ? "" : "s"}`],
            ["Refunded", money(totals.byStatus.REFUNDED?.grossCents ?? 0, ccy),
              `${totals.byStatus.REFUNDED?.count ?? 0} donation${(totals.byStatus.REFUNDED?.count ?? 0) === 1 ? "" : "s"}`],
          ].map(([label, value, hint]) => (
            <div
              key={label}
              className="rounded-[14px] border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] p-3.5 shadow-card"
            >
              <dt className="text-[12px] font-medium text-[color:var(--color-text-muted)]">{label}</dt>
              <dd className="mt-0.5 text-[19px] font-semibold tabular-nums">{value}</dd>
              <dd className="text-[11.5px] text-[color:var(--color-text-subtle)]">{hint}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1">
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setStatus(t);
                setPage(1);
              }}
              className={`h-8 rounded-full px-3.5 text-[12.5px] font-medium transition-colors ${
                status === t
                  ? "bg-[color:var(--color-brand)] text-[color:var(--color-on-brand)]"
                  : "border border-[color:var(--color-border)] text-[color:var(--color-text-muted)] hover:border-[color:var(--color-brand)]"
              }`}
            >
              {LABEL[t]}
              {totals?.byStatus[t]?.count ? ` ${totals.byStatus[t].count}` : ""}
            </button>
          ))}
        </div>
        <select
          aria-label="Kind of payment"
          value={purpose}
          onChange={(e) => {
            setPurpose(e.target.value as typeof purpose);
            setPage(1);
          }}
          className="h-8 rounded-full border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 text-[12.5px]"
        >
          <option value="">Donations and course payments</option>
          <option value="DONATION">Donations only</option>
          <option value="COURSE_FEE">Course payments only</option>
        </select>
        <div className="ml-auto w-full max-w-[18rem]">
          <Input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Name, email, cause, reference or Stripe id"
          />
        </div>
      </div>

      {error && <p className="text-[13px] text-[color:var(--color-danger)]">{error}</p>}
      {flash && <p className="text-[13px] text-[color:var(--color-success-ink)]">{flash}</p>}

      {rows === null ? (
        <p className="text-[13px] text-[color:var(--color-text-subtle)]">Loading…</p>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] p-10 text-center shadow-card">
          <p className="text-[15px] font-medium">Nothing here</p>
          <p className="mx-auto mt-1 max-w-[46ch] text-[13.5px] text-[color:var(--color-text-muted)]">
            {q ? "Nothing matches that search." : "No donations with this status yet."}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[52rem] text-left text-[13px]">
              <thead className="border-b border-[color:var(--color-border-soft)] text-[11.5px] uppercase tracking-[0.06em] text-[color:var(--color-text-subtle)]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">From</th>
                  <th className="px-4 py-2.5 font-medium">For</th>
                  <th className="px-4 py-2.5 font-medium">To</th>
                  <th className="px-4 py-2.5 text-right font-medium">Amount</th>
                  <th className="px-4 py-2.5 text-right font-medium">Fee</th>
                  <th className="px-4 py-2.5 font-medium">When</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[color:var(--color-border-soft)]">
                {rows.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className="px-4 py-3">
                      <span className="font-medium">{r.donorName ?? "Someone"}</span>
                      {r.isAnonymous && (
                        <span className="ml-1.5 rounded-full bg-[color:var(--color-surface-muted)] px-1.5 py-0.5 text-[10.5px] font-medium text-[color:var(--color-text-subtle)]">
                          anonymous
                        </span>
                      )}
                      {r.donorEmail && (
                        <span className="block text-[11.5px] text-[color:var(--color-text-subtle)]">
                          {r.donorEmail}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {r.purpose === "COURSE_FEE" && (
                        <span className="mr-1.5 rounded-full bg-[color:var(--color-brand-tint)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[color:var(--color-brand-ink)]">
                          course place
                        </span>
                      )}
                      {r.causeTitle ?? <span className="text-[color:var(--color-text-subtle)]">—</span>}
                      {r.message && (
                        <span className="mt-0.5 block max-w-[24ch] truncate text-[11.5px] italic text-[color:var(--color-text-subtle)]">
                          “{r.message}”
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {r.recipientName ?? (
                        <span className="text-[color:var(--color-text-subtle)]">WorldWeCare</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {money(r.grossCents, r.currency)}
                      {r.refundedCents > 0 && (
                        <span className="block text-[11.5px] text-[color:var(--color-text-subtle)]" title={r.refundReason ?? undefined}>
                          −{money(r.grossCents - leftOf(r), r.currency)} back
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[color:var(--color-text-muted)]">
                      {r.feeUnknown ? (
                        <span className="text-[color:var(--color-warning-ink)]">unknown</span>
                      ) : (
                        money(r.stripeFeeCents, r.currency)
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-[color:var(--color-text-muted)]">
                      {when(r.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          BADGE[r.status] ?? BADGE.FAILED
                        }`}
                      >
                        {LABEL[r.status] ?? r.status}
                      </span>
                      {/* The Stripe id, so a row here and a row in the
                          Stripe dashboard can actually be matched up. */}
                      {(r.stripePaymentIntentId ?? r.stripeSessionId) && (
                        <span className="mt-1 block max-w-[16ch] truncate font-mono text-[10.5px] text-[color:var(--color-text-subtle)]">
                          {r.stripePaymentIntentId ?? r.stripeSessionId}
                        </span>
                      )}
                      {(r.status === "SUCCEEDED" || r.status === "REFUNDED") && r.refundedCents < r.netCents && (
                        <button
                          type="button"
                          onClick={() => {
                            setRefunding(r);
                            setRefundAmount("");
                            setRefundReason("");
                            setError(null);
                          }}
                          className="mt-1 block text-[12px] font-medium text-[color:var(--color-danger)] hover:underline"
                        >
                          Refund
                        </button>
                      )}
                      {r.needsEnrolment && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void enrol(r)}
                          className="mt-1 block text-[12px] font-semibold text-[color:var(--color-warning-ink)] hover:underline disabled:opacity-50"
                          title="Paid, but no active place: enrol them by hand, or refund."
                        >
                          No place yet: Enrol
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {rows && (page > 1 || rows.length >= PAGE) && (
        <div className="flex items-center justify-between text-[13px]">
          <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Newer
          </Button>
          <span className="text-[color:var(--color-text-muted)]">Page {page}</span>
          <Button variant="secondary" size="sm" disabled={rows.length < PAGE} onClick={() => setPage((p) => p + 1)}>
            Older
          </Button>
        </div>
      )}

      {refunding && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-[color:var(--color-surface)] p-5 shadow-card">
            <h2 className="text-[16px] font-semibold">Refund {refunding.purpose === "COURSE_FEE" ? "this course payment" : "this donation"}</h2>
            <p className="mt-1 text-[13px] text-[color:var(--color-text-muted)]">
              Up to {money(leftOf(refunding), refunding.currency)} can go back. Leave the amount empty to refund all of it.
              {refunding.purpose === "COURSE_FEE" ? " A full refund ends the place; a partial one keeps it." : ""} If the recipient already withdrew the money, it comes out of their next donations.
            </p>
            <label className="mt-3 block text-[12px] font-medium text-[color:var(--color-text-muted)]">
              Amount (optional)
              <Input value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} placeholder={(leftOf(refunding) / 100).toFixed(2)} inputMode="decimal" />
            </label>
            <label className="mt-3 block text-[12px] font-medium text-[color:var(--color-text-muted)]">
              Reason (the person who paid sees this)
              <Input value={refundReason} onChange={(e) => setRefundReason(e.target.value)} maxLength={1000} />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" size="sm" disabled={busy} onClick={() => setRefunding(null)}>
                Cancel
              </Button>
              <Button variant="danger" size="sm" loading={busy} onClick={() => void refund()}>
                Refund
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
