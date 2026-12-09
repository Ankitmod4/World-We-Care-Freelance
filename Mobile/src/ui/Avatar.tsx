import { useState } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import { mediaThumbUrl, mediaUrl } from "@/lib/utils/media";
import { hashString, useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Icon } from "./Icon";

export interface AvatarProps {
  uri?: string | null;
  name?: string | null;
  size?: number;
  /** Coloured ring (e.g. host/author). */
  ringColor?: string;
  /** Anonymous: never show a photo or initials. */
  anonymous?: boolean;
  /** Tint for the initials fallback. */
  color?: string;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase() || "?";
}

/** Avatar discs from the designs: pink, violet, teal, orchid, amber. */
export const AVATAR_GRADIENTS: readonly (readonly [string, string])[] = [
  ["#7c5cff", "#a78bfa"],
  ["#2fbf9f", "#5fe3b0"],
  ["#d06cff", "#f07ad0"],
  ["#e9a64b", "#f3c77a"],
  ["#f06292", "#f8a5b5"],
];

/** The same name always gets the same disc. */
export function avatarGradient(name?: string | null): readonly [string, string] {
  return AVATAR_GRADIENTS[hashString((name ?? "").trim().toLowerCase()) % AVATAR_GRADIENTS.length]!;
}

/** Round avatar: photo → white initials on a gradient disc → anonymous glyph. Decorative for screen readers. */
export function Avatar({ uri, name, size = 40, ringColor, anonymous = false, color }: AvatarProps) {
  const { colors } = useTheme();
  void color;
  const [from, to] = anonymous || !name ? (["#6a5acd", "#8b7cff"] as const) : avatarGradient(name);
  // The small "-thumb" upload first; the full image if it has none (older uploads).
  const [failed, setFailed] = useState<string | null>(null);
  const full = anonymous ? undefined : mediaUrl(uri);
  const thumb = anonymous || failed === uri ? undefined : mediaThumbUrl(uri);
  const src = thumb ?? full;
  const ring = ringColor ? 2 : 0;
  // A lighter rim of the disc's own colour, like the designs.
  const rim = Math.max(1.5, Math.round(size * 0.04));

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size + ring * 2,
        height: size + ring * 2,
        borderRadius: size,
        borderWidth: ring,
        borderColor: ringColor,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {src ? (
        <Image
          source={src}
          style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surfaceMuted }}
          contentFit="cover"
          transition={150}
          cachePolicy="memory-disk"
          onError={thumb && thumb !== full ? () => setFailed(uri ?? null) : undefined}
        />
      ) : (
        <View
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: from,
            backgroundImage: `linear-gradient(135deg, ${from}, ${to})`,
            borderWidth: rim,
            borderColor: `${to}cc`,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {anonymous || !name ? (
            <Icon name="person" size={size * 0.5} color="#ffffff" />
          ) : (
            <AppText style={{ fontSize: size * 0.34, lineHeight: size * 0.44, fontWeight: "600", color: "#ffffff" }}>
              {initials(name)}
            </AppText>
          )}
        </View>
      )}
    </View>
  );
}

export interface AvatarStackProps {
  people: readonly { id: string; name?: string | null; uri?: string | null }[];
  size?: number;
  /** How many avatars to draw before stopping. */
  max?: number;
  /** Spoken summary ("Jane, Carlos and 23 others"); the avatars themselves are decorative. */
  accessibilityLabel?: string;
}

/** Overlapping avatars (Design.md §11): −10 overlap, 2px ring in the page colour. */
export function AvatarStack({ people, size = 28, max = 5, accessibilityLabel }: AvatarStackProps) {
  const { colors } = useTheme();
  const shown = people.slice(0, max);
  return (
    <View accessible={!!accessibilityLabel} accessibilityLabel={accessibilityLabel} style={{ flexDirection: "row", alignItems: "center" }}>
      {shown.map((p, i) => (
        <View key={p.id} style={{ marginLeft: i === 0 ? 0 : -10, zIndex: shown.length - i }}>
          <Avatar uri={p.uri} name={p.name} size={size} ringColor={colors.ground} />
        </View>
      ))}
    </View>
  );
}
