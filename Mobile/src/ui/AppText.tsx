import { Text, type TextProps } from "react-native";
import { useTheme, type TypographyVariant } from "@/theme";

type Tone = "default" | "muted" | "subtle" | "brand" | "brandInk" | "accentInk" | "danger" | "warning" | "success" | "onBrand";

export interface AppTextProps extends TextProps {
  variant?: TypographyVariant;
  tone?: Tone;
  align?: "left" | "center" | "right";
  /** Tabular figures, for counts that change in place. */
  numeric?: boolean;
}

export function AppText({ variant = "body", tone = "default", align, numeric, style, ...rest }: AppTextProps) {
  const { colors, typography } = useTheme();
  const color = {
    default: colors.text,
    muted: colors.textMuted,
    subtle: colors.textSubtle,
    // Text in the brand colour uses brandText: readable on glass in both modes.
    brand: colors.brandText,
    brandInk: colors.brandInk,
    accentInk: colors.accentInk,
    danger: colors.danger,
    warning: colors.warning,
    success: colors.success,
    onBrand: colors.onBrand,
  }[tone];

  return (
    <Text
      {...rest}
      style={[
        typography[variant],
        { color, textAlign: align },
        numeric ? { fontVariant: ["tabular-nums"] } : null,
        style,
      ]}
    />
  );
}
