"use client";

/**
 * /groups — browse. Category chips with counts, a search, the member's own
 * groups first (a pending one included, so it isn't lost), then approved
 * groups biggest first, 20 at a time. Server: lib/groups.ts listGroups.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { SiteShell, type ShellViewer } from "./site-shell";
import { PageHeading } from "./page-heading";
import { useT } from "./locale-context";
import type { GroupCard, PublicGroupCategory } from "@/lib/groups";
import { GROUPS_PAGE, GroupTile, LineIcon, StatusPill, TileSkeleton, btnPrimary, btnSecondary, cardClass, membersText } from "./group-parts";

export function GroupsClient({
  viewer,
  categories,
  mine,
  initialCategory,
}: {
  viewer: ShellViewer;
  categories: PublicGroupCategory[];
  mine: GroupCard[];
  initialCategory: string;
}) {
  const t = useT();
  const [category, setCategory] = useState(initialCategory);
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [groups, setGroups] = useState<GroupCard[] | null>(null);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const seq = useRef(0);

  // Search after a pause in typing, not on every key.
  useEffect(() => {
    const id = setTimeout(() => setQ(typed.trim()), 300);
    return () => clearTimeout(id);
  }, [typed]);

  const fetchPage = useCallback(
    async (p: number) => {
      const params = new URLSearchParams({ page: String(p), take: String(GROUPS_PAGE) });
      if (category) params.set("category", category);
      if (q) params.set("q", q);
      const res = await fetch(`/api/user/groups?${params}`, { cache: "no-store" }).catch(() => null);
      if (!res?.ok) return null;
      const d = (await res.json().catch(() => ({}))) as { groups?: GroupCard[] };
      return d.groups ?? [];
    },
    [category, q],
  );

  useEffect(() => {
    const mineSeq = ++seq.current;
    setGroups(null);
    setFailed(false);
    setPage(1);
    void fetchPage(1).then((list) => {
      if (mineSeq !== seq.current) return;
      if (!list) return setFailed(true);
      setGroups(list);
      setMore(list.length >= GROUPS_PAGE);
    });
  }, [fetchPage]);

  const loadMore = async () => {
    setLoadingMore(true);
    const list = await fetchPage(page + 1);
    setLoadingMore(false);
    if (!list) return;
    setPage((p) => p + 1);
    setGroups((g) => [...(g ?? []), ...list.filter((x) => !(g ?? []).some((y) => y.id === x.id))]);
    setMore(list.length >= GROUPS_PAGE);
  };

  const chip = (active: boolean) =>
    `inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors ${
      active
        ? "border-[color:var(--color-brand)] bg-[color:var(--color-brand)] text-[color:var(--color-on-brand)]"
        : "border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] text-[color:var(--color-text-muted)] hover:border-[color:var(--color-brand)]"
    }`;

  const picked = categories.find((c) => c.slug === category);

  return (
    <SiteShell viewer={viewer}>
      <PageHeading
        title={t("page.groupsTitle", "Groups")}
        intro={t("page.groupsIntro", "People who come together around a cause: missions to turn up for, petitions they back, and a chat of their own.")}
        actions={
          <Link href="/groups/new" className={btnPrimary}>
            <LineIcon name="plus" size={16} />
            {t("groups.start", "Start a group")}
          </Link>
        }
      />

      {mine.length > 0 && (
        <section className={`${cardClass} mb-5 p-4`}>
          <h2 className="text-[12px] font-semibold uppercase tracking-wide text-[color:var(--color-text-subtle)]">{t("groups.yours", "Your groups")}</h2>
          <ul className="mt-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
            {mine.map((g) => (
              <li key={g.id} className="shrink-0">
                <Link
                  href={`/groups/${g.slug}`}
                  className="flex w-[220px] items-center gap-2.5 rounded-xl border border-[color:var(--color-border-soft)] px-3 py-2.5 hover:border-[color:var(--color-brand)]"
                >
                  <span className="text-[20px]" aria-hidden>{g.category?.emoji ?? ""}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium">{g.name}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-[12px] text-[color:var(--color-text-subtle)]">
                      {g.status === "APPROVED" ? membersText(t, g.memberCount) : <StatusPill status={g.status} />}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mb-3 flex flex-col gap-3">
        <label className="relative block">
          <span className="sr-only">{t("groups.search", "Search groups")}</span>
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[color:var(--color-text-subtle)]">
            <LineIcon name="search" size={16} />
          </span>
          <input
            type="search"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            maxLength={80}
            placeholder={t("groups.searchPlaceholder", "Search groups by name")}
            className="w-full rounded-full border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] py-2.5 pl-10 pr-4 text-[14px] outline-none focus-visible:border-[color:var(--color-brand)]"
          />
        </label>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]" role="tablist" aria-label={t("groups.categories", "Group categories")}>
          <button type="button" role="tab" aria-selected={!category} onClick={() => setCategory("")} className={chip(!category)}>
            {t("common.all", "All")}
          </button>
          {categories.map((c) => (
            <button key={c.id} type="button" role="tab" aria-selected={category === c.slug} onClick={() => setCategory(c.slug)} className={chip(category === c.slug)}>
              {c.emoji ? <span aria-hidden>{c.emoji}</span> : null}
              <span className="whitespace-nowrap">{c.name}</span>
              <span className="tabular-nums opacity-70">{c.groupCount}</span>
            </button>
          ))}
        </div>
        {picked?.description && <p className="text-[13px] text-[color:var(--color-text-muted)]">{picked.description}</p>}
      </div>

      {failed ? (
        <div className={`${cardClass} p-8 text-center`}>
          <p className="text-[14px] text-[color:var(--color-text-muted)]">{t("groups.loadFailed", "Couldn't load groups. Check your connection and try again.")}</p>
        </div>
      ) : groups === null ? (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(240px,1fr))]">
          <TileSkeleton />
        </div>
      ) : groups.length === 0 ? (
        <div className={`${cardClass} p-10 text-center`}>
          <p className="text-[15px] font-medium">
            {q ? t("groups.noMatch", "No groups match that search") : picked ? t("common.nothingHere", "Nothing here yet") : t("groups.none", "No groups yet")}
          </p>
          <p className="mt-1 text-[13.5px] text-[color:var(--color-text-muted)]">{t("groups.emptyBlurb", "Start one and bring people together around a cause.")}</p>
          <Link href="/groups/new" className={`${btnPrimary} mt-4`}>
            {t("groups.start", "Start a group")}
          </Link>
        </div>
      ) : (
        <>
          <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(240px,1fr))]">
            {groups.map((g) => (
              <GroupTile key={g.id} group={g} />
            ))}
            {loadingMore && <TileSkeleton count={3} />}
          </div>
          {more && !loadingMore && (
            <div className="mt-5 flex justify-center">
              <button type="button" onClick={() => void loadMore()} className={btnSecondary}>
                {t("common.showMore", "Show more")}
              </button>
            </div>
          )}
        </>
      )}
    </SiteShell>
  );
}
