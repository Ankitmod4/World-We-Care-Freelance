/**
 * Request a withdrawal (places-money.md → Payouts → Request a withdrawal,
 * Cancel a withdrawal request). GET /api/user/payouts · POST /api/user/payouts ·
 * DELETE /api/user/payouts/[id] (optimistic).
 */
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import {
  METHOD_META,
  money,
  parseAmountToCents,
  PayoutRowItem,
  percentFromBp,
  splitFee,
  useCancelPayout,
  usePayoutsOverview,
  useRequestPayout,
} from "@/features/money";
import { errorMessage } from "@/lib/api";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, FormSection, GradientButton, Icon, LoadingView, Page, SectionHeader, StatTile, TextField, toast } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";

function MethodOption({ m, selected, onPress }: { m: PM.PayoutMethod; selected: boolean; onPress: () => void }) {
  const a = useArea("money");
  const { colors, spacing, radius } = useTheme();
  const meta = METHOD_META[m.type];
  return (
    <Pressable
      onPress={onPress}
      disabled={!m.readable}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled: !m.readable }}
      accessibilityLabel={`${m.label ?? m.typeLabel}, ${m.displayHint}${m.isDefault ? ", default" : ""}${m.readable ? "" : ", can't be read — re-add it"}`}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        minHeight: 56,
        padding: spacing.md,
        borderRadius: radius.lg,
        borderWidth: 1.5,
        borderColor: selected ? a.strong : colors.border,
        backgroundColor: selected ? alpha(a.color, "12") : colors.surface,
        opacity: m.readable ? 1 : 0.6,
        transform: [{ scale: pressed ? 0.985 : 1 }],
      })}
    >
      <AppText style={{ fontSize: 20, lineHeight: 26 }} accessibilityElementsHidden importantForAccessibility="no">
        {meta.emoji}
      </AppText>
      <View style={{ flex: 1 }}>
        <AppText variant="label" numberOfLines={1}>
          {m.label ?? m.typeLabel}
          {m.isDefault ? " · Default" : ""}
        </AppText>
        <AppText variant="caption" tone={m.readable ? "muted" : "danger"} numberOfLines={1}>
          {m.readable ? m.displayHint : "Can't be read — remove and add it again"}
        </AppText>
      </View>
      <Icon name={selected ? "radio-button-checked" : "radio-button-unchecked"} size={22} color={selected ? a.strong : colors.textMuted} />
    </Pressable>
  );
}

