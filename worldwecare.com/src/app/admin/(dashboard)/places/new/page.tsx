import type { Metadata } from "next";
import { PlaceForm } from "../form";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "New place" };

export default async function NewPlacePage() {
  await guardAdminPage();
  return <PlaceForm />;
}
