/**
 * One community post (feed.md → Feed → List posts). Used by the feed, the
 * post detail, profiles and Saved. Drawn like the designs' post card:
 *
 * avatar · name · "2h · Kenya · feeling proud" · gold-outline Follow · ⋯
 * body (with "Read more"), Translate, rounded photos / video, link card,
 * then reaction pills ("Proud of you 96", "Comments 4") with share and save
 * icons on the right. The ⋯ menu has Report and Block, or Edit / Delete for
 * your own posts. Share opens the Share post page.
 */
import { memo, useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { VideoPlayer, REACTIONS, setOwnContentWarning, useOptimisticReaction, useOptimisticToggle, type ReactionState, type ToggleState } from "@/features/content";
import { useSession } from "@/features/auth";
import { FollowButton, useConfirmBlock, useIsFollowing } from "@/features/social";
import { errorMessage, isApiError, queryKeys } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { mediaUrl } from "@/lib/utils/media";
import { timeAgo } from "@/lib/utils/time-ago";
import { alpha, hitSlopFor, statusColors, useTheme } from "@/theme";
import { AppText, Avatar, Button, Icon, RichText, SensitiveBadge, SensitiveGate, StatusPill, toast, useCardLook, type IconName } from "@/ui";
import type { Content as C, Feed } from "@/types/api-types";
import { feedApi } from "../api/feed-api";
import { feelingOf, splitFeeling } from "../feelings";
import { splitRepost } from "../repost";
import { useTranslation } from "../hooks/use-feed";
import { patchPost, removePostFromCache, firstUrl } from "../post-cache";
import { ActionSheet, type SheetAction } from "./ActionSheet";
import { EditTextSheet } from "./EditTextSheet";
import { LinkPreviewCard } from "./LinkPreviewCard";
import { PostImageGrid } from "./PostImages";
import { QuotedPost } from "./QuotedPost";
import { ReactionPills, TextPill } from "./ReactionPills";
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
  /** Content warning (Feed.FeedPost; account lists may not have them). */
  sensitive?: boolean;
  sensitiveLocked?: boolean;
  contentGate?: Feed.FeedPost["contentGate"];
};

/** Same limit as the composer and the server (posts-write.ts BODY_MAX). */
const POST_BODY_MAX = 5000;

export interface PostCardProps {
  post: PostCardPost;
  /** False when the card is scrolled out of view: pauses its video. */
  visible?: boolean;
  /** Post detail: never collapse the body, the body isn't a link, every reaction shows. */
  full?: boolean;
  /** Called after the author deleted the post, or the reader blocked the author. */
  onDeleted?: () => void;
  /** Comments pill. Defaults to opening the post detail. */
  onComments?: () => void;
  /** The ⋯ menu opened from outside (the post detail's header). Hides the card's own ⋯ when set. */
  menuOpen?: boolean;
  onMenuClose?: () => void;
}

const COLLAPSE_CHARS = 320;
const COLLAPSE_LINES = 6;

export const toReaction = (v: string | null | undefined): C.ContentReactionType | null => REACTIONS.find((r) => r.type === v)?.type ?? null;

/** Bare icon with a 44pt touch area (share / save on the card). */
function CardIcon({ icon, label, onPress, color, selected, disabled }: { icon: IconName; label: string; onPress: () => void; color: string; selected?: boolean; disabled?: boolean }) {
  const { motion } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled: !!disabled }}
      hitSlop={hitSlopFor(32)}
      style={({ pressed }) => ({ width: 30, height: 32, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? motion.pressScale.icon : 1 }] })}
    >
      <Icon name={icon} size={20} color={color} />
    </Pressable>
  );
}

