import { memo, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { router } from "expo-router";
import { useSession } from "@/features/auth";
import { useBlocks, useMembers } from "@/features/social";
import { useT } from "@/lib/i18n";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Avatar, EmptyState, ErrorView, Icon, LoadingView, PageList, SearchField } from "@/ui";
import type { Account } from "@/types/api-types";

/** Pick a member to message → opens the thread (the conversation is created on the first send). */
export default function NewMessageScreen() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const a = useArea("messages");
  const meId = useSession((s) => s.user?.id);
  const [q, setQ] = useState("");
  const members = useMembers(q.trim(), "");
  const blocks = useBlocks();

  const blockedIds = useMemo(() => new Set((blocks.data ?? []).map((b) => b.userId)), [blocks.data]);
  // You can't message yourself or someone you've blocked (server rules).
  const people = members.members.filter((m) => m.id !== meId && !blockedIds.has(m.id));

  return (
    <PageList
      area="messages"
      title={t("mobile.messages.newTitle", "New message ✏️")}
      subtitle={t("mobile.messages.newSubtitle", "Who would you like to talk to?")}
      controls={<SearchField value={q} onChangeText={setQ} label={t("mobile.messages.searchMembers", "Search members")} placeholder={t("mobile.messages.searchPlaceholder", "Search by name")} autoFocus />}
      data={people}
      keyExtractor={(m) => m.id}
      renderItem={({ item }) => <PickRow member={item} />}
      ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: colors.borderSoft }} />}
      ListEmptyComponent={
        members.isPending ? (
          <LoadingView />
        ) : members.isError ? (
          <ErrorView error={members.error} onRetry={() => void members.refetch()} />
        ) : (
          <EmptyState
            emoji="🔍"
            title={q.trim() ? t("mobile.messages.searchNoMatch", "Nobody called “{query}”", { query: q.trim() }) : t("mobile.messages.noMembers", "No members to message yet")}
            message={q.trim() ? t("mobile.messages.searchNoMatchHint", "Check the spelling or try a first name.") : t("mobile.messages.noMembersHint", "The community is growing — check back soon.")}
            color={a.color}
            actionLabel={q.trim() ? t("mobile.messages.clearSearch", "Clear search") : undefined}
            onAction={q.trim() ? () => setQ("") : undefined}
          />
        )
      }
      ListFooterComponent={
        <View style={{ gap: spacing.md }}>
          {members.isFetchingNextPage ? <ActivityIndicator color={a.color} style={{ margin: spacing.lg }} /> : null}
          {people.length > 0 ? (
            <AppText variant="caption" tone="subtle" align="center" style={{ marginTop: spacing.lg }}>
              {t("mobile.messages.requestsHint", "If they don't follow you, your first message lands in their requests. 💌")}
            </AppText>
          ) : null}
        </View>
      }
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (members.hasNextPage && !members.isFetchingNextPage) void members.fetchNextPage();
      }}
      refreshing={members.isRefetching && !members.isFetchingNextPage}
      onRefresh={() => void members.refetch()}
    />
  );
}

const PickRow = memo(function PickRow({ member: m }: { member: Account.AccountMemberRow }) {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("messages");
  const sub = m.isFollowing
    ? t("mobile.messages.youFollow", "You follow them")
    : m.bio || m.location || t.plural("mobile.messages.followerCount", m.followerCount, { one: "{count} follower", other: "{count} followers" });
  return (
    <Pressable
      onPress={() => router.replace({ pathname: "/messages/[userId]", params: { userId: m.id, name: m.displayName } })}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.messages.messageA11y", "Message {name}", { name: m.displayName })}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        minHeight: 64,
        paddingVertical: spacing.sm,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Avatar uri={m.avatarUrl} name={m.displayName} size={44} color={a.color} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="cardTitle" numberOfLines={1}>
          {m.displayName}
        </AppText>
        <AppText variant="caption" tone="muted" numberOfLines={1}>
          {sub}
        </AppText>
      </View>
      <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: alpha(a.color, "1F") }}>
        <Icon name="chat-bubble-outline" size={18} color={a.text} />
      </View>
    </Pressable>
  );
});
