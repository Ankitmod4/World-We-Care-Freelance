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
  const save = useAdminMutation((b: AdminCore.AdminUserUpdateRequest) => usersAdmin.update(id, b), { success: "Member saved ✨", invalidate, onSuccess: markSaved });
  const status = useAdminMutation((b: AdminCore.AdminUserStatusRequest) => usersAdmin.status(id, b), {
    success: (r) => `${r.item.displayName}: ${userState(r.item).label.toLowerCase()}.`,
    invalidate,
  });
  const reset = useAdminMutation(() => usersAdmin.resetPassword(id), { success: "Password-reset email sent 📬", invalidate });
  const send = useAdminMutation((slug: string) => usersAdmin.sendEmail(id, { templateSlug: slug }), { success: "Email sent 📬", invalidate });
  const streaming = useAdminMutation((allowed: boolean) => liveAdmin.setOwner(id, { allowed }), {
    success: (r) => (r.ended ? `Streaming blocked. ${r.ended} live stream${r.ended === 1 ? "" : "s"} ended.` : "Streaming access updated."),
    invalidate: [["admin", "live"]],
  });
  const remove = useAdminMutation((reason: string) => usersAdmin.remove(id, { reason }), { success: "Member deleted.", invalidate: [["admin", "users"]], onSuccess: () => router.replace("/admin/users") });

  if (user.isPending) return <LoadingView />;
  if (!u) return <ErrorView error={user.error} onRetry={() => user.refetch()} />;

  const st = userState(u);
  const nameErr = f.displayName.trim().length < 2 || f.displayName.trim().length > 40 ? "Name must be 2–40 characters." : null;
  const emailErr = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim()) ? "Enter a valid email." : null;
  const blocker = nameErr ?? emailErr;

  const ban = async () => {
    const reason = await promptText({ title: `Ban ${u.displayName}?`, message: "They are signed out and can't sign in. The reason is kept for the team (they don't see it).", confirmText: "Ban", destructive: true, required: true });
    if (reason) status.mutate({ action: "ban", reason });
  };
  const deactivate = async () => {
    const reason = await promptText({ title: `Deactivate ${u.displayName}?`, message: "They are signed out until you reactivate them. Reason (optional):", confirmText: "Deactivate", destructive: true });
    if (reason !== null) status.mutate({ action: "deactivate", reason: reason || undefined });
  };
  const del = async () => {
    const reason = await promptText({
      title: `Delete ${u.displayName} permanently?`,
      message: "This deletes the account and everything they posted. It can't be undone. Add a reason for the audit log.",
      confirmText: "Delete forever",
      destructive: true,
      required: true,
    });
    if (reason) remove.mutate(reason);
  };
  const sendTemplate = async () => {
    if (!templateSlug) return;
    if (await confirmAction({ title: "Send this email?", message: `“${templates.data?.items.find((t) => t.slug === templateSlug)?.name}” goes to ${u.email}.`, confirmText: "Send" })) send.mutate(templateSlug);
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
          <StickyBar status={blocker ?? (f.email.trim().toLowerCase() !== u.email ? "Changing the email un-confirms it ⚠️" : "Ready to save ✨")} statusTone={blocker ? "danger" : "success"}>
            <GradientButton title="Save member" loadingTitle="Saving…" loading={save.isPending} disabled={!!blocker} gradient={[a.strong, a.deep]} onPress={() => save.mutate(body)} />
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
              Joined {new Date(u.createdAt).toLocaleDateString()} · {u.lastLoginAt ? `last seen ${timeAgo(u.lastLoginAt)}` : "never signed in"}
              {u.emailVerifiedAt ? " · email confirmed" : " · email not confirmed"}
            </AppText>
            {u.banReason ? <AppText variant="caption" tone="danger">Ban reason: {u.banReason}</AppText> : null}
          </View>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {u.bannedAt ? (
            <Button title="Unban" icon="lock-open" size="sm" color={statusColors.success} disabled={status.isPending} onPress={() => status.mutate({ action: "unban" })} />
          ) : (
            <Button title="Ban" icon="block" variant="danger" size="sm" disabled={status.isPending} onPress={() => void ban()} />
          )}
          {u.isActive ? (
            <Button title="Deactivate" icon="pause-circle-outline" variant="secondary" size="sm" color={a.color} disabled={status.isPending} onPress={() => void deactivate()} />
          ) : (
            <Button title="Reactivate" icon="play-circle-outline" size="sm" color={statusColors.success} disabled={status.isPending} onPress={() => status.mutate({ action: "activate" })} />
          )}
          <Button title="Send password reset" icon="lock-reset" variant="tonal" size="sm" color={a.color} textColor={a.text} loading={reset.isPending} onPress={() => reset.mutate(undefined)} />
        </View>
      </Card>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <StatTile emoji="📈" value={u.activityCount} label="Activity events" color={a.color} />
        <StatTile emoji="🙈" value={u.anonymousByDefault ? "On" : "Off"} label="Anonymous default" color={a.color} />
      </View>

      <FormSection step={1} title="Profile" color={a.strong}>
        <TextField label="Display name" value={f.displayName} onChangeText={(t) => set("displayName", t)} maxLength={40} error={dirty ? (nameErr ?? undefined) : undefined} />
        <TextField label="Email" value={f.email} onChangeText={(t) => set("email", t)} autoCapitalize="none" keyboardType="email-address" error={dirty ? (emailErr ?? undefined) : undefined} />
        <Checkbox checked={f.anonymousByDefault} onChange={(c) => set("anonymousByDefault", c)} label="Post anonymously by default" />
        {u.avatarUrl ? <Checkbox checked={f.removeAvatar} onChange={(c) => set("removeAvatar", c)} label="Remove their profile photo" /> : null}
      </FormSection>

      <FormSection step={2} title="Live streaming" hint="Blocking also ends any broadcast they have running." color={a.strong}>
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <Button title="Allow streaming" icon="videocam" variant="tonal" size="sm" color={statusColors.success} disabled={streaming.isPending} onPress={() => streaming.mutate(true)} />
          <Button title="Block streaming" icon="videocam-off" variant="danger" size="sm" disabled={streaming.isPending} onPress={() => streaming.mutate(false)} />
        </View>
      </FormSection>

      <FormSection step={3} title="Send an email" color={a.strong}>
        <SelectField
          label="Template"
          value={templateSlug}
          options={(templates.data?.items ?? []).filter((t) => t.enabled).map((t) => ({ value: t.slug, label: t.name, hint: t.subject }))}
          onChange={setTemplateSlug}
          placeholder="Choose a template"
          searchable
        />
        <Button title="Send email" icon="send" variant="tonal" color={a.color} textColor={a.text} disabled={!templateSlug} loading={send.isPending} onPress={() => void sendTemplate()} style={{ alignSelf: "flex-start" }} />
        <AppText variant="caption" tone="muted">
          Reset and confirm links in admin-sent emails are placeholders on the server (known backend gap) — use "Send password reset" for a working link.
        </AppText>
      </FormSection>

      <View style={{ gap: spacing.md }}>
        <SegmentedControl
          options={[
            { value: "user", label: "Their activity" },
            { value: "admin", label: "Admin actions" },
          ]}
          value={feed}
          onChange={(v) => {
            setFeed(v);
            setPage(1);
          }}
          color={a.strong}
        />
        <GroupHeading label={feed === "user" ? "Activity" : "Audit log"} count={activity.data?.total} color={a.text} />
        {activity.isPending ? (
          <LoadingView />
        ) : (
          (activity.data?.items ?? []).map((x) => (
            <View key={x.id} style={{ flexDirection: "row", gap: spacing.sm }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 7, backgroundColor: a.color }} />
              <View style={{ flex: 1 }}>
                {isAdminEntry(x) ? (
                  <AppText>
                    <AppText style={{ fontWeight: "700" }}>{x.admin?.displayName ?? "An admin"}</AppText> {x.action.replace(/_/g, " ").toLowerCase()}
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
        {activity.data && activity.data.items.length === 0 ? <AppText tone="muted">Nothing recorded yet.</AppText> : null}
        {activity.data ? <Pager page={activity.data.page} pageCount={activity.data.totalPages} onPage={setPage} color={a.color} /> : null}
      </View>

      <Card color={statusColors.danger} tinted>
        <AppText variant="cardTitle">Danger zone ⚠️</AppText>
        <AppText variant="caption" tone="muted">
          Deleting is permanent. Deactivating or banning is usually enough.
        </AppText>
        <View style={{ flexDirection: "row" }}>
          <Button title="Delete member" icon="delete-forever" variant="danger" loading={remove.isPending} onPress={() => void del()} />
        </View>
      </Card>
    </Page>
  );
}
