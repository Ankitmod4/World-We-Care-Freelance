import { useState } from "react";
import { View } from "react-native";
import { useLocalAccountPrefs, useSaveDigest } from "@/features/settings";
import { errorMessage } from "@/lib/api";
import { useArea, useTheme } from "@/theme";
import { AppText, Card, Checkbox, Chip, GradientButton, Page, StickyBar, toast } from "@/ui";

const HOURS = [6, 7, 8, 9, 12, 18, 20] as const;

function hourLabel(h: number): string {
  const d = new Date();
  d.setHours(h, 0, 0, 0);
  return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export default function DigestScreen() {
  const { spacing } = useTheme();
  const a = useArea("notifications");
  const [prefs, setPrefs] = useLocalAccountPrefs();
  const save = useSaveDigest();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [hour, setHour] = useState<number | null>(null);

  const on = enabled ?? prefs.digestEnabled;
  const at = hour ?? prefs.digestHour;
  const changed = on !== prefs.digestEnabled || at !== prefs.digestHour;
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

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

  return (
    <Page
      area="notifications"
      title="Daily digest ☀️"
      subtitle="One gentle email a day."
      footer={
        <StickyBar status={changed ? "Ready to save ✨" : "No changes yet"} statusTone={changed ? "success" : "muted"}>
          <GradientButton title="Save digest" loadingTitle="Saving…" loading={save.isPending} disabled={!changed} gradient={[a.strong, a.deep]} onPress={submit} />
        </StickyBar>
      }
    >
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
            {HOURS.map((h) => (
              <Chip key={h} label={hourLabel(h)} color={a.color} activeColor={a.strong} textColor={a.text} active={at === h} onPress={() => setHour(h)} />
            ))}
          </View>
          <AppText variant="caption" tone="muted">
            Your time zone: {timezone}
          </AppText>
        </Card>
      ) : null}

      <AppText variant="caption" tone="muted" align="center">
        The server can't show your saved choice, so this screen shows what you last saved on this device.
      </AppText>
    </Page>
  );
}
