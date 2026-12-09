import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { PageColorContext, palettes, useColorSchemeResolved, type AreaName } from "@/theme";

/** Soft out-of-focus light: `color` at the centre fading to nothing. */
const glow = (color: string, size: string, at: string) => `radial-gradient(ellipse ${size} at ${at}, ${color} 0%, ${color}99 38%, ${color}00 100%)`;

/**
 * Background from the designs. Midnight: deep navy with a violet glow at the
 * top right, a plum one on the left and a faint warm one at the bottom.
 * Pearl: the same glows in lavender. Every page shares it.
 */
export function PageBackground({ area }: { area?: AreaName }) {
  void area;
  const scheme = useColorSchemeResolved();
  const dark = scheme === "dark";
  // Drawn by the phone's graphics chip, so it's there on the first frame of a page change.
  const backgroundImage = (
    dark
      ? [glow("#3b357a", "85% 34%", "100% 0%"), glow("#2f1d52", "70% 26%", "0% 52%"), glow("#2f2733", "60% 22%", "100% 100%")]
      : [glow("#e4d6fa", "85% 34%", "100% 0%"), glow("#e7e2f9", "70% 26%", "0% 52%"), glow("#eeeaf4", "60% 22%", "100% 100%")]
  ).join(", ");
  return <View style={[StyleSheet.absoluteFill, { backgroundColor: palettes[scheme].ground, backgroundImage }]} pointerEvents="none" />;
}

/** Kept for older call sites: the background no longer changes between tabs. */
export function FadingBackground({ area }: { area: AreaName }) {
  return <PageBackground area={area} />;
}

/** Gives a whole screen the shared background. `null` leaves it plain. */
export function ColoredPage({ area, children }: { area: AreaName | null; children: ReactNode }) {
  if (!area) return children;
  return (
    <PageColorContext.Provider value={area}>
      <View style={{ flex: 1 }}>
        <PageBackground area={area} />
        {children}
      </View>
    </PageColorContext.Provider>
  );
}
