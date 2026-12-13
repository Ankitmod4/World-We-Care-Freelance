/**
 * Finance reports: what came in, what was refunded, what was paid out and
 * what the platform kept, for a date range. Needs finance.donations or
 * finance.payouts. The CSV exports open on the website (no downloads here).
 * Contract: src/features/admin/api/finance-report-api.ts, which mirrors
 * worldwecare.com/src/lib/finance-reports.ts.
 */
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import {
  adminKey,
  financeAdmin,
  formatMoney,
  useAdminCan,
  useAdminQuery,
  type FinanceCause,
  type FinanceGroupBy,
  type FinanceReport,
  type FinanceSeriesPoint,
} from "@/features/admin";
import { msg, useT, type Msg } from "@/lib/i18n";
import { openOnWeb } from "@/lib/utils/web-path";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, GroupHeading, Icon, LoadingView, Page, SegmentedControl, StatTile } from "@/ui";

type Preset = "7d" | "30d" | "month" | "lastMonth" | "year";

const PRESETS: readonly { value: Preset; label: Msg }[] = [
  { value: "7d", label: msg("mobile.admin.finance.range7d", "7 days") },
  { value: "30d", label: msg("mobile.admin.finance.range30d", "30 days") },
  { value: "month", label: msg("mobile.admin.finance.rangeMonth", "This month") },
  { value: "lastMonth", label: msg("mobile.admin.finance.rangeLastMonth", "Last month") },
  { value: "year", label: msg("mobile.admin.finance.rangeYear", "This year") },
];

const GROUPS: readonly { value: FinanceGroupBy; label: Msg }[] = [
  { value: "day", label: msg("mobile.admin.finance.groupDay", "By day") },
  { value: "week", label: msg("mobile.admin.finance.groupWeek", "By week") },
  { value: "month", label: msg("mobile.admin.finance.groupMonth", "By month") },
];

const CAUSES: readonly { key: FinanceCause; label: Msg; emoji: string }[] = [
  { key: "course_fee", label: msg("mobile.admin.finance.causeCourseFee", "Course fees"), emoji: "🎓" },
  { key: "course", label: msg("mobile.admin.finance.causeCourse", "Donations to courses"), emoji: "📚" },
  { key: "campaign", label: msg("mobile.admin.finance.causeCampaign", "Campaigns"), emoji: "📣" },
  { key: "event", label: msg("mobile.admin.finance.causeEvent", "Events"), emoji: "📅" },
  { key: "member", label: msg("mobile.admin.finance.causeMember", "Members directly"), emoji: "🤝" },
  { key: "platform", label: msg("mobile.admin.finance.causePlatform", "World We Care itself"), emoji: "🌍" },
];

/* ── Dates: the server counts whole UTC days ("YYYY-MM-DD"). ── */
const DAY = 86_400_000;
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

function rangeFor(p: Preset): { from: string; to: string } {
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth();
  switch (p) {
    case "7d":
      return { from: isoDay(new Date(today.getTime() - 6 * DAY)), to: isoDay(today) };
    case "30d":
      return { from: isoDay(new Date(today.getTime() - 29 * DAY)), to: isoDay(today) };
    case "month":
      return { from: isoDay(new Date(Date.UTC(y, m, 1))), to: isoDay(today) };
    case "lastMonth":
      // Day 0 of this month is the last day of the previous one.
      return { from: isoDay(new Date(Date.UTC(y, m - 1, 1))), to: isoDay(new Date(Date.UTC(y, m, 0))) };
    case "year":
      return { from: isoDay(new Date(Date.UTC(y, 0, 1))), to: isoDay(today) };
  }
}

/** A sensible grouping for each range (the admin can still change it). */
const GROUP_FOR: Record<Preset, FinanceGroupBy> = { "7d": "day", "30d": "day", month: "day", lastMonth: "day", year: "month" };

const UTC = { timeZone: "UTC" } as const;

