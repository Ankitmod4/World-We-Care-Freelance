/**
 * Design tokens — "Calm Glass".
 *
 * Colours mirror the web app's themes (worldwecare.com/src/lib/theming.ts)
 * so both apps look like one product. Only "sky" is filled in for now; the
 * other eleven web palettes drop into `themes` with the same shape later.
 *
 * Components read everything through `useTheme()`, never from hex literals.
 *
 * GLASS: cards are "faux glass" — a translucent fill, a light edge and a top
 * sheen over the AmbientBackground washes. Real blur (expo-blur) is reserved
 * for floating chrome (headers, tab bar, sheets). See src/ui/glass/.
 */

export type ColorScheme = "light" | "dark";
export type ThemeId = "sky";

const skyLight = {
  brand: "#1777b8",
  brandHover: "#005f9e",
  onBrand: "#ffffff",
  brandSoft: "#d6efff",
  brandTint: "#edf8ff",
  brandInk: "#005189",
  accent: "#c47131",
  onAccent: "#ffffff",
  accentSoft: "#ffe7d2",
  accentInk: "#863f00",
  surface: "#ffffff",
  surfaceMuted: "#f8fafc",
  surfaceHover: "#f1f5f9",
  border: "#e2e8f0",
  borderSoft: "#f1f5f9",
  borderStrong: "#c8d2df",
  text: "#0f172a",
  // Glass puts text over colour, so the two grey tones are a step deeper than the
  // web's slate-500 / #7e8da3 — the smallest change that keeps AA on every wash.
  textMuted: "#5a687c",
  textSubtle: "#74839a",
  /** Brand-coloured TEXT (links) on glass. The brand fill itself is too light for small text there. */
  brandText: "#005f9e",
  ground: "#f8fafc",
  // Status colours are NOT themed: an error re-hued to match a theme stops reading as an error.
  success: "#1f7a4d",
  onSuccess: "#ffffff",
  successSoft: "#e3f4ea",
  successInk: "#155f3b",
  warning: "#96650a",
  onWarning: "#ffffff",
  warningSoft: "#fbeed6",
  warningInk: "#7a5208",
  danger: "#c4342f",
  onDanger: "#ffffff",
  dangerSoft: "#fbe6e4",
  dangerInk: "#9c2621",
  /** Behind sheets/dialogs and the fade over photos (Ankit's value; white text sits on it). */
  scrim: "rgba(0,0,0,0.55)",
  scrimStrong: "rgba(0,0,0,0.88)",
  // Hero / brand gradient (auth header, primary gradient button). Blue-600 → teal-700: white text passes AA (5.2 / 5.5).
  heroStart: "#2563eb",
  heroEnd: "#0f766e",
  onHero: "#ffffff",
  onHeroMuted: "rgba(255,255,255,0.86)",
  onHeroSoft: "rgba(255,255,255,0.2)",
  // Floating circle buttons on header washes (Design.md §4) and on photos.
  // (Not the Calm Glass layers: those are `useTheme().glass`.)
  glass: "rgba(255,255,255,0.75)",
  glassOnMedia: "rgba(0,0,0,0.32)",
};

export type ThemeColors = typeof skyLight;

