import { memo } from "react";
import { Pressable, View } from "react-native";
import { timeAgo } from "@/lib/utils/time-ago";
import { useTheme } from "@/theme";
import { AppText, Avatar, GlassSurface, Icon, IconButton, Pill, type GlassVariant } from "@/ui";
import type { Feed } from "@/types/api-types";
import { PostMedia } from "./PostMedia";
import { ReactionButton } from "./ReactionButton";
import { RichText } from "./RichText";

export interface PostCardHandlers {
  onReact: (post: Feed.FeedPost, type: Feed.FeedReactionType) => void;
  onSave: (post: Feed.FeedPost) => void;
  onMenu: (post: Feed.FeedPost) => void;
  /** Tap on the post (or "Read more"): bring it into focus. */
  onOpen?: (post: Feed.FeedPost) => void;
  /** The comment button: focus the post and start a reply. */
  onComments?: (post: Feed.FeedPost) => void;
}

/** Long posts are clamped (web: over 500 chars or 10 lines) with a "Read more". */
const CLAMP_LINES = 8;
function isLong(body: string) {
  return body.length > 420 || body.split("\n").length > CLAMP_LINES;
}

/**
 * One post, on faux glass. Anatomy follows the web's post-card.tsx:
 * header (avatar · name · You/Featured pills · "2h · Country" · ⋯),
 * rich body, media, then the action row (reaction · comments · save).
 *
 * ANONYMITY IS ENFORCED HERE. The API still sends the real author on
 * anonymous posts (docs gap), so when `isAnonymous` is true the card shows
 * "Anonymous member", a "?" avatar, and never the name or photo.
 */
export const PostCard = memo(function PostCard({
  post,
  onReact,
  onComments,
  onSave,
  onMenu,
  onOpen,
  focused,
  elevated,
  variant,
}: {
  post: Feed.FeedPost;
  /** In focus mode: full text, nothing to open. */
  focused?: boolean;
  elevated?: boolean;
  /** card in the feed; solid for the copy that flies into focus (nothing ghosts through it). */
  variant?: GlassVariant;
} & PostCardHandlers) {
  const { colors, spacing } = useTheme();
  const name = post.isAnonymous ? "Anonymous member" : post.authorName;
  const long = !focused && isLong(post.body);
  const meta = [timeAgo(post.createdAt), post.countryName].filter(Boolean).join(" · ");

  return (
    <GlassSurface variant={variant} elevated={elevated} contentStyle={{ gap: spacing.md }}>
      {/* Header + body: tapping brings the post into focus */}
      <Pressable
        accessibilityRole={onOpen && !focused ? "button" : undefined}
        accessibilityHint={onOpen && !focused ? "Opens the post and its comments" : undefined}
        disabled={!onOpen || focused}
        onPress={() => onOpen?.(post)}
        style={{ gap: spacing.md }}
      >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <Avatar name={name} uri={post.authorAvatar} anonymous={post.isAnonymous} size={42} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <AppText variant="label" style={{ fontSize: 15 }} numberOfLines={1}>
              {name}
            </AppText>
            {post.isOwn ? <Pill label="You" /> : null}
            {post.isFeatured ? <Pill label="Featured" tone="warning" /> : null}
          </View>
          <AppText variant="caption" tone="subtle">
            {meta}
          </AppText>
        </View>
        <IconButton icon="more" label="Post options" size={20} color={colors.textMuted} onPress={() => onMenu(post)} />
      </View>

      {/* Body */}
      {post.body ? (
        <View style={{ gap: spacing.xs }}>
          <RichText
            text={post.body}
            variant="body"
            style={{ lineHeight: 24 }}
            numberOfLines={long ? CLAMP_LINES : undefined}
          />
          {long ? (
            <AppText variant="label" tone="brand" style={{ fontSize: 13.5 }}>
              Read more
            </AppText>
          ) : null}
        </View>
      ) : null}
      </Pressable>

      <PostMedia images={post.images} video={post.video} />

      {/* Actions */}
      <View style={{ flexDirection: "row", alignItems: "center", marginHorizontal: -spacing.sm, marginBottom: -spacing.xs }}>
        <ReactionButton myReaction={post.myReaction} count={post.likeCount} onReact={(type) => onReact(post, type)} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={post.commentCount ? `${post.commentCount} comments` : "Comment"}
          disabled={!onComments}
          onPress={() => onComments?.(post)}
          hitSlop={4}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            minHeight: 40,
            paddingHorizontal: 12,
            borderRadius: 10,
            backgroundColor: pressed ? colors.surfaceHover : "transparent",
          })}
        >
          <Icon name="comment" size={20} color={colors.textMuted} />
          {post.commentCount > 0 ? (
            <AppText numeric variant="caption" tone="muted" style={{ fontWeight: "600" }}>
              {String(post.commentCount)}
            </AppText>
          ) : null}
        </Pressable>
        <View style={{ flex: 1 }} />
        <IconButton
          icon={post.saved ? "bookmarkFill" : "bookmark"}
          label={post.saved ? "Saved. Tap to remove." : "Save"}
          size={20}
          color={post.saved ? colors.brand : colors.textMuted}
          onPress={() => onSave(post)}
        />
      </View>
    </GlassSurface>
  );
});
