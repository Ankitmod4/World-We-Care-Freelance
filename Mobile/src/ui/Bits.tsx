/**
 * Small Design.md building blocks: stat tile, status pill, section header,
 * divided group heading, icon circle button.
 */
import { Pressable, View } from "react-native";
import { useT } from "@/lib/i18n";
import { alpha, useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Icon, type IconName } from "./Icon";

/* ── Stat tile (§7): emoji, value over label; compact, 2–3 per row ── */
export interface StatTileProps {
  emoji: string;
  value: string | number;
  label: string;
  color: string;
  onPress?: () => void;
}

export function StatTile({ emoji, value, label, color, onPress }: StatTileProps) {
  const { colors, spacing, radius } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : "text"}
      accessibilityLabel={`${value} ${label}`}
      style={({ pressed }) => ({
        flex: 1,
        minWidth: 96,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm + spacing.xxs,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: alpha(color, "40"),
        backgroundColor: colors.surface,
        transform: [{ scale: pressed ? 0.98 : 1 }],
      })}
    >
      <AppText style={{ fontSize: 20, lineHeight: 26 }} accessibilityElementsHidden importantForAccessibility="no">
        {emoji}
      </AppText>
      <View style={{ flexShrink: 1 }}>
        <AppText style={{ fontSize: 18, lineHeight: 22, fontWeight: "700", fontVariant: ["tabular-nums"] }}>{value}</AppText>
        <AppText variant="micro" tone="muted" numberOfLines={1} style={{ fontWeight: "600", letterSpacing: 0 }}>
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

/* ── Status pill (§7): tinted background, dot, 11 bold label ── */
export function StatusPill({ label, color }: { label: string; color: string }) {
  const { spacing, radius } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        gap: spacing.xs + spacing.xxs,
        paddingHorizontal: spacing.sm,
        paddingVertical: 3,
        borderRadius: radius.pill,
        backgroundColor: alpha(color, "22"),
      }}
    >
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
      <AppText style={{ fontSize: 11, lineHeight: 14, fontWeight: "700", color }}>{label}</AppText>
    </View>
  );
}

/* ── Section header (§8): 18 bold title + optional "See all ›" ── */
export interface SectionHeaderProps {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Readable colour for the action link. */
  color?: string;
}

export function SectionHeader({ title, actionLabel, onAction, color }: SectionHeaderProps) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
      <AppText variant="section" accessibilityRole="header" style={{ flex: 1 }}>
        {title}
      </AppText>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="link" hitSlop={spacing.md} style={{ paddingVertical: spacing.xs }}>
          <AppText variant="label" style={{ color: color ?? colors.brand, fontWeight: "700" }}>
            {actionLabel} ›
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

/* ── Divided group heading (§8): UPPERCASE label, rule, muted count ── */
export function GroupHeading({ label, count, color }: { label: string; count?: number; color: string }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} accessibilityRole="header">
      <AppText variant="micro" style={{ color, textTransform: "uppercase" }}>
        {label}
      </AppText>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
      {count !== undefined ? (
        <AppText variant="caption" tone="muted">
          {count}
        </AppText>
      ) : null}
    </View>
  );
}

/* ── Icon-only circle (§5): 36px, 1px border on surface, ≥44 touch area ── */
export interface IconButtonProps {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: string;
  /** "plain" sits on surface; "glass" sits on a wash/photo. */
  tone?: "plain" | "glass";
  badge?: number;
}

export function IconButton({ icon, label, onPress, color, tone = "plain", badge }: IconButtonProps) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={badge ? t("mobile.ui.iconBadgeA11y", "{label}, {count} new", { label, count: t.number(badge) }) : label}
      hitSlop={spacing.xs}
      style={({ pressed }) => ({
        width: 36,
        height: 36,
        borderRadius: radius.pill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: tone === "glass" ? colors.glass : colors.surface,
        borderWidth: tone === "glass" ? 0 : 1,
        borderColor: colors.border,
        transform: [{ scale: pressed ? 0.94 : 1 }],
      })}
    >
      <Icon name={icon} size={20} color={color ?? colors.text} />
      {badge ? (
        <View
          style={{
            position: "absolute",
            top: -3,
            right: -3,
            minWidth: 18,
            height: 18,
            paddingHorizontal: 4,
            borderRadius: 9,
            backgroundColor: colors.danger,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <AppText style={{ fontSize: 10, lineHeight: 12, fontWeight: "700", color: colors.onDanger }}>
            {badge > 99 ? "99+" : badge}
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
}
