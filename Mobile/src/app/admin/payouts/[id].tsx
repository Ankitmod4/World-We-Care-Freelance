import { Platform, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { adminKey, formatMoney, humanize, moneyAdmin, useAdminMutation, useAdminQuery } from "@/features/admin";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, ErrorView, Icon, LoadingView, Page, promptText, StatTile, StatusPill } from "@/ui";
import type { AdminCore } from "@/types/api-types";

/** Human labels for the decrypted payout details. */
const DETAIL_LABELS: Record<string, string> = {
  email: "Email",
  accountName: "Account name",
  accountNumber: "Account number",
  routingNumber: "Routing number",
  iban: "IBAN",
  swift: "SWIFT / BIC",
  bankName: "Bank",
  payeeName: "Payee",
  line1: "Address",
  line2: "Address line 2",
  city: "City",
  state: "State",
  postcode: "Postcode",
  country: "Country",
};

export default function PayoutDetail() {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("progress");
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const key = adminKey("payout", id);
  // Viewing decrypts the payout details and is written to the audit log; it's never cached for long.
  const q = useAdminQuery(key, () => moneyAdmin.payout(id));
  const act = useAdminMutation((b: AdminCore.AdminPayoutActionRequest) => moneyAdmin.payoutAction(id, b), {
    success: "Payout updated ✅",
    invalidate: [key, ["admin", "payouts"]],
  });

  if (q.isPending) return <LoadingView />;
  const d = q.data;
  if (!d) return <ErrorView error={q.error} onRetry={() => q.refetch()} />;
  const p = d.payout;
  const cur = p.currency;

  const approve = async () => {
    const note = await promptText({ title: "Approve this payout?", message: "Money isn't sent automatically — you pay it by hand, then mark it paid. Note (optional):", confirmText: "Approve" });
    if (note !== null) act.mutate({ action: "approve", adminNote: note || undefined });
  };
  const paid = async () => {
    const ref = await promptText({ title: "Mark as paid", message: `Confirm you sent ${formatMoney(p.netCents, cur)}. Add the transfer reference (optional, max 160).`, confirmText: "Mark paid", multiline: false });
    if (ref !== null) act.mutate({ action: "paid", externalRef: ref.slice(0, 160) || undefined });
  };
  const reject = async () => {
    const reason = await promptText({ title: "Reject this payout?", message: "The member sees this reason and the amount returns to their balance.", confirmText: "Reject", destructive: true, required: true });
    if (reason) act.mutate({ action: "reject", rejectionReason: reason });
  };
  const reverse = async () => {
    const ok = await confirmAction({ title: "Reverse a paid payout?", message: "Use this if the transfer bounced or was sent by mistake.", confirmText: "Continue", destructive: true });
    if (!ok) return;
    const reason = await promptText({ title: "Why is it reversed?", message: "The member sees this reason.", confirmText: "Reverse", destructive: true, required: true });
    if (reason) act.mutate({ action: "reverse", rejectionReason: reason });
  };

  const details = d.details ? Object.entries(d.details.details).filter(([, v]) => typeof v === "string" && v) : [];

  return (
    <Page area="progress" title={formatMoney(p.amountCents, cur)} subtitle={`${p.userNameSnapshot}${p.userEmailSnapshot ? ` · ${p.userEmailSnapshot}` : ""}`} back>
      <Card color={p.status === "PAID" ? statusColors.success : p.status === "REJECTED" ? statusColors.danger : statusColors.warning} tinted>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
          <StatusPill label={humanize(p.status)} color={p.status === "PAID" ? statusColors.success : p.status === "REJECTED" ? statusColors.danger : statusColors.warning} />
          <AppText variant="caption" tone="muted">
            Requested {timeAgo(p.requestedAt)}
            {p.reviewedAt ? ` · reviewed ${timeAgo(p.reviewedAt)}` : ""}
            {p.paidAt ? ` · paid ${timeAgo(p.paidAt)}` : ""}
          </AppText>
        </View>
        {p.rejectionReason ? <AppText tone="danger">Reason: {p.rejectionReason}</AppText> : null}
        {p.adminNote ? <AppText variant="caption" tone="muted">Note: {p.adminNote}</AppText> : null}
        {p.externalRef ? <AppText variant="caption" tone="muted">Reference: {p.externalRef}</AppText> : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {p.status === "REQUESTED" ? <Button title="Approve" icon="check" size="sm" color={statusColors.success} disabled={act.isPending} onPress={() => void approve()} /> : null}
          {p.status === "REQUESTED" || p.status === "APPROVED" ? <Button title="Mark paid" icon="paid" size="sm" color={a.strong} disabled={act.isPending} onPress={() => void paid()} /> : null}
          {p.status === "REQUESTED" || p.status === "APPROVED" ? <Button title="Reject" icon="close" variant="danger" size="sm" disabled={act.isPending} onPress={() => void reject()} /> : null}
          {p.status === "PAID" ? <Button title="Reverse" icon="undo" variant="danger" size="sm" disabled={act.isPending} onPress={() => void reverse()} /> : null}
          <Button title="Member" icon="person" variant="ghost" size="sm" color={a.text} onPress={() => router.push({ pathname: "/admin/users/[id]", params: { id: p.userId } })} />
        </View>
      </Card>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <StatTile emoji="💵" value={formatMoney(p.amountCents, cur)} label="Requested" color={a.color} />
        <StatTile emoji="🧾" value={formatMoney(p.feeCents, cur)} label={`Fee (${p.feeBasisPoints / 100}%)`} color={a.color} />
        <StatTile emoji="✅" value={formatMoney(p.netCents, cur)} label="To send" color={statusColors.success} />
      </View>

      <Card padding={spacing.lg}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Icon name="lock" size={18} color={a.text} />
          <AppText variant="cardTitle" style={{ flex: 1 }}>
            Send to: {p.methodSnapshot.label ?? humanize(p.methodSnapshot.type)}
          </AppText>
        </View>
        {details.length ? (
          details.map(([k, v]) => (
            <View key={k} style={{ flexDirection: "row", gap: spacing.md, paddingVertical: spacing.xs, borderBottomWidth: 1, borderBottomColor: colors.borderSoft }}>
              <AppText variant="caption" tone="muted" style={{ width: 130 }}>
                {DETAIL_LABELS[k] ?? k}
              </AppText>
              <AppText selectable style={{ flex: 1, fontWeight: "600", fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace" }}>
                {String(v)}
              </AppText>
            </View>
          ))
        ) : (
          <AppText tone="muted">{p.methodSnapshot.displayHint} — the full details can't be read (method removed or key rotated).</AppText>
        )}
        <AppText variant="caption" tone="muted">
          Viewing these details is recorded in the audit log. Don't screenshot or share them.
        </AppText>
      </Card>

      <View style={{ gap: spacing.sm }}>
        <AppText variant="section">Member's balance</AppText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          <StatTile emoji="💰" value={formatMoney(d.balance.availableCents, d.balance.currency)} label="Available" color={a.color} />
          <StatTile emoji="⏳" value={formatMoney(d.balance.onHoldCents, d.balance.currency)} label="On hold" color={a.color} />
          <StatTile emoji="🔒" value={formatMoney(d.balance.reservedCents, d.balance.currency)} label="Reserved" color={a.color} />
          <StatTile emoji="📤" value={formatMoney(d.balance.paidOutCents, d.balance.currency)} label="Paid out" color={a.color} />
        </View>
      </View>
      <View style={{ height: radius.sm }} />
    </Page>
  );
}
