import { memo } from "react";
import { ActivityIndicator, View } from "react-native";
import { router } from "expo-router";
import { ReflectionCard, useDeleteJournalEntry, useJournal, useShareJournalEntry } from "@/features/journal";
import { errorMessage } from "@/lib/api";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, LoadingView, PageList, SectionHeader, StatusPill, toast } from "@/ui";
import type { Account } from "@/types/api-types";

const EntryCard = memo(function EntryCard({ entry }: { entry: Account.AccountJournalEntry }) {
  const { colors, spacing } = useTheme();
  const a = useArea("journal");
  const remove = useDeleteJournalEntry();
  const share = useShareJournalEntry();

  const onDelete = async () => {
    const ok = await confirmAction({
      title: "Delete this entry?",
      message: entry.sharedPostId ? "The entry is deleted. The post you shared from it stays on the feed." : "This permanently deletes the entry.",
      confirmText: "Delete",
      destructive: true,
    });
    if (!ok) return;
    remove.mutate(entry.id, { onSuccess: () => toast("Entry deleted.", "success"), onError: (e) => toast(errorMessage(e), "error") });
  };

  const onShare = async () => {
    const ok = await confirmAction({
      title: "Share this entry on the feed?",
      message: "A copy is posted to the community feed. You can share each entry once; editing it later won't change the post.",
      confirmText: "Share",
    });
    if (!ok) return;
    const anonymous = await confirmAction({
      title: "Post anonymously?",
      message: "Anonymous posts don't show your name or photo.",
      confirmText: "Anonymously",
      cancelText: "With my name",
    });
    share.mutate(
      { id: entry.id, isAnonymous: anonymous },
      { onSuccess: () => toast("Shared on the feed 💛", "success"), onError: (e) => toast(errorMessage(e), "error") },
    );
  };

  return (
    <Card color={a.color} style={{ backgroundColor: colors.surface }}>
      {entry.question ? (
        <View style={{ borderLeftWidth: 3, borderLeftColor: a.color, paddingLeft: spacing.sm }}>
          <AppText variant="caption" style={{ color: a.text, fontStyle: "italic" }}>
            {entry.question.body}
          </AppText>
        </View>
      ) : null}
      <AppText numberOfLines={8}>{entry.body}</AppText>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
        <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
          {timeAgo(entry.createdAt)}
          {entry.updatedAt !== entry.createdAt ? " · edited" : ""}
        </AppText>
        {entry.sharedPostId ? <StatusPill label="Shared" color={statusColors.success} /> : null}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: alpha(a.color, "22"), paddingTop: spacing.sm }}>
        <Button
          title="Edit"
          icon="edit"
          variant="tonal"
          size="sm"
          color={a.color}
          textColor={a.text}
          onPress={() => router.push({ pathname: "/journal/entry", params: { id: entry.id } })}
        />
        {!entry.sharedPostId ? (
          <Button title="Share" icon="ios-share" variant="tonal" size="sm" color={a.color} textColor={a.text} disabled={share.isPending} onPress={() => void onShare()} />
        ) : null}
        <Button title="Delete" icon="delete-outline" variant="ghost" size="sm" color={colors.danger} disabled={remove.isPending} onPress={() => void onDelete()} />
      </View>
    </Card>
  );
});

export default function JournalScreen() {
  const { spacing } = useTheme();
  const a = useArea("journal");
  const journal = useJournal();

  return (
    <PageList
      area="journal"
      title="Your journal 📓"
      subtitle={journal.total ? `${journal.total} private entr${journal.total === 1 ? "y" : "ies"} · only you can see them` : "Private. Only you can see it."}
      action={{ label: "Write", icon: "edit", onPress: () => router.push("/journal/entry") }}
      intro={
        <View style={{ gap: spacing.lg }}>
          <ReflectionCard />
          <SectionHeader title="Entries ✍️" />
        </View>
      }
      data={journal.entries}
      keyExtractor={(e) => e.id}
      renderItem={({ item }) => <EntryCard entry={item} />}
      ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      ListEmptyComponent={
        journal.isPending ? (
          <LoadingView />
        ) : journal.isError ? (
          <ErrorView error={journal.error} onRetry={() => journal.refetch()} />
        ) : (
          <EmptyState
            emoji="📓"
            title="Your journal is private"
            message="Only you can see it. Write whatever's on your mind."
            color={a.color}
            actionLabel="Write your first entry"
            onAction={() => router.push("/journal/entry")}
          />
        )
      }
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (journal.hasNextPage && !journal.isFetchingNextPage) void journal.fetchNextPage();
      }}
      ListFooterComponent={journal.isFetchingNextPage ? <ActivityIndicator color={a.color} style={{ margin: spacing.lg }} /> : undefined}
      refreshing={journal.isRefetching && !journal.isFetchingNextPage}
      onRefresh={() => void journal.refetch()}
    />
  );
}