const skyDark: ThemeColors = {
  brand: "#5ca5e1",
  brandHover: "#7cbbf0",
  onBrand: "#13100d",
  brandSoft: "#133047",
  brandTint: "#132331",
  brandInk: "#92cbfb",
  accent: "#e69a64",
  onAccent: "#13100d",
  accentSoft: "#442916",
  accentInk: "#fcbf95",
  surface: "#161a26",
  surfaceMuted: "#1c2030",
  surfaceHover: "#232838",
  border: "#232838",
  borderSoft: "#1c2030",
  borderStrong: "#343a58",
  text: "#e2e8f0",
  // Lifted for the Figma "Calm feed · Dark" background, whose top is a
  // bright purple (#54367F after compositing). Values keep AA on a card
  // over the brightest point; see the contrast note in the Feed hand-off.
  textMuted: "#c9d2de",
  textSubtle: "#bcc6d4",
  brandText: "#a8d3f8",
  ground: "#0b0d14",
  success: "#5cbf8a",
  onSuccess: "#0f0d0b",
  successSoft: "#173026",
  successInk: "#9fe0bb",
  warning: "#d9a447",
  onWarning: "#0f0d0b",
  warningSoft: "#332813",
  warningInk: "#f0cf8f",
  danger: "#e8756d",
  onDanger: "#0f0d0b",
  dangerSoft: "#331a19",
  dangerInk: "#f4a49e",
  scrim: "rgba(0,0,0,0.6)",
  scrimStrong: "rgba(0,0,0,0.92)",
  heroStart: "#2563eb",
  heroEnd: "#0f766e",
  onHero: "#ffffff",
  onHeroMuted: "rgba(255,255,255,0.86)",
  onHeroSoft: "rgba(255,255,255,0.2)",
  glass: "rgba(255,255,255,0.08)",
  glassOnMedia: "rgba(0,0,0,0.32)",
};

/**
 * The glass layers. Contrast-checked: text ≥ 4.5:1, textMuted ≥ 4.5:1,
 * textSubtle ≥ 3:1 and brand ≥ 4.5:1 on `card` and `strong`, over the
 * strongest point of every wash below. Re-check if you raise a wash opacity
 * or lower a card alpha.
 */
export interface GlassTokens {
  /** Default card fill (glass.card). */
  card: string;
  /** Long text, forms, money (glass.strong). */
  strong: string;
  /** Tint laid over a real BlurView (glass.bar / glass.sheet). */
  barTint: string;
  /** Used instead of blur where blur is unavailable (Android without a blur target). */
  frost: string;
  /** The 1px "edge light" around glass (plain borders: inputs, chips). */
  edge: string;
  /** Gradient edge for glass panels: bright top-left catching the light → faint bottom-right. */
  edgeGradient: readonly [string, string];
  /** Top sheen gradient, top → transparent. */
  sheen: readonly [string, string];
  /** Hairline between rows inside a glass panel. */
  divider: string;
  /** Pressed-state fill on glass rows and buttons. */
  pressed: string;
  /**
   * How a `card` is drawn. "frost": white-ish translucent fill + gradient edge
   * light + sheen (light mode). "smoke": the dark card from the Figma file —
   * see `smoke` below.
   */
  recipe: "frost" | "smoke";
  /** The Figma post card (dark): only used when recipe is "smoke". */
  smoke?: {
    /**
     * A single colour = a solid, opaque card (also used for the "solid"
     * variant, since nothing shows through it); two colours = a translucent
     * top-left → bottom-right gradient.
     */
    fill: string | readonly [string, string];
    /**
     * 1px INSIDE stroke: a gradient (offset, colour) at `opacity`, running from
     * `start` to `end` as fractions of the card (Figma's gradient handles).
     */
    border: {
      stops: readonly (readonly [number, string])[];
      opacity: number;
      start: { x: number; y: number };
      end: { x: number; y: number };
    };
    /** Drop shadow as a CSS box-shadow, or none. */
    shadow?: string;
    radius: number;
  };
}

const glassLight: GlassTokens = {
  // 0.6: see-through enough for the washes to tint every card. Contrast was
  // re-checked at the strongest wash (see the note above GlassTokens).
  card: "rgba(255,255,255,0.6)",
  strong: "rgba(255,255,255,0.85)",
  barTint: "rgba(248,250,252,0.2)",
  frost: "rgba(255,255,255,0.92)",
  edge: "rgba(255,255,255,0.75)",
  edgeGradient: ["rgba(255,255,255,1)", "rgba(255,255,255,0.2)"],
  sheen: ["rgba(255,255,255,0.65)", "rgba(255,255,255,0)"],
  divider: "rgba(15,23,42,0.07)",
  pressed: "rgba(15,23,42,0.05)",
  recipe: "frost",
};

