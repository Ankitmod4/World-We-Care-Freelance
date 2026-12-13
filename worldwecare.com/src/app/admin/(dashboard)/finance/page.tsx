import type { Metadata } from "next";
import Link from "next/link";
import { guardAdminPage } from "@/lib/admin-auth";
import { canOpenPage } from "@/lib/admin-permissions";
import { ReportError, financeReport, resolveRange } from "@/lib/finance-reports";
import { formatCents } from "@/lib/money";
import { Card, CardBody } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { FinanceChart } from "./chart";

export const metadata: Metadata = { title: "Finance reports" };
export const dynamic = "force-dynamic";

/**
 * /admin/finance — what came in, what went back, what was paid out
 * and what the platform kept, for any range of days.
 *
 * Server-rendered straight from `financeReport()`, like the dashboard:
 * every control is a link or a GET form, so the range and grouping
 * live in the URL and a report can be bookmarked or sent to the
 * accountant as it stands. All days are UTC, as the report counts them.
 */

type Report = Awaited<ReturnType<typeof financeReport>>;
type GroupBy = Report["range"]["groupBy"];

const DAY = 86_400_000;
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Today as a UTC day, which is what the report's "today" is too. */
function utcToday(): Date {
  return new Date(`${iso(new Date())}T00:00:00.000Z`);
}

