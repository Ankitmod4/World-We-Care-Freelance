import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { AdminRow, adminKey, formatMoney, humanize, moneyAdmin, useAdminQuery } from "@/features/admin";
import { useT } from "@/lib/i18n";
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
  const t = useT();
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
      title={t("mobile.admin.payouts.title", "Payouts 💸")}
      subtitle={t("mobile.admin.payouts.subtitle", "Members' withdrawal requests (owners & admins)")}
      controls={
        <View style={{ gap: spacing.sm }}>
          <SearchField value={q} onChangeText={setQ} label={t("mobile.admin.payouts.searchLabel", "Search payouts")} placeholder={t("mobile.admin.payouts.searchPlaceholder", "Search name or email")} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {(["REQUESTED", "APPROVED", "PAID", "REJECTED", "CANCELLED", "ALL"] as const).map((s) => (
              <Chip key={s} label={s === "ALL" ? t("mobile.admin.payouts.filterAll", "All") : humanize(s)} count={s !== "ALL" ? totals[s]?.count : undefined} color={a.color} activeColor={a.strong} textColor={a.text} active={status === s} onPress={() => setStatus(s)} />
            ))}
          </View>
        </View>
      }
      intro={
        list.data ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <StatTile emoji="⏳" value={formatMoney(totals.REQUESTED?.netCents ?? 0, cur)} label={t("mobile.admin.payouts.statWaiting", "{count} waiting", { count: t.number(totals.REQUESTED?.count ?? 0) })} color={statusColors.warning} />
            <StatTile emoji="✅" value={formatMoney(totals.APPROVED?.netCents ?? 0, cur)} label={t("mobile.admin.payouts.statToSend", "{count} to send", { count: t.number(totals.APPROVED?.count ?? 0) })} color={a.color} />
            <StatTile emoji="💸" value={formatMoney(totals.PAID?.netCents ?? 0, cur)} label={t("mobile.admin.payouts.statPaid", "{count} paid", { count: t.number(totals.PAID?.count ?? 0) })} color={statusColors.success} />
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
              <StatusPill label={t("mobile.admin.payouts.net", "Net {amount}", { amount: formatMoney(p.netCents, p.currency) })} color={a.color} />
            </>
          }
          meta={[
            t("mobile.admin.payouts.requestedAgo", "Requested {when}", { when: timeAgo(p.requestedAt) }),
            p.paidAt ? t("mobile.admin.payouts.paidAgo", "paid {when}", { when: timeAgo(p.paidAt) }) : null,
            p.externalRef ? t("mobile.admin.payouts.refShort", "ref {ref}", { ref: p.externalRef }) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          emoji="💸"
          gradient={[a.color, a.deep]}
          onPress={() => router.push({ pathname: "/admin/payouts/[id]", params: { id: p.id } })}
        />
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={list.isPending ? <LoadingView /> : list.isError ? <ErrorView error={list.error} onRetry={() => list.refetch()} /> : <EmptyState emoji="💸" title={status === "REQUESTED" ? t("mobile.admin.payouts.emptyRequested", "No requests waiting") : t("mobile.admin.payouts.emptyTitle", "Nothing here")} message={t("mobile.admin.payouts.emptyHint", "Withdrawal requests from members show up here.")} color={a.color} />}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
