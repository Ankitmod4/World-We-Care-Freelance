import { useState } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useQueryClient } from "@tanstack/react-query";
import { adminKey, useAdminCan, useAdminMutation, useAdminQuery, verificationsAdmin } from "@/features/admin";
import {
  common as COMMON,
  core as CORE,
  decisions as DECISIONS,
  documents as DOCS,
  events as EVENTS,
  fields as FIELDS,
  kinds as KINDS,
  options as OPTIONS,
  statuses as STATUSES,
} from "@/features/verification/labels";
import { buildUrl, isApiError } from "@/lib/api";
import { useT, type TFunction } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Avatar, Button, type ButtonProps, Card, Chip, ErrorView, Icon, type IconName, LoadingView, Page, promptText, StatusPill, TextField, toast } from "@/ui";
import type { Verification as V } from "@/types/api-types";

/**
 * Each kind's own questions, in the server's order. Keep in step with
 * VERIFICATION_CONFIG in worldwecare.com/src/lib/verification-kinds.ts.
 */
const FIELD_ORDER: Record<V.Kind, readonly string[]> = {
  RESPONDER: ["training", "yearsExperience", "organization", "skills", "availability"],
  TEACHER: ["subjects", "teachingLanguages", "qualifications", "yearsExperience", "worksWithChildren", "introVideoUrl"],
  ORGANIZATION: ["orgName", "orgType", "registrationNumber", "website", "contactRole"],
};
/** select / multiselect questions: their values are option keys. */
const OPTION_FIELDS = new Set(["training", "availability", "orgType"]);
const URL_FIELDS = new Set(["introVideoUrl", "website"]);

/** The applicant reads these messages; the server wants at least 5 characters. */
const NEEDS_MESSAGE = new Set<V.Decision>(["REJECT", "REQUEST_INFO", "SUSPEND", "REJECT_UPDATE"]);
const MIN_MESSAGE = 5;
const MAX_TEXT = 3000;

const STATUS_COLOR: Record<V.Status, string> = {
  DRAFT: statusColors.neutral,
  SUBMITTED: statusColors.warning,
  NEEDS_INFO: statusColors.neutral,
  APPROVED: statusColors.success,
  REJECTED: statusColors.danger,
  SUSPENDED: statusColors.danger,
};

const KIND_EMOJI: Record<V.Kind, string> = { RESPONDER: "🚑", TEACHER: "🎓", ORGANIZATION: "🏛️" };

const EVENT_ICON: Record<V.EventType, IconName> = {
  SUBMITTED: "send",
  WITHDRAWN: "undo",
  INFO_REQUESTED: "info-outline",
  APPROVED: "verified-user",
  REJECTED: "highlight-off",
  SUSPENDED: "pause-circle-outline",
  REINSTATED: "play-circle-outline",
  UPDATE_SUBMITTED: "send",
  UPDATE_APPROVED: "verified-user",
  UPDATE_REJECTED: "highlight-off",
  NOTE: "lock-outline",
};

/** The answer as text, or null when it wasn't given. */
function answerText(key: string, v: unknown, t: TFunction): string | null {
  if (v === undefined || v === null || v === "") return null;
  const opt = (x: unknown) => {
    const m = OPTION_FIELDS.has(key) ? OPTIONS[String(x)] : undefined;
    return m ? t.msg(m) : String(x);
  };
  if (Array.isArray(v)) return v.length ? v.map(opt).join(", ") : null;
  if (typeof v === "boolean") return t.msg(v ? COMMON.yes : COMMON.no);
  if (typeof v === "number") return t.number(v);
  return opt(v);
}

/** "1990-05-04" → "4 May 1990 (age 36)", read as a calendar day (no time-zone shift). */
function birthDate(iso: string, t: TFunction): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  const now = new Date();
  const age = now.getFullYear() - y - (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d) ? 1 : 0);
  return t("mobile.admin.verify.birthWithAge", "{date} (age {age})", { date: t.date(new Date(y, m - 1, d), { dateStyle: "medium" }), age: t.number(age) });
}

