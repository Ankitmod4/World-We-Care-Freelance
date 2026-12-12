import type { Metadata } from "next";
import Link from "next/link";
import { guardAdminPage } from "@/lib/admin-auth";
import { listRoles } from "@/lib/admin-roles";
import { ALL_PERMISSIONS } from "@/lib/admin-permissions";
import { Card, CardBody } from "@/components/ui/card";

export const metadata: Metadata = { title: "Roles" };
export const dynamic = "force-dynamic";

/**
 * /admin/roles — the roles a Super Admin hands out (requirement 7).
 * Each card opens the editor. Super Admin itself isn't a role here:
 * it's a switch on the admin's own page.
 */
export default async function RolesPage() {
  await guardAdminPage();
  const roles = await listRoles();
  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em]">Roles</h1>
          <p className="mt-1 text-[14px] text-[color:var(--color-text-muted)] max-w-2xl">
            A role is a set of things an admin may do. Give each admin one or more roles on their page under
            Admins. Super Admins can do everything and don&apos;t need a role.
          </p>
        </div>
        <Link
          href="/admin/roles/new"
          className="inline-flex items-center justify-center h-11 px-5 rounded-[12px] bg-[color:var(--color-brand)] text-[color:var(--color-on-brand)] text-[14px] font-medium shadow-[var(--shadow-brand)] hover:opacity-95 transition-opacity"
        >
          New role
        </Link>
      </header>

      {roles.length === 0 ? (
        <Card>
          <CardBody className="py-14 text-center text-[13.5px] text-[color:var(--color-text-subtle)]">
            No roles yet. Create one to give admins access to parts of the panel.
          </CardBody>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3 sm:gap-4">
          {roles.map((r) => (
            <Link key={r.id} href={`/admin/roles/${r.id}`} className="block group">
              <Card className="h-full transition-colors group-hover:border-[color:var(--color-border-strong)]">
                <CardBody className="p-5 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-[15px] font-semibold tracking-[-0.01em] group-hover:text-[color:var(--color-brand)] transition-colors">
                      {r.name}
                    </h2>
                    {r.isBuiltIn && (
                      <span className="shrink-0 px-2 py-0.5 rounded-full bg-[color:var(--color-surface-hover)] text-[color:var(--color-text-muted)] text-[10.5px] font-medium">
                        Built in
                      </span>
                    )}
                  </div>
                  {r.description && (
                    <p className="text-[12.5px] text-[color:var(--color-text-muted)] leading-snug">{r.description}</p>
                  )}
                  <p className="text-[12px] text-[color:var(--color-text-subtle)] pt-1">
                    {r.permissions.length} of {ALL_PERMISSIONS.length} permissions ·{" "}
                    {r.memberCount === 0 ? "nobody holds it" : r.memberCount === 1 ? "1 admin" : `${r.memberCount} admins`}
                  </p>
                </CardBody>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
