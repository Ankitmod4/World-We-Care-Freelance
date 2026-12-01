import { useState } from "react";
import { TextInput } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { JOURNAL_MAX, useJournalEntry, useSaveJournalEntry } from "@/features/journal";
import { errorMessage } from "@/lib/api";
import { confirmAction } from "@/lib/utils/confirm";
import { useArea, useTheme } from "@/theme";
import { AppText, Card, GradientButton, Page, StickyBar, toast } from "@/ui";

export default function JournalEntryScreen() {
  const { colors, spacing, typography } = useTheme();
  const a = useArea("journal");
  const { id } = useLocalSearchParams<{ id?: string }>();
  const entry = useJournalEntry(id);
  const save = useSaveJournalEntry();
  // Loaded once, so a background refresh never overwrites what you're typing.
  const [body, setBody] = useState(entry?.body ?? "");

  const original = entry?.body ?? "";
  const trimmed = body.trim();
  const changed = trimmed !== original.trim();
  const blocker = trimmed.length === 0 ? "Write something first." : trimmed.length > JOURNAL_MAX ? "That's longer than the journal allows." : null;

  const submit = () =>
    save.mutate(
      { id, body: trimmed },
      {
        onSuccess: () => {
          toast(id ? "Entry updated ✨" : "Saved to your journal 📓", "success");
          router.back();
        },
        onError: (e) => toast(errorMessage(e), "error"),
      },
    );

  const leave = async () => {
    if (changed && !(await confirmAction({ title: "Discard your changes?", confirmText: "Discard", destructive: true }))) return;
    router.back();
  };

  return (
    <Page
      area="journal"
      title={id ? "Edit entry ✏️" : "New entry ✍️"}
      subtitle="Private. Only you can see this."
      back
      onBack={() => void leave()}
      footer={
        <StickyBar
          status={blocker ?? (changed ? `${trimmed.length.toLocaleString()} characters · ready to save ✨` : "No changes yet")}
          statusTone={blocker && trimmed.length > 0 ? "danger" : changed && !blocker ? "success" : "muted"}
        >
          <GradientButton
            title={id ? "Save changes" : "Save entry"}
            loadingTitle="Saving…"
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
          placeholder="What's on your mind today?"
          placeholderTextColor={colors.textSubtle}
          accessibilityLabel="Journal entry"
          style={[typography.body, { minHeight: 260, fontSize: 17, lineHeight: 26, color: colors.text, textAlignVertical: "top" }]}
        />
      </Card>
    </Page>
  );
}
