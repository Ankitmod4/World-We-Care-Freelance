"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export interface AccessValue {
  superAdmin: boolean;
  roleIds: string[];
}

interface RoleOption {
  id: string;
  name: string;
  description: string | null;
  memberCount: number;
}

/**
 * What an admin can do: either Super Admin (everything, including the
 * team and roles) or one or more roles. Used by the invite form and
 * the admin detail page. Roles are managed at /admin/roles.
 */
export function AccessPicker({
  value,
  onChange,
  disabled,
}: {
  value: AccessValue;
  onChange: (next: AccessValue) => void;
  disabled?: boolean;
}) {
  const [roles, setRoles] = useState<RoleOption[] | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/admin/roles", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: { items: RoleOption[] }) => alive && setRoles(d.items))
      .catch(() => alive && setLoadError(true));
    return () => {
      alive = false;
    };
  }, []);

  const toggleRole = (id: string) => {
    const has = value.roleIds.includes(id);
    onChange({ ...value, roleIds: has ? value.roleIds.filter((r) => r !== id) : [...value.roleIds, id] });
  };

  return (
    <div className="space-y-2">
      <label
        className={cn(
          "flex items-start gap-3 px-3.5 py-2.5 rounded-[12px] border transition-colors",
          disabled ? "opacity-60" : "cursor-pointer",
          value.superAdmin
            ? "bg-[color:var(--color-brand-tint)] border-[color:var(--color-brand)]"
            : "bg-[color:var(--color-surface)] border-[color:var(--color-border)] hover:border-[color:var(--color-border-strong)]",
        )}
      >
        <input
          type="checkbox"
          checked={value.superAdmin}
          disabled={disabled}
          onChange={(e) => onChange({ ...value, superAdmin: e.target.checked })}
          className="mt-1 accent-[color:var(--color-brand)]"
        />
        <div>
          <p className="text-[13.5px] font-medium">Super Admin</p>
          <p className="text-[11.5px] text-[color:var(--color-text-muted)] mt-0.5">
            Full access to everything, including the admin team, roles and the audit log.
          </p>
        </div>
      </label>

      {!value.superAdmin && (
        <div>
          <p className="text-[12px] text-[color:var(--color-text-muted)] mb-1.5">
            Roles (pick one or more). They can do everything their roles allow, combined.
          </p>
          {loadError ? (
            <p className="text-[12.5px] text-[color:var(--color-danger)]">Couldn&apos;t load the roles. Reload the page.</p>
          ) : roles === null ? (
            <p className="text-[12.5px] text-[color:var(--color-text-subtle)]">Loading roles…</p>
          ) : (
            <div className="grid grid-cols-1 gap-1.5 max-h-72 overflow-y-auto pr-1">
              {roles.map((r) => {
                const on = value.roleIds.includes(r.id);
                return (
                  <label
                    key={r.id}
                    className={cn(
                      "flex items-start gap-3 px-3.5 py-2 rounded-[12px] border transition-colors",
                      disabled ? "opacity-60" : "cursor-pointer",
                      on
                        ? "bg-[color:var(--color-brand-tint)] border-[color:var(--color-brand)]"
                        : "bg-[color:var(--color-surface)] border-[color:var(--color-border)] hover:border-[color:var(--color-border-strong)]",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={disabled}
                      onChange={() => toggleRole(r.id)}
                      className="mt-1 accent-[color:var(--color-brand)]"
                    />
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-medium">{r.name}</p>
                      {r.description && (
                        <p className="text-[11.5px] text-[color:var(--color-text-muted)] mt-0.5">{r.description}</p>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          )}
          <p className="mt-1.5 text-[11.5px] text-[color:var(--color-text-subtle)]">
            Need a different mix?{" "}
            <Link href="/admin/roles" className="underline underline-offset-2 hover:text-[color:var(--color-text)]">
              Create or edit roles
            </Link>
            .
          </p>
        </div>
      )}
    </div>
  );
}

/** "Super Admin", or the role names, for lists and headers. */
export function accessLabel(a: { isSuperAdmin: boolean; roles: { name: string }[] }): string {
  if (a.isSuperAdmin) return "Super Admin";
  if (a.roles.length === 0) return "No role";
  return a.roles.map((r) => r.name).join(", ");
}
