import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { guardAdminPage } from "@/lib/admin-auth";
import { SupportError, getTicketAdmin } from "@/lib/support";
import { SupportDetailClient } from "./client";

export const metadata: Metadata = { title: "Support ticket" };
export const dynamic = "force-dynamic";

/**
 * /admin/support/[id or ref] — one ticket for the team: the
 * conversation with staff notes, the reply box, status, priority,
 * assignee, the member, what it is about and its history. 404 when it
 * doesn't exist or is outside what this admin may see (a Finance admin
 * sees payment disputes only).
 */
export default async function SupportTicketPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await guardAdminPage();
  const { id } = await params;
  try {
    const detail = await getTicketAdmin(admin, decodeURIComponent(id).slice(0, 64));
    return <SupportDetailClient initial={detail} me={{ id: admin.id, displayName: admin.displayName }} />;
  } catch (err) {
    if (err instanceof SupportError && (err.status === 404 || err.status === 403)) notFound();
    throw err;
  }
}
