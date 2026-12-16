"use client";

/**
 * Pieces the Groups pages share: the card, the cover, status pills,
 * dates, and one fetch helper. Server rules live in lib/groups.ts; these
 * only show them.
 */

import Link from "next/link";
import { Img } from "@/components/ui/img";
import type { GroupCard } from "@/lib/groups";
import type { TFunction } from "@/lib/i18n-core";
import { serverText } from "@/lib/i18n-core";
import { useT } from "./locale-context";

export const GROUPS_PAGE = 20;

export const btnPrimary =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-[color:var(--color-brand)] px-4 text-[14px] font-semibold text-[color:var(--color-on-brand)] transition-colors hover:bg-[color:var(--color-brand-hover)] disabled:opacity-60";
export const btnSecondary =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-4 text-[14px] font-medium text-[color:var(--color-text-muted)] transition-colors hover:border-[color:var(--color-brand)] hover:text-[color:var(--color-text)] disabled:opacity-60";
export const cardClass =
  "rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] shadow-card";
export const inputClass =
  "w-full rounded-xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface-muted)] px-3.5 py-2.5 text-[14px] outline-none focus-visible:border-[color:var(--color-brand)]";

/** JSON fetch that always answers: `error` is the server's sentence, translated, or a fallback. */
export async function callApi<T>(
  t: TFunction,
  url: string,
  init: { method?: string; body?: unknown } = {},
  fallback?: string,
): Promise<{ ok: true; data: T } | { ok: false; error: string; status: number; data: Record<string, unknown> }> {
  const res = await fetch(url, {
    method: init.method ?? "GET",
    cache: "no-store",
    ...(init.body !== undefined ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(init.body) } : {}),
  }).catch(() => null);
  const data = ((await res?.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
  if (res?.ok) return { ok: true, data: data as T };
  const msg = typeof data.error === "string" ? data.error : "";
  return {
    ok: false,
    status: res?.status ?? 0,
    data,
    error: serverText(t, msg) || fallback || t("common.somethingWrong", "Something went wrong. Please try again."),
  };
}

/** "1 member" / "12 members". */
export function membersText(t: TFunction, n: number): string {
  return n === 1 ? t("groups.oneMember", "1 member") : t("groups.nMembers", "{n} members", { n: n.toLocaleString() });
}

/** "3 of 6 responders" / "3 responders". */
export function respondersText(t: TFunction, count: number, needed: number | null | undefined): string {
  if (needed != null) return t("missions.respondersOf", "{count} of {needed} responders", { count, needed });
  return count === 1 ? t("missions.oneResponder", "1 responder") : t("missions.nResponders", "{count} responders", { count });
}

/**
 * "Sat 20 Dec, 10:00 – 13:00" in the reader's own zone. Rendered with
 * suppressHydrationWarning by callers: the server's zone may differ.
 */
export function whenText(startsAt: string | null, endsAt: string | null): string {
  if (!startsAt) return "";
  const s = new Date(startsAt);
  const day = s.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const time = (d: Date) => d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  if (!endsAt) return `${day}, ${time(s)}`;
  const e = new Date(endsAt);
  const sameDay = s.toDateString() === e.toDateString();
  return sameDay
    ? `${day}, ${time(s)} – ${time(e)}`
    : `${day}, ${time(s)} – ${e.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}, ${time(e)}`;
}

export function dayText(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

/** The cover, or the category's colour and emoji when there is none. */
export function GroupCover({
  url,
  category,
  className = "",
  small = false,
}: {
  url: string | null;
  category: { emoji: string | null; color: string | null } | null;
  className?: string;
  /** A thumbnail: a smaller emoji. */
  small?: boolean;
}) {
  if (url) return <Img src={url} alt="" className={`h-full w-full object-cover ${className}`} />;
  const color = category?.color ?? "#64748b";
  return (
    <div
      className={`flex h-full w-full items-center justify-center ${className}`}
      style={{ background: `linear-gradient(135deg, ${color}33, ${color}14)` }}
      aria-hidden
    >
      <span className={small ? "text-[18px]" : "text-[34px]"}>{category?.emoji ?? ""}</span>
    </div>
  );
}

export function StatusPill({ status }: { status: string }) {
  const t = useT();
  if (status === "APPROVED") return null;
  const pending = status === "PENDING";
  return (
    <span
      className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide ${
        pending
          ? "bg-[color:var(--color-brand)]/12 text-[color:var(--color-brand)]"
          : "bg-[color:var(--color-danger)]/10 text-[color:var(--color-danger)]"
      }`}
    >
      {pending ? t("common.inReview", "In review") : status === "REJECTED" ? t("common.notApproved", "Not approved") : t("groups.removed", "Removed")}
    </span>
  );
}

export function RolePill({ role }: { role: string | null }) {
  const t = useT();
  if (role !== "OWNER" && role !== "MODERATOR") return null;
  return (
    <span className="shrink-0 rounded-full bg-[color:var(--color-surface-muted)] px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-[color:var(--color-text-muted)]">
      {role === "OWNER" ? t("groups.owner", "Owner") : t("groups.moderator", "Moderator")}
    </span>
  );
}

export function GroupTile({ group }: { group: GroupCard }) {
  const t = useT();
  return (
    <Link
      href={`/groups/${group.slug}`}
      className={`${cardClass} group block overflow-hidden transition-shadow hover:shadow-md`}
    >
      <div className="aspect-[16/7] w-full overflow-hidden bg-[color:var(--color-surface-muted)]">
        <GroupCover url={group.coverUrl} category={group.category} />
      </div>
      <div className="p-4">
        <div className="flex items-center gap-2">
          {group.category && (
            <span className="min-w-0 truncate text-[12px] font-medium text-[color:var(--color-text-subtle)]">
              {group.category.emoji ? `${group.category.emoji} ` : ""}
              {group.category.name}
            </span>
          )}
          <span className="ml-auto flex gap-1">
            <StatusPill status={group.status} />
            <RolePill role={group.myRole} />
          </span>
        </div>
        <h3 className="mt-1 line-clamp-2 text-[16px] font-semibold leading-snug group-hover:text-[color:var(--color-brand)]">{group.name}</h3>
        {group.tagline && <p className="mt-1 line-clamp-2 text-[13.5px] text-[color:var(--color-text-muted)]">{group.tagline}</p>}
        <p className="mt-2 text-[12.5px] tabular-nums text-[color:var(--color-text-subtle)]">
          {membersText(t, group.memberCount)}
          {group.liveMissions > 0
            ? ` · ${group.liveMissions === 1 ? t("groups.oneMission", "1 mission running") : t("groups.nMissions", "{n} missions running", { n: group.liveMissions })}`
            : ""}
          {group.myRole === "MEMBER" ? ` · ${t("groups.joined", "Joined")}` : ""}
        </p>
      </div>
    </Link>
  );
}

export function TileSkeleton({ count = 6 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={`${cardClass} overflow-hidden`} aria-hidden>
          <div className="aspect-[16/7] w-full animate-pulse bg-[color:var(--color-surface-muted)]" />
          <div className="space-y-2 p-4">
            <div className="h-3 w-1/3 animate-pulse rounded bg-[color:var(--color-surface-muted)]" />
            <div className="h-4 w-3/4 animate-pulse rounded bg-[color:var(--color-surface-muted)]" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-[color:var(--color-surface-muted)]" />
          </div>
        </div>
      ))}
    </>
  );
}

export function Avatar({ name, url, size = 32 }: { name: string; url: string | null; size?: number }) {
  if (url) {
    return <Img src={url} alt="" variant="thumb" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full bg-[color:var(--color-brand-soft)] font-semibold text-[color:var(--color-brand-ink)]"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
      aria-hidden
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

/** A thin progress bar. */
export function Bar({ value, max, tone = "brand" }: { value: number; max: number; tone?: "brand" | "muted" }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[color:var(--color-surface-muted)]" aria-hidden>
      <div
        className={`h-full rounded-full ${tone === "brand" ? "bg-[color:var(--color-brand)]" : "bg-[color:var(--color-text-subtle)]"}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/** Line icons used on these pages (24×24, 1.7 stroke, like nav-icons). */
export function LineIcon({ name, size = 18 }: { name: "chat" | "flag" | "people" | "pin" | "clock" | "back" | "search" | "plus" | "check"; size?: number }) {
  const paths: Record<typeof name, React.ReactNode> = {
    chat: <path d="M4 6.5A2.5 2.5 0 016.5 4h11A2.5 2.5 0 0120 6.5v7a2.5 2.5 0 01-2.5 2.5H9l-5 4v-4H6.5A2.5 2.5 0 014 13.5v-7z" />,
    flag: <path d="M5.5 20.5V4.5M5.5 5h11l-2 4 2 4h-11" />,
    people: (
      <>
        <circle cx="9" cy="8.5" r="3" />
        <path d="M3.5 19.5c0-3 2.5-5.3 5.5-5.3s5.5 2.3 5.5 5.3" />
        <circle cx="17" cy="9.5" r="2.3" />
        <path d="M16.5 14.4c2.3.3 4 2.2 4 4.6" />
      </>
    ),
    pin: (
      <>
        <path d="M12 20.5s-6-5.4-6-10.5a6 6 0 1112 0c0 5.1-6 10.5-6 10.5z" />
        <circle cx="12" cy="10" r="2.2" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="8" />
        <path d="M12 8v4.5l3 1.8" />
      </>
    ),
    back: <path d="M14.5 5.5L8 12l6.5 6.5" />,
    search: (
      <>
        <circle cx="11" cy="11" r="6" />
        <path d="M20 20l-4.5-4.5" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {paths[name]}
    </svg>
  );
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <nav className="mb-3">
      <Link href={href} className="inline-flex items-center gap-1 text-[13px] font-medium text-[color:var(--color-text-muted)] hover:text-[color:var(--color-brand)]">
        <LineIcon name="back" size={14} />
        {label}
      </Link>
    </nav>
  );
}
