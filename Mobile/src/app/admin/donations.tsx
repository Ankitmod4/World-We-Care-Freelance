import { useState } from "react";
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { AdminRow, adminKey, copyWithToast, formatMoney, humanize, moneyAdmin, readableDateTime, useAdminMutation, useAdminQuery } from "@/features/admin";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, Chip, EmptyState, ErrorView, IconButton, LoadingView, PageList, promptText, SearchField, StatTile, StatusPill, toast } from "@/ui";
import type { AdminCore } from "@/types/api-types";

type Status = "ALL" | AdminCore.AdminDonationStatus;
const COLOR: Record<AdminCore.AdminDonationStatus, string> = {
  SUCCEEDED: statusColors.success,
  PENDING: statusColors.warning,
  REFUNDED: statusColors.neutral,
  DISPUTED: statusColors.danger,
  FAILED: statusColors.danger,
};

function Row({ label, value, copy }: { label: string; value: string | null; copy?: boolean }) {
  const { spacing } = useTheme();
  const t = useT();
  if (!value) return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="label">{label}</AppText>
        <AppText selectable tone="muted">
          {value}
        </AppText>
      </View>
      {copy ? <IconButton icon="content-copy" label={t("mobile.admin.donations.copyField", "Copy {field}", { field: label })} onPress={() => void copyWithToast(value)} /> : null}
    </View>
  );
}