export default function AdminFinance() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("admin");
  const canView = useAdminCan("finance");
  const [preset, setPreset] = useState<Preset>("30d");
  const [groupBy, setGroupBy] = useState<FinanceGroupBy>("day");
  const range = rangeFor(preset);

  const q = useAdminQuery(adminKey("finance-report", range.from, range.to, groupBy), () => financeAdmin.report({ ...range, groupBy }), canView);
  const r = q.data;

  const pickPreset = (p: Preset) => {
    setPreset(p);
    setGroupBy(GROUP_FOR[p]);
  };
  const openWeb = () => openOnWeb(`/admin/finance?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`);

  const dayLabel = (iso: string) => t.date(`${iso}T00:00:00.000Z`, { day: "numeric", month: "short", year: "numeric", ...UTC });

  if (!canView) {
    return (
      <Page area="admin" title={t("mobile.admin.finance.title", "Finance reports")} back>
        <EmptyState emoji="🔒" title={t("mobile.admin.finance.noAccessTitle", "Not for your role")} message={t("mobile.admin.finance.noAccess", "Finance reports need the donations or payouts permission.")} color={a.color} />
      </Page>
    );
  }

  return (
    <Page
      area="admin"
      title={t("mobile.admin.finance.title", "Finance reports")}
      subtitle={t("mobile.admin.finance.subtitle", "Money in, refunds, payouts and what the platform kept")}
      action={{ label: t("mobile.admin.finance.openWeb", "Download on the website"), icon: "open-in-new", onPress: openWeb }}
      controls={
        <View style={{ gap: spacing.sm }}>
          <SegmentedControl
            options={PRESETS.map((p) => ({ value: p.value, label: t.msg(p.label) }))}
            value={preset}
            onChange={pickPreset}
            color={a.strong}
            accessibilityLabel={t("mobile.admin.finance.rangeLabel", "Date range")}
          />
          <SegmentedControl
            options={GROUPS.map((g) => ({ value: g.value, label: t.msg(g.label) }))}
            value={groupBy}
            onChange={setGroupBy}
            color={a.strong}
            accessibilityLabel={t("mobile.admin.finance.groupLabel", "Group by")}
          />
        </View>
      }
      refreshing={q.isRefetching}
      onRefresh={() => void q.refetch()}
    >
      <AppText variant="label" tone="muted">
        {t("mobile.admin.finance.rangeShown", "{from} to {to} (UTC)", { from: dayLabel(range.from), to: dayLabel(range.to) })}
      </AppText>
      {q.isPending ? (
        <LoadingView />
      ) : q.isError && !r ? (
        <ErrorView error={q.error} onRetry={() => void q.refetch()} />
      ) : r ? (
        <Report r={r} />
      ) : null}
      <Card>
        <View style={{ gap: spacing.sm }}>
          <AppText variant="cardTitle">{t("mobile.admin.finance.exportTitle", "Spreadsheets for the accountant")}</AppText>
          <AppText variant="caption" tone="muted">
            {t("mobile.admin.finance.exportHint", "The donations and payouts CSV files for this range download on the website.")}
          </AppText>
          <Button title={t("mobile.admin.finance.openWeb", "Download on the website")} icon="open-in-new" variant="secondary" onPress={openWeb} />
        </View>
      </Card>
    </Page>
  );
}

function Report({ r }: { r: FinanceReport }) {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("admin");
  const cur = r.currency;
  const m = r.moneyIn;
  // Credited to members' balances: net of Stripe fees, less refunds and what was given to World We Care itself.
  const creditedCents = Math.max(0, m.netCents - m.refundedCents - r.platform.directDonationsCents);
  const platformCents = r.platform.payoutFeesCents + r.platform.directDonationsCents;

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <StatTile
          emoji="💝"
          value={formatMoney(m.grossCents, cur)}
          label={t.plural("mobile.admin.finance.statIn", m.count, { one: "Money in · {count} payment", other: "Money in · {count} payments" })}
          color={a.color}
        />
        <StatTile emoji="🧾" value={formatMoney(m.stripeFeeCents, cur)} label={t("mobile.admin.finance.statStripeFees", "Stripe fees")} color={a.color} />
        <StatTile emoji="↩️" value={formatMoney(m.refundedCents, cur)} label={t("mobile.admin.finance.statRefunded", "Refunded")} color={statusColors.neutral} />
        <StatTile emoji="🤝" value={formatMoney(creditedCents, cur)} label={t("mobile.admin.finance.statCredited", "Credited to members")} color={statusColors.success} />
        <StatTile
          emoji="💸"
          value={formatMoney(r.payouts.netCents, cur)}
          label={t.plural("mobile.admin.finance.statPaidOut", r.payouts.count, { one: "Paid out · {count} payout", other: "Paid out · {count} payouts" })}
          color={a.color}
        />
        <StatTile emoji="🏛️" value={formatMoney(platformCents, cur)} label={t("mobile.admin.finance.statPlatform", "Platform income")} color={statusColors.gold} />
        <StatTile emoji="⚠️" value={t.number(m.disputedCount)} label={t("mobile.admin.finance.statDisputes", "Disputes")} color={m.disputedCount ? statusColors.danger : statusColors.neutral} />
      </View>
      <AppText variant="caption" tone="muted">
        {t("mobile.admin.finance.platformSplit", "Platform income: {fees} in payout fees + {direct} given to World We Care.", {
          fees: formatMoney(r.platform.payoutFeesCents, cur),
          direct: formatMoney(r.platform.directDonationsCents, cur),
        })}
      </AppText>

      <Causes r={r} />
      <Bars r={r} />
      <Recipients r={r} />
      <Notes r={r} />
    </View>
  );
}

