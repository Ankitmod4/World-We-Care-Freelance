/**
 * Dark ("Graphite") page backgrounds: a different drawn scene for each kind of
 * page, so the app doesn't repeat one template with a new icon (client, Dec
 * 2026). Each scene uses only its page's two colours, sits behind neutral
 * charcoal cards, and keeps its weight near the top and edges so text in the
 * middle stays easy to read.
 *
 * Drawn in a 400 × 900 box and cropped to fill the screen ("slice"). The
 * feed's scene is the one that moves: speech bubbles (hearts, someone typing,
 * smiles, a thumbs-up, a star, a sprout, a sun, a photo…) and small hearts
 * float slowly up the page
 * with sparkles — the community talking and being kind — over a deep
 * gradient with slowly drifting pools of colour. Slow enough to sit in
 * the background, and still for people who turn on Reduce Motion.
 */
import { memo, useEffect, useId, useRef, useState, type ReactElement } from "react";
import { Animated, Easing, Platform, StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, Pattern, Polygon, RadialGradient, Rect, Stop } from "react-native-svg";
import { areas, palettes, useReducedMotion, type AreaName } from "@/theme";

/** `u(name)`: an id unique to this drawing (on the web every SVG id shares one document). */
type Scene = (c: string, s: string, u: (name: string) => string) => ReactElement;

const W = 400;
const H = 900;

/** Deterministic pseudo-random numbers, so a scene looks the same every time. */
function rand(seed: number) {
  let x = seed;
  return () => {
    x = (x * 1664525 + 1013904223) % 4294967296;
    return x / 4294967296;
  };
}

/** Discover and search: a star map, some stars joined up, and a planet's horizon below. */
const constellation: Scene = (c, s, u) => {
  const r = rand(7);
  const stars = Array.from({ length: 26 }, () => ({ x: r() * W, y: r() * 380, size: 0.8 + r() * 1.8 }));
  const links: [number, number][] = [[0, 3], [3, 7], [7, 11], [11, 4], [5, 9], [9, 14], [14, 18], [2, 6], [6, 13]];
  return (
    <>
      {links.map(([a, b]) => (
        <Line key={`${a}-${b}`} x1={stars[a]!.x} y1={stars[a]!.y} x2={stars[b]!.x} y2={stars[b]!.y} stroke={c} strokeWidth={0.8} opacity={0.35} />
      ))}
      {stars.map((p, i) => (
        <Circle key={i} cx={p.x} cy={p.y} r={p.size} fill={i % 3 ? c : s} opacity={0.75} />
      ))}
      {[stars[7]!, stars[14]!].map((p, i) => (
        <G key={`glow${i}`}>
          <Circle cx={p.x} cy={p.y} r={16} fill={c} opacity={0.08} />
          <Circle cx={p.x} cy={p.y} r={8} stroke={c} strokeWidth={1} fill="none" opacity={0.4} />
        </G>
      ))}
      <Defs>
        <LinearGradient id={u("horizon")} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={s} stopOpacity="0" />
          <Stop offset="0.5" stopColor={s} stopOpacity="0.6" />
          <Stop offset="1" stopColor={c} stopOpacity="0" />
        </LinearGradient>
      </Defs>
      <Circle cx={200} cy={1260} r={520} stroke={`url(#${u("horizon")})`} strokeWidth={2} fill="none" />
      <Circle cx={200} cy={1260} r={540} stroke={`url(#${u("horizon")})`} strokeWidth={14} fill="none" opacity={0.12} />
    </>
  );
};

/** Alerts: signal rings pulsing out of the top corner. */
const pulse: Scene = (c, s, u) => (
  <>
    {[50, 100, 160, 230, 310, 400, 500].map((radius, i) => (
      <Circle key={radius} cx={372} cy={170} r={radius} stroke={i % 2 ? s : c} strokeWidth={i < 2 ? 2 : 1.4} fill="none" opacity={0.42 - i * 0.055} />
    ))}
    <Circle cx={372} cy={170} r={22} fill={c} opacity={0.18} />
    <Circle cx={372} cy={170} r={7} fill={c} opacity={0.7} />
    {[40, 80, 130].map((radius, i) => (
      <Circle key={`b${radius}`} cx={-10} cy={860} r={radius} stroke={s} strokeWidth={1.2} fill="none" opacity={0.2 - i * 0.05} />
    ))}
  </>
);

