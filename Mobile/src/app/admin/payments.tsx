import { useEffect, useState } from "react";
import { View } from "react-native";
import { adminKey, formatMoney, moneyAdmin, useAdminCan, useAdminMutation, useAdminQuery } from "@/features/admin";
import { msg, useT, type Msg } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, Checkbox, Chip, EmptyState, ErrorView, FormSection, GradientButton, Icon, LoadingView, Page, SegmentedControl, StatusPill, StickyBar, TextField } from "@/ui";
import type { AdminCore } from "@/types/api-types";

interface Form {
  enabled: boolean;
  mode: "test" | "live";
  publishableKey: string;
  secretKey: string;
  webhookSecret: string;
  creditRecipient: "net" | "gross";
  minDonation: string;
  maxDonation: string;
  payoutFeePercent: string;
  coursePercent: string;
  donationPercent: string;
  payoutMin: string;
  payoutHoldDays: string;
  payoutMethods: string[];
}

// PayPal and Wise are brand names (not translated).
const METHODS: readonly { value: AdminCore.AdminPayoutMethodType; label: Msg | string }[] = [
  { value: "PAYPAL", label: "PayPal" },
  { value: "BANK", label: msg("mobile.admin.payments.methodBank", "Bank transfer") },
  { value: "WISE", label: "Wise" },
  { value: "CHECK", label: msg("mobile.admin.payments.methodCheque", "Posted cheque") },
];

const toCents = (s: string) => Math.round(Number(s) * 100);
const fromCents = (c: number) => (c / 100).toFixed(2);

