/**
 * Request a withdrawal (places-money.md → Payouts → Request a withdrawal,
 * Cancel a withdrawal request). GET /api/user/payouts · POST /api/user/payouts ·
 * DELETE /api/user/payouts/[id] (optimistic).
 */
import { useEffect, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { router } from "expo-router";
import {
  METHOD_META,
  money,
  moneyShort,
  parseAmountToCents,
  PayoutRowItem,
  percentFromBp,
  splitFee,
  useCancelPayout,
  usePayoutsOverview,
  useRequestPayout,
} from "@/features/money";
import { GoldLabel, TileRow } from "@/features/money/components/CauseKit";
import { METHOD_ICON } from "@/features/money/components/Rows";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { fonts, useStatusColors, useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, Icon, Page, PageSkeleton, toast } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";

function MethodOption({ m, selected, onPress, divider }: { m: PM.PayoutMethod; selected: boolean; onPress: () => void; divider?: boolean }) {
  const tones = useStatusColors();
  const { colors } = useTheme();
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
      style={({ pressed }) => ({ opacity: !m.readable ? 0.55 : pressed ? 0.75 : 1 })}
    >
      <TileRow
        icon={METHOD_ICON[m.type]}
        title={`${m.label ?? t.msg(meta.label)} · ${m.displayHint}`}
        sub={m.readable ? (m.label ? t.msg(meta.label) : m.isDefault ? t("mobile.money.defaultMethod", "Default method") : null) : t("mobile.money.methodUnreadableShort", "Can't be read — remove and add it again")}
        trailing={selected ? <Icon name="check" size={22} color={tones.text.success} /> : <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.border }} />}
        divider={divider}
      />
    </Pressable>
  );
}

