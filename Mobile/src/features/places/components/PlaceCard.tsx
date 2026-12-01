import { memo } from "react";
import { Pressable, View } from "react-native";
import { Cover } from "@/features/content";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Icon, type IconName } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";
import { canLocate, distanceText, openDirections, openPhone } from "../format";
import { usePlaceSave } from "../hooks";

export interface PlaceTypeMeta {
  label: string;
  emoji: string;
  /** "#RRGGBB" */
  color: string;
}

/** Small coloured type tag: emoji + label on a tint of the type colour. */
export function TypePill({ meta, large }: { meta: PlaceTypeMeta; large?: boolean }) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        gap: spacing.xs,
        paddingHorizontal: spacing.sm,
        paddingVertical: large ? spacing.xs : 2,
        borderRadius: radius.pill,
        backgroundColor: alpha(meta.color, "22"),
        borderWidth: 1,
        borderColor: alpha(meta.color, "55"),
      }}
    >
      <AppText style={{ fontSize: large ? 14 : 12, lineHeight: large ? 18 : 16 }} accessibilityElementsHidden importantForAccessibility="no">
        {meta.emoji}
      </AppText>
      <AppText style={{ fontSize: large ? 13 : 11, lineHeight: large ? 17 : 14, fontWeight: "700", color: colors.text }}>{meta.label}</AppText>
    </View>
  );
}

export function DonorPill() {
  return <BadgePill emoji="💝" label="Donor business" color={statusColors.gold} />;
}

export function BadgePill({ emoji, label, color }: { emoji: string; label: string; color: string }) {
  const { spacing, radius } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: alpha(color, "22") }}>
      <AppText style={{ fontSize: 12, lineHeight: 16 }} accessibilityElementsHidden importantForAccessibility="no">
        {emoji}
      </AppText>
      <AppText style={{ fontSize: 11, lineHeight: 14, fontWeight: "700", color }}>{label}</AppText>
    </View>
  );
}

/** 44pt round icon action used on cards. */
function MiniAction({ icon, label, onPress, color, active, disabled }: { icon: IconName; label: string; onPress: () => void; color: string; active?: boolean; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!active, disabled: !!disabled }}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: active ? alpha(color, "22") : colors.surfaceMuted,
        opacity: disabled ? 0.55 : 1,
        transform: [{ scale: pressed ? 0.92 : 1 }],
      })}
    >
      <Icon name={icon} size={20} color={active ? color : colors.textMuted} />
    </Pressable>
  );
}

export interface PlaceCardProps {
  place: PM.PlaceCard;
  meta: PlaceTypeMeta;
  onPress: () => void;
  /**
   * Only when the list was fetched with a viewport (lat/lng/km). Without one the
   * server still fills distanceKm (measured from 0,0 — a backend quirk), so it is hidden.
   */
  showDistance?: boolean;
}

/** Directory list card: photo, type tag, name, town + distance, summary, needs, quick actions, save. */
export const PlaceCard = memo(function PlaceCard({ place: p, meta, onPress, showDistance = false }: PlaceCardProps) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("places");
  const save = usePlaceSave(p);
  const dist = showDistance ? distanceText(p.distanceKm) : null;
  const where = [p.city, dist ? `${dist} away` : null].filter((x): x is string => !!x).join(" · ");

  return (
    <View style={{ borderRadius: radius.xl - 2, borderWidth: 1, borderColor: alpha(meta.color, "40"), backgroundColor: colors.surface, overflow: "hidden" }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${p.name}, ${meta.label}${p.city ? `, ${p.city}` : ""}${dist ? `, ${dist} away` : ""}${p.isDonor ? ", donor business" : ""}. Open details`}
        style={({ pressed }) => ({ flexDirection: "row", gap: spacing.md, padding: spacing.md, backgroundColor: pressed ? alpha(meta.color, "0D") : "transparent" })}
      >
        <Cover uri={p.coverUrl} emoji={meta.emoji} palette={{ color: meta.color, deep: a.deep }} size={88} rounded={radius.lg} alt={p.name} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
            <TypePill meta={meta} />
            {p.isDonor ? <DonorPill /> : null}
          </View>
          <AppText variant="cardTitle" numberOfLines={2}>
            {p.name}
          </AppText>
          {where ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xxs }}>
              <Icon name="place" size={14} color={a.text} />
              <AppText variant="caption" tone="muted" numberOfLines={1} style={{ flex: 1 }}>
                {where}
              </AppText>
            </View>
          ) : null}
          {p.summary ? (
            <AppText variant="caption" numberOfLines={2}>
              {p.summary}
            </AppText>
          ) : null}
        </View>
      </Pressable>
      {p.needs ? (
        <View style={{ marginHorizontal: spacing.md, marginBottom: spacing.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.md, backgroundColor: alpha(statusColors.warning, "14") }}>
          <AppText variant="caption" numberOfLines={2}>
            🙏 <AppText variant="caption" style={{ fontWeight: "700" }}>Needs: </AppText>
            {p.needs}
          </AppText>
        </View>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, paddingBottom: spacing.md }}>
        {canLocate(p) ? <MiniAction icon="directions" label={`Directions to ${p.name}`} onPress={() => void openDirections(p)} color={a.text} /> : null}
        {p.phone ? <MiniAction icon="call" label={`Call ${p.name}`} onPress={() => openPhone(p.phone ?? "")} color={a.text} /> : null}
        <View style={{ flex: 1 }} />
        {save.count > 0 ? (
          <AppText variant="caption" tone="muted" style={{ fontVariant: ["tabular-nums"] }}>
            {save.count} saved
          </AppText>
        ) : null}
        <MiniAction
          icon={save.on ? "bookmark" : "bookmark-border"}
          label={save.on ? `Saved. Tap to remove ${p.name} from your saved places` : `Save ${p.name}`}
          onPress={() => void save.toggle()}
          color={a.text}
          active={save.on}
          disabled={save.pending}
        />
      </View>
    </View>
  );
});
