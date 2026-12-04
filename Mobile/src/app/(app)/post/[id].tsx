/**
 * Post detail (feed.md → Post detail + Post comments).
 * GET /api/user/posts/[id] (404 → "isn't available"), then the comment thread:
 * GET/POST /api/user/posts/[id]/comments, PATCH/DELETE /api/user/posts/comments/[id],
 * POST …/comments/[id]/like and …/report. The server pages comments newest first.
 */
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, TextInput, View, type TextInputInstance } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/features/auth";
import { PostCard, feedApi, feedKeys, usePost, usePostComments } from "@/features/feed";
import { PostCommentRow } from "@/features/feed/components/PostCommentRow";
import { patchPost } from "@/features/feed/post-cache";
import { errorMessage, isApiError, queryKeys } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, useArea, usePageGround, useTheme } from "@/theme";
import { AppText, Avatar, Button, Checkbox, EmptyState, ErrorView, GroupHeading, Icon, LoadingView, Page, PageList, usePageGutter, toast } from "@/ui";
import type { Feed } from "@/types/api-types";

const COMMENT_MAX = 2000;
type CommentData = InfiniteData<Feed.FeedCommentPage, string | undefined>;

export default function PostDetailScreen() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const { colors, spacing, radius, typography } = useTheme();
  const ground = usePageGround();
  const t = useT();
  const a = useArea("feed");
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const user = useSession((s) => s.user);
  const post = usePost(id);
  const thread = usePostComments(id);
  const inputRef = useRef<TextInputInstance>(null);
  const [body, setBody] = useState("");
  const [anon, setAnon] = useState(false);
  const [sending, setSending] = useState(false);
  const leaving = useRef(false);

  const commentsKey = queryKeys.feed.comments(id);
  const editComments = useCallback(
    (fn: (items: Feed.FeedComment[], pageIndex: number) => Feed.FeedComment[]) =>
      qc.setQueryData<CommentData>(commentsKey, (old) => (old ? { ...old, pages: old.pages.map((p, i) => ({ ...p, items: fn(p.items, i) })) } : old)),
    [qc, commentsKey],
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
        message: t("mobile.post.deleteCommentConfirmMessage", "It's removed for everyone. This can't be undone."),
        confirmText: t("mobile.feed.delete", "Delete"),
        destructive: true,
      });
      if (!ok) return;
      try {
        await feedApi.removeComment(c.id);
        editComments((items) => items.filter((x) => x.id !== c.id));
        bumpCount(-1);
        toast(t("mobile.post.commentDeleted", "Comment deleted."), "success");
      } catch (e) {
        // 404: it's already gone — drop it from the list too.
        if (isApiError(e) && e.status === 404) {
          editComments((items) => items.filter((x) => x.id !== c.id));
          bumpCount(-1);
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
        editComments((items) => items.map((x) => (x.id === c.id ? r.comment : x)));
      } catch (e) {
        editComments((items) => items.map((x) => (x.id === c.id ? { ...x, body: c.body, isEdited: c.isEdited, editedAt: c.editedAt } : x)));
        throw e;
      }
    },
    [editComments],
  );

  const trimmed = body.trim();
  const tooLong = trimmed.length > COMMENT_MAX;

  const send = async () => {
    if (!trimmed || tooLong || sending) return;
    setSending(true);
    const temp: Feed.FeedComment = {
      id: `temp-${Date.now()}`,
      authorId: user?.id ?? null,
      authorName: user?.displayName ?? t("mobile.post.you", "You"),
      authorAvatar: user?.avatarUrl ?? null,
      body: trimmed,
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
    // Optimistic: newest first, so it goes on top.
    if (qc.getQueryData<CommentData>(commentsKey)) editComments((items, i) => (i === 0 ? [temp, ...items] : items));
    else qc.setQueryData<CommentData>(commentsKey, { pages: [{ items: [temp], nextCursor: null }], pageParams: [undefined] });
    bumpCount(1);
    setBody("");
    setAnon(false);
    try {
      const r = await feedApi.comment(id, { body: trimmed, ...(wasAnon ? { isAnonymous: true } : {}) });
      editComments((items) => items.map((c) => (c.id === temp.id ? r.comment : c)));
      toast(t("mobile.post.commentPosted", "Comment posted"), "success");
    } catch (e) {
      editComments((items) => items.filter((c) => c.id !== temp.id));
      bumpCount(-1);
      setBody(draft);
      setAnon(wasAnon);
      toast(errorMessage(e), "error");
    } finally {
      setSending(false);
    }
  };

  const renderItem = useCallback(
    ({ item }: { item: Feed.FeedComment }) => <PostCommentRow comment={item} pending={item.id.startsWith("temp-")} onDelete={(c) => void onDelete(c)} onEdit={onEdit} onReacted={onReacted} />,
    [onDelete, onEdit, onReacted],
  );

  if (post.isPending) {
    return (
      <Page area="feed" title={t("mobile.post.detailTitle", "Post")} back>
        <LoadingView />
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
            color={a.color}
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

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: ground }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <PageList
        area="feed"
        title={t("mobile.post.detailTitle", "Post")}
        subtitle={t.plural("mobile.post.commentsCount", count, { one: "{count} comment", other: "{count} comments" })}
        back
        data={thread.comments}
        keyExtractor={(c) => c.id}
        renderItem={renderItem}
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
        intro={
          <View style={{ gap: spacing.lg }}>
            <PostCard
              post={p}
              full
              onComments={() => inputRef.current?.focus()}
              onDeleted={() => {
                if (leaving.current) return;
                leaving.current = true;
                qc.removeQueries({ queryKey: feedKeys.post(id) });
                if (router.canGoBack()) router.back();
                else router.replace("/");
              }}
            />
            <GroupHeading label={t("mobile.post.commentsNewestFirst", "Comments · newest first")} count={count} color={a.text} />
          </View>
        }
        ListEmptyComponent={
          thread.isPending ? (
            <LoadingView />
          ) : thread.isError ? (
            <ErrorView error={thread.error} onRetry={() => void thread.refetch()} />
          ) : (
            <EmptyState emoji="💛" title={t("mobile.post.noComments", "No comments yet")} message={t("mobile.post.noCommentsHint", "Be the first to leave a kind word.")} color={a.color} />
          )
        }
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (thread.hasNextPage && !thread.isFetchingNextPage && !thread.isFetchNextPageError) void thread.fetchNextPage();
        }}
        ListFooterComponent={
          thread.isFetchingNextPage ? (
            <ActivityIndicator color={a.color} style={{ paddingVertical: spacing.lg }} />
          ) : thread.isFetchNextPageError ? (
            <Button title={t("mobile.post.loadMoreCommentsRetry", "Couldn't load more comments · Try again")} icon="refresh" variant="ghost" size="sm" color={a.text} onPress={() => void thread.fetchNextPage()} />
          ) : thread.hasNextPage && thread.comments.length > 0 ? (
            <Button title={t("mobile.post.loadMoreComments", "Load more comments")} icon="expand-more" variant="ghost" size="sm" color={a.text} onPress={() => void thread.fetchNextPage()} />
          ) : undefined
        }
        refreshing={(post.isRefetching || thread.isRefetching) && !thread.isFetchingNextPage}
        onRefresh={() => {
          void post.refetch();
          void thread.refetch();
        }}
      />

      {/* composer */}
      <View style={{ borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.ground, paddingTop: spacing.sm, paddingBottom: insets.bottom + spacing.sm, paddingHorizontal: gutter, gap: spacing.xs }}>
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: spacing.sm }}>
          <View style={{ paddingBottom: spacing.xs }}>
            <Avatar uri={user?.avatarUrl} name={user?.displayName} anonymous={anon} size={32} color={a.color} />
          </View>
          <TextInput
            ref={inputRef}
            value={body}
            onChangeText={(v) => setBody(v.slice(0, COMMENT_MAX + 100))}
            multiline
            placeholder={anon ? t("mobile.post.commentAnonPlaceholder", "Comment anonymously…") : t("mobile.post.commentPlaceholder", "Add a kind comment…")}
            placeholderTextColor={colors.textSubtle}
            accessibilityLabel={t("mobile.post.writeCommentA11y", "Write a comment")}
            style={[
              typography.body,
              {
                flex: 1,
                maxHeight: 120,
                minHeight: 44,
                paddingHorizontal: spacing.md,
                paddingTop: spacing.sm + 2,
                paddingBottom: spacing.sm + 2,
                borderRadius: radius.lg,
                borderWidth: 1.5,
                borderColor: tooLong ? colors.danger : colors.border,
                backgroundColor: colors.surfaceMuted,
                color: colors.text,
              },
            ]}
          />
          <Pressable
            onPress={() => void send()}
            disabled={!trimmed || tooLong || sending}
            accessibilityRole="button"
            accessibilityLabel={t("mobile.post.sendComment", "Send comment")}
            accessibilityState={{ disabled: !trimmed || tooLong || sending }}
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              borderRadius: 22,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: trimmed && !tooLong ? a.strong : alpha(a.color, "26"),
              transform: [{ scale: pressed ? 0.94 : 1 }],
            })}
          >
            {sending ? <ActivityIndicator color={colors.onHero} /> : <Icon name="send" size={20} color={trimmed && !tooLong ? colors.onHero : a.text} />}
          </Pressable>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Checkbox checked={anon} onChange={setAnon} label={t("mobile.post.commentAnonymously", "Comment anonymously")} />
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
