import { useEffect, useState } from "react";
import { View } from "react-native";
import { useDigest, useLocalAccountPrefs, useSaveDigest } from "@/features/settings";
import { errorMessage } from "@/lib/api";
import { useArea, useTheme } from "@/theme";
import { AppText, Card, Checkbox, Chip, ErrorView, GradientButton, LoadingView, Page, StickyBar, toast } from "@/ui";

const PRESET_HOURS: readonly number[] = [6, 7, 8, 9, 12, 18, 20];

function hourLabel(h: number): string {
  const d = new Date();
  d.setHours(h, 0, 0, 0);
  return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export default function DigestScreen() {
  const { spacing } = useTheme();
  const a = useArea("notifications");
  const [prefs, setPrefs] = useLocalAccountPrefs();
  const server = useDigest();
  const save = useSaveDigest();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [hour, setHour] = useState<number | null>(null);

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
  const hours = PRESET_HOURS.includes(at) ? PRESET_HOURS : [...PRESET_HOURS, at].sort((x, y) => x - y);

  const submit = () =>
    save.mutate(
      { digestEnabled: on, digestHour: at, timezone },
      {
        onSuccess: (r) => {
          setPrefs({ digestEnabled: r.settings.digestEnabled, digestHour: r.settings.digestHour });
          setEnabled(null);
          setHour(null);
          toast(r.settings.digestEnabled ? `Digest on — every day at ${hourLabel(r.settings.digestHour)} ☀️` : "Digest turned off.", "success");
        },
        onError: (e) => toast(errorMessage(e), "error"),
      },
    );

  const ready = !server.isLoading && !server.isError;

  return (
    <Page
      area="notifications"
      title="Daily digest ☀️"
      subtitle="One gentle email a day."
      refreshing={server.isRefetching}
      onRefresh={() => void server.refetch()}
      footer={
        ready ? (
          <StickyBar status={changed ? "Ready to save ✨" : "No changes yet"} statusTone={changed ? "success" : "muted"}>
            <GradientButton title="Save digest" loadingTitle="Saving…" loading={save.isPending} disabled={!changed} gradient={[a.strong, a.deep]} onPress={submit} />
          </StickyBar>
        ) : undefined
      }
    >
      {server.isLoading ? (
        <LoadingView />
      ) : server.isError ? (
        <ErrorView error={server.error} onRetry={() => void server.refetch()} />
      ) : (
        <>
          <Card padding={spacing.lg}>
            <Checkbox checked={on} onChange={setEnabled} label="Send me the daily digest" />
            <AppText variant="caption" tone="muted">
              Today's quote and question, a note about your streak, and one thing to try.
            </AppText>
          </Card>

          {on ? (
            <Card padding={spacing.lg}>
              <AppText variant="cardTitle">When should it arrive?</AppText>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                {hours.map((h) => (
                  <Chip key={h} label={hourLabel(h)} color={a.color} activeColor={a.strong} textColor={a.text} active={at === h} onPress={() => setHour(h)} />
                ))}
              </View>
              <AppText variant="caption" tone="muted">
                Your time zone: {timezone}
              </AppText>
            </Card>
          ) : null}

          {saved?.timezone && saved.timezone !== timezone ? (
            <AppText variant="caption" tone="muted" align="center">
              Saved with time zone {saved.timezone}. Saving here switches it to {timezone}.
            </AppText>
          ) : null}
        </>
      )}
    </Page>
  );
}
