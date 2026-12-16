import { memo, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
// Direct path (not the feed barrel): the feed barrel imports this module back.
import { useTranslation } from "@/features/feed/hooks/use-feed";
import { ReportSheet } from "@/features/feed/components/ReportSheet";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { mediaUrl } from "@/lib/utils/media";
import { timeAgo } from "@/lib/utils/time-ago";
import { alpha, useTheme } from "@/theme";
import { AppText, Avatar, Button, Checkbox, ErrorView, GroupHeading, Icon, LoadingView, RichText, TextField, toast } from "@/ui";
import type { Content as C, Feed as F } from "@/types/api-types";
import { useOptimisticReaction, type ReactionState } from "../hooks";
import { ReactionButton } from "./Reactions";

/** The shape both article and clip comments are mapped to. */
export interface ThreadComment {
  id: string;
  parentId: string | null;
  authorName: string;
  authorAvatar: string | null;
  body: string;
  isAnonymous: boolean;
  likeCount: number;
  myReaction: C.ContentReactionType | null;
  isOwn: boolean;
  createdAt: string;
}

export interface CommentThreadProps {
  comments: ThreadComment[] | undefined;
  isPending: boolean;
  error: unknown;
  onRetry: () => void;
  onPost: (body: string, isAnonymous: boolean, parentId: string | null) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onReact: (id: string, type: C.ContentReactionType) => Promise<ReactionState>;
  color: string;
  /** Max characters (articles and clips allow 4000). */
  max?: number;
  /**
   * Translate-content kind for the comment bodies (POST /api/user/translate-content).
   * Omit to hide the Translate toggle.
   */
  translateKind?: "articleComment" | "clipComment" | "gratitudeComment";
  /**
   * Report someone else's comment (POST …/comments/[id]/report). When set,
   * comments that aren't yours get a "Report" action opening the ReportSheet.
   */
  onReport?: (commentId: string, b: F.FeedReportRequest) => Promise<F.FeedReportResponse>;
  /** Start "Post anonymously" ticked: the viewer is commenting under their own anonymous post. */
  defaultAnonymous?: boolean;
  /** false hides the composer and the Reply buttons (e.g. a member barred from the Confession Wall). Default true. */
  canComment?: boolean;
}

/** Comment text (**bold**, *italic*, ~~strike~~) with an optional Translate / Show original toggle. */
function TranslatableBody({ id, body, kind, color }: { id: string; body: string; kind: NonNullable<CommentThreadProps["translateKind"]>; color: string }) {
  const { spacing } = useTheme();
  const t = useT();
  const ref = useMemo(() => ({ kind, id, field: "body" }), [kind, id]);
  const tr = useTranslation(ref);
  return (
    <>
      <RichText text={tr.text ?? body} selectable />
      {tr.available ? (
        <Pressable
          onPress={() => void tr.toggle()}
          disabled={tr.pending}
          accessibilityRole="button"
          accessibilityState={{ busy: tr.pending }}
          accessibilityLabel={
            tr.showing
              ? t("mobile.content.translatedShowOriginalA11y", "Translated to {language}. Show original", { language: tr.localeName })
              : t("mobile.content.translateToA11y", "Translate this comment to {language}", { language: tr.localeName })
          }
          style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, minHeight: 44, alignSelf: "flex-start", marginBottom: -spacing.sm }}
        >
          {tr.pending ? <ActivityIndicator size="small" color={color} /> : <Icon name="translate" size={14} color={color} />}
          <AppText variant="caption" style={{ color, fontWeight: "600" }}>
            {tr.pending
              ? t("mobile.content.translating", "Translating…")
              : tr.showing
                ? t("mobile.content.translatedShowOriginal", "Translated to {language} · Show original", { language: tr.localeName })
                : t("mobile.content.translate", "Translate")}
          </AppText>
        </Pressable>
      ) : null}
    </>
  );
}