function fileSize(bytes: number, t: TFunction): string {
  if (bytes < 1024) return t("mobile.admin.verify.sizeBytes", "{size} B", { size: t.number(bytes) });
  if (bytes < 1024 * 1024) return t("mobile.admin.verify.sizeKb", "{size} KB", { size: t.number(Math.round(bytes / 1024)) });
  return t("mobile.admin.verify.sizeMb", "{size} MB", { size: t.number(bytes / (1024 * 1024), { maximumFractionDigits: 1 }) });
}

/** One answer: the question above, the answer under it. */
function Answer({ label, value, onPress }: { label: string; value: string; onPress?: () => void }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ gap: spacing.xxs, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft }}>
      <AppText variant="caption" tone="muted">
        {label}
      </AppText>
      {onPress ? (
        <AppText tone="brand" onPress={onPress} accessibilityRole="link" style={{ textDecorationLine: "underline" }}>
          {value}
        </AppText>
      ) : (
        <AppText selectable>{value}</AppText>
      )}
    </View>
  );
}

export default function AdminVerificationDetail() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const a = useArea("admin");
  const canSeeMember = useAdminCan("members");
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const key = adminKey("verification", id);
  const q = useAdminQuery(key, () => verificationsAdmin.get(id));
  const qc = useQueryClient();
  const [note, setNote] = useState("");

  // Both answer with the whole application: put it straight into the cache.
  const decide = useAdminMutation(
    (b: V.AdminDecisionRequest) =>
      verificationsAdmin.decide(id, b).catch((e: unknown) => {
        // Someone else may have acted on it already: show where it stands now.
        if (isApiError(e) && (e.status === 400 || e.status === 409)) void q.refetch();
        throw e;
      }),
    {
      success: (r) => t("mobile.admin.verify.decided", "Saved. It's now: {status}", { status: t.msg(STATUSES[r.item.status ?? "DRAFT"].label) }),
      invalidate: [["admin", "verifications"], ["admin", "dashboard"]],
      onSuccess: (r) => qc.setQueryData(key, r),
    },
  );
  const addNote = useAdminMutation((text: string) => verificationsAdmin.note(id, { note: text }), {
    success: t("mobile.admin.verify.noteAdded", "Note added"),
    invalidate: [],
    onSuccess: (r) => {
      qc.setQueryData(key, r);
      setNote("");
    },
  });
  // A 5-minute signed link (recorded in the audit log); the browser needs no cookie.
  const link = useAdminMutation((documentId: string) => verificationsAdmin.documentLink(documentId), {
    invalidate: [],
    onSuccess: (r) => void WebBrowser.openBrowserAsync(/^https?:\/\//i.test(r.url) ? r.url : buildUrl(r.url)),
  });

  if (q.isPending) return <LoadingView />;
  const d = q.data;
  if (!d) return <ErrorView error={q.error} onRetry={() => q.refetch()} />;
  const { item, user } = d;
  const status: V.Status = item.status ?? "DRAFT";
  const isOrg = item.kind === "ORGANIZATION";
  const title = (isOrg && item.details.orgName) || item.legalName || user.displayName;
  const statusLabel = t.msg(STATUSES[status].label);
  const required = new Set(item.requiredDocuments);
  const missingDocs = item.requiredDocuments.filter((type) => !item.documents.some((doc) => doc.type === type));
  const history = [...item.events].reverse();
  const busy = decide.isPending;

  const run = async (decision: V.Decision) => {
    const needs = NEEDS_MESSAGE.has(decision);
    const label = t.msg(DECISIONS[decision].label);
    let initial = "";
    for (;;) {
      const text = await promptText({
        title: t("mobile.admin.verify.decideTitle", "{action}: {name}", { action: label, name: title }),
        message: t.msg(DECISIONS[decision].prompt),
        confirmText: label,
        required: needs,
        destructive: decision === "REJECT" || decision === "SUSPEND",
        maxLength: MAX_TEXT,
        initial,
      });
      if (text === null) return;
      const message = text.trim();
      if (needs && message.length < MIN_MESSAGE) {
        toast(t("mobile.admin.verify.messageTooShort", "Write at least {min} characters. The applicant reads this.", { min: t.number(MIN_MESSAGE) }), "error");
        initial = text;
        continue;
      }
      decide.mutate({ decision, ...(message ? { message } : {}) });
      return;
    }
  };

  const decisionButton = (decision: V.Decision) => {
    const look: Pick<ButtonProps, "icon" | "variant" | "color" | "textColor"> =
      decision === "APPROVE"
        ? { icon: "check", color: statusColors.success }
        : decision === "REINSTATE"
          ? { icon: "play-circle-outline", color: statusColors.success }
          : decision === "REQUEST_INFO"
            ? { icon: "info-outline", variant: "tonal", color: a.color, textColor: a.text }
            : decision === "REJECT"
              ? { icon: "close", variant: "danger" }
              : { icon: "pause-circle-outline", variant: "danger" };
    return <Button key={decision} title={t.msg(DECISIONS[decision].label)} size="sm" {...look} disabled={busy} onPress={() => void run(decision)} />;
  };

  const accountState = user.isBanned
    ? { label: t("mobile.admin.userState.banned", "Banned"), color: statusColors.danger }
    : !user.isActive
      ? { label: t("mobile.admin.userState.deactivated", "Deactivated"), color: statusColors.neutral }
      : { label: t("mobile.admin.userState.active", "Active"), color: statusColors.success };

  const kindAnswers = [...FIELD_ORDER[item.kind], ...Object.keys(item.details).filter((k) => !FIELD_ORDER[item.kind].includes(k))]
    .map((k) => {
      const raw = (item.details as Record<string, unknown>)[k];
      const value = answerText(k, raw, t);
      return value === null ? null : { key: k, label: FIELDS[k] ? t.msg(FIELDS[k].label) : k, value, url: URL_FIELDS.has(k) && typeof raw === "string" && /^https?:\/\//i.test(raw) ? raw : null };
    })
    .filter((x) => x !== null);

  // An approved member's update: only the answers it changes.
  const upd = item.update;
  const updateAnswers = upd?.details
    ? Object.keys(upd.details)
        .filter((k) => JSON.stringify((upd.details as Record<string, unknown>)[k] ?? null) !== JSON.stringify((item.details as Record<string, unknown>)[k] ?? null))
        .map((k) => ({ key: k, label: FIELDS[k] ? t.msg(FIELDS[k].label) : k, value: answerText(k, (upd.details as Record<string, unknown>)[k], t) ?? "—" }))
    : [];

  return (
    <Page area="admin" title={title} subtitle={t.msg(KINDS[item.kind].title)} back>
      <Card color={STATUS_COLOR[status]} tinted>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
          <StatusPill label={statusLabel} color={STATUS_COLOR[status]} />
          <StatusPill emoji={KIND_EMOJI[item.kind]} label={t.msg(KINDS[item.kind].short)} color={a.color} />
        </View>
        <AppText variant="caption" tone="muted">
          {[
            item.createdAt ? t("mobile.admin.verify.started", "Started {date}", { date: t.date(item.createdAt) }) : null,
            item.submittedAt ? t("mobile.admin.verify.sentOn", "sent {date} ({when})", { date: t.date(item.submittedAt), when: timeAgo(item.submittedAt) }) : null,
            item.decidedAt ? t("mobile.admin.verify.decidedOn", "decided {date}", { date: t.date(item.decidedAt) }) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </AppText>
        {item.decisionNote ? (
          <View style={{ gap: spacing.xxs }}>
            <AppText variant="caption" tone="muted">
              {t("mobile.admin.verify.lastMessage", "Last message to the applicant")}
            </AppText>
            <AppText selectable>{item.decisionNote}</AppText>
          </View>
        ) : null}
        {d.allowedActions.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>{d.allowedActions.map(decisionButton)}</View>
        ) : (
          <AppText variant="caption" tone="muted">
            {t("mobile.admin.verify.noActions", "Nothing to decide right now.")}
          </AppText>
        )}
      </Card>

      <Card>
        <AppText variant="cardTitle">{t("mobile.admin.verify.applicant", "Applicant")}</AppText>
        <Pressable
          onPress={canSeeMember ? () => router.push({ pathname: "/admin/users/[id]", params: { id: user.id } }) : undefined}
          disabled={!canSeeMember}
          accessibilityRole={canSeeMember ? "button" : undefined}
          accessibilityLabel={`${user.displayName}, ${user.email}, ${accountState.label}`}
          accessibilityHint={canSeeMember ? t("mobile.admin.verify.openMemberHint", "Opens the member's account") : undefined}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.md, opacity: pressed ? 0.7 : 1 })}
        >
          <Avatar uri={user.avatarUrl} name={user.displayName} size={52} color={a.color} />
          <View style={{ flex: 1, gap: spacing.xxs }}>
            <AppText style={{ fontWeight: "700" }}>{user.displayName}</AppText>
            <AppText variant="caption" tone="muted">
              {user.email}
            </AppText>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
              <StatusPill label={accountState.label} color={accountState.color} />
              <AppText variant="caption" tone="muted">
                {t("mobile.admin.verify.joined", "Joined {date}", { date: t.date(user.joinedAt) })}
              </AppText>
            </View>
          </View>
          {canSeeMember ? <Icon name="chevron-right" size={20} color={colors.textSubtle} /> : null}
        </Pressable>
        {d.otherApplications.length ? (
          <View style={{ gap: spacing.sm }}>
            <AppText variant="caption" tone="muted">
              {t("mobile.admin.verify.otherApplications", "Their other applications")}
            </AppText>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {d.otherApplications.map((o) => (
                <Chip
                  key={o.id}
                  emoji={KIND_EMOJI[o.kind]}
                  label={`${t.msg(KINDS[o.kind].short)} · ${t.msg(STATUSES[o.status].label)}`}
                  color={a.color}
                  textColor={a.text}
                  onPress={() => router.push({ pathname: "/admin/verifications/[id]", params: { id: o.id } })}
                />
              ))}
            </View>
          </View>
        ) : null}
      </Card>

      {upd ? (
        <Card color={statusColors.warning} tinted>
          <AppText variant="cardTitle">
            {upd.submittedAt ? t("mobile.admin.verify.updateWaiting", "Update waiting for review") : t("mobile.admin.verify.updateDraft", "Update in progress (not sent yet)")}
          </AppText>
          <AppText variant="caption" tone="muted">
            {t(
              "mobile.admin.verify.updateHint",
              "They stay verified while you review this. Approving it replaces their answers and keeps the new documents (marked New); turning it down discards both.",
            )}
          </AppText>
          {upd.about !== null && upd.about !== item.about ? (
            <Answer label={t.msg(isOrg ? CORE.aboutOrganization.label : CORE.about.label)} value={upd.about || "—"} />
          ) : null}
          {updateAnswers.map(({ key: k, label, value }) => (
            <Answer key={k} label={label} value={value} />
          ))}
        </Card>
      ) : null}

      <Card>
        <AppText variant="cardTitle">{t("mobile.admin.verify.answers", "Answers")}</AppText>
        <Answer label={t.msg(isOrg ? CORE.legalNameOrganization.label : CORE.legalName.label)} value={item.legalName || "—"} />
        {item.dateOfBirth ? <Answer label={t.msg(CORE.dateOfBirth.label)} value={birthDate(item.dateOfBirth, t)} /> : null}
        <Answer label={t.msg(CORE.countryId.label)} value={item.countryName ?? "—"} />
        <Answer label={t.msg(isOrg ? CORE.aboutOrganization.label : CORE.about.label)} value={item.about || "—"} />
        {kindAnswers.map(({ key: k, label, value, url }) => (
          <Answer key={k} label={label} value={value} onPress={url ? () => void WebBrowser.openBrowserAsync(url) : undefined} />
        ))}
      </Card>

      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Icon name="lock" size={18} color={a.text} />
          <AppText variant="cardTitle" style={{ flex: 1 }}>
            {t.msg(COMMON.documents)}
          </AppText>
        </View>
        {item.documents.length === 0 ? <AppText tone="muted">{t("mobile.admin.verify.noDocuments", "No documents uploaded.")}</AppText> : null}
        {item.documents.map((doc) => (
          <View key={doc.id} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft }}>
            <Icon name={doc.mime.startsWith("image/") ? "image" : "description"} size={22} color={a.text} />
            <View style={{ flex: 1, gap: spacing.xxs }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
                <AppText style={{ fontWeight: "600" }}>{DOCS[doc.type] ? t.msg(DOCS[doc.type].label) : doc.type}</AppText>
                {required.has(doc.type) ? <StatusPill label={t.msg(COMMON.required)} color={statusColors.warning} /> : null}
                {doc.pending ? <StatusPill label={t("mobile.admin.verify.docNew", "New, part of the update")} color={statusColors.gold} /> : null}
              </View>
              {doc.label ? <AppText selectable>{doc.label}</AppText> : null}
              <AppText variant="caption" tone="muted">
                {`${doc.originalName} · ${fileSize(doc.bytes, t)} · ${timeAgo(doc.createdAt)}`}
              </AppText>
            </View>
            <Button
              title={t.msg(COMMON.open)}
              icon="open-in-new"
              size="sm"
              variant="tonal"
              color={a.color}
              textColor={a.text}
              loading={link.isPending && link.variables === doc.id}
              disabled={link.isPending}
              onPress={() => link.mutate(doc.id)}
            />
          </View>
        ))}
        {missingDocs.length ? (
          <AppText tone="danger">
            {t("mobile.admin.verify.missingDocs", "Missing: {list}", { list: missingDocs.map((type) => (DOCS[type] ? t.msg(DOCS[type].label) : type)).join(", ") })}
          </AppText>
        ) : null}
        <AppText variant="caption" tone="muted">
          {t("mobile.admin.verify.openRecorded", "Opening a document is recorded in the audit log. Each link works for 5 minutes. Don't download, screenshot or share them.")}
        </AppText>
      </Card>

      <Card>
        <AppText variant="cardTitle">{t.msg(COMMON.history)}</AppText>
        {history.length === 0 ? <AppText tone="muted">{t("mobile.admin.verify.noHistory", "Nothing recorded yet.")}</AppText> : null}
        {history.map((e) => {
          const internal = e.type === "NOTE";
          const who = e.by === "TEAM" ? (e.adminName ?? t.msg(COMMON.team)) : user.displayName;
          return (
            <View key={e.id} style={{ flexDirection: "row", gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft }}>
              <Icon name={EVENT_ICON[e.type] ?? "info-outline"} size={18} color={internal ? colors.textMuted : a.text} />
              <View style={{ flex: 1, gap: spacing.xxs }}>
                <AppText>
                  <AppText style={{ fontWeight: "700" }}>{EVENTS[e.type] ? t.msg(EVENTS[e.type]) : e.type}</AppText>
                  {` · ${who}`}
                </AppText>
                {e.message ? (
                  <AppText selectable tone={internal ? "muted" : "default"}>
                    {`“${e.message}”`}
                  </AppText>
                ) : null}
                <AppText variant="caption" tone="muted">
                  {internal ? `${t("mobile.admin.verify.teamOnly", "Team only")} · ` : ""}
                  {`${t.date(e.createdAt, { dateStyle: "medium", timeStyle: "short" })} · ${timeAgo(e.createdAt)}`}
                </AppText>
              </View>
            </View>
          );
        })}
      </Card>

      <Card>
        <TextField
          label={t("mobile.admin.verify.noteLabel", "Internal note")}
          hint={t("mobile.admin.verify.noteHint", "Only the team sees notes. The applicant never does.")}
          value={note}
          onChangeText={setNote}
          multiline
          maxLength={MAX_TEXT}
          style={{ minHeight: 88, textAlignVertical: "top", paddingVertical: spacing.md }}
        />
        <Button
          title={t("mobile.admin.verify.addNote", "Add note")}
          icon="edit-note"
          variant="tonal"
          color={a.color}
          textColor={a.text}
          disabled={note.trim().length < 2}
          loading={addNote.isPending}
          onPress={() => addNote.mutate(note.trim())}
          style={{ alignSelf: "flex-start" }}
        />
      </Card>
    </Page>
  );
}
