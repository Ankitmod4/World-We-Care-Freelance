/**
 * Magazine cards from the designs: the featured photo card, the LATEST row
 * (thumbnail, gold category, title, "9 min · 1.2k reads") and the narrow
 * rail card used for "Related reads". Stories without a cover get a steady
 * scene photo (`fallbackArt`) so they still look like photo cards.
 */
import { memo, useCallback } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/api";
import { useT, type TFunction } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Icon } from "@/ui";
import type { Content as C } from "@/types/api-types";
import { articlesApi } from "../api";
import { compact } from "../format";
import { contentKeys, useOptimisticToggle } from "../hooks";
import { Cover } from "./Cover";

const EMOJI = "📰";
/** Gold that reads on photos in both schemes. */
const PHOTO_GOLD = "#F0CB82";

function spokenLabel(t: TFunction, a: C.ArticleCard): string {
  return [
    a.title,
    a.category?.name,
    a.authorNameSnapshot ? t("mobile.content.byAuthor", "by {name}", { name: a.authorNameSnapshot }) : null,
    a.readMinutes ? t("mobile.content.minuteReadA11y", "{min} minute read", { min: a.readMinutes }) : null,
    t.plural("mobile.articles.readsCount", a.viewCount, { one: "{count} read", other: "{count} reads" }, { count: compact(a.viewCount) }),
  ]
    .filter(Boolean)
    .join(". ");
}

/** "RECOVERY · 6 MIN READ" — the gold kicker over titles. */
export function articleKicker(t: TFunction, a: Pick<C.ArticleCard, "category" | "readMinutes">): string {
  return [a.category?.name, a.readMinutes ? t("mobile.content.minRead", "{min} min read", { min: a.readMinutes }) : null].filter(Boolean).join(" · ");
}

/** "9 min · 1.2k reads" */
function rowMeta(t: TFunction, a: C.ArticleCard): string {
  return [
    a.readMinutes ? t("mobile.articles.minShort", "{min} min", { min: a.readMinutes }) : null,
    t.plural("mobile.articles.readsCount", a.viewCount, { one: "{count} read", other: "{count} reads" }, { count: compact(a.viewCount) }),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** 44pt bookmark toggle beside a row (optimistic; keeps Saved and the reader in sync). */
function ArticleSaveButton({ article }: { article: C.ArticleCard }) {
  const { colors, gold } = useTheme();
  const t = useT();
  const qc = useQueryClient();
  const send = useCallback(async () => {
    const r = await articlesApi.save(article.id);
    qc.setQueryData<C.ArticleDetailResponse>(contentKeys.articles.detail(article.slug), (d) => (d ? { ...d, article: { ...d.article, saved: r.saved, saveCount: r.saveCount } } : d));
    return { on: r.saved, count: r.saveCount };
  }, [qc, article.id, article.slug]);
  const settled = useCallback(() => void qc.invalidateQueries({ queryKey: queryKeys.saved.articles }), [qc]);
  const save = useOptimisticToggle({ on: !!article.saved, count: article.saveCount }, send, settled);
  return (
    <Pressable
      onPress={() => void save.toggle()}
      accessibilityRole="button"
      accessibilityState={{ selected: save.on, busy: save.pending }}
      accessibilityLabel={save.on ? t("mobile.articles.unsaveA11y", "Saved. Tap to remove {title} from Saved", { title: article.title }) : t("mobile.articles.saveA11y", "Save {title} for later", { title: article.title })}
      style={({ pressed }) => ({ width: 44, height: 44, marginRight: -10, alignItems: "center", justifyContent: "center", borderRadius: 22, opacity: pressed ? 0.6 : 1 })}
    >
      <Icon name={save.on ? "bookmark" : "bookmark-border"} size={20} color={save.on ? gold : colors.textSubtle} />
    </Pressable>
  );
}

/** Full-width featured story: photo with a dark scrim, "Featured" badge, gold kicker, serif title, byline. */
export const ArticleHeroCard = memo(function ArticleHeroCard({ article, onPress }: { article: C.ArticleCard; onPress: () => void }) {
  const { colors, spacing, radius, motion } = useTheme();
  const t = useT();
  const kicker = articleKicker(t, article);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.content.featuredA11y", "Featured. {label}", { label: spokenLabel(t, article) })}
      accessibilityHint={t("mobile.content.opensArticle", "Opens the article")}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? motion.pressScale.card : 1 }] })}
    >
      <Cover uri={article.coverUrl} fallback={article.id} emoji={EMOJI} palette={{ color: colors.brand, deep: colors.brand }} aspectRatio={null} rounded={radius.card} alt={article.coverAlt} style={{ minHeight: 190, justifyContent: "flex-end" }}>
        <LinearGradient
          colors={["rgba(10,8,24,0)", "rgba(10,8,24,0.55)", "rgba(10,8,24,0.88)"]}
          locations={[0.2, 0.55, 1]}
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
          pointerEvents="none"
        />
        <View style={{ position: "absolute", top: spacing.sm + 2, left: spacing.sm + 2, paddingHorizontal: spacing.sm + 2, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: "rgba(40,34,40,0.62)" }}>
          <AppText style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: colors.onHero }}>{t("mobile.content.featured", "Featured")}</AppText>
        </View>
        {/* In normal flow, so a long title makes the card taller instead of being cut off. */}
        <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, paddingTop: 72, gap: 2 }}>
          {kicker ? (
            <AppText style={{ fontSize: 11, lineHeight: 15, fontWeight: "600", letterSpacing: 1.6, textTransform: "uppercase", color: PHOTO_GOLD }}>{kicker}</AppText>
          ) : null}
          <AppText display style={{ fontSize: 24, lineHeight: 27, color: colors.onHero }}>
            {article.title}
          </AppText>
          <AppText style={{ fontSize: 13, lineHeight: 18, color: colors.onHeroMuted, marginTop: spacing.xs }}>
            {t("mobile.articles.byAuthor", "By {name}", { name: article.authorNameSnapshot ?? "World We Care" })}
          </AppText>
        </View>
      </Cover>
    </Pressable>
  );
});