export default function WithdrawScreen() {
  const a = useArea("money");
  const { spacing } = useTheme();
  const q = usePayoutsOverview();
  const request = useRequestPayout();
  const cancel = useCancelPayout();
  const [amount, setAmount] = useState("");
  const [methodId, setMethodId] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const methods = q.data?.methods;
  useEffect(() => {
    if (!methods) return;
    if (methodId && methods.some((m) => m.id === methodId && m.readable)) return;
    const pick = methods.find((m) => m.isDefault && m.readable) ?? methods.find((m) => m.readable);
    setMethodId(pick?.id ?? null);
  }, [methods, methodId]);

  if (q.isPending) return <LoadingView />;
  if (!q.data) {
    return (
      <Page area="money" title="Withdraw 💸" back>
        <ErrorView error={q.error} onRetry={() => void q.refetch()} />
      </Page>
    );
  }

  const { balance, limits, payouts } = q.data;
  const cur = limits.currency || balance.currency;
  const cents = parseAmountToCents(amount);
  const { feeCents, netCents } = splitFee(cents ?? 0, limits.feeBasisPoints);
  const readable = q.data.methods.filter((m) => m.readable);

  // Same checks, same order, same wording as requestPayout() on the server.
  const problem = (() => {
    if (!limits.enabled) return "Payouts aren't switched on at the moment.";
    if (amount.trim() && cents === null) return "Use digits with up to 2 decimals, like 25.00.";
    if (!cents || cents <= 0) return "Enter an amount.";
    if (cents < limits.minCents) return `The smallest withdrawal is ${money(limits.minCents, cur)}.`;
    if (!methodId) return "Choose a payout method.";
    if (netCents <= 0) return "That amount is entirely consumed by the fee.";
    if (cents > balance.availableCents) return `You can withdraw up to ${money(balance.availableCents, cur)} right now.`;
    return null;
  })();
  const tooLow = balance.availableCents < limits.minCents;

  const submit = async () => {
    if (problem || !cents || !methodId) return;
    const method = q.data.methods.find((m) => m.id === methodId);
    const ok = await confirmAction({
      title: `Withdraw ${money(cents, cur)}?`,
      message: `Fee ${money(feeCents, cur)} (${percentFromBp(limits.feeBasisPoints)}). You'll receive ${money(netCents, cur)} to ${method?.label ?? method?.typeLabel ?? "your method"} (${method?.displayHint ?? ""}). Our team sends payouts by hand, usually within a few working days.`,
      confirmText: "Request payout",
    });
    if (!ok) return;
    setServerError(null);
    request.mutate(
      { amountCents: Math.trunc(cents), methodId },
      {
        onSuccess: () => {
          setAmount("");
          toast("Withdrawal requested 💚 We'll let you know when it's sent.", "success");
        },
        onError: (err) => setServerError(errorMessage(err)),
      },
    );
  };

  const onCancel = async (row: PM.Payout) => {
    const ok = await confirmAction({
      title: "Cancel this request?",
      message: `${money(row.amountCents, row.currency)} goes back to your available balance.`,
      confirmText: "Cancel request",
      cancelText: "Keep it",
      destructive: true,
    });
    if (ok) cancel.mutate(row.id);
  };

  return (
    <Page area="money" title="Withdraw 💸" subtitle="Move donations you've received to your own account." back refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
        <StatTile emoji="💚" value={money(balance.availableCents, balance.currency)} label="Available" color={a.color} />
        <StatTile emoji="⏳" value={money(balance.onHoldCents, balance.currency)} label="On hold" color={statusColors.warning} />
      </View>

      {!limits.enabled ? (
        <Card color={statusColors.warning} tinted>
          <AppText variant="cardTitle" accessibilityRole="alert">
            Payouts are paused ⏸️
          </AppText>
          <AppText tone="muted">Withdrawals aren't switched on at the moment. Your balance is safe and will be here when they are.</AppText>
        </Card>
      ) : readable.length === 0 ? (
        <EmptyState emoji="🏦" title="Add a payout method first" message="Tell us where to send your money — PayPal, a bank account and more." color={a.color} actionLabel="Add a method" onAction={() => router.push("/money/methods")} />
      ) : tooLow ? (
        <EmptyState
          emoji="🌱"
          title="Not quite enough yet"
          message={`The smallest withdrawal is ${money(limits.minCents, cur)}. You have ${money(balance.availableCents, cur)} available${balance.onHoldCents ? ` and ${money(balance.onHoldCents, cur)} on hold` : ""}.`}
          color={a.color}
        />
      ) : (
        <>
          <FormSection step={1} title="How much? 💸" hint={`Between ${money(limits.minCents, cur)} and ${money(balance.availableCents, cur)}.`} color={a.strong}>
            <TextField
              label={`Amount (${cur.toUpperCase()})`}
              value={amount}
              onChangeText={(v) => {
                setAmount(v.replace(/[^\d.,]/g, ""));
                setServerError(null);
              }}
              keyboardType="decimal-pad"
              placeholder={(limits.minCents / 100).toFixed(2)}
              maxLength={12}
              error={amount.trim() && problem && problem !== "Choose a payout method." ? problem : undefined}
              trailing={
                <Pressable
                  onPress={() => setAmount((balance.availableCents / 100).toFixed(2))}
                  accessibilityRole="button"
                  accessibilityLabel={`Use the full available amount, ${money(balance.availableCents, cur)}`}
                  hitSlop={spacing.sm}
                  style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.xs }}
                >
                  <AppText variant="label" style={{ color: a.text }}>
                    Max
                  </AppText>
                </Pressable>
              }
            />
          </FormSection>

          <FormSection step={2} title="Pay to 🏦" color={a.strong}>
            <View style={{ gap: spacing.sm }} accessibilityRole="radiogroup">
              {q.data.methods.map((m) => (
                <MethodOption key={m.id} m={m} selected={m.id === methodId} onPress={() => setMethodId(m.id)} />
              ))}
            </View>
            <Button title="Manage methods" icon="tune" variant="ghost" size="sm" color={a.text} textColor={a.text} onPress={() => router.push("/money/methods")} />
          </FormSection>

          <Card color={a.second} tinted padding={spacing.lg}>
            <AppText variant="cardTitle">Breakdown 🧾</AppText>
            {[
              ["Withdrawal", money(cents ?? 0, cur)],
              [`Fee (${percentFromBp(limits.feeBasisPoints)})`, `−${money(feeCents, cur)}`],
            ].map(([k, v]) => (
              <View key={k} style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <AppText tone="muted">{k}</AppText>
                <AppText variant="label" style={{ fontVariant: ["tabular-nums"] }}>
                  {v}
                </AppText>
              </View>
            ))}
            <View style={{ flexDirection: "row", justifyContent: "space-between" }} accessible accessibilityLabel={`You receive ${money(Math.max(0, netCents), cur)}`}>
              <AppText variant="label">You receive</AppText>
              <AppText style={{ fontSize: 18, lineHeight: 23, fontWeight: "700", color: a.text, fontVariant: ["tabular-nums"] }}>{money(Math.max(0, netCents), cur)}</AppText>
            </View>
            <AppText variant="caption" tone="muted">
              ⏳ New gifts are held for {limits.holdDays} {limits.holdDays === 1 ? "day" : "days"} before they can be withdrawn. Our team reviews each request and sends it by hand.
            </AppText>
          </Card>

          {serverError ? (
            <AppText variant="caption" tone="danger" align="center" accessibilityRole="alert">
              {serverError}
            </AppText>
          ) : null}
          <GradientButton
            title={cents && !problem ? `Request ${money(netCents, cur)} payout` : "Request payout"}
            icon="send"
            loading={request.isPending}
            loadingTitle="Requesting…"
            disabled={!!problem}
            gradient={[a.strong, a.deep]}
            onPress={() => void submit()}
            accessibilityHint={problem ?? undefined}
          />
        </>
      )}

      <View style={{ gap: spacing.md }}>
        <SectionHeader title="Your requests 📨" />
        {payouts.length ? (
          payouts.map((p) => <PayoutRowItem key={p.id} row={p} onCancel={(r) => void onCancel(r)} cancelling={cancel.isPending && cancel.variables === p.id} />)
        ) : (
          <EmptyState emoji="📭" title="No withdrawals yet" message="Requests you make show here with their status." color={a.color} />
        )}
      </View>
    </Page>
  );
}
