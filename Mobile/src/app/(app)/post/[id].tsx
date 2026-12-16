/**
 * Post detail (feed.md → Post detail + Post comments).
 * GET /api/user/posts/[id] (404 → "isn't available"), then the comment thread:
 * GET/POST /api/user/posts/[id]/comments, PATCH/DELETE /api/user/posts/comments/[id],
 * POST …/comments/[id]/like and …/report. The server pages comments newest first.
 * Replies are one level deep: each comment carries its replies (oldest first),
 * two shown then "Show N more"; replying to a reply files under the same comment.
 */
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View, type TextInputInstance } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { useSession } from "@/features/auth";
import { PostCard, feedApi, feedKeys, usePost, usePostComments } from "@/features/feed";
import { PostCommentRow } from "@/features/feed/components/PostCommentRow";
import { patchPost } from "@/features/feed/post-cache";
import { errorMessage, isApiError, queryKeys } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { fonts, useTheme } from "@/theme";
import { AppText, Avatar, Button, Checkbox, EmptyState, ErrorView, GroupHeading, Icon, IconButton, LoadingMore, Page, PageHeader, PullRefresh, SkeletonPost, SkeletonRow, toast, useBottomSpace, useCardLook, useFieldLook, usePageGutter } from "@/ui";
import type { Feed } from "@/types/api-types";

const COMMENT_MAX = 2000;
/** Replies shown under a comment before "Show N more". */
const REPLIES_SHOWN = 2;
type CommentData = InfiniteData<Feed.FeedCommentPage, string | undefined>;

