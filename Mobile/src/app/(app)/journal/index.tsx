import { memo } from "react";
import { ActivityIndicator, View } from "react-native";
import { router } from "expo-router";
import { ReflectionCard, useDeleteJournalEntry, useJournal, useShareJournalEntry } from "@/features/journal";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { chooseAction, confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, LoadingView, PageList, SectionHeader, StatusPill, toast } from "@/ui";
import type { Account } from "@/types/api-types";

const EntryCard = memo(function EntryCard({ entry }: { entry: Account.AccountJournalEntry }) {
  const { colors, spacing } = useTheme();
  const a = useArea("journal");
  const t = useT();
  const remove = useDeleteJournalEntry();
  const share = useShareJournalEntry();

  const onDelete = async () => {
    const ok = await confirmAction({
      title: t("mobile.journal.deleteConfirmTitle", "Delete this entry?"),
      message: entry.sharedPostId
        ? t("mobile.journal.deleteSharedMessage", "The entry is deleted. The post you shared from it stays on the feed.")
        : t("mobile.journal.deleteMessage", "This permanently deletes the entry."),
      confirmText: t("mobile.journal.delete", "Delete"),
      destructive: true,
    });
    if (!ok) return;
    remove.mutate(entry.id, { onSuccess: () => toast(t("mobile.journal.deleted", "Entry deleted."), "success"), onError: (e) => toast(errorMessage(e), "error") });
  };

  const onShare = async () => {
    const ok = await confirmAction({
      title: t("mobile.journal.shareConfirmTitle", "Share this entry on the feed?"),
      message: t(
        "mobile.journal.shareConfirmMessage",
        "A copy is posted to the community feed. You can share each entry once; editing it later won't change the post.",
      ),
      confirmText: t("mobile.journal.share", "Share"),
    });
    if (!ok) return;
    const as = await chooseAction({
      title: t("mobile.journal.anonymousTitle", "Post anonymously?"),
      message: t("mobile.journal.anonymousMessage", "Anonymous posts don't show your name or photo."),
      choices: [
        { value: "named", label: t("mobile.journal.withMyName", "With my name") },
        { value: "anonymous", label: t("mobile.journal.anonymously", "Anonymously") },
      ],
    });
    if (!as) return;
    share.mutate(
      { id: entry.id, isAnonymous: as === "anonymous" },
      {
        onSuccess: async ({ postId }) => {
          const view = await confirmAction({
            title: t("mobile.journal.shared", "Shared on the feed"),
            message: t("mobile.journal.sharedMessage", "A copy of this entry is now a post. Your journal entry stays private."),
            confirmText: t("mobile.journal.viewPost", "View post"),
            cancelText: t("mobile.journal.notNow", "Not now"),
          });
          if (view) router.push({ pathname: "/post/[id]", params: { id: postId } });
        },
        onError: (e) => toast(errorMessage(e), "error"),
      },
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
          {entry.updatedAt !== entry.createdAt ? t("mobile.journal.editedSuffix", " · edited") : ""}
        </AppText>
        {entry.sharedPostId ? <StatusPill label={t("mobile.journal.sharedPill", "Shared")} color={statusColors.success} /> : null}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: alpha(a.color, "22"), paddingTop: spacing.sm }}>
        <Button
          title={t("mobile.journal.edit", "Edit")}
          icon="edit"
          variant="tonal"
          size="sm"
          color={a.color}
          textColor={a.text}
          onPress={() => router.push({ pathname: "/journal/entry", params: { id: entry.id } })}
        />
        {entry.sharedPostId ? (
          <Button
            title={t("mobile.journal.viewPost", "View post")}
            icon="open-in-new"
            variant="tonal"
            size="sm"
            color={a.color}
            textColor={a.text}
            onPress={() => router.push({ pathname: "/post/[id]", params: { id: entry.sharedPostId ?? "" } })}
          />
        ) : (
          <Button title={t("mobile.journal.share", "Share")} icon="ios-share" variant="tonal" size="sm" color={a.color} textColor={a.text} disabled={share.isPending} onPress={() => void onShare()} />
        )}
        <Button title={t("mobile.journal.delete", "Delete")} icon="delete-outline" variant="ghost" size="sm" color={colors.danger} disabled={remove.isPending} onPress={() => void onDelete()} />
      </View>
    </Card>
  );
});

export default function JournalScreen() {
  const { spacing } = useTheme();
  const a = useArea("journal");
  const t = useT();
  const journal = useJournal();

  return (
    <PageList
      area="journal"
      title={t("mobile.journal.title", "Your journal")}
      subtitle={
        journal.total
          ? t.plural("mobile.journal.totalEntries", journal.total, {
              one: "{count} private entry · only you can see them",
              other: "{count} private entries · only you can see them",
            })
          : t("mobile.journal.subtitleEmpty", "Private. Only you can see it.")
      }
      action={{ label: t("mobile.journal.write", "Write"), icon: "edit", onPress: () => router.push("/journal/entry") }}
      intro={
        <View style={{ gap: spacing.lg }}>
          <ReflectionCard />
          <SectionHeader emoji="✍️" title={t("mobile.journal.entriesHeading", "Entries")} />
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
            title={t("mobile.journal.emptyTitle", "Your journal is private")}
            message={t("mobile.journal.emptyMessage", "Only you can see it. Write whatever's on your mind.")}
            color={a.color}
            actionLabel={t("mobile.journal.writeFirstEntry", "Write your first entry")}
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
