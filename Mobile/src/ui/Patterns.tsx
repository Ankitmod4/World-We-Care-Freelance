/**
 * Design.md pattern pieces that screens kept rebuilding by hand:
 * date tile (§7), capacity / progress bar (§11), read-only field (§10),
 * picture choice cards (§6), small action pill (§5).
 */
import { Pressable, View } from "react-native";
import { alpha, hitSlopFor, statusColors, useTheme } from "@/theme";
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

export function DateTile({ month, day, weekday, color, size = 50, onMedia }: DateTileProps) {
  const { scheme, gold } = useTheme();
  void color;
  const dark = scheme === "dark";
  const small = weekday ?? month;
  return (
    <View
      accessible
      accessibilityLabel={[weekday, day, month].filter(Boolean).join(" ")}
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.28),
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: onMedia ? "rgba(20,18,45,0.78)" : dark ? "#3a2f60" : "#e6dcff",
        backgroundImage: onMedia ? undefined : dark ? "linear-gradient(135deg, #383060, #3f2d60)" : "linear-gradient(135deg, #e4ddff, #ecdbff)",
      }}
    >
      <AppText style={{ fontSize: Math.round(size * 0.36), lineHeight: Math.round(size * 0.42), fontWeight: "600", fontVariant: ["tabular-nums"], color: onMedia ? "#F0CB82" : gold }}>{day}</AppText>
      {small ? (
        <AppText style={{ fontSize: 10, lineHeight: 12, fontWeight: "500", letterSpacing: 0.5, color: onMedia ? "#F0CB82" : gold, textTransform: "uppercase" }}>{small}</AppText>
      ) : null}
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
  /** A second fill inside the first, from the left: a part of the whole (e.g. verified responders). 0–1 of the bar. */
  inner?: { value: number; color: string } | null;
}

export function ProgressBar({ value, color, height = 6, accessibilityLabel, inner }: ProgressBarProps) {
  const { colors, radius, scheme, gradients } = useTheme();
  const clamp = (x: number) => Math.max(0, Math.min(1, Number.isFinite(x) ? x : 0));
  const v = clamp(value);
  const iv = inner ? Math.min(v, clamp(inner.value)) : 0;
  // Gold, like the designs; only a warning colour passed on purpose changes it.
  const warn = color === statusColors.danger || color === statusColors.warning ? color : null;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }}
      style={{ height, borderRadius: radius.pill, backgroundColor: scheme === "dark" ? "rgba(255,255,255,0.08)" : colors.surfaceAlt, overflow: "hidden" }}
    >
      <View
        style={{
          width: `${v * 100}%`,
          height: "100%",
          borderRadius: radius.pill,
          backgroundColor: warn ?? gradients.gold[1],
          backgroundImage: warn ? undefined : `linear-gradient(90deg, ${gradients.gold[0]}, ${gradients.gold[1]})`,
        }}
      />
      {inner && iv > 0 ? (
        <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${iv * 100}%`, borderRadius: radius.pill, backgroundColor: inner.color }} />
      ) : null}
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
  const { colors, spacing, radius, scheme, motion, gold } = useTheme();
  void color;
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
              borderWidth: 1,
              borderColor: on ? alpha(colors.accent, scheme === "dark" ? "aa" : "dd") : scheme === "dark" ? "rgba(255,255,255,0.1)" : colors.border,
              backgroundColor: on ? alpha(colors.accent, scheme === "dark" ? "12" : "14") : scheme === "dark" ? "rgba(255,255,255,0.045)" : colors.surface,
              transform: [{ scale: pressed ? motion.pressScale.card : 1 }],
            })}
          >
            <Emoji size="lg" color={gold}>
              {o.emoji}
            </Emoji>
            <AppText variant="cardTitle">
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
                  backgroundColor: colors.accent,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Icon name="check" size={14} color={colors.onAccent} />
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
  const { colors, spacing, radius, scheme, typography, motion, gold } = useTheme();
  void color;
  const dark = scheme === "dark";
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
        borderWidth: 1,
        borderColor: dark ? "rgba(255,255,255,0.1)" : colors.border,
        backgroundColor: dark ? "rgba(255,255,255,0.05)" : colors.surface,
        opacity: disabled ? motion.disabledOpacity : 1,
        transform: [{ scale: pressed ? motion.pressScale.pill : 1 }],
      })}
    >
      {icon ? <Icon name={icon} size={16} color={gold} /> : null}
      <AppText style={[typography.chip, { color: dark ? "#d6d2ee" : colors.text }]}>{label}</AppText>
    </Pressable>
  );
}
