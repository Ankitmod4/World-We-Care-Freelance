import { View } from "react-native";
import { router } from "expo-router";
import { AdminRow, adminKey, emailTemplatesAdmin, useAdminQuery } from "@/features/admin";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { EmptyState, ErrorView, LoadingView, PageList, StatusPill } from "@/ui";

export default function EmailTemplates() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("notifications");
  const list = useAdminQuery(adminKey("email-templates"), emailTemplatesAdmin.list);
  const items = list.data?.items ?? [];

  return (
    <PageList
      area="notifications"
      title={t("mobile.admin.emailTemplates.title", "Email templates ✉️")}
      subtitle={list.data ? t.plural("mobile.admin.emailTemplates.subtitle", items.length, { one: "{count} template · {{variables}} are filled in when sent", other: "{count} templates · {{variables}} are filled in when sent" }) : undefined}
      action={{ label: t("mobile.admin.emailTemplates.new", "New"), icon: "add", onPress: () => router.push({ pathname: "/admin/email-templates/[id]", params: { id: "new" } }) }}
      data={items}
      keyExtractor={(tpl) => tpl.id}
      renderItem={({ item: tpl }) => (
        <AdminRow
          title={tpl.name}
          subtitle={tpl.subject}
          pills={
            <>
              <StatusPill label={tpl.enabled ? t("mobile.admin.emailTemplates.on", "On") : t("mobile.admin.emailTemplates.off", "Off")} color={tpl.enabled ? statusColors.success : statusColors.neutral} />
              <StatusPill label={tpl.slug} color={a.second} />
            </>
          }
          meta={tpl.description ? t("mobile.admin.emailTemplates.metaWithDescription", "{description} · updated {ago}", { description: tpl.description, ago: timeAgo(tpl.updatedAt) }) : t("mobile.admin.emailTemplates.metaUpdated", "updated {ago}", { ago: timeAgo(tpl.updatedAt) })}
          emoji="✉️"
          gradient={[a.color, a.deep]}
          onPress={() => router.push({ pathname: "/admin/email-templates/[id]", params: { id: tpl.id } })}
        />
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={list.isPending ? <LoadingView /> : list.isError ? <ErrorView error={list.error} onRetry={() => list.refetch()} /> : <EmptyState emoji="✉️" title={t("mobile.admin.emailTemplates.emptyTitle", "No templates")} message={t("mobile.admin.emailTemplates.emptyMessage", "Run the seed to create the core ones.")} color={a.color} />}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
