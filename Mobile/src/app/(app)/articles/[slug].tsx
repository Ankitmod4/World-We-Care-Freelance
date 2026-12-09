/**
 * Article reader (design: gold "CATEGORY · N MIN READ", serif title, author
 * row with Translate, drop cap). Then cover, video, the rest of the body,
 * gallery, reactions, related reads and comments.
 */
import { useCallback, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, View, type ScrollViewInstance } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { env } from "@/config/env";
import { useSession } from "@/features/auth";
import { ActionPill, articlesApi, CommentThread, compact, contentKeys, Cover, ReactionButton, useArticle, useOptimisticReaction, useOptimisticToggle, VideoPlayer, type ThreadComment } from "@/features/content";
import { ArticleRailCard, articleKicker } from "@/features/content/components/ArticleCard";
import { useTranslatedFields } from "@/features/feed/hooks/use-feed";
import { errorMessage, isApiError, queryKeys } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { useArea, useTheme } from "@/theme";
import { AppText, Avatar, Button, EmptyState, ErrorView, IconButton, LoadingView, Markdown, PullRefresh, SectionHeader, toast, useBottomSpace, usePageGutter } from "@/ui";
import type { Content as C } from "@/types/api-types";

/** Header row from the design: glass back square, then square bookmark / share buttons on the right. */
function ReaderTop({ right }: { right?: ReactNode }) {
  const { spacing } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm + 2, paddingTop: insets.top + spacing.lg, paddingBottom: spacing.md, paddingHorizontal: gutter }}>
      <IconButton icon="chevron-left" label={t("mobile.ui.goBack", "Go back")} tone="glass" onPress={() => (router.canGoBack() ? router.back() : router.replace("/articles"))} />
      <View style={{ flex: 1 }} />
      {right}
    </View>
  );
}

/** Scrolling reader that exposes its ScrollView for "jump to comments". */
function ReaderScroll({ children, right, scrollRef, contentY, refreshing, onRefresh }: { children: ReactNode; right?: ReactNode; scrollRef?: RefObject<ScrollViewInstance | null>; contentY?: RefObject<number>; refreshing?: boolean; onRefresh?: () => void }) {
  const { spacing, gold, colors } = useTheme();
  const bottom = useBottomSpace();
  const gutter = usePageGutter();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: "transparent" }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: bottom + spacing.xxl }}
        refreshControl={onRefresh ? <PullRefresh refreshing={!!refreshing} onRefresh={onRefresh} tintColor={gold} colors={[colors.brand]} /> : undefined}
      >
        <ReaderTop right={right} />
        <View
          style={{ paddingHorizontal: gutter, gap: spacing.xl }}
          onLayout={(e) => {
            if (contentY) contentY.current = e.nativeEvent.layout.y;
          }}
        >
          {children}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Characters that mean the opening paragraph is styled markdown, not plain prose. */
