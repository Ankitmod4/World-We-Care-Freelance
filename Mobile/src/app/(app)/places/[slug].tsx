import { useState } from "react";
import { Pressable, ScrollView, Share, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { env } from "@/config/env";
import { useCountries } from "@/features/auth";
import { compact } from "@/features/content";
import {
  addressOf,
  canLocate,
  countryLabel,
  DonorPill,
  HoursTable,
  hoursSummary,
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
import { useTheme } from "@/theme";
import { AppText, Button, Card, CONTENT_MAX_WIDTH, EmptyState, ErrorView, fallbackArt, GroupHeading, Icon, IconButton, IconTile, Markdown, Page, PageSkeleton, type IconName, usePageGutter } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";

const PLACE_FIELDS = ["name", "summary", "about"] as const;

function sharePlace(p: PM.PlaceDetail) {
  const url = `${env.apiUrl}/places/${p.slug}`;
  void Share.share({ title: p.name, message: `${p.name}${p.city ? ` (${p.city})` : ""} — ${url}`, url }).catch(() => undefined);
}

/** One row in the details card: violet tile + gold icon, title, muted line, chevron when tappable. */
function DetailRow({ icon, title, subtitle, onPress, a11y, divider, open }: { icon: IconName; title: string; subtitle?: string; onPress?: () => void; a11y?: string; divider?: boolean; open?: boolean }) {
  const { colors, spacing, scheme } = useTheme();
  const body = (
    <>
      <IconTile icon={icon} size={46} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700", color: colors.text }} selectable={!onPress}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" tone="muted" style={{ fontSize: 13.5 }}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {onPress ? <Icon name={open === undefined ? "chevron-right" : open ? "expand-less" : "expand-more"} size={18} color={colors.textMuted} /> : null}
    </>
  );
  const style = {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: spacing.md + 2,
    minHeight: 64,
    paddingVertical: spacing.md + 1,
    borderBottomWidth: divider ? 1 : 0,
    borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.08)" : colors.border,
  };
  if (!onPress) return <View style={style}>{body}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y ?? (subtitle ? `${title}. ${subtitle}` : title)} accessibilityState={open === undefined ? undefined : { expanded: open }} style={({ pressed }) => [style, { opacity: pressed ? 0.7 : 1 }]}>
      {body}
    </Pressable>
  );
}