/** One donation: amounts, people, the Stripe ids, and refunding it. */
function DonationSheet({ d, onClose }: { d: AdminCore.AdminDonation | null; onClose: () => void }) {
  const { colors, spacing, radius } = useTheme();
  const { width } = useWindowDimensions();
  const t = useT();
  const refund = useAdminMutation(moneyAdmin.refund, {
    success: () => t("mobile.admin.donations.refundedToast2", "Refunded. The person who paid has been told; it reaches them in 5 to 10 days."),
    invalidate: [["admin", "donations"], ["admin", "dashboard"]],
  });
  const enrol = useAdminMutation(moneyAdmin.enrol, {
    success: (r) =>
      r.enrolled
        ? t("mobile.admin.donations.enrolled", "Enrolled. They've been told.")
        : t("mobile.admin.donations.noPlace", "There's no place to give (the course or child's profile is gone, or another payment holds it). Refund it instead."),
    invalidate: [["admin", "donations"]],
  });
  const canRefund = d && (d.status === "SUCCEEDED" || d.status === "REFUNDED") && d.refundedCents < d.netCents;
  // What is left to refund, on the scale of what was paid.
  const left = d && d.netCents > 0 ? Math.round(d.grossCents * (1 - d.refundedCents / d.netCents)) : 0;
  const askRefund = async () => {
    if (!d) return;
    const amount = await promptText({
      title: t("mobile.admin.donations.refundAmountTitle", "How much?"),
      message: t("mobile.admin.donations.refundAmountMessage", "Up to {max}. Leave it empty to refund all of it. A full refund of a course payment ends the place; a partial one keeps it.", { max: formatMoney(left, d.currency) }),
      confirmText: t("mobile.admin.donations.next", "Next"),
    });
    if (amount === null) return;
    const cents = amount.trim() ? Math.round(Number(amount.replace(",", ".")) * 100) : null;
    if (cents !== null && (!Number.isFinite(cents) || cents < 1 || cents > left)) {
      toast(t("mobile.admin.donations.badAmount", "Enter an amount up to {max}.", { max: formatMoney(left, d.currency) }), "error");
      return;
    }
    const reason = await promptText({
      title: t("mobile.admin.donations.refundReasonTitle", "Why?"),
      message: t("mobile.admin.donations.refundReasonMessage", "The person who paid sees this reason."),
      confirmText: t("mobile.admin.donations.refundConfirm", "Refund"),
      destructive: true,
      required: true,
      maxLength: 1000,
    });
    if (!reason || reason.trim().length < 3) return;
    refund.mutate({ id: d.id, reason: reason.trim(), ...(cents !== null ? { amountCents: cents } : {}) }, { onSuccess: onClose });
  };
  return (
    <Modal visible={!!d} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: width >= 640 ? "center" : "flex-end", alignItems: "center" }} onPress={onClose} accessible={false}>
        <Pressable onPress={() => undefined} accessible={false} style={{ width: "100%", maxWidth: 560, maxHeight: "90%", backgroundColor: colors.surface, borderRadius: radius.xxl, padding: spacing.lg }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <AppText variant="section" style={{ flex: 1 }} accessibilityRole="header">
              {d ? formatMoney(d.grossCents, d.currency) : ""}
            </AppText>
            <IconButton icon="close" label={t("mobile.admin.donations.close", "Close")} onPress={onClose} />
          </View>
          {d ? (
            <ScrollView contentContainerStyle={{ gap: spacing.md, paddingTop: spacing.sm }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
                <StatusPill label={humanize(d.status)} color={COLOR[d.status]} />
                {d.isAnonymous ? <StatusPill label={t("mobile.admin.donations.anonymous", "Anonymous — never shown to the recipient")} color={statusColors.neutral} /> : null}
                {d.feeUnknown ? <StatusPill label={t("mobile.admin.donations.feeUnknownPill", "Stripe fee unknown")} color={statusColors.warning} /> : null}
              </View>
              <Row label={t("mobile.admin.donations.amounts", "Gross · fee · net")} value={`${formatMoney(d.grossCents, d.currency)} · ${formatMoney(d.stripeFeeCents, d.currency)} · ${formatMoney(d.netCents, d.currency)}`} />
              {d.refundedCents ? <Row label={t("mobile.admin.donations.refundedLabel", "Refunded")} value={formatMoney(d.refundedCents, d.currency)} /> : null}
              <Row label={t("mobile.admin.donations.donor", "Donor")} value={[d.donorName, d.donorEmail].filter(Boolean).join(" · ") || t("mobile.admin.donations.aGuest", "a guest")} />
              <Row label={t("mobile.admin.donations.recipient", "Recipient")} value={d.recipientName ?? "World We Care"} />
              <Row label={t("mobile.admin.donations.cause", "Cause")} value={d.causeTitle} />
              <Row label={t("mobile.admin.donations.message", "Message")} value={d.message} />
              <Row label={t("mobile.admin.donations.created", "Created")} value={readableDateTime(d.createdAt)} />
              <Row label={t("mobile.admin.donations.succeeded", "Succeeded")} value={d.succeededAt ? readableDateTime(d.succeededAt) : null} />
              <Row label={t("mobile.admin.donations.available", "Withdrawable from")} value={d.availableAt ? readableDateTime(d.availableAt) : null} />
              <Row label={t("mobile.admin.donations.disputed", "Disputed")} value={d.disputedAt ? readableDateTime(d.disputedAt) : null} />
              <Row label={t("mobile.admin.donations.session", "Stripe checkout session")} value={d.stripeSessionId} copy />
              <Row label={t("mobile.admin.donations.paymentIntent", "Stripe payment intent")} value={d.stripePaymentIntentId} copy />
              <Row label={t("mobile.admin.donations.id", "Donation id")} value={d.id} copy />
              {d.refundReason ? <Row label={t("mobile.admin.donations.refundReason", "Refund reason")} value={d.refundReason} /> : null}
              {d.needsEnrolment ? (
                <Button
                  title={t("mobile.admin.donations.enrol", "Paid, no place yet: Enrol")}
                  icon="check"
                  variant="secondary"
                  loading={enrol.isPending}
                  onPress={() => enrol.mutate(d.id)}
                />
              ) : null}
              {canRefund ? <Button title={d.purpose === "COURSE_FEE" ? t("mobile.admin.donations.refundCourse", "Refund this course payment") : t("mobile.admin.donations.refund", "Refund this donation")} icon="undo" variant="danger" loading={refund.isPending} onPress={() => void askRefund()} /> : null}
              <AppText variant="caption" tone="muted">
                {t("mobile.admin.donations.disputeNote", "Disputes are answered in the Stripe dashboard.")}
              </AppText>
            </ScrollView>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export default function Donations() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("campaigns");
  const [status, setStatus] = useState<Status>("SUCCEEDED");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<AdminCore.AdminDonation | null>(null);
  const list = useAdminQuery(adminKey("donations", status, q.trim()), () => moneyAdmin.donations({ status, q: q.trim() || undefined, take: 100 }));
  const tot = list.data?.totals;
  const items = list.data?.donations ?? [];
  const cur = items[0]?.currency ?? "usd";

  return (
    <>
    <PageList
      area="campaigns"
      title={t("mobile.admin.donations.title", "Donations")}
      subtitle={t("mobile.admin.donations.aboutRoles", "Open one to refund it.")}
      controls={
        <View style={{ gap: spacing.sm }}>
          <SearchField value={q} onChangeText={setQ} label={t("mobile.admin.donations.searchLabel", "Search donations")} placeholder={t("mobile.admin.donations.searchPlaceholder", "Search name or cause")} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {(["SUCCEEDED", "PENDING", "REFUNDED", "DISPUTED", "FAILED", "ALL"] as const).map((s) => (
              <Chip key={s} label={s === "ALL" ? t("mobile.admin.donations.filterAll", "All") : humanize(s)} count={s !== "ALL" ? tot?.byStatus[s]?.count : undefined} color={a.color} activeColor={a.strong} textColor={a.text} active={status === s} onPress={() => setStatus(s)} />
            ))}
          </View>
        </View>
      }
      intro={
        tot ? (
          <View style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              <StatTile emoji="💝" value={formatMoney(tot.collectedCents, cur)} label={t("mobile.admin.donations.collected", "Collected")} color={a.color} />
              <StatTile emoji="🧾" value={formatMoney(tot.stripeFeesCents, cur)} label={t("mobile.admin.donations.stripeFees", "Stripe fees")} color={a.color} />
              <StatTile emoji="❓" value={tot.feeUnknownCount} label={t("mobile.admin.donations.feeUnknown", "Fee unknown")} color={statusColors.warning} />
            </View>
            {tot.strandedCount ? (
              <Card color={statusColors.danger} tinted>
                <AppText variant="label">
                  {t.plural("mobile.admin.donations.stranded", tot.strandedCount, {
                    one: "{count} donation is stuck as pending — check the Stripe webhook secret in Payment settings.",
                    other: "{count} donations are stuck as pending — check the Stripe webhook secret in Payment settings.",
                  })}
                </AppText>
              </Card>
            ) : null}
          </View>
        ) : null
      }
      data={items}
      keyExtractor={(d) => d.id}
      renderItem={({ item: d }) => (
        <AdminRow
          title={`${formatMoney(d.grossCents, d.currency)} → ${d.recipientName ?? "World We Care"}`}
          subtitle={`${d.causeTitle ? `${d.causeTitle} · ` : ""}${
            d.isAnonymous
              ? t("mobile.admin.donations.fromAnonymous", "from {name} (anonymous)", { name: d.donorName ?? t("mobile.admin.donations.aDonor", "a donor") })
              : t("mobile.admin.donations.from", "from {name}", { name: d.donorName ?? d.donorEmail ?? t("mobile.admin.donations.aGuest", "a guest") })
          }`}
          pills={
            <>
              <StatusPill label={humanize(d.status)} color={COLOR[d.status]} />
              <StatusPill label={t("mobile.admin.donations.net", "Net {amount}", { amount: formatMoney(d.netCents, d.currency) })} color={a.color} />
              {d.refundedCents ? <StatusPill label={t("mobile.admin.donations.refunded", "Refunded {amount}", { amount: formatMoney(d.refundedCents, d.currency) })} color={statusColors.neutral} /> : null}
            </>
          }
          meta={[timeAgo(d.createdAt), d.message ? `“${d.message}”` : null, d.availableAt ? t("mobile.admin.donations.withdrawable", "withdrawable {date}", { date: t.date(d.availableAt) }) : null].filter(Boolean).join(" · ")}
          emoji="💝"
          gradient={[a.color, a.deep]}
          onPress={() => setOpen(d)}
        />
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={list.isPending ? <LoadingView /> : list.isError ? <ErrorView error={list.error} onRetry={() => list.refetch()} /> : <EmptyState emoji="💝" title={t("mobile.admin.donations.emptyTitle", "No donations here")} message={t("mobile.admin.donations.emptyHint", "Successful Stripe donations appear here.")} color={a.color} />}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
    <DonationSheet d={open} onClose={() => setOpen(null)} />
    </>
  );
}
