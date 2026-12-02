/** Horizontal photo gallery for petition and campaign detail pages. Tap opens the full photo. */
import { useState } from "react";
import { Pressable, ScrollView } from "react-native";
import { Image } from "expo-image";
import * as WebBrowser from "expo-web-browser";
import { useT } from "@/lib/i18n";
import { mediaThumbUrl, mediaUrl } from "@/lib/utils/media";
import { useTheme } from "@/theme";

export interface PhotoStripProps {
  photos: readonly { url: string; alt?: string | null }[];
  /** Bleed to the screen edge by this gutter. */
  gutter: number;
}

/** The small `-thumb` image, falling back to the full one when it is missing. */
function StripPhoto({ url }: { url: string }) {
  const { colors, radius } = useTheme();
  const [failed, setFailed] = useState(false);
  const thumb = mediaThumbUrl(url);
  const full = mediaUrl(url);
  const src = failed ? full : thumb;
  return (
    <Image
      source={src}
      style={{ width: 220, aspectRatio: 4 / 3, borderRadius: radius.lg, backgroundColor: colors.surfaceMuted }}
      contentFit="cover"
      cachePolicy="memory-disk"
      onError={!failed && thumb !== full ? () => setFailed(true) : undefined}
    />
  );
}

export function PhotoStrip({ photos, gutter }: PhotoStripProps) {
  const { spacing } = useTheme();
  const t = useT();
  const items = photos.filter((p) => !!mediaUrl(p.url));
  if (!items.length) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -gutter }}
      contentContainerStyle={{ gap: spacing.md, paddingHorizontal: gutter }}
    >
      {items.map((p, i) => {
        const src = mediaUrl(p.url);
        return (
          <Pressable
            key={`${p.url}-${i}`}
            onPress={() => src && void WebBrowser.openBrowserAsync(src)}
            accessibilityRole="imagebutton"
            accessibilityLabel={
              p.alt
                ? t("mobile.content.photoAltFullSizeA11y", "Photo: {alt}. Open full size", { alt: p.alt })
                : t("mobile.content.photoOfFullSizeA11y", "Photo {n} of {total}. Open full size", { n: i + 1, total: items.length })
            }
            style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] })}
          >
            <StripPhoto url={p.url} />
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
