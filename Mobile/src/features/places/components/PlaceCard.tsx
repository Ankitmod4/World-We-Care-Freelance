import { memo } from "react";
import { Pressable, View } from "react-native";
import { getT, useT } from "@/lib/i18n";
import { alpha, statusTextFor, useStatusColors, useTheme } from "@/theme";
import { AppText, Emoji, Icon, IconTile, Skeleton } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";
import { distanceText } from "../format";

export interface PlaceTypeMeta {
  label: string;
  emoji: string;
  /** "#RRGGBB" */
  color: string;
}

/** Small type tag: the type's icon in gold + label on a glass pill (dark translucent on photos with `onPhoto`). */
export function TypePill({ meta, large, onPhoto }: { meta: PlaceTypeMeta; large?: boolean; onPhoto?: boolean }) {
  const { colors, spacing, radius, gold, scheme } = useTheme();
  const dark = scheme === "dark";
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        gap: spacing.xs + 1,
        paddingHorizontal: large || onPhoto ? spacing.sm + 2 : spacing.sm,
        paddingVertical: large || onPhoto ? 5 : 2,
        borderRadius: radius.pill,
        backgroundColor: onPhoto ? "rgba(20,16,40,0.62)" : dark ? "rgba(255,255,255,0.06)" : colors.surface,
        borderWidth: onPhoto ? 0 : 1,
        borderColor: dark ? "rgba(255,255,255,0.1)" : colors.border,
      }}
    >
      {onPhoto ? null : (
        <Emoji size={large ? 13 : "xs"} color={gold}>
          {meta.emoji}
        </Emoji>
      )}
      <AppText style={{ fontSize: onPhoto ? 12.5 : 12, lineHeight: 16, fontWeight: onPhoto ? "700" : "600", color: onPhoto ? "#ffffff" : colors.text }}>{meta.label}</AppText>
    </View>
  );
}

export function DonorPill() {
  const t = useT();
  const { fill } = useStatusColors();
  return <BadgePill emoji="💝" label={t("mobile.places.donorBusiness", "Donor business")} color={fill.gold} />;
}

export function BadgePill({ emoji, label, color }: { emoji: string; label: string; color: string }) {
  const { spacing, radius, scheme } = useTheme();
  // Status fills (e.g. gold) are swapped for their readable text variant.
  const text = statusTextFor(color, scheme);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: spacing.xs, paddingHorizontal: spacing.sm + 2, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: alpha(color, scheme === "dark" ? "26" : "22") }}>
      <Emoji size="xs" color={text}>
        {emoji}
      </Emoji>
      <AppText style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: text }}>{label}</AppText>
    </View>
  );
}

export interface PlaceCardProps {
  place: PM.PlaceCard;
  meta: PlaceTypeMeta;
  onPress: () => void;
  /**
   * Only when the list was fetched with a viewport (lat/lng/km) — "Near me".
   * Without one distanceKm is null (older servers measured it from 0,0), so it stays hidden.
   */
  showDistance?: boolean;
}

/**
 * Directory row from the design: violet tile with a gold pin, name, "Type ·
 * town · 0.8 km", chevron. A filled gold bookmark marks places you saved.
 * Stack rows with a hairline between them (see `PlaceDivider`).
 */
export const PlaceCard = memo(function PlaceCard({ place: p, meta, onPress, showDistance = false }: PlaceCardProps) {
  const { colors, spacing, gold } = useTheme();
  const t = useT();
  const dist = showDistance ? distanceText(p.distanceKm) : null;
  const away = dist ? t("mobile.places.distanceAway", "{distance} away", { distance: dist }) : null;
  const donorNote = p.isDonor && p.type !== "DONATING_BUSINESS" ? t("mobile.places.donorBusiness", "Donor business") : null;
  const line = [meta.label, p.city, dist, donorNote].filter((x): x is string => !!x).join(" · ");
  // "Name, Type, Town, 2 km away, donor business. Open details": each part optional.
  const cardA11y = [p.name, meta.label, p.city, away, p.isDonor ? t("mobile.places.donorBusinessLower", "donor business") : null, p.saved ? t("mobile.places.savedLower", "saved") : null]
    .filter((x): x is string => !!x)
    .join(", ");

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.places.cardA11y", "{summary}. Open details", { summary: cardA11y })}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.md + 2, minHeight: 64, paddingVertical: spacing.md + 1, opacity: pressed ? 0.7 : 1 })}
    >
      <IconTile icon="place" size={46} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700", color: colors.text }}>{p.name}</AppText>
        <AppText variant="caption" tone="muted" style={{ fontSize: 13.5 }}>
          {line}
        </AppText>
      </View>
      {p.saved ? <Icon name="bookmark" size={16} color={gold} /> : null}
      <Icon name="chevron-right" size={18} color={colors.textMuted} />
    </Pressable>
  );
});

/** Hairline between place rows. */
export function PlaceDivider() {
  const { colors, scheme } = useTheme();
  return <View style={{ height: 1, backgroundColor: scheme === "dark" ? "rgba(255,255,255,0.08)" : colors.border }} />;
}

/** Loading stand-in for a few place rows (no spinner). */
export function PlaceRowsSkeleton({ count = 4 }: { count?: number }) {
  const { spacing } = useTheme();
  return (
    <View accessibilityLabel={getT()("mobile.places.loading", "Loading…")} accessibilityRole="progressbar">
      {Array.from({ length: count }, (_, i) => (
        <View key={i}>
          {i ? <PlaceDivider /> : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md + 2, paddingVertical: spacing.md + 1 }}>
            <Skeleton width={46} height={46} rounded={14} />
            <View style={{ flex: 1, gap: spacing.sm }}>
              <Skeleton width="70%" height={14} />
              <Skeleton width="45%" height={11} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}
