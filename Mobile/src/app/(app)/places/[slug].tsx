import { useState } from "react";
import { Pressable, ScrollView, Share, View } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { env } from "@/config/env";
import { useCountries } from "@/features/auth";
import { ActionPill, compact, Cover } from "@/features/content";
import {
  addressOf,
  canLocate,
  countryLabel,
  DonorPill,
  HoursTable,
  isMappable,
  OpenBadge,
  openDirections,
  openEmail,
  openInMaps,
  openPhone,
  openWebsite,
  PlaceMiniMap,
  ReportPlaceSheet,
  TypePill,
  usePlace,
  usePlaceSave,
  usePlaceTypeInfo,
  useStates,
} from "@/features/places";
import { isApiError } from "@/lib/api";
import { TranslateToggle, useTranslatedFields } from "@/features/feed";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { alpha, statusColors, useArea, useTheme, useTintedFill } from "@/theme";
import { AppText, Button, Card, Emoji, EmptyState, ErrorView, Icon, IconButton, LoadingView, Markdown, Page, SectionHeader, type IconName, useTileMinWidth } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";

const PLACE_FIELDS = ["name", "summary", "about"] as const;

function sharePlace(p: PM.PlaceDetail) {
  const url = `${env.apiUrl}/places/${p.slug}`;
  void Share.share({ title: p.name, message: `${p.name}${p.city ? ` (${p.city})` : ""} — ${url}`, url }).catch(() => undefined);
}

