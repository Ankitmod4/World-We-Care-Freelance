import { create } from "zustand";
import { getItem, setItem } from "@/lib/utils/storage";

/**
 * Appearance preference. Matches the backend's `appearanceMode`
 * (PATCH /api/user/settings/appearance). The web defaults members to dark,
 * so the app does the same until the user picks something else.
 * The server can't return the saved value (account.md gap), so it is also
 * kept on the device.
 */
export type AppearanceMode = "light" | "dark" | "system";

const KEY = "appearanceMode";

function isMode(v: string | null): v is AppearanceMode {
  return v === "light" || v === "dark" || v === "system";
}

interface ThemeState {
  mode: AppearanceMode;
  setMode: (mode: AppearanceMode) => void;
}

export const useThemeStore = create<ThemeState>((set) => ({
  mode: "dark",
  setMode: (mode) => {
    set({ mode });
    void setItem(KEY, mode);
  },
}));

// Restore the saved mode at startup.
void getItem(KEY).then((v) => {
  if (isMode(v)) useThemeStore.setState({ mode: v });
});
