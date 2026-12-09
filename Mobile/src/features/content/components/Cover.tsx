import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, View, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { useT } from "@/lib/i18n";
import { mediaThumbUrl, mediaUrl } from "@/lib/utils/media";
import { useTheme, type AreaPalette } from "@/theme";
import { AppText, ArtCover, Chip, Emoji, Icon, IconButton, SelectField, fallbackArt, usePageGutter } from "@/ui";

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
  /**
   * Seed for a bundled scene photo (`fallbackArt`) shown when there is no
   * picture, so cards look like the design's photo cards. Omit to keep the
   * gradient + icon art.
   */
  fallback?: string | number | null;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function Cover({ uri, emoji, palette, aspectRatio = 16 / 9, size, rounded, alt, thumb, cornerEmoji, fallback, children, style }: CoverProps) {
  const { radius } = useTheme();
  const useThumb = thumb ?? size !== undefined;
  // Remember which URL failed so a new `uri` gets a fresh try at its thumbnail.
  const [failed, setFailed] = useState<string | null>(null);
  const full = mediaUrl(uri);
  const small = useThumb && failed !== uri ? mediaThumbUrl(uri) : undefined;
  const src = small ?? full;

  if (!src && fallback != null) {
    return (
      <View style={[{ overflow: "hidden", borderRadius: rounded ?? radius.lg }, size ? { width: size, height: size } : { width: "100%", aspectRatio: aspectRatio ?? undefined }, style]}>
        <Image source={fallbackArt(fallback)} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" cachePolicy="memory-disk" accessibilityIgnoresInvertColors />
        {children}
      </View>
    );
  }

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

/** "Explore by category" button that opens the list of categories. `value` is the category slug ("" = all). */
export function CategoryFilter({ options, value, onChange }: { options: CategoryOption[]; value: string; onChange: (slug: string) => void }) {
  const { colors, spacing, radius, motion } = useTheme();
  const t = useT();
  if (!options.length) return null;
  const chosen = options.find((c) => c.slug === value);
  const label = t("mobile.content.exploreByCategory", "Explore by category");
  return (
    <SelectField
      label={label}
      value={value}
      options={options.map((c) => ({ value: c.slug, label: c.count ? `${c.name} (${t.number(c.count)})` : c.name, emoji: c.emoji }))}
      onChange={onChange}
      onClear={() => onChange("")}
      clearLabel={t("mobile.content.allCategories", "All categories")}
      trigger={(open) => (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
          <Pressable
            onPress={open}
            accessibilityRole="button"
            accessibilityLabel={chosen ? t("mobile.content.categoryChosenA11y", "Category: {name}. Change", { name: chosen.name }) : label}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.sm,
              maxWidth: "100%",
              minHeight: 44,
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.xs,
              borderRadius: radius.pill,
              borderWidth: 1,
              borderColor: colors.borderStrong,
              backgroundColor: colors.surface,
              transform: [{ scale: pressed ? motion.pressScale.pill : 1 }],
            })}
          >
            {chosen?.emoji ? <Emoji size={18}>{chosen.emoji}</Emoji> : <Icon name="tune" size={18} color={colors.text} />}
            <AppText variant="label" style={{ flexShrink: 1 }}>
              {chosen?.name ?? label}
            </AppText>
            <Icon name="expand-more" size={20} color={colors.textMuted} />
          </Pressable>
          {chosen ? <IconButton icon="close" label={t("mobile.content.clearCategory", "Show all categories")} onPress={() => onChange("")} /> : null}
        </View>
      )}
    />
  );
}

/**
 * The designs' filter row: "All" / "For you" then one glass chip per
 * category (Aurora when chosen), scrolling sideways to the screen edge.
 * `value` is the category slug ("" = all).
 */
export function CategoryChips({ options, value, onChange, allLabel, accessibilityLabel }: { options: CategoryOption[]; value: string; onChange: (slug: string) => void; allLabel?: string; accessibilityLabel?: string }) {
  const { spacing } = useTheme();
  const gutter = usePageGutter();
  const t = useT();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={accessibilityLabel ?? t("mobile.content.categories", "Categories")}
      style={{ marginHorizontal: -gutter, flexGrow: 0 }}
      contentContainerStyle={{ paddingHorizontal: gutter, gap: spacing.sm, alignItems: "center" }}
    >
      <Chip label={allLabel ?? t("mobile.content.all", "All")} active={!value} onPress={() => onChange("")} />
      {options.map((c) => (
        <Chip key={c.slug} label={c.name} active={value === c.slug} onPress={() => onChange(value === c.slug ? "" : c.slug)} />
      ))}
    </ScrollView>
  );
}
