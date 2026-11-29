import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";

export interface FormSectionProps {
  /** Shown in a 26px numbered circle (Design.md §10 "numbered steps"). Omit for an un-numbered card. */
  step?: number;
  title: string;
  hint?: string;
  /** Area colour for the number circle (must carry white text). */
  color: string;
  children: ReactNode;
}

export function FormSection({ step, title, hint, color, children }: FormSectionProps) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl - 2, padding: spacing.lg, gap: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        {step !== undefined ? (
          <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: color, alignItems: "center", justifyContent: "center" }}>
            <AppText style={{ fontSize: 13, lineHeight: 16, fontWeight: "700", color: colors.onHero }}>{step}</AppText>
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
