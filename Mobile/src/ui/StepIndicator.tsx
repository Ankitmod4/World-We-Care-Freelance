import { View } from "react-native";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";

export interface StepIndicatorProps {
  steps: string[];
  /** Zero-based index of the current step. */
  current: number;
}

/** Progress bars with numbered labels for multi-step forms ("1 Account · 2 Profile"). */
export function StepIndicator({ steps, current }: StepIndicatorProps) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const dot = spacing.lg + spacing.xxs; // 18

  return (
    <View
      style={{ flexDirection: "row", gap: spacing.md }}
      accessibilityRole="progressbar"
      accessibilityLabel={t("mobile.ui.stepOf", "Step {step} of {steps}: {label}", { step: current + 1, steps: steps.length, label: steps[current] ?? "" })}
      accessibilityValue={{ min: 1, max: steps.length, now: current + 1 }}
    >
      {steps.map((label, i) => {
        const active = i <= current;
        return (
          <View key={label} style={{ flex: 1, gap: spacing.sm }}>
            <View
              style={{
                height: spacing.xs,
                borderRadius: radius.pill,
                backgroundColor: active ? colors.brand : colors.border,
              }}
            />
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <View
                style={{
                  width: dot,
                  height: dot,
                  borderRadius: radius.pill,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: active ? colors.brand : colors.surfaceMuted,
                  borderWidth: active ? 0 : 1,
                  borderColor: colors.border,
                }}
              >
                <AppText variant="caption" style={{ fontWeight: "700", color: active ? colors.onBrand : colors.textMuted }}>
                  {t.number(i + 1)}
                </AppText>
              </View>
              <AppText variant="caption" tone={i === current ? "default" : "muted"} style={{ fontWeight: i === current ? "700" : "400" }}>
                {label}
              </AppText>
            </View>
          </View>
        );
      })}
    </View>
  );
}
