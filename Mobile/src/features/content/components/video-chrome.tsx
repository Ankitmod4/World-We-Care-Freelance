/** Poster overlay shared by VideoPlayer (native) and VideoPlayer.web: play circle, and the design's progress track with "0:00 / 2:14". */
import { View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "@/theme";
import { AppText, Icon } from "@/ui";
import { clock } from "./video-source";

export function PlayCircle({ size = 62 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(255,255,255,0.2)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.25)",
      }}
    >
      <Icon name="play-arrow" size={Math.round(size * 0.55)} color={colors.onHero} />
    </View>
  );
}

/** Bottom of the poster: gold progress (at the start) and the clip length. */
export function PosterTrack({ durationSec }: { durationSec: number | null | undefined }) {
  const { colors, spacing, gradients } = useTheme();
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
      <LinearGradient colors={["transparent", "rgba(0,0,0,0.45)"]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 72 }} />
      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm + 2, gap: spacing.xs + 2 }}>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.35)", overflow: "hidden" }}>
          <View style={{ width: "2%", height: "100%", borderRadius: 3, backgroundColor: gradients.gold[1] }} />
        </View>
        {durationSec ? (
          <AppText style={{ fontSize: 12.5, lineHeight: 16, color: colors.onHero, fontVariant: ["tabular-nums"] }}>{`0:00 / ${clock(durationSec)}`}</AppText>
        ) : null}
      </View>
    </View>
  );
}
