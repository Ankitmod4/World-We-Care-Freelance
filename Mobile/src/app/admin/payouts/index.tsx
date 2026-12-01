import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { AdminRow, adminKey, formatMoney, humanize, moneyAdmin, useAdminQuery } from "@/features/admin";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { Chip, EmptyState, ErrorView, LoadingView, PageList, SearchField, StatTile, StatusPill } from "@/ui";
import type { AdminCore } from "@/types/api-types";

type Status = "ALL" | AdminCore.AdminPayoutStatus;
const STATUS_COLOR: Record<AdminCore.AdminPayoutStatus, string> = {
  REQUESTED: statusColors.warning,
  APPROVED: statusColors.warning,
  PAID: statusColors.success,
  REJECTED: statusColors.danger,
  CANCELLED: statusColors.neutral,
};

export default function Payouts() {
  const { spacing } = useTheme();
  const a = useArea("progress");
  const [status, setStatus] = useState<Status>("REQUESTED");
  const [q, setQ] = useState("");
  const list = useAdminQuery(adminKey("payouts", status, q.trim()), () => moneyAdmin.payouts({ status, q: q.trim() || undefined, take: 100 }));
  const payouts = list.data?.payouts ?? [];
  const totals = list.data?.totals ?? {};
  const cur = payouts[0]?.currency ?? "usd";

  return (
    <PageList
      area="progress"
      title="Payouts 💸"
      subtitle="Members' withdrawal requests (owners & admins)"
      controls={
        <View style={{ gap: spacing.sm }}>
          <SearchField value={q} onChangeText={setQ} label="Search payouts" placeholder="Search name or email" />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {(["REQUESTED", "APPROVED", "PAID", "REJECTED", "CANCELLED", "ALL"] as const).map((s) => (
              <Chip key={s} label={s === "ALL" ? "All" : humanize(s)} count={s !== "ALL" ? totals[s]?.count : undefined} color={a.color} activeColor={a.strong} textColor={a.text} active={status === s} onPress={() => setStatus(s)} />
            ))}
          </View>
        </View>
      }
      intro={
        list.data ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <StatTile emoji="⏳" value={formatMoney(totals.REQUESTED?.netCents ?? 0, cur)} label={`${totals.REQUESTED?.count ?? 0} waiting`} color={statusColors.warning} />
            <StatTile emoji="✅" value={formatMoney(totals.APPROVED?.netCents ?? 0, cur)} label={`${totals.APPROVED?.count ?? 0} to send`} color={a.color} />
            <StatTile emoji="💸" value={formatMoney(totals.PAID?.netCents ?? 0, cur)} label={`${totals.PAID?.count ?? 0} paid`} color={statusColors.success} />
          </View>
        ) : null
      }
      data={payouts}
      keyExtractor={(p) => p.id}
      renderItem={({ item: p }) => (
        <AdminRow
          title={`${formatMoney(p.amountCents, p.currency)} · ${p.userNameSnapshot}`}
          subtitle={`${p.methodSnapshot.label ?? humanize(p.methodSnapshot.type)} · ${p.methodSnapshot.displayHint}`}
          pills={
            <>
              <StatusPill label={humanize(p.status)} color={STATUS_COLOR[p.status]} />
              <StatusPill label={`Net ${formatMoney(p.netCents, p.currency)}`} color={a.color} />
            </>
          }
          meta={`Requested ${timeAgo(p.requestedAt)}${p.paidAt ? ` · paid ${timeAgo(p.paidAt)}` : ""}${p.externalRef ? ` · ref ${p.externalRef}` : ""}`}
          emoji="💸"
          gradient={[a.color, a.deep]}
          onPress={() => router.push({ pathname: "/admin/payouts/[id]", params: { id: p.id } })}
        />
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={list.isPending ? <LoadingView /> : list.isError ? <ErrorView error={list.error} onRetry={() => list.refetch()} /> : <EmptyState emoji="💸" title={status === "REQUESTED" ? "No requests waiting" : "Nothing here"} message="Withdrawal requests from members show up here." color={a.color} />}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
