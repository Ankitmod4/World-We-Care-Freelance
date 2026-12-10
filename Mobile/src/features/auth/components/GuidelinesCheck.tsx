import { Pressable, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Icon } from "@/ui";

/**
 * "I'll follow the community guidelines: kindness first, no judgement." plus
 * the 18+ / Terms / Privacy agreement the server needs, as one tick box.
 */
export function GuidelinesCheck({ checked, onChange, error, onOpen }: { checked: boolean; onChange: (v: boolean) => void; error?: string; onOpen: (path: "/terms" | "/privacy") => void }) {
  const { colors, spacing, gradients, gold, scheme } = useTheme();
  const t = useT();
  // Callers pass already-translated text, so every key stays a literal the extractor can see.
  const link = (text: string, path: "/terms" | "/privacy", i: number) => (
    <AppText key={i} onPress={() => onOpen(path)} accessibilityRole="link" style={{ fontSize: 12.5, lineHeight: 17, color: gold }}>
      {text}
    </AppText>
  );
  return (
    <View style={{ gap: spacing.xs }}>
      <Pressable
        onPress={() => onChange(!checked)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={t("mobile.auth.guidelinesA11y", "I'll follow the community guidelines. I'm 18 or older, and I accept the Terms and Privacy Policy.")}
        hitSlop={spacing.xs}
        style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.md, paddingVertical: spacing.xs }}
      >
        <View style={{ paddingTop: 1 }}>
          {checked ? (
            <LinearGradient colors={[gradients.aurora[0], gradients.aurora[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 20, height: 20, borderRadius: 6, alignItems: "center", justifyContent: "center" }}>
              <Icon name="check" size={14} color="#ffffff" />
            </LinearGradient>
          ) : (
            <View style={{ width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: error ? colors.danger : scheme === "dark" ? "rgba(255,255,255,0.22)" : colors.borderStrong }} />
          )}
        </View>
        <AppText tone="muted" style={{ flex: 1, fontSize: 12.5, lineHeight: 17 }}>
          {/* Whole sentence for translators; the links are dropped in at {guidelines} / {terms} / {privacy}. */}
          {t("mobile.auth.guidelinesAgree", "I'll follow the {guidelines}: kindness first, no judgement. I'm 18 or older and accept the {terms} and {privacy}.")
            .split(/(\{guidelines\}|\{terms\}|\{privacy\})/)
            .map((part, i) =>
              part === "{guidelines}"
                ? link(t("mobile.auth.communityGuidelines", "community guidelines"), "/terms", i)
                : part === "{terms}"
                  ? link(t("mobile.auth.terms", "Terms"), "/terms", i)
                  : part === "{privacy}"
                    ? link(t("mobile.auth.privacyPolicy", "Privacy Policy"), "/privacy", i)
                    : part,
            )}
        </AppText>
      </Pressable>
      {error ? (
        <AppText tone="danger" style={{ fontSize: 12, lineHeight: 16, paddingLeft: 32 }}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
}
