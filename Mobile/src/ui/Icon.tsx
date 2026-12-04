import { View, type ColorValue, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useTheme } from "@/theme";
import { ICONS, SHAPES } from "./icons.generated";

/** Icon names used in code. Add new ones in scripts/build-icons.js. */
export type IconName = keyof typeof ICONS;

export interface IconProps {
  name: IconName;
  size?: number;
  /** Defaults to the muted text colour from the theme. */
  color?: ColorValue;
}

/**
 * The app's single icon family: Phosphor duotone, a soft line over a light tint
 * of the same colour, so every icon takes on the theme. Decorative by default;
 * give the wrapping pressable the accessibility label.
 */
export function Icon({ name, size = 22, color }: IconProps) {
  const { colors } = useTheme();
  return <IconShape id={ICONS[name]} size={size} color={color ?? colors.textMuted} />;
}

/** Draws one shape from icons.generated.ts. Use `Icon` or `Emoji` in screens. */
export function IconShape({ id, size, color, style }: { id: string; size: number; color: ColorValue; style?: StyleProp<ViewStyle> }) {
  const shape = SHAPES[id];
  if (!shape) return null;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden pointerEvents="none" style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 256 256">
        {shape[1] ? <Path d={shape[1]} fill={color} opacity={0.22} /> : null}
        <Path d={shape[0]} fill={color} />
      </Svg>
    </View>
  );
}
