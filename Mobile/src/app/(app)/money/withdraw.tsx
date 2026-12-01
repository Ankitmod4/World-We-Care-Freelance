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
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, FormSection, GradientButton, Icon, LoadingView, Page, SectionHeader, StatTile, TextField, toast } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";

function MethodOption({ m, selected, onPress }: { m: PM.PayoutMethod; selected: boolean; onPress: () => void }) {
  const a = useArea("money");
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const meta = METHOD_META[m.type];
  const a11yParts = [
    t("mobile.money.methodOptionA11y", "{name}, {hint}", { name: m.label ?? m.typeLabel, hint: m.displayHint }),
    m.isDefault ? t("mobile.money.methodOptionDefaultA11y", "default") : null,
    m.readable ? null : t("mobile.money.methodOptionUnreadableA11y", "can't be read — re-add it"),
  ];
  return (
    <Pressable
      onPress={onPress}
      disabled={!m.readable}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled: !m.readable }}
      accessibilityLabel={a11yParts.filter(Boolean).join(", ")}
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
          {m.isDefault ? t("mobile.money.defaultSuffix", " · Default") : ""}
        </AppText>
        <AppText variant="caption" tone={m.readable ? "muted" : "danger"} numberOfLines={1}>
          {m.readable ? m.displayHint : t("mobile.money.methodUnreadableShort", "Can't be read — remove and add it again")}
        </AppText>
      </View>
      <Icon name={selected ? "radio-button-checked" : "radio-button-unchecked"} size={22} color={selected ? a.strong : colors.textMuted} />
    </Pressable>
  );
}

