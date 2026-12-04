import { Pressable, View } from "react-native";
import { useT } from "@/lib/i18n";
import { alpha, readableText, useTheme } from "@/theme";
import { AppText, Emoji, Icon, useTileMinWidth } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";
import type { PlaceTypeMeta } from "./PlaceCard";

export interface PlaceTypeTilesProps {
  tiles: readonly (PlaceTypeMeta & { value: PM.PlaceType; count: number | null; blurb?: string })[];
  selected: readonly PM.PlaceType[];
  onToggle: (t: PM.PlaceType) => void;
}

/** Wrapping grid of the 10 type tiles (Design.md §6: wrap, don't scroll sideways): emoji in a coloured disc, label, count or "Nothing yet". Multi-select. */
export function PlaceTypeTiles({ tiles, selected, onToggle }: PlaceTypeTilesProps) {
  const { colors, spacing, radius, scheme } = useTheme();
  const tileMin = useTileMinWidth(96);
  const tr = useT();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, paddingVertical: spacing.xxs }}>
      {tiles.map((t) => {
        const on = selected.includes(t.value);
        const countText =
          t.count === null
            ? " "
            : t.count > 0
              ? tr.plural("mobile.places.placeCount", t.count, { one: "{count} place", other: "{count} places" })
              : tr("mobile.places.nothingYet", "Nothing yet");
        const summary = [t.label, t.count !== null ? countText : null].filter((x): x is string => !!x).join(", ");
        const described = t.blurb ? tr("mobile.places.tileWithBlurb", "{summary}. {blurb}", { summary, blurb: t.blurb.replace(/\.\s*$/, "") }) : summary;
        return (
          <Pressable
            key={t.value}
            onPress={() => onToggle(t.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={
              on
                ? tr("mobile.places.tileSelectedA11y", "{tile}. Selected, tap to remove filter", { tile: described })
                : tr("mobile.places.tileA11y", "{tile}. Tap to filter", { tile: described })
            }
            style={({ pressed }) => ({
              flexGrow: 1,
              flexBasis: "30%",
              minWidth: tileMin,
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
                <Emoji size="md" color={readableText(t.color, scheme)}>
                  {t.emoji}
                </Emoji>
              </View>
              {on ? <Icon name="check-circle" size={18} color={t.color} /> : null}
            </View>
            <AppText variant="chip">
              {t.label}
            </AppText>
            <AppText variant="micro" tone="muted" style={{ fontWeight: "600", letterSpacing: 0 }}>
              {countText}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
