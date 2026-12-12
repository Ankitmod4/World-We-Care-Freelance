/**
 * Create or edit an admin role: name, what it's for, and its permissions,
 * grouped by area. A permission change applies to everyone holding the role
 * on their next request. A role can't be deleted while anyone holds it.
 */
import { useMemo } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { adminKey, rolesAdmin, useAdminMutation, useAdminQuery, useEditForm } from "@/features/admin";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, ErrorView, FormSection, GradientButton, Icon, LoadingView, Page, StatusPill, StickyBar, TextField } from "@/ui";

interface Form {
  name: string;
  description: string;
  permissions: string[];
}

const EMPTY: Form = { name: "", description: "", permissions: [] };

export default function RoleEditor() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("admin");
  const { id = "new" } = useLocalSearchParams<{ id: string }>();
  const isNew = id === "new";
  const key = adminKey("role", id);
  // The catalogue comes with the list; the role itself (and its holders) from GET /roles/[id].
  const catalogue = useAdminQuery(adminKey("roles"), rolesAdmin.list);
  const q = useAdminQuery(key, () => rolesAdmin.get(id), !isNew);
  const role = q.data?.item;
  const members = q.data?.members ?? [];

  const loaded = useMemo<Form | undefined>(
    () => (role ? { name: role.name, description: role.description ?? "", permissions: role.permissions } : undefined),
    [role],
  );
  const { values: f, set, dirty, markSaved, leave } = useEditForm<Form>(EMPTY, loaded);

  const invalidate = [key, ["admin", "roles"], ["admin", "team"]];
  const create = useAdminMutation(rolesAdmin.create, {
    success: t("mobile.admin.roles.created", "Role created"),
    invalidate,
    onSuccess: (r) => {
      markSaved();
      router.replace({ pathname: "/admin/roles/[id]", params: { id: r.item.id } });
    },
  });
  const update = useAdminMutation((b: Parameters<typeof rolesAdmin.update>[1]) => rolesAdmin.update(id, b), {
    success: t("mobile.admin.roles.saved", "Role saved"),
    invalidate,
    onSuccess: markSaved,
  });
  const remove = useAdminMutation(() => rolesAdmin.remove(id), {
    success: t("mobile.admin.roles.deleted", "Role deleted."),
    invalidate: [["admin", "roles"]],
    onSuccess: () => router.replace("/admin/roles"),
  });

  if (catalogue.isPending || (!isNew && q.isPending)) return <LoadingView />;
  if (!catalogue.data) return <ErrorView error={catalogue.error} onRetry={() => catalogue.refetch()} />;
  if (!isNew && !role) return <ErrorView error={q.error} onRetry={() => q.refetch()} />;

  const name = f.name.trim();
  const blocker = name.length < 2 || name.length > 80 ? t("mobile.admin.roles.nameLength", "Give the role a name of 2 to 80 characters.") : null;
  const has = (p: string) => f.permissions.includes(p);
  const toggle = (p: string) => set("permissions", has(p) ? f.permissions.filter((x) => x !== p) : [...f.permissions, p]);
  const setGroup = (keys: string[], on: boolean) =>
    set("permissions", on ? [...new Set([...f.permissions, ...keys])] : f.permissions.filter((x) => !keys.includes(x)));

  const save = () => {
    const body = { name, description: f.description.trim() || null, permissions: f.permissions };
    if (isNew) create.mutate(body);
    else update.mutate(body);
  };
  const del = async () => {
    if (
      await confirmAction({
        title: t("mobile.admin.roles.deleteTitle", "Delete “{name}”?", { name: role?.name ?? "" }),
        message: t("mobile.admin.roles.deleteMessage", "This can't be undone."),
        confirmText: t("mobile.admin.roles.delete", "Delete"),
        destructive: true,
      })
    )
      remove.mutate(undefined);
  };

  return (
    <Page
      area="admin"
      title={isNew ? t("mobile.admin.roles.newTitle", "New role") : (role?.name ?? "")}
      subtitle={isNew ? t("mobile.admin.roles.newSubtitle", "Pick what people with this role may do") : t("mobile.admin.roles.editSubtitle", "Changes apply to everyone with this role")}
      back
      onBack={() => void leave()}
      footer={
        dirty || isNew ? (
          <StickyBar
            status={blocker ?? t.plural("mobile.admin.roles.tickedCount", f.permissions.length, { one: "{count} permission ticked", other: "{count} permissions ticked" })}
            statusTone={blocker ? "danger" : "success"}
          >
            <GradientButton
              title={isNew ? t("mobile.admin.roles.create", "Create role") : t("mobile.admin.roles.save", "Save role")}
              loadingTitle={t("mobile.admin.roles.saving", "Saving…")}
              loading={create.isPending || update.isPending}
              disabled={!!blocker}
              gradient={[a.strong, a.deep]}
              onPress={save}
            />
          </StickyBar>
        ) : undefined
      }
    >
      <FormSection step={1} title={t("mobile.admin.roles.sectionAbout", "About this role")} color={a.strong}>
        <TextField label={t("mobile.admin.roles.name", "Name")} value={f.name} onChangeText={(v) => set("name", v)} maxLength={80} placeholder={t("mobile.admin.roles.namePlaceholder", "e.g. Events Moderator")} />
        <TextField label={t("mobile.admin.roles.description", "What it's for")} value={f.description} onChangeText={(v) => set("description", v)} maxLength={300} multiline />
      </FormSection>

      <FormSection step={2} title={t("mobile.admin.roles.sectionPermissions", "Permissions")} hint={t("mobile.admin.roles.permissionsHint", "With nothing ticked, people with only this role see just the dashboard.")} color={a.strong}>
        {catalogue.data.groups.map((g) => {
          const keys = g.permissions.map((p) => p.key);
          const all = keys.every(has);
          return (
            <View key={g.key} style={{ gap: spacing.sm }}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <AppText variant="label" style={{ flex: 1 }}>
                  {g.label}
                </AppText>
                <Button title={all ? t("mobile.admin.roles.untickAll", "Untick all") : t("mobile.admin.roles.tickAll", "Tick all")} variant="secondary" size="sm" color={a.color} onPress={() => setGroup(keys, !all)} />
              </View>
              {g.permissions.map((p) => {
                const on = has(p.key);
                return (
                  <Pressable
                    key={p.key}
                    onPress={() => toggle(p.key)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`${p.label}. ${p.description}`}
                    style={{ padding: spacing.md, borderRadius: radius.lg, borderWidth: on ? 2 : 1, borderColor: on ? a.color : colors.border, gap: 2 }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                      <AppText variant="label" style={{ flex: 1 }}>
                        {p.label}
                      </AppText>
                      {p.planned ? <StatusPill label={t("mobile.admin.roles.comingSoon", "Coming soon")} color={statusColors.neutral} /> : null}
                      <Icon name={on ? "check-box" : "check-box-outline-blank"} size={20} color={on ? a.color : colors.textSubtle} />
                    </View>
                    <AppText variant="caption" tone="muted">
                      {p.description}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          );
        })}
      </FormSection>

      {!isNew ? (
        <Card>
          <AppText variant="cardTitle">{t("mobile.admin.roles.whoHasIt", "Who has it")}</AppText>
          {members.length === 0 ? (
            <AppText variant="caption" tone="muted">
              {t("mobile.admin.roles.nobody", "Nobody yet. Give it to an admin on their page in the admin team.")}
            </AppText>
          ) : (
            members.map((m) => (
              <Pressable
                key={m.id}
                onPress={() => router.push({ pathname: "/admin/team/[id]", params: { id: m.id } })}
                accessibilityRole="button"
                style={{ minHeight: 44, justifyContent: "center", borderTopWidth: 1, borderTopColor: colors.borderSoft }}
              >
                <AppText>{m.displayName}</AppText>
                <AppText variant="caption" tone="muted">
                  {m.isActive ? m.email : t("mobile.admin.roles.memberDeactivated", "{email} · deactivated", { email: m.email })}
                </AppText>
              </Pressable>
            ))
          )}
        </Card>
      ) : null}

      {!isNew ? (
        <Card color={statusColors.danger} tinted>
          <AppText variant="cardTitle">{t("mobile.admin.roles.dangerZone", "Danger zone")}</AppText>
          {members.length > 0 ? (
            <AppText variant="caption" tone="muted">
              {t("mobile.admin.roles.inUse", "To delete this role, take it away from the admins above first.")}
            </AppText>
          ) : (
            <View style={{ flexDirection: "row" }}>
              <Button title={t("mobile.admin.roles.deleteRole", "Delete role")} icon="delete-outline" variant="danger" loading={remove.isPending} onPress={() => void del()} />
            </View>
          )}
        </Card>
      ) : null}
    </Page>
  );
}
