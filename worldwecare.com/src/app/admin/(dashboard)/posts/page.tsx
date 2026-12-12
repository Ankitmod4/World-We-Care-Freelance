import type { Metadata } from "next";
import { PostsClient } from "./client";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Community wall" };

export default async function PostsPage() {
  await guardAdminPage();
  return <PostsClient />;
}
