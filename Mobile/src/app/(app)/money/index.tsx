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
import { useArea, useTheme } from "@/theme";
import { AppText, Card, EmptyState, ErrorView, GradientButton, ListRow, LoadingView, Page, SegmentedControl } from "@/ui";

type Tab = "given" | "received";

export default function MoneyScreen() {
  const a = useArea("money");
  const { spacing } = useTheme();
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
      <Page area="money" title="Giving & payouts 💚" back>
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

  return (
    <Page
      area="money"
      title="Giving & payouts 💚"
      subtitle="Your donations, and what others have given you."
      back
      refreshing={history.isRefetching || payouts.isRefetching}
      onRefresh={refresh}
    >
      {hasReceived || tab === "received" ? (
        <View style={{ gap: spacing.md }}>
          <BalanceTiles balance={balance} />
          {limits ? (
            canWithdraw ? (
              <GradientButton title={`Withdraw · ${money(balance.availableCents, balance.currency)} available`} icon="account-balance-wallet" gradient={[a.strong, a.deep]} onPress={() => router.push("/money/withdraw")} />
            ) : (
              <AppText variant="caption" tone="muted" align="center">
                {!limits.enabled
                  ? "Withdrawals aren't switched on at the moment."
                  : `You can withdraw once ${money(limits.minCents, limits.currency)} is available. Gifts become available ${limits.holdDays} days after they arrive.`}
              </AppText>
            )
          ) : null}
        </View>
      ) : null}

      <Card padding={0} style={{ gap: 0, overflow: "hidden" }}>
        <ListRow title="Withdrawal requests" subtitle="Request a payout and track it" icon="receipt-long" color={a.text} onPress={() => router.push("/money/withdraw")} />
        <ListRow title="Payout methods" subtitle="PayPal, bank, Wise or cheque" icon="account-balance" color={a.text} onPress={() => router.push("/money/methods")} />
      </Card>

      <View style={{ gap: spacing.md }}>
        <SegmentedControl
          options={[
            { value: "given", label: "Given", count: given.length },
            { value: "received", label: "Received", count: received.length },
          ]}
          value={tab}
          onChange={setTab}
          color={a.strong}
          accessibilityLabel="Show donations given or received"
        />
        {rows.length ? (
          <View style={{ gap: spacing.sm }}>
            {rows.map((r) => (
              <DonationRowItem key={r.id} row={r} side={tab} />
            ))}
            {rows.length >= 50 ? (
              <AppText variant="caption" tone="muted" align="center">
                Showing your 50 most recent.
              </AppText>
            ) : null}
          </View>
        ) : (
          <EmptyState
            emoji={tab === "given" ? "💝" : "🎁"}
            title="No donations yet"
            message={tab === "given" ? "When you support a campaign, event, broadcast or member, it shows up here." : "Gifts people send you — on your events, broadcasts or profile — appear here."}
            color={a.color}
          />
        )}
      </View>

      <DonateButton kind="charity" name="World We Care" title="Donate to World We Care 💚" />
    </Page>
  );
}
