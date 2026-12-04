import { useEffect, useState } from "react";
import { AccessibilityInfo, useColorScheme } from "react-native";
import {
  areas,
  elevation,
  emojiSize,
  motion,
  palettes,
  radius,
  readableText,
  shade,
  spacing,
  statusColors,
  statusText,
  tint,
  typography,
  type AreaName,
  type AreaPalette,
  type ColorScheme,
} from "./tokens";
import { mix, pagePalette, usePageColor } from "./page-color";
import { useThemeStore } from "./theme-store";

export function useColorSchemeResolved(): ColorScheme {
  const system = useColorScheme();
  const mode = useThemeStore((s) => s.mode);
  if (mode === "system") return system === "light" ? "light" : "dark";
  return mode;
}

/** The single way components get colours and sizes. */
export function useTheme() {
  const scheme = useColorSchemeResolved();
  const page = usePageColor();
  return { scheme, colors: page ? pagePalette(page, scheme) : palettes[scheme], spacing, radius, typography, motion, elevation, tint, emojiSize };
}

/**
 * A feature area's palette, plus `text`: the variant that stays readable as
 * text on the current theme's surfaces.
 */
export function useArea(name: AreaName): AreaPalette & { text: string } {
  const scheme = useColorSchemeResolved();
  const page = usePageColor();
  const a = areas[name];
  const text = scheme === "light" ? a.strong : page ? shade(a.color, -0.25) : a.color;
  // Settings is slate, and a grey main button looks switched off: borrow the app's blue.
  if (page && name === "settings") return { ...a, strong: areas.profile.strong, deep: areas.profile.deep, text };
  return { ...a, text };
}

/**
 * Status colours for the current scheme (Design.md §2):
 *  - `fill`: dots, borders, "22" tints (the Design.md hues)
 *  - `text`: readable status text on `surface` / a status tint (AA in both schemes)
 */
export function useStatusColors() {
  const scheme = useColorSchemeResolved();
  return { fill: statusColors, text: statusText[scheme] };
}

/**
 * True when the OS "Reduce Motion" setting is on (Design.md §12): show the
 * final state, still, and skip loops. Updates live.
 */
export function useReducedMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        if (alive) setReduce(v);
      })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    return () => {
      alive = false;
      sub?.remove();
    };
  }, []);
  return reduce;
}

/** Background for a screen's outermost view: lets the page's colours through when it has them. */
export function usePageGround(): string {
  const { colors } = useTheme();
  return usePageColor() ? "transparent" : colors.ground;
}

/**
 * Look of a big coloured tile. Plain pages: the `bright` gradient with white
 * text. Coloured pages: a matte card with a hint of `color`, so the colour
 * comes from the icon.
 */
export function useTileLook(color: string, bright: readonly [string, string]) {
  const { colors, scheme } = useTheme();
  if (!usePageColor()) {
    return { fill: [bright[0], bright[1]] as [string, string], title: colors.onHero, body: colors.onHeroMuted, icon: colors.onHero, disc: colors.onHeroSoft, chevron: colors.onHero };
  }
  return {
    fill: [mix(colors.surface, color, scheme === "dark" ? 0.14 : 0.1), colors.surface] as [string, string],
    title: colors.text,
    body: colors.textMuted,
    icon: readableText(color, scheme),
    disc: `${color}26`,
    chevron: colors.textSubtle,
  };
}

/** Cover art gradients: quieter on coloured pages, so a list of them doesn't shout. */
export function useArtFill(): (gradient: readonly [string, string]) => [string, string] {
  const { scheme } = useTheme();
  const page = usePageColor();
  return ([a, b]) => {
    if (!page) return [a, b];
    return scheme === "dark" ? [mix(palettes.dark.surface, a, 0.34), mix(palettes.dark.surface, b, 0.44)] : [mix(a, "#64748B", 0.3), mix(b, "#475569", 0.3)];
  };
}

/** Soft tint of `color` for selected tabs and chips, and for small buttons that repeat down a list. */
export function useSoftLook(): (color: string) => { fill: string; border: string; text: string } {
  const { colors, scheme } = useTheme();
  return (color) =>
    scheme === "dark"
      ? { fill: mix(colors.surface, color, 0.36), border: mix(colors.surface, color, 0.6), text: "#FFFFFF" }
      : { fill: mix(colors.surface, color, 0.18), border: mix(colors.surface, color, 0.45), text: readableText(shade(color, 0.35), scheme) };
}

/** Fill for a softly tinted panel: a see-through wash normally, solid on a coloured page. */
export function useTintedFill(): (color: string, wash: string) => string {
  const { colors } = useTheme();
  const page = usePageColor();
  return (color, wash) => (page ? mix(colors.surface, color, 0.035) : `${color}${wash}`);
}

export type Theme = ReturnType<typeof useTheme>;
export { useThemeStore, type AppearanceMode } from "./theme-store";
export { mix, pageArea, PageColorContext, pagePalette, usePageColor } from "./page-color";
export * from "./tokens";
