import type { Metadata } from "next";
import { EventForm } from "../event-form";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "New event" };

export default async function NewEventPage() {
  await guardAdminPage();
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <EventForm />
    </div>
  );
}
