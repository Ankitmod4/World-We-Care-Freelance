"use client";

/**
 * On a petition's page: the groups whose members voted to back it, and
 * "Ask a group" — post it into one of your groups for its members' vote
 * (lib/groups.ts rules 2 and 6). Posting itself happens on the group's
 * page, which opens with this petition picked.
 */

import { useState } from "react";
import Link from "next/link";
import { useT } from "./locale-context";
import type { groupsForPetition } from "@/lib/groups";
import { GroupCover, LineIcon, btnSecondary, callApi, cardClass, dayText, membersText } from "./group-parts";

type SupportedBy = Awaited<ReturnType<typeof groupsForPetition>>;

interface Postable {
  slug: string;
  name: string;
  coverUrl: string | null;
  memberCount: number;
  alreadyPosted: boolean;
  nextPetitionAt: string | null;
}

export function PetitionGroups({ petitionSlug, open, supportedBy }: { petitionSlug: string; open: boolean; supportedBy: SupportedBy }) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const [groups, setGroups] = useState<Postable[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ask = async () => {
    setAsking(true);
    if (groups) return;
    const r = await callApi<{ groups: Postable[] }>(t, `/api/user/groups/postable?petition=${encodeURIComponent(petitionSlug)}`);
    if (!r.ok) return setError(r.error);
    setGroups(r.data.groups);
  };

  if (!open && supportedBy.total === 0) return null;

  return (
    <section className={`${cardClass} mt-4 overflow-hidden`}>
      <div className="flex flex-wrap items-center gap-3 border-b border-[color:var(--color-border-soft)] px-5 py-3.5">
        <h2 className="min-w-0 flex-1 text-[14px] font-semibold">
          {supportedBy.total > 0
            ? supportedBy.total === 1
              ? t("petitionGroups.oneGroup", "Supported by 1 group")
              : t("petitionGroups.nGroups", "Supported by {count} groups", { count: supportedBy.total })
            : t("petitionGroups.heading", "Groups")}
        </h2>
        {open && !asking && (
          <button type="button" onClick={() => void ask()} className={btnSecondary}>
            <LineIcon name="people" size={16} />
            {t("petitionGroups.ask", "Ask a group")}
          </button>
        )}
      </div>

      {supportedBy.groups.length > 0 && (
        <ul className="divide-y divide-[color:var(--color-border-soft)]">
          {supportedBy.groups.map((g) => (
            <li key={g.slug}>
              <Link href={`/groups/${g.slug}`} className="flex items-center gap-3 px-5 py-3 hover:bg-[color:var(--color-surface-muted)]">
                <span className="h-10 w-10 shrink-0 overflow-hidden rounded-xl">
                  <GroupCover url={g.coverUrl} category={g.category} small />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-medium">{g.name}</span>
                  <span className="block text-[12px] text-[color:var(--color-text-subtle)]">
                    {membersText(t, g.memberCount)} · <span suppressHydrationWarning>{t("petitionGroups.backedOn", "backed {date}", { date: dayText(g.backedAt) })}</span>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {supportedBy.total === 0 && !asking && (
        <p className="px-5 py-4 text-[13px] text-[color:var(--color-text-muted)]">
          {t("petitionGroups.none", "No group backs this yet. Post it in a group you're in, and its members vote on supporting it.")}
        </p>
      )}

      {asking && (
        <div className="border-t border-[color:var(--color-border-soft)] px-5 py-4">
          <p className="mb-2 text-[13px] font-medium">{t("petitionGroups.pick", "Post it in one of your groups")}</p>
          {error ? (
            <p className="text-[13px] text-[color:var(--color-danger)]" role="alert">
              {error}
            </p>
          ) : groups === null ? (
            <ul className="space-y-2" aria-hidden>
              {[0, 1].map((i) => (
                <li key={i} className="h-12 animate-pulse rounded-xl bg-[color:var(--color-surface-muted)]" />
              ))}
            </ul>
          ) : groups.length === 0 ? (
            <p className="text-[13px] text-[color:var(--color-text-muted)]">
              {t("petitionGroups.noGroups", "You're not in any groups yet.")}{" "}
              <Link href="/groups" className="font-medium text-[color:var(--color-brand)] hover:underline">
                {t("petitionGroups.findGroup", "Find a group")}
              </Link>
            </p>
          ) : (
            <ul className="space-y-2">
              {groups.map((g) => {
                const blocked = g.alreadyPosted || !!g.nextPetitionAt;
                const inner = (
                  <>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-medium">{g.name}</span>
                      <span className="block text-[12px] text-[color:var(--color-text-subtle)]" suppressHydrationWarning>
                        {g.alreadyPosted
                          ? t("petitionGroups.already", "Already in this group")
                          : g.nextPetitionAt
                            ? t("petitionGroups.nextOn", "You can post here again on {date}", { date: dayText(g.nextPetitionAt) })
                            : membersText(t, g.memberCount)}
                      </span>
                    </span>
                    {!blocked && <LineIcon name="plus" size={18} />}
                  </>
                );
                return (
                  <li key={g.slug}>
                    {blocked ? (
                      <div className="flex items-center gap-3 rounded-xl border border-[color:var(--color-border-soft)] px-3 py-2.5 opacity-60">{inner}</div>
                    ) : (
                      <Link
                        href={`/groups/${g.slug}?post=${encodeURIComponent(petitionSlug)}`}
                        className="flex items-center gap-3 rounded-xl border border-[color:var(--color-border-soft)] px-3 py-2.5 hover:border-[color:var(--color-brand)]"
                      >
                        {inner}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
