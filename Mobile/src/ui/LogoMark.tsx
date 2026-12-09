import { View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "@/theme";
import { Icon } from "./Icon";

/**
 * The World We Care app icon from the designs: a gold rounded square that
 * turns violet in the bottom corner, with a dark line heart.
 */
export function LogoMark({ size = 28 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <LinearGradient
        colors={["#F4D68F", "#E2B864", "#D9AC55", "#9C82F0"]}
        locations={[0, 0.42, 0.62, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ width: size, height: size, borderRadius: Math.round(size * 0.29), alignItems: "center", justifyContent: "center" }}
      >
        <Icon name="favorite-border" size={Math.round(size * 0.46)} color={colors.onAccent} />
      </LinearGradient>
    </View>
  );
}
