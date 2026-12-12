import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { guardAdminPage } from "@/lib/admin-auth";
import { getConfessionAdmin } from "@/lib/confessions-admin";
import { ConfessionDetailClient } from "./client";

export const metadata: Metadata = { title: "Confession" };
export const dynamic = "force-dynamic";

/**
 * /admin/confessions/[id] — one confession for the moderator: the
 * text and media, the decision, its reports, its comments, the author
 * controls (block, and the logged reveal) and the history. 404 when it
 * doesn't exist.
 */
export default async function ConfessionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await guardAdminPage();
  const { id } = await params;
  const detail = await getConfessionAdmin(id);
  if (!detail) notFound();
  return <ConfessionDetailClient initial={detail} />;
}
