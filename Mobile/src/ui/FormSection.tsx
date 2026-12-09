import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";
import { useCardLook } from "./Card";

export interface FormSectionProps {
  /** Shown in a 26px numbered circle (Design.md §10 "numbered steps"). Omit for an un-numbered card. */
  step?: number;
  title: string;
  hint?: string;
  /** Kept for older call sites; the number circle is gold. */
  color?: string;
  children: ReactNode;
}

export function FormSection({ step, title, hint, color, children }: FormSectionProps) {
  const { colors, spacing, gradients } = useTheme();
  const card = useCardLook();
  void color;
  return (
    <View style={{ ...card, padding: spacing.lg, gap: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        {step !== undefined ? (
          <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: gradients.gold[1], backgroundImage: `linear-gradient(135deg, ${gradients.gold[0]}, ${gradients.gold[1]})`, alignItems: "center", justifyContent: "center" }}>
            <AppText style={{ fontSize: 13, lineHeight: 16, fontWeight: "700", color: colors.onAccent }}>{step}</AppText>
          </View>
        ) : null}
        <AppText variant="cardTitle" accessibilityRole="header" style={{ flex: 1 }}>
          {title}
        </AppText>
      </View>
      {hint ? (
        <AppText variant="caption" tone="muted">
          {hint}
        </AppText>
      ) : null}
      {children}
    </View>
  );
}
