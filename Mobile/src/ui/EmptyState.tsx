import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Button } from "./Button";
import { useCardLook } from "./Card";
import { Emoji } from "./Emoji";

export interface EmptyStateProps {
  emoji: string;
  title: string;
  /** One warm line: why it's empty, or who can act when the viewer can't. */
  message?: string;
  /** Kept for older call sites; empty states are always gold on glass. */
  color?: string;
  actionLabel?: string;
  onAction?: () => void;
  /** A second, quieter action under the first ("Browse chat rooms"). */
  secondaryLabel?: string;
  onSecondary?: () => void;
  /** Extra content under the action, e.g. one-tap opener pills for empty chats. */
  children?: ReactNode;
}

/** Empty state from the designs: glass card, gold line icon, serif title, one muted line, gold button. */
export function EmptyState({ emoji, title, message, color, actionLabel, onAction, secondaryLabel, onSecondary, children }: EmptyStateProps) {
  const { spacing, typography, gold } = useTheme();
  const card = useCardLook();
  void color;
  return (
    <View style={[card, { alignItems: "center", gap: spacing.sm, paddingTop: spacing.xxl + spacing.xs, paddingBottom: spacing.xxl, paddingHorizontal: spacing.xl }]}>
      <Emoji size={34} color={gold}>
        {emoji}
      </Emoji>
      <AppText style={[typography.emptyTitle, { marginTop: spacing.xs }]} align="center" accessibilityRole="header">
        {title}
      </AppText>
      {message ? (
        <AppText tone="muted" align="center" style={{ fontSize: 14.5, lineHeight: 21 }}>
          {message}
        </AppText>
      ) : null}
      {actionLabel && onAction ? <Button title={actionLabel} onPress={onAction} style={{ marginTop: spacing.md, alignSelf: "stretch" }} /> : null}
      {secondaryLabel && onSecondary ? <Button title={secondaryLabel} variant="secondary" onPress={onSecondary} style={{ alignSelf: "stretch" }} /> : null}
      {children}
    </View>
  );
}
