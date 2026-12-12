"use client";

/**
 * Small pieces the verification queue and its detail page share.
 * Words come from verification-labels.ts; these only style them.
 */

import { useMemo } from "react";
import { Img } from "@/components/ui/img";
import { cn } from "@/lib/utils";
import type { getVerificationAdmin, listVerificationsAdmin } from "@/lib/verifications";

export type AdminList = Awaited<ReturnType<typeof listVerificationsAdmin>>;
export type AdminListItem = AdminList["items"][number];
export type AdminDetail = NonNullable<Awaited<ReturnType<typeof getVerificationAdmin>>>;
export type VStatus = AdminListItem["status"];
export type VKind = AdminListItem["kind"];

const STATUS_STYLE: Record<VStatus, { pill: string; dot: string }> = {
  DRAFT: {
    pill: "bg-[color:var(--color-surface-hover)] text-[color:var(--color-text-muted)] border-transparent",
    dot: "bg-[color:var(--color-text-subtle)]",
  },
  SUBMITTED: {
    pill: "bg-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)] border-[color:var(--color-warning-soft)]",
    dot: "bg-[color:var(--color-warning)]",
  },
  NEEDS_INFO: {
    pill: "bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand-ink)] border-[color:var(--color-brand-soft)]",
    dot: "bg-[color:var(--color-brand)]",
  },
  APPROVED: {
    pill: "bg-[color:var(--color-success-soft)] text-[color:var(--color-success-ink)] border-[color:var(--color-success-soft)]",
    dot: "bg-[color:var(--color-success)]",
  },
  REJECTED: {
    pill: "bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger-ink)] border-[color:var(--color-danger-soft)]",
    dot: "bg-[color:var(--color-danger)]",
  },
  SUSPENDED: {
    pill: "bg-[color:var(--color-surface-hover)] text-[color:var(--color-text-muted)] border-transparent",
    dot: "bg-[color:var(--color-text-subtle)]",
  },
};

export function StatusPill({ status, label }: { status: VStatus; label: string }) {
  const s = STATUS_STYLE[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10.5px] font-medium whitespace-nowrap",
        s.pill,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", s.dot)} />
      {label}
    </span>
  );
}

export function KindPill({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[color:var(--color-surface-hover)] text-[color:var(--color-text-muted)] text-[10.5px] font-medium whitespace-nowrap">
      {label}
    </span>
  );
}

export function Avatar({
  user,
  size = "md",
}: {
  user: { avatarUrl: string | null; displayName: string };
  size?: "md" | "lg";
}) {
  const initials = useMemo(
    () =>
      user.displayName
        .split(/\s+/)
        .map((s) => s[0])
        .filter(Boolean)
        .slice(0, 2)
        .join("")
        .toUpperCase(),
    [user.displayName],
  );
  return (
    <div
      className={cn(
        "shrink-0 rounded-full bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand-ink)] flex items-center justify-center overflow-hidden",
        size === "lg" ? "h-12 w-12" : "h-9 w-9",
      )}
    >
      {user.avatarUrl ? (
        <Img src={user.avatarUrl} alt="" className="w-full h-full object-cover" />
      ) : (
        <span className={cn("font-semibold", size === "lg" ? "text-[15px]" : "text-[12.5px]")}>{initials || "?"}</span>
      )}
    </div>
  );
}

/**
 * A date in the reader's own locale and time zone. Rendered on the
 * server first, so the browser may disagree by a day or a format:
 * that is expected, not a bug.
 */
export function When({ iso, withTime = false }: { iso: string | null; withTime?: boolean }) {
  if (!iso) return <>—</>;
  const d = new Date(iso);
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {withTime ? d.toLocaleString() : d.toLocaleDateString()}
    </time>
  );
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
