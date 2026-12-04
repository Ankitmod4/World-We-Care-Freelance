import { useEffect } from "react";
import { Platform, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { adminKey, copyWithToast, formatMoney, humanize, moneyAdmin, useAdminMutation, useAdminQuery } from "@/features/admin";
import { isApiError } from "@/lib/api";
import { msg, useT, type Msg } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, ErrorView, Icon, IconButton, LoadingView, Page, promptText, StatTile, StatusPill } from "@/ui";
import type { AdminCore } from "@/types/api-types";

/** Human labels for the decrypted payout details. */
const DETAIL_LABELS: Record<string, Msg> = {
  email: msg("mobile.admin.payouts.detailEmail", "Email"),
  accountName: msg("mobile.admin.payouts.detailAccountName", "Account name"),
  accountNumber: msg("mobile.admin.payouts.detailAccountNumber", "Account number"),
  routingNumber: msg("mobile.admin.payouts.detailRoutingNumber", "Routing number"),
  iban: msg("mobile.admin.payouts.detailIban", "IBAN"),
  swift: msg("mobile.admin.payouts.detailSwift", "SWIFT / BIC"),
  bankName: msg("mobile.admin.payouts.detailBank", "Bank"),
  payeeName: msg("mobile.admin.payouts.detailPayee", "Payee"),
  line1: msg("mobile.admin.payouts.detailAddress", "Address"),
  line2: msg("mobile.admin.payouts.detailAddress2", "Address line 2"),
  city: msg("mobile.admin.payouts.detailCity", "City"),
  state: msg("mobile.admin.payouts.detailState", "State"),
  postcode: msg("mobile.admin.payouts.detailPostcode", "Postcode"),
  country: msg("mobile.admin.payouts.detailCountry", "Country"),
};

