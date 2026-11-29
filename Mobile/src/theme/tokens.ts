/**
 * Design tokens. Colours mirror the web app's default "Sky" theme
 * (worldwecare.com/src/lib/theming.ts) so both apps look like one product.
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
  },
  dark: {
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
    textMuted: "#94a3b8",
    textSubtle: "#64748b",
    ground: "#0b0d14",
    success: "#5cbf8a",
    successSoft: "#173026",
    warning: "#d9a447",
    warningSoft: "#332813",
    danger: "#e8756d",
    onDanger: "#0f0d0b",
    dangerSoft: "#331a19",
    dangerInk: "#f4a49e",
    heroStart: "#2563eb",
    heroEnd: "#0f766e",
    onHero: "#ffffff",
    onHeroMuted: "rgba(255,255,255,0.86)",
    onHeroSoft: "rgba(255,255,255,0.2)",
    glass: "rgba(255,255,255,0.08)",
    glassOnMedia: "rgba(0,0,0,0.32)",
    scrim: "rgba(0,0,0,0.6)",
  },
} as const;

export type ColorScheme = "light" | "dark";
export type ThemeColors = { [K in keyof typeof sky.light]: string };

export const palettes: Record<ColorScheme, ThemeColors> = sky;

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

export const radius = { sm: 6, md: 10, lg: 14, xl: 20, xxl: 28, pill: 999 } as const;

export const typography = {
  title: { fontSize: 28, lineHeight: 34, fontWeight: "700" },
  /** Page title (Design.md §3): 24/30 bold, ends with an emoji. */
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