function quickPicks(): Array<{ label: string; from: string; to: string }> {
  const today = utcToday();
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

/** With no grouping chosen, pick one that gives a readable number of bars. */
function defaultGroupBy(from: string, to: string): GroupBy {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return "day";
  const days = (b - a) / DAY + 1;
  return days <= 45 ? "day" : days <= 140 ? "week" : "month";
}

function href(p: { from?: string; to?: string; groupBy?: string }): string {
  const sp = new URLSearchParams();
  if (p.from) sp.set("from", p.from);
  if (p.to) sp.set("to", p.to);
  if (p.groupBy) sp.set("groupBy", p.groupBy);
  const qs = sp.toString();
  return qs ? `/admin/finance?${qs}` : "/admin/finance";
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const CAUSES: Array<{ key: keyof Report["byCause"]; label: string; hint: string }> = [
  { key: "course_fee", label: "Course places", hint: "Fees paid to join a course" },
  { key: "course", label: "Course donations", hint: "Gifts to a course's teacher" },
  { key: "campaign", label: "Campaigns", hint: "Gifts to a campaign" },
  { key: "event", label: "Events", hint: "Gifts to an event" },
  { key: "member", label: "Members", hint: "Gifts straight to a member" },
  { key: "platform", label: "World We Care directly", hint: "Gifts to the platform itself" },
];

const GROUPS: Array<{ key: GroupBy; label: string }> = [
  { key: "day", label: "Day" },
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
];

const pill = (active: boolean) =>
  cn(
    "inline-flex h-8 items-center rounded-full px-3.5 text-[12.5px] font-medium transition-colors",
    active
      ? "bg-[color:var(--color-brand)] text-[color:var(--color-on-brand)]"
      : "border border-[color:var(--color-border)] text-[color:var(--color-text-muted)] hover:border-[color:var(--color-brand)] hover:text-[color:var(--color-text)]",
  );

const secondaryButton =
  "inline-flex h-8 items-center justify-center gap-2 rounded-[10px] border border-[color:var(--color-border)] " +
  "bg-[color:var(--color-surface)] px-3 text-[13px] font-medium text-[color:var(--color-text)] " +
  "transition-colors hover:bg-[color:var(--color-surface-hover)]";

const dateInput =
  "block h-10 w-full rounded-[12px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 " +
  "text-[14px] text-[color:var(--color-text)] shadow-[inset_0_1px_1px_var(--shadow-tint-weak)] " +
  "focus:outline-none focus:border-[color:var(--color-brand)] focus:ring-4 focus:ring-[color:var(--color-brand-soft)]";

export default async function AdminFinancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await guardAdminPage();
  const sp = await searchParams;
  const fromRaw = one(sp.from);
  const toRaw = one(sp.to);
  const groupRaw = one(sp.groupBy);

  let report: Report | null = null;
  let error: string | null = null;
  try {
    // No grouping in the URL: choose one that suits the length of the range.
    const { from, to } = resolveRange(fromRaw, toRaw);
    const groupBy = groupRaw ?? defaultGroupBy(iso(from), iso(to));
    report = await financeReport({ from: fromRaw, to: toRaw, groupBy });
  } catch (err) {
    if (!(err instanceof ReportError)) throw err;
    error = err.message;
  }

  const range = report?.range ?? { from: fromRaw ?? "", to: toRaw ?? "", groupBy: (groupRaw as GroupBy) ?? "day" };
  // Carried by the quick picks only when the admin chose it themselves.
  const keepGroup = groupRaw && GROUPS.some((g) => g.key === groupRaw) ? groupRaw : undefined;
  const picks = quickPicks();

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em]">Finance reports</h1>
          <p className="mt-0.5 text-[13.5px] text-[color:var(--color-text-muted)]">
            What came in, what went back, what was paid out and what World We Care kept.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canOpenPage(admin, "/admin/donations") && (
            <Link href="/admin/donations" className={secondaryButton}>Donations</Link>
          )}
          {canOpenPage(admin, "/admin/payouts") && (
            <Link href="/admin/payouts" className={secondaryButton}>Payouts</Link>
          )}
        </div>
      </header>

      {/* Controls ---------------------------------------------------- */}
      <section
        aria-label="Report range"
        className="space-y-3 rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] p-4 shadow-card"
      >
        <div className="flex flex-wrap gap-1.5">
          {picks.map((p) => {
            const active = report !== null && p.from === range.from && p.to === range.to;
            return (
              <Link
                key={p.label}
                href={href({ from: p.from, to: p.to, groupBy: keepGroup })}
                className={pill(active)}
                aria-current={active ? "true" : undefined}
              >
                {p.label}
              </Link>
            );
          })}
        </div>

        <form method="get" action="/admin/finance" className="flex flex-wrap items-end gap-3">
          <label className="block w-[11rem]">
            <span className="mb-1 block text-[12px] font-medium text-[color:var(--color-text-muted)]">From</span>
            <input type="date" name="from" defaultValue={range.from} required className={dateInput} />
          </label>
          <label className="block w-[11rem]">
            <span className="mb-1 block text-[12px] font-medium text-[color:var(--color-text-muted)]">To</span>
            <input type="date" name="to" defaultValue={range.to} required className={dateInput} />
          </label>
          {keepGroup && <input type="hidden" name="groupBy" value={keepGroup} />}
          <button
            type="submit"
            className="inline-flex h-10 items-center rounded-[12px] bg-[color:var(--color-brand)] px-4 text-sm font-medium text-[color:var(--color-on-brand)] shadow-[var(--shadow-brand)] transition-colors hover:bg-[color:var(--color-brand-hover)]"
          >
            Show
          </button>

          <div className="ml-auto">
            <span id="group-by-label" className="mb-1 block text-[12px] font-medium text-[color:var(--color-text-muted)]">
              Group by
            </span>
            <div role="group" aria-labelledby="group-by-label" className="flex gap-1">
              {GROUPS.map((g) => (
                <Link
                  key={g.key}
                  href={href({ from: report ? range.from : fromRaw, to: report ? range.to : toRaw, groupBy: g.key })}
                  className={cn(pill(range.groupBy === g.key), "h-10 px-4")}
                  aria-current={range.groupBy === g.key ? "true" : undefined}
                >
                  {g.label}
                </Link>
              ))}
            </div>
          </div>
        </form>
        <p className="text-[12px] text-[color:var(--color-text-subtle)]">
          Days are counted in UTC. A range can be up to 400 days long.
        </p>
      </section>

      {error || !report ? (
        <div
          role="alert"
          className="rounded-[12px] border border-[color:var(--color-danger-soft)] bg-[color:var(--color-danger-soft)] px-4 py-3 text-[13.5px] text-[color:var(--color-danger-ink)]"
        >
          {error ?? "Couldn't build the report."}{" "}
          <Link href="/admin/finance" className="font-medium underline">Show the last 30 days</Link>
        </div>
      ) : (
        <ReportBody report={report} canDonations={canOpenPage(admin, "/admin/donations")} canPayouts={canOpenPage(admin, "/admin/payouts")} />
      )}
    </div>
  );
}

