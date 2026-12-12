import { useMemo, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { AccessPicker, accessLabel, adminKey, OneTimeSecret, teamAdmin, useAdminCan, useAdminMutation, useAdminQuery, useAdminSession, useEditForm } from "@/features/admin";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Avatar, Button, Card, ErrorView, FormSection, GradientButton, LoadingView, Page, promptText, StatusPill, StickyBar, TextField, toast } from "@/ui";
import type { AdminCore } from "@/types/api-types";

interface Form {
  displayName: string;
  email: string;
  superAdmin: boolean;
  roleIds: string[];
}

const sameIds = (x: string[], y: string[]) => x.length === y.length && x.every((v) => y.includes(v));

export default function TeamMember() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("admin");
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const key = adminKey("team-member", id);
  const q = useAdminQuery(key, () => teamAdmin.get(id));
  // PUT: own name/email for anyone; anyone else, and every access change, needs a Super Admin.
  const isOwner = useAdminCan("manageTeam");
  const myId = useAdminSession((s) => s.admin?.id);
  const isSelf = !!myId && myId === id;
  const canEditAccount = isOwner || isSelf;
  const m = q.data?.item;
  const loaded = useMemo<Form | undefined>(
    () => (m ? { displayName: m.displayName, email: m.email, superAdmin: m.isSuperAdmin, roleIds: m.roles.map((r) => r.id) } : undefined),
    [m],
  );
  const { values: f, set, dirty, markSaved, leave } = useEditForm<Form>({ displayName: "", email: "", superAdmin: false, roleIds: [] }, loaded);

  const invalidate = [key, ["admin", "team"]];
  const save = useAdminMutation((b: AdminCore.AdminTeamUpdateRequest) => teamAdmin.update(id, b), { success: t("mobile.admin.team.saved", "Saved"), invalidate, onSuccess: markSaved });
  const status = useAdminMutation((b: AdminCore.AdminTeamStatusRequest) => teamAdmin.status(id, b), {
    success: (r) => (r.item.isActive ? t("mobile.admin.team.reactivated", "Account reactivated.") : t("mobile.admin.team.deactivatedToast", "Account deactivated — they're signed out.")),
    invalidate,
  });
  // The returned password lives only in this state (shown once, never cached).
  const [newPassword, setNewPassword] = useState<string | null>(null);
  const reset = useAdminMutation((password: string) => teamAdmin.resetPassword(id, password ? { password } : {}), {
    invalidate,
    onSuccess: (r) => setNewPassword(r.newPassword),
  });
  const remove = useAdminMutation((reason: string) => teamAdmin.remove(id, { reason }), { success: t("mobile.admin.team.removed", "Admin removed."), invalidate: [["admin", "team"]], onSuccess: () => router.replace("/admin/team") });

  if (q.isPending) return <LoadingView />;
  if (!m) return <ErrorView error={q.error} onRetry={() => q.refetch()} />;

  const blocker =
    f.displayName.trim().length < 2 || f.displayName.trim().length > 60
      ? t("mobile.admin.team.nameLength", "Name must be 2–60 characters.")
      : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())
        ? t("mobile.admin.team.emailInvalid", "Enter a valid email.")
        : !f.superAdmin && f.roleIds.length === 0
          ? t("mobile.admin.team.pickRole", "Pick at least one role, or make them a Super Admin.")
          : null;
  const accessChanged = f.superAdmin !== m.isSuperAdmin || !sameIds(f.roleIds, m.roles.map((r) => r.id));

  const deactivate = async () => {
    const reason = await promptText({ maxLength: 2000, title: t("mobile.admin.team.deactivateTitle", "Deactivate {name}?", { name: m.displayName }), message: t("mobile.admin.team.deactivateMessage", "They lose console access immediately. Reason (optional):"), confirmText: t("mobile.admin.team.deactivate", "Deactivate"), destructive: true });
    if (reason !== null) status.mutate({ action: "deactivate", reason: reason || undefined });
  };
  const del = async () => {
    const reason = await promptText({ maxLength: 2000, title: t("mobile.admin.team.removeTitle", "Remove {name} from the team?", { name: m.displayName }), message: t("mobile.admin.team.removeMessage", "The account is deleted; what they did stays in the audit log. The last Super Admin can't be removed. Reason (optional):"), confirmText: t("mobile.admin.team.remove", "Remove"), destructive: true });
    if (reason !== null) remove.mutate(reason);
  };
  const resetPw = async () => {
    // Blank = the server generates a strong one; typed = at least 8 characters.
    for (;;) {
      const pw = await promptText({
        title: isSelf ? t("mobile.admin.team.resetSelfTitle", "Set a new password for yourself?") : t("mobile.admin.team.resetTitle", "Reset their password?"),
        message: t("mobile.admin.team.resetPrompt", "Type a new password (8+ characters), or leave it blank to generate one. It's shown to you once. Existing sessions stay signed in."),
        placeholder: t("mobile.admin.team.resetPlaceholder", "Leave blank to generate"),
        confirmText: t("mobile.admin.team.reset", "Reset"),
        multiline: false,
      });
      if (pw === null) return;
      const v = pw.trim();
      if (v && v.length < 8) {
        toast(t("mobile.admin.team.passwordTooShort", "Password must be at least 8 characters."), "error");
        continue;
      }
      reset.mutate(v);
      return;
    }
  };

  return (
    <Page
      area="admin"
      title={m.displayName}
      subtitle={m.email}
      back
      onBack={() => void leave()}
      footer={
        dirty ? (
          <StickyBar status={blocker ?? t("mobile.admin.team.readyToSave", "Ready to save")} statusTone={blocker ? "danger" : "success"}>
            <GradientButton
              title={t("mobile.admin.team.save", "Save changes")}
              loadingTitle={t("mobile.admin.team.saving", "Saving…")}
              loading={save.isPending}
              disabled={!!blocker}
              gradient={[a.strong, a.deep]}
              onPress={() =>
                save.mutate({
                  displayName: f.displayName.trim(),
                  email: f.email.trim().toLowerCase(),
                  ...(accessChanged && !isSelf ? { superAdmin: f.superAdmin, roleIds: f.superAdmin ? [] : f.roleIds } : {}),
                })
              }
            />
          </StickyBar>
        ) : undefined
      }
    >
      <Card color={m.isActive ? a.color : statusColors.neutral} tinted>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <Avatar name={m.displayName} size={52} color={a.color} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <View style={{ flexDirection: "row", gap: spacing.xs }}>
              <StatusPill label={accessLabel(m)} color={a.color} />
              <StatusPill label={m.isActive ? t("mobile.admin.team.active", "Active") : t("mobile.admin.team.deactivated", "Deactivated")} color={m.isActive ? statusColors.success : statusColors.neutral} />
            </View>
            <AppText variant="caption" tone="muted">
              {m.lastLoginAt
                ? t("mobile.admin.team.addedLastSignedIn", "Added {date} · last signed in {when}", { date: t.date(m.createdAt), when: timeAgo(m.lastLoginAt) })
                : t("mobile.admin.team.addedNeverSignedIn", "Added {date} · never signed in", { date: t.date(m.createdAt) })}
            </AppText>
          </View>
        </View>
        {isOwner ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {isSelf ? null : m.isActive ? (
            <Button title={t("mobile.admin.team.deactivate", "Deactivate")} icon="pause-circle-outline" variant="secondary" size="sm" color={a.color} disabled={status.isPending} onPress={() => void deactivate()} />
          ) : (
            <Button title={t("mobile.admin.team.reactivate", "Reactivate")} icon="play-circle-outline" size="sm" color={statusColors.success} disabled={status.isPending} onPress={() => status.mutate({ action: "activate" })} />
          )}
          <Button title={t("mobile.admin.team.resetPassword", "Reset password")} icon="lock-reset" variant="tonal" size="sm" color={a.color} textColor={a.text} loading={reset.isPending} onPress={() => void resetPw()} />
        </View>
        ) : (
          <AppText variant="caption" tone="muted">
            {isSelf ? t("mobile.admin.team.selfNoteRoles", "This is you. Only a Super Admin can change your access or status.") : t("mobile.admin.team.superOnlyNote", "Only a Super Admin can change other admins.")}
          </AppText>
        )}
      </Card>

      {canEditAccount ? (
      <FormSection step={1} title={t("mobile.admin.team.sectionAccount", "Account")} color={a.strong}>
        <TextField label={t("mobile.admin.team.name", "Name")} value={f.displayName} onChangeText={(v) => set("displayName", v)} maxLength={60} />
        <TextField label={t("mobile.admin.team.email", "Email")} value={f.email} onChangeText={(v) => set("email", v)} autoCapitalize="none" keyboardType="email-address" />
      </FormSection>
      ) : null}

      {isOwner ? (
      <FormSection
        step={2}
        title={t("mobile.admin.team.access", "Access")}
        hint={isSelf ? t("mobile.admin.team.accessSelfHint", "You can't change your own access — another Super Admin has to.") : t("mobile.admin.team.accessHint", "The last Super Admin can't lose it.")}
        color={a.strong}
      >
        <AccessPicker value={{ superAdmin: f.superAdmin, roleIds: f.roleIds }} onChange={(v) => { set("superAdmin", v.superAdmin); set("roleIds", v.roleIds); }} disabled={isSelf || save.isPending} />
      </FormSection>
      ) : null}

      {isOwner && !isSelf ? (
      <Card color={statusColors.danger} tinted>
        <AppText variant="cardTitle">{t("mobile.admin.team.dangerZone", "Danger zone")}</AppText>
        <View style={{ flexDirection: "row" }}>
          <Button title={t("mobile.admin.team.removeFromTeam", "Remove from team")} icon="person-remove" variant="danger" loading={remove.isPending} onPress={() => void del()} />
        </View>
      </Card>
      ) : null}

      {isOwner && isSelf ? (
        <AppText variant="caption" tone="muted" align="center">
          {t("mobile.admin.team.selfSuperNote", "You can't deactivate or remove your own account — another Super Admin has to.")}
        </AppText>
      ) : null}

      <OneTimeSecret
        secret={newPassword}
        title={t("mobile.admin.team.newPasswordTitle", "New password")}
        message={t("mobile.admin.team.newPasswordHint", "{name} signs in with {email} and this password:", { name: m.displayName, email: m.email })}
        onClose={() => setNewPassword(null)}
      />
    </Page>
  );
}
