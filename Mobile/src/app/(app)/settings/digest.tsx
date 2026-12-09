import { useEffect, useState } from "react";
import { View } from "react-native";
import { useDigest, useLocalAccountPrefs, useSaveDigest } from "@/features/settings";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { SettingsCard, SettingsRow } from "@/features/profile";
import { AppText, Button, Card, Chip, ErrorView, LoadingView, Page, Toggle, toast } from "@/ui";

const PRESET_HOURS: readonly number[] = [6, 7, 8, 9, 12, 18, 20];
const ALL_HOURS: readonly number[] = Array.from({ length: 24 }, (_, h) => h);

/** The hour as a time in the app language ("8:00 AM", "08:00"). */
function hourLabel(h: number, locale: string): string {
  const d = new Date();
  d.setHours(h, 0, 0, 0);
  try {
    return d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
  } catch {
    return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }
}

export default function DigestScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const [prefs, setPrefs] = useLocalAccountPrefs();
  const server = useDigest();
  const save = useSaveDigest();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [hour, setHour] = useState<number | null>(null);
  const [allHours, setAllHours] = useState(false);

  // The server copy is the truth; keep the device cache in step with it.
  const saved = server.data?.settings;
  useEffect(() => {
    if (saved) setPrefs({ digestEnabled: saved.digestEnabled, digestHour: saved.digestHour });
  }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps

  const baseEnabled = saved?.digestEnabled ?? prefs.digestEnabled;
  const baseHour = saved?.digestHour ?? prefs.digestHour;
  const on = enabled ?? baseEnabled;
  const at = hour ?? baseHour;
  const changed = on !== baseEnabled || at !== baseHour;
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  // An hour chosen elsewhere that isn't a preset still shows as selected.
  const hours = allHours ? ALL_HOURS : PRESET_HOURS.includes(at) ? PRESET_HOURS : [...PRESET_HOURS, at].sort((x, y) => x - y);

  const submit = () =>
    save.mutate(
      { digestEnabled: on, digestHour: at, timezone },
      {
        onSuccess: (r) => {
          setPrefs({ digestEnabled: r.settings.digestEnabled, digestHour: r.settings.digestHour });
          setEnabled(null);
          setHour(null);
          toast(
            r.settings.digestEnabled
              ? t("mobile.settings.digestOnToast", "Digest on — every day at {time}", { time: hourLabel(r.settings.digestHour, t.locale) })
              : t("mobile.settings.digestOffToast", "Digest turned off."),
            "success",
          );
        },
        onError: (e) => toast(errorMessage(e), "error"),
      },
    );

  return (
    <Page
      area="profile"
      back
      title={t("mobile.settings.digestTitle", "Daily digest")}
      subtitle={t("mobile.settings.digestSubtitle", "One gentle email a day.")}
      refreshing={server.isRefetching}
      onRefresh={() => void server.refetch()}
    >
      {server.isLoading ? (
        <LoadingView />
      ) : server.isError ? (
        <ErrorView error={server.error} onRetry={() => void server.refetch()} />
      ) : (
        <>
          <SettingsCard>
            <SettingsRow
              title={t("mobile.settings.digestSendMe", "Send me the daily digest")}
              subtitle={t("mobile.settings.digestExplain", "Today's quote and question, a note about your streak, and one thing to try.")}
              trailing={<Toggle value={on} onValueChange={setEnabled} accessibilityLabel={t("mobile.settings.digestSendMe", "Send me the daily digest")} />}
              last
            />
          </SettingsCard>

          {on ? (
            <Card padding={spacing.lg}>
              <AppText variant="cardTitle">{t("mobile.settings.digestWhen", "When should it arrive?")}</AppText>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                {hours.map((h) => (
                  <Chip key={h} label={hourLabel(h, t.locale)} active={at === h} onPress={() => setHour(h)} />
                ))}
              </View>
              <Button
                title={allHours ? t("mobile.settings.digestFewerHours", "Show fewer times") : t("mobile.settings.digestAllHours", "Show every hour")}
                variant="ghost"
                size="sm"
               
                onPress={() => setAllHours((v) => !v)}
                style={{ alignSelf: "flex-start" }}
              />
              <AppText variant="caption" tone="muted">
                {t("mobile.settings.yourTimezone", "Your time zone: {timezone}", { timezone })}
              </AppText>
            </Card>
          ) : null}

          {saved?.timezone && saved.timezone !== timezone ? (
            <AppText variant="caption" tone="muted" align="center">
              {t("mobile.settings.timezoneMismatch", "Saved with time zone {saved}. Saving here switches it to {timezone}.", { saved: saved.timezone, timezone })}
            </AppText>
          ) : null}
          <View style={{ gap: spacing.sm }}>
            <Button title={t("mobile.settings.saveDigest", "Save digest")} variant="primary" loading={save.isPending} disabled={!changed} onPress={submit} />
            <AppText tone={changed ? "default" : "muted"} align="center" style={{ fontSize: 13, lineHeight: 18 }} accessibilityLiveRegion="polite">
              {changed ? t("mobile.settings.readyToSave", "Ready to save") : t("mobile.settings.noChanges", "No changes yet")}
            </AppText>
          </View>
        </>
      )}
    </Page>
  );
}
