/**
 * Design tokens. Light mode mirrors the web app's default "Sky" theme
 * (worldwecare.com/src/lib/theming.ts) so both apps look like one product;
 * dark mode is the app's own "Graphite" palette.
 * Components read colours from `useTheme()`, never from hex literals.
 */
const sky = {
  light: {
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
    textMuted: "#64748b",
    textSubtle: "#7e8da3",
    ground: "#f8fafc",
    success: "#1f7a4d",
    successSoft: "#e3f4ea",
    warning: "#96650a",
    warningSoft: "#fbeed6",
    danger: "#c4342f",
    onDanger: "#ffffff",
    dangerSoft: "#fbe6e4",
    dangerInk: "#9c2621",
    // Hero / brand gradient (auth header, primary gradient button). Blue-600 → teal-700: white text passes AA (5.2 / 5.5).
    heroStart: "#2563eb",
    heroEnd: "#0f766e",
    onHero: "#ffffff",
    onHeroMuted: "rgba(255,255,255,0.86)",
    onHeroSoft: "rgba(255,255,255,0.2)",
    // Floating circle buttons on header washes (Design.md §4) and on photos.
    glass: "rgba(255,255,255,0.75)",
    glassOnMedia: "rgba(0,0,0,0.32)",
    scrim: "rgba(0,0,0,0.55)",
    /** Bottom of a photo scrim (Design.md §4: transparent → rgba(0,0,0,0.85–0.9)). */
    scrimStrong: "rgba(0,0,0,0.88)",
    /** Design.md role aliases: `bg` = page ground, `surfaceAlt` = wells / tracks. */
    bg: "#f8fafc",
    surfaceAlt: "#f8fafc",
    /** Keyboard focus ring (web). */
    focusRing: "#1777b8",
    /** Shadow colour, only used with `elevation`. */
    shadow: "#0f172a",
  },
  // "Graphite": neutral charcoal greys, blue and amber highlights, so each
  // page's coloured icons stand out (client's choice, Dec 2026).
  dark: {
    brand: "#4da3ff",
    brandHover: "#79baff",
    onBrand: "#06101c",
    brandSoft: "#16314f",
    brandTint: "#14202e",
    brandInk: "#a8d1ff",
    accent: "#ffb547",
    onAccent: "#1c1204",
    accentSoft: "#3d2c10",
    accentInk: "#ffd593",
    surface: "#1c1c1f",
    surfaceMuted: "#242428",
    surfaceHover: "#2c2c31",
    border: "#2e2e34",
    borderSoft: "#242428",
    borderStrong: "#46464f",
    text: "#f4f4f5",
    textMuted: "#b4b4bd",
    textSubtle: "#9a9aa4",
    ground: "#111113",
    success: "#4ade80",
    successSoft: "#14301f",
    warning: "#fbbf24",
    warningSoft: "#382b0d",
    danger: "#ff6b6b",
    onDanger: "#1a0606",
    dangerSoft: "#3d1717",
    dangerInk: "#ffaaaa",
    heroStart: "#2563eb",
    heroEnd: "#7c3aed",
    bg: "#111113",
    surfaceAlt: "#242428",
    focusRing: "#a8d1ff",
    onHero: "#ffffff",
    onHeroMuted: "rgba(255,255,255,0.88)",
    onHeroSoft: "rgba(255,255,255,0.2)",
    glass: "rgba(255,255,255,0.08)",
    glassOnMedia: "rgba(0,0,0,0.32)",
    scrim: "rgba(0,0,0,0.6)",
    scrimStrong: "rgba(0,0,0,0.9)",
    shadow: "#000000",
  },
} as const;

export type ColorScheme = "light" | "dark";
export type ThemeColors = { [K in keyof typeof sky.light]: string };

export const palettes: Record<ColorScheme, ThemeColors> = sky;

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

