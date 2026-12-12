import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { guardAdminPage } from "@/lib/admin-auth";
import { getVerificationAdmin } from "@/lib/verifications";
import { VerificationDetailClient } from "./client";

export const metadata: Metadata = { title: "Verification" };
export const dynamic = "force-dynamic";

/**
 * /admin/verifications/[id] — one application: the answers, the
 * documents, the history and the decision. 404 when it doesn't exist
 * or the admin's roles don't cover its kind.
 */
export default async function VerificationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await guardAdminPage();
  const { id } = await params;
  const detail = await getVerificationAdmin(admin, id);
  if (!detail) notFound();
  return <VerificationDetailClient initial={detail} />;
}
