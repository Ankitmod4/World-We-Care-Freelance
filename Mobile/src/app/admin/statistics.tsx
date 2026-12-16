/**
 * Platform statistics for a date range: members, community, confessions,
 * Rescue, First Responders, live, education, money and support. The
 * server returns only the areas the admin's role covers. The CSV
 * download is on the website.
 */
import { useState } from "react";
import { View } from "react-native";
import { adminKey, financeAdmin, formatMoney, useAdminQuery } from "@/features/admin";
import { msg, useT, type Msg } from "@/lib/i18n";
import { openOnWeb } from "@/lib/utils/web-path";
import { useArea, useTheme } from "@/theme";
import { AppText, Card, EmptyState, ErrorView, LoadingView, Page, SegmentedControl } from "@/ui";

type Preset = "7d" | "30d" | "month" | "year";
const PRESETS: readonly { value: Preset; label: Msg }[] = [
  { value: "7d", label: msg("mobile.admin.finance.range7d", "7 days") },
  { value: "30d", label: msg("mobile.admin.finance.range30d", "30 days") },
  { value: "month", label: msg("mobile.admin.finance.rangeMonth", "This month") },
  { value: "year", label: msg("mobile.admin.finance.rangeYear", "This year") },
];

const DAY = 86_400_000;
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

function rangeFor(p: Preset): { from: string; to: string } {
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const y = today.getUTCFullYear();
  switch (p) {
    case "7d":
      return { from: isoDay(new Date(today.getTime() - 6 * DAY)), to: isoDay(today) };
    case "30d":
      return { from: isoDay(new Date(today.getTime() - 29 * DAY)), to: isoDay(today) };
    case "month":
      return { from: isoDay(new Date(Date.UTC(y, today.getUTCMonth(), 1))), to: isoDay(today) };
    case "year":
      return { from: isoDay(new Date(Date.UTC(y, 0, 1))), to: isoDay(today) };
  }
}

export default function AdminStatisticsScreen() {
  const t = useT();
  const { spacing, colors } = useTheme();
  const a = useArea("admin");
  const [preset, setPreset] = useState<Preset>("30d");
  const range = rangeFor(preset);
  const q = useAdminQuery(adminKey("statistics", range.from, range.to), () => financeAdmin.statistics(range));
  const d = q.data;
  const openWeb = () => openOnWeb(`/admin/statistics?from=${range.from}&to=${range.to}`);

  return (
    <Page
      area="admin"
      title={t("mobile.admin.stats.title", "Statistics")}
      subtitle={t("mobile.admin.stats.subtitle", "What happened in a range of days, for the areas your role covers")}
      action={{ label: t("mobile.admin.stats.openWeb", "CSV on the website"), icon: "open-in-new", onPress: openWeb }}
      controls={
        <SegmentedControl
          options={PRESETS.map((p) => ({ value: p.value, label: t.msg(p.label) }))}
          value={preset}
          onChange={setPreset}
          color={a.strong}
          accessibilityLabel={t("mobile.admin.finance.rangeLabel", "Date range")}
        />
      }
      refreshing={q.isRefetching}
      onRefresh={() => void q.refetch()}
    >
      {q.isPending ? (
        <LoadingView />
      ) : q.isError && !d ? (
        <ErrorView error={q.error} onRetry={() => void q.refetch()} />
      ) : d && d.sections.length === 0 ? (
        <EmptyState emoji="🔒" title={t("mobile.admin.stats.noneTitle", "Nothing for your role")} message={t("mobile.admin.stats.none", "Your role doesn't cover any of these areas.")} color={a.color} />
      ) : d ? (
        d.sections.map((s) => (
          <Card key={s.key}>
            <AppText variant="cardTitle">{s.title}</AppText>
            <View style={{ gap: spacing.xs, marginTop: spacing.xs }}>
              {s.rows.map((r) => (
                <View key={r.label} style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.md, paddingVertical: spacing.xxs, borderTopWidth: 1, borderTopColor: colors.borderSoft }}>
                  <AppText tone="muted" style={{ flex: 1 }}>
                    {r.label}
                  </AppText>
                  <AppText style={{ fontWeight: "700", fontVariant: ["tabular-nums"] }}>
                    {r.kind === "money" ? formatMoney(r.value, d.currency) : t.number(r.value)}
                  </AppText>
                </View>
              ))}
            </View>
          </Card>
        ))
      ) : null}
    </Page>
  );
}
