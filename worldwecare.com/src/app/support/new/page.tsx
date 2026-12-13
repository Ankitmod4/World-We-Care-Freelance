import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { listAppealable, listMyTickets } from "@/lib/support";
import { listGiven, listReceived } from "@/lib/donations";
import { SiteShell } from "@/components/site/site-shell";
import { SupportNewClient, type DisputablePayment } from "@/components/site/support-new-client";
import type { AppealableDecision, SupportKind } from "@/components/site/support-parts";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("support.new.pageTitle", "Contact the team"),
  };
}
export const dynamic = "force-dynamic";

// Not imported from support-parts: it's a client module, and its values aren't usable here.
const KINDS: SupportKind[] = ["SUPPORT", "COMPLAINT", "DISPUTE", "APPEAL"];

function one(v: string | string[] | undefined): string {
  return typeof v === "string" ? v.slice(0, 100) : "";
}

/**
 * /support/new?kind=&targetType=&targetId=, signed in only.
 *
 * The decisions the member can appeal and the payments they can
 * dispute are read here, so the form has them in its first paint.
 * "Appeal" links on removed content land here with kind=APPEAL and
 * the decision already chosen.
 */
export default async function NewSupportRequestPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string | string[]; targetType?: string | string[]; targetId?: string | string[] }>;
}) {
  const sp = await searchParams;
  const rawKind = one(sp.kind).toUpperCase();
  const kind = (KINDS as string[]).includes(rawKind) ? (rawKind as SupportKind) : null;
  const targetType = one(sp.targetType).toUpperCase() || null;
  const targetId = one(sp.targetId);

  const viewer = await getCurrentUser();
  if (!viewer) {
    const qs = new URLSearchParams();
    if (kind) qs.set("kind", kind);
    if (targetType) qs.set("targetType", targetType);
    if (targetId) qs.set("targetId", targetId);
    const back = `/support/new${qs.toString() ? `?${qs.toString()}` : ""}`;
    redirect(`/login?next=${encodeURIComponent(back)}`);
  }

  const [decisions, given, received, tickets] = await Promise.all([
    listAppealable(viewer.id),
    listGiven(viewer.id, 50),
    listReceived(viewer.id, 50),
    listMyTickets(viewer.id),
  ]);

  const payments: DisputablePayment[] = [
    ...given.map((d) => ({
      id: d.id,
      direction: "given" as const,
      amountCents: d.grossCents,
      currency: d.currency,
      who: d.recipientName,
      causeTitle: d.causeTitle,
      purpose: d.purpose,
      status: d.status,
      createdAt: d.createdAt,
    })),
    ...received.map((d) => ({
      id: d.id,
      direction: "received" as const,
      amountCents: d.grossCents,
      currency: d.currency,
      who: d.isAnonymous ? null : d.donorName,
      causeTitle: d.causeTitle,
      purpose: d.purpose,
      status: d.status,
      createdAt: d.createdAt,
    })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const open = tickets.filter((x) => x.status === "OPEN" || x.status === "WAITING_MEMBER");
  const openAppeals: Record<string, string> = {};
  for (const x of open) {
    if (x.kind === "APPEAL" && x.targetType && x.targetId) openAppeals[`${x.targetType}:${x.targetId}`] = x.id;
  }

  return (
    <SiteShell viewer={viewer}>
      <div className="mx-auto w-full max-w-[860px] p-4 sm:p-6 lg:p-8">
        <SupportNewClient
          initialKind={kind}
          initialTarget={targetId ? { type: targetType, id: targetId } : null}
          decisions={decisions as AppealableDecision[]}
          payments={payments}
          openAppeals={openAppeals}
          openCount={open.length}
        />
      </div>
    </SiteShell>
  );
}