/** Profile and people: tilted orbits with small planets. */
const orbit: Scene = (c, s, u) => (
  <>
    <Defs>
      <LinearGradient id={u("orbitLine")} x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor={c} stopOpacity="0.7" />
        <Stop offset="1" stopColor={s} stopOpacity="0.15" />
      </LinearGradient>
    </Defs>
    <G transform="rotate(-22 300 120)">
      <Ellipse cx={300} cy={120} rx={330} ry={120} stroke={`url(#${u("orbitLine")})`} strokeWidth={1.3} fill="none" opacity={0.55} />
      <Ellipse cx={300} cy={120} rx={240} ry={86} stroke={`url(#${u("orbitLine")})`} strokeWidth={1.3} fill="none" opacity={0.7} />
      <Ellipse cx={300} cy={120} rx={160} ry={56} stroke={s} strokeWidth={1} strokeDasharray="2 7" fill="none" opacity={0.5} />
      <Circle cx={540} cy={120} r={7} fill={c} opacity={0.85} />
      <Circle cx={540} cy={120} r={16} fill={c} opacity={0.12} />
      <Circle cx={60} cy={60} r={5} fill={s} opacity={0.8} />
      <Circle cx={250} cy={176} r={4} fill={c} opacity={0.7} />
    </G>
    <Circle cx={300} cy={120} r={60} fill={c} opacity={0.05} />
    <G transform="rotate(18 60 780)">
      <Ellipse cx={60} cy={780} rx={200} ry={60} stroke={s} strokeWidth={1} fill="none" opacity={0.18} />
    </G>
  </>
);

/** Messages and chat rooms: two sets of ripples meeting, like two voices. */
const ripples: Scene = (c, s, u) => (
  <>
    {[30, 60, 95, 135, 180, 230, 285].map((radius, i) => (
      <Circle key={`a${radius}`} cx={40} cy={170} r={radius} stroke={c} strokeWidth={1.2} fill="none" opacity={0.4 - i * 0.05} />
    ))}
    {[30, 60, 95, 135, 180, 230].map((radius, i) => (
      <Circle key={`b${radius}`} cx={384} cy={260} r={radius} stroke={s} strokeWidth={1.2} strokeDasharray="1 6" strokeLinecap="round" fill="none" opacity={0.55 - i * 0.07} />
    ))}
    <Circle cx={40} cy={170} r={6} fill={c} opacity={0.6} />
    <Circle cx={384} cy={260} r={6} fill={s} opacity={0.6} />
  </>
);

/** Events: confetti scattered from the top. */
const confetti: Scene = (c, s, u) => {
  const r = rand(21);
  const tones = [c, s, "#fbbf24"];
  const bits = Array.from({ length: 34 }, (_, i) => {
    const y = Math.pow(r(), 1.8) * 620;
    return { x: r() * W, y, rot: r() * 180, kind: i % 3, tone: tones[i % 3]!, size: 5 + r() * 9, o: 0.55 - (y / 620) * 0.35 };
  });
  return (
    <>
      {bits.map((b, i) => (
        <G key={i} transform={`rotate(${b.rot} ${b.x} ${b.y})`} opacity={b.o}>
          {b.kind === 0 ? <Rect x={b.x} y={b.y} width={b.size} height={b.size * 0.45} rx={1.5} fill={b.tone} /> : null}
          {b.kind === 1 ? <Circle cx={b.x} cy={b.y} r={b.size * 0.32} fill={b.tone} /> : null}
          {b.kind === 2 ? <Path d={`M${b.x} ${b.y} q ${b.size / 2} -${b.size / 2} ${b.size} 0 t ${b.size} 0`} stroke={b.tone} strokeWidth={2} fill="none" strokeLinecap="round" /> : null}
        </G>
      ))}
    </>
  );
};

/** Petitions and campaigns: a bold banner of stripes and a halftone corner. */
const stripes: Scene = (c, s, u) => {
  const dots: ReactElement[] = [];
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 9; col++) {
      const fade = 1 - (row + col) / 16;
      if (fade <= 0) continue;
      dots.push(<Circle key={`${row}-${col}`} cx={10 + col * 18} cy={890 - row * 18} r={1 + fade * 3.6} fill={s} opacity={0.08 + fade * 0.22} />);
    }
  }
  return (
    <>
      <Defs>
        <LinearGradient id={u("band")} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={c} stopOpacity="0" />
          <Stop offset="0.5" stopColor={c} stopOpacity="1" />
          <Stop offset="1" stopColor={s} stopOpacity="0.8" />
        </LinearGradient>
      </Defs>
      <G transform="rotate(-32 300 120)" opacity={0.2}>
        {Array.from({ length: 7 }, (_, i) => (
          <Rect key={i} x={60} y={30 + i * 30} width={520} height={14} rx={7} fill={`url(#${u("band")})`} />
        ))}
      </G>
      {dots}
    </>
  );
};

