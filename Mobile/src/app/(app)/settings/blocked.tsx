import { View } from "react-native";
import { useBlock, useBlocks } from "@/features/social";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { useTheme } from "@/theme";
import { AppText, Avatar, Button, EmptyState, ErrorView, LoadingView, PageList, toast, useCardLook } from "@/ui";

export default function BlockedMembersScreen() {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const blocks = useBlocks();
  const block = useBlock();

  const unblock = async (userId: string, name: string) => {
    const ok = await confirmAction({
      title: t("mobile.settings.unblockConfirmTitle", "Unblock {name}?", { name }),
      message: t("mobile.settings.unblockConfirmMessage", "You'll see each other's posts again. Your inspired and inspirers links aren't restored."),
      confirmText: t("mobile.settings.unblock", "Unblock"),
    });
    if (!ok) return;
    block.mutate({ userId, block: false }, { onSuccess: () => toast(t("mobile.settings.unblocked", "{name} is unblocked.", { name }), "success"), onError: (e) => toast(errorMessage(e), "error") });
  };

  return (
    <PageList
      area="profile"
      back
      title={t("mobile.settings.blockedTitle", "Blocked members")}
      subtitle={t("mobile.settings.blockedSubtitle", "They can't see your posts or message you, and you won't see theirs.")}
      data={blocks.data ?? []}
      keyExtractor={(b) => b.userId}
      renderItem={({ item }) => {
        const name = item.displayName || t("mobile.settings.unknownMember", "Unknown member");
        return (
          <View style={[card, { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md }]}>
            <Avatar uri={item.avatarUrl} name={name} size={44} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "700" }} numberOfLines={1}>
                {name}
              </AppText>
              <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
                {t("mobile.settings.blockedAgo", "Blocked {time}", { time: timeAgo(item.createdAt) })}
              </AppText>
            </View>
            <Button title={t("mobile.settings.unblock", "Unblock")} variant="secondary" size="sm" disabled={block.isPending} onPress={() => void unblock(item.userId, name)} />
          </View>
        );
      }}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm + 2 }} />}
      ListEmptyComponent={
        blocks.isPending ? (
          <LoadingView />
        ) : blocks.isError ? (
          <ErrorView error={blocks.error} onRetry={() => blocks.refetch()} />
        ) : (
          <EmptyState emoji="🕊️" title={t("mobile.settings.blockedEmptyTitle", "You haven't blocked anyone")} message={t("mobile.settings.blockedEmptyMessage", "You can block someone from their profile if you ever need to.")} />
        )
      }
      refreshing={blocks.isRefetching}
      onRefresh={() => void blocks.refetch()}
    />
  );
}
