import { useState } from "react";
import { View } from "react-native";
import { AdminRow, adminKey, formatMoney, humanize, moneyAdmin, useAdminQuery } from "@/features/admin";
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
  const a = useArea("campaigns");
  const [status, setStatus] = useState<Status>("SUCCEEDED");
  const [q, setQ] = useState("");
  const list = useAdminQuery(adminKey("donations", status, q.trim()), () => moneyAdmin.donations({ status, q: q.trim() || undefined, take: 100 }));
  const t = list.data?.totals;
  const items = list.data?.donations ?? [];
  const cur = items[0]?.currency ?? "usd";

  return (
    <PageList
      area="campaigns"
      title="Donations 💝"
      subtitle="Read-only ledger (owners & admins)"
      controls={
        <View style={{ gap: spacing.sm }}>
          <SearchField value={q} onChangeText={setQ} label="Search donations" placeholder="Search donor, recipient or cause" />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {(["SUCCEEDED", "PENDING", "REFUNDED", "DISPUTED", "FAILED", "ALL"] as const).map((s) => (
              <Chip key={s} label={s === "ALL" ? "All" : humanize(s)} count={s !== "ALL" ? t?.byStatus[s]?.count : undefined} color={a.color} activeColor={a.strong} textColor={a.text} active={status === s} onPress={() => setStatus(s)} />
            ))}
          </View>
        </View>
      }
      intro={
        t ? (
          <View style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              <StatTile emoji="💝" value={formatMoney(t.collectedCents, cur)} label="Collected" color={a.color} />
              <StatTile emoji="🧾" value={formatMoney(t.stripeFeesCents, cur)} label="Stripe fees" color={a.color} />
              <StatTile emoji="❓" value={t.feeUnknownCount} label="Fee unknown" color={statusColors.warning} />
            </View>
            {t.strandedCount ? (
              <Card color={statusColors.danger} tinted>
                <AppText variant="label">
                  {t.strandedCount} donation{t.strandedCount === 1 ? " is" : "s are"} stuck as pending — check the Stripe webhook secret in Payment settings.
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
          subtitle={`${d.causeTitle ? `${d.causeTitle} · ` : ""}from ${d.isAnonymous ? `${d.donorName ?? "a donor"} (anonymous)` : (d.donorName ?? d.donorEmail ?? "a guest")}`}
          pills={
            <>
              <StatusPill label={humanize(d.status)} color={COLOR[d.status]} />
              <StatusPill label={`Net ${formatMoney(d.netCents, d.currency)}`} color={a.color} />
              {d.refundedCents ? <StatusPill label={`Refunded ${formatMoney(d.refundedCents, d.currency)}`} color={statusColors.neutral} /> : null}
            </>
          }
          meta={[timeAgo(d.createdAt), d.message ? `“${d.message}”` : null, d.availableAt ? `withdrawable ${new Date(d.availableAt).toLocaleDateString()}` : null].filter(Boolean).join(" · ")}
          emoji="💝"
          gradient={[a.color, a.deep]}
        />
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={list.isPending ? <LoadingView /> : list.isError ? <ErrorView error={list.error} onRetry={() => list.refetch()} /> : <EmptyState emoji="💝" title="No donations here" message="Successful Stripe donations appear here." color={a.color} />}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
