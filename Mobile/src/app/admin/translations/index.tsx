import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { adminKey, translationsAdmin, useAdminCan, useAdminMutation, useAdminQuery } from "@/features/admin";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, statusColors, useArea, useStatusColors, useTheme } from "@/theme";
import { AppText, Button, Card, Checkbox, ErrorView, FormSection, GroupHeading, Icon, LoadingView, Page, promptText, SelectField, StatTile, StatusPill, TextField, toast } from "@/ui";
import type { AdminCore } from "@/types/api-types";

export default function Translations() {
  const { colors, spacing, radius } = useTheme();
  const stText = useStatusColors().text;
  const t = useT();
  const a = useArea("search");
  // prune:true needs OWNER/ADMIN (same tier as the content deletes).
  const canPrune = useAdminCan("deleteContent");
  const key = adminKey("locales");
  const q = useAdminQuery(key, translationsAdmin.locales);
  const [probe, setProbe] = useState("");
  const [includeStale, setIncludeStale] = useState(true);
  const [limit, setLimit] = useState("");
  const [openList, setOpenList] = useState<"added" | "changed" | "removed" | "collisions" | "problems" | null>(null);
  const health = useAdminQuery(adminKey("content-health"), () => translationsAdmin.contentHealth());
  const post = useAdminMutation(translationsAdmin.postLocales, { invalidate: [key] });
  const translate = useAdminMutation(translationsAdmin.translate, { success: (r) => t("mobile.admin.translations.translatedResult", "Translated {translated}, skipped {skipped} ✨", { translated: t.number(r.translated), skipped: t.number(r.skipped) }), invalidate: [key] });
  const extract = useAdminMutation(translationsAdmin.extract, { invalidate: [key] });
  // `probe` is a locale code: the server translates a short test phrase into it.
  const probeRun = useAdminMutation((locale: string) => translationsAdmin.contentHealth(locale), { invalidate: [] });

  if (q.isPending) return <LoadingView />;
  const d = q.data;
  if (!d) return <ErrorView error={q.error} onRetry={() => void q.refetch()} />;

  const setKey = async () => {
    const k = await promptText({ title: t("mobile.admin.translations.keyPromptTitle", "Google Translate API key"), message: t("mobile.admin.translations.keyPromptMessage", "Stored on the server. Leave empty and save to clear the saved key."), confirmText: t("mobile.admin.translations.saveKey", "Save key"), multiline: false });
    if (k !== null) post.mutate({ action: "key", apiKey: k }, { onSuccess: () => toast(k ? t("mobile.admin.translations.keySaved", "Key saved ✨") : t("mobile.admin.translations.keyCleared", "Key cleared."), "success") });
  };
  const clearKey = async () => {
    if (await confirmAction({ title: t("mobile.admin.translations.clearKeyTitle", "Clear the saved key?"), message: t("mobile.admin.translations.clearKeyMessage", "The server falls back to its environment key, if it has one."), confirmText: t("mobile.admin.translations.clearKey", "Clear key"), destructive: true }))
      post.mutate({ action: "key", apiKey: "" }, { onSuccess: () => toast(t("mobile.admin.translations.keyCleared", "Key cleared."), "success") });
  };
  const limitN = Number(limit);
  const runTranslate = async (l: AdminCore.AdminLocale) => {
    if (
      await confirmAction({
        title: t("mobile.admin.translations.machineConfirmTitle", "Machine-translate {language}?", { language: l.name }),
        message: includeStale
          ? t("mobile.admin.translations.machineConfirmStale", "Missing, broken and out-of-date machine strings are sent to Google Translate (it costs API credit). Human and reviewed translations aren't touched.")
          : t("mobile.admin.translations.machineConfirmMessage", "Missing strings are sent to Google Translate (it costs API credit). Reviewed translations aren't touched."),
        confirmText: t("mobile.admin.translations.translate", "Translate"),
      })
    )
      translate.mutate({ locale: l.code, includeStale, ...(limit.trim() && Number.isInteger(limitN) && limitN > 0 ? { limit: limitN } : {}) });
  };
  const runExtract = async (apply: boolean, prune: boolean) => {
    if (apply && !(await confirmAction({ title: prune ? t("mobile.admin.translations.pruneConfirmTitle", "Write and prune?") : t("mobile.admin.translations.writeConfirmTitle", "Write new strings?"), message: prune ? t("mobile.admin.translations.pruneConfirmMessage", "Strings no longer found in the code are deleted with their translations (owner/admin).") : t("mobile.admin.translations.writeConfirmMessage", "New and changed strings are saved to the catalogue."), confirmText: prune ? t("mobile.admin.translations.writeAndPrune", "Write & prune") : t("mobile.admin.translations.write", "Write"), destructive: prune }))) return;
    extract.mutate({ apply, prune });
  };

  const e = extract.data;

  const listLabel = {
    added: t("mobile.admin.translations.listAdded", "New"),
    changed: t("mobile.admin.translations.listChanged", "Changed (translations go out of date)"),
    removed: t("mobile.admin.translations.listRemoved", "Gone from the code"),
    collisions: t("mobile.admin.translations.listCollisions", "Collisions"),
    problems: t("mobile.admin.translations.listProblems", "Problems"),
  } as const;
  const listLines = (k: NonNullable<typeof openList>): string[] => {
    if (!e) return [];
    if (k === "collisions") return e.collisions.map((c) => `${c.key}: ${c.variants.map((v) => `${v.file}:${v.line} “${v.english}”`).join(" / ")}`);
    if (k === "problems") return e.problems.map((p) => `${p.file}:${p.line} — ${p.reason}${p.excerpt ? ` (${p.excerpt})` : ""}`);
    return e[k];
  };

  return (
    <Page area="search" title={t("mobile.admin.translations.title", "Translations 🌐")} subtitle={d ? t("mobile.admin.translations.subtitle", "{strings} interface strings · {languages} languages on", { strings: t.number(d.totalStrings), languages: t.number(d.locales.filter((l) => l.isEnabled).length) }) : undefined} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      {d ? (
        <>
          <Card color={d.configured ? statusColors.success : statusColors.warning} tinted>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <Icon name="key" size={20} color={d.configured ? stText.success : stText.warning} />
              <AppText variant="cardTitle" style={{ flex: 1 }}>
                {d.configured ? t("mobile.admin.translations.keySet", "Google key set ({source})", { source: d.source }) : t("mobile.admin.translations.noKey", "No Google Translate key")}
              </AppText>
              {d.hint ? <StatusPill label={d.hint} color={a.color} /> : null}
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              <Button title={d.configured ? t("mobile.admin.translations.changeKey", "Change key") : t("mobile.admin.translations.addKey", "Add key")} icon="key" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => void setKey()} />
              {d.source === "database" ? <Button title={t("mobile.admin.translations.clearKey", "Clear key")} icon="key-off" variant="ghost" size="sm" color={colors.danger} disabled={post.isPending} onPress={() => void clearKey()} /> : null}
              <Button title={t("mobile.admin.translations.syncLanguages", "Sync language list")} icon="sync" variant="tonal" size="sm" color={a.color} textColor={a.text} loading={post.isPending} onPress={() => post.mutate({ action: "sync" }, { onSuccess: (r) => toast("added" in r ? t("mobile.admin.translations.syncedAdded", "Added {added} languages ({total} total).", { added: t.number(r.added), total: t.number(r.total) }) : t("mobile.admin.translations.synced", "Synced."), "success") })} />
            </View>
            <Checkbox checked={d.showPicker} onChange={(on) => post.mutate({ action: "picker", on })} label={t("mobile.admin.translations.showPicker", "Show the language picker on the website")} />
          </Card>

          <View style={{ gap: spacing.sm }}>
            <GroupHeading label={t("mobile.admin.translations.languages", "Languages")} count={d.locales.length} color={a.text} />
            {d.locales.map((l) => {
              const pct = d.totalStrings ? Math.round((l.translated / d.totalStrings) * 100) : 0;
              return (
                <Card key={l.code} color={a.color} tinted={l.isEnabled}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                    <View style={{ flex: 1 }}>
                      <AppText variant="cardTitle">
                        {l.nativeName} <AppText variant="caption" tone="muted">{l.name} · {l.code}{l.direction === "RTL" ? " · RTL" : ""}</AppText>
                      </AppText>
                    </View>
                    <StatusPill label={l.isEnabled ? t("mobile.admin.translations.on", "On") : t("mobile.admin.translations.off", "Off")} color={l.isEnabled ? statusColors.success : statusColors.neutral} />
                  </View>
                  <View style={{ height: 6, borderRadius: radius.pill, backgroundColor: colors.border, overflow: "hidden" }}>
                    <View style={{ width: `${pct}%`, height: "100%", backgroundColor: a.strong }} />
                  </View>
                  <AppText variant="caption" tone="muted">
                    {t("mobile.admin.translations.localeStats", "{translated}/{total} translated ({pct}%) · {reviewed} reviewed · {stale} out of date · order {order}", { translated: t.number(l.translated), total: t.number(d.totalStrings), pct, reviewed: t.number(l.reviewed), stale: t.number(l.stale), order: l.sortOrder })}
                  </AppText>
                  {l.code !== "en" ? (
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                      <Button title={l.isEnabled ? t("mobile.admin.translations.turnOff", "Turn off") : t("mobile.admin.translations.turnOn", "Turn on")} icon={l.isEnabled ? "toggle-off" : "toggle-on"} variant="tonal" size="sm" color={a.color} textColor={a.text} disabled={post.isPending} onPress={() => post.mutate({ code: l.code, isEnabled: !l.isEnabled })} />
                      <Button title={t("mobile.admin.translations.editStrings", "Edit strings")} icon="edit-note" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => router.push({ pathname: "/admin/translations/strings", params: { locale: l.code, name: l.name } })} />
                      <Button title={t("mobile.admin.translations.machineTranslate", "Machine translate")} icon="g-translate" variant="ghost" size="sm" color={a.text} disabled={!d.configured || translate.isPending} onPress={() => void runTranslate(l)} />
                      <Button
                        title={t("mobile.admin.translations.order", "Order")}
                        icon="swap-vert"
                        variant="ghost"
                        size="sm"
                        color={a.text}
                        onPress={async () => {
                          const v = await promptText({ title: t("mobile.admin.translations.sortOrderTitle", "Sort order for {language}", { language: l.name }), initial: String(l.sortOrder), confirmText: t("mobile.admin.translations.save", "Save"), multiline: false, required: true });
                          if (v !== null && Number.isFinite(Number(v))) post.mutate({ code: l.code, sortOrder: Number(v) });
                        }}
                      />
                    </View>
                  ) : (
                    <AppText variant="caption" tone="muted">
                      {t("mobile.admin.translations.englishSource", "English is the source language and is always on.")}
                    </AppText>
                  )}
                </Card>
              );
            })}
            <Card padding={spacing.md}>
              <AppText variant="label">{t("mobile.admin.translations.machineOptions", "Machine translation options")}</AppText>
              <Checkbox checked={includeStale} onChange={setIncludeStale} label={t("mobile.admin.translations.includeStale", "Also redo out-of-date machine translations")} />
              <TextField label={t("mobile.admin.translations.limit", "Limit (optional)")} value={limit} onChangeText={(v) => setLimit(v.replace(/[^\d]/g, ""))} keyboardType="number-pad" placeholder={t("mobile.admin.translations.limitPlaceholder", "All")} hint={t("mobile.admin.translations.limitHint", "Caps how many strings are sent per run.")} />
            </Card>
            {translate.isPending ? <AppText tone="muted">{t("mobile.admin.translations.translating", "Translating… this can take a few minutes.")}</AppText> : null}
          </View>

          <FormSection title={t("mobile.admin.translations.extractTitle", "Find new strings in the code")} hint={t("mobile.admin.translations.extractHint", "Scans the website source for text to translate. Start with a dry run.")} color={a.strong}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              <Button title={t("mobile.admin.translations.dryRun", "Dry run")} icon="search" variant="tonal" size="sm" color={a.color} textColor={a.text} loading={extract.isPending} onPress={() => void runExtract(false, false)} />
              <Button title={t("mobile.admin.translations.writeChanges", "Write changes")} icon="save" size="sm" color={a.strong} disabled={extract.isPending} onPress={() => void runExtract(true, false)} />
              {canPrune ? <Button title={t("mobile.admin.translations.writeAndPrune", "Write & prune")} icon="delete-sweep" variant="danger" size="sm" disabled={extract.isPending} onPress={() => void runExtract(true, true)} /> : null}
            </View>
            {e ? (
              <View style={{ gap: spacing.xs, padding: spacing.md, borderRadius: radius.md, backgroundColor: alpha(a.color, "0F") }}>
                {e.refused ? <AppText tone="danger">{t.server(e.refused)}</AppText> : null}
                {!e.sourceAvailable ? <AppText tone="danger">{t("mobile.admin.translations.noSource", "The website source isn't available on this server, so nothing can be scanned.")}</AppText> : null}
                <AppText variant="caption" tone="muted">
                  {t("mobile.admin.translations.extractStats", "{files} files · {calls} calls · {strings} strings · {characters} characters", { files: t.number(e.scannedFiles), calls: t.number(e.calls), strings: t.number(e.strings), characters: t.number(e.characters) })}
                </AppText>
                <AppText variant="label">
                  {t("mobile.admin.translations.extractDiff", "+{added} new · {changed} changed · {removed} gone", { added: t.number(e.added.length), changed: t.number(e.changed.length), removed: t.number(e.removed.length) })}
                  {e.wrote ? t("mobile.admin.translations.extractWrote", " · wrote {count}", { count: t.number(e.wrote) }) : ""}
                  {e.pruned ? t("mobile.admin.translations.extractPruned", " · pruned {count}", { count: t.number(e.pruned) }) : ""}
                </AppText>
                {e.collisions.length ? <AppText variant="caption" tone="danger">{t.plural("mobile.admin.translations.collisions", e.collisions.length, { one: "{count} key has different English text in different files.", other: "{count} keys have different English text in different files." })}</AppText> : null}
                {(["added", "changed", "removed", "collisions", "problems"] as const).map((k) => {
                  const lines = listLines(k);
                  if (!lines.length) return null;
                  const isOpen = openList === k;
                  return (
                    <View key={k} style={{ gap: spacing.xs }}>
                      <Button
                        title={`${listLabel[k]} · ${t.number(lines.length)}`}
                        icon={isOpen ? "expand-less" : "expand-more"}
                        variant="ghost"
                        size="sm"
                        color={k === "collisions" || k === "problems" ? colors.danger : a.text}
                        onPress={() => setOpenList(isOpen ? null : k)}
                        style={{ alignSelf: "flex-start" }}
                      />
                      {isOpen
                        ? lines.slice(0, 200).map((line, i) => (
                            <AppText key={`${k}-${i}`} variant="caption" tone="muted" selectable>
                              {line}
                            </AppText>
                          ))
                        : null}
                      {isOpen && lines.length > 200 ? <AppText variant="caption" tone="muted">{t("mobile.admin.translations.moreLines", "…and {count} more", { count: t.number(lines.length - 200) })}</AppText> : null}
                    </View>
                  );
                })}
              </View>
            ) : null}
          </FormSection>
        </>
      ) : null}

      <FormSection title={t("mobile.admin.translations.contentTitle", "Member content translations")} hint={t("mobile.admin.translations.contentHint", "Posts and comments members choose to translate.")} color={a.strong}>
        {health.data ? (
          <>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              <StatTile emoji="🗃️" value={health.data.rows} label={t("mobile.admin.translations.cachedTranslations", "Cached translations")} color={a.color} />
              <StatTile emoji={health.data.tableReady ? "✅" : "⚠️"} value={health.data.tableReady ? t("mobile.admin.translations.tableReady", "Ready") : t("mobile.admin.translations.tableMissing", "Missing")} label={t("mobile.admin.translations.table", "Table")} color={health.data.tableReady ? statusColors.success : statusColors.danger} />
            </View>
            <StatusPill label={health.data.configured ? t("mobile.admin.translations.keyConfigured", "Google key configured") : t("mobile.admin.translations.keyNotConfigured", "No Google key — member content isn't translated")} color={health.data.configured ? statusColors.success : statusColors.warning} />
            {health.data.byLocale.length ? (
              <AppText variant="caption" tone="muted">
                {t("mobile.admin.translations.byLocale", "By language: {list}", { list: health.data.byLocale.map((x) => `${x.locale} ${t.number(x.rows)}`).join(" · ") })}
              </AppText>
            ) : null}
            {health.data.byKind.length ? (
              <AppText variant="caption" tone="muted">
                {t("mobile.admin.translations.byKind", "By kind: {list}", { list: health.data.byKind.map((x) => `${x.kind} ${t.number(x.rows)}`).join(" · ") })}
              </AppText>
            ) : null}
            {health.data.error ? <AppText tone="danger">{health.data.error}</AppText> : null}
          </>
        ) : (
          <LoadingView />
        )}
        <SelectField
          label={t("mobile.admin.translations.probeLabel", "Test a real translation into…")}
          value={probe}
          options={d.locales.filter((l) => l.code !== "en").map((l) => ({ value: l.code, label: `${l.nativeName} (${l.code})` }))}
          onChange={setProbe}
          placeholder={t("mobile.admin.translations.probePlaceholder", "Pick a language")}
          hint={t("mobile.admin.translations.probeHint", "Sends a short phrase to Google (a few characters of quota) to prove the key works.")}
          searchable
        />
        <Button title={t("mobile.admin.translations.runTest", "Run test")} icon="science" variant="tonal" size="sm" color={a.color} textColor={a.text} disabled={!probe} loading={probeRun.isPending} onPress={() => probeRun.mutate(probe)} style={{ alignSelf: "flex-start" }} />
        {probeRun.data?.probe ? <AppText tone={probeRun.data.probe.ok ? "default" : "danger"}>{probeRun.data.probe.message}</AppText> : null}
      </FormSection>
    </Page>
  );
}
