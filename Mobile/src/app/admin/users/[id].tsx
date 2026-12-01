import { useMemo, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  adminKey,
  emailTemplatesAdmin,
  liveAdmin,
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
  ErrorView,
  FormSection,
  GradientButton,
  GroupHeading,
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
} from "@/ui";
import type { AdminCore } from "@/types/api-types";

interface Form {
  displayName: string;
  email: string;
  anonymousByDefault: boolean;
  removeAvatar: boolean;
}

function isAdminEntry(x: AdminCore.AdminUserActivity | AdminCore.AdminActionEntry): x is AdminCore.AdminActionEntry {
  return "action" in x;
}

export default function AdminUserDetail() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("social");
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const key = adminKey("user", id);
  const user = useAdminQuery(key, () => usersAdmin.get(id));
  const [feed, setFeed] = useState<"user" | "admin">("user");
  const [page, setPage] = useState(1);
  const activity = useAdminQuery(adminKey("user-activity", id, feed, page), () => usersAdmin.activity(id, { kind: feed, page, perPage: 15 }));
  const templates = useAdminQuery(adminKey("email-templates"), emailTemplatesAdmin.list);
  const [templateSlug, setTemplateSlug] = useState("");
  const u = user.data?.item;

  const loaded = useMemo<Form | undefined>(() => (u ? { displayName: u.displayName, email: u.email, anonymousByDefault: u.anonymousByDefault, removeAvatar: false } : undefined), [u]);
  const { values: f, set, dirty, markSaved, leave } = useEditForm<Form>({ displayName: "", email: "", anonymousByDefault: false, removeAvatar: false }, loaded);

  const invalidate = [key, ["admin", "users"], ["admin", "user-activity", id]];
  const save = useAdminMutation((b: AdminCore.AdminUserUpdateRequest) => usersAdmin.update(id, b), { success: t("mobile.admin.users.saved", "Member saved ✨"), invalidate, onSuccess: markSaved });
  const status = useAdminMutation((b: AdminCore.AdminUserStatusRequest) => usersAdmin.status(id, b), {
    success: (r) => t("mobile.admin.users.statusChanged", "{name}: {state}.", { name: r.item.displayName, state: userState(r.item).label.toLowerCase() }),
    invalidate,
  });
  const reset = useAdminMutation(() => usersAdmin.resetPassword(id), { success: t("mobile.admin.users.resetSent", "Password-reset email sent 📬"), invalidate });
  const send = useAdminMutation((slug: string) => usersAdmin.sendEmail(id, { templateSlug: slug }), { success: t("mobile.admin.users.emailSent", "Email sent 📬"), invalidate });
  const streaming = useAdminMutation((allowed: boolean) => liveAdmin.setOwner(id, { allowed }), {
    success: (r) =>
      r.ended
        ? t.plural("mobile.admin.users.streamingBlockedEnded", r.ended, { one: "Streaming blocked. {count} live stream ended.", other: "Streaming blocked. {count} live streams ended." })
        : t("mobile.admin.users.streamingUpdated", "Streaming access updated."),
    invalidate: [["admin", "live"]],
  });
  const remove = useAdminMutation((reason: string) => usersAdmin.remove(id, { reason }), { success: t("mobile.admin.users.deleted", "Member deleted."), invalidate: [["admin", "users"]], onSuccess: () => router.replace("/admin/users") });

  if (user.isPending) return <LoadingView />;
  if (!u) return <ErrorView error={user.error} onRetry={() => user.refetch()} />;

  const st = userState(u);
  const nameErr = f.displayName.trim().length < 2 || f.displayName.trim().length > 40 ? t("mobile.admin.users.nameLength", "Name must be 2–40 characters.") : null;
  const emailErr = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim()) ? t("mobile.admin.users.emailInvalid", "Enter a valid email.") : null;
  const blocker = nameErr ?? emailErr;

  const ban = async () => {
    const reason = await promptText({ title: t("mobile.admin.users.banTitle", "Ban {name}?", { name: u.displayName }), message: t("mobile.admin.users.banMessage", "They are signed out and can't sign in. The reason is kept for the team (they don't see it)."), confirmText: t("mobile.admin.users.ban", "Ban"), destructive: true, required: true });
    if (reason) status.mutate({ action: "ban", reason });
  };
  const deactivate = async () => {
    const reason = await promptText({ title: t("mobile.admin.users.deactivateTitle", "Deactivate {name}?", { name: u.displayName }), message: t("mobile.admin.users.deactivateMessage", "They are signed out until you reactivate them. Reason (optional):"), confirmText: t("mobile.admin.users.deactivate", "Deactivate"), destructive: true });
    if (reason !== null) status.mutate({ action: "deactivate", reason: reason || undefined });
  };
  const del = async () => {
    const reason = await promptText({
      title: t("mobile.admin.users.deleteTitle", "Delete {name} permanently?", { name: u.displayName }),
      message: t("mobile.admin.users.deleteMessage", "This deletes the account and everything they posted. It can't be undone. Add a reason for the audit log."),
      confirmText: t("mobile.admin.users.deleteForever", "Delete forever"),
      destructive: true,
      required: true,
    });
    if (reason) remove.mutate(reason);
  };
  const sendTemplate = async () => {
    if (!templateSlug) return;
    if (await confirmAction({ title: t("mobile.admin.users.sendConfirmTitle", "Send this email?"), message: t("mobile.admin.users.sendConfirmMessage", "“{template}” goes to {email}.", { template: templates.data?.items.find((x) => x.slug === templateSlug)?.name ?? "", email: u.email }), confirmText: t("mobile.admin.users.send", "Send") })) send.mutate(templateSlug);
  };

  const body: AdminCore.AdminUserUpdateRequest = {
    displayName: f.displayName.trim(),
    email: f.email.trim().toLowerCase(),
    anonymousByDefault: f.anonymousByDefault,
    ...(f.removeAvatar ? { avatarUrl: null } : {}),
  };

  return (
    <Page
      area="social"
      title={u.displayName}
      subtitle={u.email}
      back
      onBack={() => void leave()}
      footer={
        dirty ? (
          <StickyBar status={blocker ?? (f.email.trim().toLowerCase() !== u.email ? t("mobile.admin.users.emailChangeWarning", "Changing the email un-confirms it ⚠️") : t("mobile.admin.users.readyToSave", "Ready to save ✨"))} statusTone={blocker ? "danger" : "success"}>
            <GradientButton title={t("mobile.admin.users.save", "Save member")} loadingTitle={t("mobile.admin.users.saving", "Saving…")} loading={save.isPending} disabled={!!blocker} gradient={[a.strong, a.deep]} onPress={() => save.mutate(body)} />
          </StickyBar>
        ) : undefined
      }
    >
      <Card color={st.color} tinted>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <Avatar uri={f.removeAvatar ? null : u.avatarUrl} name={u.displayName} size={56} color={a.color} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <StatusPill label={st.label} color={st.color} />
            <AppText variant="caption" tone="muted">
              {u.lastLoginAt
                ? t("mobile.admin.users.joinedLastSeen", "Joined {joined} · last seen {seen}", { joined: t.date(u.createdAt), seen: timeAgo(u.lastLoginAt) })
                : t("mobile.admin.users.joinedNeverSignedIn", "Joined {joined} · never signed in", { joined: t.date(u.createdAt) })}
              {u.emailVerifiedAt ? t("mobile.admin.users.emailConfirmedSuffix", " · email confirmed") : t("mobile.admin.users.emailNotConfirmedSuffix", " · email not confirmed")}
            </AppText>
            {u.banReason ? <AppText variant="caption" tone="danger">{t("mobile.admin.users.banReason", "Ban reason: {reason}", { reason: u.banReason })}</AppText> : null}
          </View>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {u.bannedAt ? (
            <Button title={t("mobile.admin.users.unban", "Unban")} icon="lock-open" size="sm" color={statusColors.success} disabled={status.isPending} onPress={() => status.mutate({ action: "unban" })} />
          ) : (
            <Button title={t("mobile.admin.users.ban", "Ban")} icon="block" variant="danger" size="sm" disabled={status.isPending} onPress={() => void ban()} />
          )}
          {u.isActive ? (
            <Button title={t("mobile.admin.users.deactivate", "Deactivate")} icon="pause-circle-outline" variant="secondary" size="sm" color={a.color} disabled={status.isPending} onPress={() => void deactivate()} />
          ) : (
            <Button title={t("mobile.admin.users.reactivate", "Reactivate")} icon="play-circle-outline" size="sm" color={statusColors.success} disabled={status.isPending} onPress={() => status.mutate({ action: "activate" })} />
          )}
          <Button title={t("mobile.admin.users.sendReset", "Send password reset")} icon="lock-reset" variant="tonal" size="sm" color={a.color} textColor={a.text} loading={reset.isPending} onPress={() => reset.mutate(undefined)} />
        </View>
      </Card>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <StatTile emoji="📈" value={u.activityCount} label={t("mobile.admin.users.activityEvents", "Activity events")} color={a.color} />
        <StatTile emoji="🙈" value={u.anonymousByDefault ? t("mobile.admin.users.on", "On") : t("mobile.admin.users.off", "Off")} label={t("mobile.admin.users.anonymousDefault", "Anonymous default")} color={a.color} />
      </View>

      <FormSection step={1} title={t("mobile.admin.users.sectionProfile", "Profile")} color={a.strong}>
        <TextField label={t("mobile.admin.users.displayName", "Display name")} value={f.displayName} onChangeText={(v) => set("displayName", v)} maxLength={40} error={dirty ? (nameErr ?? undefined) : undefined} />
        <TextField label={t("mobile.admin.users.email", "Email")} value={f.email} onChangeText={(v) => set("email", v)} autoCapitalize="none" keyboardType="email-address" error={dirty ? (emailErr ?? undefined) : undefined} />
        <Checkbox checked={f.anonymousByDefault} onChange={(c) => set("anonymousByDefault", c)} label={t("mobile.admin.users.postAnonymously", "Post anonymously by default")} />
        {u.avatarUrl ? <Checkbox checked={f.removeAvatar} onChange={(c) => set("removeAvatar", c)} label={t("mobile.admin.users.removePhoto", "Remove their profile photo")} /> : null}
      </FormSection>

      <FormSection step={2} title={t("mobile.admin.users.sectionStreaming", "Live streaming")} hint={t("mobile.admin.users.streamingHint", "Blocking also ends any broadcast they have running.")} color={a.strong}>
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <Button title={t("mobile.admin.users.allowStreaming", "Allow streaming")} icon="videocam" variant="tonal" size="sm" color={statusColors.success} disabled={streaming.isPending} onPress={() => streaming.mutate(true)} />
          <Button title={t("mobile.admin.users.blockStreaming", "Block streaming")} icon="videocam-off" variant="danger" size="sm" disabled={streaming.isPending} onPress={() => streaming.mutate(false)} />
        </View>
      </FormSection>

      <FormSection step={3} title={t("mobile.admin.users.sectionEmail", "Send an email")} color={a.strong}>
        <SelectField
          label={t("mobile.admin.users.template", "Template")}
          value={templateSlug}
          options={(templates.data?.items ?? []).filter((x) => x.enabled).map((x) => ({ value: x.slug, label: x.name, hint: x.subject }))}
          onChange={setTemplateSlug}
          placeholder={t("mobile.admin.users.chooseTemplate", "Choose a template")}
          searchable
        />
        <Button title={t("mobile.admin.users.sendEmail", "Send email")} icon="send" variant="tonal" color={a.color} textColor={a.text} disabled={!templateSlug} loading={send.isPending} onPress={() => void sendTemplate()} style={{ alignSelf: "flex-start" }} />
        <AppText variant="caption" tone="muted">
          {t("mobile.admin.users.templateLinksNote", "Reset and confirm links in admin-sent emails are placeholders on the server (known backend gap) — use “Send password reset” for a working link.")}
        </AppText>
      </FormSection>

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
              <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 7, backgroundColor: a.color }} />
              <View style={{ flex: 1 }}>
                {isAdminEntry(x) ? (
                  <AppText>
                    <AppText style={{ fontWeight: "700" }}>{x.admin?.displayName ?? t("mobile.admin.users.anAdmin", "An admin")}</AppText> {x.action.replace(/_/g, " ").toLowerCase()}
                    {x.reason ? ` — “${x.reason}”` : ""}
                  </AppText>
                ) : (
                  <AppText>{x.message}</AppText>
                )}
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

      <Card color={statusColors.danger} tinted>
        <AppText variant="cardTitle">{t("mobile.admin.users.dangerZone", "Danger zone ⚠️")}</AppText>
        <AppText variant="caption" tone="muted">
          {t("mobile.admin.users.dangerHint", "Deleting is permanent. Deactivating or banning is usually enough.")}
        </AppText>
        <View style={{ flexDirection: "row" }}>
          <Button title={t("mobile.admin.users.deleteMember", "Delete member")} icon="delete-forever" variant="danger" loading={remove.isPending} onPress={() => void del()} />
        </View>
      </Card>
    </Page>
  );
}
