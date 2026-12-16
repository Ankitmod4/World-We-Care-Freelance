/**
 * Your time zone (Settings → Preferences). Class reminders and changed
 * class times are written in it, and the daily digest arrives by it.
 * The same saved value as the digest's (User.timezone), through the
 * same endpoint: PATCH /api/user/settings/digest { timezone }.
 * Saved as soon as a zone is chosen.
 */
import { TimeZoneField, deviceTimeZone } from "@/features/education";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, Card, SkeletonRow, toast } from "@/ui";
import { useDigest, useSaveDigest } from "./index";

export function TimeZoneCard() {
  const { spacing } = useTheme();
  const t = useT();
  const digest = useDigest();
  const save = useSaveDigest();
  const saved = digest.data?.settings.timezone ?? null;

  const choose = (tz: string | null) => {
    if (!tz || tz === saved) return;
    save.mutate(
      { timezone: tz },
      {
        onSuccess: () => toast(t("mobile.settings.tzSaved", "Time zone saved."), "success"),
        onError: (e) => toast(errorMessage(e), "error"),
      },
    );
  };

  return (
    <Card padding={spacing.lg}>
      <AppText variant="cardTitle">{t("mobile.settings.tzTitle", "Your time zone")}</AppText>
      <AppText variant="caption" tone="muted">
        {saved
          ? t("mobile.settings.tzHint", "Class reminders, changed class times and the daily digest use it.")
          : t("mobile.settings.tzUnset", "Not set yet. Class reminders use the course's time zone until you choose yours.")}
      </AppText>
      {digest.isPending ? (
        <SkeletonRow />
      ) : (
        <TimeZoneField label={t("mobile.settings.tzLabel", "Time zone")} value={saved} onChange={choose} />
      )}
      {!digest.isPending && saved !== deviceTimeZone ? (
        <Button
          title={t("mobile.settings.tzUseDevice", "Use this device's time zone ({zone})", { zone: deviceTimeZone })}
          variant="ghost"
          size="sm"
          disabled={save.isPending}
          onPress={() => choose(deviceTimeZone)}
          style={{ alignSelf: "flex-start" }}
        />
      ) : null}
    </Card>
  );
}