function ReportBody({ report, canDonations, canPayouts }: { report: Report; canDonations: boolean; canPayouts: boolean }) {
  const ccy = report.currency;
  const money = (cents: number) => formatCents(cents, ccy);
  const { moneyIn, payouts, platform } = report;
  // `refundedCents` is the recipients' share handed back, so what stayed
  // with members is their net less that, less what went to the platform.
  const creditedToMembers = Math.max(0, moneyIn.netCents - moneyIn.refundedCents - platform.directDonationsCents);
  const platformIncome = platform.payoutFeesCents + platform.directDonationsCents;
  const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`;
  const exportHref = (type: "donations" | "payouts") =>
    `/api/admin/finance/export?type=${type}&from=${report.range.from}&to=${report.range.to}`;
  const causeMax = Math.max(1, ...CAUSES.map((c) => report.byCause[c.key].grossCents));

  return (
    <>
      {/* Stat cards ------------------------------------------------- */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard label="Money in" value={money(moneyIn.grossCents)} hint={`${plural(moneyIn.count, "payment")}, gross`} href={canDonations ? "/admin/donations" : undefined} />
        <StatCard label="Stripe fees" value={money(moneyIn.stripeFeeCents)} hint="Kept by Stripe for processing" />
        <StatCard label="Refunded" value={money(moneyIn.refundedCents)} hint="Recipients' share given back" />
        <StatCard label="Credited to members" value={money(creditedToMembers)} hint="After Stripe fees and refunds" />
        <StatCard
          label="Paid out"
          value={money(payouts.netCents)}
          hint={`${plural(payouts.count, "payout")} of ${money(payouts.amountCents)}`}
          href={canPayouts ? "/admin/payouts" : undefined}
        />
        <StatCard
          label="Platform's income"
          value={money(platformIncome)}
          hint={`${money(platform.payoutFeesCents)} fees + ${money(platform.directDonationsCents)} direct`}
        />
        <StatCard
          label="Disputes"
          value={moneyIn.disputedCount.toLocaleString()}
          hint={moneyIn.disputedCount === 0 ? "No chargebacks" : "Charged back by the card holder"}
          tone={moneyIn.disputedCount > 0 ? "warn" : undefined}
        />
      </div>

      {/* Chart ------------------------------------------------------ */}
      <Card>
        <CardBody className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[16px] font-semibold tracking-[-0.01em]">Money in and paid out</h2>
              <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)]">
                Per {report.range.groupBy}, {formatDay(report.range.from)} to {formatDay(report.range.to)}.
              </p>
            </div>
          </div>
          <FinanceChart series={report.series} groupBy={report.range.groupBy} currency={ccy} />
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-6">
        {/* Breakdown by cause --------------------------------------- */}
        <Card>
          <CardBody className="p-0">
            <div className="px-5 pt-5 pb-3">
              <h2 className="text-[16px] font-semibold tracking-[-0.01em]">Money in by cause</h2>
              <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)]">Gross, before Stripe fees and refunds.</p>
            </div>
            <table className="w-full text-left text-[13px]">
              <thead className="border-y border-[color:var(--color-border-soft)] text-[11.5px] uppercase tracking-[0.06em] text-[color:var(--color-text-subtle)]">
                <tr>
                  <th scope="col" className="px-5 py-2.5 font-medium">Cause</th>
                  <th scope="col" className="px-5 py-2.5 text-right font-medium">Payments</th>
                  <th scope="col" className="px-5 py-2.5 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[color:var(--color-border-soft)]">
                {CAUSES.map((c) => {
                  const row = report.byCause[c.key];
                  return (
                    <tr key={c.key}>
                      <th scope="row" className="px-5 py-3 font-normal">
                        <span className="font-medium">{c.label}</span>
                        <span className="block text-[11.5px] text-[color:var(--color-text-subtle)]">{c.hint}</span>
                        {/* Share of the largest cause: a glance, the numbers are beside it. */}
                        <span aria-hidden className="mt-1.5 block h-1.5 w-full max-w-[14rem] rounded-full bg-[color:var(--color-surface-muted)]">
                          <span
                            className="block h-full rounded-full bg-[color:var(--color-brand)]"
                            style={{ width: `${(row.grossCents / causeMax) * 100}%` }}
                          />
                        </span>
                      </th>
                      <td className="px-5 py-3 text-right tabular-nums text-[color:var(--color-text-muted)]">{row.count.toLocaleString()}</td>
                      <td className="px-5 py-3 text-right tabular-nums font-medium">{money(row.grossCents)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardBody>
        </Card>

        {/* Top recipients ------------------------------------------- */}
        <Card>
          <CardBody className="p-0">
            <div className="px-5 pt-5 pb-3">
              <h2 className="text-[16px] font-semibold tracking-[-0.01em]">Top recipients</h2>
              <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)]">
                The ten members credited the most, after Stripe fees and refunds.
              </p>
            </div>
            {report.topRecipients.length === 0 ? (
              <p className="border-t border-[color:var(--color-border-soft)] px-5 py-10 text-center text-[13.5px] text-[color:var(--color-text-subtle)]">
                No member received money in this range.
              </p>
            ) : (
              <table className="w-full text-left text-[13px]">
                <thead className="border-y border-[color:var(--color-border-soft)] text-[11.5px] uppercase tracking-[0.06em] text-[color:var(--color-text-subtle)]">
                  <tr>
                    <th scope="col" className="px-5 py-2.5 font-medium">Member</th>
                    <th scope="col" className="px-5 py-2.5 text-right font-medium">Payments</th>
                    <th scope="col" className="px-5 py-2.5 text-right font-medium">Credited</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[color:var(--color-border-soft)]">
                  {report.topRecipients.map((r) => (
                    <tr key={r.userId}>
                      <th scope="row" className="px-5 py-3 font-normal">
                        <Link href={`/admin/users/${r.userId}`} className="font-medium text-[color:var(--color-brand)] hover:underline">
                          {r.name}
                        </Link>
                      </th>
                      <td className="px-5 py-3 text-right tabular-nums text-[color:var(--color-text-muted)]">{r.count.toLocaleString()}</td>
                      <td className="px-5 py-3 text-right tabular-nums font-medium">{money(r.netCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Downloads + notes ------------------------------------------ */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-6">
        <Card>
          <CardBody className="p-5">
            <h2 className="text-[16px] font-semibold tracking-[-0.01em]">Downloads</h2>
            <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)]">
              One row per payment or payout, {formatDay(report.range.from)} to {formatDay(report.range.to)}. Opens in any spreadsheet.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a href={exportHref("donations")} download className={secondaryButton}>
                <IconDownload /> Download donations CSV
              </a>
              <a href={exportHref("payouts")} download className={secondaryButton}>
                <IconDownload /> Download payouts CSV
              </a>
            </div>
          </CardBody>
        </Card>

        <Card className="xl:col-span-2">
          <CardBody className="p-5">
            <h2 className="text-[16px] font-semibold tracking-[-0.01em]">How to read this</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[13px] text-[color:var(--color-text-muted)]">
              <li>All amounts are in {ccy.toUpperCase()}.</li>
              <li>
                {report.liveMoney
                  ? "The site is on live Stripe keys, so test-card payments and test payouts are left out. Only real money is counted."
                  : "The site is on test Stripe keys, so this report counts test-card money. Once live keys are in use, test money is left out."}
              </li>
              <li>
                The platform&apos;s cut is the payout fee taken when a member withdraws, as set in{" "}
                <Link href="/admin/settings/payments" className="font-medium text-[color:var(--color-brand)] hover:underline">
                  Payments settings
                </Link>
                , plus anything given to World We Care directly.
              </li>
              <li>
                Money in is dated by when it was paid; payouts by when they were marked paid. Refunds are counted against the
                payment they came from.
              </li>
            </ul>
          </CardBody>
        </Card>
      </div>
    </>
  );
}

function formatDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/* ── Stat card, as on the dashboard, sized for money ─────────── */

function StatCard({
  label,
  value,
  hint,
  href,
  tone,
}: {
  label: string;
  value: string;
  hint?: string;
  href?: string;
  tone?: "warn";
}) {
  const body = (
    <Card
      className={cn(
        "h-full transition-shadow duration-150",
        href && "hover:shadow-[var(--shadow-elevated)] cursor-pointer",
      )}
    >
      <CardBody className="pt-5">
        <p className="text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-subtle)]">
          {label}
        </p>
        <p
          className={cn(
            "mt-2 text-[22px] sm:text-[28px] font-semibold tracking-[-0.02em] tabular-nums break-words",
            tone === "warn" ? "text-[color:var(--color-warning)]" : "text-[color:var(--color-text)]",
          )}
        >
          {value}
        </p>
        <p className="mt-1 text-[12px] sm:text-[13px] text-[color:var(--color-text-muted)]">{hint ?? " "}</p>
      </CardBody>
    </Card>
  );
  if (!href) return body;
  return (
    <Link href={href} className="block h-full">
      {body}
    </Link>
  );
}

function IconDownload() {
  return (
    <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden>
      <path d="M10 3v9.5M6 9l4 4 4-4M4 16h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
