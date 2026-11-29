import { useState } from "react";
import { Pressable, ScrollView, Share, View } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { env } from "@/config/env";
import { ActionPill, compact, Cover } from "@/features/content";
import {
  addressOf,
  canLocate,
  DonorPill,
  HoursTable,
  OpenBadge,
  openDirections,
  openEmail,
  openInMaps,
  openPhone,
  openWebsite,
  ReportPlaceSheet,
  TypePill,
  usePlace,
  usePlaceSave,
  usePlaceTypeInfo,
} from "@/features/places";
import { isApiError } from "@/lib/api";
import { mediaUrl } from "@/lib/utils/media";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, Icon, IconButton, LoadingView, Markdown, Page, SectionHeader, type IconName } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";

function sharePlace(p: PM.PlaceDetail) {
  const url = `${env.apiUrl}/places/${p.slug}`;
  void Share.share({ title: p.name, message: `${p.name}${p.city ? ` (${p.city})` : ""} — ${url}`, url }).catch(() => undefined);
}

/** Big contact tile: icon disc, label, detail line. */
function ContactTile({ icon, label, detail, onPress, color }: { icon: IconName; label: string; detail?: string; onPress: () => void; color: string }) {
  const { colors, spacing, radius } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={detail ? `${label}: ${detail}` : label}
      style={({ pressed }) => ({
        flexBasis: "47%",
        flexGrow: 1,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        minHeight: 56,
        padding: spacing.sm + spacing.xxs,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: pressed ? alpha(color, "AA") : alpha(color, "40"),
        backgroundColor: alpha(color, "0D"),
        transform: [{ scale: pressed ? 0.97 : 1 }],
      })}
    >
      <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: alpha(color, "26") }}>
        <Icon name={icon} size={20} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="label">{label}</AppText>
        {detail ? (
          <AppText variant="caption" tone="muted" numberOfLines={1}>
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
  const [reporting, setReporting] = useState(false);

  const gallery = [...(p.coverUrl ? [{ url: p.coverUrl, alt: p.name }] : []), ...(p.photos ?? []).filter((x) => x.url && x.url !== p.coverUrl)];
  const address = addressOf(p);
  const located = canLocate(p);
  const host = p.website ? p.website.replace(/^https?:\/\//i, "").replace(/\/$/, "") : "";

  return (
    <Page
      area="places"
      title={`${meta.label} ${meta.emoji}`}
      subtitle={p.country ? `${p.country.emojiFlag ? `${p.country.emojiFlag} ` : ""}${[p.city, p.country.name].filter(Boolean).join(", ")}` : (p.city ?? undefined)}
      back
      right={<IconButton icon="share" label="Share this place" tone="glass" onPress={() => sharePlace(p)} />}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      {/* Photos */}
      {gallery.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToAlignment="start" decelerationRate="fast" contentContainerStyle={{ gap: spacing.sm }} accessibilityLabel={`${gallery.length} photos`}>
          {gallery.map((g, i) => (
            <Image
              key={`${g.url}-${i}`}
              source={mediaUrl(g.url)}
              style={{ width: 280, aspectRatio: 4 / 3, borderRadius: radius.lg, backgroundColor: colors.surfaceMuted }}
              contentFit="cover"
              accessibilityLabel={g.alt || `Photo ${i + 1} of ${p.name}`}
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
          {p.name}
        </AppText>
        {p.summary ? (
          <View style={{ borderLeftWidth: 3, borderLeftColor: meta.color, paddingLeft: spacing.md }}>
            <AppText tone="muted">{p.summary}</AppText>
          </View>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
          <ActionPill
            icon="bookmark-border"
            activeIcon="bookmark"
            label={save.on ? "Saved" : "Save"}
            active={save.on}
            onPress={() => void save.toggle()}
            color={a.text}
            disabled={save.pending}
          />
          <AppText variant="caption" tone="muted">
            {save.count ? `${compact(save.count)} saved` : "Be the first to save it"}
            {p.viewCount ? ` · ${compact(p.viewCount)} views` : ""}
          </AppText>
        </View>
      </View>

      {/* Contact */}
      {located || p.phone || p.website || p.email ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {located ? <ContactTile icon="directions" label="Directions" detail="Open in maps" onPress={() => void openDirections(p)} color={a.text} /> : null}
          {p.phone ? <ContactTile icon="call" label="Call" detail={p.phone} onPress={() => openPhone(p.phone ?? "")} color={a.text} /> : null}
          {p.website && /^https?:\/\//i.test(p.website) ? <ContactTile icon="language" label="Website" detail={host} onPress={() => openWebsite(p.website ?? "")} color={a.second} /> : null}
          {p.email ? <ContactTile icon="mail-outline" label="Email" detail={p.email} onPress={() => openEmail(p.email ?? "")} color={a.second} /> : null}
        </View>
      ) : null}

      {/* Needs */}
      {p.needs ? (
        <Card color={statusColors.warning} tinted padding={spacing.lg}>
          <AppText variant="cardTitle">What they need 🙏</AppText>
          <AppText>{p.needs}</AppText>
        </Card>
      ) : null}

      {/* About */}
      {p.about ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title="About 💬" />
          <Markdown text={p.about} color={a.text} />
        </View>
      ) : null}

      {/* Hours */}
      <View style={{ gap: spacing.sm }}>
        <SectionHeader title="Opening hours 🕘" />
        {p.hours.length ? (
          <Card padding={spacing.sm}>
            <HoursTable hours={p.hours} color={a.color} />
          </Card>
        ) : (
          <AppText tone="muted">Hours aren't listed yet — call ahead to check.</AppText>
        )}
        {p.hours.length ? (
          <AppText variant="caption" tone="muted">
            Shown in your phone's time. Hours can change — call ahead if you can.
          </AppText>
        ) : null}
      </View>

      {/* Address */}
      {address || located ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title="Where to find it 🗺️" />
          <Card padding={spacing.lg}>
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <Icon name="place" size={22} color={a.text} />
              <View style={{ flex: 1 }}>
                {address ? <AppText selectable>{address}</AppText> : null}
                {p.country ? (
                  <AppText variant="caption" tone="muted">
                    {p.country.emojiFlag ? `${p.country.emojiFlag} ` : ""}
                    {p.country.name}
                  </AppText>
                ) : null}
              </View>
            </View>
            {located ? (
              <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
                <Button title="Directions" icon="directions" size="sm" color={a.strong} onPress={() => void openDirections(p)} />
                <Button title="Open in maps" icon="map" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => void openInMaps(p)} />
              </View>
            ) : null}
          </Card>
        </View>
      ) : null}

      {/* Chat room */}
      {p.room ? (
        <Card onPress={() => router.push(`/chatrooms/${p.room?.slug ?? ""}`)} accessibilityLabel={`Join the chat room ${p.room.name}, ${p.room.memberCount} members`} color={a.color} tinted padding={spacing.lg}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <AppText style={{ fontSize: 26, lineHeight: 32 }} accessibilityElementsHidden importantForAccessibility="no">
              💬
            </AppText>
            <View style={{ flex: 1 }}>
              <AppText variant="cardTitle">Join the chat</AppText>
              <AppText variant="caption" tone="muted">
                {p.room.name} · {p.room.memberCount} {p.room.memberCount === 1 ? "member" : "members"}
              </AppText>
            </View>
            <Icon name="chevron-right" size={22} />
          </View>
        </Card>
      ) : null}

      <View style={{ alignItems: "center", paddingTop: spacing.sm }}>
        <Button title="Report a problem" icon="outlined-flag" variant="ghost" size="sm" color={colors.textMuted} onPress={() => setReporting(true)} accessibilityLabel="Report a problem with this listing" />
      </View>

      <ReportPlaceSheet visible={reporting} placeId={p.id} placeName={p.name} onClose={() => setReporting(false)} />
    </Page>
  );
}

export default function PlaceDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const a = useArea("places");
  const place = usePlace(slug ?? "");

  if (place.data) return <PlaceView place={place.data} refreshing={place.isRefetching} onRefresh={() => void place.refetch()} />;

  const notFound = isApiError(place.error) && place.error.status === 404;
  return (
    <Page area="places" title="Place 📍" back>
      {place.isPending ? (
        <LoadingView />
      ) : notFound ? (
        <EmptyState emoji="🧭" title="We can't find that place" message="It may have been removed, or it's still waiting for review." color={a.color} actionLabel="Browse places" onAction={() => router.replace("/places")} />
      ) : (
        <ErrorView error={place.error} onRetry={() => void place.refetch()} />
      )}
    </Page>
  );
}
