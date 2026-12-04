/** Article reader: cover, byline, video, markdown body, gallery, reactions, related and comments. */
import { useCallback, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, Share, View, type ScrollViewInstance } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { env } from "@/config/env";
import { useSession } from "@/features/auth";
import { ActionPill, articlesApi, CommentThread, contentKeys, Cover, longDate, ReactionButton, useArticle, useOptimisticReaction, useOptimisticToggle, VideoPlayer, type ThreadComment } from "@/features/content";
import { ArticleRailCard } from "@/features/content/components/ArticleCard";
import { errorMessage, isApiError, queryKeys } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { useArea, usePageGround, useTheme } from "@/theme";
import { AppText, Avatar, Emoji, EmptyState, ErrorView, LoadingView, Markdown, PageHeader, SectionHeader, StatusPill, toast, usePageGutter } from "@/ui";
import type { Content as C } from "@/types/api-types";

/** Page-like scroll (wash header + centred content) that exposes its ScrollView for "jump to comments". */
function ReaderScroll({ children, scrollRef, contentY, refreshing, onRefresh }: { children: ReactNode; scrollRef?: RefObject<ScrollViewInstance | null>; contentY?: RefObject<number>; refreshing?: boolean; onRefresh?: () => void }) {
  const { spacing } = useTheme();
  const ground = usePageGround();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const a = useArea("articles");
  const t = useT();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: ground }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxl }}
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={a.color} colors={[a.strong]} /> : undefined}
      >
        <PageHeader area="articles" title={t("mobile.articles.title", "Magazine")} back />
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

/** Uploaded files play as files; anything else is a provider URL (YouTube, Vimeo…). */
const isUploadedVideo = (url: string) => url.startsWith("/") || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url);

function Gallery({ photos, title }: { photos: { url: string; alt?: string | null }[]; title: string }) {
  const { colors, spacing, radius } = useTheme();
  const gutter = usePageGutter();
  const t = useT();
  return (
    <View style={{ gap: spacing.md }}>
      <SectionHeader emoji="📸" title={t("mobile.articles.photos", "Photos")} />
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
  const { colors, spacing } = useTheme();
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
  const byline = [
    article.publishedAt ? longDate(article.publishedAt) : null,
    article.readMinutes ? t("mobile.content.minRead", "{min} min read", { min: article.readMinutes }) : null,
    t.plural("mobile.articles.viewsCount", article.viewCount, { one: "{count} view", other: "{count} views" }),
  ]
    .filter(Boolean)
    .join(" · ");
  const photos = (article.photos ?? []).filter((p) => !!p.url);
  const video = article.videoUrl;

  return (
    <ReaderScroll
      scrollRef={scrollRef}
      contentY={contentY}
      refreshing={refreshing}
      onRefresh={() => {
        onRefresh();
        void comments.refetch();
      }}
    >
      <View style={{ gap: spacing.md }}>
        <Cover uri={article.coverUrl} emoji="📰" palette={a} aspectRatio={16 / 9} alt={article.coverAlt} />
        {article.category ? <StatusPill label={article.category.name} color={a.text} /> : null}
        <AppText variant="title" accessibilityRole="header" selectable>
          {article.title}
        </AppText>
        {article.excerpt ? (
          <View style={{ borderLeftWidth: 3, borderLeftColor: a.color, paddingLeft: spacing.md }}>
            <AppText variant="lede" tone="muted">
              {article.excerpt}
            </AppText>
          </View>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Avatar uri={article.authorAvatarSnapshot} name={author} size={40} ringColor={a.color} color={a.color} />
          <View style={{ flex: 1 }}>
            <AppText variant="label" style={{ fontWeight: "700" }}>
              {author}
            </AppText>
            <AppText variant="caption" tone="muted">
              {byline}
            </AppText>
          </View>
        </View>
      </View>

      {video ? <VideoPlayer videoUrl={isUploadedVideo(video) ? video : null} embedUrl={isUploadedVideo(video) ? null : video} posterUrl={article.coverUrl} title={article.title} color={a.color} /> : null}

      <Markdown text={article.body} color={a.text} />

      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
        <Emoji size="md">{a.emoji}</Emoji>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
      </View>

      {photos.length ? <Gallery photos={photos} title={article.title} /> : null}

      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: spacing.sm }}>
        <ReactionButton reaction={reaction.reaction} count={reaction.count} onReact={(type) => void reaction.react(type)} color={a.text} />
        <ActionPill icon="bookmark-border" activeIcon="bookmark" label={save.on ? t("mobile.content.saved", "Saved") : t("mobile.content.save", "Save")} active={save.on} onPress={() => void save.toggle()} color={a.text} />
        <ActionPill icon="chat-bubble-outline" label={t("mobile.content.comments", "Comments")} count={commentCount} onPress={() => scrollRef.current?.scrollTo({ y: contentY.current + commentsY - 12, animated: true })} color={a.text} />
        <ActionPill icon="ios-share" label={t("mobile.content.share", "Share")} onPress={() => void share()} color={a.text} />
      </View>

      {related.length ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader emoji="✨" title={t("mobile.articles.related", "Related reads")} actionLabel={t("mobile.articles.allStories", "All stories")} onAction={() => router.push("/articles")} color={a.text} />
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
          color={a.text}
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
  const a = useArea("articles");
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
          color={a.color}
          actionLabel={t("mobile.articles.backToMagazine", "Back to the magazine")}
          onAction={() => (router.canGoBack() ? router.back() : router.replace("/articles"))}
        />
      ) : (
        <ErrorView error={q.error} onRetry={() => void q.refetch()} />
      )}
    </ReaderScroll>
  );
}
