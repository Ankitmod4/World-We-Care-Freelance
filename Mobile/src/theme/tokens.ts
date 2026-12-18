/**
 * Design tokens: the "Midnight" (dark) and "Pearl" (light) looks from the
 * WorldWeCare screen designs (Dec 2026). Gold is the main action colour,
 * Aurora (violet) marks what's chosen, Mint means good, Soft alert means stop.
 * Components read colours from `useTheme()`, never from hex literals.
 */
const sky = {
  light: {
    // Aurora: selected chips, switches, secondary buttons, links in text.
    brand: "#6748E9",
    brandHover: "#5536d6",
    onBrand: "#ffffff",
    brandSoft: "#ece6fd",
    brandTint: "#f4f0ff",
    brandInk: "#4b2fc4",
    // Gold: main buttons, tab highlight, icons in tiles, section labels.
    accent: "#E2B866",
    onAccent: "#1b1530",
    accentSoft: "#fbf1dc",
    accentInk: "#946319",
    surface: "#ffffff",
    surfaceMuted: "#faf8fe",
    surfaceHover: "#f3effb",
    border: "#ece8f5",
    borderSoft: "#f3f0f9",
    borderStrong: "#ddd7ec",
    text: "#1b1440",
    textMuted: "#6c6690",
    textSubtle: "#77729a",
    ground: "#F6F3FC",
    success: "#0f7f5c",
    successSoft: "#ddf6ec",
    warning: "#9a5b0c",
    warningSoft: "#fcefd9",
    danger: "#c42d55",
    onDanger: "#ffffff",
    dangerSoft: "#fde6ec",
    dangerInk: "#a8213f",
    heroStart: "#6748E9",
    heroEnd: "#924CEF",
    onHero: "#ffffff",
    onHeroMuted: "rgba(255,255,255,0.86)",
    onHeroSoft: "rgba(255,255,255,0.2)",
    glass: "#ffffff",
    glassOnMedia: "rgba(0,0,0,0.32)",
    scrim: "rgba(0,0,0,0.55)",
    scrimStrong: "rgba(0,0,0,0.88)",
    bg: "#F6F3FC",
    surfaceAlt: "#f1edf9",
    focusRing: "#6748E9",
    shadow: "#3b2a7a",
  },
  dark: {
    brand: "#8B7CFF",
    brandHover: "#a294ff",
    onBrand: "#ffffff",
    brandSoft: "#2f2a55",
    brandTint: "#1f1c3a",
    brandInk: "#c3baff",
    accent: "#F0CB82",
    onAccent: "#1b1530",
    accentSoft: "#3a3020",
    accentInk: "#F0CB82",
    surface: "#1b1a30",
    surfaceMuted: "#222137",
    surfaceHover: "#28263f",
    border: "#2c2a45",
    borderSoft: "#242238",
    borderStrong: "#3a3858",
    text: "#f4f1ff",
    textMuted: "#a39fc8",
    textSubtle: "#8b87ad",
    ground: "#0B0A1E",
    success: "#5FE3B0",
    successSoft: "#173a35",
    warning: "#F3B95F",
    warningSoft: "#3a2c18",
    danger: "#FF7A90",
    onDanger: "#1b0a12",
    dangerSoft: "#301a34",
    dangerInk: "#ffb3c0",
    heroStart: "#927aff",
    heroEnd: "#ba6eff",
    onHero: "#ffffff",
    onHeroMuted: "rgba(255,255,255,0.86)",
    onHeroSoft: "rgba(255,255,255,0.2)",
    glass: "rgba(255,255,255,0.06)",
    glassOnMedia: "rgba(0,0,0,0.32)",
    scrim: "rgba(0,0,0,0.6)",
    scrimStrong: "rgba(0,0,0,0.9)",
    bg: "#0B0A1E",
    surfaceAlt: "#26243d",
    focusRing: "#c3baff",
    shadow: "#000000",
  },
} as const;

/**
 * Gradients from the designs:
 *  - gold:   main buttons and the + button (dark text, `colors.onAccent`)
 *  - aurora: chosen chips, sent messages, secondary buttons (white text)
 *  - money:  the balance card (dark text, `colors.onAccent`)
 */
export const gradients = {
  light: { gold: ["#f2d187", "#dcae54"], aurora: ["#6748e9", "#924cef"], money: ["#f6dc9c", "#dcae54"], orchid: ["#c06cff", "#f07ad0"] },
  dark: { gold: ["#f2d187", "#dcae54"], aurora: ["#927aff", "#ba6eff"], money: ["#f6dc9c", "#dcae54"], orchid: ["#c06cff", "#f07ad0"] },
} as const satisfies Record<"light" | "dark", Record<string, readonly [string, string]>>;

/** Gold used for icons, section labels and links: bright on Midnight, a deeper bronze on Pearl. */
export const goldInk = { light: "#946319", dark: "#F0CB82" } as const;

/** Font families (loaded in app/_layout). Inter for text, Cardo for titles and big numbers. */
export const fonts = {
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
  semibold: "Inter_600SemiBold",
  bold: "Inter_700Bold",
  display: "Cardo_700Bold",
  displayItalic: "Cardo_400Regular_Italic",
} as const;

export type ColorScheme = "light" | "dark";
export type ThemeColors = { [K in keyof typeof sky.light]: string };

export const palettes: Record<ColorScheme, ThemeColors> = sky;

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

/**
 * Corner radii: pill 999 (chips, pills), lg 14 (buttons, inputs), card 20
 * (cards), tile 12 (icon tiles, thumbnails, date tiles), md 10 (square header buttons).
 */
