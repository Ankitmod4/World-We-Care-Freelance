/** Balance card and history rows shared by the money screens (Midnight / Pearl designs). */
import type { ReactNode } from "react";
import { View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { getT, useT } from "@/lib/i18n";
import { fonts, useStatusColors, useTheme } from "@/theme";
import { AppText, Button, IconTile, StatTile, StatusPill, type IconName } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";
import { donationStatusMeta, METHOD_META, money, moneyShort, payoutStatusMeta, shortDate } from "../format";

/** "28 Nov" this year, "28 Nov 2025" otherwise. */
export function dayMonth(iso: string): string {
  const sameYear = new Date(iso).getFullYear() === new Date().getFullYear();
  return getT().date(iso, sameYear ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
}

/** Icon for each payout method type (no brand logos in the icon set). */
export const METHOD_ICON: Record<PM.PayoutMethodType, IconName> = {
  PAYPAL: "alternate-email",
  BANK: "account-balance",
  WISE: "public",
  CHECK: "mail-outline",
};

/** Small breakdown: available / on hold / pending withdrawal / paid out. */
export function BalanceTiles({ balance }: { balance: PM.MoneyBalance }) {
  const { spacing } = useTheme();
  const t = useT();
  const c = balance.currency;
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
        <StatTile emoji="💚" value={money(balance.availableCents, c)} label={t("mobile.money.available", "Available")} color="" />
        <StatTile emoji="⏳" value={money(balance.onHoldCents, c)} label={t("mobile.money.onHold", "On hold")} color="" />
      </View>
      <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
        <StatTile emoji="📨" value={money(balance.reservedCents, c)} label={t("mobile.money.pendingWithdrawal", "Pending withdrawal")} color="" />
        <StatTile emoji="✅" value={money(balance.paidOutCents, c)} label={t("mobile.money.paidOut", "Paid out")} color="" />
      </View>
    </View>
  );
}

/** Violet → orchid card: gold "AVAILABLE TO WITHDRAW", big serif amount, a line, optional action. */
export function MoneyHero({ amount, line, children }: { amount: string; line?: string | null; children?: ReactNode }) {
  const { spacing, gradients, gold, typography, scheme } = useTheme();
  const t = useT();
  return (
    <View style={{ borderRadius: 24, boxShadow: scheme === "dark" ? "0 18px 40px -18px rgba(150,100,255,0.55)" : "0 18px 40px -18px rgba(103,72,233,0.45)" }}>
      <LinearGradient
        colors={[gradients.money[0], gradients.money[1]]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ borderRadius: 24, overflow: "hidden", paddingHorizontal: spacing.lg + 2, paddingTop: spacing.lg + 4, paddingBottom: spacing.lg + 2, gap: spacing.xs }}
      >
        {/* soft orchid glow, top right */}
        <View pointerEvents="none" style={{ position: "absolute", top: -60, right: -50, width: 200, height: 200, borderRadius: 100, backgroundColor: "rgba(255,170,200,0.22)", filter: "blur(30px)" }} />
        <View accessible accessibilityLabel={t("mobile.money.availableA11y", "Available to withdraw: {amount}", { amount })} style={{ gap: spacing.xs }}>
          <AppText style={[typography.group, { fontSize: 11.5, color: scheme === "dark" ? gold : "#F0CB82", textTransform: "uppercase" }]}>
            {t("mobile.money.availableToWithdraw", "Available to withdraw")}
          </AppText>
          <AppText style={{ fontFamily: fonts.display, fontWeight: "700", fontSize: 44, lineHeight: 52, color: "#ffffff", fontVariant: ["tabular-nums"] }}>{amount}</AppText>
        </View>
        {line ? <AppText style={{ fontSize: 14.5, lineHeight: 20, color: "rgba(255,255,255,0.88)" }}>{line}</AppText> : null}
        {children ? <View style={{ marginTop: spacing.md }}>{children}</View> : null}
      </LinearGradient>
    </View>
  );
}

