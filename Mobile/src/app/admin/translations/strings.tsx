import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { adminKey, translationsAdmin, useAdminMutation, useAdminQuery } from "@/features/admin";
import { msg, useT, type Msg } from "@/lib/i18n";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, Chip, EmptyState, ErrorView, LoadingView, Pager, PageList, SearchField, StatusPill, TextField } from "@/ui";
import type { AdminCore } from "@/types/api-types";

type Filter = NonNullable<AdminCore.AdminStringsQuery["filter"]>;
const PAGE = 30;

const FILTER_LABEL: Record<Filter, Msg> = {
  missing: msg("mobile.admin.translations.filterMissing", "Missing"),
  machine: msg("mobile.admin.translations.machine", "Machine"),
  stale: msg("mobile.admin.translations.stale", "Out of date"),
  reviewed: msg("mobile.admin.translations.reviewed", "Reviewed"),
  all: msg("mobile.admin.translations.filterAll", "All"),
};

/** `{name}` placeholders in a string (the machine-translate step treats a translation missing one as broken). */
function placeholders(text: string): string[] {
  return Array.from(new Set(text.match(/\{[a-zA-Z0-9_]+\}/g) ?? []));
}

function StringRow({ row, locale }: { row: AdminCore.AdminTranslationString; locale: string }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const a = useArea("search");
  const [value, setValue] = useState(row.value ?? "");
  const save = useAdminMutation((b: AdminCore.AdminStringSaveRequest) => translationsAdmin.saveString(b), { success: t("mobile.admin.translations.saved", "Saved ✨"), invalidate: [["admin", "strings", locale], ["admin", "locales"]] });
  const changed = value !== (row.value ?? "");
  const missing = value.trim() ? placeholders(row.english).filter((ph) => !value.includes(ph)) : [];

  return (
    <Card>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, alignItems: "center" }}>
        <AppText variant="caption" tone="muted" style={{ flex: 1 }} numberOfLines={1}>
          {row.key}
        </AppText>
        {row.stale ? <StatusPill label={t("mobile.admin.translations.stale", "Out of date")} color={statusColors.warning} /> : null}
        {row.source ? <StatusPill label={row.source === "GOOGLE" ? t("mobile.admin.translations.machine", "Machine") : t("mobile.admin.translations.human", "Human")} color={row.source === "GOOGLE" ? a.second : a.color} /> : null}
        {row.reviewed ? <StatusPill label={t("mobile.admin.translations.reviewed", "Reviewed")} color={statusColors.success} /> : null}
      </View>
      <AppText style={{ fontWeight: "600" }}>{row.english}</AppText>
      {row.context ? <AppText variant="caption" tone="muted">{t("mobile.admin.translations.context", "Context: {context}", { context: row.context })}</AppText> : null}
      <TextField
        label={t("mobile.admin.translations.translation", "Translation")}
        value={value}
        onChangeText={setValue}
        multiline
        placeholder={t("mobile.admin.translations.notTranslated", "Not translated yet")}
        error={missing.length ? t("mobile.admin.translations.missingPlaceholders", "Keep these exactly as they are: {list}", { list: missing.join(" ") }) : undefined}
      />
      <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
        <Button title={t("mobile.admin.translations.save", "Save")} icon="save" size="sm" color={a.strong} disabled={!changed || !value.trim() || save.isPending} onPress={() => save.mutate({ stringId: row.id, locale, value: value.trim() })} />
        {row.value && !row.reviewed && !changed ? (
          <Button title={t("mobile.admin.translations.markReviewed", "Mark reviewed")} icon="verified" variant="tonal" size="sm" color={statusColors.success} disabled={save.isPending} onPress={() => save.mutate({ stringId: row.id, locale, action: "review" })} />
        ) : null}
        {changed ? <Button title={t("mobile.admin.translations.undo", "Undo")} variant="ghost" size="sm" color={colors.textMuted} onPress={() => setValue(row.value ?? "")} /> : null}
      </View>
    </Card>
  );
}

export default function TranslationStrings() {
  const { spacing } = useTheme();
  const t = useT();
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
      title={t("mobile.admin.translations.stringsTitle", "{language} strings 🌐", { language: name ?? locale })}
      subtitle={
        list.data
          ? filter === "missing"
            ? t.plural("mobile.admin.translations.countMissing", total, { one: "{count} missing string", other: "{count} missing strings" })
            : filter === "machine"
              ? t.plural("mobile.admin.translations.countMachine", total, { one: "{count} machine string", other: "{count} machine strings" })
              : filter === "stale"
                ? t.plural("mobile.admin.translations.countStale", total, { one: "{count} stale string", other: "{count} stale strings" })
                : filter === "reviewed"
                  ? t.plural("mobile.admin.translations.countReviewed", total, { one: "{count} reviewed string", other: "{count} reviewed strings" })
                  : t.plural("mobile.admin.translations.countAll", total, { one: "{count} string", other: "{count} strings" })
          : undefined
      }
      controls={
        <View style={{ gap: spacing.sm }}>
          <SearchField value={q} onChangeText={(v) => { setQ(v); setPage(1); }} label={t("mobile.admin.translations.searchLabel", "Search strings")} placeholder={t("mobile.admin.translations.searchPlaceholder", "Search English, key or translation")} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {(["missing", "machine", "stale", "reviewed", "all"] as const).map((f) => (
              <Chip key={f} label={t.msg(FILTER_LABEL[f])} color={a.color} activeColor={a.strong} textColor={a.text} active={filter === f} onPress={() => { setFilter(f); setPage(1); }} />
            ))}
          </View>
        </View>
      }
      data={list.data?.rows ?? []}
      keyExtractor={(r) => r.id}
      renderItem={({ item }) => <StringRow key={`${item.id}-${item.value ?? ""}`} row={item} locale={locale} />}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={list.isPending ? <LoadingView /> : list.isError ? <ErrorView error={list.error} onRetry={() => list.refetch()} /> : <EmptyState emoji="🎉" title={filter === "missing" ? t("mobile.admin.translations.allTranslated", "Everything is translated") : t("mobile.admin.translations.emptyOther", "Nothing here")} message={t("mobile.admin.translations.tryAnotherFilter", "Try another filter.")} color={a.color} />}
      ListFooterComponent={list.data ? <Pager page={page} pageCount={Math.max(1, Math.ceil(total / PAGE))} total={total} onPage={setPage} color={a.color} /> : undefined}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
