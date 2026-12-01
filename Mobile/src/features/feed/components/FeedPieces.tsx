import { Pressable, View } from "react-native";
import { useTheme } from "@/theme";
import { AppText, Avatar, GlassSurface, Icon, Skeleton } from "@/ui";

/**
 * The collapsed composer (web composer.tsx, collapsed state): avatar plus
 * "Share what's on your mind…". Tapping opens the full compose screen.
 */
export function ComposePrompt({
  name,
  avatarUrl,
  onPress,
}: {
  name: string;
  avatarUrl: string | null;
  onPress: () => void;
}) {
  const { colors, spacing } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Write a post" onPress={onPress}>
      {({ pressed }) => (
        <GlassSurface contentStyle={{ flexDirection: "row", alignItems: "center", gap: spacing.md, opacity: pressed ? 0.85 : 1 }}>
          <Avatar name={name} uri={avatarUrl} size={40} />
          <AppText tone="muted" style={{ flex: 1 }}>
            Share what's on your mind…
          </AppText>
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              backgroundColor: colors.brandTint,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon name="image" size={19} color={colors.brand} />
          </View>
        </GlassSurface>
      )}
    </Pressable>
  );
}

/** A card-shaped placeholder while the feed loads (web FeedSkeleton). */
export function PostSkeleton() {
  const { spacing } = useTheme();
  return (
    <GlassSurface contentStyle={{ gap: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <Skeleton width={42} height={42} rounded={21} />
        <View style={{ flex: 1, gap: 6 }}>
          <Skeleton width="45%" height={13} />
          <Skeleton width="25%" height={10} />
        </View>
      </View>
      <Skeleton height={12} />
      <Skeleton height={12} />
      <Skeleton width="70%" height={12} />
    </GlassSurface>
  );
}

/** A calm greeting above the feed, by time of day. It scrolls under the blurred header. */
export function Greeting({ name }: { name: string }) {
  const h = new Date().getHours();
  const part = h < 5 ? "Still up" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  const first = name.trim().split(/\s+/)[0] ?? name;
  return (
    <View style={{ gap: 2, paddingHorizontal: 4 }}>
      <AppText variant="title">{`${part}, ${first}`}</AppText>
      <AppText tone="muted">Take your time. Read, share, or just be here.</AppText>
    </View>
  );
}
