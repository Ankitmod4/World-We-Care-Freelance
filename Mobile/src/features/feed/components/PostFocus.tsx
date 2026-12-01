import { useEffect, useRef, useState, type ComponentRef, type RefObject } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  BackHandler,
  Easing,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { useSession } from "@/features/auth";
import { useMySettings } from "@/features/profile";
import { useChromeStore } from "@/navigation/chrome-store";
import { useTheme, withAlpha } from "@/theme";
import { AppText, Button, ErrorView, GlassBar, IconButton, useGutter } from "@/ui";
import type { Feed } from "@/types/api-types";
import { useComments } from "../hooks/use-comments";
import { CommentComposer, CommentRow } from "./Comments";
import { PostCard, type PostCardHandlers } from "./PostCard";
import { ReportSheet } from "./ReportSheet";

/** Where the card sat in the feed when it was tapped (window coordinates). */
export interface FocusOrigin {
  y: number;
}

const TOP_GAP = 56;

/**
 * TEMPORARY test aid: multiplies every focus animation duration so device
 * screenshots can catch in-between frames. Must be 1 when committed.
 */
const SLOW_MO = 1;

/** Emphasised decelerate: quick to start, long gentle settle — calm, not bouncy. */
const SETTLE = Easing.bezier(0.2, 0, 0, 1);
/** Gentle fade-out. */
const FADE = Easing.bezier(0.4, 0, 0.2, 1);

/**
 * Focus mode: the tapped post lifts out of the feed and comes forward.
 *
 * Choreography — two values, so each phase reads as one clean motion:
 *  - `travel` (0 → 1): the card glides from its slot to the top while the
 *    feed behind it blurs and dims. A small one-off "lift" (scale 1.02)
 *    plays only on the way up.
 *  - `details` (0 → 1): after the card arrives, the comments, the composer
 *    and the ✕ fade in.
 * Closing is a single calm fade of the whole focus view (card, comments,
 * blur) over ~240ms. As it starts, the feed shows the original card in its
 * slot again (onClosing), so the fade reveals it already in place — there
 * is only ever one card on screen, nothing to "land" or duplicate. (A
 * fly-back version was tried; on device it read as two cards.) The keyboard
 * is dismissed first so nothing resizes mid-fade.
 *
 * With Reduce Motion on, it simply appears and disappears.
 */
export function PostFocus({
  post,
  origin,
  composeOnOpen,
  blurTarget,
  handlers,
  onClosing,
  onClosed,
  travel,
}: {
  post: Feed.FeedPost | null;
  origin: FocusOrigin | null;
  composeOnOpen: boolean;
  /**
   * 0 = card in its feed slot, 1 = card at the top. Owned by the feed so the
   * list row can cross-fade against the flying copy on the same clock.
   */
  travel: Animated.Value;
  blurTarget: RefObject<ComponentRef<typeof View> | null>;
  handlers: Omit<PostCardHandlers, "onComments" | "onOpen">;
  /** Closing has started: put the original card back in its slot (under the fading overlay). */
  onClosing: () => void;
  onClosed: () => void;
}) {
  const { colors, spacing, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const setTabBarHidden = useChromeStore((s) => s.setTabBarHidden);
  const details = useRef(new Animated.Value(0)).current;
  /** The whole overlay's opacity: 1 while open, faded to 0 to close. */
  const presence = useRef(new Animated.Value(1)).current;
  const lift = useRef(new Animated.Value(0)).current;
  const list = useRef<FlatList<Feed.FeedComment>>(null);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [closing, setClosing] = useState(false);

  const top = insets.top + TOP_GAP;
  const startOffset = origin ? origin.y - top : 0;
  const d = (ms: number) => (reduceMotion ? 0 : ms * SLOW_MO);

  // Opening.
  useEffect(() => {
    if (!post) return;
    setClosing(false);
    setTabBarHidden(true);
    presence.setValue(1);
    travel.setValue(0);
    details.setValue(0);
    lift.setValue(0);
    Animated.sequence([
      Animated.parallel([
        Animated.timing(travel, { toValue: 1, duration: d(420), easing: SETTLE, useNativeDriver: true }),
        Animated.sequence([
          Animated.timing(lift, { toValue: 1, duration: d(170), easing: SETTLE, useNativeDriver: true }),
          Animated.timing(lift, { toValue: 0, duration: d(250), easing: SETTLE, useNativeDriver: true }),
        ]),
      ]),
      Animated.timing(details, { toValue: 1, duration: d(220), easing: SETTLE, useNativeDriver: true }),
    ]).start(() => {
      if (composeOnOpen) input.current?.focus();
    });
    // Only when a different post opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post?.id]);

  const runClose = () => {
    onClosing();
    setTabBarHidden(false);
    Animated.timing(presence, { toValue: 0, duration: d(240), easing: FADE, useNativeDriver: true }).start(() => {
      // Reset for the next open; the overlay unmounts on onClosed.
      travel.setValue(0);
      details.setValue(0);
      setClosing(false);
      onClosed();
    });
  };

  const close = () => {
    if (closing) return;
    setClosing(true);
    if (Keyboard.isVisible()) {
      // Let the keyboard leave first; otherwise the screen resizes mid-flight.
      const sub = Keyboard.addListener("keyboardDidHide", () => {
        sub.remove();
        runClose();
      });
      Keyboard.dismiss();
    } else {
      runClose();
    }
  };

  useEffect(() => {
    if (!post) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      close();
      return true;
    });
    return () => sub.remove();
  });

  if (!post) return null;

  const cardTranslate = travel.interpolate({ inputRange: [0, 1], outputRange: [startOffset, 0] });
  const cardScale = lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.02] });
  // Take-off and landing are cross-fades on the exact slot: the copy fades in
  // over the first 15% of travel while the feed row fades out (see FeedItem).
  const cardOpacity = travel.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 1] });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: presence }]} pointerEvents={closing ? "none" : "auto"}>
      {/* Backdrop: the feed, blurred and slightly dimmed. Fades with the card's travel. */}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: travel }]}>
        <GlassBar blurTarget={blurTarget} strength="backdrop" style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim, opacity: 0.25 }]} />
      </Animated.View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <FocusBody
          post={post}
          progress={{ cardTranslate, cardScale, cardOpacity, late: details }}
          top={top}
          listRef={list}
          inputRef={input}
          handlers={handlers}
        />
      </KeyboardAvoidingView>

      {/* Close */}
      <Animated.View style={{ position: "absolute", top: insets.top + 6, right: spacing.lg, opacity: details }}>
        <IconButton icon="close" label="Close post" filled onPress={close} color={colors.text} />
      </Animated.View>
    </Animated.View>
  );
}

