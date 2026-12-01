import { useEffect, useState } from "react";
import { TextInput, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Button, GradientButton, toast } from "@/ui";
import { REFLECTION_MAX, useDailyReflection, useSaveReflection } from "../api";

/**
 * Today's quote + question, with an inline answer (account.md → Journal → Daily reflection).
 * Hidden when nothing is scheduled for today. "Today" is the UTC date.
 */
export function ReflectionCard() {
  const { colors, spacing, radius, typography } = useTheme();
  const a = useArea("journal");
  const t = useT();
  const reflection = useDailyReflection();
  const save = useSaveReflection();
  const saved = reflection.data?.question?.reflection?.body ?? "";
  const [draft, setDraft] = useState(saved);
  const [editing, setEditing] = useState(false);

  useEffect(() => setDraft(saved), [saved]);

  const data = reflection.data;
  if (!data || (!data.quote && !data.question)) return null;

  const onSave = () => {
    if (!data.question) return;
    save.mutate(
      { questionId: data.question.id, body: draft.trim() },
      {
        onSuccess: () => {
          setEditing(false);
          toast(t("mobile.journal.savedToJournal", "Saved to your journal 📓"), "success");
        },
        onError: (e) => {
          toast(errorMessage(e), "error");
          void reflection.refetch(); // "That question is no longer available." → reload
        },
      },
    );
  };

  const trimmed = draft.trim();
  const showEditor = !saved || editing;

  return (
    <View style={{ borderRadius: radius.xl, overflow: "hidden", borderWidth: 1, borderColor: alpha(a.color, "40") }}>
      <LinearGradient
        colors={[alpha(a.color, "26"), alpha(a.second, "14"), colors.surface]}
        locations={[0, 0.55, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={{ padding: spacing.lg, gap: spacing.md }}
      >
        <AppText variant="micro" style={{ color: a.text, textTransform: "uppercase" }}>
          {t("mobile.journal.reflectionHeading", "Today's reflection 🌤️")}
        </AppText>

        {data.quote ? (
          <View style={{ gap: spacing.xs, borderLeftWidth: 3, borderLeftColor: a.color, paddingLeft: spacing.md }}>
            <AppText style={[typography.body, { fontStyle: "italic", fontSize: 17, lineHeight: 25 }]}>“{data.quote.body}”</AppText>
            {data.quote.attribution ? (
              <AppText variant="caption" tone="muted">
                — {data.quote.attribution}
              </AppText>
            ) : null}
          </View>
        ) : null}

        {data.question ? (
          <View style={{ gap: spacing.sm }}>
            <AppText variant="cardTitle">{data.question.body}</AppText>
            {showEditor ? (
              <>
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  multiline
                  maxLength={REFLECTION_MAX}
                  placeholder={t("mobile.journal.reflectionPlaceholder", "Write a few words… only you can see this.")}
                  placeholderTextColor={colors.textSubtle}
                  accessibilityLabel={t("mobile.journal.reflectionA11y", "Your answer to: {question}", { question: data.question.body })}
                  style={[
                    typography.body,
                    {
                      minHeight: 88,
                      textAlignVertical: "top",
                      color: colors.text,
                      backgroundColor: colors.surface,
                      borderRadius: radius.lg,
                      borderWidth: 1,
                      borderColor: colors.border,
                      padding: spacing.md,
                    },
                  ]}
                />
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
                    {trimmed.length === 0
                      ? t("mobile.journal.reflectionPrivate", "Private — saved to your journal.")
                      : t("mobile.journal.charCount", "{count}/{max}", { count: t.number(trimmed.length), max: t.number(REFLECTION_MAX) })}
                  </AppText>
                  {saved ? <Button title={t("mobile.common.cancel", "Cancel")} variant="ghost" size="sm" color={a.text} onPress={() => { setDraft(saved); setEditing(false); }} /> : null}
                  <GradientButton
                    title={t("mobile.journal.save", "Save")}
                    loadingTitle={t("mobile.journal.saving", "Saving…")}
                    loading={save.isPending}
                    disabled={trimmed.length === 0 || trimmed === saved}
                    gradient={[a.strong, a.deep]}
                    onPress={onSave}
                    style={{ minWidth: 110 }}
                  />
                </View>
              </>
            ) : (
              <View style={{ gap: spacing.sm }}>
                <AppText tone="muted">{saved}</AppText>
                <Button title={t("mobile.journal.editAnswer", "Edit my answer")} icon="edit" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => setEditing(true)} style={{ alignSelf: "flex-start" }} />
              </View>
            )}
          </View>
        ) : null}
      </LinearGradient>
    </View>
  );
}