const glassDark: GlassTokens = {
  card: "rgba(22,26,38,0.42)",
  strong: "rgba(22,26,38,0.8)",
  barTint: "rgba(22,26,38,0.25)",
  frost: "rgba(22,26,38,0.94)",
  edge: "rgba(255,255,255,0.1)",
  edgeGradient: ["rgba(255,255,255,0.34)", "rgba(255,255,255,0.03)"],
  sheen: ["rgba(255,255,255,0.09)", "rgba(255,255,255,0)"],
  divider: "rgba(255,255,255,0.07)",
  pressed: "rgba(255,255,255,0.06)",
  recipe: "smoke",
  // Figma "Post_Card" export (Mobile/designs/Post_Card.svg): solid fill,
  // corner radius 18, no shadow, no transparency. Designer's corrections
  // over the export: fill #292536 (export: #30283F), stroke 1px #514563
  // (export: black).
  smoke: {
    fill: "#292536",
    border: {
      stops: [
        [0, "#514563"],
        [1, "#514563"],
      ],
      opacity: 1,
      start: { x: 0, y: 0 },
      end: { x: 1, y: 1 },
    },
    radius: 18,
  },
};
/**
 * Ambient background washes — the soft colour fields the glass sits on.
 * One per app area so each feels distinct but related (see the plan).
 * Each blob: centre (cx, cy) and radius r as fractions of the screen,
 * a colour key from ThemeColors, and its peak opacity.
 */
export type WashName = "brand" | "warm" | "tint" | "neutral";
export interface WashBlob {
  cx: number;
  cy: number;
  r: number;
  color: keyof ThemeColors;
  opacity: number;
}

const washes: Record<ColorScheme, Record<WashName, WashBlob[]>> = {
  light: {
    // Peaks: brand 0.28, accent 0.2. Raising either needs a contrast re-check.
    brand: [
      { cx: 0.0, cy: 0.02, r: 0.72, color: "brand", opacity: 0.28 },
      { cx: 1.0, cy: 0.32, r: 0.62, color: "accent", opacity: 0.2 },
      { cx: 0.12, cy: 0.72, r: 0.66, color: "brand", opacity: 0.2 },
      { cx: 0.92, cy: 1.02, r: 0.6, color: "accent", opacity: 0.14 },
    ],
    warm: [
      { cx: 0.95, cy: 0.0, r: 0.75, color: "accent", opacity: 0.22 },
      { cx: 0.0, cy: 0.45, r: 0.62, color: "brand", opacity: 0.14 },
      { cx: 0.85, cy: 0.95, r: 0.7, color: "accent", opacity: 0.16 },
    ],
    tint: [
      { cx: 0.15, cy: 0.0, r: 0.8, color: "brand", opacity: 0.2 },
      { cx: 0.9, cy: 0.6, r: 0.7, color: "brand", opacity: 0.12 },
    ],
    neutral: [{ cx: 0.5, cy: -0.1, r: 0.9, color: "borderStrong", opacity: 0.3 }],
  },
  dark: {
    // Peaks: brand 0.38, accent 0.24, brandInk 0.14 (a lighter blue glow).
    // Checked against the 0.42 dark card: textMuted stays ≥ 4.5 where blobs meet.
    brand: [
      { cx: 0.0, cy: 0.02, r: 0.72, color: "brand", opacity: 0.38 },
      { cx: 1.0, cy: 0.3, r: 0.62, color: "accent", opacity: 0.24 },
      { cx: 0.15, cy: 0.7, r: 0.6, color: "brandInk", opacity: 0.14 },
      { cx: 0.9, cy: 1.02, r: 0.66, color: "brand", opacity: 0.24 },
    ],
    warm: [
      { cx: 0.95, cy: 0.0, r: 0.75, color: "accent", opacity: 0.22 },
      { cx: 0.0, cy: 0.45, r: 0.62, color: "brand", opacity: 0.18 },
      { cx: 0.85, cy: 0.95, r: 0.7, color: "accent", opacity: 0.16 },
    ],
    tint: [
      { cx: 0.15, cy: 0.0, r: 0.8, color: "brand", opacity: 0.26 },
      { cx: 0.9, cy: 0.6, r: 0.7, color: "brandInk", opacity: 0.1 },
    ],
    neutral: [{ cx: 0.5, cy: -0.1, r: 0.9, color: "borderStrong", opacity: 0.35 }],
  },
};