function FocusBody({
  post,
  progress,
  top,
  listRef,
  inputRef,
  handlers,
}: {
  post: Feed.FeedPost;
  progress: {
    cardTranslate: Animated.AnimatedInterpolation<number>;
    cardScale: Animated.AnimatedInterpolation<number>;
    cardOpacity: Animated.AnimatedInterpolation<number>;
    late: Animated.Value;
  };
  top: number;
  listRef: RefObject<FlatList<Feed.FeedComment> | null>;
  inputRef: RefObject<ComponentRef<typeof TextInput> | null>;
  handlers: Omit<PostCardHandlers, "onComments" | "onOpen">;
}) {
  const { colors, spacing, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  // Same centred column as the feed on tablets; the designed margin on phones.
  const side = useGutter(spacing.lg);
  const me = useSession((s) => s.user);
  const settings = useMySettings();
  const { query, comments, add, remove, react, report } = useComments(post.id, true);
  const [anonymous, setAnonymous] = useState(settings.data?.anonymousByDefault ?? false);
  const [reporting, setReporting] = useState<Feed.FeedComment | null>(null);

  const openMenu = (c: Feed.FeedComment) => {
    if (c.isOwn) {
      Alert.alert("Delete this comment?", "This can't be undone.", [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => remove.mutate(c) },
      ]);
    } else {
      Alert.alert("Comment options", undefined, [
        { text: "Report comment", style: "destructive", onPress: () => setReporting(c) },
        { text: "Cancel", style: "cancel" },
      ]);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        ref={listRef}
        data={query.isPending || query.isError ? [] : comments}
        keyExtractor={(c) => c.id}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: top, paddingHorizontal: side, paddingBottom: spacing.xl, gap: spacing.md }}
        ListHeaderComponent={
          <View style={{ gap: spacing.lg, marginBottom: spacing.xs }}>
            <Animated.View
              style={{
                opacity: progress.cardOpacity,
                transform: [{ translateY: progress.cardTranslate }, { scale: progress.cardScale }],
              }}
            >
              <PostCard post={post} focused elevated variant="solid" {...handlers} />
            </Animated.View>
            <Animated.View style={{ opacity: progress.late }}>
              <AppText variant="eyebrow" tone="muted" style={{ marginLeft: 4 }}>
                {post.commentCount ? `Comments · ${post.commentCount}` : "Comments"}
              </AppText>
            </Animated.View>
          </View>
        }
        renderItem={({ item }) => (
          <Animated.View style={{ opacity: progress.late }}>
            <CommentRow comment={item} onReact={(type) => react.mutate({ comment: item, type })} onMenu={() => openMenu(item)} />
          </Animated.View>
        )}
        ListEmptyComponent={
          <Animated.View style={{ opacity: progress.late }}>
            {query.isPending ? (
              <ActivityIndicator color={colors.brand} style={{ padding: spacing.xl }} />
            ) : query.isError ? (
              <ErrorView error={query.error} onRetry={() => query.refetch()} />
            ) : (
              <AppText tone="muted" align="center" style={{ paddingVertical: spacing.xl }}>
                No comments yet. Be the first to say something kind.
              </AppText>
            )}
          </Animated.View>
        }
        ListFooterComponent={
          query.hasNextPage ? (
            <Button title="Load more" variant="secondary" size="sm" loading={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} />
          ) : undefined
        }
      />

      {/* Composer: no separate bar. The thread fades out into the bottom of the
          screen and the input floats over it as a glass pill, so it belongs to
          the page instead of sitting on a strip of its own. */}
      <Animated.View style={{ opacity: progress.late }}>
        <LinearGradient
          pointerEvents="none"
          colors={[withAlpha(colors.ground, 0), withAlpha(colors.ground, scheme === "dark" ? 0.55 : 0.4)]}
          style={{ position: "absolute", left: 0, right: 0, top: -spacing.xxl, bottom: 0 }}
        />
        <View style={{ paddingHorizontal: side, paddingTop: spacing.xs, paddingBottom: Math.max(insets.bottom, spacing.sm) }}>
          <CommentComposer
            floating
            inputRef={inputRef}
            displayName={me?.displayName ?? "you"}
            anonymous={anonymous}
            onToggleAnonymous={() => setAnonymous((a) => !a)}
            sending={add.isPending}
            onSend={(body, done) =>
              add.mutate(
                { body, isAnonymous: anonymous },
                {
                  onSuccess: () => {
                    done();
                    listRef.current?.scrollToOffset({ offset: 0, animated: true });
                  },
                },
              )
            }
          />
        </View>
      </Animated.View>

      <ReportSheet
        visible={!!reporting}
        title="Report comment"
        onClose={() => setReporting(null)}
        onSubmit={(body) => {
          if (reporting) report.mutate({ commentId: reporting.id, body });
          setReporting(null);
        }}
      />
    </View>
  );
}
