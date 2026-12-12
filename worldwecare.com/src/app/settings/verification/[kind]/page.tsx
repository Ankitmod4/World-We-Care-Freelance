import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { SiteShell } from "@/components/site/site-shell";
import { getT } from "@/lib/i18n";
import { getMyVerification, verificationLimits } from "@/lib/verifications";
import { KIND_SLUG, kindFromSlug } from "@/lib/verification-kinds";
import { verificationLabels } from "@/lib/verification-labels";
import { VerificationForm } from "./verification-form";

type Props = { params: Promise<{ kind: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getT();
  const kind = kindFromSlug((await params).kind);
  const L = verificationLabels(t);
  return { title: kind ? `${L.kinds[kind].title} · ${L.common.title}` : L.common.title };
}
export const dynamic = "force-dynamic";

export default async function VerificationKindPage({ params }: Props) {
  const kind = kindFromSlug((await params).kind);
  if (!kind) notFound();
  const viewer = await getCurrentUser();
  if (!viewer) redirect(`/login?next=/settings/verification/${KIND_SLUG[kind]}`);
  const item = await getMyVerification(viewer.id, kind);

  return (
    <SiteShell viewer={viewer} hideRightRail>
      <div className="mx-auto max-w-[660px] pb-8">
        <VerificationForm kind={kind} initialItem={item} limits={verificationLimits()} />
      </div>
    </SiteShell>
  );
}
