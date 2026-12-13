/**
 * Cavalry notes: a category's safety notice (before going live and above the
 * player), the "Get verified" card, and the "verified only" note with a
 * link to Settings → Verification.
 */
import type { ReactNode } from "react";
import { View } from "react-native";
import { router, type Href } from "expo-router";
import { useT } from "@/lib/i18n";
import { alpha, statusColors, useStatusColors, useTheme } from "@/theme";
import { AppText, Button, Icon, IconTile, useCardLook, type IconName } from "@/ui";

/** Settings → Verification (responder / teacher / organisation). */
export const openVerification = () => router.push("/settings/verification" as Href);

type Tone = keyof typeof statusColors;

/** A tinted box with an icon, a title and a line or two (same look as the Confession Wall notes). */
export function Tinted({ tone, icon, title, children }: { tone: Tone; icon: IconName; title: string; children?: ReactNode }) {
  const { spacing, radius } = useTheme();
  const status = useStatusColors();
  return (
    <View accessibilityRole="summary" style={{ gap: spacing.xs + 2, padding: spacing.md, borderRadius: radius.lg, backgroundColor: alpha(statusColors[tone], "1A") }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Icon name={icon} size={18} color={status.text[tone]} />
        <AppText style={{ flex: 1, fontWeight: "700", color: status.text[tone] }}>{title}</AppText>
      </View>
      {typeof children === "string" ? <AppText style={{ fontSize: 14, lineHeight: 20 }}>{children}</AppText> : children}
    </View>
  );
}

/** The category's safety notice, written by the team. Nothing when it has none. */
export function SafetyNotice({ text }: { text: string | null | undefined }) {
  const t = useT();
  const body = text?.trim();
  if (!body) return null;
  return (
    <Tinted tone="warning" icon="warning-amber" title={t("mobile.cavalry.safetyTitle", "Safety first")}>
      {body}
    </Tinted>
  );
}

/** "Only verified first responders can go live here" plus, for members, a way to get verified. */
export function VerifiedOnlyNote({ text, signedIn = true }: { text: string; signedIn?: boolean }) {
  const { spacing } = useTheme();
  const t = useT();
  return (
    <Tinted tone="neutral" icon="lock-outline" title={t("mobile.cavalry.verifiedOnlyTitle", "Verified members only")}>
      <View style={{ gap: spacing.xs }}>
        <AppText style={{ fontSize: 14, lineHeight: 20 }}>{text}</AppText>
        {signedIn ? (
          <Button
            title={t("mobile.cavalry.getVerified", "Get verified")}
            icon="verified-user"
            variant="ghost"
            size="sm"
            onPress={openVerification}
            style={{ alignSelf: "flex-start", paddingHorizontal: 0 }}
          />
        ) : null}
      </View>
    </Tinted>
  );
}

/** For signed-in members who aren't a verified responder or organisation yet. */
export function GetVerifiedCard() {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  return (
    <View style={{ ...card, flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.md, padding: spacing.md + 2 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, flexGrow: 1, flexShrink: 1, flexBasis: 200 }}>
        <IconTile icon="verified-user" size={46} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700" }}>{t("mobile.cavalry.getVerifiedTitle", "Are you a first responder or rescue group?")}</AppText>
          <AppText variant="caption" tone="muted">
            {t("mobile.cavalry.getVerifiedBody", "Get verified to go live here, join the Cavalry rooms and receive donations.")}
          </AppText>
        </View>
      </View>
      <Button title={t("mobile.cavalry.getVerified", "Get verified")} size="sm" variant="secondary" onPress={openVerification} />
    </View>
  );
}
