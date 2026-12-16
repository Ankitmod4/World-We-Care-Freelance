/**
 * One support ticket, for the team: what it is about (with the website admin
 * page for its target), status / priority / assignee, the member, the
 * conversation (staff notes highlighted), a reply box and the history.
 * Every change answers with the whole ticket, which replaces the cached copy.
 *
 * REPLIES. A reply notifies the member and sets "Waiting for member", unless it
 * is sent with "Send and resolve". A staff note (internal) is never shown to the
 * member and changes nothing else. Answering an unassigned ticket takes it.
 */
import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  adminKey,
  adminRouteFor,
  humanize,
  MEMBER_STATE,
  SUPPORT_CATEGORY,
  SUPPORT_KIND,
  SUPPORT_PRIORITIES,
  SUPPORT_PRIORITY,
  SUPPORT_STATUS,
  SUPPORT_STATUSES,
  SUPPORT_TARGET,
  supportAdmin,
  useAdminCan,
  useAdminMutation,
  useAdminQuery,
  useAdminSession,
} from "@/features/admin";
import { sameAuthorAbove, ThreadMessage } from "@/features/support";
import { isApiError } from "@/lib/api";
import { msg, useT, type Msg } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { openOnWeb } from "@/lib/utils/web-path";
import { alpha, statusColors, useArea, useStatusColors, useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, Icon, LoadingView, Page, SelectField, StatusPill, TextField, Toggle } from "@/ui";
import type { Support as S } from "@/types/api-types";

const BODY_MAX = 5000;

type Detail = S.AdminTicketResponse;
type HistoryRow = Detail["history"][number];

/** Teams a ticket can be escalated to; the key is that team's permission (server: ESCALATION_TEAMS). */
const ESCALATION_TEAMS: { key: string; label: Msg }[] = [
  { key: "finance.donations", label: msg("mobile.admin.support.teamFinance", "Finance") },
  { key: "education.manage", label: msg("mobile.admin.support.teamEducation", "Education") },
  { key: "rescue.manage", label: msg("mobile.admin.support.teamRescue", "Rescue") },
  { key: "responders.manage", label: msg("mobile.admin.support.teamResponders", "First Responders") },
  { key: "community.posts", label: msg("mobile.admin.support.teamCommunity", "Community moderators") },
  { key: "confessions.moderate", label: msg("mobile.admin.support.teamConfessions", "Confession moderators") },
  { key: "live.moderate", label: msg("mobile.admin.support.teamLive", "Live streaming") },
  { key: "members.accounts", label: msg("mobile.admin.support.teamAccounts", "Account changes (email, deletion)") },
];

/** `changes` from the log: { status: [from, to], priority: [from, to], assignedToId: [from, to] }. */
function changePairs(changes: unknown): { field: string; from: unknown; to: unknown }[] {
  if (!changes || typeof changes !== "object") return [];
  return Object.entries(changes as Record<string, unknown>).flatMap(([field, v]) => (Array.isArray(v) && v.length === 2 ? [{ field, from: v[0], to: v[1] }] : []));
}

