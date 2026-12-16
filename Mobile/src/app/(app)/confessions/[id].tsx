/**
 * One confession + its comment thread.
 * Confession: GET /api/user/confessions/[id] (404 when missing, not visible, or blocked).
 * Comments: GET/POST /api/user/confessions/[id]/comments (flat, oldest first, one
 * level of replies, max 4000 chars), DELETE /api/user/confessions/comments/[cid]
 * (replies go too), POST …/comments/[cid]/react, POST …/comments/[cid]/report.
 * Comments and reactions need a live confession, so your own waiting / rejected /
 * removed one shows its status banner instead of the thread.
 */
import { useMemo } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { SupportCard } from "@/features/chat/components/SupportCard";
import { CommentThread, type ThreadComment } from "@/features/content";
import {
  ConfessionCard,
  ConfessionStatusBanner,
  WallClosedNotice,
  confessionApi,
  confessionKeys,
  patchConfession,
  useConfession,
  useConfessionComments,
  useConfessionWall,
} from "@/features/confessions";
import { ApiError, isApiError } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, EmptyState, ErrorView, LoadingView, Page, useCardLook } from "@/ui";

const COMMENT_MAX = 4000;

const goBack = () => (router.canGoBack() ? router.back() : router.replace("/confessions"));

export default function ConfessionDetailScreen() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const { spacing, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const qc = useQueryClient();
  const entry = useConfession(id);
  const wall = useConfessionWall();
  const live = entry.data?.status === "APPROVED";
  const comments = useConfessionComments(live ? id : "");
  const canComment = wall.data?.canPost !== false;

  const thread = useMemo<ThreadComment[] | undefined>(
    () =>
      comments.data?.map((c) => ({
        id: c.id,
        parentId: c.parentId,
        authorName: c.isAnonymous ? t("mobile.confess.anonymous", "Anonymous") : c.authorName,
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
    patchConfession(qc, id, { commentCount });
    await qc.invalidateQueries({ queryKey: confessionKeys.comments(id) });
  };

  if (!entry.data) {
    const missing = !id || (isApiError(entry.error) && entry.error.status === 404);
    return (
      <Page area="journal" title={t("mobile.confess.detailTitle", "Confession")} back>
        {missing ? (
          <EmptyState
            emoji="🍃"
            title={t("mobile.confess.missingTitle", "This confession isn't here")}
            message={t("mobile.confess.missingMessage", "It may have been deleted or taken down.")}
            actionLabel={t("mobile.confess.backToWall", "Back to the wall")}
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
      area="journal"
      title={t("mobile.confess.detailTitle", "Confession")}
      back
      refreshing={entry.isRefetching || comments.isRefetching}
      onRefresh={() => {
        void entry.refetch();
        if (live) void comments.refetch();
      }}
    >
      <ConfessionStatusBanner item={item} />
      <ConfessionCard item={item} full onDeleted={goBack} />
      <SupportCard />

      {live ? (
        <View style={{ gap: spacing.lg }}>
          {canComment ? null : <WallClosedNotice />}
          <CommentThread
            comments={thread}
            isPending={comments.isPending}
            error={comments.error}
            onRetry={() => void comments.refetch()}
            color={gold}
            max={COMMENT_MAX}
            canComment={canComment}
            defaultAnonymous={item.isOwn && item.isAnonymous}
            onPost={async (body, isAnonymous, parentId) => {
              const r = await confessionApi.comment(id, { body, isAnonymous, parentId: parentId ?? undefined });
              await refresh(r.commentCount);
            }}
            onReport={async (cid, b) => {
              try {
                return await confessionApi.reportComment(cid, b);
              } catch (err) {
                // 404 = deleted or taken down meanwhile: reload drops it from the list.
                if (isApiError(err) && err.status === 404) void comments.refetch();
                throw err;
              }
            }}
            onDelete={async (cid) => {
              const r = await confessionApi.removeComment(cid);
              await refresh(r.commentCount);
            }}
            onReact={async (cid, type) => {
              try {
                const r = await confessionApi.reactComment(cid, type);
                return { reaction: r.myReaction, count: r.likeCount };
              } catch (err) {
                if (isApiError(err) && err.status === 404) {
                  void comments.refetch();
                  const tt = getT();
                  throw new ApiError(404, tt("mobile.confess.commentGone", "That comment is no longer there."));
                }
                throw err;
              }
            }}
          />
        </View>
      ) : (
        <View style={[card, { padding: spacing.lg - 2, gap: spacing.xs }]}>
          <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "700" }}>
            {item.status === "PENDING" ? t("mobile.confess.commentsAfterCheck", "Comments open once it's on the wall") : t("mobile.confess.commentsClosed", "Comments are closed")}
          </AppText>
          <AppText variant="caption" tone="muted">
            {item.status === "PENDING"
              ? t("mobile.confess.pendingNoComments", "Reactions and comments open after a moderator has had a look.")
              : t("mobile.confess.closedNoComments", "It isn't on the wall, so it can't get reactions or comments.")}
          </AppText>
        </View>
      )}
    </Page>
  );
}
