/**
 * Payout methods (places-money.md → Payouts → Payout methods).
 * GET /api/user/payouts/methods (list) · GET /api/user/payouts (allowed types) ·
 * POST (add) · PATCH { isDefault: true } (optimistic) · DELETE (confirm).
 * Details are write-only: the server returns only a masked hint.
 */
import { useState } from "react";
import { View } from "react-native";
import { MethodForm, METHOD_META, usePayoutMethods, usePayoutsOverview, useRemovePayoutMethod, useSetDefaultMethod } from "@/features/money";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, LoadingView, Page, SectionHeader, StatusPill } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";

const MAX_METHODS = 5;

function MethodCard({ m, onDefault, onRemove, removing }: { m: PM.PayoutMethod; onDefault: () => void; onRemove: () => void; removing: boolean }) {
  const a = useArea("money");
  const { spacing, radius } = useTheme();
  const t = useT();
  const meta = METHOD_META[m.type];
  const name = m.label ?? m.typeLabel;
  const a11yVars = { name, type: m.typeLabel, hint: m.displayHint };
  return (
    <Card color={m.readable ? undefined : statusColors.danger} tinted={!m.readable}>
      <View
        style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}
        accessible
        accessibilityLabel={
          m.isDefault
            ? t("mobile.money.methodCardDefaultA11y", "{name}, {type}, {hint}, default method", a11yVars)
            : t("mobile.money.methodCardA11y", "{name}, {type}, {hint}", a11yVars)
        }
      >
        <View style={{ width: 44, height: 44, borderRadius: radius.pill, backgroundColor: alpha(a.color, "1F"), alignItems: "center", justifyContent: "center" }}>
          <AppText style={{ fontSize: 22, lineHeight: 28 }}>{meta.emoji}</AppText>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="cardTitle" numberOfLines={1}>
            {m.label ?? m.typeLabel}
          </AppText>
          <AppText variant="caption" tone="muted" numberOfLines={1}>
            {m.displayHint}
          </AppText>
        </View>
        {m.isDefault ? <StatusPill label={t("mobile.money.default", "Default")} color={a.text} /> : null}
      </View>
      {!m.readable ? (
        <AppText variant="caption" tone="danger" accessibilityRole="alert">
          {t("mobile.money.methodUnreadable", "⚠️ We can't read these details any more. Remove this method and add it again before using it.")}
        </AppText>
      ) : null}
      <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: spacing.sm, flexWrap: "wrap" }}>
        {!m.isDefault && m.readable ? (
          <Button
            title={t("mobile.money.makeDefault", "Make default")}
            icon="star-outline"
            variant="tonal"
            size="sm"
            color={a.color}
            textColor={a.text}
            onPress={onDefault}
            accessibilityLabel={t("mobile.money.makeDefaultA11y", "Make {name} your default method", { name })}
          />
        ) : null}
        <Button
          title={t("mobile.money.remove", "Remove")}
          icon="delete-outline"
          variant="danger"
          size="sm"
          loading={removing}
          onPress={onRemove}
          accessibilityLabel={t("mobile.money.removeA11y", "Remove {name}", { name })}
        />
      </View>
    </Card>
  );
}

export default function PayoutMethodsScreen() {
  const a = useArea("money");
  const { spacing } = useTheme();
  const t = useT();
  const list = usePayoutMethods();
  const overview = usePayoutsOverview();
  const setDefault = useSetDefaultMethod();
  const remove = useRemovePayoutMethod();
  const [adding, setAdding] = useState(false);

  const refresh = () => {
    void list.refetch();
    void overview.refetch();
  };

  if (list.isPending) return <LoadingView />;
  if (!list.data) {
    return (
      <Page area="money" title={t("mobile.money.methodsTitle", "Payout methods 🏦")} back>
        <ErrorView error={list.error} onRetry={refresh} />
      </Page>
    );
  }

  const methods = list.data;
  const allowed = overview.data?.limits.allowedMethods ?? [];
  const full = methods.length >= MAX_METHODS;

  const onRemove = async (m: PM.PayoutMethod) => {
    const ok = await confirmAction({
      title: t("mobile.money.removeConfirmTitle", "Remove {name}?", { name: m.label ?? m.typeLabel }),
      message:
        m.isDefault && methods.length > 1
          ? t("mobile.money.removeConfirmDefault", "{hint}\n\nPast payouts keep their record. Your newest other method becomes the default.", { hint: m.displayHint })
          : t("mobile.money.removeConfirmMessage", "{hint}\n\nPast payouts keep their record.", { hint: m.displayHint }),
      confirmText: t("mobile.money.remove", "Remove"),
      destructive: true,
    });
    if (ok) remove.mutate(m.id);
  };

  return (
    <Page
      area="money"
      title={t("mobile.money.methodsTitle", "Payout methods 🏦")}
      subtitle={t("mobile.money.methodsSubtitle", "Where we send your withdrawals.")}
      back
      refreshing={list.isRefetching || overview.isRefetching}
      onRefresh={refresh}
      action={!adding && !full && allowed.length ? { label: t("mobile.money.add", "Add"), icon: "add", onPress: () => setAdding(true) } : undefined}
    >
      {adding ? (
        <View style={{ gap: spacing.sm }}>
          <MethodForm allowed={allowed} onDone={() => setAdding(false)} />
          <Button title={t("mobile.common.cancel", "Cancel")} variant="ghost" color={a.text} textColor={a.text} onPress={() => setAdding(false)} />
        </View>
      ) : null}

      <View style={{ gap: spacing.md }}>
        <SectionHeader title={t("mobile.money.savedCount", "Saved · {count}/{max}", { count: t.number(methods.length), max: t.number(MAX_METHODS) })} />
        {methods.length ? (
          methods.map((m) => (
            <MethodCard key={m.id} m={m} onDefault={() => setDefault.mutate(m.id)} onRemove={() => void onRemove(m)} removing={remove.isPending && remove.variables === m.id} />
          ))
        ) : !adding ? (
          <EmptyState
            emoji="🏦"
            title={t("mobile.money.noMethods", "No payout methods yet")}
            message={t("mobile.money.noMethodsMessage", "Add PayPal, a bank account or another way to get paid. Your first one becomes the default.")}
            color={a.color}
            actionLabel={allowed.length ? t("mobile.money.addMethod", "Add a method") : undefined}
            onAction={allowed.length ? () => setAdding(true) : undefined}
          />
        ) : null}
        {full ? (
          <AppText variant="caption" tone="muted" align="center">
            {t("mobile.money.methodsFull", "You can save up to five payout methods. Remove one to add another.")}
          </AppText>
        ) : null}
        {overview.data && !allowed.length ? (
          <AppText variant="caption" tone="muted" align="center">
            {t("mobile.money.noMethodTypes", "No payout method types are accepted at the moment.")}
          </AppText>
        ) : null}
        <AppText variant="caption" tone="muted" align="center">
          {t("mobile.money.methodsSecurityNote", "🔒 Details are encrypted and never shown in full. To change them, remove the method and add it again.")}
        </AppText>
      </View>
    </Page>
  );
}
