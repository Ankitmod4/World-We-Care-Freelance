/**
 * Bottom sheet for editing the text of your own post or comment
 * (feed.md → Edit post / comment). Same text field and live counter as
 * the composer; Save is disabled until the text changed and fits.
 * The caller does the optimistic cache update in `onSave` and throws
 * on failure, which keeps the sheet open with the draft.
 */
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { errorMessage } from "@/lib/api";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, GradientButton, Icon, toast } from "@/ui";

export interface EditTextSheetProps {
  visible: boolean;
  /** "post" or "comment" — used in the copy. */
  what: "post" | "comment";
  initial: string;
  max: number;
  /** A post with photos or a video may have an empty caption. */
  allowEmpty?: boolean;
  onClose: () => void;
  onSave: (body: string) => Promise<void>;
}

export function EditTextSheet({ visible, what, initial, max, allowEmpty = false, onClose, onSave }: EditTextSheetProps) {
  const { colors, spacing, radius, typography } = useTheme();
  const a = useArea("feed");
  const insets = useSafeAreaInsets();
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);

  // Start from the current text every time the sheet opens.
  useEffect(() => {
    if (visible) setText(initial);
  }, [visible, initial]);

  const trimmed = text.trim();
  const over = trimmed.length > max;
  const empty = !trimmed && !allowEmpty;
  const unchanged = trimmed === initial.trim();
  const blocked = over || empty || unchanged || busy;

  const save = async () => {
    if (blocked) return;
    setBusy(true);
    try {
      await onSave(trimmed);
      toast(what === "post" ? "Post updated ✏️" : "Comment updated ✏️", "success");
      onClose();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close without saving" />
        <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.lg, paddingBottom: insets.bottom + spacing.md, gap: spacing.md }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Icon name="edit" size={22} color={a.color} />
            <AppText variant="section" style={{ flex: 1 }}>
              Edit {what}
            </AppText>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
              <Icon name="close" size={22} />
            </Pressable>
          </View>
          <Card padding={spacing.md} style={{ gap: spacing.sm, borderColor: over ? colors.danger : alpha(a.color, "40") }}>
            <TextInput
              value={text}
              onChangeText={(t) => setText(t.slice(0, max + 200))}
              multiline
              autoFocus
              placeholder={what === "post" ? "What's on your mind?" : "Your comment"}
              placeholderTextColor={colors.textSubtle}
              accessibilityLabel={what === "post" ? "Post text" : "Comment text"}
              style={[typography.body, { minHeight: what === "post" ? 160 : 96, maxHeight: 320, fontSize: 17, lineHeight: 25, color: colors.text, textAlignVertical: "top" }]}
            />
            <View style={{ flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm }}>
              <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
                {empty ? `A ${what} can't be empty.` : "People will see an “edited” label."}
              </AppText>
              <AppText
                variant="caption"
                style={{ color: over ? colors.danger : trimmed.length > max * 0.9 ? statusColors.warning : colors.textMuted, fontWeight: "600" }}
                accessibilityLiveRegion="polite"
              >
                {`${trimmed.length.toLocaleString()}/${max.toLocaleString()}`}
              </AppText>
            </View>
          </Card>
          <GradientButton title="Save changes" loadingTitle="Saving…" loading={busy} disabled={blocked} gradient={[a.strong, a.deep]} onPress={() => void save()} />
          <Button title="Cancel" variant="ghost" color={colors.textMuted} onPress={onClose} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
