import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { adminKey, translationsAdmin, useAdminMutation, useAdminQuery } from "@/features/admin";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, Chip, EmptyState, ErrorView, LoadingView, Pager, PageList, SearchField, StatusPill, TextField } from "@/ui";
import type { AdminCore } from "@/types/api-types";

type Filter = NonNullable<AdminCore.AdminStringsQuery["filter"]>;
const PAGE = 30;

function StringRow({ row, locale }: { row: AdminCore.AdminTranslationString; locale: string }) {
  const { colors, spacing } = useTheme();
  const a = useArea("search");
  const [value, setValue] = useState(row.value ?? "");
  const save = useAdminMutation((b: AdminCore.AdminStringSaveRequest) => translationsAdmin.saveString(b), { success: "Saved ✨", invalidate: [["admin", "strings", locale], ["admin", "locales"]] });
  const changed = value !== (row.value ?? "");

  return (
    <Card>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, alignItems: "center" }}>
        <AppText variant="caption" tone="muted" style={{ flex: 1 }} numberOfLines={1}>
          {row.key}
        </AppText>
        {row.stale ? <StatusPill label="Out of date" color={statusColors.warning} /> : null}
        {row.source ? <StatusPill label={row.source === "GOOGLE" ? "Machine" : "Human"} color={row.source === "GOOGLE" ? a.second : a.color} /> : null}
        {row.reviewed ? <StatusPill label="Reviewed" color={statusColors.success} /> : null}
      </View>
      <AppText style={{ fontWeight: "600" }}>{row.english}</AppText>
      {row.context ? <AppText variant="caption" tone="muted">Context: {row.context}</AppText> : null}
      <TextField label="Translation" value={value} onChangeText={setValue} multiline placeholder="Not translated yet" />
      <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
        <Button title="Save" icon="save" size="sm" color={a.strong} disabled={!changed || !value.trim() || save.isPending} onPress={() => save.mutate({ stringId: row.id, locale, value: value.trim() })} />
        {row.value && !row.reviewed && !changed ? (
          <Button title="Mark reviewed" icon="verified" variant="tonal" size="sm" color={statusColors.success} disabled={save.isPending} onPress={() => save.mutate({ stringId: row.id, locale, action: "review" })} />
        ) : null}
        {changed ? <Button title="Undo" variant="ghost" size="sm" color={colors.textMuted} onPress={() => setValue(row.value ?? "")} /> : null}
      </View>
    </Card>
  );
}

export default function TranslationStrings() {
  const { spacing } = useTheme();
  const a = useArea("search");
  const { locale = "", name } = useLocalSearchParams<{ locale: string; name?: string }>();
  const [filter, setFilter] = useState<Filter>("missing");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const list = useAdminQuery(adminKey("strings", locale, filter, q.trim(), page), () => translationsAdmin.strings({ locale, filter, q: q.trim() || undefined, take: PAGE, skip: (page - 1) * PAGE }), !!locale);
  const total = list.data?.total ?? 0;

  return (
    <PageList
      area="search"
      title={`${name ?? locale} strings 🌐`}
      subtitle={list.data ? `${total} ${filter === "all" ? "" : filter} strings` : undefined}
      controls={
        <View style={{ gap: spacing.sm }}>
          <SearchField value={q} onChangeText={(t) => { setQ(t); setPage(1); }} label="Search strings" placeholder="Search English, key or translation" />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {(["missing", "machine", "stale", "reviewed", "all"] as const).map((f) => (
              <Chip key={f} label={f === "machine" ? "Machine" : f === "stale" ? "Out of date" : f.charAt(0).toUpperCase() + f.slice(1)} color={a.color} activeColor={a.strong} textColor={a.text} active={filter === f} onPress={() => { setFilter(f); setPage(1); }} />
            ))}
          </View>
        </View>
      }
      data={list.data?.rows ?? []}
      keyExtractor={(r) => r.id}
      renderItem={({ item }) => <StringRow key={`${item.id}-${item.value ?? ""}`} row={item} locale={locale} />}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={list.isPending ? <LoadingView /> : list.isError ? <ErrorView error={list.error} onRetry={() => list.refetch()} /> : <EmptyState emoji="🎉" title={filter === "missing" ? "Everything is translated" : "Nothing here"} message="Try another filter." color={a.color} />}
      ListFooterComponent={list.data ? <Pager page={page} pageCount={Math.max(1, Math.ceil(total / PAGE))} total={total} onPage={setPage} color={a.color} /> : undefined}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
