/** Balance tiles and history rows shared by the money screens. */
import type { ReactNode } from "react";
import { View } from "react-native";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, StatTile, StatusPill } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";
import { donationStatusMeta, METHOD_META, money, payoutStatusMeta, shortDate } from "../format";

export function BalanceTiles({ balance }: { balance: PM.MoneyBalance }) {
  const a = useArea("money");
  const { spacing } = useTheme();
  const c = balance.currency;
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
        <StatTile emoji="💚" value={money(balance.availableCents, c)} label="Available" color={a.color} />
        <StatTile emoji="⏳" value={money(balance.onHoldCents, c)} label="On hold" color={statusColors.warning} />
      </View>
      <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
        <StatTile emoji="📨" value={money(balance.reservedCents, c)} label="Pending withdrawal" color={a.second} />
        <StatTile emoji="✅" value={money(balance.paidOutCents, c)} label="Paid out" color={statusColors.success} />
      </View>
    </View>
  );
}

function RowShell({ children, label }: { children: ReactNode; label: string }) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={{ padding: spacing.md, gap: spacing.xs, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }}
    >
      {children}
    </View>
  );
}

export function DonationRowItem({ row, side }: { row: PM.DonationRow; side: "given" | "received" }) {
  const a = useArea("money");
  const { spacing } = useTheme();
  const status = donationStatusMeta(row.status);
  const amount = side === "received" ? row.netCents : row.grossCents;
  const who =
    side === "given"
      ? row.causeTitle ?? row.recipientName ?? "World We Care"
      : row.isAnonymous || !row.donorName
        ? "Anonymous donor"
        : row.donorName;
  const sub = side === "given" ? (row.causeTitle && row.recipientName ? `to ${row.recipientName}` : null) : row.causeTitle ? `for ${row.causeTitle}` : null;
  const held = side === "received" && row.status === "SUCCEEDED" && row.availableAt && new Date(row.availableAt).getTime() > Date.now();
  const label = `${money(amount, row.currency)} ${side === "given" ? "to" : "from"} ${who}, ${status.label}, ${shortDate(row.createdAt)}`;

  return (
    <RowShell label={label}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <AppText style={{ fontSize: 20, lineHeight: 26 }} accessibilityElementsHidden importantForAccessibility="no">
          {side === "given" ? "💝" : "🎁"}
        </AppText>
        <View style={{ flex: 1 }}>
          <AppText variant="label" numberOfLines={2}>
            {who}
          </AppText>
          {sub ? (
            <AppText variant="caption" tone="muted" numberOfLines={1}>
              {sub}
            </AppText>
          ) : null}
        </View>
        <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700", color: a.text, fontVariant: ["tabular-nums"] }}>{money(amount, row.currency)}</AppText>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
        <StatusPill label={status.label} color={status.color} />
        <AppText variant="caption" tone="muted">
          {shortDate(row.createdAt)}
          {side === "received" && row.grossCents !== row.netCents ? ` · ${money(row.grossCents, row.currency)} before card fees` : ""}
        </AppText>
      </View>
      {row.refundedCents > 0 ? (
        <AppText variant="caption" style={{ color: statusColors.danger }}>
          −{money(row.refundedCents, row.currency)} refunded
        </AppText>
      ) : null}
      {held && row.availableAt ? (
        <AppText variant="caption" tone="muted">
          ⏳ Withdrawable from {shortDate(row.availableAt)}
        </AppText>
      ) : null}
      {row.message ? (
        <AppText variant="caption" tone="muted" style={{ fontStyle: "italic" }}>
          “{row.message}”
        </AppText>
      ) : null}
    </RowShell>
  );
}

export function PayoutRowItem({ row, onCancel, cancelling }: { row: PM.Payout; onCancel?: (row: PM.Payout) => void; cancelling?: boolean }) {
  const a = useArea("money");
  const { colors, spacing } = useTheme();
  const status = payoutStatusMeta(row.status);
  const method = METHOD_META[row.methodSnapshot.type];
  const label = `Withdrawal of ${money(row.amountCents, row.currency)}, ${status.label}, requested ${shortDate(row.requestedAt)}`;
  return (
    <View style={{ gap: spacing.xs }}>
      <RowShell label={label}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: alpha(a.color, "1F"), alignItems: "center", justifyContent: "center" }}>
            <AppText style={{ fontSize: 18, lineHeight: 22 }} accessibilityElementsHidden importantForAccessibility="no">
              {method?.emoji ?? "💸"}
            </AppText>
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="label" numberOfLines={1}>
              {row.methodSnapshot.label ?? method?.label ?? row.methodSnapshot.type}
            </AppText>
            <AppText variant="caption" tone="muted" numberOfLines={1}>
              {row.methodSnapshot.displayHint}
            </AppText>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700", color: a.text, fontVariant: ["tabular-nums"] }}>{money(row.netCents, row.currency)}</AppText>
            <AppText variant="micro" tone="muted" style={{ letterSpacing: 0 }}>
              you receive
            </AppText>
          </View>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
          <StatusPill label={status.label} color={status.color} />
          <AppText variant="caption" tone="muted">
            {money(row.amountCents, row.currency)} − {money(row.feeCents, row.currency)} fee · {shortDate(row.requestedAt)}
            {row.paidAt ? ` · paid ${shortDate(row.paidAt)}` : ""}
          </AppText>
        </View>
        {row.status === "REJECTED" && row.rejectionReason ? (
          <AppText variant="caption" style={{ color: colors.danger }}>
            Reason: {row.rejectionReason}
          </AppText>
        ) : null}
        {row.status === "PAID" && row.externalRef ? (
          <AppText variant="caption" tone="muted">
            Reference: {row.externalRef}
          </AppText>
        ) : null}
      </RowShell>
      {row.status === "REQUESTED" && onCancel ? (
        <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
          <Button
            title="Cancel request"
            variant="danger"
            size="sm"
            icon="close"
            loading={cancelling}
            onPress={() => onCancel(row)}
            accessibilityLabel={`Cancel the withdrawal request of ${money(row.amountCents, row.currency)}`}
          />
        </View>
      ) : null}
    </View>
  );
}