/** Big contact tile: icon disc, label, detail line. */
function ContactTile({ icon, label, detail, onPress, color }: { icon: IconName; label: string; detail?: string; onPress: () => void; color: string }) {
  const { spacing, radius } = useTheme();
  const tinted = useTintedFill();
  const tileMin = useTileMinWidth(140);
  const t = useT();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={detail ? t("mobile.places.contactA11y", "{label}: {detail}", { label, detail }) : label}
      style={({ pressed }) => ({
        flexBasis: "47%",
        minWidth: tileMin,
        flexGrow: 1,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        minHeight: 56,
        padding: spacing.sm + spacing.xxs,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: pressed ? alpha(color, "AA") : alpha(color, "40"),
        backgroundColor: tinted(color, "0D"),
        transform: [{ scale: pressed ? 0.97 : 1 }],
      })}
    >
      <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: alpha(color, "26") }}>
        <Icon name={icon} size={20} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="label">{label}</AppText>
        {detail ? (
          <AppText variant="caption" tone="muted">
            {detail}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

function PlaceView({ place: p, refreshing, onRefresh }: { place: PM.PlaceDetail; refreshing: boolean; onRefresh: () => void }) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("places");
  const info = usePlaceTypeInfo("");
  const meta = info.metaFor(p.type);
  const save = usePlaceSave(p);
  const tr = useTranslatedFields("place", p.id, PLACE_FIELDS);
  const t = useT();
  const [reporting, setReporting] = useState(false);

  const gallery = [...(p.coverUrl ? [{ url: p.coverUrl, alt: p.name }] : []), ...(p.photos ?? []).filter((x) => x.url && x.url !== p.coverUrl)];
  const address = addressOf(p);
  const located = canLocate(p);
  const host = p.website ? p.website.replace(/^https?:\/\//i, "").replace(/\/$/, "") : "";
  // Region + country in the app language: the detail only carries ids and the English name.
  const states = useStates(p.stateId ? (p.countryId ?? "") : "");
  const regionName = p.stateId ? (states.data?.find((x) => x.id === p.stateId)?.name ?? null) : null;
  const countries = useCountries();
  const countryCode = countries.data?.find((c) => c.id === p.countryId)?.code ?? null;
  const countryName = p.country ? countryLabel({ code: countryCode, name: p.country.name }, t.locale) : null;

  return (
    <Page
      area="places"
      title={meta.label}
      subtitle={p.country ? `${p.country.emojiFlag ? `${p.country.emojiFlag} ` : ""}${[p.city, countryName].filter(Boolean).join(", ")}` : (p.city ?? undefined)}
      back
      right={<IconButton icon="share" label={t("mobile.places.share", "Share this place")} tone="glass" onPress={() => sharePlace(p)} />}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      {/* Photos */}
      {gallery.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToAlignment="start" decelerationRate="fast" contentContainerStyle={{ gap: spacing.sm }} accessibilityLabel={t.plural("mobile.places.photoCount", gallery.length, { one: "{count} photo", other: "{count} photos" })}>
          {gallery.map((g, i) => (
            <Image
              key={`${g.url}-${i}`}
              source={mediaUrl(g.url)}
              style={{ width: 280, aspectRatio: 4 / 3, borderRadius: radius.lg, backgroundColor: colors.surfaceMuted }}
              contentFit="cover"
              accessibilityLabel={g.alt || t("mobile.places.photoA11y", "Photo {n} of {name}", { n: t.number(i + 1), name: p.name })}
              transition={150}
            />
          ))}
        </ScrollView>
      ) : (
        <Cover uri={p.coverUrl} emoji={meta.emoji} palette={{ color: meta.color, deep: a.deep }} aspectRatio={16 / 10} alt={p.name} />
      )}

      {/* Title block */}
      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, alignItems: "center" }}>
          <TypePill meta={meta} large />
          {p.isDonor ? <DonorPill /> : null}
          <OpenBadge hours={p.hours} />
        </View>
        <AppText variant="title" accessibilityRole="header">
          {tr.pick("name", p.name)}
        </AppText>
        <TranslateToggle tr={tr} color={a.text} />
        {p.summary ? (
          <View style={{ borderLeftWidth: 3, borderLeftColor: meta.color, paddingLeft: spacing.md }}>
            <AppText tone="muted">{tr.pick("summary", p.summary)}</AppText>
          </View>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
          <ActionPill
            icon="bookmark-border"
            activeIcon="bookmark"
            label={save.on ? t("mobile.places.saved", "Saved") : t("mobile.places.save", "Save")}
            active={save.on}
            onPress={() => void save.toggle()}
            color={a.text}
            disabled={save.pending}
          />
          <AppText variant="caption" tone="muted">
            {save.count ? t("mobile.places.savedCompact", "{count} saved", { count: compact(save.count) }) : t("mobile.places.beFirstToSave", "Be the first to save it")}
            {p.viewCount ? t.plural("mobile.places.viewsSuffix", p.viewCount, { one: "· {count} view", other: "· {count} views" }, { count: compact(p.viewCount) }) : ""}
          </AppText>
        </View>
      </View>

      {/* Contact */}
      {located || p.phone || p.website || p.email ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {located ? (
            <ContactTile
              icon="directions"
              label={t("mobile.places.directions", "Directions")}
              detail={t("mobile.places.openInMapsLower", "Open in maps")}
              onPress={() => void openDirections(p)}
              color={a.text}
            />
          ) : null}
          {p.phone ? <ContactTile icon="call" label={t("mobile.places.call", "Call")} detail={p.phone} onPress={() => openPhone(p.phone ?? "")} color={a.text} /> : null}
          {p.website && /^https?:\/\//i.test(p.website) ? (
            <ContactTile icon="language" label={t("mobile.places.website", "Website")} detail={host} onPress={() => openWebsite(p.website ?? "")} color={a.second} />
          ) : null}
          {p.email ? <ContactTile icon="mail-outline" label={t("mobile.places.email", "Email")} detail={p.email} onPress={() => openEmail(p.email ?? "")} color={a.second} /> : null}
        </View>
      ) : null}

      {/* Needs */}
      {p.needs ? (
        <Card color={statusColors.warning} tinted padding={spacing.lg}>
          <AppText variant="cardTitle">{t("mobile.places.needsTitle", "What they need")}</AppText>
          <AppText>{p.needs}</AppText>
        </Card>
      ) : null}

      {/* About */}
      {p.about ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader emoji="💬" title={t("mobile.places.aboutTitle", "About")} />
          <Markdown text={tr.pick("about", p.about)} color={a.text} />
        </View>
      ) : null}

      {/* Hours */}
      <View style={{ gap: spacing.sm }}>
        <SectionHeader emoji="🕘" title={t("mobile.places.hoursTitle", "Opening hours")} />
        {p.hours?.length ? (
          <Card padding={spacing.sm}>
            <HoursTable hours={p.hours} color={a.color} />
          </Card>
        ) : (
          <AppText tone="muted">{t("mobile.places.hoursMissing", "Hours aren't listed yet — call ahead to check.")}</AppText>
        )}
        {p.hours?.length ? (
          <AppText variant="caption" tone="muted">
            {t("mobile.places.hoursNote", "Shown in your phone's time. Hours can change — call ahead if you can.")}
          </AppText>
        ) : null}
      </View>

      {/* Address */}
      {address || located || regionName ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader emoji="🗺️" title={t("mobile.places.whereTitle", "Where to find it")} />
          <Card padding={spacing.lg}>
            {isMappable(p) ? <PlaceMiniMap latitude={p.latitude} longitude={p.longitude} name={p.name} color={meta.color} onPress={() => void openInMaps(p)} /> : null}
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <Icon name="place" size={22} color={a.text} />
              <View style={{ flex: 1 }}>
                {address ? <AppText selectable>{address}</AppText> : null}
                {p.country || regionName ? (
                  <AppText variant="caption" tone="muted">
                    {p.country?.emojiFlag ? `${p.country.emojiFlag} ` : ""}
                    {[regionName, countryName].filter(Boolean).join(", ")}
                  </AppText>
                ) : null}
              </View>
            </View>
            {located ? (
              <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
                <Button
                  title={t("mobile.places.directions", "Directions")}
                  icon="directions"
                  color={a.strong}
                  onPress={() => void openDirections(p)}
                  accessibilityLabel={t("mobile.places.directionsInMapsA11y", "Directions to {name} in your maps app", { name: p.name })}
                />
                <Button
                  title={t("mobile.places.openInMapsLower", "Open in maps")}
                  icon="map"
                  variant="tonal"
                  color={a.color}
                  textColor={a.text}
                  onPress={() => void openInMaps(p)}
                  accessibilityLabel={t("mobile.places.showInMapsA11y", "Show {name} in your maps app", { name: p.name })}
                />
              </View>
            ) : null}
          </Card>
        </View>
      ) : null}

      {/* Chat room */}
      {p.room ? (
        <Card onPress={() => router.push(`/chatrooms/${p.room?.slug ?? ""}`)} accessibilityLabel={t.plural("mobile.places.joinRoomA11y", p.room.memberCount, { one: "Join the chat room {name}, {count} member", other: "Join the chat room {name}, {count} members" }, { name: p.room.name })} color={a.color} tinted padding={spacing.lg}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <Emoji size="lg">💬</Emoji>
            <View style={{ flex: 1 }}>
              <AppText variant="cardTitle">{t("mobile.places.joinChat", "Join the chat")}</AppText>
              <AppText variant="caption" tone="muted">
                {t.plural("mobile.places.roomMembers", p.room.memberCount, { one: "{name} · {count} member", other: "{name} · {count} members" }, { name: p.room.name })}
              </AppText>
            </View>
            <Icon name="chevron-right" size={22} />
          </View>
        </Card>
      ) : null}

      <View style={{ alignItems: "center", paddingTop: spacing.sm }}>
        <Button
          title={t("mobile.places.reportTitle", "Report a problem")}
          icon="outlined-flag"
          variant="ghost"
          size="sm"
          color={colors.textMuted}
          onPress={() => setReporting(true)}
          accessibilityLabel={t("mobile.places.reportA11y", "Report a problem with this listing")}
        />
      </View>

      <ReportPlaceSheet visible={reporting} placeId={p.id} placeName={p.name} onClose={() => setReporting(false)} />
    </Page>
  );
}

export default function PlaceDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const a = useArea("places");
  const t = useT();
  const place = usePlace(slug ?? "");

  if (place.data) return <PlaceView place={place.data} refreshing={place.isRefetching} onRefresh={() => void place.refetch()} />;

  const notFound = isApiError(place.error) && place.error.status === 404;
  return (
    <Page area="places" title={t("mobile.places.placeTitle", "Place")} back>
      {place.isPending ? (
        <LoadingView />
      ) : notFound ? (
        <EmptyState
          emoji="🧭"
          title={t("mobile.places.notFoundTitle", "We can't find that place")}
          message={t("mobile.places.notFoundMessage", "It may have been removed, or it's still waiting for review.")}
          color={a.color}
          actionLabel={t("mobile.places.browsePlaces", "Browse places")}
          onAction={() => router.replace("/places")}
        />
      ) : (
        <ErrorView error={place.error} onRetry={() => void place.refetch()} />
      )}
    </Page>
  );
}
