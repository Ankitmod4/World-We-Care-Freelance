/**
 * Admin roles (Super Admin only): named sets of permissions handed out on
 * each admin's page. Super Admin itself is a switch on the admin, not a role.
 */
import { View } from "react-native";
import { router } from "expo-router";
import { AdminRow, adminKey, rolesAdmin, useAdminQuery } from "@/features/admin";
import { useT } from "@/lib/i18n";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, EmptyState, ErrorView, LoadingView, PageList, StatusPill } from "@/ui";

export default function AdminRoles() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("admin");
  const list = useAdminQuery(adminKey("roles"), rolesAdmin.list);
  const items = list.data?.items ?? [];
  const total = list.data?.groups.reduce((n, g) => n + g.permissions.length, 0) ?? 0;

  return (
    <PageList
      area="admin"
      title={t("mobile.admin.roles.title", "Roles")}
      subtitle={t("mobile.admin.roles.subtitle", "What each kind of admin may do")}
      back
      action={{ label: t("mobile.admin.roles.new", "New"), icon: "add", onPress: () => router.push({ pathname: "/admin/roles/[id]", params: { id: "new" } }) }}
      data={items}
      keyExtractor={(r) => r.id}
      renderItem={({ item: r }) => (
        <AdminRow
          title={r.name}
          subtitle={r.description ?? undefined}
          pills={
            <>
              <StatusPill
                label={t.plural("mobile.admin.roles.holders", r.memberCount, { one: "{count} admin", other: "{count} admins" })}
                color={r.memberCount ? a.color : statusColors.neutral}
              />
              {r.isBuiltIn ? <StatusPill label={t("mobile.admin.roles.builtIn", "Built in")} color={statusColors.neutral} /> : null}
            </>
          }
          meta={t("mobile.admin.roles.permCount", "{count} of {total} permissions", { count: t.number(r.permissions.length), total: t.number(total) })}
          emoji="🛡️"
          gradient={[a.color, a.deep]}
          onPress={() => router.push({ pathname: "/admin/roles/[id]", params: { id: r.id } })}
        />
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      controls={
        <AppText variant="caption" tone="muted">
          {t("mobile.admin.roles.intro", "Give each admin one or more roles on their page in the admin team. Changes apply on their next tap.")}
        </AppText>
      }
      ListEmptyComponent={
        list.isPending ? (
          <LoadingView />
        ) : list.isError ? (
          <ErrorView error={list.error} onRetry={() => list.refetch()} />
        ) : (
          <EmptyState emoji="🛡️" title={t("mobile.admin.roles.emptyTitle", "No roles yet")} message={t("mobile.admin.roles.emptyHint", "Create one to give admins access to parts of the console.")} color={a.color} />
        )
      }
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
