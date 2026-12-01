import { Pressable, ScrollView, View } from "react-native";
import { alpha, useTheme } from "@/theme";
import { AppText, Icon } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";
import type { PlaceTypeMeta } from "./PlaceCard";

export interface PlaceTypeTilesProps {
  tiles: readonly (PlaceTypeMeta & { value: PM.PlaceType; count: number | null; blurb?: string })[];
  selected: readonly PM.PlaceType[];
  onToggle: (t: PM.PlaceType) => void;
}

/** Horizontal strip of the 10 type tiles: emoji in a coloured disc, label, count or "Nothing yet". Multi-select. */
export function PlaceTypeTiles({ tiles, selected, onToggle }: PlaceTypeTilesProps) {
  const { colors, spacing, radius } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingVertical: spacing.xxs }}>
      {tiles.map((t) => {
        const on = selected.includes(t.value);
        const countText = t.count === null ? " " : t.count > 0 ? `${t.count} ${t.count === 1 ? "place" : "places"}` : "Nothing yet";
        return (
          <Pressable
            key={t.value}
            onPress={() => onToggle(t.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${t.label}${t.count !== null ? `, ${countText}` : ""}${t.blurb ? `. ${t.blurb}` : ""}. ${on ? "Selected, tap to remove filter" : "Tap to filter"}`}
            style={({ pressed }) => ({
              width: 112,
              minHeight: 112,
              padding: spacing.sm + spacing.xxs,
              gap: spacing.xs,
              borderRadius: radius.lg,
              borderWidth: 1.5,
              borderColor: on ? t.color : alpha(t.color, "40"),
              backgroundColor: on ? alpha(t.color, "22") : colors.surface,
              transform: [{ scale: pressed ? 0.96 : 1 }],
            })}
          >
            <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" }}>
              <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: alpha(t.color, on ? "44" : "26") }}>
                <AppText style={{ fontSize: 20, lineHeight: 26 }} accessibilityElementsHidden importantForAccessibility="no">
                  {t.emoji}
                </AppText>
              </View>
              {on ? <Icon name="check-circle" size={18} color={t.color} /> : null}
            </View>
            <AppText variant="label" numberOfLines={2} style={{ fontSize: 13, lineHeight: 17 }}>
              {t.label}
            </AppText>
            <AppText variant="micro" tone="muted" style={{ fontWeight: "600", letterSpacing: 0 }} numberOfLines={1}>
              {countText}
            </AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
