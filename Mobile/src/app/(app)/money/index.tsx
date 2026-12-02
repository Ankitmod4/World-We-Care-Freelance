/**
 * Giving & payouts (places-money.md → Donations → Giving & receiving history,
 * Payouts → Overview & balance).
 * GET /api/user/donations (given, received, balance) + GET /api/user/payouts
 * (limits, to decide whether "Withdraw" is offered) + the public donations
 * config (for "Donate to World We Care").
 */
import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { BalanceTiles, DonateButton, DonationRowItem, money, useDonationHistory, usePayoutsOverview } from "@/features/money";
import { useT } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import { AppText, Card, EmptyState, ErrorView, GradientButton, ListRow, LoadingView, Page, PageList, SegmentedControl } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";

type Tab = "given" | "received";

export default function MoneyScreen() {
  const a = useArea("money");
  const { spacing } = useTheme();
  const t = useT();
  const history = useDonationHistory();
  const payouts = usePayoutsOverview();
  const [tab, setTab] = useState<Tab>("given");

  const refresh = () => {
    void history.refetch();
    void payouts.refetch();
  };

  if (history.isPending) return <LoadingView />;
  if (!history.data) {
    return (
      <Page area="money" title={t("mobile.money.title", "Giving & payouts 💚")} back>
        <ErrorView error={history.error} onRetry={refresh} />
      </Page>
    );
  }

  const { given, received } = history.data;
  // The overview is fresher for the balance (it also sees reservations); fall back to history's copy.
  const balance = payouts.data?.balance ?? history.data.balance;
  const limits = payouts.data?.limits;
  const canWithdraw = !!limits?.enabled && balance.availableCents >= limits.minCents;
  const rows = tab === "given" ? given : received;
  const hasReceived = received.length > 0 || balance.lifetimeCents > 0 || balance.paidOutCents > 0;

  const intro = (
    <View style={{ gap: spacing.xl }}>
      {hasReceived || tab === "received" ? (
        <View style={{ gap: spacing.md }}>
          <BalanceTiles balance={balance} />
          {limits ? (
            canWithdraw ? (
              <GradientButton
                title={t("mobile.money.withdrawAvailable", "Withdraw · {amount} available", { amount: money(balance.availableCents, balance.currency) })}
                icon="account-balance-wallet" gradient={[a.strong, a.deep]} onPress={() => router.push("/money/withdraw")} />
            ) : (
              <AppText variant="caption" tone="muted" align="center">
                {!limits.enabled
                  ? t("mobile.money.withdrawalsOff", "Withdrawals aren't switched on at the moment.")
                  : t.plural(
                      "mobile.money.withdrawMinHint",
                      limits.holdDays,
                      {
                        one: "You can withdraw once {min} is available. Gifts become available {count} day after they arrive.",
                        other: "You can withdraw once {min} is available. Gifts become available {count} days after they arrive.",
                      },
                      { min: money(limits.minCents, limits.currency) },
                    )}
              </AppText>
            )
          ) : null}
        </View>
      ) : null}

      <Card padding={0} style={{ gap: 0, overflow: "hidden" }}>
        <ListRow
          title={t("mobile.money.withdrawalRequests", "Withdrawal requests")}
          subtitle={t("mobile.money.withdrawalRequestsHint", "Request a payout and track it")}
          icon="receipt-long" color={a.text} onPress={() => router.push("/money/withdraw")} />
        <ListRow
          title={t("mobile.money.payoutMethods", "Payout methods")}
          subtitle={t("mobile.money.payoutMethodsHint", "PayPal, bank, Wise or cheque")}
          icon="account-balance" color={a.text} onPress={() => router.push("/money/methods")} />
      </Card>

      <SegmentedControl
        options={[
          { value: "given", label: t("mobile.money.tabGiven", "Given"), count: given.length },
          { value: "received", label: t("mobile.money.tabReceived", "Received"), count: received.length },
        ]}
        value={tab}
        onChange={setTab}
        color={a.strong}
        accessibilityLabel={t("mobile.money.tabsA11y", "Show donations given or received")}
      />
    </View>
  );

  const footer = (
    <View style={{ gap: spacing.xl, paddingTop: rows.length >= 50 ? spacing.sm : spacing.xl }}>
      {rows.length >= 50 ? (
        <AppText variant="caption" tone="muted" align="center">
          {t("mobile.money.showingRecent", "Showing your {count} most recent.", { count: t.number(50) })}
        </AppText>
      ) : null}
      <DonateButton kind="charity" name="World We Care" title={t("mobile.money.donateToCharity", "Donate to World We Care 💚")} />
    </View>
  );

  return (
    <PageList<PM.DonationRow>
      area="money"
      title={t("mobile.money.title", "Giving & payouts 💚")}
      subtitle={t("mobile.money.subtitle", "Your donations, and what others have given you.")}
      back
      refreshing={history.isRefetching || payouts.isRefetching}
      onRefresh={refresh}
      intro={intro}
      data={rows}
      keyExtractor={(r) => r.id}
      renderItem={({ item }) => <DonationRowItem row={item} side={tab} />}
      extraData={tab}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={
        <EmptyState
          emoji={tab === "given" ? "💝" : "🎁"}
          title={t("mobile.money.noDonations", "No donations yet")}
          message={
            tab === "given"
              ? t("mobile.money.noDonationsGiven", "When you support a campaign, event, broadcast or member, it shows up here.")
              : t("mobile.money.noDonationsReceived", "Gifts people send you — on your events, broadcasts or profile — appear here.")
          }
          color={a.color}
        />
      }
      ListFooterComponent={footer}
    />
  );
}