export default function PaymentSettings() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("progress");
  const key = adminKey("payment-settings");
  // Viewing: owners & admins (requireMoneyAdmin). Saving and testing: owners only.
  const canView = useAdminCan("money");
  const canEdit = useAdminCan("paymentCredentials");
  const q = useAdminQuery(key, moneyAdmin.paymentSettings, canView);
  const s = q.data?.settings;
  const [f, setF] = useState<Form | null>(null);
  const [base, setBase] = useState("");

  useEffect(() => {
    if (!s) return;
    const loaded: Form = {
      enabled: s.enabled,
      mode: s.mode,
      publishableKey: s.publishableKey,
      secretKey: "",
      webhookSecret: "",
      creditRecipient: s.creditRecipient,
      minDonation: fromCents(s.minDonationCents),
      maxDonation: fromCents(s.maxDonationCents),
      payoutFeePercent: String(s.payoutFeeBasisPoints / 100),
      coursePercent: String((s.courseFeeBasisPoints ?? 0) / 100),
      donationPercent: String((s.donationFeeBasisPoints ?? 0) / 100),
      payoutMin: fromCents(s.payoutMinCents),
      payoutHoldDays: String(s.payoutHoldDays),
      payoutMethods: s.payoutMethods,
    };
    setF(loaded);
    setBase(JSON.stringify(loaded));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.dataUpdatedAt]);

  const save = useAdminMutation(moneyAdmin.savePaymentSettings, { success: t("mobile.admin.payments.saved", "Payment settings saved"), invalidate: [key] });
  const test = useAdminMutation(moneyAdmin.testStripe, { invalidate: [] });

  if (!canView) {
    return (
      <Page area="progress" title={t("mobile.admin.payments.title", "Payments")} back>
        <EmptyState emoji="🔒" title={t("mobile.admin.payments.noAccessTitle", "Not part of your role")} message={t("mobile.admin.payments.noAccessMessage", "Ask a Super Admin for a role with money access.")} color={a.color} />
      </Page>
    );
  }
  if (q.isPending) return <LoadingView />;
  if (!s || !f) return <ErrorView error={q.error} onRetry={() => q.refetch()} />;

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF({ ...f, [k]: v });
  const dirty = JSON.stringify(f) !== base;
  const fee = Number(f.payoutFeePercent);
  const blocker =
    !(toCents(f.minDonation) >= 50)
      ? t("mobile.admin.payments.minTooSmall", "Smallest donation must be at least 0.50.")
      : !(toCents(f.maxDonation) >= 100) || toCents(f.maxDonation) < toCents(f.minDonation)
        ? t("mobile.admin.payments.maxInvalid", "Largest donation must be ≥ 1.00 and above the smallest.")
        : !(fee >= 0 && fee <= 100)
          ? t("mobile.admin.payments.feeInvalid", "Payout fee must be 0–100%.")
          : !(toCents(f.payoutMin) >= 0)
            ? t("mobile.admin.payments.payoutMinInvalid", "Minimum payout can't be negative.")
            : !Number.isInteger(Number(f.payoutHoldDays)) || Number(f.payoutHoldDays) < 0
              ? t("mobile.admin.payments.holdInvalid", "Hold days must be a whole number.")
              : f.payoutMethods.length === 0
                ? t("mobile.admin.payments.methodsRequired", "Pick at least one payout method.")
                : null;

  const submit = async () => {
    if (f.mode === "live" && s.mode === "test" && !(await confirmAction({ title: t("mobile.admin.payments.goLiveTitle", "Switch to live mode?"), message: t("mobile.admin.payments.goLiveMessage", "Real cards will be charged."), confirmText: t("mobile.admin.payments.goLive", "Go live"), destructive: true }))) return;
    save.mutate({
      enabled: f.enabled,
      mode: f.mode,
      publishableKey: f.publishableKey.trim(),
      creditRecipient: f.creditRecipient,
      minDonationCents: toCents(f.minDonation),
      maxDonationCents: toCents(f.maxDonation),
      payoutFeeBasisPoints: Math.round(fee * 100),
      courseFeeBasisPoints: Math.round((Number(f.coursePercent) || 0) * 100),
      donationFeeBasisPoints: Math.round((Number(f.donationPercent) || 0) * 100),
      payoutMinCents: toCents(f.payoutMin),
      payoutHoldDays: Number(f.payoutHoldDays),
      payoutMethods: f.payoutMethods,
      // Blank = keep the stored secret.
      ...(f.secretKey.trim() ? { secretKey: f.secretKey.trim() } : {}),
      ...(f.webhookSecret.trim() ? { webhookSecret: f.webhookSecret.trim() } : {}),
    });
  };

  const res = test.data;

  return (
    <Page
      area="progress"
      title={t("mobile.admin.payments.title", "Payments")}
      subtitle={`${s.enabled ? t("mobile.admin.payments.donationsOn", "Donations on") : t("mobile.admin.payments.donationsOff", "Donations off")} · ${s.mode === "live" ? t("mobile.admin.payments.liveMode", "Live mode") : t("mobile.admin.payments.testMode", "Test mode")} · ${s.currency.toUpperCase()}`}
      footer={
        dirty && canEdit ? (
          <StickyBar status={blocker ?? t("mobile.admin.payments.readyToSave", "Ready to save")} statusTone={blocker ? "danger" : "success"}>
            <GradientButton title={t("mobile.admin.payments.save", "Save payment settings")} loadingTitle={t("mobile.admin.payments.saving", "Saving…")} loading={save.isPending} disabled={!!blocker} gradient={[a.strong, a.deep]} onPress={() => void submit()} />
          </StickyBar>
        ) : undefined
      }
    >
      {!canEdit ? (
        <Card color={statusColors.neutral} tinted>
          <AppText variant="label">{t("mobile.admin.payments.readOnlyRoles", "Read-only: your role can't change or test the payment settings.")}</AppText>
        </Card>
      ) : null}

      {q.data && !q.data.encryptionReady ? (
        <Card color={statusColors.danger} tinted>
          <AppText variant="label">{t("mobile.admin.payments.encryptionMissing", "Encryption isn't set up on the server (PAYMENTS_SECRET), so keys and bank details can't be stored safely.")}</AppText>
        </Card>
      ) : null}

      <FormSection step={1} title={t("mobile.admin.payments.sectionStripe", "Stripe")} color={a.strong}>
        <Checkbox checked={f.enabled} onChange={(c) => set("enabled", c)} label={t("mobile.admin.payments.acceptDonations", "Accept donations (also turns payouts on)")} />
        <SegmentedControl options={[{ value: "test", emoji: "🧪", label: t("mobile.admin.payments.modeTest", "Test") }, { value: "live", emoji: "💳", label: t("mobile.admin.payments.modeLive", "Live") }]} value={f.mode} onChange={(v) => set("mode", v)} color={a.strong} />
        <TextField label={t("mobile.admin.payments.publishableKey", "Publishable key")} value={f.publishableKey} onChangeText={(v) => set("publishableKey", v)} autoCapitalize="none" placeholder="pk_…" />
        <TextField label={t("mobile.admin.payments.secretKey", "Secret key")} value={f.secretKey} onChangeText={(v) => set("secretKey", v)} autoCapitalize="none" secureTextEntry placeholder={s.hasSecretKey ? (s.secretKeyMasked ?? t("mobile.admin.payments.savedPlaceholder", "Saved")) : "sk_…"} hint={s.hasSecretKey ? t("mobile.admin.payments.savedKeepHint", "Saved. Leave blank to keep it.") : t("mobile.admin.payments.notSet", "Not set yet.")} leading={<Icon name="key" size={18} />} />
        <TextField label={t("mobile.admin.payments.webhookSecret", "Webhook signing secret")} value={f.webhookSecret} onChangeText={(v) => set("webhookSecret", v)} autoCapitalize="none" secureTextEntry placeholder={s.hasWebhookSecret ? (s.webhookSecretMasked ?? t("mobile.admin.payments.savedPlaceholder", "Saved")) : "whsec_…"} hint={s.hasWebhookSecret ? t("mobile.admin.payments.savedKeepHint", "Saved. Leave blank to keep it.") : t("mobile.admin.payments.webhookHint", "Needed so donations are credited.")} leading={<Icon name="key" size={18} />} />
        {canEdit ? (
          <Button title={t("mobile.admin.payments.testConnection", "Test the Stripe connection")} icon="network-check" variant="tonal" color={a.color} textColor={a.text} loading={test.isPending} onPress={() => test.mutate(f.secretKey.trim() ? { secretKey: f.secretKey.trim() } : {})} style={{ alignSelf: "flex-start" }} />
        ) : null}
        {res ? (
          <Card color={res.ok ? statusColors.success : statusColors.danger} tinted>
            <AppText variant="label">{res.message}</AppText>
            {res.accountName ? (
              <AppText variant="caption" tone="muted">
                {res.accountName} · {res.country} · {res.defaultCurrency?.toUpperCase()} ·{" "}
                {res.chargesEnabled ? t("mobile.admin.payments.chargesOn", "charges on") : t("mobile.admin.payments.chargesOff", "charges off")} ·{" "}
                {res.payoutsEnabled ? t("mobile.admin.payments.payoutsOn", "payouts on") : t("mobile.admin.payments.payoutsOff", "payouts off")} ·{" "}
                {res.livemode ? t("mobile.admin.payments.liveKey", "live key") : t("mobile.admin.payments.testKey", "test key")}
              </AppText>
            ) : null}
            {res.modeMismatch ? <AppText variant="caption" tone="danger">{t("mobile.admin.payments.modeMismatch", "The key's mode doesn't match the mode selected above.")}</AppText> : null}
          </Card>
        ) : null}
      </FormSection>

      <FormSection step={2} title={t("mobile.admin.payments.sectionDonations", "Donations")} color={a.strong}>
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 140 }}>
            <TextField label={t("mobile.admin.payments.smallest", "Smallest ({currency})", { currency: s.currency.toUpperCase() })} value={f.minDonation} onChangeText={(v) => set("minDonation", v.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" />
          </View>
          <View style={{ flex: 1, minWidth: 140 }}>
            <TextField label={t("mobile.admin.payments.largest", "Largest ({currency})", { currency: s.currency.toUpperCase() })} value={f.maxDonation} onChangeText={(v) => set("maxDonation", v.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" />
          </View>
        </View>
        <SegmentedControl
          options={[
            { value: "net", label: t("mobile.admin.payments.creditNet", "Credit after Stripe fees") },
            { value: "gross", label: t("mobile.admin.payments.creditGross", "Credit the full amount") },
          ]}
          value={f.creditRecipient}
          onChange={(v) => set("creditRecipient", v)}
          color={a.strong}
          accessibilityLabel={t("mobile.admin.payments.creditA11y", "What recipients are credited")}
        />
      </FormSection>

      <FormSection step={3} title={t("mobile.admin.payments.sectionPayouts", "Payouts")} color={a.strong}>
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 140 }}>
            <TextField label={t("mobile.admin.payments.courseCommission", "Commission on course sales (%)")} value={f.coursePercent} onChangeText={(v) => set("coursePercent", v.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" />
          </View>
          <View style={{ flex: 1, minWidth: 140 }}>
            <TextField label={t("mobile.admin.payments.donationCommission", "Commission on donations (%)")} value={f.donationPercent} onChangeText={(v) => set("donationPercent", v.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" />
          </View>
        </View>
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 120 }}>
            <TextField label={t("mobile.admin.payments.fee", "Fee (%)")} value={f.payoutFeePercent} onChangeText={(v) => set("payoutFeePercent", v.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" />
          </View>
          <View style={{ flex: 1, minWidth: 120 }}>
            <TextField label={t("mobile.admin.payments.minimum", "Minimum ({currency})", { currency: s.currency.toUpperCase() })} value={f.payoutMin} onChangeText={(v) => set("payoutMin", v.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" />
          </View>
          <View style={{ flex: 1, minWidth: 120 }}>
            <TextField label={t("mobile.admin.payments.holdDays", "Hold (days)")} value={f.payoutHoldDays} onChangeText={(v) => set("payoutHoldDays", v.replace(/[^\d]/g, ""))} keyboardType="number-pad" />
          </View>
        </View>
        <AppText variant="label">{t("mobile.admin.payments.methods", "Methods members can use")}</AppText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {METHODS.map((m) => {
            const on = f.payoutMethods.includes(m.value);
            return <Chip key={m.value} label={typeof m.label === "string" ? m.label : t.msg(m.label)} color={a.color} activeColor={a.strong} textColor={a.text} active={on} onPress={() => set("payoutMethods", on ? f.payoutMethods.filter((x) => x !== m.value) : [...f.payoutMethods, m.value])} />;
          })}
        </View>
        <AppText variant="caption" tone="muted">
          {t("mobile.admin.payments.feeExample", "Example: a {amount} withdrawal pays out {net}.", {
            amount: formatMoney(10000, s.currency),
            net: formatMoney(Math.round(10000 * (1 - (Number.isFinite(fee) ? fee : 0) / 100)), s.currency),
          })}
        </AppText>
      </FormSection>

      <View style={{ flexDirection: "row", gap: spacing.xs, flexWrap: "wrap" }}>
        <StatusPill label={t("mobile.admin.payments.readOnlyPill", "Read-only for your role")} color={statusColors.neutral} />
      </View>
    </Page>
  );
}
