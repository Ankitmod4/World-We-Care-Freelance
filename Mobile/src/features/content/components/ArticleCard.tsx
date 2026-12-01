/**
 * Magazine cards (Design.md §7): the featured hero, the list card and the
 * narrow rail card used for "Related".
 */
import { memo } from "react";
import { Pressable, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useT, type TFunction } from "@/lib/i18n";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Avatar, Card, Icon, StatusPill } from "@/ui";
import type { Content as C } from "@/types/api-types";
import { compact } from "../format";
import { Cover } from "./Cover";

const EMOJI = "📰";

function metaLine(t: TFunction, a: C.ArticleCard): string {
  return [a.readMinutes ? t("mobile.content.minRead", "{min} min read", { min: a.readMinutes }) : null, a.publishedAt ? t.date(a.publishedAt, { day: "numeric", month: "short" }) : null]
    .filter(Boolean)
    .join(" · ");
}

function spokenLabel(t: TFunction, a: C.ArticleCard): string {
  return [
    a.title,
    a.category?.name,
    a.authorNameSnapshot ? t("mobile.content.byAuthor", "by {name}", { name: a.authorNameSnapshot }) : null,
    a.readMinutes ? t("mobile.content.minuteReadA11y", "{min} minute read", { min: a.readMinutes }) : null,
    t.plural("mobile.content.reactionsCount", a.likeCount, { one: "{count} reaction", other: "{count} reactions" }),
  ]
    .filter(Boolean)
    .join(". ");
}

/** Small icon + number pair. */
function Stat({ icon, value, color }: { icon: "favorite" | "chat-bubble-outline" | "visibility"; value: number; color: string }) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xxs + 1 }}>
      <Icon name={icon} size={14} color={color} />
      <AppText variant="caption" style={{ color, fontWeight: "600" }}>
        {compact(value)}
      </AppText>
    </View>
  );
}

/** Full-width featured story: photo (or art) with a scrim, ★ Featured pill and white text. */
export const ArticleHeroCard = memo(function ArticleHeroCard({ article, onPress }: { article: C.ArticleCard; onPress: () => void }) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("articles");
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.content.featuredA11y", "Featured. {label}", { label: spokenLabel(t, article) })}
      accessibilityHint={t("mobile.content.opensArticle", "Opens the article")}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.985 : 1 }] })}
    >
      <Cover uri={article.coverUrl} emoji={EMOJI} palette={a} aspectRatio={1} rounded={radius.xl} alt={article.coverAlt}>
        <LinearGradient
          colors={["transparent", colors.scrim]}
          locations={[0.25, 1]}
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
          pointerEvents="none"
        />
        <View style={{ position: "absolute", top: spacing.md, left: spacing.md, paddingHorizontal: spacing.sm + 2, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: colors.onHero }}>
          <AppText style={{ fontSize: 12, lineHeight: 16, fontWeight: "800", color: statusColors.gold }}>{t("mobile.content.featured", "★ Featured")}</AppText>
        </View>
        <View style={{ position: "absolute", left: spacing.lg, right: spacing.lg, bottom: spacing.lg, gap: spacing.sm }}>
          {article.category ? (
            <View style={{ alignSelf: "flex-start", paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: a.strong }}>
              <AppText style={{ fontSize: 11, lineHeight: 14, fontWeight: "700", color: colors.onHero }}>{article.category.name}</AppText>
            </View>
          ) : null}
          <AppText style={{ fontSize: 22, lineHeight: 28, fontWeight: "800", color: colors.onHero }} numberOfLines={3}>
            {article.title}
          </AppText>
          {article.excerpt ? (
            <AppText style={{ color: colors.onHeroMuted }} numberOfLines={2}>
              {article.excerpt}
            </AppText>
          ) : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
            <Avatar uri={article.authorAvatarSnapshot} name={article.authorNameSnapshot ?? "World We Care"} size={26} color={a.color} />
            <AppText variant="caption" style={{ color: colors.onHero, fontWeight: "700", flexShrink: 1 }} numberOfLines={1}>
              {article.authorNameSnapshot ?? "World We Care"}
            </AppText>
            {article.readMinutes ? (
              <AppText variant="caption" style={{ color: colors.onHeroMuted }}>
                · {t("mobile.content.minRead", "{min} min read", { min: article.readMinutes })}
              </AppText>
            ) : null}
            <Stat icon="favorite" value={article.likeCount} color={colors.onHero} />
          </View>
        </View>
      </Cover>
    </Pressable>
  );
});

/** List card: square thumbnail, category, title, excerpt and a meta row. */
export const ArticleCard = memo(function ArticleCard({ article, onPress }: { article: C.ArticleCard; onPress: () => void }) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("articles");
  const meta = metaLine(t, article);
  return (
    <Card onPress={onPress} accessibilityLabel={spokenLabel(t, article)} color={a.color}>
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        <Cover uri={article.coverUrl} emoji={EMOJI} palette={{ color: a.second, deep: a.deep }} size={96} rounded={radius.md} alt={article.coverAlt} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          {article.category ? <StatusPill label={article.category.name} color={a.text} /> : null}
          <AppText variant="cardTitle" numberOfLines={2}>
            {article.title}
          </AppText>
          {article.excerpt ? (
            <AppText variant="caption" tone="muted" numberOfLines={2}>
              {article.excerpt}
            </AppText>
          ) : null}
        </View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Avatar uri={article.authorAvatarSnapshot} name={article.authorNameSnapshot ?? "World We Care"} size={22} color={a.color} />
        <AppText variant="caption" tone="muted" numberOfLines={1} style={{ flex: 1 }}>
          <AppText variant="caption" style={{ fontWeight: "700", color: colors.text }}>
            {article.authorNameSnapshot ?? "World We Care"}
          </AppText>
          {meta ? ` · ${meta}` : ""}
        </AppText>
        <Stat icon="favorite" value={article.likeCount} color={a.text} />
        <Stat icon="chat-bubble-outline" value={article.commentCount} color={colors.textMuted} />
      </View>
    </Card>
  );
});

/** Narrow card for horizontal rails ("Related"). */
export const ArticleRailCard = memo(function ArticleRailCard({ article, onPress, width = 220 }: { article: C.ArticleCard; onPress: () => void; width?: number }) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("articles");
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={spokenLabel(t, article)}
      style={({ pressed }) => ({ width, gap: spacing.sm, transform: [{ scale: pressed ? 0.98 : 1 }] })}
    >
      <Cover uri={article.coverUrl} emoji={EMOJI} palette={a} aspectRatio={3 / 2} rounded={radius.lg + 2} alt={article.coverAlt}>
        {article.category ? (
          <View style={{ position: "absolute", left: spacing.sm, bottom: spacing.sm, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.surface }}>
            <AppText style={{ fontSize: 11, lineHeight: 14, fontWeight: "700", color: a.text }}>{article.category.name}</AppText>
          </View>
        ) : null}
      </Cover>
      <AppText variant="cardTitle" numberOfLines={2}>
        {article.title}
      </AppText>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        {article.readMinutes ? (
          <AppText variant="caption" tone="muted">
            {t("mobile.content.minRead", "{min} min read", { min: article.readMinutes })}
          </AppText>
        ) : null}
        <Stat icon="favorite" value={article.likeCount} color={a.text} />
      </View>
    </Pressable>
  );
});