export default function PayoutDetail() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("progress");
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const key = adminKey("payout", id);
  // Viewing decrypts the payout details and is written to the audit log; it's never cached for long.
  const q = useAdminQuery(key, () => moneyAdmin.payout(id));
  const qc = useQueryClient();
  // The decrypted bank/PayPal details must not outlive this screen.
  useEffect(() => () => qc.removeQueries({ queryKey: key }), [qc, id]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = useAdminMutation(
    (b: AdminCore.AdminPayoutActionRequest) =>
      moneyAdmin.payoutAction(id, b).catch((e: unknown) => {
        // 409 = someone else already actioned it: show the current state.
        if (isApiError(e) && e.status === 409) void q.refetch();
        throw e;
      }),
    {
      success: t("mobile.admin.payouts.updated", "Payout updated"),
      invalidate: [key, ["admin", "payouts"]],
    },
  );

  if (q.isPending) return <LoadingView />;
  const d = q.data;
  if (!d) return <ErrorView error={q.error} onRetry={() => q.refetch()} />;
  const p = d.payout;
  const cur = p.currency;

  const approve = async () => {
    const note = await promptText({ maxLength: 2000, title: t("mobile.admin.payouts.approveTitle", "Approve this payout?"), message: t("mobile.admin.payouts.approveMessage", "Money isn't sent automatically — you pay it by hand, then mark it paid. Note (optional):"), confirmText: t("mobile.admin.payouts.approve", "Approve") });
    if (note !== null) act.mutate({ action: "approve", adminNote: note || undefined });
  };
  const paid = async () => {
    if (d.blocked) {
      const sent = await confirmAction({ title: t("mobile.admin.payouts.alreadySentTitle", "Did you already send this money?"), message: t("mobile.admin.payouts.alreadySentMessage", "Only record it if the transfer really went out. If it didn't, reject the request instead."), confirmText: t("mobile.admin.payouts.alreadySentConfirm", "Yes, I sent it"), destructive: true });
      if (!sent) return;
    }
    const ref = await promptText({ maxLength: 160, title: t("mobile.admin.payouts.markPaidTitle", "Mark as paid"), message: t("mobile.admin.payouts.markPaidMessage", "Confirm you sent {amount}. Add the transfer reference (optional, max 160).", { amount: formatMoney(p.netCents, cur) }), confirmText: t("mobile.admin.payouts.markPaid", "Mark paid"), multiline: false });
    if (ref === null) return;
    const note = await promptText({ maxLength: 2000, title: t("mobile.admin.payouts.noteTitle", "Note for the team"), message: t("mobile.admin.payouts.noteMessage", "Optional, internal only (max 2000)."), confirmText: t("mobile.admin.payouts.markPaid", "Mark paid") });
    if (note === null) return;
    const body = { action: "paid" as const, externalRef: ref.trim().slice(0, 160) || undefined, adminNote: note.trim().slice(0, 2000) || undefined };
    // Either already known (the card warns and asks first), or a refund landed while this screen was open.
    act.mutate(d.blocked ? { ...body, alreadySent: true } : body);
  };
  const reject = async () => {
    const reason = await promptText({ maxLength: 2000, title: t("mobile.admin.payouts.rejectTitle", "Reject this payout?"), message: t("mobile.admin.payouts.rejectMessage", "The member sees this reason and the amount returns to their balance."), confirmText: t("mobile.admin.payouts.reject", "Reject"), destructive: true, required: true });
    if (reason) act.mutate({ action: "reject", rejectionReason: reason });
  };
  const reverse = async () => {
    const ok = await confirmAction({ title: t("mobile.admin.payouts.reverseTitle", "Reverse a paid payout?"), message: t("mobile.admin.payouts.reverseMessage", "Use this if the transfer bounced or was sent by mistake."), confirmText: t("mobile.admin.payouts.continue", "Continue"), destructive: true });
    if (!ok) return;
    const reason = await promptText({ maxLength: 2000, title: t("mobile.admin.payouts.reverseReasonTitle", "Why is it reversed?"), message: t("mobile.admin.payouts.reverseReasonMessage", "The member sees this reason."), confirmText: t("mobile.admin.payouts.reverse", "Reverse"), destructive: true, required: true });
    if (reason) act.mutate({ action: "reverse", rejectionReason: reason });
  };

  const details = d.details ? Object.entries(d.details.details).filter(([, v]) => typeof v === "string" && v) : [];

  return (
    <Page area="progress" title={formatMoney(p.amountCents, cur)} subtitle={`${p.userNameSnapshot}${p.userEmailSnapshot ? ` · ${p.userEmailSnapshot}` : ""}`} back>
      <Card color={p.status === "PAID" ? statusColors.success : p.status === "REJECTED" ? statusColors.danger : statusColors.warning} tinted>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
          <StatusPill label={humanize(p.status)} color={p.status === "PAID" ? statusColors.success : p.status === "REJECTED" ? statusColors.danger : statusColors.warning} />
          <AppText variant="caption" tone="muted">
            {[
              t("mobile.admin.payouts.requestedAgo", "Requested {when}", { when: timeAgo(p.requestedAt) }),
              p.reviewedAt ? t("mobile.admin.payouts.reviewedAgo", "reviewed {when}", { when: timeAgo(p.reviewedAt) }) : null,
              p.paidAt ? t("mobile.admin.payouts.paidAgo", "paid {when}", { when: timeAgo(p.paidAt) }) : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </AppText>
        </View>
        {d.blocked ? <AppText tone="danger">{t.server(d.blocked.message)}</AppText> : null}
        {p.rejectionReason ? <AppText tone="danger">{t("mobile.admin.payouts.reason", "Reason: {reason}", { reason: p.rejectionReason })}</AppText> : null}
        {p.adminNote ? <AppText variant="caption" tone="muted">{t("mobile.admin.payouts.note", "Note: {note}", { note: p.adminNote })}</AppText> : null}
        {p.externalRef ? <AppText variant="caption" tone="muted">{t("mobile.admin.payouts.reference", "Reference: {ref}", { ref: p.externalRef })}</AppText> : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {p.status === "REQUESTED" && !d.blocked ? <Button title={t("mobile.admin.payouts.approve", "Approve")} icon="check" size="sm" color={statusColors.success} disabled={act.isPending} onPress={() => void approve()} /> : null}
          {(p.status === "REQUESTED" || p.status === "APPROVED") && d.blocked?.reason !== "TEST_MONEY" ? <Button title={d.blocked ? t("mobile.admin.payouts.alreadySent", "Already sent?") : t("mobile.admin.payouts.markPaid", "Mark paid")} icon="paid" size="sm" variant={d.blocked ? "ghost" : "primary"} color={d.blocked ? a.text : a.strong} disabled={act.isPending} onPress={() => void paid()} /> : null}
          {p.status === "REQUESTED" || p.status === "APPROVED" ? <Button title={t("mobile.admin.payouts.reject", "Reject")} icon="close" variant="danger" size="sm" disabled={act.isPending} onPress={() => void reject()} /> : null}
          {p.status === "PAID" ? <Button title={t("mobile.admin.payouts.reverse", "Reverse")} icon="undo" variant="danger" size="sm" disabled={act.isPending} onPress={() => void reverse()} /> : null}
          <Button title={t("mobile.admin.payouts.member", "Member")} icon="person" variant="ghost" size="sm" color={a.text} onPress={() => router.push({ pathname: "/admin/users/[id]", params: { id: p.userId } })} />
        </View>
      </Card>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <StatTile emoji="💵" value={formatMoney(p.amountCents, cur)} label={t("mobile.admin.payouts.statRequested", "Requested")} color={a.color} />
        <StatTile emoji="🧾" value={formatMoney(p.feeCents, cur)} label={t("mobile.admin.payouts.statFee", "Fee ({percent}%)", { percent: t.number(p.feeBasisPoints / 100) })} color={a.color} />
        <StatTile emoji="✅" value={formatMoney(p.netCents, cur)} label={t("mobile.admin.payouts.statToSendLabel", "To send")} color={statusColors.success} />
      </View>

      <Card padding={spacing.lg}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Icon name="lock" size={18} color={a.text} />
          <AppText variant="cardTitle" style={{ flex: 1 }}>
            {t("mobile.admin.payouts.sendTo", "Send to: {method}", { method: p.methodSnapshot.label ?? humanize(p.methodSnapshot.type) })}
          </AppText>
        </View>
        {details.length ? (
          details.map(([k, v]) => (
            <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.xs, borderBottomWidth: 1, borderBottomColor: colors.borderSoft }}>
              <AppText variant="caption" tone="muted" style={{ width: 130 }}>
                {DETAIL_LABELS[k] ? t.msg(DETAIL_LABELS[k]) : k}
              </AppText>
              <AppText selectable style={{ flex: 1, fontWeight: "600", fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace" }}>
                {String(v)}
              </AppText>
              <IconButton icon="content-copy" label={t("mobile.admin.payouts.copyField", "Copy {field}", { field: DETAIL_LABELS[k] ? t.msg(DETAIL_LABELS[k]) : k })} onPress={() => void copyWithToast(String(v))} />
            </View>
          ))
        ) : (
          <AppText tone="muted">{d.blocked ? t("mobile.admin.payouts.detailsBlocked", "The payment details are hidden because this shouldn't be sent.") : t("mobile.admin.payouts.detailsUnreadable", "{hint} — the full details can't be read (method removed or key rotated).", { hint: p.methodSnapshot.displayHint })}</AppText>
        )}
        <AppText variant="caption" tone="muted">
          {t("mobile.admin.payouts.auditNote", "Viewing these details is recorded in the audit log. Don't screenshot or share them.")}
        </AppText>
      </Card>

      <View style={{ gap: spacing.sm }}>
        <AppText variant="section">{t("mobile.admin.payouts.balance", "Member's balance")}</AppText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          <StatTile emoji="💰" value={formatMoney(d.balance.availableCents, d.balance.currency)} label={t("mobile.admin.payouts.available", "Available")} color={a.color} />
          <StatTile emoji="⏳" value={formatMoney(d.balance.onHoldCents, d.balance.currency)} label={t("mobile.admin.payouts.onHold", "On hold")} color={a.color} />
          <StatTile emoji="🔒" value={formatMoney(d.balance.reservedCents, d.balance.currency)} label={t("mobile.admin.payouts.reserved", "Reserved")} color={a.color} />
          <StatTile emoji="📤" value={formatMoney(d.balance.paidOutCents, d.balance.currency)} label={t("mobile.admin.payouts.paidOut", "Paid out")} color={a.color} />
        </View>
      </View>
      <View style={{ height: radius.sm }} />
    </Page>
  );
}