/** Live and the video library: a sound equaliser along the bottom. */
const equalizer: Scene = (c, s, u) => {
  const r = rand(5);
  const bars = Array.from({ length: 23 }, (_, i) => ({ x: 6 + i * 17, h: 40 + Math.abs(Math.sin(i * 0.7)) * 160 + r() * 60 }));
  return (
    <>
      <Defs>
        <LinearGradient id={u("bar")} x1="0" y1="1" x2="0" y2="0">
          <Stop offset="0" stopColor={c} stopOpacity="0.55" />
          <Stop offset="1" stopColor={s} stopOpacity="0" />
        </LinearGradient>
      </Defs>
      {bars.map((b) => (
        <Rect key={b.x} x={b.x} y={H - b.h} width={10} height={b.h} rx={5} fill={`url(#${u("bar")})`} />
      ))}
      <Circle cx={64} cy={560} r={9} fill={c} opacity={0.65} />
      <Circle cx={64} cy={560} r={20} stroke={c} strokeWidth={1.4} fill="none" opacity={0.35} />
      <Circle cx={64} cy={560} r={34} stroke={c} strokeWidth={1} fill="none" opacity={0.16} />
      {Array.from({ length: 5 }, (_, i) => (
        <Line key={i} x1={0} y1={120 + i * 9} x2={W} y2={120 + i * 9} stroke={s} strokeWidth={0.6} opacity={0.1} />
      ))}
    </>
  );
};

/** Gratitude, heroes and money: a warm sunburst from the top. */
const sunburst: Scene = (c, s, u) => {
  const rays = Array.from({ length: 16 }, (_, i) => {
    const a0 = (Math.PI * (i * 2)) / 32 + Math.PI * 0.02;
    const a1 = a0 + Math.PI / 32;
    const R = 1100;
    return `200,-60 ${200 + R * Math.cos(a0)},${-60 + R * Math.sin(a0)} ${200 + R * Math.cos(a1)},${-60 + R * Math.sin(a1)}`;
  });
  return (
    <>
      <Defs>
        <RadialGradient id={u("sun")} cx="200" cy="-60" r="760" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={c} stopOpacity="0.26" />
          <Stop offset="0.55" stopColor={s} stopOpacity="0.1" />
          <Stop offset="1" stopColor={s} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      {rays.map((points) => (
        <Polygon key={points} points={points} fill={`url(#${u("sun")})`} />
      ))}
      <Circle cx={200} cy={-60} r={130} fill={c} opacity={0.08} />
      <Circle cx={200} cy={-60} r={190} stroke={c} strokeWidth={1.2} fill="none" opacity={0.25} />
    </>
  );
};

/** Places and progress: map contour lines. */
const contours: Scene = (c, s, u) => {
  const ring = (cx: number, cy: number, base: number, k: number) => {
    const pts: string[] = [];
    for (let i = 0; i <= 64; i++) {
      const t = (i / 64) * Math.PI * 2;
      const rr = base * (1 + 0.09 * Math.sin(3 * t + k * 0.7) + 0.05 * Math.sin(5 * t - k));
      pts.push(`${(cx + rr * Math.cos(t)).toFixed(1)},${(cy + rr * 0.72 * Math.sin(t)).toFixed(1)}`);
    }
    return `M${pts.join(" L")}Z`;
  };
  return (
    <>
      {Array.from({ length: 8 }, (_, k) => (
        <Path key={`a${k}`} d={ring(330, 150, 28 + k * 30, k)} stroke={k % 3 === 0 ? s : c} strokeWidth={k % 3 === 0 ? 1.4 : 1} fill="none" opacity={0.45 - k * 0.045} />
      ))}
      {Array.from({ length: 5 }, (_, k) => (
        <Path key={`b${k}`} d={ring(40, 760, 30 + k * 32, k + 3)} stroke={s} strokeWidth={1} fill="none" opacity={0.28 - k * 0.045} />
      ))}
      <Circle cx={330} cy={150} r={4} fill={c} opacity={0.8} />
    </>
  );
};