/** Per-scheme colours of the default theme (Ankit's API; `useTheme().colors` is the live one). */
export const palettes: Record<ColorScheme, ThemeColors> = { light: skyLight, dark: skyDark };

export const themes: Record<ThemeId, Record<ColorScheme, { colors: ThemeColors; glass: GlassTokens }>> = {
  sky: {
    light: { colors: skyLight, glass: glassLight },
    dark: { colors: skyDark, glass: glassDark },
  },
};

/** "#rrggbb" + alpha → "rgba(r,g,b,a)". For fades that must match a theme colour exactly. */
export function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/**
 * A background copied layer-for-layer from a Figma frame. Coordinates are in
 * the frame's own units and the frame is stretched to the screen, so the
 * composition matches the design on any phone size.
 */
export interface WashScene {
  /** The Figma frame's size: every coordinate below is in these units. */
  frame: { w: number; h: number };
  /** The opaque colour underneath everything. */
  base: string;
  /** The frame's own gradient fill, drawn over `base` at `opacity`. */
  baseGradient?: {
    /** Colour stops, each with its own opacity, exactly as in the Figma gradient. */
    stops: { offset: number; color: string; opacity: number }[];
    /** Gradient line in frame units (Figma "userSpaceOnUse"). */
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    /** The layer's fill opacity, applied on top of the stop opacities. */
    opacity: number;
  };
  /** Radial-gradient ellipses, in paint order. */
  blobs: { cx: number; cy: number; rx: number; ry: number; color: string; opacity: number }[];
  /** A flat tint over the whole frame (the "Frosted glass veil"). */
  veil?: { color: string; opacity: number };
  /**
   * The scene's colour along its bottom edge, for the Android gesture-bar
   * strip under the app, so it continues the background instead of a white band.
   */
  bottomEdge: string;
}

/** Every Figma blob uses this falloff: stop offset → fraction of the blob's peak opacity. */
export const SCENE_BLOB_STOPS: readonly (readonly [number, number])[] = [
  [0, 1],
  [0.36, 0.72],
  [0.72, 0.23],
  [1, 0],
];

/**
 * Figma: "Calm feed · Dark", 360×800 (file JoqnryAQM04HPMr5r6eRZU), values
 * taken from the user's SVG export in Mobile/designs/, not eyeballed.
 *
 * One rectangle with a vertical gradient at 80% fill opacity, brightest at
 * the top: #7343B6 @80% → #574677 @30% (halfway) → #574677 @20%.
 * It is translucent, so in Figma the dark canvas (#1E1E1E) shows through it;
 * the app has no canvas, so `base` makes that colour explicit.
 *
 * Not copied: the layer's 2px "Layer blur" (stdDeviation 1). It only softens
 * the rectangle's outer edge, which here is the screen edge.
 */
const calmFeedDark: WashScene = {
  frame: { w: 360, h: 800 },
  base: "#1e1e1e",
  baseGradient: {
    stops: [
      { offset: 0, color: "#7343b6", opacity: 0.8 },
      { offset: 0.5, color: "#574677", opacity: 0.3 },
      { offset: 1, color: "#574677", opacity: 0.2 },
    ],
    x1: 180,
    y1: 0,
    x2: 180,
    y2: 800,
    opacity: 0.8,
  },
  blobs: [],
  // The gradient's last row over #1E1E1E (computed: #574677 at 0.2 × 0.8
  // over #1E1E1E = #27242C), so the gesture-bar strip continues it seamlessly.
  bottomEdge: "#27242c",
};

const scenes: Partial<Record<ColorScheme, Partial<Record<WashName, WashScene>>>> = {
  dark: { brand: calmFeedDark },
};

