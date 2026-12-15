import { memo, useMemo, useState } from "react";
import { TextInput, View } from "react-native";
import { router } from "expo-router";
import { useSession } from "@/features/auth";
import { InboxRow, RowDivider } from "@/features/messages";
import { useBlocks, useMembers } from "@/features/social";
import { useT } from "@/lib/i18n";
import { fonts, useTheme } from "@/theme";
import { AppText, Button, EmptyState, ErrorView, GroupHeading, LoadingMore, PageList, SkeletonRow, useFieldLook } from "@/ui";
import type { Account } from "@/types/api-types";

type Row = { kind: "heading"; key: string; label: string } | { kind: "member"; key: string; m: Account.AccountMemberRow; last: boolean };

/** Pick a member to message → opens the thread (the conversation is created on the first send). */
export default function NewMessageScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const meId = useSession((s) => s.user?.id);
  const [q, setQ] = useState("");
  const members = useMembers(q.trim(), "");
  const blocks = useBlocks();

  const blockedIds = useMemo(() => new Set((blocks.data ?? []).map((b) => b.userId)), [blocks.data]);
  const rows = useMemo<Row[]>(() => {
    // You can't message yourself or someone you've blocked (server rules).
    const people = members.members.filter((m) => m.id !== meId && !blockedIds.has(m.id));
    const following = people.filter((m) => m.isFollowing);
    const others = people.filter((m) => !m.isFollowing);
    const out: Row[] = [];
    const group = (label: string, key: string, list: Account.AccountMemberRow[]) => {
      if (!list.length) return;
      out.push({ kind: "heading", key, label });
      list.forEach((m, i) => out.push({ kind: "member", key: m.id, m, last: i === list.length - 1 }));
    };
    group(t("mobile.messages.peopleYouFollow", "Your inspirers"), "h-following", following);
    group(t("mobile.messages.otherMembers", "Other members"), "h-others", others);
    return out;
  }, [members.members, meId, blockedIds, t]);

  return (
    <PageList<Row>
      area="messages"
      title={t("mobile.messages.newTitle", "New message")}
      close
      controls={<ToField value={q} onChangeText={setQ} />}
      data={members.isPending ? [] : rows}
      keyExtractor={(r) => r.key}
      renderItem={({ item, index }) =>
        item.kind === "heading" ? (
          <View style={{ paddingTop: index === 0 ? 0 : spacing.lg, paddingBottom: spacing.xxs }}>
            <GroupHeading label={item.label} />
          </View>
        ) : (
          <View>
            <PickRow member={item.m} />
            {item.last ? null : <RowDivider />}
          </View>
        )
      }
      ListEmptyComponent={
        members.isPending ? (
          <View style={{ gap: spacing.sm }}>
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </View>
        ) : members.isError ? (
          <ErrorView error={members.error} onRetry={() => void members.refetch()} />
        ) : (
          <EmptyState
            emoji="🔍"
            title={q.trim() ? t("mobile.messages.searchNoMatch", "Nobody called “{query}”", { query: q.trim() }) : t("mobile.messages.noMembers", "No members to message yet")}
            message={q.trim() ? t("mobile.messages.searchNoMatchHint", "Check the spelling or try a first name.") : t("mobile.messages.noMembersHint", "The community is growing — check back soon.")}
            actionLabel={q.trim() ? t("mobile.messages.clearSearch", "Clear search") : undefined}
            onAction={q.trim() ? () => setQ("") : undefined}
          />
        )
      }
      ListFooterComponent={
        <View style={{ gap: spacing.md }}>
          {members.isFetchingNextPage ? <LoadingMore /> : null}
          {rows.length > 0 ? (
            <AppText variant="caption" tone="subtle" align="center" style={{ marginTop: spacing.lg }}>
              {t("mobile.messages.requestsHint", "If they aren't inspired by you, your first message lands in their requests.")}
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

/** "To:" box from the designs: glass field, muted "To:", the name you're typing. */
function ToField({ value, onChangeText }: { value: string; onChangeText: (v: string) => void }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const look = useFieldLook(false);
  return (
    <View style={[look, { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 50, paddingHorizontal: spacing.lg }]}>
      <AppText tone="muted" style={{ fontSize: 15, lineHeight: 20 }}>
        {t("mobile.messages.to", "To:")}
      </AppText>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        accessibilityLabel={t("mobile.messages.searchMembers", "Search members")}
        placeholder={t("mobile.messages.searchPlaceholder", "Search by name")}
        placeholderTextColor={colors.textSubtle}
        autoFocus
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="search"
        style={{ flex: 1, minWidth: 0, color: colors.text, fontSize: 15, lineHeight: 20, fontFamily: fonts.semibold, paddingVertical: spacing.sm }}
      />
    </View>
  );
}

const PickRow = memo(function PickRow({ member: m }: { member: Account.AccountMemberRow }) {
  const t = useT();
  const open = () => router.replace({ pathname: "/messages/[userId]", params: { userId: m.id, name: m.displayName } });
  const sub = m.isFollowing
    ? t("mobile.messages.youFollow", "They inspire you")
    : m.bio || m.location || t.plural("mobile.messages.followerCount", m.followerCount, { one: "{count} inspired", other: "{count} inspired" });
  return (
    <InboxRow
      avatarName={m.displayName}
      avatarUri={m.avatarUrl}
      title={m.displayName}
      subtitle={sub.replace(/\s+/g, " ")}
      subtitleLines={2}
      onPress={open}
      accessibilityLabel={t("mobile.messages.messageA11y", "Message {name}", { name: m.displayName })}
      right={<Button title={t("mobile.messages.select", "Select")} variant="secondary" size="sm" onPress={open} accessibilityLabel={t("mobile.messages.messageA11y", "Message {name}", { name: m.displayName })} />}
    />
  );
});
