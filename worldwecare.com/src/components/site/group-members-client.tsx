"use client";

/**
 * /groups/[slug]/members — who's in the group. The owner removes anyone
 * but themselves, a moderator removes plain members (lib/groups.ts rule
 * 7); removed members are listed for them, with "Let back in".
 */

import { useState } from "react";
import Link from "next/link";
import { SiteShell, type ShellViewer } from "./site-shell";
import { useT } from "./locale-context";
import { ConfirmDialog } from "./confirm-dialog";
import type { listGroupMembers } from "@/lib/groups";
import { Avatar, BackLink, RolePill, btnSecondary, callApi, cardClass, dayText, membersText } from "./group-parts";

type List = NonNullable<Awaited<ReturnType<typeof listGroupMembers>>>;

export function GroupMembersClient({ viewer, group, initial }: { viewer: ShellViewer; group: { slug: string; name: string }; initial: List }) {
  const t = useT();
  const [list, setList] = useState(initial);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reload = async () => {
    const r = await callApi<List>(t, `/api/user/groups/${group.slug}/members`);
    if (r.ok) setList(r.data);
  };

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    setError(null);
    const r = await callApi<{ petitionsRemoved: number }>(t, `/api/user/groups/${group.slug}/members/${removing.id}`, { method: "DELETE" });
    setBusy(false);
    const who = removing.name;
    setRemoving(null);
    if (!r.ok) return setError(r.error);
    setNotice(
      r.data.petitionsRemoved
        ? r.data.petitionsRemoved === 1
          ? t("groups.removedWithOnePetition", "{name} was removed, with 1 petition", { name: who })
          : t("groups.removedWithPetitions", "{name} was removed, with {count} petitions", { name: who, count: r.data.petitionsRemoved })
        : t("groups.removedMember", "{name} was removed", { name: who }),
    );
    await reload();
  };

  const restore = async (m: { id: string; name: string }) => {
    setBusy(true);
    setError(null);
    const r = await callApi(t, `/api/user/groups/${group.slug}/removed/${m.id}`, { method: "DELETE" });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setNotice(t("groups.letBackIn", "{name} can join again", { name: m.name }));
    await reload();
  };

  return (
    <SiteShell viewer={viewer}>
      <BackLink href={`/groups/${group.slug}`} label={group.name} />
      <h1 className="mb-1 text-[22px] font-semibold tracking-[-0.02em]">{t("groups.membersTitle", "Members")}</h1>
      <p className="mb-4 text-[13.5px] text-[color:var(--color-text-muted)]">{membersText(t, list.members.length)}</p>

      {(error || notice) && (
        <p className={`mb-3 text-[13px] ${error ? "text-[color:var(--color-danger)]" : "text-[color:var(--color-brand)]"}`} role={error ? "alert" : "status"}>
          {error ?? notice}
        </p>
      )}

      <section className={`${cardClass} overflow-hidden`}>
        <ul className="divide-y divide-[color:var(--color-border-soft)]">
          {list.members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-4 py-3">
              <Avatar name={m.name} url={m.avatar} size={36} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <Link href={`/u/${m.id}`} className="truncate text-[14px] font-medium hover:underline">
                    {m.name}
                  </Link>
                  <RolePill role={m.role} />
                </span>
                <span className="block text-[12px] text-[color:var(--color-text-subtle)]" suppressHydrationWarning>
                  {t("groups.joinedOn", "Joined {date}", { date: dayText(m.joinedAt) })}
                </span>
              </span>
              {m.canRemove && (
                <button type="button" onClick={() => setRemoving({ id: m.id, name: m.name })} disabled={busy} className="min-h-11 shrink-0 px-2 text-[13px] font-medium text-[color:var(--color-text-subtle)] hover:text-[color:var(--color-danger)]">
                  {t("groups.remove", "Remove")}
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      {list.canManage && list.removed.length > 0 && (
        <section className={`${cardClass} mt-4 overflow-hidden`}>
          <h2 className="border-b border-[color:var(--color-border-soft)] px-4 py-3 text-[14px] font-semibold">{t("groups.removedHeading", "Removed")}</h2>
          <ul className="divide-y divide-[color:var(--color-border-soft)]">
            {list.removed.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-medium">{m.name}</span>
                  <span className="block text-[12px] text-[color:var(--color-text-subtle)]" suppressHydrationWarning>
                    {t("groups.removedOn", "Removed {date}", { date: dayText(m.removedAt) })}
                  </span>
                </span>
                <button type="button" onClick={() => void restore(m)} disabled={busy} className={btnSecondary}>
                  {t("groups.letBackInButton", "Let back in")}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ConfirmDialog
        open={!!removing}
        danger
        title={t("groups.removeTitle", "Remove {name}?", { name: removing?.name ?? "" })}
        message={t("groups.removeMessage", "They leave the group and its chat, and every petition they posted here is taken out. They can't join again unless you let them back in.")}
        confirmLabel={t("groups.remove", "Remove")}
        loading={busy}
        onConfirm={() => void remove()}
        onCancel={() => setRemoving(null)}
      />
    </SiteShell>
  );
}
