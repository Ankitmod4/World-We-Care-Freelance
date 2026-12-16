import { useEffect, useState } from "react";
import { View } from "react-native";
import { CountryPicker } from "@/features/auth";
import { useSavePreferences, useSettings } from "@/features/settings";
import { TimeZoneCard } from "@/features/settings/TimeZoneCard";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { SettingsCard, SettingsRow } from "@/features/profile";
import { AppText, Button, Card, ErrorView, GroupHeading, LoadingView, Page, Toggle, toast } from "@/ui";

export default function PreferencesScreen() {
  const { spacing } = useTheme();
  const t = useT();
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
      { onSuccess: () => toast(t("mobile.settings.preferencesSaved", "Preferences saved"), "success"), onError: (e) => toast(errorMessage(e), "error") },
    );

  return (
    <Page
      area="profile"
      back
      title={t("mobile.settings.preferencesTitle", "Preferences")}
      subtitle={t("mobile.settings.preferencesSubtitle", "How you show up in the community.")}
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
            {countryId ? <Button title={t("mobile.settings.noCountry", "Don't show a country")} variant="ghost" size="sm" onPress={() => setCountryId("")} style={{ alignSelf: "flex-start" }} /> : null}
          </Card>
          <TimeZoneCard />
          <GroupHeading label={t("mobile.settings.posting", "Posting")} />
          <SettingsCard>
            <SettingsRow
              title={t("mobile.settings.postAnonymously", "Post anonymously by default")}
              subtitle={t("mobile.settings.postAnonymouslyHint", "You can still switch it for each post. Anonymous posts don't show your name or photo.")}
              trailing={<Toggle value={anonymous} onValueChange={setAnonymous} accessibilityLabel={t("mobile.settings.postAnonymously", "Post anonymously by default")} />}
              last
            />
          </SettingsCard>
          <View style={{ gap: spacing.sm }}>
            <Button title={t("mobile.settings.savePreferences", "Save preferences")} variant="primary" loading={save.isPending} disabled={!changed} onPress={submit} />
            <AppText tone={changed ? "default" : "muted"} align="center" style={{ fontSize: 13, lineHeight: 18 }} accessibilityLiveRegion="polite">
              {changed ? t("mobile.settings.readyToSave", "Ready to save") : t("mobile.settings.noChanges", "No changes yet")}
            </AppText>
          </View>
        </>
      )}
    </Page>
  );
}
