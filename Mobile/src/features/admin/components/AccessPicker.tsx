/**
 * What an admin can do: Super Admin (everything, including the team and the
 * roles) or one or more roles, combined. Used by the invite sheet and the
 * team member screen. Roles themselves are edited under Admin team → Roles.
 */
import { Pressable, View } from "react-native";
import { useT } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import { AppText, Icon, LoadingView } from "@/ui";
import { adminKey, useAdminQuery } from "../hooks/use-admin";
import { rolesAdmin } from "../api/admin-core-api";

export interface AccessValue {
  superAdmin: boolean;
  roleIds: string[];
}

function Option({ title, hint, on, onPress, disabled }: { title: string; hint?: string | null; on: boolean; onPress: () => void; disabled?: boolean }) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("admin");
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on, disabled }}
      style={{ padding: spacing.md, borderRadius: radius.lg, borderWidth: on ? 2 : 1, borderColor: on ? a.color : colors.border, gap: 2, opacity: disabled ? 0.6 : 1 }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <AppText variant="label" style={{ flex: 1 }}>
          {title}
        </AppText>
        <Icon name={on ? "check-box" : "check-box-outline-blank"} size={20} color={on ? a.color : colors.textSubtle} />
      </View>
      {hint ? (
        <AppText variant="caption" tone="muted">
          {hint}
        </AppText>
      ) : null}
    </Pressable>
  );
}

export function AccessPicker({ value, onChange, disabled }: { value: AccessValue; onChange: (next: AccessValue) => void; disabled?: boolean }) {
  const { spacing } = useTheme();
  const t = useT();
  const roles = useAdminQuery(adminKey("roles"), rolesAdmin.list);
  const toggle = (id: string) =>
    onChange({ ...value, roleIds: value.roleIds.includes(id) ? value.roleIds.filter((r) => r !== id) : [...value.roleIds, id] });

  return (
    <View style={{ gap: spacing.sm }}>
      <Option
        title={t("mobile.admin.access.superAdmin", "Super Admin")}
        hint={t("mobile.admin.access.superAdminHint", "Full access to everything, including the admin team, roles and the audit log.")}
        on={value.superAdmin}
        disabled={disabled}
        onPress={() => onChange({ ...value, superAdmin: !value.superAdmin })}
      />
      {value.superAdmin ? null : (
        <>
          <AppText variant="caption" tone="muted">
            {t("mobile.admin.access.rolesHint", "Or pick one or more roles. They can do everything their roles allow, combined.")}
          </AppText>
          {roles.isPending ? (
            <LoadingView />
          ) : roles.isError ? (
            <AppText variant="caption" tone="danger">
              {t("mobile.admin.access.rolesFailed", "Couldn't load the roles. Pull to refresh and try again.")}
            </AppText>
          ) : (
            roles.data.items.map((r) => (
              <Option key={r.id} title={r.name} hint={r.description} on={value.roleIds.includes(r.id)} disabled={disabled} onPress={() => toggle(r.id)} />
            ))
          )}
        </>
      )}
    </View>
  );
}