/**
 * Corner radii (Design.md §3): pill 999 (pills, chips, segmented controls),
 * lg 14 (buttons, inputs, stat tiles), card 18 (cards, empty states; 16–22),
 * tile 12 (small tiles, thumbnails, swatches, date tiles).
 */
export const radius = { sm: 6, md: 10, tile: 12, lg: 14, card: 18, xl: 20, xxl: 28, pill: 999 } as const;

/** Minimum touch target (Design.md §14). Use `hitSlopFor(size)` on smaller controls. */
export const MIN_TOUCH = 44;

/** Even hit-slop that grows a `size`-pt control to at least 44pt. */
export function hitSlopFor(size: number): number {
  return Math.max(0, Math.ceil((MIN_TOUCH - size) / 2));
}

/** Emoji sizes used on cards, tiles, empty states and heroes (see `Emoji`). */
export const emojiSize = { xs: 12, sm: 16, md: 20, lg: 26, xl: 40, xxl: 48 } as const;

/**
 * Motion (Design.md §12): calm, slow, optional. Entrances fade + rise 16 over
 * ~450ms; press feedback scales 0.96–0.99. Respect Reduce Motion
 * (`useReducedMotion()`) and use the native driver for opacity / transform.
 */
export const motion = {
  duration: { fast: 150, base: 250, entrance: 450, twinkle: 1200, toast: 3200 },
  rise: 16,
  pressScale: { button: 0.98, card: 0.985, pill: 0.97, icon: 0.96 },
  disabledOpacity: 0.55,
} as const;

/**
 * Elevation. Design.md is flat (1px borders, no card shadows); shadows are only
 * for things that float over content: toasts, sheets, floating buttons.
 * Pair with `shadowColor: colors.shadow`.
 */
