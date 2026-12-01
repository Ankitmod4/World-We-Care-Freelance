import { create } from "zustand";
import { getItem, setItem } from "@/lib/utils/storage";
import type { ThemeId } from "./tokens";

/**
 * Appearance preference. Matches the backend's `appearanceMode`
 * (PATCH /api/user/settings/appearance). Defaults to following the phone
 * (Calm Glass decision). The server can't return the saved value
 * (account.md gap), so it is also kept on the device, via the shared
 * storage helper (SecureStore on phones, localStorage on web).
 */
export type AppearanceMode = "light" | "dark" | "system";

const MODE_KEY = "appearanceMode";
const THEME_KEY = "themeId";

function isMode(v: string | null): v is AppearanceMode {
  return v === "light" || v === "dark" || v === "system";
}

function isThemeId(v: string | null): v is ThemeId {
  return v === "sky";
}

interface ThemeState {
  mode: AppearanceMode;
  themeId: ThemeId;
  /** Accessibility: glass becomes solid surfaces. */
  reduceTransparency: boolean;
  /** Accessibility: motion is switched off, not shortened. */
  reduceMotion: boolean;
  setMode: (mode: AppearanceMode) => void;
  setThemeId: (themeId: ThemeId) => void;
  setAccessibility: (a: Partial<Pick<ThemeState, "reduceTransparency" | "reduceMotion">>) => void;
  /** Load the saved preferences once at startup. */
  hydrate: () => Promise<void>;
}

export const useThemeStore = create<ThemeState>((set) => ({
  mode: "system",
  themeId: "sky",
  reduceTransparency: false,
  reduceMotion: false,
  setMode: (mode) => {
    set({ mode });
    void setItem(MODE_KEY, mode);
  },
  setThemeId: (themeId) => {
    set({ themeId });
    void setItem(THEME_KEY, themeId);
  },
  setAccessibility: (a) => set(a),
  hydrate: async () => {
    const [mode, themeId] = await Promise.all([getItem(MODE_KEY), getItem(THEME_KEY)]);
    if (isMode(mode)) set({ mode });
    if (isThemeId(themeId)) set({ themeId });
  },
}));
