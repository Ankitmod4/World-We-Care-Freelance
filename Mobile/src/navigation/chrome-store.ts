import { create } from "zustand";

/**
 * App chrome state shared across screens. Today: whether the floating tab
 * bar should step aside (a post is in focus, so the focused card owns the
 * whole screen).
 */
interface ChromeState {
  tabBarHidden: boolean;
  setTabBarHidden: (hidden: boolean) => void;
}

export const useChromeStore = create<ChromeState>((set) => ({
  tabBarHidden: false,
  setTabBarHidden: (tabBarHidden) => set({ tabBarHidden }),
}));
