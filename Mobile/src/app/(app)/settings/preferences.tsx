import { useEffect, useState } from "react";
import { CountryPicker } from "@/features/auth";
import { useSavePreferences, useSettings } from "@/features/settings";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import { AppText, Button, Card, Checkbox, ErrorView, GradientButton, LoadingView, Page, StickyBar, toast } from "@/ui";

export default function PreferencesScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("social");
  const settings = useSettings();
  const save = useSavePreferences();
  const s = settings.data?.settings;

  const [countryId, setCountryId] = useState<string>("");
  const [anonymous, setAnonymous] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Load once, so a background refresh never overwrites your edits.
  useEffect(() => {
    if (s && !loaded) {
      setCountryId(s.countryId ?? "");
      setAnonymous(s.anonymousByDefault);
      setLoaded(true);
    }
  }, [s, loaded]);

  const changed = !!s && ((s.countryId ?? "") !== countryId || s.anonymousByDefault !== anonymous);

  // Send only what changed (the server saves the country first; a bad country then skips the switch).
  const submit = () =>
    save.mutate(
      {
        ...(s && (s.countryId ?? "") !== countryId ? { countryId: countryId || null } : {}),
        ...(s && s.anonymousByDefault !== anonymous ? { anonymousByDefault: anonymous } : {}),
      },
      { onSuccess: () => toast(t("mobile.settings.preferencesSaved", "Preferences saved ✨"), "success"), onError: (e) => toast(errorMessage(e), "error") },
    );

  return (
    <Page
      area="social"
      title={t("mobile.settings.preferencesTitle", "Preferences 🎛️")}
      subtitle={t("mobile.settings.preferencesSubtitle", "How you show up in the community.")}
      footer={
        <StickyBar status={changed ? t("mobile.settings.readyToSave", "Ready to save ✨") : t("mobile.settings.noChanges", "No changes yet")} statusTone={changed ? "success" : "muted"}>
          <GradientButton title={t("mobile.settings.savePreferences", "Save preferences")} loadingTitle={t("mobile.settings.saving", "Saving…")} loading={save.isPending} disabled={!changed} gradient={[a.strong, a.deep]} onPress={submit} />
        </StickyBar>
      }
    >
      {settings.isError && !s ? (
        <ErrorView error={settings.error} onRetry={() => settings.refetch()} />
      ) : !s ? (
        <LoadingView />
      ) : (
        <>
          <Card padding={spacing.lg}>
            <AppText variant="cardTitle">{t("mobile.settings.yourCountry", "Your country")}</AppText>
            <AppText variant="caption" tone="muted">
              {t("mobile.settings.countryHint", "Shown on your posts and used for local rooms, events and places.")}
            </AppText>
            <CountryPicker value={countryId} onChange={setCountryId} />
            {countryId ? <Button title={t("mobile.settings.noCountry", "Don't show a country")} variant="ghost" size="sm" color={a.text} onPress={() => setCountryId("")} style={{ alignSelf: "flex-start" }} /> : null}
          </Card>
          <Card padding={spacing.lg}>
            <AppText variant="cardTitle">{t("mobile.settings.posting", "Posting")}</AppText>
            <Checkbox
              checked={anonymous}
              onChange={setAnonymous}
              label={t("mobile.settings.postAnonymously", "Post anonymously by default")}
            />
            <AppText variant="caption" tone="muted">
              {t("mobile.settings.postAnonymouslyHint", "You can still switch it for each post. Anonymous posts don't show your name or photo.")}
            </AppText>
          </Card>
        </>
      )}
    </Page>
  );
}