/** Journal and magazine: ruled notebook paper with a margin and an ink flourish. */
const ruled: Scene = (c, s, u) => (
  <>
    {Array.from({ length: 26 }, (_, i) => (
      <Line key={i} x1={0} y1={70 + i * 34} x2={W} y2={70 + i * 34} stroke={c} strokeWidth={0.8} opacity={0.11 - i * 0.003} />
    ))}
    <Line x1={52} y1={0} x2={52} y2={H} stroke={s} strokeWidth={1.2} opacity={0.3} />
    <Path d="M250 40 C 300 0, 360 60, 320 90 S 240 120, 290 150 S 380 170, 410 130" stroke={c} strokeWidth={2.2} strokeLinecap="round" fill="none" opacity={0.45} />
    <Circle cx={410} cy={130} r={5} fill={c} opacity={0.5} />
  </>
);

/** Settings and staff screens: a dot grid fading out from the top. */
const grid: Scene = (c, _s, u) => (
  <>
    <Defs>
      <Pattern id={u("dots")} width="20" height="20" patternUnits="userSpaceOnUse">
        <Circle cx="10" cy="10" r="1.3" fill={c} opacity={0.5} />
      </Pattern>
      <LinearGradient id={u("gridFade")} x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor={palettes.dark.ground} stopOpacity="0" />
        <Stop offset="0.5" stopColor={palettes.dark.ground} stopOpacity="1" />
      </LinearGradient>
    </Defs>
    <Rect x={0} y={0} width={W} height={H} fill={`url(#${u("dots")})`} />
    <Rect x={0} y={0} width={W} height={H} fill={`url(#${u("gridFade")})`} />
  </>
);


/* ── Feed: conversation floating up — speech bubbles, hearts and sparkles (animated) ── */

type BubbleKind = "heart" | "dots" | "smile" | "lines" | "thumbsUp" | "star" | "sprout" | "sun" | "photo" | "hug" | "laugh";

const HEART = (x: number, y: number, k: number) =>
  `M${x} ${y + 10 * k} C ${x} ${y + 10 * k} ${x - 11 * k} ${y + 3.5 * k} ${x - 11 * k} ${y - 3 * k} C ${x - 11 * k} ${y - 7 * k} ${x - 8 * k} ${y - 9.5 * k} ${x - 5 * k} ${y - 9.5 * k} C ${x - 2.8 * k} ${y - 9.5 * k} ${x - 1.2 * k} ${y - 8 * k} ${x} ${y - 6 * k} C ${x + 1.2 * k} ${y - 8 * k} ${x + 2.8 * k} ${y - 9.5 * k} ${x + 5 * k} ${y - 9.5 * k} C ${x + 8 * k} ${y - 9.5 * k} ${x + 11 * k} ${y - 7 * k} ${x + 11 * k} ${y - 3 * k} C ${x + 11 * k} ${y + 3.5 * k} ${x} ${y + 10 * k} ${x} ${y + 10 * k} Z`;

