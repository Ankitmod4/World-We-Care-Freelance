/**
 * "+ Add a photo" from the Suggest a place / Nominate a hero designs: a glass
 * box with a dashed border. Picks and uploads one photo (member upload); once
 * set it shows the photo with Change / Remove pills.
 */
import { useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { Image } from "expo-image";
import { pickImage, uploadImage } from "@/features/media";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { useTheme } from "@/theme";
import { AppText, toast } from "@/ui";

export interface PhotoDropProps {
  /** "+ Add a photo" */
  label: string;
  value: string | null;
  onChange: (url: string | null) => void;
  aspect?: [number, number];
  /** Box height while empty. */
  height?: number;
}

export function PhotoDrop({ label, value, onChange, aspect = [16, 9], height = 88 }: PhotoDropProps) {
  const { colors, spacing, radius, scheme } = useTheme();
  const t = useT();
  const [busy, setBusy] = useState(false);
  const src = mediaUrl(value);
  const dark = scheme === "dark";

  const choose = async () => {
    try {
      setBusy(true);
      const img = await pickImage(aspect);
      if (!img) return;
      onChange(await uploadImage(img));
    } catch (e) {
      toast(e instanceof Error ? e.message : errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const pill = { paddingHorizontal: spacing.md, paddingVertical: spacing.xs + 1, borderRadius: radius.pill, backgroundColor: "rgba(20,16,40,0.66)" } as const;

  return (
    <Pressable
      onPress={() => void choose()}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={src ? t("mobile.places.changePhotoA11y", "Change the photo") : label.replace(/^\+\s*/, "")}
      accessibilityState={{ busy }}
      style={({ pressed }) => ({
        minHeight: src ? undefined : height,
        aspectRatio: src ? aspect[0] / aspect[1] : undefined,
        maxHeight: 280,
        borderRadius: radius.card,
        overflow: "hidden",
        borderWidth: src ? 0 : 1.5,
        borderStyle: "dashed",
        borderColor: dark ? "rgba(255,255,255,0.16)" : colors.borderStrong,
        backgroundColor: dark ? "rgba(255,255,255,0.045)" : colors.surface,
        alignItems: "center",
        justifyContent: "center",
        padding: spacing.lg,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      {src ? <Image source={src} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
      {busy ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <ActivityIndicator size="small" color={src ? "#ffffff" : colors.textMuted} />
          <AppText style={{ fontSize: 15, color: src ? "#ffffff" : colors.textMuted }}>{t("mobile.places.uploading", "Uploading…")}</AppText>
        </View>
      ) : src ? (
        <View style={{ position: "absolute", top: spacing.md, right: spacing.md, flexDirection: "row", gap: spacing.sm }}>
          <View style={pill}>
            <AppText style={{ fontSize: 13, lineHeight: 17, fontWeight: "600", color: "#ffffff" }}>{t("mobile.places.changePhoto", "Change")}</AppText>
          </View>
          <Pressable onPress={() => onChange(null)} accessibilityRole="button" accessibilityLabel={t("mobile.places.removePhotoA11y", "Remove the photo")} hitSlop={8} style={pill}>
            <AppText style={{ fontSize: 13, lineHeight: 17, fontWeight: "600", color: "#ffffff" }}>{t("mobile.places.removePhoto", "Remove")}</AppText>
          </Pressable>
        </View>
      ) : (
        <AppText align="center" style={{ fontSize: 15.5, lineHeight: 21, color: colors.textMuted }}>
          {label}
        </AppText>
      )}
    </Pressable>
  );
}