/** LATEST row: rounded thumbnail, gold category, title, "9 min · 1.2k reads"; bookmark beside it. */
export const ArticleCard = memo(function ArticleCard({ article, onPress }: { article: C.ArticleCard; onPress: () => void }) {
  const { spacing, gold, motion } = useTheme();
  const t = useT();
  const { width, fontScale } = useWindowDimensions();
  const thumb = width / fontScale < 330 ? 56 : 66;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingVertical: spacing.md }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={spokenLabel(t, article)}
        accessibilityHint={t("mobile.content.opensArticle", "Opens the article")}
        style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.md, transform: [{ scale: pressed ? motion.pressScale.card : 1 }] })}
      >
        <Cover uri={article.coverUrl} fallback={article.id} emoji={EMOJI} palette={{ color: gold, deep: gold }} size={thumb} rounded={16} alt={article.coverAlt} />
        <View style={{ flex: 1, gap: 1 }}>
          {article.category ? (
            <AppText style={{ fontSize: 11, lineHeight: 15, fontWeight: "600", letterSpacing: 1.4, textTransform: "uppercase", color: gold }}>{article.category.name}</AppText>
          ) : null}
          <AppText style={{ fontSize: 15.5, lineHeight: 20, fontWeight: "700" }}>{article.title}</AppText>
          <AppText variant="caption" tone="muted">
            {rowMeta(t, article)}
          </AppText>
        </View>
      </Pressable>
      {article.saved !== undefined ? <ArticleSaveButton article={article} /> : null}
    </View>
  );
});

/** Narrow photo card for horizontal rails ("Related reads"). */
export const ArticleRailCard = memo(function ArticleRailCard({ article, onPress, width = 220 }: { article: C.ArticleCard; onPress: () => void; width?: number }) {
  const { colors, spacing, radius, gold, motion } = useTheme();
  const t = useT();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={spokenLabel(t, article)}
      style={({ pressed }) => ({ width, gap: spacing.xs, transform: [{ scale: pressed ? motion.pressScale.card : 1 }] })}
    >
      <Cover uri={article.coverUrl} fallback={article.id} emoji={EMOJI} palette={{ color: colors.brand, deep: colors.brand }} aspectRatio={3 / 2} rounded={radius.card - 4} alt={article.coverAlt} thumb />
      {article.category ? (
        <AppText style={{ fontSize: 11, lineHeight: 15, fontWeight: "600", letterSpacing: 1.4, textTransform: "uppercase", color: gold, marginTop: spacing.xs }}>{article.category.name}</AppText>
      ) : null}
      <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "700" }}>{article.title}</AppText>
      <AppText variant="caption" tone="muted">
        {rowMeta(t, article)}
      </AppText>
    </Pressable>
  );
});
