import { View } from "react-native";
import { useBlock, useBlocks } from "@/features/social";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { useArea, useTheme } from "@/theme";
import { AppText, Avatar, Button, EmptyState, ErrorView, LoadingView, PageList, toast } from "@/ui";

export default function BlockedMembersScreen() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const a = useArea("social");
  const blocks = useBlocks();
  const block = useBlock();

  const unblock = async (userId: string, name: string) => {
    const ok = await confirmAction({
      title: t("mobile.settings.unblockConfirmTitle", "Unblock {name}?", { name }),
      message: t("mobile.settings.unblockConfirmMessage", "You'll see each other's posts again. Follows aren't restored."),
      confirmText: t("mobile.settings.unblock", "Unblock"),
    });
    if (!ok) return;
    block.mutate({ userId, block: false }, { onSuccess: () => toast(t("mobile.settings.unblocked", "{name} is unblocked.", { name }), "success"), onError: (e) => toast(errorMessage(e), "error") });
  };

  return (
    <PageList
      area="social"
      title={t("mobile.settings.blockedTitle", "Blocked members 🚫")}
      subtitle={t("mobile.settings.blockedSubtitle", "They can't see your posts or message you, and you won't see theirs.")}
      data={blocks.data ?? []}
      keyExtractor={(b) => b.userId}
      renderItem={({ item }) => {
        const name = item.displayName || t("mobile.settings.unknownMember", "Unknown member");
        return (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm }}>
            <Avatar uri={item.avatarUrl} name={name} size={44} color={a.color} />
            <View style={{ flex: 1 }}>
              <AppText variant="cardTitle" numberOfLines={1}>
                {name}
              </AppText>
              <AppText variant="caption" tone="muted">
                {t("mobile.settings.blockedAgo", "Blocked {time}", { time: timeAgo(item.createdAt) })}
              </AppText>
            </View>
            <Button title={t("mobile.settings.unblock", "Unblock")} variant="secondary" size="sm" color={a.color} disabled={block.isPending} onPress={() => void unblock(item.userId, name)} />
          </View>
        );
      }}
      ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: colors.borderSoft }} />}
      ListEmptyComponent={
        blocks.isPending ? (
          <LoadingView />
        ) : blocks.isError ? (
          <ErrorView error={blocks.error} onRetry={() => blocks.refetch()} />
        ) : (
          <EmptyState emoji="🕊️" title={t("mobile.settings.blockedEmptyTitle", "You haven't blocked anyone")} message={t("mobile.settings.blockedEmptyMessage", "You can block someone from their profile if you ever need to.")} color={a.color} />
        )
      }
      refreshing={blocks.isRefetching}
      onRefresh={() => void blocks.refetch()}
    />
  );
}
