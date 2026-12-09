import { Pressable, TextInput, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { fonts, useTheme } from "@/theme";
import { AppText, Icon, useCardLook } from "@/ui";

export interface HumanCheckProps {
  /** "3 + 4" from the server; undefined while loading or when it failed. */
  question?: string;
  /** Set when the question couldn't load (429, offline). */
  loadError?: unknown;
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  error?: string;
  onRefresh: () => void;
}

/**
 * "A quick check that you're human": the server's sum on the left, the
 * answer in a small Aurora pill on the right. The refresh arrow asks for a
 * different sum.
 */
export function HumanCheck({ question, loadError, value, onChange, onBlur, error, onRefresh }: HumanCheckProps) {
  const { colors, spacing, gradients } = useTheme();
  const card = useCardLook();
  const t = useT();
  const prompt = question
    ? t("mobile.auth.captchaWhatIs", "What is {question}?", { question })
    : loadError
      ? t("mobile.auth.captchaUnavailable", "Quick check couldn't load.")
      : t("mobile.auth.captchaLoadingShort", "Loading a question…");

  return (
    <View style={{ gap: spacing.xs + 2 }}>
      <View style={[card, { borderRadius: 22, paddingTop: spacing.md + 1, paddingBottom: spacing.md + 2, paddingLeft: spacing.lg - 1, paddingRight: spacing.md + 2, gap: spacing.sm }, error ? { borderColor: colors.danger, borderWidth: 1.2 } : null]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <AppText tone="muted" style={{ flex: 1, fontSize: 12, lineHeight: 16 }}>
            {t("mobile.auth.captchaHuman", "A quick check that you're human")}
          </AppText>
          <Pressable
            onPress={onRefresh}
            accessibilityRole="button"
            accessibilityLabel={t("mobile.auth.captchaRefresh", "Get a different question")}
            hitSlop={12}
            style={{ padding: 2 }}
          >
            <Icon name="sync" size={16} color={colors.textSubtle} />
          </Pressable>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 36 }}>
          <AppText style={{ flex: 1, fontSize: 15, lineHeight: 20, fontWeight: "700" }} nativeID="captcha-question">
            {prompt}
          </AppText>
          <LinearGradient colors={[gradients.aurora[0], gradients.aurora[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 18, minWidth: 44, height: 34, justifyContent: "center" }}>
            <TextInput
              value={value}
              onChangeText={(v) => onChange(v.replace(/[^\d-]/g, "").slice(0, 5))}
              onBlur={onBlur}
              editable={!!question}
              keyboardType="number-pad"
              maxLength={5}
              placeholder="?"
              placeholderTextColor="rgba(255,255,255,0.75)"
              accessibilityLabel={question ? `${prompt} ${t("mobile.auth.captchaAnswer", "Your answer")}` : t("mobile.auth.captchaAnswer", "Your answer")}
              accessibilityHint={error}
              style={{
                width: Math.max(44, 16 + value.length * 10),
                height: 34,
                paddingHorizontal: spacing.sm,
                paddingVertical: 0,
                textAlign: "center",
                color: "#ffffff",
                fontSize: 14,
                fontFamily: fonts.medium,
              }}
            />
          </LinearGradient>
        </View>
        {loadError ? (
          // 429 (too many challenges from this connection) or offline: say so; the refresh arrow retries.
          <AppText tone="danger" accessibilityLiveRegion="polite" style={{ fontSize: 12.5, lineHeight: 17 }}>
            {errorMessage(loadError)} {t("mobile.auth.captchaRetryHint", "Tap refresh to try again in a few minutes.")}
          </AppText>
        ) : null}
      </View>
      {error ? (
        <AppText tone="danger" accessibilityLiveRegion="polite" style={{ paddingHorizontal: spacing.sm - 2, fontSize: 12, lineHeight: 16 }}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
}
