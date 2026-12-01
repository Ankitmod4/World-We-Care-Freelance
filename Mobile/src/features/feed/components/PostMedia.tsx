import { memo, useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { mediaUrl } from "@/lib/utils/media";
import { useTheme } from "@/theme";
import { AppText, Icon, IconButton } from "@/ui";
import type { Feed } from "@/types/api-types";

/**
 * A post's media, laid out like the web card (post-card.tsx):
 * - one image: full width, contained (never cropped), up to ~600px tall;
 * - two or more: a 2-column grid, up to 4 tiles, "+N" on the fourth;
 * - a video: its poster with a play badge; tap plays it full screen.
 * Tapping an image opens a swipeable lightbox.
 */
export const PostMedia = memo(function PostMedia({
  images,
  video,
}: {
  images: Feed.FeedImage[];
  video: Feed.FeedAttachedVideo | null;
}) {
  const { colors, radius } = useTheme();
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);

  if (video) {
    const ratio = video.width && video.height ? video.width / video.height : 16 / 9;
    return (
      <>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Play video"
          onPress={() => setPlaying(true)}
          style={{ borderRadius: radius.sm + 2, overflow: "hidden", backgroundColor: colors.scrimStrong }}
        >
          <Image
            source={mediaUrl(video.posterUrl)}
            style={{ width: "100%", aspectRatio: Math.max(0.8, Math.min(ratio, 1.9)) }}
            contentFit="cover"
            transition={150}
          />
          <View style={[StyleSheet.absoluteFill, styles.center]}>
            <View style={styles.playBadge}>
              <Icon name="play" size={26} color="#ffffff" />
            </View>
          </View>
          {video.durationSec ? (
            <View style={styles.duration}>
              <AppText style={{ color: "#fff", fontSize: 11.5, fontWeight: "600" }}>{formatDuration(video.durationSec)}</AppText>
            </View>
          ) : null}
        </Pressable>
        {playing ? <VideoModal url={video.url} onClose={() => setPlaying(false)} /> : null}
      </>
    );
  }

  if (images.length === 0) return null;

  const tiles = images.slice(0, 4);
  const extra = images.length - tiles.length;

  return (
    <>
      {images.length === 1 ? (
        <Pressable
          accessibilityRole="imagebutton"
          accessibilityLabel={images[0]!.alt ?? "Photo. Opens full screen."}
          onPress={() => setLightbox(0)}
          style={{ borderRadius: radius.sm + 2, overflow: "hidden", backgroundColor: colors.surfaceMuted }}
        >
          <SingleImage url={images[0]!.url} />
        </Pressable>
      ) : (
        <View style={styles.grid}>
          {tiles.map((img, i) => (
            <Pressable
              key={img.url}
              accessibilityRole="imagebutton"
              accessibilityLabel={img.alt ?? `Photo ${i + 1} of ${images.length}`}
              onPress={() => setLightbox(i)}
              style={{
                width: tiles.length === 3 && i === 0 ? "100%" : "48.9%",
                height: 160,
                borderRadius: radius.sm + 2,
                overflow: "hidden",
                backgroundColor: colors.surfaceMuted,
              }}
            >
              <Image source={mediaUrl(img.url)} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={150} />
              {i === 3 && extra > 0 ? (
                <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: "rgba(0,0,0,0.5)" }]}>
                  <AppText style={{ color: "#fff", fontSize: 20, fontWeight: "600" }}>{`+${extra}`}</AppText>
                </View>
              ) : null}
            </Pressable>
          ))}
        </View>
      )}
      {lightbox !== null ? <Lightbox images={images} start={lightbox} onClose={() => setLightbox(null)} /> : null}
    </>
  );
});

/**
 * One image at its real aspect ratio (known once loaded), contained so it is
 * never cropped. Clamped between 3:4 portrait and 1.9:1 landscape so a very
 * tall photo can't take over the whole feed.
 */
function SingleImage({ url }: { url: string }) {
  const [ratio, setRatio] = useState(4 / 3);
  return (
    <Image
      source={mediaUrl(url)}
      style={{ width: "100%", aspectRatio: ratio }}
      contentFit="contain"
      transition={150}
      onLoad={(e) => {
        const { width, height } = e.source;
        if (width && height) setRatio(Math.max(0.75, Math.min(width / height, 1.9)));
      }}
    />
  );
}

function formatDuration(sec: number): string {
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function Lightbox({ images, start, onClose }: { images: Feed.FeedImage[]; start: number; onClose: () => void }) {
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(start);

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: colors.scrimStrong }}>
        <FlatList
          data={images}
          horizontal
          pagingEnabled
          initialScrollIndex={start}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          keyExtractor={(i) => i.url}
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
          renderItem={({ item }) => (
            <Image
              source={mediaUrl(item.url)}
              style={{ width, height }}
              contentFit="contain"
              accessibilityLabel={item.alt ?? undefined}
            />
          )}
        />
        <View style={[styles.lightboxTop, { top: insets.top + 8 }]}>
          {images.length > 1 ? (
            <AppText style={{ color: "#fff", fontWeight: "600" }}>{`${index + 1} / ${images.length}`}</AppText>
          ) : (
            <View />
          )}
          <IconButton icon="close" label="Close" color="#ffffff" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

function VideoModal({ url, onClose }: { url: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const player = useVideoPlayer(mediaUrl(url) ?? null, (p) => {
    p.play();
  });
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: "#000", justifyContent: "center" }}>
        <VideoView player={player} style={{ width: "100%", aspectRatio: 16 / 9 }} nativeControls contentFit="contain" />
        <View style={[styles.lightboxTop, { top: insets.top + 8 }]}>
          <View />
          <IconButton icon="close" label="Close video" color="#ffffff" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "space-between" },
  playBadge: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
    paddingLeft: 3,
  },
  duration: {
    position: "absolute",
    right: 8,
    bottom: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  lightboxTop: {
    position: "absolute",
    left: 16,
    right: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
});
