import { useState } from "react";
import { TextInput } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { JOURNAL_MAX, useJournalEntry, useSaveJournalEntry } from "@/features/journal";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useArea, useTheme } from "@/theme";
import { AppText, Card, GradientButton, Page, StickyBar, toast } from "@/ui";

export default function JournalEntryScreen() {
  const { colors, spacing, typography } = useTheme();
  const a = useArea("journal");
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
          toast(id ? t("mobile.journal.entryUpdated", "Entry updated ✨") : t("mobile.journal.savedToJournal", "Saved to your journal 📓"), "success");
          router.back();
        },
        onError: (e) => toast(errorMessage(e), "error"),
      },
    );

  const leave = async () => {
    if (changed && !(await confirmAction({ title: t("mobile.journal.discardTitle", "Discard your changes?"), confirmText: t("mobile.journal.discard", "Discard"), destructive: true }))) return;
    router.back();
  };

  return (
    <Page
      area="journal"
      title={id ? t("mobile.journal.editTitle", "Edit entry ✏️") : t("mobile.journal.newTitle", "New entry ✍️")}
      subtitle={t("mobile.journal.entrySubtitle", "Private. Only you can see this.")}
      back
      onBack={() => void leave()}
      footer={
        <StickyBar
          status={
            blocker ??
            (changed
              ? t.plural("mobile.journal.readyToSave", trimmed.length, {
                  one: "{count} character · ready to save ✨",
                  other: "{count} characters · ready to save ✨",
                })
              : t("mobile.journal.noChanges", "No changes yet"))
          }
          statusTone={blocker && trimmed.length > 0 ? "danger" : changed && !blocker ? "success" : "muted"}
        >
          <GradientButton
            title={id ? t("mobile.journal.saveChanges", "Save changes") : t("mobile.journal.saveEntry", "Save entry")}
            loadingTitle={t("mobile.journal.saving", "Saving…")}
            loading={save.isPending}
            disabled={!!blocker || !changed}
            gradient={[a.strong, a.deep]}
            onPress={submit}
          />
        </StickyBar>
      }
    >
      {entry?.question ? (
        <AppText style={{ fontStyle: "italic", color: a.text, borderLeftWidth: 3, borderLeftColor: a.color, paddingLeft: spacing.md }}>
          {entry.question.body}
        </AppText>
      ) : null}
      <Card padding={spacing.lg} style={{ backgroundColor: colors.surface }}>
        <TextInput
          value={body}
          onChangeText={setBody}
          multiline
          autoFocus={!id}
          maxLength={JOURNAL_MAX}
          placeholder={t("mobile.journal.entryPlaceholder", "What's on your mind today?")}
          placeholderTextColor={colors.textSubtle}
          accessibilityLabel={t("mobile.journal.entryA11y", "Journal entry")}
          style={[typography.body, { minHeight: 260, fontSize: 17, lineHeight: 26, color: colors.text, textAlignVertical: "top" }]}
        />
      </Card>
    </Page>
  );
}
