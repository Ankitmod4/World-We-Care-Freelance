/**
 * The coloured status chip for a verification. Plain markup, so the
 * server overview and the client form page can both use it.
 */

type StatusKey = "NONE" | "DRAFT" | "SUBMITTED" | "NEEDS_INFO" | "APPROVED" | "REJECTED" | "SUSPENDED";

const TONE: Record<StatusKey, string> = {
  NONE: "bg-[color:var(--color-surface-muted)] text-[color:var(--color-text-subtle)]",
  DRAFT: "bg-[color:var(--color-surface-muted)] text-[color:var(--color-text-muted)]",
  SUBMITTED: "bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand-ink)]",
  NEEDS_INFO: "bg-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)]",
  APPROVED: "bg-[color:var(--color-success-soft)] text-[color:var(--color-success-ink)]",
  REJECTED: "bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger-ink)]",
  SUSPENDED: "bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger-ink)]",
};

export function StatusPill({ status, label }: { status: StatusKey; label: string }) {
  return (
    <span className={`inline-flex shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${TONE[status]}`}>
      {label}
    </span>
  );
}
