import type { ReactNode } from "react";
import { useI18nSync } from "./hooks";
import { useI18n } from "./store";

/**
 * Loads the app language. Renders nothing until the saved catalogue has
 * been read (a few ms; the splash screen is still showing), so the first
 * frame is already in the member's language — even offline.
 * Must sit inside QueryClientProvider.
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const hydrated = useI18n((s) => s.hydrated);
  useI18nSync();
  return hydrated ? <>{children}</> : null;
}
