/** The original post inside a repost: a small card that opens the post. */
import { memo, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { timeAgo } from "@/lib/utils/time-ago";
import { useTheme } from "@/theme";
import { AppText, Avatar, RichText, SensitiveGate, Skeleton } from "@/ui";
import type { Feed } from "@/types/api-types";
import { feelingOf, splitFeeling } from "../feelings";
import { usePost } from "../hooks/use-feed";
import { splitRepost } from "../repost";

/** The quoted card's frame: a quieter, inset version of the post card. */
export function QuoteFrame({ children, onPress, label }: { children: ReactNode; onPress?: () => void; label?: string }) {
  const { colors, spacing, scheme, motion } = useTheme();
  const dark = scheme === "dark";
  const frame = {
    padding: spacing.md,
    gap: spacing.sm,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: dark ? "rgba(255,255,255,0.1)" : colors.border,
    backgroundColor: dark ? "rgba(255,255,255,0.03)" : colors.surfaceMuted,
  };
  if (!onPress) return <View style={frame}>{children}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={label} style={({ pressed }) => [frame, { transform: [{ scale: pressed ? motion.pressScale.card : 1 }] }]}>
      {children}
    </Pressable>
  );
}

/** Header + text (+ first photo) of a post, for quotes and the Share page. */
export function PostPreview({ post, lines = 4, showPhoto = true }: { post: Feed.FeedPost; lines?: number; showPhoto?: boolean }) {
  const { spacing } = useTheme();
  const t = useT();
  const name = post.isAnonymous ? t("mobile.feed.anonymousMember", "Anonymous member") : post.authorName;
  const { feeling, text: afterFeeling } = splitFeeling(post.body);
  const inner = splitRepost(afterFeeling);
  const text = inner ? inner.text : afterFeeling;
  const word = feelingOf(feeling);
  const meta = [timeAgo(post.createdAt), post.countryName, word ? t("mobile.feed.feelingMeta", "feeling {feeling}", { feeling: t.msg(word.label) }) : null].filter(Boolean).join(" · ");
  const photo = showPhoto ? post.images[0]?.url : undefined;
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm + 2 }}>
        <Avatar uri={post.isAnonymous ? null : post.authorAvatar} name={post.isAnonymous ? null : post.authorName} anonymous={post.isAnonymous} size={30} />
        <View style={{ flex: 1 }}>
          <AppText style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "600" }}>{name}</AppText>
          <AppText variant="caption" tone="muted">
            {meta}
          </AppText>
        </View>
      </View>
      {text ? <RichText text={text} numberOfLines={lines} /> : null}
      {photo ? (
        <SensitiveGate key={post.id} gate={post.contentGate} previewUri={mediaUrl(photo)} rounded={12}>
          <Image source={mediaUrl(photo)} style={{ width: "100%", aspectRatio: 16 / 9, borderRadius: 12 }} contentFit="cover" accessibilityIgnoresInvertColors />
        </SensitiveGate>
      ) : null}
    </>
  );
}

export const QuotedPost = memo(function QuotedPost({ id }: { id: string }) {
  const { spacing } = useTheme();
  const t = useT();
  const q = usePost(id);
  if (q.isPending) {
    return (
      <QuoteFrame>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Skeleton width={30} height={30} rounded={15} />
          <Skeleton width="40%" height={12} />
        </View>
        <Skeleton width="85%" />
      </QuoteFrame>
    );
  }
  if (!q.data) {
    const gone = isApiError(q.error) && q.error.status === 404;
    return (
      <QuoteFrame onPress={gone ? undefined : () => router.push(`/post/${id}`)} label={t("mobile.feed.openOriginalA11y", "Open the original post")}>
        <AppText variant="caption" tone="muted">
          {gone ? t("mobile.feed.originalGone", "The original post isn't available any more.") : t("mobile.feed.originalOpen", "Open the original post")}
        </AppText>
      </QuoteFrame>
    );
  }
  const p = q.data;
  const name = p.isAnonymous ? t("mobile.feed.anonymousMember", "Anonymous member") : p.authorName;
  return (
    <QuoteFrame onPress={() => router.push(`/post/${id}`)} label={t("mobile.feed.openOriginalByA11y", "Original post by {name}. Open it", { name })}>
      <PostPreview post={p} />
    </QuoteFrame>
  );
});