export default function WithdrawScreen() {
  const { spacing, colors, scheme } = useTheme();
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

  if (q.isPending) {
    return (
      <Page area="money" title={t("mobile.money.withdrawTitle", "Withdraw")} close>
        <PageSkeleton layout="detail" />
      </Page>
    );
  }
  if (!q.data) {
    return (
      <Page area="money" title={t("mobile.money.withdrawTitle", "Withdraw")} close>
        <ErrorView error={q.error} onRetry={() => void q.refetch()} />
      </Page>
    );
  }

  const { balance, limits, payouts } = q.data;
  const cur = limits.currency || balance.currency;
  const usd = cur.toLowerCase() === "usd";
  const cents = parseAmountToCents(amount);
  const { feeCents, netCents } = splitFee(cents ?? 0, limits.feeBasisPoints);
  const readable = q.data.methods.filter((m) => m.readable);

  // Same checks, same order, same wording as requestPayout() on the server.
  const needMethod = t("mobile.money.chooseMethod", "Choose a payout method.");
  const problem = (() => {
    if (!limits.enabled) return t("mobile.money.payoutsOff", "Payouts aren't switched on at the moment.");
    if (amount.trim() && cents === null) return t("mobile.money.withdrawAmountFormat", "Use digits with up to 2 decimals, like 25.00.");
    if (!cents || cents <= 0) return t("mobile.money.enterAmount", "Enter an amount.");
    if (cents < limits.minCents) return t("mobile.money.withdrawMinAmount", "The smallest withdrawal is {amount}.", { amount: money(limits.minCents, cur) });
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
          toast(t("mobile.money.withdrawRequested", "Withdrawal requested. We'll let you know when it's sent."), "success");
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

  const amountError = amount.trim() && problem && problem !== needMethod ? problem : null;
  const shown = amount || String(Math.round(balance.availableCents / 100));
  // Web/Android inputs don't size to their text: keep the "$" snug against the figure.
  const inputWidth = Math.max(44, Math.ceil(shown.length * 31 + 6));
  const bigText = { fontFamily: fonts.display, fontWeight: "700" as const, fontSize: 60, lineHeight: 70, color: colors.text };

  return (
    <Page area="money" title={t("mobile.money.withdrawTitle", "Withdraw")} close refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      {!limits.enabled ? (
        <Card>
          <AppText variant="cardTitle" accessibilityRole="alert">
            {t("mobile.money.payoutsPaused", "Payouts are paused")}
          </AppText>
          <AppText tone="muted">{t("mobile.money.payoutsPausedMessage", "Withdrawals aren't switched on at the moment. Your balance is safe and will be here when they are.")}</AppText>
          <AppText variant="caption" tone="muted">
            {t("mobile.money.availableNow", "Available now: {amount}", { amount: money(balance.availableCents, balance.currency) })}
          </AppText>
        </Card>
      ) : readable.length === 0 ? (
        <EmptyState
          emoji="🏦"
          title={t("mobile.money.addMethodFirst", "Add a payout method first")}
          message={t("mobile.money.addMethodFirstMessage", "Tell us where to send your money — PayPal, a bank account and more.")}
          actionLabel={t("mobile.money.addMethod", "Add a method")}
          onAction={() => router.push("/money/methods")}
        />
      ) : tooLow ? (
        <EmptyState
          emoji="💳"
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
        />
      ) : (
        <>
          {/* Big centred amount, like the design's "$600". */}
          <View style={{ alignItems: "center", gap: spacing.xs }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", maxWidth: "100%" }}>
              {usd ? <AppText style={bigText}>$</AppText> : null}
              <TextInput
                value={amount}
                onChangeText={(v) => {
                  setAmount(v.replace(/[^\d.,]/g, ""));
                  setServerError(null);
                }}
                keyboardType="decimal-pad"
                placeholder={String(Math.round(balance.availableCents / 100))}
                placeholderTextColor={colors.textSubtle}
                maxLength={12}
                accessibilityLabel={t("mobile.money.amountLabel", "Amount ({currency})", { currency: cur.toUpperCase() })}
                accessibilityHint={amountError ?? undefined}
                style={[bigText, { width: inputWidth, maxWidth: 260, padding: 0, textAlign: usd ? "left" : "center", outlineStyle: "none" } as object]}
              />
              {usd ? null : <AppText style={[bigText, { fontSize: 22, lineHeight: 30, marginLeft: 6 }]}>{cur.toUpperCase()}</AppText>}
            </View>
            <AppText tone="muted" align="center" style={{ fontSize: 14, lineHeight: 20 }}>
              {t("mobile.money.amountRange", "Between {min} and {max}.", { min: moneyShort(limits.minCents, cur), max: money(balance.availableCents, cur) }).replace(/\.$/, "")}
            </AppText>
            <Pressable
              onPress={() => setAmount((balance.availableCents / 100).toFixed(2))}
              accessibilityRole="button"
              accessibilityLabel={t("mobile.money.useMaxA11y", "Use the full available amount, {amount}", { amount: money(balance.availableCents, cur) })}
              hitSlop={spacing.sm}
              style={{ minHeight: 32, justifyContent: "center" }}
            >
              <AppText variant="label" style={{ color: scheme === "dark" ? "#E9C67A" : colors.accentInk }}>
                {t("mobile.money.useAll", "Withdraw it all")}
              </AppText>
            </Pressable>
            {amountError ? (
              <AppText variant="caption" tone="danger" align="center" accessibilityRole="alert">
                {amountError}
              </AppText>
            ) : null}
          </View>

          <Card padding={spacing.xs} style={{ paddingHorizontal: spacing.lg, gap: 0 }}>
            <View accessibilityRole="radiogroup" accessibilityLabel={t("mobile.money.payTo", "Pay to")}>
              {q.data.methods.map((m, i) => (
                <MethodOption key={m.id} m={m} selected={m.id === methodId} onPress={() => setMethodId(m.id)} divider={i < q.data.methods.length - 1} />
              ))}
            </View>
          </Card>

          <View style={{ gap: spacing.xs }}>
            <AppText tone="muted" align="center" style={{ fontSize: 13.5, lineHeight: 19 }} accessibilityLabel={t("mobile.money.youReceiveA11y", "You receive {amount}", { amount: money(Math.max(0, netCents), cur) })}>
              {t("mobile.money.feeLine", "Fee {fee} ({percent}) · you receive {net}", {
                fee: money(feeCents, cur),
                percent: percentFromBp(limits.feeBasisPoints),
                net: money(Math.max(0, netCents), cur),
              })}
            </AppText>
            <AppText variant="caption" tone="muted" align="center">
              {t.plural("mobile.money.holdNote", limits.holdDays, {
                one: "New gifts are held for {count} day before they can be withdrawn. Our team reviews each request and sends it by hand.",
                other: "New gifts are held for {count} days before they can be withdrawn. Our team reviews each request and sends it by hand.",
              })}
            </AppText>
          </View>

          {serverError ? (
            <AppText variant="caption" tone="danger" align="center" accessibilityRole="alert">
              {serverError}
            </AppText>
          ) : null}
          <Button
            title={cents && !problem ? t("mobile.money.withdrawAmount", "Withdraw {amount}", { amount: moneyShort(cents, cur) }) : t("mobile.money.withdrawTitle", "Withdraw")}
            loading={request.isPending}
            disabled={!!problem}
            onPress={() => void submit()}
            accessibilityHint={problem ?? undefined}
          />
          <Button title={t("mobile.money.manageMethods", "Manage methods")} icon="tune" variant="ghost" size="sm" onPress={() => router.push("/money/methods")} />
        </>
      )}

      <View style={{ gap: spacing.xs }}>
        <GoldLabel>{t("mobile.money.yourRequests", "Your requests")}</GoldLabel>
        {payouts.length ? (
          payouts.map((p, i) => (
            <PayoutRowItem key={p.id} row={p} onCancel={(r) => void onCancel(r)} cancelling={cancel.isPending && cancel.variables === p.id} divider={i < payouts.length - 1} />
          ))
        ) : (
          <AppText tone="muted" style={{ fontSize: 14, lineHeight: 20, paddingVertical: spacing.sm }}>
            {t("mobile.money.noWithdrawalsMessage", "Requests you make show here with their status.")}
          </AppText>
        )}
      </View>
    </Page>
  );
}
