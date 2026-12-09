/**
 * Clip player (design): full-width video with a progress track, serif
 * title, "Theme · when" line, reaction pill + bookmark, the theme card with
 * Follow, prev / next, Next up and COMMENTS · N.
 */
import { useCallback, useMemo } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CommentThread, contentKeys, libraryApi, ReactionButton, useClipPage, useLibraryTheme, useOptimisticReaction, useOptimisticToggle, VideoPlayer, type ThreadComment } from "@/features/content";
import { ClipTile } from "@/features/content/components/ClipTile";
import { LibraryFollowButton, ThemeIconTile, useThemeFollow } from "@/features/content/components/LibraryThemeCard";
import { isApiError, queryKeys } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { useTheme } from "@/theme";
import { AppText, Button, EmptyState, ErrorView, IconButton, LoadingView, Page, PullRefresh, SectionHeader, toast, useBottomSpace, useCardLook, usePageGutter } from "@/ui";
import type { Content as C } from "@/types/api-types";

const go = (id: string, theme: string) => router.replace({ pathname: "/library/clip/[id]", params: { id, theme } });

/** The design's "coach card", for the clip's theme: icon tile, name, line, Follow / Following. */
function ThemeCard({ slug, fallback }: { slug: string; fallback: C.ClipPageResponse["theme"] }) {
  const { spacing, motion } = useTheme();
  const card = useCardLook();
  const t = useT();
  const q = useLibraryTheme(slug);
  const th = q.data;
  const open = () => router.push({ pathname: "/library/[slug]", params: { slug } });
  const line = th
    ? [
        t.plural("mobile.library.clipsCount", th.clipCount, { one: "{count} clip", other: "{count} clips" }),
        t.plural("mobile.library.followingCount", th.followerCount, { one: "{count} following", other: "{count} following" }),
      ].join(" · ")
    : (fallback.tagline ?? "");
  return (
    <View style={{ ...card, flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.md + 2 }}>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={[fallback.name, line].filter(Boolean).join(". ")}
        accessibilityHint={t("mobile.library.opensTheme", "Opens the theme")}
        style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.md, transform: [{ scale: pressed ? motion.pressScale.card : 1 }] })}
      >
        <ThemeIconTile emoji={fallback.emoji ?? "🎬"} size={40} />
        <View style={{ flex: 1 }}>
          <AppText style={{ fontSize: 16.5, lineHeight: 21, fontWeight: "700" }}>{fallback.name}</AppText>
          {line ? (
            <AppText variant="caption" tone="muted">
              {line}
            </AppText>
          ) : null}
        </View>
      </Pressable>
      {th ? <ThemeFollow theme={th} /> : null}
    </View>
  );
}

function ThemeFollow({ theme }: { theme: C.LibraryThemeDetail }) {
  const follow = useThemeFollow(theme);
  return <LibraryFollowButton following={follow.on} pending={follow.pending} onPress={() => void follow.toggle()} name={theme.name} />;
}

