import { useEffect, useRef } from "react";
import { Animated, Easing, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useT } from "@/lib/i18n";
import { useReducedMotion, useTheme } from "@/theme";
import { AppText, LogoMark } from "@/ui";

/** Canvas the design is drawn on (360 wide). Everything scales down on narrower phones. */
const W = 360;
const H = 226;
const CX = 180;
const CY = 114;

/** Discs around the app icon: a few people, as initials, like the design. Decorative. */
const PEOPLE = [
  { initials: "JK", x: 188, y: 25, colors: ["#4a8ff0", "#7cb8ff"] as const },
  { initials: "AO", x: 58, y: 59, colors: ["#7c5cff", "#a78bfa"] as const },
  { initials: "TM", x: 300, y: 79, colors: ["#2fbf9f", "#5fe3b0"] as const },
  { initials: "PR", x: 78, y: 187, colors: ["#d06cff", "#f07ad0"] as const },
  { initials: "MK", x: 288, y: 195, colors: ["#e9a64b", "#f3cd85"] as const },
];

function Floating({ index, still, children }: { index: number; still: boolean; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 2600 + index * 380, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: 2600 + index * 380, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v, index, still]);
  const dy = v.interpolate({ inputRange: [0, 1], outputRange: index % 2 ? [-3, 3] : [3, -3] });
  return <Animated.View style={{ transform: [{ translateY: dy }] }}>{children}</Animated.View>;
}

/**
 * Welcome art: the gold heart app icon in two soft rings, five people
 * floating around it and a "Day 90 · Proud of you" pill. `width` is the
 * space available; the drawing scales down to fit (never up).
 */
export function WelcomeOrbit({ width }: { width: number }) {
  const { scheme, colors } = useTheme();
  const t = useT();
  const still = useReducedMotion();
  const dark = scheme === "dark";
  const s = Math.min(1, width / W);
  const at = (n: number) => n * s;
  const disc = 40 * s;
  const outer = 100 * s;
  const inner = 70 * s;
  const icon = 84 * s;

  return (
    <View
      style={{ width: W * s, height: H * s, alignSelf: "center" }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {/* Warm glow behind the icon. */}
      <View
        style={{
          position: "absolute",
          left: at(CX) - outer * 1.25,
          top: at(CY) - outer * 1.25,
          width: outer * 2.5,
          height: outer * 2.5,
          borderRadius: outer * 1.25,
          backgroundImage: dark
            ? "radial-gradient(circle at center, rgba(240,203,130,0.16) 0%, rgba(240,203,130,0.06) 32%, rgba(11,10,30,0.0) 62%)"
            : "radial-gradient(circle at center, rgba(226,184,102,0.22) 0%, rgba(226,184,102,0.08) 32%, rgba(246,243,252,0) 62%)",
        }}
      />
      <View
        style={{
          position: "absolute",
          left: at(CX) - outer,
          top: at(CY) - outer,
          width: outer * 2,
          height: outer * 2,
          borderRadius: outer,
          borderWidth: 1,
          borderColor: dark ? "rgba(240,203,130,0.32)" : "rgba(226,184,102,0.38)",
        }}
      />
      <View
        style={{
          position: "absolute",
          left: at(CX) - inner,
          top: at(CY) - inner,
          width: inner * 2,
          height: inner * 2,
          borderRadius: inner,
          borderWidth: 1,
          borderColor: dark ? "rgba(255,255,255,0.13)" : "rgba(27,20,64,0.1)",
          backgroundColor: dark ? "rgba(5,4,16,0.35)" : "rgba(255,255,255,0.25)",
        }}
      />
      <View style={{ position: "absolute", left: at(CX) - icon / 2, top: at(CY) - icon / 2, boxShadow: dark ? "0 10px 40px -6px rgba(240,203,130,0.35)" : "0 10px 34px -8px rgba(196,150,60,0.4)", borderRadius: icon * 0.29 }}>
        <LogoMark size={icon} />
      </View>

      {PEOPLE.map((p, i) => (
        <View key={p.initials} style={{ position: "absolute", left: at(p.x) - disc / 2, top: at(p.y) - disc / 2 }}>
          <Floating index={i} still={still}>
            <LinearGradient
              colors={[p.colors[0], p.colors[1]]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{ width: disc, height: disc, borderRadius: disc / 2, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "rgba(255,255,255,0.28)" }}
            >
              <AppText style={{ color: "#ffffff", fontWeight: "700", fontSize: 13.5 * s, lineHeight: 17 * s }}>{p.initials}</AppText>
            </LinearGradient>
          </Floating>
        </View>
      ))}

      <View
        style={{
          position: "absolute",
          left: at(196.5) - 66 * s,
          top: at(210) - 15 * s,
          width: 132 * s,
          height: 29 * s,
          borderRadius: 14.5 * s,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: dark ? "rgba(240,203,130,0.13)" : "rgba(242,215,160,0.38)",
          borderWidth: 1,
          borderColor: dark ? "rgba(240,203,130,0.42)" : "rgba(226,184,102,0.5)",
        }}
      >
        <AppText numberOfLines={1} style={{ fontSize: 10.5 * s, lineHeight: 14 * s, fontWeight: "500", color: dark ? colors.accent : "#a9782a" }}>
          {t("mobile.auth.welcomeBadge", "Day 90 · Proud of you")}
        </AppText>
      </View>
    </View>
  );
}
