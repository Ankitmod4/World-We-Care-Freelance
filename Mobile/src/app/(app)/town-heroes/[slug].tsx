import { Share, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { env } from "@/config/env";
import { Cover, longDate } from "@/features/content";
import { ReportButton } from "@/features/feed/components/ReportButton";
import { TranslateToggle, useTranslatedFields } from "@/features/feed";
import { CategoryTag, HeartButton, useCategoryColor, useHero } from "@/features/heroes";
import { editHref } from "@/features/submissions";
import { isApiError } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { alpha, useArea, useStatusColors, useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, Icon, IconButton, LoadingView, Markdown, Page } from "@/ui";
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
  const { colors, spacing, radius } = useTheme();
  const status = useStatusColors();
  const t = useT();
  const a = useArea("heroes");
  const c = useCategoryColor(h.category);
  const approved = h.status === "APPROVED";
  const tr = useTranslatedFields("townHero", h.id, HERO_FIELDS);
  const editButton = (
    <View style={{ flexDirection: "row" }}>
      <Button title={t("mobile.submissions.edit", "Edit")} icon="edit" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => router.push(editHref("hero", h.id))} />
    </View>
  );

  return (
    <Page
      area="heroes"
      title={t("mobile.heroes.detailTitle", "Town hero")}
      subtitle={`${h.category.name}`}
      back
      right={approved ? <IconButton icon="share" label={t("mobile.heroes.share", "Share this hero")} tone="glass" onPress={() => shareHero(h)} /> : undefined}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      {h.isOwn && h.status === "PENDING" ? (
        <Card color={status.fill.warning} tinted>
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
        <Card color={status.fill.danger} tinted>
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

      <Cover uri={h.photoUrl} emoji={h.category.emoji ?? a.emoji} palette={{ color: c, deep: a.deep }} aspectRatio={4 / 3} alt={h.photoAlt || h.heroName}>
        <LinearGradient colors={[alpha(colors.text, "00"), colors.scrim]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "50%" }} pointerEvents="none" />
        {h.isFeatured ? (
          <View style={{ position: "absolute", top: spacing.md, left: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.pill, backgroundColor: colors.surface }}>
            <AppText variant="pill" style={{ color: status.text.gold }}>{t("mobile.heroes.featured", "Featured")}</AppText>
          </View>
        ) : null}
        <View style={{ position: "absolute", left: spacing.lg, right: spacing.lg, bottom: spacing.lg, gap: spacing.xxs }}>
          <AppText variant="hero" style={{ color: colors.onHero }} accessibilityRole="header">
            {tr.pick("heroName", h.heroName)}
          </AppText>
          {h.town ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xxs }}>
              <Icon name="place" size={16} color={colors.onHeroMuted} />
              <AppText style={{ color: colors.onHeroMuted, fontWeight: "600" }}>{tr.pick("town", h.town)}</AppText>
            </View>
          ) : null}
        </View>
      </Cover>

      <View style={{ gap: spacing.sm }}>
        <CategoryTag category={h.category} />
        <TranslateToggle tr={tr} color={a.text} />
        {h.summary ? (
          <View style={{ borderLeftWidth: 3, borderLeftColor: c, paddingLeft: spacing.md }}>
            <AppText style={{ fontStyle: "italic" }} tone="muted">
              {tr.pick("summary", h.summary)}
            </AppText>
          </View>
        ) : null}
        <AppText variant="caption" tone="muted">
          {h.isAnonymous || !h.nominatorName
            ? h.isOwn
              ? t("mobile.heroes.nominatedByYouHidden", "Nominated by you (your name is hidden from readers)")
              : t("mobile.heroes.nominatedByNeighbour", "Nominated by a neighbour")
            : h.isOwn
              ? t("mobile.heroes.nominatedByYou", "Nominated by you")
              : t("mobile.heroes.nominatedBy", "Nominated by {name}", { name: h.nominatorName })}
          {h.approvedAt ? t("mobile.heroes.onWallSince", " · on the wall since {date}", { date: longDate(h.approvedAt) }) : ""}
        </AppText>
      </View>

      <Markdown text={tr.pick("body", h.body)} color={a.text} />

      {approved ? (
        <Card color={a.color} tinted padding={spacing.lg} style={{ alignItems: "center", gap: spacing.md }}>
          <AppText variant="cardTitle" align="center">
            {t("mobile.heroes.madeYourDay", "Did {name} make your day?", { name: h.heroName.split(" ")[0] ?? h.heroName })}
          </AppText>
          <HeartButton hero={h} large />
        </Card>
      ) : null}
      {approved && !h.isOwn ? <ReportButton kind="TOWN_HERO" id={h.id} /> : null}
    </Page>
  );
}

export default function TownHeroDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const t = useT();
  const a = useArea("heroes");
  const hero = useHero(slug ?? "");

  if (hero.data) return <HeroView hero={hero.data} refreshing={hero.isRefetching} onRefresh={() => void hero.refetch()} />;

  const notFound = isApiError(hero.error) && hero.error.status === 404;
  return (
    <Page area="heroes" title={t("mobile.heroes.detailTitle", "Town hero")} back>
      {hero.isPending ? (
        <LoadingView />
      ) : notFound ? (
        <EmptyState
          emoji="🧭"
          title={t("mobile.heroes.notFoundTitle", "We can't find that hero")}
          message={t("mobile.heroes.notFoundMessage", "The story may have been removed, or it's still waiting for review.")}
          color={a.color}
          actionLabel={t("mobile.heroes.seeAll", "See all town heroes")}
          onAction={() => router.replace("/town-heroes")}
        />
      ) : (
        <ErrorView error={hero.error} onRetry={() => void hero.refetch()} />
      )}
    </Page>
  );
}
