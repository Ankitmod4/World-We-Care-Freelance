import type { Metadata } from "next";
import Link from "next/link";
import { CategoryManager } from "@/components/admin/category-manager";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Confession categories" };

export default async function AdminConfessionCategoriesPage() {
  await guardAdminPage();
  return (
    <div className="space-y-5 p-4 sm:p-6 lg:p-8">
      <div>
        <Link
          href="/admin/confessions"
          className="text-[13px] font-medium text-[color:var(--color-text-muted)] hover:text-[color:var(--color-brand)]"
        >
          ← Confessions
        </Link>
        <h1 className="mt-1 text-[22px] font-semibold tracking-[-0.02em] sm:text-[26px]">
          Confession categories
        </h1>
        <p className="mt-0.5 text-[13px] text-[color:var(--color-text-muted)]">
          What people file a confession under, and what readers can filter the wall by. While at
          least one category is active, people must pick one when they post.
        </p>
      </div>

      <CategoryManager
        endpoint="/api/admin/confession-categories"
        noun="confession"
        placeholder="Regrets, Secrets, Gratitude, Love…"
      />
    </div>
  );
}
