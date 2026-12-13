/**
 * The emergency card at the top of the Cavalry hub: the viewer's general
 * emergency number as a big call button, police / ambulance / fire when they
 * differ, and a plain line that World We Care is not an emergency service.
 * `fallback` → we guessed 112 and offer `alternate` (911) too.
 */
import { Linking, View } from "react-native";
import { getT, useT } from "@/lib/i18n";
import { useStatusColors, useTheme } from "@/theme";
import { AppText, Button, Icon, toast, useCardLook } from "@/ui";
import type { Cavalry as Cv } from "@/types/api-types";

async function dial(number: string) {
  try {
    await Linking.openURL(`tel:${number}`);
  } catch {
    toast(getT()("mobile.cavalry.cantDial", "This device can't make calls. Dial {number} from a phone.", { number }), "info");
  }
}

export function EmergencyCard({ emergency }: { emergency: Cv.EmergencyNumbers }) {
  const { spacing, radius } = useTheme();
  const card = useCardLook();
  const status = useStatusColors();
  const t = useT();
  const { general } = emergency;

  const services = [
    emergency.police && emergency.police !== general ? { key: "police", number: emergency.police, label: t("mobile.cavalry.police", "Police") } : null,
    emergency.ambulance && emergency.ambulance !== general ? { key: "ambulance", number: emergency.ambulance, label: t("mobile.cavalry.ambulance", "Ambulance") } : null,
    emergency.fire && emergency.fire !== general ? { key: "fire", number: emergency.fire, label: t("mobile.cavalry.fire", "Fire") } : null,
  ].filter((s): s is { key: string; number: string; label: string } => s !== null);
  const alternate = emergency.fallback && emergency.alternate && emergency.alternate !== general ? emergency.alternate : null;

  return (
    <View style={{ ...card, gap: spacing.md, padding: spacing.lg - 2 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Icon name="emergency" size={20} color={status.text.danger} />
        <AppText accessibilityRole="header" style={{ flex: 1, fontSize: 16, lineHeight: 21, fontWeight: "700" }}>
          {t("mobile.cavalry.emergencyTitle", "Someone in danger?")}
        </AppText>
      </View>
      <Button
        variant="danger"
        icon="call"
        title={t("mobile.cavalry.callNumber", "Call {number}", { number: general })}
        accessibilityLabel={t("mobile.cavalry.callEmergencyA11y", "Call emergency services, {number}", { number: general })}
        onPress={() => void dial(general)}
        style={{ minHeight: 48, borderRadius: radius.xl }}
      />
      {services.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {services.map((s) => (
            <Button
              key={s.key}
              variant="secondary"
              size="sm"
              icon="call"
              title={`${s.label} · ${s.number}`}
              accessibilityLabel={t("mobile.cavalry.callServiceA11y", "Call {service}, {number}", { service: s.label, number: s.number })}
              onPress={() => void dial(s.number)}
            />
          ))}
        </View>
      ) : null}
      {alternate ? (
        <View style={{ gap: spacing.sm }}>
          <AppText variant="caption" tone="muted">
            {t("mobile.cavalry.fallbackHint", "We don't know which country you're in, so this is {number}, which works from most mobile phones. If it doesn't connect, try {alternate}.", { number: general, alternate })}
          </AppText>
          <Button
            variant="secondary"
            size="sm"
            icon="call"
            title={t("mobile.cavalry.callNumber", "Call {number}", { number: alternate })}
            accessibilityLabel={t("mobile.cavalry.callEmergencyA11y", "Call emergency services, {number}", { number: alternate })}
            onPress={() => void dial(alternate)}
            style={{ alignSelf: "flex-start" }}
          />
        </View>
      ) : null}
      <AppText variant="caption" tone="muted">
        {t("mobile.cavalry.notEmergencyService", "World We Care is not an emergency service. If someone's life is in danger, call your local emergency number first.")}
      </AppText>
    </View>
  );
}
