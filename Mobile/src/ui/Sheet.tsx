import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";
import { GlassBar } from "./glass/GlassBar";

export interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  /** Let the sheet grow to most of the screen (comment threads). */
  tall?: boolean;
}

/**
 * Bottom sheet on real-blur glass (GlassBar). Used for menus, the report
 * form, comments and the compose options. Shown one at a time, so its blur
 * is affordable (the plan's performance rule).
 *
 * Gentle motion: a 220ms slide with the web's easing; with Reduce Motion it
 * simply appears. Closes on backdrop tap and the Android back button.
 */
export function Sheet({ visible, onClose, title, children, tall }: SheetProps) {
  const { colors, motion, radius, spacing, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) setMounted(true);
    const anim = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: reduceMotion ? 0 : motion.normal,
      easing: Easing.bezier(...motion.easing),
      useNativeDriver: true,
    });
    anim.start(({ finished }) => {
      if (finished && !visible) setMounted(false);
    });
    return () => anim.stop();
  }, [visible, progress, motion, reduceMotion]);

  if (!mounted) return null;

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [400, 0] });

  return (
    <Modal transparent visible statusBarTranslucent navigationBarTranslucent onRequestClose={onClose} animationType="none">
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim, opacity: progress }]}>
        <Pressable accessibilityLabel="Close" style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.bottom}
        pointerEvents="box-none"
      >
        <Animated.View
          style={{
            transform: [{ translateY }],
            maxHeight: tall ? "88%" : "80%",
            minHeight: tall ? "60%" : undefined,
            borderTopLeftRadius: radius.xxl,
            borderTopRightRadius: radius.xxl,
            overflow: "hidden",
          }}
        >
          <GlassBar style={{ paddingBottom: insets.bottom + spacing.md, flexShrink: 1 }}>
            <View style={styles.grabberWrap}>
              <View style={[styles.grabber, { backgroundColor: colors.borderStrong }]} />
            </View>
            {title ? (
              <AppText variant="subheading" style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
                {title}
              </AppText>
            ) : null}
            <View style={{ flexShrink: 1 }}>{children}</View>
          </GlassBar>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  bottom: { flex: 1, justifyContent: "flex-end" },
  grabberWrap: { alignItems: "center", paddingTop: 8, paddingBottom: 10 },
  grabber: { width: 38, height: 4.5, borderRadius: 3 },
});
