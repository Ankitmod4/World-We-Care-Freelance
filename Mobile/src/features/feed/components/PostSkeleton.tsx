/** Placeholder card shown while the first page of the feed loads. Gently pulses (static with Reduce Motion). */
import { View } from "react-native";
import { useTheme } from "@/theme";
import { Skeleton } from "@/ui";

export function PostSkeleton({ photo = false }: { photo?: boolean }) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.xl, padding: spacing.md + spacing.xxs, gap: spacing.md }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <Skeleton width={42} height={42} rounded={21} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Skeleton width="45%" height={14} />
          <Skeleton width="25%" />
        </View>
      </View>
      <View style={{ gap: spacing.sm }}>
        <Skeleton width="95%" />
        <Skeleton width="88%" />
        <Skeleton width="60%" />
      </View>
      {photo ? <Skeleton height={180} rounded={radius.lg} /> : null}
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <Skeleton width={92} height={40} rounded={radius.pill} />
        <Skeleton width={64} height={40} rounded={radius.pill} />
      </View>
    </View>
  );
}
