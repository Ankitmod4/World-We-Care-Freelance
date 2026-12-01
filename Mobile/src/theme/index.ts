import { useEffect } from "react";
import { AccessibilityInfo, useColorScheme } from "react-native";
import { areas, motion, radius, shadows, spacing, themes, typography, type AreaName, type AreaPalette, type ColorScheme } from "./tokens";
import { useThemeStore } from "./theme-store";

export function useColorSchemeResolved(): ColorScheme {
  const system = useColorScheme();
  const mode = useThemeStore((s) => s.mode);
  if (mode === "system") return system === "dark" ? "dark" : "light";
  return mode;
}

/** The single way components get colours, glass layers and sizes. */
export function useTheme() {
  const scheme = useColorSchemeResolved();
  const themeId = useThemeStore((s) => s.themeId);
  const reduceTransparency = useThemeStore((s) => s.reduceTransparency);
  const reduceMotion = useThemeStore((s) => s.reduceMotion);
  const { colors, glass } = themes[themeId][scheme];
  return {
    scheme,
    colors,
    glass,
    shadow: shadows[scheme],
    spacing,
    radius,
    typography,
    motion,
    reduceTransparency,
    reduceMotion,
  };
}

/**
 * Keeps the accessibility flags in the theme store in sync with the OS.
 * Mounted once, in AppProviders. `isReduceTransparencyEnabled` is iOS-only;
 * on Android it resolves false, which is the right default there.
 */
export function useAccessibilitySync() {
  const setAccessibility = useThemeStore((s) => s.setAccessibility);
  const hydrate = useThemeStore((s) => s.hydrate);

  useEffect(() => {
    void hydrate();
    void AccessibilityInfo.isReduceTransparencyEnabled().then((v) => setAccessibility({ reduceTransparency: v }));
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => setAccessibility({ reduceMotion: v }));
    const a = AccessibilityInfo.addEventListener("reduceTransparencyChanged", (v) =>
      setAccessibility({ reduceTransparency: v }),
    );
    const b = AccessibilityInfo.addEventListener("reduceMotionChanged", (v) => setAccessibility({ reduceMotion: v }));
    return () => {
      a.remove();
      b.remove();
    };
  }, [hydrate, setAccessibility]);
}

/**
 * A feature area's palette, plus `text`: the variant that stays readable as
 * text on the current theme's surfaces.
 */
export function useArea(name: AreaName): AreaPalette & { text: string } {
  const scheme = useColorSchemeResolved();
  const a = areas[name];
  return { ...a, text: scheme === "dark" ? a.color : a.strong };
}

export type Theme = ReturnType<typeof useTheme>;
export { useThemeStore, type AppearanceMode } from "./theme-store";
export * from "./tokens";
