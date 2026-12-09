import { StyleSheet, Text, type TextProps, type TextStyle } from "react-native";
import { fonts, useTheme, type TypographyVariant } from "@/theme";

type Tone = "default" | "muted" | "subtle" | "brand" | "danger" | "onBrand" | "gold";

export interface AppTextProps extends TextProps {
  variant?: TypographyVariant;
  tone?: Tone;
  align?: "left" | "center" | "right";
  /** Cardo serif (titles, big numbers). */
  display?: boolean;
}

/** Inter face for a weight. Custom fonts carry their weight in the family name. */
export function interFor(weight: TextStyle["fontWeight"]): string {
  const w = weight === "bold" ? 700 : weight === "normal" || weight === undefined ? 400 : Number(weight);
  if (w >= 700) return fonts.bold;
  if (w >= 600) return fonts.semibold;
  if (w >= 500) return fonts.medium;
  return fonts.regular;
}

/**
 * Picks the font file for a text style: Inter by weight, unless the style
 * names a family (Cardo titles). The weight is then cleared, so phones and
 * browsers don't thicken an already-bold face.
 */
export function fontStyle(style: TextStyle, display?: boolean): TextStyle {
  if (display) return { fontFamily: style.fontStyle === "italic" ? fonts.displayItalic : fonts.display, fontWeight: "normal", fontStyle: "normal" };
  if (style.fontFamily) return { fontWeight: "normal", ...(style.fontFamily === fonts.displayItalic ? { fontStyle: "normal" } : null) };
  return { fontFamily: interFor(style.fontWeight), fontWeight: "normal" };
}

export function AppText({ variant = "body", tone = "default", align, display, style, ...rest }: AppTextProps) {
  const { colors, typography, gold } = useTheme();
  const color = {
    default: colors.text,
    muted: colors.textMuted,
    subtle: colors.textSubtle,
    brand: colors.brand,
    danger: colors.danger,
    onBrand: colors.onBrand,
    gold,
  }[tone];

  const flat = StyleSheet.flatten([typography[variant], { color, textAlign: align }, style]) as TextStyle;
  return <Text {...rest} style={[flat, fontStyle(flat, display)]} />;
}
