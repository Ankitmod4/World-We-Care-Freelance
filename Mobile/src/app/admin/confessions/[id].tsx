/**
 * One confession, for moderators (confessions.moderate): the words and
 * media, decisions, reports, comments (removed ones included), the author
 * look-up and the history.
 *
 * WHO WROTE IT. An anonymous author is never sent here. "Reveal author"
 * works only once the post has been reported (`canReveal`), needs a reason
 * of at least 10 characters, and the look-up is written into the history
 * every moderator sees. Blocking works without revealing.
 */
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  adminKey,
  CONFESSION_STATUS,
  confessionsAdmin,
  HELD_REASON,
  HISTORY_ACTION,
  humanize,
  REPORT_TARGET,
  REPORT_TARGET_STATE,
  statusColor,
  useAdminCan,
  useAdminMutation,
  useAdminQuery,
} from "@/features/admin";
import { VideoPlayer } from "@/features/content";
import { isApiError } from "@/lib/api";
import { useT, type TFunction } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useStatusColors, useTheme } from "@/theme";
import { AppText, Button, type ButtonProps, Card, ErrorView, Icon, LoadingView, Page, promptText, StatusPill, toast } from "@/ui";
import type { Confessions as C } from "@/types/api-types";

const REASON_MIN = 5;
const REVEAL_MIN = 10;
const MAX_TEXT = 2000;

type Revealed = C.RevealResponse["author"];
type ReportOutcome = "takeDown" | "resolve" | "dismiss";

interface AskOptions {
  title: string;
  message: string;
  confirmText: string;
  /** 0 = optional. */
  min: number;
  tooShort?: string;
  destructive?: boolean;
  placeholder?: string;
}

/** promptText that insists on `min` characters; null when cancelled, "" when optional and left empty. */
async function askReason(o: AskOptions): Promise<string | null> {
  let initial = "";
  for (;;) {
    const text = await promptText({
      title: o.title,
      message: o.message,
      confirmText: o.confirmText,
      required: o.min > 0,
      destructive: o.destructive,
      placeholder: o.placeholder,
      multiline: true,
      maxLength: MAX_TEXT,
      initial,
    });
    if (text === null) return null;
    const v = text.trim();
    if (o.min > 0 && v.length < o.min) {
      if (o.tooShort) toast(o.tooShort, "error");
      initial = text;
      continue;
    }
    return v;
  }
}

/** Replies under the comment they answer, oldest first. */
function threaded(comments: C.AdminComment[]): { c: C.AdminComment; depth: number }[] {
  const ids = new Set(comments.map((c) => c.id));
  const kids = new Map<string, C.AdminComment[]>();
  for (const c of comments) {
    if (c.parentId && ids.has(c.parentId)) kids.set(c.parentId, [...(kids.get(c.parentId) ?? []), c]);
  }
  const out: { c: C.AdminComment; depth: number }[] = [];
  const walk = (c: C.AdminComment, depth: number) => {
    out.push({ c, depth });
    for (const k of kids.get(c.id) ?? []) walk(k, Math.min(depth + 1, 3));
  };
  for (const c of comments) if (!c.parentId || !ids.has(c.parentId)) walk(c, 0);
  return out;
}

