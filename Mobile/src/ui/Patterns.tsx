/**
 * Design.md pattern pieces that screens kept rebuilding by hand:
 * date tile (§7), capacity / progress bar (§11), read-only field (§10),
 * picture choice cards (§6), small action pill (§5).
 */
import { Pressable, View } from "react-native";
import { alpha, hitSlopFor, mix, readableText, statusColors, usePageColor, useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Emoji } from "./Emoji";
import { Icon, type IconName } from "./Icon";

/* ── Date tile (§7): white rounded box, coloured month band, big day, tiny weekday ── */
export interface DateTileProps {
  /** Pre-formatted, e.g. t.date(d, { month: "short" }) → shown UPPERCASE. */
  month: string;
  day: string | number;
  weekday?: string;
  /** Month band fill (must carry white text, e.g. area.strong). */
  color: string;
  size?: number;
  /** Dark backing and white text, so it reads on any photo. */
  onMedia?: boolean;
}

export function DateTile({ month, day, weekday, color, size = 56, onMedia }: DateTileProps) {
  const { colors, radius, typography } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={[weekday, day, month].filter(Boolean).join(" ")}
      style={{
        width: size,
        borderRadius: radius.tile,
        overflow: "hidden",
        backgroundColor: onMedia ? colors.scrim : colors.surface,
        borderWidth: onMedia ? 0 : 1,
        borderColor: colors.border,
      }}
    >
      <View style={{ backgroundColor: color, paddingVertical: 2, alignItems: "center" }}>
        <AppText style={[typography.pill, { letterSpacing: 0.8, color: colors.onHero, textTransform: "uppercase" }]}>{month}</AppText>
      </View>
      <View style={{ alignItems: "center", paddingTop: 2, paddingBottom: 4 }}>
        <AppText style={{ fontSize: Math.round(size * 0.4), lineHeight: Math.round(size * 0.48), fontWeight: "700", fontVariant: ["tabular-nums"], color: onMedia ? colors.onHero : colors.text }}>{day}</AppText>
        {weekday ? (
          <AppText style={[typography.pill, { letterSpacing: 0.6, color: onMedia ? colors.onHeroMuted : colors.textMuted, textTransform: "uppercase" }]}>{weekday}</AppText>
        ) : null}
      </View>
    </View>
  );
}

/* ── Progress / capacity bar (§11): green < 70%, amber to 90%, red above ── */
export interface ProgressBarProps {
  /** 0–1. */
  value: number;
  /** Fixed colour; otherwise capacity colours (green / amber / red). */
  color?: string;
  height?: number;
  /** Spoken label, e.g. "23 of 40 places taken". */
  accessibilityLabel?: string;
}

export function ProgressBar({ value, color, height = 6, accessibilityLabel }: ProgressBarProps) {
  const { colors, radius } = useTheme();
  const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const fill = color ?? (v < 0.7 ? statusColors.success : v <= 0.9 ? statusColors.warning : statusColors.danger);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }}
      style={{ height, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt, overflow: "hidden" }}
    >
      <View style={{ width: `${v * 100}%`, height: "100%", borderRadius: radius.pill, backgroundColor: fill }} />
    </View>
  );
}

/* ── Read-only field (§10): fields that can't be changed show the reason ── */
export interface ReadOnlyFieldProps {
  label: string;
  value: string;
  /** Why it can't change ("Set when the group was created — it can't be changed."). */
  reason?: string;
  icon?: IconName;
}

export function ReadOnlyField({ label, value, reason, icon = "lock-outline" }: ReadOnlyFieldProps) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View style={{ gap: spacing.xs + spacing.xxs }} accessible accessibilityLabel={[label, value, reason].filter(Boolean).join(". ")}>
      <AppText variant="fieldLabel" tone="muted">
        {label}
      </AppText>
      <View
        style={{
          minHeight: 52,
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.sm,
          paddingHorizontal: spacing.md,
          borderRadius: radius.lg,
          borderWidth: 1.5,
          borderStyle: "dashed",
          borderColor: colors.border,
          backgroundColor: colors.surfaceAlt,
        }}
      >
        <AppText style={{ flex: 1 }}>
          {value}
        </AppText>
        <Icon name={icon} size={18} color={colors.textSubtle} />
      </View>
      {reason ? (
        <AppText variant="caption" tone="muted">
          {reason}
        </AppText>
      ) : null}
    </View>
  );
}

/* ── Picture choice cards (§6): 2–3 options that matter ── */
export interface PictureChoiceOption<T extends string> {
  value: T;
  emoji: string;
  title: string;
  hint?: string;
}

export interface PictureChoiceProps<T extends string> {
  options: readonly PictureChoiceOption<T>[];
  value: T | null | undefined;
  onChange: (value: T) => void;
  /** Area colour for the selected border / tint / ✓ badge. */
  color: string;
  accessibilityLabel?: string;
}

export function PictureChoice<T extends string>({ options, value, onChange, color, accessibilityLabel }: PictureChoiceProps<T>) {
  const { colors, spacing, radius, scheme, motion, tint } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel} style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on, selected: on }}
            accessibilityLabel={o.hint ? `${o.title}. ${o.hint}` : o.title}
            style={({ pressed }) => ({
              flexGrow: 1,
              flexBasis: 140,
              minHeight: 44,
              gap: spacing.xs,
              padding: spacing.md,
              borderRadius: radius.lg,
              borderWidth: on ? 2 : 1,
              borderColor: on ? color : colors.border,
              backgroundColor: on ? alpha(color, tint.washStrong) : colors.surface,
              transform: [{ scale: pressed ? motion.pressScale.card : 1 }],
            })}
          >
            <Emoji size="lg" color={on ? readableText(color, scheme) : colors.textMuted}>
              {o.emoji}
            </Emoji>
            <AppText variant="cardTitle" style={on ? { color: readableText(color, scheme) } : undefined}>
              {o.title}
            </AppText>
            {o.hint ? (
              <AppText variant="caption" tone="muted">
                {o.hint}
              </AppText>
            ) : null}
            {on ? (
              <View
                style={{
                  position: "absolute",
                  top: spacing.sm,
                  right: spacing.sm,
                  width: 22,
                  height: 22,
                  borderRadius: 11,
                  backgroundColor: color,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Icon name="check" size={14} color={colors.onHero} />
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/* ── Small action pill (§5): color+"1A", icon, 13 bold label in the colour ── */
export interface PillButtonProps {
  label: string;
  icon?: IconName;
  color: string;
  onPress: () => void;
  disabled?: boolean;
  /** Spoken label when it differs from the visible one. */
  accessibilityLabel?: string;
}

const PILL_HEIGHT = 32;

export function PillButton({ label, icon, color, onPress, disabled, accessibilityLabel }: PillButtonProps) {
  const { colors, spacing, radius, scheme, typography, motion, tint } = useTheme();
  const fg = readableText(color, scheme);
  const colored = usePageColor();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      hitSlop={hitSlopFor(PILL_HEIGHT)}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        gap: spacing.xs,
        minHeight: PILL_HEIGHT,
        paddingHorizontal: spacing.md,
        borderRadius: radius.pill,
        backgroundColor: colored ? mix(colors.surface, color, 0.18) : alpha(color, tint.action),
        opacity: disabled ? motion.disabledOpacity : 1,
        transform: [{ scale: pressed ? motion.pressScale.pill : 1 }],
      })}
    >
      {icon ? <Icon name={icon} size={16} color={fg} /> : null}
      <AppText style={[typography.chip, { color: colored ? colors.text : fg }]}>{label}</AppText>
    </Pressable>
  );
}
