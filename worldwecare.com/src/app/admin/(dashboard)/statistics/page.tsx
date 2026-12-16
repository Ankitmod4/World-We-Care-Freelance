import type { Metadata } from "next";
import Link from "next/link";
import { guardAdminPage } from "@/lib/admin-auth";
import { ReportError } from "@/lib/finance-reports";
import { platformStats, type PlatformStats } from "@/lib/platform-stats";
import { formatCents } from "@/lib/money";
import { Card, CardBody } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Statistics" };
export const dynamic = "force-dynamic";

/**
 * /admin/statistics — platform numbers for any range of days: members,
 * community, confessions, Rescue, First Responders, live, education,
 * money and support. Each admin sees the sections their role covers.
 * Server-rendered from a GET form, so a range can be bookmarked; the
 * same numbers download as CSV.
 */

const DAY = 86_400_000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function quickPicks(): Array<{ label: string; from: string; to: string }> {
  const today = new Date(`${iso(new Date())}T00:00:00.000Z`);
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth();
  return [
    { label: "Last 7 days", from: iso(new Date(today.getTime() - 6 * DAY)), to: iso(today) },
    { label: "Last 30 days", from: iso(new Date(today.getTime() - 29 * DAY)), to: iso(today) },
    { label: "This month", from: iso(new Date(Date.UTC(y, m, 1))), to: iso(today) },
    { label: "Last month", from: iso(new Date(Date.UTC(y, m - 1, 1))), to: iso(new Date(Date.UTC(y, m, 0))) },
    { label: "This year", from: iso(new Date(Date.UTC(y, 0, 1))), to: iso(today) },
  ];
}

const pill = (active: boolean) =>
  cn(
    "inline-flex h-8 items-center rounded-full px-3.5 text-[12.5px] font-medium transition-colors",
    active
      ? "bg-[color:var(--color-brand)] text-[color:var(--color-on-brand)]"
      : "border border-[color:var(--color-border)] text-[color:var(--color-text-muted)] hover:border-[color:var(--color-brand)] hover:text-[color:var(--color-text)]",
  );

const dateInput =
  "block h-10 w-full rounded-[12px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 " +
  "text-[14px] text-[color:var(--color-text)] focus:outline-none focus:border-[color:var(--color-brand)] focus:ring-4 focus:ring-[color:var(--color-brand-soft)]";

const button =
  "inline-flex h-10 items-center justify-center rounded-[12px] px-4 text-[13.5px] font-medium transition-colors";

export default async function AdminStatisticsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await guardAdminPage();
  const sp = await searchParams;
  const fromRaw = one(sp.from);
  const toRaw = one(sp.to);

  let stats: PlatformStats | null = null;
  let error: string | null = null;
  try {
    stats = await platformStats(admin, { from: fromRaw, to: toRaw });
  } catch (err) {
    if (!(err instanceof ReportError)) throw err;
    error = err.message;
  }
  const from = stats?.from ?? fromRaw ?? "";
  const to = stats?.to ?? toRaw ?? "";
  const csvHref = `/api/admin/statistics?${new URLSearchParams({ from, to, format: "csv" }).toString()}`;

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <header>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em]">Statistics</h1>
        <p className="mt-0.5 text-[13.5px] text-[color:var(--color-text-muted)]">
          What happened on World We Care in a range of days. You see the areas your role covers. Days are UTC.
        </p>
      </header>

      <Card>
        <CardBody className="space-y-3 p-4 sm:p-5">
          <div className="flex flex-wrap gap-2">
            {quickPicks().map((p) => (
              <Link key={p.label} href={`/admin/statistics?from=${p.from}&to=${p.to}`} className={pill(p.from === from && p.to === to)}>
                {p.label}
              </Link>
            ))}
          </div>
          <form method="get" className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-[color:var(--color-text-muted)]">From</span>
              <input type="date" name="from" defaultValue={from} className={dateInput} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-[color:var(--color-text-muted)]">To</span>
              <input type="date" name="to" defaultValue={to} className={dateInput} />
            </label>
            <button type="submit" className={cn(button, "bg-[color:var(--color-brand)] text-[color:var(--color-on-brand)]")}>
              Show
            </button>
            {stats && (
              <a href={csvHref} className={cn(button, "border border-[color:var(--color-border)] hover:bg-[color:var(--color-surface-hover)]")}>
                Download CSV
              </a>
            )}
          </form>
          {error && <p className="text-[13px] text-[color:var(--color-danger)]">{error}</p>}
        </CardBody>
      </Card>

      {stats && stats.sections.length === 0 && (
        <p className="text-[13.5px] text-[color:var(--color-text-muted)]">Your role doesn&apos;t cover any of these areas.</p>
      )}

      {stats && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {stats.sections.map((s) => (
            <Card key={s.key}>
              <CardBody className="p-4 sm:p-5">
                <h2 className="text-[15px] font-semibold">{s.title}</h2>
                <dl className="mt-3 divide-y divide-[color:var(--color-border-soft)]">
                  {s.rows.map((r) => (
                    <div key={r.label} className="flex items-baseline justify-between gap-3 py-2">
                      <dt className="min-w-0 text-[13px] text-[color:var(--color-text-muted)]">{r.label}</dt>
                      <dd className="shrink-0 text-[15px] font-semibold tabular-nums">
                        {r.kind === "money" ? formatCents(r.value, stats.currency) : r.value.toLocaleString("en")}
                      </dd>
                    </div>
                  ))}
                </dl>
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
