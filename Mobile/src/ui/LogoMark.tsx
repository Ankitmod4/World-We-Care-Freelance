import { View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { useTheme } from "@/theme";

/** The World We Care mark (site-header-app.tsx `Logo`). */
export function LogoMark({ size = 28 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
        <Circle cx="16" cy="16" r="14" fill={colors.brand} />
        <Path d="M10 20c1.2-2.8 3.4-4.5 6-4.5s4.8 1.7 6 4.5M13 12.5a3 3 0 116 0" stroke={colors.onHero} strokeWidth={2} strokeLinecap="round" />
      </Svg>
    </View>
  );
}