function Player({ data, themeSlug, refreshing, onRefresh }: { data: C.ClipPageResponse; themeSlug: string; refreshing: boolean; onRefresh: () => void }) {
  const { spacing, gold, colors } = useTheme();
  const t = useT();
  const gutter = usePageGutter();
  const insets = useSafeAreaInsets();
  const bottom = useBottomSpace();
  const qc = useQueryClient();
  const { clip, theme, prev, next, position, total, more } = data;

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
      toast(r.saved ? t("mobile.content.savedForLater", "Saved for later") : t("mobile.content.removedFromSaved", "Removed from Saved."), "success");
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
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: "transparent" }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: insets.top, paddingBottom: bottom + spacing.xl }}
        refreshControl={
          <PullRefresh
            refreshing={refreshing}
            onRefresh={() => {
              onRefresh();
              void comments.refetch();
            }}
            tintColor={gold}
            colors={[colors.brand]}
          />
        }
      >
        <View>
          <VideoPlayer videoUrl={clip.videoUrl} embedUrl={clip.embedUrl} posterUrl={clip.posterUrl} aspectRatio={ratio} title={clip.title} color={colors.brand} durationSec={clip.durationSec} rounded={0} fallback={clip.id} />
          <View style={{ position: "absolute", top: spacing.md, left: gutter }}>
            <IconButton icon="chevron-left" label={t("mobile.ui.goBack", "Go back")} tone="media" onPress={() => (router.canGoBack() ? router.back() : router.replace({ pathname: "/library/[slug]", params: { slug: theme.slug } }))} />
          </View>
        </View>

        <View style={{ paddingHorizontal: gutter, paddingTop: spacing.lg, gap: spacing.lg }}>
          <View style={{ gap: spacing.xs }}>
            <AppText variant="title" accessibilityRole="header" selectable style={{ fontSize: 26, lineHeight: 31 }}>
              {clip.title}
            </AppText>
            <AppText variant="caption" tone="muted" style={{ fontSize: 13.5 }}>
              {[theme.name, timeAgo(when), t("mobile.library.clipOf", "Clip {n} of {total}", { n: position, total })].join(" · ")}
            </AppText>
            {clip.caption ? (
              <AppText selectable style={{ marginTop: spacing.xs }}>
                {clip.caption}
              </AppText>
            ) : null}
          </View>

          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
            <View style={{ flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: spacing.sm }}>
              <ReactionButton reaction={reaction.reaction} count={reaction.count} onReact={(type) => void reaction.react(type)} color={gold} />
            </View>
            <IconButton
              icon={save.on ? "bookmark" : "bookmark-border"}
              label={save.on ? t("mobile.library.unsaveClipA11y", "Saved. Tap to remove {title} from Saved", { title: clip.title }) : t("mobile.library.saveClipA11y", "Save {title}", { title: clip.title })}
              selected={save.on}
              color={save.on ? gold : colors.textMuted}
              onPress={() => void save.toggle()}
              round
            />
          </View>

          <ThemeCard slug={theme.slug} fallback={theme} />

          {prev || next ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <Button
                title={t("mobile.library.prev", "Prev")}
                icon="chevron-left"
                variant="secondary"
                size="sm"
                disabled={!prev}
                onPress={() => prev && go(prev.id, themeSlug)}
                accessibilityLabel={prev ? t("mobile.library.prevClipA11y", "Previous clip: {title}", { title: prev.title }) : t("mobile.library.noPrevClip", "No previous clip")}
              />
              <AppText variant="caption" tone="muted" align="center" style={{ flex: 1, fontVariant: ["tabular-nums"] }} accessibilityLabel={t("mobile.library.clipOf", "Clip {n} of {total}", { n: position, total })}>
                {t("mobile.library.positionOf", "{n} of {total}", { n: position, total })}
              </AppText>
              <Button
                title={t("mobile.library.next", "Next")}
                icon="chevron-right"
                variant="secondary"
                size="sm"
                disabled={!next}
                onPress={() => next && go(next.id, themeSlug)}
                accessibilityLabel={next ? t("mobile.library.nextClipA11y", "Next clip: {title}", { title: next.title }) : t("mobile.library.noNextClip", "No next clip")}
              />
            </View>
          ) : null}

          <CommentThread
            comments={thread}
            isPending={comments.isPending}
            error={comments.error}
            onRetry={() => void comments.refetch()}
            color={gold}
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

          {more.length ? (
            <View style={{ gap: spacing.md }}>
              <SectionHeader title={t("mobile.library.nextUpTitle", "Next up")} actionLabel={t("mobile.library.allClips", "All clips")} onAction={() => router.push({ pathname: "/library/[slug]", params: { slug: theme.slug } })} />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gutter }} contentContainerStyle={{ paddingHorizontal: gutter, gap: spacing.md }}>
                {more.map((m) => (
                  <ClipTile key={m.id} clip={m} width={170} onPress={() => go(m.id, themeSlug)} />
                ))}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export default function ClipScreen() {
  const { id = "", theme = "" } = useLocalSearchParams<{ id: string; theme: string }>();
  const t = useT();
  const q = useClipPage(id, theme);

  if (q.data) return <Player key={q.data.clip.id} data={q.data} themeSlug={theme} refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />;

  const missing = !theme || (isApiError(q.error) && q.error.status === 404);
  return (
    <Page area="library" title={t("mobile.library.title", "Video library")} back>
      {missing ? (
        <EmptyState
          emoji="🎞️"
          title={t("mobile.library.clipMissingTitle", "This clip isn't here")}
          message={t("mobile.library.clipMissingMessage", "It may have been unpublished or moved to another theme.")}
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
