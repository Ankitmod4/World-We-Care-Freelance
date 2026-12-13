/**
 * One Cavalry help request (Rescue) or incident report (First Responders),
 * for moderators: the request, the decisions the server allows (`actions`),
 * helpers, updates (each can be hidden or brought back), reports and the
 * history. Every action answers with the whole request, which replaces the
 * cached copy.
 *
 * REASONS. Taking a request down needs a reason of 5+ characters; the author
 * reads it. For resolve, close and reopen the note is optional and is posted
 * on the request as an update from the World We Care team.
 */
import { View } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  AdminContentWarning,
  adminKey,
  AID_DECISION,
  AID_HELD_REASON,
  AID_HISTORY_ACTION,
  AID_REPORT_REASON,
  AID_STATUS,
  AID_UPDATE_ROLE,
  AID_URGENCY,
  AID_VOLUNTEER_STATUS,
  aidKindLabel,
  CAVALRY_SECTION,
  cavalryRequestsAdmin,
  humanize,
  statusColor,
  useAdminCan,
  useAdminMutation,
  useAdminQuery,
} from "@/features/admin";
import { isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useStatusColors, useTheme } from "@/theme";
import { AppText, Button, type ButtonProps, Card, ErrorView, Icon, LoadingView, Page, promptText, StatusPill, toast } from "@/ui";
import type { Cavalry as Cv } from "@/types/api-types";

const REASON_MIN = 5;
const MAX_TEXT = 2000;

type Detail = Cv.AidAdminDetail;
type Report = Detail["reports"][number];
type Update = Detail["updates"][number];
type ReportOutcome = Cv.AidReportAction["action"];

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

