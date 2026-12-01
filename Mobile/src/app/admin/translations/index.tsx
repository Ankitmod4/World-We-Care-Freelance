import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { adminKey, translationsAdmin, useAdminCan, useAdminMutation, useAdminQuery } from "@/features/admin";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, Checkbox, FormSection, GroupHeading, Icon, LoadingView, Page, promptText, StatTile, StatusPill, TextField, toast } from "@/ui";
import type { AdminCore } from "@/types/api-types";

export default function Translations() {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("search");
  // prune:true needs OWNER/ADMIN (same tier as the content deletes).
  const canPrune = useAdminCan("deleteContent");
  const key = adminKey("locales");
  const q = useAdminQuery(key, translationsAdmin.locales);
  const [probe, setProbe] = useState("");
  const health = useAdminQuery(adminKey("content-health"), () => translationsAdmin.contentHealth());
  const post = useAdminMutation(translationsAdmin.postLocales, { invalidate: [key] });
  const translate = useAdminMutation(translationsAdmin.translate, { success: (r) => `Translated ${r.translated}, skipped ${r.skipped} ✨`, invalidate: [key] });
  const extract = useAdminMutation(translationsAdmin.extract, { invalidate: [key] });
  const probeRun = useAdminMutation((text: string) => translationsAdmin.contentHealth(text), { invalidate: [] });

  if (q.isPending) return <LoadingView />;
  const d = q.data;

  const setKey = async () => {
    const k = await promptText({ title: "Google Translate API key", message: "Stored on the server. Leave empty and save to clear the saved key.", confirmText: "Save key", multiline: false });
    if (k !== null) post.mutate({ action: "key", apiKey: k }, { onSuccess: () => toast(k ? "Key saved ✨" : "Key cleared.", "success") });
  };
  const runTranslate = async (l: AdminCore.AdminLocale) => {
    if (await confirmAction({ title: `Machine-translate ${l.name}?`, message: "Missing strings are sent to Google Translate (it costs API credit). Reviewed translations aren't touched.", confirmText: "Translate" })) translate.mutate({ locale: l.code });
  };
  const runExtract = async (apply: boolean, prune: boolean) => {
    if (apply && !(await confirmAction({ title: prune ? "Write and prune?" : "Write new strings?", message: prune ? "Strings no longer found in the code are deleted with their translations (owner/admin)." : "New and changed strings are saved to the catalogue.", confirmText: prune ? "Write & prune" : "Write", destructive: prune }))) return;
    extract.mutate({ apply, prune });
  };

  const e = extract.data;

  return (
    <Page area="search" title="Translations 🌐" subtitle={d ? `${d.totalStrings} interface strings · ${d.locales.filter((l) => l.isEnabled).length} languages on` : undefined} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      {d ? (
        <>
          <Card color={d.configured ? statusColors.success : statusColors.warning} tinted>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <Icon name="key" size={20} color={d.configured ? statusColors.success : statusColors.warning} />
              <AppText variant="cardTitle" style={{ flex: 1 }}>
                {d.configured ? `Google key set (${d.source})` : "No Google Translate key"}
              </AppText>
              {d.hint ? <StatusPill label={d.hint} color={a.color} /> : null}
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              <Button title={d.configured ? "Change key" : "Add key"} icon="key" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => void setKey()} />
              <Button title="Sync language list" icon="sync" variant="tonal" size="sm" color={a.color} textColor={a.text} loading={post.isPending} onPress={() => post.mutate({ action: "sync" }, { onSuccess: (r) => toast("added" in r ? `Added ${r.added} languages (${r.total} total).` : "Synced.", "success") })} />
            </View>
            <Checkbox checked={d.showPicker} onChange={(on) => post.mutate({ action: "picker", on })} label="Show the language picker on the website" />
          </Card>

          <View style={{ gap: spacing.sm }}>
            <GroupHeading label="Languages" count={d.locales.length} color={a.text} />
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
                    <StatusPill label={l.isEnabled ? "On" : "Off"} color={l.isEnabled ? statusColors.success : statusColors.neutral} />
                  </View>
                  <View style={{ height: 6, borderRadius: radius.pill, backgroundColor: colors.border, overflow: "hidden" }}>
                    <View style={{ width: `${pct}%`, height: "100%", backgroundColor: a.strong }} />
                  </View>
                  <AppText variant="caption" tone="muted">
                    {l.translated}/{d.totalStrings} translated ({pct}%) · {l.reviewed} reviewed · {l.stale} out of date · order {l.sortOrder}
                  </AppText>
                  {l.code !== "en" ? (
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                      <Button title={l.isEnabled ? "Turn off" : "Turn on"} icon={l.isEnabled ? "toggle-off" : "toggle-on"} variant="tonal" size="sm" color={a.color} textColor={a.text} disabled={post.isPending} onPress={() => post.mutate({ code: l.code, isEnabled: !l.isEnabled })} />
                      <Button title="Edit strings" icon="edit-note" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => router.push({ pathname: "/admin/translations/strings", params: { locale: l.code, name: l.name } })} />
                      <Button title="Machine translate" icon="g-translate" variant="ghost" size="sm" color={a.text} disabled={!d.configured || translate.isPending} onPress={() => void runTranslate(l)} />
                      <Button
                        title="Order"
                        icon="swap-vert"
                        variant="ghost"
                        size="sm"
                        color={a.text}
                        onPress={async () => {
                          const v = await promptText({ title: `Sort order for ${l.name}`, initial: String(l.sortOrder), confirmText: "Save", multiline: false, required: true });
                          if (v !== null && Number.isFinite(Number(v))) post.mutate({ code: l.code, sortOrder: Number(v) });
                        }}
                      />
                    </View>
                  ) : (
                    <AppText variant="caption" tone="muted">
                      English is the source language and is always on.
                    </AppText>
                  )}
                </Card>
              );
            })}
            {translate.isPending ? <AppText tone="muted">Translating… this can take a few minutes.</AppText> : null}
          </View>

          <FormSection title="Find new strings in the code" hint="Scans the website source for text to translate. Start with a dry run." color={a.strong}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              <Button title="Dry run" icon="search" variant="tonal" size="sm" color={a.color} textColor={a.text} loading={extract.isPending} onPress={() => void runExtract(false, false)} />
              <Button title="Write changes" icon="save" size="sm" color={a.strong} disabled={extract.isPending} onPress={() => void runExtract(true, false)} />
              {canPrune ? <Button title="Write & prune" icon="delete-sweep" variant="danger" size="sm" disabled={extract.isPending} onPress={() => void runExtract(true, true)} /> : null}
            </View>
            {e ? (
              <View style={{ gap: spacing.xs, padding: spacing.md, borderRadius: radius.md, backgroundColor: alpha(a.color, "0F") }}>
                {e.refused ? <AppText tone="danger">{e.refused}</AppText> : null}
                {!e.sourceAvailable ? <AppText tone="danger">The website source isn't available on this server, so nothing can be scanned.</AppText> : null}
                <AppText variant="caption" tone="muted">
                  {e.scannedFiles} files · {e.calls} calls · {e.strings} strings · {e.characters.toLocaleString()} characters
                </AppText>
                <AppText variant="label">
                  +{e.added.length} new · {e.changed.length} changed · {e.removed.length} gone{e.wrote ? ` · wrote ${e.wrote}` : ""}{e.pruned ? ` · pruned ${e.pruned}` : ""}
                </AppText>
                {e.collisions.length ? <AppText variant="caption" tone="danger">{e.collisions.length} keys have different English text in different files.</AppText> : null}
                {e.problems.slice(0, 5).map((p) => (
                  <AppText key={`${p.file}:${p.line}`} variant="caption" tone="muted">
                    ⚠️ {p.file}:{p.line} — {p.reason}
                  </AppText>
                ))}
              </View>
            ) : null}
          </FormSection>
        </>
      ) : null}

      <FormSection title="Member content translations" hint="Posts and comments members choose to translate." color={a.strong}>
        {health.data ? (
          <>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              <StatTile emoji="🗃️" value={health.data.rows} label="Cached translations" color={a.color} />
              <StatTile emoji={health.data.tableReady ? "✅" : "⚠️"} value={health.data.tableReady ? "Ready" : "Missing"} label="Table" color={health.data.tableReady ? statusColors.success : statusColors.danger} />
            </View>
            {health.data.byLocale.length ? (
              <AppText variant="caption" tone="muted">
                {health.data.byLocale.map((x) => `${x.locale}: ${x.rows}`).join(" · ")}
              </AppText>
            ) : null}
            {health.data.error ? <AppText tone="danger">{health.data.error}</AppText> : null}
          </>
        ) : (
          <LoadingView />
        )}
        <TextField label="Try a translation" value={probe} onChangeText={setProbe} placeholder="Type a sentence to send to Google" />
        <Button title="Run test" icon="science" variant="tonal" size="sm" color={a.color} textColor={a.text} disabled={!probe.trim()} loading={probeRun.isPending} onPress={() => probeRun.mutate(probe.trim())} style={{ alignSelf: "flex-start" }} />
        {probeRun.data?.probe ? <AppText tone={probeRun.data.probe.ok ? "default" : "danger"}>{probeRun.data.probe.message}</AppText> : null}
      </FormSection>
    </Page>
  );
}
