/**
 * One gratitude entry + its comment thread (feed.md → Gratitude → Entry detail / Comments).
 * Entry: GET /api/user/gratitude/[id] (404 when missing, not visible, or blocked).
 * Comments: GET/POST /api/user/gratitude/[id]/comments (flat, oldest first, one
 * level of replies, max 4000 chars), DELETE /api/user/gratitude/comments/[cid]
 * (replies go too), POST /api/user/gratitude/comments/[cid]/like.
 * Comments can only be posted on APPROVED entries, so the thread is hidden
 * on the author's own PENDING / REJECTED entry.
 */
import { useMemo } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { SupportCard } from "@/features/chat/components/SupportCard";
import { CommentThread, type ThreadComment } from "@/features/content";
import { gratitudeApi } from "@/features/feed/api/feed-api";
import { GratitudeCard, patchGratitudeEntry } from "@/features/feed/components/GratitudeCard";
import { feedKeys, useGratitudeComments, useGratitudeEntry } from "@/features/feed/hooks/use-feed";
import { ApiError, isApiError } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import { AppText, EmptyState, ErrorView, LoadingView, Page } from "@/ui";

const COMMENT_MAX = 4000;

const goBack = () => (router.canGoBack() ? router.back() : router.replace("/gratitude"));

export default function GratitudeDetailScreen() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("gratitude");
  const qc = useQueryClient();
  const entry = useGratitudeEntry(id);
  const approved = entry.data?.status === "APPROVED";
  const comments = useGratitudeComments(approved ? id : "");

  const thread = useMemo<ThreadComment[] | undefined>(
    () =>
      comments.data?.map((c) => ({
        id: c.id,
        parentId: c.parentId,
        authorName: c.isAnonymous ? t("mobile.gratitude.anonymous", "Anonymous") : c.authorName,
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

  const refresh = async (commentCount: number) => {
    patchGratitudeEntry(qc, id, { commentCount });
    await Promise.all([qc.invalidateQueries({ queryKey: feedKeys.gratitude.comments(id) }), qc.invalidateQueries({ queryKey: feedKeys.gratitude.entry(id) })]);
  };

  if (!entry.data) {
    const missing = !id || (isApiError(entry.error) && entry.error.status === 404);
    return (
      <Page area="gratitude" title={t("mobile.gratitude.detailTitle", "Gratitude")} back>
        {missing ? (
          <EmptyState
            emoji="🍃"
            title={t("mobile.gratitude.missingTitle", "This gratitude post isn't here")}
            message={t("mobile.gratitude.missingMessage", "It may have been deleted, or it's still waiting for review.")}
            color={a.color}
            actionLabel={t("mobile.gratitude.backToWall", "Back to the wall")}
            onAction={goBack}
          />
        ) : entry.isPending ? (
          <LoadingView />
        ) : (
          <ErrorView error={entry.error} onRetry={() => void entry.refetch()} />
        )}
      </Page>
    );
  }

  const item = entry.data;
  return (
    <Page
      area="gratitude"
      title={t("mobile.gratitude.detailHeading", "Gratitude")}
      subtitle={item.category?.name ?? t("mobile.gratitude.fromWall", "From the gratitude wall")}
      back
      refreshing={entry.isRefetching || comments.isRefetching}
      onRefresh={() => {
        void entry.refetch();
        if (approved) void comments.refetch();
      }}
    >
      <GratitudeCard item={item} full onDeleted={goBack} />
      <SupportCard />

      {approved ? (
        <CommentThread
          comments={thread}
          translateKind="gratitudeComment"
          isPending={comments.isPending}
          error={comments.error}
          onRetry={() => void comments.refetch()}
          color={a.text}
          max={COMMENT_MAX}
          onPost={async (body, isAnonymous, parentId) => {
            const r = await gratitudeApi.comment(id, { body, isAnonymous, parentId: parentId ?? undefined });
            await refresh(r.commentCount);
          }}
          onReport={async (cid, b) => {
            try {
              return await gratitudeApi.reportComment(cid, b);
            } catch (err) {
              // 404 = deleted meanwhile: reload drops it from the list.
              if (isApiError(err) && err.status === 404) void comments.refetch();
              throw err;
            }
          }}
          onDelete={async (cid) => {
            const r = await gratitudeApi.removeComment(cid);
            await refresh(r.commentCount);
          }}
          onReact={async (cid, type) => {
            try {
              const r = await gratitudeApi.reactComment(cid, type);
              return { reaction: r.myReaction, count: r.likeCount };
            } catch {
              // An unknown comment id comes back as a raw 400 (spec) — keep the message human.
              const tt = getT();
              throw new ApiError(400, tt("mobile.gratitude.reactFailed", "Couldn't add your reaction. Pull to refresh and try again."));
            }
          }}
        />
      ) : (
        <View style={{ padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surfaceMuted, gap: spacing.xs }}>
          <AppText variant="label" style={{ fontWeight: "700" }}>
            {t("mobile.gratitude.commentsAfterApproval", "Comments open once it's approved")}
          </AppText>
          <AppText variant="caption" tone="muted">
            {item.status === "REJECTED"
              ? t("mobile.gratitude.rejectedNoComments", "This post wasn't approved, so it can't get reactions or comments.")
              : t("mobile.gratitude.pendingNoComments", "A moderator will look at it soon. Reactions and comments open after that.")}
          </AppText>
        </View>
      )}
    </Page>
  );
}
