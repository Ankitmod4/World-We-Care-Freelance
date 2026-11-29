import { View } from "react-native";
import { useBlock, useBlocks } from "@/features/social";
import { errorMessage } from "@/lib/api";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { useArea, useTheme } from "@/theme";
import { AppText, Avatar, Button, EmptyState, ErrorView, LoadingView, PageList, toast } from "@/ui";

export default function BlockedMembersScreen() {
  const { colors, spacing } = useTheme();
  const a = useArea("social");
  const blocks = useBlocks();
  const block = useBlock();

  const unblock = async (userId: string, name: string) => {
    const ok = await confirmAction({
      title: `Unblock ${name}?`,
      message: "You'll see each other's posts again. Follows aren't restored.",
      confirmText: "Unblock",
    });
    if (!ok) return;
    block.mutate({ userId, block: false }, { onSuccess: () => toast(`${name} is unblocked.`, "success"), onError: (e) => toast(errorMessage(e), "error") });
  };

  return (
    <PageList
      area="social"
      title="Blocked members 🚫"
      subtitle="They can't see your posts or message you, and you won't see theirs."
      data={blocks.data ?? []}
      keyExtractor={(b) => b.userId}
      renderItem={({ item }) => {
        const name = item.displayName || "Unknown member";
        return (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm }}>
            <Avatar uri={item.avatarUrl} name={name} size={44} color={a.color} />
            <View style={{ flex: 1 }}>
              <AppText variant="cardTitle" numberOfLines={1}>
                {name}
              </AppText>
              <AppText variant="caption" tone="muted">
                Blocked {timeAgo(item.createdAt)}
              </AppText>
            </View>
            <Button title="Unblock" variant="secondary" size="sm" color={a.color} disabled={block.isPending} onPress={() => void unblock(item.userId, name)} />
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
          <EmptyState emoji="🕊️" title="You haven't blocked anyone" message="You can block someone from their profile if you ever need to." color={a.color} />
        )
      }
      refreshing={blocks.isRefetching}
      onRefresh={() => void blocks.refetch()}
    />
  );
}