export default function AdminSupportTicket() {
  const { colors, spacing } = useTheme();
  const sc = useStatusColors();
  const t = useT();
  const a = useArea("admin");
  const canSeeMember = useAdminCan("members");
  const me = useAdminSession((s) => s.admin?.id ?? null);
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const key = adminKey("support-ticket", id);
  const q = useAdminQuery(key, () => supportAdmin.get(id));
  const qc = useQueryClient();
  const [body, setBody] = useState("");
  const [internal, setInternal] = useState(false);
  const [escalateTo, setEscalateTo] = useState<string | null>(null);
  const [escalateNote, setEscalateNote] = useState("");
  const isSupport = useAdminCan("supportAll");
  const myPermissions = useAdminSession((s) => s.admin?.permissions ?? []);
  const isSuperAdmin = useAdminSession((s) => !!s.admin?.isSuperAdmin);

  const lists = [["admin", "support-tickets"], ["admin", "dashboard"]];
  // Someone else may have acted first: show where it stands now.
  const refetchOnConflict = (e: unknown) => {
    if (isApiError(e) && (e.status === 400 || e.status === 409)) void q.refetch();
    throw e;
  };

  const update = useAdminMutation((b: S.AdminUpdateRequest) => supportAdmin.update(id, b).catch(refetchOnConflict), {
    success: t("mobile.admin.support.saved", "Saved"),
    invalidate: lists,
    onSuccess: (r) => {
      // Handed back: it left this team's queue, so go back to the list.
      if ((r as { leftQueue?: boolean }).leftQueue) {
        if (router.canGoBack()) router.back();
        else router.replace("/admin/support");
        return;
      }
      qc.setQueryData(key, r);
    },
  });
  const reply = useAdminMutation(
    (b: S.AdminReplyRequest) =>
      supportAdmin
        .reply(id, b)
        .then((detail) => ({ detail, b }))
        .catch(refetchOnConflict),
    {
      success: ({ b }) =>
        b.internal
          ? t("mobile.admin.support.noteAdded", "Note added. Only the team can see it.")
          : b.status === "RESOLVED"
            ? t("mobile.admin.support.sentResolved", "Sent, and the ticket is resolved. The member was told.")
            : t("mobile.admin.support.sent", "Sent. The member was told."),
      invalidate: lists,
      onSuccess: ({ detail }) => {
        qc.setQueryData(key, detail);
        setBody("");
      },
    },
  );

  if (q.isPending) return <LoadingView />;
  const d = q.data;
  if (!d) {
    if (isApiError(q.error) && (q.error.status === 404 || q.error.status === 403)) {
      return (
        <Page area="admin" title={t("mobile.admin.support.detailTitle", "Support ticket")} back>
          <EmptyState
            emoji="🔒"
            title={t("mobile.admin.support.missingTitle", "You can't open this ticket")}
            message={t("mobile.admin.support.missingMessage", "It doesn't exist, or your role doesn't cover it (Finance admins see payment disputes only).")}
            color={a.color}
          />
        </Page>
      );
    }
    return <ErrorView error={q.error} onRetry={() => q.refetch()} />;
  }

  const { ticket, member, messages, agents, history } = d;
  const st = SUPPORT_STATUS[ticket.status];
  const pr = SUPPORT_PRIORITY[ticket.priority];
  const kd = SUPPORT_KIND[ticket.kind];
  const target = ticket.targetType ? (SUPPORT_TARGET[ticket.targetType] ? t.msg(SUPPORT_TARGET[ticket.targetType]!) : humanize(ticket.targetType)) : null;
  // Course and teacher complaints open the console's own Education screens.
  const inApp = ticket.targetType === "COURSE" || ticket.targetType === "TEACHER" ? adminRouteFor(ticket.targetLink) : null;
  const ms = MEMBER_STATE[member.status];
  const agentName = new Map(agents.map((x) => [x.id, x.name]));
  const amAgent = !!me && agentName.has(me);
  const text = body.trim();
  const busy = reply.isPending;
  const finished = ticket.status === "RESOLVED" || ticket.status === "CLOSED";

  const send = (status?: S.AdminReplyRequest["status"]) => {
    if (!text || busy) return;
    reply.mutate(internal ? { body: text, internal: true } : { body: text, ...(status ? { status } : {}) });
  };

  const who = (v: unknown) =>
    v === null || v === undefined || v === ""
      ? t("mobile.admin.support.nobody", "nobody")
      : (agentName.get(String(v)) ?? (String(v) === ticket.assignedTo?.id ? ticket.assignedTo.name : t("mobile.admin.support.formerAdmin", "a former admin")));

  const teamName = (k: unknown) => {
    const team = ESCALATION_TEAMS.find((x) => x.key === k);
    return team ? t.msg(team.label) : typeof k === "string" ? k : t("mobile.admin.support.teamSupport", "Support");
  };
  const escalatedLabel = ticket.escalatedTo ? teamName(ticket.escalatedTo) : null;
  // Support escalates; the team it went to (or support) can hand it back.
  const canHandBack = !!ticket.escalatedTo && (isSupport || isSuperAdmin || myPermissions.includes(ticket.escalatedTo));

  const changeLine = (c: { field: string; from: unknown; to: unknown }) => {
    if (c.field === "escalatedTo") return t("mobile.admin.support.historyTeam", "Team: {from} → {to}", { from: teamName(c.from), to: teamName(c.to) });
    if (c.field === "status") {
      const label = (v: unknown) => (SUPPORT_STATUS[v as S.Status] ? t.msg(SUPPORT_STATUS[v as S.Status].label) : humanize(String(v)));
      return t("mobile.admin.support.historyStatus", "Status: {from} → {to}", { from: label(c.from), to: label(c.to) });
    }
    if (c.field === "priority") {
      const label = (v: unknown) => (SUPPORT_PRIORITY[v as S.Priority] ? t.msg(SUPPORT_PRIORITY[v as S.Priority].label) : humanize(String(v)));
      return t("mobile.admin.support.historyPriority", "Priority: {from} → {to}", { from: label(c.from), to: label(c.to) });
    }
    if (c.field === "assignedToId") return t("mobile.admin.support.historyAssignee", "Assignee: {from} → {to}", { from: who(c.from), to: who(c.to) });
    return `${humanize(c.field)}: ${String(c.from ?? "—")} → ${String(c.to ?? "—")}`;
  };

  const historyRow = (h: HistoryRow) => {
    const lines = changePairs(h.changes).map(changeLine);
    return (
      <View key={h.id} style={{ flexDirection: "row", gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft }}>
        <Icon name="schedule" size={18} color={a.text} />
        <View style={{ flex: 1, gap: spacing.xxs }}>
          <AppText>
            <AppText style={{ fontWeight: "700" }}>{lines.length ? lines.join(" · ") : t("mobile.admin.support.historyUpdated", "Ticket updated")}</AppText>
            {` · ${h.adminName}`}
          </AppText>
          {h.reason ? <AppText selectable>{`“${h.reason}”`}</AppText> : null}
          <AppText variant="caption" tone="muted">
            {`${t.date(h.createdAt, { dateStyle: "medium", timeStyle: "short" })} · ${timeAgo(h.createdAt)}`}
          </AppText>
        </View>
      </View>
    );
  };

  return (
    <Page area="admin" title={ticket.ref} subtitle={`${member.name} · ${timeAgo(ticket.createdAt)}`} back refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      {/* What it is about */}
      <Card color={st.color} tinted>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
          <StatusPill label={t.msg(st.label)} color={st.color} />
          <StatusPill label={t("mobile.admin.support.priorityPill", "Priority: {level}", { level: t.msg(pr.label) })} color={pr.color} />
          <StatusPill emoji={kd?.emoji} label={kd ? t.msg(kd.label) : humanize(ticket.kind)} color={a.color} />
          {ticket.category ? <StatusPill label={t.msg(SUPPORT_CATEGORY[ticket.category])} color={a.color} /> : null}
        </View>
        <AppText variant="cardTitle" selectable>
          {ticket.subject}
        </AppText>
        <AppText variant="caption" tone="muted">
          {[
            t("mobile.admin.support.openedOn", "Opened {date}", { date: t.date(ticket.createdAt, { dateStyle: "medium", timeStyle: "short" }) }),
            t("mobile.admin.support.lastMessage", "last message {when}", { when: timeAgo(ticket.lastMessageAt) }),
            ticket.resolvedAt ? t("mobile.admin.support.resolvedAgo", "resolved {when}", { when: timeAgo(ticket.resolvedAt) }) : null,
            ticket.closedAt ? t("mobile.admin.support.closedAgo", "closed {when}", { when: timeAgo(ticket.closedAt) }) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </AppText>
        {target ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
            <Icon name="gpp-maybe" size={17} color={a.text} />
            <AppText style={{ flex: 1, minWidth: 140 }}>
              {t("mobile.admin.support.about", "About: {target}", { target })}
              {ticket.targetId ? <AppText variant="caption" tone="muted" selectable>{` · ${ticket.targetId}`}</AppText> : null}
            </AppText>
            {ticket.targetLink && inApp ? (
              <Button
                title={ticket.targetType === "TEACHER" ? t("mobile.admin.support.openTeacher", "Teacher profile changes") : t("mobile.admin.support.openCourse", "Open the course")}
                icon="arrow-forward"
                size="sm"
                variant="tonal"
                color={a.color}
                textColor={a.text}
                onPress={() => router.push(inApp)}
              />
            ) : ticket.targetLink ? (
              <Button
                title={t("mobile.admin.support.openTarget", "Open on the website")}
                icon="open-in-new"
                size="sm"
                variant="tonal"
                color={a.color}
                textColor={a.text}
                onPress={() => openOnWeb(ticket.targetLink!)}
              />
            ) : null}
          </View>
        ) : null}
      </Card>

      {/* Status, priority, assignee */}
      <Card>
        <AppText variant="cardTitle">{t("mobile.admin.support.handlingTitle", "Handling")}</AppText>
        <SelectField<S.Status>
          label={t("mobile.admin.support.statusLabel", "Status")}
          value={ticket.status}
          options={SUPPORT_STATUSES.map((s) => ({ value: s, label: t.msg(SUPPORT_STATUS[s].label) }))}
          onChange={(status) => status !== ticket.status && update.mutate({ status })}
          disabled={update.isPending}
          hint={t("mobile.admin.support.statusHint", "Resolving or closing tells the member.")}
        />
        <SelectField<S.Priority>
          label={t("mobile.admin.support.priorityLabel", "Priority")}
          value={ticket.priority}
          options={SUPPORT_PRIORITIES.map((p) => ({ value: p, label: t.msg(SUPPORT_PRIORITY[p].label) }))}
          onChange={(priority) => priority !== ticket.priority && update.mutate({ priority })}
          disabled={update.isPending}
        />
        <SelectField<string>
          label={t("mobile.admin.support.assigneeLabel", "Assigned to")}
          value={ticket.assignedTo?.id ?? ""}
          options={agents.map((x) => ({ value: x.id, label: x.id === me ? t("mobile.admin.support.agentMe", "{name} (you)", { name: x.name }) : x.name }))}
          onChange={(assignedToId) => assignedToId !== ticket.assignedTo?.id && update.mutate({ assignedToId })}
          onClear={ticket.assignedTo ? () => update.mutate({ assignedToId: null }) : undefined}
          clearLabel={t("mobile.admin.support.unassign", "Nobody (unassigned)")}
          placeholder={ticket.assignedTo ? ticket.assignedTo.name : t("mobile.admin.support.unassignedPlaceholder", "Unassigned")}
          searchable={agents.length > 8}
          disabled={update.isPending}
        />
        {amAgent && ticket.assignedTo?.id !== me ? (
          <Button
            title={t("mobile.admin.support.assignMe", "Assign to me")}
            icon="person-add-alt"
            size="sm"
            variant="tonal"
            color={a.color}
            textColor={a.text}
            loading={update.isPending && update.variables?.assignedToId === me}
            disabled={update.isPending}
            onPress={() => me && update.mutate({ assignedToId: me })}
            style={{ alignSelf: "flex-start" }}
          />
        ) : null}
      </Card>

      {/* Escalation */}
      {isSupport || canHandBack ? (
        <Card>
          <AppText variant="cardTitle">{t("mobile.admin.support.teamTitle", "Team")}</AppText>
          <AppText tone="muted">
            {escalatedLabel
              ? t("mobile.admin.support.escalatedTo", "Escalated to {team}. They can see it and reply.", { team: escalatedLabel })
              : t("mobile.admin.support.withSupport", "With the support team.")}
          </AppText>
          {isSupport ? (
            <>
              <SelectField<string>
                label={t("mobile.admin.support.escalateTo", "Escalate to")}
                value={escalateTo ?? ""}
                options={ESCALATION_TEAMS.filter((x) => x.key !== ticket.escalatedTo).map((x) => ({ value: x.key, label: t.msg(x.label) }))}
                onChange={(v) => setEscalateTo(v)}
                placeholder={t("mobile.admin.support.chooseTeam", "Choose a team")}
                disabled={update.isPending}
              />
              <TextField
                label={t("mobile.admin.support.escalateNoteLabel", "Note for that team")}
                value={escalateNote}
                onChangeText={setEscalateNote}
                multiline
                maxLength={2000}
                hint={t("mobile.admin.support.escalateNoteHint", "Only the team sees this.")}
              />
              <Button
                title={t("mobile.admin.support.escalate", "Escalate")}
                icon="arrow-forward"
                size="sm"
                variant="tonal"
                color={a.color}
                textColor={a.text}
                disabled={!escalateTo || update.isPending}
                loading={update.isPending && update.variables?.escalateTo === escalateTo}
                onPress={() =>
                  escalateTo &&
                  update.mutate(
                    { escalateTo, note: escalateNote.trim() },
                    {
                      onSuccess: () => {
                        setEscalateTo(null);
                        setEscalateNote("");
                      },
                    },
                  )
                }
                style={{ alignSelf: "flex-start" }}
              />
            </>
          ) : null}
          {canHandBack ? (
            <Button
              title={t("mobile.admin.support.handBack", "Hand back to support")}
              icon="undo"
              size="sm"
              variant="ghost"
              disabled={update.isPending}
              onPress={() => update.mutate({ escalateTo: null })}
              style={{ alignSelf: "flex-start" }}
            />
          ) : null}
        </Card>
      ) : null}

      {/* The member */}
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Icon name="person-outline" size={18} color={a.text} />
          <AppText variant="label" style={{ flex: 1 }} selectable>
            {member.name}
          </AppText>
          <StatusPill label={t.msg(ms.label)} color={ms.color} />
        </View>
        <AppText selectable tone="muted">
          {member.email}
        </AppText>
        <AppText variant="caption" tone="muted">
          {[
            t("mobile.admin.support.memberSince", "Member since {date}", { date: t.date(member.memberSince, { dateStyle: "medium" }) }),
            t.plural("mobile.admin.support.otherTickets", member.otherTickets, { one: "{count} other ticket", other: "{count} other tickets" }),
          ].join(" · ")}
        </AppText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {canSeeMember ? (
            <Button
              title={t("mobile.admin.support.openMember", "Member page")}
              icon="open-in-new"
              size="sm"
              variant="ghost"
              color={a.text}
              onPress={() => router.push({ pathname: "/admin/users/[id]", params: { id: member.id } })}
            />
          ) : null}
          {member.otherTickets > 0 ? (
            <Button
              title={t("mobile.admin.support.theirTickets", "Their other tickets")}
              icon="list"
              size="sm"
              variant="ghost"
              color={a.text}
              onPress={() => router.push({ pathname: "/admin/support", params: { q: member.email, filter: "ALL" } })}
            />
          ) : null}
        </View>
      </Card>

      {/* The conversation */}
      <Card>
        <AppText variant="cardTitle">{t("mobile.admin.support.conversationTitle", "Conversation ({count})", { count: t.number(messages.length) })}</AppText>
        {messages.length ? (
          <View>
            {messages.map((m, i) => (
              <ThreadMessage key={m.id} message={m} side={m.authorType === "ADMIN" ? "right" : "left"} joined={sameAuthorAbove(messages, i)} />
            ))}
          </View>
        ) : (
          <AppText tone="muted">{t("mobile.admin.support.noMessages", "No messages yet.")}</AppText>
        )}
      </Card>

      {/* Reply or staff note */}
      <Card color={internal ? statusColors.warning : undefined} style={internal ? { backgroundColor: alpha(statusColors.warning, "14") } : undefined}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="label">{t("mobile.admin.support.internalLabel", "Staff-only note")}</AppText>
            <AppText variant="caption" tone="muted">
              {internal
                ? t("mobile.admin.support.internalOn", "Only the team sees it. The member isn't told and the status stays as it is.")
                : t("mobile.admin.support.internalOff", "Off: the member reads your reply and gets a notification.")}
            </AppText>
          </View>
          <Toggle value={internal} onValueChange={setInternal} accessibilityLabel={t("mobile.admin.support.internalLabel", "Staff-only note")} />
        </View>
        <TextField
          label={internal ? t("mobile.admin.support.noteField", "Note for the team") : t("mobile.admin.support.replyField", "Reply to {name}", { name: member.name })}
          value={body}
          onChangeText={(v) => setBody(v.slice(0, BODY_MAX))}
          multiline
          placeholder={
            internal
              ? t("mobile.admin.support.notePlaceholder", "What you checked, what's next…")
              : t("mobile.admin.support.replyPlaceholder", "They see you as “<first name> from World We Care”.")
          }
          hint={body.length > BODY_MAX - 500 ? `${t.number(body.length)} / ${t.number(BODY_MAX)}` : undefined}
          style={{ minHeight: 110 }}
        />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {internal ? (
            <Button
              title={t("mobile.admin.support.addNote", "Add note")}
              icon="lock-outline"
              size="sm"
              variant="tonal"
              color={sc.fill.warning}
              textColor={sc.text.warning}
              loading={busy}
              disabled={!text}
              onPress={() => send()}
            />
          ) : (
            <>
              <Button
                title={t("mobile.admin.support.sendReply", "Send reply")}
                icon="send"
                size="sm"
                loading={busy && !reply.variables?.status}
                disabled={!text || busy}
                onPress={() => send()}
              />
              <Button
                title={t("mobile.admin.support.sendResolve", "Send and resolve")}
                icon="check-circle"
                size="sm"
                variant="tonal"
                color={sc.fill.success}
                textColor={sc.text.success}
                loading={busy && reply.variables?.status === "RESOLVED"}
                disabled={!text || busy}
                onPress={() => send("RESOLVED")}
              />
            </>
          )}
        </View>
        {internal ? null : (
          <AppText variant="caption" tone="muted">
            {[
              finished
                ? t("mobile.admin.support.replyHintFinished", "“Send reply” opens it again as “Waiting for member”.")
                : t("mobile.admin.support.replyHint", "“Send reply” sets it to “Waiting for member”."),
              ticket.assignedTo ? null : t("mobile.admin.support.replyTakes", "Replying assigns it to you."),
            ]
              .filter(Boolean)
              .join(" ")}
          </AppText>
        )}
      </Card>

      {/* History */}
      <Card>
        <AppText variant="cardTitle">{t("mobile.admin.support.historyTitle", "History")}</AppText>
        {history.length === 0 ? <AppText tone="muted">{t("mobile.admin.support.noHistory", "No changes yet.")}</AppText> : null}
        {history.map(historyRow)}
      </Card>
    </Page>
  );
}