/** A thin proportional bar drawn with plain Views. */
function Meter({ share, color }: { share: number; color: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.borderSoft, overflow: "hidden" }}>
      <View style={{ width: `${Math.round(Math.min(1, Math.max(0, share)) * 100)}%`, height: "100%", borderRadius: 3, backgroundColor: color }} />
    </View>
  );
}

function Causes({ r }: { r: FinanceReport }) {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("admin");
  const total = r.moneyIn.grossCents;
  return (
    <View style={{ gap: spacing.sm }}>
      <GroupHeading label={t("mobile.admin.finance.byCause", "By cause")} />
      <Card>
        <View style={{ gap: spacing.md }}>
          {CAUSES.map((c) => {
            const v = r.byCause[c.key];
            return (
              <View key={c.key} style={{ gap: spacing.xs }} accessible accessibilityLabel={`${t.msg(c.label)}: ${formatMoney(v.grossCents, r.currency)}, ${t.number(v.count)}`}>
                <View style={{ flexDirection: "row", alignItems: "baseline", gap: spacing.sm }}>
                  <AppText variant="label" style={{ flex: 1 }}>
                    {`${c.emoji} ${t.msg(c.label)}`}
                  </AppText>
                  <AppText variant="label" style={{ fontVariant: ["tabular-nums"] }}>
                    {formatMoney(v.grossCents, r.currency)}
                  </AppText>
                </View>
                <Meter share={total ? v.grossCents / total : 0} color={a.strong} />
                <AppText variant="caption" tone="muted">
                  {t.plural("mobile.admin.finance.causeCount", v.count, { one: "{count} payment", other: "{count} payments" })}
                </AppText>
              </View>
            );
          })}
        </View>
      </Card>
    </View>
  );
}

const BAR_HEIGHT = 120;

