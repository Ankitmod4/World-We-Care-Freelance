import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { pickImage, type PickedImage } from "@/features/media";
import { useT } from "@/lib/i18n";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Icon, usePageGutter } from "@/ui";
import { DM_BODY_MAX } from "../api";

/** Show the counter once you're this close to the limit. */
const COUNTER_FROM = DM_BODY_MAX - 500;

export interface ComposerProps {
  value: string;
  onChangeText: (text: string) => void;
  onSend: (text: string, image: PickedImage | null) => void;
  otherName: string;
}

/** Message composer: one photo, multiline text (≤ 4000 chars), gradient send button. */
export function Composer({ value, onChangeText, onSend, otherName }: ComposerProps) {
  const { colors, spacing, radius, typography } = useTheme();
  const t = useT();
  const a = useArea("messages");
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const [image, setImage] = useState<PickedImage | null>(null);

  const length = value.trim().length;
  const over = length > DM_BODY_MAX;
  const canSend = (length > 0 || !!image) && !over;

  const submit = () => {
    if (!canSend) return;
    onSend(value, image);
    setImage(null);
  };

  return (
    <View
      style={{
        borderTopWidth: 1,
        borderTopColor: colors.border,
        backgroundColor: colors.ground,
        paddingTop: spacing.sm,
        paddingBottom: Math.max(insets.bottom, spacing.sm),
        paddingHorizontal: gutter,
        gap: spacing.xs,
      }}
    >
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
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: spacing.sm }}>
        <Pressable
          onPress={() => {
            void pickImage([1, 1]).then((p) => {
              if (p) setImage(p);
            });
          }}
          accessibilityRole="button"
          accessibilityLabel={image ? t("mobile.messages.changePhoto", "Change photo") : t("mobile.messages.addPhoto", "Add a photo")}
          style={({ pressed }) => ({
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: alpha(a.color, pressed ? "33" : "1F"),
          })}
        >
          <Icon name="photo-camera" size={20} color={a.text} />
        </Pressable>
        <View
          style={{
            flex: 1,
            minHeight: 44,
            maxHeight: 140,
            justifyContent: "center",
            borderRadius: radius.xl,
            borderWidth: 1,
            borderColor: over ? colors.danger : colors.border,
            backgroundColor: colors.surface,
            paddingHorizontal: spacing.md,
          }}
        >
          <TextInput
            value={value}
            onChangeText={onChangeText}
            placeholder={t("mobile.messages.composerPlaceholder", "Message {name}…", { name: otherName })}
            placeholderTextColor={colors.textSubtle}
            accessibilityLabel={t("mobile.messages.messageA11y", "Message {name}", { name: otherName })}
            multiline
            maxLength={DM_BODY_MAX + 200}
            style={[typography.body, { color: colors.text, paddingVertical: spacing.sm, maxHeight: 130 }]}
          />
        </View>
        <Pressable
          onPress={submit}
          disabled={!canSend}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.messages.send", "Send message")}
          accessibilityState={{ disabled: !canSend }}
          style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, overflow: "hidden", opacity: canSend ? 1 : 0.55, transform: [{ scale: pressed ? 0.94 : 1 }] })}
        >
          <LinearGradient colors={[a.strong, a.deep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            <Icon name="send" size={20} color={colors.onHero} />
          </LinearGradient>
        </Pressable>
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
