import { useId, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Defs, Ellipse, RadialGradient, Stop } from "react-native-svg";
import { areas, PageColorContext, palettes, useColorSchemeResolved, type AreaName } from "@/theme";

/** Warm colours look brighter than cool ones at the same strength, so they get less: 1 for blue, about 0.6 for orange. */
function calmness(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const warmth = (((n >> 16) & 255) - (n & 255)) / 255;
  return 1 - Math.max(0, warmth) * 0.45;
}

const hexAlpha = (a: number) => Math.round(a * 255).toString(16).padStart(2, "0");

/** A page's colours as a soft full-screen gradient with out-of-focus glows (see theme/page-color.ts). */
export function PageBackground({ area }: { area: AreaName }) {
  const scheme = useColorSchemeResolved();
  const id = useId().replace(/[^\w]/g, "");
  const dark = scheme === "dark";
  const { color, second } = areas[area];
  const first = calmness(color);
  const other = calmness(second);
  const wash = dark ? 0.09 : 0.07;
  const glows = [
    { key: "a", color, cx: "8%", cy: "10%", rx: "90%", ry: "42%", opacity: first * (dark ? 0.22 : 0.17) },
    { key: "b", color: second, cx: "105%", cy: "48%", rx: "85%", ry: "38%", opacity: other * (dark ? 0.14 : 0.12) },
    { key: "c", color, cx: "10%", cy: "98%", rx: "90%", ry: "38%", opacity: first * (dark ? 0.15 : 0.12) },
  ];
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: palettes[scheme].ground }]} pointerEvents="none">
      <LinearGradient
        colors={[`${color}${hexAlpha(wash * first)}`, `${second}${hexAlpha(wash * other * 0.6)}`, `${color}${hexAlpha(wash * first * 0.6)}`]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          {glows.map((g) => (
            <RadialGradient key={g.key} id={`${id}${g.key}`} cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0" stopColor={g.color} stopOpacity={g.opacity} />
              <Stop offset="0.5" stopColor={g.color} stopOpacity={g.opacity * 0.42} />
              <Stop offset="1" stopColor={g.color} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        {glows.map((g) => (
          <Ellipse key={g.key} cx={g.cx} cy={g.cy} rx={g.rx} ry={g.ry} fill={`url(#${id}${g.key})`} />
        ))}
      </Svg>
    </View>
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
