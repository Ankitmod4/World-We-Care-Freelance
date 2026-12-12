import type { Metadata } from "next";
import { ArticleEditor } from "../editor";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "New article" };

export default async function NewArticlePage() {
  await guardAdminPage();
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <ArticleEditor />
    </div>
  );
}
