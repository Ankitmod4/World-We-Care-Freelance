import { Share, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { env } from "@/config/env";
import { Cover, longDate } from "@/features/content";
import { CategoryTag, HeartButton, useCategoryColor, useHero } from "@/features/heroes";
import { isApiError } from "@/lib/api";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, Icon, IconButton, LoadingView, Markdown, Page } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";

type HeroDetail = PM.TownHeroDetailResponse["hero"];

function shareHero(h: HeroDetail) {
  const url = `${env.apiUrl}/town-heroes/${h.slug}`;
  void Share.share({ title: h.heroName, message: `Meet ${h.heroName}${h.town ? ` of ${h.town}` : ""}, a town hero 🦸 — ${url}`, url }).catch(() => undefined);
}

function HeroView({ hero: h, refreshing, onRefresh }: { hero: HeroDetail; refreshing: boolean; onRefresh: () => void }) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("heroes");
  const c = useCategoryColor(h.category);
  const approved = h.status === "APPROVED";

  return (
    <Page
      area="heroes"
      title="Town hero 🦸"
      subtitle={`${h.category.emoji ? `${h.category.emoji} ` : ""}${h.category.name}`}
      back
      right={approved ? <IconButton icon="share" label="Share this hero" tone="glass" onPress={() => shareHero(h)} /> : undefined}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      {h.isOwn && h.status === "PENDING" ? (
        <Card color={statusColors.warning} tinted>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} accessibilityRole="alert">
            <Icon name="hourglass-top" size={20} color={statusColors.warning} />
            <AppText variant="cardTitle" style={{ flex: 1 }}>
              In review ⏳
            </AppText>
          </View>
          <AppText tone="muted">Only you can see this for now. A moderator will read it soon — we'll let you know when it's on the wall.</AppText>
        </Card>
      ) : null}
      {h.isOwn && h.status === "REJECTED" ? (
        <Card color={statusColors.danger} tinted>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} accessibilityRole="alert">
            <Icon name="error-outline" size={20} color={statusColors.danger} />
            <AppText variant="cardTitle" style={{ flex: 1 }}>
              Not approved
            </AppText>
          </View>
          <AppText tone="muted">{h.rejectionReason ? `Reason: ${h.rejectionReason}` : "Our team didn't approve this nomination."}</AppText>
          <View style={{ flexDirection: "row" }}>
            <Button title="Nominate again" icon="add" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => router.push("/town-heroes/new")} />
          </View>
        </Card>
      ) : null}

      <Cover uri={h.photoUrl} emoji={h.category.emoji ?? a.emoji} palette={{ color: c, deep: a.deep }} aspectRatio={4 / 3} alt={h.photoAlt || h.heroName}>
        <LinearGradient colors={[alpha(colors.text, "00"), colors.scrim]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "50%" }} pointerEvents="none" />
        {h.isFeatured ? (
          <View style={{ position: "absolute", top: spacing.md, left: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.pill, backgroundColor: colors.surface }}>
            <AppText style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: statusColors.gold }}>★ Featured</AppText>
          </View>
        ) : null}
        <View style={{ position: "absolute", left: spacing.lg, right: spacing.lg, bottom: spacing.lg, gap: spacing.xxs }}>
          <AppText style={{ fontSize: 27, lineHeight: 33, fontWeight: "700", color: colors.onHero }} accessibilityRole="header">
            {h.heroName}
          </AppText>
          {h.town ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xxs }}>
              <Icon name="place" size={16} color={colors.onHeroMuted} />
              <AppText style={{ color: colors.onHeroMuted, fontWeight: "600" }}>{h.town}</AppText>
            </View>
          ) : null}
        </View>
      </Cover>

      <View style={{ gap: spacing.sm }}>
        <CategoryTag category={h.category} />
        {h.summary ? (
          <View style={{ borderLeftWidth: 3, borderLeftColor: c, paddingLeft: spacing.md }}>
            <AppText style={{ fontStyle: "italic" }} tone="muted">
              {h.summary}
            </AppText>
          </View>
        ) : null}
        <AppText variant="caption" tone="muted">
          {h.isAnonymous || !h.nominatorName ? (h.isOwn ? "Nominated by you (your name is hidden from readers)" : "Nominated by a neighbour") : `Nominated by ${h.isOwn ? "you" : h.nominatorName}`}
          {h.approvedAt ? ` · on the wall since ${longDate(h.approvedAt)}` : ""}
        </AppText>
      </View>

      <Markdown text={h.body} color={a.text} />

      {approved ? (
        <Card color={a.color} tinted padding={spacing.lg} style={{ alignItems: "center", gap: spacing.md }}>
          <AppText variant="cardTitle" align="center">
            Did {h.heroName.split(" ")[0]} make your day? 💛
          </AppText>
          <HeartButton hero={h} large />
        </Card>
      ) : null}
    </Page>
  );
}

export default function TownHeroDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const a = useArea("heroes");
  const hero = useHero(slug ?? "");

  if (hero.data) return <HeroView hero={hero.data} refreshing={hero.isRefetching} onRefresh={() => void hero.refetch()} />;

  const notFound = isApiError(hero.error) && hero.error.status === 404;
  return (
    <Page area="heroes" title="Town hero 🦸" back>
      {hero.isPending ? (
        <LoadingView />
      ) : notFound ? (
        <EmptyState emoji="🧭" title="We can't find that hero" message="The story may have been removed, or it's still waiting for review." color={a.color} actionLabel="See all town heroes" onAction={() => router.replace("/town-heroes")} />
      ) : (
        <ErrorView error={hero.error} onRetry={() => void hero.refetch()} />
      )}
    </Page>
  );
}
