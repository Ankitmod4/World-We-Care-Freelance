/**
 * Petition card for lists (browse, mine, Discover) plus the shared progress
 * bar and status helpers used by the petition screens.
 */
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useCountries } from "@/features/auth";
import { getT, useT } from "@/lib/i18n";
import { statusColors, useStatusColors, useTheme } from "@/theme";
import { AppText, Card, ProgressBar, StatusPill } from "@/ui";
import type { Content as C } from "@/types/api-types";
import { compact, daysLeft } from "../format";

/** Status / deadline label and colour for a petition (Design.md §7 status pill). */
export function petitionState(p: Pick<C.PetitionCard, "status" | "open" | "closesAt">): { label: string; color: string } {
  const t = getT();
  if (p.status === "PENDING") return { label: t("mobile.petitions.statusPending", "In review"), color: statusColors.warning };
  if (p.status === "REJECTED") return { label: t("mobile.petitions.statusRejected", "Not approved"), color: statusColors.danger };
  if (p.status === "CLOSED") return { label: t("mobile.petitions.statusClosed", "Closed"), color: statusColors.neutral };
  if (!p.open) return { label: t("mobile.petitions.statusEnded", "Ended"), color: statusColors.neutral };
  const d = daysLeft(p.closesAt);
  if (d === null) return { label: t("mobile.petitions.statusOpen", "Open"), color: statusColors.success };
  if (d <= 0) return { label: t("mobile.petitions.lastDay", "Last day"), color: statusColors.danger };
  return { label: t.plural("mobile.petitions.daysLeft", d, { one: "{count} day left", other: "{count} days left" }), color: d <= 7 ? statusColors.warning : statusColors.success };
}

/** The pill on "My petitions": "Approved · live", "Waiting for review", "Not approved", "Closed". */
export function petitionOwnerState(p: Pick<C.PetitionCard, "status" | "open">): { label: string; color: string } {
  const t = getT();
  if (p.status === "PENDING") return { label: t("mobile.petitions.ownerWaiting", "Waiting for review"), color: statusColors.warning };
  if (p.status === "REJECTED") return { label: t("mobile.petitions.statusRejected", "Not approved"), color: statusColors.danger };
  if (p.status === "CLOSED") return { label: t("mobile.petitions.statusClosed", "Closed"), color: statusColors.neutral };
  if (!p.open) return { label: t("mobile.petitions.statusEnded", "Ended"), color: statusColors.neutral };
  return { label: t("mobile.petitions.ownerLive", "Approved · live"), color: statusColors.success };
}

export interface PetitionProgressProps {
  count: number;
  goal: number | null;
  /** Taller bar + bigger numbers for the detail page. */
  large?: boolean;
}

/** Signatures toward the goal (or just the count when there is no goal). */
export function PetitionProgress({ count, goal, large }: PetitionProgressProps) {
  const { spacing, gold } = useTheme();
  const statusText = useStatusColors().text;
  const t = useT();
  const pct = goal ? Math.min(1, count / goal) : 0;
  const reached = !!goal && count >= goal;
  const label = goal
    ? t("mobile.petitions.progressOfGoal", "{count} of {goal} signatures", { count: t.number(count), goal: t.number(goal) })
    : t.plural("mobile.petitions.signaturesCount", count, { one: "{count} signature", other: "{count} signatures" });

  return (
    <View style={{ gap: spacing.sm }} accessible accessibilityLabel={reached ? t("mobile.petitions.goalReachedA11y", "{label}. Goal reached", { label }) : label}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: spacing.xs, flexWrap: "wrap" }}>
        <AppText variant="stat" style={{ color: gold, fontVariant: ["tabular-nums"] }}>
          {large ? t.number(count) : compact(count)}
        </AppText>
        <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
          {goal
            ? t("mobile.petitions.ofGoalSignatures", "of {goal} signatures", { goal: large ? t.number(goal) : compact(goal) })
            : t.plural("mobile.petitions.signatureWord", count, { one: "signature", other: "signatures" })}
        </AppText>
        {reached ? (
          <AppText variant="caption" style={{ fontWeight: "700", color: statusText.success }}>
            {t("mobile.petitions.goalReached", "Goal reached")}
          </AppText>
        ) : null}
      </View>
      {goal ? <ProgressBar value={Math.max(pct, count > 0 ? 0.03 : 0)} height={large ? 8 : 6} /> : null}
    </View>
  );
}

