import { memo } from "react";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { useTheme } from "@/theme";

/**
 * The app's icon set — the web's own icons (worldwecare.com/src/components/site/nav-icons.tsx)
 * plus the action icons the mobile screens need, drawn the same way:
 * 24×24 grid, 1.7 stroke, round caps and joins, one colour.
 *
 * Icons whose name ends in "Fill" (and "more", "play") are solid.
 */
type Shape =
  | { t: "path"; d: string }
  | { t: "circle"; cx: number; cy: number; r: number }
  | { t: "rect"; x: number; y: number; w: number; h: number; rx: number };

const p = (d: string): Shape => ({ t: "path", d });
const c = (cx: number, cy: number, r: number): Shape => ({ t: "circle", cx, cy, r });
const r = (x: number, y: number, w: number, h: number, rx: number): Shape => ({ t: "rect", x, y, w, h, rx });

const HEART = "M12 20s-7.5-4.6-7.5-10A4.5 4.5 0 0112 6.2a4.5 4.5 0 017.5 3.8c0 5.4-7.5 10-7.5 10z";
const BOOKMARK = "M6 4h12v16.5l-6-4.5-6 4.5V4z";
const CHAT = "M4 6.5A2.5 2.5 0 016.5 4h11A2.5 2.5 0 0120 6.5v7a2.5 2.5 0 01-2.5 2.5H9l-5 4v-4H6.5A2.5 2.5 0 014 13.5v-7z";

