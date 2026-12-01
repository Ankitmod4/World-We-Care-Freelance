import { useState, type ComponentRef, type Ref } from "react";
import { Pressable, TextInput, View } from "react-native";
import { timeAgo } from "@/lib/utils/time-ago";
import { useTheme } from "@/theme";
import { AppText, Avatar, Icon, IconButton, Pill } from "@/ui";
import type { Feed } from "@/types/api-types";
import { ReactionButton } from "./ReactionButton";

export const COMMENT_MAX = 2000;

/** One comment: avatar + a glass bubble, then a small reaction and the ⋯ menu. */
export function CommentRow({
  comment,
  onReact,
  onMenu,
}: {
  comment: Feed.FeedComment;
  onReact: (type: Feed.FeedReactionType) => void;
  onMenu: () => void;
}) {
  const { colors, glass, radius, spacing } = useTheme();
  // Same rule as posts: the API leaks the real author on anonymous comments.
  const name = comment.isAnonymous ? "Anonymous member" : comment.authorName;

  return (
    <View style={{ flexDirection: "row", gap: spacing.sm }}>
      <Avatar name={name} uri={comment.authorAvatar} anonymous={comment.isAnonymous} size={34} />
      <View style={{ flex: 1, gap: 2 }}>
        <View
          style={{
            backgroundColor: glass.strong,
            borderWidth: 1,
            borderColor: glass.edge,
            borderRadius: radius.md,
            borderTopLeftRadius: 6,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
            gap: 2,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <AppText variant="label" style={{ fontSize: 13.5, flexShrink: 1 }} numberOfLines={1}>
              {name}
            </AppText>
            {comment.isOwn ? <Pill label="You" /> : null}
            <AppText variant="caption" tone="subtle">
              {timeAgo(comment.createdAt)}
            </AppText>
          </View>
          <AppText variant="bodySmall">{comment.body}</AppText>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", marginLeft: -4 }}>
          <ReactionButton small myReaction={comment.myReaction} count={comment.likeCount} onReact={onReact} />
          <View style={{ flex: 1 }} />
          <IconButton icon="more" label="Comment options" size={16} color={colors.textSubtle} onPress={onMenu} style={{ height: 32 }} />
        </View>
      </View>
    </View>
  );
}

/**
 * The comment composer: a glass input with send, and the anonymous switch
 * as a quiet "Posting as …" line under it.
 */
export function CommentComposer({
  displayName,
  anonymous,
  onToggleAnonymous,
  sending,
  onSend,
  inputRef,
  floating,
}: {
  /** A rounded glass pill with a soft shadow, floating over the thread. */
  floating?: boolean;
  displayName: string;
  anonymous: boolean;
  onToggleAnonymous: () => void;
  sending: boolean;
  onSend: (body: string, done: () => void) => void;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
}) {
  const { colors, glass, radius, spacing, typography, shadow } = useTheme();
  const [text, setText] = useState("");
  const ready = !!text.trim() && !sending;

  return (
    <View style={{ gap: spacing.xs }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "flex-end",
          gap: spacing.sm,
          padding: spacing.xs + 2,
          paddingLeft: floating ? spacing.lg : spacing.md,
          borderRadius: floating ? 26 : radius.md,
          borderWidth: 1,
          borderColor: glass.edge,
          backgroundColor: floating ? glass.card : glass.strong,
          boxShadow: floating ? shadow.card : undefined,
        }}
      >
        <TextInput
          ref={inputRef}
          value={text}
          onChangeText={(t) => setText(t.slice(0, COMMENT_MAX))}
          placeholder={anonymous ? "Reply anonymously…" : "Say something kind…"}
          placeholderTextColor={colors.textSubtle}
          multiline
          accessibilityLabel="Write a comment"
          style={[typography.bodySmall, { flex: 1, color: colors.text, maxHeight: 120, paddingVertical: 8 }]}
        />
        <IconButton
          icon="send"
          label="Send comment"
          filled={ready}
          color={ready ? colors.brand : colors.textSubtle}
          disabled={!ready}
          onPress={() => onSend(text.trim(), () => setText(""))}
        />
      </View>
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: anonymous }}
        onPress={onToggleAnonymous}
        style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingVertical: 4, paddingLeft: 2 }}
      >
        <Icon name="mask" size={17} color={anonymous ? colors.brandText : colors.textSubtle} />
        <AppText variant="caption" style={{ color: anonymous ? colors.brandText : colors.textMuted, fontWeight: "600" }}>
          {anonymous ? "Posting anonymously · tap to use your name" : `Posting as ${displayName} · tap to go anonymous`}
        </AppText>
      </Pressable>
    </View>
  );
}
