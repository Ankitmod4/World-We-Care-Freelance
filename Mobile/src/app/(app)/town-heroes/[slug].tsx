import { Share, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { env } from "@/config/env";
import { longDate } from "@/features/content";
import { ReportButton } from "@/features/feed/components/ReportButton";
import { TranslateToggle, useTranslatedFields } from "@/features/feed";
import { heroPhoto, PhotoPill, useHero, useHeroHeart } from "@/features/heroes";
import { editHref } from "@/features/submissions";
import { isApiError } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { useStatusColors, useTheme } from "@/theme";
import { AppText, Button, Card, CONTENT_MAX_WIDTH, EmptyState, ErrorView, GroupHeading, Icon, IconButton, Markdown, Page, PageSkeleton, usePageGutter } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";

const HERO_FIELDS = ["heroName", "town", "summary", "body"] as const;

type HeroDetail = PM.TownHeroDetailResponse["hero"];

function shareHero(h: HeroDetail) {
  const url = `${env.apiUrl}/town-heroes/${h.slug}`;
  const t = getT();
  const message = h.town
    ? t("mobile.heroes.shareMessageTown", "Meet {name} of {town}, a town hero — {url}", { name: h.heroName, town: h.town, url })
    : t("mobile.heroes.shareMessage", "Meet {name}, a town hero — {url}", { name: h.heroName, url });
  void Share.share({ title: h.heroName, message, url }).catch(() => undefined);
}

function HeroView({ hero: h, refreshing, onRefresh }: { hero: HeroDetail; refreshing: boolean; onRefresh: () => void }) {
  const { colors, spacing, radius, gold, typography } = useTheme();
  const status = useStatusColors();
  const t = useT();
  const { width } = useWindowDimensions();
  const gutter = usePageGutter();
  const approved = h.status === "APPROVED";
  const tr = useTranslatedFields("townHero", h.id, HERO_FIELDS);
  const heart = useHeroHeart(h);
  const contentWidth = Math.min(width, CONTENT_MAX_WIDTH + gutter * 2) - gutter * 2;
  const photoHeight = Math.round(Math.min(380, contentWidth / 1.7));

  const nominated =
    h.isAnonymous || !h.nominatorName
      ? h.isOwn
        ? t("mobile.heroes.nominatedByYouHidden", "Nominated by you (your name is hidden from readers)")
        : t("mobile.heroes.nominatedByNeighbour", "Nominated by a neighbour")
      : h.isOwn
        ? t("mobile.heroes.nominatedByYou", "Nominated by you")
        : t("mobile.heroes.nominatedBy", "Nominated by {name}", { name: h.nominatorName });
  const meta = [h.town ? tr.pick("town", h.town) : null, nominated, h.approvedAt ? t("mobile.heroes.onWallSinceShort", "on the wall since {date}", { date: longDate(h.approvedAt) }) : null]
    .filter(Boolean)
    .join(" · ");
  const hearts = t.plural("mobile.heroes.heartCount", heart.count, { one: "{count} heart", other: "{count} hearts" });
  const editButton = (
    <View style={{ flexDirection: "row" }}>
      <Button title={t("mobile.submissions.edit", "Edit")} icon="edit" variant="tonal" size="sm" onPress={() => router.push(editHref("hero", h.id))} />
    </View>
  );
  const story = h.body?.trim() ? <Markdown text={tr.pick("body", h.body)} color={gold} /> : null;
  const sendHeart = approved ? (
    <Button
      title={heart.on ? t("mobile.heroes.heartSent", "Heart sent") : t("mobile.heroes.sendAHeart", "Send a heart")}
      icon={heart.on ? "favorite" : "favorite-border"}
      variant={heart.on ? "tonal" : "primary"}
      disabled={heart.pending}
      onPress={() => void heart.toggle()}
      accessibilityLabel={
        heart.on
          ? t("mobile.heroes.heartOnA11y", "You cheered for {name}. {hearts}", { name: h.heroName, hearts })
          : t("mobile.heroes.heartOffA11y", "Cheer for {name}. {hearts}", { name: h.heroName, hearts })
      }
      accessibilityState={{ selected: heart.on, disabled: heart.pending }}
    />
  ) : null;

  return (
    <Page
      area="heroes"
      title=""
      back
      right={approved ? <IconButton icon="ios-share" label={t("mobile.heroes.share", "Share this hero")} tone="glass" onPress={() => shareHero(h)} /> : undefined}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      {h.isOwn && h.status === "PENDING" ? (
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} accessibilityRole="alert">
            <Icon name="hourglass-top" size={20} color={status.text.warning} />
            <AppText variant="cardTitle" style={{ flex: 1 }}>
              {t("mobile.heroes.inReview", "In review")}
            </AppText>
          </View>
          <AppText tone="muted">{t("mobile.heroes.inReviewMessage", "Only you can see this for now. A moderator will read it soon — we'll let you know when it's on the wall.")}</AppText>
          {editButton}
        </Card>
      ) : null}
      {h.isOwn && h.status === "REJECTED" ? (
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} accessibilityRole="alert">
            <Icon name="error-outline" size={20} color={status.text.danger} />
            <AppText variant="cardTitle" style={{ flex: 1 }}>
              {t("mobile.heroes.notApproved", "Not approved")}
            </AppText>
          </View>
          <AppText tone="muted">
            {h.rejectionReason ? t("mobile.heroes.rejectionReason", "Reason: {reason}", { reason: h.rejectionReason }) : t("mobile.heroes.notApprovedMessage", "Our team didn't approve this nomination.")}
          </AppText>
          {editButton}
        </Card>
      ) : null}

      <View style={{ gap: spacing.lg, marginTop: -spacing.xs }}>
        <View style={{ height: photoHeight, borderRadius: radius.card, overflow: "hidden", backgroundColor: colors.surfaceMuted }}>
          <Image source={heroPhoto(h)} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={150} accessibilityLabel={h.photoAlt || h.heroName} />
          <View style={{ position: "absolute", top: spacing.md, left: spacing.md, right: spacing.md, flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
            <PhotoPill label={t("mobile.heroes.townHeroCategory", "Town hero · {category}", { category: h.category.name })} />
            {h.isFeatured ? <PhotoPill label={t("mobile.heroes.featured", "Featured")} gold /> : null}
          </View>
        </View>

        <View style={{ gap: spacing.xs }}>
          <AppText variant="title" style={{ fontSize: 32, lineHeight: 38 }} accessibilityRole="header">
            {tr.pick("heroName", h.heroName)}
          </AppText>
          <AppText tone="muted" style={{ fontSize: 14.5, lineHeight: 20 }}>
            {meta}
          </AppText>
          <TranslateToggle tr={tr} color={gold} />
        </View>

        <Card padding={spacing.lg} style={{ flexDirection: "row", alignItems: "baseline", gap: spacing.md, paddingVertical: spacing.lg + 2 }}>
          <AppText accessibilityLabel={hearts} style={[typography.stat, { fontSize: 34, lineHeight: 40, color: gold, fontVariant: ["tabular-nums"] }]}>
            {t.number(heart.count)}
          </AppText>
          <AppText tone="muted" style={{ fontSize: 15.5 }} accessibilityElementsHidden importantForAccessibility="no">
            {t.plural("mobile.heroes.heartsWord", heart.count, { one: "heart", other: "hearts" })}
          </AppText>
        </Card>

        {h.summary ? (
          <AppText tone="muted" style={{ fontSize: 15.5, lineHeight: 23 }}>
            {tr.pick("summary", h.summary)}
          </AppText>
        ) : (
          story
        )}

        {sendHeart}
      </View>

      {h.summary && story ? (
        <View style={{ gap: spacing.sm }}>
          <GroupHeading label={t("mobile.heroes.theirStory", "Their story")} />
          {story}
        </View>
      ) : null}

      {approved && !h.isOwn ? <ReportButton kind="TOWN_HERO" id={h.id} /> : null}
    </Page>
  );
}

export default function TownHeroDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const t = useT();
  const hero = useHero(slug ?? "");

  if (hero.data) return <HeroView hero={hero.data} refreshing={hero.isRefetching} onRefresh={() => void hero.refetch()} />;

  if (hero.isPending) return <PageSkeleton layout="detail" />;
  const notFound = isApiError(hero.error) && hero.error.status === 404;
  return (
    <Page area="heroes" title={t("mobile.heroes.detailTitle", "Town hero")} back>
      {notFound ? (
        <EmptyState
          emoji="🧭"
          title={t("mobile.heroes.notFoundTitle", "We can't find that hero")}
          message={t("mobile.heroes.notFoundMessage", "The story may have been removed, or it's still waiting for review.")}
          actionLabel={t("mobile.heroes.seeAll", "See all town heroes")}
          onAction={() => router.replace("/town-heroes")}
        />
      ) : (
        <ErrorView error={hero.error} onRetry={() => void hero.refetch()} />
      )}
    </Page>
  );
}
