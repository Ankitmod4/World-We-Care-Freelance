import type { Metadata } from "next";
import { PlaceForm } from "../form";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Edit place" };

export default async function EditPlacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await guardAdminPage();
  const { id } = await params;
  return <PlaceForm placeId={id} />;
}
