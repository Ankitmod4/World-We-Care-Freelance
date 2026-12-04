/**
 * One community post (feed.md → Feed → List posts). Used by the feed, the
 * post detail, profiles and Saved.
 *
 * Header (avatar, name or "Anonymous member", country, time, Featured),
 * rich-text body with "Read more", Translate, photo grid / video, a link
 * card for the first URL, then the action row: reaction picker, comments,
 * save and the overflow menu (Report and Block, or Edit / Delete for your own posts).
 */
import { memo, useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { ActionPill, REACTIONS, ReactionButton, VideoPlayer, useOptimisticReaction, useOptimisticToggle, type ReactionState, type ToggleState } from "@/features/content";
import { useConfirmBlock } from "@/features/social";
import { errorMessage, isApiError, queryKeys } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Avatar, Icon, RichText, StatusPill, toast } from "@/ui";
import type { Content as C, Feed } from "@/types/api-types";
import { feedApi } from "../api/feed-api";
import { useTranslation } from "../hooks/use-feed";
import { patchPost, removePostFromCache, firstUrl } from "../post-cache";
import { ActionSheet } from "./ActionSheet";
import { EditTextSheet } from "./EditTextSheet";
import { LinkPreviewCard } from "./LinkPreviewCard";
import { PostImageGrid } from "./PostImages";
import { ReportSheet } from "./ReportSheet";

/**
 * The fields PostCard reads. Feed.FeedPost and Account.AccountFeedPost
 * (profile / saved lists) both fit; the interactive extras are optional.
 */
export type PostCardPost = Pick<
  Feed.FeedPost,
  "id" | "authorId" | "authorName" | "authorAvatar" | "isAnonymous" | "images" | "body" | "likeCount" | "commentCount" | "countryName" | "createdAt"
> & {
  liked?: boolean;
  /** Account lists type this as a plain string; unknown values are ignored. */
  myReaction?: string | null;
  saved?: boolean;
  saveCount?: number;
  isOwn?: boolean;
  isFeatured?: boolean;
  video?: Feed.FeedAttachedVideo | null;
  /** Feed.FeedPost has it; account lists may not. */
  isEdited?: boolean;
};

/** Same limit as the composer and the server (posts-write.ts BODY_MAX). */
const POST_BODY_MAX = 5000;

export interface PostCardProps {
  post: PostCardPost;
  /** False when the card is scrolled out of view: pauses its video. */
  visible?: boolean;
  /** Post detail: never collapse the body, and the body isn't a link. */
  full?: boolean;
  /** Called after the author deleted the post, or the reader blocked the author. */
  onDeleted?: () => void;
  /** Comments pill. Defaults to opening the post detail. */
  onComments?: () => void;
}

const COLLAPSE_CHARS = 320;
const COLLAPSE_LINES = 6;

export const toReaction = (v: string | null | undefined): C.ContentReactionType | null => REACTIONS.find((r) => r.type === v)?.type ?? null;

