import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { teacherStatus } from "@/lib/teachers";
import { EduFrame } from "@/components/site/edu-frame";
import { EduTeachGate } from "@/components/site/edu-teach-client";
import { EduBookingsClient } from "@/components/site/edu-booking";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("edu.book.pageTitle", "One-to-one bookings") };
}
export const dynamic = "force-dynamic";

/** The teacher's one-to-one requests (accept, decline, cancel) and their weekly availability. */
export default async function TeachBookingsPage() {
  const viewer = await getCurrentUser();
  if (!viewer) redirect(`/login?next=${encodeURIComponent("/education/teach/bookings")}`);
  const status = await teacherStatus(viewer.id);
  return <EduFrame viewer={viewer}>{status.verified ? <EduBookingsClient /> : <EduTeachGate />}</EduFrame>;
}