/** What a bubble carries, drawn in its 64 × 42 body (centre 32, 22). */
function BubbleContent({ kind, color, warm }: { kind: BubbleKind; color: string; warm: string }) {
  switch (kind) {
    case "heart":
      return <Path d={HEART(32, 21, 1.05)} fill={warm} opacity={0.85} />;
    case "hug":
      return (
        <>
          <Path d={HEART(26, 22, 0.78)} fill={warm} opacity={0.85} />
          <Path d={HEART(38, 20, 0.78)} fill="#fbbf24" opacity={0.85} />
        </>
      );
    case "dots":
      return (
        <>
          {[22, 32, 42].map((x, i) => (
            <Circle key={x} cx={x} cy={22} r={3.2} fill={color} opacity={0.55 + i * 0.15} />
          ))}
        </>
      );
    case "smile":
      return (
        <>
          <Circle cx={25} cy={18} r={2.6} fill={warm} opacity={0.9} />
          <Circle cx={39} cy={18} r={2.6} fill={warm} opacity={0.9} />
          <Path d="M22 25 Q32 34 42 25" stroke={warm} strokeWidth={2.6} strokeLinecap="round" fill="none" opacity={0.9} />
        </>
      );
    case "laugh":
      return (
        <>
          <Path d="M22 18 Q25 14 28 18 M36 18 Q39 14 42 18" stroke="#fbbf24" strokeWidth={2.4} strokeLinecap="round" fill="none" opacity={0.9} />
          <Path d="M21 23 H43 Q42 33 32 33 Q22 33 21 23 Z" fill="#fbbf24" opacity={0.85} />
        </>
      );
    case "lines":
      return (
        <>
          <Rect x={13} y={14} width={38} height={4} rx={2} fill={color} opacity={0.6} />
          <Rect x={13} y={24} width={26} height={4} rx={2} fill={color} opacity={0.4} />
        </>
      );
    case "thumbsUp":
      return <Path d="M24 33 V21 H20 V33 Z M27 33 H38 Q41 33 41.6 30 L43.5 22.5 Q44 20 41.5 20 H35 L36 14.5 Q36.5 11 33.5 11 L27 21 Z" fill={color} opacity={0.85} strokeLinejoin="round" />;
    case "star":
      return <Path d="M32 10 L35.3 18 L44 18.7 L37.4 24.3 L39.5 32.8 L32 28.3 L24.5 32.8 L26.6 24.3 L20 18.7 L28.7 18 Z" fill="#fbbf24" opacity={0.9} strokeLinejoin="round" />;
    case "sprout":
      return (
        <>
          <Path d="M32 34 V22" stroke="#4ade80" strokeWidth={2.4} strokeLinecap="round" />
          <Path d="M32 23 C 32 16 26 12 20 13 C 20 19 25 23 32 23 Z" fill="#4ade80" opacity={0.85} />
          <Path d="M32 21 C 32 15 37 11 44 12 C 44 18 39 21 32 21 Z" fill="#4ade80" opacity={0.65} />
        </>
      );
    case "sun":
      return (
        <>
          <Circle cx={32} cy={22} r={6.5} fill="#fbbf24" opacity={0.9} />
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i / 8) * Math.PI * 2;
            return <Line key={i} x1={32 + 9.5 * Math.cos(a)} y1={22 + 9.5 * Math.sin(a)} x2={32 + 13 * Math.cos(a)} y2={22 + 13 * Math.sin(a)} stroke="#fbbf24" strokeWidth={2.2} strokeLinecap="round" opacity={0.8} />;
          })}
        </>
      );
    case "photo":
      return (
        <>
          <Rect x={17} y={11} width={30} height={22} rx={4} stroke={color} strokeWidth={1.8} fill="none" opacity={0.75} />
          <Circle cx={39} cy={17.5} r={2.6} fill="#fbbf24" opacity={0.9} />
          <Path d="M19 31 L27 22 L32 27 L36 23 L45 31 Z" fill={color} opacity={0.6} />
        </>
      );
  }
}

/** A speech bubble holding a sign of conversation; `reply` puts the tail on the right. Drawn in a 64 × 54 box. */
function Bubble({ kind, color, warm, reply }: { kind: BubbleKind; color: string; warm: string; reply: boolean }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 64 54">
      <G transform={reply ? "translate(64 0) scale(-1 1)" : undefined}>
        <Path d="M12 2 H52 Q62 2 62 12 V32 Q62 42 52 42 H22 L11 52 L13 42 H12 Q2 42 2 32 V12 Q2 2 12 2 Z" fill={color} fillOpacity={0.1} stroke={color} strokeWidth={1.6} strokeOpacity={0.6} strokeLinejoin="round" />
      </G>
      <BubbleContent kind={kind} color={color} warm={warm} />
    </Svg>
  );
}

function SmallHeart({ color }: { color: string }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 24 24">
      <Path d="M12 21 C 12 21 2.5 15.2 2.5 8.6 C 2.5 5.6 4.9 3.5 7.6 3.5 C 9.5 3.5 10.9 4.6 12 6.1 C 13.1 4.6 14.5 3.5 16.4 3.5 C 19.1 3.5 21.5 5.6 21.5 8.6 C 21.5 15.2 12 21 12 21 Z" fill={color} />
    </Svg>
  );
}

/**
 * Things floating up the feed, coming up from just behind the top of the
 * "What's on your mind?" card — new posts and replies surfacing.
 *
 * The page title, subtitle and place chip fill the left of the header, so the
 * bubbles use the open space beside them, in four columns set wider apart
 * than a bubble. Each column holds one bubble at a time: a bubble waits for a
 * free column, prefers one whose neighbours are empty, and a column rests for
 * a moment after a bubble leaves it. So two bubbles never land on top of each
 * other, and side by side ones stop at different heights (the middle columns
 * stay below the subtitle; the right one rises up beside the Post button).
 *
 * Column: x (share of width), start y, rise.
 */
