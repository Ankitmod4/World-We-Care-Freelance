import { useEffect, useState } from "react";
import { Modal, Pressable, TextInput, View } from "react-native";
import { create } from "zustand";
import { useT } from "@/lib/i18n";
import { fonts, statusColors, useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Button } from "./Button";
import { useFieldLook } from "./TextField";

export interface PromptOptions {
  title: string;
  message?: string;
  placeholder?: string;
  confirmText?: string;
  /** Require some text before confirming. */
  required?: boolean;
  destructive?: boolean;
  multiline?: boolean;
  initial?: string;
  /** Cap the text length and show a "12/2000" counter under the field. */
  maxLength?: number;
}

interface PromptState {
  open: PromptOptions | null;
  resolve: ((v: string | null) => void) | null;
  ask: (o: PromptOptions) => Promise<string | null>;
  done: (v: string | null) => void;
}

const usePromptStore = create<PromptState>((set, get) => ({
  open: null,
  resolve: null,
  ask: (o) =>
    new Promise((resolve) => {
      get().resolve?.(null);
      set({ open: o, resolve });
    }),
  done: (v) => {
    get().resolve?.(v);
    set({ open: null, resolve: null });
  },
}));

/**
 * Ask for a short text (a rejection reason, a note). Resolves with the text
 * ("" allowed unless `required`), or null when cancelled. Works on web too.
 */
export function promptText(o: PromptOptions): Promise<string | null> {
  return usePromptStore.getState().ask(o);
}

/** Mounted once in AppProviders. */
export function PromptHost() {
  const { colors, spacing, radius, typography, scheme } = useTheme();
  const field = useFieldLook(false);
  const t = useT();
  const { open, done } = usePromptStore();
  const [text, setText] = useState("");

  useEffect(() => setText(open?.initial ?? ""), [open]);

  if (!open) return null;
  const blocked = !!open.required && !text.trim();

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => done(null)}>
      <Pressable
        style={{ flex: 1, backgroundColor: colors.scrim, alignItems: "center", justifyContent: "center", padding: spacing.lg }}
        onPress={() => done(null)}
        accessible={false}
      >
        <Pressable
          onPress={() => undefined}
          accessible={false}
          style={{ width: "100%", maxWidth: 460, backgroundColor: scheme === "dark" ? "#1c1a33" : colors.surface, borderWidth: 1, borderColor: scheme === "dark" ? "rgba(255,255,255,0.08)" : colors.border, borderRadius: radius.xl, padding: spacing.xl, gap: spacing.md }}
        >
          <AppText variant="section" accessibilityRole="header">
            {open.title}
          </AppText>
          {open.message ? <AppText tone="muted">{open.message}</AppText> : null}
          <TextInput
            value={text}
            onChangeText={setText}
            autoFocus
            multiline={open.multiline ?? true}
            placeholder={open.placeholder ?? (open.required ? t("mobile.ui.required", "Required") : t("mobile.ui.optional", "Optional"))}
            placeholderTextColor={colors.textSubtle}
            maxLength={open.maxLength}
            accessibilityLabel={open.title}
            accessibilityHint={open.maxLength ? t("mobile.ui.promptMaxA11y", "Up to {max} characters", { max: t.number(open.maxLength) }) : undefined}
            style={[
              typography.body,
              field,
              {
                minHeight: open.multiline === false ? 48 : 96,
                textAlignVertical: "top",
                color: colors.text,
                fontFamily: fonts.regular,
                fontWeight: "normal",
                padding: spacing.md,
              },
            ]}
          />
          {open.maxLength ? (
            <AppText variant="caption" tone={text.length >= open.maxLength ? "danger" : "muted"} align="right" style={{ marginTop: -spacing.sm, fontVariant: ["tabular-nums"] }}>
              {t("mobile.ui.promptCount", "{count}/{max}", { count: t.number(text.length), max: t.number(open.maxLength) })}
            </AppText>
          ) : null}
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <Button title={t("mobile.common.cancel", "Cancel")} variant="secondary" onPress={() => done(null)} style={{ flex: 1 }} />
            <Button
              title={open.confirmText ?? t("mobile.common.ok", "OK")}
              variant="primary"
              color={open.destructive ? statusColors.danger : undefined}
              disabled={blocked}
              onPress={() => done(text.trim())}
              style={{ flex: 1 }}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