export const PostCard = memo(function PostCard({ post, full = false, onDeleted, onComments, visible = true, menuOpen, onMenuClose }: PostCardProps) {
  const { colors, spacing, gold, scheme } = useTheme();
  const card = useCardLook();
  const qc = useQueryClient();
  const t = useT();
  const [expanded, setExpanded] = useState(full);
  const [ownMenu, setOwnMenu] = useState(false);
  const controlled = menuOpen !== undefined;
  const menu = controlled ? menuOpen : ownMenu;
  const closeMenu = () => (controlled ? onMenuClose?.() : setOwnMenu(false));
  const [reporting, setReporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);
  const { confirmBlock } = useConfirmBlock();

  const anonymous = post.isAnonymous;
  const name = anonymous ? t("mobile.feed.anonymousMember", "Anonymous member") : post.authorName;
  const canOpenAuthor = !anonymous && !!post.authorId;

  /* follow (strangers only; stays as "Following" once tapped here) */
  const meId = useSession((s) => s.user?.id);
  const mine = !!post.isOwn || (!!meId && post.authorId === meId);
  const isFollowing = useIsFollowing(canOpenAuthor && !mine ? (post.authorId ?? "") : "");
  const [followedHere, setFollowedHere] = useState(false);
  const showFollow = canOpenAuthor && !mine && (isFollowing === false || followedHere);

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
  const { feeling, text: afterFeeling } = useMemo(() => splitFeeling(post.body), [post.body]);
  // A repost ends with the original's link: show the original embedded instead.
  const repost = useMemo(() => splitRepost(afterFeeling), [afterFeeling]);
  const ownText = repost ? repost.text : afterFeeling;
  const body = (tr.text ? (splitRepost(tr.text)?.text ?? tr.text) : null) ?? ownText;
  const feelingWord = feelingOf(feeling);

  const meta = [
    timeAgo(post.createdAt),
    repost ? t("mobile.feed.reposted", "reposted") : null,
    post.countryName,
    feelingWord ? t("mobile.feed.feelingMeta", "feeling {feeling}", { feeling: t.msg(feelingWord.label) }) : null,
    post.isEdited ? t("mobile.feed.edited", "edited") : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const lines = body.split("\n").length;
  const collapsible = !full && (body.length > COLLAPSE_CHARS || lines > COLLAPSE_LINES);
  const link = useMemo(() => (repost ? firstUrl(ownText) : firstUrl(post.body)), [repost, ownText, post.body]);

  const open = () => router.push(`/post/${post.id}`);
  const share = () => router.push({ pathname: "/post/share", params: { id: post.id } });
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

  /** Author: add or remove the content warning (a moderator's one stays). */
  const toggleWarning = async () => {
    const r = await setOwnContentWarning("post", post.id, !post.sensitive);
    if (r) patchPost(qc, post.id, { sensitive: r.sensitive, sensitiveLocked: r.sensitiveLocked });
  };
  // Lists without the field (account lists) can't tell, so they don't offer it.
  const warningAction: SheetAction[] =
    post.sensitive === undefined
      ? []
      : post.sensitive && post.sensitiveLocked
        ? [{ label: t("mobile.sensitive.lockedByModerator", "A moderator added this warning"), hint: t("mobile.sensitive.lockedHint", "Only a moderator can remove it"), icon: "privacy-tip", onPress: () => undefined }]
        : [
            {
              label: post.sensitive ? t("mobile.sensitive.remove", "Remove content warning") : t("mobile.sensitive.add", "Add content warning"),
              hint: t("mobile.sensitive.fieldHint", "This may show injury, violence or death"),
              icon: post.sensitive ? "visibility" : "visibility-off",
              onPress: () => void toggleWarning(),
            },
          ];

  /* media, behind the content warning when the server says so */
  const gate = post.contentGate ?? "NONE";
  const hasMedia = post.images.length > 0 || !!post.video;
  const mediaBlock =
    hasMedia || (gate === "SIGN_IN" && post.sensitive) ? (
      <SensitiveGate
        key={post.id}
        gate={gate}
        previewUri={mediaUrl(post.images[0]?.url ?? post.video?.posterUrl)}
        aspectRatio={post.video?.width && post.video.height ? post.video.width / post.video.height : post.video ? 16 / 9 : 4 / 3}
      >
        {post.images.length > 0 ? <PostImageGrid images={post.images} /> : null}
        {post.video ? (
          <VideoPlayer
            videoUrl={post.video.url}
            posterUrl={post.video.posterUrl}
            aspectRatio={post.video.width && post.video.height ? post.video.width / post.video.height : undefined}
            title={t("mobile.feed.videoFrom", "Video from {name}", { name })}
            color={gold}
            paused={!visible}
          />
        ) : null}
      </SensitiveGate>
    ) : null;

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
          <AppText variant="label" style={{ color: gold }}>
            {expanded ? t("mobile.feed.showLess", "Show less") : t("mobile.feed.readMore", "Read more")}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  ) : null;

  const iconColor = scheme === "dark" ? "#b9b5d6" : colors.textMuted;
  const trailing = (
    <>
      <CardIcon icon="ios-share" label={t("mobile.feed.sharePost", "Share post")} onPress={share} color={iconColor} />
      <CardIcon
        icon={save.on ? "bookmark" : "bookmark-border"}
        label={save.on ? t("mobile.feed.savedRemoveA11y", "Saved. Remove from Saved") : t("mobile.feed.save", "Save")}
        selected={save.on}
        disabled={save.pending}
        onPress={() => void save.toggle()}
        color={save.on ? gold : iconColor}
      />
    </>
  );

  return (
    <View
      style={{
        ...card,
        ...(post.isFeatured ? { borderColor: alpha(statusColors.gold, "66") } : null),
        padding: spacing.lg,
        gap: spacing.md,
        opacity: deleting ? 0.5 : 1,
      }}
    >
      {/* header */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Pressable
          onPress={openAuthor}
          disabled={!canOpenAuthor}
          accessibilityRole={canOpenAuthor ? "link" : "text"}
          accessibilityLabel={canOpenAuthor ? t("mobile.feed.authorOpenProfileA11y", "{name}. Open profile", { name }) : name}
          style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 44 }}
        >
          <Avatar uri={anonymous ? null : post.authorAvatar} name={anonymous ? null : post.authorName} anonymous={anonymous} size={38} />
          <View style={{ flex: 1, gap: 1 }}>
            <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "600" }}>{name}</AppText>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm, rowGap: spacing.xxs }}>
              <AppText variant="caption" tone="muted">
                {meta}
              </AppText>
              {post.isFeatured ? <StatusPill label={t("mobile.feed.featured", "Featured")} color={statusColors.gold} /> : null}
              <SensitiveBadge sensitive={post.sensitive} />
            </View>
          </View>
        </Pressable>
        {showFollow && post.authorId ? <FollowButton userId={post.authorId} name={name} following={!!isFollowing} tone="card" onChange={setFollowedHere} /> : null}
        {!controlled ? (
          <Pressable
            onPress={() => setOwnMenu(true)}
            accessibilityRole="button"
            accessibilityLabel={t("mobile.feed.postMoreOptions", "More options for this post")}
            hitSlop={hitSlopFor(28)}
            style={({ pressed }) => ({ width: 28, height: 36, marginRight: -spacing.xs, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
          >
            {deleting ? <ActivityIndicator color={gold} /> : <Icon name="more-horiz" size={20} color={iconColor} />}
          </Pressable>
        ) : deleting ? (
          <ActivityIndicator color={gold} />
        ) : null}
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
        <View style={{ flexDirection: "row" }}>
          <Button
            variant="tonal"
            size="sm"
            icon={tr.pending ? undefined : "translate"}
            loading={tr.pending}
            loadingTitle={t("mobile.feed.translating", "Translating…")}
            title={tr.showing ? t("mobile.feed.showOriginal", "Show original") : t("mobile.feed.translate", "Translate")}
            accessibilityLabel={
              tr.showing
                ? t("mobile.feed.translatedShowOriginalA11y", "Translated to {language}. Show original", { language: tr.localeName })
                : t("mobile.feed.translateTo", "Translate to {language}", { language: tr.localeName })
            }
            onPress={() => void tr.toggle()}
          />
        </View>
      ) : null}

      {/* media */}
      {mediaBlock}
      {link ? <LinkPreviewCard url={link} color={gold} /> : null}
      {repost ? <QuotedPost id={repost.id} /> : null}

      {/* reactions, comments, share, save */}
      <ReactionPills reaction={reaction.reaction} count={reaction.count} onReact={(r) => void reaction.react(r)} all={full} trailing={trailing}>
        {full ? null : (
          <TextPill
            label={t("mobile.feed.comments", "Comments")}
            count={post.commentCount}
            onPress={onComments ?? open}
            accessibilityLabel={t.plural("mobile.feed.commentsA11y", post.commentCount, { one: "{count} comment. Open comments", other: "{count} comments. Open comments" })}
          />
        )}
      </ReactionPills>

      <ActionSheet
        visible={menu}
        title={t("mobile.feed.menuPost", "Post")}
        onClose={closeMenu}
        actions={
          post.isOwn
            ? [
                { label: t("mobile.feed.sharePost", "Share post"), icon: "ios-share", onPress: share },
                { label: t("mobile.feed.editPost", "Edit post"), hint: t("mobile.feed.editPostHint", "Change the text — photos and video stay"), icon: "edit", onPress: () => setEditing(true) },
                ...warningAction,
                { label: t("mobile.feed.deletePost", "Delete post"), hint: t("mobile.feed.deletePostHint", "Removes it for everyone"), icon: "delete-outline", destructive: true, onPress: () => void remove() },
              ]
            : [
                ...(full ? [] : [{ label: t("mobile.feed.openPost", "Open post"), icon: "open-in-new" as const, onPress: open }]),
                { label: t("mobile.feed.sharePost", "Share post"), icon: "ios-share" as const, onPress: share },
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
