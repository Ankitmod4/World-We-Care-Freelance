import { memo } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { ReflectionCard, useDailyReflection, useDeleteJournalEntry, useJournal, useShareJournalEntry } from "@/features/journal";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { chooseAction, confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { fonts, statusColors, useTheme } from "@/theme";
import { AppText, Button, EmptyState, ErrorView, GroupHeading, LoadingMore, LoadingView, PageList, StatusPill, toast, useCardLook } from "@/ui";
import type { Account } from "@/types/api-types";

const EntryCard = memo(function EntryCard({ entry }: { entry: Account.AccountJournalEntry }) {
  const { colors, spacing, gold } = useTheme();
  const card = useCardLook();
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

  const when = t.date(entry.createdAt, { weekday: "long", day: "numeric", month: "long" });
  return (
    <View style={[card, { padding: spacing.lg - 2, gap: spacing.sm }]}>
      <Pressable
        onPress={() => router.push({ pathname: "/journal/entry", params: { id: entry.id } })}
        accessibilityRole="button"
        accessibilityLabel={t("mobile.journal.openEntryA11y", "Entry from {date}. Open to edit", { date: when })}
        style={({ pressed }) => ({ gap: spacing.sm, opacity: pressed ? 0.8 : 1 })}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
          <AppText style={{ flex: 1, color: gold, fontSize: 11.5, lineHeight: 15, fontWeight: "600", letterSpacing: 1.4, textTransform: "uppercase" }}>
            {when}
            {entry.updatedAt !== entry.createdAt ? t("mobile.journal.editedSuffix", " · edited") : ""}
          </AppText>
          {entry.sharedPostId ? <StatusPill label={t("mobile.journal.sharedPill", "Shared")} color={statusColors.success} /> : null}
        </View>
        {entry.question ? (
          <AppText style={{ fontFamily: fonts.displayItalic, fontStyle: "italic", fontSize: 16, lineHeight: 22, color: colors.textMuted }}>{entry.question.body}</AppText>
        ) : null}
        <AppText numberOfLines={6} style={{ fontSize: 15, lineHeight: 22 }}>
          {entry.body}
        </AppText>
        <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 16 }}>
          {timeAgo(entry.createdAt)}
        </AppText>
      </Pressable>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.xs }}>
        {entry.sharedPostId ? (
          <Button
            title={t("mobile.journal.viewPost", "View post")}
            icon="open-in-new"
            variant="tonal"
            size="sm"
            onPress={() => router.push({ pathname: "/post/[id]", params: { id: entry.sharedPostId ?? "" } })}
          />
        ) : (
          <Button title={t("mobile.journal.share", "Share")} icon="ios-share" variant="tonal" size="sm" disabled={share.isPending} onPress={() => void onShare()} />
        )}
        <Button title={t("mobile.journal.edit", "Edit")} icon="edit" variant="secondary" size="sm" onPress={() => router.push({ pathname: "/journal/entry", params: { id: entry.id } })} />
        <Button title={t("mobile.journal.delete", "Delete")} icon="delete-outline" variant="ghost" size="sm" color={colors.danger} disabled={remove.isPending} onPress={() => void onDelete()} />
      </View>
    </View>
  );
});

export default function JournalScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const journal = useJournal();
  const reflection = useDailyReflection();
  // With no question today the reflection card already offers "Write an entry".
  const promptShown = !!reflection.data && !reflection.data.question;

  return (
    <PageList
      area="journal"
      title={t("mobile.journal.titleShort", "Journal")}
      action={{ label: t("mobile.journal.write", "Write"), icon: "add", onPress: () => router.push("/journal/entry") }}
      intro={
        <View style={{ gap: spacing.lg + 4 }}>
          <ReflectionCard />
          {journal.entries.length ? (
            <GroupHeading
              label={t.plural("mobile.journal.entriesCount", journal.total, { one: "{count} private entry", other: "{count} private entries" })}
            />
          ) : null}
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
        ) : promptShown ? undefined : (
          <EmptyState
            emoji="📓"
            title={t("mobile.journal.emptyTitle", "Your journal is private")}
            message={t("mobile.journal.emptyMessage", "Only you can see it. Write whatever's on your mind.")}
            actionLabel={t("mobile.journal.writeFirstEntry", "Write your first entry")}
            onAction={() => router.push("/journal/entry")}
          />
        )
      }
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (journal.hasNextPage && !journal.isFetchingNextPage) void journal.fetchNextPage();
      }}
      ListFooterComponent={journal.isFetchingNextPage ? <LoadingMore /> : undefined}
      refreshing={journal.isRefetching && !journal.isFetchingNextPage}
      onRefresh={() => void journal.refetch()}
    />
  );
}