type Spot = { x: number; y: number; rise: number };
const COLUMNS: readonly Spot[] = [
  { x: 0.47, y: 232, rise: 97 },
  { x: 0.61, y: 232, rise: 66 },
  { x: 0.75, y: 232, rise: 100 },
  { x: 0.89, y: 232, rise: 122 },
];
/** How long a column stays empty after a bubble leaves it. */
const COLUMN_REST_MS = 1500;

/** Floaters that share the columns: [what, size, duration ms, first delay ms]. */
const RISERS: readonly (readonly [readonly BubbleKind[] | "smallHeart", number, number, number])[] = [
  [["heart", "thumbsUp", "sprout", "hug"], 42, 13000, 0],
  [["dots", "star", "photo", "laugh"], 40, 12000, 2500],
  [["smile", "sun", "heart", "lines"], 42, 13000, 5000],
  ["smallHeart", 14, 10000, 6500],
  [["lines", "hug", "thumbsUp", "star"], 40, 14000, 8000],
  [["sprout", "laugh", "dots", "heart"], 42, 12000, 10500],
];

/** Small hearts on the left, each in its own spot, only peeping up into the gap under the place chip. */
const PEEPERS: readonly (readonly [Spot, number, number, number])[] = [
  [{ x: 0.1, y: 225, rise: 48 }, 11, 9000, 1500],
  [{ x: 0.19, y: 225, rise: 42 }, 10, 9000, 7500],
  [{ x: 0.28, y: 225, rise: 46 }, 12, 9000, 4500],
];

/** Hands out free columns so floaters never share one. */
function useColumns() {
  const busy = useRef(new Map<number, number>()); // column → time it frees up (Infinity while in use)
  return useRef({
    take(avoid: number | null): number | null {
      const now = Date.now();
      const free = COLUMNS.map((_, c) => c).filter((c) => (busy.current.get(c) ?? 0) <= now);
      if (free.length === 0) return null;
      const used = (c: number) => (busy.current.get(c) ?? 0) > now;
      const score = (c: number) => (used(c - 1) ? 1 : 0) + (used(c + 1) ? 1 : 0) + (c === avoid ? 2 : 0);
      const best = Math.min(...free.map(score));
      const pick = free.filter((c) => score(c) === best);
      const c = pick[Math.floor(Math.random() * pick.length)]!;
      busy.current.set(c, Infinity);
      return c;
    },
    give(c: number) {
      busy.current.set(c, Date.now() + COLUMN_REST_MS);
    },
  }).current;
}

type Spots = { take: (avoid: number | null) => number | null; give: (c: number) => void };

/**
 * Something rising slowly with a gentle sway, fading in and out. Takes a column
 * for each trip (or always uses `spot`). Still, half-way up, under Reduce Motion.
 */
function Floater({ spot: fixed, spots, size, ms, delay, still, sway, children }: { spot?: Spot; spots?: Spots; size: number; ms: number; delay: number; still: boolean; sway: number; children: (pass: number) => ReactElement }) {
  const v = useRef(new Animated.Value(still ? 0.45 : 0)).current;
  const [pass, setPass] = useState(0);
  const [column, setColumn] = useState<number | null>(null);
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (fixed) {
      if (still) return;
      const native = Platform.OS !== "web";
      v.setValue(0);
      const anim = Animated.sequence([Animated.delay(pass === 0 ? delay : 600), Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: native })]);
      anim.start(({ finished }) => finished && setPass((p) => p + 1));
      return () => anim.stop();
    }
    if (!spots) return;
    let held: number | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let anim: Animated.CompositeAnimation | undefined;
    const launch = () => {
      held = spots.take(last.current);
      if (held === null) {
        if (!still) timer = setTimeout(launch, 700);
        return;
      }
      last.current = held;
      setColumn(held);
      if (still) return;
      const native = Platform.OS !== "web";
      v.setValue(0);
      anim = Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: native });
      anim.start(({ finished }) => {
        if (!finished) return;
        if (held !== null) spots.give(held);
        held = null;
        setPass((p) => p + 1);
      });
    };
    timer = setTimeout(launch, still ? 0 : pass === 0 ? delay : 600);
    return () => {
      clearTimeout(timer);
      anim?.stop();
      if (held !== null) spots.give(held);
    };
  }, [fixed, spots, delay, ms, still, v, pass]);
  const spot = fixed ?? (column === null ? null : COLUMNS[column]!);
  if (!spot) return null;
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [0, -spot.rise] });
  const translateX = v.interpolate({ inputRange: [0, 0.33, 0.66, 1], outputRange: [0, sway, -sway, 0] });
  const rotate = v.interpolate({ inputRange: [0, 0.5, 1], outputRange: ["-4deg", "4deg", "-2deg"] });
  const opacity = v.interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 1, 0.8, 0] });
  const h = size * (54 / 64);
  return (
    <Animated.View style={{ position: "absolute", left: `${spot.x * 100}%`, top: spot.y, width: size, height: h, marginLeft: -size / 2, opacity: still ? 0.7 : opacity, transform: [{ translateY }, { translateX }, { rotate }] }}>
      {children(pass)}
    </Animated.View>
  );
}

