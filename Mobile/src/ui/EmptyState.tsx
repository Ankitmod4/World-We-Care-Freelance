import type { ReactNode } from "react";
import { View } from "react-native";
import { alpha, useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Button } from "./Button";

export interface EmptyStateProps {
  emoji: string;
  title: string;
  /** One warm line: why it's empty, or who can act when the viewer can't. */
  message?: string;
  /** Area colour for the dashed border and wash. */
  color: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Extra content under the action, e.g. one-tap opener pills for empty chats (§9). */
  children?: ReactNode;
}

/** Dashed, warm empty state with one next step (Design.md §9). */
export function EmptyState({ emoji, title, message, color, actionLabel, onAction, children }: EmptyStateProps) {
  const { spacing, radius, typography, tint } = useTheme();
  return (
    <View
      style={{
        alignItems: "center",
        gap: spacing.sm,
        paddingVertical: spacing.xxl,
        paddingHorizontal: spacing.lg + spacing.xs,
        borderRadius: radius.card,
        borderWidth: 1,
        borderStyle: "dashed",
        borderColor: alpha(color, tint.dashed),
        backgroundColor: alpha(color, tint.empty),
      }}
    >
      <AppText style={{ fontSize: 40, lineHeight: 48 }} accessibilityElementsHidden importantForAccessibility="no">
        {emoji}
      </AppText>
      <AppText style={typography.emptyTitle} align="center" accessibilityRole="header">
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
      {children}
    </View>
  );
}
