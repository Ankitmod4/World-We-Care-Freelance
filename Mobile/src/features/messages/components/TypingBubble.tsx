import { useEffect, useRef } from "react";
import { Animated, View } from "react-native";
import { useT } from "@/lib/i18n";
import { useReducedMotion, useTheme } from "@/theme";
import { AppText } from "@/ui";
import { useBubbleLook } from "./MessageBubble";

/** "Ben is typing…" with three softly fading dots (still when Reduce Motion is on). */
export function TypingBubble({ name }: { name: string }) {
  const { colors, spacing } = useTheme();
  const look = useBubbleLook();
  const t = useT();
  const reduce = useReducedMotion();
  const dots = useRef([new Animated.Value(0.3), new Animated.Value(0.3), new Animated.Value(0.3)]).current;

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
    <View style={{ alignItems: "flex-start", marginTop: spacing.md }} accessibilityLiveRegion="polite" accessibilityLabel={t("mobile.messages.typingA11y", "{name} is typing", { name })}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <View
          style={{
            flexDirection: "row",
            gap: 5,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.md,
            ...look.received,
            borderRadius: 20,
            borderBottomLeftRadius: 6,
          }}
        >
          {dots.map((d, i) => (
            <Animated.View key={i} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.textMuted, opacity: d }} />
          ))}
        </View>
        <AppText variant="caption" tone="subtle" style={{ flexShrink: 1 }}>
          {t("mobile.messages.typing", "{name} is typing…", { name })}
        </AppText>
      </View>
    </View>
  );
}
