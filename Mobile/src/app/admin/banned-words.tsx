import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { adminKey, bannedWordsAdmin, useAdminMutation, useAdminQuery } from "@/features/admin";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Card, EmptyState, ErrorView, GradientButton, Icon, LoadingView, Page, SearchField, TextField } from "@/ui";

export default function BannedWords() {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("settings");
  const key = adminKey("banned-words");
  const list = useAdminQuery(key, bannedWordsAdmin.list);
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  const add = useAdminMutation((words: string) => bannedWordsAdmin.add({ words }), {
    success: (r) => (r.added ? `Added ${r.added} word${r.added === 1 ? "" : "s"}.` : "Those were already on the list."),
    invalidate: [key],
    onSuccess: () => setInput(""),
  });
  const remove = useAdminMutation(bannedWordsAdmin.remove, { success: "Removed.", invalidate: [key] });
  const words = useMemo(() => {
    const all = list.data?.words ?? [];
    const t = q.trim().toLowerCase();
    return t ? all.filter((w) => w.word.toLowerCase().includes(t)) : all;
  }, [list.data, q]);

  return (
    <Page area="settings" title="Banned words 🤐" subtitle={list.data ? `${list.data.words.length} words · masked with *** when shown` : undefined} refreshing={list.isRefetching} onRefresh={() => void list.refetch()}>
      <Card padding={spacing.lg}>
        <AppText variant="cardTitle">Add words</AppText>
        <AppText variant="caption" tone="muted">
          Whole words, any case. Posting still works — matches are masked when shown, and the stored text is unchanged.
        </AppText>
        <TextField label="Words" value={input} onChangeText={setInput} multiline placeholder="One per line, or separated by commas" autoCapitalize="none" />
        <GradientButton title="Add to the list" loadingTitle="Adding…" loading={add.isPending} disabled={!input.trim()} gradient={[a.strong, a.deep]} onPress={() => add.mutate(input)} />
      </Card>

      <SearchField value={q} onChangeText={setQ} label="Filter banned words" placeholder="Filter the list" />

      {list.isPending ? (
        <LoadingView />
      ) : list.isError ? (
        <ErrorView error={list.error} onRetry={() => list.refetch()} />
      ) : words.length === 0 ? (
        <EmptyState emoji="🤐" title={q.trim() ? "No match" : "No banned words yet"} message="Add words you don't want shown on the wall." color={a.color} />
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {words.map((w) => (
            <View key={w.id} style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingLeft: spacing.md, paddingRight: spacing.xs, paddingVertical: 4, borderRadius: radius.pill, borderWidth: 1, borderColor: alpha(a.color, "55"), backgroundColor: alpha(a.color, "12") }}>
              <AppText variant="label">{w.word}</AppText>
              <Pressable
                onPress={async () => {
                  if (await confirmAction({ title: `Remove “${w.word}”?`, confirmText: "Remove" })) remove.mutate(w.id);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${w.word}`}
                hitSlop={spacing.sm}
                style={{ padding: spacing.xs }}
              >
                <Icon name="close" size={16} color={colors.danger} />
              </Pressable>
            </View>
          ))}
        </View>
      )}
    </Page>
  );
}