export default function AdminCavalryRequestDetail() {
  const { colors, spacing, radius } = useTheme();
  const sc = useStatusColors();
  const t = useT();
  const a = useArea("admin");
  const canSeeMember = useAdminCan("members");
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const key = adminKey("cavalry-request", id);
  const q = useAdminQuery(key, () => cavalryRequestsAdmin.get(id));
  const qc = useQueryClient();

  const lists = [["admin", "cavalry-requests"], ["admin", "cavalry-reports"], ["admin", "dashboard"]];
  // Someone else may have acted first: show where it stands now.
  const refetchOnConflict = (e: unknown) => {
    if (isApiError(e) && (e.status === 400 || e.status === 409)) void q.refetch();
    throw e;
  };

  const decide = useAdminMutation((b: Cv.AidDecisionRequest) => cavalryRequestsAdmin.decide(id, b).catch(refetchOnConflict), {
    success: (r) => t("mobile.admin.cavalry.req.decided", "Saved. It's now: {status}", { status: t.msg(AID_STATUS[r.item.status].label) }),
    invalidate: lists,
    onSuccess: (r) => qc.setQueryData(key, r),
  });
  const moderateUpdate = useAdminMutation(
    ({ updateId, b }: { updateId: string; b: Cv.AidUpdateModeration }) => cavalryRequestsAdmin.moderateUpdate(updateId, b).catch(refetchOnConflict),
    {
      success: t("mobile.admin.cavalry.req.updateSaved", "Update saved"),
      invalidate: lists,
      onSuccess: (r) => qc.setQueryData(key, r),
    },
  );
  const closeReport = useAdminMutation(
    ({ reportId, b }: { reportId: string; b: Cv.AidReportAction }) =>
      cavalryRequestsAdmin
        .closeReport(reportId, b)
        .then((detail) => ({ detail, action: b.action }))
        .catch(refetchOnConflict),
    {
      success: ({ action }) =>
        action === "takeDown"
          ? t("mobile.admin.cavalry.req.takenDownToast", "Taken down, and its reports are closed")
          : action === "dismiss"
            ? t("mobile.admin.cavalry.req.dismissedToast", "Report dismissed")
            : t("mobile.admin.cavalry.req.resolvedToast", "Report resolved"),
      invalidate: lists,
      onSuccess: ({ detail }) => qc.setQueryData(key, detail),
    },
  );

  if (q.isPending) return <LoadingView />;
  const d = q.data;
  if (!d) return <ErrorView error={q.error} onRetry={() => q.refetch()} />;
  const { item } = d;
  const st = AID_STATUS[item.status];
  const urg = AID_URGENCY[item.urgency];
  const sec = CAVALRY_SECTION[item.section];
  const kind = aidKindLabel(item.section, item.kind);
  const held = item.heldReason ? AID_HELD_REASON[item.heldReason] : undefined;
  const busy = decide.isPending;
  const openReports = d.reports.filter((r) => r.status === "OPEN");
  const closedReports = d.reports.filter((r) => r.status !== "OPEN");
  const place = [item.city, item.country ? `${item.country.emojiFlag ? `${item.country.emojiFlag} ` : ""}${item.country.name}` : null].filter(Boolean).join(", ");
  const tooShort = t("mobile.admin.cavalry.req.reasonTooShort", "Write at least {min} characters. The author reads this.", { min: t.number(REASON_MIN) });

  /* ── actions ── */

  const runDecision = async (decision: Cv.AidDecision) => {
    if (decision === "approve") {
      decide.mutate({ decision });
      return;
    }
    const text =
      decision === "remove"
        ? await askReason({
            title: t("mobile.admin.cavalry.req.removeTitle", "Take this request down?"),
            message: t("mobile.admin.cavalry.req.removeMessage", "It disappears for members. The author is told, with this reason. Its open reports are closed too."),
            confirmText: t.msg(AID_DECISION.remove),
            min: REASON_MIN,
            tooShort,
            destructive: true,
          })
        : decision === "restore"
          ? await askReason({
              title: t("mobile.admin.cavalry.req.restoreTitle", "Put it back up?"),
              message: t("mobile.admin.cavalry.req.restoreMessage", "It reopens and the author is told. A note for the history (optional)."),
              confirmText: t.msg(AID_DECISION.restore),
              min: 0,
            })
          : await askReason({
              title:
                decision === "resolve"
                  ? t("mobile.admin.cavalry.req.resolveTitle", "Mark it resolved?")
                  : decision === "close"
                    ? t("mobile.admin.cavalry.req.closeTitle", "Close this request?")
                    : t("mobile.admin.cavalry.req.reopenTitle", "Reopen this request?"),
              message: t("mobile.admin.cavalry.req.statusNoteMessage", "The author is told. A note (optional) is posted on the request as an update from the World We Care team."),
              confirmText: t.msg(AID_DECISION[decision]),
              placeholder: t("mobile.admin.cavalry.req.statusNotePlaceholder", "Public note (optional)"),
              min: 0,
            });
    if (text === null) return;
    decide.mutate({ decision, ...(text ? { reason: text } : {}) });
  };

  const decisionButton = (decision: Cv.AidDecision) => {
    const look: Pick<ButtonProps, "icon" | "variant" | "color" | "textColor"> =
      decision === "approve"
        ? { icon: "check", color: statusColors.success }
        : decision === "restore"
          ? { icon: "restore", color: statusColors.success }
          : decision === "resolve"
            ? { icon: "check-circle", variant: "tonal", color: sc.fill.success, textColor: sc.text.success }
            : decision === "close"
              ? { icon: "archive", variant: "tonal", color: a.color, textColor: a.text }
              : decision === "reopen"
                ? { icon: "replay", variant: "tonal", color: a.color, textColor: a.text }
                : { icon: "remove-circle-outline", variant: "danger" };
    return (
      <Button
        key={decision}
        size="sm"
        title={t.msg(AID_DECISION[decision])}
        {...look}
        disabled={busy}
        loading={busy && decide.variables?.decision === decision}
        onPress={() => void runDecision(decision)}
      />
    );
  };

  const updateAction = async (u: Update) => {
    if (u.removed) {
      const note = await askReason({
        title: t("mobile.admin.cavalry.req.updateRestoreTitle", "Bring this update back?"),
        message: t("mobile.admin.cavalry.req.updateRestoreMessage", "Members can read it again. A note for the history (optional)."),
        confirmText: t("mobile.admin.cavalry.req.updateRestore", "Restore"),
        min: 0,
      });
      if (note === null) return;
      moderateUpdate.mutate({ updateId: u.id, b: { action: "restore", ...(note ? { reason: note } : {}) } });
      return;
    }
    const reason = await askReason({
      title: t("mobile.admin.cavalry.req.updateRemoveTitle", "Remove this update?"),
      message: t("mobile.admin.cavalry.req.updateRemoveMessage", "It's hidden from members. Why (optional, for the history)?"),
      confirmText: t("mobile.admin.cavalry.req.updateRemove", "Remove"),
      min: 0,
      destructive: true,
    });
    if (reason === null) return;
    moderateUpdate.mutate({ updateId: u.id, b: { action: "remove", ...(reason ? { reason } : {}) } });
  };

  const reportAction = async (r: Report, outcome: ReportOutcome) => {
    const note = await askReason({
      title:
        outcome === "takeDown"
          ? t("mobile.admin.cavalry.req.reportTakeDownTitle", "Take the request down?")
          : outcome === "resolve"
            ? t("mobile.admin.cavalry.req.reportResolveTitle", "Resolve and leave it up?")
            : t("mobile.admin.cavalry.req.reportDismissTitle", "Dismiss this report?"),
      message:
        outcome === "takeDown"
          ? t("mobile.admin.cavalry.req.reportTakeDownMessage", "The author is told, with this reason. Every open report on it closes too.")
          : t("mobile.admin.cavalry.req.reportNoteMessage", "Note for the team (optional)."),
      confirmText:
        outcome === "takeDown"
          ? t("mobile.admin.cavalry.req.reportTakeDown", "Take down")
          : outcome === "resolve"
            ? t("mobile.admin.cavalry.req.reportResolve", "Resolve")
            : t("mobile.admin.cavalry.req.reportDismiss", "Dismiss"),
      min: outcome === "takeDown" ? REASON_MIN : 0,
      tooShort,
      destructive: outcome === "takeDown",
    });
    if (note === null) return;
    closeReport.mutate({ reportId: r.id, b: { action: outcome, ...(note ? { reason: note } : {}) } });
  };

  /* ── pieces ── */

  const reportRow = (r: Report) => {
    const open = r.status === "OPEN";
    return (
      <View key={r.id} style={{ gap: spacing.xs, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
          <StatusPill label={t.msg(AID_REPORT_REASON[r.reason])} color={statusColors.danger} />
          <StatusPill label={humanize(r.status)} color={statusColor(r.status)} />
          <AppText variant="caption" tone="muted">
            {t("mobile.admin.cavalry.req.reportedBy", "{ago} · by {name}", { ago: timeAgo(r.createdAt), name: r.reporterName })}
          </AppText>
        </View>
        {r.notes ? <AppText tone="muted">{t("mobile.admin.cavalry.req.reporterNote", "Reporter: “{note}”", { note: r.notes })}</AppText> : null}
        {!open && r.resolution ? (
          <AppText variant="caption" tone="muted">
            {r.resolvedAt
              ? t("mobile.admin.cavalry.req.resolutionAgo", "{resolution} · {ago}", { resolution: r.resolution, ago: timeAgo(r.resolvedAt) })
              : r.resolution}
          </AppText>
        ) : null}
        {open ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {item.status !== "REMOVED" ? (
              <Button
                title={t("mobile.admin.cavalry.req.reportTakeDown", "Take down")}
                icon="remove-circle-outline"
                variant="danger"
                size="sm"
                disabled={closeReport.isPending}
                onPress={() => void reportAction(r, "takeDown")}
              />
            ) : null}
            <Button
              title={t("mobile.admin.cavalry.req.reportResolve", "Resolve")}
              icon="check"
              variant="tonal"
              size="sm"
              color={sc.fill.success}
              textColor={sc.text.success}
              disabled={closeReport.isPending}
              onPress={() => void reportAction(r, "resolve")}
              accessibilityLabel={t("mobile.admin.cavalry.req.reportResolveA11y", "Resolve and leave it up")}
            />
            <Button
              title={t("mobile.admin.cavalry.req.reportDismiss", "Dismiss")}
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
    <Page
      area="admin"
      title={item.section === "RESCUE" ? t("mobile.admin.cavalry.req.detailTitleRescue", "Help request") : t("mobile.admin.cavalry.req.detailTitleIncident", "Incident report")}
      subtitle={`${item.author.name} · ${timeAgo(item.createdAt)}`}
      back
    >
      <Card color={st.color} tinted>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
          <StatusPill label={t.msg(st.label)} color={st.color} />
          <StatusPill label={t("mobile.admin.cavalry.req.urgencyPill", "Urgency: {level}", { level: t.msg(urg.label) })} color={urg.color} />
          <StatusPill emoji={sec.emoji} label={t.msg(sec.label)} color={sec.color} />
          <StatusPill emoji={kind?.emoji} label={kind ? t.msg(kind.label) : humanize(item.kind)} color={a.color} />
          {item.status === "PENDING" && item.heldReason ? (
            <StatusPill label={held ? t.msg(held) : humanize(item.heldReason)} color={statusColors.warning} />
          ) : null}
          {openReports.length > 0 ? (
            <StatusPill
              emoji="🚩"
              label={t.plural("mobile.admin.cavalry.req.openReports", openReports.length, { one: "{count} open report", other: "{count} open reports" })}
              color={statusColors.danger}
            />
          ) : null}
        </View>
        <AppText variant="cardTitle" selectable>
          {item.title}
        </AppText>
        <AppText variant="caption" tone="muted">
          {[
            t("mobile.admin.cavalry.req.postedOn", "Posted {date}", { date: t.date(item.createdAt, { dateStyle: "medium", timeStyle: "short" }) }),
            item.updatedAt !== item.createdAt ? t("mobile.admin.cavalry.req.changedAgo", "changed {when}", { when: timeAgo(item.updatedAt) }) : null,
            item.resolvedAt ? t("mobile.admin.cavalry.req.resolvedAgo", "resolved {when}", { when: timeAgo(item.resolvedAt) }) : null,
            item.closedAt ? t("mobile.admin.cavalry.req.closedAgo", "closed {when}", { when: timeAgo(item.closedAt) }) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </AppText>
        {item.status === "PENDING" && item.heldReason === "WORDS" ? (
          <AppText variant="caption" tone="muted">
            {t("mobile.admin.cavalry.req.heldWordsHint", "It contains a word on the banned list, so it waits for a moderator.")}
          </AppText>
        ) : null}
        {item.removedReason ? (
          <View style={{ gap: spacing.xxs }}>
            <AppText variant="caption" tone="muted">
              {item.removedAt
                ? t("mobile.admin.cavalry.req.removedReasonLabelAgo", "Taken down {when}. Reason the author was given:", { when: timeAgo(item.removedAt) })
                : t("mobile.admin.cavalry.req.removedReasonLabel", "Reason the author was given")}
            </AppText>
            <AppText selectable>{item.removedReason}</AppText>
          </View>
        ) : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {d.actions.map(decisionButton)}
          <AdminContentWarning kind="aid" id={item.id} sensitive={item.sensitive} invalidate={[key, ...lists]} />
        </View>
      </Card>

      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Icon name="person-outline" size={18} color={a.text} />
          <AppText variant="label" style={{ flex: 1 }}>
            {item.author.name}
          </AppText>
          {item.author.id && canSeeMember ? (
            <Button
              title={t("mobile.admin.cavalry.req.openMember", "Member page")}
              icon="open-in-new"
              size="sm"
              variant="ghost"
              color={a.text}
              onPress={() => item.author.id && router.push({ pathname: "/admin/users/[id]", params: { id: item.author.id } })}
            />
          ) : null}
        </View>
        <AppText selectable>{item.body}</AppText>
        {item.photoUrl ? (
          <Image
            source={mediaUrl(item.photoUrl)}
            style={{ width: "100%", aspectRatio: 4 / 3, maxHeight: 360, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }}
            contentFit="contain"
            accessibilityLabel={t("mobile.admin.cavalry.req.photoA11y", "Photo attached to the request")}
          />
        ) : null}
        {item.photoUrl ? (
          <AppText variant="caption" tone="muted">
            {item.photoConsent
              ? t("mobile.admin.cavalry.req.photoConsent", "The author confirmed everyone in the photo agreed to it being shared.")
              : t("mobile.admin.cavalry.req.photoNoConsent", "No photo consent recorded.")}
          </AppText>
        ) : null}
        {place || (item.lat !== null && item.lng !== null) ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
            <Icon name="place" size={16} color={colors.textMuted} />
            <AppText variant="caption" tone="muted" selectable style={{ flex: 1 }}>
              {[place || null, item.lat !== null && item.lng !== null ? t("mobile.admin.cavalry.req.coords", "near {lat}, {lng}", { lat: item.lat, lng: item.lng }) : null]
                .filter(Boolean)
                .join(" · ")}
            </AppText>
          </View>
        ) : null}
        {item.liveStream ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
            <Icon name="videocam" size={16} color={colors.textMuted} />
            <AppText variant="caption" tone="muted">
              {t("mobile.admin.cavalry.req.liveStream", "Linked broadcast: {title}", { title: item.liveStream.title })}
            </AppText>
            <StatusPill label={humanize(item.liveStream.status)} color={statusColor(item.liveStream.status)} />
          </View>
        ) : null}
        <AppText variant="caption" tone="muted">
          {[
            item.volunteersNeeded > 0
              ? t("mobile.admin.cavalry.req.helpersOfNeeded", "{count} of {needed} helpers", { count: t.number(item.volunteerCount), needed: t.number(item.volunteersNeeded) })
              : t.plural("mobile.admin.cavalry.req.volunteerCount", item.volunteerCount, { one: "{count} helper", other: "{count} helpers" }),
            t.plural("mobile.admin.cavalry.req.updateCount", item.updateCount, { one: "{count} update", other: "{count} updates" }),
          ].join(" · ")}
        </AppText>
      </Card>

      <Card color={openReports.length ? statusColors.danger : undefined}>
        <AppText variant="cardTitle">{t("mobile.admin.cavalry.req.reportsTitle", "Reports ({count})", { count: t.number(d.reports.length) })}</AppText>
        {d.reports.length === 0 ? <AppText tone="muted">{t("mobile.admin.cavalry.req.noReports", "Nobody has reported it.")}</AppText> : null}
        {openReports.map(reportRow)}
        {closedReports.map(reportRow)}
      </Card>

      <Card>
        <AppText variant="cardTitle">{t("mobile.admin.cavalry.req.volunteersTitle", "Helpers ({count})", { count: t.number(d.volunteers.length) })}</AppText>
        {d.volunteers.length === 0 ? <AppText tone="muted">{t("mobile.admin.cavalry.req.noVolunteers", "Nobody has offered to help yet.")}</AppText> : null}
        {d.volunteers.map((v) => {
          const vs = AID_VOLUNTEER_STATUS[v.status];
          return (
            <View key={v.id} style={{ gap: spacing.xxs, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
                <AppText variant="label">{v.name}</AppText>
                <StatusPill label={t.msg(vs.label)} color={vs.color} />
                <AppText variant="caption" tone="muted">
                  {timeAgo(v.createdAt)}
                </AppText>
                {canSeeMember ? (
                  <Button
                    title={t("mobile.admin.cavalry.req.openMember", "Member page")}
                    icon="open-in-new"
                    size="xs"
                    variant="ghost"
                    color={a.text}
                    onPress={() => router.push({ pathname: "/admin/users/[id]", params: { id: v.userId } })}
                  />
                ) : null}
              </View>
              {v.message ? <AppText selectable tone="muted">{`“${v.message}”`}</AppText> : null}
            </View>
          );
        })}
      </Card>

      <Card>
        <AppText variant="cardTitle">{t("mobile.admin.cavalry.req.updatesTitle", "Updates ({count})", { count: t.number(d.updates.length) })}</AppText>
        {d.updates.length === 0 ? <AppText tone="muted">{t("mobile.admin.cavalry.req.noUpdates", "No updates yet.")}</AppText> : null}
        {d.updates.map((u) => {
          const change = u.statusChange ? AID_STATUS[u.statusChange] : null;
          return (
            <View key={u.id} style={{ gap: spacing.xs, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
                <AppText variant="label">{u.authorName}</AppText>
                <StatusPill label={t.msg(AID_UPDATE_ROLE[u.authorRole])} color={a.color} />
                {change ? (
                  <StatusPill label={t("mobile.admin.cavalry.req.statusChangedTo", "→ {status}", { status: t.msg(change.label) })} color={change.color} />
                ) : null}
                {u.removed ? <StatusPill label={t("mobile.admin.cavalry.req.updateRemoved", "Removed")} color={statusColors.danger} /> : null}
                <AppText variant="caption" tone="muted">
                  {timeAgo(u.createdAt)}
                </AppText>
              </View>
              {u.body ? (
                <AppText selectable tone={u.removed ? "muted" : "default"} style={u.removed ? { textDecorationLine: "line-through" } : undefined}>
                  {u.body}
                </AppText>
              ) : null}
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                <Button
                  title={u.removed ? t("mobile.admin.cavalry.req.updateRestore", "Restore") : t("mobile.admin.cavalry.req.updateRemove", "Remove")}
                  icon={u.removed ? "restore" : "remove-circle-outline"}
                  size="xs"
                  variant={u.removed ? "tonal" : "ghost"}
                  color={u.removed ? a.color : colors.danger}
                  textColor={u.removed ? a.text : undefined}
                  disabled={moderateUpdate.isPending}
                  loading={moderateUpdate.isPending && moderateUpdate.variables?.updateId === u.id}
                  onPress={() => void updateAction(u)}
                />
              </View>
            </View>
          );
        })}
      </Card>

      <Card>
        <AppText variant="cardTitle">{t("mobile.admin.cavalry.req.historyTitle", "History")}</AppText>
        {d.history.length === 0 ? <AppText tone="muted">{t("mobile.admin.cavalry.req.noHistory", "No moderator has acted on it yet.")}</AppText> : null}
        {d.history.map((h) => {
          const label = AID_HISTORY_ACTION[h.action];
          return (
            <View key={h.id} style={{ flexDirection: "row", gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft }}>
              <Icon name="schedule" size={18} color={a.text} />
              <View style={{ flex: 1, gap: spacing.xxs }}>
                <AppText>
                  <AppText style={{ fontWeight: "700" }}>{label ? t.msg(label) : humanize(h.action)}</AppText>
                  {` · ${h.adminName}`}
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