/** A Figma-exact scene for this area, if one exists; otherwise use washFor's blobs. */
export function sceneFor(scheme: ColorScheme, name: WashName): WashScene | undefined {
  return scenes[scheme]?.[name];
}

export function washFor(scheme: ColorScheme, name: WashName): WashBlob[] {
  return washes[scheme][name];
}

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

/**
 * Corner radii. Ankit's names (used across the app's ~150 screens) with the
 * same values as the web (globals.css --radius-*): 6 · 10 · 14 · 20 · 28.
 */
export const radius = { sm: 6, md: 10, lg: 14, xl: 20, xxl: 28, pill: 999 } as const;

/**
 * Type scale. Shared names keep Ankit's values (his screens are laid out with
 * them); `display`, `subheading`, `bodySmall` and `eyebrow` are Calm Glass
 * additions.
 */
export const typography = {
  display: { fontSize: 32, lineHeight: 38, fontWeight: "700", letterSpacing: -0.8 },
  title: { fontSize: 28, lineHeight: 34, fontWeight: "700" },
  /** Page title (Design.md §3): 24/30 bold, ends with an emoji. */
  page: { fontSize: 24, lineHeight: 30, fontWeight: "700" },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: "600" },
  /** Section title: 18/23 bold. */
  section: { fontSize: 18, lineHeight: 23, fontWeight: "700" },
  subheading: { fontSize: 17, lineHeight: 23, fontWeight: "600", letterSpacing: -0.2 },
  /** Card title: 16/21 bold. */
  cardTitle: { fontSize: 16, lineHeight: 21, fontWeight: "700" },
  body: { fontSize: 16, lineHeight: 23, fontWeight: "400" },
  bodySmall: { fontSize: 14.5, lineHeight: 21, fontWeight: "400" },
  label: { fontSize: 14, lineHeight: 19, fontWeight: "600" },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: "400" },
  /** Micro label: 11 bold, used UPPERCASE with letter spacing. */
  micro: { fontSize: 11, lineHeight: 14, fontWeight: "700", letterSpacing: 0.7 },
  eyebrow: { fontSize: 11, lineHeight: 14, fontWeight: "700", letterSpacing: 0.9, textTransform: "uppercase" },
} as const;

/**
 * Feature-area palettes (Design.md §2), in World We Care colours.
 *  - color:  vivid tone for washes, chips, icons and tints (+ alpha suffixes)
 *  - strong: fill behind white text (≥ 4.5:1 with white)
 *  - deep:   end of the button gradient
 *  - second: second colour of the header wash
 */
export interface AreaPalette {
  color: string;
  strong: string;
  deep: string;
  second: string;
  emoji: string;
}

