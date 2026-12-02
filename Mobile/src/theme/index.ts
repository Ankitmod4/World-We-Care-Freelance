import { useEffect, useState } from "react";
import { AccessibilityInfo, useColorScheme } from "react-native";
import {
  areas,
  elevation,
  emojiSize,
  motion,
  palettes,
  radius,
  spacing,
  statusColors,
  statusText,
  tint,
  typography,
  type AreaName,
  type AreaPalette,
  type ColorScheme,
} from "./tokens";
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
  return { scheme, colors: palettes[scheme], spacing, radius, typography, motion, elevation, tint, emojiSize };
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

export type Theme = ReturnType<typeof useTheme>;
export { useThemeStore, type AppearanceMode } from "./theme-store";
export * from "./tokens";
