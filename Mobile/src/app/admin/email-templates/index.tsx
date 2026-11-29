import { View } from "react-native";
import { router } from "expo-router";
import { AdminRow, adminKey, emailTemplatesAdmin, useAdminQuery } from "@/features/admin";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { EmptyState, ErrorView, LoadingView, PageList, StatusPill } from "@/ui";

export default function EmailTemplates() {
  const { spacing } = useTheme();
  const a = useArea("notifications");
  const list = useAdminQuery(adminKey("email-templates"), emailTemplatesAdmin.list);
  const items = list.data?.items ?? [];

  return (
    <PageList
      area="notifications"
      title="Email templates ✉️"
      subtitle={list.data ? `${items.length} templates · {{variables}} are filled in when sent` : undefined}
      action={{ label: "New", icon: "add", onPress: () => router.push({ pathname: "/admin/email-templates/[id]", params: { id: "new" } }) }}
      data={items}
      keyExtractor={(t) => t.id}
      renderItem={({ item: t }) => (
        <AdminRow
          title={t.name}
          subtitle={t.subject}
          pills={
            <>
              <StatusPill label={t.enabled ? "On" : "Off"} color={t.enabled ? statusColors.success : statusColors.neutral} />
              <StatusPill label={t.slug} color={a.second} />
            </>
          }
          meta={`${t.description ? `${t.description} · ` : ""}updated ${timeAgo(t.updatedAt)}`}
          emoji="✉️"
          gradient={[a.color, a.deep]}
          onPress={() => router.push({ pathname: "/admin/email-templates/[id]", params: { id: t.id } })}
        />
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={list.isPending ? <LoadingView /> : list.isError ? <ErrorView error={list.error} onRetry={() => list.refetch()} /> : <EmptyState emoji="✉️" title="No templates" message="Run the seed to create the core ones." color={a.color} />}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
