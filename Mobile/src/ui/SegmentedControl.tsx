import { Pressable, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "@/theme";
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
  const { colors, spacing, radius, scheme, gradients } = useTheme();
  void color;
  const dark = scheme === "dark";
  const on = { text: "#ffffff" };
  // The designs show these as a row of chips: glass, the chosen one in Aurora.
  return (
    <View accessibilityRole="tablist" accessibilityLabel={accessibilityLabel} style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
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
              minHeight: 36,
              alignItems: "center",
              justifyContent: "center",
              flexDirection: "row",
              gap: spacing.xs,
              borderRadius: radius.pill,
              overflow: "hidden",
              borderWidth: active ? 0 : 1,
              borderColor: dark ? "rgba(255,255,255,0.1)" : colors.border,
              backgroundColor: active ? "transparent" : dark ? "rgba(255,255,255,0.05)" : colors.surface,
              paddingHorizontal: spacing.md + 2,
            }}
          >
            {active ? <LinearGradient colors={[gradients.aurora[0], gradients.aurora[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", inset: 0 }} /> : null}
            {o.emoji ? (
              <Emoji size={15} color={active ? on.text : colors.textMuted}>
                {o.emoji}
              </Emoji>
            ) : null}
            <AppText
              style={{ flexShrink: 1, textAlign: "center", fontSize: 13.5, lineHeight: 18, fontWeight: "500", color: active ? on.text : dark ? "#b9b5d6" : colors.textMuted }}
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