export const areas = {
  profile: { color: "#0EA5E9", strong: "#0369A1", deep: "#075985", second: "#8B5CF6", emoji: "🙂" },
  social: { color: "#8B5CF6", strong: "#7C3AED", deep: "#5B21B6", second: "#EC4899", emoji: "🤝" },
  notifications: { color: "#F59E0B", strong: "#B45309", deep: "#92400E", second: "#FB7185", emoji: "🔔" },
  progress: { color: "#22C55E", strong: "#15803D", deep: "#166534", second: "#14B8A6", emoji: "🌱" },
  journal: { color: "#6366F1", strong: "#4F46E5", deep: "#3730A3", second: "#F59E0B", emoji: "📓" },
  saved: { color: "#F43F5E", strong: "#E11D48", deep: "#9F1239", second: "#8B5CF6", emoji: "🔖" },
  search: { color: "#06B6D4", strong: "#0E7490", deep: "#155E75", second: "#6366F1", emoji: "🔎" },
  settings: { color: "#64748B", strong: "#475569", deep: "#334155", second: "#0EA5E9", emoji: "⚙️" },
  danger: { color: "#EF4444", strong: "#DC2626", deep: "#991B1B", second: "#F97316", emoji: "⚠️" },
  // Admin console + catalog areas (admin-content.md)
  admin: { color: "#6366F1", strong: "#4338CA", deep: "#312E81", second: "#0EA5E9", emoji: "🛠️" },
  events: { color: "#14B8A6", strong: "#0F766E", deep: "#115E59", second: "#FB7185", emoji: "📅" },
  live: { color: "#FB7185", strong: "#E11D48", deep: "#9F1239", second: "#8B5CF6", emoji: "🎥" },
  places: { color: "#22C55E", strong: "#15803D", deep: "#166534", second: "#0EA5E9", emoji: "📍" },
  campaigns: { color: "#EC4899", strong: "#BE185D", deep: "#831843", second: "#F59E0B", emoji: "📣" },
  petitions: { color: "#F59E0B", strong: "#B45309", deep: "#78350F", second: "#EF4444", emoji: "📜" },
  // Member content (content.md)
  articles: { color: "#3B82F6", strong: "#1D4ED8", deep: "#1E3A8A", second: "#14B8A6", emoji: "📰" },
  library: { color: "#A855F7", strong: "#7E22CE", deep: "#581C87", second: "#F43F5E", emoji: "🎬" },
  discover: { color: "#F97316", strong: "#C2410C", deep: "#9A3412", second: "#EC4899", emoji: "🧭" },
  // Community feed (feed.md)
  feed: { color: "#0EA5E9", strong: "#0369A1", deep: "#0C4A6E", second: "#22C55E", emoji: "💬" },
  gratitude: { color: "#EAB308", strong: "#A16207", deep: "#713F12", second: "#F97316", emoji: "🙏" },
  // Messaging & live (messaging-live.md)
  chat: { color: "#10B981", strong: "#047857", deep: "#064E3B", second: "#0EA5E9", emoji: "💬" },
  messages: { color: "#6366F1", strong: "#4338CA", deep: "#312E81", second: "#EC4899", emoji: "✉️" },
  // Places & money (places-money.md)
  heroes: { color: "#F97316", strong: "#C2410C", deep: "#7C2D12", second: "#EAB308", emoji: "🦸" },
  money: { color: "#16A34A", strong: "#15803D", deep: "#14532D", second: "#0EA5E9", emoji: "💚" },
} as const satisfies Record<string, AreaPalette>;

export type AreaName = keyof typeof areas;

/** Status colours (Design.md §2), shown as text/dots on a "22" tint. */
export const statusColors = {
  success: "#16A34A",
  warning: "#D97706",
  danger: "#DC2626",
  neutral: "#64748B",
  gold: "#B45309",
} as const;

/** Appends a two-digit hex alpha to a #RRGGBB colour, e.g. alpha(c, "1F"). */
export function alpha(hex: string, suffix: string): string {
  return `${hex}${suffix}`;
}

export type TypographyVariant = keyof typeof typography;

/** RN `boxShadow` strings (new architecture). Tinted per scheme like the web's --shadow-tint. */
export const shadows: Record<ColorScheme, { card: string; elevated: string; brand: string }> = {
  light: {
    card: "0px 1px 2px rgba(15,23,42,0.04), 0px 6px 16px rgba(15,23,42,0.06)",
    elevated: "0px 2px 4px rgba(15,23,42,0.05), 0px 16px 40px rgba(15,23,42,0.12)",
    brand: "0px 6px 20px rgba(23,119,184,0.28)",
  },
  dark: {
    card: "0px 1px 2px rgba(0,0,0,0.3), 0px 6px 16px rgba(0,0,0,0.35)",
    elevated: "0px 2px 4px rgba(0,0,0,0.35), 0px 16px 40px rgba(0,0,0,0.55)",
    brand: "0px 6px 20px rgba(92,165,225,0.22)",
  },
};

/** Short, gentle motion. Matches the web's easing cubic-bezier(0.4, 0, 0.2, 1). */
export const motion = {
  fast: 160,
  normal: 220,
  slow: 320,
  easing: [0.4, 0, 0.2, 1] as const,
  /** Long-press before the reaction picker opens (same as the web). */
  longPressMs: 350,
} as const;
