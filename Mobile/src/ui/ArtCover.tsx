import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { mediaUrl } from "@/lib/utils/media";
import { alpha, useArtFill, useTheme } from "@/theme";
import { Emoji } from "./Emoji";

export interface ArtCoverProps {
  /** Photo; when missing, the category art is shown instead. */
  uri?: string | null;
  /** Spoken description of the photo. Art is decorative. */
  alt?: string | null;
  emoji: string;
  /** Light → deep category gradient (e.g. `categoryLook(id).gradient` or [area.color, area.deep]). */
  gradient: readonly [string, string];
  /** Defaults to 16:9. `null` = no fixed shape. Ignored when `size` is set. */
  aspectRatio?: number | null;
  /** Fixed square size (thumbnails). */
  size?: number;
  rounded?: number;
  /** Hero cards: tilt the emoji into the top-right corner, clear of the title. */
  cornerEmoji?: boolean;
  /** Dark bottom scrim for white text over the art / photo (Design.md §4). */
  scrim?: boolean;
  /** Overlays: pills, title, buttons. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

const DOTS = [
  { top: "14%", left: "12%", s: 6 },
  { top: "24%", left: "78%", s: 5 },
  { top: "62%", left: "20%", s: 4 },
  { top: "72%", left: "68%", s: 6 },
  { top: "40%", left: "48%", s: 3 },
] as const;

/**
 * Cover / thumbnail (Design.md §7 "missing photo"): a photo, or a 135°
 * gradient in the category colours with the emoji, 5 soft white dots at 35%
 * and one large faint corner circle. Never a grey box.
 */
export function ArtCover({ uri, alt, emoji, gradient, aspectRatio = 16 / 9, size, rounded, cornerEmoji, scrim, children, style }: ArtCoverProps) {
  const { radius, colors } = useTheme();
  const artFill = useArtFill();
  const src = mediaUrl(uri ?? null);
  const white = colors.onHero;
  const emojiPx = size ? Math.round(size * 0.36) : cornerEmoji ? 40 : 44;

  return (
    <View style={[{ overflow: "hidden", borderRadius: rounded ?? radius.card }, size ? { width: size, height: size } : { width: "100%", aspectRatio: aspectRatio ?? undefined }, style]}>
      {src ? (
        <Image
          source={src}
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={150}
          accessibilityLabel={alt ?? undefined}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <LinearGradient
          colors={artFill(gradient)}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}
        >
          <View
            pointerEvents="none"
            style={{ position: "absolute", width: "70%", aspectRatio: 1, right: "-22%", bottom: "-35%", borderRadius: 9999, backgroundColor: alpha(white, "1F") }}
          />
          {size && size < 64
            ? null
            : DOTS.map((d, i) => (
                <View
                  key={i}
                  pointerEvents="none"
                  style={{ position: "absolute", top: d.top, left: d.left, width: d.s, height: d.s, borderRadius: d.s, backgroundColor: alpha(white, "59") }}
                />
              ))}
          <Emoji
            size={emojiPx}
            color={white}
            style={cornerEmoji ? { position: "absolute", top: "10%", right: "8%", transform: [{ rotate: "12deg" }] } : undefined}
          >
            {emoji}
          </Emoji>
        </LinearGradient>
      )}
      {scrim ? (
        <LinearGradient
          colors={["transparent", colors.scrimStrong]}
          locations={[0.35, 1]}
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
          pointerEvents="none"
        />
      ) : null}
      {children}
    </View>
  );
}
