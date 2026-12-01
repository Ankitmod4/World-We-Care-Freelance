import { memo, useRef, useState, type ComponentRef } from "react";
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/theme";
import { AppText, GlassBar, Icon } from "@/ui";
import type { Feed } from "@/types/api-types";
import { REACTIONS, reactionMeta } from "../reactions";

export interface ReactionButtonProps {
  myReaction: Feed.FeedReactionType | null;
  count: number;
  onReact: (type: Feed.FeedReactionType) => void;
  /** Smaller variant for comment rows. */
  small?: boolean;
  disabled?: boolean;
}

/**
 * The web's reaction button (reaction-button.tsx), for touch:
 * - Tap: toggles your current reaction, or adds 👍 if you have none.
 * - Hold 350ms: opens the picker (a glass pill above the button) with a light haptic.
 * Shows one total count (the API has no per-type counts), hidden at zero.
 */
export const ReactionButton = memo(function ReactionButton({
  myReaction,
  count,
  onReact,
  small,
  disabled,
}: ReactionButtonProps) {
  const { colors, glass, motion, radius, shadow } = useTheme();
  const { width: screenW } = useWindowDimensions();
  const anchor = useRef<ComponentRef<typeof View>>(null);
  const [picker, setPicker] = useState<{ x: number; y: number } | null>(null);
  const current = reactionMeta(myReaction);
  const tint = myReaction ? colors.brand : colors.textMuted;

  const openPicker = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    anchor.current?.measureInWindow((x, y) => setPicker({ x, y }));
  };

  const choose = (type: Feed.FeedReactionType) => {
    setPicker(null);
    void Haptics.selectionAsync().catch(() => {});
    onReact(type);
  };

  const PICKER_W = 6 * 44 + 12;
  const left = picker ? Math.min(Math.max(12, picker.x - 8), screenW - PICKER_W - 12) : 0;

  return (
    <>
      <Pressable
        ref={anchor}
        accessibilityRole="button"
        accessibilityLabel={current ? `${current.label}. Double tap to remove. Long press for more reactions.` : "React. Long press for more reactions."}
        accessibilityState={{ selected: !!myReaction, disabled: !!disabled }}
        accessibilityActions={[{ name: "longpress", label: "Choose a reaction" }]}
        onAccessibilityAction={(e) => e.nativeEvent.actionName === "longpress" && openPicker()}
        disabled={disabled}
        delayLongPress={motion.longPressMs}
        onPress={() => onReact(myReaction ?? "LIKE")}
        onLongPress={openPicker}
        hitSlop={4}
        style={({ pressed }) => [
          styles.btn,
          { minHeight: small ? 30 : 40, paddingHorizontal: small ? 8 : 12, borderRadius: radius.sm },
          pressed ? { backgroundColor: glass.pressed } : null,
        ]}
      >
        {current ? (
          <AppText style={{ fontSize: small ? 14 : 17, lineHeight: small ? 18 : 22 }}>{current.emoji}</AppText>
        ) : (
          <Icon name="heart" size={small ? 16 : 20} color={tint} />
        )}
        {count > 0 ? (
          <AppText numeric variant="caption" style={{ color: tint, fontWeight: "600" }}>
            {String(count)}
          </AppText>
        ) : null}
      </Pressable>

      <Modal transparent visible={!!picker} animationType="fade" onRequestClose={() => setPicker(null)} statusBarTranslucent>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setPicker(null)} accessibilityLabel="Close reactions" />
        {picker ? (
          <View
            style={{
              position: "absolute",
              left,
              top: Math.max(24, picker.y - 62),
              borderRadius: radius.pill,
              overflow: "hidden",
              boxShadow: shadow.elevated,
            }}
          >
            <GlassBar style={{ flexDirection: "row", padding: 6, gap: 0 }}>
              {REACTIONS.map((r) => {
                const selected = r.type === myReaction;
                return (
                  <Pressable
                    key={r.type}
                    accessibilityRole="button"
                    accessibilityLabel={r.label}
                    accessibilityState={{ selected }}
                    onPress={() => choose(r.type)}
                    style={({ pressed }) => ({
                      width: 44,
                      height: 44,
                      borderRadius: 22,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: selected ? colors.brandSoft : "transparent",
                      transform: [{ scale: pressed ? 1.25 : 1 }],
                    })}
                  >
                    <AppText style={{ fontSize: 24, lineHeight: 30 }}>{r.emoji}</AppText>
                  </Pressable>
                );
              })}
            </GlassBar>
          </View>
        ) : null}
      </Modal>
    </>
  );
});

const styles = StyleSheet.create({
  btn: { flexDirection: "row", alignItems: "center", gap: 6 },
});
