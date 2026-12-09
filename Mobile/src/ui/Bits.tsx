/**
 * Small Design.md building blocks: stat tile, status pill, section header,
 * divided group heading, icon circle button.
 */
import { Pressable, View, useWindowDimensions } from "react-native";
import { useT } from "@/lib/i18n";
import { alpha, hitSlopFor, readableText, statusTextFor, useStatusColors, useTheme } from "@/theme";
import { useCardLook } from "./Card";
import { AppText } from "./AppText";
import { Emoji } from "./Emoji";
import { Icon, type IconName } from "./Icon";

/* ── Stat tile (§7): icon + value over a full-width label; 2–3 per row ── */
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
  const { colors, spacing, typography, motion } = useTheme();
  const status = useStatusColors();
  const card = useCardLook();
  const t = useT();
  const { fontScale } = useWindowDimensions();
  void color;
  void emoji;
  const deltaText = delta && delta > 0 ? `+${t.number(delta)}` : null;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : "text"}
      accessibilityLabel={deltaText ? `${value} ${label}, ${deltaText}` : `${value} ${label}`}
      style={({ pressed }) => ({
        ...card,
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: 0,
        // Larger text settings get wider tiles, so the row drops to two (or one) instead of splitting words.
        minWidth: Math.round(92 * Math.max(1, fontScale)),
        minHeight: onPress ? 44 : undefined,
        gap: 2,
        alignItems: "center",
        paddingHorizontal: spacing.sm,
        paddingVertical: spacing.md + 2,
        borderRadius: 18,
        transform: [{ scale: pressed ? motion.pressScale.button : 1 }],
      })}
    >
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: spacing.xs }}>
        <AppText style={[typography.stat, { fontVariant: ["tabular-nums"], color: colors.text }]}>{value}</AppText>
        {deltaText ? (
          <AppText variant="pill" style={{ color: status.text.success, fontVariant: ["tabular-nums"] }}>
            {deltaText}
          </AppText>
        ) : null}
      </View>
      <AppText variant="caption" tone="muted" align="center" style={{ fontSize: 12.5 }}>
        {label}
      </AppText>
    </Pressable>
  );
}

/* ── Status pill (§7): tinted background, dot (or a category icon), 11 bold label ── */
export function StatusPill({ label, color, emoji }: { label: string; color: string; emoji?: string | null }) {
  const { spacing, radius, scheme, typography } = useTheme();
  // statusColors.* fills are swapped for their readable text variant (AA in both schemes).
  const text = readableText(statusTextFor(color, scheme), scheme);
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        maxWidth: "100%",
        gap: spacing.xs,
        paddingHorizontal: spacing.sm + 2,
        paddingVertical: 4,
        borderRadius: radius.pill,
        backgroundColor: alpha(color, scheme === "dark" ? "26" : "22"),
      }}
    >
      {emoji ? (
        <Emoji size={13} color={text}>
          {emoji}
        </Emoji>
      ) : null}
      <AppText style={[typography.pill, { fontSize: 12, lineHeight: 16, color: text, flexShrink: 1 }]}>{label}</AppText>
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
  /** Icon in front of the title. */
  emoji?: string | null;
}

export function SectionHeader({ title, actionLabel, onAction, color, emoji }: SectionHeaderProps) {
  const { spacing, gold, typography } = useTheme();
  void color;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
      {emoji ? (
        <Emoji size={14} color={gold}>
          {emoji}
        </Emoji>
      ) : null}
      <AppText accessibilityRole="header" style={[typography.group, { flex: 1, color: gold, textTransform: "uppercase" }]}>
        {title}
      </AppText>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="link" accessibilityLabel={actionLabel} hitSlop={spacing.md} style={{ paddingVertical: spacing.xs }}>
          <AppText variant="label" style={{ color: gold, fontWeight: "600", fontSize: 13 }}>
            {actionLabel}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

/* ── Group heading: small gold UPPERCASE label, muted count ── */
export function GroupHeading({ label, count, color, emoji }: { label: string; count?: number; color?: string; emoji?: string | null }) {
  const { spacing, gold, typography } = useTheme();
  void color;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} accessibilityRole="header">
      {emoji ? (
        <Emoji size={14} color={gold}>
          {emoji}
        </Emoji>
      ) : null}
      <AppText style={[typography.group, { color: gold, textTransform: "uppercase", flexShrink: 1 }]}>
        {count !== undefined ? `${label} · ${count}` : label}
      </AppText>
    </View>
  );
}

/* ── Icon-only square (header buttons): 38px glass, rounded 12, ≥44 touch area ── */
export interface IconButtonProps {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: string;
  /** "plain"/"glass" sit on the page; "media" sits on a photo / video. */
  tone?: "plain" | "glass" | "media";
  badge?: number;
  disabled?: boolean;
  /** Toggle buttons (mute, follow…): exposes the selected state. */
  selected?: boolean;
  /** Round instead of square (on photos and players). */
  round?: boolean;
}

const ICON_BUTTON = 36;

export function IconButton({ icon, label, onPress, color, tone = "plain", badge, disabled, selected, round }: IconButtonProps) {
  const { colors, motion, scheme } = useTheme();
  const t = useT();
  const dark = scheme === "dark";
  const media = tone === "media";
  const bg = media ? colors.glassOnMedia : dark ? "rgba(255,255,255,0.06)" : colors.surface;
  const fg = color ?? (media ? colors.onHero : colors.text);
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
        borderRadius: round || media ? ICON_BUTTON / 2 : 12,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: bg,
        borderWidth: media ? 0 : 1,
        borderColor: dark ? "rgba(255,255,255,0.1)" : colors.border,
        ...(dark || media ? null : { boxShadow: "0 4px 14px -8px rgba(59,42,122,0.25)" }),
        opacity: disabled ? motion.disabledOpacity : 1,
        transform: [{ scale: pressed ? motion.pressScale.icon : 1 }],
      })}
    >
      <Icon name={icon} size={19} color={fg} />
      {badge ? (
        <View
          style={{
            position: "absolute",
            top: -6,
            right: -6,
            minWidth: 19,
            height: 19,
            paddingHorizontal: 4,
            borderRadius: 10,
            backgroundColor: dark ? colors.accent : "#B1802C",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <AppText style={{ fontSize: 11, lineHeight: 13, fontWeight: "700", color: colors.onAccent }}>{badge > 99 ? "99+" : badge}</AppText>
        </View>
      ) : null}
    </Pressable>
  );
}
