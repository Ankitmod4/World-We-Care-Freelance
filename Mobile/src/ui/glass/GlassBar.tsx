import type { ComponentRef, ReactNode, RefObject } from "react";
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { BlurView, type BlurTint } from "expo-blur";
import { useTheme } from "@/theme";

export interface GlassBarProps {
  children?: ReactNode;
  /**
   * Android only: the BlurTargetView wrapping the content this bar floats over.
   * Without it Android cannot blur, so the bar falls back to a frosted fill
   * (the web's `.frost-strong`). iOS blurs natively and ignores it.
   */
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
  /** Which edge gets the hairline: a header's bottom, a tab bar's top. */
  edge?: "top" | "bottom" | "none";
  /**
   * bar: headers, tab bar, sheets — a light frost that keeps what's behind readable as shape.
   * backdrop: the focus view's full-screen blur — much softer, content becomes colour.
   */
  strength?: "bar" | "backdrop";
  style?: StyleProp<ViewStyle>;
}

/**
 * Real blur for floating chrome: headers, the tab bar, sheets, the focus backdrop.
 * Only one or two are ever on screen (the performance rule) — never use it
 * for cards in a list; that is what GlassSurface is for.
 *
 * WHY THE TINTS DIFFER BY PLATFORM. On Android, expo-blur paints an overlay
 * whose colour comes from the tint and whose alpha scales with intensity
 * (expo-blur getBackgroundColor): "systemChromeMaterialDark" at intensity 90
 * is 67% black — it buried the blur and read as a black sheet. Android
 * therefore uses the thinnest tints ("default" = 30% white at most,
 * "systemUltraThinMaterialDark" = 55% grey at most), and the blur RADIUS
 * comes from intensity ÷ blurReductionFactor, tuned per strength.
 * iOS uses its native chrome materials, which already look right.
 *
 * Android also needs a BlurTargetView, and the BlurView must render AFTER
 * the content it blurs (known SDK 58 issue).
 */
export function GlassBar({ children, blurTarget, edge = "none", strength = "bar", style }: GlassBarProps) {
  const { scheme, colors, glass, reduceTransparency } = useTheme();
  const dark = scheme === "dark";

  const edgeStyle: ViewStyle =
    edge === "none"
      ? {}
      : {
          [edge === "top" ? "borderTopWidth" : "borderBottomWidth"]: StyleSheet.hairlineWidth,
          borderColor: glass.divider,
        };

  const canBlur = !reduceTransparency && (Platform.OS === "ios" || !!blurTarget);

  if (!canBlur) {
    return (
      <View style={[{ backgroundColor: reduceTransparency ? colors.surface : glass.frost }, edgeStyle, style]}>
        {children}
      </View>
    );
  }

  const ios = Platform.OS === "ios";
  const tint: BlurTint = ios
    ? strength === "backdrop"
      ? dark
        ? "systemUltraThinMaterialDark"
        : "systemUltraThinMaterialLight"
      : dark
        ? "systemChromeMaterialDark"
        : "systemChromeMaterialLight"
    : dark
      ? "systemUltraThinMaterialDark"
      : "default";

  // Android: radius = intensity / blurReductionFactor; overlay alpha = f(intensity).
  const intensity = strength === "backdrop" ? 100 : 70;
  const blurReductionFactor = strength === "backdrop" ? 2 : 3;

  return (
    <BlurView
      intensity={intensity}
      tint={tint}
      blurMethod="dimezisBlurViewSdk31Plus"
      blurReductionFactor={blurReductionFactor}
      blurTarget={blurTarget}
      style={[edgeStyle, style]}
    >
      {/* A whisper of the theme's own surface so the bar belongs to the palette. */}
      {strength === "bar" ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: glass.barTint }]} />
      ) : null}
      {children}
    </BlurView>
  );
}
