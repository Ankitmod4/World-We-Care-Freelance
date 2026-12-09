import { useState } from "react";
import { Platform, Pressable, TextInput, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { pickImage, type PickedImage } from "@/features/media";
import { useT } from "@/lib/i18n";
import { fonts, hitSlopFor, useTheme } from "@/theme";
import { AppText, Icon, usePageGutter } from "@/ui";
import { DM_BODY_MAX } from "../api";

/** Show the counter once you're this close to the limit. */
const COUNTER_FROM = DM_BODY_MAX - 500;

/** The composer's glass pill (shared with the chat-room composer). */
export function useComposerLook(danger = false) {
  const { colors, scheme } = useTheme();
  const dark = scheme === "dark";
  return {
    backgroundColor: dark ? "rgba(255,255,255,0.055)" : colors.surface,
    borderWidth: 1,
    borderColor: danger ? colors.danger : dark ? "rgba(255,255,255,0.1)" : colors.border,
    borderRadius: 28,
    ...(dark ? null : { boxShadow: "0 6px 20px -12px rgba(59,42,122,0.22)" }),
  } as const;
}

/** Round Aurora send button from the designs. */
export function SendButton({ onPress, disabled, label, children }: { onPress: () => void; disabled: boolean; label: string; children?: React.ReactNode }) {
  const { gradients, motion } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      hitSlop={hitSlopFor(38)}
      style={({ pressed }) => ({ width: 38, height: 38, borderRadius: 19, overflow: "hidden", opacity: disabled ? 0.85 : 1, transform: [{ scale: pressed ? motion.pressScale.icon : 1 }] })}
    >
      <LinearGradient colors={[gradients.aurora[0], gradients.aurora[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        {children ?? <Icon name="outgoing-mail" size={18} color="#ffffff" />}
      </LinearGradient>
    </Pressable>
  );
}

export interface ComposerProps {
  value: string;
  onChangeText: (text: string) => void;
  onSend: (text: string, image: PickedImage | null) => void;
  otherName: string;
}

/** Message composer: glass pill, "Write something kind…", photo button, round Aurora send (≤ 4000 chars). */
export function Composer({ value, onChangeText, onSend, otherName }: ComposerProps) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const [image, setImage] = useState<PickedImage | null>(null);

  const length = value.trim().length;
  const over = length > DM_BODY_MAX;
  const canSend = (length > 0 || !!image) && !over;
  const look = useComposerLook(over);

  const submit = () => {
    if (!canSend) return;
    onSend(value, image);
    setImage(null);
  };

  return (
    <View style={{ paddingTop: spacing.sm, paddingBottom: Math.max(insets.bottom, spacing.md), paddingHorizontal: gutter, gap: spacing.xs }}>
      {image ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Image source={image.uri} style={{ width: 56, height: 56, borderRadius: radius.md }} contentFit="cover" />
          <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
            {t("mobile.messages.photoAttached", "Photo attached")}
          </AppText>
          <Pressable
            onPress={() => setImage(null)}
            accessibilityRole="button"
            accessibilityLabel={t("mobile.messages.removePhoto", "Remove photo")}
            style={{ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}
          >
            <Icon name="close" size={20} color={colors.textMuted} />
          </Pressable>
        </View>
      ) : null}
      <View style={[look, { flexDirection: "row", alignItems: "flex-end", minHeight: 54, paddingLeft: spacing.lg, paddingRight: 7, paddingVertical: 7, gap: spacing.xs }]}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={t("mobile.messages.composerKind", "Write something kind...")}
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={t("mobile.messages.messageA11y", "Message {name}", { name: otherName })}
          multiline
          // Web textareas start two rows tall; one row grows as you type.
          numberOfLines={Platform.OS === "web" ? 1 : undefined}
          maxLength={DM_BODY_MAX + 200}
          style={{ flex: 1, minWidth: 0, color: colors.text, fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, paddingTop: 9, paddingBottom: 9, maxHeight: 130 }}
        />
        <Pressable
          onPress={() => {
            void pickImage([1, 1]).then((p) => {
              if (p) setImage(p);
            });
          }}
          accessibilityRole="button"
          accessibilityLabel={image ? t("mobile.messages.changePhoto", "Change photo") : t("mobile.messages.addPhoto", "Add a photo")}
          hitSlop={hitSlopFor(38)}
          style={({ pressed }) => ({ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
        >
          <Icon name="photo-camera" size={20} color={colors.textMuted} />
        </Pressable>
        <SendButton onPress={submit} disabled={!canSend} label={t("mobile.messages.send", "Send message")} />
      </View>
      {length >= COUNTER_FROM ? (
        <AppText variant="caption" align="right" style={{ color: over ? colors.danger : colors.textSubtle, fontWeight: over ? "700" : "400" }} accessibilityLiveRegion="polite">
          {over
            ? t.plural("mobile.messages.charsOver", length - DM_BODY_MAX, { one: "{count} character over the limit — trim it a little.", other: "{count} characters over the limit — trim it a little." })
            : t.plural("mobile.messages.charsLeft", DM_BODY_MAX - length, { one: "{count} character left", other: "{count} characters left" })}
        </AppText>
      ) : null}
    </View>
  );
}
