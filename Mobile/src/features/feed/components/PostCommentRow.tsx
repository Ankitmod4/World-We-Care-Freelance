/**
 * One post comment (feed.md → Post comments / React / Edit / Delete / Report comment).
 * Anonymous comments never show the real name, photo or a profile link.
 */
import { memo, useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { router } from "expo-router";
import { ReactionButton, useOptimisticReaction, type ReactionState } from "@/features/content";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { hitSlopFor, useArea, useTheme } from "@/theme";
import { AppText, Avatar, Icon, RichText } from "@/ui";
import type { Content as C, Feed } from "@/types/api-types";
import { feedApi } from "../api/feed-api";
import { useTranslation } from "../hooks/use-feed";
import { ActionSheet } from "./ActionSheet";
import { EditTextSheet } from "./EditTextSheet";

/** Same limit as the server (comments.ts COMMENT_BODY_MAX). */
const COMMENT_BODY_MAX = 2000;
import { ReportSheet } from "./ReportSheet";

export interface PostCommentRowProps {
  comment: Feed.FeedComment;
  /** Optimistic comments (not on the server yet) have no actions. */
  pending?: boolean;
  onDelete: (c: Feed.FeedComment) => void;
  /** Save an edit of your own comment; throw to keep the editor open. */
  onEdit: (c: Feed.FeedComment, body: string) => Promise<void>;
  /** After the server answers a reaction, so the cache can be updated. */
  onReacted: (id: string, r: Feed.FeedCommentReactionResponse) => void;
}

export const PostCommentRow = memo(function PostCommentRow({ comment, pending, onDelete, onEdit, onReacted }: PostCommentRowProps) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("feed");
  const t = useT();
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [editing, setEditing] = useState(false);
  const anonymous = comment.isAnonymous;
  const name = anonymous ? t("mobile.feed.anonymousMember", "Anonymous member") : comment.authorName;
  const canOpen = !anonymous && !!comment.authorId;

  const send = useCallback(
    async (type: C.ContentReactionType): Promise<ReactionState> => {
      const r = await feedApi.reactComment(comment.id, type);
      onReacted(comment.id, r);
      return { reaction: r.myReaction, count: r.likeCount };
    },
    [comment.id, onReacted],
  );
  const reaction = useOptimisticReaction({ reaction: comment.myReaction, count: comment.likeCount }, send);

  const ref = useMemo(() => ({ kind: "comment" as const, id: comment.id, field: "body" }), [comment.id]);
  const tr = useTranslation(ref);

  return (
    <View style={{ flexDirection: "row", gap: spacing.md, opacity: pending ? 0.6 : 1 }}>
      <Pressable
        onPress={() => canOpen && router.push(comment.isOwn ? "/profile" : `/u/${comment.authorId}`)}
        disabled={!canOpen}
        accessibilityRole={canOpen ? "link" : "image"}
        accessibilityLabel={canOpen ? t("mobile.feed.authorOpenProfileA11y", "{name}. Open profile", { name }) : name}
        style={{ width: 44, minHeight: 44, alignItems: "center" }}
      >
        <Avatar uri={anonymous ? null : comment.authorAvatar} name={anonymous ? null : comment.authorName} anonymous={anonymous} size={36} color={a.color} />
      </Pressable>
      <View style={{ flex: 1, gap: spacing.xs }}>
        <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, borderTopLeftRadius: radius.sm, padding: spacing.md, gap: spacing.xs }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <AppText variant="label" style={{ flexShrink: 1 }}>
              {name}
            </AppText>
            <AppText variant="caption" tone="muted">
              {pending
                ? t("mobile.feed.sending", "Sending…")
                : comment.isEdited
                  ? t("mobile.feed.timeEdited", "{time} · edited", { time: timeAgo(comment.createdAt) })
                  : timeAgo(comment.createdAt)}
            </AppText>
          </View>
          <RichText text={tr.text ?? comment.body} selectable />
        </View>
        {!pending ? (
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, flexWrap: "wrap" }}>
            <ReactionButton compact reaction={reaction.reaction} count={reaction.count} onReact={(r) => void reaction.react(r)} color={a.color} />
            {tr.available ? (
              <Pressable
                onPress={() => void tr.toggle()}
                disabled={tr.pending}
                accessibilityRole="button"
                accessibilityLabel={
                  tr.showing
                    ? t("mobile.feed.translatedShowOriginalA11y", "Translated to {language}. Show original", { language: tr.localeName })
                    : t("mobile.feed.translateTo", "Translate to {language}", { language: tr.localeName })
                }
                hitSlop={{ top: hitSlopFor(32), bottom: hitSlopFor(32), left: spacing.xxs, right: spacing.xxs }}
                style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, minHeight: 32, paddingHorizontal: spacing.xs }}
              >
                {tr.pending ? <ActivityIndicator size="small" color={a.color} /> : <Icon name="translate" size={14} color={a.text} />}
                <AppText variant="caption" style={{ color: a.text, fontWeight: "600" }}>
                  {tr.pending
                    ? t("mobile.feed.translating", "Translating…")
                    : tr.showing
                      ? t("mobile.feed.translatedShowOriginal", "Translated to {language} · Show original", { language: tr.localeName })
                      : t("mobile.feed.translate", "Translate")}
                </AppText>
              </Pressable>
            ) : null}
            <View style={{ flex: 1 }} />
            <Pressable
              onPress={() => setMenu(true)}
              accessibilityRole="button"
              accessibilityLabel={t("mobile.feed.commentMoreOptions", "More options for this comment")}
              hitSlop={6}
              style={{ width: 44, height: 32, alignItems: "center", justifyContent: "center" }}
            >
              <Icon name="more-horiz" size={20} color={colors.textMuted} />
            </Pressable>
          </View>
        ) : null}
      </View>
      <ActionSheet
        visible={menu}
        title={t("mobile.feed.menuComment", "Comment")}
        onClose={() => setMenu(false)}
        actions={
          comment.isOwn
            ? [
                { label: t("mobile.feed.editComment", "Edit comment"), icon: "edit", onPress: () => setEditing(true) },
                { label: t("mobile.feed.deleteComment", "Delete comment"), icon: "delete-outline", destructive: true, onPress: () => onDelete(comment) },
              ]
            : [{ label: t("mobile.feed.reportComment", "Report comment"), hint: t("mobile.feed.reportPrivateHint", "Private — the author isn't told who reported"), icon: "flag", destructive: true, onPress: () => setReporting(true) }]
        }
      />
      {comment.isOwn ? (
        <EditTextSheet visible={editing} what="comment" initial={comment.body} max={COMMENT_BODY_MAX} onClose={() => setEditing(false)} onSave={(b) => onEdit(comment, b)} />
      ) : null}
      {!comment.isOwn ? <ReportSheet visible={reporting} title={t("mobile.feed.reportThisComment", "Report this comment")} onClose={() => setReporting(false)} onSubmit={(b) => feedApi.reportComment(comment.id, b)} /> : null}
    </View>
  );
});