/** Money in and paid out per period, as simple columns (no chart library). */
function Bars({ r }: { r: FinanceReport }) {
  const { spacing, colors } = useTheme();
  const t = useT();
  const a = useArea("admin");
  const [picked, setPicked] = useState<string | null>(null);
  const by = r.range.groupBy;
  const series = r.series;
  const max = Math.max(1, ...series.map((s) => Math.max(s.grossCents, s.payoutCents)));
  const empty = series.every((s) => !s.grossCents && !s.payoutCents);
  const sel = series.find((s) => s.period === picked) ?? null;
  const IN = a.strong;
  const OUT = statusColors.gold;

  const shortLabel = (p: string) =>
    by === "month"
      ? t.date(`${p}-01T00:00:00.000Z`, { month: "short", year: "2-digit", ...UTC })
      : t.date(`${p}T00:00:00.000Z`, { day: "numeric", month: "short", ...UTC });
  const longLabel = (p: string) =>
    by === "month"
      ? t.date(`${p}-01T00:00:00.000Z`, { month: "long", year: "numeric", ...UTC })
      : by === "week"
        ? t("mobile.admin.finance.weekOf", "Week of {date}", { date: t.date(`${p}T00:00:00.000Z`, { day: "numeric", month: "long", year: "numeric", ...UTC }) })
        : t.date(`${p}T00:00:00.000Z`, { day: "numeric", month: "long", year: "numeric", ...UTC });
  const describe = (s: FinanceSeriesPoint) =>
    t("mobile.admin.finance.periodSummary", "{period}: {in} in ({count} payments), {refunded} refunded, {out} paid out, {fees} in payout fees", {
      period: longLabel(s.period),
      in: formatMoney(s.grossCents, r.currency),
      count: t.number(s.count),
      refunded: formatMoney(s.refundedCents, r.currency),
      out: formatMoney(s.payoutCents, r.currency),
      fees: formatMoney(s.payoutFeeCents, r.currency),
    });

  const h = (cents: number) => (cents ? Math.max(2, Math.round((cents / max) * BAR_HEIGHT)) : 0);

  return (
    <View style={{ gap: spacing.sm }}>
      <GroupHeading label={t("mobile.admin.finance.overTime", "Over time")} />
      <Card>
        <View style={{ gap: spacing.md }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
            <Legend color={IN} label={t("mobile.admin.finance.legendIn", "Money in")} />
            <Legend color={OUT} label={t("mobile.admin.finance.legendOut", "Paid out")} />
          </View>
          {empty ? (
            <AppText variant="caption" tone="muted">
              {t("mobile.admin.finance.noMovement", "No money came in or went out in this range.")}
            </AppText>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.xs, alignItems: "flex-end" }}>
              {series.map((s) => {
                const on = s.period === picked;
                return (
                  <Pressable
                    key={s.period}
                    onPress={() => setPicked(on ? null : s.period)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={describe(s)}
                    style={{ width: 44, alignItems: "center", gap: 4, paddingVertical: 4, borderRadius: 8, backgroundColor: on ? colors.borderSoft : "transparent" }}
                  >
                    <View style={{ height: BAR_HEIGHT, flexDirection: "row", alignItems: "flex-end", gap: 3 }}>
                      <View style={{ width: 12, height: h(s.grossCents), borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: IN }} />
                      <View style={{ width: 12, height: h(s.payoutCents), borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: OUT }} />
                    </View>
                    <AppText variant="pill" tone="muted" align="center" numberOfLines={2}>
                      {shortLabel(s.period)}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
          <AppText variant="caption" tone={sel ? "default" : "muted"}>
            {sel ? describe(sel) : t("mobile.admin.finance.tapBar", "Tap a column for its numbers.")}
          </AppText>
        </View>
      </Card>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
      <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: color }} />
      <AppText variant="caption">{label}</AppText>
    </View>
  );
}

function Recipients({ r }: { r: FinanceReport }) {
  const { spacing, colors } = useTheme();
  const t = useT();
  const top = r.topRecipients;
  return (
    <View style={{ gap: spacing.sm }}>
      <GroupHeading label={t("mobile.admin.finance.topRecipients", "Top recipients")} />
      {top.length ? (
        <Card padding={0}>
          {top.map((p, i) => (
            <Pressable
              key={p.userId}
              onPress={() => router.push({ pathname: "/admin/users/[id]", params: { id: p.userId } })}
              accessibilityRole="button"
              accessibilityLabel={t("mobile.admin.finance.recipientA11y", "{name}, {amount} credited from {count} payments. Open member.", {
                name: p.name,
                amount: formatMoney(p.netCents, r.currency),
                count: t.number(p.count),
              })}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.sm,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.md,
                borderTopWidth: i ? 1 : 0,
                borderTopColor: colors.borderSoft,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <AppText variant="label" tone="muted" style={{ width: 22, fontVariant: ["tabular-nums"] }}>
                {t.number(i + 1)}
              </AppText>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="label" numberOfLines={1}>
                  {p.name}
                </AppText>
                <AppText variant="caption" tone="muted">
                  {t.plural("mobile.admin.finance.causeCount", p.count, { one: "{count} payment", other: "{count} payments" })}
                </AppText>
              </View>
              <AppText variant="label" style={{ fontVariant: ["tabular-nums"] }}>
                {formatMoney(p.netCents, r.currency)}
              </AppText>
              <Icon name="chevron-right" size={20} color={colors.textMuted} />
            </Pressable>
          ))}
        </Card>
      ) : (
        <AppText variant="caption" tone="muted">
          {t("mobile.admin.finance.noRecipients", "No member received money in this range.")}
        </AppText>
      )}
    </View>
  );
}

function Notes({ r }: { r: FinanceReport }) {
  const { spacing } = useTheme();
  const t = useT();
  return (
    <Card tinted color={statusColors.neutral}>
      <View style={{ gap: spacing.xs }}>
        <AppText variant="label">{t("mobile.admin.finance.notesTitle", "How to read this")}</AppText>
        <AppText variant="caption" tone="muted">
          {t("mobile.admin.finance.noteCurrency", "All amounts are in {currency}.", { currency: r.currency.toUpperCase() })}
        </AppText>
        <AppText variant="caption" tone="muted">
          {r.liveMoney
            ? t("mobile.admin.finance.noteLive", "The site runs on live Stripe keys, so test-card money is left out.")
            : t("mobile.admin.finance.noteTest", "The site runs on Stripe test keys, so only test money is counted.")}
        </AppText>
        <AppText variant="caption" tone="muted">
          {t("mobile.admin.finance.notePlatform", "The platform's cut is the payout fee taken when a member withdraws. Money given to World We Care itself also counts as platform income.")}
        </AppText>
        <AppText variant="caption" tone="muted">
          {t("mobile.admin.finance.noteDates", "Money in is dated by when it was paid; payouts by when they were sent. Days are in UTC.")}
        </AppText>
      </View>
    </Card>
  );
}