const ICONS = {
  // ── from the web (nav-icons.tsx) ──
  home: [p("M3.5 10.5L12 4l8.5 6.5V19a1 1 0 01-1 1h-4.5v-5.5h-6V20H4.5a1 1 0 01-1-1v-8.5z")],
  live: [
    c(12, 12, 2.5),
    p("M8.2 8.2a5.4 5.4 0 000 7.6M15.8 8.2a5.4 5.4 0 010 7.6"),
    p("M5.4 5.4a9.3 9.3 0 000 13.2M18.6 5.4a9.3 9.3 0 010 13.2"),
  ],
  card: [r(3, 6, 18, 12.5, 2.5), p("M3 10.5h18"), p("M6.5 15h3")],
  search: [c(10.5, 10.5, 6), p("M15 15l4.5 4.5")],
  compass: [c(12, 12, 8.5), p("M15.2 8.8l-1.9 4.5-4.5 1.9 1.9-4.5 4.5-1.9z")],
  chat: [p(CHAT)],
  calendar: [r(3.5, 5, 17, 15, 2.5), p("M3.5 9.5h17M8.5 3.5v3M15.5 3.5v3")],
  pin: [p("M12 20.5s6.5-5.6 6.5-10.7A6.5 6.5 0 105.5 9.8C5.5 14.9 12 20.5 12 20.5z"), c(12, 9.8, 2.4)],
  megaphone: [p("M5 9.5v4A1.5 1.5 0 006.5 15H8.5l7.5 4V6L8.5 9.5H6.5A1.5 1.5 0 005 11z"), p("M8.5 15v4")],
  petition: [
    p("M6 3.5h8.5L18 7v13.5H6V3.5z"),
    p("M14 3.5V7h4"),
    p("M9 16.5c1.2-1.6 2-2.4 2.6-2.4.9 0 .5 2.2 1.4 2.2.6 0 1-.7 2-1.8"),
  ],
  article: [
    p("M6 3.5h8.5L19 8v12.5a1 1 0 01-1 1H6a1 1 0 01-1-1v-16a1 1 0 011-1z"),
    p("M14 3.5V8h4.5M8.5 12.5h7M8.5 16h4.5"),
  ],
  clip: [r(3, 6, 13, 12, 2.5), p("M16 11l5-2.75v7.5L16 13")],
  heart: [p(HEART)],
  mail: [r(3.25, 5.5, 17.5, 13, 2.5), p("M4 7.5l8 5 8-5")],
  bookmark: [p(BOOKMARK)],
  journal: [p("M6.5 3.5h11a1 1 0 011 1v15a1 1 0 01-1 1h-11a2 2 0 01-2-2v-13a2 2 0 012-2z"), p("M4.5 17.5h13")],
  spark: [
    p("M12 3.5l1.7 4.8 4.8 1.7-4.8 1.7L12 16.5l-1.7-4.8-4.8-1.7 4.8-1.7L12 3.5z"),
    p("M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8z"),
  ],
  star: [p("M12 3.6l2.55 5.17 5.7.83-4.12 4.02.97 5.68L12 16.6l-5.1 2.68.97-5.68-4.12-4.02 5.7-.83L12 3.6z")],
  bell: [p("M6.5 9.5a5.5 5.5 0 0111 0c0 3.2.8 4.7 1.5 5.5H5c.7-.8 1.5-2.3 1.5-5.5z"), p("M10 18.5a2 2 0 004 0")],
  globe: [
    c(12, 12, 8.5),
    p("M3.5 12h17"),
    p("M12 3.5c2.2 2.3 3.4 5.3 3.4 8.5S14.2 18.2 12 20.5c-2.2-2.3-3.4-5.3-3.4-8.5S9.8 5.8 12 3.5z"),
  ],
  settings: [
    c(12, 12, 3.2),
    p(
      "M19.4 15a1.6 1.6 0 00.32 1.77l.06.06a2 2 0 01-2.83 2.83l-.06-.06a1.6 1.6 0 00-1.77-.32 1.6 1.6 0 00-1 1.47V21a2 2 0 01-4 0v-.11a1.6 1.6 0 00-1.05-1.46 1.6 1.6 0 00-1.77.32l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.6 1.6 0 004.6 15a1.6 1.6 0 00-1.47-1H3a2 2 0 010-4h.11A1.6 1.6 0 004.6 8.9a1.6 1.6 0 00-.33-1.77l-.06-.06a2 2 0 012.83-2.83l.06.06a1.6 1.6 0 001.77.33H9a1.6 1.6 0 001-1.47V3a2 2 0 014 0v.11a1.6 1.6 0 001 1.47 1.6 1.6 0 001.77-.33l.06-.06a2 2 0 012.83 2.83l-.06.06a1.6 1.6 0 00-.33 1.77V9a1.6 1.6 0 001.47 1H21a2 2 0 010 4h-.11a1.6 1.6 0 00-1.47 1z",
    ),
  ],
  user: [c(12, 8.5, 3.5), p("M4.5 20c0-3.6 3.4-6.5 7.5-6.5s7.5 2.9 7.5 6.5")],

  // ── mobile action icons, same drawing rules ──
  comment: [p(CHAT)],
  plus: [p("M12 5v14M5 12h14")],
  close: [p("M6 6l12 12M18 6L6 18")],
  check: [p("M5 12.5l4.5 4.5L19 7.5")],
  chevronLeft: [p("M14.5 5.5L8 12l6.5 6.5")],
  chevronRight: [p("M9.5 5.5L16 12l-6.5 6.5")],
  chevronDown: [p("M5.5 9.5L12 16l6.5-6.5")],
  image: [r(3.5, 4.5, 17, 15, 2.5), c(9, 10, 1.8), p("M4.5 17.5l4.5-4 3.5 3 3.5-3.5 3.5 3")],
  video: [r(3, 6, 13, 12, 2.5), p("M16 11l5-2.75v7.5L16 13")],
  send: [p("M4.5 12L20 4.5 13.5 20l-2.2-6.3L4.5 12z"), p("M11.3 13.7L20 4.5")],
  lock: [r(5, 10.5, 14, 10, 2.5), p("M8.5 10.5V8a3.5 3.5 0 017 0v2.5")],
  eye: [p("M2.6 12S6.2 6 12 6s9.4 6 9.4 6-3.6 6-9.4 6-9.4-6-9.4-6z"), c(12, 12, 2.9)],
  mask: [
    p("M4 8.5c2.7-1.3 5.3-1.6 8-1.6s5.3.3 8 1.6c0 5.2-2.8 8.6-5.3 8.6-1.4 0-2-1.5-2.7-1.5s-1.3 1.5-2.7 1.5C6.8 17.1 4 13.7 4 8.5z"),
    p("M8 11.3h2M14 11.3h2"),
  ],
  flag: [p("M5.5 20.5V4.5"), p("M5.5 5h11l-2 4 2 4h-11")],
  trash: [p("M4.5 7h15M10 7V5h4v2"), p("M6.5 7l1 12.5a1 1 0 001 .9h7a1 1 0 001-.9l1-12.5"), p("M10 11v5.5M14 11v5.5")],
  block: [c(12, 12, 8), p("M6.4 6.4l11.2 11.2")],
  bold: [p("M7.5 5h5.5a3.5 3.5 0 010 7H7.5zM7.5 12h6.5a3.5 3.5 0 010 7H7.5z")],
  italic: [p("M14 5h-4M14 19h-4M13.5 5l-3 14")],
  strike: [p("M5 12h14"), p("M16 7.5c-.6-1.6-2.1-2.5-4-2.5-2.4 0-4 1.3-4 3.2 0 1.5 1 2.5 3 3.3M8 16.5c.6 1.6 2.1 2.5 4 2.5 2.4 0 4-1.3 4-3.2 0-.6-.2-1.2-.5-1.6")],
  refresh: [p("M19.5 12a7.5 7.5 0 11-2.2-5.3"), p("M19.5 4.5v4.5H15")],

  // ── solid icons ──
  heartFill: [p(HEART)],
  bookmarkFill: [p(BOOKMARK)],
  more: [c(5.5, 12, 1.8), c(12, 12, 1.8), c(18.5, 12, 1.8)],
  play: [p("M8 5.5v13a.8.8 0 001.2.7l10.4-6.5a.8.8 0 000-1.4L9.2 4.8A.8.8 0 008 5.5z")],
} satisfies Record<string, Shape[]>;

export type IconName = keyof typeof ICONS;

const SOLID = new Set<IconName>(["heartFill", "bookmarkFill", "more", "play"]);

export interface IconProps {
  name: IconName;
  size?: number;
  /** Defaults to the theme's text colour. */
  color?: string;
  strokeWidth?: number;
}

export const Icon = memo(function Icon({ name, size = 22, color, strokeWidth = 1.7 }: IconProps) {
  const { colors } = useTheme();
  const tint = color ?? colors.text;
  const solid = SOLID.has(name);
  const common = solid
    ? { fill: tint, stroke: "none" as const }
    : {
        fill: "none" as const,
        stroke: tint,
        strokeWidth,
        strokeLinecap: "round" as const,
        strokeLinejoin: "round" as const,
      };

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      {ICONS[name].map((s, i) =>
        s.t === "path" ? (
          <Path key={i} d={s.d} {...common} />
        ) : s.t === "circle" ? (
          <Circle key={i} cx={s.cx} cy={s.cy} r={s.r} {...common} />
        ) : (
          <Rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.rx} {...common} />
        ),
      )}
    </Svg>
  );
});