/** One history line: violet tile with a gold icon, title, sub-line, amount (mint when money comes in). */
export function MoneyRow({
  icon,
  title,
  sub,
  amount,
  incoming,
  extra,
  divider,
  accessibilityLabel,
}: {
  icon: IconName;
  title: string;
  sub?: string | null;
  amount: string;
  incoming?: boolean;
  extra?: ReactNode;
  divider?: boolean;
  accessibilityLabel: string;
}) {
  const { colors, spacing, scheme } = useTheme();
  const tones = useStatusColors();
  return (
    <View style={{ paddingVertical: spacing.md, gap: spacing.sm, borderBottomWidth: divider ? 1 : 0, borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.08)" : colors.border }}>
      <View accessible accessibilityLabel={accessibilityLabel} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <IconTile icon={icon} size={46} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "600" }}>{title}</AppText>
          {sub ? (
            <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 18 }}>
              {sub}
            </AppText>
          ) : null}
        </View>
        <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700", color: incoming ? tones.text.success : colors.text, fontVariant: ["tabular-nums"] }}>{amount}</AppText>
      </View>
      {extra ? <View style={{ paddingLeft: 46 + spacing.md, gap: spacing.xs }}>{extra}</View> : null}
    </View>
  );
}

export function DonationRowItem({ row, side, divider }: { row: PM.DonationRow; side: "given" | "received"; divider?: boolean }) {
  const { spacing } = useTheme();
  const tones = useStatusColors();
  const t = useT();
  const status = donationStatusMeta(row.status);
  const statusLabel = t.msg(status.label);
  const amount = side === "received" ? row.netCents : row.grossCents;
  /** A place bought on a paid course (Education part 3), not a gift. The server's cause is "Course: <title>". */
  const coursePlace = row.purpose === "COURSE_FEE";
  const courseTitle = coursePlace && row.causeTitle ? row.causeTitle.replace(/^Course:\s*/, "") : null;
  const who =
    side === "given"
      ? row.causeTitle ?? row.recipientName ?? "World We Care"
      : row.isAnonymous || !row.donorName
        ? t("mobile.money.anonymousDonor", "Anonymous donor")
        : row.donorName;
  const title = coursePlace
    ? courseTitle
      ? t("mobile.edu.pay.coursePlaceRow", "Course place · {name}", { name: courseTitle })
      : t("mobile.edu.pay.coursePlace", "Course place")
    : side === "given"
      ? t("mobile.money.giftTo", "Gift · {name}", { name: who })
      : t("mobile.money.receivedFor", "Received · {name}", { name: row.causeTitle ?? who });
  const held = side === "received" && row.status === "SUCCEEDED" && row.availableAt && new Date(row.availableAt).getTime() > Date.now();
  const sub = [
    side === "received" && row.causeTitle ? who : side === "given" && row.causeTitle && row.recipientName ? t("mobile.money.toRecipient", "to {name}", { name: row.recipientName }) : null,
    dayMonth(row.createdAt),
    held && row.availableAt ? t("mobile.money.onHoldUntil", "on hold until {date}", { date: dayMonth(row.availableAt) }) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const labelVars = { amount: money(amount, row.currency), who, status: statusLabel, date: shortDate(row.createdAt) };
  const feeNote =
    side === "received" && row.grossCents !== row.netCents ? t("mobile.money.beforeCardFeesShort", "{amount} before card fees", { amount: money(row.grossCents, row.currency) }) : null;
  const label =
    side === "given"
      ? t("mobile.money.givenRowA11y", "{amount} to {who}, {status}, {date}", labelVars)
      : t("mobile.money.receivedRowA11y", "{amount} from {who}, {status}, {date}", labelVars);
  const sign = side === "received" ? "+" : "−";
  const extra =
    row.status !== "SUCCEEDED" || row.refundedCents > 0 || row.message ? (
      <>
        {row.status !== "SUCCEEDED" ? <StatusPill label={statusLabel} color={tones.fill[status.tone]} /> : null}
        {row.refundedCents > 0 ? (
          <AppText variant="caption" style={{ color: tones.text.danger }}>
            {t("mobile.money.refunded", "−{amount} refunded", { amount: money(row.refundedCents, row.currency) })}
          </AppText>
        ) : null}
        {row.message ? (
          <AppText variant="caption" tone="muted" style={{ fontStyle: "italic", marginTop: spacing.xxs }}>
            “{row.message}”
          </AppText>
        ) : null}
      </>
    ) : null;

  return <MoneyRow icon={side === "received" ? "volunteer-activism" : "favorite-border"} title={title} sub={sub} amount={`${sign}${moneyShort(amount, row.currency)}`} incoming={side === "received"} extra={extra} divider={divider} accessibilityLabel={feeNote ? `${label}. ${feeNote}` : label} />;
}

/** A withdrawal in the money history ("Withdrawal to M-Pesa", "−$600"). */
export function WithdrawalRowItem({ row, divider }: { row: PM.Payout; divider?: boolean }) {
  const tones = useStatusColors();
  const t = useT();
  const status = payoutStatusMeta(row.status);
  const method = METHOD_META[row.methodSnapshot.type];
  const methodName = row.methodSnapshot.label ?? (method ? t.msg(method.label) : row.methodSnapshot.type);
  const label = t("mobile.money.payoutRowA11y", "Withdrawal of {amount}, {status}, requested {date}", {
    amount: money(row.amountCents, row.currency),
    status: t.msg(status.label),
    date: shortDate(row.requestedAt),
  });
  return (
    <MoneyRow
      icon="account-balance-wallet"
      title={t("mobile.money.withdrawalTo", "Withdrawal to {method}", { method: methodName })}
      sub={dayMonth(row.paidAt ?? row.requestedAt)}
      amount={`−${moneyShort(row.amountCents, row.currency)}`}
      extra={row.status !== "PAID" ? <StatusPill label={t.msg(status.label)} color={tones.fill[status.tone]} /> : null}
      divider={divider}
      accessibilityLabel={label}
    />
  );
}

/** A withdrawal request on the Withdraw page: amount, "Requested 26 Nov · paid 28 Nov", status, cancel. */
export function PayoutRowItem({ row, onCancel, cancelling, divider }: { row: PM.Payout; onCancel?: (row: PM.Payout) => void; cancelling?: boolean; divider?: boolean }) {
  const { colors } = useTheme();
  const tones = useStatusColors();
  const t = useT();
  const status = payoutStatusMeta(row.status);
  const statusLabel = t.msg(status.label);
  const method = METHOD_META[row.methodSnapshot.type];
  const methodName = row.methodSnapshot.label ?? (method ? t.msg(method.label) : row.methodSnapshot.type);
  const label = t("mobile.money.payoutRowA11y", "Withdrawal of {amount}, {status}, requested {date}", {
    amount: money(row.amountCents, row.currency),
    status: statusLabel,
    date: shortDate(row.requestedAt),
  });
  const sub = [
    t("mobile.money.requestedOn", "Requested {date}", { date: dayMonth(row.requestedAt) }),
    row.paidAt ? t("mobile.money.paidOnShort", "paid {date}", { date: dayMonth(row.paidAt) }) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <MoneyRow
      icon="account-balance-wallet"
      title={moneyShort(row.amountCents, row.currency)}
      sub={sub}
      amount=""
      divider={divider}
      accessibilityLabel={label}
      extra={
        <>
          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            {row.status !== "PAID" ? <StatusPill label={statusLabel} color={tones.fill[status.tone]} /> : null}
            <AppText variant="caption" tone="muted">
              {t("mobile.money.payoutNetLine", "{method} · you receive {net} after the {fee} fee", { method: methodName, net: money(row.netCents, row.currency), fee: money(row.feeCents, row.currency) })}
            </AppText>
          </View>
          {row.status === "REJECTED" && row.rejectionReason ? (
            <AppText variant="caption" style={{ color: colors.danger }}>
              {t("mobile.money.rejectionReason", "Reason: {reason}", { reason: row.rejectionReason })}
            </AppText>
          ) : null}
          {row.status === "PAID" && row.externalRef ? (
            <AppText variant="caption" tone="muted">
              {t("mobile.money.reference", "Reference: {ref}", { ref: row.externalRef })}
            </AppText>
          ) : null}
          {row.status === "REQUESTED" && onCancel ? (
            <View style={{ flexDirection: "row" }}>
              <Button
                title={t("mobile.money.cancelRequest", "Cancel request")}
                variant="danger"
                size="sm"
                loading={cancelling}
                onPress={() => onCancel(row)}
                accessibilityLabel={t("mobile.money.cancelRequestA11y", "Cancel the withdrawal request of {amount}", { amount: money(row.amountCents, row.currency) })}
              />
            </View>
          ) : null}
        </>
      }
    />
  );
}
