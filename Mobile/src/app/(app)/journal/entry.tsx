/** Write or edit a private journal entry (p37): the day as the title, then the page itself. */
import { useState } from "react";
import { TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { JOURNAL_MAX, useJournalEntry, useSaveJournalEntry } from "@/features/journal";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { fonts, useTheme } from "@/theme";
import { AppText, Button, Icon, Page, StickyBar, toast } from "@/ui";

export default function JournalEntryScreen() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const entry = useJournalEntry(id);
  const save = useSaveJournalEntry();
  // Loaded once, so a background refresh never overwrites what you're typing.
  const [body, setBody] = useState(entry?.body ?? "");

  const original = entry?.body ?? "";
  const trimmed = body.trim();
  const changed = trimmed !== original.trim();
  const blocker =
    trimmed.length === 0
      ? t("mobile.journal.writeFirst", "Write something first.")
      : trimmed.length > JOURNAL_MAX
        ? t("mobile.journal.tooLong", "That's longer than the journal allows.")
        : null;

  const submit = () =>
    save.mutate(
      { id, body: trimmed },
      {
        onSuccess: () => {
          toast(id ? t("mobile.journal.entryUpdated", "Entry updated") : t("mobile.journal.savedToJournal", "Saved to your journal"), "success");
          router.back();
        },
        onError: (e) => toast(errorMessage(e), "error"),
      },
    );

  const leave = async () => {
    if (changed && !(await confirmAction({ title: t("mobile.journal.discardTitle", "Discard your changes?"), confirmText: t("mobile.journal.discard", "Discard"), destructive: true }))) return;
    router.back();
  };

  const day = t.date(entry?.createdAt ?? new Date(), { weekday: "long", day: "numeric", month: "long" });
  const status =
    trimmed.length > 0 && blocker
      ? blocker
      : changed
        ? t.plural("mobile.journal.privateChars", trimmed.length, { one: "Private · {count} character, not saved yet", other: "Private · {count} characters, not saved yet" })
        : id
          ? t("mobile.journal.privateSavedPlain", "Private · saved")
          : t("mobile.journal.privateOnlyYou", "Private · only you can see this");

  return (
    <Page
      area="journal"
      title={day}
      back
      close
      onBack={() => void leave()}
      footer={
        <StickyBar>
          <Button
            title={id ? t("mobile.journal.saveChanges", "Save changes") : t("mobile.journal.saveEntry", "Save entry")}
            loadingTitle={t("mobile.journal.saving", "Saving…")}
            loading={save.isPending}
            disabled={!!blocker || !changed}
            onPress={submit}
          />
        </StickyBar>
      }
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: -spacing.sm }} accessibilityLiveRegion="polite">
        <Icon name="lock-outline" size={16} color={colors.textMuted} />
        <AppText tone="muted" style={{ flex: 1, fontSize: 13.5, lineHeight: 18, color: trimmed.length > 0 && blocker ? colors.danger : colors.textMuted }}>
          {status}
        </AppText>
      </View>
      {entry?.question ? (
        <AppText display style={{ fontSize: 26, lineHeight: 31 }}>
          {entry.question.body}
        </AppText>
      ) : null}
      <TextInput
        value={body}
        onChangeText={setBody}
        multiline
        autoFocus={!id}
        maxLength={JOURNAL_MAX}
        placeholder={t("mobile.journal.entryPlaceholder", "What's on your mind today?")}
        placeholderTextColor={colors.textSubtle}
        accessibilityLabel={t("mobile.journal.entryA11y", "Journal entry")}
        style={{ minHeight: 320, color: colors.text, fontFamily: fonts.regular, fontSize: 16, lineHeight: 26, textAlignVertical: "top", padding: 0 }}
      />
    </Page>
  );
}
