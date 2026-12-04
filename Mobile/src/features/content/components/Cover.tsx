import { useState, type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { useT } from "@/lib/i18n";
import { mediaThumbUrl, mediaUrl } from "@/lib/utils/media";
import { useTheme, type AreaPalette } from "@/theme";
import { ArtCover, Chip } from "@/ui";

export interface CoverProps {
  uri: string | null | undefined;
  /** Shown on gradient art when there is no photo (Design.md §7 "missing photo"). */
  emoji: string;
  palette: Pick<AreaPalette, "color" | "deep">;
  /** `null` = no fixed shape: the children decide the height. */
  aspectRatio?: number | null;
  /** Fixed size thumbnail instead of full width. */
  size?: number;
  rounded?: number;
  alt?: string | null;
  /**
   * Load the small `-thumb` variant (cards, rails, grids), falling back to the
   * full image if it is missing. Defaults to true for fixed-size thumbnails;
   * detail heroes keep the full image.
   */
  thumb?: boolean;
  /** Art only: icon in the corner, clear of an overlay in the middle (e.g. a play button). */
  cornerEmoji?: boolean;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function Cover({ uri, emoji, palette, aspectRatio = 16 / 9, size, rounded, alt, thumb, cornerEmoji, children, style }: CoverProps) {
  const { radius } = useTheme();
  const useThumb = thumb ?? size !== undefined;
  // Remember which URL failed so a new `uri` gets a fresh try at its thumbnail.
  const [failed, setFailed] = useState<string | null>(null);
  const full = mediaUrl(uri);
  const small = useThumb && failed !== uri ? mediaThumbUrl(uri) : undefined;
  const src = small ?? full;

  if (!src) {
    return (
      <ArtCover emoji={emoji} gradient={[palette.color, palette.deep]} aspectRatio={aspectRatio} size={size} rounded={rounded ?? radius.lg} cornerEmoji={cornerEmoji} style={style}>
        {children}
      </ArtCover>
    );
  }

  const box: StyleProp<ViewStyle> = [
    { overflow: "hidden", borderRadius: rounded ?? radius.lg },
    size ? { width: size, height: size } : { width: "100%", aspectRatio: aspectRatio ?? undefined },
    style,
  ];
  return (
    <View style={box}>
      <Image
        source={src}
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
        contentFit="cover"
        cachePolicy="memory-disk"
        accessibilityLabel={alt ?? undefined}
        transition={150}
        onError={small && small !== full ? () => setFailed(uri ?? null) : undefined}
      />
      {children}
    </View>
  );
}

export interface CategoryOption {
  slug: string;
  name: string;
  emoji?: string | null;
  count?: number;
}

/** "All + categories" chip row, wrapping onto new lines (Design.md §6). `value` is the category slug ("" = all). */
export function CategoryChips({ options, value, onChange, palette }: { options: CategoryOption[]; value: string; onChange: (slug: string) => void; palette: { color: string; strong: string; text: string } }) {
  const { spacing } = useTheme();
  const t = useT();
  if (!options.length) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, paddingVertical: spacing.xxs }}>
      <Chip label={t("mobile.content.all", "All")} active={!value} onPress={() => onChange("")} color={palette.color} activeColor={palette.strong} textColor={palette.text} />
      {options.map((c) => (
        <Chip
          key={c.slug}
          label={c.name}
          emoji={c.emoji ?? undefined}
          count={c.count ? c.count : undefined}
          active={value === c.slug}
          onPress={() => onChange(value === c.slug ? "" : c.slug)}
          color={palette.color}
          activeColor={palette.strong}
          textColor={palette.text}
        />
      ))}
    </View>
  );
}
