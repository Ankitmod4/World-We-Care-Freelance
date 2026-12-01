import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { errorMessage, queryKeys } from "@/lib/api";
import { toast } from "@/ui";
import type { Feed } from "@/types/api-types";
import { feedApi } from "../api/feed-api";
import { nextReaction, patchPost } from "./use-post-actions";

type CommentData = InfiniteData<Feed.FeedCommentPage, string | undefined>;

/** A post's comments: cursor pages, with add / delete / react / report. */
export function useComments(postId: string, enabled: boolean) {
  const qc = useQueryClient();
  const key = queryKeys.feed.comments(postId);

  const query = useInfiniteQuery({
    queryKey: key,
    enabled,
    queryFn: ({ pageParam, signal }) => feedApi.comments(postId, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

  const patch = (commentId: string, fn: (c: Feed.FeedComment) => Feed.FeedComment) =>
    qc.setQueryData<CommentData>(key, (d) =>
      d ? { ...d, pages: d.pages.map((pg) => ({ ...pg, items: pg.items.map((c) => (c.id === commentId ? fn(c) : c)) })) } : d,
    );

  const add = useMutation({
    mutationFn: (body: Feed.FeedCreateCommentRequest) => feedApi.addComment(postId, body),
    onSuccess: (res) => {
      // The API lists newest first (composer on top), so a new comment goes first.
      qc.setQueryData<CommentData>(key, (d) => {
        if (!d) return d;
        const [first, ...rest] = d.pages;
        if (!first) return d;
        return { ...d, pages: [{ ...first, items: [res.comment, ...first.items] }, ...rest] };
      });
      patchPost(qc, postId, (p) => ({ ...p, commentCount: p.commentCount + 1 }));
    },
    onError: (e) => toast(errorMessage(e), "danger"),
  });

  const remove = useMutation({
    mutationFn: (comment: Feed.FeedComment) => feedApi.removeComment(comment.id),
    onSuccess: (_r, comment) => {
      qc.setQueryData<CommentData>(key, (d) =>
        d ? { ...d, pages: d.pages.map((pg) => ({ ...pg, items: pg.items.filter((c) => c.id !== comment.id) })) } : d,
      );
      patchPost(qc, postId, (p) => ({ ...p, commentCount: Math.max(0, p.commentCount - 1) }));
      toast("Comment deleted");
    },
    onError: (e) => toast(errorMessage(e), "danger"),
  });

  const react = useMutation({
    mutationFn: ({ comment, type }: { comment: Feed.FeedComment; type: Feed.FeedReactionType }) =>
      feedApi.reactComment(comment.id, type),
    onMutate: ({ comment, type }) => {
      patch(comment.id, (c) => nextReaction(c, type));
      return { before: comment };
    },
    onSuccess: (res, { comment }) =>
      patch(comment.id, (c) => ({ ...c, liked: res.liked, likeCount: res.likeCount, myReaction: res.myReaction })),
    onError: (e, _v, ctx) => {
      if (ctx) patch(ctx.before.id, () => ctx.before);
      toast(errorMessage(e), "danger");
    },
  });

  const report = useMutation({
    mutationFn: ({ commentId, body }: { commentId: string; body: Feed.FeedReportRequest }) =>
      feedApi.reportComment(commentId, body),
    onSuccess: (res) =>
      toast(res.duplicate ? "You've already reported this. A moderator will look." : "Thanks. A moderator will take a look.", "success"),
    onError: (e) => toast(errorMessage(e), "danger"),
  });

  const comments = query.data?.pages.flatMap((p) => p.items) ?? [];
  return { query, comments, add, remove, react, report };
}
