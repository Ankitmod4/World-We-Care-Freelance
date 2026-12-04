import { Pressable, View } from "react-native";
import { usePageColor, useSoftLook, useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Emoji } from "./Emoji";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  /** Icon before the label. */
  emoji?: string;
  /** Small count shown after the label. */
  count?: number;
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Fill of the active option (must carry white text). */
  color: string;
  accessibilityLabel?: string;
}

/**
 * Full-width pill track; the active option is filled with the area colour
 * (Design.md §6). Options that don't fit on one row move to the next one, so
 * labels are never cut.
 */
export function SegmentedControl<T extends string>({ options, value, onChange, color, accessibilityLabel }: SegmentedControlProps<T>) {
  const { colors, spacing, radius } = useTheme();
  // A soft tint on coloured pages, so the page's main button stays the strongest thing on it.
  const soft = useSoftLook()(color);
  const on = usePageColor() ? soft : { fill: color, text: colors.onHero };
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        padding: 3,
        gap: 3,
        borderRadius: 22,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
      }}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={o.count !== undefined ? `${o.label}, ${o.count}` : o.label}
            // 38pt option + the track's 3pt padding on each side = a 44pt target.
            hitSlop={{ top: 3, bottom: 3 }}
            style={{
              flexGrow: 1,
              minHeight: 38,
              alignItems: "center",
              justifyContent: "center",
              flexDirection: "row",
              gap: spacing.xs,
              borderRadius: radius.pill,
              backgroundColor: active ? on.fill : "transparent",
              paddingHorizontal: spacing.sm,
            }}
          >
            {o.emoji ? (
              <Emoji size={15} color={active ? on.text : colors.textMuted}>
                {o.emoji}
              </Emoji>
            ) : null}
            <AppText
              style={{ flexShrink: 1, textAlign: "center", fontSize: 13, lineHeight: 18, fontWeight: active ? "700" : "600", color: active ? on.text : colors.textMuted }}
            >
              {o.label}
            </AppText>
            {o.count !== undefined ? (
              <AppText style={{ fontSize: 12, lineHeight: 16, color: active ? on.text : colors.textSubtle }}>
                {o.count}
              </AppText>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}