function PlaceView({ place: p, refreshing, onRefresh }: { place: PM.PlaceDetail; refreshing: boolean; onRefresh: () => void }) {
  const { colors, spacing, radius, gold } = useTheme();
  const info = usePlaceTypeInfo("");
  const meta = info.metaFor(p.type);
  const save = usePlaceSave(p);
  const tr = useTranslatedFields("place", p.id, PLACE_FIELDS);
  const t = useT();
  const { width } = useWindowDimensions();
  const gutter = usePageGutter();
  const [reporting, setReporting] = useState(false);
  const [showHours, setShowHours] = useState(false);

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
  const hours = hoursSummary(p.hours);
  const contentWidth = Math.min(width, CONTENT_MAX_WIDTH + gutter * 2) - gutter * 2;
  const photoHeight = Math.round(Math.min(360, contentWidth / 1.9));
  const addressTitle = p.addressLine?.trim() || p.city || address || t("mobile.places.addressMissing", "Address not listed");
  const addressLine2 = [p.addressLine?.trim() ? [p.city, p.postcode].filter(Boolean).join(" ") : p.postcode, regionName, countryName].filter((x): x is string => !!x && !!x.trim()).join(", ");

  const typePill = (
    <View style={{ position: "absolute", top: spacing.md, left: spacing.md, flexDirection: "row", gap: spacing.xs, flexWrap: "wrap" }}>
      <TypePill meta={meta} onPhoto />
    </View>
  );

  return (
    <Page
      area="places"
      title=""
      back
      right={
        <>
          <IconButton icon="share" label={t("mobile.places.share", "Share this place")} tone="glass" onPress={() => sharePlace(p)} />
          <IconButton
            icon={save.on ? "bookmark" : "bookmark-border"}
            label={save.on ? t("mobile.places.savedRemoveA11y", "Saved. Tap to remove {name} from your saved places", { name: p.name }) : t("mobile.places.saveNameA11y", "Save {name}", { name: p.name })}
            tone="glass"
            color={save.on ? gold : undefined}
            selected={save.on}
            disabled={save.pending}
            onPress={() => void save.toggle()}
          />
        </>
      }
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      <View style={{ gap: spacing.lg, marginTop: -spacing.xs }}>
        {/* Photos */}
        {gallery.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={contentWidth * 0.86 + spacing.sm}
            decelerationRate="fast"
            style={{ marginHorizontal: -gutter }}
            contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: gutter }}
            accessibilityLabel={t.plural("mobile.places.photoCount", gallery.length, { one: "{count} photo", other: "{count} photos" })}
          >
            {gallery.map((g, i) => (
              <View key={`${g.url}-${i}`} style={{ width: contentWidth * 0.86, height: photoHeight, borderRadius: radius.card, overflow: "hidden", backgroundColor: colors.surfaceMuted }}>
                <Image
                  source={mediaUrl(g.url)}
                  style={{ width: "100%", height: "100%" }}
                  contentFit="cover"
                  accessibilityLabel={g.alt || t("mobile.places.photoA11y", "Photo {n} of {name}", { n: t.number(i + 1), name: p.name })}
                  transition={150}
                />
                {i === 0 ? typePill : null}
              </View>
            ))}
          </ScrollView>
        ) : (
          <View style={{ height: photoHeight, borderRadius: radius.card, overflow: "hidden", backgroundColor: colors.surfaceMuted }}>
            <Image source={p.coverUrl ? mediaUrl(p.coverUrl) : fallbackArt(p.id)} style={{ width: "100%", height: "100%" }} contentFit="cover" accessibilityLabel={p.name} transition={150} />
            {typePill}
          </View>
        )}

        {/* Title + status */}
        <View style={{ gap: spacing.sm }}>
          <AppText variant="title" style={{ fontSize: 32, lineHeight: 38 }} accessibilityRole="header">
            {tr.pick("name", p.name)}
          </AppText>
          <TranslateToggle tr={tr} color={gold} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, alignItems: "center" }}>
            <OpenBadge hours={p.hours} />
            {p.isDonor ? <DonorPill /> : null}
          </View>
        </View>

        {/* Hours, address, contact */}
        <Card padding={spacing.lg} style={{ paddingVertical: spacing.xs, gap: 0 }}>
          <DetailRow
            icon="calendar-today"
            title={hours[0] ?? t("mobile.places.hoursNotListed", "Hours not listed")}
            subtitle={hours.length > 1 ? hours.slice(1).join(" · ") : hours.length ? undefined : t("mobile.places.hoursMissing", "Hours aren't listed yet — call ahead to check.")}
            onPress={p.hours?.length ? () => setShowHours((x) => !x) : undefined}
            a11y={t("mobile.places.hoursTitle", "Opening hours")}
            open={p.hours?.length ? showHours : undefined}
            divider
          />
          {showHours && p.hours?.length ? (
            <View style={{ paddingVertical: spacing.sm, gap: spacing.xs, borderBottomWidth: 1, borderBottomColor: colors.borderSoft }}>
              <HoursTable hours={p.hours} color={gold} />
              <AppText variant="caption" tone="muted" style={{ paddingHorizontal: spacing.md }}>
                {t("mobile.places.hoursNote", "Shown in your phone's time. Hours can change — call ahead if you can.")}
              </AppText>
            </View>
          ) : null}
          <DetailRow
            icon="place"
            title={addressTitle}
            subtitle={addressLine2 || undefined}
            onPress={located ? () => void openInMaps(p) : undefined}
            a11y={located ? t("mobile.places.showInMapsA11y", "Show {name} in your maps app", { name: p.name }) : undefined}
            divider={!!(p.phone || p.website || p.email || p.room)}
          />
          {p.phone ? <DetailRow icon="call" title={p.phone} subtitle={t("mobile.places.call", "Call")} onPress={() => openPhone(p.phone ?? "")} a11y={t("mobile.places.callName", "Call {name}", { name: p.name })} divider={!!(p.website || p.email || p.room)} /> : null}
          {p.website && /^https?:\/\//i.test(p.website) ? (
            <DetailRow icon="language" title={t("mobile.places.website", "Website")} subtitle={host} onPress={() => openWebsite(p.website ?? "")} divider={!!(p.email || p.room)} />
          ) : null}
          {p.email ? <DetailRow icon="mail-outline" title={t("mobile.places.email", "Email")} subtitle={p.email} onPress={() => openEmail(p.email ?? "")} divider={!!p.room} /> : null}
          {p.room ? (
            <DetailRow
              icon="forum"
              title={t("mobile.places.joinChat", "Join the chat")}
              subtitle={t.plural("mobile.places.roomMembers", p.room.memberCount, { one: "{name} · {count} member", other: "{name} · {count} members" }, { name: p.room.name })}
              onPress={() => router.push(`/chatrooms/${p.room?.slug ?? ""}`)}
              a11y={t.plural("mobile.places.joinRoomA11y", p.room.memberCount, { one: "Join the chat room {name}, {count} member", other: "Join the chat room {name}, {count} members" }, { name: p.room.name })}
            />
          ) : null}
        </Card>

        {p.summary ? (
          <AppText tone="muted" style={{ fontSize: 15.5, lineHeight: 23 }}>
            {tr.pick("summary", p.summary)}
          </AppText>
        ) : null}

        {/* Get directions + Report */}
        <View style={{ flexDirection: "row", gap: spacing.md, flexWrap: "wrap" }}>
          {located ? (
            <View style={{ flexGrow: 1, flexBasis: 140 }}>
              <Button
                title={t("mobile.places.getDirections", "Get directions")}
                icon="place"
                onPress={() => void openDirections(p)}
                accessibilityLabel={t("mobile.places.directionsInMapsA11y", "Directions to {name} in your maps app", { name: p.name })}
              />
            </View>
          ) : null}
          <View style={{ flexGrow: 1, flexBasis: 120 }}>
            <Button
              title={t("mobile.places.report", "Report")}
              variant="secondary"
              onPress={() => setReporting(true)}
              accessibilityLabel={t("mobile.places.reportA11y", "Report a problem with this listing")}
            />
          </View>
        </View>
      </View>

      {/* Needs */}
      {p.needs ? (
        <Card padding={spacing.lg}>
          <GroupHeading label={t("mobile.places.needsTitle", "What they need")} />
          <AppText>{p.needs}</AppText>
        </Card>
      ) : null}

      {/* About */}
      {p.about ? (
        <View style={{ gap: spacing.sm }}>
          <GroupHeading label={t("mobile.places.aboutTitle", "About")} />
          <Markdown text={tr.pick("about", p.about)} color={gold} />
        </View>
      ) : null}

      {/* Map */}
      {isMappable(p) ? (
        <View style={{ gap: spacing.sm }}>
          <GroupHeading label={t("mobile.places.whereTitle", "Where to find it")} />
          <PlaceMiniMap latitude={p.latitude} longitude={p.longitude} name={p.name} color={gold} onPress={() => void openInMaps(p)} />
        </View>
      ) : null}

      <AppText variant="caption" tone="muted">
        {save.count ? t("mobile.places.savedCompact", "{count} saved", { count: compact(save.count) }) : t("mobile.places.beFirstToSave", "Be the first to save it")}
        {p.viewCount ? t.plural("mobile.places.viewsSuffix", p.viewCount, { one: "· {count} view", other: "· {count} views" }, { count: compact(p.viewCount) }) : ""}
      </AppText>

      <ReportPlaceSheet visible={reporting} placeId={p.id} placeName={p.name} onClose={() => setReporting(false)} />
    </Page>
  );
}

export default function PlaceDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const t = useT();
  const place = usePlace(slug ?? "");

  if (place.data) return <PlaceView place={place.data} refreshing={place.isRefetching} onRefresh={() => void place.refetch()} />;

  if (place.isPending) return <PageSkeleton layout="detail" />;
  const notFound = isApiError(place.error) && place.error.status === 404;
  return (
    <Page area="places" title={t("mobile.places.placeTitle", "Place")} back>
      {notFound ? (
        <EmptyState
          emoji="🧭"
          title={t("mobile.places.notFoundTitle", "We can't find that place")}
          message={t("mobile.places.notFoundMessage", "It may have been removed, or it's still waiting for review.")}
          actionLabel={t("mobile.places.browsePlaces", "Browse places")}
          onAction={() => router.replace("/places")}
        />
      ) : (
        <ErrorView error={place.error} onRetry={() => void place.refetch()} />
      )}
    </Page>
  );
}
