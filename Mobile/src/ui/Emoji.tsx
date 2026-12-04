import { createContext, useContext } from "react";
import { Text, View, type ColorValue, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { emojiSize, useTheme } from "@/theme";
import { IconShape } from "./Icon";
import { EMOJI_ICONS } from "./icons.generated";

/** Colour that decorative icons take when they aren't given one. `Page` sets it to the area's colour. */
export const IconTint = createContext<string | null>(null);

export interface EmojiProps {
  /** The emoji stored with the content ("🥫"). Drawn as the matching themed icon. */
  children: string;
  /** Scale step (`emojiSize`) or a number. Defaults to "md" (20). */
  size?: keyof typeof emojiSize | number;
  /** Defaults to the colour of the page area. */
  color?: ColorValue;
  /** Decorative by default. Pass a label to make it meaningful. */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Categories, rooms, badges and rewards are stored with an emoji. This draws the
 * theme's own icon for it. Flags, and any emoji without a drawing in
 * scripts/build-icons.js, stay as they are.
 */
export function Emoji({ children, size = "md", color, accessibilityLabel, style }: EmojiProps) {
  const { colors } = useTheme();
  const tint = useContext(IconTint);
  const px = typeof size === "number" ? size : emojiSize[size];
  const id = emojiIcon(children);
  const drawing = id ? (
    <IconShape id={id} size={Math.round(px * 1.1)} color={color ?? tint ?? colors.brand} style={style} />
  ) : (
    <Text accessibilityElementsHidden importantForAccessibility="no" style={[{ fontSize: px, lineHeight: Math.round(px * 1.22) }, style as StyleProp<TextStyle>]}>
      {children}
    </Text>
  );
  if (!accessibilityLabel) return drawing;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      {drawing}
    </View>
  );
}

/** The drawing for an emoji, or null when there isn't one. */
export function emojiIcon(emoji: string): string | null {
  return EMOJI_ICONS[emoji.trim().replace(/️/g, "")] ?? null;
}
