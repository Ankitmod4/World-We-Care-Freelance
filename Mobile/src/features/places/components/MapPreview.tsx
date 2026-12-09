/**
 * The directory's map card from the design: the illustrated town map with gold
 * pins and an "Open the map" pill. Tapping it switches to the live map.
 */
import { Pressable, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, ART, Icon } from "@/ui";

/** Where the decorative pins sit on the picture (fractions of its size). */
const PINS = [
  { x: 0.353, y: 0.33 },
  { x: 0.651, y: 0.53 },
  { x: 0.502, y: 0.71 },
] as const;

function Pin({ size }: { size: number }) {
  const { gradients } = useTheme();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderTopLeftRadius: size / 2,
        borderTopRightRadius: size / 2,
        borderBottomLeftRadius: size / 2,
        borderBottomRightRadius: 2,
        transform: [{ rotate: "45deg" }],
        backgroundColor: gradients.gold[1],
        backgroundImage: `linear-gradient(135deg, ${gradients.gold[0]}, ${gradients.gold[1]})`,
        boxShadow: "0 6px 14px -4px rgba(0,0,0,0.45)",
      }}
    />
  );
}

export function MapPreview({ count, onPress }: { count?: string; onPress: () => void }) {
  const { spacing, radius, motion } = useTheme();
  const { width } = useWindowDimensions();
  const t = useT();
  // 324 × 280 in the design; never taller than half the screen on tablets.
  const pin = Math.round(Math.min(40, Math.max(26, width * 0.09)));
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={count ? t("mobile.places.openMapCountA11y", "Open the map. {count}", { count }) : t("mobile.places.openMapA11y", "Open the map")}
      style={({ pressed }) => ({
        aspectRatio: 972 / 840,
        maxHeight: 420,
        borderRadius: radius.card,
        overflow: "hidden",
        backgroundColor: "#6b6a55",
        transform: [{ scale: pressed ? motion.pressScale.card : 1 }],
      })}
    >
      <Image source={ART.map} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" accessibilityElementsHidden />
      {PINS.map((p, i) => (
        <View key={i} pointerEvents="none" style={{ position: "absolute", left: `${p.x * 100}%`, top: `${p.y * 100}%`, marginLeft: -pin / 2, marginTop: -pin }}>
          <Pin size={pin} />
        </View>
      ))}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          right: spacing.md,
          bottom: spacing.md,
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.xs + 2,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.xs + 2,
          borderRadius: radius.pill,
          backgroundColor: "rgba(20,16,40,0.66)",
        }}
      >
        <Icon name="map" size={16} color="#ffffff" />
        <AppText style={{ fontSize: 13, lineHeight: 17, fontWeight: "600", color: "#ffffff" }}>{t("mobile.places.openMap", "Open the map")}</AppText>
      </View>
    </Pressable>
  );
}