export default function PostDetailScreen() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const { colors, spacing, scheme, gold, gradients } = useTheme();
  const card = useCardLook();
  const field = useFieldLook(false);
  const t = useT();
  const qc = useQueryClient();
  const bottom = useBottomSpace();
  const gutter = usePageGutter();
  const [menu, setMenu] = useState(false);
  const user = useSession((s) => s.user);
  const post = usePost(id);
  const thread = usePostComments(id);
  const inputRef = useRef<TextInputInstance>(null);
  const [body, setBody] = useState("");
  const [anon, setAnon] = useState(false);
  const [sending, setSending] = useState(false);
  const leaving = useRef(false);
  /** Replying: the comment the reply files under, and the one being answered (it may be a reply). */
  const [replyTo, setReplyTo] = useState<{ topId: string; target: Feed.FeedComment } | null>(null);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());

  const commentsKey = queryKeys.feed.comments(id);
  /** Apply `fn` to each page of comments and, unless `deep` is false, to every list of replies too. */
  const editComments = useCallback(
    (fn: (items: Feed.FeedComment[], pageIndex: number) => Feed.FeedComment[], deep = true) =>
      qc.setQueryData<CommentData>(commentsKey, (old) =>
        old
          ? {
              ...old,
              pages: old.pages.map((p, i) => ({
                ...p,
                items: deep ? fn(p.items, i).map((c) => (c.replies?.length ? { ...c, replies: fn(c.replies, i) } : c)) : fn(p.items, i),
              })),
            }
          : old,
      ),
    [qc, commentsKey],
  );
  const editReplies = useCallback(
    (topId: string, fn: (replies: Feed.FeedComment[]) => Feed.FeedComment[]) =>
      editComments((items) => items.map((c) => (c.id === topId ? { ...c, replies: fn(c.replies ?? []) } : c)), false),
    [editComments],
  );
  const bumpCount = useCallback(
    (delta: number) => {
      const current = qc.getQueryData<Feed.FeedPost>(feedKeys.post(id));
      if (current) patchPost(qc, id, { commentCount: Math.max(0, current.commentCount + delta) });
    },
    [qc, id],
  );

  const onReacted = useCallback(
    (cid: string, r: Feed.FeedCommentReactionResponse) => editComments((items) => items.map((c) => (c.id === cid ? { ...c, liked: r.liked, likeCount: r.likeCount, myReaction: r.myReaction } : c))),
    [editComments],
  );

  const onDelete = useCallback(
    async (c: Feed.FeedComment) => {
      const ok = await confirmAction({
        title: t("mobile.post.deleteCommentConfirmTitle", "Delete this comment?"),
        message: c.replies?.length
          ? t("mobile.post.deleteCommentRepliesConfirmMessage", "It's removed for everyone, with the replies under it. This can't be undone.")
          : t("mobile.post.deleteCommentConfirmMessage", "It's removed for everyone. This can't be undone."),
        confirmText: t("mobile.feed.delete", "Delete"),
        destructive: true,
      });
      if (!ok) return;
      // A comment takes its replies with it.
      const gone = 1 + (c.replies?.length ?? 0);
      const drop = () => editComments((items) => items.filter((x) => x.id !== c.id).map((x) => (c.parentId && x.id === c.parentId ? { ...x, replyCount: Math.max(0, (x.replyCount ?? 1) - 1) } : x)));
      try {
        await feedApi.removeComment(c.id);
        drop();
        bumpCount(-gone);
        toast(t("mobile.post.commentDeleted", "Comment deleted."), "success");
      } catch (e) {
        // 404: it's already gone — drop it from the list too.
        if (isApiError(e) && e.status === 404) {
          drop();
          bumpCount(-gone);
        }
        toast(errorMessage(e), "error");
      }
    },
    [editComments, bumpCount, t],
  );

  /** Optimistic edit of your own comment; rolled back if the server refuses. */
  const onEdit = useCallback(
    async (c: Feed.FeedComment, next: string) => {
      editComments((items) => items.map((x) => (x.id === c.id ? { ...x, body: next, isEdited: true } : x)));
      try {
        const r = await feedApi.editComment(c.id, { body: next });
        // The edit response has no replies; keep the ones on screen.
        editComments((items) => items.map((x) => (x.id === c.id ? { ...r.comment, replies: x.replies } : x)));
      } catch (e) {
        editComments((items) => items.map((x) => (x.id === c.id ? { ...x, body: c.body, isEdited: c.isEdited, editedAt: c.editedAt } : x)));
        throw e;
      }
    },
    [editComments],
  );

  const trimmed = body.trim();
  const tooLong = trimmed.length > COMMENT_MAX;

  const send = async (text = trimmed) => {
    if (!text || text.length > COMMENT_MAX || sending) return;
    setSending(true);
    const temp: Feed.FeedComment = {
      id: `temp-${Date.now()}`,
      authorId: user?.id ?? null,
      authorName: user?.displayName ?? t("mobile.post.you", "You"),
      authorAvatar: user?.avatarUrl ?? null,
      body: text,
      isAnonymous: anon,
      likeCount: 0,
      liked: false,
      myReaction: null,
      isOwn: true,
      createdAt: new Date().toISOString(),
      editedAt: null,
      isEdited: false,
    };
    const draft = body;
    const wasAnon = anon;
    const reply = replyTo;
    if (reply) {
      // A reply goes at the end of its comment's replies, which open so it shows.
      const tempReply = { ...temp, parentId: reply.topId };
      editReplies(reply.topId, (list) => [...list, tempReply]);
      setExpanded((prev) => new Set(prev).add(reply.topId));
    } else if (qc.getQueryData<CommentData>(commentsKey)) {
      // Optimistic: newest first, so it goes on top.
      editComments((items, i) => (i === 0 ? [{ ...temp, replies: [] }, ...items] : items), false);
    } else qc.setQueryData<CommentData>(commentsKey, { pages: [{ items: [{ ...temp, replies: [] }], nextCursor: null }], pageParams: [undefined] });
    bumpCount(1);
    setBody("");
    setAnon(false);
    setReplyTo(null);
    try {
      const r = await feedApi.comment(id, { body: text, ...(wasAnon ? { isAnonymous: true } : {}), ...(reply ? { parentId: reply.target.id } : {}) });
      if (reply) {
        editReplies(reply.topId, (list) => list.map((c) => (c.id === temp.id ? r.comment : c)));
        editComments((items) => items.map((c) => (c.id === reply.topId ? { ...c, replyCount: (c.replyCount ?? 0) + 1 } : c)), false);
        toast(t("mobile.post.replyPosted", "Reply posted"), "success");
      } else {
        editComments((items) => items.map((c) => (c.id === temp.id ? { ...r.comment, replies: [] } : c)), false);
        toast(t("mobile.post.commentPosted", "Comment posted"), "success");
      }
    } catch (e) {
      editComments((items) => items.filter((c) => c.id !== temp.id));
      bumpCount(-1);
      setBody(draft);
      setAnon(wasAnon);
      setReplyTo(reply);
      toast(errorMessage(e), "error");
    } finally {
      setSending(false);
    }
  };

  const startReply = useCallback(
    (c: Feed.FeedComment) => {
      setReplyTo({ topId: c.parentId ?? c.id, target: c });
      inputRef.current?.focus();
    },
    [],
  );

  const renderItem = useCallback(
    ({ item }: { item: Feed.FeedComment }) => {
      const replies = item.replies ?? [];
      const open = expanded.has(item.id);
      const hidden = open ? 0 : Math.max(0, replies.length - REPLIES_SHOWN);
      const shown = hidden ? replies.slice(0, REPLIES_SHOWN) : replies;
      const row = (c: Feed.FeedComment, nested: boolean) => {
        const pending = c.id.startsWith("temp-");
        return (
          <PostCommentRow
            key={c.id}
            comment={c}
            nested={nested}
            pending={pending}
            onDelete={(x) => void onDelete(x)}
            onEdit={onEdit}
            onReacted={onReacted}
            onReply={pending ? undefined : startReply}
          />
        );
      };
      return (
        <View style={{ gap: spacing.md }}>
          {row(item, false)}
          {replies.length ? (
            <View style={{ marginLeft: 44 + spacing.md, gap: spacing.md }}>
              {shown.map((r) => row(r, true))}
              {hidden ? (
                <Pressable
                  onPress={() => setExpanded((prev) => new Set(prev).add(item.id))}
                  accessibilityRole="button"
                  style={({ pressed }) => ({ alignSelf: "flex-start", minHeight: 36, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
                >
                  <AppText style={{ fontSize: 14, fontWeight: "700", color: gold }}>
                    {t.plural("mobile.post.showMoreReplies", hidden, { one: "Show {count} more reply", other: "Show {count} more replies" })}
                  </AppText>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      );
    },
    [onDelete, onEdit, onReacted, startReply, expanded, spacing.md, gold, t],
  );

  if (post.isPending) {
    return (
      <Page area="feed" title={t("mobile.post.detailTitle", "Post")} back>
        <SkeletonPost photo />
      </Page>
    );
  }
  if (post.isError || !post.data) {
    const gone = isApiError(post.error) && post.error.status === 404;
    return (
      <Page area="feed" title={t("mobile.post.detailTitle", "Post")} back>
        {gone || !post.isError ? (
          <EmptyState
            emoji="🫥"
            title={t("mobile.post.unavailableTitle", "This post isn't available")}
            message={t("mobile.post.unavailableMessage", "It may have been deleted by its author or removed by a moderator.")}
            actionLabel={t("mobile.post.backToFeed", "Back to the feed")}
            onAction={() => router.replace("/")}
          />
        ) : (
          <ErrorView error={post.error} onRetry={() => void post.refetch()} />
        )}
      </Page>
    );
  }

  const p = post.data;
  const count = p.commentCount;
  const authorFirst = p.isAnonymous ? null : (p.authorName.trim().split(/\s+/)[0] ?? null);
  const quickReply = t("mobile.post.quickReply", "So proud of you!");
  const dark = scheme === "dark";

  const noComments = (
    <View style={{ ...card, alignItems: "center", gap: spacing.xxs, paddingHorizontal: spacing.lg, paddingTop: spacing.lg + 2, paddingBottom: spacing.lg + 2 }}>
      <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700" }} align="center" accessibilityRole="header">
        {t("mobile.post.noComments", "No comments yet")}
      </AppText>
      <AppText tone="muted" align="center" style={{ fontSize: 14.5, lineHeight: 20 }}>
        {authorFirst ? t("mobile.post.cheerOn", "Be the first to cheer {name} on.", { name: authorFirst }) : t("mobile.post.noCommentsHint", "Be the first to leave a kind word.")}
      </AppText>
      {!p.isOwn ? (
        <Button
          title={quickReply}
          variant="secondary"
          disabled={sending}
          accessibilityLabel={t("mobile.post.quickReplyA11y", "Comment: {text}", { text: quickReply })}
          onPress={() => void send(quickReply)}
          style={{ alignSelf: "stretch", marginTop: spacing.md + 2, minHeight: 48 }}
        />
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: "transparent" }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <FlatList
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        data={thread.comments}
        extraData={expanded}
        keyExtractor={(c) => c.id}
        renderItem={renderItem}
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
        ListHeaderComponent={
          <View style={{ marginHorizontal: -gutter, gap: spacing.md, paddingBottom: spacing.lg }}>
            <PageHeader
              area="feed"
              title={t("mobile.post.detailTitle", "Post")}
              back
              right={<IconButton icon="more-horiz" label={t("mobile.feed.postMoreOptions", "More options for this post")} tone="glass" onPress={() => setMenu(true)} />}
            />
            <View style={{ paddingHorizontal: gutter, gap: spacing.lg }}>
              <PostCard
                post={p}
                full
                menuOpen={menu}
                onMenuClose={() => setMenu(false)}
                onComments={() => inputRef.current?.focus()}
                onDeleted={() => {
                  if (leaving.current) return;
                  leaving.current = true;
                  qc.removeQueries({ queryKey: feedKeys.post(id) });
                  if (router.canGoBack()) router.back();
                  else router.replace("/");
                }}
              />
              {thread.comments.length > 0 ? <GroupHeading label={t("mobile.post.commentsHeading", "Comments")} count={count} /> : null}
            </View>
          </View>
        }
        ListEmptyComponent={
          thread.isPending ? (
            <View style={{ gap: spacing.md }}>
              <SkeletonRow />
              <SkeletonRow />
            </View>
          ) : thread.isError ? (
            <ErrorView error={thread.error} onRetry={() => void thread.refetch()} />
          ) : (
            noComments
          )
        }
        contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: spacing.xl, flexGrow: 1 }}
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (thread.hasNextPage && !thread.isFetchingNextPage && !thread.isFetchNextPageError) void thread.fetchNextPage();
        }}
        ListFooterComponent={
          thread.isFetchingNextPage ? (
            <LoadingMore />
          ) : thread.isFetchNextPageError ? (
            <Button title={t("mobile.post.loadMoreCommentsRetry", "Couldn't load more comments · Try again")} icon="refresh" variant="ghost" size="sm" onPress={() => void thread.fetchNextPage()} />
          ) : thread.hasNextPage && thread.comments.length > 0 ? (
            <Button title={t("mobile.post.loadMoreComments", "Load more comments")} icon="expand-more" variant="ghost" size="sm" onPress={() => void thread.fetchNextPage()} />
          ) : undefined
        }
        refreshControl={
          <PullRefresh
            refreshing={(post.isRefetching || thread.isRefetching) && !thread.isFetchingNextPage}
            onRefresh={() => {
              void post.refetch();
              void thread.refetch();
            }}
            tintColor={gold}
            colors={[colors.brand]}
          />
        }
      />

      {/* composer: sits above the floating tab bar */}
      <View style={{ paddingTop: spacing.sm, paddingBottom: bottom + spacing.sm, paddingHorizontal: gutter, gap: spacing.xs }}>
        {replyTo ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} accessibilityLiveRegion="polite">
            <Icon name="reply" size={16} color={colors.textMuted} />
            <AppText tone="muted" numberOfLines={1} style={{ flex: 1, fontSize: 13.5 }}>
              {t("mobile.post.replyingTo", "Replying to {name}", {
                name: replyTo.target.isAnonymous ? t("mobile.feed.anonymousMember", "Anonymous member") : replyTo.target.authorName,
              })}
            </AppText>
            <IconButton icon="close" label={t("mobile.post.cancelReply", "Cancel reply")} onPress={() => setReplyTo(null)} />
          </View>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: spacing.sm }}>
          <View style={{ paddingBottom: 6 }}>
            <Avatar uri={user?.avatarUrl} name={user?.displayName} anonymous={anon} size={32} />
          </View>
          <TextInput
            ref={inputRef}
            value={body}
            onChangeText={(v) => setBody(v.slice(0, COMMENT_MAX + 100))}
            multiline
            numberOfLines={1}
            placeholder={
              replyTo
                ? t("mobile.post.replyPlaceholder", "Write a kind reply…")
                : anon
                  ? t("mobile.post.commentAnonPlaceholder", "Comment anonymously…")
                  : t("mobile.post.commentPlaceholder", "Add a kind comment…")
            }
            placeholderTextColor={colors.textMuted}
            accessibilityLabel={t("mobile.post.writeCommentA11y", "Write a comment")}
            style={{
              ...field,
              ...(tooLong ? { borderColor: colors.danger } : null),
              flex: 1,
              maxHeight: 120,
              minHeight: 44,
              paddingHorizontal: spacing.md + 2,
              paddingTop: spacing.sm + 3,
              paddingBottom: spacing.sm + 3,
              fontFamily: fonts.regular,
              fontSize: 15,
              lineHeight: 20,
              color: colors.text,
              ...(dark ? null : { boxShadow: "0 6px 20px -12px rgba(59,42,122,0.18)" }),
            }}
          />
          <Pressable
            onPress={() => void send()}
            disabled={!trimmed || tooLong || sending}
            accessibilityRole="button"
            accessibilityLabel={t("mobile.post.sendComment", "Send comment")}
            accessibilityState={{ disabled: !trimmed || tooLong || sending }}
            style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, overflow: "hidden", opacity: !trimmed || tooLong ? 0.5 : 1, transform: [{ scale: pressed ? 0.94 : 1 }] })}
          >
            <LinearGradient colors={[gradients.gold[0], gradients.gold[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
              {sending ? <ActivityIndicator color={colors.onAccent} /> : <Icon name="send" size={19} color={colors.onAccent} />}
            </LinearGradient>
          </Pressable>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Checkbox checked={anon} onChange={setAnon} label={replyTo ? t("mobile.post.replyAnonymously", "Reply anonymously") : t("mobile.post.commentAnonymously", "Comment anonymously")} />
          </View>
          {trimmed.length > COMMENT_MAX * 0.8 ? (
            <AppText variant="caption" style={{ color: tooLong ? colors.danger : colors.textMuted, fontWeight: "600" }}>
              {`${t.number(trimmed.length)}/${t.number(COMMENT_MAX)}`}
            </AppText>
          ) : null}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