export const elevation = {
  none: { shadowOpacity: 0, shadowRadius: 0, shadowOffset: { width: 0, height: 0 }, elevation: 0 },
  sm: { shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  md: { shadowOpacity: 0.2, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  lg: { shadowOpacity: 0.3, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
} as const;

/** Opacity suffixes for `alpha(color, tint.x)` (Design.md §2). */
export const tint = {
  /** Very soft background wash (0D–14). */
  wash: "0D",
  washStrong: "14",
  /** Empty-state fill. */
  empty: "0F",
  /** Inactive chip fill. */
  chip: "12",
  /** Small action pill fill. */
  action: "1A",
  /** Tinted pill / icon-square background (1F–26). */
  pill: "1F",
  pillStrong: "26",
  /** Status pill background. */
  status: "22",
  /** Tinted border (40–55). */
  border: "40",
  borderStrong: "55",
  /** Dashed empty-state border. */
  dashed: "66",
  /** Pressed card border. */
  pressed: "AA",
} as const;

export const typography = {
  title: { fontSize: 28, lineHeight: 34, fontWeight: "700" },
  /** Page title (Design.md §3): 24/30 bold. */
  page: { fontSize: 24, lineHeight: 30, fontWeight: "700" },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: "600" },
  /** Section title: 18/23 bold. */
  section: { fontSize: 18, lineHeight: 23, fontWeight: "700" },
  /** Card title: 16/21 bold. */
  cardTitle: { fontSize: 16, lineHeight: 21, fontWeight: "700" },
  body: { fontSize: 16, lineHeight: 23, fontWeight: "400" },
  label: { fontSize: 14, lineHeight: 19, fontWeight: "600" },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: "400" },
  /** Micro label: 11 bold, used UPPERCASE with letter spacing. */
  micro: { fontSize: 11, lineHeight: 14, fontWeight: "700", letterSpacing: 0.7 },
  /** Hero title on a photo / gradient (22–27 bold white; never truncate). */
  hero: { fontSize: 24, lineHeight: 30, fontWeight: "700" },
  /** Empty-state title: 17 bold. */
  emptyTitle: { fontSize: 17, lineHeight: 22, fontWeight: "700" },
  /** Stat value (16–22 bold); add fontVariant ["tabular-nums"]. */
  stat: { fontSize: 18, lineHeight: 22, fontWeight: "700" },
  /** Lede / summary / pull quote: 17 italic. */
  lede: { fontSize: 17, lineHeight: 25, fontWeight: "400", fontStyle: "italic" },
  /** Form field label: 13 semibold, shown muted. */
  fieldLabel: { fontSize: 13, lineHeight: 18, fontWeight: "600" },
  /** Chip / small action pill label: 13 bold. */
  chip: { fontSize: 13, lineHeight: 18, fontWeight: "700" },
  /** Status / badge pill label: 11 bold. */
  pill: { fontSize: 11, lineHeight: 14, fontWeight: "700" },
  /** Divided group heading: 12 bold, UPPERCASE, letter-spaced. */
  group: { fontSize: 12, lineHeight: 16, fontWeight: "700", letterSpacing: 0.7 },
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
  campaigns: { color: "#2F7BF6", strong: "#1D4ED8", deep: "#1E3A8A", second: "#F97316", emoji: "📣" },
  petitions: { color: "#F59E0B", strong: "#B45309", deep: "#78350F", second: "#EF4444", emoji: "📜" },
  // Member content (content.md)
  articles: { color: "#3B82F6", strong: "#1D4ED8", deep: "#1E3A8A", second: "#14B8A6", emoji: "📰" },
  library: { color: "#A855F7", strong: "#7E22CE", deep: "#581C87", second: "#F43F5E", emoji: "🎬" },
  discover: { color: "#F97316", strong: "#C2410C", deep: "#9A3412", second: "#EC4899", emoji: "🧭" },
  // Community feed (feed.md)
  feed: { color: "#0EA5E9", strong: "#0369A1", deep: "#0C4A6E", second: "#22C55E", emoji: "💬" },
  gratitude: { color: "#EAB308", strong: "#A16207", deep: "#713F12", second: "#F97316", emoji: "💛" },
  // Messaging & live (messaging-live.md)
  chat: { color: "#10B981", strong: "#047857", deep: "#064E3B", second: "#0EA5E9", emoji: "💬" },
  messages: { color: "#6366F1", strong: "#4338CA", deep: "#312E81", second: "#EC4899", emoji: "✉️" },
  // Places & money (places-money.md)
  heroes: { color: "#F97316", strong: "#C2410C", deep: "#7C2D12", second: "#EAB308", emoji: "🦸" },
  money: { color: "#16A34A", strong: "#15803D", deep: "#14532D", second: "#0EA5E9", emoji: "💚" },
} as const satisfies Record<string, AreaPalette>;

export type AreaName = keyof typeof areas;

/**
 * Preview swatch per website theme (the light-mode brand colour of each theme
 * in worldwecare.com/src/lib/theming.ts), for the Appearance picker.
 */
export const themeSwatches = {
  sky: "#1777b8",
  grounded: "#008974",
  dusk: "#6b64ba",
  meadow: "#298646",
  ember: "#a75c00",
  plum: "#8e57a5",
  rose: "#af4c60",
  slate: "#5c7588",
  apricot: "#ba6f5c",
  citron: "#8e894a",
  lagoon: "#1d97a3",
  mulberry: "#af6d97",
} as const;

/** Reaction colours, readable on both schemes. Keyed by the stored emoji. */
export const reactionColors: Readonly<Record<string, string>> = {
  "👍": "#0EA5E9",
  "❤️": "#F43F5E",
  "🤗": "#EC4899",
  "🫂": "#EC4899",
  "💪": "#F97316",
  "🌟": "#EAB308",
  "🎉": "#EAB308",
  "🙋": "#22C55E",
  "🙏": "#8B5CF6",
  "😢": "#6366F1",
};

export type ThemeSwatchId = keyof typeof themeSwatches;

/** Status colours (Design.md §2), shown as text/dots on a "22" tint. */
export const statusColors = {
  success: "#16A34A",
  warning: "#D97706",
  danger: "#DC2626",
  neutral: "#64748B",
  gold: "#B45309",
} as const;

/**
 * Readable text versions of the status colours, per scheme (AA on `surface`
 * and on a "22" status tint). The fills above stay for dots, borders and
 * tints; use these for status *text* (`useStatusColors().text`).
 */
export const statusText = {
  light: { success: "#15803D", warning: "#B45309", danger: "#B91C1C", neutral: "#475569", gold: "#B45309" },
  dark: { success: "#4ADE80", warning: "#FBBF24", danger: "#F87171", neutral: "#94A3B8", gold: "#FBBF24" },
} as const satisfies Record<ColorScheme, Record<keyof typeof statusColors, string>>;

/** Readable status text colour for a status fill (other colours pass through). */
export function statusTextFor(color: string, scheme: ColorScheme): string {
  const keys = Object.keys(statusColors) as (keyof typeof statusColors)[];
  const key = keys.find((k) => statusColors[k].toLowerCase() === color.toLowerCase());
  return key ? statusText[scheme][key] : color;
}

/**
 * Category art (Design.md §2): colour, light → deep gradient, emoji.
 * Unknown categories get a stable entry by hashing their id (`categoryLook`).
 */
export interface CategoryLook {
  color: string;
  gradient: readonly [string, string];
  emoji: string;
}

export const categoryPalette: readonly CategoryLook[] = [
  { color: "#DC2626", gradient: ["#FCA5A5", "#B91C1C"], emoji: "❤️" },
  { color: "#D97706", gradient: ["#FCD34D", "#B45309"], emoji: "🌻" },
  { color: "#16A34A", gradient: ["#86EFAC", "#15803D"], emoji: "🌱" },
  { color: "#DB2777", gradient: ["#F9A8D4", "#9D174D"], emoji: "🌸" },
  { color: "#0284C7", gradient: ["#7DD3FC", "#0369A1"], emoji: "💧" },
  { color: "#EA580C", gradient: ["#FDBA74", "#C2410C"], emoji: "🔥" },
  { color: "#0D9488", gradient: ["#5EEAD4", "#0F766E"], emoji: "🌊" },
  { color: "#7C3AED", gradient: ["#C4B5FD", "#5B21B6"], emoji: "✨" },
];

/** Stable 32-bit string hash (FNV-1a). */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** The same id always gets the same colour / gradient / emoji. */
export function categoryLook(id: string | number | null | undefined): CategoryLook {
  return categoryPalette[hashString(String(id ?? "")) % categoryPalette.length] ?? categoryPalette[0]!;
}

/** Mixes a #RRGGBB colour toward black (amount > 0) or white (amount < 0); |amount| 0–1. */
export function shade(hex: string, amount: number): string {
  const m = /^#?([0-9a-f]{6})/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1]!, 16);
  const target = amount >= 0 ? 0 : 255;
  const k = Math.min(1, Math.abs(amount));
  const ch = (v: number) => Math.round(v + (target - v) * k).toString(16).padStart(2, "0");
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}

function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})/i.exec(hex);
  if (!m) return 0;
  const n = parseInt(m[1]!, 16);
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}

/** WCAG contrast ratio between two #RRGGBB colours (1–21). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * The closest shade of `color` that reads as text (≥ 4.5:1) on the scheme's
 * surface: darkened in light mode, lightened in dark mode. Already-readable
 * colours come back unchanged.
 */
export function readableText(color: string, scheme: ColorScheme): string {
  const bg = palettes[scheme].surface;
  let out = color;
  for (let step = 1; step <= 10 && contrastRatio(out, bg) < 4.5; step++) {
    out = shade(color, scheme === "light" ? step * 0.08 : -step * 0.08);
  }
  return out;
}

/** Appends a two-digit hex alpha to a #RRGGBB colour, e.g. alpha(c, "1F"). */
export function alpha(hex: string, suffix: string): string {
  return `${hex}${suffix}`;
}

export type TypographyVariant = keyof typeof typography;
