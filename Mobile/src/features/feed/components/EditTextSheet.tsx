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
import { useT } from "@/lib/i18n";
import { alpha, useArea, useStatusColors, useTheme } from "@/theme";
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
  const statusText = useStatusColors().text;
  const a = useArea("feed");
  const insets = useSafeAreaInsets();
  const t = useT();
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
      toast(what === "post" ? t("mobile.feed.postUpdated", "Post updated ✏️") : t("mobile.feed.commentUpdated", "Comment updated ✏️"), "success");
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
        <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} accessibilityRole="button" accessibilityLabel={t("mobile.feed.closeWithoutSaving", "Close without saving")} />
        <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.lg, paddingBottom: insets.bottom + spacing.md, gap: spacing.md }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Icon name="edit" size={22} color={a.color} />
            <AppText variant="section" style={{ flex: 1 }}>
              {what === "post" ? t("mobile.feed.editPost", "Edit post") : t("mobile.feed.editComment", "Edit comment")}
            </AppText>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("mobile.feed.close", "Close")} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
              <Icon name="close" size={22} />
            </Pressable>
          </View>
          <Card padding={spacing.md} style={{ gap: spacing.sm, borderColor: over ? colors.danger : alpha(a.color, "40") }}>
            <TextInput
              value={text}
              onChangeText={(v) => setText(v.slice(0, max + 200))}
              multiline
              autoFocus
              placeholder={what === "post" ? t("mobile.feed.postPlaceholder", "What's on your mind?") : t("mobile.feed.commentPlaceholder", "Your comment")}
              placeholderTextColor={colors.textSubtle}
              accessibilityLabel={what === "post" ? t("mobile.feed.postTextA11y", "Post text") : t("mobile.feed.commentTextA11y", "Comment text")}
              style={[typography.lede, { minHeight: what === "post" ? 160 : 96, maxHeight: 320, fontStyle: "normal", color: colors.text, textAlignVertical: "top" }]}
            />
            <View style={{ flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm }}>
              <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
                {empty
                  ? what === "post"
                    ? t("mobile.feed.postEmpty", "A post can't be empty.")
                    : t("mobile.feed.commentEmpty", "A comment can't be empty.")
                  : t("mobile.feed.editedLabelHint", "People will see an “edited” label.")}
              </AppText>
              <AppText
                variant="caption"
                style={{ color: over ? colors.danger : trimmed.length > max * 0.9 ? statusText.warning : colors.textMuted, fontWeight: "600" }}
                accessibilityLiveRegion="polite"
              >
                {`${t.number(trimmed.length)}/${t.number(max)}`}
              </AppText>
            </View>
          </Card>
          <GradientButton title={t("mobile.feed.saveChanges", "Save changes")} loadingTitle={t("mobile.feed.saving", "Saving…")} loading={busy} disabled={blocked} gradient={[a.strong, a.deep]} onPress={() => void save()} />
          <Button title={t("mobile.common.cancel", "Cancel")} variant="ghost" color={colors.textMuted} onPress={onClose} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
