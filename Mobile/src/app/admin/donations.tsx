import { useState } from "react";
import { View } from "react-native";
import { AdminRow, adminKey, formatMoney, humanize, moneyAdmin, useAdminQuery } from "@/features/admin";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Card, Chip, EmptyState, ErrorView, LoadingView, PageList, SearchField, StatTile, StatusPill } from "@/ui";
import type { AdminCore } from "@/types/api-types";

type Status = "ALL" | AdminCore.AdminDonationStatus;
const COLOR: Record<AdminCore.AdminDonationStatus, string> = {
  SUCCEEDED: statusColors.success,
  PENDING: statusColors.warning,
  REFUNDED: statusColors.neutral,
  DISPUTED: statusColors.danger,
  FAILED: statusColors.danger,
};

export default function Donations() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("campaigns");
  const [status, setStatus] = useState<Status>("SUCCEEDED");
  const [q, setQ] = useState("");
  const list = useAdminQuery(adminKey("donations", status, q.trim()), () => moneyAdmin.donations({ status, q: q.trim() || undefined, take: 100 }));
  const tot = list.data?.totals;
  const items = list.data?.donations ?? [];
  const cur = items[0]?.currency ?? "usd";

  return (
    <PageList
      area="campaigns"
      title={t("mobile.admin.donations.title", "Donations 💝")}
      subtitle={t("mobile.admin.donations.subtitle", "Read-only ledger (owners & admins)")}
      controls={
        <View style={{ gap: spacing.sm }}>
          <SearchField value={q} onChangeText={setQ} label={t("mobile.admin.donations.searchLabel", "Search donations")} placeholder={t("mobile.admin.donations.searchPlaceholder", "Search donor, recipient or cause")} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {(["SUCCEEDED", "PENDING", "REFUNDED", "DISPUTED", "FAILED", "ALL"] as const).map((s) => (
              <Chip key={s} label={s === "ALL" ? t("mobile.admin.donations.filterAll", "All") : humanize(s)} count={s !== "ALL" ? tot?.byStatus[s]?.count : undefined} color={a.color} activeColor={a.strong} textColor={a.text} active={status === s} onPress={() => setStatus(s)} />
            ))}
          </View>
        </View>
      }
      intro={
        tot ? (
          <View style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              <StatTile emoji="💝" value={formatMoney(tot.collectedCents, cur)} label={t("mobile.admin.donations.collected", "Collected")} color={a.color} />
              <StatTile emoji="🧾" value={formatMoney(tot.stripeFeesCents, cur)} label={t("mobile.admin.donations.stripeFees", "Stripe fees")} color={a.color} />
              <StatTile emoji="❓" value={tot.feeUnknownCount} label={t("mobile.admin.donations.feeUnknown", "Fee unknown")} color={statusColors.warning} />
            </View>
            {tot.strandedCount ? (
              <Card color={statusColors.danger} tinted>
                <AppText variant="label">
                  {t.plural("mobile.admin.donations.stranded", tot.strandedCount, {
                    one: "{count} donation is stuck as pending — check the Stripe webhook secret in Payment settings.",
                    other: "{count} donations are stuck as pending — check the Stripe webhook secret in Payment settings.",
                  })}
                </AppText>
              </Card>
            ) : null}
          </View>
        ) : null
      }
      data={items}
      keyExtractor={(d) => d.id}
      renderItem={({ item: d }) => (
        <AdminRow
          title={`${formatMoney(d.grossCents, d.currency)} → ${d.recipientName ?? "World We Care"}`}
          subtitle={`${d.causeTitle ? `${d.causeTitle} · ` : ""}${
            d.isAnonymous
              ? t("mobile.admin.donations.fromAnonymous", "from {name} (anonymous)", { name: d.donorName ?? t("mobile.admin.donations.aDonor", "a donor") })
              : t("mobile.admin.donations.from", "from {name}", { name: d.donorName ?? d.donorEmail ?? t("mobile.admin.donations.aGuest", "a guest") })
          }`}
          pills={
            <>
              <StatusPill label={humanize(d.status)} color={COLOR[d.status]} />
              <StatusPill label={t("mobile.admin.donations.net", "Net {amount}", { amount: formatMoney(d.netCents, d.currency) })} color={a.color} />
              {d.refundedCents ? <StatusPill label={t("mobile.admin.donations.refunded", "Refunded {amount}", { amount: formatMoney(d.refundedCents, d.currency) })} color={statusColors.neutral} /> : null}
            </>
          }
          meta={[timeAgo(d.createdAt), d.message ? `“${d.message}”` : null, d.availableAt ? t("mobile.admin.donations.withdrawable", "withdrawable {date}", { date: t.date(d.availableAt) }) : null].filter(Boolean).join(" · ")}
          emoji="💝"
          gradient={[a.color, a.deep]}
        />
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={list.isPending ? <LoadingView /> : list.isError ? <ErrorView error={list.error} onRetry={() => list.refetch()} /> : <EmptyState emoji="💝" title={t("mobile.admin.donations.emptyTitle", "No donations here")} message={t("mobile.admin.donations.emptyHint", "Successful Stripe donations appear here.")} color={a.color} />}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
