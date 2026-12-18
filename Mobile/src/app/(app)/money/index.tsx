/**
 * Money (places-money.md → Donations → Giving & receiving history,
 * Payouts → Overview & balance).
 * GET /api/user/donations (given, received, balance) + GET /api/user/payouts
 * (limits, withdrawals, and whether "Withdraw" is offered) + the public donations
 * config (for "Donate to World We Care").
 */
import { useMemo, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { DonateButton, DonationRowItem, money, moneyShort, useDonationHistory, usePayoutsOverview } from "@/features/money";
import { ChipRow, TileRow } from "@/features/money/components/CauseKit";
import { MoneyHero, WithdrawalRowItem } from "@/features/money/components/Rows";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, Card, Chip, EmptyState, ErrorView, Icon, Page, PageList, PageSkeleton } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";

type Tab = "all" | "given" | "received";
type Row =
  | { kind: "given" | "received"; id: string; at: number; row: PM.DonationRow }
  | { kind: "payout"; id: string; at: number; row: PM.Payout };

const DAY = 24 * 60 * 60 * 1000;

export default function MoneyScreen() {
  const { spacing, colors } = useTheme();
  const t = useT();
  const history = useDonationHistory();
  const payouts = usePayoutsOverview();
  const [tab, setTab] = useState<Tab>("all");

  const refresh = () => {
    void history.refetch();
    void payouts.refetch();
  };

  const rows = useMemo<Row[]>(() => {
    if (!history.data) return [];
    const given: Row[] = history.data.given.map((r) => ({ kind: "given", id: `g-${r.id}`, at: Date.parse(r.createdAt), row: r }));
    const received: Row[] = history.data.received.map((r) => ({ kind: "received", id: `r-${r.id}`, at: Date.parse(r.createdAt), row: r }));
    // Withdrawals are money going out of the balance, so "All" lists them with the gifts.
    const out: Row[] = (payouts.data?.payouts ?? []).map((p) => ({ kind: "payout", id: `p-${p.id}`, at: Date.parse(p.paidAt ?? p.requestedAt), row: p }));
    const pick = tab === "given" ? given : tab === "received" ? received : [...given, ...received, ...out];
    return pick.sort((a, b) => b.at - a.at);
  }, [history.data, payouts.data, tab]);

  if (history.isPending) {
    return (
      <Page area="money" title={t("mobile.money.title", "Money")} back>
        <PageSkeleton layout="detail" />
      </Page>
    );
  }
  if (!history.data) {
    return (
      <Page area="money" title={t("mobile.money.title", "Money")} back>
        <ErrorView error={history.error} onRetry={refresh} />
      </Page>
    );
  }

  const { given, received } = history.data;
  // The overview is fresher for the balance (it also sees reservations); fall back to history's copy.
  const balance = payouts.data?.balance ?? history.data.balance;
  const limits = payouts.data?.limits;
  const canWithdraw = !!limits?.enabled && balance.availableCents >= limits.minCents;
  const nothingYet = given.length === 0 && received.length === 0 && (payouts.data?.payouts.length ?? 0) === 0;

  // "+$320 pending · clears in about 3 days": the soonest gift still on hold.
  const now = Date.now();
  const nextClear = received
    .filter((r) => r.status === "SUCCEEDED" && r.availableAt && Date.parse(r.availableAt) > now)
    .reduce<number | null>((soonest, r) => {
      const at = Date.parse(r.availableAt as string);
      return soonest === null || at < soonest ? at : soonest;
    }, null);
  const pendingCents = balance.onHoldCents;
  const line =
    pendingCents > 0
      ? nextClear
        ? t.plural(
            "mobile.money.pendingClears",
            Math.max(1, Math.ceil((nextClear - now) / DAY)),
            { one: "+{amount} pending · clears in about {count} day", other: "+{amount} pending · clears in about {count} days" },
            { amount: moneyShort(pendingCents, balance.currency) },
          )
        : t("mobile.money.pendingOnly", "+{amount} pending", { amount: money(pendingCents, balance.currency) })
      : balance.lifetimeCents > 0
        ? t("mobile.money.lifetimeReceived", "{amount} received in total, after card fees and refunds", { amount: money(balance.lifetimeCents, balance.currency) })
        : t("mobile.money.campaignMoneyHere", "Money from your campaigns will appear here.");

  const withdrawHint =
    limits && balance.availableCents > 0 && !canWithdraw
      ? !limits.enabled
        ? t("mobile.money.withdrawalsOff", "Withdrawals aren't switched on at the moment.")
        : t("mobile.money.withdrawMin", "You can withdraw once {min} is available.", { min: money(limits.minCents, limits.currency) })
      : null;

  const intro = (
    <View style={{ gap: spacing.lg }}>
      <MoneyHero amount={money(balance.availableCents, balance.currency)} line={line}>
        {canWithdraw ? (
          <Button
            title={t("mobile.money.withdraw", "Withdraw")}
            // Dark on the gold card, where the usual gold button would disappear.
            variant="secondary"
            textColor="#FFFFFF"
            style={{ backgroundColor: colors.onAccent, borderColor: "transparent" }}
            onPress={() => router.push("/money/withdraw")}
            accessibilityLabel={t("mobile.money.withdrawAvailable", "Withdraw · {amount} available", { amount: money(balance.availableCents, balance.currency) })}
          />
        ) : withdrawHint ? (
          <AppText style={{ fontSize: 13.5, lineHeight: 19, color: colors.onAccent }}>{withdrawHint}</AppText>
        ) : null}
      </MoneyHero>

      {nothingYet ? null : (
        <ChipRow accessibilityLabel={t("mobile.money.tabsA11y", "Show donations given or received")}>
          <Chip label={t("mobile.money.tabAll", "All")} active={tab === "all"} onPress={() => setTab("all")} />
          <Chip label={t("mobile.money.tabGiven", "Given")} active={tab === "given"} onPress={() => setTab("given")} />
          <Chip label={t("mobile.money.tabReceived", "Received")} active={tab === "received"} onPress={() => setTab("received")} />
        </ChipRow>
      )}
    </View>
  );

  const footer = (
    <View style={{ gap: spacing.lg, paddingTop: spacing.xl }}>
      {given.length >= 50 || received.length >= 50 ? (
        <AppText variant="caption" tone="muted" align="center">
          {t("mobile.money.showingRecent", "Showing your {count} most recent.", { count: t.number(50) })}
        </AppText>
      ) : null}
      <Card padding={spacing.xs} style={{ gap: 0, paddingHorizontal: spacing.lg }}>
        <TileRow
          icon="receipt-long"
          title={t("mobile.money.withdrawalRequests", "Withdrawal requests")}
          sub={t("mobile.money.withdrawalRequestsHint", "Request a payout and track it")}
          trailing={<Icon name="chevron-right" size={20} color={colors.textMuted} />}
          onPress={() => router.push("/money/withdraw")}
          divider
        />
        <TileRow
          icon="account-balance"
          title={t("mobile.money.payoutMethods", "Payout methods")}
          sub={t("mobile.money.payoutMethodsHint", "PayPal, bank, Wise or cheque")}
          trailing={<Icon name="chevron-right" size={20} color={colors.textMuted} />}
          onPress={() => router.push("/money/methods")}
        />
      </Card>
      <DonateButton kind="charity" name="World We Care" title={t("mobile.money.donateToCharity", "Donate to World We Care")} variant="tonal" />
    </View>
  );

  return (
    <PageList<Row>
      area="money"
      title={t("mobile.money.title", "Money")}
      back
      refreshing={history.isRefetching || payouts.isRefetching}
      onRefresh={refresh}
      intro={intro}
      data={rows}
      keyExtractor={(r) => r.id}
      renderItem={({ item, index }) => {
        const divider = index < rows.length - 1;
        return item.kind === "payout" ? <WithdrawalRowItem row={item.row} divider={divider} /> : <DonationRowItem row={item.row} side={item.kind} divider={divider} />;
      }}
      extraData={tab}
      ListEmptyComponent={
        <EmptyState
          emoji="💳"
          title={
            nothingYet
              ? t("mobile.money.nothingYet", "No giving or receiving yet")
              : tab === "given"
                ? t("mobile.money.noneGiven", "Nothing given yet")
                : t("mobile.money.noneReceived", "Nothing received yet")
          }
          message={
            nothingYet
              ? t("mobile.money.nothingYetHint", "When you give or receive, it shows here.")
              : tab === "given"
                ? t("mobile.money.noDonationsGiven", "When you support a campaign, event, broadcast or member, it shows up here.")
                : t("mobile.money.noDonationsReceived", "Gifts people send you — on your events, broadcasts or profile — appear here.")
          }
        />
      }
      ListFooterComponent={footer}
    />
  );
}
