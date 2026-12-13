"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Card, CardBody, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BUILT_IN_ROLES, PERMISSION_GROUPS, type AdminPermission } from "@/lib/admin-permissions";

interface RoleDto {
  id: string;
  name: string;
  description: string | null;
  permissions: AdminPermission[];
  isBuiltIn: boolean;
  memberCount: number;
}

interface Member {
  id: string;
  displayName: string;
  email: string;
  isActive: boolean;
}

/**
 * Create or edit a role: a name, a line saying what it's for, and the
 * permissions, grouped by area. Changes apply to everyone holding the
 * role on their next click — no sign-out needed.
 */
export function RoleEditor({ initial, members = [] }: { initial?: RoleDto; members?: Member[] }) {
  const router = useRouter();
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [perms, setPerms] = useState<Set<AdminPermission>>(new Set(initial?.permissions ?? []));
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const original = initial?.isBuiltIn ? BUILT_IN_ROLES.find((r) => r.id === initial.id) : undefined;

  const toggle = (p: AdminPermission) => {
    setSaved(false);
    setPerms((prev) => {
      const next = new Set(prev);
      if (next.has(p)) next.delete(p);
      else next.add(p);
      return next;
    });
  };
  const setGroup = (keys: AdminPermission[], on: boolean) => {
    setSaved(false);
    setPerms((prev) => {
      const next = new Set(prev);
      for (const k of keys) {
        if (on) next.add(k);
        else next.delete(k);
      }
      return next;
    });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy("save");
    setError(null);
    const res = await fetch(initial ? `/api/admin/roles/${initial.id}` : "/api/admin/roles", {
      method: initial ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, description: description || null, permissions: [...perms] }),
    });
    const d = (await res.json().catch(() => ({}))) as { item?: RoleDto; error?: string };
    setBusy(null);
    if (!res.ok || !d.item) {
      setError(d.error ?? "Couldn't save the role.");
      return;
    }
    if (!initial) {
      router.replace(`/admin/roles/${d.item.id}`);
      return;
    }
    setSaved(true);
    router.refresh();
  };

  const remove = async () => {
    if (!initial || busy) return;
    setBusy("delete");
    setError(null);
    const res = await fetch(`/api/admin/roles/${initial.id}`, { method: "DELETE" });
    const d = (await res.json().catch(() => ({}))) as { error?: string };
    setBusy(null);
    if (!res.ok) {
      setError(d.error ?? "Couldn't delete the role.");
      setConfirmDelete(false);
      return;
    }
    router.replace("/admin/roles");
    router.refresh();
  };

  return (
    <form onSubmit={save} className="p-4 sm:p-6 lg:p-8 space-y-6">
      <div className="text-[12.5px]">
        <Link href="/admin/roles" className="text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]">
          ← All roles
        </Link>
      </div>

      <header>
        <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em]">
          {initial ? initial.name : "New role"}
        </h1>
        <p className="mt-1 text-[14px] text-[color:var(--color-text-muted)]">
          {initial
            ? "Changes apply to everyone with this role as soon as you save."
            : "Pick what people with this role may do. You can change it any time."}
        </p>
      </header>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-6">
        <div className="xl:col-span-2 space-y-4 sm:space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>About this role</CardTitle>
            </CardHeader>
            <CardBody className="space-y-4">
              <div>
                <label className="block text-[13px] font-medium mb-1.5" htmlFor="role-name">Name</label>
                <Input
                  id="role-name"
                  value={name}
                  maxLength={80}
                  onChange={(e) => {
                    setSaved(false);
                    setName(e.target.value);
                  }}
                  placeholder="e.g. Events Moderator"
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium mb-1.5" htmlFor="role-desc">What it&apos;s for</label>
                <Textarea
                  id="role-desc"
                  value={description}
                  maxLength={300}
                  rows={2}
                  onChange={(e) => {
                    setSaved(false);
                    setDescription(e.target.value);
                  }}
                  placeholder="One line the team will see when picking roles."
                />
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Permissions</CardTitle>
              <CardDescription>
                {perms.size === 0
                  ? "Nothing ticked: people with only this role will see just the dashboard."
                  : `${perms.size} ticked.`}
                {original && (
                  <>
                    {" "}
                    <button
                      type="button"
                      className="underline underline-offset-2 hover:text-[color:var(--color-text)]"
                      onClick={() => {
                        setSaved(false);
                        setPerms(new Set(original.permissions));
                      }}
                    >
                      Reset to the original
                    </button>
                  </>
                )}
              </CardDescription>
            </CardHeader>
            <CardBody className="space-y-5">
              {PERMISSION_GROUPS.map((g) => {
                const keys = g.permissions.map((p) => p.key as AdminPermission);
                const all = keys.every((k) => perms.has(k));
                return (
                  <fieldset key={g.key}>
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <legend className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-subtle)]">
                        {g.label}
                      </legend>
                      <button
                        type="button"
                        onClick={() => setGroup(keys, !all)}
                        className="text-[12px] font-medium text-[color:var(--color-brand)] hover:underline"
                      >
                        {all ? "Untick all" : "Tick all"}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                      {g.permissions.map((p) => {
                        const on = perms.has(p.key);
                        const planned = (p as { planned?: boolean }).planned === true;
                        return (
                          <label
                            key={p.key}
                            className={cn(
                              "flex items-start gap-3 px-3.5 py-2.5 rounded-[12px] border cursor-pointer transition-colors",
                              on
                                ? "bg-[color:var(--color-brand-tint)] border-[color:var(--color-brand)]"
                                : "bg-[color:var(--color-surface)] border-[color:var(--color-border)] hover:border-[color:var(--color-border-strong)]",
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={on}
                              onChange={() => toggle(p.key)}
                              className="mt-1 accent-[color:var(--color-brand)]"
                            />
                            <div className="min-w-0">
                              <p className="text-[13.5px] font-medium">
                                {p.label}
                                {planned && (
                                  <span className="ml-2 align-middle px-1.5 py-0.5 rounded-full bg-[color:var(--color-surface-hover)] text-[color:var(--color-text-muted)] text-[10px] font-medium">
                                    Coming soon
                                  </span>
                                )}
                              </p>
                              <p className="text-[11.5px] text-[color:var(--color-text-muted)] mt-0.5">{p.description}</p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                );
              })}
            </CardBody>
          </Card>
        </div>

        <div className="xl:col-span-1 space-y-4 sm:space-y-6">
          <div className="xl:sticky xl:top-6 space-y-4 sm:space-y-6">
            <Card>
              <CardBody className="p-5 space-y-3">
                {error && (
                  <div className="rounded-[10px] bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger)] text-[13px] px-3 py-2">
                    {error}
                  </div>
                )}
                {saved && (
                  <div role="status" className="rounded-[10px] bg-[color:var(--color-success-soft)] text-[color:var(--color-success-ink)] text-[13px] px-3 py-2">
                    Saved.
                  </div>
                )}
                <Button type="submit" className="w-full" loading={busy === "save"}>
                  {initial ? "Save role" : "Create role"}
                </Button>
                {initial &&
                  (confirmDelete ? (
                    <div className="space-y-2">
                      <p className="text-[12.5px] text-[color:var(--color-text-muted)]">Delete “{initial.name}”? This can&apos;t be undone.</p>
                      <div className="flex gap-2">
                        <Button type="button" variant="secondary" className="flex-1" onClick={() => setConfirmDelete(false)}>
                          Keep it
                        </Button>
                        <Button type="button" variant="danger" className="flex-1" loading={busy === "delete"} onClick={remove}>
                          Delete
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      className="w-full"
                      disabled={members.length > 0}
                      onClick={() => setConfirmDelete(true)}
                    >
                      Delete role
                    </Button>
                  ))}
                {initial && members.length > 0 && (
                  <p className="text-[11.5px] text-[color:var(--color-text-subtle)]">
                    To delete this role, take it away from the admins below first.
                  </p>
                )}
              </CardBody>
            </Card>

            {initial && (
              <Card>
                <CardHeader>
                  <CardTitle>Who has it</CardTitle>
                  <CardDescription>
                    {members.length === 0 ? "Nobody yet. Give it to an admin on their page." : `${members.length} admin${members.length === 1 ? "" : "s"}.`}
                  </CardDescription>
                </CardHeader>
                {members.length > 0 && (
                  <CardBody className="pt-0">
                    <ul className="divide-y divide-[color:var(--color-border-soft)]">
                      {members.map((m) => (
                        <li key={m.id}>
                          <Link
                            href={`/admin/admins/${m.id}`}
                            className="flex items-center justify-between gap-2 py-2.5 text-[13px] hover:text-[color:var(--color-brand)]"
                          >
                            <span className="min-w-0">
                              <span className="block font-medium truncate">{m.displayName}</span>
                              <span className="block text-[12px] text-[color:var(--color-text-muted)] truncate">{m.email}</span>
                            </span>
                            {!m.isActive && (
                              <span className="shrink-0 text-[10.5px] text-[color:var(--color-text-subtle)]">Deactivated</span>
                            )}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </CardBody>
                )}
              </Card>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}
