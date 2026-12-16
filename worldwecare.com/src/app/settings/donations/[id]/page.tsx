import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { SiteShell } from "@/components/site/site-shell";
import { prisma } from "@/lib/db";
import { formatCents } from "@/lib/money";
import { getT } from "@/lib/i18n";
import { getSetting } from "@/lib/settings";
import { PrintButton } from "@/components/site/print-button";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("receipt.pageTitle", "Receipt") };
}
export const dynamic = "force-dynamic";

/**
 * /settings/donations/[id]: a receipt for one payment the member made, a
 * donation or a course place (PDF 5.1, "donation history and receipts").
 * Printable; only the person who paid can open it.
 */
export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await getCurrentUser();
  const { id } = await params;
  if (!viewer) redirect(`/login?next=${encodeURIComponent(`/settings/donations/${id}`)}`);
  const t = await getT();
  const d = await prisma.donation.findUnique({
    where: { id },
    select: {
      id: true, donorUserId: true, purpose: true, status: true, grossCents: true, netCents: true, refundedCents: true, currency: true,
      causeTitleSnapshot: true, recipientNameSnapshot: true, succeededAt: true, refundedAt: true, refundReason: true, createdAt: true,
    },
  });
  if (!d || d.donorUserId !== viewer.id || (d.status !== "SUCCEEDED" && d.status !== "REFUNDED" && d.status !== "DISPUTED")) notFound();
  const site = await getSetting<string>("general.siteName", "WorldWeCare");
  const course = d.purpose === "COURSE_FEE";
  // refundedCents is the recipient's share; scale it back to what the payer got back.
  const refundedToPayer = d.netCents > 0 ? Math.round(d.grossCents * (d.refundedCents / d.netCents)) : 0;
  const when = (x: Date | null) => (x ? x.toLocaleDateString("en-GB", { year: "numeric", month: "long", day: "numeric" }) : "—");
  const row = "flex justify-between gap-4 border-b border-[color:var(--color-border-soft)] py-2.5 text-[14px]";

  return (
    <SiteShell viewer={viewer}>
      <div className="mx-auto max-w-xl p-4 sm:p-6 lg:p-8">
        <Link href="/settings/donations" className="text-[13px] font-medium text-[color:var(--color-brand)] hover:underline print:hidden">
          ← {t("receipt.back", "All your payments")}
        </Link>
        <div className="mt-3 rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] p-6 shadow-card">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-subtle)]">{site}</p>
          <h1 className="mt-1 text-[22px] font-semibold tracking-[-0.02em]">
            {course ? t("receipt.courseTitle", "Receipt for a course place") : t("receipt.donationTitle", "Donation receipt")}
          </h1>
          <div className="mt-4">
            <p className={row}><span className="text-[color:var(--color-text-muted)]">{t("receipt.amount", "Amount")}</span><strong className="tabular-nums">{formatCents(d.grossCents, d.currency)}</strong></p>
            <p className={row}><span className="text-[color:var(--color-text-muted)]">{course ? t("receipt.for", "For") : t("receipt.to", "To")}</span><span className="text-right">{d.causeTitleSnapshot ?? d.recipientNameSnapshot ?? site}</span></p>
            <p className={row}><span className="text-[color:var(--color-text-muted)]">{t("receipt.date", "Date")}</span><span>{when(d.succeededAt ?? d.createdAt)}</span></p>
            <p className={row}><span className="text-[color:var(--color-text-muted)]">{t("receipt.reference", "Reference")}</span><span className="font-mono text-[12.5px]">{d.id}</span></p>
            {refundedToPayer > 0 && (
              <>
                <p className={row}><span className="text-[color:var(--color-text-muted)]">{t("receipt.refunded", "Refunded")}</span><span className="tabular-nums">{formatCents(refundedToPayer, d.currency)} · {when(d.refundedAt)}</span></p>
                {d.refundReason && <p className={row}><span className="text-[color:var(--color-text-muted)]">{t("receipt.refundReason", "Reason")}</span><span className="text-right">{d.refundReason}</span></p>}
              </>
            )}
            {d.status === "DISPUTED" && <p className="mt-3 text-[13px] text-[color:var(--color-warning-ink)]">{t("receipt.disputed", "This payment is being disputed with your bank.")}</p>}
          </div>
          <p className="mt-4 text-[12.5px] text-[color:var(--color-text-subtle)]">
            {t("receipt.stripe", "Paid by card through Stripe. Your card details were never stored by us.")}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3 print:hidden">
            <PrintButton label={t("receipt.print", "Print or save as PDF")} />
            {d.status !== "DISPUTED" && refundedToPayer < d.grossCents && (
              <Link
                href={`/support/new?kind=DISPUTE&targetType=DONATION&targetId=${encodeURIComponent(d.id)}`}
                className="text-[13px] font-medium text-[color:var(--color-brand)] hover:underline"
              >
                {t("receipt.askRefund", "Ask for a refund")}
              </Link>
            )}
          </div>
        </div>
      </div>
    </SiteShell>
  );
}
