import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, Share, View, useWindowDimensions } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  activityAdmin,
  adminActionLabel,
  adminKey,
  emailTemplatesAdmin,
  ImageField,
  liveAdmin,
  readableDateTime,
  signalEmoji,
  signalText,
  useAdminCan,
  useAdminMutation,
  useAdminQuery,
  useEditForm,
  userState,
  usersAdmin,
} from "@/features/admin";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import {
  AppText,
  Avatar,
  Button,
  Card,
  Checkbox,
  Chip,
  Emoji,
  ErrorView,
  FormSection,
  GradientButton,
  GroupHeading,
  Icon,
  type IconName,
  LoadingView,
  Page,
  Pager,
  promptText,
  SegmentedControl,
  SelectField,
  StatTile,
  StatusPill,
  StickyBar,
  TextField,
  toast,
} from "@/ui";
import type { AdminCore } from "@/types/api-types";

/** Suspension lengths offered as chips; "custom" takes 1–365 typed days. */
const SUSPEND_DAYS = [1, 3, 7, 30] as const;

interface SuspendDraft {
  days: number | "custom";
  custom: string;
  reason: string;
}

interface Form {
  displayName: string;
  email: string;
  anonymousByDefault: boolean;
  avatarUrl: string | null;
}

/** Activity type -> icon (the member's own timeline). */
const ACTIVITY_ICON: Record<AdminCore.AdminUserActivity["type"], IconName> = {
  SIGNED_UP: "person-add-alt",
  SIGNED_IN: "login",
  SIGN_IN_FAILED: "gpp-maybe",
  EMAIL_VERIFIED: "mark-email-read",
  PASSWORD_CHANGED: "lock-reset",
  PROFILE_UPDATED: "edit",
  ADMIN_ACTION: "admin-panel-settings",
};

/** Free-form audit `meta` -> "key: value" pairs (nested values as compact JSON). */
function metaPairs(meta: unknown): [string, string][] {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return [];
  return Object.entries(meta as Record<string, unknown>)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => [k, typeof v === "object" ? JSON.stringify(v) : String(v)]);
}

function isAdminEntry(x: AdminCore.AdminUserActivity | AdminCore.AdminActionEntry): x is AdminCore.AdminActionEntry {
  return "action" in x;
}

