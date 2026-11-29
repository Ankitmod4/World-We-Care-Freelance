import { View } from "react-native";
import { alpha, useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Button } from "./Button";

export interface EmptyStateProps {
  emoji: string;
  title: string;
  message?: string;
  /** Area colour for the dashed border and wash. */
  color: string;
  actionLabel?: string;
  onAction?: () => void;
}

/** Dashed, warm empty state with one next step (Design.md §9). */
export function EmptyState({ emoji, title, message, color, actionLabel, onAction }: EmptyStateProps) {
  const { spacing, radius } = useTheme();
  return (
    <View
      style={{
        alignItems: "center",
        gap: spacing.sm,
        paddingVertical: spacing.xxl,
        paddingHorizontal: spacing.lg + spacing.xs,
        borderRadius: radius.xl - 2,
        borderWidth: 1,
        borderStyle: "dashed",
        borderColor: alpha(color, "66"),
        backgroundColor: alpha(color, "0F"),
      }}
    >
      <AppText style={{ fontSize: 40, lineHeight: 48 }} accessibilityElementsHidden importantForAccessibility="no">
        {emoji}
      </AppText>
      <AppText style={{ fontSize: 17, lineHeight: 22, fontWeight: "700" }} align="center">
        {title}
      </AppText>
      {message ? (
        <AppText tone="muted" align="center">
          {message}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <Button title={actionLabel} variant="tonal" color={color} size="sm" onPress={onAction} style={{ marginTop: spacing.xs }} />
      ) : null}
    </View>
  );
}
