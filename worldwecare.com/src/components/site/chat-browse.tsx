"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { SiteShell, type ShellViewer } from "./site-shell";
import { useCountry } from "./country-context";
import { TierBadge, tierText, type Tier } from "./chat-tier";
import { PageHeading } from "./page-heading";
import { useT } from "./locale-context";
import { TranslatedContent } from "./translated-content";

interface Room {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  tier: Tier;
  emoji: string | null;
  color: string | null;
  categoryId: string | null;
  categoryName: string | null;
  categorySort: number;
  memberCount: number;
  messageCount: number;
  membership: string | null;
  isMember: boolean;
  unread: number;
}

export function ChatBrowse({
  viewer,
}: {
  viewer: ShellViewer;
}) {
  const t = useT();
  const { countryId } = useCountry();
  const [rooms, setRooms] = useState<Room[] | null>(null);
  // Search and filters, on the page (the list is already all here) — same as the app's room search.
  const [q, setQ] = useState("");
  const [tier, setTier] = useState<Tier | "">("");
  const [category, setCategory] = useState<string>("");

  useEffect(() => {
    let alive = true;
    setRooms(null);
    const qs = countryId ? `?countryId=${encodeURIComponent(countryId)}` : "";
    fetch(`/api/user/chatrooms${qs}`)
      .then((r) => r.json())
      .then((d) => {
        if (alive) setRooms(d.rooms ?? []);
      })
      .catch(() => {
        if (alive) setRooms([]);
      });
    return () => {
      alive = false;
    };
  }, [countryId]);

  const tiers = tierText(t);
  const tierCounts = useMemo(() => {
    const c = new Map<Tier, number>();
    for (const r of rooms ?? []) c.set(r.tier, (c.get(r.tier) ?? 0) + 1);
    return c;
  }, [rooms]);
  const categories = useMemo(() => {
    const map = new Map<string, { id: string; name: string; sort: number }>();
    for (const r of rooms ?? []) {
      const id = r.categoryId ?? "_none";
      if (!map.has(id)) map.set(id, { id, name: r.categoryName ?? t("report.other", "Other"), sort: r.categorySort });
    }
    return [...map.values()].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
  }, [rooms, t]);
  const filtered = useMemo(() => {
    if (!rooms) return null;
    const term = q.trim().toLowerCase();
    return rooms.filter(
      (r) =>
        (!tier || r.tier === tier) &&
        (!category || (r.categoryId ?? "_none") === category) &&
        (!term || r.name.toLowerCase().includes(term) || (r.description ?? "").toLowerCase().includes(term)),
    );
  }, [rooms, q, tier, category]);
  const isFiltered = !!q.trim() || !!tier || !!category;

  const groups = useMemo(() => {
    if (!filtered) return [];
    const map = new Map<string, { name: string; sort: number; rooms: Room[] }>();
    for (const r of filtered) {
      const key = r.categoryId ?? "_none";
      const name = r.categoryName ?? t("report.other", "Other");
      if (!map.has(key)) map.set(key, { name, sort: r.categorySort, rooms: [] });
      map.get(key)!.rooms.push(r);
    }
    return [...map.values()].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
  }, [filtered, t]);

  return (
    <SiteShell viewer={viewer}>
      <PageHeading
          title={t("page.chatroomsTitle", "Chatrooms")}
          intro={t("page.chatroomsIntro", "Find people who understand. Read first, post when you're ready — anonymously if that's safer.")}
        />

      {rooms === null ? (
        <BrowseSkeleton />
      ) : rooms.length === 0 ? (
        <div className="rounded-[16px] bg-[color:var(--color-surface)] border border-[color:var(--color-border)] p-8 text-center">
          <p className="text-[15px] font-semibold tracking-[-0.01em]">{t("chat.noRooms", "No rooms yet")}</p>
          <p className="mt-1 text-[13px] text-[color:var(--color-text-muted)]">
            {t("chat.noRoomsBlurb", "Chatrooms will appear here as they open. Check back soon.")}
          </p>
        </div>
      ) : (
        <div className="space-y-7">
          <div className="space-y-2.5">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <svg aria-hidden width="15" height="15" viewBox="0 0 20 20" fill="none" className="absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--color-text-subtle)]"><circle cx="9" cy="9" r="5.5" stroke="currentColor" strokeWidth="1.6"/><path d="M13.2 13.2L17 17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  aria-label={t("chat.searchRooms", "Search rooms")}
                  placeholder={t("chat.searchRoomsPlaceholder", "Search by name or topic")}
                  className="h-10 w-full rounded-full border border-[color:var(--color-border)] bg-[color:var(--color-surface)] pl-9 pr-3 text-[13.5px] placeholder:text-[color:var(--color-text-subtle)] focus:outline-none focus:border-[color:var(--color-brand)] focus:ring-4 focus:ring-[color:var(--color-brand-soft)]"
                />
              </div>
              {categories.length > 1 && (
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  aria-label={t("chat.filterCategory", "Category")}
                  className="h-10 rounded-full border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3.5 text-[13.5px] focus:outline-none focus:border-[color:var(--color-brand)] sm:w-56"
                >
                  <option value="">{t("chat.allCategories", "All categories")}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              )}
            </div>
            {tierCounts.size > 1 && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("chat.filterTier", "Room type")}>
                <FilterChip active={!tier} onClick={() => setTier("")}>
                  {t("chat.filterAll", "All")} · {rooms.length}
                </FilterChip>
                {(Object.keys(tiers) as Tier[]).filter((k) => tierCounts.get(k)).map((k) => (
                  <FilterChip key={k} active={tier === k} onClick={() => setTier(tier === k ? "" : k)}>
                    {tiers[k].label} · {tierCounts.get(k)}
                  </FilterChip>
                ))}
              </div>
            )}
          </div>

          {groups.length === 0 && (
            <div className="rounded-[16px] bg-[color:var(--color-surface)] border border-[color:var(--color-border)] p-8 text-center">
              <p className="text-[15px] font-semibold tracking-[-0.01em]">
                {q.trim()
                  ? t("chat.nothingFor", "Nothing for \u201c{q}\u201d", { q: q.trim() })
                  : t("chat.noRoomsMatch", "No rooms match")}
              </p>
              <p className="mt-1 text-[13px] text-[color:var(--color-text-muted)]">{t("chat.noMatchHint", "Try another word or clear the filters.")}</p>
              {isFiltered && (
                <button
                  type="button"
                  onClick={() => { setQ(""); setTier(""); setCategory(""); }}
                  className="mt-3 text-[13px] font-medium text-[color:var(--color-brand)] hover:underline"
                >
                  {t("chat.clearFilters", "Clear filters")}
                </button>
              )}
            </div>
          )}

          {groups.map((g) => (
            <section key={g.name}>
              <h2 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-subtle)] mb-2.5 px-1">
                {g.name}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {g.rooms.map((r) => (
                  <RoomCard key={r.id} room={r} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </SiteShell>
  );
}

function RoomCard({ room }: { room: Room }) {
  const t = useT();
  return (
    <Link
      href={`/chatrooms/${room.slug}`}
      className="group flex items-start gap-3 rounded-[16px] bg-[color:var(--color-surface)] border border-[color:var(--color-border)] p-4 hover:border-[color:var(--color-border-strong)] hover:shadow-[var(--shadow-card)] transition-all"
    >
      <div
        className="shrink-0 h-11 w-11 rounded-[12px] flex items-center justify-center text-[20px]"
        style={{ background: room.color ? `${room.color}1a` : "var(--color-brand-soft)" }}
      >
        {room.emoji ?? "💬"}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-[14.5px] font-semibold tracking-[-0.01em] truncate">
            <TranslatedContent kind="room" id={room.id} field="name" text={room.name} toggle={false} />
          </p>
          <TierBadge tier={room.tier} />
          {room.isMember && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand-ink)] font-medium">
              {t("chat.joined", "Joined")}
            </span>
          )}
          {room.unread > 0 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[color:var(--color-brand)] text-[color:var(--color-on-brand)] font-semibold tabular-nums">
              {room.unread > 99 ? "99+" : room.unread} new
            </span>
          )}
        </div>
        {room.description && (
          <p className="mt-1 text-[12.5px] text-[color:var(--color-text-muted)] leading-snug line-clamp-2">
            <TranslatedContent kind="room" id={room.id} field="description" text={room.description} toggle={false} />
          </p>
        )}
        <p className="mt-1.5 text-[11.5px] text-[color:var(--color-text-subtle)] tabular-nums">
          {room.memberCount.toLocaleString()} {room.memberCount === 1 ? t("chat.member", "member") : t("chat.members", "members")} ·{" "}
          {room.messageCount.toLocaleString()} {room.messageCount === 1 ? t("chat.message", "message") : t("chat.messages", "messages")}
        </p>
      </div>
    </Link>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex min-h-8 items-center rounded-full border px-3 text-[12px] font-medium tabular-nums transition-colors ${
        active
          ? "border-[color:var(--color-brand)] bg-[color:var(--color-brand)] text-[color:var(--color-on-brand)]"
          : "border-[color:var(--color-border)] bg-[color:var(--color-surface)] text-[color:var(--color-text-muted)] hover:border-[color:var(--color-brand)]"
      }`}
    >
      {children}
    </button>
  );
}

function BrowseSkeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="rounded-[16px] bg-[color:var(--color-surface)] border border-[color:var(--color-border)] p-4 animate-pulse">
          <div className="flex gap-3">
            <div className="h-11 w-11 rounded-[12px] bg-[color:var(--color-surface-muted)]" />
            <div className="flex-1 space-y-2">
              <div className="h-3 w-32 rounded bg-[color:var(--color-surface-muted)]" />
              <div className="h-2.5 w-full rounded bg-[color:var(--color-surface-muted)]" />
              <div className="h-2.5 w-24 rounded bg-[color:var(--color-surface-muted)]" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
