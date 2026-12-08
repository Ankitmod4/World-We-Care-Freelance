import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Platform, StyleSheet, View } from "react-native";
import { areas, PageColorContext, palettes, useColorSchemeResolved, useReducedMotion, type AreaName } from "@/theme";
import { DarkScene } from "./PageScenes";

/** Warm colours look brighter than cool ones at the same strength, so they get less: 1 for blue, about 0.6 for orange. */
function calmness(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const warmth = (((n >> 16) & 255) - (n & 255)) / 255;
  return 1 - Math.max(0, warmth) * 0.45;
}

const hexAlpha = (a: number) => Math.round(a * 255).toString(16).padStart(2, "0");

const glow = (color: string, opacity: number, size: string, at: string) =>
  `radial-gradient(ellipse ${size} at ${at}, ${color}${hexAlpha(opacity)} 0%, ${color}${hexAlpha(opacity * 0.42)} 50%, ${color}00 100%)`;

/** A page's colours as a soft full-screen gradient with out-of-focus glows (see theme/page-color.ts). */
export function PageBackground({ area }: { area: AreaName }) {
  const scheme = useColorSchemeResolved();
  const dark = scheme === "dark";
  if (dark) return <DarkScene area={area} />;
  const { color, second } = areas[area];
  const first = calmness(color);
  const other = calmness(second);
  const wash = dark ? 0.09 : 0.07;
  const wash1 = `${color}${hexAlpha(wash * first)}`;
  const wash2 = `${second}${hexAlpha(wash * other * 0.6)}`;
  const wash3 = `${color}${hexAlpha(wash * first * 0.6)}`;
  // Drawn by the phone's graphics chip, so it's there on the first frame of a page change.
  const backgroundImage = [
    glow(color, first * (dark ? 0.22 : 0.17), "90% 42%", "8% 10%"),
    glow(second, other * (dark ? 0.14 : 0.12), "85% 38%", "105% 48%"),
    glow(color, first * (dark ? 0.15 : 0.12), "90% 38%", "10% 98%"),
    `linear-gradient(to bottom right, ${wash1}, ${wash2}, ${wash3})`,
  ].join(", ");
  return <View style={[StyleSheet.absoluteFill, { backgroundColor: palettes[scheme].ground, backgroundImage }]} pointerEvents="none" />;
}

/** A background that fades from one area's colours to the next when `area` changes (switching tabs). */
export function FadingBackground({ area }: { area: AreaName }) {
  const reduce = useReducedMotion();
  const [{ current, last }, setAreas] = useState<{ current: AreaName; last: AreaName | null }>({ current: area, last: null });
  const shown = useRef(new Animated.Value(1)).current;
  if (area !== current) setAreas({ current: area, last: current });

  useLayoutEffect(() => {
    if (!last) return;
    shown.setValue(0);
    const anim = Animated.timing(shown, { toValue: 1, duration: reduce ? 0 : 200, useNativeDriver: Platform.OS !== "web" });
    anim.start();
    return () => anim.stop();
  }, [current, last, reduce, shown]);

  return (
    <>
      {last ? <PageBackground area={last} /> : null}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: shown }]} pointerEvents="none">
        <PageBackground area={current} />
      </Animated.View>
    </>
  );
}

/** Gives a whole screen its area's background and matching surfaces. `null` leaves it plain. */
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
