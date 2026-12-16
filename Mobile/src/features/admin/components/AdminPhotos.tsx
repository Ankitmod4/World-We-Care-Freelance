/**
 * Photos sent with a message, for moderators: small thumbnails, each
 * opening the full picture. A photo-only message has no text, so without
 * these a reported photo looks like an empty message.
 */
import { Linking, Pressable, View } from "react-native";
import { Image } from "expo-image";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { useTheme } from "@/theme";

export function AdminPhotos({ urls, dimmed }: { urls: string[]; dimmed?: boolean }) {
  const t = useT();
  const { colors, spacing, radius } = useTheme();
  if (!urls.length) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, opacity: dimmed ? 0.6 : 1 }}>
      {urls.map((url) => (
        <Pressable
          key={url}
          onPress={() => void Linking.openURL(mediaUrl(url) ?? url)}
          accessibilityRole="imagebutton"
          accessibilityLabel={t("mobile.admin.photos.open", "Open the full photo")}
          style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
        >
          <Image
            source={mediaUrl(url)}
            style={{ width: 88, height: 88, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }}
            contentFit="cover"
            accessibilityLabel={t("mobile.admin.photos.a11y", "Photo in the message")}
          />
        </Pressable>
      ))}
    </View>
  );
}
