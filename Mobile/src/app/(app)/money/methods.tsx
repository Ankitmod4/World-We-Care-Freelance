/**
 * Payout methods (places-money.md → Payouts → Payout methods).
 * GET /api/user/payouts/methods (list) · GET /api/user/payouts (allowed types) ·
 * POST (add) · PATCH { isDefault: true } (optimistic) · DELETE (confirm).
 * Details are write-only: the server returns only a masked hint.
 */
import { useState } from "react";
import { Pressable, View } from "react-native";
import { MethodForm, METHOD_META, usePayoutMethods, usePayoutsOverview, useRemovePayoutMethod, useSetDefaultMethod } from "@/features/money";
import { TileRow } from "@/features/money/components/CauseKit";
import { dayMonth, METHOD_ICON } from "@/features/money/components/Rows";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useStatusColors, useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, Icon, Page, PageSkeleton, StatusPill } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";

const MAX_METHODS = 5;

/** One method inside the list card. Tapping it opens "Make default" / "Remove". */
function MethodRow({ m, open, onToggle, onDefault, onRemove, removing, divider }: { m: PM.PayoutMethod; open: boolean; onToggle: () => void; onDefault: () => void; onRemove: () => void; removing: boolean; divider: boolean }) {
  const { colors, spacing, scheme } = useTheme();
  const tones = useStatusColors();
  const t = useT();
  const meta = METHOD_META[m.type];
  const name = m.label ?? m.typeLabel;
  const a11yVars = { name, type: m.typeLabel, hint: m.displayHint };
  const sub = [m.label ? t.msg(meta.label) : null, t("mobile.money.addedOn", "added {date}", { date: dayMonth(m.createdAt) })].filter(Boolean).join(" · ");
  return (
    <View style={{ borderBottomWidth: divider ? 1 : 0, borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border, paddingBottom: open ? spacing.md : 0 }}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={
          m.isDefault
            ? t("mobile.money.methodCardDefaultA11y", "{name}, {type}, {hint}, default method", a11yVars)
            : t("mobile.money.methodCardA11y", "{name}, {type}, {hint}", a11yVars)
        }
        accessibilityHint={t("mobile.money.methodRowHint", "Shows options for this method")}
        style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}
      >
        <TileRow
          icon={METHOD_ICON[m.type]}
          title={`${m.label ?? t.msg(meta.label)} · ${m.displayHint}`}
          sub={sub}
          trailing={
            m.isDefault ? (
              <StatusPill label={t("mobile.money.default", "Default")} color={tones.fill.success} />
            ) : (
              <Icon name={open ? "expand-less" : "chevron-right"} size={18} color={colors.textMuted} />
            )
          }
        />
      </Pressable>
      {!m.readable ? (
        <AppText variant="caption" tone="danger" accessibilityRole="alert" style={{ paddingBottom: spacing.sm }}>
          {t("mobile.money.methodUnreadable", "We can't read these details any more. Remove this method and add it again before using it.")}
        </AppText>
      ) : null}
      {open ? (
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          {!m.isDefault && m.readable ? (
            <Button
              title={t("mobile.money.makeDefault", "Make default")}
              icon="star-outline"
              variant="secondary"
              size="sm"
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
      ) : null}
    </View>
  );
}

export default function PayoutMethodsScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const list = usePayoutMethods();
  const overview = usePayoutsOverview();
  const setDefault = useSetDefaultMethod();
  const remove = useRemovePayoutMethod();
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const refresh = () => {
    void list.refetch();
    void overview.refetch();
  };

  if (list.isPending) {
    return (
      <Page area="money" title={t("mobile.money.methodsTitle", "Payout methods")} back>
        <PageSkeleton layout="detail" />
      </Page>
    );
  }
  if (!list.data) {
    return (
      <Page area="money" title={t("mobile.money.methodsTitle", "Payout methods")} back>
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
      title={t("mobile.money.methodsTitle", "Payout methods")}
      back
      refreshing={list.isRefetching || overview.isRefetching}
      onRefresh={refresh}
      action={!adding && !full && allowed.length ? { label: t("mobile.money.add", "Add"), icon: "add", onPress: () => setAdding(true) } : undefined}
    >
      <AppText tone="muted" style={{ marginTop: -spacing.xs, fontSize: 14.5, lineHeight: 21 }}>
        {t("mobile.money.methodsIntro", "Where your campaign money is sent. We only ever show the last four digits.")}
      </AppText>

      {adding ? (
        <View style={{ gap: spacing.sm }}>
          <MethodForm allowed={allowed} onDone={() => setAdding(false)} />
          <Button title={t("mobile.common.cancel", "Cancel")} variant="ghost" onPress={() => setAdding(false)} />
        </View>
      ) : null}

      {methods.length ? (
        <Card padding={spacing.xs} style={{ paddingHorizontal: spacing.lg, gap: 0 }}>
          {methods.map((m, i) => (
            <MethodRow
              key={m.id}
              m={m}
              open={openId === m.id}
              onToggle={() => setOpenId((cur) => (cur === m.id ? null : m.id))}
              onDefault={() => {
                setDefault.mutate(m.id);
                setOpenId(null);
              }}
              onRemove={() => void onRemove(m)}
              removing={remove.isPending && remove.variables === m.id}
              divider={i < methods.length - 1}
            />
          ))}
        </Card>
      ) : !adding ? (
        <EmptyState
          emoji="🏦"
          title={t("mobile.money.noMethods", "No payout methods yet")}
          message={t("mobile.money.noMethodsMessage", "Add PayPal, a bank account or another way to get paid. Your first one becomes the default.")}
          actionLabel={allowed.length ? t("mobile.money.addMethod", "Add a method") : undefined}
          onAction={allowed.length ? () => setAdding(true) : undefined}
        />
      ) : null}

      <View style={{ gap: spacing.sm }}>
        {methods.length ? (
          <AppText variant="caption" tone="muted" align="center">
            {t("mobile.money.savedCount", "Saved · {count}/{max}", { count: t.number(methods.length), max: t.number(MAX_METHODS) })}
          </AppText>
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
          {t("mobile.money.methodsSecurityNote", "Details are encrypted and never shown in full. To change them, remove the method and add it again.")}
        </AppText>
      </View>
    </Page>
  );
}