export default function WithdrawScreen() {
  const a = useArea("money");
  const { spacing } = useTheme();
  const t = useT();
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
      <Page area="money" title={t("mobile.money.withdrawTitle", "Withdraw 💸")} back>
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
  const needMethod = t("mobile.money.chooseMethod", "Choose a payout method.");
  const problem = (() => {
    if (!limits.enabled) return t("mobile.money.payoutsOff", "Payouts aren't switched on at the moment.");
    if (amount.trim() && cents === null) return t("mobile.money.withdrawAmountFormat", "Use digits with up to 2 decimals, like 25.00.");
    if (!cents || cents <= 0) return t("mobile.money.enterAmount", "Enter an amount.");
    if (cents < limits.minCents) return t("mobile.money.withdrawMin", "The smallest withdrawal is {amount}.", { amount: money(limits.minCents, cur) });
    if (!methodId) return needMethod;
    if (netCents <= 0) return t("mobile.money.feeConsumesAll", "That amount is entirely consumed by the fee.");
    if (cents > balance.availableCents) return t("mobile.money.withdrawMax", "You can withdraw up to {amount} right now.", { amount: money(balance.availableCents, cur) });
    return null;
  })();
  const tooLow = balance.availableCents < limits.minCents;

  const submit = async () => {
    if (problem || !cents || !methodId) return;
    const method = q.data.methods.find((m) => m.id === methodId);
    const ok = await confirmAction({
      title: t("mobile.money.withdrawConfirmTitle", "Withdraw {amount}?", { amount: money(cents, cur) }),
      message: t(
        "mobile.money.withdrawConfirmMessage",
        "Fee {fee} ({percent}). You'll receive {net} to {method} ({hint}). Our team sends payouts by hand, usually within a few working days.",
        {
          fee: money(feeCents, cur),
          percent: percentFromBp(limits.feeBasisPoints),
          net: money(netCents, cur),
          method: method?.label ?? method?.typeLabel ?? t("mobile.money.yourMethod", "your method"),
          hint: method?.displayHint ?? "",
        },
      ),
      confirmText: t("mobile.money.requestPayout", "Request payout"),
    });
    if (!ok) return;
    setServerError(null);
    request.mutate(
      { amountCents: Math.trunc(cents), methodId },
      {
        onSuccess: () => {
          setAmount("");
          toast(t("mobile.money.withdrawRequested", "Withdrawal requested 💚 We'll let you know when it's sent."), "success");
        },
        onError: (err) => setServerError(errorMessage(err)),
      },
    );
  };

  const onCancel = async (row: PM.Payout) => {
    const ok = await confirmAction({
      title: t("mobile.money.cancelConfirmTitle", "Cancel this request?"),
      message: t("mobile.money.cancelConfirmMessage", "{amount} goes back to your available balance.", { amount: money(row.amountCents, row.currency) }),
      confirmText: t("mobile.money.cancelRequest", "Cancel request"),
      cancelText: t("mobile.money.keepIt", "Keep it"),
      destructive: true,
    });
    if (ok) cancel.mutate(row.id);
  };

  return (
    <Page
      area="money"
      title={t("mobile.money.withdrawTitle", "Withdraw 💸")}
      subtitle={t("mobile.money.withdrawSubtitle", "Move donations you've received to your own account.")}
      back
      refreshing={q.isRefetching}
      onRefresh={() => void q.refetch()}
    >
      <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
        <StatTile emoji="💚" value={money(balance.availableCents, balance.currency)} label={t("mobile.money.available", "Available")} color={a.color} />
        <StatTile emoji="⏳" value={money(balance.onHoldCents, balance.currency)} label={t("mobile.money.onHold", "On hold")} color={statusColors.warning} />
      </View>

      {!limits.enabled ? (
        <Card color={statusColors.warning} tinted>
          <AppText variant="cardTitle" accessibilityRole="alert">
            {t("mobile.money.payoutsPaused", "Payouts are paused ⏸️")}
          </AppText>
          <AppText tone="muted">{t("mobile.money.payoutsPausedMessage", "Withdrawals aren't switched on at the moment. Your balance is safe and will be here when they are.")}</AppText>
        </Card>
      ) : readable.length === 0 ? (
        <EmptyState
          emoji="🏦"
          title={t("mobile.money.addMethodFirst", "Add a payout method first")}
          message={t("mobile.money.addMethodFirstMessage", "Tell us where to send your money — PayPal, a bank account and more.")}
          color={a.color}
          actionLabel={t("mobile.money.addMethod", "Add a method")}
          onAction={() => router.push("/money/methods")}
        />
      ) : tooLow ? (
        <EmptyState
          emoji="🌱"
          title={t("mobile.money.notEnough", "Not quite enough yet")}
          message={
            balance.onHoldCents
              ? t("mobile.money.notEnoughOnHold", "The smallest withdrawal is {min}. You have {available} available and {onHold} on hold.", {
                  min: money(limits.minCents, cur),
                  available: money(balance.availableCents, cur),
                  onHold: money(balance.onHoldCents, cur),
                })
              : t("mobile.money.notEnoughMessage", "The smallest withdrawal is {min}. You have {available} available.", {
                  min: money(limits.minCents, cur),
                  available: money(balance.availableCents, cur),
                })
          }
          color={a.color}
        />
      ) : (
        <>
          <FormSection
            step={1}
            title={t("mobile.money.howMuch", "How much? 💸")}
            hint={t("mobile.money.amountRange", "Between {min} and {max}.", { min: money(limits.minCents, cur), max: money(balance.availableCents, cur) })}
            color={a.strong}
          >
            <TextField
              label={t("mobile.money.amountLabel", "Amount ({currency})", { currency: cur.toUpperCase() })}
              value={amount}
              onChangeText={(v) => {
                setAmount(v.replace(/[^\d.,]/g, ""));
                setServerError(null);
              }}
              keyboardType="decimal-pad"
              placeholder={(limits.minCents / 100).toFixed(2)}
              maxLength={12}
              error={amount.trim() && problem && problem !== needMethod ? problem : undefined}
              trailing={
                <Pressable
                  onPress={() => setAmount((balance.availableCents / 100).toFixed(2))}
                  accessibilityRole="button"
                  accessibilityLabel={t("mobile.money.useMaxA11y", "Use the full available amount, {amount}", { amount: money(balance.availableCents, cur) })}
                  hitSlop={spacing.sm}
                  style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.xs }}
                >
                  <AppText variant="label" style={{ color: a.text }}>
                    {t("mobile.money.max", "Max")}
                  </AppText>
                </Pressable>
              }
            />
          </FormSection>

          <FormSection step={2} title={t("mobile.money.payTo", "Pay to 🏦")} color={a.strong}>
            <View style={{ gap: spacing.sm }} accessibilityRole="radiogroup">
              {q.data.methods.map((m) => (
                <MethodOption key={m.id} m={m} selected={m.id === methodId} onPress={() => setMethodId(m.id)} />
              ))}
            </View>
            <Button title={t("mobile.money.manageMethods", "Manage methods")} icon="tune" variant="ghost" size="sm" color={a.text} textColor={a.text} onPress={() => router.push("/money/methods")} />
          </FormSection>

          <Card color={a.second} tinted padding={spacing.lg}>
            <AppText variant="cardTitle">{t("mobile.money.breakdown", "Breakdown 🧾")}</AppText>
            {[
              [t("mobile.money.withdrawal", "Withdrawal"), money(cents ?? 0, cur)],
              [t("mobile.money.feeWithPercent", "Fee ({percent})", { percent: percentFromBp(limits.feeBasisPoints) }), `−${money(feeCents, cur)}`],
            ].map(([k, v]) => (
              <View key={k} style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <AppText tone="muted">{k}</AppText>
                <AppText variant="label" style={{ fontVariant: ["tabular-nums"] }}>
                  {v}
                </AppText>
              </View>
            ))}
            <View style={{ flexDirection: "row", justifyContent: "space-between" }} accessible accessibilityLabel={t("mobile.money.youReceiveA11y", "You receive {amount}", { amount: money(Math.max(0, netCents), cur) })}>
              <AppText variant="label">{t("mobile.money.youReceiveLabel", "You receive")}</AppText>
              <AppText style={{ fontSize: 18, lineHeight: 23, fontWeight: "700", color: a.text, fontVariant: ["tabular-nums"] }}>{money(Math.max(0, netCents), cur)}</AppText>
            </View>
            <AppText variant="caption" tone="muted">
              {t.plural("mobile.money.holdNote", limits.holdDays, {
                one: "⏳ New gifts are held for {count} day before they can be withdrawn. Our team reviews each request and sends it by hand.",
                other: "⏳ New gifts are held for {count} days before they can be withdrawn. Our team reviews each request and sends it by hand.",
              })}
            </AppText>
          </Card>

          {serverError ? (
            <AppText variant="caption" tone="danger" align="center" accessibilityRole="alert">
              {serverError}
            </AppText>
          ) : null}
          <GradientButton
            title={cents && !problem ? t("mobile.money.requestAmountPayout", "Request {amount} payout", { amount: money(netCents, cur) }) : t("mobile.money.requestPayout", "Request payout")}
            icon="send"
            loading={request.isPending}
            loadingTitle={t("mobile.money.requesting", "Requesting…")}
            disabled={!!problem}
            gradient={[a.strong, a.deep]}
            onPress={() => void submit()}
            accessibilityHint={problem ?? undefined}
          />
        </>
      )}

      <View style={{ gap: spacing.md }}>
        <SectionHeader title={t("mobile.money.yourRequests", "Your requests 📨")} />
        {payouts.length ? (
          payouts.map((p) => <PayoutRowItem key={p.id} row={p} onCancel={(r) => void onCancel(r)} cancelling={cancel.isPending && cancel.variables === p.id} />)
        ) : (
          <EmptyState
            emoji="📭"
            title={t("mobile.money.noWithdrawals", "No withdrawals yet")}
            message={t("mobile.money.noWithdrawalsMessage", "Requests you make show here with their status.")}
            color={a.color}
          />
        )}
      </View>
    </Page>
  );
}
