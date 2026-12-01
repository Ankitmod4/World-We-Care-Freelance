import { useEffect, useState } from "react";
import { CountryPicker } from "@/features/auth";
import { useSavePreferences, useSettings } from "@/features/settings";
import { errorMessage } from "@/lib/api";
import { useArea, useTheme } from "@/theme";
import { AppText, Button, Card, Checkbox, GradientButton, LoadingView, Page, StickyBar, toast } from "@/ui";

export default function PreferencesScreen() {
  const { spacing } = useTheme();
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

  const submit = () =>
    save.mutate(
      { countryId: countryId || null, anonymousByDefault: anonymous },
      { onSuccess: () => toast("Preferences saved ✨", "success"), onError: (e) => toast(errorMessage(e), "error") },
    );

  return (
    <Page
      area="social"
      title="Preferences 🎛️"
      subtitle="How you show up in the community."
      footer={
        <StickyBar status={changed ? "Ready to save ✨" : "No changes yet"} statusTone={changed ? "success" : "muted"}>
          <GradientButton title="Save preferences" loadingTitle="Saving…" loading={save.isPending} disabled={!changed} gradient={[a.strong, a.deep]} onPress={submit} />
        </StickyBar>
      }
    >
      {!s ? (
        <LoadingView />
      ) : (
        <>
          <Card padding={spacing.lg}>
            <AppText variant="cardTitle">Your country</AppText>
            <AppText variant="caption" tone="muted">
              Shown on your posts and used for local rooms, events and places.
            </AppText>
            <CountryPicker value={countryId} onChange={setCountryId} />
            {countryId ? <Button title="Don't show a country" variant="ghost" size="sm" color={a.text} onPress={() => setCountryId("")} style={{ alignSelf: "flex-start" }} /> : null}
          </Card>
          <Card padding={spacing.lg}>
            <AppText variant="cardTitle">Posting</AppText>
            <Checkbox
              checked={anonymous}
              onChange={setAnonymous}
              label="Post anonymously by default"
            />
            <AppText variant="caption" tone="muted">
              You can still switch it for each post. Anonymous posts don't show your name or photo.
            </AppText>
          </Card>
        </>
      )}
    </Page>
  );
}
