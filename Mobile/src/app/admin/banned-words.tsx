import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { adminKey, bannedWordsAdmin, useAdminMutation, useAdminQuery } from "@/features/admin";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, hitSlopFor, useArea, useTheme } from "@/theme";
import { AppText, Card, EmptyState, ErrorView, GradientButton, Icon, LoadingView, Page, SearchField, TextField } from "@/ui";

export default function BannedWords() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("settings");
  const key = adminKey("banned-words");
  const list = useAdminQuery(key, bannedWordsAdmin.list);
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  const add = useAdminMutation((words: string) => bannedWordsAdmin.add({ words }), {
    success: (r) => (r.added ? t.plural("mobile.admin.bannedWords.added", r.added, { one: "Added {count} word.", other: "Added {count} words." }) : t("mobile.admin.bannedWords.alreadyListed", "Those were already on the list.")),
    invalidate: [key],
    onSuccess: () => setInput(""),
  });
  const remove = useAdminMutation(bannedWordsAdmin.remove, { success: t("mobile.admin.bannedWords.removed", "Removed."), invalidate: [key] });
  const words = useMemo(() => {
    const all = list.data?.words ?? [];
    const needle = q.trim().toLowerCase();
    return needle ? all.filter((w) => w.word.toLowerCase().includes(needle)) : all;
  }, [list.data, q]);

  return (
    <Page area="settings" title={t("mobile.admin.bannedWords.title", "Banned words 🤐")} subtitle={list.data ? t.plural("mobile.admin.bannedWords.subtitle", list.data.words.length, { one: "{count} word · masked with *** when shown", other: "{count} words · masked with *** when shown" }) : undefined} refreshing={list.isRefetching} onRefresh={() => void list.refetch()}>
      <Card padding={spacing.lg}>
        <AppText variant="cardTitle">{t("mobile.admin.bannedWords.addTitle", "Add words")}</AppText>
        <AppText variant="caption" tone="muted">
          {t("mobile.admin.bannedWords.addHint", "Whole words, any case. Posting still works — matches are masked when shown, and the stored text is unchanged.")}
        </AppText>
        <TextField label={t("mobile.admin.bannedWords.words", "Words")} value={input} onChangeText={setInput} multiline placeholder={t("mobile.admin.bannedWords.wordsPlaceholder", "One per line, or separated by commas")} autoCapitalize="none" />
        <GradientButton title={t("mobile.admin.bannedWords.add", "Add to the list")} loadingTitle={t("mobile.admin.bannedWords.adding", "Adding…")} loading={add.isPending} disabled={!input.trim()} gradient={[a.strong, a.deep]} onPress={() => add.mutate(input)} />
      </Card>

      <SearchField value={q} onChangeText={setQ} label={t("mobile.admin.bannedWords.filterLabel", "Filter banned words")} placeholder={t("mobile.admin.bannedWords.filterPlaceholder", "Filter the list")} />

      {list.isPending ? (
        <LoadingView />
      ) : list.isError ? (
        <ErrorView error={list.error} onRetry={() => list.refetch()} />
      ) : words.length === 0 ? (
        <EmptyState emoji="🤐" title={q.trim() ? t("mobile.admin.bannedWords.noMatch", "No match") : t("mobile.admin.bannedWords.emptyTitle", "No banned words yet")} message={t("mobile.admin.bannedWords.emptyMessage", "Add words you don't want shown on the wall.")} color={a.color} />
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {words.map((w) => (
            <View key={w.id} style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingLeft: spacing.md, paddingRight: spacing.xs, paddingVertical: 4, borderRadius: radius.pill, borderWidth: 1, borderColor: alpha(a.color, "55"), backgroundColor: alpha(a.color, "12") }}>
              <AppText variant="label">{w.word}</AppText>
              <Pressable
                onPress={async () => {
                  if (await confirmAction({ title: t("mobile.admin.bannedWords.removeConfirmTitle", "Remove “{word}”?", { word: w.word }), confirmText: t("mobile.admin.bannedWords.remove", "Remove") })) remove.mutate(w.id);
                }}
                accessibilityRole="button"
                accessibilityLabel={t("mobile.admin.bannedWords.removeA11y", "Remove {word}", { word: w.word })}
                hitSlop={hitSlopFor(24)}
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
