import type { Metadata } from "next";
import { AdminChatRoomsClient } from "./client";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Chatrooms" };

export default async function AdminChatroomsPage() {
  await guardAdminPage();
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <AdminChatRoomsClient />
    </div>
  );
}
