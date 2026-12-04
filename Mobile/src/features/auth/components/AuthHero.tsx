import { Pressable, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Emoji, Icon } from "@/ui";

/** Soft, decorative symbols scattered over the header. Hidden from screen readers. */
const DECOR: { glyph: string; top: `${number}%`; left: `${number}%`; size: number; rotate: string }[] = [
  { glyph: "🌱", top: "14%", left: "8%", size: 22, rotate: "-12deg" },
  { glyph: "💛", top: "10%", left: "78%", size: 20, rotate: "10deg" },
  { glyph: "🕊️", top: "44%", left: "88%", size: 22, rotate: "-6deg" },
  { glyph: "🤝", top: "62%", left: "5%", size: 22, rotate: "8deg" },
  { glyph: "🌻", top: "72%", left: "90%", size: 18, rotate: "-14deg" },
  { glyph: "✨", top: "30%", left: "22%", size: 14, rotate: "0deg" },
  { glyph: "🌍", top: "26%", left: "66%", size: 14, rotate: "0deg" },
];

export interface AuthHeroProps {
  /** Shorter header on small screens. */
  compact?: boolean;
  /** Pad for the status bar (full-bleed phone layout). */
  underStatusBar?: boolean;
  /** Minimum height, so the header fills the top of tall phones. */
  minHeight?: number;
  /** Shows a round back button in the top-left corner. */
  onBack?: () => void;
}

/** Gradient brand header used by the sign-in and sign-up screens. */
export function AuthHero({ compact = false, underStatusBar = true, minHeight, onBack }: AuthHeroProps) {
  const { colors, spacing, radius, typography } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const top = underStatusBar ? insets.top : 0;
  const logoSize = spacing.xxxl + spacing.lg; // 64

  return (
    <LinearGradient
      colors={[colors.heroStart, colors.heroEnd]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        paddingTop: top + (compact ? spacing.xl : spacing.xxxl),
        // Extra room at the bottom: the form card overlaps the header by radius.xxl.
        paddingBottom: (compact ? spacing.xl : spacing.xxxl) + radius.xxl,
        paddingHorizontal: spacing.xl,
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        minHeight,
      }}
    >
      {/* The seedling sits where the back button goes. */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {DECOR.filter((d) => !onBack || d.glyph !== "🌱").map((d) => (
          <Emoji
            key={d.glyph}
            size={d.size}
            color={colors.onHero}
            style={{ position: "absolute", top: d.top, left: d.left, opacity: 0.7, transform: [{ rotate: d.rotate }] }}
          >
            {d.glyph}
          </Emoji>
        ))}
      </View>

      {onBack ? (
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.auth.goBack", "Go back")}
          hitSlop={spacing.sm}
          style={({ pressed }) => ({
            position: "absolute",
            top: top + spacing.md,
            left: spacing.lg,
            width: 44,
            height: 44,
            borderRadius: radius.pill,
            backgroundColor: colors.onHeroSoft,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Icon name="arrow-back" size={22} color={colors.onHero} />
        </Pressable>
      ) : null}

      <View
        style={{
          width: logoSize,
          height: logoSize,
          borderRadius: radius.xl,
          backgroundColor: colors.onHero,
          alignItems: "center",
          justifyContent: "center",
        }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Emoji size={34} color={colors.heroStart}>
          🌍
        </Emoji>
      </View>

      <AppText
        accessibilityRole="header"
        style={[typography.heading, { color: colors.onHero, fontWeight: "700" }]}
      >
        World We Care
      </AppText>
      <AppText variant="caption" align="center" style={{ color: colors.onHeroMuted }}>
        {t("mobile.auth.tagline", "Share, support and care for each other.")}
      </AppText>
    </LinearGradient>
  );
}
