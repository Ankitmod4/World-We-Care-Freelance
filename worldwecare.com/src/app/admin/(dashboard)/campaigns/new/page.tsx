import type { Metadata } from "next";
import { CampaignForm } from "../form";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "New campaign" };

export default async function NewCampaignPage() {
  await guardAdminPage();
  return <CampaignForm />;
}