/** Specks of light drifting up through the page: x (share of width), start y, rise, size, duration, delay. */
const SPECKS = [
  [0.12, 560, 300, 5, 17000, 0],
  [0.3, 640, 380, 3, 21000, 4000],
  [0.52, 520, 260, 4, 15000, 9000],
  [0.7, 700, 420, 6, 24000, 2000],
  [0.86, 600, 330, 3, 19000, 7000],
  [0.42, 760, 460, 4, 26000, 12000],
  [0.94, 480, 240, 3, 16000, 5000],
] as const;

function Speck({ x, y, rise, size, ms, delay, color, still }: { x: number; y: number; rise: number; size: number; ms: number; delay: number; color: string; still: boolean }) {
  const v = useRef(new Animated.Value(still ? 0.5 : 0)).current;
  useEffect(() => {
    if (still) return;
    const native = Platform.OS !== "web";
    const anim = Animated.loop(Animated.sequence([Animated.delay(delay), Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: native }), Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: native })]));
    anim.start();
    return () => anim.stop();
  }, [delay, ms, still, v]);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [0, -rise] });
  const translateX = v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, size * 3, -size * 2] });
  const opacity = v.interpolate({ inputRange: [0, 0.2, 0.75, 1], outputRange: [0, still ? 0.4 : 0.75, 0.5, 0] });
  const halo = size * 4;
  return (
    <Animated.View style={{ position: "absolute", left: `${x * 100}%`, top: y, width: halo, height: halo, marginLeft: -halo / 2, marginTop: -halo / 2, alignItems: "center", justifyContent: "center", opacity, transform: [{ translateY }, { translateX }] }}>
      <View style={{ position: "absolute", width: halo, height: halo, borderRadius: halo / 2, backgroundColor: color, opacity: 0.14 }} />
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />
    </Animated.View>
  );
}

/**
 * The feed's background colour: a deep base that runs from night blue at the
 * top, through graphite, to a dusky plum at the bottom, with big soft pools of
 * colour drifting over it — sky blue and violet up top, the feed's green in
 * the middle, the warm "kindness" rose low down. Each pool drifts on its own
 * slow loop (25–40 s), so the colours shift gently. Cards stay charcoal.
 *
 * Pools: colour, centre x and y (share of the page), size (share of a phone's
 * width), strength, drift x and y (px), duration ms.
 */
const POOLS = [
  ["#0EA5E9", 0.85, 0.06, 1.5, 0.42, -60, 30, 30000],
  ["#7c3aed", 0.08, 0.12, 1.2, 0.3, 50, 40, 36000],
  ["#22C55E", 0.1, 0.5, 1.1, 0.13, 40, -50, 40000],
  ["#fb7185", 0.92, 0.88, 1.3, 0.17, -50, -30, 33000],
  ["#0EA5E9", 0.3, 1.02, 1.2, 0.16, 40, -20, 27000],
] as const;