export const radius = { sm: 6, md: 10, tile: 12, lg: 14, card: 20, xl: 22, xxl: 28, pill: 999 } as const;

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
  /** Big serif title (welcome, sign in). */
  title: { fontSize: 30, lineHeight: 36, fontWeight: "700", fontFamily: fonts.display },
  /** Page title (Cardo 24). */
  page: { fontSize: 23, lineHeight: 29, fontWeight: "700", fontFamily: fonts.display },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: "700", fontFamily: fonts.display },
  /** Section title (Cardo 19). Small gold uppercase labels use `group`. */
  section: { fontSize: 19, lineHeight: 24, fontWeight: "700", fontFamily: fonts.display },
  /** Card title: Inter 16 semibold. */
  cardTitle: { fontSize: 15, lineHeight: 20, fontWeight: "600" },
  body: { fontSize: 14.5, lineHeight: 21, fontWeight: "400" },
  label: { fontSize: 13.5, lineHeight: 18, fontWeight: "600" },
  caption: { fontSize: 12.5, lineHeight: 17, fontWeight: "400" },
  /** Micro label: 11, used UPPERCASE with letter spacing. */
  micro: { fontSize: 11, lineHeight: 14, fontWeight: "600", letterSpacing: 1.1 },
  /** Hero title on a photo / gradient (serif, never truncate). */
  hero: { fontSize: 26, lineHeight: 32, fontWeight: "700", fontFamily: fonts.display },
  /** Empty-state title: serif 21. */
  emptyTitle: { fontSize: 21, lineHeight: 27, fontWeight: "700", fontFamily: fonts.display },
  /** Stat value: serif; add fontVariant ["tabular-nums"]. */
  stat: { fontSize: 24, lineHeight: 28, fontWeight: "700", fontFamily: fonts.display },
  /** Lede / summary / pull quote: serif italic. */
  lede: { fontSize: 18, lineHeight: 26, fontWeight: "400", fontStyle: "italic", fontFamily: fonts.displayItalic },
  /** Form field label (floating, inside the field): 12 medium, muted. */
  fieldLabel: { fontSize: 12, lineHeight: 16, fontWeight: "500" },
  /** Chip label: 13 medium. */
  chip: { fontSize: 13, lineHeight: 18, fontWeight: "500" },
  /** Status / badge pill label: 11 semibold. */
  pill: { fontSize: 11, lineHeight: 14, fontWeight: "600" },
  /** Section label: 11 semibold, UPPERCASE, letter-spaced, gold. */
  group: { fontSize: 11, lineHeight: 15, fontWeight: "600", letterSpacing: 1.4 },
} as const;

/**
 * Feature areas. The redesign gives every area the same colours (gold icons,
 * Aurora fills); `useArea` swaps in the scheme's exact shades. Kept per area
 * so a page can still be told apart in code.
 *  - color:  icon / tint colour (gold)
 *  - strong: fill behind white text (Aurora)
 *  - deep:   end of the Aurora gradient
 *  - second: Orchid
 */
export interface AreaPalette {
  color: string;
  strong: string;
  deep: string;
  second: string;
  emoji: string;
}

export const areas = {
  profile: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "🙂" },
  social: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "🤝" },
  notifications: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "🔔" },
  progress: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "🌱" },
  journal: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "📓" },
  saved: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "🔖" },
  search: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "🔎" },
  settings: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "⚙️" },
  danger: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "⚠️" },
  // Admin console + catalog areas (admin-content.md)
  admin: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "🛠️" },
  events: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "📅" },
  live: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "🎥" },
  places: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "📍" },
  campaigns: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "📣" },
  petitions: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "📜" },
  groups: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "👥" },
  // Member content (content.md)
  articles: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "📰" },
  library: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "🎬" },
  discover: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "🧭" },
  // Community feed (feed.md)
  feed: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "💬" },
  gratitude: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "💛" },
  // Messaging & live (messaging-live.md)
  chat: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "💬" },
  messages: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "✉️" },
  // Places & money (places-money.md)
  heroes: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "🦸" },
  money: { color: "#C99A45", strong: "#6748E9", deep: "#924CEF", second: "#C06CFF", emoji: "💚" },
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
  success: "#2FBF8A",
  warning: "#E9A64B",
  danger: "#F0567A",
  neutral: "#8B87AD",
  gold: "#DCAE54",
} as const;

/**
 * Readable text versions of the status colours, per scheme (AA on `surface`
 * and on a "22" status tint). The fills above stay for dots, borders and
 * tints; use these for status *text* (`useStatusColors().text`).
 */
export const statusText = {
  light: { success: "#0f7f5c", warning: "#9a5b0c", danger: "#c42d55", neutral: "#6c6690", gold: "#946319" },
  dark: { success: "#5FE3B0", warning: "#F3B95F", danger: "#FF7A90", neutral: "#a39fc8", gold: "#F0CB82" },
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
  { color: "#7C5CFF", gradient: ["#a78bfa", "#5b3fd6"], emoji: "✨" },
  { color: "#D06CFF", gradient: ["#f07ad0", "#9a46d8"], emoji: "🌸" },
  { color: "#2FBF9F", gradient: ["#5fe3b0", "#1f8f7a"], emoji: "🌱" },
  { color: "#F06292", gradient: ["#f8a5b5", "#c43f6e"], emoji: "❤️" },
  { color: "#E9A64B", gradient: ["#f3c77a", "#b97a26"], emoji: "🌻" },
  { color: "#6366F1", gradient: ["#a5b4fc", "#4338ca"], emoji: "💧" },
  { color: "#C06CFF", gradient: ["#d8a8ff", "#7b3fd0"], emoji: "🔥" },
  { color: "#3FA7D6", gradient: ["#8fd3f0", "#2a6fa8"], emoji: "🌊" },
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
