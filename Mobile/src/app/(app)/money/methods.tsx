/**
 * Payout methods (places-money.md → Payouts → Payout methods).
 * GET /api/user/payouts/methods (list) · GET /api/user/payouts (allowed types) ·
 * POST (add) · PATCH { isDefault: true } (optimistic) · DELETE (confirm).
 * Details are write-only: the server returns only a masked hint.
 */
import { useState } from "react";
import { View } from "react-native";
import { MethodForm, METHOD_META, usePayoutMethods, usePayoutsOverview, useRemovePayoutMethod, useSetDefaultMethod } from "@/features/money";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, LoadingView, Page, SectionHeader, StatusPill } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";

const MAX_METHODS = 5;

function MethodCard({ m, onDefault, onRemove, removing }: { m: PM.PayoutMethod; onDefault: () => void; onRemove: () => void; removing: boolean }) {
  const a = useArea("money");
  const { spacing, radius } = useTheme();
  const meta = METHOD_META[m.type];
  return (
    <Card color={m.readable ? undefined : statusColors.danger} tinted={!m.readable}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }} accessible accessibilityLabel={`${m.label ?? m.typeLabel}, ${m.typeLabel}, ${m.displayHint}${m.isDefault ? ", default method" : ""}`}>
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
        {m.isDefault ? <StatusPill label="Default" color={a.text} /> : null}
      </View>
      {!m.readable ? (
        <AppText variant="caption" tone="danger" accessibilityRole="alert">
          ⚠️ We can't read these details any more. Remove this method and add it again before using it.
        </AppText>
      ) : null}
      <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: spacing.sm, flexWrap: "wrap" }}>
        {!m.isDefault && m.readable ? (
          <Button title="Make default" icon="star-outline" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={onDefault} accessibilityLabel={`Make ${m.label ?? m.typeLabel} your default method`} />
        ) : null}
        <Button title="Remove" icon="delete-outline" variant="danger" size="sm" loading={removing} onPress={onRemove} accessibilityLabel={`Remove ${m.label ?? m.typeLabel}`} />
      </View>
    </Card>
  );
}

export default function PayoutMethodsScreen() {
  const a = useArea("money");
  const { spacing } = useTheme();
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
      <Page area="money" title="Payout methods 🏦" back>
        <ErrorView error={list.error} onRetry={refresh} />
      </Page>
    );
  }

  const methods = list.data;
  const allowed = overview.data?.limits.allowedMethods ?? [];
  const full = methods.length >= MAX_METHODS;

  const onRemove = async (m: PM.PayoutMethod) => {
    const ok = await confirmAction({
      title: `Remove ${m.label ?? m.typeLabel}?`,
      message: `${m.displayHint}\n\nPast payouts keep their record. ${m.isDefault && methods.length > 1 ? "Your newest other method becomes the default." : ""}`.trim(),
      confirmText: "Remove",
      destructive: true,
    });
    if (ok) remove.mutate(m.id);
  };

  return (
    <Page
      area="money"
      title="Payout methods 🏦"
      subtitle="Where we send your withdrawals."
      back
      refreshing={list.isRefetching || overview.isRefetching}
      onRefresh={refresh}
      action={!adding && !full && allowed.length ? { label: "Add", icon: "add", onPress: () => setAdding(true) } : undefined}
    >
      {adding ? (
        <View style={{ gap: spacing.sm }}>
          <MethodForm allowed={allowed} onDone={() => setAdding(false)} />
          <Button title="Cancel" variant="ghost" color={a.text} textColor={a.text} onPress={() => setAdding(false)} />
        </View>
      ) : null}

      <View style={{ gap: spacing.md }}>
        <SectionHeader title={`Saved · ${methods.length}/${MAX_METHODS}`} />
        {methods.length ? (
          methods.map((m) => (
            <MethodCard key={m.id} m={m} onDefault={() => setDefault.mutate(m.id)} onRemove={() => void onRemove(m)} removing={remove.isPending && remove.variables === m.id} />
          ))
        ) : !adding ? (
          <EmptyState
            emoji="🏦"
            title="No payout methods yet"
            message="Add PayPal, a bank account or another way to get paid. Your first one becomes the default."
            color={a.color}
            actionLabel={allowed.length ? "Add a method" : undefined}
            onAction={allowed.length ? () => setAdding(true) : undefined}
          />
        ) : null}
        {full ? (
          <AppText variant="caption" tone="muted" align="center">
            You can save up to five payout methods. Remove one to add another.
          </AppText>
        ) : null}
        {overview.data && !allowed.length ? (
          <AppText variant="caption" tone="muted" align="center">
            No payout method types are accepted at the moment.
          </AppText>
        ) : null}
        <AppText variant="caption" tone="muted" align="center">
          🔒 Details are encrypted and never shown in full. To change them, remove the method and add it again.
        </AppText>
      </View>
    </Page>
  );
}