function Composer({ onPost, color, max, parentId, onDone, autoFocus, replyingTo, defaultAnonymous = false }: { onPost: CommentThreadProps["onPost"]; color: string; max: number; parentId: string | null; onDone?: () => void; autoFocus?: boolean; replyingTo?: string; defaultAnonymous?: boolean }) {
  const { spacing, radius } = useTheme();
  const t = useT();
  const [body, setBody] = useState("");
  const [anon, setAnon] = useState(defaultAnonymous);
  const [busy, setBusy] = useState(false);
  const trimmed = body.trim();

  const send = async () => {
    if (!trimmed || busy) return;
    setBusy(true);
    try {
      await onPost(trimmed, anon, parentId);
      setBody("");
      setAnon(defaultAnonymous);
      onDone?.();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: spacing.sm }}>
      {replyingTo ? (
        <View style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: spacing.xs, paddingLeft: spacing.sm, borderRadius: radius.pill, backgroundColor: alpha(color, "1A") }}>
          <Icon name="reply" size={14} color={color} />
          <AppText variant="caption" style={{ color, fontWeight: "700" }}>
            {t("mobile.content.replyingTo", "Replying to {name}", { name: replyingTo })}
          </AppText>
          {onDone ? (
            <Pressable
              onPress={onDone}
              accessibilityRole="button"
              accessibilityLabel={t("mobile.content.cancelReplyA11y", "Cancel the reply to {name}", { name: replyingTo })}
              style={{ width: 44, height: 32, alignItems: "center", justifyContent: "center" }}
              hitSlop={6}
            >
              <Icon name="close" size={16} color={color} />
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <TextField
        label={parentId ? t("mobile.content.yourReply", "Your reply") : t("mobile.content.addKindComment", "Add a kind comment")}
        value={body}
        onChangeText={(v) => setBody(v.slice(0, max))}
        multiline
        autoFocus={autoFocus}
        placeholder={parentId ? t("mobile.content.replyPlaceholder", "Write a reply…") : t("mobile.content.commentPlaceholder", "Share a thought…")}
        hint={`${t.number(trimmed.length)}/${t.number(max)}`}
      />
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
        <View style={{ flex: 1, minWidth: 160 }}>
          <Checkbox checked={anon} onChange={setAnon} label={t("mobile.content.postAnonymously", "Post anonymously")} />
        </View>
        {onDone ? <Button title={t("mobile.common.cancel", "Cancel")} variant="ghost" size="sm" onPress={onDone} /> : null}
        <Button title={parentId ? t("mobile.content.reply", "Reply") : t("mobile.content.post", "Post")} icon="send" size="sm" loading={busy} disabled={!trimmed} onPress={() => void send()} />
      </View>
    </View>
  );
}

const CommentRow = memo(function CommentRow({ c, reply, props, onReply, onReport }: { c: ThreadComment; reply: boolean; props: CommentThreadProps; onReply?: () => void; onReport?: (id: string) => void }) {
  const { colors, spacing, gold } = useTheme();
  const t = useT();
  const r = useOptimisticReaction({ reaction: c.myReaction, count: c.likeCount }, (type) => props.onReact(c.id, type));
  const name = c.isAnonymous ? t("mobile.content.anonymousMember", "Anonymous member") : c.authorName;

  const remove = async () => {
    if (
      !(await confirmAction({
        title: t("mobile.content.deleteCommentConfirmTitle", "Delete this comment?"),
        message: t("mobile.content.deleteCommentConfirmMessage", "Replies to it are removed too."),
        confirmText: t("mobile.content.delete", "Delete"),
        destructive: true,
      }))
    )
      return;
    try {
      await props.onDelete(c.id);
      toast(t("mobile.content.commentDeleted", "Comment deleted."), "success");
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  return (
    <View style={{ flexDirection: "row", gap: spacing.md, marginLeft: reply ? spacing.xxl : 0 }}>
      <Avatar uri={c.isAnonymous ? undefined : mediaUrl(c.authorAvatar)} name={name} size={reply ? 30 : 38} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText style={{ fontSize: 14, lineHeight: 19, fontWeight: "600" }}>
          {name}
          <AppText variant="caption" tone="subtle">
            {"  "}
            {timeAgo(c.createdAt)}
          </AppText>
          {c.isOwn ? (
            <AppText variant="caption" style={{ color: gold }}>
              {" · " + t("mobile.content.you", "you")}
            </AppText>
          ) : null}
        </AppText>
        {props.translateKind ? <TranslatableBody id={c.id} body={c.body} kind={props.translateKind} color={gold} /> : <RichText text={c.body} selectable />}
        <View style={{ flexDirection: "row", alignItems: "center", columnGap: spacing.xs, rowGap: spacing.xs, flexWrap: "wrap", marginTop: spacing.xs }}>
          <ReactionButton reaction={r.reaction} count={r.count} onReact={(type) => void r.react(type)} color={gold} compact />
          {onReply ? (
            <Button
              title={t("mobile.content.reply", "Reply")}
              icon="reply"
              variant="ghost"
              size="sm"
              textColor={colors.textMuted}
              onPress={onReply}
              accessibilityLabel={t("mobile.content.replyToA11y", "Reply to {name}", { name })}
            />
          ) : null}
          {c.isOwn ? (
            <Button
              title={t("mobile.content.delete", "Delete")}
              icon="delete-outline"
              variant="ghost"
              size="sm"
              color={colors.danger}
              onPress={() => void remove()}
              accessibilityLabel={t("mobile.content.deleteYourCommentA11y", "Delete your comment")}
            />
          ) : onReport ? (
            <Button
              title={t("mobile.content.report", "Report")}
              icon="outlined-flag"
              variant="ghost"
              size="sm"
              textColor={colors.textMuted}
              onPress={() => onReport(c.id)}
              accessibilityLabel={t("mobile.content.reportCommentA11y", "Report {name}'s comment", { name })}
              accessibilityHint={t("mobile.content.reportCommentHint", "Private — the author isn't told who reported")}
            />
          ) : null}
        </View>
      </View>
    </View>
  );
});

/** Comments with one level of replies, a composer, react / reply / delete-own / report others'. */
export function CommentThread(props: CommentThreadProps) {
  const { spacing, gold } = useTheme();
  const t = useT();
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);
  const onReport = props.onReport ? setReporting : undefined;
  const canComment = props.canComment !== false;
  const max = props.max ?? 4000;
  const all = props.comments ?? [];
  const roots = all.filter((c) => !c.parentId || !all.some((x) => x.id === c.parentId));
  const repliesOf = (id: string) => all.filter((c) => c.parentId === id);

  return (
    <View style={{ gap: spacing.lg }}>
      <GroupHeading label={t("mobile.content.comments", "Comments")} count={all.length} />
      {props.isPending ? (
        <LoadingView />
      ) : props.error ? (
        <ErrorView error={props.error} onRetry={props.onRetry} />
      ) : roots.length === 0 ? (
        <AppText tone="muted" style={{ marginTop: -spacing.sm }}>
          {t("mobile.content.noCommentsLine", "No comments yet. Be the first to say something kind.")}
        </AppText>
      ) : (
        roots.map((c) => (
          <View key={c.id} style={{ gap: spacing.md }}>
            <CommentRow c={c} reply={false} props={props} onReply={canComment ? () => setReplyTo(replyTo === c.id ? null : c.id) : undefined} onReport={onReport} />
            {repliesOf(c.id).map((r) => (
              <CommentRow key={r.id} c={r} reply props={props} onReport={onReport} />
            ))}
            {canComment && replyTo === c.id ? (
              <View style={{ marginLeft: spacing.xl }}>
                <Composer
                  defaultAnonymous={props.defaultAnonymous}
                  onPost={props.onPost}
                  color={gold}
                  max={max}
                  parentId={c.id}
                  onDone={() => setReplyTo(null)}
                  autoFocus
                  replyingTo={c.isAnonymous ? t("mobile.content.anonymousMember", "Anonymous member") : c.authorName}
                />
              </View>
            ) : null}
          </View>
        ))
      )}
      {canComment ? <Composer onPost={props.onPost} color={gold} max={max} parentId={null} defaultAnonymous={props.defaultAnonymous} /> : null}
      {props.onReport ? (
        <ReportSheet
          visible={reporting !== null}
          title={t("mobile.feed.reportThisComment", "Report this comment")}
          onClose={() => setReporting(null)}
          onSubmit={(b) => {
            const report = props.onReport;
            if (!report || !reporting) return Promise.reject(new Error(t("mobile.content.reportUnavailable", "This comment can't be reported right now.")));
            return report(reporting, b);
          }}
        />
      ) : null}
    </View>
  );
}