export const PostCard = memo(function PostCard({ post, full = false, onDeleted, onComments, visible = true }: PostCardProps) {
  const { colors, radius, spacing } = useTheme();
  const a = useArea("feed");
  const qc = useQueryClient();
  const t = useT();
  const [expanded, setExpanded] = useState(full);
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);
  const { confirmBlock } = useConfirmBlock();

  const anonymous = post.isAnonymous;
  const name = anonymous ? t("mobile.feed.anonymousMember", "Anonymous member") : post.authorName;
  const meta = [post.countryName, timeAgo(post.createdAt), post.isEdited ? t("mobile.feed.edited", "edited") : null].filter(Boolean).join(" · ");
  const canOpenAuthor = !anonymous && !!post.authorId;

  /* reactions + save (optimistic; every cached copy is patched after) */
  const reactionServer: ReactionState = { reaction: toReaction(post.myReaction), count: post.likeCount };
  const sendReaction = useCallback(
    async (type: C.ContentReactionType): Promise<ReactionState> => {
      const r = await feedApi.react(post.id, type);
      patchPost(qc, post.id, { liked: r.liked, likeCount: r.likeCount, myReaction: r.myReaction });
      return { reaction: r.myReaction, count: r.likeCount };
    },
    [post.id, qc],
  );
  const reaction = useOptimisticReaction(reactionServer, sendReaction);

  const saveServer: ToggleState = { on: !!post.saved, count: post.saveCount ?? 0 };
  const sendSave = useCallback(async (): Promise<ToggleState> => {
    const r = await feedApi.save(post.id);
    patchPost(qc, post.id, { saved: r.saved, saveCount: r.saveCount });
    void qc.invalidateQueries({ queryKey: queryKeys.saved.posts });
    const tt = getT();
    toast(r.saved ? tt("mobile.feed.savedForLater", "Saved for later") : tt("mobile.feed.removedFromSaved", "Removed from Saved"), "success");
    return { on: r.saved, count: r.saveCount };
  }, [post.id, qc]);
  const save = useOptimisticToggle(saveServer, sendSave);

  /* translation */
  const ref = useMemo(() => ({ kind: "post" as const, id: post.id, field: "body" }), [post.id]);
  const tr = useTranslation(ref);
  const body = tr.text ?? post.body;

  const lines = body.split("\n").length;
  const collapsible = !full && (body.length > COLLAPSE_CHARS || lines > COLLAPSE_LINES);
  const link = useMemo(() => firstUrl(post.body), [post.body]);

  const open = () => router.push(`/post/${post.id}`);
  const openAuthor = () => {
    if (!canOpenAuthor) return;
    router.push(post.isOwn ? "/profile" : `/u/${post.authorId}`);
  };

  const blockAuthor = async (authorId: string) => {
    if (await confirmBlock(authorId, name)) onDeleted?.();
  };

  const remove = async () => {
    const ok = await confirmAction({
      title: t("mobile.feed.deletePostConfirmTitle", "Delete this post?"),
      message: t("mobile.feed.deletePostConfirmMessage", "This permanently deletes the post with its comments, reactions and photos. It can't be undone."),
      confirmText: t("mobile.feed.delete", "Delete"),
      destructive: true,
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await feedApi.remove(post.id);
      toast(t("mobile.feed.postDeleted", "Post deleted."), "success");
    } catch (e) {
      // 404: it's already gone, so remove the card anyway (feed.md → Delete own post).
      if (!(isApiError(e) && e.status === 404)) {
        setDeleting(false);
        toast(errorMessage(e), "error");
        return;
      }
    }
    removePostFromCache(qc, post.id);
    void qc.invalidateQueries({ queryKey: queryKeys.feed.all });
    void qc.invalidateQueries({ queryKey: ["profile"] });
    void qc.invalidateQueries({ queryKey: ["saved"] });
    onDeleted?.();
  };

  /** Optimistic: every cached copy shows the new text at once; rolled back if the server refuses. */
  const saveEdit = async (next: string) => {
    const before = { body: post.body, isEdited: post.isEdited ?? false };
    patchPost(qc, post.id, { body: next, isEdited: true });
    try {
      const r = await feedApi.edit(post.id, { body: next });
      patchPost(qc, post.id, { body: r.post.body, isEdited: r.post.isEdited, editedAt: r.post.editedAt });
    } catch (e) {
      patchPost(qc, post.id, before);
      throw e;
    }
  };

  const bodyBlock = body ? (
    <View style={{ gap: spacing.xs }}>
      <RichText text={body} numberOfLines={collapsible && !expanded ? COLLAPSE_LINES : undefined} selectable={full} />
      {collapsible ? (
        <Pressable
          onPress={() => setExpanded((e) => !e)}
          accessibilityRole="button"
          accessibilityLabel={expanded ? t("mobile.feed.showLess", "Show less") : t("mobile.feed.readMore", "Read more")}
          hitSlop={8}
          style={{ alignSelf: "flex-start", minHeight: 32, justifyContent: "center" }}
        >
          <AppText variant="label" style={{ color: a.text }}>
            {expanded ? t("mobile.feed.showLess", "Show less") : t("mobile.feed.readMore", "Read more")}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  ) : null;

  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: post.isFeatured ? alpha(statusColors.gold, "55") : colors.border,
        borderWidth: 1,
        borderRadius: radius.xl,
        padding: spacing.md + spacing.xxs,
        gap: spacing.md,
        opacity: deleting ? 0.5 : 1,
      }}
    >
      {/* header */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <Pressable
          onPress={openAuthor}
          disabled={!canOpenAuthor}
          accessibilityRole={canOpenAuthor ? "link" : "text"}
          accessibilityLabel={canOpenAuthor ? t("mobile.feed.authorOpenProfileA11y", "{name}. Open profile", { name }) : name}
          style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 44 }}
        >
          <Avatar uri={anonymous ? null : post.authorAvatar} name={anonymous ? null : post.authorName} anonymous={anonymous} size={42} color={a.color} />
          <View style={{ flex: 1 }}>
            <AppText variant="label">
              {name}
            </AppText>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm, rowGap: spacing.xxs }}>
              <AppText variant="caption" tone="muted">
                {meta}
              </AppText>
              {post.isFeatured ? <StatusPill emoji="★" label={t("mobile.feed.featured", "Featured")} color={statusColors.gold} /> : null}
            </View>
          </View>
        </Pressable>
        <Pressable
          onPress={() => setMenu(true)}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.feed.postMoreOptions", "More options for this post")}
          hitSlop={6}
          style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? colors.surfaceHover : "transparent" })}
        >
          {deleting ? <ActivityIndicator color={a.color} /> : <Icon name="more-horiz" size={22} color={colors.textMuted} />}
        </Pressable>
      </View>

      {/* body */}
      {bodyBlock ? (
        full ? (
          bodyBlock
        ) : (
          <Pressable onPress={open} accessibilityRole="link" accessibilityLabel={t("mobile.feed.openPostA11y", "Open post and comments")} accessibilityHint={body.slice(0, 120)}>
            {bodyBlock}
          </Pressable>
        )
      ) : null}

      {tr.available && post.body ? (
        <Pressable
          onPress={() => void tr.toggle()}
          disabled={tr.pending}
          accessibilityRole="button"
          accessibilityLabel={
            tr.showing
              ? t("mobile.feed.translatedShowOriginalA11y", "Translated to {language}. Show original", { language: tr.localeName })
              : t("mobile.feed.translateTo", "Translate to {language}", { language: tr.localeName })
          }
          hitSlop={8}
          style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, alignSelf: "flex-start", minHeight: 32 }}
        >
          {tr.pending ? <ActivityIndicator size="small" color={a.color} /> : <Icon name="translate" size={16} color={a.text} />}
          <AppText variant="caption" style={{ color: a.text, fontWeight: "600" }}>
            {tr.pending
              ? t("mobile.feed.translating", "Translating…")
              : tr.showing
                ? t("mobile.feed.translatedShowOriginal", "Translated to {language} · Show original", { language: tr.localeName })
                : t("mobile.feed.translate", "Translate")}
          </AppText>
        </Pressable>
      ) : null}

      {/* media */}
      {post.images.length > 0 ? <PostImageGrid images={post.images} /> : null}
      {post.video ? (
        <VideoPlayer
          videoUrl={post.video.url}
          posterUrl={post.video.posterUrl}
          aspectRatio={post.video.width && post.video.height ? post.video.width / post.video.height : undefined}
          title={t("mobile.feed.videoFrom", "Video from {name}", { name })}
          color={a.color}
          paused={!visible}
        />
      ) : null}
      {link ? <LinkPreviewCard url={link} color={a.color} /> : null}

      {/* actions */}
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, flexWrap: "wrap" }}>
        <ReactionButton reaction={reaction.reaction} count={reaction.count} onReact={(r) => void reaction.react(r)} color={a.color} />
        <ActionPill icon="chat-bubble-outline" label={t("mobile.feed.comments", "Comments")} count={post.commentCount} onPress={onComments ?? open} color={a.color} />
        <View style={{ flex: 1 }} />
        <ActionPill icon="bookmark-border" activeIcon="bookmark" label={save.on ? t("mobile.feed.saved", "Saved") : t("mobile.feed.save", "Save")} active={save.on} onPress={() => void save.toggle()} color={a.color} disabled={save.pending} />
      </View>

      <ActionSheet
        visible={menu}
        title={t("mobile.feed.menuPost", "Post")}
        onClose={() => setMenu(false)}
        actions={
          post.isOwn
            ? [
                { label: t("mobile.feed.editPost", "Edit post"), hint: t("mobile.feed.editPostHint", "Change the text — photos and video stay"), icon: "edit", onPress: () => setEditing(true) },
                { label: t("mobile.feed.deletePost", "Delete post"), hint: t("mobile.feed.deletePostHint", "Removes it for everyone"), icon: "delete-outline", destructive: true, onPress: () => void remove() },
              ]
            : [
                ...(full ? [] : [{ label: t("mobile.feed.openPost", "Open post"), icon: "open-in-new" as const, onPress: open }]),
                { label: t("mobile.feed.reportPost", "Report post"), hint: t("mobile.feed.reportPrivateHint", "Private — the author isn't told who reported"), icon: "flag", destructive: true, onPress: () => setReporting(true) },
                // Anonymous posts don't say who wrote them.
                ...(canOpenAuthor && post.authorId
                  ? [{ label: t("mobile.chat.blockAuthor", "Block {name}", { name }), hint: t("mobile.feed.blockHint", "You won't see each other's posts"), icon: "block" as const, destructive: true, onPress: () => void blockAuthor(post.authorId!) }]
                  : []),
              ]
        }
      />
      {post.isOwn ? (
        <EditTextSheet
          visible={editing}
          what="post"
          initial={post.body}
          max={POST_BODY_MAX}
          allowEmpty={post.images.length > 0 || !!post.video}
          onClose={() => setEditing(false)}
          onSave={saveEdit}
        />
      ) : null}
      {!post.isOwn ? <ReportSheet visible={reporting} title={t("mobile.feed.reportThisPost", "Report this post")} onClose={() => setReporting(false)} onSubmit={(b) => feedApi.report(post.id, b)} /> : null}
    </View>
  );
});
