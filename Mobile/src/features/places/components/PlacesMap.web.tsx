/**
 * Web directory map. react-native-maps has no web support, so this draws an
 * OpenStreetMap embed framed on the results (the embed shows one marker: the
 * picked place, or the "near me" centre), with a row of pin chips to pick a
 * place and the same bottom card as native. Never imports react-native-maps.
 */
import { useEffect, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, Chip, Emoji, useCardLook, usePageGutter } from "@/ui";
import { boundsOf, isMappable, openResultsMap, osmEmbedUrl } from "../format";
import { MapPlaceSheet } from "./MapPlaceSheet";
import type { PlacesMapProps } from "./PlacesMap.types";

export type { PlacesMapProps } from "./PlacesMap.types";

export function PlacesMap({ places, metaFor, user, showDistance, height, onOpen }: PlacesMapProps) {
  const { colors, spacing, radius, gold } = useTheme();
  const card = useCardLook();
  const gutter = usePageGutter();
  const t = useT();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const pins = useMemo(() => places.filter(isMappable), [places]);
  const selected = pins.find((p) => p.id === selectedId) ?? null;

  useEffect(() => {
    if (selectedId && !pins.some((p) => p.id === selectedId)) setSelectedId(null);
  }, [pins, selectedId]);

  const src = useMemo(() => {
    if (selected) {
      const b = boundsOf([{ lat: selected.latitude, lng: selected.longitude }], 0.012);
      return b ? osmEmbedUrl(b, { lat: selected.latitude, lng: selected.longitude }) : null;
    }
    const points = [...pins.map((p) => ({ lat: p.latitude, lng: p.longitude })), ...(user ? [user] : [])];
    const b = boundsOf(points, 0.02);
    const first = pins.length === 1 ? pins[0] : undefined;
    const only = first ? { lat: first.latitude, lng: first.longitude } : null;
    return b ? osmEmbedUrl(b, only ?? user) : null;
  }, [pins, selected, user]);

  if (!src) {
    return (
      <View style={{ ...card, minHeight: 220, alignItems: "center", justifyContent: "center", gap: spacing.sm, padding: spacing.xl }}>
        <Emoji size="xl" color={gold}>
          🗺️
        </Emoji>
        <AppText variant="cardTitle" align="center">
          {t("mobile.places.noPinsTitle", "No map pins here yet")}
        </AppText>
        <AppText variant="caption" tone="muted" align="center">
          {t("mobile.places.noCoordsHint", "None of these places has coordinates yet. Try the list, or widen your search.")}
        </AppText>
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ height, borderRadius: radius.card, overflow: "hidden", borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted }}>
        <iframe
          key={src}
          src={src}
          title={
            selected
              ? t("mobile.places.mapShowingName", "Map showing {name}", { name: selected.name })
              : t.plural("mobile.places.mapOfCount", pins.length, { one: "Map of {count} place", other: "Map of {count} places" })
          }
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          style={{ width: "100%", height: "100%", border: 0 }}
        />
        {selected ? (
          <View style={{ position: "absolute", left: spacing.sm, right: spacing.sm, bottom: spacing.sm }}>
            <MapPlaceSheet place={selected} meta={metaFor(selected.type)} showDistance={showDistance} onOpen={() => onOpen(selected)} onClose={() => setSelectedId(null)} />
          </View>
        ) : null}
      </View>

      {pins.length ? (
        <View style={{ gap: spacing.sm }}>
          <AppText variant="caption" tone="muted">
            {pins.length === 1
              ? t("mobile.places.tapPinOne", "Tap the place to show it on the map:")
              : t("mobile.places.tapPinMany", "Tap a place to show it on the map ({count} pins):", { count: t.number(pins.length) })}
          </AppText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gutter }} contentContainerStyle={{ paddingHorizontal: gutter, gap: spacing.sm, paddingVertical: spacing.xxs }}>
            {pins.map((p) => {
              const active = p.id === selectedId;
              return <Chip key={p.id} label={p.name} dot active={active} onPress={() => setSelectedId(active ? null : p.id)} />;
            })}
          </ScrollView>
        </View>
      ) : null}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {selected ? (
          <Button
            title={t("mobile.places.showAll", "Show all")}
            icon="zoom-out-map"
            variant="tonal"
            size="sm"
            onPress={() => setSelectedId(null)}
            accessibilityLabel={t("mobile.places.showAllOnMapA11y", "Show all results on the map")}
          />
        ) : null}
        <Button
          title={t("mobile.places.openInOsm", "Open in OpenStreetMap")}
          icon="open-in-new"
          variant="secondary"
          size="sm"
          onPress={() => openResultsMap(pins)}
          accessibilityLabel={t("mobile.places.openInOsmA11y", "Open these results in OpenStreetMap")}
        />
      </View>
    </View>
  );
}
