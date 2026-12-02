import type { ReactNode } from "react";
import { ScrollView, View, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { useTheme, type AreaPalette } from "@/theme";
import { AppText, Chip } from "@/ui";

export interface CoverProps {
  uri: string | null | undefined;
  /** Shown on gradient art when there is no photo (Design.md §7 "missing photo"). */
  emoji: string;
  palette: Pick<AreaPalette, "color" | "deep">;
  aspectRatio?: number;
  /** Fixed size thumbnail instead of full width. */
  size?: number;
  rounded?: number;
  alt?: string | null;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function Cover({ uri, emoji, palette, aspectRatio = 16 / 9, size, rounded, alt, children, style }: CoverProps) {
  const { radius } = useTheme();
  const src = mediaUrl(uri);
  const box: StyleProp<ViewStyle> = [
    { overflow: "hidden", borderRadius: rounded ?? radius.lg },
    size ? { width: size, height: size } : { width: "100%", aspectRatio },
    style,
  ];
  return (
    <View style={box}>
      {src ? (
        <Image source={src} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" cachePolicy="memory-disk" accessibilityLabel={alt ?? undefined} transition={150} />
      ) : (
        <LinearGradient colors={[palette.color, palette.deep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>
          <AppText style={{ fontSize: size ? Math.round(size * 0.36) : 44, lineHeight: size ? Math.round(size * 0.46) : 54 }}>{emoji}</AppText>
        </LinearGradient>
      )}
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

/**
 * Horizontal "All + categories" chip row. `value` is the category slug ("" = all).
 * `emptyLabel` is shown instead of a zero count (e.g. "Nothing yet") when given.
 */
export function CategoryChips({ options, value, onChange, palette, emptyLabel }: { options: CategoryOption[]; value: string; onChange: (slug: string) => void; palette: { color: string; strong: string; text: string }; emptyLabel?: string }) {
  const { spacing } = useTheme();
  const t = useT();
  if (!options.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingVertical: spacing.xxs }}>
      <Chip label={t("mobile.content.all", "All")} active={!value} onPress={() => onChange("")} color={palette.color} activeColor={palette.strong} textColor={palette.text} />
      {options.map((c) => (
        <Chip
          key={c.slug}
          label={`${c.emoji ? `${c.emoji} ` : ""}${c.name}${c.count ? ` · ${c.count}` : c.count === 0 && emptyLabel ? ` · ${emptyLabel}` : ""}`}
          active={value === c.slug}
          onPress={() => onChange(value === c.slug ? "" : c.slug)}
          color={palette.color}
          activeColor={palette.strong}
          textColor={palette.text}
        />
      ))}
    </ScrollView>
  );
}
