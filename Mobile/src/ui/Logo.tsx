import Svg, { Circle, Path } from "react-native-svg";
import { useTheme } from "@/theme";

/** The web header's mark: a brand circle with a smile (site-header-app.tsx). */
export function Logo({ size = 30 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" accessibilityLabel="World We Care">
      <Circle cx="14" cy="14" r="14" fill={colors.brand} />
      <Circle cx="10" cy="11.5" r="1.4" fill={colors.onBrand} />
      <Circle cx="18" cy="11.5" r="1.4" fill={colors.onBrand} />
      <Path d="M9 16.2c1.3 1.7 2.9 2.5 5 2.5s3.7-.8 5-2.5" stroke={colors.onBrand} strokeWidth="1.8" strokeLinecap="round" fill="none" />
    </Svg>
  );
}
