/**
 * Post photo grid (1–6) and a full-screen, swipeable viewer.
 * Grid cells use the "-thumb.webp" variant and fall back to the full image.
 */
import { memo, useState } from "react";
import { FlatList, Modal, Pressable, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { useTheme } from "@/theme";
import { AppText, Icon } from "@/ui";
import { thumbUrlFor } from "../post-cache";

export interface PostImage {
  url: string;
  alt?: string | null;
}

/** How many photos go on each row. */
const ROWS: Record<number, number[]> = { 1: [1], 2: [2], 3: [1, 2], 4: [2, 2], 5: [2, 3], 6: [3, 3] };

function Thumb({ image, useThumb }: { image: PostImage; useThumb: boolean }) {
  const { colors } = useTheme();
  const thumb = useThumb ? thumbUrlFor(image.url) : null;
  const [failed, setFailed] = useState(false);
  const src = mediaUrl(thumb && !failed ? thumb : image.url);
  return (
    <Image
      source={src}
      style={{ width: "100%", height: "100%", backgroundColor: colors.surfaceMuted }}
      contentFit="cover"
      transition={150}
      cachePolicy="memory-disk"
      onError={() => setFailed(true)}
      accessibilityIgnoresInvertColors
    />
  );
}

export const PostImageGrid = memo(function PostImageGrid({ images }: { images: PostImage[] }) {
  const { spacing, radius } = useTheme();
  const t = useT();
  const [viewer, setViewer] = useState<number | null>(null);
  const list = images.slice(0, 6);
  const layout = ROWS[list.length] ?? [3, 3];
  if (list.length === 0) return null;

  let index = 0;
  return (
    <View style={{ gap: spacing.xs, borderRadius: radius.lg, overflow: "hidden" }}>
      {layout.map((count, row) => {
        const cells = list.slice(index, index + count).map((img, j) => ({ img, at: index + j }));
        index += count;
        return (
          <View key={row} style={{ flexDirection: "row", gap: spacing.xs }}>
            {cells.map(({ img, at }) => (
              <Pressable
                key={`${img.url}-${at}`}
                onPress={() => setViewer(at)}
                accessibilityRole="imagebutton"
                accessibilityLabel={
                  img.alt
                    ? t("mobile.feed.photoOfAltA11y", "Photo {n} of {total}: {alt}. Open full screen", { n: at + 1, total: list.length, alt: img.alt })
                    : t("mobile.feed.photoOfA11y", "Photo {n} of {total}. Open full screen", { n: at + 1, total: list.length })
                }
                style={({ pressed }) => ({ flex: 1, aspectRatio: count === 1 ? (list.length === 1 ? 4 / 3 : 16 / 9) : 1, opacity: pressed ? 0.85 : 1 })}
              >
                <Thumb image={img} useThumb={list.length > 1} />
              </Pressable>
            ))}
          </View>
        );
      })}
      <ImageViewer images={list} index={viewer} onClose={() => setViewer(null)} />
    </View>
  );
});

/** Full-screen photo viewer; swipe between photos. `index === null` hides it. */
export function ImageViewer({ images, index, onClose }: { images: PostImage[]; index: number | null; onClose: () => void }) {
  const { colors, spacing, radius } = useTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const t = useT();
  const [current, setCurrent] = useState(0);

  return (
    <Modal visible={index !== null} transparent animationType="fade" onRequestClose={onClose} onShow={() => setCurrent(index ?? 0)}>
      <View style={{ flex: 1, backgroundColor: colors.scrim }}>
        <View style={{ flex: 1, backgroundColor: colors.scrim }}>
          {index !== null ? (
            <FlatList
              data={images}
              horizontal
              pagingEnabled
              initialScrollIndex={index}
              getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
              keyExtractor={(img, i) => `${img.url}-${i}`}
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(e) => setCurrent(Math.round(e.nativeEvent.contentOffset.x / width))}
              renderItem={({ item }) => (
                <View style={{ width, height, justifyContent: "center" }}>
                  <Image
                    source={mediaUrl(item.url)}
                    style={{ width, height: height - insets.top - insets.bottom - 120 }}
                    contentFit="contain"
                    accessibilityLabel={item.alt ?? t("mobile.feed.photo", "Photo")}
                    accessibilityIgnoresInvertColors
                  />
                </View>
              )}
            />
          ) : null}
        </View>
        <View
          style={{
            position: "absolute",
            top: insets.top + spacing.sm,
            left: spacing.lg,
            right: spacing.lg,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <View style={{ paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.pill, backgroundColor: colors.glassOnMedia }}>
            <AppText variant="label" style={{ color: colors.onHero }}>
              {images.length > 1 ? `${t.number(current + 1)} / ${t.number(images.length)}` : t("mobile.feed.photo", "Photo")}
            </AppText>
          </View>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t("mobile.feed.closePhoto", "Close photo")}
            hitSlop={8}
            style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.glassOnMedia }}
          >
            <Icon name="close" size={24} color={colors.onHero} />
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