/** The result of a reveal: who wrote it, with their member page when the admin may open it. */
function RevealedCard({ who, canSeeMember, t }: { who: Revealed; canSeeMember: boolean; t: TFunction }) {
  const { colors, spacing, radius } = useTheme();
  const state = who.banned
    ? { label: t("mobile.admin.userState.banned", "Banned"), color: statusColors.danger }
    : !who.isActive
      ? { label: t("mobile.admin.userState.deactivated", "Deactivated"), color: statusColors.neutral }
      : { label: t("mobile.admin.userState.active", "Active"), color: statusColors.success };
  return (
    <Pressable
      onPress={canSeeMember ? () => router.push({ pathname: "/admin/users/[id]", params: { id: who.id } }) : undefined}
      disabled={!canSeeMember}
      accessibilityRole={canSeeMember ? "button" : undefined}
      accessibilityLabel={`${who.displayName}, ${who.email}, ${state.label}`}
      accessibilityHint={canSeeMember ? t("mobile.admin.confess.openMemberHint", "Opens the member's account") : undefined}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        padding: spacing.md,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: statusColors.warning,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon name="privacy-tip" size={22} color={colors.textMuted} />
      <View style={{ flex: 1, gap: spacing.xxs }}>
        <AppText style={{ fontWeight: "700" }} selectable>
          {who.displayName}
        </AppText>
        <AppText variant="caption" tone="muted" selectable>
          {who.email}
        </AppText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
          <StatusPill label={state.label} color={state.color} />
          <AppText variant="caption" tone="muted">
            {t("mobile.admin.confess.joined", "Joined {date}", { date: t.date(who.joinedAt) })}
          </AppText>
        </View>
        <AppText variant="caption" tone="muted">
          {t("mobile.admin.confess.revealedNote", "Your look-up is in this confession's history. Don't share who wrote it.")}
        </AppText>
      </View>
      {canSeeMember ? <Icon name="chevron-right" size={20} color={colors.textSubtle} /> : null}
    </Pressable>
  );
}

