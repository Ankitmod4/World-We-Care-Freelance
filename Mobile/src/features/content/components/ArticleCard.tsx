/**
 * Magazine cards (Design.md §7): the featured hero, the list card and the
 * narrow rail card used for "Related".
 */
import { memo, useCallback } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/api";
import { useT, type TFunction } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { alpha, statusText, useArea, usePageColor, useTheme, useTintedFill } from "@/theme";
import { AppText, Emoji, Avatar, Card, Icon, StatusPill } from "@/ui";
import type { Content as C } from "@/types/api-types";
import { articlesApi } from "../api";
import { compact } from "../format";
import { contentKeys, useOptimisticToggle } from "../hooks";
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

/** 44pt bookmark toggle for list cards (optimistic; keeps Saved and the reader in sync). */
function ArticleSaveButton({ article }: { article: C.ArticleCard }) {
  const { colors } = useTheme();
  const t = useT();
  const a = useArea("articles");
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
      style={({ pressed }) => ({ width: 44, height: 44, marginVertical: -10, marginRight: -10, alignItems: "center", justifyContent: "center", borderRadius: 22, backgroundColor: pressed ? alpha(a.color, "22") : "transparent" })}
    >
      <Icon name={save.on ? "bookmark" : "bookmark-border"} size={20} color={save.on ? a.text : colors.textMuted} />
    </Pressable>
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
      <Cover uri={article.coverUrl} emoji={EMOJI} palette={a} aspectRatio={null} rounded={radius.xl} alt={article.coverAlt} style={{ minHeight: 328, justifyContent: "flex-end" }}>
        <LinearGradient
          colors={["transparent", colors.scrim]}
          locations={[0.25, 1]}
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
          pointerEvents="none"
        />
        <View style={{ position: "absolute", top: spacing.md, left: spacing.md, paddingHorizontal: spacing.sm + 2, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: colors.onHero }}>
          {/* The pill is always white, so the light-scheme gold is the readable one. */}
          <AppText variant="pill" style={{ color: statusText.light.gold }}>
            {t("mobile.content.featured", "Featured")}
          </AppText>
        </View>
        {/* In normal flow, so a long title makes the card taller instead of being cut off. */}
        <View style={{ padding: spacing.lg, paddingTop: spacing.xxxl + spacing.md, gap: spacing.sm }}>
          {article.category ? (
            <View style={{ alignSelf: "flex-start", paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: a.strong }}>
              <AppText variant="pill" style={{ color: colors.onHero }}>
                {article.category.name}
              </AppText>
            </View>
          ) : null}
          <AppText variant="hero" style={{ color: colors.onHero }}>
            {article.title}
          </AppText>
          {article.excerpt ? (
            <AppText style={{ color: colors.onHeroMuted }}>
              {article.excerpt}
            </AppText>
          ) : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
            <Avatar uri={article.authorAvatarSnapshot} name={article.authorNameSnapshot ?? "World We Care"} size={26} color={a.color} />
            <AppText variant="caption" style={{ color: colors.onHero, fontWeight: "700", flexShrink: 1 }}>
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
  const { width, fontScale } = useWindowDimensions();
  return (
    <Card onPress={onPress} accessibilityLabel={spokenLabel(t, article)} color={a.color}>
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        <Cover uri={article.coverUrl} emoji={EMOJI} palette={{ color: a.second, deep: a.deep }} size={width / fontScale < 320 ? 64 : 96} rounded={radius.md} alt={article.coverAlt} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          {article.category ? <StatusPill label={article.category.name} color={a.text} /> : null}
          <AppText variant="cardTitle">
            {article.title}
          </AppText>
          {article.excerpt ? (
            <AppText variant="caption" tone="muted">
              {article.excerpt}
            </AppText>
          ) : null}
        </View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Avatar uri={article.authorAvatarSnapshot} name={article.authorNameSnapshot ?? "World We Care"} size={22} color={a.color} />
        <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
          <AppText variant="caption" style={{ fontWeight: "700", color: colors.text }}>
            {article.authorNameSnapshot ?? "World We Care"}
          </AppText>
          {meta ? ` · ${meta}` : ""}
        </AppText>
        <Stat icon="favorite" value={article.likeCount} color={a.text} />
        <Stat icon="chat-bubble-outline" value={article.commentCount} color={colors.textMuted} />
        {article.saved !== undefined ? <ArticleSaveButton article={article} /> : null}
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
      <Cover uri={article.coverUrl} emoji={EMOJI} palette={a} aspectRatio={3 / 2} rounded={radius.lg + 2} alt={article.coverAlt} thumb>
        {article.category ? (
          <View style={{ position: "absolute", left: spacing.sm, bottom: spacing.sm, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.surface }}>
            <AppText variant="pill" style={{ color: a.text }}>
              {article.category.name}
            </AppText>
          </View>
        ) : null}
      </Cover>
      <AppText variant="cardTitle">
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

const HEX = /^#(?:[0-9a-f]{3}){1,2}$/i;

/** Category tile (web /articles grid): emoji, name, description, count and freshness. Empty categories included. */
export const ArticleCategoryTile = memo(function ArticleCategoryTile({ tile, onPress, width = 200 }: { tile: C.ArticleCategoryTile; onPress: () => void; width?: number }) {
  const { colors, spacing, radius } = useTheme();
  const tinted = useTintedFill();
  const colored = usePageColor();
  const t = useT();
  const a = useArea("articles");
  const tint = tile.color && HEX.test(tile.color) ? tile.color : a.color;
  const count = t.plural("mobile.articles.tileCount", tile.count, { one: "{count} story", other: "{count} stories" });
  const fresh = tile.latestAt ? t("mobile.articles.tileUpdated", "updated {time}", { time: timeAgo(tile.latestAt) }) : t("mobile.articles.tileNothingYet", "Nothing yet");
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[tile.name, tile.description, count, fresh].filter(Boolean).join(". ")}
      accessibilityHint={t("mobile.articles.tileHint", "Shows the stories in this category")}
      style={({ pressed }) => ({
        width,
        minHeight: 132,
        padding: spacing.md,
        gap: spacing.xs,
        borderRadius: radius.lg + 2,
        borderWidth: 1,
        borderColor: colored ? colors.border : alpha(tint, "55"),
        backgroundColor: tinted(tint, "14"),
        transform: [{ scale: pressed ? 0.98 : 1 }],
      })}
    >
      <Emoji size="lg">
        {tile.emoji ?? EMOJI}
      </Emoji>
      <AppText variant="cardTitle">
        {tile.name}
      </AppText>
      {tile.description ? (
        <AppText variant="caption" tone="muted">
          {tile.description}
        </AppText>
      ) : null}
      <AppText variant="caption" style={{ marginTop: "auto", color: colors.textMuted }}>
        <AppText variant="caption" style={{ fontWeight: "700", color: a.text }}>
          {count}
        </AppText>
        {` · ${fresh}`}
      </AppText>
    </Pressable>
  );
});
