import { useColorScheme } from "react-native";
import { areas, palettes, radius, spacing, typography, type AreaName, type AreaPalette, type ColorScheme } from "./tokens";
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
  return { scheme, colors: palettes[scheme], spacing, radius, typography };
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
