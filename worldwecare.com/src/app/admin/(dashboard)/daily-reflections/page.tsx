import type { Metadata } from "next";
import { DailyReflectionsClient } from "./client";
import { guardAdminPage } from "@/lib/admin-auth";
export const metadata: Metadata = { title: "Daily reflections" };
export default async function DailyReflectionsPage() {
  await guardAdminPage(); return <div className="p-4 sm:p-6 lg:p-8"><DailyReflectionsClient /></div>; }
