import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { adminKey, adminNotificationsApi, useAdminBell, useAdminMutation } from "@/features/admin";
import { adminNotifMeta, adminRouteFor } from "@/features/admin/utils/admin-links";
import { timeAgo } from "@/lib/utils/time-ago";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, EmptyState, ErrorView, Icon, LoadingView, PageList } from "@/ui";
import type { AdminCore } from "@/types/api-types";

/**
 * Admin bell: live over SSE on the web, polled every 20 s on phones (see useAdminBell).
 */
export default function AdminNotifications() {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("admin");
  const key = adminKey("bell");
  const bell = useAdminBell();
  const read = useAdminMutation(adminNotificationsApi.read, { invalidate: [key] });
  const items = bell.data?.items ?? [];

  const open = (n: AdminCore.AdminNotification) => {
    if (!n.readAt) read.mutate({ ids: [n.id] });
    const route = adminRouteFor(n.actionUrl);
    if (route) router.push(route);
  };

  return (
    <PageList
      area="admin"
      title="Admin alerts 🔔"
      subtitle={bell.data ? `${bell.data.unread} unread · latest 20` : undefined}
      action={bell.data?.unread ? { label: "Mark all read", icon: "done-all", onPress: () => read.mutate({ all: true }) } : undefined}
      data={items}
      keyExtractor={(n) => n.id}
      renderItem={({ item: n }) => {
        const meta = adminNotifMeta(n.type);
        return (
          <Pressable
            onPress={() => open(n)}
            accessibilityRole="button"
            accessibilityLabel={`${n.readAt ? "" : "Unread. "}${n.title}. ${n.message ?? ""}`}
            style={({ pressed }) => ({
              flexDirection: "row",
              gap: spacing.md,
              padding: spacing.md,
              borderRadius: radius.xl - 2,
              borderWidth: 1,
              borderColor: n.readAt ? colors.border : alpha(meta.color, "55"),
              backgroundColor: n.readAt ? colors.surface : alpha(meta.color, "0D"),
              transform: [{ scale: pressed ? 0.985 : 1 }],
            })}
          >
            <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: alpha(meta.color, "22") }}>
              <Icon name={meta.icon} size={20} color={meta.color} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText style={{ fontWeight: n.readAt ? "500" : "700" }}>{n.title}</AppText>
              {n.message ? (
                <AppText variant="caption" tone="muted" numberOfLines={2}>
                  {n.message}
                </AppText>
              ) : null}
              <AppText variant="caption" style={{ color: colors.textSubtle }}>
                {timeAgo(n.createdAt)}
              </AppText>
            </View>
            {!n.readAt ? <View style={{ width: 9, height: 9, borderRadius: 5, marginTop: 6, backgroundColor: meta.color }} /> : null}
          </Pressable>
        );
      }}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={
        bell.isPending ? <LoadingView /> : bell.isError ? <ErrorView error={bell.error} onRetry={() => bell.refetch()} /> : <EmptyState emoji="🌿" title="No alerts" message="Sign-ups, reports and submissions waiting for review show up here." color={a.color} />
      }
      refreshing={bell.isRefetching}
      onRefresh={() => void bell.refetch()}
    />
  );
}
