import { useMutation, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import { errorMessage, queryKeys } from "@/lib/api";
import { toast } from "@/ui";
import type { Feed } from "@/types/api-types";
import { feedApi } from "../api/feed-api";

type FeedData = InfiniteData<Feed.FeedPage, string | undefined>;

/** Apply `fn` to one post wherever it appears in any cached feed list. */
export function patchPost(qc: QueryClient, postId: string, fn: (p: Feed.FeedPost) => Feed.FeedPost) {
  qc.setQueriesData<FeedData>({ queryKey: queryKeys.feed.all }, (data) =>
    data?.pages
      ? { ...data, pages: data.pages.map((pg) => ({ ...pg, items: pg.items.map((p) => (p.id === postId ? fn(p) : p)) })) }
      : data,
  );
}

function removePosts(qc: QueryClient, keep: (p: Feed.FeedPost) => boolean) {
  qc.setQueriesData<FeedData>({ queryKey: queryKeys.feed.all }, (data) =>
    data?.pages ? { ...data, pages: data.pages.map((pg) => ({ ...pg, items: pg.items.filter(keep) })) } : data,
  );
}

/**
 * The reaction rule, shared by posts and comments: the same type you already
 * have removes it, a different type switches it (count unchanged), and a new
 * reaction adds one. Count = people, not reactions.
 */
export function nextReaction<T extends { liked: boolean; likeCount: number; myReaction: Feed.FeedReactionType | null }>(
  item: T,
  type: Feed.FeedReactionType,
): T {
  if (item.myReaction === type) return { ...item, liked: false, myReaction: null, likeCount: Math.max(0, item.likeCount - 1) };
  if (item.myReaction) return { ...item, myReaction: type };
  return { ...item, liked: true, myReaction: type, likeCount: item.likeCount + 1 };
}

export function usePostActions() {
  const qc = useQueryClient();

  const react = useMutation({
    mutationFn: ({ post, type }: { post: Feed.FeedPost; type: Feed.FeedReactionType }) => feedApi.react(post.id, type),
    onMutate: ({ post, type }) => {
      patchPost(qc, post.id, (p) => nextReaction(p, type));
      return { before: post };
    },
    onSuccess: (res, { post }) =>
      patchPost(qc, post.id, (p) => ({ ...p, liked: res.liked, likeCount: res.likeCount, myReaction: res.myReaction })),
    onError: (e, _v, ctx) => {
      if (ctx) patchPost(qc, ctx.before.id, () => ctx.before);
      toast(errorMessage(e), "danger");
    },
  });

  const save = useMutation({
    mutationFn: (post: Feed.FeedPost) => feedApi.save(post.id),
    onMutate: (post) => {
      patchPost(qc, post.id, (p) => ({ ...p, saved: !p.saved }));
      return { before: post };
    },
    onSuccess: (res, post) => {
      patchPost(qc, post.id, (p) => ({ ...p, saved: res.saved, saveCount: res.saveCount }));
      toast(res.saved ? "Saved" : "Removed from saved");
    },
    onError: (e, _v, ctx) => {
      if (ctx) patchPost(qc, ctx.before.id, () => ctx.before);
      toast(errorMessage(e), "danger");
    },
  });

  const remove = useMutation({
    mutationFn: (post: Feed.FeedPost) => feedApi.remove(post.id),
    onSuccess: (_r, post) => {
      removePosts(qc, (p) => p.id !== post.id);
      toast("Post deleted");
    },
    onError: (e) => toast(errorMessage(e), "danger"),
  });

  const report = useMutation({
    mutationFn: ({ postId, body }: { postId: string; body: Feed.FeedReportRequest }) => feedApi.report(postId, body),
    onSuccess: (res) =>
      toast(res.duplicate ? "You've already reported this. A moderator will look." : "Thanks. A moderator will take a look.", "success"),
    onError: (e) => toast(errorMessage(e), "danger"),
  });

  const block = useMutation({
    mutationFn: (post: Feed.FeedPost) => feedApi.block(post.authorId!),
    onSuccess: (_r, post) => {
      // Blocking hides everything they wrote; drop their posts from the cached feed now.
      removePosts(qc, (p) => p.authorId !== post.authorId);
      void qc.invalidateQueries({ queryKey: queryKeys.feed.all });
      toast("Blocked. You won't see their posts.");
    },
    onError: (e) => toast(errorMessage(e), "danger"),
  });

  return { react, save, remove, report, block };
}
