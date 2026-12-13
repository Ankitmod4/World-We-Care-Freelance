# Finance reports

Requirement module 6 (Worldwecare New Requirement.pdf, "Finance").

The audit marked financial reports as **partial**. The site only had totals and lists: no date ranges, no CSV export and no commission report. This adds all three for the Finance team.

## Admin → Finance reports

Open it at `/admin/finance` (website) or Admin → Finance reports (app). It needs `finance.donations` or `finance.payouts`.

For a date range (by default the last 30 days, at most 400), grouped by day, week or month, it shows the following.

**Money in:** every donation and course fee that was paid in the range (dated when it was paid):
- the gross amount;
- Stripe's fees;
- what members were credited;
- what has since been refunded;
- how many are disputed.

**By cause:**
- course places;
- donations on courses;
- campaigns;
- events;
- members directly;
- World We Care itself.

**Money out:** payouts marked paid in the range:
- the amount;
- the platform's payout fee;
- what the members received.

**The platform's income:**
- the payout fees, which are the platform's cut (question 1.1);
- donations given to World We Care itself, less refunds.

**Over time:** money in and paid out per day, week or month.

**Top recipients:** the ten members credited most, net of refunds.

**CSV downloads:**
- **Donations:** one row per paid donation or course fee, with:
  - type, cause and recipient;
  - the donor ("Anonymous" when they asked);
  - gross, Stripe fee, credited and refunded amounts;
  - the Stripe payment id.
- **Payouts:** one row per paid payout, with:
  - the amount, the fee and what was paid;
  - the method type only. Account details never leave the site.

**How the files are made safe:**
- Cells that start with `=`, `+`, `-` or `@` are quoted, so a name can't become a spreadsheet formula.
- The files are UTF-8, with CRLF line endings, so Excel opens them correctly.

**Test and real money:** once the site runs on live Stripe keys, test-card money is left out, the same way balances leave it out.

## API

| Method | Path | Who | What |
|---|---|---|---|
| GET | `/api/admin/finance/report?from=&to=&groupBy=` | `finance.donations` / `finance.payouts` | The report |
| GET | `/api/admin/finance/export?type=donations\|payouts&from=&to=` | same | CSV download |

The code is in `src/lib/finance-reports.ts`.

## Tests

`scratchpad/m6/fin_tests.py` runs 15 checks, all passing. It seeds example donations and a payout, then removes them.

**Access and date range**
- A Support Admin gets 403.
- A reversed range and a range over 400 days are refused.

**The report**
- Totals.
- Test money of the other kind is left out.
- The by-cause breakdown.
- Payouts and the platform's fee.
- The weekly and monthly series.
- Top recipients are counted net of refunds.

**CSV exports**
- The donations download has its header and rows.
- A formula in a name is defused.
- An anonymous donor isn't named.
- The payouts file shows the method type only.
- A bad export type is refused.

## Not done

- No tax reports and no invoices.
- No per-teacher commission: the payout fee is the same for everyone (question 1.1).
- No automatic payouts through Stripe Connect: the Finance team still sends payouts by hand, as before.