const MARKUP = /[*_~`[\]!<>#|=]|^\s*([-+]|\d+\.)\s/;

/**
 * Splits off the opening paragraph when it is plain prose, so it can start
 * with the design's gold serif initial. Anything with markup keeps the
 * normal markdown rendering.
 */
function splitLead(body: string): { lead: string | null; rest: string } {
  const trimmed = body.replace(/^\s+/, "");
  const cut = trimmed.search(/\n\s*\n/);
  const first = (cut === -1 ? trimmed : trimmed.slice(0, cut)).trim();
  if (!first || first.length < 40 || MARKUP.test(first) || !/^[\p{L}]/u.test(first)) return { lead: null, rest: body };
  return { lead: first.replace(/\s*\n\s*/g, " "), rest: cut === -1 ? "" : trimmed.slice(cut).trim() };
}

/** Opening paragraph with a large gold serif initial. */
function LeadParagraph({ text }: { text: string }) {
  const { gold } = useTheme();
  const initial = Array.from(text)[0] ?? "";
  return (
    <AppText selectable style={{ fontSize: 16.5, lineHeight: 25 }}>
      <AppText display style={{ fontSize: 50, lineHeight: 52, color: gold }}>
        {initial}
      </AppText>
      {text.slice(initial.length)}
    </AppText>
  );
}

/** Uploaded files play as files; anything else is a provider URL (YouTube, Vimeo…). */
const isUploadedVideo = (url: string) => url.startsWith("/") || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url);

function Gallery({ photos, title }: { photos: { url: string; alt?: string | null }[]; title: string }) {
  const { colors, spacing, radius } = useTheme();
  const gutter = usePageGutter();
  const t = useT();
  return (
    <View style={{ gap: spacing.md }}>
      <SectionHeader title={t("mobile.articles.photos", "Photos")} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gutter }} contentContainerStyle={{ paddingHorizontal: gutter, gap: spacing.md }}>
        {photos.map((p, i) => {
          const src = mediaUrl(p.url);
          if (!src) return null;
          return (
            <Pressable
              key={`${p.url}-${i}`}
              onPress={() => void WebBrowser.openBrowserAsync(src)}
              accessibilityRole="imagebutton"
              accessibilityLabel={
                p.alt
                  ? t("mobile.articles.photoAltA11y", "{alt}. Opens the full photo", { alt: p.alt })
                  : t("mobile.articles.photoOfA11y", "Photo {n} of {total} from {title}. Opens the full photo", { n: i + 1, total: photos.length, title })
              }
              style={({ pressed }) => ({ width: 240, height: 180, borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.surfaceMuted, transform: [{ scale: pressed ? 0.98 : 1 }] })}
            >
              <Image source={src} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" accessibilityLabel={p.alt ?? undefined} transition={150} />
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function Reader({ data, refreshing, onRefresh }: { data: C.ArticleDetailResponse; refreshing: boolean; onRefresh: () => void }) {
  const { colors, spacing, radius, gold } = useTheme();
  const t = useT();
  const a = useArea("articles");
  const gutter = usePageGutter();
  const qc = useQueryClient();
  const me = useSession((s) => s.user);
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const contentY = useRef(0);
  const [commentsY, setCommentsY] = useState(0);
  const { article, related } = data;
  const [commentCount, setCommentCount] = useState(article.commentCount);

  const patchDetail = useCallback(
    (patch: Partial<C.ArticleDetail>) => qc.setQueryData<C.ArticleDetailResponse>(contentKeys.articles.detail(article.slug), (d) => (d ? { ...d, article: { ...d.article, ...patch } } : d)),
    [qc, article.slug],
  );
  const refreshLists = useCallback(() => void qc.invalidateQueries({ queryKey: [...contentKeys.articles.all, "list"] }), [qc]);

  const reaction = useOptimisticReaction(
    { reaction: article.myReaction, count: article.likeCount },
    async (type) => {
      const r = await articlesApi.like(article.id, type);
      patchDetail({ liked: r.liked, myReaction: r.myReaction, likeCount: r.likeCount });
      return { reaction: r.myReaction, count: r.likeCount };
    },
    refreshLists,
  );

  const save = useOptimisticToggle(
    { on: article.saved, count: article.saveCount },
    async () => {
      const r = await articlesApi.save(article.id);
      patchDetail({ saved: r.saved, saveCount: r.saveCount });
      toast(r.saved ? t("mobile.content.savedForLater", "Saved for later") : t("mobile.content.removedFromSaved", "Removed from Saved."), "success");
      return { on: r.saved, count: r.saveCount };
    },
    () => {
      void qc.invalidateQueries({ queryKey: queryKeys.saved.articles });
      refreshLists(); // list cards carry the bookmark state too
    },
  );

  const comments = useQuery({ queryKey: contentKeys.articles.comments(article.id), queryFn: async () => (await articlesApi.comments(article.id)).comments });
  const thread = useMemo<ThreadComment[] | undefined>(
    () =>
      comments.data?.map((c) => ({
        id: c.id,
        parentId: c.parentId,
        // The server does not mask anonymous comments: hide the name and photo here.
        authorName: c.isAnonymous ? t("mobile.content.anonymousMember", "Anonymous member") : c.authorNameSnapshot,
        authorAvatar: c.isAnonymous ? null : c.authorAvatarSnapshot,
        body: c.body,
        isAnonymous: c.isAnonymous,
        likeCount: c.likeCount,
        myReaction: c.myReaction,
        isOwn: c.isOwn || (!!me && c.authorId === me.id),
        createdAt: c.createdAt,
      })),
    [comments.data, me, t],
  );

  const share = async () => {
    const url = `${env.apiUrl}/articles/${article.slug}`;
    try {
      await Share.share(Platform.OS === "ios" ? { url, message: article.title } : { message: `${article.title}\n${url}`, title: article.title });
    } catch (e) {
      toast(errorMessage(e, t("mobile.content.shareUnavailable", "Sharing isn't available here.")), "error");
    }
  };

  const author = article.authorNameSnapshot ?? "World We Care";
  const tr = useTranslatedFields("article", article.id, ["title", "excerpt", "body"]);
  const title = tr.pick("title", article.title);
  const excerpt = tr.pick("excerpt", article.excerpt);
  const body = tr.pick("body", article.body);
  const kicker = articleKicker(t, article);
  const byline = [
    article.publishedAt ? t.date(article.publishedAt, { day: "numeric", month: "short" }) : null,
    t.plural("mobile.articles.viewsCount", article.viewCount, { one: "{count} view", other: "{count} views" }, { count: compact(article.viewCount) }),
  ]
    .filter(Boolean)
    .join(" · ");
  const photos = (article.photos ?? []).filter((p) => !!p.url);
  const video = article.videoUrl;
  const { lead, rest } = useMemo(() => splitLead(body), [body]);

  return (
    <ReaderScroll
      scrollRef={scrollRef}
      contentY={contentY}
      refreshing={refreshing}
      onRefresh={() => {
        onRefresh();
        void comments.refetch();
      }}
      right={
        <>
          <IconButton
            icon={save.on ? "bookmark" : "bookmark-border"}
            label={save.on ? t("mobile.articles.unsaveA11y", "Saved. Tap to remove {title} from Saved", { title: article.title }) : t("mobile.articles.saveA11y", "Save {title} for later", { title: article.title })}
            selected={save.on}
            color={save.on ? gold : undefined}
            tone="glass"
            onPress={() => void save.toggle()}
          />
          <IconButton icon="ios-share" label={t("mobile.content.share", "Share")} tone="glass" onPress={() => void share()} />
        </>
      }
    >
      <View style={{ gap: spacing.md }}>
        <View style={{ gap: spacing.xs }}>
          {kicker ? (
            <AppText variant="group" style={{ fontSize: 12, lineHeight: 16, color: gold, textTransform: "uppercase" }}>
              {kicker}
            </AppText>
          ) : null}
          <AppText variant="title" accessibilityRole="header" selectable style={{ fontSize: 31, lineHeight: 34 }}>
            {title}
          </AppText>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: spacing.md, rowGap: spacing.sm }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, flexGrow: 1, flexShrink: 1, flexBasis: 180 }}>
            <Avatar uri={article.authorAvatarSnapshot} name={author} size={40} />
            <View style={{ flex: 1 }}>
              <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "700" }}>{author}</AppText>
              <AppText variant="caption" tone="muted">
                {byline}
              </AppText>
            </View>
          </View>
          {tr.available ? (
            <Button
              title={tr.pending ? t("mobile.content.translating", "Translating…") : tr.showing ? t("mobile.articles.showOriginal", "Show original") : t("mobile.content.translate", "Translate")}
              variant="tonal"
              size="sm"
              loading={tr.pending}
              loadingTitle={t("mobile.content.translating", "Translating…")}
              onPress={() => void tr.toggle()}
              accessibilityLabel={
                tr.showing
                  ? t("mobile.articles.translatedShowOriginalA11y", "Translated to {language}. Show the original", { language: tr.localeName })
                  : t("mobile.articles.translateA11y", "Translate this article to {language}", { language: tr.localeName })
              }
            />
          ) : null}
        </View>
      </View>

      {lead ? <LeadParagraph text={lead} /> : null}

      {article.coverUrl ? <Cover uri={article.coverUrl} emoji="📰" palette={a} aspectRatio={16 / 9} rounded={radius.card} alt={article.coverAlt} /> : null}

      {excerpt && !lead ? (
        <AppText variant="lede" tone="muted">
          {excerpt}
        </AppText>
      ) : null}

      {video ? <VideoPlayer videoUrl={isUploadedVideo(video) ? video : null} embedUrl={isUploadedVideo(video) ? null : video} posterUrl={article.coverUrl} title={article.title} color={a.color} /> : null}

      {rest ? <Markdown text={rest} color={gold} /> : null}

      {photos.length ? <Gallery photos={photos} title={article.title} /> : null}

      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: spacing.sm, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border }}>
        <ReactionButton reaction={reaction.reaction} count={reaction.count} onReact={(type) => void reaction.react(type)} color={gold} />
        <ActionPill icon="bookmark-border" activeIcon="bookmark" label={save.on ? t("mobile.content.saved", "Saved") : t("mobile.content.save", "Save")} active={save.on} onPress={() => void save.toggle()} color={gold} />
        <ActionPill icon="chat-bubble-outline" label={t("mobile.content.comments", "Comments")} count={commentCount} onPress={() => scrollRef.current?.scrollTo({ y: contentY.current + commentsY - 12, animated: true })} color={gold} />
      </View>

      {related.length ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader title={t("mobile.articles.related", "Related reads")} actionLabel={t("mobile.articles.allStories", "All stories")} onAction={() => router.push("/articles")} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gutter }} contentContainerStyle={{ paddingHorizontal: gutter, gap: spacing.md }}>
            {related.map((r) => (
              <ArticleRailCard key={r.id} article={r} onPress={() => router.push({ pathname: "/articles/[slug]", params: { slug: r.slug } })} />
            ))}
          </ScrollView>
        </View>
      ) : null}

      <View onLayout={(e) => setCommentsY(e.nativeEvent.layout.y)}>
        <CommentThread
          comments={thread}
          isPending={comments.isPending}
          error={comments.error}
          onRetry={() => void comments.refetch()}
          color={gold}
          max={4000}
          translateKind="articleComment"
          onPost={async (body, isAnonymous, parentId) => {
            const r = await articlesApi.comment(article.id, { body, isAnonymous, parentId });
            setCommentCount(r.commentCount);
            await qc.invalidateQueries({ queryKey: contentKeys.articles.comments(article.id) });
          }}
          onReport={async (id, b) => {
            try {
              return await articlesApi.reportComment(id, b);
            } catch (err) {
              // 404 = removed meanwhile: reload drops it from the list.
              if (isApiError(err) && err.status === 404) void qc.invalidateQueries({ queryKey: contentKeys.articles.comments(article.id) });
              throw err;
            }
          }}
          onDelete={async (id) => {
            const r = await articlesApi.deleteComment(id);
            setCommentCount(r.commentCount);
            await qc.invalidateQueries({ queryKey: contentKeys.articles.comments(article.id) });
          }}
          onReact={async (id, type) => {
            try {
              const r = await articlesApi.likeComment(id, type);
              return { reaction: r.myReaction, count: r.likeCount };
            } catch (err) {
              // 404 = the comment was removed or deleted meanwhile: reload drops it from the list.
              if (isApiError(err) && err.status === 404) void qc.invalidateQueries({ queryKey: contentKeys.articles.comments(article.id) });
              throw err;
            }
          }}
        />
      </View>
    </ReaderScroll>
  );
}

export default function ArticleScreen() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const t = useT();
  const q = useArticle(slug);

  if (q.data) return <Reader key={q.data.article.id} data={q.data} refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />;

  return (
    <ReaderScroll>
      {q.isPending ? (
        <LoadingView />
      ) : isApiError(q.error) && q.error.status === 404 ? (
        <EmptyState
          emoji="📭"
          title={t("mobile.articles.missingTitle", "This story isn't here")}
          message={t("mobile.articles.missingMessage", "It may have been unpublished or the link is wrong.")}
          actionLabel={t("mobile.articles.backToMagazine", "Back to the magazine")}
          onAction={() => (router.canGoBack() ? router.back() : router.replace("/articles"))}
        />
      ) : (
        <ErrorView error={q.error} onRetry={() => void q.refetch()} />
      )}
    </ReaderScroll>
  );
}
