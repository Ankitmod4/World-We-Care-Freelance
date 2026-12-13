/**
 * Content warnings (ContentWarnings in @/types/api-types): posts, broadcasts
 * and help requests that may show injury, violence or death.
 *
 *  - SensitiveGate: covers photos / video / the live player when the server
 *    says `contentGate` is WARN ("Sensitive content … View"; tapping View shows
 *    it on this screen only), or SIGN_IN for signed-out viewers. NONE shows the
 *    media as it is.
 *  - SensitiveBadge: the small "Sensitive" label (shown whenever `sensitive`).
 *  - ContentWarningField: the "Content warning" switch on the post composer,
 *    the go-live form and the help-request form.
 */
import { useState, type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { useT } from "@/lib/i18n";
import { statusColors, useTheme } from "@/theme";
import { AppText } from "./AppText";
import { StatusPill } from "./Bits";
import { Button } from "./Button";
import { useCardLook } from "./Card";
import { Icon } from "./Icon";
import { Toggle } from "./Toggle";

/** Same values as ContentWarnings.Gate. */
export type ContentGate = "NONE" | "WARN" | "SIGN_IN";

/** Dark wash over the blurred picture, so the white text reads on any photo. */
const WASH = "rgba(14,11,30,0.62)";
const BLANK = "#1d1a33";

export interface SensitiveGateProps {
  /** From the item; undefined (older lists) counts as NONE. */
  gate: ContentGate | null | undefined;
  /** A picture to show heavily blurred behind the warning (the photo, or the video's poster). */
  previewUri?: string | null;
  /** Shape of the cover while hidden (16:9 by default). Ignored with `compact`. */
  aspectRatio?: number;
  rounded?: number;
  /** A small thumbnail on a list card: blurred with an icon, no button (opening the item shows the warning). */
  compact?: boolean;
  /** Size / margins of the cover (e.g. `{ width: 72, height: 72 }` with `compact`). */
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

export function SensitiveGate({ gate, previewUri, aspectRatio = 16 / 9, rounded, compact, style, children }: SensitiveGateProps) {
  const { spacing, radius, colors } = useTheme();
  const t = useT();
  const [shown, setShown] = useState(false);

  if (gate !== "WARN" && gate !== "SIGN_IN") return <>{children}</>;
  if (gate === "WARN" && shown) return <>{children}</>;

  const signIn = gate === "SIGN_IN";
  const backdrop = previewUri && !signIn ? (
    <Image source={previewUri} blurRadius={compact ? 18 : 45} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" cachePolicy="memory-disk" accessibilityIgnoresInvertColors />
  ) : null;

  if (compact) {
    return (
      <View
        accessible
        accessibilityLabel={signIn ? t("mobile.sensitive.signInA11y", "Hidden: sign in to see this") : t("mobile.sensitive.hiddenA11y", "Sensitive content, hidden")}
        style={[{ borderRadius: rounded ?? radius.md, overflow: "hidden", backgroundColor: BLANK, alignItems: "center", justifyContent: "center" }, style]}
      >
        {backdrop}
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: WASH }} />
        <Icon name={signIn ? "lock-outline" : "visibility-off"} size={22} color={colors.onHero} />
      </View>
    );
  }

  return (
    <View style={[{ width: "100%", aspectRatio, maxHeight: 620, borderRadius: rounded ?? 18, overflow: "hidden", backgroundColor: BLANK }, style]}>
      {backdrop}
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: WASH }} />
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.lg, gap: spacing.sm }} accessibilityLiveRegion="polite">
        <Icon name={signIn ? "lock-outline" : "visibility-off"} size={28} color={colors.onHero} />
        {signIn ? (
          <AppText align="center" style={{ color: colors.onHero, fontSize: 15, lineHeight: 21, fontWeight: "600", maxWidth: 320 }}>
            {t("mobile.sensitive.signIn", "Sign in to see this. Members are 18 or over.")}
          </AppText>
        ) : (
          <>
            <AppText align="center" accessibilityRole="header" style={{ color: colors.onHero, fontSize: 16, lineHeight: 21, fontWeight: "700" }}>
              {t("mobile.sensitive.title", "Sensitive content")}
            </AppText>
            <AppText align="center" style={{ color: colors.onHeroMuted, fontSize: 14, lineHeight: 19, maxWidth: 320 }}>
              {t("mobile.sensitive.message", "This may show injury, violence or death.")}
            </AppText>
            <Button
              title={t("mobile.sensitive.view", "View")}
              icon="visibility"
              variant="aurora"
              size="sm"
              onPress={() => setShown(true)}
              accessibilityLabel={t("mobile.sensitive.viewA11y", "View sensitive content")}
              style={{ marginTop: spacing.xs }}
            />
          </>
        )}
      </View>
    </View>
  );
}

/** "Sensitive" pill; nothing when the item has no content warning. */
export function SensitiveBadge({ sensitive }: { sensitive: boolean | null | undefined }) {
  const t = useT();
  if (!sensitive) return null;
  return <StatusPill label={t("mobile.sensitive.badge", "Sensitive")} color={statusColors.warning} />;
}

export interface ContentWarningFieldProps {
  value: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
  /** A moderator added the warning: it stays on and can't be switched off. */
  locked?: boolean;
}

/** "Content warning" switch with its hint, in a card row (composers and forms). */
export function ContentWarningField({ value, onChange, disabled, locked }: ContentWarningFieldProps) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const fixed = !!locked && value;
  return (
    <View style={{ ...card, flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg - 2 }}>
      <Icon name="warning-amber" size={20} color={statusColors.warning} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "600" }}>{t("mobile.sensitive.field", "Content warning")}</AppText>
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {fixed ? t("mobile.sensitive.lockedByModerator", "A moderator added this warning") : t("mobile.sensitive.fieldHint", "This may show injury, violence or death")}
        </AppText>
      </View>
      <Toggle value={value} onValueChange={onChange} disabled={disabled || fixed} accessibilityLabel={t("mobile.sensitive.field", "Content warning")} />
    </View>
  );
}
