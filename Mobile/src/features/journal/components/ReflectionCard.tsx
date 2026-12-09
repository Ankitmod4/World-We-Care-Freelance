import { useEffect, useState } from "react";
import { TextInput, View } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { errorMessage } from "@/lib/api";
import { msg, useT, type Msg } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { fonts, useTheme } from "@/theme";
import { ART, AppText, Button, Icon, toast, useCardLook, useFieldLook } from "@/ui";
import { REFLECTION_MAX, useDailyReflection, useSaveReflection } from "../api";

/** Shown when no quote is scheduled for today. */
const SAYINGS: readonly { body: Msg; attribution: Msg }[] = [
  { body: msg("mobile.journal.sayingFall", "Fall seven times, stand up eight."), attribution: msg("mobile.journal.sayingFallBy", "Japanese proverb") },
  { body: msg("mobile.journal.sayingStep", "A journey of a thousand miles begins with a single step."), attribution: msg("mobile.journal.sayingStepBy", "Lao Tzu") },
  { body: msg("mobile.journal.sayingStorm", "No storm lasts forever."), attribution: msg("mobile.journal.sayingStormBy", "Proverb") },
];

function dayOfYear(): number {
  const now = new Date();
  return Math.floor((Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - Date.UTC(now.getUTCFullYear(), 0, 0)) / 86_400_000);
}

/**
 * Today's quote on the notebook photo, then today's question with an inline
 * private answer (account.md → Journal → Daily reflection). Hidden when nothing
 * is scheduled for today. "Today" is the UTC date.
 */
export function ReflectionCard() {
  const { colors, spacing, radius } = useTheme();
  const card = useCardLook();
  const t = useT();
  const reflection = useDailyReflection();
  const save = useSaveReflection();
  const saved = reflection.data?.question?.reflection?.body ?? "";
  const savedAt = reflection.data?.question?.reflection?.updatedAt ?? null;
  const [draft, setDraft] = useState(saved);
  const [editing, setEditing] = useState(false);
  const [focused, setFocused] = useState(false);
  const field = useFieldLook(focused);

  useEffect(() => setDraft(saved), [saved]);

  const data = reflection.data;
  if (!data) return null;
  // Nothing scheduled today: a well-known saying, so the page still opens on a thought.
  const saying = SAYINGS[dayOfYear() % SAYINGS.length]!;
  const quote = data.quote ?? { body: t.msg(saying.body), attribution: t.msg(saying.attribution) };

  const onSave = () => {
    if (!data.question) return;
    save.mutate(
      { questionId: data.question.id, body: draft.trim() },
      {
        onSuccess: () => {
          setEditing(false);
          toast(t("mobile.journal.savedToJournal", "Saved to your journal"), "success");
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
  const today = t.date(new Date(), { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

  return (
    <View style={{ gap: spacing.md }}>
      {quote ? (
        <View style={{ borderRadius: radius.xl, overflow: "hidden", minHeight: 108, boxShadow: "0 18px 40px -20px rgba(76,60,190,0.55)" }}>
          <Image source={ART.notebook} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" accessibilityIgnoresInvertColors />
          <LinearGradient
            colors={["rgba(14,10,30,0.72)", "rgba(14,10,30,0.5)", "rgba(14,10,30,0.25)"]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
          />
          <View style={{ paddingHorizontal: spacing.lg + 2, paddingVertical: spacing.lg, gap: spacing.xs }}>
            <AppText style={{ color: "#F0CB82", fontSize: 11.5, lineHeight: 15, fontWeight: "600", letterSpacing: 1.8, textTransform: "uppercase" }}>
              {t("mobile.journal.reflectionKicker", "Today's reflection · {date}", { date: today.replace(/ /g, "\u00A0") })}
            </AppText>
            <AppText style={{ color: "#ffffff", fontFamily: fonts.displayItalic, fontStyle: "italic", fontSize: 22, lineHeight: 28 }}>“{quote.body}”</AppText>
            {quote.attribution ? <AppText style={{ color: "rgba(255,255,255,0.85)", fontSize: 14, lineHeight: 19 }}>{quote.attribution}</AppText> : null}
          </View>
        </View>
      ) : null}

      {data.question ? (
        <View style={{ gap: spacing.md }}>
          <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
            <View style={{ gap: spacing.sm - 2 }}>
              <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700" }}>{data.question.body}</AppText>
              {showEditor ? (
                <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 18 }}>
                  {t("mobile.journal.onlyYou", "Only you can see this.")}
                </AppText>
              ) : null}
            </View>
            {showEditor ? (
              <>
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  multiline
                  maxLength={REFLECTION_MAX}
                  placeholder={t("mobile.journal.reflectionPlaceholder", "Write a few words…")}
                  placeholderTextColor={colors.textSubtle}
                  accessibilityLabel={t("mobile.journal.reflectionA11y", "Your answer to: {question}", { question: data.question.body })}
                  style={[
                    field,
                    { minHeight: 84, textAlignVertical: "top", color: colors.text, fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, paddingHorizontal: spacing.md + 2, paddingVertical: spacing.md },
                  ]}
                />
                {trimmed.length > REFLECTION_MAX * 0.8 ? (
                  <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 16, marginTop: -spacing.xs }}>
                    {t("mobile.journal.charCount", "{count}/{max}", { count: t.number(trimmed.length), max: t.number(REFLECTION_MAX) })}
                  </AppText>
                ) : null}
                <Button
                  title={t("mobile.journal.save", "Save")}
                  loadingTitle={t("mobile.journal.saving", "Saving…")}
                  loading={save.isPending}
                  disabled={trimmed.length === 0 || trimmed === saved}
                  onPress={onSave}
                />
                {saved ? (
                  <Button
                    title={t("mobile.common.cancel", "Cancel")}
                    variant="ghost"
                    size="sm"
                    onPress={() => {
                      setDraft(saved);
                      setEditing(false);
                    }}
                    style={{ alignSelf: "center", marginTop: -spacing.xs }}
                  />
                ) : null}
              </>
            ) : (
              <>
                <AppText style={{ fontSize: 15, lineHeight: 22 }}>{saved}</AppText>
                <Button title={t("mobile.journal.editAnswer", "Edit my answer")} variant="secondary" onPress={() => setEditing(true)} />
              </>
            )}
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.xs }}>
            <Icon name="lock-outline" size={16} color={colors.textMuted} />
            <AppText tone="muted" style={{ flex: 1, fontSize: 13.5, lineHeight: 18 }}>
              {saved && savedAt
                ? t("mobile.journal.privateSaved", "Private · Saved {time}", { time: timeAgo(savedAt) })
                : t("mobile.journal.privateToJournal", "Private · saved to your journal")}
            </AppText>
          </View>
        </View>
      ) : (
        <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
          <View style={{ gap: spacing.sm - 2 }}>
            <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700" }}>{t("mobile.journal.promptQuestion", "What's on your mind today?")}</AppText>
            <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 18 }}>
              {t("mobile.journal.onlyYou", "Only you can see this.")}
            </AppText>
          </View>
          <Button title={t("mobile.journal.writeEntry", "Write an entry")} onPress={() => router.push("/journal/entry")} />
        </View>
      )}
    </View>
  );
}
