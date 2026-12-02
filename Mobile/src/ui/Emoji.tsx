import { Text, type StyleProp, type TextStyle } from "react-native";
import { emojiSize } from "@/theme";

export interface EmojiProps {
  children: string;
  /** Scale step (`emojiSize`) or a number. Defaults to "md" (20). */
  size?: keyof typeof emojiSize | number;
  /** Decorative emoji are hidden from screen readers (Design.md §14). Pass a label to make it meaningful. */
  accessibilityLabel?: string;
  style?: StyleProp<TextStyle>;
}

/**
 * An emoji at a scale size. Hidden from screen readers unless it carries
 * meaning (then give it `accessibilityLabel`). Use instead of
 * `<AppText style={{ fontSize: 26 }}>🎉</AppText>`.
 */
export function Emoji({ children, size = "md", accessibilityLabel, style }: EmojiProps) {
  const px = typeof size === "number" ? size : emojiSize[size];
  const lineHeight = Math.round(px * 1.22);
  if (accessibilityLabel) {
    return (
      <Text accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={[{ fontSize: px, lineHeight }, style]}>
        {children}
      </Text>
    );
  }
  return (
    <Text accessibilityElementsHidden importantForAccessibility="no" style={[{ fontSize: px, lineHeight }, style]}>
      {children}
    </Text>
  );
}