/** "Kenya" for a country id, once the country list has loaded. */
export function useCountryName(countryId: string | null | undefined): string | null {
  const countries = useCountries();
  if (!countryId) return null;
  return countries.data?.find((c) => c.id === countryId)?.name ?? null;
}

export interface PetitionCardProps {
  petition: C.PetitionCard;
  onPress?: () => void;
  /** "My petitions" look: owner status pill, "started 2 Dec", no bar. */
  mine?: boolean;
  /** Under the card's text (My petitions: "Close petition"). Kept outside the tappable area. */
  footer?: ReactNode;
}

/** Glass card: gold category label (or status pill), title, "7,842 of 10,000 · Kenya", gold bar. */
export function PetitionCard({ petition: p, onPress, mine, footer }: PetitionCardProps) {
  const { spacing, gold, typography } = useTheme();
  const t = useT();
  const country = useCountryName(p.countryId);
  const state = mine ? petitionOwnerState(p) : petitionState(p);
  const showState = mine || p.status !== "APPROVED" || !p.open;
  const count = p.goal
    ? t("mobile.petitions.countOfGoal", "{count} of {goal}", { count: t.number(p.signatureCount), goal: t.number(p.goal) })
    : t.plural("mobile.petitions.signaturesCount", p.signatureCount, { one: "{count} signature", other: "{count} signatures" });
  const meta = mine
    ? [
        p.goal
          ? t("mobile.petitions.progressOfGoal", "{count} of {goal} signatures", { count: t.number(p.signatureCount), goal: t.number(p.goal) })
          : t.plural("mobile.petitions.signaturesCount", p.signatureCount, { one: "{count} signature", other: "{count} signatures" }),
        t("mobile.petitions.startedOn", "started {date}", { date: t.date(p.createdAt, { day: "numeric", month: "short" }) }),
      ].join(" · ")
    : [count, country].filter(Boolean).join(" · ");
  const pct = p.goal ? Math.min(1, p.signatureCount / p.goal) : null;

  const body = (
    <View style={{ gap: spacing.sm }}>
      {showState ? (
        <StatusPill label={state.label} color={state.color} />
      ) : p.category ? (
        <AppText style={[typography.group, { fontSize: 11.5, color: gold, textTransform: "uppercase" }]}>{p.category.name}</AppText>
      ) : null}
      <View style={{ gap: spacing.xxs }}>
        <AppText style={{ fontSize: 16.5, lineHeight: 22, fontWeight: "600" }}>{p.title}</AppText>
        <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19 }}>
          {meta}
        </AppText>
      </View>
      {!mine && pct !== null ? (
        <View style={{ marginTop: spacing.xs }}>
          <ProgressBar value={Math.max(pct, p.signatureCount > 0 ? 0.03 : 0)} height={7} />
        </View>
      ) : null}
    </View>
  );
  const spoken = [p.title, t("mobile.petitions.toTarget", "To {target}", { target: p.target }), count, country, showState ? state.label : p.category?.name].filter(Boolean).join(". ");

  if (footer) {
    return (
      <Card padding={spacing.lg} style={{ gap: spacing.md }}>
        <Pressable onPress={onPress} disabled={!onPress} accessibilityRole="button" accessibilityLabel={spoken} style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
          {body}
        </Pressable>
        {footer}
      </Card>
    );
  }
  return (
    <Card onPress={onPress} padding={spacing.lg} accessibilityLabel={spoken}>
      {body}
    </Card>
  );
}
