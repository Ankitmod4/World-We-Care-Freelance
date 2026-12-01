import { memo } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import { mediaUrl } from "@/lib/utils/media";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";

export interface AvatarProps {
  name: string;
  /** Site-relative or absolute URL; resolved with mediaUrl. */
  uri?: string | null;
  size?: number;
  /** Anonymous authors get "?" and never a photo, whatever the API sent. */
  anonymous?: boolean;
  /** A ring in the surface colour, for avatars that overlap a cover. */
  ring?: boolean;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? `${parts[0]![0]}${parts[parts.length - 1]![0]}` : (parts[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}

/** Round avatar: photo, or initials in brand-ink on brand-soft (the web's fallback). */
export const Avatar = memo(function Avatar({ name, uri, size = 40, anonymous, ring }: AvatarProps) {
  const { colors } = useTheme();
  const src = anonymous ? undefined : mediaUrl(uri);
  const label = anonymous ? "?" : initials(name);

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.brandSoft,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        borderWidth: ring ? 3 : 0,
        borderColor: colors.surface,
      }}
    >
      {src ? (
        <Image source={src} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={150} />
      ) : (
        <AppText style={{ color: colors.brandInk, fontSize: Math.round(size * 0.36), fontWeight: "600" }}>
          {label}
        </AppText>
      )}
    </View>
  );
});
