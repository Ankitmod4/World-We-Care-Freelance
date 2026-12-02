/** Clip player: video, title, caption, theme chip, react/save, "3 of 12" with prev/next, Next up, comments. */
import { useCallback, useMemo } from "react";
import { ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ActionPill, CommentThread, contentKeys, libraryApi, ReactionButton, useClipPage, useOptimisticReaction, useOptimisticToggle, VideoPlayer, type ThreadComment } from "@/features/content";
import { ClipTile } from "@/features/content/components/ClipTile";
import { isApiError, queryKeys } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { useArea, useTheme } from "@/theme";
import { AppText, Button, Chip, EmptyState, ErrorView, LoadingView, Page, SectionHeader, toast, usePageGutter } from "@/ui";
import type { Content as C } from "@/types/api-types";

const go = (id: string, theme: string) => router.replace({ pathname: "/library/clip/[id]", params: { id, theme } });

function Player({ data, themeSlug, refreshing, onRefresh }: { data: C.ClipPageResponse; themeSlug: string; refreshing: boolean; onRefresh: () => void }) {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("library");
  const gutter = usePageGutter();
  const qc = useQueryClient();
  const { clip, theme, prev, next, position, total, more } = data;
  const emoji = theme.emoji ?? a.emoji;

  const patchClip = useCallback(
    (patch: Partial<C.LibraryClip>) => qc.setQueryData<C.ClipPageResponse>(contentKeys.library.clip(clip.id, themeSlug), (d) => (d ? { ...d, clip: { ...d.clip, ...patch } } : d)),
    [qc, clip.id, themeSlug],
  );
  const refreshGrids = useCallback(() => {
    void qc.invalidateQueries({ queryKey: contentKeys.library.clips(clip.themeId) });
    void qc.invalidateQueries({ queryKey: contentKeys.library.following });
  }, [qc, clip.themeId]);

  const reaction = useOptimisticReaction(
    { reaction: clip.myReaction, count: clip.likeCount },
    async (type) => {
      const r = await libraryApi.like(clip.id, type);
      patchClip({ liked: r.liked, myReaction: r.myReaction, likeCount: r.likeCount });
      return { reaction: r.myReaction, count: r.likeCount };
    },
    refreshGrids,
  );

  const save = useOptimisticToggle(
    { on: clip.saved, count: clip.saveCount },
    async () => {
      const r = await libraryApi.save(clip.id);
      patchClip({ saved: r.saved, saveCount: r.saveCount });
      toast(r.saved ? t("mobile.content.savedForLater", "Saved for later 🔖") : t("mobile.content.removedFromSaved", "Removed from Saved."), "success");
      return { on: r.saved, count: r.saveCount };
    },
    () => void qc.invalidateQueries({ queryKey: queryKeys.saved.clips }),
  );

  const comments = useQuery({ queryKey: contentKeys.library.comments(clip.id), queryFn: async () => (await libraryApi.comments(clip.id)).comments });
  const thread = useMemo<ThreadComment[] | undefined>(
    () =>
      comments.data?.map((c) => ({
        id: c.id,
        parentId: c.parentId,
        authorName: c.isAnonymous ? t("mobile.content.anonymousMember", "Anonymous member") : c.authorName,
        authorAvatar: c.isAnonymous ? null : c.authorAvatar,
        body: c.body,
        isAnonymous: c.isAnonymous,
        likeCount: c.likeCount,
        myReaction: c.myReaction,
        isOwn: c.isOwn,
        createdAt: c.createdAt,
      })),
    [comments.data, t],
  );
  const refreshComments = () => qc.invalidateQueries({ queryKey: contentKeys.library.comments(clip.id) });

  const ratio = clip.width && clip.height ? clip.width / clip.height : 16 / 9;
  const when = clip.publishedAt ?? clip.createdAt;

  return (
    <Page
      area="library"
      title={`${theme.name} ${emoji}`}
      subtitle={t("mobile.library.clipOf", "Clip {n} of {total}", { n: position, total })}
      back
      refreshing={refreshing}
      onRefresh={() => {
        onRefresh();
        void comments.refetch();
      }}
    >
      <View style={{ gap: spacing.md }}>
        <VideoPlayer videoUrl={clip.videoUrl} embedUrl={clip.embedUrl} posterUrl={clip.posterUrl} aspectRatio={ratio} title={clip.title} color={a.color} />
        <AppText variant="heading" accessibilityRole="header" style={{ fontWeight: "700" }} selectable>
          {clip.title}
        </AppText>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
          <Chip
            label={theme.name}
            emoji={emoji}
            color={a.color}
            textColor={a.text}
            onPress={() => router.push({ pathname: "/library/[slug]", params: { slug: theme.slug } })}
          />
          <AppText variant="caption" tone="muted">
            {timeAgo(when)}
          </AppText>
        </View>
        {clip.caption ? <AppText selectable>{clip.caption}</AppText> : null}
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: spacing.sm }}>
        <ReactionButton reaction={reaction.reaction} count={reaction.count} onReact={(type) => void reaction.react(type)} color={a.text} />
        <ActionPill icon="bookmark-border" activeIcon="bookmark" label={save.on ? t("mobile.content.saved", "Saved") : t("mobile.content.save", "Save")} active={save.on} onPress={() => void save.toggle()} color={a.text} />
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Button
          title={t("mobile.library.prev", "Prev")}
          icon="chevron-left"
          variant="secondary"
          size="sm"
          color={a.color}
          disabled={!prev}
          onPress={() => prev && go(prev.id, themeSlug)}
          accessibilityLabel={prev ? t("mobile.library.prevClipA11y", "Previous clip: {title}", { title: prev.title }) : t("mobile.library.noPrevClip", "No previous clip")}
        />
        <AppText variant="label" align="center" style={{ flex: 1, color: a.text, fontWeight: "700", fontVariant: ["tabular-nums"] }} accessibilityLabel={t("mobile.library.clipOf", "Clip {n} of {total}", { n: position, total })}>
          {t("mobile.library.positionOf", "{n} of {total}", { n: position, total })}
        </AppText>
        <Button
          title={t("mobile.library.next", "Next")}
          icon="chevron-right"
          variant="secondary"
          size="sm"
          color={a.color}
          disabled={!next}
          onPress={() => next && go(next.id, themeSlug)}
          accessibilityLabel={next ? t("mobile.library.nextClipA11y", "Next clip: {title}", { title: next.title }) : t("mobile.library.noNextClip", "No next clip")}
        />
      </View>

      {more.length ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader title={t("mobile.library.nextUp", "▶️ Next up")} actionLabel={t("mobile.library.allClips", "All clips")} onAction={() => router.push({ pathname: "/library/[slug]", params: { slug: theme.slug } })} color={a.text} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gutter }} contentContainerStyle={{ paddingHorizontal: gutter, gap: spacing.md }}>
            {more.map((m) => (
              <ClipTile key={m.id} clip={m} width={150} onPress={() => go(m.id, themeSlug)} />
            ))}
          </ScrollView>
        </View>
      ) : null}

      <CommentThread
        comments={thread}
        isPending={comments.isPending}
        error={comments.error}
        onRetry={() => void comments.refetch()}
        color={a.text}
        max={4000}
        translateKind="clipComment"
        onPost={async (body, isAnonymous, parentId) => {
          const r = await libraryApi.comment(clip.id, { body, isAnonymous, parentId });
          patchClip({ commentCount: r.commentCount });
          await refreshComments();
        }}
        onReport={async (cid, b) => {
          try {
            return await libraryApi.reportComment(cid, b);
          } catch (err) {
            // 404 = removed meanwhile: reload drops it from the list.
            if (isApiError(err) && err.status === 404) void refreshComments();
            throw err;
          }
        }}
        onDelete={async (cid) => {
          const r = await libraryApi.deleteComment(cid);
          patchClip({ commentCount: r.commentCount });
          await refreshComments();
        }}
        onReact={async (cid, type) => {
          try {
            const r = await libraryApi.likeComment(cid, type);
            return { reaction: r.myReaction, count: r.likeCount };
          } catch (err) {
            // Any failure here (400 "Couldn't update that.") may mean the comment is gone: reload the thread.
            void refreshComments();
            throw err;
          }
        }}
      />
    </Page>
  );
}

export default function ClipScreen() {
  const { id = "", theme = "" } = useLocalSearchParams<{ id: string; theme: string }>();
  const t = useT();
  const a = useArea("library");
  const q = useClipPage(id, theme);

  if (q.data) return <Player key={q.data.clip.id} data={q.data} themeSlug={theme} refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />;

  const missing = !theme || (isApiError(q.error) && q.error.status === 404);
  return (
    <Page area="library" title={t("mobile.library.title", "Video library 🎬")} back>
      {missing ? (
        <EmptyState
          emoji="🎞️"
          title={t("mobile.library.clipMissingTitle", "This clip isn't here")}
          message={t("mobile.library.clipMissingMessage", "It may have been unpublished or moved to another theme.")}
          color={a.color}
          actionLabel={t("mobile.library.backToLibrary", "Back to the library")}
          onAction={() => (router.canGoBack() ? router.back() : router.replace("/library"))}
        />
      ) : q.isPending ? (
        <LoadingView />
      ) : (
        <ErrorView error={q.error} onRetry={() => void q.refetch()} />
      )}
    </Page>
  );
}
