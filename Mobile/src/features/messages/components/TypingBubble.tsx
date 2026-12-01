import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, View } from "react-native";
import { useT } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import { AppText } from "@/ui";

/** "Ben is typing…" with three softly fading dots (still when Reduce Motion is on). */
export function TypingBubble({ name }: { name: string }) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("messages");
  const [reduce, setReduce] = useState(false);
  const dots = useRef([new Animated.Value(0.3), new Animated.Value(0.3), new Animated.Value(0.3)]).current;

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (reduce) {
      dots.forEach((d) => d.setValue(0.8));
      return;
    }
    const loop = Animated.loop(
      Animated.stagger(
        180,
        dots.map((d) =>
          Animated.sequence([
            Animated.timing(d, { toValue: 1, duration: 420, useNativeDriver: true }),
            Animated.timing(d, { toValue: 0.3, duration: 420, useNativeDriver: true }),
          ]),
        ),
      ),
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, dots]);

  return (
    <View style={{ alignItems: "flex-start", marginTop: spacing.sm }} accessibilityLiveRegion="polite" accessibilityLabel={t("mobile.messages.typingA11y", "{name} is typing", { name })}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <View
          style={{
            flexDirection: "row",
            gap: 5,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.md,
            borderRadius: radius.xl - 2,
            borderBottomLeftRadius: spacing.xs + 2,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surface,
          }}
        >
          {dots.map((d, i) => (
            <Animated.View key={i} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: a.color, opacity: d }} />
          ))}
        </View>
        <AppText variant="caption" tone="subtle" numberOfLines={1}>
          {t("mobile.messages.typing", "{name} is typing…", { name })}
        </AppText>
      </View>
    </View>
  );
}
