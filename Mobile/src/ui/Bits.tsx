/**
 * Small Design.md building blocks: stat tile, status pill, section header,
 * divided group heading, icon circle button.
 */
import { Pressable, View } from "react-native";
import { useT } from "@/lib/i18n";
import { alpha, hitSlopFor, statusTextFor, useStatusColors, useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Icon, type IconName } from "./Icon";

/* ── Stat tile (§7): emoji, value over label; compact, 2–3 per row ── */
export interface StatTileProps {
  emoji: string;
  value: string | number;
  label: string;
  color: string;
  onPress?: () => void;
  /** Growth shown as a green "+N" next to the value (hidden when 0 or missing). */
  delta?: number;
}

export function StatTile({ emoji, value, label, color, onPress, delta }: StatTileProps) {
  const { colors, spacing, radius, typography, motion, tint } = useTheme();
  const status = useStatusColors();
  const t = useT();
  const deltaText = delta && delta > 0 ? `+${t.number(delta)}` : null;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : "text"}
      accessibilityLabel={deltaText ? `${value} ${label}, ${deltaText}` : `${value} ${label}`}
      style={({ pressed }) => ({
        flex: 1,
        minWidth: 96,
        minHeight: onPress ? 44 : undefined,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm + spacing.xxs,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: alpha(color, tint.border),
        backgroundColor: colors.surface,
        transform: [{ scale: pressed ? motion.pressScale.button : 1 }],
      })}
    >
      <AppText style={{ fontSize: 20, lineHeight: 26 }} accessibilityElementsHidden importantForAccessibility="no">
        {emoji}
      </AppText>
      <View style={{ flexShrink: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: spacing.xs, flexWrap: "wrap" }}>
          <AppText style={[typography.stat, { fontVariant: ["tabular-nums"] }]}>{value}</AppText>
          {deltaText ? (
            <AppText variant="pill" style={{ color: status.text.success, fontVariant: ["tabular-nums"] }}>
              {deltaText}
            </AppText>
          ) : null}
        </View>
        {/* Two lines: three tiles share a phone row, so longer labels ("Reports closed (7d)") must wrap, not truncate. */}
        <AppText variant="micro" tone="muted" numberOfLines={2} style={{ fontWeight: "600", letterSpacing: 0 }}>
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

/* ── Status pill (§7): tinted background, dot, 11 bold label ── */
export function StatusPill({ label, color }: { label: string; color: string }) {
  const { spacing, radius, scheme, typography, tint } = useTheme();
  // statusColors.* fills are swapped for their readable text variant (AA in both schemes).
  const text = statusTextFor(color, scheme);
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
        backgroundColor: alpha(color, tint.status),
      }}
    >
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
      <AppText style={[typography.pill, { color: text }]}>{label}</AppText>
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
        <Pressable onPress={onAction} accessibilityRole="link" accessibilityLabel={actionLabel} hitSlop={spacing.md} style={{ paddingVertical: spacing.xs }}>
          <AppText variant="label" style={{ color: color ?? colors.brand, fontWeight: "700" }}>
            {actionLabel} ›
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

/* ── Divided group heading (§8): UPPERCASE 12 label in the colour, rule, muted count ── */
export function GroupHeading({ label, count, color }: { label: string; count?: number; color: string }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} accessibilityRole="header">
      <AppText variant="group" style={{ color, textTransform: "uppercase" }}>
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
  /** "plain" sits on surface; "glass" sits on a header wash; "media" sits on a photo / video. */
  tone?: "plain" | "glass" | "media";
  badge?: number;
  disabled?: boolean;
  /** Toggle buttons (mute, follow…): exposes the selected state. */
  selected?: boolean;
}

const ICON_BUTTON = 36;

export function IconButton({ icon, label, onPress, color, tone = "plain", badge, disabled, selected }: IconButtonProps) {
  const { colors, radius, motion } = useTheme();
  const t = useT();
  const bg = { plain: colors.surface, glass: colors.glass, media: colors.glassOnMedia }[tone];
  const fg = color ?? (tone === "media" ? colors.onHero : colors.text);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={badge ? t("mobile.ui.iconBadgeA11y", "{label}, {count} new", { label, count: t.number(badge) }) : label}
      accessibilityState={{ disabled: !!disabled, selected }}
      hitSlop={hitSlopFor(ICON_BUTTON)}
      style={({ pressed }) => ({
        width: ICON_BUTTON,
        height: ICON_BUTTON,
        borderRadius: radius.pill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: bg,
        borderWidth: tone === "plain" ? 1 : 0,
        borderColor: colors.border,
        opacity: disabled ? motion.disabledOpacity : 1,
        transform: [{ scale: pressed ? motion.pressScale.icon : 1 }],
      })}
    >
      <Icon name={icon} size={20} color={fg} />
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
          <AppText style={{ fontSize: 11, lineHeight: 13, fontWeight: "700", color: colors.onDanger }}>
            {badge > 99 ? "99+" : badge}
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
}
