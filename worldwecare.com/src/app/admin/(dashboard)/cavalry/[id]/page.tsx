import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { guardAdminPage } from "@/lib/admin-auth";
import { getAidAdmin } from "@/lib/aid-admin";
import { AidError } from "@/lib/aid-requests";
import { CavalryDetailClient } from "./client";

export const metadata: Metadata = { title: "Cavalry request" };
export const dynamic = "force-dynamic";

/**
 * /admin/cavalry/[id] — one help request or incident report for the
 * moderator: the text, photo, place and linked broadcast, the
 * decision, its reports, volunteers, updates and history. 404 when it
 * doesn't exist or is in a section this admin doesn't moderate.
 */
export default async function CavalryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await guardAdminPage();
  const { id } = await params;
  try {
    const detail = await getAidAdmin(admin, id);
    return <CavalryDetailClient initial={detail} />;
  } catch (err) {
    if (err instanceof AidError && err.status === 404) notFound();
    throw err;
  }
}
