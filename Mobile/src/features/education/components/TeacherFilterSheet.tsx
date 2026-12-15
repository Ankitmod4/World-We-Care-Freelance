/**
 * "Filters" on the Teachers directory: a bottom sheet to find a teacher by
 * subject, teaching language, country (the countries that have teachers,
 * as chips, so no second sheet opens over this one) and whether they are
 * verified to teach children. Changes apply with "Show teachers".
 */
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, Chip, GroupHeading, Icon, TextField, Toggle } from "@/ui";
import type { Education as Ed } from "@/types/api-types";
import { EMPTY_TEACHER_FILTERS, type TeacherFilters } from "../api";

export function TeacherFilterSheet({
  visible,
  value,
  countries,
  onApply,
  onClose,
}: {
  visible: boolean;
  value: TeacherFilters;
  countries: NonNullable<Ed.TeachersResponse["countries"]>;
  onApply: (f: TeacherFilters) => void;
  onClose: () => void;
}) {
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const t = useT();
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    if (visible) setDraft(value);
  }, [visible, value]);
  const set = (p: Partial<TeacherFilters>) => setDraft((d) => ({ ...d, ...p }));

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} accessibilityRole="button" accessibilityLabel={t("mobile.edu.filters.close", "Close filters")} />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View
          style={{
            maxHeight: height * 0.85,
            backgroundColor: colors.surface,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            paddingTop: spacing.md,
            paddingBottom: insets.bottom + spacing.md,
          }}
        >
          <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, marginBottom: spacing.md }} />
          <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.lg, marginBottom: spacing.sm }}>
            <AppText variant="cardTitle" accessibilityRole="header" style={{ flex: 1 }}>
              {t("mobile.edu.filters.title", "Find a teacher")}
            </AppText>
            <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel={t("mobile.common.close", "Close")}>
              <Icon name="close" size={22} color={colors.textMuted} />
            </Pressable>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, gap: spacing.md }}>
            <TextField
              label={t("mobile.edu.filters.subject", "Subject")}
              value={draft.subject}
              onChangeText={(v) => set({ subject: v.slice(0, 60) })}
              placeholder={t("mobile.edu.filters.subjectPlaceholder", "e.g. Maths")}
              maxLength={60}
            />
            <TextField
              label={t("mobile.edu.filters.language", "Teaches in")}
              value={draft.language}
              onChangeText={(v) => set({ language: v.slice(0, 40) })}
              placeholder={t("mobile.edu.filters.languagePlaceholder", "e.g. Spanish")}
              maxLength={40}
            />
            {countries.length ? (
              <View style={{ gap: spacing.sm }}>
                <GroupHeading label={t("mobile.edu.filters.country", "Country")} />
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }} accessibilityRole="radiogroup">
                  <Chip label={t("mobile.edu.filters.anyCountry", "Anywhere")} active={!draft.country} onPress={() => set({ country: "" })} />
                  {countries.map((c) => (
                    <Chip
                      key={c.code}
                      label={`${c.name} (${t.number(c.teachers)})`}
                      emoji={c.emojiFlag ?? undefined}
                      active={draft.country === c.code}
                      onPress={() => set({ country: draft.country === c.code ? "" : c.code })}
                    />
                  ))}
                </View>
              </View>
            ) : null}
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "600" }}>{t("mobile.edu.filters.children", "Teaches children")}</AppText>
                <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
                  {t("mobile.edu.filters.childrenHint", "Verified to work with children, with a background check.")}
                </AppText>
              </View>
              <Toggle value={draft.children} onValueChange={(v) => set({ children: v })} accessibilityLabel={t("mobile.edu.filters.children", "Teaches children")} />
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, paddingTop: spacing.xs }}>
              <Button
                title={t("mobile.edu.filters.apply", "Show teachers")}
                icon="check"
                size="sm"
                onPress={() => {
                  onApply({ ...draft, subject: draft.subject.trim(), language: draft.language.trim() });
                  onClose();
                }}
              />
              <Button title={t("mobile.edu.filters.clear", "Clear filters")} variant="secondary" size="sm" onPress={() => setDraft({ ...EMPTY_TEACHER_FILTERS, q: draft.q })} />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
