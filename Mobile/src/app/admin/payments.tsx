import { useEffect, useState } from "react";
import { View } from "react-native";
import { adminKey, formatMoney, moneyAdmin, useAdminCan, useAdminMutation, useAdminQuery } from "@/features/admin";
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
  payoutMin: string;
  payoutHoldDays: string;
  payoutMethods: string[];
}

const METHODS: readonly { value: AdminCore.AdminPayoutMethodType; label: string }[] = [
  { value: "PAYPAL", label: "PayPal" },
  { value: "BANK", label: "Bank transfer" },
  { value: "WISE", label: "Wise" },
  { value: "CHECK", label: "Posted cheque" },
];

const toCents = (s: string) => Math.round(Number(s) * 100);
const fromCents = (c: number) => (c / 100).toFixed(2);

export default function PaymentSettings() {
  const { spacing } = useTheme();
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
      payoutMin: fromCents(s.payoutMinCents),
      payoutHoldDays: String(s.payoutHoldDays),
      payoutMethods: s.payoutMethods,
    };
    setF(loaded);
    setBase(JSON.stringify(loaded));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.dataUpdatedAt]);

  const save = useAdminMutation(moneyAdmin.savePaymentSettings, { success: "Payment settings saved ✨", invalidate: [key] });
  const test = useAdminMutation(moneyAdmin.testStripe, { invalidate: [] });

  if (!canView) {
    return (
      <Page area="progress" title="Payments 💳" back>
        <EmptyState emoji="🔒" title="Owners and admins only" message="Moderators can't work with payments or payouts." color={a.color} />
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
      ? "Smallest donation must be at least 0.50."
      : !(toCents(f.maxDonation) >= 100) || toCents(f.maxDonation) < toCents(f.minDonation)
        ? "Largest donation must be ≥ 1.00 and above the smallest."
        : !(fee >= 0 && fee <= 100)
          ? "Payout fee must be 0–100%."
          : !(toCents(f.payoutMin) >= 0)
            ? "Minimum payout can't be negative."
            : !Number.isInteger(Number(f.payoutHoldDays)) || Number(f.payoutHoldDays) < 0
              ? "Hold days must be a whole number."
              : f.payoutMethods.length === 0
                ? "Pick at least one payout method."
                : null;

  const submit = async () => {
    if (f.mode === "live" && s.mode === "test" && !(await confirmAction({ title: "Switch to live mode?", message: "Real cards will be charged.", confirmText: "Go live", destructive: true }))) return;
    save.mutate({
      enabled: f.enabled,
      mode: f.mode,
      publishableKey: f.publishableKey.trim(),
      creditRecipient: f.creditRecipient,
      minDonationCents: toCents(f.minDonation),
      maxDonationCents: toCents(f.maxDonation),
      payoutFeeBasisPoints: Math.round(fee * 100),
      payoutMinCents: toCents(f.payoutMin),
      payoutHoldDays: Number(f.payoutHoldDays),
      payoutMethods: f.payoutMethods,
      // Blank = keep the stored secret.
      ...(f.secretKey.trim() ? { secretKey: f.secretKey.trim() } : {}),
      ...(f.webhookSecret.trim() ? { webhookSecret: f.webhookSecret.trim() } : {}),
    });
  };

  const t = test.data;

  return (
    <Page
      area="progress"
      title="Payments 💳"
      subtitle={`${s.enabled ? "Donations on" : "Donations off"} · ${s.mode === "live" ? "Live mode" : "Test mode"} · ${s.currency.toUpperCase()}`}
      footer={
        dirty && canEdit ? (
          <StickyBar status={blocker ?? "Ready to save ✨"} statusTone={blocker ? "danger" : "success"}>
            <GradientButton title="Save payment settings" loadingTitle="Saving…" loading={save.isPending} disabled={!!blocker} gradient={[a.strong, a.deep]} onPress={() => void submit()} />
          </StickyBar>
        ) : undefined
      }
    >
      {!canEdit ? (
        <Card color={statusColors.neutral} tinted>
          <AppText variant="label">Read-only: only an owner can change or test the payment settings.</AppText>
        </Card>
      ) : null}

      {q.data && !q.data.encryptionReady ? (
        <Card color={statusColors.danger} tinted>
          <AppText variant="label">Encryption isn't set up on the server (PAYMENTS_SECRET), so keys and bank details can't be stored safely.</AppText>
        </Card>
      ) : null}

      <FormSection step={1} title="Stripe" color={a.strong}>
        <Checkbox checked={f.enabled} onChange={(c) => set("enabled", c)} label="Accept donations (also turns payouts on)" />
        <SegmentedControl options={[{ value: "test", label: "🧪 Test" }, { value: "live", label: "💳 Live" }]} value={f.mode} onChange={(v) => set("mode", v)} color={a.strong} />
        <TextField label="Publishable key" value={f.publishableKey} onChangeText={(v) => set("publishableKey", v)} autoCapitalize="none" placeholder="pk_…" />
        <TextField label="Secret key" value={f.secretKey} onChangeText={(v) => set("secretKey", v)} autoCapitalize="none" secureTextEntry placeholder={s.hasSecretKey ? (s.secretKeyMasked ?? "Saved") : "sk_…"} hint={s.hasSecretKey ? "Saved. Leave blank to keep it." : "Not set yet."} leading={<Icon name="key" size={18} />} />
        <TextField label="Webhook signing secret" value={f.webhookSecret} onChangeText={(v) => set("webhookSecret", v)} autoCapitalize="none" secureTextEntry placeholder={s.hasWebhookSecret ? (s.webhookSecretMasked ?? "Saved") : "whsec_…"} hint={s.hasWebhookSecret ? "Saved. Leave blank to keep it." : "Needed so donations are credited."} leading={<Icon name="key" size={18} />} />
        {canEdit ? (
          <Button title="Test the Stripe connection" icon="network-check" variant="tonal" color={a.color} textColor={a.text} loading={test.isPending} onPress={() => test.mutate(f.secretKey.trim() ? { secretKey: f.secretKey.trim() } : {})} style={{ alignSelf: "flex-start" }} />
        ) : null}
        {t ? (
          <Card color={t.ok ? statusColors.success : statusColors.danger} tinted>
            <AppText variant="label">{t.message}</AppText>
            {t.accountName ? (
              <AppText variant="caption" tone="muted">
                {t.accountName} · {t.country} · {t.defaultCurrency?.toUpperCase()} · charges {t.chargesEnabled ? "on" : "off"} · payouts {t.payoutsEnabled ? "on" : "off"} · {t.livemode ? "live" : "test"} key
              </AppText>
            ) : null}
            {t.modeMismatch ? <AppText variant="caption" tone="danger">The key's mode doesn't match the mode selected above.</AppText> : null}
          </Card>
        ) : null}
      </FormSection>

      <FormSection step={2} title="Donations" color={a.strong}>
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 140 }}>
            <TextField label={`Smallest (${s.currency.toUpperCase()})`} value={f.minDonation} onChangeText={(v) => set("minDonation", v.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" />
          </View>
          <View style={{ flex: 1, minWidth: 140 }}>
            <TextField label={`Largest (${s.currency.toUpperCase()})`} value={f.maxDonation} onChangeText={(v) => set("maxDonation", v.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" />
          </View>
        </View>
        <SegmentedControl
          options={[
            { value: "net", label: "Credit after Stripe fees" },
            { value: "gross", label: "Credit the full amount" },
          ]}
          value={f.creditRecipient}
          onChange={(v) => set("creditRecipient", v)}
          color={a.strong}
          accessibilityLabel="What recipients are credited"
        />
      </FormSection>

      <FormSection step={3} title="Payouts" color={a.strong}>
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 120 }}>
            <TextField label="Fee (%)" value={f.payoutFeePercent} onChangeText={(v) => set("payoutFeePercent", v.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" />
          </View>
          <View style={{ flex: 1, minWidth: 120 }}>
            <TextField label={`Minimum (${s.currency.toUpperCase()})`} value={f.payoutMin} onChangeText={(v) => set("payoutMin", v.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" />
          </View>
          <View style={{ flex: 1, minWidth: 120 }}>
            <TextField label="Hold (days)" value={f.payoutHoldDays} onChangeText={(v) => set("payoutHoldDays", v.replace(/[^\d]/g, ""))} keyboardType="number-pad" />
          </View>
        </View>
        <AppText variant="label">Methods members can use</AppText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {METHODS.map((m) => {
            const on = f.payoutMethods.includes(m.value);
            return <Chip key={m.value} label={m.label} color={a.color} activeColor={a.strong} textColor={a.text} active={on} onPress={() => set("payoutMethods", on ? f.payoutMethods.filter((x) => x !== m.value) : [...f.payoutMethods, m.value])} />;
          })}
        </View>
        <AppText variant="caption" tone="muted">
          Example: a {formatMoney(10000, s.currency)} withdrawal pays out {formatMoney(Math.round(10000 * (1 - (Number.isFinite(fee) ? fee : 0) / 100)), s.currency)}.
        </AppText>
      </FormSection>

      <View style={{ flexDirection: "row", gap: spacing.xs, flexWrap: "wrap" }}>
        <StatusPill label="Saving and testing: owners only" color={statusColors.neutral} />
      </View>
    </Page>
  );
}