export default function AdminConfessionDetail() {
  const { colors, spacing, radius } = useTheme();
  const sc = useStatusColors();
  const t = useT();
  const a = useArea("admin");
  const canSeeMember = useAdminCan("members");
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const key = adminKey("confession", id);
  const q = useAdminQuery(key, () => confessionsAdmin.get(id));
  const qc = useQueryClient();
  /** Reveal results, by "CONFESSION:id" / "COMMENT:id". Kept on this screen only. */
  const [revealed, setRevealed] = useState<Record<string, Revealed>>({});

  const lists = [["admin", "confessions"], ["admin", "confession-reports"], ["admin", "dashboard"]];
  // Someone else may have acted first: show where it stands now.
  const refetchOnConflict = (e: unknown) => {
    if (isApiError(e) && (e.status === 400 || e.status === 409)) void q.refetch();
    throw e;
  };

  const decide = useAdminMutation((b: C.DecisionRequest) => confessionsAdmin.decide(id, b).catch(refetchOnConflict), {
    success: (r) => t("mobile.admin.confess.decided", "Saved. It's now: {status}", { status: t.msg(CONFESSION_STATUS[r.item.status].label) }),
    invalidate: lists,
    onSuccess: (r) => qc.setQueryData(key, r),
  });
  const moderateComment = useAdminMutation(
    ({ commentId, b }: { commentId: string; b: C.CommentActionRequest }) => confessionsAdmin.comment(commentId, b).catch(refetchOnConflict),
    {
      success: t("mobile.admin.confess.commentSaved", "Comment updated"),
      invalidate: lists,
      onSuccess: (r) => qc.setQueryData(key, r),
    },
  );
  const closeReport = useAdminMutation(
    ({ reportId, b }: { reportId: string; b: C.CloseReportRequest }) => confessionsAdmin.closeReport(reportId, b).catch(refetchOnConflict),
    {
      success: (r) =>
        r.takenDown
          ? t("mobile.admin.confess.takenDownToast", "Taken down, and the report is resolved")
          : r.status === "DISMISSED"
            ? t("mobile.admin.confess.dismissedToast", "Report dismissed")
            : t("mobile.admin.confess.resolvedToast", "Report resolved"),
      invalidate: [...lists, key],
    },
  );
  // The look-up is now in the history: reload it.
  const reveal = useAdminMutation((b: C.RevealRequest) => confessionsAdmin.reveal(b), { invalidate: [key] });
  const block = useAdminMutation((b: C.BlockRequest) => confessionsAdmin.block(b), {
    success: (r) => (r.blocked ? t("mobile.admin.confess.blockedToast", "Blocked from the Confession Wall") : t("mobile.admin.confess.unblockedToast", "Allowed back on the Confession Wall")),
    invalidate: [key],
  });

  if (q.isPending) return <LoadingView />;
  const d = q.data;
  if (!d) return <ErrorView error={q.error} onRetry={() => q.refetch()} />;
  const { item } = d;
  const st = CONFESSION_STATUS[item.status];
  const anon = t("mobile.admin.confess.anonymous", "Anonymous");
  const author = item.isAnonymous ? anon : (item.author?.name ?? t("mobile.admin.confess.deletedAccount", "Deleted account"));
  const busy = decide.isPending;
  const history = d.history;
  const comments = threaded(d.comments);
  const openReports = d.reports.filter((r) => r.status === "OPEN");
  const closedReports = d.reports.filter((r) => r.status !== "OPEN");
  const authorRevealed = revealed[`CONFESSION:${item.id}`];

  /* ── actions ── */

  const runDecision = async (decision: C.Decision) => {
    if (decision === "approve") {
      decide.mutate({ decision });
      return;
    }
    const text =
      decision === "remove"
        ? await askReason({
            title: t("mobile.admin.confess.removeTitle", "Take this confession down?"),
            message: t("mobile.admin.confess.removeMessage", "The author is told, with this reason. Its open reports are closed too."),
            confirmText: t("mobile.admin.confess.remove", "Take down"),
            min: REASON_MIN,
            tooShort: t("mobile.admin.confess.reasonTooShort", "Write at least {min} characters. The author reads this.", { min: t.number(REASON_MIN) }),
            destructive: true,
          })
        : decision === "reject"
          ? await askReason({
              title: t("mobile.admin.confess.rejectTitle", "Don't publish this confession?"),
              message: t("mobile.admin.confess.rejectMessage", "The author is told. Add a reason they'll read (optional)."),
              confirmText: t("mobile.admin.confess.reject", "Don't publish"),
              min: 0,
              destructive: true,
            })
          : await askReason({
              title: t("mobile.admin.confess.restoreTitle", "Put it back on the wall?"),
              message: t("mobile.admin.confess.restoreMessage", "The author is told it's back. A note for the history (optional)."),
              confirmText: t("mobile.admin.confess.restore", "Restore"),
              min: 0,
            });
    if (text === null) return;
    decide.mutate({ decision, ...(text ? { reason: text } : {}) });
  };

  const decisionButton = (decision: C.Decision) => {
    const look: Pick<ButtonProps, "icon" | "variant" | "color" | "title"> =
      decision === "approve"
        ? { icon: "check", color: statusColors.success, title: t("mobile.admin.confess.approve", "Approve") }
        : decision === "restore"
          ? { icon: "restore", color: statusColors.success, title: t("mobile.admin.confess.restore", "Restore") }
          : decision === "reject"
            ? { icon: "close", variant: "danger", title: t("mobile.admin.confess.reject", "Don't publish") }
            : { icon: "remove-circle-outline", variant: "danger", title: t("mobile.admin.confess.remove", "Take down") };
    return <Button key={decision} size="sm" {...look} disabled={busy} loading={busy && decide.variables?.decision === decision} onPress={() => void runDecision(decision)} />;
  };

  const askReveal = async (targetType: C.ReportTarget, targetId: string) => {
    const reason = await askRevealReason(t);
    if (reason === null) return;
    reveal.mutate(
      { targetType, targetId, reason },
      { onSuccess: (r) => setRevealed((m) => ({ ...m, [`${targetType}:${targetId}`]: r.author })) },
    );
  };

  const toggleBlock = async () => {
    const blocking = !d.authorBlocked;
    const reason = blocking
      ? await askReason({
          title: t("mobile.admin.confess.blockTitle", "Block the author from the wall?"),
          message: t("mobile.admin.confess.blockMessage", "They won't be able to post or comment on the Confession Wall. They're told, with this reason. You won't see who they are."),
          confirmText: t("mobile.admin.confess.block", "Block"),
          min: REASON_MIN,
          tooShort: t("mobile.admin.confess.reasonTooShort", "Write at least {min} characters. The author reads this.", { min: t.number(REASON_MIN) }),
          destructive: true,
        })
      : await askReason({
          title: t("mobile.admin.confess.unblockTitle", "Let the author back on the wall?"),
          message: t("mobile.admin.confess.unblockMessage", "They can post and comment again. A note for the history (optional)."),
          confirmText: t("mobile.admin.confess.unblock", "Allow back"),
          min: 0,
        });
    if (reason === null) return;
    block.mutate({ targetType: "CONFESSION", targetId: item.id, blocked: blocking, ...(reason ? { reason } : {}) });
  };

  const commentAction = async (c: C.AdminComment) => {
    if (c.removedAt) {
      const note = await askReason({
        title: t("mobile.admin.confess.commentRestoreTitle", "Put this comment back?"),
        message: t("mobile.admin.confess.commentRestoreMessage", "A note for the history (optional)."),
        confirmText: t("mobile.admin.confess.restore", "Restore"),
        min: 0,
      });
      if (note === null) return;
      moderateComment.mutate({ commentId: c.id, b: { action: "restore", ...(note ? { reason: note } : {}) } });
      return;
    }
    const reason = await askReason({
      title: t("mobile.admin.confess.commentRemoveTitle", "Remove this comment?"),
      message: t("mobile.admin.confess.commentRemoveMessage", "Its replies stay. Its open reports are closed too."),
      confirmText: t("mobile.admin.confess.commentRemove", "Remove"),
      min: REASON_MIN,
      tooShort: t("mobile.admin.confess.commentReasonTooShort", "Write at least {min} characters.", { min: t.number(REASON_MIN) }),
      destructive: true,
    });
    if (reason === null) return;
    moderateComment.mutate({ commentId: c.id, b: { action: "remove", reason } });
  };

  const reportAction = async (r: C.Report, outcome: ReportOutcome) => {
    const note = await askReason({
      title:
        outcome === "takeDown"
          ? r.targetType === "COMMENT"
            ? t("mobile.admin.confess.reportTakeDownCommentTitle", "Remove the comment and resolve?")
            : t("mobile.admin.confess.reportTakeDownTitle", "Take it down and resolve?")
          : outcome === "resolve"
            ? t("mobile.admin.confess.reportResolveTitle", "Resolve and leave it up?")
            : t("mobile.admin.confess.reportDismissTitle", "Dismiss this report?"),
      message:
        outcome === "takeDown"
          ? t("mobile.admin.confess.reportTakeDownMessage", "This note becomes the reason for taking it down (optional). Every other open report on it closes too.")
          : t("mobile.admin.confess.reportNoteMessage", "Note for the team (optional)."),
      confirmText:
        outcome === "takeDown"
          ? t("mobile.admin.confess.reportTakeDown", "Resolve & take down")
          : outcome === "resolve"
            ? t("mobile.admin.confess.reportResolve", "Resolve")
            : t("mobile.admin.confess.reportDismiss", "Dismiss"),
      min: 0,
      destructive: outcome === "takeDown",
    });
    if (note === null) return;
    closeReport.mutate({
      reportId: r.id,
      b: { action: outcome === "dismiss" ? "dismiss" : "resolve", ...(outcome === "takeDown" ? { takeDown: true } : {}), ...(note ? { resolution: note } : {}) },
    });
  };

  /* ── pieces ── */

  const reportRow = (r: C.Report) => {
    const open = r.status === "OPEN";
    const urgent = open && r.reason === "SELF_HARM";
    const ts = REPORT_TARGET_STATE[r.targetState];
    return (
      <View key={r.id} style={{ gap: spacing.xs, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft }}>
        {urgent ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
            <Icon name="sos" size={18} color={sc.text.danger} />
            <AppText variant="label" style={{ color: sc.text.danger }}>
              {t("mobile.admin.confess.selfHarmWarning", "Possible self-harm — check on this first")}
            </AppText>
          </View>
        ) : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
          <StatusPill label={humanize(r.reason)} color={statusColors.danger} />
          <StatusPill label={t.msg(REPORT_TARGET[r.targetType])} color={a.color} />
          <StatusPill label={humanize(r.status)} color={statusColor(r.status)} />
          {open ? <StatusPill label={t.msg(ts.label)} color={ts.color} /> : null}
          <AppText variant="caption" tone="muted">
            {r.reporterName
              ? t("mobile.admin.confess.reportedBy", "{ago} · by {name}", { ago: timeAgo(r.createdAt), name: r.reporterName })
              : t("mobile.admin.confess.reportedByMember", "{ago} · by a member", { ago: timeAgo(r.createdAt) })}
          </AppText>
        </View>
        {r.targetType === "COMMENT" ? (
          <AppText variant="caption" tone="muted">
            {t("mobile.admin.confess.reportedComment", "The comment when it was reported:")}
          </AppText>
        ) : r.snapshot !== item.body ? (
          <AppText variant="caption" tone="muted">
            {t("mobile.admin.confess.reportedWords", "The words when it was reported:")}
          </AppText>
        ) : null}
        {r.targetType === "COMMENT" || r.snapshot !== item.body ? (
          <AppText selectable style={{ borderLeftWidth: 3, borderLeftColor: a.color, paddingLeft: spacing.sm }}>
            {r.snapshot}
          </AppText>
        ) : null}
        {r.notes ? <AppText tone="muted">{t("mobile.admin.confess.reporterNote", "Reporter: “{note}”", { note: r.notes })}</AppText> : null}
        {!open && (r.resolution || r.resolvedByName) ? (
          <AppText variant="caption" tone="muted">
            {r.resolution
              ? t("mobile.admin.confess.resolution", "{name}: {resolution}", { name: r.resolvedByName ?? t("mobile.admin.confess.aModerator", "A moderator"), resolution: r.resolution })
              : t("mobile.admin.confess.closedBy", "Closed by {name} {ago}", { name: r.resolvedByName ?? "", ago: r.resolvedAt ? timeAgo(r.resolvedAt) : "" })}
          </AppText>
        ) : null}
        {open ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {r.targetState === "LIVE" ? (
              <Button
                title={t("mobile.admin.confess.reportTakeDown", "Resolve & take down")}
                icon="remove-circle-outline"
                variant="danger"
                size="sm"
                disabled={closeReport.isPending}
                onPress={() => void reportAction(r, "takeDown")}
              />
            ) : null}
            <Button
              title={t("mobile.admin.confess.reportResolve", "Resolve")}
              icon="check"
              variant="tonal"
              size="sm"
              color={sc.fill.success}
              textColor={sc.text.success}
              disabled={closeReport.isPending}
              onPress={() => void reportAction(r, "resolve")}
              accessibilityLabel={t("mobile.admin.confess.reportResolveA11y", "Resolve and leave it up")}
            />
            <Button
              title={t("mobile.admin.confess.reportDismiss", "Dismiss")}
              icon="close"
              variant="ghost"
              size="sm"
              color={colors.textMuted}
              disabled={closeReport.isPending}
              onPress={() => void reportAction(r, "dismiss")}
            />
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <Page area="admin" title={t("mobile.admin.confess.detailTitle", "Confession")} subtitle={`${author} · ${timeAgo(item.createdAt)}`} back>
      <Card color={st.color} tinted>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
          <StatusPill label={t.msg(st.label)} color={st.color} />
          {item.category ? <StatusPill emoji={item.category.emoji} label={item.category.name} color={a.color} /> : null}
          {item.status === "PENDING" && item.heldReason ? <StatusPill label={t.msg(HELD_REASON[item.heldReason])} color={statusColors.warning} /> : null}
          {item.openReports > 0 ? (
            <StatusPill
              emoji="🚩"
              label={t.plural("mobile.admin.confess.openReports", item.openReports, { one: "{count} open report", other: "{count} open reports" })}
              color={statusColors.danger}
            />
          ) : null}
        </View>
        <AppText variant="caption" tone="muted">
          {[
            t("mobile.admin.confess.postedOn", "Posted {date}", { date: t.date(item.createdAt, { dateStyle: "medium", timeStyle: "short" }) }),
            item.editedAt ? t("mobile.admin.confess.editedOn", "edited {when}", { when: timeAgo(item.editedAt) }) : null,
            item.reviewedAt ? t("mobile.admin.confess.reviewedOn", "reviewed {when}", { when: timeAgo(item.reviewedAt) }) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </AppText>
        {item.status === "PENDING" && item.heldReason === "WORDS" ? (
          <AppText variant="caption" tone="muted">
            {t("mobile.admin.confess.heldWordsHint", "It contains a word on the banned list, so it waits for a moderator.")}
          </AppText>
        ) : null}
        {item.rejectionReason ? (
          <View style={{ gap: spacing.xxs }}>
            <AppText variant="caption" tone="muted">
              {t("mobile.admin.confess.reasonLabel", "Reason the author was given")}
            </AppText>
            <AppText selectable>{item.rejectionReason}</AppText>
          </View>
        ) : null}
        {d.allowedActions.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>{d.allowedActions.map(decisionButton)}</View>
        ) : null}
      </Card>

      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Icon name={item.isAnonymous ? "visibility-off" : "person-outline"} size={18} color={a.text} />
          <AppText variant="label" style={{ flex: 1 }}>
            {author}
          </AppText>
          {!item.isAnonymous && item.author && canSeeMember ? (
            <Button
              title={t("mobile.admin.confess.openMember", "Member page")}
              icon="open-in-new"
              size="sm"
              variant="ghost"
              color={a.text}
              onPress={() => item.author && router.push({ pathname: "/admin/users/[id]", params: { id: item.author.id } })}
            />
          ) : null}
        </View>
        <AppText selectable>{item.body}</AppText>
        {item.imageUrl ? (
          <Image
            source={mediaUrl(item.imageUrl)}
            style={{ width: "100%", aspectRatio: 4 / 3, maxHeight: 360, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }}
            contentFit="contain"
            accessibilityLabel={t("mobile.admin.confess.photoA11y", "Photo attached to the confession")}
          />
        ) : null}
        {item.video ? (
          <VideoPlayer
            videoUrl={item.video.url}
            posterUrl={item.video.posterUrl}
            aspectRatio={item.video.width && item.video.height ? item.video.width / item.video.height : undefined}
            durationSec={item.video.durationSec ?? undefined}
            title={t("mobile.admin.confess.videoTitle", "Video attached to the confession")}
            color={a.color}
          />
        ) : null}
        <AppText variant="caption" tone="muted">
          {t("mobile.admin.confess.engagement", "{support} support · {comments} comments", { support: t.number(item.supportCount), comments: t.number(item.commentCount) })}
        </AppText>
      </Card>

      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Icon name="lock-outline" size={18} color={a.text} />
          <AppText variant="cardTitle" style={{ flex: 1 }}>
            {t("mobile.admin.confess.authorTitle", "The author")}
          </AppText>
          {d.authorBlocked ? <StatusPill label={t("mobile.admin.confess.blockedPill", "Blocked from the wall")} color={statusColors.danger} /> : null}
        </View>
        {item.isAnonymous ? (
          <AppText tone="muted">
            {d.canReveal
              ? t("mobile.admin.confess.revealExplain", "Posted anonymously. Because it has been reported, you can look up who wrote it. That is logged with your reason and every moderator sees it.")
              : t("mobile.admin.confess.revealLocked", "Posted anonymously. The author can only be looked up once it has been reported.")}
          </AppText>
        ) : null}
        {authorRevealed ? <RevealedCard who={authorRevealed} canSeeMember={canSeeMember} t={t} /> : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {item.isAnonymous && d.canReveal && !authorRevealed ? (
            <Button
              title={t("mobile.admin.confess.reveal", "Reveal author")}
              icon="privacy-tip"
              size="sm"
              variant="tonal"
              color={statusColors.warning}
              textColor={sc.text.warning}
              disabled={reveal.isPending}
              loading={reveal.isPending && reveal.variables?.targetType === "CONFESSION"}
              onPress={() => void askReveal("CONFESSION", item.id)}
            />
          ) : null}
          <Button
            title={d.authorBlocked ? t("mobile.admin.confess.unblock", "Allow back") : t("mobile.admin.confess.blockButton", "Block from the wall")}
            icon={d.authorBlocked ? "lock-open" : "block"}
            size="sm"
            variant={d.authorBlocked ? "tonal" : "danger"}
            color={d.authorBlocked ? a.color : undefined}
            textColor={d.authorBlocked ? a.text : undefined}
            loading={block.isPending}
            disabled={block.isPending}
            onPress={() => void toggleBlock()}
          />
        </View>
      </Card>

      <Card color={openReports.length ? statusColors.danger : undefined}>
        <AppText variant="cardTitle">
          {t("mobile.admin.confess.reportsTitle", "Reports ({count})", { count: t.number(d.reports.length) })}
        </AppText>
        {d.reports.length === 0 ? <AppText tone="muted">{t("mobile.admin.confess.noReports", "Nobody has reported it or its comments.")}</AppText> : null}
        {openReports.map(reportRow)}
        {closedReports.map(reportRow)}
      </Card>

      <Card>
        <AppText variant="cardTitle">
          {t("mobile.admin.confess.commentsTitle", "Comments ({count})", { count: t.number(d.comments.length) })}
        </AppText>
        {comments.length === 0 ? <AppText tone="muted">{t("mobile.admin.confess.noComments", "No comments.")}</AppText> : null}
        {comments.map(({ c, depth }) => {
          const who = revealed[`COMMENT:${c.id}`];
          const removed = !!c.removedAt;
          return (
            <View
              key={c.id}
              style={{ gap: spacing.xs, paddingTop: spacing.sm, marginLeft: depth * spacing.lg, borderTopWidth: 1, borderTopColor: colors.borderSoft }}
            >
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
                {depth > 0 ? <Icon name="reply" size={16} color={colors.textSubtle} /> : null}
                <AppText variant="label">{c.isAnonymous ? anon : (c.author?.name ?? t("mobile.admin.confess.deletedAccount", "Deleted account"))}</AppText>
                <AppText variant="caption" tone="muted">
                  {`${timeAgo(c.createdAt)} · ${t.plural("mobile.admin.confess.likeCount", c.likeCount, { one: "{count} like", other: "{count} likes" })}`}
                </AppText>
                {removed ? <StatusPill label={t("mobile.admin.confess.commentRemoved", "Removed")} color={statusColors.danger} /> : null}
                {c.openReports > 0 ? (
                  <StatusPill
                    emoji="🚩"
                    label={t.plural("mobile.admin.confess.openReports", c.openReports, { one: "{count} open report", other: "{count} open reports" })}
                    color={statusColors.danger}
                  />
                ) : null}
              </View>
              <AppText selectable tone={removed ? "muted" : "default"} style={removed ? { textDecorationLine: "line-through" } : undefined}>
                {c.body}
              </AppText>
              {c.removedAt && c.removedReason ? (
                <AppText variant="caption" tone="muted">
                  {t("mobile.admin.confess.commentRemovedReason", "Removed {when}: {reason}", { when: timeAgo(c.removedAt), reason: c.removedReason })}
                </AppText>
              ) : null}
              {who ? <RevealedCard who={who} canSeeMember={canSeeMember} t={t} /> : null}
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                <Button
                  title={removed ? t("mobile.admin.confess.restore", "Restore") : t("mobile.admin.confess.commentRemove", "Remove")}
                  icon={removed ? "restore" : "remove-circle-outline"}
                  size="xs"
                  variant={removed ? "tonal" : "ghost"}
                  color={removed ? a.color : colors.danger}
                  textColor={removed ? a.text : undefined}
                  disabled={moderateComment.isPending}
                  loading={moderateComment.isPending && moderateComment.variables?.commentId === c.id}
                  onPress={() => void commentAction(c)}
                />
                {c.isAnonymous && c.canReveal && !who ? (
                  <Button
                    title={t("mobile.admin.confess.revealWriter", "Reveal writer")}
                    icon="privacy-tip"
                    size="xs"
                    variant="ghost"
                    color={sc.text.warning}
                    disabled={reveal.isPending}
                    loading={reveal.isPending && reveal.variables?.targetId === c.id}
                    onPress={() => void askReveal("COMMENT", c.id)}
                  />
                ) : null}
              </View>
            </View>
          );
        })}
      </Card>

      <Card>
        <AppText variant="cardTitle">{t("mobile.admin.confess.historyTitle", "History")}</AppText>
        {history.length === 0 ? <AppText tone="muted">{t("mobile.admin.confess.noHistory", "No moderator has acted on it yet.")}</AppText> : null}
        {history.map((h) => {
          const label = HISTORY_ACTION[h.action];
          const revealRow = h.action === "CONFESSION_AUTHOR_REVEALED";
          return (
            <View key={h.id} style={{ flexDirection: "row", gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft }}>
              <Icon name={revealRow ? "privacy-tip" : h.commentId ? "chat-bubble-outline" : "schedule"} size={18} color={revealRow ? sc.text.warning : a.text} />
              <View style={{ flex: 1, gap: spacing.xxs }}>
                <AppText>
                  <AppText style={{ fontWeight: "700" }}>{label ? t.msg(label) : humanize(h.action)}</AppText>
                  {` · ${h.adminName ?? t("mobile.admin.confess.aModerator", "A moderator")}`}
                  {h.commentId ? ` · ${t("mobile.admin.confess.onComment", "on a comment")}` : ""}
                </AppText>
                {h.reason ? <AppText selectable>{`“${h.reason}”`}</AppText> : null}
                <AppText variant="caption" tone="muted">
                  {`${t.date(h.createdAt, { dateStyle: "medium", timeStyle: "short" })} · ${timeAgo(h.createdAt)}`}
                </AppText>
              </View>
            </View>
          );
        })}
      </Card>
    </Page>
  );
}

/** Warn that the look-up is logged, and ask why (at least REVEAL_MIN characters). */
function askRevealReason(t: TFunction): Promise<string | null> {
  return askReason({
    title: t("mobile.admin.confess.revealTitle", "Look up who wrote this?"),
    message: t(
      "mobile.admin.confess.revealWarning",
      "This is logged. Your name, the time and your reason go into this confession's history, where every moderator sees them. Only do this for serious misuse, such as threats or a risk to someone's safety.",
    ),
    confirmText: t("mobile.admin.confess.revealConfirm", "Reveal"),
    placeholder: t("mobile.admin.confess.revealPlaceholder", "Why you need to know"),
    min: REVEAL_MIN,
    tooShort: t("mobile.admin.confess.revealTooShort", "Write at least {min} characters about why you need to know.", { min: t.number(REVEAL_MIN) }),
    destructive: true,
  });
}
