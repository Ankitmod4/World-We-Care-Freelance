import { create } from "zustand";
import * as SecureStore from "expo-secure-store";
import type { ThemeId } from "./tokens";

/**
 * Appearance preference. Matches the backend's `appearanceMode`
 * (PATCH /api/user/settings/appearance). Defaults to following the phone.
 *
 * Persisted on the device with expo-secure-store (a tiny value; no extra
 * dependency needed). Server sync happens in Settings when the member changes it.
 */
export type AppearanceMode = "light" | "dark" | "system";

const STORAGE_KEY = "wwc.appearance";

interface Stored {
  mode: AppearanceMode;
  themeId: ThemeId;
}

interface ThemeState extends Stored {
  /** Accessibility: glass becomes solid surfaces. */
  reduceTransparency: boolean;
  /** Accessibility: motion is switched off, not shortened. */
  reduceMotion: boolean;
  setMode: (mode: AppearanceMode) => void;
  setThemeId: (themeId: ThemeId) => void;
  setAccessibility: (a: Partial<Pick<ThemeState, "reduceTransparency" | "reduceMotion">>) => void;
  /** Load the saved preference once at startup. */
  hydrate: () => Promise<void>;
}

function persist(s: Stored) {
  void SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(s)).catch(() => {});
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  mode: "system",
  themeId: "sky",
  reduceTransparency: false,
  reduceMotion: false,
  setMode: (mode) => {
    set({ mode });
    persist({ mode, themeId: get().themeId });
  },
  setThemeId: (themeId) => {
    set({ themeId });
    persist({ mode: get().mode, themeId });
  },
  setAccessibility: (a) => set(a),
  hydrate: async () => {
    try {
      const raw = await SecureStore.getItemAsync(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as Partial<Stored>;
      if (saved.mode === "light" || saved.mode === "dark" || saved.mode === "system") set({ mode: saved.mode });
      if (saved.themeId === "sky") set({ themeId: saved.themeId });
    } catch {
      // A broken saved value is not worth a crash; keep the defaults.
    }
  },
}));