function Pool({ color, x, y, size, strength, dx, dy, ms, box, still }: { color: string; x: number; y: number; size: number; strength: number; dx: number; dy: number; ms: number; box: { w: number; h: number }; still: boolean }) {
  const v = useRef(new Animated.Value(0)).current;
  const id = `pool${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  useEffect(() => {
    if (still) return;
    const native = Platform.OS !== "web";
    const ease = Easing.inOut(Easing.sin);
    const anim = Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 1, duration: ms / 2, easing: ease, useNativeDriver: native }), Animated.timing(v, { toValue: 0, duration: ms / 2, easing: ease, useNativeDriver: native })]));
    anim.start();
    return () => anim.stop();
  }, [ms, still, v]);
  // Sized from the page's area rather than its width, so a landscape phone or a
  // tablet gets pools the same size as a phone held upright, not one huge wash.
  const d = Math.sqrt(box.w * box.h) * 0.68 * size;
  const translateX = v.interpolate({ inputRange: [0, 1], outputRange: [0, dx] });
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [0, dy] });
  const scale = v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.08, 1] });
  return (
    <Animated.View style={{ position: "absolute", left: box.w * x - d / 2, top: box.h * y - d / 2, width: d, height: d, transform: [{ translateX }, { translateY }, { scale }] }}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id={id} cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={color} stopOpacity={strength} />
            <Stop offset="0.45" stopColor={color} stopOpacity={strength * 0.45} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx="50" cy="50" r="50" fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

function FeedGradient({ still }: { still: boolean }) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const id = `feedbase${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <View style={StyleSheet.absoluteFill} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 10 10" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0.35" y2="1">
            <Stop offset="0" stopColor="#0d1b2e" />
            <Stop offset="0.42" stopColor="#111318" />
            <Stop offset="0.75" stopColor="#121117" />
            <Stop offset="1" stopColor="#1a1120" />
          </LinearGradient>
        </Defs>
        <Rect width="10" height="10" fill={`url(#${id})`} />
      </Svg>
      {box ? POOLS.map(([color, x, y, size, strength, dx, dy, ms], i) => <Pool key={i} color={color} x={x} y={y} size={size} strength={strength} dx={dx} dy={dy} ms={ms} box={box} still={still} />) : null}
    </View>
  );
}

function FeedScene() {
  const { color, second } = areas.feed;
  const still = useReducedMotion();
  // Hearts and smiles in the warm "kindness" pink; bubbles in the feed's blue and green.
  const warm = "#fb7185";
  const spots = useColumns();
  return (
    <>
      <FeedGradient still={still} />
      {RISERS.map(([kinds, size, ms, delay], i) => (
        <Floater key={`r${i}`} spots={spots} size={size} ms={ms} delay={delay} still={still} sway={kinds === "smallHeart" ? 6 : 3}>
          {(pass) =>
            kinds === "smallHeart" ? (
              <SmallHeart color={pass % 3 === 2 ? "#fbbf24" : warm} />
            ) : (
              <Bubble kind={kinds[pass % kinds.length]!} color={(i + pass) % 2 ? second : color} warm={warm} reply={(i + pass) % 3 === 1} />
            )
          }
        </Floater>
      ))}
      {PEEPERS.map(([spot, size, ms, delay], i) => (
        <Floater key={`p${i}`} spot={spot} size={size} ms={ms} delay={delay} still={still} sway={4}>
          {(pass) => <SmallHeart color={(i + pass) % 3 === 2 ? "#fbbf24" : warm} />}
        </Floater>
      ))}
      {SPECKS.map(([sx, sy, srise, ssize, sms, sdelay], i) => (
        <Speck key={`s${i}`} x={sx} y={sy} rise={srise} size={ssize} ms={sms} delay={sdelay} color={i % 2 ? second : color} still={still} />
      ))}
    </>
  );
}

const SCENE_FOR: Record<Exclude<AreaName, "feed">, Scene> = {
  discover: constellation,
  search: constellation,
  notifications: pulse,
  profile: orbit,
  social: orbit,
  saved: orbit,
  messages: ripples,
  chat: ripples,
  events: confetti,
  petitions: stripes,
  campaigns: stripes,
  live: equalizer,
  library: equalizer,
  gratitude: sunburst,
  heroes: sunburst,
  money: sunburst,
  places: contours,
  progress: contours,
  journal: ruled,
  articles: ruled,
  settings: grid,
  admin: grid,
  danger: grid,
};

/** The scene behind a dark page. Decoration only: hidden from screen readers. */
export const DarkScene = memo(function DarkScene({ area }: { area: AreaName }) {
  const { color, second } = areas[area];
  const prefix = `scene${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const u = (name: string) => `${prefix}-${name}`;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: palettes.dark.ground, overflow: "hidden" }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      {area === "feed" ? (
        <FeedScene />
      ) : (
        <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMin slice">
          {SCENE_FOR[area](color, second, u)}
        </Svg>
      )}
    </View>
  );
});
