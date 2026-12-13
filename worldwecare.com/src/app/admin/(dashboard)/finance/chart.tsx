/**
 * Money in and paid out, per period, as paired columns.
 *
 * No chart library: plain flex columns sized in percent, so it renders
 * on the server, follows the theme's tokens in light and dark, and
 * needs no JavaScript. Money in wears the brand colour and payouts the
 * accent, the site's two hues. Each period's native tooltip carries
 * its numbers, and a visually-hidden table carries them all for
 * screen readers (the drawing itself is aria-hidden).
 */

import { formatCents } from "@/lib/money";

interface Point {
  period: string;
  count: number;
  grossCents: number;
  refundedCents: number;
  payoutCents: number;
  payoutFeeCents: number;
}

type GroupBy = "day" | "week" | "month";

const PLOT_HEIGHT = 200;
const TICKS = 4;

/** The smallest 1/2/2.5/5 × 10ⁿ step that fits `max` in TICKS steps. */
function niceStep(maxCents: number): number {
  const raw = Math.max(maxCents, 100) / TICKS;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const f = raw / mag;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * mag;
}

/** Axis ticks: $0 / $500 / $1K / $1.5K. */
function compactMoney(cents: number, currency: string): string {
  const v = cents / 100;
  const body =
    v >= 1_000_000 ? `${trim(v / 1_000_000)}M` : v >= 1_000 ? `${trim(v / 1_000)}K` : trim(v);
  return currency.toLowerCase() === "usd" ? `$${body}` : `${body} ${currency.toUpperCase()}`;
}
const trim = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, ""));

function utc(period: string): Date {
  return new Date(period.length === 7 ? `${period}-01T00:00:00Z` : `${period}T00:00:00Z`);
}

function shortLabel(period: string, by: GroupBy): string {
  const d = utc(period);
  return by === "month"
    ? d.toLocaleDateString("en-US", { timeZone: "UTC", month: "short", year: "2-digit" })
    : d.toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
}

export function periodLabel(period: string, by: GroupBy): string {
  const d = utc(period);
  if (by === "month") return d.toLocaleDateString("en-US", { timeZone: "UTC", month: "long", year: "numeric" });
  const day = d.toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
  return by === "week" ? `Week of ${day}` : day;
}

export function FinanceChart({ series, groupBy, currency }: { series: Point[]; groupBy: GroupBy; currency: string }) {
  const money = (c: number) => formatCents(c, currency);
  const max = Math.max(0, ...series.map((p) => Math.max(p.grossCents, p.payoutCents)));
  const step = niceStep(max);
  const top = step * TICKS;
  const pct = (c: number) => `${Math.min(100, (c / top) * 100)}%`;
  // About eight labels along the bottom, whatever the number of bars.
  const every = Math.max(1, Math.ceil(series.length / 8));
  const empty = max === 0;

  return (
    <div className="mt-4">
      {/* Legend */}
      <div aria-hidden className="mb-3 flex flex-wrap gap-4 text-[12.5px] text-[color:var(--color-text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px] bg-[color:var(--color-brand)]" /> Money in (gross)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px] bg-[color:var(--color-accent)]" /> Paid out to members
        </span>
      </div>

      {empty && (
        <p className="mb-2 text-[13px] text-[color:var(--color-text-subtle)]">No money came in or went out in this range.</p>
      )}

      <div aria-hidden className="flex">
        {/* Y axis labels */}
        <div className="relative w-14 shrink-0" style={{ height: PLOT_HEIGHT }}>
          {Array.from({ length: TICKS + 1 }, (_, i) => (
            <span
              key={i}
              className="absolute right-2 text-[11px] tabular-nums text-[color:var(--color-text-subtle)]"
              style={{ bottom: `${(i / TICKS) * 100}%`, transform: "translateY(50%)" }}
            >
              {compactMoney(step * i, currency)}
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1 overflow-x-auto pb-1">
          <div style={{ minWidth: series.length * 14 }}>
            {/* Plot */}
            <div className="relative" style={{ height: PLOT_HEIGHT }}>
              {/* Gridlines: hairline, solid, recessive */}
              {Array.from({ length: TICKS + 1 }, (_, i) => (
                <div
                  key={i}
                  className="absolute inset-x-0 h-px bg-[color:var(--color-border)]"
                  style={{ bottom: `${(i / TICKS) * 100}%` }}
                />
              ))}
              <div className="absolute inset-0 flex">
                {series.map((p) => (
                  <div
                    key={p.period}
                    title={`${periodLabel(p.period, groupBy)}\nMoney in: ${money(p.grossCents)} (${p.count} payment${p.count === 1 ? "" : "s"})\nPaid out: ${money(p.payoutCents)}`}
                    className="flex h-full min-w-0 flex-1 items-end justify-center gap-[2px] px-[12%] hover:bg-[color:var(--color-surface-hover)]"
                  >
                    <div
                      className="max-w-[24px] flex-1 rounded-t-[4px] bg-[color:var(--color-brand)]"
                      style={{ height: pct(p.grossCents) }}
                    />
                    <div
                      className="max-w-[24px] flex-1 rounded-t-[4px] bg-[color:var(--color-accent)]"
                      style={{ height: pct(p.payoutCents) }}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* X labels */}
            <div className="flex h-6">
              {series.map((p, i) => (
                <div key={p.period} className="relative min-w-0 flex-1">
                  {i % every === 0 && (
                    <span className="absolute left-1/2 top-1.5 -translate-x-1/2 whitespace-nowrap text-[11px] text-[color:var(--color-text-subtle)]">
                      {shortLabel(p.period, groupBy)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* The same numbers, for screen readers. */}
      <table className="sr-only">
        <caption>Money in and paid out per {groupBy}</caption>
        <thead>
          <tr>
            <th scope="col">Period</th>
            <th scope="col">Payments</th>
            <th scope="col">Money in (gross)</th>
            <th scope="col">Refunded</th>
            <th scope="col">Paid out to members</th>
            <th scope="col">Payout fees</th>
          </tr>
        </thead>
        <tbody>
          {series.map((p) => (
            <tr key={p.period}>
              <th scope="row">{periodLabel(p.period, groupBy)}</th>
              <td>{p.count}</td>
              <td>{money(p.grossCents)}</td>
              <td>{money(p.refundedCents)}</td>
              <td>{money(p.payoutCents)}</td>
              <td>{money(p.payoutFeeCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