export default function AdminUserDetail() {
  const { colors, spacing, radius } = useTheme();
  const { width } = useWindowDimensions();
  const t = useT();
  const canAudit = useAdminCan("auditLog");
  const [suspending, setSuspending] = useState<SuspendDraft | null>(null);
  const canManageAccount = useAdminCan("memberAccounts");
  // A role may let someone see members without managing them (Finance Admin).
  const canManage = useAdminCan("manageMembers");
  const canSuspend = useAdminCan("suspendMembers");
  const canLive = useAdminCan("live");
  const a = useArea("social");
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const key = adminKey("user", id);
  const user = useAdminQuery(key, () => usersAdmin.get(id));
  const [feed, setFeed] = useState<"user" | "admin">("user");
  const [page, setPage] = useState(1);
  const activity = useAdminQuery(adminKey("user-activity", id, feed, page), () => usersAdmin.activity(id, { kind: feed, page, perPage: 15 }));
  const templates = useAdminQuery(adminKey("email-templates"), emailTemplatesAdmin.list, canManage);
  const [templateSlug, setTemplateSlug] = useState("");
  const [vars, setVars] = useState<Record<string, string>>({});
  const templateId = templates.data?.items.find((x) => x.slug === templateSlug)?.id ?? "";
  // The chosen template's {{variables}}, so the admin can fill or override them (blank = server default).
  const tplDetail = useAdminQuery(adminKey("email-template", templateId), () => emailTemplatesAdmin.get(templateId), !!templateId);
  const tplVars = tplDetail.data?.item.variables ?? [];
  // Their unusual-activity flag, if any (members.manage; a 403 just leaves the card out).
  const flag = useAdminQuery(adminKey("activity", "user", id), () => activityAdmin.list({ status: "ALL", userId: id }), canManage && !!id);
  const flagItem = flag.data?.items[0];
  const u = user.data?.item;

  const loaded = useMemo<Form | undefined>(() => (u ? { displayName: u.displayName, email: u.email, anonymousByDefault: u.anonymousByDefault, avatarUrl: u.avatarUrl } : undefined), [u]);
  const { values: f, set, dirty, markSaved, leave } = useEditForm<Form>({ displayName: "", email: "", anonymousByDefault: false, avatarUrl: null }, loaded);

  const invalidate = [key, ["admin", "users"], ["admin", "user-activity", id]];
  const save = useAdminMutation((b: AdminCore.AdminUserUpdateRequest) => usersAdmin.update(id, b), { success: t("mobile.admin.users.saved", "Member saved"), invalidate, onSuccess: markSaved });
  const status = useAdminMutation((b: AdminCore.AdminUserStatusRequest) => usersAdmin.status(id, b), {
    success: (r) => t("mobile.admin.users.statusChanged", "{name}: {state}.", { name: r.item.displayName, state: userState(r.item).label.toLowerCase() }),
    invalidate: [...invalidate, ["admin", "audit-log"]],
    onSuccess: () => setSuspending(null),
  });
  const reset = useAdminMutation(() => usersAdmin.resetPassword(id), {
    success: (r) => (r.manualLink ? t("mobile.admin.users.resetLinkReady", "Reset link created") : t("mobile.admin.users.resetSent", "Password-reset email sent")),
    invalidate,
    // Email is switched off: the server hands the link to an admin instead, to pass on through support.
    onSuccess: (r) => {
      if (!r.manualLink) return;
      const link = r.manualLink;
      void confirmAction({
        title: t("mobile.admin.users.resetLinkTitle", "Email is off: give them this link"),
        message: t("mobile.admin.users.resetLinkMessage", "Check you're talking to the real member, then send them this link another way. It works once and expires in {minutes} minutes.\n\n{link}", { minutes: r.expiresInMinutes ?? 10, link }),
        confirmText: t("mobile.admin.users.resetLinkShare", "Share link"),
        cancelText: t("mobile.admin.users.resetLinkDone", "Done"),
      }).then((share) => {
        if (share) void Share.share({ message: link }).catch(() => {});
      });
    },
  });
  const send = useAdminMutation((b: AdminCore.AdminUserSendEmailRequest) => usersAdmin.sendEmail(id, b), { success: t("mobile.admin.users.emailSent", "Email sent"), invalidate, onSuccess: () => setVars({}) });
  const streaming = useAdminMutation((allowed: boolean) => liveAdmin.setOwner(id, { allowed }), {
    success: (r) =>
      r.ended
        ? t.plural("mobile.admin.users.streamingBlockedEnded", r.ended, { one: "Streaming blocked. {count} live stream ended.", other: "Streaming blocked. {count} live streams ended." })
        : t("mobile.admin.users.streamingUpdated", "Streaming access updated."),
    invalidate: [key, ["admin", "live"]],
  });
  const remove = useAdminMutation((reason: string) => usersAdmin.remove(id, { reason }), { success: t("mobile.admin.users.deleted", "Member deleted."), invalidate: [["admin", "users"]], onSuccess: () => router.replace("/admin/users") });

  if (user.isPending) return <LoadingView />;
  if (!u) return <ErrorView error={user.error} onRetry={() => user.refetch()} />;

  const st = userState(u);
  const nameErr = f.displayName.trim().length < 2 || f.displayName.trim().length > 40 ? t("mobile.admin.users.nameLength", "Name must be 2–40 characters.") : null;
  const emailErr = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim()) ? t("mobile.admin.users.emailInvalid", "Enter a valid email.") : null;
  const blocker = nameErr ?? emailErr;

  const ban = async () => {
    const reason = await promptText({ maxLength: 2000, title: t("mobile.admin.users.banTitle", "Ban {name}?", { name: u.displayName }), message: t("mobile.admin.users.banMessage", "They are signed out and can't sign in. The reason is kept for the team (they don't see it)."), confirmText: t("mobile.admin.users.ban", "Ban"), destructive: true, required: true });
    if (reason) status.mutate({ action: "ban", reason });
  };
  const deactivate = async () => {
    const reason = await promptText({ maxLength: 2000, title: t("mobile.admin.users.deactivateTitle", "Deactivate {name}?", { name: u.displayName }), message: t("mobile.admin.users.deactivateMessage", "They are signed out until you reactivate them. Reason (optional):"), confirmText: t("mobile.admin.users.deactivate", "Deactivate"), destructive: true });
    if (reason !== null) status.mutate({ action: "deactivate", reason: reason || undefined });
  };
  const del = async () => {
    // Strong confirmation: the admin types the member's email.
    const typed = await promptText({
      title: t("mobile.admin.users.deleteTitle", "Delete {name} permanently?", { name: u.displayName }),
      message: t("mobile.admin.users.deleteTypeEmail", "This deletes the account and everything they wrote. It can't be undone. Type their email ({email}) to confirm.", { email: u.email }),
      placeholder: u.email,
      confirmText: t("mobile.admin.users.continue", "Continue"),
      destructive: true,
      required: true,
      multiline: false,
    });
    if (typed === null) return;
    if (typed.trim().toLowerCase() !== u.email.toLowerCase()) {
      toast(t("mobile.admin.users.deleteEmailMismatch", "That isn't their email — nothing was deleted."), "error");
      return;
    }
    const reason = await promptText({
      maxLength: 2000,
      title: t("mobile.admin.users.deleteReasonTitle", "Reason for the audit log"),
      message: t("mobile.admin.users.deleteReasonMessage", "Optional. Kept for the team; the member isn't told."),
      confirmText: t("mobile.admin.users.deleteForever", "Delete forever"),
      destructive: true,
    });
    if (reason !== null) remove.mutate(reason.trim());
  };
  const sendReset = async () => {
    if (
      await confirmAction({
        title: t("mobile.admin.users.resetConfirmTitle", "Email a password-reset link?"),
        message: t("mobile.admin.users.resetConfirmMessage", "{email} gets a link valid for 10 minutes. Any earlier reset link stops working.", { email: u.email }),
        confirmText: t("mobile.admin.users.send", "Send"),
      })
    )
      reset.mutate(undefined);
  };
  const sendTemplate = async () => {
    if (!templateSlug) return;
    const variables = Object.fromEntries(Object.entries(vars).filter(([k, v]) => tplVars.includes(k) && v.trim()));
    if (await confirmAction({ title: t("mobile.admin.users.sendConfirmTitle", "Send this email?"), message: t("mobile.admin.users.sendConfirmMessage", "“{template}” goes to {email}.", { template: templates.data?.items.find((x) => x.slug === templateSlug)?.name ?? "", email: u.email }), confirmText: t("mobile.admin.users.send", "Send") }))
      send.mutate({ templateSlug, ...(Object.keys(variables).length ? { variables } : {}) });
  };

  const sd = suspending;
  const suspendDays = sd ? (sd.days === "custom" ? Number(sd.custom.trim()) : sd.days) : 0;
  const suspendError = sd
    ? !Number.isInteger(suspendDays) || suspendDays < 1 || suspendDays > 365
      ? t("mobile.admin.security.daysInvalid", "Enter a whole number of days from 1 to 365.")
      : !sd.reason.trim()
        ? t("mobile.admin.security.reasonRequired", "Give a reason. It's kept for the team.")
        : null
    : null;
  const suspend = async () => {
    if (!sd || suspendError) return;
    const reason = sd.reason.trim();
    if (
      await confirmAction({
        title: t.plural("mobile.admin.security.suspendConfirmTitle", suspendDays, { one: "Suspend {name} for {count} day?", other: "Suspend {name} for {count} days?" }, { name: u.displayName }),
        message: t("mobile.admin.security.suspendConfirmMessage", "They are signed out everywhere now and can't sign in until it ends. Their posts and comments stay up."),
        confirmText: t("mobile.admin.security.suspend", "Suspend"),
        destructive: true,
      })
    )
      status.mutate({ action: "suspend", days: suspendDays, reason });
  };
  const unsuspend = async () => {
    const reason = await promptText({
      maxLength: 2000,
      title: t("mobile.admin.security.unsuspendTitle", "End {name}'s suspension?", { name: u.displayName }),
      message: t("mobile.admin.security.unsuspendMessage", "They can sign in again straight away. Reason (optional):"),
      confirmText: t("mobile.admin.security.unsuspend", "End suspension"),
    });
    if (reason !== null) status.mutate({ action: "unsuspend", reason: reason.trim() || undefined });
  };

  const blockStreaming = async () => {
    if (await confirmAction({ title: t("mobile.admin.users.blockStreamingTitle", "Stop {name} from going live?", { name: u.displayName }), message: t("mobile.admin.users.blockStreamingMessage", "Any broadcast they're running ends now. They aren't notified."), confirmText: t("mobile.admin.users.block", "Block"), destructive: true }))
      streaming.mutate(false);
  };

  const body: AdminCore.AdminUserUpdateRequest = {
    displayName: f.displayName.trim(),
    email: f.email.trim().toLowerCase(),
    anonymousByDefault: f.anonymousByDefault,
    ...(f.avatarUrl !== u.avatarUrl ? { avatarUrl: f.avatarUrl } : {}),
  };

  return (
    <Page
      area="social"
      title={u.displayName}
      subtitle={u.email}
      back
      onBack={() => void leave()}
      footer={
        dirty && canManage ? (
          <StickyBar status={blocker ?? (f.email.trim().toLowerCase() !== u.email ? t("mobile.admin.users.emailChangeWarning", "Changing the email un-confirms it") : t("mobile.admin.users.readyToSave", "Ready to save"))} statusTone={blocker ? "danger" : "success"}>
            <GradientButton title={t("mobile.admin.users.save", "Save member")} loadingTitle={t("mobile.admin.users.saving", "Saving…")} loading={save.isPending} disabled={!!blocker} gradient={[a.strong, a.deep]} onPress={() => save.mutate(body)} />
          </StickyBar>
        ) : undefined
      }
    >
      <Card color={st.color} tinted>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <Avatar uri={u.avatarUrl} name={u.displayName} size={56} color={a.color} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <StatusPill label={st.label} color={st.color} />
            <AppText variant="caption" tone="muted">
              {u.lastLoginAt
                ? t("mobile.admin.users.joinedLastSeen", "Joined {joined} · last seen {seen}", { joined: t.date(u.createdAt), seen: timeAgo(u.lastLoginAt) })
                : t("mobile.admin.users.joinedNeverSignedIn", "Joined {joined} · never signed in", { joined: t.date(u.createdAt) })}
              {u.emailVerifiedAt ? t("mobile.admin.users.emailConfirmedSuffix", " · email confirmed") : t("mobile.admin.users.emailNotConfirmedSuffix", " · email not confirmed")}
            </AppText>
            {u.banReason ? <AppText variant="caption" tone="danger">{t("mobile.admin.users.banReason", "Ban reason: {reason}", { reason: u.banReason })}</AppText> : null}
            {u.suspendedUntil ? (
              <AppText variant="caption" style={{ color: statusColors.warning, fontWeight: "700" }}>
                {t("mobile.admin.security.suspendedUntil", "Suspended until {date}", { date: readableDateTime(u.suspendedUntil) })}
              </AppText>
            ) : null}
            {u.suspendedUntil && u.suspendedReason ? (
              <AppText variant="caption" tone="muted">
                {t("mobile.admin.security.suspendedReason", "Reason: {reason}", { reason: u.suspendedReason })}
              </AppText>
            ) : null}
          </View>
        </View>
        {canManage ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {u.bannedAt ? (
            <Button title={t("mobile.admin.users.unban", "Unban")} icon="lock-open" size="sm" color={statusColors.success} disabled={status.isPending} onPress={() => status.mutate({ action: "unban" })} />
          ) : (
            <Button title={t("mobile.admin.users.ban", "Ban")} icon="block" variant="danger" size="sm" disabled={status.isPending} onPress={() => void ban()} />
          )}
          {/* A ban outranks a suspension: nothing to suspend while banned. */}
          {u.bannedAt ? null : u.suspendedUntil ? (
            <Button title={t("mobile.admin.security.unsuspend", "End suspension")} icon="lock-open" size="sm" color={statusColors.success} disabled={status.isPending} onPress={() => void unsuspend()} />
          ) : (
            <Button title={t("mobile.admin.security.suspend", "Suspend")} icon="hourglass-top" variant="secondary" size="sm" color={statusColors.warning} disabled={status.isPending} onPress={() => setSuspending({ days: 7, custom: "", reason: "" })} />
          )}
          {/* Unban also reactivates; "Reactivate" on a banned member would leave them blocked. */}
          {u.bannedAt ? null : u.isActive ? (
            <Button title={t("mobile.admin.users.deactivate", "Deactivate")} icon="pause-circle-outline" variant="secondary" size="sm" color={a.color} disabled={status.isPending} onPress={() => void deactivate()} />
          ) : (
            <Button title={t("mobile.admin.users.reactivate", "Reactivate")} icon="play-circle-outline" size="sm" color={statusColors.success} disabled={status.isPending} onPress={() => status.mutate({ action: "activate" })} />
          )}
          <Button title={t("mobile.admin.users.sendReset", "Send password reset")} icon="lock-reset" variant="tonal" size="sm" color={a.color} textColor={a.text} loading={reset.isPending} onPress={() => void sendReset()} />
        </View>
        ) : canSuspend && !u.bannedAt ? (
          // Roles that may suspend but not manage members (First Responders, Education, Confessions).
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {u.suspendedUntil ? (
              <Button title={t("mobile.admin.security.unsuspend", "End suspension")} icon="lock-open" size="sm" color={statusColors.success} disabled={status.isPending} onPress={() => void unsuspend()} />
            ) : (
              <Button title={t("mobile.admin.security.suspend", "Suspend")} icon="hourglass-top" variant="secondary" size="sm" color={statusColors.warning} disabled={status.isPending} onPress={() => setSuspending({ days: 7, custom: "", reason: "" })} />
            )}
          </View>
        ) : null}
        {canManage && !u.bannedAt ? (
          <AppText variant="caption" tone="muted">
            {t("mobile.admin.security.suspendVsBan", "A suspension ends by itself after the days you pick; a ban lasts until someone lifts it. Both sign the member out, and their content stays up.")}
          </AppText>
        ) : null}
        {canAudit ? (
          <Button
            title={t("mobile.admin.security.seeAuditHistory", "See their audit history")}
            icon="receipt-long"
            variant="ghost"
            size="sm"
            color={a.color}
            textColor={a.text}
            onPress={() => router.push({ pathname: "/admin/audit-log", params: { targetUserId: u.id, memberName: u.displayName } })}
            style={{ alignSelf: "flex-start" }}
          />
        ) : null}
      </Card>

      {flagItem ? (
        <Card
          color={flagItem.status === "OPEN" ? statusColors.warning : statusColors.neutral}
          onPress={() => router.push("/admin/activity")}
          accessibilityLabel={`${t("mobile.admin.activity.memberCardTitle", "Unusual activity")}. ${flagItem.signals.map(signalText).join(". ")}`}
        >
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
            <Icon name="report" size={18} color={flagItem.status === "OPEN" ? statusColors.warning : colors.textMuted} />
            <AppText variant="cardTitle" style={{ flex: 1 }}>
              {t("mobile.admin.activity.memberCardTitle", "Unusual activity")}
            </AppText>
            <StatusPill
              label={flagItem.status === "OPEN" ? t("mobile.admin.activity.statusOpen", "Open") : t("mobile.admin.activity.statusReviewed", "Reviewed")}
              color={flagItem.status === "OPEN" ? statusColors.warning : statusColors.success}
            />
          </View>
          {flagItem.signals.map((s) => (
            <View key={s.kind} style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.xs }}>
              <Emoji size={15}>{signalEmoji(s.kind)}</Emoji>
              <AppText style={{ flex: 1 }}>{signalText(s)}</AppText>
            </View>
          ))}
          <AppText variant="caption" tone="muted">
            {t("mobile.admin.activity.memberCardHint", "Open the unusual activity list")}
          </AppText>
        </Card>
      ) : null}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <StatTile emoji="📈" value={u.activityCount} label={t("mobile.admin.users.activityEvents", "Activity events")} color={a.color} />
        <StatTile emoji="🙈" value={u.anonymousByDefault ? t("mobile.admin.users.on", "On") : t("mobile.admin.users.off", "Off")} label={t("mobile.admin.users.anonymousDefault", "Anonymous default")} color={a.color} />
      </View>

      {canManage ? (
      <FormSection step={1} title={t("mobile.admin.users.sectionProfile", "Profile")} color={a.strong}>
        <TextField label={t("mobile.admin.users.displayName", "Display name")} value={f.displayName} onChangeText={(v) => set("displayName", v)} maxLength={40} error={dirty ? (nameErr ?? undefined) : undefined} />
        <TextField label={t("mobile.admin.users.email", "Email")} value={f.email} onChangeText={(v) => set("email", v)} editable={canManageAccount} hint={canManageAccount ? undefined : t("mobile.admin.users.emailNeedsRole", "Your role can't change a member's email.")} autoCapitalize="none" keyboardType="email-address" error={dirty ? (emailErr ?? undefined) : undefined} />
        <Checkbox checked={f.anonymousByDefault} onChange={(c) => set("anonymousByDefault", c)} label={t("mobile.admin.users.postAnonymously", "Post anonymously by default")} />
        <ImageField label={t("mobile.admin.users.photo", "Profile photo")} value={f.avatarUrl} onChange={(url) => set("avatarUrl", url)} category="avatars" color={a.color} aspect={[1, 1]} hint={t("mobile.admin.users.photoHint", "Removing it here doesn't delete the old file.")} />
      </FormSection>
      ) : null}

      {canLive ? (
      <FormSection step={2} title={t("mobile.admin.users.sectionStreaming", "Live streaming")} hint={t("mobile.admin.users.streamingHint", "Blocking also ends any broadcast they have running.")} color={a.strong}>
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap", alignItems: "center" }}>
          <StatusPill label={u.canStream ? t("mobile.admin.users.canStream", "Can go live") : t("mobile.admin.users.streamingBlocked", "Blocked from going live")} color={u.canStream ? statusColors.success : statusColors.danger} />
          {u.canStream ? (
            <Button title={t("mobile.admin.users.blockStreaming", "Block streaming")} icon="videocam-off" variant="danger" size="sm" loading={streaming.isPending} onPress={() => void blockStreaming()} />
          ) : (
            <Button title={t("mobile.admin.users.allowStreaming", "Allow streaming")} icon="videocam" variant="tonal" size="sm" color={statusColors.success} loading={streaming.isPending} onPress={() => streaming.mutate(true)} />
          )}
        </View>
      </FormSection>
      ) : null}

      {canManage ? (
      <FormSection step={3} title={t("mobile.admin.users.sectionEmail", "Send an email")} color={a.strong}>
        <SelectField
          label={t("mobile.admin.users.template", "Template")}
          value={templateSlug}
          options={(templates.data?.items ?? []).filter((x) => x.enabled).map((x) => ({ value: x.slug, label: x.name, hint: x.subject }))}
          onChange={(v) => {
            setTemplateSlug(v);
            setVars({});
          }}
          placeholder={t("mobile.admin.users.chooseTemplate", "Choose a template")}
          searchable
        />
        {tplVars.length ? (
          <View style={{ gap: spacing.sm }}>
            <AppText variant="caption" tone="muted">
              {t("mobile.admin.users.variablesHint", "Fill in any {{variables}} you want to set. Blank ones use the defaults (their name, email, site name, links…).")}
            </AppText>
            {tplVars.map((v) => (
              <TextField key={v} label={`{{${v}}}`} value={vars[v] ?? ""} onChangeText={(x) => setVars((p) => ({ ...p, [v]: x }))} placeholder={t("mobile.admin.users.variableDefault", "Default")} autoCapitalize="none" />
            ))}
          </View>
        ) : null}
        <Button title={t("mobile.admin.users.sendEmail", "Send email")} icon="send" variant="tonal" color={a.color} textColor={a.text} disabled={!templateSlug} loading={send.isPending} onPress={() => void sendTemplate()} style={{ alignSelf: "flex-start" }} />
        <AppText variant="caption" tone="muted">
          {t("mobile.admin.users.templateLinksNote", "A {{resetLink}} in the template becomes a real link valid for 10 minutes (it replaces any earlier one). {{confirmLink}} works while their email isn't confirmed.")}
        </AppText>
      </FormSection>
      ) : null}

      <View style={{ gap: spacing.md }}>
        <SegmentedControl
          options={[
            { value: "user", label: t("mobile.admin.users.feedUser", "Their activity") },
            { value: "admin", label: t("mobile.admin.users.feedAdmin", "Admin actions") },
          ]}
          value={feed}
          onChange={(v) => {
            setFeed(v);
            setPage(1);
          }}
          color={a.strong}
        />
        <GroupHeading label={feed === "user" ? t("mobile.admin.users.activity", "Activity") : t("mobile.admin.users.auditLog", "Audit log")} count={activity.data?.total} color={a.text} />
        {activity.isPending ? (
          <LoadingView />
        ) : (
          (activity.data?.items ?? []).map((x) => (
            <View key={x.id} style={{ flexDirection: "row", gap: spacing.sm }}>
              <Icon name={isAdminEntry(x) ? "admin-panel-settings" : ACTIVITY_ICON[x.type]} size={18} color={a.color} />
              <View style={{ flex: 1 }}>
                {isAdminEntry(x) ? (
                  <AppText>
                    <AppText style={{ fontWeight: "700" }}>{x.admin?.displayName ?? t("mobile.admin.users.anAdmin", "An admin")}</AppText> · {adminActionLabel(x.action)}
                    {x.reason ? ` — “${x.reason}”` : ""}
                  </AppText>
                ) : (
                  <AppText>{x.message}</AppText>
                )}
                {metaPairs(x.meta).map(([k, v]) => (
                  <AppText key={k} variant="caption" tone="muted" selectable>
                    {k}: {v}
                  </AppText>
                ))}
                <AppText variant="caption" tone="muted">
                  {timeAgo(x.createdAt)}
                </AppText>
              </View>
            </View>
          ))
        )}
        {activity.data && activity.data.items.length === 0 ? <AppText tone="muted">{t("mobile.admin.users.activityEmpty", "Nothing recorded yet.")}</AppText> : null}
        {activity.data ? <Pager page={activity.data.page} pageCount={activity.data.totalPages} onPage={setPage} color={a.color} /> : null}
      </View>

      {canManageAccount ? (
      <Card color={statusColors.danger} tinted>
        <AppText variant="cardTitle">{t("mobile.admin.users.dangerZone", "Danger zone")}</AppText>
        <AppText variant="caption" tone="muted">
          {t("mobile.admin.users.dangerHint", "Deleting is permanent. Deactivating or banning is usually enough.")}
        </AppText>
        <View style={{ flexDirection: "row" }}>
          <Button title={t("mobile.admin.users.deleteMember", "Delete member")} icon="delete-forever" variant="danger" loading={remove.isPending} onPress={() => void del()} />
        </View>
      </Card>
      ) : null}

      <Modal visible={!!sd} transparent animationType="fade" onRequestClose={() => setSuspending(null)}>
        <Pressable
          style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: width >= 640 ? "center" : "flex-end", alignItems: "center" }}
          onPress={() => setSuspending(null)}
          accessible={false}
        >
          <Pressable onPress={() => undefined} accessible={false} style={{ width: "100%", maxWidth: 520, maxHeight: "90%", backgroundColor: colors.surface, borderRadius: radius.xxl, padding: spacing.lg }}>
            {sd ? (
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <AppText variant="section" style={{ flex: 1 }} accessibilityRole="header">
                    {t("mobile.admin.security.suspendTitle", "Suspend {name}", { name: u.displayName })}
                  </AppText>
                  <Pressable onPress={() => setSuspending(null)} accessibilityRole="button" accessibilityLabel={t("mobile.admin.security.close", "Close")} hitSlop={spacing.md}>
                    <Icon name="close" size={22} />
                  </Pressable>
                </View>
                <AppText variant="caption" tone="muted">
                  {t("mobile.admin.security.suspendIntro", "They are signed out everywhere and can't sign in until the suspension ends; then it lifts by itself. Their content stays up. Use a ban instead to block them until someone lifts it.")}
                </AppText>
                <AppText variant="label">{t("mobile.admin.security.howLong", "How long")}</AppText>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                  {SUSPEND_DAYS.map((n) => (
                    <Chip key={n} label={t.plural("mobile.admin.security.daysOption", n, { one: "{count} day", other: "{count} days" })} color={a.color} activeColor={a.strong} textColor={a.text} active={sd.days === n} onPress={() => setSuspending({ ...sd, days: n })} />
                  ))}
                  <Chip label={t("mobile.admin.security.daysCustom", "Custom")} color={a.color} activeColor={a.strong} textColor={a.text} active={sd.days === "custom"} onPress={() => setSuspending({ ...sd, days: "custom" })} />
                </View>
                {sd.days === "custom" ? (
                  <TextField
                    label={t("mobile.admin.security.customDays", "Number of days (1–365)")}
                    value={sd.custom}
                    onChangeText={(v) => setSuspending({ ...sd, custom: v.replace(/[^0-9]/g, "") })}
                    keyboardType="number-pad"
                    maxLength={3}
                  />
                ) : null}
                <TextField
                  label={t("mobile.admin.security.reason", "Reason")}
                  value={sd.reason}
                  onChangeText={(v) => setSuspending({ ...sd, reason: v })}
                  multiline
                  maxLength={2000}
                  hint={t("mobile.admin.security.reasonHint", "Required. Kept for the team and shown in the audit log.")}
                />
                {suspendError && (sd.reason || sd.custom) ? (
                  <AppText variant="caption" tone="danger">
                    {suspendError}
                  </AppText>
                ) : null}
                <GradientButton
                  title={t("mobile.admin.security.suspendSubmit", "Suspend member")}
                  loadingTitle={t("mobile.admin.security.suspending", "Suspending…")}
                  loading={status.isPending}
                  disabled={!!suspendError}
                  gradient={[statusColors.warning, statusColors.danger]}
                  onPress={() => void suspend()}
                />
              </ScrollView>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </Page>
  );
}
